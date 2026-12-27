import { mix, tint, weight, TAU } from './forms.js';
import { brass, dark, iron, steel, linen } from './cloth.js';
import { sculpt } from './appearance.js';
import { portrait } from './portrait.js';
import { beard } from './beard.js';
import { tradeCap } from './caps.js';

function features(g,p,j){
  let depth;
  if(p.role==='wayfarer')depth=portrait(g,p,j,'street');
  else{
    g.distant(()=>portrait(g,p,j,'distant'));
    g.detail(()=>{depth=portrait(g,p,j);});
  }
  if(p.beard)beard(g,p,j,depth);
}

// A short sweep follows the direction of growth. Each cross section gives
// width, height above the scalp and value from the root shadow to the crest.
// Use solid sections where a curl or braid can be seen from behind.
const ridge=[[-1,-.352,.53],[-.568,.881,1.291],[-.14,.781,.822],[.31,.934,1.386],[1,-.296,.632]];
const wisp=[[-1,-.318,.574],[-.312,.881,1.276],[.191,.966,1.451],[1,-.282,.678]];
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
  for(let i=1;i<knots.length-1;i++){
    const p=knots[i];
    for(const j of [i-1,i+1]){
      const q=knots[j];
      result.push([p[0]*.76+q[0]*.24,p[1]*.76+q[1]*.24,p[2]*.76+q[2]*.24,p[3]]);
    }
  }
  result.push(knots[knots.length-1]);
  return result;
}

function lock(g,hair,knots,normal=null,cut=ridge,relief=.484){
  if(cut===ridge&&knots[0][1]>1.74&&!knots.some(row=>row.length>4))knots=smooth(knots);
  const m=cut.length,solid=cut===rope;
  let prev;
  for(let i=0;i<knots.length;i++){
    const [x,y,z,r,joint]=knots[i];
    const [X,Y,Z,nx,ny,nz]=axes(knots,i,normal??[x,Math.max(0,y-1.694),z-.012]);
    const row=g.xyz.length/3,shade=i===0?.698:i===knots.length-1?.833:1;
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
  const base=tint(hair,.912);
  function surface(n,near){
    const start=g.xyz.length/3;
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

function centrePart(g,p){
  const {hair,style}=p;
  const loose=style==='long',part=loose?-.017:style==='bun'?.007:0;
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      const d=i/3;
      const height=1.735+.073*Math.cos(d*Math.PI/2);
      const depth=.026+.099*Math.sin(d*Math.PI/2);
      lock(g,tint(hair,i%2?.961:1.12),[
        [part+.001*s,height-.004,depth-.005,.0014],
        [part+.011*s,height+.005,depth+.005,.011],
        [part+.032*s,height+.001,depth+.004,.017],
        [(.061-.005*d)*s,1.791-.057*d,.072+.043*d,.022],
        [(.083-.003*d)*s,1.765-.053*d,.07+.018*d,.02],
        [.099*s,1.737-.053*d,.037+.008*d,.014],
        [.097*s,1.703-.031*d,-.023+.028*d,.0015]
      ],null,ridge,.418);
    }
    const end=(s<0?.016:0)+(loose?.024:0);
    if(s<0)lock(g,tint(hair,1.238),[
      [-.031,1.745,.118,.003],[-.058,1.72,.114,.003],
      [-.065,1.703,.11,.002],[-.064,1.685,.105,.0005]
    ],null,wisp);
    lock(g,tint(hair,1.093),[
      [.008*s+part,1.745,.113,.004],[.041*s,1.736,.119,.009],
      [.063*s,1.719,.106,.008],[.072*s,1.693,.094,.005],
      [.083*s,1.668-end*.38,.083,.003],[.08*s,1.653-end,.075,.00057]
    ],null,wisp);
  }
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
      const r=.0315+.0038*wave,turn=Math.cos(2.137*i)>.25?-1:1;
      const y=h+v*dh+.004*Math.sin(4*a+p.phaseOffset);
      const ny=Math.sin(tilt),nz=Math.cos(tilt);
      const colour=tint(p.hair,1+.149*wave);
      let prev;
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
  const high=p.hat==='none',centre=high?1.751:1.609,scale=high?1:.733;
  g.loft(tint(p.hair,.963),[
    [-.075,.041,.028],[-.09,.059,.055],[-.119,.07,.065],[-.148,.064,.061],
    [-.168,.042,.037],[-.166,.021,.016],[-.151,.007,.005]
  ],18,(q,i,k)=>{
    const a=TAU*k/18+i*.32;
    const fold=Math.sin(k*TAU/3+i*.24),r=(1+.087*fold)*scale;
    const x=q[0],z=q[1],y=q[2],c=Math.cos(i*.32),s=Math.sin(i*.32);
    q[0]=(x*c+y*s)*r+.01;
    q[1]=centre+(y*c-x*s)*r;
    q[2]=z+.003*fold+.008*Math.cos(a)+(high?0:.019);
    q[3]=(.918+.277*fold)*(i<2||i===6?.741:1);
  });
  if(!high)return;
  g.beam(p.color,[-.061,1.784,-.113],[.089,1.719,-.109],.015,.013,7,.71);
  g.oval(brass,-.063,1.785,-.113,.011,.011,.012,7,4);
}

// All three strands follow the same moving centreline. Double the
// frequency through the thickness to alternate over and under at each
// crossing. A shoulder braid transfers its weight to the chest. A back
// braid follows the free joint on the head.
function plait(g,p,j,shoulder){
  const line=[];
  for(let i=0;i<=16;i++){
    const t=i/16,r=.038-.019*t;
    if(shoulder)line.push([
      .094+.054*t,1.618-.242*t+.033*Math.sin(Math.PI*t),
      -.061+.201*Math.sin(Math.PI*t*.5),r,weight(j.head,j.chest,Math.min(1,t*1.75))
    ]);
    else line.push([
      .005*Math.sin(5*t),1.623-.309*t,
      -.091-.115*Math.sin(Math.min(1,t/.51)*Math.PI/2)-
        Math.max(0,t-.51)*(p.cape?.118:-.044),r,j.braid
    ]);
  }
  const outward=shoulder?[.7,0,.7]:[0,0,-1];
  g.distant(()=>lock(g,p.hair,line.filter((_,i)=>!(i%2)),outward,rope,.824));
  g.detail(()=>{
    const braid=[[],[],[]];
    for(let i=0;i<line.length;i++){
      const [x,y,z,r,joint]=line[i],t=i/(line.length-1);
      const [X,Y,Z,nx,ny,nz]=axes(line,i,shoulder?[1-.84*t,0,.174+.79*t]:outward);
      for(let k=0;k<3;k++){
        const phase=TAU*(1.43*t+k/3);
        const u=Math.sin(phase)*r*.654,v=Math.sin(2*phase)*r*.445;
        braid[k].push([x+X*u+nx*v,y+Y*u+ny*v,z+Z*u+nz*v,.639*r,joint]);
      }
    }
    for(let k=0;k<3;k++)lock(g,tint(p.hair,.862+.153*k),braid[k],outward,rope,.953);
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
  const depth=p.cape?.216:.171,collar=weight(j.head,back,.48),neck=weight(j.head,back,.86);
  const full=tint(hair,.844);
  g.loft(full,[
    [1.295,.088,.017,0,-depth,.688,back],[1.362,.118,.023,0,-depth,.934,back],
    [1.487,.132,.026,0,-.174,1.026,neck],[1.545,.119,.029,0,-.141,1,collar],
    [1.591,.102,.047,0,-.083,.89],[1.647,.094,.046,0,-.052],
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
        [x*.958,1.653,-.098+a*.012,.026],[x-.008,1.589,-.128+a*.007,.026],
        [x*1.091+.005*wave,1.545,-.166+a*.008,.026,collar],
        [x*1.177+.006,1.487,-.197+a*.008,.028,neck],
        [x*1.16+.011*wave,1.395+a*.008,-depth-.018+a*.004,.024,back],
        [x*1.07-.011,1.326+a*.017,-depth-.02+a*.009,.016,back],
        [x*1.06-.013*wave,1.268+.019*a+.013*wave,-depth-.005+a*.011,.002,back]
      ],[0,0,-1]);
    }
  });
  for(const s of [-1,1]){
    const into=weight(j.head,j.chest,.38),over=weight(j.head,j.chest,.81);
    g.detail(()=>lock(g,tint(hair,1.118),[
      [.058*s,1.723,.093,.004],[.083*s,1.687,.08,.013],
      [.101*s,1.636,.077,.014],[.112*s,1.58,.087,.013,weight(j.head,j.chest,.179)],
      [.123*s,1.554,.103,.011,into],[.121*s,1.496,.147,.009,over],
      [.104*s,1.427,.171,.008,j.chest],[.087*s,1.401,.169,.003,j.chest],
      [.079*s,1.375,.163,.0007,j.chest]
    ],[.473*s,0,1],wisp));
    for(let i=0;i<2;i++){
      const d=i*.019,h=1.345+.067*i+(s===1?.023:0);
      lock(g,tint(hair,i?.912:1.091),[
        [.081*s,1.718,.044,.012],[.094*s,1.665,.053-d,.02],
        [(.096+d*.5)*s,1.621,.061-d,.023],
        [(.104+d)*s,1.554,.087-d,.022,into],
        [(.117+d)*s,1.496,.135-d,.019,over],
        [(.108+d)*s,h+.061,.159-d,.013,j.chest],[(.084+d)*s,h+.029,.159-d,.008,j.chest],
        [(.088+d)*s,h,.144-d,.001,j.chest]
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
      if(style==='crop'){sidePart(g,p);nape(g,p);}
      else if(style==='curls')curls(g,p);
      else centrePart(g,p);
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
function headwear(g, p) {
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
    const straw = 0xbf8d51;
    g.loft(straw, [[1.704, .205, .215, 0, .005, .64], [1.718, .206, .216, 0, .005],
      [1.744, .128, .135, 0, .005, .91], [1.827, .095, .096, 0, .005], [1.839, .085, .082, 0, .005]], 18,
      (q, i, k, u, v) => {if(i < 2) q[1] += .029*u*u + .012*v;});
    g.loft(tint(color,.67), [[1.737, .136, .138, 0, .005], [1.767, .125, .130, 0, .005]], 16, null, false);
    g.oval(brass,.073,1.753,.119,.017,.015,.010,7,4);
    g.detail(()=>{
      for(let i=0;i<18;i++){
        const edge=t=>{
          const a=t*TAU/18,u=Math.sin(a),v=Math.cos(a);
          return [.204*u,1.716+.029*u*u+.012*v,.005+.215*v];
        };
        g.beam(tint(straw,.58),edge(i),edge(i+.93),.007,.008);
      }
    });
    g.beam(dark, [.075, 1.754, .111], [.170, 1.849, .086], .008, .006, 5, .5);
    g.face(0xe8d6a8, [[.096, 1.769, .105], [.126, 1.841, .095], [.205, 1.891, .062], [.174, 1.828, .079]]);
    g.face(0x27756a, [[.137,1.820,.099],[.179,1.882,.070],[.204,1.895,.061],[.169,1.837,.083]]);
  } else if (hat === 'crown') {
    g.loft(brass, [[1.721, .117, .142, 0, .007, .78], [1.747, .122, .147, 0, .007],
      [1.769, .124, .149, 0, .007, 1.12]], 18,
      (q, i, k) => { if(i === 2 && k%2 === 0) q[1] += k === 0 ? .060 : .043; }, false);
    g.oval(0x008c86, 0, 1.766, .158, .014, .023, .008);
    for (const s of [-1,1]) g.oval(0xb6392c, s*.075, 1.751, .122, .011, .014, .009);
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
  } else if (hat === 'hood') {
    const shadow = tint(color, .56);
    // Open at the face. The edge follows the cheek and temple on each side.
    const rim = [[.119, 1.472, .136], [.117, 1.560, .090], [.102, 1.661, .084], [.090, 1.723, .116],
      [.063, 1.760, .134], [0, 1.776, .155]];
    const outer = [[.171, 1.445, .053], [.138, 1.558, .025], [.128, 1.664, .026], [.127, 1.747, .011],
      [.088, 1.817, .001], [0, 1.842, -.007]];
    for (const s of [-1, 1]) {
      const at = (v, f=1) => [s*v[0], v[1], v[2], f];
      for (let i=0; i<rim.length-1; i++) {
        const a = rim[i], b = rim[i+1], c = outer[i+1], d = outer[i];
        g.face(color, [at(a), at(b), at(c,.89), at(d,.76)]);
        g.beam(trim, at(a).slice(0,3), at(b).slice(0,3), .008, .008, 5);
        g.face(shadow, [at(a), at(b), [b[0]*s*.85,b[1]-.016,b[2]-.04], [a[0]*s*.85,a[1]-.016,a[2]-.04]]);
        g.face(color, [at(d), at(c), [0, c[1]-.044, -.160, .8], [0, d[1]-.044,-.160,.9]]);
      }
    }
    g.oval(shadow, 0, 1.673, -.069, .114,.144,.088, 10, 6);
  }
}

export function head(g, costume, joints) {
  g.bind = joints.head;
  const first=g.xyz.length;
  features(g, costume, joints);
  coiffure(g, costume, joints);
  headwear(g, costume);
  sculpt(g,first,costume.profile);
}
