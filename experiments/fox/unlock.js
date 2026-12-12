// The old list remains the only source of truth about what was seen.
// "bought" records a purchase, not a second announcement of the wick.
import { words as W } from './text.js';
import { mastered } from './sim.js';
import { jobs } from './econ.js';

export const motions = ['still','drift','gust','knock','fox'];
export const cards = W.pages;
export const remembered = run => run.unlocked.filter(k => Object.hasOwn(cards,k));
export function visitors(run) {
  if (run.unlocked.includes('groups')) return 12;
  return W.guests.filter((_,i)=>run.unlocked.includes('face'+(i+1))).length;
}
export function nextGuest(run) {
  const n = visitors(run);
  const total = Math.min(12,run.watchers + Math.max(0,run.counted - 2));
  if (n<8 && n<total) return 'face'+(n+1);
  if (n===8 && total>=12) return 'groups';
  if (n===12 && run.company.encores && !run.unlocked.includes('crowd')) return 'crowd';
}
export const linkId = link => link.to+'_'+(link.unit || Object.keys(W.links).find(k => W.links[k]===link.label));

// A level-triggered queue survives losing focus, changing rooms and reloading.
// Nothing calls this on a timer. A ticket and its choices are separate rests.
export function waiting(run,v,installed,simple) {
  const has = k => run.unlocked.includes(k);
  const job = v.jobs[run.job-1];
  const next = Math.min(v.job,v.completed+1,installed);
  const grant = next>1 && jobs[next-1].id;
  const canOrder = v.auto.encore || v.stars>=v.licenses.encore;
  return [
    ['thread',true],
    ['production',true],
    ['flow',run.counted>=19],
    ['wick',has('flow') && v.shop.wicks.max],
    ['forecast',(!v.kitchen || has('bought')) && (v.flags.forecast || v.forecasts.encore.canReset)],
    [grant,grant && (next!==4 || has('pupils'))],
    ['pupils',v.schools],
    ['trick',v.flags.tricks],
    ['buyer',has('stars')],
    ['tourChoice',v.forecasts.tour.canReset && has('trick')],
    ['orders',v.tours && v.completed>=Math.min(3,installed) && (has('stars') || v.auto.encore)],
    ['class',v.forecasts.school.canReset && (has('order') || !has('stars') || !canOrder || run.deferred)],
    ['open',v.schools && v.jobs.some(j=>j.rehearsal.forecast.canReset)],
    ['retake',true],
    ['hard',run.job===1 && has('flow') && mastered(v)],
    ['cloth',!simple && has('bought') && v.shop.cloth.max],
    ['seats',has('cloth') && v.shop.seats.max],
    ['factor',!simple && has('flow') && run.shows && job.attempts>1],
    ['reels',has('factor') && job.takes.length>1],
    ['compare',has('reels') && job.takes.length>1 && run.shows>1],

  ].filter(([id,ready])=>ready && !has(id)).map(([id])=>id);
}
export function incidental(run) {
  const seen = k=>run.unlocked.includes(k);
  const guest=nextGuest(run);
  if (guest && visitors(run)<8) return guest;
  for (const [n,id] of [[3,'longWick'],[6,'sharp'],[11,'wide']])
    if (run.counted>=n && !seen(id)) return id;
  return guest;
}

export function migrate(run,s,scene) {
  if (run.book===1) {
    const f=run.fold;
    if (new Set(run.unlocked).size!==run.unlocked.length ||
        !run.unlocked.every(k=>Object.hasOwn(cards,k)||k==='bought') ||
        (run.firstDrop && (run.screen!=='house' || !s.apprentices || !run.unlocked.includes('pupils'))) ||
        (run.weave!==undefined && (!Number.isInteger(run.weave) || run.weave<2 ||
          run.weave>Math.min(s.completed+1,s.job,jobs.length) || !f?.id?.startsWith(jobs[run.weave-1].id+'_'))) ||
        !Number.isSafeInteger(run.rest) || run.rest<0 ||
        (f && (!Object.hasOwn(cards,f.id) || !['read','use'].includes(f.phase) ||
          (f.phase==='use')!==run.unlocked.includes(f.id) ||
          (f.ticket && !['encore','tour','school','open'].includes(f.ticket))))) throw Error();
    return;
  }
  const met=new Set(run.unlocked), seen=k=>met.has(k);
  const all = new Set(['moon','settings','return']);
  const add=(...ids)=>ids.forEach(id=>all.add(id));
  if (!s.kitchen || run.mode!=='learn' || run.job!==1 || s.completed)
    add(...motions,'telling');
  else add(...motions.slice(0,(scene?.motion??0)+1));
  if (run.rounds || s.completed || !s.kitchen) add('result','last');
  if (seen('copy')) add('offer','thread');
  if (seen('production')) add('windows','retake');
  if (seen('stars')) add('buyer');
  if (s.schools) add('specialty','pupils');
  if (s.jobs.some(j=>j.rehearsal.record)) add('opening');
  if (seen('flow') && mastered(s)) add('hard');
  if (s.completed>=7) add('ending');
  for (let n=1;n<=Math.min(8,Math.max(run.watchers||0,seen('copy')?8:0));n++) add('face'+n);
  if (seen('copy')) add('groups');
  if (s.encores) add('crowd');
  for(const [n,id] of [[3,'longWick'],[6,'sharp'],[11,'wide']]) if(run.counted>=n) add(id);
  for(const id of met) if(Object.hasOwn(cards,id)||id==='bought') add(id);
  for(const j of jobs) {
    if(j.job<=run.played || (j.job<=s.job && j.job<=s.completed+1 && (j.job!==4 || seen('lamp')))) add(j.id);
    if(j.job<=run.played) for(const key of Object.keys(cards))
      if(key.startsWith(j.id+'_') && (key!=='night_lastLift' || s.completed===9)) add(key);
  }
  Object.assign(run,{book:1,rest:0,fold:null,unlocked:[...all]});
}
