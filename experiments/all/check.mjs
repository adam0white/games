import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, SourceTextModule } from 'node:vm';
import { encode } from '../fox/compact.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
// Only the DOM operations needed to dispatch hub events and inspect their output.
class Element extends EventTarget {
  children = []; dataset = {}; style = { setProperty() {}, removeProperty() {} };
  classList = { add: c => { this.className += ' ' + c; }, remove() {}, toggle() {} };
  isConnected = true;
  attributes = new Map();
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  after(el) { this.nextElementSibling = el; }
  focus() {}
  get firstChild() { return this.children[0]; }
  get lastChild() { return this.children.at(-1); }
  append(...children) { for (const c of children) if (c instanceof Element) c.parent = this; this.children.push(...children); }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  replaceWith(next) { this.isConnected = false; next.parent = this.parent; this.parent.children[this.parent.children.indexOf(this)] = next; }
  querySelectorAll(s) {
    const cls = s.split('.').at(-1);
    return this.children.filter(c => c instanceof Element).flatMap(c =>
      [...(c.className?.split(' ').includes(cls) ? [c] : []), ...c.querySelectorAll(s)]);
  }
  querySelector(s) { return this.querySelectorAll(s)[0]; }
  contains() { return false; }
  getBoundingClientRect() { return { top: 0 }; }
}

async function page(search = '', saves = {}) {
  const elements = new Map(), timers = new Map(), requests = [], window = {};
  const document = Object.assign(new EventTarget(), { createElement: () => new Element(), documentElement: {}, head: new Element(), body: new Element() });
  document.getElementById = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
  document.querySelectorAll = () => [];
  const connection = new EventTarget(), media = Object.assign(new EventTarget(), { matches: true });
  const root = new URL('../', import.meta.url);
  const context = createContext({
    window, document, Event, AbortController, URL, URLSearchParams, TextEncoder, TextDecoder, atob, navigator: { connection, languages: ['en'] },
    localStorage: { getItem: k => saves[k] ?? null, setItem: (k, v) => { saves[k] = String(v); } },
    location: new URL('https://example.test/' + search), history: { replaceState() {} },
    innerHeight: 800, scrollY: 0, getComputedStyle: () => ({ marginTop: '0' }), addEventListener() {}, removeEventListener() {}, cancelAnimationFrame() {},
    performance: { now: () => 0, getEntriesByType: () => [] }, matchMedia: q => q.includes('700px') ? media : new EventTarget(),
    IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    setTimeout: fn => { const id = Symbol(); timers.set(id, fn); return id; },
    clearTimeout: id => timers.delete(id),
    fetch: (url, { signal }) => { requests.push({ url, signal }); return new Promise(() => {}); },
  });
  const cached = new Map();
  const load = id => {
    if (!cached.has(id)) cached.set(id, new SourceTextModule(read(id), { context, identifier: id }));
    return cached.get(id);
  };
  const module = load(new URL('./hub.js', import.meta.url).href);
  await module.link((id, from) => load(id.startsWith('/') ? new URL(id.slice(1), root).href : new URL(id, from.identifier).href));
  await module.evaluate();
  return {
    get: document.getElementById, state: window.hubState, requests, connection, timers,
    fire: (el, type, props) => el.dispatchEvent(Object.assign(new Event(type), props)),
    runTimer() { const entry = timers.entries().next().value; if (entry) { timers.delete(entry[0]); entry[1](); } },
  };
}

test('two stationary touches do not turn the trailer, one swipe does', async () => {
  const { get, fire, state } = await page();
  const stage = get('main').querySelector('.slidebox');
  const touch = (type, id, x) => fire(stage, type, { pointerType: 'touch', pointerId: id, isPrimary: id === 1, clientX: x, clientY: 0 });
  const first = state().featured;
  touch('pointerdown', 1, 100); touch('pointerdown', 2, 235); touch('pointerup', 1, 100); touch('pointerup', 2, 235);
  assert.equal(state().featured, first);
  touch('pointerdown', 1, 235); touch('pointerup', 1, 100);
  assert.equal(state().featured, 'ant-promotion');
  assert.match(read('./hub.css'), /\.trailer \.slide\s*\{[^}]*touch-action:\s*pan-y pinch-zoom/);
});

function loop(page) {
  const trailer = page.get('main').querySelector('.trailer');
  const img = new Element(); img.className = 'loop';
  trailer.querySelector('.slidebox').append(img);
  page.fire(trailer, 'looping');
}

test('a manual turn stays stopped after language, filter, and view redraws', async () => {
  const p = await page();
  p.fire(p.get('main').querySelector('.next'), 'click');
  p.fire(p.get('lang'), 'click');
  p.fire(p.get('lang').nextElementSibling.children.find(b => b.dataset.lang === 'tr'), 'click');
  assert.equal(p.state().lang, 'tr');
  loop(p);
  assert.equal(p.timers.size, 0, 'language redraw');
  p.fire(p.get('who').children.find(b => b.dataset.who === 'solo'), 'click'); loop(p);
  assert.equal(p.timers.size, 0, 'filter redraw');
  p.fire(p.get('view'), 'click'); p.fire(p.get('view'), 'click'); loop(p);
  assert.equal(p.timers.size, 0, 'view redraw');
});

test('the Fox card and a saved game both lead to the same theatre', async () => {
  const book = encode({ run: { v: 1, company: { completed: 1 } }, at: Date.now() });
  const p = await page('', { 'fox:run:v1': JSON.stringify(book) });
  const root = p.get('main');
  p.fire(root.querySelectorAll('.dot').find(b => b.dataset.slug === 'fox'), 'click');
  const card = root.querySelector('.slide'), resume = p.get('contList').firstChild;
  assert.equal(card.href, '/fox/');
  assert.equal(resume.href, card.href);
  assert.equal(card.querySelector('.name').textContent, 'The Fox Ate the Moon');
  assert.equal(card.querySelector('.line').textContent, 'Tell one tale with a paper moon, teach it to a friend, and grow a theatre around your own hands.');
  assert.equal(card.querySelector('.shot').dataset.loop, '/all/previews/fox-loop.webp');
  p.fire(p.get('lang'), 'click');
  p.fire(p.get('lang').nextElementSibling.children.find(b => b.dataset.lang === 'tr'), 'click');
  assert.equal(root.querySelector('.slide').href, '/fox/?lang=tr');
  assert.match(root.querySelector('.slide').querySelector('.line').textContent, /kâğıt.*ay.*tiyatro/i);
});

test('Save-Data aborts the next loop request unless Motion was explicitly enabled', async () => {
  const p = await page();
  loop(p); p.runTimer();
  assert.equal(p.requests.length, 1);
  p.connection.saveData = true; p.fire(p.connection, 'change');
  assert.equal(p.requests[0].signal.aborted, true);
  p.fire(p.get('motion'), 'click');
  loop(p); p.runTimer();
  p.fire(p.connection, 'change');
  assert.equal(p.requests[1].signal.aborted, false);
});

test('the root fallback omits the retired experiments page', () => {
  assert.equal([...read('./index.html').matchAll(/href="\/experiments\/"/g)].length, 0);
});

test('the feedback menu omits the retired experiments page', () => {
  const { games } = JSON.parse(read('../kit/games.json'));
  assert.ok(games.every(game => game.slug !== 'experiments'));
});

test('the static experiments index falls back to the root', () => {
  const html = read('../experiments/index.html');
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\/">/);
  assert.doesNotMatch(html, /experimentsState/);
});
