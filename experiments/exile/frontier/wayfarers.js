// Six independent workshops on the road. Goods and payment change hands
// at each end of the trip. The path and price at purchase stay in the save.
// Both clients and the authority sample that path from the same clock.
import { host, stateChanged } from '../hf/roles.js';
import { GUILDS, TRADES, workshopName } from './guilds.js';
import { PLACES, distance, blocked, depth, ground, bank, roll, clamp } from './valley.js';
import { GOODS, goods, RECIPES, gain } from './progress.js';
import { TRADE_SITES, quote } from './economy.js';
import { recordPurchase } from './purchases.js';
import { learningRules } from './rules.js';
import { HZ, event, pass, fail } from './mechanics.js';
import { itinerary } from './roadbook.js';
import { noteMarket } from './story/inquest.js';
import { advise, applyAdvice, roadWords, validAdvice } from './story/workshops.js';
import { canForage, clearWalk, fieldTrip, pickField, fieldSchedule, validFieldLot, validFieldRoute } from './fieldwork.js';
import { arrivalTick, clearPast, clockAt, departureTick, doorstep, openDeparture, roadTime, validCalendar, workTime } from './workdays.js';
import { bookedDay, pauseRoad, roadTick, stopped, validPause } from './road-pauses.js';
import { roadDuration, stops, validStops } from './road-stops.js';
import { rememberRoad, workshopLife, roadEffort, willing, validRoadMemory } from './workshop-life.js';
import { DAILY_RECEIPTS } from './market-needs.js';
import { repairWorkshop, validRepair } from './workshop-costs.js';
import { takeDispatch, postDispatch } from './dispatch.js';
import { deliverBell } from './marsh-bell.js';
import { mealRequests, provisions, validDelivery } from './relief-trade.js';

const limit=3,stallLimit=48,startingPurse=54,bed=2;
const site=(id)=>typeof id==='string'&&TRADE_SITES.includes(id);
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const guild=key=>typeof key==='string'&&Object.hasOwn(GUILDS,key);
const loadable=(m,k)=>Math.min(limit,Math.max(0,m[k]-6));
const daysStart=w=>(w.day-1)*w.dayLength;
const find=(w,id)=>w.carriers.find(q=>q.trade===id);
import { gone, unavailable } from './absence.js';
export const marker=id=>'carrier-'+id;
export function wayfarer(seed,id){
  const g=GUILDS[id];
  const name=workshopName(seed,id);
  return {id:marker(id),seed:String(seed)+'-'+id,trade:id,name,age:24+Math.floor(roll(seed,id,'age')*35),
    sex:g.sex,color:g.color,role:'Wayfarer',traveller:true};
}
export function travellingWorkshops(){
  return TRADES.map(trade=>({trade,site:GUILDS[trade].site,coin:startingPurse,key:null,count:0,cost:0,
    from:null,trips:0,sales:0,earnings:0,missed:0,meal:null,day:0,trip:null,receipt:null}));
}

// Each workshop uses a different place beside the stall. Walking companions
// should still have space when several finish at the same town.
function standing(w,c,id){
  const place=PLACES[id],turn=TRADES.indexOf(c.trade)*Math.PI/3;
  for(const r of [2.8,1.6,1]){
    const x=place.x+Math.cos(turn)*r,z=place.z+Math.sin(turn)*r;
    if(!blocked(w,x,z,.48)&&depth(w,x,z)<.35)return {x,z};
  }
  return {x:place.x,z:place.z};
}
function route(w,c,to){
  const path=itinerary(w,PLACES[c.site],to);
  if(!path||path.water?.swim)return null;
  const points=path.points.map(p=>({x:p.x,z:p.z}));
  points.unshift(standing(w,c,c.site));
  points.push(standing(w,c,to));
  let meters=0;
  for(let i=0;i<points.length;i++){
    if(i)meters+=distance(points[i-1],points[i]);
    points[i].at=meters;
  }
  return {to,points,meters};
}
const foods=['grain','fish','bread','meal'];
export function mealQuote(w,c){
  const store=w.market[c.site];
  // A stall can spare one from a stack of three, or from five mixed
  // portions. A hungry carrier still slows down and takes a smaller load.
  const mixed=store.grain+store.fish+store.bread+store.meal;
  const choices=foods.filter(k=>store[k]>2||mixed>4&&store[k])
    .map(key=>({key,price:quote(w,null,c.site,key).buy})).sort((a,b)=>a.price-b.price);
  return choices[0];
}
function eat(w,c){
  const store=w.market[c.site],food=mealQuote(w,c);
  c.meal=null;
  if(!food||food.price>c.coin)return;
  c.coin-=food.price;store.coin+=food.price;store[food.key]--;c.meal=food.key;
  noteMarket(w,c.site,food.key,-1,'trade');
}
// A thin till might not cover another offer by arrival. Compare the
// posted balance with the bid plus one two-portion order per workshop.
// This is the seller's estimate only. A real bid never gets discounted.
const exposure=TRADES.length*2*DAILY_RECEIPTS;
const capacity=(stock,c,k)=>Math.min(loadable(stock,k),c.meal?limit:2);
// Each total buys the next whole lot from this stall. No destination bid.
export function localLotPrices(w,c,k){
  const n=capacity(w.market[c.site],c,k),prices=[];
  let spent=0;
  for(let j=0;j<n;j++){
    spent+=quote(w,null,c.site,k,-j).buy;
    if(spent>c.coin)break;
    prices.push(spent);
  }
  return prices;
}
function cargo(w,c,to,k,ahead){
  const stock=w.market[c.site];
  // A full yard can still quote a high price. Use the same unloading limit
  // as settlement, even when rerouting a lot that failed to sell yesterday.
  const available=c.count||capacity(stock,c,k);
  const n=Math.min(available,stallLimit-w.market[to][k]-ahead);
  let spent=0,income=0,best=null;
  for(let j=0;j<n;j++){
    spent+=c.count?c.cost:quote(w,null,c.site,k,-j).buy;
    income+=quote(w,null,to,k,j+ahead).sell;
    if(!c.count&&spent>c.coin||income>w.market[to].coin)break;
    const gain=income*Math.min(1,w.market[to].coin/(income+exposure))-spent;
    if(!best||gain>best.gain)best={key:k,units:j+1,spent,gain};
  }
  return best;
}
// Only count earlier departures announced at this loading bay. A shared
// arrival second settles in roster order, just as it does in moveCarriers.
const order=(c,end)=>Math.ceil(end/HZ)*TRADES.length+TRADES.indexOf(c.trade);
function plan(w,c,life,all=false){
  const effortFactor=all?1:roadEffort(life);
  const specialty=GUILDS[c.trade].specialty;
  const products=c.count?[c.key]:goods.filter(k=>loadable(w.market[c.site],k));
  const kitchens=c.count?[]:mealRequests(w,true);
  const candidates=[];
  let standby;
  for(const to of TRADE_SITES){
    if(c.site===to)continue;
    const line=route(w,c,to);
    if(!line)continue;
    const when=timetable(w,c,line.meters);
    if(c.holds&&workTime(w,c,when.depart,arrivalTick(when)-when.depart,daysStart(w)+w.dayLength).next!==when.depart)continue;
    const effort=line.meters*(c.meal?.004:.009)*(w.weather==='storm'?1.6:1)*effortFactor;
    const place=order(c,when.end);
    const ahead=w.carriers.filter(a=>a.site===c.site&&a.trip?.to===to&&!a.trip.hire?.bell&&a.count&&a.trip.stoppedAt===undefined&&order(a,a.trip.end)<place);
    let best=null,score=-Infinity;
    for(const k of products){
      const incoming=ahead.reduce((sum,a)=>sum+(a.key===k?a.count:0),0);
      const lot=cargo(w,c,to,k,incoming);
      if(!lot||(!c.count&&lot.gain<=0))continue;
      const preference=lot.gain+(k===specialty?2:0)-effort;
      if(preference>score){best=lot;score=preference;}
    }
    if(kitchens.includes(to)){
      const job=provisions(w,c.site,to,c.meal?limit:2);
      if(job&&job.fee-effort>score&&Number.isSafeInteger(c.coin+job.fee)&&
        (all||willing(w,c,life,to,job,when,effort,score))){
        if(job.bell)standby={line,best:job,value:job.fee-effort+roll(w.seed,c.trade,w.day,to)*.27};
        else {best=job;score=job.fee-effort;}
      }
    }
    // Seek another bid after a failed sale. Without a load or working
    // capital, look for a stall that could supply one of the requests.
    if(!best&&c.count)continue;
    const supplier=!best&&kitchens.some(site=>provisions(w,to,site,2));
    const fallback=(supplier?-1:-6+Math.min(4,w.market[to][specialty]/5))-effort;
    const value=(best?score:fallback)+roll(w.seed,c.trade,w.day,to)*.27;
    candidates.push({line,best,value});
  }
  // Leave an advance order to another workshop if a hungry kitchen
  // made this one a job it would take over the usual work on that road.
  if(standby&&!candidates.some(q=>q.best?.fee))candidates.push(standby);
  candidates.sort((a,b)=>b.value-a.value);
  return all?candidates:candidates[0];
}
function purchase(w,c,lot,to){
  const m=w.market[c.site];
  c.from=c.site;c.count=lot.units;c.key=lot.key;c.cost=Math.ceil(lot.spent/lot.units);
  m.coin+=lot.spent;
  if(lot.fee){
    w.market[to].coin-=lot.spent+lot.fee;
    c.coin+=lot.fee;c.earnings+=lot.fee;
  }else{
    c.coin-=lot.spent;c.earnings-=lot.spent;
  }
  for(let i=0;i<lot.units;i++){
    m[c.key]--;
    noteMarket(w,c.site,c.key,-1,'trade');
  }
}
function timetable(w,c,meters,forage=false){
  const depart=departureTick(w,c);
  const pace=(c.meal?2.22:1.82)+roll(w.seed,c.trade,'pace')*.48;
  const ticks=Math.ceil(meters*HZ/pace);
  const end=Math.min(daysStart(w)+w.dayLength-HZ*8,depart+(forage?ticks:roadDuration(w,ticks)));
  return {depart,end};
}
export function openRoads(w){
  // Rotate priority at the loading bays. The next person sees the real
  // balance after the previous one. Never reroll a day on reconnect.
  const roster=w.carriers;
  for(let i=0;i<roster.length;i++){
    const c=roster[(i+w.day-1)%roster.length];
    if(c.day===w.day)continue;
    c.day=w.day;
    if(host(w)?.workshops){
      if(c.trip?.closed||c.trip?.delay&&c.trip.stoppedAt===undefined)holdRoad(w,c,w.tick,false);
      if(!c.trip)c.meal=null;
      else for(const p of Object.values(w.players))if(p.trek?.trade===c.trade){
        p.trek.day=w.day;p.trek.near=false;
      }
      clearPast(w,c);
      if(!c.receipt)delete c.roadDays;
      continue;
    }
    if(w.day===1)c.meal='home';
    else eat(w,c);
    clearPast(w,c);
    if(!c.receipt)delete c.roadDays;
    const life=workshopLife(w,c),proposal=plan(w,c,life);
    if(canForage(w,c)){
      const trip=fieldTrip(w,c,standing(w,c,c.site),proposal,timetable,stallLimit,life);
      if(trip){c.trip=trip;continue;}
    }
    if(!proposal)continue;
    const {line,best}=proposal;
    if(best&&!c.count)purchase(w,c,best,line.to);
    c.trip={...line,...timetable(w,c,line.meters)};
    if(best?.fee)c.trip.hire={price:best.spent,fee:best.fee};
    if(best?.bell)c.trip.hire.bell=true;
  }
}

// The full actor host scores the public offers. Both paths use this
// module for the actual meal, purchase, walking route and settlement.
export { plan, purchase, standing, eat, timetable, stallLimit };

function routePoint(points,meters,gathering=false){
  let i=gathering?points.length>>1:1;
  while(!gathering&&i<points.length-1&&points[i].at<=meters)i++;
  const a=points[i-1],b=points[i],u=(meters-a.at)/Math.max(.0001,b.at-a.at);
  return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,yaw:Math.atan2(b.x-a.x,a.z-b.z)};
}

// A halfway break can land in the middle of a ford. Move that rest to
// the nearest dry bank on the same road. Use only fixed terrain and the
// posted route, so changing water or reopening a save cannot move anyone.
// Keep both adjoining walks within the lesson's four metres per second.
const paths=new WeakMap();
function restPath(w,t){
  const {seed,dayLength}=w;
  const cached=paths.get(t);
  if(cached?.seed===seed&&cached.dayLength===dayLength&&cached.depart===t.depart)return cached.path;
  const path=stops(t,w);
  const walking=t.end-t.depart-path.reduce((sum,s)=>sum+s.until-s.from,0);
  let spent=0;
  for(const s of path){
    s.meters=t.meters*((s.from-t.depart-spent)/walking);
    spent+=s.until-s.from;
  }
  path.push({from:t.end,until:t.end,meters:t.meters});
  let prior={until:t.depart,meters:0};
  for(let i=0;i<path.length-1;i++){
    const s=path[i],next=path[i+1],start=s.meters;
    const {x,z}=routePoint(t.points,start);
    if(bank(x,z,seed)<2.4&&Math.abs(z)>2){
      const lo=Math.max(prior.meters,next.meters-4*(next.from-s.until)/HZ);
      const hi=Math.min(next.meters,prior.meters+4*(s.from-prior.until)/HZ);
      let best=ground(x,z,seed);
      for(let d=.25;d<=14&&best<.95;d+=.25)for(const at of [start-d,start+d]){
        if(at<lo||at>hi)continue;
        const q=routePoint(t.points,at),h=ground(q.x,q.z,seed);
        if(h>best){best=h;s.meters=at;}
        if(best>=.95)break;
      }
    }
    prior=s;
  }
  paths.set(t,{seed,dayLength,path,depart:t.depart});
  return path;
}

export function carrierSpot(w,c,now=w.tick){
  const trip=c.trip;
  if(!trip)return {...standing(w,c,c.site),speed:0,yaw:Math.PI,meters:0};
  if(!stopped(trip,now))return walkSpot(w,trip,now);
  return {...walkSpot(w,trip,roadTick(trip,now)),speed:0,stopped:true,gathering:false};
}
function walkSpot(w,trip,now){
  const {points,depart,end,meters}=trip;
  if(trip.rests){
    let from=depart,prior=0;
    for(const stop of restPath(w,trip)){
      if(now<stop.from){
        const rate=(stop.meters-prior)/(stop.from-from);
        const progress=prior+rate*Math.max(0,now-from);
        return {...routePoint(points,progress),speed:now<depart?0:rate*HZ,meters:progress};
      }
      if(now<stop.until)return {...routePoint(points,stop.meters),speed:0,resting:stop.until,meters:stop.meters};
      from=stop.until;prior=stop.meters;
    }
    return {...routePoint(points,meters),speed:0,meters};
  }
  const f=trip.forage;
  const gathering=!!f&&now>=f.at&&now<f.finish;
  const pause=f?f.finish-f.at:0;
  const walked=now-depart-(f?clamp(now-f.at,0,pause):0);
  const progress=clamp(walked/(end-depart-pause),0,1)*meters;
  return {...routePoint(points,progress,gathering),
    speed:!gathering&&now>=depart&&now<end?meters*HZ/(end-depart-pause):0,meters:progress,gathering};
}
// A flood can close a ford during a delay. Test only the path ahead.
// Keep the traveller, pack and fee still until the road is passable.
export function holdRoad(w,c,at,paused){
  const t=c.trip;
  if(!t||t.late||t.stoppedAt===undefined&&at>=t.end)return;
  const {stoppedAt,closed}=t;
  delete t.closed;
  if(!paused){
    let previous=carrierSpot(w,c,at);
    const walked=previous.meters;
    for(const point of t.points)if(point.at>walked){
      if(!clearWalk(w,previous,point,t.forage ? .35 : .84)){
        t.closed=true;
        break;
      }
      previous=point;
    }
  }
  // Even a pause between two one-second lesson samples interrupts
  // that span. Keep the distance already learned.
  if((paused||t.closed)&&t.stoppedAt===undefined)for(const p of Object.values(w.players)){
    if(p.trek?.trade===c.trade)p.trek.near=false;
  }
  const ready=!paused&&!t.closed&&t.stoppedAt!==undefined?host(w)?.readyAt?.(c.trade):0;
  pauseRoad(c,Math.max(at,ready||0),paused||t.closed,w);
  if(t.stoppedAt!==stoppedAt||t.closed!==closed)stateChanged(w);
}
const retryAt=trip=>doorstep(trip)+4*HZ;
function settle(w,c){
  stateChanged(w);
  const trip=c.trip,{hire,forage}=trip;
  // Give a tired carrier one short break at the door. Keep the actual
  // goods on the carrier, and leave the buyer's cash and bid unreserved.
  // A prepaid kitchen owns its order and can collect the load itself.
  const unavailable=c.count>0&&host(w)?.arriving?.(c.trade)===false;
  if(unavailable&&!trip.late&&retryAt(trip)<daysStart(w)+w.dayLength){
    trip.late=retryAt(trip);
    if(validCalendar(w,c,marker(c.trade)))return;
    delete trip.late;
  }
  if(trip.dispatch&&!unavailable)postDispatch(w,c);
  c.site=c.trip.to;c.trips++;c.trip=null;
  const shop=w.market[c.site],key=c.key;
  let units=0,earned=0;
  while(c.count>0&&(!unavailable||hire)){
    // A kitchen paid both the supplier and the carrier at dawn. Only
    // independent sellers need a bid and enough cash on arrival.
    if(!hire){
      const bid=quote(w,null,c.site,key).sell;
      if(shop.coin<bid||shop[key]>=stallLimit)break;
      // Give a failed lot one further journey before accepting a loss.
      if(bid<c.cost&&c.missed<1)break;
      c.sales++;earned+=bid;
      c.coin+=bid;shop.coin-=bid;
    }
    c.count--;units++;
    if(!hire?.bell){
      shop[key]++;
      noteMarket(w,c.site,key,1,'trade');
    }
  }
  c.earnings+=earned;
  c.receipt={day:w.day,site:c.site,key,units,earned:hire?.fee??earned};
  if(unavailable)c.receipt.handoff=hire?'collected':'missed';
  else if(trip.late)c.receipt.handoff='late';
  if(hire)c.receipt.hire={from:c.from,price:hire.price};
  if(hire&&bookedDay(trip,w)<w.day)c.receipt.hire.ordered=bookedDay(trip,w);
  if(hire?.bell){
    c.receipt.hire.bell=true;
    deliverBell(w,c);
  }
  if(forage){
    const {node,key,found,ate}=forage;
    c.receipt.forage={node,key,found,ate};
    if(forage.found&&c.gathered.day<w.day)c.receipt.forage.picked=c.gathered.day;
    if(forage.reason)c.receipt.forage.reason=forage.reason;
    if(forage.forFood)c.receipt.forage.forFood=true;
  }
  // A carrier with more than two starting purses rents a dry bed on a
  // paid stop. Like breakfast, it comes out of cash after trade earnings.
  if(!unavailable&&units&&c.coin>2*startingPurse&&Number.isSafeInteger(shop.coin+bed)){
    c.coin-=bed;shop.coin+=bed;c.receipt.lodging=bed;
  }
  if(!unavailable)repairWorkshop(w,c,2*startingPurse);
  rememberRoad(w,c,trip);
  if(c.meal==='home'&&w.day>1)c.meal=null;
  if(c.count)c.missed++;
  else {c.missed=0;c.key=null;c.cost=0;c.from=null;delete c.gathered;}
}
function credit(w,c,p,closing){
  const lesson=p.trek;
  if(lesson?.trade!==c.trade)return;
  const q=carrierSpot(w,c);
  const close=p.online&&p.health>0&&!unavailable(w,marker(c.trade))&&distance(q,p)<=12;
  if(!closing&&close&&lesson.near&&lesson.day===w.day){
    const meters=Math.max(0,q.meters-lesson.at);
    const before=lesson.walked;
    // Do not give a whole day's credit for skipping to the next sunrise.
    lesson.walked+=Math.min(meters,4);
    if(w.tick<c.trip.end){
      const words=roadWords(w,p,c,before);
      if(words)event(w,'lesson',p,wayfarer(w.seed,c.trade).name+' · “'+words+'”',p.id);
    }
  }
  lesson.at=q.meters;lesson.near=close;
  if(w.tick<c.trip.end)return;
  const success=!closing&&close&&lesson.day===w.day&&lesson.walked>=lesson.needed;
  const who=wayfarer(w.seed,c.trade),school=GUILDS[c.trade];
  p.trek=null;
  if(success){
    p.patterns[c.trade]={name:who.name,day:w.day,site:c.trip.to,meters:Math.floor(lesson.walked)};
    gain(p,22,'apprentice');
    const practice=applyAdvice(p,c.trade);
    event(w,'lesson',p,who.name+' taught you the '+RECIPES[school.pattern].name.toLowerCase()+'.'+practice+' Open Craft to make it.',p.id);
  }else event(w,'lesson',p,who.name+' reached '+PLACES[c.trip.to].name+'. Meet again to try another walk.',p.id);
}
export function moveCarriers(w,closing=false){
  if(!closing&&w.tick%HZ!==0)return;
  for(const c of w.carriers){
    if(c.trip?.closed||c.trip?.delay&&c.trip.stoppedAt===undefined)holdRoad(w,c,w.tick,false);
    if(!c.trip||w.tick<c.trip.depart||c.trip.stoppedAt!==undefined)continue;
    for(const p of Object.values(w.players))if(p.trek)credit(w,c,p,closing);
    if(w.tick<c.trip.resume)continue;
    if(w.tick===c.trip.depart&&w.lived===1&&c.count&&!c.trip.forage&&!c.trip.dispatch&&w.tech.includes('ledger'))takeDispatch(w,c);
    if(c.trip.forage)pickField(w,c);
    if(w.tick>=arrivalTick(c.trip))settle(w,c);
  }
}
export const workshopAsleep=(w,trade)=>w.sleeping?.includes(trade)??host(w)?.sleeping?.(trade)??false;
// A booked seller knows what this lot cost. A gathered lot has no
// purchase receipt, so use the usual price of the goods instead.
// No news from the destination can reprice a conversation on the road.
function packPrice(w,c){
  if(w.lived===1&&c.trip){
    const basis=c.cost||GOODS[c.key].price;
    return basis+Math.ceil(basis/4);
  }
  // Once at a stall, a seller can compare with the bid on that board.
  // Earlier households keep their recorded destination bids.
  return Math.max(c.cost+1,quote(w,null,c.trip?.to||c.site,c.key).sell+1);
}
export function schedule(w,c,p){
  const at=carrierSpot(w,c);
  const who=wayfarer(w.seed,c.trade);
  if(gone(w,who.id))return {who,at,status:'Workshop closed',closed:true,close:false,price:0,canLearn:false};
  const meters=c.trip?Math.max(0,c.trip.meters-at.meters):0;
  const lesson=p.trek?.trade===c.trade?p.trek:null;
  const next=c.trip?.to||c.site;
  const waiting=c.trip&&w.tick<c.trip.depart;
  const forage=fieldSchedule(w,c.trip);
  const crop=forage&&GOODS[forage.key].name.toLowerCase();
  const paused=unavailable(w,who.id)||c.trip?.stoppedAt!==undefined&&!c.trip.closed;
  const sleeping=workshopAsleep(w,c.trade),wake=w.workshopWake?.[c.trade];
  const late=c.trip?.late,mending=w.mending===c.trade,open=mending?0:openDeparture(w,c);
  const status=paused?'Resting · try again later':c.trip?.closed?'Road blocked · arrival unknown':
    at.stopped?'Setting off again at '+roadTime(w,c.trip.resume):late?'At '+PLACES[next].name+' · handover delayed until '+clockAt(w,late):
    sleeping?(at.resting?'Sleeping by the road':'Sleeping at '+PLACES[c.site].name)+(wake?' · try around '+clockAt(w,wake):''):
    at.resting?'Resting on the road to '+PLACES[next].name+' until '+roadTime(w,at.resting):
    mending?'Filling a wagon rut at Greywood':
    open?'At '+PLACES[next].name+' · possible departure by '+clockAt(w,open):
    forage?.state==='waiting'?'Leaves for '+crop+' in '+Math.ceil((c.trip.depart-w.tick)/HZ)+' s':
    forage?.state==='out'?'Walking out to gather '+crop:
    forage?.state==='gathering'?'Gathering '+crop:
    forage?'Returning to '+PLACES[next].name+(forage.state==='missed'?' empty-handed':' with '+crop):
    waiting?'Leaves '+PLACES[c.site].name+' in '+Math.ceil((c.trip.depart-w.tick)/HZ)+' s':
    c.trip?'Walking to '+PLACES[next].name:'Staying at '+PLACES[next].name;
  const hire=c.trip?.hire??null;
  const price=!late&&!paused&&!sleeping&&c.count&&!hire&&!forage?packPrice(w,c):0;
  const close=distance(p,at)<=6;
  const need=Math.ceil(meters*.64);
  return {who,at,next,status,lesson,meters,waiting,price,close,need,hire,forage,sleeping,late,open,paused,
    canLearn:!c.trip?.closed&&!paused&&!sleeping&&!p.patterns[c.trade]&&!p.trek&&meters>=28};
}
export function joinRoad(w,p,a){
  const c=find(w,a.id);
  if(!c||gone(w,marker(c.trade)))return fail('That workshop has left the road.');
  if(a.action==='leave'){
    if(p.trek?.trade!==c.trade)return fail('No walk to leave.');
    p.trek=null;return pass('You part company. You can walk again another day.');
  }
  if(a.day!==w.day)return fail('The route changed at dawn.');
  const q=schedule(w,c,p);
  if(!q.close)return fail('Move within six metres to speak.');
  if(q.paused)return fail('They’re resting. Try again later.');
  if(q.late)return fail('Wait for the handover at '+clockAt(w,q.late)+'.');
  if(q.sleeping)return fail('Wait until the traveller wakes.');
  if(a.action==='answer')return advise(w,p,c,a.reply);
  if(a.action==='learn'){
    if(!q.canLearn)return fail('Choose an unlearned trade with at least 28 m of road left.');
    p.trek={trade:c.trade,day:w.day,at:q.at.meters,walked:0,needed:q.need,near:true};
    return pass('Stay within 12 m for '+q.need+' m. Be there when '+q.who.name+' arrives.');
  }
  if(q.forage)return fail('Wait until the workshop returns to the stall.');
  if(q.hire)return fail('The destination stall has already paid for this food.');
  // The trader may have replaced yesterday's lot with the same goods,
  // price and count since this buyer opened the conversation.
  if(a.action!=='buy'||!c.count||a.key!==c.key||a.price!==q.price||a.left!==c.count||
    host(w)?.workshops&&a.sales!==c.sales)
    return fail('That lot changed. Read the offer again.');
  if(p.bag.coin<q.price)return fail('You need '+q.price+' crowns.');
  const key=c.key,before=c.coin;
  if(!recordPurchase(p,key,1,q.price))return fail('This trade is too large.');
  p.bag.coin-=q.price;c.coin+=q.price;c.earnings+=q.price;
  p.bag[key]++;c.count--;c.sales++;
  host(w)?.sold?.(c,key,q.price);
  if(!c.count){c.key=null;c.from=null;c.cost=0;c.missed=0;delete c.gathered;}
  p.stats.trade++;gain(p,1,'trade');
  const bought='Bought one '+GOODS[key].name.toLowerCase(),r=c.receipt;
  // A forager can afford a meal now. They still choose and pay for it later.
  if(learningRules(w)&&!c.trip&&!c.meal&&r?.day===w.day&&r.forage&&!r.forage.ate&&!r.supper){
    const food=mealQuote(w,c);
    if(food&&before<food.price&&food.price<=c.coin)
      return pass(bought+'. '+q.who.name+' can now afford '+GOODS[food.key].name.toLowerCase()+' here.');
  }
  return pass(bought+' from '+q.who.name+'.');
}
export function roadGoal(w,p,pin){
  const c=find(w,pin?.slice(8));
  if(!c||gone(w,marker(c.trade)))return null;
  const {who,at,status,lesson,next,sleeping,paused,waiting}=schedule(w,c,p);
  const goal={title:who.name+' · '+GUILDS[c.trade].role,text:status,point:at,place:'To '+who.name,site:next,carrier:c.trade};
  if(!lesson)return goal;
  // The compact HUD always shows the title and place. A walker needs both
  // earned metres and the current gap, including while the teacher waits.
  const title=who.name+' · '+Math.min(Math.floor(lesson.walked),lesson.needed)+' / '+lesson.needed+' m';
  const place=c.trip?.closed?'Road blocked':paused?'Resting':sleeping?'Sleeping':
    at.stopped?'Stopped':at.resting?'Resting until '+clockAt(w,at.resting):
    waiting?'Leaves in '+Math.ceil((c.trip.depart-w.tick)/HZ)+' s':
    distance(p,at)>12?'Catch up':'Stay within 12 m';
  const text=waiting||paused||sleeping||at.resting||c.trip?.closed?'Walk together to '+PLACES[next].name:status;
  return {...goal,title,place,text,trek:true};
}
// Math.hypot can round the last bit differently in JavaScriptCore and V8.
// Keep the saved course intact. Compare only recomputed lengths with tolerance.
const sameLength=(saved,measured)=>Number.isFinite(saved)&&Math.abs(saved-measured)<=1e-8;
export function validRoads(w,full=!!host(w)?.workshops){
  if(!Array.isArray(w.carriers)||w.carriers.length!==TRADES.length)return false;
  const booked=new Set(),claimed=new Set();
  for(const [i,c] of w.carriers.entries()){
    if(!c||c.trade!==TRADES[i]||!site(c.site)||c.day!==w.day||!nat(c.coin)||!nat(c.trips)||!nat(c.missed)||
      !nat(c.sales)||!Number.isSafeInteger(c.earnings)||!nat(c.count)||c.count>limit||!nat(c.cost)||
      (c.count?!goods.includes(c.key)||!site(c.from):c.key!==null||c.cost||c.from!==null))return false;
    if(c.meal!==null&&!((w.day===1||full&&c.trip&&bookedDay(c.trip,w)===1)&&c.meal==='home')&&!['grain','bread','fish','meal'].includes(c.meal))return false;
    const r=c.receipt;
    if(r!==null&&(!r||!nat(r.day)||!r.day||r.day>w.day||!site(r.site)||!nat(r.units)||r.units>3||
      !nat(r.earned)||(r.key!==null&&!goods.includes(r.key))||r.units&&(!r.key||!r.earned)))return false;
    const t=c.trip;
    if(r?.handoff!==undefined){
      if(!full||!r.key||!c.trips||r.site!==c.site||r.day===w.day&&t||
        !['late','collected','missed'].includes(r.handoff))return false;
      if(r.handoff!=='late'&&(r.lodging||r.repair))return false;
      if(r.handoff==='collected'&&!r.hire)return false;
      if(r.handoff==='missed'&&(r.hire||r.units||r.earned))return false;
    }
    // An evening meal can take a trader below the arrival threshold
    // after a perfectly valid delivery, bed or repair. Check the purse at
    // the stop, while preserving the balance actually saved after supper.
    let settled=c;
    if(r?.supper!==undefined){
      const food=r.supper;
      if(!full||!food||!c.trips||r.site!==c.site||!foods.includes(food.key)||
        !nat(food.price)||food.price<2||food.price>3*GOODS[food.key].price)return false;
      if(r.day===w.day){
        if(t||w.dayTime<w.dayLength/3||!nat(c.coin+food.price))return false;
        settled={...c,coin:c.coin+food.price};
      }
    }
    if(r?.lodging!==undefined&&(r.lodging!==bed||!r.units||!c.trips||r.site!==c.site||
      r.day===w.day&&(t||settled.coin<=2*startingPurse-bed)))return false;
    if(!validCalendar(w,c,marker(c.trade))||!validRoadMemory(w,c,full)||!validDelivery(w,settled,booked,full)||!validFieldLot(w,c,full)||!validRepair(w,settled,2*startingPurse))return false;
    if(t===null)continue;
    if(!t||!site(t.to)||!nat(t.depart)||!nat(t.end)||t.end<=t.depart||arrivalTick(t)<=w.tick||
      !validPause(w,t,full)||t.end-(t.delay??0)>=bookedDay(t,w)*w.dayLength||!Array.isArray(t.points)||t.points.length<2||t.points.length>128)return false;
    if(!validStops(t,full,w)||full&&r&&r.day>=bookedDay(t,w))return false;
    if(t.late!==undefined&&(!full||!c.count||t.late!==retryAt(t)||t.late>=daysStart(w)+w.dayLength||
      doorstep(t)>w.tick||r?.day===w.day))return false;
    let prev,meters=0;
    for(const q of t.points){
      if(!q||!Number.isFinite(q.x)||!Number.isFinite(q.z)||Math.abs(q.x)>176||Math.abs(q.z)>176)return false;
      if(prev)meters+=distance(prev,q);
      if(!sameLength(q.at,meters))return false;
      prev=q;
    }
    if(!sameLength(t.meters,meters)||meters<=0||distance(prev,PLACES[t.to])>3||distance(t.points[0],PLACES[c.site])>3)return false;
    const day=bookedDay(t,w);
    const times=timetable(day===w.day?w:{...w,day},c,t.meters,t.forage!==undefined);
    if(t.delay){times.depart+=t.delay;times.end+=t.delay;}
    if(t.depart!==times.depart)return false;
    if(t.forage!==undefined){
      if(!validFieldRoute(w,c,times,claimed,full))return false;
    }else if(t.to===c.site||t.end!==times.end)return false;
  }
  return Object.values(w.players).every(p=>{
    const s=p.trek;
    if(s!==null&&(!s||!guild(s.trade)||!find(w,s.trade).trip||s.day!==w.day||!Number.isFinite(s.at)||s.at<0||
      !Number.isFinite(s.walked)||s.walked<0||s.walked>s.at+.001||!nat(s.needed)||s.needed<18||
      typeof s.near!=='boolean'))return false;
    if(s){
      const craft=find(w,s.trade);
      if(craft.trip.late||s.at>carrierSpot(w,craft).meters+1e-8||s.needed>Math.ceil(craft.trip.meters*.64))return false;
    }
    return p.patterns&&typeof p.patterns==='object'&&!Array.isArray(p.patterns)&&validAdvice(w,p)&&Object.entries(p.patterns).every(([trade,x])=>
      guild(trade)&&trade!==s?.trade&&x?.name===wayfarer(w.seed,trade).name&&nat(x.day)&&x.day>0&&x.day<=w.day&&
      site(x.site)&&nat(x.meters)&&x.meters>=18);
  });
}
