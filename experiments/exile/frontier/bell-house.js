// The project lists one stage per day. The finished bell shows the clinic ledger.
import { button, esc } from './icons.js';
import { itemIcon } from './goods-art.js';
import { makeHere } from './make-here.js';
import { exchangeText } from './appraisal.js';
import { canSpare, openSlip } from './economy.js';
import { siteAt, PLACES } from './valley.js';
import { GOODS, funds, knows } from './progress.js';
import { workshopName } from './guilds.js';
import { person } from './story/people.js';
import { bookedDay } from './road-pauses.js';
import { bellSteps, bellNews, bellDue, tillReserve } from './marsh-bell.js';

const route=()=>button('pin','Mark Reed Marsh',{value:'road-marsh',icon:'compass'});
const good=key=>'<span data-plain>'+itemIcon(key)+' '+esc(GOODS[key].name)+'</span>';
const info=text=>'<p class="small">'+text+'</p>';
const supplies=(app,step,here)=>'<div class="supplyPlan">'+Object.entries(step.cost).map(([key,n])=>{
  const {p}=app,got=p.bag[key]||0,load=openSlip(p);
  const warning=got<n||canSpare(p,key,n)?'':
    load?.key===key&&got-n<load.amount-load.sold?'Tracking for your load will stop.':'You may need more for your agreement.';
  const value=exchangeText(app,key,{side:'give',units:n,here});
  return '<span class="'+(got>=n?'stocked':'lacking')+'"><b>'+n+'</b> '+good(key)+' · Have '+got+
    '<small class="itemWorth">'+esc(value)+'</small>'+(warning?'<small>'+warning+'</small>':'')+'</span>';
}).join('')+'</div>';
function ledger(w){
  const {parcel:r,fed}=w.marshBell;
  const c=w.carriers.find(q=>q.trip?.hire?.bell);
  const bill=(day,trade,from,price,fee)=>'Day '+day+' · The stall paid '+price+' crowns to '+esc(PLACES[from].name)+
    ' and '+fee+' to '+esc(workshopName(w.seed,trade))+' for the walk.';
  const load=c?info((c.trip.stoppedAt!==undefined?'Journey paused':(c.trip.late?'At the door · Collect at ':'Due at ')+bellDue(w,c))+' · '+c.count+' '+good(c.key)+'<br>'+bill(bookedDay(c.trip,w),c.trade,c.from,c.trip.hire.price,c.trip.hire.fee)):'';
  const last=r?info('Last delivery · '+r.units+' '+good(r.key)+'<br>'+bill(r.ordered??r.day,r.trade,r.from,r.price,r.fee)):'';
  const served=fed?info('Day '+fed.day+' · The clinic served 1 '+good(fed.key)+' from the reserve.'):'';
  return '<section class="clinicLedger"><h3>Clinic ledger</h3>'+load+last+served+
    info('High flag · The clinic asked for three portions. The order leaves at least six at the source. The stall keeps '+tillReserve+
      ' crowns back. A carrier can decline. Taking the job uses their only trip today.')+
    info('Low flag · Food for breakfast when the stall runs out. The clinic can call again when the shelf is empty and the stall has one portion or less.')+'</section>';
}

export function marshBellPanel(app){
  const {w,p}=app;
  if(!knows(w,'bellfounding'))return '';
  const b=w.marshBell,phase=b?.phase??0,step=bellSteps[phase],here=siteAt(p)==='marsh';
  const title='<article class="entry"><h3 tabindex="-1">The Marsh Bell'+(step?' · '+phase+' / 3':'')+'</h3>';
  if(!step){
    const r=b.parcel,news=bellNews(w,p);
    return title+(news?info(esc(news.text)):'')+info(r?.left?'In reserve · '+r.left+' '+good(r.key):'No food in reserve.')+ledger(w)+'</article>';
  }
  const wait=w.day===b?.day;
  const purpose=phase?bellSteps[phase-1].done:'Give '+esc(person(p.story,'ren').name)+' a way to order food before the clinic runs out. One stage a day.';
  const missing=!w.built.clinic;
  const directions=missing?'Build the clinic first.':wait?'Next day · '+step.name:step.name;
  const act=!here?route():missing||wait?'':button('act',step.name+' · 16 XP',{value:JSON.stringify({kind:'marshBell',day:w.day,phase}),
    disabled:!funds(p.bag,step.cost),icon:'hammer'});
  return title+info(purpose)+(here&&!missing&&!wait?'':info(directions))+
    (missing?'':supplies(app,step,here))+(act?'<div class="line">'+act+'</div>':'')+(!missing&&!wait?makeHere(w,p,step.cost):'')+'</article>';
}
