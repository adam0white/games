// What the fire screen says about the goals and the next embers. Display only.
import { mission, earned } from './campaign.js';
import { burning, council, dispatch, fire, hasSpare, hottest, jobs, legal, save, sites, start, valid, RUIN, SPREAD } from './sim.js';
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
// Every order with its plan, then the same orders with a favour called.
function* plans(s) {
  const asked=new Map();
  const plan=move=>{
    const [post,,,job,,call]=move, key=[post,job,call].join();
    if (!asked.has(key)) asked.set(key,council(s,post,job,call));
    return {move,call,plan:dispatch(s,move,asked.get(key))};
  };
  const moves=[...legal(s)].filter(move=>move.length);
  yield* moves.map(plan);
  for (const call of s.favours ?? []) for (const [post,a,b,job='line',c=null] of moves) {
    const move=[post,a,b,job,c,call];
    if (valid(s,move)) yield plan(move);
  }
}
const isLine=move=>(move[3] ?? 'line')==='line';
// The most any two people, or any with these among them, could take off that roof,
// and whose favour it takes. No favour if another pair does as much.
export function coolest(s,roof,...these) {
  let most=0, plain=0, call;
  for (const {move,plan,call:called} of plans(s)) if (move[0]===roof && isLine(move) && these.every(i=>move.slice(1,3).includes(i))) {
    if (called===undefined) plain=Math.max(plain,plan.cool[roof]);
    if (plan.cool[roof]>most) { most=plan.cool[roof]; call=called; }
  }
  return {most,plain,call};
}
// The goat comes first while its house burns, unless another home is about
// to fall. Freeing it at once won and met the goal on all of 200 boards.
const goatNow=s=>s.goat>=0 && burning(s.heat[s.goat]) && mission(s.fireId).goals.includes('rescue') &&
  (s.heat[hottest(s)]<RUIN-2 || hottest(s)===s.goat);
// The homes this plan would lose this turn.
export function falling(s,plan) {
  const {heat}=fire(s,plan);
  return sites.filter(i=>s.heat[i]!==RUIN && heat[i]===RUIN);
}
// The one piece of advice for this turn. The guide and the line above Send
// both read it, so they cannot disagree. If doing it could lose a home that
// another order keeps, that order's roof comes first. `falls` says for whom.
// `risk` says that a weaker pair at the usual roof would lose one.
export function advice(s) {
  const usual=habit(s), falls=falling(s,dispatch(s,[]));
  // Water never adds heat, so a home that stands through a rest is safe.
  if (!falls.length) return usual;
  const all=[...plans(s)], keep=all.filter(({plan})=>!falling(s,plan).length);
  if (!keep.length) return usual;
  if (usual.kind==='cool') {
    const {roof,goat}=usual;
    const asked=all.filter(({move,plan,call})=>move[0]===roof && isLine(move) && call===undefined && (!goat || plan.actions.includes('rescue')));
    const most=Math.min(s.heat[roof],7,Math.max(...asked.map(({plan})=>plan.cool[roof])));
    if (asked.every(one=>one.plan.cool[roof]<most || keep.includes(one))) return {...usual,risk:true};
  }
  const byHeat=(a,b)=>s.heat[b]-s.heat[a], order=[...falls.toSorted(byHeat),...sites.toSorted(byHeat)];
  const free=keep.filter(({call})=>call===undefined), from=free.length?free:keep;
  const roof=order.find(i=>from.some(({move})=>move[0]===i));
  return {kind:'cool',roof,falls,call:from.find(({move})=>move[0]===roof).call};
}
function habit(s) {
  const ember=threatened(s);
  if (!s.heat.some(burning))
    return ember<0?{kind:'hold'}:{kind:canWet(s,ember)?'wet':'rest',roof:ember};
  const roof=hottest(s);
  if (goatNow(s)) return {kind:'cool',roof,goat:true};
  // The shed keeps embers off a roof. It does not cool one.
  if (s.water<2 && (s.heat[roof]<SPREAD || ['','shed'].includes(wetBy(s,roof)))) {
    // One bucket is no pair, but it is enough to wet a cold roof in time.
    const now=s.sparks[s.turn].find(([i])=>!s.heat[i] && !s.wet[i] && i!==s.gap)?.[0];
    if (now!==undefined && canWet(s,now)) return {kind:'wet',roof:now};
    return {kind:'water'};
  }
  return {kind:'cool',roof};
}
// The roof the advice is about, else the hottest, else the next to be hit.
export function firstRoof(s,hottest) {
  const {roof}=advice(s);
  if (roof!==undefined) return roof;
  if (s.heat.some(burning)) return hottest;
  return s.sparks.slice(s.turn).flat().find(([i])=>s.heat[i]!==RUIN)?.[0] ?? hottest;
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
    return {goal,state:missed?'missed':done?'done':'open', text:(missed?'✕ ':done?'★ ':'☆ ')+label+': '+value};
  });
}
