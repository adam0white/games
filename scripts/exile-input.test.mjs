import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { floorAt, GRAIN_CART } from '../experiments/exile/frontier/valley.js';
import { warning } from '../experiments/exile/frontier/defence.js';
import { windups } from '../experiments/exile/frontier/cues.js';
import { recoveryBuffer, canRepeatStrike } from '../experiments/exile/frontier/combat-input.js';
import { pickTarget, showSight, trackable } from '../experiments/exile/frontier/sight.js';

function road(){
  const w=createWorld({seed:42,difficulty:'road'}),p=addPlayer(w,'p1');
  w.enemies=[];
  Object.assign(p,{x:-124,z:63,yaw:0});
  return {w,p};
}
function swing(){
  const {w,p}=road();
  assert.ok(command(w,p.id,{kind:'strike',yaw:0}).ok);
  while(w.tick<p.until-4)tick(w);
  return {w,p};
}

test('An early roll waits for recovery, preserves the thumb direction and spends stamina once',()=>{
  const {w,p}=swing(),buffer=recoveryBuffer(),until=p.until;
  assert.equal(buffer.press(w,p,'roll',.7,0),false,'a fourth tick is too early');
  tick(w);
  assert.equal(command(w,p.id,{kind:'roll',yaw:.7}).ok,false,'authority still refuses the early roll');
  assert.ok(buffer.press(w,p,'strike',0,0));
  assert.ok(buffer.press(w,p,'roll',.7,0),'the newer press wins');
  for(let i=0;i<3;i++){
    assert.equal(buffer.take(w,p,i/HZ),null);
    tick(w);
  }
  const prior=p.stamina;
  const {kind,yaw}=buffer.take(w,p,3/HZ);
  assert.ok(command(w,p.id,{kind,yaw}).ok);
  assert.equal(p.motion,'roll');
  assert.equal(p.since,until);
  assert.equal(p.dodgeX,Math.sin(.7));
  assert.equal(p.stamina,prior-23);
  assert.equal(buffer.take(w,p,3/HZ),null);
});

test('No delayed press survives a menu, stalled frame, replacement action, duel or death',()=>{
  const {w,p}=swing();
  tick(w);
  const buffer=recoveryBuffer();
  for(const patch of [{id:'p2'},{health:0},{swimming:true},{duel:'p2'},{motion:'hit'},{until:p.until+1},{worn:{hand:'new'}}]){
    assert.ok(buffer.press(w,p,'strike',0,0));
    assert.equal(buffer.take(w,{...p,...patch},.01),null);
    assert.equal(buffer.take({...w,tick:p.until},p,.15),null);
  }
  assert.ok(buffer.press(w,p,'strike',0,0));
  buffer.clear();
  assert.equal(buffer.take({...w,tick:p.until},p,.15),null);
  assert.ok(buffer.press(w,p,'strike',0,0));
  assert.equal(buffer.take({...w,tick:p.until},p,.201),null);
  assert.ok(buffer.press(w,p,'strike',0,0));
  assert.equal(buffer.take({...w,tick:p.until+2},p,.18),null);
  assert.equal(buffer.press(w,{...p,motion:'gather'},'strike',0,0),false);
});

test('Holding strike waits for stamina and ammunition, and respects peaceful worlds',()=>{
  const {w,p}=road();
  assert.ok(canRepeatStrike(w,p));
  assert.ok(!canRepeatStrike(w,{...p,stamina:1}));
  assert.ok(!canRepeatStrike(w,{...p,health:0}));
  assert.ok(!canRepeatStrike({...w,difficulty:'hearth'},p));
  p.worn.hand=p.gear.find(g=>g.type==='bow').id;
  p.bag.arrow=0;
  assert.ok(!canRepeatStrike(w,p));
  p.bag.arrow=1;
  assert.ok(canRepeatStrike(w,p));
});

test('Target selection rejects obscured, offscreen, dead and rear foes and ends on a duel',()=>{
  const {w,p}=road();
  const foe=(id,x,z)=>({id,x:p.x+x,z:p.z+z,health:50});
  const off=foe('off',1.8,-.6),side=foe('side',-1.4,-1),front=foe('front',0,-2.5);
  w.enemies=[off,side,front,foe('behind',0,.5),{...foe('down',0,-.1),health:0}];
  const bounds={width:400,height:700};
  const view={project:(x,y,z)=>({x:200+(x-p.x)*100,y:460-(y-floorAt(w,x,z))*100,visible:x!==off.x})};
  assert.equal(pickTarget({w,p,view},0,bounds),'front');
  assert.equal(pickTarget({w,p,view},0,bounds,{x:60,y:215}),'side','tap on the name');
  assert.equal(pickTarget({w,p,view},0,bounds,{x:60,y:390}),'side','tap on the body');
  assert.equal(pickTarget({w,p,view},0,bounds,{x:60,y:60}),null,'open sky');
  assert.ok(!trackable(w,{...p,duel:'p2'},front,0));
  const a={...p,x:GRAIN_CART.x,z:GRAIN_CART.z+7},b={...front,x:a.x,z:GRAIN_CART.z-7};
  assert.ok(!trackable(w,a,b,0),'the cart blocks sight');
});

test('A bow sight previews the authoritative aim without sending a target or changing the world',()=>{
  const {w,p}=road();
  const view={project:(x,y,z)=>({x:200+(x-p.x)*100,y:400+(z-p.z)*40,visible:true})};
  const app={w,p,view,aim:true,control:{yaw:0}};
  const cursor={hidden:false,style:{}};
  w.enemies=[{id:'archer',x:p.x+.4,z:p.z-3,health:25}];
  showSight(cursor,app);
  assert.ok(cursor.hidden,'guarding has no bow sight');
  p.worn.hand=p.gear.find(g=>g.type==='bow').id;
  const before=JSON.stringify(w);
  showSight(cursor,app);
  assert.equal(JSON.stringify(w),before);
  assert.equal(cursor.hidden,false);
  assert.equal(cursor.style.left,'240px');
  assert.equal(cursor.style.top,'280px');
  assert.equal(cursor.style.borderStyle,'solid');
  assert.ok(command(w,p.id,{kind:'strike',yaw:0}).ok);
  assert.equal(p.attack.focus,'archer');
  app.control.yaw=.8;
  showSight(cursor,app);
  assert.equal(cursor.style.borderStyle,'dashed','free aim');
});

test('The heavier simultaneous attack gets one cue. Returning to a known threat stays quiet',()=>{
  const {w,p}=road(),queue=windups();
  const foe=(id,x,damage,at)=>({id,x:p.x+x,z:p.z,health:50,kind:'raider',attack:{at,target:p.id,damage}});
  const left=foe('left',-2,7,15),right=foe('right',2,18,15);
  w.enemies=[left,right,foe('other',-2,99,1)];
  w.enemies[2].attack.target='p2';
  assert.equal(warning(w,p).actor,'right');
  assert.equal(queue.take(w,p).yaw,Math.PI/2);
  assert.equal(queue.take(w,p),null);
  w.tick=4;left.attack.at=8;
  assert.equal(queue.take(w,p).actor,'left');
  w.tick=9;left.attack=null;
  assert.equal(warning(w,p).actor,'right');
  assert.equal(queue.take(w,p),null,'already heard that swing');
  w.tick=15;right.attack.at=27;right.returning=true;
  assert.equal(queue.take(w,p).title,'Backswing');
  queue.reset();
  assert.equal(queue.take(w,p).title,'Backswing');
});

test('The displayed arrow tick matches first contact, with no warning for a near miss',()=>{
  for(const [gap,offset] of [[1.2,0],[2.7,0],[4.3,0],[2.7,.64]]){
    const {w,p}=road();
    w.shots.push({id:'s1',hostile:true,owner:'e1',x:p.x-gap,z:p.z+offset,y:floorAt(w,p.x,p.z)+1,
      damage:10,yaw:Math.PI/2,dx:.8,dy:0,dz:0,until:8});
    const alerts=[];
    while(w.shots.length&&w.tick<9){
      const threat=warning(w,p);
      if(threat)alerts.push(threat.at);
      tick(w);
    }
    if(offset){assert.deepEqual(alerts,[]);assert.equal(p.health,100);}
    else{
      assert.ok(p.health<100);
      assert.deepEqual(alerts,Array(p.hitAt).fill(p.hitAt));
    }
  }
});
