import { plan } from './interior.js';
import { OFFSETS, hallAt } from './valley.js';
import { players, peaceful } from './mechanics.js';
import { markName, activeStations } from './vaults.js';

export function hallChart(canvas,w,p,goal,select){
  const site=hallAt(p.x),layout=plan(w.seed,site),active=activeStations(w,p,site),b=layout.bounds;
  const size=canvas.width=canvas.height=800,ctx=canvas.getContext('2d');
  const scale=(size-66)/Math.max(b.maxX-b.minX,b.maxZ-b.minZ);
  const originX=(b.maxX+b.minX)/2,originZ=(b.maxZ+b.minZ)/2;
  const X=x=>size/2+(x-originX)*scale,Z=z=>size/2+(z-originZ)*scale;
  const ink='#503c2b',paper='#e7d4a8',rust='#8c3929',lake='#1f5056';
  ctx.lineJoin=ctx.lineCap='round';
  ctx.fillStyle='#ad9069';ctx.fillRect(0,0,size,size);
  // Draw every outside contour first, then the adjoining floor. The map is
  // surveyed to scale, including bends that vary with a valley's seed.
  for(const edge of [4,0]){
    ctx.fillStyle=ctx.strokeStyle=edge?ink:paper;
    for(const a of layout.paths){
      ctx.lineWidth=scale*a.r*2+2*edge;
      ctx.beginPath();ctx.moveTo(X(a.x),Z(a.z));ctx.lineTo(X(a.x+a.dx),Z(a.z+a.dz));ctx.stroke();
    }
    for(const r of layout.rooms){
      ctx.beginPath();
      if(r.round)ctx.arc(X(r.x),Z(r.z),r.w*scale+edge,0,Math.PI*2);
      else ctx.roundRect(X(r.x-r.w)-edge,Z(r.z-r.d)-edge,r.w*2*scale+edge*2,r.d*2*scale+edge*2,13);
      ctx.fill();
    }
  }
  ctx.fillStyle='#977755';
  for(const s of layout.solids){
    ctx.beginPath();
    if(s.r)ctx.arc(X(s.x),Z(s.z),s.r*scale,0,Math.PI*2);
    else ctx.roundRect(X(s.x-s.w*.5),Z(s.z-s.d*.5),s.w*scale,s.d*scale,4);
    ctx.fill();
  }
  ctx.strokeStyle=rust;ctx.lineWidth=4;ctx.setLineDash([7,8]);ctx.beginPath();
  for(const q of goal.trail)ctx.lineTo(X(q.x),Z(q.z));
  ctx.stroke();ctx.setLineDash([]);
  ctx.textAlign='center';ctx.font='bold 24px Georgia,serif';
  ctx.fillStyle=ink;ctx.fillText('N',54,48);ctx.beginPath();ctx.moveTo(54,52);ctx.lineTo(46,78);
  ctx.lineTo(54,73);ctx.lineTo(62,78);ctx.fill();
  ctx.lineWidth=2;ctx.strokeStyle=ink;ctx.strokeRect(13,13,size-26,size-26);
  ctx.fillText(site==='inn'?'2 m':'10 m',size-98,size-50);
  const ruler=(site==='inn'?2:10)*scale;
  ctx.beginPath();ctx.moveTo(size-98-ruler/2,size-38);ctx.lineTo(size-98+ruler/2,size-38);ctx.stroke();
  const points=[...layout.stations.filter(s=>s.kind!=='enemy'||!peaceful(w)),{id:'exit',...layout.exit}];
  for(const q of points){
    const x=X(q.x),z=Z(q.z);
    ctx.lineWidth=2;ctx.fillStyle=active[q.id]?'#807454':q.kind==='enemy'?rust:lake;
    ctx.strokeStyle=paper;ctx.beginPath();ctx.arc(x,z,8.7,0,Math.PI*2);ctx.fill();ctx.stroke();
    const label=q.kind==='worker'&&active.empty?'Empty refuge':markName(q.id,site)+(active[q.id]?' ✓':'');
    const y=z+(q.id==='exit'||q.id==='switch3'?30:-15);
    ctx.lineWidth=7;ctx.strokeStyle=paper;ctx.strokeText(label,x,y);
    ctx.fillStyle=active[q.id]?'#6c624c':q.kind==='enemy'?rust:ink;ctx.fillText(label,x,y);
  }
  for(const q of players(w)){
    if(hallAt(q.x)!==site)continue;
    ctx.save();ctx.translate(X(q.x-OFFSETS[site]),Z(q.z));ctx.rotate(q.yaw);
    ctx.fillStyle=q.id===p.id?lake:rust;ctx.lineWidth=3;ctx.strokeStyle='#fff8d8';
    ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(-11,13);ctx.lineTo(0,8);ctx.lineTo(11,13);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  }
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*size/rect.width,z=(e.clientY-rect.top)*size/rect.height;
    const distance=q=>Math.hypot(x-X(q.x),z-Z(q.z));
    const closest=points.sort((a,b)=>distance(a)-distance(b))[0];
    if(distance(closest)<55)select(closest.id);
  };
}
