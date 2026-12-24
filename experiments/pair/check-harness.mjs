// Shared by the browser checks of Know Each Other (link-check.mjs, entry-check.mjs, page-check.mjs): a static server for
// experiments/, the real table (workers/lab-ai Table class and handleTable) in this process behind Playwright's WebSocket
// routing, and a phone (one browser context with the lab and the club server stood in for). No deployed server is touched.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { answerLab, allowLocalSend } from '../kit/check/lab-record.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..'), worker = resolve(root, '../workers/lab-ai/src');
export const SHOTS = process.env.SHOTS || join(process.env.TMPDIR || '/tmp', 'pair-link-shots');
await mkdir(SHOTS, { recursive: true });

// ---------------------------------------------------------------- the real table, off the platform (as in workers/lab-ai/test/table.test.mjs)
let source = await readFile(join(worker, 'index.mjs'), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL(p, 'file://' + worker + '/').href}'`);
const { Table, handleTable } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const NativeResponse = globalThis.Response;
globalThis.Response = class { constructor(body, init) { return init?.status === 101 ? { ...init, body } : new NativeResponse(body, init); } };
class ServerSocket {
  constructor() { this.readyState = 1; this.attachment = null; this.out = []; this.to = null; }
  accept() {}
  send(q) { if (this.readyState !== 1) throw new Error('closed'); this.to ? this.to.message(q) : this.out.push(['m', q]); }
  close(code) { if (this.readyState === 3) return; this.readyState = 3; this.to ? this.to.close(code) : this.out.push(['c', code]); }
  attach(to) { this.to = to; for (const [kind, v] of this.out.splice(0)) kind === 'm' ? to.message(v) : to.close(v); }
  serializeAttachment(c) { this.attachment = structuredClone(c); }
  deserializeAttachment() { return structuredClone(this.attachment); }
}
globalThis.WebSocketPair = class { constructor() { this[0] = { server: null }; this[1] = new ServerSocket(); this[0].server = this[1]; } };
export const tables = new Map();
function ctxFor() {
  const kept = new Map();
  return { sockets: [], getWebSockets() { return this.sockets.filter(s => s.readyState === 1); }, acceptWebSocket(ws) { this.sockets.push(ws); },
    blockConcurrencyWhile: fn => fn(),
    storage: { get: async k => structuredClone(kept.get(k)), put: async (k, v) => { kept.set(k, structuredClone(v)); }, deleteAll: async () => { kept.clear(); }, setAlarm: async () => {} } };
}
const env = { TABLE_JOIN: { limit: async () => ({ success: true }) }, TABLE: { idFromName: n => n, get: n => { if (!tables.has(n)) { const t = new Table(ctxFor(), {}); t.queue = Promise.resolve(); tables.set(n, t); } return tables.get(n); } } };
const inOrder = (t, fn) => (t.queue = t.queue.then(fn).catch(e => console.error(e)));

// One page's line to the table, `latency` ms each way plus up to `jitter`, in order. Every frame each way is written to
// net.wire in the order this phone sent or got it: that is what the peek line reads.
function line(net) {
  return async ws => {
    const url = new URL(ws.url()), held = [];
    let server = null, table = null, lastIn = 0, lastOut = 0, open = true;
    const later = (dir, fn) => { const t = Date.now(), at = Math.max(dir === 'in' ? lastIn : lastOut, t + net.latency + Math.random() * net.jitter); if (dir === 'in') lastIn = at; else lastOut = at; setTimeout(fn, at - t); };
    ws.onMessage(text => { net.wire.push(['sent', text]); server ? later('in', () => server.readyState === 1 && inOrder(table, () => table.webSocketMessage(server, text))) : held.push(text); });
    ws.onClose(() => { open = false; if (server) later('in', () => { if (server.readyState === 1) { server.readyState = 3; inOrder(table, () => table.webSocketClose(server, 1000, '')); } }); });
    const res = await handleTable(new Request(`https://play.adamwhite.work${url.pathname}`, { headers: { Origin: 'https://play.adamwhite.work', Upgrade: 'websocket', 'CF-Connecting-IP': '203.0.113.9' } }), env);
    if (res.status !== 101) { ws.close({ code: 1011 }); return; }
    server = res.webSocket.server; table = tables.get(url.pathname.split('/').slice(-2).join('/'));
    server.attach({ message: q => later('out', () => { if (!open) return; net.wire.push(['got', q]); ws.send(q); }), close: code => later('out', () => { open = false; ws.close({ code }).catch(() => {}); }) });
    for (const text of held.splice(0)) inOrder(table, () => table.webSocketMessage(server, text));
  };
}

// ---------------------------------------------------------------- pages
// A check may serve a broken copy of a file (a known bad): setRewrite((path, body) => body or a changed copy).
let rewrite = null;
export const setRewrite = fn => { rewrite = fn; };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
export const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (url.pathname.endsWith('/')) file = join(file, 'index.html');
  try { if (!file.startsWith(root)) throw 0; let body = await readFile(file); if (rewrite) body = rewrite(url.pathname, body); res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); }
  catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
export const base = `http://127.0.0.1:${server.address().port}`;
const require = createRequire(import.meta.url);
const played = (process.env.PLAYWRIGHT ? createRequire(join(resolve(process.env.PLAYWRIGHT), 'package.json')) : require)('playwright');
export const { devices } = played;
export const chromium = process.env.ENGINE === 'webkit' ? played.webkit : played.chromium; // ENGINE=webkit: the same checks in Safari's engine
export const P = (page, fn, arg) => page.evaluate(fn, arg);
export const shot = async (page, name) => { await page.waitForTimeout(450); return page.screenshot({ path: join(SHOTS, `${name}.png`), timeout: 60000 }); };
export async function until(page, fn, what, arg, ms = 20000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); }
  catch { throw new Error(`timed out waiting for: ${what}; state=${JSON.stringify(await P(page, () => { const s = window.pairState?.(); return s && { screen: s.screen, phase: s.phase, i: s.i, link: s.link }; }).catch(() => null))}`); }
}
export const CLUB = 'ABCD2345';
export async function phone(browser, name, device) {
  const context = await browser.newContext({ ...device }), page = await context.newPage(), errors = [], net = { latency: 40, jitter: 30, wire: [] };
  await context.addInitScript(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__sharedLink = d; } }); });
  await context.route('**/*', route => { const u = route.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? route.continue() : route.abort(); });
  const lab = await answerLab(context, base), club = [];
  await allowLocalSend(context);
  await context.routeWebSocket(/\/lab-api\/table\//, line(net));
  // The club server is stood in for (mocked): a new club gets one fixed code, a join answers two members.
  await context.route(/\/lab-api\/club\//, route => {
    const r = route.request(), path = new URL(r.url()).pathname.split('/').pop(), body = r.postDataJSON?.() ?? null;
    club.push({ path, body });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(path === 'make' ? { code: CLUB, name: body?.name ?? '' } : { name: 'x', members: 2 }) });
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !(m.text().startsWith('Failed to load resource') && /\/notes\//.test(m.location()?.url ?? ''))) errors.push(`${m.text()} ${m.location()?.url ?? ''}`); }); // /notes/ is the site's feedback button, not served here
  page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/notes/')) errors.push(`${r.status()} ${r.url()}`); });
  return { name, context, page, errors, net, lab, club };
}
