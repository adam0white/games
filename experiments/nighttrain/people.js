import { ask, trust } from './hf/crew-hf.js';
import { fnv1a } from '../kit/seed.js';

// Four foremen. Their standing principles and what each ask puts in front of
// them go to Human Framework 4.18.0, which decides. Nothing here overrides it.
// `risk` and `owed` are how firmly each holds "no needless danger" and "no
// work for a company that broke its word to us".
export const foremen = [
  { name: 'Maren', sex: 'female', risk: .8, owed: .7 },
  { name: 'Hale', sex: 'male', risk: .9, owed: .95 },
  { name: 'Rook', sex: 'male', risk: .3, owed: .3 },
  { name: 'Isla', sex: 'female', risk: .7, owed: .6 },
];
// Wish for rest after 0..5 nights of work in a row. Against HF 4.18.0 at even
// trust this reads: three nights freely, a fourth for a bonus, more only for a
// promised night off. Lower trust moves every step one night earlier.
const LEISURE = [.52, .42, .32, .27, .22, .14];
const actor = (i, base) => {
  const f = foremen[i];
  return { name: f.name, sex: f.sex, trust: base, principles: [['spent', 1], ['risk', f.risk], ['owed', f.owed]] };
};

// Trust in the engineer's voice after everything the company did: HF's own
// reckoning of kept and broken promises and felt acts, replayed from the ledger.
const standings = new Map();
export function standing(i, base, ledger) {
  const key = i + '/' + base + '/' + ledger.join(',');
  if (!standings.has(key)) standings.set(key, trust(fnv1a(foremen[i].name), actor(i, base), ledger));
  return standings.get(key);
}
// The gate check keeps answers between runs: each is a pure function of its key.
export const memory = { answers: null, standings };

const answers = memory.answers = new Map();
export function answer(i, { job, skilled, energy, streak, pushed, scare, owed, danger, promise, insist, canShore, base, ledger }) {
  const faith = standing(i, base, ledger);
  const key = [i, job === 'haul' ? 'h' : job === 'shore' ? 's' : 'w', +skilled, energy, Math.min(5, streak), Math.min(3, pushed),
    +!!scare, +owed, +danger, promise, +insist, +canShore, faith.toFixed(4)].join('/');
  if (answers.has(key)) return answers.get(key);
  const violates = [];
  if (energy < 1) violates.push('spent');
  if (danger) violates.push('risk');
  if (owed) violates.push('owed');
  const person = { ...actor(i, base), trust: faith, exertion: .2 + (5 - energy) * .14,
    needs: { leisure: LEISURE[Math.min(5, streak)], esteem: Math.max(.15, .6 - pushed * .12 - (owed ? .2 : 0)),
      safety: scare ? .3 : .6 } };
  const light = job === 'haul' || job === 'shore';
  const options = [
    { id: job, effort: light ? .3 : .45, violates, needs: { competence: skilled ? .5 : .3, meaning: .3,
      ...(promise === 'rest' && { leisure: .3 }), ...(promise === 'pay' && { esteem: .6 }),
      ...(job === 'shore' && { safety: .4 }) } },
    { id: 'camp', effort: 0, needs: { leisure: .7, safety: .3 } },
  ];
  if (canShore) options.push({ id: 'shore', effort: .3, needs: { safety: .7, competence: .3, meaning: .3 }, violates: violates.filter(v => v !== 'risk') });
  const result = Object.freeze(ask(fnv1a(foremen[i].name), person, { options, plan: job, strength: promise ? 1 : .55, insist }));
  answers.set(key, result);
  return result;
}
