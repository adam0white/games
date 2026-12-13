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
export function drawGrip(handle,stage,job,g,held,point) {
  const n=job.meta.number;
  if(![3,4,6,7,9].includes(n)) {
    if(handle.dataset.pad) delete handle.dataset.pad;
    return;
  }
  const mark=gripMark(job,g);
  const mode=mark?'ring':n===9 && g.phase==='turn'?'towns':'free';
  if(handle.dataset.pad!==mode)handle.dataset.pad=mode;
  const height=stage.clientHeight;
  const style=handle.style;
  const length=(id,value)=>{
    if(style.getPropertyValue?.(id)!==value)style.setProperty(id,value);
  };
  length('--height',(.275*height).toFixed(1)+'px');
  length('--base',(.035*height).toFixed(1)+'px');
  if(mark) {
    length('--aim-x',(100*mark.x).toFixed(2)+'%');
    length('--aim-y',(100*mark.y).toFixed(2)+'%');
  }
  const hand=held?point:mark??{x:.5,y:.5};
  length('--grip',(100*hand.x).toFixed(2)+'%');
  length('--depth',(100*hand.y).toFixed(2)+'%');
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
