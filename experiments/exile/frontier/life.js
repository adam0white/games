// Chores, conversations, work sites and journeys. Helpers used by the HUD also
// run on the host before it applies a change. The server never accepts a reward.
import { afloat, fieldWork, toolPrompt } from './tools.js';
import { host } from '../hf/roles.js';
import { board, cartActions, cartTicket } from './cart.js';
import { beginPart, finishPart } from './construction.js';
import { benchTicks, harvestTime } from './training.js';
import { learningRules } from './rules.js';
import { gone, unavailable } from './absence.js';
import { ring, urgent, wakeAt } from './attendance.js';
import { carrierSpot, wayfarer, workshopAsleep } from './wayfarers.js';
import { researchLock } from './learning.js';
import { recordChange } from './annals.js';
import { makeInvitation } from './story/invitations.js';
import { protectTime, clockAt } from './workdays.js';
import { provision, relief, usefulPortions, visibleGain } from './provisions.js';
import { clearWalk, regrowAt } from './fieldwork.js';
import { odaLamb } from './combat.js';
import { saddleDistance } from './horse-path.js';
import { appeal } from './errands.js';
import { jayPrompt, orchardReport } from './nature-jays.js';
import { atSea } from './tidewater.js';
import { seaActions } from './navigation.js';
import { nearStation, hallActions, nearbyDoors } from './vaults.js';
import { hallAt, PLACES, WORKERS, activeBuildings, barleyField, bearing, blocked, distance, findSpace, geography, homeFor, inFootprint, innDoor, roll, siteAt, clamp } from './valley.js';
import { settlement } from './story/treaty.js';
import { decide, entries } from './story/coat-scenes.js';
import { chargeNear, trailActions, clearBarley } from './sounder.js';
import { CAST, cast, benefits, findClue } from './story/index.js';
import { GOODS, WORKS, inventions, buildQuote, craft, debit, funds, formatGoods, gain, give, hand, knows, skill, wear, equipped, recipeQuote } from './progress.js';
import { HZ, busy, players, passenger, pass, fail, event, perform, rise, nightRun, endHorseCall, settleSteps } from './mechanics.js';
import { canSpare, keepFor, openSlip, caravanAt, freightQuote, TRADE_SITES, encounter, residentSpot, requestHelp } from './economy.js';
import { surveyActions } from './survey.js';
import { trialGoal, trialAction, TRIAL_REACH } from './challenges.js';

// The longhouse uses indoor coordinates. Only its chest shares the camp's
// household choices. Keep outdoor interactions on the physical map.
const storySite=(w,p)=>hallAt(p.x)==='inn'&&nearStation(w.seed,p,'storage')?'camp':siteAt(p);
export const context=(w,p)=>({orchard:orchardReport(w),activeContract:!!p.pact,day:w.day,season:w.season,site:storySite(w,p),bag:p.bag,tech:w.tech,
  stats:p.stats,built:w.built,difficulty:w.difficulty,visited:p.visited,finds:p.finds,
  ...(p.story.pledge?.goods?{reserved:Object.entries(p.story.pledge.goods).some(([k,n])=>!canSpare(p,k,n))}:{})});
// A resident on a supply run can speak from the road. Their home stall
// cannot receive goods at a different village. An in-person appeal still
// uses visitSpot at home and can receive the requested gift.
export const byWorker=(w,p,id)=>{
  const point=w.postTraffic?.[id]?.point;
  return !!point&&!gone(w,id)&&distance(p,point)<=5.2;
};
export const recordAt=(w,p,id)=>gone(w,id)&&entries(w,p,context(w,p)).some(q=>q.npc===id&&q.record);
export const byRecord=(w,p,id)=>{
  const desk=WORKERS.find(n=>n.id===id);
  return !!desk&&siteAt(p)===desk.site&&distance(p,desk)<=5.2&&recordAt(w,p,id);
};
export const nearby=(w,p,id)=>{
  if(gone(w,id))return false;
  if(hallAt(p.x))return id==='home'&&nearStation(w.seed,p,'storage');
  if(w.postTraffic?.[id]?.point)return false;
  const spot=id==='home'?homeFor(id,w):residentSpot(w,id);
  return !!spot&&siteAt(p)===(spot.site||'camp')&&distance(p,spot)<=5.2;
};
const knownSites=new Set(Object.keys(PLACES));
export function storyChoice(w,p,{npc,choice}){
  const paper=byRecord(w,p,npc);
  if(!paper&&!nearby(w,p,npc))return fail('Move closer to the speaker.');
  const asleep=(npc==='dena'||npc==='lev')&&wakeAt(w,npc);
  if(asleep&&!urgent(w,p,npc,{kind:'choice',npc,choice}))return fail('The speaker is asleep. Check when they expect to wake.');
  const oldGen=p.story.generation,opening=p.story.opening;
  const result=decide(w,p,npc,choice,context(w,p));
  if(!result.ok)return result;
  if(paper)result.paper=true;
  if(asleep)ring(w,npc);
  debit(p.bag,result.cost);give(p.bag,result.reward);
  if(result.xp)gain(p,result.xp,'story');
  if(!paper&&Object.hasOwn(w.residents,npc)&&result.xp)encounter(w,p,npc,.3);
  if(p.story.generation!==oldGen){
    settleSteps(w,p);
    p.title=p.story.name;
    p.look={...p.look,hair:(p.look.hair+3)%7,style:p.look.style==='braid'?'crop':'braid'};
  }
  if(!opening){
    if(p.story.opening==='grain')w.market.camp.grain+=3;
    if(!paper&&p.story.opening==='cart')encounter(w,p,'mara',.7);
  }
  if(result.topic==='personal'){
    const note=makeInvitation(w,p.story,npc,protectTime);
    if(note)result.message+=' '+note;
  }
  if(result.signal)event(w,result.signal.kind,p,result.signal.text,p.id);
  if(result.ending)p.stats.charters++;
  return result;
}
export function askResident(w,p,{npc,method,visit,units}){
  if(unavailable(w,npc))return fail('They’re resting. Try again later.');
  if(!nearby(w,p,npc)||!Object.hasOwn(w.residents,npc))return fail('Move closer to the speaker.');
  if((visit!==undefined||method==='pass')&&(!Number.isSafeInteger(visit)||appeal(w,p,npc)?.at!==visit))
    return fail('That request has ended.');
  const result=requestHelp(w,p,npc,method,units);
  if(result.error)return fail(result.error);
  event(w,'talk',p,'',p.id);
  return pass(result.message,{receipt:true,...result});
}
export function collectable(w,p,key){
  const n=Number.isSafeInteger(key)&&geography(w.seed).nodes[key];
  if(!n||distance(p,n)>(n.kind==='fish'?4.5:3.45)||(w.regrow[key]||0)>w.tick)return null;
  return n;
}
const toolMatches=(p,k)=>k==='wood'&&hand(p).kind==='axe'||['iron','stone'].includes(k)&&hand(p).kind==='pick';
const fieldSeconds=(p,key,job,fast)=>(job?.seconds??(fast?.54:key==='iron'?1.55:1.02))*harvestTime(p);
function yieldFor(w,p,k,job,fast){
  if(job)return job.amount;
  const fish=k==='fish';
  const bonus=(skill(p,'glean')&&['grain','herb'].includes(k))||(skill(p,'mason')&&['iron','stone'].includes(k))||fish&&skill(p,'angler');
  return (GOODS[k].amount+Number(bonus)+benefits(p.story).harvest+(fast?2:0))*(fish&&w.built.boat?2:1);
}
const gatherEffort=5;
// A stall can quote hand work. Skip casts, locked seams and tools that wear.
export function handHarvest(w,p,key){
  if(!['wood','stone','grain','herb'].includes(key)||toolMatches(p,key))return null;
  const job=fieldWork(w,p,key);
  const ticks=Math.ceil(fieldSeconds(p,key,job,false)*HZ);
  return {amount:yieldFor(w,p,key,job,false),seconds:ticks/HZ,stamina:gatherEffort,
    hours:Math.round(24*(regrowAt(w,key)-w.tick)/w.dayLength)};
}
export function gather(w,p,key){
  const n=collectable(w,p,key);
  if(!n)return fail('Move closer or find another patch.');
  if(players(w).some(q=>q.work?.key===key))return fail('Someone is working here.');
  const job=fieldWork(w,p,n.kind);
  if(job&&afloat(w,p))return fail('Stand on dry ground to work.');
  if(job?.blocked)return fail('Equip a pick to mine iron.');
  const fast=job?.fast??toolMatches(p,n.kind),fish=n.kind==='fish',run=fish&&nightRun(w);
  if(p.mounted)return fail('Dismount to work.');
  if(p.stamina<gatherEffort)return fail('Catch your breath.');
  if(p.swimming&&!p.sailing)return fail('Stand on the bank or use a boat.');
  p.stamina-=gatherEffort;p.yaw=bearing(p,n);p.block=false;
  let delay=fish?1.2+roll(w.seed,w.tick,n.key)*1.54:fieldSeconds(p,n.kind,job,fast);
  // Set both deadlines at the cast. First light cannot shorten a live bite.
  if(run)delay*=.65;
  const working=job?job.fast:fast||['wood','stone','iron'].includes(n.kind);
  perform(w,p,fish?'fish':working?'work':'gather',delay);
  p.work={key,nibble:p.until,fast};
  if(fish)p.until+=Math.round(HZ*(run||skill(p,'angler')||w.difficulty==='hearth'?2.8:1.44));
  event(w,fish?'cast':'gather',p,'',p.id,{item:n.kind});
  return pass(fish?'Wait for a tug, then reel in.':'');
}
function harvest(w,p,n){
  const k=n.kind,fish=k==='fish',fast=p.work.fast;
  const job=fieldWork(w,p,k);
  // A flood can reach the bank while work is in progress.
  if(job&&(job.blocked||afloat(w,p)||job.fast!==fast)){
    p.work=null;p.until=w.tick;
    event(w,'miss',p,'Work stopped. Check your footing and tool.',p.id);
    return;
  }
  const amount=yieldFor(w,p,k,job,fast);
  if(fast)wear(p,'hand',1);
  if(fish)p.stats.fish++;
  host(w)?.travellers?.gathered(p,w.tick-p.since);
  p.stats.harvest++;p.work=null;p.until=w.tick;
  w.regrow[n.key]=regrowAt(w,k);
  give(p.bag,{[k]:amount});gain(p,fish?8:job&&!fast?2:4,k);
  event(w,'take',n,'+'+amount+' '+GOODS[k].name.toLowerCase(),p.id,{item:k,amount,key:n.key});
  return pass();
}
export function reel(w,p){
  const n=p.work&&collectable(w,p,p.work.key);
  if(!n||n.kind!=='fish')return fail('Cast a line first.');
  if(w.tick<p.work.nibble){p.work=null;p.until=w.tick;return fail('Too soon. Wait for the float to dip.');}
  return harvest(w,p,n);
}
export function workStep(w,p){
  if(!p.work)return;
  if(p.work.build)return finishPart(w,p);
  const n=collectable(w,p,p.work.key);
  if(!n){p.work=null;p.until=w.tick;return;}
  if(n.kind==='fish'&&w.tick===p.work.nibble)event(w,'nibble',n,'Reel now!',p.id);
  if(w.tick<p.until)return;
  if(n.kind==='fish'){
    event(w,'miss',n,'The trout slipped away. Cast again.',p.id);p.work=null;
  }else harvest(w,p,n);
}
// The horse takes a real measure. Keep cargo out of this gesture even
// when a quote was opened before the traveller accepted a delivery.
export function canFeedHorse(w,p){
  return p.bag.grain>0&&canSpare(p,'grain',1)&&p.health>0&&!p.mounted&&!p.swimming&&!p.sailing&&
    !p.aboard&&!p.horseDue&&!p.block&&!busy(w,p)&&!hallAt(p.x)&&!atSea(p.x)&&
    !!p.horse&&distance(p,p.horse)<=saddleDistance&&clearWalk(w,p,p.horse);
}
export function feedHorse(w,p,grain){
  if(!canFeedHorse(w,p)||grain!==p.bag.grain)return fail('Stand by your horse with a spare barley.');
  p.bag.grain--;
  perform(w,p,'feed',3.25);
  event(w,'eat',p.horse,'',p.id);
  return pass('Your horse takes the barley.');
}
// The pack shortcut can only spend spare supplies. Requote it on the host
// because a player can accept a job while a previously drawn button is open.
export function warmMeal(w,p){
  if(p.health<=0||p.warmth>=34||p.swimming||p.recovering)return null;
  if(p.bag.meal&&canSpare(p,'meal',1))return {action:{kind:'use',key:'meal',warmMeal:true}};
  const r=recipeQuote(w,p,'meal');
  if(r.lock||!Object.entries(r.cost).every(([k,n])=>canSpare(p,k,n)))return null;
  return {action:{kind:'craft',id:'meal',warmMeal:true},cost:r.cost,amount:r.yield.meal};
}
function useLock(w,p,field=false){
  if(p.health<=0)return 'Wait for help or return to camp.';
  if(p.cart||passenger(p))return p.cart?'Get off the cart first.':'Wait until you land.';
  if(busy(w,p))return field?'Ready in '+(Math.ceil((p.until-w.tick)*10/HZ)/10)+' s.':'Finish your action first.';
}

// A deliberate single serving can spend a promised item after a warning.
// A shortcut or a batch never dips into an agreement or a marked load.
export function useQuote(w,p,key,amount=1){
  const item=provision(p,key);
  if(!item)return null;
  const stock=p.bag[key],spare=Math.max(0,stock-keepFor(p,key)),need=usefulPortions(item);
  const room=Math.min(need,spare||Math.min(1,stock));
  const slow=room>1&&(p.swimming&&!p.sailing||danger(w,p));
  const max=slow?1:room;
  const reason=useLock(w,p)||(!stock?'None in your pack.':
    !need?item.heal?'Full health':key==='meal'?'Fed and warm':'Full stomach':
    !Number.isSafeInteger(amount)||amount<1||amount>max?'Choose a new amount.':'');
  if(reason)return {max,reason,slow};
  const gains=amount===1?item.gains:provision(p,key,amount).gains;
  const action={kind:'use',key,amount,stock,day:w.day,gain:gains.map(visibleGain).join('/')};
  if(spare&&key==='meal'&&amount===1&&warmMeal(w,p)?.action.kind==='use')action.warmMeal=true;
  if(!spare){
    const s=openSlip(p),q=p.pact;
    action.claim=[q?.key===key?[q.serial,q.site,q.units].join('/'):'',
      s?.key===key?[s.from,s.to,s.amount,s.sold].join('/'):''].join('|');
  }
  if(p.recovering)action.sheltered=true;
  return {max,gains,action,slow,spare};
}

// Called only when there is nothing ready to eat. Barley can be eaten
// straight away. A raw trout alone never makes a serving.
export function foodSearch(p){
  if(!canSpare(p,'fish',1))return 'Find barley or flatbread';
  return canSpare(p,'herb',1)?'Find barley to eat or cook with trout':'Find barley. Stew also needs yarrow';
}

export function quickUse(w,p,kind){
  const reason=useLock(w,p,true);
  if(reason)return {reason};
  if(p.recovering)return {reason:'Sheltered. Use Pack to end your rest.'};
  // Eating only for warmth is a deliberate Pack choice until the cold warning.
  if(kind==='food'&&p.warmth>=34&&Math.ceil(p.hunger)>=100)return {reason:'Full stomach'};
  const key=kind==='food'&&p.warmth<34&&p.bag.meal&&canSpare(p,'meal',1)?'meal':
    relief(p,kind,k=>canSpare(p,k,1));
  if(!p.bag[key])return {reason:kind==='food'?foodSearch(p)+'.':'No medicine or yarrow.'};
  const q=useQuote(w,p,key);
  if(q.action?.claim)return {reason:GOODS[key].name+' is reserved. Check Pack.'};
  return q;
}

export function use(w,p,item,order){
  // Earlier journeys record single uses without an amount, including
  // fractions of a point and supplies used against the traveller's plans.
  if(order&&Object.keys(order).some(k=>k!=='kind'&&k!=='key'&&k!=='warmMeal')){
    const q=useQuote(w,p,item,order.amount);
    if(!q?.action||Object.keys(order).length!==Object.keys(q.action).length||
       !Object.entries(q.action).every(([k,v])=>order[k]===v))
      return fail(q?.reason||'Your supplies or needs changed. Check Pack.');
    const {amount}=q.action;
    p.bag[item]-=amount;
    for(const g of q.gains)p[g.key]=g.after;
    perform(w,p,'gather',amount/2);event(w,'eat',p,'',p.id);
    const name=GOODS[item].name+(amount>1?' × '+amount:'');
    const result=q.gains.filter(visibleGain).map(g=>g.name+' '+Math.ceil(g.after));
    return pass([name+' used',...result,p.bag[item]+' left'].join(' · '));
  }
  const effect=provision(p,item);
  if(!effect||!(p.bag[item]>0))return fail('None in your pack.');
  if(!effect.helps)return fail(effect.heal?'Already well.':item==='meal'?'Already fed and warm.':'Already fed.');
  p.bag[item]--;
  for(const g of effect.gains)p[g.key]=g.after;
  perform(w,p,'gather',.48);event(w,'eat',p,'',p.id);
  return pass(GOODS[item].name+' used.');
}
export function tend(w,p,id){
  const q=Object.hasOwn(w.players,id)&&w.players[id];
  if(!q?.online||q===p||q.health>0||distance(p,q)>(skill(p,'healer')?6:3))return fail('Move to a fallen companion.');
  rise(w,q,p);perform(w,p,'kneel',.88);return pass('Helped '+q.title+' up.');
}
export function build(w,p,id,rank,offer={}){
  const q=buildQuote(w,p,id),area=activeBuildings(w).find(b=>b.build===id);
  if(!q||siteAt(p)!==q.site)return fail('Visit the work site.');
  if(q.rank!==rank||q.lock)return fail(q.lock||'The project changed. Check the new cost.');
  if(w.lived===1)return beginPart(w,p,q,area,offer);
  if(!funds(p.bag,q.cost))return fail('Bring '+formatGoods(q.cost)+'.');
  if(!area.passable&&q.rank===0&&players(w).some(q=>inFootprint(q.x,q.z,area,.6)))return fail('Leave the building site clear.');
  if(id==='bridge'&&players(w).some(q=>Math.abs(q.x)<10&&Math.abs(q.z)<2))return fail('Clear the span before starting work.');
  debit(p.bag,q.cost);w.built[id]++;
  if(!area.passable)for(const b of [...w.herds,...w.enemies,...Object.values(w.players).map(q=>q.horse)]){
    if(inFootprint(b.x,b.z,area,.65))Object.assign(b,findSpace(w,b.x,b.z,.65));
  }
  recordChange(w,id,w.built[id]);
  gain(p,16,'build');p.stats.build++;
  perform(w,p,'work',1.14);event(w,'build',area,q.name+' · '+w.built[id],p.id);
  return pass(q.name+' complete.');
}
export function research(w,p,id){
  const index=inventions(w),tech=Object.hasOwn(index,id)&&index[id];
  if(!tech||knows(w,id)||tech.parent&&!knows(w,tech.parent))return fail('Choose an available invention.');
  const lock=researchLock(w,p,id);
  if(lock)return fail(lock);
  if(!funds(p.bag,tech.cost))return fail('Gather '+formatGoods(tech.cost)+'.');
  debit(p.bag,tech.cost);w.tech.push(id);gain(p,14,'study');p.stats.research++;
  recordChange(w,id);
  event(w,'idea',p,'New knowledge · '+tech.name,p.id);
  return pass(tech.text);
}
export function repairCost(w,p,site,item){
  if(!item||item.wear>=100||!TRADE_SITES.includes(site))return null;
  return {stone:1,coin:Math.max(1,Math.ceil((100-item.wear)/16)-(site==='camp'?w.built.forge:site==='mine'?2:0))};
}
export function repair(w,p,id,site,offer={}){
  if(!TRADE_SITES.includes(site))return fail('Visit a valley market to repair gear.');
  const item=p.gear.find(g=>g.id===id),cost=repairCost(w,p,site,item);
  if(!cost)return fail('Choose a worn piece from your pack.');
  if(offer.site!==undefined&&offer.site!==site||offer.price!==undefined&&offer.price!==cost.coin)
    return fail('The repair quote changed. Check Equipment again.');
  if(!funds(p.bag,cost))return fail('Bring '+formatGoods(cost)+'.');
  debit(p.bag,cost);w.market[site].coin+=cost.coin;item.wear=100;
  event(w,'build',p,'',p.id);return pass(item.name+' repaired.');
}
export function salvage(w,p,id){
  const item=p.gear.find(g=>g.id===id);
  if(!item||Object.values(p.worn).includes(id))return fail('Unequip the piece first.');
  if(item.orb)return fail('A piece set with an orb cannot be dismantled.');
  p.gear.splice(p.gear.indexOf(item),1);p.bag.stone++;
  return pass(item.name+' dismantled. +1 stone.');
}
export const benchTime=w=>learningRules(w)?benchTicks/HZ:0;
export const benchLabel=w=>benchTime(w)?' · '+benchTime(w)+'s':'';
export function make(w,p,key,smithAt){
  if(smithAt!==undefined&&(key!=='hammer'||!Number.isSafeInteger(smithAt)||
    host(w)?.travellers?.smithOffer?.(p)!==smithAt))
    return fail('The smith can’t teach now. You kept your materials.');
  const error=craft(w,p,key,nearStation(w.seed,p,'craft')?'camp':siteAt(p));
  if(error)return fail(error);
  // One paid batch, as for farm work. Its receipt already queued practice.
  // Leaving the room cannot return the inputs or repeat the output.
  if(learningRules(w))perform(w,p,'work',benchTime(w));
  event(w,'build',p,'',p.id);
  return pass('Made '+(equipped(p,'hand')?.type===key?equipped(p,'hand').name:GOODS[key]?.name||'new equipment')+'.');
}
export function farmState(w){
  if(!w.built.field)return null;
  if(!w.crop)return {label:'Sow 1 barley',action:'sow'};
  if(w.crop.rooted){
    const rooting=learningRules(w)&&w.herds.some(q=>q.id==='sow0'&&q.motion==='root');
    return {label:rooting?'Lift barley · Shoo the sow':'Stand up the barley',action:'lift'};
  }
  if(w.crop.ready<=w.day)return {label:'Reap the field',action:'reap'};
  if(!w.crop.tended)return {label:'Tend the field',action:'water'};
  return {label:'Harvest on day '+w.crop.ready,action:''};
}
export function farm(w,p,id){
  if(!id||siteAt(p)!=='camp'||farmState(w)?.action!==id)return fail('Check the field at camp.');
  if(id==='sow'){
    if(!p.bag.grain)return fail('You need seed grain.');
    p.bag.grain--;
    w.crop={tended:false,ready:w.day+(w.season==='winter'&&!knows(w,'garden')?3:2)};
  }else if(id==='lift'){
    w.crop.rooted=false;
    w.crop.warded=true;
    clearBarley(w);
    perform(w,p,'work',2.25);
    event(w,'gather',p,p.title+' stood the barley up and lashed the stems.');
    return pass('Crop saved. A low brace will hold until harvest.');
  }else if(id==='water'){
    w.crop.tended=true;w.crop.ready=Math.max(w.day+1,w.crop.ready-1);
  }else{
    const amount=(2+w.built.field*2+Number(w.crop.tended)*2)*(w.crop.tended&&skill(p,'orchard')?2:1);
    w.crop=null;give(p.bag,{grain:amount});p.stats.harvest++;gain(p,11,'crop');
    event(w,'take',p,'+'+amount+' barley',p.id,{item:'grain',amount});return pass();
  }
  perform(w,p,'work',1.08);event(w,'gather',p,'',p.id);
  return pass(id==='sow'?'Seed sown.':'Field tended.');
}
export function shear(w,p,id){
  const a=w.herds.find(a=>a.id===id);
  if(a?.kind!=='sheep'||distance(a,p)>3.5||a.sheared>w.day||p.mounted)return fail('Find a woolly sheep on foot.');
  a.sheared=w.day+3;p.bag.wool+=2;p.stats.harvest++;gain(p,6,'sheep');
  perform(w,p,'gather',1);event(w,'shear',a,'+2 wool',p.id);return pass();
}
export function findCache(w,p,id){
  if(!findClue(id)||siteAt(p)!==id||p.finds.includes(id)||distance(p,PLACES[id])>6)return fail('Inspect an unopened cache.');
  p.finds.push(id);gain(p,13,'relic');
  const loot={coin:3,glass:1};
  give(p.bag,loot);event(w,'idea',p,formatGoods(loot),p.id);return pass(findClue(id));
}
export const recoverySeconds=(w,p)=>Math.max(0,Math.ceil((p.hitAt+3*HZ-w.tick)/HZ));
const threatened=(w,p)=>p.duel||chargeNear(w,p)||w.enemies.some(e=>e.health>0&&distance(p,e)<14&&!unavailable(w,e.id));
export function danger(w,p){
  return threatened(w,p)||recoverySeconds(w,p)>0;
}
// Cold damage can renew the injury timer every second. Let a traveller
// sit down after a hit, but leave the sleep and travel checks intact.
export function warmSeat(w,p){
  if(w.trial||p.health<=0||p.mounted||p.swimming||p.aboard||p.block||p.attack||p.work||busy(w,p))return null;
  const door=innDoor(p);
  return door&&!threatened(w,p)?door:null;
}
export function warm(w,p,id){
  const seat=warmSeat(w,p);
  // Projected movement rounds to millimetres. Check wall clearance against
  // the original position only, so the rounded view can still offer a seat.
  if(!seat||seat.site!==id||blocked(w,p.x,p.z,.34))
    return fail('Stand at the inn door on foot, clear of danger.');
  if(p.motion==='warm')return fail('Already warming up.');
  // Face out so the seated traveller's legs clear the wall.
  p.speed=0;p.yaw=Math.atan2(seat.s,-seat.c);
  perform(w,p,'warm',0);
  return pass('Move to stand up.');
}
export function travelCost(w,p,to){
  const quote=cartTicket(w,p,to);
  return quote&&{coin:quote.fare};
}
// Only the importer may reproduce a previously accepted instant journey.
function historicFare(w,p,to){
  if(!knownSites.has(to)||!siteAt(p)||siteAt(p)===to||!p.visited.includes(to))return null;
  const fare=skill(p,'guide')||p.story.opening==='cart'&&to==='camp'?0:1+Math.floor(distance(p,PLACES[to])/82);
  return {coin:Math.max(0,fare-Number(equipped(p,'back')?.orb?.key==='almanac'))};
}
// Show only a blockage at the traveller’s feet. The host checks the
// actual landing place when the cart sets out.
export function cartWait(w,p){
  return p.health<=0?'Recover first':busy(w,p)?'Busy':p.swimming?'Get ashore':
    recoverySeconds(w,p)?'Recovering':threatened(w,p)?'Unsafe here':'';
}
export function journey(w,p,id,fare,action,archived){
  if(!archived||w.lived===1||action.ticks!==undefined){
    if(w.trial||cartWait(w,p))return fail('Get clear of danger and finish the challenge first.');
    return board(w,p,action||{id,fare});
  }
  const cost=historicFare(w,p,id);
  if(!cost)return fail('Travel between two discovered places.');
  if(w.trial||cartWait(w,p))return fail('Get clear of danger and finish the challenge first.');
  // Earlier journey records contain only the destination.
  if(fare!==undefined&&fare!==cost.coin)return fail('The fare changed. Check the price again.');
  if(!funds(p.bag,cost))return fail('Not enough crowns for the fare.');
  const to=PLACES[id],target=findSpace(w,to.x-3,to.z+3,.68);
  if(w.enemies.some(e=>e.health>0&&distance(target,e)<12&&!unavailable(w,e.id)))return fail('The road is unsafe just now.');
  debit(p.bag,cost);w.market.camp.coin+=cost.coin;
  endHorseCall(p,true);
  Object.assign(p,target);p.yaw=bearing(p,to);p.speed=0;p.horse={x:target.x-1,z:target.z+1};
  event(w,'travel',p,'Arrived · '+to.name,p.id);return pass();
}
// The next shepherd's first conversation concerns a different flock.
export function lambName(p,a){
  if(!odaLamb(a)||p.story.generation!==1)return '';
  const choice=p.story.ties?.oda?.first;
  return choice===0?'Magistrate':choice===1?p.title:'';
}
export function interactions(w,p){
  if(p.health<=0)return p.downUntil-w.tick>HZ?[{label:'Return to camp',kind:'rise',since:p.since}]:[];
  if(p.cart)return cartActions(w,p);
  if(p.work){
    if(geography(w.seed).nodes[p.work.key]?.kind==='fish')return [{kind:'reel',label:w.tick>=p.work.nibble?'Reel in!':'Wait for a tug',ready:w.tick>=p.work.nibble}];
    return [];
  }
  if(busy(w,p))return [];
  const list=[];
  const add=(action,point,priority=0)=>list.push({...action,point,rank:distance(p,point)-priority});
  for(const q of players(w)){
    if(q===p)continue;
    if(q.health<=0&&distance(p,q)<=(skill(p,'healer')?6:3))add({kind:'tend',id:q.id,label:'Help '+q.title+' up'},q,24);
    if(q.invite?.to===p.id&&q.invite.until>w.tick&&distance(p,q)<6)add({kind:'duel',id:q.id,label:'Accept bout · '+q.title},q,7);
  }
  if(atSea(p.x)){
    seaActions(w,p,add);
    return list.sort((a,b)=>a.rank-b.rank);
  }
  const ferry=siteAt(p)==='harbour'&&!p.duel&&!w.trial&&!p.swimming;
  if(ferry&&!p.mounted)
    add({kind:'passage',label:'Free ferry · South Roads'},PLACES.harbour,PLACES.harbour.radius+2);
  if(hallAt(p.x)){
    hallActions(w,p,add);
    return list.sort((a,b)=>a.rank-b.rank);
  }
  if(!p.mounted&&!p.duel&&!w.trial)nearbyDoors(w,p,add);
  const seat=warmSeat(w,p);
  if(seat){
    if(p.motion!=='warm')add({kind:'warm',id:seat.site,label:'Warm up at the inn'},seat,8);
    add({kind:'page',page:'camp',id:'inn',label:'Rest at the inn'},seat,6);
  }
  surveyActions(w,p,add);trailActions(w,p,add);
  for(const c of w.carriers){
    if(gone(w,'carrier-'+c.trade))continue;
    const pt=carrierSpot(w,c);
    if(distance(p,pt)<=6){
      const name=wayfarer(w.seed,c.trade).name,sleep=workshopAsleep(w,c.trade);
      const paused=unavailable(w,'carrier-'+c.trade);
      add({kind:'workshop',id:c.trade,label:paused?name+' · resting':sleep?name+' · sleeping':'Talk to '+name},pt,paused||sleep?-6:.4);
    }
  }
  if(w.postTraffic)for(const {id} of WORKERS){
    if(!byWorker(w,p,id))continue;
    const who=cast(p.story).find(c=>c.id===id),sleep=wakeAt(w,id);
    const paused=unavailable(w,id);
    add({kind:'talk',npc:id,label:paused?who.name+' · resting':sleep?who.name+' · sleeping':'Talk to '+who.name},w.postTraffic[id].point,paused||sleep?-6:.4);
  }
  const small=jayPrompt(w,p);
  if(small)add({kind:'orchard',id:small.id,label:small.label},small,9);
  const offer=freightQuote(w,p);
  if(offer)add({kind:'page',page:'freight',id:offer.id,
    label:offer.method==='rig'?'Stranded wagon':'Wagon · '+GOODS[offer.key].name},caravanAt(w),1);
  const trial=trialGoal(w,p);
  if(trial?.action&&distance(p,PLACES[trial.site])<TRIAL_REACH)add({kind:'aid',action:trial.action,label:trialAction(trial)},PLACES[trial.site],17);
  const site=siteAt(p);
  if(site){
    if(findClue(site)&&!p.finds.includes(site)&&distance(p,PLACES[site])<=6)add({kind:'cache',id:site,label:'Inspect the cache'},PLACES[site],5);
    for(const n of WORKERS.concat(settlement(w).speakers)){
      if(n.site!==site)continue;
      if(gone(w,n.id)){
        if(byRecord(w,p,n.id))add({kind:'talk',npc:n.id,label:'Read the record'},n,5);
        continue;
      }
      if(w.postTraffic?.[n.id]?.point)continue;
      const q=residentSpot(w,n.id);
      if(distance(p,q)<=5.2){
        const who=cast(p.story).find(a=>a.id===n.id)||n;
        if(unavailable(w,n.id)){
          add({kind:'talk',npc:n.id,label:who.name+' · resting'},q,-6);
          continue;
        }
        if(wakeAt(w,n.id)){
          const needed=urgent(w,p,n.id);
          add({kind:'talk',npc:n.id,label:needed?'Call '+who.name+' before dawn':who.name+' · sleeping'},q,needed?6:-6);
          continue;
        }
        const mission=entries(w,p,context(w,p)).some(a=>a.npc===n.id&&!a.done);
        const call=appeal(w,p,n.id);
        add({kind:'talk',npc:n.id,topic:call?'assistance':null,label:call?who.name+' needs '+call.need.toLowerCase():'Talk to '+who.name},q,call?7:mission?5:1);
      }
    }
    if(nearby(w,p,'home'))add({kind:'talk',npc:'home',label:'Open household chest'},homeFor('home',w),.2);
    if(site==='mill'&&knows(w,'waterwheel'))add({kind:'page',page:'mill',label:p.milling?.bread?'Collect flatbread':'Work the sluice'},PLACES.mill,1);
    if(TRADE_SITES.includes(site)){
      const halt=!offer&&w.caravan.consignments.some(o=>o.id===p.id)&&caravanAt(w).halt;
      const leaves=halt?.now&&halt.site===site?' · wagon leaves at '+clockAt(w,halt.until):'';
      add({kind:'page',page:'market',label:'Trade at '+PLACES[site].name+leaves},PLACES[site],-5);
    }
    if(site==='camp'){
      const field=farmState(w),plot=barleyField(w);
      const close=field&&distance(p,plot)<5;
      if(close||list.some(a=>a.kind==='wild'&&a.id==='sow0'&&a.action==='hang')){
        add({kind:'page',page:'camp',id:'field',label:'Inspect barley field'},plot,1);
        if(close&&field.action)add({kind:'farm',id:field.action,label:field.label},plot,1);
      }else add({kind:'page',page:'camp',label:'Manage camp'},PLACES.camp,-3);
    }
  }
  if(!p.mounted){
    for(const n of geography(w.seed).near(p.x,p.z,4.5)){
      if(!collectable(w,p,n.key))continue;
      const job=fieldWork(w,p,n.kind);
      if(job&&afloat(w,p))continue;
      const option=job&&toolPrompt(w,p,n.kind);
      if(option){
        // Adjacent seams can share one tool. Offer it once, nearest first.
        const prior=list.find(a=>a.kind===option.kind&&a.id===option.id);
        if(!prior||distance(p,n)<distance(p,prior.point)){
          if(prior)list.splice(list.indexOf(prior),1);
          add(option,n,option.kind==='equip'?.6:.1);
        }
      }
      const label=job?.label||(n.kind==='fish'&&nightRun(w)?'Cast into the run':GOODS[n.kind].verb);
      if(!job?.blocked)add({kind:'gather',key:n.key,label},n,.35);
    }
    for(const a of w.herds)if(a.kind==='sheep'&&distance(a,p)<=3.5&&a.sheared<=w.day){
      const name=lambName(p,a);
      add({kind:'shear',id:a.id,label:name?'Shear lamb · '+name:'Shear sheep'},a,2);
    }
    if(distance(p,p.horse)<=saddleDistance)add({kind:'mount',label:'Mount horse'},p.horse,-.8);
  }else if(ferry)add({kind:'mount',label:'Dismount for ferry'},p,6);
  else if(innDoor(p))add({kind:'mount',label:'Dismount at the inn'},p,8);
  else add({kind:'mount',label:'Dismount'},p,-8);
  return list.sort((a,b)=>a.rank-b.rank);
}
