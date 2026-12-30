// Each workshop copies one public bid at departure. The destination's
// customary products are known. Its stock, prices and till are not.
import { boardPrice, TRADE_SITES, staples } from './economy.js';
import { GOODS } from './progress.js';
import { workshopName } from './guilds.js';
import { siteAt } from './valley.js';
import { weatherFor } from './survey.js';
import { booked, bookedDay } from './road-pauses.js';

export function takeDispatch(w,c){
  let best=0;
  for(const key of staples(c.trip.to)){
    const q=boardPrice(w,null,c.site,key);
    const rate=q.sell/GOODS[key].price;
    if(rate<=best)continue;
    best=rate;
    c.trip.dispatch={site:c.site,key,day:w.day,stock:q.stock,funded:q.bids.at(-1),bridge:!!w.built.bridge};
  }
}

// Only the final handover can publish. A long delay must not displace
// a newer observation. Each of the nine boards keeps at most one report.
export function postDispatch(w,c){
  const {to,dispatch}=c.trip;
  const boards=w.dispatches??={};
  if(boards[to]?.day>dispatch.day)return;
  boards[to]={...dispatch,trade:c.trade,arrived:w.day};
}

// Price the recorded stock with the original season, road and funded
// amount. A buyer pays today's actual bid only at the point of sale.
function rates(w,r){
  const {site,key,day,stock,bridge,funded}=r;
  const view={day,season:weatherFor(w,day).season,built:{bridge},market:{[site]:{[key]:stock,coin:funded}}};
  return boardPrice(view,null,site,key);
}
export function localDispatch(w,p){
  const r=w.dispatches?.[siteAt(p)];
  if(r)return {...rates(w,r),key:r.key,arrived:r.arrived,trade:r.trade};
}
export function dispatchSource(w,r){
  return workshopName(w.seed,r.trade)+' · Arrived Day '+r.arrived;
}

export function validDispatches(w){
  const enabled=w.lived===1&&w.tech.includes('ledger');
  if(!enabled)return w.dispatches===undefined&&w.carriers.every(c=>c.trip?.dispatch===undefined);
  const start=w.annals?.find(([,id])=>id==='ledger')?.[0];
  if(!start||!w.built.granary||!['weaving','rigging','hoist'].every(k=>w.tech.includes(k)))return false;
  const valid=(r,to,n)=>r&&Object.keys(r).length===n&&TRADE_SITES.includes(r.site)&&r.site!==to&&
    staples(to).includes(r.key)&&Number.isSafeInteger(r.day)&&r.day>=start&&r.day<=w.day&&
    Number.isSafeInteger(r.stock)&&r.stock>=0&&Number.isSafeInteger(r.funded)&&r.funded>0&&
    typeof r.bridge==='boolean'&&(!r.bridge||w.built.bridge)&&rates(w,r).bids.at(-1)===r.funded;
  for(const {trip:t,site} of w.carriers){
    if(t?.dispatch===undefined)continue;
    const r=t.dispatch;
    if(t.forage||w.tick<booked(t)||!valid(r,t.to,6)||r.site!==site||r.day<bookedDay(t,w)||r.day>1+Math.floor(t.depart/w.dayLength))return false;
  }
  if(w.dispatches===undefined)return true;
  return w.dispatches&&typeof w.dispatches==='object'&&!Array.isArray(w.dispatches)&&
    Object.keys(w.dispatches).length>0&&Object.entries(w.dispatches).every(([to,r])=>{
      if(!TRADE_SITES.includes(to)||!valid(r,to,8)||!Number.isSafeInteger(r.arrived)||r.arrived<r.day)return false;
      const c=w.carriers.find(c=>c.trade===r.trade);
      return c?.trips&&c.receipt?.day>=r.arrived&&(c.receipt.day!==r.arrived||
        c.receipt.site===to&&!['missed','collected'].includes(c.receipt.handoff));
    });
}
