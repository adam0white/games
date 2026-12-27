// A material map of the valley in world coordinates. R stores distance
// to the nearest surveyed road. G is ground contact, B is the canopy,
// A is the footprint of raised structures. Only the latter three can
// change with a harvest or construction. The map has no collision role.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { PATHS, BUILDINGS, activeBuildings, present, clamp, ramp, geography } from '../valley.js';
import { oakAge, jaySites } from '../nature-jays.js';

const N=512,STEP=.75,SIDE=N*STEP,HALF=SIDE*.5,MAX=4.8;
const centre=k=>(k+.5)*STEP-HALF;
const pixel=v=>clamp(Math.floor((v+HALF)/STEP),0,N-1);
const location=(i,j)=>(i+j*N)*4;

function roads(bytes){
  for(let k=0;k<bytes.length;k+=4)bytes[k]=255;
  for(const path of PATHS)for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z;
    const inv=1/(dx*dx+dz*dz||1);
    const x0=pixel(Math.min(a.x,b.x)-MAX),x1=pixel(Math.max(a.x,b.x)+MAX);
    const z0=pixel(Math.min(a.z,b.z)-MAX),z1=pixel(Math.max(a.z,b.z)+MAX);
    for(let j=z0;j<=z1;j++)for(let k=x0;k<=x1;k++){
      const x=centre(k)-a.x,z=centre(j)-a.z,t=clamp((x*dx+z*dz)*inv,0,1);
      const d=Math.sqrt((x-dx*t)**2+(z-dz*t)**2);
      const p=location(k,j);
      bytes[p]=Math.min(bytes[p],Math.round(d*255/MAX));
    }
  }
}

function roof(bytes,b){
  if(b.kind==='boat'||b.kind==='bridge'||b.kind==='field'||b.kind==='fold'||b.kind==='ark')return;
  const radius=(b.depth+b.width)*.5+2.1;
  const c=Math.cos(b.angle),s=Math.sin(b.angle);
  const left=pixel(b.x-radius),right=pixel(b.x+radius);
  const top=pixel(b.z-radius),bottom=pixel(b.z+radius);
  const size=Math.min(1,b.width*b.depth*.74);
  const cover=b.passable?0:ramp(.8,3.2,b.height)*size;
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const dx=centre(i)-b.x,dz=centre(j)-b.z;
    const u=Math.abs(dx*c-dz*s)-.5*b.width;
    const v=Math.abs(dx*s+dz*c)-.5*b.depth;
    const d=Math.max(u,v),k=location(i,j);
    const edge=1-ramp(-.3,1.42,d);
    bytes[k+1]=Math.max(bytes[k+1],size*edge*245);
    bytes[k+3]=Math.max(bytes[k+3],cover*255*(1-ramp(-.46,.99,d)));
  }
}

function shade(bytes,x,z,r,crown,fallen=false){
  const left=pixel(x-r),right=pixel(x+r),top=pixel(z-r),bottom=pixel(z+r);
  const trunk=crown?.246:1;
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const dx=(centre(i)-x)/r,dz=(centre(j)-z)/r;
    const d=Math.sqrt(dx*dx+dz*dz);
    if(d>1)continue;
    const k=location(i,j);
    bytes[k+1]=Math.max(bytes[k+1],(1-ramp(0,trunk,d))*237+(1-ramp(.1,.92,d))*17);
    if(crown&&!fallen)bytes[k+2]=Math.max(bytes[k+2],254*(1-ramp(.34,1,d)));
  }
}

export function terrainMap(seed){
  const bytes=new Uint8Array(N*N*4);
  const texture=new T.DataTexture(bytes,N,N);
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  roads(bytes);
  const nodes=geography(seed).nodes.filter(n=>n.kind==='wood'||n.kind==='iron'||n.kind==='stone');
  const constructed=BUILDINGS.filter(b=>b.build);
  const out=new Uint8Array(nodes.length);
  let plots,build=-1,seq=-1,tick=-1,reset=0,day=-1;
  function update(w){
    const structures=activeBuildings(w);
    let code=0;
    for(let i=0;i<constructed.length;i++)if(present(w,constructed[i]))code|=1<<i;
    let changed=structures!==plots||build!==code||day!==w.day;
    if(changed||w.seq!==seq||w.tick>=reset||tick>w.tick){
      reset=Infinity;seq=w.seq;
      for(let i=0;i<nodes.length;i++){
        const back=w.regrow[nodes[i].key]||0,felled=Number(back>w.tick);
        if(felled)reset=Math.min(reset,back);
        if(felled!==out[i]){changed=true;out[i]=felled;}
      }
    }
    tick=w.tick;
    if(!changed)return;
    build=code;day=w.day;plots=structures;
    for(let k=1;k<bytes.length;k+=4)bytes[k]=bytes[k+1]=bytes[k+2]=0;
    for(const b of structures)if(present(w,b))roof(bytes,b);
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i],tree=n.kind==='wood';
      if(!tree&&out[i])continue;
      const scale=tree?n.z< -78||n.y>19||n.variant>=3?2.68:3.77:1.27;
      shade(bytes,n.x,n.z,n.scale*scale,tree,!!out[i]);
    }
    for(const site of jaySites()){
      shade(bytes,site.x,site.z,4.6,true);
      const beds=w.orchard?.[site.id]?.beds;
      if(!beds)continue;
      for(let i=0;i<3;i++)if(beds[i]){
        const age=oakAge(w,beds[i]),q=site.plots[i];
        if(age>=2)shade(bytes,q.x,q.z,1.67,true);
      }
    }
    texture.needsUpdate=true;
  }
  // Match bilinear sampling on the GPU. Sampling distance rather than a
  // binary road mask preserves a narrow pair of ruts in a coarse map.
  function lane(x,z){
    const a=clamp((x+HALF)/STEP-.5,0,N-1.001),b=clamp((z+HALF)/STEP-.5,0,N-1.001);
    const i=Math.floor(a),j=Math.floor(b),k=location(i,j),t=a-i,u=b-j;
    const p=bytes[k]*(1-t)+bytes[k+4]*t;
    const q=bytes[k+N*4]*(1-t)+bytes[k+N*4+4]*t;
    return ((1-u)*p+u*q)*MAX/255;
  }
  return {texture,lane,update,span:SIDE,reach:MAX};
}
