// All effects share the existing particle and strip buffers. A warning needs
// only the sow's current attack. No event or prior frame is required.
import { BOAR_HIT_RADIUS } from '../boar-charge.js';
import { ground } from '../valley.js';
import { HZ } from '../mechanics.js';
import { sat, TAU } from './forms.js';
import { ink, FLAKE, HAZE } from './particles.js';

const clay=ink(0x7b502d),foam=ink(0xe4c78a),husk=ink(0xf2ce71),mud=ink(0x503523);
const orange=ink(0xff7322),ivory=ink(0xfff1c8),edge=ink(0x482012);
const width=BOAR_HIT_RADIUS;

// A sow commits to a line. The two banks of dashes are the collision limits.
// Amber chevrons point down the lane so direction is legible without colour.
function lane(fx,w,q,tick,sparse,reduced){
  const a=q.attack;
  if(!a||!a.reach)return;
  const dx=Math.sin(a.yaw),dz=-Math.cos(a.yaw);
  const endX=a.x+dx*a.reach,endZ=a.z+dz*a.reach;
  const d=(endX-q.x)*dx+(endZ-q.z)*dz;
  if(d<.13)return;
  const t=sat((tick-q.since)/Math.max(1,a.at-q.since));
  const power=q.motion==='charge'?.98:reduced?.92:.82+.16*t;
  const steps=Math.ceil(d/(sparse?.836:.658));
  for(let i=0;i<steps;i++){
    const u=d*i/steps,v=d*(i+.782)/steps;
    const x=q.x+dx*u,z=q.z+dz*u,x1=q.x+dx*v,z1=q.z+dz*v;
    for(const s of [-1,1]){
      const o=s*width,g=s*(width-.137);
      const ax=x+dz*o,az=z-dx*o,bx=x1+dz*o,bz=z1-dx*o;
      const ay=ground(ax,az,w.seed)+.142,by=ground(bx,bz,w.seed)+.142;
      fx.strip(ax,ay,az,bx,by,bz,x1+dz*g,by,z1-dx*g,x+dz*g,ay,z-dx*g,orange,power,power*.92);
      // A dark inner edge keeps the true width readable over yellow grass.
      const h=g-s*.047;
      fx.strip(x+dz*g,ay,z-dx*g,x1+dz*g,by,z1-dx*g,x1+dz*h,by,z1-dx*h,x+dz*h,ay,z-dx*h,edge,.81);
    }
  }
  const teeth=Math.max(1,Math.round(d/1.638));
  for(let i=0;i<teeth;i++){
    const v=d*(i+.85)/teeth;
    const x=q.x+dx*v,z=q.z+dz*v;
    const y=ground(x,z,w.seed)+.151;
    const alpha=reduced||q.motion==='charge'?.92:.68+.298*sat(t*teeth-i);
    for(const s of [-1,1]){
      const ax=x+s*dz*.437-dx*.329,az=z-s*dx*.437-dz*.329;
      const ay=ground(ax,az,w.seed)+.151;
      fx.strip(x+.049*dx,y,z+.049*dz,ax+.049*dx,ay,az+.049*dz,
        ax-.219*dx,ay,az-.219*dz,x-.219*dx,y,z-.219*dz,edge,.85);
      fx.strip(x,y+.002,z,ax,ay+.002,az,ax-.158*dx,ay,az-.158*dz,x-.158*dx,y,z-.158*dz,ivory,alpha);
    }
  }
  let ax,az,ay,bx,bz;
  for(let i=0;i<=9;i++){
    const angle=a.yaw+Math.PI*(i/9-.5),u=Math.sin(angle),v=-Math.cos(angle);
    const x=endX+u*width,z=endZ+v*width,x1=x-u*.146,z1=z-v*.146;
    const y=ground(x,z,w.seed)+.13;
    if(i)fx.strip(ax,ay,az,x,y,z,x1,y,z1,bx,ay,bz,orange,power,power*.89);
    ax=x;ay=y;az=z;bx=x1;bz=z1;
  }
}

function bath(fx,w,q,t,sparse){
  const arcs=sparse?1:2;
  for(let j=0;j<arcs;j++){
    const age=(t*.613+.5*j)%1,r=.34+.687*age;
    const a=t*.841+j*Math.PI;
    let ax,ay,az,bx,bz;
    for(let i=0;i<=9;i++){
      const dx=Math.sin(a+i*.395),dz=Math.cos(a+i*.395);
      const x=q.x+dx*r,z=q.z+dz*r,x1=x-dx*.034,z1=z-dz*.034;
      const y=ground(x,z,w.seed)+.106;
      if(i)fx.strip(ax,ay,az,x,y,z,x1,y,z1,bx,ay,bz,foam,Math.sin(age*Math.PI)*.624,.042);
      ax=x;ay=y;az=z;bx=x1;bz=z1;
    }
  }
}

function barley(fx,w,q,t,sparse){
  const dx=Math.sin(q.yaw),dz=-Math.cos(q.yaw);
  const y=ground(q.x,q.z,w.seed);
  const count=sparse?3:7;
  for(let i=0;i<count;i++){
    const age=(t*1.73+i/count)%1,a=i*2.399+t*.261;
    const x=q.x+dx*(.968-.421*age)+Math.sin(a)*age;
    const z=q.z+dz*(.968-.421*age)+Math.cos(a)*age;
    const h=y+.126+4*age*(1-age)*(.712+.57*Math.sin(i*9.253)**2);
    const twist=a+age*TAU*.849,u=.087*Math.cos(twist),v=.087*Math.sin(twist);
    const c=i%3?clay:husk;
    fx.strip(x+u,h+v,z+v,x-u,h-v,z-v,x-u+.014,h-v-.021,z-v+.023,x+u+.014,h+v-.021,z+v+.023,
      c,Math.sin(age*Math.PI));
    fx.point(x+u,h+v,z+v,c,.91*(1-age),.087,FLAKE);
  }
}

export function sowEffects(fx,w,q,tick,sparse,reduced){
  if(q.motion==='warn'||q.motion==='charge')lane(fx,w,q,tick,sparse,reduced);
  if(reduced)return;
  if(q.motion==='wallow')bath(fx,w,q,tick/HZ,sparse);
  if(q.motion==='root')barley(fx,w,q,tick/HZ,sparse);
}

// Emit one small burst at the change of foot or stroke. A network frame
// spanning several simulation ticks should neither miss nor replay it.
export function scatter(fx,w,q,prior,small){
  const warn=q.motion==='warn',root=q.motion==='root',pool=q.motion==='wallow';
  if(!(warn||root||pool)||prior<0)return;
  const every=warn?9:root?6:4;
  if(Math.floor(prior/every)===Math.floor(w.tick/every))return;
  const dx=Math.sin(q.yaw),dz=-Math.cos(q.yaw),s=Math.floor(w.tick/every)%2?1:-1;
  const step=pool?.22:root?.968:.496,side=s*(pool?.38:.159);
  const x=q.x+dx*step+dz*side,z=q.z+dz*step-dx*side;
  const y=ground(x,z,w.seed)+.164;
  if(warn)fx.burst(x,y,z,foam,small?1:2,.716,HAZE);
  fx.burst(x,y,z,pool?mud:clay,small?2:5,pool?2.468:1.57,FLAKE);
}
