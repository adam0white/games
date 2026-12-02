// Node checks for Know Each Other: node experiments/pair/check.mjs [--mutate=alwayshit|samesubject|nomix|leak|unversioned|giftword]
// The pass lines from DESIGN.md that can be checked without a browser. Each "known bad" line runs a broken rule beside the
// real one and must see the line break. With --mutate=... the whole check runs against that broken rule and must exit 1.
// The browser lines (layout, the lab wire, the first tap, rendered text) are in NOTES.md with how they were run.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as real from './game.js';
import { tables, BANK, OPTION } from './words.js';
import { ICONS } from './art.js';

const mutate = (process.argv.find(a => a.startsWith('--mutate=')) ?? '').split('=')[1] ?? '';
let failed = 0, passed = 0;
function line(name, fn) {
  try { fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}`); }
}
const file = p => readFileSync(new URL(p, import.meta.url), 'utf8');

// ---------------------------------------------------------------- broken rules
const BAD = {
  // every guess counts as a match
  alwayshit: { ...real, act: (g, a) => { const ok = real.act(g, a); if (ok && a.t === 'guess') { if (!g.hits[g.i]) { g.hits[g.i] = true; g.streak++; g.best = Math.max(g.best, g.streak); } } return ok; } },
  // the same player is asked every time
  samesubject: { ...real, subject: () => 0, guesser: () => 1, newGame: (b, o) => ({ ...real.newGame(b, o), first: 0 }), act: (g, a) => { const ok = real.act(g, a); return ok; } },
  // the fun questions may all fall to one player
  nomix: { ...real, newGame: (bank, o = {}) => { const g = real.newGame(bank, o), r = real.rng(o.seed ?? 1); const light = bank.filter(q => q.kind !== 'g').map(q => q.id), gifty = bank.filter(q => q.kind === 'g').map(q => q.id); const pick = l => l.splice(Math.floor(r() * l.length), 1)[0]; g.qs = [...Array(10)].map((_, i) => (r() < 0.3 ? pick(light) : pick(gifty))); return g; } },
  // the lab summary carries the answers
  leak: { ...real, labSummary: g => ({ ...real.labSummary(g), answers: g.answers.slice() }) },
  // notes with no version, or another version, still load
  unversioned: { ...real, readNotes: raw => (raw && Array.isArray(raw.sheets) ? { v: 1, sheets: raw.sheets } : { v: 1, sheets: [] }) },
  giftword: real,
};
const G = BAD[mutate] ?? real;
const words = mutate === 'giftword' ? { ...tables, en: { ...tables.en, tagline: 'A game with a secret gift helper' } } : tables;
// subject() under the samesubject rule
const subj = (M, g, i) => (M.subject === real.subject ? real.subject(g, i) : M.subject(g, i));

// A scripted game: the one asked always picks option `pick(i)`; the guesser hits when `hit(i)` is true.
function scripted(M, { first = 0, seed = 3, hit = i => i % 3 !== 1, pick = i => i % 4 } = {}) {
  const g = M.newGame(BANK, { seed, first, names: ['A', 'B'] });
  const asked = [0, 0], phases = [];
  let steps = 0;
  while (!M.done(g) && steps++ < 200) {
    const q = BANK.find(x => x.id === g.qs[g.i]);
    phases.push(g.phase);
    if (g.phase === 'pass' || g.phase === 'handover') M.act(g, { t: 'ready' });
    else if (g.phase === 'answer') { asked[subj(M, g, g.i)]++; M.act(g, { t: 'answer', opt: q.opts[pick(g.i)].id }); }
    else if (g.phase === 'guess') { const k = hit(g.i) ? pick(g.i) : (pick(g.i) + 1) % 4; M.act(g, { t: 'guess', opt: q.opts[k].id }); }
    else if (g.phase === 'reveal') M.act(g, { t: 'next' });
  }
  return { g, asked, phases };
}

// ---------------------------------------------------------------- 1 and 2
const orderProblems = M => {
  const out = [];
  for (const first of [0, 1]) {
    const { g, asked, phases } = scripted(M, { first });
    if (!M.done(g)) out.push(`first ${first}: did not finish`);
    if (g.qs.length !== 10 || new Set(g.qs).size !== 10) out.push(`first ${first}: not ten different questions`);
    if (asked[0] !== 5 || asked[1] !== 5) out.push(`first ${first}: asked ${asked.join('/')}`);
    if (subj(M, g, 0) !== first) out.push(`first ${first}: player ${subj(M, g, 0)} was asked first`);
    if (phases.slice(0, 5).join() !== 'pass,answer,handover,guess,reveal') out.push(`phases ${phases.slice(0, 5)}`);
  }
  return out;
};
line('1. a full game of ten completes with either player first; each is asked five', () => { const p = orderProblems(G); assert.deepEqual(p, [], p.join('; ')); });
line('1. known bad: asking the same player every time breaks it', () => assert.ok(orderProblems(BAD.samesubject).length > 0));

const scoreProblems = M => {
  const out = [];
  for (const [name, hit, want, best] of [['all', () => true, 10, 10], ['none', () => false, 0, 0], ['two in three', i => i % 3 !== 1, 7, 2], ['evens', i => i % 2 === 0, 5, 1]]) {
    for (const first of [0, 1]) {
      const { g } = scripted(M, { first, hit });
      const r = M.result(g);
      if (r.score !== want) out.push(`${name}: score ${r.score}, want ${want}`);
      if (r.best !== best) out.push(`${name}: best streak ${r.best}, want ${best}`);
      if (r.each[0] + r.each[1] !== r.score) out.push(`${name}: each ${r.each} does not add to ${r.score}`);
    }
  }
  const { g } = scripted(M, { first: 0, hit: i => i % 2 === 1 }); // player 1 guesses on even i, player 0 on odd i
  const r = M.result(g); if (r.each.join() !== '5,0') out.push(`per player ${r.each}, want 5,0`);
  return out;
};
line('2. the score is the number of right guesses for scripted answers; streaks and per-player counts agree', () => { const p = scoreProblems(G); assert.deepEqual(p, [], p.join('; ')); });
line('2. known bad: counting every guess as a match breaks it', () => assert.ok(scoreProblems(BAD.alwayshit).length > 0));
line('2. playful titles cover 0 to 10', () => { for (let s = 0; s <= 10; s++) assert.ok(tables.en[real.titleFor(s)], `no title for ${s}`); });

// ---------------------------------------------------------------- 3: the sheet always has something
const mixProblems = (M, seeds = 3000) => {
  let worst = 9, at = 0;
  for (let seed = 1; seed <= seeds; seed++) for (const first of [0, 1]) {
    const g = M.newGame(BANK, { seed, first });
    for (const p of [0, 1]) {
      const n = g.qs.filter((id, i) => subj(M, g, i) === p && BANK.find(q => q.id === id).kind === 'g').length;
      if (n < worst) { worst = n; at = seed; }
    }
  }
  return worst >= real.MIN_IDEAS_Q ? [] : [`seed ${at}: a player had only ${worst} questions that feed the sheet`];
};
line('3. over 3000 draws, each player\'s five always include at least three that feed the cheat sheet', () => { const p = mixProblems(G); assert.deepEqual(p, [], p.join('; ')); });
line('3. known bad: a draw that ignores who is asked breaks it', () => assert.ok(mixProblems(BAD.nomix).length > 0));
// Sweep 2026-12-02: the draw rejected only same-parity spots, so 64% of seeds put two fun questions side by side.
const spacingProblems = (M, seeds = 3000) => {
  let bad = 0, at = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const light = M.newGame(BANK, { seed }).qs.map((id, i) => (BANK.find(q => q.id === id).kind === 'g' ? -1 : i)).filter(i => i >= 0);
    if (light.some((i, k) => k && i - light[k - 1] < 2)) { bad++; at ||= seed; }
  }
  return bad ? [`${bad} of ${seeds} draws put fun questions side by side (seed ${at})`] : [];
};
line('3. over 3000 draws, no two fun questions sit side by side', () => { const p = spacingProblems(G); assert.deepEqual(p, [], p.join('; ')); });
line('3. known bad: a draw that ignores who is asked breaks the spacing too', () => assert.ok(spacingProblems(BAD.nomix).length > 0));
line('5. a kept sheet with no name is headed by the right player: the id ends in the viewer\'s seat', () => {
  assert.equal(real.aboutSeat('m1-3-0'), 1); assert.equal(real.aboutSeat('m1-3-1'), 0); assert.equal(real.aboutSeat('old'), null);
  const main = file('./main.js');
  assert.match(main, /id: `\$\{Date\.now\(\)\.toString\(36\)\}-\$\{gameNo\}-\$\{viewer\}`/, 'the id still ends in the viewer');
  assert.match(main, /aboutSeat\(s\.id\) === 0 \? 'p1' : 'p2'/, 'the heading reads the seat');
});
line('3. a full game gives each player a sheet of at least three ideas', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { g } = scripted(G, { seed, first: seed % 2 });
    for (const v of [0, 1]) { const picks = G.sheetFor(g, v, id => OPTION.get(id)); const n = picks.reduce((s, id) => s + OPTION.get(id).ideas.en.length, 0); assert.ok(n >= 3, `seed ${seed}: viewer ${v} got ${n}`); }
  }
});
line('3. the sheet is about the OTHER player: viewer 0 sees only what player 1 picked for themself', () => {
  const { g } = scripted(G, { first: 0 });
  const mine = g.answers.filter((_, i) => real.subject(g, i) === 0);
  for (const id of real.sheetFor(g, 0, x => OPTION.get(x))) assert.ok(!mine.includes(id) || g.answers.some((a, i) => a === id && real.subject(g, i) === 1));
  assert.ok(real.sheetFor(g, 0, x => OPTION.get(x)).every(id => g.answers.some((a, i) => a === id && real.subject(g, i) === 1)));
});

// ---------------------------------------------------------------- 4: no gift on the way in
const GIFT = /gift|hediye/i;
const giftProblems = w => {
  const out = [];
  for (const l of ['en', 'tr']) for (const [k, v] of Object.entries(w[l])) if (!/^(sheet|notes)_/.test(k) && GIFT.test(v)) out.push(`${l}.${k}`);
  for (const q of BANK) { if (GIFT.test(q.en + q.tr)) out.push(`question ${q.id}`); for (const o of q.opts) if (GIFT.test(o.en + o.tr)) out.push(`option ${o.id}`); }
  if (GIFT.test(file('./index.html'))) out.push('index.html');
  const games = JSON.parse(file('../kit/games.json')).games.find(x => x.slug === 'pair');
  if (!games || GIFT.test(JSON.stringify(games))) out.push('games.json');
  const cat = file('../experiments/catalog.js').split('\n').find(l => l.includes("'/pair/'"));
  if (!cat || GIFT.test(cat)) out.push('catalog.js');
  return out;
};
line('4. "gift" and "hediye" appear in no word used before the end, nor in index.html, games.json or the catalog', () => { const p = giftProblems(words); assert.deepEqual(p, [], p.join(', ')); });
line('4. known bad: a tagline that names a gift is caught', () => assert.ok(giftProblems({ ...tables, en: { ...tables.en, tagline: 'gift helper' } }).length > 0));
line('4. the page reads sheet_ words only in the cheat-sheet functions', () => {
  const main = file('./main.js');
  const before = main.slice(0, main.indexOf('// ---------------------------------------------------------------- the end, and the cheat sheet'));
  assert.ok(!/sheet_|notes_/.test(before), 'a sheet_ or notes_ word is used before the end section');
});

// ---------------------------------------------------------------- 5: notes
const notesProblems = M => {
  const out = [], known = id => OPTION.has(id);
  const { g } = scripted(M, { first: 1 });
  const picks = M.sheetFor(g, 0, id => OPTION.get(id));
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
line('5. notes: versioned key, round trip, delete; another version, no version and nonsense are refused', () => { const p = notesProblems(G); assert.deepEqual(p, [], p.join('; ')); });
line('5. known bad: notes that load without a version are caught', () => assert.ok(notesProblems(BAD.unversioned).length > 0));
line('5. full notes: Keep asks before the oldest sheet goes (sweep 2026-12-02), and a second Keep replaces only the oldest', () => {
  let n = real.readNotes(null);
  for (let i = 0; i < real.NOTES_CAP; i++) n = real.keepSheet(n, { id: 's' + i, at: i, about: '', picks: ['x'] });
  assert.ok(real.full(n) && !real.full(real.dropSheet(n, 's3')), 'full at the cap only');
  const after = real.keepSheet(n, { id: 'new', at: 99, about: '', picks: ['x'] }).sheets.map(s => s.id);
  assert.deepEqual([after.length, after[0], after.includes('s0'), after.includes('s1')], [real.NOTES_CAP, 'new', false, true]);
  const main = file('./main.js'), keep = main.slice(main.indexOf("$('keep').addEventListener"), main.indexOf("$('sheetNext').addEventListener"));
  assert.ok(/full\(latestNotes\(\)\)[^\n]*return;[\s\S]*keepSheet/.test(keep), 'the Keep button checks full() and returns before keepSheet');
});

// ---------------------------------------------------------------- 6: the lab hears no answers
const leakProblems = M => {
  const out = [];
  const { g } = scripted(M, { first: 0 });
  const sent = JSON.stringify(M.labSummary(g));
  if (Object.keys(M.labSummary(g)).sort().join() !== 'best,of,score') out.push(`keys ${Object.keys(M.labSummary(g))}`);
  for (const o of OPTION.values()) for (const w of [o.id, o.en, o.tr]) if (w.length > 2 && sent.includes(w)) out.push(`"${w}" in the summary`);
  for (const q of BANK) if (sent.includes(q.id)) out.push(`question ${q.id}`);
  return out;
};
line('6. the lab summary holds the score, the total and the best streak only (Node half; the wire is checked in a browser)', () => { const p = leakProblems(G); assert.deepEqual(p, [], p.join('; ')); });
line('6. known bad: a summary that carries answers is caught', () => assert.ok(leakProblems(BAD.leak).length > 0));
line('6. main.js sends the lab only labSummary and the settings: no rec.event, and no answers in start or end', () => {
  const main = file('./main.js');
  assert.ok(!/rec\.event\(|labRec\.event\(/.test(main), 'a lab event is sent');
  for (const m of main.matchAll(/rec\.(start|end)\(([^;]*)\);/g)) assert.ok(!/answers|guesses|names|qs|nameOf|order/.test(m[2]), `rec.${m[1]}(${m[2]})`);
});

// ---------------------------------------------------------------- 9: a whole game, estimated
line('9. a whole game takes 4 to 7 minutes (estimate from taps and reading time)', () => {
  // seconds: hand over and tap Ready 4, read and pick 7, hand back and tap Ready 4, read and guess 8, reveal and laugh 6
  const perQ = 4 + 7 + 4 + 8 + 6, around = 20 /* menu and names */ + 30 /* score card */ + 60 /* two cheat sheets */;
  const m = (perQ * 10 + around) / 60;
  console.log(`     about ${m.toFixed(1)} min (estimate, not measured with players)`);
  assert.ok(m >= 4 && m <= 7);
});

// ---------------------------------------------------------------- 10: the bank and the words
line('bank: at least 40 questions, four options each, ids unique, every icon drawn, fun and sheet questions mixed', () => {
  assert.ok(BANK.length >= 40, `${BANK.length}`);
  const ids = BANK.flatMap(q => [q.id, ...q.opts.map(o => o.id)]); assert.equal(new Set(ids).size, ids.length, 'an id repeats');
  for (const q of BANK) { assert.equal(q.opts.length, 4, q.id); for (const o of q.opts) assert.ok(ICONS.includes(o.icon), `${o.id}: no icon ${o.icon}`); }
  const g = BANK.filter(q => q.kind === 'g').length; assert.ok(g >= 20 && BANK.length - g >= 10, `${g} sheet, ${BANK.length - g} fun`);
});
line('10. Turkish is complete: same keys, none empty; every question, option and idea in both', () => {
  const en = Object.keys(tables.en).sort(), tr = Object.keys(tables.tr).sort();
  assert.deepEqual(tr, en);
  for (const l of ['en', 'tr']) for (const [k, v] of Object.entries(tables[l])) assert.ok(String(v).trim(), `${l}.${k} is empty`);
  for (const q of BANK) {
    assert.ok(q.en.trim() && q.tr.trim(), q.id);
    for (const o of q.opts) {
      assert.ok(o.en.trim() && o.tr.trim(), o.id);
      assert.equal(o.ideas.en.length, o.ideas.tr.length, `${o.id}: ${o.ideas.en.length} English ideas, ${o.ideas.tr.length} Turkish`);
      assert.equal(o.ideas.en.length > 0, q.kind === 'g', `${o.id}: ideas only on sheet questions`);
    }
  }
  for (const k of Object.keys(tables.en)) for (const v of (tables.en[k].match(/\{\w+\}/g) ?? [])) assert.ok(tables.tr[k].includes(v), `tr.${k} lacks ${v}`);
});
line('respectful: no alcohol, no adult words, no gendered words in the questions and options', () => {
  const text = BANK.flatMap(q => [q.en, ...q.opts.flatMap(o => [o.en, ...o.ideas.en])]).join(' | ');
  for (const w of ['wine', 'beer', 'cocktail', 'vodka', 'whisky', 'drunk', 'sexy', 'lingerie', 'husband', 'wife', 'boyfriend', 'girlfriend', ' his ', ' her ', ' he ', ' she ']) assert.ok(!text.toLowerCase().includes(w), `"${w.trim()}"`);
});

console.log(`\n${passed} passed, ${failed} failed${mutate ? ` (mutation: ${mutate})` : ''}`);
process.exit(failed ? 1 : 0);
