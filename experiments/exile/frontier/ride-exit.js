// The next press can land on a different surface after the tutorial closes.
// The canvas starts a strike on pointerdown/up. Menus act on click.
// Match the tutorial's repeat window without delaying keys or other targets.
export function guardRideExit(click){
  if(!click?.detail)return;
  const {clientX,clientY,timeStamp}=click;
  const guard=new AbortController();
  function repeat(e){
    if(e.button!==0||e.type==='click'&&!e.detail)return;
    if(e.timeStamp-timeStamp>=320||Math.hypot(e.clientX-clientX,e.clientY-clientY)>=18)return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  for(const type of ['pointerdown','click'])
    window.addEventListener(type,repeat,{capture:true,signal:guard.signal});
  setTimeout(()=>guard.abort(),320);
}
