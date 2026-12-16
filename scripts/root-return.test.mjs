// The root page remembers this browser, with no account (bead lab-72tc): the Continue row's reading of the saves
// (experiments/all/played.js), the visit rule behind "New since your last visit" (hub:seen), the press that keeps
// hub:opened. The visit streak (hub:streak) since 2026-12-09.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { earnedGames, playedGames, stickerGames, openedNext, openedAt, seenNext, streakNext, localDay, newsSince, SEEN_GAP, SAVES } from '../experiments/all/played.js';
import { MAIN } from '../experiments/experiments/catalog.js';
import { SMALL } from '../experiments/small/catalog.js';
import { oldSave } from '../experiments/fox/fixtures.mjs';
import { compact } from '../experiments/fox/traces.js';
import { key as foxKey } from '../experiments/fox/storage.js';
import { NEWS } from '../experiments/today/news.js';
import * as home from '../experiments/kit/home.js';
import { mark, pocketProgress, status } from '../experiments/small/marks.js';

const slugOf = href => href.replace(/^\/|\/$/g, '');
const GAMES = [...MAIN.map(([href]) => ({ slug: slugOf(href) })), ...SMALL.map(g => ({ slug: g.slug }))];
const SLUGS = GAMES.map(g => g.slug);
// A store over a plain object of strings, read the way kit/save.js reads: text as stored, JSON parsed or null.
const storeOf = (data = {}) => ({
  text: k => (Object.hasOwn(data, k) ? data[k] : null),
  json: k => { try { return Object.hasOwn(data, k) ? JSON.parse(data[k]) : null; } catch { return null; } },
});
const J = JSON.stringify;
const NOW = Date.parse('2026-12-09T12:00:00Z');
const slugs = list => list.map(g => g.slug);

test('a fresh browser has played nothing', () => {
  assert.deepEqual(playedGames(storeOf(), GAMES), []);
});

function mockGlobal(t, key, value) {
  const before = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, key, before);
    else delete globalThis[key];
  });
}

function resultStore(t) {
  const data = new Map();
  mockGlobal(t, 'localStorage', { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) });
  return data;
}

test('stickers require evidence beyond an opening, a start or a skipped guide', t => {
  const data = resultStore(t);
  data.set('hub:opened', J({ ring: '2026-12-09' }));
  data.set('hub:results', J({ crumbwar: { runs: 0, last: 'started', at: NOW }, vine: { runs: 1, at: NOW } }));
  data.set('cinderhill:war:guided', '1');
  const store = () => storeOf(Object.fromEntries(data));
  assert.equal(mark('ring').cls, 'opened');
  assert.deepEqual(slugs(earnedGames(store(), GAMES)), ['vine']);
  data.set('cinderhill:war:taught', '1');
  data.set('night-bells:save', J({ stars: [1] }));
  data.set('wild-pour:daily', J({ v: 1, day: '2026-12-09', off: 0, spilled: 0 }));
  const progress = pocketProgress();
  const pocket = stickerGames(store(), SMALL, progress).map(g => g.slug).sort();
  const party = new Set(stickerGames(store(), GAMES, progress).map(g => g.slug));
  assert.deepEqual(pocket, ['night-bells', 'vine', 'wild-pour']);
  assert.ok(pocket.every(slug => party.has(slug)) && party.has('cinderhill'));
});

test('Exile gives local evidence only when Unity confirms play started', async t => {
  const data = resultStore(t);
  const elements = new Map();
  const element = () => ({
    style: {}, dataset: {}, append() {}, addEventListener() {}, remove() {}, querySelector() { return null; },
    contains() { return false; }, setAttribute() {}, focus() {},
  });
  const page = readFileSync(new URL('../experiments/exile/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /<script\b(?![^>]*\bsrc=)/i);
  const module = /<script type="module" src="(\.\/[^"]+\.js)"/.exec(page)[1];
  mockGlobal(t, 'location', new URL('https://pocketpicnic.party/exile/'));
  t.mock.method(Date, 'now', () => NOW);
  const window = {};
  const mock = { window, PORTAL: 'test', addEventListener() {}, createUnityInstance: async () => ({}),
    document: {
      body: element(), createElement: element,
      getElementById(id) { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); },
    },
  };
  for (const [key, value] of Object.entries(mock)) mockGlobal(t, key, value);
  await import(new URL(module, new URL('../experiments/exile/', import.meta.url)));
  assert.equal(data.has('hub:results'), false, 'loading alone earns nothing');
  window.exileEvent('start', '{}');
  const result = JSON.parse(data.get('hub:results')).exile;
  assert.deepEqual(result, { runs: 0, wins: 0, last: 'started', at: NOW, wonAt: 0 });
  assert.deepEqual(playedGames(storeOf(Object.fromEntries(data)), GAMES), [{ slug: 'exile', at: result.at }]);
  assert.notEqual(mark('exile').cls, 'finished');
  assert.notEqual(status('exile'), 'won');
  assert.deepEqual(stickerGames(storeOf(Object.fromEntries(data)), GAMES, []), [], 'a start earns no sticker');
  window.exileEvent('end', '{"outcome":"died"}');
  assert.equal(JSON.parse(data.get('hub:results')).exile.runs, 1);
  assert.deepEqual(stickerGames(storeOf(Object.fromEntries(data)), GAMES, []).map(g => g.slug), ['exile'], 'a finished run does');
});

test('only a consumed departure can give a server game play evidence after 60 seconds', t => {
  const data = resultStore(t), tab = new Map();
  const from = new URL('https://pocketpicnic.party/');
  mockGlobal(t, 'sessionStorage', { getItem: key => tab.get(key) ?? null, setItem: (key, value) => tab.set(key, value), removeItem: key => tab.delete(key) });
  data.set('hub:opened', J({ haul: NOW, crumbwar: NOW, exile: NOW }));
  const won = { runs: 4, wins: 2, last: 'won', at: NOW - 5000, wonAt: NOW - 5000 };
  data.set('hub:results', J({ haul: won }));
  const back = { back: true, fromOld: false, path: '/' };
  const depart = (slug, options = {}) => home.homeDeparted(home.homeDeparture({
    target: { closest: () => ({ href: `/${slug}/`, hasAttribute: () => false }) },
    ...options,
  }, from, NOW), NOW);
  assert.equal(home.homeReturned(back, NOW + 60_000), false, 'historical clicks are not a departure');
  depart('crumbwar', { ctrlKey: true });
  assert.equal(home.homeReturned(back, NOW + 60_000), false, 'a new-tab click does not leave the room');
  depart('haul');
  assert.equal(home.homeReturned(back, NOW + 59_999), false);
  assert.equal(home.homeReturned(back, NOW + 70_000), false, 'a short visit consumed the departure');
  depart('haul');
  assert.equal(home.homeReturned({ ...back, path: '/party/' }, NOW + 60_000), false);
  depart('exile');
  assert.equal(home.homeReturned(back, NOW + 60_000), false, 'Exile reports its own start');
  assert.deepEqual(JSON.parse(data.get('hub:results')), { haul: won });
  data.set('haul:finished-casual', '1');
  depart('haul');
  assert.equal(home.homeReturned(back, NOW + 60_000), true);
  assert.equal(home.homeReturned(back, NOW + 70_000), false);
  assert.deepEqual(JSON.parse(data.get('hub:results')), { haul: { ...won, last: 'started', at: NOW } });
  const rooms = readFileSync(new URL('../experiments/all/rooms.js', import.meta.url), 'utf8');
  assert.doesNotMatch(rooms, /hub:opened/);
  assert.match(rooms, /pagehide[^\n]+homeDeparted/);
});

test("Lantern's menu and result links follow Picnic's address even with a run entry in history", t => {
  const page = readFileSync(new URL('../experiments/lantern/index.html', import.meta.url), 'utf8');
  const options = [...page.matchAll(/hubLink\('#(?:menuTools|resultActions)', (\{[^}]+\})\)/g)];
  assert.equal(options.length, 2);
  const from = new URL('https://pocketpicnic.party/');
  let wentBack = 0;
  mockGlobal(t, 'location', new URL('https://pocketpicnic.party/lantern/'));
  mockGlobal(t, 'history', { length: 3, back: () => { wentBack++; } });
  mockGlobal(t, 'document', { referrer: from.href, createElement: () => ({
    style: {}, dataset: {}, addEventListener(_event, handler) { this.click = handler; },
  }) });
  for (const [, config] of options) {
    const settings = new Function('lang', 'return ' + config)(() => 'tr');
    const link = home.hubLink({ querySelector: () => null, append() {} }, settings);
    assert.equal(link.href, '/?lang=tr');
    let prevented = false;
    link.click?.({ preventDefault: () => { prevented = true; } });
    assert.equal(prevented, false);
  }
  assert.equal(wentBack, 0);
});

test('a key that exists is not play: defaults and preferences read as not played', () => {
  const store = storeOf({
    'lantern-start': 'boost', 'lantern-view': 'top',                       // written on Lantern's load
    'lantern-bank': '', 'lantern-daily': J({ d: 'today' }), 'lantern-best-endless': '0',
    'ant-promotion:v1': J({ sound: false }),                                 // a sound press before any game
    'kitchen-save': J({ v: 1, coins: 0, tier: 0, day: 1, served: 0, best: 0, tutorial: false, sound: false }),
    'cinderhill:war:campaign': J({ v: 1, done: {}, forks: {} }), 'cinderhill:war:view': 'top',
    'defence:prefs': J({ v: 1, sound: false, runs: 0 }),
    'fox:welcome': '1', 'intern:run:v3': J({ state: { stage: 6, done: true }, at: NOW }),
    'hub:results': J({ ring: { runs: 0 }, alibi: 'nope', pour: { at: 'yesterday' } }),
  });
  assert.deepEqual(playedGames(store, GAMES), []);
});

test('each main game is read from its own save', () => {
  const cases = {
    lantern: [{ 'lantern-tutorial': '1' }, { 'lantern-bank': '0' }, { 'lantern-night': '3' }, { 'lantern-daily': J({ d: '2026-12-08', s: 40 }) }, { 'lantern-best-endless': '4321' }],
    'ant-promotion': [{ 'ant-promotion:v1': J({ stack: ['ant'], xp: 0, sound: true }) }],
    kitchen: [{ 'kitchen-save': J({ served: 3 }) }, { 'kitchen-save': J({ day: 2 }) }, { 'kitchen-save': J({ tutorial: true }) }],
    cinderhill: [{ 'cinderhill:war:campaign': J({ v: 1, done: { crossing: { won: true } }, forks: {} }) }, { 'cinderhill:war:taught': '1' }, { 'cinderhill:war:guided': '1' }],
    defence: [{ 'defence:prefs': J({ runs: 2 }) }, { 'defence:campaign:v1': J({ v: 1 }) }],
    fox: [{ [foxKey]: J({ run: { v: 1, company: { completed: 0 } }, at: NOW - 5000 }) }],
  };
  for (const [slug, seeds] of Object.entries(cases)) for (const seed of seeds) assert.deepEqual(slugs(playedGames(storeOf(seed), GAMES)), [slug], `${slug} from ${Object.keys(seed)}`);
  // Every reader is for a main game the root page shows.
  for (const slug of Object.keys(SAVES)) assert.ok(MAIN.some(([href]) => slugOf(href) === slug), slug);
});

test('Continue reads the Fox checkpoint time in old and compressed books, ignoring damaged saves', () => {
  const book = oldSave(), packed = compact(book);
  for (const value of [book, packed]) {
    const store = storeOf({ [foxKey]: J(value), 'hub:opened': J({ fox: book.at - 2000, haul: book.at - 1000 }) });
    assert.deepEqual(playedGames(store, GAMES, 1, book.at + 1), [{ slug: 'fox', at: book.at }]);
  }
  for (const value of [{ ...packed, sum: packed.sum + 1 }, { at: NOW }, { run: { v: 1, company: {} }, at: NOW }])
    assert.deepEqual(playedGames(storeOf({ [foxKey]: J(value) }), GAMES), []);
});

test('order: the latest time first, then save evidence without a time in catalog order, four at most', () => {
  const store = storeOf({
    'hub:results': J({ ring: { runs: 2, at: NOW - 3600e3 }, 'night-bells': { runs: 1, at: NOW - 60e3 } }),
    [foxKey]: J({ run: { v: 1, company: { completed: 2 } }, at: NOW - 7200e3 }),
    'hub:opened': J({ haul: NOW - 120e3, 'night-saltplate': '2026-12-01', crumbwar: 'garbage' }),
    'kitchen-save': J({ served: 1 }), 'lantern-bank': '40', 'cinderhill:war:taught': '1',
  });
  const all = playedGames(store, GAMES, 99, NOW);
  assert.deepEqual(slugs(all), ['night-bells', 'haul', 'ring', 'fox', 'night-saltplate', 'lantern', 'kitchen', 'cinderhill']);
  assert.deepEqual(slugs(playedGames(store, GAMES, 4, NOW)), ['night-bells', 'haul', 'ring', 'fox']);
  assert.equal(all.find(g => g.slug === 'night-saltplate').at, Date.parse('2026-12-01T00:00:00Z'), 'the small home\'s day form reads as that day\'s start');
});

test('corrupt JSON and a throwing store read as a fresh browser and never throw', () => {
  const corrupt = storeOf({ 'hub:results': '{oops', 'hub:opened': '[1,2', 'kitchen-save': 'nope', 'ant-promotion:v1': '"string"', [foxKey]: '{', 'cinderhill:war:campaign': 'null' });
  assert.deepEqual(playedGames(corrupt, GAMES), []);
  const throwing = { text() { throw new Error('SecurityError'); }, json() { throw new Error('SecurityError'); } };
  assert.deepEqual(playedGames(throwing, GAMES), []);
  assert.deepEqual(seenNext(undefined, NOW), { record: { at: NOW }, write: true });
});

test('order: a save without a time comes before stale times, and a time ahead of the clock counts as now', () => {
  // Lantern played today from /today/ and Kitchen from a bookmark; four small games opened from /small/ two months ago.
  const stale = Object.fromEntries(['ring', 'night-bells', 'wild-pour', 'night-saltplate'].map(s => [s, '2026-10-01']));
  const store = storeOf({ 'hub:opened': J(stale), 'lantern-daily': J({ d: '2026-12-09', s: 5 }), 'kitchen-save': J({ served: 3 }) });
  assert.deepEqual(slugs(playedGames(store, GAMES, 4, NOW)).slice(0, 2), ['lantern', 'kitchen']);
  assert.equal(playedGames(store, GAMES, 4, NOW)[0].at, Date.parse('2026-12-09T00:00:00Z'), "Lantern's last daily gives it a day");
  const ahead = storeOf({ 'hub:results': J({ 'wild-pour': { runs: 1, at: 9e15 } }), 'hub:opened': J({ haul: NOW - 1000 }) });
  assert.equal(playedGames(ahead, GAMES, 4, NOW)[0].at, NOW, 'no later than now');
  assert.deepEqual(slugs(playedGames(ahead, GAMES, 4, NOW + 2000)), ['wild-pour', 'haul']);
  const later = storeOf({ 'hub:results': J({ 'wild-pour': { runs: 1, at: 9e15 } }), 'hub:opened': J({ haul: NOW + 5000 }) });
  assert.deepEqual(slugs(playedGames(later, GAMES, 4, NOW + 6000)), ['wild-pour', 'haul'], 'a tie at now falls back to catalog order, and the next real press moves ahead');
});
test('hub:opened: a press keeps its time, every other entry untouched', () => {
  const old = { 'night-saltplate': '2026-11-20', 'wild-pour': '2026-11-24', gone: 'kept' };
  const main = openedNext(old, 'haul', { now: NOW, slugs: SLUGS });
  assert.deepEqual(main, { ...old, haul: NOW });
  assert.deepEqual(old, { 'night-saltplate': '2026-11-20', 'wild-pour': '2026-11-24', gone: 'kept' }, 'the old object is not changed');
  assert.equal(openedNext(main, 'wild-pour', { now: NOW, slugs: SLUGS })['wild-pour'], NOW, 'a small game too: the small home reads only that an entry exists');
  assert.equal(openedNext(old, 'not-a-game', { now: NOW, slugs: SLUGS }), null, 'capped at the catalog\'s slugs');
  assert.deepEqual(openedNext('corrupt', 'exile', { now: NOW, slugs: SLUGS }), { exile: NOW });
  assert.equal(openedAt('2026-13-45'), null); assert.equal(openedAt(-1), null); assert.equal(openedAt('12'), null);
});

test('hub:seen: a new visit after six hours moves at to prev; within six hours nothing is written', () => {
  const H = 3600e3;
  assert.deepEqual(seenNext(null, NOW), { record: { at: NOW }, write: true }, 'no record: a first visit, no prev');
  assert.deepEqual(seenNext({ at: NOW - 7 * H }, NOW), { record: { at: NOW, prev: NOW - 7 * H }, write: true });
  assert.deepEqual(seenNext({ at: NOW - 7 * H, prev: NOW - 30 * H }, NOW), { record: { at: NOW, prev: NOW - 7 * H }, write: true });
  assert.deepEqual(seenNext({ at: NOW - 2 * H, prev: NOW - 30 * H }, NOW), { record: { at: NOW - 2 * H, prev: NOW - 30 * H }, write: false }, 'a reload within the visit keeps prev');
  assert.deepEqual(seenNext({ at: NOW - SEEN_GAP, prev: NOW - 30 * H }, NOW).write, false, 'exactly six hours is the same visit');
  assert.deepEqual(seenNext({ at: NOW + 5 * H }, NOW), { record: { at: NOW }, write: true }, 'a record ahead of the clock starts over');
  for (const bad of ['x', 5, [1], { at: 'yesterday' }, { at: NaN }]) assert.deepEqual(seenNext(bad, NOW), { record: { at: NOW }, write: true }, J(bad));
  // Only at and prev: no visit count, no days, no streak.
  const kept = seenNext({ at: NOW - 7 * H, prev: 1, n: 9, streak: 4, days: ['2026-12-08'] }, NOW).record;
  assert.deepEqual(Object.keys(kept).sort(), ['at', 'prev']);
});

test('what is new since the last visit: the newest entry, and how many more', () => {
  assert.equal(newsSince(NEWS, undefined), null, 'a first visit says nothing');
  assert.equal(newsSince(NEWS, Date.parse(NEWS[0].at)), null, 'nothing newer, no line');
  const all = newsSince(NEWS, Date.parse('2026-11-01T00:00:00Z'));
  assert.equal(all.entry.id, NEWS[0].id); assert.equal(all.more, NEWS.length - 1);
  const two = newsSince(NEWS.filter(n => n.at < '2026-12-01T05'), Date.parse('2026-12-01T03:00:00Z'));
  assert.deepEqual([two.entry.id, two.more], ['lantern-daily-start', 1]);
  assert.equal(newsSince([{ at: 'nope' }, null], 0), null);
});

test('the visit streak: the next day adds one, the same day changes nothing, anything else starts again', () => {
  assert.deepEqual(streakNext(null, '2026-12-09'), { record: { last: '2026-12-09', run: 1 }, write: true });
  assert.deepEqual(streakNext({ last: '2026-12-09', run: 1 }, '2026-12-09'), { record: { last: '2026-12-09', run: 1 }, write: false });
  assert.deepEqual(streakNext({ last: '2026-12-09', run: 3 }, '2026-12-10').record, { last: '2026-12-10', run: 4 });
  assert.deepEqual(streakNext({ last: '2026-12-31', run: 2 }, '2027-01-01').record, { last: '2027-01-01', run: 3 }, 'across a year');
  assert.deepEqual(streakNext({ last: '2026-02-28', run: 2 }, '2026-03-01').record.run, 3, 'across a short month');
  assert.equal(streakNext({ last: '2026-12-07', run: 9 }, '2026-12-10').record.run, 1, 'a missed day');
  assert.equal(streakNext({ last: '2026-12-11', run: 9 }, '2026-12-10').record.run, 1, 'a clock moved back');
  for (const bad of ['x', [], { last: 'nope', run: 4 }, { last: '2026-12-09', run: -2 }, { last: '2026-12-09', run: 1.5 }, { last: '2026-12-09' }]) assert.equal(streakNext(bad, '2026-12-10').record.run, 1);
  // Only the last day and the count: no list of days.
  assert.deepEqual(Object.keys(streakNext({ last: '2026-12-09', run: 3, days: ['a'], best: 9 }, '2026-12-10').record), ['last', 'run']);
  assert.match(localDay(NOW), /^\d{4}-\d{2}-\d{2}$/);
});

test('no notification or visit count in the new code', () => {
  for (const file of ['../experiments/all/played.js', '../experiments/all/hub.js']) {
    const code = readFileSync(new URL(file, import.meta.url), 'utf8').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
    assert.doesNotMatch(code, /Notification|visits?Count/i, file);
  }
  // Every key the root page writes starts with hub: (or is its old setting or language key).
  const hub = readFileSync(new URL('../experiments/all/hub.js', import.meta.url), 'utf8');
  for (const [, key] of hub.matchAll(/writeJson\((\w+)/g)) assert.ok(['SEEN', 'OPENED', 'STREAK'].includes(key), key);
  const played = readFileSync(new URL('../experiments/all/played.js', import.meta.url), 'utf8');
  for (const [, key] of played.matchAll(/(?:RESULTS|OPENED|SEEN|STREAK) = '([^']+)'/g)) assert.match(key, /^hub:/);
});

test('a damaged run count leaves the valid Continue timestamp intact', () => {
  const store = storeOf({
    'hub:opened': J({ lantern: NOW }),
    'hub:results': J({ lantern: { runs: { toString: null, valueOf: null } } }),
  });
  assert.deepEqual(playedGames(store, GAMES, 4, NOW), [{ slug: 'lantern', at: NOW }]);
});

test('a minute in Haul’s lobby from Party news leaves no Played result', t => {
  const data = resultStore(t), tab = new Map(), from = new URL('https://pocketpicnic.party/party/');
  mockGlobal(t, 'sessionStorage', { getItem: key => tab.get(key) ?? null, setItem: (key, value) => tab.set(key, value), removeItem: key => tab.delete(key) });
  const href = NEWS.find(entry => entry.id === 'haul').href;
  const click = { target: { closest: () => ({ href, hasAttribute: () => false }) } };
  home.homeDeparted(home.homeDeparture(click, from, NOW), NOW);
  const returned = home.homeReturned({ back: true, fromOld: false, path: from.pathname }, NOW + 60_000);
  assert.equal(returned, false);
  assert.equal(data.has('hub:results'), false);
  data.set('hub:results', J({ haul: { runs: 0, last: 'started', at: NOW } }));
  assert.deepEqual(playedGames(storeOf(Object.fromEntries(data)), GAMES), [], 'an old lobby timer does not keep the mark');
});

test('Halil’s finished month earns the sticker without a Dilan save', async () => {
  const { accepts, apply, begin } = await import('../games/murmur/src/campaign/halil/view.ts');
  const { encode, decode } = await import('../games/murmur/src/campaign/halil/save.ts');
  let story = begin();
  const inputs = [];
  while (story.step.kind !== 'last') {
    const input = accepts(story)[0];
    inputs.push(input);
    story = apply(story, input);
    assert.ok(inputs.length < 100);
  }
  const completed = encode(inputs, new Date(NOW));
  assert.equal(decode(completed).story?.step.kind, 'last');
  assert.deepEqual(earnedGames(storeOf({ 'murmur-halil-v1': completed }), GAMES), [{ slug: 'murmur', at: NOW }]);
  assert.deepEqual(earnedGames(storeOf({ 'murmur-halil-v1': encode(['go']) }), GAMES), []);
});

test('legacy Sling play earns a sticker and a starting count does not', t => {
  const data = resultStore(t);
  data.set('hub:opened', J({ sling: NOW }));
  data.set('sling-save', J({ v: 1, level: 0, runs: 1, best: 0, stars: Array(15).fill(0), days: {} }));
  assert.deepEqual(pocketProgress(), []);
  data.set('sling-save', J({ v: 1, level: 1, runs: 1, best: 12, stars: [2], days: {} }));
  assert.deepEqual(slugs(stickerGames(storeOf(Object.fromEntries(data)), SMALL, pocketProgress())), ['sling']);
  assert.equal(mark('sling').key, 'played', 'old lessons do not count as new gardens');
});

test('Glance opening autosave earns nothing until a decision or a finished watch', () => {
  const key = 'glance-cast-local-v3';
  const save = { runId: 'test', run: { game: 'glance@week-1', inputs: [], state: { phase: 'watch', dawns: [] } } };
  assert.deepEqual(earnedGames(storeOf({ [key]: J(save) }), GAMES), []);
  save.run.state.phase = 'dawn';
  assert.deepEqual(slugs(earnedGames(storeOf({ [key]: J(save) }), GAMES)), ['glance']);
  save.run.state.phase = 'watch';
  save.run.inputs.push({ kind: 'ask', keeper: 'dai', job: 'gate', target: 4 });
  assert.deepEqual(slugs(earnedGames(storeOf({ [key]: J(save) }), GAMES)), ['glance']);
});

test('reopening Ring leaves Pair first for the new sticker animation', () => {
  const store = storeOf({
    'hub:results': J({ ring: { runs: 1, at: NOW - 2_000 }, pair: { runs: 1, at: NOW - 1_000 } }),
    'hub:opened': J({ ring: NOW }),
  });
  assert.deepEqual(slugs(stickerGames(store, GAMES, [])), ['pair', 'ring']);
  assert.deepEqual(slugs(playedGames(store, GAMES, 4, NOW)), ['ring', 'pair'], 'Continue still follows the latest visit');
});

test('abandoning an opening run does not earn a sticker', t => {
  const data = resultStore(t), outcomes = [];
  const rec = home.home({ start() {}, end(outcome) { outcomes.push(outcome); } }, { slug: 'sling' });
  for (const outcome of ['left', 'restart', 'quit']) { rec.start(); rec.end(outcome); }
  assert.deepEqual(outcomes, ['left', 'restart', 'quit']);
  assert.deepEqual(earnedGames(storeOf(Object.fromEntries(data)), GAMES), []);
  rec.end('won');
  assert.deepEqual(slugs(earnedGames(storeOf(Object.fromEntries(data)), GAMES)), ['sling']);
});

test('opening the Lantern tutorial and Ant’s initial save leave the stickers grey', () => {
  const data = { 'lantern-tutorial': '1', 'lantern-tutor-at': '0', 'ant-promotion:v1': J({ stack: [0], xp: 0 }) };
  assert.deepEqual(earnedGames(storeOf(data), GAMES), []);
  data['lantern-tutor-at'] = '2';
  data['ant-promotion:v1'] = J({ stack: [0], xp: 1 });
  assert.deepEqual(slugs(earnedGames(storeOf(data), GAMES)), ['lantern', 'ant-promotion']);
});
