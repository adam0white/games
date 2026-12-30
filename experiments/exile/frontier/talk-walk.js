// Conversations never move an NPC, reserve their time, or authorize a sale.
// A companion uses ordinary, cancellable movement in the same shared clock.
import { caravanAt } from './economy.js';
import { carrierSpot } from './wayfarers.js';
import { unavailable, gone } from './absence.js';
import { danger } from './life.js';
import { distance } from './valley.js';
import { HZ, travelPace } from './mechanics.js';
import { clear } from './road-step.js';
import { movable, paceWagon } from './catch-wagon.js';
import { button } from './icons.js';

const limit=20;
export const readingPace=panel=>panel?.walking ? .5 : 0;

// Time until a stationary listener leaves earshot at the present heading.
// It is an estimate, revised on every turn. Do not look into an HF plan.
export function reachSeconds(p,q,radius){
  const dx=q.x-p.x,dz=q.z-p.z;
  const room=radius*radius-dx*dx-dz*dz;
  if(room<0)return 0;
  if(!(q.speed>0))return Infinity;
  const along=dx*Math.sin(q.yaw)-dz*Math.cos(q.yaw);
  return (Math.sqrt(along*along+room)-along)/q.speed;
}

export function walkingSpeaker({panel,w,p}){
  if(panel.page!=='talk')return null;
  let point,range,carrier;
  if(panel.wagon){
    const q=caravanAt(w);
    point={...q,yaw:Math.PI-q.angle};range=5;
  }else if(panel.trade){
    const c=w.carriers.find(c=>c.trade===panel.trade);
    if(!c?.trip||c.trip.closed||w.sleeping?.includes(c.trade))return null;
    point=carrierSpot(w,c);range=6;carrier=c;
  }else{
    point=w.postTraffic?.[panel.npc]?.point;
    range=5.2;
  }
  if(!point||!(point.speed>0)||distance(p,point)>range)return null;
  if(panel.npc&&(gone(w,panel.npc)||unavailable(w,panel.npc)))return null;
  return {point,range,carrier};
}

// A carrier's published route can bend within one step of the speaker.
// Use the same discrete positions and range as schedule(), including
// planned rests. Never read a different worker's private itinerary.
export function leavingIn(w,p,{point,range,carrier}){
  if(!carrier)return reachSeconds(p,point,range);
  for(let n=1;n<=limit*HZ;n++){
    const q=carrierSpot(w,carrier,w.tick+n);
    if(distance(p,q)>range)return n/HZ;
    if(!q.speed)return Infinity;
  }
  return Infinity;
}
function safe({room,w,p}){
  return (!room||room.online&&room.active&&!room.late&&!room.resting)&&
    !p.trek&&movable(w,p)&&!danger(w,p);
}
export function stopWalking({panel,solo}){
  if(!panel?.walking)return;
  delete panel.walking;
  solo?.clearMotion();
}
export function toggleWalk(app){
  const {p,panel}=app;
  if(panel?.walking){stopWalking(app);return false;}
  if(!panel||!safe(app))return false;
  const speaker=walkingSpeaker(app);
  if(!speaker)return false;
  const {point:q}=speaker;
  const side=(p.x-q.x)*Math.cos(q.yaw)+(p.z-q.z)*Math.sin(q.yaw);
  // Treat cancellation in the dot product as a tie. The same starting
  // point can fall on either side of zero on different devices.
  panel.walking={left:Math.min(limit,panel.seconds??limit),side:side< -1e-10?-1:1};
  return true;
}

// Stand to one side of a walker. Aim a short way ahead and match their
// velocity at the desired distance. Stop before deep water or a wall.
// This is intentionally not a route finder or an automatic lesson.
function beside({w,p,panel},q,packet){
  const pace=travelPace(p,p.mounted),offset=p.mounted?2.1:1.25,r=p.mounted?.57:.34;
  const dx=Math.sin(q.yaw),dz=-Math.cos(q.yaw),lead=q.speed*.6-.55;
  // After a bend our original shoulder can be across the speaker.
  const lateral=dx*(p.z-q.z)-dz*(p.x-q.x);
  if(lateral*panel.walking.side < -r)panel.walking.side*=-1;
  const side=panel.walking.side*offset;
  const dest={x:q.x+dx*lead-dz*side,z:q.z+dz*lead+dx*side};
  if(!clear(w,p,dest,r,false)){
    // Directly in front, pick the open side. Otherwise follow behind
    // the same shoulder. Neither path can bend around a blind corner.
    const pass=Math.abs(lateral)<r && (p.x-q.x)*dx+(p.z-q.z)*dz>2*r;
    if(pass)panel.walking.side*=-1;
    const aim=pass?lead+r:lead-offset,gap=pass?-side:side*.3;
    dest.x=q.x+dx*aim-dz*gap;
    dest.z=q.z+dz*aim+dx*gap;
    if(!clear(w,p,dest,r,false))return false;
  }
  const d=distance(p,dest),step=1/Math.max(d,.6*pace);
  packet.x=(dest.x-p.x)*step;packet.z=(dest.z-p.z)*step;
  packet.sprint=false;
  return true;
}

// A stopped walk never restarts by itself after a delay, detour or disconnect.
export function stepWalk(app,packet,dt,speaker){
  const {panel,w,p}=app;
  const walk=panel.walking;
  if(!walk)return;
  walk.left-=dt;
  if(!speaker||walk.left<=0||!safe(app)||packet.x||packet.z||packet.aim||packet.attack||packet.block||
    !(panel.wagon?paceWagon(w,p,packet):beside(app,speaker.point,packet)))stopWalking(app);
}

// Only the times change. Keep the focused button and all open choices still.
export function walkBar(app,host,speaker=walkingSpeaker(app)){
  const {room,panel,p}=app;
  let bar=host.querySelector('.walkBar');
  if(!speaker){
    if(bar)bar.hidden=true;
    return;
  }
  if(!bar){
    const header=host.querySelector('.dialogTop');
    if(!header)return;
    header.insertAdjacentHTML('afterend','<div class="walkBar"><span role="timer"></span>'+
      button('walkAlong','Walk along',{active:false})+'</div>');
    bar=header.nextElementSibling;
  }
  const walk=panel.walking,btn=bar.lastElementChild;
  if(room&&!walk&&bar.tick!==app.w.tick){
    bar.tick=app.w.tick;
    bar.seconds=Math.max(1,Math.ceil(leavingIn(app.w,p,speaker)));
  }
  const n=bar.seconds;
  const time=walk?(room?'Keeping up':'Half speed')+(panel.seconds==null?' · '+Math.ceil(walk.left)+'s':''):
    !room?'World paused':!Number.isFinite(n)?'Stays nearby':'Out of reach in ~'+n+'s';
  const label=walk?'Stop':room?'Keep up'+(panel.seconds==null?' · '+limit+'s':''):(p.mounted?'Ride':'Walk')+' · ½ speed';
  bar.hidden=false;
  if(bar.firstElementChild.textContent!==time)bar.firstElementChild.textContent=time;
  if(btn.textContent!==label)btn.textContent=label;
  if(btn.getAttribute('aria-pressed')!==String(!!walk))btn.setAttribute('aria-pressed',String(!!walk));
  const blocked=!walk&&!safe(app);
  if(btn.disabled!==blocked)btn.disabled=blocked;
}
