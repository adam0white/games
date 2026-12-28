import { TAU, tint } from './forms.js';
import { brass, dark, linen } from './cloth.js';

// Set a raised stone inside a rolled brass bezel. The long axis follows
// the wearer's brow. A facet below centre catches the sky as they turn.
function jewel(g,x,y,z,yaw,size,ink){
  const c=Math.cos(yaw),s=Math.sin(yaw),n=8;
  let before;
  for(const [scale,lift,value,colour] of [
    [1,-.006,.56,dark],[1,.001,.794,brass],[.91,.004,1.26,brass],[.739,.003,.61,dark],
    [.678,.005,.712,ink],[.442,.008,1.471,ink],[.041,.009,.804,ink]
  ]){
    const row=g.xyz.length/3;
    for(let k=0;k<n;k++){
      const t=k*TAU/n,dx=Math.sin(t)*size*scale;
      const v=Math.cos(t),dy=v*size*scale*1.361;
      const tone=colour===ink?value*(1-.614*v):value;
      g.v(x+dx*c+lift*s,y+dy,z-dx*s+lift*c,colour,tone);
    }
    if(before!==undefined)g.stitch(before,row,n);
    before=row;
  }
  g.cap(before,n,true);
  if(size>.014)g.oval(linen,x-.003,y+.004,z+.009,.002,.0027,.001,5,3);
}

function feather(g){
  // The lighter barbs end before the tip. Two cuts interrupt the vane.
  const curve=[
    [.076,1.754,.119,.004],[.113,1.79,.112,.009],[.128,1.823,.106,.021],
    [.142,1.843,.097,.026],[.166,1.866,.085,.018],[.186,1.877,.073,.013],
    [.209,1.892,.062,.0003]
  ];
  let prev;
  for(const [i,[x,y,z,r]] of curve.entries()){
    const row=g.xyz.length/3;
    const hue=i===4?0x083f47:i>4?0xf5d7a0:0x2c766d;
    for(const offset of [-1,0,1]){
      const width=r*offset*(offset>0?.852:1);
      g.v(x+width*.72,y-width*.694,z-Math.abs(width)*.21,offset?hue:linen,offset>0?.761:1.168);
    }
    if(prev!==undefined)for(let k=0;k<2;k++)g.quad(prev+k,row+k,row+k+1,prev+k+1);
    prev=row;
  }
  g.detail(()=>{
    for(let i=1;i<curve.length;i++){
      const [x,y,z]=curve[i],[a,b,c]=curve[i-1];
      g.beam(tint(linen,.886),[a,b,c+.001],[x,y,z+.001],.0027,.0026,4,.73);
    }
    for(const s of [-1,1])for(const i of [2,3,4]){
      const [x,y,z,r]=curve[i];
      g.face(i===4?linen:0x438879,[
        [x+.69*r*s,y-.59*r*s,z-.005],[x+.914*r*s+.008,y-.84*r*s+.011,z-.005],
        [x+.533*r*s+.007,y-.591*r*s+.004,z-.004]
      ]);
    }
  });
}

export function strawHat(g,p){
  const straw=0xbd8a48;
  const bend=(q,i,k,u,v)=>{
    // The left edge curls up, leaving the other side over her temple.
    const brim=i<5?1:i===5?.297:0;
    q[1]+=brim*(.032*u*u+.014*v-.0063*u)+.0031*Math.sin(k*3*TAU/28);
    q[0]-=.011*Math.max(0,i-5)/4;
  };
  g.distant(()=>g.loft(straw,[
    [1.704,.205,.215,0,.005,.64],[1.718,.206,.216,0,.005],
    [1.744,.128,.135,0,.005,.91],[1.827,.095,.096,0,.005],[1.835,.085,.082,0,.005]
  ],18,(q,i,k,u,v)=>{if(i<2)q[1]+=.032*u*u+.014*v-.0063*u;}));
  g.detail(()=>{
    const start=g.xyz.length/3;
    g.loft(straw,[
      [1.701,.129,.139,0,.005,.471],
      [1.703,.201,.211,0,.005,.651],[1.706,.206,.216,0,.005,.617],
      [1.715,.208,.218,0,.005,1.14],[1.719,.204,.214,0,.005,1.286],
      [1.741,.129,.139,0,.005,.824],[1.79,.115,.122,0,.005,1.042],
      [1.816,.102,.113,0,.005,1.176],[1.832,.086,.101,0,.005,1.026],
      [1.834,.054,.061,0,.005,1.071],[1.827,.013,.042,0,.005,.812]
    ],28,bend);
    g.locks.push([start,28,11,3.6,true]);
    g.tones.push([start,g.xyz.length/3,5]);
    jewel(g,.073,1.764,.128,.549,.016,0x318782);
  });
  // The short crown rises out of the brim. Keep the binding outside
  // the straw all the way around, following the same rolled edge.
  const band=tint(p.color,.579);
  g.loft(band,[
    [1.741,.129,.138,0,.005,.613],[1.745,.134,.145,0,.005,.899],
    [1.751,.132,.143,0,.005,1.097],[1.769,.127,.137,0,.005,.91],
    [1.771,.128,.138,0,.005,.917],[1.778,.126,.136,0,.005,1.164]
  ],24,(q,i,k,u,v)=>{
    q[1]+=(1-.14*i)*(.0095*u*u+.0041*v-.00187*u+.0031*Math.sin(k*3*TAU/24));
    if(i<2)q[5]=0x6e3923;
    if(i>3)q[5]=0x37706c;
  },false);
  feather(g);
}

export function circlet(g){
  const base=0x884720;
  const contour=(q,i,k)=>{
    if(i===2&&k%2===0)q[1]+=k===0?.06:.043;
    if(k%2)q[3]*=.711;
  };
  g.loft(brass,[[1.721,.117,.142,0,.007,.78],[1.747,.122,.147,0,.007],
    [1.769,.124,.149,0,.007,1.12]],18,contour,false);
  g.detail(()=>{
    g.loft(base,[[1.72,.086,.096,0,.007,.394],[1.716,.109,.135,0,.007,.581],
      [1.717,.118,.144,0,.007,.621],[1.728,.12,.146,0,.007]],24,null,false);
    g.loft(brass,[[1.722,.119,.145,0,.007,.691],[1.725,.121,.147,0,.007,1.314],
      [1.729,.12,.146,0,.007,.938]],24,null,false);
    for(const side of [-1,1]){
      for(let i=0;i<2;i++){
        const turn=.69813*i;
        const edge=(a,v)=>{
          const t=side*(turn+a);
          return [.125*Math.sin(t),v,.007+.151*Math.cos(t)];
        };
        const A=edge(0,i?1.812:1.829),B=edge(.349,1.771),C=edge(.349,1.733);
        const D=edge(.698,1.812),E=edge(0,1.746),F=edge(.698,1.746);
        g.beam(brass,A,B,.005,.006,5);
        g.beam(brass,B,D,.005,.006,5);
        g.beam(base,E,C,.005,.004,4);g.beam(base,F,C,.005,.004,4);
        g.beam(base,B,E,.004,.006,4);g.beam(base,B,F,.004,.006,4);
        g.oval(brass,...edge(.349,1.749),.0056,.0064,.006,6,3);
      }
      jewel(g,side*.0787,1.757,.123,.687*side,.0139,0xa33a30);
    }
    jewel(g,0,1.766,.157,0,.022,0x008d89);
  });
}

// Nell tucks a small brass ear of barley just above her temple.
export function barley(g,p){
  if(p.identity!=='nell'||p.hat!=='none'||p.style!=='bun')return;
  g.detail(()=>{
    const stem=t=>[-.031-.066*t,1.739-.03*t,.145-.052*t*t];
    for(let i=0;i<4;i++)g.beam(brass,stem(i/4),stem((i+1)/4),.0027,.0023,4);
    for(let i=0;i<4;i++)for(const s of [-1,1]){
      const t=.157+.15*i+.031*s;
      const [x,y,z]=stem(t);
      const end=[x+.012,y+.005+s*.009,z+.003+.004*i];
      g.beam(brass,[x,y,z],end,.0074,.0062,5,.24);
    }
    jewel(g,...stem(.795),-.513,.0077,0x356e68);
  });
}
