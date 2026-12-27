import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { hash, sat, TAU } from './forms.js';

// Mark only cloth, before the next piece of timber or masonry is added.
// Edging, dyes and stitchwork get exactly the displacement of their backing.
export function cloth(g,first,x,y,size,type) {
  const flag=type==='pennant',free=type==='standard';
  const data=new Float32Array(g.xyz.length-first);
  for(let i=first;i<g.xyz.length;i+=3){
    const u=sat((flag?g.xyz[i]-x:y-g.xyz[i+1]-.055)/size);
    const phase=flag?u*4.764:0;
    const a=i-first;
    data[a]=u*Math.cos(phase);
    data[a+1]=u*Math.sin(phase);
    data[a+2]=flag||free?0:u*.72;
  }
  const dx=flag?.016:free?.119:.039,dy=flag?.059:.021;
  const dz=flag?.185:free?.119:.047;
  const regions=g.wind??=[];
  regions.push({first,data,dx,dy,dz});
}

// Update a few contiguous ranges of the original mesh. Its shadow and colour
// passes share the same positions. The hard portions never need re-uploading.
export function breeze(mesh,g,seed) {
  if(!g.wind?.length)return null;
  const geometry=mesh.geometry,position=geometry.attributes.position;
  position.setUsage(T.DynamicDrawUsage);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.384;
  const regions=g.wind,phase=hash(seed)*TAU/4294967296;
  for(const q of regions)q.rest=position.array.slice(q.first,q.first+q.data.length);
  let last=-Infinity;
  return (time,state)=>{
    const t=state.reduced?0:time;
    if(t===last)return;
    last=t;
    const force=state.weather==='storm'?1.51:state.weather==='rain'?1.169:.883;
    const gust=(.688+.242*Math.sin(t*.815+phase)+.13*Math.cos(t*.433))*force;
    position.clearUpdateRanges();
    for(let k=0;k<regions.length;k++){
      const {first,data,rest,dx,dy,dz}=regions[k];
      const beat=phase+t*3.36+k*.815+.35*Math.sin(t*1.64);
      const wave=Math.sin(beat)*gust,lead=Math.cos(beat)*gust;
      for(let i=0;i<data.length;i+=3){
        const a=wave*data[i]-lead*data[i+1];
        const b=lead*data[i]+wave*data[i+1];
        position.array[first+i]=rest[i]+dx*a;
        position.array[first+i+1]=rest[i+1]+dy*b;
        position.array[first+i+2]=rest[i+2]+dz*(a+data[i+2]);
      }
      position.addUpdateRange(first,data.length);
    }
    position.needsUpdate=true;
  };
}
