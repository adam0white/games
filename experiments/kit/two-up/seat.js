// One player's frame on /kit/two-up/. It gives this window its own storage and room connections, then loads the real game
// page into it. Everything a game could use to find the browser's first player is replaced before the game's first script
// runs. The storage itself is kept by the page above (main.js), so it outlives a reload of this frame.
// A classic script: it must finish before any game script starts.
(() => {
  const here = location.pathname, frame = window.frameElement, home = window.parent === window ? null : window.parent;
  const api = home?.twoUp, seat = Number(frame?.dataset.seat);
  // Opened by itself, or where the game's own navigations cannot be caught: stop, so no game ever runs here on the real saves.
  if (!api || !seat || !window.navigation) { document.write('This page only works inside /kit/two-up/, in a browser with the Navigation API.'); return; }
  const me = api.player(seat), put = (on, name, value) => Object.defineProperty(on, name, { configurable: true, enumerable: true, writable: true, value });

  // ---- storage
  function storage(map, told) {
    const methods = {
      getItem: k => map.get(String(k)) ?? null,
      setItem: (k, v) => { k = String(k); v = String(v); const old = map.get(k) ?? null; map.set(k, v); if (old !== v) told(k, old, v); },
      removeItem: k => { k = String(k); const old = map.get(k) ?? null; if (map.delete(k)) told(k, old, null); },
      clear: () => { if (map.size) { map.clear(); told(null, null, null); } },
      key: i => [...map.keys()][i] ?? null,
    };
    return new Proxy(Object.create(Storage.prototype), {
      get: (_, k) => k === 'length' ? map.size : typeof k === 'symbol' ? undefined : Object.hasOwn(methods, k) ? methods[k] : map.get(k),
      set: (_, k, v) => { methods.setItem(k, v); return true; },
      has: (_, k) => typeof k === 'string' && (map.has(k) || k === 'length' || Object.hasOwn(methods, k)),
      deleteProperty: (_, k) => { methods.removeItem(k); return true; },
      ownKeys: () => [...map.keys()],
      getOwnPropertyDescriptor: (_, k) => map.has(k) ? { configurable: true, enumerable: true, writable: true, value: map.get(k) } : undefined,
    });
  }
  put(window, 'localStorage', storage(me.local, (key, oldValue, newValue) => api.stored(seat, { key, oldValue, newValue })));
  put(window, 'sessionStorage', storage(me.session, () => {}));
  put(window, 'indexedDB', { databases: async () => [], open() { throw new DOMException('no databases for this player', 'SecurityError'); }, deleteDatabase() { throw new DOMException('no databases for this player', 'SecurityError'); } });
  Object.defineProperty(document, 'cookie', { configurable: true, get: () => '', set: () => {} });
  const Channel = window.BroadcastChannel;
  put(window, 'BroadcastChannel', class extends Channel { #name; constructor(name) { super(`two-up:${me.id}:${name}`); this.#name = String(name); } get name() { return this.#name; } });
  if (navigator.locks) {
    const locks = navigator.locks, own = name => `two-up:${me.id}:${name}`;
    put(navigator, 'locks', { request: (name, ...rest) => locks.request(own(name), ...rest), query: () => locks.query() });
  }

  // The browser's own service worker and offline copies are the first player's too (kit/offline.js would remove them).
  put(navigator, 'serviceWorker', undefined);
  put(window, 'caches', undefined);

  // ---- the network: no cookies, no passkeys, no visit count, and rooms inside this tab
  const send = window.fetch.bind(window);
  put(window, 'fetch', (input, init) => send(input, { ...init, credentials: 'omit' }));
  put(navigator, 'sendBeacon', () => true);
  put(navigator, 'credentials', undefined);
  put(window, 'doNotTrack', '1'); // kit/visit.js counts nothing
  const Native = window.WebSocket;
  class RoomSocket extends EventTarget {
    static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
    readyState = 0; onopen = null; onmessage = null; onclose = null; onerror = null; #line;
    constructor(url) {
      super(); this.url = String(url);
      const tell = event => { this['on' + event.type]?.(event); this.dispatchEvent(event); };
      this.#line = api.connect(seat, new URL(url).pathname + new URL(url).search, {
        open: () => { this.readyState = 1; tell(new Event('open')); },
        message: data => { if (this.readyState === 1) tell(new MessageEvent('message', { data })); },
        close: (code, clean) => { if (this.readyState === 3) return; this.readyState = 3; if (!clean) tell(new Event('error')); tell(new CloseEvent('close', { code, wasClean: clean })); },
      });
    }
    send(text) { if (this.readyState === 0) throw new DOMException('still connecting', 'InvalidStateError'); if (this.readyState === 1) this.#line.send(String(text)); }
    close(code = 1000) { if (this.readyState < 2) { this.readyState = 2; this.#line.close(code); } }
  }
  put(window, 'WebSocket', new Proxy(Native, { construct: (_, [url, ...rest]) => /^\/lab-api\/(room|table)\//.test(new URL(url, location.href).pathname) ? new RoomSocket(url) : new Native(url, ...rest) }));

  // ---- links a game hands on are shown above the frame
  put(navigator, 'share', async data => { api.shared(seat, data?.url ?? data?.text ?? ''); });
  put(navigator, 'canShare', () => false);
  put(navigator, 'clipboard', { writeText: async text => { api.shared(seat, String(text)); }, readText: async () => '' });

  // ---- leaving the page: every navigation goes back through main.js, which loads it into a fresh frame document
  const leave = url => api.go(seat, new URL(url, location.href).href);
  put(window, 'open', url => { if (url) leave(url); return null; });
  navigation.addEventListener('navigate', e => {
    if (e.destination.sameDocument || new URL(e.destination.url).pathname === here) return;
    e.preventDefault(); if (e.downloadRequest === null) leave(e.destination.url);
  });
  const listen = () => {
    addEventListener('click', e => { const a = e.target.closest?.('a[href][target]'); if (a && a.target !== '_self' && !e.defaultPrevented) { e.preventDefault(); leave(a.href); } });
    // The real browser's own storage events are the first player's: this player never sees them.
    addEventListener('storage', e => { if (e.isTrusted) e.stopImmediatePropagation(); }, true);
    // While the page is away its history entry names this file, not the game: a browser that brings the frame back from its
    // history then comes through here again, never to the game page on the first player's saves.
    let game = '';
    addEventListener('pagehide', () => {
      api.left(seat, window);
      game = location.pathname + location.search + location.hash; history.replaceState(history.state, '', `${here}#${game}`);
    });
    addEventListener('pageshow', e => { if (e.persisted && game) history.replaceState(history.state, '', game); });
  };

  // ---- the game page. document.open() keeps this window (and all of the above) and drops its listeners, so those come after.
  addEventListener('load', async () => {
    const to = new URL(location.hash.slice(1), location.origin);
    let res, text;
    try { res = await send(to.href.split('#')[0], { credentials: 'omit', cache: 'no-store' }); text = await res.text(); } catch { api.said(seat, 'Could not load the page.'); return; }
    const at = new URL(res.url); at.hash = to.hash;
    if (!res.ok || !api.allowed(at.href)) { api.said(seat, `Could not open ${at.pathname} (${res.status}).`); return; }
    history.replaceState(null, '', at.href);
    document.open(); listen(); document.write(text); document.close();
    api.ready(seat, window);
  }, { once: true });
})();
