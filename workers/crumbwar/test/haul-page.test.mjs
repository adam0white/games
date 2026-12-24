// Exercise the real page, transport and kit recorder; the receiver only keeps
// decompressed records in memory. No network, browser, or replacement recorder.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rememberBotTipChange, rememberHomeChange, rememberPlayNotice } from "../public/haul/play/entry.js";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";
import { CRACKER_VALUE, FRAME_EVERY, SPENDS, createHaul, setPull, stepHaul } from "../public/haul/play/sim.js";
import { HAUL_VERSION, PRACTICE_MODE, packFrame } from "../public/haul/play/wire.js";

function storage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}
async function page(t, { off = false, late = false, search = "", saved = {}, lobbyClick, changedTips = false, changedHome = false, noSettings = false, beaten = [], earlyTimer = 0, offline = false, scriptedPractice = false, homeModule } = {}) {
  let releaseKit, animationFrame;
  const fills = [], faces = [], labels = [], labelPositions = [], ants = [];
  const rings = [], loads = [], nests = [];
  let lastRect, lastCircle;
  const drawing = new Proxy({
    translate(x, y) { this.origin = { x, y }; },
    rotate(angle) { this.heading = angle; },
    ellipse(x, y, rx) {
      if (this.fillStyle === "#53694a" || this.fillStyle === "#925949")
        nests.push({ x, y, radius: rx });
      // The abdomen ellipse spans 0.98 body units. Abdomen tip to head spans 1.78.
      if (this.fillStyle === "#473329") ants.push({ ...this.origin, angle: this.heading, length: rx / .49 * 1.78 });
    },
    arc(x, y, radius) { lastCircle = { x, y, radius }; },
    stroke() { if (this.strokeStyle === "#fff3aa") rings.push(lastCircle); },
    fillRect(x, y, w, h) { if (this.fillStyle === "#5b4933") loads.push({ x, y, w, h }); },
    roundRect(x, y, w, h) { lastRect = { x, y, w, h }; },
    fillText(label, x, y) { labels.push(String(label)); labelPositions.push({ label, x, y }); },
    fill() {
      fills.push(this.fillStyle);
      if (this.fillStyle === "#e4b970") faces.push({ ...lastRect, origin: { ...this.origin } });
    },
    measureText(label) { return { width: String(label).length * 7 }; },
  }, { get: (target, key) => target[key] ?? (() => {}) });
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
      this.parentElement = null;
    }
    get isConnected() {
      return this === doc.body || this.parentElement?.isConnected === true;
    }
    remove() {
      if (this.parentElement) {
        const siblings = this.parentElement.children;
        siblings.splice(siblings.indexOf(this), 1);
        this.parentElement = null;
      }
    }
    replaceWith(next) {
      next.remove();
      const parent = this.parentElement;
      parent.children[parent.children.indexOf(this)] = next;
      next.parentElement = parent;
      this.parentElement = null;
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
        } else {
          c.remove();
          c.parentElement = this;
          this.children.push(c);
        }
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
      if (this.id === "field") return { top: 0, bottom: 216, height: 216, width: 366 };
      return { top: 0, bottom: 100, height: 100, width: 300 };
    }
    // The kit records only after its notice was laid out (lab-7rr): a node inside a hidden card is not.
    checkVisibility() {
      for (let e = this; e; e = e.parentElement) if (e.hidden) return false;
      return this.isConnected;
    }
    scrollIntoView() {}
    click() {
      if (!this.disabled) {
        this.onclick?.(new Event("click"));
        this.dispatchEvent(new Event("click"));
      }
    }
    getContext() {
      return drawing;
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
    get href() { return this.link; }
    set href(value) { this.link = new URL(value, "https://play.example/").href; }

  }
  doc.getElementById = (id) => {
    if (!elements.has(id)) {
      const e = new Element();
      e.id = id;
      elements.set(id, e);
      doc.body?.append(e);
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
  doc.getElementById("play").disabled = true;
  doc.querySelector = (selector) =>
    ({
      ".brand b": brand,
      ".arena-label.left": left,
      ".arena-label.right": right,
      ".scoreboard": scoreboard,
    })[selector] ?? null;
  doc.querySelectorAll = () => [];
  doc.documentElement = {};
  doc.body = new Element("body");
  doc.body.append(...elements.values());
  // As in play/index.html: the notice host sits on the welcome card, which is hidden during play.
  doc.getElementById("welcome").append(doc.getElementById("lab"));
  doc.visibilityState = "visible";
  doc.hidden = false;
  // Use the mounted game shell for manual-entry tests. Direct play URLs exercise
  // the welcome panel, one-tap modes, and the invite redirect.
  const url = new URL((search ? "/haul/play/" : "/haul/") + search, "https://play.example");
  const visits = [];
  url.assign = value => visits.push(value);
  url.replace = value => visits.push(value);
  class Socket {
    static OPEN = 1;
    readyState = 1;
    sent = [];
    constructor(url) {
      this.url = new URL(url);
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
  const timers = new Set(), intervals = new Map(), schedule = globalThis.setTimeout;
  const globals = {
    setTimeout(fn, delay, ...args) {
      // earlyTimer: the page's 801 ms rematch timer fires that many ms early, as a timer sometimes does by a millisecond.
      const timer = schedule(fn, delay === 801 ? delay - earlyTimer : delay, ...args);
      timers.add(timer);
      return timer;
    },
    __haulKitGate: gate,
    window: win,
    document: doc,
    location: url,
    navigator: { language: "en", languages: ["en"], maxTouchPoints: 1 },
    history: { replaceState() {} },
    localStorage: storage({ ...saved, ...(off ? { "hf-lab-recording-off": "1" } : {}) }),
    sessionStorage: storage(),
    innerWidth: 320,
    innerHeight: 568,
    devicePixelRatio: 1,
    WebSocket: Socket,
    addEventListener: win.addEventListener.bind(win),
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: callback => { if (callback.name === "draw") animationFrame = callback; return 1; },
    setInterval(fn, delay) { const id = Symbol(); intervals.set(id, { fn, delay }); return id; },
    clearInterval: id => intervals.delete(id),
    fetch: async (url, opts) => {
      if (offline) throw Error("offline");
      if (url === '/haul/api/arena/status') return { ok: true,
        json: async () => ({ bots: beaten.map(id => ({ id, beaten: true })) }) };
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
      if (homeModule && ["/kit/home.js", "../../kit/home.js"].includes(spec)) return homeModule();
      if (spec === "./practice-transport.js" && scriptedPractice) {
        // These renderer cases need exact seats, rope events or round numbers.
        const path = new URL("../public/haul/play/transport.js", import.meta.url).href;
        return next("data:text/javascript," + encodeURIComponent(`export { connectHaul as connectPractice } from ${JSON.stringify(path)}`), context);
      }
      if (noSettings && spec === "./options.js") throw new Error("settings unavailable");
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
  t.after(async () => {
    // Each real kit POST is enqueued before asynchronous gzip. Finish those
    // requests while this page still owns fetch, storage and the receiver.
    for (let i = 0; i < 100 && localStorage.getItem("hf-lab-kit-queue"); i++)
      await new Promise(resolve => schedule(resolve, 5));
    const pendingUploads = localStorage.getItem("hf-lab-kit-queue");
    for (const timer of timers) clearTimeout(timer);
    hooks.deregister();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    assert.equal(pendingUploads, null);
  });
  if (changedHome) rememberHomeChange("climb", "doors");
  if (changedTips) rememberBotTipChange("on", "off");
  if (lobbyClick) rememberPlayNotice(lobbyClick, true);
  await import(
    "../public/haul/play/haul.js?test=" + encodeURIComponent(t.name)
  );
  if (!late)
    for (let i = 0; i < 50 && doc.getElementById("play").disabled; i++)
      await new Promise((resolve) => setImmediate(resolve));
  return {
    doc,
    win,
    local: globals.localStorage,
    sockets,
    received,
    releaseKit,
    visits,
    paintedRings: rings,
    paintedLoads: loads,
    paintedNests: nests,
    paintedFaces: faces,
    paintedLabels: labels,
    paintedAnts: ants,
    paintedLabelPositions: labelPositions,
    async waitForPracticeFrame() {
      for (let i = 0; i < 100 && doc.body.dataset.round === undefined; i++)
        await new Promise(resolve => schedule(resolve, 5));
      assert.equal(doc.body.dataset.round, "1", "the first practice frame arrived");
    },
    advancePractice(ticks) {
      for (let i = 0; i < ticks; i++) {
        const tick = [...intervals.values()].find(timer => timer.delay === 50);
        if (!tick) break;
        tick.fn();
      }
    },
    paint(time) {
      rings.length = loads.length = nests.length = 0;
      fills.length = faces.length = labels.length = labelPositions.length = ants.length = 0;
      animationFrame(time);
      return [...fills];
    },
    click: (id) => doc.getElementById(id).click(),
  };
}
// The end card holds Rematch for 800 ms; a fixed sleep raced the page timer on busy CI runners.
async function rematchReady(p) {
  await new Promise(resolve => setTimeout(resolve, 850));
  const button = p.doc.getElementById("rematch");
  for (let i = 0; i < 80 && button.disabled; i++) await new Promise(resolve => setTimeout(resolve, 50));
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
    { type: "slider", tick: 1, seat: 0, pull: 9 },
    { type: "slider", tick: 2, seat: 1, pull: 17 },
    { type: "grip", tick: 3, seat: 0, count: 1 },
    { type: "spend", tick: 3, seat: 1, effect: "grip", cost: 20 },
    { type: "bank", tick: 4, seat: 1, kind: "sugar", value: 10, banks: [0, 10] },
  ];
  s.tick = 5;
  s.banks = [0, 10];
  frame(ws, s, 1, events);
  s.tick = 900;
  s.result = { winner: 1 };
  frame(ws, s, 1, [{ type: "horn", tick: 900, winner: 1, banks: [0, 10] }]);
  let runs = await flush(p.received, 1);
  assert.equal(runs.length, 1);
  const first = runs[0];
  assert.equal(first.game, "crumbwar");
  assert.equal(first.data.outcome, "lost");
  assert.equal(first.data.start.mode, "haul");
  assert.equal(first.data.start.rivalMode, "rival");
  assert.equal(first.data.start.haulVersion, HAUL_VERSION);
  assert.equal(first.data.summary.haulVersion, HAUL_VERSION);
  assert.equal(first.data.summary.opponentScore, 10);
  const gameEvents = first.data.events;
  assert.deepEqual(
    gameEvents.filter(e => e.type === "slider").map(e => [e.data.seat, e.data.pull]),
    [[0, 9], [1, 17]],
  );
  assert.deepEqual(gameEvents.find(e => e.type === "spend").data, { tick: 3, seat: 1, cost: 20, effect: "grip" });
  assert.ok(gameEvents.some((e) => e.type === "grip" && e.data.seat === 0));
  assert.ok(gameEvents.some((e) => e.type === "bank" && e.data.seat === 1));
  assert.ok(gameEvents.some((e) => e.type === "horn" && e.data.winner === 1));
  await rematchReady(p);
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

function moveSlider(p, value, type = "input") {
  const slider = p.doc.getElementById("allocation");
  slider.value = String(value);
  slider.dispatchEvent(new Event(type));
}

test("Practice keeps its mode through a rematch and returns to the unified lobby for Rival", async t => {
  const p = await page(t, { scriptedPractice: true });
  const el = id => p.doc.getElementById(id);
  p.click("language");
  assert.equal(el("practice").textContent, "Antrenör ile öğren · derecesiz");
  p.click("practice");
  const ws = p.sockets[0];
  assert.equal(ws.url.searchParams.get("mode"), PRACTICE_MODE);
  ws.receive({ kind: "welcome", room: "table", token: "token", seat: 0 });
  const s = createHaul(1);
  s.mode = "practice";
  frame(ws, s, 1);
  assert.equal(el("status").textContent, "ALIŞTIRMA");
  s.banks[0] = CRACKER_VALUE + 30;
  s.cracker.owner = 0;
  horn(ws, s);
  assert.equal(el("heap-own-score").textContent, CRACKER_VALUE + 30);
  assert.equal(el("heap-own").textContent, "Şeker 30");
  assert.match(el("end-detail").textContent, /240 puan/);
  assert.equal(el("end-kicker").textContent, "ALIŞTIRMA");
  assert.equal(el("change-rival").hidden, false);
  p.click("change-rival");
  assert.equal(el("welcome").hidden, true, "the horn guard covers mode changes too");
  await rematchReady(p);
  p.click("rematch");
  assert.deepEqual(ws.sent, ['[1,"again"]']);
  const next = createHaul(2, { round: 2 });
  next.mode = "practice";
  frame(ws, next, 2);
  next.result = { winner: null };
  frame(ws, next, 2);
  const runs = await flush(p.received, 2);
  assert.equal(runs.length, 2);
  for (const r of runs) for (const part of [r.data.start, r.data.summary]) {
    assert.equal(part.mode, PRACTICE_MODE);
    assert.equal(part.rivalMode, "practice");
    assert.equal(part.ratingEligible, false);
  }
  await rematchReady(p);
  p.click("change-rival");
  assert.equal(ws.readyState, 3);
  assert.deepEqual(p.visits, ["https://play.example/haul/?lang=tr"]);
});

test("a direct Coach round starts with the network unavailable", async t => {
  const p = await page(t, { search: "?mode=practice&labRunSource=agent", offline: true });
  assert.equal(p.sockets.length, 0);
  assert.equal(p.doc.getElementById("status").textContent, "PRACTICE");
  assert.equal(p.local.getItem("hub:results"), null, "agent practice never writes play evidence");
  assert.equal(p.doc.getElementById("allocation").disabled, false);
  assert.equal(p.doc.getElementById("back").href, "https://play.example/haul/?labRunSource=agent&lang=en");
  moveSlider(p, 12, "change");
  p.advancePractice(10);
  assert.equal(p.doc.body.dataset.accepted, "1");
  p.advancePractice(2000);
  assert.equal(p.doc.getElementById("end").hidden, false);
  assert.ok(p.doc.body.dataset.result);
  assert.equal(p.sockets.length, 0);
});

test("Haul practice writes on the first frame and refreshes on a round after reload", async t => {
  const key = "hub:results", first = Date.parse("2026-12-16T10:00:00Z");
  let now = first;
  t.mock.method(Date, "now", () => now);
  let saved;
  await t.test("first visit", async t => {
    const p = await page(t, { search: "?lang=en", scriptedPractice: true });
    assert.equal(p.local.getItem(key), null);
    p.click("practice");
    const ws = p.sockets[0];
    ws.receive({ kind: "welcome", room: "table", token: "token", seat: 0 });
    assert.equal(p.local.getItem(key), null, "waiting for the first live frame");
    frame(ws, createHaul(1), 1);
    await Promise.resolve();
    saved = p.local.getItem(key);
    assert.deepEqual(JSON.parse(saved), { haul: { runs: 0, wins: 0, last: "started", at: first, wonAt: 0 } });
    now += 1000;
    frame(ws, createHaul(1), 1);
    await Promise.resolve();
    assert.equal(p.local.getItem(key), saved, "another frame in the same round does not write");
    frame(ws, createHaul(2, { round: 2 }), 2);
    await Promise.resolve();
    assert.equal(JSON.parse(p.local.getItem(key)).haul.at, now, "a rematch writes on its first frame");
    assert.equal(JSON.parse(p.local.getItem(key)).haul.runs, 0, "a round left unfinished is not a finished run");
    saved = p.local.getItem(key);
  });
  await t.test("reloaded play page", async t => {
    now += 1000;
    const p = await page(t, { search: "?mode=practice", saved: { [key]: saved } });
    await p.waitForPracticeFrame();
    assert.equal(JSON.parse(p.local.getItem(key)).haul.at, now);
  });
});

test("a finished Haul round, ranked or against a bot, counts once for the sticker book", async t => {
  for (const [kind, winner, last, wins] of [["ranked", 0, "won", 1], ["bot", 1, "lost", 0], ["ranked", null, "tie", 0]]) await t.test(`${kind} ${last}`, async t => {
    const p = await page(t);
    const { start, finishDuel } = await import("../public/haul/play/haul.js?test=" + encodeURIComponent(t.name));
    const { connectDuel } = await import("../public/haul/ranked-transport.js");
    const match = { id: crypto.randomUUID(), kind, ...(kind === "bot" ? { botId: "pollen", rated: true } : {}) };
    start(kind, { noticeSeen: true, connect: callbacks => connectDuel(match, callbacks, {
      phase() {}, result() { finishDuel(last); }, lost() { assert.fail("unexpected disconnect"); },
    }) });
    const [ws] = p.sockets, state = createHaul(1);
    ws.receive({ kind: "welcome", seat: 0, mode: kind === "bot" ? "practice" : "ranked" });
    frame(ws, state, 1);
    state.tick = state.difficulty.roundTicks;
    state.result = { winner };
    frame(ws, state, 1);
    frame(ws, state, 1);
    ws.receive({ kind: "result", reason: "score", winner });
    await Promise.resolve();
    const got = JSON.parse(p.local.getItem("hub:results")).haul;
    assert.deepEqual([got.runs, got.wins, got.last], [1, wins, last]);
  });
});

test("Haul starts with home.js missing or older", async t => {
  for (const label of ["missing file", "missing export"]) await t.test(label, async t => {
    let imports = 0;
    const homeModule = () => {
      imports++;
      if (label === "missing file") throw new Error("home.js unavailable");
      return { shortCircuit: true, url: "data:text/javascript,export const home = () => {}" };
    };
    const p = await page(t, { search: "?mode=practice", homeModule });
    await p.waitForPracticeFrame();
    assert.equal(p.doc.getElementById("allocation").disabled, false);
    assert.equal(p.local.getItem("hub:results"), null);
    assert.equal(imports, 1);
  });
});

test("Haul starts before home.js loads and saves the original start time", async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let now = 1000;
  t.mock.method(Date, "now", () => now);
  Object.defineProperty(globalThis, "haulHomeGate", { value: gate, configurable: true });
  t.after(() => { release(); delete globalThis.haulHomeGate; });
  const path = new URL("../../../experiments/kit/home.js", import.meta.url).href;
  const url = "data:text/javascript," + encodeURIComponent(`await globalThis.haulHomeGate; export { homePlay } from ${JSON.stringify(path)};`);
  const p = await page(t, { search: "?mode=practice", homeModule: () => ({ shortCircuit: true, url }) });
  await p.waitForPracticeFrame();
  assert.equal(p.doc.getElementById("allocation").disabled, false);
  assert.equal(p.local.getItem("hub:results"), null);
  now = 2000;
  release();
  await import(url);
  await Promise.resolve();
  assert.equal(JSON.parse(p.local.getItem("hub:results")).haul.at, 1000);
});

test("a failed home result write leaves Haul practice playable", async t => {
  const p = await page(t, { search: "?lang=en", scriptedPractice: true });
  const set = p.local.setItem;
  const write = t.mock.method(p.local, "setItem", (key, value) => {
    if (key === "hub:results") throw new Error("storage full");
    return set(key, value);
  });
  p.click("practice");
  enter(p, p.sockets[0]);
  await Promise.resolve();
  assert.ok(write.mock.calls.some(call => call.arguments[0] === "hub:results"));
  assert.equal(p.doc.getElementById("allocation").disabled, false);
});

test("a lost Rival session offers retry in the chosen mode", async t => {
  const p = await page(t, { search: "?mode=rival&labRunSource=agent" });
  p.sockets[0].onclose({ code: 4003 });
  assert.equal(p.doc.getElementById("practice").hidden, true);
  assert.match(p.doc.getElementById("play").innerHTML, /Retry/);
  assert.equal(p.doc.getElementById("back").href, "https://play.example/haul/?labRunSource=agent&lang=en");
  p.click("play");
  assert.equal(p.sockets[1].url.searchParams.get("mode"), "haul");
});

for (const [lang, message] of [
  ["en", "Too many games open from this connection. Close one and try again."],
  ["tr", "Bu bağlantıdan çok fazla oyun açık. Birini kapatıp tekrar dene."],
]) {
  test("a refused seat explains the address limit in " + lang + " and offers a retry", async t => {
    const p = await page(t, { search: "?mode=rival&lang=" + lang });
    p.sockets[0].onclose({ code: 4029 });
    assert.equal(p.doc.getElementById("welcome").hidden, false);
    assert.equal(p.doc.getElementById("welcome-copy").textContent, message);
    p.click("play");
    assert.equal(p.sockets[1].url.searchParams.get("mode"), "haul");
  });
}

test("a closed table offers local Coach even on a direct Rival link", async t => {
  const p = await page(t, { search: "?mode=rival&lang=tr" });
  p.sockets[0].onclose({ code: 4030 });
  assert.equal(p.doc.getElementById("welcome-copy").textContent, "Bugün için tüm masalar dolu. Yarın tekrar gel.");
  // Play stays, so the same tab can try again after the limit resets.
  assert.equal(p.doc.getElementById("play").hidden, false);
  assert.equal(p.doc.getElementById("practice").hidden, false);
  p.click("practice");
  await p.waitForPracticeFrame();
  assert.equal(p.sockets.length, 1);
});

test("budget closure at the horn preserves the score and removes Rematch", async t => {
  const p = await page(t, { search: "?mode=rival&lang=en" });
  const ws = p.sockets[0], s = enter(p, ws);
  horn(ws, s);
  ws.onclose({ code: 4030, reason: "budget-month" });
  assert.equal(p.doc.getElementById("end").hidden, false);
  assert.equal(p.doc.getElementById("rematch-status").textContent, "Tables are full for now. Check back another day.");
  assert.equal(p.doc.getElementById("rematch").hidden, true);
  await new Promise(resolve => setTimeout(resolve, 325));
  assert.equal(p.sockets.length, 1);
});

test("a thumb drag samples the latest split and a spend needs banked sugar and approaching ants", async t => {
  const p = await page(t);
  // Put both the sample timer and its elapsed-time calculation on the same clock.
  let now = 0;
  t.mock.method(performance, "now", () => now);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const advance = ms => { now += ms; t.mock.timers.tick(ms); };
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws, 1);
  assert.equal(p.doc.getElementById("allocation-label").textContent, "Sugar 20 · Pull 0");
  const unavailable = id => p.doc.getElementById(id).disabled || p.doc.getElementById(id).getAttribute("aria-disabled") === "true";
  assert.equal(unavailable("rush"), true);
  assert.equal(unavailable("grip"), true);
  // A live but unaffordable spend stays pressable and says why; the press sends nothing.
  assert.equal(p.doc.getElementById("grip").disabled, false);
  assert.equal(p.doc.getElementById("grip-detail").textContent, `Needs ${SPENDS.grip.cost} points banked`);
  p.click("grip");
  assert.deepEqual(ws.sent, []);
  for (const ant of s.crews[1]) ant.phase = "back";
  frame(ws, s, 1);
  moveSlider(p, 1);
  assert.match(p.doc.getElementById("allocation-help").textContent, /carrying sugar now · switching can drop the grain/);
  for (let i = 2; i <= 15; i++) moveSlider(p, i);
  moveSlider(p, 15, "change");
  assert.deepEqual(ws.sent, ['[1,"pull",1]']);
  s.pull = [4, 1];
  s.tick = 5;
  frame(ws, s, 1);
  assert.equal(p.doc.getElementById("allocation").value, "15");
  assert.equal(p.doc.getElementById("rival-allocation").textContent, "Player · Pull 4");
  advance(325);
  assert.deepEqual(ws.sent, ['[1,"pull",1]', '[1,"pull",15]']);
  s.pull[1] = 15;
  s.banks[1] = SPENDS.rush.cost;
  frame(ws, s, 1);
  assert.equal(unavailable("rush"), false);
  assert.equal(p.doc.getElementById("grip-detail").textContent, `Needs ${SPENDS.grip.cost} points banked`);
  p.click("rush");
  assert.equal(ws.sent.at(-1), '[1,"spend","rush"]');
  s.effects[1].rush = s.tick + 70;
  s.banks[1] = 0;
  frame(ws, s, 1, [{ type: "spend", seat: 1, effect: "rush", cost: 10, tick: s.tick }]);
  assert.equal(p.doc.getElementById("score-cost").textContent, "−10");
  assert.equal(p.doc.getElementById("rush").disabled, true, "an active spend is plainly disabled");
  assert.match(p.doc.getElementById("rush-label").textContent, /4s/);
  p.click("language");
  assert.equal(p.doc.getElementById("allocation-label").textContent, "Şeker 5 · Çekiş 15");
  assert.match(p.doc.getElementById("grip-label").textContent, /Sıkı tut.*−20 puan/);
  moveSlider(p, 9);
  horn(ws, s);
  advance(325);
  assert.equal(ws.sent.at(-1), '[1,"spend","rush"]', "a queued target cannot leave after the result");
});

test("the slider forecasts the nearest inbound ant, includes Sprint expiry and clears at delivery", async t => {
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  s.tick = 5;
  const helper = p.doc.getElementById("allocation-help");
  s.pull[0] = 2;
  Object.assign(s.crews[0][0], { x: -0.9, job: "haul", phase: "approach" });
  Object.assign(s.crews[0][1], { x: -0.5, job: "haul", phase: "approach" });
  frame(ws, s, 1);
  assert.equal(helper.textContent, "Already sent · rope in ~3s");
  s.effects[0].rush = s.tick + 2; // Two fast ticks, then ordinary walking.
  frame(ws, s, 1);
  assert.equal(helper.textContent, "Already sent · rope in ~3s");
  s.effects[0].rush = s.tick + 80;
  frame(ws, s, 1);
  assert.equal(helper.textContent, "Already sent · rope in ~2s");
  p.click("language");
  assert.match(helper.textContent, /~2 sn/);
  assert.equal(p.doc.getElementById("grip-detail").textContent, `${SPENDS.grip.cost} puan biriktirmen gerek`);
  s.tick = s.difficulty.roundTicks - 1;
  frame(ws, s, 1);
  assert.match(helper.textContent, /süreye yetişemez/);
  s.cracker.owner = 1;
  frame(ws, s, 1);
  assert.equal(helper.textContent, "");
});

test("the +1 helper follows the thumb, prices the carried grain and clears when unavailable", async t => {
  const p = await page(t);
  const el = id => p.doc.getElementById(id);
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  s.tick = s.difficulty.sugarStart - 4;
  Object.assign(s.crews[0][0], { x: -.918, phase: "back" });
  frame(ws, s, 1);
  assert.equal(el("allocation-preview").textContent, "Send ant 1 → rope in ~5s");
  assert.equal(el("allocation-load").textContent, "Drops 1 grain · would score +3 in ~1s");
  assert.equal(el("allocation-help").textContent, "Slide right to send pullers.");
  p.click("language");
  assert.match(el("allocation-preview").textContent, /^1\. karıncayı gönder/);
  assert.match(el("allocation-load").textContent, /1 şeker düşer.*~1 sn.*\+3 puan/);
  moveSlider(p, 1);
  assert.equal(el("allocation-preview").textContent, "2. karınca · yeni emir bekleniyor");
  assert.equal(el("allocation-load").textContent, "");
  frame(ws, s, 1); // An earlier frame can arrive while the new order is in flight.
  assert.equal(el("allocation-preview").textContent, "2. karınca · yeni emir bekleniyor");
  s.pull[0] = 1;
  frame(ws, s, 1);
  assert.match(el("allocation-preview").textContent, /^2\. karıncayı gönder/);
  assert.match(el("allocation-load").textContent, /eli boş/);
  moveSlider(p, 20);
  assert.equal(el("allocation-preview").textContent, "");
  assert.equal(el("allocation-load").textContent, "");
  moveSlider(p, 2);
  s.cracker.owner = 0;
  frame(ws, s, 1);
  assert.equal(el("allocation-preview").textContent, "");
  assert.equal(el("allocation-load").textContent, "");
});

test("a nest estimate appears for an unopposed pull and disappears when both sides grip", async t => {
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  s.tick = s.difficulty.unlockTick + 5;
  s.cracker = { x: 0.85, dir: -1, owner: null };
  s.grips = [11, 15];
  s.effects[0].grip = s.tick + 10;
  frame(ws, s, 1);
  assert.doesNotMatch(p.doc.getElementById("callout").textContent, /~/);
  s.grips[0] = 0;
  frame(ws, s, 1);
  assert.match(p.doc.getElementById("callout").textContent, /^Player’s nest ~/);
  s.cracker.owner = 1;
  frame(ws, s, 1);
  assert.equal(p.doc.getElementById("instruction").textContent, "All ants gather sugar. The clock speeds up to the final tally.");
  assert.ok(p.doc.getElementById("welcome-copy").textContent.includes(String(CRACKER_VALUE)));
  p.click("language");
  assert.match(p.doc.getElementById("instruction").textContent, /son sayıma kadar hızlanır/);
  assert.ok(p.doc.getElementById("welcome-copy").textContent.includes(String(CRACKER_VALUE)));
  assert.equal(p.doc.getElementById("allocation").disabled, true);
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
  frame(ws, s, 1, [{ type: "horn", tick: 900, winner: null, banks: [0, 0] }]);
  const runs = await flush(p.received, 1);
  assert.equal(runs.length, 0);
});

test("delayed kit allows unrecorded play after fallback and never arms the visit", async (t) => {
  const p = await page(t, { late: true });
  p.click("play");
  assert.equal(p.sockets.length, 0);
  assert.equal(p.received.length, 0);
  await new Promise((resolve) => setTimeout(resolve, 1500));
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
  frame(ws, s, 1, [{ type: "horn", tick: 900, winner: 0, banks: [0, 0] }]);
  assert.equal((await flush(p.received, 1)).length, 0);
});

test("a replacement table starts a fresh visit even when the round number matches", async t => {
  const p = await page(t);
  p.click("play");
  const first = p.sockets[0];
  first.receive({ kind: "welcome", room: "one", token: "private-one", seat: 1 });
  const old = createHaul(1);
  frame(first, old, 1);
  old.banks[1] = 30;
  old.pull[1] = 3;
  old.tick = 110;
  frame(first, old, 1);
  first.onclose({ code: 1006 });
  await new Promise(resolve => setTimeout(resolve, 325));
  const other = p.sockets[1];
  other.receive({ kind: "welcome", room: "two", token: "private-two", seat: 0 });
  moveSlider(p, 17);
  p.click("rush");
  p.click("rematch");
  assert.deepEqual(other.sent, [], "no stale order can precede the new table's first frame");
  const next = createHaul(5);
  frame(other, next, 1);
  next.result = { winner: 0 };
  frame(other, next, 1);
  const runs = await flush(p.received, 2);
  // Each visit compresses and posts independently. Compare visits in play order.
  runs.sort((a, b) => a.data.started - b.data.started);
  assert.deepEqual(runs.map(r => r.data.outcome), ["lost-connection", "won"]);
  assert.deepEqual(runs.map(r => r.data.start.colony), [1, 0]);
  assert.ok(runs.every(r => !r.data.events.some(e => e.type === "resync")));
});

function enter(p, ws, seat = 0) {
  ws.receive({ kind: "welcome", room: "table", token: "token", seat });
  const s = createHaul(17);
  frame(ws, s, 1);
  return s;
}
function horn(ws, s) {
  s.tick = s.difficulty.roundTicks;
  s.result = { winner: 0 };
  frame(ws, s, 1);
}
function key(p, code) {
  p.win.dispatchEvent(Object.assign(new Event("keydown"), { code }));
}

test("an armed reconnect excludes input made during an unarmed visit", async t => {
  const p = await page(t, { late: true });
  await new Promise(resolve => setTimeout(resolve, 1500));
  p.click("play");
  const ws = p.sockets[0];
  enter(p, ws);
  p.releaseKit();
  while (!p.doc.getElementById("lab").querySelector(".lab-notice")) await new Promise(resolve => setImmediate(resolve));
  key(p, "KeyU");
  ws.onclose({ code: 4003 });
  p.click("play");
  const next = p.sockets[1], s = enter(p, next);
  key(p, "KeyR");
  horn(next, s);
  const [run] = await flush(p.received, 1);
  assert.deepEqual(run.data.trace.filter(entry => entry[1] === "k").map(entry => entry[2]), ["KeyR"]);
});

test("a setting selected above a clipped notice is saved without a linked event or trace", async t => {
  const p = await page(t);
  const notice = p.doc.getElementById("lab").querySelector(".lab-notice");
  notice.getBoundingClientRect = () => ({ top: 140, bottom: 200, height: 60 });
  const row = p.doc.getElementById("settings").children.find(el => el.dataset.setting === "grooves");
  row.children.find(el => el.dataset?.value === "off").click();
  key(p, "KeyB");
  assert.equal(localStorage.getItem("haul:set:grooves"), "off");
  notice.getBoundingClientRect = () => ({ top: 20, bottom: 80, height: 60 });
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  horn(ws, s);
  const [run] = await flush(p.received, 1);
  assert.equal(run.data.start.grooves, "off");
  assert.deepEqual(p.received.filter(r => r.data.outcome === "between-runs"), []);
  assert.ok(!run.data.trace.some(entry => entry[2] === "KeyB"));
});

test("visibility cannot reopen an abandoned table after terminal disconnect", async t => {
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0], old = enter(p, ws, 1);
  old.tick = 77;
  frame(ws, old, 1);
  ws.onclose({ code: 4003 });
  p.doc.hidden = true;
  p.doc.dispatchEvent(new Event("visibilitychange"));
  p.doc.hidden = false;
  p.doc.dispatchEvent(new Event("visibilitychange"));
  // Independent runs can finish uploading in either order. Verify the abandoned
  // table's terminal record before starting the replacement game.
  const [abandoned] = await flush(p.received, 1);
  assert.equal(abandoned.data.outcome, "lost-connection");
  p.click("play");
  const next = p.sockets[1], s = enter(p, next, 0);
  horn(next, s);
  const runs = await flush(p.received, 2);
  assert.deepEqual(runs.map(r => [r.data.start.colony, r.data.start.tick, r.data.outcome]), [[1, 0, "lost-connection"], [0, 0, "won"]]);
});

test("turning recording on mid-match uses the next admitted frame as its opening", async t => {
  const p = await page(t, { off: true });
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  s.tick = 120;
  s.banks = [30, 10];
  localStorage.removeItem("hf-lab-recording-off");
  p.win.dispatchEvent(new Event("storage"));
  frame(ws, s, 1);
  horn(ws, s);
  const [run] = await flush(p.received, 1);
  assert.equal(run.data.start.tick, 120);
  assert.deepEqual(run.data.start.banks, [30, 10]);
});

test("Rematch waits for the result guard, a resumed frame and the server's vote acknowledgement", async t => {
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  horn(ws, s);
  p.click("rematch");
  assert.deepEqual(ws.sent, [], "an order-area tap at the horn may not vote");
  await new Promise(resolve => setTimeout(resolve, 500));
  frame(ws, s, 1);
  await new Promise(resolve => setTimeout(resolve, 500));
  ws.onclose({ code: 1006 });
  p.click("rematch");
  assert.equal(p.doc.getElementById("rematch-status").textContent, "");
  await new Promise(resolve => setTimeout(resolve, 325));
  const next = p.sockets[1];
  next.receive({ kind: "welcome", room: "table", token: "token", seat: 0 });
  assert.equal(p.doc.getElementById("rematch").disabled, true);
  frame(next, s, 1);
  p.click("rematch");
  assert.deepEqual(next.sent, ['[1,"again"]']);
  assert.equal(p.doc.getElementById("rematch-status").textContent, "");
  next.receive({ kind: "waiting" });
  assert.match(p.doc.getElementById("rematch-status").textContent, /Waiting/i);
  frame(next, createHaul(17, { round: 2 }), 2);
  assert.equal(p.doc.getElementById("rematch-status").textContent, "");
  assert.equal(p.doc.getElementById("status").textContent, "MATCH LIVE");
});

test("a vote clicked while reconnecting never shows a waiting acknowledgement", async t => {
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  horn(ws, s);
  ws.onclose({ code: 1006 });
  p.click("rematch");
  assert.equal(p.doc.getElementById("rematch-status").textContent, "");
  await new Promise(resolve => setTimeout(resolve, 325));
  p.sockets[1].onclose({ code: 4003 });
});

test("an unbanked cracker stays centered at the horn and the end card explains the sugar result", async t => {
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0];
  ws.receive({ kind: "welcome", room: "one", token: "token", seat: 0 });
  const s = createHaul(1);
  frame(ws, s, 1);
  assert.ok(p.paint(0).includes("#e4b970"), "the live cracker face is painted");
  s.tick = s.difficulty.roundTicks;
  s.result = { winner: null };
  frame(ws, s, 1);
  assert.ok(p.paint(50).includes("#e4b970"), "the unbanked cracker is still visible");
  assert.equal(p.paintedFaces[0].origin.x, 183);
  assert.match(p.doc.getElementById("end-detail").textContent, /same sugar/);
  s.result.winner = 0;
  s.banks[0] = 50;
  frame(ws, s, 1);
  assert.match(p.doc.getElementById("end-detail").textContent, /You won on sugar, 50–0/);
  assert.equal(p.paintedLabels.length, 0, "the result removes off-screen order markers");
});

for (const { ours, theirs, change, sugar, reinforce = false } of [
  { ours: 20, theirs: 19, sugar: "10–0" },
  { ours: 1, theirs: 7, reinforce: true },
  { ours: 1, theirs: 20 }, // No colony can send more than twenty.
  { ours: 7, theirs: 7, change: 0 }, // Matched the opening, then recalled.
  { ours: 1, theirs: 2, change: 3, sugar: "180–172" }, // Outnumbered at first, but lost on sugar.
]) {
  test(`end card after opening with ${ours} against ${theirs} pullers in English and Turkish`, async t => {
    const p = await page(t);
    p.click("play");
    const [ws] = p.sockets;
    ws.receive({ kind: "welcome", seat: 0 });
    const s = createHaul(1, { layout: "short-haul" });
    frame(ws, s, 1);
    const events = [], emit = event => events.push(event);
    setPull(s, 0, ours, emit);
    setPull(s, 1, theirs, emit);
    while (!s.result) {
      if (s.tick === 200 && change !== undefined) setPull(s, 0, change, emit);
      stepHaul(s, emit);
      if (s.tick % FRAME_EVERY === 0 || s.result) frame(ws, s, 1, events.splice(0));
    }
    assert.equal(s.result.winner, 1);
    assert.equal(s.cracker.owner, sugar ? null : 1);
    const detail = () => p.doc.getElementById("end-detail").textContent;
    const line = () => p.doc.getElementById("loss-line").textContent;
    if (sugar) assert.equal(detail(), `Cracker stalled. Player won on sugar, ${sugar}.`);
    else assert.match(detail(), /Player banked the cracker/);
    assert.equal(line().includes("Send more than Player before the cracker moves."), reinforce, line());
    p.click("language");
    if (sugar) assert.equal(detail(), `Kraker ortada kaldı. Şeker puanıyla Oyuncu kazandı: ${sugar}.`);
    else assert.match(detail(), /Krakeri Oyuncu taşıdı/);
    assert.equal(line().includes("Kraker hareket etmeden önce rakibinden fazla karınca gönder."), reinforce, line());
  });
}

for (const { scenario, ours = 1, theirs = 7, gap, dip, reinforce } of [
  { scenario: "rival reduces 20 to 7", theirs: 20, reinforce: false },
  { scenario: "rival briefly drops from 20 to 7 across first movement", theirs: 20, dip: true, reinforce: false },
  { scenario: "player recalls from 7 to 1", ours: 7, reinforce: false },
  { scenario: "reconnect after movement", gap: 200, reinforce: true },
  { scenario: "reconnect before movement", gap: 100, reinforce: false },
]) {
  test(`ranked opening advice: ${scenario}`, async t => {
    const p = await page(t);
    const { start } = await import("../public/haul/play/haul.js?test=" + encodeURIComponent(t.name));
    const { connectDuel } = await import("../public/haul/ranked-transport.js");
    start("ranked", { connect: callbacks => connectDuel({ id: crypto.randomUUID(), kind: "ranked" }, callbacks, {
      phase() {}, result() {}, lost() { assert.fail("unexpected disconnect"); },
    }) });
    const [ws] = p.sockets;
    ws.receive({ kind: "welcome", seat: 0, mode: "ranked" });
    const s = createHaul(1, { layout: "short-haul" });
    const events = [], emit = event => events.push(event);
    frame(ws, s, 1);
    setPull(s, 0, ours, emit);
    while (!s.result) {
      if (s.tick === (dip ? 0 : 5)) setPull(s, 1, theirs, emit);
      if (s.tick === (dip ? 180 : 10)) {
        setPull(s, 0, 1, emit);
        setPull(s, 1, 7, emit);
      }
      if (dip && s.tick === 185) setPull(s, 1, 20, emit);
      if (s.tick === gap) {
        ws.receive({ kind: "reconnecting" });
        frame(ws, s, 1);
      }
      stepHaul(s, emit);
      if (s.tick % FRAME_EVERY === 0 || s.result) frame(ws, s, 1, events.splice(0));
    }
    assert.equal(s.result.winner, 1);
    assert.equal(s.cracker.owner, 1);
    const line = () => p.doc.getElementById("loss-line").textContent;
    if (gap) assert.match(line(), /Most you saw on the rope/);
    assert.equal(line().includes("Send more than Player before the cracker moves."), reinforce, line());
    if (dip) assert.equal(p.doc.getElementById("loss-tip").textContent, "Compare both rope counts before you move the slider.");
    p.click("language");
    assert.equal(line().includes("Kraker hareket etmeden önce rakibinden fazla karınca gönder."), reinforce, line());
    if (dip) assert.equal(p.doc.getElementById("loss-tip").textContent, "Kaydırıcıyı oynatmadan önce iki tarafın ipteki karınca sayılarını karşılaştır.");
  });
}

test("a result-only human loss gives advice without claiming to have seen the opening", async t => {
  const p = await page(t);
  p.click("play");
  const [ws] = p.sockets;
  ws.receive({ kind: "welcome", seat: 1 });
  const s = createHaul(1);
  setPull(s, 0, 7);
  while (!s.result) stepHaul(s);
  assert.equal(s.result.winner, 0);
  frame(ws, s, 1);
  const el = id => p.doc.getElementById(id);
  assert.equal(el("loss-line").textContent, "");
  assert.equal(el("loss-tip").textContent, "Compare both rope counts before you move the slider.");
  p.click("language");
  assert.equal(el("loss-line").textContent, "");
  assert.equal(el("loss-tip").textContent, "Kaydırıcıyı oynatmadan önce iki tarafın ipteki karınca sayılarını karşılaştır.");
  s.result.winner = 1;
  frame(ws, s, 1);
  assert.equal(el("loss-tip").textContent, "");
});

test("a queued cross-tab opt-out discards the old run even after the switch is on again", async t => {
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  key(p, "KeyA");
  localStorage.setItem("hf-lab-recording-off", "1");
  key(p, "KeyB");
  // Both changes can reach localStorage before this tab handles its first storage event.
  localStorage.removeItem("hf-lab-recording-off");
  for (const newValue of ["1", null]) {
    p.win.dispatchEvent(Object.assign(new Event("storage"), { key: "hf-lab-recording-off", newValue }));
  }
  s.tick = 210;
  frame(ws, s, 1);
  key(p, "KeyC");
  horn(ws, s);
  const [run] = await flush(p.received, 1);
  assert.equal(run.data.start.tick, 210);
  assert.deepEqual(run.data.trace.filter(entry => entry[1] === "k").map(entry => entry[2]), ["KeyC"]);
});

test("a tab returning from hidden waits for a fresh frame even if recording turned on while hidden", async t => {
  const p = await page(t, { off: true });
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  p.doc.hidden = true;
  p.doc.visibilityState = "hidden";
  p.doc.dispatchEvent(new Event("visibilitychange"));
  localStorage.removeItem("hf-lab-recording-off");
  p.win.dispatchEvent(new Event("storage"));
  s.tick = 45;
  frame(ws, s, 1);
  p.doc.hidden = false;
  p.doc.visibilityState = "visible";
  p.doc.dispatchEvent(new Event("visibilitychange"));
  s.tick = 52;
  frame(ws, s, 1);
  horn(ws, s);
  const [run] = await flush(p.received, 1);
  assert.equal(run.data.start.tick, 52);
});

test("the overview keeps the full routes and grip counts legible, then centers the winning nest", async t => {
  const p = await page(t);
  const field = p.doc.getElementById("field");
  field.getBoundingClientRect = () => ({ width: 294, height: 190 });
  p.paint(0);
  const size = p.paintedFaces[0].w;
  assert.ok(size >= 74 && size < 110, "the preview leaves room for both trips and the two numbered rope ends");
  assert.equal(p.paintedAnts.length, 40);
  const assertAntSize = () => assert.ok(p.paintedAnts.every(a => a.length >= 16));
  assertAntSize();
  p.click("play");
  const ws = p.sockets[0];
  ws.receive({ kind: "welcome", room: "one", token: "token", seat: 1 });
  const s = createHaul(1);
  s.tick = 240;
  frame(ws, s, 1);
  p.paint(50);
  assert.equal(p.paintedFaces[0].w, size);
  assert.deepEqual(p.paintedLabels.filter(l => l === "Sugar"), ["Sugar", "Sugar"]);
  const nestX = label => p.paintedLabelPositions.find(l => l.label === label).x;
  assert.ok(nestX("Your nest") < 147 && nestX("Other nest") > 147, "seat one also sees home on the left");
  assert.equal(p.paintedAnts.length, 40);
  assert.ok(p.paintedAnts.every(a => a.x > 8 && a.x < 286 && a.y > 8 && a.y < 182));
  assertAntSize();
  s.pull = [9, 17];
  s.grips = [9, 17];
  for (const side of [0, 1])
    for (const ant of s.crews[side].slice(0, s.grips[side]))
      Object.assign(ant, { job: "haul", phase: "grip", x: 0 });
  frame(ws, s, 1);
  for (let time = 100; time <= 500; time += 50) p.paint(time);
  assert.equal(p.paintedFaces[0].w, size);
  assert.deepEqual(p.paintedLabels.filter(l => /^\d+$/.test(l)), ["17", "9"], "left is local ant count even in seat 1");
  assert.ok(new Set(p.paintedAnts.slice(20, 37).map(a => a.angle.toFixed(2))).size > 12, "individual ants brace around the rim");
  assertAntSize();
  // Each attached jaw touches the rounded face. Its signed distance is zero at the rim.
  const cw = size, ch = cw * .66, radius = ch * .09;
  const grippers = [...p.paintedAnts.slice(0, 9), ...p.paintedAnts.slice(20, 37)];
  for (const ant of grippers) {
    const nose = ant.length / 1.78 * .94;
    const dx = Math.abs(ant.x + nose * Math.cos(ant.angle) - 147) - (cw / 2 - radius);
    const dy = Math.abs(ant.y + nose * Math.sin(ant.angle) - (190 * .36 - ch * .07)) - (ch * .43 - radius);
    const distance = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
    assert.ok(Math.abs(distance) < .1);
  }
  s.cracker.owner = 0;
  s.cracker.x = -1;
  s.deliveries[0].cracker = 1;
  s.banks = [CRACKER_VALUE, 10];
  frame(ws, s, 1);
  for (let time = 550; time <= 1550; time += 50) p.paint(time);
  assert.equal(p.paintedRings.length, 0, "banking the cracker ends the allocation decision");
  assert.equal(p.paintedFaces[0].origin.x, nestX("Other nest"), "the banked cracker rests at the rival nest");
  s.result = { winner: 0 };
  s.tick = s.difficulty.roundTicks;
  s.decisive = { seat: 0, tick: 5, crew: 1, kind: "sugar", value: 10 };
  frame(ws, s, 1);
  p.paint(1600);
  assert.ok(p.paintedFaces[0].w >= size * .7, "the banked cracker retains its toasted face at the nest");
  assert.equal(p.paintedFaces[0].origin.x, 147, "camera centers the winning nest");
  assert.equal(p.paintedLabels.length, 0, "the result clears route labels");
  assertAntSize();
  assert.equal(p.doc.getElementById("status").textContent, "FINAL");
  assert.equal(p.doc.getElementById("end-detail").textContent, `Player banked the cracker for ${CRACKER_VALUE}.`);
});

test("390px phone field shows both complete sugar trips, the moving tug and the marked carrier", async t => {
  const p = await page(t);
  const width = 372, height = 500; // 390px viewport less the page padding and arena border.
  p.doc.getElementById("field").getBoundingClientRect = () => ({ width, height });
  p.click("play");
  const ws = p.sockets[0];
  ws.receive({ kind: "welcome", room: "one", token: "token", seat: 0 });
  let time = 0;
  for (const [round, layout] of ["short-sugar", "short-haul"].entries()) {
    const s = createHaul(1, { layout, round: round + 1 });
    for (const phase of ["out", "back"]) {
      s.tick += 50;
      s.cracker.x = phase === "back" ? -.98 : .98;
      for (const side of [0, 1]) {
        for (const ant of s.crews[side])
          Object.assign(ant, phase === "back" ? s.sugar[side] : { x: side * 2 - 1, y: 0 }, { phase });
      }
      frame(ws, s, round + 1);
      for (let f = 0; f < 15; f++) p.paint(time += 50);
      const inside = (x, y, pad) => x >= pad && x <= width - pad && y >= pad && y <= height - pad;
      assert.equal(p.paintedNests.length, 2);
      assert.ok(p.paintedNests.every(n => inside(n.x, n.y, n.radius)));
      assert.ok(p.paintedFaces[0].w >= 94, "the cracker spans both numbered eyelets");
      assert.ok(inside(p.paintedFaces[0].origin.x, p.paintedFaces[0].origin.y, p.paintedFaces[0].w / 2 + 17));
      assert.equal(p.paintedAnts.length, 40);
      assert.ok(p.paintedAnts.every(a => inside(a.x, a.y, a.length / 2 + 2)), "all bodies fit even at a route endpoint");
      assert.equal(p.paintedLoads.length, phase === "back" ? 40 : 0);
      assert.equal(p.paintedRings.length, 1);
      const [ring] = p.paintedRings;
      const marked = p.paintedAnts.at(-1);
      assert.ok(inside(ring.x, ring.y, ring.radius + 2));
      assert.equal(ring.x, marked.x);
      assert.equal(ring.y, marked.y);
      assert.ok(ring.x < width / 2, "the marker follows our own forager");
      if (phase === "back") {
        const load = p.paintedLoads.at(-1);
        assert.ok(Math.hypot(load.x + load.w / 2 - ring.x, load.y + load.h / 2 - ring.y) < ring.radius);
        for (let target = 0; target < 20; target++) {
          s.pull[0] = target;
          frame(ws, s, round + 1);
          p.paint(time += 50);
          const [candidate] = p.paintedRings;
          const label = p.paintedLabelPositions.find(l => l.label === "Sugar" && l.x < width / 2);
          assert.ok(candidate.y + candidate.radius + 2 < label.y - 12, "even the outer runner clears the sugar label");
        }
      }
    }
  }
});

test("cloth defaults off, locks with the vote, and reports preference and the actual series separately", async t => {
  const p = await page(t);
  const rows = p.doc.getElementById("settings").children;
  const cloth = rows.find(row => row.dataset.setting === "cloth");
  assert.ok(cloth, "the kit panel offers the best-of-five preference");
  assert.equal(cloth.children.find(b => b.dataset?.value === "off").getAttribute("aria-pressed"), "true");
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  horn(ws, s);
  p.click("cloth-vote");
  assert.equal(localStorage.getItem("haul:set:cloth"), null, "the 800ms result guard covers settings");
  await rematchReady(p);
  p.click("cloth-vote");
  assert.equal(localStorage.getItem("haul:set:cloth"), "on");
  p.click("rematch");
  assert.deepEqual(ws.sent, ['[1,"again",1]']);
  p.click("cloth-vote");
  assert.equal(localStorage.getItem("haul:set:cloth"), "on", "a sent vote locks the preference");
  const next = createHaul(2, { round: 2 });
  next.series = { game: 2, wins: [0,1], draws: 0, groove: [-0.2,0.8], finished: false };
  frame(ws, next, 2);
  next.tick = next.difficulty.roundTicks;
  next.result = { winner: 0 };
  frame(ws, next, 2);
  const runs = await flush(p.received, 2);
  assert.deepEqual(runs.map(r => [r.data.start.cloth, r.data.start.clothActive]), [["off",false], ["on",true]]);
  assert.equal(runs[1].data.start.seriesGame, 2);
  assert.deepEqual(runs[1].data.start.seriesWins, [0,1]);
  assert.equal(runs[1].data.start.seriesDraws, 0);
  const changes = p.received.flatMap(r => r.data.events || []).filter(e => e.type === "setting");
  assert.deepEqual(changes.map(e => e.data), [{ name: "cloth", from: "off", to: "on", def: "off" }]);
});

// The flake of 2026-12-15 (two cases here failed about one CI run in ten, with Rematch never sent): the page set one timer
// 801 ms after a result to open an 800 ms guard, and a timer that fired early left Rematch disabled for good.
test("Rematch opens even when its timer fires before the 800 ms guard", async t => {
  const p = await page(t, { off: true, earlyTimer: 40 });
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  horn(ws, s);
  await rematchReady(p);
  assert.equal(p.doc.getElementById("rematch").disabled, false);
  p.click("rematch");
  assert.deepEqual(ws.sent, ['[1,"again"]']);
});

for (const off of [true, false]) test(`a result with ${off ? "recording off" : "a clipped notice"} can vote for cloth without posting`, async t => {
  const p = await page(t, { off });
  const notice = p.doc.getElementById("lab").querySelector(".lab-notice");
  if (!off) notice.getBoundingClientRect = () => ({ top: 120, bottom: 160, height: 40 });
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  horn(ws, s);
  await rematchReady(p);
  p.click("cloth-vote");
  p.click("rematch");
  assert.deepEqual(ws.sent, ['[1,"again",1]']);
  await flush(p.received, 1);
  assert.deepEqual(p.received, []);
});

test("Rematch sends the cloth choice displayed for this result after another tab changes its preference", async t => {
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  horn(ws, s);
  await rematchReady(p);
  const vote = p.doc.getElementById("cloth-vote");
  assert.equal(vote.getAttribute("aria-pressed"), "false");
  localStorage.setItem("haul:set:cloth", "on");
  p.win.dispatchEvent(Object.assign(new Event("storage"), { key: "haul:set:cloth", newValue: "on" }));
  p.click("rematch");
  assert.deepEqual(ws.sent, ['[1,"again"]']);
  assert.equal(vote.getAttribute("aria-pressed"), "false");
});

for (const lost of [false, true]) test(
  `cross-tab opt-out discards the buffered cloth click ${lost ? "in the lobby after losing the seat" : "between results"}`, async t => {
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0], s = enter(p, ws);
  horn(ws, s);
  await flush(p.received, 1);
  await rematchReady(p);
  const button = p.doc.getElementById("cloth-vote");
  button.closest = () => button;
  const click = new Event("click");
  Object.defineProperty(click, "target", { value: button });
  p.win.dispatchEvent(click);
  p.click("cloth-vote");
  if (lost) ws.onclose({ code: 4003 });
  localStorage.setItem("hf-lab-recording-off", "1");
  p.win.dispatchEvent(Object.assign(new Event("storage"), { key: "hf-lab-recording-off", newValue: "1" }));
  localStorage.removeItem("hf-lab-recording-off");
  p.win.dispatchEvent(Object.assign(new Event("storage"), { key: "hf-lab-recording-off", newValue: null }));
  let socket = ws;
  if (lost) {
    p.click("play");
    socket = p.sockets[1];
    socket.receive({ kind: "welcome", room: "new", token: "new", seat: 0 });
  } else p.click("rematch");
  const next = createHaul(2, { round: 2 });
  frame(socket, next, 2);
  key(p, "KeyC");
  next.tick = next.difficulty.roundTicks;
  next.result = { winner: null };
  frame(socket, next, 2);
  const runs = await flush(p.received, 2);
  assert.equal(runs.length, 2);
  assert.ok(runs[1].data.trace.some(entry => entry[2] === "KeyC"));
  assert.ok(!runs[1].data.trace.some(entry => entry.includes("cloth-vote")));
});

test("a settled Arena round records ranked eligibility without its match or lobby profile", async t => {
  const p = await page(t);
  const { start, finishDuel } = await import("../public/haul/play/haul.js?test=" + encodeURIComponent(t.name));
  const { connectDuel } = await import("../public/haul/ranked-transport.js");
  const match = { id: crypto.randomUUID(), kind: "ranked" };
  start("ranked", { noticeSeen: true, connect: callbacks => connectDuel(match, callbacks, {
    phase() {}, result() { finishDuel("won"); }, lost() { assert.fail("unexpected disconnect"); },
  }) });
  const ws = p.sockets[0], state = createHaul(1);
  ws.receive({ kind: "welcome", seat: 0, mode: "ranked" });
  ws.receive({ kind: "waiting" });
  assert.equal(p.local.getItem("hub:results"), null, "an assigned ranked seat is still waiting");
  frame(ws, state, 1);
  await Promise.resolve();
  assert.equal(JSON.parse(p.local.getItem("hub:results")).haul.last, "started");
  ws.receive({ kind: "result", reason: "forfeit", winner: 0 });
  await Promise.resolve();
  const { runs: rounds, wins, last } = JSON.parse(p.local.getItem("hub:results")).haul;
  assert.deepEqual({ rounds, wins, last }, { rounds: 1, wins: 1, last: "won" }, "a rival who gives up leaves one finished win");
  assert.equal(p.doc.getElementById("status").textContent, "FINAL");
  const [run] = await flush(p.received, 1);
  assert.equal(run.data.outcome, "won");
  for (const part of [run.data.start, run.data.summary]) {
    assert.equal(part.mode, "haul-ranked");
    assert.equal(part.ratingEligible, true);
    assert.ok(!Object.keys(part).some(k => /alias|elo|playerId|matchId|^rating$/i.test(k)));
  }
  assert.ok(!JSON.stringify(p.received).includes(match.id));
  const back = p.doc.getElementById("back");
  back.dataset.ranked = "true";
  back.textContent = "Return to standings";
  back.href = "/haul/?lang=en#standings";
  p.click("language");
  assert.equal(back.textContent, "Return to standings");
  assert.equal(back.href, "https://play.example/haul/?lang=en#standings", "the lobby owns the ranked link");
});

for (const [lang, again] of [["en", "Practice again"], ["tr", "Tekrar alıştırma yap"]]) {
  test(`queued practice in ${lang} offers just a practice replay, even with a saved cloth preference`, async t => {
    const p = await page(t, { search: "?queued=1&lang=" + lang, lobbyClick: "practice",
      saved: { "crumbwar-haul:set:cloth": "on" } });
    const el = id => p.doc.getElementById(id);
    assert.equal(p.sockets.length, 0);
    p.advancePractice(2000);
    assert.equal(el("end").hidden, false);
    assert.equal(el("welcome").hidden, true);
    assert.equal(el("back").hidden, true);
    const html = readFileSync(new URL("../public/haul/play/index.html", import.meta.url), "utf8");
    const card = html.slice(html.indexOf('<div id="end"'), html.indexOf('<div id="welcome"'));
    const actions = [...card.matchAll(/<(?:a|button)\b([^>]*)>/g)].map(([, attrs]) => {
      const id = attrs.match(/\bid="([^"]+)"/)?.[1];
      assert.ok(id, "each end-card action has an id");
      return id;
    });
    assert.deepEqual(actions.filter(id => !el(id).hidden), ["rematch"]);
    assert.ok(el("rematch").innerHTML.startsWith(again));
    const [run] = await flush(p.received, 1);
    assert.equal(run.data.start.cloth, "on");
    assert.equal(localStorage.getItem("haul:set:cloth"), "on");
    await rematchReady(p);
    p.click("change-rival");
    p.click("cloth-vote");
    p.click("rematch");
    await Promise.resolve();
    assert.equal(el("end").hidden, true);
    assert.equal(p.doc.body.dataset.round, "2");
    assert.equal(p.sockets.length, 0);
  });
}

for (const [mode, click, recorded] of [["practice", null, false], ["rival", "practice", false], ["rival", "rival", true]]) {
  test(`one-tap ${mode} with ${click || "no"} lobby notice records ${recorded}`, async t => {
    const p = await page(t, { search: "?mode=" + mode, lobbyClick: click,
      saved: { "crumbwar-haul:set:grooves": "off", "haul:set:grooves": "on" } });
    const [ws] = p.sockets;
    if (mode === "rival") assert.equal(ws.url.searchParams.get("mode"), "haul");
    else assert.equal(p.sockets.length, 0);
    assert.equal(sessionStorage.getItem("haul:play-notice"), null);
    assert.equal(localStorage.getItem("haul:set:grooves"), "on", "existing Haul setting takes precedence");
    if (ws) horn(ws, enter(p, ws));
    else p.advancePractice(2000);
    const runs = await flush(p.received, 1);
    assert.equal(runs.length, Number(recorded));
  });
}

test("opening an invite on the play page goes to the lobby with the original query and hash", async t => {
  const p = await page(t, { search: "?lang=tr&labRunSource=agent#invite=example" });
  assert.deepEqual(p.visits, ["https://play.example/haul/?lang=tr&labRunSource=agent#invite=example"]);
  assert.equal(p.sockets.length, 0);
});

test("the play page offers an unrated rival and waits for the player to choose", async t => {
  const p = await page(t, { search: "?lang=en" });
  assert.deepEqual(p.visits, []);
  assert.equal(p.sockets.length, 0);
  assert.equal(p.doc.getElementById("welcome").hidden, false);
  p.click("play");
  assert.equal(p.sockets[0].url.searchParams.get("mode"), "haul");
});

test("the first admitted run records the home choice and its pending switch", async t => {
  const p = await page(t, { search: "?mode=practice", lobbyClick: "practice", changedHome: true,
    saved: { "haul:set:home": "doors" } });
  p.advancePractice(2000);
  const [{ data }] = await flush(p.received, 1);
  assert.equal(data.start.home, "doors");
  assert.deepEqual(data.events.filter(event => event.type === "setting").map(event => event.data),
    [{ name: "home", from: "climb", to: "doors", def: "climb" }]);
});

test("unavailable settings never block a one-tap game", async t => {
  const p = await page(t, { search: "?mode=practice", noSettings: true });
  await p.waitForPracticeFrame();
  assert.equal(p.sockets.length, 0);
  p.advancePractice(2000);
  assert.equal(p.doc.getElementById("end").hidden, false);
  assert.equal(p.doc.getElementById("cloth-vote").hidden, true);
});

for (const [won, tips] of [[false, "on"], [true, "on"], [true, "off"]]) test(`Rival play helpers follow beaten=${won} and tips=${tips}`, async t => {
  const p = await page(t, { search: "?mode=rival", lobbyClick: "rival", changedTips: tips === "off", beaten: won ? ["rival"] : [],
    saved: { "haul:set:botTips": tips, "haul:finished-casual": "2" } });
  const el = id => p.doc.getElementById(id), [ws] = p.sockets;
  assert.equal(el("rules-strip").hidden, false);
  assert.match(el("rules-strip").textContent, /240 points/);
  ws.receive({ kind: "welcome", seat: 0 });
  const sim = createHaul(1);
  ws.receive(packFrame(sim, 1, [true, false], []));
  assert.equal(el("rival-label").textContent, "Rival");
  assert.match(el("bot-note").textContent, won ? /I can win at the horn/ : /Beat it to learn its habit/);
  sim.tick = sim.difficulty.roundTicks;
  sim.result = { winner: 1 };
  ws.receive(packFrame(sim, 1, [true, false], []));
  assert.equal(localStorage.getItem("haul:finished-casual"), "3");
  assert.equal(el("bot-note").hidden, true);
  if (won && tips === "on") assert.match(el("loss-tip").textContent, /recall for sugar/);
  else assert.equal(el("loss-tip").textContent, "");
  const [{ data }] = await flush(p.received, 1);
  assert.equal(data.start.botTips, tips);
  assert.deepEqual(data.events.filter(e => e.type === "setting").map(e => e.data),
    tips === "off" ? [{ name: "botTips", from: "on", to: "off", def: "on" }] : []);
  ws.receive(packFrame(createHaul(2), 2, [true, false], []));
  assert.equal(el("rules-strip").hidden, true);
});

test("a reserved bot has its own scoreboard name and opening habit before the first order", async t => {
  const p = await page(t);
  const { start } = await import("../public/haul/play/haul.js?test=" + encodeURIComponent(t.name));
  const { connectDuel } = await import("../public/haul/ranked-transport.js");
  const match = { id: crypto.randomUUID(), kind: "bot", botId: "pollen", rated: true };
  start("bot", { beaten: true, botId: match.botId, finishedGames: 1, connect: callbacks => connectDuel(match, callbacks, {
    phase() {}, result() {}, lost() { assert.fail("unexpected disconnect"); },
  }) });
  const el = id => p.doc.getElementById(id);
  assert.equal(el("rival-label").textContent, "Pollen");
  assert.match(el("bot-note").textContent, /Pollen · I send a small crew/);
  assert.equal(el("rules-strip").hidden, false);
  const [ws] = p.sockets;
  ws.receive({ kind: "welcome", seat: 0, mode: "practice" });
  assert.equal(p.local.getItem("hub:results"), null);
  ws.receive(packFrame(createHaul(1), 1, [true, false], []));
  await Promise.resolve();
  assert.equal(JSON.parse(p.local.getItem("hub:results")).haul.last, "started");
});

test("first Coach loss shows the cue, both rope peaks and the first pull after unlock", async t => {
  const p = await page(t, { search: "?mode=practice", scriptedPractice: true });
  const [ws] = p.sockets;
  ws.receive({ kind: "welcome", seat: 1 });
  const s = createHaul(1);
  const el = id => p.doc.getElementById(id);
  const send = (round, events = []) => ws.receive(packFrame(s, round, [false, true], events));
  s.mode = "practice";
  send(1);
  s.tick = s.difficulty.unlockTick;
  s.grips = [6, 0];
  s.pull = [6, 3];
  s.cracker.dir = -1;
  send(1);
  assert.equal(el("rope-callout").textContent, "");
  s.tick += 5;
  send(1);
  assert.equal(el("rope-callout").textContent, "Coach is pulling. Slide past 6.");
  // A peak and release both happen between two published frames.
  s.tick += 5;
  send(1, [{ type: "grip", seat: 1, count: 3, tick: s.tick - 3 },
    { type: "grip", seat: 1, count: 0, tick: s.tick - 1 }]);
  s.tick = s.difficulty.roundTicks;
  s.grips = [0, 0];
  s.cracker.dir = 0;
  s.cracker.owner = 0;
  s.result = { winner: 0 };
  send(1);
  assert.equal(el("rope-callout").textContent, "");
  assert.match(el("loss-tip").textContent, /Send ten ants at four seconds/);
  assert.equal(el("loss-line").textContent, "Most on the rope: Coach 6, you 3. At 9s the cracker moved toward Coach. Send more than Coach before 9s.");
  p.click("language");
  assert.match(el("loss-tip").textContent, /Dördüncü saniyede/);
  assert.match(el("loss-line").textContent, /Antrenör 6, sen 3.*9\. saniyede.*9\. saniyeden önce/);
  send(2);
  assert.equal(el("loss-line").textContent, "", "a result alone gives no evidence about the opening");
  s.result = { winner: null };
  send(2);
  assert.equal(el("loss-line").textContent, "");
  assert.equal(el("loss-tip").textContent, "");
});

test("the Coach's loss advice names the second the rope opens on the near-sugar table", async t => {
  const p = await page(t, { search: "?mode=practice", scriptedPractice: true });
  const [ws] = p.sockets;
  ws.receive({ kind: "welcome", seat: 1 });
  const s = createHaul(1, { layout: "short-sugar" });
  const send = () => ws.receive(packFrame(s, 1, [false, true], []));
  s.mode = "practice";
  send();
  s.tick = s.difficulty.unlockTick;
  s.grips = [6, 0]; s.pull = [6, 3]; s.cracker.dir = -1;
  send();
  s.tick += 5;
  send();
  s.tick = s.difficulty.roundTicks;
  s.cracker.owner = 0; s.result = { winner: 0 };
  send();
  assert.match(p.doc.getElementById("loss-line").textContent, /At 11s .* before 11s\./);
});

test("slider callout uses grip counts, movement direction and the open rope for either seat", async t => {
  await page(t);
  const { ropeCallout } = await import("../public/haul/play/haul.js?test=" + encodeURIComponent(t.name));
  const s = createHaul(1);
  s.tick = s.difficulty.unlockTick + 1;
  s.grips = [4, 4];
  s.pull = [15, 12];
  s.cracker.dir = 1;
  assert.equal(ropeCallout(s, 0, "Rival", "en"), "Rival is pulling. Slide past 4.");
  assert.equal(ropeCallout(s, 0, "Rival", "tr"), "Rival çekiyor. En az 5 karınca gönder.");
  assert.equal(ropeCallout(s, 1, "Rival", "en"), "");
  s.grips = [5, 4];
  assert.equal(ropeCallout(s, 0, "Rival", "en"), "");
  s.cracker.dir = 0;
  assert.equal(ropeCallout(s, 1, "Rival", "en"), "");
  s.cracker.dir = -1;
  assert.equal(ropeCallout(s, 1, "Rival", "en"), "Rival is pulling. Slide past 5.");
  s.grips[0] = 20;
  assert.equal(ropeCallout(s, 1, "Rival", "en"), "Rival is pulling with all twenty.");
  s.cracker.owner = 0;
  assert.equal(ropeCallout(s, 1, "Rival", "en"), "");
  s.cracker.owner = null;
  s.result = { winner: 0 };
  assert.equal(ropeCallout(s, 1, "Rival", "en"), "");
});

test("a late arrival reports the rope counts seen since joining", async t => {
  const p = await page(t, { search: "?mode=practice", scriptedPractice: true });
  const [ws] = p.sockets;
  ws.receive({ kind: "welcome", seat: 0 });
  const s = createHaul(1);
  s.mode = "practice";
  s.tick = 250;
  s.grips = [1, 5];
  s.cracker.dir = 1;
  ws.receive(packFrame(s, 1, [true, false], []));
  s.tick = s.difficulty.roundTicks;
  s.result = { winner: 1 };
  s.grips = [0, 0];
  s.cracker.dir = 0;
  ws.receive(packFrame(s, 1, [true, false], []));
  assert.match(p.doc.getElementById("loss-line").textContent,
    /Most you saw on the rope: Coach 5, you 1\./);
  assert.doesNotMatch(p.doc.getElementById("loss-line").textContent, /cracker moved/);
});

test("a settled Coach loss without a horn frame still gives the first-loss cue", async t => {
  const p = await page(t);
  const { start, finishDuel } = await import("../public/haul/play/haul.js?test=" + encodeURIComponent(t.name));
  const { connectDuel } = await import("../public/haul/ranked-transport.js");
  const match = { id: crypto.randomUUID(), kind: "bot", botId: "practice" };
  start("bot", { botId: "practice", connect: callbacks => connectDuel(match, callbacks, {
    phase() {}, result: () => finishDuel("lost"), lost() { assert.fail("unexpected disconnect"); },
  }) });
  const [ws] = p.sockets;
  ws.receive({ kind: "welcome", seat: 0, mode: "practice" });
  ws.receive({ kind: "result", reason: "forfeit", winner: 1 });
  const note = p.doc.getElementById("bot-note");
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /Coach.*Send ten ants at four seconds/);
  p.click("language");
  assert.match(note.textContent, /Antrenör.*Dördüncü saniyede/);
  assert.equal(p.doc.getElementById("loss-line").textContent, "");
});

for (const [bot, layout, en, tr] of [
  ["pollen", "short-haul", /recall ten at 16s/, /16\. saniyede onunu geri çağır/],
  ["tug", "short-sugar", /Set yours three higher, up to nineteen/, /üç fazlasına getir, ama on dokuzu geçme/],
  ["rival", "short-sugar", /Hold 16, drop to 14/, /16 karınca tut.*14’e in/],
  ["rival", "short-haul", /recall for sugar/, /şeker için geri dön/],
  ["marshal", "short-sugar", /match that count/, /aynı sayıyı seç/],
  ["tempo", "short-haul", /one higher, up to twenty/, /sen bir fazlasını seç/],
]) test(`beaten ${bot} has a loss cue on ${layout} in both languages`, async t => {
  const p = await page(t);
  const { start } = await import("../public/haul/play/haul.js?test=" + encodeURIComponent(t.name));
  const { connectDuel } = await import("../public/haul/ranked-transport.js");
  const match = { id: crypto.randomUUID(), kind: "bot", botId: bot };
  start("bot", { beaten: true, botId: bot, connect: callbacks => connectDuel(match, callbacks, {
    phase() {}, result() {}, lost() { assert.fail("unexpected disconnect"); },
  }) });
  const [ws] = p.sockets;
  ws.receive({ kind: "welcome", seat: 0, mode: "practice" });
  const s = createHaul(1, { layout });
  s.tick = s.difficulty.roundTicks;
  s.result = { winner: 1 };
  ws.receive(packFrame(s, 1, [true, false], []));
  const tip = p.doc.getElementById("loss-tip"), line = p.doc.getElementById("loss-line");
  assert.match(tip.textContent, en);
  assert.equal(line.textContent, "");
  p.click("language");
  assert.match(tip.textContent, tr);
  assert.equal(line.textContent, "");
});

for (const tapped of [null, "back", "more-games"]) test(`a socket close ${tapped ? "after tapping " + tapped + " is a leave, not" : "without a tap is"} a connection gap`, async t => {
  // Firefox for Android closes the socket 20-60 ms after the tap, before pagehide (lab runs 2026-11-29).
  const p = await page(t);
  p.click("play");
  const ws = p.sockets[0];
  ws.receive({ kind: "welcome", room: "one", token: "private-one", seat: 0 });
  const s = createHaul(1);
  frame(ws, s, 1);
  s.tick = 40;
  frame(ws, s, 1);
  if (tapped) p.click(tapped);
  ws.onclose({ code: 1001 });
  if (!tapped) p.click("back");
  const runs = await flush(p.received, 1);
  assert.equal(runs[0].data.outcome, "left");
  assert.equal(runs[0].data.events.some(e => e.type === "connection_gap"), !tapped);
});

for (const [lang, limit, leave] of [['en', /20 rematches/i, /leave/i], ['tr', /20 rövanş/i, /ayrıl/i]]) {
  test('the last practice end card offers only leaving in ' + lang, async t => {
    const p = await page(t, { search: '?queued=1&lang=' + lang, scriptedPractice: true });
    const [ws] = p.sockets, s = enter(p, ws);
    s.mode = 'practice';
    s.result = { winner: null };
    frame(ws, s, 21);
    const el = id => p.doc.getElementById(id);
    assert.equal(el('end').hidden, false);
    assert.match(el('rematch-status').textContent, limit);
    for (const action of ['rematch', 'change-rival', 'cloth-vote']) {
      assert.equal(el(action).hidden, true);
      assert.equal(el(action).disabled, true);
    }
    assert.equal(el('more-games').hidden, false);
    assert.match(el('more-games').textContent, leave);
    assert.match(el('more-games').href, /\/haul\/\?lang=/);
    assert.equal(el('more-games').target, '_top');
  });
}

test("after a first win Coach says what changes, plays it in the rematch and teaches its own answer", async t => {
  const p = await page(t, { search: "?mode=practice", lobbyClick: "practice" });
  const text = id => p.doc.getElementById(id).textContent;
  await p.waitForPracticeFrame();
  assert.match(text("bot-note"), /four ants, then six/);
  p.advancePractice(4 * 20);
  moveSlider(p, 12, "change");
  p.advancePractice(2000);
  assert.equal(text("result"), "You win.");
  assert.equal(text("loss-tip"), "Coach · Well pulled. Next match I send twelve ants, not six, at eight seconds.");
  p.click("language");
  assert.match(text("loss-tip"), /^Antrenör · İyi çektin\. .*on iki karınca/);
  p.click("language");
  await rematchReady(p);
  p.click("rematch");
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(text("bot-note"), /then twelve at eight seconds/);
  p.advancePractice(2000);
  assert.equal(text("result"), "Coach wins.");
  assert.match(text("loss-line"), /Coach 12, you 0/);
  assert.doesNotMatch(text("loss-line"), /Send more/, "orders just before the rope opens lose to twelve");
  assert.match(text("loss-tip"), /^Send twelve ants at four seconds/);
  await rematchReady(p);
  p.click("rematch");
  await new Promise(resolve => setTimeout(resolve, 0));
  p.advancePractice(4 * 20);
  moveSlider(p, 12, "change");
  p.advancePractice(2000);
  assert.equal(text("result"), "You win.");
  assert.equal(text("loss-tip"), "", "a win over the second lesson announces nothing");
  const runs = await flush(p.received, 3);
  assert.deepEqual(runs.map(run => run.data.start.coachLesson), [1, 2, 2]);
});
