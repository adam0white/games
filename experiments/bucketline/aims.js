// What the fire screen says about the goals and the next embers. Display only.
import { mission, earned } from './campaign.js';
import { burning, council, dispatch, fire, hasSpare, hottest, jobs, legal, losses, play, save, sites, start, valid, RUIN } from './sim.js';
import { choose } from './bots.js';
import { shown } from './words.js';

// Turns that still bring embers. One can hit two roofs. The last lands on turn 10, the first turn that can win.
export const falls=s=>s.sparks.slice(s.turn).filter(wave=>wave.length).length;

// The next turn whose embers will catch a dry roof, and every roof they catch.
// A roof soaked now stays wet for this turn and two more (three with canvas),
// so look no further.
export function landing(s) {
  const reach=s.tool==='canvas'?4:3;
  for (let k=0;k<reach;k++) {
    const roofs=(s.sparks[s.turn+k] ?? []).map(([i])=>i).filter(i=>s.heat[i]!==RUIN && i!==s.gap && s.wet[i]<=k);
    if (roofs.length) return {roofs:[...new Set(roofs)],wait:k};
  }
  return {roofs:[],wait:-1};
}
// The one of them to wet first.
export function threatened(s) {
  const {roofs}=landing(s);
  return roofs.find(i=>canWet(s,i)) ?? roofs[0] ?? -1;
}
// What would keep the embers off that roof this turn: the well line, or the
// first job or favour that would. Empty if nothing would. One person with a
// wet canvas is enough in any job. The boat needs three.
export function wetBy(s,i) {
  if (s.heat[i]===RUIN) return '';
  for (const call of [undefined,...(s.favours ?? [])]) for (const job of jobs(s,i)) {
    const replies=council(s,i,job,call);
    if (replies.some((r,j)=>r.action==='screen' || r.action==='shed' || r.action==='line' && (s.water>0 || hasSpare(s,j))) ||
      replies.filter(r=>r.action==='river').length>2) return job!=='line'?job:call===undefined?'line':'favour';
  }
  return '';
}
export const canWet=(s,i)=>wetBy(s,i)!=='';
// Whose goat is in this fire, also after it is safe or lost.
export const goatOwner=s=>s.fireId?start(save({...s,moves:[]})).goat:-1;
// The homes this plan would lose this turn.
export function falling(s,plan) {
  const {heat}=fire(s,plan);
  return sites.filter(i=>s.heat[i]!==RUIN && heat[i]===RUIN);
}
// Every order for a pair, then the same orders with a favour called.
function* orders(s) {
  const moves=[...legal(s)].filter(move=>move.length);
  yield* moves;
  for (const call of s.favours ?? []) for (const [post,a,b,job='line',c=null] of moves) {
    const move=[post,a,b,job,c,call];
    if (valid(s,move)) yield move;
  }
}
// What an order leaves behind: after this turn, and after one more turn
// without help, so the next embers and the wind count too.
function outcome(s,move) {
  const next=play(s,move), then=next.outcome?next:play(next,[]);
  return {move,roof:move[0],call:move[5],lost:losses(next),later:losses(then),water:next.water,
    heat:then.heat.reduce((sum,h)=>sum+(burning(h)?h:0),0),won:next.outcome==='won',freed:Boolean(next.rescued && !s.rescued)};
}
const asGood=(a,b)=>a.lost<=b.lost && a.later<=b.later && a.heat<=b.heat+SLACK && a.water>=b.water-SLACK &&
  (a.won || !b.won) && (a.freed || !b.freed);
const SLACK=1;
const planFor=(s,{move,roof,call})=>dispatch(s,move,move.length?council(s,roof,move[3],call):[]);
// The one piece of advice for this turn, worked out once for each state.
// The guide's tips, its praise and the first roof all read it.
const known=new WeakMap();
export function advice(s) {
  if (!known.has(s)) known.set(s,advise(s));
  return known.get(s);
}
// Aim for what the careful planner would do. It frees the goat in only one
// fire of four, so free it first when that loses no more homes. `good` holds
// every order that ends about as well. The advised one is the easiest to explain.
function advise(s) {
  const all=[...orders(s)].map(move=>outcome(s,move));
  let aim=outcome(s,choose(s));
  if (s.goat>=0 && !aim.freed) aim=all.filter(o=>o.freed && o.call===undefined && o.lost<=aim.lost && o.later<=aim.later)
    .sort((a,b)=>a.heat-b.heat || b.water-a.water)[0] ?? aim;
  const ember=threatened(s), rest=outcome(s,[]);
  if (!aim.move.length || !s.heat.some(burning) && asGood(rest,aim))
    return {kind:s.heat.some(burning)?'tired':ember<0 || canWet(s,ember)?'hold':'rest',roof:ember<0?undefined:ember,good:[]};
  const doomed=falling(s,planFor(s,rest)), top=s.heat[hottest(s)];
  const good=all.filter(o=>asGood(o,aim)).map(o=>({...o,plan:planFor(s,o)}));
  const reason=({roof,plan})=>!plan.cool[roof]?0:doomed.includes(roof)?4:s.heat[roof]?s.heat[roof]===top?3:2:roof===ember?1.5:1;
  good.sort((a,b)=>(a.call!==undefined)-(b.call!==undefined) || reason(b)-reason(a) || a.heat-b.heat || b.water-a.water);
  const [{roof,call,plan,freed}]=good, still=falling(s,plan), falls=doomed.filter(i=>!still.includes(i));
  return {roof,call,good,goat:freed,falls:falls.length?falls:undefined,
    kind:!plan.cool[roof]?'own':s.heat[roof]?'cool':'wet'};
}
// The roof a turn opens on: the advised one while the guide is on, else the
// hottest, else the next to be hit.
export function firstRoof(s,guided) {
  const {roof}=guided?advice(s):{};
  if (roof!==undefined) return roof;
  const hot=hottest(s), ember=threatened(s);
  if (burning(s.heat[hot])) return hot;
  return ember>=0?ember:s.sparks.slice(s.turn).flat().find(([i])=>s.heat[i]!==RUIN)?.[0] ?? hot;
}

// Three goals with where they stand now. A star is only filled when nothing
// later in the fire can take it back.
export function aims(t,s) {
  const goals=s.fireId?mission(s.fireId).goals:[];
  const met=s.fireId?earned({...s,outcome:'won'}):[];
  return goals.map(goal=>{
    const [kind,n]=goal.split(':'), hit=met.includes(goal), on=s.outcome!=='';
    const count=now=>now+'/'+n;
    const own=kind==='rescue'?t('own'+goatOwner(s)):'';
    let label=t('aim'+kind[0].toUpperCase()+kind.slice(1),{n,own,name:shown[n]});
    let value, done=hit, missed=false;
    switch (kind) {
      case 'heat': value=t('aimMax',{now:s.damage,max:n}); missed=!hit; done=hit && on; break;
      case 'trust': value='♥ '+s.trust[n]+'/3'; done=hit && on; break;
      case 'spare': value=hit?t('aimDone'):count(s.used); break;
      case 'reserve': value=t('aimMin',{now:s.water,min:n}); done=hit && on; break;
      case 'fast': value=t('aimTurn',{now:s.turn+Number(!on)}); missed=on?!hit:s.turn>=+n; done=hit && on; break;
      case 'kept': missed=s.broken>0; done=hit && on; value=t(hit?'aimSoFar':'aimOpen'); break;
      case 'early': missed=!hit && s.turn>=4; value=t(hit?'aimDone':'aimOpen'); break;
      case 'rescue': missed=!hit && s.goat<0;
        // Embers can light that roof again, so this is no miss yet.
        value=t(hit?'aimDone':s.goat>=0 && !burning(s.heat[s.goat])?'aimGoatOut':'aimOpen'); break;
      case 'trip': missed=!hit && !s.boat; value=t(hit?'aimDone':'aimOpen'); break;
    }
    if (missed && !['heat','fast'].includes(kind)) value=t('aimMissed');
    const mark=missed?'✕ ':done?'★ ':'☆ ';
    // The fire screen has room for the goal and its number. Pause has the rest.
    // Met now, but it has to hold until the end.
    const holds=hit && !done && ['trust','reserve','kept'].includes(kind);
    const chip=(holds?'✓ ':mark)+t('chip'+kind[0].toUpperCase()+kind.slice(1),{n,name:shown[n],
      now:{heat:s.damage,trust:s.trust[n],spare:s.used,fast:s.turn+Number(!on)}[kind]});
    return {goal,state:missed?'missed':done?'done':'open',text:(holds?'✓ ':mark)+label+': '+value,chip,value,holds};
  });
}
