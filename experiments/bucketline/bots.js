import { sites, burning, losses, legal, council, fire, dispatch, downwind, SPREAD } from './sim.js';

// Both planners see exactly the next shift's fire. In the fire-only model
// everyone follows orders. Ties rotate by stamina, even for the fire bot.
const follows = sites.map(() => ({action:'line'}));
export function choose(s, bot = 'careful') {
  let best = -Infinity, pick, replies, last;
  for (const move of legal(s)) {
    if (bot === 'careless') return move;
    const [post,a,b] = move;
    if (post !== last) {
      last = post;
      replies = bot === 'careful' && move.length ? council(s,post) : follows;
    }
    const plan = dispatch(s,move,replies);
    const next = fire(s,plan);
    let value = -losses(next)*500 + Math.min(4,next.water)*2;
    for (const i of sites) {
      const h = next.heat[i];
      if (burning(h)) value -= 10 + h*3 + (h >= SPREAD ? 6 : 0) + (h >= 9 ? 16 : 0);
      if (h >= SPREAD && burning(h) && !next.wet[i] && downwind(i,s.wind[s.turn+1]) >= 0) value -= 5;
      if (next.wet[i] && s.sparks[s.turn+1]?.some(([j]) => j === i)) value += 8;
    }
    if (move.length) {
      value += (s.energy[a]+s.energy[b])/20;
      // A shield today can win a wary carrier for the next hot roof.
      // Clear a family's fire to release them, let spent hands work the pump.
      for (const i of [a,b]) {
        const {reason, action} = replies[i];
        if (reason === 'norm:risk' && s.trust[i] === 1) value += 1;
        if ((reason === 'norm:home' || reason === 'need:safety') && burning(s.heat[i]) && !next.heat[i]) value += 1;
        if (reason === 'norm:spent' && action === 'pump' && s.water <= 2) value += .5;
      }
    }
    if (value > best) { best = value; pick = move; }
  }
  return pick;
}
