import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, connect, tick } from '../experiments/exile/frontier/simulation.js';
import { residentSpot, encounter, lotQuote } from '../experiments/exile/frontier/economy.js';
import { distance, bearing } from '../experiments/exile/frontier/valley.js';
import { settle, move, choose, replay } from '../experiments/exile/hf/playback.js';
import { readJourney, exported } from '../experiments/exile/frontier/record.js';
import { recipeQuote, itemSpec, weaponDamage } from '../experiments/exile/frontier/progress.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { openValley, fresh, snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';
import { restoreRunCopy, inspect } from '../experiments/exile/hf/engine-5.3.1.js';
import { unit } from '../experiments/exile/hf/ensemble-cast.js';
import { forgeNotice } from '../experiments/exile/frontier/field-notices.js';
import { stateRevision } from '../experiments/exile/hf/roles.js';

const craft={kind:'craft',id:'hammer'};
const lesson={...craft,smithAt:0};
function advance(w,n){for(let i=0;i<n;i++)tick(w);}
const seat=(w,id='p1')=>forSeat(w,id).players[id];
function mine(n=1,rules=fresh){
  const w=openValley({seed:1,difficulty:'hearth',...rules});
  const {x,z}=residentSpot(w,'tam');
  w.tech.push('kiln','smith');
  for(let i=1;i<=n;i++){
    const p=addPlayer(w,'p'+i);
    Object.assign(p,{x:x+1,z});
    Object.assign(p.bag,{wood:9,iron:9,coal:6,grain:4});
  }
  tick(w);
  assert.equal(w.postTraffic.tam.action,'smelt');
  return w;
}
function read(w){
  const {copy}=snapshot(w).travellers.p1;
  const actor=restoreRunCopy(copy).value;
  return inspect(actor,{perspective:{kind:'host'},people:['p1'],select:['current']}).value.current.people.p1.skills.bench;
}
test('A workshop lesson needs an offer and consent on both sides. The normal recipe remains available.',()=>{
  const w=mine(),p=w.players.p1;
  assert.equal(seat(w).smithOffer,0);
  p.bag.iron=0;
  assert(!command(w,'p1',lesson).ok);
  assert.equal(seat(w).smithOffer,0,'An unpaid batch cannot reserve the teacher.');
  p.bag.iron=9;
  encounter(w,p,'tam',-.4,.8);
  assert.equal(seat(w).smithOffer,undefined);
  const before=snapshot(w);
  assert(!command(w,'p1',lesson).ok);
  assert.deepEqual(snapshot(w),before);
  assert(command(w,'p1',craft).ok);
  const prior=mine(1,{lived:true});
  assert.equal(seat(prior).smithOffer,undefined);
  assert(!command(prior,'p1',lesson).ok);
  assert(command(prior,'p1',craft).ok);
});
test('The party sees Tam leave and resume the furnace on the public tick',()=>{
  const w=mine(2);
  function cross(at,from,to){
    advance(w,at-w.tick-1);
    const link=downlink('p2',forSeat),receive=receiver(),revision=stateRevision(w);
    assert.equal(receive(link.state(w)).players.p2.smithOffer,from);
    tick(w);
    const next=receive(stateRevision(w)===revision?link.frame(w):link.state(w));
    assert.equal(next.players.p2.smithOffer,to,'Stale offer at tick '+at);
    assert.equal(next.postTraffic.tam.action,w.postTraffic.tam.action);
  }
  cross(250,0,undefined);
  cross(376,undefined,376);
});
test('The teacher can guide one sledgehammer. Both roles survive a mid-lesson restart.',()=>{
  const w=mine(6),solo=mine(),p=w.players.p1;
  const opening={...p.bag},quote=recipeQuote(w,p,'hammer');
  const link=downlink('p2',forSeat),receive=receiver();
  function other(){
    const message=JSON.stringify(link.state(w));
    assert.doesNotMatch(message,/teacherLevel|instruction|smithShift|smithLesson|forgeLesson|smithAt/);
    const players=receive(JSON.parse(message)).players;
    assert.equal(players.p1.smithOffer,undefined);
    return players.p2.smithOffer;
  }
  assert.equal(other(),0);
  for(const bad of [{...lesson,id:'bread'},{...lesson,smithAt:1},{...lesson,smithAt:false}])
    assert(!command(w,'p1',bad).ok);
  assert.deepEqual(p.bag,opening);
  assert(command(w,'p1',lesson).ok);
  assert(command(solo,'p1',lesson).ok);
  assert.equal(p.until,37);
  for(const [key,n] of Object.entries(quote.cost))assert.equal(p.bag[key],opening[key]-n);
  assert.equal(other(),undefined);
  assert(!command(w,'p2',lesson).ok);
  advance(w,17);
  const resumed=reopen(snapshot(w));
  for(const v of [w,resumed]){
    advance(v,18);
    assert.equal(seat(v).training.skills.bench,undefined);
    advance(v,1);
    assert.equal(seat(v).training.skills.bench.minutes,9);
    assert.equal(seat(v).smithOffer,undefined);
    assert.equal(seat(v,'p2').smithOffer,0);
    assert(!command(v,'p1',lesson).ok);
    assert.equal(v.players.p1.stats.craft,1);
    assert.equal(forSeat(v,'p1').events.filter(e=>e.kind==='forgeLesson'&&e.actor==='p1').length,1);
    assert(!forSeat(v,'p2').events.some(e=>e.kind==='forgeLesson'&&e.actor==='p1'));
    assert.doesNotMatch(JSON.stringify(forSeat(v,'p2')),/teacherLevel|instruction|smithShift|smithLesson/);
  }
  assert.equal(other(),0);
  advance(solo,36);
  assert.deepEqual(read(w),read(solo));
  assert.deepEqual(snapshot(w),snapshot(resumed));
  const ordinary=mine();
  assert(command(ordinary,'p1',craft).ok);
  advance(ordinary,124);
  assert.equal(read(w).practicedMs,36*unit-1);
  assert.equal(read(w).practicedMs,read(ordinary).practicedMs);
  assert(read(w).level>read(ordinary).level);
  assert.equal(seat(w).training.skills.bench.ability,186);
  assert.equal(seat(ordinary).training.skills.bench.ability,183);
  assert.deepEqual(p.bag,ordinary.players.p1.bag);
  // The item serial affects its name and grade. Compare the two one-seat runs.
  assert.deepEqual(solo.players.p1.gear,ordinary.players.p1.gear);
});

test('The same hammer lesson can improve a later knife without changing either earlier tool',()=>{
  // HF homepage. Three deliberately selected worlds, each forked at one
  // offer. Count equal outcomes too. The sample does not estimate odds.
  function work(fork,action){
    const w=reopen(fork),p=w.players.p1;
    function make(a){
      const result=command(w,p.id,a);
      assert(result.ok,result.message);
      const item=p.gear.at(-1);
      return [item.name,item.grade,weaponDamage(itemSpec(item),item.grade)];
    }
    const hammer=make(action);
    advance(w,124); // Both hosts have published their first practice credit.
    const {minutes,ability}=seat(w).training.skills.bench;
    const axe=make({kind:'craft',id:'axe'});
    advance(w,36);
    const knife=make({kind:'craft',id:'dagger'});
    return {hammer,minutes,ability,axe,knife,tick:w.tick,xp:p.xp,bag:p.bag};
  }
  for(const [seed,hammer,axe,knife,alone,taught] of [
    [1,'Alder','Sun','Kite',17,20],
    [3,'Salt','Sun','Sun',17,17],
    [11,'Moss','Tarn','Moss',20,20]
  ]){
    const fork=snapshot(mine(1,{...fresh,seed}));
    const solo=work(fork,craft),guided=work(fork,lesson);
    assert.deepEqual(solo.hammer,[hammer+' · Sledgehammer',1,42]);
    assert.deepEqual(solo.axe,[axe+' · Hewing axe',1,25]);
    assert.equal(solo.minutes,9);
    assert.equal(solo.bag.coin,15);
    assert.equal(solo.xp,35);
    assert.equal(solo.ability,183);
    assert.deepEqual(solo.knife,[knife+' · Belt knife',alone===20?2:1,alone]);
    assert.deepEqual(guided,{...solo,ability:186,knife:[knife+' · Belt knife',taught===20?2:1,taught]});
  }
});

test('Tam leaves the furnace for food on the last tick. The player keeps the tool and ordinary practice.',()=>{
  const w=mine();
  advance(w,213);
  const ordinary=reopen(snapshot(w));
  assert.equal(w.tick,214);
  assert(command(w,'p1',lesson).ok);
  assert(command(ordinary,'p1',craft).ok);
  advance(w,35);
  assert.equal(w.postTraffic.tam.action,'smelt');
  const restart=reopen(snapshot(w));
  advance(ordinary,36);
  for(const v of [w,restart]){
    advance(v,1);
    assert.notEqual(v.postTraffic.tam.action,'smelt');
    assert.match(v.events.at(-1).text,/ended early/);
    assert.deepEqual(read(v),read(ordinary));
    assert.deepEqual(v.players.p1.gear,ordinary.players.p1.gear);
    assert.deepEqual(v.players.p1.bag,ordinary.players.p1.bag);
    assert.equal(seat(v).smithOffer,undefined);
    advance(v,126);
    assert.equal(seat(v).smithOffer,376);
    assert(!command(v,'p1',lesson).ok,'A later shift needs a new offer.');
    assert(command(v,'p1',{...lesson,smithAt:376}).ok);
  }
  assert.deepEqual(snapshot(restart),snapshot(w));
});

test('On either side of a practice boundary, an interrupted lesson earns ordinary practice exactly once',()=>{
  for(const start of [214,215]){
    const w=mine();
    advance(w,start-1);
    assert(command(w,'p1',lesson).ok);
    advance(w,36);
    assert.match(w.events.at(-1).text,/ended early/);
    const ordinary={minutes:9,ability:183};
    assert.deepEqual(seat(w).training.skills.bench,start===214?ordinary:undefined);
    assert.deepEqual(seat(w).pendingPractice,start===214?undefined:['bench']);
    const v=reopen(snapshot(w));
    advance(v,125);
    assert.deepEqual(seat(v).training.skills.bench,ordinary);
    assert.equal(seat(v).pendingPractice,undefined);
    assert.equal(seat(v).stats.craft,1);
  }
});

test('A returning traveller sees their own missed smith result once, even before the craft reply',()=>{
  const w=mine(2);
  assert(command(w,'p1',lesson).ok);
  advance(w,9);
  const seen=w.seq;
  connect(w,'p1',false);
  advance(w,1);
  assert(command(w,'p2',lesson).ok);
  connect(w,'p1',true);
  const back=forSeat(w,'p1'),early='The lesson ended early. You kept the hammer.';
  assert.equal(forgeNotice(back.events,'p1',seen),early);
  assert.equal(forgeNotice(back.events,'p1',back.seq),undefined);
  assert.equal(forgeNotice(back.events,'p2',seen),undefined);
  for(const receipt of [undefined,'Equipped']){
    const pending={smith:true,receipt};
    assert.equal(forgeNotice(back.events,'p1',seen,pending),undefined);
    assert.equal(pending.receipt,receipt?'Equipped\n'+early:early);
  }
  advance(w,36);
  assert.match(forgeNotice(forSeat(w,'p2').events,'p2',seen),/Give the head a tug/);
  assert.equal(forgeNotice(forSeat(w,'p1').events,'p1',back.seq),undefined);
});

test('Offline ticks release the smith without handing the absent student any practice',()=>{
  const w=mine(2);
  assert(command(w,'p1',lesson).ok);
  advance(w,11);
  connect(w,'p1',false);
  const copy=snapshot(w),paused=reopen(copy);
  connect(paused,'p1',true);
  advance(paused,25);
  assert.equal(seat(paused).training.skills.bench.ability,186,'An empty world missed no work.');
  advance(w,42);
  assert.equal(seat(w,'p2').smithOffer,0);
  const h=snapshot(w).travellers.p1.h;
  assert.equal(h.pending,12);
  assert.equal(h.work.bench,11);
  assert.equal(h.study.bench,25);
  assert.equal(h.smithShift,undefined);
  assert.equal(h.smithLesson,undefined);
  connect(w,'p1',true);
  advance(w,113);
  assert.equal(seat(w).training.skills.bench.ability,183);
  assert.equal(seat(w).smithOffer,0);
  assert.equal(w.players.p1.stats.craft,1);
  copy.travellers.p1.h.work.bench++;
  assert.throws(()=>reopen(copy),/traveller practice/);
});

test('A guided batch excludes earlier bread and leaves the trade queue untouched',()=>{
  const w=mine(),p=w.players.p1;
  assert(command(w,'p1',{kind:'craft',id:'bread'}).ok);
  advance(w,36);
  assert(command(w,'p1',lotQuote(w,p,'mine','grain','sell',1)).ok);
  const waiting=snapshot(w).travellers.p1.h.study;
  assert(waiting.trade>0);
  assert(command(w,'p1',lesson).ok);
  assert.equal(p.training.skills.bench.ability,183);
  assert.equal(seat(w).training.skills.bench.minutes,9);
  const first=read(w);
  advance(w,36);
  assert.equal(read(w).practicedMs-first.practicedMs,36*unit-2);
  const receipt=snapshot(w).travellers.p1.h;
  assert.deepEqual(receipt.study,waiting);
  assert.equal(receipt.lesson.bench,36*unit-2);
  // Both batches take about nine minutes. The displayed total moves from 9 to 17.
  assert.equal(seat(w).training.skills.bench.minutes,17);
  assert.deepEqual(seat(w).lastPractice,{bench:8});
  advance(w,125);
  assert(p.training.skills.trade.minutes>0);
  assert.equal(p.training.skills.bench.minutes,17);
});

test('An exported journey earns the lesson by riding to the mine and rebuilding both clocks',async()=>{
  // Ordinary decisions and controls, with no alterations to inventory or location.
  const s=settle({seed:1,difficulty:'hearth',...fresh}),w=s.w,p=w.players.p1;
  async function act(a){
    const r=await choose(s,a);
    assert(r.ok,r.message);
  }
  await act({kind:'choice',npc:'mara',choice:'0.mara.rope.grain'});
  for(let i=0;i<3;i++){
    await act({kind:'craft',id:'bread'});
    move(s,36,{});
  }
  await act({kind:'research',id:'kiln'});
  await act(lotQuote(w,p,'camp','wood','buy',2));
  await act({kind:'mount'});
  const spot=residentSpot(w,'tam');
  const route=[[-36,22],[-36,17],[-32,15],[-31,10],[-34,5],[-46,1],[-40,-21],[-50,-44],[-57,-41],[-83,-56],[spot.x,spot.z]];
  for(const [x,z] of route){
    const at={x,z};
    for(let i=0;distance(p,at)>1.8;i++){
      assert(i<20,'Reach the next turn on horseback.');
      const d=distance(p,at);
      move(s,Math.min(10,Math.floor(d*1.1)),{x:(x-p.x)/d,z:(z-p.z)/d,yaw:bearing(p,at),sprint:p.stamina>25});
    }
  }
  await act({kind:'mount'});
  for(const key of ['salve','fish','herb','wool','bread','grain'])
    while(p.bag[key])await act(lotQuote(w,p,'mine',key,'sell',Math.min(6,p.bag[key])));
  for(const [key,n] of [['stone',3],['coal',3],['iron',6]])await act(lotQuote(w,p,'mine',key,'buy',n));
  await act({kind:'research',id:'smith'});
  assert.equal(w.postTraffic.tam.action,'eat');
  assert.equal(seat(w).smithOffer,undefined);
  move(s,w.postTraffic.tam.retryAt-w.tick,{});
  await act({...lesson,smithAt:seat(w).smithOffer});
  move(s,36,{});
  assert.equal(w.events.at(-1).kind,'forgeLesson');
  const file=readJourney(exported(w,s.record)),again=await replay(file,async()=>{});
  assert.deepEqual(snapshot(w),snapshot(again.w));
});
