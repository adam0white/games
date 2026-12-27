// One ribbon through the valley. A row follows each metre of channel.
// Across-water coordinates follow its width and downstream distance is
// integrated along its bends, so a moving ripple does not slide up a bank.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { BUILDINGS, BRIDGE_LENGTH, DECK, bank, ground, present, riverX, riverWidth, waterLevel } from '../valley.js';
import { banks } from './banks.js';
import { pierRows } from './channel.js';
import { waves } from './ripples.js';
import { waterMaterial } from './water-material.js';

const length=384,step=12,columns=8;
function ribbon(seed){
  const geo=new T.BufferGeometry(),points=[],survey=[],route=[],tri=[];
  let travel=0;
  for(let i=0;i<=length;i++){
    const z=i-length*.5,x=riverX(z,seed),width=riverWidth(z,seed);
    const bend=riverX(z+.5,seed)-riverX(z-.5,seed);
    const widen=riverWidth(z+.5,seed)-riverWidth(z-.5,seed);
    // Wider reaches run a little slower. The slope of this coordinate
    // controls the rate of passage, independent of animation clock size.
    if(i)travel+=Math.hypot(1,bend)*(.627+.053*width);
    const offsets=[0,width*.63,width,width+1.56,width+5.46];
    for(let j=0;j<=columns;j++){
      const f=j-columns/2,dx=Math.sign(f)*offsets[Math.abs(f)],k=points.length/3;
      points.push(x+dx,0,z);
      survey.push(dx,width,bend+widen*dx/width,ground(x+dx,z,seed));
      route.push(travel);
      if(i&&j)tri.push(k-columns-2,k-1,k,k-columns-2,k,k-columns-1);
    }
  }
  const position=new T.Float32BufferAttribute(points,3);
  geo.setAttribute('position',position);
  geo.setAttribute('channel',new T.Float32BufferAttribute(survey,4));
  geo.setAttribute('travel',new T.Float32BufferAttribute(route,1));
  geo.setIndex(tri);
  const boxes=[],frustum=new T.Frustum(),matrix=new T.Matrix4();
  for(let i=0;i<length;i+=step){
    const start=i*(columns+1),end=(i+step+1)*(columns+1);
    let lo=Infinity,hi=-Infinity;
    for(let k=start;k<end;k++){
      lo=Math.min(lo,position.getX(k));hi=Math.max(hi,position.getX(k));
    }
    boxes.push(new T.Box3(new T.Vector3(lo,-.13,position.getZ(start)),new T.Vector3(hi,1.26,position.getZ(end-1))));
  }
  function crop(camera){
    if(!camera){geo.setDrawRange(0,tri.length);return true;}
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let first=boxes.length,last=-1;
    for(let i=0;i<boxes.length;i++)if(frustum.intersectsBox(boxes[i])){
      if(first===boxes.length)first=i;
      last=i;
    }
    if(last<first){geo.setDrawRange(0,0);return false;}
    const block=6*columns*step;
    geo.setDrawRange(block*first,block*(last+1-first));
    return true;
  }
  return {geo,crop};
}

// Nearest four craft or swimmers. Render interpolation may be one pose
// behind a snapshot. Prefer the actor position to keep the wake attached.
function contact(seed,sources){
  const boats=BUILDINGS.filter(q=>q.kind==='boat'&&bank(q.x,q.z,seed)<.45);
  const distance=new Float32Array(sources.length);
  let count=0;
  function add(camera,x,z,angle,speed){
    const d=camera?(x-camera.position.x)**2+(z-camera.position.z)**2:0;
    if(d>74*74)return;
    let i=count;
    if(i===sources.length){
      i=0;
      for(let j=1;j<sources.length;j++)if(distance[j]>distance[i])i=j;
      if(d>=distance[i])return;
    }else count++;
    distance[i]=d;
    sources[i].set(x,z,angle,speed);
  }
  return (w,camera,actors)=>{
    count=0;
    for(const id in w.players){
      const p=w.players[id];
      if(!p.swimming||!p.online||!p.health)continue;
      const actor=actors?.get(p.sailing?'boat'+id:id),point=actor?.position??p;
      add(camera,point.x,point.z,actor?.rotation.y??Math.PI-p.yaw,p.sailing?p.speed:-1-p.speed);
    }
    for(const boat of boats)if(present(w,boat))add(camera,boat.x,boat.z,boat.angle,0);
    return count;
  };
}

export function alder(seed){
  const {geo,crop}=ribbon(seed);
  const heights=banks(seed),surface=waves();
  const material=waterMaterial(heights.texture,surface);
  const mesh=new T.Mesh(geo,material);
  mesh.name='Alder';mesh.renderOrder=1;mesh.frustumCulled=false;
  const u=material.uniforms,find=contact(seed,u.craft.value);
  const damaged=pierRows(BRIDGE_LENGTH,true),whole=pierRows(BRIDGE_LENGTH,false);
  function update(w,time,lit,density,palette,actors,landVersion){
    const level=waterLevel(w);
    mesh.position.y=level;
    mesh.visible=crop(lit.camera);
    if(!mesh.visible)return;
    const bridge=w.built.bridge?whole:damaged;
    heights.update(w,landVersion);
    u.horizon.value.copy(lit.fog);
    u.zenith.value.copy(lit.zenith??lit.fog);
    u.glint.value.copy(lit.sun);
    u.lightDir.value.copy(lit.dir);
    u.tint.value.set(palette.water);
    u.age.value=lit.reduced?0:time;
    u.motion.value=lit.reduced?0:1;
    u.low.value=lit.quality==='light';
    u.power.value=lit.power;
    u.level.value=level;
    u.fogDensity.value=density;
    u.rain.value=w.weather==='storm'?1:w.weather==='rain'?.52:0;
    u.deck.value=DECK;
    u.piers.value.set(bridge.gap,bridge.spacing,bridge.half,bridge.rail);
    u.traces.value=find(w,lit.camera,actors);
  }
  return {mesh,update,dispose(){
    mesh.removeFromParent();material.dispose();geo.dispose();surface.dispose();heights.dispose();
  }};
}
