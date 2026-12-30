// The road kitchens pool spare food at dawn. A portion goes out only on
// an observed need in a committed actor step (hf/relief.js). No coins or
// personal details pass through the shared store.
import { meals } from './marsh-bell.js';
import { noteMarket } from './story/inquest.js';
import { CAST } from './story/people.js';
import { TRADES } from './guilds.js';
import { GOODS } from './progress.js';
import { fail, pass } from './mechanics.js';
import { learningRules } from './rules.js';

export const capacity=18; // Two spare portions for each of the nine kitchens.
export const emptyPantry=()=>({stock:0,served:0,short:0,fromStalls:0,fromGranary:0,gifts:0});
export const shortage=w=>!!w.kitchens?.short&&w.kitchens.short>=w.day-1&&!w.kitchens.stock;
export const giftsOpen=(w,p)=>!!(w.kitchens||w.built.granary||p.stats.charters);
export const received=w=>w.kitchens?w.kitchens.served+w.kitchens.stock:0;
export const surplus=(w,take=0)=>Math.max(0,w.stores.grain-take+2*w.built.granary-16);

// The traveller gives up exactly today's claim. Never promise a later
// withdrawal from another traveller's share, a future harvest or a pack.
export function shareOffer(w,amount){
  if(!learningRules(w)||!amount||!w.built.granary||(w.kitchens?.stock??0)+amount>capacity)return;
  return {kind:'giveShare',day:w.day,amount,received:received(w)};
}

export function giveShare(w,p,a,amount){
  const q=shareOffer(w,amount);
  if(!q||a.day!==q.day||a.amount!==q.amount||a.received!==q.received)
    return fail('Check your share and the kitchen stock again.');
  w.stores.grain-=amount;p.collected=w.day;
  const pantry=w.kitchens??=emptyPantry();
  pantry.stock+=amount;pantry.gifts+=amount;
  return pass('Gave your share of '+amount+' barley to the road kitchens.',{portions:amount});
}

export function stockKitchens(w){
  const q=w.kitchens;
  if(!q||q.stock>=capacity)return;
  // No automatic levy after two clear days. Keep shares at the granary.
  // Divert only the overflow that the store cannot hold this morning.
  const grain=Math.min(surplus(w),capacity-q.stock);
  q.stock+=grain;q.fromGranary+=grain;
  if(Math.max(q.short,q.last?.day??0)<Math.max(1,w.day-2))return;
  // After local breakfast and storm damage, each stall can spare at most
  // two units. Leave four in trade. Draw from the fullest shelf first.
  for(let pass=0;pass<2&&q.stock<capacity;pass++){
    for(const [site,m] of Object.entries(w.market)){
      const key=meals.reduce((a,b)=>m[b]>m[a]?b:a);
      if(m[key]<=4)continue;
      m[key]--;q.stock++;q.fromStalls++;
      noteMarket(w,site,key,-1,'gift');
      if(q.stock===capacity)break;
    }
  }
}

// The displayed cumulative number of deposits distinguishes a stale
// quote even when another traveller's gift has already been served.
export function leaveFood(w,p,site,a){
  if(!site||!Object.hasOwn(w.market,site)||site!==a.site)return fail('Give food at a local stall.');
  if(!giftsOpen(w,p)||!meals.includes(a.key)||!p.bag[a.key])return fail('Choose food from your pack.');
  if(a.day!==w.day||a.received!==received(w))return fail('The kitchen has changed. Check the stock.');
  if(w.kitchens?.stock>=capacity)return fail('The road kitchens are full.');
  const q=w.kitchens??=emptyPantry();
  p.bag[a.key]--;q.gifts++;q.stock++;
  return pass('Gave 1 '+GOODS[a.key].name.toLowerCase()+' to the road kitchens.');
}

const guests={dena:['hill','camp','harbour'],lev:['hill','camp','harbour','mill'],
  maud:['roads'],soren:['arch'],drover:['caravan'],ferrin:['mine'],sedge:['crossing']};
const names=new Set([...CAST.map(q=>q.id),...TRADES.map(id=>'carrier-'+id)]);
const nat=n=>Number.isSafeInteger(n)&&n>=0;
export function validPantry(w,sites){
  const q=w.kitchens;
  if(q===undefined)return true;
  if(!q||typeof q!=='object'||Array.isArray(q)||!Object.keys(emptyPantry()).every(k=>nat(q[k]))||
    q.stock>capacity||q.short>w.day||q.stock+q.served!==q.gifts+q.fromStalls+q.fromGranary||
    !Number.isSafeInteger(q.served+q.stock)||q.fromStalls>18*(w.day-1)||q.fromGranary>6*(w.day-1)||
    Object.keys(q).length!==(q.served?7:6))return false;
  if(!q.served)return true;
  const r=q.last;
  if(!r||Object.keys(r).length!==3||!nat(r.day)||!r.day||r.day>w.day||
     typeof r.id!=='string'||typeof r.site!=='string')return false;
  return names.has(r.id)?sites.includes(r.site):Object.hasOwn(guests,r.id)&&guests[r.id].includes(r.site);
}
