// Cosmetic only. A successful harvest has already released the footprint
// and started the shared regrowth timer. The fall follows the surveyed
// slope away from the cutter; it never deals damage or blocks a trail.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { HZ } from '../mechanics.js';
import { activeBuildings, inFootprint, present, ground, waterLevel } from '../valley.js';
import { groveMaterial } from './grove-material.js';
import { sat } from './forms.js';

export function fallPath(w,n,person){
  const x=person?n.x-person.x:Math.sin(n.angle);
  const z=person?n.z-person.z:Math.cos(n.angle);
  const start=Math.atan2(x,z);
  const stump=n.y+.32*n.scale;
  let best=Infinity,chosen;
  for(const offset of [0,.52,-.52,.943,-.943,1.337,-1.337]){
    const angle=start+offset,dx=Math.sin(angle),dz=Math.cos(angle);
    let slope=-1,penalty=0;
    for(let j=1;j<=6;j++){
      const d=j*n.scale,u=n.x+dx*d,v=n.z+dz*d;
      const profile=Math.max(waterLevel(w),ground(u,v,w.seed));
      slope=Math.max(slope,(profile+n.scale*(j>3?1.17:.207)-stump)/d);
      for(const b of activeBuildings(w))if(!b.passable&&present(w,b)&&inFootprint(u,v,b,.68))penalty+=3;
      for(const key in w.players){
        const p=w.players[key];
        if(p.online&&(u-p.x)**2+(v-p.z)**2<1.74**2)penalty+=2;
      }
    }
    const cost=penalty+.269*Math.abs(offset)+Math.abs(slope-.217);
    if(cost<best){
      best=cost;
      chosen={dx,dz,angle:Math.atan2(1,slope),duration:.987+.234*n.scale};
    }
  }
  return chosen;
}

export function felling(scene,nodes,model,wind){
  const pool=[],holder=new T.Object3D(),axis=new T.Vector3(),base=new T.Vector3(),tilt=new T.Quaternion();
  let serial=-1,tick=-1;

  function stop(q){
    if(!q.object)return;
    q.object.removeFromParent();
    q.object.geometry.dispose();q.object.material.dispose();q.object.dispose();
    q.object=null;
  }

  function begin(w,e,n,time,winter,source){
    let q=pool.find(item=>!item.object);
    if(!q){
      if(pool.length>=4)return;
      q={};pool.push(q);
    }
    const i=n.z< -78||n.y>19?3+n.variant%2:n.variant;
    const key='tree'+i+(winter&&i<3?'W':'');
    const shed=q.shed={value:0};
    const mat=groveMaterial({...wind,shed},true);
    if(source.get(key))mat.color.copy(source.get(key).material.color);
    const object=q.object=new T.InstancedMesh(model(key+'F'),mat,1);
    object.name='Timber · '+n.key;
    object.frustumCulled=false;object.receiveShadow=true;
    object.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(object);
    q.n=n;q.origin=time-(w.tick-e.t)/HZ;
    q.path=fallPath(w,n,w.players[e.actor]);
    q.duration=q.path.duration;
  }

  function update(w,p,camera,time,quality,reduced,source){
    if(serial<0||w.tick<tick||w.seq<serial||w.tick-tick>HZ*4||reduced){
      for(const q of pool)stop(q);
      serial=w.seq;
    }
    tick=w.tick;
    if(w.seq!==serial){
      const range=quality==='light'?19:35;
      for(const e of w.events??[])if(e.seq>serial&&e.kind==='take'&&e.item==='wood'&&w.tick-e.t<=HZ){
        const n=nodes[e.key];
        if(!n||n.kind!=='wood'||!(w.regrow[n.key]>w.tick))continue;
        if((n.x-p.x)**2+(n.z-p.z)**2>range*range)continue;
        begin(w,e,n,time,w.season==='winter',source);
      }
      serial=w.seq;
    }
    for(const q of pool){
      if(!q.object)continue;
      const age=time-q.origin,u=sat(age/q.duration),after=Math.max(0,age-q.duration);
      const n=q.n;
      if(after>.731||!(w.regrow[n.key]>w.tick)){stop(q);continue;}
      const bounce=.081*Math.sin(after*22.6)*Math.exp(-7.28*after);
      const angle=q.path.angle*(.123*u+.877*u*u)-bounce;
      axis.set(q.path.dz,0,-q.path.dx);
      tilt.setFromAxisAngle(axis,angle);
      holder.rotation.set(0,n.angle,0);
      holder.quaternion.premultiply(tilt);
      holder.scale.setScalar(n.scale);
      const h=.321*n.scale;
      base.set(0,h,0).applyQuaternion(tilt);
      holder.position.set(n.x-base.x,n.y+h-base.y,n.z-base.z);
      holder.updateMatrix();
      q.object.setMatrixAt(0,holder.matrix);q.object.instanceMatrix.needsUpdate=true;
      const range=camera.position.distanceToSquared(holder.position);
      q.object.visible=range>.56&&range<45*45;
      q.shed.value=sat((after-.134)/.586);
    }
  }
  return {update,dispose(){for(const q of pool)stop(q);}};
}
