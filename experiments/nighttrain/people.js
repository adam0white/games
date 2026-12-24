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
// Rules 2. Read against HF 4.18.0: a fair crew (trust .5) works two nights in a
// row, one that trusts you (.58) three, .7 four. A first bonus buys the next night
// up to the fourth, above trust .4. While a bonus is unpaid (`again`), or once they
// are tired (`tired` nights in a row or `spent` energy), coin adds nothing. A
// promised night off carries a fair crew to five nights and a trusting one to six.
export const terms = { leisure: [.42, .36, .305, .285, .22, .18], wage: { esteem: .3 }, bonus: .75, rest: .3, again: 0, tired: 4, spent: 1 };
// How a kept word is felt under rules 2: a bonus is wages, a night off is care.
export const felt = { 'k:pay': ['+0.3'], 'k:rest': ['k:rest', '+0.6'] };
const actor = (i, base) => {
  const f = foremen[i];
  return { name: f.name, sex: f.sex, trust: base, principles: [['spent', 1], ['risk', f.risk], ['owed', f.owed]] };
};

// Trust in the engineer's voice after everything the company did: HF's own
// reckoning of kept and broken promises and felt acts, replayed from the ledger.
const standings = new Map();
export function standing(i, base, ledger, rules = 1) {
  if (rules > 1) ledger = ledger.flatMap(fact => felt[fact] || [fact]);
  const key = i + '/' + base + '/' + ledger.join(',');
  if (!standings.has(key)) standings.set(key, trust(fnv1a(foremen[i].name), actor(i, base), ledger));
  return standings.get(key);
}
// The gate check keeps answers between runs: each is a pure function of its key.
export const memory = { answers: null, standings };

const answers = memory.answers = new Map();
export function answer(i, { job, skilled, energy, streak, pushed, scare, owed, danger, promise, insist, canShore, base, ledger, rules = 1, unpaid = 0, faith = standing(i, base, ledger, rules) }) {
  const two = rules > 1;
  // Coin speaks once: not while a bonus is still unpaid, not to a tired crew.
  const idle = two && promise === 'pay' && (unpaid > terms.again || streak >= terms.tired || energy <= terms.spent);
  const key = [i, job === 'haul' ? 'h' : job === 'shore' ? 's' : 'w', +skilled, energy, Math.min(5, streak), Math.min(3, pushed),
    +!!scare, +owed, +danger, promise, +insist, +canShore, faith.toFixed(4), ...(two ? ['r2', +idle] : [])].join('/');
  if (answers.has(key)) return answers.get(key);
  const violates = [];
  if (energy < 1) violates.push('spent');
  if (danger) violates.push('risk');
  if (owed) violates.push('owed');
  const person = { ...actor(i, base), trust: faith, exertion: .2 + (5 - energy) * .14,
    needs: { leisure: (two ? terms.leisure : LEISURE)[Math.min(5, streak)], esteem: Math.max(.15, .6 - pushed * .12 - (owed ? .2 : 0)),
      safety: scare ? .3 : .6 } };
  const light = job === 'haul' || job === 'shore';
  const options = [
    { id: job, effort: light ? .3 : .45, violates, needs: { competence: skilled ? .5 : .3, meaning: .3,
      ...(promise === 'rest' && { leisure: two ? terms.rest : .3 }),
      ...(promise === 'pay' && !idle && (two ? terms.wage : { esteem: .6 })),
      ...(job === 'shore' && { safety: .4 }) } },
    { id: 'camp', effort: 0, needs: { leisure: .7, safety: .3 } },
  ];
  if (canShore) options.push({ id: 'shore', effort: .3, needs: { safety: .7, competence: .3, meaning: .3 }, violates: violates.filter(v => v !== 'risk') });
  const result = Object.freeze(ask(fnv1a(foremen[i].name), person, { options, plan: job, strength: !promise || idle ? .55 : two && promise === 'pay' ? terms.bonus : 1, insist }));
  answers.set(key, result);
  return result;
}
