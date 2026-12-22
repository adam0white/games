import { campaign, mission } from './campaign.js';
import { count, subset, villageState } from './community.js';
import { ledgerState, creditStars } from './ledger.js';
import { replaySeason } from './season.js';
import { memories } from './stories.js';
import { gear, save, score, replay } from './sim.js';

export const checkpointKey=s=>s.fireId?'campaignCurrent':s.day?'dailyCurrent':'current';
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

// This tab may predate fields already on disk. Carry them through validation.
const fields=value=>value && typeof value==='object' && !Array.isArray(value) ? value : {};
function restoreTown(raw) {
  const town=villageState(raw);
  town.people=town.people.map((person,i)=>{
    const old=raw?.people?.[i];
    // Invalid known counts are omitted by villageState, so don't reinsert them.
    const extra=Object.entries(fields(old?.events)).filter(([key])=>!Object.hasOwn(memories,key));
    return {...fields(old),...person,events:{...Object.fromEntries(extra),...person.events}};
  });
  return {...fields(raw),...town};
}

function saved(s,previous) {
  // Optional fields omitted by save() must stay absent, e.g. fireId on a daily.
  const {prep,fireId,dryLevel,...other}=previous??{};
  const result={...other,...save(s)};
  if (result.prep) {
    const extra=Object.entries(fields(prep)).filter(([key])=>!Object.hasOwn(result.prep,key));
    result.prep={...result.prep,...Object.fromEntries(extra)};
  }
  return result;
}

export function prefix(a,b) {
  return a && b && a.seed===b.seed && a.day===b.day && a.level===b.level && a.tool===b.tool &&
    a.fireId===b.fireId && a.dryLevel===b.dryLevel && JSON.stringify(a.prep)===JSON.stringify(b.prep) &&
    a.moves.length<=b.moves.length && a.moves.every((m,i)=>JSON.stringify(m)===JSON.stringify(b.moves[i]));
}

export function restore(stored,defaults,prefs) {
  const d = {v:1,unlocked:0,seed:1,best:{},...defaults,...(stored?.v===1?stored:{})};
  if (!Number.isInteger(d.unlocked) || d.unlocked<0 || d.unlocked>5) d.unlocked=0;
  d.seed=count(d.seed,0xffffffff,1);
  d.best=d.best && typeof d.best==='object' && !Array.isArray(d.best)
    ? Object.fromEntries(Object.entries(d.best).filter(([,n])=>Number.isFinite(n))) : {};
  for (const [key,values] of Object.entries(prefs)) if (!values.includes(d[key])) d[key]=defaults[key];
  if (d.seenRules!==undefined) d.seenRules=subset(d.seenRules,[...new Set(campaign.flatMap(m=>m.rules))]);
  d.revision=count(d.revision);
  d.town=restoreTown(d.town);
  d.ledger=ledgerState(d.ledger);
  if (d.ledger.workWins.includes(d.ledger.townWin)) d.town.workEligible=false;
  if (d.dry!=null) {
    try { replaySeason(d.dry); } catch { delete d.dry; }
  }
  d.drySeed=count(d.drySeed,0xffffffff,1);
  // The village page can advance unlocked between any two campaign visits.
  // Only a chapter's final fire earns an unlock. Village wins credit just its opener.
  d.fires=d.fires && typeof d.fires==='object' && !Array.isArray(d.fires) ? {...d.fires} : {};
  for (const m of campaign) {
    if (!Array.isArray(d.fires[m.id])) delete d.fires[m.id];
    else {
      d.fires[m.id]=subset(d.fires[m.id],m.goals);
      if (closesChapter(m)) d.unlocked=Math.max(d.unlocked,m.level+1);
    }
  }
  for (let i=0;i<d.unlocked;i++) d.fires[opening(i).id]??=[];
  creditStars(d);
  if (gear.indexOf(d.tool)>d.unlocked) d.tool='plain';
  for (const key of ['current','last','dailyCurrent','campaignCurrent','campaignLast']) {
    if (d[key]==null) continue;
    try {
      const s=replay(d[key]);
      if ((key==='dailyCurrent' && !s.day) || (key.startsWith('campaign') && !s.fireId) || (/last$/i.test(key) && !s.outcome)) throw Error();
      d[key]=saved(s,d[key]);
    } catch { d[key]=null; }
  }
  // Older builds shared the village checkpoint with campaign and daily fires.
  function migrate(old,slot) {
    if (!d[slot]) d[slot]=d[old];
    else if (prefix(d[slot],d[old])) d[slot]={...d[slot],moves:d[old].moves};
    d[old]=null;
  }
  if (d.current?.fireId || d.current?.day) migrate('current',checkpointKey(d.current));
  if (d.last?.fireId) migrate('last','campaignLast');
  return d;
}

export function checkpoint(data,s) {
  const key=checkpointKey(s);
  data[key]=saved(s,s.turn ? data[key] : null);
}

export function record(data,s,earned) {
  const key=checkpointKey(s);
  data[s.fireId?'campaignLast':'last']=saved(s,data[key]);
  data[key]=null;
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
