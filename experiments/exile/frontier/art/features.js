// Eyelids, sclera, cornea and iris sit at different depths. A lid crosses
// the iris from above while the canthi stay fixed. Ears and smaller marks
// share the same skin and draw as the rest of the portrait.
import { lerp, mix, tint, weight, TAU } from './forms.js';
import { brass } from './cloth.js';

function ribbon(g,old,points,colour,bone){
  const start=g.xyz.length/3;
  for(let i=0;i<points.length;i++){
    const p=points[i];
    const k=g.v(p[0],p[1],p[2],p[5]??colour,p[3],p[4]??bone);
    if(old>=0&&i)g.quad(old+i-1,old+i,k,k-1);
  }
  return start;
}

function eye(g,p,j,s,hairline,depth,n=14){
  const centre=.034*p.eyes,y=1.669,accent=p.emphasis,age=Math.min(1,Math.max(0,(p.age-34)/48));
  const form=p.likeness;
  const reach=.01541+.00187*accent+.00041*form.angle;
  const tilt=.00086+(form.tilt??reach*(p.profile?.tilt??0))+p.brow*.203+.00031*form.slope;
  const open=(form.open??p.profile?.open??1)*(.948+.158*accent-age*.097+.022*form.arch-.012*form.brow);
  const globe=(u,h)=>.1161-.0048*u-.00741*u*u-.00111*h*h;
  const white=0xd5ccc1,corner=mix(p.skin,0x9b5649,.45),lash=mix(0x302122,hairline,.318);
  const rim=Array.from({length:n+1},(_,i)=>{
    const u=i*2/n-1;
    return {u,x:centre+u*reach,k:Math.max(0,1-u*u)**.812};
  });
  const shape=(u,k,upper)=>open*k*(upper?.00439-.00097*u-.00012*u*u:-.00391-.00077*u);
  let strip=-1;
  for(const f of [-1,0,1]){
    const points=rim.map(({x,u,k})=>{
      const h=f?shape(u,k,f>0)*1.18:0;
      return [s*x,y+u*tilt+h,globe(u,f*k),(.374+.594*k)*(f===1?.422:1),
        j.socket,mix(white,corner,(1-k)**2*.774)];
    });
    strip=ribbon(g,strip,points,white,j.socket);
  }

  // The iris has a dark outer rim, a lighter lower arc, a fine ring
  // around the pupil and two reflections on the cornea. The key light
  // comes from the same side of the face for both eyes.
  const pigment=tint(p.iris,1.531+.41*accent),scale=1.033+.168*accent;
  const radius=.00672*scale,centreY=y+.00018;
  const dark=mix(0x14121a,pigment,.106),amber=mix(pigment,0xc6813d,.247);
  // Recess the lower arc so it slips behind the lid when looking down.
  const dome=(dx,dy)=>globe(dx/reach,dy/radius)-Math.max(0,-dy-.0026)*.234;
  let ring;
  for(const [size,ink,lift] of [[1,dark,.00039],[.843,pigment,.00081],[.618,amber,.00111],[.551,0x100f16,.00126]]){
    const row=[];
    for(let i=0;i<=n;i++){
      const u=Math.cos(i*TAU/n),v=Math.sin(i*TAU/n);
      const dx=radius*size*u,dy=radius*size*v;
      const shine=size===1||size<.54?1:.886-.528*v+.202*Math.sin(i*TAU/n*6);
      row.push([s*(centre+dx),centreY+dy,dome(dx,dy)+lift,shine]);
    }
    ring=ribbon(g,ring??-1,row,ink,j.eyes);
  }
  const core=g.v(s*centre,centreY,dome(0,0)+.00134,0x0a0c11,1,j.eyes);
  for(let i=0;i<n;i++)g.tri(ring+i,ring+i+1,core);
  g.bind=j.eyes;
  for(const [cx,cy,r,ink] of [[-.00243,.00144,.00124,0xfff9e7],[.00312,-.00234,.00063,0xabcfcc]]){
    const points=[];
    for(let i=0;i<7;i++){
      const a=i*TAU/7,dx=(cx+r*Math.cos(a))*scale,dy=(cy+r*.924*Math.sin(a))*scale;
      points.push([s*centre+dx,centreY+dy,dome(s*dx,dy)+.00191]);
    }
    g.face(ink,points);
  }
  g.bind=j.head;

  // Both lid margins meet the skin in the corners. Move the upper lash
  // with the eyelid and leave the crease attached below the brow.
  for(const upper of [true,false]){
    const direction=upper?1:-1;
    strip=-1;
    const rimColour=mix(p.skin,corner,.351);
    const crease=tint(p.skin,upper?.399:.908-.161*age);
    const soft=tint(p.skin,upper?.886:1.182);
    for(let layer=0;layer<6;layer++){
      const points=rim.map(({x,u,k})=>{
        const width=upper?.82+.153*accent+.324*u:.61;
        const h=shape(u,k,upper),shift=[0,.00145*width,.00215,.00395,.00529+.00055*form.arch+(form.fold??0),.01192][layer];
        const spread=[0,.00034,.00056,.00162,.00326,.00628][layer];
        const X=x+u*spread;
        const Y=y+u*tilt+h+direction*shift*(.071+.929*k);
        const z=globe(u,k),base=depth(X,Y);
        const depthZ=layer===0?z+.00295:layer===1?z+.00265:layer===2?z+(upper?.00173:.00231):
          layer===3?lerp(base,z+.00206,upper?.619:.741):layer===4?base+.00043:base-.00083;
        // Let the corners taper into the face instead of standing
        // proud of the skin like a flat tab in three-quarter view.
        const weld=Math.min(1,3.8*k);
        const follow=upper?[1,1,.919,.515,.06,0][layer]*k:0;
        const bone=follow?weight(j.head,j.lids,follow):j.head;
        const edge=upper?lash:rimColour;
        const ink=layer<2?edge:layer===2?soft:layer===4?crease:p.skin;
        return [s*X,Y,lerp(base+.00011,depthZ,weld),.81+.19*k,bone,ink];
      });
      strip=ribbon(g,strip,points,p.skin,j.head);
    }
    if(upper){
      for(let i=0;i<6;i++){
        const at=(u,b)=>{
          const k=(1-u*u)**.812,h=shape(u,k,true);
          return [s*(centre+reach*u+(b?.00142:0)),y+u*tilt+h+(b?.00216+.00071*accent:.00041),
            globe(u,k)+(b?.00431:.00312),b?.793:1,weight(j.head,j.lids,k)];
        };
        const u=.108+.138*i;
        g.face(lash,[at(u-.04,0),at(u+.091,0),at(u+.113,1)]);
      }
    }
  }
  // Fit the eyebrow to the ridge. Taper and offset the two arches by
  // less than a millimetre so a speaking face can lift one independently.
  const high=p.brow*.76+(p.role==='raider'?.0038:-.00242)+s*(.00046+.00044*form.slant);
  const w=(p.female?.00464:.00594)*form.brow;
  const height=(dx,dy)=>{
    const t=(dx+.021)/.048;
    return y+dy+high*t+.001*(form.slope*(2*t-1)+form.arch*Math.sin(Math.PI*t));
  };
  const arch=[[-.021,.015,.27],[-.018,.0143,.82],[-.009,.016,1.063],[.002,.018,.866],
    [.011,.019,.725],[.019,.017,.53],[.027,.012,.042]];
  const split=form.mark==='brow'&&(p.identity==='mara'?s===1:s===-1);
  if(split)arch.splice(4,0,[.005, .0185,.782],[.006,.0186,.025],[.0083,.0187,.021],[.0092,.0188,.728]);
  strip=-1;
  for(const f of [0,.45,1]){
    const band=arch.map(([dx,dy,h])=>{
      const x=centre+dx,Y=height(dx,dy)+w*f*h;
      return [s*x,Y,depth(x,Y)+(f===.45?.00287:.00183),f===1?.734:1];
    });
    strip=ribbon(g,strip,band,hairline,j['brow'+s]);
  }
  for(let i=0;i<arch.length-2;i++){
    const [dx,dy,h]=arch[i],x=centre+dx;
    if(split&&dx>.004&&dx<.009)continue;
    const Y=height(dx,dy);
    const at=(u,v)=>[s*u,v,depth(u,v)+.00242,1,j['brow'+s]];
    const lean=.00613*(dx+.021)/.048+.00154;
    g.face(hairline,[at(x,Y),at(x+.00206,Y+.00013),at(x+lean,Y+w*h+.00076)]);
  }
}

function ear(g,p,j,s,lip){
  const ear=mix(p.skin,lip,.451);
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
      row.push([s*x,1.638+.03*v-.002*u,.017-.0147*u-.005*v,.91+.134*v]);
    }
    prev=ribbon(g,prev,row,ink,j.head);
  }
  if(p.role==='ferryman'||p.role==='pilot'&&s<0||p.female&&p.hat!=='helm')
    g.oval(brass,s*.093,1.605,.022,.005,.01,.006,6,4);
}

function dot(g,ink,s,x,y,w,h,depth){
  const point=(u,v)=>[s*u,v,depth(u,v)+.00043];
  g.face(ink,[point(x-w,y),point(x-w*.14,y+h),point(x+w,y+.31*h),point(x+.3*w,y-h)]);
}

function teeth(g,p,j,depth){
  // The top teeth sit behind the upper lip. A narrow curved strip avoids
  // a solid white bar through the corners of an open mouth.
  const enamel=mix(0xd4ad82,0xffefcd,p.age>47?.297:.581);
  const width=p.lipWidth/.0286;
  g.bind=j.teeth;
  for(const s of [-1,1]){
    const x=[0,.00774,.01377,.0186];
    for(let i=0;i<3;i++){
      const left=x[i]*width,right=x[i+1]*width,drop=[.0033,.00287,.00239][i];
      const edge=(u,v)=>{
        const a=lerp(left,right,u);
        const y=1.5968-.0011*i-drop*v;
        return [s*a,y,depth(a,1.59653)+.00093-v*.00021,.472+.333*v];
      };
      g.face(enamel,[edge(0,0),edge(.017,.81),edge(.114,1),
        edge(.87,1),edge(.98,.83),edge(1,0)]);
    }
  }
  g.bind=j.head;
}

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
  const age=Math.min(1,(p.age-30)/37);
  const crease=(a,b,c,intensity,cheek=false)=>{
    let strip=-1;
    for(let i=0;i<=6;i++){
      const u=i/6,v=1-u;
      const x=a[0]*v*v+2*b[0]*v*u+c[0]*u*u;
      const y=a[1]*v*v+2*b[1]*v*u+c[1]*u*u;
      const w=Math.sin(Math.PI*u)*intensity;
      const lift=cheek?weight(j.head,j.smile,.664*u*u):j.head;
      const point=(n,ink)=>{
        const X=x+(cheek?n:0),Y=y+(cheek?0:n);
        return [s*X,Y,depth(X,Y)+.00033,ink*(cheek?.856:.893),lift];
      };
      strip=ribbon(g,strip,[point(-.00043,1),point(0,1-w*age*.58),point(.00046,1+w*age*.117)],p.skin,lift);
    }
  };
  crease([.051,1.668],[.061,1.666],[.066,1.659],1);
  crease([.049,1.664],[.054,1.656],[.06,1.655],.83);
  crease([.024,1.657],[.04,1.65],[.055,1.656],.68);
  if(p.age>=46){
    crease([.001,1.704],[.015,1.708],[.042,1.704],.68);
    crease([.012,1.698],[.008,1.692],[.007,1.682],.71,true);
    crease([.036,1.661],[.05,1.649],[.057,1.652],.64);
  }
  if(p.age>34&&!p.beard)
    crease([.019,1.621],[.033,1.613],[p.lipWidth+.004,1.594],.76,true);
}

export function features(g,p,j,lip,brow,depth){
  teeth(g,p,j,depth);
  g.bind=j.head;
  for(const s of [-1,1]){
    ear(g,p,j,s,lip);
    eye(g,p,j,s,brow,depth);
    const width=1+(p.noseWidth-1)*.703+.048*p.likeness.wing;
    const nostril=mix(lip,0x2d1210,.638);
    const x0=.01093*width,y0=1.62358+.00086*p.likeness.turn;
    const centre=g.v(s*x0,y0,depth(x0,y0)+.00127,nostril,.61,j.head);
    let before;
    for(let k=0;k<=10;k++){
      const u=Math.cos(k*TAU/10),v=Math.sin(k*TAU/10);
      const x=x0+.00411*u*width,y=y0+.00153*v*(1+.18*u)+.00138*u;
      const point=g.v(s*x,y,depth(x,y)+.00106,nostril,.921+.249*u,j.head);
      if(k)g.tri(before,point,centre);
      before=point;
    }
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
    if(p.freckles)for(let i=0;i<11;i++){
      const x=.027+i*.00267+.00243*Math.sin(i*3.822+s),y=1.644+.0067*Math.cos(i*3.563+s);
      const a=.00076+.00041*Math.sin(i*1.91+s);
      dot(g,tint(p.skin,.51),s,x,y,a,a*.896,depth);
    }
    fineLines(g,p,j,s,depth);
  }
  g.bind=j.head;
}
