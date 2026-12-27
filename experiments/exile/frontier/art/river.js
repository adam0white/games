// The night run follows real shoals. Landing a fish clears that reach until
// the population recovers. Both the trout and their wakes use the same clock.
import { HZ, light, nightRun, RUN_LIGHT } from '../mechanics.js';
import { OFFSETS, geography, riverX, riverWidth, waterLevel } from '../valley.js';
import { plan, height, inside } from '../interior.js';
import { random, sat, TAU } from './forms.js';
import { ink, FLAKE, SPARK } from './particles.js';

const turquoise=ink(0x75ded0),phosphor=ink(0x94f3ff),pollen=ink(0xffe48e),flame=ink(0xffbd5d);
const fade=(x,r)=>sat(1-x/r);
const frac=t=>t-Math.floor(t);

// One fishing bird per valley. Carry the actual bill contact into the water
// batch without sending a cosmetic event to the authority or a replay.
const strikes=new WeakMap();
export function billStrike(scene) {
  if(!strikes.has(scene))strikes.set(scene,{time:-1,x:0,z:0,age:0});
  return strikes.get(scene);
}

function eddy(fx,q,x,y,z,alpha,t,small) {
  // Pairs of fireflies climb and descend above the still water. Their
  // reflections sit on the flood surface, well clear of the fishing float.
  const n=small?7:16;
  for(let i=0;i<n;i++){
    const a=i*2.398+t*.793,v=frac(i*.618+t*.078+q.angle);
    const r=.48+.637*Math.sin(v*Math.PI);
    const u=x+Math.cos(a)*r+.216*Math.sin(v*7.17),w=z+Math.sin(a)*r;
    const h=y+.153+v*1.941;
    const opacity=alpha*Math.sin(v*Math.PI)*(.614+.36*Math.cos(1.871*t+3.53*i));
    const c=i%3?pollen:turquoise;
    fx.point(u,h,w,c,opacity,.084,SPARK);
    fx.point(u,h,w,c,opacity*.423,.284);
    if(!small&&i%2===0)fx.point(u,y+.036,w,c,opacity*.338,.196);
  }
}

function wake(fx,x,y,z,dx,alpha,turn,leap,small) {
  const size=leap>0?.042:.094;
  const steps=small?4:7;
  let sx=x,sz=z,sr=size;
  for(let i=0;i<steps;i++) {
    const f=(i+1)/steps;
    const x1=x-dx*f+.057*Math.sin(turn-3.626*f),z1=z+f*.894;
    const r=size*(1-f*.91);
    fx.strip(sx-sr,y,sz,sx+sr,y,sz,x1+r,y,z1,x1-r,y,z1,turquoise,.446*alpha*(1-f),.15*alpha*(1-f));
    if(i%2===0)fx.point(x1+.148*Math.sin(turn+i),y+.029,z1,phosphor,alpha*(1-f),.08,SPARK);
    sx=x1;sz=z1;sr=r;
  }
  const shine=y+Math.max(.021,leap-.107);
  fx.point(x,shine,z,turquoise,.523*alpha,.493);
  if(leap>.076) {
    fx.point(x,shine,z,phosphor,.814*alpha,.109,SPARK);
    for(let i=0;i<4;i++)fx.point(x+.16*Math.sin(turn+i),y+.087+leap*.46*Math.abs(Math.cos(i)),z+.073*i,phosphor,.71*alpha,.047,FLAKE);
  }
}

export function riverVisit(seed) {
  const pools=geography(seed).nodes.filter(q=>q.kind==='fish');
  let last=-1,between=0;
  return (w,p,dt,small,reduced,fx,show)=>{
    if(reduced||!nightRun(w))return;
    between=last===w.tick?Math.min(.94,between+dt*HZ):0;
    last=w.tick;
    const t=(w.tick+between)/HZ;
    let shoal,dist=(small?17:25)**2;
    for(const q of pools){
      if(w.regrow[q.key]>w.tick||p.work?.key===q.key)continue;
      const d=(q.x-p.x)**2+(q.z-p.z)**2;
      if(d<dist){dist=d;shoal=q;}
    }
    if(!shoal)return;
    const q=shoal,level=waterLevel(w);
    const alpha=sat((RUN_LIGHT-light(w))*4.86)*sat(((small?17:25)-Math.sqrt(dist))*.34);
    const side=Math.sign(q.x-riverX(q.z,seed))||1;
    if(fx)eddy(fx,q,q.x-side*.289,level,q.z+1.864,alpha,t,small);
    let count=0;
    for(let i=0;i<(small?3:6);i++){
      const age=frac((t+q.angle-i*.557)/9.844);
      if(age>.729)continue;
      const z=q.z+5.291-age*14.106;
      const turn=t*4.819+i*2.67;
      const lane=1.637+i%3*.673+.16*Math.sin(turn*.641);
      const x=riverX(z,seed)+side*(riverWidth(z,seed)-lane);
      const x1=riverX(z-.341,seed)+side*(riverWidth(z-.341,seed)-lane);
      const dx=(x1-x)/.341;
      const jump=(age-.346-.025*(i%2))/.083;
      const lift=jump>=0&&jump<1?4*jump*(1-jump)*(.476+.273*(i%2)):0;
      if(fx)wake(fx,x,level+.047,z,dx,alpha*sat(age*9.72)*sat((.729-age)*9),turn,lift,small);
      if(show&&lift>.041){
        // Only the part of the leap above the water needs a mesh.
        show('fish',4+count++,x,level+lift-.087,z,Math.atan2(dx,-1),1.787*(jump-.5),
          .471*Math.sin(jump*TAU),'swim',t,3.2);
      }
    }
  };
}

function colony(seed,site) {
  const p=plan(seed,site),r=random(seed+'-'+site+'-cave');
  const lights=[];
  const gallery=p.rooms.find(q=>q.id==='gallery'),basin=p.rooms.find(q=>q.id==='basin');
  const rest=p.stations.find(s=>s.id==='rest');
  function hang(x,z) {
    if(!inside(p,x,z,.103))return;
    const y=height(p,x,z);
    lights.push({x:x+OFFSETS[site],z,y:y+1.234+r()*1.428,phase:r()*TAU});
  }
  // The calcium-rich seep runs through the gallery to the glass seam. The
  // position of the seep follows the generated passage, including its bends.
  const start=p.paths.findIndex(s=>s.x===gallery.x&&s.z===gallery.z);
  if(start>=0)for(let i=start;i<=start+1&&i<p.paths.length;i++){
    const a=p.paths[i],length=Math.sqrt(1/a.inverse);
    for(let k=0;k<7;k++){
      const t=(k+.5)/7;
      const d=(k%3?1:-1)*(a.r-.369);
      hang(a.x+a.dx*t+d*a.dz/length,a.z+a.dz*t-d*a.dx/length);
    }
    if(Math.hypot(a.x+a.dx-basin.x,a.z+a.dz-basin.z)<.01)break;
  }
  for(let i=0;i<13;i++){
    const a=TAU*i/13,d=basin.w-.518;
    hang(basin.x+Math.cos(a)*d,basin.z+Math.sin(a)*d);
  }
  const x=rest.atX+.657*Math.cos(rest.yaw),z=rest.atZ-.657*Math.sin(rest.yaw);
  return {lights,x:x+OFFSETS[site],z,y:height(p,x,z)+.726};
}

export function seep(seed) {
  const sites=new Map();
  return (fx,w,p,site,t,small,reduced)=>{
    if(site==='inn')return;
    let cavern=sites.get(site);
    if(!cavern){cavern=colony(seed,site);sites.set(site,cavern);}
    if(reduced)t=0;
    const {x,y,z,lights}=cavern;
    if((x-p.x)**2+(z-p.z)**2<12**2){
      fx.point(x,y,z,flame,.411,1.38);
      if(!reduced)for(let i=0;i<6;i++){
        const v=frac(.813*t+i*.618);
        fx.point(x+.128*Math.sin(i+t),y+.718*v,z+.135*Math.cos(i*3+t),flame,.763*(1-v),.044,SPARK);
      }
    }
    const active=!(w.halls?.[site]?.returns?.crystal>w.day);
    for(const q of lights){
      const d=(p.x-q.x)**2+(p.z-q.z)**2;
      if(d>(small?12:19)**2)continue;
      const alpha=(active?.751:.312)*fade(d,(small?12:19)**2);
      const f=t*1.1+q.phase;
      const pulse=alpha*(.774+.223*Math.cos(f));
      fx.point(q.x,q.y,q.z,turquoise,pulse*.679,.747);
      for(let i=0;i<(small?3:7);i++){
        const h=(i-3)*.069;
        const x=q.x+.081*Math.sin(i+q.phase)+.029*Math.sin(f);
        const z=q.z+.073*Math.cos(i*3+q.phase);
        fx.point(x,q.y+h,z,i%3?turquoise:phosphor,pulse,.052+.024*Math.cos(f+i),SPARK);
      }
    }
  };
}
