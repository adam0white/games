// The practice meadow's staging (note #274, 2026-11-29): every one of the 51 skills has something to act on.
// node experiments/ant-promotion/practice-bots.mjs [--dir=<another copy of this folder>]   exits 1 when a line fails.
// For each animal and seed, two copies of the staged world. A presses the skill at the first step it would not miss, retrying
// for 8 s while standing still; B never presses. Lines, written before the change:
//  1. fires: A's skill fires within 8 s in at least 7 of 8 seeds;
//  2. does something: within 5 s of firing, A differs from B (an animal moved 25 or more, was eaten or changed alert, a meal,
//     nut, web or other mark is on the ground, the player was caught in one and not the other, or ate more) in at least 6 of 8;
//  3. time to read: B, never pressing, is not caught in its first 5 s in any seed;
//  4. for a skill that acts on a hunter: in B, the staged hunter is chasing the player within 12 s in at least 7 of 8 seeds.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
const arg = process.argv.find(a => a.startsWith('--dir='));
const dir = pathToFileURL(resolve(arg ? arg.slice(6) : dirname(fileURLToPath(import.meta.url)))).href;
const { create, step, SPAWN_WEIGHTS, FORMS, powerOf } = await import(dir + '/sim.js');
const P = await import(dir + '/practice.js');
const PREY = P.PREY_SKILLS || new Set(['Fire Ant', 'Mouse', 'Frog', 'Snake', 'Squirrel', 'Wolf', 'Panther', 'Python', 'Tiger', 'Hippo', 'Sabertooth', 'Raptor', 'Dragon', 'Thunderbird', 'Hydra', 'Bat']);
const SEEDS = 8, HZ = 60;
// After pressing, the scripted player does what the skill's words ask: runs from the hunter, keeps still for an ambush,
// or walks at the animal it can now eat. A prey skill stands still (its target is staged in reach).
const STILL = new Set(['Mantis', 'Bear', 'Crocodile']), AT_STRONG = new Set(['Gorilla', 'Panther']);
const ANYTIME = new Set(['Komodo', 'Crocodile']); // they bite the staged prey, so they need no hunter
function move(s, F) {
  if (STILL.has(F.name)) return {};
  const strong = s.mobs.filter(m => powerOf(m) > F.power).sort((a, b) => Math.hypot(a.x - s.player.x, a.y - s.player.y) - Math.hypot(b.x - s.player.x, b.y - s.player.y))[0];
  if (!strong) return {};
  const a = Math.atan2(strong.y - s.player.y, strong.x - s.player.x);
  if (AT_STRONG.has(F.name)) return { x: Math.cos(a), y: Math.sin(a) };
  return PREY.has(F.name) ? {} : { x: -Math.cos(a), y: -Math.sin(a) };
}
const mk = (F, seed) => { const s = create(seed, P.practiceStack(F), 0, SPAWN_WEIGHTS, false, null, [], { cover: true, teach: false }); P.practiceStage(s, F); return s; };
const fails = [], rows = [];
for (const F of P.practiceAnimals()) {
  let fired = 0, did = 0, early = 0, chased = 0; const hunts = !PREY.has(F.name);
  for (let seed = 1; seed <= SEEDS; seed++) {
    const A = mk(F, seed), B = mk(F, seed), hunter = B.mobs.find(m => m.id === B.practiceHunter) || B.mobs.slice(-1).find(m => powerOf(m) > F.power);
    let at = -1, chase = false;
    const tick = P.practiceTick || (() => {});
    const stepB = i => { step(B, {}); tick(B); if (B.dead && i < 5 * HZ) early++; if (hunter && hunter.alert && !hunter.gone) chase = true; };
    let i = 0;
    for (; i < 8 * HZ && at < 0 && !A.dead; i++) {
      const h = A.mobs.find(m => m.id === A.practiceHunter), dh = h ? Math.hypot(h.x - A.player.x, h.y - A.player.y) : 0;
      const now = !hunts || ANYTIME.has(F.name) || !h || h.alert && dh < 220 || dh < 120; // a hunter skill is pressed as the button asks: once the hunter comes
      step(A, { power: now && !(A.player.cd > 0) }); tick(A); stepB(i);
      if (A.events.some(e => e.t === 'power')) at = i;
      else if (A.events.some(e => e.t === 'powerMiss')) A.player.cd = 0; // the next step tries again
    }
    let differs = false;
    if (at >= 0) {
      fired++;
      const n0 = B.items.length + B.zones.length;
      for (let k = 0; k < 5 * HZ && !differs; k++, i++) {
        if (!A.dead) { step(A, move(A, F)); tick(A); } if (!B.dead) stepB(i);
        const mb = new Map(B.mobs.map(m => [m.id, m]));
        differs = !!A.dead !== !!B.dead || A.player.xp !== B.player.xp || A.items.length + A.zones.length > n0
          || A.mobs.some(m => { const o = mb.get(m.id); return !o || Math.hypot(o.x - m.x, o.y - m.y) >= 25 || !!o.alert !== !!m.alert || m.mark || m.venom > 0 || m.fx; })
          || !!A.player.fx?.view
          || B.mobs.some(m => !A.mobs.some(o => o.id === m.id));
      }
      if (differs) did++;
    }
    for (; i < 12 * HZ && !B.dead; i++) stepB(i);
    if (chase) chased++;
  }
  const line = `${String(F.level).padStart(2)} ${F.name.padEnd(12)} fires ${fired}/${SEEDS}  does ${did}/${SEEDS}  caught early ${early}  ${hunts ? `hunter chases ${chased}/${SEEDS}` : 'prey skill'}`;
  rows.push(line);
  if (fired < 7) fails.push(`${F.name}: fires ${fired}/${SEEDS}`);
  if (did < 6) fails.push(`${F.name}: does something ${did}/${SEEDS}`);
  if (early) fails.push(`${F.name}: caught in the first 5 s without pressing, ${early} seeds`);
  if (hunts && chased < 7) fails.push(`${F.name}: hunter chases ${chased}/${SEEDS}`);
}
console.log(rows.join('\n'));
if (fails.length) { console.log(`\nFAIL ${fails.length}:\n  ` + fails.join('\n  ')); process.exit(1); }
console.log('\npractice: ok, every skill has something to act on');
