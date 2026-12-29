import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPlayer, command, tick, connect, restInSteps } from '../experiments/exile/frontier/simulation.js';
import { openValley, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { inspect, restoreRunCopy } from '../experiments/exile/hf/engine.js';
import { at } from '../experiments/exile/hf/ensemble-cast.js';

const start=()=>openValley({lived:true,difficulty:'hearth',seed:49});
function readActor(w,id){
  const run=restoreRunCopy(snapshot(w).travellers[id].copy).value;
  const {at,people}=inspect(run,{perspective:{kind:'host'},people:[id],select:['body','skills','control']}).value;
  return {at,body:people[0].parts[0].value.state,skills:people[0].parts[1].value,active:people[0].parts[2].value.activity};
}
test('A voted night credits no exercise twice. An absent traveller wakes on their own clock.',async()=>{
  const w=start(),a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  assert.ok(command(w,a.id,{kind:'craft',id:'bread'}).ok);
  for(let i=0;i<36;i++)tick(w);
  assert.ok(command(w,b.id,{kind:'rest'}).ok);
  assert.equal(w.day,1);
  let paused=0;
  const result=await restInSteps(w,a.id,async()=>{
    if(!paused++)assert.throws(()=>snapshot(w));
  });
  assert.ok(paused);
  assert.ok(result.ok,result.message);
  const first=readActor(w,a.id);
  assert.equal(first.active,null);
  assert.equal(first.at,at(w.dayLength));
  assert.ok(first.body.alive);
  assert.ok(first.body.sleepPressure<.4);
  assert.deepEqual(b.training.skills,{});
  assert.deepEqual(Object.keys(a.training.skills),['bench']);
  assert.equal(a.training.skills.bench.minutes,9);
  const resumed=reopen(snapshot(w));
  connect(resumed,b.id,false);
  const before=readActor(resumed,b.id);
  assert.ok(command(resumed,a.id,{kind:'rest'}).ok);
  assert.deepEqual(before,readActor(resumed,b.id));
  const second=readActor(resumed,a.id);
  assert.equal(second.at,at(w.dayLength*2));
  assert.equal(second.skills.find(s=>s.id==='bench').practicedMs,first.skills.find(s=>s.id==='bench').practicedMs);
  assert.deepEqual(reopen(snapshot(resumed)).players,resumed.players);
});

test('Paying for an instant job and skipping immediately to dawn cannot bank exercise',()=>{
  const w=start(),a=addPlayer(w,'p1');
  assert.ok(command(w,a.id,{kind:'craft',id:'bread'}).ok);
  assert.ok(command(w,a.id,{kind:'rest'}).ok);
  for(let i=0;i<125;i++)tick(w);
  assert.deepEqual(a.training.skills,{});
});
