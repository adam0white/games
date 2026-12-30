// The smith chooses their own work. Sharing a bench during an accepted
// furnace shift follows the same personal appraisal as sharing supplies.
import { readExperience, considerWork } from './residents.js';
import { residentTime } from '../frontier/economy.js';
import { nearby } from '../frontier/life.js';
import { learningRules } from '../frontier/rules.js';
import { benchTicks, novice } from '../frontier/training.js';
import { toMs } from '../frontier/workdays.js';
import { toTick, freeFor } from './people-time.js';
import { time } from './people-cast.js';

export function smith({w,h},p,shift){
  const post=h.posts.tam,a=post.active;
  if(!learningRules(w)||a?.action!=='smelt'||!Number.isFinite(a.teacherLevel)||a.teacherLevel<=0||a.teacherLevel>1||
    post.unavailable||post.deceased||post.sign==='Spent'||post.sign==='Wincing'||
    !p.online||p.health<=0||p.mounted||p.aboard||p.duel||p.cart||w.visits.tam||
    w.postTraffic.tam.action!=='smelt'||!nearby(w,p,'tam')||
    !freeFor(w,'tam',w.residents.tam,time(w),toMs(shift===undefined?benchTicks:1,w)))return;
  // During a lesson, require the original shift. Never attach a new teacher
  // halfway through a batch, or grant credit for a future private plan.
  const since=toTick(w,a.start);
  if(since<0||since>w.tick)return;
  if(shift!==undefined)return shift===since?{level:a.teacherLevel}:undefined;
  const left=a.start+a.duration-time(w);
  if(left<=toMs(benchTicks,w)||
    (p.training.skills.bench?.ability??novice)>=Math.round(a.teacherLevel*1000))return;
  const state=readExperience(w.residents.tam.life,residentTime(w));
  if(state.encounters.some(q=>q.other===p.id&&q.pressure>.4))return;
  const answer=considerWork(state,{
    requester:p.id,actionId:'teach',place:'mine',effort:.12,focus:.2,risk:0,
    benefit:.35,cost:.12*state.strain,outsideOption:.25,durationMs:toMs(benchTicks,w),availableMs:left,
  });
  if(answer.decision==='accept')return {since};
}
