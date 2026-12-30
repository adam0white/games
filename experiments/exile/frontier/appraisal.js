// The player can read a board, remember a purchase and feel the cost of
// replacing something. These impressions never go back to the authority.
import { appraiseExchange } from './appraise-hf.js';
import { DAY_LENGTH, openSlip } from './mechanics.js';
import { canSpare, keepFor } from './economy.js';
import { GOODS, quantity } from './progress.js';
import { localBoard } from './price-book.js';
const money=new Intl.NumberFormat('en',{maximumFractionDigits:2});
export const crowns=n=>(n>0&&n<.01?'<0.01':money.format(n))+(money.format(n)==='1'?' crown':' crowns');
const burden={steady:0,tired:-.2,spent:-.45,hungry:-.15};
const dayMs=86_400_000,priceAge=7*dayMs;
const observedAt=day=>(day-1)*dayMs;
function priceTime(w){
  const length=w.dayLength??DAY_LENGTH;
  return (w.tick??(w.day-1)*length)*(dayMs/length);
}
// HF compares observations up to 168 valley hours old, inclusive.
// Notes have a day, so their observation time is the dawn of that day.
export function recentPrice(w,day){
  const age=priceTime(w)-observedAt(day);
  return day<=w.day&&age>=0&&age<=priceAge;
}

// One local hand earns up to four crowns per unit supplied (market-needs).
// Value one hour of the player's actual field work at that rate. This is a
// design choice, independent of what any particular stall will pay.
const hourValue=4;
function fieldTerms(p){
  const trained=p.training;
  if(!trained)return;
  const skill=Math.min(.10,Math.max(0,((trained.skills?.field?.ability??180)-180)/1000));
  return {load:burden[trained.feeling]??0,skill,caution:0};
}

export function useWarning(p,cost){
  const s=openSlip(p);
  if(s&&cost[s.key]){
    const used=s.amount-s.sold-(p.bag[s.key]-cost[s.key]);
    if(used>0)return 'Uses '+quantity(s.key,used)+' from your load. Tracking ends.';
  }
  const job=p.pact;
  if(job?.held&&cost[job.key]&&!canSpare(p,job.key,cost[job.key]))
    return 'You may need more '+GOODS[job.key].name.toLowerCase()+' for your agreement.';
  return '';
}

function readings(app,key,units){
  const notes=[];
  for(const q of app.seenPrices?.get(key)?.values()||[]){
    if(q.trade)continue; // A dispatch is not the traveller’s own observation.
    const {site,buy,sell,day}=q;
    const at=observedAt(day);
    notes.push({site,at,buy,sell});
    if(units>1){
      const purchase=q.asks?.[units-1],sale=q.bids?.[units-1];
      if(purchase||sale)notes.push({site,at,units,buy:purchase,sell:sale});
    }
  }
  return notes;
}

export function impression(app,key,{side,site,units=1,total,available=true,held,reserve,here=false,unknown='Value unknown'}={}){
  const {w,p}=app;
  const now=priceTime(w);
  const notes=readings(app,key,units);
  const receipts=app.acquisitions?.get(key);
  const offer=site||'traveller';
  const result=appraiseExchange({side,now,site:offer,total,available,units,
    held:held??p.bag?.[key]??0,reserve:reserve??keepFor(p,key,units,side==='sell'?site:undefined),
    notes,receipts,hourValue,workTerms:fieldTerms(p)});
  const {value,reason}=result.personal;
  // A single remembered price can inform a gift without establishing a
  // usual price. Name the direction. Never include a second-hand report.
  let seen;
  if(value===null){
    for(const row of notes){
      if(row.units||row.site===site||row.at>now||now-row.at>priceAge)continue;
      if((row.buy||row.sell)&&(!seen||row.at>seen.at||row.at===seen.at&&row.site<seen.site))seen=row;
    }
  }
  // When a speaker is beside your stall, they can point out the posted
  // unit price. Never consult a remote till or fill the player's book.
  const local=value===null&&here&&w.market?localBoard(w,p,key):null;
  const lot=local?.asks[units-1]||local?.bids[units-1];
  const worth=value!==null?'My estimate '+crowns(value*units):lot?
    (local.asks[units-1]?'Stall price ':'Stall pays ')+crowns(lot):local&&(local.buy||local.sell)?
    (local.buy?'Stall price ':'Stall pays ')+crowns(local.buy||local.sell)+' for 1':seen?
    (seen.buy?'Last shop price ':'Buyer offered ')+crowns(seen.buy||seen.sell)+(units>1?' for 1':''):unknown;
  const label=result.label;
  return {...result,worth,reason,text:label?label+' · '+worth:worth};
}

export const exchangeText=(app,key,offer)=>impression(app,key,offer).text;

export function priceReading(app,key,site){
  const reading=impression(app,key,{side:'receive'});
  const basis=[];
  for(const side of ['buy','sell']){
    const {usual,sites}=impression(app,key,{side,site}).comparison;
    if(usual!==null)basis.push((side==='buy'?'Usual ask ':'Usual bid ')+crowns(usual)+' at '+sites+' stalls');
  }
  const receipts=app.acquisitions?.get(key)||[];
  const worked=receipts.some(r=>r.kind==='work');
  const orders=receipts.filter(r=>r.kind==='buy').length;
  if(orders)basis.push(orders+' recent purchase'+(orders===1?'':'s'));
  if(worked)basis.push('Field work starts at '+crowns(hourValue)+' per valley hour. Fatigue raises the cost. Skill lowers it.');
  if(reading.reason==='short')basis.push('I need more for my commitments.');
  if(reading.reason==='easy')basis.push('I can get this cheaply.');
  if(reading.reason==='costly')basis.push('This has cost me more than usual.');
  return {estimate:reading.personal.value===null?'':reading.worth,basis};
}

// A personal estimate and a warning can coexist, even when there is no
// cash payment to grade. A disabled offer never consumes a marked load.
export function giftText(app,key,units=1){
  const worth=exchangeText(app,key,{side:'give',units,here:true});
  const warning=app.p.bag[key]>=units&&useWarning(app.p,{[key]:units});
  return warning?worth+' · '+warning:worth;
}

// Keep a price judgement separate from a fare or a profit estimate.
// No grade for a courier's report or a price too old to enter the comparison.
export function quoteGrade(app,key,row,side,units=1,total=row[side]){
  if(!total||row.trade||!recentPrice(app.w,row.day))return null;
  return impression(app,key,{site:row.site,side,total,units}).label;
}

export function lotLabel(app,bill){
  const label=bill&&impression(app,bill.key,{site:bill.site,side:bill.side,total:bill.price,units:bill.amount}).label;
  return label?' · '+label:'';
}

export function loadLabels(app,bill,to,bid,reported){
  const buy=lotLabel(app,bill);
  const sell=!reported&&quoteGrade(app,bill.key,{site:to,day:bill.notedDay},'sell',bill.amount,bid);
  return {buy,sell:sell?' · '+sell:''};
}
