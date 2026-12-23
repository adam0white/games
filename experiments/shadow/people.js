// The shadow is one Human Framework person. The game describes the moment
// (what you asked, what else she could do, how she feels); HF picks.
// Situations are few, so every HF answer is worked out ahead of time into
// answers.js by build-answers.mjs, and check.mjs proves the table equals
// live HF 4.17.0 for every situation. No answer is written by hand.
import { TABLE } from './answers.js';

export const TRUST = [0, .1, .35, .85];      // by bond: 0 sulking, 1 wilful, 2 wary, 3 trusting
export const LONGING = [.1, .3, .5, .7];     // meaning need by patience 0..3

// sit: { bond, pat (0..3, or 4 when she has no plan left), plan, copy, glare, wish, shade, lit }
export const keyOf = s => [s.bond, s.pat, s.plan, +s.copy, +s.glare, +s.wish, +s.shade, +s.lit].join('');

export function briefing(s) {
  const options = [{ id: 'stay', needs: { safety: s.lit ? .05 : .3, belonging: .4 } }];
  if (s.copy) options.push({ id: 'copy', violates: s.glare ? ['glare'] : [], effort: .2, needs: { belonging: .5, safety: .3 } });
  if (s.wish) options.push({ id: 'wish', effort: .2, needs: { meaning: .7, leisure: .4 } });
  if (s.shade) options.push({ id: 'shade', effort: .15, needs: { safety: .8 } });
  return {
    host: 'shadow', seed: 7, plan: s.plan, options,
    actor: {
      name: 'Shade', actorSex: 'female', principles: ['glare'],
      needs: { meaning: s.pat > 3 ? .7 : LONGING[s.pat], safety: s.lit ? .15 : .55 },
      trust: TRUST[s.bond], exertion: .3,
      // Trust is what lets her face the light: at bond 3 the rule loosens.
      conviction: s.bond >= 3 ? .3 : 1,
    },
  };
}

// Every situation the rules can produce.
export function* situations() {
  for (let bond = 0; bond < 4; bond++) for (let pat = 0; pat < 5; pat++)
    for (const plan of ['copy', 'stay', 'wish']) for (const copy of [0, 1]) for (const glare of [0, 1])
      for (const wish of [0, 1]) for (const shade of [0, 1]) for (const lit of [0, 1]) {
        if (plan === 'copy' && !copy) continue;
        if (plan === 'wish' && !wish) continue;
        if (glare && !copy) continue;
        if (wish && pat > 3) continue;
        if (shade && (!lit || bond >= 3)) continue;
        yield { bond, pat, plan, copy, glare, wish, shade, lit };
      }
}

const ACT = { s: 'stay', c: 'copy', w: 'wish', h: 'shade' }, VERDICT = { a: 'assented', r: 'refused', d: 'deferred', m: 'modified' };
// A search asks this hundreds of thousands of times, so the answers are found by number and not by the text key.
const PLAN = { copy: 0, stay: 1, wish: 2 };
const spot = s => ((((((s.bond * 5 + s.pat) * 3 + PLAN[s.plan]) * 2 + +s.copy) * 2 + +s.glare) * 2 + +s.wish) * 2 + +s.shade) * 2 + +s.lit;
const READY = [];
for (const s of situations()) {
  const hit = TABLE[keyOf(s)]; if (!hit) continue;
  const [a, v, reason] = hit.split('|');
  READY[spot(s)] = Object.freeze({ action: ACT[a], verdict: VERDICT[v], reason });
}
export function answer(sit) {
  const hit = READY[spot(sit)];
  if (!hit) throw new Error('No HF answer for ' + keyOf(sit));
  return hit;
}
export const pack = r => `${r.action === 'shade' ? 'h' : r.action[0]}|${r.verdict[0]}|${r.reason}`;
