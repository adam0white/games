// Full ordinary residents through the fourth day. Only the last conversation
// setup positions the friends. It does not alter a single actor decision.
import assert from 'node:assert/strict';
import { addPlayer, restInSteps, tick } from '../../experiments/exile/frontier/simulation.js';
import { context } from '../../experiments/exile/frontier/life.js';
import { visitSpot } from '../../experiments/exile/frontier/errands.js';
import { conversation } from '../../experiments/exile/frontier/story/treaty.js';
import { checkpoint, prime } from '../../experiments/exile/hf/kernel.js';
import { forSeat, openValley, reopen, snapshot } from '../../experiments/exile/hf/host.js';
import { restoreRunCopy, inspect } from '../../experiments/exile/hf/engine.js';

const args=process.argv.slice(2);
const lived=args.includes('--lived');
let w=openValley({seed:Number(args.find(arg=>arg!=='--lived')??321),difficulty:'hearth',lived});
for(const id of ['p1','p2'])addPlayer(w,id);
prime(w);
const agenda=()=>{
  const {h,copy}=checkpoint(w);
  const run=restoreRunCopy(copy).value;
  const state=inspect(run,{perspective:{kind:'host'},people:['sefa','tam','mara'],select:['agenda']}).value;
  return Object.fromEntries(state.people.map(({id,parts})=>{
    const {commitments,owed}=parts[0].value;
    assert(!owed.some(q=>q.ofId==='eid:3'),'missing the gathering cannot cause make-up debt');
    const plans=commitments.filter(q=>q.id==='eid:3'||q.id==='chapel-bell');
    assert.equal(plans.length,id==='mara'?0:1);
    return [id,{status:plans[0]?.status,attended:!!h.posts[id].attended}];
  }));
};
function resume() {
  const prior=agenda(),saved=snapshot(w);
  if(lived){
    assert.deepEqual(Object.keys(saved.travellers).sort(),['p1','p2']);
    for(const seat of Object.values(saved.travellers))assert.equal(seat.tick,w.tick);
  }else assert.equal(saved.travellers,undefined);
  w=reopen(saved);
  assert.deepEqual(agenda(),prior);
  for(const id of ['p1','p2']){
    const players=forSeat(w,id).players;
    assert.equal(!!players[id].training,lived);
    assert.equal(players[id==='p1'?'p2':'p1'].training,undefined);
  }
}
const first=agenda();
assert.equal(first.sefa.status,'pending');assert.equal(first.tam.status,'pending');
for(let day=1;day<=3;day++){
  for(const id of ['p1','p2'])assert((await restInSteps(w,id,async()=>{})).ok);
  assert.equal(w.day,day+1);
  resume();
}
while(w.dayTime<2700){
  tick(w);
  if(w.dayTime===625||w.dayTime===2375){
    const view=forSeat(w,'p1');
    assert.doesNotMatch(JSON.stringify(view),/pray-eid|chapel-bell|heldNorms|eid:3|"owed":|commitments/);
    resume();
  }
}
const end=agenda();
for(const npc of ['sefa','tam']){
  const plan=end[npc];
  assert.equal(plan.status,plan.attended?'kept':'broken');
  const {x,z}=visitSpot(w,npc);
  for(const p of Object.values(w.players))Object.assign(p,{x,z});
  const speaker=w.players.p1;
  speaker.story.opening='grain';
  speaker.story.ties[npc]={state:'friend',day:2,first:0,answer:1};
  const friend=forSeat(w,'p1'),stranger=forSeat(w,'p2');
  assert.equal(stranger.postTraffic[npc].memory,undefined);
  const talk=conversation(friend,friend.players.p1,npc,context(friend,friend.players.p1),'memory');
  assert.equal(talk.topic,'memory');
  assert.equal(talk.text.includes('missed'),!plan.attended);
  assert.equal(friend.postTraffic[npc].report,stranger.postTraffic[npc].report);
  console.log(npc,plan.status,talk.title,'private to the friend');
}
console.log('PASS day four, two visitors, three dawns, two mid-visit restores and no make-up debt');
