// A pointer chooses its axis once. A long slow release after a fast start
// is a drag, not a flick. Measure only the final 110 ms of the motion.
export function beginSwipe(e,width) {
  if(!e.isPrimary || e.button!==0 || e.clientX<24 || e.clientX>width-24)return null;
  return {id:e.pointerId,x:e.clientX,y:e.clientY,width,dx:0,axis:'',trail:[[e.timeStamp,0]]};
}
export function moveSwipe(p,e) {
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(!p.axis && Math.max(Math.abs(dx),Math.abs(dy))>=10)
    p.axis=Math.abs(dx)>1.45*Math.abs(dy)?'x':'y';
  if(p.axis==='x' && Math.abs(dy)>=Math.max(20,Math.abs(dx)))p.axis='y';
  p.dx=dx;
  while(p.trail.length && e.timeStamp-p.trail[0][0]>110)p.trail.shift();
  p.trail.push([e.timeStamp,dx]);
  return p.axis==='x'?Math.max(-1,Math.min(1,dx/p.width)):0;
}
export function finishSwipe(p,e) {
  const fraction=moveSwipe(p,e);
  const [t,x]=p.trail[0], elapsed=e.timeStamp-t;
  const flick=Math.abs(p.dx)>=32 && elapsed>0 && (p.dx-x)*Math.sign(p.dx)>=.55*elapsed;
  return fraction && (Math.abs(fraction)>=.5 || flick)?-Math.sign(fraction):0;
}

export function itinerary(v,has,limit,W,rooms=false){
  const row=[];
  for(const j of v.jobs.slice(0,limit)){
    const i=j.job-1;
    const locked=!j.playable || !has(j.id) || i>v.completed || i>=v.job;
    const condition=locked?(j.job===7 && v.job>=7 && v.invitations<8?W.needInvites:
      j.job<=v.job?W.nextLesson:W.openingRule[i]??W.pupilsNeeded(j.school)):'';
    const clue=locked && !has(['','forecast','tourChoice','class'][i]) && i<4?W.firstLock[i]:condition;
    row.push({id:j.id,part:j.job,locked,name:locked?clue:W.stageNames[i]});
    if(locked)break;
    // The first tour follows Bird, school follows Bite, opening night
    // follows Lamp. A reset is never a prerequisite for a later visit.
    const stop=rooms && [null,'tour','school','open'][i];
    if(stop){
      const gate={tour:'tourChoice',school:'class',open:'open'}[stop];
      const pending=!has(gate) && !has(v.jobs[i+1]?.id);
      row.push({id:stop,reset:true,locked:pending,name:pending?W.resetLock[stop]:W[stop]});
    }
  }
  // The Moon-only comparison installs no later parts. A reset it has
  // already earned still belongs after the last installed part.
  if(rooms && limit<4){
    for(const [part,id,gate] of [[2,'tour','tourChoice'],[3,'school','class'],[4,'open','open']]){
      if(part>limit && has(gate))row.push({id,reset:true,locked:false,name:W[id]});
    }
  }
  return row;
}
export const adjacent=(row,index,direction)=>{
  const other=row[index+direction];
  return other && !other.locked?other:null;
};

// The film is the moving layer. Keep text and hit targets still throughout
// the drag. Paint one neighbouring frame, without running the other job.
export function installTravel({get,enabled,step,jump,paint,reduced,hold,screen}) {
  const film=get('stage'), next=get('neighbour'), root=get('theatre');
  let sliding, pointer, target, suppress=false, timer, animations=[];
  const cancel=()=>{
    clearTimeout(timer);
    for(const a of animations)a.cancel();
    animations=[];
    film.style.transform=film.style.opacity=next.style.transform=next.style.opacity='';
    if(sliding)sliding.style.transform=sliding.style.opacity='';
    sliding=null;
    next.hidden=true;
    delete root.dataset.moving;
    pointer=target=null;
  };
  const pose=(offset,incoming=false)=>reduced()?
    {opacity:String(incoming?Math.abs(offset):1-Math.abs(offset))}:
    {transform:'translateX('+((incoming?offset-Math.sign(offset):offset)*100)+'%)'};
  function slide(fraction) {
    const item=fraction && step(-Math.sign(fraction));
    if(!item){
      next.hidden=true;
      film.style.transform=film.style.opacity='';
      if(sliding)sliding.style.transform=sliding.style.opacity='';
      delete root.dataset.moving;
      target=null;
      return;
    }
    if(item.id!==target?.id)paint(item,next);
    target=item;
    root.dataset.moving=reduced()?'fade':'slide';
    next.hidden=false;
    Object.assign(film.style,pose(fraction));
    sliding=screen();
    if(sliding)Object.assign(sliding.style,pose(fraction));
    Object.assign(next.style,pose(fraction,true));
  }
  function settle(direction) {
    const item=direction && step(direction);
    const left=pointer?.axis==='x'?Math.max(-1,Math.min(1,pointer.dx/pointer.width)):0;
    const outgoing=item?step(0):target;
    cancel();
    if(item)jump(item,'swipe');
    if(!left || !film.animate || !outgoing)return;
    const offset=item?left+direction:left;
    const timing={duration:reduced()?120:185,easing:'ease-out'};
    // Finish the same two-frame slide or fade, including the departing
    // film. Committing the new control state never waits for animation.
    if(item)paint(outgoing,next);
    next.hidden=false;
    const away=item?left:left-Math.sign(left);
    const other=next.animate([pose(away),pose(Math.sign(away))],timing);
    other.onfinish=()=>{next.hidden=true;};
    animations.push(other);
    for(const surface of [film,screen()].filter(Boolean)){
      animations.push(surface.animate([pose(offset),pose(0)],timing));
    }
  }
  document.addEventListener('pointerdown',e=>{
    if(!e.isPrimary){if(pointer){suppress=true;cancel();}return;}
    suppress=false;
    const wallet=e.target.closest?.('#wallet');
    if(!enabled() || wallet && wallet.scrollWidth>wallet.clientWidth+1 ||
       e.target.closest?.('select,input') || window.visualViewport?.scale>1)return;
    cancel();
    pointer=beginSwipe(e,window.innerWidth||film.clientWidth);
    if(!pointer)return;
    const prop=e.target.closest?.('#props button');
    if(prop)timer=setTimeout(()=>{
      if(!pointer || pointer.axis || !enabled())return;
      suppress=true;
      cancel();
      hold(prop.id);
    },480);
  },true);
  document.addEventListener('pointermove',e=>{
    if(!pointer || e.pointerId!==pointer.id)return;
    if(!enabled())return cancel();
    const fraction=moveSwipe(pointer,e);
    if(!pointer.axis)return;
    clearTimeout(timer);
    suppress=true;
    if(pointer.axis==='x' && !pointer.captured){
      pointer.captured=true;
      if(root.isConnected && e.buttons)root.setPointerCapture(e.pointerId);
    }
    slide(fraction);
  },true);
  document.addEventListener('pointerup',e=>{
    if(!pointer || pointer.id!==e.pointerId)return;
    if(!enabled())return cancel();
    const direction=finishSwipe(pointer,e);
    if(pointer.axis)suppress=true;
    settle(direction);
  },true);
  document.addEventListener('pointercancel',cancel,true);
  document.addEventListener('click',e=>{
    if(!suppress || !e.detail)return;
    suppress=false;
    e.stopImmediatePropagation();
  },true);
  addEventListener('blur',cancel);
  addEventListener('resize',cancel);
  return cancel;
}
