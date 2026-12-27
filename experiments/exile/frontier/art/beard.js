import { lerp, mix, sat, tint, weight, TAU } from './forms.js';

// Upper edge measured from the front of the chin around to the sideburn.
// The two lower rings hang freely. Above them, join to the wearer's jaw.
const edge=[1.578,1.574,1.58,1.591,1.6,1.611,1.629,1.659,1.648,1.606,1.58,1.565,1.554];
const joint=(j,y,v)=>weight(j.head,j.jaw,Math.max(0,v)*sat(.912-12*(y-1.54)));

function whiskers(g,p,j,base){
  // Sample the wearer's rings, keeping the same falloff towards the
  // jaw hinge as the underlying beard. Narrow both ends of the tuft.
  for(let k=-8;k<8;k++){
    const wave=Math.sin(7.15*k+p.phaseOffset);
    const stem=tint(p.hair,1+.128*wave);
    const silver=mix(stem,0xbaa995,.109*sat((p.age-41)/31)*Math.max(0,wave));
    let prev;
    for(let i=4;i>=0;i--){
      const row=g.xyz.length/3,span=i===4?.071:i===0?.174:.39+.071*wave;
      const centre=i===4?.508+.327*wave:i===0?.49-.241*wave:.5+.062*wave;
      const a=3*(base+i*32+(k+32)%32),b=3*(base+i*32+(k+33)%32);
      for(let f=-1;f<=1;f++){
        const t=centre+span*f,angle=(k+t)*TAU/32;
        const raised=f===0?(i===4?.0003:i===0?.0009:.00255+.001*wave):-.00061;
        const x=lerp(g.xyz[a],g.xyz[b],t)+Math.sin(angle)*raised;
        const y=lerp(g.xyz[a+1],g.xyz[b+1],t)-(i===0?.0018+.0013*wave:0);
        const z=lerp(g.xyz[a+2],g.xyz[b+2],t)+Math.cos(angle)*raised;
        const id=g.v(x,y,z,silver,(i===0?.649:1)*(f===0?1.169:.818),joint(j,y,Math.cos(angle)));
        if(g.sheen)g.sheen[id]=f===0?6:0;
      }
      if(prev!==undefined)for(let c=0;c<2;c++)g.quad(prev+c,row+c,row+c+1,prev+c+1);
      prev=row;
    }
  }
}

export function beard(g,p,j,depth) {
  const jaw=p.jaw*(p.female?.9:1);
  const contours=[
    [1.545,.031,.038,0,.054],[1.558,.049*jaw,.069,0,.04],
    [1.586,.072*jaw,.08,0,.031],[1.62,.082,.092,0,.024],
    [1.65,.088*p.cheek,.1,0,.018],[1.672,.088,.099,0,.016],[1.69,.091,.105,0,.014]
  ];
  const drop=p.role==='smith'?.046:.01+.019*((p.profile?.chin??1)-1);
  const hair=tint(p.hair,.929),stubble=mix(hair,p.skin,.456),base=g.xyz.length/3;
  g.loft(hair,[[1.535-drop,.023,.025,0,.072,.631],
    [1.551-drop*.68,.048,.063,0,.053,.93],
    [1.560,.066,.084,0,.032,1.059],[1.576,.08,.085,0,.036,1.038],
    [1.584,.08,.085,0,.036,.847],[1.588,.08,.085,0,.036,.855]],32,
  (q,row,col,u,v)=>{
    const k=Math.min(col,32-col);
    const y=(edge[k]??1.55)+(p.style!=='shaved'&&k===7?.023:0);
    if(row<2)q[1]+=(1-v)*.008+.0018*Math.sin(2.268*col+row);
    if(row>=2) {
      const t=row===2?.36:row===3?.83:1;
      const h=lerp(1.548,y,t)+(row===5?.004:0);
      let r=1;
      while(contours[r][0]<h)r++;
      const a=contours[r-1],b=contours[r],w=(h-a[0])/(b[0]-a[0]);
      const pad=row===2?.012:row===3?.0095:row===4?.006:.002;
      q[0]=(lerp(a[1],b[1],w)+pad)*u;
      q[1]=h+.0016*Math.sin(col*3.534+p.phaseOffset);
      q[2]=lerp(a[4],b[4],w)+(lerp(a[2],b[2],w)+pad)*v+(v>.42?(1-v)*.037:0);
      if(v>.51&&row>=3){
        const skin=depth(Math.abs(q[0]),h);
        q[2]=lerp(q[2],skin+pad,sat((v-.51)*4));
      }
      if(row===5)q[5]=stubble;
    }
    q[3]*=(col%2?.845:1)*(v<0?.776:1);
    q[4]=joint(j,q[1],v);
  },false);
  const centre=g.v(0,1.536-drop,.069,hair,.449,joint(j,1.536-drop,.55));
  for(let i=0;i<32;i++)g.tri(centre,base+(i+1)%32,base+i);
  if(p.role!=='wayfarer')g.detail(()=>whiskers(g,p,j,base));
  // Curl from the philtrum around the corners of the mouth. Attach the
  // roots to the actual upper lip. Only the tips follow the lower jaw.
  const span=1+.474*(p.lipWidth/.0286-1);
  const knots=[[0,1.612,.002],[.005,1.615,.009],[.011,1.615,.011],[.02,1.612,.011],
    [.028,1.609,.012],[.035,1.603,.013],[.04,1.595,.016],[.043,1.585,.013],[.046,1.574,.005]];
  for(const s of [-1,1]){
    let last;
    for(const [t,pad,tone] of [[0,.0006,.671],[.286,.0068,1.179],[.519,.0071,.924],
      [.701,.0096,1.224],[1,.0061,.78],[.91,.0008,.62]]){
      const row=g.xyz.length/3;
      for(let i=0;i<knots.length;i++){
        const [a,b,h]=knots[i],u=i/(knots.length-1),curl=Math.sin(Math.PI*u);
        const x=a*span+(curl*.0034-.0042*u*u)*t;
        const y=b-t*h+(i%2?.00068:-.00043)*t;
        const z=depth(x,y)+pad*(.686+.414*curl);
        g.v(x*s,y,z,hair,(i%2?.891:1.063)*tone,weight(j.head,j.jaw,sat(15*(1.601-y))));
        if(last!==undefined&&i)g.quad(last+i-1,last+i,row+i,row+i-1);
      }
      last=row;
    }
  }
}
