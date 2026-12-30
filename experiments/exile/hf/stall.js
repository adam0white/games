// The boatwright and the farmer in Thirteen Keys share one civilian run.
// The opening kin scope expires as HF advances. Keep their own ties too.
import { residentSpot } from '../frontier/economy.js';
import { nearby } from '../frontier/life.js';
import { keySpot } from '../frontier/key-sites.js';
import { inspect } from './runtime.js';
import { witness, DAY, ORIGIN } from './ensemble-cast.js';

const family={
  lev:{other:'dena',action:'bake',summary:'Lev delivered two flatbreads.'},
  dena:{other:'lev',action:'splice',summary:'Dena delivered three ropes.'},
};
const ids=Object.keys(family);
const entity=id=>({kind:'entity',id});
export function siblings(spec){
  const basis={kind:'evidence',id:'thirteen-keys'};
  const kinPremises=ids.map(id=>({
    id:'keys-'+id,role:'sibling',from:entity(id),to:entity(family[id].other),basis,
  }));
  spec.lifecycle.kinPremises.push(...kinPremises);
  spec.lifecycle.kinScopes.push({
    id:'keys',people:ids.map(entity),at:spec.start,kinRevision:0,
    premiseIds:kinPremises.map(t=>t.id),degrees:'source-two-step',completeness:'partial',basis,
  });
}
export function introduce(entry){
  const otherId=family[entry.id]?.other;
  if(otherId)entry.state.relationships.push({
    otherId,roles:['sibling'],lastInteraction:entry.state.body.since,
    affection:.7,trust:.7,respect:.7,familiarity:.9,ledger:0,
  });
}

// Both shifts are read before settlement clears either one. A failed
// recipe can still leave its worker at the stall for the other's handover.
export function sight(w,old,p,bodyOf){
  const id=p.person,other=family[id]?.other;
  if(!other||p.stage!=='finish'||p.disposition!=='completed')return;
  const a=old.rows[id]?.active,r=old.rows[other],b=r?.active,o=p.outcome;
  if(!a||!b||a.action!==family[id].action||b.action!==family[other].action||
    o?.actionId!==a.action||!o.evidenceId||o.status!=='completed'||o.activityId!==a.activityId||
    p.activityId!==a.activityId||o.start!==a.start||o.end!==a.start+a.duration||
    o.end!==old.at||b.start>=o.end||b.start+b.duration<o.end||
    r.deceased||r.unavailable||r.asleep||a.day!==w.day||b.day!==w.day||a.site!==b.site)return;
  const origin=residentSpot(w,id);
  if(origin?.site!==a.site||!nearby(w,origin,other))return;
  const state=bodyOf(other);
  if(!state.alive||state.downed||state.asleep)return;
  const seen=witness('shared:'+o.evidenceId,o.end,'handover','saw',0,family[id].summary);
  return {person:other,percepts:[{...seen,actorId:id,placeId:a.site,provenance:[o.evidenceId]}]};
}
export function handovers(w,old,inputs,run){
  const bodyOf=id=>{
    const result=inspect(run,{perspective:{kind:'host'},people:[id],select:['body']});
    if(!result.ok||result.value.at!==old.at)throw Error('Witness clock mismatch.');
    return result.value.people[0].parts[0].value.state;
  };
  for(const {payload:p} of inputs){
    const seen=sight(w,old,p,bodyOf);
    if(seen)p.observations.push(seen);
  }
}

// Read a retained sighting, never yesterday's stock or today's address.
// A valley day starts at 08:00 on both the solo and party clocks.
export function lastStall(actor,day){
  const other=family[actor.id]?.other;
  if(!other||!actor.social.relationships.some(r=>r.otherId===other&&r.roles.includes('sibling')))return;
  const from=ORIGIN+(day-1)*DAY;
  return actor.memory.episodes.findLast(e=>e.kind==='handover'&&e.actorId===other&&
    e.at>=from&&e.at<from+DAY&&e.summary===family[other].summary&&
    keySpot(e.placeId,actor.id)&&keySpot(e.placeId,other))?.placeId;
}

// HF exposes retained episodes in the host snapshot. Read it only
// within conversation range. Share the two sites across seats until
// the next HF step. Never retain the snapshot or send a private episode.
export function stallTalk(w,s,viewer,rows){
  if(w.day<2||!viewer?.online||viewer.health<=0||viewer.sleepUntil>w.tick)return;
  const day=w.day-1;
  for(const id of ids){
    const row=rows[id];
    if(!row||row.unavailable||row.deceased||row.action==='sleep'||s.h.rows[id].asleep||!nearby(w,viewer,id))continue;
    if(s.stalls?.generation!==s.generation||s.stalls.day!==day){
      const result=inspect(s.run,{perspective:{kind:'host'},people:ids,select:['current']});
      if(!result.ok||result.value.at!==s.h.at)throw Error('Stall clock mismatch.');
      const {people}=result.value.current;
      s.stalls={generation:s.generation,day,dena:lastStall(people.dena,day),lev:lastStall(people.lev,day)};
    }
    const site=s.stalls[id];
    if(site)row.stall={site,day};
  }
}
