import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the phone check never discards unrelated errors at the end of a 3D fallback run', async () => {
  const runner = await readFile(new URL('../experiments/kit/check/phone.mjs', import.meta.url), 'utf8');
  assert.equal(runner.includes('context.viewBad'), false, 'a run-wide filter lets unrelated errors pass');
  // Every recorded error reaches the verdict: what is expected is decided per request, as each error arrives (faults.mjs).
  const { phoneFailure } = await import('../experiments/kit/check/phone-errors.mjs');
  const errors = ['Load failed', '401 http://localhost/lab-api/board/x', '409 http://localhost/lab-api/club/x'];
  assert.equal(phoneFailure(errors), 'page errors: ' + errors.join(' | '));
});

test('only the injected request and its load diagnostics are expected, until the fallback appears', async () => {
  const { withViewAbort } = await import('../experiments/kit/check/view-abort.mjs');
  const context = {};
  let route;
  const page = {
    context: () => context,
    route: (_, handler) => { route = handler; },
    unroute: (_, handler) => { assert.equal(handler, route); route = null; },
  };
  const url = 'http://localhost/lantern/view3d.js?v=20';
  const request = { url: () => url };
  const message = (source, text = 'Failed to load resource: net::ERR_FAILED') => ({ location: () => ({ url: source }), text: () => text });
  await assert.rejects(withViewAbort(page, async () => {
    assert.equal(context.viewAbort, undefined);
    await route({ request: () => request, abort: () => {} });
    assert.equal(context.viewAbort.request, request);
    assert.equal(context.viewAbort.expected(message(url)), true);
    assert.equal(context.viewAbort.expected(message(url + '0')), false);
    assert.equal(context.viewAbort.expected(message('', 'Importing a module script failed.')), false);
    assert.equal(context.viewAbort.expected(message(url, 'unrelated exception')), false);
    const access = message('', `Cannot load ${url} due to access control checks.`);
    const followup = message('', 'Importing a module script failed.');
    assert.equal(context.viewAbort.expected(access), true);
    assert.equal(context.viewAbort.expected(followup), true);
    assert.equal(context.viewAbort.expected(followup), false);
    throw new Error('failed assertion');
  }), /failed assertion/);
  assert.equal(context.viewAbort, undefined);
  assert.equal(route, null);
});

test('a deliberate network fault excuses only the requests the check broke', async () => {
  const { faults } = await import('../experiments/kit/check/faults.mjs');
  const f = faults(), request = url => ({ url: () => url });
  const response = (of, status) => ({ request: () => of, status: () => status });
  const said = (text, source = '') => f.logged({ text: () => text, location: () => ({ url: source }) });
  const bad = n => `Failed to load resource: the server responded with a status of ${n} ()`;
  const board = 'http://localhost/lab-api/board/lantern', first = request(board), other = request(board);
  f.request(first, 401);
  assert.equal(f.answered(response(first, 401)), true);
  assert.equal(f.answered(response(first, 500)), false, 'another status from the same request');
  assert.equal(f.answered(response(other, 401)), false, 'another request to the same address');
  assert.equal(f.failed(first), false, 'the check answered this request, it did not abort it');
  assert.equal(said(bad(401), 'http://localhost/lab-api/board/sling'), false, 'the same status elsewhere');
  assert.equal(said(bad(401)), false, 'no address');
  assert.equal(said(bad(404), board), false);
  assert.equal(said(bad(401), board), true);
  assert.equal(said(bad(401), board), false, 'one broken request excuses one message');

  const lab = 'https://lab.example/run', sent = request(lab);
  f.request(sent);
  assert.equal(f.failed(sent), true);
  assert.equal(f.failed(request(lab)), false);
  assert.equal(said('TypeError: Load failed'), false, 'an unhandled rejection is the page\'s own fault');
  assert.equal(said('Failed to load resource: net::ERR_CONNECTION_REFUSED', 'http://localhost/kit/save.js'), false);
  assert.equal(said('Failed to load resource: net::ERR_CONNECTION_REFUSED', lab), true);
  assert.equal(said('Fetch API cannot load https://lab.example/other due to access control checks.'), false);
  assert.equal(said(`Fetch API cannot load ${lab} due to access control checks.`), true);

  f.throws('meant');
  assert.equal(f.raised(new Error('not meant')), false);
  assert.equal(f.raised(new Error('meant')), true);
  assert.equal(f.raised(new Error('meant')), false, 'thrown once, excused once');
});

test('phone failures include the first three unexpected errors, bounded separately', async () => {
  const { phoneFailure } = await import('../experiments/kit/check/phone-errors.mjs');
  const errors = ['a', 'b', 'c', 'd'].map(c => c.repeat(210));
  const expected = ['a', 'b', 'c'].map(c => c.repeat(200)).join(' | ');
  assert.equal(phoneFailure(errors), 'page errors: ' + expected);
  assert.equal(phoneFailure(errors, 'wait failed'), 'wait failed — page errors: ' + expected);
  assert.equal(phoneFailure(['Load failed']), 'page errors: Load failed');
  assert.equal(phoneFailure([], 'wait failed'), 'wait failed');
  assert.equal(phoneFailure([]), null);
});

test('Spark timeout identifies a live river that has not hit anything yet', async () => {
  const { sparkSnapshot } = await import('../experiments/kit/check/phone-errors.mjs');
  const { start, tick } = await import('../experiments/lantern/modes/spark-sim.js');
  const game = start(34);
  for (let i = 0; i < 18; i++) tick(game, 0.5);
  Object.assign(game.s, { light: 0.0001, warm: 0, hearts: 0, extra: 30, safe: 0 });
  game.s.y += 1;
  for (let i = 0; i < 1200; i++) tick(game, 0.5);
  const state = { screen: 'play', playing: true, paused: false, target: 0.5 };
  const info = sparkSnapshot({ lanternState: () => state, lanternSpark: () => game });
  assert.equal(info.seed, 34);
  assert.equal(info.over, null);
  assert.equal(info.hearts, 0);
  assert.ok(info.light > 0.9 && info.t > 20);
  assert.equal(info.paused, false);
});

test('a fetch WebKit reports as cancelled is excused as a page error and as a console line, from this site only', async () => {
  const { cancelledFetch } = await import('../experiments/kit/check/phone-errors.mjs');
  const base = 'http://127.0.0.1:35799';
  // What Playwright makes of WebKit's page error: name and message cut at the first colon, two characters dropped (CI, 2026-12-23).
  const pageError = (url, words = 'due to access control checks.') => Object.assign(new Error(`${url.slice('http:/'.length)} ${words}`), { name: 'Fetch API cannot load http' });
  const loop = base + '/all/previews/lantern-loop.webp';
  assert.equal(String(pageError(loop)), 'Fetch API cannot load http: /127.0.0.1:35799/all/previews/lantern-loop.webp due to access control checks.');
  assert.equal(cancelledFetch(pageError(loop), base), true);
  assert.equal(cancelledFetch(`Fetch API cannot load ${loop} due to access control checks.`, base), true);
  assert.equal(cancelledFetch(pageError('http://127.0.0.1:35800/all/x.webp'), base), false, 'another port');
  assert.equal(cancelledFetch(pageError(loop, 'for another reason.'), base), false);
  assert.equal(cancelledFetch(new TypeError('Load failed'), base), false);
});
