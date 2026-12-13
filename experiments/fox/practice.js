import {nextRow} from './take.js';
// Use the wind and the helper's hand from the same performance for both
// sides. Only the demonstrated correction and learned motor error change.
import { perform, learn, credited } from './take.js';
import { replay } from './jobs/moon/rules.js';
import { sample, picture } from './jobs/moon/lesson.js';

// Compare in the same air. Keep the signed difference from the example,
// so a future telling can move a passage without moving it off the cloth.
export function divergence(take,student,last) {
  if (!last?.copy || student.flourishes?.length>=3) return;
  const example=replay(take).view().copy.path;
  let peak=.28, best;
  last.set.gusts.forEach((gust,i)=>{
    if (student.flourishes?.some(f=>f.n===i+1)) return;
    const end=Math.min(gust.peak+46,last.set.gusts[i+1]?.at??Infinity);
    if (end>example.length) return;
    const offsets=example.slice(gust.at,end).map((p,k)=>last.copy.path[gust.at+k][2]-p[2]);
    for(let k=0;k+18<=offsets.length;k++) {
      const drift=offsets.slice(k,k+18).reduce((s,x)=>s+x,0)/18;
      if (Math.abs(drift)>peak) {
        best={n:i+1,side:drift>0?'right':'left',offsets};
        peak=Math.abs(drift);
      }
    }
  });
  return best;
}
export function practice(take,student,last,focus) {
  const render = h => replay(take,undefined,{ motor:perform(h,take) }).view();
  const old = last?.copy ? last : render(student);
  const { set } = old;
  const error = gust => {
    let sum=0;
    for (let t=gust.at;t<gust.peak+46;t++)
      sum+=Math.abs(old.copy.path[t]?.[3] ?? 4);
    return sum/(gust.peak+46-gust.at);
  };
  const available=set.gusts.filter((_,i)=>!student.flourishes?.some(f=>f.n===i+1));
  const gust=set.gusts[focus-1] ?? (available.filter(g=>g.peak+46<old.copy.path.length)
    .reduce((a,b)=>a && error(a)>=error(b)?a:b,null) ?? available[0]);
  const n=set.gusts.indexOf(gust)+1;
  const start=Math.max(0,Math.min(gust.at-60,old.copy.path.length-1));
  const g={phase:'ready',step:2,set,t:start,path:old.copy.path.slice(0,start+1),mode:'take'};
  let after, learned=false;
  function step({down,x}) {
    if (g.phase!=='hold') return;
    if (!down) { g.phase='ready'; return; }
    g.t++;
    g.path.push(sample(set,g.t,(x-.5)*10,nextRow(g.path,4)));
    if (g.t<start+300) return;
    const span=g.path.slice(gust.peak-6,gust.peak+46);
    learned=student.best>0 && picture(gust,g.path) &&
      span.filter(p=>Math.abs(p[3])<.75).length>=32;
    const before=credited(student);
    if (learned) {
      // Teach a sampled hand movement. Every future replay of this
      // telling uses it, including the comparison and the house film.
      const end=gust.peak+45;
      student.stretch={seed:take.seed,ticks:take.ticks,tale:take.set.spec?.tale,
        start:gust.at,hand:g.path.slice(gust.at,end+1).map(p=>p[2])};
      learn(student,[],0,'stretch');
      after=render(student);
    } else after=old;
    g.phase='score';
    return {learned, before, now:credited(student)};
  }
  return {
    step, n, start, view:()=>g, grip(){g.phase='hold';},pause(){if(g.phase==='hold') g.phase='ready';},
    done:()=>g.phase==='score',
    pair(frame) {
      return [old,after].map(p=>({...p,t:Math.min(p.copy.path.length-1,start+frame),phase:'copy'}));
    },
  };
}
