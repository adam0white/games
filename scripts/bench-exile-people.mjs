import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { encodeBody, decodeBody, MAX_BODY } from '../experiments/kit/account-sync.js';
import { addPlayer, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { exportFile, importFile } from '../experiments/exile/frontier/archive.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { CAST } from '../experiments/exile/frontier/story/people.js';
import { distance, geography } from '../experiments/exile/frontier/valley.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { build } from '../experiments/exile/hf/people-build-check.mjs';

const { values } = parseArgs({ options: { worker: { type: 'boolean' }, workshops: { type: 'boolean' }, days: { type: 'string' }, frames: { type: 'string' } } });
const days = Number(values.days ?? 0);
assert([0, 4, 16, 64].includes(days), 'Pass --days 4, --days 16 or --days 64 for three solo households and their backups');
const bytes = x => Buffer.byteLength(JSON.stringify(x));
const fmt = n => +n.toFixed(2);
const report = row => console.log(JSON.stringify(row));
const code = await build(`
  export * from './people-run-check.mjs';
  export * from './people-events-check.mjs';
  export * from './people-posts.js';
  export * from './people-case-check.mjs';
  export { refreshRoad } from './people-roads.js';
  export { time } from './people-cast.js';
`);
const dir = await mkdtemp(join(tmpdir(), 'exile-posts-'));
let trial;
try {
  await writeFile(join(dir, 'trial.mjs'), code);
  trial = await import(join(dir, 'trial.mjs'));
} finally {
  await rm(dir, { recursive: true, force: true });
}
const { open, start, race, play, advance, act, frame, recording, save, load, read, trimRun, exportRun, verify } = trial;

function measure(details = true) {
  const decisions = {}, work = {}, statuses = {}, receipts = [], steps = [];
  const inc = (o, k) => o[k] = (o[k] ?? 0) + 1;
  return {
    decisions, work, statuses, steps, receipts,
    step(ms, result) {
      steps.push(ms);
      for (const { person, data } of result.events) {
        if (data.kind === 'decision') inc(decisions, person);
        if (data.kind === 'commitment-changed') inc(statuses, data.after.status);
      }
    },
    batch(inputs) {
      for (const { payload: p } of inputs) {
        inc(statuses, p.disposition);
        if (p.disposition === 'completed') inc(work, p.outcome.actionId);
        if (details && p.outcome) receipts.push({ person: p.person, ...p.outcome });
      }
    },
  };
}

function baseline() {
  const w = createWorld({ seed: race.seed, difficulty: 'hearth' });
  while (w.tick < w.dayLength - 1) tick(w);
  w.market.crossing.wood = 0;
  w.market.camp.wood = 7;
  addPlayer(w, 'p1');
  const dawn = performance.now();
  tick(w);
  const dawnMs = performance.now() - dawn;
  const ivo = { ...w.residents.ivo };
  const t = performance.now();
  for (let n = 0; n < w.dayLength; n++) tick(w);
  report({ mode: 'live-planner', dawnMs: fmt(dawnMs), dayMs: fmt(performance.now() - t),
    projectedBytes: bytes(w.residents), ivo: [ivo.task, ivo.pickup, ivo.contribution] });
}

async function checks() {
  baseline();
  const m = measure(), traveller = start();
  assert.equal(traveller.w.market.camp.wood, 6);
  assert.deepEqual(lotQuote(traveller.w, traveller.w.players.p1, 'camp', 'wood', 'buy', 1), race.events[0][1]);
  // A checkpoint while Ivo walks. The next receipt has yet to be admitted.
  play(traveller, 6140, race, m);
  assert.equal(traveller.h.posts.ivo.active.action, 'seek');
  const mid = save(traveller);
  const control = load(mid);
  advance(control, 109, m);
  assert.equal(control.w.market.crossing.wood, 0);
  advance(control, 1, m);
  assert.equal(control.w.market.crossing.wood, 0);
  assert.equal(control.w.market.camp.wood, 5);
  assert.deepEqual(control.h.posts.ivo.cargo, { key: 'wood', count: 1 });
  assert.equal(frame(control).actors.find(p => p.id === 'ivo').spot, 'camp');
  advance(control, 250, m);
  assert.equal(control.w.market.crossing.wood, 0);
  advance(control, 1, m);
  assert.equal(control.w.market.crossing.wood, 1);
  assert(!control.h.posts.ivo.cargo);
  advance(control, 2050, m);
  assert.equal(control.w.residents.ivo.contribution, 2);
  const fishing = m.receipts.filter(r => r.person === 'ivo' && r.actionId === 'fish');
  assert.equal(fishing.reduce((n, r) => n + r.end - r.start, 0), 3 * 3600000);
  assert.equal(fishing.filter(r => r.status === 'completed').length, 1);
  const wrong = load(mid);
  const stale = wrong.h.requests.find(r => r.person === 'ivo');
  stale.requestHash = '0'.repeat(64);
  assert.throws(() => advance(wrong, 110), /request-mismatch/);
  assert.equal(wrong.w.market.crossing.wood, 0);
  assert.equal(wrong.w.market.camp.wood, 6);
  const checkpoint = JSON.parse(mid);
  checkpoint.copy.body += ' ';
  assert.throws(() => load(JSON.stringify(checkpoint)), /hash-mismatch/);

  const measures = measure();
  const t = performance.now();
  play(traveller, 6249, race, measures);
  const before = save(traveller);
  play(traveller, 6249, race, measures);
  assert.equal(before, save(traveller));
  play(traveller, 6250, race, measures);
  assert.equal(traveller.w.market.crossing.wood, 0);
  assert.equal(traveller.w.market.camp.wood, 5);
  assert.equal(traveller.h.posts.ivo.emptyTrip, true);
  play(traveller, 12000, race, measures);
  const elapsed = performance.now() - t;
  const after = save(traveller);
  assert.deepEqual(Object.keys(measures.decisions).sort(), CAST.map(p => p.id).sort());
  assert.equal(Object.hasOwn(project(traveller.w, 'p1'), 'posts'), false);
  assert.equal(JSON.stringify(project(traveller.w, 'p1')).includes('hf-run-copy'), false);
  const log = exportRun(traveller.run);
  const checked = verify(log);
  assert(checked.verified);
  assert.equal(log.hashes.full, checked.fullHash);
  const recover = performance.now();
  const fromCheckpoint = load(mid);
  play(fromCheckpoint, 12000, JSON.parse(JSON.stringify(race)));
  assert.equal(after, save(fromCheckpoint));
  const resumedMs = performance.now() - recover;
  const fromOrigin = start();
  play(fromOrigin, 12000, JSON.parse(JSON.stringify(race)));
  assert.equal(after, save(fromOrigin));
  report({ mode: 'interruption', fisherMinutes: fishing.map(r => (r.end - r.start) / 60000),
    receiptCounts: measures.statuses, decisions: measures.decisions,
    trailBytes: bytes(race), wholeArchiveBytes: bytes(log), elapsedMs: fmt(elapsed), fromCheckpointMs: fmt(resumedMs) });

  // The native, validated sleep command runs every actor all the way to
  // the next dawn. Loading a mid-journey world cannot skip this work.
  const night = load(mid), sleep = measure();
  const begin = performance.now();
  assert.equal(act(night, { kind: 'rest' }, sleep).ok, true);
  const restMs = performance.now() - begin;
  assert.equal(night.w.tick, 12000);
  assert.equal(night.h.day, night.w.day);
  assert.equal(Object.keys(sleep.decisions).length, CAST.length);
  const again = start();
  advance(again, 140);
  assert.equal(act(again, { kind: 'rest' }).ok, true);
  assert.equal(save(night), save(again));
  const cached = save(night);
  assert.equal(save(load(cached)), cached);
  report({ mode: 'sleep', restMs: fmt(restMs), statuses: sleep.statuses, bytes: Buffer.byteLength(cached),
    gzip: gzipSync(cached).length });
}


async function frames(path) {
  const t = performance.now(), data = values.workshops ? trial.workshopRecording() : recording();
  const [leave, buy] = data.branches;
  assert.equal(data.hz, 20);
  assert.deepEqual(leave.frames.map(f => f.tick), buy.frames.map(f => f.tick));
  const at = (branch, tick) => branch.frames.find(f => f.tick === tick);
  if (values.workshops) {
    const dov = (branch, tick) => at(branch, tick).actors.find(a => a.id === 'carrier-tailor');
    assert.deepEqual(leave.frames[0], buy.frames[0]);
    assert.equal(dov(leave, 7080).action, 'gather');
    assert.equal(dov(buy, 6960).action, 'sit');
    assert.deepEqual(dov(leave, 7120).freight, [{ key: 'herb', count: 2 }]);
    assert.equal(dov(buy, 7120).freight.length, 0);
    assert.equal(leave.frames.at(-1).crowns, 7);
    assert.equal(buy.frames.at(-1).crowns, 1);
    assert.equal(leave.frames.at(-1).yarrow - buy.frames.at(-1).yarrow, 2);
  } else {
    const ivo = (branch, tick) => at(branch, tick).actors.find(a => a.id === 'ivo');
    assert.deepEqual(at(leave, 6156), at(buy, 6156));
    assert.equal(at(leave, 6160).timber - at(buy, 6160).timber, 1);
    assert.equal(ivo(leave, 6250).spot, 'camp');
    assert.deepEqual(ivo(leave, 6250).freight, [{ key: 'wood', count: 1 }]);
    assert.equal(ivo(buy, 6250).freight.length, 0);
    assert.equal(ivo(leave, 6501).spot, 'crossing');
    assert.equal(leave.frames.at(-1).trout, 2);
    assert.equal(buy.frames.at(-1).trout, 0);
  }
  const text = JSON.stringify(data);
  assert.doesNotMatch(text, /players|requests|private|life|illness|satiety|offers|memory|copy|bladder|traits|promptings/i);
  await writeFile(path, text + '\n');
  report({ mode: 'frames', wallMs: fmt(performance.now() - t), rows: leave.frames.length, bytes: bytes(data) });
}


// Workerd and Node may differ in a few last bits of the ambient animal
// animation. Compare every non-animation field exactly, and bound and
// report the drift in individual animal coordinates.
function compareHerds(ref, local) {
  let maximum = 0;
  assert.equal(ref.length, local.length);
  ref.forEach((animal, index) => {
    const other = { ...local[index] };
    for (const k of ['x', 'z', 'yaw']) {
      if (other[k] === animal[k]) continue;
      const drift = Math.abs(animal[k] - other[k]);
      assert(drift <= 1e-9, 'Herd coordinate mismatch at ' + index + '/' + k);
      maximum = Math.max(maximum, drift);
      other[k] = animal[k];
    }
    assert.deepEqual(other, animal);
  });
  return maximum;
}

async function workerd() {
  const local = createRequire(import.meta.url);
  const { Miniflare } = createRequire(local.resolve('wrangler'))('miniflare');
  const script = await build("export * from './people-room-check.mjs'; export { default } from './people-room-check.mjs';");
  const directory = await mkdtemp(join(tmpdir(), 'posts-test-'));
  const s = start();
  try {
    for (const [origin, through] of [[6000, 6249], [6140, 12000]]) {
      const runtime = new Miniflare({
        resourcePersistencePath: directory, cf: false, telemetry: { enabled: false },
        workers: [{ config: {
          name: 'posts-test', compatibilityDate: '2026-11-05',
          manifest: { mainModule: 'main.js', modules: { 'main.js': { type: 'esm', contents: script } } },
          exports: { Posts: { type: 'durable-object', storage: 'sqlite' } },
          env: { ROOM: { type: 'durable-object', worker: 'posts-test', exportName: 'Posts' } },
        } }],
      });
      try {
        await runtime.ready;
        const begin = performance.now();
        const result = await runtime.dispatchFetch('http://fixture/');
        const elapsedMs = performance.now() - begin;
        if (!result.ok) throw Error((await result.text()).slice(0, 800));
        const row = await result.json();
        assert.equal(row.origin, origin);
        assert.equal(row.tick, through);
        play(s, through);
        const copy = JSON.parse(save(s)), { herds } = copy.w;
        delete copy.w.herds;
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(copy)));
        assert.deepEqual(row.sum, [...new Uint8Array(digest)]);
        const maxDrift = compareHerds(herds, row.herds);
        report({ mode: 'local-workerd', origin, through, wallMs: fmt(elapsedMs), checkpoint: row.bytes,
          includesIndependentControl: origin > 6000, maxDrift });
      } finally {
        await runtime.dispose();
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

// A size estimate only. The local Worker writes its private images to
// IndexedDB. This in-memory group asks what three complete trial households
// and their backups would cost in the kit's existing account codec.
function accountSlot(text, day) {
  const { copy, h, w } = JSON.parse(text);
  const value = { when: 1_800_000_000_000 + day, ...JSON.parse(exportFile(w)) };
  assert.deepEqual(importFile(JSON.stringify(value)), w);
  return JSON.stringify({ ...value, people: { copy, h } });
}
async function account(localStorage) {
  const group = { localStorage, indexedDB: {} };
  const payload = await encodeBody(group);
  assert.deepEqual(await decodeBody(payload), group);
  return { chars: payload.length, fallback: 1 + Buffer.from(JSON.stringify(group)).toString('base64url').length };
}
function breakdown(text) {
  const state = JSON.parse(JSON.parse(text).copy.body).current;
  const largest = rows => {
    const total = {};
    for (const row of Object.values(rows)) {
      for (const [k, v] of Object.entries(row)) total[k] = (total[k] ?? 0) + bytes(v);
    }
    return Object.fromEntries(Object.entries(total).sort((a, b) => b[1] - a[1]).slice(0, 5));
  };
  return { people: largest(state.people), continuations: largest(state.continuations) };
}
const quantile = (xs, p) => fmt(xs[Math.min(xs.length - 1, Math.floor(p * xs.length))]);

async function households() {
  const seeds = [87201, 7, 13], groups = new Map();
  for (const [index, seed] of seeds.entries()) {
    const s = open(seed, w => { addPlayer(w, 'p1'); });
    const key = 'exile:alder:slot-' + (index + 1);
    let previous, elapsed = 0;
    const metrics = measure(false), occupied = [];
    for (let day = 1; day <= days; day++) {
      const t = performance.now();
      for (let i = 0; i < s.w.dayLength; i++) {
        const start = performance.now(), step = metrics.steps.length;
        advance(s, 1, metrics);
        if (step !== metrics.steps.length) occupied.push(performance.now() - start);
      }
      elapsed += performance.now() - t;
      trimRun(s.run);
      if (day === 1 || [3, 15, 63].includes(day)) previous = accountSlot(save(s), day);
      if (![1, 4, 16, 64].includes(day)) continue;
      const begin = performance.now(), text = save(s), loaded = performance.now();
      const restored = load(text), end = performance.now();
      assert.deepEqual(read(restored.run), read(s.run));
      assert.equal(save(restored), text);
      const slot = accountSlot(text, day);
      const grouped = groups.get(day) ?? {};
      grouped[key] = slot;
      if (day > 1) grouped[key + '-previous'] = previous;
      groups.set(day, grouped);
      const single = await account({ [key]: slot });
      occupied.sort((a, b) => a - b);
      report({
        mode: 'solo', seed, day, elapsedMs: fmt(elapsed), saveMs: fmt(loaded - begin), restoreMs: fmt(end - loaded),
        raw: Buffer.byteLength(text), gzip: gzipSync(text).length, single,
        hfTicks: occupied.length, pct95: quantile(occupied, .95), pct99: quantile(occupied, .99),
        max: fmt(occupied.at(-1)), over50: occupied.filter(ms => ms > 50).length,
        decisions: Object.values(metrics.decisions).reduce((a, b) => a + b, 0),
        kept: metrics.statuses.kept ?? 0, broken: metrics.statuses.broken ?? 0,
        pickups: metrics.work.seek ?? 0, glean: metrics.work.glean ?? 0,
        ...(seed === seeds[0] && day === days ? { largest: breakdown(text) } : {}),
      });
    }
  }
  for (const [day, group] of groups) {
    const slot = 'exile:alder:slot-1';
    const first = Object.fromEntries(Object.entries(group).filter(([key]) => key.startsWith(slot)));
    report({ mode: 'account-estimate', day, images: Object.keys(group).length, cap: MAX_BODY,
      firstHousehold: await account(first), allHouseholds: await account(group) });
  }
}



// Compare two runs before giving either person a turn. The one changed
// value is sleep pressure. Work and price inputs must be identical.
async function workshops() {
  const { workshop, outset: { trade, id, ticks }, refreshRoad, time } = trial;
  const rested = workshop('rested'), tired = workshop('tired');
  const body = s => read(s.run, s.h.crew).people;
  const tailor = s => s.w.carriers.find(c => c.trade === trade);
  const offered = s => refreshRoad(s.w, structuredClone(s.h), id, time(s.w));
  assert.deepEqual(tired.w, rested.w);
  assert.deepEqual(tired.h, rested.h);
  assert.deepEqual(offered(tired), offered(rested));
  const normal = structuredClone(body(rested)), high = body(tired);
  assert.equal(normal.length, 14);
  const changed = normal.find(p => p.id === id).parts.find(q => q.select === 'body').value;
  const pressure = changed.state.sleepPressure;
  const target = high.find(p => p.id === id).parts.find(q => q.select === 'body').value;
  assert.equal(target.state.sleepPressure, .85);
  for (const p of high) {
    const old = normal.find(o => o.id === p.id);
    if (p.id !== id) assert.deepEqual(old, p);
  }
  changed.state.sleepPressure = .85;
  assert.deepEqual(changed.state, target.state);
  assert(pressure < .25);
  const work = measure(), nap = measure();
  advance(rested, ticks, work);
  advance(tired, ticks, nap);
  assert.equal(tailor(rested).trip.forage.key, 'herb');
  assert.equal(tailor(tired).trip, null);
  assert.equal(tired.h.posts[id].active.action, 'nap');
  assert.equal(tailor(rested).coin, 1);
  const publicWorld = project(rested.w, 'p1');
  assert.equal(publicWorld.carriers.some(c => c.roadDays || c.holds), false);
  assert.doesNotMatch(JSON.stringify(publicWorld), /requestHash|hf-run-copy|promptings|bladder/);

  // The sleep queue is built while one job is posted. Other actors
  // accept work after bedtime. All of those receipts still fall due.
  const early = load(save(rested));
  const loading = early.w.carriers.filter(c => c.trip).map(c => c.trade);
  assert(!loading.includes('bowyer'));
  assert(act(early, { kind: 'rest' }).ok);
  const late = early.w.carriers.find(c => c.trade === 'bowyer');
  assert.equal(late.receipt.day, 2);
  assert(early.w.carriers.every(c => c.trip === null));
  const morning = save(early);
  assert.equal(save(load(morning)), morning);

  // A competing player really walks up and gathers from the posted patch.
  // The same crop cannot also fund a sale.
  const contested = load(save(rested));
  const { node, finish } = tailor(contested).trip.forage;
  const targetNode = geography(contested.w.seed).nodes[node], p = contested.w.players.p1;
  for (let n = 0; n < 150 && distance(p, targetNode) > 2.8; n++) {
    advance(contested, 1, null, { p1: { x: targetNode.x - p.x, z: targetNode.z - p.z } });
  }
  const before = p.bag.herb;
  const gather = act(contested, { kind: 'gather', key: node });
  assert(gather.ok, gather.message);
  advance(contested, finish - contested.w.tick);
  assert.equal(p.bag.herb - before, 2);
  assert.equal(tailor(contested).trip.forage.reason, 'taken');
  advance(contested, 7250 - contested.w.tick);
  assert.equal(tailor(contested).receipt.earned, 0);
  assert.equal(tailor(contested).coin, 1);

  const t = performance.now();
  advance(rested, finish - rested.w.tick, work);
  assert.equal(tailor(rested).count, 2);
  assert.equal(tailor(rested).coin, 1);
  const crossing = save(rested);
  const reloaded = load(crossing);
  advance(rested, 7250 - rested.w.tick, work);
  const activeMs = performance.now() - t;
  advance(reloaded, 7250 - reloaded.w.tick);
  assert.equal(save(rested), save(reloaded));
  advance(tired, 7250 - tired.w.tick, nap);
  assert.equal(tailor(rested).receipt.earned, 6);
  assert.equal(tailor(rested).receipt.units, 2);
  assert.equal(tailor(rested).coin, 7);
  assert.equal(tailor(tired).coin, 1);
  assert.equal(tailor(tired).trip, null);
  assert.notEqual(tailor(tired).receipt?.day, tired.w.day);
  assert.equal(rested.w.market.marsh.herb - tired.w.market.marsh.herb, 2);
  assert.equal(rested.w.market.marsh.coin - tired.w.market.marsh.coin, -6);
  const picked = work.receipts.filter(q => q.person === id && q.actionId === 'basket' && q.status === 'completed');
  assert.equal(picked.length, 1);
  const night = performance.now();
  const answer = act(rested, { kind: 'rest' }, work);
  assert(answer.ok, answer.message);
  const sleepMs = performance.now() - night;
  assert.equal(rested.w.tick, 12000);
  assert.deepEqual(rested.w.carriers, early.w.carriers);
  assert.deepEqual(rested.w.market, early.w.market);
  assert.deepEqual(Object.keys(work.decisions).sort(), Object.keys(rested.h.posts).sort());
  const snapshot = save(rested);
  assert.equal(save(load(snapshot)), snapshot);
  const archive = exportRun(rested.run);
  const proof = verify(archive);
  assert(proof.verified && proof.fullHash === archive.hashes.full);
  report({
    mode: 'workshops', actors: normal.length, pressure: [fmt(pressure), .85], actor: id,
    node, finish, coins: { rested: 7, tired: 1, playerFirst: 1 }, decisions: work.decisions,
    bookings: { lot: work.work.lot, patch: work.work.patch, kitchen: work.work.provision, scout: work.work.scout },
    activeMs: fmt(activeMs), sleepMs: fmt(sleepMs), steps: work.steps.length,
    bytes: Buffer.byteLength(snapshot), gzip: gzipSync(snapshot).length,
    account: await account({ 'exile:alder:slot-1': accountSlot(snapshot, 1) }),
    fullArchiveVerified: true,
  });
}

if (values.frames) await frames(values.frames);
else if (values.worker) await workerd();
else if (values.workshops) await workshops();
else if (days) await households();
else await checks();
