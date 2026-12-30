// Live quotes only at the local stall. A copied board never reserves a
// buyer's cash or moves goods between settlements.
import { exchangeText, giftText, impression, loadLabels, lotLabel, priceReading, quoteGrade, useWarning } from './appraisal.js';
import { button as btn, icon, esc } from './icons.js';
import { itemIcon } from './goods-art.js';
import { makeHere } from './make-here.js';
import { deliveryNeed, fieldBid, findLink, guideOn } from './supply-route.js';
import { PLACES, siteAt, distance, hallAt } from './valley.js';
import { atSea } from './tidewater.js';
import { dockAt } from './navigation.js';
import { importTarget } from './coast.js';
import { learningRules } from './rules.js';
import { GOODS, goods, goodName, knows } from './progress.js';
import { TRADE_SITES, LOAD_LIMIT, canSpare, commission, deliveryStock, orderLoad, orderXP, tradeXP, openSlip, loadMargin, loadResult, loadSummary, lotQuote, restockQuote, quote } from './economy.js';
import { localWork, roadShortage, roadPay } from './market-needs.js';
import { person } from './story/people.js';
import { workshopName } from './guilds.js';
import { localErrand, wagonReport } from './market-traffic.js';
import { shifts, supplyHint, withdrawal } from './shifts.js';
import { FULL_REVISION } from './simulation.js';
import { capacity, giftsOpen, received, shortage } from './road-kitchens.js';
import { meals } from './marsh-bell.js';
import { localDispatch, dispatchSource } from './dispatch.js';
import { localPrice, marketName, packBids, pierNotes, priceBook, rememberedRoutes, sellingElsewhere } from './price-book.js';
import { averagePaid, paidComparison, paidLine, seenComparison } from './paid-price.js';
import { itinerary } from './roadbook.js';
import { routeTime } from './journey.js';
import { goodsIn } from './provisions.js';
import { nav, sectionLink } from './folio.js';
import { deposits } from './story/coat-post.js';
import { balance } from './story/coat.js';

const action=(a,label,opts)=>btn('act',label,{...opts,value:JSON.stringify(a)});
const label=(k,n)=>esc(goodName(k,n));
const purse=n=>n+(n===1?' crown':' crowns');
const direction=(site,text='Mark route')=>btn('pin',text,{value:'road-'+site,icon:'compass',
  title:text.includes(PLACES[site].name)?text:text+' · '+PLACES[site].name});
const info=text=>'<p class="small">'+esc(text)+'</p>';

function commitments(p,key){
  const job=p.pact,slip=openSlip(p),lines=[];
  if(job?.held&&job.key===key)lines.push(job.units+' promised to '+job.name);
  if(slip?.key===key)lines.push((slip.amount-slip.sold)+' on your route to '+PLACES[slip.to].name);
  return lines.join(' · ');
}

// A plan belongs to its traveller. Check again at the press, including
// single sales and the receipt shortcut. Keep the original quote intact.
export function saleReview(w,p,a){
  if(a.kind==='use'&&(a.claim||a.sheltered)){
    const warning=useWarning(p,{[a.key]:a.amount});
    return ['Use '+a.amount+' '+goodName(a.key,a.amount).toLowerCase()+'?',warning,
      a.sheltered&&'This ends your shelter at camp.'].filter(Boolean).join('\n');
  }
  if(a.kind==='contract'&&a.action==='deliver'){
    const q=p.pact;
    if(!q?.held||a.id!==q.serial||a.npc!==q.npc||deliveryStock(p,q.site,q.key)<q.units)return '';
    const warning=useWarning({...p,pact:null},{[q.key]:q.units});
    return warning?'Give '+q.name+' '+q.units+' '+goodName(q.key,q.units).toLowerCase()+' for '+purse(q.held)+'?\n'+warning:'';
  }
  const order=a.kind==='order'&&commission(w,p,siteAt(p));
  if(order&&learningRules(w)&&(order.paused||order.done||a.id!==order.id||a.load!==orderLoad(p,order)))return '';
  if(!order&&!(a.kind==='deal'&&a.side==='sell'))return '';
  const {site,key,amount=1}=order||a,slip=openSlip(p);
  // Orders consume imports. Only a quoted delivery credits the load.
  // Unlike a sale it never cancels purchases from this stall today.
  const stock=order&&a.load&&slip?{...p,tradeSlip:{...slip,sold:slip.sold+amount}}:p;
  if(canSpare(stock,key,amount,order?undefined:site))return '';
  const left=p.bag[key]-amount,job=p.pact;
  const split=slip?.key===key&&left<slip.amount-slip.sold&&(order?!a.load:site!==slip.to);
  const promised=job?.held&&job.key===key,local=promised&&job.site===site;
  const eligible=promised&&Math.min(left,Math.max(0,deliveryStock(p,job.site,key)-(local&&!order?0:amount)));
  let impact=split?' Profit tracking will stop.':'';
  if(promised&&eligible<job.units){
    if(eligible<left)impact+=' Only '+eligible+' of '+job.units+' count for '+job.name+'.';
    if(local)impact+=' Buying here today won’t count toward the job.';
  }else if(promised&&!split)impact=' You’ll need more for both.';
  return (order?'Deliver ':'Sell ')+amount+' '+goodName(key,amount).toLowerCase()+' for '+purse(order?order.reward:a.price)+'?\n'+
    commitments(p,key)+'\n'+left+' left.'+impact;
}

function note(app,here){
  const {w,p}=app;
  const slip=p.tradeSlip;
  if(!slip)return '';
  const {from,to,key,amount,price,estimate,sold,earned,finished,split}=slip;
  const left=amount-sold;
  const fare=slip.fares?' Cart fares '+purse(slip.fares)+'.':'';
  const earlier=w.lived===1?'':' Earlier cart fares excluded.';
  const byOrder=slip.ordered?' · '+slip.ordered+' by order':'';
  const close=btn('dismissLoad',finished||split?'Dismiss':'Stop tracking',{css:'faint'});
  const title=amount+' '+label(key,amount)+' · '+esc(PLACES[from].name)+' → '+esc(PLACES[to].name);
  const delivered=slip.ordered===amount;
  const result=!slip.ordered?'Sold':delivered?'Delivered':'Stall and order';
  if(finished||split){
    const heading=finished?icon('check',18)+' '+result+' · '+loadSummary(w,slip):'Load split';
    const line=finished?'Paid '+price+'. Expected '+estimate+(delivered?'. Delivered for ':'. Sold for ')+purse(earned)+(delivered?'':byOrder)+'.'+fare+earlier:
      'The load changed. Profit tracking stopped.'+fare;
    return '<article class="receipt'+(finished?' complete':'')+'"><div><strong>'+heading+'</strong>'+
      '<small>'+(finished?'Day '+finished+' · ':'')+title+'</small>'+info(line)+'</div>'+close+'</article>';
  }
  if(p.cart)return '<article class="receipt"><div class="kicker">Your load · On cart</div><b>'+title+'</b>'+
    info('Paid '+purse(price)+'.'+fare+(p.cart.fare?' Driver holds '+purse(p.cart.fare)+' until you get off.':''))+'</article>';
  const sale=here===to&&lotQuote(w,p,here,key,'sell',left);
  const offer=sale?'Current bid for '+left+' · '+purse(sale.price)+lotLabel(app,sale)+(slip.fares?' · '+loadResult(loadMargin(slip,earned+sale.price),true):''):'No full bid for the rest of this load.';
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
function stallTable(app,site,category){
  const {w,p}=app;
  const keys=goods.filter(k=>goodsIn(k,category,p));
  const filters=Object.entries(categories).map(([id,name])=>btn('goods',name,{value:id,active:category===id})).join('');
  const head='<div class="stockFilters" role="group" aria-label="Show goods">'+filters+'</div>';
  if(!keys.length)return head+info('No goods in your pack. Select All to see the stall.');
  return head+prices(app,site,keys.map(key=>({key,...quote(w,p,site,key)})));
}
export function quayTable(app,book){
  const {w}=app;
  const {id,items}=book,coin=w.ports[id].coin;
  const local=label(items.find(i=>i.local).key).toLowerCase();
  const rows=items.map(({key,n,price,bid,spare})=>({key,stock:n,buy:price,sell:bid,spare,coin}));
  const note=learningRules(w)?'Local '+local+' · Buying imports until '+importTarget+' in stock.':
    'Local '+local+' · This stall only sells supplies.';
  return info(note+' Board copied · Day '+w.day)+prices(app,id,rows,true);
}
function prices(app,site,rows,pier=false){
  const {w,p,seenPrices}=app;
  const buyer=sellingElsewhere(w,p,seenPrices,site);
  let paidCue=false,resaleCue=false,graded=false;
  const table=rows.map(q=>{
    const k=q.key,name=k==='fish'?'Raw trout':label(k),paid=p.purchases?.[k];
    const to=q.stock&&buyer(k,q.buy);
    const gap=paid?paidComparison(paid,q):seenComparison(seenPrices,k,site,q,p.bag);
    const deal=(side,text,reason)=>{
      const price=q[side];
      if(price===undefined||side==='buy'&&!q.stock||side==='sell'&&price>q.coin)
        return '<span role="img" aria-label="'+(side==='buy'?'Sold out':'No buyer')+'">—</span>';
      let cue='',detail=reason;
      const review=!reason&&!pier&&side==='sell'&&!canSpare(p,k,1,site);
      if(review){
        detail=commitments(p,k);
        cue='<small class="paidCue">'+(p.pact?.held&&p.pact.key===k?'Job':'Load')+'</small>';
      }else if(!reason&&gap?.side===side){
        const {source,difference,direction}=gap;
        if(source){
          detail=difference+' '+direction+(side==='buy'?' lowest ask':' highest bid')+' in your notes · '+
            marketName(source.site)+' · Day '+source.day+' · '+purse(source[side]);
        }else{
          cue='<small class="paidCue"><span>'+difference+' </span>'+direction+'</small>';
          detail=difference+' '+direction+' your household’s average paid · '+averagePaid(paid);
        }
      }
      if(to&&side==='buy'&&!reason){
        const profit=to.sell-price;
        resaleCue=true;
        cue='<small class="paidCue resaleCue"><span>Resale </span>+'+profit+'</small>';
        detail=(detail?detail+' · ':'')+'Day '+to.day+' bid at '+marketName(to.site)+
          ' · '+purse(to.sell)+' · Estimated profit '+purse(profit)+' before fares';
      }
      if(!reason&&!review){
        const rating=impression(app,k,{site,side,total:price});
        if(rating.label){
          graded=true;
          cue='<small class="paidCue grade'+rating.label+'">'+rating.label+'</small>';
          detail=rating.label+(detail?' · '+detail:'');
        }else if(cue&&!(to&&side==='buy'))paidCue=true;
        if(rating.personal.value!==null)detail=(detail?detail+' · ':'')+rating.worth;
      }
      const bill=pier?{kind:'quaytrade',id:site,day:w.day,stock:q.stock,key:k,method:side,price}:
        {kind:'deal',site,day:w.day,key:k,side,price};
      return action(bill,
        '<span data-plain>'+(pier?itemIcon('coin'):side==='buy'?'−':'+')+price+'</span>'+cue,{
          title:text+' 1 '+label(k,1)+' for '+purse(price)+(detail?' · '+detail:''),disabled:!!reason,css:side});
    };
    const buy=q.buy>p.bag.coin?'Need '+purse(q.buy-p.bag.coin)+' more':'';
    const sell=!p.bag[k]?'None in your pack':q.spare===false?'Reserved for a load or a job':'';
    const destination=to?'<small class="bidAt" data-plain>→ '+esc(marketName(to.site))+'</small>':'';
    return '<tr><th scope="row">'+btn('compare',name+icon('next',13)+destination,{value:k,title:'Compare '+name+' prices',css:'compare'})+'</th>'+
      '<td>'+q.stock+'</td><td>'+p.bag[k]+'</td><td>'+deal('buy','Buy',buy)+'</td><td>'+deal('sell','Sell',sell)+'</td></tr>';
  }).join('');
  const legend=[graded&&'Grades vs recent prices',resaleCue&&'Resale before fares',paidCue&&'Above / below paid'].filter(Boolean).join(' · ');
  const coin=pier?'':itemIcon('coin');
  return '<table class="stall" aria-label="'+esc(marketName(site))+' · Prices in crowns"><thead><tr><th scope="col">Compare</th>'+
    '<th scope="col">Stall</th><th scope="col">Pack</th><th scope="col">'+coin+'Buy 1</th><th scope="col">'+coin+'Sell 1</th></tr>'+
    '<tr class="paidKey"><td colspan="5">'+legend+'</td></tr></thead><tbody>'+table+'</tbody></table>';
}

const roadHand=(w,p,id)=>id==='mara'?person(p.story,'mara').name:workshopName(w.seed,id);
function roadReport(w,p,q){
  if(!q)return '';
  const crew=q.used-Number(!!q.hand),left=q.need-q.used;
  let text=crew?' Road crew · '+crew+' stone for wagon ruts · '+purse(crew*roadPay)+' wages.':'';
  const hand=q.hand||w.mending;
  if(q.hand){
    text+=' Greywood paid '+roadHand(w,p,hand)+' '+purse(roadPay)+' to fill a wagon rut with 1 stone.';
  }else if(q.shift){
    if(!hand&&w.dayTime>w.dayLength/3)return text+' The road shift went unfilled.';
    const missing=roadShortage(w);
    if(missing==='stone')return text+' Camp needs 1 stone for the road shift.';
    if(missing==='coin')return text+' The road crew is waiting for funds.';
    if(hand)return text+' '+roadHand(w,p,hand)+' is filling a wagon rut with 1 stone. Pay on completion · '+purse(roadPay)+'.';
    return text+' Camp offers the carter or a trader '+purse(roadPay)+' to lay 1 stone.';
  }
  return text+(left&&(!crew||q.shift)?' Wagon ruts still need '+left+' stone.':'');
}
function dawnNews(w,p,site,q){
  const item=k=>GOODS[k].name.toLowerCase();
  const short=q.wanted-q.used-Number(!!q.second);
  const shift=q.second?' One crew used 1 '+item(q.second)+' to '+localWork(site,q.second)+'.':'';
  const delayed=short?' '+short+(short===1?' job lacked':' jobs lacked')+' supplies.':'';
  const reserve=site==='marsh'&&w.marshBell?.fed?.day===w.day;
  const food=reserve?' The clinic served 1 '+item(q.food)+' from the bell reserve.':
    q.food?' The kitchens used 1 '+item(q.food)+'.':' The kitchens ran out of food.';
  const road=roadReport(w,p,q.road);
  const blankets=q.blankets?' The mill used '+q.blankets+' wool for blankets.':'';
  const paused=q.paused?' Suppliers skipped a batch of '+q.paused.map(item).join(' and ')+' while stocks were high.':'';
  const payment=q.local>0?' Local households paid the stall '+purse(q.local)+'.':
    q.local<0?' The stall paid local hands '+purse(-q.local)+'.':'';
  return info('At dawn the '+q.purpose+' used '+q.used+' '+item(q.key)+'.'+shift+delayed+food+road+blankets+paused+payment);
}

function orderCard(app,site,order,guide){
  if(order.done)return '';
  const {w,p}=app,m=w.market[site];
  if(order.paused)return info('No order · '+m[order.key]+' '+goodName(order.key).toLowerCase()+' in stock.');
  const stock=deliveryStock(p,site,order.key),missing=deliveryNeed(p,site,order.key,order.amount),short=missing>0;
  const funded=m.coin>=order.reward,load=orderLoad(p,order),own=p.bag[order.key];
  // Supply can be scarce enough that the ordinary bid beats the order.
  // Price the whole lot at this stall. The second unit can pay less.
  const offer=!short&&funded&&canSpare(p,order.key,order.amount,site)&&
    lotQuote(w,p,site,order.key,'sell',order.amount);
  const higher=offer&&offer.price>order.reward;
  const deliver={kind:'order',id:order.id,load};
  const grade=funded&&!short&&!saleReview(w,p,deliver)&&
    lotLabel(app,{site,key:order.key,side:'sell',amount:order.amount,price:order.reward});
  const job=(order.purpose?'For '+esc(order.purpose)+' · ':'')+'Give '+order.amount+' '+label(order.key,order.amount).toLowerCase()+' · <span data-plain>Earn '+purse(order.reward)+
    (higher?' + '+orderXP+' XP':'')+(grade||'')+'</span>';
  const source=short?'Pack '+own+' · Need '+missing+' more':
    load?'From your load · '+load+' → '+(load-order.amount):'Pack '+own+' → '+(own-order.amount);
  const local=short&&p.bought[site+'/'+order.key]>0?'<small>'+stock+' eligible. Excludes today’s purchases here.</small>':'';
  const find=guide&&funded&&short&&findLink(order.key,order.amount,'market',site);
  const wage=find||action(deliver,funded?'Deliver':'No funds',{disabled:short||!funded});
  const alternative=higher?action(offer,'Sell '+order.amount+' instead · '+purse(offer.price)+lotLabel(app,offer)+
    ' · '+tradeXP(p,site,order.key)+' XP',{css:'higherBid'}):'';
  return '<div class="request"><div><strong>'+job+'</strong><small>'+source+'</small>'+
    local+'</div>'+wage+alternative+'</div>'+(short&&funded?makeHere(w,p,{[order.key]:order.amount},site):'');
}
function marketReport(app,site){
  const {w,p}=app,work=shifts(w,site),q=w.consumption[site];
  const taken=withdrawal(w,p,site),errand=localErrand(w,p,site),wagon=wagonReport(w,p);
  return '<section class="readingPage"><h3>'+esc(PLACES[site].name)+' · Day '+w.day+'</h3>'+
    info('Stall purse · '+purse(w.market[site].coin))+
    info('Trade copies today’s prices. Compare an item to see your notes from other stalls.')+
    info('Scarce goods fetch more. Each sale can lower the next bid. Food costs more in winter.')+
    (taken?info(taken):'')+(work?work.text.map(info).join(''):'')+(errand?info(errand.text):'')+
    (q?dawnNews(w,p,site,q):'')+info(wagon.title+'. '+wagon.text)+
    (site==='mill'&&knows(w,'waterwheel')?nav('mill'):'')+'</section>';
}

function board(app,site,order,guide){
  const {w,p}=app,q=w.consumption[site],work=shifts(w,site);
  const sale=work?.sale&&restockQuote(w,p,site,work);
  const notice=sale?'<div class="line apart">'+info(work.line)+
    action(sale,'Sell '+sale.amount+' '+label(sale.key,sale.amount).toLowerCase()+' for '+purse(sale.price)+lotLabel(app,sale))+'</div>':work?info(work.line):'';
  const breakfast=!q||q.food==='grain'?'':q.food?'Breakfast · '+label(q.food):'No breakfast today';
  const shift=app.room||app.practice?'':btn('bellShift','Cart puzzle',{css:'bellEntry',title:'Cart puzzle · Before the bell · Five turns'});
  const hand=q?.road?.hand;
  const status=order.done?'<small class="orderDone">'+icon('check',14)+' Order filled today</small>':
    hand?'<small data-plain>'+itemIcon('coin')+esc(roadHand(w,p,hand))+' earned '+purse(roadPay)+'</small>':
      '<small>Day '+w.day+' prices copied</small>';
  const title=btn('readSection','<span><b>'+esc(PLACES[site].name)+'</b>'+status+'</span>'+icon('next',16),
    {value:'board',css:'stallName',title:PLACES[site].name+' · Stall report and prices · Day '+w.day+(order.done?' · Order filled today':'')});
  return '<div class="locationTitle">'+title+shift+'</div>'+orderCard(app,site,order,guide)+
    woolAccount(app)+notice+(breakfast?info(breakfast):'')+kitchens(app,site)+dispatchNote(app);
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
function kitchens(app,site){
  const {w,p}=app;
  if(w.version!==FULL_REVISION||!giftsOpen(w,p))return '';
  const {stock=0,served=0,fromGranary,fromStalls,gifts:given}=w.kitchens??{};
  const summary=(shortage(w)?'Out of food':stock+' in reserve')+' · '+served+' served';
  if(app.panel.section!=='kitchens')return sectionLink('kitchens','Road kitchens','grain',summary);
  const sources=[fromGranary&&fromGranary+' from the granary',fromStalls&&fromStalls+' from stalls',
    given&&given+' from travellers'].filter(Boolean);
  const gifts=meals.filter(k=>p.bag[k]>0).map(k=>action({kind:'provision',key:k,day:w.day,received:received(w),site},
    '<span>Give 1 '+label(k)+'</span><small>'+p.bag[k]+' in pack</small><small>'+esc(giftText(app,k))+'</small>'));
  const choices=stock===capacity?'Full for now.':gifts.length?'<div class="kitchenGifts">'+gifts.join('')+'</div>':'No food in your pack.';
  return '<section class="kitchenBook"><h3 tabindex="-1" id="kitchenTitle">Road kitchens<small>'+summary+'</small></h3>'+
    info('One gift feeds one person.')+choices+(sources.length?info('Received so far · '+sources.join(' · ')):'')+'</section>';
}

function dispatchNote({w,p,seenPrices,panel}){
  const r=localDispatch(w,p);
  if(!r)return '';
  const source=PLACES[r.site].name,own=seenPrices?.get(r.key)?.get(r.site);
  const terms='Day '+r.day+' bid '+purse(r.sell)+' for 1 '+goodName(r.key,1).toLowerCase();
  if(panel.section!=='dispatch')return sectionLink('dispatch','Dispatch · '+source,'letter',
    own?.day>=r.day?'Your Day '+own.day+' note takes priority.':terms);
  return '<section class="readingPage dispatch"><h3>Dispatch</h3>'+info(source+' · '+terms)+info(dispatchSource(w,r))+
    info('Before trade bonuses. Check the bid on arrival.')+
    (own?.day>=r.day?info('Your Day '+own.day+' note takes priority.'):'')+
    btn('compare','Compare '+label(r.key).toLowerCase(),{value:r.key})+'</section>';
}

function woolAccount(app){
  const {w,p}=app;
  const list=deposits(w,p);
  if(!list.length)return '';
  const buttons=list.map(q=>action(q.action,'<span><b>'+esc(q.label)+'</b><small>'+
    esc(q.disabled||q.detail)+'</small><small>'+esc(exchangeText(app,'wool',{side:'give',units:q.cost.wool,here:true}))+
    '</small></span>',{disabled:!!q.disabled})).join('');
  return '<aside class="coatShelf"><b>Your house owes '+balance(p.story.coat)+' wool</b> · '+p.bag.wool+
    ' in your pack<div class="line">'+buttons+'</div></aside>';
}

export function marketPage(app){
  const {w,p,panel}=app;
  const here=siteAt(p),order=commission(w,p,here);
  if(!order)return note(app,here)+nearest(w,p);
  if(panel.section==='board')return marketReport(app,here);
  if(panel.section==='kitchens')return kitchens(app,here)||info('The kitchens are closed.');
  if(panel.section==='dispatch')return dispatchNote(app)||info('No dispatch here.');
  return '<div class="marketDesk"><div class="marketBoard">'+note(app,here)+board(app,here,order,guideOn(app))+'</div>'+
    '<div class="marketCounter">'+stallTable(app,here,panel.category||'all')+'</div></div>';
}

function reading(app,key,site){
  const {estimate,basis}=priceReading(app,key,site);
  return '<section class="readingPage"><h3>How I judge prices · '+label(key)+'</h3>'+
    (estimate?info(estimate+' each'):'')+(basis.length?info(basis.join(' · ')):'')+
    info('I compare the same quantity at two other stalls or more. Recent prices count more. Reports don’t count.')+
    info('Good and Bad start at 10% from usual. Best sets a seven-day record at least 25% better than usual.')+
    info('Four weeks of purchases and field work shape my estimate. A cheap harvest can make a bargain less tempting.')+'</section>';
}

// Every lot has its own total. The second item can cost more or fetch less.
// Keep the quantity fixed across a refresh, including when a bid disappears.
function lots(app,key,site){
  const {w,p}=app;
  if(!TRADE_SITES.includes(site))return info('Return to a stall to trade.');
  const offer=(n,side)=>{
    const q=lotQuote(w,p,site,key,side,n),buy=side==='buy';
    const title=(buy?'Buy ':'Sell ')+n;
    if(q){
      const grade=buy||canSpare(p,key,n,site)?lotLabel(app,q):'';
      return action(q,title+' · '+(buy?'−':'+')+q.price+grade,{css:side,title:title+' '+label(key,n)+' for '+purse(q.price)+grade});
    }
    const reason=buy?w.market[site][key]<n?'Low stock':'Short of crowns':p.bag[key]<n?'Not enough in pack':'No full bid';
    return btn('unavailable',title+' · —',{title:title+' · '+reason,disabled:true});
  };
  const plans=commitments(p,key);
  const first=app.panel.harvest?1:2;
  return '<section class="lotBook"><h3>'+label(key)+' · '+esc(marketName(site))+'</h3>'+
    info('Stock '+w.market[site][key]+' · In pack '+p.bag[key]+(plans?' · '+plans:''))+
    info('Totals in crowns. Each item changes the next price.')+
    '<div class="lotGrid">'+Array.from({length:LOAD_LIMIT-first+1},(_,i)=>offer(i+first,'buy')+offer(i+first,'sell')).join('')+'</div></section>';
}

function compare(app,key){
  const {w,p,seenPrices}=app;
  const paid=p.purchases?.[key],land=priceBook(w,p,key,seenPrices);
  const quotes=[...land.filter(q=>!q.unknown),...pierNotes(seenPrices,key)];
  const unknown=land.filter(q=>q.unknown);
  if(app.panel.section==='unvisited')return '<h3>'+label(key)+' · No price noted</h3>'+
    info('Visit a stall and open Trade to copy its prices.')+
    unknown.map(({site})=>'<div class="row marketQuote unknownQuote"><b>'+esc(PLACES[site].name)+
      '</b>'+(atSea(p.x)||hallAt(p.x)?'':direction(site))+'</div>').join('');
  if(app.panel.section==='lots')return lots(app,key,siteAt(p));
  // A pier comparison uses the last board we opened, even at this dock.
  // Keep its date and send the player back to the stall for a live price.
  const dock=!p.aboard&&dockAt(p)?.id;
  const local=quotes.find(q=>q.here||q.site===dock);
  // Keep the dock and its Open stall action in view, even with a full
  // notebook. Its quote remains a dated note until the player opens it.
  quotes.sort((a,b)=>Number(b===local)-Number(a===local)||b.sell-a.sell||b.day-a.day);
  if(app.panel.section==='value')return reading(app,key,local?.site);
  const seen=!paid&&local?.here&&seenComparison(seenPrices,key,local.site,local,p.bag);
  function resale(q){
    if(!local||q===local)return '';
    const out=local.open&&q.bidding?q.sell-local.buy:null;
    const back=local.bidding&&q.open?local.sell-q.buy:null;
    const bring=back>0&&back>(out??0);
    if(!bring&&out===null)return '';
    const trip=bring?'Bring 1 here':'Resell 1 there';
    return '<small class="resaleQuote">'+trip+' · '+loadResult(bring?back:out,true)+'</small>';
  }
  // New receipts and notes belong below the buttons. A first purchase
  // cannot push a different trade underneath the pointer.
  const notes=paid||seen?'<p class="small">'+paidLine(paid,seen)+'</p>':'';
  const fares=quotes.some(resale)?info(local.pier?'Estimates use your notes and exclude fares.':'Estimates exclude fares.'):'';
  const blanks=unknown.length?sectionLink('unvisited','No price noted · '+unknown.length+(unknown.length===1?' stall':' stalls'),'marker'):'';
  const estimate=priceReading(app,key,local?.site).estimate;
  const more=local?.here&&(lotQuote(w,p,local.site,key,'buy',2)||lotQuote(w,p,local.site,key,'sell',2));
  const links='<nav class="priceLinks" aria-label="Price notes">'+
    sectionLink('value','How I judge prices','book',estimate?estimate+' each':'')+blanks+'</nav>';
  return (quotes.length?'':info('Open a stall to copy its prices.'))+
    quotes.map(q=>{
      const {site,here,open,bidding,buy,sell,stock}=q;
      const mark=q.pier?(dock===site?nav('quay','Open stall'):''):
        atSea(p.x)||hallAt(p.x)?'':direction(site);
      const gap=here&&seen||paidComparison(paid,q);
      const cue=side=>{
        const label=quoteGrade(app,key,q,side);
        const gapText=gap?.side===side?' <span class="paidGap">('+gap.difference+' '+gap.direction+')</span>':'';
        return (label?' <b class="grade'+label+'">'+label+'</b>':'')+gapText;
      };
      const rates=(open?(here?'You pay ':'Asked ')+buy+cue('buy'):'Sold out')+
        ' · '+(bidding?(here?'Stall pays ':'Bid ')+sell+cue('sell'):'No buyer');
      const buyOne=here&&lotQuote(w,p,site,key,'buy',1);
      const sellOne=here&&lotQuote(w,p,site,key,'sell',1);
      const size=here?Math.min(q.bids.length,p.bag[key]):0;
      let spare=size;
      while(spare&&!canSpare(p,key,spare,site))spare--;
      const several=spare>1&&lotQuote(w,p,site,key,'sell',spare);
      const full=spare<size&&size>1&&lotQuote(w,p,site,key,'sell',size);
      const plans=spare<size?'<div class="line salePlan"><small>'+esc(commitments(p,key))+'</small>'+
        (full?action(full,(size===p.bag[key]?'Sell all ':'Sell ')+size+' · '+purse(full.price)):'')+'</div>':'';
      const hint=here&&w.version===FULL_REVISION&&supplyHint(w,site,key);
      // Keep each side in its own column when an extra sale appears or
      // the player can no longer afford another unit under the pointer.
      const offer=(q,text,why)=>q?action(q,text,{title:text+' '+label(key,q.amount)+' for '+purse(q.price)}):
        btn('unavailable',text,{disabled:true,title:text+' · '+why});
      const controls=here?'<div><div class="compareLots">'+
        offer(buyOne,'Buy 1',open?'Not enough crowns':'Sold out')+
        offer(sellOne,'Sell 1',p.bag[key]?'Not enough crowns at the stall':'None in your pack')+
        (several?action(several,'Sell '+spare+' for '+several.price+lotLabel(app,several)):'')+'</div>'+plans+
        (more?btn('readSection','Larger lots'+icon('next',14),{value:'lots',css:'lotLink'}):'')+'</div>':
        mark;
      return '<div class="row marketQuote'+(here?' localQuote':'')+'"><div><b>'+esc(marketName(site))+(q===local?' · Here':'')+'</b>'+
        '<span class="quoteStock">'+(here?' · ':(q.trade?'Report Day ':'Noted Day ')+q.day+' · ')+'Stock '+stock+'</span>'+
        '<small class="unitRates"'+(here?' data-local-price="'+key+'"':'')+'>'+rates+'</small>'+
        resale(q)+(q.trade?'<small>'+esc(dispatchSource(w,q))+'</small>':'')+
        (hint?'<small>'+esc(hint)+'</small>':'')+'</div>'+controls+'</div>'+(q===local?notes+fares:'');
    }).join('')+(local?'':notes)+links;
}
// With no profitable outward load, show one trip the other way.
// A past asking price can point to a seller. It cannot reserve stock.
function returnTrip(app,here){
  const {w,p,seenPrices}=app;
  let best,compared=false;
  for(const key of goods){
    const seen=seenPrices?.get(key);
    if(!seen)continue;
    const bid=localPrice(w,p,key).sell;
    const sellers=[...TRADE_SITES.map(site=>seen.get(site)),...pierNotes(seenPrices,key)];
    for(const q of sellers){
      if(!q||q.site===here)continue;
      compared=true;
      if(!q.buy||q.buy>p.bag.coin||q.buy>=bid)continue;
      const gap=bid-q.buy;
      if(!best||gap>best.gap||gap===best.gap&&q.day>best.day)
        best={site:q.site,pier:q.pier,key,gap,bid,day:q.day,ask:q.buy};
    }
  }
  if(!best){
    const note=info(compared?'Your notes show no profitable load you can afford here.':'Visit another stall and open Trade to copy its prices.');
    const bid=!app.practice&&fieldBid(w,p);
    if(!bid)return note+btn('compare','Compare barley',{value:'grain'});
    const {key,amount,price,seconds,stamina,hours}=bid;
    const clue={herb:'white flowers',grain:'pale barley heads',stone:'grey outcrops',wood:'timber under trees'}[key];
    const good=label(key,amount).toLowerCase();
    const find=guideOn(app)?findLink(key,p.bag[key]+amount,'prices',here):'';
    return '<article class="tradeRun"><h3>Gather nearby</h3>'+
      '<div class="routeStep"><b>'+amount+' '+good+'</b><span>'+esc(PLACES[here].name)+' pays '+purse(price)+' now'+lotLabel(app,bid)+'</span></div>'+
      info('Look for '+clue+'. One patch takes '+seconds+' s by hand and '+stamina+' stamina.')+
      info('Patches renew in about '+hours+' game hours. Check the bid when you return.')+
      '<div class="line">'+btn('compare','Compare '+good,{value:key})+find+'</div></article>'+note;
  }
  const {site,pier,key,day,bid,ask}=best,name=marketName(site);
  const road=pier?'harbour':site;
  const trip=road!==here&&itinerary(w,p,road);
  const crossing=pier?info('Take the free ferry between Long Quay and South Roads · 30 game minutes each way.'+
    (site==='roads'?'':' Sail from South Roads to '+name+'.')):'';
  return '<article class="tradeRun"><h3>Bring '+label(key).toLowerCase()+' here</h3>'+
    info(name+' asked '+purse(ask)+' for one on Day '+day+'. '+PLACES[here].name+' offers '+purse(bid)+' now.')+
    (trip?info('To '+PLACES[road].name+' · '+routeTime(p,trip.meters)):'')+crossing+info('Both prices can change before you return.')+
    '<div class="line">'+(road===here?'':direction(road,'Mark '+PLACES[road].name))+
    btn('compare','Compare '+label(key).toLowerCase(),{value:key})+'</div></article>';
}
function packRoutes(w,p,seenPrices){
  const bids=packBids(p,seenPrices).slice(0,3);
  const back=atSea(p.x)?nav('quay','Boats and freight'):nav('market','Find a market');
  if(!bids.length)return info('No bids in your notes for what you carry. Open a stall to copy its prices.')+back;
  return '<h3>Bids for your pack</h3>'+info('Your best recorded offers for one item. Check the price when you arrive.')+
    bids.map(({key,site,day,bid,paid})=>
      '<div class="row"><div><b>'+label(key)+' · '+purse(bid)+'</b><small>'+esc(marketName(site))+' · Day '+day+'</small>'+
      (paid?'<small>Average paid · '+averagePaid(paid)+'</small>':'')+'</div>'+
      btn('compare','Compare',{value:key,title:'Compare '+label(key)+' prices'})+'</div>'
    ).join('')+back;
}
export function pricePage(app){
  const {w,p,panel,seenPrices}=app;
  const here=siteAt(p),key=panel.good||'';
  if(panel.section==='dispatch')return dispatchNote(app)||info('No dispatch here.');
  if(key&&['lots','value'].includes(panel.section))return compare(app,key);
  const header='<div class="comparePick"><label for="pricedGood">Prices</label><select id="pricedGood" data-goods="Compare prices"><option value="">Compare goods</option>'+
    goods.map(k=>'<option value="'+k+'"'+(key===k?' selected':'')+'>'+label(k)+'</option>').join('')+
    '</select>'+(key?'<span class="packCount">Pack '+p.bag[key]+'</span>':'')+
    (atSea(p.x)||hallAt(p.x)?'':btn('tradeMap','<span>Map</span>',{value:key,icon:'map',title:'Map · '+(key?label(key):'Trade routes')}))+'</div>'+(panel.section?'':note(app,here));
  if(key)return header+compare(app,key);
  if(!TRADE_SITES.includes(here))return header+packRoutes(w,p,seenPrices);
  if(openSlip(p))return header+info('Your goods stay in your pack if you stop tracking. Sell at the destination or stop tracking to plan another load.');
  const plan=rememberedRoutes(w,p,seenPrices);
  if(!plan.length)return header+dispatchNote(app)+returnTrip(app,here);
  const guide='Carry the goods yourself. Sell at the new bid on arrival. Estimates exclude fares.';
  return header+info(guide)+
    plan.map(({bill,to,meters,note,revenue,profit,dispatch})=>{
      const labels=loadLabels(app,bill,to,revenue,dispatch);
      const cargo=bill.amount+' '+label(bill.key,bill.amount);
      const destination=esc(PLACES[to].name),source=esc(PLACES[bill.site].name);
      return '<article class="tradeRun"><div class="locationTitle"><h3>'+cargo+'</h3><b>Est. +'+purse(profit)+'</b></div>'+
        '<div class="routeStep"><b>'+source+'</b><span>Pay '+bill.price+' now'+labels.buy+'</span></div>'+
        '<div class="routeStep"><b>'+destination+'</b><span>Day '+bill.notedDay+' bid '+revenue+labels.sell+'</span></div>'+
        (dispatch?info(dispatchSource(w,dispatch)+' · Before trade bonuses'):'')+
        info(routeTime(p,meters))+(note?info(note):'')+
        '<div class="line">'+btn('loadRoute','Buy & mark · '+bill.price,{value:JSON.stringify({bill,to,revenue}),icon:'basket',css:'mainBtn',
          title:'Buy '+cargo+' for '+purse(bill.price)+' at '+source+' and mark the road to '+destination})+
        direction(to,'Mark only')+'</div></article>';
    }).join('');
}
