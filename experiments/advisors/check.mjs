// Node checks for Two Advisors: node experiments/advisors/check.mjs [--mutate=noblur|orphan|unversioned|forgive|widow|colourmarks|restartmain|fruitxy] [--only=<part of a line's name>]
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
const only = (process.argv.find(a => a.startsWith('--only=')) ?? '').slice(7);
function line(name, fn) {
  if (only && !name.includes(only)) return;
  const t0 = Date.now();
  try { fn(); passed++; console.log(`ok   ${name}${Date.now() - t0 > 5000 ? ` (${Math.round((Date.now() - t0) / 1000)} s)` : ''}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}`); }
}
// The rules under test. A mutation swaps in a known-bad rule.
const opts = mutate === 'noblur' ? { blurStep: 0 } : {};
// One step of play: read a single-option card, or take the course asked for if the village can pay it (else the
// other side, else the third course), as the bots do.
const move = (s, x) => act(s, SIM.DECIDE.has(card(s).kind) ? BOTMOD.legal(s, x) : 'n');

// ---------------------------------------------------------------- pass line 4: the blur
// always-cool (the cool light every time, wherever it stands) reaches full blur by day 6; always-warm stays at zero.
function blurProblems(o) {
  const out = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const cool = play('always-cool', seed, o);
    if (!(cool.blurByDay[6] >= 1)) out.push(`seed ${seed}: always-cool blur on day 6 is ${cool.blurByDay[6]}`);
    // always-warm takes the sun whenever the village can pay it; only a day it could not (and fell to the moon) may
    // raise the blur the blur (and the sun's courses after it may bring it back down)
    let was = 0, fell = false;
    drive(SIM.newSeason(seed, o), BOTS['always-warm'], null, (w, c, p) => {
      fell ||= p === 'c';
      if ((w.blur > was && p !== 'c' || w.blur !== was && !fell) && out.length < 6) out.push(`seed ${seed}: always-warm blur moved on ${c.id}.${p}`);
      was = w.blur;
    });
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
      move(s, seed % 2 ? 'c' : (s.n % 3 ? 'c' : 'w'));
    }
  }
});

// ---------------------------------------------------------------- pass line 5: delayed consequences
line('5. every situation and every course is written: at least 14 situations, each day course schedules a consequence', () => {
  assert.ok(DECK.length >= 14, `only ${DECK.length} situations`);
  for (const d of DECK) for (const side of ['w', 'c']) assert.ok(d[side].later, `${d.id}.${side} schedules nothing`);
});
line('5. rules 2 (saves from rounds 1 and 2) still deal all five old hard cards every season; rules 3 deals two or three (r3 4)', () => {
  assert.ok(DECK.some(d => d.type === 'dilemma') && DECK.some(d => d.type === 'over'));
  for (let seed = 1; seed <= 300; seed++) { const s = newSeason(seed, { ...opts, r: 2 }); for (const id of SIM.HARD_OLD) assert.ok(s.deck.includes(id), `seed ${seed} lacks ${id}`); }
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
      if (!SIM.DECIDE.has(c.kind)) { ack(s); continue; }
      let p = r(s, c, () => 0.3); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right;
      choose(s, BOTMOD.legal(s, p));
    }
  }
});
line('5. known bad: a consequence with no cause is refused', () => {
  const s = newSeason(7, opts);
  for (let i = 0; i < 3; i++) move(s, 'w'); // care only: no scale.c can exist
  s.pending.push({ at: s.day + 1, id: 'scale.c', from: 1, src: 'scale', side: 'c' });
  const forge = () => { while (!s.done && card(s)) move(s, 'w'); };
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
  // repent: the moon until day 6, then the sun. With real costs a late wall can stay unmended (tangle), so 90%.
  assert.ok((by.repent.endings.mended ?? 0) >= SEEDS * 0.9, `repent: ${JSON.stringify(by.repent.endings)}`);
  for (let seed = 1; seed <= SEEDS; seed++) { const r = play('repent', seed, opts); if (ending(r) === 'mended') assert.ok(garden(r).gates >= 1, `repent seed ${seed}: mended with no wall turned to a gate`); }
  for (const e of COMPLETE) assert.ok(!by.alternate.endings[e], `alternate reached the ${e}`);
});
line('3. tapping one side of the screen, or at random, almost never reaches a complete garden: 30000 seasons each (F24)', () => {
  // F24: a random tapper can draw a coherent run of legal choices, so "never" is a rate. Random and tap-left: at most
  // 1 in 5000 (seed 8769 is a legal random orchard under rules 3; 25679 was one under rules 2). tap-right is the sun
  // every time; a sun course the village cannot pay falls to the moon and now and then dodges the season's trap: under 1%.
  const N = 30000, cap = { 'tap-right': N / 100, 'tap-left': N / 5000, random: N / 5000 };
  for (const name of Object.keys(cap)) {
    let n = 0;
    for (let seed = 1; seed <= N; seed++) if (COMPLETE.includes(ending(play(name, seed, opts)))) n++;
    assert.ok(n <= cap[name], `${name}: ${n} complete gardens in ${N}`);
  }
  assert.ok(COMPLETE.includes(ending(play('random', 8769, opts))), 'the known random orchard (seed 8769) is still legal play, so the rate is what is checked');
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
  while (card(s).kind !== 'winter') move(s, 'w');
  // rules 3: two missing sacks send one family (one missing is a hungry day, r3 2)
  s.vil.grain = 0; s.vil.coins = 2; s.vil.folk = 24;
  const w = winterOutcome(s); assert.deepEqual([w.eat, w.fromStore, w.bought, w.missing, w.families], [3, 0, 1, 2, 1]);
  const left = s.left; ack(s); assert.equal(s.left, left + 1); assert.equal(s.vil.grain, 0); assert.equal(s.vil.coins, 0);
  assert.ok(s.items.some(i => i.kind === 'empty' && i.id === 'winter'), 'an empty place in the garden');
  assert.ok(summary('always-warm', 200, opts).left > summary('careful', 200, opts).left, 'the overreach costs nothing in winter');
});

// ---------------------------------------------------------------- pass line 7: the save (v2 since round 2: a village of seasons)
line('7. the save key and format are versioned: v3 now, and the v2 and v1 keys are read for migration', () => {
  assert.equal(SAVE_KEY, 'advisors:season:v3');
  assert.equal(SAVE_VERSION, 3);
  assert.equal(SIM.LEGACY_KEY, 'advisors:season:v1');
  assert.deepEqual(SIM.OLD_KEYS, ['advisors:season:v2', 'advisors:season:v1']);
  const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(page, /SAVE_KEY/, 'the page saves under SAVE_KEY');
  assert.match(page, /OLD_KEYS/, 'the page reads the v2 and v1 keys');
  assert.doesNotMatch(page, /['"]advisors:season:v[0-9]+['"]/, 'the page names no key of its own');
});
line('7. a v1 save from round 1 migrates and replays to the same season (golden saves made from the round-1 code)', () => {
  const golden = JSON.parse(readFileSync(new URL('./golden-v1.json', import.meta.url), 'utf8'));
  for (const g of golden) {
    const s = fromSave({ v: 1, seed: g.save.seed, acts: [...g.save.acts] });
    assert.ok(s, `seed ${g.save.seed}: the v1 save did not load`);
    const cards = []; const t = newSeason(g.save.seed, { r: 2 }); for (const a of g.save.acts) { cards.push(card(t).id); act(t, a); }
    assert.equal(cards.join(' '), g.cards, `seed ${g.save.seed}: the deal changed`);
    const gd = garden(s);
    assert.deepEqual([s.day, s.done, s.vil, s.blur], [g.day, g.done, g.vil, g.blur], `seed ${g.save.seed}: the village`);
    assert.deepEqual({ trees: gd.trees, people: gd.people, walls: gd.walls, gates: gd.gates, doors: gd.doors, unripe: gd.unripe }, (({ empty, ...rest }) => rest)(g.garden), `seed ${g.save.seed}: the garden`);
    // F7: round 2 took a family's folk on a shut door or an overreach without counting a departure. The folk are the
    // same; the departures counted (and their empty homes) can only go up, and now agree.
    assert.ok(s.left >= g.left && gd.empty === s.left - (g.left - g.garden.empty), `seed ${g.save.seed}: left ${s.left} (was ${g.left}), empty ${gd.empty}`);
    assert.equal(s.done ? ending(s) : null, g.ending);
    // the heart is not compared: round 2 weighs days 9 to 12 more (LATE_WEIGHT), on purpose; cards, village and garden are
    assert.equal(toSave(s).v, 3, 'a migrated save is written as v3'); assert.equal(toSave(s).seasons[0].r, 2, 'under its old rules');
  }
});
line('7. a season saved mid-way comes back exactly, and goes on the same', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const a = newSeason(seed), cut = 3 + (seed % 9);
    while (!a.done && a.day <= cut) move(a, a.n % 3 ? 'w' : 'c');
    const saved = JSON.parse(JSON.stringify(toSave(a)));
    const b = mutate === 'unversioned' ? fromSave({ ...saved, v: undefined }) : fromSave(saved);
    assert.ok(b, 'the save did not load');
    assert.deepEqual([b.day, b.blur, b.heart, b.vil, b.left, card(b)], [a.day, a.blur, a.heart, a.vil, a.left, card(a)]);
    while (!a.done) { const x = SIM.DECIDE.has(card(a).kind) ? BOTMOD.legal(a, 'c') : 'n'; act(a, x); act(b, x); }
    assert.deepEqual(garden(b), garden(a)); assert.equal(ending(b), ending(a));
  }
});
line('7. known bad: an unversioned, wrong-version or tampered save is refused, never half-loaded', () => {
  const a = newSeason(3); act(a, 'w');
  const ok = toSave(a);
  assert.equal(fromSave({ ...ok, v: undefined }), null);
  assert.equal(fromSave({ ...ok, v: 4 }), null);
  assert.equal(fromSave({ v: 2, seed: a.seed, acts: a.acts }), null, 'a v2 save in the v1 shape');
  assert.equal(fromSave({ ...ok, seasons: [{ seed: 3, acts: ['n'] }] }), null, 'a news act on a day card is not a legal save');
  assert.equal(fromSave({ ...ok, seasons: [{ seed: 3, acts: [...ok.seasons[0].acts, ...Array(80).fill('w')] }] }), null, 'acts past the season end');
  assert.equal(fromSave({ v: 3, seasons: [{ seed: 3, acts: ['w'], r: 3 }, { seed: 4, acts: [], r: 3 }] }), null, 'a second season after an unfinished first');
  assert.equal(fromSave({ v: 3, seasons: [] }), null, 'no season at all');
  assert.equal(fromSave({ v: 3, seasons: [{ seed: 3, acts: [], r: 5 }] }), null, 'rules that do not exist');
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
  // round 3 (Astra F2): stricter than a prefix: the stored save must be exactly the one this tab last read or wrote
  assert.match(page, /sameSave\(stored, known\)/, 'the page checks the stored save before writing');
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
    const rets = s2.log.filter(e => e.kind === 'return' && e.id === `ret.${e.root}` && SIM.RETURNERS_NOW.includes(e.root) && e.fromSeason === 1);
    if (rets.length >= 2) two++;
    for (const e of rets) {
      // the cause is in season 1's log: that person was met on that day
      assert.ok(s1.log.some(x => x.day === e.from && x.id === e.root && x.kind === 'day'), `${name} seed ${seed}: ${e.id} has no cause in season 1`);
      // hurt if that person's wall or door still stood when the season closed (unless a carried consequence settled it first)
      const stood = s1.items.some(i => i.day === e.from && i.id === e.root && ['wall', 'door'].includes(i.kind));
      // (F1: the return reads the village as it stands that morning, after any follow-up read before it)
      const settled = s2.log.some((x, i) => x.fromSeason === 1 && x.from === e.from && x.root === e.root && x.kind === 'ask' && i < s2.log.indexOf(e));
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
        // a wall mended by its follow-up is the same thing, now a gate
        const later = garden(next).items.find(i => i.season === k + 1 && i.day === it.day && i.id === it.id && (i.kind === it.kind || it.kind === 'wall' && i.kind === 'gate'));
        assert.ok(later && !later.unripe, `seed ${seed}: ${it.id} did not ripen`);
      }
    }
    assert.ok(garden(y.at(-1)).items.some(i => i.unripe), `seed ${seed}: the last season left nothing unripe`);
  }
  assert.ok(carried > 150, `only ${carried} consequences carried`);
});
line('year: a year closes after four seasons with an ending of its own; the village goes on into year two; a ninth season is refused', () => {
  const y = BOTMOD.playYear('careful', 5, {}, SIM.SEASONS);
  assert.equal(y.length, 8); assert.ok(y[3].done && y[7].done);
  assert.ok(SIM.nextSeason(y[3]), 'year two');
  assert.equal(SIM.nextSeason(y[7]), null, 'a ninth season');
  assert.ok(SIM.yearEnding(y[3]) && SIM.yearEnding(y[7]));
  assert.equal(SIM.yearEnding(y[2]), null, 'no year ending before the fourth season closes');
  const nine = toSave(y[7]); nine.seasons.push({ seed: 1, acts: [], r: 3 });
  assert.equal(fromSave(nine), null, 'a nine-season save');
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
line('year: tapping one side, or at random, almost never completes a season or the year (1500 years each)', () => {
  const N = 1500, cap = { 'tap-right': N * SIM.YEAR / 100, 'tap-left': 1, random: 1 };
  for (const name of Object.keys(cap)) {
    let seasons = 0, years = 0;
    for (let seed = 1; seed <= N; seed++) {
      const y = BOTMOD.playYear(name, seed, opts, SIM.YEAR);
      seasons += y.filter(s => COMPLETE.includes(ending(s))).length;
      if (SIM.COMPLETE_YEAR.includes(SIM.yearEnding(y.at(-1)))) years++;
    }
    assert.ok(seasons <= cap[name] && years === 0, `${name}: ${seasons} complete seasons, ${years} complete years`);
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
  // the last four days under the season's rules: 9 to 12 (rules 2), 13 to 16 (rules 3)
  const D = SIM.daysOf(ss), last = [D - 3, D - 2, D - 1, D];
  const steps = last.map(d => (lv(d + 1) === null || lv(d) === null) ? 0 : Math.abs(lv(d + 1) - lv(d)));
  const edge = h => clampTo ? (h < 0 ? h <= clampTo[0] : h >= clampTo[1]) : Math.abs(h) >= SIM.HEART_MAX;
  const pinned = last.some(d => edge(ss.heartByDay?.[d] ?? 0));
  return { moved: steps.filter(x => x >= GLOW_PX).length, total: Math.abs((lv(D + 1) ?? 0) - (lv(D - 3) ?? 0)), pinned };
}
line('late: the lantern still moves on the last four days (13 to 16) for warm, cool and careful keepers, never pinned, in every season of the year', () => {
  assert.equal(typeof SIM.lanternLevel, 'function', 'sim has no lanternLevel');
  for (const name of ['always-warm', 'always-cool', 'careful']) {
    let ok = 0, n = 0;
    for (let seed = 1; seed <= 100; seed++) for (const ss of BOTMOD.playYear(name, seed)) { const m = lateMoves(ss); n++; if (m.moved >= 2 && m.total >= PX && !m.pinned) ok++; }
    assert.ok(ok / n >= 0.9, `${name}: the lantern moved (a pixel of glow on 2 of the last 4 days, a pixel of flame in all, never pinned) in ${ok} of ${n} seasons`);
  }
  for (let h = -SIM.HEART_MAX; h < SIM.HEART_MAX; h++) assert.ok(SIM.lanternLevel(h) > SIM.lanternLevel(h + 1), `level not falling at ${h}`);
  assert.ok(SIM.lanternLevel(-SIM.HEART_MAX) * 0.5 <= 0.7 && SIM.lanternLevel(SIM.HEART_MAX) > 0, 'the flame leaves the lantern');
});
line('late: known bad: the round-1 heart clamp (-6 to 9) pins the warm keeper’s lantern before the last four days', () => {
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
        // one of that person's gates (a wall can be mended in more than one season)
        const near = items.filter(i => i.kind === 'gate' && i.id === it.id).map(g => lay.place.get(g)).some(g => Math.hypot(g.x - p.x, g.y - p.y) < 120);
        assert.ok(near, `${name} ${seed}: ${it.id} came back through a gate but does not stand by it`);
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
line('words: every Later mark resolves in both languages, including a sized departure', () => {
  const marks = Object.values(LATER).map(later => SIM.laterMark({ later }));
  marks.push({ kind: 'cost', size: 'large' }); // reserved label, no such cost in this deck yet
  for (const lang of ['en', 'tr']) {
    words.setLang(lang);
    const table = words.tables[lang], seen = new Set();
    for (const mark of marks) {
      const key = 'later_' + mark.kind + (['gain', 'cost'].includes(mark.kind) ? '_' + mark.size : '');
      assert.ok(table[key], lang + ' ' + key);
      const label = words.laterText(mark);
      assert.equal(label, table[key]);
      assert.doesNotMatch(label, /later_/);
      seen.add(key);
    }
    assert.deepEqual(seen, new Set(Object.keys(table).filter(k => k.startsWith('later_'))));
  }
  words.setLang('en');
});

line('words: a carried drawing, a returning shepherd and a returning widow refer to the right season', () => {
  const summer = BOTMOD.playYear('careful', 4, {}, 2)[1], autumn = BOTMOD.playYear('always-warm', 46, {}, 3)[2];
  const gifts = summer.log.filter(e => e.id === 'toy.w');
  assert.deepEqual(gifts.map(e => [e.day, e.fromSeason ?? summer.season, e.from]), [[3, 1, 16], [12, 2, 9]]);
  for (const lang of ['en', 'tr']) {
    words.setLang(lang);
    const lines = gifts.map(e => words.storyLine(summer, e, 'later.toy.w', { day: e.from }));
    assert.equal(lines[0], words.t('fromSeason', { s: 1, line: words.t('later.toy.w', { day: 16 }) }));
    assert.equal(lines[1], words.t('later.toy.w.again', { day: 9 }));
    assert.equal(words.storyLine(summer, summer.log.find(e => e.id === 'toy'), 'toy'), words.t('toy.again'));
    for (const [s, root] of [[summer, 'flock'], [autumn, 'debt']]) {
      const back = s.log.find(e => e.id === 'ret.' + root), next = s.log.find(e => e.id === root);
      assert.ok(s.log.indexOf(back) < s.log.indexOf(next));
      assert.equal(back.fromSeason, 1);
      assert.equal(back.variant, 'kind');
      const key = SIM.returnKey(back);
      assert.equal(words.storyLine(s, back, key), words.t('fromSeason', { s: 1, line: words.t(key) }));
      assert.equal(words.storyLine(s, next, root), words.t(root + '.again'));
    }
  }
  words.setLang('en');
});

line('words: every key in both languages, courses at most eight words, every consequence line names {day}', () => {
  assert.ok(words, 'words.js did not load');
  for (const l of ['en', 'tr']) {
    const tb = words.tables[l];
    for (const d of DECK) {
      for (const k of [d.id, `${d.id}.w`, `${d.id}.c`]) assert.ok(tb[k], `${l} ${k}`);
      if (d.type === 'classic') for (const k of [`${d.id}.say`, `${d.id}.wall`, `${d.id}.c.mask`]) assert.ok(tb[k], `${l} ${k}`);
      else for (const k of [`${d.id}.say.w`, `${d.id}.say.c`, ...(d.type === 'better' ? [] : [`${d.id}.gone`])]) assert.ok(tb[k], `${l} ${k}`); // a good-or-better card sends nobody away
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
    // round 3: the moon's courses are honest prudence, not cruelty (STORY.md); these replace round 2's lines
    'en:apples.c': 'Fence the tree. Keep what is yours.', 'tr:apples.c': 'Ağacı çitle. Senin olanı koru.',
    'en:apples.wall': 'A tree fenced against a hungry boy.', 'tr:apples.wall': 'Aç bir oğlana karşı çitlenen ağaç.',
    'en:barn.c': 'Stay dry. Your family needs you whole.', 'tr:barn.c': 'Uzak dur. Ailenin sana sağ salim ihtiyacı var.',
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
    'en:fence.c': 'Leave it. Plant your rows up to it.', 'tr:fence.c': 'Bırak. Ekinini çite kadar ek.',
  };
  for (const [k, v] of Object.entries(want)) { const [l, key] = k.split(':'); assert.equal(words.tables[l][key], v, k); }
  for (const [k, v] of Object.entries({ 'tr:later.toy.c': 'her akşam kuyu başında bir şey arıyor', 'tr:end_orchard_line': 'Tanıştığın insanlar', 'tr:later.debt.c': 'dokuma tezgâhını', 'tr:later.barn.w': 'bir çuval tahılla sana geldi', 'tr:later.stranger.w.w': 'köşesini ödünç ver', 'tr:later.flock.c.w': 'aldığın fiyata', 'en:clay': 'clay from your riverbank' })) {
    const [l, key] = k.split(':'); assert.ok(words.tables[l][key]?.includes(v), `${k} should say "${v}": ${words.tables[l][key]}`);
  }
  for (const [k, v] of Object.entries(tr)) assert.ok(!/\{day\}\. günün /.test(v), `tr ${k} keeps the "{day}. günün" pattern: ${v}`);
  for (const k of ['later.well.c.c', 'later.quarrel.c.c']) assert.ok(!/shutter|wave her off/i.test(en[k]), `en ${k} still dismisses: ${en[k]}`);
  assert.ok(!/gate/i.test(en.end_orchard_line) && !/kapı/i.test(tr.end_orchard_line), 'the orchard line speaks of gates it may not have');
});

// ---------------------------------------------------------------- round 3 (the owner's review and the Astra review)
// Each line below was run against the round-2 sim first and failed there (NOTES.md, round 3).
const daysIn = s => (SIM.daysOf ?? (() => DAYS))(s), winterIn = s => (SIM.winterOf ?? (() => WINTER))(s);
const has = name => { assert.equal(typeof SIM[name], 'function', `the sim has no ${name}()`); return SIM[name]; };
if (mutate === 'widow') BY_ID.debt.w.fx = { g: -3, h: -1 };
const r3opts = { ...opts, ...(mutate === 'forgive' ? { lenient: true } : {}) };
// A keeper who only takes courses the village can pay: a refused side falls to the other side, then to the third.
function legal(s, p) {
  const o = SIM.options?.(s);
  if (!o || p === 't') return p;
  if (o[p].ok) return p;
  const other = p === 'w' ? 'c' : 'w';
  return o[other].ok ? other : 't';
}
function drive(s, pick, r, each) {
  for (let g = 0; !s.done && g < 400; g++) {
    const c = card(s);
    if (!['day', 'ask', 'return'].includes(c.kind)) { const before = structuredClone(s.vil); act(s, 'n'); each?.(s, c, 'n', before); continue; }
    let p = pick(s, c, r);
    if (p === 'L') p = sides(s).left; else if (p === 'R') p = sides(s).right;
    p = legal(s, p);
    const before = structuredClone(s.vil), co = SIM.course(c, p, s);
    if (!act(s, p)) throw new Error(`seed ${s.seed} day ${s.day}: ${p} refused on ${c.id}`);
    each?.(s, c, p, before, co);
  }
  return s;
}
const yearOf = (name, seed, o = r3opts, n = 4, each) => {
  const r = SIM.rng(seed ^ 0x5bd1e995), out = [drive(SIM.newSeason(seed, o), BOTS[name], r, each)];
  while (out.length < n) { const nx = SIM.nextSeason(out.at(-1), undefined, o); if (!nx) break; out.push(drive(nx, BOTS[name], r, each)); }
  return out;
};
const firstSeasonWith = (id, name = 'always-warm', o = r3opts) => {
  for (let seed = 1; seed < 400; seed++) {
    const s = SIM.newSeason(seed, o), r = SIM.rng(seed);
    for (let g = 0; !s.done && g < 400; g++) { const c = card(s); if (c.kind === 'day' && c.id === id) return s; drive1(s, BOTS[name], r); }
  }
  throw new Error(`no season deals ${id}`);
};
function drive1(s, pick, r) { const c = card(s); if (!['day', 'ask', 'return'].includes(c.kind)) return act(s, 'n'); let p = pick(s, c, r); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right; return act(s, legal(s, p)); }

line('r3 1. no cost is forgiven: every course takes exactly the grain and coins it names, or it cannot be chosen', () => {
  const bad = [];
  for (const name of ['always-warm', 'careful', 'random', 'repent']) for (let seed = 1; seed <= 150 && bad.length < 4; seed++)
    yearOf(name, seed, r3opts, 2, (s, c, p, before, co) => {
      if (!co) return;
      for (const [k, key] of [['g', 'grain'], ['c', 'coins']]) {
        const want = co.fx?.[k] ?? 0, got = s.vil[key] - before[key];
        if (want < 0 && got !== want && bad.length < 4) bad.push(`${name} seed ${seed} ${c.id}.${p}: ${key} ${want} named, ${got} taken`);
      }
    });
  assert.deepEqual(bad, [], bad.join('; '));
});
line('r3 1. a course the village cannot pay is refused and shows what it lacks; with no side payable a third course waits', () => {
  const options = has('options');
  const s = firstSeasonWith('roof'); s.vil.coins = 1;
  const o = options(s);
  assert.equal(o.w.ok, false, 'the roof is offered with 1 coin'); assert.deepEqual(o.w.short.c, { need: 2, have: 1 });
  assert.equal(o.t?.kind, 'wait', 'no third course when neither side can be paid');
  assert.equal(choose(s, 'w'), false, 'an unpayable course was taken');
  const left = s.left; assert.equal(choose(s, 't'), true); assert.equal(s.left, left + 1, 'waiting on the roof sends nobody away');
});
line('r3 3. forgiving the widow’s debt takes nothing from the store', () => {
  const s = firstSeasonWith('debt'), g = s.vil.grain;
  choose(s, 'w'); assert.equal(s.vil.grain, g, `forgiving took ${g - s.vil.grain} sacks`);
});
line('r3 4. a season deals two or three hard cards (one good-or-better), the first season three; no hard card every season', () => {
  const bad = [];
  let allFour = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const y = yearOf('careful', seed);
    for (const s of y) {
      const hard = s.deck.filter(id => HARD.includes(id)).length;
      if (s.deck.length !== daysIn(s)) bad.push(`seed ${seed} s${s.season}: ${s.deck.length} cards for ${daysIn(s)} days`);
      if (s.season === 1 ? hard !== 3 : hard < 2 || hard > 3) bad.push(`seed ${seed} s${s.season}: ${hard} hard cards`);
    }
    for (const id of HARD) if (y.every(s => s.deck.includes(id))) allFour++;
    if (bad.length > 4) break;
  }
  assert.deepEqual(bad, [], bad.join('; ')); assert.equal(allFour, 0, `${allFour} years deal one hard card in all four seasons`);
});
line('r3 5. overreach is no step toward care: the lights do not sharpen, and its word brings no cheer', () => {
  const s = firstSeasonWith('travellers'); s.blur = 0.5;
  choose(s, 'w'); assert.equal(s.blur, 0.5, `overreach moved the blur to ${s.blur}`);
  assert.equal(Object.keys(LATER['travellers.w'].fx ?? {}).filter(k => k === 'ch').length, 0, 'the follow-up still adds cheer');
});
line('r3 11. while the lights are clear the moon stands left and the sun right on every card', () => {
  const bad = [];
  for (let seed = 1; seed <= 200 && bad.length < 3; seed++) {
    const s = SIM.newSeason(seed, r3opts), r = SIM.rng(seed);
    for (let g = 0; !s.done && g < 400; g++) { if (s.blur < MASK_AT && (sides(s).left !== 'c')) { bad.push(`seed ${seed} card ${s.n}`); break; } drive1(s, BOTS['always-warm'], r); }
  }
  assert.deepEqual(bad, [], `sun on the left with clear lights: ${bad.join(', ')}`);
});
line('r3 11. in the blur the shoulders stay or swap with no pattern (F6): both happen from each side, and replay is identical', () => {
  const t = { stay: 0, swap: 0 };
  for (let seed = 1; seed <= 200; seed++) {
    const s = SIM.newSeason(seed, r3opts), r = SIM.rng(seed); let prev = null;
    const seq = [];
    for (let g = 0; !s.done && g < 400; g++) { const now = s.blur >= MASK_AT ? sides(s).left : null; if (now && prev) t[now === prev ? 'stay' : 'swap']++; prev = now; seq.push(now); drive1(s, BOTS['always-cool'], r); }
    const again = SIM.newSeason(seed, r3opts), r2 = SIM.rng(seed), seq2 = [];
    for (let g = 0; !again.done && g < 400; g++) { seq2.push(again.blur >= MASK_AT ? sides(again).left : null); drive1(again, BOTS['always-cool'], r2); }
    assert.deepEqual(seq2, seq, `seed ${seed} deals differently on replay`);
  }
  const n = t.stay + t.swap;
  assert.ok(t.stay / n > 0.35 && t.swap / n > 0.35, `in the blur ${t.stay} stays and ${t.swap} swaps`);
});
line('r3 4. what comes later is marked from the consequence, never from the light: the side that loses a family shows it', () => {
  const laterMark = has('laterMark');
  for (const id of ['roof', 'wood', 'kin']) {
    const d = BY_ID[id], other = d.urgent === 'w' ? 'c' : 'w';
    assert.equal(laterMark(d[other]).kind, 'leave', `${id}: the side that cannot help the urgent need shows ${laterMark(d[other]).kind}`);
    assert.equal(laterMark(d[d.urgent]).kind, 'ask', `${id}: the urgent side shows ${laterMark(d[d.urgent]).kind}`);
  }
  assert.equal(laterMark(BY_ID.scale.w).kind, 'gain'); assert.equal(laterMark(BY_ID.scale.w).size, 'large');
  assert.equal(laterMark(BY_ID.stranger.c).kind, 'cost'); assert.equal(laterMark(BY_ID.stranger.c).size, 'small');
});
line('r3 9. the preview is the transition: every shown change equals the change the choice makes (F9)', () => {
  const preview = has('preview'), bad = [];
  for (const name of ['always-warm', 'random', 'careful']) for (let seed = 1; seed <= 80 && bad.length < 3; seed++) {
    const s = SIM.newSeason(seed, r3opts), r = SIM.rng(seed);
    for (let g = 0; !s.done && g < 400; g++) {
      const c = card(s); let p = 'n';
      if (['day', 'ask', 'return'].includes(c.kind)) { p = BOTS[name](s, c, r); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right; p = legal(s, p); }
      const pv = preview(s, p), before = { ...s.vil }; act(s, p);
      const got = { g: s.vil.grain - before.grain, c: s.vil.coins - before.coins, f: s.vil.folk - before.folk, ch: s.vil.cheer - before.cheer };
      for (const k of ['g', 'c', 'f', 'ch']) if (pv[k] !== got[k]) { bad.push(`${name} ${seed} ${c.id}.${p} ${k}: shown ${pv[k]}, made ${got[k]}`); break; }
    }
  }
  assert.deepEqual(bad, [], bad.join('; '));
});
line('r3 2. winter: same-day news is read before the meal; two missing sacks send one family; a hungry day is said as one (F12)', () => {
  const s = firstSeasonWith('roof');
  // the queue on a winter morning with news due
  let seen = false;
  for (let seed = 1; seed <= 200 && !seen; seed++) {
    const y = SIM.newSeason(seed, r3opts), r = SIM.rng(seed);
    for (let g = 0; !y.done && g < 400; g++) {
      const q = y.queue.map(c => c.kind);
      if (q.includes('winter') && q.includes('news')) { assert.ok(q.indexOf('news') < q.indexOf('winter'), `seed ${seed} day ${y.day}: ${q.join(' ')}`); seen = true; break; }
      drive1(y, BOTS['always-warm'], r);
    }
  }
  assert.ok(seen, 'no winter morning with news');
  const w = { ...s, vil: { grain: 0, coins: 0, folk: 24, cheer: 3 } };
  const two = SIM.winterOutcome(w); assert.equal(two.eat, 3); assert.equal(two.families, 1, `3 missing sacks send ${two.families} families`);
  const one = SIM.winterOutcome({ ...w, vil: { grain: 2, coins: 0, folk: 24, cheer: 3 } });
  assert.equal(one.families, 0, 'one missing sack sends a family'); assert.equal(one.line, 'winter_hungry');
  const home = SIM.winterOutcome({ ...w, vil: { grain: 0, coins: 0, folk: 3, cheer: 3 } });
  assert.equal(home.line, 'winter_hungry', `the keeper's household alone, nothing to eat, reads ${home.line}`); assert.equal(home.ate, 0);
});
line('r3 2. the forecast counts winter ahead from early in the season and warns the day before', () => {
  const forecast = has('forecast');
  const s = SIM.newSeason(3, r3opts), f = forecast(s);
  assert.equal(f.inDays, winterIn(s) - 1); assert.equal(f.needs, f.meals * Math.ceil(s.vil.folk / 8)); assert.equal(f.meals, daysIn(s) - winterIn(s) + 1);
  s.vil.grain = 0; s.vil.coins = 0; s.day = winterIn(s) - 1;
  assert.equal(forecast(s).warn, true); assert.ok(forecast(s).families > 0);
});
line('r3 13. a season runs sixteen days; the village lives two years, continuing; a ninth season is refused', () => {
  const y = yearOf('careful', 4, r3opts, 9);
  assert.equal(y.length, 8, `${y.length} seasons`); assert.ok(y.every(s => s.done && s.day === 16));
  assert.equal(SIM.nextSeason(y.at(-1)), null);
  assert.ok(SIM.yearEnding(y[3]) && SIM.yearEnding(y[7]) && !SIM.yearEnding(y[5]), 'a year closes after seasons 4 and 8');
  assert.ok(y[3].log.some(e => e.kind === 'story' && e.id === 'tell') && y[7].log.some(e => e.kind === 'story' && e.id === 'lamp'), 'the telling and the lamp');
  assert.ok(y[4].past.length >= y[3].past.length + y[3].items.length, 'year two forgets year one');
});
line('r3 14. each season has an aim, read in the garden; the dawn counts the better choice', () => {
  const aim = has('aim');
  const y = yearOf('careful', 2);
  assert.deepEqual(y.map(s => aim(s).key), ['stay', 'trees', 'help', 'dawn']);
  assert.ok(y.every(s => garden(s).aim), 'the garden has no aim');
  assert.ok(y.at(-1).dawn > 0, 'careful has no dawn');
  const d = SIM.isDawn ?? (() => false); assert.equal(d({ kind: 'day', id: 'fallow' }, 'c'), true); assert.equal(d({ kind: 'day', id: 'fallow' }, 'w'), false);
});
line('r3 12. on the hard dilemmas a helped person’s idea is a third course: locked until someone owes you', () => {
  const options = has('options');
  let locked = 0, open = 0;
  for (let seed = 1; seed <= 120; seed++) for (const name of ['always-warm', 'always-cool']) {
    yearOf(name, seed, r3opts, 2, () => {});
  }
  for (let seed = 1; seed <= 120 && !(locked && open); seed++) for (const name of ['always-warm', 'always-cool']) {
    const r = SIM.rng(seed); let s = SIM.newSeason(seed, r3opts);
    for (let k = 0; k < 2; k++) {
      for (let g = 0; !s.done && g < 400; g++) {
        const c = card(s);
        if (c.kind === 'day' && (c.id === 'wood' || c.id === 'kin')) { const o = options(s); if (o.t?.kind === 'idea') { if (o.t.locked) { locked++; assert.equal(choose(s, 't'), false, 'a locked idea was taken'); } else { open++; const dawn = s.dawn, left = s.left; assert.ok(choose(s, 't')); assert.equal(s.dawn, dawn + 1); assert.equal(s.left, left); continue; } } }
        drive1(s, BOTS[name], r);
      }
      s = SIM.nextSeason(s, undefined, r3opts) ?? s;
    }
  }
  assert.ok(locked > 0 && open > 0, `locked ${locked}, open ${open}`);
});
line('r3 F1. a repaired wall’s visit does not come; the saved village never blocks (seed 8)', () => {
  const s = SIM.newSeason(8, { r: 2 });
  for (const a of 'wwwwwnwwnncwcnnwcnwnnnwcnwc') assert.ok(act(s, a), `season 1 refused ${a} on day ${s.day}`);
  const s2 = SIM.nextSeason(s, undefined, { r: 2 });
  drive(s2, () => 'w');
  assert.ok(s2.done);
  const s5 = SIM.newSeason(5, { r: 2 }); drive(s5, () => 'c');
  const t5 = SIM.nextSeason(s5, undefined, { r: 2 }); drive(t5, () => 'w');
  assert.ok(t5.log.filter(e => e.kind === 'return' && e.root === 'flock').length <= 1, 'the shepherd’s flock is offered back twice');
});
line('r3 F5. a follow-up mends its own wall, not the wall a returning person left that morning (seed 16)', () => {
  let s = SIM.newSeason(16, { r: 2 }); drive(s, () => 'w');
  s = SIM.nextSeason(s, undefined, { r: 2 }); drive(s, () => 'w');
  s = SIM.nextSeason(s, undefined, { r: 2 });
  drive(s, (x, c) => (x.day === 3 && (c.root ?? c.id) === 'debt' ? 'c' : 'w'));
  const day3 = s.items.filter(i => i.id === 'debt' && i.day === 3 && ['wall', 'gate', 'door'].includes(i.kind));
  assert.equal(day3.length, 2, `day-3 debt walls: ${day3.map(i => i.kind).join(',')}`);
  assert.equal(day3.find(i => !i.ret).kind, 'gate', 'the debt wall still stands'); assert.equal(day3.find(i => i.ret).kind, 'wall', 'the cloth wall was mended instead');
});
line('r3 F7. a family leaves only through one departure that records who went; folk and empty homes agree', () => {
  for (const d of Object.values(LATER)) for (const side of ['w', 'c']) assert.ok(!((d[side]?.fx?.f ?? 0) <= -3), `${d.id}.${side} takes a family's worth of folk without a departure`);
  const bad = [];
  for (const name of ['always-cool', 'always-warm', 'random']) for (let seed = 1; seed <= 100; seed++) {
    for (const s of yearOf(name, seed, r3opts, 4)) {
      const empties = s.items.filter(i => i.kind === 'empty');
      if (empties.length !== s.left || empties.some(i => !(i.gone > 0))) bad.push(`${name} ${seed} s${s.season}: left ${s.left}, empty homes ${empties.map(i => i.gone).join(',')}`);
    }
    if (bad.length > 3) break;
  }
  assert.deepEqual(bad, [], bad.join('; '));
});
line('r3 F13/F14/F15. a declined feast, a kept seed and a return-built wall each keep their own words', () => {
  // F13: the feast declined on the follow-up has its own reason
  let s = firstSeasonWith('roof');
  choose(s, 'w'); while (card(s).kind !== 'ask' || card(s).id !== 'roof.u') act(s, ['day', 'ask', 'return'].includes(card(s).kind) ? legal(s, 'w') : 'n');
  choose(s, 'c'); assert.equal(s.items.find(i => i.kind === 'empty' && i.id === 'roof')?.why, 'roof.u.gone');
  // F14: keep the seed, and the stranger does not remember sowing
  s = SIM.newSeason(1, r3opts); drive(s, (x, c) => (c.kind === 'ask' && c.id === 'stranger.w' ? 'c' : 'w'));
  assert.equal(s.items.find(i => i.kind === 'person' && i.id === 'stranger' && !i.ret)?.after, 'stranger.after.kept');
  // F15: careful, but demand the stranger's field at his return: the later wall visit names that wall
  const careful = BOTS.careful, demand = (x, cc, r) => (cc.kind === 'return' && cc.id === 'ret.stranger' ? 'c' : careful(x, cc, r));
  let found = null;
  for (let seed = 1; seed < 40 && !found; seed++) {
    let v = SIM.newSeason(seed, r3opts); drive(v, careful);
    for (let k = 0; k < 6 && !found && v; k++) {
      v = SIM.nextSeason(v, undefined, r3opts);
      for (let g = 0; v && !v.done && g < 400; g++) {
        const c = card(v);
        if (c.kind === 'return' && c.id === 'ret.wall' && c.root === 'stranger') { found = c; break; }
        drive1(v, demand, SIM.rng(g));
      }
    }
  }
  assert.ok(found, 'the return-built wall is never visited'); assert.equal(found.text, 'ret.stranger.wall');
});
line('r3 F16. a last-day choice leaves its tree or wall unripe, not the person or ornament beside it', () => {
  for (const name of ['always-warm', 'always-cool']) {
    const s = drive(SIM.newSeason(1, r3opts), BOTS[name], SIM.rng(1)), last = daysIn(s);
    const un = s.items.filter(i => i.day === last && i.unripe).map(i => i.kind);
    assert.ok(un.length && un.every(k => k === 'tree' || k === 'wall'), `${name}: unripe on day ${last}: ${un.join(',')}`);
  }
});
line('r3 7. saves are v3 under a new key, each season with its rules; v1 and v2 saves keep loading under their old rules', () => {
  assert.equal(SAVE_KEY, 'advisors:season:v3'); assert.equal(SAVE_VERSION, 3);
  const s = drive(SIM.newSeason(5, r3opts), BOTS.careful, SIM.rng(5));
  assert.deepEqual(toSave(s).seasons[0].r, 3);
  const v1 = fromSave({ v: 1, seed: 5, acts: ['w'] }); assert.ok(v1 && v1.r === 2 && SIM.daysOf(v1) === 12, 'the v1 save');
  const old = JSON.parse(readFileSync(new URL('./golden-v2.json', import.meta.url), 'utf8'));
  const saveOf = o => ({ v: 2, seasons: o.save.seasons.map(x => ({ seed: x.seed, acts: [...x.acts] })) });
  const bad = old.filter(o => { const x = fromSave(saveOf(o)); return !x || x.chain.length + 1 !== o.save.seasons.length; });
  assert.deepEqual(bad.map(o => `${o.name} ${o.seed}`), [], 'old saves no longer load in full');
  // every season of every round-2 save replays as round 2 played it: the same cards met, village, ending and garden
  // (golden-v2.json `expect`, made from the round-2 code). Only the count of empty homes may differ: F7 now records
  // each departure once, where round 2 sometimes took folk without one or counted one with no folk to go.
  for (const o of old) {
    let prev = null;
    for (const [k, se] of o.save.seasons.entries()) {
      const s = k ? SIM.nextSeason(prev, se.seed, { r: 2 }) : newSeason(se.seed, { r: 2 }), cards = [];
      for (const a of se.acts) { cards.push(card(s).id); assert.ok(act(s, a), `${o.name} ${o.seed} season ${k + 1}: act ${a} refused`); }
      const gd = garden(s), e = o.expect[k];
      assert.deepEqual({ cards: cards.join(' '), vil: s.vil, done: s.done, ending: s.done ? ending(s) : null, garden: { trees: gd.trees, people: gd.people, walls: gd.walls, gates: gd.gates, doors: gd.doors } }, e, `${o.name} ${o.seed} season ${k + 1}`);
      prev = s;
    }
  }
});

// ---------------------------------------------------------------- round 3: the page (static reads of index.html)
// --mutate=colourmarks puts back the round-2 later mark chosen by which light speaks; --mutate=restartmain puts the
// new-village control back as the menu's main button with no confirm. Each must fail its line.
const PAGE3 = mutate === 'colourmarks' ? PAGE + "\nif (p.later) marks.push({ key: p.who === 'w' ? 'later+' : 'later-' });"
  : mutate === 'restartmain' ? PAGE.replace(/id="newVillage" class="[^"]*"/, 'id="newVillage" class="main"').replace(/askLeave\(\)/g, 'beginNew()') : PAGE;
line('r3 page 4. later marks come from the consequence (laterMark), never from which light offers it', () => {
  assert.doesNotMatch(PAGE3, /p\.who === 'w' \? 'later\+'/, 'the mark follows the light');
  assert.match(PAGE3, /laterMark\(/);
});
line('r3 page 13. the menu continues the village; a new village is a small control behind a confirm', () => {
  const tag = PAGE3.match(/<button id="newVillage"[^>]*>/)?.[0];
  assert.ok(tag, 'no new-village control');
  assert.doesNotMatch(tag, /class="[^"]*\bmain\b/, 'the new village is the main button');
  assert.match(PAGE3, /\$\('newVillage'\)\.addEventListener\('click', [^\n]*askLeave\(\)/, 'a new village needs no confirm');
  assert.match(PAGE3, /leaveSure/);
});
line('r3 page: rules-3 seasons on the page (days, winter, story cards, closing, saves)', () => {
  assert.doesNotMatch(PAGE3, /\bDAYS\b/, 'the page counts the days of rules 3 for every season');
  assert.match(PAGE3, /daysOf\(s\)/); assert.match(PAGE3, /enterGarden\(view = s\)/); assert.match(PAGE3, /closing\(view\)/); assert.match(PAGE3, /finished\(s\)/);
  assert.match(PAGE3, /DECIDE\.has\(/, 'quiet cards named one by one');
  assert.match(PAGE3, /OLD_KEYS/);
  assert.match(PAGE3, /forecast\(s\)/); assert.match(PAGE3, /aim\(s\)/); assert.match(PAGE3, /options\(s\)/);
});
line('r3 page F2 F3. a new village never overwrites another tab\'s; a refused write is shown and retried', () => {
  assert.match(PAGE3, /sameSave\(/);
  assert.match(PAGE3, /const wrote = writeJson\(SAVE_KEY/, 'the write result is ignored');
  assert.match(PAGE3, /'unsaved'/);
});
line('r3 page F4 F8. a held key makes one choice; a gesture belongs to its card', () => {
  assert.match(PAGE3, /e\.repeat/);
  assert.match(PAGE3, /drag\.card !== shown/);
});
line('r3 page F11 F20 F21. the prompt and choices are in the DOM; help ends; check hooks only for agents', () => {
  assert.match(PAGE3, /id="choices"/); assert.match(PAGE3, /id="prompt"/);
  assert.match(PAGE3, /help\.done\(/);
  assert.match(PAGE3, /if \(agentRun\(\)\)/);
});
line('r3 page zoom. menus and text zoom; only the play surface keeps gestures', () => {
  assert.doesNotMatch(PAGE3, /user-scalable=no/); assert.doesNotMatch(PAGE3, /noZoom\(\)/);
  assert.match(PAGE3, /playZoom\(\{ surface: 'canvas' \}\)/);
  assert.doesNotMatch(PAGE3, /html, body \{[^}]*touch-action: none/);
});

// ---------------------------------------------------------------- round 3: the garden's fruit (owner's note 6)
// Fruit and blossom hang where the tree's own seed puts them, so a tree keeps its apples as the camera moves.
// --mutate=fruitxy loads art.js with the round-2 rule (fruit hashed from screen coordinates) and must fail.
{
  const { writeFileSync, rmSync, mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join: pjoin } = await import('node:path');
  let src = readFileSync(new URL('./art.js', import.meta.url), 'utf8');
  if (mutate === 'fruitxy') src = src.replace(/const k = o\.seed \?\? 0;/, 'const k = x + y;');
  const dir = mkdtempSync(pjoin(tmpdir(), 'advisors-art-')), file = pjoin(dir, 'art.mjs');
  writeFileSync(file, src);
  const ART = await import(file);
  rmSync(dir, { recursive: true, force: true });
  // a canvas that records where each small round thing (fruit, blossom) is drawn
  const rec = () => { const arcs = []; const g = new Proxy({ arcs }, { get: (o, k) => k in o ? o[k] : k === 'arc' ? (x, y, r) => arcs.push([x, y, r]) : () => {}, set: () => true }); return g; };
  const fruitAt = (x, y, seed) => { const g = rec(); ART.tree(g, x, y, 70, { t: 0, fruit: '#f00', bloom: true, seed }); return g.arcs.slice(4).map(([ax, ay]) => [+(ax - x).toFixed(3), +(ay - y).toFixed(3)]); };
  line('r3 garden 6. a tree keeps its fruit where it is as the camera moves; two trees differ', () => {
    assert.deepEqual(fruitAt(100, 200, 7), fruitAt(163.5, 241.25, 7), 'the fruit moves with the screen position');
    assert.notDeepEqual(fruitAt(100, 200, 7), fruitAt(100, 200, 8), 'every tree has the same fruit');
  });
}

// ---------------------------------------------------------------- 2026-12-22: the book of people, the recap, the winter mark (book.js)
// Tester ideas (lab-5n5a). All three are readings of the save: no sim change, no storage. Each line has a known-bad case.
// A book.js or words.js that does not load is a failure, not a reason to skip the section.
let bookError = null;
const BOOK = await import('./book.js').catch(e => { bookError = e; return null; });
// Counted outside line(), so `--only=recap:` (or any other filter) cannot turn a broken import into "0 passed, 0 failed".
if (!BOOK || !words) { failed++; console.log(`FAIL book: book.js and words.js load\n     ${bookError?.message ?? 'words.js did not load'}`); }
else if (!only || 'book: book.js and words.js load'.includes(only)) { passed++; console.log('ok   book: book.js and words.js load'); }
if (BOOK && words) {
  const saveOf = (ss, cut = null) => { const save = SIM.toSave(ss.at(-1)); if (cut !== null) save.seasons.at(-1).acts = save.seasons.at(-1).acts.slice(0, cut); return save; };
  const partsOf = e => [...e.moments.flatMap(m => m.lines), ...(e.after ? [{ key: e.after.key }] : [])];
  const keysOf = p => [p.key, ...Object.values(p.sub ?? {})];
  const resolves = (parts, where) => { for (const l of ['en', 'tr']) for (const p of parts) for (const k of keysOf(p)) {
    const text = words.tables[l][k]; assert.ok(text, `${where}: ${l} has no words for ${k}`);
    for (const v of text.match(/\{(\w+)\}/g) ?? []) assert.ok(v.slice(1, -1) in { ...(p.vars ?? {}), ...(p.sub ?? {}), ...(p.count ?? {}) }, `${where}: ${k} is given no ${v}`);
  } };
  // the golden saves of rounds 1 and 2, as the page holds them after loading (version 3, each season with its rules)
  const GOLDEN = [
    ...JSON.parse(readFileSync(new URL('./golden-v1.json', import.meta.url), 'utf8')).map(g => ({ v: 1, seed: g.save.seed, acts: [...g.save.acts] })),
    ...JSON.parse(readFileSync(new URL('./golden-v2.json', import.meta.url), 'utf8')).map(o => ({ v: 2, seasons: o.save.seasons.map(x => ({ seed: x.seed, acts: [...x.acts] })) })),
  ].map(o => fromSave(o));
  const BOOK_BOTS = ['careful', 'always-cool', 'always-warm', 'random', 'repent', 'cool-then-warm', 'watcher'];
  line('book: every person, every line and every later fact has its words in both languages (seven keepers, whole years, cut mid-season)', () => {
    let entries = 0, met = new Set();
    for (const name of BOOK_BOTS) for (let seed = 1; seed <= 6; seed++) {
      const year = BOTMOD.playYear(name, seed);
      for (const cut of [null, 5, 14]) for (let n = 1; n <= year.length; n += cut === null ? 3 : 1) {
        for (const walked of [0, 99]) {
        const list = BOOK.people(saveOf(year.slice(0, n), cut), { walked });
        for (const e of list) {
          entries++; met.add(e.who);
          assert.ok(BOOK.PEOPLE[e.who] && words.tables.en[`who.${e.who}`] && words.tables.tr[`who.${e.who}`] && words.tables.en[e.name] && words.tables.tr[e.name], `${e.who} has no role or no name (${e.name})`);
          assert.ok(e.moments.length && e.moments.every(m => m.lines.length && m.lines.every(Boolean)), `${name} ${seed}: ${e.who} has an empty moment`);
          resolves(partsOf(e), `${name} ${seed} season ${n} cut ${cut}: ${e.who}`);
        }
        assert.equal(new Set(list.map(e => e.who)).size, list.length, 'a person has two pages');
        }
      }
    }
    // under rules 3 no bot loses a family to winter itself; the round-1 saves did, so "those who went down the valley" is read from them
    for (const s of GOLDEN) for (const walked of [0, 99]) for (const e of BOOK.people(toSave(s), { walked })) met.add(e.who);
    for (const who of Object.keys(BOOK.PEOPLE)) assert.ok(met.has(who), `no keeper ever met ${who}: the page is untested`);
    assert.ok(entries > 2000, `only ${entries} pages read`);
    // known bad: a line with no words is caught
    assert.throws(() => resolves([{ key: 'stranger.says' }], 'bad'), /no words/);
    assert.throws(() => resolves([{ key: 'later.stranger.w' }], 'bad'), /given no \{day\}/);
  });
  // The rule of the book: in the season still being played it tells only what its cards showed. In the fog the moon's
  // course stood in borrowed words, and the book keeps those words: it must not become a way to see through the fog.
  const GARDEN_VOICE = /\.(say|wall|after|mend|gone)(\.|$)/;
  line('book: the season in hand is told only in words its cards showed; in the fog it keeps the borrowed words', () => {
    let masked = 0, checked = 0;
    for (const name of ['always-cool', 'random', 'careful', 'repent', 'cool-then-warm']) for (let seed = 1; seed <= 12; seed++) {
      const year = BOTMOD.playYear(name, seed, undefined, 2);
      for (const n of [1, 2]) for (const cut of [3, 9, 15]) {
        const save = saveOf(year.slice(0, n), cut), s = fromSave(save);
        for (const e of BOOK.people(save)) {
          assert.ok(!e.after || e.after.season < n, `${name} ${seed}: ${e.who} tells a later fact of the season in hand`);
          for (const m of e.moments.filter(m => m.season === n)) for (const p of m.lines) {
            checked++;
            assert.ok(/^ret\.wall(\.[wc])?$/.test(p.key) || !GARDEN_VOICE.test(p.key), `${name} ${seed} season ${n} day ${m.day}: the open season speaks as the garden does (${p.key})`);
            if (p.key.endsWith('.c.mask')) masked++;
          }
        }
        // each day card of the season in hand: the book quotes exactly what sim voice() showed for the side taken
        let r = n === 1 ? newSeason(save.seasons[0].seed, { r: save.seasons[0].r }) : SIM.nextSeason(year[0], save.seasons[1].seed, { r: save.seasons[1].r });
        const quoted = new Set(BOOK.people(save).flatMap(e => e.moments.filter(m => m.season === n).flatMap(m => m.lines.filter(p => p.style === 'chose').map(p => `${m.day}:${p.key}`))));
        for (const a of save.seasons.at(-1).acts) { const c = card(r); if (SIM.DECIDE.has(c.kind)) assert.ok(quoted.has(`${c.day}:${voice(r, c, a).key}`), `${name} ${seed}: day ${c.day} is not quoted as it was shown (${voice(r, c, a).key})`); act(r, a); }
        assert.deepEqual(toSave(r), toSave(s));
      }
    }
    assert.ok(masked > 20 && checked > 1500, `too few fog lines read (${masked} masked of ${checked})`);
    // known bad: once the season has closed the garden is open, and the same choices are told in the garden's words
    const coolSave = saveOf(BOTMOD.playYear('always-cool', 7, undefined, 1)), closed = BOOK.people(coolSave, { walked: 1 });
    // and not before: on the recap the season has closed but its garden has not been seen
    assert.ok(!BOOK.people(coolSave).some(e => e.after || e.moments.some(m => m.lines.some(p => GARDEN_VOICE.test(p.key) && !/^ret\.wall/.test(p.key)))), 'the book speaks as the garden does before the garden is walked');
    assert.ok(closed.some(e => e.moments.some(m => m.lines.some(p => p.key.endsWith('.wall')))), 'a closed season never names a wall: the check above could not fail');
    assert.ok(!closed.some(e => e.moments.some(m => m.lines.some(p => p.key.endsWith('.c.mask')))), 'a closed season still speaks in borrowed words');
    const src = readFileSync(new URL('./book.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    assert.ok(!/\.due\b|laterMark|localStorage|writeJson/.test(src), 'book.js reads the forecast\'s news or a later mark, or stores something');
  });
  // The strongest form of the rule, checked against the words themselves and not against book.js's own bookkeeping:
  // at every point of many villages, each sentence in the book was already on a card that has been read, or belongs
  // to a garden already walked. What a card showed is rebuilt here from sim card()/voice() and words storyLine(), as
  // the page's lineOf() does. A later fact counts as shown only once no news of that choice is still to be read.
  line('book: at every card of many villages, every sentence and every name in it had already been shown (cards read, gardens walked)', () => {
    words.setLang('en');
    const T = words.t, say = p => { const text = T(p.key, { ...(p.vars ?? {}), ...Object.fromEntries(Object.entries(p.count ?? {}).map(([k, [key, n]]) => [k, T.count(key, n)])), ...Object.fromEntries(Object.entries(p.sub ?? {}).map(([k, v]) => [k, T(v)])) }); return p.from ? T('fromSeason', { s: p.from, line: text }) : text; };
    const cardTexts = (s, c) => {
      const out = [];
      if (c.kind === 'winter') out.push(T(c.line === 'winter_short' && c.families === 1 ? 'winter_short1' : c.line, { eat: T.count('sacks', c.eat), bought: T.count('sacks', c.bought), families: c.families, test: T(s.r === 2 ? 'test_old' : `test_${SIM.seasonName(s)}`) }));
      else if (c.kind === 'return') out.push(words.storyLine(s, c, SIM.returnKey(c), { s: c.fromSeason, what: T(c.text ?? c.root + '.wall') }));
      else if (c.kind === 'story') out.push(T(c.id));
      else if (c.kind !== 'day' && c.kind !== 'result') out.push(words.storyLine(s, c, `later.${c.id}`, { day: c.from }));
      if (SIM.DECIDE.has(c.kind)) for (const side of ['w', 'c']) out.push(T(voice(s, c, side).key));
      // the third course's button, where a card has one (it cannot be taken where it is not offered)
      if (SIM.DECIDE.has(c.kind)) { const third = voice(s, c, 't')?.key; if (third && words.tables.en[third]) out.push(T(third)); }
      return out;
    };
    const gardenTexts = (it, unread) => {
      if (it.kind === 'person') return [T(it.say ?? it.id + '.say'), ...(unread.has(`${it.season ?? 1}:${it.day}`) ? [] : [T(it.after ?? it.id + '.after')])];
      if (it.kind === 'empty') return [T(it.why ?? 'emptyLine')];
      if (['wall', 'gate', 'door'].includes(it.kind)) return [T(it.text ?? it.id + '.wall')];
      return [];
    };
    let points = 0, sentences = 0, laters = 0, kept = 0, caught = 0, bare = 0; const early = { girl: 0, trader: 0 };
    for (const rules of [undefined, { r: 2 }]) for (const name of BOOK_BOTS) for (let seed = 1; seed <= (rules ? 3 : 8); seed++) {
      const year = BOTMOD.playYear(name, seed, rules, 3), full = saveOf(year);
      // the whole play, card by card: what each card showed, and which choice (season:day) each piece of news came from
      const steps = []; let s = null;
      for (const [k, x] of full.seasons.entries()) {
        s = k === 0 ? newSeason(x.seed, { r: x.r }) : SIM.nextSeason(s, x.seed, { r: x.r });
        for (const a of x.acts) { const c = card(s); steps.push({ k, texts: cardTexts(s, c), cause: c.from != null && (c.kind === 'news' || c.kind === 'ask') ? `${c.fromSeason ?? s.season}:${c.from}` : null }); act(s, a); }
      }
      const shown = new Set(); let at = 0;
      for (const [k, x] of full.seasons.entries()) for (let n = 0; n <= x.acts.length; n++) {
        if (n > 0) { for (const text of steps[at].texts) shown.add(text); at++; }
        const save = { v: 3, seasons: full.seasons.slice(0, k + 1).map((y, i) => (i === k ? { ...y, acts: y.acts.slice(0, n) } : y)) }, st = fromSave(save);
        if (!st) continue;
        const unread = new Set(steps.slice(at).map(e => e.cause).filter(Boolean));
        // nothing walked (a reload, at the recap or anywhere), the gardens before this season walked, and this
        // season's own garden walked too; asking for more than there is must give no more
        for (const walked of [...new Set([0, st.season - 1, ...(st.done ? [st.season] : []), 99])]) {
          const seen = Math.min(walked, st.done ? st.season : st.season - 1), here = new Set(shown);
          for (const it of [...st.past, ...st.items]) if ((it.season ?? 1) <= seen) for (const text of gardenTexts(it, unread)) here.add(text);
          const where = `${name} ${seed}${rules ? ' rules 2' : ''} season ${k + 1} after ${n} cards, gardens walked ${seen}`;
          if (!seen) { bare++; for (const e of BOOK.people(save, { walked })) assert.ok(!e.after && e.moments.every(m => m.lines.every(p => /^ret\.wall(\.[wc])?$/.test(p.key) || !GARDEN_VOICE.test(p.key))), `${where}: with no garden walked ${e.who} speaks as a garden does`); }
          for (const e of BOOK.people(save, { walked })) {
            for (const m of e.moments) for (const p of m.lines) {
              sentences++; const text = say(p);
              // a round-2 card that said a family left when none did is kept by its first sentence
              assert.ok(p.key.endsWith('.stay') ? [...here].some(x => x.startsWith(text)) : here.has(text), `${where}: ${e.who} says what was never shown: "${text}" (${p.key})`);
              if (/\.(say|wall|mend)(\.|$)/.test(p.key)) kept++;
            }
            if (e.after) { laters++; assert.ok(here.has(T(e.after.key)), `${where}: ${e.who} tells a later fact not yet shown: "${T(e.after.key)}"`); }
            // a name says no more than the cards have: "girl" and "trader" only after a card used the word
            const word = { girl: /\bgirl\b/i, trader: /\btrader\b/i }[e.who];
            if (word) { if (e.name === `who.${e.who}`) assert.ok([...shown].some(x => word.test(x)), `${where}: ${e.who} is named before any card said so`); else { assert.equal(e.name, `who.${e.who}.early`); early[e.who]++; } }
            else assert.equal(e.name, `who.${e.who}`);
          }
          // known bad, counted: the book of the old rule (a closed season read as its garden before the garden is walked)
          // tells things this set does not hold
          if (st.done && walked === 0) { const old = new Set(shown); for (const it of [...st.past, ...st.items]) if ((it.season ?? 1) < st.season) for (const text of gardenTexts(it, unread)) old.add(text); if (BOOK.people(save, { walked: st.season }).some(e => e.moments.some(m => m.lines.some(p => !p.key.endsWith('.stay') && !old.has(say(p)))))) caught++; }
          points++;
        }
      }
    }
    assert.ok(points > 3000 && bare > 3000 && sentences > 100000 && laters > 500 && kept > 5000 && early.girl > 20 && early.trader > 20 && caught > 20, `points ${points}, with nothing walked ${bare}, sentences ${sentences}, later facts ${laters}, garden lines ${kept}, not yet named ${JSON.stringify(early)}, old rule caught ${caught}`);
    // no person's name holds a word their own first card did not: the old man at the well was named from a card
    // that only one course leads to
    assert.ok(!/old man/i.test(T('who.well')), 'the well\'s page names an old man no first card shows');
    // the review's cases, by name. The beekeeper helped on the last day of spring: his later fact speaks of hives that
    // arrive on summer day 3, so it waits for that card, on the recap, in the walked garden and on summer day 1.
    const bee = BOTMOD.playYear('careful', 27, undefined, 2), spring = saveOf(bee.slice(0, 1)), summer = saveOf(bee);
    const beeAt = (save, walked) => BOOK.people(save, { walked }).find(e => e.who === 'beekeeper');
    assert.ok(beeAt(spring, 0) && beeAt(spring, 0).after === null && beeAt(spring, 1).after === null, 'the beekeeper tells of the hives before they arrive (season 1 closed)');
    const news = summer.seasons[1].acts.length - [...fromSave(summer).log].reverse().findIndex(e => e.id === 'bees.w' && e.kind === 'news');
    let read = 0; { let r = SIM.nextSeason(bee[0], summer.seasons[1].seed, { r: 3 }); for (const a of summer.seasons[1].acts) { const c = card(r); read++; act(r, a); if (c.id === 'bees.w' && c.kind === 'news') break; } }
    const cutAt = n => ({ v: 3, seasons: [summer.seasons[0], { ...summer.seasons[1], acts: summer.seasons[1].acts.slice(0, n) }] });
    assert.equal(beeAt(cutAt(1), 1).after, null, 'the beekeeper tells of the hives on summer day 1');
    assert.equal(beeAt(cutAt(read - 1), 1).after, null, 'the beekeeper tells of the hives one card early');
    assert.equal(beeAt(cutAt(read), 1).after?.key, 'bees.after', `the beekeeper never tells of the hives (news read at card ${read}, ${news})`);
    // a reload at the spring recap, then season 2 with its garden never entered: nothing of the garden, ever
    for (const n of [1, read, summer.seasons[1].acts.length]) { const b = beeAt(cutAt(n), 0); assert.ok(b.after === null && b.moments[0].lines[0].key === 'bees.w', `after a reload the beekeeper speaks as his garden does (summer card ${n}: ${b.moments[0].lines[0].key})`); }
    assert.equal(beeAt(cutAt(read), 0).moments.at(-1).lines[0].from, 1, 'carried news lost its "From season 1"');
    // the wooden bird: "a child" on the card, so "the child" in the book until a card says "girl"
    let g = newSeason(7); for (let i = 0; i < 3; i++) { while (!SIM.DECIDE.has(card(g).kind)) act(g, 'n'); act(g, 'c'); }
    assert.equal(BOOK.people(toSave(g)).find(e => e.who === 'girl')?.name, 'who.girl.early', 'seed 7: the bird\'s owner is a girl on day 3');
    // the scale: no trader on its card
    g = newSeason(30); for (let i = 0; i < 2; i++) { while (!SIM.DECIDE.has(card(g).kind)) act(g, 'n'); act(g, 'w'); }
    assert.equal(BOOK.people(toSave(g)).find(e => e.who === 'trader')?.name, 'who.trader.early', 'seed 30: the scale has a trader on day 2');
    // rules 2: the neighbour's cow. The card said a family left; none did, and the book does not repeat it
    for (let seed = 1, found = false; !found; seed++) {
      assert.ok(seed < 60, 'no round-2 season reads the cow\'s news');
      for (const name of BOOK_BOTS) { const y = BOTMOD.playYear(name, seed, { r: 2 }, 1)[0]; if (!y.log.some(e => e.kind === 'news' && e.id === 'sorry.w')) continue;
        found = true; const lines = BOOK.people(toSave(y), { walked: 0 }).find(e => e.who === 'neighbour').moments.flatMap(m => m.lines).map(p => p.key);
        assert.ok(lines.includes('later.sorry.w.stay') && !lines.includes('later.sorry.w'), `rules 2: ${lines}`); assert.ok(!/family/.test(T('later.sorry.w.stay')) && T('later.sorry.w').startsWith(T('later.sorry.w.stay'))); break; }
    }
    // the book opens at the person heard from last, by the order of the cards and not of the pages
    const tie = (() => { const y = BOTMOD.playYear('careful', 1, undefined, 1)[0]; return { v: 3, seasons: [{ seed: y.seed, acts: y.acts.slice(0, 22), r: 3 }] }; })(), pages = BOOK.people(tie);
    assert.equal(pages.reduce((best, e) => (e.last >= best.last ? e : best)).who, 'neighbour', `seed 1 after 22 cards: opens at ${pages.reduce((best, e) => (e.last >= best.last ? e : best)).who}`);
  });
  line('book: a person keeps what came of it; the widow, the young family and the neighbour are each one person', () => {
    const year = BOTMOD.playYear('careful', 5, undefined, 2), list = BOOK.people(saveOf(year), { walked: 1 });
    const stranger = list.find(e => e.who === 'stranger');
    assert.equal(list[0], stranger, 'the stranger is not the first page');
    assert.deepEqual(stranger.moments[0].lines.map(p => [p.key, p.style]), [['stranger.say', 'said']], 'the stranger does not remember the gate');
    assert.ok(stranger.moments.length >= 3 && stranger.moments.some(m => m.season === 2), 'the stranger did not come back in season 2');
    assert.ok(stranger.after && words.tables.en[stranger.after.key], 'the stranger has no later fact');
    assert.ok(list.every(e => e.moments.every((m, i) => !i || m.season * 100 + m.day >= e.moments[i - 1].season * 100 + e.moments[i - 1].day)), 'a page is out of order');
    for (const [who, ids] of Object.entries({ widow: ['debt', 'fallow', 'wood'], family: ['fire', 'beams'], neighbour: ['fence', 'sorry'] })) {
      const seen = new Set();
      for (const name of BOOK_BOTS) for (let seed = 1; seed <= 10; seed++) for (const e of BOOK.people(saveOf(BOTMOD.playYear(name, seed, undefined, 2)), { walked: 2 })) if (e.who === who) for (const p of partsOf(e)) for (const id of ids) if (p.key.replace(/^(later|ret)\./, '').startsWith(id + '.')) seen.add(id);
      assert.deepEqual([...seen].sort(), ids.slice().sort(), `${who}'s page never gathers ${ids}`);
    }
    // a turned-away keeper: walls on the page, and nobody tells a later fact they have no garden figure for
    const cool = BOOK.people(saveOf(BOTMOD.playYear('always-cool', 7, undefined, 1)), { walked: 1 });
    assert.deepEqual(cool.find(e => e.who === 'stranger').moments[0].lines.map(p => p.key), ['stranger.wall']);
    assert.equal(cool.find(e => e.who === 'stranger').after, null, 'a barred stranger tells a later fact');
  });
  line('book and recap: reading changes nothing; golden-v1 and golden-v2 saves open; a broken save gives an empty book', () => {
    const year = BOTMOD.playYear('random', 5), save = saveOf(year, 9), before = JSON.stringify(save), s = fromSave(save), state = JSON.stringify(s);
    BOOK.people(save); BOOK.recap(save); BOOK.winterMark(s);
    assert.equal(JSON.stringify(save), before, 'the book changed the save'); assert.equal(JSON.stringify(s), state, 'the mark changed the season');
    let pages = 0;
    for (const [k, s] of GOLDEN.entries()) {
      const f = `golden save ${k}`; assert.ok(s, `${f} does not load`);
      const save = toSave(s), list = BOOK.people(save);
      assert.ok(list.length, `${f}: an old save has an empty book`); pages += list.length;
      for (const e of list) resolves(partsOf(e), `${f} ${e.who}`);
      const r = BOOK.recap(save); assert.equal(!!r, s.done, `${f}: recap and season disagree`);
      if (r) for (const c of r.choices) resolves([...c.lines, ...(c.then ?? [])], `${f} recap`);
      assert.equal(BOOK.winterMark(s) === null, s.r === 2 || s.done || !SIM.forecast(s).needs, `${f}: winter mark`);
    }
    assert.ok(pages > 100, `only ${pages} golden pages`);
    for (const bad of [null, {}, { v: 3 }, { v: 3, seasons: [] }, { v: 3, seasons: [{ seed: 5, acts: ['x'], r: 3 }] }, { v: 3, seasons: [{ seed: 5, acts: [], r: 3 }] }]) { assert.deepEqual(BOOK.people(bad), [], `a broken save has pages: ${JSON.stringify(bad)}`); assert.equal(BOOK.recap(bad), null); }
    // known bad: one real act is enough for a page, so the empty books above are not empty by accident
    assert.equal(BOOK.people({ v: 3, seasons: [{ seed: 5, acts: ['w'], r: 3 }] }).length, 1, 'one act gives no page');
  });
  line('recap: its counts are the garden\'s, its winter is the winter log\'s, its choices are this season\'s own; none while a season is open', () => {
    let withChoices = 0, short = 0, twice = 0, later = 0, lastGave = 0;
    // rules 3 and, for winters that fall short, the round-2 rules
    for (const rules of [undefined, { r: 2 }]) for (const name of BOOK_BOTS) for (let seed = 1; seed <= (rules ? 12 : 20); seed++) {
      const year = BOTMOD.playYear(name, seed, rules, rules ? 2 : undefined);
      for (let n = 1; n <= year.length; n++) {
        const s = year[n - 1], r = BOOK.recap(saveOf(year.slice(0, n))), gd = garden(s), where = `${name} ${seed} season ${n}`;
        assert.ok(r, `${where}: no recap`);
        assert.deepEqual([r.season, r.helpedCount, r.turnedCount, r.mendedCount, r.left], [s.season, gd.people, gd.walls + gd.doors, gd.gates, s.left], `${where}: people`);
        // one person, one list; nobody is named from nothing; nobody the garden holds is left out
        const all = [...r.helped, ...r.turned, ...r.mended];
        assert.equal(new Set(all).size, all.length, `${where}: a person stands in two lists (${all})`);
        assert.equal(all.length === 0, r.helpedCount + r.turnedCount + r.mendedCount === 0, `${where}: names`);
        assert.ok((r.helpedCount > 0 || !r.helped.length) && (r.turnedCount > 0 || !r.turned.length) && (r.mendedCount > 0 || !r.mended.length), `${where}: a list with no figure behind it`);
        const sorry = s.items.find(i => i.kind === 'person' && i.id === 'sorry'), fence = s.items.filter(i => ['wall', 'door'].includes(i.kind) && ['fence', 'sorry'].includes(i.id)).map(i => Math.max(i.day, i.shut ?? 0));
        if (sorry && fence.length && fence.every(day => day < sorry.day)) { twice++; assert.ok(!r.turned.includes('neighbour') && (r.helped.includes('neighbour') || r.mended.includes('neighbour')), `${where}: the neighbour apologised to after the fence is still turned away`); }
        // the bar tells the sentence beside it: a winter that fell short stays short, whatever came in afterwards
        assert.equal(r.mark === null, r.winter.meals === 0, `${where}: bar`);
        if (r.mark) { assert.equal(r.mark.covered, r.winter.missing === 0, `${where}: the bar and the sentence disagree (${JSON.stringify(r.winter)} ${JSON.stringify(r.mark)})`); assert.equal(r.mark.cover, r.winter.bought); 
          // the bar's grain is what stood in the store at the last meal plus what earlier meals took: replayed here
          let had = null, took = 0; { const x = saveOf(year.slice(0, n)), acts = x.seasons.at(-1).acts; let q = n === 1 ? newSeason(x.seasons[0].seed, { r: x.seasons[0].r }) : SIM.nextSeason(year[n - 2], x.seasons.at(-1).seed, { r: x.seasons.at(-1).r }); for (const a of acts) { const c = card(q); if (c.kind === 'winter') { took += had === null ? 0 : lastGave; had = q.vil.grain; lastGave = c.fromStore; } act(q, a); } }
          assert.equal(r.mark.store, had + took, `${where}: the bar holds grain that was not in the store at the winter meal (${r.mark.store}, at the meal ${had} after ${took} eaten before)`); if (r.store.grain !== had - lastGave) later++; }
        for (const [who, key] of Object.entries(r.names)) assert.ok(words.tables.en[key] && words.tables.tr[key], `${where}: ${who} named ${key}`);
        const w = s.log.filter(e => e.kind === 'winter'), sum = k => w.reduce((a, e) => a + e[k], 0);
        assert.deepEqual([r.winter.meals, r.winter.need, r.winter.bought], [w.length, sum('eat'), sum('bought')], `${where}: winter`);
        assert.equal(r.winter.gave + r.winter.bought + r.winter.missing, r.winter.need, `${where}: the need is not store plus bought plus missing`);
        assert.deepEqual(r.store, { grain: s.vil.grain, coins: s.vil.coins }, `${where}: store`);
        assert.ok(r.choices.length <= 3 && r.choices.every((c, i) => !i || c.day >= r.choices[i - 1].day), `${where}: choices out of order`);
        for (const c of r.choices) {
          assert.ok(decisions(s).some(e => e.day === c.day), `${where}: a choice from no day of this season`);
          resolves([...c.lines, ...(c.then ?? [])], where); assert.ok(words.tables.en[`who.${c.who}`], `${where}: ${c.who}`);
        }
        for (const who of [...r.helped, ...r.turned, ...r.mended]) assert.ok(words.tables.tr[`who.${who}`], `${where}: ${who}`);
        if (r.choices.length) withChoices++; if (r.winter.missing) short++;
      }
      assert.equal(BOOK.recap(saveOf(year, 6)), null, 'a recap in the middle of a season');
    }
    assert.ok(withChoices > 500 && short > 0 && twice > 0 && later > 20, `recaps with choices ${withChoices}, with a short winter ${short}, with a neighbour met twice ${twice}, with grain that came after the last meal ${later}`);
    // seed 68: nine sacks stored and one bought against ten; the two sacks of day 16 came after the meal
    const m68 = BOOK.recap(saveOf(BOTMOD.playYear('always-warm', 68, undefined, 1)));
    assert.deepEqual([m68.mark.store, m68.mark.cover, m68.mark.need, m68.store.grain], [9, 1, 10, 2], `seed 68: ${JSON.stringify(m68.mark)}`);
    // seed 153: firewood for the widow in the morning, her debt called in after the winter meal, both on day 16
    { const full = BOTMOD.playYear('careful', 153, undefined, 1)[0]; let q = newSeason(153);
      for (const a of full.acts) { const c = card(q); if (!c) break; if (!act(q, c.day === 16 && SIM.DECIDE.has(c.kind) ? 'c' : a)) act(q, a); }
      while (!q.done) act(q, SIM.DECIDE.has(card(q).kind) ? 'c' : 'n');
      const r = BOOK.recap(toSave(q)), widow = q.log.filter(e => e.day === 16 && ['wood', 'debt'].includes(e.root ?? e.id)).map(e => e.id);
      assert.ok(widow.length >= 2, `seed 153: the widow is not met twice on day 16 (${widow})`);
      assert.deepEqual([r.helped.includes('widow'), r.turned.includes('widow')], [false, true], 'seed 153: the widow refused last stands under helped'); }
    // the review's two cases, by name
    assert.deepEqual((r => [r.helped.includes('neighbour'), r.turned.includes('neighbour')])(BOOK.recap(saveOf(BOTMOD.playYear('always-cool', 13, undefined, 1)))), [true, false], 'seed 13: the neighbour');
    const thin = BOOK.recap(saveOf(BOTMOD.playYear('always-warm', 9, { r: 2 }, 1)));
    assert.ok(thin.winter.missing === 2 && thin.store.grain > 0 && !thin.mark.covered && thin.mark.store === 7, `rules 2 seed 9: ${JSON.stringify(thin.mark)}`);
    // known bad: counting every figure of the whole garden (past seasons too) disagrees from season 2 on
    const y2 = BOTMOD.playYear('careful', 5, undefined, 2);
    assert.notEqual([...y2[1].past, ...y2[1].items].filter(i => i.kind === 'person').length, BOOK.recap(saveOf(y2)).helpedCount);
  });
  line('winter mark: it is the forecast\'s own store, purse and need; the notch stays inside the bar from 0 against 12 to 49 against 21', () => {
    let marks = 0, shortMarks = 0;
    for (const name of BOOK_BOTS) for (let seed = 1; seed <= 20; seed++) {
      let s = newSeason(seed), r = SIM.rng(seed ^ 0x5bd1e995);
      for (let k = 0; k < 4; k++) {
        while (!s.done) {
          const f = SIM.forecast(s), m = BOOK.winterMark(s);
          if (!f.meals || !f.needs) assert.equal(m, null, 'a mark with nothing to mark');
          else {
            marks++; if (!m.covered) shortMarks++;
            assert.deepEqual([m.store, m.cover, m.need], [f.store, f.cover, f.needs], `${name} ${seed}: the mark and the strip disagree`);
            assert.equal(m.covered, f.missing === 0, `${name} ${seed}: covered`);
            assert.ok(m.notch > 0 && m.notch <= 0.8001 && m.fill >= 0 && m.fill + m.buy <= 1.0001, `${name} ${seed}: off the bar ${JSON.stringify(m)}`);
            assert.equal(m.fill >= m.notch, m.store >= m.need, `${name} ${seed}: the fill and the notch tell a different story from the numbers`);
          }
          const c = card(s); act(s, SIM.DECIDE.has(c.kind) ? BOTMOD.legal(s, (x => x === 'L' || x === 'R' ? SIM.sides(s)[x === 'L' ? 'left' : 'right'] : x)(BOTMOD.BOTS[name](s, c, r))) : 'n');
        }
        assert.equal(BOOK.winterMark(s), null, 'a closed season has a mark');
        s = SIM.nextSeason(s);
      }
    }
    assert.ok(marks > 5000 && shortMarks > 0, `marks ${marks}, short ${shortMarks}`);
    assert.equal(BOOK.winterMark(newSeason(5, { r: 2 })), null, 'a rules-2 season has no forecast and no mark');
    for (const [store, cover, need] of [[49, 4, 21], [0, 0, 12], [0, 3, 12], [19, 3, 9], [9, 0, 9], [200, 40, 3]]) {
      const m = BOOK.bar(store, cover, need);
      assert.ok(m.notch > 0.01 && m.notch <= 0.8001 && m.fill + m.buy <= 1.0001 && (m.fill >= m.notch) === (store >= need), `bar ${store}/${cover}/${need}: ${JSON.stringify(m)}`);
    }
    // known bad: a bar scaled to the store alone puts the notch off its end when the store is empty
    const naive = (store, cover, need) => need / Math.max(1, store + cover);
    assert.ok(naive(0, 0, 12) > 1 && naive(49, 4, 21) < 1, 'the naive scale would have held the notch');
  });
  line('page: the book opens from the menu, the pause card, the recap and the garden; the recap stands between the last card and the garden', () => {
    for (const id of ['bookMenu', 'bookPause', 'bookGarden', 'recapBook']) assert.ok(new RegExp(`\\$\\('${id}'\\)\\.addEventListener\\('click', \\(\\) => openBook\\(`).test(PAGE), `${id} does not open the book`);
    assert.ok(/if \(s\.done\) \{ if \(closing\) showRecap\(\); else enterGarden\(\); return; \}/.test(PAGE), 'no recap before the garden');
    assert.ok(/if \(s\.done\) \{ enterPlay\(false, true\); return; \}/.test(PAGE), 'the last card does not lead to the recap');
    assert.ok(/markState = s \? winterMark\(s\) : null/.test(PAGE), 'the strip has no winter mark');
    assert.ok(/if \(book\) \{ if \(e\.key === 'Escape'\)/.test(PAGE), 'the open book does not take the keys');
    assert.ok(!/writeJson\([^)]*book|localStorage[^;]*book/i.test(PAGE), 'the page stores the book');
  });

  // -------------------------------------------------------------- the polish round, 2026-12-22
  const years = (name, n, seasons = 8) => Array.from({ length: n }, (_, k) => BOTMOD.playYear(name, k + 1, undefined, seasons));
  line('polish 2. the dawn aim asks for what the season deals: careful meets it in every winter, a coin flip in 10 to 30%', () => {
    let hard2 = 0, n = 0; const met = { careful: 0, random: 0 }, old = { careful: 0 };
    for (const name of ['careful', 'random']) for (const y of years(name, 400)) for (const s of [y[3], y[7]]) {
      const a = SIM.aim(s); assert.equal(a.key, 'dawn'); assert.equal(a.goal, Math.min(3, a.possible), 'the goal is not the smaller of three and the hard cards dealt');
      assert.equal(a.possible, s.deck.filter(id => HARD.includes(id)).length);
      if (name === 'careful') { n++; if (a.possible === 2) hard2++; if (a.have >= 3) old.careful++; }
      if (a.met) met[name]++;
    }
    assert.ok(hard2 / n > 0.4 && hard2 / n < 0.6, `two hard cards in ${hard2} of ${n} winters`);
    assert.ok(met.careful / n >= 0.95, `careful meets the winter aim in ${met.careful} of ${n}`);
    assert.ok(met.random / n >= 0.1 && met.random / n <= 0.3, `random meets the winter aim in ${met.random} of ${n}`);
    // known bad: the old goal of three, which half the deals cannot meet
    assert.ok(old.careful / n < 0.6, `the old goal was met by careful in ${old.careful} of ${n}: no longer a known bad case`);
  });
  line('polish 2. dawnFrom keeps the old goal for seasons already dealt, changes no act, and is not in the save', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const a = yearOf('careful', seed, { dawnFrom: 1 }, 8), b = yearOf('careful', seed, { dawnFrom: 5 }, 8), c = yearOf('random', seed, { dawnFrom: 99 }, 8), d = yearOf('random', seed, {}, 8);
      assert.deepEqual(toSave(a.at(-1)), toSave(b.at(-1)), `seed ${seed}: dawnFrom changed the acts`);
      assert.deepEqual(toSave(c.at(-1)), toSave(d.at(-1)), `seed ${seed}: dawnFrom changed a random keeper's acts`);
      assert.deepEqual(a.map(s => [s.vil, ending(s)]), b.map(s => [s.vil, ending(s)]));
      assert.equal(SIM.aim(b[3]).goal, 3, 'season 4 was dealt before the change: its goal stays three');
      assert.equal(SIM.aim(b[7]).goal, Math.min(3, SIM.aim(b[7]).possible), 'season 8 is dealt after: the new goal');
      assert.ok(!JSON.stringify(toSave(b.at(-1))).includes('dawn'), 'the save carries the aim');
      const back = fromSave(toSave(b.at(-1)), { dawnFrom: 5 }); assert.equal(back.dawnFrom, 5); assert.deepEqual(SIM.aim(back), SIM.aim(b.at(-1)));
      const rc = BOOK.recap(toSave(b[3]), 3, { dawnFrom: 5 }); assert.equal(rc.aim.goal, 3, 'the recap reads another goal than the page');
    }
  });
  line('polish 4. the garden names its cause: a careful season with one easy-road day names that day; an open garden names each family by day', () => {
    let named = 0, tried = 0, lastWrong = 0;
    for (let seed = 1; tried < 200 && seed < 400; seed++) {
      // careful, but the easy road on one plain day (the one-flip test of the playtest plan), mended at the follow-up
      const r = SIM.rng(seed), s = newSeason(seed); let flipDay = 0; const want = 2 + Math.floor(r() * 12);
      while (!s.done) {
        const c = card(s); if (!SIM.DECIDE.has(c.kind)) { act(s, 'n'); continue; }
        let p = BOTS.careful(s, c);
        if (!flipDay && c.kind === 'day' && BY_ID[c.id].type === 'classic' && s.day >= want && SIM.options(s).c.ok) { p = 'c'; flipDay = s.day; }
        act(s, legal(s, p));
      }
      if (!flipDay) continue;
      tried++;
      const w = BOOK.recap(toSave(s)).why;
      if (w.kind === 'wall' && w.day === flipDay && w.lines.length === 1) named++;
      // known bad: naming the season's last easy-road pick (a shut or mend follow-up, or a later card) instead
      const lastTurn = s.log.findLast(e => ['self', 'shut', 'mend'].includes(e.mark)); if (lastTurn.day !== flipDay) lastWrong++;
    }
    assert.ok(tried >= 150 && named / tried >= 0.95, `the flipped day was named in ${named} of ${tried}`);
    assert.ok(lastWrong / tried > 0.5, `known bad: the last turning pick is the flipped day in all but ${lastWrong} of ${tried}`);
    let open = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = BOTMOD.play('always-warm', seed), w = BOOK.recap(toSave(s)).why;
      assert.equal(w.ending, ending(s));
      if (ending(s) !== 'open' || !s.left) continue;
      open++;
      assert.equal(w.kind, 'left', `seed ${seed}: an open garden with empty houses names ${w.kind}`);
      assert.deepEqual(w.families.map(f => [f.day, f.id]), s.items.filter(i => i.kind === 'empty').map(i => [i.day, i.id]), `seed ${seed}: the families named are not the empty houses`);
      for (const f of w.families) assert.ok(words.tables.en[`who.${f.who}`] && words.tables.tr[`who.${f.who}`], `seed ${seed}: ${f.who} has no name`);
    }
    assert.ok(open > 100, `only ${open} open gardens with a family gone`);
    // every ending has a cause, and a year's close a year's cause
    const kinds = new Set(), yk = new Set();
    for (const name of ['careful', 'always-cool', 'always-warm', 'random', 'repent', 'cool-then-warm']) for (const y of years(name, 12, 4)) for (const s of y) {
      const c = BOOK.cause(toSave(s)); assert.ok(c?.season?.kind, 'no cause'); kinds.add(c.season.kind); assert.equal(c.season.ending, ending(s));
      assert.equal(!!c.year, s.season % 4 === 0); if (c.year) { yk.add(c.year.kind); assert.equal(c.year.ending, SIM.yearEnding(s)); }
      for (const tb of [words.tables.en, words.tables.tr]) { assert.ok(tb[`why_${c.season.kind === 'wall' && c.season.mended ? 'wallMended' : c.season.kind}`], `no words for ${c.season.kind}`); if (c.year) assert.ok(tb[`whyY_${c.year.kind}`], `no words for a ${c.year.kind} year`); }
    }
    for (const k of ['orchard', 'court', 'wall', 'left']) assert.ok(kinds.has(k), `no season's cause was ${k}`);
    for (const k of ['orchard', 'court', 'standing']) assert.ok(yk.has(k), `no year's cause was ${k}`);
  });
  line('polish 8. "you have stood here before": on most day cards from season 2, never on a first meeting, true to the log, and without the chosen words in the fog', () => {
    const seen = [0, 0, 0, 0], all = [0, 0, 0, 0]; let fogged = 0, withWords = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const r = SIM.rng(seed ^ 0x5bd1e995); let s = newSeason(seed);
      for (let k = 0; k < 4; k++) {
        while (!s.done) {
          const c = card(s);
          if (!SIM.DECIDE.has(c.kind)) { assert.equal(BOOK.memory(toSave(s)), null, 'a memory on a card that is not a day card'); act(s, 'n'); continue; }
          const m = BOOK.memory(toSave(s));
          if (c.kind === 'day') {
            all[k]++;
            const prior = s.history.flatMap((log, i) => log.filter(e => e.kind === 'day' && e.id === c.id).map(e => ({ ...e, season: i + 1 }))).at(-1);
            assert.equal(!!m, !!prior, `seed ${seed} season ${s.season} day ${s.day}: memory ${m ? 'on a first meeting' : 'missing'}`);
            if (m) {
              seen[k]++;
              assert.deepEqual([m.season, m.day, m.pick], [prior.season, prior.day, prior.pick]);
              // what came of it: every later card of that choice already read, and no other
              const log = [...s.history.map((l, i) => l.map(e => ({ ...e, season: i + 1 }))), s.log.map(e => ({ ...e, season: s.season }))].flat();
              const direct = log.filter(e => e.kind !== 'day' && e.kind !== 'return' && e.root === c.id && (e.fromSeason ?? e.season) === prior.season && (e.kind === 'ask' ? e.from === prior.day : true));
              assert.ok(m.heard >= direct.filter(e => e.from === prior.day).length, `seed ${seed}: the memory heard ${m.heard} cards, the log has ${direct.length}`);
              // (what came of it is checked against the log in the attribution line below)
              if (m.fog) { fogged++; assert.deepEqual(m.lines, [], 'the fog showed the chosen words'); } else { withWords++; assert.equal(m.lines.length, 1); assert.ok(words.tables.en[m.lines[0].key] && words.tables.tr[m.lines[0].key]); }
            }
          } else assert.equal(m, null);
          let p = BOTS.random(s, c, r); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right;
          act(s, legal(s, p));
        }
        if (k < 3) s = SIM.nextSeason(s);
      }
    }
    assert.equal(seen[0], 0);
    assert.ok(seen[1] / all[1] >= 0.6 && seen[2] / all[2] >= 0.9, `season 2: ${seen[1]} of ${all[1]}, season 3: ${seen[2]} of ${all[2]}`);
    assert.ok(fogged > 50 && withWords > 50, `fog ${fogged}, clear ${withWords}`);
    // known bad: a memory that kept its words in the fog would name the easy road on most of those cards (NOTES)
    assert.match(PAGE, /lines: fog \? \[\]|memoryFog/); assert.match(readFileSync(new URL('./book.js', import.meta.url), 'utf8'), /lines: fog \? \[\] :/);
  });
  line('polish 9. the ledgers: every decision of the season stands in one, a choice made in the fog under "a light said", and each row is a log entry', () => {
    let fogRows = 0, merged = 0;
    for (const name of ['random', 'careful', 'always-cool', 'tap-left']) for (let seed = 1; seed <= 50; seed++) {
      const r = SIM.rng(seed ^ 0x5bd1e995), s = newSeason(seed), blurAt = [];
      for (let g = 0; !s.done; g++) {
        const c = card(s); if (!SIM.DECIDE.has(c.kind)) { act(s, 'n'); continue; }
        blurAt.push(s.blur >= MASK_AT);
        let p = BOTS[name](s, c, r); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right; act(s, legal(s, p));
        if (g % 7) continue;
        const d = BOOK.ledger(toSave(s)), dec = decisions(s);
        if (s.done) continue;
        assert.equal(d.sun.length + d.moon.length + d.blur.length + d.own.length, dec.length, `${name} ${seed}: the ledgers hold another number of rows than decisions`);
        assert.equal(d.merged, s.blur >= MASK_AT); if (d.merged) merged++;
        const rows = [...d.sun.map(x => ['w', x]), ...d.moon.map(x => ['c', x]), ...d.blur.map(x => ['fog', x]), ...d.own.map(x => ['t', x])].sort((a, b) => a[1].at - b[1].at);
        rows.forEach(([k, row], i) => {
          const e = dec[i]; assert.equal(row.day, e.day);
          if (k === 'fog') { fogRows++; assert.ok(blurAt[i], 'a clear choice stands under the blur'); } else { assert.ok(k === 't' || !blurAt[i], 'a choice made in the fog names its light'); assert.equal(e.pick, k); }
          assert.equal(row.lines.length, 1); assert.ok(words.tables.en[row.lines[0].key], `no words for ${row.lines[0].key}`);
        });
      }
    }
    assert.ok(fogRows > 100 && merged > 20, `fog rows ${fogRows}, merged ledgers ${merged}`);
  });
  // -------- review round, 2026-12-22
  // What came of a choice, read from the raw log alone (not from book.js's moments): its asks and news by the card
  // that schedules them (the deck's own later ids), a later return to its thing, and what that return scheduled.
  const PARENT = {}; // later id -> the card id whose course schedules it
  for (const d of DECK) for (const side of ['w', 'c']) { const walk = (course, id) => { const l = course.later; if (!l) return; PARENT[l.id] = id; for (const k of ['w', 'c']) if (l[k]) walk(l[k], l.id); }; walk(d[side], d.id); }
  const flat = s => [...s.history.map((l, i) => l.map(e => ({ ...e, season: i + 1 }))), s.log.map(e => ({ ...e, season: s.season }))].flat().map((e, n) => ({ ...e, n }));
  // `moved[n]`: what the n-th act changed in the village, measured around the act itself
  function expectOutcome(s, log, m, moved) {
    const fam = [m], sOf = e => e.fromSeason ?? e.season;
    for (const e of log) {
      if (e.n <= m.n) continue;
      const child = ['ask', 'news'].includes(e.kind) && fam.some(x => SIM.DECIDE.has(x.kind) && PARENT[e.id] === x.id && e.from === x.day && sOf(e) === (x.kind === 'day' || x.kind === 'return' ? x.season : sOf(x)));
      // a visit to an empty house goes back to the card that family left on (a choice, its news or an answer)
      const back = e.kind === 'return' && fam.some(x => (e.id === 'ret.home' ? moved[x.n].gone > 0 : SIM.DECIDE.has(x.kind)) && x.season === e.fromSeason && x.day === e.from && x.root === e.root);
      if (child || back) fam.push(e);
    }
    const after = fam.slice(1), turn = after.findLast(e => e.mark === 'mend' || e.mark === 'shut')?.mark ?? null;
    const waits = [...s.queue.filter(c => c.kind === 'news' || c.kind === 'ask'), ...s.pending, ...s.carry].filter(p => p.from != null);
    const pending = fam.some(x => SIM.DECIDE.has(x.kind) && waits.some(p => p.src === x.id && p.from === x.day && (p.fromSeason ?? s.season) === x.season));
    const gone = fam.reduce((n, e) => n + moved[e.n].gone, 0), delta = { g: 0, c: 0, f: 0, ch: 0 };
    for (const e of after) for (const k of Object.keys(delta)) delta[k] += moved[e.n][k];
    if (gone) delta.f = 0; // the families say it
    // who is home again is read from the village's houses, not from the log: a house a family left is 'home' once they are back
    const home = fam.filter(e => moved[e.n].gone > 0).reduce((n, e) => n + [...s.past, ...s.items].filter(i => i.kind === 'home' && (i.season ?? s.season) === e.season && i.day === e.day && i.id === e.root).length, 0);
    return { gone, home, delta, heard: after.length, mended: turn === 'mend', shut: turn === 'shut', pending, ids: after.map(e => e.id) };
  }
  line('review 5. memory and ledgers: every line is what the log says came of that choice (asks, news, a return to its thing), over many villages', () => {
    let rows = 0, mems = 0, viaReturn = 0, pendingRows = 0, mendedMem = 0, goneRows = 0, homeMem = 0;
    for (const name of ['random', 'careful', 'always-cool', 'always-warm', 'repent', 'cool-then-warm', 'tap-left']) for (let seed = 1; seed <= 40; seed++) {
      const r = SIM.rng(seed ^ 0x5bd1e995), moved = []; let s = newSeason(seed);
      const take = a => { const v = { ...s.vil }, left = s.left; act(s, a); moved.push({ g: s.vil.grain - v.grain, c: s.vil.coins - v.coins, f: s.vil.folk - v.folk, ch: s.vil.cheer - v.cheer, gone: s.left - left }); };
      for (let k = 0; k < 4; k++) {
        for (let g = 0; !s.done; g++) {
          const c = card(s);
          if (c.kind === 'day' && s.season > 1) {
            const m = BOOK.memory(toSave(s));
            if (m) {
              const log = flat(s), e = log.findLast(x => x.kind === 'day' && x.id === c.id && x.season < s.season), want = expectOutcome(s, log, e, moved);
              assert.equal(log.length, moved.length); mems++; if (want.ids.some(id => id.startsWith('ret.'))) viaReturn++; if (want.mended) mendedMem++; if (want.home) homeMem++;
              assert.deepEqual([m.season, m.day, m.heard, m.mended, m.shut, m.pending, m.gone, m.home, m.delta], [e.season, e.day, want.heard, want.mended, want.shut, want.pending, want.gone, want.home, want.delta], `${name} ${seed} season ${s.season} day ${s.day} ${c.id}: the memory of season ${e.season} day ${e.day} (${want.ids})`);
            }
          }
          if (g % 5 === 0 && s.log.length) {
            const d = BOOK.ledger(toSave(s)), log = flat(s);
            for (const row of [...d.sun, ...d.moon, ...d.blur, ...d.own]) {
              const e = log.find(x => x.season === s.season && x.day === row.day && x.id === row.id && SIM.DECIDE.has(x.kind)), want = expectOutcome(s, log, e, moved);
              rows++; if (want.gone) goneRows++; if (want.pending) pendingRows++;
              assert.deepEqual([row.pick, row.heard, row.mended, row.shut, row.pending, row.gone, row.home, row.delta], [e.pick, want.heard, want.mended, want.shut, want.pending, want.gone, want.home, want.delta], `${name} ${seed} season ${s.season} day ${s.day}: the ledger row of day ${row.day} ${row.id} (${want.ids})`);
            }
          }
          if (!SIM.DECIDE.has(c.kind)) { take('n'); continue; }
          let p = BOTS[name](s, c, r); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right; take(legal(s, p));
        }
        if (k < 3) s = SIM.nextSeason(s);
      }
    }
    assert.ok(rows > 5000 && mems > 2000 && viaReturn > 50 && pendingRows > 500 && mendedMem > 20 && goneRows > 50 && homeMem > 50, `memories of a family now home ${homeMem}, rows ${rows}, memories ${mems}, with a return ${viaReturn}, pending rows ${pendingRows}, mended memories ${mendedMem}, rows with a family gone ${goneRows}`);
  });
  line('review 5. a family that left and came home is told as home (always-sun, seed 1: the wood of spring, met again in winter)', () => {
    let s = newSeason(1), told = null, left = null;
    for (let k = 0; k < 4; k++) {
      while (!s.done) { const c = card(s); if (c.kind === 'day' && c.id === 'wood' && s.season === 4) told = BOOK.memory(toSave(s)); act(s, SIM.DECIDE.has(c.kind) ? legal(s, 'w') : 'n'); }
      if (k === 0) left = s.items.find(i => i.kind === 'empty' && i.id === 'wood');
      if (k < 3) s = SIM.nextSeason(s);
    }
    assert.ok(left && s.past.some(i => i.kind === 'home' && i.id === 'wood' && i.season === 1), 'the case does not arise: no family left over the wood and came home');
    assert.deepEqual([told?.season, told?.gone, told?.home], [1, 1, 1], JSON.stringify(told));
    for (const tb of [words.tables.en, words.tables.tr]) assert.ok(tb.cameHome && tb['cameHome.one']);
    assert.match(PAGE, /o\.home \? t\.count\('cameHome', o\.home/);
  });
  line('recap: the choices that mattered are the day\'s cards and visits, never the answer to an ask, which stands under the choice it answers', () => {
    // seed 3, the easy road and then regret: the third choice is the potter's, not the family's second answer
    const s = newSeason(3); for (const a of 'ccccnccccwwwwwwwwnwnwwwnnwnwnnnnnw') act(s, a);
    assert.deepEqual(BOOK.recap(toSave(s)).choices.map(c => [c.day, c.who]), [[2, 'family'], [3, 'purse'], [4, 'potter']]);
    let answered = 0;
    for (const name of ['repent', 'alternate', 'random', 'always-warm']) for (const y of years(name, 60, 4)) for (const s of y) {
      const all = BOOK.recap(toSave(s), 99).choices, log = s.log.filter(e => e.kind === 'day' || e.kind === 'return');
      assert.ok(all.length <= log.length, `${name}: ${all.length} choices told, ${log.length} made`);
      assert.deepEqual(all.filter(c => !log.some(e => e.day === c.day)), []);
      if (s.log.some(e => e.kind === 'ask')) answered++;
      for (const c of all) assert.ok(!all.some(o => o !== c && o.then?.some(p => p.style === 'chose' && c.lines.some(l => l.key === p.key)) && o.day < c.day && c.lines[0].key.startsWith('later.')), `${name} day ${c.day}: ${c.lines[0].key} is told twice`);
    }
    assert.ok(answered > 100, `seasons with an answered ask ${answered}`);
  });
  line('cause: an old door left shut is not told as a wall that became a door; one wall of the year is told as one', () => {
    let still = 0, became = 0, one = 0, more = 0;
    for (const name of ['tap-left', 'random', 'always-cool', 'alternate']) for (let seed = 1; seed <= 60; seed++) {
      const r = SIM.rng(seed ^ 0x5bd1e995); let s = newSeason(seed);
      for (let k = 0; k < 6; k++) {
        const doors = new Map(); // day -> doors standing before that day's shut
        while (!s.done) {
          const c = card(s); if (!SIM.DECIDE.has(c.kind)) { act(s, 'n'); continue; }
          const was = s.past.filter(i => i.kind === 'door').map(i => `${i.season}:${i.day}:${i.id}:${!!i.ret}`);
          let p = BOTS[name](s, c, r); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right; act(s, legal(s, p));
          if (s.log.at(-1).mark === 'shut' && !doors.has(`${c.day}:${c.id}`)) doors.set(`${c.day}:${c.id}`, was.includes(`${c.fromSeason}:${c.from}:${c.root}:${!!c.ret}`));
        }
        const w = BOOK.cause(toSave(s)).season, first = s.log.find(e => SIM.DECIDE.has(e.kind) && ['self', 'shut', 'mend'].includes(e.mark));
        if (['oldDoor', 'oldDoorStill'].includes(w.kind)) { const was = doors.get(`${first.day}:${first.id}`); assert.equal(w.kind, was ? 'oldDoorStill' : 'oldDoor', `${name} ${seed} season ${s.season} day ${w.day}`); if (was) still++; else became++; }
        if (k < 5) s = SIM.nextSeason(s);
      }
    }
    assert.ok(still > 5 && became > 5, `still shut ${still}, shut that day ${became}`);
    for (const seed of [22, 43, 68]) { const y = yearOf('always-warm', seed, {}, 4), c = BOOK.cause(toSave(y[3])).year; assert.deepEqual([c.kind, c.walls], ['gates', 1], `seed ${seed}`); }
    for (const name of ['repent', 'cool-then-warm', 'always-warm']) for (let seed = 1; seed <= 200; seed++) for (const s of [yearOf(name, seed, {}, 8)].flatMap(y => [y[3], y[7]]).filter(Boolean)) { const c = BOOK.cause(toSave(s)).year; if (c.kind !== 'gates') continue; const built = flat(s).filter(e => e.season > s.season - 4 && e.mark === 'self').length; assert.equal(c.walls, built); if (built > 1) more++; else one++; }
    assert.ok(more >= 1 && one > 5, `years with several walls ${more}, with one ${one}`);
    for (const tb of [words.tables.en, words.tables.tr]) for (const k of ['why_oldDoorStill', 'why_oldDoorStillShort', 'whyY_gates.one']) assert.ok(tb[k], k);
    assert.match(PAGE, /t\.count\('whyY_gates', y\.walls/);
  });
  line('the day a season met its aim is recorded, and is the first day the log had it met', () => {
    let n = 0, never = 0;
    for (const name of ['careful', 'random']) for (let seed = 1; seed <= 60; seed++) {
      const r = SIM.rng(seed ^ 0x5bd1e995); let s = newSeason(seed);
      for (let k = 0; k < 4; k++) {
        let day = null;
        while (!s.done) { const c = card(s), d = s.day; if (!SIM.DECIDE.has(c.kind)) act(s, 'n'); else { let p = BOTS[name](s, c, r); if (p === 'L') p = sides(s).left; if (p === 'R') p = sides(s).right; act(s, legal(s, p)); } if (day === null && SIM.aim(s).key !== 'stay' && SIM.aim(s).met) day = d; }
        assert.equal(BOOK.aimDay(toSave(s)), day, `${name} ${seed} season ${s.season}`); if (day) n++; else never++;
        if (k < 3) s = SIM.nextSeason(s);
      }
    }
    assert.ok(n > 100 && never > 100, `met ${n}, never or no day ${never}`);
    assert.match(PAGE, /aimDay: aimDay\(toSave\(s\), sim\)/);
  });
  line('review 5. the two cases of the review: a door mended on a return is not told as shut; a row does not wait for another choice of its morning', () => {
    // seed 1: the moon all spring; in summer the sun at the returning apple boy's door (and the moon elsewhere)
    let s = BOTMOD.play('always-cool', 1), mendedAt = null, told = null;
    s = SIM.nextSeason(s);
    while (!s.done) {
      const c = card(s);
      if (c.kind === 'day' && c.id === 'apples') told = BOOK.memory(toSave(s));
      if (!SIM.DECIDE.has(c.kind)) { act(s, 'n'); continue; }
      const p = legal(s, c.kind === 'return' && c.root === 'apples' ? 'w' : 'c'); act(s, p);
      if (c.kind === 'return' && c.root === 'apples' && s.log.at(-1).mark === 'mend') mendedAt = c.day;
    }
    assert.ok(mendedAt !== null && told, `the case does not arise as the review describes it (mended ${mendedAt}, apples met again ${!!told})`);
    assert.deepEqual([told.season, told.mended, told.shut], [1, true, false], `the memory of spring's apples after the door was mended on day ${mendedAt}`);
    // seed 1: the sun whenever it can be paid in spring; summer day 1: the stranger's return helped, the scale set fair
    let v = BOTMOD.play('always-warm', 1); v = SIM.nextSeason(v);
    while (!v.done && v.day === 1) { const c = card(v); act(v, SIM.DECIDE.has(c.kind) ? legal(v, 'w') : 'n'); }
    const d = BOOK.ledger(toSave(v)), all = [...d.sun, ...d.moon, ...d.blur, ...d.own], ret = all.find(x => x.id.startsWith('ret.')), day = all.find(x => !x.id.startsWith('ret.') && x.day === 1);
    assert.ok(ret && day, `summer day 1 of seed 1 has no return and day card (${all.map(x => x.id)})`);
    assert.equal(day.pending, true, 'the day card of that morning has news on its way');
    assert.equal(ret.pending, false, `the return's row waits for the other choice's news (${ret.id})`);
  });
  line('review 1, 3. the dawn cutoff: a malformed save has none; a marker counts only in its exact shape, for this village, within the seasons dealt; a village keeps the cutoff it has', () => {
    const good = { v: 3, seasons: [{ seed: 3, acts: [], r: 3 }, { seed: 4, acts: [], r: 3 }, { seed: 5, acts: [], r: 3 }, { seed: 6, acts: [], r: 3 }] };
    for (const bad of [null, undefined, 0, 7, 'x', [], {}, { v: 3 }, { v: 3, seasons: null }, { v: 3, seasons: [] }, { v: 3, seasons: [null] }, { v: 3, seasons: [7] }, { v: 3, seasons: [{}] }, { v: 3, seasons: [{ seed: 'a', acts: [] }] }, { v: 3, seasons: [{ seed: 1, acts: 'ww', r: 3 }] }, { v: 3, seasons: [{ seed: 1, acts: [], r: 9 }] }, { v: 9, seasons: [{ seed: 1, acts: [], r: 3 }] }, { v: 1 }, { v: 1, seed: null, acts: [] }, { v: 2, seasons: [null] }]) {
      assert.equal(BOOK.dawnCut(bad, null), null, `a cutoff for ${JSON.stringify(bad)}`);
      assert.equal(BOOK.dawnCut(bad, { v: 1, list: [[1, 1]] }), null);
      assert.equal(fromSave(bad), null);
    }
    assert.deepEqual(BOOK.dawnCut(good, null), { seed: 3, seasons: 4, from: 5, kept: false });
    assert.deepEqual(BOOK.dawnCut({ v: 1, seed: 5, acts: ['w'] }, null), { seed: 5, seasons: 1, from: 2, kept: false });
    assert.deepEqual(BOOK.dawnCut(good, { v: 1, list: [[9, 1], [3, 1]] }), { seed: 3, seasons: 4, from: 1, kept: true });
    // none of these is this village's cutoff: each reads as no marker (every season dealt keeps the old goal)
    for (const m of [{ v: 99, seed: 3, from: 0 }, { v: 1, seed: 3, from: 1 }, { v: 99, list: [[3, 1]] }, { v: 1, list: [[3, 0]] }, { v: 1, list: [[3, 6]] }, { v: 1, list: [[3, 1.5]] }, { v: 1, list: [[3, '1']] }, { v: 1, list: [['3', 1]] }, { v: 1, list: [[4, 1]] }, { v: 1, list: [[3, 1], [3, 2]] }, { v: 1, list: [[3, 1, 1]] }, { v: 1, list: [[3, 1]], extra: 1 }, { v: 1, list: { 3: 1 } }, { v: 1, list: [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1]] }, [[3, 1]], 'x', 3, { v: 1, list: [null] }, { v: 1, list: [[3, 99]] }])
      assert.deepEqual(BOOK.dawnCut(good, m), { seed: 3, seasons: 4, from: 5, kept: false }, `accepted ${JSON.stringify(m)}`);
    // a missed winter aim stays missed under any of them: goal three, two possible
    let old = null; for (let seed = 1; seed < 80 && !old; seed++) { const y = BOTMOD.playYear('careful', seed, undefined, 4); if (SIM.aim(y[3]).possible === 2) old = y; }
    const sv = toSave(old[3]);
    for (const m of [null, { v: 99, seed: old[0].seed, from: 0 }, { v: 1, list: [[old[0].seed, 0]] }, { v: 1, list: [[old[0].seed + 1, 1]] }]) { const a = SIM.aim(fromSave(sv, { dawnFrom: BOOK.dawnCut(sv, m).from })); assert.equal(a.goal, 3); assert.equal(a.met, false, `a missed aim met under ${JSON.stringify(m)}`); }
    // writing: once for a village; never another cutoff for it; a new village replaces its own seed's entry; four are kept
    assert.deepEqual(BOOK.aimsWith(null, 3, 5), { v: 1, list: [[3, 5]] });
    assert.deepEqual(BOOK.aimsWith({ v: 99 }, 3, 5), { v: 1, list: [[3, 5]] });
    for (const seed of [1.5, -1, NaN]) assert.equal(BOOK.aimsWith({ v: 1, list: [[3, 5]] }, seed, 1), null, 'an entry the reader refuses would lose every other village its cutoff');
    assert.equal(BOOK.aimsWith({ v: 1, list: [[3, 5]] }, 3, 2), null, 'a village with a cutoff was given another');
    assert.deepEqual(BOOK.aimsWith({ v: 1, list: [[3, 5]] }, 8, 1, true), { v: 1, list: [[3, 5], [8, 1]] }, 'a new village took another village\'s cutoff away');
    assert.deepEqual(BOOK.aimsWith({ v: 1, list: [[3, 5]] }, 3, 1, true), { v: 1, list: [[3, 1]] });
    assert.deepEqual(BOOK.aimsWith({ v: 1, list: [[1, 1], [2, 1], [3, 1], [4, 1]] }, 5, 1, true), { v: 1, list: [[2, 1], [3, 1], [4, 1], [5, 1]] });
    // two tabs: tab A begins village 8 while tab B plays village 3; A then takes up B's save: village 3 keeps its cutoff
    let stored = BOOK.aimsWith(null, 3, 2); stored = BOOK.aimsWith(stored, 8, 1, true) ?? stored;
    assert.equal(BOOK.dawnCut(good, stored).from, 2); assert.equal(BOOK.aimsWith(stored, 3, 5), null);
  });
  line('review 2. winter aims agree: the harder aim is never easier than the village aim and never met without it, also in a winter dealt before the change', () => {
    let grand = 0, both = 0;
    for (const name of ['careful', 'random', 'always-warm', 'tap-left']) for (let seed = 1; seed <= 150; seed++) for (const dawnFrom of [1, 5, 9]) {
      const y = yearOf(name, seed, { dawnFrom }, 8);
      for (const s of y) {
        const a = SIM.aim(s), x = BOOK.stretch(s);
        assert.ok(!x.met || a.met, `${name} ${seed} season ${s.season} from ${dawnFrom}: the harder aim met, the village aim missed`);
        if (a.key !== 'dawn') continue;
        assert.ok(x.goal >= a.goal, `${name} ${seed} season ${s.season} from ${dawnFrom}: harder goal ${x.goal} under the village goal ${a.goal}`);
        if (a.possible < a.goal) { grand++; assert.equal(x.met, false); assert.equal(a.met, false); assert.equal(x.failed, true); }
        if (x.met) both++;
      }
    }
    assert.ok(grand > 300 && both > 300, `winters that cannot meet three: ${grand}; harder aim met: ${both}`);
  });
  line('review 7. a year closed with gates and no wall: "this year" is said only when the log has a wall built in that year (seed 22, and many villages)', () => {
    const seen = { gates: 0, oldGates: 0 }; let s22 = null;
    for (const name of ['always-warm', 'repent']) for (let seed = 1; seed <= 600; seed++) {
      const y = yearOf(name, seed, {}, 8);
      for (const s of [y[3], y[7]]) {
        if (!s) continue;
        const kind = BOOK.cause(toSave(s)).year.kind; if (name === 'always-warm' && seed === 22 && s.season === 8) s22 = kind;
        if (!(kind in seen)) continue;
        seen[kind]++;
        const built = flat(s).some(e => e.season > s.season - 4 && e.mark === 'self');
        assert.equal(kind, built ? 'gates' : 'oldGates', `${name} ${seed} season ${s.season}: ${kind}, a wall built this year: ${built}`);
      }
    }
    assert.equal(s22, 'oldGates', 'seed 22, the sun whenever it can be paid: the year-two garden');
    assert.ok(seen.gates > 10 && seen.oldGates > 10, JSON.stringify(seen));
  });
  line('polish 11. stretch aims: read from the season, harder than the village aims, seldom met by a coin flip', () => {
    const rate = {};
    for (const name of ['careful', 'careful-gifts', 'random']) { const met = [0, 0, 0, 0], n = [0, 0, 0, 0]; for (const y of years(name, 150)) y.forEach((s, k) => { const st = BOOK.stretch(s), a = SIM.aim(s); assert.equal(st.key, a.key); assert.ok(!st.met || a.met, 'a stretch aim met without the village aim'); n[k % 4]++; if (st.met) met[k % 4]++; }); rate[name] = met.map((m, k) => m / n[k]); }
    console.log(`     stretch aims met (spring, summer, autumn, winter): careful ${rate.careful.map(x => Math.round(x * 100) + '%').join(' ')}; careful-gifts ${rate['careful-gifts'].map(x => Math.round(x * 100) + '%').join(' ')}; random ${rate.random.map(x => Math.round(x * 100) + '%').join(' ')}`);
    assert.ok(rate.careful[0] > 0.3 && rate.careful[0] < 0.7 && rate['careful-gifts'][0] > rate.careful[0], `spring: careful ${rate.careful[0]}, taking thanks as grain ${rate['careful-gifts'][0]}`);
    assert.ok(rate.careful[1] >= 0.95 && rate.careful[2] >= 0.95 && rate.careful[3] >= 0.95, 'a careful keeper cannot reach a stretch aim');
    // a coin flip: rarely the count aims; the winter one in about a fifth (two hard days of two sides each in half the winters)
    assert.ok(rate.random[0] < 0.15 && rate.random[1] < 0.1 && rate.random[2] < 0.1 && rate.random[3] < 0.35, `random meets a stretch aim: ${rate.random}`);
    for (const k of ['stay', 'trees', 'help', 'dawn']) for (const pre of ['aim', 'aimc', 'aimx']) for (const l of ['en', 'tr']) assert.ok(words.tables[l][`${pre}_${k}`], `${l} ${pre}_${k}`);
  });
  line('polish page: news cards take the room their words need; floats stand beside counts; settings change no rule', () => {
    assert.match(PAGE, /plan = quietPlan\(shown\.rows/); assert.match(PAGE, /quiet: shown && quiet\(shown\.c\) \? quietBox : null/);
    assert.match(PAGE, /floatBox\[k\] = /); assert.ok(!/y \+ 18 - \(reduced \? 0 : age \* 10\)/.test(PAGE), 'the float still rises through its count');
    // every setting of this round is read by the page only: sim.js and the save know none of them
    const SIMSRC = readFileSync(new URL('./sim.js', import.meta.url), 'utf8');
    for (const id of ['forecast', 'news', 'memory', 'ledger', 'aims', 'year2', 'later']) { assert.match(PAGE, new RegExp(`\\b${id}: \\{ values: \\[`), `no setting ${id}`); assert.ok(!new RegExp(`setOn\\(|opts\\.get\\(`).test(SIMSRC)); for (const l of ['en', 'tr']) assert.ok(words.tables[l][`set_${id}`], `${l} set_${id}`); }
    assert.match(PAGE, /news: \{ values: \['one', 'together'\], def: 'one' \}/); assert.match(PAGE, /aims: \{ values: \['village', 'stretch'\], def: 'village' \}/); assert.match(PAGE, /year2: \{ values: \['told', 'remembered'\], def: 'told' \}/);
    // a morning read together makes one ack for each card, then one write
    assert.match(PAGE, /for \(let i = 0, n = shown\.multi \?\? 1; i < n; i\+\+\) \{\s*const c = card\(s\); if \(!c \|\| !quiet\(c\)\) break;\s*ack\(s\);/);
    assert.match(PAGE, /const AIMS_KEY = 'advisors:aims';/);
    // review 7: a dawn cue is cancelled when the screen changes; review 3: the marker is read again before it is written, and a new village's only after its save stands
    assert.match(PAGE, /clearTimeout\(dawnTimer\); dawnTimer = 0; dawnAt = -9;/); assert.match(PAGE, /const next = aimsWith\(readJson\(AIMS_KEY, null\), seed, from, fresh\);/); assert.match(PAGE, /if \(store\(\) && !next && !unsaved\) keepAims\(s\.seed, 1, true\);/);
    assert.match(PAGE, /if \(snap\?\.multi > 1 && !\(L\.plan\?\.fits\)\) \{ setShown\(snapshot\(snap\.multi - 1\)\); return; \}/); assert.ok(!/writeJson\(SAVE_KEY, [^)]*dawn/.test(PAGE));
    assert.match(PAGE, /c\.kind === 'story' \? 'hives'/, 'the story card still shows the sacks');
  });
}

console.log(`\n${passed} passed, ${failed} failed${mutate ? ` (mutation: ${mutate})` : ''}`);
process.exit(failed ? 1 : 0);
