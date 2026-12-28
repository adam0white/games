// Little-endian half-meshes exported by scripts/exile-blender-face.py.
// Reflect triangles once at load, sharing the centreline for smooth normals.
export function unpack(count,encoded,centreZ=0){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const data=new DataView(bytes.buffer),rows=[];
  const first=new Uint16Array(count),other=new Uint16Array(count);
  const index=new Uint16Array(bytes.length-count*7);
  let n=0;
  for(let i=0;i<count;i++){
    const k=i*7,x=data.getInt16(k,true)*.00002;
    const y=1.669+data.getInt16(k+2,true)*.00002;
    const z=centreZ+data.getInt16(k+4,true)*.00002;
    rows.push({x,y,z,slot:data.getUint8(k+6)});
    first[i]=n++;other[i]=x===0?first[i]:n++;
  }
  for(let i=count*7,k=0;i<bytes.length;i+=6){
    const a=data.getUint16(i,true),b=data.getUint16(i+2,true),c=data.getUint16(i+4,true);
    index[k++]=first[a];index[k++]=first[b];index[k++]=first[c];
    index[k++]=other[c];index[k++]=other[b];index[k++]=other[a];
  }
  return {rows,index,n};
}

// A freckle, the edge of an eyelid, or leather against a cheek should sit
// on the actual surface. Bin the positive half by height once. For a rider
// we interpolate against the personalised head, for a mount we can share
// the projection. Only used when assembling an actor.
export function projection(mesh,transform,origin,step,count,cutoff,pad=0){
  const coords=new Float32Array(mesh.n*3);
  let at=0;
  for(const row of mesh.rows){
    coords.set(transform(row),at);
    at+=row.x?6:3;
  }
  return surface(mesh.index,coords,origin,step,count,cutoff,pad);
}

export function surface(index,coords,origin,step,count,cutoff,pad=0,start=0){
  const bands=Array.from({length:count},()=>[]);
  const band=y=>Math.floor((y-origin)/step);
  for(let k=start;k<index.length;k+=6){
    const a=index[k]*3,b=index[k+1]*3,c=index[k+2]*3;
    if(Math.max(coords[a+2],coords[b+2],coords[c+2])<cutoff)continue;
    const lo=Math.max(0,band(Math.min(coords[a+1],coords[b+1],coords[c+1]))-pad);
    const hi=Math.min(count-1,band(Math.max(coords[a+1],coords[b+1],coords[c+1]))+pad);
    for(let i=lo;i<=hi;i++)bands[i].push(a,b,c);
  }
  return (v=coords,base=0)=>(x,y,sample)=>{
    const strip=bands[band(y)];
    if(!strip)return null;
    for(let i=0;i<strip.length;i+=3){
      const a=base+strip[i],b=base+strip[i+1],c=base+strip[i+2];
      if(x<Math.min(v[a],v[b],v[c])||x>Math.max(v[a],v[b],v[c]))continue;
      const dx=x-v[a],dy=y-v[a+1],ux=v[b]-v[a],uy=v[b+1]-v[a+1],vx=v[c]-v[a],vy=v[c+1]-v[a+1];
      const det=ux*vy-vx*uy;
      if(Math.abs(det)<1e-12)continue;
      const u=(dx*vy-vx*dy)/det,w=(ux*dy-dx*uy)/det;
      if(u>=-.00001&&w>=-.00001&&u+w<=1.00001){
        if(sample)sample.push(a/3,b/3,c/3,1-u-w,u,w);
        return v[a+2]+u*(v[b+2]-v[a+2])+w*(v[c+2]-v[a+2]);
      }
    }
    return null;
  };
}
