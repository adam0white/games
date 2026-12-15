// The ring, the two guided sections and the opt-in pointer probe use the
// same control coordinates. A stop is a contact, not a duration.
import { quality } from './take.js';
import { windowAt, wind, pictureEnd } from './jobs/moon/lesson.js';

const centre = { x:.5, y:.5 };
const at = ({x,y}, want, stop = false) => ({x, y, want, stop});
const flicks = ['flick-up','flick-left','flick-right','flick-down'];
const rest = at(centre,'none');
export function cueFor(n, g, held, aim) {
  const {phase, t, f} = g;
  const ready = phase === 'ready';
  if (phase === 'end' || phase === 'banked' || g.reason) return rest;
  const follow = held ? 'drag' : 'press';
  switch (n) {
    case 1: {
      if (ready) return at(centre,'press',true);
      if (phase !== 'hold') return rest;
      const mark = {x:.5+(windowAt(g.set,t+1)-wind(g.set,t+1))/10,y:.5};
      const stop = g.set.gusts.some(v=>t+1===v.peak);
      return at(mark, t>=g.set.third ? held?'lift':'none' : follow, stop);
    }
    case 2: {
      if(!f)return rest;
      const lift = f.peck && !g.struck && !ready && t+1>=f.beat && !g.seated;
      const stop = ready || t===60 || t===Math.floor(f.land*.71) || t===f.land ||
        (f.peck && (t===f.beat || lift));
      return at({x:g.lead,y:.5}, lift && held ? 'lift' : follow, stop);
    }
    case 3: {
      if (g.requireUp || phase==='closed') return held ? at(g.grip,'lift') : rest;
      if (ready) return at(g.initial,'press',true);
      const d=g.d;
      return at({x:g.target.x-g.slide,y:g.target.y},t+1>=d.close?'lift':follow,
        t+1===d.release || t+1===d.hit || t+1===d.close);
    }
    case 4:
      return at(g.lead,follow,ready || [g.p.open,g.p.beat,g.p.shut].includes(t+1));
    case 5: {
      const start={x:.5,y:.72};
      if (ready) return at(start,'tap',true);
      const c=g.next;
      // Release lands on the next tick. Freeze there for the guided flick.
      if (!c || g.tickCount < c.when-1) return held ? at(start,'lift') : rest;
      return at(start,flicks[c.lane],true);
    }
    case 6:
      if (phase==='place') return at(aim(),'tap');
      if (g.blocked) return at(aim(),'lift');
      if (ready) return at(aim(),'tap',true);
      if (g.grip) return at(g.target, t+1>=f.seam?'lift':'hold',t+1===f.seam);
      if (held) return at(g.target,'lift',g.down===null && t+1===f.press);
      return at(g.target, g.down===null && t+1>=f.press?'press':'none',g.down===null && t+1===f.press);
    case 7: {
      const v=aim();
      if (!v) return rest;
      if (ready) return at(v,'tap',true);
      if (g.hand?.sent || !v.sweep) return held ? at(v,'lift') : rest;
      return at({x:v.x,y:held?Math.min(v.end+.02,v.light+.012):v.y},follow,!g.hand);
    }
    case 8:
      if (ready) return at({x:.5,y:.3},'tap',true);
      return at({x:.25+.5*g.offer.loop,y:.78},held?'lift':g.ready?'tap':'none',g.ready);
    case 9:
      if (g.blocked) return at(g.head,'lift');
      if (phase==='turn') return at(aim(),held?'lift':'tap');
      if (g.resume || ready) return at(g.resume?g.hand:g.head,'press',true);
      if (phase==='count') return at(g.target,g.knocks>=3?'lift':held?'hold':'press');
      return at(g.light,follow,t===g.leg.meet || t===g.leg.meet+20);
    default:return rest;
  }
}

export function onMark(n, mark, p) {
  if (mark.want==='lift') return !p.down;
  if (n===5 && p.key) return true;
  if (n===8 && /^Arrow(Left|Right)$/.test(p.key)) return true;
  if (!p.down) return false;
  if (n===6) return true;
  return Math.abs((p.x??.5)-mark.x) <= (n===1?.08:.10) &&
    (n<=2 || Math.abs((p.y??.5)-mark.y) <= .15);
}

// A show averages the quality of each required picture, including zeros.
// quality() weights the weakest part, which can change from picture to picture.
export function section(g, hit, parts, miss = 'miss') {
  const rows = g.sections ??= [];
  rows.push({ kind: miss==='lift' ? 'lift' : 'picture', score: hit ? quality(parts) : 0, parts: hit ? parts : null, miss: hit ? null : miss });
}

export function showScore(g, names, precision) {
  if (g.mode !== 'production') return {};
  const rows = g.sections ?? [];
  const attempts = rows.length, hits = rows.filter(r => r.parts).length;
  const parts = {};
  for (const name of names) {
    // Night has two different gestures. Timing belongs to the lift alone.
    const sample = names.includes('shape') ? rows.filter(r => (r.kind === 'lift') === (name === 'timing')) : rows;
    parts[name] = sample.reduce((sum, r) => sum + (r.parts?.[name] ?? 0), 0) / Math.max(1, sample.length);
    if(precision)parts[name]=Math.round(parts[name]*precision)/precision;
  }
  const score = Math.round(100 * rows.reduce((sum, r) => sum + r.score, 0) / Math.max(1, attempts));
  return { score, hits, attempts, parts, lastMiss: rows.at(-1)?.miss };
}


// Keep the original programme lengths and prices. Bank is an internal
// settlement command at the posted end, never a live input.
const groups = [null,[3,1],[4,2],[4,2],[3,3],[3,2],[4,3],[4,4],[3,3],[4,4]];
export const windows = job=>groups[job][0];
export const sections = job=>[0,21,8,8,9,24,12,16,9,20][job];
export function remaining(job,g) {
  const [count,size]=groups[job];
  const i=(g.index ?? g.i ?? 0) + (g.bank && [2,4].includes(job)?1:0);
  return Math.max(0,count-Math.floor(i/size));
}
export function runSet(job,sim,first=false) {
  const count=groups[job][0]*groups[job][1];
  // A tutorial ends at its second judged picture, even in a job whose
  // normal bank is much later. Never synthesize a replayable short take.
  const taught=()=>first && sim.view().sections?.length>=2;
  const done=()=>taught() || sim.done();
  const result=()=>{
    const r=sim.result();
    if(!taught())return r;
    const rows=sim.view().sections.slice(0,2);
    const marks=showScore({mode:'production',sections:rows},Object.keys(r.parts));
    return {...r,...marks,passed:marks.hits===2,take:null};
  };
  let held=false, waiting=false;
  const step=(input={})=>{
    if (done()) return;
    if(input.key==='bank')input={...input,key:undefined};
    const g=sim.view(), played=g.sections?.length??0;
    const start=g.phase==='ready' && !g.tickCount;
    waiting=false;
    if (!g.blocked && (start || first && played<2)) {
      const mark=cueFor(job,g,held,sim.aim);
      // Eat the release without spending a frame. The next fresh press
      // must reach the same cue, even after holding through the approach.
      if (mark.stop && mark.want==='lift' && (job===8 || job===6 && !g.grip)) {
        if (!input.down) sim.releasePress();
        held=!!input.down;
        waiting=true;
        return;
      }
      // Call can have two strokes on the same beat. Wait for each
      // release in turn, without recording the time spent holding.
      if (job===5 && mark.stop && mark.want.startsWith('flick-')) {
        const before=g.tickCount;
        sim.step({...input,waitForFlick:true});
        held=!!input.down;
        waiting=g.tickCount===before;
        return;
      }
      const alternate=job===8 && g.ready && input.down && input.y>=.65 && g.open[Number(input.x>=.5)];
      if (mark.stop && !alternate && !onMark(job,mark,input)) {
        held=!!input.down;
        waiting=true;
        return;
      }
    }
    held=!!input.down;
    sim.step(input);
    const next=sim.view();
    if(taught())return;
    if (job!==1 && next.bank && !remaining(job,next) && !sim.done()) sim.step({key:'bank'});
  };
  const view=job===1?sim.view:()=>({...sim.view(),count,...(job===5?{total:count*4}:{})});
  return {...sim,step,view,first,done,result,get waiting(){return waiting;},
    pause(){held=false;sim.pause();}};
}

// The page stops before sampling an accidental release. Required releases,
// short taps, flicks and the automatic part of a movement still reach the job.
export function earlyRelease(n,g) {
  if (g.blocked || g.reason || g.phase==='end')return false;
  switch(n){
    case 1:return g.phase==='hold' && g.t<g.set.third;
    case 2:return g.phase==='hold' && !g.seated &&
      !(g.f.peck && !g.struck && g.t+1>=g.f.beat-g.limits.ticks);
    case 3:return g.phase==='hold' && g.t+1<g.d.close-g.d.tolerance;
    case 4:return g.phase==='hold' && g.t<g.p.shut;
    case 6:return g.grip && g.t+1<g.f.seam-32;
    case 9:return g.phase==='lead' && g.down || g.phase==='count' && g.t+1<g.flashes[2];
    default:return false;
  }
}

// One fixed clock per programme. Resting never appends a sample or adds time.
export function moonSections(g,show){
  const end=show ? pictureEnd(g.set.gusts[1]) : g.set.third;
  const first=Math.round(end/3),second=Math.round(2*end/3);
  return {end,number:1+Number(g.t>=first)+Number(g.t>=second),rest:g.t===first || g.t===second};
}

// The recording contains only active samples. Keep it replayable. The receipt
// also knows which pictures were interrupted and pays only for the rest.
export function heldResult(r,rows,lost){
  if(!lost?.length || !rows?.length || !lost.some(i=>rows[i]?.parts))return r;
  const kept=rows.map((v,i)=>lost.includes(i)?{...v,score:0,parts:null,miss:'miss'}:v);
  const names=Object.keys(r.parts);
  const tally=sections=>showScore({mode:'production',sections},names);
  const before=tally(rows),after=tally(kept);
  const share=after.hits/before.hits;
  let streak=0,longest=0;
  for(const row of kept){
    streak=row.parts?streak+1:0;
    longest=Math.max(longest,streak);
  }
  // Practice has its own calibration (e.g. Bird's push count). Remove
  // only the interrupted contribution to each mark on the same scale.
  const marks=r.mode==='take'?{
    hits:after.hits,
    parts:Object.fromEntries(names.map(k=>[k,before.parts[k]?
      r.parts[k]*after.parts[k]/before.parts[k]:r.parts[k]]))
  }:after;
  return {...r,...marks,interrupted:true,passed:r.passed && after.hits>=.6*after.attempts,
    streak:Math.min(r.streak,longest),work:r.work*share,banked:r.banked*share,
    creditedSeconds:r.creditedSeconds==null?undefined:r.creditedSeconds*share};
}

// Reconstruct only the lead-in. The player takes over at the boundary,
// and only the next judged row reaches scoring or payment.
export function oneSection(job,raw,index,resuming=false){
  const n=job.meta.number,show=runSet(n,raw);
  const count=()=>show.view().sections?.length??0;
  if(!resuming && index){
    for(let t=0;count()<index && !show.done() && t<18000;t++){
      if(n!==5){show.step(job.bots.careful(show));continue;}
      // A pointer flick can straddle a bar line. Resolve earlier calls on
      // their exact release frame so no half-flick enters the next bar.
      const g=show.view(),cue=cueFor(n,g,false,show.aim);
      show.step(cue.want.startsWith('flick-')?
        {key:'Arrow'+cue.want[6].toUpperCase()+cue.want.slice(7),firm:g.next.force}:
        {...cue,down:cue.want==='tap'});
    }
    show.pause();
  }
  if(count()!==index || show.done())throw Error('Invalid passage boundary');
  const start=show.view().tickCount??0;
  const done=()=>count()>index || show.done();
  return {...show,done,get waiting(){return show.waiting;},
    step(input){if(!done())show.step(input);},
    result(){
      const g=show.view(),row=g.sections?.[index];
      const parts=Object.fromEntries(job.meta.parts.map(k=>[k,row?.parts?.[k]??0]));
      return {mode:'production',...showScore({mode:'production',sections:row?[row]:[]},Object.keys(parts)),
        parts,take:null,passed:!!row?.parts,banked:0,seconds:Math.max(0,(g.tickCount-start)/60)};
    }};
}
