// Run the real Room methods in Node with a mock Durable Object host and a controllable clock.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { createWorld } from '../../src/sim.mjs';

const base = 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
const hook = registerHooks({ resolve(spec, context, next) {
  return spec === 'cloudflare:workers' ? { url: 'data:text/javascript,' + encodeURIComponent(base), shortCircuit: true } : next(spec, context);
} });
const { Room, Directory, default: worker } = await import('../../src/index.mjs');
hook.deregister();
export { Directory, Room, worker };

export function mockRoom(t, mode = 'classic') {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100_000 });
  class Socket {
    sent = [];
    send(bytes) { this.sent.push(bytes.slice()); }
    close(code) { this.closed = code; }
  }
  const oldPair = globalThis.WebSocketPair;
  globalThis.WebSocketPair = class { 0 = new Socket(); 1 = new Socket(); };
  t.after(() => { if (oldPair) globalThis.WebSocketPair = oldPair; else delete globalThis.WebSocketPair; });
  const OriginalResponse = globalThis.Response;
  globalThis.Response = class {
    constructor(body, init) { if (init?.status === 101) Object.assign(this, init); else return new OriginalResponse(body, init); }
  };
  t.after(() => { globalThis.Response = OriginalResponse; });
  const ctx = { getWebSockets: () => [], acceptWebSocket() {}, waitUntil() {}, storage: { sql: { exec: () => ({ toArray: () => [] }) } } };
  const room = new Room(ctx, { DIRECTORY: { getByName: () => ({ report: async () => {} }) } });
  room.mode = mode;
  room.world = createWorld(3, mode);
  return room;
}

export async function join(room, query = '') {
  const response = await room.fetch(new Request(`https://room/?name=enam-0&mode=${room.mode}&${query}`));
  assert.equal(response.status, 101);
  return [...room.clients.values()].at(-1);
}
