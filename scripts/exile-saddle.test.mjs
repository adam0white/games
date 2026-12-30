import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { moveHero, suffer } from '../experiments/exile/frontier/mechanics.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { deltaAngle, distance, floorAt, waterLevel } from '../experiments/exile/frontier/valley.js';
import { animal, dispose, person, setGear } from '../experiments/exile/frontier/art/index.js';
import { rideTo, saddlePair } from '../experiments/exile/frontier/art/saddle.js';
import { practicePath } from '../experiments/exile/frontier/ride-path.js';

const at=(object,name)=>object.getObjectByName(name).getWorldPosition(new Vector3());
const readings=(rider,horse)=>({
  base:horse.position.clone(),angle:horse.rotation.y,
  hips:at(rider,'root'),head:at(rider,'head'),nose:at(horse,'jaw'),
  boots:[at(rider,'foot-1'),at(rider,'foot1')],
});
function stable(t,hz,peer=false){
  const w=createWorld({seed:258,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const rider=person({seed:p.id,role:'hero',shield:true}),horse=animal('horse',{seed:p.id});
  t.after(()=>{dispose(rider);dispose(horse);});
  if(peer)addPlayer(w,'p2');
  const send=downlink('p2'),receive=receiver();
  let frame=0,q=p;
  function snapshot(frame=false){
    if(peer)q=receive(JSON.parse(JSON.stringify(frame?send.frame(w):send.state(w)))).players.p1;
  }
  function draw(paused=false){
    const fresh=!frame,dt=paused?0:1/hz;
    if(!paused)frame++;
    const height=q.swimming?waterLevel(w)-.51:floorAt(w,q.x,q.z);
    const travel=rideTo(rider,q,height,Math.PI-q.yaw,dt,fresh);
    saddlePair(rider,horse,q,{ground:w,time:frame/hz,dt,speed:q.speed,reset:fresh,travel,
      action:!q.health?'fall':q.swimming?'swim':q.mounted?'ride':q.speed>4?'run':q.speed>.2?'walk':'idle',drawn:false});
    return readings(rider,horse);
  }
  const toggle=()=>{assert(command(w,p.id,{kind:'mount'}).ok);snapshot();};
  return {w,p,rider,horse,draw,toggle,snapshot};
}

function seated(rider,horse){
  assert(rider.position.equals(horse.position));
  assert.equal(rider.rotation.y,horse.rotation.y);
  // Measure the two separate skins. A continuous group transform can still
  // hide a one-frame jump of the pelvis or a rein reaching across the yard.
  const seat=horse.getObjectByName('root').localToWorld(new Vector3(0,.414,-.11));
  assert(at(rider,'root').distanceTo(seat)<.08);
  for(const s of [-1,1])assert(at(rider,'palm'+s).distanceTo(at(horse,'rein'+s))<.001);
}

for(const hz of [15,30,60,144])test('Approach either stirrup, clear the bedroll and alight at '+hz+' Hz',t=>{
  for(const side of [-1,1]){
    const {w,p,rider,horse,draw,toggle,snapshot}=stable(t,hz,side===1);
    p.yaw=0;p.horse={x:p.x+side*4.49,z:p.z,yaw:Math.PI};
    snapshot();
    let last=draw();
    for(const up of [true,false]){
      toggle();
      assert.equal(p.mounted,up,'the simulation never waits on an animation');
      if(up)assert(distance(last.base,p.horse)>4.48,'the raw command is a known jump');
      const before=structuredClone(p);
      let climbed=false,swung=false;
      for(let i=0;i<hz*3;i++){
        const q=draw();
        assert(q.base.distanceTo(last.base)*hz<5.1,'horse jumped');
        assert(Math.abs(deltaAngle(last.angle,q.angle))*hz<3.7,'horse spun');
        assert(q.head.distanceTo(last.head)*hz<3.3,'head jumped');
        assert(q.hips.distanceTo(last.hips)*hz<3.3,'hips jumped');
        assert(q.nose.distanceTo(last.nose)*hz<9.8,'muzzle jumped');
        for(const [j,foot] of q.boots.entries()){
          assert(foot.distanceTo(last.boots[j])*hz<9.2,'boot jumped');
          assert(foot.y-floorAt(w,foot.x,foot.z)>.055,'boot went underground');
          // The irons are 0.398 m off centre and 0.80 m high. A lifted
          // boot must arrive before the rider's weight crosses the saddle.
          const local=horse.worldToLocal(foot.clone());
          if(Math.abs(local.x-.398*(up?side:1))<.025&&Math.abs(local.y-.88)<.025&&
             distance(q.hips,q.base)>.53)climbed=true;
          if(Math.abs(local.x)<.215&&local.z<-.58&&local.y>1.66)swung=true;
        }
        last=q;
      }
      assert(climbed&&swung,'use the near stirrup and swing the other foot over the roll');
      if(up)seated(rider,horse);
      else{
        assert(distance(last.base,p.horse)<.01);
        assert(Math.abs(deltaAngle(last.angle,Math.PI-p.yaw))<.01,'keep facing down the road');
        for(const foot of last.boots)assert(Math.abs(foot.y-.081-floorAt(w,foot.x,foot.z))<.01);
      }
      assert.deepEqual(p,before);
    }
  }
});

test('On the hillside the boot clears the ground and meets the tilted iron',t=>{
  const {w,p,horse,draw,toggle}=stable(t,60);
  Object.assign(p,{x:-72,z:46.25,yaw:0,horse:{x:-73.5,z:46.25,yaw:0}});
  assert(floorAt(w,p.horse.x,p.z)>floorAt(w,p.x,p.z)+.8);
  let last=draw(),contacts=0;
  for(const up of [true,false]){
    toggle();
    for(let i=0;i<130;i++){
      const q=draw();
      for(const [side,foot] of q.boots.entries()){
        assert(foot.y-floorAt(w,foot.x,foot.z)>.065);
        assert(foot.distanceTo(last.boots[side])*60<10);
      }
      const iron=horse.getObjectByName('root').localToWorld(new Vector3(-.398,-.20,.02));
      if(up&&distance(q.hips,q.base)>.51&&q.boots[0].distanceTo(iron)<.035)contacts++;
      last=q;
    }
  }
  assert(contacts>=6,'plant the uphill boot before crossing the saddle');
});

test('A second press, a pause and a return to the saddle retain the current pose',t=>{
  const {p,rider,horse,draw,toggle}=stable(t,60);
  p.yaw=0;p.horse={x:p.x+1.2,z:p.z,yaw:0};
  let last=draw();
  for(const count of [51,14,114,37,90]){
    toggle();
    for(let i=0;i<count;i++){
      const q=draw();
      assert(q.hips.distanceTo(last.hips)<.055);
      assert(q.base.distanceTo(last.base)<.086);
      last=q;
    }
    assert.deepEqual(draw(true),last);
  }
  seated(rider,horse);
});

for(const hz of [15,30,60,144])test('The camp whistle, immediate forward input and a peer correction at '+hz+' Hz',t=>{
  const {w,p,rider,horse,draw,snapshot}=stable(t,hz,true);
  const path=practicePath(w,'call');
  snapshot();let last=draw();
  assert(path.act('whistle'));snapshot();
  for(let i=0;path.stage==='coming'&&i<hz*3;i++){
    path.step({},1/hz);snapshot(true);
    const q=draw();
    assert(q.base.distanceTo(last.base)*hz<11.4);
    assert(Math.abs(deltaAngle(last.angle,q.angle))*hz<3.7);
    last=q;
  }
  assert(path.act('mount')&&path.act('orient'));snapshot();
  for(let i=0;i<hz*2;i++){
    path.step({x:.55,z:-.836,yaw:.58},1/hz);snapshot(true);
    const q=draw();
    assert(q.base.distanceTo(last.base)*hz<16);
    assert(Math.abs(deltaAngle(last.angle,q.angle))*hz<4.1);
    assert(distance(rider.position,p)<2.6,'lost the moving rider');
    last=q;
  }
  seated(rider,horse);
  // A newly received position in the opposite direction does not imply
  // a departing gallop. Both skins stay attached through the correction.
  p.speed=0;p.x-=6;p.yaw+=Math.PI;p.horse={x:p.x,z:p.z};snapshot();
  for(let i=0;i<hz*2;i++){
    const q=draw();
    assert(q.base.distanceTo(last.base)*hz<7.6);
    assert(Math.abs(deltaAngle(last.angle,q.angle))*hz<4.1);
    seated(rider,horse);
    last=q;
  }
  assert(distance(rider.position,p)<.02);
  assert(Math.abs(deltaAngle(rider.rotation.y,Math.PI-p.yaw))<.01);
});

for(const hz of [15,30,60,144])test('Mount through a sustained turn and step down into a sprint at '+hz+' Hz',t=>{
  const {w,p,rider,horse,draw,toggle,snapshot}=stable(t,hz,true);
  p.yaw=0;p.horse={x:p.x+3.45,z:p.z+.5,yaw:Math.PI};
  snapshot();draw();toggle();
  let tick=0;
  for(let i=1;i<=hz*3;i++){
    while(tick<Math.floor(i*20/hz))moveHero(w,p,{aim:true,yaw:Math.PI*++tick/40,x:0,z:0});
    snapshot(true);draw();
  }
  seated(rider,horse);
  toggle();
  const start=p.x;
  tick=0;
  for(let i=1;i<=hz*2;i++){
    while(tick<Math.floor(i*20/hz)){
      moveHero(w,p,{x:-1,z:0,yaw:-Math.PI/2,sprint:true});tick++;
    }
    snapshot(true);draw();
    assert(distance(p,rider.position)<2.8,'running traveller fell behind');
    assert(distance(p.horse,horse.position)<2.3,'the horse followed a departing rider');
  }
  assert(start-p.x>15,'the traveller left at a sprint');
  assert(distance(p.horse,horse.position)<.01);
});

test('A forced dismount starts at saddle height and finishes with the fall or stroke',t=>{
  for(const water of [false,true]){
    const {p,w,rider,horse,draw}=stable(t,60);
    if(water)Object.assign(p,{x:5.25,z:20});
    Object.assign(p,{mounted:true,horse:{x:p.x,z:p.z}});
    let last=draw();
    seated(rider,horse);
    if(water){moveHero(w,p);assert(p.swimming);}
    else{w.difficulty='road';suffer(w,p,500,'the cold');assert.equal(p.health,0);}
    assert(!p.mounted);
    for(let i=0;i<60;i++){
      const q=draw();
      assert(q.hips.distanceTo(last.hips)<.13,'fell in one frame');
      assert(q.head.distanceTo(last.head)<.16,'head jumped');
      last=q;
    }
    assert(last.hips.y-rider.position.y<.3);
  }
});

for(const hz of [10,60])test('A running mount catches the gallop without a position reset at '+hz+' Hz',t=>{
  const {p,rider,horse,draw,toggle,snapshot}=stable(t,hz,true);
  const x=p.x;
  p.yaw=Math.PI/2;p.horse={x,z:p.z+1.4,yaw:p.yaw};
  snapshot();let last=draw();
  toggle();
  for(let i=1;i<=hz*2;i++){
    p.speed=19.875;p.x=p.horse.x=x+Math.floor(i*20/hz)*p.speed/20;
    snapshot(true);
    const q=draw();
    assert(q.base.distanceTo(last.base)*hz<23.1);
    assert(distance(rider.position,p)<4);
    last=q;
  }
  seated(rider,horse);
  assert(distance(rider.position,p)<1.6);
});

for(const hz of [10,15])test('A full gallop at '+hz+' Hz keeps up with the 20 Hz host through a gear change',t=>{
  const {p,rider,horse,draw}=stable(t,hz);
  Object.assign(p,{mounted:true,yaw:Math.PI/2,speed:19.875,horse:{x:p.x,z:p.z}});
  let last=draw();
  for(let i=1;i<=45;i++){
    p.x=p.horse.x=-39+Math.floor(i*20/hz)*p.speed/20;
    if(i===16)setGear(rider,{armor:'mail',weapon:'spear'});
    const q=draw();
    assert(q.base.distanceTo(last.base)*hz<22.6);
    assert(distance(p,horse.position)<2.1,'the rider fell farther behind each second');
    seated(rider,horse);
    last=q;
  }
});

test('A last slow tick does not cost the whole gallop across a 170 / 30 ms pair',()=>{
  const hero={position:new Vector3(),rotation:{y:0},userData:{saddle:{phase:1}}};
  const p={x:0,z:0,speed:20,mounted:true};
  const show=(dt,speed,meters=0)=>{
    const x=hero.position.x,yaw=hero.rotation.y;
    p.x+=meters;p.speed=speed;
    rideTo(hero,p,0,.8,dt,false);
    assert(hero.position.x-x<=22.5*dt+1e-6);
    assert(Math.abs(yaw-hero.rotation.y)<=4*Math.min(1/15,dt)+1e-6);
    return p.x-hero.position.x;
  };
  // Four 20 Hz updates land together, then none. A single short stride
  // on the slope reports 7.6 m/s despite covering 3.38 m in the batch.
  for(let i=0;i<4;i++){show(.105,20,4);show(.095,20);}
  show(.105,7.6,3.38);show(.095,7.6);
  show(.105,20,4);show(.095,20);
  show(.105,0);
  assert(show(.095,0)<.05,'the rider kept moving after the next pair');
  // Input can end with the four-tick update. The renderer must finish
  // its current stride even if the next draw reports zero velocity.
  show(.105,20,4);
  show(.1,0);show(.1,0);
  assert(show(.1,0)<.05,'the horse lost a stride when the timer returned to 10 Hz');
  // A subsequent position correction at rest still has its own cap.
  show(.105,20,4);
  const end=hero.position.x;
  show(.105,0,3);
  assert(hero.position.x-end<=.500001);
});
