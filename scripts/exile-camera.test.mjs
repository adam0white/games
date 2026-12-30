import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from '../experiments/kitchen/vendor/r187/three.module.js';
import { createWorld } from '../experiments/exile/frontier/simulation.js';
import { distance, PLACES, blocked, floorAt, geography, inFootprint, BUILDINGS } from '../experiments/exile/frontier/valley.js';
import { HZ, CART_PACE } from '../experiments/exile/frontier/mechanics.js';
import { travelTime } from '../experiments/exile/frontier/art/saddle.js';
import { caravanAt, hillWagon } from '../experiments/exile/frontier/economy.js';
import { clearance, trailDistance, treeShift } from '../experiments/exile/frontier/view.js';
import { sightline } from '../experiments/exile/frontier/art/sightline.js';
import { cameraDistance, limitZoom, mapDistance } from '../experiments/exile/frontier/camera-motion.js';
import { frameChange } from '../experiments/exile/frontier/frame-change.js';
import { NEEDLE_CHIME, needleView } from '../experiments/exile/frontier/needle.js';

test('a speaker stays in frame across a reverse angle, an interruption and a drag on return',()=>{
  const camera=new PerspectiveCamera(63,390/844,.075,510),move=frameChange(camera);
  const eye=new Vector3(13,1.56,-4),gaps=[.034,.016,.067,.033,.083,.02];
  let last,frame=0;
  function draw(talk,yaw,dt=gaps[frame++%gaps.length]){
    const radius=talk?2.1:5;
    camera.position.set(Math.sin(yaw)*radius,0,Math.cos(yaw)*radius).add(eye);
    camera.rotation.set(0,yaw,0,'YXZ');
    camera.fov=talk?42:63;
    if(talk)camera.setViewOffset(390,844,0,248,390,844);
    else camera.clearViewOffset();
    move.apply(talk?'speaker':'follow',dt,390,844,false,talk?eye:null);
    camera.updateMatrixWorld();
    const at=eye.clone().project(camera);
    assert(Math.abs(at.x)<.01&&Math.abs(at.y)<.6,'lost the centre of the shot on frame '+frame);
    assert(-eye.clone().applyMatrix4(camera.matrixWorldInverse).z>2,'crossed the speaker');
    if(last)assert(at.distanceTo(last)<(dt?.17:1e-8),'jumped on frame '+frame);
    last=at;
  }
  draw(false,0);
  for(let i=0;i<8;i++)draw(true,Math.PI-.01);
  draw(false,0,0);
  for(let i=0;i<5;i++)draw(false,0);
  // Let a moving target cross the signed yaw boundary during the orbit.
  for(let i=0;i<48;i++)draw(true,i<5?Math.PI-.01:-Math.PI+.01);
  assert(!move.moving&&last.y>.58);
  for(let i=0;i<42;i++)draw(false,-Math.PI+Math.min(Math.PI,.23*i));
  assert(!move.moving&&Math.abs(last.y)<.001);
});

test('A slow draw keeps pace across the road and towards the camera, with bounded corrections after a pause',()=>{
  for(const axis of ['x','z'])for(const [speed,pace] of [[6.87,10],[CART_PACE,CART_PACE*1.12]]){
    const camera=new PerspectiveCamera(57,16/9,.075,510),move=frameChange(camera),pivot=new Vector3();
    const eye=new Vector3();
    for(let i=0;i<=60;i++){
      const target=speed*i/10;
      pivot[axis]=Math.min(target,pivot[axis]+pace*travelTime(.1,speed,.05));
      camera.position.copy(pivot);camera.position.z+=6;
      move.apply('follow',.1,1280,720,false,null,false,pivot);
      camera.updateMatrixWorld();
      assert(Math.abs(camera.position.distanceTo(pivot)-6)<.1,'lost the following distance');
      eye.copy(pivot).project(camera);
      assert(Math.abs(eye.x)<.05&&Math.abs(eye.y)<.05&&eye.z<1);
      assert(Math.abs(target-pivot[axis])<.05,'still moving after release');
    }
    const last=camera.position.clone();
    pivot[axis]+=150;camera.position[axis]+=150;
    move.apply('follow',15,1280,720,false,null,false,pivot);
    assert(camera.position.distanceTo(last)<=1.951);
    assert.equal(travelTime(15,0,.05),.05);
    assert(travelTime(15,speed,.05)*pace<2.83);
  }
});

test('the live map settles at the same scale after a pinch, preset change or stalled draw',()=>{
  for(const mode of ['high','follow','eyes'])for(const zoom of [.57,1.95]){
    const target=zoom/(mode==='high'?.53:mode==='eyes'?1.4:1);
    const from=zoom>1?.57/1.4:1.95/.53,opts={mode,zoom};
    assert.equal(mapDistance(null,opts),target);
    assert.equal(mapDistance(from,{...opts,dt:.01,reduced:true}),target);
    for(const rate of [30,60,144]){
      let previous=from;
      for(let i=0;i<rate*2;i++){
        const dt=i===3?.4:1/rate;
        const next=mapDistance(previous,{...opts,dt});
        assert(Math.abs(Math.log(previous/next))<=2.4*Math.min(.05,dt)+1e-9);
        assert(Math.abs(target-next)<=Math.abs(target-previous));
        previous=next;
      }
      assert.equal(previous,target);
    }
  }
});

const w=createWorld({seed:258,difficulty:'hearth'});
// Default 390 × 844 follow view. Project the rider's head with the same
// bearing even when a solid obstacle shortens the camera's travel.
function follow(x,z,yaw){
  assert(!blocked(w,x,z,.58),'the horse can reach this position');
  const pitch=.17,length=8.512,trail=length*Math.cos(pitch);
  const focus=new Vector3(x+.63*Math.cos(yaw),floorAt(w,x,z)+2.4,z+.63*Math.sin(yaw));
  const end=focus.clone().add(new Vector3(-trail*Math.sin(yaw),length*Math.sin(pitch),trail*Math.cos(yaw)));
  const lens=clearance(w,focus,end,{x,z});
  const camera=new PerspectiveCamera(63,390/844,.075,510);
  camera.position.lerpVectors(focus,end,lens);
  camera.rotation.set(-pitch,-yaw,0,'YXZ');
  camera.updateMatrixWorld();
  const head=new Vector3(x,floorAt(w,x,z)+2.47,z).project(camera);
  assert(length*lens>.69,'the camera must not hide the rider');
  assert(Math.abs(head.x)<.8&&Math.abs(head.y)<.8,'keep the head inside the phone frame');
  return {lens,position:camera.position};
}

test('the ride to Oda and back passes beneath the trees at both ends of the road',()=>{
  for(const point of [[-47.4,33.2,-2.09],[-82.7,49,1.2],[-45,31.3,.925]]){
    assert.equal(follow(...point).lens,1,'a crown alone should not pull the camera forward');
  }
});

test('the pine beside the saddle stays outside the foliage cutaway on both legs',()=>{
  const pine=geography(w.seed).nodes[0],line=sightline(),camera=new PerspectiveCamera();
  // Recorded desktop and phone poses, including the return without the turn to Mara.
  for(const [x,z,yaw,side,length] of [[-47.53,33.31,-2.104,.95,6.4],[-47.22,33.10,-2.194,.63,8.512],
    [-44.14,30.52,.913,.63,8.512]]){
    const p={x,z,mounted:true},pitch=.17,trail=length*Math.cos(pitch),c=Math.cos(yaw),s=Math.sin(yaw);
    let slide=0;
    for(let frame=0;frame<30;frame++)slide=treeShift(w,p,yaw,trail,side,slide,1/60);
    const focus=new Vector3(x,floorAt(w,x,z)+2.4,z);
    camera.position.set(x+(side-slide)*c-trail*s,focus.y+length*Math.sin(pitch),z+(side-slide)*s+trail*c);
    assert.equal(clearance(w,focus,camera.position,p),1);
    camera.rotation.set(-pitch,-yaw,0,'YXZ');camera.updateMatrixWorld();
    line.update(w,p,camera);
    // Sample the rider-facing bark at the height where the two wedges met.
    const edge=Math.sign((pine.x-x)*c+(pine.z-z)*s)*.24;
    const bark=new Vector3(pine.x-edge*c,pine.y+2.6,pine.z-edge*s).applyMatrix4(camera.matrixWorldInverse).negate();
    const t=line.value,u=bark.z/t.z;
    assert(u>0&&u<1);
    assert(Math.hypot(bark.x-t.x*u,.754*(bark.y-t.y*u))>1.431-.563*u,'the shader cuts into the trunk');
  }
});

test('a sharp turn and a change of zoom bound the lateral step and restore the shoulder',()=>{
  const p={x:-47.53,z:33.31},yaw=-2.104;
  let shift=0;
  for(let frame=0;frame<30;frame++)shift=treeShift(w,p,yaw,6.31,.95,shift,1/60);
  assert(shift>0);
  const turned=treeShift(w,p,yaw+Math.PI,12,.95,shift,.7);
  assert(turned<shift&&shift-turned<=.18001);
  const cut={...w,regrow:{0:w.tick+1}};
  for(let frame=0;frame<30;frame++)shift=treeShift(cut,p,yaw,6.31,.95,shift,1/60);
  assert.equal(shift,0);
});

test('a cottage corner beside the saddle preserves the view and a wall behind it stops the camera',()=>{
  const wall=BUILDINGS.find(b=>b.site==='hill'&&b.kind==='cottage');
  const beside=follow(-101.084,46.686,.1),behind=follow(-98,52,Math.PI);
  assert.equal(beside.lens,1);
  assert(behind.lens<1);
  assert(!inFootprint(behind.position.x,behind.position.z,wall,0));
});

test('a trunk between the rider and the camera still stops the camera',()=>{
  const {position,lens}=follow(-44,28.5,Math.PI/4);
  assert(lens<1);
  assert(position.x>-47&&position.z<31.5);
});

test('Looking down reveals the six-metre field and its edges without changing level framing or reversing wheel zoom',()=>{
  for(const riding of [true,false])for(const portrait of [true,false]){
    const length=(angle,zoom=1)=>trailDistance(riding,portrait,angle,zoom);
    assert.equal(length(.17),(riding?6.4:4.82)*(portrait?1.33:1));
    assert.equal(length(-.72),length(.17));
    assert.ok(length(.17)<length(.72)&&length(.72)<length(.96)&&length(.96)<length(1.23));
    const span=2*length(1.23)*Math.tan((portrait?63:57)*Math.PI/360)*(portrait?360/660:1180/720);
    assert.ok(span>7.5);
    assert.ok(length(1.23,.57)<length(1.23)&&length(1.23)<length(1.23,1.95));
  }
});

test('High trail stays above the canopy through a full turn beside a trunk',()=>{
  // The tree at (-47,31.5) used to put the camera behind the shield
  // and the head completely outside the screen at a bearing of 1.54.
  const p={x:-45.74,z:31.5},feet=floorAt(w,p.x,p.z);
  assert(!blocked(w,p.x,p.z,.58));
  for(const riding of [false,true])for(let i=0;i<24;i++){
    const yaw=1.54+i*Math.PI/12,trail=15*Math.cos(.96);
    const focus=new Vector3(p.x+.63*Math.cos(yaw),feet+(riding?1.21:.2),p.z+.63*Math.sin(yaw));
    const end=focus.clone().add(new Vector3(-trail*Math.sin(yaw),15*Math.sin(.96),trail*Math.cos(yaw)));
    const lens=clearance(w,focus,end,p,()=>{});
    assert.ok(focus.lerp(end,lens).y-feet>12);
  }
  const focus=new Vector3(p.x,feet+1.39,p.z),end=new Vector3(-47,feet+6,31.5);
  const lens=clearance(w,focus,end,p,()=>{});
  assert.ok(focus.lerp(end,lens).x>-46.6,'keep the lens outside a solid trunk');
});

test('At maximum wheel distance the foliage cutaway reaches the rider but stops short of them',()=>{
  const p={x:-45.74,z:31.5,mounted:true},y=floorAt(w,p.x,p.z);
  const camera=new PerspectiveCamera(63,360/660,.075,510),line=sightline();
  const pitch=1.23,d=trailDistance(true,true,pitch,limitZoom(10,true));
  camera.position.set(p.x,y+2.4+d*Math.sin(pitch),p.z+d*Math.cos(pitch));
  camera.rotation.x=-pitch;
  camera.updateMatrixWorld();
  line.update(w,p,camera);
  const chest=new Vector3(p.x,y+1.91,p.z).applyMatrix4(camera.matrixWorldInverse);
  assert.ok(line.value.z> -chest.z-.2&&line.value.z< -chest.z);
});

test('A turn past an intervening trunk preserves a wide view. The lens itself still cannot enter it',()=>{
  const p={x:-44,z:28.5},yaw=.785,pitch=.17;
  const far=trailDistance(false,true,pitch,limitZoom(10,true));
  const origin=new Vector3(p.x,floorAt(w,p.x,p.z)+1.39,p.z);
  const target=origin.clone().add(new Vector3(.63*Math.cos(yaw)-far*Math.cos(pitch)*Math.sin(yaw),
    far*Math.sin(pitch),.63*Math.sin(yaw)+far*Math.cos(pitch)*Math.cos(yaw)));
  const reach=far*Math.cos(pitch);
  assert.equal(clearance(w,origin,target,p,null,reach),1);
  const trunk=new Vector3(-47,origin.y+.75,31.5);
  const limit=clearance(w,origin,trunk,p,null,reach);
  assert.ok(limit<1&&origin.lerp(trunk,limit).distanceTo(trunk)>.5);
});

test('Wheel and obstacle recovery stay bounded even on a stalled frame and settle at the same distance at 30 through 144 Hz',()=>{
  for(const portrait of [false,true]){
    const near=limitZoom(-100,portrait),far=limitZoom(100,portrait);
    assert.equal(near,.57);
    assert.equal(far,portrait?2.6:1.95);
    for(const [from,to] of [[near,far],[far,near],[3.45,35.6]]){
      const sample=(hz,seconds)=>{
        let current=from;
        for(let n=0;n<hz*seconds;n++){
          const next=cameraDistance(current,to,1/hz);
          assert.ok(Math.abs(next-to)<=Math.abs(current-to));
          assert.ok(Math.abs(Math.log(next/current))<=2.4/hz+.00011);
          current=next;
        }
        return current;
      };
      for(const hz of [30,60,144]){
        assert.ok(Math.abs(sample(hz,.5)-sample(60,.5))<1e-8);
        assert.equal(sample(hz,2),to);
      }
      assert.ok(Math.abs(Math.log(cameraDistance(from,to,2)/from))<=.12001);
    }
  }
});

test('The beacon parts only the branches ahead of its sight and restores the close cutaway afterwards',()=>{
  const eye=needleView(),camera=new PerspectiveCamera(),line=sightline();
  camera.position.copy(eye);
  camera.rotation.set(-eye.pitch,-eye.yaw,0,'YXZ');
  camera.updateMatrixWorld();
  camera.userData.surveying=true;
  line.update(w,eye,camera);
  assert.equal(line.value.z,camera.position.distanceTo(NEEDLE_CHIME));
  assert.equal(line.value.x,0);
  assert.equal(line.value.y,0);
  camera.userData.surveying=false;
  line.update(w,eye,camera);
  assert.ok(line.value.z<1);
});

// On foot by the Lambing Hill granary. The seed, stance and Face bearing
// come from a saved household that lost the whole view behind the wall.
const hill=createWorld({seed:2892272400,difficulty:'road'});
const stance={x:-103.61661233541437,z:58.28543291042688},face=1.0361567539672614;
const granary=BUILDINGS.find(b=>b.site==='hill'&&b.kind==='granary');
function hillView(high,yaw,p=stance,zoom=1){
  const length=high?15*zoom:6.4106,pitch=high?.96:.17,trail=length*Math.cos(pitch);
  const y=floorAt(hill,p.x,p.z);
  const focus=new Vector3(p.x+.63*Math.cos(yaw),y+(high?.2:1.39),p.z+.63*Math.sin(yaw));
  const camera=focus.clone().add(new Vector3(-trail*Math.sin(yaw),length*Math.sin(pitch),trail*Math.cos(yaw)));
  const walls=[];
  const lens=clearance(hill,focus,camera,p,b=>walls.push(b.id));
  const height=focus.lerp(camera,lens).y-y;
  return {height,walls};
}

test('High trail keeps its height at the granary after a turn, Face and a second frame',()=>{
  assert(!blocked(hill,stance.x,stance.z,.34));
  for(const yaw of [face,2.0891567539672615,face,face]){
    const {height,walls}=hillView(true,yaw);
    assert(height>12,'the camera fell below the roof');
    assert.deepEqual(walls,[granary.id]);
  }
  assert.deepEqual(hillView(true,face+Math.PI).walls,[],'turning back must show the granary');
  assert(blocked(hill,granary.x,granary.z,.34),'a cutaway never opens a walking route');
});

test('neither High trail zoom limit drops behind the near wall while orbiting',()=>{
  for(const portrait of [false,true])for(const direction of [-1,10]){
    const zoom=limitZoom(direction,portrait,'high');
    for(let i=0;i<72;i++){
      const yaw=face+Math.PI*i/36;
      const {height}=hillView(true,yaw,stance,zoom);
      assert(height>12*zoom,'the camera collapsed at yaw '+yaw+' zoom '+zoom);
    }
  }
});

test('third person clears the wall, but a High trail sightline above the same roof leaves it intact',()=>{
  const {height,walls}=hillView(false,face);
  assert(height>2.4,'the camera collapsed onto the traveller');
  assert.deepEqual(walls,[granary.id]);
  const yard={x:granary.x+8*Math.sin(granary.angle),z:granary.z+8*Math.cos(granary.angle)};
  const outward=Math.PI-granary.angle;
  assert.deepEqual(hillView(true,outward,yard).walls,[]);
  assert.deepEqual(hillView(false,outward,yard).walls,[granary.id]);
});

test('the freight wagon clears a mounted rider on the Lambing Hill road without jumping sideways',()=>{
  // Default Road, Map → Lambing Hill, release W at discovery.
  const world=createWorld({seed:4280166793,difficulty:'road',lived:true,full:true});
  const rider={x:-84.259643,z:49.220892};
  let prior=0,closest=Infinity;
  for(let t=0;t<world.dayLength;t++){
    world.tick=world.dayTime=t;
    const road=Object.freeze(caravanAt(world));
    if(distance(road,PLACES.hill)>32)break;
    const rig=hillWagon(road),shift=distance(road,rig);
    if(!road.speed||distance(road,PLACES.hill)>31)assert.equal(rig,road);
    assert(shift<=1.6&&Math.abs(shift-prior)*HZ<.8);
    prior=shift;
    // Closest point on the line from the rear axle to the draft horse.
    const s=Math.sin(rig.angle),c=Math.cos(rig.angle);
    const along=Math.max(-1.52,Math.min(2.85,(rider.x-rig.x)*s+(rider.z-rig.z)*c));
    closest=Math.min(closest,distance(rider,{x:rig.x+s*along,z:rig.z+c*along}));
    assert(!blocked(world,rig.x,rig.z,1));
    assert(!blocked(world,rig.x+2.85*s,rig.z+2.85*c,.5));
  }
  assert(closest>1.5&&closest<2,'passing clearance '+closest);
});

test('A turn at maximum High trail zoom keeps the traveller centred without speeding up zoom',()=>{
  const camera=new PerspectiveCamera(49,390/844,.075,510),move=frameChange(camera);
  const rider=new Vector3(-39,3,27),pitch=.96,dt=1/60;
  let last=30;
  for(let i=0;i<=60;i++){
    const distance=i<42?30:15,yaw=i*Math.PI*dt,arm=distance*Math.cos(pitch);
    camera.position.set(-arm*Math.sin(yaw),distance*Math.sin(pitch),arm*Math.cos(yaw)).add(rider);
    camera.rotation.set(-pitch,-yaw,0,'YXZ');
    move.apply('high',dt,390,844,false,null,false,rider);
    camera.updateMatrixWorld();
    const projected=rider.clone().project(camera);
    assert(Math.abs(projected.x)<.001&&Math.abs(projected.y)<.001,'lost the rider at frame '+i);
    const r=camera.position.distanceTo(rider);
    assert(Math.abs(last-r)<=39*dt+1e-9);
    last=r;
  }
  assert(last<30);
});
