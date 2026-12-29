// +Z is forward. The front axle sits over the surveyed point on the road.
// One pitch frame keeps the shafts, traces, wheels and horse on the same grade.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { Form, random, sat, tint, TAU } from './forms.js';
import { leather, brass, cord, linen, dark } from './cloth.js';
import { oak, bark, plank, hinge, split, wheel, river, canvas } from './joinery.js';
import { cart } from './camp.js';
import { badge } from './gear.js';
import { person } from './people.js';
import { animal } from './creatures.js';
import { animate, motion } from './rig.js';

const radius=.51,span=2.85;

function shafts(g) {
  for(const s of [-1,1]){
    g.beam(oak,[s*.422,.586,.32],[s*.553,1.092,3.457],.104,.091,7,.781);
    g.beam(hinge,[s*.435,.627,.52],[s*.462,.731,1.233],.117,.113,7);
    g.beam(leather,[s*.55,1.083,3.322],[s*.554,1.111,3.521],.103,.102,7);
    g.beam(brass,[s*.553,1.093,3.466],[s*.554,1.097,3.513],.112,.106,7);
    // A second, flexible line pulls on the hook behind each collar pad.
    g.beam(dark,[s*.644,.674,.384],[s*.541,1.029,2.89],.042,.024);
    g.beam(leather,[s*.543,1.031,2.89],[s*.431,1.17,3.446],.046,.046);
    g.beam(dark,[s*.508,.969,2.805],[s*.449,1.248,2.968],.05,.047);
    g.beam(brass,[s*.509,.968,2.809],[s*.519,1.007,2.919],.117,.133,6);
    g.beam(bark,[s*.362,.621,.45],[s*.412,.752,.964],.071,.084);
    for(const z of [.475,1.213]){
      const t=(z-.32)/3.137;
      g.oval(brass,s*(.426+.131*t),.612+.512*t,z,.052,.054,.036,7,4);
    }
  }
  g.box(plank,0,.724,.887,.873,.072,.291);
  g.box(hinge,0,.742,1.031,.903,.115,.046);
}

function merchantBed(g,c,passenger) {
  g.box(oak,0,1.074,.226,1.283,.134,.534);
  g.box(leather,0,1.161,.212,1.133,.083,.424);
  for(const s of [-1,1]){
    g.box(bark,s*.575,.916,.26,.118,.449,.375);
    g.box(brass,s*.598,1.094,.526,.053,.076,.037);
    g.beam(cord,[s*.661,1.337,-.261],[s*.698,1.408,.316],.054,.062,6);
    // Woven merchant's mark on the outside of the bed.
    const at=(u,v)=>[s*(.839+.062*v),1.166+v*.289,-.847+.319*u];
    g.face(c,[at(-1,.951),at(1,.951),at(1,-.449),at(0,-1.072),at(-1,-.449)]);
    g.face(brass,[at(-1,.932),at(1,.932),at(1,.774),at(-1,.774)]);
    badge(g,linen,(u,v)=>[s*(.858+.046*v),1.18+.259*v,-.844+.243*u]);
    g.beam(brass,[s*.884,1.421,-1.197],[s*.884,1.421,-.486],.044,.051,6);
    // Spare coil and a small brass bell on either rear post.
    for(let i=0;i<14;i++){
      const loop=i=>[s*.852,1.317+.187*Math.cos(i*TAU/14),-1.538+.148*Math.sin(i*TAU/14)];
      g.beam(cord,loop(i),loop(i+1),.045,.047,5);
    }
    g.beam(leather,[s*.807,1.448,-1.544],[s*.857,1.561,-1.546],.064,.093);
    g.loft(brass,[[1.268,.056,.056,s*.856,-1.537],[1.354,.023,.023,s*.852,-1.539]],7);
  }
  if(passenger){
    g.box(oak,0,1.074,-1.284,1.36,.134,.534);
    g.box(leather,0,1.161,-1.284,1.19,.083,.424);
    for(const s of [-1,1])g.box(bark,s*.575,.916,-1.284,.118,.449,.375);
    return;
  }
  for(const s of [-1,1])g.beam(cord,[s*.725,1.417,-1.824],[-s*.69,1.277,-.372],.039,.043,6);
  const point=(i,z,k)=>[Math.sin(i*Math.PI/10)*.753*k,1.337+Math.cos(i*Math.PI/10)*.801*k,z];
  for(let i=-5;i<5;i++){
    const stripe=i===2||i===-3?c:tint(canvas,i%2?1:.916);
    g.face(stripe,[point(i,-1.002,1.047),point(i+1,-1.002,1.047),point(i+1,-.708,.973),point(i,-.708,.973)]);
    g.face(stripe,[point(i,-.708,.973),point(i+1,-.708,.973),point(i+1,-.307,1.031),point(i,-.307,1.031)]);
    g.beam(split,point(i,-.301,1.027),point(i+1,-.301,1.027),.045,.046,6);
  }
}

function joint(out,node,frame,x,y,z) {
  out.set(x,y,z);
  for(let a=node;a!==frame;a=a.parent)out.multiply(a.scale).applyQuaternion(a.quaternion).add(a.position);
}

// Two crossed leather strips follow the moving wrists, neck and bit.
// Update their endpoints directly, before the renderer updates world matrices.
function reins(frame,driver,horse,part) {
  const neck=horse.getObjectByName('neck'),head=horse.getObjectByName('head');
  const left=driver.getObjectByName('hand-1'),right=driver.getObjectByName('hand1');
  const rows=Array.from({length:7},()=>new T.Vector3());
  const form=new Form();
  for(const s of [-1,1])for(let i=1;i<rows.length;i++){
    for(let j=0;j<2;j++){
      const a=form.v(0,0,0,leather);
      form.v(0,0,0,dark);form.v(0,0,0,dark);form.v(0,0,0,leather);
      form.quad(a,a+1,a+2,a+3);
    }
  }
  const mesh=part('driving reins',form);
  frame.add(mesh);
  const geo=mesh.geometry,{position,normal}=geo.attributes;
  for(let i=0;i<position.count;i++)normal.setXYZ(i,0,1,0);
  position.setUsage(T.DynamicDrawUsage);
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.532,2.227),2.329);
  return (t,speed)=>{
    let at=0;
    for(const s of [-1,1]){
      joint(rows[0],s===1?right:left,frame,0,-.077,.003);
      joint(rows[4],neck,frame,s*.376,.269,-.062);
      joint(rows[5],neck,frame,s*.241,.316,.401);
      joint(rows[6],head,frame,s*.126,-.165,.34);
      for(let i=1;i<4;i++){
        const v=i/4;
        rows[i].lerpVectors(rows[0],rows[4],v);
        rows[i].x+=s*Math.sin(v*Math.PI)*.185;
        rows[i].y-=Math.sin(v*Math.PI)*(.14-.071*sat(speed)+.014*Math.sin(t*7+i));
      }
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],b=rows[i];
        for(let j=0;j<2;j++){
          const dx=j?.011:0,dy=j?0:.011;
          position.setXYZ(at++,a.x-dx,a.y-dy,a.z);
          position.setXYZ(at++,b.x-dx,b.y-dy,b.z);
          position.setXYZ(at++,b.x+dx,b.y+dy,b.z);
          position.setXYZ(at++,a.x+dx,a.y+dy,a.z);
        }
      }
    }
    position.needsUpdate=true;
  };
}

export function freight(group,o,part) {
  const frame=new T.Group(),bed=new T.Group(),wheels=[];
  frame.name='On the grade';group.add(frame);frame.add(bed);
  const body=new Form(),under=new Form(),color=o.color??river;
  body.place(0,0,-.232,0,()=>cart(body,o,random(o.seed)));
  merchantBed(body,color,o.passenger);shafts(under);
  bed.add(part('load',body));
  frame.add(part('shafts',under));
  for(const z of [-1.52,0]){
    const pair=new Form();
    for(const s of [-1,1])wheel(pair,s*.875,0,0,radius);
    const mesh=part(z?'rear wheels':'front wheels',pair);
    mesh.position.set(0,radius,z);
    frame.add(mesh);wheels.push(mesh);
  }
  const horse=animal('horse',{seed:o.seed,draft:true,color:0x945033,cloth:color});
  horse.scale.set(1.117,1.037,1.033);
  horse.position.z=span;
  frame.add(horse);
  const driver=person({seed:o.seed+'-driver',role:'drover',style:'crop',age:48,beard:true,
    color:0x96482a,hat:'hat',hair:6,skin:2});
  driver.position.set(0,1.186,.244);
  bed.add(driver);
  const tie=reins(frame,driver,horse,part);
  const ride={action:'sit',driving:true,drawn:false},draft={action:'idle'};
  const hoofprint={position:new T.Vector3(),rotation:{y:0}};
  group.userData.hoofprint=hoofprint;
  function update(data,state) {
    const t=state.time??0,speed=Math.abs(state.speed??0);
    const travel=state.travel??t*speed;
    const slope=state.grade??0;
    frame.rotation.x=-slope;
    const turn=travel/radius;
    for(const pair of wheels)pair.rotation.x=turn;
    bed.position.y=.009*Math.sin(turn*2)*sat(speed);
    bed.rotation.z=.007*Math.sin(turn*1.66)*sat(speed);
    draft.action=speed>3.81?'run':speed>.034?'walk':'idle';
    ride.time=draft.time=t;ride.dt=draft.dt=state.dt;
    ride.action=state.action==='doze'&&!speed?'doze':'sit';
    ride.dialogue=!!state.dialogue;
    ride.utterance=state.utterance;
    ride.reduced=state.reduced;
    if(ride.dialogue)ride.time=state.voiceTime??t;
    draft.speed=speed;ride.checking=!ride.dialogue&&state.checking&&!speed&&ride.action==='sit';
    animate(horse,draft);animate(driver,ride);
    tie(t,speed);
    const yaw=group.rotation.y,d=span*Math.cos(slope);
    hoofprint.position.set(Math.sin(yaw)*d,span*Math.sin(slope),Math.cos(yaw)*d).add(group.position);
    hoofprint.rotation.y=yaw;
  }
  motion(group,{update,driver,horse,bed});
  animate(group,{});
  return group;
}
