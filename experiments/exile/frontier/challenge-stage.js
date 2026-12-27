// Course furniture belongs to the current challenge. Build just the visible
// pieces, using one instanced mesh for the entire load. The ledger owns counts.
import { Mesh, InstancedMesh, Object3D } from '../../kitchen/vendor/r187/three.module.js';
import { Form, paint, TAU, tint } from './art/forms.js';
import { oak, bark, hinge, royal, river, plank, pennant, sack } from './art/joinery.js';
import { cord, brass, linen } from './art/cloth.js';
import { PLACES, floorAt, distance } from './valley.js';
import { basketHeight, signalPlace } from './signal-places.js';

function mesh(scene,name,form,n){
  const geo=form.geometry(.91);
  const obj=n?new InstancedMesh(geo,paint,n):new Mesh(geo,paint);
  obj.name=name;
  obj.castShadow=obj.receiveShadow=true;
  scene.add(obj);
  return obj;
}
function free(obj){
  if(!obj)return;
  obj.removeFromParent();obj.geometry.dispose();
  if(obj.isInstancedMesh)obj.dispose();
}

function basket(){
  const g=new Form(),h=basketHeight;
  for(let i=0;i<3;i++){
    g.place(0,0,0,i*TAU/3,()=>{
      g.beam(oak,[.73,-.31,0],[.042,h-.29,0],.118,.109,8,.88);
      g.beam(plank,[.544,.49,0],[-.272,.605,.465],.061,.056,6);
      for(let k=0;k<3;k++){
        const y=.418+k*.056;
        g.beam(cord,[.53-k*.015,y,0],[.516-k*.015,y+.042,0],.153,.153,9);
      }
      g.beam(hinge,[.203,h-.62,0],[.525,h-.18,0],.077,.078,6);
      g.beam(bark,[-.201,h-.012,.016],[.57,h+.157,.012],.096,.116,6);
      g.beam(0x211d19,[-.326,h+.142,0],[.21,h+.18,.07],.061,.074,6);
    });
  }
  g.loft(hinge,[[h-.48,.29,.29],[h-.25,.533,.533],[h-.07,.578,.578]],12);
  g.loft(brass,[[h-.139,.599,.599],[h-.064,.607,.607]],12,null,false);
  for(let j=0;j<12;j++){
    const a=j*TAU/12,x=Math.cos(a),z=Math.sin(a);
    g.beam(hinge,[x*.526,h-.235,z*.526],[x*.64,h+.206,z*.64],.052,.047,5);
  }
  g.loft(hinge,[[h+.13,.633,.633],[h+.18,.642,.642]],12,null,false);
  pennant(g,.536,.432,.093,1.58,royal);
  return g;
}

function rack(colours){
  const g=new Form();
  for(const x of [-1.1,1.1]){
    g.beam(bark,[x,-.26,0],[x,2.84,0],.091,.091,8,.81);
    g.oval(brass,x,2.85,0,.078,.105,.078,8);
    for(let i=0;i<3;i++)g.beam(cord,[x,2.57+i*.041,0],[x,2.604+i*.041,0],.123,.123,8);
  }
  g.beam(oak,[-1.29,2.624,0],[1.29,2.624,0],.08,.087,7);
  for(const [i,c] of colours.entries()){
    const x=.677*(i-(colours.length-1)*.5);
    // A double border, folded cloth and a lozenge in a separate stitch colour.
    const pt=(u,v,z=0)=>[x+u*.292,2.625-v,Math.sin(1.65*v)*.112+Math.cos(u*5)*.026+z];
    for(let j=0;j<8;j++){
      const u=j*.25-1,b=u+.25;
      const end=t=>1.29-.326*Math.abs(t);
      g.face(tint(c,.93+.087*Math.cos(u*4)),[pt(u,0),pt(b,0),pt(b,end(b)),pt(u,end(u))]);
      for(const f of [.14,.91])g.face(linen,[pt(u,f*end(u),.009),pt(b,f*end(b),.009),
        pt(b,f*end(b)+.038,.009),pt(u,f*end(u)+.038,.009)]);
    }
    g.face(linen,[pt(0,.35,.057),pt(.53,.581,.057),pt(0,.835,.057),pt(-.53,.581,.057)]);
    g.face(c,[pt(0,.435,.083),pt(.26,.581,.083),pt(0,.743,.083),pt(-.26,.581,.083)]);
  }
  return g;
}

export function challengeStage(scene){
  const model=new Object3D(),stands=new Map();
  let bags,flags,pattern=0;
  function position(w,obj,x,z,yaw){
    obj.position.set(x,floorAt(w,x,z),z);obj.rotation.y=yaw;
  }
  function freight(w,t,actors){
    if(!bags){
      const g=new Form();
      sack(g,0,0,0,1,0xc89557,false,river);
      bags=mesh(scene,'Bell Ferry · seed grain',g,22);
      bags.instanceMatrix.setUsage(35048);
    }
    bags.count=0;
    function place(parent,x,y,z,yaw,s){
      model.position.set(x,y,z);model.rotation.set(0,yaw,0);model.scale.setScalar(s);model.updateMatrix();
      if(parent)model.matrix.premultiply(parent.matrixWorld);
      bags.setMatrixAt(bags.count++,model.matrix);
    }
    function pile(x,z,n){
      const y=floorAt(w,x,z);
      for(let i=0;i<n;i++){
        const j=i%5,s=Math.floor(i/5)%2,k=Math.floor(i/10);
        place(null,x+.517*(j-2)+.098*(k%2),y+.565*k,z+s*.523,.87*i,.842);
      }
    }
    let waiting=t.need-t.saved;
    for(const id of t.members){
      const n=t.carrying[id],horse=actors.get('horse'+id);
      waiting-=n;
      if(!n||!w.players[id].mounted||!horse?.visible)continue;
      horse.updateWorldMatrix(true,false);
      for(let i=0;i<n;i++)place(horse,i===2?0:i===0?-.394:.394,i===2?1.362:1.01,i===2?-.682:-.518,i*.5,.663);
    }
    pile(-14.42,-1.6,waiting);pile(-34.45,19.54,t.saved);
    bags.visible=bags.count>0;
    bags.instanceMatrix.needsUpdate=true;
    bags.computeBoundingSphere();
  }
  function update(w,p,actors){
    const t=w.trial;
    if(t?.id==='ferry')freight(w,t,actors);
    else if(bags)bags.visible=false;
    for(const o of stands.values())o.visible=false;
    if(t?.id==='relay')for(let i=0;i<=t.step&&i<t.route.length;i++){
      const id=t.route[i],at=signalPlace(w,id);
      if(distance(p,at)>108)continue;
      let o=stands.get(id);
      if(!o){
        o=mesh(scene,'Signal fire · '+PLACES[id].name,basket());
        position(w,o,at.x,at.z,i*1.618);
        stands.set(id,o);
      }
      o.visible=true;
    }
    const close=distance(p,PLACES.camp)<78;
    if(flags)flags.visible=close;
    if(!close)return;
    const r=p.records;
    const earned=(r.ferry?.pennant?1:0)+(r.relay?.pennant?2:0)+(r.raid?.pennant?4:0);
    if(earned===pattern)return;
    pattern=earned;
    free(flags);flags=null;
    if(earned){
      flags=mesh(scene,'Greywood · family pennants',rack([0x27557d,0xd29429,royal].filter((c,i)=>earned&(1<<i))));
      position(w,flags,-35.18,18.44,-.09);
    }
  }
  return {update,dispose(){
    for(const o of stands.values())free(o);
    stands.clear();free(bags);free(flags);
  }};
}
