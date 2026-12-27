// Build the threshold, floor, wall and roof from one sampled contour. Clipping
// the same pairs of triangles on both sides keeps the rock sealed at junctions.
import { height, outline } from '../interior.js';
import { random, sat, tint, mix, lerp } from './forms.js';
import { limestone } from './joinery.js';

const shale=0x5f7480, schist=0x455264, marl=0x84735d;
function vault(p,x,z,d) {
  if(p.site==='ruins')return 4.87+.56*sat(d*.31);
  return 3.824+.341*Math.sin(x*.88+z*.67)+.244*Math.cos(z*1.28)+1.693*sat(d*.327);
}

function sample(p,x,z,d=outline(p,x,z)) {
  const y=height(p,x,z);
  return {x,y,z,d,top:y+vault(p,x,z,d)};
}

function edge(p,a,b) {
  const t=a.d/(a.d-b.d);
  return sample(p,lerp(a.x,b.x,t),lerp(a.z,b.z,t),0);
}

function floor(v) { return [v.x,v.y,v.z,.47+.53*sat(v.d*.836)]; }
function ceiling(v) { return [v.x,v.top,v.z,.61+.29*sat(v.d*.372)]; }

function strata(p,v) {
  const {x,y,z,top}=v;
  const u=outline(p,x+.065,z)-outline(p,x-.065,z);
  const w=outline(p,x,z+.065)-outline(p,x,z-.065);
  const n=1/(Math.hypot(u,w)||1);
  const a=Math.sin(2*x-1.588*z),b=Math.cos(1.43*z+.897*x);
  function point(h,r,s) { return [x+n*u*r,lerp(y,top,h),z+n*w*r,s]; }
  if(p.site==='ruins')return [
    point(-.032,.028,.48),point(.148,.022,.81),point(.16,-.038,1),
    point(.617,-.038,1),point(.648,.027,1.18),point(1.04,.049,.58)
  ];
  return [point(-.079,.034,.36),point(.097+.053*a,.031+.087*b,.81),
    point(.28-.071*b,-.201+.22*a,1.087),point(.51+.053*a,-.152+.194*b,.76),
    point(.728+.073*b,.133+.247*a,1.163),point(1.067,.64+.4*b,.57)];
}

function masonry(g,lo,hi,w,r,wet) {
  // Interrupt the mortar joints at stretcher bonds. Adjacent sections have
  // their own worn edges and a narrow dark undercoat shows at every joint.
  const c=mix(0x8b887e,0xc3b39c,r()*.76);
  function course(u,v) {
    const x=lerp(lo[2][0],hi[2][0],u),z=lerp(lo[2][2],hi[2][2],u);
    const y=lerp(lerp(lo[2][1],hi[2][1],u),lerp(lo[3][1],hi[3][1],u),v);
    return [lerp(x,lerp(lo[1][0],hi[1][0],u),.381),y,lerp(z,lerp(lo[1][2],hi[1][2],u),.381)];
  }
  for(let j=0;j<6;j++) {
    const edge=.009/w;
    const left=j%2?0:edge,right=1-edge;
    const low=j/6+.004,high=(j+1)/6-.003;
    const swatch=mix(c,wet,j>1?r()*.114:r()*.343);
    g.face(tint(swatch,.811+.373*r()),[course(left,low),course(right,low),course(right,high),course(left,high)]);
  }
}

function profile(p,g,a,b,r) {
  const mine=p.site==='mine',lo=strata(p,a),hi=strata(p,b);
  const x=(a.x+b.x)*.5,z=(a.z+b.z)*.5;
  const bare=mix(0xa2957e,0x645b55,.31+.25*Math.sin(x+z));
  const damp=mix(0x626a5b,0x536852,.51+.45*Math.cos(x-z*.566));
  const band=[damp,limestone,0x574e46,limestone,bare];
  for(let i=0;i<lo.length-1;i++){
    const c=mine?mix(shale,i===1?marl:schist,r()*.68):band[i];
    g.face(tint(c,.844+.263*r()),[lo[i],hi[i],hi[i+1],lo[i+1]]);
  }
  const w=Math.hypot(a.x-b.x,a.z-b.z);
  if(!mine&&w>.025)masonry(g,lo,hi,w,r,damp);
  if(mine&&w>.46&&r()<.63) {
    const k=r()<.31?3:4;
    g.beam(mix(schist,shale,r()),lo[k],[lo[k][0]+.106,lo[k][1]-.223-r()*.761,lo[k][2]],.198+r()*.534,.32,5,.04);
  }
}

// A little grout remains visible between paving stones. The vertical rise
// follows the navigation surface on both the descent and the long stair.
function paving(p,f,a,b,c,d,r) {
  const x=(a.x+c.x)*.5,z=(a.z+c.z)*.5;
  const face=tint(mix(0x897e74,0xbcb294,.23+.46*Math.sin(x*.72+z*.55)),.864+.29*r());
  const corners=[a,b,c,d].map(v=>[lerp(v.x,x,.024),v.y+.015,lerp(v.z,z,.024),.58+.42*sat(v.d)]);
  f.face(face,corners);
  if(r()<.048) {
    const P=(i,j)=>[x+i,height(p,x+i,z+j)+.024,z+j];
    f.face(0x454746,[P(-.339,.148),P(.058,.026),P(-.078,.046)]);
    f.face(0x4f514c,[P(.058,.026),P(-.078,.046),P(.023,-.124)]);
  }
}

export function cavern(p,cell) {
  const mine=p.site==='mine',r=random('geology-'+p.seed),step=mine?.823:.86;
  const b=p.bounds,x0=Math.floor(b.minX)-.283,z0=Math.floor(b.minZ)-.387;
  const cols=Math.ceil((b.maxX-x0)/step);
  const drift=random('scree-'+p.seed);
  const row=z=>Array.from({length:cols+1},(_,i)=>{
    const jitter=mine?.246:0;
    return sample(p,x0+i*step+jitter*(drift()-.5),z+jitter*(drift()-.5));
  });
  let prev=row(z0);
  for(let z=z0;z<b.maxZ;z+=step){
    const next=row(z+step);
    for(let i=0;i<cols;i++){
      const A=prev[i],B=next[i],C=next[i+1],D=prev[i+1];
      if(Math.max(A.d,B.d,C.d,D.d)<0)continue;
      const x=A.x;
      const {g,f,roof}=cell(x,z);
      const soil=mine?mix(0x84725d,0x6d7377,.43+.369*Math.sin(x*.82+z*.39)):0x585451;
      const cover=mine?schist:0x827a6d;
      function face(verts) {
        if(verts.length<3)return;
        f.face(tint(soil,mine?.929+.127*r():.845+.229*r()),verts.map(floor));
        roof.face(tint(cover,.68+.438*r()),verts.map(ceiling));
      }
      function clipped(vertices) {
        const verts=[],cross=[];
        for(let j=0;j<3;j++){
          const a=vertices[j],b=vertices[(j+1)%3];
          if(a.d>=0)verts.push(a);
          if((a.d>=0)!==(b.d>=0)) {
            const c=edge(p,a,b);
            cross.push(c);verts.push(c);
          }
        }
        face(verts);
        if(cross.length===2)profile(p,g,...cross,r);
      }
      if(Math.min(A.d,B.d,C.d,D.d)>=0){
        if(mine) {
          face([A,B,C]);
          face([C,D,A]);
        }else face([A,B,C,D]);
        if(!mine)paving(p,f,A,B,C,D,r);
        else if(r()<.16) {
          const x=A.x+.49*step,z=A.z+.47*step;
          const c=mix(marl,schist,r());
          for(let k=0;k<3;k++){
            const u=x+(r()-.5)*.495,v=z+(r()-.5)*.495,s=.037+r()*.083;
            f.oval(c,u,height(p,u,v),v,s,s*.56,s*.84,5,3);
          }
        }
      }else {
        clipped([A,B,C]);
        clipped([C,D,A]);
      }
    }
    prev=next;
  }
}
