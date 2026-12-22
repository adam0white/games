import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { answerLab, LAB_ORIGIN } from '../experiments/kit/check/lab-record.mjs';

const linked = LAB_ORIGIN + '/lab/api/linked';
function request(url = linked, method = 'POST', errorText = 'net::ERR_ABORTED') {
  return { url: () => url, method: () => method, failure: () => ({ errorText }),
    postDataBuffer: () => gzipSync('{"id":"test"}'), isNavigationRequest: () => false };
}
async function setup() {
  const page = new EventEmitter(), failed = [];
  page.mainFrame = () => page;
  let handler;
  const lab = await answerLab({ route: (_, fn) => { handler = fn; } }, 'http://localhost');
  lab.watchFailures(page, r => failed.push(r));
  const respond = (r, fulfill = () => {}) => handler({ request: () => r, fulfill });
  return { page, failed, respond, lab };
}

test('only the exact successful lab POST can be cancelled in a stationary page', async () => {
  const { page, failed, respond, lab } = await setup();
  for (const why of ['net::ERR_ABORTED', 'Load request cancelled']) {
    const ok = request(linked, 'POST', why);
    await respond(ok);
    page.emit('requestfailed', ok);
  }
  assert.equal(lab.sent.length, 2);
  const refused = request(), malformed = { ...request(), postDataBuffer: () => Buffer.from('bad') };
  await assert.rejects(respond(refused, () => { throw new Error('mock failed'); }), /mock failed/);
  const real = [request(), refused, malformed, request(linked, 'OPTIONS'), request(linked, 'POST', 'net::ERR_FAILED')];
  for (const r of real.slice(2)) await respond(r);
  for (const r of real) page.emit('requestfailed', r);
  assert.deepEqual(failed, real);
});

test('navigation can cancel an outstanding lab POST before the mock answers', async () => {
  const { page, failed } = await setup();
  const pending = request(), nav = { ...request('http://localhost/', 'GET'), isNavigationRequest: () => true, frame: () => page };
  const real = [request(linked, 'GET'), request(linked + '/other'), request('https://other.test/lab/api/linked'),
    request(linked, 'POST', 'net::ERR_CONNECTION_REFUSED')];
  for (const r of [pending, ...real, nav]) page.emit('request', r);
  const atPageHide = request();
  page.emit('request', atPageHide);
  for (const r of [pending, ...real]) page.emit('requestfailed', r);
  page.emit('framenavigated', page);
  page.emit('requestfailed', atPageHide);
  const later = request();
  page.emit('request', later);
  page.emit('requestfailed', later);
  assert.deepEqual(failed, [...real, later]);
});

test('a failed navigation, a completed request without a new document or a subframe cannot excuse later lab failures', async () => {
  const { page, failed } = await setup();
  const nav = { ...request('http://localhost/', 'GET'), isNavigationRequest: () => true, frame: () => page };
  page.emit('request', nav);
  page.emit('requestfailed', nav);
  const afterFailure = request();
  page.emit('request', afterFailure);
  page.emit('requestfailed', afterFailure);
  const noContent = { ...nav };
  page.emit('request', noContent);
  page.emit('requestfinished', noContent);
  const later = request();
  page.emit('request', later);
  page.emit('request', { ...nav, frame: () => ({}) });
  page.emit('requestfailed', later);
  assert.deepEqual(failed, [nav, afterFailure, later]);
});
