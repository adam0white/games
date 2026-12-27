// Guild marks in repousse brass. The same stamp sits in the coat clasp
// and in the little shield on a pack. The stock of goods can change.
import { brass, dark, leather, linen, cord, steel } from './cloth.js';
import { TAU, mix, tint } from './forms.js';

const stamps={
  joiner:[[-3,3,-3,-3,3,-3,3,-1,-1,-1,-1,3,-3,3]],
  smith:[[-4,3,3,3,3,1,-4,1,-4,3],[0,1,0,-4]],
  tailor:[[-3,-3,2,4,3,3,-3,-3],[-3,2,3,-2]],
  cobbler:[[-2,3,1,3,1,0,4,-1,4,-2,-3,-2,-2,3],[-3,-3,3,-3]],
  sailor:[[0,4,0,-4],[-2,2,2,2],[-4,0,-4,-2,0,-4,4,-2,4,0]],
  bowyer:[[-2,-4,1,-3,3,0,1,3,-2,4,-2,-4],[-3,0,4,0]]
};

export function seal(g,p,x,y,z,turn,size=1){
  g.place(x,y,z,turn,()=>{
    g.oval(brass,0,0,0,.051,.051,.014,12,4);
    g.oval(mix(p.color,dark,.52),0,0,.007,.045,.045,.014,12,4);
    g.detail(()=>{
      for(const line of stamps[p.trade]||stamps.joiner){
        const at=k=>[line[k]*.0076,line[k+1]*.0076,.021];
        for(let k=2;k<line.length;k+=2)g.beam(brass,at(k-2),at(k),.007,.007,4);
      }
    });
  },size,size,size);
}

export function tradeCap(g,p){
  const id=p.trade;
  const wool=mix(p.color,dark,.146),dye=tint(p.color,.714);
  const felt=(q,i,k,u,v)=>{
    q[1]+=.027*v+(id==='tailor'?-.037:.014)*u;
    if(k%2===0)q[3]*=.92;
  };
  if(id==='joiner'){
    // A folded russet cap with the line-marking pencil above one ear.
    g.loft(wool,[[1.702,.119,.138,0,.01,.84],[1.759,.133,.15,.012,.009],
      [1.834,.128,.127,.051,.01,1.07],[1.85,.063,.091,.097,-.022,.911]],14,felt);
    g.loft(linen,[[1.695,.122,.139,0,.01,.731],[1.728,.134,.146,.002,.01]],14,felt,false);
    g.beam(cord,[-.121,1.68,-.096],[-.141,1.77,.088],.016,.016,6);
    g.beam(dark,[-.141,1.77,.088],[-.145,1.782,.115],.016,.016,6,.11);
  }else if(id==='tailor'){
    // A low beret, a silk rosette and three pins.
    g.loft(wool,[[1.699,.116,.139,0,.013],[1.749,.182,.171,-.031,.013,.72],
      [1.793,.181,.164,-.032,.006],[1.836,.112,.104,-.035,0,1.071],
      [1.841,.038,.043,-.056,-.013,.821]],16,felt);
    g.loft(0x434051,[[1.671,.113,.139,0,.01],[1.716,.122,.151,0,.011]],14,felt,false);
    for(let i=0;i<6;i++){
      const a=TAU*i/6;
      g.oval(i%2?0x972944:0xe07365,.112+.026*Math.sin(a),1.766+.03*Math.cos(a),.102,.022,.025,.018,7,3);
    }
    g.oval(brass,.112,1.766,.119,.011,.012,.01,6,3);
    for(let i=0;i<3;i++){
      const tip=[.162+.032*i,1.898-.026*i,.092];
      g.beam(steel,[.123,1.762,.075],tip,.004,.005,4);
      g.oval(brass,...tip,.009,.009,.009,6,3);
    }
  }else if(id==='smith'){
    g.loft(leather,[[1.697,.12,.141,0,.007,.78],[1.764,.125,.15,0,.003,.91],
      [1.827,.098,.127,0,-.014],[1.832,.064,.095,.004,-.019]],12,felt);
    g.loft(dye,[[1.698,.126,.152,0,.007,.76],[1.744,.13,.153,0,.003]],12,felt,false);
    for(let j=0;j<10;j++){
      const a=j*TAU/10;
      g.oval(brass,.128*Math.sin(a),1.72+.027*Math.cos(a)+.014*Math.sin(a),.006+.15*Math.cos(a),.009,.011,.009,5,3);
    }
  }else if(id==='sailor'){
    // Both fabrics meet on the same sloping ring. Fold the wool back
    // under the brim so the linen cannot poke through at the temples.
    const seam=[1.733,.12,.143,0,.001,.718];
    const slope=(u,v)=>.049*v-.01*u;
    g.loft(linen,[seam,[1.808,.114,.138,-.016,-.038],[1.839,.074,.088,-.016,-.062]],
      16,(q,i,k,u,v)=>{if(i)felt(q,i,k,u,v);else q[1]+=slope(u,v);},false);
    g.cap(g.xyz.length/3-16,16,true);
    g.loft(wool,[[1.669,.094,.112,0,.008,.52],[1.661,.12,.131,0,.007,.74],
      [1.704,.126,.147,0,.008,1.059],[1.731,.129,.153,0,.001],seam],
      16,(q,i,k,u,v)=>{q[1]+=slope(u,v)+(i<2?.011*v:0);q[3]*=k%3?.889:1;},false);
    g.oval(dye,.099,1.659,-.087,.052,.048,.053,7,4);
    for(const s of [-1,1]){
      const end=[.198,1.49+.052*s,-.134+.053*s];
      g.face(wool,[[.068,1.674,-.096],[.122,1.676,-.089],[.153,1.59,-.127+.041*s],end,[.128,1.559,-.116]]);
    }
  }else if(id==='cobbler'){
    // Broad leather rain brim, welted in two colours.
    g.loft(0x906133,[[1.693,.236,.245,0,.011,.582],[1.707,.234,.246,0,.011],
      [1.757,.135,.144,0,.011,.952],[1.817,.121,.139,.008,.01],[1.926,.037,.062,.044,-.017]],17,felt);
    g.loft(dye,[[1.751,.147,.157,0,.011],[1.783,.137,.148,.001,.009]],17,felt,false);
    for(let i=0;i<14;i++){
      const at=a=>[.234*Math.sin(a),1.714+.027*Math.cos(a)+.014*Math.sin(a),.011+.236*Math.cos(a)];
      g.beam(linen,at(i*TAU/14),at((i+.53)*TAU/14),.008,.009,4);
    }
  }else{
    const hat=0x536438;
    g.loft(hat,[[1.691,.127,.174,0,.014,.761],[1.734,.143,.204,0,.008],
      [1.793,.122,.139,0,-.017,.833],[1.865,.071,.092,0,-.052],[1.94,.013,.024,0,-.109]],13,
      (q,i,k,u,v)=>{q[1]+=.026*v+.009*u+(i===1?.073*Math.abs(u):0);},false);
    g.loft(wool,[[1.719,.146,.212,0,.009],[1.734,.147,.216,0,.008]],13,
      (q,i,k,u,v)=>{q[1]+=.026*v+.009*u+.073*Math.abs(u);},false);
    const a=[-.142,1.761,.032],b=[-.164,1.939,-.143],c=[-.128,2.041,-.279];
    g.beam(cord,a,b,.009,.012,4);g.beam(linen,b,c,.01,.009,4,.2);
    for(const s of [-1,1]){
      const m=[b[0],b[1]+s*.041,b[2]+s*.04];
      g.face(s===1?linen:0xb97d3d,[a,b,m]);g.face(s===1?linen:dark,[m,b,c]);
    }
  }
}
