// A quay holds actual cargo. Booking reserves its delivery fee at the receiving
// port. Sailing or losing a connection never pays it out. Only the harbourmaster
// can accept a delivery, and the same docket can be settled just once.
import { berthPremium, payBerth } from './attendance.js';
import { fnv1a } from '../../kit/seed.js';
import { ISLANDS } from './tidewater.js';
import { seaLife } from './story/straits.js';
import { GOODS, gain, skill } from './progress.js';
import { recordPurchase } from './purchases.js';
import { event, pass, fail } from './mechanics.js';
import { distance } from './valley.js';
import { canSpare } from './economy.js';
import { learningRules } from './rules.js';

const ports=Object.keys(ISLANDS);
const crops={roads:'rope',light:'coal',green:'bread',salt:'meal',arch:'salve'};
const cargo=Object.values(crops);
export const importTarget=4;
export const quayGoods=Object.freeze(cargo);
const surcharge=n=>Math.max(1,4-Math.floor(n/2));
export const portId=id=>typeof id==='string'&&Object.hasOwn(ISLANDS,id);
export function newPorts(){
  return Object.fromEntries(ports.map(id=>[id,{
    coin:96,stock:Object.fromEntries(cargo.map(key=>[key,key===crops[id]?16:3])),
  }]));
}
export function restock(w){
  for(const id of ports){
    const port=w.ports[id];
    for(const key of cargo){
      // Households consume one import each dawn. The workshops keep up a
      // surplus of their own produce even on storm days.
      if(key===crops[id])port.stock[key]=Math.min(36,port.stock[key]+(w.weather==='storm'?4:8));
      else if(port.stock[key]>0)port.stock[key]--;
    }
    port.coin=Math.min(240,port.coin+28);
  }
}
function docket(w,from,day){
  // One permutation of destinations, no self-routes. Two goods per docket.
  const shift=1+fnv1a('quay/'+w.seed+'/'+day)%4;
  const to=ports[(ports.indexOf(from)+shift)%ports.length],key=crops[from];
  const fee=4+Math.floor(distance(ISLANDS[from].launch,ISLANDS[to].launch)/70);
  return {day,from,to,key,count:2,fee};
}
export function portLedger(w,p,id,authority=false){
  if(!portId(id))return null;
  const {stock}=w.ports[id],run=docket(w,id,w.day);
  const cargo=p.cargo,open=!p.manifests.includes(id)&&stock[run.key]>=run.count&&w.ports[run.to].coin>=run.fee;
  const {fare,stock:bread}=seaLife(w,p);
  const items=Object.entries(stock).map(([key,n])=>{
    const local=key===crops[id],charged=local?0:surcharge(n);
    const price=Math.max(1,GOODS[key].price+(local?-1:charged-fare)-(skill(p,'bargain')?1:0));
    const item={key,n,price,local};
    if(learningRules(w)&&!local&&n<importTarget){
      // Keep one crown between the bid and the next buyer's best price,
      // including both the charter and Bargain discounts. Shipping fees
      // have already left this till when the crate was booked.
      item.bid=GOODS[key].price+surcharge(n+1)-3;
      item.funded=w.ports[id].coin>=item.bid;
      item.spare=canSpare(p,key,1);
    }
    return item;
  });
  const receiving=cargo?.to===id;
  const bonus=skill(p,'caravan')&&(!receiving||w.ports[id].coin>0)?1:0;
  const berth=receiving?berthPremium(w,id,bonus,authority):0;
  const payout=receiving?cargo.fee+bonus+berth:0;
  return {id,run,open,items,cargo,extra:bread&&!p.delivered,bonus,berth,payout};
}
export function settlePort(w,p,id,a){
  const {run,open,cargo,items,extra,bonus,payout}=portLedger(w,p,id,true);
  const here=w.ports[id];
  if(a.method==='sell'){
    const item=items.find(i=>i.key===a.key);
    if(!item?.bid||a.day!==w.day||a.stock!==item.n||a.price!==item.bid)
      return fail('Check the current offer at this pier.');
    if(!item.funded)return fail('The quay cannot pay for that now.');
    if(!item.spare)return fail('Bring one spare '+GOODS[item.key].name.toLowerCase()+'.');
    if(!Number.isSafeInteger(p.bag.coin+item.bid))return fail('This trade is too large.');
    here.stock[item.key]++;here.coin-=item.bid;
    p.bag[item.key]--;p.bag.coin+=item.bid;p.stats.trade++;
    event(w,'coin',p,'',p.id);
    return pass('Sold 1 '+GOODS[item.key].name.toLowerCase()+' · +'+item.bid+' crowns');
  }
  if(a.method==='buy'){
    const item=items.find(i=>i.key===a.key);
    if(!item||!item.n)return fail('Sold out.');
    if(a.price!==item.price||a.day!==undefined&&a.day!==w.day||a.stock!==undefined&&a.stock!==item.n)
      return fail('The offer has changed. Check the stall again.');
    if(p.bag.coin<item.price)return fail('You need '+item.price+' crowns.');
    if(!recordPurchase(p,item.key,1,item.price))return fail('This trade is too large.');
    here.stock[item.key]--;here.coin+=item.price;p.bag.coin-=item.price;p.bag[item.key]++;p.stats.trade++;
    event(w,'coin',p,'',p.id);
    return pass(GOODS[item.key].name+' · paid '+item.price+' crowns.');
  }
  if(a.method==='load'){
    if(cargo||!open||a.day!==run.day||a.to!==run.to)return fail('Check the current shipping order.');
    w.ports[run.to].coin-=run.fee;
    here.stock[run.key]-=run.count;p.cargo=run;
    p.course=run.to;
    event(w,'cargo',p,'',p.id);
    return pass('Carry the sealed crate to '+ISLANDS[run.to].name+'.');
  }
  if(!cargo||a.day!==cargo.day||a.from!==cargo.from)return fail('Check the bill of lading.');
  if(a.method==='return'&&id===cargo.from){
    here.stock[cargo.key]+=cargo.count;
    w.ports[cargo.to].coin+=cargo.fee;p.cargo=null;
    if(p.course===cargo.to)p.course=null;
    return pass('Crate returned. The fee went back to the buyer.');
  }
  if(a.method!=='deliver'||id!==cargo.to)return fail('Take this crate to '+ISLANDS[cargo.to].name+'.');
  if(a.price!==undefined&&a.price!==payout)return fail('The quay rate changed. Check the bill before unloading.');
  here.stock[cargo.key]+=cargo.count;
  const tip=bonus&&here.coin>0?1:0;
  const berth=payBerth(w,id,tip),paid=cargo.fee+tip+berth;
  here.coin-=tip+berth;p.bag.coin+=paid;
  if(extra)p.bag.bread++;
  p.cargo=null;p.delivered=true;
  if(cargo.day===w.day)p.manifests.push(cargo.from);
  p.stats.shipments++;gain(p,10,'seamanship');
  event(w,'cargo',p,'',p.id);
  return pass(GOODS[cargo.key].name+' unloaded · '+paid+' crowns'+(berth?' including 1 for the prepared berth':'')+
    (extra?' and a flatbread.':'.'));
}
const count=n=>Number.isSafeInteger(n)&&n>=0;
const record=o=>o&&typeof o==='object'&&!Array.isArray(o);
export function validPorts(w){
  return record(w.ports)&&Object.keys(w.ports).length===ports.length&&ports.every(id=>{
    const m=w.ports[id];
    return record(m)&&count(m.coin)&&record(m.stock)&&Object.keys(m.stock).length===cargo.length&&cargo.every(k=>count(m.stock[k]));
  });
}
export function validDocket(w,p){
  if(!count(p.stats.shipments)||typeof p.delivered!=='boolean'||!Array.isArray(p.manifests)||
     !p.manifests.every(k=>portId(k)&&p.coasts?.includes(k))||new Set(p.manifests).size!==p.manifests.length||
     p.manifests.length>p.stats.shipments||p.manifests.length&&!p.delivered||
     p.delivered&&!p.stats.shipments)return false;
  const d=p.cargo;
  if(d===null)return true;
  if(!record(d)||!portId(d.from)||!p.coasts?.includes(d.from)||!count(d.day)||!d.day||d.day>w.day||
    (d.day===w.day&&p.manifests.includes(d.from)))return false;
  const posted=docket(w,d.from,d.day);
  return Object.keys(d).length===Object.keys(posted).length&&Object.entries(posted).every(([k,v])=>d[k]===v);
}
