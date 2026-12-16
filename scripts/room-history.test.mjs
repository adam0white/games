import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const pages = new URL('../experiments/', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier === './marks.js' && context.parentURL?.includes('/small/main.js?')) {
    return next(new URL(specifier + new URL(context.parentURL).search, context.parentURL).href, context);
  }
  return next(specifier.startsWith('/') ? new URL('.' + specifier, pages).href : specifier, context);
} });

class Element {
  constructor(tag = '', classes = '') {
    this.tag = tag; this.className = classes; this.children = []; this.dataset = {};
    this.style = { setProperty() {}, removeProperty() {} };
    this.classList = { add() {}, remove() {}, toggle() {}, contains: cls => this.className.split(' ').includes(cls) };
    this.listeners = new Map();
    this.clientWidth = 360; this.offsetWidth = 320; this.offsetHeight = 30; this.offsetLeft = this.scrollLeft = 0;
  }
  set innerHTML(html) {
    this.children = [...html.matchAll(/<article class="([^"]+)" data-i="(\d+)"/g)].map(([, classes, i]) => {
      const card = new Element('article', classes);
      card.dataset.i = i; card.append(new Element('a', 'play')); return card;
    });
  }
  get firstChild() { return this.children[0]; }
  get lastChild() { return this.children.at(-1); }
  get firstElementChild() { return this.children[0]; }
  append(...nodes) { for (const node of nodes) { if (node instanceof Element) node.parent = this; this.children.push(node); } }
  prepend(...nodes) { this.children.unshift(...nodes); }
  after() {}
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); }
  replaceWith(node) { node.parent = this.parent; this.parent.children[this.parent.children.indexOf(this)] = node; }
  querySelectorAll(selector) {
    const nodes = this.children.filter(child => child instanceof Element);
    const match = node => selector === 'button' ? node.tag === 'button' : selector.startsWith('.') && node.classList.contains(selector.slice(1));
    return nodes.flatMap(node => [...(match(node) ? [node] : []), ...node.querySelectorAll(selector)]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  setAttribute() {}
  removeAttribute() {}
  contains(node) { return this === node || this.children.some(child => child instanceof Element && child.contains(node)); }
  getBoundingClientRect() { return { top: 0 }; }
  addEventListener(type, handler) { this.listeners.set(type, handler); }
  click(event = {}) { (this.listeners.get('click') ?? this.onclick)?.(event); }
  scrollTo({ left }) { this.scrollLeft = left; }
}

const storage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
};

let load = 0;
function tab(t) {
  const sessionStorage = storage(), localStorage = storage();
  const setGlobal = (key, value) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => { if (previous) Object.defineProperty(globalThis, key, previous); else delete globalThis[key]; });
  };
  const globals = {
    sessionStorage, localStorage, innerHeight: 760, scrollY: 0, scrollTo() {}, requestAnimationFrame() {}, cancelAnimationFrame() {},
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    getComputedStyle: () => ({ marginTop: '0', paddingBottom: '0' }),
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    setInterval() {}, setTimeout() {}, fetch: () => assert.fail('a room made an unexpected request'),
  };
  for (const [key, value] of Object.entries(globals)) setGlobal(key, value);
  const pageGlobals = new Map();
  return async entry => {
    const elements = new Map();
    const get = id => {
      if (['rooms', 'gear', 'brand', 'home', 'account', 'top'].includes(id)) return null;
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    };
    const document = new Element();
    Object.assign(document, { body: new Element(), head: new Element(), documentElement: new Element(), getElementById: get, createElement: tag => new Element(tag) });
    const window = {};
    const globals = { window, document, addEventListener() {}, removeEventListener() {} };
    const history = { get state() { return entry.state; }, replaceState(state, _, url) {
      entry.state = state;
      if (url) entry.url = new URL(url, entry.url).href;
    } };
    globals.history = history;
    globals.location = { get href() { return entry.url; }, get search() { return new URL(entry.url).search; },
      get hash() { return new URL(entry.url).hash; }, get pathname() { return new URL(entry.url).pathname; },
      origin: 'https://pocketpicnic.party' };
    for (const [key, value] of Object.entries(globals)) {
      if (pageGlobals.has(key)) globalThis[key] = value;
      else { setGlobal(key, value); pageGlobals.set(key, true); }
    }
    const pocket = location.pathname === '/small/';
    await import(new URL((pocket ? 'small/main.js' : 'all/hub.js') + '?load=' + ++load, pages));
    return { state: pocket ? window.smallState : window.hubState, get };
  };
}

const entry = (path = '/') => ({ url: 'https://pocketpicnic.party' + path, state: null });
const filter = (page, who) => page.get('who').children.find(button => button.dataset.who === who).click();
const card = (page, slug) => page.get('main').querySelectorAll('.dot').find(button => button.dataset.slug === slug).click();
const pocketView = (page, view) => page.get('views').click({ target: { closest: () => ({ dataset: { view } }) } });

test('Picnic history reloads its own filter and card', async t => {
  const loadRoom = tab(t), first = entry(), second = entry();
  const picnic = await loadRoom(first);
  assert.equal(picnic.state().featured, 'lantern');
  const later = await loadRoom(second);
  filter(later, 'online'); card(later, 'haul');
  assert.equal((await loadRoom(entry())).state().featured, 'haul', 'ordinary tab visit remembers Haul');
  assert.equal((await loadRoom(first)).state().who, 'all');
  assert.equal(first.url, 'https://pocketpicnic.party/');
  assert.equal((await loadRoom(second)).state().featured, 'haul');
});

test('Pocket history reloads its own view and card', async t => {
  const loadRoom = tab(t), first = entry('/small/'), second = entry('/small/');
  const pocket = await loadRoom(first), original = pocket.state().order[pocket.state().at];
  const later = await loadRoom(second);
  pocketView(later, 'together');
  later.get('next').click();
  assert.equal(later.state().at, 1);
  const tabVisit = await loadRoom(entry('/small/'));
  assert.equal(tabVisit.state().view, 'together', 'ordinary tab visit remembers Together');
  assert.equal(tabVisit.state().at, 1, 'ordinary tab visit remembers the card');
  const back = await loadRoom(first);
  assert.equal(back.state().view, 'all');
  assert.equal(back.state().order[back.state().at], original);
  const forward = await loadRoom(second);
  assert.equal(forward.state().view, 'together');
  assert.equal(forward.state().at, 1);
});

test('an explicit Picnic card leaves the saved List look for a later tab visit', async t => {
  const loadRoom = tab(t);
  localStorage.setItem('all:set:look', 'list');
  const linked = entry('/?g=kitchen');
  assert.equal((await loadRoom(linked)).state().look, 'trailer');
  assert.equal((await loadRoom(entry())).state().look, 'list');
  assert.equal((await loadRoom(linked)).state().look, 'trailer');
});

test('an explicit Picnic game wins over an incompatible filter', async t => {
  const loadRoom = tab(t);
  const linked = entry('/?who=online&g=kitchen');
  const page = await loadRoom(linked);
  assert.deepEqual([page.state().who, page.state().featured, new URL(linked.url).search], ['all', 'kitchen', '?g=kitchen']);
  filter(page, 'online'); // the tap is newer than the address: the filter holds and the address follows
  const now = new URL(linked.url).searchParams;
  assert.deepEqual([page.state().who, now.get('who')], ['online', 'online']);
  assert.notEqual(page.state().featured, 'kitchen');
  assert.equal(now.get('g'), page.state().featured);
  const compatible = await loadRoom(entry('/?who=online&g=haul'));
  assert.deepEqual([compatible.state().who, compatible.state().featured], ['online', 'haul']);
});

test('Pocket starts at the new UTC pick when yesterday’s card expires', async t => {
  const loadRoom = tab(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-17T23:59:00Z') });
  const old = entry('/small/');
  const yesterday = await loadRoom(old);
  assert.equal(yesterday.state().order[yesterday.state().at], 'borrowed');
  t.mock.timers.setTime(Date.parse('2026-12-18T00:01:00Z'));
  const today = await loadRoom(entry('/small/'));
  assert.equal(today.state().order[today.state().at], 'flock');
  const back = await loadRoom(old);
  assert.equal(back.state().order[back.state().at], 'flock', 'history cards expire too');
  const linked = await loadRoom(entry('/small/?g=borrowed'));
  assert.equal(linked.state().order[linked.state().at], 'borrowed', 'explicit links still work');
});
