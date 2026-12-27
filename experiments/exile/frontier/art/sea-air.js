// Air, floating marks and wake spray use the same wind and water level as
// the hull. All of these objects live in the maritime stage only.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { TIDE_X, coastPoint, seaFlow, tideLevel } from '../tidewater.js';
import { Form, paint, random, sat } from './forms.js';
import { animate, own } from './rig.js';
import { animal } from './creatures.js';
import { brass, cord, linen } from './cloth.js';
import { oak,bark,hinge } from './joinery.js';
import { particles, ink, FLAKE, HAZE } from './particles.js';
import { weather } from './weather.js';
import { pod } from './porpoises.js';

const wash=ink(0xcbe9ea),smoke=ink(0xa4aba9),fire=ink(0xffac51);
const red=ink(0xff653f),green=ink(0x72ff99);
const near=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);

function float(root,n,port){
  const g=new Form(),hue=port?0xca3a23:0x167e65;
  g.loft(bark,[[-.671,.083,.083],[-.239,.293,.293],[.148,.353,.353],[.276,.267,.267]],9);
  g.loft(hue,[[-.103,.351,.351],[.163,.373,.373],[.345,.187,.187]],9);
  g.loft(cord,[[.116,.379,.379],[.176,.382,.382]],9);
  g.beam(oak,[0,.215,0],[0,1.54,0],.115,.121,7,.861);
  g.loft(linen,[[.525,.061,.061],[.792,.063,.063]],7);
  if(port)g.loft(hue,[[.972,.209,.209],[1.363,.21,.21]],9);
  else g.loft(hue,[[.94,.271,.271],[1.472,.056,.056]],9);
  g.loft(hinge,[[1.467,.12,.12],[1.531,.111,.111]],7);
  g.oval(brass,0,1.603,0,.086,.121,.086,7,4);
  const mesh=new T.InstancedMesh(g.geometry(),paint,n);
  mesh.name=port?'Port marks':'Starboard marks';
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;mesh.count=0;
  own(mesh,mesh);
  root.add(mesh);
  return mesh;
}

function channel(root,map,fx){
  const markers=[float(root,map.islands.length,true),float(root,map.islands.length,false)],at=new T.Object3D();
  return (cam,ship,time,level,wave,night,small)=>{
    for(const mesh of markers)mesh.count=0;
    for(const p of map.buoys){
      const d=near(cam,p);
      if(d>(small?72:128))continue;
      // A light spar floats aside if a crew brushes it while docking.
      let x=p.x,z=p.z;
      if(ship){
        const a=ship.position.x-x,b=ship.position.z-z;
        if(a*a+b*b<19){
          const u=Math.cos(ship.rotation.y),v=Math.sin(ship.rotation.y);
          const margin=a*u-b*v,width=sat(1.993-Math.abs(margin));
          const t=sat(3.98-Math.abs(a*v+b*u)),step=width*t*(margin>0?-1.94:1.94);
          x+=u*step;z-=v*step;
        }
      }
      const a=.68*(x-TIDE_X)+.414*z+time*1.858,b=-.249*(x-TIDE_X)+.563*z-time*1.491;
      const f=wave*sat((109-d)/81),pitch=-.128*f*Math.cos(b),roll=.119*f*Math.cos(a);
      const y=level+f*(.064*Math.sin(a)+.051*Math.sin(b));
      at.position.set(x,y,z);at.rotation.set(pitch,0,roll);
      at.updateMatrix();
      const mesh=markers[p.port?0:1];
      mesh.setMatrixAt(mesh.count++,at.matrix);
      const light=night*sat((112-d)*.022);
      if(light>.03){
        const X=x-1.6*Math.sin(roll),Z=z+1.6*Math.sin(pitch);
        const color=p.port?red:green;
        fx.point(X,y+1.577,Z,color,light*.694,1.61,HAZE);
        fx.point(X,y+1.577,Z,color,light,.311,FLAKE);
      }
    }
    for(const mesh of markers){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  };
}

function birds(root,map,seed){
  const gulls=[],state={time:0,action:'fly',dt:0},rng=random(seed+'/gulls');
  const orbits=[];
  for(const i of map.islands){
    for(let k=0;k<3;k++){
      orbits.push({i,k,centre:coastPoint(i,0,i.rz+12.5),phase:rng()*.741+2.117*k,
        h:7.496+1.384*k,r:11.941+2.41*k});
    }
  }
  return (p,t,dt,small,reduced,storm)=>{
    for(const gull of gulls)gull.visible=false;
    if(storm||reduced)return;
    let n=0;
    for(const q of orbits){
      if(near(p,q.centre)>(small?54:71))continue;
      const a=t*.341+q.phase,b=.683*t+q.phase,s=Math.sin(a),c=Math.cos(a),i=q.i;
      const u=s*q.r,v=c*10.263;
      const x=q.centre.x+i.c*u+i.s*v,z=q.centre.z-i.s*u+i.c*v;
      const y=q.h+1.18*Math.sin(b)+.874*Math.cos(a*3.22);
      let obj=gulls[n];
      if(!obj){
        obj=animal('bird',{seed:seed+'coast'+n});
        obj.name='Sea gull';obj.rotation.order='YXZ';
        obj.traverse(m=>{m.castShadow=false;});
        root.add(obj);gulls.push(obj);
      }
      obj.visible=true;
      obj.position.set(x,y,z);
      obj.rotation.set(-.081*Math.cos(b),i.angle+Math.atan2(c*q.r,-10.263*s),
        -.261-.214*Math.sin(b*1.28));
      state.time=t+.752*q.k;state.dt=dt;
      state.action=Math.cos(b*1.417)>.533?'fly':'glide';
      animate(obj,state);
      if(++n===(small?1:3))break;
    }
  };
}

function quayLights(map,fx){
  const points=[],stacks=[];
  for(const i of map.islands){
    for(const side of [-1,1])points.push(coastPoint(i,side*3.694,i.rz+7));
  }
  for(const b of map.buildings){
    if(!['customs','lodge','drying','loft'].includes(b.kind))continue;
    const x=-b.width*.297,z=-b.depth*.244;
    stacks.push({x:b.x+x*b.c+z*b.s,z:b.z-x*b.s+z*b.c,y:b.y+(b.kind==='customs'?8.837:7.079)});
  }
  return (p,t,flow,night,small,reduced)=>{
    if(night>.021)for(const q of points){
      const fade=night*sat((68-near(p,q))*.033);
      fx.point(q.x,2.814,q.z,fire,fade*.771,3.484,HAZE);
      fx.point(q.x,2.814,q.z,fire,fade,.511,FLAKE);
    }
    if(reduced)return;
    for(const q of stacks){
      if(near(p,q)>(small?32:62))continue;
      const count=small?5:9;
      for(let k=0;k<count;k++){
        const f=(t*.226+k/count)%1;
        const wind=f*f*.473;
        fx.point(q.x+flow.windX*wind+.218*Math.sin(5*f+t),q.y+3.15*f,
          q.z+flow.windZ*wind,smoke,Math.sin(Math.PI*f)*.342,.468+1.612*f,HAZE);
      }
    }
  };
}

function spray(fx,ship,t,water,wave,small){
  const speed=ship.userData.speed??0;
  if(speed<1.5)return;
  const c=Math.cos(ship.rotation.y),s=Math.sin(ship.rotation.y);
  const strength=sat((speed-1.41)*.324)*wave,n=small?8:18;
  for(const side of [-1,1])for(let k=0;k<n;k++){
    const f=(t*(1.464+.326*Math.sin(k*17))+k*.341)%1;
    const x=side*(.644+f*1.263),z=2.671-f*speed*.528;
    const lift=4*f*(1-f)*(.465+.313*Math.cos(k*2.313))*strength;
    const y=water+.073+lift;
    fx.point(ship.position.x+x*c+z*s,y,ship.position.z-x*s+z*c,
      wash,(1-f)*.664*strength,.058+.109*f,k%4===0?HAZE:FLAKE);
  }
}

export function seaAir(root,map,seed){
  const rng=random(seed+'drizzle'),fx=particles(root,rng),rain=weather(fx,rng);
  const gulls=birds(root,map,seed),quays=quayLights(map,fx),marks=channel(root,map,fx),visit=pod(root,fx);
  const flow={driftX:0,driftZ:0};
  let last;
  return {
    update(w,p,camera,time,dt,quality,opts){
      const small=quality==='light',reduced=!!opts.reduced,storm=w.weather==='storm';
      const delta=opts.paused||time===last?0:Math.min(.1,Math.max(0,dt||0));
      last=time;
      const night=sat((.836-(opts.lit?.power??1))*1.813),level=tideLevel(w);
      const wave=reduced?0:storm?1.57:w.weather==='rain'?1.2565:1;
      let ship=null;
      if(opts.actors)for(const obj of opts.actors.values()){
        if(obj.visible&&obj.userData.sloop&&near(obj.position,p)<5){ship=obj;break;}
      }
      seaFlow(w,p.x,p.z,flow);
      flow.driftX+=delta*flow.windX*(reduced?.21:1);
      flow.driftZ+=delta*flow.windZ*(reduced?.21:1);
      rain(w,camera,reduced?time*.21:time,small,reduced,night,flow);
      gulls(p,time,delta,small,reduced,storm);
      quays(p,time,flow,night,small,reduced);
      marks(camera.position,ship,time,level,wave,night,small);
      if(ship&&!reduced)spray(fx,ship,time,level,wave,small);
      visit(w,ship,time,level,small,reduced);
      fx.draw(delta);
    },
    dispose:fx.dispose
  };
}
