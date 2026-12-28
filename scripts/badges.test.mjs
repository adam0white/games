import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badges, storyEnd } from '../experiments/all/badges.js';
import { IDS } from '../experiments/all/badge-store.js';
import { GLYPHS, badgeArt } from '../experiments/all/badge-art.js';
import { MAIN, STORY, slugOf } from '../experiments/experiments/catalog.js';
import { SMALL } from '../experiments/small/catalog.js';
import { DAILIES, today } from '../experiments/today/dailies.js';
import { pocketProgress } from '../experiments/small/marks.js';

const day = '2026-12-22', now = Date.parse(day + 'T12:00Z');
const store = data => ({
  json: k => data[k] ?? null,
  text: k => data[k] == null ? null : String(data[k]),
});
const byId = (data, opts) => Object.fromEntries(badges(store(data), now, opts).map(b => [b.id, b]));
const earned = (data, opts) => badges(store(data), now, opts).filter(b => b.earned).map(b => b.id);
const main = MAIN.map(([href]) => slugOf(href)).filter(slug => slug !== 'crumbwar'), small = SMALL.map(g => g.slug);
const stories = STORY.map(([href]) => slugOf(href));
const played = slugs => ({ 'hub:results': Object.fromEntries(slugs.map(s => [s, { runs: 1, wins: 0 }])) });

test('empty, unreadable and malformed saves leave a usable sheet', () => {
  assert.deepEqual(earned({}), []);
  const blocked = () => { throw Error('blocked'); };
  assert.deepEqual(badges({ text: blocked, json: blocked }, now), badges(store({}), now));
  for (const v of [null, false, -1, 'bad', [], { toString: null, valueOf: null }]) {
    assert.doesNotThrow(() => badges({ text: () => v, json: () => v }, now));
    assert.deepEqual(earned({ 'hub:results': { ring: { runs: v, wins: v } }, 'hub:streak': { last: day, run: v },
      'kit:clubs': { v: 1, list: [{ c: v }] } }), []);
  }
});

test('opening a game counts toward the tour but never earns a sticker or a win', () => {
  const data = { 'hub:opened': Object.fromEntries(main.map(s => [s, now])),
    'hub:results': { haul: { runs: 0, last: 'started', at: now }, unknown: { runs: 100, wins: 100 } } };
  const copy = structuredClone(data);
  assert.deepEqual(earned(data), ['picnic']);
  assert.deepEqual(data, copy);
  delete data['hub:opened'].lantern;
  assert.equal(byId(data).picnic.n, main.length - 1);
  data['lantern-bank'] = 0;
  assert.deepEqual(earned(data), ['first', 'picnic']);
});

test('runs and wins accumulate across distinct games, with separate thresholds', () => {
  const results = { ring: { runs: 7, wins: 7 }, pitch: { runs: 3, wins: 2 } };
  const data = { 'hub:results': results };
  assert.deepEqual(earned(data), ['first', 'run', 'runs-10', 'win']);
  assert.equal(byId(data)['wins-10'].n, 9);
  results.duel = { runs: 1, wins: 1 };
  assert.deepEqual(earned(data), ['first', 'run', 'runs-10', 'win', 'wins-10', 'trio']);
  results.duel = { runs: 41, wins: 41 };
  assert.ok(byId(data)['wins-50'].earned);
});

test('Pocket and sticker milestones count unique games, including old saves and Pocket marks', t => {
  const saves = { 'night-bells:save': { stars: [1] }, 'ring:v1': { nights: 1 } };
  const values = storage(t, saves);
  const progress = pocketProgress();
  assert.deepEqual(progress.sort(), ['night-bells', 'ring']);
  const data = played(['ring', 'pitch', 'alibi', 'vine', 'sling', 'flock']);
  const state = byId(data, { progress });
  assert.equal(state['pocket-5'].earned, true);
  assert.equal(state['pocket-12'].n, 7);
  assert.equal(state['stickers-10'].n, 7);
  assert.deepEqual(Object.keys(values), Object.keys(saves));
  for (const n of [4, 5, 9, 10, 11, 12, small.length, 25, small.length + main.length]) {
    const b = byId(played([...small, ...main].slice(0, n)));
    assert.equal(b['pocket-5'].earned, n >= 5);
    assert.equal(b['pocket-12'].earned, n >= 12);
    assert.equal(b['pocket-all'].earned, n >= small.length);
    assert.equal(b['stickers-10'].earned, n >= 10);
    assert.equal(b['stickers-25'].earned, n >= 25);
    assert.equal(b['stickers-all'].earned, n === small.length + main.length);
  }
});

test('Exile gives story credit for a decision and ending credit for a charter, never a timed trial', () => {
  const data = { 'hub:results': { exile: { runs: 0, wins: 0, last: 'started', at: now } } };
  assert.equal(byId(data).story.earned, false);
  data['exile:alder:story'] = 'choice';
  assert.equal(byId(data).story.earned, true);
  assert.equal(byId(data).ending.earned, false);
  data['hub:results'].exile = { runs: 1, wins: 1, last: 'won', at: now, wonAt: now };
  assert.equal(byId(data).ending.earned, false);
  delete data['exile:alder:story'];
  const trial = byId(data);
  assert.equal(trial.first.earned, true, 'the challenge still counts as play');
  assert.equal(trial.story.earned, false, 'the challenge does not begin a story');
  assert.equal(trial.library.n, 0);
  assert.equal(trial.ending.earned, false);
  data['exile:alder:story'] = 'charter';
  assert.equal(byId(data).ending.earned, true);
  delete data['hub:results'];
  assert.deepEqual(earned(data), ['first', 'story', 'ending']);
});

test('story progress, the first ending and all stories are independent', () => {
  const run = { inputs: [], state: { phase: 'watch' } };
  const data = { 'glance-cast-local-v3': { run } };
  assert.deepEqual(earned(data), []);
  run.state.phase = 'dawn';
  assert.deepEqual(earned(data), ['first', 'story']);
  run.state.phase = 'end';
  assert.deepEqual(earned(data), ['first', 'story', 'ending']);
  const all = byId(data, { progress: stories });
  assert.equal(all.library.goal, stories.length);
  assert.ok(all.library.earned);
  assert.equal(storyEnd.rope({ over: true, season: { over: false } }), false);
  assert.equal(storyEnd.rope({ season: { over: true } }), true);
  assert.equal(storyEnd.watch({ when: 'the thaw' }), false);
  assert.equal(storyEnd.watch({ kind: 'volume' }), true);
  assert.ok(byId({}, { progress: ['watch'], endings: ['watch'] }).ending.earned);
  for (const [key, save] of [
    ['pass-save', { record: { host: { state: { phase: 'end' } } } }],
    ['murmur-week-v1', { host: { phase: 'end' } }],
    ['stairwell:notebook', { save: { state: { world: { phase: 'end' } } } }],
  ]) assert.deepEqual(earned({ [key]: save }), ['first', 'story', 'ending']);
});

const feast = {
  'lantern-daily': { d: day, s: 4 },
  'night-flock-2:daily': { date: day, stars: 1 },
  'night-vine:garden': { daily: { date: day, stars: 1 } },
  'sling-save': { days: { [day]: { seeds: 1, seconds: 4, score: 30 } } },
  'night-bells:daily': { v: 1, day, plays: 1, best: 9 },
  'wild2-face-shift:daily': { v: 1, day, best: 10 },
  'wild-pour:daily': { v: 1, day, off: 0, spilled: 0 },
};
test('a feast counts today’s unlocked dailies only, including a newly opened tile', () => {
  const b = byId(feast);
  assert.equal(b.feast.goal, 7);
  assert.ok(b.feast.earned && b.dish.earned && b.dishes.earned);
  const data = { ...feast, 'harvest-save': { stars: [1] } };
  assert.equal(byId(data).feast.earned, false);
  data['harvest-save'].daily = { [day]: 0 };
  assert.equal(byId(data).feast.earned, false, 'a field with nothing brought in fills no plate');
  data['harvest-save'].daily = { [day]: 1 };
  assert.ok(byId(data).feast.earned);
  assert.equal(badges(store(data), now + 864e5).find(b => b.id === 'feast').earned, true);
  assert.equal(byId({ ...data, 'lantern-daily': { d: '2026-12-21' } }).feast.n, 7);
});

test('streak progress and previously earned milestones keep separate seen state', () => {
  const ids = ['visit-3', 'visit-7'];
  assert.deepEqual(earned({ 'hub:streak': { run: 7, last: day } }), ids);
  assert.ok(byId({ 'hub:streak': { run: 30, last: day } })['visit-30'].earned);
  const after = byId({ 'hub:streak': { run: 1, last: day } }, { earned: new Set(ids), seen: new Set(['visit-3']) });
  assert.ok(after['visit-3'].earned && !after['visit-3'].fresh);
  assert.ok(after['visit-7'].earned && after['visit-7'].fresh);
});

test('Dilan’s finished week survives a new save and requires a nonnegative integer call count', () => {
  const ending = calls => earned({ 'murmur-week-v1': { host: { phase: 'start' } }, 'murmur-finished-v1': { calls } });
  for (const calls of [0, 1, 8]) assert.deepEqual(ending(calls).sort(), ['ending', 'story']); // a finished week is a story begun too
  for (const calls of [undefined, null, true, '0', -1, 0.1, 2 ** 53]) assert.deepEqual(ending(calls), []);
});

test('membership uses the local club reader', () => {
  const key = 'kit:clubs', data = { [key]: { v: 1, list: [] } };
  assert.deepEqual(earned(data), []);
  data[key].list.push({ c: 'ABCDEFGH', k: 'x'.repeat(24) });
  assert.deepEqual(earned(data), ['club']);
});

test('four surprises show only a question and a hint until the final game', () => {
  const groups = { colony: ['ant-promotion', 'haul', 'cinderhill'], garden: ['sling', 'vine', 'thankful'],
    flock: ['ducklings', 'flock', 'fox'], band: ['night-bells', 'night-podwire', 'night-saltplate'] };
  for (const lang of ['en', 'tr']) for (const [id, slugs] of Object.entries(groups)) {
    const hint = byId(played(slugs.slice(1)), { lang })[id], got = byId(played(slugs), { lang })[id];
    assert.equal(hint.name, '?');
    assert.ok(hint.hidden && hint.how && !hint.earned);
    assert.ok(!got.hidden && got.earned && got.name !== '?' && got.how !== hint.how);
  }
});

test('badges are bilingual, with distinct art and independent of all four catalogue orders', () => {
  const data = { ...feast, ...played(['ring', 'fox', 'rope', 'pitch', 'ducklings', 'flock', 'haul']) };
  const before = badges(store(data), now);
  const all = played([...main, ...small]), en = byId(all), tr = byId(all, { lang: 'tr' });
  assert.deepEqual(Object.keys(en), IDS);
  assert.equal(new Set(Object.values(en).map(b => GLYPHS[b.id])).size, 28);
  for (const b of Object.values(en)) {
    assert.ok(b.name && tr[b.id].name && b.how && tr[b.id].how && b.how !== tr[b.id].how);
    assert.ok(GLYPHS[b.id]);
    assert.equal(new Set([1, 2, 3].map(look => badgeArt(b.id, look))).size, 3);
  }
  for (const list of [MAIN, STORY, SMALL, DAILIES]) {
    list.reverse();
    try { assert.deepEqual(badges(store(data), now), before); }
    finally { list.reverse(); }
  }
});

function storage(t, data = {}) {
  const values = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, JSON.stringify(v)]));
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const value = { getItem: k => values[k] ?? null, setItem: (k, v) => { values[k] = v; } };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value });
  t.after(() => { if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete globalThis.localStorage; });
  return values;
}
test('the tour, ant combination and complete set need no Crumbwar evidence', () => {
  const data = {
    'ant-promotion:v1': { xp: 1 }, 'haul:finished-casual': 1, 'cinderhill:war:taught': '1',
    'lantern-bank': 0, 'kitchen-save': { served: 1 }, 'defence:prefs': { runs: 1 },
    'fox:run:v1': { at: now, run: { v: 1, company: { completed: 1 } } },
    'hub:results': { exile: { runs: 1 } },
    'advisors:prefs': { seasons: 1 }, 'pair:prefs': { games: 1 }, 'thankful:v1': { days: { '2026-12-01': [{ k: 'bread' }] } },
  };
  const progress = [...stories, ...small];
  const all = byId(data, { progress });
  assert.ok(all.colony.earned && all.picnic.earned && all['stickers-all'].earned);
  assert.equal(all['stickers-all'].goal, 38);
  delete data['cinderhill:war:taught'];
  data['hub:results'].crumbwar = { runs: 50, wins: 50 };
  const short = byId(data, { progress: [...progress, 'crumbwar'] });
  assert.ok(!short.colony.earned && !short.picnic.earned && !short['stickers-all'].earned);
  assert.ok(!short.win.earned && !short['runs-10'].earned);
});

test('counters that include restarts say played in both languages', () => {
  const data = { 'hub:results': { ducklings: { runs: 10, last: 'left' } } };
  for (const lang of ['en', 'tr']) {
    const b = byId(data, { lang });
    for (const id of ['run', 'runs-10']) {
      assert.ok(b[id].earned);
      for (const word of [b[id].name, b[id].how]) assert.match(word, lang === 'tr' ? /oyna/i : /play/i);
    }
    assert.equal(b.win.earned, false);
  }
});

test('bad Harvest history gives no credit for a daily, sticker or third course', () => {
  for (const value of [null, '2', false, {}, []]) {
    const data = { 'harvest-save': { daily: { [day]: value } } };
    assert.deepEqual(earned(data), []);
    data['lantern-daily'] = feast['lantern-daily'];
    data['sling-save'] = feast['sling-save'];
    assert.equal(byId(data).dishes.n, 2);
    data['harvest-save'].daily[day] = 1;
    assert.ok(byId(data).dishes.earned);
  }
});

test('all nine dailies require a result for both today and history, including Lantern in the tour', () => {
  const cases = [
    ['lantern-daily', s => ({ d: day, s }), 0, -1],
    ['grapevine-save', n => ({ daily: { [day]: n } }), 1, 4],
    ['harvest-save', n => ({ daily: { [day]: n } }), 1, -1],
    ['night-flock-2:daily', stars => ({ date: day, stars }), 0, 8],
    ['night-vine:garden', stars => ({ daily: { date: day, stars } }), 1, 0],
    ['sling-save', score => ({ days: { [day]: { seeds: 1, seconds: 0, score } } }), 0, -1],
    ['night-bells:daily', best => ({ v: 1, day, plays: 1, best }), 0, -1],
    ['wild2-face-shift:daily', best => ({ v: 1, day, best }), 1, -1],
    ['wild-pour:daily', off => ({ v: 1, day, off, spilled: 0 }), 0, -1],
  ];
  assert.equal(cases.length, DAILIES.length);
  for (const [key, make, valid, bad] of cases) {
    for (const v of [undefined, null, '1', true, {}, [], 1.5, bad, valid]) {
      const data = { [key]: make(v) };
      for (const at of [now, now + 864e5]) {
        const items = badges(store(data), at);
        assert.deepEqual(items.filter(b => b.earned).map(b => b.id), v === valid ? ['first', 'dish'] : [], key);
        assert.equal(items.find(b => b.id === 'feast').n, v === valid ? 1 : 0, key);
        if (v !== valid) assert.equal(items.find(b => b.id === 'picnic').n, 0);
      }
    }
  }
});

test('a daily played without scoring counts as played and fills no plate', () => {
  for (const data of [
    { 'harvest-save': { daily: { [day]: 0 } } },
    { 'wild2-face-shift:daily': { v: 1, day, best: 0 } },
    { 'night-bells:daily': { v: 1, day, plays: 1, best: 0, rings: 0, won: false } },
  ]) {
    const b = byId(data), key = Object.keys(data)[0];
    assert.ok(b.first.earned, key); assert.equal(b.dish.earned, false, key); assert.equal(b.feast.n, 0, key);
    assert.equal(today(store(data), now).filter(d => d.done).length, 0, `${key}: the tile agrees`);
  }
});

test('bad current results cannot combine with good history to finish a feast or alter the tiles', () => {
  const data = { ...feast, 'grapevine-save': { daily: { '2026-12-21': 1, [day]: '2' } } };
  const tiles = today(store(data), now);
  assert.ok(tiles.find(d => d.slug === 'grapevine').done);
  assert.equal(byId(data).feast.earned, false);
  assert.deepEqual(today(store(data), now), tiles);
  assert.deepEqual(earned({ 'night-bells:daily': { day, v: 1, plays: '1', best: 0 } }), []);
  assert.deepEqual(earned({ 'sling-save': { days: { [day]: { seeds: 0, seconds: 0, score: 0 } } } }), []);
  assert.deepEqual(earned({ 'wild-pour:daily': { day, v: 1, off: 0 } }), []);
  assert.deepEqual(earned({ 'lantern-daily': { d: day }, 'lantern-bank': 0 }), ['first']);
});

test('a game that left the site keeps the rounds, wins and sticker it gave, and is not needed for a complete set', () => {
  const b = byId({ 'hub:results': { fixit: { runs: 10, wins: 3, last: 'won', at: now } }, 'fixit-save': { v: 1, levels: { 1: 3 } } }, { progress: ['fixit'] });
  assert.ok(b['runs-10'].earned && b.win.earned && b.first.earned);
  assert.equal(b['pocket-5'].n, 1);
  assert.equal(b['pocket-all'].n, 0);
  assert.equal(b['stickers-all'].n, 0);
});
