// Run all three roles in one room, then rotate roles from the same save.
import assert from 'node:assert/strict';
import { openValley, snapshot, reopen, forSeat } from '../../../experiments/exile/hf/host.js';
import { prime } from '../../../experiments/exile/hf/kernel.js';
import { addPlayer, command, tick } from '../../../experiments/exile/frontier/simulation.js';
import { cartTicket } from '../../../experiments/exile/frontier/cart.js';
import { at, unit } from '../../../experiments/exile/hf/ensemble-cast.js';
import { restoreRunCopy } from '../../../experiments/exile/hf/engine.js';
import { self } from '../../../experiments/exile/hf/traveller-clock.js';
import { clockText } from '../../../experiments/exile/frontier/mechanics.js';
import { trailGoal } from '../../../experiments/exile/frontier/roadbook.js';
import { distance, siteAt } from '../../../experiments/exile/frontier/valley.js';

const ids = ['p1','p2','p3'];
const room = openValley({seed:31, difficulty:'road', lived:true});
addPlayer(room, ids[0]);
prime(room);
for (const id of ids.slice(1)) addPlayer(room,id);
function forward(w,p){
  const target = trailGoal(w,p,'hill').point;
  const d = distance(p,target);
  assert.ok(d > 0);
  return {x:(target.x-p.x)/d, z:(target.z-p.z)/d, sprint:true};
}
function board(w,id,to){
  const t = cartTicket(w,w.players[id],to);
  assert.equal(t?.fare,1);
  const accepted = command(w,id,t);
  assert.ok(accepted.ok,accepted.message);
  return t.ticks;
}
// Visit Lambing Hill together to discover it. Pay for the ride home.
// Finish the earlier work in all three staggered practice windows.
while (room.tick < 375){
  const inputs = {};
  for (const id of ids){
    const p = room.players[id];
    if (!p.visited.includes('hill')) inputs[id] = forward(room,p);
    else if (!p.cart && siteAt(p)==='hill') board(room,id,'camp');
  }
  tick(room,inputs);
}
const checkpoint = JSON.stringify(snapshot(room));
const measurements = [];
function view(w,id){
  const seat = forSeat(w,id), owner = seat.players[id];
  for (const k of ids.filter(k=>k!==id)){
    assert.ok(!seat.players[k].training);
    assert.ok(!seat.players[k].bag);
  }
  const {h,copy} = snapshot(w).travellers[id];
  const {skills} = self(restoreRunCopy(copy).value,id);
  const trail = skills.find(r=>r.id==='trail');
  assert.ok(skills.every(s=>s.id==='trail'||s.practicedMs===0));
  assert.deepEqual(h.work,{});
  assert.equal(h.at+h.pending*unit,at(w.tick));
  return {time:clockText(seat),town:siteAt(owner),coins:owner.bag.coin,
    minutes:owner.training.skills.trail.minutes,ability:owner.training.skills.trail.ability,
    settled:h.at,waiting:h.pending,practiced:trail.practicedMs};
}
const starts = Object.fromEntries(ids.map(id=>[id,view(room,id)]));
assert.deepEqual(ids.map(id=>starts[id].minutes), [39,40,41]);
for (const id of ids){
  assert(room.players[id].visited.includes('hill'));
  const start = starts[id];
  assert.deepEqual([start.town,start.time,start.coins], ['camp','09:30',14]);
}
function branch(cart,run,idle){
  const w = reopen(JSON.parse(checkpoint));
  const duration = board(w,cart,'hill');
  const arrived = {};
  while (w.tick < 625){
    const mover = w.players[run];
    tick(w,arrived[run]?{}:{[run]:forward(w,mover)});
    for (const id of [cart,run]){
      const p = w.players[id];
      if (!arrived[id]&&!p.cart&&siteAt(p)==='hill'){
        arrived[id] = {tick:w.tick,time:clockText(w)};
      }
    }
  }
  assert.equal(arrived[cart].tick,375+duration);
  assert.deepEqual(arrived[cart], {tick:440,time:'09:45'});
  assert.deepEqual(arrived[run], {tick:541,time:'10:09'});
  for (const [mode,id] of Object.entries({cart,run,idle})){
    const now = view(w,id), start = starts[id];
    assert.equal(now.time,'10:30');
    assert.equal(now.settled-start.settled,3600000);
    assert.equal(now.waiting,start.waiting);
    assert.equal(now.town,id===idle?'camp':'hill');
    assert.equal(now.coins,start.coins-Number(mode==='cart'));
    if (mode==='run'){
      assert.equal(now.minutes,{p1:79,p2:79,p3:80}[id]);
      assert(now.ability>start.ability);
    }else{
      assert.equal(now.minutes,start.minutes);
    }
    const practiceMs = now.practiced-start.practiced;
    assert.equal(practiceMs,mode==='run'?2390396:0);
    measurements.push({seat:id,mode,arrival:arrived[id]?.time??null,until:now.time,
      coins:now.coins,minutes:[start.minutes,now.minutes],practiceMs});
  }
}
for (let i=0;i<ids.length;i++) branch(...ids.slice(i),...ids.slice(0,i));
for (const id of ids){
  const modes = measurements.filter(r=>r.seat===id).map(r=>r.mode);
  assert.deepEqual(modes.sort(),['cart','idle','run']);
}
console.log(JSON.stringify(measurements));
