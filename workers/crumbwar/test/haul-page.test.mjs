// Exercise the real page, transport and kit recorder; the receiver only keeps
// decompressed records in memory. No network, browser, or replacement recorder.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";
import { createHaul } from "../public/crumbwar/haul/sim.js";
import { packFrame } from "../public/crumbwar/haul/wire.js";

function storage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}
async function page(t, { off = false, late = false } = {}) {
  let releaseKit;
  const gate = new Promise((resolve) => {
    releaseKit = resolve;
  });
  const win = new EventTarget(),
    doc = new EventTarget(),
    elements = new Map(),
    received = [],
    sockets = [];
  class Element extends EventTarget {
    constructor(tag = "div") {
      super();
      this.tagName = tag.toUpperCase();
      this.nodeType = 1;
      this.children = [];
      this.dataset = {};
      this.style = {};
      this.classList = { add() {}, remove() {}, toggle() {} };
      this.textContent = "";
      this.hidden = false;
      this.isConnected = true;
    }
    append(...children) {
      for (const c of children) {
        if (typeof c === "string") {
          const text = {
            nodeType: 3,
            textContent: c,
            replaceWith: (e) => {
              this.children[this.children.indexOf(text)] = e;
            },
          };
          this.children.push(text);
        } else this.children.push(c);
      }
    }
    replaceChildren(...children) {
      this.children = [];
      this.append(...children);
    }
    get lastChild() {
      return this.children.at(-1);
    }
    setAttribute(k, v) {
      this[k] = String(v);
    }
    getAttribute(k) {
      return this[k] ?? null;
    }
    getBoundingClientRect() {
      return { top: 0, bottom: 100, height: 100, width: 300 };
    }
    scrollIntoView() {}
    remove() {}
    click() {
      if (!this.disabled) {
        this.onclick?.(new Event("click"));
        this.dispatchEvent(new Event("click"));
      }
    }
    getContext() {
      return new Proxy({}, { get: () => () => {} });
    }
    querySelector(selector) {
      if (selector === ".card") return card;
      if (selector === ".eyebrow") return eyebrow;
      if (selector === "b") return (this.bold ??= new Element("b"));
      const walk = (e, fn) => {
        for (const child of e.children ?? []) {
          if (fn(child)) return child;
          const found = walk(child, fn);
          if (found) return found;
        }
        return null;
      };
      if (selector === ".lab-notice")
        return walk(this, (e) => e.className === "lab-notice");
      if (selector === ".lab-notice span") {
        const p = this.querySelector(".lab-notice");
        return p && walk(p, (e) => e.tagName === "SPAN");
      }
      if (selector === ".lab-notice a") {
        const p = this.querySelector(".lab-notice");
        return p && walk(p, (e) => e.tagName === "A");
      }
      if (selector === "label span") {
        const label = walk(this, (e) => e.tagName === "LABEL");
        return label && walk(label, (e) => e.tagName === "SPAN");
      }
      if (selector === "a") return walk(this, (e) => e.tagName === "A");
      return null;
    }
    querySelectorAll(selector) {
      return selector === "a" ? links : [];
    }
  }
  doc.getElementById = (id) => {
    if (!elements.has(id)) {
      const e = new Element();
      e.id = id;
      elements.set(id, e);
    }
    return elements.get(id);
  };
  doc.createElement = (tag) => new Element(tag);
  const card = new Element(),
    eyebrow = new Element(),
    brand = new Element(),
    left = new Element(),
    right = new Element(),
    scoreboard = new Element();
  const links = ["/crumbwar/", "/crumbwar/feast/", "/crumbwar/rush/"].map(
    (path) => {
      const a = new Element("a");
      a.href = "https://play.example" + path;
      return a;
    },
  );
  doc.getElementById("play").disabled = true;
  const buttons = [];
  for (let crew = 0; crew < 2; crew++)
    for (const job of ["haul", "sugar"]) {
      const b = doc.getElementById(
        `crew-${crew}-${job === "haul" ? "pull" : "sugar"}`,
      );
      b.dataset.crew = String(crew);
      b.dataset.order = job;
      buttons.push(b);
    }
  doc.querySelector = (selector) =>
    ({
      ".brand b": brand,
      ".arena-label.left": left,
      ".arena-label.right": right,
      ".scoreboard": scoreboard,
    })[selector] ?? null;
  doc.querySelectorAll = (selector) =>
    selector === "[data-order]"
      ? buttons
      : selector === 'a[href^="/crumbwar/"]'
        ? links
        : [];
  doc.documentElement = {};
  doc.body = new Element("body");
  doc.visibilityState = "visible";
  doc.hidden = false;
  const url = new URL("https://play.example/crumbwar/haul/");
  class Socket {
    static OPEN = 1;
    readyState = 1;
    sent = [];
    constructor() {
      sockets.push(this);
    }
    send(data) {
      this.sent.push(data);
    }
    close() {
      this.readyState = 3;
    }
    receive(data) {
      this.onmessage({
        data: typeof data === "string" ? data : JSON.stringify(data),
      });
    }
  }
  const originals = new Map();
  const globals = {
    __haulKitGate: gate,
    window: win,
    document: doc,
    location: url,
    navigator: { language: "en", languages: ["en"], maxTouchPoints: 1 },
    history: { replaceState() {} },
    localStorage: storage(off ? { "hf-lab-recording-off": "1" } : {}),
    sessionStorage: storage(),
    innerWidth: 320,
    innerHeight: 568,
    devicePixelRatio: 1,
    WebSocket: Socket,
    addEventListener: win.addEventListener.bind(win),
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: () => 1,
    setInterval: () => 1,
    clearInterval: () => {},
    fetch: async (_url, opts) => {
      received.push(JSON.parse(gunzipSync(Buffer.from(opts.body)).toString()));
      return { status: 200 };
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  }
  const hooks = registerHooks({
    resolve(spec, context, next) {
      if (spec === "/kit/lab.js" && late) {
        const path = new URL("../../../experiments/kit/lab.js", import.meta.url)
          .href;
        const source = `await globalThis.__haulKitGate; export { lab } from ${JSON.stringify(path)}; // ${t.name}`;
        return {
          shortCircuit: true,
          url: "data:text/javascript," + encodeURIComponent(source),
        };
      }
      if (spec.startsWith("/kit/"))
        return next(
          new URL("../../../experiments/kit/" + spec.slice(5), import.meta.url)
            .href,
          context,
        );
      return next(spec, context);
    },
  });
  t.after(() => {
    hooks.deregister();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  await import(
    "../public/crumbwar/haul/haul.js?test=" + encodeURIComponent(t.name)
  );
  if (!late)
    for (let i = 0; i < 50 && doc.getElementById("play").disabled; i++)
      await new Promise((resolve) => setImmediate(resolve));
  return {
    doc,
    sockets,
    received,
    releaseKit,
    click: (id) => doc.getElementById(id).click(),
  };
}
async function flush(received, count) {
  for (
    let i = 0;
    i < 100 &&
    received.filter((r) => r.kind === "run" && r.data.final).length < count;
    i++
  )
    await new Promise((resolve) => setTimeout(resolve, 5));
  return received.filter((r) => r.kind === "run" && r.data.final);
}
function frame(ws, s, round, events = []) {
  ws.receive(packFrame(s, round, [true, true], events));
}

test("real recorder records the visible notice, player and rival events, result and next rematch", async (t) => {
  const p = await page(t);
  assert.ok(p.doc.getElementById("lab").querySelector(".lab-notice"));
  assert.equal(p.doc.getElementById("play").disabled, false);
  p.click("play");
  const ws = p.sockets[0];
  assert.ok(ws);
  ws.receive({ kind: "welcome", room: "room", token: "private", seat: 0 });
  const s = createHaul(1);
  frame(ws, s, 1);
  const events = [
    { type: "order", tick: 1, seat: 0, crew: 0, job: "haul" },
    { type: "order", tick: 2, seat: 1, crew: 1, job: "sugar" },
    { type: "grip", tick: 3, seat: 0, crew: 0, attached: true },
    { type: "bank", tick: 4, seat: 1, crew: 1, kind: "sugar", value: 1 },
  ];
  s.tick = 5;
  s.banks = [0, 1];
  frame(ws, s, 1, events);
  s.tick = 900;
  s.result = { winner: 1 };
  frame(ws, s, 1, [{ type: "horn", tick: 900, winner: 1, banks: [0, 1] }]);
  let runs = await flush(p.received, 1);
  assert.equal(runs.length, 1);
  const first = runs[0];
  assert.equal(first.game, "crumbwar");
  assert.equal(first.data.outcome, "lost");
  assert.equal(first.data.start.mode, "haul");
  const gameEvents = first.data.events;
  assert.deepEqual(
    gameEvents.filter((e) => e.type === "order").map((e) => e.data.seat),
    [0, 1],
  );
  assert.ok(gameEvents.some((e) => e.type === "grip" && e.data.seat === 0));
  assert.ok(gameEvents.some((e) => e.type === "bank" && e.data.seat === 1));
  assert.ok(gameEvents.some((e) => e.type === "horn" && e.data.winner === 1));
  p.click("rematch");
  assert.ok(ws.sent.some((s) => s === '[1,"again"]'));
  const next = createHaul(2, { round: 2 });
  frame(ws, next, 2);
  assert.equal(p.doc.getElementById("timer").textContent, "0:41");
  next.tick = next.difficulty.roundTicks;
  next.result = { winner: 0 };
  frame(ws, next, 2, [{ type: "horn", tick: next.tick, winner: 0, banks: [0, 0] }]);
  runs = await flush(p.received, 2);
  assert.equal(runs.length, 2);
  assert.equal(runs[1].data.outcome, "won");
  assert.equal(runs[1].data.start.round, 2);
  assert.ok(runs[1].data.events.some((e) => e.type === "rematch"));
});

test("kit opt-out prevents posting the completed run", async (t) => {
  const p = await page(t, { off: true });
  p.click("play");
  const ws = p.sockets[0];
  ws.receive({ kind: "welcome", room: "room", token: "private", seat: 0 });
  const s = createHaul(1);
  frame(ws, s, 1);
  s.tick = 900;
  s.result = { winner: null };
  frame(ws, s, 1, [{ type: "horn", tick: 900, winner: null }]);
  const runs = await flush(p.received, 1);
  assert.equal(runs.length, 0);
});

test("delayed kit allows unrecorded play after fallback and never arms the visit", async (t) => {
  const p = await page(t, { late: true });
  p.click("play");
  assert.equal(p.sockets.length, 0);
  assert.equal(p.received.length, 0);
  await new Promise((resolve) => setTimeout(resolve, 1250));
  p.click("play");
  assert.equal(p.sockets.length, 1, "fallback opens an unrecorded match");
  const ws = p.sockets[0];
  ws.receive({ kind: "welcome", room: "room", token: "private", seat: 0 });
  const s = createHaul(1);
  frame(ws, s, 1);
  p.releaseKit();
  for (
    let i = 0;
    i < 100 && !p.doc.getElementById("lab").querySelector(".lab-notice");
    i++
  )
    await new Promise((resolve) => setImmediate(resolve));
  assert.ok(p.doc.getElementById("lab").querySelector(".lab-notice"));
  s.tick = 900;
  s.result = { winner: 0 };
  frame(ws, s, 1, [{ type: "horn", tick: 900, winner: 0 }]);
  assert.equal((await flush(p.received, 1)).length, 0);
});

test("a replacement table starts a fresh visit even when the round number matches", async t => {
  const p = await page(t);
  p.click("play");
  const first = p.sockets[0];
  first.receive({ kind: "welcome", room: "one", token: "private-one", seat: 1 });
  const old = createHaul(1);
  frame(first, old, 1);
  old.banks[1] = 3;
  old.tick = 110;
  frame(first, old, 1);
  first.onclose({ code: 1006 });
  await new Promise(resolve => setTimeout(resolve, 300));
  const other = p.sockets[1];
  other.receive({ kind: "welcome", room: "two", token: "private-two", seat: 0 });
  p.click("crew-0-pull");
  p.click("rematch");
  assert.deepEqual(other.sent, [], "no stale order can precede the new table's first frame");
  const next = createHaul(5);
  frame(other, next, 1);
  next.result = { winner: 0 };
  frame(other, next, 1);
  const runs = await flush(p.received, 2);
  assert.deepEqual(runs.map(r => r.data.outcome), ["lost-connection", "won"]);
  assert.deepEqual(runs.map(r => r.data.start.colony), [1, 0]);
  assert.ok(runs.every(r => !r.data.events.some(e => e.type === "resync")));
});
