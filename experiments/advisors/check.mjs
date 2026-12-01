// Node checks for Two Advisors: node experiments/advisors/check.mjs [--mutate=noblur|orphan|unversioned]
// Pass lines from DESIGN.md checked here: 3 (bots' endings differ), 4 (blur), 5 (delayed consequences), 7 (save).
// Each line also proves it can fail: a known-bad season (blur removed, a consequence with no cause, an unversioned
// save) must be caught. With --mutate=... the whole check runs against that bad rule and must exit non-zero.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  newSeason, card, act, choose, ack, course, sides, ending, garden, decisions, toSave, fromSave, DECK, LATER, BY_ID, DAYS,
  SAVE_KEY, SAVE_VERSION, COMPLETE, FIRST,
} from './sim.js';
import { play, summary, BOTS } from './bots.mjs';

const mutate = (process.argv.find(a => a.startsWith('--mutate=')) ?? '').split('=')[1] ?? '';
const SEEDS = 600;
let failed = 0, passed = 0;
function line(name, fn) {
  try { fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}`); }
}
// The rules under test. A mutation swaps in a known-bad rule.
const opts = mutate === 'noblur' ? { blurStep: 0 } : {};

// ---------------------------------------------------------------- pass line 4: the blur
// always-left reaches full blur by day 6; always-right stays at zero.
function blurProblems(o) {
  const out = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const left = play('always-left', seed, o), right = play('always-right', seed, o);
    if (!(left.blurByDay[6] >= 1)) out.push(`seed ${seed}: always-left blur on day 6 is ${left.blurByDay[6]}`);
    if (right.blurByDay.some(b => b !== undefined && b !== 0) || right.blur !== 0) out.push(`seed ${seed}: always-right blur moved`);
    // the advisors trade sides only once blurred, so a clear season never swaps
    if (out.length > 5) break;
  }
  return out;
}
line('4. always-left reaches full blur by day 6; always-right stays at zero', () => {
  const p = blurProblems(opts); assert.deepEqual(p, [], p.join('; '));
});
line('4. known bad: with the blur removed the blur line fails', () => {
  assert.ok(blurProblems({ blurStep: 0 }).length > 0, 'a season with no blur passed the blur line');
});
line('4. the advisors stand warm-right, cool-left while clear, and may trade sides only at full blur', () => {
  let swaps = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = newSeason(seed, opts);
    while (!s.done) {
      const c = card(s), sd = sides(s);
      if (s.blur < 1) assert.deepEqual(sd, { left: 'c', right: 'w' }, `seed ${seed} swapped below full blur`);
      else if (sd.left === 'w') swaps++;
      act(s, c.kind === 'news' ? 'n' : 'c');
    }
  }
  assert.ok(swaps > 0, 'at full blur the sides never swap');
});

// ---------------------------------------------------------------- pass line 5: delayed consequences
line('5. every situation and every course is written: the deck has at least 14 situations, each course schedules a consequence', () => {
  assert.ok(DECK.length >= 14, `only ${DECK.length} situations`);
  for (const d of DECK) for (const side of ['w', 'c']) assert.ok(d[side].later, `${d.id}.${side} schedules nothing`);
});
line('5. at least half of the day-1 to day-8 choices schedule a later event that arrives, for every bot', () => {
  for (const name of Object.keys(BOTS)) {
    let made = 0, scheduled = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const s = play(name, seed, opts);
      for (const e of decisions(s).filter(e => e.day <= 8)) {
        made++;
        if (s.log.some(x => x.from === e.day && LATER[x.id] && (x.kind === 'news' || x.kind === 'ask') && laterOf(e)?.id === x.id)) scheduled++;
      }
    }
    assert.ok(scheduled / made >= 0.5, `${name}: ${scheduled} of ${made} early choices led to an arriving event`);
  }
});
function laterOf(e) {
  const co = e.kind === 'day' ? BY_ID[e.id][e.pick] : LATER[e.id]?.[e.pick];
  return co?.later ?? null;
}
line('5. every arriving event names its source day, and that day holds its cause', () => {
  for (const name of Object.keys(BOTS)) for (let seed = 1; seed <= 200; seed++) {
    const s = newSeason(seed, opts), r = BOTS[name];
    let guard = 0;
    while (!s.done && guard++ < 200) {
      const c = card(s);
      if (c.kind !== 'day') {
        assert.ok(Number.isInteger(c.from) && c.from >= 1 && c.from < c.day, `${c.id} has no source day`);
        const cause = s.log.find(e => e.day === c.from && laterOf(e)?.id === c.id);
        assert.ok(cause, `${c.id} on day ${c.day} has no cause on day ${c.from}`);
        assert.ok(c.day - c.from >= 2 && c.day - c.from <= 6, `${c.id} arrives ${c.day - c.from} days later`);
      }
      if (c.kind === 'news') { ack(s); continue; }
      let p = r(s, c, () => 0.3); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right;
      choose(s, p);
    }
  }
});
line('5. known bad: a consequence with no cause is refused', () => {
  const s = newSeason(7, opts);
  for (let i = 0; i < 3; i++) act(s, card(s).kind === 'news' ? 'n' : 'w'); // warm only: no scale.c can exist
  s.pending.push({ at: s.day + 1, id: 'scale.c', from: 1, src: 'scale', side: 'c' });
  const forge = () => { let c; while (!s.done && (c = card(s))) act(s, c.kind === 'news' ? 'n' : 'w'); };
  if (mutate === 'orphan') { s.strict = false; forge(); assert.fail('the orphan consequence was let through (mutation)'); }
  assert.throws(forge, /without its cause/);
});

// ---------------------------------------------------------------- pass line 3: the bots' endings differ
line('3. always-right: the orchard; always-left: the court; random: neither; repent: walls turned to gates', () => {
  const by = Object.fromEntries(Object.keys(BOTS).map(n => [n, summary(n, SEEDS, opts)]));
  assert.equal(by['always-right'].endings.orchard, SEEDS, 'always-right misses the orchard');
  assert.equal(by['always-left'].endings.court, SEEDS, 'always-left misses the court');
  for (const e of COMPLETE) assert.ok(!by.random.endings[e], `random reached the ${e} (${by.random.endings[e]} of ${SEEDS})`);
  assert.equal(by.repent.endings.mended, SEEDS, `repent does not always end mended: ${JSON.stringify(by.repent.endings)}`);
  for (let seed = 1; seed <= SEEDS; seed++) assert.ok(garden(play('repent', seed, opts)).gates >= 1, `repent seed ${seed}: no wall turned to a gate`);
  assert.notDeepEqual(Object.keys(by.alternate.endings), ['orchard'], 'alternate looks like always-right');
});
line('3. random taps never reach a complete garden over 5000 seasons', () => {
  for (let seed = 1; seed <= 5000; seed++) assert.ok(!COMPLETE.includes(ending(play('random', seed, opts))), `seed ${seed}`);
});

// ---------------------------------------------------------------- pass line 7: the save
line('7. the save key and format are versioned from day one', () => {
  assert.equal(SAVE_KEY, 'advisors:season:v1');
  assert.equal(SAVE_VERSION, 1);
  const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(page, /SAVE_KEY/, 'the page saves under SAVE_KEY');
  assert.doesNotMatch(page, /['"]advisors:season:v[0-9]+['"]/, 'the page names no key of its own');
});
line('7. a season saved mid-way comes back exactly, and goes on the same', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const a = newSeason(seed), cut = 3 + (seed % 9);
    while (!a.done && a.day <= cut) act(a, card(a).kind === 'news' ? 'n' : (a.n % 3 ? 'w' : 'c'));
    const saved = JSON.parse(JSON.stringify(toSave(a)));
    const b = mutate === 'unversioned' ? fromSave({ ...saved, v: undefined }) : fromSave(saved);
    assert.ok(b, 'the save did not load');
    assert.deepEqual([b.day, b.blur, b.heart, b.vil, card(b)], [a.day, a.blur, a.heart, a.vil, card(a)]);
    while (!a.done) { const x = card(a).kind === 'news' ? 'n' : 'c'; act(a, x); act(b, x); }
    assert.deepEqual(garden(b), garden(a)); assert.equal(ending(b), ending(a));
  }
});
line('7. known bad: an unversioned, wrong-version or tampered save is refused, never half-loaded', () => {
  const a = newSeason(3); act(a, 'w');
  const ok = toSave(a);
  assert.equal(fromSave({ ...ok, v: undefined }), null);
  assert.equal(fromSave({ ...ok, v: 2 }), null);
  assert.equal(fromSave({ ...ok, acts: ['n'] }), null, 'a news act on a day card is not a legal save');
  assert.equal(fromSave({ ...ok, acts: [...ok.acts, ...Array(80).fill('w')] }), null, 'acts past the season end');
});
line('7. no restart inside a season: the sim has no undo, and a finished season takes no more acts', () => {
  const s = play('random', 11);
  assert.ok(s.done); assert.equal(act(s, 'w'), false); assert.equal(card(s), null);
});

// ---------------------------------------------------------------- words
const words = await import('./words.js').catch(() => null);
line('words: every key in both languages, courses at most eight words, every consequence line names {day}', () => {
  assert.ok(words, 'words.js did not load');
  for (const l of ['en', 'tr']) {
    const tb = words.tables[l];
    for (const d of DECK) for (const k of [d.id, `${d.id}.w`, `${d.id}.c`, `${d.id}.say`, `${d.id}.wall`]) assert.ok(tb[k], `${l} ${k}`);
    for (const [id, l2] of Object.entries(LATER)) {
      assert.ok(tb[`later.${id}`]?.includes('{day}'), `${l} later.${id} names no day`);
      if (l2.kind === 'ask') for (const s2 of ['w', 'c']) assert.ok(tb[`later.${id}.${s2}`], `${l} later.${id}.${s2}`);
    }
    for (const d of DECK) for (const s2 of ['w', 'c']) assert.ok(tb[`${d.id}.${s2}`].split(/\s+/).length <= 8, `${l} ${d.id}.${s2} is long`);
    assert.deepEqual(Object.keys(words.tables.en).filter(k => !(k in tb)), [], `${l} lacks keys`);
  }
  const all = JSON.stringify(words.tables).toLowerCase();
  for (const bad of ['good', 'evil', 'sin', 'heaven', 'hell', 'angel', 'devil', 'god', 'allah', 'cennet', 'cehennem', 'şeytan', 'melek', 'günah']) {
    assert.ok(!new RegExp(`\\b${bad}\\b`, 'u').test(all), `the words say "${bad}"`);
  }
});

console.log(`\n${passed} passed, ${failed} failed${mutate ? ` (mutation: ${mutate})` : ''}`);
process.exit(failed ? 1 : 0);
