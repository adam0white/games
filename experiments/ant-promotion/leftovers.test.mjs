import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANT, FORMS, SPAWN_WEIGHTS, WORLD, create, fastBoost, me, optionsFor, paceAgainst, powerOf, step } from './sim.js';
import { SKILLS } from './skills.js';
import { COVER, grassHides } from './cover.js';

const byName = name => FORMS.find(f => f.name === name);
function as(name, opts = {}) { // a world where the player is this animal and nobody else is there
  const F = byName(name), stack = [ANT]; while (stack.length < F.level) stack.push(optionsFor(stack.length)[0].id);
  stack[F.level - 1] = F.id;
  const s = create(7, stack, 0, SPAWN_WEIGHTS, false, null, [], opts); s.mobs.length = 0; s.player.safe = 0; return s;
}
const add = (s, name, x, y, more = {}) => { const m = { id: s.nextId++, f: byName(name).id, x, y, a: 0, alert: false, lost: 0, timer: 0, want: 0, walk: false, ph: 0, ...more }; s.mobs.push(m); return m; };

test('nothing stronger bites a Badger in its den, also against a wall or in a corner', () => {
  for (const cover of [true, false]) for (const n of [20, 40, 61]) for (const [x, y] of [[n, 1000], [1000, n], [WORLD - n, 900], [900, WORLD - n], [n, n], [WORLD - n, WORLD - n], [n, WORLD - n], [1000, 1000]]) {
    for (let i = 0; i < 12; i++) {
      const s = as('Badger', { cover }), a = i / 12 * 6.283, p = s.player;
      p.x = x; p.y = y; if (s.cover) s.cover.taught = true;
      const r = byName('Dog').r, m = add(s, 'Dog', Math.max(r, Math.min(WORLD - r, x + Math.cos(a) * 110)), Math.max(r, Math.min(WORLD - r, y + Math.sin(a) * 110)), { alert: true });
      p.cd = 0; step(s, { x: 0, y: 0, power: true });
      while (s.zones.length) { step(s, null); assert.equal(s.dead, null, `bitten at ${x},${y} from ${i}, ${s.zones[0]?.t} s left`); }
      assert.ok(m.x >= r - 1 && m.x <= WORLD - r + 1 && m.y >= r - 1 && m.y <= WORLD - r + 1);
    }
  }
});

test('a skill that can say it would find something is right about it', () => {
  for (const [name, K] of Object.entries(SKILLS)) {
    if (!K.can) continue;
    let yes = 0, no = 0;
    for (let i = 0; i < 60; i++) {
      const s = as(name, { cover: false }), p = s.player, a = i * 0.7, d = 40 + i * 8;
      add(s, i % 2 ? 'Ant' : byName(name).level > 15 ? 'Hydra' : 'Elephant', p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
      const F = me(s), can = K.can({ s, p, F }), did = !!K.use({ s, p, F });
      assert.equal(can, did, `${name} ${i}`); can ? yes++ : no++;
    }
    assert.ok(yes && no, name);
  }
});

test('an Ant behind a Frog is not something its tongue can reach', () => {
  const s = as('Frog', { cover: false }), p = s.player; p.a = 0; add(s, 'Ant', p.x - 70, p.y);
  assert.equal(SKILLS.Frog.can({ s, p, F: me(s) }), false);
});

test('an animal from your last climb is not marked as faster than you: it is held below your pace', () => {
  const s = as('Turtle', { cover: false }), F = me(s), T = byName('Thunderbird');
  assert.ok(paceAgainst({ f: T.id }, F) > F.speed);
  assert.ok(paceAgainst({ f: T.id, old: true }, F) < F.speed);
  assert.ok(powerOf({ f: T.id, old: true }) > F.power);
});

test('the fast boost stops growing, so the offer must not promise more', () => {
  assert.equal(fastBoost(8), fastBoost(9)); assert.ok(fastBoost(3) > fastBoost(2));
});

test('the Shift walk is slow enough for grass to hide you, a full run is not', () => {
  const C = { grass: [{ x: 0, y: 0, r: 80 }] }, far = { x: 300, y: 0 }, at = k => grassHides(C, { x: 0, y: 0, v: 100 * k, speed: 100 }, far, 30);
  assert.equal(at(COVER.creep), true); assert.equal(at(1), false);
});
