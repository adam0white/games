// Node checks for Know Each Other: node experiments/pair/check.mjs [--mutate=NAME]
// The pass lines from DESIGN.md that can be checked without a browser. Each "known bad" line runs a broken rule beside the
// real one and must see the line break. With --mutate=NAME the whole check runs against that broken rule and must exit 1.
// NAME: alwayshit oneside nomix noadapt leak unversioned unversionedpairs nomigrate nocolour peek nosalt trideas giftword
// The two-phone browser check (two pages, the real table code) is link-check.mjs; layout and the lab wire are in NOTES.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as real from './sim.js';
import * as realSaves from './saves.js';
import * as net from './net.js';
import { tables, BANK as REAL_BANK, OPTION, DETAIL } from './words.js';
import { ICONS } from './art.js';
import { pairPlay, CODE } from './bots.mjs';

export const MUTATIONS = ['alwayshit', 'oneside', 'nomix', 'noadapt', 'leak', 'unversioned', 'unversionedpairs', 'nomigrate', 'nocolour', 'peek', 'nosalt', 'trideas', 'giftword'];
const mutate = (process.argv.find(a => a.startsWith('--mutate=')) ?? '').split('=')[1] ?? '';
if (mutate && !MUTATIONS.includes(mutate)) { console.log(`unknown mutation ${mutate}`); process.exit(2); }
let failed = 0, passed = 0;
async function line(name, fn) {
  try { await fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}`); }
}
const file = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const Q = new Map(REAL_BANK.map(q => [q.id, q]));
const kind = id => Q.get(id).kind;

// ---------------------------------------------------------------- broken rules
const BAD = {
  // every guess counts as a match
  alwayshit: { ...real, hits: (g, i) => (g.picks[i][0] && g.picks[i][1] ? [true, true] : [false, false]), result: (g, o) => { const r = real.result(g, o); return { ...r, score: r.of, each: [r.of / 2, r.of / 2] }; } },
  // only one player answers each question (the old game: one asked, one guesses)
  oneside: { ...real, act: (g, a) => { if (a.t === 'guess' && g.phase === 'guess' && g.step === 0) { real.pick(g, real.turn(g), g.i, g.draft, a.opt); g.draft = null; g.phase = 'reveal'; return true; } return real.act(g, a); } },
  // questions drawn from the whole bank with no mix
  nomix: { ...real, newGame: (bank, o = {}) => { const g = real.newGame(bank, o), r = real.rng(o.seed ?? 1); const all = bank.map(q => q.id); g.qs = [...Array(real.N)].map(() => all.splice(Math.floor(r() * all.length), 1)[0]); return g; } },
  // the draw ignores the players' details
  noadapt: { ...real, newGame: (bank, o = {}) => ({ ...real.newGame(bank, { ...o, details: [null, null] }), details: (o.details ?? [null, null]).map(real.cleanDetails) }) },
  // the lab summary carries the answers
  leak: { ...real, labSummary: g => ({ ...real.labSummary(g), picks: g.picks.map(p => p.map(x => x?.self)) }) },
  // notes with no version, or another version, still load
  unversioned: { ...real, readNotes: raw => (raw && Array.isArray(raw.sheets) ? { v: 1, sheets: raw.sheets } : { v: 1, sheets: [] }) },
  // both players may hold the same colour
  nocolour: { ...real, colours: (a, b) => [a, b] },
};
const G = BAD[mutate] ?? real;
const SAVES = {
  unversionedpairs: { ...realSaves, readPairs: raw => realSaves.readPairs(raw && Array.isArray(raw.pairs) ? { ...raw, v: 1 } : raw) },
  nomigrate: { ...realSaves, readLocal: raw => realSaves.readLocal(raw, null), readMe: (raw, prefs, fresh) => realSaves.readMe(raw, null, fresh) },
};
const S = SAVES[mutate] ?? realSaves;
// The phone's wire under a broken rule: it opens before the other has locked, or its lock secret is guessable.
const FNS = { peek: { mayOpen: () => true }, nosalt: { lockSecret: () => new Uint8Array(11) } };
const fns = FNS[mutate] ?? {};
const BANK = mutate === 'trideas'
  ? REAL_BANK.map((q, n) => (n ? q : { ...q, opts: q.opts.map((o, k) => (k ? o : { ...o, ideas: { en: o.ideas.en, tr: o.ideas.tr.slice(1) } })) }))
  : REAL_BANK;
const words = mutate === 'giftword' ? { ...tables, en: { ...tables.en, tagline: 'A game with a secret gift helper' } } : tables;

// A scripted one-phone game: each player picks option `self(p, i)` for themself; `hit(p, i)` says whether p guesses the
// other right.
function scripted(M, { first = 0, seed = 3, hit = () => true, self = (p, i) => (i + p) % 4, details } = {}) {
  const g = M.newGame(BANK, { seed, first, names: ['A', 'B'], details });
  const phases = [], turns = [];
  let steps = 0;
  while (!M.done(g) && steps++ < 400) {
    const q = Q.get(g.qs[g.i]), p = M.turn(g), o = 1 - p;
    if (g.i === 0) phases.push(g.phase);
    if (g.phase === 'pass') M.act(g, { t: 'ready' });
    else if (g.phase === 'answer') { turns.push([g.i, p]); M.act(g, { t: 'answer', opt: q.opts[self(p, g.i)].id }); }
    else if (g.phase === 'guess') { const k = hit(p, g.i) ? self(o, g.i) : (self(o, g.i) + 1) % 4; M.act(g, { t: 'guess', opt: q.opts[k].id }); }
    else if (g.phase === 'reveal') M.act(g, { t: 'next' });
    else break;
  }
  return { g, phases, turns };
}

// ---------------------------------------------------------------- 1. both sides, every question
const sidesProblems = M => {
  const out = [];
  for (const first of [0, 1]) {
    const { g, phases, turns } = scripted(M, { first });
    if (!M.done(g)) out.push(`first ${first}: did not finish`);
    if (g.qs.length !== real.N || new Set(g.qs).size !== real.N) out.push(`first ${first}: not ${real.N} different questions`);
    g.picks.forEach((p, i) => { for (const s of [0, 1]) if (!p[s]?.self || !p[s]?.guess) out.push(`q${i}: player ${s} did not answer both sides`); });
    if (phases.join() !== 'pass,answer,guess,pass,answer,guess,reveal') out.push(`phases ${phases}`);
    const firstOf = i => turns.find(t => t[0] === i)?.[1];
    if (firstOf(0) !== first || firstOf(1) !== 1 - first) out.push(`first ${first}: who starts does not alternate (${firstOf(0)}, ${firstOf(1)})`);
  }
  return out;
};
await line(`1. a one-phone game of ${real.N} completes with either player first; on every question both answer for themself and guess the other`, () => { const p = sidesProblems(G); assert.deepEqual(p, [], p.slice(0, 3).join('; ')); });
await line('1. known bad: only one player answering each question is caught', () => assert.ok(sidesProblems(BAD.oneside).length > 0));

const scoreProblems = M => {
  const out = [], n = real.N;
  for (const [name, hit, want, best] of [['all', () => true, 2 * n, n], ['none', () => false, 0, 0], ['only 0 right', p => p === 0, n, 0], ['evens', (p, i) => i % 2 === 0, n, 1]]) {
    for (const first of [0, 1]) {
      const { g } = scripted(M, { first, hit });
      const r = M.result(g, id => OPTION.get(id));
      if (r.score !== want) out.push(`${name}: score ${r.score}, want ${want}`);
      if (r.of !== 2 * n) out.push(`${name}: out of ${r.of}`);
      if (r.best !== best) out.push(`${name}: best streak ${r.best}, want ${best}`);
      if (r.each[0] + r.each[1] !== r.score) out.push(`${name}: each ${r.each} does not add to ${r.score}`);
    }
  }
  return out;
};
await line('2. the score counts right guesses both ways; streaks (both right) and per-player counts agree', () => { const p = scoreProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('2. known bad: counting every guess as a match is caught', () => assert.ok(scoreProblems(BAD.alwayshit).length > 0));
await line('2. playful titles cover every score', () => { for (let s = 0; s <= 2 * real.N; s++) assert.ok(tables.en[real.titleFor(s, 2 * real.N)], `no title for ${s}`); });

// ---------------------------------------------------------------- 3. the mix, toward gifts
const mixProblems = (M, seeds = 2000) => {
  const out = [];
  for (let seed = 1; seed <= seeds && out.length < 3; seed++) {
    const g = M.newGame(BANK, { seed });
    const k = g.qs.map(kind), light = k.flatMap((x, i) => (x === 'l' ? [i] : []));
    const n = x => k.filter(y => y === x).length;
    if (n('l') !== real.LIGHT || n('w') !== real.WISH || n('g') !== real.N - real.LIGHT - real.WISH) out.push(`seed ${seed}: ${k.join('')}`);
    if (light.some((i, j) => j && i - light[j - 1] < 2)) out.push(`seed ${seed}: light questions side by side`);
  }
  return out;
};
await line(`3. over 2000 draws each game has ${real.LIGHT} light, ${real.WISH} wish and ${real.N - real.LIGHT - real.WISH} taste questions, light ones never side by side`, () => { const p = mixProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('3. known bad: a draw from the whole bank is caught', () => assert.ok(mixProblems(BAD.nomix).length > 0));
await line('3. every game gives each player a sheet of at least five ideas about the other (200 games)', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { g } = scripted(G, { seed, first: seed % 2, hit: (p, i) => (i + p + seed) % 3 === 0 });
    for (const v of [0, 1]) { const n = G.sheetFor(g, v, id => OPTION.get(id) ?? DETAIL.get(id)).length; assert.ok(n >= 5, `seed ${seed}: viewer ${v} got ${n}`); }
  }
});
await line('3. the sheet is about the OTHER player, surprises first', () => {
  const { g } = scripted(real, { first: 0, hit: (p, i) => i % 2 === 0 });
  const sheet = real.sheetFor(g, 0, id => OPTION.get(id));
  const theirs = g.picks.map(p => p[1].self), missed = g.picks.flatMap(p => (p[0].guess !== p[1].self && OPTION.get(p[1].self).ideas.en.length ? [p[1].self] : []));
  assert.ok(sheet.every(id => theirs.includes(id)), 'a pick of the viewer is on their own sheet');
  assert.deepEqual(sheet.slice(0, missed.length), missed);
});

// ---------------------------------------------------------------- 4. the questions follow the details
const adaptProblems = M => {
  const out = [], seen = (details, id, seeds = 400) => { let n = 0; for (let s = 1; s <= seeds; s++) if (M.newGame(BANK, { seed: s, details }).qs.includes(id)) n++; return n; };
  const P = t => ({ age: '35', gender: 'n', tags: [t] });
  if (seen([P('parent'), P('parent')], 'kidsasleep') < 60) out.push('both parents: the kids question rarely comes');
  if (seen([P('parent'), null], 'kidsasleep') || seen([null, null], 'kidsasleep')) out.push('the kids question came for a pair that is not both parents');
  if (seen([{ age: 'u18', gender: 'n', tags: [] }, null], 'afterwork')) out.push('a grown-up question came with an under-18 player');
  const cooks = seen([P('cooks'), null], 'kitchenwish'), none = seen([null, null], 'kitchenwish');
  if (!(cooks > none * 1.6)) out.push(`a cook does not see the kitchen wish more often (${cooks} vs ${none})`);
  return out;
};
await line('4. the questions follow the details: shared-tag questions only for both, more of a ticked hobby, none grown-up for under-18', () => { const p = adaptProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('4. known bad: a draw that ignores the details is caught', () => assert.ok(adaptProblems(BAD.noadapt).length > 0));
await line('4. details add one idea line each to the other player\'s sheet; EN and TR have the same count', () => {
  const { g } = scripted(real, { details: [null, { age: '25', gender: 'n', tags: ['pets', 'cooks'] }] });
  const sheet = real.sheetFor(g, 0, id => OPTION.get(id) ?? DETAIL.get(id));
  assert.deepEqual(sheet.filter(id => id.startsWith('d.')).sort(), ['d.cooks', 'd.pets']);
  for (const d of DETAIL.values()) assert.equal(d.ideas.en.length, d.ideas.tr.length, d.id);
  assert.deepEqual([...DETAIL.keys()].map(k => k.slice(2)).sort(), [...real.TAGS].sort());
});

// ---------------------------------------------------------------- 5. no gift on the way in
const GIFT = /gift|hediye/i;
const giftProblems = w => {
  const out = [];
  for (const l of ['en', 'tr']) for (const [k, v] of Object.entries(w[l])) if (!/^(sheet|notes)_/.test(k) && GIFT.test(v)) out.push(`${l}.${k}`);
  for (const q of BANK) { if (GIFT.test(q.en + q.tr)) out.push(`question ${q.id}`); for (const o of q.opts) if (GIFT.test(o.en + o.tr)) out.push(`option ${o.id}`); }
  if (GIFT.test(file('./index.html'))) out.push('index.html');
  const games = JSON.parse(file('../kit/games.json')).games.find(x => x.slug === 'pair');
  if (!games || GIFT.test(JSON.stringify(games))) out.push('games.json');
  const cat = file('../experiments/catalog.js').split('\n').find(l => l.includes("'/pair/'"));
  if (cat && GIFT.test(cat)) out.push('catalog.js');
  return out;
};
await line('5. "gift" and "hediye" appear in no word used before the end, nor in index.html, games.json or the catalog', () => { const p = giftProblems(words); assert.deepEqual(p, [], p.join(', ')); });
await line('5. known bad: a tagline that names a gift is caught', () => assert.ok(giftProblems({ ...tables, en: { ...tables.en, tagline: 'gift helper' } }).length > 0));
await line('5. the page reads sheet_ words only in the end section', () => {
  const main = file('./main.js');
  const before = main.slice(0, main.indexOf('// ---------------------------------------------------------------- the end, and the cheat sheet'));
  assert.ok(before.length < main.length, 'the end section marker is missing');
  assert.ok(!/sheet_|notes_/.test(before), 'a sheet_ or notes_ word is used before the end section');
});

// ---------------------------------------------------------------- 6. notes (unchanged key and shape)
const notesProblems = M => {
  const out = [], known = id => !!(OPTION.get(id) ?? DETAIL.get(id));
  const { g } = scripted(real, { first: 1 });
  const picks = real.sheetFor(g, 0, id => OPTION.get(id));
  let n = M.readNotes(null, known);
  n = M.keepSheet(n, { id: 'a', at: 5, about: 'B', picks });
  n = M.keepSheet(n, { id: 'b', at: 6, about: '', picks: picks.slice(0, 1) });
  const back = M.readNotes(JSON.parse(JSON.stringify(n)), known);
  if (back.sheets.length !== 2 || back.sheets[1].picks.join() !== picks.join()) out.push('round trip lost a sheet');
  if (M.readNotes({ ...n, v: 2 }, known).sheets.length) out.push('another version loaded');
  const { v, ...unversioned } = n; if (M.readNotes(unversioned, known).sheets.length) out.push('an unversioned save loaded');
  if (M.readNotes('nonsense', known).sheets.length) out.push('nonsense loaded');
  if (M.dropSheet(back, 'a').sheets.map(s => s.id).join() !== 'b') out.push('delete');
  if (M.readNotes({ v: 1, sheets: [{ id: 'x', at: 1, about: 'C', picks: ['gone.option', picks[0]] }] }, known).sheets[0].picks.length !== 1) out.push('unknown option kept');
  if (real.NOTES_KEY !== 'pair:notes:v1') out.push('key');
  return out;
};
await line('6. notes: same versioned key, round trip, delete; another version, no version and nonsense are refused', () => { const p = notesProblems(G); assert.deepEqual(p, [], p.join('; ')); });
await line('6. known bad: notes that load without a version are caught', () => assert.ok(notesProblems(BAD.unversioned).length > 0));
await line('6. notes kept before this version still read: every old option id is still in the bank', () => {
  const old = 'dinner:ramen,tacos,pizza,fresh weekend:cabin,city,beach,home drink:coffee,tea,cocoa,water scent:forest,citrus,vanilla,flowers colour:warm,blue,earth,mono treat:choc,pastry,fruit,salty hobby:pottery,climb,paint,dance drive:singalong,podcast,calm,quiet saturday:sleep,outside,friends,project luxury:socks,massage,bouquet,pen book:mystery,scifi,true,comics movie:comedy,thriller,animated,docu kitchen:bake,spicy,soup,order plants:jungle,cactus,herbs,dried comfy:hoodie,pjs,blanket,dressed sport:football,racket,yoga,sofa trip:mountains,foodtrip,oldtown,road morning:coffeefirst,run,slow,read gamenight:board,cards,video,puzzle selfcare:bath,walk,skin,nap dessert:icecream,cake,baklava,berries cafe:cosy,bookcafe,garden,busy learn:language,instrument,cuisine,knit animal:cat,dog,bird,fish season:spring,summer,autumn,winter photos:framed,onphone,camera,live';
  const ids = old.split(' ').flatMap(s => { const [q, os] = s.split(':'); return os.split(',').map(o => `${q}.${o}`); });
  const gone = ids.filter(id => !OPTION.get(id)?.ideas.en.length);
  assert.deepEqual(gone, []);
});
await line('6. full notes: Keep asks before the oldest sheet goes, and a second Keep replaces only the oldest', () => {
  let n = real.readNotes(null);
  for (let i = 0; i < real.NOTES_CAP; i++) n = real.keepSheet(n, { id: 's' + i, at: i, about: '', picks: ['x'] });
  assert.ok(real.full(n) && !real.full(real.dropSheet(n, 's3')), 'full at the cap only');
  const after = real.keepSheet(n, { id: 'new', at: 99, about: '', picks: ['x'] }).sheets.map(s => s.id);
  assert.deepEqual([after.length, after[0], after.includes('s0'), after.includes('s1')], [real.NOTES_CAP, 'new', false, true]);
  const main = file('./main.js'), keep = main.slice(main.indexOf("$('keep').addEventListener"), main.indexOf("$('sheetNext').addEventListener"));
  assert.ok(/full\(latestNotes\(\)\)[^\n]*return;[\s\S]*keepSheet/.test(keep), 'the Keep button checks full() and returns before keepSheet');
});
await line('6. a kept sheet with no name is headed by the right player: the id ends in the viewer\'s seat', () => {
  assert.equal(real.aboutSeat('m1-3-0'), 1); assert.equal(real.aboutSeat('m1-3-1'), 0); assert.equal(real.aboutSeat('old'), null);
  const main = file('./main.js');
  assert.match(main, /id: `\$\{Date\.now\(\)\.toString\(36\)\}-\$\{gameNo\}-\$\{viewer\}`/, 'the id still ends in the viewer');
  assert.match(main, /aboutSeat\(s\.id\) === 0 \? 'p1' : 'p2'/, 'the heading reads the seat');
});

// ---------------------------------------------------------------- 7. remembered pairs and the other saves
const savesProblems = M => {
  const out = [];
  // a phone from before this version: only pair:prefs, with the two names
  const prefs = { v: 1, sound: true, games: 3, names: ['Ada', 'Bo'] };
  const local = M.readLocal(null, prefs), me = M.readMe(null, prefs, () => 'ab'.repeat(16));
  if (local.names.join() !== 'Ada,Bo' || local.colours.join() !== 'coral,teal') out.push(`old names not carried over: ${local.names}`);
  if (me.name !== 'Ada' || me.salt !== 'ab'.repeat(16)) out.push('this phone\'s player not made from the old save');
  if (M.readMe(JSON.parse(JSON.stringify(me)), null, () => 'cd'.repeat(16)).salt !== me.salt) out.push('the salt changed on reload');
  // pairs survive a reload (JSON round trip), keep their fields, and refuse what is not theirs
  const key = 'f'.repeat(64);
  let all = M.readPairs(null);
  all = M.rememberPair(all, { id: '0123456789abcdef', key, name: 'Bo', colour: 'violet', details: { age: '25', gender: 'n', tags: ['pets'] }, code: 'ABCD', at: 1 });
  all = M.rememberPair(all, { id: '1123456789abcdef', key, name: 'Cem', colour: 'gold', at: 2 });
  all = M.rememberPair(all, { id: '0123456789abcdef', games: 2 });
  const back = M.readPairs(JSON.parse(JSON.stringify(all)));
  const bo = back.pairs.find(p => p.name === 'Bo');
  if (back.pairs.length !== 2 || back.pairs[0].name !== 'Bo') out.push(`pairs after reload: ${back.pairs.map(p => p.name)}`);
  if (!bo || bo.key !== key || bo.colour !== 'violet' || bo.games !== 2 || bo.code !== 'ABCD' || bo.details?.tags.join() !== 'pets') out.push('a pair lost a field');
  if (M.forgetPair(back, '0123456789abcdef').pairs.map(p => p.name).join() !== 'Cem') out.push('forget');
  if (M.readPairs({ pairs: back.pairs }).pairs.length || M.readPairs({ v: 2, pairs: back.pairs }).pairs.length) out.push('pairs with no or another version loaded');
  if (M.readPairs({ v: 1, pairs: [{ id: 'x', key: 'y' }] }).pairs.length) out.push('a broken pair loaded');
  let many = M.readPairs(null); for (let i = 0; i < 20; i++) many = M.rememberPair(many, { id: i.toString(16).padStart(16, '0'), key, at: i });
  if (many.pairs.length !== realSaves.PAIRS_CAP) out.push('no cap');
  const keys = M.readKeys({ v: 1, keys: { ABCD: { jwk: {}, at: 1000 }, WXYZ: { jwk: {}, at: 0 } } }, 1000 + 3600e3);
  if (!keys.keys.ABCD) out.push('a fresh pairing key lost');
  if (M.readKeys({ v: 1, keys: { ABCD: { jwk: {}, at: 0 } } }, 2 * 864e5).keys.ABCD) out.push('an old pairing key kept');
  return out;
};
await line('7. saves: an old phone keeps its names; remembered pairs survive a reload with every field; unversioned, other-version and broken saves read as empty', () => { const p = savesProblems(S); assert.deepEqual(p, [], p.join('; ')); });
await line('7. known bad: pairs that load without a version are caught', () => assert.ok(savesProblems(SAVES.unversionedpairs).length > 0));
await line('7. known bad: a phone that drops the old names is caught', () => assert.ok(savesProblems(SAVES.nomigrate).length > 0));
await line('7. the old keys keep their shapes: pair:prefs and pair:notes:v1 are read as before, the new keys are versioned', () => {
  assert.equal(realSaves.PREFS, 'pair:prefs');
  for (const k of [realSaves.ME, realSaves.LOCAL, realSaves.PAIRS, realSaves.KEYS]) assert.match(k, /^pair:[a-z]+:v1$/);
  const main = file('./main.js');
  assert.match(main, /prefs\.games\+\+; storePrefs\(\)/, 'pair:prefs.games still counts finished games');
});

// ---------------------------------------------------------------- 8. colours
const colourProblems = M => {
  const out = [];
  for (const a of real.COLOURS) for (const b of real.COLOURS) {
    const [x, y] = M.colours(a, b);
    if (x === y) out.push(`${a}/${b} gave both ${x}`);
    if (x !== a || (a !== b && y !== b)) out.push(`${a}/${b} changed a free pick: ${x}/${y}`);
  }
  return out;
};
await line('8. colours: when both pick the same, the second player gets the next free one; free picks are kept', () => { const p = colourProblems(G); assert.deepEqual(p, [], p.slice(0, 2).join('; ')); });
await line('8. known bad: two players holding one colour is caught', () => assert.ok(colourProblems(BAD.nocolour).length > 0));
await line('8. the page names whose turn it is beside the colour (not colour alone), and swatches say their colour', () => {
  const main = file('./main.js'), html = file('./index.html');
  assert.match(main, /\$\('whoseName'\)\.textContent = nameOf\(p\)/); assert.match(html, /id="whoseName"/);
  assert.match(main, /aria-label', t\('colourAria'/);
  for (const c of real.COLOURS) for (const l of ['en', 'tr']) assert.ok(tables[l]['c_' + c], `${l}.c_${c}`);
});
await line('8. colour contrast: the white tick on every swatch, and the band text on paper, are at least 3:1 and 4.5:1', () => {
  const main = file('./main.js'), hex = Object.fromEntries([...main.matchAll(/(\w+): '#([0-9a-f]{6})'/g)].map(m => [m[1], m[2]]));
  const lum = h => { const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const c of real.COLOURS) { assert.ok(hex[c], `no hex for ${c}`); assert.ok(ratio(hex[c], 'ffffff') >= 3, `${c} tick ${ratio(hex[c], 'ffffff').toFixed(2)}`); }
  assert.ok(ratio('4a2338', 'fffaf3') >= 4.5);
});

// ---------------------------------------------------------------- 9. two phones: the real table rules, the real wire
const P = [{ name: 'Ada', colour: 'teal', details: { age: '25', gender: 'n', tags: ['cooks', 'parent'] } }, { name: 'Bo', colour: 'teal', details: { age: '35', gender: 'n', tags: ['parent', 'pets'] } }];
// The second player is slow (answers on every fifth step), so one phone has locked long before the other.
const slow = (seat, i, q, step) => (seat === 1 && step % 5 ? null : answer(seat, i));
const answer = (seat, i) => ({ self: (i + seat) % 4, guess: (i + 2 * seat + (i % 3 === 0 ? 1 : 0)) % 4 });
// What a phone could learn early: before seat s has locked question r, can the list it holds tell it the other's answers?
function peekProbe(found) {
  return ({ bots, table, seat, view, t }) => {
    const other = 1 - seat, bot = bots[seat];
    if (!bot.game) return;
    for (let r = 0; r < bot.game.qs.length; r++) {
      if (view.locks[r]?.[seat]) continue; // only what it holds before its own lock counts
      if (view.opens[r]?.[other]) found.push(`seat ${seat} read q${r} before locking`);
      if (table.log.some(m => m[0] === other && m[1] === net.OPEN && m[2] === r)) found.push(`seat ${other} opened q${r} before seat ${seat} locked`);
      // brute force: the 16 answer pairs against the lock, with secrets a cheat could try (no salt, the pair key)
      const lock = view.locks[r]?.[other];
      if (lock) for (const secret of [new Uint8Array(11), bot.key ? net.hmac(bot.key, 'x').slice(0, 11) : new Uint8Array(11)])
        for (let k = 0; k < 16; k++) if (net.toHex(net.lockOf(t, other, r, k >> 2, k & 3, secret)) === net.toHex(lock)) found.push(`seat ${seat} opened q${r}'s lock by trying`);
    }
  };
}
const two = await pairPlay({ seed: 7, players: P, answer, fns });
const twoProblems = run => {
  const out = [], [a, b] = run.games;
  if (!a || !b) return ['a phone never started the game'];
  if (run.keys[0] !== run.keys[1] || !run.keys[0]) out.push('the two phones hold different pair keys');
  if (a.qs.join() !== b.qs.join()) out.push('the two phones drew different questions');
  if (JSON.stringify(a.picks) !== JSON.stringify(b.picks)) out.push('the two phones see different answers');
  a.picks.forEach((p, i) => { for (const s of [0, 1]) { const want = answer(s, i), q = Q.get(a.qs[i]); if (!p[s] || p[s].self !== q.opts[want.self].id || p[s].guess !== q.opts[want.guess].id) out.push(`q${i} seat ${s}`); } });
  if (a.colours.join() !== b.colours.join() || a.colours[0] === a.colours[1]) out.push(`colours ${a.colours} / ${b.colours}`);
  if (a.names.join() !== 'Ada,Bo' || b.names.join() !== 'Ada,Bo') out.push('names');
  if (!a.qs.includes('kidsasleep') && !a.qs.some(id => Q.get(id).boost === 'cooks')) out.push('the details did not reach the draw');
  return out;
};
await line(`9. two bot phones through the table rules: same key, same ${real.N} questions, both sides answered on each, same answers, colours synced and distinct (${two.table.log.length} moves)`, () => { const p = twoProblems(two); assert.deepEqual(p, [], p.slice(0, 3).join('; ')); });
await line('9. peek: before a phone locks a question, the list it holds shows nothing of the other\'s answers (opens, or the lock by trying)', async () => {
  const found = [];
  await pairPlay({ seed: 11, players: P, answer: slow, fns, probe: peekProbe(found) });
  assert.deepEqual(found.slice(0, 3), []);
});
await line('9. known bad: a phone that opens before the other has locked is caught', async () => {
  const found = []; await pairPlay({ seed: 11, players: P, answer: slow, fns: FNS.peek, probe: peekProbe(found) }); assert.ok(found.length > 0);
});
await line('9. known bad: a lock with a guessable secret is caught', async () => {
  const found = []; await pairPlay({ seed: 11, players: P, answer: slow, fns: FNS.nosalt, probe: peekProbe(found) }); assert.ok(found.length > 0);
});
await line('9. the server holds no names, colours, details or answers: a phone with another key reads nothing, and the move list has no name bytes', () => {
  const t = { code: CODE, game: two.table.game, seed: two.table.seed };
  const stranger = net.readLog(two.table.log, t, new Uint8Array(32).fill(9));
  assert.ok(!stranger.profiles[0] && !stranger.profiles[1], 'a stranger read a profile');
  assert.deepEqual(Object.values(stranger.opens).filter(o => o[0] || o[1]), [], 'a stranger read an answer');
  const bytes = net.fromInts(two.table.log.flatMap(m => m.slice(3)), 2 * two.table.log.length * 6);
  const text = new TextDecoder('latin1').decode(bytes);
  for (const w of ['Ada', 'teal', 'cooks']) assert.ok(!text.includes(w), `"${w}" in the clear`);
  for (const s of two.table.seats) assert.equal(s.n, 'Friend');
});
await line('9. a reload mid-game: each phone finds its own locked answers again from the list and its salt', () => {
  const t = { code: CODE, game: two.table.game, seed: two.table.seed };
  for (const seat of [0, 1]) {
    const got = net.ownPicks(two.views[seat], { seat, salt: two.bots[seat].salt, t });
    for (let i = 0; i < real.N; i++) assert.deepEqual(got[i], answer(seat, i), `seat ${seat} q${i}`);
  }
});

// ---------------------------------------------------------------- 10. the lab hears no answers
const leakProblems = M => {
  const out = [];
  const { g } = scripted(M, { first: 0 });
  const sum = M.labSummary(g), sent = JSON.stringify(sum);
  if (Object.keys(sum).sort().join() !== 'best,of,score') out.push(`keys ${Object.keys(sum)}`);
  for (const o of OPTION.values()) for (const w of [o.id, o.en, o.tr]) if (w.length > 2 && sent.includes(w)) out.push(`"${w}" in the summary`);
  return out;
};
await line('10. the lab summary holds the score, the total and the best streak only', () => { const p = leakProblems(G); assert.deepEqual(p, [], p.slice(0, 2).join('; ')); });
await line('10. known bad: a summary that carries answers is caught', () => assert.ok(leakProblems(BAD.leak).length > 0));
await line('10. main.js sends the lab only labSummary, the settings and the mode: no rec.event, and no answers, names, colours or details in start or end', () => {
  const main = file('./main.js');
  assert.ok(!/rec\.event\(|labRec\.event\(/.test(main), 'a lab event is sent');
  for (const m of main.matchAll(/rec\.(start|end)\(([^;]*)\);/g)) assert.ok(!/answers|guesses|names|qs|nameOf|order|picks|colour|details|pair/.test(m[2]), `rec.${m[1]}(${m[2]})`);
});

// ---------------------------------------------------------------- 11. time
await line('11. a whole game takes 5 to 8 minutes on one phone, less on two (estimate from taps and reading time)', () => {
  // seconds per question, one phone: Ready 3, read and pick 6, guess 6, hand over and Ready 3, pick 6, guess 6, reveal 8
  const one = ((3 + 6 + 6) * 2 + 8) * real.N + 20 /* menu */ + 25 /* score */ + 30 /* found out */ + 30 /* about you, once */ + 60 /* two sheets */;
  // two phones: both answer at once; pick 6, guess 6, wait for the other ~4, reveal 8; pairing 40 the first time
  const two = (6 + 6 + 4 + 8) * real.N + 40 + 25 + 30 + 20 + 30;
  console.log(`     one phone about ${(one / 60).toFixed(1)} min, two phones about ${(two / 60).toFixed(1)} min (estimate, not measured with players)`);
  assert.ok(one / 60 >= 5 && one / 60 <= 8 && two < one);
});

// ---------------------------------------------------------------- 12. the bank and the words
await line('12. bank: at least 50 questions, four options each, ids unique, every icon drawn, every option a trait', () => {
  assert.ok(BANK.length >= 50, `${BANK.length}`);
  const ids = BANK.flatMap(q => [q.id, ...q.opts.map(o => o.id)]); assert.equal(new Set(ids).size, ids.length, 'an id repeats');
  for (const q of BANK) { assert.equal(q.opts.length, 4, q.id); for (const o of q.opts) { assert.ok(ICONS.includes(o.icon), `${o.id}: no icon ${o.icon}`); assert.ok(o.trait, `${o.id}: no trait`); } }
  for (const d of DETAIL.values()) assert.ok(ICONS.includes(d.icon), `${d.id}: no icon`);
  const n = k => BANK.filter(q => q.kind === k).length; assert.ok(n('g') >= 25 && n('w') >= 8 && n('l') >= 12, `g ${n('g')} w ${n('w')} l ${n('l')}`);
});
await line('12. Turkish is complete: same keys, none empty, same placeholders; every question, option and idea in both, same number of ideas', () => {
  const en = Object.keys(tables.en).sort(), tr = Object.keys(tables.tr).sort();
  assert.deepEqual(tr, en);
  for (const l of ['en', 'tr']) for (const [k, v] of Object.entries(tables[l])) assert.ok(String(v).trim(), `${l}.${k} is empty`);
  for (const q of BANK) {
    assert.ok(q.en.trim() && q.tr.trim(), q.id);
    for (const o of q.opts) {
      assert.ok(o.en.trim() && o.tr.trim(), o.id);
      assert.equal(o.ideas.en.length, o.ideas.tr.length, `${o.id}: ${o.ideas.en.length} English ideas, ${o.ideas.tr.length} Turkish`);
      assert.equal(o.ideas.en.length > 0, q.kind !== 'l', `${o.id}: ideas only on taste and wish questions`);
    }
  }
  for (const k of Object.keys(tables.en)) for (const v of (tables.en[k].match(/\{\w+\}/g) ?? [])) assert.ok(tables.tr[k].includes(v), `tr.${k} lacks ${v}`);
});
await line('12. every word the page asks for exists in both languages', () => {
  const src = file('./main.js') + file('./index.html');
  const keys = new Set([...src.matchAll(/\bt\('([a-zA-Z_0-9]+)'/g)].map(m => m[1]).concat([...src.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map(m => m[1])));
  const missing = [...keys].filter(k => !k.endsWith('_')).flatMap(k => ['en', 'tr'].filter(l => !(k in tables[l])).map(l => `${l}.${k}`));
  for (const [pre, list] of [['c_', real.COLOURS], ['age_', real.AGES], ['g_', real.GENDERS], ['tag_', real.TAGS], ['pp_', ['cosy', 'bold', 'foodie', 'social', 'maker', 'calm', 'playful', 'curious']], ['pr_', ['cosy', 'bold', 'foodie', 'social', 'maker', 'calm', 'playful', 'curious']]])
    for (const v of list) for (const l of ['en', 'tr']) if (!(pre + v in tables[l])) missing.push(`${l}.${pre}${v}`);
  assert.deepEqual(missing, []);
});
await line('12. respectful: no alcohol, no adult words, no gendered words in the questions, options and ideas', () => {
  const text = BANK.flatMap(q => [q.en, ...q.opts.flatMap(o => [o.en, ...o.ideas.en])]).join(' | ');
  for (const w of ['wine', 'beer', 'cocktail', 'vodka', 'whisky', 'drunk', 'sexy', 'lingerie', 'husband', 'wife', 'boyfriend', 'girlfriend', ' his ', ' her ', ' he ', ' she ']) assert.ok(!text.toLowerCase().includes(w), `"${w.trim()}"`);
});
await line('12. gender is asked (optional) but never steers a question or an idea', () => {
  const g1 = real.newGame(BANK, { seed: 5, details: [{ age: '25', gender: 'f', tags: [] }, null] }).qs, g2 = real.newGame(BANK, { seed: 5, details: [{ age: '25', gender: 'm', tags: [] }, null] }).qs;
  assert.notDeepEqual(g1, null); // the seed mixes the details, so the draw differs, but no question is gated on gender:
  for (const q of BANK) assert.ok(!('gender' in q) && q.need !== 'f' && q.boost !== 'm', q.id);
  assert.ok(!/gender/.test(file('./sim.js').split('export function eligible')[1].split('export function draw')[0]));
});

console.log(`\n${passed} passed, ${failed} failed${mutate ? ` (mutation: ${mutate})` : ''}`);
process.exit(failed ? 1 : 0);
