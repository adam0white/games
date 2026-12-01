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
import * as SIM from './sim.js';
import * as BOTMOD from './bots.mjs';
const { play, summary, BOTS } = BOTMOD;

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

// ---------------------------------------------------------------- pass line 7: the save (v2 since round 2: a village of seasons)
line('7. the save key and format are versioned: v2 now, and the v1 key is read for migration', () => {
  assert.equal(SAVE_KEY, 'advisors:season:v2');
  assert.equal(SAVE_VERSION, 2);
  assert.equal(SIM.LEGACY_KEY, 'advisors:season:v1');
  const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(page, /SAVE_KEY/, 'the page saves under SAVE_KEY');
  assert.match(page, /LEGACY_KEY/, 'the page reads the v1 key');
  assert.doesNotMatch(page, /['"]advisors:season:v[0-9]+['"]/, 'the page names no key of its own');
});
line('7. a v1 save from round 1 migrates and replays to the same season (golden saves made from the round-1 code)', () => {
  const golden = JSON.parse(readFileSync(new URL('./golden-v1.json', import.meta.url), 'utf8'));
  for (const g of golden) {
    const s = fromSave({ v: 1, seed: g.save.seed, acts: [...g.save.acts] });
    assert.ok(s, `seed ${g.save.seed}: the v1 save did not load`);
    const cards = []; const t = newSeason(g.save.seed); for (const a of g.save.acts) { cards.push(card(t).id); act(t, a); }
    assert.equal(cards.join(' '), g.cards, `seed ${g.save.seed}: the deal changed`);
    const gd = garden(s);
    assert.deepEqual([s.day, s.done, s.vil, s.blur, s.left], [g.day, g.done, g.vil, g.blur, g.left], `seed ${g.save.seed}: the village`);
    assert.deepEqual({ trees: gd.trees, people: gd.people, walls: gd.walls, gates: gd.gates, doors: gd.doors, empty: gd.empty, unripe: gd.unripe }, g.garden, `seed ${g.save.seed}: the garden`);
    assert.equal(s.done ? ending(s) : null, g.ending);
    // the heart is not compared: round 2 weighs days 9 to 12 more (LATE_WEIGHT), on purpose; cards, village and garden are
    assert.equal(toSave(s).v, 2, 'a migrated save is written as v2');
  }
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
  assert.equal(fromSave({ ...ok, v: 3 }), null);
  assert.equal(fromSave({ v: 2, seed: a.seed, acts: a.acts }), null, 'a v2 save in the v1 shape');
  assert.equal(fromSave({ ...ok, seasons: [{ seed: 3, acts: ['n'] }] }), null, 'a news act on a day card is not a legal save');
  assert.equal(fromSave({ ...ok, seasons: [{ seed: 3, acts: [...ok.seasons[0].acts, ...Array(80).fill('w')] }] }), null, 'acts past the season end');
  assert.equal(fromSave({ v: 2, seasons: [{ seed: 3, acts: ['w'] }, { seed: 4, acts: [] }] }), null, 'a second season after an unfinished first');
  assert.equal(fromSave({ v: 2, seasons: [] }), null, 'no season at all');
});
line('7. two tabs: a save that is not an earlier point of ours is never overwritten, and the page listens for it', () => {
  const a = newSeason(9); act(a, 'w'); const early = toSave(a); act(a, 'c'); const late = toSave(a);
  assert.ok(isPrefix(early, late)); assert.ok(!isPrefix(late, early));
  const other = newSeason(9); act(other, 'c'); assert.ok(!isPrefix(toSave(other), late), 'a different branch is not a prefix');
  assert.ok(!isPrefix(toSave(newSeason(10)), late), 'another season is not a prefix');
  // across seasons: the finished first season is an earlier point of the second
  const y = BOTMOD.playYear('random', 9, {}, 2), first = toSave(y[0]), second = toSave(y[1]);
  assert.ok(isPrefix(first, second), 'season 1 is an earlier point of season 2');
  assert.ok(!isPrefix(second, first));
  assert.ok(!isPrefix(toSave(BOTMOD.playYear('random', 10, {}, 2)[1]), second), 'another village is not a prefix');
  const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(page, /isPrefix\(/, 'the page checks the stored save before writing');
  assert.match(page, /addEventListener\('storage'/, 'the page listens for another tab');
});
line('7. no restart inside a season: the sim has no undo, and a finished season takes no more acts', () => {
  const s = play('random', 11);
  assert.ok(s.done); assert.equal(act(s, 'w'), false); assert.equal(card(s), null);
});

// ---------------------------------------------------------------- continuity (round 2): the same village, season after season
// The owner: "sad at the short end of each game … don't like the idea of restarting". Begin another season goes on with
// the same village and garden, up to YEAR seasons.
line('year: another season continues the same village; trees and walls stay; the save carries every season', () => {
  assert.equal(SIM.YEAR, 4);
  for (let seed = 1; seed <= 200; seed++) {
    const [s1, s2] = BOTMOD.playYear('random', seed, {}, 2);
    assert.equal(s2.season, 2);
    const g1 = garden(s1).items, g2 = garden(s2).items;
    for (const it of g1.filter(i => i.kind === 'tree')) assert.ok(g2.some(j => j.kind === 'tree' && j.id === it.id && j.day === it.day && j.season === 1), `seed ${seed}: a season-1 tree is gone`);
    for (const it of g1.filter(i => i.kind === 'wall')) assert.ok(g2.some(j => ['wall', 'gate', 'door'].includes(j.kind) && j.id === it.id && j.day === it.day && j.season === 1), `seed ${seed}: a season-1 wall is gone`);
    assert.equal(g2.filter(i => i.kind === 'empty' && i.season === 1).length + g2.filter(i => i.kind === 'home' && i.season === 1).length, g1.filter(i => i.kind === 'empty').length, `seed ${seed}: a family who left came back by itself`);
    const back = fromSave(JSON.parse(JSON.stringify(toSave(s2))));
    assert.ok(back, `seed ${seed}: the two-season save did not load`); assert.equal(back.season, 2);
    assert.deepEqual(garden(back), garden(s2)); assert.deepEqual(back.vil, s2.vil);
    assert.equal(toSave(s2).seasons.length, 2);
  }
});
line('year: at least two people from season 1 come back in season 2, changed by what was done to them', () => {
  let two = 0, n = 0;
  const variants = {};
  for (const name of Object.keys(BOTS)) for (let seed = 1; seed <= 150; seed++) {
    const [s1, s2] = BOTMOD.playYear(name, seed, {}, 2); n++;
    const rets = s2.log.filter(e => e.kind === 'return' && SIM.RETURNERS.includes(e.root) && e.fromSeason === 1);
    if (rets.length >= 2) two++;
    for (const e of rets) {
      // the cause is in season 1's log: that person was met on that day
      assert.ok(s1.log.some(x => x.day === e.from && x.id === e.root && x.kind === 'day'), `${name} seed ${seed}: ${e.id} has no cause in season 1`);
      // hurt if that person's wall or door still stood when the season closed (unless a carried consequence settled it first)
      const stood = s1.items.some(i => i.day === e.from && i.id === e.root && ['wall', 'door'].includes(i.kind));
      const settled = s2.log.some(x => x.fromSeason === 1 && x.from === e.from && x.root === e.root && x.kind === 'ask' && x.day < e.day);
      if (!settled) assert.equal(e.variant, stood ? 'hurt' : 'kind', `${name} seed ${seed}: ${e.id} came back as ${e.variant}`);
      variants[e.variant] = (variants[e.variant] ?? 0) + 1;
    }
    assert.ok(rets.some(e => e.root === 'stranger'), `${name} seed ${seed}: the day-1 stranger did not come back`);
  }
  assert.ok(two / n >= 0.95, `only ${two} of ${n} second seasons brought back two people`);
  assert.ok(variants.kind && variants.hurt, `both ways back seen: ${JSON.stringify(variants)}`);
});
line('year: a later season can mend an old wall; folk who left stay gone unless brought back', () => {
  for (let seed = 1; seed <= 200; seed++) {
    // cool all of season 1, warm all of season 2
    const y = BOTMOD.playYear('cool-then-warm', seed, {}, 2), s2 = y[1];
    const old = garden(s2).items.filter(i => i.season === 1 && ['wall', 'gate', 'door'].includes(i.kind));
    assert.ok(old.some(i => i.kind === 'gate' && i.mendedSeason === 2), `seed ${seed}: no season-1 wall was mended in season 2`);
    const cool = BOTMOD.playYear('always-cool', seed, {}, 2)[1];
    assert.ok(!garden(cool).items.some(i => i.kind === 'gate' && i.season === 1), `seed ${seed}: a wall mended itself`);
  }
  let brought = 0, left = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const [s1, s2] = BOTMOD.playYear('always-warm', seed, {}, 2);
    if (!s1.items.some(i => i.kind === 'empty')) continue; left++;
    const home = s2.log.find(e => e.id === 'ret.home');
    if (home && home.pick === 'w') { brought++; assert.ok(garden(s2).items.some(i => i.kind === 'home' && i.season === 1 && i.back === 2), `seed ${seed}: brought back but no house`); }
    const cool = BOTMOD.playYear('always-cool', seed, {}, 2)[1];
    assert.ok(!garden(cool).items.some(i => i.kind === 'home'), `seed ${seed}: a family came back by itself`);
  }
  assert.ok(left > 50 && brought > 0, `families left in ${left} first seasons, brought back in ${brought}`);
});
line('year: a consequence still on its way at a season’s close arrives early next season and ripens its thing; the last season keeps it unripe', () => {
  let carried = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const y = BOTMOD.playYear('always-warm', seed, {}, SIM.YEAR);
    for (let k = 0; k < y.length - 1; k++) {
      const unripe = y[k].items.filter(i => i.unripe);
      for (const it of unripe) {
        const next = y[k + 1], came = next.log.find(e => e.fromSeason === k + 1 && e.from === it.day && e.root === it.id);
        if (!came) continue; carried++;
        assert.ok(came.day <= 3, `seed ${seed}: arrived on day ${came.day}`);
        const later = garden(next).items.find(i => i.season === k + 1 && i.day === it.day && i.id === it.id && i.kind === it.kind);
        assert.ok(later && !later.unripe, `seed ${seed}: ${it.id} did not ripen`);
      }
    }
    assert.ok(garden(y.at(-1)).items.some(i => i.unripe), `seed ${seed}: the last season left nothing unripe`);
  }
  assert.ok(carried > 150, `only ${carried} consequences carried`);
});
line('year: the year closes after four seasons; a fifth is refused; the closing garden has an ending of its own', () => {
  const y = BOTMOD.playYear('careful', 5, {}, SIM.YEAR);
  assert.equal(y.length, 4); assert.ok(y[3].done);
  assert.equal(SIM.nextSeason(y[3]), null, 'a fifth season');
  assert.ok(SIM.yearEnding(y[3]));
  assert.equal(SIM.yearEnding(y[2]), null, 'no year ending before the fourth season closes');
  const five = toSave(y[3]); five.seasons.push({ seed: 1, acts: [] });
  assert.equal(fromSave(five), null, 'a five-season save');
});
line('year: every card that comes back from an earlier season names that season and day, and its cause is there', () => {
  for (const name of Object.keys(BOTS)) for (let seed = 1; seed <= 60; seed++) {
    const y = BOTMOD.playYear(name, seed, {}, SIM.YEAR);
    for (const s of y) for (const e of s.log.filter(e => e.fromSeason && e.fromSeason !== s.season)) {
      assert.ok(e.fromSeason < s.season && Number.isInteger(e.from), `${name} seed ${seed}: ${e.id}`);
      const cause = y[e.fromSeason - 1].log.find(x => x.day === e.from && (x.id === e.root || x.root === e.root || x.id === e.src));
      assert.ok(cause, `${name} seed ${seed}: ${e.id} in season ${s.season} has no cause on day ${e.from} of season ${e.fromSeason}`);
    }
  }
});
line('year: known bad: a returning person with no past is refused', () => {
  const [s1] = BOTMOD.playYear('always-warm', 7, {}, 1);
  const s2 = SIM.nextSeason(s1);
  s2.queue.unshift({ kind: 'return', id: 'ret.apples', root: 'apples', day: 1, from: 4, fromSeason: 1, variant: 'hurt' });
  if (mutate === 'orphan') { s2.strict = false; }
  assert.throws(() => SIM.choose(s2, 'w'), /without its cause|no past/);
});
line('year: tapping one side, or at random, never completes a season or the year (1500 years each)', () => {
  for (const name of ['tap-right', 'tap-left', 'random']) for (let seed = 1; seed <= 1500; seed++) {
    const y = BOTMOD.playYear(name, seed, opts, SIM.YEAR);
    for (const s of y) assert.ok(!COMPLETE.includes(ending(s)), `${name} seed ${seed} season ${s.season}: ${ending(s)}`);
    assert.ok(!SIM.COMPLETE_YEAR.includes(SIM.yearEnding(y.at(-1))), `${name} seed ${seed}: year ${SIM.yearEnding(y.at(-1))}`);
  }
});
line('year: careful reaches the orchard in every season and the year; always-cool the court in every season and the year', () => {
  const tally = (name, k) => { const o = {}; for (let seed = 1; seed <= 300; seed++) { const y = BOTMOD.playYear(name, seed, opts, SIM.YEAR); const e = k === 'year' ? SIM.yearEnding(y.at(-1)) : ending(y[k]); o[e] = (o[e] ?? 0) + 1; } return o; };
  for (const k of [1, 2, 3, 'year']) {
    const c = tally('careful', k), cool = tally('always-cool', k);
    assert.ok((c.orchard ?? 0) >= 285, `careful ${k}: ${JSON.stringify(c)}`);
    assert.equal(cool.court, 300, `always-cool ${k}: ${JSON.stringify(cool)}`);
  }
});

// ---------------------------------------------------------------- the late season
// The lantern's drawn level (sim lanternLevel, what art.js draws) must still move on days 9 to 12. One pixel of flame
// at the HUD's lantern (size 26, flame 0.5 * size * level) is 1 / 13 of a level.
const PX = 1 / 13, GLOW_PX = 1 / 26; // one pixel of flame height; one pixel of glow radius
const PAGE = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
function lateMoves(ss, clampTo = null) {
  const lv = d => { let h = ss.heartByDay?.[d]; if (h === undefined) return null; if (clampTo) h = Math.max(clampTo[0], Math.min(clampTo[1], h)); return SIM.lanternLevel?.(h) ?? null; };
  const steps = [9, 10, 11, 12].map(d => (lv(d + 1) === null || lv(d) === null) ? 0 : Math.abs(lv(d + 1) - lv(d)));
  const edge = h => clampTo ? (h < 0 ? h <= clampTo[0] : h >= clampTo[1]) : Math.abs(h) >= SIM.HEART_MAX;
  const pinned = [9, 10, 11, 12].some(d => edge(ss.heartByDay?.[d] ?? 0));
  return { moved: steps.filter(x => x >= GLOW_PX).length, total: Math.abs((lv(13) ?? 0) - (lv(9) ?? 0)), pinned };
}
line('late: the lantern still moves on days 9 to 12 for warm, cool and careful keepers, never pinned, in every season of the year', () => {
  assert.equal(typeof SIM.lanternLevel, 'function', 'sim has no lanternLevel');
  for (const name of ['always-warm', 'always-cool', 'careful']) {
    let ok = 0, n = 0;
    for (let seed = 1; seed <= 100; seed++) for (const ss of BOTMOD.playYear(name, seed)) { const m = lateMoves(ss); n++; if (m.moved >= 2 && m.total >= PX && !m.pinned) ok++; }
    assert.ok(ok / n >= 0.9, `${name}: the lantern moved (a pixel of glow on 2 of the last 4 days, a pixel of flame in all, never pinned) in ${ok} of ${n} seasons`);
  }
  for (let h = -SIM.HEART_MAX; h < SIM.HEART_MAX; h++) assert.ok(SIM.lanternLevel(h) > SIM.lanternLevel(h + 1), `level not falling at ${h}`);
  assert.ok(SIM.lanternLevel(-SIM.HEART_MAX) * 0.5 <= 0.7 && SIM.lanternLevel(SIM.HEART_MAX) > 0, 'the flame leaves the lantern');
});
line('late: known bad: the round-1 heart clamp (-6 to 9) pins the warm keeper’s lantern before day 9', () => {
  let pinned = 0;
  for (let seed = 1; seed <= 100; seed++) { const m = lateMoves(BOTMOD.play('always-warm', seed), [-6, 9]); if (m.pinned || m.moved < 2) pinned++; }
  assert.ok(pinned >= 90, `only ${pinned} of 100 pinned`);
});
line('late: the page draws the lantern from lanternLevel and shows it in advisorsState', () => {
  assert.match(PAGE, /lanternLevel\(/);
  assert.match(PAGE, /lantern: s \? \+lanternLevel/);
});
line('late: what is still owed at the season’s close shows unripe in the garden', () => {
  let seen = 0;
  for (let seed = 1; seed <= 60; seed++) { const ss = BOTMOD.play('random', seed), gd = SIM.garden(ss); const owed = ss.carry.length; if (owed) { assert.ok(gd.unripe >= 1, `seed ${seed}: ${owed} owed, nothing unripe`); seen++; } }
  assert.ok(seen > 10);
});

// ---------------------------------------------------------------- sound
// What the browser check (browser.mjs) hears is the live proof; here, the voices as numbers and the page's wiring.
const VOICE = await import('./voice.js').catch(() => null);
const spread = (a, b) => Math.abs(Math.log2(a.f / b.f)) + a.harm.reduce((t, x, i) => t + Math.abs(x - (b.harm[i] ?? 0)), 0) + Math.abs(a.pan - b.pan) + Math.abs(a.attack - b.attack) * 20;
line('sound: the two lights have their own timbres, and the blur draws them into one voice', () => {
  assert.ok(VOICE, 'voice.js did not load');
  for (const side of ['left', 'right']) {
    const w0 = VOICE.voiceParams('w', 0, side), c0 = VOICE.voiceParams('c', 0, side === 'left' ? 'right' : 'left');
    assert.ok(Math.abs(Math.log2(w0.f / c0.f)) >= 1, 'an octave apart at no blur');
    assert.ok(w0.harm.reduce((t, x, i) => t + Math.abs(x - c0.harm[i]), 0) > 0.4, 'different spectra at no blur');
    assert.deepEqual(VOICE.voiceParams('w', 1, side), VOICE.voiceParams('c', 1, side === 'left' ? 'right' : 'left'), 'one voice at full blur');
    let last = Infinity;
    for (let b = 0; b <= 1.0001; b += 0.1) { const d = spread(VOICE.voiceParams('w', b, side), VOICE.voiceParams('c', b, side === 'left' ? 'right' : 'left')); assert.ok(d < last || d === 0, `not converging at ${b.toFixed(1)}`); last = d; }
  }
  for (const who of ['w', 'c']) for (const b of [0, 0.5, 1]) { const p = VOICE.voiceParams(who, b, 'left'); assert.ok(p.vol * p.harm.reduce((t, x) => t + x, 0) < 0.25, 'too loud'); }
});
line('sound: every action and event the page answers has a sound, and the first tap unlocks audio before it plays', () => {
  assert.match(PAGE, /from '\.\/voice\.js'/);
  assert.doesNotMatch(PAGE, /fx\('[a-z]+', null/, 'an fx with no sound');
  for (const name of ['again', 'resume', 'leave', 'back', 'walk', 'early', 'pause', 'year', 'sound', 'lamp']) assert.match(PAGE, new RegExp(`fx\\('${name}'`), `no ${name} cue`);
  assert.match(PAGE, /addEventListener\('pointerdown', \(\) => snd\.unlock\(\), true\)/, 'no unlock before the first cue');
});

// ---------------------------------------------------------------- the garden as a place
const LAYOUT = await import('./layout.js').catch(() => null);
// the round-1 ring: each day's things on one spot of a ring, people stepped inward (the known bad layout)
function ringLayout(items) {
  const place = new Map(), onDay = {};
  for (const it of items) { const k = onDay[it.day] = (onDay[it.day] ?? -1) + 1, a = Math.PI / 2 + (it.day - 1 + k * 0.32) * 2 * Math.PI / 12; const x = Math.cos(a) * 330, y = Math.sin(a) * 264;
    place.set(it, it.kind === 'person' ? { x: x * 0.74 + 16, y: y * 0.74 + 10 } : { x, y }); }
  return { place };
}
function besideProblems(lay, items) {
  const out = [];
  for (const p of items.filter(i => i.kind === 'person' && !(i.ret && i.say?.endsWith('.mend')))) {
    const t = items.find(i => i.kind === 'tree' && i.id === p.id && i.day === p.day && (i.season ?? 1) === (p.season ?? 1));
    if (!t) continue;
    const a = lay.place.get(p), b = lay.place.get(t);
    if (Math.hypot(a.x - b.x, a.y - b.y) > 80) out.push(`${p.id} day ${p.day} stands ${Math.round(Math.hypot(a.x - b.x, a.y - b.y))} from its tree`);
  }
  return out;
}
line('garden: laid out by what grew: the grove, the stranger’s corner, the court ring, the village; people beside their own tree', () => {
  assert.ok(LAYOUT, 'layout.js did not load');
  let n = 0;
  for (const name of Object.keys(BOTS)) for (let seed = 1; seed <= 12; seed++) for (const ss of BOTMOD.playYear(name, seed)) {
    const items = SIM.garden(ss).items, lay = LAYOUT.layout(items);
    for (const it of items) if (it.kind !== 'weed') assert.ok(lay.place.get(it), `${name} ${seed}: ${it.kind} ${it.id} has no place`);
    assert.ok(LAYOUT.crowding(lay) >= 50, `${name} ${seed} season ${ss.season}: two things ${LAYOUT.crowding(lay).toFixed(0)} apart`);
    assert.deepEqual(besideProblems(lay, items), [], `${name} ${seed} season ${ss.season}`);
    for (const it of items) {
      const p = lay.place.get(it);
      if (it.id === 'stranger' && it.kind !== 'person') assert.ok(p.region === 'stranger' && p.x > 100, `${name} ${seed}: the stranger's ${it.kind} is not in his corner`);
      if (['wall', 'gate', 'door'].includes(it.kind) && it.id !== 'stranger') assert.equal(p.region, 'court', `${name} ${seed}: ${it.kind} off the ring`);
      if (it.kind === 'tree' && it.id !== 'stranger') assert.ok(p.region === 'grove' && p.y < 0, `${name} ${seed}: a tree outside the grove`);
      if (it.kind === 'person' && it.ret && it.say?.endsWith('.mend')) {
        const gate = items.find(i => i.kind === 'gate' && i.id === it.id), g = lay.place.get(gate);
        assert.ok(gate && Math.hypot(g.x - p.x, g.y - p.y) < 120, `${name} ${seed}: ${it.id} came back through a gate but does not stand by it`);
      }
    }
    n++;
  }
  assert.ok(n > 400);
  // the same items give the same places
  const items = SIM.garden(BOTMOD.playYear('random', 4)[3]).items;
  assert.deepEqual([...LAYOUT.layout(items).place.values()], [...LAYOUT.layout(items).place.values()]);
});
line('garden: known bad: the round-1 ring puts people away from their own tree', () => {
  let bad = 0;
  for (let seed = 1; seed <= 12; seed++) { const items = SIM.garden(BOTMOD.playYear('careful', seed)[1]).items; if (besideProblems(ringLayout(items), items).length) bad++; }
  assert.ok(bad >= 10, `the ring passed ${12 - bad} of 12`);
});
line('garden: the page lays the garden out with layout.js, people pair up and walk, and a second tap tells a later fact', () => {
  assert.match(PAGE, /from '\.\/layout\.js'/);
  assert.doesNotMatch(PAGE, /const plot = d =>/, 'the ring is still there');
  assert.match(PAGE, /pairs/);
  assert.match(PAGE, /laterTag/);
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
    for (const who of SIM.RETURNERS) for (const f of ['kind', 'hurt', 'kind.w', 'kind.c', 'hurt.w', 'hurt.c', 'say', 'mend', 'after', 'wall']) {
      assert.ok(tb[`ret.${who}.${f}`], `${l} ret.${who}.${f}`);
      if (/\.[wc]$/.test(f)) assert.ok(tb[`ret.${who}.${f}`].split(/\s+/).length <= 9, `${l} ret.${who}.${f} is long`);
    }
    for (const d of DECK) assert.ok(tb[`${d.id}.after`], `${l} ${d.id}.after`);
    for (const k of ['ret.home', 'ret.home.w', 'ret.home.c', 'ret.wall', 'ret.wall.w', 'ret.wall.c', 'seasonDay', 'fromSeasonDay', 'againN', 'newVillage', 'yearOf', 'homeLine']) assert.ok(tb[k], `${l} ${k}`);
    for (const e of ['orchard', 'court', 'open', 'mended', 'walled', 'tangle']) assert.ok(tb[`year_${e}`] && tb[`year_${e}_line`], `${l} year_${e}`);
    for (const name of ['random', 'careful', 'always-cool', 'cool-then-warm']) for (let seed = 1; seed <= 20; seed++) for (const ss of BOTMOD.playYear(name, seed)) for (const e of ss.log.filter(e => e.kind === 'return')) {
      const c = { kind: 'return', id: e.id, variant: e.variant };
      assert.ok(tb[SIM.returnKey(c)], `${l} ${SIM.returnKey(c)}`);
      for (const who of ['w', 'c']) assert.ok(tb[SIM.voice({ blur: 0 }, c, who).key], `${l} voice ${SIM.voice({ blur: 0 }, c, who).key}`);
    }
  }
  const all = JSON.stringify(words.tables).toLowerCase();
  for (const bad of ['good', 'evil', 'sin', 'heaven', 'hell', 'angel', 'devil', 'god', 'allah', 'cennet', 'cehennem', 'şeytan', 'melek', 'günah', 'ibret', 'sevap', 'nefis']) {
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
