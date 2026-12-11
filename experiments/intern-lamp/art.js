// The brasswork, buildings, lamps and water are all drawn locally in a 360 × 320 engraving.
import { W } from './text.js';
import { instrument, bands, windows, exceptionLevel, pattern, repairMark, PROOF, EXPOSURE, PROMOTION, SETTLE, LEG, relightInfo, tended, watchGrid, copyPlate } from './sim.js';
const GOLD = '#deab65', HONEY = '#ffe0a0', DARK = '#12252a', PAPER = '#e9e2c7', SEA = '#7db1ac', RED = '#e08a68';
const SITES_XY = [[67,142],[183,85],[286,167],[216,250]];
const clamp = n => Math.max(0, Math.min(1,n));
export function frameBox(w,h) {
  const k = Math.min(w / 360, h / 320);
  return { k, x:(w-360*k)/2, y:(h-320*k)/2 };
}
export function railAt(x, box) { return clamp(((x-box.x)/box.k-42)/276); }
export function directTool(s,x,y){
  if(((s.stage==='bench' && s.craft.values.length===0) || (s.stage==='storm' && s.storm.phase==='craft' && relightInfo(s).step===0)) && Math.abs(x-180)<35 && Math.abs(y-140)<48)return 'wick';
  if(s.stage==='detail' && s.tool==='hand'){
    if(s.focus===0 && Math.hypot(x-183,y-80)<48)return 'cowl';
    if(s.focus===1 && Math.abs(x-183)<37 && Math.abs(y-119)<45)return 'clasp';
  }
  return 'ruler';
}
export function toolValue(tool,x,y,box){
  const px=(x-box.x)/box.k,py=(y-box.y)/box.k;
  if(tool==='wick')return clamp((161-py)/49);
  if(tool==='clasp')return clamp(repairMark[1]+(py-119)/70);
  if(tool==='cowl')return clamp(.5+Math.atan2(px-183,80-py)/(Math.PI*5/6));
  return railAt(x,box);
}
export function placePins(box) {
  return SITES_XY.map(([x,y]) => ({x:box.x + x*box.k,y:box.y+(y+12)*box.k}));
}
function line(c, points, color, width = 1, dash = []) {
  c.beginPath(); c.strokeStyle=color; c.lineWidth=width; c.setLineDash(dash);
  points.forEach(([x,y],i)=>i ? c.lineTo(x,y) : c.moveTo(x,y)); c.stroke(); c.setLineDash([]);
}
function path(c,d,fill,stroke,width=1) {
  const p = new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p);} if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
}
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
function oval(c,x,y,a,b,fill,stroke,width=1){
  c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);
  if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function text(c,s,x,y,size=8,color=PAPER,align='center',serif=false){
  const m=c.getTransform(),dpr=Math.min(2,globalThis.devicePixelRatio||1);
  size=Math.max(size,12*dpr/Math.hypot(m.a,m.b));
  c.fillStyle=color;c.font=(serif?'italic ':'600 ')+size+'px '+(serif?'Georgia,serif':'system-ui,sans-serif');c.textAlign=align;c.fillText(s,x,y);
}
function glow(c,x,y,r,inner){
  const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,inner);g.addColorStop(1,'rgba(192,142,67,0)');
  rect(c,x-r,y-r,r*2,r*2,g);
}
function brass(c,a,b){
  const g=c.createLinearGradient(a,0,b,0);
  for(const [t,v] of [[0,'#423c31'],[.16,'#a8804d'],[.27,'#edc58a'],[.4,'#957450'],[.67,'#b39263'],[.83,'#735a41'],[1,'#3b352e']])g.addColorStop(t,v);
  return g;
}
function star(c,x,y,r,color){path(c,`M${x} ${y-r}q0 ${r} ${r} ${r}q-${r} 0 -${r} ${r}q0 -${r} -${r} -${r}q${r} 0 ${r} -${r}`,color);}
function sky(c,plum,clock){
  const g=c.createLinearGradient(0,-170,220,320);
  g.addColorStop(0,plum?'#282039':'#122d36');g.addColorStop(.64,plum?'#514351':'#39595a');g.addColorStop(1,plum?'#23232f':'#182e36');
  rect(c,-500,-500,1400,1350,g);
  for(let i=0;i<70;i++){
    const x=(i*137.51)%590-110,y=(i*29.31)%235-85;
    if(i%9===0)star(c,x,y,2.1,'#c7be958e');else oval(c,x,y,.55,.6,'#eae3baad');
  }
  oval(c,266,44,12,12,'#e8cca0');oval(c,270,40,11,11,plum?'#393344':'#29444c');
  for(let i=0;i<31;i++){
    const x=-118+i*21,y=111-(i*131%50);
    rect(c,x,y,20,152-y,'#254047');path(c,`M${x-2} ${y}l12 -10 13 10z`,'#234047');
    if(i%4===0)rect(c,x+8,y+5,2,4,'#c39f6a');
  }
  for(let i=0;i<13;i++){
    const x=-50+i*42,y=145-(i*17%35);rect(c,x,y,39,165-y,'#193038');
    path(c,`M${x-2} ${y}l18 -13 24 13z`,'#1c333b');
    for(let j=0;j<3;j++)if((i+j)%3!==0)rect(c,x+6+j*9,y+5,3,5,'#bf9b6888');
  }
  for(let i=0;i<4;i++){
    const x=(35+i*91+clock*.5)%390-15,y=49+i%2*9;
    path(c,`M${x-5} ${y}q3 -2 5 1q2 -3 5 -3`,null,'#101f2980',.8);
  }
}
function flame(c,x,y,n,t,lean=0){
  n=clamp(n);if(n<=.015)return;
  const h=12+n*33, bob=Math.sin(t*4)*1.6, a=lean*10+bob;
  glow(c,x,y-12,24+n*44,`rgba(255,178,74,${.18+n*.15})`);
  c.save();c.translate(x,y);
  path(c,`M0 1C-15 -1 -7 ${-h*.58} ${a-2} ${-h}Q${a} ${-h*.57} 6 ${-h*.42}Q15 -7 5 -1Z`,'#e89c51');
  path(c,`M0 0Q-8 -7 ${a*.6} ${-h*.75}Q1 ${-h*.47} 5 -12Q11 -1 0 0Z`,'#ffd992');
  path(c,`M0 0Q-3 -5 1 ${-h*.35}Q8 -2 0 0Z`,'#fff6cb');c.restore();
}
function lantern(c,x,y,k,{power=.8,t=0,wick=.45,oil=.5,lean=0,round=0}={}){
  c.save();c.translate(x,y);c.scale(k,k);const metal=brass(c,-41,40);
  path(c,'M-28 -68C-47 -133 45 -133 28 -68',null,'#1a292a',6);
  path(c,'M-28 -68C-45 -132 45 -132 28 -68',null,'#c5a16b',2.3);
  path(c,'M-26 -54Q-31 -16 -42 11Q-44 30 -27 42L27 42Q44 29 42 11Q29 -22 26 -54Z','#c6d6b420','#b9c5ad',1.3);
  path(c,'M-28 -52Q-29 -18 -37 10Q-39 23 -31 30',null,'#d8e1cc80',2);
  path(c,'M21 -48Q24 -16 33 8',null,'#fcf5d570',2.3);
  path(c,'M-25 32Q0 28 25 32L25 40L-25 40Z','#282d25',GOLD);
  const top=31-wick*15;
  rect(c,-3,top,6,34-top,'#473b2c');line(c,[[-1,top+2],[-1,31]],'#a88c62',1.2);
  flame(c,0,top,power,t,lean);
  path(c,'M-34 31Q0 43 34 31L32 43Q0 53 -32 43Z',metal,'#594a38');
  path(c,'M-29 45Q-31 55 -42 58L-43 71Q0 86 43 71L42 58Q31 55 29 45Z',metal,'#5d513e');
  oval(c,0,59,40,6,null,'#f0ce8d',1);oval(c,0,71,43,7,null,'#c0a16d',1.5);
  path(c,'M-46 73Q0 87 46 73L45 78Q0 91 -45 78Z','#705a40',GOLD);
  rect(c,-2,49,4,16,'#283b39');rect(c,-1,65-oil*14,2,oil*14,SEA);
  for(const sign of [-1,1]){
    c.save();c.scale(sign,1);path(c,'M29 -63Q46 -35 44 6Q43 34 31 48',null,'#32392f',6);
    path(c,'M29 -63Q46 -35 44 6Q43 34 31 48',null,'#b79a6c',2.6);
    if(round===1)path(c,'M24 -48L-22 30',null,'#b4a9808c',1.3);
    if(round===2)path(c,'M17 -48Q12 -8 28 30',null,'#ceb380',1);
    c.restore();
  }
  path(c,'M-32 -55L-33 -63L-20 -69L-15 -79L15 -79L20 -69L33 -63L32 -55Q0 -48 -32 -55Z',metal,'#ae9060');
  rect(c,-17,-81,34,4,'#bb9a68');oval(c,0,-83,9,2,'#dfba7b');
  for(let i=0;i<7;i++)rect(c,-20+i*6,-66,2.6,5,'#363c33');
  oval(c,35,43,5,4,'#a98754',GOLD);c.restore();
}
function workroom(c,t){
  path(c,'M-120 -180H480V212H297V66Q290 -25 180 -31Q68 -25 63 66V212H-120Z','#1b302f');
  for(let i=0;i<5;i++)path(c,`M${60-i*4} 183V67Q${68-i*5} ${-28-i*3} 180 ${-34-i*3}Q${292+i*5} ${-28-i*3} ${300+i*4} 67V183`,null,i===0?'#ab9b7299':'#47605a',1.2);
  line(c,[[111,0],[111,173]],'#2a4140',4);line(c,[[251,0],[251,175]],'#2a4140',4);
  line(c,[[65,70],[298,70]],'#374a45',3);
  path(c,'M-100 185L460 164L490 400H-110Z','#263633');
  for(let i=0;i<16;i++){
    const y=185+i*11;line(c,[[-60,y],[71,y-5],[220,y-5],[430,y-16]],i%3?'#394740':'#4b5245',.9);
  }
  // Bottle with a stoppered neck, loose spools, a folded pattern and long dividers.
  path(c,'M45 129h11v16q11 2 13 13v23q-12 5 -31 1v-23q1 -10 10 -13Z','#3a5751','#849580');
  rect(c,45,126,14,6,'#ae8c5c');path(c,'M40 165h26v15q-12 4 -26 0Z','#9d845059');
  line(c,[[42,159],[42,176]],'#c0c5a6',1.4);
  path(c,'M260 184l44 -9 24 17 -44 10z','#ab9c79','#d6c29a');
  for(let i=0;i<4;i++)line(c,[[273+i*3,185+i*2],[298+i*3,180+i*2]],'#706750',.8);
  line(c,[[316,137],[304,179],[331,149]],'#bc9a68',2);oval(c,316,139,3,3,GOLD,'#4c473a');
  for(let i=0;i<5;i++)oval(c,78,189-i*2,11,2.7,i%2?'#96774f':'#c4a473');
  glow(c,174,170,115,'#d9a35118');
}
const fitColor=(value,target)=>Math.abs(value-target)<=.085?HONEY:SEA;
function finger(c,x,y){
  c.save();c.translate(x,y);
  path(c,'M0 1v-14q0 -5 4 -3l1 10 3 -2 4 2 4 1 2 3 -2 12 -11 3 -9 -12q-2 -5 2 -4z','#e9dbbecc',DARK,1.6);
  c.restore();
}
function gauge(c,s,t,opts){
  const {step,target,value,label,ghost=null,repair=null}=opts, x=42,y=270,w=276;
  path(c,'M26 238H334L341 246V294L334 301H26L19 294V246Z','#102224f5','#9f8d68',1);
  for(const a of [27,333])for(const b of [246,293]){oval(c,a,b,2,2,'#a08a62');line(c,[[a-1,b+1],[a+1,b-1]],DARK,.7);}
  text(c,label,38,254,12,GOLD,'left');
  const tx=x+w*target, vx=x+w*clamp(value);
  for(let j=0;j<=40;j++){
    const xx=x+j*w/40;
    line(c,[[xx,y+5],[xx,y+(j%5?9:13)]],j%5?'#5d736a':'#b0b49b',1);
  }
  rect(c,x,y-2,w,4,'#526560');
  if(step===1)rect(c,x,y-2,Math.max(0,vx-x),4,SEA);
  if(s.stage!=='proof'){
    const band=bands(s.misses),left=clamp(target-band.near),right=clamp(target+band.near);
    rect(c,x+w*left,y-5,w*(right-left),10,'#77bbb148');
    rect(c,tx-w*band.hit,y-6,2*w*band.hit,12,'#e6bc7770');
    const val=repair===0?n=>Math.round((n-.5)*150)+'°':n=>Math.round(n*100)+'%';
    text(c,val(value)+' / '+val(target),321,254,13,s.hold?fitColor(value,target):PAPER,'right');
  }
  line(c,[[tx,y-11],[tx,y+9]],HONEY,2);path(c,`M${tx-4} ${y-13}l4 4 4 -4`,null,HONEY,1.4);
  if(ghost!==null)oval(c,x+w*ghost,y,6,6,null,RED,1.5);
  if(repair===0){
    oval(c,vx,y,6,6,DARK,SEA,1.4);
    path(c,`M${vx-1} ${y-9}l7 6 -5 2z`,HONEY);
  }else if(repair===1){
    rect(c,vx-9,y-4,18,8,GOLD);
    for(const side of [-1,1])oval(c,vx+side*6,y,1,1,DARK);
  }else if(step===0){
    oval(c,vx-6,y-3,4,3,null,SEA,2);oval(c,vx-6,y+4,4,3,null,SEA,2);
    line(c,[[vx-2,y+4],[vx+8,y-3]],PAPER,1.6);line(c,[[vx-2,y-3],[vx+8,y+4]],PAPER,1.6);
  }else if(step===1){path(c,`M${vx} ${y-7}q-9 10 0 11q8 -1 0 -11Z`,SEA,'#bfdfc9');}
  else star(c,vx,y,7,HONEY);
  if(s.misses>0 && s.stage!=='proof'){
    let progress=Math.min(1,(s.time%2.4)/1.6);
    if(step===2){
      const phase=(Math.max(0,s.time-s.craft.since-SETTLE)/2.65)%2;
      const crossing=phase<=target?target:phase<=2-target?2-target:2+target;
      progress=clamp(1-(crossing-phase)*2.65/.48);
    }
    const from=step===1?target:.08,to=step===2?.75:target;
    finger(c,x+w*(from+(to-from)*progress),y+15);
  }
}
// The glass carries a second copy of the ruler. The physical mark is visible before touching.
function glassMark(c,step,target,value,x,y,held){
  const color=held?fitColor(value,target):SEA;
  if(step===2){
    c.save();c.translate(x+35,y+9);
    oval(c,0,0,19,19,'#152c2bea',GOLD,1.5);
    const tip=(v,r)=>[Math.cos(Math.PI*(v-1))*r,Math.sin(Math.PI*(v-1))*r];
    line(c,[tip(target,13),tip(target,23)],HONEY,4);
    line(c,[[0,0],tip(value,16)],color,2.7);const [a,b]=tip(value,15);star(c,a,b,4,HONEY);c.restore();return;
  }
  const yy=v=>y+21-v*49;
  rect(c,x-23,y-30,46,54,'#123332a8');
  if(step===1){
    rect(c,x-22,yy(target+.085),44,49*.17,'#d6b36699');
    rect(c,x-21,yy(value),42,y+21-yy(value),'#65cbbdbb');
  }
  else {rect(c,x-3,yy(value),6,y+23-yy(value),'#d4b588');oval(c,x-7,yy(value),5,3,null,color,2);}
  line(c,[[x-22,yy(value)],[x+22,yy(value)]],color,2);
  line(c,[[x-29,yy(target)],[x+26,yy(target)]],HONEY,2,[4,3]);
  path(c,`M${x+29} ${yy(target)-4}l-5 4 5 4z`,HONEY);
}
function marks(c,values,targets,x,y,w,label,color){
  text(c,label,x,y-9,7.5,color,'left');
  for(let i=0;i<3;i++){
    const dx=x+i*w/3, l=w/3-7;
    line(c,[[dx,y],[dx+l,y]],'#738779',1.5);
    line(c,[[dx+targets[i]*l,y-4],[dx+targets[i]*l,y+4]],GOLD,1);
    oval(c,dx+values[i]*l,y,2.5,2.5,color);
  }
}
function apprentice(c,x,y,k,step,reach){
  c.save();c.translate(x,y);c.scale(k,k);
  // A copper scarf and a rolled sleeve identify the same worker at both scales.
  path(c,'M-5 -23Q-1 -33 12 -30Q24 -27 24 -15L18 4L8 9L-4 1L-3 -9L-10 -10Z','#c99169','#674e3e',1);
  path(c,'M-7 -22Q-5 -43 15 -38Q34 -34 29 -12L24 -4L18 -4L19 -23L8 -19L0 -23Z','#263d3a','#9c9d7e',1.1);
  oval(c,29,-15,6,7,'#263d3a','#84917a');
  line(c,[[-3,-17],[1,-17]],'#453d33',1.5);
  path(c,'M3 4L18 1L24 11L15 20L3 18L-2 10Z','#bc7757','#d19973',1);
  path(c,'M-2 12L8 16L19 10Q30 17 31 55L-15 55Q-16 35 -2 12Z','#33514c','#889a83',1.3);
  path(c,'M10 13L15 23L6 41L2 32L6 21Z','#b87654');
  const handX=-19-12*reach,handY=26-step*3;
  line(c,[[2,18],[-2,30],[handX+7,handY]],'#182e2f',9);
  line(c,[[2,18],[-2,30],[handX+7,handY]],'#769085',5.7);
  oval(c,handX+3,handY,5,3,'#d4a37b');
  line(c,[[handX,handY],[handX-10,handY-(step===2?4:0)]],HONEY,1.5);c.restore();
}
function benchScene(c,s,t,cover){
  workroom(c,t);
  const step=s.stage==='bench'?s.craft.values.length:0,p=s.proof;
  let values=s.craft?.values || [], power=cover ? .86 : (values.length===3 ? Math.max(.13,s.last.q/100) : .04 + values.length*.12);
  let wick=values[0]??.5, oil=values[1]??.25, lean=s.last?.errors?.[0]??0;
  if(s.stage==='bench' && s.hold){
    if(step===0){wick=s.hold.v;power=.12+.18*(1-Math.abs(wick-s.craft.target[0]));}
    if(step===1){oil=instrument(s);power=.17+.24*oil;}
    if(step===2)power=.22+instrument(s)*.32;
  }
  if(s.stage==='proof'){
    const k=Math.min(3,p.elapsed/(PROOF/3));wick=p.values[0]*clamp(k);oil=p.values[1]*clamp(k-1);power=clamp(k-2)*p.q/100;
    if(p.test){ const strength=s.pupil.habits[p.test==='draft'?0:1],load=p.samples[p.test]/EXPOSURE;
      power*=1-load*.68*(1-strength);lean=p.test==='draft'?load*.7*(1-strength):0; }
  }
  if(s.stage==='proof' && !cover){
    const phase=Math.min(2.999,p.elapsed/(PROOF/3));
    apprentice(c,253,140,.79,Math.floor(phase),clamp((phase%1)*1.5));
  }
  oval(c,180,199,67,7,'#0d1c1e7a');
  lantern(c,180,132,cover ? .99 : .92,{power,t,wick,oil,lean,round:s.round});
  if(cover){
    line(c,[[74,249],[149,249]],'#b5a073',1);line(c,[[211,249],[286,249]],'#b5a073',1);
    star(c,180,249,10,GOLD);text(c,W.founder,180,274,10,'#c5b797');return;
  }
  if(s.stage==='bench'){
    const value=instrument(s),target=s.craft.target[step];
    glassMark(c,step,target,value,180,140,!!s.hold);
    gauge(c,s,t,{step,target,value,label:W.recipe[step]});
  }
  if(s.stage==='print'){
    path(c,'M28 228L327 223L330 290L30 297Z','#d5c6a5','#9d825b');
    text(c,W.benchPlate(s.last.id),44,245,12,'#5c4935','left',true);
    marks(c,s.last.values,s.last.target,46,273,268,W.chart,'#355e5d');
  }
  if(s.stage==='proof'){
    const i=Math.min(2,Math.floor(p.elapsed/(PROOF/3)));
    const phase=clamp((p.elapsed-i*PROOF/3)/(PROOF/3));
    const value=p.values[i]*Math.min(1,phase*1.5);
    gauge(c,s,t,{step:i,target:p.target[i],value,label:p.test ? W.pressure[p.test] : W.recipe[i],ghost:clamp(p.target[i]+s.pupil.example.errors[i])});
    const ex=s.pupil.example;
    marks(c,ex.values,ex.target,44,217,127,W.chart,SEA);
    marks(c,copyPlate(s.pupil,ex.target).values,ex.target,197,217,127,W.hers,HONEY);
    if(p.test)text(c,W.strength(Math.round(100*power/Math.max(.01,p.q/100))),309,254,13,SEA,'right');
  }
}
function sea(c,t){
  path(c,'M-180 131Q100 109 162 148Q218 180 491 151V540H-200Z','#253f46');
  for(let i=0;i<75;i++){
    const x=((i*61.3+t*(i%3+1))%566)-100,y=161+(i*31)%190;
    path(c,`M${x} ${y}q5 -2 11 -1t9 0`,null,i%4?'#77948a48':'#d0b47b85',i%4?.8:1.2);
  }
}
function coastLand(c){
  const d='M-130 46Q-35 63 39 69Q118 73 162 35Q200 10 219 49Q230 75 261 86Q277 94 291 135L329 142L349 177L332 195L305 211L277 193L251 185L222 173Q208 148 181 145L152 159Q123 169 98 177Q57 179 38 201L-45 241L-140 231Z';
  c.save();c.translate(0,7);path(c,d,'#12252a','#70867c',2.5);c.restore();path(c,d,'#3d514a','#acac87',2);
  for(let i=0;i<75;i++){
    const x=(i*67)%243,y=80+(i*19)%36;
    line(c,[[x,y],[x+4,y-2]],'#90a08659',.8);
  }
  path(c,'M-31 152Q49 125 67 142Q117 148 140 120L183 85Q218 114 241 127Q282 133 286 167',null,'#293d3b',8);
  path(c,'M-31 152Q49 125 67 142Q117 148 140 120L183 85Q218 114 241 127Q282 133 286 167',null,'#c0b58f',1.5);
  for(const [x,y,k] of [[24,107,.8],[106,101,.65],[131,85,.8],[217,106,.6],[249,135,.64],[31,155,.5],[310,162,.52]]){
    c.save();c.translate(x,y);c.scale(k,k);path(c,'M-10 0v-15l9 -7 12 7v15Z','#536359','#a8ab90');path(c,'M-14 -14l13 -12 15 12Z','#263c39','#899787');
    rect(c,-5,-12,3,4,'#cbad72');rect(c,3,-12,3,4,'#a79e7e');c.restore();
  }
}
function landing(c,i,grid,t,fault){
  const [x,y]=SITES_XY[i];c.save();c.translate(x,y);
  path(c,'M-30 1l9 6 39 1 15 -6 -8 -4z','#213331');
  if(i===0){
    path(c,'M-25 0v-20h10v-8h12v-8h15v12h10V0Z','#758174','#c3b897');
    path(c,'M-29 0h53M-29 -4h13v-5h8v-6h8',null,'#b9ab87',1.2);
  }else if(i===1){
    path(c,'M-24 1v-21l13 -9 18 6 17 5v19Z','#7f7965','#c1b598');
    path(c,'M4 -24l3 -23h7l3 27Z','#746f60','#b4a688');
    for(let j=0;j<3;j++)line(c,[[7,-28-j*6],[14,-28-j*6]],'#b3a381',1);
  }else{
    path(c,'M-26 0v-18l24 -13 26 13v18Z','#69817a','#b8b79a');
    path(c,'M-30 -17l29 -17 29 17Z','#324a47','#a8af94');
    rect(c,19,1,5,12,'#6e7766');rect(c,-22,1,4,11,'#6e7766');
  }
  for(let n=0;n<grid.length;n++){
    const xx=-18+n*10,yy=-12;
    rect(c,xx-1,yy-1,7,10,'#394846');
    const on=grid[n]!=='out'; if(on)glow(c,xx+2,yy+3,9,'#fbc77957');
    rect(c,xx,yy,5,7,on ? '#ffd890':'#1b3034');
    if(!on)line(c,[[xx,yy+6],[xx+4,yy]],'#67796e',.8);
    else line(c,[[xx+2,yy],[xx+2,yy+7]],'#9d865c',.65);
  }
  if(fault){star(c,24,-27,4,RED);oval(c,24,-27,7,7,null,'#d88e6b99');}
  c.restore();
}
function boat(c,x,y,k,moored,t){
  c.save();c.translate(x,y+Math.sin(t*1.6+x)*1.2);c.scale(k,k);
  path(c,'M-21 0Q0 3 22 -3L15 5L-11 7Z','#283c3e','#d1b98a');
  line(c,[[0,0],[0,-32]],'#bead87',1.4);
  path(c,'M-2 -28Q-4 -16 -16 -5L-2 -7Z',moored?'#c89568':'#d2c6a4','#776f5d');
  path(c,'M2 -25L13 -9L2 -8Z','#aaa991');rect(c,1,-32,7,3,'#c78365');
  oval(c,14,-1,1.9,2,HONEY);c.restore();
}
function inset(c,s,t){
  path(c,'M13 238H111L117 244V303H13Z','#11272a','#ac976e',1);
  text(c,W.wren+' · '+s.pupil.q+'%',20,250,8,HONEY,'left');
  const phase=(s.produced%1)*3,ix=Math.floor(phase);
  lantern(c,36,278,.205,{power:.35+.6*clamp(phase-1.4),wick:s.pupil.example.values[0],oil:s.pupil.example.values[1],t});
  apprentice(c,49,282,.20,ix,clamp((phase-ix)*1.7));
  for(let i=0;i<3;i++){
    const yy=261+i*11,a=60,l=46, target=s.pupil.example.target[i],value=s.pupil.example.values[i];
    rect(c,a,yy,l,1.3,'#627b6b');rect(c,a+l*target,yy-3,1,6,GOLD);
    oval(c,a+l*value*(i===ix?clamp((phase-ix)*1.7):1),yy,2,2,i===ix?HONEY:SEA);
  }
}
function mapScene(c,s,t){
  const street=s.stage==='street', end=s.stage==='end', watch=s.storm?.watch??0;
  const routeTime=t;
  if(street&&!s.trip)t=0;
  sea(c,t);coastLand(c);
  const grid=street ? SITES_XY.slice(0,3).flatMap((_,i)=>Array.from({length:4},(_,n)=>n<s.streetLights[i]?'cart':'out'))
    :end?s.result.grid:s.stage==='storm' && s.storm.phase==='plan'
      ? watchGrid(s,watch,{cart:null,cargo:null,boards:[0,0,0],fit:s.storm.fit}) : windows(s,Math.min(5,watch));
  if(street){
    const work=s.trip?.route ?? [];
    const dots=[[31,186],...work.map(i=>SITES_XY[i])];
    line(c,dots,'#e6bf72',1.5,[4,4]);
    const phase=s.trip?s.trip.elapsed/LEG:s.produced%1, f=dots.length>1?Math.min(dots.length-1-.001,phase*(dots.length-1)):0,j=Math.floor(f);
    const a=dots[j],b=dots[j+1]??a,x=a[0]+(b[0]-a[0])*(f-j),y=a[1]+(b[1]-a[1])*(f-j);
    rect(c,x-4,y-4,10,6,HONEY);oval(c,x-2,y+3,2,2,DARK,GOLD);oval(c,x+4,y+3,2,2,DARK,GOLD);
    if(street&&s.route.length){
      const pulse=1+Math.sin(routeTime*4);
      const points=[[31,186],...s.route.map(i=>SITES_XY[i])];
      line(c,points,'#a2ede14d',5+pulse*2);line(c,points,HONEY,2,[6,3]);
    }
  }
  for(let i=0;i<3;i++){
    const [x,y]=SITES_XY[i];landing(c,i,grid.slice(i*4,i*4+(street?3:4)),t,s.stage==='coast'&&!tended(s,i));
    if(s.stage==='storm' && s.storm.phase==='plan' && s.storm.boards[i]){
      text(c,W.boards(s.storm.boards[i]),x,y-52,12,HONEY);
    }
    if(street){text(c,s.streetLights[i]+'/3',x-23,y-36,13,HONEY);}
    if((s.stage==='storm' && s.storm.cart===i) || (street && s.route.includes(i)))oval(c,x,y-10,34,20,null,SEA,1.6);
  }
  if(!street){
    const angle=-.18+Math.sin(t*.48)*.13;
    c.save();c.translate(326,110);c.rotate(angle);
    path(c,'M0 -3L-150 -13L-162 2L0 2Z','#ffdf9424');c.restore();
    path(c,'M317 151l5 -34h8l6 34Z','#bac1a9','#536960');
    path(c,'M320 130l2 -5h9l1 6Z','#a76e53');
    rect(c,321,111,11,7,'#fff0b5');path(c,'M318 111l9 -7 8 7z','#554e41',GOLD);
    glow(c,326,114,19,'#ffd99270');
    for(let i=0;i<3;i++)boat(c,(s.ships>i?273:181)+i*20,225+i*9,s.ships>i?.58:.68,s.ships>i,t);
  }
  if(s.stage==='storm'){
    c.save();c.globalAlpha=.28;
    for(let i=0;i<35;i++){const x=(i*31+t*19)%430-25,y=(i*57+t*39)%400-30;line(c,[[x,y],[x-4,y+7]],'#cee6d6',.9);}c.restore();

  }
  if(!s.promotion)inset(c,s,t);
}
function closeup(c,s,t){
  sea(c,t);const ship=s.stage==='ship';
  if(ship){
    boat(c,207,161,2.85,s.ships>0,t);text(c,W.shipsCount(s.ships),176,199,13,HONEY,'center',true);
    const p=s.ships<3?pattern(s):[];
    if(p.length)path(c,'M120 214Q204 235 274 215',null,GOLD,1.5);
    for(let j=0;j<p.length;j++){
      const x=151+j*49;path(c,`M${x-16} 223h32v32l-16 8 -16 -8z`,'#234247','#b29f75');
      if(p[j])star(c,x,244,10,HONEY);else{oval(c,x,244,8,8,PAPER);oval(c,x+3,241,6,6,'#183132');}
      line(c,[[x-12,263],[x+12,263]],j<s.signal.length?GOLD:'#526c63',2);
    }
  }else{
    const i=s.focus,hand=s.tool==='hand';
    const previous=s.response==='retry'?s.feedback?.value:null;
    const adjust=hand?(s.hold?(i===2?instrument(s):s.hold.v):previous):null;
    const fit=adjust===null?0:clamp(1-Math.abs(adjust-repairMark[i])*3);
    const power=Math.max(exceptionLevel(s,i)/2,fit*.92);
    lantern(c,183,138,1.06,{power:Math.max(.04,power),t,lean:i===0&&!s.faults[i].hand?.9-fit*.8:0,oil:i===2?(adjust??(s.faults[i].hand?.8:.18)):.68,round:i});
    if(i===1){
      path(c,'M189 86l-7 17 6 8 -10 13 8 5 -5 13',null,'#e7e3bc',1.7);
      if(hand||s.faults[i].hand){
        const y=119+((adjust??s.faults[i].value??(hand?.12:repairMark[1]))-repairMark[1])*70;
        rect(c,161,y-3,45,6,brass(c,161,206));
        for(const x of [164,202])oval(c,x,y,1.4,1.4,DARK);
      }
    }
    if(i===0&&(hand||s.faults[i].hand)){
      const value=adjust??s.faults[i].value??(hand?.08:repairMark[0]);
      const angle=(value-.5)*Math.PI*5/6;
      c.save();c.translate(183,80);c.rotate(angle);
      path(c,'M-34 -4q28 -12 64 0l5 8q-32 -6 -67 1z',brass(c,-35,35),GOLD);
      line(c,[[0,0],[0,-29]],SEA,3);c.restore();
      if(hand){
        c.save();c.translate(183,80);const targetAngle=(repairMark[0]-.5)*Math.PI*5/6-Math.PI/2;
        c.beginPath();c.arc(0,0,32,targetAngle-.22,targetAngle+.22);c.strokeStyle=HONEY;c.lineWidth=5;c.stroke();
        c.rotate(targetAngle);line(c,[[25,0],[41,0]],HONEY,3);c.restore();
      }
    }
    if(i===0)for(let j=0;j<4;j++)path(c,`M${76+j*4} ${98+j*10}q35 -10 61 2`,null,'#c0d3bc80',1.2);
    if(s.tool==='hand'){
      if(i===1)line(c,[[153,119],[212,119]],HONEY,2,[4,3]);
      const value=adjust??s.faults[i].value??(i===2?0:.08);
      if(i===2)glassMark(c,1,repairMark[i],value,183,148,!!s.hold);
      gauge(c,s,t,{step:i===2?1:0,target:repairMark[i],value,label:W.fixName[i],repair:i});
    }
  }
  c.save();c.translate(1,-155);c.scale(.82,.82);inset(c,s,t);c.restore();
}
function promote(c,s,t,reduced){
  const p=reduced?1:clamp(s.promotion.elapsed/(PROMOTION*.8)),ease=p*p*(3-2*p);
  const x=13*ease,y=238*ease,w=360-256*ease,h=320-255*ease;
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x,y);c.scale(w/360,h/320);
  workroom(c,t);
  const phase=(s.promotion.elapsed*1.4)%3;
  apprentice(c,249,156,.94,Math.floor(phase),phase%1);
  lantern(c,171,142,1.04,{power:.35+.6*clamp(phase-1.4),wick:s.pupil.example.values[0],oil:s.pupil.example.values[1],t});
  c.restore();c.strokeStyle=GOLD;c.lineWidth=1.5;c.strokeRect(x,y,w,h);
}
export function paint(canvas,s,{time,plum=false,cover=false,feedback=null}){
  const w=canvas.clientWidth,h=canvas.clientHeight,box=frameBox(w,h);
  if(w<=0||h<=0)return box;
  const dpr=Math.min(2,globalThis.devicePixelRatio||1);
  const bw=Math.round(w*dpr),bh=Math.round(h*dpr);
  if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
  const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);
  c.fillStyle=plum?'#25222d':'#1c3438';c.fillRect(0,0,w,h);
  c.translate(box.x,box.y);c.scale(box.k,box.k);c.lineJoin='round';c.lineCap='round';
  const clock=s.stage==='street'&&!s.trip?0:time;
  sky(c,plum,clock);
  if(cover||['cover','bench','proof','print'].includes(s.stage))benchScene(c,s,time,cover||s.stage==='cover');
  else if(s.stage==='storm' && s.storm.phase==='craft'){
    workroom(c,time);
    const {step,target}=relightInfo(s),value=instrument(s);
    lantern(c,180,132,.92,{power:.12,t:time,wick:step===0?value:.4,oil:step===1?value:.3});
    glassMark(c,step,target,value,180,140,!!s.hold);
    gauge(c,s,time,{step,target,value,label:W.recipe[step]});
  }
  else if(['ship','detail'].includes(s.stage))closeup(c,s,time);
  else {
    mapScene(c,s,time);
    if(s.promotion)promote(c,s,time,time===0);
  }
  if(feedback&&feedback.life>0){
    c.globalAlpha=clamp(feedback.life*2);oval(c,feedback.x,feedback.y,6+(1-feedback.life)*10,6+(1-feedback.life)*10,null,HONEY,1.5);c.globalAlpha=1;
  }
  return box;
}
