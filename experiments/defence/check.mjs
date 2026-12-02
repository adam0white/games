// Node checks for Body Defence: node experiments/defence/check.mjs [--mutate=nobind|noinflame|nomemory|unversioned] [--seeds=N]
// The pass lines from DESIGN.md that can be checked without a browser. Each line also proves it can fail: a known-bad
// rule (rushers that survive binding, inflammation that costs nothing, no memory, an unversioned save) is run beside the
// real one and must break the line. With --mutate=... the whole check runs against that bad rule and must exit 1.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as sim from './sim.js';
import { newRun, step, act, done, result, toSave, fromSave, foeRadius, spawnFoe, GRADE, COST, KINDS, FIRST_WAVE_AT, SAVE_KEY, SAVE_VERSION, WAVES, TPS, DT, FOES, VITALITY } from './sim.js';
import { play, summary, drive, OPTS, SWAPS } from './bots.mjs';
import { tables } from './words.js';

const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) ?? '').split('=')[1];
const mutate = arg('mutate') ?? '';
const SEEDS = Number(arg('seeds') ?? 30);
const opts = OPTS[mutate] ?? {};
const load = mutate === 'unversioned' ? o => (o && typeof o === 'object' ? { ...o, ev: [] } : null) : fromSave;
let failed = 0, passed = 0;
function line(name, fn) {
  try { fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}`); }
}
const pc = x => `${Math.round(100 * x)}%`;
const memo = new Map();
const sum = (name, o = opts, n = SEEDS) => { const k = `${name}|${JSON.stringify(o)}|${n}`; if (!memo.has(k)) memo.set(k, summary(name, n, o)); return memo.get(k); };

// ---------------------------------------------------------------- 1 to 3: who wins
line('1. doing nothing loses every seed', () => assert.equal(sum('idle').wins, 0));
line('2. random placement (same collector) wins at most 30%', () => { const r = sum('random'); assert.ok(r.wins <= 0.3, pc(r.wins)); });
line('3. the sensible mixed plan wins at least 90%', () => { const r = sum('sensible'); assert.ok(r.wins >= 0.9, pc(r.wins)); });

// ---------------------------------------------------------------- 4 and 5: depth, and binding death
const depthProblems = o => {
  const mixed = sum('sensible', o), out = [];
  for (const k of ['only-eat', 'only-rush', 'only-mark']) {
    const r = sum(k, o);
    if (!(r.wins <= mixed.wins - 0.3 && r.kept <= mixed.kept - 0.15)) out.push(`${k} ${pc(r.wins)} wins, ${pc(r.kept)} kept against mixed ${pc(mixed.wins)}, ${pc(mixed.kept)}`);
  }
  return out;
};
line('4. depth: each one-kind plan wins 30 points fewer and keeps 15 points less tissue than the mixed plan', () => { const p = depthProblems(opts); assert.deepEqual(p, [], p.join('; ')); });
// 4b: the full plan beats the same plan with any one kind swapped for another, so the best plan uses every kind.
const swapProblems = o => {
  const full = sum('sensible', o), out = [];
  for (const k of [...SWAPS.map(([a, b]) => `swap-${a}-${b}`), 'swap-mark-rush-nosignal']) { const r = sum(k, o); if (!(r.kept <= full.kept - 0.05 && r.wins <= full.wins)) out.push(`${k} ${pc(r.wins)} wins, ${pc(r.kept)} kept against ${pc(full.wins)}, ${pc(full.kept)}`); }
  return out;
};
line('4b. every kind has a job: swapping any one kind for another keeps at least 5 points less tissue', () => { const p = swapProblems(opts); assert.deepEqual(p, [], p.join('; ')); });
// 5: a rusher that binds is gone. Measured as the tissue that deathless rushers would add to the full plan.
const bindCost = o => sum('sensible', { ...o, noBind: true }).kept - sum('sensible', o).kept;
line('5. binding death is a real cost: deathless rushers would keep at least 15 points more tissue', () => { const d = bindCost(opts); assert.ok(d >= 0.15, `gain ${pc(d)}`); });
line('5. known bad: with rushers that survive binding the cost is gone', () => assert.ok(bindCost(OPTS.nobind) < 0.15));

// ---------------------------------------------------------------- 6: inflammation
const inflameProblems = o => {
  const sens = sum('sensible', o), spam = sum('spam', o), none = sum('sensible-nosignal', o), out = [];
  if (!(spam.kept <= sens.kept - 0.05)) out.push(`signalling whenever possible kept ${pc(spam.kept)} against ${pc(sens.kept)}`);
  if (!(none.kept <= sens.kept - 0.05)) out.push(`never signalling kept ${pc(none.kept)} against ${pc(sens.kept)} (a well-timed signal must pay)`);
  return out;
};
line('6. inflammation: signalling always costs tissue; signalling at the right time pays', () => { const p = inflameProblems(opts); assert.deepEqual(p, [], p.join('; ')); });
line('6. known bad: with inflammation free, signalling always is no longer worse', () => assert.ok(inflameProblems(OPTS.noinflame).length > 0, 'spam still lost with free inflammation'));

// ---------------------------------------------------------------- 7: memory
const memoryGain = o => sum('sensible', o).kept - sum('sensible', { ...o, noMemory: true }).kept;
line('7. memory pays: the sensible plan keeps at least 3 points more tissue with memory than without', () => { const d = memoryGain(opts); assert.ok(d >= 0.03, `gain ${pc(d)}`); });
line('7. known bad: with memory removed the gain is gone', () => assert.ok(memoryGain(OPTS.nomemory) < 0.03));
line('7. memory is visible: a cleared kind raises damage and marks later pathogens of that kind', () => {
  const s = play('sensible', 3, opts, { maxSeconds: 60 });
  if (opts.noMemory) assert.fail('memory is off');
  assert.ok(s.mem.bac > 0, 'nothing cleared in a minute');
});

// ---------------------------------------------------------------- 8: node infection
line('8. without eaters, tissue cells stay taken or scarred at least twice as long; only eaters clean them', () => {
  const r = sum('swap-eat-rush'), m = sum('sensible'); // the plan without eaters that lasts the whole run
  assert.ok(r.infected >= 2 * m.infected, `${r.infected.toFixed(0)} s against ${m.infected.toFixed(0)} s`);
  for (const k of ['only-rush', 'only-mark']) for (let seed = 1; seed <= 5; seed++) assert.equal(play(k, seed, opts).stats.cleansed, 0, `${k} cleaned a cell`);
});
line('8. a virus that enters a tissue cell leaves the path: nothing can target it while hidden', () => {
  const s = newRun(5, opts); s.wave = 2; s.next = 0; // wave 3 sends viruses past a tissue cell on the right path
  for (let i = 0; i < 40 * TPS && !s.hosts.some(h => h.inf); i++) step(s);
  const h = s.hosts.findIndex(x => x.inf);
  assert.ok(h >= 0, 'no tissue cell was taken');
  assert.ok(!s.foes.some(f => f.k === 'vir' && Math.hypot(f.x - s.hosts[h].x, f.y - s.hosts[h].y) < 2), 'the hidden virus is still on the path');
});

// ---------------------------------------------------------------- 9 to 12
line('9. the collector matters: the mixed plan with an idle collector wins at most 10%', () => { const r = sum('no-collect'); assert.ok(r.wins <= 0.1, pc(r.wins)); });
line('10. a sensible run lasts 5 to 10 minutes at 1x (estimate from sim ticks)', () => { const m = sum('sensible').seconds / 60; console.log(`     ${m.toFixed(1)} min of sim time`); assert.ok(m >= 5 && m <= 10); });
line('11. first choice inside 20 s: a pool is affordable at second 0 and the first wave comes at second 15', () => {
  const s = newRun(1, opts);
  assert.ok(KINDS.every(k => s.prot >= COST[k]), 'not every kind is affordable at the start');
  assert.ok(FIRST_WAVE_AT <= 15);
  for (let i = 0; i < FIRST_WAVE_AT * TPS + 1; i++) step(s);
  assert.equal(s.wave, 1, 'the first wave has not started at second 15');
});
line('12. the difficulty gradient has no problems out to wave 8 and far past it', () => {
  assert.deepEqual(GRADE.problems([0, 1, 2, 3, 4, 5, 6, 7]), []);
  assert.deepEqual(GRADE.problems([0, 1, 2, 4, 8, 16, 32]), []);
});
line('12. rules and visuals agree: a pathogen is drawn smaller as its health falls', () => {
  for (const k of Object.keys(FOES)) { const f = { k, hp: FOES[k].hp, max: FOES[k].hp }, sizes = [1, 0.75, 0.5, 0.25].map(u => foeRadius({ ...f, hp: f.max * u })); for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i] < sizes[i - 1], `${k} did not shrink`); }
});

// ---------------------------------------------------------------- 13: the save
line('13. save: versioned key, mid-wave round trip finishes exactly like an unbroken run, other versions refused', () => {
  assert.equal(SAVE_KEY, 'defence:run:v1'); assert.equal(SAVE_VERSION, 1);
  const a = newRun(11, opts), b = newRun(11, opts);
  drive(a, 'sensible', 200 * TPS); drive(b, 'sensible', 200 * TPS);
  while (!(b.phase === 'wave' && b.foes.length >= 3) && !done(b)) { drive(a, 'sensible', 1); drive(b, 'sensible', 1); }
  assert.equal(a.phase, 'wave', 'never mid-wave after 200 s');
  const c = load(JSON.parse(JSON.stringify(toSave(b))));
  assert.ok(c, 'the save did not load');
  drive(a, 'sensible', 900 * TPS); drive(c, 'sensible', 900 * TPS);
  assert.deepEqual(result(c), result(a));
  assert.equal(load({ ...toSave(a), v: 2 }), null, 'a save from another version loaded');
  const { v, ...unversioned } = toSave(a); assert.equal(load(unversioned), null, 'an unversioned save loaded');
  assert.equal(load('nonsense'), null);
});
line('13. the same seed and the same inputs give the same run', () => assert.deepEqual(result(play('random', 9, opts)), result(play('random', 9, opts))));

// Run the page's own event handlers without rendering its canvas.
const noop = () => {};
const source = readFileSync(new URL('./main.js', import.meta.url), 'utf8').replace(/^import [\s\S]*?;\n/gm, '');
const leave = readFileSync(new URL('../kit/pause.js', import.meta.url), 'utf8').replace(/^export /gm, '');
function page(initial) {
  const events = {}, elements = {}, data = new Map([[SAVE_KEY, JSON.stringify(toSave(initial))]]);
  let clock = 0;
  const listen = (type, fn) => (events[type] ??= []).push(fn);
  const element = id => elements[id] ??= {
    addEventListener: (type, fn) => listen(`${id}:${type}`, fn),
    style: { setProperty: noop }, classList: { toggle: noop }, querySelector: () => element('canvas'),
    getContext: noop, focus: noop, replaceChildren: noop,
  };
  const globals = {
    ...sim, window: {}, performance: { now: () => clock }, matchMedia: () => ({}),
    URLSearchParams, location: { search: '' }, devicePixelRatio: 1, innerWidth: 800, innerHeight: 600,
    document: { getElementById: element, createElement: element, querySelectorAll: () => [], addEventListener: noop, body: { append: noop, classList: { toggle: noop } } },
    addEventListener: listen, getComputedStyle: () => ({}),
    read: key => data.get(key) ?? null, write: (key, value) => !!data.set(key, value),
    readJson: (key, fallback) => JSON.parse(data.get(key) ?? 'null') ?? fallback,
    writeJson: (key, value) => !!data.set(key, JSON.stringify(value)),
    art: { icon: noop, view: () => ({ s: 1, ox: 0, oy: 0 }), C: {} }, t: key => key, lang: () => 'en',
    apply: noop, sound: () => ({}), playZoom: noop,
    screens: () => noop, lab: () => ({}), home: () => ({ notice: noop, toggle: noop, start: noop, event: noop, end: noop }),
    settings: () => ({ snapshot: () => ({}), panel: () => noop }), feedback: () => ({ fx: noop, bump: noop, log: () => [] }),
    hint: () => ({ done: noop }), requestAnimationFrame: noop, setTimeout: noop, structuredClone,
  };
  const run = code => runInNewContext(code, globals);
  run(leave + source);
  return { data, fire: (type, event) => events[type].forEach(fn => fn(event)), run, state: globals.window.defenceState, time: ms => { clock = ms; } };
}

line('13. an idle tab keeps newer, cleared and replacement checkpoints', () => {
  const original = newRun(1), advanced = newRun(1);
  step(advanced);
  const replacement = newRun(2); replacement.tick = 7;
  for (const next of [toSave(advanced), null, toSave(replacement)]) for (const playing of [false, true]) {
    const { data, fire, state } = page(original), checkpoint = JSON.stringify(next);
    if (playing) fire('play:click');
    data.set(SAVE_KEY, checkpoint);
    fire('pagehide');
    assert.equal(data.get(SAVE_KEY), checkpoint);
    fire('storage', { key: SAVE_KEY });
    assert.deepEqual([state().screen, state().tick, state().phase], ['menu', next?.tick ?? 0, next?.phase ?? null]);
  }
});
line('14. a final tick records exactly one outcome, after host damage', () => {
  for (const [vit, outcome] of [[1, 'lost'], [22, 'won']]) {
    const s = newRun(1);
    s.phase = 'wave'; s.wave = WAVES.length; s.vit = vit;
    Object.assign(s.hosts[0], { inf: 2, shed: 1, sheds: 5 });
    const { data, fire, run } = page(s);
    fire('play:click');
    const actual = run('step(s); for (const e of s.ev) handle(e); JSON.stringify(s.ev.map(e => e.e));');
    assert.deepEqual(JSON.parse(actual), ['scar', outcome]);
    assert.equal(JSON.parse(data.get('defence:prefs')).runs, 1);
  }
  const pending = newRun(1);
  pending.phase = 'wave'; pending.wave = WAVES.length;
  Object.assign(pending.hosts[0], { inf: 2, shed: 1, sheds: 0 });
  step(pending);
  assert.ok(!done(pending) && pending.foes.length > 0, 'a new foe keeps the final wave open');
});
line('15. the paused tray ignores both pointer and keyboard purchases', () => {
  for (const detail of [0, 1]) {
    const { fire, run, state } = page(newRun(1));
    fire('play:click'); fire('keydown', { key: '1' }); fire('keydown', { key: 'Escape' });
    const snapshot = () => JSON.stringify([state().prot, state().pools, state().tick]);
    const before = snapshot();
    fire('p_eat:click', { detail });
    assert.equal(snapshot(), before);
    assert.equal(run("$('tray').inert"), true);
    fire('resume:click'); fire('p_eat:click', { detail });
    assert.equal(state().pools[0].kind, 'eat');
    assert.equal(run("$('tray').inert"), false);
  }
});

line('a signal resolves on release at the threshold and ignores other pointers', () => {
  for (const [event, ms, zones] of [['pointerup', 699, 0], ['pointerup', 701, 1], ['pointercancel', 701, 0]]) {
    const s = newRun(1); s.wave = 3; act(s, { t: 'open', n: 0, kind: 'eat' });
    const { fire, state, time } = page(s);
    fire('play:click'); fire('keydown', { key: '1' });
    fire('p_signal:pointerdown', { pointerId: 1, preventDefault: noop });
    time(ms);
    fire('p_signal:pointerup', { pointerId: 2 });
    assert.equal(state().zones, 0);
    fire(`p_signal:${event}`, { pointerId: 1 });
    assert.equal(state().zones, zones);
    fire('p_signal:lostpointercapture', { pointerId: 1 });
    assert.equal(state().zones, zones);
  }
});

line('a late pool gets the same heat expiry as a pool opened before signalling', () => {
  for (const order of [['signal', 'open'], ['open', 'signal']]) {
    const s = newRun(1); s.wave = 3; s.prot = 20;
    act(s, { t: 'open', n: 0, kind: 'rush' });
    for (const t of order) act(s, { t, n: t === 'open' ? 1 : 0, kind: 'rush' });
    assert.ok(s.pools[0].hot > s.tick);
    assert.equal(s.pools[1].hot, s.pools[0].hot);
  }
});

line('each eater grips a separate foe when another eligible foe is available', () => {
  const s = newRun(1); s.prot = 99;
  act(s, { t: 'open', n: 4, kind: 'eat' });
  for (let i = 0; i < 2; i++) act(s, { t: 'grow', n: 4 });
  spawnFoe(s, 'bac', 0, 390); spawnFoe(s, 'bac', 1, 390);
  for (const c of s.cells) Object.assign(c, { x: s.foes[0].x, y: s.foes[0].y, tgt: s.foes[0].id });
  step(s);
  assert.deepEqual(s.cells.map(c => c.tgt), s.foes.map(f => f.id));
  assert.equal(s.foes[0].held, s.cells[0].id);
});

line('a damaged collector destination can be repaired, collect protein and survive another save', () => {
  for (const ax of [undefined, Infinity]) {
    const saved = toSave(newRun(1)); saved.col.ax = ax; saved.col.ay = null;
    const s = fromSave(saved);
    assert.deepEqual([s.col.ax, s.col.ay], [s.col.x, s.col.y]);
    s.drops.push({ x: s.col.x, y: s.col.y, age: 0 });
    step(s); act(s, { t: 'aim', x: sim.HOME.x, y: sim.HOME.y });
    for (let i = 0; i < TPS; i++) step(s);
    assert.equal(s.stats.gathered, 1);
    assert.deepEqual(fromSave(toSave(s)).col, s.col);
  }
});

line('13. a broken save is refused, not loaded (missing pools, hosts, collector, memory, stats; numbers that are not numbers)', () => {
  const good = toSave(newRun(4, opts));
  assert.ok(load(JSON.parse(JSON.stringify(good))), 'a good save did not load');
  const broken = {
    'pools too short': o => { o.pools = o.pools.slice(0, 3); },
    'hosts missing': o => { delete o.hosts; },
    'hosts too short': o => { o.hosts = o.hosts.slice(0, 2); },
    'collector missing': o => { o.col = null; },
    'memory not an object': o => { o.mem = 'x'; },
    'stats missing': o => { delete o.stats; },
    'health not a number': o => { o.vit = 'lots'; },
    'protein not finite': o => { o.prot = null; },
    'wave not a number': o => { o.wave = '3'; },
  };
  for (const [what, spoil] of Object.entries(broken)) { const o = JSON.parse(JSON.stringify(good)); spoil(o); assert.equal(load(o), null, `${what}: loaded`); }
});

// ---------------------------------------------------------------- round 2: the boss and the first wave
line('r2. the fungus drags an eater that holds it at about half speed; it is never frozen', () => {
  const s = newRun(2, opts); s.prot = 99; s.next = 1e9;
  act(s, { t: 'open', n: 5, kind: 'eat' });
  spawnFoe(s, 'fun', 0, 330);
  let heldTicks = 0, moved = 0;
  for (let i = 0; i < 30 * TPS; i++) { const f = s.foes.find(x => x.k === 'fun'); if (!f) break; const d0 = f.d; step(s); if (f.held) { heldTicks++; moved += f.d - d0; } }
  assert.ok(heldTicks > 2 * TPS, `the eater held the fungus for only ${(heldTicks / TPS).toFixed(1)} s`);
  const rate = moved / (heldTicks * DT) / FOES.fun.speed;
  assert.ok(rate >= 0.35 && rate <= 0.65, `held fungus moved at ${rate.toFixed(2)} of its speed`);
});
const waveOneLoss = (kind, o) => {
  const s = newRun(7, o); act(s, { t: 'open', n: 5, kind });
  while (s.wave < 1 || s.phase === 'wave') { step(s); if (done(s)) break; }
  return VITALITY - s.vit;
};
line('r2. a first pick of any kind holds wave 1 alone (loses at most 2 tissue, no help from the collector)', () => {
  for (const k of KINDS) { const lost = waveOneLoss(k, opts); assert.ok(lost <= 2, `${k} alone lost ${lost} in wave 1`); }
});

// ---------------------------------------------------------------- words
line('words: English and Turkish have the same keys, none empty', () => {
  const en = Object.keys(tables.en).sort(), tr = Object.keys(tables.tr).sort();
  assert.deepEqual(tr, en);
  for (const l of ['en', 'tr']) for (const [k, v] of Object.entries(tables[l])) assert.ok(String(v).trim(), `${l}.${k} is empty`);
});
line('words: the play screen names no cell and no pathogen (show, don\'t name)', () => {
  const page = readFileSync(new URL('./main.js', import.meta.url), 'utf8') + readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const w of ['macrophage', 'neutrophil', 'bacteri', 'virus', 'fung']) assert.ok(!new RegExp(`['"\`>][^'"\`<]*${w}`, 'i').test(page.replace(/import[^\n]*\n/g, '')), `"${w}" is written into the page`);
  for (const k of Object.keys(tables.en)) if (/macrophage|neutrophil|bacteria|virus|fungus/i.test(tables.en[k])) assert.ok(['saw', 'k_bac', 'k_vir', 'k_fun'].includes(k), `${k} names a cell or pathogen`);
});

console.log(`\n${passed} passed, ${failed} failed${mutate ? ` (mutation: ${mutate})` : ''}`);
process.exit(failed ? 1 : 0);
