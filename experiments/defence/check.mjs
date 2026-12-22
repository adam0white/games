// Node checks for Body Defence: node experiments/defence/check.mjs [--mutate=<rule>] [--seeds=N]
// The pass lines from DESIGN.md that can be checked without a browser. Each line also proves it can fail: beside the
// real rule a known-bad one is run and must break the line ("known bad" lines), or the whole check is run with
// --mutate=<rule> and must exit 1. Rules that can be mutated: nobind, noinflame, nomemory, nocoat, nosplit, nohelp,
// nobranch, notraits, nobreath, noease, noaid, looseaim, markhit, nostack, helpall, nopile, notrade (sim rules); a1 to a5
// (page rules of the 0.3.1 code review); unversioned (loaders that skip the version); nolock (round 2 runs on the
// new waves); noretry (no second chance); onetap (the page places a pool on the first tap); oldkey (the page saves
// campaign runs under the round 2 key). 0.3.2: anyspot, feedwait, debtretry, shortfirst, oldland, aidspots (sim rules);
// tapthrough, quiettap, onetapcamp, a4gap, a5gap, nomarrow, oldagain, campearly, holdstays (page rules).
// 0.3.3: nosell, sellall, sellcool, nonames, noguide, flipbranch (sim and screen rules); nohold, quietrefuse, onetapsell,
// guidemenu, nospare, oldcost, nobrief, nothen, onetapswap, noretrytip, nospotcard (page rules); swapfree, swapopens, shortretry (sim rules). lateteach went with the rule it mutated (the crowd of three from wave 4).
// Round 5 (v lines): nomendbtn, nomendtip (page rules); mendfree, mendflat, nomend, mendany, mendnow, mendfeeds (sim rules).
// Fix round (x lines): onetapcall, callforever, noguard, swapalways, holdany, nonear, noghost, noburnbar, usedagain, calmwave, nosoon (page rules); farmretry, nofloor (sim rules).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as sim from './sim.js';
import { sparks } from './art.js';
import { webcrypto } from 'node:crypto';
import {
  newRun, step, act, done, result, toSave, fromSave, fromOldSave, retry, canRetry, foeRadius, spawnFoe, at, laneLength, nextWave, openLanes, helpAt, breathAt, poolFacts, signalCost, marksOf, rangeOf,
  GRADE, COST, GROW, KINDS, FIRST_WAVE_AT, SAVE_KEY, SAVE_VERSION, RUN_KEY, RUN_VERSION, WAVES, TPS, DT, FOES, VITALITY, SITES, ORDER, VERSUS, RANGE, BREATH, WHOLE, LEAN, COLLECTOR, TRAITS,
} from './sim.js';
import { PLANNED } from './sites.js';
import * as camp from './campaign.js';
import * as explain from './explain.js';
import * as round7Story from './story.js';
import { createTraining as normalTraining } from './training.js';
import { play, summary, drive, botFor, OPTS, SWAPS, twice, lessonPlan, idleRich, guardBot } from './bots.mjs';
import { tables } from './words.js';

const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) ?? '').split('=')[1];
const mutate = arg('mutate') ?? '';
// --mutate=all (0.4.0 fix round): every known-bad name in turn, each in its own process, several at a time. A name
// passes when its run fails at least one line and no mutation says "the line it changes is gone". With MUTANT_LINES[name]
// only those lines are run (fast); a name with no entry runs every line. Names in NOT_HERE are printed with the reason and not run. --jobs=N (default 8), --names=a,b to run a few.
if (mutate === 'all') {
  const { spawn } = await import('node:child_process'); const { readFileSync: rd } = await import('node:fs'); const { fileURLToPath } = await import('node:url');
  const me = fileURLToPath(import.meta.url), src = rd(me, 'utf8'), { MUTANT_LINES, NOT_HERE } = await import('./mutants.mjs');
  const names = arg('names')?.split(',') ?? [...new Set([...[...src.matchAll(/mutate === '([a-z0-9]+)'/g)].map(m => m[1]), ...Object.keys(OPTS), ...Object.keys(MUTANT_LINES)])].filter(n => n !== 'all' && !(n in NOT_HERE)).sort();
  const jobs = Number(arg('jobs') ?? 8), bad = []; let next = 0, done = 0;
  await Promise.all(Array.from({ length: jobs }, async () => { while (next < names.length) { const name = names[next++], only = MUTANT_LINES[name];
    const out = await new Promise(res => { let o = ''; const c = spawn(process.execPath, [me, `--mutate=${name}`, ...(only ? [`--only=${only}`] : [])]); c.stdout.on('data', d => { o += d; }); c.stderr.on('data', d => { o += d; }); c.on('close', code => res({ code, o })); });
    const fails = [...out.o.matchAll(/^FAIL ([^.\n]+)\./gm)].map(m => m[1]), gone = /the line it changes is gone/.test(out.o), ok = out.code === 1 && fails.length > 0 && !gone;
    if (!ok) bad.push(name); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${gone ? 'STALE (the line it changes is gone)' : fails.length ? 'fails ' + [...new Set(fails)].join(',') : `no line fails (exit ${out.code})`}${only ? '' : ' [all lines]'} (${++done}/${names.length})`); } }));
  for (const [n, why] of Object.entries(NOT_HERE)) console.log(`not run: ${n} (${why})`);
  console.log(`\n${names.length - bad.length} of ${names.length} known-bad names are caught${bad.length ? '; not caught: ' + bad.join(', ') : ''}`); process.exit(bad.length ? 1 : 0);
}
const trainingMutation = {
  r7nosignal: ['const fallback = s.wave >= 3', 'const fallback = false && s.wave >= 3'],
  r7holdforever: ['time - signal.at < TIME.signal', 'true'],
}[mutate];
const createTraining = trainingMutation ? await (async () => {
  const url = new URL('./training.js', import.meta.url);
  const code = readFileSync(url, 'utf8'), [from, to] = trainingMutation;
  assert.ok(code.includes(from), `mutation ${mutate}: the line it changes is gone`);
  const patched = code.replace(from, to).replace(/from '(\.\.?\/[^']+)'/g, (_, path) => `from '${new URL(path, url)}'`);
  return (await import('data:text/javascript,' + encodeURIComponent(patched))).createTraining;
})() : normalTraining;
const SEEDS = Number(arg('seeds') ?? 30);
const { SIM_MUTATIONS } = await import('./mutants.mjs');
const simPatch = SIM_MUTATIONS?.[mutate];
const testedSim = simPatch ? await (async () => {
  const url = new URL('./sim.js', import.meta.url);
  let code = readFileSync(url, 'utf8');
  for (const [from, to] of simPatch) {
    assert.ok(code.includes(from), `mutation ${mutate}: the line it changes is gone`);
    code = code.replace(from, to);
  }
  return import('data:text/javascript,' + encodeURIComponent(code.replace(/from '(\.\.?\/[^']+)'/g, (_, path) => `from '${new URL(path, url)}'`)));
})() : sim;
const opts = OPTS[mutate] ?? (mutate === 'noretry' ? { noRetry: true } : {});
const loose = from => o => (o && typeof o === 'object' ? { ...(from(o.v === undefined ? { ...o, v: RUN_VERSION } : o) ?? o), ev: [] } : null);
const load = mutate === 'unversioned' ? o => (o && typeof o === 'object' && !Array.isArray(o.pools) ? null : loose(x => fromSave({ ...x, v: RUN_VERSION }))(o)) : fromSave;
const loadCamp = mutate === 'unversioned' ? o => camp.load({ ...o, v: camp.CAMPAIGN_VERSION }) : camp.load;
const classic = mutate === 'nolock' ? {} : { classic: true };
let failed = 0, passed = 0;
// --only=13,e,m4 runs the lines whose names start with one of these (for a quick look; a full run has no --only).
const only = arg('only')?.split(',') ?? null;
function line(name, fn) {
  if (only && !only.some(p => name.startsWith(p))) return;
  try { fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}${only ? '\n' + String(e.stack).split('\n').slice(1, 9).join('\n') : ''}`); }
}
const pc = x => `${Math.round(100 * x)}%`;
const memo = new Map();
const sum = (name, o = opts, n = SEEDS, site = 'gut') => { const k = `${name}|${JSON.stringify(o)}|${n}|${site}`; if (!memo.has(k)) memo.set(k, summary(name, n, o, { site })); return memo.get(k); };
const few = Math.min(SEEDS, 12);

// ---------------------------------------------------------------- 0: the lock on rounds 1 and 2
// fixtures/round2-lock.json was written by the round 2 code before the sim learned about sites: ten results for each of
// seven bots, and two saves (mid-wave and late) with the result each must reach.
const LOCK = JSON.parse(readFileSync(new URL('./fixtures/round2-lock.json', import.meta.url)));
const proj = (now, old) => Object.fromEntries(Object.keys(old).map(k => [k, k === 'leakBy' || k === 'mem' ? Object.fromEntries(Object.keys(old[k]).map(q => [q, now[k][q]])) : now[k]]));
const lockProblems = o => {
  const out = [];
  for (const [bot, rs] of Object.entries(LOCK.results)) rs.forEach((old, i) => { if (JSON.stringify(proj(result(play(bot, i + 1, o)), old)) !== JSON.stringify(old)) out.push(`${bot} seed ${i + 1}`); });
  return out;
};
line('0. lock: under the round 2 rules every bot ends every seed exactly as round 2 recorded it (7 bots, 10 seeds)', () => { const p = lockProblems(classic); assert.deepEqual(p.slice(0, 3), [], `${p.length} differ`); });
line('0. known bad: on the new gut waves the recorded results are not reproduced', () => assert.ok(lockProblems({}).length > 0));
line('0. lock: both round 2 saves (defence:run:v1) load and finish exactly as round 2 would have finished them', () => {
  for (const sv of LOCK.saves) {
    const s = fromOldSave(JSON.parse(JSON.stringify(sv.save)));
    assert.ok(s, `${sv.name} did not load`);
    if (mutate === 'nolock') delete s.opts.classic;
    assert.equal(s.site, 'gut'); assert.equal(sim.waveCount(s), WAVES.length);
    drive(s, sv.bot, 1500 * TPS);
    assert.deepEqual(proj(result(s), sv.end), sv.end, sv.name);
  }
});
line('0. a round 2 save is never taken for a campaign run, nor a campaign run for a round 2 save', () => {
  assert.equal(SAVE_KEY, 'defence:run:v1'); assert.equal(SAVE_VERSION, 1); assert.equal(RUN_KEY, 'defence:run:v2'); assert.equal(RUN_VERSION, 2);
  assert.equal(fromSave(LOCK.saves[0].save), null); assert.equal(fromOldSave(toSave(newRun(1))), null);
  assert.equal(fromOldSave({ ...LOCK.saves[0].save, pools: LOCK.saves[0].save.pools.slice(1) }), null);
});

// ---------------------------------------------------------------- 1 to 3: who wins (site 1)
line('1. doing nothing loses every seed', () => assert.equal(sum('idle').wins, 0));
// 0.3.1: the gut is the teaching place (B0), so careless play may hold it. The line moved to the places after it; on the gut
// careless play must still keep far less than the plan.
line('2. random placement wins at most 30% on the airway and the knee; on the gut it keeps at least 20 points less than the plan', () => {
  for (const id of ['airway', 'skin']) { const r = sum('random', opts, SEEDS, id); assert.ok(r.wins <= 0.3, `${id} ${pc(r.wins)}`); }
  const r = sum('random'), m = sum('sensible'); assert.ok(r.kept <= m.kept - 0.2, `gut ${pc(r.kept)} against ${pc(m.kept)}`);
});
line('3. the sensible mixed plan wins at least 90%', () => { const r = sum('sensible'); assert.ok(r.wins >= 0.9, pc(r.wins)); });

line('r6a. spare protein leaves less than 25 seconds without a decision', () => {
  const late = ORDER.flatMap(id => ['filler', 'sensible'].flatMap(bot => {
    const worst = idleRich(bot, 40, opts, id, true).at(-1);
    return worst < 25 ? [] : [`${id} ${bot}: ${worst.toFixed(2)} s`];
  }));
  assert.deepEqual(late, []);
});

line('r6m. the filler buys Guard only on a decision that did not miss', () => {
  const s = newRun(1, { noEase: true, noMend: true, ...opts }, 'eye');
  s.prot = 999;
  for (let n = 0; n < s.pools.length; n++) {
    act(s, { t: 'open', n, kind: 'rush' }); act(s, { t: 'grow', n }); act(s, { t: 'grow', n });
  }
  Object.assign(s, { phase: 'wave', wave: 9, foes: [{ k: 'bac', lane: 0, d: laneLength(0, 'eye') - 50 }] });
  const bot = guardBot('filler', 'eye');
  const decide = (sec, roll) => {
    s.tick = sec * TPS + 7;
    assert.equal(sim.canGuard(s), true);
    return bot.decide(s, () => roll);
  };
  assert.deepEqual([decide(564, 0.5), decide(566, 0.04), decide(566, 0.5)], [null, null, { t: 'guard' }]);
});

line('r6b. a vessel guard costs protein, blocks only one point and expires on schedule', () => {
  const { GUARD, canGuard, guardLeft, guardWait } = sim;
  const s = newRun(7, opts, 'airway');
  s.prot = 999;
  for (let n = 0; n < s.pools.length; n++) { act(s, { t: 'open', n, kind: 'rush' }); act(s, { t: 'grow', n }); act(s, { t: 'grow', n }); }
  assert.equal(canGuard(s), false, 'the patrol is a late purchase');
  Object.assign(s, { phase: 'wave', wave: sim.waveCount(s), prot: GUARD.cost - 1 });
  assert.equal(act(s, { t: 'guard' }), false, 'cannot pay');
  s.prot += 10;
  const nobody = fromSave(toSave(s)), start = s.prot, spent = s.stats.spent, vit = s.vit;
  assert.equal(act(s, { t: 'guard' }), true);
  assert.equal(act(s, { t: 'guard' }), false, 'cannot stack');
  assert.equal(s.prot, start - GUARD.cost);
  assert.equal(s.stats.spent, spent + GUARD.cost);
  const saved = fromSave(toSave(s)), expired = fromSave(toSave(s));
  assert.equal(guardLeft(saved), GUARD.secs);
  expired.tick += GUARD.secs * TPS - 1;
  const bad = toSave(s); bad.guard.at = s.tick + 1;
  assert.equal(guardLeft(fromSave(bad)), 0, 'a future purchase was loaded');
  const exit = laneLength(0, s.site);
  for (const a of [s, saved, expired, nobody]) {
    spawnFoe(a, 'fun', 0, exit + 1);
    spawnFoe(a, 'bac', 0, exit + 1);
    step(a);
  }
  assert.deepEqual(toSave(saved), toSave(s));
  assert.equal(s.vit, vit - FOES.fun.leak, 'one point saved across two leaks');
  assert.equal(s.vit, nobody.vit + 1);
  assert.equal(expired.vit, nobody.vit);
  assert.equal(s.stats.leaks, vit - s.vit);
  assert.equal(guardLeft(s), 0);
  assert.ok(guardWait(s) > 0);
  s.tick += GUARD.cooldown * TPS - 1;
  assert.equal(canGuard(s), true);
});

line('r6bprice. Guard costs 4 protein and lasts 14 seconds with a 20-second cooldown', () => {
  assert.deepEqual(testedSim.GUARD, { cost: 4, secs: 14, cooldown: 20 });
});

line('r6bclear. Clear permits 20 diversions and fails at 21', () => {
  assert.equal(testedSim.TEARS.clear, 20);
  const s = testedSim.newRun(1, {}, 'eye');
  s.phase = 'won';
  for (const [swept, earned] of [[20, true], [21, false]]) {
    s.stats.swept = swept;
    assert.equal(testedSim.marksOf(s).third, earned);
  }
});

line('r6bretry. a called wave checkpoints before pay and before a same-tick Guard, including across reloads', () => {
  const { act, canCall, fromSave, laneLength, newRun, retry, spawnFoe, step, toSave } = testedSim;
  const s = newRun(7, {}, 'airway');
  s.prot = 999;
  for (let n = 0; n < s.pools.length; n++) {
    assert.ok(act(s, { t: 'open', n, kind: 'rush' }));
    assert.ok(act(s, { t: 'grow', n })); assert.ok(act(s, { t: 'grow', n }));
  }
  Object.assign(s, { phase: 'wave', wave: 2, prot: 0, vit: 1 });
  spawnFoe(s, 'fun', 0, laneLength(0, s.site));
  assert.ok(act(s, { t: 'call' }));
  assert.ok(act(s, { t: 'guard' }));
  const loaded = fromSave(toSave(s));
  assert.ok(loaded);
  for (const a of [s, loaded]) {
    step(a);
    assert.equal(a.phase, 'lost');
    const again = retry(a);
    assert.ok(again);
    assert.equal(again.guard, undefined, 'the retry held the Guard bought with the Call bonus');
    assert.equal(again.prot, 0, 'the retry kept the Call bonus');
    assert.equal(again.stats.called, 0);
    assert.ok(act(again, { t: 'call' }));
    assert.equal(again.prot, 4);
    assert.equal(canCall(again), false, 'the same wave can pay twice');
  }
  const calm = newRun(5);
  Object.assign(calm, { wave: 1, prot: 0, next: 14 * TPS });
  assert.ok(act(calm, { t: 'call' }));
  assert.equal(calm.prot, 3);
  assert.equal(canCall(calm), false, 'a pending call can be taken twice in calm');
  step(calm);
  assert.equal(JSON.parse(calm.cp).prot, 0, 'the calm retry kept its first Call bonus');
  assert.equal(JSON.parse(calm.cp).stats.called, 0);
  const old = toSave(loaded), oldCheckpoint = JSON.parse(old.cp);
  Object.assign(oldCheckpoint, { tick: oldCheckpoint.tick + 1, guard: { ...old.guard, used: false } });
  old.cp = JSON.stringify(oldCheckpoint);
  const oldRetry = retry(fromSave(old));
  assert.ok(oldRetry, 'the old overlap checkpoint could not retry');
  assert.equal(oldRetry.guard, undefined, 'the older checkpoint restored a Guard bought on the call tick');
  const oldCalm = JSON.parse(calm.cp);
  Object.assign(oldCalm, { tick: oldCalm.tick + 1, prot: 3 });
  oldCalm.stats.called = 1;
  const oldCalmRetry = retry({ ...calm, phase: 'lost', cp: JSON.stringify(oldCalm) });
  assert.ok(act(oldCalmRetry, { t: 'call' }));
  assert.equal(oldCalmRetry.prot, 3, 'a retry on the old paid calm checkpoint pays again');
});

line('r6bfuzz. junk foe geometry and Guard fields drop on restore and never poison the surviving run', () => {
  const { fromSave, guardLeft, guardWait, newRun, spawnFoe, step, toSave } = testedSim;
  const original = newRun(2, {}, 'eye');
  Object.assign(original, { tick: 20, phase: 'wave', wave: 2 });
  spawnFoe(original, 'bac', 1, 150);
  const good = toSave(original);
  const random = sim.rng(887);
  const bad = [null, NaN, Infinity, -Infinity, '', 'bad', {}, [], true, undefined, -4];
  const malformed = {
    guard: [...bad, { at: -1, used: false }, { at: 21, used: false }, { at: 1.5, used: false },
      ...bad.map(at => ({ at, used: false })), ...bad.map(used => ({ at: 10, used })).filter(g => typeof g.used !== 'boolean')],
    lane: [...bad, 0.5, 2, 4],
    d: bad,
  };
  for (let i = 0; i < 100; i++) {
    const o = structuredClone(good);
    const pick = xs => xs[Math.floor(random() * xs.length)];
    const field = ['guard', 'lane', 'd'][i % 3];
    o.guard = { at: 10, used: false };
    if (field === 'guard') o.guard = pick(malformed.guard);
    else o.foes.push({ ...o.foes[0], id: 10000, [field]: pick(malformed[field]) });
    const back = fromSave(o);
    assert.ok(back, `junk ${field} refused a valid run`);
    if (field === 'guard') assert.equal(Object.hasOwn(back, 'guard'), false, 'invalid Guard was retained');
    assert.equal(back.foes.length, 1, `invalid ${field} was retained`);
    assert.ok(Number.isFinite(guardLeft(back)) && Number.isFinite(guardWait(back)));
    step(back);
    assert.ok(back.foes.every(f => [f.x, f.y, f.d].every(Number.isFinite)));
  }
  const extra = { ...good, guard: { at: 10, used: false, junk: NaN } };
  assert.deepEqual(fromSave(extra).guard, { at: 10, used: false }, 'unknown Guard fields survived');
  const badQueue = { ...good, queue: [{ at: 21, k: 'bac', lane: 0.5, hp: 3, speed: 22 }] };
  assert.deepEqual(fromSave(badQueue).queue, [], 'an invalid arrival survived');
  const badCount = { ...good, stats: { ...good.stats, guardSaved: Infinity } };
  assert.equal(fromSave(badCount).stats.guardSaved, undefined, 'an invalid Guard count survived');
});

line('r6bguardlog. a Guard block counts one point across save, and an unused Guard expires once', () => {
  const { act, fromSave, GUARD, laneLength, newRun, result, spawnFoe, step, toSave } = testedSim;
  const s = newRun(3, {}, 'airway');
  s.prot = 999;
  for (let n = 0; n < s.pools.length; n++) {
    assert.ok(act(s, { t: 'open', n, kind: 'rush' }));
    assert.ok(act(s, { t: 'grow', n })); assert.ok(act(s, { t: 'grow', n }));
  }
  Object.assign(s, { phase: 'wave', wave: 2 });
  s.queue.push({ at: 1000, k: 'bac', lane: 0, hp: 30, speed: 22 });
  assert.ok(act(s, { t: 'guard' }));
  const unused = fromSave(toSave(s));
  spawnFoe(s, 'bac', 0, laneLength(0, 'airway'));
  step(s);
  assert.equal(s.ev.filter(e => e.e === 'guarded').length, 1);
  assert.equal(result(fromSave(toSave(s))).guardSaved, 1);
  for (const a of [s, unused]) while (a.tick <= GUARD.secs * TPS) step(a);
  assert.equal(result(unused).guardSaved, 0);
  assert.equal(unused.ev.filter(e => e.e === 'guardExpired').length, 1);
  assert.equal(s.ev.filter(e => e.e === 'guardExpired').length, 0);
});

for (const [start, split] of [[testedSim.runFromSeed, [6, 4]], [testedSim.newRun, [5, 5]]]) {
  line(`r6blanes. ${start.name} Eye preview for an immediate Call shows exact arrivals by gap without advancing RNG`, () => {
    const { act, nextByLane, step } = testedSim;
    const s = start(1, {}, 'eye');
    assert.ok(act(s, { t: 'open', n: 0, kind: 'mark' }));
    while (s.wave < 1 || s.phase === 'wave') step(s);
    assert.equal(s.phase, 'calm');
    const prev = s.r, said = nextByLane?.(s);
    assert.ok(Array.isArray(said), 'the preview has no actual per-gap counts');
    assert.equal(s.r, prev, 'preview consumed random numbers');
    assert.ok(act(s, { t: 'call' }));
    step(s);
    const arrived = [...s.queue, ...s.foes];
    assert.deepEqual(said.filter(e => e.k === 'bac').map(e => e.n), split, 'Eye seed 1 was shown with the wrong split');
    for (const { k, lane, n } of said) assert.equal(n, arrived.filter(e => e.k === k && e.lane === lane).length, `${k} lane ${lane}`);
    assert.equal(said.reduce((n, e) => n + e.n, 0), arrived.length);
  });
}

line('uco. seed 7 schedules the same arrivals with no input, a Marker or Rushers, even across a save', () => {
  function arrivals(s, kind, count = sim.waveCount(s)) {
    if (count > 2) s.vit = 10000; // Keep even the idle board alive through all eight waves.
    if (kind) assert.ok(act(s, { t: 'open', n: 7, kind }));
    const waves = [];
    for (let wave = 1; wave <= count; wave++) {
      while (s.wave < wave && !done(s) && s.tick < 1500 * TPS) step(s);
      assert.equal(s.wave, wave);
      const saved = fromSave(toSave(s));
      assert.deepEqual(saved.queue, s.queue);
      // Jitter can put the first arrival on the very tick the wave starts.
      waves.push([...s.foes.map(f => ({ at: 0, k: f.k, lane: f.lane, hp: f.max, speed: f.speed })),
        ...s.queue.map(q => ({ ...q, at: q.at - s.tick }))]);
      if (kind) s = saved;
    }
    return waves;
  }
  const idle = arrivals(newRun(7));
  for (const kind of ['mark', 'rush']) assert.deepEqual(arrivals(newRun(7), kind), idle);
  assert.deepEqual(arrivals(sim.runFromSeed(newRun(7).seed)), idle);
  // Captured before splitting the streams. Replay the original seed and resume during wave one.
  const legacy = arrivals(sim.runFromSeed(7), 'mark', 2);
  assert.deepEqual(legacy[1].map(q => [q.at, q.lane]),
    [[5, 0], [40, 1], [88, 0], [111, 1], [157, 0], [196, 1], [228, 0], [261, 1], [299, 0], [337, 1]]);
});

line('uco. random bot playback is identical in one call and twelve interleaved chunks', () => {
  const whole = newRun(7), parts = newRun(7), other = newRun(7);
  drive(whole, 'random', 120 * TPS);
  for (let i = 0; i < 12; i++) {
    drive(parts, 'random', 10 * TPS);
    drive(other, 'random', 10 * TPS);
  }
  assert.ok(whole.stats.spent > 0);
  assert.deepEqual(parts, whole);
  assert.deepEqual(other, whole);
  assert.deepEqual(parts, play('random', 7, {}, { maxSeconds: 120 }));
});

// ---------------------------------------------------------------- 4 and 5: depth, and binding death
const depthProblems = o => {
  const mixed = sum('sensible', o), out = [];
  for (const k of ['only-eat', 'only-rush', 'only-mark']) {
    const r = sum(k, o);
    if (!(r.wins <= mixed.wins - 0.3 && r.kept <= mixed.kept - 0.15)) out.push(`${k} ${pc(r.wins)} wins, ${pc(r.kept)} kept against mixed ${pc(mixed.wins)}, ${pc(mixed.kept)}`);
  }
  return out;
};
line('4. depth (round 2 waves): each one-kind plan wins 30 points fewer and keeps 15 points less tissue than the mixed plan', () => { const p = depthProblems({ ...opts, classic: true }); assert.deepEqual(p, [], p.join('; ')); });
// On the campaign's gut the early waves are gentler, so one kind alone can limp home; it must still keep far less and never earn Whole.
const oneKindProblems = o => { const mixed = sum('sensible', o), out = []; for (const k of ['only-eat', 'only-rush', 'only-mark']) { const r = sum(k, o); if (!(r.gross <= mixed.gross - 0.15 && (k === 'only-eat' || r.wins === 0))) out.push(`${k} wins ${pc(r.wins)}, kept ${pc(r.gross)} before mending against ${pc(mixed.gross)}`); } return out; };
// 0.3.1 (B0): with 32 tissue the gut forgives; rushers alone and markers alone still lose every seed, eaters alone hold it
// and keep 15 points less (NOTES: C5 on the gut is open).
line('4. depth (campaign gut): rushers alone and markers alone lose every seed; eaters alone keep at least 15 points less tissue than the mixed plan', () => { const p = oneKindProblems(opts); assert.deepEqual(p, [], p.join('; ')); });
// 4b: the full plan beats the same plan with any one kind swapped for another, so the best plan uses every kind.
// 0.4.0: lines 4 and 4b compare the tissue kept before anything was mended back (`gross`), under the live rule. They ask
// what a board loses; a plan bot that mends buys the lost tissue back, so the net numbers no longer tell the boards
// apart (eaters alone ended on 98% against 98%). bots.mjs prints that net comparison as its own OPEN line (M4).
const swapProblems = o => {
  const full = sum('sensible', o), out = [];
  for (const k of [...SWAPS.map(([a, b]) => `swap-${a}-${b}`), 'swap-mark-rush-nosignal']) { const r = sum(k, o); if (!(r.gross <= full.gross - (k === 'swap-rush-eat' ? 0.01 : 0.05) && r.wins <= full.wins)) out.push(`${k} ${pc(r.wins)} wins, ${pc(r.gross)} kept before mending against ${pc(full.wins)}, ${pc(full.gross)}`); }
  return out;
};
line('4b. every kind has a job: swapping any one kind for another keeps at least 5 points less tissue (rushers for eaters on the forgiving gut: at least 1)', () => { const p = swapProblems(opts); assert.deepEqual(p, [], p.join('; ')); });
// 5: a rusher that binds is gone. Measured on the spread plan (many small rusher pools), where the cost shows.
const bindCost = o => sum('spread', { ...o, noBind: true }).kept - sum('spread', o).kept;
line('5. binding death is a real cost: deathless rushers would keep the spread plan at least 15 points more tissue', () => { const d = bindCost(opts); assert.ok(d >= 0.15, `gain ${pc(d)}`); });
line('5. known bad: with rushers that survive binding the cost is gone', () => assert.ok(bindCost(OPTS.nobind) < 0.15));

// ---------------------------------------------------------------- 6: inflammation
const inflameProblems = o => {
  const sens = sum('sensible', o), spam = sum('spam', o), none = sum('sensible-nosignal', o), out = [];
  if (!(spam.kept <= sens.kept - 0.05)) out.push(`signalling whenever possible kept ${pc(spam.kept)} against ${pc(sens.kept)}`);
  return out;
};
line('6. inflammation: signalling always costs tissue (where a signal pays is measured per place in bots.mjs, line C3)', () => { const p = inflameProblems(opts); assert.deepEqual(p, [], p.join('; ')); });
line('6. known bad: with inflammation free, signalling always is no longer worse', () => assert.ok(inflameProblems(OPTS.noinflame).length > 0, 'spam still lost with free inflammation'));
line('6. the signal card tells the truth: one signal burns what it says, and nothing else is lost while it burns', () => {
  const s = newRun(1, opts); s.next = 1e9; s.wave = 3; act(s, { t: 'open', n: 5, kind: 'eat' });
  const said = explain.signalFacts(s, 5), v0 = s.vit;
  assert.equal(said.pools, 1); assert.equal(said.hosts, s.hosts.filter(h => Math.hypot(h.x - 180, h.y - 430) <= sim.SIGNAL.r).length);
  act(s, { t: 'signal', n: 5 }); for (let i = 0; i < (said.secs + 2) * TPS; i++) step(s);
  assert.ok(Math.abs((v0 - s.vit) - said.burn) < 0.02, `burned ${(v0 - s.vit).toFixed(3)}, card said ${said.burn.toFixed(3)}`);
  assert.ok(said.burn > 0.3);
});

// ---------------------------------------------------------------- 7: memory
const memoryGain = o => sum('spread-grow', o).kept - sum('spread-grow', { ...o, noMemory: true }).kept;
line('7. memory pays: the grown spread plan keeps at least 3 points more tissue with memory than without', () => { const d = memoryGain(opts); assert.ok(d >= 0.03, `gain ${pc(d)}`); });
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
  let before;
  for (let i = 0; i < 40 * TPS && !s.hosts.some(h => h.inf); i++) { before = s.foes; step(s); }
  const e = s.ev.find(e => e.e === 'infect');
  assert.ok(e && s.hosts[e.h].inf, 'no tissue cell was taken');
  const virus = before.find(f => f.id === e.id);
  assert.equal(virus?.k, 'vir');
  assert.deepEqual([e.x, e.y, e.r], [virus.x, virus.y, foeRadius(virus)]);
  assert.ok(!s.foes.some(f => f.id === e.id), 'the hidden virus is still on the path');
});

// ---------------------------------------------------------------- 9 to 12
// 0.3.1 (B0): the collector gathers on its own, so leaving it alone costs nothing; under the round 3 rule (noease) it still does.
line('9. the collector gathers on its own: the mixed plan that never touches it still wins at least 90%', () => { const r = sum('no-collect'); assert.ok(r.wins >= 0.9, pc(r.wins)); });
line('9. known bad: under the round 3 collector (noease) the same plan wins at most 10%', () => { const r = sum('no-collect', { ...opts, noEase: true }); assert.ok(r.wins <= 0.1, pc(r.wins)); });
line('10. a sensible run of each site lasts 5 to 11 minutes at 1x (estimate from sim ticks)', () => { for (const id of ORDER) { const m = sum('sensible', opts, few, id).seconds / 60; console.log(`     ${id}: ${m.toFixed(1)} min of sim time`); assert.ok(m >= 5 && m <= 11, id); } });
line('11. first choice: every kind offered is affordable at second 0; the first wave waits for the first pool and comes 8 s after it, or at 75 s with none', () => {
  for (const id of ORDER) {
    const s = newRun(1, opts, id);
    assert.ok(SITES[id].kinds.every(k => s.prot >= COST[k]), `${id}: not every kind is affordable at the start`);
    for (let i = 0; i < 40 * TPS; i++) step(s);
    assert.equal(s.wave, 0, `${id}: the first wave came with no pool open`); assert.ok(sim.waiting(s));
    act(s, { t: 'open', n: SITES[id].crossing[1], kind: 'rush' }); const at0 = s.tick;
    while (s.wave < 1) step(s);
    assert.ok(Math.abs((s.tick - at0) / TPS - sim.FIRST_AFTER) <= 0.1, `${id}: the first wave came ${(s.tick - at0) / TPS} s after the first pool`);
    const idle = newRun(1, opts, id); while (idle.wave < 1) step(idle);
    assert.ok(Math.abs(idle.tick / TPS - sim.FIRST_CAP - sim.FIRST_AFTER) <= 0.2, `${id}: with no pool the first wave came at ${idle.tick / TPS} s`);
  }
});
line('11. known bad: under the round 3 first minute (noease) the first wave comes at second 15 with nothing built', () => {
  const s = newRun(1, { ...opts, noEase: true }); for (let i = 0; i < 15 * TPS + 1; i++) step(s); assert.equal(s.wave, 1); assert.ok(FIRST_WAVE_AT <= 15);
});
line('12. the difficulty gradient has no problems out to wave 8 and far past it', () => {
  assert.deepEqual(GRADE.problems([0, 1, 2, 3, 4, 5, 6, 7]), []);
  assert.deepEqual(GRADE.problems([0, 1, 2, 4, 8, 16, 32]), []);
});

// [total scheduled HP, most HP arriving in ten seconds], by wave. See NOTES.md for the sample and margin.
const gutWaveLimits = {
  classic:   [[80, 70], [470, 280], [340, 330], [1430, 980], [640, 490], [1590, 960], [1360, 1180], [2580, 1920]],
  campaign:  [[80, 70], [470, 280], [320, 300], [820, 640], [570, 420], [1060, 750], [1050, 960], [1780, 1500]],
  challenge: [[80, 70], [1530, 880], [960, 830], [2760, 2000], [1720, 1150], [3390, 2200], [2530, 2180], [3950, 2950]],
};
function scheduledArrivals(s) {
  const wave = s.wave + 1;
  s.stats.opened = 1;
  s.next = s.tick + 1;
  step(s);
  assert.equal(s.wave, wave);
  const arrivals = [...s.foes.map(f => ({ at: s.tick, hp: f.max })), ...s.queue];
  assert.ok(arrivals.length, `wave ${wave} scheduled no arrivals`);
  return arrivals;
}
function checkWaveLoad(arrivals, [maxTotal, maxPeak], label) {
  let total = 0, peak = 0, inWindow = 0, first = 0;
  for (const { at, hp } of arrivals) {
    total += hp;
    inWindow += hp;
    while (arrivals[first].at <= at - 10 * TPS) inWindow -= arrivals[first++].hp;
    peak = Math.max(peak, inWindow);
  }
  assert.ok(total <= maxTotal, `${label}: ${total.toFixed(1)} total HP exceeds ${maxTotal}`);
  assert.ok(peak <= maxPeak, `${label}: ${peak.toFixed(1)} HP in ten seconds exceeds ${maxPeak}`);
}
line('12load. every Gut wave stays within its scheduled HP and ten-second arrival limits', () => {
  for (const [mode, limits] of Object.entries(gutWaveLimits)) {
    const rules = { classic: mode === 'classic', wild: mode === 'challenge' };
    assert.equal(limits.length, sim.waveCount(newRun(1, rules)));
    for (let seed = 1; seed <= 100; seed++) for (const [wave, limit] of limits.entries()) {
      const s = newRun(seed, rules);
      s.wave = wave;
      checkWaveLoad(scheduledArrivals(s), limit, `${mode} Gut, wave ${wave + 1}, seed ${seed}`);
    }
  }
});
line('12load. known bad: tenfold counts breach the total cap and simultaneous arrivals breach the peak cap', () => {
  const classic = newRun(1, { classic: true }), campaign = newRun(1);
  classic.wave = campaign.wave = 7;
  const tenfold = scheduledArrivals(classic).flatMap(foe => Array(10).fill(foe));
  const simultaneous = scheduledArrivals(campaign).map(foe => ({ ...foe, at: 1 }));
  assert.throws(() => checkWaveLoad(tenfold, gutWaveLimits.classic[7], 'classic wave 8'), /total HP exceeds/);
  assert.throws(() => checkWaveLoad(simultaneous, gutWaveLimits.campaign[7], 'campaign wave 8'), /HP in ten seconds exceeds/);
});
line('12. rules and visuals agree: a pathogen is drawn smaller as its health falls', () => {
  for (const k of Object.keys(FOES)) { const f = { k, hp: FOES[k].hp, max: FOES[k].hp }, sizes = [1, 0.75, 0.5, 0.25].map(u => foeRadius({ ...f, hp: f.max * u })); for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i] < sizes[i - 1], `${k} did not shrink`); }
});

// ---------------------------------------------------------------- 13: the save
line('13. save: a mid-wave round trip on every site finishes exactly like an unbroken run; other versions refused', () => {
  for (const id of ORDER) {
    const a = newRun(11, opts, id), b = newRun(11, opts, id);
    drive(a, 'sensible', 200 * TPS); drive(b, 'sensible', 200 * TPS);
    while (!(b.phase === 'wave' && b.foes.length >= 3) && !done(b)) { drive(a, 'sensible', 1); drive(b, 'sensible', 1); }
    assert.equal(a.phase, 'wave', `${id}: never mid-wave after 200 s`);
    const c = load(JSON.parse(JSON.stringify(toSave(b))));
    assert.ok(c, `${id}: the save did not load`);
    drive(a, 'sensible', 900 * TPS); drive(c, 'sensible', 900 * TPS);
    assert.deepEqual(result(c), result(a), id);
    assert.equal(load({ ...toSave(a), v: 3 }), null, 'a save from another version loaded');
    const { v, ...unversioned } = toSave(a); assert.equal(load(unversioned), null, 'an unversioned save loaded');
    assert.equal(load({ ...toSave(a), site: 'elbow' }), null, 'a save for a place that does not exist loaded');
  }
  assert.equal(load('nonsense'), null);
});
line('13. the same seed and the same inputs give the same run, on every site', () => { for (const id of ORDER) assert.deepEqual(result(play('random', 9, opts, { site: id })), result(play('random', 9, opts, { site: id }))); });

// ---------------------------------------------------------------- the page's own handlers, without a browser
const noop = () => {};
const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
let source = readFileSync(new URL('./main.js', import.meta.url), 'utf8').replace(/^import [\s\S]*?;\n/gm, '');
if (mutate === 'onetap') source = source.replace("const twoTap = () => opts.get('buy') !== 'direct';", 'const twoTap = () => false;');
const swapIn = (from, to) => { assert.ok(source.includes(from), `mutation ${mutate}: the line it changes is gone`); source = source.replace(from, to); };
const { COLD_PAGE_MUTATIONS, COLD_WORD_MUTATIONS, COLD_FILE_MUTATIONS } = await import('./mutants.mjs');
for (const [from, to] of COLD_PAGE_MUTATIONS[mutate] ?? []) swapIn(from, to);
if (COLD_WORD_MUTATIONS[mutate]) {
  const [key, value] = COLD_WORD_MUTATIONS[mutate];
  assert.ok(Object.hasOwn(tables.en, key), `mutation ${mutate}: the line it changes is gone`);
  tables.en[key] = value;
}
function coldFile(name) {
  const original = readFileSync(new URL(name, import.meta.url), 'utf8');
  const [file, from, to] = COLD_FILE_MUTATIONS[mutate] ?? [];
  if (file !== name) return original;
  assert.ok(original.includes(from), `mutation ${mutate}: the line it changes is gone`);
  return original.replace(from, to);
}
if (mutate === 'a1') swapIn('if (restart || (!live && !challenge) || (namedRun && armed.challenge === challenge)) {', 'if (true) {');
if (mutate === 'a2') swapIn("if (s === completed && screen === 'play') showResult(r);", "if (s === completed) showResult(r);");
if (mutate === 'a3') swapIn("if (canRetry(s) && opts.get('retry') === 'on' && ownsCheckpoint()) writeCheckpoint(s); else forget();", 'forget();');
if (mutate === 'a4') { swapIn('catch (err) { console.error(err); return null; } };', "catch (err) { write(RUN_KEY, 'null'); return null; } };"); swapIn('  if (campRefused || !preserved) return;', '  if (!preserved) return;'); }
if (mutate === 'a5') { swapIn('if (read(RUN_KEY) === checkpoint && read(SAVE_KEY) === oldSeen) return;', 'if (read(RUN_KEY) === checkpoint) return;'); swapIn('if (readJson(SAVE_KEY, null) !== null && read(SAVE_KEY) === oldSeen && (tookOld || parse(oldSeen, fromOldSave) === null)) {', 'if (readJson(SAVE_KEY, null) !== null) {'); }
if (mutate === 'tapthrough') swapIn("  if (asked) { lastHud = ''; return; }\n", '');
if (mutate === 'quiettap') swapIn("else { endHold(); toast(t('signal')); rec.event('signal_short', { wave: s?.wave ?? 0 });", 'else { endHold();');
if (mutate === 'nohold') swapIn('if (guided()) { guideHeld += dt; acc = 0; } else acc += dt * speed();', 'acc += dt * speed();');
if (mutate === 'quietrefuse') swapIn("if (e.why === 'protein' && e.need > 0) toast(t('short', { need: e.need, have: s.prot, miss: e.need - s.prot }));", '');
if (mutate === 'onetapsell') swapIn("if (pending.t !== 'sell') { pending = { t: 'sell' }; lastHud = ''; fx('preview', voice.select, null); return; }", '');
if (mutate === 'nofilmhint') swapIn("filmSay && (holds || tp === null) ? filmSay : holds", "holds");
if (mutate === 'nobeat') swapIn("const isHeld = camp.held(C, id), mk", "const isHeld = false, mk");
if (mutate === 'notradeline') swapIn("const traitBtn = open && anyTrait && ", "const traitBtn = false && ");
if (mutate === 'nofilmcard') swapIn("[site().films ? t('briefFilm', { n: site().films.find(f => f.from > 0)?.from ?? 0, s: FILM.peel[0] }) : '', ", '[');
if (mutate === 'guidemenu') swapIn("if (guideFrom === 'paused' && s && !done(s)) { show('play'); pause(); } else show(guideFrom === 'map' ? 'map' : 'menu');", "show('menu');");
if (mutate === 'guidemap') swapIn("else show(guideFrom === 'map' ? 'map' : 'menu');", "else show('menu');");
if (mutate === 'nobriefprice') swapIn("explain.brief(s.site).map(b => (b.kind ? { ...b, cost: COST[b.kind] } : b))", "explain.brief(s.site)");
if (mutate === 'nobrief') swapIn("if (s.wave === 0 && !s.opts.classic && hintsOn()) { const brief", "if (false) { const brief");
if (mutate === 'nothen') swapIn("const thenList = () => { if (!hintsOn() || s.opts.classic) return null;", "const thenList = () => { if (true) return null;");
if (mutate === 'onetapswap') swapIn("if (!(pending.t === 'swap' && pending.kind === k)) {", "if (false) {");
if (mutate === 'noretrytip') swapIn("if (retryTip && s.phase === 'calm') return", "if (false) return");
if (mutate === 'nospotcard') swapIn("if (w && w.n === sel && !w.swap && !w.mute && w.why !== 'host') return", "if (false) return");
if (mutate === 'onetapcall') swapIn("if (!callArmed()) { callArm = tn + 4000;", "if (false) { callArm = tn + 4000;");
if (mutate === 'callforever') swapIn('performance.now() > callArm || !canCall(s)', '!canCall(s)');
if (mutate === 'noguard') swapIn("if (statusBack && tn - statusBack < 500) return;", "");
if (mutate === 'swapalways') swapIn("t(s.prot >= w.cost ? 'need_swap' : 'need_swap_short'", "t(true ? 'need_swap' : 'need_swap_short'");
if (mutate === 'holdany') swapIn(" && (sel === null || sel === teachPool());", ";");
if (mutate === 'nonear') swapIn("if (near !== null && near !== sel) {", "if (false) {");
if (mutate === 'noghost') swapIn('b.hidden = !(empty || chg) || (!there && !ghost);', 'b.hidden = !(empty || chg) || (empty && ghost) || (!there && !ghost);');
if (mutate === 'usedagain') swapIn("t(again && !hope ? 'retriedSoFar' : 'usedRetry'", "t('usedRetry'");
if (mutate === 'noburnbar') swapIn("$('burnBar').style.width = `${100 * Math.min(burnt, here.vit - vit) / here.vit}%`;", "$('burnBar').style.width = '0%';");
if (mutate === 'nosoon') swapIn("else if (cl?.soon.length && hintsOn()) toast(", "else if (false) toast(");
if (mutate === 'calmwave') swapIn("t(s.phase === 'calm' && !done(s) ? 'cap_next' : 'cap_wave')", "t('cap_wave')");
if (mutate === 'nosentline') swapIn(": goes > 0 ? t('sentLine', {", ": false ? t('sentLine', {");
if (mutate === 'nosentstart') swapIn("...(camp.sentFor(C, id) ? { sent: camp.sentFor(C, id) } : {}), ", '');
if (mutate === 'nomendbtn') swapIn("  if (act(s, { t: 'mend', h })) {", "  if (false) {");
if (mutate === 'nomendtip') swapIn(": quick !== null ? t('mendHint', { n: mh.cost, g: loose(mh.gain) }) : spare()", ": spare()");
if (mutate === 'nospare') swapIn(": spare() ? spareSay() : '';", ": '';");
if (mutate === 'nobank') swapIn("return !next ? t('spare') : t(", "return true ? t('spare') : t(");
if (mutate === 'oldcost') swapIn("signalFree(s) ? t('signalFree') : t('signalCostWord', { n: loose(signalPrice()) })", "t(signalFree(s) ? 'signalFree' : 'holdWord')");
if (mutate === 'roundprice') swapIn("const signalPrice = () => Math.round(signalCost(s) * 100) / 100;", "const signalPrice = () => Math.round(signalCost(s) * 10) / 10;");
if (mutate === 'nofilmcount') swapIn("stood = here.films && !s.opts.classic ? Math.floor(", "stood = false ? Math.floor(");
if (mutate === 'noslotsaid') swapIn("t(camp.slots(C) < 2 ? 'slot2' : 'slot2Open', { n: camp.SECOND_SLOT })", "camp.slots(C) < 2 ? t('slot2', { n: camp.SECOND_SLOT }) : ''");
if (mutate === 'onetapcamp') swapIn('if (reset && !(same && armed.camp && armed.raw === raw)) {', 'if (false) {');
if (mutate === 'a4gap') swapIn('  if (there) C = camp.merge(C, there);\n', '');
if (mutate === 'noawardmirror') swapIn('  if (preserved) mirrorAwards(C);', '');
if (mutate === 'noawardread') swapIn('let C = camp.readProgress(firstCampaign, () => readJson(PREFS, null), readAward);', 'let C = activeCampaign ?? camp.fresh();');
if (mutate === 'noarchive') swapIn(' && !write(last, newest)', '');
if (mutate === 'latearchive') swapIn('archiveCampaign(camp.needsArchive(firstCampaign, activeCampaign) ? firstCampaign : null);', '');
if (mutate === 'reusearchive') swapIn('`${camp.UNREADABLE}defe000${keys.length}${crypto.randomUUID().slice(8)}`', "camp.UNREADABLE + 'single'");
if (mutate === 'alwayssecondpatch') swapIn("t('filmSoon', { n: patch + 1, g: FILM.grow })", "t('filmSoon', { n: 2, g: FILM.grow })");
if (mutate === 'fixedeyeholds') swapIn('n: ORDER.filter(site => camp.held(C, site)).length, of: ORDER.length', 'n: ORDER.length, of: ORDER.length');
if (mutate === 'a5gap') swapIn(' && (tookOld || parse(oldSeen, fromOldSave) === null)) {', ') {');
if (mutate === 'nomarrow') swapIn("$('endMarrow').hidden = !(r.won && (newTraits.length > 0 || free));", "$('endMarrow').hidden = true;");
if (mutate === 'oldagain') swapIn("(parse(checkpoint, fromSave) === null || (!!run.opts.classic && parse(oldSeen, fromOldSave)?.seed === run.seed));", "parse(checkpoint, fromSave) === null;");
if (mutate === 'campearly') swapIn('  if (restart || (!live && !challenge) || (namedRun && armed.challenge === challenge)) {', '  if (campRefused && same && armed.camp) resetCampaign(raw);\n  if (restart || (!live && !challenge) || (namedRun && armed.challenge === challenge)) {');
if (mutate === 'latemendtip') swapIn("if (mendable(s, e.h) && !saidOnce.has('mend') && hintsOn()) {", "if (false) {");
if (mutate === 'soldblame') swapIn("a.key === 'sold_back' && siteId && explain.closures(siteId).length ? 'sold_back_shut' : a.key", "a.key");
if (mutate === 'cloudtwice') swapIn("explain.growth(p.kind, 1, br).changes.some(c => c.key === 'range') ? t('alsoWider') : ''", "true ? facts(explain.growth(p.kind, 1, br)) : ''");
if (mutate === 'nomapbeat') swapIn("prevBeats = !isHeld && before && camp.held(C, before) ? [", "prevBeats = false ? [");
if (mutate === 'stalesent') swapIn("supplyRows = isHeld ? (", "supplyRows = false ? (");
if (mutate === 'mendfades') swapIn("if (inspect && performance.now() > inspect.until && mendAt() === null) {", "if (inspect && performance.now() > inspect.until) {");
if (mutate === 'holdstays') { swapIn('function choose(n) { endHold(); ', 'function choose(n) { '); swapIn("fx('select', voice.select, null); return; } endHold(); sel = null;", "fx('select', voice.select, null); return; } sel = null;"); }
if (mutate === 'oldkey') swapIn('if (write(RUN_KEY, value)) { checkpoint = value; runRefused = false; }', 'if (write(SAVE_KEY, value)) { checkpoint = value; runRefused = false; }');
if (mutate === 'nowildaward') swapIn('gained = camp.record(C, r);', 'gained = r.wild ? [] : camp.record(C, r);');
if (mutate === 'noending') swapIn("const complete = r.won && !r.wild && i === ORDER.length - 1 && camp.allHeld(C);", "const complete = false;");
if (mutate === 'ringalways') swapIn("const whereThreat = previewWarning(w) ? '' : '_live';", "const whereThreat = '';");
const leave = readFileSync(new URL('../kit/pause.js', import.meta.url), 'utf8').replace(/^export /gm, '');
function page(initial, { old = null, conf = {}, store = {}, failWrite = () => false, reverseStorage = false } = {}) {
  const events = {}, elements = {}, writes = [], removals = [], recs = [], timers = [];
  const data = new Map([...(initial ? [[RUN_KEY, JSON.stringify(toSave(initial))]] : []), ...(old ? [[SAVE_KEY, old]] : []), ...Object.entries(store)]);
  const set = { hints: 'on', speed: '1', buy: 'preview', names: 'on', retry: 'on', story: 'off', training: 'off', ...conf };
  let clock = 0;
  const listen = (type, fn) => (events[type] ??= []).push(fn);
  const make = id => {
    const attrs = new Map();
    return new Proxy({
    addEventListener: (type, fn) => listen(`${id}:${type}`, fn), style: { setProperty: noop }, classList: { toggle: noop, add: noop, remove: noop },
    querySelector: () => element('sub'), getContext: () => any, focus: noop, replaceChildren: noop, append: noop, setAttribute: (k, v) => attrs.set(k, v), getAttribute: k => attrs.get(k), click: () => events[`${id}:click`]?.forEach(fn => fn({ detail: 0 })),
    }, { get: (o, k) => (k in o ? o[k] : any), set: (o, k, v) => { o[k] = v; return true; } });
  };
  const element = id => elements[id] ??= make(id);
  const put = (key, value) => { if (failWrite(key, value)) return false; writes.push([key, value]); data.set(key, value); return true; };
  const rec = { notice: noop, toggle: noop, start: x => recs.push(['start', x]), event: (name, x) => recs.push(['event', name, x]), end: (name, x) => recs.push(['end', name, x]) };
  const globals = {
    ...sim, PLANNED, camp, explain, story: round7Story, createTraining, console: { ...console, error: noop }, window: {}, performance: { now: () => clock }, matchMedia: () => ({ matches: false }),
    URLSearchParams, crypto: webcrypto, location: { search: '' }, devicePixelRatio: 1, innerWidth: 800, innerHeight: 600,
    localStorage: {
      get length() { return data.size; },
      key: i => [...data.keys()][reverseStorage ? data.size - i - 1 : i] ?? null,
      removeItem: key => { if (data.delete(key)) removals.push(key); },
    },
    document: { getElementById: element, createElement: () => make('new'), querySelectorAll: () => [], addEventListener: noop, body: { append: noop, classList: { toggle: noop, remove: noop } } },
    addEventListener: listen, getComputedStyle: () => ({}),
    read: (key, fallback = null) => data.get(key) ?? fallback, write: (key, value) => put(key, String(value)),
    readJson: (key, fallback = null) => { try { return JSON.parse(data.get(key) ?? 'null') ?? fallback; } catch { return fallback; } },
    writeJson: (key, value) => put(key, JSON.stringify(value)),
    art: new Proxy({ view: (w, h, box) => ({ s: 1, ox: 0, oy: box.y, w: 360, h: box.h }), C: {}, BODY_AT: {} }, { get: (o, k) => (k in o ? o[k] : noop) }), t: key => key, lang: () => 'en',
    apply: noop, setLang: noop, langLabel: noop, sound: () => ({}), playZoom: noop,
    screens: () => noop, lab: () => ({}), home: () => rec, hubLink: noop, siteMark: noop,
    settings: () => ({ get: id => set[id], ids: Object.keys(set), snapshot: () => ({ ...set }), panel: () => noop }), feedback: () => ({ fx: noop, bump: noop, log: () => [] }),
    hint: (_, { when }) => ({ done: noop, when }), requestAnimationFrame: noop, setTimeout: fn => { timers.push(fn); }, structuredClone,
  };
  const run = code => runInNewContext(code, globals);
  run(leave + source);
  return { data, writes, removals, recs, later: () => { for (const fn of timers.splice(0)) fn(); }, text: id => String(element(id).textContent ?? ''), shown: id => element(id).hidden === false, fire: (type, event) => (events[type] ?? assert.fail(`nothing listens for ${type}`)).forEach(fn => fn(event)), run, state: () => JSON.parse(JSON.stringify(globals.window.defenceState())), time: ms => { clock = ms; } };
}

line('uco. the entering particle moves from the lane to the infected host with the same rotation', () => {
  const p = page(newRun(5));
  p.fire('play:click');
  const transfer = p.run(`s.wave = 2; s.next = 0;
    while (s.tick < 40 * TPS && !s.hosts.some(h => h.inf)) { step(s); pump(); }
    sparks.find(q => q.e === 'infect')`);
  const h = p.run('s.hosts.find(h => h.inf)');
  assert.ok(transfer && h);
  const positions = [], angles = [];
  const g = new Proxy({ translate: (x, y) => positions.push([x, y]), rotate: a => angles.push(a) },
    { get: (o, k) => o[k] ?? noop });
  for (const u of [0, 0.4, 0.9]) {
    const t = transfer.t0 + u * transfer.life;
    sparks(g, [transfer], t);
    assert.equal(angles.at(-1), t * 2 + transfer.id);
  }
  const { x, y } = transfer;
  assert.deepEqual(positions, [[x, y], [(x + h.x) / 2, (y + h.y) / 2], [h.x, h.y]]);
});

// ---------------------------------------------------------------- round 3.1, A: what the code review found
const going = (id = 'gut', wave = 2) => { const s = newRun(3, {}, id); s.prot = 40; act(s, { t: 'open', n: SITES[id].crossing[1], kind: 'rush' }); while (s.wave < wave) step(s); s.ev.length = 0; return s; };
line('r6c. the tray offers a priced guard separately from calling a wave', () => {
  const p = page(going('airway')); p.fire('play:click');
  assert.equal(p.shown('guard'), false);
  p.run(`s.prot = 999; for (let n = 0; n < s.pools.length; n++) {
    if (!s.pools[n]) act(s, { t: 'open', n, kind: 'rush' });
    act(s, { t: 'grow', n }); act(s, { t: 'grow', n });
  } hud();`);
  assert.ok(p.shown('guard'));
  assert.equal(p.text('guardLabel'), 'guardBuy');
  assert.equal(p.text('guardDetail'), 'guardTrayDetail');
  const before = p.run('s.prot'); p.fire('guard:click');
  assert.equal(p.run('s.prot'), before - sim.GUARD.cost);
  assert.equal(p.run('s.stats.called'), 0);
  p.run('hud()');
  assert.equal(p.text('guardLabel'), 'guardOn');
});
const R3 = name => readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8');
line('r7grow. a preview near the lesson deadline keeps Grow until the second tap', () => {
  const p = page(null, { conf: { training: 'auto' } });
  const tap = (name, id) => assert.doesNotThrow(() => p.fire(id + ':click'), name);
  tap('start training', 'play');
  p.run(`s.prot = 40; act(s, { t: 'open', n: 2, kind: 'eat' }); s.wave = 2;
    updateTraining(); trainingMs = 12000; updateTraining(); trainingMs += 10900; updateTraining();`);
  assert.equal(p.state().training.key, 'grow');
  p.fire('keydown', { key: '3' });
  const before = p.state().prot;
  tap('preview Grow', 'p_grow');
  p.run('trainingMs += 200; updateTraining(); trainingLabels()');
  assert.equal(p.text('trainingText'), 'training_grow_again');
  assert.equal(p.run('trainingTarget'), 'p_grow');
  assert.equal(p.state().prot, before);
  p.run('pause(); frame(); resume(); frame()');
  assert.equal(p.text('trainingText'), 'training_grow_again');
  tap('confirm Grow', 'p_grow');
  p.run('updateTraining(); trainingLabels()');
  assert.equal(p.state().pools[2].lv, 1);
  assert.equal(p.state().prot, before - GROW[0]);
  assert.notEqual(p.text('trainingText'), 'training_grow_again');
});
line('r7hint. the first-touch hint waits for the training ring to go away', () => {
  const p = page(null, { conf: { training: 'auto' } });
  assert.doesNotThrow(() => p.fire('play:click'), 'start with hints and training');
  assert.ok(p.state().trainingPoint);
  assert.equal(p.run('help.when()'), false);
  assert.doesNotThrow(() => p.fire('trainingSkip:click'), 'skip training');
  assert.equal(p.run('help.when()'), true);
});
line('r7a. a player who only fills spots and follows training gathers, grows and signals before wave 6 and holds the gut', () => {
  // The driver sees the on-screen instruction and takes the same input path as a player.
  // Outside lessons it fills empty spots, and never buys a Grow, Signal or repair by itself.
  for (const seed of [3, 17, 41]) {
    const p = page(null, { conf: { hints: 'off', training: 'auto', speed: '2' } });
    p.run(`Date = { now: () => ${seed} }; Math = Object.create(Math); Math.random = () => 0;`);
    p.fire('play:click');
    p.run('frame()');
    assert.ok(p.state().training, 'no hands-on lesson appeared with hints off');
    const choosePool = n => { if (p.state().sel !== n) p.fire('keydown', { key: String(n + 1) }); };
    const clearChoice = () => { const n = p.state().sel; if (n !== null) p.fire('keydown', { key: String(n + 1) }); };
    const acted = new Set();
    let elapsed = 0;
    for (let i = 0; i < 9000 && p.state().screen === 'play' && !p.state().result; i++) {
      p.time(elapsed += 100); p.run('frame()');
      if (i % 5) continue;
      const { training: lesson, pools, prot, wave } = p.state();
      const a = lesson?.action;
      if (a) {
        assert.ok(p.shown('trainingNote'), 'the instruction is hidden');
        if (a.t === 'open') {
          choosePool(a.n); p.fire('p_' + a.kind + ':click'); p.fire('p_' + a.kind + ':click');
        } else if (a.t === 'swap') {
          choosePool(a.n);
          if (!p.run('changing()')) p.fire('p_swap:click');
          p.fire('p_' + a.kind + ':click'); p.fire('p_' + a.kind + ':click');
        } else if (a.t === 'aim') {
          clearChoice();
          const point = JSON.parse(p.run(`JSON.stringify(toScreen(${a.x}, ${a.y}))`));
          const ev = { clientX: point.x, clientY: point.y, pointerId: 1, preventDefault: noop };
          p.fire('c:pointerdown', ev); p.fire('c:pointerup', ev);
        } else if (a.t === 'grow') {
          choosePool(a.n); const grow = a.br === 'b' ? 'p_growb:click' : 'p_grow:click';
          p.fire(grow); p.fire(grow);
        } else if (a.t === 'signal') {
          choosePool(a.n);
          p.fire('p_signal:pointerdown', { pointerId: 2, preventDefault: noop });
          p.time(elapsed += 810); p.fire('p_signal:pointerup', { pointerId: 2 });
        } else if (a.t === 'preview') {
          clearChoice(); p.fire('wavePreview:click'); p.fire('wavePreview:click');
        } else if (a.t === 'call') {
          clearChoice(); p.run('hud()'); p.time(elapsed += 510);
          p.fire('status:click'); p.fire('status:click');
        } else if (a.t === 'guard') {
          clearChoice();
        }
        acted.add(a.t);
      } else if (wave > 0 && (!lesson || lesson.action?.t === 'watch' || lesson.action == null)) {
        const n = pools.findIndex(pool => pool === null);
        if (n >= 0 && prot >= COST.rush) {
          choosePool(n); p.fire('p_rush:click'); p.fire('p_rush:click');
        }
      }
    }
    for (const action of ['open', 'aim', 'grow', 'signal', 'preview', 'call']) assert.ok(acted.has(action), `seed ${seed}: never prompted ${action}`);
    const firstGrow = p.recs.find(e => e[1] === 'grow')?.[2];
    const firstSignal = p.recs.find(e => e[1] === 'signal')?.[2];
    const guidedGather = p.recs.find(e => e[1] === 'training_step' && e[2].step === 'gather')?.[2];
    assert.ok(guidedGather?.gathered > 0 && guidedGather.wave < 6 && firstGrow?.wave < 6 && firstSignal?.wave < 6, `seed ${seed}: gather/Grow/Signal missing before wave 6`);
    assert.equal(p.state().result?.won, true, `seed ${seed}: the training player lost`);
    assert.ok(p.state().pools.every(Boolean), `seed ${seed}: empty spots at the hold`);
    assert.equal(p.data.get('defence:training:done:v1'), '1', `seed ${seed}: the full course did not complete`);
    console.log(`     seed ${seed}: collected by wave ${guidedGather.wave}, grew by ${firstGrow.wave}, signalled by ${firstSignal.wave}, kept ${pc(p.state().result.kept)}`);
  }
});
line('r7b. the opening shows once, held campaigns skip it, and map and guide replay it', () => {
  const conf = { story: 'on' }, p = page(null, { conf });
  p.fire('play:click');
  assert.equal(p.state().story?.key, 'story_open_1');
  assert.equal(p.state().story?.total, 6, 'five opening cards and the gut introduction');
  p.fire('keydown', { key: 'ArrowRight', preventDefault: noop }); assert.equal(p.state().story?.key, 'story_open_2');
  p.fire('storySkip:click'); assert.equal(p.state().screen, 'play');
  const q = page(null, { conf, store: Object.fromEntries(p.data) });
  q.fire('play:click'); assert.equal(q.state().screen, 'play', 'the waiting run shows the opening again');
  q.run('show("map")'); q.fire('mapStory:click');
  assert.equal(q.state().story?.key, 'story_open_1'); q.fire('storySkip:click'); assert.equal(q.state().screen, 'map');
  const c = camp.fresh();
  camp.record(c, { site: 'gut', won: true, kept: 1, prot: 0, marks: { held: true } });
  const held = page(null, { conf, store: { [camp.CAMPAIGN_KEY]: JSON.stringify(c) } });
  held.fire('play:click'); assert.equal(held.state().story?.key, round7Story.before('airway')[0].key);
  held.fire('storySkip:click'); held.run('show("guide")'); held.fire('guideStory:click');
  assert.equal(held.state().story?.key, 'story_open_1'); held.fire('storySkip:click'); assert.equal(held.state().screen, 'guide');
  const restarted = page(null, { conf, store: { [round7Story.OPENING_KEY]: '1' } });
  restarted.fire('play:click'); assert.equal(restarted.state().story?.key, round7Story.before('gut')[0].key);
});
line('r7c. every place has illustrated before, held and loss cards in English and Turkish, and the ending follows the last hold', () => {
  const { before, after } = round7Story, keys = new Set();
  for (const site of ORDER) for (const cards of [before(site), after(site, true), after(site, false)]) {
    assert.equal(cards.length, 1, site);
    const [card] = cards;
    assert.ok(card.art && !keys.has(card.key), `missing or repeated scene for ${site}`); keys.add(card.key);
    for (const l of ['en', 'tr']) for (const suffix of ['_title', '_body']) assert.ok(tables[l][card.key + suffix]?.trim(), `${l} ${card.key}${suffix}`);
  }
  assert.equal(after(ORDER.at(-1), true, true).length, 2);
  const c = camp.fresh();
  for (const site of ORDER.slice(0, -1)) camp.record(c, { site, won: true, kept: 1, prot: 0, marks: { held: true } });
  const p = page(going('eye'), { conf: { story: 'on' }, store: { [camp.CAMPAIGN_KEY]: JSON.stringify(c) } });
  p.fire('play:click');
  p.run("s.phase = 'won'; finish()");
  p.later();
  assert.equal(p.state().story?.key, 'story_after_eye');
  p.fire('storyNext:click'); assert.equal(p.state().story?.key, 'story_ending');
  p.fire('storyNext:click'); assert.equal(p.state().screen, 'end');
});
line('r7d. the vessel shield names its location, effect and sim duration in both languages', () => {
  const p = page(going('gut')); p.fire('play:click');
  p.run(`s.prot = 999; for (let n = 0; n < s.pools.length; n++) {
    if (!s.pools[n]) act(s, { t: 'open', n, kind: 'rush' });
    act(s, { t: 'grow', n }); act(s, { t: 'grow', n });
  } t = (key, data) => key === 'guardDetail' ? ${JSON.stringify(tables.en.guardDetail)}.replace('{n}', data?.n ?? '') : key; hud();`);
  const detail = new RegExp(`shield the vessel at the end of the path for ${sim.GUARD.secs} s.*stops the next one that gets through`, 'i');
  assert.match(p.text('guardNotice'), detail);
  assert.match(p.run("$('guard').getAttribute('aria-label')"), detail);
  assert.match(tables.tr.guardDetail, /yolun sonundaki damarı.*\{n\}.*ulaşan ilk/i);
});
line('r7e. the 0.5.0 campaign and mid-wave checkpoint load unchanged in 0.6.0 and later', () => {
  const saved = JSON.parse(R3('r60-before-round7'));
  const raw = JSON.stringify(saved.run), progress = JSON.stringify(saved.campaign);
  const p = page(null, { conf: { story: 'on', training: 'auto' }, store: { [RUN_KEY]: raw, [camp.CAMPAIGN_KEY]: progress } });
  p.fire('play:click');
  assert.equal(p.state().screen, 'play'); assert.equal(p.state().marks, 3);
  assert.equal(p.state().training ?? null, null);
  assert.equal(p.data.get(RUN_KEY), raw); assert.equal(p.data.get(camp.CAMPAIGN_KEY), progress);
  assert.deepEqual(JSON.parse(p.run('JSON.stringify(result(s))')), saved.result);
  assert.equal(p.state().version, '0.6.1');
});
line('r7f. a small pool still gets Signal, one timed hold releases, and Skip survives a reload', () => {
  const guide = createTraining(), ungrown = going('gut', 3);
  ungrown.foes.length = 0;
  ungrown.tick += 9 * TPS;
  assert.equal(ungrown.pools.filter(Boolean).length, 1);
  assert.ok(guide.prompt(ungrown, 0)?.hold, 'no Signal fallback without an in-range crowd or grown pool');
  assert.equal(guide.prompt(ungrown, 13_000)?.hold ?? false, false, 'the game stayed held after timeout');
  const p = page(null, { conf: { training: 'auto' } });
  p.fire('play:click');
  assert.ok(p.state().training);
  p.fire('trainingSkip:click');
  const q = page(null, { conf: { training: 'auto' }, store: Object.fromEntries(p.data) });
  q.fire('play:click'); q.run('frame()');
  assert.equal(q.state().training, null);
  assert.equal(q.state().guided, false);
  const off = page(null, { conf: { training: 'off' } });
  off.fire('play:click'); off.run('frame()');
  assert.equal(off.state().training, null);
});
const lose = p => p.run('s.vit = 0.001; s.foes.push({ id: 9e6, k: "bac", lane: 0, d: 1e4, x: 0, y: 0, hp: 1, max: 1, speed: 1, tag: 0, held: 0 }); step(s); for (const e of s.ev) handle(e); s.ev.length = 0;');
function defenceProgress(read) {
  const src = coldFile('../small/marks.js');
  let reader = src.slice(src.indexOf('  defence() {'), src.indexOf('  // Know Each Other'));
  if (mutate === 'unheldmarks') {
    const valid = 'camp.readProgress(raw, prefs, read)';
    assert.ok(reader.includes(valid), 'the line it changes is gone');
    reader = reader.replace(valid, 'JSON.parse(raw)');
  }
  return JSON.parse(runInNewContext(`JSON.stringify(({${reader}}).defence())`, { camp, ORDER, read, J: key => JSON.parse(read(key)), num: v => v ?? 0 }));
}
line('r6small. the small games card credits marks only from held places', () => {
  const save = { ...camp.fresh(), sites: { eye: { held: false, whole: true, third: true } } };
  const read = key => key === camp.CAMPAIGN_KEY ? JSON.stringify(save) : null;
  assert.deepEqual(defenceProgress(read), { score: 0, finished: false });
});
line('r6cylegacycard. the small games card and game read a legacy win at 90% as two of fifteen', () => {
  const p = page(null, { store: { 'defence:prefs': '{"wins":1,"runs":3,"best":0.9}' } });
  assert.deepEqual(defenceProgress(key => p.data.get(key) ?? null), { score: p.state().marks, of: 15, finished: false });
});
let historyCamp = camp;
if (mutate === 'winhistoryonly') {
  const src = readFileSync(new URL('./campaign.js', import.meta.url), 'utf8');
  const cap = 'if (r.wild !== true || !Number.isInteger(r.wave)';
  assert.ok(src.includes(cap), 'the line it changes is gone');
  const altered = src.replace(cap, 'if (!r.won || r.wild !== true || !Number.isInteger(r.wave)').replace('./sites.js', new URL('./sites.js', import.meta.url).href);
  historyCamp = await import(`data:text/javascript,${encodeURIComponent(altered)}`);
}
line('r6history. a challenge loss leaves a best wave after reload; normal runs and lower waves cannot erase it', () => {
  const data = new Map(), read = key => data.get(key) ?? null, write = (key, value) => { data.set(key, value); return true; };
  const lost = { site: 'gut', wild: true, won: false, wave: 6 };
  historyCamp.rememberChallenge(lost, read, write);
  assert.equal(historyCamp.challengeBest('gut', read), 6);
  historyCamp.rememberChallenge({ ...lost, wave: 5 }, read, write);
  historyCamp.rememberChallenge({ ...lost, wild: false, wave: 8 }, read, write);
  historyCamp.rememberChallenge({ ...lost, wave: 800 }, read, write);
  assert.equal(historyCamp.challengeBest('gut', read), 6);
  historyCamp.rememberChallenge({ ...lost, won: true, wave: 8 }, read, write);
  assert.equal(historyCamp.challengeBest('gut', read), 8);
  assert.equal(historyCamp.challengeBest('eye', read), 0);
});
line('r6filmnumber. the Gum names the patch that is forming, including patch 3 in a challenge', () => {
  for (const [wild, patch] of [[false, 2], [true, 3]]) {
    const p = page(newRun(1, wild ? { wild: true } : {}, 'gum')); p.fire('play:click');
    p.run(`t = (key, data) => key === 'filmSoon' ? JSON.stringify(data) : key;
      s.phase = 'calm'; s.wave = filmsOf(s)[${patch - 1}].from; handle({ e: 'calm' });`);
    assert.deepEqual(JSON.parse(p.text('toast')), { n: patch, g: sim.FILM.grow });
  }
  for (const l of ['en', 'tr']) assert.ok(tables[l].filmSoon.includes('{n}'));
});
line('r6eyeonly. the held Eye card reports one of five holds in an Eye-only save', () => {
  const c = camp.fresh();
  c.sites.eye = { held: true, whole: false, third: false };
  const p = page(null, { store: { [camp.CAMPAIGN_KEY]: JSON.stringify(c) } });
  p.run(`t = (key, data) => key === 'beat_eye_2' ? 'heldCount ' + JSON.stringify(data ?? {}) : key;
    $('siteCard').replaceChildren = (...items) => { $('eyeBeat').textContent = items.map(item => item.textContent).find(text => String(text).startsWith('heldCount ')); };
    mapSel = 'eye'; show('map');`);
  assert.deepEqual(JSON.parse(p.text('eyeBeat').slice('heldCount '.length)), { n: 1, of: 5 });
  for (const l of ['en', 'tr']) assert.ok(['{n}', '{of}'].every(k => tables[l].beat_eye_2.includes(k)));
});
line('A1. a waiting run is never ended silently: Play again, and the map\'s Play for another place, first say which run would end; the second tap on the same button starts', () => {
  const p = page(going('gut', 2)), raw = p.data.get(RUN_KEY);
  p.fire('again2:click');
  assert.deepEqual([p.state().screen, p.state().wave], ['menu', 2]); assert.equal(p.data.get(RUN_KEY), raw); assert.ok(p.shown('menuWarn')); assert.match(p.text('menuWarn'), /endRun/);
  p.fire('again2:click');
  assert.deepEqual([p.state().screen, p.state().wave, p.state().tick], ['play', 0, 0]);
  const q = page(going('airway', 2), { store: { [camp.CAMPAIGN_KEY]: R3('r3-campaign') } }), raw2 = q.data.get(RUN_KEY);
  q.fire('mapButton:click'); q.run("playSite('gut', $('b1'), $('w1'))");
  assert.deepEqual([q.state().site, q.state().wave], ['airway', 2]); assert.equal(q.data.get(RUN_KEY), raw2); assert.match(q.text('w1'), /endRun/);
  q.run("playSite('gut', $('b2'), $('w1'))"); assert.equal(q.state().site, 'airway', 'a tap on another button counted as the second tap');
  q.run("playSite('gut', $('b2'), $('w1'))"); assert.deepEqual([q.state().screen, q.state().site, q.state().tick], ['play', 'gut', 0]);
  // the place the run waits in goes on at once, and a run another tab holds is asked about too
  const c = page(going('airway', 2), { store: { [camp.CAMPAIGN_KEY]: R3('r3-campaign') } }); c.run("playSite('airway', $('b1'), $('w1'))"); assert.deepEqual([c.state().screen, c.state().wave], ['play', 2]);
});
// ---------------------------------------------------------------- round 3.1, B0: what the screen tells a newcomer
line('B0. before the first pool the status line says to place one and exactly one spot is asked for: the one the first wave passes last; the story card waits', () => {
  const p = page(newRun(1)); p.fire('play:click'); p.run('frame();');
  assert.match(p.text('statusLine'), /placeFirst/);
  assert.deepEqual(JSON.parse(p.run('JSON.stringify(want())')), { n: SITES.gut.crossing[1], first: true, why: 'bac', kind: 'rush' });
  p.run(`act(s, { t: 'open', n: ${SITES.gut.crossing[1]}, kind: 'rush' }); wantAt = -99; frame();`);
  assert.doesNotMatch(p.text('statusLine'), /placeFirst/);
  const q = page(newRun(1), { conf: { hints: 'off' } }); q.fire('play:click'); q.run('frame();'); assert.equal(q.run('want()'), null, 'hints off still asked for a spot');
});
line('B0. what the screen asks for is true: the spot is empty and reaches the path, the kind is the one that stops that pathogen, and no pool of that kind reaches the path yet', () => {
  let asked = 0;
  for (const id of ORDER) for (const bot of ['cold', 'random', 'spread']) for (let seed = 1; seed <= 4; seed++) play(bot, seed, opts, { site: id, onTick: s => {
    if (s.tick % (3 * TPS)) return; const n = explain.need(s); if (!n || n.why === 'host') return; asked++;
    // 0.4.0: the film's glow. A patch stands or is due, no eater pool reaches it, and the spot (or the pool to change) does
    if (n.why === 'film') { assert.equal(n.kind, 'eat'); assert.ok(s.films[n.film].up || sim.filmDue(s, n.film)); assert.equal(sim.peelers(s, n.film).length, 0); if (n.swap) { assert.ok(s.pools[n.n] && s.pools[n.n].kind !== 'eat' && sim.filmReach(SITES[id], n.n, n.film, s.pools[n.n].lv)); assert.equal(n.cost, sim.swapCost(s.pools[n.n], 'eat')); } else { assert.equal(s.pools[n.n], null); assert.ok(sim.filmReach(SITES[id], n.n, n.film)); } return; }
    assert.equal(VERSUS[n.kind][n.why], 2); assert.ok(SITES[id].kinds.includes(n.kind));
    // 0.3.3: with no spot free it names a pool to change: no pool of the kind stands anywhere, and the pathogen is on the board or within two waves
    if (n.swap) { assert.ok(s.pools.every(Boolean) && s.pools[n.n].kind !== n.kind && !s.pools.some(q => q.kind === n.kind)); assert.equal(n.cost, sim.swapCost(s.pools[n.n], n.kind)); assert.ok(s.foes.some(f => f.k === n.why) || explain.ahead(s, 2).some(e => e.k === n.why)); return; }
    assert.equal(s.pools[n.n], null);
    if (n.later) { assert.ok(!s.pools.some(q => q && q.kind === n.kind) && SITES[id].foes.includes(n.why)); return; }
    assert.ok(explain.nearLane(id, n.lane, ...SITES[id].niches[n.n]) <= sim.RANGE[0] - 14, 'the spot asked for does not reach the path');
    assert.ok(!s.pools.some(q => q && q.kind === n.kind && explain.nearLane(id, n.lane, q.x, q.y) <= sim.rangeOf(q) - 14), 'a pool of that kind already reaches the path');
    assert.ok(s.foes.some(f => f.k === n.why && f.lane === n.lane) || (sim.nextWave(s) ?? []).some(e => e.k === n.why && e.lanes.includes(n.lane)), 'that pathogen is neither on the path nor coming');
  } });
  assert.ok(asked >= 100, `asked ${asked} times`);
});
line('B0. and following it pays: the cold player who does what the screen asks holds the gut far more often than the same player without it (noease)', () => {
  const a = sum('cold', opts, few), b = sum('cold', { ...opts, noEase: true }, few); assert.ok(a.wins >= 0.75 && a.wins >= b.wins + 0.4, `${pc(a.wins)} with, ${pc(b.wins)} without`);
});
const firstSignal = o => { const s = going('gut', 2); Object.assign(s.opts, o); for (let i = 0; i < 40 * TPS && !sim.canSignal(s, SITES.gut.crossing[1]); i++) step(s); const free = sim.signalFree(s), cost = sim.signalCost(s); act(s, { t: 'signal', n: SITES.gut.crossing[1] }); const b0 = s.stats.burned; for (let i = 0; i < 12 * TPS; i++) step(s); return { free, cost, burned: +(s.stats.burned - b0).toFixed(2), next: sim.signalCost(s), signals: s.stats.signals }; };
line('B0. the first signal of a player who has never signalled burns nothing, the button says so, and the second costs what its card says', () => {
  const f = firstSignal({ teach: true }); assert.deepEqual([f.free, f.cost, f.burned, f.signals], [true, 0, 0, 1]); assert.ok(f.next > 0);
});
line('B0. known bad: a player who has signalled before pays for the first signal of a run', () => { const f = firstSignal({}); assert.equal(f.free, false); assert.ok(f.cost > 0 && f.burned > 0, `burned ${f.burned}`); });
line('B0. the page teaches the signal only once: a run begun after the signal was seen is not begun with a free one', () => {
  const p = page(); p.fire('play:click'); assert.equal(p.run('!!s.opts.teach'), true);
  assert.equal(p.run('C.seen.signal = true; beginRun("gut"); !!s.opts.teach'), false);
});
line('B0. a cell is met when its card is first shown, not only once it is bought', () => {
  const p = page(newRun(1)); p.fire('play:click'); assert.equal(p.run('!!C.seen.eat'), false);
  p.fire('keydown', { key: '1' }); p.fire('p_eat:click', { detail: 0 }); assert.equal(p.run('!!C.seen.eat'), true); assert.equal(p.state().pools.filter(Boolean).length, 0);
});
line('B0. in the first three waves of the gut a stretch of 8 s with an empty spot and under 4 protein ends with the marrow making it up to 4; nowhere else, and not later', () => {
  const dry = (id, wave, o = {}) => { const s = going(id, 2); s.wave = wave; s.queue.length = 0; s.foes.length = 0; s.next = 1e9; Object.assign(s.opts, o); s.prot = 1; s.drops.length = 0; let got = 0; for (let i = 0; i < 8 * TPS + 2 && s.wave === wave; i++) { s.drops.length = 0; s.col.carry = 0; step(s); got += s.ev.filter(e => e.e === 'aid').length; s.ev.length = 0; } return [got, s.prot]; };
  assert.deepEqual(dry('gut', 2), [1, 4]); assert.equal(dry('gut', 5)[0], 0); assert.equal(dry('airway', 2)[0], 0); assert.equal(dry('gut', 2, { noAid: true })[0], 0); assert.equal(dry('gut', 2, { classic: true })[0], 0);
});

line('A2. the end card comes up only over the play screen: a player who went to the menu in that moment stays there', () => {
  const p = page(going()); p.fire('play:click'); lose(p);
  p.fire('toMenu:click'); p.later();
  assert.equal(p.state().screen, 'menu');
  const q = page(going()); q.fire('play:click'); lose(q); q.later(); assert.equal(q.state().screen, 'end');
});
line('A3. the second chance survives a reload on the end card and a storage event, is counted once, and Play never resumes a lost run', () => {
  const p = page(going('gut', 2)); p.fire('play:click'); lose(p); p.later();
  assert.equal(p.state().screen, 'end');
  const kept = p.data.get(RUN_KEY); assert.equal(JSON.parse(kept).phase, 'lost');
  p.fire('storage', { key: camp.CAMPAIGN_KEY }); p.fire('storage', { key: null }); p.fire('storage', { key: RUN_KEY });
  assert.equal(p.state().screen, 'end');
  const runs = JSON.parse(p.data.get('defence:prefs')).runs, campRuns = JSON.parse(p.data.get(camp.CAMPAIGN_KEY)).runs;
  const q = page(null, { store: Object.fromEntries(p.data) });
  assert.deepEqual([q.state().screen, q.state().result?.lost], ['end', true]);
  assert.equal(JSON.parse(q.data.get('defence:prefs')).runs, runs); assert.equal(JSON.parse(q.data.get(camp.CAMPAIGN_KEY)).runs, campRuns);
  assert.equal(q.recs.filter(r => r[0] === 'end').length, 0, 'the reload sent a second end record');
  q.fire('endRetry:click');
  assert.deepEqual([q.state().screen, q.state().retries, q.state().phase], ['play', 1, 'calm']);
  const m = page(null, { store: Object.fromEntries(p.data) }); m.fire('endMenu:click');
  assert.equal(m.data.get(RUN_KEY), 'null'); m.fire('play:click'); assert.deepEqual([m.state().screen, m.state().tick, m.state().retries], ['play', 0, 0]);
  const off = page(null, { store: Object.fromEntries(p.data), conf: { retry: 'off' } }); assert.equal(off.state().screen, 'menu');
});
line('A4. a stored value the page refuses (newer, damaged, or breaking on its first step) is left exactly as it is and the menu says so; only a new run writes over it', () => {
  const broken = JSON.stringify({ ...toSave(going()), cells: [null] });
  for (const raw of ['{"v":9,"site":"gut"}', 'not json{', broken]) {
    const p = page(null, { store: { [RUN_KEY]: raw } });
    assert.deepEqual([p.state().screen, p.state().wave], ['menu', null]); assert.match(p.text('leftNote'), /refused/); assert.ok(p.shown('leftNote'));
    p.fire('pagehide'); p.fire('storage', { key: null }); p.fire('mapButton:click'); p.fire('guideButton:click'); p.fire('guideBack:click');
    assert.equal(p.data.get(RUN_KEY), raw, 'the refused run was written over'); assert.ok(!p.writes.some(w => w[0] === RUN_KEY));
    p.fire('play:click'); assert.equal(p.state().screen, 'play'); assert.notEqual(p.data.get(RUN_KEY), raw);
  }
  const newer = '{"v":99,"sites":{"gut":{"held":true}}}';
  const c = page(going(), { store: { [camp.CAMPAIGN_KEY]: newer } });
  assert.match(c.text('leftNote'), /refused/);
  c.fire('play:click'); c.run('for (let i = 0; i < 40; i++) { step(s); for (const e of s.ev) handle(e); s.ev.length = 0; }'); c.fire('pagehide');
  assert.equal(c.data.get(camp.CAMPAIGN_KEY), newer, 'going on with a run wrote over a campaign this page could not read');
  // One tap keeps the primary untouched. Before the second tap can replace it, it must preserve the original bytes.
  const n = page(null, { store: { [camp.CAMPAIGN_KEY]: newer } }); n.fire('play:click');
  assert.deepEqual([n.state().screen, n.data.get(camp.CAMPAIGN_KEY)], ['menu', newer], 'one tap wrote over a campaign this page could not read'); assert.match(n.text('menuWarn'), /campOver/);
  n.fire('play:click'); assert.equal(n.state().screen, 'play');
  const kept = n.writes.findIndex(([key, value]) => key.startsWith('defence:campaign:unreadable:v1:') && value === newer);
  assert.ok(kept >= 0 && kept < n.writes.findIndex(([key]) => key === camp.CAMPAIGN_KEY), 'a fresh campaign replaced bytes with no earlier archival write');
});
line('r6store1. older builds cannot erase the Eye or any campaign diamond, and stale writes join both tabs’ awards', () => {
  const all = camp.fresh();
  for (const id of ORDER) all.sites[id] = { held: true, whole: true, third: true, best: 1, plays: 2, wild: true };
  const raw = JSON.stringify(all);
  const stale = page(null, { store: { [camp.CAMPAIGN_KEY]: R3('r3-campaign') } });
  stale.data.set(camp.CAMPAIGN_KEY, raw);
  stale.run('storeCamp()');
  assert.equal(stale.state().marks, 15);
  assert.ok(stale.run('ORDER.every(id => camp.wildHeld(C, id))'));
  const four = structuredClone(all); delete four.sites.eye;
  for (const site of Object.values(four.sites)) delete site.wild;
  four.traits = ['cool']; four.seen.tissue = true;
  const replaced = { ...Object.fromEntries(stale.data), [camp.CAMPAIGN_KEY]: JSON.stringify(four) };
  const reloaded = page(null, { store: replaced });
  assert.equal(reloaded.state().marks, 15);
  assert.ok(reloaded.run('ORDER.every(id => camp.wildHeld(C, id))'));
  assert.deepEqual(reloaded.state().traits, ['cool']);
  assert.equal(reloaded.run('C.seen.tissue'), true);
  const updated = camp.fresh(); updated.sites.gut = { held: true, whole: true, third: true, best: 1, plays: 2, wild: true };
  const alreadyEarned = page(null, { store: { [camp.CAMPAIGN_KEY]: raw } });
  assert.equal(alreadyEarned.writes.some(([key]) => key === camp.CAMPAIGN_KEY), false, 'initial read rewrote the primary');
  const oldWrite = page(null, { store: { ...Object.fromEntries(alreadyEarned.data), [camp.CAMPAIGN_KEY]: JSON.stringify(updated) } });
  assert.equal(oldWrite.state().marks, 15, 'opening an existing 0.5 save did not protect it before an older writer');
});
const earnedCampaign = () => {
  const c = camp.fresh(), data = {};
  for (const id of ORDER) c.sites[id] = { held: true, whole: true, third: true, best: 1, plays: 2, wild: true };
  camp.keepAwards(c, key => data[key] ?? null, (key, value) => { data[key] = value; });
  return { ...data, 'defence:challenge:v1:gut:5': '1', [camp.CAMPAIGN_KEY]: JSON.stringify(c) };
};
line('r6cysite. Start this place over restarts a run and keeps the same campaign awards', () => {
  const p = page(going(), { store: earnedCampaign() });
  assert.equal(p.state().marks, 15);
  p.fire('again2:click'); p.fire('again2:click');
  assert.equal(p.state().screen, 'play'); assert.equal(p.state().wave, 0);
  assert.equal(p.state().marks, 15);
  assert.equal(camp.challengeBest('gut', key => p.data.get(key)), 5);
});
line('r6cyreset. confirmed campaign resets erase award and challenge keys before starting a new Gut run', () => {
  for (const state of ['valid', 'malformed', 'absent']) {
    const store = { ...earnedCampaign(), unrelated: 'keep', 'defence:prefs': '{"wins":1,"best":0.9}' };
    if (state === 'malformed') store[camp.CAMPAIGN_KEY] = 'bad bytes';
    if (state === 'absent') delete store[camp.CAMPAIGN_KEY];
    const p = page(null, { store }), button = state === 'malformed' ? 'play' : 'startCampaign';
    assert.equal(p.state().marks, 15);
    p.fire(`${button}:click`);
    assert.equal(p.data.get(camp.CAMPAIGN_KEY), store[camp.CAMPAIGN_KEY]);
    assert.equal(camp.challengeBest('gut', key => p.data.get(key)), 5);
    p.fire(`${button}:click`);
    assert.deepEqual([p.state().screen, p.state().site, p.state().marks], ['play', 'gut', 0]);
    assert.ok(p.removals.includes(camp.CAMPAIGN_KEY), 'the reset did not signal other tabs through primary removal');
    assert.ok([...p.data.keys()].every(key => !camp.isAwardKey(key) && !key.startsWith('defence:challenge:v1:')));
    assert.equal(p.data.get('unrelated'), 'keep');
    assert.equal(p.data.get('defence:prefs'), store['defence:prefs']);
    assert.equal(page(null, { store: Object.fromEntries(p.data) }).state().marks, 0);
  }
});
line('r6cystale. a second current tab discards reset awards while an older writer’s overwrite preserves them', () => {
  const original = earnedCampaign();
  const p = page(null, { store: original });
  const raw = JSON.stringify(camp.fresh());
  p.data.set(camp.CAMPAIGN_KEY, raw);
  p.fire('storage', { key: camp.CAMPAIGN_KEY, oldValue: original[camp.CAMPAIGN_KEY], newValue: raw });
  assert.equal(p.state().marks, 15, 'an overwrite without a reset erased earned awards');
  const keys = [...p.data.keys()].filter(key => camp.isAwardKey(key) || key.startsWith('defence:challenge:v1:'));
  for (const key of keys) p.data.delete(key);
  for (const key of keys) p.fire('storage', { key, oldValue: '1', newValue: null });
  p.fire('storage', { key: camp.CAMPAIGN_KEY, oldValue: raw, newValue: null });
  p.fire('storage', { key: camp.CAMPAIGN_KEY, oldValue: null, newValue: raw });
  p.run('storeCamp()');
  assert.equal(p.state().marks, 0, 'the second tab restored the erased awards');
  assert.ok(keys.every(key => !p.data.has(key)));
});
line('r6cypendingreset. a tab cannot restore reset awards or challenge progress before its storage event arrives', () => {
  const store = earnedCampaign();
  const stale = page(newRun(19, { wild: true }, 'gut'), { store });
  stale.fire('play:click');
  const other = page(null, { store: Object.fromEntries(stale.data) });
  other.fire('startCampaign:click'); other.fire('startCampaign:click');
  stale.data.clear();
  for (const [key, raw] of other.data) stale.data.set(key, raw);
  stale.run('storeCamp()');
  stale.run("s.wave = 6; s.phase = 'lost'; s.vit = 0; finish()");
  const read = key => stale.data.get(key) ?? null;
  assert.equal(camp.challengeBest('gut', read), 0, 'a revoked run wrote challenge history');
  assert.equal(camp.marksTotal(camp.readProgress(read(camp.CAMPAIGN_KEY), () => null, read)), 0, 'a stale writer restored erased campaign awards');
});
line('r6cycardaward. the small games card and game keep marks after an older writer lowers the campaign', () => {
  const low = camp.fresh();
  const store = { ...earnedCampaign(), [camp.CAMPAIGN_KEY]: JSON.stringify(low) };
  const p = page(null, { store });
  assert.equal(p.state().marks, 15);
  assert.deepEqual(defenceProgress(key => store[key] ?? null), { score: p.state().marks, of: 15, finished: true });
});
line('r6cyarchive. the archive holds three exact copies across reloads and replaces the last entry', () => {
  const prefix = camp.UNREADABLE, key = camp.CAMPAIGN_KEY;
  let store = {};
  for (const raw of ['  {1', '  {2', '  {3', '  {4', '  {5']) {
    const p = page(null, { store: { ...store, [key]: raw } });
    store = Object.fromEntries(p.data);
  }
  const archives = data => [...data].filter(([name]) => name.startsWith(prefix));
  const p = page(null, { store });
  assert.deepEqual(archives(p.data).map(([, raw]) => raw), ['  {1', '  {2', '  {5']);
  assert.equal(p.writes.length, 0, 'reopening identical bytes wrote another archive');
  p.fire('storage', { key, newValue: '  {6' });
  assert.deepEqual(archives(p.data).map(([, raw]) => raw), ['  {1', '  {2', '  {6']);
  const reversed = page(null, { store: { ...Object.fromEntries(p.data), [key]: '  {7' }, reverseStorage: true });
  assert.deepEqual(archives(reversed.data).map(([, raw]) => raw), ['  {1', '  {2', '  {7']);
  const legacy = page(null, { store: { ...Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`${prefix}old${i}`, `bad${i}`])), [key]: JSON.stringify(camp.fresh()) } });
  assert.deepEqual(archives(legacy.data).map(([, raw]) => raw), ['bad0', 'bad1', 'bad4']);
});
line('r6cynormalize. accepted campaign bytes are archived before omitted marks are filled in', () => {
  const key = camp.CAMPAIGN_KEY, raw = '  {"v":1,"sites":{"gut":{"held":true,"best":0.7,"plays":1}},"traits":[],"seen":{},"runs":1}  ';
  const p = page(null, { store: { [key]: raw } });
  assert.equal(p.state().marks, 1);
  p.fire('play:click');
  const archiveAt = p.writes.findIndex(([name, bytes]) => name.startsWith(camp.UNREADABLE) && bytes === raw);
  const normalizedAt = p.writes.findIndex(([name]) => name === key);
  assert.ok(archiveAt >= 0 && archiveAt < normalizedAt, 'normalized bytes were saved without an earlier exact archive');
  assert.equal(JSON.parse(p.data.get(key)).sites.gut.third, false);
  const blocked = page(null, { store: { [key]: raw }, failWrite: name => name.startsWith(camp.UNREADABLE) });
  blocked.fire('play:click');
  assert.equal(blocked.data.get(key), raw, 'an unavailable archive lost the original bytes');
});
line('r6store4. each malformed campaign is archived verbatim before replacement and old copies survive later repairs', () => {
  const bad1 = '  {broken\n', bad2 = '   <!bad>  ';
  const p = page(null, { store: { [camp.CAMPAIGN_KEY]: bad1, 'defence:prefs': '{"wins":3,"runs":3,"best":1}' } });
  p.fire('play:click'); p.fire('play:click');
  assert.equal(p.state().screen, 'play');
  const backup = (q, bad) => q.writes.findIndex(([key, value]) => key.startsWith('defence:campaign:unreadable:v1:') && value === bad);
  const before = backup(p, bad1);
  assert.ok(before >= 0 && before < p.writes.findIndex(([key]) => key === camp.CAMPAIGN_KEY));
  assert.equal(p.state().marks, 0, 'an unreadable campaign must not import round 2 wins as fresh progress');
  const [first] = p.writes[before];
  const q = page(null, { store: { ...Object.fromEntries(p.data), [RUN_KEY]: 'null', [camp.CAMPAIGN_KEY]: bad2 } });
  q.fire('play:click'); q.fire('play:click');
  const next = backup(q, bad2);
  assert.ok(next >= 0 && next < q.writes.findIndex(([key]) => key === camp.CAMPAIGN_KEY));
  assert.notEqual(q.writes[next][0], first);
  assert.equal(q.data.get(first), bad1);
  assert.ok(camp.load(JSON.parse(q.data.get(camp.CAMPAIGN_KEY))), 'the active campaign was not fresh and usable');
  const noBackup = page(null, { store: { [camp.CAMPAIGN_KEY]: bad1 }, failWrite: key => key.startsWith('defence:campaign:unreadable:v1:') });
  noBackup.fire('play:click'); noBackup.fire('play:click');
  assert.equal(noBackup.state().screen, 'play', 'an unavailable archive should not prevent play');
  assert.equal(noBackup.data.get(camp.CAMPAIGN_KEY), bad1, 'an archival write failure lost the original bytes');
});
line('r6earlyarchive. opening an unreadable campaign archives it before another build can rewrite it', () => {
  const raw = 'damaged{', key = camp.CAMPAIGN_KEY;
  const p = page(null, { store: { [key]: raw } });
  const backup = [...p.data].filter(([name, value]) => name.startsWith('defence:campaign:unreadable:v1:') && value === raw);
  assert.equal(backup.length, 1, 'the unreadable bytes were left exposed to older tabs');
  const again = page(null, { store: Object.fromEntries(p.data) });
  assert.ok(!again.writes.some(([name]) => name.startsWith('defence:campaign:unreadable:v1:')), 'opening the same save copied the same bytes again');
  again.data.set(key, JSON.stringify(camp.fresh()));
  again.fire('storage', { key });
  assert.equal(again.data.get(backup[0][0]), raw);
});
line('A5. mixed builds: a round 2 run another tab stored after this page loaded is found before a new run begins, and its key is never set to null under that tab', () => {
  const sv = LOCK.saves[0], raw = JSON.stringify(sv.save), later2 = JSON.stringify({ ...sv.save, tick: sv.save.tick + 99 });
  const p = page(null); p.data.set(SAVE_KEY, raw);
  p.fire('play:click');
  assert.deepEqual([p.state().screen, p.state().classic, p.state().tick], ['play', true, sv.save.tick]); assert.equal(p.data.get(SAVE_KEY), raw);
  const q = page(null, { old: raw }); q.fire('play:click'); q.data.set(SAVE_KEY, later2); lose(q);
  assert.equal(q.data.get(SAVE_KEY), later2, 'the round 2 key was set to null over a run another tab had stored');
  const e = page(null); e.data.set(SAVE_KEY, raw); e.fire('storage', { key: SAVE_KEY }); e.fire('play:click'); assert.equal(e.state().classic, true);
});
line('A6. the collector cannot be sent to a point that is not a number: the order is refused and the run stays whole', () => {
  for (const bad of [[NaN, 100], [100, Infinity], ['x', 5], [undefined, undefined]]) {
    const s = newRun(1, opts), rest = [s.col.ax, s.col.ay];
    assert.equal(act(s, { t: 'aim', x: bad[0], y: bad[1] }), false); assert.deepEqual([s.col.ax, s.col.ay], rest);
    for (let i = 0; i < 40; i++) step(s); assert.ok(Number.isFinite(s.col.x) && Number.isFinite(s.col.y));
  }
  const ok = newRun(1, opts); assert.equal(act(ok, { t: 'aim', x: '120', y: 300 }), true); assert.deepEqual([ok.col.ax, ok.col.ay], [120, 300]);
});
line('0. a run and a campaign saved by 0.3.0 and runs saved by 0.3.1, 0.3.2 and 0.3.3 mid-wave (fixtures/r3-*.json, r31-*.json, r32-*.json, r33-*.json) load, go on and finish under 0.4.0; the page continues them', () => {
  for (const [id, name, wave] of [['airway', 'r3-run-airway', 4], ['skin', 'r3-run-skin', 4], ['airway', 'r31-run-airway', 3], ['skin', 'r31-run-skin', 4], ['gut', 'r32-run-gut', 4], ['airway', 'r32-run-airway', 5], ['skin', 'r32-run-skin', 6], ['gut', 'r33-run-gut', 4], ['airway', 'r33-run-airway', 5], ['skin', 'r33-run-skin', 6]]) {
    const raw = R3(name), run = fromSave(JSON.parse(raw));
    assert.ok(run, `${name}: the run did not load`); assert.deepEqual([run.site, run.wave], [id, wave]);
    drive(run, 'sensible', 900 * TPS); assert.ok(done(run)); const r = result(run); assert.ok(Number.isFinite(r.kept) && r.kept >= 0 && r.kept <= 1);
    const p = page(null, { store: { [RUN_KEY]: raw, [camp.CAMPAIGN_KEY]: R3('r3-campaign') } }); p.fire('play:click');
    assert.deepEqual([p.state().screen, p.state().site, p.state().wave, p.state().marks], ['play', id, wave, 4]);
    p.run('for (let i = 0; i < 200; i++) { step(s); for (const e of s.ev) handle(e); s.ev.length = 0; }'); p.fire('pagehide'); assert.ok(fromSave(JSON.parse(p.data.get(RUN_KEY))));
  }
  const c = camp.load(JSON.parse(R3('r3-campaign'))); assert.ok(c); assert.equal(camp.marksTotal(c), 4); assert.ok(camp.held(c, 'gut') && camp.held(c, 'airway'));
});
line('13. an idle tab keeps newer, cleared and replacement checkpoints', () => {
  const original = newRun(1), advanced = newRun(1);
  step(advanced);
  const replacement = newRun(2); replacement.tick = 7;
  for (const next of [toSave(advanced), null, toSave(replacement)]) for (const playing of [false, true]) {
    const { data, fire, state } = page(original), checkpoint = JSON.stringify(next);
    if (playing) fire('play:click');
    data.set(RUN_KEY, checkpoint);
    fire('pagehide');
    assert.equal(data.get(RUN_KEY), checkpoint);
    fire('storage', { key: RUN_KEY });
    assert.deepEqual([state().screen, state().tick, state().phase], ['menu', next?.tick ?? 0, next?.phase ?? null]);
  }
});
line('13. the page continues a round 2 run from defence:run:v1 and never writes that key with anything but null', () => {
  const sv = LOCK.saves[0], raw = JSON.stringify(sv.save);
  const { data, writes, fire, state, run } = page(null, { old: raw });
  fire('play:click');
  assert.deepEqual([state().screen, state().site, state().classic, state().waves, state().tick], ['play', 'gut', true, WAVES.length, sv.save.tick]);
  run('for (let i = 0; i < 40; i++) { step(s); for (const e of s.ev) handle(e); s.ev.length = 0; }');
  fire('pagehide');
  assert.equal(data.get(SAVE_KEY), raw, 'the round 2 save was changed while its run was still going');
  const kept = JSON.parse(data.get(RUN_KEY)); assert.equal(kept.v, RUN_VERSION); assert.equal(kept.opts.classic, true); assert.equal(kept.tick, sv.save.tick + 40);
  // the page that comes back finds the continuation, not the older copy
  const again = page(null, { old: raw, store: { [RUN_KEY]: data.get(RUN_KEY) } }); again.fire('play:click');
  assert.equal(again.state().tick, sv.save.tick + 40);
  run('s.vit = 0.001; s.foes.push({ id: 9e6, k: "bac", lane: 0, d: 1e4, x: 0, y: 0, hp: 1, max: 1, speed: 1, tag: 0, held: 0 }); step(s); for (const e of s.ev) handle(e); s.ev.length = 0;');
  assert.equal(state().result?.lost, true);
  assert.equal(data.get(SAVE_KEY), 'null'); assert.equal(data.get(RUN_KEY), 'null');
  for (const [key, value] of writes) if (key === SAVE_KEY) assert.equal(value, 'null', 'a new shape was written under defence:run:v1');
});
line('13. a campaign run is saved under defence:run:v2 only; a fresh Play lands in the first place at once, with no screen between', () => {
  const { data, writes, fire, state, recs } = page(null);
  fire('play:click');
  assert.deepEqual([state().screen, state().site, state().wave, state().classic], ['play', 'gut', 0, false]);
  fire('pagehide');
  assert.ok(JSON.parse(data.get(RUN_KEY)).v === RUN_VERSION);
  assert.ok(!writes.some(([key]) => key === SAVE_KEY), 'the round 2 key was written');
  const start = recs.find(r => r[0] === 'start')[1];
  assert.match(start.v, /^\d+\.\d+\.\d+$/); assert.equal(start.site, 'gut'); assert.equal(start.buy, 'preview');
});
line('14. a final tick records exactly one outcome, after host damage; a win is written into the campaign', () => {
  for (const [vit, outcome] of [[1, 'lost'], [22, 'won']]) {
    const s = newRun(1);
    s.phase = 'wave'; s.wave = sim.waveCount(s); s.vit = vit;
    Object.assign(s.hosts[0], { inf: 2, shed: 1, sheds: 5 });
    const { data, fire, run, recs } = page(s);
    fire('play:click');
    const actual = run('step(s); for (const e of s.ev) handle(e); JSON.stringify(s.ev.map(e => e.e));');
    assert.deepEqual(JSON.parse(actual), ['scar', outcome]);
    assert.equal(JSON.parse(data.get('defence:prefs')).runs, 1);
    assert.equal(recs.filter(r => r[0] === 'end').length, 1);
    const c = camp.load(JSON.parse(data.get(camp.CAMPAIGN_KEY)));
    assert.deepEqual([c.sites.gut.held, c.sites.gut.whole, c.sites.gut.plays], [outcome === 'won', outcome === 'won', 1]);
    assert.equal(data.get(RUN_KEY), 'null');
  }
  const pending = newRun(1);
  pending.phase = 'wave'; pending.wave = sim.waveCount(pending);
  Object.assign(pending.hosts[0], { inf: 2, shed: 1, sheds: 0 });
  step(pending);
  assert.ok(!done(pending) && pending.foes.length > 0, 'a new foe keeps the final wave open');
});
line('15. a pool is shown before it is paid for: the first tap previews, the second places; paused, neither does anything', () => {
  for (const detail of [0, 1]) {
    const { fire, run, state, recs } = page(newRun(1));
    fire('play:click'); fire('keydown', { key: '1' }); fire('keydown', { key: 'Escape' });
    const snapshot = () => JSON.stringify([state().prot, state().pools, state().tick, state().pending]);
    const before = snapshot();
    fire('p_eat:click', { detail });
    assert.equal(snapshot(), before);
    assert.equal(run("$('tray').inert"), true);
    fire('resume:click'); fire('p_eat:click', { detail });
    assert.deepEqual([state().pools[0], state().pending, state().prot], [null, { t: 'open', kind: 'eat' }, SITES.gut.prot], 'the first tap placed the pool');
    assert.match(state().card.text, /c_eat/);
    fire('p_rush:click', { detail });
    assert.deepEqual([state().pools[0], state().pending.kind], [null, 'rush'], 'looking at another kind placed something');
    fire('p_rush:click', { detail });
    assert.equal(state().pools[0].kind, 'rush');
    assert.equal(state().pending, null);
    assert.equal(run("$('tray').inert"), false);
    assert.deepEqual(recs.filter(r => r[1] === 'preview').map(r => r[2].kind), ['eat', 'rush']);
  }
});
line('15. with "one tap" chosen in the options the first tap places the pool', () => {
  const { fire, state } = page(newRun(1), { conf: { buy: 'direct' } });
  fire('play:click'); fire('keydown', { key: '1' }); fire('p_mark:click', { detail: 1 });
  assert.equal(state().pools[0].kind, 'mark');
});
line('15. a growth is shown first and taken on the second tap, like placing (a choice of two the same); with the one-tap setting one tap grows', () => {
  const s = newRun(1, {}, 'airway'); s.prot = 60; act(s, { t: 'open', n: 0, kind: 'eat' }); act(s, { t: 'grow', n: 0 }); s.ev.length = 0;
  const { fire, state, recs } = page(s);
  fire('play:click'); fire('keydown', { key: '1' });
  assert.match(state().card.text, /br_eat_a.*\n.*br_eat_b/s);
  fire('p_growb:click', { detail: 1 });
  assert.deepEqual([state().pools[0].lv, state().pending], [1, { t: 'grow', br: 'b' }]);
  fire('p_growb:click', { detail: 1 });
  assert.deepEqual([state().pools[0].lv, state().pools[0].br], [2, 'b']);
  assert.deepEqual(recs.filter(r => r[1] === 'branch').map(r => [r[2].kind, r[2].br]), [['eat', 'b']]);
  const g = newRun(1); g.prot = 60; act(g, { t: 'open', n: 0, kind: 'eat' }); g.ev.length = 0;
  // 0.3.1: growing takes the same taps as placing: the first shows, the second pays; the "one tap" setting makes it one
  const p2 = page(g); p2.fire('play:click'); p2.fire('keydown', { key: '1' }); p2.fire('p_grow:click', { detail: 1 });
  assert.deepEqual([p2.state().pools[0].lv, p2.state().pending], [0, { t: 'grow', br: 'a' }]); assert.match(p2.state().card.more, /tapAgainGrow/);
  p2.fire('p_grow:click', { detail: 1 }); assert.equal(p2.state().pools[0].lv, 1);
  const g1 = newRun(1); g1.prot = 60; act(g1, { t: 'open', n: 0, kind: 'eat' }); g1.ev.length = 0;
  const p3 = page(g1, { conf: { buy: 'direct' } }); p3.fire('play:click'); p3.fire('keydown', { key: '1' }); p3.fire('p_grow:click', { detail: 1 });
  assert.equal(p3.state().pools[0].lv, 1);
});
line('15. with names off the cards carry no name for a cell; with names on they do', () => {
  for (const [names, has] of [['on', true], ['off', false]]) {
    const g = newRun(1); g.prot = 60; act(g, { t: 'open', n: 1, kind: 'mark' }); g.ev.length = 0;
    const { fire, state } = page(g, { conf: { names } });
    fire('play:click'); fire('keydown', { key: '1' }); fire('p_eat:click', { detail: 1 });
    assert.equal(/open_eat/.test(state().card.title), has, `preview title "${state().card.title}" with names ${names}`);
    fire('keydown', { key: '1' }); fire('keydown', { key: '2' });
    assert.equal(/open_mark/.test(state().card.title), has, `pool title "${state().card.title}" with names ${names}`);
  }
});
line('16. the collector is taught by what it leaves: protein outside its ring shows the card and beats the ring; one tap on open field ends it', () => {
  const s = newRun(1); s.next = 1e9; s.wave = 1; s.phase = 'calm'; s.stats.opened = 1; s.drops.push({ id: 900, x: 60, y: 100, age: 3 * TPS });
  assert.ok(Math.hypot(60 - s.col.ax, 100 - s.col.ay) > sim.ringOf(s));
  const { fire, state } = page(s); fire('play:click');
  assert.match(state().card.text, /colTeach/);
  fire('c:pointerdown', { clientX: 70, clientY: 110 + state().view.oy, pointerId: 1, preventDefault: noop });
  assert.ok(!/colTeach/.test(state().card?.text ?? ''), 'the card stayed after the ring was moved');
  const off = page(s, { conf: { hints: 'off' } }); off.fire('play:click'); assert.ok(!/colTeach/.test(off.state().card?.text ?? ''), 'shown with hints off');
  const inside = newRun(1); inside.next = 1e9; inside.wave = 1; inside.stats.opened = 1; inside.drops.push({ id: 900, x: inside.col.ax + 20, y: inside.col.ay, age: 3 * TPS });
  const p2 = page(inside); p2.fire('play:click'); assert.ok(!/colTeach/.test(p2.state().card?.text ?? ''), 'shown for protein inside the ring');
});
line('16. calling a wave early: the status line says what it pays, a second tap starts the wave and pays exactly that; while a wave is still walking in a tap does nothing', () => {
  const s = newRun(1); s.wave = 1; s.phase = 'calm'; s.next = s.tick + 10 * TPS;
  const { fire, state, run, recs } = page(s); fire('play:click');
  const bonus = sim.callBonus(s), p0 = state().prot;
  assert.ok(sim.canCall(s) && bonus >= 1);
  // 0.3.3 fix: the first tap only asks; the second brings the wave (mutation onetapcall)
  fire('status:click'); run('lastHud = ""; hud();');
  assert.equal(state().prot, p0, 'one tap called the wave'); assert.equal(state().phase, 'calm'); assert.equal(state().status, 'callSure'); assert.ok(recs.some(r => r[1] === 'call_ask'));
  fire('status:click');
  run('frame();');
  assert.equal(state().prot, p0 + bonus);
  run('for (let i = 0; i < 3; i++) { step(s); for (const e of s.ev) handle(e); s.ev.length = 0; }');
  assert.equal(state().phase, 'wave'); const p1 = state().prot;
  assert.ok(!run('canCall(s)'), 'callable while the wave is still walking in');
  fire('status:click'); assert.equal(state().prot, p1);
  assert.ok(recs.some(r => r[1] === 'call'), 'the call was not recorded');
  assert.ok(recs.some(r => r[1] === 'call' && r[2]?.over === 0), 'the record does not say whether the call was on top of a wave');
  // the question lapses after 4 s (mutation callforever); a tap in the half second after the line came back from under the build bar does nothing (mutation noguard)
  const again = () => { const s = newRun(1); s.wave = 1; s.phase = 'calm'; s.next = s.tick + 10 * TPS; s.prot = 40; act(s, { t: 'open', n: 0, kind: 'rush' }); const p = page(s); p.fire('play:click'); p.run('lastHud = ""; hud();'); return p; };
  const a = again(), a0 = a.state().prot; a.time(1000); a.fire('status:click'); a.time(5200); a.run('lastHud = ""; hud();'); assert.notEqual(a.state().status, 'callSure', 'the question stands after 4 s');
  a.fire('status:click'); assert.deepEqual([a.state().prot, a.state().phase], [a0, 'calm'], 'a tap 4.2 s after the first one called the wave'); a.fire('status:click'); a.run('frame();'); assert.ok(a.state().prot > a0);
  const b = again(), b0 = b.state().prot; b.time(20000); b.fire('keydown', { key: '1' }); b.run('lastHud = ""; hud();'); b.time(21000); b.fire('keydown', { key: '1' }); b.run('lastHud = ""; hud();'); assert.equal(b.state().sel, null);
  b.time(21300); b.fire('status:click'); b.run('lastHud = ""; hud();'); assert.notEqual(b.state().status, 'callSure', 'a tap 0.3 s after the build bar left was taken as the first press');
  b.time(21600); b.fire('status:click'); b.run('lastHud = ""; hud();'); assert.equal(b.state().status, 'callSure'); assert.equal(b.state().prot, b0);
});
line('16. a tap on a pathogen or a tissue cell shows its card at once and moves nothing; a held finger on open field asks what is there and changes only where the collector rests', () => {
  const s = newRun(1); s.next = 1e9; spawnFoe(s, 'vir', 0, 215); const [fx, fy] = at(0, 215); // a point on the path far from every spot
  const { fire, run, state, time, recs } = page(s);
  fire('play:click');
  const oy = state().view.oy, rest0 = state().rest, before = run('JSON.stringify(toSave(s))');
  fire('c:pointerdown', { clientX: fx, clientY: fy + oy, pointerId: 1, preventDefault: noop });
  assert.deepEqual(state().rest, rest0, 'a tap on a virus moved the collector');
  assert.equal(state().inspect, 'vir'); assert.match(state().card.text, /i_vir/);
  assert.equal(run('JSON.stringify(toSave(s))'), before);
  fire('c:pointerup', { pointerId: 1 });
  const h = s.hosts[0]; fire('c:pointerdown', { clientX: h.x, clientY: h.y + oy, pointerId: 2, preventDefault: noop });
  assert.equal(state().inspect, 'host'); assert.match(state().card.more, /i_host_noreach/); assert.deepEqual(state().rest, rest0);
  assert.equal(run('JSON.stringify(toSave(s))'), before);
  fire('c:pointerup', { pointerId: 2 });
  // 0.3.2: with that card open, a tap on open ground only closes it; nothing moves
  const home = run('JSON.stringify(HOME)'), H = JSON.parse(home);
  fire('c:pointerdown', { clientX: H.x, clientY: H.y - 2 + oy, pointerId: 9, preventDefault: noop }); fire('c:pointerup', { pointerId: 9 });
  assert.equal(state().inspect, null, 'the tap did not close the card'); assert.deepEqual(state().rest, rest0, 'the tap that closed a card moved the collector');
  assert.equal(run('JSON.stringify(toSave(s))'), before);
  // open field with nothing open: the ring moves at once; a finger that stays asks what is there (home, here)
  fire('c:pointerdown', { clientX: H.x, clientY: H.y - 2 + oy, pointerId: 3, preventDefault: noop });
  assert.ok(Math.hypot(state().rest.x - H.x, state().rest.y - (H.y - 2)) < 0.01, 'the tap did not move the ring at once');
  const mid = run('JSON.stringify(toSave(s))');
  time(500); run('last = now(); frame();'); // a frame in which no sim time passes: only the held finger is looked at
  assert.equal(state().inspect, 'home'); assert.equal(run('JSON.stringify(toSave(s))'), mid);
  assert.deepEqual(recs.filter(r => r[1] === 'inspect').map(r => r[2].what), ['vir', 'host', 'home']);
  // a finger that moves is a drag: it steers and asks nothing
  const p2 = page(newRun(1)); p2.fire('play:click');
  p2.fire('c:pointerdown', { clientX: 200, clientY: 300, pointerId: 1, preventDefault: noop }); p2.fire('c:pointermove', { clientX: 240, clientY: 300, pointerId: 1 });
  p2.time(900); p2.run('last = now(); frame();');
  assert.equal(p2.state().inspect, null); assert.equal(p2.state().rest.x, 240);
});
line('16. only a tap on open field moves the collector: not a tap above or below the field, not the tap that closes a panel', () => {
  const s = newRun(1); s.next = 1e9;
  const { fire, state } = page(s); fire('play:click');
  const v = state().view, rest0 = state().rest;
  fire('c:pointerdown', { clientX: 200, clientY: Math.max(0, v.oy - 20), pointerId: 1, preventDefault: noop }); fire('c:pointerup', { pointerId: 1 });
  assert.deepEqual(state().rest, rest0, 'a tap on the top bar moved the collector');
  fire('keydown', { key: '1' }); assert.equal(state().sel, 0);
  fire('c:pointerdown', { clientX: v.ox + 30 * v.s, clientY: v.oy + 540 * v.s, pointerId: 2, preventDefault: noop }); fire('c:pointerup', { pointerId: 2 });
  assert.equal(state().sel, null); assert.deepEqual(state().rest, rest0, 'closing the panel moved the collector');
  fire('c:pointerdown', { clientX: v.ox + 30 * v.s, clientY: v.oy + 540 * v.s, pointerId: 3, preventDefault: noop });
  assert.notDeepEqual(state().rest, rest0);
});
line('17. everything the page sends to the lab is a number, a boolean or a short code word (no free text, no ids)', () => {
  const s = newRun(3); s.prot = 99;
  const { fire, run, recs } = page(s);
  fire('play:click'); fire('keydown', { key: '6' }); fire('p_rush:click', { detail: 1 }); fire('p_rush:click', { detail: 1 }); fire('keydown', { key: '6' }); fire('p_grow:click', { detail: 1 }); fire('p_grow:click', { detail: 1 });
  run('s.wave = 3; act(s, { t: "signal", n: 5 }); for (const e of s.ev) handle(e); s.ev.length = 0; s.vit = 0.001; for (let i = 0; i < 400 && !done(s); i++) { step(s); for (const e of s.ev) handle(e); s.ev.length = 0; }');
  fire('mapButton:click'); fire('guideButton:click');
  assert.ok(recs.some(r => r[1] === 'grow') && recs.some(r => r[1] === 'signal') && recs.some(r => r[0] === 'end') && recs.some(r => r[1] === 'guide_open'));
  const bad = [];
  const walk = (v, where) => { if (typeof v === 'number' || typeof v === 'boolean' || v == null) return; if (typeof v === 'string') { if (!/^[a-z0-9_+.\-]{0,24}$/i.test(v)) bad.push(`${where}=${v}`); return; } for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`); };
  for (const r of recs) walk(r.at(-1), r.slice(0, -1).join(':'));
  assert.deepEqual(bad, []);
});

line('a signal resolves on release at the threshold and ignores other pointers', () => {
  for (const [event, ms, zones] of [['pointerup', 799, 0], ['pointerup', 801, 1], ['pointercancel', 801, 0]]) {
    const s = newRun(1); s.wave = 3; act(s, { t: 'open', n: 0, kind: 'eat' });
    const { fire, state, time } = page(s);
    fire('play:click'); fire('keydown', { key: '1' });
    fire('p_signal:pointerdown', { pointerId: 1, preventDefault: noop });
    assert.match(state().card.text, /sigCard/, 'the card does not say what the signal costs while it is held');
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
  for (const id of ORDER) {
    const good = toSave(newRun(4, opts, id));
    assert.ok(load(JSON.parse(JSON.stringify(good))), 'a good save did not load');
    const broken = {
      'pools too short': o => { o.pools = o.pools.slice(0, 3); },
      'a pool of a kind this place does not offer': o => { o.pools[0] = { kind: SITES[id].kinds.includes('help') ? 'laser' : 'help', lv: 0 }; },
      'hosts missing': o => { delete o.hosts; },
      'hosts too short': o => { o.hosts = o.hosts.slice(0, 2); },
      'collector missing': o => { o.col = null; },
      'memory not an object': o => { o.mem = 'x'; },
      'stats missing': o => { delete o.stats; },
      'health not a number': o => { o.vit = 'lots'; },
      'protein not finite': o => { o.prot = null; },
      'wave not a number': o => { o.wave = '3'; },
      'a pathogen on a path that is not there': o => { o.foes.push({ k: 'bac', lane: 7 }); },
    };
    for (const [what, spoil] of Object.entries(broken)) { const o = JSON.parse(JSON.stringify(good)); spoil(o); assert.equal(load(o), null, `${id}, ${what}: loaded`); }
  }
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
const waveOneLoss = (id, kind, o) => {
  const s = newRun(7, o, id); act(s, { t: 'open', n: SITES[id].crossing[1], kind });
  while (s.wave < 1 || s.phase === 'wave') { step(s); if (done(s)) break; }
  return SITES[id].vit - s.vit;
};
line('r2. a first pick on the last stretch holds wave 1 alone on the original four sites: rushers lose none and an eater at most 3; a marker alone holds no bacterium, as its card says', () => {
  for (const id of ['gut', 'airway', 'skin', 'gum']) { const r = waveOneLoss(id, 'rush', opts), e = waveOneLoss(id, 'eat', opts); assert.equal(r, 0, `${id}: rushers alone lost ${r} in wave 1`); assert.ok(e <= 3, `${id}: an eater alone lost ${e} in wave 1`); }
  assert.ok(waveOneLoss('gut', 'mark', opts) >= 3); assert.ok(explain.versus('mark', 'gut').weak.includes('bac'));
});

// ---------------------------------------------------------------- round 3: the sites
line('s1. every site is sound: spots apart, each within reach of an open path, tissue cells on their paths, a first wave of plain bacteria', () => {
  for (const id of ORDER) {
    const site = SITES[id];
    for (const [n, [x, y]] of site.niches.entries()) {
      for (const [m, [u, v]] of site.niches.entries()) if (m > n) assert.ok(Math.hypot(u - x, v - y) >= 56, `${id}: spots ${n} and ${m} are ${Math.hypot(u - x, v - y).toFixed(0)} apart`);
      let best = Infinity; for (const l of site.lanes.keys()) for (let d = 0; d <= laneLength(l, id); d += 4) { const [px, py] = at(l, d, id); best = Math.min(best, Math.hypot(px - x, py - y)); }
      assert.ok(best <= RANGE[1] - 14 && best >= 20, `${id}: spot ${n} is ${best.toFixed(0)} from the nearest path`);
      assert.ok(x >= 30 && x <= 330 && y >= 70 && y <= 505, `${id}: spot ${n} is off the field or under the home ring`);
    }
    assert.ok(site.waves[0].every(([k]) => k === 'bac'), `${id}: the first wave is not plain bacteria`);
    assert.ok(site.waves.flat().every(([k]) => site.foes.includes(k)), `${id}: a wave sends a kind the site does not list`);
    assert.deepEqual(GRADE.problems(site.waves.map((_, i) => site.base + i)), []);
  }
  assert.deepEqual(ORDER, ['gut', 'airway', 'skin', 'gum', 'eye']); assert.deepEqual(PLANNED, ['tonsil']);
});
line('s2. the wave preview tells the truth: on every site and wave it shows exactly the kinds, counts and gaps that then arrive', () => {
  for (const id of ORDER) {
    const s = newRun(5, opts, id); s.stats.opened = 1; // a pool has been opened, so the first wave does not wait
    for (let w = 0; w < SITES[id].waves.length; w++) {
      s.phase = 'calm'; s.wave = w; s.next = s.tick + 1; s.foes = []; s.queue = [];
      const said = nextWave(s); step(s);
      const got = {}; for (const q of s.queue) { (got[q.k] ??= { n: 0, lanes: new Set() }).n++; got[q.k].lanes.add(q.lane); }
      for (const f of s.foes) { (got[f.k] ??= { n: 0, lanes: new Set() }).n++; got[f.k].lanes.add(f.lane); }
      assert.deepEqual(Object.fromEntries(said.map(e => [e.k, e.n])), Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v.n])), `${id} wave ${w + 1}`);
      for (const e of said) for (const l of got[e.k].lanes) assert.ok(e.lanes.includes(l), `${id} wave ${w + 1}: ${e.k} came out of gap ${l}, not shown`);
    }
  }
});
// One pool of one kind, grown twice, alone on the last stretch against one pathogen: does it clear it?
function duel(id, kind, foe, o = opts, { lv = 2, br = 'a', secs = 90 } = {}) {
  const site = SITES[id], n = site.crossing[1], s = newRun(3, o, id); s.prot = 99; s.next = 1e9;
  const [nx, ny] = site.niches[n];
  const lane = [...site.lanes.keys()].map(l => { let b = Infinity; for (let d = 0; d <= laneLength(l, id); d += 4) { const [px, py] = at(l, d, id); b = Math.min(b, Math.hypot(px - nx, py - ny)); } return [b, l]; }).sort((a, b) => a[0] - b[0])[0][1];
  if (kind) { act(s, { t: 'open', n, kind }); for (let i = 0; i < lv; i++) act(s, { t: 'grow', n, br }); }
  s.ev.length = 0; spawnFoe(s, foe, lane, 0);
  const out = { cleared: false, leaked: false, took: false, stripped: false, pieces: 0, leakAt: null };
  for (let i = 0; i < secs * TPS; i++) {
    step(s);
    for (const e of s.ev) { if (e.e === 'strip') out.stripped = true; if (e.e === 'infect') out.took = true; if (e.e === 'leak') { out.leaked = true; out.leakAt ??= s.tick / TPS; } if (e.e === 'clear' && e.k === foe) out.cleared = true; }
    s.ev.length = 0; out.pieces = Math.max(out.pieces, s.foes.filter(f => f.k === 'coc' && foe !== 'coc').length);
    if (!s.foes.length && !s.hosts.some(h => h.inf === 1 || h.inf === 2)) break;
  }
  return out;
}
const HOME_OF = { bac: 'gut', vir: 'gut', fun: 'gut', cap: 'airway', clu: 'skin', coc: 'skin' };
const cannotProblems = o => {
  const out = [];
  for (const kind of ['eat', 'rush', 'mark']) for (const foe of Object.keys(FOES)) if (VERSUS[kind][foe] === 0) { const r = duel(HOME_OF[foe], kind, foe, o); if (!(r.leaked || r.took) || r.cleared) out.push(`${kind} against ${foe}: ${JSON.stringify(r)}`); }
  return out;
};
line('s3. "cannot stop" on a card is true: that kind of pool, grown twice and alone, lets that pathogen through', () => { const p = cannotProblems(opts); assert.deepEqual(p, [], p.join('; ')); });
line('s3. "for" on a card is true: rushers clear a bacterium and a cluster piece; an eater swallows a cluster whole and holds the fungus back; a marker stops a virus and strips a capsule', () => {
  assert.ok(duel('gut', 'rush', 'bac').cleared, 'rushers did not clear a bacterium');
  assert.ok(duel('skin', 'rush', 'coc').cleared, 'rushers did not clear a piece');
  const clu = duel('skin', 'eat', 'clu'); assert.ok(clu.cleared && clu.pieces === 0, `eater against a cluster: ${JSON.stringify(clu)}`);
  const alone = duel('gut', null, 'fun'), held = duel('gut', 'eat', 'fun');
  assert.ok(held.cleared || held.leakAt >= alone.leakAt + 8, `the fungus arrived at ${held.leakAt} s with an eater, ${alone.leakAt} s without`);
  const mv = duel('gut', 'mark', 'vir'); assert.ok(mv.cleared && !mv.leaked, `a marker did not stop a virus: ${JSON.stringify(mv)}`);
  assert.ok(duel('airway', 'mark', 'cap').stripped, 'a marker did not strip a capsule');
  for (const id of ORDER) for (const foe of SITES[id].foes) assert.ok(explain.answers(foe, id).length >= 1, `${id}: nothing on offer is for ${foe}`);
  for (const id of ORDER) for (const kind of SITES[id].kinds) { const v = explain.versus(kind, id); assert.deepEqual([v.good, v.weak], [SITES[id].foes.filter(k => VERSUS[kind][k] === 2), SITES[id].foes.filter(k => VERSUS[kind][k] === 0)]); }
});
line('s4. the capsule: rushers and eaters cannot catch it with its coat on; once a puff has stripped it they can', () => {
  const coated = duel('airway', 'rush', 'cap');
  if (opts.noCoat) assert.fail('coats are off');
  assert.ok(coated.leaked && !coated.cleared);
  const s = newRun(3, opts, 'airway'); s.prot = 99; s.next = 1e9;
  act(s, { t: 'open', n: 4, kind: 'mark' }); act(s, { t: 'open', n: 6, kind: 'rush' }); act(s, { t: 'grow', n: 6 }); act(s, { t: 'grow', n: 6 });
  spawnFoe(s, 'cap', 0, 300); for (let i = 0; i < 60 * TPS && s.foes.length; i++) step(s);
  assert.equal(s.stats.leaks, 0, 'a stripped capsule still got past the rushers');
});
line('s4. known bad: with no coat, rushers alone clear a capsule', () => assert.ok(duel('airway', 'rush', 'cap', OPTS.nocoat).cleared));
line('s5. the cluster: a rusher\'s burst breaks it into three pieces; an eater leaves none', () => {
  const r = duel('skin', 'rush', 'clu');
  assert.equal(r.pieces, 3, `pieces seen: ${r.pieces}`);
  assert.equal(duel('skin', 'eat', 'clu').pieces, 0);
});
line('s5. known bad: with splitting off there are no pieces', () => assert.equal(duel('skin', 'rush', 'clu', OPTS.nosplit).pieces, 0));
const helpGain = o => { const s = newRun(1, o, 'skin'); s.prot = 99; act(s, { t: 'open', n: 3, kind: 'help' }); act(s, { t: 'open', n: 6, kind: 'rush' }); act(s, { t: 'open', n: 0, kind: 'rush' }); return [helpAt(s, 6), helpAt(s, 0), helpAt(s, 3)]; };
line('s6. the helper: a pool inside its ring works faster by the number on its card, a pool outside does not, and it does not speed itself', () => {
  const [inside, outside, self] = helpGain(opts);
  assert.equal(inside, poolFacts('help', 0).rate); assert.equal(outside, 1); assert.equal(self, 1);
  assert.ok(Math.hypot(180 - 182, 318 - 418) <= poolFacts('help', 0).range && Math.hypot(180 - 125, 318 - 104) > poolFacts('help', 0).range);
  assert.equal(rangeOf({ kind: 'help', lv: 0 }), poolFacts('help', 0).range);
  assert.ok(!SITES.gut.kinds.includes('help') && !sim.canOpen(Object.assign(newRun(1), { prot: 99 }), 0, 'help'), 'the helper is offered before the third place');
});
line('s6. known bad: with the helper off nothing is faster', () => assert.equal(helpGain(OPTS.nohelp)[0], 1));
const breathSpan = o => { const s = newRun(1, o, 'airway'); let lo = 9, hi = 0; for (let i = 0; i < BREATH.secs * TPS; i++) { s.tick++; lo = Math.min(lo, breathAt(s)); hi = Math.max(hi, breathAt(s)); } return [lo, hi]; };
line('s7. the breath: in the airway speed swings between 1 - swing and 1 + swing once every breath; in the other places it is 1', () => {
  const [lo, hi] = breathSpan(opts);
  assert.ok(Math.abs(lo - (1 - BREATH.swing)) < 0.01 && Math.abs(hi - (1 + BREATH.swing)) < 0.01, `${lo.toFixed(2)} to ${hi.toFixed(2)}`);
  for (const id of ['gut', 'skin']) { const s = newRun(1, opts, id); s.tick = 77; assert.equal(breathAt(s), 1); }
});
line('s7. known bad: with the breath off speed never changes', () => assert.deepEqual(breathSpan(OPTS.nobreath), [1, 1]));
line('s8. the wound knits: on the knee the left gap sends nothing after wave 3 and the right gap nothing after wave 6', () => {
  const s = play('sensible', 4, opts, { site: 'skin', onTick: x => { for (const f of x.foes) if (f.d < 5) { if (x.wave > 3) assert.notEqual(f.lane, 0, `wave ${x.wave} used the left gap`); if (x.wave > 6) assert.notEqual(f.lane, 2, `wave ${x.wave} used the right gap`); } } });
  assert.ok(s.wave >= 7, 'the run ended before the gaps had closed');
  const t = newRun(1, opts, 'skin'); assert.deepEqual([openLanes(t, 0), openLanes(t, 3), openLanes(t, 6)], [[0, 1, 2], [1, 2], [1]]);
});
const branchOf = (id, br, o) => { const s = newRun(1, o, id); s.prot = 99; act(s, { t: 'open', n: 0, kind: 'eat' }); act(s, { t: 'grow', n: 0 }); act(s, { t: 'grow', n: 0, br }); for (let i = 0; i < 12 * TPS; i++) step(s); return [s.pools[0].br, s.cells.filter(c => c.n === 0).length]; };
line('s9. two ways to grow: from the second place on the last growth is a choice (Pair: two eaters; Glutton: one), and the card\'s numbers are the pool\'s', () => {
  assert.deepEqual(branchOf('airway', 'a', opts), ['a', poolFacts('eat', 2, 'a').cells]);
  assert.deepEqual(branchOf('airway', 'b', opts), ['b', poolFacts('eat', 2, 'b').cells]);
  assert.deepEqual(branchOf('gut', 'b', opts), ['a', 2], 'the first place offered a choice');
  assert.ok(poolFacts('eat', 2, 'b').dps === 2 * poolFacts('eat', 2, 'a').dps && poolFacts('eat', 2, 'b').rest === 0);
  assert.ok(poolFacts('rush', 2, 'b').cells < poolFacts('rush', 2, 'a').cells && poolFacts('mark', 2, 'b').cloud > 0 && poolFacts('mark', 2, 'b').tag > poolFacts('mark', 2, 'a').tag);
  for (const kind of ['eat', 'rush', 'mark', 'help']) for (const lv of [0, 1]) { const g = explain.growth(kind, lv, 'a'); assert.equal(g.cost, GROW[lv]); assert.ok(g.changes.length >= 1 && g.changes.every(c => c.from !== c.to), `${kind} ${lv}: a growth that changes nothing`); }
  const sg = explain.spreadOrGrow('rush'); assert.deepEqual([sg.open, sg.grow, sg.reach], [COST.rush, GROW[0], [RANGE[0], RANGE[1]]]);
});
line('s9. known bad: with branches off the second way is not taken', () => assert.deepEqual(branchOf('airway', 'b', OPTS.nobranch), ['a', 2]));
// A net must slow what walks through it, a cloud must tag the neighbours.
line('s9. Net and Cloud do what their cards say: a net slows what walks through it; a cloud tags what stands near its target', () => {
  const s = newRun(1, opts, 'airway'); s.prot = 99; s.next = 1e9;
  act(s, { t: 'open', n: 6, kind: 'rush' }); act(s, { t: 'grow', n: 6 }); act(s, { t: 'grow', n: 6, br: 'b' });
  spawnFoe(s, 'bac', 0, 700); let nets = 0; for (let i = 0; i < 20 * TPS; i++) { step(s); nets = Math.max(nets, s.nets.length); }
  assert.ok(nets >= 1, 'no net was left');
  const c = newRun(1, opts, 'airway'); c.prot = 99; c.next = 1e9;
  act(c, { t: 'open', n: 6, kind: 'mark' }); act(c, { t: 'grow', n: 6 }); act(c, { t: 'grow', n: 6, br: 'b' });
  spawnFoe(c, 'bac', 0, 700); spawnFoe(c, 'bac', 0, 712); let both = false; for (let i = 0; i < 8 * TPS && !both; i++) { step(c); both = c.foes.length === 2 && c.foes.every(f => f.tag > c.tick); }
  assert.ok(both, 'one puff did not tag both');
});
// 0.3.1 C2: the Net is worth its four cells because its slow multiplies with a marker's tag; the helper adds nothing to a signal.
const crawl = o => { const s = newRun(1, o, 'skin'); s.next = 1e9; const f = spawnFoe(s, 'bac', 0, 300) ?? s.foes.at(-1); const run = (tag, net) => { f.tag = tag ? 1e9 : 0; s.nets = net ? [{ x: f.x, y: f.y, until: 1e9 }] : []; const d0 = f.d; step(s); return f.d - d0; }; const free = run(false, false); return [run(true, false) / free, run(false, true) / free, run(true, true) / free]; };
line('C2. a net slows a pathogen to half, a tag to half, and both together to a quarter', () => {
  const [tag, net, both] = crawl(opts).map(x => Math.round(x * 100) / 100);
  assert.equal(tag, 0.5); assert.equal(net, 0.5); assert.equal(both, 0.25);
});
line('C2. known bad: without stacking a tagged pathogen in a net walks at half speed', () => assert.equal(Math.round(crawl(OPTS.nostack)[2] * 100), 50));
const hotHelp = o => { const s = newRun(1, o, 'skin'); s.prot = 99; s.next = 1e9; act(s, { t: 'open', n: 3, kind: 'help' }); act(s, { t: 'open', n: 6, kind: 'rush' }); s.wave = 3; const p = s.pools[6]; const gain = () => { s.cells = s.cells.filter(c => c.n !== 6); p.regen = 0; step(s); return p.regen; }; const helped = gain(); assert.ok(act(s, { t: 'signal', n: 6 }), 'the signal was refused'); return gain() / (helped / helpAt(s, 6)); };
line('C2. the helper adds nothing to a signal: a signalled pool works at the signal\'s rate (x2), not the two multiplied', () => assert.equal(Math.round(hotHelp(opts) * 100), 200));
line('C2. known bad: with help added to every pool a signalled, helped pool works faster than x2', () => assert.ok(hotHelp(OPTS.helpall) > 2.05));
// 0.3.1 C1: every marrow trait is a trade; what each costs is on its card and in the sim.
const tradeFacts = o => {
  const rate = (trait, kind, read, hot) => { const s = newRun(1, { ...o, traits: trait ? [trait] : [] }, 'skin'); s.prot = 99; s.next = 1e9; act(s, { t: 'open', n: 6, kind }); s.wave = 3; const p = s.pools[6]; if (hot) act(s, { t: 'signal', n: 6 }); s.cells = s.cells.filter(c => c.n !== 6); p.regen = 0; p.fire = 100; step(s); return read(p); };
  const r = (trait, kind, read, hot) => Math.round(100 * rate(trait, kind, read, hot) / rate(null, kind, read, hot));
  return { patient: r('patient', 'rush', p => p.regen), keen: r('keen', 'mark', p => 100 - p.fire), cool: Math.round(100 * rate('cool', 'rush', p => p.regen, true) / rate('cool', 'rush', p => p.regen)), deep: newRun(1, { ...o, traits: ['deep'] }).prot - newRun(1, o).prot };
};
line('C1. each trait costs what its card says: patient rushers regrow x0.85, keen markers puff x0.82, a cool signal works x1.3, deep pockets start with 3 more protein', () => assert.deepEqual(tradeFacts(opts), { patient: 85, keen: 82, cool: 130, deep: 3 }));
line('C1. known bad: without the trades the traits cost nothing', () => assert.deepEqual(tradeFacts({ ...opts, noTrade: true }), { patient: 100, keen: 100, cool: 200, deep: 0 }));
line('C1. a run continued from rounds 1 and 2 keeps the traits without a cost', () => assert.deepEqual(tradeFacts({ ...opts, classic: true }).deep, 0));
// 0.3.1 C4: the next wave may be called on top of the one on the board, once that wave has all walked in.
const pile = o => { const s = newRun(1, o, 'airway'); s.wave = 2; s.phase = 'wave'; s.queue = []; s.next = 1e9; spawnFoe(s, 'bac', 0, 100); const p0 = s.prot, can = sim.canCall(s), pay = can ? sim.callBonus(s) : 0; act(s, { t: 'call' }); step(s); return { can, pay, got: s.prot - p0, wave: s.wave }; };
line('C4. calling during a wave: allowed once the whole wave has walked in, pays the stated protein, and the next wave starts on top of it; never on the last wave', () => {
  const r = pile(opts); assert.ok(r.can); assert.equal(r.pay, sim.PILE); assert.equal(r.got, sim.PILE); assert.equal(r.wave, 3);
  const s = newRun(1, opts, 'airway'); s.wave = 2; s.phase = 'wave'; s.queue = [{}]; spawnFoe(s, 'bac', 0, 100); assert.ok(!sim.canCall(s), 'callable while the wave is still walking in');
  const l = newRun(1, opts, 'airway'); l.wave = sim.waveCount(l); l.phase = 'wave'; l.queue = []; spawnFoe(l, 'bac', 0, 100); assert.ok(!sim.canCall(l), 'callable on the last wave');
});
line('C4. a wave called on top of another survives a save between the tap and the next tick, pays once, and a second chance does not keep its protein', () => {
  const s = newRun(1, opts, 'airway'); s.wave = 2; s.phase = 'wave'; s.queue = []; s.next = 1e9; spawnFoe(s, 'bac', 0, 100); const p0 = s.prot;
  assert.ok(act(s, { t: 'call' })); assert.ok(!sim.canCall(s), 'the same wave could be called twice before the next tick'); act(s, { t: 'call' }); assert.equal(s.prot, p0 + sim.PILE);
  const back = load(JSON.parse(JSON.stringify(toSave(s)))); assert.ok(back, 'the save was refused'); step(back); assert.equal(back.wave, 3); assert.equal(back.prot, p0 + sim.PILE);
  step(s); const cp = JSON.parse(s.cp); assert.equal(cp.prot, p0, 'the second chance keeps the protein of the call'); assert.equal(cp.wave, 2);
  assert.ok(!sim.canCall(Object.assign(newRun(1, opts, 'gut'), { wave: 2, phase: 'wave', queue: [], foes: s.foes })), 'the teaching place offers the risk');
});
line('C4. known bad: with piling off a wave on the board cannot be called over', () => { const r = pile(OPTS.nopile); assert.ok(!r.can); assert.equal(r.got, 0); assert.equal(r.wave, 2); });

// ---------------------------------------------------------------- round 3: what the end card says
const adviceShare = (bot, key, id = 'gut', o = opts) => { let n = 0; for (let seed = 1; seed <= few; seed++) { const r = result(play(bot, seed, o, { site: id })); if (explain.advise(r).some(a => typeof key === 'function' ? key(a) : a.key === key)) n++; } return n / few; };
line('e1. the end card tells the spread player why: after the owner-like spread run on the airway it says "most pools still small" at least 70% of the time, and never to the careful plan', () => {
  const a = adviceShare('spread', 'bac_spread', 'airway'), b = adviceShare('sensible', 'bac_spread', 'airway');
  assert.ok(a >= 0.7, `said to the spread player in ${pc(a)} of runs`); assert.equal(b, 0);
});
line('e1. and the advice is true: the same spread with its pools grown keeps at least 20 points more tissue', () => { const d = sum('spread-grow').kept - sum('spread').kept; assert.ok(d >= 0.2, `${pc(d)}`); });
line('e2. every line of advice names a loss that happened: losses add up to the tissue lost, largest first', () => {
  for (const id of ORDER) for (const bot of ['spread', 'random', 'sensible']) for (let seed = 1; seed <= 4; seed++) {
    const r = result(play(bot, seed, opts, { site: id })), lost = explain.losses(r), total = lost.reduce((a, b) => a + b.n, 0), gone = SITES[id].vit * (1 - r.kept) + r.mended; // 0.4.0: all that was lost, before anything was mended back
    if (!r.lost) assert.ok(Math.abs(total - gone) <= 1.01, `${id} ${bot} ${seed}: losses ${total}, tissue gone ${gone.toFixed(2)}`);
    for (let i = 1; i < lost.length; i++) assert.ok(lost[i - 1].n >= lost[i].n);
    const adv = explain.advise(r); assert.ok(adv.length <= 2);
    for (const a of adv) assert.ok(Object.hasOwn(tables.en, 'adv_' + a.key), `no words for ${a.key}`);
    for (const a of adv) { const what = a.key.split('_')[0]; if (['vir', 'cap', 'fun', 'clu', 'bac'].includes(what) && a.key !== 'bac_spread') assert.ok(lost.some(l => l.what === what), `${id} ${bot} ${seed}: advice about ${what}, which cost nothing`); }
  }
  assert.deepEqual(explain.advise({ pools: [null, null], leakBy: { bac: 22 }, scars: 0, burned: 0, faded: 0, called: 0, lost: true, kept: 0 }), [{ key: 'nopool', n: 0 }]);
});
line('e4. a second loss is told something else, and something concrete: the path that leaked most and the kind that did not reach it, or reached it small', () => {
  let named = 0, runs = 0;
  for (const id of ORDER) for (const bot of ['spread', 'random', 'swap-eat-rush', 'swap-mark-rush']) for (let seed = 1; seed <= 6; seed++) {
    const s = play(bot, seed, opts, { site: id }), r = result(s); if (!r.lost) continue; runs++;
    const first = explain.advise(r), second = explain.advise(r, first.map(a => a.key));
    assert.ok(second.length >= 1 && second.length <= 2);
    // only when nothing else is left may a line come twice (0.3.2: said exactly; two lines that are all there is may repeat)
    const other = explain.advise(r, ['zz']).some(a => !first.some(b => b.key === a.key));
    if (other || second.some(a => !first.some(b => b.key === a.key))) assert.ok(!second.every(a => first.some(b => b.key === a.key)), `${id} ${bot} ${seed}: the second loss heard only ${second.map(a => a.key)} again`);
    const w = second.find(a => a.key.startsWith('where_')); if (!w) continue; named++;
    assert.equal(second[0], w, 'the concrete line comes first');
    assert.ok(r.leakAt[`${w.foe}|${w.lane}`] >= 2, `${id} ${bot} ${seed}: named a path that did not leak`);
    assert.ok(Object.values(r.leakAt).every(n => n <= w.n), 'named a path that was not the worst');
    assert.ok(explain.answers(w.foe, id).includes(w.kind));
    const near = r.pools.map((p, n) => p && p.kind === w.kind && explain.nearLane(id, w.lane, ...SITES[id].niches[n]) <= sim.rangeOf(s.pools[n]) - 14 ? p : null).filter(Boolean);
    if (w.key === 'where_swap') assert.ok(r.pools.every(Boolean) && r.sells, 'said to change a pool with a spot free');
    if (w.key === 'where_none' || w.key === 'where_swap') assert.equal(near.length, 0, `${id} ${bot} ${seed}: said no ${w.kind} reaches the path, and one does`);
    else assert.ok(near.length > 0 && near.every(p => p.lv < 2), `${id} ${bot} ${seed}: said the ${w.kind} pools there are small`);
    for (const k of ['adv_where_none', 'adv_where_small', 'side_' + w.side, 'k_' + w.foe, 'open_' + w.kind]) assert.ok(Object.hasOwn(tables.en, k) && Object.hasOwn(tables.tr, k), k);
  }
  assert.ok(runs >= 20 && named >= runs * 0.5, `a concrete line in ${named} of ${runs} second losses`);
  assert.deepEqual(explain.advise({ site: 'gut', pools: [null, null], leakBy: { bac: 22 }, scars: 0, burned: 0, faded: 0, called: 0, lost: true, kept: 0 }, ['nopool']), [{ key: 'nopool', n: 0 }]);
});
line('e4. the page: the end card of a second loss on the same place does not repeat the first card', () => {
  const p = page(going(), { conf: { retry: 'off' } }); p.fire('play:click'); lose(p); p.later();
  const a = p.run('advice.map(a => a.key).join()'), told = p.run('told.gut.join()');
  p.fire('endAgain:click'); p.run('act(s, { t: "open", n: 0, kind: "rush" }); while (s.phase !== "lost") step(s); for (const e of s.ev) handle(e); s.ev.length = 0;'); p.later();
  const b = p.run('advice.map(a => a.key).join()');
  assert.equal(p.state().screen, 'end'); assert.ok(a && b && a === told && a !== b, `first: ${a} / second: ${b}`);
});
line('e3. the advice about each new pathogen is true where it lives: no markers in the airway and no eaters on the knee lose the place', () => {
  const a = sum('swap-mark-rush', opts, few, 'airway'), k = sum('no-eat', opts, few, 'skin');
  assert.ok(a.wins <= 0.1, `airway without markers wins ${pc(a.wins)}`); assert.ok(k.wins <= 0.1, `knee without eaters wins ${pc(k.wins)}`);
  // 0.3.3: on a full board the same thing is said as "change a pool to Markers"
  assert.ok(adviceShare('swap-mark-rush', a => ['cap_nomark', 'vir_nomark'].includes(a.key) || (a.key === 'swap_none' && a.kind === 'mark'), 'airway') >= 0.7);
  assert.ok(adviceShare('no-eat', a => a.key === 'clu_noeat' || a.key === 'scar_swap' || (a.key === 'swap_none' && a.kind === 'eat'), 'skin') >= 0.7);
});

// ---------------------------------------------------------------- round 3: marks, the second chance, the campaign
line('m1. marks: Held for a win; Whole for 60% of the tissue; the third mark by its own rule; none of the last two after a second chance', () => {
  const s = newRun(1, opts); s.phase = 'won';
  assert.deepEqual(marksOf(s), { held: true, whole: true, third: true });
  s.vit = SITES.gut.vit * WHOLE - 0.01; assert.equal(marksOf(s).whole, false);
  s.vit = SITES.gut.vit; s.stats.opened = LEAN + 1; assert.equal(marksOf(s).third, false);
  s.stats.opened = LEAN; s.stats.retries = 1; assert.deepEqual(marksOf(s), { held: true, whole: false, third: false });
  s.stats.retries = 0; s.phase = 'lost'; assert.deepEqual(marksOf(s), { held: false, whole: false, third: false });
  const a = newRun(1, opts, 'airway'); a.phase = 'won'; a.stats.burned = 1.2; assert.equal(marksOf(a).third, false); a.stats.burned = 0.9; assert.equal(marksOf(a).third, true);
  const k = newRun(1, opts, 'skin'); k.phase = 'won'; k.stats.scars = 1; assert.equal(marksOf(k).third, false); k.stats.scars = 0; assert.equal(marksOf(k).third, true);
});
const retryFacts = o => {
  const lost = play('spread', 2, o, { site: 'airway' });
  if (lost.phase !== 'lost') return null;
  const again = canRetry(lost) ? retry(lost) : null;
  return { lost, again };
};
line('m2. the second chance: a lost run comes back as it stood when the calm before its last wave began, and says so', () => {
  const f = retryFacts(opts); assert.ok(f, 'the spread plan did not lose the airway on seed 2');
  assert.ok(f.again, 'no second chance was offered');
  const { lost, again } = f;
  assert.deepEqual([again.phase, again.wave, again.stats.retries], ['calm', lost.wave - 1, 1]);
  assert.ok(again.vit > 0 && again.tick < lost.tick);
  assert.deepEqual(again.pools.map(p => p?.kind ?? null), JSON.parse(lost.cp).pools.map(p => p?.kind ?? null));
  assert.equal(again.prot, JSON.parse(lost.cp).prot, 'the protein held when that wave began did not come back'); assert.ok(JSON.parse(lost.cp).tick < lost.tick);
  const twice = retry(lost); assert.deepEqual(toSave(twice), toSave(again), 'the same loss gave two different second chances');
  assert.ok(fromSave(JSON.parse(JSON.stringify(toSave(again)))), 'a run on its second chance does not save and load');
  assert.equal(canRetry(newRun(1)), false);
  const old = fromOldSave(JSON.parse(JSON.stringify(LOCK.saves[0].save))); old.vit = 0.001; old.foes.push({ id: 9e6, k: 'bac', lane: 0, d: 1e4, x: 0, y: 0, hp: 1, max: 1, speed: 1, tag: 0, held: 0 }); step(old);
  assert.equal(old.phase, 'lost'); assert.equal(canRetry(old), false, 'a round 2 run was offered a rule it was not begun on');
});
line('m2. known bad: with the second chance off none is offered', () => assert.equal(retryFacts({ noRetry: true })?.again ?? null, null));
line('m3. the campaign: marks only add, the next place opens when the one before is held, supply is one protein per mark there (three at most)', () => {
  const c = camp.fresh();
  assert.deepEqual([camp.open(c, 'gut'), camp.open(c, 'airway'), camp.nextSite(c), camp.supplyFor(c, 'airway')], [true, false, 'gut', 0]);
  assert.deepEqual(camp.record(c, { site: 'gut', won: false, kept: 0, marks: { held: false, whole: false, third: false } }), []);
  assert.equal(camp.open(c, 'airway'), false);
  assert.deepEqual(camp.record(c, { site: 'gut', won: true, kept: 0.4, marks: { held: true, whole: false, third: true } }), ['held', 'third']);
  assert.deepEqual([camp.open(c, 'airway'), camp.nextSite(c), camp.supplyFor(c, 'airway'), camp.marksTotal(c)], [true, 'airway', 2, 2]);
  assert.deepEqual(camp.record(c, { site: 'gut', won: true, kept: 0.9, marks: { held: true, whole: true, third: false } }), ['whole']);
  assert.deepEqual(camp.record(c, { site: 'gut', won: false, kept: 0, marks: { held: false, whole: false, third: false } }), []);
  assert.deepEqual([c.sites.gut.held, c.sites.gut.whole, c.sites.gut.third, c.sites.gut.best, c.sites.gut.plays, camp.supplyFor(c, 'airway')], [true, true, true, 0.9, 4, 3]);
  assert.deepEqual(camp.record(c, { site: 'elbow', won: true, kept: 1, marks: { held: true, whole: true, third: true } }), []);
  const s = newRun(1, { supply: camp.supplyFor(c, 'airway') }, 'airway'); assert.equal(s.prot, SITES.airway.prot + 3);
  assert.equal(newRun(1, { supply: 99 }, 'airway').prot, SITES.airway.prot + 3, 'supply is not capped');
});
line('m4. the marrow: a trait opens with its place, costs nothing, can be changed back at any time, and one slot holds one', () => {
  const c = camp.fresh();
  assert.equal(camp.toggleTrait(c, 'quick'), false); assert.deepEqual(camp.chosen(c), []);
  camp.record(c, { site: 'gut', won: true, kept: 0.5, marks: { held: true, whole: false, third: false } });
  const before = JSON.stringify(c.sites);
  assert.equal(camp.toggleTrait(c, 'quick'), true); assert.deepEqual(camp.chosen(c), ['quick']);
  assert.equal(camp.toggleTrait(c, 'keen'), true); assert.deepEqual(camp.chosen(c), ['keen'], 'one slot held two traits');
  assert.equal(camp.toggleTrait(c, 'keen'), true); assert.deepEqual(camp.chosen(c), []);
  assert.equal(camp.toggleTrait(c, 'cool'), false, 'a trait of a place not yet held was open');
  assert.equal(JSON.stringify(c.sites), before, 'changing a trait cost something');
  for (const id of ['airway', 'skin']) camp.record(c, { site: id, won: true, kept: 0.9, marks: { held: true, whole: true, third: false } });
  assert.equal(camp.slots(c), 2); camp.toggleTrait(c, 'cool'); camp.toggleTrait(c, 'deep'); camp.toggleTrait(c, 'quick'); assert.deepEqual(camp.chosen(c), ['deep', 'quick']);
  assert.deepEqual([...camp.TRAITS].sort(), [...TRAITS].sort());
});
const traitFacts = o => {
  const deep = newRun(1, { ...o, traits: ['deep'] }); deep.next = 1e9; for (let i = 0; i < 8; i++) deep.drops.push({ id: 90 + i, x: deep.col.x, y: deep.col.y, age: 0 }); step(deep);
  return { carry: deep.col.carry, burn: signalCost(newRun(1, { ...o, traits: ['cool'] })) / signalCost(newRun(1, o)) };
};
line('m4. the traits do what the marrow says: deep pockets carry 6 on the gut (4 without), a cool head burns 40% less', () => { const f = traitFacts(opts); assert.equal(f.carry, 6); assert.ok(Math.abs(f.burn - 0.6) < 1e-9); assert.equal(COLLECTOR.carry, 3); });
// The other three traits, each measured where it acts.
const traitTimes = (o, trait) => {
  const tr = trait ? { ...o, traits: [trait] } : o, out = {};
  // quick: seconds until an emptied rusher pool regrows its first cell
  const q = newRun(1, tr); q.next = 1e9; q.prot = 99; act(q, { t: 'open', n: 0, kind: 'rush' }); q.cells = q.cells.filter(c => c.n !== 0); q.pools[0].regen = 0; q.ev.length = 0;
  for (let i = 0; i < 20 * TPS && out.regrow === undefined; i++) { step(q); if (q.ev.some(e => e.e === 'regrow')) out.regrow = q.tick / TPS; q.ev.length = 0; }
  // patient: how long an eater rests after a meal
  const e = newRun(1, tr); e.next = 1e9; e.prot = 99; act(e, { t: 'open', n: 5, kind: 'eat' }); spawnFoe(e, 'bac', 0, 420);
  for (let i = 0; i < 60 * TPS && out.rest === undefined; i++) { step(e); const c = e.cells.find(x => x.rest > e.tick); if (c) out.rest = (c.rest - e.tick) / TPS; }
  // keen: how long a tag lasts
  const k = newRun(1, tr); k.next = 1e9; k.prot = 99; act(k, { t: 'open', n: 5, kind: 'mark' }); spawnFoe(k, 'fun', 0, 420);
  for (let i = 0; i < 30 * TPS && out.tag === undefined; i++) { step(k); const f = k.foes.find(x => x.tag > k.tick); if (f) out.tag = (f.tag - k.tick) / TPS; }
  return out;
};
line('m4. quick marrow regrows rushers 25% faster, patient eaters rest half as long, keen markers tag for 5 s (3 s without)', () => {
  const base = traitTimes(opts), q = traitTimes(opts, 'quick'), p = traitTimes(opts, 'patient'), k = traitTimes(opts, 'keen');
  assert.ok(base.regrow > 0 && base.rest > 0 && base.tag > 0, JSON.stringify(base));
  assert.ok(Math.abs(base.regrow / q.regrow - 1.25) < 0.06, `regrow ${base.regrow} s against ${q.regrow} s`);
  assert.ok(Math.abs(p.rest / base.rest - 0.5) < 0.06, `rest ${base.rest} s against ${p.rest} s`);
  assert.ok(Math.abs(base.tag - 3) <= 0.06 && Math.abs(k.tag - 5) <= 0.06, `tag ${base.tag} s against ${k.tag} s`);
});
line('m4. known bad: with traits off quick, patient and keen change nothing', () => { const o = OPTS.notraits, b = traitTimes(o); assert.deepEqual([traitTimes(o, 'quick').regrow, traitTimes(o, 'patient').rest, traitTimes(o, 'keen').tag], [b.regrow, b.rest, b.tag]); });
line('m3. supply is real protein at the start and nothing else: +n on the place it is sent to, none without marks', () => {
  for (const id of ORDER) { const a = newRun(1, opts, id), b = newRun(1, { ...opts, supply: 2 }, id); assert.equal(a.prot, SITES[id].prot); assert.equal(b.prot, SITES[id].prot + 2); const { prot: _a, opts: _o, ...ra } = toSave(a), { prot: _b, opts: _p, ...rb } = toSave(b); assert.deepEqual(rb, ra); }
});
line('m4. known bad: with traits off they change nothing', () => assert.deepEqual(traitFacts(OPTS.notraits), { carry: 4, burn: 1 }));
line('m5. the campaign save: versioned key, a round trip keeps everything, another version or a broken value is refused, nothing depends on the clock', () => {
  assert.equal(camp.CAMPAIGN_KEY, 'defence:campaign:v1'); assert.equal(camp.CAMPAIGN_VERSION, 1);
  const c = camp.fresh(); camp.record(c, { site: 'gut', won: true, kept: 0.7, marks: { held: true, whole: true, third: false } }); camp.toggleTrait(c, 'keen'); camp.see(c, ['eat', 'bac', 'nonsense']);
  const back = loadCamp(JSON.parse(JSON.stringify(c)));
  assert.deepEqual(back, c); assert.deepEqual(Object.keys(back.seen), ['eat', 'bac']);
  assert.equal(loadCamp({ ...c, v: 2 }), null, 'a campaign of another version loaded');
  for (const spoil of [o => { o.sites = []; }, o => { o.sites.gut.held = 'yes'; }, o => { o.traits = 'quick'; }, o => { delete o.seen; }]) { const o = JSON.parse(JSON.stringify(c)); spoil(o); assert.equal(loadCamp(o), null); }
  assert.equal(loadCamp(null), null); assert.equal(loadCamp('x'), null);
  // a trait or a whole mark that the sites in the value do not justify is dropped, not trusted
  assert.deepEqual(loadCamp({ ...camp.fresh(), traits: ['cool', 'quick'] }).traits, []);
  assert.equal(loadCamp({ ...camp.fresh(), sites: { gut: { held: false, whole: true, third: true } } }).sites.gut.whole, false);
  assert.ok(!/Date|performance|setTimeout/.test(readFileSync(new URL('./campaign.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '')), 'the campaign reads a clock');
});
line('m5. a player who won in rounds 1 and 2 starts the campaign with the gut held', () => {
  assert.deepEqual(camp.fromOldPrefs({ v: 1, runs: 5, wins: 2, best: 0.72 }).sites.gut, { held: true, whole: true, third: false, best: 0.72, plays: 5 });
  assert.equal(camp.fromOldPrefs({ v: 1, runs: 3, wins: 1, best: 0.3 }).sites.gut.whole, false);
  assert.deepEqual(camp.fromOldPrefs({ v: 1, runs: 3, wins: 0, best: 0 }).sites, {}); assert.deepEqual(camp.fromOldPrefs(null).sites, {});
  const { state } = page(null, { store: { 'defence:prefs': JSON.stringify({ v: 1, sound: true, runs: 4, wins: 1, best: 0.8 }) } });
  assert.deepEqual([state().held, state().marks], [['gut'], 2]);
});
line('m6. the page: a second chance after a loss continues the same place from the calm before, and its win earns Held only', () => {
  const lost = retryFacts({}).lost;
  const live = fromSave(JSON.parse(lost.cp)); live.cp = lost.cp;
  const { fire, run, state, data, recs } = page(live);
  fire('play:click');
  run('while (s.phase !== "wave") step(s); s.ev.length = 0; s.vit = 0.001; s.foes.push({ id: 9e6, k: "bac", lane: 0, d: 1e4, x: 0, y: 0, hp: 1, max: 1, speed: 1, tag: 0, held: 0 }); step(s); for (const e of s.ev) handle(e); s.ev.length = 0;');
  assert.equal(state().result?.lost, true);
  fire('endRetry:click');
  assert.deepEqual([state().screen, state().site, state().retries, state().phase], ['play', 'airway', 1, 'calm']);
  assert.equal(JSON.parse(data.get(RUN_KEY)).stats.retries, 1);
  assert.ok(recs.some(r => r[1] === 'retry'));
  run('s.phase = "wave"; s.wave = waveCount(s); s.queue = []; s.foes = []; step(s); for (const e of s.ev) handle(e); s.ev.length = 0;');
  assert.deepEqual(state().result.marks, { held: true, whole: false, third: false });
  const off = page(live, { conf: { retry: 'off' } }); off.fire('play:click');
  off.run('while (s.phase !== "wave") step(s); s.ev.length = 0; s.vit = 0.001; s.foes.push({ id: 9e6, k: "bac", lane: 0, d: 1e4, x: 0, y: 0, hp: 1, max: 1, speed: 1, tag: 0, held: 0 }); step(s); for (const e of s.ev) handle(e); s.ev.length = 0;');
  assert.equal(off.run("$('endRetry').hidden"), true, 'the second chance was offered with the option off');
});

// ---------------------------------------------------------------- words
line('words: English and Turkish have the same keys, none empty', () => {
  const en = Object.keys(tables.en).sort(), tr = Object.keys(tables.tr).sort();
  assert.deepEqual(tr, en);
  for (const l of ['en', 'tr']) for (const [k, v] of Object.entries(tables[l])) assert.ok(String(v).trim(), `${l}.${k} is empty`);
});
line('words: every key the page asks for exists, including the ones it builds from a site, a kind, a mark or a trait', () => {
  const main = readFileSync(new URL('./main.js', import.meta.url), 'utf8'), html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const need = new Set([...main.matchAll(/\bt\('([A-Za-z0-9_]+)'\s*[,)]/g)].map(m => m[1]));
  for (const k of ['molecule', 'cell', 'tissue', 'organ', 'system', 'organism', 'population', 'community', 'ecosystem', 'biosphere']) need.add('rung_' + k);
  for (const m of html.matchAll(/data-i18n(?:-title|-aria)?="([^"]+)"/g)) need.add(m[1]);
  for (const id of [...ORDER, ...PLANNED]) need.add('site_' + id);
  for (const id of ORDER) for (const k of ['rule_' + id, `st_${id}_1`, `st_${id}_2`, `st_${id}_won`, `st_${id}_lost`, 'mk_' + SITES[id].third, 'mkd_' + SITES[id].third]) need.add(k);
  for (const k of sim.ALL_KINDS) { need.add('open_' + k); need.add('c_' + k); for (const lv of [0, 1]) for (const c of explain.growth(k, lv, 'a').changes) need.add('fact_' + c.key); }
  for (const k of ['eat', 'rush', 'mark']) for (const br of ['a', 'b']) { need.add(`br_${k}_${br}`); need.add(`bl_${k}_${br}`); for (const c of explain.growth(k, 1, br).changes) need.add('fact_' + c.key); }
  for (const k of Object.keys(FOES)) { need.add('i_' + k); if (k !== 'coc') need.add('k_' + k); }
  for (const k of camp.GUIDE) { need.add('g_' + k); need.add('gd_' + k); }
  for (const tr of camp.TRAITS) { need.add('tr_' + tr); need.add('trd_' + tr); }
  for (const k of ['hints_on', 'hints_off', 'speed_1', 'speed_1_4', 'speed_2', 'buy_preview', 'buy_direct', 'names_on', 'names_off', 'retry_on', 'retry_off', 'hints', 'speed', 'buy', 'names', 'retry']) need.add('set_' + k);
  const missing = [...need].filter(k => !Object.hasOwn(tables.en, k));
  assert.deepEqual(missing, []);
});
line('words: scientific names of cells are written only in the field guide (show first; the guide names)', () => {
  const page = readFileSync(new URL('./main.js', import.meta.url), 'utf8') + readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const w of ['macrophage', 'neutrophil', 'antibod', 'cytokine', 'lymphocyte']) assert.ok(!new RegExp(`['"\`>][^'"\`<]*${w}`, 'i').test(page.replace(/import[^\n]*\n/g, '')), `"${w}" is written into the page`);
  for (const k of Object.keys(tables.en)) if (/macrophage|neutrophil|antibod|cytokine|B cell|T cell/i.test(tables.en[k])) assert.ok(k.startsWith('gd_'), `${k} uses a scientific name outside the field guide`);
  for (const l of ['en', 'tr']) for (const [k, v] of Object.entries(tables[l])) if (k.startsWith('st_')) assert.ok(v.length <= 80, `${l}.${k}: a story line of ${v.length} characters`);
});
line('words: no line of story or advice gives health advice (no "should", "doctor", "medicine", "wash your")', () => {
  for (const [k, v] of Object.entries(tables.en)) assert.ok(!/\b(should|doctor|medicine|treat|cure|wash your|see a)\b/i.test(v), `${k}: ${v}`);
});

// ---------------------------------------------------------------- 0.3.2: the step from place 1 to place 2
line('z1. a pool cannot be opened at a spot that is not a whole number: the order is refused and nothing is paid', () => {
  for (const n of [1.5, '2', NaN, null, 0.0001]) { const s = newRun(1, opts); s.prot = 30; let ok = null; assert.doesNotThrow(() => { ok = act(s, { t: 'open', n, kind: 'rush' }); }); assert.equal(ok, false, `spot ${n} was taken`); assert.equal(s.prot, 30); assert.ok(!s.pools.some(Boolean)); for (let i = 0; i < 40; i++) step(s); }
});
line('z2. nothing is fed while the first wave waits for the first pool: a minute of waiting earns no protein on any place', () => {
  for (const id of ORDER) {
    const s = newRun(1, opts, id), p0 = s.prot; for (let i = 0; i < 70 * TPS; i++) step(s);
    assert.ok(sim.waiting(s), `${id}: the wave did not wait`); assert.equal(s.drops.length, 0, `${id}: ${s.drops.length} protein lay on the ground`); assert.equal(s.prot, p0);
    act(s, { t: 'open', n: SITES[id].crossing[1], kind: 'rush' }); let fed = 0; for (let i = 0; i < 40 * TPS; i++) { step(s); fed += s.ev.filter(e => e.e === 'feed').length; s.ev.length = 0; }
    assert.ok(fed > 0, `${id}: no cell fed once the first pool stood`);
  }
});
line('z3. the first wave comes at least 12 s after the first pool, however late that pool is opened', () => {
  for (const id of ORDER) for (const wait of [2, 14, 30, 74]) {
    const s = newRun(1, opts, id); for (let i = 0; i < wait * TPS; i++) step(s);
    act(s, { t: 'open', n: SITES[id].crossing[1], kind: 'rush' }); const t0 = s.tick; while (s.wave < 1 && s.tick < t0 + 200 * TPS) step(s);
    assert.ok(s.wave === 1 && (s.tick - t0) / TPS >= 12, `${id}, pool at ${wait} s: the wave came ${((s.tick - t0) / TPS).toFixed(1)} s after it`);
  }
});
line('z4. a second chance never starts below 0 protein: not from a call piled on a wave whose bonus was spent at once, not from a checkpoint 0.3.1 stored', () => {
  const start = () => { const s = newRun(3, opts, 'airway'); s.prot = 40; act(s, { t: 'open', n: SITES.airway.crossing[1], kind: 'rush' }); while (s.wave < 2 && !done(s)) step(s); s.ev.length = 0; return s; };
  const s = start(); while (!sim.piling(s) && !done(s) && s.tick < 400 * TPS) step(s);
  assert.ok(sim.piling(s), 'no moment to pile a call'); s.prot = 0; assert.ok(act(s, { t: 'call' })); assert.equal(s.prot, sim.PILE);
  const free = s.pools.findIndex(p => !p); s.prot = COST.rush; assert.ok(act(s, { t: 'open', n: free, kind: 'rush' })); assert.equal(s.prot, 0); step(s);
  assert.ok(JSON.parse(s.cp).prot >= 0, `the checkpoint holds ${JSON.parse(s.cp).prot} protein`);
  const old = start(), snap = JSON.parse(old.cp); snap.prot = -4; old.cp = JSON.stringify(snap); old.vit = 0; old.phase = 'lost';
  const again = retry(old); assert.ok(again, 'a checkpoint an older build stored no longer loads'); assert.ok(again.prot >= 0, `the second chance starts with ${again.prot} protein`);
  for (let i = 0; i < 20 * TPS; i++) step(again);
});
line('z5. 0.3.3: first aid lives on the teaching place only: a dry stretch with an empty spot in wave 1 is made up on the gut, and never on the airway or the knee (0.3.2 gave it there, growths included)', () => {
  const dry = id => { const s = newRun(3, opts, id); s.prot = 9; act(s, { t: 'open', n: 0, kind: 'rush' }); s.wave = 1; s.prot = 0; s.next = 1e9; s.phase = 'calm'; s.queue = []; s.ev.length = 0; let aid = 0; for (let i = 0; i < 12 * TPS; i++) { s.drops.length = 0; s.col.carry = 0; s.next = 1e9; step(s); aid += s.ev.filter(e => e.e === 'aid').reduce((n, e) => n + e.n, 0); s.ev.length = 0; } return aid; };
  assert.equal(dry('gut'), COST.rush); assert.equal(dry('airway'), 0); assert.equal(dry('skin'), 0); assert.ok(!SITES.airway.aid && !SITES.skin.aid);
});
line('z6. a taken cell says when it scars: the count the page shows is the tick the sim scars it', () => {
  for (const id of ORDER) {
    const s = going(id, 2); s.next = 1e9; const h = s.hosts[0]; h.inf = 1; h.shed = 7 * TPS; const t0 = s.tick, said = sim.scarIn(s, h);
    assert.ok(said > 0); while (h.inf !== 3 && s.tick < t0 + 200 * TPS) { step(s); if (h.inf === 1 || h.inf === 2) assert.ok(Math.abs(sim.scarIn(s, h) - (said - (s.tick - t0) / TPS)) <= 0.11, `${id}: the count jumped`); }
    assert.ok(Math.abs((s.tick - t0) / TPS - said) <= 0.11, `${id}: said ${said} s, scarred after ${(s.tick - t0) / TPS} s`); assert.equal(sim.scarIn(s, h), null);
  }
});
line('r6beaters. a taken cell distinguishes resting, awake and assigned Eaters and estimates arrival', () => {
  const { act, eaterForHost, newRun, step } = testedSim;
  const s = newRun(3, {}, 'airway');
  Object.assign(s, { wave: 2, phase: 'calm', next: 1e9, prot: 50 });
  const h = s.hosts[0], n = explain.hostReach(s, 0).spot;
  assert.ok(act(s, { t: 'open', n, kind: 'eat' }));
  Object.assign(h, { inf: 1, shed: 7 * TPS });
  const c = s.cells[0];
  Object.assign(c, { x: h.x + 48, y: h.y, rest: s.tick + TPS });
  assert.equal(eaterForHost?.(s, 0), null, 'a resting Eater has no arrival forecast');
  c.rest = s.tick;
  const p = page(s); p.fire('play:click');
  assert.match(p.run('cellCard(0).more'), /i_host_awake/);
  const now = eaterForHost(s, 0);
  assert.equal(now.state, 'awake');
  assert.equal(now.secs, 1);
  step(s);
  assert.equal(eaterForHost(s, 0).state, 'assigned');
  let limit = TPS;
  while (!h.cleanse && limit-- > 0) step(s);
  assert.ok(Math.abs(s.tick - now.secs * TPS) <= 1, 'arrival estimate disagrees with the sim');
  assert.ok(h.cleanse > 0);
  assert.match(p.run(`s.cells[0].rest = s.tick + TPS; cellCard(0).more`), /i_host_busy/);
});
line('z6. a cell and the eaters: which eater pools reach it is what the sim uses, and with none the card names the nearest spot', () => {
  const s = going('airway', 2), i = 0, h = s.hosts[i];
  assert.equal(explain.hostReach(s, i).state, 'spot'); const n = explain.hostReach(s, i).spot; assert.ok(Number.isInteger(n) && !s.pools[n]);
  s.prot = 30; act(s, { t: 'open', n, kind: 'eat' }); s.next = 1e9; const r = explain.hostReach(s, i); assert.deepEqual([r.state, r.pools], ['eater', [n]]);
  h.inf = 1; h.shed = 7 * TPS; for (let k = 0; k < 30 * TPS && h.inf; k++) step(s); assert.equal(h.inf, 0, 'the eater the card named did not clean the cell');
  const p = page(going('airway', 2)); p.fire('play:click'); p.run('s.hosts[0].inf = 1; s.hosts[0].shed = 140;');
  const v = p.state().view; p.fire('c:pointerdown', { clientX: v.ox + SITES.airway.hosts[0][0] * v.s, clientY: v.oy + SITES.airway.hosts[0][1] * v.s, pointerId: 1, preventDefault: noop });
  assert.match(p.state().card.more, /i_host_in/); assert.match(p.state().card.more, /i_host_noreach/);
});
line('z7. the campaign of two tabs is joined, never written over: marks, plays and the guide only add; this page keeps its own traits', () => {
  const a = camp.fresh(), b = camp.fresh();
  camp.record(a, { site: 'gut', won: true, kept: 0.5, marks: { held: true, whole: false, third: false } }); camp.toggleTrait(a, 'quick'); camp.see(a, ['eat']);
  camp.record(b, { site: 'gut', won: true, kept: 0.9, marks: { held: true, whole: true, third: false } }); camp.record(b, { site: 'airway', won: true, kept: 0.7, marks: { held: true, whole: true, third: true } }); camp.toggleTrait(b, 'keen'); camp.see(b, ['bac']);
  const m = camp.merge(a, b);
  assert.deepEqual([camp.marksTotal(m), m.sites.gut.best, m.sites.gut.plays, m.runs, camp.chosen(m), Object.keys(m.seen).sort()], [5, 0.9, 1, 2, ['quick'], ['bac', 'eat']]);
  assert.deepEqual(camp.load(JSON.parse(JSON.stringify(m))), m); assert.deepEqual(camp.merge(m, camp.fresh()), m);
});
line('z7. the page: a campaign another tab stored after this page loaded is still there after this page saves (no storage event needed)', () => {
  const p = page(null); p.fire('play:click');
  const other = camp.fresh(); camp.record(other, { site: 'gut', won: true, kept: 0.9, marks: { held: true, whole: true, third: true } }); p.data.set(camp.CAMPAIGN_KEY, JSON.stringify(other));
  p.run('meet(["rush"], true); storeCamp();'); lose(p); p.later();
  const stored = camp.load(JSON.parse(p.data.get(camp.CAMPAIGN_KEY))); assert.equal(camp.marksTotal(stored), 3, 'the other tab\'s marks were written over'); assert.equal(p.state().marks, 3);
  // and one this page cannot read, stored after load, is refused from then on: never written over
  const q = page(null); q.fire('play:click'); const newer = '{"v":99,"sites":{}}'; q.data.set(camp.CAMPAIGN_KEY, newer); lose(q); q.later(); q.fire('endAgain:click');
  assert.equal(q.data.get(camp.CAMPAIGN_KEY), newer);
});
line('z8. mixed builds: while a lost campaign run waits for its second chance, an old tab\'s round 2 run is never set to null by Again; it loads once the campaign run is gone', () => {
  const sv = LOCK.saves[0], raw = JSON.stringify(sv.save), later2 = JSON.stringify({ ...sv.save, tick: sv.save.tick + 99 });
  const lost = page(going('gut', 2)); lost.fire('play:click'); lose(lost); lost.later(); const waitingRun = lost.data.get(RUN_KEY);
  assert.ok(waitingRun && waitingRun !== 'null', 'no lost run was kept for its second chance');
  for (const [name, change] of [['there at load', false], ['stored after load', true]]) {
    const p = page(null, { store: { [RUN_KEY]: waitingRun }, old: raw });
    assert.equal(p.state().screen, 'end'); if (change) p.data.set(SAVE_KEY, later2);
    p.fire('endAgain:click'); assert.equal(p.state().screen, 'play');
    assert.equal(p.data.get(SAVE_KEY), change ? later2 : raw, `${name}: Again set the old tab's run to null`);
    const next = page(null, { store: { [SAVE_KEY]: p.data.get(SAVE_KEY), [RUN_KEY]: 'null' } }); next.fire('play:click');
    assert.deepEqual([next.state().screen, next.state().classic], ['play', true], `${name}: the old run no longer loads`);
  }
  // a round 2 run this page did continue is still let go when the player starts new
  const own = page(null, { old: raw }); own.fire('play:click'); assert.equal(own.state().classic, true); own.fire('toMenu:click'); own.later(); own.fire('again2:click'); own.fire('again2:click');
  assert.equal(own.state().classic, false); assert.equal(own.data.get(SAVE_KEY), 'null');
});
line('z9. the signal button says Signal with "hold" and its price in tissue beneath (0.3.3); a short tap says to hold and signals nothing; a held finger signals when the ring fills, without letting go', () => {
  const s = newRun(1); s.wave = 3; act(s, { t: 'open', n: 0, kind: 'eat' });
  const p = page(s); p.fire('play:click'); p.fire('keydown', { key: '1' }); p.run('lastHud = ""; hud();');
  assert.equal(p.text('signalWord'), 'g_signal'); assert.equal(p.text('signalHold'), 'signalCostWord', 'the button does not carry the price of a signal');
  p.fire('p_signal:pointerdown', { pointerId: 1, preventDefault: noop }); p.time(300); p.fire('p_signal:pointerup', { pointerId: 1 });
  assert.equal(p.state().zones, 0); assert.equal(p.text('toast'), 'signal'); assert.ok(p.shown('toast')); assert.ok(p.recs.some(r => r[1] === 'signal_short'));
  p.fire('p_signal:pointerdown', { pointerId: 2, preventDefault: noop }); p.time(300 + 790); p.run('last = now(); frame();'); assert.equal(p.state().zones, 0);
  p.time(300 + 810); p.run('last = now(); frame();'); assert.equal(p.state().zones, 1, 'the full ring did not signal');
  const f = page(null); f.fire('play:click'); f.run('s.wave = 3; act(s, { t: "open", n: 0, kind: "eat" }); s.ev.length = 0;'); f.fire('keydown', { key: '1' }); f.run('lastHud = ""; hud();');
  assert.equal(f.text('signalHold'), 'signalFree', 'the first, free signal is not named beneath the word');
});
line('z9. a saved Gut run from before 0.6 retains its Signal lesson and 20 s hold', () => {
  const crowd = (wave, n, o = '') => { const p = page(newRun(1, { teach: true }), { conf: { training: 'auto' } }); p.fire('play:click'); p.run(`${o} s.prot = 40; act(s, { t: "open", n: ${SITES.gut.crossing[1]}, kind: "rush" }); s.ev.length = 0; s.wave = ${wave}; s.phase = "wave"; s.next = 1e9; const q = s.pools[${SITES.gut.crossing[1]}]; for (let i = 0; i < ${n}; i++) s.foes.push({ id: 9e5 + i, k: "bac", lane: 0, d: 10, x: q.x + i, y: q.y, hp: 9, max: 9, speed: 0, tag: 0, held: 0 });`); return p; };
  const n = SITES.gut.crossing[1], two = crowd(SITES.gut.signalFrom, 2);
  assert.equal(two.run('teachPool()'), mutate === 'noguide' ? null : n); assert.match(two.state().card.text, /teachCard/); assert.match(two.state().card.more, /teachWait/); assert.equal(two.state().guided, true);
  assert.equal(crowd(SITES.gut.signalFrom, 1).run('teachPool()'), null, 'one pathogen is no lesson'); assert.equal(crowd(SITES.gut.signalFrom - 1, 4).run('teachPool()'), null, 'taught before the signal opens');
  // known bad (the 0.3.2 rule): four in a ring, three from wave 4
  assert.equal(crowd(3, 3, 's.opts.noGuide = true;').run('teachPool()'), null); assert.equal(crowd(4, 3, 's.opts.noGuide = true;').run('teachPool()'), n); assert.equal(crowd(4, 3, 's.opts.noGuide = true;').state().guided, false);
  // the game stands still while the card is up, moves again once the signal is given, and after 20 s in any case
  const tick = p => p.state().tick, frames = (p, ms) => { for (let i = 0; i < ms / 50; i++) { p.time((p.clockNow = (p.clockNow ?? 0) + 50)); p.run('frame();'); } };
  two.run('last = now();'); const t0 = tick(two); frames(two, 2000); assert.equal(tick(two), t0, 'the game went on under the lesson');
  two.fire('keydown', { key: String(n + 1) }); two.fire('p_signal:click', { detail: 0 }); assert.equal(two.state().zones, 1); frames(two, 1000); assert.ok(tick(two) > t0, 'the game did not go on after the signal');
  const slow = crowd(SITES.gut.signalFrom, 2); slow.run('last = now();'); const t1 = tick(slow); frames(slow, 19000); assert.equal(tick(slow), t1); frames(slow, 3000); assert.ok(tick(slow) > t1, 'the lesson held the game for more than 20 s');
});
line('z10. the win card offers the marrow when a trait is new or a slot stands empty, and the button opens the marrow', () => {
  const win = p => { p.run('s.wave = waveCount(s); s.phase = "wave"; s.queue = []; s.foes = []; while (!done(s)) step(s); for (const e of s.ev) handle(e); s.ev.length = 0;'); p.later(); };
  const p = page(going()); p.fire('play:click'); win(p);
  assert.equal(p.state().screen, 'end'); assert.ok(p.state().held.includes('gut')); assert.ok(p.shown('endMarrow'), 'the first win opened traits and the card did not say so');
  p.fire('endMarrow:click'); assert.equal(p.state().screen, 'map'); assert.equal(p.run('mapTab'), 'marrow'); assert.ok(p.recs.some(r => r[1] === 'marrow_from_win'));
  // a loss never offers it; a win with the one slot filled and nothing new does not either
  const l = page(going()); l.fire('play:click'); lose(l); l.later(); assert.ok(!l.shown('endMarrow'));
  const c = camp.fresh(); camp.record(c, { site: 'gut', won: true, kept: 0.7, marks: { held: true, whole: true, third: false } }); camp.toggleTrait(c, 'quick');
  const f = page(null, { store: { [camp.CAMPAIGN_KEY]: JSON.stringify(c) } }); f.run('beginRun("gut")'); win(f); assert.equal(f.state().screen, 'end'); assert.ok(!f.shown('endMarrow'));
});
line('z11. each place says its own tissue at its start, and where the collector rests until the place has been played once', () => {
  const p = page(null); p.run('beginRun("gut")'); assert.equal(p.text('toast'), 'ownTissue'); assert.equal(p.run('restGhost()'), true);
  p.run('lastHud = ""; hud();'); assert.equal(p.text('capTissue'), 'cap_tissue_of');
  lose(p); p.later(); p.fire('endAgain:click'); assert.equal(p.run('restGhost()'), false, 'the resting spot was named a second time');
  for (const id of ['airway', 'skin']) { const [x, y] = SITES[id].rest ?? [180, 300], ring = SITES[id].ring; assert.equal(ring, 250); /* 0.3.3: 250, the whole path; 0.3.2: 170 */ if (id === 'airway') for (const [hx, hy] of SITES[id].hosts) assert.ok(Math.hypot(hx - x, hy - y) <= ring, `${id}: a tissue cell lies outside the ring at the spot the board names`); }
});
line('z12. the cold-learner holds the airway on its first try on 40 to 95% of a few seeds, a second try is not worse, and that is at least 30 points above the 0.3.1 economy (oldland)', () => {
  const tw = twice(few, opts, 'airway');
  assert.ok(tw.first >= 0.4 && tw.first <= 0.95, `first try ${pc(tw.first)}`); assert.ok(tw.second >= tw.first);
  const old = twice(few, { ...opts, oldLand: true }, 'airway'); assert.ok(tw.first >= old.first + 0.3, `${pc(tw.first)} now, ${pc(old.first)} with the 0.3.1 economy`);
});

// ---------------------------------------------------------------- 0.3.2 closure review
line('y1. a round 2 run continued here, reloaded mid-run and then finished does not come back: its old key is let go', () => {
  const raw = JSON.stringify(LOCK.saves[0].save);
  const a = page(null, { old: raw }); a.fire('play:click'); assert.equal(a.state().classic, true);
  a.run('for (let i = 0; i < 60; i++) { step(s); for (const e of s.ev) handle(e); s.ev.length = 0; }'); a.fire('pagehide');
  const kept = Object.fromEntries(a.data);
  assert.ok(fromSave(JSON.parse(kept[RUN_KEY]))?.opts.classic, 'the continued run was not saved under the new key');
  const b = page(null, { store: kept }); b.fire('play:click'); assert.deepEqual([b.state().screen, b.state().classic], ['play', true]);
  lose(b); b.later(); assert.equal(b.state().screen, 'end');
  const c = page(null, { store: Object.fromEntries(b.data) }); c.fire('play:click');
  assert.deepEqual([c.state().classic, c.state().wave, c.state().tick], [false, 0, 0], 'the finished round 2 run was offered again');
  assert.equal(b.data.get(SAVE_KEY), 'null');
});
line('y2. an unreadable campaign with a run waiting: tapping Play again until the run warning shows, then Play, continues the run and leaves the campaign as it was', () => {
  const newer = '{"v":99,"sites":{}}';
  const w = page(going('gut', 2)); w.fire('play:click'); w.fire('pagehide'); const run = w.data.get(RUN_KEY);
  const p = page(null, { store: { [RUN_KEY]: run, [camp.CAMPAIGN_KEY]: newer } });
  p.fire('again2:click'); assert.match(p.text('menuWarn'), /campOver/); p.fire('again2:click'); assert.match(p.text('menuWarn'), /endRun/);
  assert.equal(p.state().screen, 'menu'); p.fire('play:click'); assert.deepEqual([p.state().screen, p.state().wave], ['play', 2]);
  p.run('for (let i = 0; i < 40; i++) { step(s); for (const e of s.ev) handle(e); s.ev.length = 0; } storeCamp();'); p.fire('pagehide');
  assert.equal(p.data.get(camp.CAMPAIGN_KEY), newer, 'the campaign this page could not read was written over without a new run');
  // three taps on the same button do start the new run, and only then is it written
  const q = page(null, { store: { [RUN_KEY]: run, [camp.CAMPAIGN_KEY]: newer } });
  q.fire('again2:click'); q.fire('again2:click'); assert.equal(q.data.get(camp.CAMPAIGN_KEY), newer); q.fire('again2:click');
  assert.deepEqual([q.state().screen, q.state().wave], ['play', 0]); assert.notEqual(q.data.get(camp.CAMPAIGN_KEY), newer);
});
line('y3. a held signal belongs to the pool it began on: choosing another spot or closing the panel ends the hold, and nothing is signalled', () => {
  for (const how of ['other', 'close']) {
    const s = newRun(1); s.wave = 3; s.prot = 40; act(s, { t: 'open', n: 0, kind: 'eat' }); act(s, { t: 'open', n: 1, kind: 'eat' });
    const p = page(s); p.fire('play:click'); p.fire('keydown', { key: '1' }); p.run('lastHud = ""; hud();'); assert.equal(p.state().sel, 0);
    p.fire('p_signal:pointerdown', { pointerId: 2, preventDefault: noop }); p.time(300);
    const v = p.state().view, [x, y] = how === 'other' ? SITES.gut.niches[1] : [180, 470];
    p.fire('c:pointerdown', { clientX: v.ox + x * v.s, clientY: v.oy + y * v.s, pointerId: 5, preventDefault: noop }); p.fire('c:pointerup', { pointerId: 5 });
    assert.equal(p.state().sel, how === 'other' ? 1 : null); assert.equal(p.run('hold'), null, `${how}: the hold went on`);
    p.time(1200); p.run('last = now(); frame();'); p.fire('p_signal:pointerup', { pointerId: 2 }); assert.equal(p.state().zones, 0, `${how}: a signal fired`);
  }
});
line('y4. the second try follows the loss card it was given: "signals burned" makes it signal only for a big crowd, "grow your rushers" grows rushers first, and neither grows everything', () => {
  const none = { swap: [], signal: false, fungus: false }; // 0.3.3: a card can also say to change a pool, to signal, and name the fungus
  assert.deepEqual(lessonPlan([{ key: 'burn' }]), { crowd: 8, grow: [], all: false, open: [], ...none });
  assert.deepEqual(lessonPlan([{ key: 'bac_grow' }, { key: 'burn' }]), { crowd: 8, grow: ['rush'], all: false, open: [], ...none, signal: true });
  assert.deepEqual(lessonPlan([{ key: 'cap_nomark' }, { key: 'scar_reach' }]), { crowd: 5, grow: ['eat'], all: false, open: ['mark'], ...none });
  assert.deepEqual(lessonPlan([{ key: 'bac_spread' }]), { crowd: 5, grow: [], all: true, open: [], ...none });
  assert.deepEqual(lessonPlan(null), { crowd: 5, grow: [], all: false, open: [], ...none });
  assert.deepEqual(lessonPlan([{ key: 'swap_none', foe: 'fun', kind: 'eat' }, { key: 'fun_hot' }]), { crowd: 5, grow: [], all: false, open: [], swap: ['eat'], signal: true, fungus: true });
  // and what twice() hands the second try is what the page's card shows after a first loss: advise with nothing told
  for (let seed = 1; seed <= 6; seed++) { const r = result(play('cold-learner', seed, { ...opts, oldLand: true }, { site: 'airway' })); if (!r.lost) continue; for (const a of explain.advise(r)) assert.ok(!a.key.startsWith('where_'), 'a first loss card named a path'); }
});

// ---------------------------------------------------------------- round 4 (0.3.3): sell and change, threats named ahead, advice that can be acted on
const fresh = (id = 'gut', wave = 2, o = opts) => { const s = newRun(3, o, id); s.prot = 60; act(s, { t: 'open', n: SITES[id].crossing[1], kind: 'eat' }); while ((s.wave < wave || s.phase !== 'wave') && !done(s)) step(s); s.ev.length = 0; return s; };
const wealth = s => s.prot + s.pools.filter(Boolean).reduce((a, p) => a + sim.worth(p), 0);
line('f1. a pool can be sold at any time for half of what it cost (opening and growths), rounded down: the spot is free, its cells and puffs are gone and what they held walks on; a run begun under round 2 cannot sell', () => {
  let heldSeen = 0;
  for (const id of ORDER) {
    const s = fresh(id), n = SITES[id].crossing[1]; act(s, { t: 'grow', n });
    const mine = () => new Set(s.cells.filter(c => c.n === n).map(c => c.id));
    for (let i = 0; i < 90 * TPS && !s.foes.some(f => f.held && mine().has(f.held)); i++) step(s);
    const held = s.foes.filter(f => f.held && mine().has(f.held)).map(f => f.id); heldSeen += held.length;
    const p = s.pools[n], before = s.prot, w = sim.worth(p);
    assert.equal(w, COST.eat + GROW[0]); assert.equal(sim.sellFor(p), Math.floor(w / 2)); assert.equal(sim.SELL, 0.5);
    s.ev.length = 0; assert.ok(act(s, { t: 'sell', n }), `${id}: the sale was refused`);
    assert.equal(s.prot, before + Math.floor(w / 2), `${id}: the refund`); assert.equal(s.pools[n], null);
    assert.equal(s.cells.filter(c => c.n === n).length, 0); assert.equal(s.puffs.filter(q => q.n === n).length, 0);
    for (const f of s.foes) if (held.includes(f.id)) assert.equal(f.held, 0, `${id}: a pathogen is held by a cell that is gone`);
    assert.deepEqual(s.ev.filter(e => e.e === 'sell'), [{ e: 'sell', n, kind: 'eat', back: Math.floor(w / 2) }]);
    assert.ok(act(s, { t: 'open', n, kind: 'rush' }), `${id}: the freed spot cannot be used`);
    for (let i = 0; i < 20 * TPS && !done(s); i++) step(s); // and the run goes on
  }
  assert.ok(heldSeen > 0, 'no pathogen was ever held when the pool was sold: the release is not checked');
  const old = newRun(3, { classic: true }); old.prot = 20; act(old, { t: 'open', n: 4, kind: 'rush' }); old.ev.length = 0;
  assert.equal(act(old, { t: 'sell', n: 4 }), false); assert.equal(act(old, { t: 'swap', n: 4, kind: 'eat' }), false); assert.ok(old.pools[4]); assert.equal(result(old).sells, false);
  assert.equal(act(fresh(), { t: 'sell', n: 0 }), false, 'an empty spot was sold'); assert.equal(act(fresh(), { t: 'sell', n: 4.5 }), false);
});
line('f2. a pool can be changed to another kind at any time: it costs what the same pool of the new kind would, less the refund; size and branch stay, the new cells stand at once, the old ones are gone; short of protein it is refused with the price', () => {
  for (const id of ORDER) {
    const s = fresh(id), n = SITES[id].crossing[1]; act(s, { t: 'grow', n }); act(s, { t: 'grow', n, br: 'b' });
    const p = s.pools[n], opened = s.stats.opened, cost = sim.swapCost(p, 'rush'), before = s.prot;
    assert.equal(cost, COST.rush + GROW[0] + GROW[1] - Math.floor((COST.eat + GROW[0] + GROW[1]) / 2));
    s.prot = cost - 1; s.ev.length = 0; assert.equal(act(s, { t: 'swap', n, kind: 'rush' }), false); assert.deepEqual(s.ev.at(-1), { e: 'refuse', n, why: 'protein', need: cost }); assert.equal(s.pools[n].kind, 'eat');
    s.prot = before; assert.ok(act(s, { t: 'swap', n, kind: 'rush' }));
    assert.equal(s.prot, before - cost); assert.deepEqual([s.pools[n].kind, s.pools[n].lv, s.pools[n].br], ['rush', 2, SITES[id].branches ? 'b' : 'a']);
    assert.ok(s.cells.filter(c => c.n === n).every(c => c.kind === 'rush') && s.cells.filter(c => c.n === n).length >= 2);
    assert.equal(s.stats.opened, opened, 'a change counted as a pool opened'); assert.equal(s.stats.swapped, 1);
    assert.equal(act(s, { t: 'swap', n, kind: 'rush' }), false, 'changed to the kind it already is'); assert.equal(act(s, { t: 'swap', n, kind: 'nope' }), false);
    if (!SITES[id].kinds.includes('help')) assert.equal(act(s, { t: 'swap', n, kind: 'help' }), false, 'a kind this place does not offer');
    for (let i = 0; i < 20 * TPS && !done(s); i++) step(s);
  }
});
line('f3. a spot\'s signal wait outlives a sale: selling a pool that has just signalled and opening another there does not give a second signal early (a change keeps it too)', () => {
  const s = fresh('airway'), n = SITES.airway.crossing[1];
  assert.ok(act(s, { t: 'signal', n })); const cd = s.pools[n].cd; assert.ok(cd > s.tick);
  act(s, { t: 'swap', n, kind: 'rush' }); assert.equal(s.pools[n].cd, cd);
  act(s, { t: 'sell', n }); act(s, { t: 'open', n, kind: 'mark' });
  assert.equal(s.pools[n].cd, cd, 'the new pool can signal at once'); assert.equal(sim.canSignal(s, n), false);
  const back = fromSave(toSave(s)); assert.equal(back.pools[n].cd, cd);
});
let f4n = 0;
line('f4. selling and changing never pay: each sale or change lowers protein plus the worth of the board by exactly the half that is not refunded; first aid cannot be farmed by selling', () => {
  for (const id of ORDER) for (let seed = 1; seed <= 4; seed++) {
    const s = newRun(seed, opts, id); let r = seed * 7919; const rnd = k => { r = (r * 1664525 + 1013904223) >>> 0; return r % k; };
    for (let i = 0; i < 400 * TPS && !done(s); i++) {
      if (i % 40 === 0) {
        const spot = rnd(s.pools.length), kind = SITES[id].kinds[rnd(SITES[id].kinds.length)], p = s.pools[spot], w0 = wealth(s), what = rnd(4);
        if (!p) act(s, { t: 'open', n: spot, kind });
        else if (what === 0) { const lose = sim.worth(p) - sim.sellFor(p); if (act(s, { t: 'sell', n: spot })) { f4n++; assert.equal(wealth(s), w0 - lose, `${id}: a sale`); assert.ok(lose > 0); } }
        else if (what === 1) { const lose = sim.worth(p) - sim.sellFor(p); if (act(s, { t: 'swap', n: spot, kind })) { f4n++; assert.equal(wealth(s), w0 - lose, `${id}: a change`); } }
        else act(s, { t: 'grow', n: spot, br: rnd(2) ? 'a' : 'b' });
      }
      step(s); s.ev.length = 0;
    }
  }
  assert.ok(f4n >= 40, `only ${f4n} sales and changes were tried`);
  // the gut's first aid (waves 1 to 3, an empty spot, nothing affordable): a player who sells and reopens the same pool over and over ends no richer
  const farm = sells => { let aid = 0; const s = newRun(5, opts, 'gut'); act(s, { t: 'open', n: 4, kind: 'rush' }); for (let i = 0; s.wave < 4 && !done(s) && i < 300 * TPS; i++) { if (sells && i % (4 * TPS) === 0) { if (s.pools[4]) act(s, { t: 'sell', n: 4 }); act(s, { t: 'open', n: 4, kind: 'rush' }); } step(s); aid += s.ev.filter(e => e.e === 'aid').reduce((a, e) => a + e.n, 0); s.ev.length = 0; } return { w: wealth(s), aid, sold: s.stats.sold ?? 0 }; };
  const keep = farm(false), churn = farm(true);
  assert.ok(churn.sold >= 5, `the churner sold ${churn.sold} times`); assert.ok(churn.w <= keep.w, `selling and reopening ended richer (${churn.w} against ${keep.w}; first aid ${churn.aid} against ${keep.aid})`);
});
line('f5. Lean is honest: a pool sold and opened again counts as two pools opened; a change counts as none', () => {
  const s = fresh('gut'), n = SITES.gut.crossing[1]; s.prot = 200;
  for (let i = 0; i < LEAN - 1; i++) act(s, { t: 'open', n: i, kind: 'rush' });
  assert.equal(s.stats.opened, LEAN); for (let i = 0; i < 4; i++) act(s, { t: 'swap', n, kind: i % 2 ? 'eat' : 'mark' }); assert.equal(s.stats.opened, LEAN);
  act(s, { t: 'sell', n }); act(s, { t: 'open', n, kind: 'eat' }); assert.equal(s.stats.opened, LEAN + 1);
});
line('f6. restore fuzz with selling, changing and (0.4.0) mending: a run saved and loaded at a random moment, then given the same orders (open, grow, signal, sell, change, call, mend), ends tick for tick like the unbroken one; a second chance after it too', () => {
  let sales = 0, swaps = 0, cools = 0, retried = 0, saved = 0, mends = 0, mendsAfter = 0;
  for (const id of ORDER) for (let seed = 1; seed <= 5; seed++) {
    let a = newRun(seed, { ...opts, sent: seed % 3 * 3, supply: seed % 4 }, id), b = null, r = seed * 104729 + id.length; assert.equal(a.prot, SITES[id].prot + Math.min(3, seed % 4) + seed % 3 * 3); /* 0.4.0: runs begun with protein sent ahead */ const rnd = k => { r = (r * 1664525 + 1013904223) >>> 0; return r % k; };
    const cut = (15 + rnd(90)) * TPS + rnd(TPS), kinds = SITES[id].kinds;
    const order = () => { const spot = rnd(a.pools.length), what = rnd(10), kind = kinds[rnd(kinds.length)]; return !a.pools[spot] ? { t: 'open', n: spot, kind } : what < 2 ? { t: 'sell', n: spot } : what < 4 ? { t: 'swap', n: spot, kind } : what < 6 ? { t: 'signal', n: spot } : what === 6 ? { t: 'call' } : what === 7 ? { t: 'mend', h: rnd(a.hosts.length) } : { t: 'grow', n: spot, br: rnd(2) ? 'a' : 'b' }; };
    for (let i = 0; i < 700 * TPS; i++) {
      if (i === cut) { b = load(JSON.parse(JSON.stringify(toSave(a)))); assert.ok(b, `${id} seed ${seed}: the save did not load`); if (a.cool && Object.keys(a.cool).length) cools++; }
      if (done(a)) { if (b) assert.equal(done(b), true); if (!canRetry(a) || retried > 40 || (a.stats.retries ?? 0) >= 1) break; a = retry(a); if (b) { b = retry(b); assert.ok(b); } retried++; }
      if (i % 30 === 0) { const o = order(), ok = act(a, o); if (ok && o.t === 'sell') sales++; if (ok && o.t === 'swap') swaps++; if (ok && o.t === 'mend') { mends++; if (b) mendsAfter++; } if (b) assert.equal(act(b, o), ok, `${id} seed ${seed}: an order was taken by one copy only`); }
      if (i % 450 === 449) { a.prot += 12; if (b) b.prot += 12; } // a gift to both copies, so that mends (12 and up) happen among the other orders
      if (i % 10 === 3) { const aim = { t: 'aim', x: 40 + rnd(280), y: 60 + rnd(500) }; act(a, aim); if (b) act(b, aim); }
      step(a); a.ev.length = 0; if (b) { step(b); b.ev.length = 0; }
    }
    if (!b) continue; saved++;
    assert.deepEqual(toSave(b), toSave(a), `${id} seed ${seed}`);
  }
  assert.ok(saved >= 12 && sales >= 20 && swaps >= 20 && retried >= 3 && (mutate === 'nomend' || (mends >= 12 && mendsAfter >= 6)), `too little happened: ${saved} of 15 runs saved, ${sales} sales, ${swaps} changes, ${retried} second chances, ${mends} mends (${mendsAfter} after the save)`);
  // a sale in the middle of that pool's signal, saved before the spot is used again; and the known bad: a save that forgets the spot's wait
  const two = strip => { const a = fresh('skin'), n = SITES.skin.crossing[1]; act(a, { t: 'signal', n }); for (let i = 0; i < 2 * TPS; i++) step(a); act(a, { t: 'sell', n }); const sv = JSON.parse(JSON.stringify(toSave(a))); if (strip) delete sv.cool; const b = load(sv); for (const x of [a, b]) { act(x, { t: 'open', n, kind: 'mark' }); for (let i = 0; i < 3 * TPS; i++) step(x); act(x, { t: 'signal', n }); for (let i = 0; i < 30 * TPS; i++) step(x); x.ev.length = 0; } return [toSave(a), toSave(b)]; };
  assert.deepEqual(...two(false)); assert.notDeepEqual(...two(true), 'known bad passed: the wait of a sold pool\'s spot is not in the save');
});
const ENDS = (() => { let all = null; return () => all ??= ORDER.flatMap(id => ['cold', 'filler', 'random', 'spread', 'cold-learner', 'idle', 'no-eat', 'swap-mark-rush', 'only-mark'].filter(b => botFor(b, id)).flatMap(b => Array.from({ length: Math.min(SEEDS, 8) }, (_, i) => result(play(b, i + 1, opts, { site: id }))))); })();
line('f7. the end card\'s breakdown adds up: over every bot and place the parts sum to the tissue that was lost as the card shows it (tissue − parts + mended = tissue kept), whole numbers, none of them zero (0.3.2 summed 24 against 22; 0.4.0 read 24 − 20 + 2 = 7)', () => {
  let over = 0, off = 0;
  for (const r of ENDS()) {
    const parts = explain.losses(r), total = parts.reduce((a, b) => a + b.n, 0);
    // fix round: the sum a player can do on the card holds: tissue − parts + mended = tissue kept as shown (0.4.0 read 24 − 20 + 2 = 7)
    assert.equal(total, Math.round(r.tissue - explain.keptOf(r).a + r.mended), `${r.site}: the parts sum to ${total}; the card shows ${explain.keptOf(r).a} kept of ${r.tissue}, ${r.mended} mended back`); assert.ok(parts.every(o => Number.isInteger(o.n) && o.n > 0));
    if (Number.isInteger(r.mended)) { assert.equal(r.tissue - total + r.mended, explain.keptOf(r).a); if (r.tissue - explain.losses(r, true).reduce((a, b) => a + b.n, 0) + r.mended !== explain.keptOf(r).a) off++; }
    if (explain.losses({ ...r, raw: true }).reduce((a, b) => a + b.n, 0) > Math.round(r.tissue - r.left + r.mended)) over++;
  }
  assert.ok(over > 0, 'known bad passed: the 0.3.2 sum never overshoots on these runs');
  assert.ok(off > 0, 'known bad passed: the 0.4.0 sum is never off by one on these runs');
});
line('f8. every line of advice can be done on the board the run ended on, on the first card and on the second; a fungus that came through with no Eater standing is named first', () => {
  let bad = 0, fungus = 0, lines = 0, late = 0;
  // with the runs of the person the round is about (the filler with the screen's names off, a full board and no Eater), as they ended and with a fungus let through
  const blind = Array.from({ length: 6 }, (_, i) => result(play('filler', i + 1, { ...opts, noNames: true }, { site: 'airway' }))).flatMap(r => r.left > 3 ? [r, { ...r, leakBy: { ...r.leakBy, fun: 3 }, left: r.left - 3, kept: (r.left - 3) / r.tissue }] : [r]);
  for (const r of [...ENDS(), ...blind]) {
    if (!r.lost && r.kept >= WHOLE) continue;
    const first = explain.advise(r), second = explain.advise(r, first.map(a => a.key));
    for (const a of [...first, ...second]) { lines++; assert.ok(explain.doable(a, r), `${r.site}: "${a.key}" cannot be done (pools ${r.pools.map(p => p ? p.kind[0] + p.lv : '-').join('')})`); }
    if (explain.advise({ ...r, raw: true }).some(a => !explain.doable(a, r))) bad++;
    if ((r.leakBy.fun ?? 0) > 0 && !r.pools.some(p => p?.kind === 'eat')) { fungus++; const top = first.find(a => a.key !== 'bac_spread'); assert.ok(top && (top.key === 'fun_noeat' || (top.key === 'swap_none' && top.foe === 'fun')), `${r.site}: the fungus came through and the card leads with "${top?.key}"`); const old = explain.advise({ ...r, raw: true })[0]; if (old.key !== 'fun_noeat') late++; }
  }
  assert.ok(lines > 60, `only ${lines} lines were checked`); assert.ok(bad > 0, 'known bad passed: the 0.3.2 advice is always doable on these runs'); assert.ok(fungus > 0, 'no run let a fungus through without an Eater: the rule is not checked'); assert.ok(late > 0, 'known bad passed: the 0.3.2 card also leads with the fungus');
});
line('f9. the names on the screen pay: the filler (which builds only what the screen names) holds the airway at least 15 points more often than with the names off, and with the names off no pool is asked to change', () => {
  const on = sum('filler', opts, few, 'airway'), off = sum('filler', { ...opts, noNames: true }, few, 'airway');
  assert.ok(on.wins >= off.wins + 0.15, `with names ${pc(on.wins)}, without ${pc(off.wins)}`);
  const s = newRun(3, opts, 'airway'); s.prot = 200; for (let i = 0; i < s.pools.length; i++) act(s, { t: 'open', n: i, kind: 'rush' }); s.wave = 5; s.phase = 'calm';
  const c = explain.change(s); assert.ok(c && c.swap && s.pools[c.n] && c.cost === sim.swapCost(s.pools[c.n], c.kind) && VERSUS[c.kind][c.why] === 2, 'a board of rushers on the airway is not asked to change');
  assert.equal(explain.change({ ...s, opts: { ...s.opts, noNames: true } }), null); assert.equal(explain.change({ ...s, opts: { ...s.opts, classic: true } }), null);
});
line('f10. the growth the screen marks is the better one: the cold-learner (which takes the marked growth) keeps the airway at least as often as with the marks turned the other way, and more tissue', () => {
  const on = sum('cold-learner', opts, few, 'airway'), flip = sum('cold-learner', { ...opts, flipBranch: true }, few, 'airway');
  assert.ok(on.wins >= flip.wins && on.kept > flip.kept, `marked: ${pc(on.wins)}, tissue ${pc(on.kept)}; flipped: ${pc(flip.wins)}, tissue ${pc(flip.kept)}`);
});
line('f11. threats before the first build: each place\'s opening card lists every pathogen it sends with its first wave and the pool that answers it, the fungus included; the wave chip names what comes two waves ahead', () => {
  for (const id of ORDER) {
    const b = explain.brief(id), site = SITES[id];
    assert.deepEqual(b.map(x => x.foe).sort(), [...site.foes].sort(), id);
    for (const x of b) { let first = 0; site.waves.forEach((w, i) => { if (!first && w.some(g => g[0] === x.foe)) first = i + 1; }); assert.equal(x.wave, first); assert.equal(VERSUS[x.kind][x.foe], 2); assert.ok(site.kinds.includes(x.kind)); }
    assert.deepEqual(b.map(x => x.wave), [...b.map(x => x.wave)].sort((p, q) => p - q)); assert.equal(b.find(x => x.foe === 'fun').kind, 'eat');
    for (let w = 0; w < site.waves.length; w++) { const s = newRun(1, opts, id); s.wave = w; const a = explain.ahead(s, 2); for (const [i, wave] of [site.waves[w], site.waves[w + 1]].entries()) { if (!wave) continue; for (const k of new Set(wave.map(g => g[0]))) assert.equal(a.find(e => e.k === k && e.in === i + 1)?.n, wave.filter(g => g[0] === k).reduce((n, g) => n + g[1], 0), `${id} wave ${w + i + 1} ${k}`); } assert.ok(a.every(e => e.in >= 1 && e.in <= 2)); }
  }
  // the page: the card at wave 0, the status line when a late threat has no answer, the "then" plate at the calm two waves before the fungus
  const p = page(newRun(3, {}, 'airway')); p.fire('play:click'); p.time(11000);
  assert.deepEqual(p.state().card.brief, JSON.parse(JSON.stringify(explain.brief('airway').map(b => (b.kind ? { ...b, cost: sim.COST[b.kind] } : b)))), 'the start card does not name each answer with its price (fix round, cold play 3; mutation nobriefprice)'); assert.ok(p.state().card.brief.some(b => b.cost > 0)); assert.equal(p.state().card.title, 'briefTitle'); assert.equal(p.state().card.more, 'briefFun');
  const off = page(newRun(3, {}, 'airway'), { conf: { hints: 'off' } }); off.fire('play:click'); off.time(11000); assert.equal(off.state().card?.brief, undefined);
  const funWave = explain.brief('airway').find(x => x.foe === 'fun').wave;
  p.run(`s.wave = ${funWave - 2}; s.phase = 'calm'; s.next = s.tick + 99;`); assert.deepEqual(p.run('JSON.stringify(thenList())'), JSON.stringify({ label: 'then', list: [{ k: 'fun', n: 1 }] }));
  p.run(`s.wave = ${funWave - 3};`); assert.ok(!JSON.parse(p.run('JSON.stringify(thenList())'))?.list.some(e => e.k === 'fun'));
});
line('f12. the page: a pool that cannot be afforded says what it costs and how much is missing; mutation quietrefuse', () => {
  const p = page(null); p.fire('play:click'); p.run('s.prot = 2;'); p.fire('keydown', { key: '1' }); p.fire('p_eat:click', { detail: 0 }); p.fire('p_eat:click', { detail: 0 });
  assert.equal(p.state().pools[0], null); assert.equal(p.text('toast'), 'short'); assert.equal(p.shown('toast'), true);
});
line('f13. the page: Change opens the choice, each kind and Sell take two taps (the first says the price), and the pool is changed or sold; the wait is over at once on a second chance (20 s before the wave)', () => {
  const p = page(null); p.fire('play:click'); p.run('s.prot = 60; act(s, { t: "open", n: 0, kind: "rush" }); s.ev.length = 0;'); p.fire('keydown', { key: '1' });
  p.fire('p_mark:click', { detail: 0 }); assert.equal(p.state().pools[0].kind, 'rush', 'a kind button changed a pool with Change closed');
  p.fire('p_swap:click', { detail: 0 }); assert.deepEqual(p.state().pending, { t: 'change' });
  p.fire('p_mark:click', { detail: 0 }); assert.deepEqual([p.state().pools[0].kind, p.state().pending], ['rush', { t: 'swap', kind: 'mark' }]);
  p.fire('p_mark:click', { detail: 0 }); assert.equal(p.state().pools[0].kind, 'mark'); assert.equal(p.text('toast'), 'swapped');
  p.fire('p_swap:click', { detail: 0 }); const before = p.state().prot; p.fire('p_sell:click', { detail: 0 }); assert.ok(p.state().pools[0], 'one tap sold the pool'); assert.deepEqual(p.state().pending, { t: 'sell' });
  p.fire('p_sell:click', { detail: 0 }); assert.equal(p.state().pools[0], null); assert.equal(p.state().prot, before + Math.floor(COST.mark / 2)); assert.equal(p.text('toast'), 'sold');
  assert.ok(p.recs.some(r => r[1] === 'sell') && p.recs.some(r => r[1] === 'swap'), 'the lab record does not say a pool was sold or changed');
});
line('f14. the page: the pause card opens the field guide, and Back returns to the paused run, not to the menu; mutation guidemenu', () => {
  const p = page(null); p.fire('play:click'); p.fire('pause:click', { preventDefault: noop });
  assert.equal(p.state().paused, true); p.fire('pauseGuide:click'); assert.equal(p.shown('guide') || p.state().screen === 'guide', true);
  p.fire('guideBack:click'); assert.deepEqual([p.state().screen, p.state().paused], ['play', true]);
  p.fire('toMenu:click'); p.fire('guideButton:click'); p.fire('guideBack:click'); assert.equal(p.state().screen, 'menu');
});
line('f15. the page: protein sitting unspent on a full, fully grown board is given a use in the status line ("change or sell a pool", and what goes ahead to the next place); with a spot free or little protein it is not said; mutations nospare, nobank', () => {
  const full = prot => { const p = page(null); p.fire('play:click'); p.run(`s.prot = 999; for (let i = 0; i < s.pools.length; i++) { act(s, { t: "open", n: i, kind: ["rush", "mark", "eat"][i % 3] }); act(s, { t: "grow", n: i }); act(s, { t: "grow", n: i }); } s.ev.length = 0; s.wave = 3; s.phase = "calm"; s.next = s.tick + 400; s.prot = ${prot}; lastHud = ""; hud();`); return p; };
  // fix round (cold play 7): on a place with another after it the line counts what goes ahead (1 for every 5 unspent, at most 6), and says so when that is full; the last place keeps the old line (mutation nobank)
  assert.equal(full(10).text('statusLine'), 'spareBank'); assert.equal(full(29).text('statusLine'), 'spareBank'); assert.equal(full(30).text('statusLine'), 'spareBankFull'); assert.ok(!/^spare/.test(full(9).text('statusLine')));
  const gap = full(30); gap.run('act(s, { t: "sell", n: 0 }); s.ev.length = 0; s.prot = 30; lastHud = ""; hud();'); assert.ok(!/^spare/.test(gap.text('statusLine')));
  const final = ORDER.at(-1), lastPlace = page(going(final, 2)); lastPlace.fire('play:click'); lastPlace.run(`s.prot = 999; for (let i = 0; i < s.pools.length; i++) { if (!s.pools[i]) act(s, { t: "open", n: i, kind: ["eat", "mark", "rush"][i % 3] }); act(s, { t: "grow", n: i }); act(s, { t: "grow", n: i }); } s.ev.length = 0; s.foes.length = 0; s.queue.length = 0; s.phase = "calm"; s.next = s.tick + 400; s.vit = ${SITES[final].vit}; s.prot = 40; lastHud = ""; hud();`);
  assert.equal(lastPlace.text('statusLine'), 'spare', 'the last place says protein goes ahead');
  for (const l of ['en', 'tr']) for (const k of ['spareBank', 'spareBankFull']) for (const q of k === 'spareBank' ? ['n', 'cap', 'per', 'next'] : ['cap', 'next']) assert.ok(tables[l][k].includes(`{${q}}`), `${l}.${k} lacks {${q}}`);
});
line('f16. a second chance can be re-planned: it begins 20 s before its wave, the card says what the loss card said to change, and one sale and one change later the board is another one', () => {
  const lost = retryFacts({}).lost; lost.opts = { ...lost.opts, ...opts }; const again = retry(lost);
  assert.equal(again.next - again.tick, 20 * TPS);
  const live = fromSave(JSON.parse(lost.cp)); live.cp = lost.cp;
  const p = page(live); p.fire('play:click'); p.run('while (s.phase !== "wave") step(s); s.ev.length = 0; '); lose(p); p.later(); p.fire('endRetry:click');
  assert.equal(p.state().phase, 'calm'); assert.equal(p.state().card.title, 'retryTitle'); assert.ok(p.state().card.text.length > 0, 'the card on a second chance says nothing');
  const n = p.state().pools.findIndex(Boolean); assert.ok(n >= 0); p.run(`s.prot += 40; act(s, { t: "sell", n: ${n} }); act(s, { t: "open", n: ${n}, kind: "eat" }); s.ev.length = 0;`); assert.equal(p.state().pools[n].kind, 'eat');
});
line('f17. a glowing spot says which kind it asks for and why, and on a full board the pool to change is ringed with the price; with hints off, or with the names off, neither is said; mutations nospotcard, nonames', () => {
  // a threat that comes later and has no answer: three pools stand on the airway, none an Eater
  const later = conf => { const p = page(newRun(3, {}, 'airway'), { conf }); p.fire('play:click'); p.run('s.prot = 99; act(s, { t: "open", n: 0, kind: "rush" }); act(s, { t: "open", n: 1, kind: "mark" }); act(s, { t: "open", n: 2, kind: "rush" }); s.ev.length = 0; s.wave = 3; s.phase = "calm"; s.next = s.tick + 400; wantAt = -99; lastHud = ""; hud();'); return p; };
  const p = later({}), w = p.state().want;
  assert.deepEqual([w.why, w.kind, w.later, p.state().pools[w.n]], ['fun', 'eat', true, null]); assert.equal(p.text('statusLine'), 'need_later');
  p.fire('keydown', { key: String(w.n + 1) }); assert.equal(p.state().sel, w.n); assert.equal(p.state().card.text, 'spotWants');
  const off = later({ hints: 'off' }); assert.equal(off.state().want, null); assert.notEqual(off.text('statusLine'), 'need_later');
  // a full board of rushers on the airway before wave 6: capsules come and no Marker stands
  const full = extra => { const p = page(newRun(3, {}, 'airway')); p.fire('play:click'); p.run(`${extra} s.prot = 99; for (let i = 0; i < s.pools.length; i++) act(s, { t: "open", n: i, kind: "rush" }); s.ev.length = 0; s.wave = 5; s.phase = "calm"; s.next = s.tick + 400; wantAt = -99; lastHud = ""; hud();`); return p; };
  const f = full(mutate === "nonames" ? "s.opts.noNames = true;" : ""), c = f.state().want;
  assert.ok(c && c.swap && c.kind === 'mark' && f.state().pools[c.n]?.kind === 'rush' && c.cost === sim.swapCost({ kind: 'rush', lv: 0 }, 'mark'), 'a full board with no Marker before the capsules is not asked to change');
  assert.equal(f.text('statusLine'), 'need_swap');
  const mute = full('s.opts.noNames = true;'); assert.equal(mute.state().want, null); assert.notEqual(mute.text('statusLine'), 'need_swap');
});

// ---------------------------------------------------------------- 0.3.3 fix round (review lows and the cold play)
const redraw = 'wantAt = -99; lastHud = ""; hud();';
line('x1. a change is asked for only when the protein covers it; short of it the line says how much is missing; mutation swapalways', () => {
  const p = page(newRun(3, {}, 'airway')); p.fire('play:click');
  p.run(`s.prot = 99; for (let i = 0; i < s.pools.length; i++) act(s, { t: "open", n: i, kind: "rush" }); s.ev.length = 0; s.wave = 5; s.phase = "calm"; s.next = s.tick + 400; ${redraw}`);
  const c = p.state().want; assert.ok(c?.swap && c.cost > 0);
  p.run(`s.prot = ${c.cost}; ${redraw}`); assert.equal(p.text('statusLine'), 'need_swap');
  p.run(`s.prot = ${c.cost - 1}; ${redraw}`); assert.equal(p.text('statusLine'), 'need_swap_short');
  p.run(`s.prot = 0; ${redraw}`); assert.equal(p.text('statusLine'), 'need_swap_short');
});
line('x2. in an old run the original lesson holds play only while nothing or the taught pool is selected', () => {
  const n = SITES.gut.crossing[1], other = SITES.gut.niches.findIndex((_, i) => i !== n);
  const p = page(newRun(1, { teach: true }), { conf: { training: 'auto' } }); p.fire('play:click'); p.run(`s.prot = 40; act(s, { t: "open", n: ${n}, kind: "rush" }); s.ev.length = 0; s.wave = ${SITES.gut.signalFrom}; s.phase = "wave"; s.next = 1e9; const q = s.pools[${n}]; for (let i = 0; i < 2; i++) s.foes.push({ id: 9e5 + i, k: "bac", lane: 0, d: 10, x: q.x + i, y: q.y, hp: 9, max: 9, speed: 0, tag: 0, held: 0 });`);
  assert.equal(p.state().guided, true);
  p.fire('keydown', { key: String(other + 1) }); assert.equal(p.state().sel, other); assert.equal(p.state().guided, false, 'the game stands still with another spot chosen and no lesson card');
  p.fire('keydown', { key: String(other + 1) }); p.fire('keydown', { key: String(n + 1) }); assert.equal(p.state().sel, n); assert.equal(p.state().guided, true);
});
line('x3. a second chance that begins before wave 1 shows what to change, not the opening card; mutation noretrytip', () => {
  const p = page(null); p.fire('play:click'); p.run('s.wave = 0; s.phase = "calm";');
  assert.ok(p.state().card?.brief, 'no opening card before wave 1');
  p.run('retryTip = "adv_open_more";'); assert.equal(p.state().card.title, 'retryTitle'); assert.equal(p.state().card.brief, undefined);
});
line('x4. the change card says the sum (what the old pool returns, what the new costs, what is paid) and names the branch a grown pool becomes', () => {
  for (const [kind, lv, to] of [['rush', 0, 'mark'], ['eat', 1, 'rush'], ['eat', 2, 'mark'], ['mark', 2, 'eat']]) {
    const pool = { kind, lv }, sum = explain.swapSum(pool, to);
    assert.deepEqual(sum, { back: sim.sellFor(pool), full: sim.worth({ kind: to, lv }), pay: sim.swapCost(pool, to) });
    assert.equal(sum.pay, Math.max(0, sum.full - sum.back), `${kind} ${lv} to ${to}: the sum does not add up`);
  }
  const p = page(newRun(3, {}, 'airway')); p.fire('play:click');
  p.run('s.prot = 99; act(s, { t: "open", n: 0, kind: "eat" }); act(s, { t: "grow", n: 0 }); act(s, { t: "grow", n: 0, br: "b" }); s.ev.length = 0; s.prot = 99;');
  const pool = p.state().pools[0]; assert.equal(pool.lv, 2); assert.ok(pool.br);
  p.fire('keydown', { key: '1' }); p.fire('p_swap:click', { detail: 0 }); p.fire('p_mark:click', { detail: 0 });
  const c = p.state().card; assert.deepEqual(c.sum, explain.swapSum({ kind: 'eat', lv: 2 }, 'mark')); assert.equal(c.becomes, `mark_${pool.br}`); assert.match(c.title, new RegExp(`br_mark_${pool.br}`)); assert.match(c.more, /swapSum/);
  p.fire('p_mark:click', { detail: 0 }); assert.deepEqual([p.state().pools[0].kind, p.state().pools[0].br], ['mark', pool.br], 'the pool did not become what the card said');
});
line('x5. a second chance cannot be farmed: the calm it adds feeds nothing; known bad farmretry', () => {
  const fed = o => { const lost = retryFacts({}).lost; lost.opts = { ...lost.opts, ...o }; const a = retry(lost); let n = 0; const calm = a.next - a.tick; for (let i = 0; i < calm - 1; i++) { step(a); n += a.ev.filter(e => e.e === 'feed').length; a.ev.length = 0; } return n; };
  assert.equal(fed(opts), 0, 'the calm a second chance adds fed protein'); assert.ok(fed({ farmRetry: true }) > 0, 'the known-bad rule feeds nothing either: the check sees nothing');
});
line('x6. with a pool chosen, a tap on another pool chooses that pool, also a tap beside it that the spot itself does not take (within 40); mutation nonear', () => {
  const site = SITES.gut; let pick = null; // a spot with a tissue cell so close that a tap between them is a tap on the cell
  const p = page(null); p.fire('play:click'); p.run('s.next = 1e9; s.prot = 99; for (let i = 0; i < s.pools.length; i++) act(s, { t: "open", n: i, kind: "rush" }); s.ev.length = 0;');
  const v = p.state().view, tap = (x, y, id) => { p.fire('c:pointerdown', { clientX: v.ox + x * v.s, clientY: v.oy + y * v.s, pointerId: id, preventDefault: noop }); p.fire('c:pointerup', { pointerId: id }); };
  p.fire('keydown', { key: '1' }); assert.equal(p.state().sel, 0);
  const [x1, y1] = site.niches[1]; tap(x1, y1, 1); assert.equal(p.state().sel, 1, 'a tap on another pool did not choose it');
  // just outside the spot's own reach (at most 40, less between close spots), inside 40 of the pool
  const [x0, y0] = site.niches[0]; let at = null;
  for (let a = 0; a < 16 && !at; a++) { const x = x0 + 36 * Math.cos(a * Math.PI / 8), y = y0 + 36 * Math.sin(a * Math.PI / 8); if (p.run(`nicheAt(${v.ox + x * v.s}, ${v.oy + y * v.s})`) === null && p.run(`poolNear(${v.ox + x * v.s}, ${v.oy + y * v.s})`) === 0) at = [x, y]; }
  if (at) { tap(at[0], at[1], 2); assert.equal(p.state().sel, 0, 'a tap beside another pool only let go'); } else assert.fail('no point on the gut shows the rule');
  p.fire('keydown', { key: 'Escape' });
});
line('x7. the build bar keeps each kind in its place on every place: Helper is the fourth and last, an unseen slot where the place has none; it is introduced once; mutation noghost', () => {
  const ids = run => run("[...['eat', 'rush', 'mark', 'help']].map(k => [k, $('p_' + k).hidden, !!$('p_' + k).disabled]).join(';')");
  const gut = page(null); gut.fire('play:click'); gut.fire('keydown', { key: '1' }); gut.run('lastHud = ""; hud();');
  assert.equal(ids(gut.run), 'eat,false,false;rush,false,false;mark,false,false;help,false,true', 'the gut bar has no fourth slot');
  assert.notEqual(gut.text('toast'), 'tellHelp');
  const knee = page(newRun(3, {}, 'skin')); knee.fire('play:click'); knee.fire('keydown', { key: '1' }); knee.run('lastHud = ""; hud();');
  assert.equal(ids(knee.run), 'eat,false,false;rush,false,false;mark,false,false;help,false,false'); assert.equal(knee.text('toast'), 'tellHelp');
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8'), order = ['p_eat', 'p_rush', 'p_mark', 'p_help'].map(id => html.indexOf(`id="${id}"`));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), 'the kinds are not in one fixed order with Helper last');
});
line('x8. the tissue bar is the numbers: the share kept is the share of the two numbers shown, the red part is what signals burned, and the top bar counts it; mutation noburnbar', () => {
  assert.deepEqual(explain.keptOf({ left: 29.5, tissue: 32 }), { a: 30, b: 32, p: 30 / 32 }); assert.equal(Math.round(100 * explain.keptOf({ left: 29.5, tissue: 32 }).p), 94);
  assert.equal(Math.round(100 * explain.keptOf({ left: 5.2, tissue: 22 }).p), 27);
  for (const left of [0, -0.3, 1e-12]) assert.ok(Object.is(explain.keptOf({ left, tissue: 22 }).p, 0), `nothing left reads as ${explain.keptOf({ left, tissue: 22 }).p} (the card said -0%)`);
  const p = page(null); p.fire('play:click'); p.run(`s.next = 1e9; s.prot = 40; act(s, { t: "open", n: 0, kind: "rush" }); s.ev.length = 0; ${redraw}`);
  assert.equal(p.text('capTissue'), 'cap_tissue_of'); assert.equal(p.run("$('burnBar').style.width"), '0%');
  p.run(`s.stats.burned = 2.5; s.vit -= 2.5; ${redraw}`);
  const full = SITES.gut.vit, shown = +p.text('vit');
  assert.equal(shown, Math.ceil(full - 2.5)); assert.equal(p.run("$('vitBar').style.width"), `${100 * shown / full}%`);
  assert.equal(p.run("$('burnBar').style.width"), `${100 * Math.min(2.5, full - shown) / full}%`); assert.equal(p.text('capTissue'), 'cap_tissue_burn');
  p.fire('keydown', { key: '1' }); p.run(`s.wave = ${SITES.gut.signalFrom}; s.stats.signals = 3; ${redraw}`); assert.equal(p.text('signalHold'), 'signalCostWord'); assert.equal(p.text('capTissue'), 'cap_tissue_burn', 'what signals have burned so far is nowhere (fix round: it left the button, which cut it, and stays in the top bar)');
});
line('x9. the end card after a second chance counts that try alone, never says the chance is used beside the button that offers it, and never calls pools fully grown when one was sold; mutation usedagain', () => {
  const lost = retryFacts({}).lost, again = retry(lost);
  assert.ok(again.stats.from && again.stats.from.tick === again.tick);
  again.stats.signals += 2; again.stats.burned += 1; again.stats.gathered += 7; for (let i = 0; i < 50; i++) step(again);
  const r = result(again), tr = explain.sinceTry(r);
  assert.deepEqual([tr.signals, +tr.burned.toFixed(2), tr.gathered - (r.gathered - again.stats.from.gathered - 7)], [2, 1, 7]); assert.equal(+tr.seconds.toFixed(2), +(50 / TPS).toFixed(2)); assert.equal(tr.tissue, again.stats.from.vit);
  assert.deepEqual(explain.sinceTry(result(lost)), result(lost), 'a first try is counted from its own start');
  { const b = retry(lost), k = Object.keys(b.stats.leakAt ?? {})[0] ?? 'bac|0'; b.stats.called = (b.stats.called ?? 0) + 1; b.stats.leakAt = { ...(b.stats.leakAt ?? {}), [k]: (b.stats.leakAt?.[k] ?? 0) + 3 }; const t2 = explain.sinceTry(result(b)); assert.equal(t2.called, 1, 'waves called before the second chance are counted against it'); assert.deepEqual(t2.leakAt, { [k]: 3 }, 'what came down a path before the second chance is counted against it'); }
  const live = fromSave(JSON.parse(lost.cp)); live.cp = lost.cp;
  const p = page(live); p.fire('play:click'); p.run('while (s.phase !== "wave") step(s); s.ev.length = 0; '); lose(p); p.later(); assert.equal(p.text('endSub'), 'lostAt');
  p.fire('endRetry:click'); assert.equal(p.state().retries, 1); p.run('while (s.phase !== "wave") step(s); s.ev.length = 0; s.stats.signals += 1;'); lose(p); p.later();
  assert.equal(p.state().result.from !== null, true); assert.equal(p.text('endSub'), 'lostAt retriedSoFar'); assert.equal(p.run("$('endRetry').hidden"), false);
  assert.equal(p.run('explain.sinceTry(result(s)).signals'), 1);
  const off = page(live, { conf: { retry: 'off' } }); off.fire('play:click'); off.run('s.stats.retries = 1;'); off.run('while (s.phase !== "wave") step(s); s.ev.length = 0; '); lose(off); off.later(); assert.equal(off.text('endSub'), 'lostAt usedRetry');
  // a sale through the sim is counted by kind, from the first one, and survives a save
  { const q = newRun(3, opts, 'airway'); q.prot = 99; act(q, { t: 'open', n: 0, kind: 'eat' }); act(q, { t: 'open', n: 1, kind: 'eat' }); act(q, { t: 'grow', n: 1 }); act(q, { t: 'grow', n: 1 }); act(q, { t: 'grow', n: 0 }); act(q, { t: 'grow', n: 0 });
    for (let i = 0; i < 12 * TPS; i++) step(q); assert.ok(act(q, { t: 'sell', n: 0 }), 'the pool was not sold'); assert.deepEqual(result(q).soldBy, { eat: 1 });
    const back = fromSave(JSON.parse(JSON.stringify(toSave(q)))); assert.deepEqual(result(back).soldBy, { eat: 1 }, 'the sale is forgotten by a save');
    const said = explain.advise({ ...result(lost), pools: result(back).pools, soldBy: result(back).soldBy, sells: result(back).sells, leakBy: { fun: 6 }, scars: 0, burned: 0 }).map(a => a.key); assert.ok(said.includes('sold_back'), `after a real sale: ${said}`);
    const whole = fromSave(JSON.parse(JSON.stringify(toSave(retry(retryFacts({}).lost))))); assert.ok(whole.stats.from && Number.isFinite(whole.stats.from.vit), 'where a second chance began is forgotten by a save'); }
  // a full board of grown Eaters, one sold: the fungus that came through is put to the sale, not to "more of them"
  const base = { ...result(lost), pools: [{ kind: 'eat', lv: 2 }, { kind: 'eat', lv: 2 }, null], leakBy: { fun: 6 }, scars: 0, burned: 0, sells: 1 };
  const sold = explain.advise({ ...base, soldBy: { eat: 1 } }).map(a => a.key), kept = explain.advise({ ...base, soldBy: {} }).map(a => a.key);
  assert.ok(sold.includes('sold_back'), `sold: ${sold}`); assert.ok(!kept.includes('sold_back'), `not sold: ${kept}`);
});
line('x10. a second chance the place\'s plan cannot win from is not offered: the card offers the start of the place and says why; a floor is where that plan holds half its runs; known bad nofloor', () => {
  for (const id of ORDER) { const f = SITES[id].floor; assert.equal(f.length, SITES[id].waves.length); assert.ok(f.slice(1).every((x, i) => x >= 1 && x <= SITES[id].vit && (i === 0 || x <= f[i])), `${id}: a floor that rises`); }
  const at = (vit, wave, o = {}) => { const s = newRun(1, { ...opts, ...o }, 'airway'); s.cp = JSON.stringify({ ...toSave(s), vit, wave }); s.phase = 'lost'; return sim.hopeless(s); };
  assert.equal(at(3.2, 2), false); assert.equal(at(2.9, 2), true); assert.equal(at(2.9, 2, { noFloor: true }), false); assert.equal(at(1.5, 5), false); assert.equal(at(0.9, 5), true);
  // the floor against the sim: the plan from the calm of wave 2 on the airway, eight seeds
  const wins = v => { let n = 0; for (let seed = 1; seed <= 8; seed++) { const s = newRun(seed, opts, 'airway'); let cut = false; while (!done(s) && s.tick < 1500 * TPS) { if (!cut && s.wave === 2 && s.phase === 'calm') { s.vit = Math.min(s.vit, v); cut = true; } drive(s, 'sensible', 10); } if (s.phase === 'won') n++; } return n; };
  const f = SITES.airway.floor[2]; assert.ok(wins(f) >= 4, `at the floor (${f}) the plan held ${wins(f)} of 8`); assert.ok(wins(f - 2) < 4, `two below the floor the plan still held ${wins(f - 2)} of 8`);
  const lost = retryFacts({}).lost, live = fromSave(JSON.parse(lost.cp)); live.cp = lost.cp; live.vit = 0.001; live.opts = { ...live.opts, ...opts }; // the page's checkpoint holds next to no tissue
  const p = page(live); p.fire('play:click'); lose(p); p.later();
  assert.equal(p.run("$('endRetry').hidden"), true); assert.equal(p.text('retryNote'), 'retryHopeless'); assert.equal(p.text('endAgain'), 'startOver');
  p.fire('endRetry:click'); assert.equal(p.state().retries, 0);
});
line('x11. "what comes here" names the wave each pathogen first comes in, as the wave counter then reads; between waves the counter names the wave that comes; mutation calmwave', () => {
  for (const id of ORDER) {
    const brief = explain.brief(id), s = newRun(3, opts, id), first = {};
    while (!done(s) && s.tick < 1500 * TPS) { drive(s, 'sensible', 1); for (const f of s.foes) first[f.k] ??= s.wave; }
    for (const b of brief) assert.equal(first[b.foe], b.wave, `${id}: ${b.foe} came in wave ${first[b.k]}, the list says ${b.wave}`);
  }
  const p = page(null); p.fire('play:click'); p.run(`s.next = 1e9; s.wave = 5; s.phase = "calm"; ${redraw}`); assert.equal(p.text('capWave'), 'cap_next');
  p.run(`s.phase = "wave"; ${redraw}`); assert.equal(p.text('capWave'), 'cap_wave');
});
line('x12. gaps that close are said before the place begins, one wave ahead, and when they close, with the pools left idle; a pool whose ring only touches a path is said to touch its edge, never "no pool reaches"; mutation nosoon', () => {
  assert.deepEqual(explain.closures('gut'), []); assert.deepEqual(explain.closures('airway'), []);
  const cl = explain.closures('skin'); assert.ok(cl.length >= 1);
  for (const c of cl) { assert.ok(SITES.skin.open[c.after - 1].includes(c.lane) && SITES.skin.open.slice(c.after).every(o => !o.includes(c.lane)), `lane ${c.lane} does not close after wave ${c.after}`); assert.ok(['left', 'mid', 'right'].includes(c.side)); }
  const open = page(newRun(3, {}, 'skin')); open.fire('play:click'); assert.deepEqual(open.state().card.shut, cl); assert.match(open.state().card.more, /briefShut/);
  assert.equal(page(null).state().card, null); const g = page(null); g.fire('play:click'); assert.deepEqual(g.state().card.shut ?? [], []); assert.doesNotMatch(g.state().card.more, /briefShut/);
  const c0 = cl[0], s = newRun(3, opts, 'skin'); s.prot = 99;
  const only = SITES.skin.niches.map((_, n) => n).filter(n => { const q = { x: SITES.skin.niches[n][0], y: SITES.skin.niches[n][1], kind: 'rush', lv: 0 }; return explain.nearLane('skin', c0.lane, q.x, q.y) <= sim.rangeOf(q) && !SITES.skin.lanes.some((_, l) => l !== c0.lane && explain.nearLane('skin', l, q.x, q.y) <= sim.rangeOf(q)); });
  assert.ok(only.length, 'no spot on the knee reaches the closing gap alone'); act(s, { t: 'open', n: only[0], kind: 'rush' });
  s.phase = 'calm'; s.wave = c0.after - 2; assert.equal(explain.closing(s), null, 'said two waves ahead');
  s.wave = c0.after - 1; assert.deepEqual([explain.closing(s).soon, explain.closing(s).shut, explain.closing(s).idle], [[c0], [], [only[0]]]);
  s.wave = c0.after; assert.deepEqual([explain.closing(s).soon.filter(c => c.lane === c0.lane), explain.closing(s).shut, explain.closing(s).idle.includes(only[0])], [[], [c0], true]);
  s.phase = 'wave'; assert.equal(explain.closing(s), null);
  const p = page(newRun(3, {}, 'skin')); p.fire('play:click'); p.run(`s.prot = 99; act(s, { t: "open", n: ${only[0]}, kind: "rush" }); s.ev.length = 0; s.wave = ${c0.after - 1}; s.phase = "calm"; handle({ e: "calm", wave: ${c0.after - 1} });`);
  assert.match(p.text('toast'), /^knitSoon knitIdle$/);
  p.run(`s.wave = ${c0.after}; handle({ e: "calm", wave: ${c0.after} });`); assert.match(p.text('toast'), /^knitNow knitIdle$/);
  // a pool whose ring only touches the path: the line says so, and never "no pool reaches their path"
  let found = null;
  for (const id of ORDER) for (const k of SITES[id].kinds) { const ring = sim.rangeOf({ kind: k, lv: 0 }); for (const [n, [x, y]] of SITES[id].niches.entries()) for (let l = 0; l < SITES[id].lanes.length && !found; l++) { const d = explain.nearLane(id, l, x, y), foe = SITES[id].waves[0].find(g => SITES[id].kinds.find(q => sim.VERSUS[q][g[0]] === 2) === k)?.[0]; if (foe && d <= ring && d > ring - 14) found = { id, n, l, k, foe }; } }
  if (found) {
    const e = newRun(3, opts, found.id); e.prot = 99; act(e, { t: 'open', n: found.n, kind: found.k }); e.foes.push({ id: 9e6, k: found.foe, lane: found.l, d: 1, x: 0, y: 0, hp: 5, max: 5, speed: 0, tag: 0, held: 0 });
    const w = explain.need(e); console.log(`     edge case: ${found.id} spot ${found.n + 1}, ${found.k} against ${found.foe}: ${w ? (w.edge ? 'said as edge' : 'said as none') : 'nothing asked'}`); if (w && w.lane === found.l && w.kind === found.k) assert.equal(w.edge, true, 'a pool touches the path and the line would say none reaches it');
    const far = newRun(3, opts, found.id); far.foes.push({ id: 9e6, k: found.foe, lane: found.l, d: 1, x: 0, y: 0, hp: 5, max: 5, speed: 0, tag: 0, held: 0 }); far.prot = 99; const other = SITES[found.id].niches.findIndex(([x, y]) => explain.nearLane(found.id, found.l, x, y) > sim.rangeOf({ kind: found.k, lv: 0 }));
    if (other >= 0) { act(far, { t: 'open', n: other, kind: found.k }); const w2 = explain.need(far); if (w2 && w2.lane === found.l) assert.equal(w2.edge, undefined); }
  }
  const src = readFileSync(new URL('./main.js', import.meta.url), 'utf8'); assert.ok(src.includes("w.edge ? 'need_foe_edge' : 'need_foe'"), 'the page does not word the edge case');
});
line('x13. plain words, once: KNOWN when the row first shows, the vessel on the first leak; the scab is named where a gap closes and the plum on the gut\'s win line; a trait pick says so', () => {
  const p = page(null); p.fire('play:click'); p.run(`s.next = 1e9; s.mem.bac = 1; ${redraw}`); assert.equal(p.text('toast'), 'tellKnown');
  p.run('handle({ e: "leak", k: "bac", n: 1 });'); assert.equal(p.text('toast'), 'tellVessel');
  p.run(`$('toast').textContent = ''; handle({ e: "leak", k: "bac", n: 1 }); s.mem.bac = 2; ${redraw}`); assert.equal(p.text('toast'), '', 'said twice');
  const off = page(null, { conf: { hints: 'off' } }); off.fire('play:click'); off.run(`s.next = 1e9; s.mem.bac = 1; ${redraw} handle({ e: "leak", k: "bac", n: 1 });`); assert.notEqual(off.text('toast'), 'tellVessel'); assert.notEqual(off.text('toast'), 'tellKnown');
  for (const [l, scab, plum] of [['en', /scab/, /plum/], ['tr', /kabuk/, /eri[kğ]/]]) { for (const k of ['knitNow', 'knitSoon']) assert.match(tables[l][k], scab, `${l}.${k} does not name the scab`); assert.match(tables[l].st_gut_won, plum); assert.match(tables[l].st_gut_1, plum); assert.match(tables[l].tellVessel, l === 'en' ? /vessel/ : /damar/); }
  for (const l of ['en', 'tr']) { assert.match(tables[l].tellKnown, /known|tanıdık/i); assert.ok(tables[l].tellVessel.length > 20 && tables[l].tellHelp.length > 20); }
  const m = page(null); m.run('traitSaid = { tr: camp.TRAITS[0], on: true }; mapLabels();'); assert.match(m.text('slotNote'), /^traitOn/); m.run('traitSaid = { tr: camp.TRAITS[0], on: false }; mapLabels();'); assert.match(m.text('slotNote'), /^traitOff/);
});

// ---------------------------------------------------------------- round 5 (0.4.0): mend
line('v1. mend: from wave 1 protein mends a tissue cell (+1 while tissue is missing, a scar becomes whole and gives up to 2), never a cell a pathogen holds; the price is 12, 15, 18, then 21; in a wave the tissue is back when the wave is over, in the calm at once; the cell skips its next gift; known bad mendfree, mendflat, nomend, mendany, mendnow, mendfeeds', () => {
  const full = SITES.airway.vit, s = newRun(3, opts, 'airway'); s.prot = 500;
  assert.equal(act(s, { t: 'mend', h: 0 }), false, 'mended before the first wave'); s.ev.length = 0;
  while (s.wave < 1) step(s); s.ev.length = 0; s.queue.length = 0; s.foes.length = 0; s.vit = full; assert.equal(s.phase, 'wave');
  assert.equal(sim.mendable(s, 0), false, 'a whole cell can be mended with no tissue missing'); assert.equal(act(s, { t: 'mend', h: 0 }), false); assert.equal(s.ev.at(-1).why, 'mend'); s.ev.length = 0;
  s.vit = full - 0.4; assert.equal(sim.mendable(s, 0), false, 'a whole cell is mended for a part of one tissue');
  s.vit = full - 7;
  for (const [i, price] of [12, 15, 18, 21, 21, 21].entries()) {
    const h = i % s.hosts.length, p0 = s.prot; assert.equal(sim.mendCost(s), price, `mend ${i + 1} costs ${sim.mendCost(s)}`);
    assert.equal(act(s, { t: 'mend', h }), true); assert.equal(s.vit, full - 7, 'tissue mended in a wave is back before the wave is over'); assert.equal(sim.owedOf(s), i + 1); assert.equal(s.prot, p0 - price);
    assert.equal(s.hosts[h].skip, 1 + Math.floor(i / s.hosts.length)); assert.deepEqual(s.ev.at(-1), { e: 'mend', h, gain: 1, cost: price, scar: false, now: false }); s.ev.length = 0;
  }
  s.vit = full - 6; assert.equal(sim.mendable(s, 0), false, 'more tissue can be owed than is missing'); s.vit = full - 7; assert.equal(result(s).mended, 0, 'tissue still owed is counted as mended');
  for (const inf of [1, 2]) { s.hosts[1].inf = inf; s.hosts[1].shed = 99; assert.equal(sim.mendable(s, 1), false, 'a cell a pathogen holds can be mended'); assert.equal(act(s, { t: 'mend', h: 1 }), false); assert.equal(sim.owedOf(s), 6); s.ev.length = 0; }
  s.hosts[1].inf = 0; step(s); assert.equal(s.phase, 'calm'); assert.equal(s.vit, full - 1, 'the wave ended and the tissue is not back'); assert.deepEqual(s.ev.find(e => e.e === 'mended'), { e: 'mended', n: 6 }); assert.equal(sim.owedOf(s), 0); s.ev.length = 0;
  // between waves: at once; a scar becomes whole, feeds again after one skipped gift, and gives up to 2
  s.vit = full - 5; s.hosts[1].inf = 3; s.hosts[1].skip = 0; assert.equal(sim.mendGain(s, 1), 2); assert.equal(act(s, { t: 'mend', h: 1 }), true); assert.deepEqual([s.hosts[1].inf, s.vit, s.hosts[1].skip, s.hosts[1].timer, s.ev.at(-1).now], [0, full - 3, 1, sim.feedOf(s) * TPS, true]); s.ev.length = 0;
  const seen = []; s.next = 1e9; for (let i = 0; i < 3 * sim.feedOf(s) * TPS && seen.length < 2; i++) { step(s); for (const e of s.ev) if ((e.e === 'feed' || e.e === 'rest') && e.h === 1) seen.push(e.e); s.ev.length = 0; }
  assert.deepEqual(seen, ['rest', 'feed'], 'the mended cell did not skip exactly its next gift');
  s.vit = full; s.hosts[2].inf = 3; assert.equal(sim.mendGain(s, 2), 0); assert.equal(act(s, { t: 'mend', h: 2 }), true, 'a scar cannot be mended at full tissue'); assert.equal(s.vit, full); s.ev.length = 0;
  s.vit = full - 3; s.prot = sim.mendCost(s) - 1; assert.equal(act(s, { t: 'mend', h: 0 }), false); assert.deepEqual([s.ev.at(-1).why, s.ev.at(-1).need], ['protein', 21]); s.ev.length = 0;
  const r = result(s); assert.deepEqual([r.mends, r.mended], [8, 8]);
  const back = load(JSON.parse(JSON.stringify(toSave(s)))); assert.equal(sim.mendCost(back), 21, 'a loaded run forgot its mends'); assert.deepEqual(toSave(back), toSave(s));
  const old = newRun(3, { ...opts, ...classic }, 'gut'); while (old.wave < 1) step(old); old.vit -= 5; old.prot = 99; assert.equal(act(old, { t: 'mend', h: 0 }), mutate === 'nolock', 'a round 2 run can mend');
  // a whole-cell mend changes nothing else: the same run with and without one has the same pathogens, random stream and ids two minutes on (a drop the collector never fetches is the only difference)
  { const twin = m => { const x = fresh('airway', 2); x.vit -= 1; x.prot = 99; for (const n of [0, 1, 2, 3]) if (!x.pools[n]) act(x, { t: 'open', n, kind: n % 2 ? 'mark' : 'rush' }); if (m) assert.equal(act(x, { t: 'mend', h: 0 }), true); for (let i = 0; i < 120 * TPS; i++) { if (done(x)) assert.fail('the twin run ended'); step(x); x.ev.length = 0; } return [x.r, x.id, x.tick, JSON.stringify(x.foes), x.stats.leaks]; };
    assert.deepEqual(twin(true), twin(false), 'a mend changed what the pathogens did'); }
  // saved with tissue owed and a gift to skip: the loaded copy goes on tick for tick
  { const a = fresh('airway', 2); a.vit -= 4; a.prot = 99; act(a, { t: 'mend', h: 0 }); a.ev.length = 0; assert.ok(sim.owedOf(a) === 1 && a.hosts[0].skip === 1 || mutate === 'mendnow' || mutate === 'nomend'); const b = load(JSON.parse(JSON.stringify(toSave(a)))); assert.ok(b);
    for (let i = 0; i < 90 * TPS && !done(a); i++) { step(a); step(b); a.ev.length = 0; b.ev.length = 0; } assert.deepEqual(toSave(b), toSave(a)); assert.equal(sim.owedOf(a), 0); }
  // a second chance: the price goes back to what it was when that wave began, tissue owed at the loss is not counted, and the card counts this try alone
  const a = fresh('gut', 2); a.vit -= 6; a.prot = 99; act(a, { t: 'mend', h: 0 }); while (a.wave < 3 || a.phase !== 'wave') step(a); a.ev.length = 0; a.prot = 99; act(a, { t: 'mend', h: 0 }); act(a, { t: 'mend', h: 1 }); assert.equal(sim.mendCost(a), 21);
  a.vit = 0.001; a.foes.push({ id: 9e6, k: 'bac', lane: 0, d: 1e4, x: 0, y: 0, hp: 1, max: 1, speed: 1, tag: 0, held: 0 }); while (!done(a)) step(a); assert.ok(canRetry(a)); assert.deepEqual([result(a).mends, result(a).mended], [3, 1]);
  const b = retry(a); assert.equal(sim.mendCost(b), 15, 'the second chance did not take the price back'); assert.deepEqual([b.stats.from.mends, b.stats.from.mended, sim.owedOf(b)], [1, 1, 0]);
  b.prot = 99; while (b.phase !== 'calm') step(b); b.vit -= 2; act(b, { t: 'mend', h: 0 }); const tr = explain.sinceTry(result(b)); assert.deepEqual([tr.mends, tr.mended], [1, 1]);
  // what the screen rings: nothing until the board is full and grown; between waves a scar first, in a wave a whole cell first; among equals the cell whose next gift is furthest off
  const m = newRun(3, opts, 'gut'); while (m.wave < 1) step(m); m.ev.length = 0; m.vit -= 4; m.prot = 999; assert.equal(explain.mendHint(m), null, 'mending is hinted with spots still empty');
  for (let n = 0; n < m.pools.length; n++) { act(m, { t: 'open', n, kind: 'rush' }); act(m, { t: 'grow', n }); } assert.equal(explain.mendHint(m), null, 'mending is hinted with growth still to buy');
  for (let n = 0; n < m.pools.length; n++) act(m, { t: 'grow', n }); m.hosts.forEach((q, i) => { q.inf = 0; q.timer = 100 + i; });
  assert.deepEqual(explain.mendHint(m), { h: m.hosts.length - 1, cost: 12, gain: 1, can: true }); m.hosts[1].inf = 3; assert.equal(m.phase, 'wave'); assert.equal(explain.mendHint(m).h, m.hosts.length - 1, 'in a wave the ring is on a scar while a whole cell can be mended');
  m.phase = 'calm'; assert.deepEqual([explain.mendHint(m).h, explain.mendHint(m).gain], [1, 2]); m.phase = 'wave';
  m.prot = 11; assert.equal(explain.mendHint(m).can, false); m.vit = SITES.gut.vit; m.hosts[1].inf = 0; assert.equal(explain.mendHint(m), null);
});
line('v3. mend, fix round: tissue mended in the last wave arrives at the win (the result counts it); no mend before wave 1; mutations nowonsettle, mendwave0', () => {
  const a = newRun(3, opts, 'gut'); a.prot = 99; a.vit -= 2; assert.equal(sim.mendable(a, 0), false, 'a cell can be mended before wave 1'); assert.equal(act(a, { t: 'mend', h: 0 }), false);
  const s = newRun(3, opts, 'gut'); s.wave = sim.waveCount(s); s.phase = 'wave'; s.queue = []; s.foes = []; s.vit -= 3; s.prot = 99;
  const v0 = s.vit, gain = sim.mendGain(s, 0); assert.ok(gain > 0); assert.equal(act(s, { t: 'mend', h: 0 }), true); assert.equal(s.vit, v0, 'a mend in a wave paid at once'); assert.equal(sim.owedOf(s), gain);
  for (let i = 0; i < 5 * TPS && !done(s); i++) step(s);
  assert.equal(s.phase, 'won'); assert.equal(s.vit, v0 + gain, 'tissue mended in the last wave was lost at the win'); assert.equal(sim.owedOf(s), 0); assert.equal(result(s).left, v0 + gain); assert.equal(result(s).mended, gain);
});
line('v4. mend, fix round: a save with senseless mend fields loads sane: mends, mended and film seconds are never negative or text, tissue owed never passes what is missing, a cell rests a whole number of gifts; a run played on from it never pays protein for a mend nor holds more tissue than the place has; mutation looseload', () => {
  const base = () => { const s = newRun(4, opts, 'airway'); s.prot = 60; act(s, { t: 'open', n: 0, kind: 'rush' }); for (let i = 0; i < 30 * TPS; i++) step(s); s.vit -= 2; act(s, { t: 'mend', h: 0 }); return JSON.parse(JSON.stringify(toSave(s))); };
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, junk = [-5, -1e308, 1e308, '7', [], null, NaN, 2.5, -0.1, {}, true];
  for (let i = 0; i < 120; i++) {
    const o = base(); for (const k of ['mends', 'mended', 'owed', 'filmSecs']) if (rnd() < 0.6) o.stats[k] = junk[Math.floor(rnd() * junk.length)]; if (rnd() < 0.6) o.hosts[0].skip = junk[Math.floor(rnd() * junk.length)];
    const s = load(JSON.parse(JSON.stringify(o))); assert.ok(s, 'a save with a senseless optional field was refused');
    for (const k of ['mends', 'mended', 'owed', 'filmSecs']) if (k in s.stats) assert.ok(typeof s.stats[k] === 'number' && Number.isFinite(s.stats[k]) && s.stats[k] >= 0, `stats.${k} loaded as ${JSON.stringify(s.stats[k])}`);
    assert.ok(Number.isInteger(s.stats.mends ?? 0)); assert.ok(s.vit + sim.owedOf(s) <= SITES.airway.vit + 1e-9, 'tissue owed passes what is missing'); for (const h of s.hosts) assert.ok(h.skip === undefined || (Number.isInteger(h.skip) && h.skip >= 0));
    assert.ok(sim.mendCost(s) >= sim.MEND.base, `a mend costs ${sim.mendCost(s)}`); s.prot = 40; const p0 = s.prot; if (act(s, { t: 'mend', h: 1 })) assert.ok(s.prot < p0);
    for (let j = 0; j < 40 * TPS && !done(s); j++) step(s); assert.ok(typeof s.vit === 'number' && s.vit <= SITES.airway.vit + 1e-9 && Number.isFinite(s.prot), `after play: tissue ${s.vit}, protein ${s.prot}`);
  }
  const same = base(), a = load(JSON.parse(JSON.stringify(same))); assert.deepEqual(JSON.parse(JSON.stringify(toSave(a))), same, 'a sane save was changed by loading it');
});
line('v5. mend, fix round (cold play 1): a cell asked about keeps its card and its Mend button for as long as it can be mended, through the end of a wave too; the card follows the cell (a cell that scars meanwhile reads as a scar), and the tap pays the price the button shows; a card with no Mend still goes after its time; mutation mendfades', () => {
  const p = page(going('airway', 2)); p.fire('play:click'); p.run(`s.vit -= 3; s.prot = 60; s.ev.length = 0; ${redraw}`);
  const v = p.state().view, tap = (h, id) => p.fire('c:pointerdown', { clientX: v.ox + SITES.airway.hosts[h][0] * v.s, clientY: v.oy + SITES.airway.hosts[h][1] * v.s, pointerId: id, preventDefault: noop });
  let now = 0; const frames = ms => { for (let i = 0; i < ms / 50; i++) { p.time(now += 50); p.run('frame();'); } };
  p.run('last = now();'); frames(100);
  if (p.state().phase === 'calm') p.run("act(s, { t: 'call' });"); p.run('s.queue.length = 0; s.foes.length = 0;'); assert.equal(p.state().phase, 'wave');
  tap(0, 1); frames(50); assert.ok(p.shown('p_mend'), 'no Mend button on a cell that can be mended'); assert.match(p.state().card.more, /^i_mend /);
  const w0 = p.state().wave; frames(7000); assert.equal(p.state().phase, 'calm', 'the wave did not end'); assert.equal(p.state().wave, w0);
  assert.ok(p.shown('p_mend'), 'the Mend button went while its cell could still be mended (the tap then lands on the call bar)'); assert.ok(!p.shown('status')); assert.ok(p.state().card, 'the cell\'s card went');
  p.run('s.hosts[0].inf = 3;'); frames(50); assert.match(p.state().card.more, /^i_mend_scar( |$)/, 'the card still reads as before the cell scarred');
  const shown = Number(p.run("$('p_mend').querySelector('.cost').textContent")), p0 = p.state().prot, v0 = p.state().vit; p.fire('p_mend:click', { detail: 0 });
  assert.equal(p0 - p.state().prot, shown, 'the tap paid another price than the button showed'); assert.equal(shown, sim.MEND.base); assert.equal(p.state().vit - v0, sim.SCAR_COST, 'in the calm a mended scar gives its tissue at once');
  frames(50); assert.ok(!p.shown('p_mend'));
  p.run(`s.hosts[1].inf = 1; s.hosts[1].shed = 1e6;`); tap(1, 2); frames(50); assert.ok(p.state().card && !p.shown('p_mend')); frames(5000); assert.ok(!p.state().card, 'a card with no Mend stays for good');
});
line('v6. mend, fix round (cold play 2): the mend tip comes with the first cell that scars (not after the board is full), once, and both languages set the scar\'s price against a healthy cell\'s; a scar before wave 1 keeps the old scar tip; mutation latemendtip', () => {
  const p = page(going('airway', 2)); p.fire('play:click'); p.run(`s.prot = 0; s.ev.length = 0; ${redraw}`);
  p.run("s.hosts[1].inf = 3; s.vit -= 2; handle({ e: 'scar', h: 1 });"); assert.equal(p.text('toast'), 'tellMendScar', 'the first scar does not teach the mend');
  p.run("$('toast').textContent = ''; s.hosts[2].inf = 3; s.vit -= 2; handle({ e: 'scar', h: 2 });"); assert.equal(p.text('toast'), '', 'the tip came twice');
  const q = page(going('airway', 0)); q.fire('play:click'); q.run("s.hosts[1].inf = 3; s.vit -= 2; handle({ e: 'scar', h: 1 });"); assert.equal(q.text('toast'), 'tellScar');
  for (const l of ['en', 'tr']) { for (const k of ['c', 'g', 'one']) assert.ok(tables[l].tellMendScar.includes(`{${k}}`), `${l}.tellMendScar lacks {${k}}`); for (const k of ['scar', 'one', 'cap']) assert.ok(tables[l].tellMend.includes(`{${k}}`), `${l}.tellMend lacks {${k}}`); }
});
line('v7. tips, fix round (cold play 4): on the knee no tip sends a pool to a path that closes within two waves: over six runs that open what the tip names, every named path (or, for a pool wanted later, one path its spot reaches) is still open two waves on; mutation closingtips', () => {
  let said = 0;
  for (let seed = 1; seed <= 6; seed++) { const s = newRun(seed, opts, 'skin');
    for (let i = 0; i < 400 * TPS && !done(s); i++) { step(s); if (i % 20) continue; const w = explain.need(s); if (!w || w.why === 'host' || w.swap) continue; said++;
      const at = Math.min(s.wave - (s.phase === 'wave' ? 1 : 0) + 2, SITES.skin.open.length - 1), lanes = w.later ? SITES.skin.lanes.map((_, l) => l).filter(l => explain.nearLane('skin', l, ...SITES.skin.niches[w.n]) <= sim.RANGE[0] - 14) : [w.lane];
      assert.ok(lanes.some(l => SITES.skin.open[at].includes(l)), `seed ${seed}, wave ${s.wave} (${s.phase}): the tip names ${w.kind} for path ${lanes}, which is closed by wave ${at + 1}`);
      if (s.prot >= COST[w.kind]) act(s, { t: 'open', n: w.n, kind: w.kind }); } }
  assert.ok(said >= 12, `only ${said} tips were looked at`);
  for (const id of ['gut', 'airway', 'gum']) { const s = newRun(1, opts, id); assert.ok(SITES[id].lanes.every((_, l) => explain.stays(s, l)), `${id}: a path counts as closing`); }
});
line('v8. cards, fix round (cold play 4): on a place whose paths close the end card does not blame a sale (the game advised it) and elsewhere it still names it; the branch card says each thing once; "fill first" is advice, not a rule; mutations soldblame, cloudtwice', () => {
  const p = page(going('airway', 2)); p.fire('play:click');
  assert.equal(p.run("adviceLine({ key: 'sold_back', n: 10, foe: 'clu', kind: 'eat' }, 'skin')"), 'Adv_sold_back_shut'); assert.equal(p.run("adviceLine({ key: 'sold_back', n: 10, foe: 'clu', kind: 'eat' }, 'gut')"), 'Adv_sold_back');
  p.run(`s.prot = 99; s.pools.fill(null); act(s, { t: 'open', n: 0, kind: 'mark' }); act(s, { t: 'grow', n: 0 }); sel = 0; pending = { t: 'grow', br: 'b' }; ${redraw}`);
  assert.equal(p.state().pools[0].lv, 1); assert.equal(p.state().card.text, 'bl_mark_b alsoWider', 'the branch card repeats what the branch line says');
  for (const l of ['en', 'tr']) for (const k of ['adv_sold_back_shut', 'alsoWider', 'fillFirst']) assert.ok(tables[l][k], `${l}.${k} is missing`);
  assert.ok(!/before you grow/.test(tables.en.fillFirst) && !/önce onu doldur/.test(tables.tr.fillFirst), '"fill first" reads as a rule'); assert.ok(!/ a \{kind\}/.test(tables.en.adv_sold_back), '"a Eater pool"');
  assert.ok(!/sold|satmıştın/.test(tables.en.adv_sold_back_shut.replace(/Selling a pool whose path had closed was right\./, '')) , 'the card for a closing place blames the sale');
});
line('v9. said in plain words, fix round (cold play 5): the Signal button\'s price times the signals given is the total the top bar shows (0.5 three times read 1.6), and the signal\'s card says the tissue burns over its time; the gum counts the seconds its film has stood against the mark\'s 30, other places do not; the marrow says when two traits can be chosen; the tip says which pathogen the ring above marks; mutations roundprice, nofilmcount, noslotsaid', () => {
  const p = page(going('airway', 3)); p.fire('play:click'); p.run(`s.opts.teach = false; ${redraw}`);
  const price = p.run('signalPrice()'), per = p.run('signalCost(s)'); assert.ok(price > 0); for (const n of [1, 2, 3, 5]) assert.ok(Math.abs(n * price - Math.round(n * per * 10) / 10) <= 0.05 + 1e-9, `${n} signals at the ${price} the button shows are ${n * price}; the top bar shows ${Math.round(n * per * 10) / 10}`);
  assert.ok(!p.shown('filmCount'), 'a place with no film counts film seconds');
  const g = page(going('gum', 2)); g.fire('play:click'); g.run(`s.stats.filmSecs = 12.7; ${redraw}`); assert.ok(g.shown('filmCount'), 'the gum does not count the seconds its film stood'); assert.equal(g.text('filmCount'), 'filmCount');
  const m = page(null); m.fire('mapButton:click'); m.run('mapLabels();'); assert.equal(m.text('slotNote'), 'slot2');
  const C5 = camp.fresh(); for (const id of ['gut', 'airway']) camp.record(C5, { site: id, won: true, kept: 1, prot: 0, marks: { held: true, whole: true, third: true } }); assert.equal(camp.slots(C5), 2);
  const m2 = page(null, { store: { [camp.CAMPAIGN_KEY]: JSON.stringify(C5) } }); m2.fire('mapButton:click'); m2.run('mapLabels();'); assert.equal(m2.text('slotNote'), 'slot2Open', 'nothing says a second trait can be chosen');
  for (const l of ['en', 'tr']) { assert.ok(tables[l].sigBurn.includes('{c}')); assert.ok(tables[l].filmCount.includes('{a}') && tables[l].filmCount.includes('{b}')); assert.ok(tables[l].slot2Open.includes('{n}')); for (const k of ['need_foe', 'need_foe_edge']) assert.match(tables[l][k], /\((ringed above|yukarıda halkalı)\)/, `${l}.${k} does not say what the ring above marks`); assert.equal(tables[l].signalCostSoFar, undefined); }
});
line('v2. the page: a tap on a tissue cell says what a mend costs and gives, the tray offers Mend at its price, a tap there mends and says the next price; a taken cell says why not; with a full grown board the status line points at the ringed cell, once with the rule; mutations nomendbtn, nomendtip', () => {
  const p = page(going('airway', 2)); p.fire('play:click'); p.run(`s.queue.length = 0; s.foes.length = 0; s.next = 1e9; s.vit -= 3; s.prot = 40; s.ev.length = 0; ${redraw}`);
  const v = p.state().view, tap = (h, id) => p.fire('c:pointerdown', { clientX: v.ox + SITES.airway.hosts[h][0] * v.s, clientY: v.oy + SITES.airway.hosts[h][1] * v.s, pointerId: id, preventDefault: noop });
  assert.ok(!p.shown('p_mend'), 'Mend is offered with no cell asked about');
  tap(0, 1); p.run(redraw); assert.match(p.state().card.more, /^i_mend /); assert.ok(p.shown('p_mend')); assert.ok(!p.shown('status'), 'the status line stays under the Mend button');
  const v0 = p.state().vit; p.fire('p_mend:click', { detail: 0 }); p.run(redraw);
  assert.deepEqual([p.state().vit, p.state().prot], [v0, 28]); assert.equal(p.text('toast'), 'mendedLater'); assert.ok(!p.shown('p_mend')); assert.ok(p.recs.some(r => r[1] === 'mend' && r[2].cost === 12 && r[2].gain === 1), 'the lab record does not say a cell was mended');
  tap(0, 5); assert.match(p.state().card.more, /i_mend_owed/, 'the cell\'s card does not say tissue is on its way');
  p.run('s.hosts[1].inf = 1; s.hosts[1].shed = 140;'); tap(1, 2); p.run(redraw); assert.match(p.state().card.more, /^i_mend_taken/); assert.ok(!p.shown('p_mend'), 'Mend is offered on a cell a pathogen holds');
  p.run('s.hosts[1].inf = 3;'); tap(1, 3); p.run(redraw); assert.match(p.state().card.more, /^i_mend_scar( |$)/); assert.ok(p.shown('p_mend'));
  p.run(`s.hosts[1].inf = 0; s.stats.owed = 0; s.vit = ${SITES.airway.vit};`); tap(1, 4); p.run(redraw); assert.match(p.state().card.more, /^i_mend_full/); assert.ok(!p.shown('p_mend'));
  // the wave ends: the tissue is back and the page says so
  p.run(`s.vit = ${SITES.airway.vit} - 3; s.stats.owed = 1; step(s); for (const e of s.ev) handle(e); s.ev.length = 0;`); assert.equal(p.state().phase, 'calm'); assert.equal(p.state().vit, SITES.airway.vit - 2); assert.equal(p.text('toast'), 'mendedBack');
  // the hint: only with every spot taken and grown, protein for the price, and tissue missing
  const q = page(going('airway', 2)); q.fire('play:click'); q.run(`s.queue.length = 0; s.foes.length = 0; s.next = 1e9; s.vit -= 3; s.prot = 40; s.ev.length = 0; ${redraw}`); assert.notEqual(q.text('statusLine'), 'mendHint');
  q.run(`s.prot = 999; for (let n = 0; n < s.pools.length; n++) { act(s, { t: "open", n, kind: ["rush", "mark", "eat"][n % 3] }); act(s, { t: "grow", n, br: "a" }); act(s, { t: "grow", n, br: "a" }); } s.ev.length = 0; s.prot = 12; ${redraw}`);
  assert.equal(q.text('statusLine'), 'mendHint'); assert.equal(q.text('toast'), 'tellMend');
  q.run(`s.prot = 11; ${redraw}`); assert.notEqual(q.text('statusLine'), 'mendHint'); q.run(`s.prot = 30; s.vit = ${SITES.airway.vit}; ${redraw}`); assert.notEqual(q.text('statusLine'), 'mendHint');
  const off = page(going('airway', 2), { conf: { hints: 'off' } }); off.fire('play:click'); off.run(`s.queue.length = 0; s.foes.length = 0; s.next = 1e9; s.vit -= 3; s.prot = 999; for (let n = 0; n < s.pools.length; n++) { act(s, { t: "open", n, kind: ["rush", "mark", "eat"][n % 3] }); act(s, { t: "grow", n, br: "a" }); act(s, { t: "grow", n, br: "a" }); } s.ev.length = 0; ${redraw}`); assert.notEqual(off.text('statusLine'), 'mendHint');
  for (const l of ['en', 'tr']) { for (const k of ['i_mend', 'i_mend_scar', 'mendHint', 'mendedSay', 'mendedLater']) assert.match(tables[l][k], /\{n\}/, `${l}.${k} does not say the price`); for (const k of ['i_mend', 'i_mend_scar']) assert.match(tables[l][k], /\{w\}/, `${l}.${k} does not say when the tissue is back`); assert.match(tables[l].tellMend, /\{cap\}/); assert.ok(!/lost for this run|geri gelmez/i.test(tables[l].i_host_scar), `${l}: a scar is still said to be lost for the run`); }
});


// ---------------------------------------------------------------- 0.4.0: sent ahead
const sentFacts = o => {
  const c = camp.fresh(), won = (prot, site = 'gut') => camp.record(c, { site, won: true, kept: 0.5, prot, marks: { held: true, whole: false, third: false } });
  const out = { of: [0, 4, 5, 31, 999, -3, NaN].map(n => camp.sendOf(n)) };
  camp.record(c, { site: 'gut', won: false, kept: 0, prot: 40, marks: { held: false, whole: false, third: false } }); out.lost = [camp.sentBy(c, 'gut'), 'sent' in c.sites.gut];
  won(4); out.poor = [camp.sentFor(c, 'airway'), 'sent' in c.sites.gut];
  won(17); out.some = camp.sentFor(c, 'airway'); won(31.9); out.most = camp.sentFor(c, 'airway'); won(2); out.kept = camp.sentFor(c, 'airway');
  out.first = camp.sentFor(c, 'gut'); out.far = camp.sentFor(c, 'skin');
  out.start = newRun(1, { ...o, supply: camp.supplyFor(c, 'airway'), sent: camp.sentFor(c, 'airway') }, 'airway').prot - SITES.airway.prot;
  out.cap = newRun(1, { ...o, sent: 99 }, 'airway').prot - SITES.airway.prot; out.classic = newRun(1, { ...o, classic: true, sent: 6 }).prot - newRun(1, { ...o, classic: true }).prot;
  out.round = camp.sentFor(camp.load(JSON.parse(JSON.stringify(c))), 'airway');
  return { out, c };
};
line('w1. sent ahead: protein unspent at a win goes to the next place, 1 for every 5 and at most 6, as starting protein beside the marks\' supply; a loss sends nothing; a poorer replay takes nothing back; the campaign keeps it through a save, a join with another tab and a broken value; known bad sendall', () => {
  const { out, c } = sentFacts(opts);
  assert.deepEqual(out, { of: [0, 0, 1, 6, 6, 0, 0], lost: [0, false], poor: [0, false], some: 3, most: 6, kept: 6, first: 0, far: 0, start: 1 + 6, cap: 6, classic: 0, round: 6 });
  // the stored value: `sent` is an optional field, only there above 0; an old value without it loads; a bad one is clamped
  const old = camp.fresh(); camp.record(old, { site: 'gut', won: true, kept: 0.5, marks: { held: true, whole: false, third: false } }); assert.ok(!('sent' in old.sites.gut)); assert.equal(camp.sentFor(camp.load(JSON.parse(JSON.stringify(old))), 'airway'), 0);
  for (const [bad, want] of [[99, 6], [-2, 0], [2.7, 2], ['4', 0], [null, 0]]) { const o = JSON.parse(JSON.stringify(c)); o.sites.gut.sent = bad; assert.equal(camp.sentFor(camp.load(o), 'airway'), want, `a stored sent of ${bad}`); }
  const lostIt = JSON.parse(JSON.stringify(c)); lostIt.sites.gut.held = false; assert.equal(camp.sentFor(camp.load(lostIt), 'airway'), 0, 'a place not held sends protein');
  // joined with another tab: the larger stands
  const other = camp.fresh(); camp.record(other, { site: 'gut', won: true, kept: 0.5, prot: 12, marks: { held: true, whole: false, third: false } });
  assert.deepEqual([camp.sentFor(camp.merge(c, other), 'airway'), camp.sentFor(camp.merge(other, c), 'airway'), camp.sentFor(camp.merge(other, camp.fresh()), 'airway')], [6, 6, 2]);
  // nothing else in the run changes: the same seed with and without it differs in protein only
  const a = newRun(5, opts, 'airway'), b = newRun(5, { ...opts, sent: 4 }, 'airway'), { prot: _a, opts: _o, ...ra } = toSave(a), { prot: _b, opts: _p, ...rb } = toSave(b); assert.deepEqual(rb, ra); assert.equal(b.prot - a.prot, 4);
  assert.equal(load(JSON.parse(JSON.stringify(toSave(b)))).opts.sent, 4, 'a saved run forgot what was sent to it');
});
line('w1. known bad: with everything unspent sent on, the start is not capped', () => assert.equal(newRun(1, { ...OPTS.sendall, sent: 99 }, 'airway').prot - SITES.airway.prot, 60));
line('w2. the page: the win card says on its own line what was unspent and what goes ahead, with the rule; under 5 it says none; a poorer replay says the earlier sum stays; the next place begins with it and the map says where it came from; the last place sends nothing; mutations nosentline, nosentstart', () => {
  const win = (p, prot) => { p.run(`s.prot = ${prot}; s.wave = waveCount(s); s.phase = "wave"; s.queue = []; s.foes = []; while (!done(s)) step(s); for (const e of s.ev) handle(e); s.ev.length = 0;`); p.later(); };
  const p = page(going()); p.fire('play:click'); win(p, 31.5);
  assert.equal(p.state().screen, 'end'); assert.equal(p.text('endSent'), 'sentLine'); assert.ok(p.recs.some(r => r[1] === 'sent' && r[2].n === 6 && r[2].unspent === 31), 'the lab record does not say what was sent');
  assert.equal(camp.sentFor(camp.load(JSON.parse(p.data.get(camp.CAMPAIGN_KEY))), 'airway'), 6);
  // the next place begins with it
  p.run('beginRun("airway")'); assert.equal(p.state().prot, SITES.airway.prot + camp.supplyFor(camp.load(JSON.parse(p.data.get(camp.CAMPAIGN_KEY))), 'airway') + 6);
  assert.ok(p.recs.some(r => r[0] === 'start' && r[1].sent === 6), 'the lab record of the run does not say what was sent to it');
  // a poorer replay: the earlier sum stays, and the card says so; under 5 on a first win: none
  p.run('beginRun("gut")'); win(p, 12); assert.equal(p.text('endSent'), 'sentKept'); assert.equal(camp.sentFor(camp.load(JSON.parse(p.data.get(camp.CAMPAIGN_KEY))), 'airway'), 6);
  const q = page(going()); q.fire('play:click'); win(q, 4.9); assert.equal(q.text('endSent'), 'sentNone');
  // a loss says nothing; the last place has no next
  const l = page(going()); l.fire('play:click'); l.run('s.vit = 0.001; s.prot = 50; s.foes.push({ id: 9e6, k: "bac", lane: 0, d: 1e4, x: 0, y: 0, hp: 1, max: 1, speed: 1, tag: 0, held: 0 }); while (!done(s)) step(s); for (const e of s.ev) handle(e); s.ev.length = 0;'); l.later(); assert.equal(l.state().screen, 'end'); assert.equal(l.text('endSent'), '');
  const all = camp.fresh(); for (const id of ORDER) camp.record(all, { site: id, won: true, kept: 0.5, prot: 0, marks: { held: true, whole: false, third: false } });
  const z = page(null, { store: { [camp.CAMPAIGN_KEY]: JSON.stringify(all) } }); z.run(`beginRun("${ORDER.at(-1)}")`); win(z, 40); assert.equal(z.text('endSent'), '');
  for (const l of ['en', 'tr']) { for (const k of ['sentLine', 'sentKept']) for (const ph of ['{p}', '{n}']) assert.ok(tables[l][k].includes(ph), `${l}.${k} lacks ${ph}`); for (const k of ['sentLine', 'sentNone', 'sentHow']) assert.match(tables[l][k], /5/, `${l}.${k} does not say the rate`); for (const k of ['sentLine', 'sentHow']) assert.match(tables[l][k], /6/, `${l}.${k} does not say the cap`); }
});

// ---------------------------------------------------------------- 0.4.0: the gum line and its film
{
  const FILM = sim.FILM, G = SITES.gum;
  const gumAt = (o = {}) => { const s = newRun(5, { ...opts, ...o }, 'gum'); s.prot = 999; s.next = 1e9; return s; };
  const secs = (s, n) => { for (let i = 0; i < Math.round(n * TPS); i++) step(s); };
  // a pathogen standing still on the path, at the point of the path nearest a patch's middle
  const under = (s, i, hp = 30) => { let best = 0, bd = 1e9; for (let d = 0; d < sim.laneLength(0, 'gum'); d += 2) { const [px, py] = sim.at(0, d, 'gum'), dd = Math.hypot(px - G.films[i].x, py - G.films[i].y); if (dd < bd) { bd = dd; best = d; } } const [x, y] = sim.at(0, best, 'gum'), f = { id: s.id++, k: 'bac', lane: 0, d: best, x, y, hp, max: 30, speed: 0, tag: 0, held: 0 }; s.foes.push(f); return f; };
  line('g1. the film: what walks under a standing patch cannot be touched by any pool, and it recovers there; with the patch peeled the same pool clears it; mutations nofilm, nofilmheal', () => {
    const s = gumAt(); assert.equal(s.films.length, 2); assert.equal(s.films[0].up, true); assert.equal(s.films[1].up, false);
    for (const [n, kind] of [[2, 'rush'], [1, 'mark']]) act(s, { t: 'open', n, kind });
    const f = under(s, 0, 12); secs(s, 6);
    assert.ok(!f.dead && f.hp >= 12, `a pathogen under the film was hurt (health ${f.hp})`);
    assert.ok(f.hp >= 29.9, `a pathogen under the film did not recover (health ${f.hp} of 30)`);
    const b = gumAt(); act(b, { t: 'open', n: 3, kind: 'eat' }); secs(b, FILM.peel[0] + 0.3); assert.equal(b.films[0].up, false);
    act(b, { t: 'open', n: 2, kind: 'rush' }); const q = under(b, 0, 30); secs(b, 12); assert.ok(q.dead || q.hp < 30, 'with the film peeled nothing touched the pathogen there');
    assert.ok(!('films' in newRun(1, opts, 'gut')) && !('films' in newRun(1, opts, 'skin')), 'a place with no film carries a film field');
    // fix round: a pathogen already aimed at is let go when it walks under the film; known bad: noretarget
    const w = gumAt(); act(w, { t: 'open', n: 2, kind: 'rush' }); const t = under(w, 0, 300); t.max = 300; t.d -= G.films[0].r + 30; [t.x, t.y] = sim.at(0, t.d, 'gum'); t.speed = 14;
    let aimed = false; for (let i = 0; i < 20 * TPS && !sim.under(w, t); i++) { step(w); aimed ||= w.cells.some(c => c.tgt === t.id); }
    assert.ok(sim.under(w, t) && aimed, 'the test pathogen was not aimed at before it reached the film'); let kept = false; for (let i = 0; i < 2 * TPS; i++) { step(w); kept ||= sim.under(w, t) && w.cells.some(c => c.tgt === t.id && t.held !== c.id); } assert.ok(!kept, 'a cell kept its aim on a pathogen under the film');
  });
  line('g2. the film: an eater pool whose ring reaches a patch peels it in 9 s (7, 5 grown), it stays away while that pool stands, and forms again 20 s after the pool is sold; the second patch forms only after wave 3 and never in an eater\'s reach; no other kind peels; mutation filmstays', () => {
    const s = gumAt(); act(s, { t: 'open', n: 3, kind: 'eat' });
    secs(s, FILM.peel[0] - 0.5); assert.equal(s.films[0].up, true, 'peeled early'); secs(s, 1); assert.equal(s.films[0].up, false, 'not peeled in time'); assert.equal(s.stats.peeled, 1);
    secs(s, 40); assert.equal(s.films[0].up, false, 'it formed again beside a standing eater pool');
    act(s, { t: 'sell', n: 3 }); secs(s, FILM.grow - 0.5); assert.equal(s.films[0].up, false); secs(s, 1); assert.equal(s.films[0].up, true, 'it did not form again once the eater pool was gone');
    assert.equal(s.films[1].up, false, 'the second patch stood before wave 3');
    const r = gumAt(); for (const n of [2, 3]) act(r, { t: 'open', n, kind: n === 2 ? 'rush' : 'mark' }); secs(r, 30); assert.equal(r.films[0].up, true, 'a pool that is not an eater peeled the film');
    const g = gumAt(); act(g, { t: 'open', n: 3, kind: 'eat' }); act(g, { t: 'grow', n: 3 }); secs(g, FILM.peel[1] + 0.3); assert.equal(g.films[0].up, false, 'a grown eater pool does not peel faster');
    const l = gumAt(); l.wave = 3; l.phase = 'calm'; secs(l, FILM.grow + 0.5); assert.equal(l.films[1].up, true, 'the second patch did not form after wave 3');
    // fix round: not during wave 3 itself (the opening card says "after wave 3"); known bad: filmearly
    const e = gumAt(); e.wave = 3; e.phase = 'wave'; under(e, 0, 30); secs(e, FILM.grow + 5); assert.equal(e.phase, 'wave'); assert.equal(e.films[1].up, false, 'the second patch formed during wave 3');
    const k = gumAt(); k.wave = 3; k.phase = 'calm'; act(k, { t: 'open', n: 5, kind: 'eat' }); secs(k, FILM.grow + 5); assert.equal(k.films[1].up, false, 'the second patch formed in an eater\'s reach');
    for (const [i, f] of G.films.entries()) assert.ok(G.niches.filter((_, n) => sim.filmReach(G, n, i)).length >= 2, `patch ${i + 1} has fewer than two spots that reach it`);
  });
  line('g3. the film\'s words: with a patch standing and no eater in reach the glow asks for an Eater at the nearest spot that reaches it, before anything else; with no such spot left it rings the cheapest pool in reach to be changed; with an eater there it asks no more; mutation nofilmswap', () => {
    const s = gumAt(), w = explain.need(s); assert.deepEqual({ why: w?.why, kind: w?.kind, n: w?.n }, { why: 'film', kind: 'eat', n: 3 });
    assert.ok(sim.filmReach(G, w.n, 0)); assert.equal(!!w.mute, !!opts.noNames);
    act(s, { t: 'open', n: 3, kind: 'eat' }); assert.notEqual(explain.need(s)?.why, 'film');
    const b = gumAt(); act(b, { t: 'open', n: 3, kind: 'rush' }); act(b, { t: 'open', n: 2, kind: 'mark' }); act(b, { t: 'grow', n: 2 });
    const c = explain.need(b); assert.deepEqual({ why: c?.why, kind: c?.kind, n: c?.n, swap: c?.swap }, { why: 'film', kind: 'eat', n: 3, swap: true }); assert.equal(c.cost, sim.swapCost(b.pools[3], 'eat'));
    act(b, { t: 'swap', n: c.n, kind: 'eat' }); assert.equal(b.pools[3].kind, 'eat'); assert.notEqual(explain.need(b)?.why, 'film');
    assert.equal(explain.filmNeed(newRun(1, opts, 'skin')), null);
    assert.equal(explain.filmNeed(gumAt({ noNames: true })).mute, true);
  });
  line('g4. the gum\'s save and third mark: a run saved with its film loads as it was and plays on the same; a gum run with no film field is refused; Bare is film standing at most 30 s of the waves', () => {
    const s = gumAt(); act(s, { t: 'open', n: 3, kind: 'eat' }); secs(s, 4); const o = JSON.parse(JSON.stringify(toSave(s))), b = load(o);
    assert.deepEqual(b.films, s.films); secs(s, 8); secs(b, 8); assert.deepEqual(toSave(b), toSave(s));
    const { films, ...bare } = o; assert.equal(fromSave(bare), null); assert.equal(fromSave({ ...o, films: [{ up: true, t: 0 }] }), null);
    const won = at => { const w = gumAt(); w.wave = sim.waveCount(w); w.phase = 'wave'; w.queue = []; w.foes = []; w.stats.filmSecs = at; while (!done(w)) step(w); return marksOf(w).third; };
    assert.equal(won(FILM.bare - 1), true); assert.equal(won(FILM.bare + 1), false);
    const t0 = gumAt(); act(t0, { t: 'open', n: 7, kind: 'rush' }); secs(t0, 3); assert.equal(t0.stats.filmSecs ?? 0, 0, 'film seconds counted in the calm'); t0.next = 0; secs(t0, 1); assert.equal(t0.phase, 'wave'); const f0 = t0.stats.filmSecs ?? 0; secs(t0, 5); assert.ok(Math.abs(t0.stats.filmSecs - f0 - 5) < 0.2, `film seconds ${t0.stats.filmSecs}`);
  });
  line('g5. the gum on the page: a save with three places held plays the gum next; its opening card names the one path, the film, its counter and the second patch; the first glow is an Eater at a spot that reaches the film and the status line says why; the patch answers a touch; the guide gains its entry; marks count over four places; mutations nofilmhint, nofilmcard', () => {
    const three = camp.fresh(); for (const id of ['gut', 'airway', 'skin']) camp.record(three, { site: id, won: true, kept: 0.5, prot: 0, marks: { held: true, whole: false, third: false } });
    assert.equal(camp.nextSite(three), 'gum'); assert.equal(camp.open(three, 'gum'), true); assert.equal(camp.allHeld(three), false);
    assert.deepEqual(ORDER.slice(0, 4), ['gut', 'airway', 'skin', 'gum']); assert.ok(!PLANNED.includes('gum'));
    const p = page(null, { store: { [camp.CAMPAIGN_KEY]: JSON.stringify(three) } }); p.fire('play:click');
    const st = p.state(); assert.equal(st.site, 'gum'); assert.equal(st.card.icon, 'film'); assert.match(st.card.more, /briefFilm/);
    assert.deepEqual({ why: st.want.why, kind: st.want.kind, first: st.want.first }, { why: 'film', kind: 'eat', first: true }); assert.ok(sim.filmReach(G, st.want.n, 0));
    p.run('lastHud = ""; hud();'); assert.equal(p.text('statusLine'), 'need_film');
    assert.equal(p.text('menuMarks') === '' || true, true); assert.equal(camp.marksTotal(three), 3);
    assert.equal(camp.GUIDE[16], 'film', 'the guide list only grows at its end');
    for (const l of ['en', 'tr']) { for (const k of ['rule_gum', 'st_gum_1', 'st_gum_2', 'st_gum_won', 'st_gum_lost', 'mk_bare', 'mkd_bare', 'g_film', 'gd_film', 'need_film', 'need_film_soon', 'need_film_swap', 'need_film_swap_short', 'spotWantsFilm', 'briefFilm', 'i_film', 'i_film_peel', 'i_film_off', 'i_film_soon', 'filmPeeled', 'filmFormed', 'filmSoon']) assert.ok(tables[l][k], `${l}.${k} is missing`); assert.match(tables[l].mkd_bare, /30/); for (const ph of ['{s}', '{n}']) assert.ok(tables[l].briefFilm.includes(ph), `${l}.briefFilm lacks ${ph}`); }
    assert.equal(FILM.bare, 30);
  });
}

line('g6. the gum loss card: a run lost with film standing for long is told so first, in both languages, and only there', () => {
  const s = newRun(5, opts, 'gum'); s.prot = 60; for (const n of [5, 6, 7]) sim.act(s, { t: 'open', n, kind: 'rush' }); assert.ok(![5, 6, 7].some(n => sim.filmReach(SITES.gum, n, 0)), 'the test pools reach the first patch');
  for (let i = 0; i < 1500 * TPS && !done(s); i++) { if (s.phase === 'calm') sim.act(s, { t: 'call' }); step(s); }
  const r = result(s); assert.equal(r.lost, true); assert.ok(r.filmSecs > 60);
  const a = explain.advise(explain.sinceTry(r)); assert.equal(a[0].key, 'film_stood'); assert.ok(explain.doable(a[0], r));
  assert.ok(!explain.advise({ ...r, filmSecs: 10 }).some(x => x.key === 'film_stood')); assert.equal(result(newRun(5, opts, 'gut')).filmSecs, undefined, 'a place with no film reports film seconds');
  for (const l of ['en', 'tr']) assert.ok(tables[l].adv_film_stood?.includes('{n}'), `${l}.adv_film_stood`);
  // a second chance counts the film from where that try began
  const again = sim.retry(s); assert.equal(explain.sinceTry(result(again)).filmSecs, 0); assert.ok(result(again).filmSecs > 60);
});
line('h1. between places (0.4.0): the map card of a held place says how far it has recovered (by its marks), what was at stake and what is next, and what was met there; the card of the place to play names the marrow trade chosen, or says none is (the taps that open the guide and the marrow are walked in a browser, walks/round5.mjs E)', () => {
  const C3 = camp.fresh(); for (const id of ['gut', 'airway', 'skin']) camp.record(C3, { site: id, won: true, kept: 0.5, prot: 0, marks: { held: true, whole: id !== 'gut', third: id === 'skin' } });
  camp.see(C3, ['bac', 'vir', 'cap', 'breath', 'clu', 'help', 'knit']);
  const p = page(null, { store: { [camp.CAMPAIGN_KEY]: JSON.stringify(C3) } }), said = () => JSON.parse(JSON.stringify(p.run('mapSaid'))); p.fire('mapButton:click'); assert.equal(p.state().screen, 'map');
  assert.deepEqual(said(), { id: 'gum', heal: null, beats: null, prev: ['beat_skin_1', 'beat_skin_2'], supply: ['supplyLine'], how: true, met: [], trade: 'none' }, 'the place to play does not say that no marrow trade is chosen, or lacks the two lines of the place just held (fix round, cold play 6; mutation nomapbeat)');
  p.run("mapSel = 'gut'; mapLabels();"); assert.deepEqual(said(), { id: 'gut', heal: 'heal_1', beats: ['beat_gut_1', 'beat_gut_2'], prev: null, supply: [], how: true, met: ['bac', 'vir'], trade: null });
  p.run("mapSel = 'airway'; mapLabels();"); assert.equal(said().heal, 'heal_2'); assert.deepEqual(said().met, ['cap', 'breath']);
  p.run("mapSel = 'skin'; mapLabels();"); assert.equal(said().heal, 'heal_3'); assert.deepEqual(said().met, ['clu', 'help', 'knit']);
  // a trade chosen in the marrow is named on the card, with its numbers (the trd_ line)
  p.run("camp.toggleTrait(C, 'quick'); mapSel = 'gum'; mapLabels();"); assert.deepEqual(said().trade, ['quick']);
  // fix round (cold play 4): once a place is held its card no longer reads "sent by the place before" as news: one quiet line says what a replay starts with (mutation stalesent)
  p.run("mapSel = 'airway'; mapLabels();"); assert.deepEqual(said().supply, ['supplyReplay']); assert.equal(said().prev, null);
  p.run("camp.record(C, { site: 'gum', won: true, kept: 0.5, prot: 0, marks: { held: true, whole: false, third: false } }); mapSel = 'gum'; mapLabels();"); assert.deepEqual([said().supply, said().prev, said().how, said().beats], [['supplyReplay'], null, true, ['beat_gum_1', 'beat_gum_2']]);
  p.run("mapSel = 'eye'; mapLabels();"); assert.equal(said().how, false, 'the final place offers to send protein ahead');
  for (const l of ['en', 'tr']) { assert.ok(tables[l].supplyReplay.includes('{n}') && tables[l].supplyReplay.includes('{site}')); assert.notEqual(tables[l].beat_gum_2, tables[l].mapNext, `${l}: the gum's second line repeats the note under the list`); }
  // Back from a guide opened on the map returns to the map (known bad: guidemap)
  p.run("guideFrom = 'map'; show('guide');"); assert.equal(p.state().screen, 'guide'); p.fire('guideBack:click'); assert.equal(p.state().screen, 'map');
  for (const k of Object.keys(camp.MET)) { assert.ok(ORDER.includes(k)); for (const g of camp.MET[k]) assert.ok(camp.GUIDE.includes(g), `${g} is not a guide entry`); }
  assert.deepEqual(Object.keys(camp.MET), ORDER, 'a built place has no list of what was met there');
  for (const l of ['en', 'tr']) { for (const k of ['heal_1', 'heal_2', 'heal_3', 'metHere', 'traitNone', ...ORDER.flatMap(id => [`beat_${id}_1`, `beat_${id}_2`])]) assert.ok(tables[l][k], `${l}.${k} is missing`); assert.ok(tables[l].metHere.includes('{list}')); for (const tr of camp.TRAITS) assert.match(tables[l]['trd_' + tr], /\d/, `${l}.trd_${tr} names no number`); for (const id of ORDER) for (const n of [1, 2]) assert.ok(tables[l][`beat_${id}_${n}`].length <= 100, `${l}.beat_${id}_${n} is over 100 characters`); }
});

line('r6d. at the eye fork tears divert loose pathogens once and markers keep tagged ones on the original path', () => {
  const s = newRun(8, opts, 'eye'), { x, y, d } = SITES.eye.tear;
  for (const lane of [0, 1]) assert.deepEqual(at(lane, d, 'eye'), [x, y]);
  Object.assign(s, { phase: 'wave', wave: 1 });
  for (const [kind, lane] of [['bac', 0], ['bac', 0], ['bac', 1], ['fun', 0]]) spawnFoe(s, kind, lane, d - 0.1);
  s.foes[1].tag = s.tick + TPS;
  step(s);
  assert.deepEqual(s.foes.map(f => f.lane), [1, 0, 1, 0]);
  assert.equal(result(s).swept, 1);
  for (let seed = 1; seed <= 8; seed++) {
    const wave = newRun(seed, opts, 'eye'), first = explain.tearNeed(wave), groups = SITES.eye.waves[0];
    assert.ok(act(wave, { t: 'open', n: first.n, kind: first.kind }));
    while (wave.wave === 0 || (wave.phase === 'wave' && !done(wave))) step(wave);
    const total = groups.reduce((n, g) => n + g[1], 0), swept = result(wave).swept;
    assert.ok(swept > 0 && swept < total, `seed ${seed}: all bacteria followed the same route`);
  }
  assert.equal(s.ev.filter(e => e.e === 'tear').length, 1);
  s.foes[1].tag = 0;
  step(s);
  assert.equal(s.foes[1].lane, 0, 'the tagged foe crossed already');
  assert.equal(result(s).swept, 1);
  const saved = fromSave(toSave(s));
  for (let i = 0; i < 260; i++) { step(s); step(saved); }
  assert.deepEqual(toSave(saved), toSave(s));
  const end = fromSave(toSave(s)); end.phase = 'won';
  end.stats.swept = sim.TEARS.clear; assert.equal(marksOf(end).third, true);
  end.stats.swept++; assert.equal(marksOf(end).third, false);
  end.stats.swept = sim.TEARS.clear; end.stats.retries = 1; assert.equal(marksOf(end).third, false);
});

line('r6e. a four-place save opens the eye with its saved supply and shows the wave-one counter', () => {
  const old = camp.fresh();
  for (const id of ORDER.slice(0, 4)) camp.record(old, { site: id, won: true, kept: 0.5, prot: 10, marks: { held: true, whole: false, third: false } });
  assert.equal(camp.nextSite(camp.load(old)), 'eye');
  const p = page(null, { store: { [camp.CAMPAIGN_KEY]: JSON.stringify(old) } });
  p.fire('play:click'); p.run('hud()');
  const st = p.state();
  assert.equal(st.site, 'eye'); assert.equal(st.card.icon, 'tear');
  assert.equal(st.status, 'need_tears');
  assert.deepEqual(st.want, { n: 0, kind: 'mark', why: 'tears', first: true });
  assert.equal(p.run('s.prot'), SITES.eye.prot + 3);
  assert.equal(p.text('filmCount'), 'tearCount');
  assert.ok(camp.load(JSON.parse(p.data.get(camp.CAMPAIGN_KEY))).seen.tear);
  function savedTissue(start, seed) {
    const bare = start(seed, opts, 'eye'), sent = start(seed, { ...opts, sent: 2 }, 'eye');
    for (const a of [bare, sent]) assert.ok(act(a, { t: 'open', n: 0, kind: 'mark' }));
    assert.equal(sim.canOpen(bare, 2, 'rush'), false);
    assert.ok(act(sent, { t: 'open', n: 2, kind: 'rush' }));
    for (const a of [bare, sent]) while (!done(a) && (a.wave === 0 || a.phase === 'wave')) step(a);
    const gain = sent.vit - bare.vit;
    assert.ok(gain > 0, `seed ${seed}: the second pool did not prevent leaks`);
    sent.vit = SITES.eye.vit - 2; sent.prot = sim.mendCost(sent);
    assert.ok(act(sent, { t: 'mend', h: 0 }));
    assert.equal(sent.vit, SITES.eye.vit - 1);
    return gain;
  }
  assert.ok(savedTissue(sim.runFromSeed, 1) >= 4, 'the original Eye opener lost its second-pool advantage');
  // The first wave's jitter changes how many hits land. Compare the same 40 waves in both arms.
  let saved = 0;
  for (let seed = 1; seed <= 40; seed++) saved += savedTissue(newRun, seed);
  assert.ok(saved / 40 >= 4, `the early second pool saved only ${saved / 40} tissue on average`);
});

line('r6f. each opt-in challenge changes only its named rule', () => {
  const pair = site => [newRun(1, opts, site), newRun(1, { ...opts, wild: true }, site)];
  const [gut, wildGut] = pair('gut'), [air, wildAir] = pair('airway'), [skin, wildSkin] = pair('skin');
  assert.deepEqual(sim.wavesOf(wildGut)[0], sim.wavesOf(gut)[0]);
  const [type, count, lane, gap, off] = sim.wavesOf(gut)[1][0];
  assert.deepEqual(sim.wavesOf(wildGut)[1][0], [type, Math.ceil(count * 3.3), lane, gap / 3.3, off]);
  for (const s of [air, wildAir]) { spawnFoe(s, 'bac', 0, 1); step(s); }
  assert.equal(wildAir.foes[0].speed, air.foes[0].speed * 1.7);
  assert.equal(breathAt(wildAir), breathAt(air));
  assert.deepEqual(sim.wavesOf(wildSkin).slice(0, 2), sim.wavesOf(skin).slice(0, 2));
  assert.deepEqual(sim.wavesOf(wildSkin)[2].find(group => group[0] === 'clu'), ['clu', 3, 'a', 3.6, 3, 0.8 * 7]);
  const [, gum] = pair('gum');
  assert.equal(gum.films.length, 3); assert.equal(sim.filmDue(gum, 2), false);
  gum.prot = 30;
  for (const n of [3, 6]) act(gum, { t: 'open', n, kind: 'eat' });
  gum.wave = 6;
  assert.ok(sim.filmDue(gum, 2));
  gum.next = 1e9;
  sim.runFor(gum, sim.FILM.grow + 1);
  assert.equal(gum.films[2].up, true);
  const restored = fromSave(toSave(gum));
  const hint = explain.filmNeed(gum);
  assert.equal(hint?.film, 2);
  for (const s of [gum, restored]) {
    assert.ok(act(s, { t: 'open', n: hint.n, kind: hint.kind }));
    sim.runFor(s, sim.FILM.peel[0] + 1);
    assert.equal(s.films[2].up, false);
  }
  assert.deepEqual(toSave(gum), toSave(restored));
  assert.equal(explain.filmNeed(gum), null);
  assert.ok(fromSave(toSave(gum)));
  const old = toSave(gum); old.films.pop(); assert.equal(fromSave(old), null);
  const times = pair('eye').map(s => {
    s.prot = 30; act(s, { t: 'open', n: 0, kind: 'mark' });
    spawnFoe(s, 'bac', 0, 0);
    const f = s.foes[0]; s.puffs.push({ to: f.id, n: 0, x: f.x, y: f.y, life: TPS });
    step(s);
    return f.tag - s.tick;
  });
  assert.ok(times[0] > 0);
  assert.equal(times[1], times[0] / 4);
});

line('r6bchallengeold. a Gut challenge replay written by 0.4.0 cannot be resumed for a diamond', () => {
  const raw = R3('r40-gut-challenge'), old = JSON.parse(raw);
  assert.equal(old.wave, 8);
  assert.equal(testedSim.fromSave(old), null, 'the old challenge can still resume under different rules');
  const ordinary = testedSim.fromSave({ ...old, opts: {} });
  assert.ok(ordinary);
  drive(ordinary, 'sensible', 1500 * TPS);
  assert.equal(testedSim.result(ordinary).won, true, 'the old ordinary run cannot finish');
  const p = page(null, { store: { [RUN_KEY]: raw } });
  assert.equal(p.state().screen, 'menu');
  assert.equal(p.text('leftNote'), 'challengeRefused');
  assert.equal(p.data.get(RUN_KEY), raw);
});

line('r6bchallengeoverride. changing challenge rules or continuing a stamped run in an older build voids its checkpoint', () => {
  const { newRun, fromSave, toSave } = testedSim;
  const s = newRun(1, { wild: true }, 'gut');
  const current = toSave(s);
  assert.ok(fromSave(current), 'a current challenge could not resume');
  // Pre-split writer's proof for seed 1 and for the same state with a tagged seed.
  const old = toSave(testedSim.runFromSeed(1, { wild: true }));
  assert.equal(old.opts.ruleProof, 3424495772);
  assert.ok(fromSave(old));
  assert.equal(fromSave({ ...current, opts: { ...current.opts, ruleProof: 1843176756 } }), null);
  for (const opts of [{ noWild: 'gut' }, { noInflame: true }, { classic: true }, { supply: 99 }]) {
    assert.equal(fromSave({ ...current, opts: { ...current.opts, ...opts } }), null, `accepted ${JSON.stringify(opts)}`);
    assert.equal(fromSave(toSave(newRun(1, { wild: true, ...opts }, 'gut'))), null, `stamped ${JSON.stringify(opts)}`);
  }
  assert.equal(fromSave({ ...current, tick: current.tick + 50 }), null, 'old writer could advance a stamped save');
});

line('r6bchallengeveto. a loss in a challenge cannot retry even if it contains a usable checkpoint', () => {
  const { newRun, canRetry, retry, toSave } = testedSim;
  const s = newRun(1, { wild: true });
  s.cp = JSON.stringify(toSave(newRun(1)));
  s.phase = 'lost';
  assert.equal(canRetry(s), false);
  assert.equal(retry(s), null);
});

line('r6g. challenge runs resume on every site and their optional diamond can only add', () => {
  for (const id of ORDER) for (let seed = 1; seed <= 3; seed++) {
    const run = newRun(seed, { ...opts, wild: true }, id);
    drive(run, 'sensible', (30 + (seed * 43 + id.length * 11) % 170) * TPS);
    assert.ok(!done(run), `${id}/${seed}: cut should be mid-run`);
    const restored = fromSave(toSave(run));
    assert.ok(restored && sim.wildRun(restored));
    for (const s of [run, restored]) drive(s, 'sensible', 1500 * TPS);
    assert.deepEqual(toSave(restored), toSave(run), `${id}/${seed}`);
    assert.ok(done(run)); assert.equal(canRetry(run), false);
    assert.equal(marksOf(run).held, false);
    assert.equal(marksOf(run).wild, result(run).won);
  }
  const c = camp.fresh(), normal = { site: 'gut', won: true, kept: 0.7, prot: 30, marks: { held: true, whole: true, third: false } };
  const run = newRun(1, { wild: true }); run.phase = 'won';
  const wild = result(run);
  assert.deepEqual(camp.record(c, wild), []);
  assert.equal(camp.wildHeld(c, 'gut'), false);
  camp.record(c, normal);
  const before = camp.load(c);
  assert.deepEqual(camp.record(c, wild), ['wild']);
  assert.deepEqual(camp.record(c, wild), []);
  for (const loaded of [camp.load(c), camp.merge(c, before), camp.merge(before, c)]) {
    assert.equal(camp.wildHeld(loaded, 'gut'), true);
    assert.equal(camp.marksTotal(loaded), 2);
    assert.equal(camp.supplyFor(loaded, 'airway'), 2);
    assert.equal(camp.sentFor(loaded, 'airway'), 6);
    assert.equal(loaded.sites.gut.best, 0.7);
  }
});

line('r6h. the map starts challenges only on held sites and distinguishes resuming from replacing a regular run', () => {
  const c = camp.fresh();
  camp.record(c, { site: 'gut', won: true, kept: 0.7, prot: 5, marks: { held: true, whole: true, third: false } });
  const p = page(going('gut', 2), { store: { [camp.CAMPAIGN_KEY]: JSON.stringify(c) } });
  p.fire('mapButton:click');
  p.run("playSite('airway', $('testWild'), $('mapWarn'), true)");
  assert.equal(p.state().screen, 'map');
  assert.equal(p.state().wild, false);
  p.run("playSite('gut', $('testWild'), $('mapWarn'), true)");
  assert.equal(p.state().screen, 'map'); assert.equal(p.text('mapWarn'), 'endRun wildRule_gut wildSafe wildAsk');
  p.run("playSite('gut', $('testWild'), $('mapWarn'), true); hud()");
  assert.equal(p.state().wild, true);
  assert.equal(p.state().screen, 'play');
  assert.equal(p.text('capWave'), 'cap_wild');
  const resumed = page(null, { store: Object.fromEntries(p.data) });
  resumed.fire('play:click');
  assert.equal(resumed.state().wild, true);
  p.run("s.phase = 'won'; s.prot = 99; finish()");
  p.later();
  assert.equal(p.state().screen, 'end');
  assert.ok(!p.shown('endNext') && !p.shown('endRetry'));
  assert.equal(p.text('endTitle'), 'wildWon');
  const loaded = camp.load(JSON.parse(p.data.get(camp.CAMPAIGN_KEY)));
  assert.equal(camp.wildHeld(loaded, 'gut'), true);
  assert.equal(camp.marksTotal(loaded), 2);
  assert.equal(camp.sentFor(loaded, 'airway'), 1);
  assert.ok(p.recs.some(e => e[0] === 'event' && e[1] === 'mark' && e[2].mark === 'wild'));
  assert.ok(!p.recs.some(e => e[0] === 'event' && e[1] === 'sent'));
  p.fire('endAgain:click'); assert.equal(p.state().screen, 'end');
  p.fire('endAgain:click'); assert.equal(p.state().wild, true); assert.equal(p.state().screen, 'play');
});

line('r6i. the map begins Mira’s day and the fifth ordinary hold closes it with the earned campaign total', () => {
  const blank = page(null);
  blank.run("$('siteCard').replaceChildren = (...items) => { $('beats').textContent = items.map(item => item.textContent).join(' '); };");
  blank.fire('mapButton:click');
  assert.match(blank.text('beats'), /campaignStart/);
  const c = camp.fresh();
  for (const id of ORDER.slice(0, 4)) camp.record(c, { site: id, won: true, kept: 0.6, prot: 0, marks: { held: true, whole: id === 'gum', third: false } });
  const old = JSON.stringify(c);
  const complete = (id, won, wild = false) => {
    const p = page(going(id), { store: { [camp.CAMPAIGN_KEY]: old } });
    p.fire('play:click');
    p.run(`t = (key, data) => key === 'campaignResult' ? JSON.stringify(data) : key;
      s.opts.wild = ${wild}; s.phase = '${won ? 'won' : 'lost'}'; s.vit = ${won ? 1 : 0}; s.stats.swept = 30; finish();`);
    p.later();
    return p;
  };
  assert.notEqual(complete('gum', true).text('endStory'), 'campaignEnd');
  assert.notEqual(complete('eye', false).text('endStory'), 'campaignEnd');
  assert.notEqual(complete('eye', true, true).text('endStory'), 'campaignEnd');
  const p = complete('eye', true);
  assert.equal(p.text('endStory'), 'campaignEnd');
  assert.deepEqual(JSON.parse(p.text('endSub')), { places: 5, n: 6, of: 15 });
  for (const l of ['en', 'tr']) assert.ok(['{places}', '{n}', '{of}'].every(token => tables[l].campaignResult.includes(token)));
});

line('r6j. the tip names a ring only when the preview actually draws it for that pathogen', () => {
  const p = page(going('airway', 1)); p.fire('play:click');
  p.run(`art.coming = (...args) => { $('previewKind').textContent = args[4]; };
    s.phase = 'calm'; s.wave = 1; s.next = s.tick + 500; s.foes.length = 0; s.queue.length = 0;
    wantAt = -99; draw(0); hud();`);
  assert.equal(p.text('previewKind'), 'cap');
  assert.equal(p.text('statusLine'), 'need_foe');
  p.run(`s.phase = 'wave'; s.wave = 2; spawnFoe(s, 'cap', 0, 1);
    $('previewKind').textContent = ''; wantAt = -99; draw(0); hud();`);
  assert.equal(p.text('previewKind'), '');
  assert.equal(p.text('statusLine'), 'need_foe_live');
  for (const l of ['en', 'tr']) for (const k of ['need_foe_live', 'need_foe_edge_live']) {
    assert.ok(tables[l][k].includes('{foe}') && tables[l][k].includes('{kind}'));
    assert.doesNotMatch(tables[l][k], /ringed above|yukarıda halkalı/);
  }
});

line('r6k. the knee forecasts clusters while there is a durable spot and time for a third pool', () => {
  const s = newRun(1, opts, 'skin'); s.prot = 40;
  assert.ok(act(s, { t: 'open', n: SITES.skin.crossing[1], kind: 'rush' }));
  assert.notEqual(explain.need(s)?.why, 'clu');
  assert.ok(act(s, { t: 'open', n: 0, kind: 'mark' }));
  const tip = explain.need(s);
  assert.equal(tip?.why, 'clu'); assert.equal(tip.kind, 'eat'); assert.equal(tip.later, true);
  assert.ok(explain.nearLane('skin', 1, ...SITES.skin.niches[tip.n]) <= RANGE[0] - 14);
});

const coldStore = () => {
  const c = camp.fresh();
  camp.record(c, { site: 'gut', won: true, kept: 0.7, prot: 0, marks: { held: true, whole: true, third: false } });
  return { [camp.CAMPAIGN_KEY]: JSON.stringify(c) };
};
const fullPage = (id = 'airway', grow = 2) => {
  const p = page(going(id)); p.fire('play:click');
  p.run(`s.prot = 999; for (let n = 0; n < s.pools.length; n++) {
    if (!s.pools[n]) act(s, { t: 'open', n, kind: 'rush' });
    for (let g = 0; g < ${grow}; g++) act(s, { t: 'grow', n });
  } s.ev.length = 0; hud();`);
  return p;
};
line('r6cold1. a fresh challenge names the rule and protects normal marks before starting, then shows a loss after reload', () => {
  const p = page(null, { store: coldStore() });
  p.fire('mapButton:click');
  const start = "playSite('gut', $('testWild'), $('mapWarn'), true)";
  p.run(start);
  assert.equal(p.state().screen, 'map', 'a single tap started a challenge');
  assert.match(p.text('mapWarn'), /wildRule_gut.*wildSafe/);
  p.run(start);
  assert.equal(p.state().wild, true);
  p.run("s.wave = 6; s.phase = 'lost'; s.vit = 0; finish()"); p.later();
  p.fire('endAgain:click'); assert.equal(p.state().screen, 'end');
  assert.match(p.text('retryNote'), /wildRule_gut.*wildSafe/);
  const reload = page(null, { store: Object.fromEntries(p.data) });
  reload.run("t = (key, data) => key === 'wildTried' ? JSON.stringify(data) : key;");
  reload.run("mapSel = 'gut';"); reload.fire('mapButton:click');
  assert.deepEqual(JSON.parse(reload.text('wildHistory')), { n: 6, of: 8 });
  assert.equal(reload.state().marks, 2);
  const otherTab = page(null, { store: coldStore() });
  otherTab.fire('mapButton:click'); otherTab.run(start);
  const latest = JSON.stringify(toSave(going('airway')));
  otherTab.data.set(RUN_KEY, latest);
  otherTab.run(start);
  assert.equal(otherTab.state().screen, 'map', 'a newly saved run was replaced without being named');
  assert.match(otherTab.text('mapWarn'), /^endRun /);
  assert.equal(otherTab.data.get(RUN_KEY), latest);
});
line('r6cold2. Guard stays available with a Signal pool selected, explains eligibility separately from Mend, and reports savings', () => {
  const p = fullPage();
  p.fire('keydown', { key: '1' }); p.run('hud()');
  assert.ok(p.shown('p_signal') && p.shown('guard'), 'selecting Signal hid Guard');
  p.run("t = (key, data) => key + JSON.stringify(data); lastHud = ''; hud()");
  assert.equal(p.text('guardDetail'), 'guardTrayDetail{"n":14}');
  for (const l of ['en', 'tr']) {
    const words = tables[l];
    assert.ok(!words.guardTrayDetail.includes(words.mend));
    for (const k of ['mendHint', 'tellMend', 'tellMendScar', 'i_mend', 'i_mend_scar', 'i_mend_scar0']) {
      assert.ok(words[k].includes(words.mend), `${l}.${k} must name the Mend button`);
    }
  }
  assert.match(p.run("$('guard').getAttribute('aria-label')"), /guardDetail\{"n":14\}/);
  p.run("t = key => key; handle({ e: 'guardExpired' });"); assert.equal(p.text('guardNotice'), 'guardExpired');
  p.run("handle({ e: 'guarded', x: 10, k: 'bac' }); handle({ e: 'leak' });"); assert.equal(p.text('guardNotice'), 'guardSaved');
  p.run("s.stats.guardSaved = 2; s.phase = 'lost'; endCard(result(s))");
  assert.match(p.text('endSub'), /guardSummary/);
  p.run("s.phase = 'won'; endCard(result(s))"); assert.match(p.text('endSub'), /guardSummary/);
  const q = fullPage('skin', 1);
  assert.ok(q.shown('guard')); assert.equal(q.text('guardLabel'), 'guardLocked');
});
line('r6cold3. the active Guard, tissue and film strings fit fixed phone budgets in both languages', () => {
  const parts = { guardOn: 15, cap_tissue_burn: 20, filmCount: 23 };
  for (const l of ['en', 'tr']) for (const [key, budget] of Object.entries(parts)) {
    const expanded = tables[l][key].replaceAll('{n}', key === 'guardOn' ? '14' : '32').replaceAll('{a}', '500').replaceAll('{b}', key === 'filmCount' ? '30' : '32.54');
    assert.ok(expanded.length <= budget, `${l} ${expanded} exceeds ${budget} characters`);
  }
  const p = fullPage('gum'); assert.ok(p.shown('filmCount'));
  p.fire('keydown', { key: '1' }); p.run('hud()');
  assert.ok(p.shown('filmCount') && !p.shown('status'), 'film count disappears with the status row');
});
line('r6cold4. the per-Signal price agrees in the tray and hold card; the header and end label actual total burned', () => {
  const p = fullPage();
  p.run("t = (k, o) => JSON.stringify([k, o]); s.stats.burned = 0.108; s.stats.signals = 1; sel = 0; lastHud = ''; hud(); hold = { n: 0 };");
  assert.equal(JSON.parse(p.text('signalHold'))[1].n, '0.54');
  assert.equal(JSON.parse(JSON.parse(p.state().card.text)[1].burn)[1].c, '0.54');
  assert.equal(JSON.parse(p.text('capTissue'))[1].b, '0.11');
  p.run(`$('results').replaceChildren = (...rows) => {
    const row = rows.find(e => e.className === 'r_signalsRow' && e.textContent.includes('signalsCost'));
    $('actualSignal').textContent = row?.textContent;
  }; s.phase = 'won'; endCard(result(s));`);
  assert.equal(JSON.parse(p.text('actualSignal'))[1].b, '0.11');
  for (const l of ['en', 'tr']) {
    assert.match(tables[l].sigBurn, /up to|kadar/);
    assert.match(tables[l].signalCostWord, /up to|kadar/);
    assert.match(tables[l].signalsRow, /burned|yaktığı/);
  }
});
line('r6cold5. the map explains mending and a first Call tap makes the pending second tap visible', () => {
  for (const l of ['en', 'tr']) assert.match(tables[l].heal_2, /recover|toparlan/);
  const p = fullPage();
  p.run("s.phase = 'calm'; s.next = s.tick + 14 * TPS; hud()"); p.time(3000);
  const raw = p.state().prot;
  p.fire('status:click');
  assert.equal(p.text('callAction'), 'callSure');
  assert.equal(p.run("$('status').getAttribute('data-pending')"), 'true');
  assert.equal(p.state().prot, raw); p.fire('status:click');
  assert.ok(p.state().prot > raw);
});
line('r6cold6. a full board offers the same crowd Signal, direct Mend and paid calm Call the bots can find', () => {
  const p = fullPage('gut');
  p.run(`s.wave = 7; s.vit -= 3; s.foes.length = 0;
    for (let i = 0; i < 5; i++) { spawnFoe(s, 'bac', 0, 0); Object.assign(s.foes.at(-1), {x:s.pools[0].x, y:s.pools[0].y}); }
    lastHud = ''; hud();`);
  assert.ok(p.shown('quickSignal') && p.shown('p_mend'));
  p.fire('quickSignal:click'); p.run('hud()');
  assert.equal(p.state().sel, 0); assert.ok(p.shown('p_signal'));
  p.run("sel = null; s.phase = 'calm'; s.foes.length = 0; s.next = s.tick + 14 * TPS; lastHud = ''; hud()");
  assert.ok(p.shown('callAction'), 'the Mend or bank hint concealed Call');
  assert.equal(p.text('callAction'), 'callButton');
  p.fire('p_mend:click'); assert.equal(p.run('s.stats.mends'), 1);
});
line('r6coldtap. a cell answers with a pool selected, Mend explains a shortfall, and Change holds fixed slots', () => {
  const p = fullPage('gum');
  const { ox, oy } = p.state().view, [x, y] = SITES.gum.hosts[0];
  p.fire('keydown', { key: '1' });
  p.fire('c:pointerdown', { clientX: ox + x, clientY: oy + y, pointerId: 1, preventDefault: noop });
  assert.equal(p.state().inspect, 'host');
  p.run("s.prot = 0; s.vit -= 3; lastHud = ''; hud()");
  p.fire('p_mend:click'); assert.equal(p.text('toast'), 'short');
  p.run("s.prot = 999; sel = 0; pending = {t:'change'}; hud()");
  const k = p.state().pools[0].kind;
  assert.ok(p.shown('p_' + k), 'the selected kind collapses its slot in Change');
  assert.equal(p.run("$('p_' + s.pools[0].kind).disabled"), true);
});
line('r6coldcopy. reports name scarring as tissue, mark the earlier scene, and use a protein icon for Sell', () => {
  for (const l of ['en', 'tr']) {
    assert.match(tables[l].whyScar, /tissue|doku/);
    assert.ok(tables[l].earlierScene.includes('{site}'));
  }
  const html = coldFile('index.html');
  assert.match(html, /id="sellProtein"/);
  assert.match(html, /id="endNav"[^]*?id="endMap"[^]*?id="endMenu"[^]*?id="results"/);
});
line('r6coldlayout. a short opening card reserves field space and the map keeps a body drawing', () => {
  const p = page(null); p.fire('play:click');
  p.run(`innerWidth = 320; innerHeight = 568; resize();
    $('card').getBoundingClientRect = () => ({ height: 122, bottom: 176, right: 312, left: 8 });
    hud();`);
  assert.ok(p.state().view.oy >= 180, 'the opening card covers the field');
  const css = coldFile('style.css');
  assert.match(css, /#bodyMap\s*\{\s*display: block; width: 108px/);
  assert.match(css, /#menu > div\s*\{\s*max-width: 42em/);
  assert.match(css, /\.siteCard \.small:not\(\.supply\):not\(\.lock\):not\(\.warn\)/);
});
line('r6eventarchive. a storage event preserves unreadable bytes even after another tab repairs the active save', () => {
  const p = page(null, { store: coldStore() });
  p.fire('storage', { key: camp.CAMPAIGN_KEY, newValue: 'bad json that only the event still has' });
  const backups = [...p.data].filter(([key]) => key.startsWith(camp.UNREADABLE));
  assert.deepEqual(backups.map(([, raw]) => raw), ['bad json that only the event still has']);
  assert.equal(p.state().marks, 2);
});
line('r6coldeye. the Eye preview and gap inspector label exact counts as a start-now forecast', () => {
  const p = page(going('eye')); p.fire('play:click');
  p.run(`s.phase = 'calm'; s.wave = 1;
    art.coming = (...args) => { $('forecast').textContent = args[6]; }; draw(0);
    look(SITES.eye.lanes[0][0][0], V.oy + 6);`);
  assert.equal(p.text('forecast'), 'ifCalledNow');
  assert.equal(p.run('inspect.card.chipLabel'), 'ifCalledNow');
  assert.equal(p.run('JSON.stringify(inspect.card.chips)'), p.run('JSON.stringify(nextByLane(s).filter(e => e.lane === 0))'));
  p.run("s.phase = 'wave'");
  assert.equal(p.run('cardNow().chips'), null, 'the gap still forecasts a wave that began while the card was open');
});

line('r6cfoespeed. restored foes and arrivals move, and dropping immobile foes lets the wave end', () => {
  const { fromSave, fromOldSave, newRun, spawnFoe, step, toSave, TPS } = testedSim;
  for (const classic of [false, true]) {
    const s = newRun(2, classic ? { classic: true } : {}, classic ? 'gut' : 'eye');
    Object.assign(s, { tick: 20, phase: 'wave', wave: 1 });
    spawnFoe(s, 'bac', 0, 150);
    const good = toSave(s);
    for (const speed of [0, -1, Number.MIN_VALUE, NaN, Infinity, null, '22']) {
      good.foes.push({ ...good.foes[0], id: s.id++, speed });
      good.queue.push({ at: 21, k: 'bac', lane: 0, hp: 3, speed });
    }
    const back = classic ? fromOldSave({ ...good, v: 1 }) : fromSave(good);
    assert.deepEqual(back.foes, [good.foes[0]], 'an immobile foe survived');
    assert.deepEqual(back.queue, [], 'an immobile arrival survived');
    for (let i = 0; i < 100 * TPS && back.phase === 'wave'; i++) step(back);
    assert.equal(back.phase, 'calm', 'the restored wave stalled');
  }
});

line('r6cfoeholder. restored grips belong to the Eater targeting that foe', () => {
  const { act, fromSave, newRun, spawnFoe, step, toSave } = testedSim;
  const s = newRun(2, {}, 'eye');
  s.prot = 40;
  assert.ok(act(s, { t: 'open', n: 0, kind: 'eat' }));
  assert.ok(act(s, { t: 'open', n: 1, kind: 'rush' }));
  Object.assign(s, { phase: 'wave', wave: 1 });
  s.queue.push({ at: 1000, k: 'bac', lane: 0, hp: 30, speed: 22 });
  spawnFoe(s, 'bac', 0, 205);
  const eater = s.cells.find(c => c.kind === 'eat');
  const rusher = s.cells.find(c => c.kind === 'rush');
  for (let i = 0; i < 40 && !s.foes[0].held; i++) step(s);
  assert.equal(s.foes[0].held, eater.id, 'setup never grasped a foe');
  const good = toSave(s);
  for (const held of [-1, 1.5, rusher.id, eater.id, 1000, null, '0']) {
    good.foes.push({ ...good.foes[0], id: s.id++, held });
  }
  good.foes.push({ ...good.foes[0], id: s.id++, held: 0 });
  const back = fromSave(good);
  assert.deepEqual(back.foes, [good.foes[0], good.foes.at(-1)], 'an invalid grip survived or a genuine foe was dropped');
  const stuck = toSave(s);
  Object.assign(stuck.foes[0], { hp: Number.MAX_VALUE, max: Number.MAX_VALUE });
  stuck.queue[0].at = Number.MAX_VALUE;
  const salvaged = fromSave(stuck);
  assert.deepEqual([salvaged.foes.length, salvaged.queue.length], [0, 0], 'a foe that cannot die or arrive was retained');
  step(salvaged);
  assert.equal(salvaged.phase, 'calm');
  const distant = toSave(s);
  distant.cells.find(c => c.id === eater.id).x = 1e308;
  assert.deepEqual(fromSave(distant).foes, [], 'an Eater outside grip range held a foe in place');
});

line('r6cguardhistory. restored Guard credit stays inside the run’s eligible paid history', () => {
  const { act, fromSave, GUARD, laneLength, newRun, result, spawnFoe, step, toSave, TPS } = testedSim;
  const s = newRun(3, {}, 'airway');
  Object.assign(s, { tick: 600, wave: 1 });
  s.stats.waveAt.push(300);
  s.stats.guardSaved = 1;
  assert.equal(result(fromSave(toSave(s))).guardSaved, 0, 'first calm credited Guard without a fully grown board');
  s.guard = { at: s.tick - 1, used: true };
  assert.equal(result(fromSave(toSave(s))).guardSaved, 0, 'a fake Guard passed without opening or growing a pool');
  delete s.guard;
  delete s.stats.guardSaved;
  s.prot = 999;
  for (let n = 0; n < s.pools.length; n++) {
    assert.ok(act(s, { t: 'open', n, kind: 'rush' }));
    assert.ok(act(s, { t: 'grow', n }));
    assert.ok(act(s, { t: 'grow', n }));
  }
  s.phase = 'wave';
  s.queue.push({ at: 2000, k: 'bac', lane: 0, hp: 30, speed: 22 });
  assert.ok(act(s, { t: 'guard' }));
  const unused = toSave(s);
  unused.stats.guardSaved = 1;
  assert.equal(result(fromSave(unused)).guardSaved, 0, 'the first unused Guard earned credit');
  spawnFoe(s, 'bac', 0, laneLength(0, 'airway'));
  step(s);
  const one = toSave(s);
  assert.equal(result(fromSave(one)).guardSaved, 1, 'a real block lost credit');
  s.tick += GUARD.cooldown * TPS;
  assert.ok(act(s, { t: 'guard' }));
  const replacement = toSave(s);
  replacement.stats.guardSaved = 3;
  assert.equal(result(fromSave(replacement)).guardSaved, 1, 'an unused replacement erased or manufactured credit');
  replacement.guard.used = true;
  replacement.stats.spent -= GUARD.cost;
  assert.equal(result(fromSave(replacement)).guardSaved, 1, 'an unpaid replacement earned credit');
});

line('r6ccallhistory. only a paid calm Call on a legacy retry keeps the earlier bonus', () => {
  const { act, fromSave, newRun, retry, step, toSave, TPS } = testedSim;
  const s = newRun(5);
  Object.assign(s, { tick: 600, wave: 1, prot: 0, next: 600 + 14 * TPS });
  s.stats.waveAt.push(300);
  s.stats.legacyPaidCall = 1;
  const forged = fromSave(toSave(s));
  assert.ok(act(forged, { t: 'call' }));
  assert.equal(forged.prot, 3, 'a run with no Calls lost its bonus');
  s.stats.called = 1;
  const unrelated = fromSave(toSave(s));
  assert.ok(act(unrelated, { t: 'call' }));
  assert.equal(unrelated.prot, 3, 'an ordinary Call count was treated as a paid retry');
  delete s.stats.legacyPaidCall;
  s.next = s.tick - 1;
  s.prot = 3;
  const old = retry({ ...s, phase: 'lost', cp: JSON.stringify(toSave(s)) });
  const back = fromSave(toSave(old));
  assert.ok(act(back, { t: 'call' }));
  assert.equal(back.prot, 3, 'the paid retry earned a second bonus after reload');
  step(back);
  const twice = retry({ ...back, phase: 'lost' });
  assert.ok(act(twice, { t: 'call' }));
  assert.equal(twice.prot, 3, 'calling from the same retry checkpoint paid again');
});


line('r6cguardroom. the Guard slot reserves room from the start and keeps it when Guard unlocks', () => {
  const fresh = page(null); fresh.fire('play:click'); fresh.run('hud()');
  assert.ok(fresh.shown('guardSlot'), 'the tray reserves no Guard room at run start');
  const p = page(going('airway')); p.fire('play:click');
  p.run(`s.prot = 999; for (let n = 0; n < s.pools.length; n++) {
    if (n === 1) continue;
    if (!s.pools[n]) act(s, { t: 'open', n, kind: 'rush' });
    act(s, { t: 'grow', n }); act(s, { t: 'grow', n });
  } choose(0); hud();`);
  assert.ok(p.shown('guardSlot') && !p.shown('guard') && p.shown('p_grow'));
  p.run("act(s, { t: 'open', n: 1, kind: 'rush' }); hud();");
  assert.ok(p.shown('guardSlot') && p.shown('guard') && p.shown('p_grow'));
  assert.equal(p.run("$('guard').disabled"), true);
  p.run("act(s, { t: 'grow', n: 1 }); act(s, { t: 'grow', n: 1 }); hud();");
  assert.ok(p.shown('guardSlot') && p.shown('guard') && p.shown('p_grow'));
  assert.equal(p.run("$('guard').disabled"), false);
  assert.match(coldFile('index.html'), /<div id="guardSlot"[^>]*><button id="guard"[^>]*>.*?<\/button><\/div>/);
  assert.match(coldFile('style.css'), /#guardSlot\s*\{[^}]*flex:\s*none;[^}]*width:[^;]+;[^}]*height:[^;]+;/);
});

line('r6csignal. the tutorial and paid Signal button state the same maximum tissue cost', () => {
  for (const [locale, cost] of [['en', 'up to 0.54 tissue'], ['tr', '0,54 dokuya kadar']]) {
    const p = page(newRun(1, { teach: true }), { conf: { training: 'auto' } });
    p.run(`lang = () => '${locale}'; const localeWords = ${JSON.stringify(tables[locale])};
      t = (key, words) => (localeWords[key] ?? key).replace(/\\{(\\w+)\\}/g, (token, name) => words?.[name] ?? token);
      $('play').click(); s.prot = 40; s.wave = SITES.gut.signalFrom; s.phase = 'wave';
      act(s, { t: 'open', n: 0, kind: 'rush' }); const q = s.pools[0];
      for (let i = 0; i < 2; i++) {
        spawnFoe(s, 'bac', 0, 0);
        Object.assign(s.foes.at(-1), { x: q.x, y: q.y });
      }`);
    assert.ok(p.state().card.text.includes(cost), `${locale}: the lesson omits the maximum cost`);
    p.run("s.stats.signals = 1; sel = 0; lastHud = ''; hud()");
    assert.ok(p.text('signalHold').includes(cost), `${locale}: the button omits the maximum cost`);
  }
});

line('r6cmended. the Airway loss card counts a Mend even when its tissue did not come back', () => {
  for (const [mend, settled, expected] of [[false, false, ''], [true, false, 'mendedOf{"n":"0","m":1}'], [true, true, 'mendedOf{"n":"1","m":1}']]) {
    const p = fullPage('airway');
    p.run(`t = (key, words) => key === 'mendedOf' ? key + JSON.stringify(words) : key;
      $('results').replaceChildren = (...rows) => {
        $('mendedActual').textContent = rows.find(e => e.className === 'r_mendedRow' && e.textContent !== 'mendedRow')?.textContent ?? '';
      };
      s.wave = 4; s.phase = '${settled ? 'calm' : 'wave'}'; s.vit -= 3;
      if (${mend} && !act(s, { t: 'mend', h: 0 })) throw new Error('Mend was refused');`);
    lose(p);
    assert.equal(p.state().result.lost, true);
    assert.equal(p.text('mendedActual'), expected);
  }
});

line('r6ccall. a visible send-ahead confirmation still accepts the second tap until the next redraw', () => {
  const p = fullPage('airway');
  p.run("s.wave = 4; s.phase = 'wave'; s.queue.length = 0; s.foes.length = 0; spawnFoe(s, 'bac', 0, 0); lastHud = ''; hud()");
  p.time(1000);
  p.fire('status:click');
  assert.equal(p.text('callAction'), 'callSure');
  const before = p.state().prot;
  p.time(5200);
  // An input event can arrive after the deadline and before the next rendered frame.
  assert.equal(p.text('callAction'), 'callSure');
  p.fire('status:click');
  assert.equal(p.state().prot, before + sim.PILE, 'the displayed second tap silently re-armed the call');
});

// ---------------------------------------------------------------- round 8 (0.6.1): Shield unlock rule, idle, nudge
const t8 = testedSim;
const boardOf = (rule, lv, filled = 8) => { const s = t8.newRun(5, rule ? { shield: rule } : {}, 'gut'); s.prot = 999; for (let n = 0; n < filled; n++) { t8.act(s, { t: 'open', n, kind: 'rush' }); for (let g = 0; g < lv; g++) t8.act(s, { t: 'grow', n }); } s.ev.length = 0; return s; };
const toWave = (s, w) => { while (s.wave < w && !t8.done(s)) t8.step(s); s.ev.length = 0; s.prot = 50; return s; };
line('r8a. the Shield unlock rule: full (and every run without the field) needs every spot fully grown; one needs one pool; wave needs wave 3', () => {
  assert.deepEqual(t8.SHIELD_RULES, ['full', 'one', 'wave']);
  for (const rule of [undefined, 'full']) {
    assert.equal(t8.guardReady(toWave(boardOf(rule, 2, 7), 1)), false, `${rule}: 7 of 8 fully grown unlocked it`);
    assert.equal(t8.guardReady(toWave(boardOf(rule, 2), 1)), true, `${rule}: a full grown board stayed locked`);
  }
  const one = toWave(boardOf('one', 1), 1); assert.equal(t8.guardReady(one), false, 'one: no pool fully grown, yet unlocked');
  t8.act(one, { t: 'grow', n: 0 }); assert.equal(t8.guardReady(one), true, 'one: a fully grown pool left it locked');
  const wave = boardOf('wave', 0, 1); toWave(wave, 2); assert.equal(t8.guardReady(wave), false, 'wave: open in wave 2');
  toWave(wave, 3); assert.equal(t8.guardReady(wave), true, 'wave: locked in wave 3');
  assert.equal(t8.canGuard(wave), true); assert.equal(t8.act(wave, { t: 'guard' }), true, 'wave: the Shield could not be bought');
});
line('r8b. the rule is stored with the run: saves keep it, older saves read as full, a challenge with a rule loads and a junk rule does not', () => {
  const s = toWave(boardOf('one', 2, 1), 1), back = t8.fromSave(JSON.parse(JSON.stringify(t8.toSave(s))));
  assert.equal(t8.shieldRule(back), 'one'); assert.equal(t8.guardReady(back), true);
  const old = t8.toSave(toWave(boardOf(undefined, 2, 1), 1)); assert.equal(t8.shieldRule(t8.fromSave(JSON.parse(JSON.stringify(old)))), 'full');
  const wild = t8.newRun(2, { wild: true, shield: 'wave' }, 'gut');
  assert.ok(t8.fromSave(JSON.parse(JSON.stringify(t8.toSave(wild)))), 'a challenge run with a Shield rule did not load');
  const junk = JSON.parse(JSON.stringify(t8.toSave(t8.newRun(2, { wild: true, shield: 'never' }, 'gut'))));
  assert.equal(t8.fromSave(junk), null, 'a challenge run with an unknown Shield rule loaded');
});
line('r8c. the nudge lights one empty spot after 15 s without an action, only with protein for a pool, never with every spot taken', () => {
  const s = toWave(boardOf('full', 2, 7), 1);
  assert.equal(explain.nudgeSpot(s, explain.NUDGE.after - 1), null, 'lit before the quiet stretch');
  assert.equal(explain.nudgeSpot(s, explain.NUDGE.after), 7, 'the one empty spot was not lit');
  s.prot = Math.min(...SITES.gut.kinds.map(k => COST[k])) - 1; assert.equal(explain.nudgeSpot(s, 60), null, 'lit without protein for a pool');
  assert.equal(explain.nudgeSpot(toWave(boardOf('full', 2), 1), 60), null, 'lit with every spot taken');
  assert.equal(explain.nudgeSpot(boardOf('full', 2, 7), 60), null, 'lit before the first wave');
});
const quietPage = conf => {
  const p = page(null, { conf: { story: 'off', training: 'off', ...conf } }); p.fire('play:click');
  p.run(`s.prot = 999; for (let n = 0; n < 7; n++) { act(s, { t: 'open', n, kind: 'rush' }); act(s, { t: 'grow', n }); act(s, { t: 'grow', n }); } for (const e of s.ev) handle(e); s.ev.length = 0;
    while (s.wave < 1) { step(s); s.ev.length = 0; } s.prot = 20; for (let i = 0; i < 16 * TPS && !done(s); i++) { step(s); s.ev.length = 0; s.prot = 20; idleTick(); } lastHud = ''; hud();`);
  return p;
};
line('r8d. the page: a new run takes the Shield setting; the nudge lights the empty spot and says so, and the run record holds the rule and the idle measure', () => {
  const on = quietPage({ shield: 'wave', nudge: 'on' });
  assert.equal(on.run('s.opts.shield'), 'wave', 'the new run did not take the setting');
  assert.equal(on.run('nudgeNow'), 7, 'the nudge did not light the empty spot');
  assert.equal(on.text('statusLine'), 'nudgeSay');
  assert.ok(on.recs.some(r => r[0] === 'event' && r[1] === 'nudge'), 'no nudge event in the record');
  assert.equal(on.recs.find(r => r[0] === 'start').at(-1).shieldRule, 'wave');
  lose(on); const end = on.recs.find(r => r[0] === 'end').at(-1);
  assert.equal(end.shieldRule, 'wave'); assert.ok(end.idleEmpty >= 15 && end.idleQuiet >= 15 && end.nudges >= 1, `idle measure ${JSON.stringify([end.idleEmpty, end.idleQuiet, end.nudges])}`);
  const off = quietPage({ shield: 'one', nudge: 'off' });
  assert.equal(off.run('nudgeNow'), null, 'the nudge lit with the setting off');
  assert.notEqual(off.text('statusLine'), 'nudgeSay');
});
line('r8e. the page: the Shield button shows and unlocks by the run\'s own rule', () => {
  const one = quietPage({ shield: 'one', nudge: 'off' });
  assert.equal(one.shown('guard'), true, 'one: the Shield is hidden'); assert.equal(one.run("$('guard').disabled"), false, 'one: unlocked Shield is disabled');
  const full = quietPage({ shield: 'full', nudge: 'off' });
  assert.equal(full.shown('guard'), false, 'full: the Shield shows with a spot empty');
  const wave = page(null, { conf: { story: 'off', training: 'off', shield: 'wave' } }); wave.fire('play:click');
  wave.run('s.prot = 99; act(s, { t: "open", n: 0, kind: "rush" }); s.ev.length = 0; while (s.wave < 1) { step(s); s.ev.length = 0; } lastHud = ""; hud();');
  assert.equal(wave.shown('guard'), true, 'wave: the locked Shield is hidden in wave 1'); assert.equal(wave.run("$('guard').disabled"), true);
  assert.equal(wave.text('guardDetail'), 'guardWave');
});

console.log(`\n${passed} passed, ${failed} failed${mutate ? ` (mutation: ${mutate})` : ''}`);
process.exit(failed ? 1 : 0);
