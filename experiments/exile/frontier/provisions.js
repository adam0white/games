// One reading for the pack, shortcuts, and settlement on the authority.
// A cold traveller still needs the right food. Bread never raises warmth.
import { healing } from './training.js';
import { skill } from './progress.js';

export function provision(p,k,amount=1){
  const amounts=k==='salve'?{health:(skill(p,'healer')?69:44)+healing(p)}:k==='herb'?{health:14}:
    k==='meal'?{hunger:75,warmth:50}:k==='bread'?{hunger:40}:k==='grain'?{hunger:12}:null;
  if(!amounts)return null;
  const gains=Object.entries(amounts).map(([key,n])=>({
    key,name:key==='hunger'?'Food':key==='health'?'Health':'Warmth',amount:n,
    after:Math.min(100,p[key]+n*amount),before:p[key],
  }));
  return {heal:!!amounts.health,gains,helps:gains.some(g=>g.after>g.before)};
}
// The last portion must still change a displayed point. A tenth of a
// point spent walking away from camp cannot cost another loaf.
export const usefulPortions=item=>Math.max(...item.gains.map(g=>Math.ceil((100-Math.ceil(g.before))/g.amount)));
export const visibleGain=g=>Math.ceil(g.after)-Math.ceil(g.before);

export function relief(p,kind,spare=()=>true){
  // A smaller serving can be enough. Keep stew for cold weather when
  // another portion will do, and medicine for a larger wound.
  const order=kind==='food'?
    usefulPortions(provision(p,'grain'))<=1?['grain','bread','meal']:['bread','grain','meal']:
    usefulPortions(provision(p,'herb'))<=1?['herb','salve']:['salve','herb'];
  const ready=order.filter(k=>p.bag[k]&&usefulPortions(provision(p,k)));
  return ready.find(spare)||ready[0]||order.find(k=>p.bag[k])||order[0];
}
// A raw trout needs cooking. Use the same groups on Pack and Trade.
const food=new Set(['grain','fish','meal','bread','herb','salve']);
export function goodsIn(k,category,p){
  switch(category){
    case 'food':return food.has(k);
    case 'work':return !food.has(k);
    case 'own':return p.bag[k]>0;
    default:return true;
  }
}
