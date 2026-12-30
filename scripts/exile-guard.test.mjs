import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, tick, command, restore } from '../experiments/exile/frontier/simulation.js';
import { bearing, distance, depth, blocked, floorAt, GRAIN_CART, PLACES } from '../experiments/exile/frontier/valley.js';
import { spawnFoe } from '../experiments/exile/frontier/combat.js';
import { canThrow, guarding, warning } from '../experiments/exile/frontier/defence.js';
import { makeGear } from '../experiments/exile/frontier/progress.js';
import { HZ, intent, moveHero } from '../experiments/exile/frontier/mechanics.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { LEARNING_HF } from '../experiments/exile/frontier/rules.js';

test('A reversal guards the same side on the host and on the seat after JSON transport',()=>{
  const w=createWorld({seed:7,full:true,lived:true}),p=addPlayer(w,'p1');
  w.hf=LEARNING_HF;
  const peer=JSON.parse(JSON.stringify(project(w,p.id))),seat=peer.players[p.id];
  for(const epsilon of [-Number.EPSILON,0,Number.EPSILON]){
    p.yaw=seat.yaw=epsilon;
    const step=intent({x:-0,z:1});
    moveHero(w,p,step);
    moveHero(peer,seat,JSON.parse(JSON.stringify(step)));
    assert.equal(p.yaw,seat.yaw);
    assert.ok(Math.abs(p.yaw-.48*Math.PI)<1e-14);
    for(const [world,actor] of [[w,p],[peer,seat]]){
      moveHero(world,actor,intent({block:true,yaw:Math.PI/2}));
      assert.ok(guarding(actor,Math.PI/2));
      assert.ok(!guarding(actor,-Math.PI/2));
    }
  }
});

test('Near a reversal, turn the shorter way and retain earlier replays on their original bearing',()=>{
  const w=createWorld({full:true,lived:true}),p=addPlayer(w,'p1');
  p.yaw=-1e-16;
  moveHero(w,p,intent({x:-0,z:1}));
  assert.equal(p.yaw,-.48*Math.PI);
  w.hf=LEARNING_HF;
  for(const d of [-1e-6,1e-6]){
    p.yaw=d;
    moveHero(w,p,intent({x:0,z:1}));
    assert.ok(Math.abs(p.yaw-(d+.48*(Math.sign(d)*Math.PI-d)))<1e-14);
    p.yaw=Math.sign(d)*(2*Math.PI-Number.EPSILON*8);
    moveHero(w,p,intent({}));
    assert.ok(Math.abs(p.yaw)<1e-14);
  }
});

function run(w,n,input={}){
  for(let i=0;i<n;i++)tick(w,{p1:input});
}
function faceOff(){
  const w=createWorld({seed:42,difficulty:'road'}),p=addPlayer(w,'p1');
  w.enemies=[];
  for(let x=-124;x<105;x+=3){
    const z=63;
    if(distance({x,z},PLACES.camp)<25||blocked(w,x,z,3)||depth(w,x,z)>.1)continue;
    Object.assign(p,{x,z,yaw:0});
    const e=spawnFoe(w,'captain',x,z-1.9);
    e.cooldown=0;tick(w);
    assert.equal(e.attack?.paired,true);
    assert.equal(warning(w,p).title,'Two swings');
    return {w,p,e};
  }
  assert.fail('No open road for the encounter');
}
test('A declared pair of swings lands twice, a timed parry interrupts it, wrong bearing fails',()=>{
  const stand=faceOff(),parry=faceOff(),back=faceOff(),late=faceOff();
  for(const trial of [stand,parry,back,late]){
    const {w,p,e}=trial;
    const impact=e.attack.at;
    run(w,impact-w.tick-3);
    if(trial===back)p.yaw=Math.PI;
    const hold={block:true,yaw:p.yaw};
    run(w,3,trial===stand||trial===late?{}:hold);
    if(trial===parry){
      assert.ok(p.counterUntil>w.tick);
      assert.equal(e.motion,'hit');
      assert.ok(!e.attack);
      assert.equal(p.health,100);
      assert.equal(command(w,p.id,{kind:'strike',yaw:0}).ok,true);
      run(w,12);
      assert.ok(e.max-e.health>18);
      continue;
    }
    assert.equal(e.attack?.returning,true);
    assert.equal(warning(w,p).title,'Backswing');
    const hp=p.health;
    assert.ok(hp<100);
    const copy=restore(JSON.stringify(w));
    const extra=e.attack.at-w.tick;
    run(w,extra,trial===stand?{}:hold);
    run(copy,extra,trial===stand?{}:hold);
    assert.equal(JSON.stringify(w),JSON.stringify(copy));
    if(trial===late)assert.equal(p.health,hp);
    else assert.ok(p.health<hp);
  }
  assert.equal(stand.p.health,back.p.health);
});
test('The captain’s first swing distinguishes low reserves, a paid block, a parry and a missed guard',()=>{
  for(const [skills,age,stamina,outcome] of [
    [[],17,5,'low'],[[],17,80,'block'],[['parry','draw','veteran'],17,12,'block'],
    [[],3,5,'parry'],[[],4,5,'low'],[['parry'],6,5,'parry'],[['parry'],7,5,'low'],[[],17,5,'away'],
  ]){
    const {w,p,e}=faceOff(),impact=e.attack.at;
    p.skills.push(...skills);
    const yaw=outcome==='away'?Math.PI:0;
    run(w,impact-age-1-w.tick);
    p.stamina=stamina;p.yaw=yaw;
    const input={block:true,yaw};
    run(w,age,input);
    assert.equal(w.tick,impact-1);
    assert.equal(impact-p.guardSince,age);
    assert.ok(p.block);
    const cue=warning(w,p);
    assert.equal(cue.lowStamina,outcome==='low');
    assert.equal(cue.covered,outcome==='block'||outcome==='parry');
    const reserve=p.stamina;
    run(w,1,input);
    assert.equal(p.health===100,cue.covered);
    assert.equal(p.stamina===0,cue.lowStamina);
    assert.equal(p.counterUntil>w.tick,outcome==='parry');
    if(outcome==='block'){
      const spent=skills.includes('veteran')?10.12:20.7;
      assert.ok(Math.abs(p.stamina-(reserve+.1-spent))<1e-9);
    }
  }
});
test('A bow draw gives a release time. Only a flying arrow can give a guard cost at contact',()=>{
  const {w,p,e}=faceOff();
  e.kind='archer';e.attack.damage=10;
  p.block=true;p.stamina=5;p.guardSince=0;
  assert.equal(warning(w,p).lowStamina,false);
  w.enemies=[];
  w.shots.push({hostile:true,owner:e.id,x:p.x,z:p.z-4.3,y:floorAt(w,p.x,p.z)+1,
    damage:10,yaw:Math.PI,dx:0,dy:0,dz:.8,until:10});
  const cue=warning(w,p);
  assert.equal(cue.title,'Arrow');
  assert.ok(cue.lowStamina&&!cue.covered);
  run(w,cue.at-w.tick,{block:true,yaw:0});
  assert.ok(p.health<100);
  assert.equal(p.stamina,0);
});
test('Captains expose their flank while guarding. Axes break guard from the front',()=>{
  const taken=[];
  for(const kind of ['sword','flank','axe']){
    const {w,p,e}=faceOff();
    run(w,e.attack.at-w.tick);
    run(w,e.until-w.tick);
    assert.ok(e.block);
    // The captain held the bearing at the start of the guard.
    if(kind==='axe')p.worn.hand=makeGear(w,p,'axe','camp').id;
    if(kind==='flank'){p.z=e.z-1.9;p.yaw=Math.PI;}
    assert.ok(command(w,p.id,{kind:'strike',yaw:p.yaw}).ok);
    run(w,p.attack.at-w.tick);
    taken.push(e.max-e.health);
    if(kind==='axe')assert.ok(!e.block);
  }
  assert.ok(taken[0]<taken[1],taken.toString());
  assert.ok(taken[1]<=taken[2],taken.toString());
});
function throwLane(seed=7){
  const w=createWorld({seed,difficulty:'road'}),p=addPlayer(w,'p1');
  w.enemies=[];
  assert.ok(command(w,p.id,{kind:'trial',id:'raid'}).ok);
  w.trial.wave=1;w.trial.next=0;
  const at=(angle,r)=>({x:GRAIN_CART.x+Math.sin(angle)*r,z:GRAIN_CART.z-Math.cos(angle)*r});
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,post=at(a,2.23),start=at(a,8.1);
    if(blocked(w,post.x,post.z,.39)||blocked(w,start.x,start.z,.6)||!canThrow(w,start))continue;
    const e=spawnFoe(w,'raider',start.x,start.z,true);
    Object.assign(e,{torch:true,cooldown:0});
    Object.assign(p,post,{yaw:a});
    tick(w);
    assert.ok(e.brand&&e.attack?.target==='fire');
    run(w,e.attack.at-w.tick);
    const brand=w.shots.find(s=>s.brand);
    assert.ok(brand);
    assert.equal(brand.born,w.tick);
    return {w,p,e,brand};
  }
  assert.fail('Could not throw on seed '+seed);
}
test('A real cart, a thrown brand and opposing controls survive an in-flight save',()=>{
  for(const seed of [7,11,74]){
    for(const action of ['shield','away','hammer','idle']){
      const {w,p,e,brand}=throwLane(seed);
      if(action==='hammer')p.worn.hand=makeGear(w,p,'hammer','camp').id;
      p.yaw=bearing(p,e)+(action==='away'?Math.PI:0);
      const input={yaw:p.yaw,block:action!=='idle'};
      run(w,2,input);
      const saved=restore(JSON.stringify(w));
      run(w,HZ,input);run(saved,HZ,input);
      assert.equal(JSON.stringify(w),JSON.stringify(saved));
      assert.ok(!w.shots.some(s=>s.id===brand.id));
      assert.equal(w.events.some(e=>e.kind==='catch'),action==='shield');
      if(action==='shield'){
        assert.equal(w.trial.integrity,100);
        assert.equal(p.health,100);assert.equal(w.fires.length,0);
        assert.ok(w.trial.points.p1>=3);
      }else assert.ok(w.trial.integrity<100||p.health<100);
    }
  }
});
test('The last airborne torch still matters even after the bearer falls',()=>{
  const {w,p,e}=throwLane();
  e.health=0;p.x=PLACES.camp.x-5;p.z=PLACES.camp.z;
  w.trial.wave=3;w.trial.integrity=4;
  tick(w);
  assert.ok(w.trial,'Do not pay a victory while the brand is still in flight.');
  run(w,HZ*2);
  assert.ok(!w.trial);
  assert.equal(p.lastTrial?.won,false);
  assert.equal(p.stats.wins,0);
  assert.equal(w.fires.length,0);
});

test('A raised shield only covers the torch on its flight path. Time first contact, not the cart centre.',()=>{
  for(const inLane of [false,true]){
    const {w,p,e,brand}=throwLane();
    if(!inLane)Object.assign(p,{x:PLACES.camp.x,z:PLACES.camp.z});
    const hold={yaw:bearing(p,e),block:true};
    p.yaw=hold.yaw;
    tick(w,{p1:hold});
    const at=w.tick,wire=JSON.stringify(project(w,p.id));
    const peer=JSON.parse(wire);
    const cue=warning(peer,peer.players.p1);
    const classic=warning(peer,peer.players.p1,{predictTorch:false});
    assert.equal(classic.at,brand.until);
    assert.equal(classic.covered,true);
    assert.equal(JSON.stringify(peer),wire);
    assert.equal(cue.covered,inLane);
    assert.equal(cue.title,inLane?'Catch the torch':'Torch at the cart');
    const saved=restore(JSON.stringify(w));
    for(const world of [w,saved]){
      while(world.tick<brand.until&&world.shots.some(s=>s.brand))tick(world,{p1:hold});
      const event=world.events.find(q=>q.t>=at&&(q.kind==='torch'||q.kind==='catch'));
      assert.equal(event.kind,inLane?'catch':'torch');
      assert.equal(event.t,cue.at);
      assert(event.t<brand.until);
      assert.equal(world.trial.integrity===100,inLane);
    }
    assert.equal(JSON.stringify(saved),JSON.stringify(w));
  }
});
