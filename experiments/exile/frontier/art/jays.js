// The Jay’s Orchard. Render two surveyed trees, three plots each, and
// share a single skeleton between these widely separated clearings.
// Observation and tending are authoritative in ../nature-jays.js.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { HZ } from '../mechanics.js';
import { clamp, ramp } from '../valley.js';
import { jaySites, oakAge, oakWood } from '../nature-jays.js';
import { JAY_DROP, JAY_REACH, jayAnchors, jayPose } from '../nature-flight.js';
import { Form, TAU, random, paint, distanceDetail, lerp, tint } from './forms.js';
import { animate, dispose, own } from './rig.js';
import { acorn, jay } from './jay.js';
import { oakPlan, ancientOak, oakLeaves, nursery } from './oaks.js';

function built(group,name,form,detail=22){
  const mesh=new T.Mesh(form.geometry(1.3),paint);
  mesh.name=name;
  mesh.receiveShadow=true;
  distanceDetail(mesh,detail);
  group.add(mesh);
  return mesh;
}

function remex(){
  const g=new Form();
  const dark=0x20283c,bar=0x12487c,blue=0x258bf4,pale=0x7bdcff;
  const rows=[
    [.029,.006,dark],[.057,.031,bar],[.075,.041,pale],[.088,.041,dark],
    [.109,.043,blue],[.119,.041,dark],[.14,.038,pale],[.15,.036,dark],
    [.171,.033,blue],[.181,.031,dark],[.204,.027,pale],[.216,.022,bar],
    [.231,.018,blue],[.252,.001,dark]
  ];
  const web=(i,s)=>{
    const [y,w]=rows[i];
    return [.63*y*y+s*w,y-.21*Math.abs(s*w),-.27*y*y-.35*Math.abs(s*w),s===1?.82:1.1];
  };
  for(let i=1;i<rows.length;i++)for(const s of [-1,1]){
    const ink=rows[i][2];
    g.face(ink,[web(i-1,0),web(i-1,s),web(i,s),web(i,0)]);
    if(i%3===1)g.face(tint(ink,.83),[web(i-1,s),web(i,s),
      [web(i,s)[0]+s*.007,rows[i][0]+.008,-.022]]);
  }
  g.beam(0xd3bf8f,[0,0,0],[.011,.129,-.003],.008,.008,5,.71);
  g.beam(0xb9cbd6,[.01,.128,-.003],[.039,.242,-.014],.006,.006,5,.21);
  return g;
}

function moss(){
  const g=new Form();
  g.loft(0x657634,[
    [-.005,.093,.071,0,-.073,.41],[.011,.113,.081,.014,-.069],
    [.026,.091,.063,.006,-.074,1.05]
  ],9,(p,i,k)=>{
    if(!i)p[5]=0x4d2e20;
    p[1]+=Math.sin(k*14)*.005;
  });
  for(let k=0;k<7;k++){
    const a=TAU*k/7,x=.076*Math.sin(a),z=-.074+.049*Math.cos(a);
    g.oval(k%2?0x80953a:0x616c2b,x,.024,z,.027,.022,.034,5,3);
  }
  return g;
}

function hollow(){
  const g=new Form(),r=random('molehill');
  g.oval(0x442a1c,0,.007,0,.145,.016,.119,11,4);
  for(let k=0;k<14;k++){
    const a=TAU*k/14,x=.126*Math.sin(a),z=.112*Math.cos(a);
    g.oval(tint(0x7f4b25,.7+r()),x,.012,z,.033,.025,.026,6,3);
  }
  return g;
}

function earth(group){
  const g=new Form(),r=random('loose soil'),dummy=new T.Object3D();
  g.oval(0x704223,0,0,0,.017,.013,.02,5,3);
  const count=9,clods=new T.InstancedMesh(g.geometry(),paint,count);
  clods.name='Loosened earth';
  clods.frustumCulled=false;
  own(clods,clods);
  group.add(clods);
  const grains=Array.from({length:count},(_,k)=>{
    const angle=k*2.399,d=.114+.219*r();
    return {x:d*Math.sin(angle),z:d*Math.cos(angle),height:.062+r()*.119,delay:r()*.084,size:r()+.61};
  });
  return (t,visible)=>{
    const age=t-(t<7.967?7.497:t<9.31?7.967:9.31);
    clods.visible=visible&&age>=0&&age<.45;
    if(!clods.visible)return;
    for(let i=0;i<count;i++){
      const q=grains[i],u=clamp((age-q.delay)/.332,0,1);
      dummy.position.set(q.x*u,.022+q.height*4*u*(1-u),q.z*u);
      dummy.rotation.set(u*(5+i),i*1.1,u*4);
      dummy.scale.setScalar(q.size*Math.sin(u*Math.PI));
      dummy.updateMatrix();
      clods.setMatrixAt(i,dummy.matrix);
    }
    clods.instanceMatrix.needsUpdate=true;
  };
}

function sceneBird(){
  const group=new T.Group();
  group.name='The Jay’s Orchard';
  const bird=jay();group.add(bird);
  const earthworks=new T.Group();earthworks.name='Burrow';
  group.add(earthworks);
  const f=new Form();acorn(f,0,0,0);
  const seed=built(group,'Acorn',f);
  seed.rotation.x=1.29;
  const hole=built(earthworks,'Overturned soil',hollow());
  const cover=built(earthworks,'Folded moss',moss());
  const feather=built(earthworks,'Barred feather',remex());
  const loose=earth(earthworks);
  cover.position.z=.078;
  feather.rotation.order='YXZ';
  const pose={};
  function update(w,plan,now,reduced,shadows){
    const {site,marks}=plan,g=w.orchard[site.id];
    const {home}=marks,{center}=marks.beds[g.slot];
    const t=(now-g.since)/HZ;
    const forage=g.stage==='forage',cache=g.stage==='cache';
    jayPose(w,site,pose,now,marks);
    pose.reduced=reduced;
    bird.position.set(pose.x,pose.y,pose.z);
    bird.rotation.set(pose.pitch,pose.yaw,pose.roll,'YXZ');
    animate(bird,pose);
    if(pose.grounded>.9&&pose.hop<.04)shadows?.add(bird,.37,.62);

    seed.visible=!pose.carry;
    if(cache||forage&&t>=JAY_DROP){
      const depth=cache?1:ramp(JAY_DROP,9.29,t);
      seed.position.set(center.x,center.y+.029-depth*.025,center.z);
      seed.rotation.y=center.yaw;
    }else{
      seed.position.set(home.x,home.y+.029,home.z+JAY_REACH);
      seed.rotation.y=home.yaw;
    }

    earthworks.position.set(center.x,center.y,center.z);
    earthworks.rotation.y=center.yaw;
    hole.visible=cover.visible=pose.soil>0;
    hole.scale.setScalar(pose.soil);
    const patted=cache?1:forage?ramp(9.11,9.55,t):0;
    cover.rotation.x=pose.soil*(1.941-1.46*patted);
    loose(t,forage&&!reduced);

    feather.visible=cache||forage&&t>=10.2;
    if(feather.visible){
      const u=cache||reduced?1:clamp((t-10.2)/1.13,0,1);
      const s=Math.sin(Math.PI*u),flick=reduced?0:.046*Math.sin(pose.clock*3.14);
      feather.position.set(lerp(-.09,-.094,u)+s*.156,lerp(.274,.012,u)+s*.106,lerp(-.154,.061,u));
      feather.rotation.set(-.38+s*.87,-center.yaw+.21+(1-u)*TAU,.58+flick+s*Math.cos(u*TAU));
    }
  }
  return {group,update};
}

function growth(w,grove){
  let stamp=0;
  for(const b of grove.beds){
    const age=b?Math.min(8,Math.max(-1,oakAge(w,b))):-2;
    stamp=stamp*24+age+2+(b&&oakWood(w,b)?11:0);
  }
  return stamp;
}

function grove(seed,site){
  const root=new T.Group();root.name=site.name;
  const plan=oakPlan(seed,site,jayAnchors(seed,site));
  root.position.set(site.x,plan.y,site.z);
  const stem=built(root,'Forked oak',ancientOak(plan),29);
  let crown,plots,season,stamp=-1;
  function update(w,camera,now,near,reduced){
    const garden=w.orchard[site.id],code=growth(w,garden);
    if(!crown||season!==w.season){
      season=w.season;
      if(crown)dispose(crown);
      crown=built(root,'Oak crown',oakLeaves(plan,season),31);
      stamp=-1;
    }
    if(stamp!==code){
      if(plots)dispose(plots);
      plots=built(root,'Three planting beds',nursery(w,plan,garden),29);
      stamp=code;
    }
    const eye=camera.position;
    crown.visible=eye.y-plan.y<3.92||(eye.x-site.x)**2+(eye.z-site.z)**2>4.12**2;
    const wind=w.weather==='storm'?1.45:1;
    crown.rotation.y=near&&!reduced?.0056*wind*Math.sin(now*.082+site.x):0;
    plots.visible=near||code!==0;
    stem.castShadow=crown.castShadow=plots.castShadow=near;
  }
  return {root,plan,update};
}

export function jays(scene,seed){
  const sites=jaySites(),trees=[];
  let birds=null,prior=-1,between=0;
  function update(w,p,camera,time,dt,quality,opts={}){
    const reduced=!!opts.reduced,sparse=quality==='light';
    const delta=opts.paused?0:clamp(dt,0,.1);
    between=w.tick===prior?Math.min(.91,between+delta*HZ):0;
    prior=w.tick;
    const now=w.tick+between;
    if(birds)birds.group.visible=false;
    for(let i=0;i<sites.length;i++){
      const s=sites[i],d=(p.x-s.x)**2+(p.z-s.z)**2;
      if(d>(sparse?88:139)**2||!w.orchard?.[s.id]){
        if(trees[i])trees[i].root.visible=false;
        continue;
      }
      if(!trees[i]){
        trees[i]=grove(seed,s);
        scene.add(trees[i].root);
      }
      const tree=trees[i];
      tree.root.visible=true;
      tree.update(w,camera,now,d<(sparse?27:41)**2,reduced);
      if(d>(sparse?21:28)**2)continue;
      if(!birds){birds=sceneBird();scene.add(birds.group);}
      birds.group.visible=true;
      birds.update(w,tree.plan,now,reduced,opts.shadows);
    }
  }
  return {update,dispose(){
    for(const tree of trees)if(tree)dispose(tree.root);
    if(birds)dispose(birds.group);
    trees.length=0;birds=null;
  }};
}
