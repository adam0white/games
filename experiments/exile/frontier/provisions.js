// One reading for the pack, shortcuts, and settlement on the authority.
// A cold traveller still needs the right food. Bread never raises warmth.
import { healing } from './training.js';
import { skill } from './progress.js';

export function provision(p,k){
  const amounts=k==='salve'?{health:(skill(p,'healer')?69:44)+healing(p)}:k==='herb'?{health:14}:
    k==='meal'?{hunger:75,warmth:50}:k==='bread'?{hunger:40}:k==='grain'?{hunger:12}:null;
  if(!amounts)return null;
  const gains=Object.entries(amounts).map(([key,n])=>({
    key,name:key==='hunger'?'Food':key==='health'?'Health':'Warmth',amount:n,
    after:Math.min(100,p[key]+n),before:p[key],
  }));
  return {heal:!!amounts.health,gains,helps:gains.some(g=>g.after>g.before)};
}
export function relief(p,kind){
  const order=kind==='food'?['bread','meal','grain']:['salve','herb'];
  return order.find(k=>p.bag[k]&&provision(p,k).helps)||order.find(k=>p.bag[k])||order[0];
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
