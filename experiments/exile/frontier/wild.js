// Local flowers, seed heads, conifers, wind-bent oak and a riverbank. Instances
// share one mesh per species and level of detail. A cut tree leaves a stump.
import * as T from '../../kitchen/vendor/r187/three.module.js';
import { Form, paint } from './art/forms.js';
import { mulberry32 } from '../../kit/seed.js';
import { geography, waterLevel, WEST_TENT } from './valley.js';
import { currentRules } from './rules.js';
import { woodland, stump, skyline } from './art/forest.js';
import { brush, groveMaterial, branchDepth } from './art/grove-material.js';
import { stamps } from './art/sprigs.js';
import { outcrop, rubble } from './art/outcrops.js';
import { felling } from './art/felling.js';
import { dimples, ripples } from './art/leaping.js';
import { sightline } from './art/sightline.js';
import { finishSurface, workshop } from './art/surfaces.js';
import { grass, flowers, grain, rushes, meadow, stubble } from './art/meadow.js';
const remains={wood:'stump',grain:'stubble',herb:'cutHerb',stone:'shards',iron:'tailings'};

function model(kind){
  const g=new Form(),rng=mulberry32(4810);
  if(kind.startsWith('tree'))woodland(g,+kind[4],kind.endsWith('L'),kind.includes('W'),kind.endsWith('F'));
  else if(kind.startsWith('ridge'))skyline(g,+kind[5]);
  else if(kind==='stone'||kind==='stoneL'||kind==='iron')outcrop(g,kind==='iron',kind==='stoneL');
  else if(kind==='shards'||kind==='tailings')rubble(g,kind==='tailings');
  else if(kind==='stubble'||kind==='cutHerb')stubble(g,rng,kind==='stubble');
  else if(kind==='stump')stump(g);
  else if(kind==='wildflower'||kind==='herb')flowers(g,rng,kind==='herb');
  else if(kind==='grain')grain(g,rng);
  else if(kind==='rush')rushes(g,rng);
  else if(kind==='grass'||kind==='grassL'){
    grass(g,rng,kind.endsWith('L'));
  }else if(kind==='pebbles'){
    for(let i=0;i<4;i++)g.oval(i%2?0x988065:0x796654,rng()-.5,-.01,rng()-.5,.02+rng()*.085,.06,.07,4,2);
  }else if(kind==='fish')return dimples();
  const geometry=g.geometry();
  if(['iron','stone','stoneL','shards','tailings'].includes(kind))finishSurface(g,geometry,true);
  if(kind.startsWith('tree'))stamps(g,geometry);
  return geometry;
}

export function wilderness(scene,seed){
  const nodes=geography(seed).nodes,low=meadow(seed),batched=new Map();
  const clock={value:0},gust={value:.79},walker={value:new T.Vector3()},brushPen={value:brush()};
  const pluck={value:new T.Vector4()};
  const wind={clock,gust,walker,brushPen,pluck,sightline:sightline(),rime:{value:0}};
  const depth=branchDepth(wind);
  const cut=felling(scene,nodes,model,wind);
  function batch(key){
    const geo=model(key),wood=key.startsWith('tree'),grass=['wildflower','grass','grassL','rush','grain','herb','stubble','cutHerb'].includes(key),fish=key==='fish';
    const far=key.startsWith('ridge');
    const mat=far?new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}):
      fish?ripples(clock):geo.attributes.coating?workshop():
      wood||grass?groveMaterial(wind,wood):new T.MeshLambertMaterial({vertexColors:true,map:paint.map});
    const cap=key==='grassL'?2048:grass?781:wood?346:512;
    const b=new T.InstancedMesh(geo,mat,cap);
    if(wood)b.customDepthMaterial=depth;
    b.frustumCulled=false;b.count=0;
    b.name='Alder · '+key;
    b.castShadow=!far&&!fish&&!key.endsWith('L')&&!['grass','wildflower','rush','pebbles'].includes(key);
    b.receiveShadow=!far&&!fish;
    b.instanceMatrix.setUsage(T.DynamicDrawUsage);
    b.userData={cap,grass,wood,fish,far};
    batched.set(key,b);scene.add(b);return b;
  }
  const m=new T.Object3D(),tint=new T.Color(),v=new T.Vector3();
  const frustum=new T.Frustum(),pv=new T.Matrix4(),sphere=new T.Sphere(),seen=new T.Vector3();
  const sunlit=new T.Color(0xfffcdf),fall=new T.Color(0xff9949),ice=new T.Color(0xb6d2e8);
  function add(key,n,scale=n.scale,y=n.y){
    const b=batched.get(key)||batch(key);
    if(b.count>=b.userData.cap)return;
    m.position.set(n.x,y,n.z);m.rotation.y=n.angle;m.scale.setScalar(scale);m.updateMatrix();
    if(n.dx!=null){
      // Pitch the bed of a patch to match the hillside, while its stems
      // continue to grow towards the light.
      const a=m.matrix.elements;
      a[1]=a[0]*n.dx+a[2]*n.dz;
      a[9]=a[8]*n.dx+a[10]*n.dz;
    }
    b.setMatrixAt(b.count++,m.matrix);
  }
  let last='',lastX=Infinity,lastZ=Infinity,priorSeq=-1,lastWater=0,prevYaw=0,prevPitch=0,prevFov=0,priorTick=-1,regrow=0;
  function update(w,p,camera,time,quality,look,reduced=false){
    wind.sightline.update(w,p,camera);
    wind.rime.value=w.season==='winter'?.893:w.weather==='snow'?.594:0;
    clock.value=reduced?0:time;gust.value=w.weather==='storm'?2.1:.79;
    walker.value.set(p.x,p.z,reduced?0:p.mounted?1.31:.92);
    const n=p.work&&nodes[p.work.key];
    if(!reduced&&n&&(n.kind==='grain'||n.kind==='herb')){
      const progress=(w.tick-p.since)/Math.max(1,p.until-p.since);
      const dx=p.x-n.x,dz=p.z-n.z;
      const grip=.879*Math.sin(Math.PI*progress)**2/Math.max(.1,Math.hypot(dx,dz));
      pluck.value.set(n.x,n.z,dx*grip,dz*grip);
    }else pluck.value.set(0,0,0,0);
    cut.update(w,p,camera,time,quality,reduced,batched);
    const tent=currentRules(w)?WEST_TENT:null;
    const stamp=w.season+quality+look+camera.aspect+(camera.view?.enabled?'shift':'')+(tent?'tent':'');
    const yaw=camera.rotation.y,pitch=camera.rotation.x,sparse=quality==='light',winter=w.season==='winter';
    if(last===stamp&&Math.abs(waterLevel(w)-lastWater)<.04&&priorSeq===w.seq&&w.tick<regrow&&
       Math.abs(p.x-lastX)+Math.abs(p.z-lastZ)<2.2&&seen.distanceToSquared(camera.position)<3.94&&
       Math.abs(prevYaw-yaw)+Math.abs(prevPitch-pitch)<.133&&Math.abs(camera.fov-prevFov)<2.4&&
       w.tick>=priorTick&&w.tick-priorTick<35)return;
    lastX=p.x;lastZ=p.z;priorSeq=w.seq;prevYaw=yaw;prevPitch=pitch;priorTick=w.tick;last=stamp;lastWater=waterLevel(w);
    prevFov=camera.fov;regrow=Infinity;
    seen.copy(camera.position);
    for(const b of batched.values())b.count=0;
    const near=sparse?23:41,middle=sparse?76:108,far=sparse?192:274;
    camera.getWorldDirection(v);
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const n of nodes){
      const dx=n.x-camera.position.x,dz=n.z-camera.position.z;
      const ds=dx*dx+dz*dz;
      if(ds>far*far||ds>middle*middle&&n.kind!=='wood')continue;
      if(ds>(sparse?64:529)){
        const tree=n.kind==='wood';
        sphere.center.set(n.x,n.y+(tree?3.8*n.scale:.56),n.z);
        sphere.radius=(tree?5.13:1.65)*n.scale+2.3+.163*Math.sqrt(ds);
        if(!frustum.intersectsSphere(sphere))continue;
      }
      if((w.regrow[n.key]||0)>w.tick){
        regrow=Math.min(regrow,w.regrow[n.key]);
        if(remains[n.kind]&&ds<near*near)add(remains[n.kind],n);
        continue;
      }
      if(n.kind==='wood'){
        const i=n.z< -78||n.y>19?3+n.variant%2:n.variant;
        if(ds>middle*middle)add('ridge'+(winter&&i<3?5:i),n);
        else add('tree'+i+(winter&&i<3?'W':'')+(ds>near*near?'L':''),n);
      }else if(n.kind==='fish'){
        if(ds<32*32)add('fish',n,n.scale,Math.max(n.y,waterLevel(w))+.07);
      }else if(n.kind==='stone'&&ds>=near*near&&ds<72*72)add('stoneL',n);
      else if(ds<near*near||n.kind==='iron'&&ds<35*35)add(n.kind,n);
    }
    low(p,camera,v,lastWater,winter,sparse,add,frustum.planes,tent);
    for(const b of batched.values()){
      b.visible=b.count>0;
      if(!b.visible)continue;
      if(b.userData.wood||b.userData.grass||b.userData.far){
        tint.copy(sunlit);
        if(w.season==='autumn')tint.lerp(fall,.72);
        if(w.season==='winter'||look==='north')tint.lerp(ice,.43);
        if(look==='ember')tint.lerp(fall,.28);
        b.material.color.copy(tint);
      }
      b.instanceMatrix.clearUpdateRanges();b.instanceMatrix.addUpdateRange(0,b.count*16);
      b.instanceMatrix.needsUpdate=true;
    }
  }
  return {update,dispose(){
    for(const b of batched.values()){
      b.removeFromParent();b.geometry.dispose();
      if(!b.geometry.attributes.coating)b.material.dispose();
      b.dispose();
    }
    cut.dispose();brushPen.value.dispose();depth.dispose();batched.clear();
  }};
}

export {model as wildModel};
