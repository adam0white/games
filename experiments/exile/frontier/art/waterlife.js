import { Form, random, tint, weight, TAU, lerp, sat } from './forms.js';
import { rig, motion } from './rig.js';
import { sweep } from './herd.js';
import { frameStep, transition } from './gait.js';

const night=0x253644, white=0xf3efe2, blue=0x8a9ca7, gold=0xd9943e;
function trout(group,o) {
  const g=new Form(true), {add,bind,ids:j,bones:b}=rig(), r=random(o.seed);
  add('root',null,0,0,0);
  add('tail','root',0,0,-.094);
  add('fin','tail',0,0,-.182);
  g.bind=j.root;
  sweep(g,o.color??0x718479,[[0,0,-.207,.012,.018,.735,j.fin],[0,0,-.126,.024,.043,1,j.tail],
    [0,-.003,-.026,.047,.066,1.04,weight(j.root,j.tail,.142)],[0,0,.066,.051,.071],
    [0,.002,.128,.035,.052],[0,.003,.192,.008,.013]],9,(q,i,k,u,v)=>{q[3]*=1+.56*v;});
  g.bind=j.fin;
  for(const s of [-1,1]) {
    g.face(0xc78346,[[0,s*.019,-.173],[0,s*.079,-.275],[0,0,-.242],[0,0,-.175]]);
    g.bind=j.root;
    g.oval(night,s*.035,.017,.139,.011,.01,.011,6,4);
    g.face(gold,[[s*.035,-.015,.061],[s*.086,-.042,-.031],[s*.031,-.043,.02]]);
    g.beam(0xbb7e58,[s*.049,-.008,.077],[s*.039,-.006,-.080,j.tail],.013,.009,5);
    for(let k=0;k<12;k++) {
      const z=.056-.109*r(), y=.012+.018*r(), x=s*(.047-.28*y+.025*z);
      g.oval(night,x,y,z,.005,.0034,.0037,5,3);
    }
    g.bind=j.fin;
  }
  g.bind=j.root;
  g.face(0x485f56,[[0,.044,-.094],[0,.099,-.056],[0,.061,.013]]);
  bind(group,g,[0,0,0],.33,2);
  motion(group,{b,update:swim,offset:r()*TAU});
}

function swim({b,offset},state) {
  const t=(state.time??0)*(7+Math.min(8,Math.abs(state.speed??0))*1.833)+offset;
  b.root.rotation.set(.036*Math.cos(.64*t),.119*Math.sin(t),.092*Math.sin(.52*t));
  b.tail.rotation.y=.365*Math.sin(t-.976);
  b.fin.rotation.y=.502*Math.sin(t-2.131);
}

function wing(g,j,s,c) {
  const u=j['wing'+s], v=j['tip'+s], root=weight(j.root,u,.619);
  g.bind=u;
  g.face(c,[[.031*s,.659,.128,1,root],[.294*s,.703,.158],[.536*s,.677,.036,1,v],
    [.578*s,.631,-.117,1,v],[.304*s,.625,-.292],[.032*s,.624,-.294,1,root]]);
  for(let k=0;k<12;k++){
    if(k===6)g.bind=v;
    const t=k/11, x=.094+.419*t, d=t*t, h=.693-.037*d;
    const col=tint(k<7?c:night,.870+.186*(k%3));
    g.face(col,[[s*(x-.025),h,.053],[s*(x+.047),h-.013,.049],
      [s*(x+.102+d*.333),h-.101,-.309+.143*d],[s*(x+.073+d*.322),h-.118,-.339+.133*d],
      [s*(x+.039+d*.304),h-.111,-.303+.119*d]]);
  }
}

function wader(group,kind,o) {
  const g=new Form(true), {add,bind,ids:j,bones:b}=rig(), r=random(o.seed??kind);
  const heron=kind==='heron', ink=o.color??(heron?blue:0xc2cbd0);
  add('root',null,0,.615,0);
  add('chest','root',0,.639,.090);
  add('neck','chest',0,.842,.152);
  add('head','neck',0,1.063,.221);
  for (const s of [-1,1]) {
    add('wing'+s,'root',.066*s,.681,.083);
    add('tip'+s,'wing'+s,.391*s,.686,.022);
    add('leg'+s,'root',.044*s,.568,-.034);
    add('ankle'+s,'leg'+s,.044*s,.257,-.106);
  }
  g.bind=j.root;
  sweep(g,ink,[[0,.611,-.415,.052,.022,.863],[0,.608,-.266,.099,.078],
    [0,.620,-.053,.125,.131],[0,.649,.099,.099,.136],[0,.684,.172,.062,.066]],9);
  g.bind=j.chest;
  if(heron) {
    sweep(g,white,[[0,.626,.092,.081,.071],[0,.731,.209,.069,.086],
      [0,.807,.216,.058,.067,.93,weight(j.chest,j.neck,.407)],
      [0,.887,.124,.046,.054,.967,j.neck],[0,1.002,.139,.042,.042,1,j.neck],
      [0,1.073,.231,.045,.049,.981,j.head]],8);
  } else {
    g.oval(white,0,.713,.137,.104,.124,.109,8,5);
  }
  g.bind=j.head;
  const y=heron?1.078:.785,z=heron?.235:.18;
  g.oval(white,0,y,z,.083,.079,.111,9,5);
  g.beam(gold,[0,y-.019,z+.071],[0,y-.022,z+(heron?.392:.213)],.052,.046,7,.061);
  g.beam(tint(gold,.76),[0,y-.038,z+.074],[0,y-.027,z+(heron?.387:.203)],.031,.046,7,.053);
  for(const s of [-1,1]){
    if(heron) {
      g.beam(night,[s*.067,y+.048,z+.009],[s*.029,y+.028,z-.213],.042,.033,5,.107);
      g.beam(night,[s*.043,y-.218,z-.087,j.neck],[s*.061,y-.342,z-.012,j.chest],.018,.019,5);
    }
    g.oval(gold,s*.072,y+.014,z+.039,.013,.017,.017,7,4);
    g.oval(night,s*.082,y+.015,z+.04,.007,.011,.012,6,4);
    wing(g,j,s,ink);
    const coat=heron?0x9f8953:gold;
    g.bind=j['leg'+s];
    g.beam(coat,[s*.044,.59,-.034],[s*.044,.251,-.106],.021,.023,6,.848);
    g.oval(coat,s*.044,.25,-.107,.017,.019,.018,6,4);
    g.bind=j['ankle'+s];
    g.beam(coat,[s*.044,.256,-.106],[s*.044,.012,-.042],.017,.023,6);
    for(let m=-1;m<=1;m++)g.beam(coat,[s*.044,.016,-.042],[s*.047+.057*m,.009,.064-.025*Math.abs(m)],.012,.012,4,.20);
    g.bind=j.head;
  }
  const mesh=bind(group,g,[0,.678,0],1.467,1.72);
  if(!heron)mesh.scale.setScalar(.64);
  const actor={b,heron,offset:r()*TAU,update:flap};
  motion(group,actor);
  flap(actor,{});
}

function ease(a,b,t) {
  const u=sat((t-a)/(b-a));
  return u*u*(3-2*u);
}
function flap(actor,state) {
  const {b,heron,offset}=actor;
  const a=state.action??(heron?'idle':'fly'), t=(state.time??0)+offset;
  const flying=a==='fly'||a==='glide', hunt=a==='fish', walk=a==='walk';
  const beat=t*(heron?5.621:9.117), glide=a==='glide'||Math.cos(beat*.14)>.44;
  const phase=state.phase??((t*.277)%1);
  // Sight down the bill, hold still, dart under the surface, then tip back
  // to swallow. Keeping the aim fixed prevents the beak skating sideways.
  const focus=hunt?ease(0,.34,phase)*ease(.84,.72,phase):0;
  const strike=hunt?ease(.536,.596,phase)*ease(.786,.607,phase):0;
  const gulp=hunt?ease(.781,.874,phase)*ease(1,.895,phase):0;
  const scan=1-Math.max(focus,gulp);
  const dt=frameStep(actor,state),flight=transition(actor,'flight',flying,dt,.236);
  const resting=transition(actor,'resting',glide,dt,.277);
  const preen=transition(actor,'preen',a==='preen',dt,.343);
  b.root.rotation.x=lerp(.018*Math.sin(t*2.55)*scan,-.061,flight);
  b.chest.rotation.x=lerp(lerp(.278*focus-.129*gulp,1.142,strike),-.397,heron?flight:0);
  b.neck.rotation.x=lerp(lerp(.071*Math.sin(t*1.291)*scan+.122*focus-.205*gulp,1.247,strike),1.25,heron?flight:0);
  b.neck.rotation.z=.725*preen;
  const tilt=lerp(lerp(.16*scan*Math.sin(t*2.29)+.155*focus-.687*gulp,-.96,strike),-.774,heron?flight:0);
  b.head.rotation.set(lerp(tilt,.97+.186*Math.sin(t*6.76),preen),
    lerp((state.look??.43*Math.sin(t*1.148))*scan,-1.31,preen),.36*preen);
  const lift=lerp(.715*Math.sin(beat),.079+.035*Math.sin(t),resting);
  for(const s of [-1,1]) {
    b['wing'+s].rotation.set(0,s*lerp(1.114,.057,flight),s*lerp(-.265,lift,flight));
    b['tip'+s].rotation.set(0,s*lerp(.398,.117,flight),s*flight*(1-resting)*.436*Math.sin(beat-1.287));
    b['leg'+s].rotation.x=lerp(walk?s*.443*Math.sin(t*5.672):0,1.383,flight);
    b['ankle'+s].rotation.x=lerp(walk?-.377*Math.max(0,s*Math.cos(t*5.672)):0,.371,flight);
  }
}

export function waterlife(group,kind,opts) {
  if (kind==='fish')trout(group,opts);
  else wader(group,kind,opts);
}
