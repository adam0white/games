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
import * as line from './company.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { play, choose, longestGap, town as townRun, BOTS, TAPS } from './bots.mjs';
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
// The start of chapter 5 for a seed, played once per rules module.
const fives = new WeakMap();
function five(sim, seed) {
  if (!fives.has(sim)) fives.set(sim, new Map());
  const memo = fives.get(sim);
  if (!memo.has(seed)) memo.set(seed, reach(sim, 4, seed));
  return structuredClone(memo.get(seed));
}
// Minutes from the start of chapter 5 to its handoff for one bot, or null for a stall in an hour.
function chapter5(sim, name, seed, opts = {}) {
  const from = five(sim, seed);
  const { state } = play(name, { sim, from, maxSeconds: HOUR, until: s => s.stage === 5, ...opts });
  return state.stage === 5 ? (state.t - from.t) / 60000 : null;
}
const NW_SEEDS = [1, 2, 3, 4, 5];
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

// Positions along one whole run, a few inputs apart, so every kind of moment is represented.
function samples(sim, seed = 1, every = 9) {
  const out = [];
  let n = 0;
  const { state } = play('sensible', { sim, seed, until: s => { if (n++ % every === 0) out.push(s); return false; } });
  out.push(state);
  return out;
}
const CO_PACE = 'the Company: the sensible player hands over in 6 to 11 minutes, 7 to 9 on the mean; nothing, one tap, no samples, no resets or one band everywhere stall, at 8 hours and at 100 too; with the count met and a workshop failing the handoff stays shut and Jo names the workshop';
const CO_SIGNS = 'the Company: resetting on every reading is over 1.15 times the sensible minutes on at least 16 of 20 runs and sends more back; a sign beats a timer and never; readings off by 6 cost a fifth; Jo judges a reset by its next 40';
const CO_FIRST = 'the Company: the line runs with no press, Jo names the first decision inside a minute, and the first-time player finishes within 1.3 times on the mean and never sits 25 s with nothing worth deciding';
const CO_AWAY = 'the Company: away, the line runs untouched to the first sign and holds there, for an hour or ten years; no rhythm of playing and leaving skips a sign';
const CO_TRUE = 'the Company: no number on the Line tab follows a centre nobody measured; batch counts, door-check buttons (of 40, like the row) and resets do what they say';
const CO_TRAY = 'the Company: a unit from before a reset never counts; a unit asked for by workshop comes; putting back is free; a full tray never blocks; the card follows the signs and the counts; a reset by 0 is never made';
const CO_VOICES = 'the Company: one list says what is worth doing now; over 300 states (tray, gauge, after a reset, count met, held, a tight door, the account) the card, Jo, the badge, the rows and the bench table name the same workshop and action in both languages, state the level wherever they say steady or failing, and say "nothing needs you" only of an empty list';
const CO_DOOR = 'the Company: a door check to 12 everywhere sends back under half of what none does; with late comebacks that door saves time, and routine samples prevent returns with foremen on or off';
const CO_END = 'the Company: the chapter ends with an account the player must pass: the first handoff puts it on the table and the line stands, the second opens chapter 5; it survives a save; a save from before this build past the Company never gets one; a reset the card offered is never counted against the player, one of a steady workshop with no offer is';
const CO_RULES = 'the Company: one reading or a reset of the workshop Jo held lifts the hold; once the count is met no tool wears and the count stands; the note on return gives what the line delivered';
const CO_CARD = 'the Company: from any door check on any workshop, mid-chapter or with the count met, the player who only follows the card reaches the handoff; a door that keeps a workshop failing is named, with the looser one';
const CO_LOAD = 'the Company: no value in a v3 save makes loading throw; a save the rules cannot read is kept aside and the page starts; one that loads can be viewed and played';
const CO_SAVE = 'the Company: a save written by the first build of 2.3.0 loads with the new fields filled in, and plays on';
const CO_TEACH = 'round 6 foreman proof is local to the workshop and counts three accurate readings judged correctly by hand';
const CO_FOREMAN = 'round 6 foreman readings use the line sample rules and stop at decisions, while away, or when the gauge is occupied';
const CO_POLICY = 'round 6 foreman follows the workshop rule the player proved';
const CO_LATE = 'Company late comebacks follow the shipment across a door change, reset, save and absence';
function readHand(line, co, shop, offset = 0, error = 0, epoch = co.shops[shop].epoch) {
  co.at = { shop, epoch, off: offset, gauge: 50 + offset + error, moved: true };
  line.act(co, 'read');
}
const R5_BADGE = 'round 5: Bench badge counts the current tray';
const R5_SLOTS = 'round 5: the tray keeps three fixed slots';
const R5_REDRAW = 'round 5: the bench redraws when its return count changes';
const R5_LIT = 'round 5: the late header hides the final LIT tally';
const R5_BADGE_WORDS = 'round 5: the Line explains its optional badge';
const R5_UNCERTAINTY = 'round 5: the bench explains reset uncertainty';
const R5_HOLLOW = 'round 5: the chart explains hollow dots after a method change';
const R5_INEZ = 'round 5: the first Inez handoff identifies her';
const STORY_CARDS = 'round 6 story: opening and catch-up are single cards, all handoffs show the leaving and arriving chapters with the player’s actual results';
const STORY_GOALS = 'round 6 story: chapter goals always give a current action, its purpose and true progress';

const round5Words = (ctx, lang) => (key, vars = {}) => (ctx.growth.GROWTH[lang][key] ?? key)
  .replaceAll('{Shop}', 'Workshop').replaceAll('{shop}', 'workshop').replace(/\{(\w+)\}/g, (all, k) => vars[k] ?? all);
const pageFunction = (source, name, scope) => {
  const start = source.indexOf('\nfunction ' + name + '(');
  assert.ok(start >= 0, `missing page function ${name}`);
  return runInNewContext('(' + source.slice(start + 1, source.indexOf('\n}', start) + 2) + ')', scope);
};
function round5Page(ctx, lang) {
  const elements = new Map(), live = [];
  const make = (tag, props = {}, ...kids) => ({
    tag, ...props, kids, append(...nodes) { this.kids.push(...nodes); }, replaceChildren() { this.kids = []; },
    dataset: {}, querySelector() { return this; },
    setAttribute(name, value) { this[name] = value; }, getAttribute(name) { return this[name]; },
  });
  const $ = id => { if (!elements.has(id)) elements.set(id, make(id)); return elements.get(id); };
  const scope = {
    $, make, put: (id, value) => { $(id).text = value; }, live, tab: 'work', lang: () => lang,
    t: round5Words(ctx, lang), unit: key => key, section: (_k, _h, text) => { $('story').text = text; }, action() {},
    lineWords: ctx.sim.company.words, lineTable: ctx.sim.company.table, handoffStatus: ctx.sim.company.handoffStatus,
    perSecond: r => (r / 1000).toFixed(1), signed: ctx.sim.company.signed, bandName: b => '±' + b,
    litAll: s => s.lit + Math.floor(s.co.count / 1000), TRAY: 3, LEVEL: 4, FLOOR: 28, SURE: 2, STOP: 5, give: () => 6,
    coShown: -1, coSlots: [], coTrayRows: () => {},
  };
  return { $, live, scope, draw: (name, ...args) => pageFunction(ctx.page, name, scope)(...args) };
}
const CO_JO_AFTER = 'Jo after a pull';
const CO_ROW_DOOR = 'door on the row';
const CO_SHARED_VERDICT = 'Jo and the bench verdict';
const CO_FOOTER = 'handoff footer blocker';
const CO_FAIL_FIRST = 'failing workshop first';
const CO_MORE_WAITING = 'another sample takes the waiting one';
const CO_COUNT_ITEM = 'count met names the next action';

function companyText(growth, lang) {
  return (key, vars = {}) => {
    const text = growth.GROWTH[lang][key];
    assert.ok(typeof text === 'string', `${lang}: no line ${key}`);
    return text.replaceAll('{Shop}', 'WS').replaceAll('{shop}', 'ws').replaceAll('{item}', 'unit').replace(/\{(\w+)\}/g, (all, k) => (k in vars ? String(vars[k]) : all));
  };
}

function companyPosition(sim) {
  const co = sim.company.create(1);
  for (const shop of co.shops) Object.assign(shop, { lg: 39_000, lb: 1000, ls: 24 });
  return { ...sim.create(1), stage: 3, co, coach: null, solo: null };
}
// The Company from the third handoff: five real handoffs (`starts`), and twenty runs from them that differ in the
// draw of samples (`runs`). stats: what a bot made of each run (minutes are Infinity when an hour is not enough).
const companyCache = new WeakMap();
function companyRuns(sim) {
  if (companyCache.has(sim)) return companyCache.get(sim);
  const seeds = [1, 2, 3, 4, 5], starts = seeds.map(seed => play('sensible', { sim, seed, until: s => s.stage >= 3 }).state), memo = new Map();
  for (const from of starts) assert.ok(from.stage === 3 && from.co && !from.late && from.co.count === 0, 'the third handoff did not open the Company');
  const runs = Array.from({ length: 20 }, (_, k) => { const s = structuredClone(starts[k % 5]); s.co.seed = ((k + 1) * 7919) >>> 0; return s; });
  const stats = (name, pace = 2, n = runs.length, { lateComebacks = false, foreman = false } = {}) => {
    const key = [name, pace, n, lateComebacks, foreman].join('|');
    if (!memo.has(key)) memo.set(key, runs.slice(0, n).map(from => {
      if (lateComebacks) from = { ...from, co: sim.company.create(from.co.seed, from.co.shops.length, true) };
      const { state } = play(name, { sim, from, pace, maxSeconds: HOUR, until: s => s.stage > 3, preferences: { foreman } });
      const good = state.co.shops.reduce((sum, shop) => sum + shop.good, 0), back = state.co.shops.reduce((sum, shop) => sum + shop.back, 0);
      const assisted = state.co.shops.reduce((sum, shop) => sum + (shop.foreman?.reads ?? 0), 0);
      return { min: state.stage > 3 ? Number(((state.marks[4] - from.t) / 60000).toFixed(1)) : Infinity, back: 100 * back / Math.max(1, good + back), sets: state.co.sets, reads: state.co.readsN, assisted, count: state.co.count };
    }));
    return memo.get(key);
  };
  const got = { seeds, starts, runs, stats };
  companyCache.set(sim, got);
  return got;
}
const counters = s => [s.lit, s.coins, s.salvage, s.trust, s.recovered, s.bought, s.hand.n, s.std[0], s.std[1], s.learn[1], s.learn[2],
  s.jig, s.gauge, s.crews.length, ...s.crews.map(c => c.hands), ...s.sites.map(site => site.done)];
const choicesOf = s => ({ stage: s.stage, method: s.method, policy: s.policy, jig: s.jig, gauge: s.gauge, crews: s.crews.map(c => c.hands),
  fresh: s.fresh.crew, gaugeAt: s.bench.phase === 'open' ? s.bench.gauge : -1, coachDone: s.coachDone, habit: s.habit,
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

const ROUTES = 'crews route themselves; the crew just taught is the one routing question; a lesson is recorded where it was given';
const OFFERS = 'both watches and the solo can be skipped; every offer says what it changes; the first-time player is never quiet over 20 s in the town and never stranded';
const R6_STORY_SAVE = 'round 6: opening and catch-up each persist dismissal; handoff cards persist their page; old runs retain their chapter';
const R6_CHAPTER_STATS = 'round 6: every handoff freezes the outgoing chapter numbers and the finish freezes chapter seven';
const R6_MASTERY = 'round 6: exact fits make a streak and a first; rough fits and misses end the streak; the best and first survive reload';
const R6_WAIT = 'round 6: the Test control fills for a hold or miss; only a hold can buffer the next step';

const GROW_LADDER = 'round 6 Grow: three paid hand purchases earn the suggestion; three paid uses and Town earn auto-buy';
const DISPATCH_LADDER = 'round 6 Dispatch: two valid hand assignments earn Jo and the setting can leave an idle crew to the player';
const OLD_HELPERS = 'round 6 Saves: old purchases and town routing keep their helpers and new practice survives reload';
const NW_PACE = 'chapter 5, the trucks: a second road costs its whole length again; the sensible player hands over in 6.5 to 9.5 min (7 to 9 on the mean); loading every branch at once or filling the truck in list order take at least 1.12 times as long, the two nearest or one branch a trip at least 1.5 times; nothing, a tapped Send or a tapped branch stalls';
const NW_COLD = 'chapter 5, the trucks: the card always names the road that brings crates home fastest; Ravi names a road inside 20 s; a first-time player who loads the road the card names and sends it (one input every 5 s) finishes within 1.2 times the sensible mean';
const NW_AWAY = 'chapter 5, the trucks: one long step equals the same time in slices; an hour and ten years away leave the same network and never lower the count; every state reached loads';
const NW_SAVES = 'chapter 5 saves: every 2.4.0 save loads; one already into the round 1 orders keeps them and reaches the ending; one just arrived plays the trucks and reaches the ending; a 2.5.0 save played on by 2.4.0 loads with its trucks kept';
const NW_RULES = 'chapter 5 rules: the round 1 setting stamps the orders; switching either way keeps both sides\' progress; handing over (also with a round 1 order in flight) opens chapter 6 with what three round 1 orders could give, and the frozen rules reach the ending';
const NW_PAGE = 'chapter 5 on the page: Options offers the rules, the page sends what it runs on to the rules, and the lab record says which rules each chapter 5 was played on and each trip';
const CO_TIMING_PAGE = 'Company return timing is a player setting; chapter entries and exits record the rules played';

const checks = {
  [NW_PACE]({ sim }) {
    const sensible = NW_SEEDS.map(seed => chapter5(sim, 'sensible', seed));
    assert.ok(sensible.every(m => m !== null && m >= 6.5 && m <= 9.5), `sensible minutes ${sensible.map(m => m?.toFixed(1)).join(', ')}`);
    const ref = mean(sensible);
    assert.ok(ref >= 7 && ref <= 9, `sensible mean ${ref.toFixed(2)} min`);
    // The rule itself: branches on one road share the trip, a second road costs its whole length again.
    { const nw = structuredClone(five(sim, 1).nw); for (const b of [0, 1, 3]) nw.branches[b].wait = 1;
      const { STOP: stop, ROADS: roads } = sim.network, at = (r, k) => roads[r].branches[k].at;
      assert.equal(sim.network.tripOf(nw, [0, 1]).seconds, 2 * at(0, 1) + 2 * stop, 'one road: out to the farthest pick and back');
      assert.equal(sim.network.tripOf(nw, [0, 3]).seconds, 2 * at(0, 0) + 2 * at(1, 0) + 2 * stop, 'two roads: each costs its whole length'); }
    for (const [name, least] of [['roads-all', 1.12], ['roads-full', 1.12], ['roads-near', 1.5], ['roads-one', 1.5]]) {
      const got = NW_SEEDS.map(seed => chapter5(sim, name, seed));
      const m = got.every(x => x !== null) ? mean(got) : Infinity;
      assert.ok(m >= least * ref, `${name}: ${m.toFixed(2)} min against ${ref.toFixed(2)} (needs ${least} x)`);
    }
    for (const seed of [1, 2]) {
      assert.equal(chapter5(sim, 'roads-idle', seed), null, 'doing nothing finished chapter 5');
      for (const tap of ['tap-go', 'tap-pick', 'tap-handoff']) {
        const from = five(sim, seed);
        const { state } = play(null, { sim, from, tap, maxSeconds: HOUR, until: s => s.stage === 5 });
        assert.equal(state.stage, 4, `${tap} pressed again and again finished chapter 5`);
        assert.ok(!state.nw || state.nw.count <= 3, `${tap} delivered ${state.nw?.count}`);
      }
    }
  },
  [NW_COLD]({ sim }) {
    const from = five(sim, 1);
    const heard = sim.advance(from, 20);
    assert.equal(heard.said.k, 'nwFirst', `after 20 s with no truck sent Ravi said ${heard.said.k}`);
    assert.ok(heard.said.a >= 1 && heard.said.a <= 2, 'Ravi named no open road');
    // The card names the road whose waiting crates come home fastest a second, at every home stop of a run.
    let looks = 0;
    play('sensible', { sim, from: five(sim, 2), maxSeconds: HOUR, until: x => {
      const v = x.stage === 4 && x.nw?.on ? sim.network.view(x.nw) : null;
      if (v?.best) {
        looks++;
        for (let road = 0; road < sim.network.ROADS.length; road++) {
          const pick = sim.network.roadPick(x.nw, road), tr = pick.length ? sim.network.tripOf(x.nw, pick) : null;
          if (tr) assert.ok(v.best.crates * tr.seconds >= tr.crates * v.best.seconds, `the card names road ${v.best.road + 1} where road ${road + 1} brings crates home faster`);
        }
      }
      return x.stage === 5;
    } });
    assert.ok(looks >= 20, `too few looks at the card (${looks})`);
    const ref = mean(NW_SEEDS.map(seed => chapter5(sim, 'sensible', seed)));
    const cold = NW_SEEDS.map(seed => chapter5(sim, 'roads-cold', seed, { pace: 5 }));
    assert.ok(cold.every(m => m !== null), 'the card follower stalled');
    assert.ok(mean(cold) <= 1.2 * ref, `card follower ${mean(cold).toFixed(2)} min against ${ref.toFixed(2)}`);
  },
  [NW_AWAY]({ sim }) {
    let s = five(sim, 2);
    s = sim.advance(s, 30);
    s = sim.act(sim.act(s, 'road', 0), 'go');
    assert.ok(s.nw.trips === 1 && s.nw.truck.out > 0, 'the truck did not leave');
    const long = sim.advance(s, 47);
    let sliced = s;
    for (let k = 0; k < 47 * 4; k++) sliced = sim.advance(sliced, 0.25);
    assert.deepEqual(sliced.nw, long.nw, 'slices and one step disagree');
    // Also while the truck is still out and every branch is still ordering (nothing stands yet).
    let part = s; for (let k = 0; k < 12; k++) part = sim.advance(part, 1);
    assert.deepEqual(part.nw, sim.advance(s, 12).nw, 'twelve seconds in one step and in seconds disagree');
    const hour = sim.advance(s, HOUR, true), ten = sim.advance(s, 10 * 365 * 86400, true);
    assert.deepEqual(ten.nw, hour.nw, 'ten years away differ from an hour');
    assert.ok(hour.nw.count >= s.nw.count && hour.nw.truck.out === 0 && hour.nw.trips === s.nw.trips, 'time away sent a truck or lost a delivery');
    assert.ok(hour.nw.count - s.nw.count <= s.nw.truck.drops.reduce((n, d) => n + d[2], 0), 'time away delivered more than the truck carried');
    for (const x of [s, long, hour, ten]) assert.ok(sim.restore(JSON.parse(JSON.stringify(x))), 'a state reached does not load');
    let n = 0;
    play('sensible', { sim, from: five(sim, 3), maxSeconds: HOUR, until: x => { if (n++ % 7 === 0) assert.ok(sim.restore(JSON.parse(JSON.stringify(x))), `a chapter 5 state does not load at ${x.t}`); return x.stage === 5; } });
  },
  [NW_SAVES]({ sim }) {
    const fx = JSON.parse(readFileSync(new URL('./saves-2.4.0.json', import.meta.url), 'utf8')).saves;
    let kept = 0, fresh = 0;
    for (const [name, save] of Object.entries(fx)) {
      const state = sim.restore(JSON.parse(JSON.stringify(save.state)));
      assert.ok(state, `${name}: a 2.4.0 save does not load`);
      assert.equal(state.nw, null, `${name}: a 2.4.0 save was given trucks on load`);
      const next = sim.advance(state, 1);
      if (state.stage === 4) {
        const started = state.late.completed[4] > 0 || Boolean(state.late.order);
        assert.equal(next.nw.on, !started, `${name}: ${started ? 'round 1 progress was put aside' : 'a fresh chapter 5 did not get the trucks'}`);
        if (started) kept++; else fresh++;
        if (started) assert.equal(next.late.completed[4], state.late.completed[4], `${name}: round 1 progress changed on load`);
      } else assert.equal(next.nw, null, `${name}: trucks outside chapter 5`);
      const end = play('sensible', { sim, from: state, maxSeconds: 3 * HOUR }).state;
      assert.ok(end.done, `${name}: did not reach the ending`);
    }
    assert.ok(kept >= 3 && fresh >= 1, `too few cases (${kept} kept on round 1, ${fresh} fresh)`);
    // A 2.5.0 save played on by 2.4.0 (a rollback): its run clock is ahead of the trucks'. It loads, the trucks keep
    // their count and take up from now, and the round 1 progress made meanwhile stays.
    const mid = sim.advance(five(sim, 1), 60), ahead = { ...mid, t: mid.t + 30000, nwT: mid.nwT };
    const back = sim.restore(JSON.parse(JSON.stringify(ahead)));
    assert.ok(back && back.nw.count === mid.nw.count && back.nwT === back.t, 'a 2.5.0 save played on by 2.4.0 does not load, or its trucks caught up time they did not see');
  },
  [NW_RULES]({ sim }) {
    const base = five(sim, 4);
    // The round 1 setting stamps chapter 5 when it is entered.
    const before = play('sensible', { sim, seed: 4, until: s => s.stage === 3 && sim.canHandoff(s) && s.co.closing }).state;
    const kept = sim.act(before, 'handoff', undefined, undefined, { round1: true });
    assert.ok(kept.stage === 4 && kept.nw && kept.nw.on === false, 'the round 1 setting did not keep the orders');
    assert.ok(sim.act(before, 'handoff').nw.on, 'the default did not give the trucks');
    // Switching keeps both sides.
    let s = sim.advance(base, 20);
    s = sim.act(sim.act(s, 'road', 0), 'go');
    s = sim.advance(s, 40);
    const count = s.nw.count;
    s = sim.act(s, 'rules5', 'round1');
    assert.equal(s.nw.on, false, 'the switch to round 1 did not take');
    s = sim.act(s, 'a');
    assert.ok(s.late.order, 'no round 1 order could be chosen after the switch');
    s = sim.advance(s, 10);
    s = sim.act(s, 'rules5', 'roads');
    assert.ok(s.nw.on && s.nw.count === count, 'switching back lost deliveries');
    assert.ok(s.late.order, 'switching back lost the round 1 order');
    // Finish on the trucks with the round 1 order still out: it lands, and chapter 6 opens from round 1 numbers.
    const done = play('sensible', { sim, from: s, maxSeconds: HOUR, until: x => x.stage === 5 }).state;
    assert.equal(done.stage, 5, 'the handoff with a round 1 order in flight did not open chapter 6');
    assert.ok(old.restore(done.late), 'chapter 6 does not stand on valid round 1 rules');
    assert.ok(done.late.completed[4] === 3 && done.late.stores <= 30 && done.late.freight <= 30, `chapter 5 gave ${done.late.stores} stores and ${done.late.freight} freight`);
    const rich = s.late.stores + s.late.freight + 9;
    assert.ok(done.late.stores + done.late.freight <= rich, 'the trucks gave more than three round 1 orders could');
    // A round 1 order placed at the last moment and still out at the handoff lands then: counted, its gain in the books.
    let ready = play('sensible', { sim, from: five(sim, 4), maxSeconds: HOUR, until: x => x.stage === 4 && sim.canHandoff(x) }).state;
    ready = sim.act(sim.act(sim.act(ready, 'rules5', 'round1'), 'a'), 'rules5', 'roads');
    const order = ready.late.order;
    assert.ok(order && ready.nw.on, 'no round 1 order out at the handoff');
    const after = sim.act(ready, 'handoff');
    assert.ok(after.stage === 5 && after.late.order === null && after.late.completed[4] === 3, 'the round 1 order out at the handoff was not landed');
    for (const [key, n] of Object.entries(order.gain)) if (typeof n === 'number' && n > 0) assert.ok(after.late[key] >= ready.late[key] + n, `the order's ${key} was not paid`);
    for (const seed of NW_SEEDS) {
      const end = play('sensible', { sim, from: five(sim, seed), maxSeconds: 3 * HOUR }).state;
      assert.ok(end.done, `seed ${seed}: the frozen rules did not reach the ending after the trucks`);
      const row = end.journey.chapters[4];
      assert.ok(row && row.delivered === 240, `seed ${seed}: chapter 5's record says ${row?.delivered} delivered`);
    }
  },
  [CO_TIMING_PAGE](ctx) {
    const { page, growth } = ctx;
    assert.match(page, /comebackTiming: \{ values: \['immediate', 'nextBatch'\], def: 'immediate' \}/, 'immediate returns must stay the default');
    assert.match(page, /only: \[[^\]]*'comebackTiming'[^\]]*\], onChange: settingChanged/, 'the timing choice is missing from Options');
    assert.match(page, /lateComebacks: options\.get\('comebackTiming'\) === 'nextBatch'/, 'the Company does not receive the chosen timing');
    for (const lang of LANGS) {
      for (const key of ['comebackTiming', 'immediate', 'nextBatch', 'coLateReturns', 'coReported', 'coWaitingReport', 'coRework', 'coGoalRework', 'coDoNote_provingLate', 'jo_provingLate']) {
        assert.ok(growth.GROWTH[lang][key], `${lang}: no text for ${key}`);
      }
      const ui = round5Page(ctx, lang), line = ctx.sim.company.create(1, 3, true);
      ui.scope.options = { get: () => 'off' };
      const view = () => ({ co: ctx.sim.company.view(line) });
      ui.draw('lineTab', view());
      const text = () => { for (const update of ui.live) update(view()); return ui.$('panel').kids[0].kids[1].textContent; };
      assert.ok(text().includes(String(view().co.shops[0].good)), 'the last report is missing');
      line.shops[0].proved = false;
      assert.equal(text(), ui.scope.t('coWaitingReport'), 'an unreported batch appears to have a result');
      line.shops[0].returns.work = 3 * line.shops[0].rate;
      assert.equal(text(), ui.scope.t('coRework', { n: 3 }), 'the line does not explain the returned work');
    }
    for (const timing of ['immediate', 'nextBatch']) {
      const co = { shops: [timing === 'nextBatch' ? { returns: {} } : {}] }, events = [], starts = [];
      const selection = timing === 'immediate' ? 'nextBatch' : 'immediate';
      const scope = { screen: 'menu', store() {}, recording: false, syncRules5() {}, lang: () => 'en', BUILD: 'test',
        options: { snapshot: () => ({ comebackTiming: selection }) },
        rec: { event: (type, data) => events.push([type, { ...data }]), start: data => starts.push(data) } };
      scope.companyTiming = pageFunction(page, 'companyTiming', {});
      const transition = pageFunction(page, 'afterTransition', scope);
      scope.state = { stage: 3, co };
      pageFunction(page, 'startRecording', scope)();
      assert.equal(starts[0].comebackTiming, timing, 'resuming Company records the future setting as the current run');
      transition({ stage: 2 });
      scope.state = { stage: 4, co };
      transition({ stage: 3, co });
      assert.deepEqual(events, [3, 4].map(stage => ['prestige', { stage, comebackTiming: timing }]));
      transition({ stage: 4, co });
      assert.equal(events.length, 2, 'continuing the same chapter counted another entry');
    }
  },
  [NW_PAGE]({ page }) {
    assert.match(page, /chapter5: \{ values: \['roads', 'round1'\], def: 'roads' \}/, 'Options has no chapter 5 rules setting with the trucks as default');
    assert.match(page, /only: \[[^\]]*'chapter5'[^\]]*\], onChange: settingChanged/, 'the chapter 5 setting is not drawn in Options');
    assert.match(page, /round1: options\.get\('chapter5'\) === 'round1'/, 'the page does not send the setting to the rules');
    assert.match(page, /act\(state, 'rules5', value/, 'changing the setting in chapter 5 does not switch the run');
    assert.match(page, /rules5: previous\.nw\.on \? 'roads' : 'round1'/, 'the prestige event does not say which rules chapter 5 was played on');
    assert.match(page, /rec\.event\('trip', \{ crates:/, 'trips are not recorded');
  },
  [GROW_LADDER]({ sim }) {
    let s = reach(sim, 1);
    s.coins = s.salvage = 1000;
    const last = state => {
      const o = sim.view(state).suggest;
      return [o.what, o.index];
    };
    const spent = state => [state.jig, state.gauge, ...state.crews.map(crew => crew.hands)];
    assert.equal(sim.view(s).helpers?.suggestion, false, 'the first Grow purchase did not start with the suggestion locked');
    assert.deepEqual(spent(sim.act(s, 'suggest', ...last(s))), spent(s), 'the locked suggestion spent money');
    const empty = { ...s, coins: 0, salvage: 0 };
    assert.equal(sim.act(empty, 'buy', 'hands', 0).helpers.manualBuys, 0, 'an unpaid purchase taught the helper');
    s = sim.act(sim.act(s, 'buy', 'jig'), 'buy', 'hands', 0);
    assert.equal(s.helpers.manualBuys, 2);
    assert.equal(sim.view(s).helpers.suggestion, false, 'two purchases earned the suggestion');
    s = sim.act(s, 'buy', 'hands', 0);
    assert.equal(s.helpers.manualBuys, 3);
    assert.equal(sim.view(s).helpers.suggestion, true, 'three purchases did not earn it');
    assert.deepEqual(spent(sim.act(s, 'suggest', ...last(s), { suggestion: false })), spent(s), 'the disabled helper spent money');
    assert.equal(sim.act(s, 'suggest', 'hands', 9).helpers.suggestedBuys, 0, 'a bogus helper purchase counted');
    s = sim.act(s, 'suggest', ...last(s));
    s = sim.act(s, 'suggest', ...last(s));
    assert.equal(s.helpers.suggestedBuys, 2);
    assert.equal(s.helpers.manualBuys, 3, 'helper purchases counted as hand purchases');
    const streetDone = s => {
      s = structuredClone(s);
      s.sites[0].next = s.sites[0].done = sim.SITES[0].n;
      return sim.act(s, 'handoff');
    };
    assert.equal(sim.view(streetDone(s)).helpers.autoBuy, false, 'two uses earned auto-buy');
    s = sim.act(s, 'suggest', ...last(s));
    assert.equal(sim.view(s).helpers.autoBuy, false, 'auto-buy arrived on the Street');
    s = streetDone(s);
    assert.equal(sim.view(s).helpers.autoBuy, true, 'auto-buy did not arrive in Town');
    s = sim.act(s, 'send', 0, 1);
    const off = sim.advance(s, 20), on = sim.advance(s, 20, false, { autoBuy: true });
    assert.deepEqual(spent(off), spent(s), 'auto-buy ran by default');
    assert.notDeepEqual(spent(on), spent(s), 'enabled auto-buy never bought an affordable offer');
    for (const key of ['manualBuys', 'suggestedBuys', 'manualSends']) assert.equal(on.helpers[key], s.helpers[key], 'auto-buy altered a practice count');
    let sliced = s;
    for (let i = 0; i < 20; i++) sliced = sim.advance(sliced, 1, false, { autoBuy: true });
    assert.deepEqual(on, sliced, 'the number of auto-buys changed with time-step size');
    const auto = { autoBuy: true };
    const short = { ...s, jig: 0, coins: 0, salvage: sim.PRICE.jig[0] - 1 };
    let hand = sim.act(sim.advance(short, 0.01, false, auto), 'open', undefined, undefined, auto);
    assert.equal(hand.jig, 0, 'Inez spent a part the player had not earned yet');
    hand = sim.act(hand, 'adjust', hand.bench.target + hand.bench.spring, undefined, auto);
    hand = sim.act(hand, 'test', undefined, undefined, auto);
    assert.equal(hand.jig, 1, 'Inez ignored the part a hand fit just earned');
  },
  [DISPATCH_LADDER]({ sim }) {
    let s = reach(sim, 2);
    s.coins = 1000;
    assert.equal(sim.view(s).helpers?.dispatcher, false, 'Jo arrived before the first hand assignment');
    assert.equal(s.crews[0].site, -1, 'a new run skipped the first hand assignment');
    assert.ok(sim.view(s).waiting.includes('send'), 'the initial idle crew is absent from the away note');
    assert.equal(sim.advance(s, 8).crews[0].site, -1, 'an untrained dispatcher assigned an idle crew');
    assert.equal(sim.act(s, 'send', 0, 0).helpers.manualSends, 0, 'a failed hand assignment taught Jo');
    s = sim.act(s, 'send', 0, 1);
    assert.equal(s.helpers.manualSends, 1, 'one real assignment did not count');
    assert.equal(sim.act(s, 'send', 0, 1).helpers.manualSends, 1, 'sending to the same district counted twice');
    s = sim.act(s, 'buy', 'crew');
    s = sim.act(s, 'buy', 'crew');
    assert.equal(s.crews[1].site, -1, 'Jo sent the second crew before two hand sends');
    const prefs = { dispatcher: false };
    const off = sim.act(s, 'send', 1, 2, prefs), on = sim.act(s, 'send', 1, 2);
    assert.equal(sim.view(on).helpers.dispatcher, true, 'the second valid send did not earn Jo');
    assert.equal(on.helpers.manualSends, 2, 'Jo’s dispatch counted as a hand send');
    assert.equal(off.crews[2].site, -1, 'Jo sent a third crew despite the setting');
    assert.equal(on.crews[2].site, sim.view(off).free[0], 'Jo did not send a third crew to the best open district');
    assert.equal(sim.advance(off, 10, false, prefs).crews[2].site, -1, 'the next tick ignored the dispatcher setting');
  },
  [OLD_HELPERS]({ sim }) {
    const street = reach(sim, 1);
    delete street.helpers;
    assert.equal(sim.view(sim.restore(street)).helpers?.suggestion, false, 'a Street save with no purchase skipped practice');
    street.jig = 1;
    const used = sim.restore(street);
    assert.equal(sim.view(used).helpers.suggestion, true, 'a Street save that may have used the helper lost it');
    assert.equal(used.helpers.suggestedBuys, 0, 'the old purchase invented a paid suggestion count');
    const town = reach(sim, 2);
    delete town.helpers;
    const oldTown = sim.restore(town);
    assert.equal(sim.view(oldTown).helpers.dispatcher, true, 'a Town save lost automatic routing');
    assert.equal(sim.view(oldTown).helpers.autoBuy, false, 'an older Town save started spending automatically');
    const practiced = sim.act(sim.act(reach(sim, 2), 'send', 0, 1), 'send', 0, 2);
    assert.equal(practiced.helpers.manualSends, 2);
    assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(practiced))).helpers, practiced.helpers, 'reload lost practice');
    const partial = sim.restore({ ...street, helpers: { suggestedBuys: 1 } });
    assert.equal(sim.view(partial).helpers.suggestion, true, 'a paid use in a partial save did not keep its helper');
  },
  [R6_STORY_SAVE]({ sim }) {
    let state = sim.create(1);
    assert.deepEqual(state.journey.card, { kind: 'opening', stage: 0, page: 0 });
    state = sim.act(state, 'story-skip');
    assert.equal(sim.restore(state).journey.card, null);
    state = reach(sim, 1);
    assert.deepEqual(state.journey.card, { kind: 'handoff', stage: 1, page: 0 });
    state = sim.act(state, 'story-next');
    assert.equal(sim.restore(state).journey.card.page, 1);
    delete state.journey;
    const old = sim.restore(state);
    assert.equal(old.stage, state.stage);
    assert.deepEqual(old.journey.card, { kind: 'catchup', stage: 1, page: 0 });
    assert.equal(sim.restore(sim.act(old, 'story-next')).journey.card, null);
  },
  [R6_CHAPTER_STATS]({ sim }) {
    const { state } = play('sensible', { sim, seed: 1 });
    assert.ok(state.done);
    const chapters = state.journey.chapters;
    assert.equal(chapters.length, 7);
    assert.ok(chapters.every(row => row && row.ms > 0));
    assert.equal(chapters[0].fits, 4);
    assert.equal(chapters[0].best, 95); // the sensible player deliberately aims one unit off
    assert.equal(chapters[0].ms, state.marks[1]);
    assert.ok(chapters[3].delivered >= 1600 && chapters[3].flaws > 0 && chapters[3].reads > 0 && chapters[3].bestRead < 101);
    assert.equal(chapters[6].orders, state.late.completed[6]);
    assert.deepEqual(state.journey.card, { kind: 'finish', stage: 6, page: 0 });
  },
  [R6_MASTERY]({ sim }) {
    let state = fit(sim, sim.create(1));
    state = fit(sim, settled(sim, state));
    assert.equal(state.journey.streak, 2);
    assert.equal(state.journey.firsts.perfect, 0);
    state = fit(sim, settled(sim, state), 2);
    assert.equal(state.journey.streak, 0);
    state = fit(sim, settled(sim, state));
    state = sim.act(sim.act(sim.advance(state, 2.1), 'next'), 'open');
    state = sim.act(state, 'test');
    const restored = sim.restore(state);
    assert.equal(restored.journey.streak, 0);
    assert.equal(restored.journey.bestStreak, 2);
    assert.equal(restored.journey.firsts.perfect, 0);
    assert.ok(restored.journey.exact.includes('lesson'));
  },
  [R6_WAIT]({ sim }) {
    const starting = sim.act(sim.create(1), 'open');
    const missed = sim.act(starting, 'test');
    assert.deepEqual(sim.view(missed).benchWait, { fill: 0, queue: false });
    const nearly = sim.advance(missed, 1);
    assert.deepEqual(sim.view(nearly).benchWait, { fill: 0.5, queue: false });
    const fitted = fit(sim, starting);
    assert.deepEqual(sim.view(sim.advance(fitted, 1)).benchWait, { fill: 0.5, queue: true });
    assert.equal(sim.view(sim.advance(fitted, 2)).benchWait, null);
    assert.equal(sim.view(sim.advance(fit(sim, { ...starting, bench: { ...starting.bench, src: 'guide' }, coach: { unit: 0, step: 3 } }), 1)).benchWait.queue, false);
  },
  async [STORY_CARDS](ctx) {
    const { chapterCards } = ctx.story ?? await import('./story.js');
    const { setTheme, setLang, t } = await import('./words.js');
    const entries = ['goalOpen', ...STAGES.map((_, i) => 'storyArrive' + i), 'storyArrive4roads'].sort();
    for (const skin of ctx.themes.THEME_IDS) for (const language of LANGS) {
      assert.deepEqual(Object.keys(ctx.themes.STORY_THEME[skin][language]).sort(), entries, `${skin}/${language}: missing arrival copy`);
    }
    for (const skin of ctx.themes.THEME_IDS) for (const language of LANGS) {
      setTheme(skin); setLang(language);
      const copy = line => assert.ok(line?.trim() && !line.includes('{') && !/^(story|stage)\w+$/.test(line), `${skin}/${language}: ${line}`);
      for (const mode of ['opening', 'catchup']) for (const stage of mode === 'opening' ? [0] : [0, 1, 2, 3, 4, 5, 6]) {
        const cards = chapterCards(mode, stage, undefined, t);
        assert.equal(cards.length, 1, `${mode} has exactly one card`);
        assert.equal(cards[0].scene, STAGES[stage]);
        copy(cards[0].title); copy(cards[0].text);
      }
      for (let stage = 1; stage <= 7; stage++) {
        const cards = chapterCards(stage === 7 ? 'finish' : 'handoff', Math.min(stage, 6), {
          fits: 11, best: 97, ms: 123000, flaws: 9, orders: 3, delivered: 101,
        }, t);
        assert.ok(cards.length >= 2 && cards.length <= 4, `chapter ${stage} handoff card count`);
        assert.equal(cards[0].scene, STAGES[stage - 1]);
        assert.equal(cards.at(-1).scene, SCENES[stage + 1]);
        assert.ok(cards.some(card => card.text.includes(t('delegate' + (stage - 1)))), 'the next owner is named');
        for (const card of cards) { copy(card.title); copy(card.text); }
        for (const number of ['11', '97', '2:03', '9']) assert.ok(cards[0].detail?.includes(number), `missing player result ${number}`);
      }
      // Chapter 5 on the trucks has its own arrival and record; its words are complete in every theme.
      for (const [kind, stage] of [['catchup', 4], ['handoff', 4], ['handoff', 5]]) for (const card of chapterCards(kind, stage, kind === 'handoff' ? { delivered: 240 } : undefined, t, language, true)) { copy(card.title); copy(card.text); }
      assert.ok(chapterCards('handoff', 5, { delivered: 240 }, t, language, true).some(card => card.text === t('storyMastery4roads')), 'the trucks record is not told');
      const older = chapterCards('handoff', 3, undefined, t);
      assert.equal(older[0].detail, undefined, 'legacy story invents a result');
    }
    setTheme('lamp'); setLang('en');
  },
  async [STORY_GOALS](ctx) {
    const { storyGoal, STORY_WORDS } = ctx.story ?? await import('./story.js');
    const { setTheme, setLang, t } = await import('./words.js');
    assert.deepEqual(Object.keys(STORY_WORDS.tr).sort(), Object.keys(STORY_WORDS.en).sort(), 'story word tables differ');
    for (const key of Object.keys(STORY_WORDS.en)) assert.deepEqual(holes(STORY_WORDS.en[key]), holes(STORY_WORDS.tr[key]), `story placeholder ${key}`);
    const { sim } = ctx, positions = [sim.create(), ...[1, 2, 3, 4, 5, 6].map(stage => reach(sim, stage))];
    for (const skin of ctx.themes.THEME_IDS) for (const language of LANGS) {
      setTheme(skin); setLang(language);
      for (const state of positions) {
        const v = sim.view(state), goal = storyGoal(state, v, t);
        for (const key of ['now', 'why', 'next']) assert.ok(goal[key]?.trim() && !goal[key].includes('{'), `${skin}/${language} ch${state.stage + 1} ${key}`);
        assert.ok(goal.max > 0 && goal.value >= 0 && goal.value <= goal.max, `${skin}/${language} ch${state.stage + 1} progress`);
        if (v.nw) {
          // Chapter 5 on the trucks counts crates against the network's goal, and a sent truck changes the action.
          assert.ok(goal.value === state.nw.count && goal.max === sim.network.GOAL, 'the trucks goal must count delivered crates');
          const sent = sim.act(sim.act(state, 'road', 0), 'go');
          assert.notEqual(storyGoal(sent, sim.view(sent), t).now, goal.now, 'sending the truck must change the immediate action');
        } else if (state.late) {
          assert.equal(goal.value, state.late.completed[state.stage], 'late progress must use completed orders');
          assert.equal(goal.max, v.late.goal, 'late goal must use the order quota');
          const shipping = sim.act(state, 'a');
          assert.notEqual(storyGoal(shipping, sim.view(shipping), t).now, goal.now, 'running an order must change the immediate action');
        } else if (state.co) assert.equal(goal.value, Math.floor(state.co.count / 1000), 'Company progress counts delivered units');
        else if (state.stage > 0) assert.equal(goal.value, v.done, 'town progress counts finished work');
        else {
          assert.equal(goal.value, 0, 'new run progress starts at zero');
          const opened = sim.act(state, 'open');
          assert.notEqual(storyGoal(opened, sim.view(opened), t).now, goal.now, 'opening a unit must change the immediate action');
        }
      }
    }
    setTheme('lamp'); setLang('en');
  },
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
    for (const k of [...said, 'habit_wary', 'habit_careful', 'habit_confident', 'rushDone', 'coFirst', 'coRead', 'coSet', 'coHelped', 'coHurt', 'coSame', 'coStale', 'coReadOff', 'coReadSign', 'coSignOut', 'coSignRun', 'coBand', 'coNoCheck', 'coMethod']) {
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

  'the sensible player hands over between 50 and 120 s, is never left with nothing to do in the first five minutes, and never waits over 30 s for a decision before minute ten'(ctx) {
    const sim = ctx.sim, rows = [];
    for (const seed of SEEDS) {
      const { marks, decisions, state } = play('sensible', { sim, seed });
      assert.ok(marks[1] >= 50 && marks[1] <= 120, `seed ${seed}: first handoff at ${marks[1]} s`);
      // Nothing to do or decide: Mina's watch (until it can be skipped or she asks) and her solo.
      let since = 0, longest = 0;
      play('sensible', { sim, seed, pace: 0.5, maxSeconds: 300, until: s => {
        const v = sim.view(s);
        const nothing = !v.canSkip && (Boolean(s.solo) || Boolean(s.coach && s.bench.phase !== 'open'));
        if (!nothing) since = s.t; else longest = Math.max(longest, s.t - since);
        return false;
      } });
      assert.ok(longest <= 2000, `seed ${seed}: ${longest / 1000} s with nothing to do or decide in the first five minutes`);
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
      if (chapter === 2) {
        assert.equal(idle.lit, from.lit, 'the town worked before the first assignment');
        // After Jo is earned, crews find work alone. Flagged places still wait for the player.
        const dispatched = play('idle', { sim, from: { ...from, helpers: { ...from.helpers, manualSends: sim.SEND_PRACTICE } }, maxSeconds: HOUR }).state;
        assert.ok(dispatched.lit > from.lit + 100, 'crews stood still after Jo was earned');
        assert.ok(sim.view(dispatched).waiting.includes('pile') && sim.TOWN.some(site => !sim.complete(dispatched, site)), 'the town finished itself');
      }
      if (chapter === 3) {
        assert.ok(idle.co && !idle.late && idle.co.count < line.GOAL && idle.co.sets === 0, 'the line reached its goal with nobody keeping the standard');
        assert.ok(idle.co.count > from.co.count, 'the line stood still when the player looked away');
      }
      for (const tap of Object.keys(TAPS)) {
        const five = play('idle', { sim, from, maxSeconds: 300 }).state;
        const { state } = play('idle', { sim, from, maxSeconds: 300, tap });
        assert.equal(state.stage, chapter, `chapter ${chapter + 1}: ${tap} moved the chapter on`);
        if (['tap-open', 'tap-test', 'tap-next', 'tap-handoff'].includes(tap)) {
          assert.ok(state.lit <= five.lit && state.coins <= five.coins && state.hand.n === from.hand.n,
            `chapter ${chapter + 1}: ${tap} earned something (${state.lit - five.lit} places, ${state.coins - five.coins} coins)`);
        }
        // Flipping a switch back and forth is a trade (places against coins or trust), never more of everything.
        if (chapter === 3) assert.ok(state.co.count <= five.co.count, `chapter 4: ${tap} delivered more than doing nothing (${state.co.count - five.co.count})`);
        if (['tap-method', 'tap-policy'].includes(tap)) {
          assert.ok(!(state.lit > five.lit && state.coins > five.coins && state.trust >= five.trust) && state.hand.n === from.hand.n,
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
          for (const k of ['stage', 'crews', 'fresh', 'gaugeAt']) after[k] = before[k];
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
    // Hold crew setup constant when comparing customer policies. The manual assignments change
    // which district each policy can staff at the start and are exercised separately.
    const staffed = { ...sim, create(seed) {
      const s = sim.create(seed);
      s.helpers.manualSends = sim.SEND_PRACTICE;
      return s;
    } };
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
      assert.ok(run('jig-worn').state.flawed > 1.3 * base.state.flawed, `seed ${seed}: a worn jig sent nothing more back`);
      // Routing: crews route themselves; the one choice left (go or stay after a lesson) is real but small. Neither
      // answer is better by more than 5% of the run.
      const go = run('route-go'), stay = run('route-stay');
      assert.ok(go.inputs.some(i => i.action[0] === 'send') && stay.inputs.some(i => i.action[0] === 'stay'), `seed ${seed}: the routing question was never asked`);
      assert.ok(Math.abs(t3(go) - t3(stay)) <= 0.05 * t3(stay), `seed ${seed}: one routing answer is simply better (${minutes(t3(go))} and ${minutes(t3(stay))} min)`);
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
      const fullLocals = run('policy-locals'), fullLarge = run('policy-large');
      const policy = name => play(name, { sim: staffed, seed });
      const switching = policy('sensible'), locals = policy('policy-locals'), large = policy('policy-large');
      assert.ok(locals.state.trust > 1.5 * large.state.trust, `seed ${seed}: locals did not bring more trust`);
      // (Since 2.3.0 the crews work the last houses of the town together, which took away what large orders alone used to
      // lose at the end: switching is now within 1% of large orders alone, not ahead of them. See NOTES, fix round.)
      assert.ok(t3(switching) <= 1.01 * t3(large) && t3(switching) <= t3(locals), `seed ${seed}: one kind of customer alone is quicker than switching (${minutes(t3(switching))}, ${minutes(t3(locals))}, ${minutes(t3(large))})`);
      assert.ok(t3(large) >= t3(switching) - 6 && t3(locals) >= t3(switching) - 6, `seed ${seed}: one kind of customer alone beats switching by over six seconds`);
      // Coins have a use to the end: nobody leaves the town with a pile.
      for (const rich of [base, fullLarge, run('large-reuse')]) assert.ok(rich.state.coins <= 700, `seed ${seed}: ${rich.state.coins} coins left with nothing to spend them on`);
      // Coaching: trusting her setting is faster, correcting it earns more trust.
      const trusting = run('coach-trust');
      assert.equal(trusting.state.habit, 'confident');
      assert.equal(base.state.habit, 'careful');
      assert.ok(trusting.marks[1] < base.marks[1] && trusting.state.flawed > 1.5 * base.state.flawed && base.state.trust > 1.1 * trusting.state.trust,
        `seed ${seed}: one way of coaching is simply better`);
      // Surplus trust: it keeps lowering what hands and crews cost.
      assert.ok(sim.view(fullLocals.state).discount > sim.view(fullLarge.state).discount, `seed ${seed}: more trust bought nothing`);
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
      const ready = settled(sim, open), done = fit(sim, open), after = done.crews[b.crew];
      assert.equal(after.tol, Math.round((c.tol + 100) / 2), 'an exact hand fix did not bring the crew halfway to it');
      assert.ok(sim.flawRate(done, after).parts[1] < sim.flawRate(at, c).parts[1], 'the crew sends back as many as before');
      assert.deepEqual([done.coins, done.lit, done.sites[b.site].done], [ready.coins, ready.lit + 1, ready.sites[b.site].done + 1], 'a returned unit put right by hand is one more done and pays no coins');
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
    // Truing the jig costs time at the bench: a unit the worn jig sent back, put right by hand, trues it. Nothing is sold.
    worn.back = worn.back.filter(u => u.cause === 2);
    worn.sites = worn.sites.map(site => ({ ...site, flag: [0, 0, 0] }));
    const wv = sim.view(worn);
    assert.ok(wv.wear >= 1 && wv.source?.src === 'back' && wv.source.cause === 2 && wv.source.teach, 'a worn jig brings nothing to the bench');
    assert.equal(wv.price.true, undefined, 'truing is still for sale');
    const trued = fit(sim, sim.act(worn, 'open'));
    assert.deepEqual([trued.worn, sim.view(trued).wear, trued.said.k], [0, 0, 'trued'], 'a worn-jig unit put right by hand did not true the jig');
    assert.ok(trued.t - worn.t >= 2000, 'truing took no time at the bench');
    assert.ok(!trued.back.some(u => u.cause === 2) || !sim.view(trued).source?.teach || sim.view(trued).source.cause !== 2, 'a true jig still calls the player to the bench');
  },

  [ROUTES](ctx) {
    const sim = ctx.sim, base = structuredClone(reach(sim, 2));
    base.helpers.manualSends = sim.SEND_PRACTICE;
    // A town with three crews and three open districts, built by hand so each rule is seen alone.
    const set = (state, site, left, flag = [0, 0, 0]) => { const n = sim.SITES[site].n; state.sites[site] = { ...state.sites[site], next: flag[1] + flag[2] ? n : n - left, done: n - left, flag }; };
    const town = structuredClone(base);
    town.trust = 100000; town.gauge = 0;
    while (town.crews.length < 3) town.crews.push(structuredClone(town.crews[0]));
    town.crews.forEach(c => { c.site = 1; c.to = -1; c.walk = 0; c.learn = [0, 0, 0]; for (const w of c.w) w.task = 0; });
    for (const site of sim.TOWN) assert.ok(sim.isOpen(town, site), 'the fixture has a closed district');
    // 1. A finished district: its crews walk on by themselves, to the nearest district with work, no more than two to one.
    const done = structuredClone(town);
    done.gauge = 2;
    set(done, 1, 3);
    let moved = sim.act(done, 'stay'), walking = null;
    const lines = new Set();
    for (let i = 0; i < 200; i++) {
      moved = sim.advance(moved, 0.5);
      lines.add(moved.said.k);
      if (!walking && moved.crews.some(c => c.to >= 0)) walking = moved;
    }
    assert.ok(walking && sim.complete(walking, 1) && sim.view(walking).crewState.includes('walking'), 'no crew left the finished district by itself');
    assert.ok(lines.has('autoSent'), 'nobody said the crews moved');
    const there = moved, at = there.crews.map(c => (c.to >= 0 ? c.to : c.site)).sort();
    assert.deepEqual(at, [2, 3, 4], `crews in a finished district did not spread over the nearest districts with work (${at})`);
    // With houses left in one district only, every crew goes there, and says so: no crew stands while the last
    // houses of the town are done by two.
    const one = structuredClone(done);
    for (const site of sim.TOWN) if (site > 2) set(one, site, 0);
    let last = sim.act(one, 'stay');
    const told = new Set();
    for (let i = 0; i < 60; i++) { last = sim.advance(last, 0.5); if (last.said.k === 'autoSent') told.add(Math.floor(last.said.a / 100)); }
    assert.deepEqual(last.crews.map(c => (c.to >= 0 ? c.to : c.site)).sort(), [2, 2, 2], 'a crew stood by while houses were left in the town');
    assert.ok(told.size >= 1, 'no crew that moved to the last district said so');
    assert.ok(sim.view(last).idleCrews.length === 0 && !sim.view(last).crewState.includes('done'), 'a crew at the last district stands idle');
    // Only units for the bench left there: a third crew has nothing to go for, and is shown as finished.
    const flagged = structuredClone(done);
    for (const site of sim.TOWN) if (site > 2) set(flagged, site, 0);
    set(flagged, 1, 0);
    set(flagged, 2, 4, [0, 2, 2]);
    flagged.gauge = 0;
    let rest = sim.act(flagged, 'stay');
    for (let i = 0; i < 60; i++) rest = sim.advance(rest, 0.5);
    assert.deepEqual(rest.crews.map(c => (c.to >= 0 ? c.to : c.site)).sort(), [1, 2, 2], 'a third crew walked to a district with only flagged units left');
    assert.ok(sim.view(rest).crewState.includes('done'), 'the crew with nowhere to go is not shown as finished');
    assert.ok(sim.view(there).idleCrews.length === 0, 'a crew that arrived stands idle');
    assert.ok(walking.crews.find(c => c.to >= 0).walk - walking.t > sim.WALK - 600, 'the walk took no time');
    // The player can still redirect a crew.
    assert.equal(sim.act(there, 'send', 0, 4).crews[0].to, 4, 'the player cannot redirect a crew');
    // 2. A crew stopped by units only the bench can do stays: those wait for the player.
    const stuck = structuredClone(town);
    set(stuck, 1, 3, [0, 0, 3]);
    const held = sim.advance(stuck, 30);
    assert.deepEqual(held.crews.map(c => [c.site, c.to]), [[1, -1], [1, -1], [1, -1]], 'a crew left the flagged units behind');
    assert.ok(sim.view(held).crewState.every(k => k === 'stuck') && sim.view(held).waiting.includes('pile'));
    // 3. A lesson at the bench is watched by every crew in that district, and the line names them.
    let lesson = sim.act(held, 'open');
    assert.equal(lesson.bench.src, 'pile');
    lesson = fit(sim, lesson);
    assert.deepEqual(lesson.crews.map(c => c.learn[2]), [2, 2, 2], 'a lesson beside other crews did not teach them all');
    assert.equal(Math.floor(lesson.said.a / 10), 0b111, 'the line does not name the crews that watched');
    assert.equal(lesson.sites[1].hand, held.sites[1].hand + 1, 'the district does not carry the lesson');
    // 4. The crew just taught is the one routing question: asked only when that wrinkle waits somewhere else with room.
    const asked = play('sensible', { sim, until: s => s.stage === 2 && sim.view(s).route !== null }).state, r = sim.view(asked).route;
    assert.ok(r && asked.fresh.crew === r.crew && sim.view(asked).waiting.includes('route'), 'a crew that learned a wrinkle raised no question');
    assert.ok(r.sites.every(site => site !== r.here && asked.sites[site].flag[r.tr] > 0) && r.waiting[0] === Math.max(...r.waiting), 'the question offers a district where that wrinkle does not wait');
    const stays = sim.act(asked, 'stay'), goes = sim.act(asked, 'send', r.crew, r.sites[0]);
    assert.ok(sim.view(stays).route === null && stays.crews[r.crew].to === asked.crews[r.crew].to, 'staying did not answer the question');
    assert.ok(sim.view(goes).route === null && goes.crews[r.crew].to === r.sites[0], 'going did not answer the question');
    assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(asked))), asked, 'a run with the question open does not load');
    // 5. A returned unit put right records what changed for that crew, in comebacks in a hundred.
    const back = play('manager-no-bench', { sim, until: s => s.stage === 2 && s.bench.phase === 'closed' && sim.view(s).source?.src === 'back' && sim.view(s).source.cause === 1 }).state;
    const fixed = fit(sim, sim.act(back, 'open'));
    assert.ok(fixed.lesson.crew >= 0 && fixed.lesson.was > fixed.lesson.now && fixed.sites[fixed.lesson.site].hand === back.sites[fixed.lesson.site].hand + 1,
      `the lesson was not recorded (${JSON.stringify(fixed.lesson)})`);
    assert.equal(fixed.lesson.now, sim.flawRate(fixed, fixed.crews[fixed.lesson.crew]).total);
  },

  [OFFERS](ctx) {
    const sim = ctx.sim;
    // Skipping: Mina's first watch, her second, and her solo.
    const first = play('sensible', { sim, until: s => Boolean(s.coach) && s.coach.unit === 0 && s.coach.step < 2 && s.bench.phase !== 'open' }).state;
    assert.ok(sim.view(first).canSkip, 'the first watch cannot be skipped');
    const asked = sim.advance(sim.act(first, 'skip'), 1);
    assert.ok(asked.coach.step === 3 && asked.t - first.t <= 1000, 'skipping the first watch did not bring her question');
    const solo = play('sensible', { sim, until: s => Boolean(s.solo) }).state;
    assert.ok(sim.view(solo).canSkip && solo.stage === 0);
    const over = sim.advance(sim.act(solo, 'skip'), 1);
    assert.ok(over.stage === 1 && !over.solo && over.t >= solo.t, 'skipping the solo did not hand the bench over');
    const whole = sim.advance(solo, 60);
    assert.deepEqual([over.lit, over.coins, over.trust], [whole.lit, whole.coins, whole.trust].map((n, i) => Math.min(n, [over.lit, over.coins, over.trust][i])), 'skipping the solo earned more than watching it');
    for (const seed of [1, 2, 3]) {
      const quick = play('skips-all', { sim, seed, until: s => s.stage === 1 }).marks[1], usual = play('sensible', { sim, seed, until: s => s.stage === 1 }).marks[1];
      assert.ok(quick < usual && quick >= 30, `seed ${seed}: skipping everything handed over at ${quick} s (${usual} s without)`);
    }
    // Offers: each says the pace and the comebacks before and after, in the player's units; the suggestion can be paid for when anything can.
    let seen = 0, suggested = 0;
    play('sensible', { sim, until: s => {
      if (s.stage < 1 || s.late || s.co) return s.stage > 2;
      const v = sim.view(s);
      for (const o of v.offers) {
        seen++;
        assert.ok(o.cost > 0 && o.rate[1] >= o.rate[0] && o.rate.concat(o.back).every(Number.isFinite), `an offer does not say what it changes (${JSON.stringify(o)})`);
        if (o.what === 'hands' || o.what === 'crew') assert.ok(o.rate[1] > o.rate[0], `more hands promise no more pace (${JSON.stringify(o)})`);
        const bought = sim.act({ ...s, coins: 1e6, salvage: 1e6 }, 'buy', o.what, o.index);
        if (o.what === 'gauge') assert.ok(bought.gauge > s.gauge);
      }
      if (v.suggest) {
        suggested++;
        if (v.offers.some(o => o.have >= o.cost && o.rate[1] > o.rate[0])) assert.ok(v.suggest.have >= v.suggest.cost, 'the suggestion cannot be paid for while another offer can');
      }
      if (v.unlock.district) assert.ok(v.unlock.district.have < v.unlock.district.need && !sim.isOpen(s, v.unlock.district.site), 'the next district shown is already open');
      return false;
    } });
    assert.ok(seen > 500 && suggested > 100, `offers were hardly seen (${seen}, ${suggested})`);
    // What an offer promises is what buying it does: the jig's pace, one more pair of hands.
    const street = play('sensible', { sim, until: s => s.stage === 1 && sim.view(s).offers.some(o => o.what === 'hands') }).state;
    const o = sim.view(street).offers.find(x => x.what === 'hands');
    assert.equal(sim.view(sim.act({ ...street, coins: 1e6 }, 'buy', 'hands', o.index)).crewRate[o.index], o.rate[1], 'buying hands did not give the pace the offer showed');
    // Pin undiscounted prices independently: with manual dispatch, the cold-player coin peak alone no longer catches an inflated price.
    let crewShop = { ...reach(sim, 2), coins: 1000, trust: 0 };
    for (const price of [40, 85, 160]) {
      assert.equal(sim.view(crewShop).offers.find(offer => offer.what === 'crew')?.cost, price, 'the base crew price changed');
      const bought = sim.act(crewShop, 'buy', 'crew');
      assert.equal(crewShop.coins - bought.coins, price, 'a crew cost a different amount than the offer');
      crewShop = bought;
    }
    // The first-time player (one input every five seconds, cheapest thing, bench when its badge shows): never quiet
    // over 20 s in the town, coins never pile, and the town ends. Buying new stock from the first day also ends.
    const rows = [];
    for (const seed of [1, 2, 3]) {
      const cold = townRun('cold', { sim, seed }), stock = townRun('new-stock', { sim, seed });
      assert.ok(cold.state.done && cold.quiet <= 20, `seed ${seed}: the first-time player sat ${cold.quiet} s with nothing to do in the town`);
      assert.ok(cold.peak <= 500 && cold.spare <= 300, `seed ${seed}: ${cold.peak} coins piled (${cold.spare} with nothing to buy)`);
      assert.ok(cold.idle <= 150, `seed ${seed}: crews stood ${cold.idle} crew-seconds with no work`);
      assert.ok(stock.state.done && stock.marks[3] <= 1500, `seed ${seed}: a player who buys new stock from the start was stranded (handoff 3 at ${stock.marks[3]} s)`);
      rows.push(`${cold.quiet}/${Math.round(cold.idle)}/${cold.peak}`);
    }
    console.log(`     first-time player, quiet s / idle crew-s / coin peak by seed: ${rows.join(', ')}`);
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
    // Saves written by builds 2.0.0, 2.1.1 and 2.3.0 (captured from those builds, never regenerated) still load and
    // still finish. A 2.x save inside old chapter 4 carries the frozen rules and finishes on them; the 2.3.0 saves are
    // points along the Company.
    for (const [build, least] of [['2.0.0', 9], ['2.1.1', 14], ['2.3.0', 9]]) {
      const kept = JSON.parse(readFileSync(new URL(`./saves-${build}.json`, import.meta.url), 'utf8')).saves;
      assert.ok(Object.keys(kept).length >= least);
      for (const [name, save] of Object.entries(kept)) {
        const s = sim.restore(save.state);
        assert.ok(s, `the ${build} save "${name}" no longer loads`);
        if (build !== '2.3.0' && save.state.stage >= 3) assert.ok(s.late && !s.co, `${build} save "${name}": an old chapter 4 was moved onto the Company`);
        if (build === '2.3.0') assert.deepEqual(s.co, save.state.co, `2.3.0 save "${name}": the line changed on load`);
        for (const key of ['lit', 'coins', 'salvage', 'trust', 'stage']) assert.equal(s[key], save.state[key], `${build} save "${name}": ${key} changed on load`);
        assert.ok(s.hand.n === save.state.hand.n && s.crews.length === save.state.crews.length, `${build} save "${name}": people or hand repairs changed`);
        assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(s))), s, `${build} save "${name}" cannot be saved again`);
        const { state } = play('sensible', { sim, from: s, maxSeconds: 2 * HOUR });
        assert.ok(state.done, `${build} save "${name}" does not reach the ending (stopped in chapter ${state.stage + 1})`);
      }
    }
    // 2.1.1 town saves with nothing in flight (a crew never sent; every crew idle on a finished district). That build
    // waited for the player there. Time alone must now set the crews to work, in one long step as in many short ones,
    // and no crew that has somewhere to go may read as finished.
    const still = JSON.parse(readFileSync(new URL('./saves-2.1.1-idle.json', import.meta.url), 'utf8')).saves;
    assert.ok(Object.keys(still).length >= 2);
    for (const [name, save] of Object.entries(still)) {
      const s = sim.restore(save.state);
      assert.ok(s && s.stage === 2 && s.crews.every(c => c.to < 0 && c.w.every(w => w.task === 0)), `"${name}" is not a town save with nothing in flight`);
      assert.ok(!sim.view(s).crewState.includes('done'), `"${name}": a crew with somewhere to go reads as finished`);
      const later = sim.advance(s, 2 * HOUR);
      assert.ok(later.lit >= s.lit + 200, `"${name}": two hours after loading lit ${later.lit - s.lit} more places with no press`);
      let stepped = s;
      for (let i = 0; i < 720; i++) stepped = sim.advance(stepped, 10);
      assert.deepEqual(stepped, later, `"${name}": one long step and many short ones differ`);
      assert.ok(play('sensible', { sim, from: s, maxSeconds: 2 * HOUR }).state.done, `"${name}" does not reach the ending`);
    }
  },

  'which save a tab plays: v3, else v2, else round 1; an unreadable save is kept and never replaced, and a tab on an earlier build cannot roll a played run back'(ctx) {
    const sim = ctx.sim, { load, latest, envelope, SAVE, V2, OLD, KEPT } = ctx.save;
    const disk = init => { const m = new Map(Object.entries(init)); return { raw: key => m.get(key) ?? null, put: (key, text) => { m.set(key, text); return true; }, m }; };
    const town = reach(sim, 2), v1 = JSON.stringify({ state: oldRun(s => s.stage === 1), at: 200, revision: 3, theme: 'lamp' });
    const v2 = envelope({ state: town, at: 5000, revision: 12, theme: 'kitchen' });
    // Readable v3 beside a round 1 save: v3 is played.
    let got = load(disk({ [SAVE]: v2, [OLD]: v1 }), sim);
    assert.ok(got.kind === 'run' && !got.migrated && got.revision === 12 && got.at === 5000, 'a readable v2 save was not played');
    assert.deepEqual(got.state, town);
    // No v2: the round 1 save continues.
    got = load(disk({ [OLD]: v1 }), sim);
    assert.ok(got.kind === 'run' && got.migrated && got.state.stage === 1 && got.old === 200, 'a round 1 save was not continued');
    assert.equal(load(disk({}), sim).kind, 'new');
    // A save from builds 2.0 to 2.2 (the v2 key): continued when there is no v3 save, ahead of a round 1 save, and
    // never written. Its chapter and everything in it come across; an old chapter 4 stays on the frozen rules.
    const asV2 = state => { const c = structuredClone(state); c.v = 2; delete c.co; delete c.coT; return c; };
    const v2Text = JSON.stringify({ state: asV2(town), at: 700, revision: 9, theme: 'garden', owed: 40 });
    let d2 = disk({ [V2]: v2Text, [OLD]: v1 });
    got = load(d2, sim);
    assert.ok(got.kind === 'run' && got.migrated && got.old === 700 && got.theme === 'garden' && got.owed === 40, 'a v2 save was not continued ahead of the round 1 save');
    assert.deepEqual(got.state, town, 'the v2 run changed on the way to v3');
    assert.ok(d2.m.get(V2) === v2Text && !d2.m.has(SAVE), 'loading wrote something');
    const kept = JSON.parse(readFileSync(new URL('./saves-2.1.1.json', import.meta.url), 'utf8')).saves['company order running'];
    got = load(disk({ [V2]: JSON.stringify(kept) }), sim);
    assert.ok(got.kind === 'run' && got.state.stage === 3 && got.state.late && !got.state.co, 'a 2.1.1 save inside old chapter 4 left the frozen rules');
    // An unreadable v2 with no v3: kept aside, nothing played, and the older round 1 save is not played in its place.
    d2 = disk({ [V2]: '{broken', [OLD]: v1 });
    assert.equal(load(d2, sim).kind, 'blocked', 'an unreadable v2 save was skipped for the round 1 save');
    assert.ok(d2.m.get(V2) === '{broken' && d2.m.get(KEPT) === '{broken' && !d2.m.has(SAVE));
    // A tab still on build 2.2 keeps writing v2. While v3 is exactly as migration left it, a newer v2 is migrated
    // again; once the player has put one input into v3, v3 wins.
    const from2 = load(disk({ [V2]: v2Text }), sim), untouched3 = envelope({ ...from2, revision: 0, pristine: true });
    const v2Later = JSON.stringify({ state: asV2(sim.advance(town, 30)), at: 5000, revision: 14, theme: 'garden' });
    got = load(disk({ [SAVE]: untouched3, [V2]: v2Later }), sim);
    assert.ok(got.migrated && got.old === 5000 && got.state.t === town.t + 30000, 'newer play on build 2.2 was lost behind an untouched migration');
    const played3 = envelope({ ...from2, state: sim.advance(town, 5), revision: 1, pristine: false });
    got = load(disk({ [SAVE]: played3, [V2]: v2Later }), sim);
    assert.ok(!got.migrated && got.revision === 1 && got.state.t === town.t + 5000, 'a tab on build 2.2 rolled a played v3 run back');
    // A running tab never looks at the v2 key again.
    assert.equal(latest(disk({ [V2]: v2Later }), sim, 4).kind, 'keep');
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
    assert.deepEqual(c, { at: 40_000, owed: 60_000, credit: 0, away: false }, 'the save did not follow the clock back');
    c = clock(c, 40_250);
    assert.deepEqual(c, { at: 40_250, owed: 60_000, credit: 250, away: false }, 'the open page did not run on after the clock moved back');
    c = clock(c, 40_250 + LIVE);
    assert.equal(c.credit, LIVE, 'live play was not credited');
    c = clock(c, c.at + 100_000);
    assert.deepEqual({ owed: c.owed, credit: c.credit }, { owed: 0, credit: 40_000 }, 'the next away gap was not shortened by the rewound time');
    c = clock(c, c.at + 100_000);
    assert.equal(c.credit, 100_000, 'the rewound time was charged twice');
    assert.equal(clock({ at: 50, owed: 90_000 }, 30_050).credit, 0, 'a gap shorter than the rewind was credited');
    assert.deepEqual(clock({ at: 0, owed: 3_600_000 }, 6000), { at: 6000, owed: 3_594_000, credit: 0, away: true }, 'a six second wait cleared an hour of rewound time');
    assert.deepEqual(clock({ at: 7, owed: 0 }, 7 + 86_400_000), { at: 7 + 86_400_000, owed: 0, credit: 86_400_000, away: true }, 'an ordinary absence was shortened');
    // The Company's line reads `away`: a gap longer than a ticking page leaves is time the player was not there.
    assert.deepEqual([clock({ at: 0, owed: 0 }, LIVE).away, clock({ at: 0, owed: 0 }, LIVE + 1).away], [false, true], 'a ticking page reads as away, or a closed one as present');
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
    assert.ok(v.crewState[0] === 'stuck' && v.waiting.includes('pile'), 'the stuck crew is not shown as waiting on the bench');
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
    const hud = round5Page(ctx, 'en');
    hud.scope.benchWaits = v => v.piled;
    hud.scope.state = alone;
    hud.draw('hud', va);
    assert.equal(hud.$('workBadge').hidden, true, 'the Work badge counts a crew with nowhere else to go');
    hud.scope.state = stuck;
    hud.draw('hud', v);
    assert.equal(hud.$('workBadge').text, '1', 'the Work badge does not count a sendable crew');
    hud.draw('hud', { ...v, route: { crew: 0 }, sendable: [0, 1] });
    assert.equal(hud.$('workBadge').text, '1', 'the Work badge does not prioritize the one routing decision');
    assert.ok(ctx.page.includes("action('routeGo', t('routeGo', { crew: v.route.crew + 1,"), 'the routing question does not read the same view');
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
    // A solo skipped in the first ten seconds of a run's clock (a continued round 1 run can be there) is dated back
    // to before the clock began; that state must load too.
    const soloAt = play('sensible', { sim, until: s => Boolean(s.solo) }).state;
    const early = { ...structuredClone(soloAt), t: 2000 };
    early.solo = { ...early.solo, start: 2000, end: 2000 + 3 * early.solo.step };
    early.bench.until = Math.min(early.bench.until, 2000);
    assert.ok(sim.restore(JSON.parse(JSON.stringify(early))), 'the early solo fixture is not a state');
    const skipped = sim.act(early, 'skip');
    assert.ok(skipped.solo.start < 0, 'the fixture did not date the solo back before the clock began');
    loads(skipped, 'a solo skipped in the first ten seconds');
    assert.equal(sim.advance(skipped, 1).stage, 1, 'the early skipped solo did not hand the bench over');
    // 200 runs of 40 steps from positions in every chapter: the scripted move or a random press, after random waits.
    let a = 7; const rnd = n => { a = (a * 1664525 + 1013904223) >>> 0; return a % n; };
    const stages = new Set();
    let coPresses = 0;
    for (let run = 0; run < 200; run++) {
      let s = all[Math.floor(run * all.length / 200)];
      stages.add(s.stage);
      for (let step = 0; step < 40 && !s.done; step++) {
        s = sim.advance(s, (1 + rnd(30)) / 10);
        const press = [null, ['test'], ['open'], ['next'], ['adjust', rnd(101)], ['adjust', 0], ['skip'], ['send', rnd(4), 1 + rnd(8)],
          ['pull', rnd(3)], ['take', rnd(4) === 3 ? undefined : rnd(3)], ['back', rnd(4) - 1], ['read'], ['set', rnd(3)], ['band', rnd(3), [0, 4, 8, 12, 16][rnd(5)]], ['pull', rnd(3)]][rnd(s.co && !s.late ? 15 : 8)];
        const action = press ?? ctx.choose('sensible', s, sim.view(s));
        if (action && s.co && !s.late) coPresses++;
        if (action) s = sim.act(s, ...action);
        loads(s, `run ${run} step ${step} after ${JSON.stringify(action)}`);
      }
    }
    assert.equal(stages.size, 7, `the fuzz started in ${stages.size} of the 7 chapters`);
    assert.ok(coPresses > 300, `the fuzz pressed the Company's controls only ${coPresses} times`);
  },

  'the small-games card reads the newest save there is: v3, else v2, else round 1'(ctx) {
    const store = new Map(), had = globalThis.localStorage;
    globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => { store.set(key, String(value)); } };
    try {
      const v1 = JSON.stringify({ state: { stage: 3, done: false } }), score = () => ctx.marks.progress('intern').score;
      store.set('intern:run:v1', v1);
      assert.equal(score(), 3, 'a round 1 save alone is not read');
      store.set('intern:run:v2', JSON.stringify({ state: { stage: 5, done: false } }));
      assert.equal(score(), 5, 'the v2 save is not read ahead of the round 1 save');
      store.set('intern:run:v3', JSON.stringify({ state: { stage: 4, done: false } }));
      assert.equal(score(), 4, 'the v3 save is not read first');
      store.set('intern:run:v3', '{broken');
      assert.equal(score(), 0, 'an unreadable v3 save fell back to an older save');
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

  // The Company's bands: NOTES.md, "Build 2.3.0, second fix round", written before the check was run. Each is
  // measured twice: with the reset's stop taken out (so no band rests on it) and as built.
  [CO_PACE](ctx) {
    const said = [];
    for (const [label, sim] of [['stop 0', ctx.sim0], ['as built', ctx.sim]]) {
      const co = companyRuns(sim), sensible = co.stats('sensible'), GOAL = sim.company.GOAL;
      const mins = sensible.map(r => r.min);
      assert.ok(Math.min(...mins) >= 6 && Math.max(...mins) <= 11 && mean(mins) >= 7 && mean(mins) <= 9, `${label}: the sensible player took ${Math.min(...mins)} to ${Math.max(...mins)} minutes, ${mean(mins).toFixed(2)} on the mean`);
      const stalled = {};
      for (const name of ['all-tight', 'all-loose', 'never-sample', 'never-reset', 'line-idle']) {
        const got = co.stats(name, 2, 3);
        assert.ok(got.every(r => r.min === Infinity && r.count < GOAL), `${label}: ${name} delivered the goal inside an hour`);
        stalled[name] = Math.round(Math.max(...got.map(r => r.count)) / 1000);
      }
      for (const tap of ['tap-pull', 'tap-band']) {
        co.runs.slice(0, 3).forEach((from, i) => {
          const idle = play('line-idle', { sim, from, maxSeconds: 1200, until: s => s.stage > 3 }).state, tapped = play(null, { sim, from, tap, maxSeconds: 1200, until: s => s.stage > 3 }).state;
          assert.ok(tapped.stage === 3 && tapped.co.count <= idle.co.count, `${label}, run ${i + 1}: ${tap} delivered ${tapped.co.count - idle.co.count} more than doing nothing`);
        });
      }
      // Doing nothing, and one tap repeated, for 8 hours and for 100: below the goal, and by 8 hours no workshop
      // ships a good unit, so no later hour can differ. Along the way no centre ever steps nearer the mark.
      const far = [];
      co.runs.slice(0, 3).forEach((from, i) => {
        let s = from, reach = s.co.shops.map(shop => Math.abs(shop.centre));
        for (let k = 0; k < 8 * 60; k++) {
          s = sim.advance(s, 60);
          s.co.shops.forEach((shop, j) => { assert.ok(Math.abs(shop.centre) >= reach[j], `${label}: a neglected centre stepped nearer the mark (workshop ${j + 1}, ${reach[j]} to ${shop.centre})`); reach[j] = Math.abs(shop.centre); });
        }
        const at100 = sim.advance(s, 92 * HOUR);
        assert.ok(s.stage === 3 && s.co.count < GOAL && at100.stage === 3 && at100.co.count < GOAL, `${label}, run ${i + 1}: doing nothing delivered the goal (${s.co.count} at 8 h, ${at100.co.count} at 100 h)`);
        assert.ok(sim.view(s).co.rate === 0 && at100.co.count === s.co.count, `${label}, run ${i + 1}: a line nobody keeps still ships good units after 8 hours`);
        let t = play(null, { sim, from, tap: 'tap-pull', maxSeconds: 8 * HOUR, until: st => st.stage > 3 }).state;
        const at8 = t.co.count;
        for (let k = 0; k < 92; k++) t = sim.act(sim.advance(t, HOUR), 'pull', 0);
        assert.ok(t.stage === 3 && at8 < GOAL && t.co.count < GOAL, `${label}, run ${i + 1}: pulling samples and reading none delivered the goal (${at8} at 8 h, ${t.co.count} at 100 h)`);
        far.push(`${Math.round(s.co.count / 1000)}/${Math.round(at100.co.count / 1000)} and ${Math.round(at8 / 1000)}/${Math.round(t.co.count / 1000)}`);
      });
      // The handoff needs the count AND a steady line. Twenty positions late in a sensible Company; in each, one
      // workshop is knocked off its mark and the count is put a few seconds short of the goal.
      let named = 0; const after = [];
      co.runs.forEach((from, i) => {
        let at = play('sensible', { sim, from, pace: 2, maxSeconds: HOUR, until: s => s.stage > 3 || s.co.count >= 0.8 * GOAL }).state;
        assert.equal(at.stage, 3, `${label}, run ${i + 1}: handed over before four fifths of the count`);
        const k = i % at.co.shops.length;
        at = structuredClone(at);
        Object.assign(at.co.shops[k], { centre: i % 2 ? 16000 : -16000, worn: 0 });
        at.co.tray = []; at.co.at = null;
        const pinned = at.co.count;
        for (let n = 0; n < 400 && !sim.company.need(at.co.shops[k]); n++) { at = structuredClone(sim.advance(at, 1)); at.co.count = pinned; }
        assert.ok(sim.company.need(at.co.shops[k]), `${label}, run ${i + 1}: a workshop 16 off its mark was never flagged`);
        at = structuredClone(at); at.co.count = Math.max(at.co.count, GOAL - 20_000);
        // Nobody at the line: the count is met, Jo names the workshop that keeps Ravi waiting, and no hour opens the handoff.
        let s = at;
        for (let n = 0; n < 120 && s.co.count < GOAL; n++) s = sim.advance(s, 1);
        assert.equal(s.co.count, GOAL, `${label}, run ${i + 1}: the count was not met`);
        const v = sim.view(s).co;
        assert.ok(s.said.k === 'coCount' && v.need >= 0 && Math.floor(s.said.a / 1000) - 1 === v.need && v.shops[v.need].need, `${label}, run ${i + 1}: with the count met and a workshop failing Jo said ${s.said.k} ${s.said.a}`);
        named++;
        assert.ok(v.done && !v.steady && !v.canHandoff && !sim.canHandoff(s) && sim.act(s, 'handoff').stage === 3, `${label}, run ${i + 1}: the handoff opened on the count alone`);
        if (i < 4) {
          let idle = s;
          for (let n = 0; n < 8 * 60; n++) { idle = sim.advance(idle, 60); assert.ok(!sim.canHandoff(idle), `${label}, run ${i + 1}: the handoff opened with nobody at the line`); }
          idle = sim.advance(idle, 92 * HOUR);
          assert.ok(!sim.canHandoff(idle) && idle.stage === 3, `${label}, run ${i + 1}: the handoff opened after 100 hours with nobody at the line`);
        }
        // The sensible player sets it right and hands over.
        const mended = play('sensible', { sim, from: s, pace: 2, maxSeconds: HOUR, until: st => st.stage > 3 }).state;
        assert.ok(mended.stage > 3, `${label}, run ${i + 1}: from the count met and one workshop failing the sensible player never handed over`);
        after.push((mended.marks[4] - s.t) / 1000);
        // Every door checked to 4 once the count is met: nothing comes back and almost nothing ships. Not steady.
        if (i < 6) {
          let tight = structuredClone(at);
          Object.assign(tight.co.shops[k], { centre: 0 });
          tight.co.shops.forEach((_, j) => { tight = sim.act(tight, 'band', j, 4) ; });
          for (let n = 0; n < 60; n++) { tight = sim.advance(tight, 60); assert.ok(!sim.canHandoff(tight), `${label}, run ${i + 1}: a line with every door at 4 was called steady`); }
        }
      });
      said.push(`     ${label}: sensible ${mean(mins).toFixed(2)} min (${Math.min(...mins)} to ${Math.max(...mins)}); after an hour of ${GOAL / 1000}: ${Object.entries(stalled).map(([name, n]) => `${name} ${n}`).join(', ')}; nothing and the pull tap at 8 h/100 h: ${far.join('; ')}`);
      said.push(`     ${label}: count met with one workshop failing: Jo named it ${named}/20, no handoff with nobody there (8 h, 100 h), sensible handed over 20/20 after ${Math.round(mean(after))} s on the mean (longest ${Math.round(Math.max(...after))} s); every door at 4 never steady`);
    }
    // At the end of its travel a workshop ships nothing good, whatever its spread or door check: a stall is for good.
    for (const spread of [4500, 5000, 5500, 6000]) for (const eye of [1500, 2000, 2500]) for (const band of line.BANDS) assert.equal(line.shares(line.CAP, spread, eye, band)[0], 0, `a workshop at the end of its travel ships good units (spread ${spread}, band ${band})`);
    said.forEach(text => console.log(text));
  },

  [CO_SIGNS](ctx) {
    const said = [];
    for (const [label, sim] of [['stop 0', ctx.sim0], ['as built', ctx.sim]]) {
      const co = companyRuns(sim), of = name => co.stats(name), m = name => mean(of(name).map(r => r.min)), back = name => mean(of(name).map(r => r.back));
      const S = m('sensible'), over = name => of(name).filter(r => r.min > 1.15 * S).length;
      // Resetting on every reading, against resetting only on a sign: counted on runs, not on the mean.
      assert.ok(over('tamper') >= 16 && back('tamper') > back('sensible'), `${label}: resetting on every reading was over 1.15 times the sensible mean on ${over('tamper')} of 20 runs, with ${back('tamper').toFixed(1)} in 100 back against ${back('sensible').toFixed(1)}`);
      assert.ok(over('tamper-12') >= 16, `${label}: resetting on every reading behind a door check to 12 was over 1.15 times on ${over('tamper-12')} of 20 runs`);
      // A sign against a timer (every third reading, sign or not) and against never.
      assert.ok(m('timer-three') > 1.15 * S && m('never-reset') === Infinity, `${label}: reset on a timer took ${m('timer-three').toFixed(2)} min, never ${m('never-reset')}, on a sign ${S.toFixed(2)}`);
      assert.ok(m('reads-off-6') >= 1.2 * S, `${label}: readings off by 6 took ${m('reads-off-6').toFixed(2)} min against ${S.toFixed(2)}`);
      const fin = n => (Number.isFinite(n) ? n.toFixed(2) : 'never steady inside an hour');
      said.push(`     ${label}, mean minutes (in 100 back): on a sign ${S.toFixed(2)} (${back('sensible').toFixed(1)}); every reading ${fin(m('tamper'))} (${back('tamper').toFixed(1)}), ${over('tamper')}/20 runs over 1.15x; every reading behind a check to 12 ${fin(m('tamper-12'))}, ${over('tamper-12')}/20; timer of three ${m('timer-three').toFixed(2)} (${back('timer-three').toFixed(1)}), ${(m('timer-three') / S).toFixed(2)}x, ${over('timer-three')}/20; first dot of a sign ${m('sign-one').toFixed(2)}; four dots ${m('sign-four').toFixed(2)}; never: no count; off by 6 ${m('reads-off-6').toFixed(2)}, ${(m('reads-off-6') / S).toFixed(2)}x`);
    }
    // The scatter itself: a workshop standing exactly on its mark, reset from its first n true readings, 300 times.
    // How far from the mark the reset leaves it.
    const sim = ctx.sim, from = companyRuns(sim).runs[0];
    const off = [1, 3].map(n => from.co.shops.map((_, i) => {
      let s = structuredClone(from), sum = 0;
      for (let k = 0; k < 300; k++) {
        s.co.shops[i].centre = 0; s.co.shops[i].stop = 0; s.co.shops[i].fresh = 0; s.co.shops[i].judge = null;
        for (let r = 0; r < n; r++) { s = sim.act(s, 'pull', i); s = sim.act(s, 'take', i); s = sim.act(s, 'adjust', line.MARK + s.co.at.off); s = sim.act(s, 'read'); }
        s = sim.act(s, 'set', i);
        sum += Math.abs(s.co.shops[i].centre);
        s = structuredClone(s);
      }
      return Math.round(sum / 300 / 100) / 10;
    }));
    assert.ok(off[0].every((one, i) => one >= 3 && one >= 1.5 * off[1][i]), `a workshop on its mark, reset from one reading, ends ${off[0].join(', ')} from the mark; from three, ${off[1].join(', ')}`);
    // A reset is judged by the next 40 the workshop makes: how many went out good, against how many did before.
    // "Helped" is said only when those 40 are steady; a workshop still failing is told so, better or not.
    let over = 0, byOne = 0;
    const judged = (centre, reading) => {
      let s = structuredClone(from);
      s.co.changes = line.METHODS.length; s.co.told = true;
      Object.assign(s.co.shops[0], { centre, reads: [reading], fresh: 1, held: true, worn: 0, every: 10_000_000,
        proved: false, bm: 0, bg: 0, bb: 0, bs: 0 });
      const [pace] = sim.company.second(s.co.shops[0]);
      s = sim.advance(s, Math.ceil(line.BATCH / pace));
      const priorGood = sim.view(s).co.shops[0].good;
      s = sim.act(s, 'set', 0);
      assert.equal(s.said.k, 'coSet');
      assert.equal(s.said.a % 1000 - 500, -reading, 'Jo named a reset other than the one made');
      const before = s.co.shops[0].made;
      for (let n = 0; n < 400 && s.said.k === 'coSet'; n++) s = sim.advance(s, 1);
      const now = Math.floor(s.said.a / 100) % 100, was = s.said.a % 100, shop = sim.view(s).co.shops[0], raw = s.co.shops[0];
      // The prior batch matches its row. The next batch can run up to a second past 40 and is reported per 40 made.
      assert.equal(was, Math.min(40, priorGood), 'the verdict did not report the completed batch before the reset');
      const batch = raw.made - before - raw.bm;
      assert.ok(batch >= 40_000 && batch < 46_000, `the batch after a reset made ${batch / 1000}`);
      if (batch > 41_000) over++;
      assert.ok(Math.floor(s.said.a / 10000) === 1 && now === Math.round(40 * raw.lg / batch) && now <= 40, `the verdict counted ${now} good of the next 40; the batch made ${batch / 1000} and ${raw.lg / 1000} went out good`);
      if (s.said.k === 'coHelped') assert.ok(shop.steady && now >= was + 2, `"the reset helped" was said of a workshop with ${shop.batch[1]} of 40 back, or of ${now} good after ${was}`);
      if (now === was + 1) byOne++;
      return s.said.k;
    };
    const verdicts = [judged(15000, 18), judged(0, 12), judged(0, 1), judged(30000, 12)];
    assert.deepEqual(verdicts, ['coHelped', 'coHurt', 'coSame', 'coShort'], `a reset was not judged by its next 40 (${verdicts.join(', ')})`);
    // One more good in 40 is no real change: small resets of a nearly centred workshop are judged until one lands there.
    for (const centre of [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000]) for (const reading of [1, 2, 3]) if (!byOne) judged(centre, reading);
    assert.ok(byOne >= 1, 'no reset here was followed by exactly one more good in 40: the "by 2" rule is not tested');
    assert.ok(over >= 1, 'no verdict here came from a batch that ran past 41: the scale of the verdict is not tested');
    console.log(`     a workshop on its mark, reset: from one reading it ends ${off[0].join(', ')} from the mark (by workshop); from three, ${off[1].join(', ')}`);
    said.forEach(text => console.log(text));
  },

  [CO_FIRST](ctx) {
    const said = [];
    for (const [label, sim] of [['stop 0', ctx.sim0], ['as built', ctx.sim]]) {
      const co = companyRuns(sim), quiets = [], S = mean(co.stats('sensible').map(r => r.min)), took = [], idles = [0];
      co.runs.forEach((from, i) => {
        if (i < 3) {
          // A player who left at the handoff hears Jo in the first second back, whatever the length of the gap.
          const back = sim.advance(sim.advance(from, 3600, true), 1);
          assert.ok(back.said.k === 'coFirst' && back.co.told && back.co.count < 10_000, `run ${i + 1}: back from an hour away, Jo said ${back.said.k}`);
          // No press for a minute: the count climbs every ten seconds, and Jo speaks at twenty.
          let s = from, last = s.co.count;
          for (let k = 1; k <= 6; k++) {
            s = sim.advance(s, 10);
            assert.ok(s.co.count > last + 20_000, `run ${i + 1}: the line delivered ${s.co.count - last} in ten seconds with no press`);
            last = s.co.count;
            if (k === 2) assert.ok(s.said.k === 'coFirst' && s.said.at === from.t + 20_000 && s.said.a >= 1 && s.said.a <= 3, `run ${i + 1}: Jo did not name the first decision at 20 s (${s.said.k})`);
          }
          const at = sim.advance(from, 20), v = sim.view(at).co;
          assert.ok(v.suggest.what === 'pull' && v.suggest.shop === at.said.a - 1 && v.suggest.shop === v.need && v.suggest.why === v.shops[v.need].need && ['back', 'thin'].includes(v.suggest.why), `the first suggestion (${JSON.stringify(v.suggest)}) is not the workshop Jo named (${at.said.a})`);
        }
        // The first-time player: one input every five seconds, only what the card suggests. Quiet is the longest
        // stretch in which following the card changed nothing.
        let idle = -1;
        const cold = play('line-cold', { sim, from, pace: 5, maxSeconds: 2 * HOUR, until: st => {
          if (st.stage > 3) return true;
          // A door check is suggested only when the workshop's own counts say it ships more.
          const v = sim.view(st).co, to = v.suggest;
          assert.ok(to && to.what !== 'none' && v.todo.length > 0, `run ${i + 1}: the card offered nothing`);
          // How long the card held only what it marks optional (the cold person read that as "nothing needs me").
          if (to.optional) { if (idle < 0) idle = st.t; } else { if (idle >= 0) idles.push((st.t - idle) / 1000); idle = -1; }
          if (to.what === 'band') {
            const rate = band => v.shops[to.shop].bands.find(o => o.band === band).rate;
            assert.ok(rate(to.band) > rate(v.shops[to.shop].band), `run ${i + 1}: the card suggested band ${to.band} (${rate(to.band)}) over ${v.shops[to.shop].band} (${rate(v.shops[to.shop].band)})`);
          }
          return false;
        } });
        const moments = [from.t / 1000, ...cold.decisions, cold.state.marks[4] / 1000];
        const quiet = Math.max(...moments.slice(1).map((at, k) => at - moments[k]));
        quiets.push(quiet);
        assert.ok(cold.state.stage > 3, `${label}, run ${i + 1}: the first-time player did not hand over`);
        took.push((cold.state.marks[4] - from.t) / 60000);
        assert.ok(took[i] <= 1.6 * S, `${label}, run ${i + 1}: the first-time player took ${took[i].toFixed(1)} minutes (sensible mean ${S.toFixed(1)})`);
        assert.ok(quiet <= 25, `${label}, run ${i + 1}: the first-time player sat ${quiet} s with nothing worth deciding`);
        assert.ok(cold.decisions[0] - from.t / 1000 <= 60, 'the first decision came after the first minute');
      });
      assert.ok(mean(took) <= 1.3 * S, `${label}: the first-time player took ${mean(took).toFixed(2)} minutes on the mean (sensible ${S.toFixed(2)})`);
      said.push(`     ${label}: first-time player ${mean(took).toFixed(2)} min on the mean (${(mean(took) / S).toFixed(2)}x), slowest ${Math.max(...took).toFixed(1)} (${(Math.max(...took) / S).toFixed(2)}x); longest stretch in which the card changed nothing ${Math.max(...quiets)} s (band 25); the card was never empty (0 s, band 30); it held only something optional for ${Math.max(...idles)} s at the longest`);
      // The same player doing only what the card says must be done, never what it marks optional: printed, no band.
      const must = co.stats('line-must', 5), waits = [0];
      co.runs.slice(0, 10).forEach(from => { let idle = -1; play('line-must', { sim, from, pace: 5, maxSeconds: HOUR, until: st => {
        if (st.stage > 3) return true;
        if (sim.view(st).co.suggest.optional) { if (idle < 0) idle = st.t; } else { if (idle >= 0) waits.push((st.t - idle) / 1000); idle = -1; }
        return false; } }); });
      said.push(`     ${label}: doing only what the card requires and nothing optional: ${must.filter(r => r.min < Infinity).length} of ${must.length} runs hand over inside an hour${must.some(r => r.min < Infinity) ? `, ${mean(must.filter(r => r.min < Infinity).map(r => r.min)).toFixed(2)} min on the mean` : ''}; the longest stretch with nothing required ${Math.max(...waits)} s, ${waits.filter(w => w > 30).length} stretches over 30 s in 10 runs -- OPEN: a healthy line asks for nothing, and the card then offers the optional routine sample`);
    }
    said.forEach(text => console.log(text));
  },

  [CO_AWAY](ctx) {
    const said = [];
    for (const [label, sim] of [['stop 0', ctx.sim0], ['as built', ctx.sim]]) {
      const co = companyRuns(sim), need = sim.company.need, GOAL = sim.company.GOAL;
      let compared = 0, ran = 0, stood = 0, bySign = 0, byMethod = 0, byCount = 0;
      for (const from of label === 'as built' ? co.starts : []) {
        // Positions along a sensible Company: straight after the handoff, with samples out, after resets and changes of method.
        const spots = [from];
        play('sensible', { sim, from, until: s => { if (s.stage > 3) return true; if (s.co.readsN + s.co.sets + s.co.pulls > spots.length * 4) spots.push(s); return false; } });
        for (const s of spots.filter((spot, k) => k % Math.ceil(spots.length / 14) === 0)) {
          const hour = sim.advance(s, HOUR, true), years = sim.advance(s, 10 * 365 * 24 * HOUR, true);
          compared++;
          // Ten years away is the moment of the hold: nothing moves after it.
          assert.deepEqual(years.co, hour.co, 'the line moved between an hour away and ten years away');
          assert.deepEqual([years.stage, years.coins, years.lit], [s.stage, s.coins, s.lit], 'something was decided or lost while away');   // the handoff itself waits for the player
          assert.ok(hour.co.count >= s.co.count, 'the count fell while the player was away');
          assert.deepEqual([hour.co.sets, hour.co.readsN, hour.co.pulls, hour.co.tray, hour.co.at, hour.co.shops.map(shop => [shop.band, shop.reads])],
            [s.co.sets, s.co.readsN, s.co.pulls, s.co.tray, s.co.at, s.co.shops.map(shop => [shop.band, shop.reads])], 'a decision was made while away');
          const asked = s.co.count >= GOAL || s.co.shops.some(shop => need(shop));
          if (asked) {
            // A workshop already needs the player, or the count is met: the line stands from the first second.
            stood++;
            assert.deepEqual(hour.co, s.co, 'the line ran on while a workshop needed the player, or after the count was met');
          } else {
            // Otherwise it runs as it would untouched, to the first thing that asks for the player, and holds there:
            // a wear step (that workshop is marked), a change of method, a count that flags a workshop, or the count met.
            const stepped = hour.co.shops.filter((shop, i) => shop.centre !== s.co.shops[i].centre && hour.co.changes === s.co.changes);
            assert.ok(stepped.every(shop => shop.away), 'a tool wore a step while the player was away and the line shipped on past it');
            assert.ok(hour.co.changes <= s.co.changes + 1, 'more than one change of method while away');
            const why = hour.co.shops.some(shop => shop.away) ? 'sign' : hour.co.changes > s.co.changes ? 'method' : hour.co.count >= GOAL ? 'goal' : hour.co.shops.some(shop => need(shop)) ? 'count' : null;
            assert.ok(why, 'an hour away ended with nothing holding the line');
            if (why === 'sign') bySign++; else if (why === 'method') byMethod++; else byCount++;
            if (hour.co.count > s.co.count) ran++;
            // The held workshop is what the card and Jo name first on return, and one reading of it lifts the hold.
            if (why !== 'goal') {
              const v = sim.company.view(hour.co), at = hour.co.shops.findIndex(shop => need(shop));
              if (why !== 'count') assert.equal(v.shops[at].need, 'new', 'the workshop Jo held the line at does not ask for the player');
              assert.ok(v.suggest && ['pull', 'take', 'read', 'set'].includes(v.suggest.what), 'nothing is offered on return');
              assert.equal(sim.summary(s, hour).hold, at, 'the note for the returning player does not name the held workshop');
            }
            // One big step equals small ones: the same absence a second at a time, and seven at a time.
            for (const size of [1, 7]) {
              let small = s;
              for (let t = 0; t < 420; t += size) small = sim.advance(small, size, true);
              assert.deepEqual(small.co, sim.advance(s, 420, true).co, `420 s away in steps of ${size} s is not 420 s away at once`);
            }
          }
        }
      }
      if (label === 'as built') {
        assert.ok(compared >= 40, `too few positions (${compared})`);
        assert.ok(stood >= 5 && bySign >= 1 && byMethod >= 5, `too few kinds of absence: ${stood} with a workshop in need, ${bySign} held at a wear step, ${byMethod} at a change of method`);
        // Away is not a stopped clock: with a healthy line the count rises until the hold.
        assert.ok(ran >= bySign + byMethod, `the line stood from the first second of ${bySign + byMethod + byCount - ran} healthy absences`);
      }
      // Leaving lets nothing through. Whatever the rhythm of playing and leaving, the player reaches the handoff with
      // no workshop held or flagged at that moment, sends no more back than the same player who never leaves, and
      // makes no more resets. A leaver makes FEWER resets: Jo holds the line at each wear step, so the first reading
      // after it is of the step itself, and fewer readings in all means fewer signs that were only scatter. So the
      // band is one-sided, and the gap is printed (third fix round: 6/6 added, "within 1" was false there by 1.1).
      const signs = st => st.co.sets - st.co.spare;
      const sent = st => 100 * st.co.shops.reduce((sum, shop) => sum + shop.back, 0) / Math.max(1, st.co.shops.reduce((sum, shop) => sum + shop.good + shop.back, 0));
      const stay = co.runs.slice(0, 10).map(from => play('sensible', { sim, from, until: st => st.stage > 3 }).state), parts = [];
      const base = stay.map(signs), baseBack = mean(stay.map(sent));
      for (const [on, off] of [[20, 60], [5, 300], [1, 3600], [60, 20], [6, 6]]) {
        const got = co.runs.slice(0, 10).map(from => {
          let s = from, attended = 0;
          for (let k = 0; k < 20000 && s.stage === 3; k++) {
            const r = play('sensible', { sim, from: s, maxSeconds: on, until: st => st.stage > 3 || sim.canHandoff(st) });
            attended += (r.state.t - s.t) / 1000; s = r.state;
            if (s.stage === 3 && sim.canHandoff(s)) {
              assert.ok(s.co.shops.every(shop => !shop.away && !need(shop)), `${label}, ${on}/${off}: the handoff opened with a workshop held or flagged`);
              s = play('sensible', { sim, from: s, maxSeconds: 30, until: st => st.stage > 3 }).state;
            }
            if (s.stage > 3) break;
            s = sim.advance(s, off, true);
          }
          assert.ok(s.stage > 3, `${label}: playing ${on} s and leaving ${off} s never reached the handoff`);
          return [signs(s), attended / 60, sent(s)];
        });
        const gap = mean(got.map(g => g[0])) - mean(base), widest = Math.max(...got.map((g, i) => Math.abs(g[0] - base[i]))), back = mean(got.map(g => g[2]));
        assert.ok(gap <= 0.5 && gap >= -2.5, `${label}: playing ${on} s and leaving ${off} s made ${mean(got.map(g => g[0])).toFixed(1)} resets on the mean, against ${mean(base).toFixed(1)} for never leaving`);
        assert.ok(back <= baseBack + 0.3, `${label}: playing ${on} s and leaving ${off} s sent ${back.toFixed(1)} in 100 back, against ${baseBack.toFixed(1)} for never leaving`);
        parts.push(`${on}/${off} ${mean(got.map(g => g[0])).toFixed(1)} (${back.toFixed(1)} in 100 back; widest run ${widest}; ${mean(got.map(g => g[1])).toFixed(1)} attended min)`);
      }
      said.push(`     ${label}: resets the card did not rule out, to the handoff, never leaving ${mean(base).toFixed(1)} (${baseBack.toFixed(1)} in 100 back); play/away seconds: ${parts.join(', ')}${label === 'as built' ? `; ${compared} positions: ${stood} stood from the first second, ${bySign} held at a wear step, ${byMethod} at a change of method, ${byCount} at a count or the goal` : ''}`);
    }
    said.forEach(text => console.log(text));
  },

  'R5 B1 completed-batch rate'(ctx) {
    const L = ctx.sim.company, co = L.create(1);
    // Three completed batches shipped 1.0, 0.6, and 0.1 good units/s. Workshop 1's next batch has just begun.
    [20000, 12000, 2000].forEach((lg, i) => Object.assign(co.shops[i], { lg, ls: 20 }));
    Object.assign(co.shops[0], { proved: false, bm: 2200, bg: 2200, bs: 1 });
    const v = L.view(co);
    assert.equal(v.rate, 1700, `header shows ${v.rate / 1000}/s for completed batches that averaged 1.7/s`);
    co.shops[0].stop = 2;
    assert.equal(L.view(co).rate, 1700, 'a reset changed the reported rate before a batch of 40 finished');
    const window = { en: /last 40 each/, tr: /her yerde son 40/ };
    for (const lang of LANGS) assert.match(ctx.growth.GROWTH[lang].coGoal, window[lang], `${lang}: the rate label omits its window`);
  },

  'R5 B2 singular and plural dots'(ctx) {
    const L = ctx.sim.company, co = L.create(1), sh = co.shops[0];
    const story = lang => {
      const { key, vars } = L.table(L.view(co), 0);
      return ctx.growth.GROWTH[lang][`coProp_${key}`].replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));
    };
    for (const [reads, en, tr] of [[[2], /\b1 dot\b/, /\b1 nokta\b/], [[0], /\b1 dot\b/, /\b1 nokta\b/], [[1, 2], /\b2 dots\b/, /\b2 nokta\b/], [[-1, 1], /\b2 dots\b/, /\b2 nokta\b/]]) {
      Object.assign(sh, { reads, fresh: reads.length });
      for (const [lang, phrase] of [['en', en], ['tr', tr]]) {
        const text = story(lang);
        assert.match(text, phrase, `${lang}: ${text}`);
      }
    }
  },

  'R5 B3 before count agrees with last batch'({ sim }) {
    const L = sim.company, co = L.create(1), i = 1, sh = co.shops[i];
    co.changes = L.METHODS.length;
    co.shops.forEach(shop => { shop.every = 10_000_000; });
    Object.assign(sh, { centre: 6750, band: 4, reads: [7], fresh: 1, held: true });
    for (let i = 0; i < 59; i++) L.advance(co, 1);
    const previous = L.view(co).shops[i].good;
    assert.equal(previous, 12, 'fixture did not show 12 good before the reset');
    L.act(co, 'set', i);
    const heard = [];
    for (let i = 0; i < 200 && !heard.length; i++) L.advance(co, 1, false, heard);
    assert.equal(heard[0]?.[0], 'coShort', 'fixture did not produce the still-failing verdict');
    const before = heard[0][1] % 100;
    assert.equal(before, previous, `reset verdict shows (${before} before); the last batch showed ${previous}`);
  },

  'R5 C account comparison'(ctx) {
    const L = ctx.sim.company, co = L.create(1, 2);
    co.count = L.GOAL;
    co.shops.forEach(shop => Object.assign(shop, { good: 950000, back: 50000 }));
    const account = L.account(L.view(co));
    for (const lang of LANGS) {
      const template = ctx.growth.GROWTH[lang].accCompare;
      assert.ok(template, `${lang}: the account has no careful-line comparison`);
      const text = template.replace(/\{(\w+)\}/g, (_, k) => String(account[k]));
      assert.match(text, lang === 'en' ? /5 in 100.*careful line.*4 in 100/ : /100 işten yaklaşık 5.*[Öö]zenli bir hatta yaklaşık 4/, `${lang}: ${text}`);
    }
  },

  [CO_TRUE](ctx) {
    const sim = ctx.sim, co = companyRuns(sim), from = co.starts[0];
    let looked = 0, props = 0, batches = 0;
    const last = from.co.shops.map(shop => [shop.good, shop.back, shop.bs, shop.epoch, shop.band]);
    play('sensible', { sim, from, pace: 1, until: s => {
      if (s.stage > 3) return true;
      if (s.co.closing) return false;      // the account is on the table: nothing on the line can be pressed
      const v = sim.view(s).co;
      // Nothing shown follows a centre: with every centre moved, the Line tab reads the same.
      for (const by of [9000, -13000]) {
        const moved = structuredClone(s);
        moved.co.shops.forEach(shop => { shop.centre = Math.max(-line.CAP, Math.min(line.CAP, shop.centre + by)); });
        assert.deepEqual(sim.view(moved).co, v, 'a number on the Line tab follows a centre nobody measured');
        looked++;
      }
      s.co.shops.forEach((shop, i) => {
        // "N of last 40" is a count of a finished batch. A reset, a change of method or a new door check starts the count afresh.
        if (shop.epoch !== last[i][3] || shop.band !== last[i][4]) { last[i] = [shop.good - shop.bg, shop.back - shop.bb, shop.bs, shop.epoch, shop.band]; }
        else if (shop.bs < last[i][2]) {
          batches++;
          assert.ok(shop.bs <= 1, 'more than a second of the next batch was missed');
          const open = [shop.bg, shop.bb];
          assert.deepEqual([shop.lg, shop.lb], [shop.good - open[0] - last[i][0], shop.back - open[1] - last[i][1]], `workshop ${i + 1}: the last batch's counts are not what it shipped`);
          assert.ok(shop.proved, 'a finished batch left the workshop unproved');
          assert.deepEqual(v.shops[i].batch, [Math.round((shop.lg + shop.lb) / 1000), Math.round(shop.lb / 1000)]);
          last[i][0] = shop.good - open[0]; last[i][1] = shop.back - open[1];
        }
        last[i][2] = shop.bs;
        const p = v.shops[i].proposal;
        if (p) {
          props++;
          const moved = sim.act(s, 'set', i).co.shops[i];
          // A reset by nothing is never offered or made.
          if (p.shift === 0) assert.deepEqual(moved, shop, 'a reset by 0 was made');
          else {
            assert.equal(moved.centre, Math.max(-line.CAP, Math.min(line.CAP, shop.centre - p.shift * 1000)), 'a reset moved the centre by something other than what was shown');
            assert.equal(moved.stop, line.STOP, 'a reset did not stop the workshop for the time the button states');
            assert.ok(!moved.proved && moved.bm === 0, 'a reset did not start the count of its next 40');
          }
        }
      });
      return false;
    } });
    assert.ok(looked > 500 && props > 100 && batches > 30, `too little looked at (${looked} views, ${props} resets, ${batches} batches)`);
    // The door-check buttons speak in the row's own unit and window: good a second, and how many of 40 made come
    // back. The forecast for the check a workshop has is its row; a tighter check never forecasts more coming back;
    // and after the change the next 40 made give what the button said.
    let buttons = 0;
    const ORDER = [4, 8, 12, 16, 0];
    from.co.shops.forEach((_, i) => {
      for (const centre of [0, 5000, 9000, -7000]) for (const A of line.BANDS) {
        const batch = st => { st = structuredClone(st); st.co.count = 0; for (let k = 0; k < 400 && !st.co.shops[i].proved; k++) st = sim.advance(st, 1); assert.ok(st.co.shops[i].proved, 'a batch of 40 never finished'); return st; };
        let s = structuredClone(from);
        s.co.changes = line.METHODS.length;
        Object.assign(s.co.shops[i], { centre, worn: 0, every: 10_000_000, held: true, band: A, bm: 0, bg: 0, bb: 0, bs: 0, proved: false });
        assert.deepEqual(sim.view(s).co.shops[i].bands, [], 'a forecast was shown before the first 40 were made');
        s = batch(s);
        const v = sim.view(s).co.shops[i], here = v.bands.find(o => o.band === A);
        assert.ok(Math.abs(here.rate - v.rate) <= 40 && Math.abs(here.of40 - v.batch[1]) <= 1, `workshop ${i + 1} at ${centre / 1000}, check ${A}: its row reads ${v.rate} good and ${v.batch[1]} of 40 back; the button for the check it has reads ${here.rate} and ${here.of40}`);
        const by = ORDER.map(band => v.bands.find(o => o.band === band).of40);
        assert.ok(by.every((n, k) => k === 0 || n >= by[k - 1]), `workshop ${i + 1} at ${centre / 1000}: a tighter door check forecasts more coming back (${by.join(', ')} for ${ORDER.join(', ')})`);
        for (const o of v.bands) {
          if (o.band === A) continue;
          const w = sim.view(batch(sim.act(s, 'band', i, o.band))).co.shops[i];
          buttons++;
          assert.ok(Math.abs(o.rate - w.rate) <= 60 && Math.abs(o.of40 - w.batch[1]) <= 2, `workshop ${i + 1} at ${centre / 1000}: the button for a check to ${o.band} (from ${A}) said ${o.rate} good and ${o.of40} of 40 back; its next 40 gave ${w.rate} and ${w.batch[1]}`);
        }
      }
    });
    assert.ok(buttons >= 200, `too few door-check buttons tried (${buttons})`);
    // What a reset may be off by: less with each reading, and a reading is always the player's own.
    let s = sim.act(sim.act(from, 'pull', 2), 'take', 2);
    assert.equal(sim.act(s, 'read').co.readsN, s.co.readsN, 'a reading was taken with the gauge untouched');
    const gives = [1, 2, 3, 4].map(n => {
      const at = structuredClone(from);
      Object.assign(at.co.shops[2], { reads: [2, -1, 3, -2].slice(0, n), fresh: n });
      const p = sim.view(at).co.shops[2].proposal;
      assert.deepEqual([p.kind, p.n], ['none', n]);
      return p.give;
    });
    assert.ok(gives[0] > gives[1] && gives[1] > gives[2] && gives[2] >= gives[3] && gives[0] >= 1.5 * gives[2], `what a reset may be off by, after 1 to 4 readings: ${gives.join(', ')}`);
    console.log(`     ${looked} views unchanged by moving the centres; ${batches} batch counts and ${props} resets as shown; ${buttons} door-check buttons true to the next 40; a reset may be off by ${gives.join(', ')} after 1 to 4 readings`);
  },

  [CO_TRAY](ctx) {
    const sim = ctx.sim, from = companyRuns(sim).starts[0];
    const readOne = (s, i) => { s = sim.act(s, 'pull', i); s = sim.act(s, 'take', i); s = sim.act(s, 'adjust', line.MARK + s.co.at.off); return sim.act(s, 'read'); };
    const withReads = (s, i, reads) => { s = structuredClone(s); Object.assign(s.co.shops[i], { reads, fresh: reads.length }); return s; };
    // A unit pulled before a reset is struck out: it is never taken to the gauge, and one already there counts for nothing.
    let s = withReads(readOne(from, 2), 2, [5]);
    s = sim.act(sim.act(s, 'pull', 2), 'pull', 2);
    s = sim.act(s, 'take', 2);
    const epoch = s.co.shops[2].epoch;
    s = sim.act(s, 'set', 2);
    let v = sim.view(s).co;
    assert.ok(s.co.shops[2].epoch === epoch + 1 && v.tray.length === 1 && v.tray[0].stale && v.at.stale && v.shops[2].waiting === 0 && v.shops[2].fresh === 0 && v.shops[2].proposal === null, 'a reset did not strike out the units pulled before it');
    const struck = sim.act(sim.act(s, 'adjust', 70), 'read');
    assert.ok(struck.said.k === 'coStale' && struck.co.shops[2].fresh === 0 && struck.co.shops[2].reads.length === s.co.shops[2].reads.length && sim.view(struck).co.shops[2].proposal === null, 'a unit from before a reset counted into the next estimate');
    assert.deepEqual(sim.act(struck, 'take', 2).co, struck.co, 'a struck-out unit was taken to the gauge');
    assert.deepEqual(sim.act(struck, 'take').co, struck.co, 'a struck-out unit was taken to the gauge');
    // A change of method strikes units out the same way.
    let m = sim.act(sim.act(from, 'pull', line.METHODS[0].shop), 'pull', 0);
    m = structuredClone(m); m.co.count = sim.company.METHODS[0].at - 1000;
    m = sim.advance(m, 3);
    assert.ok(m.co.changes === 1 && sim.view(m).co.tray[0].stale && !sim.view(m).co.tray[1].stale, 'a new method did not strike out the units pulled under the old one');
    // "Pull another from Workshop N" puts a Workshop N unit on the gauge, whatever lies first on the tray.
    let t = sim.act(sim.act(from, 'pull', 0), 'pull', 2);
    assert.equal(sim.act(t, 'take', 2).co.at.shop, 2, 'asked for a Workshop 3 unit, the gauge got another');
    assert.equal(sim.act(t, 'take').co.at.shop, 0);
    // A unit can be put back, from the tray or from the gauge, and it costs nothing.
    const put = sim.act(t, 'back', 0);
    assert.deepEqual([put.co.tray.map(u => u.shop), put.co.count, put.coins, put.co.shops], [[2], t.co.count, t.coins, t.co.shops], 'putting a unit back cost something or took the wrong one');
    const gauge = sim.act(sim.act(t, 'take', 2), 'back', -1);
    assert.deepEqual([gauge.co.at, gauge.co.tray.map(u => u.shop), gauge.co.readsN], [null, [0], t.co.readsN]);
    assert.deepEqual(sim.act(t, 'back', 5).co, t.co);
    // A full tray never blocks a pull while it holds a struck-out unit: that one makes room.
    let f = withReads(readOne(from, 0), 0, [6]);
    for (let k = 0; k < 4; k++) f = sim.act(f, 'pull', 0);
    assert.equal(f.co.tray.length, 3, 'the tray holds more or fewer than three');
    assert.equal(sim.view(f).co.room, 0);
    f = sim.act(f, 'set', 0);
    assert.ok(sim.view(f).co.room > 0, 'a tray of struck-out units reads as full');
    const made = sim.act(f, 'pull', 1);
    assert.deepEqual(made.co.tray.map(u => u.shop), [0, 0, 1], 'a full tray of struck-out units blocked a pull');
    // The card names the workshop whose chart shows a sign, or says nothing needs the player.
    const calm = structuredClone(from);
    calm.co.shops.forEach((shop, i) => Object.assign(shop, { centre: 0, reads: [1, -2, 2], fresh: 3, held: true, seen: i + 1, proved: true, lg: 39000, lb: 1000, ls: 18, judge: null, stop: 0 }));
    calm.co.readsN = 3;
    calm.co.shops.forEach((shop, i) => { shop.band = sim.view(calm).co.shops[i].bands.slice().sort((x, y) => y.rate - x.rate)[0].band; });
    // The first thing on the list, as the card shows it: what, where, why, and whether it is only optional.
    const top = st => { const g = sim.view(st).co.suggest; return [g.what, g.shop, g.why, Boolean(g.optional)]; };
    assert.deepEqual(top(calm), ['pull', 0, 'routine', true], 'with no sign anywhere the card did not offer the routine sample of the workshop read longest ago, as optional');
    assert.ok(sim.view(calm).co.todo.every(item => item.optional), 'with no sign anywhere the list holds something the player must do');
    const sure = sim.company.SURE;
    // One dot outside the band is a sign, and not yet a reset: that dot was picked for being far out. The dots after it decide.
    let out = withReads(calm, 2, [1, -2, 2, 14]);
    v = sim.view(out).co;
    assert.ok(v.shops[2].sign === 'out' && !v.shops[2].proposal.sure && v.shops[2].proposal.got === 0 && !v.shops[0].sign && !v.shops[1].sign, 'a dot outside the band is not a sign');
    assert.deepEqual(top(out), ['pull', 2, 'sign', false], 'the card did not name the workshop whose chart shows a sign');
    out = withReads(calm, 2, [1, -2, 2, 14, 13, 15]);
    assert.deepEqual([top(out), sim.view(out).co.shops[2].proposal.shift, sim.view(out).co.shops[2].proposal.n], [['set', 2, 'out', false], 14, sure], 'two dots after a sign that agree with it, the card did not offer the reset from those two');
    out = withReads(calm, 2, [1, -2, 2, 14, 1, -2]);
    assert.deepEqual([sim.view(out).co.shops[2].sign, top(out)], [null, ['pull', 0, 'routine', true]], 'two dots back on the mark did not dismiss a single dot outside the band');
    let run = withReads(calm, 1, [-1, 6, 5, 7, 4, 6]);
    assert.deepEqual([sim.view(run).co.shops[1].sign, sim.view(run).co.shops[1].proposal.n, top(run)], ['run', 5, ['set', 1, 'run', false]], 'five dots in a row on one side, well off the mark, are not a sign');
    run = withReads(calm, 1, [-1, 6, 5, 7, 4]);
    assert.equal(sim.view(run).co.shops[1].sign, null, 'four dots on one side were called a sign');
    run = withReads(calm, 1, [-1, 2, 1, 3, 1, 2]);
    assert.equal(sim.view(run).co.shops[1].sign, null, 'five dots on one side but close to the mark were called a sign');
    // A workshop its counts show failing, with no sign on its chart: three dots say which way and how far.
    let failing = withReads(calm, 0, [5, 7]);
    failing.co.shops[0].lb = 6000; failing.co.shops[0].lg = 34000;
    assert.deepEqual([sim.view(failing).co.shops[0].need, top(failing)], ['back', ['pull', 0, 'back', false]]);
    failing = withReads(failing, 0, [5, 7, 6]);
    assert.deepEqual([sim.view(failing).co.shops[0].proposal.kind, sim.view(failing).co.shops[0].proposal.shift, top(failing)], ['count', 6, ['set', 0, 'count', false]], 'three dots from a failing workshop did not offer a reset');
    // Dots that centre on the mark offer no reset at all.
    const onMark = withReads(calm, 0, [2, -2, 0]);
    assert.ok(sim.view(onMark).co.shops[0].proposal.shift === 0 && sim.act(onMark, 'set', 0).co.sets === onMark.co.sets && sim.act(onMark, 'set', 0).co.shops[0].centre === 0 && sim.act(onMark, 'set', 0).co.shops[0].epoch === onMark.co.shops[0].epoch, 'a reset by 0 was offered or made');
    // The first sign of each kind is named by Jo, once.
    let j = structuredClone(calm);
    j.co.shops[2].centre = 30000;
    j = readOne(j, 2);
    assert.ok(j.said.k === 'coSignOut' && j.co.signs, `Jo did not name the first sign (${j.said.k})`);
    // "Another dot; the ones after the red one say where it sits" needs a sign that stood before the reading.
    j = readOne(j, 2);
    assert.ok(sim.view(j).co.shops[2].sign && j.said.k === 'coReadSign', `with a sign on the chart Jo said ${j.said.k}`);
    let first = structuredClone(calm);
    first.co.signs = true; first.co.shops[2].centre = 30000; first.co.shops[2].reads = []; first.co.shops[2].fresh = 0;
    first = readOne(first, 2);
    assert.ok(sim.view(first).co.shops[2].sign && first.said.k !== 'coReadSign', `on the first reading of a workshop Jo said ${first.said.k}`);
    console.log('     struck-out units never count; a unit asked for by workshop is the one that comes; putting back is free; the card follows the signs and the counts');
  },

  [CO_JO_AFTER]({ sim }) {
    const L = sim.company, s = companyPosition(sim);
    s.co.shops[1].lb = 10_000;
    s.said = { k: 'coFirst', a: 2, at: s.t };
    const heard = run => L.voices(L.view(run.co), -1, run.said).jo;
    assert.equal(heard(s).k, 'coFirst');
    const pulled = sim.act(s, 'pull', 1);
    const jo = heard(pulled);
    assert.equal(jo.item?.what ?? jo.k, 'take', `After Pull, Jo repeats ${jo.k ?? jo.item?.what}`);
    assert.equal(heard({ ...pulled, said: s.said }).item?.what, 'take', 'a save spoken over before this build repeats coFirst');
    const band = { ...s, said: { k: 'coBand', a: 2012, at: s.t } };
    assert.equal(heard(sim.act(band, 'pull', 1)).item?.what, 'take', 'a silent action leaves the previous event in the speaking slot');
    const taken = sim.act(pulled, 'take', 1);
    assert.equal(heard(taken).item?.what, 'read');
  },

  [CO_ROW_DOOR]({ sim, growth }) {
    const L = sim.company, s = companyPosition(sim);
    Object.assign(s.co.shops[0], { band: 0, held: true, lg: 28_000, ls: 22 });
    const v = L.view(s.co), card = v.todo[0];
    assert.deepEqual([card.what, card.shop, card.band], ['band', 0, 12]);
    const row = v.shops[0].doors ?? [16, undefined]; // 2.3.0 exposes only the adjacent door at 0
    assert.ok(row.includes(card.band), `Card offers ±${card.band}, row offers ±${row[0]}`);
    for (const lang of LANGS) assert.match(L.words(v, companyText(growth, lang), String).card.name, /±12/);
    const changed = sim.act(s, 'band', card.shop, card.band);
    assert.equal(changed.co.shops[card.shop].band, card.band);
    assert.deepEqual(L.view(changed.co).shops[0].doors, [8, 16], 'the row lost an adjacent choice after applying the offer');
  },

  [CO_SHARED_VERDICT]({ sim, growth }) {
    const L = sim.company, s = companyPosition(sim);
    Object.assign(s.co.shops[1], { lg: 30_000, lb: 10_000 });
    s.co.at = { shop: 1, epoch: 0, off: 0, moved: true, gauge: 50 };
    const read = sim.act(s, 'read'), v = L.view(read.co), bench = L.table(v, 1);
    assert.equal(bench.key, 'failing');
    const jo = L.voices(v, 1, read.said).jo;
    assert.notEqual(jo.k, 'coRead', 'Jo says ordinary scatter over a failing bench verdict');
    for (const lang of LANGS) assert.ok(L.words(v, companyText(growth, lang), String, 1, read.said).jo);
    const calm = companyPosition(sim);
    calm.co.at = { ...s.co.at };
    const local = sim.act(calm, 'read');
    assert.equal(L.voices(L.view(local.co), 1, local.said).jo.k, 'coRead', 'an ordinary reading lost its verdict');
  },

  [CO_FOOTER]({ sim, growth }) {
    const L = sim.company, s = companyPosition(sim);
    s.co.count = L.GOAL;
    Object.assign(s.co.shops[1], { lg: 25_000, lb: 1000 });
    for (const lang of LANGS) {
      const t = companyText(growth, lang), v = L.view(s.co);
      const footer = L.handoffStatus?.(v, t) ?? t('coGoalDone', { m: L.GOAL / 1000, level: L.LEVEL });
      assert.match(footer, lang === 'en' ? /under 28 good/ : /28 altı iyi/, `The footer reads “${footer}” with 25 good and 1 back`);
    }
    Object.assign(s.co.shops[1], { lg: 32_000, lb: 8000 });
    assert.match(L.handoffStatus(L.view(s.co), companyText(growth, 'en')), /4\+ of 40 back/);
  },

  [CO_FAIL_FIRST]({ sim, growth }) {
    const L = sim.company, s = companyPosition(sim);
    Object.assign(s.co.shops[0], { reads: [15, 14, 13], fresh: 3 });
    assert.equal(L.view(s.co).todo[0].what, 'set', 'the fixture has no sure chart sign');
    for (const counts of [{ lg: 25_000, lb: 1000 }, { lg: 32_000, lb: 8000 }]) {
      Object.assign(s.co.shops[1], counts);
      const v = L.view(s.co), top = v.todo[0];
      assert.equal(top.shop, 1, `Workshop ${top.shop + 1} outranks failing Workshop 2`);
      assert.ok(v.todo.some(item => item.shop === 0 && item.what === 'set'), 'the sure chart sign vanished');
      const w = L.words(v, companyText(growth, 'en'), String);
      assert.match(w.card.name, /WS 2/);
      assert.match(w.jo, /WS 2/);
    }
    s.co.tray = [{ shop: 2, epoch: 0, off: 0 }];
    assert.equal(L.view(s.co).todo[0].shop, 1, 'an unrelated tray sample outranks a failing workshop that can be sampled');
    s.co.tray.push(...s.co.tray, ...s.co.tray);
    assert.equal(L.view(s.co).todo[0].what, 'take', 'a full tray does not offer to make room for a failing workshop');
  },

  [CO_MORE_WAITING]({ sim }) {
    const s = companyPosition(sim);
    const live = { shop: 1, epoch: 0, off: 7 }, stale = { ...live, epoch: 1 }, other = { shop: 2, epoch: 0, off: 2 };
    s.co.tray = [stale, other, live];
    const more = sim.act(s, 'more', 1);
    assert.deepEqual(more.co.at, { ...live, moved: false, gauge: 0 }, 'Pull another ignored the live matching sample');
    assert.equal(more.co.pulls, s.co.pulls, 'Pull another drew a new unit with a matching one waiting');
    assert.deepEqual(more.co.tray, [stale, other]);
    s.co.tray = [live, { ...live, off: 8 }];
    assert.equal(sim.act(s, 'take', 1, 1).co.at?.off, 8, 'the tray slot took an earlier sample of the same workshop');
    assert.equal(sim.act(s, 'take', 1, 2).co.at, null, 'an empty tray slot fell back to an occupied one');
    s.co.tray = [other];
    const fresh = sim.act(s, 'more', 1);
    assert.equal(fresh.co.at?.shop, 1, 'Pull another took a sample from a different workshop');
    assert.equal(fresh.co.pulls, s.co.pulls + 1, 'Pull another did not draw when none was waiting');
    assert.deepEqual(fresh.co.tray, [other]);
  },

  [CO_COUNT_ITEM]({ sim }) {
    const L = sim.company, { co } = companyPosition(sim);
    co.count = L.GOAL - 100;
    co.changes = L.METHODS.length;
    Object.assign(co.shops[1], { lg: 30_000, lb: 10_000 });
    co.at = { shop: 0, epoch: 0, off: 0, moved: false, gauge: 0 };
    const said = [];
    L.advance(co, 1, false, said);
    assert.equal(co.count, L.GOAL);
    const top = L.view(co).todo[0];
    assert.deepEqual([top.shop, top.what], [0, 'read']);
    assert.equal(said[0]?.[1], 1000, `Count met names Workshop ${(said[0]?.[1] ?? 0) / 1000}; todo starts with Workshop 1`);
    const pending = companyPosition(sim).co, next = [];
    pending.count = L.GOAL - 100;
    pending.changes = L.METHODS.length;
    pending.shops[2].proved = false;
    L.advance(pending, 1, false, next);
    assert.equal(L.view(pending).todo[0].why, 'proving');
    assert.deepEqual(next, [['coCount', 3000]], 'count met skipped the optional sample at the top of the list');
  },

  [R5_BADGE]({ sim }) {
    const L = sim.company, co = L.create(1);
    for (const i of [1, 1, 1]) L.act(co, 'pull', i);
    assert.equal(L.voices(L.view(co)).badge.n, 3);
    for (const left of [2, 1]) {
      L.act(co, 'take', 1);
      const badge = L.voices(L.view(co)).badge.n;
      assert.equal(badge, left, `Bench badge says ${badge}; ${left} remain on the tray`);
      L.act(co, 'adjust', 50 + co.at.off);
      L.act(co, 'read');
      assert.equal(L.voices(L.view(co)).badge.n, left, 'the badge kept a sample after it was read');
    }
  },

  [R5_SLOTS](ctx) {
    const co = ctx.sim.company.view(ctx.sim.company.create(1)), page = round5Page(ctx, 'en');
    co.tray = [{ shop: 0, stale: false }, { shop: 2, stale: false }];
    page.scope.coSlots = [0, 2];    // slot 1's sample has already left the tray
    page.scope.coTrayRows = (...args) => page.draw('coTrayRows', ...args);
    page.draw('coBench', { co }, true);
    const rows = page.$('actions').kids;
    assert.equal(rows.length, 3, `the tray renders ${rows.length} rows after a sample left`);
    assert.equal(rows[1].kids.length, 0, 'the freed middle slot carries another sample');
    assert.equal(rows[2].kids[1].id, 'co-back-2', 'the second remaining sample moved out of slot 3');
    const sample = { shop: 0, epoch: 0, off: 3 }, last = { shop: 2, epoch: 0, off: 1 };
    Object.assign(page.scope, { coTray: [], coSlots: [], sameSample: (a, b) => a.shop === b.shop && a.epoch === b.epoch && a.off === b.off });
    const before = { tray: [sample, { ...sample }, last], pulls: 3 };
    const after = { tray: before.tray.slice(1), pulls: 3, at: sample };
    page.scope.syncTray = pageFunction(ctx.page, 'syncTray', page.scope);
    page.draw('syncTrayAction', before, after, 'take', 0, 0);
    assert.equal(page.scope.coSlots.join(','), '1,2', 'an identical sample moved when its neighbour went to the gauge');
  },

  [R5_REDRAW](ctx) {
    const L = ctx.sim.company, s = { ...ctx.sim.create(1), co: L.create(1) };
    Object.assign(s.co.shops[1], { reads: [2], fresh: 1, proved: false, bm: 39000, bg: 14000, bb: 10400, bs: 29 });
    const body = /const signature = ([\s\S]*?);\n  if \(pressed\(\)\)/.exec(ctx.page)?.[1];
    assert.ok(body, 'the render signature could not be read');
    const signature = () => runInNewContext(body, {
      s, v: ctx.sim.view(s), screen: 'play', lang: () => 'en', theme: () => 'lamp', tab: 'bench', readingLedger: false,
      pickCrew: -1, lastFit: null, benchWaits: () => 0, TOWN: [], options: { get: () => 'on' }, co: true, coShown: 1, lineTable: L.table,
      managing: true, HELPER_OPTIONS: {}, queuedFit: null,
    });
    const before = signature();
    s.co.shops[1].bb += 200;
    assert.equal(L.table(L.view(s.co), 1).vars.back, 11);
    assert.notEqual(signature(), before, 'Customers sent back changed from 10 to 11 without a redraw');
  },

  [R5_LIT](ctx) {
    const page = round5Page(ctx, 'en');
    page.scope.state = { stage: 4, lit: 1500, co: { count: 1600000 }, late: { cash: 10, parts: 0, trust: 0 } };
    page.draw('hud', { rate: 0, piled: 0, sendable: [] });
    assert.ok(page.$('chipLit').hidden, `the frozen LIT tally ${page.$('hudLit').text} stays on the late header`);
    page.scope.state.late = null;
    page.scope.benchWaits = () => 0;
    page.draw('hud', { rate: 0, done: 50, total: 240, sendable: [] });
    assert.equal(page.$('chipLit').hidden, false, 'the town lost its live LIT tally');
  },

  [R5_BADGE_WORDS](ctx) {
    const L = ctx.sim.company, co = L.create(1);
    for (const shop of co.shops) Object.assign(shop, { lg: 39000, lb: 1000 });
    const v = { co: L.view(co) };
    assert.ok(v.co.todo[0].optional);
    for (const lang of LANGS) {
      const page = round5Page(ctx, lang);
      page.draw('coStrip');
      for (const update of page.live) update(v);
      const label = page.$('coLineNote').text ?? '';
      assert.match(label, lang === 'en' ? /Line badge.*optional/i : /Hat rozeti.*isteğe bağlı/i, `${lang}: the optional Line badge has no explanation`);
      const failing = structuredClone(co);
      failing.shops[1].lb = 6000;
      for (const update of page.live) update({ co: L.view(failing) });
      assert.match(page.$('coLineNote').text, lang === 'en' ? /output failures.*before chart signs/i : /önce aksayan.*sonra.*belirti/i,
        `${lang}: Line offers no priority rule`);
    }
  },

  [R5_UNCERTAINTY](ctx) {
    const L = ctx.sim.company, co = L.create(1);
    Object.assign(co.shops[0], { reads: [2], fresh: 1, spread: 6000 });
    for (const lang of LANGS) {
      const page = round5Page(ctx, lang);
      Object.assign(page.scope, { state: { co }, coShown: 0 });
      page.draw('coBench', { co: L.view(co) }, true);
      assert.match(page.$('story').text, lang === 'en' ? /true centre.*6|6.*true centre/i : /gerçek merkez.*6|6.*gerçek merkez/i,
        `${lang}: the bench gives 6 without saying what can be that far off`);
    }
  },

  [R5_HOLLOW](ctx) {
    const L = ctx.sim.company, co = L.create(1);
    co.shops[2].reads = [1, -2, 3];
    co.shops[2].fresh = 3;
    co.count = Math.ceil(L.METHODS[0].at);
    L.advance(co, 1);
    const shop = L.view(co).shops[2];
    assert.equal(shop.fresh, 0, 'the fixture did not change a method');
    for (const lang of LANGS) {
      const page = round5Page(ctx, lang), chart = page.draw('chartOf', shop, 2);
      assert.match(chart.innerHTML, /class="old"/);
      assert.match(chart['aria-label'], lang === 'en' ? /hollow.*method change/i : /[İi]çi boş.*yöntem değiş/i,
        `${lang}: the hollow dots have no method-change explanation`);
    }
  },

  [R5_INEZ](ctx) {
    assert.ok(ctx.page.includes("t('handoffTerms' + s.stage)"), 'the handoff does not show the first Inez line');
    for (const lang of LANGS) assert.match(round5Words(ctx, lang)('handoffTerms2'), lang === 'en' ? /Inez is.*order clerk/i : /Inez.*sipariş görevlisi/i,
      `${lang}: Inez is named at the handoff without her role`);
  },

  // One list says what is worth doing now (company.js `todo`, in the view as `todo`); the card, Jo, the tabs' badge
  // and the rows are read from it through `voices`, and worded through `words` with the two word tables. Checked on
  // states the scripted players reach and on variations of each: samples on the tray and the gauge, just after a
  // reset, the count met, Jo's hold on return, a door check at ±4, the account on the table.
  // Third fix round: Jo's standing line is the first item on the list, whichever workshop is on screen (the second
  // round had her speak of the workshop on screen, and the cold player then read two different suggestions).
  [CO_VOICES](ctx) {
    const sim = ctx.sim, L = sim.company, co = companyRuns(sim), { GROWTH } = ctx.growth;
    const tOf = lang => companyText(ctx.growth, lang);
    const rate = r => (r / 1000).toFixed(1);
    const NOTHING = { en: /nothing needs you/i, tr: /sana gerek yok/i }, OPTIONAL = { en: /optional/i, tr: /[İi]steğe bağlı/ };
    const LEVELLED = { en: /\b(steady|failing|fails)\b/i, tr: /düzende|aksıyor|aksar|aksadığını/i };
    const ACT = {
      en: { read: /Read/, take: /Gauge/, set: /Reset/, pull: /sample/i, band: /door check|Loosen/i, handoff: /Ravi keep the standards/ },
      tr: { read: /oku/i, take: /ölç/i, set: /yeniden ayarla/, pull: /numune/i, band: /kapı kontrol|gevşet/i, handoff: /Standartları Ravi’ye bırak/ },
    };
    const clean = (text, tag) => assert.ok(!/[{}]|undefined|NaN|\bnull\b/.test(text), `${tag}: the text reads "${text}"`);
    const named = text => [...text.matchAll(/WS (\d)/g)].map(m => Number(m[1]));
    const tabFor = what => (what === 'read' || what === 'take' ? 'bench' : what === 'pull' || what === 'set' || what === 'band' ? 'work' : null);
    const seen = { states: 0, needy: 0, optional: 0, ready: 0, tray: 0, gauge: 0, reset: 0, met: 0, held: 0, tight: 0, closing: 0, tables: 0, kinds: new Set() };
    const four = (state, tag) => {
      const v = L.view(state.co), got = L.voices(v), list = v.todo, first = list[0];
      const need = state.co.shops.map(shop => L.need(shop)), live = v.tray.filter(unit => !unit.stale).length;
      seen.states++;
      assert.ok(first, `${tag}: the list is empty`);
      assert.deepEqual([got.card, got.jo, v.suggest], [first, { event: false, item: first }, first], `${tag}: the card or Jo is not the first thing on the list`);
      // Rows: a workshop is flagged exactly when it needs the player, and each one that does has something on the list.
      assert.deepEqual([got.rows, v.shops.map(shop => shop.need)], [need, need], `${tag}: a row does not read the list`);
      need.forEach((why, i) => { if (why) assert.ok(list.some(item => item.shop === i && !item.optional), `${tag}: workshop ${i + 1} is flagged ${why} and nothing on the list is for it`); });
      v.shops.forEach((shop, i) => {
        // One level, the one the texts state: LEVEL or more of the last 40 back, or under FLOOR good, and nothing else.
        if (shop.proved && need[i] !== 'sign' && need[i] !== 'new') assert.equal(need[i] === 'back' || need[i] === 'thin', (shop.batch[1] >= L.LEVEL || Math.round(state.co.shops[i].lg / 1000) < L.FLOOR), `${tag}: workshop ${i + 1} shows ${shop.batch[1]} of 40 back, ${shop.batch[0] - shop.batch[1]} good, and is flagged ${need[i]}`);
        const fresh = shop.reads.slice(shop.reads.length - shop.fresh);
        if (shop.fresh && Math.abs(fresh[fresh.length - 1]) > shop.scatter) assert.equal(need[i], 'sign', `${tag}: workshop ${i + 1}'s newest dot is outside its band and it has no flag`);
      });
      // The badge: the tab the first item lives on, and no other.
      assert.equal(got.badge.tab, tabFor(first.what), `${tag}: the first item is ${first.what} and the badge is lit on ${got.badge.tab}`);
      if (got.badge.tab === 'bench') assert.equal(got.badge.n, v.tray.length, `${tag}: the badge disagrees with the tray`);
      else assert.ok(got.badge.tab === null ? got.badge.n === 0 : got.badge.n >= 1, `${tag}: the lit badge counts ${got.badge.n}`);
      // A confirmed failure may jump ahead of unrelated tray samples, but a pull still needs a free spot.
      if (first.what === 'pull' || first.what === 'band') assert.ok(!v.at && (!live || v.shops[first.shop].failure) && (first.what !== 'pull' || v.room > 0), `${tag}: the card says ${first.what} with ${live} live on the tray${v.at ? ' and one on the gauge' : ''}`);
      if (v.at && !v.canHandoff) assert.equal(first.what, 'read', `${tag}: a sample is on the gauge and the card says ${first.what}`);
      assert.ok(list.every(item => Boolean(item.optional) === Boolean(first.optional)), `${tag}: the list mixes what is optional with what is not`);
      if (need.some(Boolean)) { seen.needy++; assert.ok(!first.optional && first.what !== 'handoff' && !v.canHandoff && !sim.canHandoff(state), `${tag}: with a workshop in need the card says ${JSON.stringify(first)}`); }
      assert.equal(first.what === 'handoff', v.canHandoff, `${tag}: the handoff is ${v.canHandoff ? 'open' : 'shut'} and the card says ${JSON.stringify(first)}`);
      if (first.what === 'handoff') { seen.ready++; assert.equal(list.length, 1); assert.equal(first.why === 'account', state.co.closing); }
      if (first.optional) seen.optional++;
      if (v.tray.length) seen.tray++;
      if (v.at) seen.gauge++;
      // The words, in both languages: the same workshop and the same action from the card and from Jo.
      for (const lang of LANGS) {
        const t = tOf(lang), w = L.words(v, t, rate), at = `${tag}, ${lang}`;
        seen.kinds.add(w.kind);
        for (const text of [w.card.name, w.card.note, w.jo, ...w.rows]) clean(text, at);
        const who = first.shop >= 0 ? [first.shop + 1] : [];
        assert.deepEqual([[...new Set(named(w.card.name + ' ' + w.card.note))], [...new Set(named(w.jo))]], [who, who], `${at}: the list says workshop ${who}; the card reads "${w.card.name}" and Jo "${w.jo}"`);
        for (const [what, re] of Object.entries(ACT[lang])) {
          if (what === first.what) assert.ok(re.test(w.card.name) && re.test(w.jo), `${at}: the list says ${what}; the card reads "${w.card.name}" and Jo "${w.jo}"`);
          else if (what === 'set' || what === 'handoff') assert.ok(!re.test(w.card.name) && !re.test(w.jo), `${at}: the list says ${first.what}; the card reads "${w.card.name}" and Jo "${w.jo}"`);
        }
        assert.ok(!NOTHING[lang].test(w.card.name) && !NOTHING[lang].test(w.jo), `${at}: with ${JSON.stringify(first)} on the list a voice says that nothing needs the player`);
        assert.deepEqual([OPTIONAL[lang].test(w.card.name), OPTIONAL[lang].test(w.jo), w.card.optional], [Boolean(first.optional), Boolean(first.optional), Boolean(first.optional)], `${at}: ${JSON.stringify(first)} reads "${w.card.name}" and "${w.jo}"`);
        // Wherever "steady" or "failing" is said, the level is said with it, as a number.
        for (const text of [w.card.name + ' ' + w.card.note, w.jo, ...w.rows]) if (LEVELLED[lang].test(text)) assert.ok(new RegExp(`\\b(${L.LEVEL}|${L.FLOOR})\\b`).test(text), `${at}: "${text}" names no level`);
        w.rows.forEach((text, i) => assert.equal(text !== '', Boolean(need[i]), `${at}: workshop ${i + 1} needs ${need[i]} and its row reads "${text}"`));
        assert.equal(w.card.act, first.what === 'handoff' ? 'handoff' : [first.what, first.shop, first.band ?? ''].join('-'));
        // The bench's table, for each workshop with dots: its line and its first button come from the same list.
        v.shops.forEach((shop, i) => {
          const table = L.table(v, i), mine = list.find(item => item.shop === i && !item.optional && item.what !== 'read');
          if (!table) return;
          seen.tables++;
          clean(t('coProp_' + table.key, table.vars), `${at}, the table of workshop ${i + 1}`);
          if (need[i]) assert.ok(!['none', 'zero'].includes(table.key) && table.first !== 'leave', `${at}: workshop ${i + 1} needs the player (${need[i]}) and its table says ${table.key}, ${table.first} first`);
          assert.equal(table.first, mine?.what === 'set' ? 'set' : mine?.what === 'band' ? 'door' : mine || table.wait || need[i] ? 'more' : 'leave', `${at}: the table of workshop ${i + 1} puts ${table.first} first; the list has ${JSON.stringify(mine)}`);
          if (table.first === 'set') assert.ok(table.plan.shift !== 0, `${at}: the table offers a reset by 0`);
          if (LEVELLED[lang].test(t('coProp_' + table.key, table.vars))) assert.ok(/\{(level|floor)\}/.test(GROWTH[lang]['coProp_' + table.key]), `${at}: the table line ${table.key} names no level`);
        });
        clean(t('accLines', { ...L.account(v), needed: v.account.sets - v.account.spare }) + t('joEnd_' + L.account(v).jo, L.account(v)), `${at}, the account`);
      }
      // Whichever workshop is on screen, Jo's standing line is the first item. A line just spoken is repeated only
      // when it is about the workshop on screen (the one on the gauge first), or when none is.
      for (let f = -1; f < state.co.shops.length; f++) {
        const on = v.at ? v.at.shop : f;
        assert.deepEqual(L.voices(v, f).jo, { event: false, item: first }, `${tag}: with workshop ${f + 1} on screen Jo does not speak of the first item`);
        state.co.shops.forEach((__, a) => {
          for (const said of [{ k: 'coReadOff', a: (a + 1) * 1000 + 1 }, { k: 'coHelped', a: (a + 1) * 10000 + 3836 }, { k: 'coMethod', a: a + 1 }]) {
            const heard = L.voices(v, f, said).jo;
            assert.equal(heard.event, on < 0 || a === on, `${tag}: with workshop ${on + 1} on screen Jo ${heard.event ? 'repeats' : 'drops'} ${said.k} about workshop ${a + 1}`);
            if (heard.event) assert.equal(heard.shop, a);
            assert.equal(L.words(v, tOf('en'), rate, f, said).jo === null, heard.event);
          }
        });
      }
    };
    // Variations of a state a player reaches, drawn from its own clock so that every run of the check sees the same.
    let salt = 7;
    const dice = n => { salt = (salt * 1103515245 + 12345) % 2147483648; return Math.floor(salt / 65536) % n; };
    const vary = (s, tag) => {
      const n = s.co.shops.length, kind = dice(6);
      let x = s;
      if (kind === 0) {             // samples on the tray, one perhaps on the gauge
        for (let k = 1 + dice(3); k > 0; k--) x = sim.act(x, 'pull', dice(n));
        if (dice(2)) x = sim.act(x, 'take');
        four(x, tag + ', samples pulled');
      } else if (kind === 1) {      // just after a reset, with a sample from before it still on the tray
        const i = s.co.shops.findIndex((shop, k) => { const p = sim.view(s).co.shops[k].proposal; return p && p.shift !== 0; });
        if (i < 0) return;
        x = sim.act(sim.act(x, 'pull', i), 'set', i);
        seen.reset++;
        four(x, tag + ', just reset');
        four(sim.advance(x, 1 + dice(20)), tag + ', a while after a reset');
      } else if (kind === 2) {      // the count met
        x = structuredClone(s); x.co.count = L.GOAL;
        seen.met++;
        four(x, tag + ', the count met');
        if (dice(2)) four(sim.act(x, 'pull', dice(n)), tag + ', the count met, a sample pulled');
      } else if (kind === 3) {      // Jo held the line here while the player was away
        x = structuredClone(s); x.co.shops[dice(n)].away = true;
        seen.held++;
        four(x, tag + ', held');
      } else if (kind === 4) {      // a door check at ±4, and its first 40 counted
        x = sim.act(s, 'band', dice(n), 4);
        four(x, tag + ', a door at 4');
        x = sim.advance(x, 30 + dice(30));
        if (x.co.shops.some((shop, i) => shop.band === 4 && L.view(x.co).shops[i].door !== undefined && L.need(shop) === 'thin')) seen.tight++;
        four(x, tag + ', a door at 4, later');
      } else {                      // the count met and a door at ±4 together
        x = structuredClone(sim.act(s, 'band', dice(n), 4)); x.co.count = L.GOAL;
        four(sim.advance(x, 40), tag + ', the count met behind a door at 4');
      }
    };
    for (const name of ['sensible', 'line-cold', 'tamper', 'never-reset', 'timer-three', 'reads-off-6', 'line-wait']) co.runs.slice(0, 3).forEach((from, i) => {
      let k = 0, kept = 0;
      play(name, { sim, from, pace: 2, maxSeconds: 1500, until: s => {
        if (s.stage > 3) return true;
        if (s.co.closing) { if (seen.closing < 5) { seen.closing++; four(s, `${name}, run ${i + 1}, the account on the table`); } return false; }
        if (sim.canHandoff(s) || k++ % 7 === 0 && kept < 40) { kept++; const tag = `${name}, run ${i + 1}, ${Math.round((s.t - from.t) / 1000)} s`; four(s, tag); if (!sim.canHandoff(s)) vary(s, tag); }
        return false;
      } });
    });
    // A sample left on the tray, or on the gauge, does not hide an open handoff.
    { const open = play('sensible', { sim, from: co.runs[0], pace: 2, until: s => s.stage > 3 || sim.canHandoff(s) }).state;
      assert.ok(sim.canHandoff(open));
      const left = sim.act(open, 'pull', 0);
      assert.equal(sim.view(left).co.suggest.what, 'handoff', 'a sample on the tray hides the open handoff');
      assert.equal(sim.view(sim.act(left, 'take', 0)).co.suggest.what, 'handoff', 'a sample on the gauge hides the open handoff'); }
    // Three states play seldom reaches, made by hand: failing by too few good behind a door that is not the cause,
    // failing inside its first 40 after a change, and a workshop another door check would clearly speed up.
    { const base = structuredClone(co.starts[0]);
      base.co.shops.forEach((shop, i) => Object.assign(shop, { centre: 0, reads: [1, -2, 2], fresh: 3, held: true, away: false, seen: i + 1, proved: true, lg: 39000, lb: 1000, ls: 18, judge: null, stop: 0, band: 12 }));
      base.co.readsN = 3;
      const made = (change, tag) => { const x = structuredClone(base); change(x.co.shops[1]); four(x, tag); return L.kindOf(L.view(x.co), L.view(x.co).suggest); };
      assert.equal(made(shop => Object.assign(shop, { lg: 20000, lb: 1000 }), 'by hand: too few good'), 'thin', `by hand: too few good`);
      assert.equal(made(shop => Object.assign(shop, { proved: false, bm: 20000, bg: 12000, bb: 5000, bs: 9 }), 'by hand: failing in its first 40'), 'backEarly', `by hand: failing in its first 40`);
      assert.equal(made(shop => Object.assign(shop, { band: 8, lg: 30000, lb: 1000, ls: 25 }), 'by hand: a door at 8 on a slow count'), 'better', `by hand: a door at 8 on a slow count`); }
    // "Nothing needs you" is said of an empty list and of nothing else. While an order is open the list is never
    // empty (above), so the line is shown here on a view whose list was emptied by hand.
    { const v = { ...L.view(co.starts[0].co), todo: [] };
      for (const lang of LANGS) {
        const w = L.words(v, tOf(lang), rate);
        assert.ok(NOTHING[lang].test(w.card.name) && NOTHING[lang].test(w.jo) && w.card.act === '' && w.badge.tab === null && w.badge.n === 0, `${lang}: with an empty list the card reads "${w.card.name}" and Jo "${w.jo}"`);
      } }
    // No word table says "steady" or "failing" of the line without the level beside it, and nothing Jo says of
    // something that just happened is the "nothing needs you" line.
    for (const lang of LANGS) for (const [key, text] of Object.entries(GROWTH[lang])) {
      if (!/^(co|jo|say_co|acc|awayHold)/.test(key)) continue;
      if (LEVELLED[lang].test(text)) assert.ok(/\{(level|floor)\}/.test(text), `${lang}: ${key} says steady or failing and names no level`);
      if (key.startsWith('say_co') || (key.startsWith('coDo') && key !== 'coDo_none')) assert.ok(!NOTHING[lang].test(text), `${lang}: ${key} says that nothing needs the player`);
    }
    // A dot outside the band is never said to have been picked (a pull is a draw), and the hold on return says what
    // was seen (Jo stopped the line there), never a cause nobody measured.
    for (const lang of LANGS) {
      assert.ok(!/picked|seçil/i.test(GROWTH[lang].coProp_wait), `${lang}: a dot outside the band is said to have been picked`);
      for (const key of ['awayHold', 'jo_held', 'coDoNote_held', 'coProp_held', 'coFlag_held']) assert.ok(!/\bsign\b|belirti|wear|aşın|worn/i.test(GROWTH[lang][key]), `${lang}: ${key} names a cause for the hold`);
    }
    // The bench's table is drawn again whenever its line, its first button or its reset changes.
    assert.ok(ctx.page.includes("JSON.stringify(lineTable(v.co, coShown))"), 'the page does not redraw the bench table when the list changes');
    assert.ok(seen.states >= 300 && seen.needy >= 80 && seen.optional >= 40 && seen.ready >= 1 && seen.tray >= 30 && seen.gauge >= 20 && seen.reset >= 20 && seen.met >= 20 && seen.held >= 10 && seen.tight >= 5 && seen.closing >= 1 && seen.tables >= 300,
      `too few states: ${JSON.stringify({ ...seen, kinds: seen.kinds.size })}`);
    for (const kind of ['read', 'take', 'set', 'door', 'better', 'sign', 'new', 'held', 'back', 'backEarly', 'thin', 'proving', 'routine', 'handoff']) assert.ok(seen.kinds.has(kind), `no state here had the card say "${kind}"`);
    // The page words these and decides none of them.
    for (const [what, text] of [['the card', "put('suggestName', said4.card.name); put('suggestNote', said4.card.note);"], ['the badge', 'const k = said4.badge.tab === name ? said4.badge.n : 0;'], ['Jo', 'standing = said4.jo;'], ['the row', 'set(flag, lineWords(vv.co, t, perSecond).rows[i]);'], ['the table', 'lineTable(co, coShown)']]) {
      assert.ok(ctx.page.includes(text), `the page does not read ${what} from the one list`);
    }
    console.log(`     ${seen.states} states (${seen.needy} with a workshop in need, ${seen.optional} with only something optional, ${seen.ready} ready to hand over; ${seen.tray} with samples on the tray, ${seen.gauge} on the gauge, ${seen.reset} just reset, ${seen.met} with the count met, ${seen.held} held, ${seen.tight} behind a door at 4, ${seen.closing} with the account on the table): card, Jo, badge, rows and ${seen.tables} bench tables agree in both languages; ${[...seen.kinds].sort().join(', ')}`);
  },

  // The end of the chapter (third fix round, C). The handoff takes two presses: the first puts the account on the
  // table, and until the second nothing on the line moves, attended or away.
  [CO_END](ctx) {
    const sim = ctx.sim, L = sim.company, co = companyRuns(sim);
    let shown = 0;
    for (const from of co.runs.slice(0, 6)) {
      const open = play('sensible', { sim, from, until: s => s.stage > 3 || sim.canHandoff(s) }).state;
      assert.ok(open.stage === 3 && sim.canHandoff(open) && open.co.closing === false, 'the sensible player did not reach an open handoff');
      const a = sim.act(open, 'handoff');
      assert.ok(a.stage === 3 && !a.late && a.co.closing === true && sim.canHandoff(a), 'the first press of the handoff did not put the account on the table');
      const v = sim.view(a).co, acc = L.account(v);
      assert.deepEqual([v.todo, v.closing], [[{ what: 'handoff', shop: -1, why: 'account' }], true]);
      // The account is the run's own numbers.
      assert.deepEqual([acc.sets, acc.spare, acc.reads, acc.made, acc.back], [a.co.sets, a.co.spare, a.co.readsN, L.GOAL / 1000, Math.round(a.co.shops.reduce((sum, shop) => sum + shop.back, 0) / 1000)], 'the account is not the run\'s own numbers');
      assert.ok(acc.spare <= acc.sets && acc.reads > 0 && acc.back > 0 && ['spare', 'back', 'none', 'signs'].includes(acc.jo));
      // The line stands while it is read: a minute attended, an hour away, and every press but the handoff.
      for (const [n, away] of [[60, false], [3600, true]]) assert.deepEqual(sim.advance(a, n, away).co, a.co, `with the account on the table the line moved in ${n} s`);
      for (const press of [['pull', 0], ['take'], ['set', 0], ['band', 0, a.co.shops[0].band === 8 ? 12 : 8], ['back', 0], ['adjust', 60], ['read']]) assert.deepEqual(sim.act(a, ...press).co, a.co, `with the account on the table ${press[0]} did something`);
      // It survives a save, a minute later too, and the second press opens chapter 5.
      const loaded = sim.restore(JSON.parse(JSON.stringify(sim.advance(a, 60))));
      assert.ok(loaded && loaded.co.closing === true && loaded.stage === 3, 'the account did not survive a save');
      const b = sim.act(loaded, 'handoff');
      assert.ok(b.stage > 3 && b.late, 'the second press did not open chapter 5');
      // A spoiled flag is read as "not showing" and the run is kept (closure review 4d, L1).
      for (const junk of [null, 0, 1, 'true', '', [], {}]) {
        const spoiled = JSON.parse(JSON.stringify(open)); spoiled.co.closing = junk;
        const kept = sim.restore(spoiled);
        assert.ok(kept && kept.co.closing === false && kept.co.count === open.co.count, `a save whose closing flag is ${JSON.stringify(junk)} was refused or kept the value`);
      }
      // A counter one unit from the largest whole number is refused: played on, it would write a save no boot reads (L5).
      for (const key of ['made', 'good', 'back', 'bb', 'bm', 'lg', 'seen']) {
        const huge = JSON.parse(JSON.stringify(open)); huge.co.shops[0][key] = Number.MAX_SAFE_INTEGER;
        assert.equal(sim.restore(huge), null, `a save with ${key} at 2^53-1 loaded`);
        const big = JSON.parse(JSON.stringify(open)); big.co.shops[0][key] = 1e12;
        const on = sim.restore(big);
        if (on) assert.ok(sim.restore(JSON.parse(JSON.stringify(sim.advance(on, 600)))), `a save with ${key} at 1e12 loaded and could not be saved after ten minutes`);
      }
      shown++;
      // A save that carries the flag over a line that cannot be handed over (a spoiled or hand-made one) would stop
      // every press and the clock: it loads with the flag off, and plays on.
      const mid = structuredClone(play('sensible', { sim, from, maxSeconds: 120 }).state);
      assert.ok(mid.stage === 3 && !sim.canHandoff(mid));
      mid.co.closing = true;
      const freed = sim.restore(JSON.parse(JSON.stringify(mid)));
      assert.ok(freed && freed.co.closing === false, 'a save with the account on the table over an unfinished line kept the flag');
      assert.ok(play('sensible', { sim, from: freed, maxSeconds: HOUR, until: st => st.stage > 3 }).state.stage > 3, 'that save does not reach chapter 5');
    }
    // A save from before this build: the field is filled in as "not showing". One already past the Company stays so
    // whatever is pressed; one still on the line gets its account when it finishes.
    const second = JSON.parse(readFileSync(new URL('./saves-2.3.0-second.json', import.meta.url), 'utf8')).saves;
    let past = 0, onLine = 0;
    for (const [name, save] of Object.entries(second)) {
      const state = sim.restore(JSON.parse(JSON.stringify(save.state)));
      assert.ok(state, `${name}: a save from the second fix round does not load`);
      if (!state.co) continue;
      assert.ok(save.state.co.closing === undefined && state.co.closing === false, `${name}: the fixture is not in the second round's shape, or the field was not filled in`);
      if (state.late) {
        past++;
        play('sensible', { sim, from: state, maxSeconds: 120, until: s => { assert.equal(s.co.closing, false, `${name}: a run past the Company was shown an account`); return false; } });
      } else {
        onLine++;
        let seen = false;
        const end = play('sensible', { sim, from: state, maxSeconds: HOUR, until: s => { if (s.stage === 3 && s.co.closing) seen = true; return s.stage > 3; } }).state;
        assert.ok(end.stage > 3 && seen, `${name}: played on, the run ${end.stage > 3 ? 'passed no account' : 'did not finish'}`);
      }
    }
    assert.ok(shown >= 6 && past >= 1 && onLine >= 10, `too few cases (${shown} accounts, ${past} saves past the Company, ${onLine} on the line)`);
    // Which resets count as "not needed": only one the list did not offer, of a workshop that was running steady.
    const calm = structuredClone(co.starts[0]);
    calm.co.shops.forEach((shop, i) => Object.assign(shop, { centre: 0, reads: [1, -2, 2], fresh: 3, held: true, away: false, seen: i + 1, proved: true, lg: 39000, lb: 1000, ls: 18, judge: null, stop: 0, band: 12 }));
    const reset = (centre, reads) => { const x = structuredClone(calm); Object.assign(x.co.shops[1], { centre, reads, fresh: reads.length }); const p = sim.view(x).co.shops[1].proposal, y = sim.act(x, 'set', 1); assert.equal(y.co.sets, x.co.sets + 1, 'the reset was not made'); return [p.kind !== 'none' && p.sure, y.co.spare - x.co.spare]; };
    assert.deepEqual(reset(0, [3, 2, 4]), [false, 1], 'a reset of a steady workshop with no sign was not counted as not needed');
    assert.deepEqual(reset(0, [6, 5, 7, 4, 6]), [true, 0], 'a reset the card offered (a run that was only scatter) was counted against the player');
    assert.deepEqual(reset(0, [1, 14, 13, 15]), [true, 0], 'a reset the card offered (a dot outside the band and two after it) was counted against the player');
    assert.deepEqual(reset(25000, [3, 2, 4]), [false, 0], 'a reset with no sign of a workshop that was in fact failing was counted as not needed');
    for (const name of ['line-cold', 'line-must']) { const spare = co.runs.slice(0, 10).map(from => play(name, { sim, from, pace: 5, maxSeconds: HOUR, until: s => s.stage > 3 }).state.co).map(c => [c.spare, c.sets]);
      assert.ok(spare.every(([n]) => n === 0) && spare.some(([, sets]) => sets > 0), `${name} only follows the card and was told ${spare.map(([n]) => n).join(', ')} of its resets were not needed`); }
    const tamper = co.stats('tamper');
    // Jo's sentence: "every reset answered a sign" only with none spare; the comebacks sentence from 6 in 100.
    const jo = (per, sets, spare) => L.account({ account: { per, sets, spare } }).jo;
    assert.deepEqual([jo(4, 5, 1), jo(4, 5, 0), jo(7, 5, 0), jo(4, 0, 0)], ['spare', 'signs', 'back', 'none']);
    console.log(`     ${shown} accounts shown at the handoff, each stands still, survives a save and opens chapter 5 on the second press; ${past} second-round save past the Company never shows one, ${onLine} on the line show theirs on finishing; card-followers: 0 resets counted as not needed (the every-reading player: ${mean(tamper.map(r => r.sets)).toFixed(1)} resets on the mean)`);
  },

  [CO_RULES](ctx) {
    const sim = ctx.sim, L = sim.company, co = companyRuns(sim);
    const readOne = (s, i) => { s = sim.act(s, 'pull', i); s = sim.act(s, 'take', i); s = sim.act(s, 'adjust', L.MARK + s.co.at.off); return sim.act(s, 'read'); };
    let holds = 0, notes = 0;
    const spots = [];
    for (const from of co.runs.slice(0, 10)) { let k = 0; play('sensible', { sim, from, until: st => { if (st.stage > 3) return true; if (k++ % 6 === 0 && !st.co.closing) spots.push(st); return false; } }); }
    for (const s of spots) {
      if (s.co.count >= L.GOAL || s.co.at || s.co.tray.length || s.co.shops.some(shop => L.need(shop))) continue;
      const hour = sim.advance(s, 3600, true), at = hour.co.shops.findIndex(shop => shop.away), note = sim.summary(s, hour);
      // The note gives what the line delivered while the player was away, in whole units.
      assert.ok(hour.co.count >= s.co.count && Math.abs(note.made - (hour.co.count - s.co.count) / 1000) < 1, `the note says ${note.made} delivered; the count rose by ${(hour.co.count - s.co.count) / 1000}`);
      if (hour.co.count - s.co.count >= 5000) { notes++; assert.ok(note.made >= 5); }
      if (at < 0) continue;
      holds++;
      assert.equal(L.need(hour.co.shops[at]), 'new', 'the workshop Jo held the line at does not ask for the player');
      assert.deepEqual(sim.advance(hour, 600, true).co, hour.co, 'the held line moved while the player stayed away');
      // One reading of it lifts the hold; so does a reset.
      const read = readOne(hour, at);
      assert.ok(!read.co.shops[at].away && L.need(read.co.shops[at]) !== 'new', 'one reading of the held workshop did not lift the hold');
      const x = structuredClone(hour); Object.assign(x.co.shops[at], { reads: [10, 11, 12, 10, 11], fresh: 5 });
      const set = sim.act(x, 'set', at);
      assert.ok(set.co.sets === x.co.sets + 1 && !set.co.shops[at].away && L.need(set.co.shops[at]) !== 'new', 'a reset of the held workshop did not lift the hold');
    }
    assert.ok(holds >= 5 && notes >= 5, `too few absences (${holds} held at a workshop, ${notes} notes with something delivered)`);
    // The count met: tools that were one unit from wearing never wear, the centres stay, and the count stands.
    let met = 0;
    for (const from of co.runs.slice(0, 5)) {
      const s = structuredClone(play('sensible', { sim, from, until: st => st.stage > 3 || st.co.changes === L.METHODS.length }).state);
      assert.ok(s.stage === 3 && s.co.count < L.GOAL);
      s.co.count = L.GOAL; s.co.shops.forEach(shop => { shop.worn = shop.every - 1; });
      const later = sim.advance(s, 600);
      assert.deepEqual([later.co.count, later.co.shops.map(shop => [shop.centre, shop.worn])], [L.GOAL, s.co.shops.map(shop => [shop.centre, shop.worn])], 'with the count met a tool wore, or the count moved');
      assert.ok(later.co.shops.some((shop, i) => shop.made > s.co.shops[i].made), 'with the count met nothing was made in ten minutes');
      met++;
    }
    console.log(`     ${holds} holds: each lifted by one reading, and by a reset; ${notes} notes give what was delivered; ${met} lines with the count met: nothing wore in ten minutes`);
  },

  // A door check at ±4 turns back so much good work that the workshop ships under the floor however it is set
  // (closure review M1): the list names the door, and the looser one, ahead of any sample.
  [CO_CARD](ctx) {
    const sim = ctx.sim, L = sim.company, co = companyRuns(sim);
    let cases = 0, doors = 0, capped = 0, tempted = 0;
    for (const [r, from] of co.runs.slice(0, 2).entries()) for (const moment of ['mid', 'met']) {
      const base = structuredClone(play('sensible', { sim, from, maxSeconds: 100 + 80 * r }).state);
      if (moment === 'met') base.co.count = L.GOAL - 2000;
      for (let i = 0; i < base.co.shops.length; i++) for (const band of [...L.BANDS, 'all 4']) {
        let x = band === 'all 4' ? base.co.shops.reduce((st, _, k) => sim.act(st, 'band', k, 4), base) : sim.act(base, 'band', i, band);
        if (band === 'all 4' && i > 0) continue;
        if (x.co.shops.some(shop => L.capped(shop))) capped++;
        let offered = 0;
        for (const name of ['line-cold', 'line-must']) {
          const end = play(name, { sim, from: x, pace: 5, maxSeconds: HOUR, until: s => { if (s.stage > 3) return true; const v = sim.view(s).co, g = v.suggest; if (!s.co.closing) v.shops.forEach((shop, k) => { if (shop.need !== 'thin' || shop.door === undefined) return; if (shop.sign && shop.proposal.sure && shop.proposal.shift !== 0) tempted++; assert.ok(!v.todo.some(one => one.shop === k && one.what === 'set'), 'the list offered a reset to a workshop its door keeps failing'); }); if (!s.co.closing && g.what === 'band' && g.why === 'door') { offered++; assert.ok(L.capped(s.co.shops[g.shop]) && g.band !== s.co.shops[g.shop].band && !L.capped({ ...s.co.shops[g.shop], band: g.band }), 'the card named a door that is not the cause, or offered one no better'); } return false; } }).state;
          assert.ok(end.stage > 3, `${name}, run ${r + 1}, ${moment}, workshop ${i + 1} at door ${band}: the handoff never opened (${JSON.stringify(sim.view(end).co?.suggest)})`);
          assert.ok(end.co.shops.every(shop => !L.capped(shop)), 'the line was handed over behind a door that keeps a workshop failing');
        }
        if (offered) doors++;
        cases++;
      }
    }
    assert.ok(tempted >= 5, `the reset rule was hardly tried (${tempted} moments with a sure reset to hand behind a capping door)`);
    assert.ok(cases >= 60 && capped >= 12 && doors >= 12, `too few cases (${cases}; ${capped} with a door that caps a workshop; the card named the door in ${doors})`);
    console.log(`     ${cases} door settings (every door on every workshop, and ±4 on all three; mid-chapter and with the count nearly met): the card-follower and the player who does only what is required hand over from each; in ${doors} the card named the door (${capped} had one that caps a workshop); at ${tempted} moments a reset was to hand behind such a door and the list never offered it`);
  },

  // Keep the original time and return comparisons, then repeat both decisions with late comebacks.
  [CO_DOOR](ctx) {
    for (const [label, sim] of [['stop 0', ctx.sim0], ['as built', ctx.sim]]) {
      const co = companyRuns(sim), m = name => mean(co.stats(name).map(r => r.min)), back = name => mean(co.stats(name).map(r => r.back));
      // A door check to 12 everywhere sends back less than half of what no door check does; adapting it lies between.
      assert.ok(back('sensible-12') < 0.5 * back('no-bands') && back('sensible') < back('no-bands'), `${label}: in 100 back: check to 12 everywhere ${back('sensible-12').toFixed(1)}, adapted ${back('sensible').toFixed(1)}, none ${back('no-bands').toFixed(1)}`);
      const beats = m('sensible') < m('no-bands') && m('sensible') < m('sensible-12');
      console.log(`     ${label}, door check at cost ${sim.company.COST}: adapted ${m('sensible').toFixed(2)} min (${back('sensible').toFixed(1)} in 100 back), none ${m('no-bands').toFixed(2)} (${back('no-bands').toFixed(1)}), 12 everywhere ${m('sensible-12').toFixed(2)} (${back('sensible-12').toFixed(1)})${beats ? '' : ' -- OPEN: adapting does not beat both in minutes'}`);
      const worth = m('sensible') < m('line-wait') && back('sensible') < back('line-wait');
      console.log(`     ${label}, routine samples: with ${m('sensible').toFixed(2)} min (${back('sensible').toFixed(1)} in 100 back), without ${m('line-wait').toFixed(2)} (${back('line-wait').toFixed(1)})${worth ? '' : ' -- OPEN: a routine sample of a healthy workshop does not pay'}`);
    }
    // Cross the two choices on the same sample seeds. All policies get one input every two seconds.
    const co = companyRuns(ctx.sim);
    const result = rows => `${mean(rows.map(r => r.min)).toFixed(2)} min, ${mean(rows.map(r => r.back)).toFixed(1)} back per 100 reported, ${mean(rows.map(r => r.assisted)).toFixed(1)} assisted readings`;
    for (const name of ['sensible', 'no-bands', 'line-wait', 'wait-bare', 'sensible-12']) {
      for (const foreman of [false, true]) {
        const immediate = co.stats(name, 2, co.runs.length, { foreman });
        const late = co.stats(name, 2, co.runs.length, { foreman, lateComebacks: true });
        assert.ok(late.every(r => Number.isFinite(r.min)), `late comebacks: ${name} did not hand over on every seed`);
        assert.notDeepEqual(late, immediate, `late comebacks: ${name} played exactly the immediate runs`);
        console.log(`     ${name}, foreman ${foreman ? 'on' : 'off'} | immediate ${result(immediate)} | one batch later ${result(late)}`);
      }
    }
    for (const foreman of [false, true]) {
      const average = (name, metric) => mean(co.stats(name, 2, co.runs.length, { foreman, lateComebacks: true }).map(run => run[metric]));
      assert.ok(average('sensible-12', 'min') < average('no-bands', 'min'), 'the fixed customer band saved no time over an unchecked door');
      assert.ok(average('sensible-12', 'back') < average('no-bands', 'back'), 'the fixed customer band prevented no returns');
      assert.ok(average('sensible', 'back') < average('line-wait', 'back'), 'routine sampling prevented no returns');
      // Compare manual sampling time with and without the routine. With a trained
      // foreman, even the waiting policy takes automatic readings; its time is reported above.
      if (!foreman) assert.ok(average('sensible', 'min') < average('line-wait', 'min'), 'early hand sampling saved no time');
    }
  },

  [CO_LATE]({ sim }) {
    const L = sim.company;
    const advance = (co, seconds, away = false, foreman = false) => {
      while (seconds > 0) seconds -= L.advance(co, seconds, away, [], foreman);
    };
    const saves = JSON.parse(readFileSync(new URL('./saves-2.3.0.json', import.meta.url))).saves;
    const town = sim.restore(saves['town, three crews'].state);
    const ready = play('sensible', { sim, from: town, until: s => s.stage === 2 && sim.canHandoff(s) }).state;
    assert.equal(ready.stage, 2, 'the saved town did not reach the third handoff');
    const asUsual = sim.act(ready, 'handoff');
    const optedIn = sim.act(ready, 'handoff', undefined, undefined, { lateComebacks: true });
    assert.equal(sim.view(asUsual).co.lateComebacks, false, 'the regular Company handoff changed timing');
    assert.equal(sim.view(optedIn).co.lateComebacks, true, 'the third handoff ignored the chosen return timing');
    const old = sim.advance(sim.restore(saves['company, just handed over'].state), 20, false, { lateComebacks: true });
    assert.deepEqual([old.co.count, ...old.co.shops.map(s => s.back)], [58320, 620, 3740, 860],
      'switching the preference rewrote the immediate rules of a saved chapter');

    const co = L.create(1, 3, true), shop = co.shops[1];
    const [, badShare] = L.shares(shop.centre, shop.spread, shop.eye, 0);
    let rejects = 0;
    for (let n = 0; n < 600 && shop.made < L.BATCH; n++) {
      const was = shop.made;
      advance(co, 1);
      rejects += Math.floor((shop.made - was) * badShare / 1000);
      assert.equal(shop.back, 0, 'a customer return arrived before the following batch finished');
      assert.equal(co.count, 0, 'the Company credited a shipment before its customer reported');
    }
    assert.ok(shop.made >= L.BATCH && rejects > 4000, 'the unchecked workshop never sent a full batch with returns to trace');
    assert.equal(shop.worn, shop.made, 'customer rework wore out the tool before any returns arrived');
    const firstLot = shop.made;
    // Switch partway through the second physical batch. The customer still has the first lot.
    advance(co, 3);
    L.act(co, 'band', 1, 12);
    readHand(L, co, 1, 15);
    L.act(co, 'set', 1);
    assert.equal(shop.centre, 0, 'the test reset did not correct the workshop');
    const waiting = JSON.parse(JSON.stringify(co));
    assert.ok(L.restore(waiting), 'a save with customer returns outstanding was refused');
    const mixed = structuredClone(waiting);
    delete mixed.shops[0].returns;
    assert.equal(L.restore(mixed), false, 'a save missing one workshop’s returns was accepted');
    const damaged = structuredClone(waiting);
    damaged.shops[1].returns.pending.back = -1;
    assert.equal(L.restore(damaged), false, 'a negative customer return was accepted');
    let secondsToReturn = 0;
    while (shop.made < firstLot + L.BATCH) {
      assert.equal(shop.back, 0, 'the earlier batch came back partway through the next batch');
      advance(co, 1);
      assert.ok(++secondsToReturn < 600, 'the second batch never shipped');
    }
    assert.equal(shop.back, rejects, 'the next batch did not deliver exactly the first batch’s returns');
    const reported = co.shops.reduce((sum, sh) => sum + sh.good + sh.back, 0);
    assert.ok(shop.returns.work > 0 && reported > co.count);
    assert.equal(L.account(L.view(co)).made, Math.round(reported / 1000), 'the account denominator omitted reported units while their rework was outstanding');
    assert.equal(shop.proved, false, 'the old shipment was treated as evidence about the corrected workshop');
    assert.equal(L.view(co).shops[1].failure, null, 'the corrected door was blamed for returns shipped under its old setting');
    const resumed = structuredClone(waiting);
    advance(resumed, secondsToReturn);
    assert.deepEqual(resumed, co, 'the saved shipment changed after resuming');
    const madeAtArrival = shop.made;
    const repaymentSeconds = Math.floor(rejects * L.COST / shop.rate);
    assert.ok(repaymentSeconds > 1);
    const wearAtArrival = shop.worn;
    advance(co, repaymentSeconds);
    assert.ok(shop.worn > wearAtArrival, 'working on returned units did not wear the tool');
    assert.equal(shop.made, madeAtArrival, 'the workshop made fresh units while it owed a full second of returned work');
    assert.equal(shop.back, rejects, 'the same customer returns arrived twice');
    advance(co, 2);
    assert.ok(shop.made > madeAtArrival, 'the workshop still stood after paying for every returned unit');

    for (let i = 0; i < L.FOREMAN_READS; i++) { readHand(L, waiting, 0); L.act(waiting, 'leave', 0); }
    const sliced = structuredClone(waiting);
    for (let n = 0; n < 240; n++) advance(sliced, 1, false, true);
    advance(waiting, 240, false, true);
    assert.ok(waiting.shops[0].foreman.reads > 0, 'the clock comparison never exercised the foreman');
    assert.deepEqual(waiting, sliced, 'the clock step size changed customer returns or foreman readings');

    const absent = L.create(3, 2, true);
    // Start from a healthy report. A shift to 8 leaves over 28 of 40 good, but over 4 will return.
    for (const sh of absent.shops) Object.assign(sh, { centre: 0, lg: 39000, lb: 1000 });
    absent.shops[0].centre = 8000;
    const sampled = structuredClone(absent);
    const suggestion = () => L.view(sampled).suggest;
    assert.equal(suggestion().why, 'routine');
    for (let n = 0; n < 3; n++) {
      L.act(sampled, 'pull', suggestion().shop);
      L.act(sampled, 'take', 0);
      L.act(sampled, 'adjust', L.MARK + sampled.at.off);
      L.act(sampled, 'read');
      advance(sampled, 2);
    }
    assert.equal(sampled.shops[0].back, 0, 'a return arrived before the routine readings');
    assert.equal(suggestion().what, 'set', 'the routine readings never exposed the shift');
    L.act(sampled, 'set', suggestion().shop);
    const unchecked = structuredClone(absent);
    advance(unchecked, 126);
    advance(sampled, 120);
    assert.ok(sampled.shops[0].back < unchecked.shops[0].back, 'the early correction did not prevent any subsequent returns');
    const single = structuredClone(absent);
    for (let n = 0; n < 120; n++) advance(single, 1, true);
    advance(absent, 3600, true);
    assert.ok(absent.shops[0].back >= 4000, 'time away never reached the first poor customer report');
    assert.deepEqual(absent, single, 'the unattended line ran past the first actionable return');
    assert.deepEqual(L.view(absent).shops[0].failure, 'back', 'the returned batch never flagged its workshop');
    const held = structuredClone(absent);
    advance(absent, 24 * 3600, true);
    assert.deepEqual(absent, held, 'the line charged more work while waiting for the player');

    const closing = L.create(3, 2, true);
    closing.changes = L.METHODS.length;
    for (const sh of closing.shops) Object.assign(sh, { centre: 0, lg: 39000, lb: 1000 });
    for (let n = 0; n < 120 && closing.shops[0].back === 0; n++) advance(closing, 1);
    assert.ok(closing.shops[0].back >= 100, 'the steady workshop never received its small return');
    assert.ok(L.view(closing).shops.every(row => !row.need), 'the closing test needs healthy workshop reports');
    closing.count = L.GOAL;
    assert.equal(L.view(closing).canHandoff, false, 'the player could hand over while returned units still awaited work');
    for (let n = 0; n < 120 && !L.view(closing).canHandoff; n++) advance(closing, 1);
    assert.ok(L.view(closing).canHandoff, 'a steady line could never hand over once it paid for returns');
    // Reports keep arriving after the count: once offered on a steady line, the handoff stays offered.
    let shut = 0;
    for (let n = 0; n < 300; n++) { advance(closing, 1); if (L.view(closing).steady && !L.view(closing).canHandoff) shut++; }
    assert.equal(shut, 0, `the offered handoff was taken away again for ${shut} s of 300 on a steady line`);
    assert.equal(L.restore(structuredClone(closing)), true, 'a save with the handoff offered does not load');
  },

  [CO_TEACH](ctx) {
    const L = ctx.sim.company, co = L.create(7);
    const skill = shop => L.view(co).shops[shop].foreman ?? {};
    assert.deepEqual([skill(0).count ?? 0, skill(0).rule ?? null], [0, null]);
    readHand(L, co, 0, 0, 1);                         // inaccurate
    L.act(co, 'leave', 0);
    readHand(L, co, 0, 0, 0, 1);                      // stale
    L.act(co, 'leave', 0);
    assert.equal(skill(0).count ?? 0, 0, 'a misread or stale sample taught the foreman');
    readHand(L, co, 0, 1);
    L.act(co, 'set', 0);                              // an unsupported reset spends no teaching credit
    assert.equal(skill(0).count ?? 0, 0, 'an unsupported reset taught the foreman');
    const fresh = L.create(7), proof = shop => L.view(fresh).shops[shop].foreman ?? {};
    for (let i = 1; i <= 3; i++) {
      readHand(L, fresh, 0);
      assert.equal(proof(0).count ?? 0, i - 1, 'a reading alone was accepted as judgment');
      L.act(fresh, 'leave', 0);
      L.act(fresh, 'leave', 0);                        // a second press cannot teach the same read twice
      assert.equal(proof(0).count, i, `correctly leaving a steady workshop after reading ${i} did not count exactly once`);
      assert.equal(proof(0).rule, i === 3 ? 'leave' : null);
    }
    assert.equal(proof(1).rule ?? null, null, 'teaching one workshop unlocked another');
    const reset = L.create(7);
    readHand(L, reset, 1, 17);
    L.act(reset, 'leave', 1);
    assert.equal(L.view(reset).shops[1].foreman?.count ?? 0, 0, 'leaving an unresolved sign taught the foreman');
    readHand(L, reset, 1, 15);
    readHand(L, reset, 1, 13);
    assert.equal(L.view(reset).shops[1].proposal.kind, 'out');
    L.act(reset, 'set', 1);
    assert.deepEqual([L.view(reset).shops[1].foreman.count, L.view(reset).shops[1].foreman.rule], [3, 'out'], 'the confirming readings and reset did not teach the demonstrated rule');
    const saved = JSON.parse(JSON.stringify(reset));
    assert.equal(L.restore(saved), true, 'a trained foreman could not be restored');
    assert.deepEqual(L.view(saved).shops[1].foreman, L.view(reset).shops[1].foreman);
    const legacy = L.create(7);
    legacy.shops[1].reads = [17, 15, 13]; legacy.shops[1].fresh = 3; legacy.shops[1].seen = 3; legacy.readsN = 3;
    assert.equal(L.restore(legacy), true);
    assert.equal(L.view(legacy).shops[1].foreman?.rule ?? null, null, 'a legacy chart was mistaken for proven accuracy and judgment');
  },

  [CO_FOREMAN](ctx) {
    const L = ctx.sim.company, co = L.create(7);
    for (let i = 0; i < 3; i++) { readHand(L, co, 0); L.act(co, 'leave', 0); }
    const starting = structuredClone(co);
    const step = (at, seconds, away = false, enabled = true) => {
      for (let n = seconds; n > 0;) n -= L.advance(at, n, away, [], enabled);
    };
    step(co, 3);
    assert.equal(co.pulls, starting.pulls, 'the foreman read before the four-second wait');
    step(co, 1);
    const manual = structuredClone(starting);
    step(manual, 4, false, false);
    L.act(manual, 'more', 0);
    L.act(manual, 'adjust', 50 + manual.at.off);
    L.act(manual, 'read');
    assert.deepEqual([co.pulls, co.readsN, co.shops[0].reads, co.at, co.tray], [manual.pulls, manual.readsN, manual.shops[0].reads, null, []], 'an automatic sample was not a real pull and exact read of its own workshop');
    assert.equal(L.view(co).shops[0].foreman.reads, 1, 'assisted work was not attributed to the foreman');
    assert.equal(L.view(co).shops[0].foreman.last, 'leave', 'the foreman did not follow the demonstrated leave rule');
    const whole = structuredClone(starting);
    step(whole, 4);
    assert.deepEqual(whole, co, 'splitting the foreman clock changed the result');
    const off = structuredClone(starting);
    step(off, 16, false, false);
    assert.equal(off.readsN, starting.readsN, 'the foreman ignored the off switch');
    Object.assign(off.shops[1], { centre: 0, lg: 39000, lb: 1000, worn: 0 });
    const sent = off.count;
    step(off, 16, true);
    assert.ok(off.count > sent, 'the away case did not exercise a running line');
    assert.equal(off.readsN, starting.readsN, 'the foreman took samples while away');
    L.act(off, 'more', 1);
    const at = structuredClone(off.at);
    step(off, 16);
    assert.deepEqual(off.at, at, 'the foreman displaced the player’s sample');
    assert.equal(off.readsN, starting.readsN);
    const full = structuredClone(starting);
    for (let i = 0; i < 3; i++) L.act(full, 'pull', 1);
    const tray = structuredClone(full.tray);
    step(full, 16);
    assert.deepEqual(full.tray, tray, 'the foreman displaced a sample from a full tray');
    assert.equal(full.readsN, starting.readsN);
    const sign = structuredClone(starting);
    Object.assign(sign.shops[0], { reads: [19, 17, 15], fresh: 3 });
    step(sign, 16);
    assert.equal(sign.readsN, starting.readsN, 'the foreman kept reading over a reset decision');
    assert.equal(sign.sets, starting.sets, 'the foreman reset without asking');
    assert.ok(L.view(sign, true).todo.some(item => item.shop === 0 && item.what === 'set'), 'the player lost the reset decision');
    L.act(sign, 'leave', 0);
    assert.ok(!L.view(sign, true).todo.some(item => item.shop === 0 && item.what === 'set'), 'Leave did not make room for a fresh reading');
    step(sign, 4);
    assert.equal(sign.readsN, starting.readsN + 1, 'the foreman could not check again after the player chose Leave');
    assert.equal(sign.sets, starting.sets, 'Leave reset the workshop');
    const door = structuredClone(starting);
    L.act(door, 'band', 0, 4);
    step(door, 90);
    assert.equal(door.readsN, starting.readsN, 'the foreman kept reading before a necessary door decision');
    assert.equal(door.shops[0].band, 4, 'the foreman changed a check without asking');
    assert.ok(L.view(door, true).todo.some(item => item.shop === 0 && item.what === 'band'), 'the player lost the check decision');
  },

  [CO_POLICY](ctx) {
    const L = ctx.sim.company, start = L.create(7);
    for (let i = 0; i < 3; i++) { readHand(L, start, 0); L.act(start, 'leave', 0); }
    const step = (at, seconds) => { for (let n = seconds; n > 0;) n -= L.advance(at, n, false, [], true); };
    const leave = structuredClone(start);
    step(leave, 4);
    assert.equal(L.view(leave, true).shops[0].foreman.last, 'leave');
    step(leave, 12);
    assert.equal(leave.shops[0].foreman.reads, 1, 'the Leave rule kept sampling after deciding to leave a steady workshop');
    assert.equal(L.view(leave, true).shops[0].foreman.status, 'watching');
    const count = structuredClone(start);
    count.shops[0].foreman.rule = 'count';
    step(count, 12);
    assert.equal(count.shops[0].foreman.reads, 0, 'the Count rule sampled before delivery counts gave cause');
    count.shops[0].lb = 6000;
    step(count, 4);
    assert.equal(count.shops[0].foreman.reads, 1, 'the Count rule did not follow up when 6 in 40 came back');
    const run = structuredClone(start);
    run.shops[0].foreman.rule = 'out';
    run.shops[2].foreman = { ...run.shops[0].foreman, rule: 'run' };
    run.shops[2].reads = [2, 3, 4, 2]; run.shops[2].fresh = 4; run.shops[2].seen = 4;
    step(run, 4);
    assert.deepEqual(run.shops.map(s => s.foreman?.reads ?? 0), [0, 0, 1], 'the Run rule did not follow up four same-side dots before a routine sample');
    const out = structuredClone(start);
    Object.assign(out.shops[0], { reads: [19], fresh: 1, seen: 4 });
    out.shops[0].foreman.rule = 'out';
    out.shops[2].foreman = { ...out.shops[0].foreman, rule: 'run' };
    out.shops[2].lb = 6000;
    step(out, 4);
    assert.deepEqual(out.shops.map(s => s.foreman?.reads ?? 0), [1, 0, 0], 'the Out rule did not collect its next confirming dot first');
  },

  // The save shape grew in the second fix round of 2.3.0 (co.spare, shop.proved; a verdict is now { was }).
  // Saves written by the first build of 2.3.0 load, and play on.
  [CO_SAVE](ctx) {
    const sim = ctx.sim;
    const first = JSON.parse(readFileSync(new URL('./saves-2.3.0-first.json', import.meta.url), 'utf8')).saves;
    let lines = 0;
    for (const [name, save] of Object.entries(first)) {
      const before = JSON.parse(JSON.stringify(save.state));
      const state = sim.restore(JSON.parse(JSON.stringify(save.state)));
      assert.ok(state, `${name}: a save from the first build of 2.3.0 does not load`);
      if (!state.co) continue;
      lines++;
      assert.ok(before.co.spare === undefined && before.co.shops.every(shop => shop.proved === undefined), `${name}: the fixture is not in the first build's shape`);
      assert.ok(state.co.spare === 0 && state.co.shops.every(shop => shop.proved === true && (shop.judge === null || Object.keys(shop.judge).join() === 'was')), `${name}: the new fields were not filled in`);
      for (const key of ['changes', 'pulls', 'sets', 'readsN', 'tray', 'at']) assert.deepEqual(state.co[key], before.co[key], `${name}: ${key} changed on the way in`);
      // The first build's order was longer: a count over today's goal is the goal met, and nothing less.
      assert.equal(state.co.count, Math.min(before.co.count, sim.company.GOAL), `${name}: the count changed on the way in`);
      assert.deepEqual(state.co.shops.map(shop => [shop.centre, shop.band, shop.reads, shop.good, shop.back, shop.made, shop.epoch]), before.co.shops.map(shop => [shop.centre, shop.band, shop.reads, shop.good, shop.back, shop.made, shop.epoch]), `${name}: a workshop changed on the way in`);
      const on = sim.advance(state, 30);
      assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(on))), on, `${name}: thirty seconds on, the run cannot be saved and loaded`);
    }
    // A save in the first build's shape with nonsense in the new fields is refused, not repaired.
    const bad = JSON.parse(JSON.stringify(first['company, a sample on the tray'].state));
    bad.co.spare = 5; bad.co.sets = 1;
    assert.equal(sim.restore(bad), null, 'more needless resets than resets was accepted');
    assert.ok(lines >= 10, `too few Company saves from the first build (${lines})`);
    console.log(`     ${lines} Company saves written by the first build of 2.3.0 load with the new fields filled in, and play on`);
  },

  [CO_LOAD](ctx) {
    const sim = ctx.sim, L = sim.company, { load, SAVE, KEPT } = ctx.save, co = companyRuns(sim);
    // The rate view can stay finite even for a bad rate. Pin the existing restore limits directly.
    for (const rate of [199, 200, 5000, 5001]) {
      const state = structuredClone(co.starts[0]);
      state.co.shops[0].rate = rate;
      assert.equal(Boolean(sim.restore(state)), rate >= 200 && rate <= 5000, `restore has changed its acceptance of a workshop rate of ${rate}`);
    }
    const disk = init => { const m = new Map(Object.entries(init)); return { raw: key => m.get(key) ?? null, put: (key, text) => { m.set(key, text); return true; }, m }; };
    const spots = [];
    co.runs.slice(0, 4).forEach(from => { let k = 0; play('sensible', { sim, from, pace: 2, maxSeconds: 1500, until: s => { if (s.stage > 3) return true; if (k++ % 23 === 0 && spots.length < 60) spots.push(s); return false; } }); });
    for (const s of spots.slice(0, 12)) spots.push(sim.advance(s, 3600, true));
    const GARBAGE = [NaN, null, -1, 0.5, 'x', '3', true, false, 0, 1, 7, 1e300, 2 ** 53, [], {}, { was: 3 }, { left: 1 }, undefined];
    const finite = (x, path = '$') => { if (typeof x === 'number' && !Number.isFinite(x)) return path; if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { const bad = finite(v, path + '.' + k); if (bad) return bad; } return ''; };
    let tried = 0, read = 0, kept = 0;
    spots.forEach((spot, n) => {
      const keys = [...Object.keys(spot.co).map(k => ['co', k]), ...Object.keys(spot.co.shops[0]).map(k => ['shop', k])];
      for (const [where, key] of keys) for (const value of GARBAGE) {
        if ((tried++ + n) % 3) continue;      // a third of them: every field and value is met many times over the spots
        const d = JSON.parse(JSON.stringify(spot));
        (where === 'co' ? d.co : d.co.shops[n % d.co.shops.length])[key] = value;
        const tag = `${where}.${key} = ${JSON.stringify(value) ?? 'undefined'}`;
        // The rules themselves say no without throwing (the page's guard is a second line, checked below).
        let state;
        assert.doesNotThrow(() => { state = sim.restore(JSON.parse(JSON.stringify(d))); }, `${tag}: restore throws`);
        const text = JSON.stringify({ state: d, at: 5, revision: 1, theme: 'lamp' }), store = disk({ [SAVE]: text });
        const got = load(store, sim);
        if (!state) { kept++; assert.ok(got.kind === 'blocked' && store.m.get(KEPT) === text && store.m.get(SAVE) === text, `${tag}: an unreadable save was not kept aside untouched`); continue; }
        read++;
        assert.equal(got.kind, 'run', `${tag}: restore reads it and load does not`);
        // What loads can be shown, played, left for ten years and saved again, with no number that is not one.
        let on = sim.advance(got.state, 5);
        sim.view(on);
        on = sim.advance(on, 10 * 365 * 86400, true);
        on = play('line-cold', { sim, from: on, pace: 2, maxSeconds: 60 }).state;
        const v = sim.view(on);
        assert.equal(finite(on) || finite(v.co ?? {}), '', `${tag}: a number that is not one after loading`);
        assert.ok(sim.restore(JSON.parse(JSON.stringify(on))), `${tag}: played on, it cannot be saved and loaded`);
      }
    });
    // A rule that throws on a save is an unreadable save, for the v3 key and for the older ones.
    const boom = { restore() { throw new Error('boom'); }, migrate() { throw new Error('boom'); } };
    for (const key of [SAVE, ctx.save.V2, ctx.save.OLD]) {
      const store = disk({ [key]: '{"state":{},"at":1}' });
      let got;
      assert.doesNotThrow(() => { got = load(store, boom); }, `a rule that throws on the ${key} save stops the page`);
      assert.equal(got.kind, key === ctx.save.OLD ? 'new' : 'blocked');
      if (key !== ctx.save.OLD) assert.equal(store.m.get(KEPT), '{"state":{},"at":1}');
    }
    assert.ok(read >= 150 && kept >= 1500, `too few saves tried (${read} read, ${kept} kept aside)`);
    console.log(`     ${read + kept} v3 saves with one field spoiled: none throws; ${kept} are kept aside and the page starts; ${read} load, show, play on and save again`);
  },

  'the Company joins the frozen chapters: from its handoff the scripted player reaches the ending on 20 seeds'(ctx) {
    const sim = ctx.sim;
    let ends = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const at = play('sensible', { sim, seed, until: s => s.stage > 3 }).state;
      assert.ok(at.stage === 4 && at.late && at.co.count === line.GOAL && at.marks[4] === at.t, `seed ${seed}: the Company did not hand over`);
      assert.ok(old.restore(JSON.parse(JSON.stringify(at.late))), `seed ${seed}: the frozen rules refuse the state the Company hands them`);
      assert.deepEqual(sim.restore(JSON.parse(JSON.stringify(at))), at, `seed ${seed}: the handed-over run cannot be saved and loaded`);
      assert.equal(at.late.completed[3], 3);
      const { state } = play('sensible', { sim, from: at, maxSeconds: 2 * HOUR });
      assert.ok(state.done && state.stage === 6 && state.late.worlds === 3 && state.late.ledger.length === 7, `seed ${seed}: no ending after the Company (chapter ${state.stage + 1})`);
      ends++;
    }
    console.log(`     ${ends} of 20 seeds reach the ending from the Company's handoff`);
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
  'co-handoff-wrong-timing': { check: CO_TIMING_PAGE, file: './main.js', from: "return co.shops[0].returns ? 'nextBatch' : 'immediate';", to: "return 'immediate';" },
  'co-late-handoff-flickers': { check: CO_LATE, file: './company.js', from: 'const rework = !co.cleared && shops', to: 'const rework = shops' },
  'co-late-returns-cost-nothing': { check: CO_LATE, file: './company.js', from: 'r.work = COST * p.back;', to: 'r.work = 0;' },
  'co-late-account-counts-goal': { check: CO_LATE, file: './company.js', from: 'co.shops[0].returns ? good + back : co.count', to: 'co.count' },
  'co-handoff-ignores-choice': { check: CO_LATE, from: 'company.create(s.seed, 3, prefs?.lateComebacks === true)', to: 'company.create(s.seed)' },
  'nw-roads-free': { check: NW_PACE, file: './network.js', from: 'for (const far of roads.values()) seconds += 2 * far;', to: 'for (const far of roads.values()) seconds = Math.max(seconds, 2 * far);' },
  'nw-idle-delivers': { check: NW_PACE, file: './network.js', from: "    if (--br.next > 0) return;\n", to: "    if (br.wait > 0) { br.wait--; nw.count = Math.min(GOAL, nw.count + 1); }\n    if (--br.next > 0) return;\n" },
  'nw-one-trip-cheap': { check: NW_PACE, file: './network.js', from: 'export const STOP = 1; ', to: 'export const STOP = -4; ' },
  'nw-card-worst': { check: NW_COLD, file: './network.js', from: 'if (!best || tr.crates * best.seconds > best.crates * tr.seconds)', to: 'if (!best || tr.crates * best.seconds < best.crates * tr.seconds)' },
  'nw-silent': { check: NW_COLD, from: "if (!away && !s.nw.told && s.nw.trips === 0 && first <= ticks) {", to: "if (false) {" },
  'nw-slices': { check: NW_AWAY, file: './network.js', from: 'for (let k = 0; k < ticks; k++) {', to: 'for (let k = 0; k < ticks + (ticks > 5 ? 1 : 0); k++) {' },
  'nw-books-unbounded': { check: NW_AWAY, file: './network.js', from: 'if (br.wait + LIST[b].size > BOOK) { br.full++; return; }', to: '' },
  'nw-old-progress-lost': { check: NW_SAVES, from: 's.nw.on = prefs?.round1 !== true && s.late.completed[4] === 0 && !s.late.order;', to: 's.nw.on = prefs?.round1 !== true;' },
  'nw-rollback-refused': { check: NW_SAVES, from: "data.t - data.nwT >= 1000) data.nwT = data.t;", to: "data.t - data.nwT >= 1000) return null;" },
  'nw-stamped-on-load': { check: NW_SAVES, from: "  data = { co: null, coT: 0, nw: null, nwT: 0, ...upgrade(data), v: 3 };", to: "  data = { co: null, coT: 0, nw: null, nwT: 0, ...upgrade(data), v: 3 };\n  if (data.stage === 4 && !data.nw && data.late) { data.nw = network.create(data.seed); data.nwT = data.t; }" },
  'nw-pref-ignored': { check: NW_RULES, from: 's.nw.on = prefs?.round1 !== true && ', to: 's.nw.on = ' },
  'nw-order-not-landed': { check: NW_RULES, from: '  if (L.order) {\n    for (const [key, n] of Object.entries(L.order.gain)) L[key] += n;', to: '  if (false) {\n    for (const [key, n] of Object.entries(L.order.gain)) L[key] += n;' },
  'nw-too-rich': { check: NW_RULES, from: 'L.freight += 3 * pooled;', to: 'L.freight += 30 * pooled;' },
  'nw-switch-resets': { check: NW_RULES, from: "if (s.nw.on !== on) { s.nw.on = on;", to: "if (s.nw.on !== on) { if (on) s.nw = network.create(s.seed); s.nw.on = on;" },
  'nw-page-no-variant': { check: NW_PAGE, file: './main.js', from: "previous.stage === 4 && previous.nw ? { stage: state.stage, rules5: previous.nw.on ? 'roads' : 'round1' } : { stage: state.stage }", to: "{ stage: state.stage }" },
  'nw-page-no-option': { check: NW_PAGE, file: './main.js', from: "'chapter5', 'comebackTiming'], onChange", to: "'comebackTiming'], onChange" },
  'r6-grow-unearned': { check: GROW_LADDER, from: 'h.manualBuys >= SHOP_PRACTICE', to: 'h.manualBuys >= 0' },
  'r6-buy-default': { check: GROW_LADDER, from: 'preferences?.autoBuy === true', to: 'preferences?.autoBuy !== false' },
  'r6-buy-ignores-hand-income': { check: GROW_LADDER, from: 's.salvage > state.salvage && autoBuyEnabled(s, prefs)', to: 'false' },
  'r6-jo-unearned': { check: DISPATCH_LADDER, from: 'h.manualSends >= SEND_PRACTICE', to: 'h.manualSends >= 0' },
  'r6-jo-ignores-off': { check: DISPATCH_LADDER, from: 'prefs?.dispatcher !== false', to: 'true' },
  'r6-no-send-in-away-note': { check: DISPATCH_LADDER, from: "    else if (crewState.includes('idle')) waiting.push('send');", to: '' },
  'r6-legacy-purchase-lost': { check: OLD_HELPERS, from: 'legacySuggestion: (purchases > 0 ||', to: 'legacySuggestion: (false ||' },
  'r6-legacy-dispatch-lost': { check: OLD_HELPERS, from: 'natural(data.stage) && data.stage >= 2 && legacy', to: 'false' },
  'r6-paid-suggestion-lost': { check: OLD_HELPERS, from: ' || h.suggestedBuys > 0', to: '' },
  'foreman-two-reads': { check: CO_TEACH, file: './company.js', from: 'export const FOREMAN_READS = 3;', to: 'export const FOREMAN_READS = 2;' },
  'foreman-imprecise-read': { check: CO_TEACH, file: './company.js', from: 'if (!assisted && miss === 0) trainRead(from);\n      if (!assisted && miss !== 0) discardProof(from);', to: 'if (!assisted) trainRead(from);' },
  'foreman-trust-any-reset': { check: CO_TEACH, file: './company.js', from: 'if (offered && !capped(shop)) teach(shop, plan.kind);', to: 'teach(shop, plan.kind);' },
  'foreman-no-cadence': { check: CO_FOREMAN, file: './company.js', from: 'const FOREMAN_INTERVAL = 4;', to: 'const FOREMAN_INTERVAL = 1;' },
  'foreman-while-away': { check: CO_FOREMAN, file: './company.js', from: 'if (!away && foremanEnabled && working.some(learned))', to: 'if (foremanEnabled && working.some(learned))' },
  'foreman-reads-past-reset': { check: CO_FOREMAN, file: './company.js', from: 'if (confirmed(plan) && !leftRunning(shop)) return false;', to: 'if (false) return false;' },
  'foreman-ignores-leave': { check: CO_FOREMAN, file: './company.js', from: 'shop.foreman.leaveSeen = shop.seen;', to: 'shop.foreman.leaveSeen = undefined;' },
  'foreman-ignores-count-policy': { check: CO_POLICY, file: './company.js', from: "if (f.rule === 'count') return true;", to: "if (f.rule === 'count') return false;" },
  'foreman-ignores-leave-policy': { check: CO_POLICY, file: './company.js', from: "return f.rule === 'leave' && f.last === 'leave' && row.steady;", to: 'return false;' },
  'foreman-ignores-run-policy': { check: CO_POLICY, file: './company.js', from: "if (shop.foreman.rule === 'run' && oneSide(shop)) return 2;", to: 'if (false) return 2;' },
  'foreman-ignores-out-policy': { check: CO_POLICY, file: './company.js', from: "if (shop.foreman.rule === 'out' && row.proposal?.kind === 'out' && !row.proposal.sure) return 0;", to: 'if (false) return 0;' },
  'story-page-lost': { check: R6_STORY_SAVE, file: './sim.js', from: "if (action === 'story-next' || action === 'story-skip') return turnStory(state, action);", to: "if (action === 'story-next' || action === 'story-skip') return state;" },
  'chapter-best-lost': { check: R6_CHAPTER_STATS, file: './sim.js', from: '  row.best = Math.max(row.best, quality);', to: '  row.best = 0;' },
  'rough-keeps-streak': { check: R6_MASTERY, file: './sim.js', from: '  journey.streak = quality === 100 ? journey.streak + 1 : 0;', to: '  journey.streak = quality === 100 ? journey.streak + 1 : journey.streak;' },
  'miss-buffers-test': { check: R6_WAIT, file: './sim.js', from: "queue: b.phase === 'hold' && b.src !== 'guide'", to: 'queue: true' },
  'story-no-chapter-results': { check: STORY_CARDS, file: './story.js', from: 'const statsLine = stats && details(stats, t, locale);', to: 'const statsLine = undefined;' },
  'story-progress-counts-queued': { check: STORY_GOALS, file: './story.js', from: 'value = s.late.completed[s.stage];', to: 'value = s.late.completed[s.stage] + 1;' },
  'r5-badge-gauge': { check: R5_BADGE, file: './company.js', from: "n: tab === 'bench' ? v.tray.length :", to: "n: tab === 'bench' ? v.tray.length + (v.at ? 1 : 0) :" },
  'r5-tray-compacts': { check: R5_SLOTS, file: './main.js', from: 'slots.indexOf(slot)', to: 'slot' },
  'r5-count-redraw': { check: R5_REDRAW, file: './main.js', from: 'JSON.stringify(lineTable(v.co, coShown))', to: '(t => t && t.key + t.first + t.plan.shift + t.plan.n)(lineTable(v.co, coShown))' },
  'r5-lit-freezes': { check: R5_LIT, file: './main.js', from: "  $('chipLit').hidden = Boolean(late);\n  if (!late) put('hudLit', v.done + '/' + v.total);", to: "  put('hudLit', late ? String(litAll(s)) : v.done + '/' + v.total);" },
  'r5-badge-unexplained': { check: R5_BADGE_WORDS, file: './main.js', from: "put('coLineNote', t(said4.card.optional ? 'coOptionalBadge' : 'coPriority'));", to: "put('coLineNote', '');" },
  'r5-uncertainty-unexplained': { check: R5_UNCERTAINTY, file: './main.js', from: "t('coUncertainty', on.vars)", to: "''" },
  'r5-hollow-unexplained': { check: R5_HOLLOW, file: './main.js', from: "shop.fresh < shop.reads.length ? ' ' + t('coHollow') : ''", to: "''" },
  'r5-inez-unidentified': { check: R5_INEZ, file: './growth.js', from: "Inez is the town’s order clerk.", to: "Inez will book the customers from here." },
  'co-jo-repeats-after-pull': { check: CO_JO_AFTER, from: "      else if (action !== 'adjust' && !s.co.closing) say(s, 'start');\n", to: '' },
  'co-jo-repeats-old-advice': { check: CO_JO_AFTER, file: './company.js', from: "(said.k !== 'coFirst' || (first.what === 'pull' && first.shop === shop)) &&", to: '' },
  'co-card-door-off-row': { check: CO_ROW_DOOR, file: './company.js', from: 'const offer = list.find(item => item.shop === i && item.what === \'band\')?.band;', to: 'const offer = undefined;' },
  'co-jo-reads-scatter-over-failure': { check: CO_SHARED_VERDICT, file: './company.js', from: ' && readFits(v, said, who)', to: '' },
  'co-footer-always-back': { check: CO_FOOTER, file: './company.js', from: "if (failure) return t(failure === 'thin' ? 'coGoalThin' : 'coGoalBack', vars);", to: "if (failure) return t('coGoalBack', vars);" },
  'co-sign-before-failure': { check: CO_FAIL_FIRST, file: './company.js', from: 'shops[i].failure && (room > 0 || sure(i) || capped(i) || live.includes(i))', to: 'false' },
  'co-more-ignores-waiting': { check: CO_MORE_WAITING, file: './company.js', from: 'if (waiting < 0) act(co, \'pull\', a);', to: "act(co, 'pull', a);" },
  'co-take-ignores-slot': { check: CO_MORE_WAITING, file: './company.js', from: 'if (b !== undefined) {', to: 'if (false) {' },
  'co-count-ignores-next-action': { check: CO_COUNT_ITEM, file: './company.js', from: 'const next = view(co).todo[0];', to: 'const next = { shop: co.shops.findIndex(shop => need(shop)), optional: false };' },
  'co-short-goal': { check: CO_PACE, file: './company.js', from: 'export const GOAL = 1_600_000;', to: 'export const GOAL = 1_000_000;' },
  'co-handoff-on-count': { check: CO_PACE, file: './company.js', from: 'canHandoff: done && line && !rework,', to: 'canHandoff: done,' },
  'co-jo-names-none': { check: CO_PACE, file: './company.js', from: "said.push(next?.shop >= 0 ?", to: "said.push(false ?" },
  'co-helped-while-failing': { check: CO_SIGNS, file: './company.js', from: "said.push([now <= was - 2 ? 'coHurt' : !fine ? 'coShort' :", to: "said.push([now <= was - 2 ? 'coHurt' : false ? 'coShort' :" },
  'co-helped-over-forty': { check: CO_SIGNS, file: './company.js', from: "const now = Math.round(40 * shop.lg / batch), was = shop.judge.was;", to: "const now = Math.round(shop.lg / 1000), was = shop.judge.was;" },
  'co-account-skipped': { check: CO_END, from: "    if (!s.co.closing) { s.co.closing = true; return; }\n", to: '' },
  'co-account-line-runs': { check: CO_END, file: './company.js', from: "  if (co.closing) return ticks;          // the account", to: "  if (false) return ticks;          // the account" },
  'co-account-presses': { check: CO_END, file: './company.js', from: "  if (co.closing) return null;          // the account", to: "  if (false) return null;          // the account" },
  'co-account-locks-a-line': { check: CO_END, file: './company.js', from: "if (co.closing && !view(co).canHandoff) co.closing = false;", to: "" },
  'co-account-not-saved': { check: CO_END, file: './company.js', from: "if (typeof co.closing !== 'boolean') co.closing = false;", to: "co.closing = false;" },
  'co-closing-junk-refused': { check: CO_END, file: './company.js', from: "if (typeof co.closing !== 'boolean') co.closing = false;", to: "if (co.closing === undefined) co.closing = false;" },
  'co-counter-uncapped': { check: CO_END, file: './company.js', from: "const tally = n => natural(n) && n <= 1e15;", to: "const tally = n => natural(n);" },
  'co-spare-always': { check: CO_END, file: './company.js', from: "if (!offered && 40 * back < LEVEL * made", to: "if (40 * back < LEVEL * made" },
  'co-spare-never': { check: CO_END, file: './company.js', from: "if (!offered && 40 * back < LEVEL * made", to: "if (false && 40 * back < LEVEL * made" },
  'co-spare-of-failing': { check: CO_END, file: './company.js', from: "if (!offered && 40 * back < LEVEL * made && 40 * good >= FLOOR * made) co.spare++;", to: "if (!offered) co.spare++;" },
  'co-account-praises-spare': { check: CO_END, file: './company.js', from: "const jo = a.spare > 0 ? 'spare' :", to: "const jo = a.sets > 0 && 2 * a.spare >= a.sets ? 'spare' :" },
  'co-read-keeps-hold': { check: CO_RULES, file: './company.js', from: "from.held = true; from.away = false;", to: "from.held = true;" },
  'co-reset-keeps-hold': { check: CO_RULES, file: './company.js', from: "shop.fresh = 0; shop.held = true; shop.away = false; shop.stop = STOP;", to: "shop.fresh = 0; shop.held = true; shop.stop = STOP;" },
  'co-wear-after-count': { check: CO_RULES, file: './company.js', from: "const wears = (shop, open) => open && Math.abs(shop.centre) < CAP;", to: "const wears = (shop, open) => Math.abs(shop.centre) < CAP;" },
  'co-note-made-nothing': { check: CO_RULES, from: "made: after.co && !after.late && before.co ? Math.floor(after.co.count / 1000)", to: "made: after.co && !after.late && before.co && false ? Math.floor(after.co.count / 1000)" },
  'co-door-never-offered': { check: CO_CARD, file: './company.js', from: "if (capped(i)) list.push(item('band',", to: "if (false) list.push(item('band'," },
  'co-door-reset-first': { check: CO_CARD, file: './company.js', from: "shops[i].proposal.shift !== 0 && !capped(i);", to: "shops[i].proposal.shift !== 0;" },
  'co-door-offers-itself': { check: CO_CARD, file: './company.js', from: "const looser = shop => DOORS.slice(DOORS.indexOf(shop.band) + 1).find(", to: "const looser = shop => [shop.band].find(" },
  'co-helped-by-one': { check: CO_SIGNS, file: './company.js', from: "now >= was + 2 ? 'coHelped' : 'coSame',", to: "now > was ? 'coHelped' : 'coSame'," },
  'co-no-suggestion': { check: CO_FIRST, file: './company.js', from: "  if (on < 0 && room > 0) list.push(item('pull', ids.sort(", to: "  if (false) list.push(item('pull', ids.sort(" },
  'co-first-forty-unflagged': { check: CO_FIRST, file: './company.js', from: "if (!shop.proved) return !shop.returns && n(shop.bb) >= LEVEL ? 'back' : null;", to: "if (!shop.proved) return null;" },
  'co-proving-waits': { check: CO_FIRST, file: './company.js', from: "if (on >= 0 && room > 0) list.push(item('pull', on, 'proving', { optional: true }));", to: "if (false) list.push(item('pull', on, 'proving', { optional: true }));" },
  'co-away-runs': { check: CO_AWAY, file: './company.js', from: "step(shop, shop.wear); if (away) shop.away = true; }", to: "step(shop, shop.wear); }" },
  'co-away-never-holds': { check: CO_AWAY, file: './company.js', from: '    if (away && (!open || working.some(shop => need(shop)))) return ticks;\n', to: '    if (away && !open) return ticks;\n' },
  'co-away-stands': { check: CO_AWAY, file: './company.js', from: '    if (away && (!open || working.some(shop => need(shop)))) return ticks;\n', to: '    if (away) return ticks;\n' },
  'co-away-hold-unnamed': { check: CO_AWAY, file: './sim.js', from: 'company.need(shop) && !company.need(before.co.shops[i])) : -1,', to: 'false) : -1,' },
  'co-view-foresees': { check: CO_TRUE, file: './company.js', from: 'rate: shop.stop > 0 ? 0 : shop.proved ? run : now, run,', to: 'rate: shop.stop > 0 ? 0 : second(shop)[1], run,' },
  'co-button-lies': { check: CO_TRUE, file: './company.js', from: 'const [m, g, q] = second(shop, band, guess); return', to: 'const [m, g, q] = second(shop, band, 0); return' },
  'r5-rate-in-progress': { check: 'R5 B1 completed-batch rate', file: './company.js', from: 'rate: shops.reduce((sum, shop) => sum + shop.run, 0)', to: 'rate: shops.reduce((sum, shop) => sum + shop.rate, 0)' },
  'r5-rate-no-window': { check: 'R5 B1 completed-batch rate', file: './growth.js', from: '{rate} good/s (last 40 each)', to: '{rate}/s' },
  'r5-singular-dots': { check: 'R5 B2 singular and plural dots', file: './growth.js', from: 'Its {k} dot lies', to: 'Its {k} dots lie' },
  'r5-turkish-plural-dots': { check: 'R5 B2 singular and plural dots', file: './growth.js', from: '{k} nokta {at} konumunda', to: '{k} noktalar {at} konumunda' },
  'r5-before-from-forecast': { check: 'R5 B3 before count agrees with last batch', file: './company.js', from: 'Math.min(40, batchGood(shop))', to: 'Math.round(40 * good / made)' },
  'r5-no-account-comparison': { check: 'R5 C account comparison', file: './growth.js', from: 'Your line: about {per} in 100 came back. A careful line: about {careful} in 100.', to: '' },
  'co-button-forgets-the-look': { check: CO_TRUE, file: './company.js', from: 'return { band, rate: g, back: per100(g, q),', to: 'return { band, rate: band ? Math.floor(g * 1.15) : g, back: per100(g, q),' },
  'co-button-other-unit': { check: CO_TRUE, file: './company.js', from: 'of40: m > 0 ? Math.round(40 * q / m) : 0', to: 'of40: per100(g, q)' },
  'co-band-keeps-counts': { check: CO_TRUE, file: './company.js', from: "      newStandard(shop);\n      return [b ? 'coBand'", to: "      return [b ? 'coBand'" },
  'co-reset-by-zero': { check: CO_TRAY, file: './company.js', from: 'if (!plan || plan.shift === 0) return null;', to: 'if (!plan) return null;' },
  'co-sign-stands-unread': { check: CO_TRAY, file: './company.js', from: "if (after && before && !miss) return ['coReadSign'", to: "if (after && !miss) return ['coReadSign'" },
  'co-strip-ignores-signs': { check: CO_TRAY, file: './company.js', from: "for (const i of group) if (sure(i)) list.push(item('set', i, shops[i].sign));", to: "for (const i of group) if (false) list.push(item('set', i, shops[i].sign));" },
  'co-card-miswords-calm': { check: CO_TRAY, file: './company.js', from: "'routine', { optional: true }));", to: "'back', { optional: true }));" },
  'co-run-of-four': { check: CO_TRAY, file: './company.js', from: 'export const RUN = 5; ', to: 'export const RUN = 4; ' },
  'co-badge-counts-signs': { check: CO_VOICES, file: './company.js', from: "const tab = tabOf(first);", to: "const tab = rows.some(Boolean) ? 'work' : tabOf(first);" },
  'co-jo-last-mentioned': { check: CO_VOICES, file: './company.js', from: "const heard = said && said.k.startsWith('co') && (", to: "const heard = said && said.k.startsWith('co') && (true || " },
  'co-jo-ignores-screen': { check: CO_VOICES, file: './company.js', from: ": { event: false, item: first } };", to: ": { event: false, item: v.todo.find(item => item.shop === on) ?? first } };" },
  'co-tray-hides-handoff': { check: CO_VOICES, file: './company.js', from: "  if (done && line) return [{ what: 'handoff',", to: "  if (done && line && !co.at && !co.tray.length) return [{ what: 'handoff'," },
  'co-card-own-rule': { check: CO_VOICES, file: './company.js', from: "if (live.includes(i) && !sure(i)) list.push(item('take', i, 'tray'));", to: "if (false) list.push(item('take', i, 'tray'));" },
  'co-row-own-rule': { check: CO_VOICES, file: './company.js', from: 'need: need(shop), steady: steady(shop),', to: "need: sign(shop) ? 'sign' : null, steady: steady(shop)," },
  'co-page-own-card': { check: CO_VOICES, file: './main.js', from: "put('suggestName', said4.card.name);", to: "put('suggestName', co.suggest.what);" },
  'co-table-drawn-once': { check: CO_VOICES, file: './main.js', from: "JSON.stringify(lineTable(v.co, coShown))", to: "''" },
  'co-dot-picked': { check: CO_VOICES, file: './growth.js', from: "One dot that far out can be chance.", to: "That dot was picked for being far out." },
  'co-hold-names-a-sign': { check: CO_VOICES, file: './growth.js', from: "awayHold: 'Jo stopped the line at {Shop} {n}, and it waits for you to read it.',", to: "awayHold: '{Shop} {n} showed a first sign, and the line waits for you to read it.'," },
  'co-rows-own-answer': { check: CO_VOICES, file: './company.js', from: "const rows = v.shops.map((shop, i) => v.todo.find(item => item.shop === i && item.need)?.need ?? null);", to: "const rows = v.shops.map(shop => (shop.sign ? 'sign' : null));" },
  'co-card-words-jo-apart': { check: CO_VOICES, file: './company.js', from: "jo = got.jo.event ? null : worded(v, got.jo.item, t, rate);", to: "jo = got.jo.event ? null : worded(v, v.todo.find(one => one.what === 'pull') ?? got.jo.item, t, rate);" },
  'co-routine-says-nothing': { check: CO_VOICES, file: './growth.js', from: "coDo_routine: 'Optional: routine sample, {Shop} {n}',", to: "coDo_routine: 'Nothing needs you'," },
  'co-level-unstated': { check: CO_VOICES, file: './growth.js', from: "coFlag_back: 'failing: {level}+ back',", to: "coFlag_back: 'failing'," },
  'co-optional-unsaid': { check: CO_VOICES, file: './growth.js', from: "coDo_better: 'Optional: {Shop} {n}, door check {to}',", to: "coDo_better: '{Shop} {n}: door check {to}'," },
  'co-table-own-answer': { check: CO_VOICES, file: './company.js', from: "item?.what === 'band' ? 'door' : item || wait || sh.need ? 'more' : 'leave';", to: "item?.what === 'band' ? 'door' : wait ? 'more' : 'leave';" },
  'co-failing-reads-no-sign': { check: CO_VOICES, file: './company.js', from: "failing ? (failing === 'thin' ? 'thin' : 'failing') :", to: "false ? (failing === 'thin' ? 'thin' : 'failing') :" },
  'co-jo-says-nothing-of-optional': { check: CO_VOICES, file: './growth.js', from: "jo_routine: 'Jo: “Optional: a routine sample from {Shop} {n}. It tightens the next reading for {Shop} {n}.”',", to: "jo_routine: 'Jo: “Nothing needs you.”'," },
  'co-door-stops-nothing': { check: CO_DOOR, file: './company.js', from: 'const pass = band ? phi((band - x) / e) - phi((-band - x) / e) : 1;', to: 'const pass = 1;' },
  'co-judge-unguarded': { check: CO_LOAD, file: './company.js', from: "if (s.judge && typeof s.judge === 'object' && 'left' in s.judge) s.judge = null;", to: "if (s.judge && 'left' in s.judge) s.judge = null;" },
  'co-load-throws': { check: CO_LOAD, file: './save.js', from: 'function read(rule, data) { try { return rule(data); } catch { return null; } }', to: 'function read(rule, data) { return rule(data); }' },
  'co-rate-of-nothing': { check: CO_LOAD, file: './company.js', from: 'natural(s.rate) && s.rate >= 200 && s.rate <= 5000', to: 'natural(s.rate) && s.rate > 0 && s.rate <= 5000' },
  'co-old-save-refused': { check: CO_SAVE, file: './company.js', from: 'if (co.spare === undefined) { co.spare = 0;', to: 'if (false) { co.spare = 0;' },
  'co-old-count-refused': { check: CO_SAVE, file: './company.js', from: 'if (Number.isSafeInteger(co.count) && co.count > GOAL) co.count = GOAL;', to: '' },
  'co-old-verdict-kept': { check: CO_SAVE, file: './company.js', from: "if (s.judge && typeof s.judge === 'object' && 'left' in s.judge) s.judge = null;", to: '' },
  'co-tap-earns': { check: CO_PACE, file: './company.js', from: '      co.tray.push(', to: '      co.count = Math.min(GOAL, co.count + 30_000); co.tray.push(' },
  'co-step-walks-back': { check: CO_PACE, file: './company.js', from: 'const side = shop => (shop.centre > 0 ? 1 :', to: 'const side = shop => (shop.centre > 0 ? -1 :' },
  'co-method-resets': { check: CO_PACE, file: './company.js', from: '    step(shop, m.jump);', to: '    shop.centre = 0;' },
  'co-end-ships': { check: CO_PACE, file: './company.js', from: 'export const CAP = 40_000;', to: 'export const CAP = 24_000;' },
  'co-reset-is-exact': { check: CO_SIGNS, file: './company.js', from: 'shop.centre = clamp(shop.centre - plan.shift * 1000, -CAP, CAP);', to: 'shop.centre = 0;' },
  'co-no-scatter': { check: CO_SIGNS, file: './company.js', from: 'return Math.round((sum - 6000) * 1000 / 1414);', to: 'return 0;' },
  'co-centres-wander': { check: CO_SIGNS, file: './company.js', from: "{ rate: 2200, spread: 5000, eye: 1500, wear: 15000, every: 730_000, lean: 1, start: 0 },", to: "{ rate: 2200, spread: 5000, eye: 1500, wear: 5000, every: 120_000, lean: 1, start: 0 }," },
  'co-jo-silent': { check: CO_FIRST, from: "if (s.co.changes === 0 && s.co.count < company.GOAL) { const v = company.view(s.co); say(s, 'coFirst'", to: "if (s.co.changes > 0) { const v = company.view(s.co); say(s, 'coFirst'" },
  'co-strip-tightens': { check: CO_FIRST, file: './company.js', from: "{ band: shops[better].better, optional: true }));", to: "{ band: shops[better].band === 4 ? 8 : 4, optional: true }));" },
  'co-batch-miscounts': { check: CO_TRUE, file: './company.js', from: 'shop.lb = shop.bb + first * back;', to: 'shop.lb = 0;' },
  'co-free-reset': { check: CO_TRUE, file: './company.js', from: 'export const STOP = 5; ', to: 'export const STOP = 0; ' },
  'co-give-flat': { check: CO_TRUE, file: './company.js', from: 'Math.round(shop.spread / 1000 / Math.sqrt(n)));', to: 'Math.round(shop.spread / 1000 / Math.sqrt(1)));' },
  'co-blind-reading': { check: CO_TRUE, file: './company.js', from: 'if (!co.at || !co.at.moved) return null;', to: 'if (!co.at) return null;' },
  'co-stale-counts': { check: CO_TRAY, file: './company.js', from: "if (old) return ['coStale', (i + 1) * 1000];", to: "if (false) return ['coStale', (i + 1) * 1000];" },
  'co-reset-keeps-units': { check: CO_TRAY, file: './company.js', from: 'shop.stop = STOP; shop.epoch++; co.sets++;', to: 'shop.stop = STOP; co.sets++;' },
  'co-take-first': { check: CO_TRAY, file: './company.js', from: 'let i = waitingAt(co, a);', to: 'let i = -1;' },
  'co-back-costs': { check: CO_TRAY, file: './company.js', from: '      co.tray.splice(a, 1);\n      return null;', to: '      co.tray.splice(a, 1); co.count = Math.max(0, co.count - 1); co.shops[0].good++;\n      return null;' },
  'co-full-tray-blocks': { check: CO_TRAY, file: './company.js', from: '        if (old < 0) return null;\n        co.tray.splice(old, 1);', to: '        return null;' },
  'co-join-loses': { check: 'the Company joins the frozen chapters: from its handoff the scripted player reaches the ending on 20 seeds', from: 'L.completed[3] = 3;', to: 'L.completed[3] = 9;' },
  'co-negative-zero': { check: 'a save loads exactly, and a damaged one is refused', file: './company.js', from: '-MARK, MARK) + 0 });', to: '-MARK, MARK) });' },
  'co-tray-overfull': { check: 'a tab never blocks on a save it wrote: every state along 200 fuzzed runs loads again, blind tests on springy and rush units included', file: './company.js', from: 'if (co.tray.length + (co.at ? 1 : 0) >= TRAY) {', to: 'if (co.tray.length > TRAY) {' },
  'co-v2-skipped': { check: 'which save a tab plays: v3, else v2, else round 1; an unreadable save is kept and never replaced, and a tab on an earlier build cannot roll a played run back', file: './save.js', from: "if (!state || !whole(save.at)) return { kind: 'bad', text };\n    return { kind: 'run', state, at: save.at, revision, theme: save.theme ?? null, owed: whole(save.owed)", to: "if (!state || !whole(save.at)) return { kind: 'none' };\n    return { kind: 'run', state, at: save.at, revision, theme: save.theme ?? null, owed: whole(save.owed)" },
  'co-old-four-moved': { check: 'a save loads exactly, and a damaged one is refused', from: "data = { co: null, coT: 0, nw: null, nwT: 0, ...upgrade(data), v: 3 };", to: "data = { co: null, coT: 0, nw: null, nwT: 0, ...upgrade(data), v: 3 }; if (data.stage === 3 && data.late && !data.co) { data.co = company.create(data.seed); data.coT = data.t; data.late = null; }" },
  'missing-line': { check: 'every theme has the same complete word tables in English and Turkish', file: './growth.js',
    from: "say_town: 'Jo: “Ekibe dokun", to: "say_townx: 'Jo: “Ekibe dokun" },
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
  'watch-to-the-end': { check: 'the sensible player hands over between 50 and 120 s, is never left with nothing to do in the first five minutes, and never waits over 30 s for a decision before minute ten',
    from: 'canSkip: Boolean((s.coach && s.coach.step < 3) || s.solo),', to: 'canSkip: Boolean(s.coach && s.coach.unit === 1 && s.coach.step < 3),' },
  'early-handoff': { check: 'the first handoff needs four shown fits, two coached tries and a watched solo: never under 30 s',
    from: 'export const NEED = 2; ', to: 'export const NEED = 1; ' },
  'dear-hands': { check: 'the sensible player hands over between 50 and 120 s, is never left with nothing to do in the first five minutes, and never waits over 30 s for a decision before minute ten',
    from: 'hands: [[6, 8, 12, 16, 20, 24, 60, 75,', to: 'hands: [[36, 48, 72, 96, 120, 144, 160, 175,' },
  'flags-clear-themselves': { check: 'doing nothing stalls every chapter, and pressing one control never moves a chapter on',
    from: 'const canDo = (s, c, tr) => knows(c, tr) || s.gauge >= tr;', to: 'const canDo = () => true;' },
  'crews-stand-at-the-end': { check: ROUTES, from: '  if (!open.length && TOWN.every(site => isOpen(s, site))) open.push(', to: '  if (false) open.push(' },
  'crews-stand': { check: 'doing nothing stalls every chapter, and pressing one control never moves a chapter on',
    from: '  if (s.stage === 2 && helperAccess(s).dispatcher && prefs?.dispatcher !== false) for (const c of s.crews) autoRoute(s, c);', to: '' },
  'away-tax': { check: 'absence: one long advance equals the same time in slices, loses nothing and decides nothing',
    from: '  s.t = until;\n  if (s.co && !s.late) {', to: '  s.t = until;\n  if (seconds > 3000) s.coins = Math.floor(s.coins / 2);\n  if (s.co && !s.late) {' },
  'away-switch': { check: 'absence: one long advance equals the same time in slices, loses nothing and decides nothing',
    from: '  s.t = until;\n  if (s.co && !s.late) {', to: "  s.t = until;\n  if (seconds > 3000 && s.stage === 1) s.method = 'b';\n  if (s.co && !s.late) {" },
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
  'lesson-for-one': { check: ROUTES,
    from: 'let pupils = s.crews.filter(c => c.to < 0 && c.site === b.site);', to: 'let pupils = s.crews.filter(c => c.to < 0 && c.site === b.site).slice(0, 1);' },
  'no-teaching': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: 'c.tol = Math.max(c.tol, Math.round((c.tol + b.quality) / 2));', to: 'c.tol = c.tol + 0;' },
  'tight-queue': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: 'back.length > 64', to: 'back.length > 2' },
  'same-symptom': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: 'b.gauge = clamp(b.target + side * (b.band + 2 + Math.round((100 - (c ? c.tol : 0)) / 10)), 0, 100);', to: 'b.gauge = b.gauge + 0;' },
  'lost-return': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: "    // It does not work. Nothing is paid and nothing counted until it is put right, by hand or by the crew.\n", to: "    s.lit--;\n" },
  'hand-does-not-true': { check: 'a unit that does not work comes back to the bench; putting it right teaches the crew that made it, and no counter goes down',
    from: "      s.worn = 0;\n      say(s, 'trued', b.crew + 1);", to: "      say(s, 'trued', b.crew + 1);" },
  'stuck-crew-wanders': { check: ROUTES,
    from: 'if (c.to >= 0 || (c.site >= 0 && !complete(s, c.site)) || c.w.some(w => w.task !== 0)) return;', to: 'if (c.to >= 0 || c.w.some(w => w.task !== 0)) return;' },
  'crowded-district': { check: ROUTES,
    from: '!complete(s, site) && standing(s, site, c) < SHARE)\n    .sort(', to: '!complete(s, site))\n    .sort(' },
  'route-anywhere': { check: ROUTES,
    from: "!complete(s, site) && s.sites[site].flag[s.fresh.tr] > 0 &&", to: "!complete(s, site) &&" },
  'route-nags': { check: ROUTES,
    from: "      if (s.fresh.crew >= 0) s.fresh = { crew: -1, tr: 0 };", to: '' },
  'lesson-unrecorded': { check: ROUTES,
    from: '      s.sites[at].hand++;\n', to: '' },
  'solo-to-the-end': { check: OFFERS,
    from: 'else if (s.solo) { s.solo.phase = 2;', to: 'else if (s.solo && s.late) { s.solo.phase = 2;' },
  'offer-lies': { check: OFFERS,
    from: 'offers.filter(o => o.have >= o.cost && gain(o) > 0)', to: 'offers.filter(o => gain(o) > 0)' },
  'dear-crews': { check: OFFERS,
    from: 'crew: [40, 85, 160]', to: 'crew: [40, 150, 300]' },
  'no-parts-no-town': { check: OFFERS,
    from: "const canDo = (s, c, tr) => knows(c, tr) || s.gauge >= tr;", to: "const canDo = (s, c, tr) => (knows(c, tr) && s.jig > 3) || s.gauge >= tr;" },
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
  'migrate-over-v2': { check: 'which save a tab plays: v3, else v2, else round 1; an unreadable save is kept and never replaced, and a tab on an earlier build cannot roll a played run back', file: './save.js',
    from: "  if (now.kind === 'bad') { io.put(KEPT, now.text); return { kind: 'blocked' }; }\n  if (now.kind === 'none') {", to: "  if (now.kind !== 'run') {" },
  'ignore-newer': { check: 'which save a tab plays: v3, else v2, else round 1; an unreadable save is kept and never replaced, and a tab on an earlier build cannot roll a played run back', file: './save.js',
    from: "  if (now.kind === 'bad') { io.put(KEPT, now.text); return { kind: 'block' }; }\n", to: '' },
  'stale-v1-wins': { check: 'which save a tab plays: v3, else v2, else round 1; an unreadable save is kept and never replaced, and a tab on an earlier build cannot roll a played run back', file: './save.js',
    from: '  if (now.old !== null) {', to: '  {' },
  'drop-later-fields': { check: 'which save a tab plays: v3, else v2, else round 1; an unreadable save is kept and never replaced, and a tab on an earlier build cannot roll a played run back', file: './save.js',
    from: 'const save = { ...extra, state, at, revision, theme };', to: 'const save = { state, at, revision, theme };' },
  'frozen-clock': { check: 'a clock that moves backwards does not freeze the run, and the rewound time is not credited twice', file: './save.js',
    from: 'if (wall < at) return { at: wall, owed: owed + (at - wall), credit: 0, away: false };', to: 'if (wall < at) return { at, owed, credit: 0, away: false };' },
  'free-rewind': { check: 'a clock that moves backwards does not freeze the run, and the rewound time is not credited twice', file: './save.js',
    from: 'credit: gap - used, away: true };', to: 'credit: gap, away: true };' },
  'quiet-late': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle',
    from: 'if (after.late && before.late && !trucks(after)) for (const key of v1Resources)', to: 'if (false) for (const key of v1Resources)' },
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
  'sleeping-town': { check: 'a save loads exactly, and a damaged one is refused',
    from: "  if (s.stage >= 1 && !s.late && !s.co) wake(s, preferences);\n  for (;;) {", to: '  for (;;) {' },
  'unsent-reads-done': { check: 'a save loads exactly, and a damaged one is refused',
    from: " ? 'stuck' : sendable.includes(i) ? 'idle' : 'done'));", to: " ? 'stuck' : 'done'));" },
  'solo-before-zero': { check: 'a tab never blocks on a save it wrote: every state along 200 fuzzed runs loads again, blind tests on springy and rush units included',
    from: '!Number.isSafeInteger(solo.start) || !natural(solo.step)', to: '!natural(solo.start) || !natural(solo.step)' },
  'strict-rest': { check: 'a tab never blocks on a save it wrote: every state along 200 fuzzed runs loads again, blind tests on springy and rush units included',
    from: "!Number.isSafeInteger(bench?.rest) || !shaped({ ...bench, rest: 0 }, like.bench)", to: '!shaped(bench, like.bench)' },
  'send-to-own': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle',
    from: 'const sendable = idleCrews.filter(i => free.some(site => site !== s.crews[i].site));', to: 'const sendable = idleCrews.filter(() => free.length > 0);' },
  'badge-any-room': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle', file: './main.js',
    from: 'const idle = v.route ? 1 : v.sendable.length;', to: 'const idle = v.idleCrews.length;' },
  'bench-on-nothing': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle', file: './main.js',
    from: "    if (!state) return null;\n", to: '' },
  'send-round': { check: 'the away note in chapters 4 to 7 lists the orders that finished and what changed; a crew with nothing it can do is idle', file: './bots.mjs',
    from: "view.source?.src === 'pile' && view.sendable.length) return benchStep", to: "view.source?.src === 'none') return benchStep" },
  'card-falls-back': { check: 'the small-games card reads the newest save there is: v3, else v2, else round 1', file: '../small/marks.js',
    from: "J(['intern:run:v3', 'intern:run:v2', 'intern:run:v1'].find(key => read(key) !== null) ?? 'intern:run:v1')", to: "(J('intern:run:v3') ?? J('intern:run:v2') ?? J('intern:run:v1'))" },
  'debt-cleared': { check: 'a clock that moves backwards does not freeze the run, and the rewound time is not credited twice', file: './save.js',
    from: 'owed: owed - used,', to: 'owed: 0,' },
  'unfrozen-ending': { check: 'the run ends once, and the ending does not move',
    from: "if (state.done || (state.solo && action !== 'skip')) return state;", to: "if (state.solo && action !== 'skip') return state;" },
};

const pageSource = readFileSync(new URL('./main.js', import.meta.url), 'utf8');
// The rules with text edits applied, each to one occurrence in its file. The Company's rules are imported by sim.js:
// an edit to company.js is sim.js loaded over the edited company.js.
async function loadEdits(tag, edits) {
  const files = [...new Set(edits.map(e => e.file ?? './sim.js'))];
  const inner = files.includes('./company.js'), innerNw = files.includes('./network.js');
  const simUrl = new URL(`./sim.js?edit=${tag}`, import.meta.url).href, coUrl = new URL(`./company.js?edit=${tag}`, import.meta.url).href;
  const nwUrl = new URL(`./network.js?edit=${tag}`, import.meta.url).href;
  const other = files.find(f => f !== './sim.js' && f !== './company.js' && f !== './network.js');
  const otherUrl = other ? new URL(`${other}?edit=${tag}`, import.meta.url).href : null;
  const apply = (source, file) => edits.filter(e => (e.file ?? './sim.js') === file).reduce((text, e) => {
    assert.equal(text.split(e.from).length, 2, `${tag} must edit one occurrence of its rule (${e.from.slice(0, 40)})`);
    return text.replace(e.from, e.to);
  }, source);
  const hook = registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context);
      if (url === simUrl) {
        let text = apply(String(loaded.source), './sim.js');
        if (inner) text = text.replace("from './company.js'", `from './company.js?edit=${tag}'`);
        if (innerNw) text = text.replace("from './network.js'", `from './network.js?edit=${tag}'`);
        return { ...loaded, source: text };
      }
      if (url === coUrl) return { ...loaded, source: apply(String(loaded.source), './company.js') };
      if (url === nwUrl) return { ...loaded, source: apply(String(loaded.source), './network.js') };
      if (url === otherUrl) return { ...loaded, source: apply(String(loaded.source), other) };
      return loaded;
    },
  });
  try {
    return await import(other ? otherUrl : simUrl);
  } finally {
    hook.deregister();
  }
}
// The same rules with the reset's stop taken out: every Company band is measured with it and without it.
const NO_STOP = { file: './company.js', from: 'export const STOP = 5; ', to: 'export const STOP = 0; ' };
async function variantOf(name) {
  const { from, to, file = './sim.js' } = mutations[name];
  if (file === './main.js') {
    // The page cannot be loaded in Node: its checks read the source, so the broken version is the edited text.
    assert.equal(pageSource.split(from).length, 2, `${name} must edit one occurrence of its rule`);
    return pageSource.replace(from, to);
  }
  return loadEdits(name, [mutations[name]]);
}
// A mutation replaces the rules, the theme tables or the round 2 words; the other modules stay as shipped.
async function changed(name) {
  const variant = await variantOf(name);
  const file = mutations[name].file ?? './sim.js';
  const ruled = file === './sim.js' || file === './company.js' || file === './network.js';
  return { sim: ruled ? variant : rules, sim0: ruled && mutations[name].from !== NO_STOP.from ? await loadEdits(name + '-0', [mutations[name], NO_STOP]) : await loadEdits('stop-0', [NO_STOP]), themes: file === './themes.js' ? variant : skins, growth: file === './growth.js' ? variant : growth,
    story: file === './story.js' ? variant : undefined,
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
if (process.argv.includes('--stale')) {
  // Work in progress: which mutations no longer edit exactly one place (a rule that moved or was reworded).
  let stale = 0;
  for (const [name, m] of Object.entries(mutations)) {
    const n = readFileSync(new URL(m.file ?? './sim.js', import.meta.url), 'utf8').split(m.from).length - 1;
    if (n !== 1) { stale++; console.log(`${n} places  ${name}  [${m.check.slice(0, 60)}]  ${m.file ?? './sim.js'}\n    ${m.from.slice(0, 150).replace(/\n/g, '\\n')}`); }
  }
  console.log(`${stale} stale of ${Object.keys(mutations).length}`);
  process.exit(stale ? 1 : 0);
}
if (requested === 'all') {
  // Each mutation still runs in its own process and must fail its check. Bound the number of simultaneous simulations.
  const { execFile } = await import('node:child_process');
  const { availableParallelism } = await import('node:os');
  const names = Object.keys(mutations);
  const file = new URL(import.meta.url).pathname;
  let next = 0, caughtCount = 0;
  async function worker() {
    for (let index = next++; index < names.length; index = next++) {
      const name = names[index];
      const caught = await new Promise(resolve => execFile(process.execPath, [file, `--mutate=${name}`], (error, stdout, stderr) => {
        const failedCheck = error?.code === 1 && /^FAIL /m.test(stderr);
        console.log(`${failedCheck ? 'caught  ' : 'SURVIVED'} ${name}${failedCheck ? '' : `\n${stdout}${stderr}`}`);
        resolve(failedCheck);
      }));
      if (caught) caughtCount++;
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, worker));
  console.log(`${caughtCount} of ${names.length} mutations caught`);
  process.exit(caughtCount === names.length ? 0 : 1);
} else if (requested !== undefined) {
  if (!Object.hasOwn(mutations, requested)) throw new Error(`Mutation must be one of ${Object.keys(mutations).join(', ')}, or all`);
  const ctx = await changed(requested);
  await report(mutations[requested].check, () => checks[mutations[requested].check](ctx));
} else {
  for (const name of Object.keys(mutations)) assert.ok(Object.hasOwn(checks, mutations[name].check), `${name} names no check`);
  for (const label of Object.keys(checks)) assert.ok(Object.values(mutations).some(m => m.check === label), `no broken version of: ${label}`);
  const sim0 = await loadEdits('stop-0', [NO_STOP]);
  // --only=words runs the checks whose title holds those words (for work in progress; the full run is the gate).
  const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7);
  for (const [label, run] of Object.entries(checks)) if (!only || label.includes(only)) await report(label, () => run({ sim: rules, sim0, themes: skins, growth, map: maps, save: saves, marks: cards, choose, page: pageSource }));
  for (const name of Object.keys(BOTS)) assert.ok(name);
  console.log(`${passed} checks passed, ${failed} failed; ${Object.keys(mutations).length} mutations (run --mutate=all)`);
}
process.exit(failed ? 1 : 0);
