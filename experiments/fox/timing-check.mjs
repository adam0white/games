import assert from 'node:assert/strict';
import {roster} from './test-roster.mjs';
import {quality} from './take.js';
import {player as fly} from './jobs/bird/players.js';
import {player as catchMoon} from './jobs/bite/hands.js';
import {caller} from './jobs/call/players.js';
import {player as carry} from './jobs/street/players.js';
import {playAt} from './jobs/answer/players.js';
import {player as lead} from './jobs/night/players.js';
import {wind,record} from './jobs/moon/lesson.js';

function take(job,set,hand,seed=12) {
  const sim=job.create({seed,set,mode:'take'});
  for(let i=0; i<18000 && !sim.done(); i++) sim.step(hand(sim));
  assert.ok(sim.done(),job.meta.id);
  return sim.result();
}
const moon=roster.get(1);
export function moonRow(tale) {
  function at(delay) {
    if(delay<0){
      // Preserve the old recording curve for archived short hands. A new
      // release there instead waits until we actually finish the count.
      const sim=moon.create({mode:'take',set:{tale}}),g=sim.view();
      const hold=()=>sim.step({down:true,x:.5-wind(g.set,g.t+1)/10});
      while(g.t<g.set.third+delay)hold();
      const at=g.t;
      const archived=record(g.set,g.path).score;
      for(let i=0;i<200;i++)sim.step({down:false});
      assert.ok(!sim.done() && g.t===at && g.phase==='ready');
      while(g.t<g.set.third)hold();
      for(let i=0;i<100;i++)sim.step({down:false});
      assert.ok(sim.done() && moon.unpack(sim.result().take).score>0);
      return archived;
    }
    const r=take(moon,{tale},s=>{
      const {set,t}=s.view();
      return {x:.5-wind(set,t+1)/10,down:t<set.third+delay};
    });
    return moon.unpack(r.take).score;
  }
  return {tale,on:at(0),late:at(12),early:at(-12),beforeOne:at(-(tale===1?661:721)),held:at(120)};
}
const rows=[1,2,3,4,5].map(moonRow);
console.table(rows);
for(const r of rows) {
  assert.ok(r.on>r.late && r.late>r.early && r.early>r.beforeOne && r.held>r.beforeOne);
  assert.equal(r.beforeOne,0);
}

// Apply the same signed shift at every required action in a fresh set.
// Lamp follows the light continuously. It has no release to anticipate.
const controls={
  bird:d=>fly(0,0,{release:d}),
  bite:d=>catchMoon(18,0,{early:18,finish:d}),
  lamp:d=>s=>{
    const g=s.view(), p=roster.get(4).bots.isolate.framing[1](s);
    if(g.t>=g.p.shut+d && g.t<g.p.shut) p.down=false;
    return p;
  },
  call:d=>caller(0,0,{offset:()=>d}),
  street:d=>carry(d,0,d),
  answer:d=>playAt({offset:d}),
  towns:d=>s=>{
    const g=s.view();
    return g.phase==='ready'?{down:true}:g.left===1-d?{x:.25+.5*g.offer.loop,y:.78,down:true}:{};
  },
  night:d=>lead(0,0,d),
};
const errors=[];
for(const seed of [12,37,103]) for(const [n,job] of roster) {
  if (n===1) continue;
  const id=job.meta.id;
  const [on,late,early,very]=(id==='lamp'?[0,6,-24,-48]:[0,6,-6,-24]).map(d=>
    Math.round(100*quality(take(job,job.sets(seed,1),controls[id](d),seed).parts)));
  if(seed===12) console.log(id,on,late,early,very);
  if(!(on>=late && (id==='lamp' || on>late) && late>early && early>very))
    errors.push({seed,id,on,late,early,very});
}
assert.deepEqual(errors,[]);
console.log('PASS timing order on every job, including shortened Lamp exposures');
