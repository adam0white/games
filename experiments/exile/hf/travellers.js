// One private HF run per occupied seat. Pausing a household or losing a
// connection advances neither its work budget nor its body.
import { exportRunCopy, restoreRunCopy } from './engine.js';
import { at, HOUR, interval, unit } from './ensemble-cast.js';
import { disciplines, training, riverSafety } from '../frontier/training.js';
import { event, sleepTicks, passenger } from '../frontier/mechanics.js';
import { rememberWork } from '../frontier/story/keepsake.js';
import { coatPractice } from '../frontier/story/coat.js';
import { notchPractice } from '../frontier/story/notch.js';
import { stateChanged } from './roles.js';
import { newTraveller, read } from './traveller-cast.js';
import { confirm, reflect, self } from './traveller-clock.js';

const recent=run=>exportRunCopy(run,{recent:true});
const clone=x=>JSON.parse(JSON.stringify(x));
const format='alder-traveller/1';
const nat=x=>Number.isSafeInteger(x)&&x>=0;
// Limit pending requests separately from the work already timed in this
// window. An hour lets a single batch cover a talent's practice requirement.
const requestLimit=2*interval;
const queue=(q,limit)=>q&&typeof q==='object'&&!Array.isArray(q)&&Object.entries(q).every(([k,n])=>
  Object.hasOwn(disciplines,k)&&nat(n)&&n>0&&n<=limit);

const firstWindow=id=>interval-(Number(id.slice(1))-1)*11;

function begin(w,p){
  const time=at(w.tick);
  const h={id:p.id,generation:p.story.generation,at:time,joined:w.tick,revision:0,n:0,
    spend:0,food:p.hunger,work:{},study:{},pending:0,limit:firstWindow(p.id),
    breakAt:time+4*HOUR,drinkAt:time+4*HOUR,trimAt:time+6*HOUR,offered:false};
  const s={run:newTraveller(w,p),h};
  p.training=summary(s,p);
  return s;
}

function summary(s,p){
  const {skills,feeling}=self(s.run,p.id);
  s.satiety=1-feeling.hunger;
  const current=training(s.h.generation);
  for(const {id,competence,practicedMs} of skills){
    if(practicedMs>0)current.skills[id]={minutes:Math.max(1,Math.round(practicedMs/60000)),
      ability:Math.round(1000*competence)};
  }
  current.feeling=feeling.hunger>.82?'hungry':feeling.fatigue>.79?'spent':
    feeling.sleepiness>.74||feeling.fatigue>.56?'tired':'steady';
  return current;
}

function resume(w,p,row){
  const h=row?.h;
  if(row?.format!==format||row.tick!==w.tick||row.seed!==w.seed||h?.id!==p.id||
      h.generation!==p.story.generation||!nat(h.joined)||h.joined>w.tick||!nat(h.at)||
      h.at<at(h.joined)||h.at>at(w.tick)||!nat(h.limit)||h.limit>interval||!nat(h.pending)||
      h.pending>=h.limit||h.at+h.pending*unit>at(w.tick)||!nat(h.n)||!nat(h.revision)||
      ![h.trimAt,h.breakAt,h.drinkAt].every(nat)||typeof h.offered!=='boolean'||
      !Number.isFinite(h.spend)||h.spend<0||h.spend>1||!Number.isFinite(h.food)||h.food<0||h.food>100||
      !queue(h.work,interval)||!queue(h.study,requestLimit))
    throw Error('Missing or mismatched traveller practice.');
  const run=read(restoreRunCopy(row.copy));
  confirm(run,h);
  const s={run,h:structuredClone(h)};
  if(JSON.stringify(summary(s,p))!==JSON.stringify(p.training))
    throw Error('Skill record does not match this traveller.');
  return s;
}

// A paid ration covers at most the gap to the current Food reserve.
// HF still charges for the work or sleep it actually accepts.
const ration=(food,satiety)=>Math.max(0,food/100-satiety);

function assign(queue,key,ticks){
  if(ticks>0)queue[key]=Math.min(interval,(queue[key]||0)+ticks);
}

// A completed job has priority over its approach. If several jobs fit one
// window, split the time. A minute cannot count twice. No credit carries
// into rest, the next window, another life or another seat.
function finish(s,p){
  const h=s.h;
  let remaining=h.pending;
  const fatigue={steady:0,hungry:.13,tired:.1,spent:.19}[p.training.feeling]||0;
  const quality=Math.max(.25,.45+.003*p.stamina+.0015*p.hunger-.12*Number(p.health<25)-fatigue);
  const spend=h.spend;
  for(const key of ['works','field','bench','trade','care','defence','sea','saddle','trail']){
    const n=Math.min(remaining,h.work[key]??0);
    if(n){
      reflect(s,n,key,spend*n/h.pending,quality);
      remaining-=n;
    }
  }
  if(remaining)reflect(s,remaining,null,spend*remaining/h.pending,0);
  h.work={};h.spend=h.pending=0;h.limit=interval;
}

// Only the party that voted at shelter skips time. They can spend an
// early evening at the inn and sleep for up to eight hours. Short nights
// stay short. The household already paid the food cost when it woke.
function night(s,spent,remaining){
  const sleep=sleepTicks(spent);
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
  const seats=new Map();
  if(saved==null||Object.keys(saved).length!==Object.keys(w.players).length)
    throw Error('The household is missing a traveller.');
  for(const p of Object.values(w.players))seats.set(p.id,resume(w,p,saved[p.id]));

  const join=p=>seats.set(p.id,begin(w,p));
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
    const {study,work}=seats.get(id).h;
    const pendingPractice=Object.keys({...study,...work}).sort();
    return pendingPractice.length?{pendingPractice,...(Object.keys(study).length?{practiceWaiting:true}:{})}:null;
  }
  function publish(s,p){
    const next=summary(s,p);
    if(JSON.stringify(next)!==JSON.stringify(p.training)){
      p.training=next;
      stateChanged(w);
    }
  }
  // A cast or build can cross a scheduled update. Close only the earlier
  // activity now so the job fits in a single window. Nothing is promised
  // to the new job until the harvest or the materials actually land.
  function prepare(p){
    const s=seats.get(p.id),h=s.h;
    if(h.pending+(p.until-w.tick)<=h.limit)return;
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
    if(a.kind==='craft'||lesson==='bake'||lesson==='seam')request('bench',36);
    if(a.kind==='order'||lesson==='tally'||lesson==='bundle')request('trade',30);
    // The stall checks each unit and price in a lot. Single sales, bulk
    // sales and old receipts without an amount share one elapsed-time cap.
    if(a.kind==='deal')request('trade',12*(a.amount??1));
    if(a.kind==='road'&&a.action==='buy')request('trade',12);
    if(a.kind==='farm'||a.kind==='shear'||a.kind==='orchard')request('field',22);
    // Only the accepted household receipt reports food added to kitchens.
    if(result.topic==='notch'&&result.portions)request('care',24*result.portions);
    if(a.kind==='feed')request('care',65);
    if(a.kind==='provision'||a.kind==='tend'||a.kind==='use'&&['salve','herb'].includes(a.key))
      request('care',24);
  }
  function advance(resting){
    for(const [id,s] of seats){
      const p=w.players[id],h=s.h;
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
          const next=Object.keys(h.study)[0];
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
  return {join,done,practice,pending,gathered,built,landed,sailed,advance,checkpoint(copy=recent){
    return Object.fromEntries(Array.from(seats,([id,s])=>[id,{
      format,tick:w.tick,seed:w.seed,h:clone(s.h),copy:copy(s.run,s.h.n),
    }]));
  }};
}
