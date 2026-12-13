// A common drawing and hit-test coordinate system in CSS pixels. A drawer
// takes space from the floor. It never sits over the projection.
import { words as W } from './text.js';
import { compact } from './progress.js';
import { jobs } from './econ.js';
import { credited } from './take.js';
import { cut, oval, line, star } from './cast/index.js';

export const destinations = ['encore','tour','school','open'];
const unlocks = ['forecast','tourChoice','class','open'];
export function bill(v, run, installed, hard=false, worth=()=>true) {
  const has = k => run.unlocked.includes(k);
  const front = run.job, ready = Math.min(installed,v.completed+1,v.job);
  const next = ready>v.completed && has(jobs[ready-1].id) && v.jobs[ready-1].playable;
  const pupils = has('pupils') && run.assignments.filter(Boolean).length<v.apprentices;
  // A new role outranks repeat income. Within a layer favour a reward
  // at its best return per minute. Never light a repeat that opens nothing
  // and pays less per minute than the next step.
  const ranked = destinations.map((id,i)=>{
    const f = i===3 ? v.jobs[front-1].rehearsal.forecast : v.forecasts[id];
    if (!has(unlocks[i]) || !f.canReset || f.invited===false) return null;
    const first = i===3 ? !has('opening') : !v[id+'s'];
    const advances = first || i===2 || i===1 && !v.bookings || !i && !v.applause;
    if (!advances && f.peak.gain>f.now.gain) return null;
    if(!worth(id))return null;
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
  const rate = W.rateLabel(v.perSecond);
  return {target,label,place,
    balance:W.houseBalance(short(v.echoes),has('flow') && rate),
    prices:Object.fromEntries(['wicks','cloth','seats'].filter(k=>has(k==='wicks'?'wick':k))
      .map(k=>[k,short(Math.ceil(v.shop[k].price))])),
    front,count:Math.max(front,Math.min(ready,v.completed+Number(next)))};
}

export function short(n) {
  return n>=1e15 ? n.toExponential(0).replace('+','') : compact(n);
}
export const eraFor=v=>v.schools?v.job>=6?'late':'school':v.tours?'tour':'home';
export function wings(v,run,era=eraFor(v)) {
  const a=v.jobs[run.job-1].rehearsal, has=k=>run.unlocked.includes(k);
  const n=(x)=>x==null?'—':Number((x*60).toFixed(2));
  if(era==='home') return [];
  if(era==='tour') return ['loft','square'].map(id=>W.bookHere(W[id],v.forecasts.tour));
  if(era==='school') return [W.pupilTotal(v.apprentices-v.unplaced,v.apprentices),
    W.matchRates(n(a.playedRate),n(a.helperRate))];
  const best=v.jobs.slice(0,v.completed).sort((a,b)=>b.rehearsal.forecast.now.gain-a.rehearsal.forecast.now.gain)[0];
  return [W.parallel(v.completed,has('open') && best?.rehearsal.forecast.now.gain),
    has('orders')?W.plans(Object.keys(v.orders).length):W.company];
}
export function floorPlan(w,h,open=false,top=8,bottom=8,side=6,era='home') {
  const y = top+46, b = h-bottom, cx=w/2;
  const height=Math.min(Math.ceil(h*.5),b-y-216);
  const tagW=Math.min(w>=600?116:92,Math.floor((w-2*side)/3)-4);
  const lamp=Math.max(side+tagW/2,.104*w), seats=Math.max(side+tagW/2,.145*w);
  const deck = height-58, foot=y+deck;
  const box=(x,y,w,h)=>({x:Math.round(x),y:Math.round(y),w:Math.floor(w),h:Math.floor(h)});
  const tag=x=>box(x-tagW/2,foot+2,tagW,54);
  const strip=Math.min(490,w-2*side);
  const primary=Math.min(320,w-2*side-14);
  const end=y+height, topOfStrip=end+2;
  const wingW=(Math.min(620,w-2*side)-6)/2, start=y+height+3;
  const placeW=Math.max(102,w*.12);
  return {deck,era,
    leftWing:box(cx-wingW-3,start,wingW,topOfStrip-start-4),
    rightWing:box(cx+3,start,wingW,topOfStrip-start-4),
    stage:box(0,y,w,height),
    ledger:box(side+6,top,w-2*side-106,44),
    saved:box(w-side-94,top,44,44),settings:box(w-side-44,top,44,44),
    wicks:tag(lamp),cloth:tag(cx),seats:tag(w-seats),
    landmark:box(Math.max(side,.125*w-placeW/2),y+3,placeW,Math.max(44,Math.min(116,height*.3))),
    troupe:box(cx-strip/2,topOfStrip,strip,Math.max(44,end-topOfStrip-46)),
    places:box(cx-strip/2,end+2,strip,b-end-108),
    notice:box(side,b-105,w-2*side,46),
    climb:box(cx-Math.min(143,cx-side),y+2,Math.min(286,w-2*side),40),
    playNext:box(cx-primary/2,b-56,primary,54),
    room:box(Math.max(side,cx-310),end+2,Math.min(620,w-2*side),b-end-2)};
}

export function actionRow(plan,moon,offer) {
  const {x,y,w,h}=plan.playNext;
  const side=Math.floor(w*(offer?.235:.29)), invite=Math.floor(w*.32);
  const left=moon?side+4:0, right=offer?invite+4:0;
  return {moonTale:{x,y,w:side,h},tryPart:{x:x+w-invite,y,w:invite,h},
    playNext:{x:x+left,y,w:w-left-right,h}};
}
export function hitBox(plan,id) {
  const tag=plan[id];
  if(!['wicks','cloth','seats'].includes(id)) return tag;
  const top=id==='cloth'?plan.stage.y+Math.ceil(plan.stage.h*.17):
    Math.max(plan.landmark.y+plan.landmark.h+1,tag.y-Math.round(Math.min(86,plan.stage.h*.19)));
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
  for(const k of [-1,1]){
    oval(c,6*k,2,1.9,1.1,'#e77556');
    oval(c,3*k-.2,-1.5,.54,.54,warm);
    line(c,2*k,-3.9,5*k,-4.7,ink,.9);
  }
  cut(c,'M-3 2.5Q0 3.6 3 2.5Q0 8 -3 2.5Z',red);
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
  if(id==='wicks') {
    cut(c,'M-17 22H17L11 14V-9H-11V14Z','#d8693a',gold,2);
    cut(c,'M-10 -7Q-22 -17 2 -30Q-3 -21 10 -17Q14 -10 5 -6Z',warm,ink,2);
    line(c,-6,-3,-6,12,warm,3);
  } else if(id==='cloth' || id==='parts') {
    cut(c,'M-23 -19L23 -21V19L-23 21Z',warm,ink,2);
    line(c,-27,-21,27,-23,gold,4);line(c,-27,22,27,20,gold,4);
    cut(c,'M-10 13L-15 -11L-5 -6L8 -5L16 -14L9 9L0 15Z',id==='parts'?red:ink);
    for(const x of [-6,6])oval(c,x,1,1.7,2,warm);
  } else if(id==='seats') {
    for(const y of [-15,6]) {
      for(const x of [-17,17])line(c,x,y,x,y+15,red,5);
      cut(c,'M-24 '+y+'h48v8h-48Z','#d97942',warm,2);
    }
  } else if(id==='speed') {
    for(const r of [24,14,5]) {c.beginPath();c.arc(4,0,r,0,Math.PI*2);c.strokeStyle=gold;c.lineWidth=3;c.stroke();}
    for(const y of [-8,0,8])line(c,-31,y,-10,y,warm,3);
  } else if(id==='encore') {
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
  } else if(id==='curtain') {
    for (const side of [-1,1]) {
      c.save(); c.scale(side,1);
      cut(c,'M0 -21H24V23H10L17 4Q2 -7 0 -21Z',red,gold,2);
      line(c,14,4,24,6,gold,4);c.restore();
    }
    line(c,-27,-22,27,-22,gold,4);
    star(c,0,9,9,warm);
  } else if(id==='classroom') {
    for (const x of [-12,12]) {
      oval(c,x,-7,9,10,'#c09bff');
      cut(c,'M'+(x-11)+' 18q0 -26 22 0Z','#c09bff');
    }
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
  portrait(c,0,0,16,n,skill??0);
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
    portrait(c,0,-1,18,i,levels[i]/100);
    line(c,-22,19,22,19,on?warm:gold,2.5);
    if(offer && !i) oval(c,17,-15,4,4,'#9af0cd');
    c.restore();
  }
}

// Keep the same two touch targets as the work moves off the stage.
// The paper cut-outs inside them read the same rehearsal and order data.
export function paintWing(el,v,front,side,height) {
  let art=el.children[0];
  if(height<90){if(art)art.hidden=true;return;}
  if(!art){
    art=document.createElement('canvas');
    art.width=360;art.height=112;
    art.setAttribute('aria-hidden','true');
    el.prepend(art);
  }
  art.hidden=false;
  art.style.height=Math.min(112,height-57)+'px';
  const c=art.getContext('2d'),era=eraFor(v);
  c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,180,56);
  const mint='#90e8c6',berry='#9d3542';
  if(era==='tour') {
    const lo=side?18:52,hi=180-lo;
    oval(c,side?120:90,20,16,16,warm);
    for(const x of [lo,hi]){
      cut(c,'M'+(x-16)+' 48v-23l16-19 16 19v23Z',berry,ink,2);
      for(const h of [25,36])for(const i of [-6,4]){c.fillStyle=gold;c.fillRect(x+i,h,5,6);}
    }
    if(side)for(const y of [8,16,24]) line(c,58-y,y,105-y,y+6,mint,1.6);
    else line(c,lo,7,hi,7,gold,2);
    line(c,lo-20,49,hi+20,49,gold,3);
    const f=v.forecasts.tour;
    line(c,lo,52,lo+(hi-lo)*(f.now.gain?1:Math.min(1,f.now.amount/f.next.amount)),52,mint,3);
  } else if(era==='school' && !side) {
    const n=Math.min(9,v.apprentices),dx=Math.min(31,162/n);
    for(let i=0;i<n;i++)portrait(c,90+(i-(n-1)*.5)*dx,27+(i%2?6:-4),dx*.54,i,i<v.apprentices-v.unplaced?1:0);
  } else if(era==='school') {
    const r=v.jobs[front-1].rehearsal;
    const rates=[r.playedRate||0,r.helperRate||0],peak=Math.max(.001,...rates);
    for(const [i,n] of rates.entries()){
      const y=15+i*26;
      if(i)portrait(c,19,y,12,front-1,1);else star(c,19,y,10,gold);
      line(c,38,y,166,y,ink,10);line(c,38,y,38+128*n/peak,y,i?mint:gold,7);
    }
  } else if(!side) {
    const dx=166/v.completed;
    for(const [i,j] of v.jobs.slice(0,v.completed).entries()){
      const x=7+dx*(i+.5),f=j.rehearsal.forecast;
      const a=Math.min(1,f.now.amount/Math.max(1,f.next.amount));
      line(c,x,50,x,15,ink,dx*.57);
      line(c,x,50,x,50-35*a,i===front-1?mint:gold,dx*.45);
      if(f.now.gain) star(c,x,9,6,warm);
    }
  } else {
    const orders=Object.values(v.orders);
    const n=Math.max(2,orders.length),dx=Math.min(52,162/n);
    for(let i=0;i<n;i++) {
      c.save();c.translate(90+(i-(n-1)/2)*dx,28);c.rotate(i%2?.08:-.08);
      c.scale(Math.min(1,dx/36),Math.min(1,dx/36));
      cut(c,'M-15 -21L14 -20L15 20L-14 22Z',orders[i]?warm:'#81584b',ink,2);
      for(const y of [-12,-6,0])line(c,-9,y,9,y,ink,1.5);
      if(orders[i])star(c,3,10,7,berry);
      c.restore();
    }
  }
}

// Silhouettes at the left of the main action follow the subject of the job.
export function actSign(canvas,n) {
  canvas.width=canvas.height=96;
  const c=canvas.getContext('2d');
  c.setTransform(2,0,0,2,48,48);
  oval(c,0,0,22,22,ink);
  if(n===0||n===8) {oval(c,0,-2,13,13,warm);oval(c,-5,-5,4,4,gold);line(c,0,12,0,20,gold,2);}
  if(n===1)cut(c,'M-18 -4L-10 -1Q-12 -11 -8 -14L2 -6L16 -13Q16 -3 11 1L17 9L6 6Q-4 13 -11 3Z',warm);
  if(n===2||n===8)cut(c,'M-17 -8L-8 -2L8 -2L16 -9L12 5L0 16L-12 6Z',n===8?red:gold);
  if(n===3||n===5){
    for(const x of n===3?[0]:[-11,0,11]){
      line(c,x,0,x,15,gold,2);oval(c,x,-5,n===3?9:4,n===3?12:6,warm);
    }
  }
  if(n===4)for(const [x,y] of [[0,-11],[-11,0],[11,0],[0,11]])star(c,x,y,7,warm);
  if(n===6)for(const x of [-11,0,11]){oval(c,x,-5,5,5,warm);oval(c,x,6,6,6,gold);}
  if(n===7)for(const x of [-8,8])cut(c,'M'+(x-7)+' 10v-14l7 -7l7 7v14Z',warm);
}
