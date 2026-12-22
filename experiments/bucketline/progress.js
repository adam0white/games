import { campaign, mission } from './campaign.js';
import { gear, save, score } from './sim.js';

export const keyFor = s => s.day || s.fireId || String(s.level);
export const bestScore = (data,s) => data.best[keyFor(s)] || 0;
const opening = level => campaign.find(m => m.level === level);
const closesChapter = m => campaign[m.index+1]?.level !== m.level;
export const available = (data,m) => !m.index || !!data.fires[m.id] ||
  !!data.fires[campaign[m.index-1].id] || (m === opening(m.level) && m.level <= data.unlocked);
export function nextFire(data,index=-1) {
  const waiting = m => !data.fires[m.id] && available(data,m);
  return campaign.find(m => m.index > index && waiting(m)) ?? campaign.find(waiting);
}

export function restore(stored,defaults,prefs) {
  const d = {v:1,unlocked:0,seed:1,best:{},...defaults,...(stored?.v===1?stored:{})};
  if (!Number.isInteger(d.unlocked) || d.unlocked<0 || d.unlocked>5) d.unlocked=0;
  if ((d.seed>>>0)!==d.seed) d.seed=1;
  d.best=d.best && typeof d.best==='object' && !Array.isArray(d.best)
    ? Object.fromEntries(Object.entries(d.best).filter(([,n])=>Number.isFinite(n))) : {};
  for (const [key,values] of Object.entries(prefs)) if (!values.includes(d[key])) d[key]=defaults[key];
  if (!Array.isArray(d.seenRules)) delete d.seenRules;
  // The village page can advance unlocked between any two campaign visits.
  // Only a chapter's final fire earns an unlock. Village wins credit just its opener.
  d.fires=d.fires && typeof d.fires==='object' && !Array.isArray(d.fires) ? {...d.fires} : {};
  for (const m of campaign) {
    if (!Array.isArray(d.fires[m.id])) delete d.fires[m.id];
    else if (closesChapter(m)) d.unlocked=Math.max(d.unlocked,m.level+1);
  }
  for (let i=0;i<d.unlocked;i++) d.fires[opening(i).id]??=[];
  if (gear.indexOf(d.tool)>d.unlocked) d.tool='plain';
  // Recover records written by the first campaign build into the village slots.
  for (const [old,slot] of [['current','campaignCurrent'],['last','campaignLast']]) {
    if (d[old]?.fireId!==undefined) {
      d[slot]??=d[old];
      d[old]=null;
    }
  }
  return d;
}

export function checkpoint(data,s) {
  data[s.fireId?'campaignCurrent':'current']=save(s);
}

export function record(data,s,earned) {
  data[s.fireId?'campaignCurrent':'current']=null;
  data[s.fireId?'campaignLast':'last']=save(s);
  if (score(s)>bestScore(data,s)) data.best[keyFor(s)]=score(s);
  if (s.day) return;
  data.seed=(data.seed+1)>>>0;
  if (s.outcome!=='won') return;
  const m=mission(s.fireId) ?? opening(s.level);
  data.fires[m.id]=[...new Set([...(data.fires[m.id]??[]),...earned])];
  if (data.unlocked===m.level && (!s.fireId || closesChapter(m))) {
    data.unlocked++;
    return gear[data.unlocked];
  }
}
