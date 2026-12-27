import { Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { geography, waterLevel } from '../valley.js';
import { HZ } from '../mechanics.js';
import { sat, lerp } from './forms.js';
import { motion } from './rig.js';
import { contactTime } from './swing.js';
import { ink, FLAKE } from './particles.js';

const thread=ink(0xfce7bd),cork=ink(0xd3491e),fibre=ink(0xffefcd);
const start=new Vector3(),end=new Vector3();

// Sample a joint before rendering. Do not force world-matrix updates on the
// whole scene or read the previous frame's skeleton texture.
function point(v,node,x,y,z) {
  v.set(x,y,z);
  for(let part=node;part;part=part.parent)v.multiply(part.scale).applyQuaternion(part.quaternion).add(part.position);
  return v;
}
export { point as jointPoint };

// The outside face of the brass boss in buckler(), relative to the hand.
export function shieldBoss(out,obj){
  const actor=motion(obj);
  if(!actor?.p?.shield||!actor.b.shield)return false;
  point(out,actor.b.shield,.261,.199,-.016);
  return true;
}

const swipes=new WeakMap();
const capacity=6;
function bladeEnd(actor,tool) {
  const weapon=tool.weapon;
  if(weapon==='none'||weapon==='bow')return false;
  if(weapon==='spear') {
    point(end,actor.b.weapon,0,1.654,0);
    point(start,actor.b.weapon,.038,1.378,0);
  }else{
    const curved=tool.variant==='sabre';
    const length=weapon==='dagger'?.44:weapon==='axe'?.669:
      weapon!=='sword'?.856:tool.variant==='longsword'?1.196:curved?1.124:1.03;
    const lift=weapon==='axe'?-.187:curved?.191:0;
    point(end,actor.b.weapon,0,lift,length);
    point(start,actor.b.weapon,0,lift*.52,length*.767);
  }
  return true;
}

// Return false for renderers without actor handles. The caller can still
// display a general sweep in replays and during a scene transition.
export function swordTrail(fx,obj,q,tick,color) {
  const actor=motion(obj);
  if(!actor?.p)return false;
  const phase=contactTime((tick-q.since)/Math.max(1,q.until-q.since),q.contactPhase??.4);
  if(!q.returning&&phase<.234||phase>.866||!bladeEnd(actor,actor.p))return true;
  let trail=swipes.get(actor);
  if(!trail){
    trail={rows:Array.from({length:capacity},()=>({a:new Vector3(),b:new Vector3(),t:0}))};
    swipes.set(actor,trail);
  }
  // The first stroke ends at contact. The next intent starts there, so
  // preserve the tip samples through the follow-through into the low guard.
  if(trail.stroke!==q.since&&!(q.returning&&trail.paired)||trail.tick>tick||tick-trail.tick>4) {
    trail.count=0;trail.head=-1;trail.tick=-1;
  }
  trail.stroke=q.since;trail.paired=q.paired;
  if(trail.tick!==Math.floor(tick)){
    trail.tick=Math.floor(tick);
    trail.head=(trail.head+1)%capacity;
    trail.count=Math.min(capacity,trail.count+1);
    const row=trail.rows[trail.head];
    row.a.copy(start);row.b.copy(end);row.t=tick;
  }
  const strength=Math.max(q.returning?sat(1-phase/.183):0,sat((phase-.244)*5.3)*sat((.866-phase)*5.4));
  let prev=trail.rows[trail.head];
  for(let j=1;j<trail.count;j++){
    const next=trail.rows[(capacity+trail.head-j)%capacity];
    const fade=sat(1-(tick-next.t)/(HZ*.206));
    if(!fade)break;
    const a=prev.a,b=prev.b,c=next.b,d=next.a;
    fx.strip(b.x,b.y,b.z,c.x,c.y,c.z,d.x,d.y,d.z,a.x,a.y,a.z,color,.634*strength*fade,.028*strength*fade);
    prev=next;
  }
  return true;
}

export function fishingLine(fx,w,q,actor,camera,tick) {
  if(!q.work||q.motion!=='fish')return;
  const line=motion(actor)?.b?.line;
  const node=geography(w.seed).nodes[q.work.key];
  if(!line||node?.kind!=='fish')return;
  const at=point(start,line,0,0,2.104);
  const cast=sat((tick-q.since)/(HZ*.32));
  const dip=sat((tick-q.work.nibble)/2);
  const pull=1-Math.abs(dip*2-1);
  const x=lerp(at.x,node.x,cast), z=lerp(at.z,node.z,cast);
  const y=lerp(at.y,waterLevel(w)+.084+.025*Math.sin(tick*.39)-pull*.113,cast)+.44*Math.sin(Math.PI*cast);
  const h=.097-pull*.091;
  const right=camera.matrixWorld.elements;
  const rx=right[0],rz=right[2];
  const slack=.162-.155*dip;
  let px=at.x,py=at.y,pz=at.z;
  const width=.007;
  for(let i=1;i<=6;i++) {
    const t=i/6,xx=lerp(at.x,x,t),zz=lerp(at.z,z,t);
    const yy=lerp(at.y,y,t)-slack*4*t*(1-t);
    fx.strip(px-rx*width,py,pz-rz*width,px+rx*width,py,pz+rz*width,
      xx+rx*width,yy,zz+rz*width,xx-rx*width,yy,zz-rz*width,thread,.781);
    px=xx;py=yy;pz=zz;
  }
  fx.point(x,y+h,z,cork,.99,.153,FLAKE);
  fx.point(x,y+h-.066,z,fibre,.97,.146,FLAKE);
}

const vapour=ink(0xd4e3e5);
export function coldBreath(fx,obj,t) {
  if(!obj?.visible)return;
  const data=motion(obj);
  if(!data?.b?.head)return;
  const horse=data.kind==='horse',offset=horse?data.offset:data.p?.phaseOffset||0;
  const span=horse?2.863:3.711,q=(t+offset)%span;
  if(q>1.031)return;
  const head=data.b.head;
  point(start,head,0,horse?-.192:.036,horse?.428:.106);
  point(end,head,0,horse?-.321:.033,horse?.661:.304);
  end.sub(start).normalize();
  const basis=head.matrixWorld.elements;
  for(let i=0;i<4;i++){
    // Split the horse's exhalation between its two nostrils while keeping
    // the same particle budget as one human breath.
    const f=(q-(horse?(i>>1)*.206:i*.086))/.768;
    if(f<0||f>1)continue;
    const side=horse?(i%2?1:-1)*(.086+.077*f):0;
    const reach=(horse?.629:.417)*f;
    const alpha=Math.sin(f*Math.PI)*.278;
    fx.point(start.x+end.x*reach+basis[0]*side+f*f*.251,start.y+end.y*reach+basis[1]*side+f*f*.198,
      start.z+end.z*reach+basis[2]*side,vapour,alpha,.081+(horse?.458:.344)*f);
  }
}
