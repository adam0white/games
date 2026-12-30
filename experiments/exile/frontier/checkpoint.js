// Files and storage snapshots cross a boundary. Validate the world before it
// can be used as a save, in the scene or during a server wake-up. Network
// players send only intents. No room accepts a player-supplied world.
import { fieldWork } from './tools.js';
import { validDispatches } from './dispatch.js';
import { validSites } from './construction.js';
import { harvestTime, validTraining } from './training.js';
import { validPantry } from './road-kitchens.js';
import { validAnnals, validYears } from './annals.js';
import { customId } from './story/customs.js';
import { validFields } from './village-fields.js';
import { validCalendar, pulse, workday } from './workdays.js';
import { validRace } from './millrace.js';
import { validRoads, wayfarer } from './wayfarers.js';
import { validMarshBell } from './marsh-bell.js';
import { validConsumption, DAILY_RECEIPTS, roadPay } from './market-needs.js';
import { validLedger } from './orbs.js';
import { validVisits } from './errands.js';
import { validOrchard } from './nature-jays.js';
import { atSea } from './tidewater.js';
import { validFleet } from './navigation.js';
import { validTreaty } from './story/treaty.js';
import { validPact } from './contracts.js';
import { validPurchase } from './purchases.js';
import { validSounders } from './sounder.js';
import { validInquest } from './story/inquest.js';
import { validCoatAccounts } from './story/coat.js';
import { validGifts } from './story/notch.js';
import { CAST, cast, journal, validHousehold } from './story/index.js';
import { FOE_NAMES } from './combat.js';
import { TRIALS, CIRCUIT, trialDuration, validFinish } from './challenges.js';
import { GOODS, WORKS, SKILLS, inventions, hasRecipe, BASE_GEAR, itemSpec } from './progress.js';
import { PLACES, LIMIT, hallAt, geography } from './valley.js';
import { DIFFICULTIES, DAY_LENGTH, PARTY_DAY, HZ, validSteps } from './mechanics.js';
import { TRADE_SITES, roster, response, validSlip, validFreight, validWagonReceipt } from './economy.js';
import { validCart } from './cart.js';
import { peal } from './vaults.js';
import { LEARNING_HF, currentRules, learningRules } from './rules.js';

export const MAX_FILE=1024*1024;
export { LEARNING_HF };
const fields=(o,keys,test)=>record(o)&&keys.every(k=>test(o[k]));
const record=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const list=(a,limit=1024)=>Array.isArray(a)&&a.length<=limit;
const text=x=>typeof x==='string';
const finite=Number.isFinite;
const owns=(o,k)=>text(k)&&Object.hasOwn(o,k);
const coords=q=>q&&finite(q.x)&&finite(q.z)&&(Math.abs(q.x)<=LIMIT||hallAt(q.x))&&Math.abs(q.z)<=LIMIT;
const count=o=>fields(o,Object.keys(GOODS),nat);
const validIds=(a,ok)=>list(a)&&new Set(a).size===a.length&&a.every(ok);
function check(ok){
  if(!ok)throw new Error('This valley could not be loaded.');
}
function data(x,d=0){
  check(d<=24);
  if(typeof x==='number')check(finite(x));
  else if(text(x))check(x.length<=4096&&!/[<>\x00]/.test(x));
  else if(Array.isArray(x)){
    check(x.length<=2048);
    for(const value of x)data(value,d+1);
  }else if(record(x))for(const [k,v] of Object.entries(x)){
    check(k.length<=256&&!/[<>\x00]/.test(k)&&!(k in Object.prototype)&&k!=='prototype');
    data(v,d+1);
  }
}
function validGear(w,g){
  return record(g)&&text(g.id)&&text(g.name)&&text(g.maker)&&
    (owns(BASE_GEAR,g.type)||text(g.type)&&hasRecipe(w,g.type))&&itemSpec(g).slot&&
    (itemSpec(g).master?g.teacher===wayfarer(w.seed,itemSpec(g).master).name:g.teacher===undefined)&&
    nat(g.day)&&g.day>=1&&g.day<=w.day&&nat(g.wear)&&g.wear<=100&&nat(g.grade)&&g.grade<=4;
}
function traveller(w,p,id,appearance){
  check(/^p[1-6]$/.test(id)&&p.id===id&&text(p.title)&&typeof p.online==='boolean'&&(coords(p)||atSea(p.x)&&finite(p.x)&&finite(p.z))&&coords(p.horse));
  check(validSteps(w,p));
  check(p.recovering===undefined||p.recovering===true);
  check(p.lastPractice===undefined&&p.smithOffer===undefined); // Seat projections only.
  check(nat(p.horseDue)&&(!p.horseDue||!p.mounted)&&(p.horsePath===undefined||list(p.horsePath,20)&&p.horsePath.every(coords)));
  check(p.horseDetour===undefined||p.horseDetour===true&&p.horseDue>0);
  check(finite(p.wetness)&&p.wetness>=0&&p.wetness<=1);
  check(fields(p,['health','stamina','hunger','warmth'],n=>finite(n)&&n>=0&&n<=100)&&fields(p,['yaw','speed','until','since'],finite));
  check(record(p.look));
  const look=appearance(p.look);
  check(Object.entries(look).every(([k,v])=>v===p.look[k])&&
    Object.hasOwn(look,'alias')===Object.hasOwn(p.look,'alias')&&
    Object.hasOwn(look,'scarfDye')===Object.hasOwn(p.look,'scarfDye'));
  check(count(p.bag)&&nat(p.xp)&&record(p.practice)&&record(p.stats)&&record(p.records)&&record(p.worn));
  check(validSlip(w,p)&&validWagonReceipt(w,p));
  if(p.purchases!==undefined)check(record(p.purchases)&&Object.entries(p.purchases).every(([key,r])=>
    key!=='coin'&&owns(GOODS,key)&&record(r)&&Object.keys(r).length===2&&validPurchase(r)));
  check(record(p.bought)&&Object.entries(p.bought).every(([key,n])=>{
    const [site,item,...rest]=key.split('/');
    return !rest.length&&TRADE_SITES.includes(site)&&item!=='coin'&&owns(GOODS,item)&&nat(n)&&n>0;
  }));
  check(fields(p,['orders','visited','helped','artifacts','tradeToday','duelled','finds'],a=>list(a)&&a.every(text)));
  check(validIds(p.skills,k=>SKILLS.some(s=>s.id===k))&&validIds(p.visited,k=>owns(PLACES,k)));
  check(list(p.gear,24)&&validIds(p.gear.map(g=>g.id),text)&&p.gear.every(g=>validGear(w,g)));
  for(const [slot,key] of Object.entries(p.worn))check(p.gear.some(g=>g.id===key&&itemSpec(g).slot===slot));
  if(p.duel)check(p.duel!==id&&owns(w.players,p.duel)&&w.players[p.duel].duel===id);
  if(!learningRules(w))check(!Object.hasOwn(p.practice,'stonePick'));
  if(p.work&&!(w.lived===1&&Object.hasOwn(p.work,'build'))){
    const {key,nibble,fast}=p.work;
    check(nat(key)&&nat(nibble));
    if(learningRules(w)){
      const node=geography(w.seed).nodes[key];
      check(node);
      const job=fieldWork(w,p,node.kind);
      if(job){
        // A practice update may have changed speed since the work began.
        const ticks=p.until-p.since;
        const duration=ability=>Math.ceil(job.seconds*harvestTime({training:{skills:{field:{ability}}}})*HZ);
        check(!job.blocked&&job.fast===fast&&nibble===p.until&&p.until>w.tick&&nat(p.since)&&p.since<=w.tick&&
          p.online&&p.motion===(fast?'work':'gather')&&ticks>=duration(1000)&&ticks<=duration(0));
      }
    }
  }
  if(p.attack)check(fields(p.attack,['at','damage','yaw','reach'],finite));
  const s=p.story;
  check(validHousehold(s,p,w));
  check(s.household===Number(id.slice(1))-1&&s.name===p.title&&s.seed===w.seed&&s.difficulty===w.difficulty&&nat(s.generation)&&s.generation>=1&&
    nat(s.age)&&s.age>=18&&nat(s.day)&&s.day<=w.day&&nat(s.turn)&&record(s.decisions)&&record(s.ties)&&record(s.endings)&&
    list(s.kin)&&list(s.lineage)&&list(s.history)&&(!s.partner||!s.kin.includes(s.partner)));
  if(look.alias&&s.generation===1)check(p.title===look.alias||p.title===look.alias+' '+id.slice(1));
  check(validPact(w,p));
  const last=p.lastPact;
  check(last===null||record(last)&&text(last.who)&&nat(last.day)&&last.day<=w.day&&
    ['kept','declined','withdrawn','late','unsigned','closed','interrupted'].includes(last.kind)&&owns(GOODS,last.key)&&
    nat(last.amount)&&[2,3].includes(last.units));
  cast(s);
  journal(s,{...p,day:w.day,season:w.season,built:w.built,tech:w.tech});
}
export function parseWorld(raw,revision,appearance,fullRevision=revision){
  check(text(raw)&&raw.length<=MAX_FILE);
  const w=JSON.parse(raw);
  check((w?.version===revision||w?.version===fullRevision)&&owns(DIFFICULTIES,w.difficulty)&&nat(w.seed)&&w.seed<=0xffffffff&&
    nat(w.day)&&w.day>0&&nat(w.tick)&&nat(w.dayTime)&&
    (w.dayLength===DAY_LENGTH||w.dayLength===PARTY_DAY&&learningRules(w))&&
    w.dayTime<w.dayLength&&w.tick===(w.day-1)*w.dayLength+w.dayTime&&nat(w.serial)&&nat(w.seq));
  data(w);
  check(w.lived===undefined||w.lived===1&&w.version===fullRevision&&w.version!==revision);
  // Early practice used a 5.2 resident clock without a traveller. Only a
  // full, lived valley can carry a camp edition or a newer engine.
  check(learningRules(w)||w.rules===undefined&&
    (w.hf===undefined||w.hf===LEARNING_HF&&w.version===fullRevision&&w.version!==revision));
  check(record(w.players)&&record(w.regrow)&&record(w.stores)&&nat(w.stores.grain)&&
    fields(w.built,Object.keys(WORKS),v=>nat(v)&&v<=3)&&validIds(w.tech,k=>owns(inventions(w),k))&&
    fields(w.market,TRADE_SITES,count)&&finite(w.flood)&&finite(w.naturalFlood));
  check(validAnnals(w)&&validYears(w,TRADE_SITES));
  check(w.version===revision?w.kitchens===undefined:validPantry(w,TRADE_SITES));
  check(list(w.events,28)&&list(w.herds,32)&&list(w.enemies,96)&&list(w.shots,256)&&list(w.fires,256));
  check(w.herds.every(a=>coords(a)&&coords(a.home)&&['sheep','deer','boar'].includes(a.kind))&&
    w.enemies.every(e=>coords(e)&&coords(e.home)&&owns(FOE_NAMES,e.kind)&&finite(e.health)));
  for(const id of ['mine','ruins']){
    const h=w.halls[id],seq=peal(w.seed,id);
    check(list(h.lit,seq.length)&&h.lit.every((k,i)=>k===seq[i])&&record(h.returns));
  }
  const team=Object.entries(w.players);
  check(team.length<=6);
  check(w.custom===undefined||w.lived===1&&team.length===1&&team[0][0]==='p1'&&customId(w.custom));
  for(const [id,p] of team){
    traveller(w,p,id,appearance);
    check(validTraining(p,w.lived));
    check(validFinish(w,p.lastTrial));
    check(validCart(w,p));
    if(w.version===revision){
      const s=p.story;
      check(s.memorial===undefined&&!p.wagonReceipt?.closed&&!p.wagonReceipt?.resting&&!['closed','interrupted'].includes(p.lastPact?.kind)&&
        !Object.values(s.ties).some(t=>t.state==='widowed')&&!s.lineage.some(g=>g.late||g.table?.outcome==='closed')&&
        !s.legacy?.letter?.filed&&s.legacy?.letter?.answer!=='file');
    }
  }
  check(validSites(w));
  check(validRace(w));
  check(validMarshBell(w,TRADE_SITES,DAILY_RECEIPTS));
  check(validRoads(w,w.version!==revision)&&validConsumption(w,TRADE_SITES)&&validFleet(w)&&validOrchard(w)&&validVisits(w));
  check(validDispatches(w));
  const player=id=>owns(w.players,id);
  check(record(w.marks)&&Number.isSafeInteger(w.bellAt)&&w.bellAt>=-1&&w.bellAt<=w.tick);
  for(const id of ['summit','falls']){
    const m=w.marks[id];
    check(m===null?w.bellAt<0:record(m)&&nat(m.at)&&m.at<=(w.bellAt<0?w.tick:w.bellAt)&&owns(w.players,m.by));
    // Older marks have no depth. The ford bed is 39 cm below low water, with up to 95 cm of flood.
    if(m&&Object.hasOwn(m,'cm'))check(id==='falls'&&nat(m.cm)&&m.cm>=39&&m.cm<=134);
  }
  for(const [,p] of team)for(const [id,r] of Object.entries(p.records)){
    check(owns(TRIALS,id)&&record(r)&&nat(r.wins)&&r.wins>0&&finite(r.best)&&r.best>0&&
      r.best<=trialDuration(w,id)&&nat(r.day)&&r.day>0&&r.day<=w.day&&typeof r.pennant==='boolean');
  }
  if(w.relief!==undefined){
    const r=w.relief;
    check(record(r)&&nat(r.day)&&r.day>0&&r.day<=w.day&&nat(r.saved)&&r.saved<=22&&
      typeof r.ferry==='boolean'&&typeof r.raid==='boolean');
  }
  if(w.trial){
    const t=w.trial;
    check(owns(TRIALS,t.id)&&validIds(t.members,player)&&t.members.length>0&&
      nat(t.start)&&t.start<=w.tick&&t.until===t.start+trialDuration(w,t.id)*HZ&&t.until>w.tick&&
      finite(t.integrity)&&t.integrity>0&&t.integrity<=100&&typeof t.scarred==='boolean'&&
      nat(t.wave)&&t.wave<=3&&nat(t.next)&&(!t.next||t.next>w.tick||t.id!=='raid'));
    for(const ledger of [t.carrying,t.points])check(fields(ledger,t.members,nat)&&Object.keys(ledger).length===t.members.length);
    const loads=Object.values(t.carrying);
    check(t.need===7+3*(t.members.length-1)&&nat(t.saved)&&loads.every(n=>n<=3)&&
      t.saved+loads.reduce((n,count)=>n+count,0)<=t.need);
    check(validIds(t.crew,id=>id==='mara'||id==='ivo')&&list(t.carts,2));
    const due=t.id==='ferry'?t.crew.map((who,i)=>({who,at:t.start+(20+7*i)*HZ})).filter(q=>q.at>w.tick):[];
    check(t.carts.length===due.length&&t.carts.every((q,i)=>q?.who===due[i].who&&q.at===due[i].at));
    // The final beacon lights in a command. Its award arrives on the next
    // tick. A file or a room checkpoint can legitimately fall between them.
    check(list(t.route,CIRCUIT.length)&&t.route.length===CIRCUIT.length&&t.route.every((k,i)=>k===CIRCUIT[i]));
    check(nat(t.step)&&t.step<=(t.id==='relay'?CIRCUIT.length:0));
    if(t.id==='relay')check(Object.values(t.points).reduce((a,b)=>a+b,0)===t.step);
  }
  check(list(w.offers,6)&&validIds(w.offers.map(o=>o.owner),player)&&validIds(w.offers.map(o=>o.id),nat)&&
    w.offers.every(o=>owns(GOODS,o.want)&&nat(o.amount)&&o.amount>=1&&o.amount<=100&&TRADE_SITES.includes(o.site)&&
      nat(o.until)&&o.until>w.day&&o.until<=w.day+2&&(o.piece===undefined?
        owns(GOODS,o.key)&&o.key!=='coin'&&o.key!==o.want&&nat(o.count)&&o.count>=1&&o.count<=20:
        !('key' in o)&&!('count' in o)&&o.want==='coin'&&validGear(w,o.piece))));
  check(validLedger(w,TRADE_SITES));
  const c=w.caravan;
  check(c.resting===undefined||w.version!==revision&&c.resting===true&&c.arrived===true&&c.recalled===true);
  check(list(c.consignments,6)&&validIds(c.consignments.map(o=>o.id),player)&&c.consignments.every(o=>!c.arrived&&validFreight(w.day,o.price)));
  check(nat(c.count)&&list(c.route,6)&&c.key===(w.day%2?'wool':'grain')&&
    ['hill,camp,crossing,mill','hill,camp,crossing,falls,fort,mill'].includes((w.day%2?c.route:[...c.route].reverse()).join(',')));
  const {hourTicks,shift}=workday(w);
  for(const {id} of CAST){
    const r=w.residents[id],life=r.life;
    if(r.purse!==undefined)check(currentRules(w)&&id==='mara'&&w.built.granary>0&&w.day>1&&nat(r.purse)&&
      r.purse<=Math.min(DAILY_RECEIPTS,(w.day-1)*roadPay));
    check(validCalendar(w,r,id)&&!Object.hasOwn(r,'callAgain')&&!Object.hasOwn(r,'cannotFerry')&&nat(r.restUntil));
    for(const t of [r.restUntil===0?undefined:r.restUntil,r.finish])if(t!==undefined)
      check(nat(t)&&t>w.tick&&t%pulse===0&&t<=w.tick-w.dayTime+14*hourTicks);
    check(!r.restUntil||!r.contribution&&['rest','seek'].includes(r.task));
    check(!r.finish||!r.restUntil&&r.finish-w.tick<=shift&&r.finish>=w.tick-w.dayTime+shift&&
      r.task===roster[id][2]&&r.contribution===0&&!w.visits[id]);
    if(r.deferred!==undefined){
      const q=r.deferred;
      check(q&&nat(q.day)&&q.day>=2&&[w.day,w.day-1].includes(q.day)&&[0,2,3].includes(q.units)&&
        (q.day!==w.day||q.units===r.contribution&&!r.finish));
    }
    check((r.pickup===null||r.task==='seek'&&TRADE_SITES.includes(r.pickup))&&list(life.attempts,32));
    check(list(life.play,8)&&list(life.recollections,16)&&list(life.rules,32)&&list(r.grants)&&list(r.pressed)&&record(life.conditions)&&list(life.practices)&&list(life.encounters)&&list(life.credentials)&&list(life.purposes));
    for(const [,p] of team)check(finite(response(w,p,id).margin));
  }
  check(validCoatAccounts(w,w.version!==revision));
  check(validGifts(w)&&validInquest(w)&&validTreaty(w)&&validSounders(w)&&validFields(w));
  return w;
}
