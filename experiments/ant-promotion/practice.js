// The practice meadow (tester t1, note #261, 2026-11-25): be any of the 51 animals and try its skill. Page only; the rules are sim.js's own.
// Nothing here saves: index.html keeps a copy of the save while practice runs, writes nothing, and puts the copy back at the menu.
import { FORMS, ANT, WORLD, skillFor, sightOf } from './sim.js';
import { t, animal, skill } from './words.js';
import './practice-words.js';

export const PRACTICE_CD = 3; // the longest wait for a skill in practice, in seconds
export const practiceAnimals = () => FORMS.filter(f => f.level >= 2 && skillFor(f));

// A full climb that ends in F, so the level, the view and the meadow are F's own. The levels between are of another kind than F,
// so F is plain: no "fast again" or "sneaky again" boost from earlier picks.
export function practiceStack(F) {
  const stack = [ANT];
  for (let L = 2; L < F.level; L++) { const row = FORMS.filter(f => f.level === L); stack.push((row.find(f => f.role !== F.role) || row[0]).id); }
  stack.push(F.id); return stack;
}

// What each skill is tried on (note #274, 2026-11-29: "some skills did nothing"). A skill in PREY_SKILLS helps when prey is close;
// every other skill acts on a hunter or on how you are seen, so for those a stronger animal faces you, rests for HUNTER_WAIT
// seconds (time to read the first line), then charges. Before this, the stronger animal stood out of reach and looking away,
// so 9 skills found nothing to act on and most escape skills had nothing to escape. index.html reads the same list for the button's pulse.
export const PREY_SKILLS = new Set(['Fire Ant', 'Mouse', 'Frog', 'Snake', 'Squirrel', 'Wolf', 'Panther', 'Python', 'Tiger', 'Hippo', 'Sabertooth', 'Raptor', 'Dragon', 'Thunderbird', 'Hydra', 'Bat']);
export const HUNTER_WAIT = 4;
const ALERT_PREY = new Set(['Raptor']); // its skill turns prey that is already running: practiceTick keeps that prey running round you
const RUN_NEAR = 200, RUN_FAR = 340; // the running prey turns to circle you at RUN_NEAR; past RUN_FAR (you walked off) it is let go. The skill reaches 380
const FACING_PREY = new Set(['Bat']); // its skill keeps prey from noticing you, so the prey looks your way
const EATS_UP = { Mantis: 10 }; // its skill eats an animal up to this much stronger (skills.js), so the hunter is one it can eat

const weakerOf = F => FORMS.find(f => f.level === F.level - 1 && f.power < F.power);
const mobAt = (id, M, x, y, a, more) => ({ id, f: M.id, x, y, a, alert: false, lost: 0, timer: 0, want: a, walk: false, ph: 0, staged: true, ...more });

// One weaker animal just ahead, close enough for the shortest reach (the Crocodile's 80). For a hunter skill, a stronger animal
// ahead and to one side (inside the narrowest "ahead" test, the Elephant's), near enough to notice you once it has rested.
// For a prey skill, the stronger animal stays off to the side, looking away, as before.
export function practiceStage(s, F) {
  const p = s.player; p.a = 0;
  const weak = weakerOf(F);
  const most = F.power + (EATS_UP[F.name] ?? Infinity);
  const strong = FORMS.find(f => f.level > F.level && f.level <= F.level + 2 && f.power > F.power && f.power <= most) || FORMS.find(f => f.level === F.level && f.power > F.power);
  const put = (M, dx, dy, a, more) => { if (!M) return; const x = Math.max(40, Math.min(WORLD - 40, p.x + dx)), y = Math.max(40, Math.min(WORLD - 40, p.y + dy));
    s.mobs = s.mobs.filter(m => m.staged || Math.hypot(m.x - x, m.y - y) > 120); s.mobs.push(mobAt(s.nextId++, M, x, y, a, more)); }; // staged: placing the hunter never removes the staged prey (it did for the Komodo once high-level sight was capped, 2026-12-05)
  // The meadow's own hunters start well away, so the staged one is the first to come (they caught a still player within 5 s
  // in about one start in eight before).
  // For running prey, so do the animals that would eat it first (a wild Raptor took it within 4 s in five starts of fifty).
  const clear = weak && ALERT_PREY.has(F.name) ? weak.power : F.power;
  s.mobs = s.mobs.filter(m => !(FORMS[m.f].power > clear && Math.hypot(m.x - p.x, m.y - p.y) < 900));
  const facing = FACING_PREY.has(F.name); // close and standing until you can be seen (2.5 s), so it notices you unless the skill is on
  if (weak) put(weak, F.r + weak.r + (facing ? 15 : 40), 0, facing ? Math.PI : 0, ALERT_PREY.has(F.name) ? { alert: true } : facing ? { timer: 3 } : {});
  if (weak && ALERT_PREY.has(F.name)) { s.practicePrey = s.mobs[s.mobs.length - 1].id; p.safe = 0; } // while you are safe nothing notices you, so nothing runs from you
  if (!strong) return;
  if (PREY_SKILLS.has(F.name)) { put(strong, 0, 300 + F.r, Math.PI / 2, ALERT_PREY.has(F.name) ? { fed: 60 } : {}); return; } // fed: it leaves the running prey to you
  // It stands still for HUNTER_WAIT seconds, then practiceTick walks it toward you until it sees you and charges. It starts
  // half again as far as it sees you, so a skill that shrinks that (the Owl's) or hides you has a walk-in to work on, and fed,
  // so it does not go after the staged prey instead.
  const [far] = sightOf(strong), d = Math.max(F.r + strong.r + 60, (strong.range * far * F.stealth + F.r) * 1.5), a = -0.55;
  put(strong, Math.cos(a) * d, Math.sin(a) * d, a + Math.PI, { timer: HUNTER_WAIT + 1, fed: 60 });
  s.practiceHunter = s.mobs[s.mobs.length - 1].id;
}
// The staged running prey (the Raptor's) stays afraid and circles you inside the skill's reach, so there is time to read the first
// line. The rules still move it, at its own speed; this only turns it. A skill that has hold of it (fx) is left alone.
function keepRunning(s) {
  if (!s.practicePrey) return;
  const m = s.mobs.find(o => o.id === s.practicePrey), p = s.player;
  if (!m) { nextPrey(s); return; }
  if (m.fx) return;
  const d = Math.hypot(m.x - p.x, m.y - p.y); if (d > RUN_FAR) return;
  m.alert = true; m.lost = 0;
  if (d > RUN_NEAR) m.a = m.want = Math.atan2(m.y - p.y, m.x - p.x) + Math.PI / 2 + Math.min(0.5, (d - RUN_NEAR) / 80);
}
// The running prey was eaten: another starts running RUN_IN ahead of you (toward the middle when that is off the map), so the skill has something to turn again.
const RUN_IN = 300;
function nextPrey(s) {
  const p = s.player, weak = weakerOf(FORMS[p.stack.at(-1)]), on = v => v > 40 && v < WORLD - 40;
  let a = p.a; if (!on(p.x + Math.cos(a) * RUN_IN) || !on(p.y + Math.sin(a) * RUN_IN)) a = Math.atan2(WORLD / 2 - p.y, WORLD / 2 - p.x);
  s.practicePrey = s.nextId++;
  s.mobs.push(mobAt(s.practicePrey, weak, p.x + Math.cos(a) * RUN_IN, p.y + Math.sin(a) * RUN_IN, a, { alert: true }));
}
// Once a step in practice, after the rules: the staged hunter, once rested, walks at you until it notices you.
export function practiceTick(s) {
  keepRunning(s);
  const m = s.practiceHunter && s.mobs.find(o => o.id === s.practiceHunter);
  if (!m || m.alert || s.t < HUNTER_WAIT) return;
  m.walk = true; m.timer = 1; m.fed = 60; m.want = Math.atan2(s.player.y - m.y, s.player.x - m.x);
}

// The picker: every animal with its skill, a row per level.
export function practicePicker(box, portrait, pick) {
  box.textContent = '';
  for (const F of practiceAnimals()) {
    if (!box.querySelector(`[data-level="${F.level}"]`)) { const h = Object.assign(document.createElement('h3'), { textContent: t('practice.level', { n: F.level }) }); h.dataset.level = F.level; box.append(h); }
    const b = document.createElement('button'), pic = document.createElement('canvas'); pic.width = pic.height = 144;
    portrait(pic, F, 28); b.className = 'practiceOpt'; b.dataset.name = F.name;
    b.append(pic, Object.assign(document.createElement('b'), { textContent: animal(F.name) }), Object.assign(document.createElement('small'), { textContent: skill(skillFor(F).label) }));
    b.onclick = () => pick(F); box.append(b);
  }
}
