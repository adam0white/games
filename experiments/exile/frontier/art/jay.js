// The same barred coverts read as a blue patch against the flank at rest
// and as a transverse flash across the dark primaries in flight.
import * as T from '../../../kitchen/vendor/r187/three.module.js';
import { Form, lerp, tint, weight } from './forms.js';
import { rig, motion } from './rig.js';
import { sweep } from './herd.js';

const ink=0x202332,horn=0x38343a,rose=0xc48d79,clay=0x9f6b5e;
const chalk=0xfaf3df,pearl=0xecd9bf,slate=0x384660,fawn=0xb88068;
const azure=0x308ee6,sky=0x87dafa,feet=0x8d6152;

export function acorn(g,x,y,z){
  g.loft(0xb46224,[
    [y-.027,.003,.004,x,z,.72],[y-.019,.014,.013,x,z,.86],
    [y-.004,.018,.017,x,z,1.36],[y+.011,.016,.015,x,z]
  ],8);
  g.loft(0x6b4628,[
    [y+.006,.019,.018,x,z,.65],[y+.012,.021,.02,x,z],
    [y+.02,.012,.011,x,z,1.36],[y+.023,.004,.004,x,z]
  ],8,(_p,i,j)=>{if(i===1&&j%2)_p[3]=1.45;});
  g.beam(0x61432e,[x,y+.021,z],[x+.006,y+.032,z+.002],.006,.006,4,.6);
}

// A single rachis, two vanes and a rounded tip. Variation in length and
// overlap breaks up the silhouette at the fan of the tail and wrist.
function quill(g,c,a,b,w){
  const [x,y,z]=a,[u,v,t]=b,dx=u-x,dz=t-z;
  const k=w/(Math.hypot(dx,dz)||1),p=dz*k,q=-dx*k;
  const m=x+dx*.77,n=y+(v-y)*.77,h=z+dz*.77;
  const left=g.v(x-.59*p,y,z-.59*q,c,.72);
  const right=g.v(x+.69*p,y,z+.69*q,c,.93);
  const mid=g.v(m,n+.003,h,c,1.11);
  const end=g.v(u,v,t,c,1.28);
  const l=g.v(m-p,n,h-q,c,.76),r=g.v(m+p,n,h+q,c,.98);
  g.tri(left,right,mid);g.tri(right,r,mid);g.tri(r,end,mid);
  g.tri(end,l,mid);g.tri(l,left,mid);
}

function plumage(g,j){
  g.bind=j.torso;
  sweep(g,rose,[
    [0,.144,-.144,.038,.025,.87],[0,.14,-.097,.055,.047],
    [0,.133,-.038,.074,.07],[0,.135,.026,.081,.081],
    [0,.156,.076,.065,.069],[0,.184,.094,.047,.049,1,weight(j.torso,j.neck,.61)],
    [0,.204,.095,.041,.042,1,j.neck]
  ],12,(p,i,k,u,v)=>{
    if(i<2&&v<-.42)p[5]=chalk;
    else if(v<-.4)p[5]=clay;
    else if(v>.55)p[5]=i>4?pearl:0xe4bba2;
  });
  g.bind=j.tail;
  for(let k=-4;k<=4;k++){
    const a=k/4,y=.133-.006*a*a-.0005*k;
    quill(g,tint(ink,1.22+.39*(k%2)),[a*.035,y,-.098],[a*.066,y-.013,-.318+.031*a*a],.013);
  }
  g.oval(chalk,0,.146,-.125,.05,.038,.055,9,5);
  for(let k=-2;k<=2;k++){
    quill(g,chalk,[.017*k,.172,-.102],[.02*k,.154,-.188+.005*(k%2)],.014);
  }
  g.bind=j.neck;
  sweep(g,rose,[
    [0,.168,.068,.052,.053,1,weight(j.torso,j.neck,.39)],[0,.19,.091,.051,.051],
    [0,.214,.093,.051,.048,1,weight(j.neck,j.head,.57)]
  ],10,(p,i,k,u,v)=>{if(v>.27)p[5]=pearl;});
}

function crown(g,j){
  g.bind=j.crest;
  for(let i=-3;i<=3;i++){
    const x=i*.01,y=.282-.00137*i*i;
    const tip=[1.24*x,y+.009-.002*(i%2),.026+.002*i*i];
    quill(g,i%2?pearl:chalk,[.76*x,y-.01,.132],tip,.0085);
    g.face(ink,[[1.17*x-.0023,y+.009,.051],[1.17*x+.0023,y+.009,.051],[.92*x,y-.004,.121]]);
    g.face(0x55413b,[[1.05*x-.0027,y+.001,.073],[1.05*x+.0027,y+.001,.073],[.78*x,y-.008,.13]]);
  }
}

function face(g,j){
  g.bind=j.head;
  g.loft(rose,[
    [.176,.022,.027,0,.11,.9],[.195,.05,.046,0,.101],
    [.225,.059,.06,0,.095],[.254,.054,.055,0,.094],
    [.273,.036,.038,0,.088],[.281,.019,.021,0,.088]
  ],12,(p,i,k,u,v)=>{
    if(i>=4)p[5]=pearl;
    if(i<3&&v>.32)p[5]=chalk;
    if(i===3&&v>.33)p[5]=pearl;
  });
  for(const s of [-1,1]){
    g.bind=j.head;
    // Dark malar stripe below the pale eye, broad where the bill joins.
    g.face(horn,[[s*.034,.226,.149],[s*.053,.218,.126],[s*.055,.192,.089],
      [s*.047,.177,.071],[s*.042,.198,.116]]);
    g.beam(ink,[s*.031,.22,.148],[s*.059,.207,.103],.015,.011,5,.79);
    g.beam(ink,[s*.055,.207,.108],[s*.046,.175,.074],.017,.012,6,.24);
    g.face(pearl,[[s*.056,.232,.099],[s*.062,.227,.069],[s*.053,.207,.044],[s*.058,.218,.089]]);
    g.bind=j.eyes;
    g.oval(ink,s*.053,.238,.118,.009,.014,.014,8,4);
    g.oval(0xb8d7de,s*.059,.238,.12,.006,.011,.011,8,4);
    g.oval(ink,s*.063,.238,.121,.004,.0072,.0072,7,4);
    g.oval(chalk,s*.066,.241,.124,.0018,.0022,.0022,5,3);
  }
  g.bind=j.head;
  sweep(g,horn,[
    [0,.224,.14,.023,.013],[0,.225,.164,.017,.012],
    [0,.224,.201,.009,.007],[0,.218,.229,.005,.005],[0,.213,.236,.001,.001]
  ],8,(p,i,k,u,v)=>{if(v>.5)p[5]=0x121528;});
  for(const s of [-1,1])g.oval(ink,s*.015,.231,.165,.002,.0025,.005,5,3);
  g.bind=j.jaw;
  sweep(g,ink,[
    [0,.209,.135,.022,.012],[0,.208,.168,.015,.01],
    [0,.212,.205,.008,.005],[0,.214,.231,.001,.001]
  ],7);
  g.face(0xc16b4d,[[-.016,.218,.143],[.016,.218,.143],[0,.217,.223]]);
  g.bind=j.cargo;
  acorn(g,0,.207,.211);
  crown(g,j);
}

function leg(g,j,s){
  const u=j['thigh'+s],v=j['ankle'+s],k=j['foot'+s],x=.031*s;
  g.bind=u;
  g.oval(fawn,x,.092,-.014,.023,.037,.022,7,4);
  g.beam(feet,[x,.097,-.01],[x,.067,-.032],.013,.013,6,.83);
  g.bind=v;
  g.oval(horn,x,.065,-.033,.0075,.008,.007,6,3);
  g.beam(feet,[x,.065,-.032],[x,.01,.002],.009,.011,6,.74);
  g.bind=k;
  for(let i=-1;i<3;i++){
    const end=i===2?[x-.009*s,.006,-.036]:[x+.023*i,.006,.046-.014*Math.abs(i)];
    g.beam(feet,[x,.008,.002],end,.007,.007,4,.65);
    g.beam(horn,end,[end[0]+.002*s,end[1]-.006,end[2]+(i===2?-.005:.007)],.004,.004,4,.11);
  }
}

function coverts(g,j,s){
  // Both faces show when a folded wing opens. Five rows of blue and
  // near-black bars follow the angled ends of the primary coverts.
  const band=(side,u,v)=>{
    const x=.112+.118*u+.019*v,z=.067-.088*v-.015*u+.009*Math.sin(Math.PI*u);
    return [s*x,.185+.017*side-.017*v-.008*u,z,1-.16*u,
      weight(j['wing'+s],j['wrist'+s],Math.min(1,Math.max(0,(x-.157)*14)))];
  };
  for(const side of [-1,1]){
    for(let k=0;k<5;k++){
      const a=k*.2,b=a+.2;
      for(let i=0;i<4;i++){
        const u=i*.25,v=u+.25;
        const c=i===3&&k%2?sky:(i+k)%3?azure:0x45b8ff;
        g.face(c,[band(side,u,a),band(side,v,a),band(side,v,a+.12),band(side,u,a+.12)]);
        g.face(k%2?ink:0x16294e,[band(side,u,a+.12),band(side,v,a+.12),band(side,v,b),band(side,u,b)]);
      }
    }
  }
}

function wing(g,j,s){
  const arm=j['wing'+s],wrist=j['wrist'+s];
  g.bind=arm;
  const base=weight(j.torso,arm,.59);
  g.face(ink,[[s*.049,.189,.058,1,base],[s*.124,.194,.074],[s*.214,.191,.053,1,wrist],
    [s*.239,.183,.023,1,wrist],[s*.195,.164,-.068],[s*.06,.163,-.064,1,base]]);
  // Secondaries and broad white bar across the inner wing.
  for(let k=0;k<6;k++){
    const u=k/5,x=.068+.107*u;
    quill(g,tint(slate,1-k%2*.28),[s*x,.179,.032],[s*(x+.026),.144,-.113+.016*(1-u)],.019);
    quill(g,chalk,[s*x,.157,.019],[s*(x+.02),.139,-.071-.012*u],.016);
    quill(g,chalk,[s*x,.194,.019],[s*(x+.02),.162,-.071-.012*u],.016);
  }
  g.bind=wrist;
  for(let k=0;k<9;k++){
    const u=k/8,x=.18+.214*Math.sin(u*1.47),z=-.114+.156*u**1.67;
    const c=k===0?chalk:tint(ink,k%2?1.2:1.6);
    quill(g,c,[s*(.163+.063*u),.176,.009+.038*u],[s*x,.146+.017*u,z],.024-.008*u);
  }
  g.bind=arm;
  const edge=[s*.209,.183,.047,wrist];
  g.beam(0x76524b,[s*.048,.182,.066,base],[s*.137,.188,.059],.037,.043,7,.71);
  g.beam(slate,[s*.137,.188,.059],edge,.026,.032,7,.37);
  coverts(g,j,s);
}

export function jay(){
  const bird=new T.Group();bird.name='Eurasian jay';
  const g=new Form(true),{add,bind,ids:j,bones:b}=rig();
  add('root',null,0,0,0);
  add('torso','root',0,.126,.005);
  add('tail','torso',0,.14,-.092);
  add('neck','torso',0,.182,.058);
  add('head','neck',0,.223,.095);
  add('jaw','head',0,.214,.148);
  add('eyes','head',0,.238,.118);
  add('crest','head',0,.269,.13);
  add('cargo','head',0,.207,.211);
  for(const s of [-1,1]){
    add('wing'+s,'torso',s*.073,.199,.065);
    add('wrist'+s,'wing'+s,s*.191,.187,.042);
    add('thigh'+s,'root',s*.031,.115,.003);
    add('ankle'+s,'thigh'+s,s*.031,.065,-.032);
    add('foot'+s,'ankle'+s,s*.031,.009,.002);
  }
  plumage(g,j);
  face(g,j);
  for(const s of [-1,1]){wing(g,j,s);leg(g,j,s);}
  bind(bird,g,[0,.147,-.032],.57,3.1);
  motion(bird,{b,update:pose});
  return bird;
}

function pose({b},s){
  const t=s.clock,fold=1-s.wing,still=1-s.peck;
  const quiet=s.reduced?.31:1;
  const air=s.wing,beat=30.57*t;
  const puff=Math.sin(t*8.17)*quiet*still*fold;
  const blink=(t+Math.sin(t*.73)*.36)%4.516;
  const dip=s.peck;
  b.torso.rotation.x=.58*dip+.014*puff+.069*air-.133*s.flare;
  b.neck.rotation.x=.23*dip+.028*puff-.062*air;
  b.head.rotation.set(.48*dip+s.nod*still+.038*s.flare,s.head*quiet*still,s.tilt*quiet*still);
  b.eyes.scale.y=blink<.113?.061+.939*Math.abs(blink-.0565)/.0565:1;
  b.crest.rotation.x=.12+.59*s.crest;
  b.cargo.scale.setScalar(s.carry?1:0);
  b.jaw.rotation.x=s.call*.55+s.carry*.314;
  b.tail.scale.x=1+.54*air+.42*s.flare;
  b.tail.rotation.set(-.202-.26*dip+s.tail+.036*quiet*Math.sin(4.11*t),-.71*s.roll,0);
  for(const side of [-1,1]){
    const arm=b['wing'+side],hand=b['wrist'+side];
    const rise=.132+.911*quiet*Math.sin(beat);
    const tip=.37*quiet*Math.sin(beat-1.57);
    arm.position.x=side*(.073-.018*fold);
    arm.rotation.set(-1.434*fold,side*lerp(1.534,.09,air),side*lerp(.157,rise,air));
    arm.scale.set(1-.108*fold,1,.72+.28*air);
    hand.rotation.set(-.08*fold,side*(.11+.26*air),side*lerp(.137,tip,air));
    hand.scale.x=.827+.173*air;
    const tuck=air*(1-s.flare*.85)+.32*s.hop;
    b['thigh'+side].rotation.x=.71*tuck;
    b['ankle'+side].rotation.x=1.04*tuck;
    b['foot'+side].rotation.x=.59*tuck;
  }
}
