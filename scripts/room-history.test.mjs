import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setImmediate as tick } from 'node:timers/promises';
import { words } from '../experiments/kit/i18n.js';
import { FACTS } from '../experiments/all/facts.js';
import { SMALL, playersOf } from '../experiments/small/catalog.js';
import { withLang } from '../experiments/today/dailies.js';
import { startClubs } from '../experiments/today/clubs.js';
import { drawThree, threeNow } from '../experiments/today/three.js';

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
    const element = this;
    this.classList = { add() {}, remove() {}, toggle() {}, contains: cls => this.className.split(' ').includes(cls),
      get 0() { return element.className.split(' ')[0]; } };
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
  after(node) { this.nextElementSibling = node; }
  before(node) { this.previousElementSibling = node; }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); }
  replaceWith(node) { node.parent = this.parent; this.parent.children[this.parent.children.indexOf(this)] = node; }
  querySelectorAll(selector) {
    const nodes = this.children.filter(child => child instanceof Element);
    const match = node => selector.startsWith('.') ? node.classList.contains(selector.slice(1)) : node.tag === selector;
    return nodes.flatMap(node => [...(match(node) ? [node] : []), ...node.querySelectorAll(selector)]);
  }
  querySelector(selector) {
    const card = /^\[data-code="(\w+)"\] (.+)$/.exec(selector);
    if (card) return this.children.find(el => el.dataset.code === card[1])?.querySelector(card[2]);
    return this.querySelectorAll(selector)[0] ?? null;
  }
  closest(selector) {
    if (this.tag === selector || (selector === '[data-code]' && this.dataset.code)) return this;
    return this.parent?.closest(selector);
  }
  attributes = new Map();
  setAttribute(key, value) { this.attributes.set(key, value); if (key === 'data-code') this.dataset.code = value; }
  getAttribute(key) { return this.attributes.get(key) ?? null; }
  focus() { document.activeElement = this; }
  removeAttribute(key) { this.attributes.delete(key); }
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
function tab(t, languages = ['en']) {
  const sessionStorage = storage(), localStorage = storage();
  const setGlobal = (key, value) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => { if (previous) Object.defineProperty(globalThis, key, previous); else delete globalThis[key]; });
  };
  const globals = {
    sessionStorage, localStorage, navigator: { languages }, innerHeight: 760, scrollY: 0, scrollTo() {}, requestAnimationFrame() {}, cancelAnimationFrame() {},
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
      if (['gear', 'brand', 'account', 'top'].includes(id)) return null;
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    };
    get('acct').setAttribute('href', '/you/');
    for (const room of ['small', 'games', 'today', 'party']) {
      const a = new Element('a'); a.dataset.room = room;
      a.append(new Element('span', 'rname')); get('rooms').append(a);
    }
    const document = new Element();
    Object.assign(document, { body: new Element(), head: new Element(), documentElement: new Element(), getElementById: get, createElement: tag => new Element(tag) });
    const window = new EventTarget(), events = new EventTarget();
    Object.assign(document, { defaultView: window, visibilityState: 'visible', createTextNode: String,
      addEventListener: events.addEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events) });
    const globals = { window, document, addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window) };
    const history = { get state() { return entry.state; }, replaceState(state, _, url) {
      entry.state = state;
      if (url) entry.url = new URL(url, entry.url).href;
    } };
    globals.history = history;
    globals.location = { get href() { return entry.url; }, get search() { return new URL(entry.url).search; },
      get hash() { return new URL(entry.url).hash; }, get pathname() { return new URL(entry.url).pathname; },
      get origin() { return new URL(entry.url).origin; } };
    for (const [key, value] of Object.entries(globals)) {
      if (pageGlobals.has(key)) globalThis[key] = value;
      else { setGlobal(key, value); pageGlobals.set(key, true); }
    }
    if (location.pathname === '/party/') return { get }; // the clubs test mounts just that sheet
    if (location.pathname === '/today/') {
      document.append(get('dailies'));
      await import(new URL('today/today.js?load=' + ++load, pages));
      return { state: window.todayState, get };
    }
    const pocket = location.pathname === '/small/';
    await import(new URL((pocket ? 'small/main.js' : 'all/hub.js') + '?load=' + ++load, pages));
    return { state: pocket ? window.smallState : window.hubState, get };
  };
}

const entry = (path = '/') => ({ url: 'https://pocketpicnic.party' + path, state: null });
const back = () => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));

function choose(page, code) {
  assert.notEqual(page.state().lang, code);
  const button = page.get('lang');
  button.click();
  button.nextElementSibling.children.find(b => b.dataset.lang === code).click();
  assert.equal(page.state().lang, code);
}
const chooseEnglish = page => choose(page, 'en');

function turkishTab(t, denied) {
  const load = tab(t, ['tr-TR', 'en']);
  if (denied) localStorage.getItem = localStorage.setItem = () => { throw new Error('storage denied'); };
  globalThis.fetch = async () => Response.json({ boards: [] });
  return load;
}

// Follow the rendered href with the game's real language picker, then initialise it again on reload.
function followGame(href) {
  globalThis.location = new URL(href, location.href);
  const open = () => words({ en: {}, tr: {} }).lang();
  assert.equal(open(), 'en', href);
  assert.equal(open(), 'en', 'reload ' + href);
}

for (const denied of [true, false]) {
  const mode = denied ? 'denied' : 'working';
  test(`Picnic Play and reload keep English with storage ${mode}`, async t => {
    const load = turkishTab(t, denied), home = entry('/?g=lantern#play');
    const page = await load(home);
    assert.equal(page.get('main').querySelector('.card').href, '/lantern/?lang=tr');
    chooseEnglish(page);
    const play = page.get('main').querySelector('.card').href;
    assert.equal(play, denied ? '/lantern/?lang=en' : '/lantern/');
    followGame(play);
    assert.equal((await load(home)).state().lang, 'en');
    assert.equal(home.url, entry('/?g=lantern' + (denied ? '&lang=en' : '') + '#play').url);
  });

  test(`the Today tab and home link keep English with storage ${mode}`, async t => {
    const load = turkishTab(t, denied), page = await load(entry());
    chooseEnglish(page);
    const href = page.get('rooms').children.find(a => a.dataset.room === 'today').getAttribute('href');
    assert.equal(href, denied ? '/today/?lang=en' : '/today/');
    const daily = await load(entry(href));
    assert.equal(daily.state().lang, 'en');
    assert.equal(daily.get('home').getAttribute('href'), denied ? '/?lang=en' : '/');
  });

  test(`daily links keep English with storage ${mode}`, async t => {
    const daily = await turkishTab(t, denied)(entry('/today/?lang=tr'));
    chooseEnglish(daily);
    const play = daily.get('dailies').querySelector('.go').getAttribute('href');
    assert.equal(play, denied ? '/lantern/?daily=1&lang=en' : '/lantern/?daily=1');
    assert.equal(daily.get('featured').querySelector('.dish').href, play);
    const locked = daily.get('dailies').querySelector('.locked').querySelector('.go');
    assert.equal(locked.getAttribute('href'), denied ? '/grapevine/?lang=en' : '/grapevine/');
    followGame(play);
  });

  test(`choosing English on Today survives reload with storage ${mode}`, async t => {
    const load = turkishTab(t, denied), today = entry('/today/?src=test#three');
    const page = await load(today);
    chooseEnglish(page);
    assert.equal((await load(today)).state().lang, 'en');
    assert.equal(today.url, entry('/today/?src=test' + (denied ? '&lang=en' : '') + '#three').url);
  });

  test(`Today's three keep the explicit language and source with storage ${mode}`, async t => {
    const page = await turkishTab(t, denied)(entry('/today/?lang=en'));
    const box = page.get('three'); drawThree(box);
    assert.equal(box.querySelector('.three-all').href, denied ? '/small/?lang=en#tonight' : '/small/#tonight');
    const play = box.querySelector('.three-game').href;
    assert.equal(new URL(play, location.href).search, denied ? '?from=small&lang=en' : '?from=small');
    followGame(play);
  });
}

test('English from the browser alone leaves links bare even without a stored choice', async t => {
  const load = tab(t, ['en']);
  assert.equal((await load(entry())).get('main').querySelector('.card').href, '/lantern/');
});

test('Picnic keeps incoming English when storage still reads an older choice', async t => {
  const load = turkishTab(t, false), home = entry('/?lang=en');
  localStorage.setItem('kit:lang', 'tr');
  localStorage.setItem = () => { throw new Error('quota exceeded'); };
  await load(home);
  assert.equal((await load(home)).state().lang, 'en');
});

test('Play, Continue, With a friend and tabs give the complete destination to the language helper', async t => {
  const load = turkishTab(t, false);
  localStorage.setItem('lantern-bank', '1');
  localStorage.setItem = () => { throw new Error('quota exceeded'); };
  const { ROOMS } = await import('../experiments/all/rooms.js');
  const friend = SMALL.find(g => playersOf(g).some(p => ['same-phone', 'friend-link'].includes(p)));
  const original = [ROOMS.today, friend.href];
  t.after(() => { delete FACTS.lantern.play; [ROOMS.today, friend.href] = original; });
  FACTS.lantern.play = '/lantern/?daily=1&lang=tr#river';
  ROOMS.today = '/today/?src=test#three';
  friend.href = 'https://elsewhere.example/game/';
  const page = await load(entry('/?lang=en'));
  assert.equal(page.get('main').querySelector('.card').href, '/lantern/?daily=1&lang=en#river');
  assert.equal(page.get('contList').querySelector('.cont-game').href, '/lantern/?daily=1&lang=en#river');
  assert.equal(page.get('rooms').children.find(a => a.dataset.room === 'today').getAttribute('href'), '/today/?src=test&lang=en#three');
  filter(page, 'friend');
  assert.equal(page.get('also').querySelector('.also-game').href, friend.href);
});

test('language links stay on this origin and replace lang once before the fragment', async t => {
  const home = entry('/?lang=en');
  await turkishTab(t, true)(home);
  assert.equal(withLang('/small/?lang=tr&x=1&lang=tr#tonight', 'en'), '/small/?lang=en&x=1#tonight');
  assert.equal(withLang(location.origin + '/today/#three', 'en'), location.origin + '/today/?lang=en#three');
  for (const href of ['https://play.adamwhite.work/', 'https://pocketpicnic.party.example/', '//elsewhere.example/',
    '/\\elsewhere.example/', 'https://pocketpicnic.party:8443/', 'http://pocketpicnic.party/', 'mailto:a@example.com',
    '#settings', '?src=x', '../small/', '']) {
    for (const lang of ['en', 'tr']) assert.equal(withLang(href, lang), href);
  }
  home.url = 'https://play.adamwhite.work/?lang=en';
  assert.equal(withLang('/lantern/', 'en'), '/lantern/');
});

test("Today's three preserve existing queries and fragments when adding the source and language", async t => {
  const page = await turkishTab(t, true)(entry('/today/?lang=en'));
  const game = threeNow().set[0], original = game.href;
  t.after(() => { game.href = original; });
  game.href = '/small/example/?mode=pair#start';
  const box = page.get('three'); drawThree(box);
  assert.equal(box.querySelector('.three-game').href, '/small/example/?mode=pair&from=small&lang=en#start');
});

for (const denied of [true, false]) {
  test(`a Turkish browser keeps the original links without a choice, storage denied=${denied}`, async t => {
    const load = turkishTab(t, denied);
    const home = await load(entry()), daily = await load(entry('/today/'));
    for (const page of [home, daily]) {
      assert.equal(page.get('home').getAttribute('href'), '/?lang=tr');
      assert.deepEqual(page.get('rooms').children.map(a => a.getAttribute('href')),
        ['/small/?lang=tr', '/?lang=tr', '/today/?lang=tr', '/party/?lang=tr']);
      assert.equal(page.get('acct').getAttribute('href'), '/you/');
    }
    assert.equal(home.get('main').querySelector('.card').href, '/lantern/?lang=tr');
    assert.equal(daily.get('dailies').querySelector('.go').getAttribute('href'), '/lantern/?daily=1&lang=tr');
    const box = daily.get('three'); drawThree(box);
    assert.equal(box.querySelector('.three-all').href, '/small/?lang=tr#tonight');
    assert.equal(box.querySelector('.three-game').href, threeNow().set[0].href + '?from=small&lang=tr');
    assert.equal(location.search, '');
  });
}

for (const path of ['/', '/today/']) {
  test(`${path} Back cannot replace an unsaved incoming choice with stale storage`, async t => {
    const load = turkishTab(t, false);
    localStorage.setItem('kit:lang', 'tr');
    localStorage.setItem = () => { throw new Error('read only'); };
    const page = await load(entry(path + '?lang=en'));
    back();
    assert.equal(page.state().lang, 'en');
    assert.equal(page.get('home').getAttribute('href'), '/?lang=en');
  });

  test(`${path} a rejected replaceState keeps the menu choice through redraw and Back`, async t => {
    const load = turkishTab(t, true), page = await load(entry(path + '?lang=tr'));
    history.replaceState = () => { throw new Error('history denied'); };
    chooseEnglish(page);
    assert.equal(location.search, '?lang=tr');
    assert.equal(page.get('home').getAttribute('href'), '/?lang=en');
    back();
    if (path === '/') {
      filter(page, 'friend');
      assert.equal(page.get('main').querySelector('.card').href, '/lantern/?lang=en');
    } else {
      assert.equal(page.get('featured').querySelector('.dish').href, '/lantern/?daily=1&lang=en');
      const box = page.get('three'); drawThree(box);
      assert.equal(box.querySelector('.three-all').href, '/small/?lang=en#tonight');
    }
    assert.equal((await load(entry(path))).state().lang, 'tr', 'a fresh document has no pending choice');
  });

  test(`${path} Back still adopts a newer stored choice after a successful save`, async t => {
    const page = await turkishTab(t, false)(entry(path));
    chooseEnglish(page);
    localStorage.setItem('kit:lang', 'tr');
    back();
    assert.equal(page.state().lang, 'tr');
    assert.equal(page.get('home').getAttribute('href'), '/?lang=tr');
  });
}

test('Daily revalidates on Back, retries once, and recovers on reconnect', async t => {
  const load = tab(t);
  let calls = 0, score = 10;
  globalThis.fetch = async () => {
    calls++;
    if (!score) throw new Error('offline');
    return Response.json({ day: new Date().toISOString().slice(0, 10), boards: [{ game: 'lantern-daily', rows: [{ n: 'X', s: score }] }] });
  };
  const page = await load(entry('/today/?lang=en'));
  const river = () => page.get('dailies').querySelector('.river-stat').textContent;
  await tick();
  assert.match(river(), /10$/);
  score = 20;
  back();
  document.dispatchEvent(new Event('visibilitychange'));
  await tick();
  assert.equal(calls, 2, 'two simultaneous returns share a request');
  assert.match(river(), /20$/);
  score = 0;
  document.dispatchEvent(new Event('visibilitychange'));
  await tick();
  assert.equal(calls, 4);
  assert.equal(page.state().pulse, 'off');
  score = 30;
  window.dispatchEvent(new Event('online'));
  await tick();
  assert.equal(calls, 5);
  assert.match(river(), /30$/);
});

test('a late pulse from before UTC midnight cannot replace the new river score', async t => {
  const load = tab(t), late = Promise.withResolvers();
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-17T23:59:59Z') });
  const reply = (day, s) => Response.json({ day, boards: [{ game: 'lantern-daily', rows: [{ n: 'X', s }] }] });
  globalThis.fetch = () => late.promise;
  const page = await load(entry('/today/?lang=en'));
  t.mock.timers.tick(2000);
  globalThis.fetch = async () => reply('2026-12-18', 42);
  back();
  await tick();
  late.resolve(reply('2026-12-17', 99));
  await tick();
  assert.match(page.get('dailies').querySelector('.river-stat').textContent, /42$/);
});

for (const lang of ['en', 'tr']) {
  test(lang + ' Party counts clubs without adding up the same friend twice', async t => {
    const { get } = await tab(t)(entry('/party/?lang=' + lang));
    const list = ['ABCDEFGH', 'YYYYYYYY'].map(c => ({ c, n: 'Crew', k: 'x'.repeat(24) }));
    localStorage.setItem('kit:clubs', JSON.stringify({ v: 1, list }));
    globalThis.fetch = async url => Response.json(url.includes('/club/')
      ? { members: 2, rows: [{ g: 'lantern-daily', n: 'X', s: 1 }] } : { boards: [] });
    document.querySelector = get;
    for (const id of ['newsSheet', 'clubsSheet', 'shelfSheet', 'tablesSheet', 'togetherSheet']) get(id).querySelector = get;
    await import(new URL('party/party.js?load=' + ++load, pages));
    await tick();
    assert.deepEqual(window.partyState().clubs.clubs.map(c => c.rows), [1, 1]);
    assert.ok(Number(localStorage.getItem('hub:acct:badge:club')) > 0);
    assert.equal(get('clubsLine').textContent, lang === 'en' ? '2 clubs' : '2 kulüp');
    assert.equal(get('clubs').querySelectorAll('.club-who').length, 4); // one line a game (Lantern, Seed Sling) in each of the two clubs
  });

  test(lang + ' Party keeps river distance and shows the player count from three', async t => {
    const { get } = await tab(t)(entry('/party/?lang=' + lang));
    document.createElementNS = (_, tag) => new Element(tag);
    const card = new Element(), copy = new Element(), title = new Element('h2');
    card.append(copy, new Element('a', 'river-go')); copy.append(title);
    copy.parentElement = card; title.parentElement = copy; get('river').append(card);
    let people = 3;
    globalThis.fetch = async () => Response.json({ week: '2026-W51', total: 41000, goal: 100000, people });
    await import(new URL('today/river.js?load=' + ++load, pages));
    for (people of [3, 2, 1, 0]) {
      if (people !== 3) back();
      await tick();
      const line = copy.querySelector('.river-line').lastChild;
      assert.match(line, /41.*100/);
      assert.equal(/player|oyuncu/.test(line), people === 3, line);
    }
  });
}

test('club scores refresh on return and reconnect, retrying only a failed read', async t => {
  const { get } = await tab(t)(entry('/party/'));
  const codes = ['ABCDEFGH', 'YYYYYYYY'];
  localStorage.setItem('kit:clubs', JSON.stringify({ v: 1, list: codes.map(c => ({ c, n: 'Crew', k: 'x'.repeat(24) })) }));
  const calls = [0, 0];
  globalThis.fetch = async (url, init) => {
    assert.equal(url, '/lab-api/club/read'); // the code is in the body (kit/club.js, 2026-12-22)
    const i = codes.indexOf(JSON.parse(init.body).c);
    if (++calls[i] === 2 && i === 0) throw new Error('offline');
    return Response.json({ members: 3, rows: Array(calls[i]).fill({ g: 'lantern-daily', n: 'X', s: 1 }) });
  };
  const page = startClubs({ t: key => key, num: String });
  const rows = () => page.state().clubs.map(c => c.rows);
  await tick();
  assert.deepEqual(rows(), [1, 1]);
  get('clubs').querySelectorAll('.club-invite')[1].focus();
  back();
  document.dispatchEvent(new Event('visibilitychange'));
  await tick();
  assert.deepEqual(calls, [3, 2]);
  assert.deepEqual(rows(), [3, 2]);
  assert.equal(document.activeElement, get('clubs').querySelectorAll('.club-invite')[1]);
  window.dispatchEvent(new Event('online'));
  await tick();
  assert.deepEqual(rows(), [4, 3]);
});

const filter = (page, who) => page.get('who').children.find(button => button.dataset.who === who).click();
const card = (page, slug) => page.get('main').querySelectorAll('.dot').find(button => button.dataset.slug === slug).click();
const pocketView = (page, view) => page.get('views').click({ target: { closest: () => ({ dataset: { view } }) } });

test('Picnic saves a lost seven-day run before replacing the streak, with no paint or deferred imports', async t => {
  const loadRoom = tab(t);
  const now = new Date(2026, 11, 22, 12).getTime();
  t.mock.timers.enable({ apis: ['Date'], now });
  localStorage.setItem('hub:streak', JSON.stringify({ last: '2026-12-16', run: 7 }));
  const writes = t.mock.method(localStorage, 'setItem');
  await loadRoom(entry());
  assert.deepEqual(writes.mock.calls.map(c => c.arguments).filter(([k]) => k.includes('badge') || k === 'hub:streak'), [
    ['hub:acct:badge:visit-3', String(now)], ['hub:acct:badge:visit-7', String(now)],
    ['hub:streak', JSON.stringify({ last: '2026-12-22', run: 1 })],
  ]);
});

test('Daily leaves the tiles intact and saves only proven badges on return', async t => {
  const loadRoom = tab(t);
  globalThis.fetch = async () => Response.json({ boards: [] });
  const day = new Date().toISOString().slice(0, 10);
  localStorage.setItem('lantern-daily', JSON.stringify({ d: day }));
  const daily = await loadRoom(entry('/today/'));
  assert.ok(daily.state().dailies.find(d => d.slug === 'lantern').done);
  assert.equal(localStorage.getItem('hub:acct:badge:dish'), null);
  localStorage.setItem('lantern-daily', JSON.stringify({ d: day, s: 0 }));
  back();
  await tick();
  assert.ok(Number(localStorage.getItem('hub:acct:badge:dish')) > 0);
});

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
