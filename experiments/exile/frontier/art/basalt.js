// Wave-cut basalt. The narrow damp band follows the water even where the
// higher beds tilt. The crown overlaps both stacks above the navigable gap.
import { TAU, lerp, mix, tint, sat } from './forms.js';

const slate=0x525361,iron=0x796759,black=0x384451,turf=0x748039;
export function stack(g,b,rng){
  const tower=b.kind==='pillar',cliff=b.kind==='cliff';
  const {height:h,radius:r}=b,n=tower?13:cliff?7:8;
  const dark=tint(slate,.843+.309*rng()),cap=mix(dark,turf,rng()*.563);
  const tilt=(rng()-.41)*.238*r;
  const angle=rng()*TAU;
  const wet=b.y<.494,base=wet?.664-b.y:Math.min(.63,h*.119);
  const band=Math.min(.293,base/h);
  const rows=[
    [-Math.max(2.75,1.74*r)/h,.913,.418,black],
    [band*.72,.947,.714,wet?black:dark],
    [band,.983,.892,wet?0x546960:dark],
    [band+.031,.933,.689,dark],
    [.416,.886,.917,dark],
    [.452,.951,1.03,mix(dark,iron,.39)],
    [.791,.773,.896,dark],
    [.914,.703,.77,dark],
    [.966,.743,1.13,cap],
    [1,.564,1.233,cap]
  ];
  const grooves=Array.from({length:n},()=>.826+.203*rng());
  g.loft(dark,rows.map(([t,w,value])=>[t*h,w*r,w*r*(tower?.982:.949),tilt*t,t*r*.051,value]),n,
    (q,j,k,u,v)=>{
      const t=sat(rows[j][0]);
      const f=(grooves[k]-1)*(.394+.731*t);
      q[0]+=r*u*f;q[2]+=r*v*f;
      if(j>3)q[1]+=r*(.146*u-.088*v+.036*Math.sin(k*3.374));
      q[3]*=k%2?.87:1.061;
      q[5]=rows[j][3];
    },true,angle);
  // Narrower volumes along the grain expose individual columns. Their feet
  // stay inside the mapped radius so a hull can pass close without clipping.
  const count=tower?11:cliff?3:2;
  for(let k=0;k<count;k++){
    const a=angle+k*TAU/count,q=.138+.126*rng(),u=Math.sin(a),v=Math.cos(a);
    const x=u*r*(.97-q),z=v*r*(.97-q),y=h*(.209+.631*rng());
    const w=q*r,X=x+tilt*.554,Z=z+.042*r;
    const ledge=tint(dark,.87+.336*rng());
    g.loft(ledge,[[-2.22*r,w,w,x,z,.481],[y*.263,w,w,x,z,.669],
      [y*.929,w*.844,w*.947,X,Z,.906],[y,w*.644,w*.813,X,Z,1.17]],tower?6:5,
    (p,j,index,dx,dz)=>{
      if(j>1)p[1]+=w*(.163*dx-.211*dz);
      if(index%2===1)p[3]*=.821;
    },true,a);
  }
  if(!tower)return;
  for(let k=0;k<11;k++){
    const a=angle+TAU*k/11,y=.462+.237*rng();
    const x=.968*r*Math.sin(a),z=.938*r*Math.cos(a);
    g.oval(k%2?0x575943:0x69624e,x,y,z,.528,.183,.441,6,3);
  }
}

// Three dipping seams and a weathered surface give the arch its silhouette.
// Adjacent triangles meet on shared profiles, including along the underside.
export function crown(g,rng){
  const rows=[0,.126,.338,.418,.658,.799,.891,1];
  const thickness=[.82,.951,.981,.901,.924,1.061,1.028,.917];
  const rock=[0x3d414e,slate,0x696166,0x504f5d,0x5f5b60,0x80756b,0x6b7241];
  const at=x=>{
    const sx=x/11.21;
    const arc=Math.sqrt(Math.max(0,1-sx*sx));
    const inner=9.87+8.94*arc+.292*Math.sin(x*1.61)-.086*x+.349*rng();
    const outer=23.78+.15*x+1.431*Math.cos(x*.342)+.517*Math.sin(x*.953)+.844*rng();
    const cuts=[];
    for(let k=0;k<rows.length;k++){
      const q=rows[k],T=q-.5;
      const y=lerp(inner,outer,q)+(.184*Math.sin(x*.467)+.208*rng())*Math.sin(q*Math.PI);
      const z=3.814*thickness[k]+.51*Math.cos(x*.641)+.199*rng();
      const shift=.427*Math.sin(.719*x)+T*.421;
      cuts.push([[x+T*.474,y-.309,-z+shift],[x+T*.317,y+.25,z+shift]]);
    }
    return cuts;
  };
  const n=22;
  let left=at(-15.316);
  for(let j=1;j<=n;j++){
    const x=-15.316+j*30.632/n+(j<n?.49*(rng()-.5):0);
    const right=at(x),v=.861+rng()*.231;
    for(let k=0;k<rows.length-1;k++){
      const color=tint(rock[k],v);
      for(const s of [0,1]){
        g.face(color,[left[k][s],right[k][s],right[k+1][s],left[k+1][s]]);
      }
      if(j===1)g.face(color,[left[k][0],left[k][1],left[k+1][1],left[k+1][0]]);
      if(j===n)g.face(color,[right[k][0],right[k][1],right[k+1][1],right[k+1][0]]);
    }
    g.face(black,[left[0][0],left[0][1],right[0][1],right[0][0]]);
    g.face(tint(turf,.693+.421*rng()),[left[7][0],left[7][1],right[7][1],right[7][0]]);
    if(j%3!==1){
      const s=rng()<.5?1:0,[X,Y,Z]=right[6][s];
      g.loft(tint(slate,.91+rng()*.419),[[Y-2.48,.281,.321,X-.26,Z*.839],
        [Y-.651,.731,.668,X,Z*.941],[Y+.717,.837,.667,X+.154,Z*.878]],6);
    }
    if(j%4===2){
      const [X,Y,Z]=right[0][rng()<.5?1:0];
      g.loft(0x41444f,[[Y-.541,.241,.153,X-.174,Z*.919],[Y+.873,.696,.631,X,Z*.879]],6);
    }
    if(j%3===1){
      const [X,Y,Z]=right[7][rng()<.5?1:0];
      g.oval(0x7c824a,X,Y-.271,Z*.866,1.341,.513,.984,7,4);
    }
    if(j===12||j===18){
      const X=x-.446,Y=right[7][0][1]-.496,H=j===12?2.531:3.65;
      g.beam(0x654e37,[X,Y,.631],[X+1.486,Y+H,.993],.402,.341,6,.446);
      for(let k=0;k<4;k++){
        const t=k/4,x=X+1.24+1.287*t,y=Y+H*(.682+.432*t),z=.634+.718*Math.sin(k*4.73);
        g.beam(0x735239,[X+.986,Y+H*.617,.791],[x,y,z],.154,.161,5);
        g.oval(tint(0x3a543d,.761+.595*t),x,y,z,1.613-t*.689,.712,1.162,7,4);
      }
    }
    left=right;
  }
}
