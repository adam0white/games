import { campaign, mission } from './campaign.js';
import { gear, save, score } from './sim.js';

export const keyFor = s => s.day || s.fireId || String(s.level);
export const bestScore = (data,s) => data.best[keyFor(s)] || 0;
const opening = level => campaign.find(m => m.level === level);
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
  if (!d.best || typeof d.best!=='object' || Array.isArray(d.best)) d.best={};
  for (const [key,values] of Object.entries(prefs)) if (!values.includes(d[key])) d[key]=defaults[key];
  if (gear.indexOf(d.tool)>d.unlocked) d.tool='plain';
  // First-build wins count for the opening of each cleared village. Keep old
  // scores on their original keys and don't invent goals for a different board.
  if (!d.fires || typeof d.fires!=='object' || Array.isArray(d.fires)) {
    d.fires={};
    for(let i=0;i<d.unlocked;i++) d.fires[opening(i).id]=[];
  }
  for (const {id} of campaign) if (!Array.isArray(d.fires[id])) delete d.fires[id];
  return d;
}

export function record(data,s,earned) {
  data.current=null;
  data.last=save(s);
  if (score(s)>bestScore(data,s)) data.best[keyFor(s)]=score(s);
  if (s.day) return;
  data.seed=(data.seed+1)>>>0;
  if (s.outcome!=='won') return;
  const m=mission(s.fireId) ?? opening(s.level);
  data.fires[m.id]=[...new Set([...(data.fires[m.id]??[]),...earned])];
  if (data.unlocked===m.level && (!s.fireId || campaign[m.index+1]?.level!==m.level)) {
    data.unlocked++;
    return gear[data.unlocked];
  }
}
