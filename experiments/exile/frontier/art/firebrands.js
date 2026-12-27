// One instanced draw, created at the first throw. The hand, the tumbling
// club and its burning end use the same grip as origin. Old positions of
// the wick come from the discrete flight equation, even after reconnect.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { HZ } from '../mechanics.js';
import { brandArc } from '../defence.js';
import { GRAIN_CART, floorAt } from '../valley.js';
import { ink, SPARK, HAZE, FIRE, FLAKE } from './particles.js';
import { Form, paint, sat, TAU } from './forms.js';
import { motion } from './rig.js';
import { RELEASE_PITCH } from './swing.js';
import { jointPoint, shieldBoss } from './traces.js';

const ash=ink(0x62473b),smoke=ink(0x9baeb0),ember=ink(0xff7828),hot=ink(0xffd76b);
const heat=ink(0xe7350b),pale=ink(0xffedd2),cold=ink(0x90f9ff);
const gravity=9.8/(HZ*HZ),radius=.278;
const origin=new T.Vector3(),head=new T.Vector3();
const flightY=(s,f)=>s.y+f*s.dy-.5*gravity*f*(f-1);

function torch(){
  const g=new Form();
  g.beam(0x7d482a,[0,0,-.237],[0,0,.348],.061,.062,8,.72);
  g.beam(0x483533,[0,0,-.23],[0,0,-.113],.079,.078,8,.86);
  g.beam(0xd6a557,[0,0,-.247],[0,0,-.227],.083,.083,8);
  // Split hazel, a linen binding, and the blackened wire basket.
  for(const z of [-.073,-.049,.045,.071,.093])
    g.beam(0xaa7c45,[0,0,z],[0,0,z+.019],.068,.067,7);
  g.beam(0x3d3027,[0,0,.105],[0,0,.178],.082,.077,8,.69);
  g.beam(0x4b2720,[0,0,.165],[0,0,.224],.06,.063,8,2.37);
  g.beam(0xb34823,[0,0,.223],[0,0,.35],.144,.144,8,.911);
  for(const z of [.211,.278,.334])
    g.beam(0x383136,[0,0,z],[0,0,z+.019],.161,.161,8);
  for(let k=0;k<6;k++){
    const a=k*TAU/6,x=.066*Math.sin(a),y=.066*Math.cos(a);
    g.beam(0x222127,[.39*x,.39*y,.153],[x,y,.34],.017,.019,5);
    g.beam(k%2?0xff8128:0xe74213,[.62*x,.64*y,.335],[.91*x,.84*y,.38+.016*(k%3)],.059,.057,5,.74);
  }
  const mesh=new T.InstancedMesh(g.geometry(2),paint,24);
  mesh.name='Exile · firebrands';mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
}

function flame(fx,x,y,z,t,sparse,reduced){
  const pulse=reduced?0:Math.sin(t*1.063);
  fx.point(x,y,z,ember,.51,.837,HAZE);
  fx.point(x,y+.096,z,heat,.961,.61+.083*pulse,FIRE);
  fx.point(x,y+.035,z,pale,.94,.191,SPARK);
  if(reduced)return;
  for(let k=0;k<(sparse?2:5);k++){
    const a=2.37*k+.156*t,f=(.061*t+.319*k)%1;
    const u=x+.089*Math.sin(a)+.15*f,v=z+.072*Math.cos(a);
    fx.point(u,y+.16+.42*f,v,k%2?hot:ember,.96*(1-f),.048+.022*f,SPARK);
    if(!sparse&&k%2)fx.point(u,y+.115+.059*Math.sin(a),v,ember,.814,.29,FIRE);
  }
}

// The dashed path shows where the projectile will be, including the
// downward curve over the cart. It ends early to keep the target clear.
function lead(fx,q,u,sparse,reduced){
  const count=sparse?6:10,total=q.until-q.born;
  for(let k=0;k<count;k++){
    const f=(k+(reduced?.5:(u*2.36)%1))/count;
    const t=total*(.091+.776*f);
    fx.point(q.x+q.dx*t,flightY(q,t),q.z+q.dz*t,k%3?hot:pale,
      .41+.44*u,k%3?.092:.132,FLAKE);
  }
}

function trail(fx,q,between,age,sparse,reduced){
  const span=Math.min(age,reduced?2.1:sparse?5.3:7.76);
  if(span<.011)return;
  const norm=Math.hypot(q.dx,q.dz)||1,dx=q.dx/norm,dz=q.dz/norm,n=reduced?3:sparse?7:12;
  let a,b,c,d,e,f;
  for(let i=0;i<=n;i++){
    const u=i/n,t=between-u*span,pitch=RELEASE_PITCH+(age-u*span)*.571;
    const ahead=radius*Math.cos(pitch),rise=-radius*Math.sin(pitch);
    const x=q.x+q.dx*t+dx*ahead,y=flightY(q,t)+rise+.34*u*u,z=q.z+q.dz*t+dz*ahead;
    const size=.084-.061*u,rx=dz*size,rz=-dx*size;
    const fade=1-u;
    if(i)fx.strip(a,b,c,x+rx,y,z+rz,x-rx,y,z-rz,d,e,f,u>.48?heat:hot,.67*fade,.14*fade);
    a=x+rx;b=y;c=z+rz;d=x-rx;e=y;f=z-rz;
    if(reduced||!i)continue;
    fx.point(x,y,z,u>.56?ash:heat,.711*fade,.234+.166*u,HAZE);
    if(!sparse||i%2===1)fx.point(x+rx,y+.084,z+rz,u>.39?ember:pale,.81*fade,.115*fade,SPARK);
  }
}

export function firebrands(scene,fx){
  const aim=new WeakMap(),model=new T.Object3D();
  let batch=null,count=0;
  function show(x,y,z,yaw,pitch,t,sparse,reduced){
    if(!batch){batch=torch();scene.add(batch);}
    if(count<batch.instanceMatrix.count){
      model.position.set(x,y,z);
      model.rotation.set(pitch,yaw,0,'YXZ');
      model.updateMatrix();
      batch.setMatrixAt(count++,model.matrix);
    }
    const u=radius*Math.cos(pitch);
    flame(fx,x+u*Math.sin(yaw),y-radius*Math.sin(pitch),z+u*Math.cos(yaw),t,sparse,reduced);
  }
  function held(w,q,obj,tick,sparse,reduced){
    const u=sat((tick-q.since)/Math.max(1,q.attack.at-q.since));
    const joint=motion(obj)?.b?.brand;
    if(joint?.scale.x){
      jointPoint(origin,joint,0,0,0);
      jointPoint(head,joint,0,0,1).sub(origin).normalize();
      show(origin.x,origin.y,origin.z,Math.atan2(head.x,head.z),-Math.asin(head.y),tick,sparse,reduced);
    }else{
      const yaw=q.attack.yaw;
      show(q.x+.376*Math.cos(yaw),floorAt(w,q.x,q.z)+1.364+.36*u,
        q.z+.376*Math.sin(yaw),Math.PI-yaw,-1.74,tick,sparse,reduced);
    }
    let line=aim.get(q.attack);
    if(!line){line=brandArc(w,q);aim.set(q.attack,line);}
    lead(fx,line,u,sparse,reduced);
  }
  function thrown(q,tick,between,sparse,reduced){
    // The room can step a new shot on the release tick. Its displacement
    // along the known line resolves that one-tick ambiguity without history.
    const vv=q.dx*q.dx+q.dz*q.dz;
    const remaining=((GRAIN_CART.x-q.x)*q.dx+(GRAIN_CART.z-q.z)*q.dz)/(vv||1);
    const age=Number.isFinite(q.until-q.born)&&vv?
      Math.max(0,q.until-q.born-remaining+between):Math.max(0,tick-(q.born??tick-3));
    const yaw=Math.atan2(q.dx,q.dz);
    show(q.x+q.dx*between,flightY(q,between),q.z+q.dz*between,yaw,
      RELEASE_PITCH+age*.571,tick,sparse,reduced);
    trail(fx,q,between,age,sparse,reduced);
  }
  function draw(){
    if(!batch)return;
    batch.visible=count>0;batch.count=count;
    if(count){
      batch.instanceMatrix.clearUpdateRanges();
      batch.instanceMatrix.addUpdateRange(0,count*16);
      batch.instanceMatrix.needsUpdate=true;
    }
    count=0;
  }
  return {held,thrown,draw,dispose(){
    if(batch){batch.geometry.dispose();batch.dispose();batch.removeFromParent();batch=null;}
  }};
}

// Steam spreads out from the boss. Hot particles fall down the outer face
// and the bright spray stops after one burst, even while guard stays held.
export function quenched(fx,w,event,obj,sparse,reduced){
  const p=w.players[event.actor],yaw=p?.yaw??0;
  const dx=Math.sin(yaw),dz=-Math.cos(yaw);
  if(!p?.block||!shieldBoss(origin,obj)){
    origin.set(event.x+.659*dx,floorAt(w,event.x,event.z)+1.31,event.z+.659*dz);
  }
  const {x,y,z}=origin;
  fx.spawn(x,y,z,0,0,0,0,cold,reduced?.59:.98,.37,.614,.247,HAZE);
  if(reduced)return;
  fx.burst(x,y,z,pale,sparse?5:11,2.34);
  const n=sparse?7:17;
  for(let i=0;i<n;i++){
    const a=i*2.399,s=1.48+.32*(i%4),side=Math.sin(a)*s;
    const vx=dz*side+dx*.617,vz=-dx*side+dz*.617;
    fx.spawn(x,y,z,vx,Math.cos(a)*s+.59,vz,9.8,i%2?ember:hot,.984,.106,-.064,.362+.045*(i%4),SPARK);
    if(i%3===0)fx.spawn(x,y,z,vx*.194,.74+.139*side,vz*.153,.248,smoke,.449,.276,.53,.787,HAZE);
  }
}
