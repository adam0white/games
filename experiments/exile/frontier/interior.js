// Interior coordinates are local metres. Yaw zero looks north (-Z) just as
// it does in the valley. The authority and art read the same immutable plan.
// No scene objects, caches of player state or ambient clock in a plan.
import { fnv1a, mulberry32 } from '../../kit/seed.js';

const cache=new Map();
const clamp=t=>Math.min(1,Math.max(0,t));
const ramp=t=>{const u=clamp(t);return u*u*(3-2*u);};
const length=(x,z)=>Math.sqrt(x*x+z*z);

function roomEdge(room,x,z) {
  const dx=Math.abs(x-room.x),dz=Math.abs(z-room.z);
  if(room.round)return room.w-length(dx,dz);
  const a=room.w-dx,b=room.d-dz;
  return room.cut?Math.min(a,b,(a+b-room.cut)*Math.SQRT1_2):Math.min(a,b);
}

function lineDistance(path,x,z){
  const dx=x-path.x,dz=z-path.z;
  const t=clamp((dx*path.dx+dz*path.dz)*path.inverse);
  return length(dx-t*path.dx,dz-t*path.dz);
}

// Positive on the floor side of a wall. Interior props and pillars are kept
// separate so the renderer can put a continuous surface underneath them.
export function outline(p,x,z) {
  let d=-Infinity;
  for(const room of p.rooms)d=Math.max(d,roomEdge(room,x,z));
  for(const path of p.paths)d=Math.max(d,path.r-lineDistance(path,x,z));
  if(p.site==='mine'){
    // Low-amplitude rock faces leave even the narrowest gallery traversable.
    d+=.113*Math.sin(1.52*x+p.phase)*Math.cos(z*1.34)+.069*Math.sin(1.96*z+.84*x);
  }
  return d;
}

export function inside(p,x,z,r=.36) {
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(r)||r<0)return false;
  const b=p.bounds;
  if(x<b.minX+r||z<b.minZ+r||x>b.maxX-r||z>b.maxZ-r)return false;
  if(outline(p,x,z)<r*1.19)return false;
  for(const rock of p.solids) {
    const dx=Math.abs(x-rock.x),dz=Math.abs(z-rock.z);
    if(rock.r) {
      if(dx*dx+dz*dz<(rock.r+r)**2)return false;
    }else if(dx<rock.w*.5+r&&dz<rock.d*.5+r)return false;
  }
  return true;
}

export function height(p,x,z) {
  if(p.site==='inn')return 0;
  if(p.site==='ruins')return -1.14*ramp((-z-8)/7)-1.48*ramp((-z-28)/6)+.633*ramp((-z-43)/5);
  return .078*z+.141*Math.sin(.466*x)+.073*Math.sin(.589*z)*Math.cos(.318*x+p.phase);
}

function room(p,id,x,z,w,d=w,cut=0) {
  const entry={id,x,z,w,d,cut,round:p.site==='mine'};
  p.rooms.push(entry);
  const b=p.bounds;
  b.minX=Math.min(b.minX,x-w-1);b.maxX=Math.max(b.maxX,x+w+1);
  b.minZ=Math.min(b.minZ,z-d-1);b.maxZ=Math.max(b.maxZ,z+d+1);
  return entry;
}

function segment(p,a,b,r) {
  const dx=b.x-a.x,dz=b.z-a.z;
  const squared=dx*dx+dz*dz;
  if(squared<.0001)return;
  p.paths.push({x:a.x,z:a.z,dx,dz,inverse:1/squared,r});
}

function circular(p,kind,x,z,r) {
  p.solids.push({kind,x,z,r});
}

function rectangular(p,kind,x,z,w,d) {
  p.solids.push({kind,x,z,w,d});
}

function station(p,id,kind,room,x,z,atX,atZ) {
  p.stations.push({id,kind,room:room.id,x,z,atX,atZ,yaw:Math.atan2(x-atX,z-atZ)});
}

function alcove(p,room,id,kind,dx,dz,r) {
  const size=length(dx,dz);
  dx/=size;dz/=size;
  const reach=Math.min(dx?Math.abs(room.w/dx):Infinity,dz?Math.abs(room.d/dz):Infinity);
  const distance=(room.round?room.w:reach)-r-.664;
  const x=room.x+dx*distance,z=room.z+dz*distance;
  circular(p,id,x,z,r);
  station(p,id,kind,room,x-dx*(r+1.016),z-dz*(r+1.016),x,z);
}

// Keep all stations and all gallery centre lines clear when adding dressing.
// This also reserves room for a person to stand next to every object.
function decorate(p,area,x,z,r,kind) {
  if(roomEdge(area,x,z)<r+.163||length(x-area.x,z-area.z)<r+1.6)return;
  for(const a of p.paths)if(lineDistance(a,x,z)<r+1.18)return;
  for(const q of p.stations)if(length(x-q.x,z-q.z)<r+1.58)return;
  for(const q of p.solids)if(length(x-q.x,z-q.z)<r+q.r+.54)return;
  circular(p,kind,x,z,r);
}

function passages(p,r) {
  const mine=p.site==='mine',side=r()>.5?1:-1;
  const vary=()=>r()*2-1;
  function bay(id,x,z,width,depth=width) {
    const a=mine?2.14:.45;
    const w=width+vary()*.38;
    return room(p,id,side*(x+vary()*a),z+vary()*a*.704,w,mine?w:depth,1.166);
  }
  function join(a,b,wide=false) {
    const width=(wide?2.55:1.782)+r()*.346;
    if(mine) {
      const bend={x:lerp(a.x,b.x,.53)+vary()*2.06,z:lerp(a.z,b.z,.483)+vary()*2.131};
      segment(p,a,bend,width);segment(p,bend,b,width*.907);
    }else{
      const corner=Math.abs(b.x-a.x)>Math.abs(b.z-a.z)?{x:b.x,z:a.z}:{x:a.x,z:b.z};
      segment(p,a,corner,width);segment(p,corner,b,width);
    }
  }
  const start=room(p,'entry',0,-.66,6.38,6.196,1.047);
  const hall=bay('hall',0,-14.3,6.18,5.69);
  const ore=bay('gallery',-14.7,-11.4,4.964);
  const bell=bay('bell',14.2,-13.2,4.841);
  const pool=bay('basin',-15.8,-27.1,5.479);
  const refuge=bay('refuge',15.9,-27.7,5.281);
  const den=bay('den',0,-28.4,mine?6.195:7.461,6.355);
  const vault=bay('vault',-12.1,-41.65,5.209);
  const kiln=bay('kiln',12.3,-42,5.334);
  const shrine=bay('shrine',.5,-52.8,6.623,5.829);

  join(start,hall,true);
  join(hall,ore);join(hall,bell);join(hall,den,true);
  join(ore,pool);join(pool,vault);
  join(bell,refuge);join(refuge,kiln);
  // Either flank bypasses the den. Only one of the two deeper approaches to
  // the shrine is open in a mine. A crypt has a second way back to the entry.
  join(den,r()>.5?pool:refuge);
  join(den,r()>.5?vault:kiln);
  const left=r()>.5;
  if(left||!mine)join(vault,shrine);
  if(!left||!mine)join(kiln,shrine);
  if(!mine)join(start,ore);
  else if(r()>.54)join(start,bell);

  alcove(p,start,'rest','rest',-side,-.181,.891);
  alcove(p,ore,'ore1','ore',-side,.383,.844);
  alcove(p,bell,'switch1','switch',side,-.253,.451);
  alcove(p,pool,'crystal','crystal',-side,-.283,.779);
  alcove(p,refuge,'worker','worker',side,.482,.413);
  station(p,'den','enemy',den,den.x,den.z,den.x,den.z);
  alcove(p,vault,'switch2','switch',-side,-.367,.451);
  alcove(p,kiln,'ore2','ore',side,.373,.829);
  if(!mine)alcove(p,kiln,'switch3','switch',-side,.361,.451);
  alcove(p,shrine,'relic','relic',0,-1,1.247);

  for(const area of p.rooms) {
    if(area===start)continue;
    if(mine) {
      for(let k=0;k<12;k++){
        const a=r()*Math.PI*2,d=area.w*(.47+.335*r());
        decorate(p,area,area.x+Math.sin(a)*d,area.z+Math.cos(a)*d,.42+r()*.49,'rock');
      }
    }else {
      for(const sx of [-1,1])for(const sz of [-1,1]){
        decorate(p,area,area.x+sx*area.w*.624,area.z+sz*area.d*.62,.485,'pillar');
      }
    }
  }
}

const lerp=(a,b,t)=>a+(b-a)*t;
function house(p) {
  const hall=room(p,'hearth',0,-1.459,6.418,6.711);
  rectangular(p,'bed',-4.77,-5.083,2.631,1.858);
  rectangular(p,'chest',5.607,-1.242,1.166,1.964);
  rectangular(p,'fireplace',0,-7.536,3.211,1.354);
  rectangular(p,'screen',-4.741,-2.014,3.21,.189);
  rectangular(p,'table',2.902,-4.391,2.206,1.517);
  rectangular(p,'cask',-5.459,2.633,1.216,1.332);
  rectangular(p,'cupboard',4.871,3.642,2.117,.923);
  station(p,'rest','rest',hall,-2.346,-5.083,-4.77,-5.083);
  station(p,'storage','storage',hall,3.783,-1.242,5.607,-1.242);
  station(p,'craft','craft',hall,0,-5.548,0,-7.536);
}

export function plan(seed,site) {
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new Error('Invalid valley seed.');
  if(site!=='mine'&&site!=='ruins'&&site!=='inn')throw new Error('Unknown interior.');
  const key=seed+'-'+site;
  if(cache.has(key))return cache.get(key);
  const random=mulberry32(fnv1a('halls-'+key));
  const p={site,seed,phase:random()*Math.PI*2,spawn:{x:0,z:0,yaw:0},exit:{x:0,z:2.3},
    rooms:[],paths:[],stations:[],solids:[],bounds:{minX:0,maxX:0,minZ:0,maxZ:0}};
  if(site==='inn')house(p);
  else passages(p,random);
  for(const rows of [p.rooms,p.paths,p.stations,p.solids]){
    for(const row of rows)Object.freeze(row);
    Object.freeze(rows);
  }
  Object.freeze(p.spawn);Object.freeze(p.exit);Object.freeze(p.bounds);Object.freeze(p);
  if(cache.size>=12)cache.delete(cache.keys().next().value);
  cache.set(key,p);
  return p;
}
