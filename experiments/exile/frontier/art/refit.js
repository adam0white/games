// A fitting may change topology (braids, a beard, freckles). Blend the
// common skinned surface in bind space. Never pair unrelated vertices.
// A second edit samples the visible intermediate pose and pigments.
import { lerp } from './forms.js';

export function refit(old,next){
  const before=old.mesh.geometry,after=next.mesh.geometry;
  const spans=[];
  const match=(a,b)=>{
    if(a&&b&&a[1]-a[0]===b[1]-b[0])spans.push([3*a[0],3*b[0],3*(b[1]-b[0])]);
  };
  match([0,old.surface],[0,next.surface]);
  // Eyes and lids come after the nose. Marks and brows between them
  // can change the start of the second eye without changing its mesh.
  for(const side of [0,1])match(old.eyes[side],next.eyes[side]);
  if(old.p.style===next.p.style)match(old.hair,next.hair);
  const buffers=['position','normal','color'].map(key=>{
    const attr=after.attributes[key],from=attr.array.slice();
    for(const [i,j,n] of spans)from.set(before.attributes[key].array.subarray(i,i+n),j);
    return {attr,from,to:attr.array.slice()};
  });
  next.refit={elapsed:0,buffers,start:old.p.figure,end:{...next.p.figure}};
}

// Preserve the exact target attributes at the endpoint. A turn, a new
// blink or a change of camera crop can continue through the entire edit.
export function advanceFit(actor,state){
  const change=actor.refit;
  const {buffers,start,end}=change;
  change.elapsed+=Math.min(state.dt??0,.06);
  const u=state.fitting&&!state.reduced?Math.min(1,change.elapsed/.24):1;
  const amount=u*u*(3-2*u);
  for(const {attr,from,to} of buffers){
    const v=attr.array;
    if(u===1)v.set(to);
    else for(let i=0;i<v.length;i++)v[i]=lerp(from[i],to[i],amount);
    attr.needsUpdate=true;
  }
  const body=actor.p.figure;
  for(const k in end)body[k]=u===1?end[k]:lerp(start[k],end[k],amount);
  for(const s of [-1,1])actor.b['arm'+s].position.x=s*body.shoulder;
  if(u===1)actor.refit=null;
}
