import { FACTS } from './facts.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, SourceTextModule } from 'node:vm';
import { encode } from '../fox/compact.js';
import { SMALL, playersOf } from '../small/catalog.js';
import { iconUrl } from './icons.js';
import { slugOf } from '../experiments/catalog.js';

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
  after(el) { this.nextElementSibling = el; el.previousElementSibling = this; }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this);
    if (this.previousElementSibling) delete this.previousElementSibling.nextElementSibling;
  }
  focus() {}
  get firstChild() { return this.children[0]; }
  get lastChild() { return this.children.at(-1); }
  append(...children) { for (const c of children) if (c instanceof Element) c.parent = this; this.children.push(...children); }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  replaceWith(next) { this.isConnected = false; next.parent = this.parent; this.parent.children[this.parent.children.indexOf(this)] = next; }
  querySelectorAll(s) {
    const cls = s.split('.').at(-1);
    const matches = c => s.includes('.') ? c.className?.split(' ').includes(cls) : c.tag === s;
    return this.children.filter(c => c instanceof Element).flatMap(c =>
      [...(matches(c) ? [c] : []), ...c.querySelectorAll(s)]);
  }
  querySelector(s) { return this.querySelectorAll(s)[0]; }
  contains() { return false; }
  getBoundingClientRect() { return { top: 0 }; }
}

async function page(search = '', saves = {}, state = null, pointer = 'fine') {
  const elements = new Map(), timers = new Map(), requests = [], window = {};
  const document = Object.assign(new EventTarget(), { createElement: tag => Object.assign(new Element(), { tag }), documentElement: {}, head: new Element(), body: new Element() });
  document.getElementById = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
  document.querySelectorAll = () => [];
  const connection = new EventTarget(), media = Object.assign(new EventTarget(), { matches: true });
  const location = new URL('https://example.test/' + search);
  const history = { state, replaceState(next, _unused, href) { this.state = next; if (href) location.href = href; } };
  const root = new URL('../', import.meta.url);
  const context = createContext({
    window, document, Event, AbortController, URL, URLSearchParams, TextEncoder, TextDecoder, atob, btoa, navigator: { connection, languages: ['en'] },
    localStorage: { getItem: k => saves[k] ?? null, setItem: (k, v) => { saves[k] = String(v); } },
    location, history,
    innerHeight: 800, scrollY: 0, getComputedStyle: () => ({ marginTop: '0' }), addEventListener() {}, removeEventListener() {}, cancelAnimationFrame() {},
    performance: { now: () => 0, getEntriesByType: () => [] }, matchMedia: q => q.includes('700px') || (pointer === 'fine' && q.includes('pointer: fine')) ? media : new EventTarget(),
    IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    setTimeout: fn => { const id = Symbol(); timers.set(id, fn); return id; }, setInterval: () => 0,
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
  // The page schedules its Continue row, settings and what-is-new extras 350 ms after load (loadExtras). These tests
  // count and run the trailer's own timers, so the load-time timer is dropped here.
  timers.clear();
  return {
    get: document.getElementById, state: window.hubState, requests, connection, timers, location, history,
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

test('the trailer pauses automatic turns while a finger is on the card', async () => {
  const p = await page();
  const stage = p.get('main').querySelector('.slidebox');
  loop(p);
  assert.equal(p.timers.size, 1);
  p.fire(stage, 'pointerdown', { pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: 180, clientY: 30 });
  assert.equal(p.timers.size, 0, 'a pending turn is cancelled when the drag starts');
  p.fire(stage, 'pointercancel');
  assert.equal(p.timers.size, 1, 'automatic turns resume after a cancelled drag');
});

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
  assert.equal(card.querySelector('.line').textContent, 'Tell a tale with a paper moon and use the applause to grow a theatre.');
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

// The main games' order on 9037e76f, before the Story filter. Since 2026-12-15 the story games follow them in All and Solo.
const MAIN_ORDER = 'lantern,ant-promotion,kitchen,haul,cinderhill,exile,crumbwar,defence,fox', STORY_ORDER = 'murmur,stairwell,watch,pass,glance,rope';
const existingFilters = {
  all: [`${MAIN_ORDER},${STORY_ORDER},advisors,pair,thankful`, 'All 18 games', '18 oyunun hepsi'],
  solo: [`lantern,ant-promotion,kitchen,haul,cinderhill,exile,defence,fox,${STORY_ORDER},advisors,thankful`, '16 of 18 games', '18 oyundan 16 tanesi'],
  friend: ['lantern,haul,cinderhill,exile,crumbwar,pair', '6 of 18 games', '18 oyundan 6 tanesi'],
  online: ['lantern,haul,crumbwar', '3 of 18 games', '18 oyundan 3 tanesi'],
};
const renderedSlugs = (p, selector) => p.get('main').querySelectorAll(selector).map(e => e.dataset.slug).join(',');
const storyGames = [
  ['exile', 'Exile'],
  ['murmur', 'The Two Voices'],
  ['stairwell', 'The Stairwell'],
  ['watch', 'The Night Watch'],
  ['pass', 'The Pass'],
  ['glance', 'Glance'],
  ['rope', 'The Rope'],
];

test('the original filters keep their exact game order and count text in both looks', async () => {
  for (const [who, [slugs, en, tr]] of Object.entries(existingFilters)) {
    for (const [lang, count] of [['en', en], ['tr', tr]]) {
      const p = await page(`?who=${who}&lang=${lang}`);
      assert.equal(renderedSlugs(p, '.dot'), slugs, `${who}: Trailer`);
      assert.equal(p.get('count').textContent, count, `${who}: ${lang} count`);
      p.fire(p.get('view'), 'click');
      assert.equal(renderedSlugs(p, '.game'), slugs, `${who}: List`);
      assert.equal(p.get('count').textContent, count, `${who}: ${lang} List count`);
    }
  }
});

test('the Exile card mentions the optional keyboard on a desktop and keeps touch devices clear', async () => {
  for (const [lang, tag] of [['en', 'Keyboard'], ['tr', 'Klavye']]) {
    for (const pointer of ['fine', 'coarse']) {
      const p = await page('?who=story&lang=' + lang, {}, null, pointer);
      const labels = p.get('main').querySelector('.slide').querySelector('.ways').querySelectorAll('span');
      assert.ok(labels.length >= 2);
      assert.equal(labels.some(node => node.textContent.includes(tag)), pointer === 'fine', lang + ' / ' + pointer);
    }
  }
});

test('the Story address shows all seven story games in both looks', async () => {
  for (const [lang, label, count, tag] of [['en', 'Story', '7 of 18 games', '3D or map'], ['tr', 'Hikâye', '18 oyundan 7 tanesi', '3B veya harita']]) {
    const p = await page(lang === 'en' ? '?who=story' : '?who=story&lang=tr');
    const buttons = p.get('who').children;
    assert.deepEqual(buttons.map(b => b.dataset.who), ['all', 'solo', 'friend', 'online', 'story']);
    assert.equal(buttons.at(-1).firstChild.textContent, label);
    assert.equal(buttons.at(-1).getAttribute('aria-pressed'), 'true');
    assert.equal(p.get('count').textContent, count);
    assert.deepEqual(p.get('main').querySelector('.slide').querySelectorAll('.fact').map(f => f.textContent), [label, tag], 'what a story game adds is said by tags, as for any main game');
    assert.equal(p.get('also').hidden, true);
    assert.equal(renderedSlugs(p, '.dot'), storyGames.map(([slug]) => slug).join(','));
    const first = p.get('main').querySelector('.slide');
    assert.equal(first.dataset.slug, 'exile');
    assert.equal(first.querySelector('.initial'), undefined);
    assert.equal(first.querySelector('.shot').dataset.loop, '/all/previews/exile-loop.webp');
    assert.equal(p.get('main').querySelector('.dot').querySelector('.thumb').style.backgroundImage, `url(${iconUrl('exile')})`);
    p.fire(p.get('view'), 'click');
    const cards = p.get('main').querySelectorAll('.game');
    assert.deepEqual(cards.map(card => [card.dataset.slug, card.querySelector('.name').textContent]), storyGames);
    assert.equal(new Set(storyGames.map(([slug]) => FACTS[slug].facts[0])).size, storyGames.length, 'each story game has a tag of its own');
    for (const card of cards) {
      assert.equal(card.href, `/${card.dataset.slug}/${lang === 'tr' ? '?lang=tr' : ''}`);
      assert.ok(card.querySelector('.line').textContent);
      const { slug } = card.dataset;
      assert.equal(card.querySelector('.initial'), undefined);
      assert.equal(card.querySelector('.shot').dataset.loop, `/all/previews/${slug}-loop.webp`);
      assert.equal(card.querySelector('.shot').querySelector('img').src, `/all/previews/${slug}.webp`);
      for (const part of ['', '-m', '-s', '-loop']) assert.ok(existsSync(new URL(`./previews/${slug}${part}.webp`, import.meta.url)), `${slug}${part}.webp`);
      const entry = JSON.parse(read('./previews/sizes.json')).find(s => s.slug === slug);
      for (const [kind, part] of [['still', ''], ['loop', '-loop']]) assert.equal(statSync(new URL(`./previews/${slug}${part}.webp`, import.meta.url)).size, entry[kind], `${slug} ${kind} in sizes.json`);
    }
    p.fire(buttons[0], 'click');
    assert.equal(renderedSlugs(p, '.game'), existingFilters.all[0]);
  }
});

test('no heading stands over the games, and the story games have no layout of their own', async () => {
  const html = read('./index.html');
  assert.doesNotMatch(html, /Main games|id="(h-main|storyNote|stories|storyList)"/);
  const p = await page('?stories=shelf');
  assert.equal(renderedSlugs(p, '.dot'), existingFilters.all[0], 'an old address shows the one list');
});

test('With a friend links every eligible Pocket game in catalog order', async () => {
  const pairs = SMALL.filter(game => playersOf(game).some(way => way === 'same-phone' || way === 'friend-link'));
  assert.ok(pairs.length > 0);
  for (const who of ['friend', 'all', 'story', 'online']) {
    const p = await page(`?who=${who}`), links = p.get('also').querySelectorAll('a');
    assert.equal(p.get('also').hidden, who !== 'friend', who);
    assert.deepEqual(links.map(a => [a.dataset.slug, a.href]), who === 'friend' ? pairs.map(game => [game.slug, game.href]) : [], who);
  }
  const tr = await page('?who=friend&lang=tr');
  assert.deepEqual(tr.get('also').querySelectorAll('a').map(a => [a.textContent, a.href]), pairs.map(game => [game.name.tr ?? game.name.en, game.href + '?lang=tr']));
});

test('pressing Story keeps the filter and featured game in the hub history entry', async () => {
  const p = await page('?src=friend');
  const story = p.get('who').children.find(b => b.dataset.who === 'story');
  assert.ok(story, 'the Story button is offered');
  p.fire(story, 'click');
  assert.equal(p.location.search, '?src=friend&who=story');
  assert.equal(p.get('who').children.at(-1).getAttribute('aria-pressed'), 'true');
  p.fire(p.get('main').querySelectorAll('.dot').find(b => b.dataset.slug === 'rope'), 'click');
  assert.equal(p.get('main').querySelector('.slide').href, '/rope/');
  const returned = await page(p.location.search, {}, p.history.state);
  assert.equal(returned.state().who, 'story');
  assert.equal(returned.get('main').querySelector('.slide').href, '/rope/');
});

test('a pressed story game comes back in the Continue row', async () => {
  const p = await page('?lang=en', { 'hub:opened': JSON.stringify({ stairwell: Date.now() - 1000 }) });
  assert.equal(p.get('contList').firstChild.href, '/stairwell/');
  const pic = p.get('contList').firstChild.querySelector('.cont-pic');
  const thumb = p.get('main').querySelectorAll('.dot').find(el => el.dataset.slug === 'stairwell').querySelector('.thumb');
  assert.match(pic.style.backgroundImage, /^url\(data:image\/svg\+xml;base64,/);
  assert.equal(pic.style.backgroundImage, thumb.style.backgroundImage);
});

test('Continue shows the visit line in both languages from day two', async () => {
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  const last = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  for (const [lang, line] of [['en', '3 days in a row'], ['tr', '3 gün üst üste']]) {
    const first = await page(`?lang=${lang}`);
    assert.equal(first.get('contDay').hidden, true);
    const saves = { 'hub:streak': JSON.stringify({ last, run: 2 }) };
    const next = await page(`?lang=${lang}`, saves);
    assert.equal(next.get('contDay').hidden, false);
    assert.equal(next.get('contDay').textContent, line);
    assert.equal(JSON.parse(saves['hub:streak']).run, 3);
  }
});

test('the root fallback links every main game and omits the retired experiments page', () => {
  const html = read('./index.html');
  const plain = html.match(/<ul class="plain">.*?<\/ul>/s)[0];
  assert.equal([...plain.matchAll(/href="(\/[^"]+\/)"/g)].map(([, href]) => slugOf(href)).join(','), existingFilters.all[0]);
  assert.doesNotMatch(html, /href="\/experiments\/"/);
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
