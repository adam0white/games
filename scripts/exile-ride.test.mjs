import assert from 'node:assert/strict';
import test from 'node:test';
import { errand } from '../experiments/exile/hf/barley.js';
import { practicePath } from '../experiments/exile/frontier/ride-path.js';
import { roadBearing } from '../experiments/exile/frontier/bearing.js';
import { nearby } from '../experiments/exile/frontier/life.js';
import { bearing, distance, siteAt } from '../experiments/exile/frontier/valley.js';
import { fieldCue, ridePanel } from '../experiments/exile/frontier/ride-copy.js';

import { reveal } from '../experiments/exile/frontier/ride-book.js';

test('each new tool follows the need for it, including chapter jumps and replays',()=>{
  const opened=new Set(),tools=['pause','journal','map','pack','market','skills'];
  const steps={walk:1,talk:1,mara:2,call:3,coming:3,mount:3,face:4,ride:4,
    market:5,offer:5,choice:5,result:6,homeward:6,handoff:6,home:6};
  for(const [stage,count] of Object.entries(steps)){
    reveal(stage,opened);
    assert.deepEqual([...opened],tools.slice(0,count),stage);
  }
  for(const [stage,count] of [['call',3],['offer',5]]){
    const jump=new Set();
    reveal(stage,jump);
    assert.deepEqual([...jump],tools.slice(0,count));
    reveal(stage,opened);
    assert.deepEqual([...opened],tools,'replay never takes a learned shortcut back');
  }
});

// The worker sends a clone. Exercise the accepted movement rules on those
// public views. Do not advance the stall's clock or inject a contact.
const worker=errand(),morning=structuredClone(worker().scene);
function input(yaw,pace){
  const n=Math.min(1,pace);
  return {x:n*Math.sin(yaw),z:-n*Math.cos(yaw),yaw,sprint:pace>1};
}
function hold(path,dt,pace,turn=0){
  const yaw=path.p.yaw+turn;
  for(let i=0;i<10/dt&&path.stage==='walk';i++)path.step(input(yaw,pace),dt);
  assert.equal(path.stage,'talk','a straight walk from the starting road reaches Mara');
  assert(nearby(path.w,path.p,'mara'));
  assert.equal(path.p.speed,0);
}
function saddle(path,dt){
  assert.equal(path.stage,'call');
  assert.equal(path.act('mount'),false);
  assert(path.act('whistle'));
  assert.equal(path.stage,'coming');
  assert.equal(path.act('whistle'),false);
  const start={...path.p.horse},time=path.w.tick,steps=path.motionTick;
  for(let i=0;i<16/dt&&path.stage==='coming';i++)path.step({},dt);
  assert.equal(path.stage,'mount');
  assert(path.motionTick>steps,'the live map must animate the approaching horse');
  assert.equal(path.w.tick,time,'practice does not advance the market');
  assert(distance(path.p.horse,start)>1);
  assert(path.act('mount'));
  assert(path.p.mounted);
  assert(!path.act('mount'));
  assert(path.act('orient'));
}
function ride(path,dt,pace,person){
  const {w,p,stage}=path;
  const clock=w.tick,steering=roadBearing();
  steering.face(path.goal().point,path.goal);
  const d={x:0,z:-Math.min(1,pace)};
  for(let i=0;i<25/dt&&path.stage===stage;i++){
    const next=steering.steer(d,i*dt*1000);
    assert(next?.point,'unbroken road to '+person);
    path.step(input(bearing(p,next.point),pace),dt);
  }
  assert.equal(path.stage,person==='oda'?'market':'handoff');
  assert.equal(siteAt(p),person==='oda'?'hill':'camp');
  assert(nearby(w,p,person));
  assert(p.mounted);
  const end={x:p.x,z:p.z};
  for(let i=0;i<8;i++)path.step(input(p.yaw,pace),dt);
  assert.equal(distance(p,end),0,'held input stops at the speaker');
  assert.equal(w.tick,clock);
}

test('Mara is reachable on foot with a partial stick, keyboard or sprint, including a small heading error',()=>{
  // The original approach placed a tree across two of the three straight paths.
  for(const pace of [.55,1,1.59]){
    for(const offset of [0,1,-1,2,-2,4,-4,6,-6,8,-8]){
      const path=practicePath(structuredClone(morning));
      assert(!path.act('talk'));
      hold(path,.05,pace,offset/45);
      assert(!path.act('accept'));
      assert(path.act('talk'));assert(path.act('accept'));
      saddle(path,.05);
      ride(path,.05,1,'oda');
    }
  }
});

test('Chapter starts and return trips stop at real contacts across frame and stick rates',()=>{
  worker('arrive');worker('five');
  const result=worker('keep');
  for(const dt of [1/120,1/60,1/20,1/8,1/4]){
    for(const pace of [.55,1,1.59]){
      const there=practicePath(structuredClone(morning),'call');
      saddle(there,dt);ride(there,dt,pace,'oda');
      const back=practicePath(structuredClone(result.scene),'homeward');
      ride(back,dt,pace,'mara');
      assert.equal(back.p.bag.grain,5,'practice has not given the sacks to Mara yet');
    }
  }
  const home=worker('deliver');
  assert.equal(home.carried,1);
  assert.equal(home.coins,1);
});

test('A wrong turn can be corrected, or the return leg replayed without a second purchase',()=>{
  const path=practicePath(structuredClone(morning));
  const wrong=input(path.p.yaw+Math.PI,1);
  for(let i=0;i<20;i++)path.step(wrong,.05);
  assert.equal(path.stage,'walk');
  assert.equal(fieldCue('walk',{offCourse:true}).key,'R');
  for(let i=0;i<140&&path.stage==='walk';i++)path.step(input(bearing(path.p,path.goal().point),1),.05);
  assert.equal(path.stage,'talk');
  const lost=ridePanel({stage:'lost',chapter:2,m:{stage:'result'}});
  assert.match(lost.html,/data-value="return"/);
  assert.match(lost.html,/data-value="direct"/);
  assert.doesNotMatch(lost.html,/data-value="chapter2"/);
});

test('Only the speaker’s own words drive the tutorial mouth',()=>{
  const m={stock:10,coins:2,carried:4,delivered:4,rope:3,bread:2};
  for(const stage of ['mara','offer','choice','home']){
    const view=ridePanel({stage,m});
    assert.ok(view.line.length>0);
    assert.match(view.html,/class="speech"/);
  }
  for(const stage of ['error','lost','result','blocked','home']){
    const view=ridePanel({stage,m:{...m,missed:true}});
    assert.equal(view.line,'');
    assert.doesNotMatch(view.html,/class="speech"/);
    assert.match(view.html,/class="rideNarrative">[^<]+/);
  }
});
