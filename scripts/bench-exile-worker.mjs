// node lab/scripts/suite-lock.ts -- node scripts/bench-exile-worker.mjs webkit
// Desktop browser, phone viewport, no rendering. Send one request at a
// time as quickly as possible. The 20 Hz game clock still advances one
// tick per request. An echo returns the same public view without simulation.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [engine = 'webkit'] = process.argv.slice(2);
assert(['webkit', 'chromium'].includes(engine));
const modulePath = process.env.PLAYWRIGHT ?
  resolve(process.env.PLAYWRIGHT, 'package.json') : new URL('../lab/package.json', import.meta.url);
const pw = createRequire(modulePath)('playwright');

// The instrumentation measures from receipt of a message through creation
// of its reply. The browser's clone and event dispatch are outside that span.
const instrument = `
import './exile/hf/solo.js';
const send = self.postMessage.bind(self), take = self.onmessage;
let started, view;
self.postMessage = result => {
  const service = performance.now() - started;
  if (result.world) view = result.world;
  send({ ...result, service });
};
self.onmessage = e => {
  started = performance.now();
  if (e.data.type === 'echo') self.postMessage({ id: e.data.id, world: view });
  else take(e);
};
send({ ready: true });
`;

const root = new URL('../experiments/', import.meta.url);
const server = createServer(async (req, res) => {
  function respond(type, body) {
    res.writeHead(200, {
      'Content-Type': type, 'Cache-Control': 'public, max-age=300',
      'Content-Security-Policy': "default-src 'self'; worker-src 'self'",
    });
    res.end(body);
  }
  if (req.url === '/') return respond('text/html', '<!DOCTYPE html><title>Local household</title>');
  if (req.url === '/probe.js') return respond('text/javascript', instrument);
  if (req.url === '/exile/hf/engine-5.2.js' || req.url === '/exile/hf/engine-5.3.1.js' || /^\/(exile\/(hf|frontier)|kit)\/[a-zA-Z0-9_/-]+\.js$/.test(req.url)) {
    try { return respond('text/javascript', await readFile(new URL(req.url.slice(1), root))); } catch {}
  }
  res.writeHead(404);
  res.end();
});

async function measure() {
  const check = (ok, why) => { if (!ok) throw Error(why); };
  const round = n => Math.round(n * 100) / 100;
  const bytes = x => new TextEncoder().encode(typeof x === 'string' ? x : JSON.stringify(x)).length;
  const calls = {}, progress = [];
  async function open() {
    const start = performance.now(), worker = new Worker('/probe.js', { type: 'module' });
    let id = 0;
    const next = (timeout = 30000) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Worker timed out')), timeout);
      worker.onerror = e => { clearTimeout(timer); reject(Error('Worker failed ' + e.message)); };
      worker.onmessage = ({ data }) => {
        if (data.type === 'progress') {
          progress.push({ at: performance.now(), percent: data.percent });
          return;
        }
        clearTimeout(timer);
        if (data.error || data.problem) reject(Error(data.error || data.problem));
        else resolve(data);
      };
    });
    check((await next()).ready, 'Worker not ready');
    return {
      boot: round(performance.now() - start),
      stop() { worker.terminate(); },
      async send(type, data, label = type) {
        const pending = next(label === 'rest' ? 90000 : 30000), start = performance.now();
        worker.postMessage({ type, id: ++id, data });
        const reply = await pending, wall = performance.now() - start;
        check(reply.id === id && Number.isFinite(reply.service), 'Unexpected response');
        (calls[label] ??= []).push({ wall, worker: reply.service });
        return reply;
      },
    };
  }
  let thread = await open();
  const boot = thread.boot;
  let { world } = await thread.send('open', { slot: 1, seed: 1, difficulty: 'road' });
  check(world.version === 10 && world.tick === 0, 'Unexpected opening');
  for (let i = 0; i < 400; i++) {
    const controls = { x: i < 20 ? .3 : 0, z: 0, yaw: 0 };
    ({ world } = await thread.send('advance', { n: 1, controls }));
    check(world.tick === i + 1, 'Lost movement');
  }
  await thread.send('save', null, 'changed');
  for (let i = 0; i < 80; i++) await thread.send('echo');
  const { head } = await thread.send('save', null, 'repeated');
  const image = JSON.stringify(world);
  check(!/hf-run-copy|requestHash|offerRevision|bladder|sleepPressure/.test(image), 'Private actor state exposed');
  thread.stop();
  thread = await open();
  const reopened = await thread.send('open', { slot: 1, load: true, revision: head.revision }, 'resume');
  check(!reopened.backup && JSON.stringify(reopened.world) === image, 'Resume changed the public view');
  const { lotQuote } = await import('/exile/frontier/economy.js');
  const p = world.players.p1, quote = lotQuote(world, p, 'camp', 'grain', 'buy', 1);
  check(quote?.price > 0, 'Missing barley quote');
  const sale = await thread.send('act', quote);
  const bag = sale.world.players.p1.bag;
  check(sale.result.ok && bag.coin === p.bag.coin - quote.price && bag.grain === p.bag.grain + 1, 'Purchase failed');
  const { getHousehold } = await import('/exile/frontier/households.js');
  const { body } = await getHousehold(1, sale.head.revision);
  const reboot = thread.boot;
  check(!progress.length, 'Unexpected setup progress');
  const start = performance.now();
  const dawn = await thread.send('act', { kind: 'rest' }, 'rest');
  const end = performance.now();
  check(dawn.result.ok && dawn.world.day === 2 && dawn.world.tick === 6000, 'Rest did not reach dawn');
  check(progress.length && progress.every(({ percent }, i) =>
    Number.isInteger(percent) && percent > (progress[i - 1]?.percent ?? 0) && percent < 100), 'Invalid progress');
  // Include time to the first report and the final gap while the save commits.
  const gaps = [...progress, { at: end }].map(({ at }, i) => ({ ms: at - (progress[i - 1]?.at ?? start) }));
  const dawnImage = JSON.stringify(dawn.world);
  check(!/hf-run-copy|requestHash|offerRevision|bladder|sleepPressure/.test(dawnImage), 'Private dawn state exposed');
  const { body: stored } = await getHousehold(1, dawn.head.revision);
  thread.stop();
  thread = await open();
  const final = await thread.send('open', { slot: 1, load: true, revision: dawn.head.revision }, 'resumeDawn');
  check(!final.backup && JSON.stringify(final.world) === dawnImage, 'Resume changed the dawn view');
  thread.stop();
  function stats(rows, key) {
    const xs = rows.map(q => q[key]).sort((a, b) => a - b);
    if (xs.length === 1) return round(xs[0]);
    return { n: xs.length, mean: round(xs.reduce((a, b) => a + b, 0) / xs.length),
      p95: round(xs[Math.ceil(.95 * xs.length) - 1]), peak: round(xs.at(-1)), over50: xs.filter(x => x > 50).length };
  }
  const size = (data, view) => ({ publicBytes: bytes(view), headerBytes: bytes(data.header),
    runs: data.runs.map(run => typeof run.body === 'string' ? bytes(run.body) : run.body.byteLength) });
  return { boot, reboot, ...size(body, image),
    dawn: { boot: thread.boot, ...size(stored, dawnImage), reports: progress.length,
      firstMs: round(gaps[0].ms), finalMs: round(gaps.at(-1).ms), gapsMs: stats(gaps, 'ms') },
    ms: Object.fromEntries(Object.entries(calls).map(([name, rows]) =>
      [name, { wall: stats(rows, 'wall'), worker: stats(rows, 'worker') }])) };
}

let browser, timer;
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  browser = await pw[engine].launch();
  const page = await browser.newPage({
    viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => { if (!req.url().startsWith(origin + '/')) errors.push('Unexpected origin'); });
  await page.goto(origin);
  const report = await Promise.race([
    page.evaluate(measure),
    new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Browser timed out')), 120000); }),
  ]);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ engine, version: browser.version(), ...report }));
} finally {
  clearTimeout(timer);
  server.close();
  server.closeAllConnections();
  await browser?.close();
}
