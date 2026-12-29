// Visual history only. A world snapshot contains every live travelling arrow,
// torch, danger sector and relay step. Rejoining never needs an old effect.
import { Vector3 } from '../../../kitchen/vendor/r187/three.module.js';
import { BUILDINGS, GRAIN_CART, PLACES, PLOTS, OFFSETS, hallAt, clamp, floorAt, ground, geography, inFootprint, present, waterLevel } from '../valley.js';
import { chimneyTop } from './homes.js';
import { basketHeight, signalPlace } from '../signal-places.js';
import { billStrike, riverVisit, seep } from './river.js';
import { plan } from '../interior.js';
import { HZ, light } from '../mechanics.js';
import { MELEE_ARC, meleeReach } from '../combat.js';
import { GUARD_ARC, catchRadius, guarding } from '../defence.js';
import { hand, carriesShield } from '../progress.js';
import { weather } from './weather.js';
import { barley } from './feeding.js';
import { tracks } from './tracks.js';
import { sowEffects, scatter } from './boar-fx.js';
import { swordTrail, fishingLine, coldBreath, jointPoint, shieldBoss } from './traces.js';
import { firebrands, quenched } from './firebrands.js';
import { motion } from './rig.js';
import { tip as oarTip } from './rowing.js';
import { fallPath } from './felling.js';
import { TAU, lerp, random, sat } from './forms.js';
import { particles, ink, SPARK, HAZE, FLAKE, FIRE } from './particles.js';

const smoke=ink(0xbeb3a3), soot=ink(0x635e59), ember=ink(0xff9a39), flame=ink(0xff501c);
const gold=ink(0xffd580), ivory=ink(0xfff5cc), guard=ink(0xb6ebf7), threat=ink(0xff6b38);
const wake=ink(0xc4e7df), dust=ink(0xd6b68a), snow=ink(0xe9f6fa);
const brass=ink(0xe4984f), steel=ink(0xb2cad0), ash=ink(0x766252);
const pine=ink(0x53784a),bark=ink(0xc7884d),seedHusk=ink(0xeeb65d);
const contact=new Vector3();
const near=(a,b,r)=>(a.x-b.x)**2+(a.z-b.z)**2<r*r;
const loop=t=>t-Math.floor(t);
function ahead(w,x,z) {
  const y=floorAt(w,x,z);
  return (hallAt(x)?y:Math.max(y,waterLevel(w)))+.069;
}

function chimney(fx,x,y,z,t,i,scale,count,dark,reduced) {
  for(let j=0;j<count;j++) {
    const phase=loop(t*.194+i*.173+j/count);
    const v=phase*scale, a=i+j*.661+t*.631;
    const drift=v*(.987+phase*1.801);
    const fade=Math.sin(Math.PI*phase);
    fx.point(x+drift+.201*v*Math.cos(a),y+v*5.51,z-.91*v+.31*v*Math.sin(a*1.7),
      dark?soot:smoke,fade*(dark?.37:.234)*(reduced?.49:1),(.671+phase*1.98)*scale,HAZE);
  }
}

function blaze(fx,x,y,z,t,s,hot) {
  const n=hot?8:4;
  fx.point(x,y+.24*s,z,ember,.291,2.612*s,HAZE);
  for(let j=0;j<n;j++) {
    const turn=j*TAU/n;
    const pulse=.82+.21*Math.sin(t*9+j*2.3);
    fx.point(x+.378*s*Math.sin(turn),y+.364*s*pulse,z+.383*s*Math.cos(turn),
      j%2?ember:flame,.916,s*(1.094+.428*pulse),FIRE);
  }
}

function flicker(fx,x,y,z,t,count,s) {
  for(let k=0;k<count;k++) {
    const phase=loop(.711*t+k/count), a=t*1.233+2.846*k;
    fx.point(x+s*(Math.sin(a)*.346+.287*phase),y+s*(.123+phase*1.977),z+.309*s*Math.cos(a),
      k%3===1?gold:ember,.95*(1-phase*phase),(.058+.023*Math.sin(a*3))*s,SPARK);
  }
}

// Floor-conforming arc. The warning uses the same reach and angle that the
// authority will test when the swing lands. Water ripples stay horizontal.
function arc(fx,w,x,y,z,r,start,end,width,c,opacity,n=19) {
  let ax,az,ay,bx,bz,by;
  for(let k=0;k<=n;k++) {
    const a=lerp(start,end,k/n), u=Math.sin(a), v=-Math.cos(a);
    const cx=x+u*r,cz=z+v*r,dx=x+u*(r-width),dz=z+v*(r-width);
    const cy=y??ahead(w,cx,cz),dy=y??ahead(w,dx,dz);
    if(k)fx.strip(ax,ay,az,cx,cy,cz,dx,dy,dz,bx,by,bz,c,opacity,opacity*.28);
    ax=cx;ay=cy;az=cz;bx=dx;by=dy;bz=dz;
  }
}

function plunge(fx,w,cue,sparse) {
  const {x,z,age}=cue,y=waterLevel(w)+.047;
  // A darker pause between the first impact and the beak lifting again.
  for(let j=0;j<2;j++){
    const t=age-.172*j;
    if(t<0)break;
    arc(fx,w,x,y,z,.036+.643*t,0,TAU,.034,wake,.66*sat(1-t*.88),sparse?10:17);
    for(let i=0;i<(sparse?4:9);i++){
      const a=i*2.398+j,h=t*(1.11+.239*(i%5)-4.9*t);
      if(h<0)continue;
      const r=t*(.72+.163*(i%3));
      fx.point(x+r*Math.sin(a),y+h,z+r*Math.cos(a),wake,.814,.043,FLAKE);
    }
  }
}

function telegraph(fx,w,e,tick,sparse,obj,reduced) {
  const a=e.attack;
  if(e.health<=0)return;
  if(!a){
    if(e.block&&e.kind==='captain'){
      arc(fx,w,e.x,null,e.z,1.13,e.yaw-GUARD_ARC,e.yaw+GUARD_ARC,.112,guard,.811,sparse?9:15);
      if(shieldBoss(contact,obj))fx.point(contact.x,contact.y,contact.z,guard,.71,.218,SPARK);
    }
    return;
  }
  const u=sat((tick-e.since)/Math.max(1,a.at-e.since));
  const x=e.x, z=e.z, dir=a.yaw;
  const opacity=.41+.49*u;
  if(a.target==='fire'||a.target==='cart'){
    // Draw attention to the load. A cart blow is not a threat to players.
    const yaw=dir+Math.PI;
    arc(fx,w,GRAIN_CART.x,null,GRAIN_CART.z,2.32,yaw-.91,yaw+.91,
      a.target==='fire'?.254:.139,ember,opacity,sparse?8:15);
    return;
  }
  if(e.kind==='archer') {
    // Only show the line at the feet of the intended target. A wall or a
    // change of elevation can stop the actual projectile after release.
    const q=w.players[a.target];
    if(!q)return;
    const y=ahead(w,q.x,q.z);
    arc(fx,w,q.x,y,q.z,.71,0,TAU,.109,threat,opacity,15);
    arc(fx,w,q.x,y+.009,q.z,.88-.307*u,dir+Math.PI-.44,dir+Math.PI+.44,.104,ivory,opacity,6);
    return;
  }
  const range=meleeReach(e.kind), n=sparse?9:16;
  const back=e.returning||a.returning,paired=e.paired||a.paired;
  arc(fx,w,x,null,z,range,dir-MELEE_ARC,dir+MELEE_ARC,.159,back?gold:threat,opacity,n);
  arc(fx,w,x,null,z,.49+(range-.48)*u,dir-MELEE_ARC,dir+MELEE_ARC,.296,back?threat:ember,.38+.23*u,n);
  // Two edges announce a pair. The bright segment crosses from the
  // opposite side on the return. Keep both tells on low quality.
  if(paired||back){
    if(paired)arc(fx,w,x,null,z,range-.269,dir-MELEE_ARC,dir+MELEE_ARC,.091,gold,opacity,n);
    const a=dir+MELEE_ARC*(back?-1:1)*(reduced?.6:1-2*u)*.79;
    arc(fx,w,x,null,z,range+.016,a-.18,a+.18,.24,ivory,.89,4);
    const blade=motion(obj)?.b?.weapon;
    if(blade&&u>.12&&u<.87){
      jointPoint(contact,blade,0,.19,1.124);
      fx.point(contact.x,contact.y,contact.z,back?gold:ivory,.94,back?.322:.235,SPARK);
    }
  }
  for(let side=-1;side<=1;side+=2) {
    const a=dir+side*MELEE_ARC, dx=Math.sin(a),dz=-Math.cos(a),rx=dz*.037,rz=-dx*.037;
    const sx=x+dx*.623,sz=z+dz*.623,tx=x+dx*range,tz=z+dz*range;
    const sy=ahead(w,sx,sz),ty=ahead(w,tx,tz);
    fx.strip(sx-rx,sy,sz-rz,sx+rx,sy,sz+rz,tx+rx,ty,tz+rz,tx-rx,ty,tz-rz,threat,.118,opacity);
  }
}

function slash(fx,w,q,tick,enemy,obj) {
  if(q.motion!=='strike'||q.until<=tick||q.health<=0||q.brand)return;
  if(swordTrail(fx,obj,q,tick,q.returning?ember:enemy?gold:ivory))return;
  const phase=(tick-q.since)/Math.max(1,q.until-q.since);
  const hit=q.contactPhase??.4;
  const a=phase-hit;
  if(a<-.155||a>.22)return;
  const x=q.x,z=q.z;
  const y=floorAt(w,x,z)+(q.mounted?1.91:q.kind==='wolf'?.585:q.kind==='boar'?.696:1.231);
  const r=q.kind==='wolf'?.952:q.kind==='boar'?1.129:q.kind==='captain'?1.831:1.482;
  const end=sat((a+.15)/.267);
  const fade=sat((.22-a)/.12)*sat(end*2.61);
  let x1,y1,z1,x2,y2,z2;
  for(let i=0;i<=13;i++){
    const k=i/13,v=sat(end-.552*(1-k)),turn=q.returning?-1:1;
    const yaw=q.yaw+turn*(1.186-v*2.372),dy=turn*(.516-v)*r*.72;
    const dx=Math.sin(yaw),dz=-Math.cos(yaw),wedge=(.035+.136*Math.sin(k*Math.PI))*r;
    const x3=x+dx*r,y3=y+dy,z3=z+dz*r,x4=x3-dx*wedge,y4=y3-dy*.11,z4=z3-dz*wedge;
    if(i)fx.strip(x1,y1,z1,x3,y3,z3,x4,y4,z4,x2,y2,z2,enemy?gold:ivory,.786*k*fade,.069*k*fade);
    x1=x3;y1=y3;z1=z3;x2=x4;y2=y4;z2=z4;
  }
}

function arrow(fx,x,y,z,dx,dy,dz,hostile) {
  const norm=Math.hypot(dx,dy,dz)||1;
  const vx=dx/norm,vy=dy/norm,vz=dz/norm;
  const x0=x-.845*vx,y0=y-.845*vy,z0=z-.845*vz;
  const s=.017;
  // Crossed planes keep the shaft and fletching readable edge-on.
  fx.strip(x-vz*s,y,z+vx*s,x+vz*s,y,z-vx*s,x0+vz*s,y0,z0-vx*s,x0-vz*s,y0,z0+vx*s,ash,1);
  fx.strip(x,y+s,z,x,y-s,z,x0,y0-s,z0,x0,y0+s,z0,brass,1);
  fx.strip(x+.106*vx,y+.106*vy,z+.106*vz,x+.106*vx,y+.106*vy,z+.106*vz,
    x-.044*vx,y-.044*vy+.045,z-.044*vz,x-.044*vx,y-.044*vy-.045,z-.044*vz,steel,1);
  fx.strip(x0,y0+.062,z0,x0,y0-.062,z0,x0+.194*vx,y0+.194*vy-.022,z0+.194*vz,
    x0+.194*vx,y0+.194*vy+.022,z0+.194*vz,hostile?threat:ivory,1);
  fx.point(x,y,z,hostile?ember:ivory,.89,.113,SPARK);
}

function watchEvents(fx,r,prints) {
  let last=-1, prior=-1, domain='', disabled=false;
  const splashes=Array.from({length:24},()=>({age:1,life:0}));
  const traces=Array.from({length:6},()=>({age:1,life:0}));
  const signals=Array.from({length:8},()=>({life:0}));
  let cursor=0, fired=0, tone=0;
  const steps=new Map();

  function ripple(x,z,size,life) {
    const q=splashes[cursor];
    cursor=(cursor+1)%splashes.length;
    q.x=x;q.z=z;q.size=size;q.age=0;q.life=life;
  }
  function signal(){
    const hit=signals[tone];
    tone=(tone+1)%signals.length;
    hit.life=.041;hit.chips=true;hit.work=null;hit.falling=false;
    return hit;
  }
  function blades(w,actor,data,small){
    const b=motion(actor)?.b;
    if(!b)return;
    const level=waterLevel(w);
    for(const side of [-1,1]){
      const blade=side===1?b.job1:b['job-1'];
      if(!blade?.scale.x)continue;
      jointPoint(contact,blade,0,0,oarTip);
      const {x,y,z}=contact;
      const under=y<level&&ground(x,z,w.seed)<level;
      // Each catch or release creates one disturbance. Ripples stay at
      // the world position the paddle crossed, then the hull moves on.
      if(under!==!!data[side]){
        ripple(x,z,under?.799:.491,under?.93:.643);
        fx.burst(x,level+.042,z,wake,small?4:9,under?1.351:.762,FLAKE);
      }
      data[side]=under;
    }
  }
  function step(w,q,small,wild=false,actor=null) {
    let data=steps.get(q.id);
    if(!data){
      data={x:q.x,z:q.z,walk:0,side:1};
      steps.set(q.id,data);
    }
    const boar=wild&&q.kind==='boar';
    if(boar){
      if(q.motion==='wallow'||q.motion==='root')data.damp=w.tick+HZ*17;
      scatter(fx,w,q,prior,small);
    }
    const d=Math.hypot(q.x-data.x,q.z-data.z);
    data.x=q.x;data.z=q.z;data.seen=w.tick;
    if(!domain&&q.sailing&&q.health>0){
      blades(w,actor,data,small);
      return;
    }
    data[-1]=data[1]=false;
    if(!wild&&!q.health||d<.012||d>3)return;
    const interval=boar?(q.speed>4?.677:.454):wild?.684:q.mounted?.831:q.swimming?.632:q.speed>5?1.386:.912;
    data.walk+=d;
    if(data.walk<interval)return;
    data.walk%=interval;
    data.side*=-1;
    const c=Math.cos(q.yaw),s=Math.sin(q.yaw),width=data.side*(q.mounted?.289:.133);
    const tail=q.mounted?.671:boar?.412:.217;
    const x=q.x+c*width-s*tail,z=q.z+s*width+c*tail;
    const y=floorAt(w,x,z),water=domain?-Infinity:waterLevel(w);
    if(!domain&&(water>y+.033 || q.swimming)) {
      data.damp=w.tick+4*HZ;
      ripple(x,z,.801,.917);
      fx.burst(x,water+.03,z,wake,small?2:5,1.182,FLAKE);
    }else{
      if(!domain)prints.stamp(w,q,x,y,z,c,s,data.damp>w.tick||boar&&q.speed>3.16);
      if(wild&&!boar||q.speed<=1.39)return;
      const wet=!domain&&(w.weather==='rain'||w.weather==='storm');
      const hue=domain?ash:w.season==='winter'?snow:wet?ash:dust;
      const size=q.mounted?.28:boar?.276:.154;
      fx.spawn(x,y+.076,z,-s*.442,.284+r()*.368,c*.442,.653,hue,wet?.238:.481,size,.481,.515+r()*.25);
      if(boar&&q.speed>4.5)fx.burst(x,y+.108,z,wet?ash:hue,small?2:4,1.286,FLAKE);
    }
  }

  function respond(w,p,q,small,actors) {
    const {x,z,kind}=q;
    if(!near(q,p,52))return;
    const y=floorAt(w,x,z), owner=w.players[q.actor];
    const center=y+(owner?.mounted?1.832:1.098);
    if(domain&&q.station) {
      const station=plan(w.seed,domain).stations.find(s=>s.id===q.station);
      if(!station)return;
      const at=OFFSETS[domain]+station.atX,base=floorAt(w,at,station.atZ),z=station.atZ;
      if(kind==='take') {
        // Delay the chips until the miner's hands reach the stone.
        const hit=signal();
        hit.x=at;hit.z=z;hit.y=base+.922;hit.life=.041;
        hit.age=-Math.max(0,((owner?.until??q.t)-q.t)*.46/HZ-(w.tick-q.t)/HZ);
        hit.chips=true;hit.color=station.kind==='ore'?gold:guard;
      }else if(kind==='bell'||kind==='refuse'){
        const sound=signal();
        sound.x=at;sound.z=z;sound.y=base+1.82;sound.life=.786;sound.age=0;
        sound.chips=false;sound.color=kind==='refuse'?threat:gold;
        fx.burst(at,base+1.932,z,sound.color,small?5:13,1.761);
      }else if(q.station==='rest')fx.burst(at,base+.746,z,ember,small?3:7,1.145);
      return;
    }
    if(kind==='catch'){
      quenched(fx,w,q,actors?.get(q.actor),small,false);
    }else if(kind==='parry'||kind==='block'||kind==='hit') {
      const stop=kind!=='hit',parry=kind==='parry',enemy=!owner&&w.enemies.find(e=>e.id===q.actor);
      const yaw=owner?.yaw??enemy?.yaw??0,boss=stop&&shieldBoss(contact,actors?.get(q.actor));
      const u=boss?contact.x:x+(stop?.574:0)*Math.sin(yaw),v=boss?contact.z:z-(stop?.574:0)*Math.cos(yaw);
      const height=boss?contact.y:enemy&&(enemy.kind==='wolf'||enemy.kind==='boar')?y+.58:center;
      fx.burst(u,height,v,parry?guard:stop?gold:brass,small?5:parry?21:11,parry?3.471:2.074);
      fx.spawn(u,height,v,0,0,0,0,parry?ivory:gold,.861,.285,.672,.136,HAZE);
    }else if(!domain&&kind==='volley'){
      const target=w.enemies.find(e=>e.id===q.to);
      if(!target)return;
      const shot=traces[fired];fired=(fired+1)%traces.length;
      const [,x,z,yaw]=PLOTS.tower;
      const bolt=w.built.tower>=3;
      shot.x=x+(bolt?2.362*Math.sin(yaw):0);
      shot.z=z+(bolt?2.362*Math.cos(yaw):0);
      shot.y=floorAt(w,x,z)+(bolt?5.796:6.831);
      shot.dx=target.x-shot.x;shot.dz=target.z-shot.z;
      shot.dy=floorAt(w,target.x,target.z)+1-shot.y;shot.age=0;shot.life=.218;
    }else if(!domain&&kind==='gather'&&owner?.work&&owner.motion==='work'){
      const n=geography(w.seed).nodes[owner.work.key];
      if(!n)return;
      const timber=n.kind==='wood';
      const radius=n.scale*(timber?.233:.469);
      const hit=signal();
      hit.work=owner.work.key;hit.actor=owner.id;
      hit.x=n.x-radius*Math.sin(owner.yaw);
      hit.z=n.z+radius*Math.cos(owner.yaw);
      hit.y=n.y+(timber?.841:.749*n.scale);
      hit.color=timber?bark:n.kind==='iron'?gold:steel;
      hit.age=(w.tick-.5*(q.t+owner.until))/HZ;
    }else if(!domain&&kind==='take'&&q.item==='wood'){
      const n=geography(w.seed).nodes[q.key];
      if(!n)return;
      const path=fallPath(w,n,owner),d=4.5*n.scale*Math.sin(path.angle);
      const hit=signal();
      hit.x=n.x+d*path.dx;hit.z=n.z+d*path.dz;
      hit.y=ground(hit.x,hit.z,w.seed)+.42;
      hit.color=w.season==='winter'?snow:w.season==='autumn'?seedHusk:pine;
      hit.age=(w.tick-q.t)/HZ-path.duration;hit.falling=true;
      fx.burst(x,y+.325*n.scale,z,bark,small?3:6,1.61,FLAKE);
    }else if(!domain&&kind==='take'&&(q.item==='grain'||q.item==='herb')){
      fx.burst(x,y+.281,z,q.item==='grain'?seedHusk:pine,small?3:8,1.16,FLAKE);
    }else if(!domain&&(kind==='nibble'||kind==='miss'||kind==='take'&&q.item==='fish')){
      const top=waterLevel(w);
      ripple(x,z,1.257,.759);
      fx.burst(x,top+.041,z,wake,small?3:10,1.846,FLAKE);
    }else if(kind==='build'||kind==='take'||kind==='cargo'||kind==='fall') {
      fx.burst(x,y+.117,z,q.item==='stone'||q.item==='iron'?smoke:dust,small?3:7,kind==='build'?1.617:.921,HAZE);
    }else if(kind==='smoke'||kind==='torch'||kind==='recover') {
      fx.burst(x,y+.622,z,kind==='recover'?ivory:ember,small?5:13,2.164);
    }
  }
  function update(w,p,dt,sparse,reduced,site,actors) {
    if(last<0||w.seq<last||w.tick<prior||w.tick-prior>HZ*4||domain!==site||disabled!==reduced) {
      domain=site;disabled=reduced;
      last=w.seq;prior=-1;steps.clear();fx.clear();prints.clear();
      for(const q of splashes)q.life=0;
      for(const q of traces)q.life=0;
      for(const q of signals)q.life=0;
    }
    if(reduced){
      if(w.seq!==last)for(const q of w.events)if(q.kind==='catch'&&q.seq>last&&w.tick-q.t<=HZ&&near(q,p,32))
        quenched(fx,w,q,actors?.get(q.actor),sparse,true);
      last=w.seq;prior=w.tick;return;
    }
    if(w.seq!==last) {
      for(const q of w.events)if(q.seq>last&&w.tick-q.t<=HZ)respond(w,p,q,sparse,actors);
      last=w.seq;
    }
    if(w.tick!==prior) {
      for(const id in w.players) {
        const q=w.players[id];
        if(q.online&&near(q,p,28))step(w,q,sparse,false,actors?.get(id));
      }
      if(!sparse)for(const q of w.enemies)if(near(q,p,19))step(w,q,true);
      if(!site)for(const q of w.herds)if((!sparse||q.kind==='boar')&&near(q,p,15))step(w,q,sparse,true);
      if(steps.size>33)for(const [key,v] of steps)if(w.tick-v.seen>HZ*2)steps.delete(key);
      prior=w.tick;
    }
    for(const q of signals)if(q.life) {
      q.age+=dt;
      if(q.age<0)continue;
      if(q.chips){
        if(q.work!=null&&w.players[q.actor]?.work?.key!==q.work&&!(w.regrow[q.work]>w.tick)){
          q.life=0;continue;
        }
        const spray=q.falling||q.color===bark;
        fx.burst(q.x,q.y,q.z,q.color,sparse?5:14,q.falling?3.13:2.287,spray?FLAKE:SPARK);
        fx.burst(q.x,q.y-.22,q.z,spray?dust:ash,sparse?3:8,q.falling?1.746:.871,HAZE);
        q.life=0;
      }else{
        const f=sat(q.age/q.life);
        arc(fx,w,q.x,q.y+.226*f,q.z,.166+2.021*f,0,TAU,.066,q.color,.619*(1-f),sparse?12:21);
        if(f>=1)q.life=0;
      }
    }
    for(const q of splashes)if(q.age<q.life) {
      q.age+=dt;const f=q.age/q.life;
      arc(fx,w,q.x,waterLevel(w)+.052,q.z,.05+f*q.size,0,TAU,.061,wake,.638*(1-sat(f)),13);
    }
    for(const q of traces)if(q.age<q.life) {
      q.age+=dt;const f=sat(q.age/q.life);
      arrow(fx,q.x+q.dx*f,q.y+q.dy*f,q.z+q.dz*f,q.dx,q.dy,q.dz,false);
    }
  }
  return update;
}

function hearths(seed) {
  const stacks=[];
  for(const house of BUILDINGS){
    const top=chimneyTop(house.kind);
    if(!top)continue;
    const {x,z,angle}=house,c=Math.cos(angle),s=Math.sin(angle);
    const y=ground(x,z,seed);
    stacks.push({house,x:x+top.x*c+top.z*s,y:y+top.y,z:z+top.z*c-top.x*s,
      kiln:house.kind==='forge',coalsX:x+1.728*c+2.413*s,coalsZ:z+2.413*c-1.728*s,coalsY:y+.627});
  }
  return (fx,w,p,t,small,reduced)=>{
    const cold=w.season==='winter'||w.weather==='snow';
    for(const q of stacks){
      if(!present(w,q.house)||!near(p,q,small?32:53))continue;
      const warm=cold||q.kiln||q.house.kind==='inn';
      const size=warm?.741:.551;
      chimney(fx,q.x,q.y,q.z,t,q.house.x,size,small?4:7,q.kiln,reduced);
      if(q.kiln){
        fx.point(q.coalsX,q.coalsY,q.coalsZ,ember,.318,1.134);
        if(!reduced)flicker(fx,q.coalsX,q.coalsY,q.coalsZ,t,small?2:4,.556);
      }
    }
  };
}

export function effects(scene,seed) {
  const r=random(seed+'-air'),fx=particles(scene,r);
  const brands=firebrands(scene,fx),bill=billStrike(scene);
  const prints=tracks(fx),watch=watchEvents(fx,r,prints),grotto=seep(seed),stacks=hearths(seed);
  let sky,school;
  const fires=BUILDINGS.filter(b=>b.kind==='campfire'||b.kind==='beacon').map(b=>({
    x:b.x,z:b.z,y:ground(b.x,b.z,seed)+(b.kind==='beacon'?4.813:.223),beacon:b.kind==='beacon'
  }));
  let prevTick=-1,between=0;
  function update(w,p,camera,time,dt,quality,opts={}) {
    const sparse=quality==='light', reduced=!!opts.reduced;
    const delta=opts.paused?0:clamp(dt,0,.100), t=reduced?time*.166:time;
    between=prevTick===w.tick?Math.min(.91,between+delta*HZ):0;
    prevTick=w.tick;
    const tick=w.tick+between;
    const site=hallAt(p.x);
    watch(w,p,delta,sparse,reduced,site,opts.actors);
    if(!site)for(const q of fires) {
      const visible=near(p,q,sparse?36:64);
      if(!visible)continue;
      const h=q.beacon?1.413:1;
      chimney(fx,q.x,q.y+.311,q.z,t,q.x,h,sparse?6:11,false,reduced);
      if(!reduced)flicker(fx,q.x,q.y,q.z,t,sparse?3:9,h);
      fx.point(q.x,q.y+.239,q.z,ember,.179,1.892*h);
    }
    for(const q of w.fires)if(near(p,q,50)){
      const y=floorAt(w,q.x,q.z)+(!site&&inFootprint(q.x,q.z,GRAIN_CART,.13)?.717:0);
      blaze(fx,q.x,y,q.z,t,1.22,true);
      chimney(fx,q.x,y+.373,q.z,t,q.id,1.117,sparse?6:11,true,reduced);
      if(!reduced)flicker(fx,q.x,y,q.z,t,5,1.041);
      arc(fx,w,q.x,null,q.z,1.32,0,TAU,.176,threat,.682,21);
    }
    const relay=!site&&w.trial;
    if(relay?.id==='relay')for(let i=0;i<=relay.step&&i<relay.route.length;i++) {
      const b=PLACES[relay.route[i]];
      if(!b||!near(p,b,104))continue;
      const point=signalPlace(w,relay.route[i]),y=point.y+basketHeight;
      if(i<relay.step) {
        blaze(fx,point.x,y,point.z,t,1.063,false);
        chimney(fx,point.x,y+.5,point.z,t,i,1.613,sparse?6:12,true,reduced);
      } else {
        // This is the interaction radius, not a world-space reticle.
        arc(fx,w,b.x,null,b.z,5.5,0,TAU,.135,gold,.713,40);
        flicker(fx,point.x,y,point.z,t,reduced?4:14,1.45);
        fx.point(point.x,y+.34,point.z,gold,.411,1.766);
      }
    }
    let covered=false;
    for(const q of w.shots)if(hallAt(q.x)===site){
      if(!q.brand)arrow(fx,q.x+q.dx*between,q.y+q.dy*between,q.z+q.dz*between,q.dx,q.dy,q.dz,q.hostile);
      else if(near(p,q,54)){
        brands.thrown(q,tick,between,sparse,reduced);
        if(!covered&&near(q,p,10)&&guarding(p,(q.yaw??Math.atan2(q.dx,-q.dz))+Math.PI)&&p.gear&&carriesShield(hand(p).kind)){
          arc(fx,w,p.x,null,p.z,catchRadius,p.yaw-GUARD_ARC,p.yaw+GUARD_ARC,.123,guard,.863,sparse?10:16);
          covered=true;
        }
      }
    }
    for(const e of w.enemies)if(near(p,e,29)) {
      const obj=opts.actors?.get(e.id);
      if(e.health>0&&e.attack?.target==='fire')brands.held(w,e,obj,tick,sparse,reduced);
      telegraph(fx,w,e,tick,sparse,obj,reduced);
      if(!reduced)slash(fx,w,e,tick,true,obj);
    }
    brands.draw();
    if(!site)for(const q of w.herds)if(q.kind==='boar'&&near(p,q,23))sowEffects(fx,w,q,tick,sparse,reduced);
    for(const id in w.players){
      const q=w.players[id];
      if(!q.online||!near(p,q,27))continue;
      const obj=opts.actors?.get(id);
      if(obj?.userData.meal)barley(fx,w,obj,obj.userData.meal);
      if(!reduced)slash(fx,w,q,tick,false,obj);
      if(!site&&q.work)fishingLine(fx,w,q,obj,camera,tick);
      if(!site&&!reduced&&q.health>0&&!q.swimming&&near(q,p,12)&&
          (w.season==='winter'||w.weather==='snow'||obj?.position.y>31)){
        coldBreath(fx,obj,t);
        if(!sparse)coldBreath(fx,opts.actors?.get('horse'+id),t);
      }
    }
    if(!site){
      stacks(fx,w,p,t,sparse,reduced);
      sky??=weather(fx,random(seed+'-weather'));
      sky(w,camera,t,sparse,reduced,1-light(w));
      school??=riverVisit(seed);
      school(w,p,delta,sparse,reduced,fx,null);
      if(!reduced&&bill.time===time&&bill.time>=0)plunge(fx,w,bill,sparse);
      if(!reduced)prints.update(w,p,sparse);
    }else grotto(fx,w,p,site,t,sparse,reduced);
    fx.draw(delta);
  }
  return {update,dispose(){brands.dispose();fx.dispose();}};
}
