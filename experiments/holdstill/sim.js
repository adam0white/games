import { choose } from './hf/family-hf.js';
import { fnv1a } from '../kit/seed.js';
import { onDay } from '../kit/daily.js';
import { grade, toward } from '../kit/curve.js';

export const family = [
  { id: 'nene', name: 'Nene', age: 76, sex: 'female', fun: .62, rules: ['school'], close: 'ece' },
  { id: 'cem', name: 'Cem', age: 49, sex: 'male', fun: .88, rules: ['twins'], close: 'leyla' },
  { id: 'can', name: 'Can', age: 49, sex: 'male', fun: .35, rules: ['gossip','twins'], close: 'nene' },
  { id: 'leyla', name: 'Leyla', age: 46, sex: 'female', fun: .73, rules: ['beard'], close: 'cem' },
  { id: 'ece', name: 'Ece', age: 23, sex: 'female', fun: .2, rules: ['tease'], close: 'can' },
];
export const poses = ['formal', 'secret', 'joke'];
export const ids = family.map(p => p.id);
export const relative = id => family.find(p => p.id === id);
export const venues = ['cake', 'ferry', 'garden', 'snow'];
export const films = ['honey', 'cool', 'silver', 'rose'];
// Lead, starting request, desired picture, lens. First request goes straight
// from the partner button to the photographer's voice. Later requests are open.
const jobs = [
  [['nene','formal','own',1], ['leyla','secret','cem',0], ['cem','formal','dance',1]],
  [['can','secret','own',0], ['ece','formal','can',1], ['nene','joke','cheek',0]],
  [['ece','joke','own',1], ['cem','formal','leyla',0], ['can','joke','mirror',1]],
  [['nene','formal','own',0], ['leyla','joke','ece',1], ['ece','secret','cheek',0]],
];
export function start(mode = 'job', venue = 0, day = '') {
  if (!['job','free','daily'].includes(mode)) throw Error('mode');
  if (mode === 'daily') {
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) throw Error('day');
    venue = fnv1a(day) % onDay(jobs, [['', 4]], day).length;
  } else day = '';
  if (!Number.isInteger(venue) || !venues[venue]) throw Error('venue');
  return { mode, venue, day, shots: [] };
}
export function brief(run) {
  const n = run.shots.length;
  const daily = run.mode === 'daily';
  const [lead, ask, aim, lens] = jobs[run.venue][n % 3];
  const seed = fnv1a([run.mode, run.venue, run.day, n].join('/'));
  if (run.mode === 'free') return { lead, ask, seed, aim: 'free', lens: 1 };
  if (daily) {
    const partners = onDay(ids, [['', 5]], run.day).filter(id => id !== lead && !(lead === 'can' && id === 'cem'));
    return { lead, ask, seed, aim: partners[(seed >>> 8) % partners.length], lens: (seed >>> 15) % 2 };
  }
  return { lead, ask, seed, aim, lens };
}
export const finished = run => run.shots.length >= (run.mode === 'daily' ? 1 : 3);

// Tags describe the act, regardless of who holds which prohibition. A held
// norm can veto an offer. Company and pose both enter HF's utility comparison.
function options(actor, invited, otherPose) {
  return ids.filter(id => id !== actor.id && (!otherPose || id === invited)).flatMap(withId =>
    poses.map(pose => {
      const tags = [];
      if (pose === 'formal') tags.push('school');
      if (pose === 'joke') tags.push('tease');
      if (pose === 'secret') tags.push('gossip');
      if ((actor.id === 'cem' && withId === 'can') || (actor.id === 'can' && withId === 'cem')) tags.push('twins');
      if (withId === 'cem' && pose === 'secret') tags.push('beard');
      const affinity = (withId === actor.close ? .24 : 0) + (withId === invited ? .32 : 0);
      const echo = otherPose === pose ? .28 : 0;
      const needs = {
        belonging: .04 + affinity + (pose === 'secret' ? .23 : 0),
        leisure: pose === 'joke' ? .36 + actor.fun * .26 + echo : .04,
        esteem: pose === 'formal' ? .6 - actor.fun * .31 + echo : .04,
        meaning: pose === 'secret' ? .17 + echo : .06,
      };
      return { pose, withId, tags, needs };
    }));
}
export function arrange(run, request) {
  const { lead, seed } = brief(run);
  const [id, invited, pose] = request;
  if (finished(run) || !ids.includes(id) || !ids.includes(invited) || invited === id || !poses.includes(pose)
    || (run.mode !== 'free' && lead !== id)) throw Error('Invalid pairing');
  const actor = relative(id);
  const chosen = choose(seed, actor, options(actor, invited), pose + '-' + invited);
  const partner = relative(chosen.withId);
  const reply = choose((seed ^ 12345) >>> 0, partner, options(partner, id, chosen.pose));
  // The other three are not taking direction. They pick a pose and a
  // person to turn to. No suggestion is issued or counted for them.
  const back = {};
  for (const [i, guest] of family.entries()) {
    if (guest === actor || guest === partner) continue;
    const own = choose((seed + i + 1) >>> 0, guest, options(guest));
    back[guest.id] = { pose: own.pose, withId: own.withId };
  }
  return { id, ...chosen, reply: reply.pose, back, seed, venue: run.venue };
}

// All times are integer milliseconds of the looping exposure. The picture and
// the contact sheet use the same clock, frozen at the last displayed frame.
// Once the first pose is over, the photographer can stay for a second
// picture. The people in it are the two who actually stood together.
export function candidGesture(plan) {
  if (plan.verdict !== 'refused') return '';
  const pair = [plan.id, plan.withId];
  if (pair.includes('nene')) return 'cheek';
  if (pair.includes('cem') && pair.includes('leyla')) return 'dance';
  return 'mirror';
}

export function moment(plan, ms) {
  const { seed, venue } = plan;
  const peak = 2300 + seed % 900;
  const t = ms % 5600;
  const delta = Math.abs(t - peak);
  const window = Math.round(toward(680, 250, grade(venue, 2)));
  const strength = Math.max(0, Math.min(1, 1.42 - delta / (window * 1.65)));
  const blink = [0,1,2,3,4].map(i => (t + (seed >>> (i * 4)) % 2300 + i * 641) % 2460 < 172);
  const gesture = candidGesture(plan);
  const candidPeak = 4820 + seed % 290;
  const candidStrength = gesture ? Math.max(0, 1 - Math.abs(t - candidPeak) / 640) : 0;
  const candid = candidStrength >= .68;
  return { t, peak, strength, blink, gesture, candid, candidStrength,
    alive: delta <= window || candid, clear: !blink[0] && !blink[1] };
}
export function evaluate(run, plan, ms, lens) {
  const { aim, lens: want } = brief(run);
  const { alive, clear, candid, gesture } = moment(plan, ms);
  const own = plan.verdict !== 'assented';
  const subject = aim === 'free' || (aim === 'own' ? own : aim === plan.withId || (candid && aim === gesture));
  const framing = run.mode === 'free' || want === lens;
  return { subject, framing, alive, clear, own, perfect: subject && framing && alive && clear };
}
export function expose(run, choice, plan = arrange(run, choice.request)) {
  const { ms, lens, film } = choice;
  if (!Number.isInteger(ms) || ms < 0 || ms >= 5600 || ![0,1].includes(lens) || !films.includes(film)) throw Error('Invalid exposure');
  return { choice, plan, result: evaluate(run, plan, ms, lens) };
}
export function keep(run, shot) {
  if (finished(run)) throw Error('Roll full');
  return { ...run, shots: [...run.shots, shot] };
}
export function saveRoll({ mode, venue, day, shots }) {
  return { mode, venue, day, choices: shots.map(shot => shot.choice) };
}
export function replay({ mode, venue, day, choices }) {
  return choices.reduce((run, choice) => keep(run, expose(run, choice)), start(mode, venue, day));
}
export function earned(runs) {
  const prints = runs.flatMap(r => r.shots);
  const unlocks = ['honey'];
  if (prints.some(s => s.result.own && s.result.alive)) unlocks.push('cool');
  if (runs.some(r => r.mode !== 'free' && r.shots.some(s => s.result.perfect))) unlocks.push('silver');
  if (new Set(prints.map(s => s.plan.venue)).size >= 2) unlocks.push('rose');
  return unlocks;
}
