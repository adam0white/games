// Keep three quantities distinct. A stall bids for the whole delivery.
// The rider can sell what's already in the pack or buy only what's missing.
// Each price comes from an actual cumulative quote, never a unit multiple.
import { crowns, impression, recentPrice } from './appraisal.js';
import { commission, keepFor, TRADE_SITES } from './economy.js';
import { itemIcon } from './goods-art.js';
import { esc } from './icons.js';
import { clockText } from './mechanics.js';
import { localBoard, marketName } from './price-book.js';
import { siteAt } from './valley.js';

const ask=(q,n)=>n===1?q.buy:q.asks?.[n-1];
const stamp=(w,q,live)=>marketName(q.site)+' · '+(live?'Day '+w.day+' · '+clockText(w):'Seen day '+q.day);
const cash=n=>itemIcon('coin')+n+'<span class="a11y" data-plain>'+(n===1?' crown':' crowns')+'</span>';
const line=text=>'<span>'+esc(text)+'</span>';
const row=(bid,buy,detail)=>'<span class="jobRates">'+(bid?'<span>'+bid+'</span>':'')+(buy?'<span>'+buy+'</span>':'')+
  (detail?'<b>'+esc(detail)+'</b>':'')+'</span>';
const comparison=gap=>gap?'Job pays '+Math.abs(gap)+(gap>0?' more':' less'):'Same pay';

// A dated price is a lead. The traveller cannot check another stall's
// stock or assume a posted order will still be available on arrival.
function source(notes,site,here,n){
  let best;
  for(const q of notes){
    if(q.site===site||q.site===here||!TRADE_SITES.includes(q.site)||!ask(q,n))continue;
    if(!best||ask(q,n)<ask(best,n)||ask(q,n)===ask(best,n)&&q.day>best.day)best=q;
  }
  return best;
}

function balance(cost,purse,pay){
  if(cost>purse)return 'Short '+crowns(cost-purse);
  if(!pay)return '';
  return cost>pay?(cost-pay)+' over pay':(pay-cost)+' left from pay';
}

export function workPrices(app,job,short,conversation){
  const {w,p}=app,{key,units,site}=job,pay=job.held||job.wage;
  const here=siteAt(p),home=site===here,own=p.bag[key];
  const local=(home||short)?localBoard(w,p,key):null;
  // The notebook dates each observation to dawn. Use the same seven-day
  // horizon as the price judgement, including the boundary at dawn.
  const notes=[...(app.seenPrices?.get(key)?.values()||[])].filter(q=>
    !q.trade&&recentPrice(w,q.day));
  const board=home?local:notes.find(q=>q.site===site);
  const funded=!!job.held||home&&w.market[site].coin>=pay;
  // Compare the full wage with a single competing use of the goods in
  // conversation. Keep every price and its date together in the Journal.
  const compact=conversation&&home;
  // Signing sets aside the wage. It does not remove a separately funded
  // order. Compare with the same outside option while it remains open.
  const order=home&&commission(w,p,site);
  const daily=order&&!order.done&&!order.paused&&order.key===key&&order.amount===units&&
    order.reward<=w.market[site].coin&&order.reward>(board.bids[units-1]||0)?order.reward:0;
  let text='';
  if(compact){
    const bid=daily||board.bids[units-1];
    const offer=bid?(daily?'Today’s market order ':'Stall pays ')+cash(bid)+' for '+units:'No bid for '+units;
    text+=row(offer,'',bid&&funded?comparison(pay-bid):'');
  }else if(board){
    const bid=board.bids?.[units-1],buy=ask(board,units);
    text+=line(stamp(w,board,home));
    const offer=bid?'Bid for '+units+' '+cash(bid):home?'No bid for '+units:'No bid noted';
    const cost=buy?'Buy '+units+' '+cash(buy):!home?'':board.stock?'Only '+board.stock+' for sale':'Sold out';
    const gap=home&&bid&&funded?comparison(pay-bid):'';
    text+=row(offer,cost,gap&&daily?gap+(pay===bid?' as the stall':' than the stall'):gap);
  }else text+=line('No current quote at '+marketName(site));

  if(short){
    // Purchases from the employer are excluded until dawn. Buying elsewhere
    // must cover any remaining exclusion as well as the missing goods.
    const tomorrow=job.due>w.day+1,need=home?Math.max(0,units-own):short;
    const cost=local&&need&&ask(local,need);
    if(!home&&local)text+=line(stamp(w,local,true));
    const held=!compact&&home&&own&&own<units&&board.bids[own-1];
    const sell=held?'Sell '+own+' '+cash(held):'';
    const buy=cost?'Buy '+need+' '+cash(cost):'';
    const left=cost?balance(cost,p.bag.coin,funded&&(!home||tomorrow)&&pay):'';
    if(compact&&need&&!cost)text+=line(local.stock?'Only '+local.stock+' for sale':'Sold out');
    if(!compact&&home&&need===units){
      if(left)text+=line('Buying '+need+' · '+left);
    }else if(buy||sell)text+=row(sell,buy,left);
    if(!home&&local&&!cost)text+=line('No price for '+need);
    if(home&&need&&local.stock)text+=line(tomorrow?'Purchases here count tomorrow.':'Purchases here won’t count in time.');
    if(own>=units&&tomorrow)text+=line('Enough in your pack tomorrow.');
    const old=(home||!cost||cost>p.bag.coin)&&source(notes,site,here,short);
    if(old)text+=line(stamp(w,old,false)+' · '+short+' for '+crowns(ask(old,short)));
  }

  if(!compact&&daily)text+=line('Today’s market order · '+crowns(daily)+' for '+units);

  const {personal,label}=impression(app,key,{side:'sell',site,units,total:pay,
    available:!short&&funded,reserve:keepFor({...p,pact:null},key)});
  if(label)text+=line('Job vs past bids · '+label);
  if(!compact&&personal.value!==null){
    const costs=app.acquisitions?.get(key)||[];
    const alone=personal.reason!=='reserved'&&notes.filter(q=>q.site!==site).length<2&&costs.length;
    if(alone&&costs.every(r=>r.kind==='buy')){
      // One purchased unit is evidence of its own price, not a receipt
      // for the rest of the delivery. Field notes put the newest first.
      text+=line('Last purchase · '+costs[0].units+' for '+crowns(costs[0].cash));
    }else{
      const basis=alone&&costs.every(r=>r.kind==='work')?'Gathering time':'My estimate from notes';
      text+=line(basis+' for '+units+' ≈ '+crowns(personal.value*units));
    }
  }
  return '<small class="itemWorth jobPrices">'+text+'</small>';
}
