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
import { play, longestGap, BOTS, TAPS } from './bots.mjs';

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

  'the first handoff needs four shown fits, two coached tries and a watched solo: never under 60 s'(ctx) {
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
      assert.ok(quick.marks[1] >= 60, `seed ${seed}: a player with instant hands handed over at ${quick.marks[1]} s`);
      const trusting = play('coach-trust', { sim, seed, pace: 0.1, until: x => x.stage === 1 });
      assert.ok(trusting.marks[1] >= 60, `seed ${seed}: a trusting player with instant hands handed over at ${trusting.marks[1]} s`);
    }
    console.log(`     instant hands, seed 1: ${play('sensible', { sim, pace: 0.1, until: x => x.stage === 1 }).marks[1].toFixed(1)} s`);
  },

  'the sensible player hands over between 90 and 180 s and never waits over 30 s for a decision before minute ten'(ctx) {
    const sim = ctx.sim, rows = [];
    for (const seed of SEEDS) {
      const { marks, decisions, state } = play('sensible', { sim, seed });
      assert.ok(marks[1] >= 90 && marks[1] <= 180, `seed ${seed}: first handoff at ${marks[1]} s`);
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
      // Method: reusing keeps parts, buying is quicker per unit; switching when the parts are spent beats both.
      const reuse = run('method-reuse'), bought = run('method-buy');
      assert.ok(reuse.state.recovered > 1000 && bought.state.recovered < 60, `seed ${seed}: the method no longer decides what is kept`);
      assert.ok(t3(base) < t3(reuse) && t3(base) < t3(bought), `seed ${seed}: one method alone is at least as fast as switching`);
      // Customers: locals bring trust, large orders bring coins.
      const locals = run('policy-locals'), large = run('policy-large');
      assert.ok(locals.state.trust > 1.5 * large.state.trust, `seed ${seed}: locals did not bring more trust`);
      assert.ok(large.state.coins > 1.3 * locals.state.coins, `seed ${seed}: large orders did not bring more coins`);
      // Coaching: trusting her setting is faster, correcting it earns more trust.
      const trusting = run('coach-trust');
      assert.equal(trusting.state.habit, 'confident');
      assert.equal(base.state.habit, 'careful');
      assert.ok(t3(trusting) < t3(base) && base.state.trust > 1.1 * trusting.state.trust, `seed ${seed}: one way of coaching is simply better`);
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
    assert.equal(s.coins - before.coins, 2 * sim.SITES[0].fee, 'a hand repair did not pay double');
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

  'a save loads exactly, and a damaged one is refused'(ctx) {
    const sim = ctx.sim;
    const all = samples(sim, 2, 5);
    for (const s of all) assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(s))), s, `the save at ${s.t} ms did not load exactly`);
    assert.ok(all.some(s => s.coach) && all.some(s => s.solo) && all.some(s => s.late?.order) && all.some(s => s.done), 'the samples miss a kind of moment');
    const good = all.find(s => s.stage === 2 && s.crews.length > 1);
    const broken = [
      s => { s.coins = -5; }, s => { s.stage = 9; }, s => { s.bench.gauge = 300; }, s => { s.crews[0].hands = 9; },
      s => { s.sites[1].done = 99999; }, s => { s.method = 'c'; }, s => { delete s.trust; }, s => { s.extra = 1; },
      s => { s.crews[0].w.pop(); }, s => { s.late = {}; }, s => { s.v = 1; }, s => { s.learn[1] = 99; }, s => { s.jig = 12; },
    ];
    broken.forEach((damage, i) => {
      const copy = structuredClone(good);
      damage(copy);
      assert.equal(sim.restore(copy), null, `damaged save ${i} was accepted`);
    });
    for (const junk of [null, 0, 'x', [], {}, { v: 2 }]) assert.equal(sim.restore(junk), null);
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
  'quick-coach': { check: 'the first handoff needs four shown fits, two coached tries and a watched solo: never under 60 s',
    from: 'export const COACH_STEP = 5000;', to: 'export const COACH_STEP = 500;' },
  'early-handoff': { check: 'the first handoff needs four shown fits, two coached tries and a watched solo: never under 60 s',
    from: 'export const NEED = 2; ', to: 'export const NEED = 1; ' },
  'dear-hands': { check: 'the sensible player hands over between 90 and 180 s and never waits over 30 s for a decision before minute ten',
    from: 'hands: [[6, 8, 12, 16, 20, 24, 60, 75]', to: 'hands: [[36, 48, 72, 96, 120, 144, 160, 175]' },
  'flags-clear-themselves': { check: 'doing nothing stalls every chapter, and pressing one control never moves a chapter on',
    from: 'const canDo = (s, tr) => knows(s, tr) || s.gauge >= tr;', to: 'const canDo = () => true;' },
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
    from: 'confident: [92, -10]', to: 'confident: [100, 5]' },
  'no-lesson': { check: 'the bench deepens: flagged units settle back or need a finer fit, and each one done is a lesson',
    from: 's.learn[b.trait] = Math.min(LESSONS, had + (precise ? 2 : 1));', to: 's.learn[b.trait] = had;' },
  'no-spring': { check: 'the bench deepens: flagged units settle back or need a finer fit, and each one done is a lesson',
    from: 'const spring = springy ? 8 + (h >>> 8) % 13 : 0;', to: 'const spring = 0;' },
  'loose-restore': { check: 'a save loads exactly, and a damaged one is refused',
    from: "data.stage > 6 || data.jig > 9 || ", to: '' },
  'drop-old': { check: 'a round 1 save continues: nothing the player had is lost, and the run still finishes',
    from: '  if (!o) return null;\n  const s = create(o.seed);', to: '  return null;\n  const s = create(o.seed);' },
  'forgetful-migration': { check: 'a round 1 save continues: nothing the player had is lost, and the run still finishes',
    from: '  s.hand.n = o.manual;\n', to: '  s.hand.n = 0;\n' },
  'unfrozen-ending': { check: 'the run ends once, and the ending does not move',
    from: 'if (state.done || state.solo) return state;', to: 'if (state.solo) return state;' },
};

async function variantOf(name) {
  const { from, to, file = './sim.js' } = mutations[name];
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
    map: file === './map.js' ? variant : maps };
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
  for (const [label, run] of Object.entries(checks)) await report(label, () => run({ sim: rules, themes: skins, growth, map: maps }));
  for (const name of Object.keys(BOTS)) assert.ok(name);
  console.log(`${passed} checks passed, ${failed} failed; ${Object.keys(mutations).length} mutations (run --mutate=all)`);
}
process.exit(failed ? 1 : 0);
