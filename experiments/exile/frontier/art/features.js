// Eyelids, sclera, cornea and iris sit at different depths. A lid crosses
// the iris from above while the canthi stay fixed. Ears and smaller marks
// share the same skin and draw as the rest of the portrait.
import { lerp, mix, tint, weight, TAU, sat } from './forms.js';
import { brass } from './cloth.js';

// Match the pigment and normal of the triangle underneath a lid or lip.
// The depth projection returns the positive half. All non-central points
// have a paired vertex immediately after them in the decoded surface.
function blend(g,id,sample,amount,sign){
  if(!sample?.length||amount<=0)return;
  for(let j=0;j<3;j++){
    let k=sample[j];
    if(g.xyz[id*3]<0&&g.xyz[k*3])k++;
    sample[j]=k*3;
  }
  const [a,b,c,u,v,w]=sample;
  for(let i=0;i<3;i++){
    const value=g.color[a+i]*u+g.color[b+i]*v+g.color[c+i]*w;
    g.color[3*id+i]=lerp(g.color[3*id+i],value,amount);
  }
  g.blends.push(3*id,a,b,c,u,v,w,amount,sign);
}

function ribbon(g,old,points,colour,bone){
  const start=g.xyz.length/3;
  for(let i=0;i<points.length;i++){
    const p=points[i];
    const k=g.v(p[0],p[1],p[2],p[5]??colour,p[3],p[4]??bone);
    if(p[6])blend(g,k,p[6],p[7],p[8]);
    if(p[9]!=null)for(let m=0;m<3;m++)g.color[3*k+m]*=p[9];
    if(old>=0&&i)g.quad(old+i-1,old+i,k,k-1);
  }
  return start;
}

// The crease, lashes and tear line share an aperture. Each corner is
// attached to the cheek. Only the centre of the upper lid travels the
// full distance when the eye closes.
function eye(g,p,j,s,hairline,depth,n=16){
  const first=g.xyz.length/3;
  const centre=.034*p.eyes,y=1.669,age=sat((p.age-30)/40);
  const form=p.likeness;
  const reach=.01571+.00041*form.angle;
  const cant=.83*(form.tilt??reach*(p.profile?.tilt??.038))+.00042+.000137*form.slope;
  const open=p.eyeHeight*(.96+s*.018*form.slant);
  const angle=t=>Math.max(0,1-t*t)**.715;
  const arch=(u,top)=>open*(top?.531-.123*u-.076*u*u:-.414-.072*u+.111*u*u);
  const inset=.00136+.00016*form.slope+.00031*age;
  const globe=(u,v)=>.11483-inset-.00437*u-.0064*u*u-.00096*v*v;
  const pink=mix(p.skin,0xb65b53,.47),ivory=mix(0xe8e4db,pink,.143);
  const lash=mix(0x110e18,hairline,p.age>48?.327:.097);
  const rim=Array.from({length:n+1},(_,i)=>{
    const u=i*2/n-1;
    return {u,x:centre+u*reach,k:angle(u)};
  });
  let strip=-1;
  for(const f of [-1,0,1]){
    const points=rim.map(({x,u,k})=>{
      const h=f?arch(u,f>0)*k*1.072:0;
      // Shadow from the upper lid, warmth at the tear duct. Keep the
      // corners darker than the iris highlights even on the widest cut.
      const shade=f===1?.117:f===0?.61:.436;
      const duct=Math.max((1-k)**1.26,.76*sat((-u-.54)/.34));
      return [s*x,y+u*cant+h,globe(u,f*k),(.275+.662*k)*shade,j.socket,mix(ivory,pink,duct)];
    });
    strip=ribbon(g,strip,points,ivory,j.socket);
  }

  // The pupil sits under the upper lid. Keep its dark rim, lighter
  // lower iris and the two small reflections on the same corneal dome.
  const radius=.00659,mid=y+.00058,cx=centre-.0004;
  const pigment=tint(p.iris,1.56),amber=mix(pigment,0xc69857,.214);
  const outer=mix(0x0e0b14,pigment,.057),black=0x0c0a13;
  const dome=(dx,dy)=>globe((dx+cx-centre)/reach,dy/radius)
    -.00121*(Math.abs(dy)/radius)**4;
  let ring;
  for(const [size,ink,lift] of [[1,outer,.00067],[.784,pigment,.00097],[.631,amber,.00123],[.538,black,.00129]]){
    const row=[];
    for(let i=0;i<=n;i++){
      const u=Math.cos(i*TAU/n),v=Math.sin(i*TAU/n);
      const dx=radius*size*u,dy=radius*size*v;
      const value=ink===black||ink===outer?1:.698-.552*v+.139*Math.cos(7*i*TAU/n+size);
      row.push([s*(cx+dx),mid+dy,dome(dx,dy)+lift,value]);
    }
    ring=ribbon(g,ring??-1,row,ink,j.eyes);
  }
  const core=g.v(s*cx,mid,dome(0,0)+.00154,black,1,j.eyes);
  for(let i=0;i<n;i++)g.tri(ring+i,ring+i+1,core);
  g.bind=j.eyes;
  for(const [u,v,r,ink] of [[-.362,.229,.178,0xfff9e6],[.451,-.381,.095,0x9ed1ea]]){
    const points=[];
    for(let i=0;i<7;i++){
      const a=i*TAU/7,dx=radius*(u+r*Math.cos(a)),dy=radius*(v+r*.834*Math.sin(a));
      points.push([s*cx+dx,mid+dy,dome(s*dx,dy)+.00184,ink===0xfff9e6?1.284:.427]);
    }
    g.face(ink,points);
  }
  g.bind=j.head;

  const middle=g.xyz.length/3;
  g.tones.push([first,middle,2]);
  const rimColour=mix(p.skin,pink,.418);
  const shadow=mix(tint(p.skin,.48),0x31161e,.28);
  for(const upper of [true,false]){
    const direction=upper?1:-1;
    strip=-1;
    const crease=upper?shadow:tint(p.skin,.969-.204*age);
    const soft=tint(rimColour,upper?.912:1.088);
    const roll=tint(p.skin,upper?.755:.884);
    for(let layer=0;layer<7;layer++){
      const points=rim.map(({x,u,k})=>{
        const width=upper?(p.female?.882:.72)+.268*u:.261;
        const fold=.00533+.000173*form.arch+(form.fold??0)-age*.00067;
        const shift=upper?[0,.00137*width,.0022*width,.00174+fold*.372,fold,fold+.00362,.01444][layer]
          :[0,.00068,.00151,.00352,.00633,.00983,.01455][layer];
        const spread=[0,.00068,.00102,.00143,.00238,.00469,.00617][layer];
        const X=x+u*spread,Y=y+u*cant+arch(u,upper)*k+direction*shift*(.097+.903*k);
        const sample=layer>1?[]:null;
        const z=globe(u,k),base=depth(X,Y,sample);
        const plane=layer===0?z+.00293:layer===1?z+.00316:layer===2?z+.00314:
          layer===3?z+.00251:layer===4?Math.max(base+.00068,z+.00061):
          layer===5?base+.00021:base-.00116;
        const weld=Math.min(1,3.44*k);
        const follow=(upper?[1,1,.887,.47,.104,.038,0]:[.535,.536,.541,.571,.67,.83,1])[layer]*k;
        const bone=weight(j.head,upper?j.lids:j.cheek,follow);
        const edge=upper?mix(lash,pink,.62*sat((-u-.48)/.52)):layer===0?mix(lash,pink,.415):mix(soft,ivory,.105*k*k);
        const ink=layer<2?edge:layer===2?rimColour:layer===3?roll:layer===4?crease:layer===5?tint(p.skin,.912):tint(p.skin,.808);
        const soften=upper?[0,0,.119,.301,.166,.919,1]:[0,0,.37,.79,.964,1,1];
        const amount=1-(1-soften[layer])*weld;
        return [s*X,Y,lerp(base+.0002,plane,weld),.66+.34*k,bone,ink,sample,amount,s*direction];
      });
      strip=ribbon(g,strip,points,p.skin,j.head);
    }
    if(upper){
      const at=(u,tip)=>{
        const k=angle(u);
        return [s*(centre+reach*u+(tip?.0022:0)),y+u*cant+arch(u,true)*k+(tip?(p.female?.00164:.00113)+.00039*Math.sin(u*14):.00043),
          globe(u,k)+(tip?.00412:.00338),tip?1.12:1,weight(j.head,j.lids,k)];
      };
      for(let i=0;i<7;i++){
        const u=.153+.116*i+.012*Math.cos(i*2.679);
        g.face(lash,[at(u-.038,0),at(u+.041,0),at(u+.137,1)]);
      }
    }
  }
  g.tones.push([middle,g.xyz.length/3,1]);
  brow(g,p,j,s,centre,hairline,depth);
}

function brow(g,p,j,s,centre,hairline,depth){
  const f=p.likeness,y=1.669;
  const height=.01626+.00117*f.slant*s+(p.female?.00014:-.00245);
  const w=(p.female?.00794:.00914)*f.brow;
  const arch=.00139+.00121*f.arch+.000969*f.slant*s;
  const tip=p.brow*.403+.00103*f.slope+(p.role==='raider'?.0052:0);
  const arc=t=>y+height+t*(tip+.0017)+Math.sin(t*2.571-.09)*arch-.0081*t**5;
  const map=[[0,.01],[.063,.54],[.163,.84],[.314,.976],[.53,.919],[.71,.716],[.794,.469],[.923,.179],[1,.001]];
  const split=f.mark==='brow'&&(p.identity==='mara'?s===1:s===-1);
  if(split)map.splice(5,0,[.571,.846],[.607,.091],[.624,.069],[.658,.707]);
  let strip=-1;
  for(const r of [0,.29,.691,1]){
    const band=map.map(([t,h])=>{
      const x=centre-.0219+.0521*t+.00197*r;
      const Y=arc(t)+w*h*(r-.317)+.00046*Math.cos(21*t+s);
      const sample=[],z=depth(x,Y,sample);
      const ink=r===1?1.21:r===0?.691:.911;
      const feather=sat(1.09-h*1.37)+(r===1?.537:r===0?.476:0);
      return [s*x,Y,z+(r===0||r===1?.00071:.00182),ink,null,null,sample,Math.min(.862,feather),s];
    });
    strip=ribbon(g,strip,band,hairline,j['brow'+s]);
  }
  // Short upright hairs turn gradually toward the temple. Root each in
  // the brow and fade its tip into the tapered tail.
  const accent=tint(mix(hairline,p.hair,.168),1.148);
  for(let i=0;i<21;i++){
    const t=.041+.0378*i+.0057*Math.sin(4*i+s);
    if(split&&t>.478&&t<.585)continue;
    const x=centre-.0219+.0521*t,Y=arc(t);
    const h=w*(.916-.68*t*t)*(.584+.416*sat(t/.136));
    const lean=.0071*t+.00233+.00059*Math.sin(5*i);
    const y=Y-h*(.157+.107*Math.sin(i*2.39+s));
    const end=Y+h*(.584+.125*Math.cos(21*t+s))-.0031*t;
    const ink=i%3?hairline:accent;
    const at=(u,v,z,k)=>[s*u,v,depth(u,v)+z,k,j['brow'+s]];
    g.face(ink,[at(x,y,.00177,.718),at(x+.00117,y+.00029,.00192,.762),at(x+lean,end,.00207,1.21)]);
  }
}

function ear(g,p,j,s,lip){
  const ear=mix(p.skin,lip,.517);
  const first=g.xyz.length/3;
  g.oval(p.skin,s*.085,1.637,.014,.013,.027,.015,8,5);
  // From upper helix down behind the lobe, around the tragus and back.
  // The bowl is nearer the cheek than the rim, giving a visible notch.
  const edge=[[.02,1.048],[.65,1.001],[1.056,.742],[1.14,.281],
    [.931,-.143],[.57,-.632],[.214,-.955],[-.303,-1.02],[-.697,-.72],
    [-.624,-.353],[-.902,-.16],[-.679,.118],[-.804,.604],[-.501,.922]];
  let prev=-1;
  for(const [fraction,dx,ink] of [[1,-.006,ear],[.928,.002,p.skin],[.76,.004,p.skin],
    [.582,.001,lip],[.392,.0031,ear],[.034,-.0035,tint(ear,.394)]]){
    const row=[];
    for(let k=0;k<=edge.length;k++){
      const [a,b]=edge[k%edge.length];
      const v=fraction*b-.214*(1-fraction),u=fraction*a-.267*(1-fraction);
      const x=.094+dx+.0084*u+.0039*v;
      row.push([s*x,1.638+.03*v-.002*u,.019-.0147*u-.005*v,.893+.179*v]);
    }
    prev=ribbon(g,prev,row,ink,j.head);
  }
  g.tones.push([first,g.xyz.length/3,1]);
  if(p.role==='ferryman'||p.role==='pilot'&&s<0||p.female&&p.hat!=='helm')
    g.oval(brass,s*.093,1.605,.022,.005,.01,.006,6,4);
}

function dot(g,ink,s,x,y,w,h,depth){
  const point=(u,v)=>[s*u,v,depth(u,v)+.00044];
  g.face(ink,[point(x-w,y),point(x-w*.14,y+h),point(x+w,y+.31*h),point(x+.3*w,y-h)]);
}

// Build both curved lip margins around one shared opening. The upper
// edge stays on the skull and the lower edge follows the hinge. Their
// endpoints share the same smiling muscle even at full jaw travel.
// The carrier's head has ten lip samples in the half mesh. Painting
// them directly colours whole triangles down to the chin. Fit a narrow
// ribbon to the face instead. Its seam opens with the actual jaw.
function streetLips(g,p,j,lip,depth){
  let strip=-1;
  const dark=mix(0x321b20,p.skin,.037);
  for(let i=-5;i<=5;i++){
    const u=i*.2,w=1-u*u,x=p.lipWidth*u;
    const y=1.597+.86*p.smile*u*u+.00067*Math.cos(7*u);
    const height=w*p.lipHeight*(p.female?1:.823);
    const point=(dy,lift,ink,shade,bone)=>{
      const v=y+dy;
      return [x,v,depth(Math.abs(x),v)+lift,shade,weight(bone,j.smile,u*u),ink];
    };
    const bow=.00126*Math.cos(8*u);
    strip=ribbon(g,strip,[
      point(height*(.00571-bow),.00158,lip,.823,j.head),
      point(.00112*w,.00248,lip,.695,j.head),
      point(.00084*w,.00237,dark,.594,j.head),
      point(-.00089*w,.00232,dark,.584,j.jaw),
      point(-.00123*w,.00242,lip,.961,j.jaw),
      point(-.00653*height,.00159,lip,1.134,j.jaw),
    ],lip,j.head);
  }
}

// Guild carriers store parcels in the same drawable range. Reuse the
// eyelid and iris construction with fewer angular samples.
export function streetFeatures(g,p,j,lip,brow,depth){
  g.bind=j.head;
  streetLips(g,p,j,lip,depth);
  for(const s of [-1,1]){
    g.oval(p.skin,s*.085,1.64,.017,.014,.029,.016,6,4);
    eye(g,p,j,s,brow,depth,6);
    g.bind=j.head;
    dot(g,mix(lip,0x2d1210,.638),s,.0104,1.623,.0042,.0015,depth);
  }
}

// Two sides of an age line need a shadow and a much softer highlight.
// Fit the strip to the actor's relief, including the animated mouth corner.
function fineLines(g,p,j,s,depth){
  if(p.age<=30)return;
  const age=sat((p.age-20)/39);
  const side=p.likeness.slant*s;
  const start=g.xyz.length/3;
  const crease=(a,b,c,intensity,cheek=false)=>{
    let strip=-1;
    for(let i=0;i<=8;i++){
      const u=i/8,v=1-u;
      const x=a[0]*v*v+2*b[0]*v*u+c[0]*u*u;
      const y=a[1]*v*v+2*b[1]*v*u+c[1]*u*u+side*.0012*v;
      const w=Math.sin(Math.PI*u)*intensity;
      const lift=cheek?weight(j.head,j.smile,.73*u*u):j.head;
      const point=(n,value)=>{
        const X=x+(cheek?n:0),Y=y+(cheek?0:n),hit=[];
        return [s*X,Y,depth(X,Y,hit)+.00061,1,lift,p.skin,hit,1,-s,value];
      };
      strip=ribbon(g,strip,[point(-.00142,1),point(-.00079,1+w*age*.147),
        point(0,1-w*age*.382),point(.00151,1)],p.skin,lift);
    }
  };
  crease([.052,1.669],[.061,1.666],[.068,1.659],1);
  crease([.051,1.665],[.054,1.656],[.064,1.655],.83);
  crease([.022,1.659],[.039,1.647],[.056,1.657],.87);
  if(p.age>=44){
    crease([.001,1.704],[.015,1.708],[.042,1.704],.814);
    crease([.001,1.713],[.018,1.717],[.05,1.715],.721);
    crease([.012,1.698],[.008,1.692],[.007,1.682],.71,true);
    crease([.036,1.661],[.05,1.649],[.057,1.652],.64);
  }
  g.tones.push([start,g.xyz.length/3,1]);
}

export function features(g,p,j,lip,brow,depth,sideBias,age){
  g.bind=j.head;
  for(const s of [-1,1]){
    ear(g,p,j,s,lip);
    eye(g,p,j,s,brow,depth);
    const mark=p.likeness.mark;
    if(mark==='mole'&&s<0)dot(g,tint(p.skin,.273),s,.047,1.634,.00182,.00171,depth);
    if(mark==='lip'&&s>0)dot(g,tint(p.skin,.294),s,.026,1.614,.00147,.00141,depth);
    if(mark==='cheek'&&s<0){
      let strip=-1;
      for(let i=0;i<=7;i++){
        const u=i/7,x=.055+.007*u,y=1.645-.019*u;
        const at=(d,f)=>[s*(x+d),y,depth(x+d,y)+.00069,1+f*Math.sin(Math.PI*u)];
        strip=ribbon(g,strip,[at(-.0013,-.26),at(0,.41),at(.0011,.08)],p.skin,j.head);
      }
    }
    if(p.freckles){
      for(let i=0;i<14;i++){
        const x=.019+i*.0032+.00547*Math.sin(i*3.822+s+p.phaseOffset);
        const y=1.644+.0087*Math.cos(i*3.563+s+p.phaseOffset);
        const a=.000644+.00037*Math.sin(i*1.91+s);
        dot(g,tint(p.skin,.648+.11*Math.sin(i*4.42)),s,x,y,a,a*.842,depth);
      }
    }
    fineLines(g,p,j,s,depth);
  }
  g.bind=j.head;
}
