// All prices are quotes from the same stall logic used by the room. These
// pages never reserve a buyer's cash or move goods between settlements.
import { button as btn, icon, esc } from './icons.js';
import { itemIcon } from './goods-art.js';
import { PLACES, siteAt, distance, hallAt } from './valley.js';
import { atSea } from './tidewater.js';
import { GOODS, goods, knows } from './progress.js';
import { TRADE_SITES, commission, deliveryStock, openSlip, lotQuote, restockQuote, quote, resale, LOAD_LIMIT } from './economy.js';
import { localWork } from './market-needs.js';
import { localErrand, wagonReport } from './market-traffic.js';
import { shifts, supplyHint, withdrawal } from './shifts.js';
import { FULL_REVISION } from './simulation.js';
import { capacity, giftsOpen, received, shortage } from './road-kitchens.js';
import { meals } from './marsh-bell.js';
import { priceBook, merchantRoutes } from './price-book.js';
import { itinerary } from './roadbook.js';
import { routeTime } from './journey.js';
import { goodsIn } from './provisions.js';
import { nav } from './folio.js';

const action=(a,label,opts)=>btn('act',label,{...opts,value:JSON.stringify(a)});
const label=k=>esc(GOODS[k].name);
const purse=n=>n+(n===1?' crown':' crowns');
const direction=(site,text='Mark route')=>btn('pin',text,{value:'road-'+site,icon:'compass'});
const margin=n=>n===0?'Break even':n>0?'Profit '+purse(n):'Loss '+purse(-n);
const info=text=>'<p class="small">'+esc(text)+'</p>';

function note(w,p,here){
  const slip=p.tradeSlip;
  if(!slip)return '';
  const {from,to,key,amount,price,estimate,sold,earned,finished,split}=slip;
  const left=amount-sold;
  const close=btn('dismissLoad',finished||split?'Dismiss':'Stop tracking',{css:'faint'});
  const title=amount+' '+label(key)+' · '+esc(PLACES[from].name)+' → '+esc(PLACES[to].name);
  if(finished)return '<details class="receipt complete"><summary>'+icon('check',18)+' Sold · '+margin(earned-price)+'</summary>'+
    '<p>Day '+finished+' · '+title+'</p>'+info('Paid '+price+'. Expected '+estimate+'. Sold for '+purse(earned)+'.')+close+'</details>';
  if(split)return '<details class="receipt"><summary>Load split · '+title+'</summary>'+
    info('You used or traded some of this load elsewhere. The original profit estimate no longer applies.')+close+'</details>';
  const bid=resale(w,p,to,key,left);
  const quote=bid!==null?'Sell '+left+' now for '+purse(bid)+' · '+margin(earned+bid-price):'The buyer can’t afford the rest yet.';
  const sale=here===to&&lotQuote(w,p,here,key,'sell',left);
  const back=atSea(p.x)?btn('place','Chart South Roads',{value:'roads',icon:'compass'}):
    hallAt(p.x)?nav('map','Show the exit'):direction(to,'Follow road');
  return '<article class="receipt"><div class="kicker">Your load'+(here===to?' · Arrived':'')+'</div>'+
    '<b>'+title+'</b>'+info('Paid '+price+' · Expected '+estimate+(sold?' · Sold '+sold+' for '+earned:'')+'.')+
    info(here===to?quote:bid===null?quote:'If you arrive now · '+margin(earned+bid-price))+
    (atSea(p.x)?info('Take the free ferry from South Roads to Long Quay.'):'')+
    '<div class="line">'+(sale?action(sale,'Sell '+left+' for '+bid,{icon:'coin',css:'mainBtn'}):
      here===to?'':back)+close+'</div></article>';
}

const categories={all:'All',own:'In pack',food:'Food & care',work:'Materials'};
function stallTable(w,p,site,category){
  const keys=goods.filter(k=>goodsIn(k,category,p));
  const filters=Object.entries(categories).map(([id,name])=>btn('goods',name,{value:id,active:category===id})).join('');
  const head='<div class="stockFilters" role="group" aria-label="Show goods">'+filters+'</div>';
  if(!keys.length)return head+info('No goods in your pack. Select All to see the stall.');
  const table=keys.map(k=>{
    const q=quote(w,p,site,k),name=label(k);
    const deal=(side,text,reason)=>{
      const price=q[side];
      return action({kind:'deal',site,day:w.day,key:k,side,price},
        '<span data-plain>'+itemIcon('coin')+price+'</span>',{
          title:text+' 1 '+name+' for '+purse(price)+(reason?' · '+reason:''),disabled:!!reason,css:side});
    };
    const buy=!q.stock?'Sold out':q.buy>p.bag.coin?'Need '+purse(q.buy-p.bag.coin)+' more':'';
    const sell=!p.bag[k]?'None in your pack':q.sell>q.coin?'The stall is short of money':'';
    return '<tr><th scope="row">'+btn('compare',name+icon('next',13),{value:k,title:'Compare '+name+' prices',css:'compare'})+'</th>'+
      '<td>'+q.stock+'</td><td>'+p.bag[k]+'</td><td>'+deal('buy','Buy',buy)+'</td><td>'+deal('sell','Sell',sell)+'</td></tr>';
  }).join('');
  return head+'<table class="stall"><thead><tr><th>Compare</th><th>Stall</th><th>Pack</th><th>Buy 1</th><th>Sell 1</th></tr></thead><tbody>'+table+'</tbody></table>';
}

function dawnNews(w,site,q){
  const item=k=>GOODS[k].name.toLowerCase();
  const short=q.wanted-q.used-Number(!!q.second);
  const shift=q.second?' One crew used 1 '+item(q.second)+' to '+localWork(site,q.second)+'.':'';
  const delayed=short?' '+short+(short===1?' job lacked':' jobs lacked')+' supplies.':'';
  const reserve=site==='marsh'&&w.marshBell?.fed?.day===w.day;
  const food=reserve?' The clinic served 1 '+item(q.food)+' from the bell reserve.':
    q.food?' The kitchens used 1 '+item(q.food)+'.':' The kitchens ran out of food.';
  const blankets=q.blankets?' The mill used '+q.blankets+' wool for blankets.':'';
  const paused=q.paused?' Suppliers skipped a batch of '+q.paused.map(item).join(' and ')+' while stocks were high.':'';
  const payment=q.local>0?' Local households paid the stall '+purse(q.local)+'.':
    q.local<0?' The stall paid local hands '+purse(-q.local)+'.':'';
  return info('At dawn the '+q.purpose+' used '+q.used+' '+item(q.key)+'.'+shift+delayed+food+blankets+paused+payment);
}

function board(w,p,site,order){
  const wagon=wagonReport(w,p),m=w.market[site],q=w.consumption[site],work=shifts(w,site);
  const errand=localErrand(w,p,site);
  const stock=deliveryStock(p,site,order.key),short=stock<order.amount;
  const taken=withdrawal(w,p,site);
  const sale=work?.sale&&restockQuote(w,p,site,work);
  const notice=sale?'<div class="line apart">'+info(work.line)+
    action(sale,'Sell '+sale.amount+' '+label(sale.key).toLowerCase()+' for '+purse(sale.price))+'</div>':work?info(work.line):'';
  const deliver=order.done?'Filled':short?'Have '+stock+'/'+order.amount:m.coin<order.reward?'No funds':'Deliver';
  const job=order.done?'Order filled today':'Give '+order.amount+' '+label(order.key)+' · Earn '+purse(order.reward);
  const wage=action({kind:'order',id:order.id},deliver,{disabled:order.done||short||m.coin<order.reward});
  return '<div class="request"><div><strong>'+job+'</strong>'+
    (order.done?'':'<small>From your pack · '+(short?stock+' eligible':p.bag[order.key]+' → '+(p.bag[order.key]-order.amount))+'. Purchases here today don’t count.</small>')+'</div>'+wage+'</div>'+
    notice+
    '<details class="marketNews" data-fold="prices"><summary>Why prices change · Stall has '+purse(m.coin)+'</summary>'+
    (taken?info(taken):'')+(work?work.text.filter(line=>line!==work.line).map(info).join(''):'')+
    (errand?info(errand.text):'')+
    info('Stalls pay more for scarce goods. Each sale can lower the next offer. Food costs more in winter.')+
    (q?dawnNews(w,site,q):'')+
    info(wagon.title+'. '+wagon.text)+
    (site==='mill'&&knows(w,'waterwheel')?nav('mill'):'')+'</details>';
}

function nearest(w,p){
  if(atSea(p.x))return info('You’re on the Straits. Trade at a quay, or return to the valley for land markets.')+nav('quay');
  if(hallAt(p.x))return info('Return to daylight to follow a road to a stall.')+nav('map','Show the exit');
  const sites=TRADE_SITES.slice().sort((a,b)=>distance(PLACES[a],p)-distance(PLACES[b],p)).slice(0,3);
  return '<h3>Nearest markets</h3>'+info('You can compare prices anywhere. Walk to a settlement to buy and sell.')+
    sites.map(site=>{
      const route=itinerary(w,p,site);
      return '<div class="row"><div><b>'+esc(PLACES[site].name)+'</b>'+(route?'<small>'+routeTime(p,route.meters)+'</small>':'')+'</div>'+direction(site)+'</div>';
    }).join('');
}
function kitchens(w,p,site){
  if(w.version!==FULL_REVISION||!giftsOpen(w,p))return '';
  const {stock=0,served=0}=w.kitchens??{};
  const gifts=meals.filter(k=>p.bag[k]>0).map(k=>action({kind:'provision',key:k,day:w.day,received:received(w),site},
    '<span>Give 1 '+label(k)+'</span><small>'+p.bag[k]+' in pack</small>',
    {title:'Give 1 '+label(k)+' · '+p.bag[k]+' in pack'}));
  const choices=stock===capacity?'Full for now.':gifts.length?'<div class="kitchenGifts">'+gifts.join('')+'</div>':'No food in your pack.';
  return '<details class="marketNews" data-fold="kitchens"><summary><strong>Road kitchens</strong> <span>'+
    (shortage(w)?'Out of food':stock+' in reserve')+' · '+served+' served</span></summary>'+
    info('One gift feeds one person. Stalls share spare food at dawn.')+choices+'</details>';
}

export function marketPage({w,p,panel}){
  const here=siteAt(p),order=commission(w,p,here);
  const lead=note(w,p,here);
  if(!order)return lead+nearest(w,p);
  return lead+'<div class="locationTitle"><h3>'+esc(PLACES[here].name)+'</h3><span>'+icon('marker',15)+' Local stall</span></div>'+
    kitchens(w,p,here)+board(w,p,here,order)+stallTable(w,p,here,panel.category||'all');
}

function compare(w,p,key){
  return '<div class="locationTitle"><h3>'+label(key)+'</h3><span>In pack · '+p.bag[key]+'</span></div>'+
    info('Prices per unit. Only the local stall can trade with you.')+
    priceBook(w,p,key).map(({site,here,open,bidding,buy,sell,stock})=>{
      const rates=(open?'Buy '+buy:'Sold out')+' · '+(bidding?'Sell '+sell:'No buyer')+' · Stock '+stock;
      const buyOne=here&&lotQuote(w,p,site,key,'buy',1);
      const sellOne=here&&lotQuote(w,p,site,key,'sell',1);
      const size=Math.min(LOAD_LIMIT,p.bag[key]);
      const several=here&&size>1&&lotQuote(w,p,site,key,'sell',size);
      const hint=here&&w.version===FULL_REVISION&&supplyHint(w,site,key);
      return '<div class="row"><div><b>'+esc(PLACES[site].name)+(here?' · Here':'')+'</b><small>'+rates+'</small>'+
        (hint?'<small>'+esc(hint)+'</small>':'')+'</div><div class="line">'+(here?
        (buyOne?action(buyOne,'Buy 1'):'')+(sellOne?action(sellOne,'Sell 1'):'')+
        (several?action(several,'Sell '+size+' for '+several.price):''):
        atSea(p.x)||hallAt(p.x)?'':direction(site))+'</div></div>';
    }).join('');
}
export function pricePage({w,p,panel}){
  const here=siteAt(p),key=panel.good||'';
  const header='<div class="comparePick"><label for="pricedGood">Compare</label><select id="pricedGood"><option value="">Profitable routes</option>'+
    goods.map(k=>'<option value="'+k+'"'+(key===k?' selected':'')+'>'+label(k)+'</option>').join('')+
    '</select>'+(atSea(p.x)||hallAt(p.x)?'':btn('tradeMap','Map',{value:key,icon:'map'}))+'</div>'+note(w,p,here);
  if(key)return header+compare(w,p,key);
  if(!TRADE_SITES.includes(here))return header+nearest(w,p);
  if(openSlip(p))return header+info('Your goods stay in your pack if you stop tracking. Sell at the destination or stop tracking to plan another load.');
  const plan=merchantRoutes(w,p);
  if(!plan.length)return header+info('No profitable load fits your purse here. Try selling supplies or comparing a good.');
  return header+info('Carry the load yourself. Bids can change.')+
    plan.map(({bill,to,meters,note,revenue,profit,incoming})=>{
      const traffic=incoming?' · '+incoming+' more on the way':'';
      return '<article class="tradeRun"><div class="locationTitle"><h3>'+esc(PLACES[to].name)+'</h3><b>Est. +'+purse(profit)+'</b></div>'+
        '<p>'+bill.amount+' '+label(bill.key)+' · Pay '+bill.price+' here · Sell for '+revenue+' there</p>'+
        info(routeTime(p,meters))+
        info(note+traffic)+
        '<div class="line">'+btn('loadRoute','Buy & mark · '+bill.price,{value:JSON.stringify({bill,to,revenue}),icon:'basket',css:'mainBtn'})+
        direction(to,'Mark road')+'</div></article>';
    }).join('');
}
