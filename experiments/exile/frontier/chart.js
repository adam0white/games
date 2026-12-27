// The chart and the chase camera share the terrain sampler. North is always up
// on the chart. Bearings on the world compass turn with the lens.
import { SITES_LIST, PLACES, LIMIT, PATHS, clamp, ground, bank, ramp, geography, distance, bearing } from './valley.js';
import { NEEDLE_ROUTE, NEEDLE_BELL } from './needle.js';
import { mulberry32 } from '../../kit/seed.js';
import { players } from './mechanics.js';
import { itinerary } from './roadbook.js';
import { carrierSpot } from './wayfarers.js';
import { caravanAt } from './economy.js';
const EDGE=195;
const SIZE=768;
const scale=SIZE/(2*EDGE),coord=n=>(n+EDGE)*scale;
let lastKey=-1,paper;
function tint(ctx,x,z,color,alpha){
  ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.fillRect(x,z,2,2);
}
function drawBase(seed){
  lastKey=seed;
  paper=document.createElement('canvas');paper.width=paper.height=SIZE;
  const ctx=paper.getContext('2d',{alpha:false}),rng=mulberry32(seed+7);
  ctx.fillStyle='#e6d2a0';ctx.fillRect(0,0,SIZE,SIZE);
  const cells=SIZE/2,prev=new Float32Array(cells);
  for(let j=0;j<cells;j++){
    let side=0;
    for(let i=0;i<cells;i++){
      const x=(2*i)/scale-EDGE,z=(2*j)/scale-EDGE,h=ground(x,z,seed),edge=bank(x,z,seed);
      const shade=clamp((side-h)*.21+(prev[i]-h)*.14,-.34,.34);
      const line=Math.floor(h/4.5)!==Math.floor(side/4.5)||Math.floor(h/4.5)!==Math.floor(prev[i]/4.5);
      if(Math.max(Math.abs(x),Math.abs(z))>LIMIT)tint(ctx,i*2,j*2,'#523d25',.24+rng()*.08);
      else if(edge<0)tint(ctx,i*2,j*2,edge<-.96?'#416b71':'#78a19b',.75+rng()*.15);
      else{
        tint(ctx,i*2,j*2,shade<0?'#795937':'#fff6ce',Math.abs(shade)+.03+.13*rng());
        if(line)tint(ctx,i*2,j*2,'#684626',.19);
      }
      side=h;prev[i]=h;
    }
  }
  ctx.globalAlpha=1;
  for(const n of geography(seed).nodes){
    if(n.kind!=='wood')continue;
    const x=coord(n.x),y=coord(n.z);
    ctx.fillStyle=n.z< -75?'#5967499a':'#738153a6';ctx.beginPath();
    ctx.moveTo(x-3,y+1);ctx.lineTo(x,y-6);ctx.lineTo(x+3,y+1);ctx.fill();ctx.fillRect(x-.7,y,1.4,3);
  }
  for(const path of PATHS){
    ctx.beginPath();for(const [i,p] of path.entries())ctx[i?'lineTo':'moveTo'](coord(p.x),coord(p.z));
    ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='#fff2c2ba';ctx.stroke();
    ctx.lineWidth=1.9;ctx.setLineDash([6,5]);ctx.strokeStyle='#835435a3';ctx.stroke();ctx.setLineDash([]);
  }
  ctx.strokeStyle='#624a2b90';ctx.lineWidth=2;ctx.strokeRect(12,12,SIZE-24,SIZE-24);
  ctx.strokeRect(18,18,SIZE-36,SIZE-36);
  ctx.textAlign='center';ctx.font='italic 24px Georgia';ctx.fillStyle='#594c329e';
  for(const [text,x,z] of [['Alder Valley',8,163],['Cinder hills',-115,-136],['Reed fens',116,128],['Darkwood',-129,94]]){
    ctx.fillText(text,coord(x),coord(z));
  }
  ctx.fillStyle='#624b33';ctx.font='bold 22px Georgia';ctx.fillText('N',SIZE-64,58);
  ctx.save();ctx.translate(SIZE-64,90);
  for(let i=0;i<4;i++){
    ctx.beginPath();ctx.moveTo(0,-24);ctx.lineTo(-5,0);ctx.lineTo(0,4);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.rotate(Math.PI/2);
  }
  ctx.restore();
}
const legends={camp:[-16,25],crossing:[-15,-16],summit:[0,-19],hollow:[0,-18],falls:[10,-20],fort:[0,33],woods:[0,30],mine:[0,31]};
function dot(ctx,q,r,c){
  ctx.fillStyle=c;ctx.beginPath();ctx.arc(coord(q.x),coord(q.z),r,0,Math.PI*2);ctx.fill();ctx.stroke();
}
export function atlas(canvas,w,p,mark,selected,choose){
  if(!canvas)return;
  if(lastKey!==w.seed||!paper)drawBase(w.seed);
  canvas.width=canvas.height=SIZE;
  const ctx=canvas.getContext('2d',{alpha:false});ctx.drawImage(paper,0,0);
  ctx.textAlign='center';ctx.lineJoin='round';
  ctx.strokeStyle=w.bellAt<0?'#815439':'#225250';ctx.lineWidth=3;ctx.beginPath();
  for(const q of NEEDLE_ROUTE)ctx.lineTo(coord(q.x),coord(q.z));
  ctx.stroke();dot(ctx,NEEDLE_BELL,5,'#efd989');
  const path=itinerary(w,p,selected||mark?.site);
  if(path){
    ctx.save();ctx.beginPath();
    for(const [i,q] of path.points.entries())ctx[i?'lineTo':'moveTo'](coord(q.x),coord(q.z));
    ctx.lineWidth=7;ctx.strokeStyle='#ffe8a4';ctx.stroke();
    ctx.lineWidth=4;ctx.strokeStyle=path.water?.swim?'#a13721':'#135976';
    ctx.setLineDash([11,5]);ctx.stroke();ctx.restore();
  }
  for(const q of SITES_LIST){
    const sel=selected===q.id,pin=q.id===mark?.site,seen=p.visited.includes(q.id);
    const [dx,dy]=legends[q.id]||[0,-18];
    const textX=clamp(coord(q.x)+dx,94,SIZE-94),textY=coord(q.z)+dy;
    ctx.lineWidth=2.3;ctx.strokeStyle='#46351f';
    if(sel||pin){
      ctx.strokeStyle=pin?'#8f3724':'#443722';ctx.lineWidth=3;
      dot(ctx,q,15,'#f7dc8ca8');
    }
    dot(ctx,q,7,seen?'#433c2e':'#f4da9d');
    ctx.font=(seen||sel?'bold ':'')+'21px Georgia, serif';ctx.fillStyle='#302819';
    ctx.lineWidth=5;ctx.strokeStyle='#f3dfa4bb';ctx.strokeText(q.name,textX,textY);ctx.fillText(q.name,textX,textY);
  }
  for(const c of w.carriers){
    const active=c.trade===mark?.carrier;
    const q=carrierSpot(w,c);
    ctx.save();ctx.translate(coord(q.x),coord(q.z));ctx.rotate(Math.PI/4);
    ctx.strokeStyle='#fff1c3';ctx.lineWidth=1.8;ctx.fillStyle=active?'#143e28':'#46733a';
    const r=active?7:4;
    ctx.fillRect(-r,-r,r*2,r*2);ctx.strokeRect(-r,-r,r*2,r*2);ctx.restore();
  }
  if(!w.caravan.arrived){
    ctx.strokeStyle='#e9d4a2';ctx.lineWidth=1.8;dot(ctx,caravanAt(w),6,'#823923');
  }
  for(const q of players(w)){
    ctx.save();ctx.translate(coord(q.x),coord(q.z));ctx.rotate(q.yaw);ctx.lineJoin='round';
    ctx.fillStyle=q.id===p.id?'#165263':'#8d341d';ctx.strokeStyle='#fff2c1';ctx.lineWidth=2.6;
    ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(-9,9);ctx.lineTo(0,5);ctx.lineTo(9,9);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.restore();
  }
  canvas.onclick=e=>{
    const b=canvas.getBoundingClientRect(),point={x:(e.clientX-b.left)*2*EDGE/b.width-EDGE,z:(e.clientY-b.top)*2*EDGE/b.height-EDGE};
    const score=q=>{
      const [dx,dy]=legends[q.id]||[0,-18];
      const name={x:q.x+dx/scale,z:q.z+(dy-7)/scale};
      return Math.min(distance(q,point),Math.hypot((point.x-name.x)*.36,point.z-name.z));
    };
    const match=[...SITES_LIST].sort((a,b)=>score(a)-score(b))[0];
    if(score(match)<16)choose(match.id);
  };
}
export function direction(from,to){
 const a=bearing(from,to)+2*Math.PI;
 return ['N','NE','E','SE','S','SW','W','NW'][Math.round(a*4/Math.PI)%8];
}
