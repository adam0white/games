import { height } from '../interior.js';
import { Form, sat, random, tint, mix, TAU } from './forms.js';
import { brass, iron, steel, cord, linen, leather } from './cloth.js';
import { stone, shadow, hinge, oak, copper, royal } from './joinery.js';
import { badge } from './gear.js';
import { person } from './people.js';
import { animate } from './rig.js';
import { lantern } from './halls.js';
import { brazier, chime, record, socket } from './instruments.js';

const coal=0x45434b, ferrous=0x7e5841, amber=0xe78c36, frost=0x86eae1;
const seal=0xfade86, turquoise=0x2bafbf;

function pick(g,x,y,z,yaw) {
  g.place(x,y,z,yaw,()=>{
    g.beam(oak,[-.246,-.063,.006],[.152,.938,-.073],.064,.055,7,.891);
    g.beam(cord,[.074,.756,-.06],[.129,.896,-.07],.068,.063,7);
    g.box(hinge,.149,.927,-.076,.162,.144,.101);
    g.beam(iron,[-.032,.962,-.069],[.39,.826,-.074],.097,.089,7);
    g.beam(steel,[-.032,.962,-.069],[-.283,.941,-.073],.097,.074,7,.183);
    g.beam(iron,[.391,.826,-.074],[.54,.686,-.076],.094,.085,7,.142);
  });
}

// Wide bases stay after mining. Only the rich seam and its glints disappear.
function seam(ctx,a) {
  const gem=a.kind==='crystal';
  const x=a.atX,z=a.atZ,y=height(ctx.p,x,z);
  const {g}=ctx.cell(x,z);
  const r=random(ctx.p.seed+'-'+a.id),mineral=new Form(),shine=new Form();
  g.place(x,y,z,a.yaw,()=>{
    g.loft(gem?0x556a73:0x685d5a,[[-.192,.838,.762,0,0,.49],[.284,.864,.703,-.036,0,.80],
      [.82,.623,.562,-.13,-.092,1],[1.025,.312,.393,-.22,-.145,.953]],8,
      v=>{v[0]+=(r()-.5)*.17;v[1]+=r()*.141;v[3]*=r()*.32+.76;});
    for(let i=0;i<9;i++){
      const u=Math.sin(i*TAU/9),v=Math.cos(i*TAU/9),s=.124+r()*.185;
      g.oval(mix(coal,gem?iron:ferrous,r()),u*.661,.047,v*.59,s,s*1.347,s*.96,6,3);
    }
    if(!gem)pick(g,.421,.046,.376,-.693);
  });
  if(gem) {
    for(let i=0;i<13;i++){
      const u=Math.sin(i*TAU/13),v=Math.cos(i*TAU/13);
      const d=.136+.427*r(),h=.412+r()*.611+(i%3===0?.541:0),s=.096+r()*.092;
      const x=u*d,z=v*d,y=.554+(1-d)*.306;
      const top=[x+u*h*.427,y+h,z+v*h*.435];
      const q=[x+u*h*.304,y+h*.744,z+v*h*.322];
      for(let j=0;j<6;j++) {
        function ring(c,k,r) {return [c[0]+Math.sin(k*TAU/6)*r,c[1],c[2]+Math.cos(k*TAU/6)*r];}
        const p0=ring([x,y,z],j,s*.846),p1=ring([x,y,z],j+1,s*.846);
        const p2=ring(q,j+1,s),p3=ring(q,j,s);
        mineral.face(tint(turquoise,j%2?1.27:.668),[p0,p1,p2,p3]);
        shine.face(tint(frost,j%2?1.154:.672),[p2,p3,top]);
        if(!j)shine.beam(frost,p1,p2,.011,.011);
      }
    }
  }else {
    for(let i=0;i<6;i++){
      const x=-.412+i*.161,z=(r()-.43)*.528,w=.121+r()*.139;
      mineral.beam(mix(ferrous,amber,r()),[x,.636,z],[x-.24,.922+r()*.411,z+.061],w,w,5,.807);
      for(let j=0;j<5;j++){
        const y=.426+j*.158;
        const v=(.712-(x*x*.291))*(1-.611*j/4);
        mineral.oval(mix(amber,brass,r()),x-.189*j/4,y,v,.135,.126,.104,6,3);
        if((i+j)%3===0)shine.oval(tint(seal,r()*.41+.539),x-.189*j/4,y+.048,v+.086,.049,.051,.026,5,3);
      }
    }
  }
  const object=ctx.add(mineral,a.id,x,y,z,a.yaw);
  const points=ctx.add(shine,a.id+' · highlights',x,y,z,a.yaw,true);
  const source=ctx.light(x,y+1.182,z,gem?frost:amber,gem?4.81:3.417);
  ctx.update((t,active)=>{
    const fresh=!active[a.id];
    object.visible=points.visible=fresh;
    source.power=fresh?1+.113*Math.sin(1.741*t):0;
  });
}

function dial(ctx,a) {
  const x=a.atX,z=a.atZ,y=height(ctx.p,x,z);
  const {g,lit}=ctx.cell(x,z);
  const number=Number(a.id.slice(-1));
  g.place(x,y,z,a.yaw,()=>{
    socket(g,number);
    g.loft(stone,[[-.16,.486,.486,0,0,.64],[.166,.512,.512],[.257,.34,.34],[1.117,.312,.312],
      [1.179,.411,.411],[1.342,.394,.394]],8);
    g.loft(copper,[[.233,.386,.386],[.311,.358,.358]],8);
    g.box(hinge,0,1.043,.312,.471,.584,.126);
    g.box(brass,0,1.089,.382,.411,.562,.045);
    g.box(shadow,0,1.103,.408,.134,.47,.022);
    g.box(hinge,0,1.514,-.147,.584,.486,.154);
    g.box(copper,0,1.524,-.061,.528,.39,.024);
    for(const s of [-1,1]) {
      g.oval(brass,s*.198,1.695,-.038,.04,.041,.039,6,4);
      g.beam(brass,[s*.263,1.264,.011],[s*.217,1.482,-.139],.062,.065,6);
    }
  });
  lit.place(x,y,z,a.yaw,()=>{
    for(let k=0;k<number;k++)lit.box(seal,(k-(number-1)*.5)*.114,1.514,-.034,.043,.232,.031);
  });
  const arm=new Form();
  arm.beam(iron,[0,0,-.036],[0,0,.43],.073,.075,7);
  arm.beam(royal,[-.224,0,.419],[.224,0,.419],.121,.121,8);
  for(const s of [-1,1])arm.oval(brass,s*.23,0,.419,.059,.074,.073,7,4);
  const lever=ctx.add(arm,a.id,x+Math.sin(a.yaw)*.379,y+1.055,z+Math.cos(a.yaw)*.379,a.yaw);
  lever.rotation.order='YXZ';
  const top=new Form();
  chime(top,number);
  const altitude=number===1?2.474:number===2?2.207:1.798;
  const part=ctx.add(top,a.id+' · chime',x-.064*Math.sin(a.yaw),y+altitude,z-.064*Math.cos(a.yaw),a.yaw);
  part.rotation.order='YXZ';
  const glow=new Form();
  glow.loft(frost,[[.367,.358,.358],[.403,.354,.354]],8,null,false);
  glow.loft(frost,[[1.307,.41,.41],[1.352,.403,.403]],8,null,false);
  const tell=ctx.add(glow,a.id+' · latch',x,y,z,a.yaw,true);
  const source=ctx.light(x,y+1.536,z,seal,4.05);
  let start=0,last=false;
  ctx.update((t,active,px,pz,reduced)=>{
    const on=!!active[a.id];
    if(on!==last){start=t;last=on;}
    const k=reduced?1:sat((t-start)*3.38);
    lever.rotation.x=on?-.844+1.778*(k*k*(3-2*k)):-.844;
    const ring=on&&!reduced?Math.max(0,1-(t-start)*.617):0;
    if(number===1)part.rotation.x=.653*ring*Math.sin((t-start)*14.16);
    if(number===2)part.rotation.z=on?k*TAU*1.315:0;
    if(number===3)part.rotation.z=ring*.083*Math.sin((t-start)*26);
    tell.visible=on;
    source.power=on?.594:.938+.157*Math.sin(2.917*t+number);
  });
}

// A line over a stone drain within reach of the seated worker. The cork
// dips during the task. The drain stays when the worker leaves.
function eelLine(ctx,a) {
  const x=a.atX+.56*Math.cos(a.yaw)+.36*Math.sin(a.yaw);
  const z=a.atZ-.56*Math.sin(a.yaw)+.36*Math.cos(a.yaw);
  const y=height(ctx.p,x,z),rise=height(ctx.p,a.atX,a.atZ)-y;
  const {g,lit}=ctx.cell(x,z);
  g.place(x,y,z,a.yaw,()=>{
    g.loft(shadow,[[-.14,.275,.275],[.128,.304,.304]],10);
    g.loft(0x1d636d,[[.128,.249,.249],[.137,.247,.247]],10);
    for(let k=0;k<10;k++){
      const t=k*TAU/10;
      g.place(.279*Math.sin(t),0,.279*Math.cos(t),t,()=>{
        g.box(tint(stone,.8+.14*(k%3)),0,.038,0,.169,.27,.078);
      });
    }
    g.beam(oak,[-.165,-.03,-.212],[-.165,.581+rise,-.212],.053,.053,6);
    g.beam(oak,[-.214,.501+rise,-.282],[.043,.641+rise,.037],.042,.042,6,.58);
    g.beam(cord,[-.165,.435+rise,-.212],[-.165,.501+rise,-.212],.069,.069,7);
    g.beam(linen,[.043,.641+rise,.037],[.038,.118,.044],.009,.009,5);
  });
  lit.place(x,y,z,a.yaw,()=>{
    for(const s of [-1,1])lit.beam(0x67a795,[s*.116,.143,0],[s*.093,.143,.071],.012,.011);
  });
  const cork=new Form();
  cork.oval(0xce4c25,.038,.169,.044,.042,.067,.042,7,4);
  cork.beam(linen,[.038,.173,.044],[.038,.198,.044],.087,.087,7,.891);
  const float=ctx.add(cork,'Refuge · eel line',x,y,z,a.yaw);
  ctx.update((t,active,px,pz,reduced)=>{
    float.visible=!active.worker;
    float.position.y=y+(reduced||active.workerPose!=='fish'?0:.019*Math.sin(t*6.8)-.01);
  });
}

function patient(ctx,a) {
  eelLine(ctx,a);
  const x=a.atX,z=a.atZ,y=height(ctx.p,x,z);
  const {g}=ctx.cell(x,z);
  const worker=person(ctx.p.site==='mine'?
    {role:'miner',seed:ctx.p.seed+'-ferrin',age:38,color:0xae6537,beard:true,hat:'hood'}:
    {role:'keeper',seed:ctx.p.seed+'-sedge',sex:'female',hair:5,style:'braid',age:53,color:0x567c85});
  worker.name='Exile · lost worker';
  worker.position.set(x,y+.036,z);
  worker.rotation.y=a.yaw;
  ctx.group.add(worker);
  g.place(x,y,z,a.yaw,()=>{
    g.oval(0x75554c,0,-.019,0,.502,.11,.571,9,4);
    pick(g,.542,.055,-.35,.46);
    g.beam(oak,[-.396,-.216,.094],[-.428,1.491,.048],.079,.074,7);
    g.box(hinge,-.462,1.461,.107,.092,.095,.483);
    g.beam(cord,[-.48,1.478,.322],[-.48,1.298,.322],.027,.031,6);
  });
  lantern(ctx,x-.48*Math.cos(a.yaw)+.322*Math.sin(a.yaw),y+.941,z+.48*Math.sin(a.yaw)+.322*Math.cos(a.yaw),.761);
  const state={action:'sit',fixedSeat:true,health:21,time:0};
  ctx.update((t,active,px,pz)=>{
    worker.visible=!active[a.id]&&(px-x)**2+(pz-z)**2<26**2;
    if(!worker.visible)return;
    state.time=t;
    state.action=active.workerPose==='sleep'?'doze':'sit';
    state.calling=active.workerPose==='signal';
    state.checkingLine=active.workerPose==='fish';
    animate(worker,state);
  });
}

function pallet(ctx,a) {
  const x=a.atX,z=a.atZ,y=height(ctx.p,x,z);
  const {g,lit}=ctx.cell(x,z);
  g.place(x,y,z,a.yaw,()=>g.place(-.249,0,.046,0,()=>{
    g.oval(0x5e5038,0,-.08,0,.986,.207,.604,12,4);
    g.oval(linen,0,.064,0,.916,.144,.482,12,5);
    g.oval(0x963d2a,-.163,.104,0,.731,.14,.506,12,5);
    for(const x of [-.68,.359])g.beam(brass,[x,.176,-.388],[x,.177,.391],.061,.037);
    g.beam(leather,[.635,.203,-.389],[.662,.206,.39],.246,.253,9);
    for(const s of [-1,1])g.beam(cord,[.654,.205,s*.229],[.655,.205,s*.289],.257,.261,9);
  },.718,1,.958));
  const bx=x+.657*Math.cos(a.yaw),bz=z-.657*Math.sin(a.yaw);
  brazier(g,lit,bx,y,bz);
  ctx.light(bx,y+.719,bz,0xff9144,4.42);
}

function hoop(g,c,r,w,vertical=1,n=32) {
  const point=(i,f,z)=>[Math.cos(i*TAU/n)*f,Math.sin(i*TAU/n)*f*vertical,z];
  for(let i=0;i<n;i++) {
    for(const s of [-1,1])g.face(tint(c,i%2?.956:1.089),[point(i,r,s*w*.456),point(i+1,r,s*w*.456),
      point(i+1,r-w,s*w*.456),point(i,r-w,s*w*.456)]);
    for(const d of [r,r-w])g.face(tint(c,.819),[point(i,d,-w*.456),point(i+1,d,-w*.456),
      point(i+1,d,w*.456),point(i,d,w*.456)]);
  }
}

// The river surveyors' tidal clock. Brass tides, copper river, silver gull.
// The survey discs are hinged. All latches must be open for the centre to rise.
function orrery(ctx,a) {
  const x=a.atX,z=a.atZ,y=height(ctx.p,x,z),h=1.85;
  const {g}=ctx.cell(x,z);
  g.place(x,y,z,a.yaw,()=>{
    g.loft(stone,[[-.201,1.248,1.192,0,0,.556],[.178,1.227,1.151],[.233,1.08,.995],
      [.326,1.096,1.006],[.414,.843,.773],[.651,.744,.715],[.693,.801,.79]],12);
    for(const [b,w] of [[.272,1.103],[.621,.787]])g.loft(brass,[[b,w,w],[b+.049,w,w]],16,null,false);
    for(const s of [-1,1]){
      g.beam(copper,[s*.405,.563,0],[s*1.091,1.805,0],.215,.17,8,.677);
      g.oval(brass,s*1.077,1.857,0,.116,.154,.135,8,4);
      g.beam(brass,[s*1.198,h,0],[s*.83,h,0],.122,.114,8);
      g.place(s*.971,.237,.43,0,()=>{
        g.loft(0xa69b7a,[[0,.147,.147],[.161,.142,.142],[.633,.098,.098],[.766,.136,.136]],7);
        g.oval(brass,0,.821,0,.101,.117,.103,7,4);
      });
    }
    g.place(0,h,0,0,()=>{
      hoop(g,copper,1.082,.098);
      hoop(g,brass,1.097,.032);
      for(let k=0;k<24;k++){
        const a=k*TAU/24,u=Math.cos(a),v=Math.sin(a);
        const r=k%6?.973:.856;
        g.beam(brass,[u*1.079,v*1.079,.053],[u*r,v*r,.055],k%3?.027:.058,.013);
      }
    });
    g.box(copper,0,.52,.792,.679,.328,.075);
    badge(g,brass,(u,v)=>[u*.28,.547+v*.27,.837]);
  });
  const face=new Form(),ring=new Form(),jewel=new Form();
  hoop(face,brass,.91,.084);
  hoop(face,copper,.742,.033);
  for(let k=0;k<12;k++){
    const a=k*TAU/12,u=Math.cos(a),v=Math.sin(a);
    face.beam(brass,[u*.711,v*.711,0],[u*.86,v*.86,0],.063,.055,6);
    face.oval(k%3?copper:steel,u*.839,v*.839,.048,.062,.079,.06,7,4);
  }
  hoop(ring,steel,.646,.054);
  ring.beam(brass,[0,-.613,0],[0,-.346,0],.056,.067,7);
  ring.beam(brass,[0,.613,0],[0,.346,0],.056,.067,7);
  record(jewel,ctx.p.site);
  const clock=ctx.add(face,'Survey calendar',x,y+h,z,a.yaw);
  const tides=ctx.add(ring,'Tides',x,y+h,z,a.yaw);
  const gull=ctx.add(jewel,'Archive record',x,y+h,z,a.yaw,true);
  const source=ctx.light(x,y+1.831,z,seal,6.136);
  const latch=ctx.p.stations.filter(q=>q.kind==='switch');
  ctx.update((t,active)=>{
    const ready=latch.every(q=>active[q.id]);
    clock.rotation.z=ready?t*.665:.277;
    tides.rotation.y=a.yaw+(ready?t*.851:.989);
    gull.visible=!active[a.id];
    gull.position.y=y+h+(ready?.049*Math.sin(t*2):0);
    gull.position.z=z+(ready?.517+.084*Math.cos(t):0);
    source.power=active[a.id]?.124:ready?1.471+.153*Math.sin(3*t):.633;
  });
}

function lair(ctx,a) {
  const {x,z}=a;
  const {f}=ctx.cell(x,z);
  // A scuffed ring of fallen ochre. The central arena stays clear.
  for(let k=0;k<27;k++){
    if(k%4===0)continue;
    const path=(i,r)=>{
      const X=x+Math.cos(i*TAU/27)*r,Z=z+Math.sin(i*TAU/27)*r;
      return [X,height(ctx.p,X,Z)+.048,Z];
    };
    f.face(k%3?0x914030:0xb85c34,[path(k,3.83),path(k+.918,3.861),path(k+.86,3.971),path(k,4.053)]);
  }
}

const builders={ore:seam,crystal:seam,switch:dial,worker:patient,rest:pallet,enemy:lair,relic:orrery};
export function chambers(ctx) {
  for(const a of ctx.p.stations)builders[a.kind](ctx,a);
}
