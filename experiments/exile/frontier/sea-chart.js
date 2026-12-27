// North-up, matching chart.atlas. seaChart(canvas,w,p,mark,selected,choose)
// sends island IDs to choose. seaRoute(w,p,id) returns sailing turns in world
// metres. Neither moves a ship or changes a course on the player's behalf.
import { ISLANDS, TIDE_X, atSea, canSail, coastPoint, seaAt, seaBlocked, seaFloor, seaMap,
  seaFlow, tideLevel } from './tidewater.js';
import { SIZE, SCALE, px, py, disc, line, path, gold, paper, ink, red, aqua, chartPaper } from './art/chart-paper.js';

const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=p=>({x:p.x,z:p.z});
const mouth=i=>i.id==='arch'?87:i.rz+24;
const passage=i=>coastPoint(i,0,mouth(i));
function channel(p){
  // The shore ellipse stops just beyond a launch. Keep the outward leg
  // until the stern has passed the pier, or the two pillars at Crown Arch.
  for(const i of regions){
    const x=p.x-i.x,z=p.z-i.z,u=x*i.c-z*i.s,v=x*i.s+z*i.c;
    if(Math.abs(u)<Math.min(5.4,mouth(i)-v+1)&&v>i.rz+10&&v<mouth(i))return i;
  }
}
const STEP=4,N=113,MID=56,WALL=0xfffe,OPEN=0xffff;
const fields=new WeakMap();
const neighbours=[-1,1,-N,N,-1-N,-1+N,1-N,1+N];
const X=k=>TIDE_X+STEP*(k%N-MID),Z=k=>STEP*(Math.floor(k/N)-MID);
const room=(seed,x,z,r)=>!seaBlocked(seed,x,z,r)&&seaFloor(seed,x,z)<-3.05;
function openNeighbour(field,k,offset){
  if(Math.abs(offset)===1||Math.abs(offset)===N)return true;
  const side=offset>0?N:-N;
  return field[k+side]!==WALL&&field[k+offset-side]!==WALL;
}

// A conservative turning circle, including the keel at ebb. Once built,
// one reverse field answers every crew's question about this harbour.
function survey(w){
  const map=seaMap(w.seed);
  if(fields.has(map))return fields.get(map);
  const surveyed=new Uint16Array(N*N),destinations={};
  for(let k=0;k<surveyed.length;k++)surveyed[k]=room(w.seed,X(k),Z(k),4.67)?OPEN:WALL;
  // Leave a cell between a turn and the edge of a shelf. On a folded coast
  // both endpoints of a diagonal can be deep even when the middle is not.
  const depth=surveyed.slice();
  for(let k=0;k<surveyed.length;k++)if(surveyed[k]===OPEN){
    for(const offset of neighbours)if(surveyed[k+offset]===WALL){depth[k]=WALL;break;}
  }
  function nearest(q){
    const a=Math.round((q.x-TIDE_X)/STEP)+MID,b=Math.round(q.z/STEP)+MID;
    let best=Infinity,index=-1;
    for(let v=b-5;v<=b+5;v++)for(let u=a-5;u<=a+5;u++){
      if(u<0||v<0||u>=N||v>=N)continue;
      const k=v*N+u,d=(X(k)-q.x)**2+(Z(k)-q.z)**2;
      if(depth[k]===OPEN&&d<best){index=k;best=d;}
    }
    return index;
  }
  function toward(destination){
    const {id}=destination;
    if(destinations[id])return destinations[id];
    const goal=nearest(passage(destination));
    if(goal<0)return null;
    const path=depth.slice(),queue=new Uint16Array(path.length);
    path[goal]=0;queue[0]=goal;
    let tail=1;
    for(let head=0;head<tail;head++){
      const k=queue[head];
      for(const offset of neighbours){
        const n=k+offset;
        if(path[n]!==OPEN)continue;
        if(!openNeighbour(path,k,offset))continue;
        path[n]=path[k]+1;queue[tail++]=n;
      }
    }
    return destinations[id]=path;
  }
  const result={nearest,toward};
  fields.set(map,result);
  return result;
}

function clear(w,a,b,loose=false){
  const d=length(a,b),steps=Math.max(1,Math.ceil(d/.89)),dx=b.x-a.x,dz=b.z-a.z;
  const yaw=Math.atan2(dx,-dz);
  // A crew may ask for a course while already in shallow water. Let
  // them manoeuvre out. Replotting in deep water must never discard the
  // safety margin just ahead of the helm, or each reading cuts the bend.
  const leaving=loose&&!room(w.seed,a.x,a.z,3.843);
  for(let k=0;k<=steps;k++){
    const x=a.x+dx*k/steps,z=a.z+dz*k/steps;
    if(!(leaving&&k*.89<7)&&!room(w.seed,x,z,3.843))return false;
    if(!canSail(w,x,z,1.53,yaw))return false;
  }
  return true;
}

// Resolve a polyline across open water, then join as many successive legs
// as the actual three-point hull can traverse without crossing a shoal.
function crossing(w,a,b,destination){
  if(clear(w,a,b,true))return [a,b];
  const graph=survey(w),field=graph.toward(destination);
  let k=graph.nearest(a);
  if(!field||k<0||field[k]>=WALL)return [];
  const grid=[a];
  for(;;){
    grid.push({x:X(k),z:Z(k)});
    if(!field[k])break;
    let next=-1,best=Infinity;
    for(const offset of neighbours){
      const n=k+offset;
      if(field[n]>=field[k]||!openNeighbour(field,k,offset))continue;
      const d=(X(n)-b.x)**2+(Z(n)-b.z)**2;
      if(d<best){next=n;best=d;}
    }
    if(next<0)return [];
    k=next;
  }
  grid.push(b);
  const route=[a];
  for(let i=0;i<grid.length-1;){
    let lo=i,hi=grid.length;
    while(hi>lo+1){
      const mid=(hi+lo)>>1;
      if(clear(w,grid[i],grid[mid],i===0))lo=mid;
      else hi=mid;
    }
    if(lo===i)return [];
    route.push(grid[lo]);i=lo;
  }
  return route;
}

export function seaRoute(w,p,id){
  if(!Object.hasOwn(ISLANDS,id))return [];
  const dst=ISLANDS[id],boat=p.aboard!=null&&(w.ships?.[p.aboard]||p);
  const island=seaAt(p.x,p.z);
  const origin=boat||island?.launch||p;
  if(!Number.isFinite(origin.x)||!Number.isFinite(origin.z)||!boat&&island===dst)return [];
  const start=point(origin),end=point(dst.launch);
  if(length(start,end)<.5)return [start];
  const lane=channel(start);
  if((lane===dst||length(start,end)<25)&&clear(w,start,end,true))return [start,end];
  const exit=lane&&lane!==dst?point(passage(lane)):null;
  const leave=exit&&clear(w,start,exit,true),approach=point(passage(dst));
  if(!clear(w,approach,end))return [];
  const route=crossing(w,leave?exit:start,approach,dst);
  if(!route.length)return [];
  if(leave)route.unshift(start);
  route.push(end);
  return route;
}

const labelAt={roads:[-117,189],light:[-112,-193],green:[-7,-58],salt:[119,181],arch:[131,-188]};
const regions=Object.values(ISLANDS);
const TAU=Math.PI*2;
const arrow=(ctx,x,z,a,size,colour)=>{
  ctx.save();ctx.translate(x,z);ctx.rotate(a);
  ctx.fillStyle=colour;ctx.beginPath();ctx.moveTo(0,-size);
  ctx.lineTo(-size*.712,size*.522);ctx.lineTo(0,size*.16);ctx.lineTo(size*.712,size*.522);
  ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
};
function distance(points){
  let d=0;
  for(let j=1;j<points.length;j++)d+=length(points[j-1],points[j]);
  return d;
}
function course(ctx,points,onFoot=false){
  if(points.length<2)return;
  path(ctx,points);ctx.strokeStyle=onFoot?'#fff0ad':ink;ctx.lineWidth=onFoot?7:8;ctx.stroke();
  ctx.lineWidth=onFoot?4:5;ctx.strokeStyle=onFoot?red:'#ffcd65';
  ctx.setLineDash(onFoot?[6,4]:[12,8]);ctx.stroke();ctx.setLineDash([]);
  for(let j=1;j<points.length;j++){
    const a=points[j-1],b=points[j];
    if(!onFoot&&j<points.length-1)disc(ctx,px(b.x),py(b.z),4.24,gold,ink,1.69);
    const d=length(a,b)*SCALE;
    if(d<60)continue;
    const count=Math.ceil(d/164),angle=Math.atan2(b.x-a.x,a.z-b.z);
    ctx.strokeStyle=ink;ctx.lineWidth=2;
    for(let n=0;n<count;n++){
      const t=(n+.5)/count;
      arrow(ctx,px(a.x+t*(b.x-a.x)),py(a.z+t*(b.z-a.z)),angle,12,'#ffda80');
    }
  }
}

function beacon(ctx,i,on){
  const x=px(i.signal.x),z=py(i.signal.z);
  disc(ctx,x,z,9.11,on?'#ffd572':'#2c4d4e',ink,2.9);
  if(on){
    disc(ctx,x,z,4.61,'#fff2c2');
    ctx.lineWidth=3.66;ctx.strokeStyle='#98541a';
    for(let k=0;k<6;k++){
      const a=k*TAU/6,c=Math.cos(a),s=Math.sin(a);
      line(ctx,x+c*13,z+s*13,x+c*16.5,z+s*16.5);
    }
  }else disc(ctx,x,z,4.6,paper);
}
function locator(ctx,x,z){
  disc(ctx,x,z,18,'#ffe37b34',ink,5);
  disc(ctx,x,z,18,null,'#ffdf73',3);
  ctx.lineWidth=4.17;ctx.strokeStyle='#ffdf73';
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2;
    line(ctx,x+14*Math.sin(a),z+14*Math.cos(a),x+26*Math.sin(a),z+26*Math.cos(a));
  }
}

function shipMark(ctx,q,own){
  const x=px(q.x),z=py(q.z);
  if(own){
    disc(ctx,x,z,21,'#142a3290','#fff2bb99',2);
    ctx.lineWidth=4;ctx.strokeStyle='#fff8cf';
  }else{ctx.lineWidth=2.62;ctx.strokeStyle=ink;}
  arrow(ctx,x,z,q.yaw??0,own?21:13,own?'#d75032':aqua);
}
// Most names sit outside the routes. The priory is in the middle of the
// chart, so slide its name along the north shore to keep the course legible.
function namePosition(i,q,route,width){
  const [u,v]=labelAt[i.id],base=px(u+TIDE_X);
  let z=py(v);
  if(Math.abs(base-px(q.x))<width*.5+34&&Math.abs(z-py(q.z))<39)z+=v>0?-42:42;
  let x=base,best=Infinity;
  if(i.id==='green')for(const delta of [0,-51,51,-98,98,-144,144]){
    const center=base+delta;
    let cost=Math.abs(delta)*.032;
    for(let k=1;k<route.length;k++){
      const a=route[k-1],b=route[k],y=py(a.z),dy=py(b.z)-y;
      const t=dy?Math.min(1,Math.max(0,(z-y)/dy)):.5;
      if(Math.abs(y+dy*t-z)>27)continue;
      const dx=Math.abs(px(a.x+t*(b.x-a.x))-center);
      cost+=Math.max(0,width*.5+22-dx);
    }
    if(cost<best){best=cost;x=center;}
  }
  return {id:i.id,x,z,width};
}
function cardinals(x,z){
  return ['N','NE','E','SE','S','SW','W','NW'][Math.round(8*Math.atan2(x,-z)/TAU+8)%8];
}
function key(ctx,w,q,destination,range){
  const f=seaFlow(w,q.x,q.z);
  const axis=(v,negative,positive)=>Math.abs(Math.round(v))+(v<0?negative:positive);
  const pos=axis(q.x-TIDE_X,' W',' E')+'  ·  '+axis(q.z,' N',' S');
  const goal=destination?destination.name+(range==null?'':'  ·  '+Math.round(range)+' m'):'Tidewater';
  ctx.textAlign='left';ctx.font='bold 26px Georgia,serif';ctx.fillStyle=paper;
  ctx.fillText(pos,49,50);
  ctx.textAlign='right';ctx.fillStyle=destination?'#ffda84':paper;
  ctx.font='bold 29px Georgia,serif';ctx.fillText(goal,SIZE-49,50);
  ctx.textAlign='center';ctx.fillStyle=aqua;ctx.font='24px Georgia,serif';
  ctx.fillText((w.signals?.length??0)+' / '+regions.length+' lit',443,49);
  function flow(name,x,z,u,hue){
    const yaw=Math.atan2(x,-z),speed=Math.hypot(x,z);
    ctx.strokeStyle=hue;ctx.lineWidth=4;
    line(ctx,u-Math.sin(yaw)*15,917+Math.cos(yaw)*15,u+Math.sin(yaw)*10,917-Math.cos(yaw)*10);
    ctx.lineWidth=1.32;
    arrow(ctx,u+Math.sin(yaw)*8,917-Math.cos(yaw)*8,yaw,9,hue);
    ctx.textAlign='left';ctx.fillStyle=paper;ctx.font='bold 25px Georgia,serif';
    ctx.fillText(name+'  '+cardinals(x,z)+'  '+speed.toFixed(1)+' m/s',u+27,927);
  }
  flow('Wind',f.windX,f.windZ,66,gold);
  flow('Current',f.currentX,f.currentZ,614,aqua);
  const level=tideLevel(w);
  ctx.textAlign='center';ctx.font='24px Georgia,serif';
  ctx.fillStyle=aqua;ctx.fillText('Tide '+(level>=0?'+':'−')+Math.abs(level).toFixed(2)+' m',452,927);
  return pos+' · '+goal;
}

let base,lastSeed;
export function seaChart(canvas,w,p,mark,selected,choose){
  if(!canvas)return;
  if(!base||w.seed!==lastSeed){base=chartPaper(canvas,w.seed);lastSeed=w.seed;}
  if(canvas.width!==SIZE||canvas.height!==SIZE)canvas.width=canvas.height=SIZE;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.save();ctx.drawImage(base,0,0);
  ctx.lineJoin=ctx.lineCap='round';
  const site=seaAt(p.x,p.z);
  const dst=[selected,mark?.site,p.course].find(id=>Object.hasOwn(ISLANDS,id));
  const destination=ISLANDS[dst],aboard=p.aboard!=null;
  const q=aboard?w.ships?.[p.aboard]??p:p;
  const route=dst?seaRoute(w,p,dst):[];
  const ashore=!aboard&&site===destination;
  const target=destination&&(ashore?destination.signal:destination.launch);
  if(site&&!aboard)course(ctx,site.trail,true);
  if(destination&&!ashore)course(ctx,destination.trail,true);
  course(ctx,route);
  const labels=[];
  for(const i of regions){
    ctx.font='bold 30px Georgia,serif';ctx.textAlign='center';
    const label=namePosition(i,q,route,ctx.measureText(i.name).width);
    const {x,z}=label;
    ctx.strokeStyle='#16383ff7';ctx.lineWidth=7;ctx.strokeText(i.name,x,z+9);
    ctx.fillStyle=dst===i.id?'#ffdc80':'#f9eac3';ctx.fillText(i.name,x,z+9);
    beacon(ctx,i,w.signals?.includes(i.id));
    labels.push(label);
  }
  if(target)locator(ctx,px(target.x),py(target.z));
  for(const [id,s] of Object.entries(w.ships??{}))if(id!==p.aboard&&atSea(s.x))shipMark(ctx,s,false);
  for(const other of Object.values(w.players??{})){
    if(other.id===p.id||!other.online||other.aboard!=null||!atSea(other.x))continue;
    disc(ctx,px(other.x),py(other.z),7,aqua,ink,2.43);
  }
  shipMark(ctx,q,true);
  const range=ashore?length(p,site.goal):route.length?distance(route):null;
  const description=key(ctx,w,q,destination,range);
  ctx.restore();
  canvas.setAttribute('aria-label','North-up sea chart. '+description+'. Select an island by shore, pier or name.');
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)*SIZE/rect.width,z=(e.clientY-rect.top)*SIZE/rect.height;
    for(const a of labels)if(Math.abs(x-a.x)<a.width*.5+17&&Math.abs(z-a.z)<28){choose(a.id);return;}
    for(const i of regions){
      const at=q=>Math.hypot(x-px(q.x),z-py(q.z));
      if(at(i)<(i.radius+4)*SCALE||at(i.dock)<43||at(i.launch)<35){choose(i.id);return;}
    }
  };
}
