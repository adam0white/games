// Consumption is separate from sales. A winter fire, a departing boat and
// the watch's practice all remove goods, including on days nobody trades.
import { drawBell, meals } from './marsh-bell.js';
import { currentRules, learningRules } from './rules.js';
import { TRADES } from './guilds.js';

const uses={
  camp:['wood','cookfires',2],crossing:['fish','drying racks',2],
  mill:['grain','bread ovens',1],mine:['iron','pit props and chains',2],
  fort:['arrow','watch practice',2],keep:['glass','outgoing cargo',2],
  hill:['wool','weavers',2],marsh:['herb','clinic',2],harbour:['wood','shipwrights',2]
};
export const dailyMaterial=site=>uses[site][0];
// A crew can change one job on the first day of a season, or when
// supplies run short. The mill already sends spare wool to the shelters.
const repairs={
  camp:{coal:'fuel the cookfires'},crossing:{rope:'mend a fishing net'},
  mine:{stone:'shore up a tunnel',coal:'forge a pit chain'},fort:{wool:'pad a watch coat'},
  marsh:{salve:'dress a wound',wool:'line a splint'},
  harbour:{rope:'replace rigging',coal:'heat pitch',wool:'caulk a hull'}
};
const batches={crossing:['rope'],mine:['stone','coal'],fort:['wool'],marsh:['salve'],harbour:['rope']};
const buffer=18;
const roadKit=site=>site!=='mill'&&site!=='marsh';
export function localWork(site,key){
  if(key==='herb'&&roadKit(site))return 'restock the road shelter';
  return typeof key==='string'&&Object.hasOwn(repairs[site]||{},key)?repairs[site][key]:null;
}
function changeWork(w,site,key,wanted){
  const stock=w.market[site];
  if(stock[key]>=wanted&&w.day%4!==1)return;
  let choice;
  for(const k of Object.keys(repairs[site]||{})){
    if(stock[k]>12&&(!choice||stock[k]>stock[choice]))choice=k;
  }
  if(roadKit(site)&&stock.herb>buffer&&(!choice||stock.herb>stock[choice]))choice='herb';
  if(choice)stock[choice]--;
  return choice;
}
// The local households settle two accounts, six crowns for breakfast
// and six for the day's work. Pay only the share actually provided.
const service=6;
export const DAILY_RECEIPTS=2*service;
export const roadPay=4;
const reserve=2*DAILY_RECEIPTS;
export const roadShortage=w=>w.market.camp.stone<1?'stone':w.market.camp.coin<reserve+roadPay?'coin':null;
const payment=q=>(q.food?service:0)+Math.floor(service*(q.used+Number(!!q.second))/q.wanted);
// The loaded wagon crosses Greywood in both directions. After a delivery
// the crew packs the wheel ruts with stone. Rain opens the second rut.
// Pay the same rate as other local hands and leave two daily receipts free.
function mendRoad(w,stock,q){
  const cart=w.caravan;
  if(!learningRules(w)||!cart?.arrived||cart.recalled||!cart.count)return;
  const wet=w.weather==='rain'||w.weather==='storm';
  const need=wet?2:1;
  const funds=Math.max(0,stock.coin+(q.local??0)-reserve);
  // A granary hires one hand for the last rut during the working day.
  // Nothing is set aside. The first crew still bills at dawn.
  const shift=currentRules(w)&&w.built.granary>0;
  const used=Math.min(need-Number(shift),stock.stone,Math.floor(funds/roadPay));
  stock.stone-=used;
  q.road={need,used,...shift?{shift:true}:{}};
  if(used)stock.coin-=used*roadPay;
}
export function householdDemand(w,site,supply){
  const stock=w.market[site];
  const [key,purpose,base]=uses[site];
  // Local hands harvest even on a day the named worker is collecting
  // supplies. The craftsman's own output is accounted for in planWork.
  const winter=w.season==='winter';
  let gathered=0;
  const paused=[];
  for(const product of supply){
    // With six full loads still on hand, skip a batch of nonfood
    // goods. Existing stock stays on the shelves, including player sales.
    if(stock[product]>=buffer&&batches[site]?.includes(product)){
      paused.push(product);continue;
    }
    if(product==='coin'||stock[product]>=48)continue;
    const yieldToday=product===key?Number(!winter||stock[product]<5):winter?1:3;
    const added=Math.min(48-stock[product],yieldToday);
    stock[product]+=added;gathered+=added;
  }
  // After the barley runs out, use the more plentiful prepared food.
  // Bread travels well. A cook can keep it on the shelf by bringing stew.
  const stew=learningRules(w)&&!stock.grain&&stock.meal>stock.bread;
  let food=stew?'meal':meals.find(k=>stock[k]>0);
  if(food)stock[food]--;
  else if(site==='marsh')food=drawBell(w);
  const heat=winter&&['wood','wool','grain'].includes(key)?1:0;
  const upkeep=Number(w.built.bridge>0&&site!=='harbour'&&(w.day%2===0||w.built.house>0));
  const wanted=base+heat+upkeep;
  const second=changeWork(w,site,key,wanted);
  const used=Math.min(wanted-Number(!!second),stock[key]);
  stock[key]-=used;
  w.consumption[site]={key,purpose,wanted,used,food:food??null};
  if(second)w.consumption[site].second=second;
  if(paused.length)w.consumption[site].paused=paused;
  // Under the operating reserve, keep household receipts in the till.
  // Above it, pay local hands four crowns per unit they actually brought
  // in, up to one day's receipts. Record the net for the stall ledger.
  const q=w.consumption[site],wages=Math.min(DAILY_RECEIPTS,4*gathered);
  const local=Math.max(-wages,Math.min(650-stock.coin,payment(q)));
  if(local)q.local=local;
  if(site==='camp')mendRoad(w,stock,q);
  // Hill wool arrives by wagon. The fullers keep twelve bundles for
  // trade and felt the surplus into travel blankets for the road shelters.
  if(site==='mill'&&stock.wool>12){
    const blankets=Math.min(stock.wool-12,winter?4:3);
    stock.wool-=blankets;
    w.consumption[site].blankets=blankets;
  }
}
function validRoad(w,q){
  if(q?.need!==(w.weather==='rain'||w.weather==='storm'?2:1)||
      !Number.isSafeInteger(q.used)||q.used<0||q.used>q.need)return false;
  if(q.shift===undefined)return q.hand===undefined;
  if(q.shift!==true||!currentRules(w)||!w.built.granary||w.day<2)return false;
  if(q.hand===undefined)return q.used<q.need;
  if(!q.used||w.dayTime<w.dayLength/12)return false;
  return q.hand==='mara'?w.residents.mara.purse!==undefined:TRADES.includes(q.hand);
}
export function validConsumption(w,sites){
  const rows=w.consumption;
  if(!rows||typeof rows!=='object'||Array.isArray(rows))return false;
  const keys=Object.keys(rows);
  return (w.day===1&&!keys.length||keys.length===sites.length)&&keys.every(site=>{
    if(!sites.includes(site))return false;
    const q=rows[site],[key,purpose]=uses[site];
    return q?.key===key&&q.purpose===purpose&&Number.isSafeInteger(q.used)&&q.used>=0&&
      Number.isSafeInteger(q.wanted)&&q.wanted>=q.used&&q.wanted>0&&q.wanted<=4&&
      [null,'grain','bread','fish','meal'].includes(q.food)&&
      (q.second===undefined||q.used<q.wanted&&!!localWork(site,q.second))&&
      (q.paused===undefined||Array.isArray(q.paused)&&q.paused.length>0&&
        new Set(q.paused).size===q.paused.length&&q.paused.every(k=>batches[site]?.includes(k)))&&
      (q.local===undefined||Number.isSafeInteger(q.local)&&q.local!==0&&
        q.local>=-DAILY_RECEIPTS&&q.local<=payment(q))&&
      (q.road===undefined||learningRules(w)&&site==='camp'&&validRoad(w,q.road))&&
      (q.blankets===undefined||site==='mill'&&Number.isSafeInteger(q.blankets)&&
        q.blankets>0&&q.blankets<=(w.season==='winter'?4:3));
  });
}
