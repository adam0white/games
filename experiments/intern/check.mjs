// Node acceptance checks for Intern to CEO: node experiments/intern/check.mjs [--mutate=NAME]
// Every check has at least one deliberately broken version; `--mutate=NAME` runs that check against it and must exit 1.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as rules from './sim.js';
import * as old from './sim-v1.js';
import * as skins from './themes.js';
import * as growth from './growth.js';
import { renderArt } from './art.js';
import * as maps from './map.js';
import * as saves from './save.js';
import { readFileSync } from 'node:fs';
import { play, choose, longestGap, BOTS, TAPS } from './bots.mjs';
import * as cards from '../small/marks.js';

const STAGES = ['bench', 'workshop', 'business', 'company', 'conglomerate', 'world', 'planets'];
const SCENES = ['title', ...STAGES, 'finish'];
const RESOURCES = ['cash', 'parts', 'reused', 'newParts', 'trust', 'crews', 'branches', 'stores',
  'freight', 'depots', 'kits', 'relays', 'worlds', 'ready'];
const LANGS = ['en', 'tr'];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const holes = text => [...new Set([...String(text).matchAll(/\{(\w+)\}/g)].map(m => m[1]))].sort();
const HOUR = 3600;
const minutes = n => (n / 60).toFixed(1);

// The exact input for a unit, as a careful hand sets it.
function fit(sim, state, off = 0) {
  if (state.bench.phase === 'lit') state = sim.act(state, 'next');
  if (state.bench.phase === 'closed') state = sim.act(state, 'open');
  const b = state.bench;
  state = sim.act(state, 'adjust', b.target + b.spring + off);
  state = sim.act(sim.advance(state, 2.1), 'test');
  return state;
}
const settled = (sim, state) => sim.advance(state, 2.1);
const reach = (sim, stage, seed = 1) => {
  const { state } = play('sensible', { sim, seed, until: s => s.stage === stage });
  assert.equal(state.stage, stage, `the scripted player did not reach chapter ${stage + 1}`);
  return state;
};
// Positions along one whole run, a few inputs apart, so every kind of moment is represented.
function samples(sim, seed = 1, every = 9) {
  const out = [];
  let n = 0;
  const { state } = play('sensible', { sim, seed, until: s => { if (n++ % every === 0) out.push(s); return false; } });
  out.push(state);
  return out;
}
const counters = s => [s.lit, s.coins, s.salvage, s.trust, s.recovered, s.bought, s.hand.n, s.std[0], s.std[1], s.learn[1], s.learn[2],
  s.jig, s.gauge, s.crews.length, ...s.crews.map(c => c.hands), ...s.sites.map(site => site.done)];
const choicesOf = s => ({ stage: s.stage, method: s.method, policy: s.policy, jig: s.jig, gauge: s.gauge, crews: s.crews.map(c => c.hands),
  bound: s.crews.map(c => (c.to >= 0 ? c.to : c.site)), gaugeAt: s.bench.phase === 'open' ? s.bench.gauge : -1, coachDone: s.coachDone, habit: s.habit,
  shown: s.shown.join(), hand: s.hand.n });

// A round 1 run, played on the frozen round 1 rules, to make real old saves.
function oldRun(until, seed = 1) {
  let s = old.create(seed);
  const tap = (...a) => { s = old.act(old.advance(s, 2), ...a); };
  const repair = () => { if (s.bench.phase === 'lit') tap('next'); tap('open'); tap('adjust', s.bench.target); tap('test'); };
  for (let guard = 0; guard < 4000 && !s.done && !until(s); guard++) {
    const v = old.view(s);
    if (s.solo) { s = old.advance(s, 1); continue; }
    if (v.canHandoff) { tap('handoff'); continue; }
    if (s.stage === 0) { repair(); continue; }
    if (!s.order) { tap(v.canA && s.completed[s.stage] % 2 === 0 ? 'a' : v.canB ? 'b' : 'a'); continue; }
    s = old.advance(s, 1);
  }
  return s;
}

const checks = {
  'every theme has the same complete word tables in English and Turkish'(ctx) {
    const { THEME_IDS, THEMES, COMMON } = ctx.themes, { GROWTH, NOUNS } = ctx.growth;
    assert.deepEqual(THEME_IDS, Object.keys(THEMES), 'the theme list and the tables differ');
    assert.equal(THEME_IDS[0], 'lamp', 'the lamp theme is no longer the first and default');
    const reference = THEMES.lamp.en, keys = Object.keys(reference).sort();
    assert.deepEqual(Object.keys(COMMON.tr).sort(), Object.keys(COMMON.en).sort(), 'the shared tables differ');
    assert.deepEqual(Object.keys(GROWTH.tr).sort(), Object.keys(GROWTH.en).sort(), 'the round 2 tables differ');
    const nouns = Object.keys(NOUNS.lamp.en).sort();
    for (const key of Object.keys(GROWTH.en)) {
      assert.ok(!Object.hasOwn(COMMON.en, key) && !Object.hasOwn(reference, key), `the round 2 key ${key} hides an older line`);
      for (const lang of LANGS) assert.ok(typeof GROWTH[lang][key] === 'string' && GROWTH[lang][key].trim(), `${lang} ${key} is empty`);
      const want = holes(GROWTH.en[key]).filter(h => !nouns.includes(h));
      assert.deepEqual(holes(GROWTH.tr[key]).filter(h => !nouns.includes(h)), want, `${key}: Turkish and English ask for different values`);
    }
    for (const id of THEME_IDS) {
      assert.ok(COMMON.en[id] && COMMON.tr[id], `theme ${id} has no name`);
      for (const lang of LANGS) {
        assert.deepEqual(Object.keys(NOUNS[id][lang]).sort(), nouns, `${id} ${lang}: the nouns differ`);
        for (const word of Object.values(NOUNS[id][lang])) assert.ok(typeof word === 'string' && word.trim(), `${id} ${lang}: an empty noun`);
        const table = THEMES[id][lang];
        for (const key of keys) assert.ok(typeof table[key] === 'string' && table[key].trim(), `${id} ${lang} is missing ${key}`);
        for (const key of Object.keys(table)) {
          assert.ok(Object.hasOwn(reference, key), `${id} ${lang} has the stray key ${key}`);
          assert.ok(!Object.hasOwn(COMMON.en, key), `${id} ${lang} hides the shared key ${key}`);
          assert.deepEqual(holes(table[key]), holes(reference[key]), `${id} ${lang} ${key}: placeholders differ`);
        }
        const units = THEMES[id].units[lang];
        for (const key of RESOURCES) {
          const unit = units[key];
          const ok = lang === 'tr' ? typeof unit === 'string' && unit.trim()
            : Array.isArray(unit) && unit.length >= 1 && unit.length <= 2 && unit.every(word => word.trim());
          assert.ok(ok, `${id} ${lang} is missing the unit for ${key}`);
        }
      }
    }
    console.log(`     ${THEME_IDS.length} themes × ${LANGS.length} languages × ${keys.length} keys, ${Object.keys(COMMON.en).length} shared, ${Object.keys(GROWTH.en).length} for round 2`);
  },

  'every line the people can say exists, in both languages, for a whole run'(ctx) {
    const { GROWTH } = ctx.growth;
    const said = new Set();
    for (const name of ['sensible', 'coach-trust', 'rough', 'manager-no-bench', 'fixture-both', 'policy-large', 'method-buy', 'bench-specialist']) {
      play(name, { sim: ctx.sim, seed: 4, maxSeconds: 1500, until: s => { said.add(s.said.k); return false; } });
    }
    // A miss let through while coaching: the third habit.
    let s = ctx.sim.create(2);
    for (let i = 0; i < 4; i++) s = settled(ctx.sim, fit(ctx.sim, s));
    s = ctx.sim.advance(ctx.sim.act(ctx.sim.act(s, 'next'), 'handoff'), 15);
    s = ctx.sim.act(s, 'test'); said.add(s.said.k);
    assert.equal(s.coached.missed, 1, 'testing her first setting as it stood was not a miss');
    assert.ok(said.size >= 24, `only ${said.size} different lines were spoken`);
    for (const k of [...said, 'habit_wary', 'habit_careful', 'habit_confident', 'rushDone']) {
      for (const lang of LANGS) assert.ok(GROWTH[lang]['say_' + k], `${lang} has no line for ${k}`);
    }
    console.log(`     ${said.size} different lines over eight kinds of player`);
  },

  'every scene and both maps draw in every theme'(ctx) {
    const street = reach(ctx.sim, 1), mid = play('sensible', { sim: ctx.sim, until: s => s.stage === 1 && s.sites[0].flag[1] > 0 }).state;
    const town = play('sensible', { sim: ctx.sim, until: s => s.stage === 2 && s.crews.length === 3 }).state;
    for (const theme of ctx.themes.THEME_IDS) {
      for (const look of ['print', 'blueprint']) {
        for (const scene of SCENES) {
          const svg = renderArt({ scene, theme, look, phase: 'open', method: 'kind1', dial: 4.3, target: 6.1, lit: 2 });
          assert.ok(svg.includes('<svg') && !/NaN|undefined/.test(svg), `${theme} ${look} ${scene} did not draw`);
        }
      }
      for (const s of [street, mid, town]) {
        const svg = ctx.map.renderMap(s, ctx.sim.view(s), { theme, names: ctx.sim.TOWN.map(String), label: 'map' });
        assert.ok(svg.includes('<svg') && !/NaN|undefined/.test(svg), `${theme}: the map did not draw`);
      }
    }
    const shown = ctx.map.places(mid, 0);
    assert.equal(shown.filter(p => p === 'lit').length, mid.sites[0].done, 'the street shows a different number lit than the count');
    assert.equal(shown.filter(p => p === 'flag').length, mid.sites[0].flag[1] + mid.sites[0].flag[2], 'the street shows a different number flagged');
  },

  'a test with nothing adjusted is a miss, earns nothing and costs two seconds'(ctx) {
    const sim = ctx.sim;
    let units = 0;
    for (let seed = 1; seed <= 150; seed++) {
      let s = sim.act(sim.create(seed), 'open');
      for (let n = 0; n < 6; n++) {
        const blind = sim.act(s, 'test');
        assert.equal(blind.bench.failed, true, `seed ${seed} unit ${n}: an untouched test passed`);
        assert.deepEqual([blind.hand.n, blind.shown.join(), blind.lit, blind.coins], [s.hand.n, s.shown.join(), s.lit, s.coins], 'a blind test earned something');
        assert.equal(sim.view(blind).lockEta, sim.LOCK / 1000, 'a miss did not cost its two seconds');
        assert.equal(sim.act(blind, 'test').hand.misses, blind.hand.misses, 'the bench took a second test during the pause');
        assert.ok(Math.abs(s.bench.gauge - s.bench.target - s.bench.spring) >= 20, 'a unit started near its mark');
        s = sim.act(sim.act(settled(sim, fit(sim, s)), 'next'), 'open');
        units++;
      }
    }
    // The same at the workshop bench: a street unit and a flagged one.
    const shop = play('sensible', { sim, until: s => s.stage === 1 && sim.view(s).piled > 0 && s.bench.phase === 'closed' }).state;
    const opened = sim.act(shop, 'open');
    assert.equal(opened.bench.src, 'pile', 'the bench did not take the flagged unit first');
    const blind = sim.act(opened, 'test');
    assert.deepEqual([blind.bench.failed, blind.coins, blind.lit, blind.learn.join()], [true, opened.coins, opened.lit, opened.learn.join()]);
    console.log(`     ${units} units over 150 seeds`);
  },

  'precision is continuous: every step nearer the mark is a better fit, and the best fit becomes the standard'(ctx) {
    const sim = ctx.sim;
    const start = sim.act(sim.create(5), 'open');
    let last = 101;
    for (let off = 0; off <= start.bench.band; off++) {
      const s = fit(sim, start, off);
      assert.equal(s.bench.phase, 'hold', `${off} from the mark did not hold`);
      assert.ok(s.bench.quality < last, `${off} from the mark is no worse than ${off - 1}`);
      last = s.bench.quality;
    }
    assert.equal(fit(sim, start, start.bench.band + 1).bench.failed, true, 'one step outside the band held');
    assert.equal(fit(sim, start, 0).bench.quality, 100);
    // A rough lesson, then an exact one on the same shape: the standard rises and never falls back.
    let s = settled(sim, fit(sim, sim.create(5), 9));
    const kind = s.bench.kind, rough = s.std[kind];
    for (let i = 0; i < 3; i++) {
      s = sim.act(sim.act(s, 'next'), 'open');
      s = settled(sim, fit(sim, s, s.bench.kind === kind ? 0 : 9));
    }
    assert.ok(rough < 80 && s.std[kind] === 100, 'an exact lesson did not raise the standard');
    // The standard changes the work: a workshop taught roughly is slower per unit.
    const fine = reach(sim, 1), coarse = play('rough', { sim, until: x => x.stage === 1 }).state;
    assert.ok(sim.view(coarse).cycle[0] > sim.view(fine).cycle[0], 'rough lessons cost the workshop nothing');
    assert.ok(sim.view(coarse).quality[0] < sim.view(fine).quality[0], 'rough lessons made the same fits');
  },

  'the first handoff needs four shown fits, two coached tries and a watched solo: never under 30 s'(ctx) {
    const sim = ctx.sim;
    let s = sim.create(3);
    for (let i = 0; i < 3; i++) {
      assert.equal(sim.canHandoff(s), false, `handoff offered after ${i} lessons`);
      s = sim.act(settled(sim, fit(sim, s)), 'next');
    }
    assert.equal(sim.act(s, 'handoff').coach, null, 'coaching began before both shapes were shown twice');
    s = sim.act(settled(sim, fit(sim, s)), 'next');
    s = sim.act(s, 'handoff');
    assert.ok(s.coach && s.stage === 0 && !s.solo, 'the first handoff press did not start coaching');
    assert.equal(sim.act(s, 'handoff').solo, null, 'the solo could start while Mina was still being coached');
    // The fastest possible player: an input every tenth of a second, never wrong.
    for (const seed of SEEDS) {
      const quick = play('sensible', { sim, seed, pace: 0.1, until: x => x.stage === 1 });
      assert.ok(quick.marks[1] >= 30, `seed ${seed}: a player with instant hands handed over at ${quick.marks[1]} s`);
      const trusting = play('coach-trust', { sim, seed, pace: 0.1, until: x => x.stage === 1 });
      assert.ok(trusting.marks[1] >= 30, `seed ${seed}: a trusting player with instant hands handed over at ${trusting.marks[1]} s`);
    }
    console.log(`     instant hands, seed 1: ${play('sensible', { sim, pace: 0.1, until: x => x.stage === 1 }).marks[1].toFixed(1)} s`);
  },

  'the sensible player hands over between 50 and 120 s, is never left over 10 s with nothing to do in the first five minutes, and never waits over 30 s for a decision before minute ten'(ctx) {
    const sim = ctx.sim, rows = [];
    for (const seed of SEEDS) {
      const { marks, decisions, state } = play('sensible', { sim, seed });
      assert.ok(marks[1] >= 50 && marks[1] <= 120, `seed ${seed}: first handoff at ${marks[1]} s`);
      // Nothing to do or decide: Mina's watch (until it can be skipped or she asks) and her solo.
      let since = 0, longest = 0;
      play('sensible', { sim, seed, pace: 0.5, maxSeconds: 300, until: s => {
        const v = sim.view(s);
        const nothing = Boolean(s.solo) || Boolean(s.coach && s.bench.phase !== 'open' && !v.canSkip);
        if (!nothing) since = s.t; else longest = Math.max(longest, s.t - since);
        return false;
      } });
      assert.ok(longest <= 10000, `seed ${seed}: ${longest / 1000} s with nothing to do or decide in the first five minutes`);
      const gap = longestGap(decisions, marks[1], 600 - marks[1]);
      assert.ok(gap <= 30, `seed ${seed}: ${gap} s between decisions before minute ten`);
      assert.ok(marks[2] >= 180 && marks[2] <= 420, `seed ${seed}: second handoff at ${marks[2]} s`);
      assert.ok(marks[3] >= 540 && marks[3] <= 1080, `seed ${seed}: third handoff at ${marks[3]} s`);
      assert.ok(state.done && state.t / 1000 <= 2400, `seed ${seed}: the run did not end inside 40 minutes`);
      rows.push(gap);
    }
    console.log(`     longest wait by seed: ${rows.join(', ')} s`);
  },

  'doing nothing stalls every chapter, and pressing one control never moves a chapter on'(ctx) {
    const sim = ctx.sim;
    const starts = [sim.create(1), reach(sim, 1), reach(sim, 2), reach(sim, 3)];
    starts.forEach((from, chapter) => {
      const idle = play('idle', { sim, from, maxSeconds: HOUR }).state;
      assert.equal(idle.stage, chapter, `chapter ${chapter + 1}: doing nothing moved on`);
      assert.equal(sim.canHandoff(idle), false, `chapter ${chapter + 1}: doing nothing earned a handoff`);
      if (chapter === 0) assert.deepEqual([idle.lit, idle.coins, idle.hand.n], [0, 0, 0]);
      if (chapter === 1) {
        assert.ok(!sim.complete(idle, 0) && idle.sites[0].flag[1] > 0, 'the street finished itself: no flagged work waited for the player');
        assert.ok(idle.lit > from.lit, 'Mina stopped working when the player looked away');
      }
      if (chapter === 2) assert.equal(idle.lit, from.lit, 'crews chose their own district');
      if (chapter === 3) assert.equal(idle.late.completed[3], 0, 'an order started itself');
      for (const tap of Object.keys(TAPS)) {
        const five = play('idle', { sim, from, maxSeconds: 300 }).state;
        const { state } = play('idle', { sim, from, maxSeconds: 300, tap });
        assert.equal(state.stage, chapter, `chapter ${chapter + 1}: ${tap} moved the chapter on`);
        if (['tap-open', 'tap-test', 'tap-next', 'tap-handoff'].includes(tap)) {
          assert.ok(state.lit <= five.lit && state.coins <= five.coins && state.hand.n === from.hand.n,
            `chapter ${chapter + 1}: ${tap} earned something (${state.lit - five.lit} places, ${state.coins - five.coins} coins)`);
        }
        // Flipping a switch back and forth is a trade (places against coins or trust), never more of everything.
        if (['tap-method', 'tap-policy'].includes(tap)) {
          assert.ok(!(state.lit > five.lit && state.coins > five.coins) && state.hand.n === from.hand.n,
            `chapter ${chapter + 1}: ${tap} earned more of everything`);
        }
      }
    });
  },

  'absence: one long advance equals the same time in slices, loses nothing and decides nothing'(ctx) {
    const sim = ctx.sim;
    const all = samples(sim, 1, 7);
    assert.ok(all.length > 150, 'too few positions sampled');
    let compared = 0;
    for (const s of all) {
      let sliced = s;
      for (let i = 0; i < 4 * 45; i++) sliced = sim.advance(sliced, 0.25);
      assert.deepEqual(sim.advance(s, 45), sliced, `at ${s.t} ms: 45 s in one piece differs from 180 quarter-seconds`);
      for (const away of [3600, 10 * 365 * 86400]) {
        const back = sim.advance(s, away);
        const was = counters(s), now = counters(back);
        was.forEach((n, i) => assert.ok(now[i] >= n, `at ${s.t} ms: counter ${i} fell from ${n} to ${now[i]} over ${away} s away`));
        // A crew already sent arrives, and Mina's coached try reaches its question and waits there; no setting the
        // player made (an open unit's gauge included) may change.
        const before = choicesOf(s), after = { ...choicesOf(back), gaugeAt: s.bench.phase === 'open' ? back.bench.gauge : -1 };
        // The last coaching answer, already given and holding, settles into Mina's habit: the player's own choice.
        if (s.coach && s.bench.phase === 'hold') { after.habit = before.habit; after.coachDone = before.coachDone; after.shown = before.shown; after.hand = before.hand; }
        // A handoff already pressed finishes its watched solo: the chapter moves on by exactly one, by the player's press.
        if (s.solo || s.late?.solo) {
          assert.ok(back.stage - s.stage <= 1, `at ${s.t} ms: more than the pressed handoff happened`);
          for (const k of ['stage', 'crews', 'bound', 'gaugeAt']) after[k] = before[k];
        }
        assert.deepEqual(after, before, `at ${s.t} ms: ${away} s away changed a decision`);
        // Late chapters: an order the player started may finish; no order may start.
        if (s.late && back.late && !s.late.solo) {
          const sum = l => l.completed.reduce((a, n) => a + n, 0);
          assert.ok(back.late.order === null || back.late.order.start === s.late.order?.start, `at ${s.t} ms: an order started while away`);
          assert.ok(sum(back.late) - sum(s.late) <= (s.late.order ? 1 : 0), `at ${s.t} ms: more orders finished than were running`);
        }
        if (s.bench.phase === 'open') assert.equal(back.bench.phase, 'open', 'an open unit was tested or closed while away');
        // The ending may arrive only as the last order the player started lands.
        if (back.done !== s.done) assert.ok(s.stage === 6 && s.late.order && s.late.worlds === 2, 'the ending arrived without the player');
        compared++;
      }
    }
    // Ten years terminates because the work is finite; the summary lists what waits.
    const street = reach(sim, 1), later = sim.advance(street, 10 * 365 * 86400);
    const note = sim.summary(street, later);
    assert.ok(note.lit > 0 && note.waiting.includes('pile') && !note.waiting.includes('handoff'), 'the returning note lost the waiting work');
    assert.equal(later.stage, 1);
    console.log(`     ${all.length} positions, ${compared} absences`);
  },

  'each choice beats doing neither, and neither alternative is simply better'(ctx) {
    const sim = ctx.sim, rows = {};
    for (const seed of [1, 2, 3]) {
      const run = name => play(name, { sim, seed });
      const t3 = r => r.marks[3] ?? Infinity;
      const base = run('sensible');
      rows[seed] = minutes(t3(base));
      // Hands, crews and the jig: each makes the town faster than going without it.
      assert.ok(t3(base) < 0.6 * t3(run('no-hands')), `seed ${seed}: hiring hands saved under 40%`);
      assert.ok(t3(base) < 0.75 * t3(run('no-crews')), `seed ${seed}: more crews saved under 25%`);
      assert.ok(t3(base) < 0.85 * t3(run('fixture-none')), `seed ${seed}: the jig saved under 15%`);
      assert.equal(run('buys-nothing').marks[3], undefined, `seed ${seed}: a player who buys nothing finished the town inside an hour`);
      // The gauge fixture against the bench: lessons are quicker, the fixture needs no bench at all.
      const noBench = run('manager-no-bench');
      assert.ok(noBench.state.done, `seed ${seed}: a manager who never returns to the bench cannot finish (a dead end)`);
      assert.ok(t3(base) < t3(noBench), `seed ${seed}: returning to the bench saved nothing`);
      assert.ok(t3(run('fixture-gauge')) > t3(base), `seed ${seed}: the gauge fixture alone beat lessons and the jig`);
      // The gauge fixture is the right buy for a player who will not teach (without it that player stalls) and the
      // wrong one for a player who does.
      assert.equal(run('no-bench-no-gauge').marks[2], undefined, `seed ${seed}: a player with no bench and no gauge fixture got past the flagged places`);
      assert.ok(t3(run('fixture-both')) >= 0.97 * t3(base), `seed ${seed}: the gauge fixture also paid for a player who teaches`);
      // The jig: faster and looser. Never trued, more comes back; never built, the town is slow.
      assert.ok(run('jig-worn').state.flawed > 1.5 * base.state.flawed, `seed ${seed}: a worn jig sent nothing more back`);
      // Routing: two crews in one district share each lesson; one crew a district finishes sooner.
      const pair = run('route-pair'), spread = run('route-spread'), benchInputs = r => r.inputs.filter(i => i.stage === 2 && ['open', 'adjust', 'test', 'next'].includes(i.action[0])).length;
      assert.ok(benchInputs(pair) < benchInputs(spread) && (t3(spread) < t3(pair) || spread.state.flawed < pair.state.flawed), `seed ${seed}: where a crew goes does not matter (${benchInputs(pair)} and ${benchInputs(spread)} bench inputs, ${minutes(t3(pair))} and ${minutes(t3(spread))} min)`);
      // The bench in the town: a player who puts returned units right has crews that work closer, and finishes sooner.
      const town = r => r.marks[3] - r.marks[2], tol = r => Math.min(...r.state.crews.map(c => c.tol));
      assert.ok(town(base) <= 0.88 * town(noBench), `seed ${seed}: the bench saved under 12% of the town (${minutes(town(base))} against ${minutes(town(noBench))})`);
      // With the bench switched off (every crew exact from the start) the same two players finish the town within 3%.
      const offA = play('sensible', { sim, seed, off: 'bench' }), offB = play('manager-no-bench', { sim, seed, off: 'bench' });
      assert.ok(Math.abs(town(offA) - town(offB)) <= 0.03 * town(offB), `seed ${seed}: with the bench off the gap stayed (${minutes(town(offA))} against ${minutes(town(offB))})`);
      assert.ok(tol(base) >= tol(noBench) + 30, `seed ${seed}: the crews of a player at the bench work no closer`);
      assert.ok(base.state.flawed / base.state.made <= 0.5 * noBench.state.flawed / noBench.state.made, `seed ${seed}: as much came back with the bench as without`);
      // Method: reusing keeps parts, buying is quicker per unit; switching when the parts are spent beats both.
      const reuse = run('method-reuse'), bought = run('method-buy');
      assert.ok(reuse.state.recovered > 1000 && bought.state.recovered < 60, `seed ${seed}: the method no longer decides what is kept`);
      assert.ok(t3(base) < t3(reuse) && t3(base) < t3(bought), `seed ${seed}: one method alone is at least as fast as switching`);
      // Customers: locals bring trust, large orders bring coins.
      const locals = run('policy-locals'), large = run('policy-large');
      assert.ok(locals.state.trust > 1.5 * large.state.trust, `seed ${seed}: locals did not bring more trust`);
      assert.ok(t3(large) < t3(locals), `seed ${seed}: large orders were not quicker`);
      // Coins have a use to the end: nobody leaves the town with a pile.
      for (const rich of [base, large, run('large-reuse')]) assert.ok(rich.state.coins <= 700, `seed ${seed}: ${rich.state.coins} coins left with nothing to spend them on`);
      // Coaching: trusting her setting is faster, correcting it earns more trust.
      const trusting = run('coach-trust');
      assert.equal(trusting.state.habit, 'confident');
      assert.equal(base.state.habit, 'careful');
      assert.ok(trusting.marks[1] < base.marks[1] && trusting.state.flawed > 1.5 * base.state.flawed && base.state.trust > 1.1 * trusting.state.trust,
        `seed ${seed}: one way of coaching is simply better`);
      // Surplus trust: it keeps lowering what hands and crews cost.
      assert.ok(sim.view(locals.state).discount > sim.view(large.state).discount, `seed ${seed}: more trust bought nothing`);
      // Skill: rough hands make a slower business; the bench alone is not a business.
      assert.ok(t3(run('rough')) > 1.3 * t3(base), `seed ${seed}: rough fits cost under 30%`);
      const specialist = run('bench-specialist');
      assert.ok(!specialist.state.done && specialist.state.hand.n > 300, `seed ${seed}: the bench alone finished the game`);
    }
    console.log(`     sensible town finished at minute ${Object.values(rows).join(', ')}`);
  },

  'the bench deepens: flagged units settle back or need a finer fit, and each one done is a lesson'(ctx) {
    const sim = ctx.sim;
    const shop = play('sensible', { sim, until: s => s.stage === 1 && sim.view(s).piled > 0 && s.bench.phase === 'closed' }).state;
    let s = sim.act(shop, 'open');
    assert.ok(s.bench.trait === 1 && s.bench.spring >= 8, 'the first flagged unit does not settle back');
    const atMark = sim.act(sim.act(s, 'adjust', s.bench.target), 'test');
    assert.ok(atMark.bench.failed || atMark.bench.quality <= 60, 'setting a springy unit on the mark was a good fit');
    const before = s;
    s = fit(sim, s);
    assert.equal(s.bench.quality, 100);
    assert.equal(s.coins, before.coins, 'a unit done by hand paid coins: the crews earn those');
    assert.equal(s.learn[1], 2, 'an exact flagged repair was not two lessons');
    // Until the lessons are complete, flagged units wait; afterwards the workshop clears them alone.
    const waiting = sim.advance(s, 600);
    assert.ok(waiting.sites[0].flag[1] > 0 && !sim.complete(waiting, 0), 'flagged units cleared before the lessons were done');
    let taught = s;
    while (taught.learn[1] < sim.LESSONS) taught = fit(sim, sim.act(settled(sim, taught), 'next'));
    const cleared = sim.advance(taught, 900);
    assert.equal(cleared.sites[0].flag[1], 0, 'the workshop did not take the flagged units after the lessons');
    assert.ok(sim.complete(cleared, 0), 'the street did not finish once the lessons were done');
    // The town adds the fine units: half the band.
    const town = play('sensible', { sim, until: x => x.stage === 2 && x.bench.phase === 'open' && x.bench.trait === 2 }).state;
    assert.equal(town.bench.band, 6);
    assert.equal(fit(sim, town, 7).bench.failed, true, 'a fine unit held seven from its mark');
  },

  'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down'(ctx) {
    const sim = ctx.sim;
    for (const seed of [1, 2, 3]) {
      // The first returned unit that can teach, with the bench free.
      const at = play('manager-no-bench', { sim, seed, until: s => s.stage === 2 && s.bench.phase === 'closed' && sim.view(s).source?.src === 'back' && sim.view(s).source.teach }).state;
      const v = sim.view(at);
      assert.ok(v.source?.src === 'back' && v.waiting.includes('back') && v.piled > 0, `seed ${seed}: no returned unit reached the bench`);
      const open = sim.act(at, 'open'), b = open.bench, c = at.crews[b.crew];
      assert.ok(b.src === 'back' && b.cause === 1 && b.crew >= 0, 'the bench did not take the returned unit that teaches');
      // The symptom: it stands just outside the band, nearer the closer the crew works.
      const off = Math.abs(b.gauge - b.target);
      assert.ok(off > b.band && off <= b.band + 12, `seed ${seed}: a tolerance return stood ${off} from the mark`);
      const done = fit(sim, open), after = done.crews[b.crew];
      assert.equal(after.tol, Math.round((c.tol + 100) / 2), 'an exact hand fix did not bring the crew halfway to it');
      assert.ok(sim.flawRate(done, after).parts[1] < sim.flawRate(at, c).parts[1], 'the crew sends back as many as before');
      assert.deepEqual([done.coins, done.lit, done.sites[b.site].done], [at.coins, at.lit + 1, at.sites[b.site].done + 1], 'a returned unit put right by hand is one more done and pays no coins');
      counters(done).forEach((n, i) => assert.ok(n >= counters(at)[i], `seed ${seed}: counter ${i} went down`));
      // A rough fix teaches less, and never loosens a crew.
      const rough = fit(sim, open, 5).crews[b.crew];
      assert.ok(rough.tol >= c.tol && rough.tol < after.tol, 'a rough fix taught as much as an exact one');
      // Left alone, the crew puts its own returns right in time, learns nothing, and nothing is lost.
      const later = sim.advance(at, 3600);
      assert.equal(later.crews[b.crew].tol, c.tol, 'a crew learned without the bench');
      const placed = x => x.lit - x.sites.reduce((sum, site) => sum + site.done, 0);
      assert.equal(placed(later), placed(at), 'a unit that came back was counted twice or not at all');
      assert.ok(later.flawed > at.flawed, 'nothing came back in an hour');
      counters(later).forEach((n, i) => assert.ok(n >= counters(at)[i], `seed ${seed}: counter ${i} went down while away`));
      // A long run with many returns still saves and loads at every minute.
      let n = 0;
      play('manager-no-bench', { sim, seed, until: s => {
        if (n++ % 30 === 0) assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(s))), s, `seed ${seed}: a state with ${s.back.length} returned units did not load`);
        return false;
      } });
    }
    // The other two causes point elsewhere and teach nothing.
    const worn = play('jig-worn', { sim, until: s => s.back.some(u => u.cause === 2) && s.bench.phase === 'closed' }).state;
    assert.ok(sim.view(worn).wear >= 1 && sim.view(worn).price.true === sim.TRUE_COST, 'a worn jig cannot be trued');
    const trued = sim.act({ ...worn, salvage: 50 }, 'buy', 'true');
    assert.deepEqual([trued.worn, trued.salvage, sim.view(trued).wear, sim.view(trued).price.true], [0, 50 - sim.TRUE_COST, 0, null]);
  },

  'a save loads exactly, and a damaged one is refused'(ctx) {
    const sim = ctx.sim;
    const all = samples(sim, 2, 5);
    for (const s of all) assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(s))), s, `the save at ${s.t} ms did not load exactly`);
    assert.ok(all.some(s => s.coach) && all.some(s => s.solo) && all.some(s => s.late?.order) && all.some(s => s.done), 'the samples miss a kind of moment');
    const good = all.find(s => s.stage === 2 && s.crews.length > 1);
    const broken = [
      s => { s.coins = -5; }, s => { s.stage = 9; }, s => { s.bench.gauge = 300; }, s => { s.crews[0].hands = 9; },
      s => { s.sites[1].done = 99999; }, s => { s.method = 'c'; }, s => { delete s.trust; }, s => { s.marks.push(1); },
      s => { s.crews[0].w.pop(); }, s => { s.late = {}; }, s => { s.v = 1; }, s => { s.learn[1] = 99; }, s => { s.jig = 12; },
    ];
    broken.forEach((damage, i) => {
      const copy = structuredClone(good);
      damage(copy);
      assert.equal(sim.restore(copy), null, `damaged save ${i} was accepted`);
    });
    for (const junk of [null, 0, 'x', [], {}, { v: 2 }]) assert.equal(sim.restore(junk), null);
    // A field this build does not know (a later 2.x build wrote it) is ignored and kept, at the top and inside.
    const later = structuredClone(good);
    later.future = { any: [1, 2] }; later.bench.future = 3; later.crews[0].future = 'x'; later.sites[2].future = 1;
    assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(later))), later, 'a save with fields from a later build was refused or trimmed');
    assert.deepEqual(sim.advance(later, 5).future, later.future, 'time dropped a field from a later build');
    // Saves written by builds 2.0.0 and 2.1.1 (captured from those builds, never regenerated) still load and still finish.
    for (const [build, least] of [['2.0.0', 9], ['2.1.1', 14]]) {
      const kept = JSON.parse(readFileSync(new URL(`./saves-${build}.json`, import.meta.url), 'utf8')).saves;
      assert.ok(Object.keys(kept).length >= least);
      for (const [name, save] of Object.entries(kept)) {
        const s = sim.restore(save.state);
        assert.ok(s, `the ${build} save "${name}" no longer loads`);
        for (const key of ['lit', 'coins', 'salvage', 'trust', 'stage']) assert.equal(s[key], save.state[key], `${build} save "${name}": ${key} changed on load`);
        assert.ok(s.hand.n === save.state.hand.n && s.crews.length === save.state.crews.length, `${build} save "${name}": people or hand repairs changed`);
        assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(s))), s, `${build} save "${name}" cannot be saved again`);
        const { state } = play('sensible', { sim, from: s, maxSeconds: 2 * HOUR });
        assert.ok(state.done, `${build} save "${name}" does not reach the ending (stopped in chapter ${state.stage + 1})`);
      }
    }
  },

  'which save a tab plays: an unreadable v2 is kept and never replaced, and a stale round 1 tab cannot roll a played run back'(ctx) {
    const sim = ctx.sim, { load, latest, envelope, SAVE, OLD, KEPT } = ctx.save;
    const disk = init => { const m = new Map(Object.entries(init)); return { raw: key => m.get(key) ?? null, put: (key, text) => { m.set(key, text); return true; }, m }; };
    const town = reach(sim, 2), v1 = JSON.stringify({ state: oldRun(s => s.stage === 1), at: 200, revision: 3, theme: 'lamp' });
    const v2 = envelope({ state: town, at: 5000, revision: 12, theme: 'kitchen' });
    // Readable v2 beside a round 1 save: v2 is played.
    let got = load(disk({ [SAVE]: v2, [OLD]: v1 }), sim);
    assert.ok(got.kind === 'run' && !got.migrated && got.revision === 12 && got.at === 5000, 'a readable v2 save was not played');
    assert.deepEqual(got.state, town);
    // No v2: the round 1 save continues.
    got = load(disk({ [OLD]: v1 }), sim);
    assert.ok(got.kind === 'run' && got.migrated && got.state.stage === 1 && got.old === 200, 'a round 1 save was not continued');
    assert.equal(load(disk({}), sim).kind, 'new');
    // Unreadable v2 (damaged, not JSON, or from a build with rules this one does not know): copied aside, nothing played.
    const future = JSON.stringify({ state: { ...town, v: 2, stage: 11 }, at: 9, revision: 40 });
    for (const text of [future, 'not json', '{"state":null}', '[]', '7']) {
      const d = disk({ [SAVE]: text, [OLD]: v1 });
      assert.equal(load(d, sim).kind, 'blocked', `an unreadable v2 save (${text.slice(0, 12)}) was replaced by something else`);
      assert.ok(d.m.get(SAVE) === text && d.m.get(KEPT) === text, 'the unreadable save was changed or not copied aside');
      const e = disk({ [SAVE]: text });
      assert.equal(latest(e, sim, 3).kind, 'block', 'a running tab ignored a save it cannot read');
      assert.ok(e.m.get(KEPT) === text && e.m.get(SAVE) === text);
    }
    // A running tab adopts a newer save and keeps its own against an older or equal one.
    assert.equal(latest(disk({ [SAVE]: v2 }), sim, 11).kind, 'adopt');
    assert.equal(latest(disk({ [SAVE]: v2 }), sim, 12).kind, 'keep');
    assert.equal(latest(disk({}), sim, 4).kind, 'keep');
    // Fields a later build put on the envelope ride along when this build writes.
    const extra = JSON.stringify({ ...JSON.parse(v2), later: { n: 1 } });
    got = load(disk({ [SAVE]: extra }), sim);
    assert.deepEqual(JSON.parse(envelope({ ...got, revision: 13 })).later, { n: 1 }, 'an envelope field from a later build was dropped');
    // A tab still on the round 1 build keeps writing v1. While v2 is exactly as migration left it, a newer v1 is
    // migrated again; once the player has put one input into v2, v2 wins.
    const fresh = load(disk({ [OLD]: v1 }), sim);
    const untouched = envelope({ ...fresh, revision: 0, pristine: true });
    const v1Later = JSON.stringify({ state: oldRun(s => s.stage === 2), at: 900, revision: 30, theme: 'lamp' });
    got = load(disk({ [SAVE]: untouched, [OLD]: v1Later }), sim);
    assert.ok(got.migrated && got.state.stage === 2 && got.revision === 0 && got.old === 900, 'newer round 1 play was lost behind an untouched migration');
    got = load(disk({ [SAVE]: untouched, [OLD]: v1 }), sim);
    assert.ok(!got.migrated && got.state.stage === 1 && got.old === 200, 'an untouched migration was redone from the same round 1 save');
    const played = envelope({ ...fresh, state: sim.act(fresh.state, 'buy', 'hands', 0), revision: 1, pristine: false });
    got = load(disk({ [SAVE]: played, [OLD]: v1Later }), sim);
    assert.ok(!got.migrated && got.state.stage === 1 && got.revision === 1, 'a round 1 tab rolled a played v2 run back');
  },

  'a clock that moves backwards does not freeze the run, and the rewound time is not credited twice'(ctx) {
    const { clock, LIVE } = ctx.save;
    let c = clock({ at: 100_000, owed: 0 }, 40_000);
    assert.deepEqual(c, { at: 40_000, owed: 60_000, credit: 0 }, 'the save did not follow the clock back');
    c = clock(c, 40_250);
    assert.deepEqual(c, { at: 40_250, owed: 60_000, credit: 250 }, 'the open page did not run on after the clock moved back');
    c = clock(c, 40_250 + LIVE);
    assert.equal(c.credit, LIVE, 'live play was not credited');
    c = clock(c, c.at + 100_000);
    assert.deepEqual({ owed: c.owed, credit: c.credit }, { owed: 0, credit: 40_000 }, 'the next away gap was not shortened by the rewound time');
    c = clock(c, c.at + 100_000);
    assert.equal(c.credit, 100_000, 'the rewound time was charged twice');
    assert.equal(clock({ at: 50, owed: 90_000 }, 30_050).credit, 0, 'a gap shorter than the rewind was credited');
    assert.deepEqual(clock({ at: 0, owed: 3_600_000 }, 6000), { at: 6000, owed: 3_594_000, credit: 0 }, 'a six second wait cleared an hour of rewound time');
    assert.deepEqual(clock({ at: 7, owed: 0 }, 7 + 86_400_000), { at: 7 + 86_400_000, owed: 0, credit: 86_400_000 }, 'an ordinary absence was shortened');
  },

  'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle'(ctx) {
    const sim = ctx.sim;
    const { state: before } = play('sensible', { sim, until: s => s.stage >= 4 && Boolean(s.late.order) });
    const mid = sim.summary(before, sim.advance(before, 1));
    assert.ok(mid.running && mid.orders === 0 && Object.keys(mid.late).length === 0, 'a second away invented a change');
    const after = sim.advance(before, 3600), note = sim.summary(before, after);
    assert.equal(note.orders, 1, 'the order that finished is not in the note');
    assert.ok(!note.running && note.waiting.includes('order'), 'the note does not say a choice of work waits');
    const gain = Object.entries(before.late.order.gain);
    assert.ok(gain.length && gain.every(([key, n]) => note.late[key] >= n), `the note does not list what the order brought (${JSON.stringify(note.late)})`);
    // A crew standing where only units it cannot do are left.
    const town = structuredClone(reach(sim, 2));
    town.gauge = 0;
    for (const c of town.crews) { c.site = 1; c.to = -1; c.walk = 0; if (c.learn) c.learn = [0, 0, 0]; for (const w of c.w) w.task = 0; }
    town.learn = [0, 0, 0];
    town.sites[1] = { ...town.sites[1], next: sim.SITES[1].n, done: sim.SITES[1].n - 3, flag: [0, 0, 3] };
    const stuck = sim.advance(town, 30), v = sim.view(stuck);
    assert.ok(!sim.complete(stuck, 1) && stuck.crews[0].site === 1, 'the fixture is not a stuck crew');
    assert.ok(v.idleCrews.includes(0), 'a crew with nothing it can do is not shown as idle');
    assert.ok(v.waiting.includes('send'), 'the stuck crew gets no send prompt');
    assert.deepEqual(v.sendable, [0], 'the stuck crew is not listed as one that can be sent');
    const other = v.free.find(site => site !== 1);
    assert.notEqual(sim.act(stuck, 'send', 0, other).crews[0].to, -1, 'the stuck crew cannot be sent on');
    // The pile is why the crew is stuck: the scripted player goes to the bench first, and does not send the crew round.
    const move = ctx.choose('sensible', stuck, v);
    assert.deepEqual(move, ['open'], `the scripted player does not go to the bench for the waiting unit (${JSON.stringify(move)})`);
    assert.equal(sim.act(stuck, ...move).bench.src, 'pile', 'the bench did not open the flagged unit');
    // Only the crew's own district has room: nothing to send to, so no prompt, no badge and no hint.
    const alone = structuredClone(stuck);
    for (const site of sim.TOWN) if (site !== 1) alone.sites[site] = { ...alone.sites[site], next: sim.SITES[site].n, done: sim.SITES[site].n, flag: [0, 0, 0] };
    const va = sim.view(alone);
    assert.ok(va.idleCrews.includes(0) && va.free.length === 1 && va.free[0] === 1, 'the fixture is not a crew whose own district is the only one with room');
    assert.deepEqual(va.sendable, [], 'a crew with nowhere else to go is listed as one to send');
    assert.ok(!va.waiting.includes('send'), 'a crew with nowhere else to go gets a send prompt');
    // The page (source text, not a browser): the Work badge and the send hint both read that same list, and the
    // "Go to the bench" button does nothing when there is no run (after a save this tab could not read).
    assert.equal(ctx.page.split('v.sendable.length').length - 1, 2, 'the Work badge or the send hint does not use the list the prompt uses');
    assert.match(ctx.page, /id === 'goBench'[\s\S]{0,500}?if \(!state\) return null;/, 'Go to the bench is not guarded when there is no run');
  },

  'a tab never blocks on a save it wrote: every state along 200 fuzzed runs loads again, blind tests on springy and rush units included'(ctx) {
    const sim = ctx.sim, { latest, envelope, SAVE } = ctx.save;
    const disk = text => ({ raw: key => (key === SAVE ? text : null), put: () => true });
    const loads = (state, what) => {
      const copy = JSON.parse(JSON.stringify(state));
      assert.ok(sim.restore(copy), `${what}: the state does not load again (bench ${JSON.stringify(state.bench)})`);
      assert.notEqual(latest(disk(envelope({ state, at: 1, revision: 5, theme: null })), sim, 5).kind, 'block', `${what}: the tab blocks on its own save`);
    };
    // A blind test with the gauge at its low end, on a springy flagged unit and on a rush unit.
    const blind = (start, src, what) => {
      let s = start;
      if (s.bench.phase === 'lit') s = sim.act(s, 'next');
      s = sim.act(s, 'open');
      assert.equal(s.bench.src, src, `${what}: the bench did not open a ${src} unit`);
      assert.ok(s.bench.spring > 1, `${what}: the unit has no spring`);
      s = sim.act(sim.advance(sim.act(s, 'adjust', 0), 2.1), 'test');
      assert.ok(s.bench.failed && s.bench.rest >= 0 && s.bench.rest <= 100, `${what}: the piece rests at ${s.bench.rest}, off the gauge`);
      loads(s, what);
    };
    const all = [1, 2].flatMap(seed => samples(sim, seed, 5));
    const springy = all.find(s => s.stage === 1 && sim.view(s).source?.src === 'pile' && s.bench.phase !== 'open' && s.bench.phase !== 'hold');
    const rush = all.find(s => s.late && sim.view(s).source?.src === 'rush' && s.bench.phase !== 'open' && s.bench.phase !== 'hold');
    assert.ok(springy && rush, 'the runs never offer a springy flagged unit or a rush unit');
    blind(springy, 'pile', 'springy unit'); blind(rush, 'rush', 'rush unit');
    // A save build 2.1.0 wrote, with the piece below the gauge, still loads.
    const old = JSON.parse(JSON.stringify(springy)); old.bench.rest = -9;
    assert.ok(sim.restore(old), 'a build 2.1.0 save with the piece below the gauge does not load');
    old.bench.rest = 1.5;
    assert.equal(sim.restore(old), null, 'a save with a broken bench loads');
    // 200 runs of 40 steps from positions in every chapter: the scripted move or a random press, after random waits.
    let a = 7; const rnd = n => { a = (a * 1664525 + 1013904223) >>> 0; return a % n; };
    const stages = new Set();
    for (let run = 0; run < 200; run++) {
      let s = all[Math.floor(run * all.length / 200)];
      stages.add(s.stage);
      for (let step = 0; step < 40 && !s.done; step++) {
        s = sim.advance(s, (1 + rnd(30)) / 10);
        const press = [null, ['test'], ['open'], ['next'], ['adjust', rnd(101)], ['adjust', 0], ['skip'], ['send', rnd(4), 1 + rnd(8)]][rnd(8)];
        const action = press ?? ctx.choose('sensible', s, sim.view(s));
        if (action) s = sim.act(s, ...action);
        loads(s, `run ${run} step ${step} after ${JSON.stringify(action)}`);
      }
    }
    assert.equal(stages.size, 7, `the fuzz started in ${stages.size} of the 7 chapters`);
  },

  'the small-games card reads the v2 save, and a round 1 save only when no v2 save exists'(ctx) {
    const store = new Map(), had = globalThis.localStorage;
    globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => { store.set(key, String(value)); } };
    try {
      const v1 = JSON.stringify({ state: { stage: 3, done: false } }), score = () => ctx.marks.progress('intern').score;
      store.set('intern:run:v1', v1);
      assert.equal(score(), 3, 'a round 1 save alone is not read');
      store.set('intern:run:v2', JSON.stringify({ state: { stage: 5, done: false } }));
      assert.equal(score(), 5, 'the v2 save is not read first');
      store.set('intern:run:v2', '{broken');
      assert.equal(score(), 0, 'an unreadable v2 save fell back to the round 1 save');
    } finally {
      if (had === undefined) delete globalThis.localStorage; else globalThis.localStorage = had;
    }
  },

  'a round 1 save continues: nothing the player had is lost, and the run still finishes'(ctx) {
    const sim = ctx.sim;
    const fixtures = {
      fresh: old.create(7),
      'bench open': old.act(old.create(7), 'open'),
      'one repair': oldRun(s => s.manual === 1),
      'mid solo': old.advance(oldRun(s => Boolean(s.solo)), 3),
      'workshop, no order': oldRun(s => s.stage === 1),
      'workshop, order running': old.advance(oldRun(s => s.stage === 1 && Boolean(s.order)), 9),
      'business, two orders done': oldRun(s => s.stage === 2 && s.completed[2] === 2),
      company: oldRun(s => s.stage === 3 && Boolean(s.order)),
      conglomerate: oldRun(s => s.stage === 4),
      world: oldRun(s => s.stage === 5 && Boolean(s.order)),
      'mid flight': old.advance(oldRun(s => s.stage === 6 && Boolean(s.order)), 20),
      finished: oldRun(() => false),
    };
    assert.equal(fixtures.finished.done, true, 'the round 1 player did not finish');
    for (const [name, made] of Object.entries(fixtures)) {
      const raw = JSON.parse(JSON.stringify(made));
      assert.ok(old.restore(raw), `${name}: not a valid round 1 save`);
      const s = sim.migrate(raw);
      assert.ok(s, `${name}: the old save was refused`);
      assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(s))), s, `${name}: the continued run cannot be saved and loaded`);
      assert.equal(s.stage, made.stage, `${name}: the chapter changed`);
      assert.equal(s.done, made.done, `${name}: finished changed`);
      assert.equal(s.seed, made.seed);
      assert.ok(s.hand.n >= made.manual && s.t === Math.round(made.elapsed * 1000), `${name}: hand repairs or the clock were lost`);
      if (made.stage >= 1) assert.ok(s.coachDone && s.std.every(n => n >= 60) && s.crews.length >= 1, `${name}: Mina forgot what she was taught`);
      if (made.stage >= 3) assert.deepEqual(s.late, made, `${name}: the late chapters did not carry over exactly`);
      if (made.done) {
        assert.equal(sim.advance(s, 999), s, 'a finished run moved again');
        continue;
      }
      const { state } = play('sensible', { sim, from: s, maxSeconds: 2 * HOUR });
      assert.ok(state.done, `${name}: the continued run does not reach the ending (stopped in chapter ${state.stage + 1})`);
      assert.ok(state.lit >= s.lit && state.hand.n >= s.hand.n);
    }
    // An order in flight on the street or in the business lands on migration: what it would have brought is there,
    // and the lamps it took from the shelf are back.
    let flights = 0;
    for (const stage of [1, 2]) for (const choice of ['a', 'b']) {
      const idle = oldRun(s => s.stage === stage && !s.order && s.completed[stage] >= 1 && s.ready >= 1 && old.view(s)[choice === 'a' ? 'canA' : 'canB']);
      const flying = old.advance(old.act(idle, choice), 9);
      if (!flying.order) continue;
      flights++;
      const landed = old.advance(flying, 600);
      assert.ok(!landed.order && landed.completed[stage] === idle.completed[stage] + 1);
      const m = sim.migrate(JSON.parse(JSON.stringify(flying))), was = sim.migrate(JSON.parse(JSON.stringify(idle))), end = sim.migrate(JSON.parse(JSON.stringify(landed)));
      assert.ok(m.coins === end.coins && m.trust === end.trust, `chapter ${stage + 1} order ${choice}: the order's pay was lost (coins ${m.coins}, delivered ${end.coins}; trust ${m.trust}, ${end.trust})`);
      assert.ok(m.lit > was.lit && m.coins >= was.coins - (flying.order.gain.cash ? 4 : 0), `chapter ${stage + 1} order ${choice}: an order in flight is worth less than not having sent it`);
      const site = stage === 1 ? 0 : 1, base = n => (stage === 1 ? Math.min(45, 1 + 15 * n) : Math.min(130, 45 * n));
      assert.ok(m.sites[site].done - was.sites[site].done >= base(idle.completed[stage] + 1) - base(idle.completed[stage]), `chapter ${stage + 1} order ${choice}: the shelf lamps were lost (${m.sites[site].done} places, ${was.sites[site].done} before dispatch)`);
    }
    assert.ok(flights >= 3, 'too few orders in flight were tried');
    for (const junk of [null, {}, { v: 1 }, { ...old.create(1), stage: 9 }]) assert.equal(sim.migrate(junk), null, 'a damaged round 1 save was continued');
    console.log(`     ${Object.keys(fixtures).length} round 1 saves, each made by playing the frozen round 1 rules`);
  },

  'the run ends once, and the ending does not move'(ctx) {
    const sim = ctx.sim;
    for (const seed of [1, 7]) {
      const { state, marks } = play('sensible', { sim, seed });
      assert.ok(state.done && state.stage === 6 && state.late.worlds === 3, `seed ${seed}: no ending`);
      for (let i = 2; i <= 6; i++) assert.ok(marks[i] > marks[i - 1], `seed ${seed}: chapter ${i + 1} did not come after chapter ${i}`);
      assert.equal(state.late.ledger.length, 7, 'the ending does not name all seven who carried the work');
      assert.equal(sim.advance(state, 5000), state, 'time moved a finished run');
      for (const action of ['open', 'handoff', 'a', 'buy']) assert.equal(sim.act(state, action, 'jig'), state, `${action} changed a finished run`);
      assert.equal(state.lit, 1500, 'the street and the town were not all done at the ending');
    }
  },
};

const mutations = {
  'missing-line': { check: 'every theme has the same complete word tables in English and Turkish', file: './growth.js',
    from: "say_town: 'Jo: “Yolları kısa tutarım.", to: "say_townx: 'Jo: “Yolları kısa tutarım." },
  'lost-placeholder': { check: 'every theme has the same complete word tables in English and Turkish', file: './growth.js',
    from: "awayFlag: 'Senin için {n} iş işaretlendi.'", to: "awayFlag: 'Senin için iş işaretlendi.'" },
  'missing-key': { check: 'every theme has the same complete word tables in English and Turkish', file: './themes.js',
    from: "    kind1: 'Kuru fasulye',\n", to: '' },
  'silent-habit': { check: 'every line the people can say exists, in both languages, for a whole run', file: './growth.js',
    from: 'say_habit_wary: \'Mina artık', to: 'say_habit_weary: \'Mina artık' },
  'hidden-flag': { check: 'every scene and both maps draw in every theme', file: './map.js',
    from: "else if (flags[tr] > 0) { flags[tr]--; out[i] = 'flag'; }", to: "else if (flags[tr] > 0) { flags[tr]--; out[i] = 'lit'; }" },
  'free-test': { check: 'a test with nothing adjusted is a miss, earns nothing and costs two seconds',
    from: 'if (error > b.band) {', to: 'if (error > 100) {' },
  'near-start': { check: 'a test with nothing adjusted is a miss, earns nothing and costs two seconds',
    from: 'const gauge = need >= 50 ? 5 + (h >>> 16) % 10 : 95 - (h >>> 16) % 10;', to: 'const gauge = need;' },
  'flat-fit': { check: 'precision is continuous: every step nearer the mark is a better fit, and the best fit becomes the standard',
    from: 'b.quality = 100 - error * (b.band === 6 ? 10 : 5);', to: 'b.quality = 100;' },
  'quick-coach': { check: 'the first handoff needs four shown fits, two coached tries and a watched solo: never under 30 s',
    from: 'export const COACH_STEP = 3000;', to: 'export const COACH_STEP = 500;' },
  'slow-coach': { check: 'the sensible player hands over between 50 and 120 s, is never left over 10 s with nothing to do in the first five minutes, and never waits over 30 s for a decision before minute ten',
    from: 'export const COACH_STEP = 3000;', to: 'export const COACH_STEP = 5000;' },
  'early-handoff': { check: 'the first handoff needs four shown fits, two coached tries and a watched solo: never under 30 s',
    from: 'export const NEED = 2; ', to: 'export const NEED = 1; ' },
  'dear-hands': { check: 'the sensible player hands over between 50 and 120 s, is never left over 10 s with nothing to do in the first five minutes, and never waits over 30 s for a decision before minute ten',
    from: 'hands: [[6, 8, 12, 16, 20, 24, 60, 75,', to: 'hands: [[36, 48, 72, 96, 120, 144, 160, 175,' },
  'flags-clear-themselves': { check: 'doing nothing stalls every chapter, and pressing one control never moves a chapter on',
    from: 'const canDo = (s, c, tr) => knows(c, tr) || s.gauge >= tr;', to: 'const canDo = () => true;' },
  'crews-pick': { check: 'doing nothing stalls every chapter, and pressing one control never moves a chapter on',
    from: "for (const c of s.crews) { c.site = -1; c.to = -1; c.walk = 0; for (const w of c.w) w.task = 0; }", to: "for (const c of s.crews) { c.site = 1; c.to = -1; c.walk = 0; for (const w of c.w) w.task = 0; }" },
  'away-tax': { check: 'absence: one long advance equals the same time in slices, loses nothing and decides nothing',
    from: '  s.t = until;\n  if (s.late) {', to: '  s.t = until;\n  if (seconds > 3000) s.coins = Math.floor(s.coins / 2);\n  if (s.late) {' },
  'away-switch': { check: 'absence: one long advance equals the same time in slices, loses nothing and decides nothing',
    from: '  s.t = until;\n  if (s.late) {', to: "  s.t = until;\n  if (seconds > 3000 && s.stage === 1) s.method = 'b';\n  if (s.late) {" },
  'away-cap': { check: 'absence: one long advance equals the same time in slices, loses nothing and decides nothing',
    from: 'const until = Math.min(Number.MAX_SAFE_INTEGER, s.t + ms(seconds));', to: 'const until = s.t + Math.min(ms(seconds), 30000);' },
  'flat-jig': { check: 'each choice beats doing neither, and neither alternative is simply better',
    from: 'const JIG = [100, 92, 85, 78, 72, 66, 62, 58, 54, 50];', to: 'const JIG = [100, 100, 100, 100, 100, 100, 100, 100, 100, 100];' },
  'same-customers': { check: 'each choice beats doing neither, and neither alternative is simply better',
    from: "(s.stage >= 2 && s.policy === 'a' ? 2 : 1)", to: '1' },
  'same-habit': { check: 'each choice beats doing neither, and neither alternative is simply better',
    from: 'const HASTE = { none: 0, confident: 6,', to: 'const HASTE = { none: 0, confident: 0,' },
  'coin-pile': { check: 'each choice beats doing neither, and neither alternative is simply better',
    from: "if (what === 'hands') return s.crews[index] ? reduced(s, PRICE.hands[index][s.crews[index].hands]) : null;", to: "if (what === 'hands') return s.crews[index] && s.crews[index].hands < 8 ? reduced(s, PRICE.hands[index][s.crews[index].hands]) : null;" },
  'slow-large': { check: 'each choice beats doing neither, and neither alternative is simply better',
    from: 'export const BULK = 88;', to: 'export const BULK = 100;' },
  'idle-trust': { check: 'each choice beats doing neither, and neither alternative is simply better',
    from: 'const discount = s => Math.min(30, Math.floor(s.trust / 50));', to: 'const discount = s => Math.min(30, Math.floor(Math.min(s.trust, 940) / 50));' },
  'no-wear': { check: 'each choice beats doing neither, and neither alternative is simply better',
    from: 'const wearOf = s => Math.min(10, Math.floor(s.worn / WEAR));', to: 'const wearOf = () => 0;' },
  'crews-born-exact': { check: 'each choice beats doing neither, and neither alternative is simply better',
    from: 'const parts = [0, Math.round((100 - c.tol) / 4), wearOf(s), HASTE[s.habit]];', to: 'const parts = [0, 0, wearOf(s), HASTE[s.habit]];' },
  'lesson-for-one': { check: 'each choice beats doing neither, and neither alternative is simply better',
    from: 'let pupils = s.crews.filter(c => c.to < 0 && c.site === b.site);', to: 'let pupils = s.crews.filter(c => c.to < 0 && c.site === b.site).slice(0, 1);' },
  'no-teaching': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: 'c.tol = Math.max(c.tol, Math.round((c.tol + b.quality) / 2));', to: 'c.tol = c.tol + 0;' },
  'tight-queue': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: 'back.length > 64', to: 'back.length > 2' },
  'same-symptom': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: 'b.gauge = clamp(b.target + side * (b.band + 2 + Math.round((100 - (c ? c.tol : 0)) / 10)), 0, 100);', to: 'b.gauge = b.gauge + 0;' },
  'lost-return': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: "    // It does not work. Nothing is paid and nothing counted until it is put right, by hand or by the crew.\n", to: "    s.lit--;\n" },
  'free-truing': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: 's.salvage -= cost; s.worn = 0;', to: 's.worn = 0;' },
  'paid-hand': { check: 'the bench deepens: flagged units settle back or need a finer fit, and each one done is a lesson',
    from: '  s.salvage++; s.recovered++;\n  earnTrust(s, b.quality, 3);', to: '  s.salvage++; s.recovered++; s.coins += 2 * feeOf(s, b.site);\n  earnTrust(s, b.quality, 3);' },
  'no-lesson': { check: 'the bench deepens: flagged units settle back or need a finer fit, and each one done is a lesson',
    from: 'c.learn[b.trait] = Math.min(LESSONS, had + (precise ? 2 : 1));', to: 'c.learn[b.trait] = had;' },
  'no-spring': { check: 'the bench deepens: flagged units settle back or need a finer fit, and each one done is a lesson',
    from: 'const spring = springy ? 8 + (h >>> 8) % 13 : 0;', to: 'const spring = 0;' },
  'order-lost': { check: 'a round 1 save continues: nothing the player had is lost, and the run still finishes',
    from: '    for (const [key, n] of Object.entries(o.order.gain)) o[key] += n;\n    o.completed[o.stage]++;\n', to: '' },
  'shelf-lost': { check: 'a round 1 save continues: nothing the player had is lost, and the run still finishes',
    from: '    o.ready += [3, 2, 1, 0].find(lamps => packed(lamps) === o.order.support[0]) ?? 0;\n', to: '    o.ready = 0;\n' },
  'strict-restore': { check: 'a save loads exactly, and a damaged one is refused',
    from: "    return data && typeof data === 'object' && !Array.isArray(data) &&\n", to: "    return data && typeof data === 'object' && !Array.isArray(data) && Object.keys(like).length === Object.keys(data).length &&\n" },
  'migrate-over-v2': { check: 'which save a tab plays: an unreadable v2 is kept and never replaced, and a stale round 1 tab cannot roll a played run back', file: './save.js',
    from: "  if (now.kind === 'bad') { io.put(KEPT, now.text); return { kind: 'blocked' }; }\n  if (now.kind === 'none') return", to: "  if (now.kind !== 'run') return" },
  'ignore-newer': { check: 'which save a tab plays: an unreadable v2 is kept and never replaced, and a stale round 1 tab cannot roll a played run back', file: './save.js',
    from: "  if (now.kind === 'bad') { io.put(KEPT, now.text); return { kind: 'block' }; }\n", to: '' },
  'stale-v1-wins': { check: 'which save a tab plays: an unreadable v2 is kept and never replaced, and a stale round 1 tab cannot roll a played run back', file: './save.js',
    from: '  if (now.old !== null) {', to: '  {' },
  'drop-later-fields': { check: 'which save a tab plays: an unreadable v2 is kept and never replaced, and a stale round 1 tab cannot roll a played run back', file: './save.js',
    from: 'const save = { ...extra, state, at, revision, theme };', to: 'const save = { state, at, revision, theme };' },
  'frozen-clock': { check: 'a clock that moves backwards does not freeze the run, and the rewound time is not credited twice', file: './save.js',
    from: 'if (wall < at) return { at: wall, owed: owed + (at - wall), credit: 0 };', to: 'if (wall < at) return { at, owed, credit: 0 };' },
  'free-rewind': { check: 'a clock that moves backwards does not freeze the run, and the rewound time is not credited twice', file: './save.js',
    from: 'credit: gap - used };', to: 'credit: gap };' },
  'quiet-late': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle',
    from: 'if (after.late && before.late) for (const key of v1Resources)', to: 'if (false) for (const key of v1Resources)' },
  'stuck-crew': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle',
    from: 'c.to < 0 && c.w.every(w => w.task === 0) ? i : -1', to: 'c.to < 0 && (c.site < 0 || complete(s, c.site)) ? i : -1' },
  'loose-restore': { check: 'a save loads exactly, and a damaged one is refused',
    from: "data.stage > 6 || data.jig > 9 || ", to: '' },
  'drop-old': { check: 'a round 1 save continues: nothing the player had is lost, and the run still finishes',
    from: '  if (!o) return null;\n  if (o.order &&', to: '  return null;\n  if (o.order &&' },
  'forgetful-migration': { check: 'a round 1 save continues: nothing the player had is lost, and the run still finishes',
    from: '  s.hand.n = o.manual;\n', to: '  s.hand.n = 0;\n' },
  'piece-off-gauge': { check: 'a tab never blocks on a save it wrote: every state along 200 fuzzed runs loads again, blind tests on springy and rush units included',
    from: 'b.rest = Math.max(0, settles);', to: 'b.rest = settles;' },
  'strict-rest': { check: 'a tab never blocks on a save it wrote: every state along 200 fuzzed runs loads again, blind tests on springy and rush units included',
    from: "!Number.isSafeInteger(bench?.rest) || !shaped({ ...bench, rest: 0 }, like.bench)", to: '!shaped(bench, like.bench)' },
  'send-to-own': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle',
    from: 'const sendable = idleCrews.filter(i => free.some(site => site !== s.crews[i].site));', to: 'const sendable = idleCrews.filter(() => free.length > 0);' },
  'badge-any-room': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle', file: './main.js',
    from: 'const idle = v.sendable.length;', to: 'const idle = v.free.length ? v.idleCrews.length : 0;' },
  'bench-on-nothing': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle', file: './main.js',
    from: "    if (!state) return null;\n", to: '' },
  'send-round': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle', file: './bots.mjs',
    from: "view.source?.src === 'pile' && view.sendable.length) return benchStep", to: "view.source?.src === 'none') return benchStep" },
  'card-falls-back': { check: 'the small-games card reads the v2 save, and a round 1 save only when no v2 save exists', file: '../small/marks.js',
    from: "J(read('intern:run:v2') === null ? 'intern:run:v1' : 'intern:run:v2')", to: "(J('intern:run:v2') ?? J('intern:run:v1'))" },
  'debt-cleared': { check: 'a clock that moves backwards does not freeze the run, and the rewound time is not credited twice', file: './save.js',
    from: 'owed: owed - used,', to: 'owed: 0,' },
  'unfrozen-ending': { check: 'the run ends once, and the ending does not move',
    from: 'if (state.done || state.solo) return state;', to: 'if (state.solo) return state;' },
};

const pageSource = readFileSync(new URL('./main.js', import.meta.url), 'utf8');
async function variantOf(name) {
  const { from, to, file = './sim.js' } = mutations[name];
  if (file === './main.js') {
    // The page cannot be loaded in Node: its checks read the source, so the broken version is the edited text.
    assert.equal(pageSource.split(from).length, 2, `${name} must edit one occurrence of its rule`);
    return pageSource.replace(from, to);
  }
  const variant = new URL(`${file}?mutate=${name}`, import.meta.url).href;
  const hook = registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context);
      if (url !== variant) return loaded;
      const source = String(loaded.source);
      assert.equal(source.split(from).length, 2, `${name} must edit one occurrence of its rule`);
      return { ...loaded, source: source.replace(from, to) };
    },
  });
  try {
    return await import(variant);
  } finally {
    hook.deregister();
  }
}
// A mutation replaces the rules, the theme tables or the round 2 words; the other modules stay as shipped.
async function changed(name) {
  const variant = await variantOf(name);
  const file = mutations[name].file ?? './sim.js';
  return { sim: file === './sim.js' ? variant : rules, themes: file === './themes.js' ? variant : skins, growth: file === './growth.js' ? variant : growth,
    map: file === './map.js' ? variant : maps, save: file === './save.js' ? variant : saves, marks: file === '../small/marks.js' ? variant : cards,
    choose: file === './bots.mjs' ? variant.choose : choose, page: file === './main.js' ? variant : pageSource };
}

let passed = 0, failed = 0;
async function report(label, run) {
  try {
    await run();
    passed++;
    console.log(`ok   ${label}`);
  } catch (error) {
    failed++;
    console.error(`FAIL ${label}\n     ${error.message.split('\n')[0]}`);
  }
}

const requested = process.argv.find(arg => arg.startsWith('--mutate='))?.slice('--mutate='.length);
if (requested === 'all') {
  // Every mutation in its own process: each must exit 1.
  const { spawnSync } = await import('node:child_process');
  let survived = 0;
  for (const name of Object.keys(mutations)) {
    const result = spawnSync(process.execPath, [new URL(import.meta.url).pathname, `--mutate=${name}`], { encoding: 'utf8' });
    const caught = result.status === 1 && /FAIL/.test(result.stderr);
    if (!caught) survived++;
    console.log(`${caught ? 'caught  ' : 'SURVIVED'} ${name}${caught ? '' : `\n${result.stdout}${result.stderr}`}`);
  }
  console.log(`${Object.keys(mutations).length - survived} of ${Object.keys(mutations).length} mutations caught`);
  process.exit(survived ? 1 : 0);
} else if (requested !== undefined) {
  if (!Object.hasOwn(mutations, requested)) throw new Error(`Mutation must be one of ${Object.keys(mutations).join(', ')}, or all`);
  const ctx = await changed(requested);
  await report(mutations[requested].check, () => checks[mutations[requested].check](ctx));
} else {
  for (const name of Object.keys(mutations)) assert.ok(Object.hasOwn(checks, mutations[name].check), `${name} names no check`);
  for (const label of Object.keys(checks)) assert.ok(Object.values(mutations).some(m => m.check === label), `no broken version of: ${label}`);
  for (const [label, run] of Object.entries(checks)) await report(label, () => run({ sim: rules, themes: skins, growth, map: maps, save: saves, marks: cards, choose, page: pageSource }));
  for (const name of Object.keys(BOTS)) assert.ok(name);
  console.log(`${passed} checks passed, ${failed} failed; ${Object.keys(mutations).length} mutations (run --mutate=all)`);
}
process.exit(failed ? 1 : 0);
