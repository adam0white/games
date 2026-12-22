import { ask } from './hf/brigade-hf.js';
import { fnv1a } from '../kit/seed.js';

// These are standing principles. Offers describe the circumstances of a
// particular post. HF evaluates the suggestion, including competing offers.
export const names = ['Ada', 'Can', 'Ece', 'Ali', 'Su', 'Cem'];
const roster = [
  ['spent','home','risk'], ['spent','home'], ['spent','risk'],
  ['spent','home','risk'], ['spent','home'], ['spent','risk'],
];
export function briefing(i, energy, trust, ownFire, danger, ownPost) {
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
  return { seed:fnv1a(names[i]), actor, options, plan:'line' };
}

// Reuse identical independent HF decisions across candidate posts and replays.
const answers = new Map();
export function answer(i, energy, trust, ownFire, danger, ownPost) {
  const key = [i,energy,trust,+ownFire,+danger,+ownPost].join('/');
  if (!answers.has(key)) answers.set(key, Object.freeze(ask(briefing(i, energy, trust, ownFire, danger, ownPost))));
  return answers.get(key);
}
