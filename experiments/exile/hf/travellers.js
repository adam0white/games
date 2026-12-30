// One private HF run per occupied seat. Pausing a household or losing a
// connection advances neither its work budget nor its body.
import { exportRunCopy, restoreRunCopy } from './runtime.js';
import { DAY, HOUR, ORIGIN } from './ensemble-cast.js';
import { benchTicks, disciplines, training, riverSafety } from '../frontier/training.js';
import { DAY_LENGTH, event, sleepTicks, passenger } from '../frontier/mechanics.js';
import { rememberWork } from '../frontier/story/keepsake.js';
import { learningRules } from '../frontier/rules.js';
import { coatPractice } from '../frontier/story/coat.js';
import { notchPractice } from '../frontier/story/notch.js';
import { host, stateChanged } from './roles.js';
import { person } from '../frontier/story/people.js';
import { newTraveller, read } from './traveller-cast.js';
import { confirm, reflect, self } from './traveller-clock.js';

const recent=run=>exportRunCopy(run,{recent:true});
const clone=x=>JSON.parse(JSON.stringify(x));
const format='alder-traveller/1';
const nat=x=>Number.isSafeInteger(x)&&x>=0;
// Seat clocks share the valley calendar, even when offline time leaves an
// individual behind. Stagger the first half hour again after a shared night.
function calendar({dayLength=DAY_LENGTH}){
  const interval=dayLength/48,unit=DAY/dayLength;
  const firstWindow=id=>interval-(Number(id.slice(1))-1)*11*dayLength/DAY_LENGTH;
  // Up to one hour per skill may wait outside the current window.
  return {dayLength,interval,unit,firstWindow,requestLimit:2*interval,at:tick=>ORIGIN+tick*unit};
}
const queue=(q,limit)=>q&&typeof q==='object'&&!Array.isArray(q)&&Object.entries(q).every(([k,n])=>
  Object.hasOwn(disciplines,k)&&nat(n)&&n>0&&n<=limit);

function validLesson(w,p,lesson){
  if(lesson===undefined)return true;
  if(!w.hf||!queue(lesson,HOUR/2))return false;
  const entries=Object.entries(lesson);
  return entries.length>0&&entries.reduce((sum,[,n])=>sum+n,0)<=HOUR/2&&
    entries.every(([k,ms])=>p.training.skills[k]?.minutes>=Math.round(ms/60000));
}

function validForge(w,p,h){
  if(h.smithLesson!==undefined&&(!learningRules(w)||h.smithLesson!==true))return false;
  if(h.smithShift===undefined)return true;
  const worked=h.work.bench??0;
  return learningRules(w)&&!h.smithLesson&&nat(h.smithShift)&&h.smithShift<=p.since&&
    p.motion==='work'&&p.until===p.since+benchTicks&&worked===w.tick-p.since&&
    worked<benchTicks&&worked<=h.pending&&h.pending+benchTicks-worked<=h.limit;
}

function begin(w,p,clock){
  const time=clock.at(w.tick);
  const h={id:p.id,generation:p.story.generation,at:time,joined:w.tick,revision:0,n:0,
    spend:0,food:p.hunger,work:{},study:{},pending:0,limit:clock.firstWindow(p.id),
    breakAt:time+4*HOUR,drinkAt:time+4*HOUR,trimAt:time+6*HOUR,offered:false};
  const s={run:newTraveller(w,p),h,clock};
  p.training=summary(s,p);
  return s;
}

const displayMinutes=ms=>ms>0?Math.max(1,Math.round(ms/60000)):0;

function summary(s,p){
  const {skills,feeling}=self(s.run,p.id);
  s.satiety=1-feeling.hunger;
  const current=training(s.h.generation);
  // Keep the exact HF credits in the checkpoint. Subtract the totals
  // shown in the book so that 30 min followed by 43 min shows +13.
  if(s.h.lesson)s.gain={};
  for(const {id,competence,practicedMs} of skills){
    if(!(practicedMs>0))continue;
    const minutes=displayMinutes(practicedMs);
    current.skills[id]={minutes,ability:Math.round(1000*competence)};
    const credit=s.h.lesson?.[id];
    if(credit)s.gain[id]=minutes-displayMinutes(practicedMs-credit);
  }
  current.feeling=feeling.hunger>.82?'hungry':feeling.fatigue>.79?'spent':
    feeling.sleepiness>.74||feeling.fatigue>.56?'tired':'steady';
  return current;
}

function resume(w,p,row,clock){
  const {at,interval,firstWindow,unit,requestLimit}=clock;
  const h=row?.h;
  if(row?.format!==format||row.tick!==w.tick||row.seed!==w.seed||h?.id!==p.id||
      h.generation!==p.story.generation||!nat(h.joined)||h.joined>w.tick||!nat(h.at)||
      h.at<at(h.joined)||h.at>at(w.tick)||(h.limit!==interval&&h.limit!==firstWindow(p.id))||!nat(h.pending)||
      h.pending>=h.limit||h.at+h.pending*unit>at(w.tick)||!nat(h.n)||!nat(h.revision)||
      ![h.trimAt,h.breakAt,h.drinkAt].every(nat)||typeof h.offered!=='boolean'||
      !Number.isFinite(h.spend)||h.spend<0||h.spend>1||!Number.isFinite(h.food)||h.food<0||h.food>100||
      !queue(h.work,interval)||!queue(h.study,requestLimit)||!validLesson(w,p,h.lesson)||!validForge(w,p,h))
    throw Error('Missing or mismatched traveller practice.');
  const run=read(restoreRunCopy(w,row.copy));
  confirm(run,h);
  const s={run,h:structuredClone(h),clock};
  if(JSON.stringify(summary(s,p))!==JSON.stringify(p.training))
    throw Error('Skill record does not match this traveller.');
  return s;
}

// A paid ration covers at most the gap to the current Food reserve.
// HF still charges for the work or sleep it actually accepts.
const ration=(food,satiety)=>Math.max(0,food/100-satiety);

// A completed job has priority over its approach. If several jobs fit one
// window, split the time. A minute cannot count twice. No credit carries
// into rest, the next window, another life or another seat.
function finish(s,p,instruction){
  const h=s.h;
  let remaining=h.pending,lesson;
  const fatigue={steady:0,hungry:.13,tired:.1,spent:.19}[p.training.feeling]||0;
  const quality=Math.max(.25,.45+.003*p.stamina+.0015*p.hunger-.12*Number(p.health<25)-fatigue);
  const spend=h.spend;
  for(const key of ['works','field','bench','trade','care','defence','sea','saddle','trail']){
    const n=Math.min(remaining,h.work[key]??0);
    if(n){
      const credited=reflect(s,n,key,spend*n/h.pending,quality,key==='bench'?instruction:undefined);
      if(credited)(lesson??={})[key]=credited;
      remaining-=n;
    }
  }
  if(remaining)reflect(s,remaining,null,spend*remaining/h.pending,0);
  // Commit only a settled window. Waiting, meals and an empty interval do
  // not erase the last work. The next person starts with an empty record.
  if(lesson){h.lesson=lesson;s.credited=true;}
  h.work={};h.spend=h.pending=0;h.limit=s.clock.interval;
  return lesson;
}

// Only the party that voted at shelter skips time. They can spend an
// early evening at the inn and sleep for up to eight hours. Short nights
// stay short. The household already paid the food cost when it woke.
function night(s,spent,remaining){
  const {unit,dayLength}=s.clock;
  const sleep=sleepTicks(spent,dayLength);
  let free=spent-sleep;
  // A shelter serves broth for the hours spent there. A short stay
  // gets a smaller bowl. Count it toward the normal ration before
  // topping up, without creating portable supplies or a second meal.
  function portion(ticks){
    const food=remaining?remaining+(s.h.food-remaining)*(free+sleep)/spent:0;
    const broth=14+5*Math.min(6,ticks*unit/HOUR);
    return ration(Math.max(food,broth),1-self(s.run,s.h.id).feeling.hunger);
  }
  while(free>0){
    const n=Math.min(free,6*HOUR/unit);
    reflect(s,n,'rest',portion(n),0);
    free-=n;
  }
  reflect(s,sleep,'sleep',portion(sleep),0);
}

export function travellers(w,saved){
  const clock=calendar(w),{interval,firstWindow,requestLimit}=clock;
  function assign(queue,key,ticks){
    if(ticks>0)queue[key]=Math.min(interval,(queue[key]||0)+ticks);
  }
  const seats=new Map();
  if(saved==null||Object.keys(saved).length!==Object.keys(w.players).length)
    throw Error('The household is missing a traveller.');
  for(const p of Object.values(w.players))seats.set(p.id,resume(w,p,saved[p.id],clock));

  if([...seats.values()].filter(s=>s.h.smithShift!==undefined).length>1)throw Error('The smith has two learners.');
  const join=p=>seats.set(p.id,begin(w,p,clock));
  function smithOffer(p){
    if(!learningRules(w)||seats.get(p.id).h.smithLesson)return;
    const shift=host(w)?.smith?.(p)?.since;
    if(shift!==undefined&&![...seats.values()].some(s=>s.h.smithShift!==undefined))return shift;
  }
  function practice(p,key,ticks,receipt){
    const q=seats.get(p.id).h.study;
    const wanted=(q[key]||0)+ticks;
    // A prior rest vote did not cover the practice this job adds.
    if(p.sleepUntil>w.tick&&q[key]!==requestLimit){
      p.sleepUntil=0;
      const note='Rest request withdrawn.';
      if(receipt)receipt.restWithdrawn=note;
      else event(w,'request',p,note,p.id);
    }
    q[key]=Math.min(requestLimit,wanted);
    if(receipt&&wanted>=requestLimit)receipt.practiceFull=true;
  }
  // Show the current disciplines and whether resting would skip work. Credit
  // still comes exclusively from the completed HF receipts.
  function pending(id){
    const seat=seats.get(id),{study,work,lesson,smithShift}=seat.h;
    const pendingPractice=Object.keys({...study,...work,...(smithShift!==undefined?{bench:1}:{})}).sort();
    const shift=smithOffer(w.players[id]);
    if(!pendingPractice.length&&!lesson&&shift===undefined)return null;
    const own={};
    if(shift!==undefined)own.smithOffer=shift;
    if(pendingPractice.length)own.pendingPractice=pendingPractice;
    if(Object.keys(study).length)own.practiceWaiting=true;
    if(lesson)own.lastPractice={...seat.gain};
    return own;
  }
  function publish(s,p){
    const next=summary(s,p);
    if(s.credited||JSON.stringify(next)!==JSON.stringify(p.training)){
      s.credited=false;
      p.training=next;
      stateChanged(w);
    }
  }
  // A cast or build can cross a scheduled update. Close only the earlier
  // activity now so the job fits in a single window. Nothing is promised
  // to the new job until the harvest or the materials actually land.
  function prepare(p,separateBench=false){
    const s=seats.get(p.id),h=s.h;
    if(!(separateBench&&h.work.bench)&&h.pending+(p.until-w.tick)<=h.limit)return;
    if(h.pending){
      finish(s,p);
      publish(s,p);
    }else h.limit=interval; // The first window of a later seat can be short.
  }
  function completed(p,key,ticks){
    const s=seats.get(p.id);
    assign(s.h.work,key,ticks);
    // workStep releases the traveller before this tick reaches advance.
    // A queued transaction must wait for the following tick.
    s.finishedAt=w.tick;
  }
  // Landing releases the seat on the last tick of transport. The first
  // free tick for practice starts after that tick, as with finishing work.
  function landed(p){seats.get(p.id).finishedAt=w.tick;}
  const gathered=(p,n)=>completed(p,'field',n);
  const built=(p,n)=>completed(p,'works',n);
  // Only an active helm or working oar on a moving boat counts.
  // This flag is consumed in the same tick, before any checkpoint.
  function sailed(p){
    seats.get(p.id).sailing=true;
  }
  function provisions(s,p){
    const h=s.h;
    if(h.food!==p.hunger||w.difficulty==='hearth'||p.recovering){
      h.food=p.hunger;
      // On Hearth neighbourly food is always available, even when
      // the traveller stays out after the road provisions run out.
      h.spend=ration(w.difficulty==='hearth'?Math.max(15,p.hunger):p.hunger,s.satiety);
    }
  }
  function done(p,a,result){
    if(p.story.generation!==p.training.generation){
      join(p);
      return;
    }
    // After rejoining, a traveller can vote for bed before the next
    // active tick. Record any serving or recovery on the paid action.
    if(a.kind==='use'||a.kind==='rise')provisions(seats.get(p.id),p);
    // Starting or cancelling a harvest and swinging at empty space
    // are deliberately absent from the practice receipts.
    if(p.work&&(a.kind==='gather'||a.kind==='build'))prepare(p);
    rememberWork(p,a);
    const lesson=notchPractice(result)||coatPractice(result);
    const request=(key,n)=>practice(p,key,n,result);
    if(a.kind==='craft'&&a.smithAt!==undefined){
      // Keep earlier bench work separate. Queued practice waits its turn.
      prepare(p,true);
      if(p.sleepUntil>w.tick){p.sleepUntil=0;result.restWithdrawn='Rest request withdrawn.';}
      seats.get(p.id).h.smithShift=a.smithAt;
      stateChanged(w);
    }else if(a.kind==='craft'||lesson==='bake'||lesson==='seam')request('bench',benchTicks);
    if(a.kind==='order'||lesson==='tally'||lesson==='bundle')request('trade',30);
    // The stall checks each unit and price in a lot. Single sales, bulk
    // sales and old receipts without an amount share one elapsed-time cap.
    if(a.kind==='deal')request('trade',12*(a.amount??1));
    if(learningRules(w)&&a.kind==='quaytrade'&&(a.method==='buy'||a.method==='sell'))request('trade',12);
    if(a.kind==='road'&&a.action==='buy')request('trade',12);
    if(a.kind==='farm'||a.kind==='shear'||a.kind==='orchard')request('field',22);
    // Use the portions the kitchens received, as for individual gifts.
    if((result.topic==='notch'||a.kind==='giveShare'||a.kind==='mill')&&result.portions)request('care',24*result.portions);
    if(a.kind==='feed')request('care',65);
    if(a.kind==='provision'||a.kind==='tend'||a.kind==='use'&&['salve','herb'].includes(a.key))
      request('care',24);
  }
  function teaching(s,p,resting){
    const h=s.h,worked=h.work.bench??0;
    const level=host(w).smith(p,h.smithShift)?.level;
    if(resting||!level||p.motion!=='work'||p.since+worked+1!==w.tick){
      // The tool stays paid. Only ordinary, active practice can follow.
      delete h.smithShift;
      practice(p,'bench',benchTicks-worked);
      event(w,'forgeLesson',p,'The lesson ended early. You kept the hammer.',p.id);
      stateChanged(w);
      return false;
    }
    assign(h.work,'bench',1);
    provisions(s,p);
    h.pending++;
    if(worked+1===benchTicks){
      const lesson=finish(s,p,{teacherId:'tam',level});
      delete h.smithShift;
      if(lesson?.bench){
        h.smithLesson=true;
        const name=person(p.story,'tam').name;
        event(w,'forgeLesson',p,name+' · “Give the head a tug. Good. That’ll hold.”',p.id);
      }else event(w,'forgeLesson',p,'You made the hammer without gaining Craft practice.',p.id);
      publish(s,p);
      stateChanged(w);
    }
    return true;
  }
  function advance(resting){
    for(const [id,s] of seats){
      const p=w.players[id],h=s.h;
      if(h.smithShift!==undefined&&teaching(s,p,resting))continue;
      if(!p.online)continue;
      if(resting){
        if(!s.night){
          if(h.pending)finish(s,p);
          h.study={};
          h.work={};
        }
        s.night=(s.night||0)+1;
        if(w.dayTime!==0)continue;
        const paid=w.difficulty==='hearth'||p.hunger<h.food;
        night(s,s.night,paid?p.hunger:0);
        h.food=p.hunger;
        h.spend=0;
        h.limit=firstWindow(p.id);
        s.night=0;
      }else{
        // Instant transactions can only use *subsequent* play time.
        // No job can consume time already spent acquiring its ingredients.
        if(s.sailing){
          s.sailing=false;
          assign(h.work,'sea',1);
        }else if(p.health>0&&!p.work&&!passenger(p)&&s.finishedAt!==w.tick){
          // During timed Craft the cook is at the bench, even if a stall
          // receipt arrived first. Charge each tick to just one discipline.
          const crafting=h.study.bench&&p.motion==='work'&&w.tick<=p.until&&
            p.until-p.since===benchTicks&&learningRules(w);
          const next=crafting?'bench':Object.keys(h.study)[0];
          if(next){
            assign(h.work,next,1);
            if(!--h.study[next]){
              delete h.study[next];
              if(!Object.keys(h.study).length)stateChanged(w);
            }
          }else if(p.speed>.12&&!p.aboard&&!(p.motion==='roll'&&p.until>w.tick)){
            // The fishing boat replaces swimming on the river. Coastal
            // ships have seats and report active oars and helm above.
            if(p.swimming){
              if(riverSafety(p))assign(h.work,'defence',1);
            }else assign(h.work,p.block&&!riverSafety(p)?'defence':p.mounted?'saddle':'trail',1);
          }
        }
        provisions(s,p);
        if(++h.pending<h.limit)continue;
        finish(s,p);
      }
      publish(s,p);
    }
  }
  const inLesson=id=>seats.get(id)?.h.smithShift!==undefined;
  return {join,done,practice,pending,smithOffer,inLesson,gathered,built,landed,sailed,advance,checkpoint(copy=recent){
    return Object.fromEntries(Array.from(seats,([id,s])=>[id,{
      format,tick:w.tick,seed:w.seed,h:clone(s.h),copy:copy(s.run,s.h.n),
    }]));
  }};
}
