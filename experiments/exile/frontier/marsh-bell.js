// Reed Marsh can commission one reserve shipment before breakfast runs out.
// Keep one actual load and the last breakfast it covered. No stock for resale.
import { GOODS, debit, formatGoods, funds, gain, knows } from './progress.js';
import { BUILDINGS, PLACES, siteAt } from './valley.js';
import { event, fail, pass, perform } from './mechanics.js';
import { TRADES, workshopName } from './guilds.js';
import { arrivalTime, openDeparture } from './workdays.js';
import { person } from './story/people.js';

export const bellSteps=[
  {name:'Raise the frame',cost:{wood:6,stone:3},done:'The oak frame is up.'},
  {name:'Cast the bell',cost:{iron:5,coal:3},done:'The bell hangs in its frame.'},
  {name:'Rig the signal',cost:{rope:3,wool:2},done:'The Marsh Bell is ready. The clinic can call for food from tomorrow.'},
];
const clinic=BUILDINGS.find(b=>b.build==='clinic');
export const meals=['grain','bread','fish','meal'];
export const tillReserve=24,bellLoad=3;
export const kitchenFee=units=>4+units;

export function raiseBell(w,p,a){
  if(!knows(w,'bellfounding')||!w.built.clinic)return fail('Learn Bellfounding and build the Marsh clinic first.');
  if(siteAt(p)!=='marsh')return fail('Visit Reed Marsh to work on the bell.');
  const b=w.marshBell,phase=b?.phase??0,step=bellSteps[phase];
  if(!step)return fail('The Marsh Bell is complete.');
  if(w.day!==a.day||phase!==a.phase)return fail('Check the day and the next stage of the bell.');
  if(b?.day===w.day)return fail('Come back tomorrow for the next stage.');
  if(!funds(p.bag,step.cost))return fail('Bring '+formatGoods(step.cost)+'.');
  debit(p.bag,step.cost);
  w.marshBell={phase:phase+1,day:w.day};
  gain(p,16,'build');p.stats.build++;perform(w,p,'work',1.14);
  event(w,'build',clinic,step.done,p.id);
  return pass(step.done);
}

export function drawBell(w){
  const b=w.marshBell,r=b?.parcel;
  if(!r?.left||r.day>=w.day||b.fed?.day===w.day)return;
  r.left--;
  b.fed={day:w.day,key:r.key};
  return r.key;
}
export function ringBell(w){
  const b=w.marshBell;
  if(b?.phase!==3||w.carriers.some(c=>c.trip?.hire?.bell)||b.day>=w.day||b.parcel?.left||b.rang===w.day||!w.consumption.marsh.food)return;
  const m=w.market.marsh;
  if(meals.reduce((n,k)=>n+m[k],0)>1||m.coin<tillReserve+2*bellLoad+kitchenFee(bellLoad))return;
  b.rang=w.day;
  event(w,'cargo',clinic,'The Marsh Bell rang. The clinic needs food.');
}
export const bellRequest=(w,to)=>to==='marsh'&&w.marshBell?.rang===w.day&&!w.marshBell.parcel?.left;
export const bellDue=(w,c)=>arrivalTime(w,c.trip);
// Full workshops choose after dawn. A public timetable can show whether
// there is still time to load, without revealing anyone's private plans.
export function bellBooking(w){
  const carrier=w.carriers.find(c=>c.trip?.hire?.bell);
  if(carrier)return carrier.trade;
  if(!bellRequest(w,'marsh'))return;
  const open=w.carriers.some(c=>!c.count&&c.site!=='marsh'&&openDeparture(w,c));
  return open?'waiting':'closed';
}
export function deliverBell(w,c){
  const {day,key,units,hire:{from,price},earned:fee}=c.receipt;
  w.marshBell.parcel={day,trade:c.trade,from,key,units,price,fee,left:units};
  if(c.receipt.hire.ordered)w.marshBell.parcel.ordered=c.receipt.hire.ordered;
  event(w,'cargo',clinic,c.receipt.handoff==='collected'?'The clinic collected '+units+' '+item(key)+' at the door.':
    workshopName(w.seed,c.trade)+' left '+units+' '+item(key)+' at the clinic.');
}

const item=key=>GOODS[key].name.toLowerCase();
export function bellWord(w){
  const b=w.marshBell;
  if(b?.phase!==3)return '';
  if(b.fed?.day===w.day){
    const meal=item(b.fed.key);
    if(!b.parcel.left)return 'That was the last of the '+meal+'. I’ll scrub the shelf while it’s empty.';
    if(b.parcel.left===1)return 'I took down the '+meal+' before the first round. There’s one portion left.';
    return 'I used to eat last. Today there was '+meal+' for me too.';
  }
  if(b.parcel?.day===w.day)return 'I marked the last shelf with chalk. What’s up there stays for breakfast.';
  return b.day===w.day?'You can hear it through the shutters. I tried.':'';
}
// Household generations can differ in a room. Name the current healer
// in the reader's news. Shared events refer to the clinic.
export function bellNews(w,p){
  const b=w.marshBell;
  if(!b)return null;
  const story=(title,text)=>({title,text,site:'marsh'});
  if(b.phase<3)return story('The Marsh Bell · '+b.phase+' of 3',bellSteps[b.phase-1].done+' '+bellSteps[b.phase].name+(w.day===b.day?' tomorrow.':' at Reed Marsh.'));
  const healer=p?.story?person(p.story,'ren').name:'Ren';
  const serving=b.fed?.day===w.day?healer+' served '+item(b.fed.key)+' from the bell reserve. ':'';
  const r=b.parcel;
  if(r?.day===w.day){
    const collected=w.carriers.find(c=>c.trade===r.trade)?.receipt?.handoff==='collected';
    return story('A delivery for '+healer,serving+workshopName(w.seed,r.trade)+' brought '+r.units+' '+item(r.key)+
      ' from '+PLACES[r.from].name+'. The clinic '+(collected?'collected it at the door and ':'')+'saved it for breakfast.');
  }
  const booking=bellBooking(w);
  if(booking){
    if(booking==='waiting')return story('The Marsh Bell rang',serving+healer+' asked for three portions. No one has taken the order yet.');
    const c=w.carriers.find(q=>q.trade===booking);
    if(c?.trip?.stoppedAt!==undefined)return story('Journey paused',serving+workshopName(w.seed,c.trade)+' still has the clinic’s order. Arrival time unknown.');
    if(c?.trip?.late)return story('At the clinic door',serving+workshopName(w.seed,c.trade)+' arrived with '+
      c.count+' '+item(c.key)+' from '+PLACES[c.from].name+'. The clinic can take it at '+bellDue(w,c)+'.');
    if(c)return story('The Marsh Bell rang',serving+workshopName(w.seed,c.trade)+' took the order. '+c.count+' '+item(c.key)+' from '+PLACES[c.from].name+' due at '+bellDue(w,c)+'.');
    return serving?story('Breakfast at the clinic',serving+'No one took the next order.'):
      story('No answer at Reed Marsh','No one took the clinic’s order today. Food sold to the stall can still cover breakfast.');
  }
  if(serving)return story('Breakfast at the clinic','The stall had no food left. '+serving.trim());
  if(w.day===b.day)return story('The Marsh Bell',bellSteps[2].done);
  return null;
}
export function bellAppearance(w){
  const b=w.marshBell;
  if(!b)return;
  const ringing=b.rang===w.day;
  const flag=ringing&&!b.parcel?.left?'high':b.parcel?.left?'low':'furled';
  return {phase:b.phase,ringing,flag,stamp:b.phase+'-'+flag+'-'+Number(ringing)};
}

const shape=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
const integer=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
export function validMarshBell(w,sites,daily){
  const b=w.marshBell;
  if(b===undefined)return true;
  if(!shape(b,['day','phase','rang','parcel','fed'])||!integer(b.phase,1,3)||
    !integer(b.day,b.phase,w.day)||!w.built.clinic||!knows(w,'bellfounding'))return false;
  const {rang,parcel:r,fed}=b;
  if(rang===undefined)return r===undefined&&fed===undefined;
  if(b.phase!==3||!integer(rang,b.day+1,w.day)||rang===w.day&&!w.consumption.marsh?.food)return false;
  if(r===undefined)return fed===undefined;
  const ordered=r.ordered??r.day;
  if(r.ordered!==undefined&&(!(w.version>=10)||!integer(r.ordered,b.day+1,r.day-1)))return false;
  if(!shape(r,['day','trade','from','key','units','price','fee','left','ordered'])||
    !integer(r.day,b.day+1,w.day)||ordered>rang||!TRADES.includes(r.trade)||!sites.includes(r.from)||r.from==='marsh'||
    !meals.includes(r.key)||r.units!==bellLoad||!integer(r.left,0,r.units)||
    r.fee!==kitchenFee(r.units)||!integer(r.price,2*r.units,3*GOODS[r.key].price*r.units)||
    r.price+r.fee>daily*r.units||r.left&&ordered!==rang)return false;
  if(r.day===w.day){
    const receipt=w.carriers.find(c=>c.trade===r.trade)?.receipt;
    if(receipt?.day!==r.day||!receipt.hire?.bell||receipt.key!==r.key||receipt.units!==r.units||
      receipt.hire.ordered!==r.ordered||receipt.hire.from!==r.from||receipt.hire.price!==r.price||receipt.earned!==r.fee)return false;
  }
  const used=r.units-r.left;
  if(fed===undefined)return used===0;
  return shape(fed,['day','key'])&&integer(fed.day,b.day+2,w.day)&&meals.includes(fed.key)&&
    (fed.day!==w.day||fed.key===w.consumption.marsh?.food)&&
    (used?fed.day>=r.day+used&&fed.key===r.key:fed.day<=r.day);
}
