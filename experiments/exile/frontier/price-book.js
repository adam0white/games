// Opening a stall copies its posted prices. A bid is the full price for
// the next n units, capped by the money in the till at that visit.
import { goods } from './progress.js';
import { TRADE_SITES, LOAD_LIMIT, quote, lotQuote, boardPrice } from './economy.js';
import { itinerary } from './roadbook.js';
import { siteAt } from './valley.js';
import { gone } from './absence.js';
import { localDispatch } from './dispatch.js';
import { marker } from './wayfarers.js';

// Count actual competing shipments for the economic simulation report.
export function incomingGoods(w,to,key){
  let count=0;
  for(const c of w.carriers){
    if(c.trip?.to===to&&!c.trip.hire?.bell&&c.key===key&&c.count>0&&!gone(w,marker(c.trade)))count+=c.count;
  }
  return count;
}

export function localPrice(w,p,key){
  const site=siteAt(p);
  return TRADE_SITES.includes(site)&&goods.includes(key)?boardPrice(w,p,site,key):null;
}

// A carrier's report stays at the receiving stall. The household's own
// same-day observation takes precedence, including an unfunded bid.
function notes(w,p,seenPrices){
  const report=w&&localDispatch(w,p);
  return (site,key)=>{
    const own=seenPrices?.get(key)?.get(site);
    return report&&report.site===site&&report.key===key&&(!own||own.day<report.day)?report:own;
  };
}

export function priceBook(w,p,key,seenPrices){
  if(!goods.includes(key))return [];
  const here=siteAt(p),read=notes(w,p,seenPrices);
  return TRADE_SITES.map(site=>{
    const rates=site===here?boardPrice(w,p,site,key):read(site,key);
    if(!rates)return {site,unknown:true};
    return {site,here:site===here,...rates,open:rates.buy>0,bidding:rates.sell>0};
  }).sort((a,b)=>Number(!!b.here)-Number(!!a.here)||Number(!!a.unknown)-Number(!!b.unknown)||
    (b.sell||0)-(a.sell||0)||(a.buy||0)-(b.buy||0));
}

// Each unit lowers the buyer's next bid and increases the next asking price.
// Stop at the first unit without a positive spread or a funded buyer.
function rankLoads(w,p,only,limit,read){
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
      const record=read(to,key);
      if(!record)continue;
      let revenue=0,amount=0;
      for(const ask of asks){
        const total=record.bids[amount];
        if(!total||total-revenue<=ask)break;
        revenue=total;amount++;
      }
      if(!amount)continue;
      const bill=lotQuote(w,p,site,key,'buy',amount);
      if(!bill)continue;
      routes.push({bill,to,revenue,profit:revenue-bill.price,day:record.day,
        ...(record.trade?{dispatch:record}:{})});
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

// No live destination fallback. A remembered bid may be stale even on
// the same day. Only the purchase at the local stall commits any crowns.
export function rememberedRoutes(w,p,seenPrices,only='',limit=3){
  return rankLoads(w,p,only,limit,notes(w,p,seenPrices))
    .map(({bill,day,...route})=>({...route,bill:{...bill,notedDay:day}}));
}

// Recheck the displayed plan against the same local report or personal note at activation.
// The room owns the actual charge and later sale. It never gets the notebook.
export function recordedBid(seenPrices,bill,to,revenue,w,p){
  const record=notes(w,p,seenPrices)(to,bill.key);
  return !!record&&record.day===bill.notedDay&&Number.isSafeInteger(bill.amount)&&
    bill.amount>0&&bill.amount<=record.bids.length&&record.bids[bill.amount-1]===revenue;
}

// Full-information reference for economic simulations and legacy replays.
// No player-facing route or price page uses this counterfactual.
export function merchantRoutes(w,p,only='',limit=3){
  return rankLoads(w,p,only,limit,(site,key)=>boardPrice(w,p,site,key))
    .map(({day,...route})=>({...route,incoming:incomingGoods(w,route.to,route.bill.key)}));
}
