// A common drawing and hit-test coordinate system in CSS pixels. A drawer
// takes space from the floor. It never sits over the projection.
import { words as W } from './text.js';
import { compact } from './progress.js';
import { jobs } from './econ.js';
import { credited } from './take.js';
import { cut, oval, line, star } from './cast/index.js';

export const destinations = ['encore','tour','school','open'];
const unlocks = ['forecast','tourChoice','class','open'];
export function bill(v, run, installed, hard=false) {
  const has = k => run.unlocked.includes(k);
  const front = run.job, ready = Math.min(installed,v.completed+1,v.job);
  const next = ready>v.completed && has(jobs[ready-1].id);
  const pupils = has('pupils') && run.assignments.filter(Boolean).length<v.apprentices;
  // A new role outranks repeat income. Within a layer favour a reward
  // at its best return per minute. Never light a repeat that opens nothing
  // and pays less per minute than the next step.
  const ranked = destinations.map((id,i)=>{
    const f = i===3 ? v.jobs[front-1].rehearsal.forecast : v.forecasts[id];
    if (!has(unlocks[i]) || !f.canReset) return null;
    const first = i===3 ? !has('opening') : !v[id+'s'];
    const advances = first || i===2 || i===1 && !v.bookings || !i && !v.applause;
    if (!advances && f.peak.gain>f.now.gain) return null;
    const value = (advances ? 100 : 0) + (first ? 20 : 0) + [1,2,4,3][i];
    return {id,value,gain:f.now.gain};
  }).filter(Boolean).sort((a,b)=>b.value-a.value);
  const place = ranked[0];
  const progress = !v.encores ? 'encore' : !v.tours ? 'tour' : !v.schools ? 'school' : '';
  const play = front===1 ? hard ? W.hardShow : W.perform : W.playJob(W.stageNames[front-1]);
  const target = next ? jobs[ready-1].id : pupils ? 'pupils' :
    place && (place.id===progress || place.id==='open' && !has('opening') ||
      v.schools && place.id==='school') ? place.id : 'perform';
  const label = next ? W.newPart : pupils ? W.seatPupils : W.goalReady[target] ?? play;
  const rate = v.perSecond<1000 ? v.perSecond.toFixed(1) : short(v.perSecond);
  return {target,label,place,
    balance:W.houseBalance(short(v.echoes),has('flow') && rate),
    prices:Object.fromEntries(['wicks','cloth','seats'].filter(k=>has(k==='wicks'?'wick':k))
      .map(k=>[k,short(Math.ceil(v.shop[k].price))])),
    front,count:Math.max(front,Math.min(ready,v.completed+Number(next)))};
}

export function short(n) {
  return n>=1e15 ? n.toExponential(0).replace('+','') : compact(n);
}
export function floorPlan(w,h,open=false,top=8,bottom=8,side=6) {
  const y = top+46, b = h-bottom, cx=w/2;
  const height = open ? Math.ceil(.45*h) : b-y-62;
  const tagW=Math.min(92,Math.floor((w-2*side)/3)-4);
  const lamp=Math.max(side+tagW/2,.104*w), seats=Math.max(side+tagW/2,.145*w);
  const deck = Math.round(height*(open?.68:.605)), foot=y+deck;
  const box=(x,y,w,h)=>({x:Math.round(x),y:Math.round(y),w:Math.floor(w),h:Math.floor(h)});
  const tag=x=>box(x-tagW/2,foot+3,tagW,44);
  const strip=Math.min(490,w-2*side);
  const primary=Math.min(320,w-2*side-14);
  const topOfStrip=foot+52, end=y+height;
  const placeW=Math.min(96,Math.max(50,w*.15));
  return {deck,stage:box(0,y,w,height),
    ledger:box(side+6,top,w-2*side-106,44),
    saved:box(w-side-94,top,44,44),settings:box(w-side-44,top,44,44),
    wicks:tag(lamp),cloth:tag(cx),seats:tag(w-seats),
    landmark:box(Math.max(side,.125*w-placeW/2),y+Math.max(4,height*.12),placeW,Math.max(64,Math.min(116,height*.25))),
    troupe:box(cx-strip/2,topOfStrip,strip,Math.max(44,end-topOfStrip-46)),
    notice:box(side,end-44,w-2*side,44),
    playNext:box(cx-primary/2,b-56,primary,54),
    room:box(Math.max(side,cx-310),end+2,Math.min(620,w-2*side),b-end-2)};
}

export function hitBox(plan,id) {
  const tag=plan[id];
  if(!['wicks','cloth','seats'].includes(id)) return tag;
  const top=id==='cloth'?plan.stage.y+Math.ceil(plan.stage.h*.17):
    tag.y-Math.round(Math.min(86,plan.stage.h*.19));
  return {...tag,h:tag.h+tag.y-top,y:top};
}

const ink='#231321', gold='#f7c469', warm='#ffedb1', red='#a23537';
export function portrait(c,x,y,r,n,skill) {
  c.save();
  c.translate(x,y); c.scale(r/20,r/20);
  oval(c,0,0,19,19,'#371d29');
  c.lineWidth=2.6; c.strokeStyle='#754633';
  c.beginPath(); c.arc(0,0,18,0,Math.PI*2); c.stroke();
  c.strokeStyle='#9af0cd';
  c.beginPath(); c.arc(0,0,18,-Math.PI/2,(skill*2-.5)*Math.PI); c.stroke();
  oval(c,0,8,10,6,['#39948a',red,'#8a668d','#52789a'][n%4]);
  const hair=[ink,'#632e21','#c1ac96','#602235'][n%4];
  for(const k of [-1,1]) oval(c,9*k,-6,4,4+n%4,hair);
  oval(c,0,-3,12,12,hair);
  oval(c,0,-1,9,8,['#ffce8d','#d88d55','#ebad76'][n%3]);
  cut(c,n%2?'M-10 -9L10 -11L11 -3L5 -8L-3 -4Z':'M-10 -6L-6 -2L-3 -7L2 -4L7 -8L10 -4L7 -11L-6 -11Z',hair);
  for(const a of [-3,3]) oval(c,a,-1,1.1,1.8,ink);
  line(c,-1,3,1,3,red,1.25);
  c.restore();
}

function reel(c,x,y,r) {
  oval(c,x,y,r,r,'#ba7148');
  for(let i=0;i<5;i++) oval(c,x+r*.58*Math.sin(1.257*i),y+r*.58*Math.cos(1.257*i),r*.24,r*.24,ink);
  star(c,x,y,r*.25,gold);
}

export function paintSign(canvas,id,lit=false) {
  if (canvas.dataset.icon===id+lit) return;
  canvas.dataset.icon=id+lit;
  canvas.width=128;canvas.height=128;
  const c=canvas.getContext('2d');c.setTransform(2,0,0,2,64,64);
  if(lit){
    const g=c.createRadialGradient(0,0,4,0,0,32);
    g.addColorStop(0,'#fff0a4cf');g.addColorStop(1,'#ffae3600');
    oval(c,0,0,32,32,g);
  }
  if(id==='encore') {
    for(let i=0;i<2;i++)line(c,i*3-2,-33,i*3-2,3,i?warm:'#af592b',3);
    cut(c,'M0 -2 Q-11 7 -12 22 Q-6 26 0 23 L5 25 L13 22 Q11 7 0 -2Z',gold,ink,1.4);
    for(const x of [-6,0,6]) line(c,0,6,x,22,'#b05326',1.3);
    oval(c,0,-4,8,8,red,0);oval(c,-2,-5,4,4,gold);
    line(c,-8,4,8,4,warm,3);
  } else if(id==='tour') {
    cut(c,'M-18 24L-18 -8C-18 -34 18 -34 18 -8L18 24Z',warm,ink,3);
    cut(c,'M-16 -10Q-11 -19 7 -17L7 29L-16 22Z','#6a2c27',gold,1.5);
    oval(c,2,6,2,2,warm);
    line(c,-22,25,21,25,gold,3);
  } else if(id==='school') {
    cut(c,'M-18 -9L0 -23L18 -9V20H-18Z',warm,ink,3);
    cut(c,'M-24 -8L0 -28L24 -8L19 -5L0 -20L-19 -5Z',red,gold);
    line(c,0,-12,0,21,ink,2); line(c,-18,0,18,0,ink,2);
    for(const x of [-9,9]) {oval(c,x,10,4,4,ink);oval(c,x,18,6,4,ink);}
    line(c,-22,21,22,21,gold,4);
  } else if(id==='open') {
    c.rotate(.09);
    cut(c,'M-16 -22L18 -24L17 23L-17 21Z',warm,red,3);
    oval(c,0,-5,11,11,red); star(c,0,-5,9,warm);
    line(c,-11,10,11,10,ink,2);line(c,-8,15,8,15,ink,1);
    oval(c,0,-21,2,2,ink);
  } else if(id==='reel') reel(c,0,0,21);
  else if(id==='trick') {
    c.beginPath();
    for(let i=0;i<10;i++){
      const r=i%2?11:25;
      c.lineTo(r*Math.sin(i*Math.PI/5),-r*Math.cos(i*Math.PI/5));
    }
    c.fillStyle=gold;c.fill();star(c,0,-1,9,warm);
  }
}

// Each lit stage encloses its helper. A new part has a lamp but no face yet.
export function stageSign(canvas,n,skill,front) {
  const c=canvas.getContext('2d');
  c.setTransform(2,0,0,2,44,46);
  c.clearRect(-22,-23,44,44);
  cut(c,'M-19 17V-12L0 -21L19 -12V17Z',front?'#e1a24d':'#885238',front?warm:gold,1.3);
  if (skill!=null) portrait(c,0,0,16,n,skill);
  else star(c,0,0,11,warm);
  line(c,-20,18,20,18,front?warm:gold,2);
}
export function strand(canvas,model,v,offer) {
  const {count,front}=model;
  const levels=v.jobs.slice(0,count).map(j=>j.student?Math.round(100*credited(j.student)):Math.round(j.take?.quality*100||0));
  const key=[front,count,...levels,!!offer].join('/');
  if(canvas.dataset.key===key) return;
  canvas.dataset.key=key;
  const w=320, y=30;
  canvas.width=2*w;canvas.height=116;
  const c=canvas.getContext('2d'); c.setTransform(2,0,0,2,0,0);
  line(c,20,y,300,y,'#a55b3c',1.5);
  for(const x of [19,301]) reel(c,x,y,13);
  const gap=Math.min(65,248/count);
  for(let i=0;i<count;i++){
    const on=i+1===front;
    const r=Math.min(on?21:16,gap*.43), x=w/2+(i-(count-1)/2)*gap;
    const d=on?1:0;
    c.save();c.translate(x,y+d*2);c.scale(r/20,r/20);
    cut(c,'M-21 18V-15L0 -26L21 -15V18Z',on?'#e1a24d':'#885238',on?warm:gold,1.3);
    if(i<v.completed) portrait(c,0,-1,18,i,levels[i]/100);
    else star(c,0,-1,13,warm);
    line(c,-22,19,22,19,on?warm:gold,2.5);
    if(offer && !i) oval(c,17,-15,4,4,'#9af0cd');
    c.restore();
  }
}
