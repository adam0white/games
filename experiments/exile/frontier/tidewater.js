// World metres, north = -Z. ISLANDS[id] has six dry landings, a launch
// bearing in radians (zero north), a walking trail, goal, signal and keeper.
// seaGround(seed,x,z) samples the coast. seaFloor also includes pier decks.
// seaBlocked checks solids. seaWalkable(w,x,z,r) includes the tide.
// canSail(w,x,z,r,yaw) adds bow and stern if yaw is supplied. canFloat checks
// the same footprint at high tide. seaFlow gives downwind and downstream
// vectors in m/s. No assets or map until first use.
import { fnv1a, mulberry32 } from '../../kit/seed.js';

export const TIDE_X=4096,TIDE_LIMIT=228,PIER_HEIGHT=1.045;
export const atSea=x=>Math.abs(x-TIDE_X)<384;
// Helm, aft pair, forward pair and lookout in the hull frame. +Z is the bow.
export const SLOOP_SEATS=[[.38,.76,-1.727],[-.685,.76,-.794],[.685,.76,-.794],
  [-.71,.76,.195],[.71,.76,.195],[0,.76,1.754]];

const TAU=2*Math.PI;
const sat=v=>Math.max(0,Math.min(1,v));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){
  const t=sat((x-a)/(b-a));
  return t*t*(3-2*t);
}
function salt(seed){
  const n=Number.isFinite(seed)?seed:fnv1a(seed);
  return (Math.imul(n,0x9e3779b1)>>>0)/4294967296;
}
const norm=yaw=>Math.atan2(Math.sin(yaw),Math.cos(yaw));
// Local U,V are the X,Z of a model rotated by island.angle. Positive V
// follows the pier out to sea. The chart and rendered deck use this frame.
export function coastPoint(i,u,v,yaw=i.yaw){
  return {x:i.x+u*i.c+v*i.s,z:i.z-u*i.s+v*i.c,yaw};
}
function trailU(i,t){
  return t*i.gu+Math.sin(t*Math.PI)*(i.bend+Math.sin(t*TAU)*i.wave);
}
export function trailDistance(i,u,v){
  if(v>i.rz-5||v<i.gv-1.6)return Infinity;
  return Math.abs(u-trailU(i,sat((i.rz-6-v)/(i.rz-6-i.gv))));
}
function island(id,name,x,z,rx,rz,yaw,h,gu,gv,bend,wave,description){
  const angle=Math.PI-yaw;
  const i={id,name,x:TIDE_X+x,z,rx,rz,radius:Math.max(rx,rz)+5,angle,yaw,h,gu,gv,bend,wave,description,
    c:Math.cos(angle),s:Math.sin(angle)};
  const facing=norm(yaw+Math.PI);
  i.landings=[0,1,-1,0,1,-1].map((k,n)=>coastPoint(i,k*1.56,rz+8.8-(n<3?0:1.49),facing));
  i.dock=i.landings[0];
  i.launch=coastPoint(i,0,rz+14.5);
  i.signal=coastPoint(i,gu-2.58,gv+.14);
  i.keeper=coastPoint(i,gu+1.68,gv-.51,norm(yaw+.67));
  i.goal=coastPoint(i,gu,gv,facing);
  i.pier={...coastPoint(i,0,rz+2),angle,width:5.8,depth:16,height:PIER_HEIGHT};
  i.trail=[i.dock];
  for(let k=0;k<=16;k++){
    const t=k/16;
    i.trail.push(coastPoint(i,trailU(i,t),mix(rz-6,gv,t),facing));
  }
  return i;
}

export const ISLANDS={
  roads:island('roads','South Roads',-141,133,39,32,.827,5.3,-2,-1,2.4,.74,
    'Blue shutters above a ropewalk. The customs crane still swings out to meet a sail.'),
  light:island('light','Westlight',-129,-133,36,40,2.387,15.6,-2,-12,5.8,1.74,
    'A limewashed tower watches the outer sound from a shelf of black basalt.'),
  green:island('green','Orchard Priory',-8,-3,41,36,-2.17,7.5,1,-5,-4.3,-1.3,
    'Cypress, pear trees and a roof of living vines between the cloisters.'),
  salt:island('salt','Salt Pans',138,122,43,37,-.824,2.31,-1,-4,2.1,.62,
    'Canvas vanes turn over white salt walls and shallow beds of pink brine.'),
  arch:island('arch','Crown Arch',126,-124,39,37,-2.287,3.74,3,-5,3.46,.91,
    'A stone arch stands out to sea. On the strand the ribs of a cutter lie open.'),
};
const islands=Object.values(ISLANDS);

export function seaAt(x,z){
  for(const i of islands){
    const dx=x-i.x,dz=z-i.z;
    if(dx*dx+dz*dz>(i.radius+16)**2)continue;
    const u=(dx*i.c-dz*i.s)/(i.rx+16),v=(dx*i.s+dz*i.c)/(i.rz+16);
    if(u*u+v*v<=1)return i;
  }
  return null;
}

export function tideLevel(w){
  return .23*Math.sin(TAU*((w.tick??0)/((w.dayLength||6000)*.517)+salt(w.seed)));
}

export function seaFlow(w,x,z,out={}){
  const t=(w.tick??0)/20,u=x-TIDE_X,k=salt(w.seed)*TAU;
  const gust=Math.cos(t*.179+u*.014+z*.016+k);
  const speed=(w.weather==='storm'?8.21:w.weather==='rain'?6.67:4.94)+.73*gust+.82*Math.sin(t*.043-k);
  const wind=1.06+.37*k+t*.012+.39*Math.sin(t*.042+k)+.081*Math.sin(u*.019-z*.015);
  out.windX=speed*Math.sin(wind);
  out.windZ=-speed*Math.cos(wind);
  // Flood and ebb reverse through the channel, turning around the priory.
  const tide=Math.cos(TAU*(w.tick??0)/((w.dayLength||6000)*.517)+k);
  const turn=1/Math.sqrt(490+u*u+z*z);
  out.currentX=.364*tide+.089*Math.sin(z*.062+k)-.16*z*turn;
  out.currentZ=.142*tide+.128*Math.cos(u*.044-k)+.16*u*turn;
  return out;
}

// Surveyed paths remain dry at high tide. Cut a gentle climb into the
// headland and level the ground at each signal. Outside that strip the
// seed can move bays and ridge lines without moving any story marker.
export function coastGround(i,u,v,seed){
  const r=Math.sqrt((u/i.rx)**2+(v/i.rz)**2);
  if(r>1.82)return -5.6;
  const k=salt(seed)*TAU+i.yaw;
  const folds=Math.sin(.236*u+.111*v+k)+.683*Math.sin(.39*v-.074*u-k)+.31*Math.sin(.641*u+.583*v);
  const shoulder=Math.sin(.093*u+.168*v-k)*Math.cos(.067*u-.105*v+k);
  const rim=(1-r)*Math.min(i.rx,i.rz)+smooth(3,13,Math.abs(u))*(2.43*folds+3.14*shoulder);
  const t=sat((i.rz-6-v)/(i.rz-6-i.gv));
  const route=Math.abs(u-trailU(i,t));
  const flat=Math.sqrt((u-i.gu)**2+(v-i.gv)**2);
  let y;
  if(rim<0)y=-5.6*smooth(0,14,-rim)-.28*smooth(0,1.7,-rim);
  else{
    const steep=i.id==='light'||i.id==='arch';
    const toe=smooth(0,steep?4.21:6.21,rim);
    const bank=smooth(1.5,steep?14:22,rim);
    const rise=(i.h-1.1)*(.71+.21*shoulder+.053*folds);
    y=1.1*toe+bank*rise;
    if(i.id==='arch')y+=bank*smooth(5,24,Math.abs(u))*Math.max(0,6.7+4*folds);
    if(i.id==='light')y+=4.88*bank*smooth(1,23,-v)*(.86+.27*folds);
    if(i.id==='green')y+=1.9*bank*smooth(1,24,-v);
    const bench=i.id==='salt'?18:9.6;
    y=mix(y,i.h,1-smooth(bench,bench+8.6,flat));
  }
  if(v<i.rz&&v>i.gv-8&&route<8.5){
    const strength=(1-smooth(1.94,8.5,route))*smooth(i.rz,i.rz-6,v);
    const path=mix(PIER_HEIGHT,i.h,smooth(0,1,t));
    y=mix(y,path,strength);
  }
  return Math.max(-5.6,y);
}

export function seaGround(seed,x,z){
  for(const i of islands){
    const dx=x-i.x,dz=z-i.z;
    const reach=i.radius+20;
    if(dx*dx+dz*dz<reach*reach)return coastGround(i,dx*i.c-dz*i.s,dx*i.s+dz*i.c,seed);
  }
  return -5.6;
}

function onPier(i,u,v,r){
  return v>=i.rz-6-r&&v<=i.rz+10+r&&Math.abs(u)<=(v>=i.rz+6-r?4.23:2.9)+r;
}
export function seaFloor(seed,x,z){
  const i=seaAt(x,z);
  if(!i)return seaGround(seed,x,z);
  const dx=x-i.x,dz=z-i.z,u=dx*i.c-dz*i.s,v=dx*i.s+dz*i.c;
  return onPier(i,u,v,0)?PIER_HEIGHT:coastGround(i,u,v,seed);
}

// Local U,V, width, depth, height, optional rotation about Y.
const works={
  roads:[['customs',0,-10,12,6.4,7],['loft',9,1,6,7,6,-.16],
    ['crane',-8,10,3.4,3.4,7,.17],['store',-12,-1,5.8,5.2,5,.21]],
  light:[['pharos',3.8,-15,6.6,6.6,17],['lodge',-9,-17,7,5.2,5,.12]],
  green:[['priory',1,-14,15,7.7,11],['cloister',-8,-4,3.4,11,6],['press',11,-1,5,7,5.2,-.22]],
  salt:[['pump',-10,-6,5.1,5.1,11],['drying',6,-12,8,5.5,4.6],
    ['pan',9,-2,7,7,.4],['pan',9,6.4,7,7,.4],['pan',-9,3.6,6.4,7.4,.4],['pan',-8.5,12.3,5.4,7.5,.4]],
  arch:[['wreck',-7,-6,6.5,14,5.4,.26],['rib',12,-10,4.1,6.1,4.1,-.39]]
};

// Both sides of the pier are occupied. A clear central aisle joins all six
// landing positions to the path, even while the tide covers the beach.
const cargo={
  roads:['cask','crate','net','sack'],light:['net','pot','cask','sail'],
  green:['pears','crate','pears','cask'],salt:['salt','salt','pot','sack'],
  arch:['sail','pot','net','cask']
};

function collides(b,x,z,r){
  const dx=x-b.x,dz=z-b.z;
  const rr=r+b.radius;
  if(dx*dx+dz*dz>rr*rr)return false;
  if(!b.width)return true;
  return Math.abs(dx*b.c-dz*b.s)<b.width*.5+r&&Math.abs(dx*b.s+dz*b.c)<b.depth*.5+r;
}

// Keep the small chart independent of the mainland cache. Spatial buckets
// cover the obstacle footprint plus a boat radius, including all neighbours
// of a pier. Storm, season and the order in which a crew lands are irrelevant.
const cache=new Map();
const cell=(x,z)=>Math.floor((x-TIDE_X)/12)+Math.floor(z/12)*64;
export function seaMap(seed){
  if(cache.has(seed))return cache.get(seed);
  const rng=mulberry32(fnv1a('shore/'+seed));
  const rocks=[],trees=[],buildings=[],bins=new Map(),buoys=[],posts=[];
  function place(list,object){
    const {x,z,radius}=object;
    list.push(object);
    const reach=radius+4.8;
    for(let a=Math.floor((x-reach-TIDE_X)/12);a<=Math.floor((x+reach-TIDE_X)/12);a++){
      for(let b=Math.floor((z-reach)/12);b<=Math.floor((z+reach)/12);b++){
        const key=a+64*b;
        if(!bins.has(key))bins.set(key,[]);
        bins.get(key).push(object);
      }
    }
  }
  function occupied(x,z,r){
    if(r>4.8){
      for(const list of [trees,rocks,buildings,posts])for(const b of list)if(collides(b,x,z,r))return true;
      return false;
    }
    const near=bins.get(cell(x,z));
    if(near)for(const b of near)if(collides(b,x,z,r))return true;
    return false;
  }
  for(const i of islands){
    const site=i.id;
    for(const side of [-1,1]){
      for(const v of [-4,0,4,7,9.58]){
        const u=side*(v>=6?3.93:2.67);
        place(posts,{site,...coastPoint(i,u,i.rz+v),radius:.147});
      }
      place(posts,{site,...coastPoint(i,side*2.67,i.rz),kind:'rail',radius:4.02,width:.081,depth:8,c:i.c,s:i.s});
    }
    for(let k=0;k<4;k++){
      const kind=cargo[site][k],u=k<2?-2.116:2.147,v=[1.187,2.319,-1.712,4.414][k];
      place(posts,{site,kind,u,v,...coastPoint(i,u,i.rz+v),radius:.478});
    }
    // The line at Westlight lets a pilot on the dock signal the watch.
    if(site==='light')for(let k=0;k<16;k+=2){
      const u=trailU(i,k/16)-2.147,v=mix(i.rz-6,i.gv,k/16);
      place(posts,{site,kind:'bellrope',...coastPoint(i,u,v),radius:.091,y:coastGround(i,u,v,seed)});
    }
    place(buildings,{kind:'signal',site,...i.signal,y:i.h,angle:i.angle,radius:.91,height:3.6});
    for(const [kind,u,v,width,depth,height,turn=0] of works[site]){
      const angle=i.angle+turn;
      place(buildings,{kind,site,...coastPoint(i,u,v),angle,c:Math.cos(angle),s:Math.sin(angle),width,depth,height,
        y:coastGround(i,u,v,seed),radius:.5*Math.hypot(width,depth)});
      if(kind==='drying')for(const side of [-1,1]){
        place(posts,{site,...coastPoint(i,u+side*2.567,v+depth/2+.177),width:2.35,depth:.786,radius:1.24,c:i.c,s:i.s});
      }
    }
    const count=site==='green'?141:site==='salt'?42:85;
    for(let k=0;k<count;k++){
      const a=TAU*rng(),d=.31+.74*Math.sqrt(rng());
      const u=i.rx*d*Math.sin(a),v=i.rz*d*Math.cos(a);
      const y=coastGround(i,u,v,seed);
      if(y<-.51||onPier(i,u,v,3.9))continue;
      const route=trailU(i,sat((i.rz-6-v)/(i.rz-6-i.gv)));
      if(v>i.gv-4.5&&Math.abs(u-route)<4.21)continue;
      const p=coastPoint(i,u,v),scale=.64+rng()*.76,angle=TAU*rng();
      const stone=y<.98||rng()<(site==='green'?.12:site==='light'||site==='arch'?.67:.39);
      if(stone){
        const cliff=(site==='light'||site==='arch')&&d>.68&&Math.abs(u)>9;
        const radius=(cliff?1.95:1.04)*scale;
        if(occupied(p.x,p.z,Math.min(2.5,radius+.26)))continue;
        place(rocks,{...p,site,kind:cliff?'cliff':'boulder',y,angle,scale,radius,height:radius*(cliff?1.31+1.6*rng():.47+.45*rng())});
      }else{
        const kind=site==='salt'?'tamarisk':site==='green'?(rng()<.28?'cypress':'pear'):rng()<.26?'thorn':'pine';
        if(occupied(p.x,p.z,1.34*scale))continue;
        const height={pear:4.63,pine:6.8,thorn:3.11,cypress:8.06,tamarisk:2.48}[kind]*scale;
        place(trees,{...p,site,kind,y,angle,scale,radius:.255*scale,height});
      }
    }
    for(const s of [-1,1])buoys.push({...coastPoint(i,s*7.9,i.rz+19),site,port:s<0});
  }
  for(const s of [-1,1])place(rocks,{...coastPoint(ISLANDS.arch,12.6*s,74),site:'arch',kind:'pillar',
    y:-.61,angle:ISLANDS.arch.angle,side:s,radius:5.57,height:21});
  for(const [x,z] of [[-75,9],[-176,-4],[-12,-112],[8,-184],[103,-11],[194,-24],[37,98],[-37,178],[-184,194],[188,190]]){
    const n=3+(rng()*3|0);
    for(let j=0;j<n;j++){
      const a=TAU*j/n,r=j?5.2+4*rng():0;
      const radius=j?1.68+1.73*rng():4.69;
      place(rocks,{x:TIDE_X+x+r*Math.sin(a),z:z+r*Math.cos(a),kind:'reef',
        angle:a,y:-.54,radius,height:j?1.9+3.14*rng():6.3+6.7*rng()});
    }
  }
  const chart={islands,rocks,trees,buildings,buoys,posts,occupied};
  if(cache.size>=3)cache.delete(cache.keys().next().value);
  cache.set(seed,chart);
  return chart;
}

export function seaBlocked(seed,x,z,r=.35){
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(r)||r<0||
    Math.max(Math.abs(x-TIDE_X),Math.abs(z))>TIDE_LIMIT-r)return true;
  return seaMap(seed).occupied(x,z,r);
}
export function seaWalkable(w,x,z,r=.35){
  return !seaBlocked(w.seed,x,z,r)&&seaFloor(w.seed,x,z)>=tideLevel(w)-.2;
}
function channel(seed,x,z,r,level){
  if(seaBlocked(seed,x,z,r))return false;
  const i=seaAt(x,z);
  if(!i)return true;
  const dx=x-i.x,dz=z-i.z,u=dx*i.c-dz*i.s,v=dx*i.s+dz*i.c;
  if(onPier(i,u,v,r))return false;
  // The keel needs 55 cm of water. The sides draw much less.
  return coastGround(i,u,v,seed)<level-.55-r*.19;
}
function afloat(seed,x,z,r,yaw,level){
  if(!channel(seed,x,z,r,level))return false;
  if(yaw==null)return true;
  if(!Number.isFinite(yaw))return false;
  const dx=Math.sin(yaw)*2.08,dz=-Math.cos(yaw)*2.08;
  return channel(seed,x+dx,z+dz,r*.78,level)&&channel(seed,x-dx,z-dz,r*.78,level);
}
export function canSail(w,x,z,r=1.53,yaw){
  return afloat(w.seed,x,z,r,yaw,tideLevel(w));
}
export function canFloat(seed,x,z,r=1.53,yaw){
  return afloat(seed,x,z,r,yaw,.23);
}
