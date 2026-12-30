import { lerp, mix, sat, tint, weight, TAU } from './forms.js';

// Upper edge measured from the front of the chin around to the sideburn.
// The two lower rings hang freely. Above them, join to the wearer's jaw.
const edge=[1.581,1.578,1.584,1.595,1.604,1.618,1.638,1.659,1.648,1.606,1.58,1.565,1.554];
function joint(j,y,v){
  // The roots below the lip belong to the mandible. Fade to the cheek
  // bone above the mouth, and to the fixed sideburn in front of the ear.
  const chin=sat((1.626-y)/.042);
  return weight(j.head,j.jaw,sat((v-.239)/.551)*chin*chin*(3-2*chin));
}

// Most of a tuft lies against the beard. The tip turns out near the
// point of the chin, where the silhouette shows the direction of growth.
function whiskers(g,p,j,base){
  const n=32;
  const close=p.identity==='ivo'||p.identity==='varric';
  for(let k=-9;k<9;k+=g.fineHair?.5:1){
    const wave=Math.sin(7.15*k+p.phaseOffset),curl=Math.cos(4.78*k-p.phaseOffset);
    const stem=tint(p.hair,(p.identity==='varric'?.69:1)+.179*wave);
    const silver=mix(stem,0xb9aa99,.23*sat((p.age-38)/29)*Math.max(0,curl));
    let prev;
    const relief=p.role==='smith'?.0075:.0046;
    const size=5;
    const start=g.xyz.length/3;
    g.locks.push([start,size,6,.581]);
    for(let i=5;i>=0;i--){
      const row=g.xyz.length/3,t=(5-i)/5;
      const span=[.091,.33,.671,.647,.574,.216][i]*(1+.1*wave)*(g.fineHair?.721:1);
      const centre=.5+.096*wave+.27*Math.sin(t*5+curl*2.8)+(close?.24*Math.sin(t*7+k):0);
      for(let h=0;h<size;h++){
        const f=h*.5-1,sweep=t**3*(.45*wave+(p.role==='smith'?-.147:0));
        const a=k+centre+span*f+sweep;
        const col=Math.floor(a),u=a-col,angle=a*TAU/n;
        const left=3*(base+i*n+(col+n)%n),right=3*(base+i*n+(col+n+1)%n);
        const raised=relief*(1-f*f)*(.744+.12*curl+.28*t)-.00094+(g.fineHair?.0014*Math.sin(k*4.1):0)+(close?.0013*wave*t:0);
        const x=lerp(g.xyz[left],g.xyz[right],u)+Math.sin(angle)*raised;
        const y=lerp(g.xyz[left+1],g.xyz[right+1],u)-t**3*(.0029+.00221*wave+.00141*curl);
        const z=lerp(g.xyz[left+2],g.xyz[right+2],u)+Math.cos(angle)*raised;
        const shade=[.414,1.164,1.23,.914,.497][h]*(i===5?.76:i===0?.719:1);
        const root=close&&i>=4?mix(silver,p.skin,i===5?.34:.096):silver;
        g.v(x,y,z,root,shade,joint(j,y,Math.cos(angle)));
      }
      if(prev!==undefined)for(let c=0;c<size-1;c++)g.quad(prev+c,row+c,row+c+1,prev+c+1);
      prev=row;
    }
  }
}

// The first sweep fills the silhouette. Individual locks cross it and
// taper into the beard at the sides. Each point gives lateral position,
// height above 1.6 m, half-width and relief above the skin in mm.
const tam=[
    [[.1,9.6,3,.2],[5,10,4.9,2],[12,10,5.6,3],[21,9,5.9,5],
      [29,5.8,6.1,6],[36,.1,7.7,7],[43,-10,8.2,7],[48,-21,.7,3]],
    [[.4,11,.4,-.1],[3,9,2.7,4],[7,7.5,2.4,7],[14,5.6,.2,5]],
    [[2,11,.4,.5],[9,10,3.5,6],[17,9,4.1,8],[24,5.7,3,8],[32,1,.2,6]],
    [[9,12,.5,.1],[19,10,4.2,7],[29,7,4.8,9],[39,2,4.2,10],[48,-6,.3,6]],
    [[19,8,.3,4],[27,4.9,3.6,9],[35,-2,4.8,12],[39,-12,3.7,11],[43,-20,.3,7]],
    [[25,8,.2,3],[34,2,4.6,9],[42,-4,5.1,11],[47,-13,4,12],[52,-20,.3,8]]
];
// Ivo combs his wide, lighter ends outward into the short beard.
const ivo=[
    [[.1,10.4,3.9,-.2],[4,11.9,4.8,1],[10,11.7,5.3,2.4],[17,10.5,5.5,4],
      [24,8,6,4.4],[31,3.9,6.4,5],[38,-1,7,4],[46,-7,.4,2]],
    [[.2,13,.1,.5],[3.6,11.7,2.4,3.5],[7.8,10.1,2.9,5],[13,6.9,.2,3]],
    [[2.7,14,.1,.2],[7,12.1,3.1,5],[15,10.2,3.2,6],[21,7.6,2.7,6],[26,4.9,.2,5]],
    [[8,14,.6,.4],[15,12.2,3.4,5],[24,9.5,3.5,7],[31,6,3,7],[41,3,.1,6]],
    [[14,10,.4,1],[23,7.5,3.4,7],[30,3,4.2,8],[35,-2.7,4.8,8],[39,-11,.3,5]],
    [[23,11,.3,4],[29,8.3,3.6,7],[37,4.4,5.1,8],[44,2,4,7],[52,3.8,.2,4]],
    [[26,7,.7,3],[33,1.3,3.7,9],[40,-2.8,4.1,10],[45,-4,3.1,8],[50,-7,.2,5]]
];
// A pronounced part at the centre and a clipped, descending edge.
const varric=[
    [[.9,10.7,2.8,.2],[4.7,11.4,4,1],[11,10.4,5.1,2.3],[18,9.7,5.5,4],
      [24,7.3,5.5,4.4],[31,2.1,5.3,5],[37,-6.8,6,6],[41,-15,.3,3]],
    [[1.2,12,.4,.3],[4,10.3,2.3,4],[8.6,9.2,2.6,5],[13,6.3,.3,4]],
    [[3,13,.4,.3],[8,11.7,3,5],[14,9.7,3.4,6],[19.5,7.1,2.4,6],[24,3.5,.2,4]],
    [[7,12,.4,1],[16,11.1,3.6,6],[23,7.6,3.8,7],[30,2,3,7],[35,-4,.4,6]],
    [[17,8,.4,1],[23,7.3,3,7],[29,2.4,3.4,8],[33,-6,3.3,9],[34,-11.6,.2,5]],
    [[23,7,.2,4],[29,4.8,3.1,7],[35,-1,4,8],[39,-7.6,3.5,9],[43,-18,.4,6]]
];

function fitted(g,p,j,depth,[mass,...locks]){
  const cut=[[-1,-.63,.61],[-.36,.62,1.23],[.32,.85,1.29],[1,-.76,.64]];
  for(const s of [-1,1]){
    const tuft=(path,id=0)=>{
      const ink=tint(p.hair,(p.identity==='varric'?.67:1)*(id?.965+.11*Math.sin(id*2.7+s):.61));
      const start=g.xyz.length/3,n=cut.length;
      const tilt=Math.sin(p.phaseOffset+id*2.3+s);
      g.locks.push([start,n,path.length,.51]);
      for(let i=0;i<path.length;i++){
        const [x,y,r,z]=path[i],u=i/(path.length-1);
        for(const [t,k,shade] of cut){
          const X=.001*Math.max(.01,x+t*r*(.64*u-.19)+tilt*u*u);
          const Y=1.6+.001*(y+t*r+u*tilt*.67);
          const Z=depth(X,Y)+.001*(z+k*r*.62);
          g.v(s*X,Y,Z,ink,shade*(.71+.38*Math.sin(Math.PI*u)),weight(j.head,j.smile,.33*sat(x/20)));
        }
        const a=start+i*n;
        if(i)for(let h=0;h<n-1;h++)g.quad(a-n+h,a+h,a+h+1,a-n+h+1);
      }
    };
    tuft(mass);
    g.detail(()=>locks.forEach((path,i)=>tuft(path,i+1)));
  }
}

function moustache(g,p,j,depth){
  if(p.identity==='tam'&&p.role==='smith')return fitted(g,p,j,depth,tam);
  if(p.identity==='ivo'&&p.role==='ferryman')return fitted(g,p,j,depth,ivo);
  if(p.identity==='varric'&&p.role!=='hero')return fitted(g,p,j,depth,varric);
  const king=p.identity==='varric',smith=p.role==='smith',sailor=p.role==='ferryman';
  const scale=king?.831:smith?1.123:sailor?.94:.881;
  const span=1+.578*(p.lipWidth/.0286-1);
  const hair=tint(p.hair,king?.571:.852);
  // Centre of the arch, half-thickness, relief. The last four bands
  // descend into the beard. Keep the lip opening clear at full stretch.
  const curve=[
    [.0002,1.61,.0031,.002],[.0046,1.61,.0054,.0061],
    [.0097,1.609,.0063,.0073],[.0154,1.607,.0065,.008],
    [.0219,1.6045,.0069,.0094],[.0288,1.601,.0073,.0101],
    [.0348,1.597,.0072,.0114],[.0408,1.593,.0062,.0123],
    [.046,1.588,.0047,.0128],[.049,1.583,.00083,.0097]
  ];
  for(const s of [-1,1]){
    const split=king?.00079:-.00041,wave=s*Math.sin(p.phaseOffset);
    const tuft=strand=>{
      const cut=strand===0?[[-1,-.31,.77],[-.574,.751,.906],[-.031,1,1.483],[.689,.69,1.267],[1,-.61,.531]]
        :[[-1,-.162,.674],[-.26,.81,1.411],[.166,1.017,1.372],[1,-.17,.671]];
      const width=strand===0?1:strand===1?.387:strand===2?.327:.14;
      const offset=strand===0?0:strand===1?.376:strand===2?-.236:(strand-4)*.64;
      let last;
      g.locks.push([g.xyz.length/3,cut.length,curve.length,strand?.418:.73]);
      for(let i=0;i<curve.length;i++){
        const row=g.xyz.length/3,u=i/(curve.length-1),[x0,y0,rad,lift]=curve[i];
        const sweep=smith?-.011:king?.002:sailor?.019:.001;
        const X=span*x0+(1-u)*split;
        const Y=y0+(.0016+.00091*wave)*Math.sin(u*Math.PI)+sweep*u**3;
        const dy=strand?.29*Math.sin(5*u+strand)+.127*Math.sin(3*strand+u*3):0;
        for(const [w,k,v] of cut){
          const t=offset+width*w+dy;
          const x=Math.max(0,X+t*rad*(.56*u-.19));
          const y=Y+t*rad*scale;
          const pad=strand>2?.714*lift+rad*(.407*k+.087*Math.cos(u*6+strand)):
            strand?.622*lift+rad*k*.468:.004*sat(.67-t)*u+rad*k*1.277;
          const z=depth(x,y)+pad*(.53+.47*Math.sin(Math.PI*u));
          const shade=(strand===1?1.112:strand===2?.817:strand>2?1.241+.291*Math.sin(strand*4.1+u*4):1)*v*(.673+.374*Math.sin(u*Math.PI));
          g.v(s*x,y,z,hair,shade,weight(j.head,j.smile,.373*Math.sin(u*Math.PI)));
        }
        if(last!==undefined)for(let k=0;k<cut.length-1;k++)g.quad(last+k,row+k,row+k+1,last+k+1);
        last=row;
      }
    };
    tuft(0);
    if(p.role!=='wayfarer')g.detail(()=>{tuft(1);tuft(2);if(g.fineHair){tuft(3);tuft(4);tuft(5);}});
  }
}

export function beard(g,p,j,depth) {
  const jaw=p.jaw*(p.female?.9:1);
  const contours=[
    [1.545,.031,.038,0,.054],[1.558,.049*jaw,.069,0,.04],
    [1.586,.072*jaw,.08,0,.031],[1.62,.082,.092,0,.024],
    [1.65,.088*p.cheek,.1,0,.018],[1.672,.088,.099,0,.016],[1.69,.091,.105,0,.014]
  ];
  const drop=p.role==='smith'?.043:p.identity==='varric'?.017:p.identity==='ivo'?.006:.009+.023*((p.profile?.chin??1)-1);
  const hair=tint(p.hair,p.identity==='varric'?.561:.876),stubble=mix(hair,p.skin,.506),base=g.xyz.length/3;
  g.locks.push([base,32,6,8,true]);
  g.loft(hair,[[1.535-drop,p.identity==='varric'?.015:p.identity==='ivo'?.038:.034,.025,0,.072,.631],
    [1.551-drop*.68,.048,.063,0,.053,.93],
    [1.560,.066,.084,0,.032,1.059],[1.576,.08,.085,0,.036,1.038],
    [1.584,.08,.085,0,.036,.847],[1.588,.08,.085,0,.036,.855]],32,
  (q,row,col,u,v)=>{
    const k=Math.min(col,32-col);
    const trim=p.identity==='ivo'||p.identity==='varric'?[0,0,.003,.008,.005][k]??0:0;
    const y=(edge[k]??1.55)+trim+(p.style!=='shaved'&&k===7?.023:0);
    if(row<2)q[1]+=(1-v)*.008+.0018*Math.sin(2.268*col+row)
      +(p.role==='smith'?.019:0)*(1-u*u)*v;
    if(row>=2) {
      const t=row===2?.36:row===3?.83:1;
      const h=lerp(1.548,y,t)+(row===5?.004:0);
      let r=1;
      while(contours[r][0]<h)r++;
      const a=contours[r-1],b=contours[r],w=(h-a[0])/(b[0]-a[0]);
      const pad=row===2?.012:row===3?.0095:row===4?.005:.00041;
      q[0]=(lerp(a[1],b[1],w)+pad)*u;
      q[1]=h+.0022*Math.sin(col*3.534+p.phaseOffset);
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
  moustache(g,p,j,depth);
}
