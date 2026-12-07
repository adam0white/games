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

// Parse the origin: a prefix test would accept http://127.0.0.1:1@elsewhere/ (F17).
const configured = new URL(process.env.ARENA_ORIGIN ?? 'http://127.0.0.1:8812');
if (configured.protocol !== 'http:' || configured.hostname !== '127.0.0.1' || configured.username || configured.password) throw new Error('local only');
const origin = configured.origin;
const API = origin + '/haul/api/arena/';
const POOLFILE = join(tmpdir(), 'haul-arena-load-guests.json');
let ipn = 1;
const ip = () => `10.${(ipn >> 16) & 255}.${(ipn >> 8) & 255}.${ipn++ & 255}`;

export async function call(action, { cookie, body, addr = ip(), url, hop = 0, fetcher = fetch } = {}) {
  const post = !['status', 'board'].includes(action);
  const headers = { Origin: origin, 'X-Haul-Bot-Terms': '1', 'CF-Connecting-IP': addr };
  if (cookie) headers.Cookie = cookie;
  if (post) headers['Content-Type'] = 'application/json';
  const t = performance.now();
  try {
    const r = await fetcher(url ?? API + action, { method: post ? 'POST' : 'GET', headers, redirect: 'manual',
      body: post ? JSON.stringify(body ?? {}) : undefined, signal: AbortSignal.timeout(20_000) });
    if (r.status === 307) {
      await r.arrayBuffer();
      // Follow only the one legacy-path redirect on the configured origin, so the cookie never leaves it.
      let next = null;
      try { next = new URL(r.headers.get('location'), url ?? API); } catch {}
      if (hop > 0 || next?.origin !== origin) return { status: 'redirect-refused', ms: performance.now() - t };
      const f = await call(action, { cookie, body, addr, url: next.href, hop: hop + 1, fetcher });
      f.ms = performance.now() - t; f.redirected = true; return f;
    }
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
// Every request started in the window counts, including those that finish while the step drains (F18).
export function latency(ms) {
  const lat = [...ms].sort((a, b) => a - b);
  if (!lat.length) return { p50: null, p95: null, p99: null, max: null };
  return { p50: +pct(lat, .5).toFixed(0), p95: +pct(lat, .95).toFixed(0), p99: +pct(lat, .99).toFixed(0), max: +lat.at(-1).toFixed(0) };
}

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
    const tracked = p.then(res => { done++; codes[res.status] = (codes[res.status] || 0) + 1; lat.push(res.ms); });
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
  const wall = (performance.now() - t0) / 1000;
  const row = { mix, target: rate, achieved: +(done / wall).toFixed(1), n: done, ...latency(lat),
    drainMs: +(performance.now() - end).toFixed(0), timeouts: codes.timeout ?? 0,
    codes, clientLagP99ms: +(lag.percentile(99) / 1e6).toFixed(0) };
  console.log(JSON.stringify(row));
  return row;
}

const [mode, a, b, c] = import.meta.main ? process.argv.slice(2) : [];
if (mode === 'seed') await seed(Number(a), Number(b ?? 0.3));
else if (mode === 'ramp') {
  const pool = existsSync(POOLFILE) ? JSON.parse(readFileSync(POOLFILE)) : [];
  if (!pool.length && (c ?? 'lobby') === 'lobby') throw new Error('seed first');
  for (const rate of a.split(',').map(Number)) {
    const row = await step(rate, Number(b ?? 15), c ?? 'lobby', pool);
    await new Promise(r => setTimeout(r, 3000));
    if (row.p95 === null || row.p95 > 5000) break;
  }
}
