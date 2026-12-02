// Rival wear (lab-63s) and the eaten-animal turn (lab-eiy). Runs alone in a few seconds, and from bots.mjs.
//   node experiments/ant-promotion/rival-bots.mjs
// 1. Every top-form rival, at every bonus, can be beaten by every top player form after a few escapes, through save and reload.
// 2. Wear has a floor, and a world's escapes survive a save. 3. A death is not an escape. 4. An animal eaten this tick takes no turn.
import assert from 'node:assert/strict';
import { FORMS, ANT, TOP, SPAWN_WEIGHTS, NEM_MAX_BONUS, NEM_STEP, NEM_WEAR, nemWear, create, step, revive, powerOf, nemesisMob, nemesisSave, optionsFor, me } from './sim.js';

const stackTo = (lv, pick) => { const st = [ANT]; for (let l = 2; l <= lv; l++) st.push(optionsFor(l - 1)[pick].id); return st; };
const quiet = s => { s.mobs = s.mobs.filter(m => m.nem); s.player.safe = 0; s.nemesis.hunt = 999; s.nemesis.rest = 999; };
// one escape, as the sim counts it: the rival was chasing for more than 1.5 s and loses the player while it is not weaker
function escape(s) {
  const m = nemesisMob(s); m.alert = true; s.nemesis.chase = 2; m.x = s.player.x + 900; m.y = s.player.y; s.player.safe = 0.5; step(s, null); s.player.safe = 0;
}
const tops = optionsFor(TOP - 1), worst = { n: 0 };
for (const rival of tops) for (let bonus = 0; bonus <= NEM_MAX_BONUS; bonus += NEM_STEP) for (const [pick, P] of tops.entries()) {
  let saved = { f: rival.id, bonus, kills: 1 + bonus / NEM_STEP, escapes: 0, kin: 0, knobs: { temperament: 'brute', persistence: 2, territory: 2 } }, n = 0;
  for (;;) {
    const s = create(5, stackTo(TOP, pick), 0, SPAWN_WEIGHTS, false, JSON.parse(JSON.stringify(saved))); quiet(s); // a reload each time
    const m = nemesisMob(s); assert.equal(me(s).name, P.name);
    if (powerOf(m) < P.power) { // weaker now: come up behind it while it looks away
      m.alert = false; m.a = 0; m.x = s.player.x + 4; m.y = s.player.y; s.player.a = 0; step(s, null);
      assert.ok(s.events.some(e => e.t === 'nemEaten'), `${P.name} eats a worn ${rival.name} +${bonus} after ${n} escapes`);
      break;
    }
    assert.ok(n < 8, `${rival.name} +${bonus} wears under ${P.name} (${P.power}) within 8 escapes (power ${powerOf(m)} after ${n})`);
    escape(s); n++; assert.equal(s.nemesis.escapes, n, 'the escape counted'); saved = nemesisSave(s);
  }
  if (n > worst.n) Object.assign(worst, { n, what: `${rival.name} +${bonus} against ${P.name}` });
}
assert.ok(worst.n <= 6, `no top pair needs more than 6 escapes (${worst.n}: ${worst.what})`);
console.log(`rival wear: every top-form rival at every bonus falls to every top form; most escapes needed ${worst.n} (${worst.what})`);

// 2. the floor, and the curve: biggest step first, never past NEM_WEAR; a world with no escapes is as before
for (const raw of [20, 184, 214]) {
  let last = 0, step1 = nemWear(raw, 1) - nemWear(raw, 0);
  for (let e = 1; e <= 200; e++) { const w = nemWear(raw, e); assert.ok(w >= last && w < raw * NEM_WEAR, 'wear grows and stays under its share'); if (e > 1) assert.ok(w - last <= step1, 'the first escape takes the most'); last = w; }
  assert.equal(nemWear(raw, 0), 0);
}
{ const s = create(5, [ANT], 0, SPAWN_WEIGHTS, false, { f: tops[0].id, bonus: 30, kills: 4, escapes: 0 }); assert.equal(powerOf(nemesisMob(s)), tops[0].power + 30, 'no escapes, no wear'); }
console.log(`rival wear floor: a rival keeps more than ${100 - NEM_WEAR * 100}% of its power`);

// 3. dying to another animal while the rival chases is not an escape
{
  const s = create(9, stackTo(5, 0), 0, SPAWN_WEIGHTS, false, { f: optionsFor(6)[0].id, bonus: 0, kills: 1, escapes: 0, knobs: { temperament: 'brute', persistence: 3, territory: 2 } });
  const m = nemesisMob(s); s.player.safe = 0; m.alert = true; s.nemesis.chase = 3; m.x = s.player.x + 1200 > 1950 ? s.player.x - 900 : s.player.x + 900; m.y = s.player.y;
  const killer = s.mobs.find(o => !o.nem && powerOf(o) > me(s).power) ?? s.mobs.find(o => !o.nem);
  killer.bonus = 200; killer.x = s.player.x + 3; killer.y = s.player.y; step(s, null);
  assert.ok(s.dead && !s.dead.nem, 'killed by another animal');
  revive(s, false); let esc = 0;
  for (let i = 0; i < 120; i++) { step(s, null); esc += s.events.filter(e => e.t === 'nemEscape').length; if (s.dead) break; }
  assert.equal(esc, 0, 'a death is not an escape'); assert.equal(s.nemesis.escapes, 0);
}
console.log('rival wear: a death to another animal does not count as an escape');

// 4. lab-eiy: an animal eaten by another earlier in the tick takes no turn (here: it would have noticed the player)
for (const eatenFirst of [true, false]) {
  const s = create(4, [ANT], 0, SPAWN_WEIGHTS, false); const p = s.player; p.safe = 0; p.a = 0;
  const prey = FORMS.find(f => f.name === 'Scorpion'), hunter = FORMS.find(f => f.name === 'Mouse'); // the Mouse looks away from the player
  const B = { id: 901, f: prey.id, x: p.x + 60, y: p.y, a: Math.PI, alert: false, lost: 0, timer: 9, want: Math.PI, walk: false, ph: 0 };
  const A = { id: 902, f: hunter.id, x: B.x + 5, y: B.y, a: 0, alert: false, lost: 0, timer: 9, want: 0, walk: false, ph: 0, chase: B };
  s.mobs = eatenFirst ? [B, A] : [A, B]; // the loop runs from the end: [B, A] lets A eat B before B's turn
  step(s, null);
  assert.ok(s.events.some(e => e.t === 'mobeat' && e.name === prey.name), 'the hunter ate its prey');
  const noticed = s.events.some(e => e.t === 'notice' && e.id === B.id);
  assert.equal(noticed, !eatenFirst, eatenFirst ? 'an eaten animal takes no turn' : 'an animal that acts before it is eaten still acts');
}
console.log('eaten animals: one eaten earlier in the tick takes no turn (both orders)');
