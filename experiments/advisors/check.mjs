// Node checks for Two Advisors: node experiments/advisors/check.mjs [--mutate=noblur|orphan|unversioned]
// Pass lines from DESIGN.md checked here: 3 (endings read what happened), 4 (blur), 5 (delayed consequences), 7 (save),
// plus the 2026-11-30 review fixes (dealt sides, honest blur, winter, gifts, two tabs, the reviewed words).
// Each line also proves it can fail: a known-bad season (blur removed, a consequence with no cause, an unversioned
// save) must be caught. With --mutate=... the whole check runs against that bad rule and must exit non-zero.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  newSeason, card, act, choose, ack, sides, voice, ending, garden, decisions, switches, turns, toSave, fromSave, isPrefix, winterOutcome,
  DECK, HARD, LATER, BY_ID, SAVE_KEY, SAVE_VERSION, COMPLETE, MASK_AT, WINTER, DAYS,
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
// always-cool (the cool light every time, wherever it stands) reaches full blur by day 6; always-warm stays at zero.
function blurProblems(o) {
  const out = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const cool = play('always-cool', seed, o), warm = play('always-warm', seed, o);
    if (!(cool.blurByDay[6] >= 1)) out.push(`seed ${seed}: always-cool blur on day 6 is ${cool.blurByDay[6]}`);
    if (warm.blurByDay.some(b => b !== undefined && b !== 0) || warm.blur !== 0) out.push(`seed ${seed}: always-warm blur moved`);
    if (out.length > 5) break;
  }
  return out;
}
line('4. always-cool reaches full blur by day 6; always-warm stays at zero', () => {
  const p = blurProblems(opts); assert.deepEqual(p, [], p.join('; '));
});
line('4. known bad: with the blur removed the blur line fails', () => {
  assert.ok(blurProblems({ blurStep: 0 }).length > 0, 'a season with no blur passed the blur line');
});
line('4. the warm shoulder is dealt per card from the seed, from day 1: both sides, about half each', () => {
  let right = 0, cards = 0, firstLeft = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const s = newSeason(seed, opts);
    if (sides(s).left === 'w') firstLeft++;
    while (!s.done) { const c = card(s); if (c.kind === 'day' || c.kind === 'ask') { cards++; if (sides(s).right === 'w') right++; } act(s, c.kind === 'news' || c.kind === 'winter' ? 'n' : 'w'); }
    assert.deepEqual(sides(newSeason(seed, opts)), sides(newSeason(seed, opts)), 'the same seed deals the same side');
  }
  assert.ok(right / cards > 0.4 && right / cards < 0.6, `warm on the right on ${right} of ${cards} cards`);
  assert.ok(firstLeft > 120 && firstLeft < 280, `day 1 warm on the left in ${firstLeft} of 400 seasons`);
});
line('4. honest blur: from mid blur the cool light borrows warm words and neither side shows what comes later', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const s = newSeason(seed, opts);
    while (!s.done) {
      const c = card(s);
      if (c.kind === 'day' || c.kind === 'ask') {
        const w = voice(s, c, 'w'), k = voice(s, c, 'c');
        if (s.blur >= MASK_AT) {
          assert.equal(w.later, false, 'warm later mark shown at blur'); assert.equal(k.later, false, 'cool later mark shown at blur');
          if (c.kind === 'day' && BY_ID[c.id].type === 'classic') { assert.equal(k.key, `${c.id}.c.mask`); assert.ok(k.excuse); }
        } else { assert.equal(w.later, true); assert.equal(k.later, true); assert.ok(!k.key.endsWith('.mask')); }
      }
      act(s, c.kind === 'news' || c.kind === 'winter' ? 'n' : (seed % 2 ? 'c' : (s.n % 3 ? 'c' : 'w')));
    }
  }
});

// ---------------------------------------------------------------- pass line 5: delayed consequences
line('5. every situation and every course is written: at least 14 situations, each day course schedules a consequence', () => {
  assert.ok(DECK.length >= 14, `only ${DECK.length} situations`);
  for (const d of DECK) for (const side of ['w', 'c']) assert.ok(d[side].later, `${d.id}.${side} schedules nothing`);
});
line('5. at least a third of each season’s days are hard (two defensible sides, or the warm light overreaching): every season deals them all', () => {
  assert.ok(HARD.length * 3 >= DAYS, `${HARD.length} hard cards in a ${DAYS}-day season`);
  assert.ok(DECK.some(d => d.type === 'dilemma') && DECK.some(d => d.type === 'over'));
  for (let seed = 1; seed <= 300; seed++) { const s = newSeason(seed, opts); for (const id of HARD) assert.ok(s.deck.includes(id), `seed ${seed} lacks ${id}`); }
});
line('5. at least half of the day-1 to day-8 choices schedule a later event that arrives, for every bot', () => {
  for (const name of Object.keys(BOTS)) {
    let made = 0, scheduled = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const s = play(name, seed, opts);
      for (const e of decisions(s).filter(e => e.day <= 8)) {
        made++;
        if (s.log.some(x => x.from === e.day && LATER[x.id] && laterOf(e)?.id === x.id)) scheduled++;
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
      if (c.kind === 'news' || c.kind === 'ask') {
        assert.ok(Number.isInteger(c.from) && c.from >= 1 && c.from < c.day, `${c.id} has no source day`);
        const cause = s.log.find(e => e.day === c.from && laterOf(e)?.id === c.id);
        assert.ok(cause, `${c.id} on day ${c.day} has no cause on day ${c.from}`);
        assert.ok(c.day - c.from >= 1 && c.day - c.from <= 6, `${c.id} arrives ${c.day - c.from} days later`);
      }
      if (c.kind === 'news' || c.kind === 'winter') { ack(s); continue; }
      let p = r(s, c, () => 0.3); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right;
      choose(s, p);
    }
  }
});
line('5. known bad: a consequence with no cause is refused', () => {
  const s = newSeason(7, opts);
  for (let i = 0; i < 3; i++) act(s, ['news', 'winter'].includes(card(s).kind) ? 'n' : 'w'); // care only: no scale.c can exist
  s.pending.push({ at: s.day + 1, id: 'scale.c', from: 1, src: 'scale', side: 'c' });
  const forge = () => { let c; while (!s.done && (c = card(s))) act(s, c.kind === 'news' || c.kind === 'winter' ? 'n' : 'w'); };
  if (mutate === 'orphan') { s.strict = false; forge(); assert.fail('the orphan consequence was let through (mutation)'); }
  assert.throws(forge, /without its cause/);
});

// ---------------------------------------------------------------- pass line 3: the endings read what happened
line('3. a careful reader reaches the orchard, with or without accepting gifts; following the warm light blindly does not', () => {
  const by = Object.fromEntries(['careful', 'careful-gifts', 'always-warm', 'always-cool', 'repent', 'alternate'].map(n => [n, summary(n, SEEDS, opts)]));
  for (const n of ['careful', 'careful-gifts']) assert.ok((by[n].endings.orchard ?? 0) >= SEEDS * 0.95, `${n}: ${JSON.stringify(by[n].endings)}`);
  const w = by['always-warm'].endings;
  assert.ok((w.orchard ?? 0) < SEEDS / 2 && (w.orchard ?? 0) + (w.open ?? 0) >= SEEDS * 0.95, `always-warm: ${JSON.stringify(w)}`);
  assert.equal(by['always-cool'].endings.court, SEEDS, `always-cool: ${JSON.stringify(by['always-cool'].endings)}`);
  assert.equal(by.repent.endings.mended, SEEDS, `repent: ${JSON.stringify(by.repent.endings)}`);
  for (let seed = 1; seed <= SEEDS; seed++) assert.ok(garden(play('repent', seed, opts)).gates >= 1, `repent seed ${seed}: no wall turned to a gate`);
  for (const e of COMPLETE) assert.ok(!by.alternate.endings[e], `alternate reached the ${e}`);
});
line('3. tapping one side of the screen, or at random, never reaches a complete garden over 5000 seasons', () => {
  for (const name of ['tap-right', 'tap-left', 'random']) for (let seed = 1; seed <= 5000; seed++) assert.ok(!COMPLETE.includes(ending(play(name, seed, opts))), `${name} seed ${seed}`);
});
line('3. accepting thanks is not wavering: gifts move neither the lights nor the heart’s turns', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const a = play('careful', seed, opts), b = play('careful-gifts', seed, opts);
    assert.equal(switches(b), 0); assert.equal(b.blur, 0); assert.equal(b.heart, a.heart, `seed ${seed}: heart`);
    assert.deepEqual(turns(b).map(t => t.dir), turns(a).map(t => t.dir), `seed ${seed}: a gift counted as a turn`);
  }
});
line('3. winter: the store feeds the village, coins buy what is short, and when both run out families leave', () => {
  const s = newSeason(5, opts);
  while (s.day < WINTER) act(s, ['news', 'winter'].includes(card(s).kind) ? 'n' : 'w');
  assert.equal(card(s).kind, 'winter');
  s.vil.grain = 1; s.vil.coins = 2; s.vil.folk = 24;
  const w = winterOutcome(s); assert.deepEqual([w.eat, w.fromStore, w.bought, w.families], [3, 1, 1, 1]);
  const left = s.left; ack(s); assert.equal(s.left, left + 1); assert.equal(s.vil.grain, 0); assert.equal(s.vil.coins, 0);
  assert.ok(s.items.some(i => i.kind === 'empty' && i.id === 'winter'), 'an empty place in the garden');
  assert.ok(summary('always-warm', 200, opts).left > summary('careful', 200, opts).left, 'the overreach costs nothing in winter');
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
    while (!a.done && a.day <= cut) act(a, ['news', 'winter'].includes(card(a).kind) ? 'n' : (a.n % 3 ? 'w' : 'c'));
    const saved = JSON.parse(JSON.stringify(toSave(a)));
    const b = mutate === 'unversioned' ? fromSave({ ...saved, v: undefined }) : fromSave(saved);
    assert.ok(b, 'the save did not load');
    assert.deepEqual([b.day, b.blur, b.heart, b.vil, b.left, card(b)], [a.day, a.blur, a.heart, a.vil, a.left, card(a)]);
    while (!a.done) { const x = ['news', 'winter'].includes(card(a).kind) ? 'n' : 'c'; act(a, x); act(b, x); }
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
line('7. two tabs: a save that is not an earlier point of ours is never overwritten, and the page listens for it', () => {
  const a = newSeason(9); act(a, 'w'); const early = toSave(a); act(a, 'c'); const late = toSave(a);
  assert.ok(isPrefix(early, late)); assert.ok(!isPrefix(late, early));
  const other = newSeason(9); act(other, 'c'); assert.ok(!isPrefix(toSave(other), late), 'a different branch is not a prefix');
  assert.ok(!isPrefix(toSave(newSeason(10)), late), 'another season is not a prefix');
  const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(page, /isPrefix\(/, 'the page checks the stored save before writing');
  assert.match(page, /addEventListener\('storage'/, 'the page listens for another tab');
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
    for (const d of DECK) {
      for (const k of [d.id, `${d.id}.w`, `${d.id}.c`]) assert.ok(tb[k], `${l} ${k}`);
      if (d.type === 'classic') for (const k of [`${d.id}.say`, `${d.id}.wall`, `${d.id}.c.mask`]) assert.ok(tb[k], `${l} ${k}`);
      else for (const k of [`${d.id}.say.w`, `${d.id}.say.c`, `${d.id}.gone`]) assert.ok(tb[k], `${l} ${k}`);
      if (d.type === 'dilemma') assert.ok(tb[`${d.id}.say.u`], `${l} ${d.id}.say.u`);
    }
    for (const k of ['winter_ok', 'winter_buy', 'winter_short', 'winter.gone']) assert.ok(tb[k], `${l} ${k}`);
    for (const [id, l2] of Object.entries(LATER)) {
      assert.ok(tb[`later.${id}`]?.includes('{day}'), `${l} later.${id} names no day`);
      if (l2.kind === 'ask') for (const s2 of ['w', 'c']) assert.ok(tb[`later.${id}.${s2}`], `${l} later.${id}.${s2}`);
    }
    for (const d of DECK) for (const k of [`${d.id}.w`, `${d.id}.c`, `${d.id}.c.mask`]) if (tb[k]) assert.ok(tb[k].split(/\s+/).length <= 9, `${l} ${k} is long`);
    assert.deepEqual(Object.keys(words.tables.en).filter(k => !(k in tb)), [], `${l} lacks keys`);
  }
  const all = JSON.stringify(words.tables).toLowerCase();
  for (const bad of ['good', 'evil', 'sin', 'heaven', 'hell', 'angel', 'devil', 'god', 'allah', 'cennet', 'cehennem', 'şeytan', 'melek', 'günah', 'ibret']) {
    assert.ok(!new RegExp(`\\b${bad}\\b`, 'u').test(all), `the words say "${bad}"`);
  }
});
line('words: the review’s lines, word for word (cool voice tempting, walls name objects, Turkish fixes)', () => {
  const en = words.tables.en, tr = words.tables.tr;
  const want = {
    'en:later.fire.c.c': 'Send a blanket. You have done enough.', 'tr:later.fire.c.c': 'Bir battaniye yolla. Yeterince yaptın.',
    'en:apples.c': 'Shame him at market. That stops thieves.', 'tr:apples.c': 'Onu pazarda rezil et. Hırsızlık biter.',
    'en:apples.wall': 'A boy shamed at market.', 'tr:apples.wall': 'Pazarda rezil edilen bir oğlan.',
    'en:barn.c': 'Stay dry. His buyers will come to you.', 'tr:barn.c': 'Uzak dur. Müşterileri sana gelir.',
    'en:quarrel.wall': 'A quarrel judged for kin.', 'tr:quarrel.wall': 'Akraba için verilen bir karar.',
    'en:barn.wall': 'Smoke across the river.', 'tr:barn.wall': 'Nehrin ötesinde duman.',
    'en:doorLine': 'This door closed on day {n}.', 'tr:doorLine': 'Bu kapı {n}. gün kapandı.',
    'en:gateLine': 'On day {n} you went back and mended it.', 'tr:gateLine': '{n}. gün dönüp onardın.',
    'tr:heart_light': 'Gönlün ferah', 'tr:heart_calm': 'Gönlün sakin', 'tr:heart_uneasy': 'Gönlün huzursuz', 'tr:heart_heavy': 'Gönlün ağır',
    'tr:end_tangle': 'Kendiliğinden büyümüş bir bahçe',
    'tr:toy': 'Kuyu başında bir çocuğun tahta kuşunu buldun.', 'tr:toy.c': 'Sende kalsın. İşçiliği güzel.', 'tr:well': 'Kuyunun suyu azaldı.',
    'tr:later.well.c.c': 'Ona kuyunun herkes için azaldığını söyle.', 'tr:barn.w': 'Kovaları kap, kayıkla karşıya geç.',
    'tr:debt.say': 'Çuvalları istemedin. Hiç unutmadım.', 'tr:quarrel.say': 'Karşında akraban vardı, yine de adil davrandın.',
    'en:later.clay.c.c': 'Tell him the clay is sold.', 'tr:later.clay.c.c': 'Kil satıldı de.',
    'en:fence.c': 'Shift it a stride his way, at night.', 'tr:fence.c': 'Gece çiti bir adım onun tarafına kaydır.',
  };
  for (const [k, v] of Object.entries(want)) { const [l, key] = k.split(':'); assert.equal(words.tables[l][key], v, k); }
  for (const [k, v] of Object.entries({ 'tr:later.toy.c': 'her akşam kuyu başında bir şey arıyor', 'tr:end_orchard_line': 'Tanıştığın insanlar', 'tr:later.debt.c': 'dokuma tezgâhını', 'tr:later.barn.w': 'bir çuval tahılla sana geldi', 'tr:later.stranger.w.w': 'köşesini ödünç ver', 'tr:later.flock.c.w': 'aldığın fiyata', 'en:clay': 'clay from your riverbank' })) {
    const [l, key] = k.split(':'); assert.ok(words.tables[l][key]?.includes(v), `${k} should say "${v}": ${words.tables[l][key]}`);
  }
  for (const [k, v] of Object.entries(tr)) assert.ok(!/\{day\}\. günün /.test(v), `tr ${k} keeps the "{day}. günün" pattern: ${v}`);
  for (const k of ['later.well.c.c', 'later.quarrel.c.c']) assert.ok(!/shutter|wave her off/i.test(en[k]), `en ${k} still dismisses: ${en[k]}`);
  assert.ok(!/gate/i.test(en.end_orchard_line) && !/kapı/i.test(tr.end_orchard_line), 'the orchard line speaks of gates it may not have');
});

console.log(`\n${passed} passed, ${failed} failed${mutate ? ` (mutation: ${mutate})` : ''}`);
process.exit(failed ? 1 : 0);
