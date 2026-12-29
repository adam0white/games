// Visitors with no inventory, collisions or rewards. Gameplay animals live in
// w.herds and w.enemies. A trout only breaks the surface where one can be caught.
import { deltaAngle, clamp, geography, ground, riverWidth, riverX, waterLevel } from '../valley.js';
import { Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { billStrike, riverVisit } from './river.js';
import { HZ, nightRun } from '../mechanics.js';
import { animal } from './creatures.js';
import { animate, dispose, motion } from './rig.js';
import { jointPoint } from './traces.js';
import { lerp, random, sat, TAU } from './forms.js';

const sq=(a,x,z)=>(a.x-x)**2+(a.z-z)**2;
const smooth=u=>u*u*(3-2*u);
const turn=(yaw,goal,delta)=>yaw+deltaAngle(yaw,goal)*Math.min(1,delta);

// Clear of the tent lines, cart, fire, work sites and tied horses. The dog can
// step off this path to welcome a traveller at the south entrance to the camp.
const patrol=[
  [-34.85,26.4,'sit',3.8],[-31.85,23.55,'sniff',2.2],[-30.30,24.05,'idle',1.5],
  [-30.96,26.72,'sniff',2.6],[-33.5,27.20,'sit',4.9],[-36.85,26,'idle',1.9],
];
function campDog() {
  let x=patrol[0][0],z=patrol[0][1],yaw=-1.48,target=0,speed=0,wait=patrol[0][3];
  let visitor='',welcome=0,next=2.2;
  let stay=0,reply=null;
  const dog={
    point:null,
    linger(){stay=7;},
    greet(gate,answer){reply??={gate,time:0,answer};}
  };
  return (w,p,show,t,dt,sparse,reduced,shadow,opts)=>{
    const away=sq(p,x,z);
    if(away>5.5**2||p.mounted||p.speed>3||p.health<=0||opts.intro||opts.practice){reply=null;stay=0;}
    if(away>(sparse?21:32)**2)return;
    // Watch the nearest intruder. Stay on the edge of the camp during a raid.
    let alert=null,dist=11**2;
    for(const e of w.enemies)if(e.health>0&&sq(e,x,z)<dist){alert=e;dist=sq(e,x,z);}
    if(alert){reply=null;stay=0;}
    stay-=dt;next-=dt;
    welcome-=dt;
    if(!alert&&next<=0&&!reduced&&!reply&&stay<=0) {
      let closest=null,d2=5.8**2;
      for(const id in w.players) {
        const q=w.players[id];
        if(!q.online||!q.health||q.mounted||q.speed>2||q.x< -40||q.x> -30||q.z<24.8||q.z>28.2)continue;
        if(sq(q,x,z)<d2){closest=id;d2=sq(q,x,z);}
      }
      if(closest){visitor=closest;welcome=4.8;next=19;}
    }
    const q=w.players[visitor];
    const greet=!reply&&welcome>0&&q?.online&&q.health>0&&!q.mounted&&q.speed<3&&sq(q,x,z)<48;
    let [gx,gz,action]=patrol[target];
    if(alert||reduced) {
      action=alert?'bark':'sit';
      gx=x;gz=z;speed=0;
      const watch=alert||p;
      yaw=turn(yaw,Math.atan2(watch.x-x,watch.z-z),dt*6);
    } else if(reply) {
      // Walk to the near side of the traveller, clear of their boots and
      // shield. In first person stay where the player is looking.
      if(reply.x==null){
        const a=opts.yaw??p.yaw,c=Math.cos(a),s=Math.sin(a);
        const side=(x-p.x)*c+(z-p.z)*s<0?-1.23:1.23;
        reply.x=clamp(p.x+c*side+s*.86,-37.86,-30.5);
        reply.z=clamp(p.z+s*side-c*.86,25.11,27.3);
        if(sq(p,reply.x,reply.z)<1.2**2)reply.x=p.x+(p.x< -34?1.32:-1.32);
        if(opts.mode==='eyes'){reply.x=x;reply.z=z;}
      }
      gx=reply.x;gz=reply.z;
    } else if(greet) {
      gx=clamp(q.x,-37.86,-30.5);gz=clamp(q.z,25.11,27.3);
      action=welcome>1.3?'idle':'sit';
    } else if(stay>0){
      gx=x;gz=z;action='sit';
    }
    const dx=gx-x,dz=gz-z,d=Math.hypot(dx,dz);
    const goal=greet?1.51:.055;
    // The last step can leave a fraction of a millimetre beyond the
    // stopping radius. Settle the paws instead of walking in place.
    if(d>goal+.0001&&!alert&&!reduced){
      const heading=Math.atan2(dx,dz);
      yaw=turn(yaw,heading,dt*8.5);
      const aligned=Math.max(0,Math.cos(yaw-heading));
      const wanted=Math.min(greet||reply?3.85:1.79,(d-goal)*4+.32)*aligned;
      speed+=clamp(wanted-speed,-7*dt,5*dt);
      const step=Math.min(d-goal,speed*dt);
      x+=dx*step/d;z+=dz*step/d;
      action=speed>2.84?'run':speed>.094?'walk':'idle';
    }else{
      speed=0;
      if(greet&&!alert)yaw=turn(yaw,Math.atan2(q.x-x,q.z-z),dt*5.8);
      if(reply||stay>0&&!greet){
        yaw=turn(yaw,Math.atan2(p.x-x,p.z-z),dt*7);
        if(reply){
          if(reply.answer){reply.answer(x,z);reply.answer=null;}
          reply.time+=dt;
          action=!reduced&&reply.time<.92?'bow':reply.gate?'gate':'listen';
          if(reply.time>3.5){reply=null;stay=2;}
        }
      }else if(!greet&&!alert&&!reduced){
        wait-=dt;
        if(action==='sit'&&sq(p,x,z)<7**2)yaw=turn(yaw,Math.atan2(p.x-x,p.z-z),dt*2);
        if(wait<=0){target=(target+1)%patrol.length;wait=patrol[target][3];}
      }
    }
    const obj=show('dog',0,x,ground(x,z,w.seed),z,yaw,0,0,action,t,speed);
    shadow?.add(obj,1.07,1.88);
    dog.point=obj.position;
    if(!alert&&!opts.intro&&!opts.practice)return dog;
  };
}

function perches(seed) {
  // Set the wader's feet on the bed as the river rises. Recompute only after a
  // change in water level, with the same terrain sampler used by the authority.
  const places=[
    {x:74.91,z:90.20,yaw:-1.05},{x:70.6,z:92.8,yaw:1.18},{x:68.85,z:90.6,yaw:.77},
    {z:11.73,yaw:1.87},{z:19.37,yaw:1.23},{z:28.4,yaw:1.47}
  ];
  for(let i=0;i<3;i++){
    const b=places[i];b.y=ground(b.x,b.z,seed);
  }
  // Choose a real fishable pool on this bank, if one exists. Never signal
  // fish in an exhausted spot or on the opposite bank across deep water.
  for(let i=3;i<6;i++){
    const q=places[i],bank=riverX(q.z,seed)-riverWidth(q.z,seed);
    let best=5.7**2;
    for(const node of geography(seed).near(bank,q.z,5.7)) {
      if(node.kind!=='fish'||node.x>=riverX(node.z,seed))continue;
      const d=sq(node,bank,q.z);
      if(d<best){q.pool=node.key;best=d;}
    }
  }
  let prior=Infinity;
  function update(level) {
    if(Math.abs(level-prior)<.04)return;
    prior=level;
    for(let i=3;i<6;i++) {
      const q=places[i],bank=riverX(q.z,seed)-riverWidth(q.z,seed);
      let lo=bank-2.34,hi=bank+1.44;
      for(let j=0;j<9;j++) {
        const mid=(lo+hi)*.5;
        if(ground(mid,q.z,seed)>level-.18)lo=mid;else hi=mid;
      }
      q.x=(lo+hi)*.5;q.y=ground(q.x,q.z,seed);
    }
  }
  return {places,update};
}
function fishingBird(perch,first,i,cue) {
  let start=first,end=first,yaw=perch[first].yaw,duration=1,phase=1,rest=0;
  const at=new Vector3();
  let lastContact=-Infinity;
  return (w,p,show,t,dt,sparse,reduced,shadow)=>{
    const a=perch[start],b=perch[end],h=smooth(phase);
    const u=Math.sin(h*Math.PI),x=lerp(a.x,b.x,h)+u*1.82,z=lerp(a.z,b.z,h)+u*.54;
    if(sq(p,x,z)>(sparse?22:36)**2)return;
    const y=lerp(a.y,b.y,h)+Math.sin(phase*Math.PI)*2.891;
    const flying=phase<1;
    const beat=t%(cue?13.72:19.92),hunt=beat/4.177;
    const casting=cue&&!reduced&&!flying&&rest<=0&&hunt<1&&a.pool!=null&&
      !(w.regrow[a.pool]>w.tick)&&p.work?.key!==a.pool&&w.weather!=='storm'&&!nightRun(w);
    let action=casting?'fish':!reduced&&beat>7.1&&beat<9.8?'preen':'idle';
    if(flying){
      action='fly';
      const c=Math.cos(h*Math.PI)*Math.PI;
      yaw=turn(yaw,Math.atan2(b.x-a.x+c*1.82,b.z-a.z+c*.54),dt*9);
      phase=sat(phase+dt/duration);
      if(phase>=1){start=end;rest=2.5;}
    }else{
      yaw=turn(yaw,a.yaw+(casting||reduced?0:.158*Math.cos(t*1.243)),dt*2);
      rest-=dt;
      if(rest<=0&&!reduced)for(const id in w.players){
        const q=w.players[id];
        if(!q.online||sq(q,x,z)>3.46**2)continue;
        const right=first+(start-first+1)%3,left=first+(start-first+2)%3;
        end=sq(q,perch[right].x,perch[right].z)>3.8**2?right:left;
        duration=1.238+Math.hypot(perch[end].x-x,perch[end].z-z)*.138;
        phase=0;
        break;
      }
    }
    const obj=show('heron',i,x,y,z,yaw,flying?-.169*Math.cos(phase*Math.PI):0,
      flying?-.123*Math.sin(phase*TAU):0,action,t,0,casting?hunt:undefined);
    if(!flying&&first===0)shadow?.add(obj,.915,1.25);
    if(!casting||hunt<.57)return;
    const head=motion(obj).b.head;
    const age=beat-.587*4.177;
    jointPoint(at,head,0,-.007,.406);
    if(at.y<=waterLevel(w)&&age>=0&&t-lastContact>1.4){
      lastContact=t;cue.x=at.x;cue.z=at.z;
    }
    if(t<lastContact||t-lastContact>1.4)return;
    cue.time=t;cue.age=t-lastContact;
    if(hunt>.897)return;
    // Bring the trout crosswise up through the surface. Turn and draw it
    // into the bill as the neck straightens. Slots 4–9 belong to night fish.
    const swallow=smooth(sat((hunt-.799)/.098));
    jointPoint(at,head,0,-.012,.327-.278*swallow);
    const trout=show('fish',10,at.x,at.y,at.z,yaw+Math.PI*(.5+swallow*.5),
      -.94*swallow+.134*Math.sin(t*28.2),.273*Math.cos(t*18.71),'swim',t,4);
    trout.scale.setScalar(.418*(1-.986*swallow));
  };
}

// A small group follows a reach of river, with staggered banks at each end.
// Divide the valley into overlapping ranges to avoid creating distant actors.
function gulls(seed,r) {
  const birds=[];
  for(const z of [-127,-59,8,71,136])for(let i=0;i<4;i++){
    birds.push({z,i,phase:r()*.52+i*.121,angle:r()*TAU,h:6.7+r()*3.54,
      dx:r()*2,reach:19+r()*5.83,rate:.232+r()*.035});
  }
  return (w,p,show,t,dt,sparse,reduced)=>{
    const range=sparse?35:56;
    if(w.weather==='storm')return;
    let n=0;
    for(const b of birds) {
      if(b.i>=(reduced?1:sparse?2:4)||Math.abs(p.z-b.z)>range+b.reach)continue;
      const a=b.phase+t*b.rate*(reduced?.48:1),s=Math.sin(a),c=Math.cos(a);
      const z=b.z+b.reach*s,x=riverX(z,seed)+c*4.84+b.dx;
      if(sq(p,x,z)>range*range)continue;
      const y=b.h+.97*Math.sin(a*2+b.angle)+.58*Math.sin(t*.441+b.angle);
      const dx=(riverX(z+c,seed)-riverX(z,seed))*b.reach-s*4.84;
      const yaw=Math.atan2(dx,c*b.reach);
      const roll=.11*s+.479*Math.pow(s,7);
      const glide=reduced||Math.sin(t*1.043+b.angle)>.084;
      show('bird',n++,x,y,z,yaw,-.067*Math.cos(a*2+b.angle),roll,glide?'glide':'fly',t+b.angle);
    }
  };
}

function spawningRun(seed,r) {
  const fish=[],school=riverVisit(seed);
  const nodes=geography(seed).nodes;
  for(const q of nodes)if(q.kind==='fish'){
    const side=Math.sign(q.x-riverX(q.z,seed))||1;
    fish.push({key:q.key,x:q.x,z:q.z,side,clock:r()*7,period:5.67+r()*4.2});
  }
  return (w,p,show,t,dt,sparse,reduced)=>{
    const water=waterLevel(w);
    school(w,p,dt,sparse,reduced,null,show);
    let n=0;
    for(const q of fish) {
      if(sq(p,q.x,q.z)>(sparse?9:15)**2||w.regrow[q.key]>w.tick)continue;
      const line=p.work?.key===q.key;
      if(!line&&(reduced||nightRun(w)))continue;
      const f=line?(w.tick-p.work.nibble)/HZ/.59:(t+q.clock)%q.period/.604;
      if(f<0||f>1)continue;
      const z=q.z+.717-f*1.42;
      const x=riverX(z,seed)+q.side*(riverWidth(z,seed)-1.46-.241*Math.sin(Math.PI*f));
      const y=water-.174+(line?.76:.598)*4*f*(1-f);
      const pitch=1.923*(f-.5),yaw=Math.PI+(riverX(z-.21,seed)-riverX(z+.21,seed))*-2.09;
      show('fish',n++,x,y,z,yaw,pitch,.31*Math.sin(f*TAU),'swim',t,2.82);
      if(n>=(sparse?1:3))break;
    }
  };
}

export function fauna(scene,seed) {
  const pool={dog:[],fish:[],heron:[],bird:[]},active=[];
  const r=random(seed+'-fauna'),perch=perches(seed);
  const cue=billStrike(scene);
  const terrier=campDog(),visitors=[fishingBird(perch.places,0,0),fishingBird(perch.places,3,1,cue),gulls(seed,r),spawningRun(seed,r)];
  let dog;
  const state={time:0,action:'',speed:0,phase:undefined,dt:0};
  function show(kind,index,x,y,z,yaw,pitch,roll,action,time,speed=0,phase){
    let obj=pool[kind][index];
    if(!obj){
      obj=animal(kind,{seed:seed+'-'+kind+index});
      obj.rotation.order='YXZ';
      if(kind==='bird'||kind==='fish')obj.traverse(g=>{g.castShadow=false;});
      pool[kind][index]=obj;scene.add(obj);
    }
    obj.visible=true;active.push(obj);
    obj.position.set(x,y,z);
    obj.rotation.set(pitch,yaw,roll);
    state.action=action;state.time=time;state.speed=speed;state.phase=phase;
    animate(obj,state);
    return obj;
  }
  function update(w,p,camera,time,dt,quality,opts={}) {
    const sparse=quality==='light',reduced=!!opts.reduced,delta=opts.paused?0:clamp(dt,0,.1);
    state.dt=delta;
    for(const obj of active)obj.visible=false;
    active.length=0;
    cue.time=-1;
    perch.update(waterLevel(w));
    dog=terrier(w,p,show,time,delta,sparse,reduced,opts.shadows,opts);
    for(const visit of visitors)visit(w,p,show,time,delta,sparse,reduced,opts.shadows);
  }
  return {update,get dog(){return dog;},dispose(){
    dog=null;
    active.length=0;cue.time=-1;
    for(const list of Object.values(pool)){
      for(const obj of list)if(obj)dispose(obj);
      list.length=0;
    }
  }};
}
