import {css,data} from './profile.js';
// CSS stage coordinates. The horizontal axis stays one-to-one. A narrow
// vertical range leaves the projection clear, even at full reach.
export const pictureHeight = job => job===1?1:job===2?.88:job===5?.69:.65;
export function fingerY(job,y,aspect) {
  if(job===1)return .81;
  if(job===2 || job===8)return .9;
  if(job===5)return .84+(y-.72)*Math.min(1,aspect);
  return .69+.275*y;
}
// A faint ring on the lower control surface mirrors the visible point to
// grip. Keep timing, flick direction and the choice between towns upstairs.
export function gripMark(job,g) {
  switch(job.meta.number) {
    case 3:return g.initial;
    case 4:return g.lead;
    case 6:return g.phase==='end'?null:job.primary?.(g);
    case 7:return g.f && {x:g.f.x,y:g.f.y-g.f.depth};
    case 9:return g.phase==='turn'?null:g.resume?g.hand:g.phase==='ready'?g.head:g.light;
  }
}
const clip=y=>Math.max(0,Math.min(1,y));
export function touchPoint(job,x,y,start) {
  if(job===8)return {x,y:.78};
  if(job===2 || job===5)return {x,y};
  // Starting on the caption is legal. Use the middle of the travel
  // there, then follow deltas. Rebase at each edge on reversal.
  if(start.origin==null) start.origin=y<.69?y-.1375:.69;
  const u=clip((y-start.origin)/.275);
  start.origin=y-u*.275;
  return {x,y:u};
}

// The two-axis controls echo the geometry of the stage in the lower
// hand area. The ring marks a place, never the moment to lift or tap.
const padJobs=[3,4,6,7,9];
const centre={x:.5,y:.5};
export function drawGrip(handle,stage,job,g,held,point) {
  const n=job.meta.number;
  if(!padJobs.includes(n)) {
    if(handle.dataset.pad) delete handle.dataset.pad;
    return;
  }
  const mark=gripMark(job,g);
  const mode=mark?'ring':n===9 && g.phase==='turn'?'towns':'free';
  data(handle,'pad',mode);
  const height=stage.height??stage.clientHeight;
  css(handle,'--height',(.275*height).toFixed(1)+'px');
  css(handle,'--base',(.035*height).toFixed(1)+'px');
  if(mark) {
    css(handle,'--aim-x',(100*mark.x).toFixed(2)+'%');
    css(handle,'--aim-y',(100*mark.y).toFixed(2)+'%');
  }
  const hand=held?point:mark??centre;
  css(handle,'--grip',(100*hand.x).toFixed(2)+'%');
  css(handle,'--depth',(100*hand.y).toFixed(2)+'%');
}

// A button hint points in from a free edge. Bounds include the palm,
// stroke and the full six-pixel pulse. Text can wrap on either phone.
export function freeEdge(box,w,h,labels) {
  for(const size of [33,23])for(const f of [.5,.25,.75,.12,.88]){
    const x=box.left+box.width*f,y=box.top+box.height*f;
    for(const [a,b,dx,dy,angle] of [
      [x,box.top,0,-1,Math.PI],[x,box.top+box.height,0,1,0],
      [box.left,y,-1,0,Math.PI/2],[box.left+box.width,y,1,0,-Math.PI/2]
    ]){
      const depth=size*1.42+18,side=size+1;
      const left=a+(dx?Math.min(dx*depth,0):-side),right=a+(dx?Math.max(dx*depth,0):side);
      const top=b+(dy?Math.min(dy*depth,0):-side),bottom=b+(dy?Math.max(dy*depth,0):side);
      if(left<0 || right>w || top<0 || bottom>h)continue;
      if(!labels.some(r=>r.left<right && r.right>left && r.top<bottom && r.bottom>top))
        return {a,b,dx,dy,angle,size};
    }
  }
}
export function labelBoxes() {
  if(!document.createTreeWalker || !document.createRange)return [];
  const labels=[],range=document.createRange(),walker=document.createTreeWalker(document.body,4);
  for(let node=walker.nextNode();node;node=walker.nextNode()){
    if(!node.textContent.trim() || node.parentElement.closest('[hidden],dialog:not([open])'))continue;
    range.selectNodeContents(node);
    for(const r of range.getClientRects())if(r.width && r.height)labels.push(r);
  }
  return labels;
}

// A single coordinate system for the lower bar, regardless of the device
// firing the pointer event. A desktop press on the projected mark also works.
export function lessonPosition(n,p,b,radius){
  const w=b.width,h=b.height,rect=b.picture;
  const x=n===1?.54*w+(p.x-.5)*10*radius:p.x*w;
  const y=n===1?.81*h:n===5?p.y*h:n===8?
    (rect?.top??0)+(p.y??.78)*(rect?.height??h):fingerY(n,p.y,w/h)*h;
  return {x,y};
}
export function lessonInput(n,x,y,b,radius,grip){
  const w=b.width,h=b.height,rect=b.picture;
  const u=clip(x/w),v=clip(y/h);
  if(n===1)return {x:clip(.5+(x-.54*w)/radius/10),y:.5};
  if(n===2 || n===5)return {x:u,y:v};
  const projected=rect?.height?clip((y-rect.top)/rect.height):v;
  if(n===8)return {x:u,y:projected};
  grip.direct??=v<.675;
  return {x:u,y:grip.direct?projected:clip((v-.69)/.275)};
}
export function lessonMark(c,target,player,pulse,press,dots,b,n,ghost){
  c.save();
  c.translate(target.x,target.y);
  const ink='#321829',light='#ffedb3',mint='#91ffe2';
  function ring(x,y,r,fill,edge,width){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    if(fill){c.fillStyle=fill;c.fill();}
    c.lineWidth=width;c.strokeStyle=edge;c.stroke();
  }
  const dx=player?player.x-target.x:0,dy=player?player.y-target.y:0,len=Math.hypot(dx,dy);
  if(n===2 || n===3 || n===4){
    // This is the actual press surface on all devices, including mouse.
    c.fillStyle=ink;c.fillRect(dx-19,dy-7,38,14);
    c.fillStyle=light;c.fillRect(dx-17,dy-5,34,10);
    c.fillStyle='#a34430';c.fillRect(dx-15,dy-3,30,6);
  }
  if(n===3 || n===4 || n===7){
    c.beginPath();c.moveTo(0,-11);c.lineTo(11,0);c.lineTo(0,11);c.lineTo(-11,0);c.closePath();
    c.fillStyle=ink;c.fill();c.strokeStyle=mint;c.lineWidth=3;c.stroke();
  }
  if(!player){
    ring(0,0,22+3*pulse,'#ffefae30',ink,6);
    ring(0,0,22+3*pulse,null,light,3);
    if(ghost)ghost(c);
    else {
      const x=Math.max(47-target.x,Math.min(b.width-target.x-47,0));
      c.fillStyle=ink;c.fillRect(x-45,-54,90,23);
      c.font='bold 14px Arial';c.textAlign='center';c.textBaseline='middle';
      c.fillStyle=light;c.fillText(press,x,-42,86);
    }
  }else{
    ring(0,0,16,null,ink,6);ring(0,0,16,null,mint,3);
    if(len>12){
      c.save();c.rotate(Math.atan2(dy,dx));
      for(const [color,width] of [[ink,7],[light,3]]){
        c.beginPath();c.moveTo(len,0);c.lineTo(0,0);c.moveTo(8,-6);c.lineTo(0,0);c.lineTo(8,6);
        c.strokeStyle=color;c.lineWidth=width;c.lineJoin='round';c.stroke();
      }
      c.restore();
    }
    if(n!==3 && n!==4 || len>15)ring(dx,dy,7,light,ink,2);
  }
  c.restore();
  if(dots!=null){
    for(let i=0;i<3;i++)ring(b.width/2+(i-1)*26,b.height*.62,8,i<dots?mint:ink,light,2);
  }
}
