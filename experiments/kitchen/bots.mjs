// Bots for the catch: how hard is each star? node experiments/kitchen/bots.mjs [runs] [--mutate]
// A bot sees the falling items `react` seconds late and moves the tray at most TUNE.traySpeed.
// It chases the lowest item it still needs and steps away from an item it does not want that is about to land.
// --mutate breaks the rule that an extra stops the catch; the check must then fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as sim from './sim.js';

const runs = Number(process.argv[2]) || 60;
const mutate = process.argv.includes('--mutate');

function play({ need, hard, trayLevel, seed, react, skill, twist = null }) {
  const c = sim.newCatch({ need, hard, trayLevel, seed, twist });
  const seen = []; let x = 0, extras = 0;
  for (let step = 0; step < 60 * 180 && !c.done; step++) {
    seen.push(c.items.map(it => ({ ...it })));
    const view = seen[Math.max(0, seen.length - 1 - Math.round(react * 60))];
    const wanted = it => !sim.isJunk(it.id) && (c.got[it.id] ?? 0) < (c.need[it.id] ?? 0);
    const goals = view.filter(wanted).sort((a, b) => a.y - b.y);
    let target = goals.length ? goals[0].x : x;
    for (const it of view) {
      if (wanted(it) || it.y > 0.35) continue;
      if (Math.abs(it.x - target) < c.half + sim.TUNE.size * 0.6) target = it.x + Math.sign(target - it.x || 1) * (c.half + sim.TUNE.size + 0.05);
    }
    target += (Math.sin(step * 0.13 + seed) * (1 - skill)) * 0.25; // a hand is never exact
    const move = sim.TUNE.traySpeed * sim.DT;
    x += Math.max(-move, Math.min(move, target - x));
    const ev = sim.stepCatch(c, x);
    if (ev.some(e => e.type === 'extra')) { extras++; if (mutate) { c.extra = null; } else sim.tossExtra(c); }
  }
  return { done: c.done, t: c.t, extras };
}

// Live extras (2026-12-15): a wrong catch sticks, the bin's edge takes it for free, a second wrong one tips the tray.
{
  const mk = () => { const c = sim.newCatch({ need: { carrot: 2 }, hard: 0, trayLevel: 1, seed: 5 }); c.live = true; c.next = 999; return c; };
  const drop = (c, id, x) => { c.items.push({ n: ++c.seq, id, x, x0: x, y: sim.TUNE.catchY + 0.01, vy: 1.2, drift: 0, phase: 0, spin: 0, state: 'fall' }); return sim.stepCatch(c, x, 0.02); };
  let c = mk(), ev = drop(c, 'apple', 0);
  assert.deepEqual(ev.map(e => e.type), ['stuck'], 'a wrong catch sticks'); assert.equal(c.extra, null, 'and does not stop the catch'); assert.equal(c.stuck.id, 'apple');
  ev = drop(c, 'carrot', 0); assert.deepEqual(ev.map(e => e.type), ['caught'], 'wanted food is still caught while one is stuck'); assert.equal(c.got.carrot, 1);
  ev = drop(c, 'carrot', 0); assert.equal(c.done, false, 'the order cannot finish with a wrong thing on the tray'); assert.equal(sim.left(c), 0);
  const far = -sim.BIN_SIDE * 2; let types = []; for (let t = 0; t < 1; t += 0.02) types.push(...sim.stepCatch(c, far, 0.02).map(e => e.type));
  assert.deepEqual(types, [], 'the edge away from the bin does nothing'); assert.ok(c.stuck);
  types = []; let steps = 0; for (; steps < 200 && !c.done; steps++) types.push(...sim.stepCatch(c, sim.BIN_SIDE * 2, 0.02).map(e => e.type));
  assert.deepEqual(types, ['shaken', 'done'], 'held at the bin it falls in, and a complete order then finishes'); assert.equal(c.stuck, null);
  c = mk(); drop(c, 'carrot', 0); drop(c, 'apple', 0); ev = drop(c, 'banana', 0);
  assert.deepEqual(ev.map(e => e.type), ['tipped'], 'a second wrong one tips the tray'); assert.deepEqual(c.got, {}); assert.equal(c.stuck, null); assert.equal(c.restarts, 1);
  c = mk(); drop(c, 'carrot', 0); drop(c, 'apple', 0); assert.equal(sim.tossStuck(c), false, 'a paid toss with food still owed does not finish'); assert.equal(c.got.carrot, 1, 'and keeps what was caught');
  drop(c, 'apple', 0); drop(c, 'carrot', 0); assert.equal(sim.tossStuck(c), true, 'a paid toss on a complete order finishes it'); assert.equal(c.done, true);
  c = mk(); c.live = false; ev = drop(c, 'apple', 0); assert.deepEqual(ev.map(e => e.type), ['extra'], 'with the setting on the card, the old rule holds'); assert.ok(c.extra);
  console.log('live extras: ok');
}

const rows = [];
for (const [label, save] of [
  ['cart day 1', { tier: 0, dayAtTier: 0, built: { tray: 1 } }],
  ['cart day 4', { tier: 0, dayAtTier: 3, built: { tray: 2 } }],
  ['diner', { tier: 1, dayAtTier: 1, built: { tray: 2 } }],
  ['bistro', { tier: 2, dayAtTier: 1, built: { tray: 3 } }],
  ['restaurant', { tier: 3, dayAtTier: 1, built: { tray: 4 } }],
  ['fine', { tier: 4, dayAtTier: 2, built: { tray: 5 } }],
  ['five stars', { tier: 5, dayAtTier: 4, built: { tray: 6 } }],
  ['garden', { tier: 6, dayAtTier: 2, built: { tray: 7 } }],
  ['galley', { tier: 7, dayAtTier: 2, built: { tray: 7 } }],
  ['cloud', { tier: 8, dayAtTier: 2, built: { tray: 8 } }],
  ['starlight', { tier: 9, dayAtTier: 2, built: { tray: 8 } }],
  ['top table', { tier: 10, dayAtTier: 4, built: { tray: 9 } }],
]) {
  const hard = sim.hardness(save);
  const menu = sim.RECIPE_IDS.filter(id => sim.RECIPES[id].tier <= save.tier);
  for (const [who, react, skill] of [['new', 0.45, 0.6], ['good', 0.25, 0.9]]) {
    let clean = 0, time = 0, extras = 0;
    for (let i = 0; i < runs; i++) {
      const need = sim.RECIPES[menu[i % menu.length]].need;
      const r = play({ need, hard, trayLevel: save.built.tray, seed: 1000 + i, react, skill, twist: sim.twistFor(save.tier) });
      if (r.done && r.extras === 0) clean++; time += r.t; extras += r.extras;
    }
    rows.push({ label, who, hard: +hard.toFixed(1), clean: clean / runs, seconds: +(time / runs).toFixed(1), extras: +(extras / runs).toFixed(2) });
  }
}
console.table(rows);

// What the curve must look like: easy at first, harder later, never hopeless for a good player.
const get = (label, who) => rows.find(r => r.label === label && r.who === who);
assert.ok(get('cart day 1', 'new').clean >= 0.7, 'a new player finishes most first catches without an extra');
assert.ok(get('five stars', 'good').clean >= 0.2, 'five stars stays possible for a good player');
assert.ok(get('top table', 'good').clean >= 0.1, 'the top table stays possible for a good player');
assert.ok(get('top table', 'good').clean <= get('five stars', 'good').clean + 0.05, 'the ranks above five stars are not easier than five stars');
assert.ok(get('five stars', 'new').clean < get('cart day 1', 'new').clean - 0.3, 'five stars is clearly harder than day 1');
assert.ok(get('cart day 1', 'good').seconds < 30, 'a first catch takes under half a minute');

// The line: a quick cook keeps everyone; a slow one loses some; a very slow one loses many. --mutate stops the drain.
{
  const L = (tier, seats, n, service) => sim.simulateLine({ tier, seats, n, service, drain: !mutate });
  const rows = [['diner, good', L(1, 2, sim.TIERS[1].guests, 28)], ['bistro, new', L(2, 3, sim.TIERS[2].guests, 42)], ['five, good', L(5, 4, sim.TIERS[5].guests, 30)], ['top, good', L(10, 4, sim.TIERS[10].guests, 30)], ['top, slow', L(10, 4, sim.TIERS[10].guests, 60)]];
  console.table(rows.map(([name, r]) => ({ name, ...r })));
  const get = k => rows.find(r => r[0] === k)[1];
  assert.equal(get('diner, good').walkouts, 0, 'line: a good cook at the Diner keeps every guest');
  assert.ok(get('bistro, new').walkouts <= 1, 'line: a new cook at the Bistro loses at most one guest');
  assert.ok(get('top, good').walkouts <= 2, 'line: a good cook at the top loses at most two');
  assert.ok(get('top, slow').walkouts >= 2, 'line: a slow cook at the top loses guests');
  assert.ok(sim.patienceFor(3, 'rude') < sim.patienceFor(3), 'line: rude guests have less patience');
  console.log('line: ok');
}
if (mutate) assert.ok(rows.every(r => r.extras === 0), 'mutation: extras no longer stop a catch');
// Variety (the owner, 2026-11-26: "everybody wanted carrots, then everybody wants hot dogs"): every rank offers at least
// five dishes, a day never serves the same dish twice in a row, and no dish takes more than half of a day.
for (let tier = 0; tier < sim.TIERS.length; tier++) {
  const save = { ...sim.newSave(), tier, built: { tray: 3, knife: 3, stove: 1, micro: 1, blender: 1, tables: 3, decor: 1 } };
  const menu = sim.menuFor(save);
  assert.ok(menu.length >= 5, `rank ${sim.TIERS[tier].name} offers ${menu.length} dishes, want 5 or more`);
  const seen = new Set();
  for (let d = 0; d < 30; d++) {
    const plan = sim.dayPlan(save, 77 + d * 131 + tier).map(p => p.recipe);
    plan.forEach(r => seen.add(r));
    for (let i = 1; i < plan.length; i++) assert.notEqual(plan[i], plan[i - 1], `rank ${tier} day ${d}: ${plan[i]} twice in a row`);
    const most = Math.max(...plan.map(r => plan.filter(x => x === r).length));
    assert.ok(most <= Math.ceil(plan.length / 2), `rank ${tier} day ${d}: one dish takes ${most} of ${plan.length}`);
  }
  assert.ok(seen.size >= Math.min(menu.length, 8), `rank ${tier}: 30 days served only ${seen.size} of ${menu.length} dishes`);
}
console.log('bots: ok');

// Run the page's register, wheel and banner callbacks with controlled timers and DOM stubs.
{
  const source = readFileSync(new URL('./main.js', import.meta.url), 'utf8');
  const pageFn = name => source.match(new RegExp(`^function ${name}\\([\\s\\S]*?^}`, 'm'))[0];
  const noop = () => {};
  const save = { coins: 5, served: 2 }, writes = [], coinTimers = [], arrivals = [], fallback = [];
  const banner = { style: { display: 'none' }, replaceChildren: noop, classList: { add: noop, remove: noop } };
  const wallet = { getBoundingClientRect: () => ({}), firstElementChild: { classList: banner.classList } };
  const props = { banner, coins: wallet, story: { style: {} } };
  const ctx = {
    phase: 'ring', save, g: { bill: { total: 19, price: 15, tip: 4, stars: 3 } }, pendingCoins: 0,
    day: { served: 0, earned: 0, tips: 0, stars: [] }, TUNE: sim.TUNE, TOP: 1,
    art: { register: { open: noop, pay: noop, display: noop, drawerWorld: noop }, THREE: { Vector3: class {} }, toScreen: () => ({}) },
    $: id => props[id], SFX: { open: noop, coin: noop }, buzz: noop, fingerOff: noop, later: (_, f) => coinTimers.push(f),
    flyCoin: (_, __, f) => arrivals.push(f), floater: noop, tally: noop, store: () => writes.push({ ...save }), hud: noop,
    rec: { event: noop }, wait: noop, setTimeout: f => fallback.push(f), staff: [], write: noop, STAFF_DUE: 'x',
  };
  const openRegister = runInNewContext(`${pageFn('openRegister')}\nopenRegister`, ctx);
  openRegister(); openRegister();
  assert.deepEqual(writes, [{ coins: 24, served: 3 }], 'opening the tutorial register saves one whole payment immediately');
  coinTimers.forEach(f => f()); arrivals.shift()();
  assert.deepEqual(save, writes[0], 'coin arrivals never change the stored balance');
  fallback.shift()(); arrivals.forEach(f => f());
  assert.equal(ctx.pendingCoins, 0, 'the display reconciles even if some coin arrivals are late');

  const start = source.indexOf("addEventListener('keydown', e => {\n");
  let keydown;
  runInNewContext(source.slice(start, source.indexOf("addEventListener('keyup'", start)), {
    addEventListener: (_, f) => { keydown = f; }, actsFor: null, isPauseKey: () => false, onControl: () => false, screen: 'play', paused: false,
    $: ctx.$, graphics: { blocked: () => false }, keys: new Set(), touched: false, phase: 'wheel', fight: null,
  });
  for (const key of ['Enter', ' ']) {
    let prevented = false;
    keydown({ key, target: { closest: sel => sel === '#wheel button' }, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, false, `${key} can activate a focused wheel button`);
  }
  runInNewContext(`${pageFn('banner')}\nbanner('Chop', 'Use the knife')`, { $: ctx.$, document: { createElement: () => ({ append: noop }) }, setTimeout: noop, clearTimeout: noop });
  assert.equal(banner.style.display, 'block', 'a stage banner is shown after returning to play');
  console.log('page callbacks: ok');
}

// ---------- the story: beats come in order, missed plot beats catch up, missions count and pay, mission dishes get served
{
  const story = await import('./story.js');
  const beats = JSON.parse(readFileSync(new URL('./story/beats.json', import.meta.url)));
  const specials = JSON.parse(readFileSync(new URL('./story/specials.json', import.meta.url))).specials;
  { // a hand-edited story save is cleaned: bad missions and specials drop out, good ones stay, nothing throws
    const bad = { seen: ['a', 3], open: [{ id: 'x', text: 'ok', goal: { type: 'serve', n: '<img>' }, got: 0, reward: 1 }, { id: 'y', text: 'Serve 2', goal: { type: 'serve', n: 2 }, got: 0, reward: 5 }, 7], special: { day: 1, id: 's', textTpl: 5, goal: { type: 'serve' }, n: 1, pay: 1, got: 0, paid: false }, choice: { a: 'b', c: 1 } };
    const c = story.clean(bad);
    assert.deepEqual(c.seen, ['a']); assert.equal(c.open.length, 1); assert.equal(c.open[0].id, 'y'); assert.equal(c.special, null); assert.deepEqual(c.choice, { a: 'b' });
    assert.equal(story.clean({ seen: 'no' }), null); assert.equal(story.clean('x'), null);
    const sv = { day: 1, tier: 0, coins: 0, story: c }; story.wantedDishes(sv); story.count(sv, { type: 'serve' });
    console.log('story save cleaned: ok');
  }
  for (const b of beats) {
    for (const l of b.lines) assert.ok(l.length <= 90, `${b.id}: line too long`);
    if (b.mission?.goal.type === 'dish') assert.ok(sim.RECIPES[b.mission.goal.dish], `${b.id}: unknown dish ${b.mission.goal.dish}`);
  }
  const fresh = () => ({ v: 1, coins: 0, tier: 0, day: 1, served: 0, best: 0, tutorial: true, sound: true, dayAtTier: 0, built: { tray: 1, knife: 1, stove: 0, micro: 0, blender: 0, tables: 1, decor: 1 } });
  const s0 = fresh();
  const d1 = story.due(s0, beats);
  assert.equal(d1.cards[0].id, beats[0].id, 'the first card is the opening');
  assert.ok(d1.cards.every(b => b.rank === 0 && b.day === 1), 'day 1 shows only day-1 beats');
  // A player who jumps to rank 2 still gets every spine beat, three cards a day at most.
  const s2 = { ...fresh(), tier: 2, dayAtTier: 0 };
  const spine = beats.filter(b => b.spine && (b.rank < 2 || (b.rank === 2 && b.day === 1))).map(b => b.id);
  const shown = [];
  for (let d = 0; d < 12; d++) { const { cards } = story.due(s2, beats); assert.ok(cards.length <= 3); for (const b of cards) { story.see(s2, b); shown.push(b.id); } }
  for (const id of spine) assert.ok(shown.includes(id), `spine beat ${id} never shown after a quick rank-up`);
  const fork = beats.find(b => b.choice);
  const atFork = { ...fresh(), tier: fork.rank, dayAtTier: fork.day - 1 };
  const eligible = save => story.due(save, [fork]).cards.includes(fork);
  story.see(atFork, fork); // old saves could mark the card seen before the player answered
  const reloaded = () => ({ ...atFork, story: story.clean(JSON.parse(JSON.stringify(atFork.story))) });
  assert.ok(eligible(reloaded()), 'an unanswered story choice returns after reload');
  for (const c of fork.choice) { atFork.story.choice[fork.id] = c.id; assert.ok(!eligible(reloaded()), 'either answer survives reload'); }
  // A dish mission counts the right dish only, and pays once.
  const s3 = fresh(); const m = beats.find(b => b.mission?.goal.type === 'dish'); story.see(s3, m);
  const coins0 = s3.coins;
  story.count(s3, { type: 'serve', recipe: '__nope', stars: 3, tip: 1, coins: 5 });
  assert.equal(s3.story.open.length, 1, 'the wrong dish does not finish it');
  for (let i = 0; i < m.mission.goal.n; i++) story.count(s3, { type: 'serve', recipe: m.mission.goal.dish, stars: 1, tip: 0, coins: 5 });
  assert.equal(s3.story.open.length, 0); assert.equal(s3.coins - coins0, m.reward, 'mission pays its reward once');
  // The day plan serves a mission dish that is on the menu.
  const plan = story.forceDishes(sim.dayPlan(s0, 5), ['sticks'], sim.menuFor(s0));
  assert.ok(plan.some(p => p.recipe === 'sticks'));
  const spreadPlan = ['salad', 'hotdog', 'fries', 'pancakes'].map(recipe => ({ recipe }));
  const assertOrders = (plan, wanted, menu) => {
    const actual = story.forceDishes(plan, wanted, menu);
    for (const d of new Set(wanted.filter(d => menu.includes(d))))
      assert.ok(actual.filter(p => p.recipe === d).length >= wanted.filter(x => x === d).length, `day plan supplies every required ${d}`);
  };
  assertOrders(spreadPlan, ['egg', 'melon', 'melon'], ['salad', 'hotdog', 'fries', 'pancakes', 'egg', 'melon']);
  assertOrders(spreadPlan.map(() => ({ recipe: 'egg' })), ['egg', 'melon', 'melon'], ['egg', 'melon']);
  // Specials: one a day, deterministic, countable.
  const sp = story.pickSpecial(s0, specials, sim.menuFor(s0), 77);
  assert.ok(sp && story.COUNTABLE.has(sp.goal.type) && sp.pay > 0);
  // Wheel missions: a save that saw the heckler beat before the wheel existed gets its mission back, once.
  const s4 = { ...fresh(), tier: 2, dayAtTier: 3 }; const heck = beats.find(b => b.mission?.goal.type === 'wheel_use');
  s4.story = { seen: [heck.id], open: [], done: [], choice: {} };
  assert.equal(story.reopen(s4, beats).length, 1, 'a skipped wheel mission reopens'); assert.equal(story.reopen(s4, beats).length, 0, 'and only once');
  assert.deepEqual(story.wantedMoods(s4), [heck.mission.needsMood]);
  const forced = sim.forceMoods(sim.dayPlan(s4, 9), story.wantedMoods(s4));
  assert.ok(forced.some(p => p.mood === heck.mission.needsMood), 'the day brings the guest the mission needs');
  story.count(s4, { type: 'wheel', action: 'slap' }); assert.equal(s4.story.open.length, heck.mission.goal.action === 'slap' ? 0 : 1, 'another action does not count');
  if (heck.mission.goal.then === 'serve') {   // "Fridge, then feed": the action arms the mission on that guest, and serving that guest pays it
    const mood = heck.mission.needsMood, act = heck.mission.goal.action;
    story.count(s4, { type: 'wheel', action: act, mood: 'nobody', who: '1:1' }); story.count(s4, { type: 'serve', who: '1:1' }); assert.equal(s4.story.open.length, 1, 'the action on a guest without the mood does not arm it');
    assert.equal(story.count(s4, { type: 'wheel', action: act, mood, who: '1:2' }).length, 0, 'the action alone does not pay');
    story.count(s4, { type: 'serve', who: '1:3' }); assert.equal(s4.story.open.length, 1, 'serving another guest does not pay');
    story.count(s4, { type: 'serve', who: '1:2' }); assert.equal(s4.story.open.length, 0, 'serving that guest finishes it');
  } else { story.count(s4, { type: 'wheel', action: heck.mission.goal.action }); assert.equal(s4.story.open.length, 0, 'the asked action finishes it'); }
  { const t = { ...fresh(), story: { seen: [], open: [{ id: 'tidy', text: 't', goal: { type: 'no_extra_day', n: 1 }, reward: 5, got: 0 }], done: [], choice: {} } };
    story.count(t, { type: 'dayEnd', extras: 0, served: 0 }); assert.equal(t.story.open.length, 1, 'a day that fed nobody is not tidy');
    story.count(t, { type: 'dayEnd', extras: 0, served: 3 }); assert.equal(t.story.open.length, 0, 'a day with no extras and guests fed is'); }
  // Moods start at the Bistro, never on the first guest, and never change the dishes.
  assert.ok(sim.dayPlan(fresh(), 3).every(p => !p.mood), 'no moods at the cart');
  for (let d = 0; d < 20; d++) { const p = sim.dayPlan({ ...fresh(), tier: 4 }, d); assert.ok(!p[0].mood); assert.ok(p.filter(x => x.mood).length <= 2); }
  // Unhandled moods: rude throws back anything under three stars, sneaky pays half.
  assert.ok(sim.moodBill({ price: 10, tip: 3, stars: 2, total: 13 }, 'rude').thrown);
  assert.equal(sim.moodBill({ price: 10, tip: 3, stars: 3, total: 13 }, 'sneaky').total, 5);
  console.log('story: ok');
}

// Every rank must be reachable: what rank t needs must be buildable at rank t-1, at a real price.
for (let t = 1; t < sim.TIERS.length; t++) for (const [k, v] of Object.entries(sim.TIERS[t].needs ?? {})) {
  assert.ok(v <= sim.BUILDINGS[k].max[t - 1], `rank ${sim.TIERS[t].name} needs ${k} ${v}, but rank ${sim.TIERS[t - 1].name} caps it at ${sim.BUILDINGS[k].max[t - 1]}`);
  for (let l = 1; l <= v; l++) assert.ok(Number.isFinite(sim.BUILDINGS[k].cost(l)), `${k} level ${l} has no price`);
}
for (const k of sim.BUILDING_IDS) for (let l = 1; l <= sim.BUILDINGS[k].max.at(-1); l++) assert.ok(Number.isFinite(sim.BUILDINGS[k].cost(l)), `${k} level ${l} has no price`);
console.log('ranks reachable: ok');

// The Rush shift (shift.js): a tray that never moves serves nobody and the doors shut early; a player who follows the
// most impatient guest serves a full shift; and a shift always ends.
{
  const { playShift, saveAt, COOKS } = await import('./measure.mjs');
  for (let tier = 0; tier < sim.TIERS.length; tier++) for (const seed of [77, 101, 138]) { const idle = playShift({ save: saveAt(tier), seed, cook: COOKS.good, who: 'idle' }); assert.equal(idle.coins, 0, `rank ${tier}: a tray that never moves takes nothing`); }
  for (const tier of [0, 2, 5]) {
    const idle = playShift({ save: saveAt(tier), seed: 77, cook: COOKS.good, who: 'idle' });
    assert.equal(idle.served, 0, 'an idle tray serves nobody'); assert.ok(idle.closedEarly, 'and the doors shut early'); assert.equal(idle.stars, 0);
    const out = playShift({ save: saveAt(tier), seed: 77, cook: COOKS.good, who: 'impatient' });
    assert.ok(out.served >= 6 && out.coins > 0 && out.secs < 400, `rank ${tier}: a played shift serves guests and ends (${out.served} served, ${Math.round(out.secs)} s)`);
    assert.ok(out.share === Math.round(out.coins * 0.25));
  }
  // The wheel in a Rush: three turns a shift, each with its price.
  const sh = await import('./shift.js');
  // The Pace setting: at the faster speeds a tray that never moves still takes nothing, at every rank.
  for (const speed of [1.5, 1.85]) for (let tier = 0; tier < sim.TIERS.length; tier++) for (const night of sh.nightsFor(saveAt(tier))) { const idle = playShift({ save: saveAt(tier), seed: 77, cook: COOKS.good, who: 'idle', night, speed }); assert.equal(idle.coins, 0, `pace ${speed}, ${night}, rank ${tier}: a tray that never moves takes nothing`); }
  // The catch band: a tray that arrives just after an item passed its top still scoops it; one that arrives later does not;
  // and one long frame cannot carry an item through a tray that was under it.
  { const mk = () => { const c = sim.newCatch({ need: { tomato: 1 }, seed: 3, tutorial: 'first' }); c.next = 1e9; c.items = [{ n: 0, id: 'tomato', x: 0.6, x0: 0.6, y: sim.TUNE.catchY + 0.002, vy: 0.5, drift: 0, phase: 0, spin: 0, state: 'fall' }]; return c; };
    let c = mk(); sim.stepCatch(c, -0.6, sim.DT); assert.equal(c.caught, 0); sim.stepCatch(c, 0.6, sim.DT); assert.equal(c.caught, 1, 'a late tray inside the band scoops it');
    c = mk(); for (let i = 0; i < 12; i++) sim.stepCatch(c, -0.6, sim.DT); assert.ok(c.items[0].y < sim.TUNE.catchY - sim.TUNE.catchBand); sim.stepCatch(c, 0.6, sim.DT); assert.equal(c.caught, 0, 'below the band it is gone');
    c = mk(); c.items[0].y = sim.TUNE.catchY + 0.01; c.items[0].vy = 1.2; sim.stepCatch(c, 0.6, 0.083); assert.equal(c.caught, 1, 'one 83 ms frame does not tunnel through the tray'); }
  const fresh = () => { const s = sh.newShift({ save: saveAt(4), seed: 5 }); for (let i = 0; i < 60 * 14; i++) sh.stepShift(s, sim.DT, 0); return s; };
  let s = fresh(); assert.ok(s.line.length >= 2 && s.nerve === 3);
  let e = s.line[0]; assert.ok(sh.act(s, e, 'kick_out').gone); assert.equal(s.strikes, 0, 'kicking out is not a strike'); assert.ok(!s.line.includes(e)); assert.equal(s.nerve, 2);
  e = s.line[0]; const price = e.price, robbed = sh.act(s, e, 'rob'); assert.equal(robbed.coins, Math.round(price * sh.RUSH.robTake)); assert.equal(s.strikes, 1, 'robbing is a strike'); assert.equal(s.coins, robbed.coins);
  s = fresh(); e = s.line[0]; e.left = e.full; assert.equal(sh.act(s, e, 'slap'), null, 'a guest with full patience cannot be slapped'); assert.equal(s.nerve, 3);
  sh.act(s, e, 'fridge'); const left = e.left; for (let i = 0; i < 120; i++) sh.stepShift(s, sim.DT, 0); assert.equal(e.left, left, 'a guest in the fridge loses no patience'); assert.ok(!sh.canAct(s, e, 'fridge'));
  assert.ok(sh.act(s, e, 'fight', true)); assert.ok(!sh.canAct(s, e, 'fight'), 'one fight a guest');
  assert.ok(sh.act(s, s.line[0], 'pan')); assert.equal(s.nerve, 0); for (const id of sh.ACTS) for (const g of s.line) assert.ok(!sh.canAct(s, g, id), 'no turns left');
  s = fresh(); e = s.line.find(x => sh.canAct(s, x, 'trash')); if (e) { sh.act(s, e, 'fight', true); const paid = e.price; sh.act(s, e, 'trash'); assert.ok(e.price < paid && e.payMul === sh.RUSH.fightPay, 'a won fight still pays double after the order changes'); }
  s = fresh(); e = s.line[0]; const holds = s.holds; sh.act(s, e, 'hire'); assert.equal(s.holds, holds + sh.RUSH.hireHolds); assert.ok(!sh.canAct(s, s.line[0], 'hire'), 'one hire a shift');
  s = fresh(); e = s.line[0]; sh.act(s, e, 'fight', false); assert.equal(s.strikes, 1, 'a lost fight is a strike'); assert.ok(!s.line.includes(e));
  { const o = playShift({ save: saveAt(4), seed: 31, cook: COOKS.good, who: 'impatient', use: 'cook_self' }); assert.ok(o.used >= 1 && o.served >= 6, 'cook it yourself gets used and the shift still serves'); }
  for (const night of sh.NIGHT_IDS) for (const id of sh.ACTS) for (const who of ['new', 'good']) { const o = playShift({ save: saveAt(4), seed: 31, cook: COOKS[who], who: 'greedy', use: id, random: true, night }); assert.ok(o.secs < 400, `a ${night} shift with ${id} at random ends`); }
  // Nights: each opens at its rank, a still tray takes nothing on any of them, each ends, and each has its own rising targets.
  for (const night of sh.NIGHT_IDS) for (let tier = sh.NIGHTS[night].from; tier < sim.TIERS.length; tier++) {
    const save = saveAt(tier); assert.ok(sh.nightsFor(save).includes(night));
    const idle = playShift({ save, seed: 77, cook: COOKS.good, who: 'idle', night }); assert.equal(idle.coins, 0, `${night}, rank ${tier}: a tray that never moves takes nothing`);
    const out = playShift({ save, seed: 77, cook: COOKS.good, who: 'impatient', night }); assert.ok(out.served >= 5 && out.secs < 400, `${night}, rank ${tier}: a played shift serves and ends (${out.served})`);
    const tg = sh.targets(save, night); assert.ok(tg.length === 3 && tg[0] < tg[1] && tg[1] < tg[2], `${night}, rank ${tier}: three rising targets`);
    assert.ok(sh.nightMenu(save, night).length >= 3, `${night}, rank ${tier}: at least three dishes`);
  }
  assert.deepEqual(sh.nightsFor(saveAt(0)), ['rush']); assert.deepEqual(sh.targets(saveAt(4)), sh.TARGETS[4], 'the Rush targets come from the table');
  {
    const s3 = sh.newShift({ save: saveAt(4), seed: 5, night: 'lunch' }); assert.equal(s3.secs, 70); for (let i = 0; i < 60 * 10; i++) sh.stepShift(s3, sim.DT, 0); assert.ok(s3.line.length && s3.line.every(g => g.price === Math.round(sh.setPriceFor(saveAt(4)) * (g.kind === 'rich' ? sh.RUSH.richPay : 1))), 'lunch is one set price'); assert.ok(s3.menu.every(id => sim.RECIPES[id].steps.length === 1), 'lunch dishes have one cooking step');
  }
  {
    // Missions inside a shift: every one is in the order, a tray that does nothing completes none at any rank on any
    // night, a shift that ignores the wheel completes no wheel mission, and each is offered only from its rank.
    assert.deepEqual([...sh.MISSION_ORDER].sort(), Object.keys(sh.MISSIONS).sort(), 'every mission is in the order');
    for (const night of sh.NIGHT_IDS) for (let tier = sh.NIGHTS[night].from; tier < sim.TIERS.length; tier++) for (const who of ['idle', 'park']) {
      const o = playShift({ save: saveAt(tier), seed: 77, cook: COOKS.good, who, night });
      if (who === 'idle') assert.ok(Object.values(o.done).every(v => !v), `${night}, rank ${tier}: a still tray completes no mission`);
      assert.ok(Object.entries(o.done).every(([id, v]) => !v || id === 'seat'), `${night}, rank ${tier}: a ${who} tray completes no wheel mission`);
    }
    const plain = playShift({ save: saveAt(4), seed: 31, cook: COOKS.good, who: 'impatient' });
    assert.ok(Object.entries(plain.done).every(([id, v]) => !v || id === 'seat'), 'no wheel, no wheel mission');
    const pan = playShift({ save: saveAt(4), seed: 31, cook: COOKS.good, who: 'impatient', use: 'pan' }); assert.ok(pan.done.use_pan && !pan.done.use_rob, 'banging the pan completes its mission and no other action\'s');
    assert.ok(!sh.missionsFor(saveAt(0)).includes('use_microwave') && !sh.missionsFor(saveAt(1)).includes('seat') && sh.missionsFor(saveAt(2)).length === sh.MISSION_ORDER.length, 'missions open at their rank');
    const all = sh.missionsFor(saveAt(4)), done = {}; for (let turn = 0; turn < all.length; turn++) { const id = sh.missionFor(saveAt(4), done, turn); assert.ok(id && !done[id], 'the next mission is one not yet done'); done[id] = 1; }
    assert.ok(all.includes(sh.missionFor(saveAt(4), done, 5)), 'with all done, they come round again');
    assert.equal(sh.missionFor(saveAt(4), { use_pan: 1 }, 0), 'use_slap'); assert.equal(sh.newShift({ save: saveAt(4), mission: 'bogus' }).mission, null);
    const s4 = sh.newShift({ save: saveAt(4), seed: 3, mission: 'use_pan' }); assert.equal(sh.missionDone(s4), false); for (let i = 0; i < 120; i++) sh.stepShift(s4, sim.DT, 0); sh.act(s4, s4.line[0], 'pan'); assert.ok(sh.missionHolds(s4) && !sh.missionDone(s4), 'the action alone is not enough: it needs a star'); s4.coins = sh.targets(s4.save)[0]; s4.served = 1; assert.ok(sh.missionDone(s4) && sh.result(s4).missionDone);
    for (const seed of [1, 2, 3, 4, 5, 6]) { const m = sh.newShift({ save: saveAt(2), seed, mission: 'use_microwave' }); for (let i = 0; i < 60 * 40; i++) sh.stepShift(m, sim.DT, 0); assert.ok(m.moody >= 1, 'the Microwave mission always meets a moody guest'); }
    { const m = sh.newShift({ save: saveAt(4), seed: 3, mission: 'trio' }); for (let i = 0; i < 120; i++) sh.stepShift(m, sim.DT, 0); assert.equal(sh.missionLost(m), false); sh.act(m, m.line[0], 'pan'); m.calm = 0; sh.act(m, m.line[0], 'pan'); assert.ok(m.nerve === 1 && sh.missionLost(m), 'two turns on one action: three different ones cannot be reached'); }
    assert.equal(sh.newShift({ save: saveAt(4), mission: 'constructor' }).mission, null);
    assert.ok(sh.missionPay(saveAt(0)) >= 5 && sh.missionPay(saveAt(10)) < sh.targets(saveAt(10))[0], 'a mission pays less than a star is worth');
  }
  {
    // The ladder: shifts open in rank order, each on a night and with a mission its rank allows; a still tray clears
    // none; the star lines sit where the scripted cooks say (NOTES.md pass line); a stuck cook is let through.
    const L = sh.LADDER, PACE = 'lively'; assert.equal(L.length, 12);
    L.forEach((R, i) => {
      assert.ok(i === 0 || R.from >= L[i - 1].from, 'shifts open in rank order'); assert.ok(sh.nightsFor(saveAt(R.from)).includes(R.night), `shift ${i + 1}: its night is open at its rank`);
      assert.ok(!R.mission || sh.missionsFor(saveAt(R.from)).includes(R.mission), `shift ${i + 1}: its mission is allowed at its rank`); assert.ok(!(R.night === 'lunch' && R.mission === 'use_trash'), 'no swap mission on the quick menu');
      assert.ok(R.need >= 1 && R.need <= 3 && sh.rungNeed(R, 0) === R.need && sh.rungNeed(R, 99) === 1);
      for (const tier of [R.from, sim.TIERS.length - 1]) { const idle = playShift({ save: saveAt(tier), seed: 77, cook: COOKS.good, who: 'idle', night: R.night, mission: R.mission, speed: PACE }); for (const fails of [0, 2, 4, 9]) assert.ok(!sh.rungCleared(R, idle, fails), `shift ${i + 1}, rank ${tier}: a still tray never clears it`); }
      assert.ok(sh.rungCleared(R, { stars: 1, missionDone: false }, 4) && (!R.mission ? true : !sh.rungCleared(R, { stars: 3, missionDone: false }, 3)), `shift ${i + 1}: let through after four failed tries, not before`);
    });
    assert.equal(sh.rungsOpen(saveAt(0)), 3); assert.equal(sh.rungsOpen(saveAt(1)), 6); assert.equal(sh.rungsOpen(saveAt(3)), 12);
    const runs = Array.from({ length: 30 }, (_, i) => 101 + i * 37), share = (o, f) => o.filter(f).length / o.length;
    for (const night of sh.NIGHT_IDS) for (const tier of [sh.NIGHTS[night].from, 2, 4]) {
      const sharp = runs.map(seed => playShift({ save: saveAt(tier), seed, cook: COOKS.sharp, who: 'greedy', night, speed: PACE })), fresh = runs.map(seed => playShift({ save: saveAt(tier), seed, cook: COOKS.new, who: 'greedy', night, speed: PACE }));
      const three = share(sharp, o => o.stars >= 3); assert.ok(three >= 0.15 && three <= 0.85, `${night}, rank ${tier}: a sharp cook misses three stars on some shifts and gets them on others (${three.toFixed(2)})`);
      assert.ok(share(fresh, o => o.stars >= 1) >= 0.75, `${night}, rank ${tier}: a new cook mostly gets one star`); assert.ok(share(fresh, o => o.stars >= 3) <= 0.1, `${night}, rank ${tier}: a new cook rarely gets three`);
    }
    // A new cook who means to do each mission climbs the whole ladder, no shift taking more than six tries.
    let seed = 500; L.forEach((R, i) => { let fails = 0; for (;;) {
      const use = R.mission === 'trio' ? ['pan', 'slap', 'fridge'] : R.mission?.startsWith('use_') ? R.mission.slice(4) : null, trig = Object.fromEntries([].concat(use ?? []).map(id => [id, s => (s.t > 10 ? s.line.find(e => sh.canAct(s, e, id)) : null)]));
      const o = playShift({ save: saveAt(R.from), seed: seed++, cook: COOKS.new, who: 'greedy', night: R.night, mission: R.mission, use, once: true, trig, speed: PACE });
      if (sh.rungCleared(R, o, fails)) break; assert.ok(++fails <= 6, `shift ${i + 1}: a new cook is through within six tries`);
    } });
  }
  {
    // Rush gear: each piece changes its one rule, an unknown id changes nothing, a still tray with all of it takes
    // nothing, and all of it together is an edge, not a win (NOTES.md has the sizes).
    const base = sh.newShift({ save: saveAt(4), seed: 9 }), all = sh.newShift({ save: saveAt(4), seed: 9, gear: [...sh.GEAR_IDS, 'bogus', 7] });
    assert.deepEqual(Object.keys(all.G).sort(), [...sh.GEAR_IDS].sort()); assert.equal(Object.keys(sh.newShift({ save: saveAt(4), seed: 9, gear: 'bell' }).G).length, 0);
    assert.equal(all.nerve, base.nerve + 1); assert.equal(all.holds, base.holds + 1); assert.equal(all.secs, base.secs + 6);
    base.buzz = all.buzz = 4; assert.ok(sh.buzzPay(all) > sh.buzzPay(base));
    assert.ok(Math.abs(sim.trayLean(0)) === 0); assert.ok(sim.trayLean(0.05) < 0 && sim.trayLean(-0.05) > 0 && Math.abs(sim.trayLean(9)) === 0.25 && Math.abs(sim.trayLean(-9)) === 0.25, 'the tray leans back from its motion, never past a quarter of a radian');
    // Relief gear divides one scalar: the fan the share of unwanted food, the mitts widen a window about its middle.
    assert.ok(Math.abs(sh.decoyShare(0) - 0.18) < 1e-9 && Math.abs(sh.decoyShare(0, true) - 0.12) < 1e-9 && Math.abs(sh.decoyShare(40, true) - 0.4 / 1.5) < 1e-9, 'the fan takes a third off the roll for unwanted food');
    for (const h of [0, 5, 11, 18, 40]) { assert.ok(Math.abs(sh.decoyShare(h, true) * sh.RELIEF.fan - sh.decoyShare(h)) < 1e-9, 'the fan divides the unwanted share'); assert.ok(sh.decoyShare(h + 1, true) >= sh.decoyShare(h, true), 'and it still climbs with hardness'); }
    assert.equal(sh.newShift({ save: saveAt(8), seed: 3, gear: ['fan'] }).sky.fall, sh.newShift({ save: saveAt(8), seed: 3 }).sky.fall, 'the fan costs no time');
    { const b = sim.fryBand(2, 1), w = sim.widen(b, sh.RELIEF.mitts); assert.ok(Math.abs((w[1] - w[0]) / (b[1] - b[0]) - 1.2) < 1e-9 && Math.abs(w[0] + w[1] - b[0] - b[1]) < 1e-9, 'the mitts widen a window by a fifth about its middle'); const e = sim.widen([0.9, 1], 3); assert.ok(e[0] >= 0 && e[1] <= 1); }
    for (const id of sh.GEAR_IDS) assert.ok(sh.GEAR[id].cost > 0 && sh.GEAR[id].tier >= 0 && sh.GEAR[id].tier < sim.TIERS.length && sh.GEAR[id].icon);
    assert.equal(playShift({ save: saveAt(4), seed: 77, cook: COOKS.good, who: 'idle', gear: sh.GEAR_IDS, speed: 1.5 }).coins, 0, 'a still tray with all the gear takes nothing');
    const runs = Array.from({ length: 30 }, (_, i) => 101 + i * 37), avg = gear => runs.reduce((n, seed) => n + playShift({ save: saveAt(4), seed, cook: COOKS.sharp, who: 'greedy', gear, speed: 1.5 }).coins, 0) / runs.length;
    const gain = avg(sh.GEAR_IDS.filter(id => sh.GEAR[id].tier <= 4)) / avg([]) - 1;   /* the gear a rank 4 save can own */
    assert.ok(gain > 0.05 && gain < 0.25, `all the gear is worth 5 to 25% to a sharp cook on these shifts (${gain.toFixed(2)})`);
    // The difficulty gradient (NOTES, 2026-11-28). Every scalar starts easy, hardens most in the first ranks, never
    // stops hardening, and never passes its floor in human units, even at the Wild pace in a Rush with no end of days.
    {
      const at = (t, days = 0) => sim.gradeOf({ ...saveAt(t), dayAtTier: days }), far = 50, W = sim.rushOf('wild', far), long3 = sim.gradeOf({ ...saveAt(3), dayAtTier: 1000, day: 1000 }), W3 = sim.rushOf('wild', long3);
      const fallS = (D, P = { catch: 1 }, tw = null) => sim.TUNE.start / (sim.fallSpeed(D, tw) * P.catch), fryMs = (D, stove, P = { cook: 1 }) => { const b = sim.fryBand(stove, D); return (b[1] - b[0]) / sim.fryRate(D, P.cook) * 1000; };
      const dialMs = (D, micro, P = { cook: 1 }) => { const b = sim.microBand(micro, D); return (b[1] - b[0]) / sim.microSpeed(D, P.cook) * 1000; };
      assert.equal(at(0), 0); assert.ok(fallS(0) > 2.6 && fryMs(0, 1) > 500 && dialMs(0, 1) > 290, 'the first day is easy');
      const scalars = { fall: D => fallS(D), gap: D => sim.fallEvery(D), fry: D => fryMs(D, 3), dial: D => dialMs(D, 3), edge: D => sim.knifeReach(3, D), tray: D => sim.trayEase(D), strike: D => -sim.knifeSlow(D) };
      for (const [name, f] of Object.entries(scalars)) {
        for (let t = 1; t < sim.TIERS.length; t++) assert.ok(f(at(t)) < f(at(t - 1)), `${name} is harder at rank ${t} than at ${t - 1}`);
        assert.ok(f(at(0)) - f(at(2)) > 1.5 * (f(at(8)) - f(at(10))), `${name} hardens most in the first ranks`);
        assert.ok(f(far) < f(at(10, 10)), `${name} never stops hardening`);
      }
      // On a 320 by 568 phone the ticket rail leaves 0.85 of the lane in view (walks/looks.mjs measures it).
      // The worst a save can really reach: top rank, a thousand days played, Wild, Rush.
      { const top = sim.gradeOf({ ...saveAt(10), dayAtTier: 1000, day: 1000 }), seen = fallS(top, sim.rushOf('wild', top), sim.twistFor(10)) / 1.05 /* the fastest a fork is thrown (shift.js) */ * 0.85 / sim.TUNE.start; assert.ok(seen > 0.45, `food is in view under the tickets for ${seen.toFixed(3)} s at worst`); }
      assert.ok(fallS(far, W, sim.twistFor(10)) > 0.55, 'food never crosses the sky in under 0.55 s'); assert.ok(sim.fallEvery(far) / W.catch > 0.22);
      assert.ok(fryMs(far, 7, W) > 140 && fryMs(long3, 1, W3) > 150, 'the fry window never closes: the limit with a full stove, and the worst a save can really reach (rank 3 for a thousand days, first stove, Wild Rush)'); assert.ok(dialMs(far, 7, W) > 110);
      assert.ok(dialMs(long3, 1, W3) > 110, 'the dial window in the worst state a save can reach');
      // Progress never steps back: not on a promotion after any number of days, not with more days, not at the top.
      for (let t = 0; t < sim.TIERS.length - 1; t++) for (const days of [0, 3, 10, 40]) { const a = { ...saveAt(t), dayAtTier: days, day: days + 5 }, b = { ...saveAt(t + 1), dayAtTier: 0, day: days + 5 }; assert.ok(sim.hardness(b) >= sim.hardness(a) - 1e-9, `promotion from rank ${t} after ${days} days`); assert.ok(sim.hardness({ ...a, dayAtTier: days + 1, day: days + 6 }) > sim.hardness(a)); }
      assert.ok(sim.gradeOf({ ...saveAt(10), dayAtTier: 80, day: 200 }) > sim.gradeOf({ ...saveAt(10), dayAtTier: 79, day: 199 }), 'the top rank keeps hardening');
      assert.equal(sim.gradeOf({ ...saveAt(6), tutorial: false }), 0, 'the tutorial sits at the start whatever the save says'); assert.ok(sim.forkEvery(far) >= 0.7 && sim.forkEvery(1) < sim.forkEvery(0));
      // The Rush multiplier is on the gradient: faster than a day at every pace and every D, always rising, near the
      // named figure at the owner's own state, and bounded.
      for (const [id, p] of Object.entries(sim.PACES)) for (let D = 0; D <= 3; D += 0.05) { const r = sim.rushOf(id, D), n = sim.rushOf(id, D + 0.05); assert.ok(r.catch > p.day.catch && r.cook > p.day.cook, `a Rush multiplies at ${id} D ${D}`); assert.ok(n.catch > r.catch && n.cook > r.cook, 'and more with D'); assert.ok(r.catch < p.rush.catch[1] && r.cook < p.rush.cook[1], 'under its limit'); }
      { const mine = sim.rushOf('lively', sim.gradeOf({ ...saveAt(1), dayAtTier: 3, day: 6 })).catch; assert.ok(mine > 1.55 && mine < 1.65, `rank 1 Lively Rush near 1.6 (${mine.toFixed(3)})`); assert.ok(sim.rushOf('lively', 0).catch >= 1.45, 'a Rush starts harder than the story (the owner, 2026-11-29)'); }
      assert.ok(1000 / sim.trayEase(far) < 45 && sim.knifeSlow(far) <= 1.4 && sim.knifeReach(1, far) > 0.012, 'the tray and knife stay close to the finger');
      assert.ok(fallS(at(1), sim.rushOf('lively', at(1))) < fallS(at(1)) / 1.4 && sim.fryRate(1, 1.2) > sim.fryRate(1), 'a Rush multiplies rates');
      assert.ok(sim.gradeOf(saveAt(5), 'calm') < sim.gradeOf(saveAt(5)) && sim.gradeOf(saveAt(5), 'nonsense') === sim.gradeOf(saveAt(5)), 'Calm climbs slower; an unknown pace is Lively');
      const tut = sim.newCatch({ need: { tomato: 1 }, hard: 30, tutorial: true, speed: 1.85 }), real = sim.newCatch({ need: { tomato: 1 }, hard: 0 }); assert.ok(tut.fall < real.fall * 1.9, 'a tutorial catch ignores the pace');
    }
  }
  // Switching freely (a setting): the sky waits while the cook is at a station and falls while they are away from it;
  // the guest at the counter keeps waiting and the tip is set at the serve; the shift ends only after the left dish is served.
  { const s = sh.newShift({ save: saveAt(4), seed: 5, juggle: true }); for (let i = 0; i < 60 * 14; i++) sh.stepShift(s, sim.DT, 0);
    assert.ok(s.juggle && !sh.newShift({ save: saveAt(4), seed: 5 }).juggle && s.sky.items.length, 'switching is off unless asked for');
    const e = s.line[0]; e.ready = true; const n = s.sky.items.length; assert.ok(sh.startCook(s, e)); assert.equal(s.sky.items.length, n, 'the sky is kept, not cleared');
    const ys = s.sky.items.map(it => it.y), left = e.left; for (let i = 0; i < 60; i++) sh.stepShift(s, sim.DT, 0);
    assert.deepEqual(s.sky.items.slice(0, ys.length).map(it => it.y), ys, 'the sky does not move while the cook is at a station'); assert.ok(e.left < left, 'the guest at the counter keeps waiting');
    s.away = 'fry'; for (let i = 0; i < 30; i++) sh.stepShift(s, sim.DT, 0); assert.ok(s.sky.items.some((it, i) => ys[i] != null && it.y !== ys[i]) || s.sky.items.length !== ys.length, 'away from the dish, the sky falls');
    e.left = 0.1 * e.full; const b = sh.finish(s, 1); assert.equal(e.tipShare, 0, 'the tip is set at the serve'); assert.ok(b.tip === 0 && s.at === null);
    const s2 = sh.newShift({ save: saveAt(4), seed: 5, juggle: true }); for (let i = 0; i < 60 * 14; i++) sh.stepShift(s2, sim.DT, 0);
    const f = s2.line[0]; f.ready = true; sh.startCook(s2, f); s2.away = 'chop'; s2.line = []; s2.t = s2.secs; for (let i = 0; i < 30; i++) sh.stepShift(s2, sim.DT, 0);
    assert.ok(!s2.doors && !s2.over, 'the doors close but the shift waits for the left dish'); sh.finish(s2, 1); sh.stepShift(s2, sim.DT, 0); assert.ok(s2.over); }
  console.log('rush: ok');
}

// Rare visitors (tester t1, 2026-12-01): about 4% of guests are a famous chef and 3% bring a robber (from the Diner); dishes and
// moods stay as they were; the first guest is never one; a famous chef never also has a mood. Strict guests and the chef's verdict.
{
  let guests = 0, plain = 0, critics = 0, robbers = 0;
  for (let seed = 1; seed <= 4000; seed++) {
    const S = { ...sim.newSave(), tutorial: true, tier: 3, built: { ...sim.newSave().built, tables: 3 } };
    const plan = sim.dayPlan(S, seed), rare = sim.rareGuests(plan, seed, S.tier);
    assert.deepEqual(rare.map(p => [p.recipe, p.mood]), plan.map(p => [p.recipe, p.mood]), 'dishes and moods unchanged');
    assert.ok(!rare[0].critic && !rare[0].robber, 'never the first guest');
    assert.ok(rare.every(p => !(p.critic && p.mood)), 'a famous chef has no mood');
    guests += plan.length - 1; plain += plan.filter((p, i) => i > 0 && !p.mood).length; critics += rare.filter(p => p.critic).length; robbers += rare.filter(p => p.robber).length;
    assert.ok(!sim.rareGuests(plan, seed, 0).some(p => p.robber), 'no robbers at the food cart');
  }
  const c = critics / plain, r = robbers / guests;
  assert.ok(c > 0.03 && c < 0.045, `famous chef rate ${c}`); assert.ok(r > 0.02 && r < 0.035, `robber rate ${r}`);
  assert.ok(sim.criticPleased([1, 1]) && !sim.criticPleased([1, 0.7]) && !sim.criticPleased([1, 0]) && !sim.criticPleased([]));
  assert.ok(sim.strictMissed([['chop', 1], ['fry', 0.95]]) && !sim.strictMissed([['chop', 0.5], ['fry', 1]]) && sim.strictMissed([['blend', 0.9]]) && !sim.strictMissed([['micro', 1]]) && !sim.strictMissed([]));
  assert.equal(sim.halfOf(41), 20);
  console.log(`rare visitors: ok (famous chef ${(c * 100).toFixed(1)}% of guests without a mood, robber ${(r * 100).toFixed(1)}%)`);
}

// A code review's findings (2026-12-14): each check fails on the rule as it was.
{
  const sh = await import('./shift.js'), story = await import('./story.js'), { saveAt } = await import('./measure.mjs');
  const beats = JSON.parse(readFileSync(new URL('./story/beats.json', import.meta.url)));
  { // A shift that served nobody earns no star and no mission, however many coins the wheel brought in; the HUD counts the same.
    const s = sh.newShift({ save: saveAt(5), seed: 3, mission: 'use_pan' }); for (let i = 0; i < 120; i++) sh.stepShift(s, sim.DT, 0);
    sh.act(s, s.line[0], 'pan'); s.coins = 1e4;
    assert.equal(sh.result(s).stars, 0, 'no dish served, no star'); assert.equal(sh.missionDone(s), false, 'no dish served, no mission'); assert.equal(sh.starsOf(s), 0, 'the HUD counts no star');
    s.served = 1; assert.equal(sh.result(s).stars, 3); assert.ok(sh.missionDone(s)); assert.equal(sh.starsOf(s), 3);
  }
  { // A guest in a fist fight with the cook does not walk out during it: the won fight still pays.
    const s = sh.newShift({ save: saveAt(4), seed: 5 }); for (let i = 0; i < 60 * 14; i++) sh.stepShift(s, sim.DT, 0);
    const e = s.line[0]; e.fighting = true; e.left = 0.1; for (let i = 0; i < 60; i++) sh.stepShift(s, sim.DT, 0);
    assert.ok(s.line.includes(e), 'a guest in a fight stays seated'); e.fighting = false;
    const price = e.price; assert.ok(sh.act(s, e, 'fight', true)); assert.equal(e.price, price * sh.RUSH.fightPay);
  }
  { // An open mission saved under an older definition takes the current one, keeping its progress; a Wheel mission needs its mood.
    const sv = { ...saveAt(4), story: { seen: ['r2d2_heckler', 'r4d4_vane_cooks'], open: [{ id: 'm_chill_out', text: 'old', goal: { type: 'wheel_use', action: 'fridge', n: 1 }, reward: 40, got: 0, needsMood: 'rude' }], done: [], choice: {} } };
    story.reopen(sv, beats);
    const chill = sv.story.open.find(o => o.id === 'm_chill_out'); assert.equal(chill.goal.then, 'serve', 'the saved goal takes the current definition');
    const c0 = sv.coins; story.count(sv, { type: 'wheel', action: 'fridge', mood: null, who: 'a' }); assert.equal(sv.coins, c0, 'the Fridge on a calm guest pays nothing');
    story.count(sv, { type: 'wheel', action: 'cook_self', mood: null, who: 'b' }); assert.ok(sv.story.open.some(o => o.id === 'm_vane_cooks'), 'Cook it! on a calm guest does not finish a picky-guest mission');
    story.count(sv, { type: 'wheel', action: 'cook_self', mood: 'picky', who: 'c' }); assert.ok(!sv.story.open.some(o => o.id === 'm_vane_cooks'), 'on a picky guest it does');
  }
  { // An armed "then feed" mission does not outlive the run it was armed in: not through a reload, not into the next day.
    const st = story.clean({ seen: [], open: [{ id: 'm_chill_out', text: 't', goal: { type: 'wheel_use', action: 'fridge', n: 1, then: 'serve' }, reward: 40, got: 0, needsMood: 'rude', armed: '3:0' }], done: [], choice: {} });
    assert.equal(st.open[0].armed, undefined, 'loading drops the armed guest');
    const sv = { ...saveAt(2), story: st }; story.count(sv, { type: 'wheel', action: 'fridge', mood: 'rude', who: '3:0' }); story.disarm(sv);
    const c0 = sv.coins; story.count(sv, { type: 'serve', who: '3:0' }); assert.equal(sv.coins, c0, 'a new run starts disarmed');
  }
  { // A mission a card opens today is in today's plan: its mood and its dish.
    const sv = { ...saveAt(2), dayAtTier: 1, story: { seen: beats.filter(b => b.rank < 2 || (b.rank === 2 && b.day < 2)).map(b => b.id), open: [], done: [], choice: {} } };
    const cards = story.due(sv, beats).cards; assert.ok(cards.some(b => b.id === 'r2d2_heckler'));
    assert.ok(story.wantedMoods(sv, cards).includes('rude'), 'the mood of a mission opened today is wanted today');
    const dishCard = beats.find(b => b.mission?.goal.type === 'dish'); assert.ok(story.wantedDishes({ ...saveAt(0), story: { seen: [], open: [], done: [], choice: {} } }, [dishCard]).includes(dishCard.mission.goal.dish), 'and the dish');
    assert.deepEqual(story.wantedMoods(sv, [beats.find(b => b.id === 'r2d2_heckler')].map(b => ({ ...b, mission: { ...b.mission, goal: { type: 'nope' } } }))), [], 'a mission the game cannot count is not wanted');
  }
  console.log('review fixes: ok');
}

// Lunch races (rival.js): three flags or no race, never the opener or a rare guest, and the day model's edges.
{
  const rv = await import('./rival.js');
  for (let seed = 1; seed < 400; seed++) {
    const plan = Array.from({ length: 4 + (seed % 9) }, (_, i) => ({ critic: seed % 7 === 0 && i % 2 === 1 ? 1 : 0, robber: seed % 5 === 0 && i === 2 }));
    const torn = rv.markTorn(plan, seed);
    assert.ok(torn.length === 0 || torn.length === rv.TORN, 'a race has three flags or does not happen');
    assert.ok(torn.every(i => i > 0 && !plan[i].critic && !plan[i].robber), 'never the opener, a famous chef or a robber');
    assert.deepEqual(torn, rv.markTorn(plan.map(p => ({ ...p })), seed), 'same day, same flags');
  }
  assert.deepEqual(rv.markTorn([{}, {}, { critic: 1 }], 3), [], 'two guests to flag: no race');
  const dayOf = (service, policy, time) => rv.simulateRivalDay({ tier: 2, seats: 3, n: 5, service: () => service, torn: [1, 2, 4], policy, patience: 89, arriveEvery: 23.8, time });
  assert.equal(dayOf(10, 'flag').mine, 3, 'a fast cook takes every flag');
  assert.equal(dayOf(10, 'flag', 1).mine, 0, 'a flag that runs out in the line is the rival\'s');
  const slow = dayOf(60, 'flag'); assert.equal(slow.mine + slow.theirs, 3, 'every flag is counted once');
  /* the flag stops at the plate: a dish plated just inside the time wins though the cook is busy for 5 s more */
  assert.equal(rv.simulateRivalDay({ tier: 2, seats: 3, n: 2, service: () => 30, torn: [1], policy: 'auto', patience: 200, arriveEvery: 1, time: 62 }).mine, 1, 'plated in time counts');
  assert.equal(rv.simulateRivalDay({ tier: 2, seats: 3, n: 2, service: () => 30, torn: [1], policy: 'auto', patience: 200, arriveEvery: 1, time: 52 }).mine, 0, 'plated late does not');
  console.log('lunch races: ok');
}
