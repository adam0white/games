// A resident may agree to pay for a delivery. The player can negotiate, walk
// away, complete it in person, or break their word. The stall sets real money
// aside on signature. Only a completed delivery counts as trade.
import { gone, unavailable } from './absence.js';
import { speak, negotiationAt, readExperience } from '../hf/residents.js';
import { bereave } from './story/friends.js';
import { noteMarket } from './story/inquest.js';
import { deliveryStock, residentSpot, residentTime, response, encounter } from './economy.js';
import { event, pass, fail } from './mechanics.js';
import { GOODS, skill, gain } from './progress.js';
import { PLACES } from './valley.js';
import { learningRules } from './rules.js';

const terms=(q,n)=>[q.serial,q.npc,q.key,q.units,n,q.due].join('/');
const bundle=q=>q.units+' '+GOODS[q.key].name.toLowerCase();
const offered=q=>q.log.messages.find(m=>m.act.kind==='offer');
const signed=q=>!!q.held;
const deliveryXP=13;
const closed=(id,day)=>'agreement-'+id+'-'+day;

function record(w,p,q,result){
  p.lastPact={who:q.name,day:w.day,kind:result,key:q.key,units:q.units,amount:q.held};
  p.pact=null;
  if(result==='kept'){
    encounter(w,p,q.npc,.75,0,.6);
    p.stats.orders++;p.stats.trade++;gain(p,deliveryXP,'contracts');
    event(w,'coin',p,'Agreement kept · '+q.held+' crowns',p.id);
  }else if(signed(q)){
    w.market[q.site].coin+=q.held;
    if(result==='interrupted'){
      event(w,'talk',p,q.name+' was still resting at dawn. Agreement cancelled. No trust lost.',p.id);
      return;
    }
    const broken=result==='late';
    encounter(w,p,q.npc,broken?-.82:-.22);
    event(w,'talk',p,q.name+(broken?' waited until dawn. Your delivery never came.':' will ask someone else.'),p.id);
  }
}
// A household cannot owe a delivery to a closed post. Release escrow
// once at the committed boundary without a breach or relationship change.
export function closePost(w,id){
  for(const p of Object.values(w.players)){
    bereave(p.story,id,w.day);
    const q=p.pact;
    if(q?.npc!==id)continue;
    if(q.held)w.market[q.site].coin+=q.held;
    p.lastPact={who:q.name,day:w.day,kind:'closed',key:q.key,units:q.units,amount:q.held};
    p.pact=null;
  }
}
export function expirePacts(w){
  for(const p of Object.values(w.players)){
    const q=p.pact;
    if(!q||q.due>w.day)continue;
    // Only a confirmed pause excuses a missed handoff. Sleep, travel and
    // the player's own absence do not close the post.
    record(w,p,q,!signed(q)?'unsigned':unavailable(w,q.npc)?'interrupted':'late');
  }
}
// One donated unit goes straight to the stall and can change its next bid.
export function deliveryTerms(key,stock){
  const units=stock<4?3:2,base=GOODS[key].price;
  return {units,wage:Math.ceil(base*units*(stock<4?2.15:1.64))};
}
export function openWork(w,p,npc) {
  if(gone(w,npc))return null;
  const r=response(w,p,npc);
  if(!r||p.pact||p.orders.includes(closed(npc,w.day))||w.trial)return null;
  const place=w.market[r.site],stock=place[r.need];
  const {units,wage}=deliveryTerms(r.need,stock);
  const due=w.day+2;
  const raise=Math.ceil(wage*1.28);
  if(place.coin<wage||w.residents[npc].task==='rest')return null;
  return {site:r.site,key:r.need,units,wage,raise,due,name:r.name,npc};
}
// Reading an offer uses this day's opportunity. Bind its displayed terms
// before issuing the pact, even though signing comes later.
const reviewTerms=q=>[q.npc,q.name,q.site,q.key,q.units,q.wage,q.raise,q.due].join('/');
export const reviewAction=(q,day)=>({kind:'contract',npc:q.npc,action:'read',day,terms:reviewTerms(q)});
export function contractGoal(w,p) {
  const q=p.pact;
  if(!q)return null;
  const text=signed(q)?'Deliver '+bundle(q)+' · '+deliveryStock(p,q.site,q.key)+'/'+q.units+' eligible · before dawn on day '+q.due:
    'Read the terms with '+q.name+' at '+PLACES[q.site].name;
  return {site:q.site,point:residentSpot(w,q.npc),title:q.name+' · '+(q.held||q.wage)+' crowns',text};
}
export function negotiate(w,p,a,closeEnough,archived=false){
  if(gone(w,a.npc))return fail('This post has closed.');
  const q=p.pact;
  // Withdrawal may be sent back from the journal. Nothing else is remote.
  if(q&&a.id===q.serial&&a.npc===q.npc&&a.action==='release'){
    if(!signed(q)){
      q.log=speak(q.log,p.id,w.tick,'decline',{kind:'refuse',offer:offered(q).id});
    }
    record(w,p,q,signed(q)?'withdrawn':'unsigned');
    return pass(signed(q)?'The purse goes back. You gave notice in time.':'You pass the work to another traveller.',
      {receipt:true,title:signed(q)?'Notice given':'Offer declined'});
  }
  if(!closeEnough||w.trial)return fail('Speak to the resident in person outside a challenge.');
  if(a.action==='read'){
    const offer=openWork(w,p,a.npc);
    if(!offer||a.day!==w.day)return fail('Ask again when there is work available.');
    // Accepted older recordings had no terms on the read action.
    if((a.terms!==undefined||learningRules(w)&&!archived)&&a.terms!==reviewTerms(offer))
      return fail('The offer changed. Read it again.');
    const issued={...offer,serial:w.serial+1,held:0};
    const until=(issued.due-1)*w.dayLength;
    let log={participants:[issued.npc,p.id],until,messages:[]};
    log=speak(log,issued.npc,w.tick,'bid',{kind:'offer',terms:terms(issued,issued.wage)});
    log=speak(log,p.id,w.tick,'read',{kind:'heard',message:'bid'});
    p.pact={...issued,log};w.serial++;
    p.orders.push(closed(a.npc,w.day));
    return pass('Read the offer. You have given no promise.');
  }
  if(!q||q.serial!==a.id||q.npc!==a.npc)return fail('These terms have changed.');
  const till=w.market[q.site];
  if(a.action==='deliver'){
    if(!signed(q))return fail('Agree on a price first.');
    if(!(p.bag[q.key]>=q.units))return fail('Bring the full delivery of '+bundle(q)+'.');
    if(deliveryStock(p,q.site,q.key)<q.units)return fail('Goods bought at this stall today don’t count. Bring supplies from elsewhere.');
    const willing=response(w,p,q.npc)?.agrees;
    const before=till[q.key],payment=p.bag.coin+q.held;
    if(!Number.isSafeInteger(payment))return fail('Make room for the payment first.');
    till[q.key]+=q.units;
    // Only the public stock change belongs on the board. Preserve the
    // private offer and escrow if the stall cannot enter the delivery.
    if(!noteMarket(w,q.site,q.key,q.units,'agreement')){
      till[q.key]=before;
      return fail('The stall cannot record the delivery. You keep the goods.');
    }
    p.bag[q.key]-=q.units;p.bag.coin=payment;
    record(w,p,q,'kept');
    // A finished delivery can change what a person is willing to share.
    // Nothing changes hands again until the traveller asks.
    const offer=!willing&&response(w,p,q.npc);
    return pass(q.name+' takes '+bundle(q)+'. You receive '+q.held+' crowns.',
      {receipt:true,title:'Delivery received',xp:deliveryXP,
        ...offer?.agrees&&!offer.retryAt?{giftUnits:offer.units}:{}});
  }
  if(signed(q)||!['sign','raise'].includes(a.action))return fail('Read the current offer.');
  const higher=a.action==='raise',price=higher?q.raise:q.wage;
  if(a.price!==price||till.coin<q.wage)return fail('The market cannot back those terms. You have not signed.');
  let log=q.log;
  if(higher){
    // The resident weighs need, past treatment, available cash and the
    // player's bargaining skill again when they hear the counteroffer.
    const r=response(w,p,q.npc);
    const life=readExperience(w.residents[q.npc].life,residentTime(w));
    const relation=life.encounters.find(e=>e.other===p.id);
    const trust=r.favoured||(skill(p,'bargain')&&r.margin>-.18);
    const willPay=till.coin>=price&&!((relation?.pressure||0)>.4)&&
      (till[q.key]<4||trust)&&(relation?.grievance||0)<.5&&w.residents[q.npc].task!=='rest';
    log=speak(log,p.id,w.tick,'more',{kind:'offer',replaces:'bid',terms:terms(q,price)});
    log=speak(log,q.npc,w.tick,'reply',{kind:'heard',message:'more'});
    log=speak(log,q.npc,w.tick,'verdict',{kind:willPay?'promise':'refuse',offer:'more'});
    if(!willPay){
      record(w,p,q,'declined');
      return pass(q.name+' withdraws the offer.',{title:'Price refused',speech:'I can’t go that high. I’ll ask again tomorrow.'});
    }
  }else log=speak(log,p.id,w.tick,'sign',{kind:'promise',offer:'bid'});
  const deal=negotiationAt(log,w.tick);
  if(deal.state!=='agreed'||deal.proposal.terms!==terms(q,price)||till.coin<price)return fail('No price agreed.');
  till.coin-=price;q.held=price;q.log=log;
  event(w,'talk',p,q.name+' set aside '+price+' crowns.',p.id);
  return pass('Agreed · '+bundle(q)+' for '+price+' crowns. Deliver before dawn on day '+q.due+'.');
}
export function validPact(w,p){
  const q=p.pact;
  if(!q)return q===null;
  const r=response(w,p,q.npc);
  if(!r||q.key!==r.need||q.site!==r.site||r.name!==q.name||!Number.isSafeInteger(q.due)||q.due<=w.day||q.due>w.day+2||
    ![2,3].includes(q.units)||!Number.isSafeInteger(q.serial)||q.serial<1||q.serial>w.serial||
    Math.ceil(GOODS[q.key].price*q.units*(q.units===3?2.15:1.64))!==q.wage||Math.ceil(q.wage*1.28)!==q.raise||
    ![0,q.wage,q.raise].includes(q.held)||q.log?.participants?.length!==2||
    q.log.participants[0]!==q.npc||q.log.participants[1]!==p.id||q.log.until!==(q.due-1)*w.dayLength)return false;
  const deal=negotiationAt(q.log,w.tick);
  return deal.state===(signed(q)?'agreed':'open')&&deal.proposal?.terms===terms(q,q.held||q.wage)&&
    deal.proposal?.by===(q.held===q.raise?p.id:q.npc)&&offered(q)?.id==='bid'&&
    q.log.messages.some(m=>m.speaker===p.id&&m.act.kind==='heard'&&m.act.message==='bid');
}
