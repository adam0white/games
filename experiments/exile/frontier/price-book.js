// Indicative resale prices. A purchase at the source is the only commitment.
// Rank a short list of actual loads without moving the player or holding stock.
import { goods } from './progress.js';
import { TRADE_SITES, LOAD_LIMIT, quote, lotQuote } from './economy.js';
import { itinerary } from './roadbook.js';
import { siteAt } from './valley.js';
import { gone } from './absence.js';
import { marker } from './wayfarers.js';

// The trade map and load offers must count the same competing shipments.
export function incomingGoods(w,to,key){
  let count=0;
  for(const c of w.carriers){
    if(c.trip?.to===to&&!c.trip.hire?.bell&&c.key===key&&c.count>0&&!gone(w,marker(c.trade)))count+=c.count;
  }
  return count;
}

export function priceBook(w,p,key){
  if(!goods.includes(key))return [];
  const here=siteAt(p);
  return TRADE_SITES.map(site=>{
    const rates=quote(w,p,site,key);
    return {site,here:site===here,...rates,
      open:rates.stock>0,bidding:rates.coin>=rates.sell};
  }).sort((a,b)=>Number(b.here)-Number(a.here)||Number(b.bidding)-Number(a.bidding)||b.sell-a.sell||a.buy-b.buy);
}

// Each unit lowers the buyer's next bid and increases the next asking price.
// Stop at the first unit without a positive spread or a funded buyer.
export function merchantRoutes(w,p,only='',limit=3){
  const site=siteAt(p);
  if(!TRADE_SITES.includes(site))return [];
  const stall=w.market[site];
  const routes=[];
  for(const key of goods){
    if(only&&key!==only)continue;
    const asks=[];
    let cost=0;
    for(let i=0;i<Math.min(LOAD_LIMIT,stall[key]);i++){
      const ask=quote(w,p,site,key,-i).buy;
      if(cost+ask>p.bag.coin)break;
      asks.push(ask);cost+=ask;
    }
    if(!asks.length)continue;
    for(const to of TRADE_SITES){
      if(to===site)continue;
      let revenue=0,amount=0;
      for(const ask of asks){
        const price=quote(w,p,to,key,amount).sell;
        if(price<=ask||revenue+price>w.market[to].coin)break;
        revenue+=price;amount++;
      }
      if(!amount)continue;
      const bill=lotQuote(w,p,site,key,'buy',amount);
      if(!bill)continue;
      const incoming=incomingGoods(w,to,key);
      routes.push({bill,to,revenue,profit:revenue-bill.price,incoming});
    }
  }
  const picks=[];
  const destinations=new Set();
  for(const deal of routes.sort((a,b)=>b.profit-a.profit||a.bill.price-b.bill.price)){
    if(destinations.has(deal.to))continue;
    const road=itinerary(w,p,deal.to);
    if(!road)continue;
    destinations.add(deal.to);
    picks.push({...deal,meters:Math.ceil(road.meters),note:road.note});
    if(picks.length===limit)break;
  }
  return picks;
}
