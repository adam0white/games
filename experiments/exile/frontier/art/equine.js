// The poll-to-muzzle axis is shared with the Blender cage. Fit the blaze,
// cheek straps and bit to the evaluated skin. Eye rims and the lower lip
// remain attached through a blink or a bite of grass.
import { mountCount, mountEncoded } from './facial-surface.js';
import { unpack, projection } from './sculpture.js';
import { mix, sat, TAU, tint, weight } from './forms.js';
import { dark, leather, brass, linen } from './cloth.js';

const mesh=unpack(mountCount,mountEncoded,1);
for(const row of mesh.rows){
  row.t=.8*(row.z-.98)-.6*(row.y-1.8);
  row.h=.6*(row.z-.98)+.8*(row.y-1.8);
}
const side=projection(mesh,q=>[q.h,q.t,q.x],-.203,.02,37,0)();
const dorsal=projection(mesh,q=>[q.x,q.t,q.h],-.203,.02,37,.012)();
const point=(s,t,h,pad=0)=>[s*(side(h,t)+pad),1.8-.6*t+.8*h,.98+.8*t+.6*h];
const ridge=(x,t,pad=0)=>{
  const h=dorsal(Math.abs(x),t)+pad;
  return [x,1.8-.6*t+.8*h,.98+.8*t+.6*h];
};
const jaw=(t,h)=>sat((t-.136)/.233)*sat((.015-h)/.051);

function markings(g,mark){
  const width=[
    [.003,.026,.042,.035,.022,.014,.009,.014,.007],
    [.001,.018,.032,.007,0,0,0,0,0],
    [.005,.029,.048,.039,.033,.028,.023,.026,.024],
    [.007,.012,.019,.009,.002,0,0,0,.004]
  ][mark];
  for(const s of [-1,1]){
    let prev;
    for(let i=0;i<width.length;i++){
      const t=-.041+i*.059,w=width[i]*(s>0?.92:1);
      const cross=[ridge(0,t,.0016),ridge(.53*s*w,t,.0016),ridge(s*w,t,.0016)];
      if(prev&&(w||width[i-1])){
        for(let j=0;j<2;j++){
          const points=[prev[j]];
          if(width[i-1])points.push(prev[j+1]);
          points.push(cross[j+1]);
          if(w)points.push(cross[j]);
          g.face(j?0xe8d7b9:linen,points);
        }
      }
      prev=cross;
    }
  }
}

function forelock(g,mane){
  for(let k=-2;k<=2;k++){
    const root=.015*k,end=.068+.033*Math.cos(3.62*k-.87)-.013*Math.abs(k);
    const ink=tint(mane,1+.132*Math.sin(k*4.283));
    let prev;
    for(let i=0;i<5;i++){
      const u=i/4,w=[.025,.021,.018,.011,.001][i];
      const centre=root*(1+.516*u)-.031*u*u;
      const t=-.106+u*(end+.106);
      const line=g.xyz.length/3;
      for(let q=-1;q<=1;q++){
        const lift=[.012,.023,.026,.019,.006][i]+(q===0?.007:0)*(1-u);
        g.v(...ridge(centre+w*q,t,lift),ink,(q?.84:1.184)*(1-.19*u));
        if(i&&q>=0)g.quad(prev+q,prev+q+1,line+q+1,line+q);
      }
      prev=line;
    }
  }
}

function orbit(g,j,s,c){
  const lid=tint(c,.724),rim=tint(c,.493),umber=0x85502e;
  const eye=j['eye'+s],head=j.head;
  const n=12;
  let previous;
  for(const [w,h,lift,ink,bone] of [
    [.048,.034,-.001,c,head],[.042,.029,.0047,lid,head],
    [.038,.026,.0098,rim,weight(head,eye,.64)],
    [.035,.022,.0111,0x242021,eye],[.027,.019,.0124,umber,eye],
    [.019,.008,.0148,0x191211,eye],[.007,.004,.015,0x100c0b,eye]
  ]){
    const at=g.xyz.length/3;
    for(let i=0;i<n;i++){
      const f=Math.cos(i*TAU/n),u=w*f;
      const vertical=-s*Math.sin(i*TAU/n);
      const v=h*vertical*(1-.44*f*f)*(vertical<0?.82:1.07);
      const t=.096+u*.923-v*.379,elevation=.069+u*.379+v*.923;
      const a=point(s,t,elevation,lift);
      g.v(...a,ink,.924-.149*v/h,bone);
    }
    if(previous!==undefined)g.stitch(previous,at,n);
    previous=at;
  }
  g.cap(previous,n,true);
  g.bind=eye;
  const glint=point(s,.103,.077,.0163);
  g.oval(linen,...glint,.0046,.0049,.0052,6,3);
  g.bind=head;
}

function muzzle(g,j,s,c){
  const hollow=mix(0x190f0d,c,.041),rim=tint(c,.726);
  let previous;
  for(const [radius,pad,ink] of [[1.31,-.0007,c],[1.17,.0045,rim],[.93,.0061,0x392621],[.77,.0031,hollow],[.21,.0021,0x120e0d]]){
    const start=g.xyz.length/3;
    for(let k=0;k<12;k++){
      const u=radius*Math.cos(k*TAU/12),v=-s*radius*Math.sin(k*TAU/12);
      const t=.443+.027*u-.006*v,h=.067+.0037*u+.0164*v*(1-.191*u);
      g.v(...point(s,t,h,pad),ink,1+.12*v);
    }
    if(previous!==undefined)g.stitch(previous,start,12);
    previous=start;
  }
  g.cap(previous,12,true);
  const shadow=mix(0x1c1613,c,.113);
  let last;
  for(let i=0;i<=9;i++){
    const q=i/9,t=.39+.114*q,h=-.016+.011*q+.004*Math.sin(q*2.816);
    const line=.0036*Math.sin(q*Math.PI);
    const k=g.xyz.length/3;
    for(const d of [-line,line]){
      g.v(...point(s,t,h+d,.0023),shadow,1,weight(j.head,j.jaw,jaw(t,h+d)));
    }
    if(i)g.quad(last,last+1,k+1,k);
    last=k;
  }
}

function browband(g,s,t,end,width,colour){
  let previous;
  for(let k=0;k<=8;k++){
    const u=k/8,x=end*s*u,z=t-.014*u*u;
    const a=ridge(x,z-width,.0054),b=ridge(x,z+width,.0054);
    if(k)g.face(colour,[previous[0],previous[1],b,a]);
    if(k&&k%2&&t<.1)g.oval(brass,...ridge(x,z,.0077),.0077,.0061,.0072,6,3);
    previous=[a,b];
  }
  return ridge(end*s,t-.014,.0054);
}

function bridle(g,s){
  const brassAt=(p,r)=>g.oval(brass,...p,r,r*.988,r*1.088,7,4);
  const ear=point(s,-.078,.071,.013);
  const brow=browband(g,s,.024,.121,.013,dark);
  const nose=browband(g,s,.337,.083,.016,leather);
  const clip=[s*.118,1.615,1.287];
  const cheek=[ear,point(s,-.011,.026,.012),point(s,.076,.006,.013),
    point(s,.175,.008,.013),point(s,.254,.015,.012),point(s,.315,.026,.013),clip];
  for(let i=1;i<cheek.length;i++)g.beam(dark,cheek[i-1],cheek[i],.023,.027,6);
  g.beam(leather,ear,brow,.024,.025,6);
  g.beam(leather,cheek[5],nose,.029,.031,6);
  g.beam(leather,cheek[5],point(s,.327,-.058,.016),.027,.028,6);
  brassAt(ear,.018);brassAt(brow,.011);brassAt(cheek[2],.011);brassAt(cheek[5],.013);
  const at=k=>[s*.117,clip[1]+.024*Math.cos(k*TAU/9),clip[2]+.024*Math.sin(k*TAU/9)];
  for(let i=0;i<9;i++)g.beam(brass,at(i),at(i+1),.009,.009,5);
  g.beam(dark,point(s,.397,-.011,.002),clip,.019,.019,6);
}

export function equineHead(g,j,c,mark,bridled,mane){
  const base=g.xyz.length/3;
  const nose=mix(c,0x211c19,.699);
  const muzzleTones=Array.from({length:9},(_,i)=>mix(c,nose,i/8));
  for(const {x,y,z,t,h} of mesh.rows){
    const pigment=Math.round(sat((t-.341-.014*Math.cos(41*h))/.086)*8);
    const shade=1-.182*sat(-h/.151)+.086*sat(h/.116);
    const drop=jaw(t,h);
    const joint=drop?weight(j.head,j.jaw,drop):j.head;
    g.v(x,y,z,muzzleTones[pigment],shade,joint);
    if(x)g.v(-x,y,z,muzzleTones[pigment],shade,joint);
  }
  for(const i of mesh.index)g.index.push(base+i);
  g.bind=j.head;
  markings(g,mark);
  forelock(g,mane);
  for(const s of [-1,1]){
    orbit(g,j,s,c);
    muzzle(g,j,s,nose);
    if(bridled)bridle(g,s);
  }
}
