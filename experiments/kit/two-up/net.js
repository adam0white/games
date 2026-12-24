// The server's own rooms and tables, run inside the tab. rooms.js is built from workers/lab-ai (scripts/room-bundle.mjs);
// this file stands in for the platform under it: sockets, storage and alarms, kept in memory only.
// Loaded by the page above the two frames, never by a game: it replaces this window's Response, which refuses status 101.
const NativeResponse = globalThis.Response;
globalThis.Response = class extends NativeResponse {
  constructor(body, init) { if (init?.status === 101) return { status: 101, webSocket: init.webSocket }; super(body, init); }
};
class ServerSocket {
  readyState = 1; attachment = null; out = []; to = null;
  accept() {}
  send(text) { if (this.readyState !== 1) throw new Error('closed'); this.to ? this.to.message(text) : this.out.push(['message', text]); }
  close(code = 1000) { if (this.readyState === 3) return; this.readyState = 3; this.to ? this.to.close(code) : this.out.push(['close', code]); }
  attach(to) { this.to = to; for (const [kind, value] of this.out.splice(0)) to[kind](value); }
  serializeAttachment(value) { this.attachment = structuredClone(value); }
  deserializeAttachment() { return structuredClone(this.attachment); }
}
globalThis.WebSocketPair = class { constructor() { this[1] = new ServerSocket(); this[0] = { server: this[1] }; } };

export async function rooms() {
  const { Room, Table, handleRoom, handleTable } = await import('./rooms.js');
  const space = Kind => {
    const kept = new Map();
    return { kept, idFromName: name => name, get(name) {
      if (!kept.has(name)) {
        const values = new Map(), sockets = []; let timer = null, object;
        const run = fn => (object.queue = object.queue.then(fn).catch(error => console.error(error)));
        const ctx = {
          getWebSockets: () => sockets.filter(s => s.readyState === 1), acceptWebSocket: s => { sockets.push(s); }, blockConcurrencyWhile: fn => fn(),
          storage: {
            get: async k => structuredClone(values.get(k)), put: async (k, v) => { values.set(k, structuredClone(v)); }, deleteAll: async () => { values.clear(); },
            setAlarm: async at => { clearTimeout(timer); timer = setTimeout(() => run(() => object.alarm()), Math.max(0, at - Date.now())); },
          },
        };
        object = new Kind(ctx, {}); object.queue = Promise.resolve(); object.run = run; kept.set(name, object);
      }
      return kept.get(name);
    } };
  };
  const yes = { limit: async () => ({ success: true }) }, env = { TABLE_JOIN: yes, ROOM: space(Room), TABLE: space(Table) };

  // One page's connection. `page` gets open(), message(text) and close(code, clean); both directions keep their order.
  return function connect(path, page, ms = 15) {
    const later = fn => setTimeout(fn, ms), isTable = path.startsWith('/lab-api/table/');
    let server = null, object = null, over = false;
    const end = (code, clean) => { if (over) return; over = true; page.close(code, clean); };
    const gone = code => { if (server?.readyState !== 1) return; server.readyState = 3; object.run(() => object.webSocketClose(server, code, '')); };
    later(async () => {
      if (over) return;
      // A plain object: a browser's Request drops the Origin and Upgrade headers the handlers read.
      const request = { url: location.origin + path, method: 'GET', headers: new Headers({ Origin: location.origin, Upgrade: 'websocket' }) };
      const res = await (isTable ? handleTable : handleRoom)(request, env);
      if (over) return;
      if (res.status !== 101) { end(1006, false); return; }
      server = res.webSocket.server; object = (isTable ? env.TABLE : env.ROOM).kept.get(new URL(request.url).pathname.split('/').slice(-2).join('/'));
      page.open();
      server.attach({ message: text => later(() => { if (!over) page.message(text); }), close: code => later(() => { end(code, true); object.run(() => object.webSocketClose(server, code, '')); }) }); // the browser's answer to a close reaches the room too
    });
    return {
      send: text => later(() => { if (server?.readyState === 1) object.run(() => object.webSocketMessage(server, text)); }),
      close: code => later(() => { gone(code); end(code, true); }),
      cut: () => { gone(1006); end(1006, false); }, // the line dropped, as on a phone that loses its network
    };
  };
}
