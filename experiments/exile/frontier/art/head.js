import { mix, tint, weight, TAU } from './forms.js';
import { brass, dark, iron, steel, linen } from './cloth.js';
import { sculpt, balance } from './appearance.js';
import { portrait } from './portrait.js';
import { beard } from './beard.js';
import { tradeCap } from './caps.js';
import { strawHat, circlet, barley } from './regalia.js';

function features(g,p,j){
  let depth;
  if(p.role==='wayfarer')depth=portrait(g,p,j,'street');
  else{
    g.distant(()=>portrait(g,p,j,'distant'));
    g.detail(()=>{depth=portrait(g,p,j);});
  }
  if(p.beard){
    const start=g.xyz.length/3;
    beard(g,p,j,depth);
    g.tones.push([start,g.xyz.length/3,3]);
  }
}

// A short sweep follows the direction of growth. Each cross section gives
// width, height above the scalp and value from the root shadow to the crest.
// Use solid sections where a curl or braid can be seen from behind.
const ridge=[[-1,-.417,.64],[-.662,.664,1.136],[-.092,.957,1.376],[.591,.696,1.019],[1,-.416,.517]];
const wisp=[[-1,-.397,.629],[-.417,.75,1.174],[.213,.957,1.397],[1,-.34,.648]];
const rope=[[-.936,-.34,.779],[-.724,.604,1.102],[.041,.986,1.241],[.904,.431,.942],[.703,-.709,.724],[-.276,-.965,.682]];

function axes(knots,i,normal){
  const a=knots[Math.max(0,i-1)],b=knots[Math.min(knots.length-1,i+1)];
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const [u,v,w]=normal;
  let x=v*dz-w*dy,y=w*dx-u*dz,z=u*dy-v*dx;
  const r=Math.hypot(x,y,z)||1,t=Math.hypot(dx,dy,dz)||1;
  x/=r;y/=r;z/=r;
  return [x,y,z,(dy*z-dz*y)/t,(dz*x-dx*z)/t,(dx*y-dy*x)/t];
}

// Cut the corners of loose waves to keep the silhouette rounded in
// profile. Leave weighted lengths alone so joins stay at their bones.
function smooth(knots){
  const result=[knots[0]];
  for(let i=1;i<knots.length;i++){
    const a=knots[Math.max(0,i-2)],b=knots[i-1],c=knots[i],d=knots[Math.min(i+1,knots.length-1)];
    // Halfway point on a uniform Catmull–Rom segment. Preserve the
    // artist's control points, including each tapered end.
    result.push(b.map((v,k)=>(9*(v+c[k])-a[k]-d[k])/16),c);
  }
  return result;
}

function lock(g,hair,knots,normal=null,cut=ridge,relief=.484){
  if(cut!==rope&&knots[0][1]>1.704&&!knots.some(row=>row.length>4))knots=smooth(knots);
  const m=cut.length,solid=cut===rope;
  g.locks.push([g.xyz.length/3,m,knots.length,solid?1:.614,solid]);
  let prev;
  for(let i=0;i<knots.length;i++){
    const [x,y,z,r,joint]=knots[i];
    const [X,Y,Z,nx,ny,nz]=axes(knots,i,normal??[x,Math.max(0,y-1.694),z-.012]);
    const row=g.xyz.length/3,t=i/(knots.length-1);
    const shade=solid?.967:.588+.473*Math.sin(Math.PI*t)**.49;
    for(const [f,k,s] of cut){
      const u=r*f,v=r*relief*k;
      const point=g.v(x+X*u+nx*v,y+Y*u+ny*v,z+Z*u+nz*v,hair,shade*s,joint);
      if(g.sheen)g.sheen[point]=s>1.2?7:1;
    }
    if(i){
      for(let j=0;j<m-1;j++)g.quad(prev+j,row+j,row+j+1,prev+j+1);
      if(solid)g.quad(prev+m-1,row+m-1,row,prev);
    }else if(solid)g.cap(row,m,true);
    prev=row;
  }
  if(solid)g.cap(prev,m,false);
}

// The first ring sits inside the skin. Pull the second ring up at the
// temples, then sweep it behind each ear. The lower edge tucks under at the nape.
// y at ear, x and z radii, rise at the brow, drop at the back.
const hairline=[
  [1.67,.08,.082,0,0],[1.656,.095,.107,0,0],
  [1.677,.099,.112,.068,.041],[1.707,.102,.113,.045,.024],
  [1.749,.099,.108,.027,.01],[1.777,.085,.093,.015,.005],
  [1.798,.061,.069,.008,0],[1.81,.031,.04,.002,0],[1.814,.003,.004,0,0]
];

function cap(g,p){
  const {hair,style,hat,phaseOffset}=p;
  const tied=style==='bun'||style==='braid',curled=style==='curls';
  const covered=hat!=='none',hood=hat==='hood';
  const base=tint(hair,.761);
  function surface(n,near){
    const start=g.xyz.length/3;
    g.locks.push([start,n,hairline.length-(near?0:1),9,true]);
    const crown=hood?-.023:covered?-.007:curled&&!near?.018:0;
    const thickness=curled&&!covered?near?.004:.016:0;
    for(let i=0;i<hairline.length;i++){
      if(!near&&i===7)continue;
      const [h,rx,rz,front,back]=hairline[i];
      const row=g.xyz.length/3,t=i/(hairline.length-1);
      for(let j=0;j<n;j++){
        const a=j*TAU/n;
        const turn=tied?-.329*Math.sin(a):.287;
        const angle=a+turn*Math.sin(3.66*t)+.018*Math.sin(4*a+5*t);
        const u=Math.sin(angle),v=Math.cos(angle);
        const furrow=near?.69*Math.cos(12*a+.67*Math.sin(4*a+6*t))+
          .31*Math.sin(19*a-7*t):curled?Math.sin(7*a-t):0;
        const rise=(curled?.0062:.0027)*furrow*(1-t);
        const tuck=i===1?.015:i===2?.006:0;
        const pad=rise+thickness*(1-.61*t);
        const x=u*(rx+pad+Math.max(0,-v)*(.003-tuck*.33));
        const z=.014+v*(rz+pad+(v>0?.017*u*u*(1-t*t):.003*(1-t)-tuck));
        const height=i<2?1.656+(v>0?.076*v**.687:.044*v)+.003*u+(i?0:.011)-
          .008*Math.max(0,1-Math.abs(u-.1)*6)*Math.max(0,v):h+(v>0?front:back)*v;
        const y=height+rise+.003*Math.sin(4*a+t*3+phaseOffset)*(1-t)+crown*t;
        const tone=(.91+furrow*.326+.099*Math.sin(4*a+1.39*t))*(i<2?.646:i===2?.83:1);
        g.v(x,y,z,base,tone);
      }
      if(row!==start)g.stitch(row-n,row,n);
    }
    g.cap(g.xyz.length/3-n,n,true);
  }
  if(covered)surface(20,false);
  else{
    g.distant(()=>surface(16,false));
    g.detail(()=>surface(36,true));
  }
}
// A deep side part. Broad waves cross above the temple, then split into
// progressively finer locks as they descend across the forehead.
const crop=[
  [[.018,1.795,.022,.004],[.013,1.81,.048,.015],[-.021,1.807,.074,.022],
    [-.054,1.783,.095,.021],[-.074,1.756,.097,.02],[-.087,1.724,.079,.012],[-.092,1.706,.065,.001]],
  [[.034,1.798,.038,.004],[.024,1.804,.072,.016],[-.002,1.794,.099,.02],
    [-.044,1.775,.113,.021],[-.066,1.752,.111,.016],[-.075,1.727,.095,.009],[-.087,1.718,.086,.001]],
  [[.04,1.795,.047,.004],[.032,1.79,.084,.016],[.011,1.777,.115,.019],
    [-.027,1.759,.124,.02],[-.049,1.739,.117,.016],[-.057,1.716,.113,.009],[-.073,1.703,.107,.001]],
  [[.045,1.78,.071,.004],[.033,1.767,.107,.012],[.016,1.751,.123,.018],
    [-.014,1.741,.127,.015],[-.037,1.725,.123,.009],[-.048,1.706,.116,.001]],
  [[.043,1.763,.087,.004],[.034,1.748,.115,.009],[.012,1.737,.125,.011],
    [-.006,1.728,.126,.006],[-.014,1.714,.123,.001]],
  [[.039,1.79,.051,.006],[.054,1.787,.08,.018],[.072,1.768,.092,.019],
    [.086,1.747,.085,.016],[.094,1.724,.072,.009],[.098,1.714,.054,.001]],
  [[.041,1.784,.058,.005],[.045,1.771,.095,.015],[.056,1.747,.113,.018],
    [.074,1.722,.1,.011],[.086,1.706,.078,.001]],
  [[.041,1.763,.095,.004],[.042,1.74,.118,.01],[.053,1.72,.118,.009],
    [.069,1.706,.107,.005],[.071,1.695,.102,.001]]
];

function sidePart(g,p){
  const flip=p.role!=='hero'&&p.phaseOffset>Math.PI;
  const high=Math.min(.012,Math.max(0,(p.age-35)*.00043));
  for(let i=0;i<crop.length;i++){
    const points=crop[i].map(([x,y,z,r])=>[flip?-x:x,y+high*(1.802-y)*9,z,r]);
    lock(g,tint(p.hair,i%2?.912:1.169),points);
  }
  const s=flip?-1:1;
  lock(g,tint(p.hair,1.136),[
    [.02*s,1.762,.101,.002],[.01*s,1.745,.126,.004],
    [-.011*s,1.733,.129,.004],[-.029*s,1.722,.127,.003],
    [-.035*s,1.709,.123,.002],[-.034*s,1.698,.121,.0005]
  ],null,wisp);
}

// The part continues from the crown to a widow's peak. Each lock starts
// in the scalp, rolls over the part and disappears behind the nearer ear.
function centrePart(g,p){
  const {hair,style,phaseOffset}=p;
  const loose=style==='long',high=p.age>48?.006:0;
  const part=loose?-.021:p.identity==='oda'?.002:style==='bun'?.013:-.008;
  for(const s of [-1,1]){
    for(let i=0;i<=4;i++){
      const d=i/4,a=Math.PI*.5*d;
      const y=1.737+.074*Math.cos(a)+high;
      const z=.021+.103*Math.sin(a);
      const x=part*(.48+.52*d)-.0041*s;
      const wave=Math.sin(4.528*i+s+phaseOffset);
      const roll=.005*wave,fall=(s*part<0?.011:0)*d*d;
      const size=.021+.0023*wave;
      lock(g,tint(hair,.984+.174*wave),[
        [x, y-.009, z-.005,.003],
        [x+.012*s,y+.005,z+.008,.011],
        [x+.034*s,y+.004-.013*(1-d),z+.011+roll,size*.86],
        [x*.42+.063*s,1.794-.053*d-fall*.54,.052+.065*d+roll,size],
        [.089*s,1.767-.049*d-fall,.052+.045*d,size*1.093],
        [.103*s,1.739-.041*d,.026+.036*d,size*.862],
        [.102*s,1.726-.043*d,-.021+.026*d,size*.685],
        [.088*s,1.706-.048*d,-.056+.028*d,.002]
      ],null,ridge,.481);
    }
    const offset=s*part<0?.012:0;
    lock(g,tint(hair,.812),[
      [part+.003*s,1.743+high,.119,.003],[part*.77+.024*s,1.742+high-offset,.134,.009],
      [.053*s,1.731+high-offset,.123,.011],[.075*s,1.712-offset,.105,.008],
      [.083*s,1.687-offset,.078,.005],[.086*s,1.651-offset,.062,.001]
    ],null,wisp,.52);
    if(!['sefa','oda','ren'].includes(p.identity)&&(loose||s*part<0)){
      lock(g,tint(hair,1.132),[
        [.012*s,1.748,.12,.0014],[.034*s,1.729+high,.131,.0036],
        [.057*s,1.717+high,.12,.0047],[.067*s,1.704,.11,.0049],
        [.069*s,1.688,.111,.0027],[.075*s,1.676,.1,.00046]
      ],null,wisp,.541);
      lock(g,tint(hair,1.214),[
        [.059*s,1.724,.107,.003],[.079*s,1.702,.096,.0048],
        [.084*s,1.682,.086,.0027],[.081*s,1.658,.082,.0019],
        [.085*s,1.642,.075,.00042]
      ],null,wisp);
    }
  }
}

// The first residents have distinct ways of tying their hair. Keep these
// details off the distant silhouette and out of the traveller's fittings.
function looseEnds(g,p){
  const {identity,hair}=p;
  if(identity==='nell'){
    // A curl in front of her left ear and a much shorter one by the part.
    lock(g,tint(hair,1.179),[
      [.018,1.77,.102,.003],[.037,1.75,.122,.012],[.059,1.729,.124,.012],
      [.069,1.705,.111,.009],[.066,1.688,.115,.006],
      [.056,1.683,.117,.003],[.052,1.69,.119,.0006]
    ],null,ridge,.718);
    lock(g,tint(hair,.938),[
      [.033,1.745,.111,.002],[.062,1.713,.114,.005],[.076,1.691,.099,.004],
      [.071,1.669,.106,.002],[.073,1.664,.105,.0004]
    ],null,wisp);
    lock(g,tint(hair,1.231),[
      [.007,1.76,.117,.001],[.008,1.742,.134,.006],[-.001,1.732,.136,.006],
      [-.015,1.723,.133,.003],[-.017,1.713,.129,.0004]
    ],null,wisp);
  }else if(identity==='ren'){
    // A long part, with one lock coming free over the ear.
    for(const s of [-1,1]){
      lock(g,tint(hair,1.121),[
        [-.023,1.77,.111,.003],[.014*s-.019,1.739,.131,.011],
        [.034*s,1.718,.136,.012],[.059*s,1.708,.113,.009],
        [.071*s,1.688,.102,.005],[.074*s,1.665,.099,.001]
      ],null,ridge,.52);
    }
    lock(g,tint(hair,1.251),[
      [.024,1.732,.123,.002],[.05,1.706,.129,.007],
      [.061,1.689,.117,.006],[.074,1.666,.108,.005],
      [.081,1.623,.093,.0043],[.079,1.59,.093,.003],
      [.073,1.572,.098,.0006]
    ],null,wisp);
    lock(g,tint(hair,.783),[
      [-.027,1.754,.116,.002],[-.014,1.73,.138,.004],[.011,1.712,.143,.006],
      [.041,1.701,.137,.0035],[.054,1.69,.121,.00049]
    ],null,wisp);
  }else if(identity==='oda'){
    for(const s of [-1,1]){
      const d=s===1?.012:0;
      lock(g,tint(hair,1.13),[
        [.019*s,1.768,.101,.002],[.053*s,1.745,.121,.009],
        [.078*s,1.717,.107,.008],[.086*s,1.687,.09,.006],
        [.083*s,1.668,.093,.005],[.078*s,1.648-d,.094,.003],
        [.082*s,1.634-d,.088,.002],[.091*s,1.626-d,.083,.0004]
      ],null,wisp);
      lock(g,tint(hair,.961),[
        [.036*s,1.735,.116,.002],[.071*s,1.712,.117,.003],
        [.081*s,1.681,.103,.0021],[.076*s,1.648,.101,.0004]
      ],null,wisp);
    }
  }else if(identity==='sefa'){
    // Two smaller plaits feed the braid above the nape. The three
    // strands swap places twice on the way past each temple.
    for(const s of [-1,1])for(let k=0;k<3;k++){
      const line=[];
      for(let i=0;i<=18;i++){
        const t=i/18,a=t*2.074+.019;
        const phase=(t*1.86+k/3)*TAU;
        const u=Math.sin(phase),pad=.0041*Math.sin(2*phase);
        const radius=.0074*(.097+.903*Math.sin(t*Math.PI)**.337);
        const y=1.746-.056*Math.sin(t*2.117)-.024*t+.0072*u;
        line.push([-.009*(1-t)+s*(.105+pad)*Math.sin(a),y,.029+(.116+pad)*Math.cos(a),radius]);
      }
      lock(g,tint(hair,.822+.249*k),line,null,wisp,.946);
    }
  }
}

function swept(g,p){
  const {hair,phaseOffset}=p;
  const s=p.role==='hero'||phaseOffset<Math.PI?-1:1;
  const trim=p.role==='hero'&&p.age<40;
  if(!trim&&p.hat==='none'&&p.style!=='curls')return;
  if(p.hat==='hat'){
    // The wide brim holds the roots down. A short curl crosses one
    // temple and a loose strand falls free on the side of the plait.
    for(const side of [-1,1]){
      const h=side<0?0:.009;
      lock(g,tint(hair,.891),[
        [.044*side,1.725,.114,.003],[.059*side,1.708,.123,.012],
        [.077*side,1.697,.106,.013],[.082*side,1.678,.092,.009],
        [.079*side,1.658,.096,.005],[.084*side,1.644,.085,.0014]
      ],null,ridge,.529);
      lock(g,tint(hair,1.23),[
        [.061*side,1.705,.118,.003],[.077*side,1.688,.108,.0042],
        [.083*side,1.667,.1,.0049],[.078*side,1.645-h,.095,.0039],
        [.083*side,1.627-h,.086,.003],[.089*side,1.626-h,.081,.00055]
      ],null,wisp,.617);
    }
    lock(g,tint(hair,1.16),[
      [-.009,1.722,.115,.002],[-.027,1.708,.131,.004],[-.051,1.702,.125,.005],
      [-.066,1.698,.113,.0022],[-.076,1.687,.102,.00033]
    ],null,wisp);
    return;
  }
  const d=p.style==='curls'?.014:0;
  const sway=d*.703;
  lock(g,tint(hair,1.129),[
    [-.036*s,1.79,.061,.002],[-.031*s,1.767,.111+d,.012],
    [-.005*s,1.751,.132+d,.013],[.025*s,1.738,.134+d,.011],
    [.044*s,1.724-sway,.124+d,.009],[.048*s,1.709-sway,.119+d,.004],
    [.044*s,1.701,.122+d,.00065]
  ],null,ridge,.539);
  lock(g,tint(hair,.878),[
    [-.013*s,1.757,.114+d,.003],[.012*s,1.734,.135+d,.005],
    [.029*s,1.718,.129+d,.004],[.031*s,1.705,.124+d,.0023],
    [.026*s,1.695,.125+d,.00048]
  ],null,wisp);
  lock(g,tint(hair,1.221),[
    [-.025*s,1.742,.118+d,.001],[-.039*s,1.728,.128+d,.004],
    [-.057*s,1.719,.119+d,.005],[-.067*s,1.701,.107+d,.002],
    [-.063*s,1.692,.109+d,.00041]
  ],null,wisp);
}

// Wind the surface of each lock into a spiral, tucking its edge into
// the base hair. Each row follows a different latitude of the skull.
const curl=[
  [.081,.481,0,.678],[.417,.75,.63,1.021],[.813,.654,1.171,1.091],
  [1.066,.207,1.599,.878],[1.116,-.713,1.956,.57]
];
function curls(g,p){
  for(const [n,rx,rz,h,dh,pitch,taper] of [
    [12,.093,.104,1.703,.043,.026,0],[9,.091,.099,1.751,.023,.483,.007],
    [6,.062,.074,1.791,.01,.927,.006],[3,.021,.026,1.805,.003,1.33,0]
  ]){
    for(let i=0;i<n;i++){
      const a=TAU*i/n+.053*n,u=Math.sin(a),v=Math.cos(a);
      const wave=Math.cos(3.705*i+p.phaseOffset),tilt=pitch+dh*8.4*v;
      const r=p.identity==='tam'?.0303+.0027*wave:p.identity==='ivo'?.0317+.00493*wave:.03+.0053*wave;
      const turn=Math.cos(2.137*i)>.25?-1:1;
      const y=h+v*dh+.006*Math.sin(4*a+p.phaseOffset)+(p.identity==='tam'?.017*v+.002:p.identity==='ivo'?-.008*u:0);
      const ny=Math.sin(tilt),nz=Math.cos(tilt);
      const colour=tint(p.hair,1+.149*wave);
      let prev;
      g.locks.push([g.xyz.length/3,8,curl.length,1.129,true]);
      for(const [radius,rise,twist,tone] of curl){
        const row=g.xyz.length/3;
        for(let k=0;k<8;k++){
          const phi=TAU*k/8,theta=phi+turn*twist+.941*wave;
          const groove=Math.sin(2*phi+.32*twist)+.184*Math.cos(3*phi+wave);
          const size=r*radius*(1+.137*Math.cos(phi+wave));
          const x=Math.sin(theta)*size+.223*r*(1-radius),up=Math.cos(theta)*size;
          const b=r*(rise+.184*groove),z=nz*b-ny*up-taper*v;
          const id=g.v(u*(rx+z)+v*x,y+nz*up+ny*b,.014+v*(rz+z)-u*x,colour,tone*(1+.258*groove));
          if(g.sheen)g.sheen[id]=groove>.31?6:1;
        }
        if(prev===undefined)g.cap(row,8,false);
        else g.stitch(prev,row,8);
        prev=row;
      }
    }
  }
}

function temples(g,p){
  const {hair,style,age,hat}=p;
  const short=style==='crop'||style==='curls',covered=hat!=='none';
  const grey=mix(hair,0xbeb5a9,Math.min(.726,Math.max(0,(age-45)/28)));
  for(const s of [-1,1]){
    const shade=tint(grey,s===1?1.077:.931);
    const end=short?1.643:1.619+(s<0?.013:0);
    lock(g,shade,[
      [.065*s,1.737,.079,.004],[.079*s,1.712,.087,.014],
      [.088*s,1.69,.071,.014],[.093*s,1.671,.053,.01],
      [.09*s,1.653,.05,.006],[.089*s,end,.054,.001]
    ],null,wisp);
    if(covered||style==='curls')continue;
    lock(g,tint(shade,.904),[
      [.018*s,1.801,.017,.004],[.051*s,1.796,.047,.018],
      [.086*s,1.771,.048,.021],[.1*s,1.735,.026,.022],
      [.102*s,1.712,-.006,.016],[.093*s,1.695,-.035,.011],[.082*s,1.649,-.057,.001]
    ]);
  }
}

// Back of the short cut, visible whenever the camera follows the player.
function nape(g,p){
  for(let i=-3;i<=3;i++){
    const turn=.392*i,phase=i*3.68+p.phaseOffset;
    const row=(a,x,y,z,r)=>[Math.sin(a)*x,y,.014-Math.cos(a)*z,r];
    lock(g,tint(p.hair,1+.134*Math.sin(phase)),[
      row(turn+.21,.059,1.795,.069,.006),
      row(turn+.15,.084,1.777,.094,.017),
      row(turn,.099,1.74,.109,.019),
      row(turn-.109,.102,1.699,.113,.019),
      row(turn-.065,.098,1.651+.017*Math.abs(turn),.101,.012),
      row(turn+.021,.086,1.613+.026*Math.abs(turn)+.008*Math.sin(phase),.09,.001)
    ],null,wisp,.379);
  }
}

function bun(g,p){
  // Turn the rings around the axis of the knot. The rotation carries
  // each fold round the rim and into the centre.
  const high=p.hat==='none',nell=high&&p.identity==='nell',oda=high&&p.identity==='oda';
  // Tilt the knot towards the nape. Its first ring and the pin both
  // follow the slope of the gathered hair, even with a tall profile.
  const angle=nell?.72:oda?.47:high?.257:-.141;
  const rise=Math.sin(angle),fall=Math.cos(angle);
  const centre=nell?1.803:oda?1.775:high?1.753:1.609;
  const depth=nell?-.077:oda?-.092:high?-.106:-.096;
  const scale=high?(nell?.934:1):.733;
  const knot=(x,y,z)=>[x,centre+fall*y-rise*z,depth+rise*y+fall*z];
  g.locks.push([g.xyz.length/3,18,7,4,true]);
  g.loft(tint(p.hair,.963),[
    [-.075,.041,.028],[-.09,.059,.055],[-.119,.07,.065],[-.148,.064,.061],
    [-.168,.042,.037],[-.166,.021,.016],[-.151,.007,.005]
  ],18,(q,i,k)=>{
    const a=TAU*k/18+i*.32;
    const fold=Math.sin(k*TAU/3+i*.24),r=(1+.087*fold)*scale;
    const x=q[0],z=q[1],y=q[2],c=Math.cos(i*.32),s=Math.sin(i*.32);
    const pos=knot((x*c+y*s)*r+.01,(y*c-x*s)*r,z+.119+.003*fold+.008*Math.cos(a));
    q[0]=pos[0];q[1]=pos[1];q[2]=pos[2];
    q[3]=(.918+.277*fold)*(i<2||i===6?.741:1);
  });
  if(!high)return;
  g.beam(p.color,knot(-.061,.033,.006),knot(.089,-.032,.01),.015,.013,7,.71);
  g.oval(brass,...knot(-.063,.034,.006),.011,.011,.012,7,4);
}

// All three strands follow the same moving centreline. Double the
// frequency through the thickness to alternate over and under at each
// crossing. A shoulder braid transfers its weight to the chest. A back
// braid follows the free joint on the head.
function plait(g,p,j,shoulder){
  const line=[];
  for(let i=0;i<=32;i++){
    const t=i/32,r=(.038-.019*t)*(1+.046*Math.sin(8*t));
    if(shoulder)line.push([
      .078+.044*t+.031*Math.sin(Math.PI*t),1.626-.25*t+.022*Math.sin(Math.PI*t),
      -.061+.233*Math.sin(Math.PI*t*.5),r,weight(j.head,j.chest,Math.min(1,t*1.568))
    ]);
    else line.push([
      .005*Math.sin(5*t),1.64-.326*t,
      -.075-.121*Math.sin(Math.min(1,t/.612)*Math.PI/2)-
        Math.max(0,t-.612)*(p.cape?.136:-.014),r,weight(j.head,j.braid,Math.min(1,t*2.2))
    ]);
  }
  const outward=shoulder?[.7,0,.7]:[0,0,-1];
  g.distant(()=>lock(g,p.hair,line.filter((_,i)=>!(i%4)),outward,rope,.824));
  g.detail(()=>{
    const braid=[[],[],[]];
    for(let i=0;i<line.length;i++){
      const [x,y,z,r,joint]=line[i],t=i/(line.length-1);
      const [X,Y,Z,nx,ny,nz]=axes(line,i,shoulder?[1-.84*t,0,.174+.79*t]:outward);
      for(let k=0;k<3;k++){
        const phase=TAU*(1.667*t+k/3);
        const u=Math.sin(phase)*r*.654,v=Math.sin(2*phase)*r*.445;
        braid[k].push([x+X*u+nx*v,y+Y*u+ny*v,z+Z*u+nz*v,.57*r,joint]);
      }
    }
    for(let k=0;k<3;k++)lock(g,tint(p.hair,.737+.234*k),braid[k],outward,rope,.953);
  });
  if(shoulder)g.detail(()=>{
    // Two turns of a green cord. Use the local axes of the braid so
    // the loop stays on the plait through the transfer to the chest.
    const i=15,[x,y,z,r,joint]=line[i];
    const [X,Y,Z,nx,ny,nz]=axes(line,i,[.44,0,.71]);
    let last;
    for(let k=0;k<=24;k++){
      const t=k/24,angle=t*TAU*2,dx=Math.cos(angle)*r*1.192,dz=Math.sin(angle)*r*1.169;
      const row=g.xyz.length/3;
      for(const j of [-1,1]){
        const along=(t-.5)*.017+j*.0039;
        g.v(x+X*dx+nx*dz,y+Y*dx+ny*dz-along,z+Z*dx+nz*dz+along*.6,0x35807a,j<0?.768:1.16,joint);
      }
      if(last!==undefined)g.quad(last,row,row+1,last+1);
      last=row;
    }
  });
  const [x,y,z]=line[line.length-1];
  g.bind=shoulder?j.chest:j.braid;
  const dx=shoulder?.014:-.013,dz=shoulder?.004:p.cape?-.026:.013;
  g.oval(brass,x,y,z,.024,.014,.023,7,4);
  lock(g,tint(p.hair,.947),[
    [x,y-.006,z,.014],[x+dx*.29,y-.023,z+dz*.3,.019],
    [x+dx*.71,y-.052,z+dz*.75,.022],[x+dx,y-.068,z+dz,.004]
  ],outward,rope,.79);
  g.bind=j.head;
}

function looseHair(g,p,j){
  const {hair}=p,back=p.cape?j.cloak:j.chest;
  const depth=p.cape?.222:.188;
  const crown=weight(j.head,back,.205),collar=weight(j.head,back,.463),neck=weight(j.head,back,.767);
  const lengths=weight(j.head,back,.978);
  const full=tint(hair,.844);
  g.loft(full,[
    [1.295,.088,.017,0,-depth,.688,back],[1.362,.118,.023,0,-depth,.934,back],
    [1.487,.135,.024,0,-.19,1.026,neck],[1.545,.119,.028,0,-.154,1,collar],
    [1.591,.102,.047,0,-.083,.89,crown],[1.647,.094,.046,0,-.052],
    [1.716,.071,.031,0,-.037]
  ],12,(q,i,k,u)=>{
    q[1]+=(i<2?.046*Math.abs(u)+.008*Math.sin(k*2.71):0);
    q[2]+=(i<5?.031:.014)*u*u;
    if(k%2)q[3]*=.791;
  });
  g.detail(()=>{
    for(let k=-3;k<=3;k++){
      const x=k*.032,a=Math.abs(k),wave=Math.sin(k*1.74);
      lock(g,tint(hair,1+.122*wave),[
        [x*.203,1.806,-.039+a*.002,.002],[x*.421,1.79,-.067+a*.003,.01],
        [x*.686,1.757+.006*wave,-.094+a*.007,.019],[x*.793,1.713,-.104+a*.008,.024],
        [x*.958,1.653,-.098+a*.012,.026],[x-.008,1.589,-.128+a*.007,.026,crown],
        [x*1.091+.005*wave,1.545,-.176+a*.008,.026,collar],
        [x*1.177+.006,1.487,-.211+a*.008,.028,neck],
        [x*1.16+.011*wave,1.395+a*.008,-depth-.018+a*.004,.024,lengths],
        [x*1.07-.011,1.326+a*.017,-depth-.02+a*.009,.016,back],
        [x*1.06-.013*wave,1.268+.019*a+.013*wave,-depth-.005+a*.011,.002,back]
      ],[0,0,-1]);
    }
  });
  // Bring each lock round the jaw, then drape the tips on the collar.
  // Interpolate the bone weights as well as the centreline so rotation
  // bends the lock along its length.
  function hang(ink,knots,n,cut,relief){
    const strand=smooth(knots).map(([x,y,z,r,t])=>[x,y,z,r,weight(j.head,j.chest,Math.max(0,Math.min(1,t)))]);
    lock(g,ink,strand,n,cut,relief);
  }
  for(const s of [-1,1]){
    g.detail(()=>hang(tint(hair,1.118),[
      [.058*s,1.723,.093,.004,0],[.083*s,1.687,.08,.013,0],
      [.101*s,1.636,.077,.014,.027],[.112*s,1.58,.096,.013,.289],
      [.12*s,1.552,.114,.011,.494],[.12*s,1.492,.154,.009,.778],
      [.105*s,1.427,.179,.008,.951],[.095*s,1.401,.182,.003,.983],
      [.094*s,1.375,.174,.0007,1]
    ],[.473*s,0,1],wisp));
    for(let i=0;i<2;i++){
      const d=i*.019,h=1.347+.036*i+(s===1?.017:0);
      hang(tint(hair,i?.912:1.091),[
        [.081*s,1.718,.044,.012,0],[.094*s,1.665,.053-d,.02,0],
        [(.098+d*.5)*s,1.621,.061-d,.023,.098],
        [(.113+d)*s,1.554,.094-d,.022,.475],
        [(.122+d)*s,1.496,.139-d,.019,.766],
        [(.112+d)*s,h+.06,.173-.73*d,.013,.936],[(.1+d)*s,h+.029,.174-.78*d,.008,.986],
        [(.1+d)*s,h,.151-.79*d,.001,1]
      ],[.56*s,0,1],rope,.786);
    }
  }
}

function coiffure(g,p,j){
  const {hair,style,hat}=p;
  // A closed helmet covers the hairline, including the nape.
  if(style==='shaved'||hat==='helm')return;
  cap(g,p);
  if(hat==='hood'||hat==='guild')return;
  g.detail(()=>{
    temples(g,p);
    if(hat==='none'){
      if(style==='crop'){sidePart(g,p);nape(g,p);swept(g,p);}
      else if(style==='curls'){curls(g,p);if(p.role!=='smith')swept(g,p);}
      else{centrePart(g,p);looseEnds(g,p);}
    }
    if(style==='braid'&&hat!=='hat')for(const s of [-1,1]){
      lock(g,tint(hair,s===1?.927:1.033),[
        [.083*s,1.757,-.024,.006],[.089*s,1.723,-.042,.022],
        [.075*s,1.686,-.064,.026],[.054*s,1.649,-.086,.02],
        [.027*s,1.631,-.098,.011],[.004*s,1.605,-.101,.003]
      ],null,wisp);
    }
    if(hat==='hat'&&style==='braid')for(let i=0;i<2;i++){
      const h=i*.022;
      lock(g,tint(hair,i?.943:1.066),[
        [-.078,1.701-h,-.026,.006],[-.071,1.686-h,-.065,.021],
        [-.047,1.66-h,-.082,.025],[.004,1.644-h,-.091,.021],
        [.049,1.634-h,-.083,.021],[.083,1.614-h,-.064,.015],
        [.103,1.599-h,-.032,.003]
      ],null,ridge,.344);
    }
    if(hat==='hat')swept(g,p);
    if(hat==='hat')for(const s of [-1,1]){
      lock(g,tint(hair,1.186),[
        [.064*s,1.731,.072,.011],[.081*s,1.694,.078,.014],
        [.086*s,1.661,.066,.008],[.083*s,1.636,.065,.006],
        [.087*s,1.614,.071,.003],[.091*s,1.607,.076,.0008]
      ],null,wisp);
      if(style!=='braid')lock(g,tint(hair,.87),[
        [.073*s,1.713,-.014,.012],[.088*s,1.667,-.026,.021],
        [.072*s,1.64,-.059,.024],[.047*s,1.614,-.077,.017],
        [.009*s,1.603,-.078,.004]
      ],[s,0,-.65]);
    }
  });
  if(style==='bun')bun(g,p);
  if(style==='long')looseHair(g,p,j);
  if(style==='braid')plait(g,p,j,hat==='hat');
}
// Drape from the face opening around the ear to the centre seam at the back.
// The hem sits on the collar, so only the upper part turns with the head.
function hood(g,p,j){
  const {color,trim}=p;
  const rim=[
    [.112,1.456,.138],[.113,1.525,.109],[.107,1.598,.102],[.106,1.666,.092],
    [.097,1.711,.112],[.076,1.742,.136],[.038,1.763,.156],[0,1.766,.16]
  ];
  const side=[
    [.175,1.459,.039],[.149,1.521,.026],[.133,1.59,.025],[.131,1.671,.023],
    [.138,1.735,.02],[.119,1.79,.013],[.068,1.822,.012],[0,1.833,.012]
  ];
  const seam=[
    [1.44,-.201],[1.496,-.182],[1.565,-.165],[1.657,-.146],
    [1.732,-.146],[1.781,-.127],[1.808,-.097],[1.819,-.076]
  ];
  const shadow=tint(color,.391);
  for(const s of [-1,1]){
    let prev=null;
    for(let i=0;i<rim.length;i++){
      const [x,y,z]=rim[i],[w,h,d]=side[i],[b,c]=seam[i];
      const joint=i<4?weight(j.chest,j.head,[0,.331,.704,.947][i]):j.head;
      const last=i===rim.length-1;
      const k=last?0:s,pleat=i<4?.013:i===4?.005:.002;
      const middle=(x+w)*.5;
      const rows=[
        [k*x*.89,y-.014,z-.037,shadow,.543],
        [k*(x-.003),y-.003,z-.006,shadow,.714],
        [k*x,y,z,trim,1.109],
        [k*(x+.004),y+.002,z+.001,trim,1.224],
        [k*(x+.008),y+.003,z-.006,color,.862],
        [k*(middle+.008),(y+h)*.5+(i<2?.009:.023),(z+d)*.53,color,1.089],
        [k*(w-.004),(y+h)*.25+h*.5,(z+d*3)*.25,color,.667],
        [k*w,h,d,color,1.092],
        [k*(w*.95+pleat),h*.8+b*.2,(d*2+c)*.333,color,.812],
        [k*w*.811,h*.56+b*.44,(d+c)*.511,color,1.017],
        [k*(w*.599+pleat),h*.39+b*.61,d*.28+c*.72,color,.789],
        [k*(w*.393-.002),h*.17+b*.83,d*.1+c*.9,color,.919],
        [k*.006,b,c,color,.657],
        [0,b+.001,c-.002,color,1.136]
      ];
      const row=rows.map(([x,y,z,pigment,shade])=>g.v(x,y,z,pigment,shade,joint));
      if(prev)for(let m=1;m<row.length;m++){
        if(s<0)g.quad(prev[m-1],row[m-1],row[m],prev[m]);
        else g.quad(prev[m-1],prev[m],row[m],row[m-1]);
      }
      prev=row;
    }
  }
}

function headwear(g,p,j){
  const {hat, color, trim} = p;
  if(hat==='guild')return tradeCap(g,p);
  if(hat==='cap'){
    const wool=p.pin?.enamel??color;
    const fold=(q,i,k,u,v)=>{
      q[1]+=.036*v+.01*u;
      if(k%2)q[3]*=.91;
    };
    g.loft(wool,[[1.69,.115,.135,0,.004,.65],[1.731,.122,.14,-.011,.003,.939],
      [1.773,.135,.148,-.031,-.008],[1.807,.117,.117,-.041,-.029,1.061],
      [1.831,.056,.077,-.06,-.032,.83]],14,fold);
    g.loft(tint(wool,.702),[[1.682,.12,.14,0,.004,.76],[1.712,.127,.143,-.004,.004]],14,fold,false);
    g.loft(trim,[[1.702,.127,.144,-.003,.004],[1.71,.128,.145,-.004,.004]],14,fold,false);
    g.oval(brass,-.085,1.711,.117,.014,.014,.009,7,4);
    return;
  }
  if(hat==='kerchief'){
    const fold=(v,i,k,u,z)=>{
      if(i<2)v[1]+=.071*z+.014*u;
      if(k%2===0)v[3]*=.892;
    };
    g.loft(linen,[[1.668,.118,.136,0,.008,.79],[1.709,.124,.14,0,.003,.967],
      [1.789,.116,.141,0,-.003,1.011],[1.815,.094,.118,0,-.024,.992],[1.836,.041,.067,0,-.011,1.04]],16,fold);
    g.loft(color,[[1.679,.125,.139,0,.008],[1.695,.126,.141,0,.008]],16,fold,false);
    g.oval(linen,.095,1.646,-.073,.041,.042,.043,8,4);
    g.face(linen,[[.088,1.662,-.075],[.132,1.647,-.083],[.139,1.56,-.135],[.091,1.601,-.112,.76]]);
    g.face(tint(linen,.88),[[.096,1.662,-.073],[.117,1.645,-.05],[.16,1.597,-.078],[.116,1.593,-.101]]);
    return;
  }
  if (hat === 'hat') {
    strawHat(g,p);
  } else if (hat === 'crown') {
    circlet(g);
  } else if (hat === 'helm') {
    const edge = p.role === 'captain' ? brass : steel;
    g.loft(iron, [[1.65, .114, .138, 0, .008, .58], [1.705, .117, .144, 0, .008],
      [1.752, .108, .134, 0, .008], [1.797, .076, .087, 0, .008, 1.23],
      [1.829, .016, .020, 0, .008]], 12, (q, i, k, u, v) => {
      if(i === 0) q[1] += v > .5 ? .048 : -.04;
      if(k%2) q[3] *= .86;
    });
    g.loft(edge, [[1.697, .121, .148, 0, .008, .83], [1.715, .122, .149, 0,.008]], 12, null, false);
    g.beam(edge, [0, 1.620, .152], [0, 1.709, .152], .022, .013, 0, .76);
    g.beam(edge, [0, 1.707, .156], [0, 1.828, .026], .020, .014);
    if (p.role === 'captain') {
      g.beam(color, [0, 1.816, .046], [0, 1.905, -.072], .045, .074, 7, 1.3);
      g.beam(color, [0, 1.905, -.072], [0, 1.847, -.190], .062, .083, 7, .28);
    }
  } else if (hat === 'hood') hood(g,p,j);
}

export function head(g, costume, joints) {
  g.bind = joints.head;
  const first=g.xyz.length;
  g.tones=[];g.locks=[];g.blends=[];
  features(g, costume, joints);
  balance(g,costume,first);
  const start=g.xyz.length/3;
  coiffure(g, costume, joints);
  g.tones.push([start,g.xyz.length/3,3]);
  headwear(g,costume,joints);
  barley(g,costume);
  sculpt(g,first,costume.profile);
  if(g.incisor)costume.incisor=g.xyz[g.incisor+1]-1.562;
}
