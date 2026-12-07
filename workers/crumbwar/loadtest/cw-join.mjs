// A burst of Crumbwar joins through the Directory, against a LOCAL Worker only (127.0.0.1), each from its own address.
//   ARENA_ORIGIN=http://127.0.0.1:8812 node loadtest/cw-join.mjs <joins> <perSecond> <holdSeconds>
// Results: docs/launch-readiness.md, "Spike measurements".
import { PROTO } from '../public/crumbwar/shared/config.js';
import { SNAP, WELCOME } from '../public/crumbwar/shared/proto.js';
import { performance } from 'node:perf_hooks';
const origin = process.env.ARENA_ORIGIN ?? 'http://127.0.0.1:8812';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('local only');
const [N, rate, hold] = process.argv.slice(2).map(Number);
const opened = [], welcomed = [], firstMsg = [], fails = {}, sockets = [];
let n = 0, ending = false;
const t0 = performance.now();
await new Promise(done => {
  const timer = setInterval(() => {
    const due = Math.floor((performance.now() - t0) / 1000 * rate);
    while (n < Math.min(due, N)) {
      const i = n++, t = performance.now();
      const ws = new WebSocket(`${origin.replace('http', 'ws')}/crumbwar/play?v=${PROTO}`, { headers: { Origin: origin, 'CF-Connecting-IP': `10.9.${i >> 8}.${i & 255}` } });
      ws.binaryType = 'arraybuffer';
      // The room sends WELCOME before the first SNAP: count each by type (F19). This script sends no pings, so a hold
      // longer than the room's 8 s ping deadline ends in 4004; any close before the hold ends is a failure.
      let welcome = false, got = false;
      ws.onopen = () => opened.push(performance.now() - t);
      ws.onmessage = e => {
        const type = new Uint8Array(e.data)[0];
        if (type === WELCOME && !welcome) { welcome = true; welcomed.push(performance.now() - t); }
        if (type === SNAP && !got) { got = true; firstMsg.push(performance.now() - t); }
      };
      ws.onerror = e => { fails[e.message || 'error'] = (fails[e.message || 'error'] || 0) + 1; };
      ws.onclose = e => { if (!ending) { const key = 'close ' + e.code + (got ? ' after snapshot' : welcome ? ' after welcome' : ''); fails[key] = (fails[key] || 0) + 1; } };
      sockets.push(ws);
    }
    if (n >= N) { clearInterval(timer); setTimeout(done, hold * 1000); }
  }, 5);
});
const pct = (a, p) => { a.sort((x, y) => x - y); return a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(0) : null; };
ending = true;
console.log(JSON.stringify({ joins: N, rate, opened: opened.length, welcomed: welcomed.length, gotSnapshot: firstMsg.length, openP50: pct(opened, .5), openP95: pct(opened, .95), firstMsgP95: pct(firstMsg, .95), fails }));
for (const ws of sockets) try { ws.close(); } catch {}
setTimeout(() => process.exit(0), 500);
