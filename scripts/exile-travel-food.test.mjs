import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, addPlayer, connect, restore } from '../experiments/exile/frontier/simulation.js';
import { moveHero, maintain, intent, HZ, suffer, restReading } from '../experiments/exile/frontier/mechanics.js';
import { training } from '../experiments/exile/frontier/training.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { use, useQuote } from '../experiments/exile/frontier/life.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { fresh, learning, openValley } from '../experiments/exile/hf/host.js';

const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b);
const world=(dayLength,difficulty='iron',old=false)=>{
  const w=createWorld({seed:81283,difficulty,full:true,dayLength,...(old?learning:fresh)});
  const p=addPlayer(w,'p1');
  p.training=training(1);
  return [w,p];
};

function hosted(dayLength,options=fresh){
  const w=openValley({seed:81283,difficulty:'iron',dayLength,...options});
  return [w,addPlayer(w,'p1')];
}

// Four steps out and four steps back in each second. The clock offset
// changes which frame the old meter saw. In the new game rotate the
// input in each window. Measure actual travel, including the slope.
function walk(clock,offset,old=false,difficulty='iron',pace={}){
  const [w,p]=world(clock,difficulty,old);
  Object.assign(p,{x:-35.4,z:25,health:64,hunger:52,...pace});
  let charge=0,rest=0;
  for(let i=0;i<HZ*10;i++){
    w.tick=w.dayTime=i+1+(old?offset:0);
    const x=p.x,z=p.z;
    const phase=old?i%HZ:(i+HZ-offset)%HZ;
    moveHero(w,p,intent({x:phase<4?1:phase<8?-1:0,z:0,yaw:0}));
    const moved=Math.hypot(p.x-x,p.z-z);
    charge+=Math.min(moved,8/HZ);
    if(moved===0)rest++;
    maintain(w,p);
  }
  return {food:52-p.hunger,hp:p.health,charge,rest};
}
test('movement spends food and resting by the fire heals for the actual ticks on both clocks',()=>{
  for(const clock of [6000,12000])for(const [mode,scale] of [['hearth',.28],['road',.75],['winter',1.42],['iron',1.25]]){
    for(let at=0;at<HZ;at++){
      const {food,hp,charge,rest}=walk(clock,at,false,mode);
      assert(charge>15&&charge<20);assert.equal(rest,120);
      const cost=(1.35+charge*.011)*scale*6000/clock;
      near(food,cost-(mode==='hearth'?12:0));
      near(hp,76);
    }
  }
  const skilled=walk(6000,0,false,'iron',{skills:['hearth']});
  near(skilled.food,.7*(1.35+skilled.charge*.011)*1.25);
});

test('earlier worlds replay their original food and healing samples',()=>{
  const stopped=walk(6000,0,true),going=walk(6000,15,true);
  near(stopped.charge,going.charge);
  near(stopped.food,1.6875);
  assert(going.food>2.2);
  assert.deepEqual([stopped.hp,going.hp],[84,64]);
});

test('a fire counts safe rest only, including inside and on the islands',()=>{
  for(const {x,z} of [{x:-34,z:23},{x:1024,z:1},ISLANDS.light.goal]){
    const [w,p]=world(12000);
    Object.assign(p,{x,z,health:70,hitAt:0});
    const wait=n=>{while(n--){w.dayTime=++w.tick;maintain(w,p);}};
    wait(HZ*5);near(p.health,70);
    wait(HZ/2);near(p.health,70);
    p.speed=4;wait(HZ/2);near(p.health,71);p.speed=0;
    p.hunger=0;wait(HZ);near(p.health,70.5);
    p.hunger=80;p.warmth=0;wait(HZ);near(p.health,70.5);
  }
});

test('Settle the last steps once on departure or a fall, never on a read or a repeated connection',()=>{
  for(const clock of [6000,12000])for(const n of [1,7,19]){
    const [w,p]=hosted(clock);
    const before=p.hunger;
    const charge=n/HZ*1.25*6000/clock*(.135+8*.011);
    for(let i=0;i<n;i++){
      w.dayTime=++w.tick;
      p.speed=14;
      maintain(w,p);
    }
    assert.equal(p.hunger,before);
    near(p.foodDue,charge);
    const saved=JSON.stringify(w);
    assert.equal(connect(w,p.id,true),true);
    assert.equal(JSON.stringify(w),saved);
    assert.doesNotMatch(JSON.stringify(project(w,'p2').players.p1),/foodDue|fireTicks/);
    const fell=restore(saved),q=fell.players.p1;
    near(q.foodDue,charge);
    suffer(fell,q,200,'a fall');
    assert.equal(q.health,0);
    near(q.hunger,before-charge);
    assert.equal(q.foodDue,0);
    for(const online of [false,false,true,false]){
      assert(connect(w,p.id,online));
      near(p.hunger,before-charge);
      assert.equal(p.foodDue,0);
      assert.equal(p.fireTicks,0);
    }
  }
});

test('A minor injury cancels fire time. Do not reprice a meal on every movement packet',()=>{
  const [w,p]=world(12000);
  Object.assign(p,{x:-34,z:23,hunger:60.001,health:70});
  const quoted=useQuote(w,p,'bread').action;
  for(let i=1;i<HZ;i++){w.dayTime=w.tick=i;maintain(w,p);}
  assert.equal(p.fireTicks,HZ-1);
  assert.deepEqual(useQuote(w,p,'bread').action,quoted);
  assert(use(w,p,'bread',quoted).ok);
  suffer(w,p,1,'a scratch');
  assert.equal(p.fireTicks,0);
  w.dayTime=++w.tick;maintain(w,p);
  near(p.health,69);
});

test('Only a new traveller can carry a physically possible fraction of a second',()=>{
  const [w,p]=hosted(6000);
  w.dayTime=w.tick=1;
  Object.assign(p,{x:-34,z:23,hunger:80.001});
  maintain(w,p);
  assert.deepEqual(restReading(w,p).food,[81,62]);
  const read=changes=>restore(JSON.stringify({...w,players:{p1:{...p,...changes}}}));
  assert.equal(read({}).players.p1.fireTicks,1);
  for(const change of [{fireTicks:-1},{fireTicks:.75},{fireTicks:2},{fireTicks:undefined},
    {foodDue:undefined},{foodDue:-1},{foodDue:.015},{online:false},{health:0}]){
    assert.throws(()=>read(change));
  }
  assert.throws(()=>restore(JSON.stringify({...w,rules:undefined})));
  const [old]=hosted(6000,learning);
  assert.doesNotThrow(()=>restore(JSON.stringify(old)));
  old.players.p1.foodDue=.001;
  assert.throws(()=>restore(JSON.stringify(old)));
});
