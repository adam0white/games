import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, HZ, C } from './sim.js';
import { MAP_IDS } from './maps.js';

function step(s, n) {
  for (let i = 0; i < n; i++) s.step();
}

test('both sides can recover a drop, temporary gnats and workers cannot', () => {
  const s = new Sim();
  const d = s.honey;
  s.spawn('gnat', 0, d.x, d.y);
  s.spawn('worker', 0, d.x, d.y, { state: 'idle' });
  step(s, d.ready);
  assert.equal(d.carrier, 0);
  const flier = s.spawn('wasp', 0, d.x, d.y);
  s.step();
  assert.equal(d.carrier, flier.id);
  assert.ok(s.canHit(s.stat('soldier'), flier));
  const water = s.block.indexOf(2);
  assert.ok(water >= 0);
  flier.x = (water % s.gw + 0.5) * 2;
  flier.y = (Math.floor(water / s.gw) + 0.5) * 2;
  s.damage(null, flier, flier.hp);
  s.step();
  assert.equal(d.carrier, 0);
  assert.equal(s.blockedAt(d.x, d.y), false);
  const thief = s.spawn('soldier', 1, d.x, d.y);
  step(s, HZ / 2);
  assert.equal(d.carrier, thief.id);
  assert.equal(s.teams[1].stats.steals, 1);
});

test('each delivery launches one delayed strike, three collapse even a fresh hill', () => {
  for (const mut of [[], ['sudden']]) {
    const s = new Sim({ mut }), d = s.honey, h = s.hills[1];
    for (let n = 1; n <= 3; n++) {
      const before = h.hp;
      // Isolate the scoring rule from the journey and from any fighting.
      const u = s.spawn('soldier', 0, s.teams[0].home.x, s.teams[0].home.y);
      d.carrier = u.id; d.ready = s.tick;
      step(s, C.swarmFlight * HZ);
      assert.equal(h.hp, before);
      s.step();
      assert.equal(h.hp, before - Math.ceil(h.maxHp / 3));
      assert.equal(s.teams[0].stats.honey, n);
      assert.equal(s.over?.winner, n === 3 ? 0 : undefined);
    }
  }
});

test('unopposed escorts actually get home on every map, even without powers', () => {
  for (const map of MAP_IDS) for (const team of [0, 1]) {
    const s = new Sim({ map, seed: 11 });
    s.cmd({ t: 'opener', team, kind: 'raid' });
    step(s, 40 * HZ);
    assert.ok(s.teams[team].stats.honey >= 1, map + ' team ' + team);
  }
});

test('rally replaces the escort order for future hatches, calling them back restores it', () => {
  const s = new Sim();
  s.cmd({ t: 'opener', team: 0, kind: 'harvest' });
  s.cmd({ t: 'rally', team: 0, ...s.stumps[1] });
  s.cmd({ t: 'train', team: 0, kind: 'soldier' });
  step(s, 4 * HZ);
  const soldier = s.units.at(-1);
  assert.equal(soldier.kind, 'soldier');
  assert.equal(soldier.state, 'amove');
  s.cmd({ t: 'escort', team: 0 });
  s.step();
  assert.equal(soldier.state, 'escort');
  assert.ok(s.units.filter(u => u.kind === 'worker').every(u => u.state === 'harvest'));
});

test('Siege and Last Stand keep separate win conditions', () => {
  for (const mode of ['siege', 'laststand']) {
    const s = new Sim({ mode });
    s.cmd({ t: 'opener', team: 0, kind: 'raid' });
    step(s, 21 * HZ);
    assert.equal(s.honey, null);
    assert.equal(s.wave, mode === 'laststand' ? 1 : 0);
  }
});

test('dropped honey cannot land on an isolated bank or trap an escort at a corner', () => {
  const garden = new Sim({ seed: 27 });
  const bank = garden.dropSite(42.4782, 64.0025);
  const home = garden.hills[0];
  assert.notEqual(garden.field(garden.cellOf(home.x, home.y))[garden.cellOf(bank.x, bank.y)], 65535);
  const s = new Sim({ map: 'dunes', seed: 11 });
  const p = s.teams[0].home;
  s.spawn('soldier', 0, p.x, p.y, { state: 'escort' });
  step(s, 40 * HZ);
  assert.equal(s.teams[0].stats.honey, 1);
});
