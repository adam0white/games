// The war sim: bots as acceptance. An idle colony loses, a run replays from its orders, a save carries on the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Sim, CG, CMD, KIND, MODE, CASTE, TASK, TEAMS, ROOM, EVENT, MAT, SURFACE } from '../war/sim.js';
import { Host } from '../war/host.js';
import { think, THINK_EVERY, cacheRun, breachRun, mouth } from '../war/ai.js';
import { PLUG, C, FOOD, TRAILS, PATH_MAX, WAR_VERSION } from '../war/sim.js';
import { CAMPAIGN, TRAITS, MISSIONS, MAPS, TIERS, BRANCH, ROAD } from '../war/tables.js';

test('the sweep counts a High Summer win at dusk', () => {
  const sweep = fileURLToPath(new URL('../war/sweep.mjs', import.meta.url));
  const output = execFileSync(process.execPath, [sweep, '1', '12', 'summer'], { encoding: 'utf8' });
  assert.match(output, /'0 no rooms'\s*│\s*100\s*│\s*0\s*│\s*1200\s*│\s*0\s*│/);
});

test('an idle colony loses to the rival', () => {
  const h = new Host({ seed: 3 }).run(7200);
  assert.equal(h.sim.result, 2);
  assert.equal(h.sim.g(0, CG.LOADS_S) + h.sim.g(0, CG.LOADS_P), 0);
});

test('the same seed and orders give the same hashes; another seed does not', () => {
  const a = new Host({ seed: 5, ai: { 0: 2, 1: 1 } }).run(3000), b = new Host({ seed: 5, ai: { 0: 2, 1: 1 } }).run(3000), c = new Host({ seed: 6, ai: { 0: 2, 1: 1 } }).run(3000);
  assert.deepEqual(a.hashes, b.hashes);
  assert.notEqual(a.sim.hash(), c.sim.hash());
  // Replay: a sim with no minds, fed the logged orders, ends in the same state.
  const r = new Sim({ seed: 5 });
  for (const o of a.log) r.order(o);
  while (r.tick < a.sim.tick) r.step();
  assert.equal(r.hash(), a.sim.hash());
});

test('a save carries on exactly', () => {
  const drive = (s, to) => { while (s.tick < to && !s.result) { if (s.tick % THINK_EVERY === 0) for (let t = 0; t < TEAMS; t++) for (const o of think(s, t, 1)) s.order(o); s.step(); } return s; };
  const a = drive(new Sim({ seed: 9 }), 3300);
  const b = Sim.load(JSON.parse(JSON.stringify(a.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
  assert.equal(b.hash(), a.hash());
  drive(a, 4200); drive(b, 4200);
  assert.equal(b.hash(), a.hash());
});

test('a trail is refused when its end is closed or there is no free slot', () => {
  const s = new Sim({ seed: 1 });
  s.order({ team: 0, type: CMD.TRAIL, id: 7, points: [300, 300] }); // off the map
  for (let k = 0; k < 7; k++) s.order({ team: 0, type: CMD.TRAIL, id: 10 + k, points: [27, 49] });
  s.step();
  const ev = s.drainEvents(), rejected = [];
  for (let k = 0; k < ev.length; k += 4) if (ev[k] === 6) rejected.push(ev[k + 2]);
  assert.deepEqual(rejected, [7, 16]);
});

test('numbers win in the open and a tunnel holds', () => {
  const s = new Sim({ seed: 1, blank: true, ants: 0, eggs: 0, larvae: 0, pupae: 0, duskTick: 0 });
  for (let k = 0; k < 12; k++) s.spawn(0, CASTE.MAJOR, s.L.sw * (20 + (k >> 2)) + 72 + (k % 4));
  for (let k = 0; k < 6; k++) s.spawn(1, CASTE.MAJOR, s.L.sw * (20 + (k / 3 | 0)) + 77 + (k % 3));
  for (let k = 0; k < 400; k++) s.step();
  assert.equal(s.g(1, CG.MAJORS), 0);
  assert.ok(s.g(0, CG.MAJORS) >= 6, `twelve against six should keep six, kept ${s.g(0, CG.MAJORS)}`);
});

test('a tick stays cheap with two thousand ants', () => {
  const s = new Sim({ seed: 2, ants: 1000, sugar: 5000, protein: 500 });
  for (const t of [0, 1]) for (const o of think(s, t, 1)) s.order(o);
  for (let k = 0; k < 200; k++) s.step();
  const t0 = performance.now();
  for (let k = 0; k < 200; k++) s.step();
  const ms = (performance.now() - t0) / 200;
  assert.ok(s.n >= 2000, `ants ${s.n}`);
  assert.ok(ms < 4, `a tick took ${ms.toFixed(2)} ms`);
});

test('one trail keeps carrying until its pile is empty', () => {
  const s = new Sim({ seed: 1 });
  s.order({ team: 0, type: CMD.TRAIL, kind: KIND.FORAGE, level: 3, points: [27, 49] });
  for (let k = 0; k < 4000; k++) s.step();
  assert.ok(s.g(0, CG.LOADS_S) >= 60, `sixty loads lay there, ${s.g(0, CG.LOADS_S)} came home`);
});

test('a fight ends the same whichever colony was spawned first', () => {
  const left = order => {
    const s = new Sim({ seed: 1, blank: true, ants: 0, eggs: 0, larvae: 0, pupae: 0, duskTick: 0 });
    for (const t of order) for (let k = 0; k < 10; k++) s.spawn(t, CASTE.MAJOR, s.L.sw * (20 + (k >> 1)) + (t ? 77 + (k & 1) : 73 + (k & 1)));
    for (let k = 0; k < 600; k++) s.step();
    return [s.g(0, CG.MAJORS), s.g(1, CG.MAJORS), s.hash()];
  };
  assert.deepEqual(left([0, 1]), left([1, 0]));
});

test('same-cell majors have the same winner and state in either spawn order', () => {
  function battle(seed, order) {
    const s = new Sim({ seed, blank: true, ants: 0, eggs: 0, larvae: 0, pupae: 0, duskTick: 0 });
    for (const t of order) for (let k = 0; k < 10; k++) s.spawn(t, CASTE.MAJOR, 20 * s.L.sw + 74);
    s.step();
    const first = s.hash();
    while (s.tick < 600) s.step();
    const left = [s.g(0, CG.MAJORS), s.g(1, CG.MAJORS)];
    assert.ok(left[0] + left[1] < 20, 'the majors fought');
    return { winner: Math.sign(left[0] - left[1]), left, first, final: s.hash() };
  }
  const winners = new Set();
  for (let seed = 1; seed <= 8; seed++) {
    const a = battle(seed, [0, 1]), b = battle(seed, [1, 0]);
    assert.deepEqual(b, a, `seed ${seed}`);
    winners.add(a.winner);
  }
  assert.ok(winners.has(1) && winners.has(-1), 'either colony can win');
});

test('a checkpoint before first contact keeps cooldowns with the right caste and colony', () => {
  function start(order) {
    const s = new Sim({ seed: 5, blank: true, ants: 0, eggs: 0, larvae: 0, pupae: 0 });
    s.step();
    const cell = 20 * s.L.sw + 74;
    for (const t of order) {
      s.spawn(t, CASTE.MAJOR, cell);
      s.spawn(t, CASTE.MAJOR, cell + t);
      const i = s.spawn(t, CASTE.SPITTER, cell);
      s.cool[i] = 3 + t;
    }
    return s;
  }
  const a = start([0, 1]), b = Sim.load(start([1, 0]).save());
  a.step(); b.step();
  assert.equal(a.hash(), b.hash());
  for (let i = 0; i < a.n; i++) if (a.caste[i] === CASTE.SPITTER) assert.equal(a.cool[i], 2 + a.team[i]);
});

test('a replacement fighter has no stale target after a checkpoint', () => {
  const s = new Sim({ seed: 1, blank: true, ants: 0, eggs: 0, larvae: 0, pupae: 0 });
  const cell = 20 * s.L.sw + 74;
  const i = s.spawn(0, CASTE.WORKER, cell);
  s.step();
  assert.ok(s.tx[i] > 0);
  s.hurt(i, 255, 1);
  s.removeDead();
  const copy = Sim.load(s.save());
  for (const sim of [s, copy]) {
    sim.spawn(0, CASTE.MAJOR, cell);
    sim.spawn(1, CASTE.MAJOR, cell);
    sim.step();
  }
  assert.equal(s.hash(), copy.hash());
});

test('workers dig what is marked and the rooms raise the caps; a save mid-dig carries on', () => {
  const s = new Sim({ seed: 4, sugar: 60 }), dx = s.door[0] % s.L.sw, cells = [];
  for (let y = 7; y <= 8; y++) for (let x = 1; x <= 5; x++) cells.push(dx + x, y);
  const cap0 = s.g(0, CG.CAP_ADULTS), food0 = s.g(0, CG.CAP_FOOD), brood0 = s.g(0, CG.CAP_BROOD);
  assert.deepEqual([food0, brood0], [120, 48]);
  s.order({ team: 0, type: CMD.DIG, cells }); s.order({ team: 0, type: CMD.ROOM, cells, kind: ROOM.REST });
  s.order({ team: 0, type: CMD.DIG, id: 9, cells: [s.door[1] % s.L.sw + 3, 7] }); // the rival's earth: refused
  for (let k = 0; k < 150; k++) s.step();
  const ev = s.drainEvents(); let refused = 0;
  for (let k = 0; k < ev.length; k += 4) if (ev[k] === 6 && ev[k + 2] === 9) refused++;
  assert.equal(refused, 1);
  assert.equal(s.g(0, CG.MARKS) + (s.g(0, CG.CAP_ADULTS) - cap0) / 4, 10, 'every cell is still marked or already quarters');
  const b = Sim.load(JSON.parse(JSON.stringify(s.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
  for (let k = 0; k < 900; k++) { s.step(); b.step(); }
  assert.equal(s.g(0, CG.MARKS), 0);
  assert.equal(s.g(0, CG.CAP_ADULTS), cap0 + 40);
  assert.equal(b.hash(), s.hash());
});

test('a load that comes home to full stores is lost', () => {
  const s = new Sim({ seed: 4, sugar: 119 });
  s.order({ team: 0, type: CMD.TRAIL, kind: KIND.FORAGE, level: 3, points: [27, 49] });
  for (let k = 0; k < 1500; k++) s.step();
  assert.ok(s.g(0, CG.SUGAR) <= 120, `sugar ${s.g(0, CG.SUGAR)}`);
  const ev = s.drainEvents(); let full = 0;
  for (let k = 0; k < ev.length; k += 4) if (ev[k] === 13 && ev[k + 1] === 0) full++;
  assert.ok(full > 0, 'no load was turned away');
});

test('a mind that builds beats the same mind that does not', () => {
  let wins = 0;
  for (const seed of [2, 5, 8]) { const h = new Host({ seed, ai: { 0: 1, 1: { mood: 1, build: false } } }).run(9600); if (h.sim.result === 1) wins++; }
  assert.equal(wins, 3);
});

test('clearing takes the mark and the room off; repainting the stores spoils what no longer fits', () => {
  const s = new Sim({ seed: 4, sugar: 110 }), dx = s.door[0] % s.L.sw, k = 5 * s.L.nw + dx + 3;
  s.order({ team: 0, type: CMD.ROOM, cells: [dx + 3, 5], kind: ROOM.STORE, dig: 1 }); s.step(); s.step();
  assert.deepEqual([s.mark[k], s.room[k]], [1, ROOM.STORE]);
  s.order({ team: 0, type: CMD.ROOM, cells: [dx + 3, 5], kind: ROOM.NONE }); s.step(); s.step();
  assert.deepEqual([s.mark[k], s.room[k], s.g(0, CG.MARKS)], [0, 0, 0]);
  const porch = []; for (let y = 4; y <= 6; y++) for (let x = -2; x <= 2; x++) porch.push(dx + x, y);
  s.order({ team: 0, type: CMD.ROOM, cells: porch, kind: ROOM.REST }); s.step(); s.step();
  assert.equal(s.g(0, CG.CAP_FOOD), 24);
  assert.ok(s.g(0, CG.SUGAR) <= 24, `sugar ${s.g(0, CG.SUGAR)}`);
});

test('a colony picks one caste, once, from the mission list, and raises it', () => {
  const s = new Sim({ seed: 4, protein: 60, tiers: false });
  s.order({ team: 0, type: CMD.PICK, id: 1, caste: CASTE.MAJOR }); // not on the list
  s.order({ team: 0, type: CMD.PICK, id: 2, caste: CASTE.SPITTER });
  s.order({ team: 0, type: CMD.PICK, id: 3, caste: CASTE.WARDEN }); // already chosen
  s.order({ team: 0, type: CMD.DIET, share: 1, special: 2 });
  s.order({ team: 1, type: CMD.DIET, share: 1, special: 2 }); // no caste chosen: no share
  for (let k = 0; k < 2400; k++) s.step();
  const ev = s.drainEvents(), refused = [];
  for (let k = 0; k < ev.length; k += 4) if (ev[k] === 6) refused.push(ev[k + 2]);
  assert.deepEqual(refused, [1, 3]);
  assert.deepEqual([s.g(0, CG.PICK), s.g(0, CG.DIET2), s.g(1, CG.DIET2)], [CASTE.SPITTER, 2, 0]);
  let spitters = 0; for (let i = 0; i < s.n; i++) if (s.team[i] === 0 && s.caste[i] === CASTE.SPITTER) spitters++;
  assert.ok(spitters > 0 && spitters === s.g(0, CG.SPECIALS), `spitters ${spitters}`);
  assert.equal(s.g(1, CG.SPECIALS), 0);
});

test('a spitter hits from two cells away, and not through earth', () => {
  const fight = wall => {
    const s = new Sim({ seed: 1, blank: true, ants: 0, eggs: 0, larvae: 0, pupae: 0, duskTick: 0 }), row = s.L.sw * 20;
    if (wall) s.mat[row + 71] = 4; // a stone between them
    const a = s.spawn(0, CASTE.SPITTER, row + 70), b = s.spawn(1, CASTE.WORKER, row + 72);
    s.task[a] = s.task[b] = 0; s.buildBuckets(); s.fight();
    return s.hp[b];
  };
  assert.ok(fight(false) < 12, 'the spit should land');
  assert.equal(fight(true), 12);
});

test('First Frost: the frost takes the food outside, the cold eats faster, and a save across it carries on', () => {
  const drive = (s, to) => { while (s.tick < to && !s.result) { if (s.tick % THINK_EVERY === 0) for (let t = 0; t < TEAMS; t++) for (const o of think(s, t, 0)) s.order(o); s.step(); } return s; };
  const a = drive(new Sim({ seed: 4, mission: 'frost' }), 4700);
  assert.ok(a.pileAmount.some(v => v > 0), 'food lies outside before the frost');
  const b = Sim.load(JSON.parse(JSON.stringify(a.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
  drive(a, 4800); a.drainEvents(); const before = a.g(0, CG.SUGAR) - a.g(0, CG.LOADS_S); // less the loads still on the way home
  assert.ok(a.pileAmount.every(v => v === 0), 'nothing is left outside');
  drive(a, 5400); drive(b, 5400);
  assert.equal(b.hash(), a.hash());
  assert.ok(before - (a.g(0, CG.SUGAR) - a.g(0, CG.LOADS_S)) >= Math.ceil(a.g(0, CG.ADULTS) / 10), 'two meals in thirty seconds of cold');
});

test('First Frost: a mind that stores for the winter ends larger than one that does not dig stores', () => {
  for (const seed of [1, 2, 3]) {
    const h = new Host({ seed, mission: 'frost', swap: seed % 2 === 0, ai: { 0: 0, 1: { mood: 0, rooms: [ROOM.NURSERY, ROOM.REST] } } }).run(12000);
    assert.equal(h.sim.result, 1, `seed ${seed}`);
  }
});

test('a colony can start smaller than its rival', () => {
  const s = new Sim({ seed: 1, antsBy: [22, 30] });
  s.census();
  assert.deepEqual([s.g(0, CG.ADULTS), s.g(1, CG.ADULTS)], [22, 30]);
});

test('The Stones: a stone pays the colony with more ants beside it, and points end the mission', () => {
  const s = new Sim({ seed: 2, mission: 'stones' });
  assert.equal(s.sites.length, 4);
  const sw = s.L.sw, c = s.sites[2], put = (t, n) => { for (let k = 0; k < n; k++) { const i = s.spawn(t, CASTE.MAJOR, c); s.task[i] = 0; } };
  put(0, 2); for (let k = 0; k < 20; k++) s.step();
  assert.equal(s.siteHold[2], -1, 'two ants are not enough');
  put(0, 4); for (let k = 0; k < 20; k++) s.step();
  assert.equal(s.siteHold[2], 0);
  assert.ok(s.g(0, CG.POINTS) >= 1 && s.g(1, CG.POINTS) === 0);
  const b = Sim.load(JSON.parse(JSON.stringify(s.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
  assert.equal(b.hash(), s.hash()); assert.equal(b.siteHold[2], 0); assert.equal(b.sites[2], c);
  s.cg[CG.POINTS] = 399; put(0, 4); for (let k = 0; k < 20 && !s.result; k++) s.step();
  assert.equal(s.result, 1);
  void sw;
});

test('The Stones: a mind that holds more stones beats one that holds fewer', () => {
  for (const seed of [1, 2]) {
    const h = new Host({ seed, mission: 'stones', swap: seed % 2 === 0, ai: { 0: 1, 1: 0 } }).run(12000);
    assert.equal(h.sim.result, 1, `seed ${seed}`);
  }
});

test('The Larder: a stolen load counts when it reaches home, and ten of them end the mission', () => {
  const h = new Host({ seed: 2, mission: 'larder', ai: { 0: 1, 1: 1 } }), s = h.sim;
  while (!s.result && s.tick < 9700 && s.g(0, CG.HAUL) + s.g(1, CG.HAUL) === 0) h.run(200);
  assert.ok(s.g(0, CG.HAUL) + s.g(1, CG.HAUL) > 0, 'some thief got home');
  for (const t of [0, 1]) assert.ok(s.g(t, CG.HAUL) <= s.g(t, CG.STOLEN), 'no load is hauled that was not taken');
  const b = Sim.load(JSON.parse(JSON.stringify(s.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
  assert.equal(b.hash(), s.hash());
  const t = s.g(0, CG.HAUL) ? 0 : 1; s.cg[t * CG.SIZE + CG.HAUL] = 10; s.step();
  assert.equal(s.result, 1 + t);
});

test('the campaign: the third fork offers the upgrades of the caste taken at the first', () => {
  const craft = CAMPAIGN.find(c => c.fork === 'craft');
  for (const [caste, list] of Object.entries(craft.by)) for (const id of list) assert.equal(TRAITS[id].needs, caste);
  for (const c of CAMPAIGN) if (c.mission) assert.ok(MISSIONS[c.mission], c.mission);
});

test('maps are table rows: the pass has a stone ridge with one gap, the flat has no wall', () => {
  const wallAt = (mission, y) => { const s = new Sim({ seed: 1, mission }), sw = s.L.sw; return s.mat[y * sw + (sw >> 1)]; };
  const pass = new Sim({ seed: 1, mission: 'narrows' }), sh = pass.L.sh, gap = Math.round((56 * sh) / 112);
  assert.notEqual(wallAt('narrows', 5), wallAt('narrows', gap), 'the ridge is closed away from the pass and open in it');
  assert.equal(wallAt('narrows', gap), wallAt('crossing', Math.round((28 * sh) / 112)), 'a gap is open ground, like a ford');
  assert.notEqual(wallAt('narrows', 5), wallAt('crossing', 5), 'stone, not water');
  assert.ok(MAPS.flat.wall === null && MAPS.flat.gaps.length === 0);
  for (const m of Object.values(MISSIONS)) assert.ok(MAPS[m.map], m.map);
});

test('The Narrows: the colony under siege wins at dusk, however small', () => {
  const s = new Sim({ seed: 1, mission: 'narrows', duskTick: 40 });
  for (let i = 0; i < s.n; i++) if (s.team[i] === 1 && i % 2) s.hp[i] = 0;
  while (!s.result && s.tick < 60) s.step();
  assert.equal(s.result, 2);
});

test('a guard post keeps a share of the idle soldiers inside the nest', () => {
  const run = post => {
    const s = new Sim({ seed: 4, mission: 'larder', tiers: false, traits: [['post'], []] }), L = s.L, dx = s.door[0] % L.sw;
    for (let k = 0; k < 16; k++) s.spawn(0, CASTE.MAJOR, s.door[0]);
    if (post) s.order({ team: 0, type: CMD.ROOM, kind: ROOM.POST, cells: [dx - 2, 16, dx - 1, 16, dx, 16, dx + 1, 16] }); // four cells of the queen's chamber
    for (let k = 0; k < 600; k++) s.step();
    let inside = 0; for (let i = 0; i < s.n; i++) if (s.team[i] === 0 && s.caste[i] === CASTE.MAJOR && s.layer[i] === 1) inside++;
    const b = Sim.load(JSON.parse(JSON.stringify(s.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
    for (let k = 0; k < 100; k++) { s.step(); b.step(); }
    assert.equal(b.hash(), s.hash(), 'a save carries on the same');
    return inside;
  };
  const without = run(false), withPost = run(true);
  assert.ok(without <= 2, `no post: the guard stands by the door (${without} inside)`);
  assert.ok(withPost >= 5 && withPost <= 11, `four cells: about half of sixteen inside (${withPost})`);
  assert.throws(() => { const s = new Sim({ seed: 1, mission: 'crossing' }); let why = 0; s.order({ team: 0, type: CMD.ROOM, kind: ROOM.POST, cells: [s.door[0] % s.L.sw, 16] }); s.step(); for (const e of s.drainEvents()) if (e[0] === 7) why++; if (!why && s.room[16 * s.L.nw + s.door[0] % s.L.sw] !== ROOM.POST) throw new Error('refused'); }, /refused/);
});

test('a raid sent for the store brings loads home; a raid told to hold stays out of the door', () => {
  const run = (traits, mode) => {
    const s = new Sim({ seed: 3, mission: 'crossing', tiers: false, traits: [traits, []] }), sw = s.L.sw, ed = s.door[1];
    for (let k = 0; k < 14; k++) s.spawn(0, CASTE.MAJOR, s.door[0]);
    s.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 2, mode, points: [ed % sw, Math.floor(ed / sw)] });
    let inside = 0;
    for (let k = 0; k < 2400 && !s.result; k++) { s.step(); for (let i = 0; i < s.n; i++) if (s.team[i] === 0 && s.caste[i] === CASTE.MAJOR && s.inv[i]) inside++; }
    return { mode: s.trMode[0], inside, haul: s.g(0, CG.HAUL), queen: s.g(1, CG.QUEEN_HP) };
  };
  const press = run([], 0), noNode = run([], MODE.LOOT), loot = run(['raiders'], MODE.LOOT), hold = run(['hold'], MODE.HOLD);
  assert.equal(noNode.mode, MODE.PRESS, 'without the node the raid presses');
  assert.equal(loot.mode, MODE.LOOT); assert.equal(hold.mode, MODE.HOLD);
  assert.ok(press.inside > 0 && hold.inside === 0, `a holding raid never goes in (${press.inside}, ${hold.inside})`);
  assert.ok(loot.haul >= 3 && press.haul === 0, `only soldiers sent for the store carry loads home (${loot.haul} v ${press.haul})`);
  assert.ok(loot.queen > press.queen, 'and leave the queen be');
});

test('deeds are judged by the sim from its own counts', () => {
  const s = new Sim({ seed: 1, mission: 'crossing' });
  assert.deepEqual(s.deeds(0), [false, false, false]);
  s.cg[CG.HAUL] = 1; assert.deepEqual(s.deeds(0), [true, false, false], 'a count reached is a deed done at once');
  s.cg[CG.SIZE + CG.QUEEN_HP] = 0; s.step();
  assert.equal(s.result, 1); assert.deepEqual(s.deeds(0), [true, true, false], 'the third wants ninety ants'); assert.deepEqual(s.deeds(1), [false, false, false]);
  const b = Sim.load(JSON.parse(JSON.stringify(s.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
  assert.deepEqual(b.deeds(0), [true, true, false], 'a save keeps how the mission ended');
  for (const m of Object.values(MISSIONS)) { assert.ok(m.deeds.length >= 2); for (const d of m.deeds) assert.ok(TRAITS[d.opens], `${m.id}.${d.id} opens a known node`); }
});

// Every load lies in a cell. The totals the rest of the sim reads are the sums of the cells.
const held = (s, t) => { let a = 0, b = 0; for (const k of s.bins[t]) { a += s.binS[k]; b += s.binP[k]; } return [a, b]; };
const agrees = s => { for (let t = 0; t < TEAMS; t++) assert.deepEqual(held(s, t), [s.g(t, CG.SUGAR), s.g(t, CG.PROTEIN)], `tick ${s.tick} team ${t}`); };

test('stores: the loads in the cells add up to the totals all through a match and across a save', () => {
  for (const mission of ['crossing', 'larder']) {
    const h = new Host({ seed: 2, mission, ai: { 0: 1, 1: 2 } }), s = h.sim;
    agrees(s);
    while (!s.result && s.tick < 6000) { h.run(20); agrees(s); for (let t = 0; t < TEAMS; t++) for (const k of s.bins[t]) assert.ok(s.binS[k] <= s.binCap(t, k) && s.binP[k] <= s.binCap(t, k), 'no cell over its measure'); }
    const b = Sim.load(JSON.parse(JSON.stringify(s.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
    assert.equal(b.hash(), s.hash()); agrees(b);
  }
});

test('stores: a thief takes from the cell she reaches, and the nearest cell with food is the one she walks to', () => {
  const s = new Sim({ seed: 3, mission: 'crossing', tiers: false, traits: [['raiders'], []] }), L = s.L, sw = L.sw, ed = s.door[1], dx = ed % sw;
  // The rival keeps its food in two places: a little on the porch, the rest in a store dug beside the queen.
  for (let x = dx + 3; x <= dx + 6; x++) for (let y = 16; y <= 18; y++) { s.mat[L.nestBase + y * L.nw + x] = MAT.OPEN; s.room[y * L.nw + x] = ROOM.STORE; }
  s.recount(); s.rebuildFields();
  const deep = s.bins[1].filter(k => Math.floor(k / L.nw) >= 16), porch = s.bins[1].filter(k => Math.floor(k / L.nw) < 16);
  for (const k of s.bins[1]) s.binS[k] = s.binP[k] = 0;
  for (const k of deep) s.binS[k] = 8; porch.slice(0, 2).forEach(k => { s.binS[k] = 3; });
  s.cg[CG.SIZE + CG.SUGAR] = deep.length * 8 + 6; s.cg[CG.SIZE + CG.PROTEIN] = 0; s.rebuildStoreFields(); agrees(s);
  for (let i = 0; i < s.n; i++) if (s.team[i] === 1) s.hp[i] = 0; // no one home: this is about where the thieves walk
  for (let k = 0; k < 12; k++) s.spawn(0, CASTE.MAJOR, s.door[0]);
  s.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 2, mode: MODE.LOOT, points: [dx, Math.floor(ed / sw)] });
  const cells = [];
  for (let k = 0; k < 3000 && s.g(0, CG.STOLEN) < 10; k++) { s.step(); const ev = s.drainEvents(); for (let j = 0; j < ev.length; j += 4) if (ev[j] === EVENT.STOLEN) cells.push((ev[j + 3] >> 1) - L.nestBase); agrees(s); }
  assert.ok(cells.length >= 8, `thieves took loads (${cells.length})`);
  const first = cells.findIndex(k => deep.includes(k));
  assert.ok(first >= 2 && cells.slice(0, first).every(k => porch.includes(k)), 'the porch is robbed first');
  assert.ok(cells.slice(first).every(k => deep.includes(k)) && cells.length - first >= 3, 'and once it is bare they walk down to the deep store');
});

test('stores: a store cell unpainted gives its loads to cells with room, and what finds none spoils', () => {
  const s = new Sim({ seed: 1, mission: 'crossing' }), L = s.L, dx = s.door[0] % L.sw;
  for (const k of s.bins[0]) s.binS[k] = 8; s.cg[CG.SUGAR] = s.bins[0].length * 8; agrees(s);
  const row = y => { const c = []; for (let x = dx - 2; x <= dx + 2; x++) c.push(x, y); return c; };
  s.order({ team: 0, type: CMD.ROOM, cells: row(4), kind: ROOM.NONE }); s.step(); agrees(s);
  assert.equal(s.g(0, CG.SUGAR), 80, 'five cells fewer: forty loads had nowhere to lie');
  for (const k of s.bins[0]) s.binS[k] = 4; s.cg[CG.SUGAR] = 40;
  s.order({ team: 0, type: CMD.ROOM, cells: row(6), kind: ROOM.NONE }); s.step(); agrees(s);
  assert.equal(s.g(0, CG.SUGAR), 40, 'with room in the row left, nothing is lost');
  // No store cell at all: the hill keeps a small heap where it was founded.
  s.order({ team: 0, type: CMD.ROOM, cells: row(5), kind: ROOM.NONE }); s.step(); agrees(s);
  assert.equal(s.g(0, CG.CAP_FOOD), 24); assert.equal(s.g(0, CG.SUGAR), 24); assert.equal(s.binS[s.store[0] - L.nestBase], 24);
});

test('caches: each hill has the same ones in its clay, and digging one open carries it to the stores', () => {
  const s = new Sim({ seed: 5, mission: 'crossing' }), L = s.L, at = [[], []];
  for (let k = 0; k < s.cache.length; k++) if (s.cache[k]) at[s.owner(k)].push([Math.abs((k % L.nw) - (s.door[s.owner(k)] % L.sw)), Math.floor(k / L.nw), s.cache[k]].join());
  assert.equal(at[0].length, 4); assert.deepEqual(at[0].sort(), at[1].sort());
  const run = cacheRun(s, 0), k = run[run.length - 1] * L.nw + run[run.length - 2], v = s.cache[k], slot = v & 1 ? CG.PROTEIN : CG.SUGAR;
  assert.ok(run.length >= 2 && v > 0, 'the rival\'s mind finds a way to one');
  for (const b of s.bins[0]) s.binS[b] = 6; s.cg[CG.SUGAR] = s.bins[0].length * 6; agrees(s);
  s.order({ team: 0, type: CMD.DIG, cells: run });
  const before = s.g(0, slot); let found = 0;
  for (let j = 0; j < 4000 && !found; j++) { s.step(); const ev = s.drainEvents(); for (let e = 0; e < ev.length; e += 4) if (ev[e] === EVENT.FOUND && ev[e + 1] === 0) found = ev[e + 3]; }
  assert.equal(found, v); assert.equal(s.cache[k], 0); assert.equal(s.g(0, CG.FOUND), v >> 1);
  s.step(); agrees(s);
  assert.ok(s.g(0, slot) > before - 10 + (v >> 1) - 12, 'the loads are in the stores');
  assert.equal(new Sim({ seed: 5, mission: 'crossing', caches: 0 }).cache.some(x => x), false, 'a match can be set with none');
});

test('stores: a save taken after a dig mark carries on the same', () => {
  const s = new Sim({ seed: 2, mission: 'crossing' }), L = s.L, dx = s.door[0] % L.sw;
  for (let k = 0; k < 40; k++) s.step();
  s.order({ team: 0, type: CMD.DIG, cells: [dx + 3, 5, dx + 4, 5] }); s.step();
  const b = Sim.load(JSON.parse(JSON.stringify(s.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
  assert.equal(b.hash(), s.hash());
  s.take(0, 0, 1); b.take(0, 0, 1); assert.equal(b.hash(), s.hash(), 'the same cell gives up the load');
  for (let k = 0; k < 600; k++) { s.step(); b.step(); }
  assert.equal(b.hash(), s.hash());
});

// ---- The Wall: digging into the other nest ----
const copyOf = s => Sim.load(JSON.parse(JSON.stringify(s.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
const rowRun = (s, y) => { const L = s.L, cells = []; for (let x = (s.door[0] % L.sw) + 6; x <= (s.door[1] % L.sw) - 7; x++) cells.push(x, y); return cells; };

test('outside The Wall no colony marks the rival\'s ground or sends a raid under ground', () => {
  const s = new Sim({ seed: 2, mission: 'crossing' }), L = s.L, ex = s.door[1] % L.sw;
  assert.equal(s.mayBreach(0), false);
  s.order({ team: 0, type: CMD.DIG, cells: [ex + 3, 5, ex + 4, 5] }); s.step();
  assert.equal(s.g(0, CG.MARKS), 0);
  const q = s.queen[1] - L.nestBase;
  s.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 2, under: [q % L.nw, Math.floor(q / L.nw)] }); s.step();
  assert.equal(s.trLive.some(v => v), false);
  assert.equal(s.underF[0], null, 'and nothing is worked out for it');
});

test('The Wall: the wall is whole, the hills stand close, and no trail crosses', () => {
  const s = new Sim({ seed: 4, mission: 'wall' }), L = s.L, mid = L.sw >> 1;
  for (let y = 0; y < L.sh; y++) assert.equal(s.mat[y * L.sw + mid], MAT.STONE);
  assert.deepEqual([s.door[0] % L.sw, s.door[1] % L.sw], [58, 101]);
  assert.equal(s.doorF[0][s.door[1]], 0xFFFF, 'no way from one door to the other');
  assert.equal(s.linked, false);
  s.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 2, points: [s.door[1] % L.sw, Math.floor(s.door[1] / L.sw)] }); s.step();
  assert.equal(s.trLive.some(v => v), false);
});

test('The Wall: a tunnel dug across the border is heard, joins the nests, and a save in the middle carries on the same', () => {
  const s = new Sim({ seed: 4, mission: 'wall', sugar: 60 }), L = s.L, cells = rowRun(s, 12);
  s.order({ team: 0, type: CMD.DIG, cells });
  s.step(); assert.equal(s.g(0, CG.MARKS), cells.length / 2, 'marks lie on both sides of the border');
  let heard = -1, breach = -1, twin = null;
  for (let j = 0; j < 6000 && breach < 0; j++) {
    if (heard >= 0 && !twin) twin = copyOf(s);
    s.step(); if (twin) twin.step();
    const ev = s.drainEvents();
    for (let e = 0; e < ev.length; e += 4) { if (ev[e] === EVENT.HEARD && heard < 0) { heard = s.tick; assert.equal(ev[e + 1], 1); assert.equal(ev[e + 3], 0); } if (ev[e] === EVENT.BREACH) breach = s.tick; }
  }
  assert.ok(heard > 0 && breach > heard, `heard at ${heard}, through at ${breach}`);
  assert.equal(s.linked, true); assert.equal(twin.hash(), s.hash()); assert.equal(twin.linked, true);
  assert.notEqual(s.queenF[0][s.queen[1]], 0xFFFF, 'and there is a way from queen to queen');
  assert.equal(copyOf(s).linked, true, 'a loaded save knows the nests are joined');
});

test('The Wall: a raid sent under ground goes through the breach to the queen; before the breach it is refused', () => {
  const s = new Sim({ seed: 6, mission: 'wall' }), L = s.L, q = s.queen[1] - L.nestBase, under = [q % L.nw, Math.floor(q / L.nw)];
  s.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 3, under }); s.step();
  assert.equal(s.trLive.some(v => v), false, 'no way yet');
  { // its own tunnel, across the border but not through: no strike there, and the log keeps its own copy of the cell
    const t2 = new Sim({ seed: 6, mission: 'wall' }), run = rowRun(t2, 12).slice(0, -8), tip = [run[run.length - 2], 12];
    for (let j = 0; j < run.length; j += 2) t2.mat[L.nestBase + 12 * L.nw + run[j]] = MAT.OPEN;
    t2.recount(); t2.rebuildFields(); assert.equal(t2.linked, false); assert.equal(t2.owner(12 * L.nw + tip[0]), 1);
    t2.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 2, under: tip }); tip[0] = 0; assert.equal(t2.queue[t2.queue.length - 1].under[0], run[run.length - 2]);
    t2.step(); assert.equal(t2.trLive.some(v => v), false, 'the tip is not through');
    // and the rival does not count that tunnel as a place of its own to dig from
    t2.cache[14 * L.nw + tip[0]] = 2 * 10; const cr = cacheRun(t2, 1); assert.ok(cr.length);
    assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => t2.underF[1][L.nestBase + (cr[1] + ay) * L.nw + cr[0] + ax] !== 0xFFFF), 'the dig for a cache starts beside a cell its own ants can reach');
  }
  const cells = rowRun(s, 12); for (let j = 0; j < cells.length; j += 2) s.mat[L.nestBase + cells[j + 1] * L.nw + cells[j]] = MAT.OPEN;
  s.recount(); s.rebuildFields(); assert.equal(s.linked, true);
  for (let j = 0; j < 12; j++) s.spawn(0, CASTE.MAJOR, s.store[0]);
  s.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 3, under });
  let inside = 0;
  for (let j = 0; j < 3000 && !s.result; j++) { s.step(); let now = 0; for (let i = 0; i < s.n; i++) if (s.team[i] === 0 && s.hp[i] > 0 && s.layer[i] === 1 && s.caste[i] === CASTE.MAJOR && s.owner((s.y[i] >> 8) * L.nw + (s.x[i] >> 8)) === 1) now++; inside = Math.max(inside, now); }
  assert.ok(inside >= 6, `${inside} soldiers were in the rival's ground under it`);
  assert.equal(s.result, 1, 'and the queen fell');
  assert.equal(s.why, 1);
});

test('The Wall: the rival digs for the other nest, and a guard post where a breach comes in decides the fight', { timeout: 120000 }, () => {
  // Minds alone: two steady rivals join their nests.
  const m = new Host({ seed: 2, mission: 'wall', ai: { 0: 1, 1: 1 } }); let joined = false; while (!m.sim.result && m.sim.tick < 9600) { m.run(20); joined ||= m.sim.linked; }
  assert.equal(joined, true);
  // The same strike, with and without the answer: seat 0 digs and sends half its soldiers through at 6000.
  // (Every soldier at once breaks the post in two games of three: NOTES.md, rules version 11.)
  const fight = guard => {
    const meek = { mood: 0, meek: true, caches: false, breach: false, plug: false, grow: 0 }; // neither hill grows: the post alone is the difference
    const h = new Host({ seed: 3, mission: 'wall', ai: { 0: meek, 1: { ...meek, guard } } }), s = h.sim, L = s.L; let sent = false, posts = 0;
    while (!s.result && s.tick < 9600) {
      if (s.tick === 600) h.order({ team: 0, type: CMD.DIG, cells: rowRun(s, 12) });
      if (s.linked && !sent && s.tick >= 6000) { sent = true; posts = s.postCells[1].length; const q = s.queen[1] - L.nestBase; h.order({ team: 0, type: CMD.TRAIL, kind: KIND.RAID, level: 2, under: [q % L.nw, Math.floor(q / L.nw)] }); }
      h.run(1);
    }
    return { why: s.why, hp: s.g(1, CG.QUEEN_HP), posts };
  };
  const open = fight(false), held = fight(true);
  // Both defenders keep the usual post in the throat of the shaft, by the door. Only one answers the breach.
  assert.equal(open.hp, 0, 'a post by the door does not stop a strike that comes through the clay: the queen falls');
  assert.equal(held.posts - open.posts, 6, 'the rival posts its guard on the six cells where the tunnel comes in');
  assert.ok(held.hp > 0, 'and with it she lives');
});

test('The Wall: the rival\'s dig is a way through the clay, and the mouth is on the defender\'s side', () => {
  const s = new Sim({ seed: 1, mission: 'wall' }), L = s.L;
  for (const aim of [0, 1, 2]) { const run = breachRun(s, 0, 1, aim); assert.ok(run.length >= 40 && run.length <= 2 * 60, `aim ${aim}: ${run.length / 2} cells`); for (let j = 0; j < run.length; j += 2) assert.equal(s.mat[L.nestBase + run[j + 1] * L.nw + run[j]], MAT.CLAY); }
  assert.deepEqual(mouth(s, 1, 0, 6), []);
  { const run = breachRun(s, 0, 1), j = run.length - 6, k = run[j + 1] * L.nw + run[j]; s.mark[k] = 2; const round = breachRun(s, 0, 1); assert.ok(round.length); for (let i = 0; i < round.length; i += 2) assert.notEqual(round[i + 1] * L.nw + round[i], k, 'goes round clay the rival has marked'); s.mark[k] = 0; }
  const cells = rowRun(s, 12); for (let j = 0; j < cells.length; j += 2) s.mat[L.nestBase + cells[j + 1] * L.nw + cells[j]] = MAT.OPEN;
  s.recount(); s.rebuildFields();
  const at = mouth(s, 1, 0, 6); assert.equal(at.length, 12);
  for (let j = 0; j < at.length; j += 2) { assert.equal(at[j + 1], 12); assert.equal(s.owner(12 * L.nw + at[j]), 1); assert.equal(s.room[12 * L.nw + at[j]], 0); }
  assert.deepEqual(breachRun(s, 0, 1), [], 'joined: nothing more to dig');
  // A tunnel that comes straight into a room: the post goes on the way on from that room, not nowhere.
  for (let j = 0; j < cells.length; j += 2) { const k = cells[j + 1] * L.nw + cells[j]; if (s.owner(k) === 1) s.room[k] = ROOM.NURSERY; }
  const on = mouth(s, 1, 0, 6); assert.ok(on.length >= 2, 'a post beyond the room');
  for (let j = 0; j < on.length; j += 2) { const k = on[j + 1] * L.nw + on[j]; assert.equal(s.owner(k), 1); assert.equal(s.room[k], 0); assert.equal(s.mat[L.nestBase + k], MAT.OPEN); }
});

test('The Wall: on its own ground a colony takes a rival\'s dig mark over, so a mark cannot block its rooms', () => {
  const s = new Sim({ seed: 1, mission: 'wall' }), L = s.L, ex = s.door[1] % L.sw, cells = [ex - 8, 12, ex - 9, 12];
  s.order({ team: 0, type: CMD.DIG, cells }); s.step();
  assert.equal(s.g(0, CG.MARKS), 2);
  s.order({ team: 1, type: CMD.ROOM, kind: ROOM.NURSERY, dig: 1, cells }); s.step();
  assert.equal(s.g(0, CG.MARKS), 0); assert.equal(s.g(1, CG.MARKS), 2);
  assert.equal(s.room[12 * L.nw + ex - 8], ROOM.NURSERY);
  // And the digger's own unmark takes off only its own marks, there or at home.
  s.order({ team: 0, type: CMD.DIG, on: 0, cells }); s.step();
  assert.equal(s.g(1, CG.MARKS), 2);
});

test('The Wall: a plug packs a tunnel shut; it is slow and dear to dig out, and cannot wall the queen in', () => {
  const s = new Sim({ seed: 5, mission: 'wall', sugar: 60 }), L = s.L, cells = rowRun(s, 12);
  for (let j = 0; j < cells.length; j += 2) s.mat[L.nestBase + 12 * L.nw + cells[j]] = MAT.OPEN;
  s.recount(); s.rebuildFields(); assert.equal(s.linked, true);
  const mine = []; for (let j = 0; j < cells.length; j += 2) if (s.owner(12 * L.nw + cells[j]) === 1) mine.push(cells[j]);
  const x = mine[2], k = 12 * L.nw + x, sugar = s.g(1, CG.SUGAR);
  // not the rival's to pack, not the shaft, not a room
  s.order({ team: 0, type: CMD.FILL, cells: [x, 12] }); s.step(); assert.equal(s.mat[L.nestBase + k], MAT.OPEN);
  const dx = s.door[1] % L.sw; s.order({ team: 1, type: CMD.FILL, cells: [dx, 8] }); s.step(); assert.equal(s.mat[L.nestBase + 8 * L.nw + dx], MAT.OPEN, 'the shaft to the door stays open');
  s.order({ team: 1, type: CMD.FILL, cells: [dx, 11] }); s.step(); assert.equal(s.mat[L.nestBase + 11 * L.nw + dx], MAT.OPEN, 'a room cell is not packed');
  s.order({ team: 1, type: CMD.FILL, cells: [x, 12] }); s.step();
  assert.equal(s.mat[L.nestBase + k], MAT.CLAY); assert.equal(s.room[k], PLUG); assert.equal(s.linked, false); assert.equal(s.g(1, CG.SUGAR), sugar - C.PLUG_SUGAR);
  const twin = copyOf(s); assert.equal(twin.hash(), s.hash()); assert.equal(twin.room[k], PLUG);
  // Seat 0 digs it out: it takes far longer than clay, and costs more.
  const before = s.g(0, CG.SUGAR), eaten = () => 0; void eaten;
  s.order({ team: 0, type: CMD.DIG, cells: [x, 12] }); let t0 = s.tick, open = -1;
  for (let j = 0; j < 4000 && open < 0; j++) { s.step(); if (s.mat[L.nestBase + k] === MAT.OPEN) open = s.tick - t0; }
  assert.ok(open >= C.DIG_TICKS * C.PLUG_SLOW, `dug out in ${open} ticks`); assert.equal(s.room[k], 0); assert.equal(s.linked, true);
  // no more than a few at once
  // with the rival's diggers at the face, no packing it again
  s.order({ team: 1, type: CMD.FILL, cells: [mine[3], 12] }); s.step(); assert.equal(s.mat[L.nestBase + 12 * L.nw + mine[3]], MAT.OPEN, 'not in their faces');
  // no more than a few at once
  for (let j = 0; j < 6; j++) twin.order({ team: 1, type: CMD.FILL, cells: [mine[j], 12] }); twin.step();
  let n = 0; for (const mx of mine) if (twin.room[12 * L.nw + mx] === PLUG) n++; assert.equal(n, C.PLUGS_MAX);
});

test('Sappers: a colony with the node may dig for the other nest on any ground; one without may not', () => {
  const s = new Sim({ seed: 3, mission: 'crossing', tiers: false, traits: [['sappers'], []] }), L = s.L;
  assert.equal(s.mayBreach(0), true); assert.equal(s.mayBreach(1), false); assert.equal(s.mayPlug(), true);
  const x = L.nw - 20; s.order({ team: 0, type: CMD.DIG, cells: [x, 20] }); s.order({ team: 1, type: CMD.DIG, cells: [20, 20] }); s.step();
  assert.equal(s.mark[20 * L.nw + x], 1); assert.equal(s.mark[20 * L.nw + 20], 0);
  assert.equal(new Sim({ seed: 3, mission: 'crossing' }).mayPlug(), false);
});

test('Growth: the chamber grows for seeds and a pause in laying; the first growth takes a branch', () => {
  const s = new Sim({ seed: 4, mission: 'crossing', tiers: true, sugar: 100 }), L = s.L, row = TIERS.grow[0];
  const off = new Sim({ seed: 4, mission: 'crossing', sugar: 100, tiers: false }); off.order({ team: 0, type: CMD.GROW, branch: BRANCH.WAR }); off.step(); assert.equal(off.g(0, CG.GROW), 0, 'not without tiers');
  s.order({ team: 0, type: CMD.GROW }); s.step(); assert.equal(s.g(0, CG.GROW), 0, 'the first growth needs a branch');
  const sugar = s.g(0, CG.SUGAR);
  s.order({ team: 0, type: CMD.GROW, branch: BRANCH.DEEP }); s.step();
  assert.equal(s.g(0, CG.SUGAR), sugar - row.sugar); assert.equal(s.g(0, CG.BRANCH), BRANCH.DEEP); assert.ok(s.g(0, CG.GROW) > 0);
  s.order({ team: 0, type: CMD.GROW }); s.step(); assert.equal(s.g(0, CG.TIER), 0, 'one growth at a time');
  // she lays nothing while it is done
  const mid = copyOf(s); assert.equal(mid.hash(), s.hash());
  let told = null; while (s.g(0, CG.GROW) > 0) { s.step(); mid.step(); const ev = s.drainEvents(); assert.equal(ev.length % 4, 0); for (let k = 0; k < ev.length; k += 4) if (ev[k] === EVENT.TIER) told = ev.slice(k, k + 4); }
  assert.deepEqual(told, [EVENT.TIER, 0, 2, BRANCH.DEEP]);
  assert.equal(mid.hash(), s.hash(), 'a save in the middle of a growth carries on the same');
  assert.equal(s.g(0, CG.TIER), 1); assert.ok(s.stat[0].pupa < s.stat[1].pupa);
  assert.equal(s.g(1, CG.TIER), 0);
  const again = copyOf(s); assert.equal(again.stat[0].pupa, s.stat[0].pupa, 'a save keeps what the colony grew into'); assert.equal(again.hash(), s.hash());
  // the second growth takes a craft and no branch, and there is no third
  const bite = s.stat[0].bite[CASTE.MAJOR];
  s.order({ team: 0, type: CMD.GROW, craft: 1 }); s.step(); for (let j = 0; j < TIERS.grow[1].ticks + 2; j++) s.step();
  assert.equal(s.g(0, CG.CRAFT), 0, 'Legion is a War hill\'s craft: a Deep hill that asks for it has none'); assert.equal(s.stat[0].bite[CASTE.MAJOR], bite);
  s.cg[CG.CRAFT] = 4; s.restat(0); assert.equal(s.stat[0].garden, 2, 'Granary: a garden cell pays two'); assert.equal(s.stat[1].garden, 1);
  { const kept = copyOf(s); assert.equal(kept.stat[0].garden, 2, 'a save keeps the craft'); assert.equal(kept.hash(), s.hash()); }
  s.cg[CG.CRAFT] = 2; s.restat(0); assert.ok(s.stat[0].speed[CASTE.WORKER] > s.stat[1].speed[CASTE.WORKER]);
  assert.equal(s.g(0, CG.TIER), 2); assert.equal(s.g(0, CG.BRANCH), BRANCH.DEEP);
  const left = s.g(0, CG.SUGAR); s.order({ team: 0, type: CMD.GROW }); s.step(); assert.equal(s.g(0, CG.SUGAR), left); assert.equal(s.g(0, CG.GROW), 0);
  // a poor hill cannot
  const poor = new Sim({ seed: 4, mission: 'crossing', tiers: true, sugar: row.sugar }); poor.order({ team: 0, type: CMD.GROW, branch: BRANCH.WAR }); poor.step(); assert.equal(poor.g(0, CG.GROW), 0);
});

test('Growth: laying stops while the chamber grows', () => {
  const run = grow => { const s = new Sim({ seed: 4, mission: 'crossing', tiers: true, sugar: 100, eggs: 0, larvae: 0, pupae: 0 }); if (grow) s.order({ team: 0, type: CMD.GROW, branch: BRANCH.WAR }); for (let j = 0; j < 200; j++) s.step(); let n = 0; for (let b = 0; b < s.bn; b++) if (s.bTeam[b] === 0) n++; return n; };
  assert.equal(run(true), 0); assert.ok(run(false) > 5);
});

test('Growth: a branch opens its own things at the first growth, and the other branch\'s at the second', () => {
  const mk = () => new Sim({ seed: 4, mission: 'crossing', tiers: true, sugar: 200, traits: [['post', 'raiders', 'sappers'], ['post', 'raiders', 'sappers']] });
  const grow = (s, t, br) => { s.order({ team: t, type: CMD.GROW, branch: br }); const at = s.g(t, CG.TIER); for (let j = 0; j < 2000 && s.g(t, CG.TIER) === at; j++) s.step(); };
  const s = mk(), has = t => [s.mayPick(t), s.mayRoom(t, ROOM.POST), !!s.has(t, 'loot'), s.mayBreach(t)];
  assert.deepEqual(has(0), [false, false, false, false]); assert.equal(s.mayRoom(0, ROOM.STORE), true);
  s.order({ team: 0, type: CMD.PICK, caste: CASTE.SPITTER }); s.step(); assert.equal(s.g(0, CG.PICK), 0, 'no third caste at tier 1');
  grow(s, 0, BRANCH.WAR); grow(s, 1, BRANCH.DEEP);
  assert.deepEqual(has(0), [true, false, true, false]); assert.deepEqual(has(1), [false, true, false, false]);
  s.order({ team: 0, type: CMD.PICK, caste: CASTE.SPITTER }); s.order({ team: 1, type: CMD.PICK, caste: CASTE.WARDEN }); s.step(); assert.equal(s.g(0, CG.PICK), CASTE.SPITTER); assert.equal(s.g(1, CG.PICK), 0);
  assert.ok(s.stat[0].hp[CASTE.MAJOR] > s.stat[1].hp[CASTE.MAJOR], 'war: tougher soldiers'); assert.ok(s.stat[1].pupa < s.stat[0].pupa, 'deep: brood hatches sooner');
  grow(s, 0); grow(s, 1);
  assert.deepEqual(has(0), [true, true, true, true]); assert.deepEqual(has(1), [true, true, true, true]);
  assert.ok(s.stat[0].hp[CASTE.MAJOR] > s.stat[1].hp[CASTE.MAJOR], 'the branch keeps its own numbers'); assert.ok(s.stat[1].per[ROOM.STORE] > s.stat[0].per[ROOM.STORE]);
  // without tiers the nodes are open from the start, as before
  const old = new Sim({ seed: 4, mission: 'crossing', tiers: false, traits: [['post', 'raiders', 'sappers'], []] });
  assert.equal(old.mayRoom(0, ROOM.POST), true); assert.equal(!!old.has(0, 'loot'), true); assert.equal(old.mayBreach(0), true); assert.equal(old.mayPick(0), true);
});

test('Growth: a deep hill\'s stores and quarters hold more in the same cells', () => {
  const s = new Sim({ seed: 4, mission: 'crossing', tiers: true, sugar: 100 }), L = s.L, dx = s.door[0] % L.sw;
  const cells = []; for (let x = 1; x <= 4; x++) cells.push(dx + x, 8); s.order({ team: 0, type: CMD.ROOM, cells, kind: ROOM.REST, dig: true });
  for (let j = 0; j < 3000; j++) s.step();
  const before = s.g(0, CG.CAP_ADULTS) - C.REST_BASE, food = s.g(0, CG.CAP_FOOD); assert.ok(before > 0, 'quarters dug');
  s.order({ team: 0, type: CMD.GROW, branch: BRANCH.DEEP }); for (let j = 0; j < TIERS.grow[0].ticks + 2; j++) s.step();
  assert.equal(s.g(0, CG.CAP_ADULTS) - C.REST_BASE, (before / 4) * 6);
  // the stores really hold it: the cap and what the cells take are one number
  assert.equal(s.g(0, CG.CAP_FOOD), (food / 8) * 12);
  let room = 0; for (const k of s.bins[0]) room += s.binCap(0, k); assert.equal(room, s.g(0, CG.CAP_FOOD));
});

test('Growth: with growFreeze the brood waits while the chamber grows, and living soldiers toughen with a War hill', () => {
  const s = new Sim({ seed: 4, mission: 'crossing', tiers: true, growFreeze: true, sugar: 100 });
  const i = s.spawn(0, CASTE.MAJOR, s.door[0]); s.hp[i] -= 7; const hp = s.hp[i];
  const ages = () => { let a = 0; for (let b = 0; b < s.bn; b++) if (s.bTeam[b] === 0) a += s.bAge[b]; return a; }, mine = () => { let n = 0; for (let b = 0; b < s.bn; b++) if (s.bTeam[b] === 0) n++; return n; };
  s.order({ team: 0, type: CMD.GROW, branch: BRANCH.WAR }); s.step(); const a0 = ages(), n0 = mine();
  for (let j = 0; j < 100; j++) s.step();
  assert.equal(mine(), n0, 'none hatched, none laid'); assert.equal(ages(), a0, 'the brood did not age');
  while (s.g(0, CG.GROW) > 0) s.step();
  assert.equal(s.hp[i], hp + s.stat[0].hp[CASTE.MAJOR] - 40, 'a living soldier gains what a new one has, less her wounds');
  assert.equal(new Sim({ seed: 4, tiers: false }).mayGrow(0), -1); assert.ok(new Sim({ seed: 4, sugar: 5 }).mayGrow(0) > 2); assert.equal(new Sim({ seed: 4, sugar: 100 }).mayGrow(0), 0);
});

test('Growth: seeds that are counted but not in the store cells do not pay for a growth', () => {
  const s = new Sim({ seed: 4, mission: 'crossing', tiers: true, sugar: 100 });
  for (const k of s.bins[0]) s.binS[k] = Math.min(s.binS[k], 1); // the count still says 100
  assert.ok(s.mayGrow(0) > 1, 'and the colony is told so');
  s.order({ team: 0, type: CMD.GROW, branch: BRANCH.WAR }); s.step();
  assert.equal(s.g(0, CG.GROW), 0); assert.equal(s.g(0, CG.BRANCH), 0);
});

test('Growth: a Deep hill may dig fungus gardens, which pay seeds and cost housing; a War hill waits for its second growth', () => {
  const s = new Sim({ seed: 4, mission: 'crossing', tiers: true, sugar: 100 });
  assert.equal(s.mayRoom(0, ROOM.GARDEN), false);
  s.order({ team: 0, type: CMD.GROW, branch: BRANCH.DEEP }); s.order({ team: 1, type: CMD.GROW, branch: BRANCH.WAR });
  while (s.g(0, CG.GROW) > 0 || s.g(0, CG.TIER) === 0) s.step();
  assert.equal(s.mayRoom(0, ROOM.GARDEN), true); assert.equal(s.mayRoom(1, ROOM.GARDEN), false);
  assert.equal(new Sim({ seed: 4, mission: 'crossing', tiers: false }).mayRoom(0, ROOM.GARDEN), false);
  // paint three open cells of its own nest as garden
  const L = s.L, mine = []; for (let k = 0; k < s.room.length && mine.length < 3; k++) if (s.mat[L.nestBase + k] === MAT.OPEN && Math.floor(k / L.nw) >= 8 && s.owner(k) === 0 && !s.room[k] && L.nestBase + k !== s.store[0] && L.nestBase + k !== s.queen[0]) mine.push(k);
  const cap = s.g(0, CG.CAP_ADULTS), cells = mine.flatMap(k => [k % L.nw, Math.floor(k / L.nw)]);
  s.order({ team: 0, type: CMD.ROOM, cells, kind: ROOM.GARDEN }); s.step();
  assert.equal(s.gardens[0], 3); assert.equal(s.g(0, CG.CAP_ADULTS), cap - 3);
  s.take(0, FOOD.SUGAR, s.g(0, CG.SUGAR) - 5); // room in the stores for what it grows
  let paid = 0; for (let i = 0; i < 2 * C.GARDEN_EVERY; i++) { s.step(); const ev = s.drainEvents(); for (let k = 0; k < ev.length; k += 4) if (ev[k] === EVENT.GARDEN && ev[k + 1] === 0) paid += ev[k + 2]; }
  assert.ok(paid >= 3 && paid < 6, 'a seed a cell for each full minute it was a garden, and none for a part of one');
  const again = copyOf(s); assert.equal(again.gardens[0], 3); assert.equal(again.hash(), s.hash());
});

test('Growth: a full-grown hill mends its wounded inside its own nest', () => {
  const s = new Sim({ seed: 4, mission: 'crossing', tiers: true, sugar: 200 });
  const i = s.spawn(0, CASTE.MAJOR, s.queen[0]); s.hp[i] = 5;
  for (let n = 0; n < 200; n++) s.step(); assert.equal(s.hp[i], 5, 'not before');
  s.order({ team: 0, type: CMD.GROW, branch: BRANCH.WAR }); while (s.g(0, CG.TIER) < 1) s.step();
  s.cg[CG.SUGAR] += 0; s.order({ team: 0, type: CMD.GROW }); while (s.g(0, CG.TIER) < 2 && s.tick < 4000) s.step();
  assert.equal(s.g(0, CG.TIER), 2); const hp = s.hp[i]; for (let n = 0; n < 200; n++) s.step();
  assert.ok(s.hp[i] > hp || s.layer[i] !== 1 || s.hp[i] <= 0);
});

test('The rival falls back to a raid over the ground when it is joined under ground but may not strike there', () => {
  const s = new Sim({ seed: 3, mission: 'crossing', tiers: false }); s.linked = true;
  const orders = think(s, 1, { mood: 2 }); assert.ok(!orders.some(o => o.under), 'no order the sim would refuse');
});

test('The Hunt: the beetle bites the two nearest ants, takes harm from both hills, and a save carries on the same', () => {
  const s = new Host({ seed: 4, mission: 'hunt' }).sim, B = s.mission.beast, bc = s.beast[1];
  assert.equal(s.beast[0], B.hp); assert.ok(bc >= 0);
  const a = [s.spawn(0, CASTE.MAJOR, bc + 1), s.spawn(0, CASTE.MAJOR, bc + 1), s.spawn(0, CASTE.MAJOR, bc - 1), s.spawn(0, CASTE.WORKER, bc + 4 * s.L.sw)];
  const hp0 = a.map(i => s.hp[i]);
  const bites = [];
  for (let k = 0; k < B.every + 1; k++) { s.step(); const ev = s.drainEvents(); for (let j = 0; j < ev.length; j += 4) if (ev[j] === EVENT.BEAST_BIT) bites.push(ev[j + 2]); }
  assert.ok(bites.length > 0 && bites.every(n => n === B.hits), 'two ants a bite, not all three beside it');
  assert.ok(a.slice(0, 3).some((i, k) => s.hp[i] < hp0[k]));
  assert.equal(s.hp[a[3]], hp0[3], 'an ant four cells off is out of its reach');
  s.spawn(1, CASTE.MAJOR, bc - 2 * s.L.sw); s.spawn(1, CASTE.MAJOR, bc - 2 * s.L.sw);
  for (let k = 0; k < 60; k++) s.step();
  const h0 = s.g(0, CG.HARM), h1 = s.g(1, CG.HARM);
  assert.ok(h0 > 0 && h1 > 0, 'both hills have hurt it');
  assert.equal(B.hp - s.beast[0], h0 + h1, 'its lost health is the two hills\' harm');
  const b = copyOf(s); assert.equal(b.hash(), s.hash());
  for (let k = 0; k < 200; k++) { s.step(); b.step(); }
  assert.equal(b.hash(), s.hash()); assert.equal(b.beast[0], s.beast[0]);
});

test('The Hunt: the fall ends nothing; the hill that hurt it more starts ahead, and forty loads of meat home win', () => {
  const s = new Host({ seed: 4, mission: 'hunt' }).sim, bc = s.beast[1], G = s.mission.goals;
  assert.equal(s.fallen, false); assert.equal(s.carried(0), 0);
  s.cg[1 * CG.SIZE + CG.HARM] = 900; s.cg[0 * CG.SIZE + CG.HARM] = 300; s.beast[0] = 5;
  s.spawn(0, CASTE.MAJOR, bc + 1);
  for (let k = 0; k < 60 && !s.fallen; k++) s.step();
  assert.equal(s.fallen, true); assert.equal(s.result, 0, 'the body is the prize, not the kill');
  assert.equal(s.carried(1), G.lead, 'the last bite does not decide the head start: the harm does'); assert.equal(s.carried(0), 0);
  const b = copyOf(s); assert.equal(b.hash(), s.hash()); assert.equal(b.carried(1), G.lead);
  s.cg[0 * CG.SIZE + CG.LOADS_P] += 50; s.step(); assert.equal(s.result, 0, 'other meat does not count');
  s.cg[0 * CG.SIZE + CG.MEAT0] = G.carry - 1; s.step(); assert.equal(s.result, 0);
  s.cg[0 * CG.SIZE + CG.MEAT0] += 1; s.step();
  assert.equal(s.result, 1); assert.equal(s.deeds(0)[0], true); assert.equal(s.deeds(1)[0], false);
});

for (const free of [0, 1]) {
  test(`The Hunt: workers can deliver the carcass with ${free} free pile slots at the fall`, () => {
    const s = new Host({ seed: 4, mission: 'hunt' }).sim, bc = s.beast[1], G = s.mission.goals, sw = s.L.sw;
    const filled = s.pileCell.length - free;
    s.pileCell.fill(-1); s.pileAmount.fill(0); s.pileKind.fill(FOOD.SUGAR);
    for (let p = 0; p < filled; p++) { s.pileCell[p] = sw * 4 + p + 1; s.pileAmount[p] = p + 1; }
    s.cg[CG.SIZE + CG.HARM] = 900; s.beast[0] = 5;
    s.spawn(0, CASTE.MAJOR, bc + 1);
    for (let k = 0; k < 60 && !s.fallen; k++) s.step();
    assert.equal(s.fallen, true); assert.equal(s.result, 0, 'the body is the prize, not the kill');
    const carcass = s.pileNear(bc);
    assert.ok(carcass >= 0, 'the carcass must have a food pile');
    // It fell on the middle line: half its meat on either side of it.
    const meat = [...s.pileKind.keys()].filter(p => s.pileAmount[p] > 0 && s.pileKind[p] === FOOD.PROTEIN);
    assert.deepEqual(meat.map(p => s.pileCell[p]).sort((a, b) => a - b), [bc - 1, bc]);
    assert.deepEqual(meat.map(p => s.pileAmount[p]), [s.mission.beast.meat / 2, s.mission.beast.meat / 2]);
    s.order({ team: 0, type: CMD.TRAIL, kind: KIND.FORAGE, level: 3, points: [bc % sw, Math.floor(bc / sw)] });
    for (let i = 0; i < 20; i++) s.spawn(0, CASTE.WORKER, s.store[0]);
    while (s.tick < 3000 && !s.result) s.step();
    assert.ok(s.carried(0) >= G.carry);
    assert.equal(s.result, 1);
  });
}

test('The Hunt: two rivals play it to an end, and other missions have no beast', () => {
  const h = new Host({ seed: 2, mission: 'hunt', ai: { 0: 1, 1: 1 } }).run(9700);
  assert.ok(h.sim.result > 0); assert.ok(h.sim.g(0, CG.HARM) + h.sim.g(1, CG.HARM) > 0);
  const o = new Host({ seed: 2 }).sim; assert.equal(o.beast[1], -1); assert.equal(o.beast[0], 0);
});

test('The Narrows has soft ground: a cell of clay takes half the time and no seed; other missions keep the full price', () => {
  const a = new Sim({ mission: 'narrows' }), b = new Sim({ mission: 'wall' });
  assert.deepEqual([a.cfg.digTicks, a.cfg.digSugar], [60, 0]);
  assert.deepEqual([b.cfg.digTicks, b.cfg.digSugar], [C.DIG_TICKS, C.DIG_SUGAR]);
});

test('a mission starts in the nests an earlier one left: rooms kept, nothing near the line between the hills', () => {
  const a = new Host({ seed: 4, ai: { 0: 1, 1: 1 }, mission: 'crossing' }).run(3000).sim, nests = a.nests();
  assert.ok(nests[0].length / 3 > 80 && nests[1].length / 3 > 80, 'both bots dug');
  const fresh = new Sim({ seed: 4, mission: 'frost' }), b = new Sim({ seed: 4, mission: 'frost', nests });
  for (let t = 0; t < TEAMS; t++) {
    assert.ok(b.g(t, CG.CAP_BROOD) + b.g(t, CG.CAP_FOOD) > fresh.g(t, CG.CAP_BROOD) + fresh.g(t, CG.CAP_FOOD), 'the kept rooms count');
    assert.equal(b.g(t, CG.CAP_ADULTS), fresh.g(t, CG.CAP_ADULTS), 'quarters are not kept: housing is each mission\'s choice');
    assert.deepEqual(b.nests()[t], nests[t].map((v, j) => (j % 3 === 2 && v > ROOM.NURSERY ? 0 : v)), 'the same nest, but for rooms that must be earned');
  }
  assert.equal(b.g(0, CG.ADULTS), fresh.g(0, CG.ADULTS)); assert.equal(b.g(0, CG.SUGAR), fresh.g(0, CG.SUGAR)); // ants and food are the mission's own
  // Seats that change sides keep their own nests; a cell near the line between the hills is not kept.
  const mid = b.L.sw >> 1, far = mid - (b.door[0] % b.L.sw) - 2, c = new Sim({ seed: 4, mission: 'frost', nests: [[far, 20, 0], null] });
  assert.equal(c.mat[c.L.nestBase + 20 * c.L.nw + mid - 2], MAT.CLAY);
  // A kept nursery with no way to the queen is clay again, and is not counted.
  const lone = new Sim({ seed: 4, mission: 'frost', nests: [[20, 40, ROOM.NURSERY, 21, 40, ROOM.NURSERY], null] });
  assert.equal(lone.mat[lone.L.nestBase + 40 * lone.L.nw + (lone.door[0] % lone.L.sw) + 20], MAT.CLAY);
  assert.equal(lone.g(0, CG.CAP_BROOD), fresh.g(0, CG.CAP_BROOD));
  assert.equal(MISSIONS.frost.from, 'crossing'); assert.equal(MISSIONS.hunt.from, undefined);
});

test('the fork in the road: the mission left for later starts changed', () => {
  assert.deepEqual(ROAD.pair, ['hunt', 'stones']);
  const hunt = new Sim({ seed: 2, mission: 'hunt', ...ROAD.late.hunt });
  assert.equal(hunt.beast[0], 4200); assert.equal(new Sim({ seed: 2, mission: 'hunt', harmBy: [0, ROAD.late.hunt.foeHarm] }).g(1, CG.HARM), 400); assert.equal(new Sim({ seed: 2, mission: 'hunt' }).beast[0], MISSIONS.hunt.beast.hp);
  const stones = new Sim({ seed: 2, mission: 'stones', pointsBy: [0, ROAD.late.stones.foePoints] });
  assert.equal(stones.g(1, CG.POINTS), 40); assert.equal(stones.g(0, CG.POINTS), 0);
});

test('a nest visitor: it eats from stores near the door, stores past its reach are safe, and a save in the middle carries on the same', () => {
  const pest = { at: [200, 2000], warn: 100, hp: 5000, every: 10, fill: 6, reach: 16, step: 8, bite: 8, biteEvery: 20, press: 4, meat: 20 };
  const a = new Sim({ seed: 7, mission: 'frost', pest }), plain = new Sim({ seed: 7, mission: 'frost' });
  for (let k = 0; k < 150; k++) { a.step(); plain.step(); }
  assert.equal(a.pest[0], 0, 'not yet');
  let mid = null;
  for (let k = 0; k < 1300; k++) { a.step(); if (a.tick === 420) mid = a.save(); }
  assert.equal(a.pest[5], 6, 'it ate its fill from the porch store'); assert.equal(a.pest[8 + 5], 6, 'and so did the rival\'s');
  assert.equal(a.pest[7], 1); assert.equal(a.pest[0], 0, 'and it has gone'); assert.ok(a.g(0, CG.LOST) >= 6);
  const b = Sim.load(mid); while (b.tick < a.tick) b.step();
  assert.equal(b.hash(), a.hash(), 'a save taken while it ate carries on the same');
  // With no food within its reach it turns round: a bot that keeps its stores deep loses nothing, the plain bot beside it does.
  const h = new Host({ seed: 7, mission: 'frost', ai: { 0: { mood: 1, deep: true }, 1: { mood: 1 } }, pest: { ...pest, at: [2400], fill: 30 } }).run(3600).sim;
  assert.equal(h.pest[7], 1); assert.equal(h.pest[8 + 7], 1, 'it came to both');
  assert.equal(h.pest[5], 0, 'deep stores: nothing eaten'); assert.ok(h.pest[8 + 5] >= 20, 'a porch store: it fed');
  assert.deepEqual([...plain.pest], [0, -1, 0, 0, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0, 0], 'no visitor unless asked for');
});

test('a second door: opened from a tunnel, trails start at the nearer door, it saves, and a kept one opens again', () => {
  const sim = new Sim({ seed: 3, mission: 'crossing', sideDoor: 1 }), L = sim.L, dx = sim.door[0] % L.sw, dy = Math.floor(sim.door[0] / L.sw), ox = dx + 12;
  const run = n => { for (let i = 0; i < n; i++) sim.step(); };
  sim.order({ team: 0, type: CMD.DOOR, x: ox }); run(2);
  assert.equal(sim.side[0], -1, 'no door over solid clay');
  for (let x = dx + 1; x <= ox; x++) sim.mat[L.nestBase + 2 * L.nw + x] = 0; // a tunnel along the third row
  sim.cg[CG.SUGAR] = 60; sim.dirty = true;
  sim.order({ team: 0, type: CMD.DOOR, x: dx + 3 }); run(2);
  assert.equal(sim.side[0], -1, 'not this near the first door');
  sim.order({ team: 0, type: CMD.DOOR, x: ox }); run(2);
  assert.equal(sim.side[0], dy * L.sw + ox); assert.equal(sim.link[sim.side[0]], L.nestBase + ox);
  sim.order({ team: 0, type: CMD.DOOR, x: ox + 4 }); run(2);
  assert.equal(sim.side[0], dy * L.sw + ox, 'one second door');
  sim.order({ team: 0, type: CMD.TRAIL, kind: 1, level: 2, points: [ox + 10, dy] }); sim.order({ team: 0, type: CMD.TRAIL, kind: 1, level: 2, points: [dx - 10, dy] }); run(2);
  const starts = []; for (let k = 0; k < TRAILS; k++) if (sim.trLive[k]) starts.push(sim.trPath[k * PATH_MAX]);
  assert.deepEqual(starts.sort((a, b) => a - b), [sim.door[0], sim.side[0]].sort((a, b) => a - b));
  run(300); const mid = sim.save(), again = Sim.load(mid);
  assert.equal(again.link[again.side[0]], L.nestBase + ox);
  run(400); for (let i = 0; i < 400; i++) again.step();
  assert.equal(again.hash(), sim.hash());
  const next = new Sim({ seed: 4, mission: 'frost', nests: sim.nests(), sides: [ox, -1] });
  assert.equal(next.side[0], dy * L.sw + ox); assert.equal(next.side[1], -1);
  const plain = new Sim({ seed: 3, mission: 'crossing' }); for (let x = dx + 1; x <= ox; x++) plain.mat[L.nestBase + 2 * L.nw + x] = 0;
  plain.cg[CG.SUGAR] = 60; plain.order({ team: 0, type: CMD.DOOR, x: ox }); plain.step(); plain.step();
  assert.equal(plain.side[0], -1, 'no second door without the trait or the option');
});

for (const [seed, x, target] of [[6, 7, [7, 57]], [2208, 26, [28, 56]]]) test(`a paid second door opens through new stones in seed ${seed}`, () => {
  const crossing = new Sim({ seed: 1, mission: 'crossing', sideDoor: 1, sugar: 70 });
  const { L } = crossing, y = 56, surface = y * L.sw + x, shaft = L.nestBase + x;
  for (let col = x; col < crossing.door[0] % L.sw; col++) crossing.mat[L.nestBase + 2 * L.nw + col] = MAT.OPEN;
  crossing.apply({ team: 0, type: CMD.DOOR, x });
  assert.equal(crossing.side[0], surface);
  const bare = new Sim({ seed, mission: 'frost' });
  assert.equal(bare.mat[surface], MAT.STONE);
  const frost = new Sim({ seed, mission: 'frost', nests: crossing.nests(), sides: [x, -1] });
  assert.equal(frost.side[0], surface);
  assert.equal(frost.link[surface], shaft);
  assert.equal(frost.link[shaft], surface);
  frost.apply({ team: 0, type: CMD.TRAIL, kind: KIND.FORAGE, points: target });
  assert.equal(frost.trLive[0], 1, 'a trail can reach open ground from the restored door');
  assert.equal(frost.trPath[0], surface);
  const worker = frost.spawn(0, CASTE.WORKER, shaft);
  frost.tr[worker] = 0;
  frost.task[worker] = TASK.OUT;
  frost.step();
  assert.equal(frost.layer[worker], SURFACE, 'a worker traverses the restored link');
  assert.equal(frost.cellOf(worker), surface);
});

test('High Summer: food keeps falling, told beforehand, the same on both sides, and a save carries on the same', () => {
  const h = new Host({ seed: 5, mission: 'summer' }), s = h.sim, sw = s.L.sw, fl = s.cfg.falls, falls = [];
  while (s.tick < fl.from + 2 * fl.every + 2) { h.run(1); const ev = h.drain(); for (let k = 0; k < ev.length; k += 4) if (ev[k] === EVENT.FALL) falls.push([s.tick, ev[k + 1], ev[k + 2], ev[k + 3]]); }
  const told = falls.filter(f => f[3] === 0), landed = falls.filter(f => f[3] > 0);
  assert.equal(told.length, 5); assert.equal(landed.length, 5); // two pairs and one fall on a ford
  assert.equal(told[0][0], fl.from - fl.warn); assert.equal(landed[0][0], fl.from);
  assert.deepEqual(told.map(f => [f[1], f[2]]), landed.map(f => [f[1], f[2]])); // what was told is what falls, where it was told
  assert.equal(landed[0][1] % sw, sw - 1 - (landed[1][1] % sw)); assert.equal(Math.floor(landed[0][1] / sw), Math.floor(landed[1][1] / sw)); // a pair is mirrored
  assert.ok(Math.abs((landed[4][1] % sw) - (sw >> 1)) <= 3); assert.equal(landed[4][2], FOOD.PROTEIN); assert.equal(landed[4][3], fl.mid); // the third is on a ford, and is meat
  let on = 0; for (let p = 0; p < s.pileAmount.length; p++) if (s.pileAmount[p] > 0 && s.pileCell[p] === landed[4][1]) on = s.pileAmount[p];
  assert.equal(on, fl.mid);
  // Nothing of the falls is kept in a save: a hill loaded before a fall gets the same fall.
  const a = new Host({ seed: 5, mission: 'summer', ai: { 0: 1, 1: 1 } }).run(fl.from - 50).sim;
  const b = Sim.load(JSON.parse(JSON.stringify(a.save(), (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v))));
  for (let k = 0; k < 400; k++) { a.step(); b.step(); }
  assert.equal(a.hash(), b.hash());
  // The seven older missions have no falls, no truce and no reserve.
  for (const m of Object.values(MISSIONS)) if (m.id !== 'summer') { const c = new Sim({ mission: m.id }).cfg; assert.ok(!c.falls && !c.truce && !c.reserve, m.id); }
});

test('High Summer: until noon no raid goes down the other door and no queen is hurt; a hill with no workers raises some', () => {
  const s = new Host({ seed: 2, mission: 'summer', ai: { 0: 2, 1: 0 } }).run(9590).sim;
  assert.equal(s.cfg.truce, 9600); assert.equal(s.result, 0);
  for (const t of [0, 1]) assert.equal(s.g(t, CG.QUEEN_HP), s.cfg.queenHp, 'no queen is hurt before noon');
  for (let i = 0; i < s.n; i++) if (s.hp[i] > 0 && s.layer[i] === 1) assert.equal(s.owner(s.cellOf(i) - s.L.nestBase), s.team[i], 'no ant is under the other hill before noon');
  // The queen's reserve: every worker dead and no meat in the store, and there are workers again a while later.
  const r = new Sim({ seed: 4, mission: 'summer' });
  for (let i = 0; i < r.n; i++) if (r.team[i] === 0) r.hp[i] = 0;
  r.anyDead = true; r.cg[CG.PROTEIN] = 0; for (let k = 0; k < r.binP.length; k++) if (r.owner(k) === 0) r.binP[k] = 0;
  for (let k = 0; k < 2400; k++) r.step();
  assert.ok(r.g(0, CG.ADULTS) >= 6, `a hill left with no ants has ${r.g(0, CG.ADULTS)} again`);
  const plain = new Sim({ seed: 4, mission: 'summer', reserve: false });
  for (let i = 0; i < plain.n; i++) if (plain.team[i] === 0) plain.hp[i] = 0;
  plain.anyDead = true; plain.cg[CG.PROTEIN] = 0; for (let k = 0; k < plain.binP.length; k++) if (plain.owner(k) === 0) plain.binP[k] = 0;
  for (let k = 0; k < 2400; k++) plain.step();
  assert.ok(plain.g(0, CG.ADULTS) < r.g(0, CG.ADULTS), 'without the reserve it raises fewer');
});

// ---- 2026-11-28: a rival with a person's manners, free tunnels, and the pile an idle hill should walk to ----
import { act, freePile, MANNERS } from '../war/ai.js';
import { WHY } from '../war/sim.js';

test('Manners: a natural rival waits before its first order, gives two a second at most, and plays the same every time', () => {
  const play = mind => { const h = new Host({ seed: 7, mission: 'crossing', ai: { 1: mind } }), s = h.sim, order = h.order.bind(h), by = new Map(); let first = -1, bent = 0, trails = 0;
    h.order = o => { if (o.team === 1) { if (first < 0) first = s.tick; if (o.type !== CMD.RALLY) by.set(s.tick, (by.get(s.tick) ?? 0) + 1); if (o.type === CMD.TRAIL && o.points) { trails++; if (o.points.length > 2) bent++; } } return order(o); };
    h.run(4800); return { first, most: Math.max(...by.values()), bent, trails, hash: s.hash(), live: [0, 1, 2, 3, 4, 5].filter(k => s.trLive[TRAILS + k]).length, loads: s.g(1, CG.LOADS_S) + s.g(1, CG.LOADS_P) }; };
  const sharp = play(1), a = play({ mood: 1, natural: true }), b = play({ mood: 1, natural: true });
  assert.equal(sharp.first, 0, 'the plain mind orders at the first tick');
  assert.ok(a.first >= MANNERS.open[1] && a.first <= MANNERS.open[1] + 40, `first order at ${a.first}`);
  assert.ok(a.most <= MANNERS.cap, `${a.most} orders in one beat`);
  assert.ok(a.bent > 0 && a.bent < a.trails, `${a.bent} of ${a.trails} trails bent: some, not all`);
  assert.ok(a.live >= 2, 'its trails are laid: a bend the ground refuses does not stop it');
  assert.equal(a.hash, b.hash, 'no dice: the same seed plays the same');
  assert.ok(a.loads * 10 >= sharp.loads * 8, `it carries ${a.loads} loads to the plain mind's ${sharp.loads}: manners, not a handicap`);
});

test('Manners: a mind without manners is the plain mind, and one with them gives no order at the first tick', () => {
  const h = new Host({ seed: 3, mission: 'crossing', ai: {} }), s = h.sim;
  assert.deepEqual(act(s, 1, 1), think(s, 1, 1));
  assert.deepEqual(act(s, 1, { mood: 2 }), think(s, 1, { mood: 2 }));
  assert.deepEqual(act(s, 1, { mood: 1, natural: true }), [], 'the opening: nothing yet');
});

test('Digging: a plain tunnel costs nothing, a room cell costs a seed, and a room on a free tunnel costs the seed then', () => {
  const start = () => { const s = new Sim({ seed: 4 }), L = s.L; let cell = null;
    for (let y = 4; y < L.nh - 2 && !cell; y++) for (let x = 2; x < L.nw - 2 && !cell; x++) { const k = y * L.nw + x; if (s.owner(k) === 0 && s.mat[L.nestBase + k] === MAT.CLAY && s.mat[L.nestBase + k - 1] === MAT.OPEN && !s.room[k - 1]) cell = [x, y]; }
    return { s, cell, k: cell[1] * L.nw + cell[0] }; };
  const run = (s, k) => { for (let i = 0; i < 1200 && (s.mark[k] || !i); i++) s.step(); };
  const none = start(), tunnel = start(), room = start();
  tunnel.s.order({ team: 0, type: CMD.DIG, cells: tunnel.cell }); room.s.order({ team: 0, type: CMD.ROOM, cells: room.cell, kind: ROOM.STORE, dig: 1 });
  run(tunnel.s, tunnel.k); run(room.s, room.k); while (none.s.tick < tunnel.s.tick) none.s.step();
  assert.equal(tunnel.s.mat[tunnel.s.L.nestBase + tunnel.k], MAT.OPEN, 'the tunnel is dug');
  assert.equal(tunnel.s.g(0, CG.SUGAR), none.s.g(0, CG.SUGAR), 'and cost nothing');
  assert.equal(tunnel.s.bare[tunnel.k], 1);
  const idle = start(); while (idle.s.tick < room.s.tick) idle.s.step();
  assert.equal(room.s.mat[room.s.L.nestBase + room.k], MAT.OPEN, 'the room cell is dug');
  assert.equal(room.s.g(0, CG.SUGAR), idle.s.g(0, CG.SUGAR) - 1, 'for a seed');
  assert.equal(room.s.bare[room.k], 0);
  // A room on the free tunnel: the seed is paid at once; without seeds to spare the cell stays tunnel, and the order says why.
  const s = tunnel.s, before = s.g(0, CG.SUGAR); s.drainEvents();
  s.cg[CG.SUGAR] = C.DIG_KEEP; s.order({ team: 0, type: CMD.ROOM, id: 5, cells: tunnel.cell, kind: ROOM.STORE }); s.step();
  assert.equal(s.room[tunnel.k], ROOM.NONE);
  { const ev = s.drainEvents(); let why = 0; for (let j = 0; j < ev.length; j += 4) if (ev[j] === EVENT.REJECTED && ev[j + 2] === 5) why = ev[j + 3]; assert.equal(why, WHY.SEEDS, 'refused for seeds'); }
  s.cg[CG.SUGAR] = before; s.order({ team: 0, type: CMD.ROOM, cells: tunnel.cell, kind: ROOM.STORE }); s.step();
  assert.equal(s.room[tunnel.k], ROOM.STORE); assert.equal(s.bare[tunnel.k], 0);
  assert.ok(s.g(0, CG.SUGAR) <= before - 1, 'the seed is paid when the room is painted');
  s.order({ team: 0, type: CMD.ROOM, cells: tunnel.cell, kind: ROOM.NONE }); s.step(); const then = s.g(0, CG.SUGAR);
  s.order({ team: 0, type: CMD.ROOM, cells: tunnel.cell, kind: ROOM.REST }); s.step();
  assert.ok(s.g(0, CG.SUGAR) >= then - 0 - 1 && s.room[tunnel.k] === ROOM.REST && s.bare[tunnel.k] === 0, 'paid once: painting it again is free');
});

test('Idle workers: the pile worth a trail is the nearest one no forage trail of the colony ends by', () => {
  const s = new Sim({ seed: 3, mission: 'crossing' }), sw = s.L.sw, first = freePile(s, 0);
  assert.ok(first >= 0 && s.doorF[0][first] < 0xFFFF);
  s.order({ team: 0, type: CMD.TRAIL, kind: KIND.FORAGE, level: 2, points: [first % sw, Math.floor(first / sw)] }); s.step();
  const next = freePile(s, 0);
  assert.ok(next >= 0 && next !== first && s.doorF[0][next] >= s.doorF[0][first], 'the next nearest, not the one a trail already reaches');
  for (let p = 0; p < s.pileAmount.length; p++) s.pileAmount[p] = Math.min(s.pileAmount[p], 5);
  assert.equal(freePile(s, 0), -1, 'scraps are not worth a trail');
});

test('a war save without a queue survives plain JSON, but pre-combat-fix saves cannot resume', () => {
  const s = new Sim({ seed: 1 });
  const saved = JSON.parse(JSON.stringify(s.save()));
  assert.throws(() => Sim.load({ ...saved, v: 8 }), /save is version 8/);
  assert.throws(() => Sim.load({ ...saved, v: 9 }), /save is version 9/); // its map gave one hill the nearer food
  assert.equal(saved.v, WAR_VERSION);
  assert.equal('queue' in saved, false);
  assert.equal(Sim.load(saved).hash(), s.hash());
});

test('queued orders survive a save in tick and insertion order, independent of the live queue', () => {
  const sim = new Sim({ seed: 1 });
  sim.order({ tick: 15, team: 0, type: CMD.DIET, share: 2 });
  sim.order({ tick: 0, team: 0, type: CMD.TRAIL, points: [27, 49] });
  sim.order({ tick: 15, team: 0, type: CMD.DIET, share: 1 });
  const saved = sim.save(), direct = Sim.load(saved);
  assert.deepEqual(direct.queue, sim.queue);
  assert.notEqual(saved.queue[0].points, sim.queue[0].points);
  assert.notEqual(direct.queue[0].points, saved.queue[0].points);
  const json = Sim.load(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(json.queue, sim.queue);
  for (let t = 0; t < 250; t++) {
    sim.step(); direct.step(); json.step();
    if ([0, 14, 15, 249].includes(t)) {
      assert.equal(direct.hash(), sim.hash());
      assert.equal(json.hash(), sim.hash());
    }
  }
  assert.equal(json.g(0, CG.DIET), 1);
  assert.equal(Sim.load(saved).queue.length, 3);
});

test('a restored replay agrees through the same-tick store deliveries on The Crossing', () => {
  // lab-5w7.67. On tick 193 seven loads find their nearest cell full.
  // Retrying those deliveries would change the version 8 replay.
  const run = new Host({ seed: 1, ai: { 0: 1, 1: 1 } }).run(194);
  assert.equal(run.sim.hash(), 2181039236);
  const replay = new Sim({ seed: 1 });
  for (const order of run.log) replay.order(order);
  while (replay.tick < 193) replay.step();
  const restored = Sim.load(JSON.parse(JSON.stringify(replay.save())));
  restored.step();
  assert.equal(restored.hash(), run.sim.hash());
});

test('no mission lays anything nearer to one hill than to the other', () => {
  for (const mission of Object.keys(MISSIONS)) for (const seed of [1, 2, 3]) {
    const s = new Sim({ seed, mission }), L = s.L, sw = L.sw;
    const far = (t, c) => Math.abs((c % sw) - (s.door[t] % sw)) + Math.abs(Math.floor(c / sw) - Math.floor(s.door[t] / sw));
    const said = f => [0, 1].map(t => f(t).sort((a, b) => a - b).join());
    const food = said(t => [...s.pileCell.keys()].filter(p => s.pileAmount[p] > 0).map(p => far(t, s.pileCell[p]) * 4096 + s.pileAmount[p] * 2 + s.pileKind[p]));
    assert.equal(food[0], food[1], `${mission}: food`);
    const things = [...s.sites, ...(s.beast[0] > 0 ? [s.beast[1]] : [])], stood = said(t => things.map(c => far(t, s.ownCell(t, c))));
    assert.equal(stood[0], stood[1], `${mission}: stones and beetle`);
    // The two nests are copies, not mirror images, so the caches must be too.
    const caches = [0, 1].map(t => [...s.cache.keys()].filter(k => s.cache[k] && s.owner(k) === t).map(k => k - (s.door[t] % sw) + ':' + s.cache[k]).join());
    assert.ok(caches[0]); assert.equal(caches[0], caches[1], `${mission}: caches`);
  }
});

test('a stone on the middle line is held from the same distance on either side', () => {
  const held = (dx) => { const s = new Sim({ seed: 1, mission: 'stones' }), c = s.sites[0]; for (let k = 0; k < 4; k++) s.task[s.spawn(0, CASTE.MAJOR, c + dx)] = 0; s.paySites(); return s.siteHold[0]; };
  assert.deepEqual([-5, -4, -1, 0, 3, 4].map(held), [-1, 0, 0, 0, 0, -1]); // four cells either side of a line between -1 and 0
});
