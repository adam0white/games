import { gone, unavailable } from './absence.js';
import { shelterBarley } from './story/shelf.js';
import { stockKitchens } from './road-kitchens.js';
// A hamlet spends only its own stock and crowns. A caravan physically transfers
// goods. Price differences follow shortages, production and the state of the road.
import { orderRate } from './training.js';
import { currentRules, learningRules } from './rules.js';
import { host } from '../hf/roles.js';
import { bellWord } from './marsh-bell.js';
import { hasEnsemble, driverPremium, bookDriver, settleDriver } from './attendance.js';
import { dailyMaterial, householdDemand } from './market-needs.js';
import { shifts } from './shifts.js';
import { visitSpot, resolveVisit, appeal } from './errands.js';
import { advanceField, fieldWords } from './village-fields.js';
import { clearPast, protectTime, visitAfter, workday, toMs, workTime, pulse, nextPulse, clockAt } from './workdays.js';
import { considerWork, matchAppointments, comparePlans, practiceConsensus, experienceTerms, newExperience, readExperience, rememberExperience } from '../hf/residents.js';
import { noteMarket, noteWagon } from './story/inquest.js';
import { CAST, benefits, cast } from './story/index.js';
import { transfer } from './orbs.js';
import { recordPurchase } from './purchases.js';
import { packSize, GOODS, goods, debit, funds, gain, give, skill } from './progress.js';
import { HZ, openSlip } from './mechanics.js';
export { openSlip };
import { PATHS, PLACES, WORKERS, clamp, distance, ramp, roll } from './valley.js';

const DAY=86400000;
const supply={
  camp:['wood','grain'],crossing:['fish','rope'],mill:['grain','bread'],mine:['stone','iron','coal'],
  fort:['arrow','wool'],keep:['coin','glass'],hill:['wool','grain'],marsh:['herb','salve'],harbour:['fish','wood','rope'],
};
export const TRADE_SITES=Object.keys(supply);
export const staples=site=>supply[site].filter(k=>k!=='coin');
const wants={camp:'stone',crossing:'wood',mill:'herb',mine:'fish',fort:'grain',keep:'iron',hill:'salve',marsh:'wool',harbour:'coal'};
export const roster={
  mara:['wood','grain','haul','timber for the wagons'],ivo:['fish','wood','fish','trout for the dock'],
  nell:['grain','herb','mill','grain for the mill'],tam:['iron','fish','smelt','iron for the forge'],
  sefa:['arrow','grain','fletch','arrows for the watch'],varric:['glass','iron','trade','a new cargo of glass'],
  oda:['wool','salve','shear','wool for the loft'],ren:['herb','wool','gather','herbs for the clinic'],
};
const startingPrice=k=>GOODS[k].price;
const scarcity=(site,key)=>supply[site].includes(key)?.76:wants[site]===key?1.43:1;
export function newMarkets(seed) {
  return Object.fromEntries(TRADE_SITES.map(site=>[site,Object.fromEntries([...goods,'coin'].map(k=>{
    if(k==='coin')return ['coin',site==='keep'?450:220];
    const count=roll(seed,site,k);
    if(supply[site].includes(k))return [k,15+Math.floor(count*7)];
    return [k,k==='glass'||k==='coal'?Math.floor(count*3):3+Math.floor(count*8)];
  }))]));
}
export function quote(w,p,site,k,delta=0,cheapest=false) {
  if(!Object.hasOwn(supply,site)||!goods.includes(k))return null;
  const stock=w.market[site][k]+delta,base=startingPrice(k);
  const abundance=0.72+7.5/(5+stock);
  const shortage=['grain','fish','bread','meal'].includes(k)&&w.season==='winter'?1.21:1;
  const road=w.built.bridge||site==='camp'||supply[site].includes(k)?1:1.1;
  const value=base*scarcity(site,k)*abundance*road*shortage;
  const asking=(v,discount)=>Math.min(Math.ceil(base*3),Math.max(2,Math.ceil(v*1.19)-(base>=6&&discount?1:0)));
  const ask=asking(value,cheapest||p&&skill(p,'bargain'));
  // A sale increases the stock by one. Even a household with every trade
  // bonus must pay more to buy that very piece back on the next quote.
  const after=base*scarcity(site,k)*(.72+7.5/(6+stock))*road*shortage;
  const bid=Math.max(1,Math.min(asking(after,true)-1,Math.floor(value*.77)+(base>=6&&p&&skill(p,'factor')?1:0)+(p?benefits(p.story).trade:0)));
  return {buy:ask,sell:bid,stock,coin:w.market[site].coin};
}
// Orders pay for incoming supplies. Set aside net purchases made from
// this very stall today until they are sold back or a new day begins.
const localPurchases=(p,site,key,delta=0)=>Math.max(0,(p.bought[site+'/'+key]||0)+delta);
export const deliveryStock=(p,site,key)=>Math.max(0,p.bag[key]-localPurchases(p,site,key));
export const LOAD_LIMIT=6;
// One stall reading retains the cumulative bid for each funded lot.
export function boardPrice(w,p,site,key){
  const {buy,sell,stock,coin}=quote(w,p,site,key);
  const bids=[];
  let total=0;
  for(let i=0;i<LOAD_LIMIT;i++){
    total+=i?quote(w,p,site,key,i).sell:sell;
    if(total>coin)break;
    bids.push(total);
  }
  return {site,day:w.day,buy:stock?buy:0,sell:bids[0]||0,stock,bids};
}

export function lotQuote(w,p,site,key,side,amount){
  if(!Number.isInteger(amount)||amount<1||amount>LOAD_LIMIT||!['buy','sell'].includes(side)||
    !goods.includes(key)||!Object.hasOwn(supply,site))return null;
  const buy=side==='buy',from=buy?w.market[site]:p.bag,to=buy?p.bag:w.market[site];
  if(from[key]<amount)return null;
  let price=0;
  for(let i=0;i<amount;i++)price+=quote(w,p,site,key,buy?-i:i)[side];
  if(to.coin<price||!Number.isSafeInteger(from.coin+price)||!Number.isSafeInteger(to[key]+amount))return null;
  return {kind:'deal',site,day:w.day,key,side,price,amount};
}
// A trade run is the traveller’s own stock. The other stall reserves nothing.
// Quote every unit at the stock it would actually encounter.
export function resale(w,p,site,key,amount){
  if(!TRADE_SITES.includes(site)||!goods.includes(key)||!Number.isInteger(amount)||amount<1||amount>LOAD_LIMIT)return null;
  let total=0;
  for(let i=0;i<amount;i++)total+=quote(w,p,site,key,i).sell;
  return total<=w.market[site].coin?total:null;
}
export function validSlip(w,p){
  const s=p.tradeSlip;
  if(s===undefined)return true;
  return !!s&&TRADE_SITES.includes(s.from)&&TRADE_SITES.includes(s.to)&&s.from!==s.to&&goods.includes(s.key)&&
    ['day','amount','price','estimate','sold','earned'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0)&&
    s.day>=1&&s.day<=w.day&&s.amount>=1&&s.amount<=LOAD_LIMIT&&s.sold<=s.amount&&
    s.price>0&&s.price<s.estimate&&s.estimate<=s.amount*startingPrice(s.key)*3&&
    (s.fares===undefined||Number.isSafeInteger(s.fares)&&s.fares>0&&s.fares<=w.tick)&&
    (s.notedDay===undefined||Number.isSafeInteger(s.notedDay)&&s.notedDay>=1&&s.notedDay<=s.day)&&
    (s.ordered===undefined||Number.isSafeInteger(s.ordered)&&s.ordered>=2&&s.ordered<=s.sold&&
      (wants[s.to]===s.key||learningRules(w)&&(s.finished??w.day)>1&&dailyMaterial(s.to)===s.key))&&
    s.earned>=s.sold&&s.earned<=s.sold*startingPrice(s.key)*3+
      (s.ordered&&wants[s.to]===s.key?s.ordered*Math.ceil(startingPrice(s.key)/5):0)&&
    (s.finished===undefined?s.sold<s.amount:s.sold===s.amount&&Number.isSafeInteger(s.finished)&&s.finished>=s.day&&s.finished<=w.day)&&
    (s.split===undefined||s.split===true);
}
export const loadMargin=(slip,proceeds=slip.earned)=>proceeds-slip.price-(slip.fares||0);
export function loadResult(margin,estimate=false){
  if(!margin)return estimate?'Break even':'Broke even';
  const n=Math.abs(margin);
  return (margin>0?'Profit ':'Loss ')+n+(n===1?' crown':' crowns');
}
// Earlier households did not retain the price of instant rides. Their
// receipts can state a goods margin without guessing how the load arrived.
export function loadSummary(w,slip){
  const n=loadMargin(slip);
  return w.lived===1||slip.fares?loadResult(n):
    'Goods margin '+(n>0?'+':'')+n+(Math.abs(n)===1?' crown':' crowns');
}
// The purchase cost describes this lot only. Stop reporting a profit if
// something else used its remaining stock, even if it is later replenished.
export function reconcileSlip(p){
  const s=openSlip(p);
  if(!s||p.bag[s.key]>=s.amount-s.sold)return false;
  s.split=true;
  return true;
}
// Protect the marked load as well as eligible stock for an agreement.
// A gift has no buying stall. It cannot count against either commitment.
export function keepFor(p,key,amount=0,site){
  const slip=openSlip(p),job=p.pact;
  // Count a sale at the load's destination toward its remaining units.
  // The signed job must still have its own eligible stock after this sale.
  const load=slip?.key===key?Math.max(0,slip.amount-slip.sold-(slip.to===site?amount:0)):0;
  const promised=job?.held&&job.key===key?job.units:0;
  const local=promised?localPurchases(p,job.site,key,site===job.site?-amount:0):0;
  // A unit bought at the job site cannot be delivered there, but can
  // travel in a marked load. Hold it back once.
  return promised+Math.max(load,local);
}
export function canSpare(p,key,amount,site){
  return p.bag[key]-amount>=keepFor(p,key,amount,site);
}
function spareLot(w,p,site,key,amount){
  if(!canSpare(p,key,amount,site))return;
  return lotQuote(w,p,site,key,'sell',amount);
}
// Prefer the whole shortage. Only offer a smaller lot when it fully
// funds the earlier shift. Keep its second deadline on the quote so a
// changed order cannot turn a partial sale into a complete one.
export function restockQuote(w,p,site,work=shifts(w,site)){
  if(!work?.sale)return;
  const {key,amount,at,early,later}=work.sale;
  const q=spareLot(w,p,site,key,amount);
  if(q)return {...q,shift:at};
  const first=early&&spareLot(w,p,site,key,early);
  if(first)return {...first,shift:at,later};
}
export const orderXP=11;
export const tradeXP=(p,site,key)=>p.tradeToday.includes(site+key)?0:2;
export function deal(w,p,site,{key,side,price,amount=1,site:expected,day,to,estimate,notedDay,shift:deadline,later}) {
  if((amount!==1||expected!==undefined||day!==undefined)&&(site!==expected||day!==w.day))
    return 'This quote is for a different stall or day.';
  const lot=lotQuote(w,p,site,key,side,amount);
  if(!lot)return 'Check the stall, supplies and available crowns.';
  if(lot.price!==price)return 'The price changed. Read the board again.';
  if(deadline!==undefined||later!==undefined){
    const current=restockQuote(w,p,site);
    if(!current||site!==expected||day!==w.day||side!=='sell'||current.shift!==deadline||
      current.key!==key||current.amount!==amount||current.later!==later)return 'The shift changed. Check what the stall needs now.';
  }
  const market=w.market[site],buy=side==='buy',from=buy?market:p.bag,dest=buy?p.bag:market;
  const slip=openSlip(p),planning=to!==undefined||estimate!==undefined||notedDay!==undefined;
  if(planning){
    if(slip)return 'A load is already in your pack.';
    if(!buy||to===site||expected!==site||!TRADE_SITES.includes(to)||!Number.isSafeInteger(estimate)||
      estimate<=price||estimate>amount*startingPrice(key)*3)return 'Check the load and its destination.';
    // Legacy commands asserted an exact bid at departure. A dated note
    // only records an expectation. Neither ever sets the price on arrival.
    if(notedDay===undefined){
      if(resale(w,p,to,key,amount)!==estimate)return 'The other stall changed its offer. Check the route again.';
    }else if(!Number.isSafeInteger(notedDay)||notedDay<1||notedDay>w.day)return 'Check the date on the price note.';
  }
  const k=site+'/'+key;
  const local=localPurchases(p,site,key,buy?amount:-amount);
  if(!Number.isSafeInteger(local))return 'This trade is too large.';
  if(buy&&!recordPurchase(p,key,amount,lot.price))return 'This trade is too large.';
  if(local)p.bought[k]=local;else delete p.bought[k];
  if(planning){
    p.tradeSlip={from:site,to,key,day,amount,price,estimate,sold:0,earned:0};
    if(notedDay!==undefined)p.tradeSlip.notedDay=notedDay;
  }
  if(slip&&!buy&&site===slip.to&&key===slip.key){
    const units=Math.min(amount,slip.amount-slip.sold);
    slip.earned+=resale(w,p,site,key,units);
    slip.sold+=units;
    if(slip.sold===slip.amount)slip.finished=w.day;
  }
  from.coin+=price;dest.coin-=price;
  for(let i=0;i<amount;i++){
    from[key]--;dest[key]++;
    noteMarket(w,site,key,buy?-1:1,'trade');
  }
  p.stats.trade+=amount;
  const xp=tradeXP(p,site,key);
  if(xp){
    p.tradeToday.push(site+key);
    gain(p,xp,'trade');
  }
}
export function commission(w,p,site) {
  if(!Object.hasOwn(supply,site))return null;
  const n=2+(w.day%3===0?1:0),day=site+'-'+w.day,done=p.orders.includes(day);
  const current=learningRules(w);
  let k=wants[site],purpose;
  // A premium lot must fit within two full loads. Normal counter sales stay open.
  if(current&&w.market[site][k]+n>2*LOAD_LIMIT){
    // Once the usual reserve is full, offer the local crew's material only if
    // this lot fits within four days of demand at the last dawn's rate.
    const q=w.consumption[site];
    if(!q||w.market[site][q.key]+n>Math.min(2*LOAD_LIMIT,4*q.wanted))return {site,key:k,done,paused:true};
    k=q.key;purpose=q.purpose;
  }
  const master=skill(p,'caravan');
  let reward=Math.ceil(startingPrice(k)*n*(master?3.2:2.2)*orderRate(p));
  if(purpose){
    // Local materials can be cheap to buy here. The bid for each item
    // leaves at least one crown below even the cheapest repurchase.
    reward=master?n:1;
    for(let i=0;i<n;i++)reward+=quote(w,p,site,k,i).sell;
  }else if(current){
    // Even a different buyer with Bargain must pay at least this much
    // to buy back the same lot after it reaches the counter.
    let buyback=0;
    for(let i=1;i<=n;i++)buyback+=quote(w,null,site,k,i,true).buy;
    reward=Math.min(reward,buyback);
  }
  // Bind a tap to the whole quote. The one-payment limit stays per traveller, stall and day.
  const id=current?[day,k,n,reward].join('-'):day;
  return {id,key:k,amount:n,reward,done,site,...purpose?{purpose}:{}};
}
// The same stall can post an order for part of a marked load. Count
// whole orders only. Never assign a fraction of one payment to a load.
export function orderLoad(p,order){
  const s=openSlip(p);
  if(!s||s.to!==order.site||s.key!==order.key||order.done||order.paused)return;
  if(s.amount-s.sold>=order.amount)return s.amount-s.sold;
}
export function fulfil(w,p,site,id,load){
  const order=commission(w,p,site);
  if(order?.paused)return 'The stall has enough. Check the regular bid.';
  if(order&&learningRules(w)&&order.id!==id)return 'The order changed. Read the board again.';
  if(!order||order.id!==id||order.done)return 'This order is closed.';
  // Older records have no load quote. They still split when goods leave the pack.
  if((learningRules(w)||load!==undefined)&&orderLoad(p,order)!==load)return 'The load changed. Check the order again.';
  if((p.bag[order.key]||0)<order.amount)return 'Bring the full order.';
  if(deliveryStock(p,site,order.key)<order.amount)return 'Goods bought at this stall today don’t count. Bring supplies from elsewhere.';
  const m=w.market[site];
  if(m.coin<order.reward)return 'The order needs more backing from the market.';
  if(learningRules(w)&&!Number.isSafeInteger(p.bag.coin+order.reward))return 'Make room for the payment first.';
  p.bag[order.key]-=order.amount;m[order.key]+=order.amount;
  m.coin-=order.reward;p.bag.coin+=order.reward;
  noteMarket(w,site,order.key,order.amount,'order');
  if(load){
    const s=p.tradeSlip;
    s.ordered=(s.ordered||0)+order.amount;
    s.sold+=order.amount;
    s.earned+=order.reward;
    if(s.sold===s.amount)s.finished=w.day;
  }
  p.orders.push(site+'-'+w.day);p.stats.trade++;p.stats.orders++;gain(p,orderXP,'contracts');
}

// A posted exchange is a standing offer at one stall, not a free-form message.
// Escrow holds the actual goods until acceptance, cancellation or expiry.
export function listGear(w,p,site,{id,amount}){
  if(!Object.hasOwn(supply,site)||!Number.isSafeInteger(amount)||amount<1||amount>100)
    return 'Set a price from 1 to 100 crowns at a market.';
  if(w.offers.some(o=>o.owner===p.id))return 'Withdraw your open offer first.';
  const piece=p.gear.find(g=>g.id===id);
  if(!piece||Object.values(p.worn).includes(id))return 'Unequip the piece first.';
  p.gear.splice(p.gear.indexOf(piece),1);
  w.offers.push({owner:p.id,site,piece,want:'coin',amount,id:++w.serial,until:w.day+2});
}
export function offerTrade(w,p,site,{key,want,count,amount}) {
  if(!Object.hasOwn(supply,site)||!goods.includes(key)||!Object.hasOwn(GOODS,want)||key===want||
    !Number.isSafeInteger(count)||count<1||count>20||!Number.isSafeInteger(amount)||amount<1||amount>100)
    return 'Choose goods and amounts to exchange.';
  if(w.offers.some(o=>o.owner===p.id))return 'Withdraw your open offer first.';
  if(!(p.bag[key]>=count))return 'You do not have that many.';
  p.bag[key]-=count;
  w.offers.push({owner:p.id,site,key,want,count,amount,id:++w.serial,until:w.day+2});
}
export function cancelOffer(w,p,id){
  const offer=w.offers.find(o=>o.owner===p.id);
  if(!offer||offer.id!==id)return 'The offer has already closed.';
  if(offer.piece)p.gear.push(offer.piece);
  else give(p.bag,{[offer.key]:offer.count});
  w.offers=w.offers.filter(o=>o.id!==offer.id);
}
export function acceptTrade(w,p,site,id){
  const offer=w.offers.find(o=>o.id===id);
  if(!offer||offer.site!==site||offer.owner===p.id||offer.until<=w.day)return 'No matching offer here.';
  const seller=w.players[offer.owner];
  if(!seller||!(p.bag[offer.want]>=offer.amount))return 'The trade cannot be settled.';
  if(offer.piece&&packSize(w,p)>=24)return 'Make room in your pack first.';
  if(!offer.piece&&offer.want==='coin'&&!recordPurchase(p,offer.key,offer.count,offer.amount))return 'This trade is too large.';
  p.bag[offer.want]-=offer.amount;
  give(seller.bag,{[offer.want]:offer.amount});
  if(offer.piece)transfer(w,offer.piece,p,seller,offer);
  else give(p.bag,{[offer.key]:offer.count});
  p.stats.trade++;seller.stats.trade++;seller.stats.passiveTrade=(seller.stats.passiveTrade||0)+1;
  w.offers=w.offers.filter(o=>o.id!==id);
}

export const climate = (w,site) => {
  const m=w.market[site],winter=w.season==='winter',storm=w.weather==='storm';
  return {
    thermal:clamp((winter?-.75:w.season==='summer'?.36:-.1)-(storm?.18:0)-PLACES[site].elevation/160+(w.built.house?.1:0),-1,1),
    protein:clamp((m.fish+m.meal)/8,0,1),variety:clamp((m.grain+m.herb+m.fish)/14,0,1),
    sleepQuality:clamp(.85+w.built.house*.04-(storm?.3:0),0,1),
    workload:clamp(.25+Math.max(0,6-m[wants[site]])*.09,0,1),
    noise:storm?.82:.18,danger:clamp(.1+w.flood*.64+(storm?.17:0),0,1),autonomy:.75,
    companionship:w.built.bridge?.91:.62
  };
};
export function newResidents(w){
  return Object.fromEntries(CAST.map(c=>{
    const [,need,job]=roster[c.id];
    let life=newExperience(0);
    life=rememberExperience(life,0,'start-'+c.id,{kind:'conditions',conditions:climate(w,c.site)});
    life=rememberExperience(life,0,'training-'+c.id,{kind:'practice',action:job,outcome:.95,difficulty:.54,danger:0});
    life=rememberExperience(life,0,'calling-'+c.id,{
      kind:'purpose',purpose:c.role,actions:[job],conflicts:[],importance:.28+.32*roll(w.seed,'calling',c.id)
    });
    return [c.id,{life,task:job,need,pickup:null,contribution:0,grants:[],pressed:[],restUntil:0}];
  }));
}
export function residentTime(w){return Math.floor((w.day-1+w.dayTime/w.dayLength)*DAY)}
import { speaker } from './story/treaty.js';
import { keySpot } from './key-sites.js';
export function residentSpot(w,id){
  const guest=speaker(w,id);
  if(guest)return {...keySpot(guest.site,id),id,site:guest.site};
  return w.postTraffic?.[id]?.point||visitSpot(w,id);
}
function experience(w,id,event){
  const r=w.residents[id];
  const evidence=id+'-'+(++w.serial);
  r.life=rememberExperience(r.life,residentTime(w),evidence,event);
  host(w)?.hear?.(id,evidence,event);
}
export function encounter(w,p,id,help,control=0,repaired=0) {
  if(gone(w,id))return;
  experience(w,id,{kind:'encounter',other:p.id,help,control,repaired});
}
const actionLabel={haul:'Hauling timber',fish:'Mending nets',mill:'Grinding barley',smelt:'Working the furnace',
  fletch:'Binding feathers',trade:'Receiving cargo',shear:'Shearing sheep',gather:'Drying herbs',rest:'Resting',seek:'Fetching provisions'};
function postReading(w,p,id) {
  if(!Object.hasOwn(roster,id))return null;
  const r=w.residents[id],at=residentTime(w),state=readExperience(r.life,at);
  const [product,need,job,label]=roster[id];
  const place=WORKERS.find(c=>c.id===id).site;
  const terms=experienceTerms(state,{actionId:job,target:p.id,effort:.65,focus:.42,risk:w.flood});
  const grievance=state.encounters.find(e=>e.other===p.id);
  const met=r.grants.includes(p.id);
  // An explicit cue to a known person changes whether they will take a second job.
  const custom=practiceConsensus(state,'share');
  const news=custom.standing==='shared'?(custom.forCount?'The other houses are sharing too.':'The other houses are holding their stock.'):
    custom.standing==='contested'?'Some houses share. Others need every sack.':'';
  const trip=r.task==='seek'&&!r.restUntil?(r.pickup?'We brought '+GOODS[need].name.toLowerCase()+' back from '+PLACES[r.pickup].name+'.':'No stall could spare the '+GOODS[need].name.toLowerCase()+'.'):'';
  const shiftNews=r.finish?'I’ll finish at '+clockAt(w,r.finish)+' if the '+GOODS[need].name.toLowerCase()+' holds out.':'';
  const field=fieldWords(w,r);
  const late=r.deferred?.day===w.day?(r.deferred.units?
    'I came back and finished '+r.deferred.units+' '+GOODS[product].name.toLowerCase()+'.':
    'The last '+GOODS[need].name.toLowerCase()+' was gone by the time I finished.'):'';
  const word=[field||trip,shiftNews||late,id==='ren'&&bellWord(w)||news].filter(Boolean).join(' ');
  const retryAt=w.postTraffic?.[id]?.retryAt??visitAfter(w,r);
  // One quarter-hour to check a request and hand over goods. The job
  // supplies the person's skill. Sharing has its own purpose and history.
  const durationMs=toMs(workday(w).handover,w);
  const ask=yard=>considerWork(state,{
    requester:p.id,actionId:'share',place,effort:yard?.1:.65,focus:yard?.08:.42,risk:yard?0:w.flood,
    benefit:clamp(.25+(yard?.04:.13)*custom.support+terms.skill,0,1),outsideOption:.275,
    cost:(yard?.08:.24)*state.strain+(!yard&&w.market[place][need]<4?.1:0),
    durationMs,availableMs:retryAt?0:durationMs
  });
  const full=ask(false);
  // A regular helper can collect a single spare unit from the yard. Nobody
  // takes a second shift or a river crossing to hand over goods already here.
  const stock=w.market[place][product];
  const regular=(grievance?.goodwill||0)>=1/3;
  const yard=regular&&stock>6&&w.market[place][need]>=4&&full.decision!=='accept'?ask(true):null;
  const margin=Math.max(full.margin,yard?.margin??-Infinity)+.075;
  const available=stock>0;
  const reserve=w.season==='winter'?4:3;
  const pressed=(grievance?.pressure||0)>.4;
  const agrees=!met&&stock>reserve&&!pressed&&(full.decision==='accept'||yard?.decision==='accept');
  const units=agrees?Math.min(stock-reserve,full.decision==='accept'?2:1):0;
  const voice=cast(p.story).find(n=>n.id===id);
  const reason=met?'We’ve already settled up today.':retryAt?
    (retryAt>=w.day*w.dayLength?'I’m done for today. Try me after dawn.':'Try me again at '+clockAt(w,retryAt)+'.'):
    pressed?'I asked you to stop. Give me a day.':
    !available?'The last of our '+GOODS[product].name.toLowerCase()+' is gone. Try after dawn.':
    stock<=reserve?'I need the last '+stock+' for the house. Try after dawn.':
    agrees&&units===1&&regular?'You’ve helped here before. Take one '+GOODS[product].name.toLowerCase()+' from the yard.':
    agrees?'I can spare '+units+' '+GOODS[product].name.toLowerCase()+'. It’s yours to keep.':
    p.helped.includes(id)?'You’ve helped us today. Thank you. I still need what’s left for my own people.':
    'I need '+GOODS[need].name.toLowerCase()+'. I can’t spare '+GOODS[product].name.toLowerCase()+'.';
  return {name:voice.name,id,site:place,need,product,label,word,agrees,units,met,available,reason,task:r.field&&w.tick>=r.field.depart?'Gathering barley':actionLabel[r.task],margin,retryAt,
    favoured:(grievance?.goodwill||0)>.05,asked:r.pressed.includes(p.id),
    strain:state.strain>.48?'Spent':state.strain>.21?'Tired':'Steady',
    concern:grievance?.grievance>.35?'Wary of you':state.vigilance>.53?'Watching the river':state.isolation>.46?'Missing company':'At ease'};
}
export function response(w,p,id){
  const reply=postReading(w,p,id),activity=w.postTraffic?.[id];
  if(!reply||!activity)return reply;
  reply.task=activity.label;
  reply.strain=activity.sign||'Steady';
  if(activity.point||activity.report)reply.word=activity.report;
  else if(activity.supplied)reply.word='I brought 1 '+GOODS[reply.need].name.toLowerCase()+' back from '+PLACES[activity.supplied].name+'.';
  if(activity.point||activity.action==='sleep'){
    reply.agrees=false;reply.units=0;
    reply.reason='Please ask me when I’m back at the stall.';
  }else if(reply.retryAt&&activity.action==='rest')
    reply.reason='I’m on a break. I can check the '+GOODS[reply.product].name.toLowerCase()+' when I’m back.';
  return reply;
}
// A delivered gift and a request for spare stock are separate decisions.
const thanks={
  mara:'Thank you. My mare knows the sound of a full sack.',
  ivo:'Thank you. The landing has a loose board that catches my heel.',
  nell:'Thank you. I’ll hang it above the mill door to dry.',
  tam:'I’ll put this aside for supper. Thank you.',
  sefa:'Thank you. The watch eats before the sun comes up.',
  varric:'Thank you. Even a palace runs short of nails.',
  oda:'Thank you. That saves me a long walk to the clinic.',
  ren:'Thank you. Blankets never quite dry out here.',
};
export function requestHelp(w,p,id,method,expected){
  if(gone(w,id))return {error:'This post has closed.'};
  const activity=w.postTraffic?.[id];
  if(activity?.point||activity?.action==='sleep')return {error:'Wait for them to return to the stall.'};
  const q=response(w,p,id),r=w.residents[id];
  if(!q||q.met)return {error:'One favour a day.'};
  // A second player can change the stall between a preview and a tap.
  // Accepting a gift must never press a reluctant resident for supplies.
  if(expected!==undefined&&(method!=='ask'||!q.agrees||q.retryAt||q.units!==expected))
    return {error:'The offer changed. Check with them again.'};
  if(method==='pass'&&appeal(w,p,id)){
    resolveVisit(w,id);
    return {message:q.name+' nods. “Then I’ll try the next cart.”'};
  }
  if(method==='help'){
    if(!p.bag[q.need])return {error:'Bring one '+GOODS[q.need].name.toLowerCase()+'.'};
    if(p.helped.includes(id))return {error:'You’ve already helped today.'};
    p.bag[q.need]--;w.market[q.site][q.need]++;
    noteMarket(w,q.site,q.need,1,'aid');
    p.helped.push(id);
    if(w.visits?.[id])resolveVisit(w,id);
    encounter(w,p,id,1,0,skill(p,'host')?1:.78);
    // The missing input has arrived. Ask for a fresh decision at the next
    // pulse, once the conversation ends. Nobody has promised this shift.
    const {hourTicks,shift}=workday(w);
    const visit=w.visits[id],start=nextPulse(visit?visit.leave+visit.duration:w.tick+1);
    if(!host(w)&&r.task==='seek'&&!(r.field?.end>w.tick)&&!r.pickup&&!r.contribution&&start+shift<=w.tick-w.dayTime+14*hourTicks)
      r.restUntil=start;
    gain(p,4,'care');p.stats.rescue++;
    const next=response(w,p,id),offer=next.agrees&&!next.retryAt;
    return {title:'Gift given',message:'You gave '+q.name+' 1 '+GOODS[q.need].name.toLowerCase()+'.',
      speech:thanks[id]+(offer?' '+next.reason:''),
      ...offer?{giftUnits:next.units,giftThanks:thanks[id]}:{}};
  }
  if(method!=='ask')return {error:'Choose how to help.'};
  if(!q.available)return {error:'The last lot has gone to market.'};
  if(q.retryAt)return {message:q.name+' · “'+q.reason+'”'};
  if(!q.agrees){
    if(r.pressed.includes(p.id)&&!p.helped.includes(id)){
      encounter(w,p,id,-.18,.46);
      return {message:q.name+' turns away. “Let me finish my own work.”'};
    }
    if(!r.pressed.includes(p.id))r.pressed.push(p.id);
    return {message:q.name+' · “'+q.reason+'”'};
  }
  const units=q.units;
  w.market[q.site][q.product]-=units;give(p.bag,{[q.product]:units});
  noteMarket(w,q.site,q.product,-units,'gift');
  // A returned favour is a meeting with no new aid from the traveller.
  // HF lets older goodwill recede. Repeated requests cannot renew it.
  encounter(w,p,id,0);
  r.grants.push(p.id);gain(p,3,'help');
  return {title:'Gift received',message:q.name+' gave you '+units+' '+GOODS[q.product].name.toLowerCase()+'. It’s yours to keep.'};
}

function settleShift(w,c) {
  const r=w.residents[c.id],m=w.market[c.site],[product,need,job]=roster[c.id];
  const deferred=!!r.finish;
  delete r.finish;
  if(m[need]>0){
    m[need]--;r.contribution=2+Number(w.built.bridge>0);
    m[product]+=r.contribution;
  }else r.task='rest';
  if(deferred)r.deferred={day:w.day,units:r.contribution};
  experience(w,c.id,{kind:'practice',action:job,outcome:r.contribution?1:0,difficulty:.6,danger:w.flood});
}

function planWork(w,c,later=false) {
  const {hourTicks,shift}=workday(w);
  const r=w.residents[c.id],m=w.market[c.site];
  const [product,need,job]=roster[c.id];
  const state=readExperience(r.life,residentTime(w));
  const adj=experienceTerms(state,{actionId:job,effort:.88,focus:.62,risk:w.flood});
  const burden= Math.max(.04,.22-adj.load-adj.skill-adj.caution+state.strain*.24);
  const has=m[need]>0;
  // Rest stays available even if there is no viable supply route. This decision
  // changes actual stock and tomorrow's workload, not just a speech line.
  const route=comparePlans({
    now:0,goal:'output',facts:has?['material']:[],reward:clamp(1.31+adj.purpose-m[product]*.028,.23,1.3),costPerHour:.055,
    steps:[
      {id:'seek',requires:[],grants:['material'],durationMs:3600000,chance:w.built.bridge?.98:.76,cost:.16},
      {id:job,requires:['material'],grants:['output'],durationMs:3*3600000,chance:.98,cost:burden}
    ],
    outsideOption:.07+state.sleepLoss*.3,
  });
  if(!later){
    clearPast(w,r);
    if(r.harvest?.day<w.day-1)delete r.harvest;
    if(r.deferred?.day<w.day-1)delete r.deferred;
    // After an actual working day and a succession of poor nights, keep
    // the first hour free. Reconsider the work when the hour has passed.
    if(r.contribution&&state.sleepLoss>.28&&state.strain>.3)
      protectTime(w,c.id,{from:w.tick,until:w.tick+hourTicks,priority:'rest'});
  }
  r.task=route.selected?.steps[0]?.id||'rest';
  r.contribution=0;r.restUntil=0;r.pickup=null;
  if(!later){r.grants=[];r.pressed=[];}
  if(r.task!=='rest'){
    const duration=r.task===job?shift:hourTicks;
    const until=w.tick-w.dayTime+14*hourTicks;
    const next=until>w.tick?workTime(w,r,w.tick,duration,until,true).next:null;
    if(next!==w.tick){
      r.task='rest';
      if(next&&nextPulse(next)+duration<=until)r.restUntil=nextPulse(next);
    }else if(r.task===job){
      // Preserve the ordinary dawn batch. A deferred shift needs real
      // elapsed time and another stock check before it can produce goods.
      if(later)r.finish=w.tick+duration;
      else settleShift(w,c);
    }
  }
  experience(w,c.id,{kind:'conditions',conditions:{...climate(w,c.site),workload:r.task==='rest'?.04:.58}});
}

export function stepPosts(w){
  if(w.tick%pulse)return;
  let seek;
  for(const c of WORKERS){
    const r=w.residents[c.id];
    if(r.restUntil===w.tick){
      planWork(w,c,true);
      if(r.task==='seek')(seek??=[]).push(c);
    }
    if(r.finish===w.tick)settleShift(w,c);
    if(r.field&&advanceField(w,c,r))experience(w,c.id,{
      kind:'practice',action:'glean',outcome:r.harvest.stored?1:0,difficulty:.65,danger:w.flood
    });
  }
  if(seek)collectSupplies(w,seek);
}
// Collection happens after production so the first entry in the roster has no
// first claim. A market hosts a single pickup. Each side may leave a name out.
export function collectSupplies(w,candidates=CAST){
  const seeking=candidates.filter(c=>w.residents[c.id].task==='seek'&&!w.residents[c.id].pickup&&!w.market[c.site][roster[c.id][1]]);
  if(!seeking.length)return [];
  const {hourTicks}=workday(w);
  const taken=CAST.map(c=>w.residents[c.id].pickup);
  const hosts=TRADE_SITES.filter(site=>!taken.includes(site)).map(site=>({site,worker:CAST.find(c=>c.site===site)}))
    .filter(h=>{
      if(!h.worker)return true;
      const r=w.residents[h.worker.id];
      return !['rest','seek'].includes(r.task)&&!w.visits[h.worker.id]&&
        workTime(w,r,w.tick,hourTicks,w.day*w.dayLength,true).next===w.tick;
    });
  const goodsFor=c=>roster[c.id][1];
  const open=h=>w.market[h.site];
  const travel=(a,b)=>distance(PLACES[a],PLACES[b]);
  const ties=(a,b)=>a&&b?experienceTerms(w.residents[a.id].life,{actionId:'share',target:b.id,effort:.2,focus:.1}).rapport:0;
  const time=residentTime(w),hour=3600000;
  const preference=(a,b)=>b.value-a.value||(a.id<b.id?-1:a.id>b.id?1:0);
  const access=(a,b)=>w.built.bridge||w.weather!=='storm'||PLACES[a].x*PLACES[b].x>0;
  const proposers=seeking.map(c=>({
    person:c.site,from:time,until:time+hour*(w.built.bridge?5:3),
    ranked:hosts.filter(h=>open(h)[goodsFor(c)]>5&&access(c.site,h.site))
      .map(h=>({id:h.site,value:ties(c,h.worker)+Math.min(.26,(open(h)[goodsFor(c)]-5)/40)-travel(c.site,h.site)/420}))
      .sort(preference).map(t=>t.id)
  }));
  const stalls=hosts.map(h=>({
    person:h.site,from:time+(h.worker?0:2*hour),until:time+hour*5,
    ranked:seeking.filter(c=>open(h)[goodsFor(c)]>5&&access(c.site,h.site))
      .map(c=>({id:c.site,value:ties(h.worker,c)+.1+Math.min(.3,(open(h)[goodsFor(c)]-5)/45)-travel(c.site,h.site)/1000}))
      .filter(q=>q.value>=0).sort(preference).map(t=>t.id)
  }));
  const {pairs}=matchAppointments({durationMs:hour,proposers,hosts:stalls});
  for(const {host,proposer} of pairs){
    const c=seeking.find(c=>c.site===proposer),source=hosts.find(h=>h.site===host).worker,key=goodsFor(c);
    w.market[host][key]--;w.market[proposer][key]++;
    w.residents[c.id].pickup=host;
    noteMarket(w,host,key,-1,'gift');noteMarket(w,proposer,key,1,'aid');
    if(source){
      encounter(w,source,c.id,.85);
      encounter(w,c,source.id,.25);
    }
  }
  return pairs;
}
export function dawnMarkets(w){
  // Harvest and household consumption are explicit sources and sinks.
  for(const site of TRADE_SITES){
    const m=w.market[site];
    householdDemand(w,site,supply[site]);
    if(w.weather==='storm' && !w.built.levee && ['crossing','mill','marsh'].includes(site)){
      const exposed=Math.min(m.grain,2),wood=Math.min(m.wood,1);
      const grain=shelterBarley(w,site,exposed)?0:exposed;
      m.grain-=grain;m.wood-=wood;
      noteMarket(w,site,'grain',-grain,'storm');noteMarket(w,site,'wood',-wood,'storm');
    }
    // Household receipts or wages paid to today's local hands.
    m.coin+=w.consumption[site].local??0;
  }
  // A rescued worker in the full simulation delivers after a completed
  // shift. The original day-based worlds keep their single dawn delivery.
  if(!hasEnsemble(w)){
    if(w.halls.mine.rescued&&w.market.mine.iron<48)w.market.mine.iron++;
    if(w.halls.ruins.rescued&&w.market.crossing.rope<48)w.market.crossing.rope++;
  }
  if(!host(w)){
    for(const c of CAST)planWork(w,c);
    collectSupplies(w);
  }
  for(const o of [...w.offers])if(o.until<=w.day)cancelOffer(w,w.players[o.owner],o.id);
  if(host(w))stockKitchens(w);
  if(w.built.granary)w.stores.grain=Math.min(16,w.stores.grain+w.built.granary*2);
  w.caravan=newCaravan(w);
  if(!w.caravan.arrived)noteWagon(w);
}
// The wagon goes back along the same surveyed road. A bridge saves the detour
// to King's Ford. On the long road the last landmark before delivery is the rest stop.
const routes=new Map();
function road(ids){
  const key=ids.join('>');
  if(routes.has(key))return routes.get(key);
  const legs=[];
  let length=0,ford=0,stop=0,fort=0;
  for(let i=1;i<ids.length;i++){
    if(i===ids.length-1)stop=length;
    const from=PLACES[ids[i-1]],to=PLACES[ids[i]];
    const way=PATHS.find(a=>a.includes(from)&&a.includes(to));
    let j=way.indexOf(from);
    const k=way.indexOf(to),step=k>j?1:-1;
    while(j!==k){
      const a=way[j],b=way[j+step],meters=distance(a,b);
      legs.push({a,b,from:from.id,to:to.id,meters,at:length});
      j+=step;length+=meters;
      if(b.id==='falls')ford=length;
      if(b.id==='fort')fort=length;
    }
  }
  const track={legs,length,fort,ford:ford/length,stop:stop/length};
  routes.set(key,track);
  return track;
}
const wagonLoad=day=>day%2?'wool':'grain';
const freightRate=(key,trained)=>Math.ceil(startingPrice(key)*(trained?2.5:1.75));
export function validFreight(day,price){
  // A traveller can learn Caravan after loading. The driver can add one crown.
  const key=wagonLoad(day);
  return [false,true].some(trained=>{
    const rate=freightRate(key,trained);
    return price===rate||price===rate+1;
  });
}
export function validWagonReceipt(w,p){
  const r=p.wagonReceipt;
  if(r===undefined)return true;
  const stopped=r?.closed===true||r?.resting===true;
  return !!r&&(stopped?r.paid===0&&Object.keys(r).length===4:
    r.closed===undefined&&r.resting===undefined&&Object.keys(r).length===3)&&
    Number.isSafeInteger(r.day)&&r.day>=1&&r.day<=w.day&&
    r.key===wagonLoad(r.day)&&(r.paid===0||validFreight(r.day,r.paid))&&
    (r.day<w.day||w.caravan.arrived&&w.caravan.recalled===(r.paid===0)&&r.resting===w.caravan.resting);
}
export function newCaravan(w){
  const west=w.day%2===1;
  const route=['hill','camp','crossing',...(w.built.bridge?[]:['falls','fort']),'mill'];
  if(!west)route.reverse();
  const key=wagonLoad(w.day);
  if(gone(w,'drover'))return {route,key,count:0,arrived:true,rigged:false,recalled:false,consignments:[]};
  const from=w.market[route[0]],count=Math.min(5,from[key]);
  from[key]-=count;
  return {route,key,count,arrived:false,rigged:false,recalled:false,consignments:[]};
}
// At 01:00 the driver must turn for home. Even on the longer approach the
// horse can cover the remaining ground by dawn at under 3 m/s.
const turnAt=17/24,finishAt=.98;
// 18:00–03:00 at the penultimate landmark. Keep the same 05:07 arrival.
// Derive the stop from the booked route even if a bridge opens today.
const parkAt=10/24,leaveAt=19/24,deliverAt=.88;
// An empty road at the centre of Lambing Hill gives a passenger cart
// space to turn. New worlds use the same turnout for boarding and trade,
// the map and the driver. Older worlds drew the shift only while moving.
export function hillWagon(cart,turnout=false){
  if(!turnout&&!cart.speed||cart.to!=='hill'&&cart.to!=='camp')return cart;
  const d=distance(cart,PLACES.hill);
  if(d>31)return cart;
  if(turnout){
    // Stand east of the tailor. On return the nose occupies the old rear.
    const back=cart.to==='hill',turn=back?2.59/Math.hypot(27.1,11.4):0;
    const dx=3.9+27.1*turn,dz=.4-11.4*turn;
    const shift=m=>(1-m/Math.hypot(31,11))*ramp(28,18,m);
    const at=shift(d),change=shift(d+(back?-2.85:2.85))-at;
    if(!at&&!change)return cart;
    return {...cart,x:cart.x+at*dx,z:cart.z+at*dz,
      angle:Math.atan2(2.85*Math.sin(cart.angle)+change*dx,2.85*Math.cos(cart.angle)+change*dz)};
  }
  const lane=m=>1.56*ramp(5,15,m)*ramp(28,18,m);
  const shift=lane(d),lead=lane(d+(cart.to==='hill'?-2.85:2.85));
  if(!shift&&!lead)return cart;
  // Aim the shafts at the draft horse's section of the same curve.
  return {...cart,x:cart.x-Math.cos(cart.angle)*shift,z:cart.z+Math.sin(cart.angle)*shift,
    angle:cart.angle-Math.atan2(lead-shift,2.85)};
}
// Start halfway between (18,-89) and (24,-89.5). End on the road
// from the fort to (34,-69). The circle meets both lines tangentially.
const enterFort=Math.atan2(6,-.5),exitFort=Math.atan2(3,20),bend=enterFort-exitFort;
const tangent=(10*Math.cos(exitFort)-.25*Math.sin(exitFort))/Math.sin(bend);
const turnRadius=tangent/Math.tan(bend/2);
const toFort=Math.hypot(3,.25)+Math.hypot(7,.5);
const fromFort=tangent+(tangent*Math.cos(enterFort)-.25)/Math.cos(exitFort);
const span=toFort+fromFort,saved=span-turnRadius*bend;
function roundFort(cart,track){
  if(!track.fort)return;
  const east=track.legs[0].from==='hill';
  const d=cart.t*track.length-track.fort+(east?toFort:fromFort);
  // Hold the timetable. Slow through the turn and match both road
  // speeds at the joins. Count the shorter arc once each way.
  const u=clamp(d/span,0,1),gain=saved*u*u*(3-2*u);
  cart.travel-=cart.returning?(east?0:2*saved)-gain:gain;
  if(u<=0||u>=1)return;
  const arc=(d-gain)/turnRadius,angle=east?enterFort-arc:exitFort+arc;
  cart.x=21+turnRadius*(Math.cos(angle)-Math.cos(enterFort));
  cart.z=-89.25-turnRadius*(Math.sin(angle)-Math.sin(enterFort));
  cart.angle=angle+(east===cart.returning?-Math.PI:0);
  cart.speed*=1-6*u*(1-u)*saved/span;
}
export function caravanAt(w){
  const c=w.caravan,track=road(c.route),time=w.dayTime/w.dayLength;
  const long=w.version>=10&&!!track.ford;
  let pace=1/(track.ford?.815:.52),usual=clamp((time-.065)/(track.ford?.815:.52),0,1);
  if(long){
    if(time<parkAt){
      pace=track.stop/(parkAt-.065);
      usual=Math.max(0,(time-.065)*pace);
    }else if(time<=leaveAt){
      pace=0;usual=track.stop;
    }else{
      pace=(1-track.stop)/(deliverAt-leaveAt);
      usual=time>=deliverAt?1:track.stop+(time-leaveAt)*pace;
    }
  }
  // Floodwater strands an unrigged wagon at the ford. A rope from any
  // traveller frees it. If it misses the last crossing, the owner recalls it.
  const high=track.ford&&w.weather==='storm'&&!w.built.levee&&!c.rigged&&c.released===undefined;
  const returning=!!(c.returning||(high||c.waiting&&c.released===undefined)&&time>=turnAt);
  const stranded=!!high&&!returning&&usual>=track.ford;
  // Allow one half-hour to secure the load after a rescue. The driver
  // can wake before the cart moves. Never miss the 01:00 crossing.
  const restart=returning?turnAt:c.released!==undefined&&long?Math.min(turnAt,c.released+1/48):c.released;
  const securing=long&&restart!==undefined&&time<restart;
  const planned=long&&!high&&!c.waiting&&restart===undefined&&time<=leaveAt;
  const after=returning?-track.ford:1-track.ford;
  let t=stranded||c.waiting?track.ford:usual;
  if(restart!==undefined){
    t=track.ford+clamp((time-restart)/(finishAt-restart),0,1)*after;
  }
  const leg=track.legs.find(d=>d.at+d.meters>=t*track.length)||track.legs.at(-1);
  const {a,b}=leg,u=clamp((t*track.length-leg.at)/leg.meters,0,1);
  const cart={x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,angle:Math.atan2(b.x-a.x,b.z-a.z)+(returning?Math.PI:0),
    ...(planned?{halt:{site:c.route.at(-2),from:parkAt*w.dayLength,until:leaveAt*w.dayLength,now:time>=parkAt}}:{}),
    ...(stranded&&long?{recall:turnAt*w.dayLength}:{}),
    ...(securing?{securing:Math.round(restart*w.dayLength)}:{}),
    speed:t<=0||t>=1||stranded||securing?0:track.length/(w.dayLength/HZ)*
      (restart===undefined?pace:Math.abs(after)/(finishAt-restart)),
    travel:(returning?track.ford*2-t:t)*track.length,t,to:returning?leg.from:leg.to,stranded,returning};
  if(!currentRules(w))return cart;
  roundFort(cart,track);
  return hillWagon(cart,true);
}
export function freightQuote(w,p,authority=false){
  const c=w.caravan;
  if(c.arrived||gone(w,'drover')||unavailable(w,'drover'))return null;
  const pos=caravanAt(w);
  if(distance(pos,p)>5||pos.returning||pos.t>=1)return null;
  if(pos.stranded)return {id:w.day,method:'rig',label:'Free the wagon · 1 rope'};
  if(c.consignments.some(o=>o.id===p.id))return null;
  const base=freightRate(c.key,skill(p,'caravan'));
  const extra=driverPremium(w,base,authority),price=base+extra;
  const leaves=pos.halt?.now?' · leaves '+clockAt(w,pos.halt.until):'';
  return {id:w.day,method:'ship',key:c.key,price,...(extra?{extra}:{}),label:(leaves?'Load 1 ':'Send 1 ')+GOODS[c.key].name.toLowerCase()+' · '+price+' crowns on delivery'+
    (extra?' including 1 for checked lashings':'')+leaves};
}
export function freight(w,p,a){
  const job=freightQuote(w,p,true),c=w.caravan;
  if(!job||a.id!==job.id||a.method!==job.method)return 'Catch the wagon and check today’s offer.';
  if(a.method==='rig'){
    if(!p.bag.rope)return 'Bring a rope to get the cart through.';
    p.bag.rope--;c.rigged=true;c.released=w.dayTime/w.dayLength;
    p.stats.rescue++;gain(p,14,'care');
    return;
  }
  if(a.key!==job.key||a.price!==job.price)return 'That rate has changed.';
  if(!p.bag[job.key])return 'Bring 1 '+GOODS[job.key].name.toLowerCase()+'.';
  const destination=w.market[c.route.at(-1)];
  if(destination.coin<job.price)return 'The buyer is out of crowns.';
  p.bag[job.key]--;destination.coin-=job.price;
  c.consignments.push({id:p.id,price:job.price});
  if(job.extra)bookDriver(w);
}
// The driver brings word of lending along the route. Only a house that
// actually lent or stopped production for want of supplies is reported.
// Same-day opinions never feed back as further sources on this trip.
function exchangeNews(w,c){
  const witnesses=c.route.map(site=>CAST.find(r=>r.site===site)).filter(Boolean);
  const news=witnesses.map(({id})=>{
    const r=w.residents[id];
    return {id,endorsement:r.grants.length?1:r.task==='seek'?-1:0};
  });
  for(const {id} of witnesses){
    for(const source of news){
      if(source.id===id||!source.endorsement)continue;
      experience(w,id,{kind:'example',action:'share',model:source.id,endorsement:source.endorsement,credibility:.8});
    }
  }
}
export function advanceCaravan(w){
  const c=w.caravan;
  if(c.arrived)return;
  const where=caravanAt(w);
  if(where.stranded){c.waiting=true;return;}
  if(c.waiting&&c.released===undefined&&!where.returning){
    // A levee finished while waiting. Resume at the crossing.
    c.released=Math.min(turnAt,w.dayTime/w.dayLength);
    c.waiting=false;
    if(w.dayTime<w.dayLength)return;
  }
  if(where.returning){
    c.returning=true;
    if(where.t>0)return;
  }else if(where.t<1)return;
  return settleWagon(w,c,where.returning,false);
}

// Restore each loaded item and each buyer's reserve once. Do this at the
// committed interruption, even if a seller has disconnected. A temporary
// cancellation affects this booking only. The next departure is at dawn.
export function closeWagon(w,resting=false){
  if(w.caravan.arrived)return;
  if(resting)w.caravan.resting=true;
  return settleWagon(w,w.caravan,true,!resting);
}
function settleWagon(w,c,returning,closed){
  const source=w.market[c.route[0]],market=w.market[c.route.at(-1)];
  c.arrived=true;
  c.recalled=returning;
  if(c.recalled)source[c.key]+=c.count;
  else{
    exchangeNews(w,c);
    market[c.key]+=c.count;
    const pay=Math.min(market.coin,c.count*startingPrice(c.key));
    market.coin-=pay;source.coin+=pay;
  }
  for(const {id,price} of c.consignments){
    const seller=w.players[id];
    seller.wagonReceipt={day:w.day,key:c.key,paid:c.recalled?0:price,
      ...closed?{closed:true}:c.resting?{resting:true}:{}};
    if(c.recalled){
      market.coin+=price;seller.bag[c.key]++;
    }else{
      market[c.key]++;seller.bag.coin+=price;
      seller.stats.trade++;seller.stats.passiveTrade++;gain(seller,6,'ship');
    }
  }
  if(c.consignments.length)settleDriver(w);
  noteWagon(w);
  c.consignments=[];
  return true;
}
