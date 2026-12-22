import { ask } from './hf/brigade-hf.js';
import { fnv1a } from '../kit/seed.js';

// These are standing principles. Offers describe the circumstances of a
// particular post. HF evaluates the suggestion, including competing offers.
export const names = ['Ada', 'Can', 'Ece', 'Ali', 'Su', 'Cem'];
const roster = [
  ['spent','home','risk'], ['spent','home'], ['spent','risk'],
  ['spent','home','risk'], ['spent','home'], ['spent','risk'],
];
export function briefing(i, energy, trust, ownFire, danger, ownPost, job = 'line', goat = false, favour = false, guard = false) {
  const violates = [];
  if (energy < 2) violates.push('spent');
  if (ownFire && !ownPost) violates.push('home');
  if (danger && trust < 2 && !ownPost) violates.push('risk');
  const actor = {
    name: names[i], actorSex: i % 2 ? 'male' : 'female',
    needs: { safety: ownFire ? .15 : .55, belonging: .42, meaning: .25 },
    principles: roster[i], trust: .15 + trust * .25, exertion: .85 - energy * .16,
  };
  const options = [
    { id:'line', violates, effort:.36, needs:{ meaning:.65, belonging:.4, safety:ownPost ? .8 : .1 } },
    { id:'pump', needs:{ safety:.1, meaning:energy < 2 ? .56 : .14 } },
    { id:'screen', effort:.16, needs:{ safety:danger ? .4 : .1, meaning:.24 } },
  ];
  if (ownFire && !ownPost) options.push({ id:'home', effort:.25, needs:{ safety:.75, meaning:.35 } });
  const work = options[0];
  if (guard && !ownPost) {
    actor.principles=[...actor.principles,'guard'];
    violates.push('guard');
    options.push({id:'watchRoof',needs:{safety:1,meaning:.85}});
  }
  if (job === 'shed') {
    work.id = 'shed';
    actor.principles = [...actor.principles,'property'];
    if (trust < 2) violates.push('property');
  }
  if (job === 'river') {
    work.id = 'river';
    work.effort = .55;
    if (energy === 2) violates.push('spent');
  }
  if (job === 'promise' && trust) {
    // A credible promise of cover removes home and risk objections, never fatigue.
    work.violates = violates.filter(v => v === 'spent');
    work.needs.safety = .95;
  }
  if (goat) {
    actor.principles = [...actor.principles,'goat'];
    work.violates.push('goat');
    options.push({id:'rescue', needs:{safety:1,meaning:1,belonging:1}});
  }
  if (favour) {
    // A personal commitment makes this one request worth the effort.
    // Keep all competing offers in HF, including rescue.
    actor.conviction=0;
    actor.trust=1;
    work.needs={safety:1,meaning:1,belonging:1,esteem:1,autonomy:1,competence:1};
  }
  return { seed:fnv1a(names[i]), actor, options, plan:work.id };
}

const jobs={line:0,promise:1,shed:2,river:3};
// Reuse identical independent HF decisions across candidate posts and replays.
const answers = new Map();
export function answer(i, energy, trust, ownFire, danger, ownPost, job = 'line', goat = false, favour = false, guard = false) {
  // Energy 0–5, trust 0–3 and four jobs, then six flags.
  const key=(((i*6+energy)*4+trust)*4+jobs[job])*64 +
    +ownFire+2*danger+4*ownPost+8*goat+16*favour+32*Boolean(guard && !ownPost);

  if (!answers.has(key)) answers.set(key, Object.freeze(ask(briefing(i, energy, trust, ownFire, danger, ownPost, job, goat, favour, guard))));
  return answers.get(key);
}
