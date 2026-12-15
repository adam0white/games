import {css} from './profile.js';
// A pointer locks to its first axis. A vertical drag never turns a page.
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
export const stops=['stage','parts','school','manager'];
export function itinerary(v,limit=9){
  const row=limit>=2 && v.job>=2?stops.slice(0,2):[stops[0]];
  if(v.apprentices)row.push(stops[2]);
  if(v.auto.encore||v.auto.tour||v.auto.school)row.push(stops[3]);
  return row;
}
// A single adjacent screen needs just one arrow. Swipes wrap either way.
export function adjacent(row,id,dir,arrow=false){
  if(row.length<2)return;
  const i=row.indexOf(id)+dir;
  if(arrow && row.length===2 && !row[i])return;
  return row[(i+row.length)%row.length];
}
export function migratePosition(h,v,limit){
  const route=itinerary(v,limit);
  const n=[h.partsJob,h.previewPart,h.job,h.chosenPart,h.lastPart,2].find(n=>
    Number.isInteger(n)&&n>1&&n<=limit&&v.jobs[n-1]?.playable);
  h.partsJob=n??2;
  if(!route.includes(h.page))h.page=n && route.includes('parts') && (h.previewPart || h.job>1 || h.chosenPart>1)?'parts':'stage';
  if(h.screen==='house'){
    delete h.previewPart;
    if(h.page==='stage')h.job=1;
    if(h.page==='parts'){
      if(n>v.completed)h.previewPart=n;
      else h.job=n;
    }
  }
}
export function installTravel(el,enabled,move,reduced){
  let p,suppress=false;
  const cancel=()=>{p=null;el.style.transform='';};
  el.addEventListener('pointerdown',e=>{
    cancel();suppress=false;
    if(!enabled() || e.target.closest?.('select,input,[data-hold]') || window.visualViewport?.scale>1)return;
    p=beginSwipe(e,window.innerWidth||el.clientWidth);
  },true);
  el.addEventListener('pointermove',e=>{
    if(!p || p.id!==e.pointerId)return;
    if(!enabled())return cancel();
    const dx=moveSwipe(p,e);
    if(p.axis)suppress=true;
    if(dx && !p.captured){
      p.captured=true;
      if(el.isConnected && e.buttons)el.setPointerCapture(e.pointerId);
    }
    if(!reduced())el.style.transform=dx?'translateX('+dx*12+'%)':'';
  },true);
  el.addEventListener('pointerup',e=>{
    if(!p || p.id!==e.pointerId)return;
    const dir=finishSwipe(p,e);
    suppress=!!p.axis;
    cancel();
    if(enabled()&&dir)move(dir,'swipe');
  },true);
  el.addEventListener('click',e=>{if(suppress && e.detail){suppress=false;e.stopImmediatePropagation();}},true);
  el.addEventListener('pointercancel',cancel,true);
  for(const name of ['resize','blur'])addEventListener(name,cancel);
  return cancel;
}

// Work against the monotonic clock. Releasing early, scrolling away,
// losing capture, hiding or replacing a sheet must never spend anything.
export function holdToCommit(button,commit,tapHold,confirmLabel,assist=false,hintLabel){
  let active,started,armed=false,tapped=false,drain;
  const fill=n=>css(button,'--held',n+'turn');
  const message=line=>{
    if(line){
      button.dataset.confirm=line;
      button.setAttribute('aria-description',line);
    }else{
      delete button.dataset.confirm;
      button.removeAttribute('aria-description');
    }
  };
  const cancel=()=>{
    active=null;armed=tapped=false;drain=null;
    delete button.dataset.holding;
    fill(0);message();
  };
  // A second deliberate activation is equivalent to a completed hold.
  // No timeout. Leaving the control cancels either kind of confirmation.
  function confirm(){
    if(button.disabled || button.hidden || document.hidden)return cancel();
    if(armed){cancel();commit();return;}
    armed=true;
    message(confirmLabel);
  }
  const advance=()=>{
    if(active==null && !drain && !armed)return;
    if(document.hidden || button.disabled || button.hidden)return cancel();
    if(drain){
      const elapsed=performance.now()-drain.at;
      fill(drain.amount*Math.max(0,1-elapsed/300));
      if(elapsed>=1500){drain=null;message();}
    }
    if(active==null)return;
    const t=(performance.now()-started)/600;
    if(t>=1-1e-9){cancel();commit();return;}
    fill(Math.max(.1,t));
  };
  function begin(id){
    if(active!=null || button.disabled || button.hidden)return;
    if(id==='key')button.focus?.({preventScroll:true});
    drain=null;
    if(!armed)message();
    started=performance.now();active=id;
    if(button.dataset.target==='tour')button.dataset.holding='yes';
    if(id!=='key')button.setPointerCapture(id);
    advance();
  }
  button.addEventListener('pointerdown',e=>{if(e.isPrimary && e.button===0)begin(e.pointerId);});
  button.addEventListener('pointermove',e=>{
    if(active!==e.pointerId)return;
    const r=button.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cancel();
  });
  button.addEventListener('blur',cancel);
  for(const name of ['lostpointercapture','pointercancel'])
    button.addEventListener(name,e=>{if(active===e.pointerId)cancel();});

  button.addEventListener('pointerup',e=>{
    if(active!==e.pointerId)return;
    advance();
    if(active===null)return;
    active=null;
    delete button.dataset.holding;
    if(assist){cancel();commit();}
    else if(tapHold() || tapped || armed){fill(0);confirm();}
    else{
      tapped=true;
      const at=performance.now();
      drain={at,amount:Math.max(.16,(at-started)/600)};
      fill(drain.amount);message(hintLabel);
    }
  });
  button.addEventListener('click',e=>{
    if(e.detail!==0 || active!=null || button.disabled || button.hidden || document.hidden)return;
    if(assist)commit();else begin('key');
  });
  button.addEventListener('keydown',e=>{
    if([' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)begin('key');}
  });
  return {button,cancel,advance,begin,get busy(){return active!=null || armed;}};

}
