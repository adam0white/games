// Six independent workshops on the road. Goods and payment change hands
// at each end of the trip. The path and price at purchase stay in the save.
// Both clients and the authority sample that path from the same clock.
import { GUILDS, TRADES } from './guilds.js';
import { PLACES, distance, blocked, depth, roll, clamp } from './valley.js';
import { GOODS, goods, RECIPES, gain } from './progress.js';
import { TRADE_SITES, quote } from './economy.js';
import { HZ, event, pass, fail } from './mechanics.js';
import { itinerary } from './roadbook.js';
import { noteMarket } from './story/inquest.js';

const limit=3;
const site=(id)=>typeof id==='string'&&TRADE_SITES.includes(id);
const nat=n=>Number.isSafeInteger(n)&&n>=0;
const guild=key=>typeof key==='string'&&Object.hasOwn(GUILDS,key);
const loadable=(m,k)=>Math.min(limit,Math.max(0,m[k]-6));
const daysStart=w=>(w.day-1)*w.dayLength;
const find=(w,id)=>w.carriers.find(q=>q.trade===id);
export const marker=id=>'carrier-'+id;
export function wayfarer(seed,id){
  const g=GUILDS[id];
  const name=g.names[Math.floor(roll(seed,id,'name')*g.names.length)];
  return {id:marker(id),seed:String(seed)+'-'+id,trade:id,name,age:24+Math.floor(roll(seed,id,'age')*35),
    sex:g.sex,color:g.color,role:'Wayfarer',traveller:true};
}
export function travellingWorkshops(){
  return TRADES.map(trade=>({trade,site:GUILDS[trade].site,coin:54,key:null,count:0,cost:0,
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
function eat(w,c){
  const store=w.market[c.site];
  // The stall keeps two portions for its own households. A hungry traveller
  // slows down and carries a smaller lot. Nobody receives credit from a stall.
  const choices=['grain','fish','bread','meal'].filter(k=>store[k]>2)
    .map(key=>({key,price:quote(w,null,c.site,key).buy})).sort((a,b)=>a.price-b.price);
  const food=choices[0];
  c.meal=null;
  if(!food||food.price>c.coin)return;
  c.coin-=food.price;store.coin+=food.price;store[food.key]--;c.meal=food.key;
  noteMarket(w,c.site,food.key,-1,'trade');
}
function cargo(w,c,to,k){
  const stock=w.market[c.site];
  // Price each unit against the stock after the previous one. A destination
  // with a dry till cannot promise the price of an entire load.
  const n=c.count?c.count:Math.min(loadable(stock,k),c.meal?limit:2);
  let spent=0,income=0,best=null;
  for(let j=0;j<n;j++){
    spent+=c.count?c.cost:quote(w,null,c.site,k,-j).buy;
    income+=quote(w,null,to,k,j).sell;
    if(!c.count&&spent>c.coin||income>w.market[to].coin)break;
    const gain=income-spent;
    if(!best||gain>best.gain)best={key:k,units:j+1,spent,gain};
  }
  return best;
}
function plan(w,c){
  const specialty=GUILDS[c.trade].specialty;
  const products=c.count?[c.key]:goods.filter(k=>loadable(w.market[c.site],k));
  const candidates=[];
  for(const to of TRADE_SITES){
    if(c.site===to)continue;
    const line=route(w,c,to);
    if(!line)continue;
    const effort=line.meters*(c.meal?.004:.009)*(w.weather==='storm'?1.6:1);
    let best=null,score=-Infinity;
    for(const k of products){
      const lot=cargo(w,c,to,k);
      if(!lot||(!c.count&&lot.gain<=0))continue;
      const preference=lot.gain+(k===specialty?2:0)-effort;
      if(preference>score){best=lot;score=preference;}
    }
    // When a buyer spends the till before we arrive, seek another bid.
    // With an empty frame, walk towards stock in our own trade.
    if(!best&&c.count)continue;
    const fallback=-6+Math.min(4,w.market[to][specialty]/5)-effort;
    const value=(best?score:fallback)+roll(w.seed,c.trade,w.day,to)*.27;
    candidates.push({line,best,value});
  }
  candidates.sort((a,b)=>b.value-a.value);
  return candidates[0];
}
function purchase(w,c,lot){
  const m=w.market[c.site];
  c.from=c.site;c.count=lot.units;c.key=lot.key;c.cost=Math.ceil(lot.spent/lot.units);
  m.coin+=lot.spent;c.coin-=lot.spent;c.earnings-=lot.spent;
  for(let i=0;i<lot.units;i++){
    m[c.key]--;
    noteMarket(w,c.site,c.key,-1,'trade');
  }
}
function timetable(w,c,meters){
  const depart=daysStart(w)+HZ*(45+Math.floor(38*roll(w.seed,c.trade,'dawn',w.day)));
  const pace=(c.meal?2.22:1.82)+roll(w.seed,c.trade,'pace')*.48;
  const end=Math.min(daysStart(w)+w.dayLength-HZ*8,depart+Math.ceil(meters*HZ/pace));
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
    if(w.day===1)c.meal='home';
    else eat(w,c);
    const proposal=plan(w,c);
    if(!proposal)continue;
    const {line,best}=proposal;
    if(best&&!c.count)purchase(w,c,best);
    c.trip={...line,...timetable(w,c,line.meters)};
  }
}

export function carrierSpot(w,c,now=w.tick){
  const trip=c.trip;
  if(!trip)return {...standing(w,c,c.site),speed:0,yaw:Math.PI,meters:0};
  const {points,depart,end,meters}=trip;
  const progress=clamp((now-depart)/(end-depart),0,1)*meters;
  let i=1;
  while(i<points.length-1&&points[i].at<=progress)i++;
  const a=points[i-1],b=points[i],t=(progress-a.at)/Math.max(.0001,b.at-a.at);
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(b.x-a.x,a.z-b.z),
    speed:now>=depart&&now<end?meters*HZ/(end-depart):0,meters:progress};
}
function settle(w,c){
  c.site=c.trip.to;c.trips++;c.trip=null;
  const shop=w.market[c.site],key=c.key;
  let units=0,earned=0;
  while(c.count>0){
    const bid=quote(w,null,c.site,key).sell;
    if(shop.coin<bid||shop[key]>=48)break;
    // Give a failed lot one further journey before accepting a loss.
    if(bid<c.cost&&c.missed<1)break;
    c.count--;units++;c.sales++;earned+=bid;
    c.coin+=bid;shop.coin-=bid;shop[key]++;
    noteMarket(w,c.site,key,1,'trade');
  }
  c.earnings+=earned;
  c.receipt={day:w.day,site:c.site,key,units,earned};
  if(c.count)c.missed++;
  else {c.missed=0;c.key=null;c.cost=0;c.from=null;}
}
function credit(w,c,p,closing){
  const lesson=p.trek;
  if(lesson?.trade!==c.trade)return;
  const q=carrierSpot(w,c);
  const close=p.online&&p.health>0&&distance(q,p)<=12;
  if(!closing&&close&&lesson.near&&lesson.day===w.day){
    const meters=Math.max(0,q.meters-lesson.at);
    // Do not give a whole day's credit for skipping to the next sunrise.
    lesson.walked+=Math.min(meters,4);
  }
  lesson.at=q.meters;lesson.near=close;
  if(w.tick<c.trip.end)return;
  const success=!closing&&close&&lesson.day===w.day&&lesson.walked>=lesson.needed;
  const who=wayfarer(w.seed,c.trade),school=GUILDS[c.trade];
  p.trek=null;
  if(success){
    p.patterns[c.trade]={name:who.name,day:w.day,site:c.trip.to,meters:Math.floor(lesson.walked)};
    gain(p,22,'apprentice');
    event(w,'lesson',p,who.name+' taught you the '+RECIPES[school.pattern].name.toLowerCase()+'. Open Craft to make it.',p.id);
  }else event(w,'lesson',p,who.name+' reached '+PLACES[c.trip.to].name+'. Meet again to try another walk.',p.id);
}
export function moveCarriers(w,closing=false){
  if(!closing&&w.tick%HZ!==0)return;
  for(const c of w.carriers){
    if(!c.trip||w.tick<c.trip.depart)continue;
    for(const p of Object.values(w.players))if(p.trek)credit(w,c,p,closing);
    if(w.tick>=c.trip.end)settle(w,c);
  }
}
export function schedule(w,c,p){
  const at=carrierSpot(w,c);
  const who=wayfarer(w.seed,c.trade);
  const meters=c.trip?Math.max(0,c.trip.meters-at.meters):0;
  const lesson=p.trek?.trade===c.trade?p.trek:null;
  const next=c.trip?.to||c.site;
  const waiting=c.trip&&w.tick<c.trip.depart;
  const status=waiting?'Leaves '+PLACES[c.site].name+' in '+Math.ceil((c.trip.depart-w.tick)/HZ)+' s':
    c.trip?'Walking to '+PLACES[next].name:'Staying at '+PLACES[next].name;
  const price=c.count?Math.max(c.cost+1,quote(w,null,next,c.key).sell+1):0;
  const close=distance(p,at)<=6;
  const need=Math.ceil(meters*.64);
  return {who,at,next,status,lesson,meters,waiting,price,close,need,
    canLearn:!p.patterns[c.trade]&&!p.trek&&meters>=28};
}
export function joinRoad(w,p,a){
  const c=find(w,a.id);
  if(!c)return fail('That workshop has left the road.');
  if(a.action==='leave'){
    if(p.trek?.trade!==c.trade)return fail('No walk to leave.');
    p.trek=null;return pass('You part company. You can walk again another day.');
  }
  if(a.day!==w.day)return fail('The route changed at dawn.');
  const q=schedule(w,c,p);
  if(!q.close)return fail('Move within six metres to speak.');
  if(a.action==='learn'){
    if(!q.canLearn)return fail('Choose an unlearned trade with at least 28 m of road left.');
    p.trek={trade:c.trade,day:w.day,at:q.at.meters,walked:0,needed:q.need,near:true};
    return pass('Stay within 12 m for '+q.need+' m. Be there when '+q.who.name+' arrives.');
  }
  if(a.action!=='buy'||!c.count||a.key!==c.key||a.price!==q.price||a.left!==c.count)
    return fail('That lot changed. Read the offer again.');
  if(p.bag.coin<q.price)return fail('You need '+q.price+' crowns.');
  const key=c.key;
  p.bag.coin-=q.price;c.coin+=q.price;c.earnings+=q.price;
  p.bag[key]++;c.count--;c.sales++;
  if(!c.count){c.key=null;c.from=null;c.cost=0;c.missed=0;}
  p.stats.trade++;gain(p,1,'trade');
  return pass('Bought one '+GOODS[key].name.toLowerCase()+' from '+q.who.name+'.');
}
export function roadGoal(w,p,pin){
  const c=find(w,pin?.slice(8));
  if(!c)return null;
  const {who,at,status,lesson,next}=schedule(w,c,p);
  const work=lesson?Math.floor(lesson.walked)+' / '+lesson.needed+' m · Stay within 12 m through arrival':status;
  return {title:who.name+' · '+GUILDS[c.trade].role,text:work,point:at,place:'To '+who.name,site:next,carrier:c.trade};
}
// Math.hypot can round the last bit differently in JavaScriptCore and V8.
// Keep the saved course intact. Compare only recomputed lengths with tolerance.
const sameLength=(saved,measured)=>Number.isFinite(saved)&&Math.abs(saved-measured)<=1e-8;
export function validRoads(w){
  if(!Array.isArray(w.carriers)||w.carriers.length!==TRADES.length)return false;
  for(const [i,c] of w.carriers.entries()){
    if(!c||c.trade!==TRADES[i]||!site(c.site)||c.day!==w.day||!nat(c.coin)||!nat(c.trips)||!nat(c.missed)||
      !nat(c.sales)||!Number.isSafeInteger(c.earnings)||!nat(c.count)||c.count>limit||!nat(c.cost)||
      (c.count?!goods.includes(c.key)||!site(c.from)||!c.cost:c.key!==null||c.cost||c.from!==null))return false;
    if(c.meal!==null&&!(w.day===1&&c.meal==='home')&&!['grain','bread','fish','meal'].includes(c.meal))return false;
    const r=c.receipt;
    if(r!==null&&(!r||!nat(r.day)||!r.day||r.day>w.day||!site(r.site)||!nat(r.units)||r.units>3||
      !nat(r.earned)||(r.key!==null&&!goods.includes(r.key))||r.units&&(!r.key||!r.earned)))return false;
    const t=c.trip;
    if(t===null)continue;
    if(!t||!site(t.to)||t.to===c.site||!nat(t.depart)||!nat(t.end)||t.end<=t.depart||Math.ceil(t.end/HZ)*HZ<=w.tick||
      t.depart<daysStart(w)||t.end>=daysStart(w)+w.dayLength||!Array.isArray(t.points)||t.points.length<2||t.points.length>128)return false;
    let prev,meters=0;
    for(const q of t.points){
      if(!q||!Number.isFinite(q.x)||!Number.isFinite(q.z)||Math.abs(q.x)>176||Math.abs(q.z)>176)return false;
      if(prev)meters+=distance(prev,q);
      if(!sameLength(q.at,meters))return false;
      prev=q;
    }
    if(!sameLength(t.meters,meters)||meters<=0||distance(prev,PLACES[t.to])>3||distance(t.points[0],PLACES[c.site])>3)return false;
    const times=timetable(w,c,t.meters);
    if(t.depart!==times.depart||t.end!==times.end)return false;
  }
  return Object.values(w.players).every(p=>{
    const s=p.trek;
    if(s!==null&&(!s||!guild(s.trade)||!find(w,s.trade).trip||s.day!==w.day||!Number.isFinite(s.at)||s.at<0||
      !Number.isFinite(s.walked)||s.walked<0||s.walked>s.at+.001||!nat(s.needed)||s.needed<18||
      typeof s.near!=='boolean'))return false;
    if(s){
      const craft=find(w,s.trade);
      if(s.at>carrierSpot(w,craft).meters+1e-8||s.needed>Math.ceil(craft.trip.meters*.64))return false;
    }
    return p.patterns&&typeof p.patterns==='object'&&!Array.isArray(p.patterns)&&Object.entries(p.patterns).every(([trade,x])=>
      guild(trade)&&trade!==s?.trade&&x?.name===wayfarer(w.seed,trade).name&&nat(x.day)&&x.day>0&&x.day<=w.day&&
      site(x.site)&&nat(x.meters)&&x.meters>=18);
  });
}
