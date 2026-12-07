// Not a check by itself: named *-check.mjs so the build leaves it out (scripts/build.mjs).
// The real relay room (workers/lab-ai Room and handleRoom) off the platform, for page checks of a match by link:
// `context.routeWebSocket(/\/lab-api\/room\//, line(net))` sends a page's room socket here. Shared by link-check.mjs and
// experiments/today/check.mjs (lab-7rr). Importing it replaces globalThis.Response and sets globalThis.WebSocketPair.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// ---------------------------------------------------------------- the real relay room, off the platform (as in workers/lab-ai/test)
let source = await readFile(resolve(root, '../workers/lab-ai/src/index.mjs'), 'utf8');
source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }')
  .replace(/from '(\.\/[^']+)'/g, (_, p) => `from '${new URL(p, 'file://' + resolve(root, '../workers/lab-ai/src') + '/').href}'`);
const { Room, handleRoom } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const NativeResponse = globalThis.Response;
globalThis.Response = class { constructor(body, init) { return init?.status === 101 ? { ...init, body } : new NativeResponse(body, init); } };
class ServerSocket { // the server's end; frames wait until the bridge to the page is attached
  constructor() { this.readyState = 1; this.attachment = null; this.out = []; this.to = null; }
  accept() {}
  send(q) { if (this.readyState !== 1) throw new Error('closed'); this.to ? this.to.message(q) : this.out.push(['m', q]); }
  close(code) { if (this.readyState === 3) return; this.readyState = 3; this.to ? this.to.close(code) : this.out.push(['c', code]); }
  attach(to) { this.to = to; for (const [kind, v] of this.out.splice(0)) kind === 'm' ? to.message(v) : to.close(v); }
  serializeAttachment(c) { this.attachment = structuredClone(c); }
  deserializeAttachment() { return structuredClone(this.attachment); }
}
globalThis.WebSocketPair = class { constructor() { this[0] = { server: null }; this[1] = new ServerSocket(); this[0].server = this[1]; } };
export const rooms = new Map();
const ctxFor = () => ({ sockets: [], getWebSockets() { return this.sockets.filter(s => s.readyState === 1); }, acceptWebSocket(ws) { this.sockets.push(ws); }, storage: { setAlarm: async () => {} } });
const env = { PER_IP: { limit: async () => ({ success: true }) }, TABLE_JOIN: { limit: async () => ({ success: true }) }, ROOM: { idFromName: n => n, get: n => { if (!rooms.has(n)) rooms.set(n, new Room(ctxFor(), {})); return rooms.get(n); } } };

// One page's line to the room: `latency` ms each way plus up to `jitter`, in order (a socket keeps order).
export function line(net) {
  return async ws => {
    const path = new URL(ws.url()).pathname + new URL(ws.url()).search, held = [];
    let server = null, room = null, lastIn = 0, lastOut = 0, open = true;
    const later = (dir, fn) => { const t = Date.now(), at = Math.max(dir === 'in' ? lastIn : lastOut, t + net.latency + Math.random() * net.jitter); if (dir === 'in') lastIn = at; else lastOut = at; setTimeout(fn, at - t); };
    ws.onMessage(text => { if (!net.cut) (server ? later('in', () => server.readyState === 1 && room.webSocketMessage(server, text)) : held.push(text)); });
    // A close arrives after the frames sent before it, as on a real socket.
    ws.onClose(() => { open = false; if (server) later('in', () => { if (server.readyState === 1) { server.readyState = 3; room.webSocketClose(server, 1000, ''); } }); });
    net.sockets.add(ws);
    while (net.cut) await new Promise(r => setTimeout(r, 50)); // the line is down: the socket hangs until it is back
    const res = await handleRoom(new Request(`https://play.adamwhite.work${path}`, { headers: { Origin: 'https://play.adamwhite.work', Upgrade: 'websocket', 'CF-Connecting-IP': '203.0.113.9' } }), env);
    if (res.status !== 101) { ws.close({ code: 1011 }); return; }
    server = res.webSocket.server; room = rooms.get(new URL(ws.url()).pathname.split('/').slice(-2).join('/'));
    server.attach({ message: q => later('out', () => open && !net.cut && ws.send(q)), close: code => later('out', () => { open = false; ws.close({ code }).catch(() => {}); }) });
    for (const text of held.splice(0)) room.webSocketMessage(server, text);
  };
}
// Drops every socket on this line (as a phone that loses its network) and keeps new ones hanging until `up()`.
export async function cutLine(net) {
  net.cut = true;
  for (const ws of net.sockets) await ws.close({ code: 1011 }).catch(() => {});
  net.sockets.clear();
}
