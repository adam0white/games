// A hamlet spends only its own stock and crowns. A caravan physically transfers
// goods. Price differences follow shortages, production and the state of the road.
import { householdDemand } from './market-needs.js';
import { visitSpot, resolveVisit, appeal } from './errands.js';
import { matchAppointments, comparePlans, practiceConsensus, experienceTerms, newExperience, readExperience, rememberExperience } from '../hf/residents.js';
import { noteMarket, noteWagon } from './story/inquest.js';
import { CAST, benefits, cast } from './story/index.js';
import { transfer } from './orbs.js';
import { packSize, GOODS, goods, debit, funds, gain, give, skill } from './progress.js';
import { HZ } from './mechanics.js';
import { PATHS, PLACES, WORKERS, clamp, distance, roll } from './valley.js';

const DAY=86400000;
const supply={
  camp:['wood','grain'],crossing:['fish','rope'],mill:['grain','bread'],mine:['stone','iron','coal'],
  fort:['arrow','wool'],keep:['coin','glass'],hill:['wool','grain'],marsh:['herb','salve'],harbour:['fish','wood','rope'],
};
export const TRADE_SITES=Object.keys(supply);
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
export function quote(w,p,site,k,delta=0) {
  if(!Object.hasOwn(supply,site)||!goods.includes(k))return null;
  const stock=w.market[site][k]+delta,base=startingPrice(k);
  const abundance=0.72+7.5/(5+stock);
  const shortage=['grain','fish','bread','meal'].includes(k)&&w.season==='winter'?1.21:1;
  const road=w.built.bridge||site==='camp'||supply[site].includes(k)?1:1.1;
  const value=base*scarcity(site,k)*abundance*road*shortage;
  const asking=(v,discount)=>Math.min(Math.ceil(base*3),Math.max(2,Math.ceil(v*1.19)-(base>=6&&discount?1:0)));
  const ask=asking(value,p&&skill(p,'bargain'));
  // A sale increases the stock by one. Even a household with every trade
  // bonus must pay more to buy that very piece back on the next quote.
  const after=base*scarcity(site,k)*(.72+7.5/(6+stock))*road*shortage;
  const bid=Math.max(1,Math.min(asking(after,true)-1,Math.floor(value*.77)+(base>=6&&p&&skill(p,'factor')?1:0)+(p?benefits(p.story).trade:0)));
  return {buy:ask,sell:bid,stock,coin:w.market[site].coin};
}
// Orders pay for incoming supplies. Set aside net purchases made from
// this very stall today until they are sold back or a new day begins.
export const deliveryStock=(p,site,key)=>Math.max(0,p.bag[key]-(p.bought[site+'/'+key]||0));
export const LOAD_LIMIT=6;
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
export function deal(w,p,site,{key,side,price,amount=1,site:expected,day}) {
  if((amount!==1||expected!==undefined||day!==undefined)&&(site!==expected||day!==w.day))
    return 'This quote is for a different stall or day.';
  const lot=lotQuote(w,p,site,key,side,amount);
  if(!lot)return 'Check the stall, supplies and available crowns.';
  if(lot.price!==price)return 'The price changed. Read the board again.';
  const market=w.market[site],buy=side==='buy',from=buy?market:p.bag,to=buy?p.bag:market;
  const k=site+'/'+key;
  const local=Math.max(0,(p.bought[k]||0)+(buy?amount:-amount));
  if(!Number.isSafeInteger(local))return 'This trade is too large.';
  if(local)p.bought[k]=local;else delete p.bought[k];
  from.coin+=price;to.coin-=price;
  for(let i=0;i<amount;i++){
    from[key]--;to[key]++;
    noteMarket(w,site,key,buy?-1:1,'trade');
  }
  p.stats.trade+=amount;
  if(!p.tradeToday.includes(site+key)){
    p.tradeToday.push(site+key);
    gain(p,2,'trade');
  }
}
export function commission(w,p,site) {
  if(!Object.hasOwn(supply,site))return null;
  const k=wants[site],n=2+(w.day%3===0?1:0);
  const id=site+'-'+w.day;
  const reward=Math.ceil(startingPrice(k)*n*(skill(p,'caravan')?3.2:2.2));
  return {id,key:k,amount:n,reward,done:p.orders.includes(id),site};
}
export function fulfil(w,p,site,id){
  const order=commission(w,p,site);
  if(!order||order.id!==id||order.done)return 'This order is closed.';
  if((p.bag[order.key]||0)<order.amount)return 'Bring the full order.';
  if(deliveryStock(p,site,order.key)<order.amount)return 'Goods bought at this stall today don’t count. Bring supplies from elsewhere.';
  const m=w.market[site];
  if(m.coin<order.reward)return 'The order needs more backing from the market.';
  p.bag[order.key]-=order.amount;m[order.key]+=order.amount;
  m.coin-=order.reward;p.bag.coin+=order.reward;
  noteMarket(w,site,order.key,order.amount,'order');
  p.orders.push(id);p.stats.trade++;p.stats.orders++;gain(p,11,'contracts');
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
  p.bag[offer.want]-=offer.amount;
  give(seller.bag,{[offer.want]:offer.amount});
  if(offer.piece)transfer(w,offer.piece,p,seller,offer);
  else give(p.bag,{[offer.key]:offer.count});
  p.stats.trade++;seller.stats.trade++;seller.stats.passiveTrade=(seller.stats.passiveTrade||0)+1;
  w.offers=w.offers.filter(o=>o.id!==id);
}

const climate = (w,site) => {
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
  return visitSpot(w,id);
}
function experience(w,id,event){
  const r=w.residents[id];
  r.life=rememberExperience(r.life,residentTime(w),id+'-'+(++w.serial),event);
}
export function encounter(w,p,id,help,control=0,repaired=0) {
  experience(w,id,{kind:'encounter',other:p.id,help,control,repaired});
}
const actionLabel={haul:'Hauling timber',fish:'Mending nets',mill:'Grinding barley',smelt:'Working the furnace',
  fletch:'Binding feathers',trade:'Receiving cargo',shear:'Shearing sheep',gather:'Drying herbs',rest:'Resting',seek:'Fetching provisions'};
export function response(w,p,id) {
  if(!Object.hasOwn(roster,id))return null;
  const r=w.residents[id],at=residentTime(w),state=readExperience(r.life,at);
  const [product,need,job,label]=roster[id];
  const place=WORKERS.find(c=>c.id===id).site;
  const terms=experienceTerms(state,{actionId:job,target:p.id,effort:.65,focus:.42,risk:w.flood});
  const grievance=state.encounters.find(e=>e.other===p.id);
  const met=r.grants.includes(p.id);
  // An explicit cue to a known person changes whether they will take a second job.
  const custom=practiceConsensus(state,'share');
  const news=custom.standing==='shared'?(custom.forCount?'The other houses are lending too.':'The other houses are holding their stock.'):
    custom.standing==='contested'?'Some houses lend. Others need every sack.':'';
  const trip=r.task==='seek'?(r.pickup?'We brought '+GOODS[need].name.toLowerCase()+' back from '+PLACES[r.pickup].name+'.':'No stall could spare the '+GOODS[need].name.toLowerCase()+'.'):'';
  const word=[trip,news].filter(Boolean).join(' ');
  const marginFull=.05+.13*custom.support+terms.rapport+terms.load+terms.skill+terms.caution-.24*state.strain-(w.market[place][need]<4?.1:0);
  // A regular helper can collect a single spare unit from the yard. Nobody
  // takes a second shift or a river crossing to hand over goods already here.
  const stock=w.market[place][product];
  const regular=(grievance?.goodwill||0)>=1/3;
  let margin=marginFull;
  if(regular&&stock>6&&w.market[place][need]>=4&&marginFull<.075){
    const yard=experienceTerms(state,{actionId:job,target:p.id,effort:.1,focus:.08});
    margin=Math.max(margin,.05+.04*custom.support+yard.rapport+yard.load+yard.skill-.08*state.strain);
  }
  const available=stock>0;
  const reserve=w.season==='winter'?4:3;
  const pressed=(grievance?.pressure||0)>.4;
  const agrees=!met&&stock>reserve&&!pressed&&r.task!=='rest'&&margin>=.075;
  const units=agrees?Math.min(stock-reserve,marginFull>=.075?2:1):0;
  const voice=cast(p.story).find(n=>n.id===id);
  const reason=met?'We’ve already settled up today.':r.task==='rest'?'I’m done for today. Try me after dawn.':
    pressed?'I asked you to stop. Give me a day.':
    !available?'The last of our '+GOODS[product].name.toLowerCase()+' is gone. Try after dawn.':
    stock<=reserve?'I need the last '+stock+' for the house. Try after dawn.':
    agrees&&units===1&&regular?'You’ve helped here before. Take one '+GOODS[product].name.toLowerCase()+' from the yard.':
    agrees?'I can spare a little before I head out.':
    p.helped.includes(id)?'You’ve helped us today. Thank you. I still need what’s left for my own people.':
    'Help me with the '+GOODS[need].name.toLowerCase()+' first. I have my own people to feed.';
  return {name:voice.name,id,site:place,need,product,label,word,agrees,units,met,available,reason,task:actionLabel[r.task],margin,
    favoured:(grievance?.goodwill||0)>.05,
    strain:state.strain>.48?'Spent':state.strain>.21?'Tired':'Steady',
    concern:grievance?.grievance>.35?'Wary of you':state.vigilance>.53?'Watching the river':state.isolation>.46?'Missing company':'At ease'};
}
export function requestHelp(w,p,id,method){
  const q=response(w,p,id),r=w.residents[id];
  if(!q||q.met)return {error:'One favour a day.'};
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
    gain(p,4,'care');p.stats.rescue++;
    return {message:q.name+' accepts the '+GOODS[q.need].name.toLowerCase()+'. '+response(w,p,id).reason};
  }
  if(method!=='ask')return {error:'Choose how to help.'};
  if(!q.available)return {error:'The last lot has gone to market.'};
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
  return {message:q.name+' shares '+units+' '+GOODS[q.product].name.toLowerCase()+'.'};
}

function planWork(w,c) {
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
  const chosen=route.selected?.steps[0]?.id||'rest';
  r.task=chosen;
  r.contribution=0;
  if(chosen===job){
    m[need]--;
    const units=2+Number(w.built.bridge>0);
    m[product]+=units;r.contribution=units;
    experience(w,c.id,{kind:'practice',action:job,outcome:1,difficulty:.6,danger:w.flood});
  }
  r.pickup=null;
  experience(w,c.id,{kind:'conditions',conditions:{...climate(w,c.site),workload:chosen==='rest'?.04:.58}});
  r.grants=[];r.pressed=[];
}
// Collection happens after production so the first entry in the roster has no
// first claim. A market hosts a single pickup. Each side may leave a name out.
export function collectSupplies(w){
  const seeking=CAST.filter(c=>w.residents[c.id].task==='seek'&&!w.market[c.site][roster[c.id][1]]);
  if(!seeking.length)return [];
  const hosts=TRADE_SITES.map(site=>({site,worker:CAST.find(c=>c.site===site)}))
    .filter(h=>!h.worker||!['rest','seek'].includes(w.residents[h.worker.id].task));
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
      const grain=Math.min(m.grain,2),wood=Math.min(m.wood,1);
      m.grain-=grain;m.wood-=wood;
      noteMarket(w,site,'grain',-grain,'storm');noteMarket(w,site,'wood',-wood,'storm');
    }
    // External commerce at the quay supplies a bounded float.
    if(m.coin<650)m.coin=Math.min(650,m.coin+12);
  }
  if(w.halls.mine.rescued&&w.market.mine.iron<48)w.market.mine.iron++;
  if(w.halls.ruins.rescued&&w.market.crossing.rope<48)w.market.crossing.rope++;
  for(const c of CAST)planWork(w,c);
  collectSupplies(w);
  for(const o of [...w.offers])if(o.until<=w.day)cancelOffer(w,w.players[o.owner],o.id);
  if(w.built.granary)w.stores.grain=Math.min(16,w.stores.grain+w.built.granary*2);
  w.caravan=newCaravan(w);noteWagon(w);
}
// One surveyed pair of routes, independent of terrain tessellation. Cargo moves
// at a constant speed over the length of each trip. A bridge saves the detour
// to King's Ford. A hired return trip uses the same road in reverse.
const routes=new Map();
function road(ids){
  const key=ids.join('>');
  if(routes.has(key))return routes.get(key);
  const legs=[];
  let length=0,ford=0;
  for(let i=1;i<ids.length;i++){
    const from=PLACES[ids[i-1]],to=PLACES[ids[i]];
    const way=PATHS.find(a=>a.includes(from)&&a.includes(to));
    let j=way.indexOf(from);
    const k=way.indexOf(to),step=k>j?1:-1;
    while(j!==k){
      const a=way[j],b=way[j+step],meters=distance(a,b);
      legs.push({a,b,from:from.id,to:to.id,meters,at:length});
      j+=step;length+=meters;
      if(b.id==='falls')ford=length;
    }
  }
  const track={legs,length,ford:ford/length};
  routes.set(key,track);
  return track;
}
export function newCaravan(w){
  const west=w.day%2===1;
  const route=['hill','camp','crossing',...(w.built.bridge?[]:['falls','fort']),'mill'];
  if(!west)route.reverse();
  const key=west?'wool':'grain',from=w.market[route[0]],count=Math.min(5,from[key]);
  from[key]-=count;
  return {route,key,count,arrived:false,rigged:false,recalled:false,consignments:[]};
}
// At 01:00 the driver must turn for home. Even on the longer approach the
// horse can cover the remaining ground by dawn at under 3 m/s.
const turnAt=17/24,finishAt=.98;
export function caravanAt(w){
  const c=w.caravan,track=road(c.route),time=w.dayTime/w.dayLength;
  const usual=clamp((time-.065)/(track.ford?.815:.52),0,1);
  // Floodwater strands an unrigged wagon at the ford. A rope from any
  // traveller frees it. If it misses the last crossing, the owner recalls it.
  const high=track.ford&&w.weather==='storm'&&!w.built.levee&&!c.rigged&&c.released===undefined;
  const returning=!!(c.returning||(high||c.waiting&&c.released===undefined)&&time>=turnAt);
  const stranded=!!high&&!returning&&usual>=track.ford;
  const restart=returning?turnAt:c.released;
  const after=returning?-track.ford:1-track.ford;
  let t=stranded||c.waiting?track.ford:usual;
  if(restart!==undefined){
    t=track.ford+clamp((time-restart)/(finishAt-restart),0,1)*after;
  }
  const leg=track.legs.find(d=>d.at+d.meters>=t*track.length)||track.legs.at(-1);
  const {a,b}=leg,u=clamp((t*track.length-leg.at)/leg.meters,0,1);
  return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,angle:Math.atan2(b.x-a.x,b.z-a.z)+(returning?Math.PI:0),
    speed:t<=0||t>=1||stranded?0:track.length/(w.dayLength/HZ)*
      (restart===undefined?1/(track.ford?.815:.52):Math.abs(after)/(finishAt-restart)),
    travel:(returning?track.ford*2-t:t)*track.length,t,to:returning?leg.from:leg.to,stranded,returning};
}
export function freightQuote(w,p){
  const c=w.caravan;
  if(c.arrived)return null;
  const pos=caravanAt(w);
  if(distance(pos,p)>5||pos.returning||pos.t>=1)return null;
  if(pos.stranded)return {id:w.day,method:'rig',label:'Free the wagon · 1 rope'};
  if(c.consignments.some(o=>o.id===p.id))return null;
  const price=Math.ceil(startingPrice(c.key)*(skill(p,'caravan')?2.5:1.75));
  return {id:w.day,method:'ship',key:c.key,price,label:'Send 1 '+GOODS[c.key].name.toLowerCase()+' · '+price+' crowns on delivery'};
}
export function freight(w,p,a){
  const job=freightQuote(w,p),c=w.caravan;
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
  const source=w.market[c.route[0]],market=w.market[c.route.at(-1)];
  c.arrived=true;
  c.recalled=where.returning;
  if(c.recalled)source[c.key]+=c.count;
  else{
    exchangeNews(w,c);
    market[c.key]+=c.count;
    const pay=Math.min(market.coin,c.count*startingPrice(c.key));
    market.coin-=pay;source.coin+=pay;
  }
  for(const {id,price} of c.consignments){
    const seller=w.players[id];
    if(c.recalled){
      market.coin+=price;seller.bag[c.key]++;
    }else{
      market[c.key]++;seller.bag.coin+=price;
      seller.stats.trade++;seller.stats.passiveTrade++;gain(seller,6,'ship');
    }
  }
  noteWagon(w);
  c.consignments=[];
  return true;
}
