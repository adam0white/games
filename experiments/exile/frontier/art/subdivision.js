// One Loop subdivision step for the high setting. Only subdivide the
// visible face. A triangle on the boundary can have one divided edge.
// Split it in two so that a smile cannot pull a crack open there.
import { lerp } from './forms.js';

function topology(g,data,first,offset){
  const n=g.xyz.length/3-first;
  const selected=new Uint8Array(n).fill(1);
  const twin=new Uint16Array(n);
  const edges=new Map(),points=[],draw=[];
  const around=Array.from({length:n},()=>new Set());
  let at=0,next=n;
  for(const {x,y,z} of data.rows){
    selected[at]=x<.075&&z>.069&&y>1.554&&y<1.718?1:0;
    at+=x?2:1;
  }
  for(let i=0;i<n;i++){
    twin[i]=i;
    if(g.xyz[3*(first+i)]){twin[i]=i+1;twin[i+1]=i;i++;}
  }
  function divide(u,v,opposite){
    around[u].add(v);around[v].add(u);
    if(!selected[u]||!selected[v])return -1;
    const key=u<v?u*n+v:v*n+u;
    let edge=edges.get(key);
    if(edge){edge.d=opposite;return edge.id;}
    const both=twin[u]!==u||twin[v]!==v;
    edge={a:u,b:v,c:opposite,d:twin[opposite],id:next,both};
    points.push(edge);edges.set(key,edge);
    next+=both?2:1;
    return edge.id;
  }
  for(let i=offset;i<g.index.length;i+=6){
    const a=g.index[i]-first,b=g.index[i+1]-first,c=g.index[i+2]-first;
    const u=divide(a,b,c),v=divide(b,c,a),w=divide(c,a,b);
    if(u>=0&&v>=0)draw.push(a,u,w, u,b,v, w,v,c, u,v,w);
    else if(u>=0)draw.push(a,u,c, u,b,c);
    else if(v>=0)draw.push(b,v,a, v,c,a);
    else if(w>=0)draw.push(c,w,b, w,a,b);
    else draw.push(a,b,c);
  }
  const smooth=[];
  for(let i=0;i<n;i++){
    if(!selected[i]||!around[i].size)continue;
    const circle=[...around[i]];
    if(circle.some(k=>!selected[k]))continue;
    if(twin[i]===i){
      for(const k of around[i])if(twin[k]!==k)circle.push(twin[k]);
    }
    smooth.push({i,circle});
    if(twin[i]!==i)smooth.push({i:i+1,circle:circle.map(k=>twin[k])});
  }
  return {points,smooth,twin,draw:new Uint16Array(draw)};
}

export function subdivide(g,data,first,offset){
  const {points,smooth,twin,draw}=data.refined??=topology(g,data,first,offset);
  const {xyz,color,bones,weights,sheen}=g;
  const end=xyz.length/3-first;
  // The control surface is in bind space. Calculate all averages from
  // the original vertices, then displace the old points together.
  const targets=new Float32Array(6*end);
  for(const {i,circle} of smooth){
    for(const k of circle){
      const a=3*(first+k);
      for(let j=0;j<3;j++){
        targets[6*i+j]+=xyz[a+j];
        targets[6*i+j+3]+=color[a+j];
      }
    }
  }
  function midpoint(u,v,c,d){
    const a=first+u,b=first+v;
    const t=sheen&&Math.min(sheen[a],sheen[b])<1?.065:.119;
    const coord=i=>(.5-t)*(xyz[3*a+i]+xyz[3*b+i])+t*(xyz[3*(first+c)+i]+xyz[3*(first+d)+i]);
    const pigment=i=>.5*(color[3*a+i]+color[3*b+i]);
    const m=g.v(coord(0),coord(1),coord(2),[pigment(0),pigment(1),pigment(2)]);
    if(sheen)sheen[m]=Math.round((sheen[a]+sheen[b])*.5);
    if(!bones)return;
    const p=4*a,q=4*b,h=4*m;
    // A lip margin shares the corner, the lip and either its parent
    // or its lateral fibres. Merge repeated influences before dividing.
    if(weights[p+2]||weights[q+2]){
      let count=0,total=0;
      for(const slot of [p,q]){
        for(let i=slot;i<slot+3;i++){
          if(!weights[i])continue;
          let k=0;
          while(k<count&&bones[h+k]!==bones[i])k++;
          if(k===count){
            if(count===4)throw Error('Too many joints at a face edge');
            bones[h+k]=bones[i];
            weights[h+k]=0;
            count++;
          }
          const half=((total+weights[i])>>1)-(total>>1);
          weights[h+k]+=half;
          total+=weights[i];
        }
      }
      return;
    }
    // Two pairs of influences fit in four slots. Give the first
    // endpoint the odd unit so the four integer weights sum to 255.
    const x=(weights[p+1]+1)>>1,y=weights[q+1]>>1;
    bones[h]=bones[p];bones[h+1]=bones[p+1];bones[h+2]=bones[q];bones[h+3]=bones[q+1];
    weights[h]=128-x;weights[h+1]=x;weights[h+2]=127-y;weights[h+3]=y;
  }
  for(const {a,b,c,d,both} of points){
    midpoint(a,b,c,d);
    if(both)midpoint(twin[a],twin[b],twin[c],twin[d]);
  }
  for(const {i,circle} of smooth){
    const k=3*(first+i),n=circle.length;
    const t=sheen&&sheen[first+i]<1?.14:.346;
    for(let j=0;j<3;j++){
      xyz[k+j]=j===0&&twin[i]===i?0:lerp(xyz[k+j],targets[6*i+j]/n,t);
      color[k+j]=lerp(color[k+j],targets[6*i+j+3]/n,.208);
    }
  }
  g.index.length=offset;
  const other=k=>k+(xyz[k*3]?1:0);
  for(let i=0;i<draw.length;i+=3){
    const a=first+draw[i],b=first+draw[i+1],c=first+draw[i+2];
    g.tri(a,b,c);g.tri(other(c),other(b),other(a));
  }
}
