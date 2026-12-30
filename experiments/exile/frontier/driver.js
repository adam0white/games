// A hail brings up the terms. The player still has to hand over the goods.
// Save the quote only in the open panel. Never substitute a new offer.
import { canSpare, caravanAt, freightQuote } from './economy.js';
import { button, esc, symbol } from './icons.js';
import { makeHere } from './make-here.js';
import { exchangeText } from './appraisal.js';
import { GOODS } from './progress.js';
import { PLACES } from './valley.js';
import { byWorker } from './life.js';

const windowSeconds=20;
const item=job=>job.method==='rig'?'rope':job.key;
const name=job=>GOODS[item(job)].name.toLowerCase();

export function startOffer(w,p,day){
  if(w.day!==day)return null;
  const wagon=freightQuote(w,p);
  if(!wagon)return null;
  return {wagon,seconds:caravanAt(w).speed>0?windowSeconds:null};
}

export function passingVisit(w,p,id){
  const q=w.postTraffic?.[id];
  return q?.point?.speed>0&&q.action!=='sleep'&&byWorker(w,p,id)?{passing:id,seconds:windowSeconds}:{};
}

function changed(w,p,job){
  const now=freightQuote(w,p);
  if(!now||now.id!==job.id)return 'The wagon has moved on.';
  if(now.method!==job.method||now.key!==job.key||now.price!==job.price)return 'The offer changed. Ask the driver again.';
  return '';
}

export function visitEnded({w,p,panel},dt){
  if(panel.wagon){
    const reason=changed(w,p,panel.wagon);
    if(reason)return reason;
    // A parked wagon may set off while a private world advances.
    if(panel.seconds==null&&caravanAt(w).speed>0)panel.seconds=windowSeconds;
  }else if(panel.passing){
    if(!byWorker(w,p,panel.passing))return 'They’ve gone on ahead.';
  }else return '';
  if(panel.seconds!=null){
    panel.seconds=Math.max(0,panel.seconds-dt);
    if(panel.seconds===0)return panel.wagon?'Offer expired. Nothing sent.':'Conversation ended.';
  }
  return '';
}

// Walking out of reach can end the conversation before this limit.
export const timeLabel=panel=>(panel.wagon?'Offer':'Talk')+' · '+Math.ceil(panel.seconds)+'s max';
export function timeLeft(panel){
  return '<span class="roadTime" role="timer"'+(panel.seconds==null?' hidden':'')+'>'+
    (panel.seconds==null?'':timeLabel(panel))+'</span>';
}

function unavailable(w,p,job){
  const key=item(job);
  if(!p.bag[key])return 'Bring 1 '+name(job)+'.';
  if(!canSpare(p,key,1))return 'Your '+name(job)+' is reserved.';
  if(job.price>w.market[w.caravan.route.at(-1)].coin)return 'The buyer can’t pay right now.';
  return '';
}

export function wagonOrder({w,p,panel}){
  const job=panel?.wagon;
  if(!job||panel.seconds===0||changed(w,p,job)||unavailable(w,p,job))return null;
  const {id,method,key,price}=job;
  return method==='rig'?{kind:'freight',id,method}:{kind:'freight',id,method,key,price};
}

export function driverTalk(app){
  const {w,p,panel}=app;
  const job=panel.wagon,rig=job.method==='rig',key=item(job);
  const dest=PLACES[w.caravan.route.at(-1)].name;
  const speech=rig?'The wheels are stuck. Can you spare a rope to pull us out?':
    'I can take 1 '+name(job)+' to '+dest+'. You’ll get '+job.price+' crowns on delivery.';
  const detail=rig?'The driver keeps the rope.':(job.extra?'Includes 1 extra crown for checked lashings. ':'')+
    'If the wagon turns back, you get your '+name(job)+' back.';
  const block=changed(w,p,job)||unavailable(w,p,job);
  const value=exchangeText(app,key,{side:rig?'give':'sell',total:job.price,available:!block&&panel.seconds!==0,here:true});
  return '<div class="dialogTop"><div class="kicker">Wagon driver</div>'+timeLeft(panel)+symbol('close','x','Leave the driver')+'</div>'+
    '<p class="speech" id="heading">'+esc(speech)+'</p>'+
    '<p class="small">'+esc(detail)+'</p>'+
    '<div class="cargoTerms"><b>'+esc(GOODS[key].name)+' · '+(p.bag[key]||0)+' in pack</b>'+
    (block?'<span>'+esc(block)+'</span>':'')+
    '<small class="itemWorth">'+esc(value)+(rig?' · 14 XP for the rescue':' · 6 XP on delivery')+'</small></div>'+
    (rig&&!p.bag.rope?makeHere(w,p,{rope:1}):'')+
    '<div class="line wagonOffer">'+button('sendWagon',esc(rig?'Use 1 rope':'Send 1 '+name(job)),{css:'mainBtn',disabled:!!block})+
    button('close','Leave')+'</div>';
}
