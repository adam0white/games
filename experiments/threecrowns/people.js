import { ask, trust as weigh, version } from './hf/table-hf.js';
export { version };
// Three invented peoples. The numbers are the same for all three on purpose: no people is "the difficult one".
// What differs is the one principle each people holds: elbow, draught, first.
export const PEOPLES = ['Laddermen', 'Dampfeet', 'Late'];
// What a person holds to when an ask crosses it: [norm, conviction]. Below .5 HF 4.18.0 defers (talk to me);
// from .55 it refuses (no). Keep authored values away from .5 to .55.
export const HOLDS = {
  keep: ['keep', .9],     // the table would run over the thing they look after
  busy: ['busy', .45],    // bread in the oven until a turn shown on the map
  tiff: ['grudge', .45],  // single thread: rather not sit near them
  feud: ['grudge', .8],   // double thread: will not
  word: ['word', .7],     // you broke your word to one of us and have not said sorry
  alone: ['alone', .95],  // a crown without two of their own people at the table
  elbow: ['elbow', .45],     // Laddermen: elbow room
  draught: ['draught', .45], // Dampfeet: nobody near, a draughty end
  first: ['first', .45],     // the Late: never first
  proud: ['proud', .45],     // a later crown without enough strangers beside him
};
const seedOf = p => 1000 + p;
const base = p => ({ name: PEOPLES[p], sex: 'female', trust: .5, principles: [] });
// HF's own reckoning of what the player's word is worth to this people, replayed from the ledger.
export const trust = (p, ledger) => weigh(seedOf(p), base(p), ledger);
// What a home or a hall is short of, drawn on it: an empty second chair (company) or a hole in the roof (shelter).
// It is their need in HF, and it decides which answer can move them once they have said "not now".
const SHORT = { chair: { belonging: .45, safety: .8 }, roof: { belonging: .8, safety: .45 } };
const GIVES = { promise: { belonging: .7 }, mend: { safety: .7 } };
export const memory = new Map();
// One ask, one fresh HF run. `why` lists what the ask crosses; `offer` is '' | 'promise' | 'mend'. `own`: their idea can really be done.
// HF chooses between sitting, staying home and the person's own idea. Nothing here changes its answer.
export function answer({ p, want }, why, offer, ledger, own = true) {
  const faith = trust(p, ledger), key = [p, want, [...why].sort().join('+'), offer, own ? 1 : 0, faith.toFixed(4)].join('/');
  const old = memory.get(key); if (old) return old;
  const held = {}; for (const w of why) { const [n, c] = HOLDS[w]; held[n] = Math.max(held[n] || 0, c); }
  const who = { ...base(p), trust: faith, principles: Object.entries(held), needs: { ...SHORT[want], leisure: why.length ? .3 : .5 } };
  const options = [
    { id: 'sit', effort: .3, violates: Object.keys(held), needs: { belonging: why.length ? .2 : .5, meaning: .3, ...GIVES[offer] } },
    { id: 'home', effort: 0, needs: { leisure: .5, safety: .1 } },
    ...(why.length && own ? [{ id: 'theirs', effort: .2, needs: { belonging: .4, esteem: .5, meaning: .3, safety: .4, leisure: .5 } }] : []),
  ];
  const r = ask(seedOf(p), who, { options, plan: 'sit', strength: GIVES[offer] ? 1 : .55 });
  const out = Object.freeze({ verdict: r.verdict, action: r.action });
  memory.set(key, out); return out;
}
