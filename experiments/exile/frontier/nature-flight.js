// Reconstruct a jay from shared stage, target and tick. All poses refer to
// the soles of the feet. Yaw turns a model facing +Z toward +X. Flight,
// moss and beak meet the same physical anchors on sloping ground.
import { clamp, deltaAngle, ground, ramp } from './valley.js';
import { HZ } from './mechanics.js';

export const JAY_DROP=8.8, JAY_RETURN=11.6, JAY_ALARM=5.4;
// Foot-to-acorn distance with the shoulders and neck fully flexed.
export const JAY_REACH=.152;
const turn=(from,to,u)=>from+deltaAngle(from,to)*u;
const lerp=(a,b,u)=>a+(b-a)*u;
const pulse=(t,a,b,c)=>ramp(a,b,t)*(1-ramp(b,c,t));
const tau=2*Math.PI;

export function jayAnchors(seed,site){
  const {x,z}=site,y=ground(x,z,seed);
  const home={x:x+.23,y:y+2.34,z:z+1.56,yaw:0};
  const high={x:x-1.69,y:y+3.69,z:z+.643,yaw:0};
  const beds=site.plots.map(({x,z},i)=>{
    const yaw=i===0?-1.25:i===1?(site.id==='grey'?1:-1)*1.14:1.29;
    const dx=Math.sin(yaw),dz=Math.cos(yaw);
    // A dry lip holds the loose earth level within each low stone ring.
    let lip=ground(x,z,seed);
    for(let k=0;k<10;k++){
      const a=tau*k/10;
      lip=Math.max(lip,ground(x+.36*Math.sin(a),z+.36*Math.cos(a),seed));
    }
    const center={x,y:lip+.072,z,yaw};
    const anchor=(step,level)=>{
      const u=x-step*dx,v=z-step*dz;
      return {x:u,y:level??ground(u,v,seed)+.009,z:v,yaw};
    };
    const land=anchor(1.02),mid=anchor(.614),dig=anchor(JAY_REACH,center.y);
    const direction=Math.atan2(land.x-home.x,land.z-home.z);
    return {land,mid,dig,center,direction};
  });
  return {home,high,beds};
}

function at(o,v){
  o.x=v.x;o.y=v.y;o.z=v.z;o.yaw=v.yaw;
}

// Watch both sides with a quick head turn, then hold monocular focus.
// Most poses reserve only small breathing motions for the whole body.
function rest(o,home,clock){
  at(o,home);
  const scan=(clock*.218)%1,check=(clock*.139)%1;
  o.head=.75*pulse(scan,.031,.09,.43)-.91*pulse(scan,.481,.54,.89);
  o.tilt=.285*Math.sin(clock*2.07)*pulse(check,.01,.36,.84);
  o.nod=.217*pulse(check,.28,.43,.78);
  o.crest=.16+.31*pulse(scan,.47,.59,.82);
  o.tail=.22*pulse(check,.68,.72,.92);
  o.carry=o.soil=o.hop=o.wing=o.peck=o.pitch=o.roll=o.call=o.flare=o.grounded=0;
}

function fly(o,t,span,ax,ay,az,heading,b,bank,lift){
  const u=clamp(t/span,0,1),h=ramp(0,1,u),s=Math.sin(Math.PI*u);
  const cross=s*s*bank;
  const dx=b.x-ax,dz=b.z-az,len=Math.hypot(dx,dz)||1;
  o.x=ax+dx*h+cross*dz/len;
  o.z=az+dz*h-cross*dx/len;
  o.y=lerp(ay,b.y,h)+s*lift;
  const dir=Math.atan2(dx,dz)+Math.atan2(Math.PI*Math.sin(tau*u)*bank,len*Math.max(.001,6*u*(1-u)));
  o.yaw=turn(turn(heading,dir,ramp(0,.31,u)),b.yaw,ramp(.73,1,u));
  o.wing=ramp(0,.11,u)*(1-ramp(.87,1,u));
  o.roll=-.276*bank*s;
  o.pitch=(Math.atan2(ay-b.y,len)*.56-.18*Math.cos(Math.PI*u))*s;
  o.flare=pulse(u,.59,.84,1);
  o.tail=-.1*s-.31*o.flare;
}

function hop(o,a,b,t){
  const m=ramp(0,1,t),h=Math.sin(Math.PI*t);
  o.x=lerp(a.x,b.x,m);o.y=lerp(a.y,b.y,m)+.146*h;o.z=lerp(a.z,b.z,m);
  o.yaw=turn(a.yaw,b.yaw,m);
  o.pitch=-.14*Math.sin(tau*t);
  o.hop=h;
}

function forage(o,t,marks,bed){
  const {home}=marks,{land,mid,dig,direction}=bed;
  const take=pulse(t,1.73,2.1,2.48);
  o.carry=t>=2.1&&t<JAY_DROP?1:0;
  if(t<3){
    o.peck=take;
    o.head*=1-ramp(.72,1.56,t);o.tilt*=1-take;
    o.nod=.27*pulse(t,.71,1.36,1.87);
    o.tail=.19*pulse(t,2.48,2.67,3);
    o.yaw=direction*ramp(2.41,2.96,t);
    o.crest=.268;
    return;
  }
  o.head=o.tilt=o.nod=o.crest=o.tail=0;
  if(t<4.65){
    fly(o,t-3,1.65,home.x,home.y,home.z,direction,land,-.62*Math.sign(dig.yaw),.56);
    return;
  }
  if(t<10.1){
    o.grounded=1;
    if(t<4.89)at(o,land);
    else if(t<5.22)hop(o,land,mid,(t-4.89)/.33);
    else if(t<5.42)at(o,mid);
    else if(t<5.81)hop(o,mid,dig,(t-5.42)/.39);
    else at(o,dig);
    o.head=1.09*pulse(t,5.83,6.03,6.49)-1.14*pulse(t,6.5,6.74,7.28);
    o.tilt=-.3*pulse(t,5.93,6.18,6.48);
    o.crest=.63*pulse(t,5.75,6.42,7.21);
    o.peck=.9*pulse(t,7.27,7.51,7.74)+.98*pulse(t,7.75,8.01,8.23)
      +pulse(t,8.36,JAY_DROP,9.06)+.943*pulse(t,9.07,9.33,9.65);
    o.soil=ramp(7.4,8.08,t);
    if(t>9.66){
      o.hop=.51*Math.sin(Math.PI*(t-9.66)/.44);
      o.y+=.12*o.hop;
    }
    o.yaw=turn(o.yaw,direction+Math.PI,ramp(9.66,10.1,t));
    return;
  }
  fly(o,t-10.1,JAY_RETURN-10.1,dig.x,dig.y,dig.z,direction+Math.PI,home,1.02*Math.sign(dig.yaw),.79);
  o.soil=1;
}

function alarm(o,t,marks){
  const {high,home}=marks;
  // Start from the interrupted pose, including a half-finished hop or
  // flight. Rush uphill, watch from a bare spur, then drop to the fork.
  const j=ramp(0,.22,t);
  o.head*=1-j;o.tilt*=1-j;o.nod*=1-j;o.peck*=1-j;
  o.hop*=1-j;o.soil*=1-j;o.grounded*=1-j;
  o.call=pulse(t,.04,.17,.29)+pulse(t,.34,.43,.59)+pulse(t,2.22,2.33,2.59);
  o.crest=lerp(o.crest,1,j)*(1-ramp(3.13,4.11,t));
  if(t<1.77){
    if(o.wing<.035&&t<.22)return;
    const wing=o.wing,roll=o.roll,pitch=o.pitch;
    const delay=wing<.035?.22:0;
    fly(o,t-delay,1.77-delay,o.x,o.y,o.z,o.yaw,high,.78,1.07);
    o.wing=lerp(wing,o.wing,j);o.roll=lerp(roll,o.roll,j);o.pitch=lerp(pitch,o.pitch,j);
  }else if(t<4.31){
    at(o,high);
    o.head=-.75*pulse(t,1.87,2.08,2.67)+.67*pulse(t,2.68,2.91,3.64);
    o.nod=.46*pulse(t,1.79,2.63,3.68);
    o.wing=o.pitch=o.roll=o.flare=0;
    o.peck=pulse(t,3.64,3.94,4.23);
    if(t>=3.94)o.carry=0;
  }else{
    o.carry=0;
    fly(o,t-4.31,JAY_ALARM-4.31,high.x,high.y,high.z,0,home,.32,.31);
  }
}

export function jayPose(w,site,out={},now=w.tick,marks=jayAnchors(w.seed,site)){
  const g=w.orchard[site.id],age=Math.max(0,(now-g.since)/HZ);
  const clock=now/HZ+(site.id==='grey'?0:2.27);
  const startled=g.stage==='alarm';
  rest(out,marks.home,startled?clock-age-g.abort/HZ:clock);
  if(g.stage==='forage'||startled&&g.abort){
    forage(out,startled?g.abort/HZ:age,marks,marks.beds[g.slot]);
  }
  if(startled)alarm(out,age,marks);
  if(g.stage==='cache')out.soil=1;
  out.clock=clock;
  return out;
}
