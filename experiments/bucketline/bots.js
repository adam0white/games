import { sites, crew, burning, losses, legal, council, fire, dispatch, downwind, SPREAD } from './sim.js';

// Both planners see exactly the next shift's fire. In the fire-only model
// everyone follows orders. Ties rotate by stamina, even for the fire bot.
const follows = sites.map(() => ({action:'line'}));
const river = sites.map(() => ({action:'river'}));
const shed = sites.map(owner => sites.map(i => ({action:i === owner ? 'shed' : 'line'})));
export function choose(s, bot = 'careful') {
  let best = -Infinity, pick, replies, last, lastJob;
  const forecasts=new Map();
  function evaluate(move,replies) {
    const job=move[3];
    const plan=dispatch(s,move,replies);
    // Equivalent water, shield and firebreak effects produce the same fire.
    // Many crew combinations have the same effects on all six roofs.
    let key=plan.gap+1;
    for (const x of plan.cool) key=key*16+x;
    key=key*7+(plan.shield[0]??6);
    key=key*16+plan.water+plan.refill;
    let result=forecasts.get(key);
    if (!result) {
      const next=fire(s,plan);
      let value=-losses(next)*500 + Math.min(4,next.water)*2;
      for (const i of sites) {
        const h=next.heat[i];
        if (burning(h)) value-=10+h*3+(h>=SPREAD?6:0)+(h>=9?16:0);
        if (h>=SPREAD && burning(h) && !next.wet[i] && downwind(i,s.wind[s.turn+1])>=0) value-=5;
        if (next.wet[i] && s.sparks[s.turn+1]?.some(([j])=>j===i)) value+=8;
      }
      result={next,value};
      forecasts.set(key,result);
    }
    const {next}=result;
    let value=result.value;
    if (move.length===6) value-=1;

    if (move.length) {
      const ids = crew(move);
      value += ids.reduce((sum,i) => sum+s.energy[i],0)/(10*ids.length);
      // A shield today can win a wary carrier for the next hot roof.
      // Clear a family's fire to release them, let spent hands work the pump.
      if (job === 'river') value -= 8;
      if (plan.gap >= 0) value += 3;
      if (bot === 'careful') {
        if (plan.actions.includes('rescue')) value += 9;
        if (plan.due >= 0) value -= 1;
        if (s.due >= 0 && plan.cool[s.due]) value += 10;
      }
      for (const i of ids) {
        const {reason, action} = replies[i];
        if (reason === 'norm:risk' && s.trust[i] === 1) value += 1;
        if ((reason === 'norm:home' || reason === 'need:safety') && burning(s.heat[i]) && !next.heat[i]) value += 1;
        if (reason === 'norm:spent' && action === 'pump' && s.water <= 2) value += .5;
      }
    }
    if (value > best) { best = value; pick = move; }
  }
  let calls;
  for (const move of legal(s)) {
    if (bot === 'careless') return move;
    const [post,,,job] = move;
    if (post !== last || job !== lastJob) {
      calls=[];
      last = post;
      lastJob = job;
      replies = bot === 'careful' && move.length ? council(s,post,job)
        : job === 'river' ? river : job === 'shed' ? shed[post] : follows;
      if (bot==='careful' && move.length && s.favours?.length) for (const i of s.favours) {
        if (replies[i].plan!==replies[i].action) calls.push([i,council(s,post,job,i)]);
      }
    }
    evaluate(move,replies);
    for (const [i,answers] of calls) if (crew(move).includes(i))
      evaluate([post,move[1],move[2],job??'line',move[4]??null,i],answers);
  }
  return pick;
}
