import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { bearing, floorAt, GRAIN_CART } from '../experiments/exile/frontier/valley.js';
import { warning } from '../experiments/exile/frontier/defence.js';
import { windups } from '../experiments/exile/frontier/cues.js';
import { recoveryBuffer, canRepeatStrike } from '../experiments/exile/frontier/combat-input.js';
import { spawnFoe } from '../experiments/exile/frontier/combat.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { pickTarget, showSight, trackable, reachHint, turnThreat } from '../experiments/exile/frontier/sight.js';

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

test('Foe can turn to a witnessed attack, never to a spawn, an obscured attacker or a peer',()=>{
  const {w,p}=road();
  w.tick=120;
  const behind={id:'wolf',kind:'wolf',x:p.x,z:p.z+2,health:50};
  const archer={id:'archer',kind:'archer',x:p.x+2,z:p.z,health:50,raid:true};
  w.enemies=[behind,archer];
  w.events=[];
  const tap={x:20,y:90},bounds={width:320,height:568},view={project:()=>({visible:false})};
  assert.equal(turnThreat(w,p),null,'an unseen spawn');
  behind.attack={target:'p2',at:126};
  assert.equal(turnThreat(w,p),null,'a different traveller');
  behind.attack.target='p1';
  assert.equal(pickTarget({w,p,view},0,bounds,tap),null,'a tap on empty space stays a miss');
  assert.equal(turnThreat(w,p),behind);
  assert.equal(turnThreat(w,{...p,health:0}),null);
  assert.equal(turnThreat(w,{...p,duel:'p2'}),null);
  assert.equal(turnThreat(w,{...p,aboard:'p1'}),null);
  assert.equal(turnThreat({...w,difficulty:'hearth'},p),null);
  behind.attack=null;
  behind.target=p.id;
  assert.equal(turnThreat(w,p),null,'stale motion rows cannot announce an attack');
  w.events.push({seq:6,t:111,kind:'windup',actor:'wolf',target:'p1'});
  const seen=project(w,p.id);
  assert.equal(turnThreat(seen,seen.players.p1)?.id,behind.id,'a real cue survives a missed frame');
  w.tick+=3*HZ;
  assert.equal(turnThreat(w,p),null,'a past exchange has expired');
  archer.attack={target:'fire',at:w.tick+8};
  assert.equal(turnThreat(w,p),null);
  w.trial={id:'raid',members:['p2']};
  assert.equal(turnThreat(w,p),null);
  w.trial.members.push(p.id);
  assert.equal(turnThreat(w,p),archer);
  behind.attack={target:p.id,at:w.tick+5};
  assert.equal(turnThreat(w,p),behind,'a personal attack wins over a throw at the cart');
  behind.health=0;
  const a={...p,x:GRAIN_CART.x,z:GRAIN_CART.z+7};
  Object.assign(archer,{x:a.x,z:GRAIN_CART.z-7});
  assert.equal(turnThreat(w,a),null,'a cart blocks the path');
  Object.assign(archer,{x:p.x,z:p.z+33});
  assert.equal(turnThreat(w,p),null,'the usual distance limit still applies');
  Object.assign(archer,{x:p.x+1,z:p.z,attack:null});
  w.events.push({seq:7,t:w.tick,kind:'windup',actor:archer.id,target:'cart'});
  assert.equal(turnThreat(w,p),archer);
  w.trial=null;
  assert.equal(turnThreat(w,p),null,'no tracking after the raid ends');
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

test('A clear shot between the cart and crate can still leave a sword out of reach',()=>{
  // Two replay positions, 31 seconds into Hold the road, wave two.
  const corner=(seed,x,z,ex,ez)=>{
    const w=createWorld({seed,difficulty:'road'}),p=addPlayer(w,'p1');
    w.enemies=[];
    Object.assign(p,{x,z});
    const foe=spawnFoe(w,'archer',ex,ez,true);
    const yaw=bearing(p,foe);
    const hint=(options={})=>{
      const view=JSON.parse(JSON.stringify(project(w,p.id)));
      return reachHint({w:view,p:view.players.p1,control:{yaw,target:foe.id},settings:{get:()=>'1'},...options});
    };
    assert.equal(hint(),'');
    assert(command(w,p.id,{kind:'strike',yaw}).ok);
    assert.equal(p.attack.focus,foe.id);
    return {w,p,foe,hint,yaw};
  };
  const {w,p,foe,hint,yaw}=corner(2054619792,-30.358834,20.862657,-32.372704,22.753743);
  while(w.tick<p.until)tick(w,{p1:{x:Math.sin(yaw),z:-Math.cos(yaw),yaw,aim:true}});
  assert.equal(foe.health,foe.max);
  assert.match(hint(),/Out of reach.*Circle.*F.*bow/);
  assert.match(hint({touch:true}),/tap Bow/);
  assert.equal(hint({w:{tick:p.until+2*HZ+1}}),'');
  assert.equal(hint({settings:{get:()=>'0'}}),'');
  assert.equal(hint({control:{yaw:yaw+Math.PI}}),'');
  p.bag.arrow=0;
  assert.match(hint(),/Circle/);
  assert.doesNotMatch(hint(),/bow/i);
  p.bag.arrow=2;
  const bow=p.gear.find(g=>g.type==='bow');
  bow.wear=0;
  assert.doesNotMatch(hint(),/bow/i);
  bow.wear=100;
  assert(command(w,p.id,{kind:'equip',id:bow.id}).ok);
  assert.equal(hint(),'');
  assert(command(w,p.id,{kind:'strike',yaw}).ok);
  while(w.tick<p.until)tick(w);
  assert.equal(foe.health,foe.max-23);

  // Testing the entire corridor would mislead this second player. There
  // is room to close the last 11 cm during the sword's wind-up.
  const near=corner(87201,-30.494636,20.682665,-32.293091,22.70379);
  const step={x:Math.sin(near.yaw),z:-Math.cos(near.yaw),yaw:near.yaw,aim:true};
  while(near.w.tick<near.p.until){
    assert.equal(near.hint(),'');
    tick(near.w,{p1:step});
  }
  assert.equal(near.foe.health,near.foe.max-18);
  assert.equal(near.hint(),'');
});
