// Defeated foes stay where they fell until the authority removes or
// returns them. A confirmed HF loss takes precedence over a combat pose.
import { gone } from './absence.js';
import { HZ } from './mechanics.js';
import { formatGoods, give } from './progress.js';

export function presentFoe(w,e){
  return (e.health>0||e.motion==='fall')&&!gone(w,e.id);
}

export function fallen(w,e,reduced){
  if(e.health>0)return 0;
  if(reduced)return 1;
  return Math.min(1,Math.max(0,w.tick-e.since)/HZ);
}

// The award has already been credited by the authority. A party member
// only sees the public outcome. Two arrows can land in one snapshot.
export function spoils(events,id,after){
  let count=0,name;
  const items={};
  for(const e of events){
    if(e.seq<=after||e.kind!=='victory'||e.actor!==id||!e.loot)continue;
    name=e.text.replace(/\.$/,'');
    give(items,e.loot);
    count++;
  }
  const goods=count&&formatGoods(items);
  return goods?(count===1?name:count+' foes defeated')+' · '+goods+' added to Pack':'';
}
