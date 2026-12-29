// Live quotes only at the local stall. A copied board never reserves a
// buyer's cash or moves goods between settlements.
import { button as btn, icon, esc } from './icons.js';
import { itemIcon } from './goods-art.js';
import { makeHere } from './make-here.js';
import { PLACES, siteAt, distance, hallAt } from './valley.js';
import { atSea } from './tidewater.js';
import { GOODS, goods, knows } from './progress.js';
import { TRADE_SITES, commission, deliveryStock, orderLoad, openSlip, loadMargin, loadResult, loadSummary, lotQuote, restockQuote, quote, LOAD_LIMIT } from './economy.js';
import { localWork } from './market-needs.js';
import { localErrand, wagonReport } from './market-traffic.js';
import { shifts, supplyHint, withdrawal } from './shifts.js';
import { FULL_REVISION } from './simulation.js';
import { capacity, giftsOpen, received, shortage } from './road-kitchens.js';
import { meals } from './marsh-bell.js';
import { localDispatch, dispatchSource } from './dispatch.js';
import { localPrice, priceBook, rememberedRoutes } from './price-book.js';
import { averagePaid, paidComparison, paidLine, seenComparison } from './paid-price.js';
import { itinerary } from './roadbook.js';
import { routeTime } from './journey.js';
import { goodsIn } from './provisions.js';
import { nav } from './folio.js';
import { deposits } from './story/coat-post.js';
import { balance } from './story/coat.js';

const action=(a,label,opts)=>btn('act',label,{...opts,value:JSON.stringify(a)});
const label=k=>esc(GOODS[k].name);
const purse=n=>n+(n===1?' crown':' crowns');
const direction=(site,text='Mark route')=>btn('pin',text,{value:'road-'+site,icon:'compass'});
const info=text=>'<p class="small">'+esc(text)+'</p>';

function note(w,p,here){
  const slip=p.tradeSlip;
  if(!slip)return '';
  const {from,to,key,amount,price,estimate,sold,earned,finished,split}=slip;
  const left=amount-sold;
  const fare=slip.fares?' Cart fares '+purse(slip.fares)+'.':'';
  const earlier=w.lived===1?'':' Earlier cart fares excluded.';
  const byOrder=slip.ordered?' · '+slip.ordered+' by order':'';
  const close=btn('dismissLoad',finished||split?'Dismiss':'Stop tracking',{css:'faint'});
  const title=amount+' '+label(key)+' · '+esc(PLACES[from].name)+' → '+esc(PLACES[to].name);
  const delivered=slip.ordered===amount;
  const result=!slip.ordered?'Sold':delivered?'Delivered':'Stall and order';
  if(finished)return '<details class="receipt complete"><summary>'+icon('check',18)+' '+result+' · '+loadSummary(w,slip)+'</summary>'+
    '<p>Day '+finished+' · '+title+'</p>'+info('Paid '+price+'. Expected '+estimate+(delivered?'. Delivered for ':'. Sold for ')+purse(earned)+(delivered?'':byOrder)+'.'+fare+earlier)+close+'</details>';
  if(split)return '<details class="receipt"><summary>Load split · '+title+'</summary>'+
    info('The load changed before the last sale. Profit tracking stopped.'+fare)+close+'</details>';
  if(p.cart)return '<article class="receipt"><div class="kicker">Your load · On cart</div><b>'+title+'</b>'+
    info('Paid '+purse(price)+'.'+fare+(p.cart.fare?' Driver holds '+purse(p.cart.fare)+' until you get off.':''))+'</article>';
  const sale=here===to&&lotQuote(w,p,here,key,'sell',left);
  const offer=sale?'Current bid for '+left+' · '+purse(sale.price)+(slip.fares?' · '+loadResult(loadMargin(slip,earned+sale.price),true):''):'No full bid for the rest of this load.';
  const back=atSea(p.x)?btn('place','Chart South Roads',{value:'roads',icon:'compass'}):
    hallAt(p.x)?nav('map','Show the exit'):direction(to,'Set route');
  return '<article class="receipt"><div class="kicker">Your load'+(here===to?' · Arrived':'')+'</div>'+
    '<b>'+title+'</b>'+info('Paid '+price+' · Day '+(slip.notedDay??slip.day)+' bid '+estimate+(sold?' · Sold '+sold+' for '+earned+byOrder:'')+'.'+fare)+
    info(here===to?offer:'Check the new bid when you arrive.')+
    (atSea(p.x)?info('Take the free ferry from South Roads to Long Quay.'):'')+
    '<div class="line">'+(sale?action(sale,'Sell '+left+' for '+sale.price,{icon:'coin',css:'mainBtn'}):
      here===to?'':back)+close+'</div></article>';
}

const categories={all:'All',own:'In pack',food:'Food & care',work:'Materials'};
function stallTable(w,p,site,category,seenPrices){
  const keys=goods.filter(k=>goodsIn(k,category,p));
  const filters=Object.entries(categories).map(([id,name])=>btn('goods',name,{value:id,active:category===id})).join('');
  const head='<div class="stockFilters" role="group" aria-label="Show goods">'+filters+'</div>';
  if(!keys.length)return head+info('No goods in your pack. Select All to see the stall.');
  let paidCue=false,seenCue=false;
  const table=keys.map(k=>{
    const q=quote(w,p,site,k),name=label(k),paid=p.purchases?.[k];
    const gap=paid?paidComparison(paid,q):seenComparison(seenPrices,k,site,q,p.bag);
    const deal=(side,text,reason)=>{
      const price=q[side];
      let cue='',detail=reason;
      if(!reason&&gap?.side===side){
        const {source,difference,direction}=gap;
        if(source){
          seenCue=true;
          cue='<small class="paidCue">Best<span> · '+difference+(side==='buy'?' less':' more')+'</span></small>';
          detail=difference+' '+direction+(side==='buy'?' lowest ask':' highest bid')+' in your notes · '+
            PLACES[source.site].name+' · Day '+source.day+' · '+purse(source[side]);
        }else{
          paidCue=true;
          cue='<small class="paidCue"><span>'+difference+' </span>'+direction+'</small>';
          detail=difference+' '+direction+' your household’s average paid · '+averagePaid(paid);
        }
      }
      return action({kind:'deal',site,day:w.day,key:k,side,price},
        '<span data-plain>'+itemIcon('coin')+price+'</span>'+cue,{
          title:text+' 1 '+name+' for '+purse(price)+(detail?' · '+detail:''),disabled:!!reason,css:side});
    };
    const buy=!q.stock?'Sold out':q.buy>p.bag.coin?'Need '+purse(q.buy-p.bag.coin)+' more':'';
    const sell=!p.bag[k]?'None in your pack':q.sell>q.coin?'The stall is short of money':'';
    return '<tr><th scope="row">'+btn('compare',name+icon('next',13),{value:k,title:'Compare '+name+' prices',css:'compare'})+'</th>'+
      '<td>'+q.stock+'</td><td>'+p.bag[k]+'</td><td>'+deal('buy','Buy',buy)+'</td><td>'+deal('sell','Sell',sell)+'</td></tr>';
  }).join('');
  const legend=seenCue?(paidCue?'Best noted · Above / below paid average':'Best · Beats other stalls in your notes'):
    paidCue?'Below / above your average paid per item':'';
  return head+'<table class="stall"><thead><tr><th>Compare</th><th>Stall</th><th>Pack</th><th>Buy 1</th><th>Sell 1</th></tr>'+
    '<tr class="paidKey"><td colspan="5">'+legend+'</td></tr></thead><tbody>'+table+'</tbody></table>';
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
  const funded=m.coin>=order.reward,load=orderLoad(p,order),own=p.bag[order.key];
  const job='Give '+order.amount+' '+label(order.key).toLowerCase()+' · <span>Earn '+purse(order.reward)+'</span>';
  const source=short?'In pack · '+own+' · Need '+(order.amount-stock)+' more':
    load?'From your load · '+load+' → '+(load-order.amount):'From your pack · '+own+' → '+(own-order.amount);
  const local=short&&own>stock?'<small>'+stock+(stock===1?' counts.':' count.')+' Purchases here today don’t count.</small>':'';
  const wage=action({kind:'order',id:order.id,load},funded?'Deliver':'No funds',{disabled:short||!funded});
  const request=order.done?'':'<div class="request"><div><strong>'+job+'</strong><small>'+source+'</small>'+
    local+'</div>'+wage+'</div>'+(short&&funded?makeHere(w,p,{[order.key]:order.amount},site):'');
  return request+notice+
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
  return '<h3>Nearest markets</h3>'+info('Open a stall to copy its prices. Compare your notes anywhere.')+
    sites.map(site=>{
      const route=itinerary(w,p,site);
      return '<div class="row"><div><b>'+esc(PLACES[site].name)+'</b>'+(route?'<small>'+routeTime(p,route.meters)+'</small>':'')+'</div>'+direction(site)+'</div>';
    }).join('');
}
function kitchens(w,p,site){
  if(w.version!==FULL_REVISION||!giftsOpen(w,p))return '';
  const {stock=0,served=0,fromGranary,fromStalls,gifts:given}=w.kitchens??{};
  const sources=[fromGranary&&fromGranary+' from the granary',fromStalls&&fromStalls+' from stalls',
    given&&given+' from travellers'].filter(Boolean);
  const gifts=meals.filter(k=>p.bag[k]>0).map(k=>action({kind:'provision',key:k,day:w.day,received:received(w),site},
    '<span>Give 1 '+label(k)+'</span><small>'+p.bag[k]+' in pack</small>',
    {title:'Give 1 '+label(k)+' · '+p.bag[k]+' in pack'}));
  const choices=stock===capacity?'Full for now.':gifts.length?'<div class="kitchenGifts">'+gifts.join('')+'</div>':'No food in your pack.';
  return '<details class="marketNews" data-fold="kitchens"><summary><strong>Road kitchens</strong> <span>'+
    (shortage(w)?'Out of food':stock+' in reserve')+' · '+served+' served</span></summary>'+
    info('One gift feeds one person. Stalls share spare food at dawn.')+
    (sources.length?info('Received so far · '+sources.join(' · ')):'')+choices+'</details>';
}

function dispatchNote(w,p,seenPrices){
  const r=localDispatch(w,p);
  if(!r)return '';
  const source=esc(PLACES[r.site].name),own=seenPrices?.get(r.key)?.get(r.site);
  return '<details class="marketNews" data-fold="dispatch"><summary>Dispatch · '+source+' · Day '+r.day+
    ' bid '+purse(r.sell)+' for 1 '+label(r.key).toLowerCase()+'</summary>'+
    info(dispatchSource(w,r))+info('Posted bid before trade bonuses. Check again on arrival.')+
    (own?.day>=r.day?info('Your Day '+own.day+' note takes priority.'):'')+
    btn('compare','Compare '+label(r.key).toLowerCase(),{value:r.key})+'</details>';
}

function woolAccount(w,p){
  const list=deposits(w,p);
  if(!list.length)return '';
  const buttons=list.map(q=>action(q.action,'<span><b>'+esc(q.label)+'</b><small>'+
    esc(q.disabled||q.detail)+'</small></span>',{disabled:!!q.disabled})).join('');
  return '<aside class="coatShelf"><b>Your house owes '+balance(p.story.coat)+' wool</b> · '+p.bag.wool+
    ' in your pack<div class="line">'+buttons+'</div></aside>';
}

export function marketPage({w,p,panel,seenPrices,room,practice}){
  const here=siteAt(p),order=commission(w,p,here);
  const lead=note(w,p,here);
  if(!order)return lead+nearest(w,p);
  const done=order.done?'<span class="orderDone">'+icon('check',16)+' Order filled today</span>':'';
  return lead+'<div class="locationTitle"><h3>'+esc(PLACES[here].name)+'</h3>'+done+'<span>'+icon('marker',15)+' Board copied · Day '+w.day+'</span>'+
    (room||practice?'':btn('bellShift','Play a shift',{icon:'clock',css:'bellEntry',title:'Play a shift · Before the bell'}))+'</div>'+
    woolAccount(w,p)+kitchens(w,p,here)+dispatchNote(w,p,seenPrices)+board(w,p,here,order)+stallTable(w,p,here,panel.category||'all',seenPrices);
}

function compare(w,p,key,seenPrices){
  const paid=p.purchases?.[key],quotes=priceBook(w,p,key,seenPrices);
  const local=quotes.find(q=>q.here);
  const seen=!paid&&local&&seenComparison(seenPrices,key,local.site,local,p.bag);
  return '<div class="locationTitle"><h3>'+label(key)+'</h3><span>In pack · '+p.bag[key]+'</span></div>'+
    '<p class="small">Open a stall to copy its prices.'+paidLine(paid,seen)+'</p>'+
    quotes.map(q=>{
      const {site,here,open,bidding,buy,sell,stock}=q;
      const mark=atSea(p.x)||hallAt(p.x)?'':direction(site);
      if(q.unknown)return '<div class="row marketQuote unknownQuote"><div><b>'+esc(PLACES[site].name)+'</b><small>No price noted</small></div>'+mark+'</div>';
      const gap=here&&seen||paidComparison(paid,q);
      const cue=side=>gap?.side===side?' <span class="paidGap">('+gap.difference+' '+gap.direction+')</span>':'';
      const rates=(open?'Buy '+buy+cue('buy'):'Sold out')+' · '+(bidding?'Sell '+sell+cue('sell'):'No buyer');
      const buyOne=here&&lotQuote(w,p,site,key,'buy',1);
      const sellOne=here&&lotQuote(w,p,site,key,'sell',1);
      const size=Math.min(LOAD_LIMIT,p.bag[key]);
      const several=here&&size>1&&lotQuote(w,p,site,key,'sell',size);
      const hint=here&&w.version===FULL_REVISION&&supplyHint(w,site,key);
      // Keep each side in its own column when an extra sale appears or
      // the player can no longer afford another unit under the pointer.
      const offer=(q,text,why)=>q?action(q,text,{title:text+' '+GOODS[key].name+' for '+purse(q.price)}):
        btn('unavailable',text,{disabled:true,title:text+' · '+why});
      const controls=here?'<div class="compareLots">'+
        offer(buyOne,'Buy 1',open?'Not enough crowns':'Sold out')+
        offer(sellOne,'Sell 1',p.bag[key]?'Not enough crowns at the stall':'None in your pack')+
        (several?action(several,'Sell '+size+' for '+several.price):'')+'</div>':
        mark;
      return '<div class="row marketQuote'+(here?' localQuote':'')+'"><div><b>'+esc(PLACES[site].name)+(here?' · Here':'')+'</b>'+
        '<span class="quoteStock"> · '+(here?'':(q.trade?'Report Day ':'Noted Day ')+q.day+' · ')+'Stock '+stock+'</span>'+
        '<small'+(here?' data-local-price="'+key+'"':'')+'>'+rates+'</small>'+
        (q.trade?'<small>'+esc(dispatchSource(w,q))+'</small>':'')+
        (hint?'<small>'+esc(hint)+'</small>':'')+'</div>'+controls+'</div>';
    }).join('');
}
// With no profitable outward load, show one trip the other way.
// A past asking price can point to a seller. It cannot reserve stock.
function returnTrip(w,p,here,seenPrices){
  let best,compared=false;
  for(const key of goods){
    const seen=seenPrices?.get(key);
    if(!seen)continue;
    const bid=localPrice(w,p,key).sell;
    for(const site of TRADE_SITES){
      if(site===here)continue;
      const q=seen.get(site);
      if(!q)continue;
      compared=true;
      if(!q.buy||q.buy>p.bag.coin||q.buy>=bid)continue;
      const gap=bid-q.buy;
      if(!best||gap>best.gap||gap===best.gap&&q.day>best.day)
        best={site,key,gap,bid,day:q.day,ask:q.buy};
    }
  }
  if(!best)return info(compared?'Your notes show no profitable load you can afford here. Compare goods from your pack.':
    'Visit another stall and open Trade to copy its prices.')+btn('compare','Compare barley',{value:'grain'});
  const {site,key,day,bid,ask}=best,name=PLACES[site].name;
  return '<article class="tradeRun"><h3>Bring '+label(key).toLowerCase()+' here</h3>'+
    info(name+' asked '+purse(ask)+' for one on Day '+day+'. '+PLACES[here].name+' offers '+purse(bid)+' now.')+
    info('Both prices can change before you return.')+
    '<div class="line">'+direction(site,'Mark '+name)+btn('compare','Compare '+label(key).toLowerCase(),{value:key})+'</div></article>';
}
export function pricePage({w,p,panel,seenPrices}){
  const here=siteAt(p),key=panel.good||'';
  const header='<div class="comparePick"><label for="pricedGood">Compare</label><select id="pricedGood" data-goods="Compare prices"><option value="">Load estimates</option>'+
    goods.map(k=>'<option value="'+k+'"'+(key===k?' selected':'')+'>'+label(k)+'</option>').join('')+
    '</select>'+(atSea(p.x)||hallAt(p.x)?'':btn('tradeMap','Map',{value:key,icon:'map'}))+'</div>'+note(w,p,here);
  if(key)return header+compare(w,p,key,seenPrices);
  if(!TRADE_SITES.includes(here))return header+nearest(w,p);
  if(openSlip(p))return header+info('Your goods stay in your pack if you stop tracking. Sell at the destination or stop tracking to plan another load.');
  const plan=rememberedRoutes(w,p,seenPrices);
  if(!plan.length)return header+dispatchNote(w,p,seenPrices)+returnTrip(w,p,here,seenPrices);
  const guide=plan.some(q=>q.dispatch)?'Reported bids exclude trade bonuses. Check the price on arrival.':
    'Based on bids in your notes. Prices can change before you arrive.';
  return header+info(guide+' Estimates exclude cart fares.')+
    plan.map(({bill,to,meters,note,revenue,profit,dispatch})=>{
      return '<article class="tradeRun"><div class="locationTitle"><h3>'+esc(PLACES[to].name)+'</h3><b>Est. +'+purse(profit)+'</b></div>'+
        '<p>'+bill.amount+' '+label(bill.key)+' · Pay '+bill.price+' here · Day '+bill.notedDay+' bid '+revenue+'</p>'+
        (dispatch?info(dispatchSource(w,dispatch)):'')+info(routeTime(p,meters))+
        info(note)+
        '<div class="line">'+btn('loadRoute','Buy & mark · '+bill.price,{value:JSON.stringify({bill,to,revenue}),icon:'basket',css:'mainBtn'})+
        direction(to,'Mark road')+'</div></article>';
    }).join('');
}
