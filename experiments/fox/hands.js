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
