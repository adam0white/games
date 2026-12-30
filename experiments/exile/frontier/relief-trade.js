// A stall can hire a workshop to bring food even if the carrier cannot
// afford the lot. It spends its own crowns and the seller's real stock.
import { bookedDay } from './road-pauses.js';
import { TRADE_SITES, quote } from './economy.js';
import { GOODS } from './progress.js';
import { DAILY_RECEIPTS } from './market-needs.js';

import { bellLoad, bellRequest, kitchenFee as fee, tillReserve } from './marsh-bell.js';

const foods=['grain','fish','bread','meal'];
// A stall budgets at most one full day's local receipts per portion.
const perPortion=DAILY_RECEIPTS;

// Only workshops hear advance orders. A person leaves their post for a
// barley field only after missing breakfast and failing to hire a carrier.
export function mealRequests(w,early=false){
  return TRADE_SITES.filter(to=>(early&&bellRequest(w,to)||
    w.consumption[to]?.food===null&&foods.every(k=>!w.market[to][k]))&&
    !w.carriers.some(c=>c.trip?.hire&&c.trip.to===to||
      c.receipt?.hire&&c.receipt.day===w.day&&c.receipt.site===to));
}

// Take as many portions as the stall can afford, then prefer the cheaper
// basket. Each successive purchase changes the price. Leave six at source.
export function provisions(w,from,to,capacity){
  if(from===to)return null;
  const bell=bellRequest(w,to),budget=w.market[to].coin-(bell?tillReserve:0);
  let best=null;
  for(const key of foods){
    const limit=Math.min(capacity,w.market[from][key]-6);
    let spent=0;
    for(let i=0;i<limit;i++){
      const units=i+1;
      spent+=quote(w,null,from,key,-i).buy;
      if(spent+fee(units)>budget||!Number.isSafeInteger(w.market[from].coin+spent))break;
      if(spent+fee(units)>perPortion*units)continue;
      if(!best||units>best.units||units===best.units&&spent<best.spent)
        best={key,units,spent,fee:fee(units)};
    }
  }
  // A workshop can make only one trip a day. Spend it on the reserve
  // only for a full load. Missed breakfasts still qualify for small lots.
  if(bell){
    if(best?.units!==bellLoad)return null;
    best.bell=true;
  }
  return best;
}

// A delivery can finish before the next carrier arrives. Count both the
// moving load and a same-day receipt against that kitchen's one request.
export function validDelivery(w,c,booked,full=false){
  function lot(day,from,to,key,units,price,paid,bell,active){
    const b=w.marshBell;
    if(bell!==undefined&&(bell!==true||units!==bellLoad||to!=='marsh'||b?.phase!==3||day<=b.day||!(day<=b.rang)))return false;
    if(day<2||from===to||!TRADE_SITES.includes(from)||!foods.includes(key)||!units||
      paid!==fee(units)||!Number.isSafeInteger(price)||price<2*units||
      price>GOODS[key].price*3*units||price+paid>perPortion*units)return false;
    if(active){
      if(booked.has(to)||c.coin<paid||bell&&c.trip&&(day!==b.rang||b.parcel?.left))return false;
      booked.add(to);
    }
    if(day===w.day){
      if(bell){
        if(!w.consumption?.marsh?.food||b.rang!==day||
          (c.trip?b.parcel?.left:b.parcel?.trade!==c.trade||b.parcel?.day!==day))return false;
      }else if(w.consumption?.[to]?.food!==null)return false;
    }
    return true;
  }
  const t=c.trip,r=c.receipt;
  if(r?.hire!==undefined){
    const day=r.hire?.ordered??r.day;
    if(r.hire?.ordered!==undefined&&(!full||!Number.isSafeInteger(day)||day>=r.day))return false;
    if(!r.hire||!c.trips||r.site!==c.site||r.day===w.day&&(t||c.count)||
      !lot(day,r.hire.from,r.site,r.key,r.units,r.hire.price,r.earned,r.hire.bell,r.day===w.day))return false;
  }
  if(t?.hire===undefined)return true;
  return !!t.hire&&c.site===c.from&&c.count<=(c.meal?3:2)&&!c.missed&&r?.day!==w.day&&
    lot(bookedDay(t,w),c.from,t.to,c.key,c.count,t.hire.price,t.hire.fee,t.hire.bell,true)&&
    c.cost===Math.ceil(t.hire.price/c.count);
}
