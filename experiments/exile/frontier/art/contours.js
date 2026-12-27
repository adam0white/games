// Reuse one draw and the exact terrain vertices. Each rectangle gets its
// own height bounds. A rectangle entering the lens is submitted before
// the first visible triangle, with an extra two metres on the way out.
import { Frustum, Matrix4 } from '../../../kitchen/vendor/r187/three.module.js';

function patch(positions,x0,z0,cells,size){
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,n=Infinity,f=-Infinity;
  const x1=x0+size,z1=z0+size;
  for(let i=z0;i<=z1;i++)for(let j=x0;j<=x1;j++){
    const k=i*(cells+1)+j;
    const x=positions.getX(k),y=positions.getY(k),z=positions.getZ(k);
    if(x<l)l=x;if(x>r)r=x;
    if(y<b)b=y;if(y>t)t=y;
    if(z<n)n=z;if(z>f)f=z;
  }
  return {x0,x1,z0,z1,l,r,b,t,n,f,slot:-1};
}

function seen(q,view,planes,haze){
  const margin=q.slot>=0?2.7:.58;
  // FogExp2 uses depth along the eye axis. A radial cutoff would expose
  // the edge of a tile at the sides of a wide or shifted lens.
  const x=view[2],y=view[6],z=view[10];
  const closest=-(x*(x>0?q.r:q.l)+y*(y>0?q.t:q.b)+z*(z>0?q.f:q.n)+view[14]);
  if(closest>haze+margin)return false;
  for(let j=0;j<6;j++){
    const p=planes[j],a=p.normal;
    const d=a.x*(a.x>0?q.r:q.l)+a.y*(a.y>0?q.t:q.b)+a.z*(a.z>0?q.f:q.n)+p.constant;
    if(d< -margin)return false;
  }
  return true;
}

export function groundTiles(geo,cells){
  const lens=new Frustum(),pv=new Matrix4(),tiles=[],active=[];
  // Equal-sized slots allow removal by swapping the last visible rectangle
  // into a vacated space. A panning camera then uploads only the changed
  // spans of a single draw, instead of sending the entire valley again.
  let size=Math.min(16,cells);
  while(cells%size)size--;
  const block=size*size*6,index=geo.index,ids=index.array;
  function insert(q){
    q.slot=active.length;
    active.push(q);
    let at=q.slot*block;
    for(let i=q.z0;i<q.z1;i++){
      let a=i*(cells+1)+q.x0,b=a+cells+1;
      for(let j=q.x0;j<q.x1;j++,a++,b++){
        // Same winding and diagonal as Three's PlaneGeometry.
        ids[at++]=a;ids[at++]=b;ids[at++]=a+1;
        ids[at++]=b;ids[at++]=b+1;ids[at++]=a+1;
      }
    }
  }
  for(let i=0;i<cells;i+=size)for(let j=0;j<cells;j+=size){
    const q=patch(geo.attributes.position,j,i,cells,size);
    tiles.push(q);insert(q);
  }
  geo.setDrawRange(0,index.count);
  const dirty=new Uint8Array(tiles.length);
  return (camera,density=0)=>{
    if(camera)lens.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    // At this point a pixel receives less than a thousandth of its
    // colour from the ground. The sky beneath the horizon is the fog.
    const haze=density>0?2.7/density:Infinity;
    let changed=false;
    for(const q of tiles){
      const visible=!camera||seen(q,camera.matrixWorldInverse.elements,lens.planes,haze);
      if(visible===(q.slot>=0))continue;
      changed=true;
      if(visible)insert(q);
      else{
        const last=active.pop();
        if(last!==q){
          const end=last.slot*block;
          ids.copyWithin(q.slot*block,end,end+block);
          active[q.slot]=last;
          last.slot=q.slot;
        }
      }
      dirty[q.slot]=1;
      if(!visible)q.slot=-1;
    }
    if(!changed)return;
    geo.setDrawRange(0,active.length*block);
    index.clearUpdateRanges();
    for(let i=0;i<active.length;){
      if(!dirty[i]){i++;continue;}
      const first=i++;
      while(i<active.length&&dirty[i])i++;
      index.addUpdateRange(first*block,(i-first)*block);
    }
    dirty.fill(0);
    if(index.updateRanges.length)index.needsUpdate=true;
  };
}
