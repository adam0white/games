// Open-loop load on a LOCAL Haul Arena (one global Durable Object). It refuses any origin but 127.0.0.1.
// Needs `wrangler dev` with ARENA_SECRET in .dev.vars. Guest cookies are kept in the OS temp folder.
//   ARENA_ORIGIN=http://127.0.0.1:8812 node loadtest/arena-load.mjs seed <guests> [publishShare]
//   node loadtest/arena-load.mjs ramp <rate,rate,...> [seconds] [mix]
// mix: lobby (70 % status polls, 10 % board, 8 % new guests, 8 % join, 4 % cancel) | board | noop (status without a
// cookie: a redirect and no object call). Object time per call: the local trace explorer, spans named jsrpc.
// Results: docs/launch-readiness.md, "Spike measurements".
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const origin = process.env.ARENA_ORIGIN ?? 'http://127.0.0.1:8812';
if (!/^http:\/\/127\.0\.0\.1:/.test(origin)) throw new Error('local only');
const API = origin + '/haul/api/arena/';
const POOLFILE = join(tmpdir(), 'haul-arena-load-guests.json');
let ipn = 1;
const ip = () => `10.${(ipn >> 16) & 255}.${(ipn >> 8) & 255}.${ipn++ & 255}`;

async function call(action, { cookie, body, addr = ip(), url } = {}) {
  const post = !['status', 'board'].includes(action);
  const headers = { Origin: origin, 'X-Haul-Bot-Terms': '1', 'CF-Connecting-IP': addr };
  if (cookie) headers.Cookie = cookie;
  if (post) headers['Content-Type'] = 'application/json';
  const t = performance.now();
  try {
    const r = await fetch(url ?? API + action, { method: post ? 'POST' : 'GET', headers, redirect: 'manual',
      body: post ? JSON.stringify(body ?? {}) : undefined, signal: AbortSignal.timeout(20_000) });
    if (r.status === 307) { await r.arrayBuffer(); const f = await call(action, { cookie, body, addr, url: r.headers.get('location') }); f.ms = performance.now() - t; f.redirected = true; return f; }
    const set = r.headers.getSetCookie?.() ?? [];
    await r.arrayBuffer();
    return { status: r.status, ms: performance.now() - t, cookie: set.find(c => !c.includes('Path=/crumbwar'))?.split(';')[0] ?? set[0]?.split(';')[0] };
  } catch (e) { return { status: e.name === 'TimeoutError' ? 'timeout' : 'error', ms: performance.now() - t }; }
}

async function seed(n, share) {
  const pool = existsSync(POOLFILE) ? JSON.parse(readFileSync(POOLFILE)) : [];
  const t = performance.now();
  for (let i = 0; i < n; i += 50) {
    await Promise.all(Array.from({ length: Math.min(50, n - i) }, async (_, j) => {
      const g = await call('guest');
      if (g.status !== 200) return;
      if (Math.random() < share) await call('profile', { cookie: g.cookie, body: { alias: 'Seed ' + (i + j), publicAlias: true, wasPublic: false } });
      pool.push(g.cookie);
    }));
  }
  writeFileSync(POOLFILE, JSON.stringify(pool));
  console.log(`seeded ${n} in ${((performance.now() - t) / 1000).toFixed(1)} s; pool ${pool.length}`);
}

const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN;

async function step(rate, seconds, mix, pool) {
  const lat = [], codes = {}, lag = monitorEventLoopDelay({ resolution: 10 });
  lag.enable();
  let sent = 0, done = 0, k = 0;
  const pending = new Set();
  const t0 = performance.now(), end = t0 + seconds * 1000;
  const pick = () => pool[k++ % pool.length];
  const one = () => {
    let p;
    const r = Math.random();
    if (mix === 'noop') p = call('status');
    else if (mix === 'board') p = call('board');
    else if (r < 0.70) p = call('status', { cookie: pick() });            // queued or pending page, 1 Hz poll
    else if (r < 0.80) p = call('board');                                  // new visitor without cookie
    else if (r < 0.88) p = call('guest');                                  // new visitor clicks a mode
    else if (r < 0.96) p = call('join', { cookie: pick() });               // ranked queue
    else p = call('cancel', { cookie: pick() });
    sent++;
    const tracked = p.then(res => { done++; codes[res.status] = (codes[res.status] || 0) + 1; if (performance.now() < end + 50) lat.push(res.ms); });
    pending.add(tracked); tracked.finally(() => pending.delete(tracked));
  };
  // Fire in 5 ms slices so the arrival rate is steady.
  while (performance.now() < end) {
    const due = Math.floor((performance.now() - t0) / 1000 * rate);
    while (sent < due) one();
    await new Promise(r => setTimeout(r, 5));
  }
  await Promise.all(pending);
  lag.disable();
  lat.sort((a, b) => a - b);
  const wall = (performance.now() - t0) / 1000;
  const row = { mix, target: rate, achieved: +(done / wall).toFixed(1), n: done,
    p50: +pct(lat, .5).toFixed(0), p95: +pct(lat, .95).toFixed(0), p99: +pct(lat, .99).toFixed(0), max: +lat.at(-1).toFixed(0),
    codes, clientLagP99ms: +(lag.percentile(99) / 1e6).toFixed(0) };
  console.log(JSON.stringify(row));
  return row;
}

const [mode, a, b, c] = process.argv.slice(2);
if (mode === 'seed') await seed(Number(a), Number(b ?? 0.3));
else if (mode === 'ramp') {
  const pool = existsSync(POOLFILE) ? JSON.parse(readFileSync(POOLFILE)) : [];
  if (!pool.length && (c ?? 'lobby') === 'lobby') throw new Error('seed first');
  for (const rate of a.split(',').map(Number)) {
    const row = await step(rate, Number(b ?? 15), c ?? 'lobby', pool);
    await new Promise(r => setTimeout(r, 3000));
    if (row.p95 > 5000) break;
  }
}
