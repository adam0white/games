// Field lessons use the active renderer without replacing the household,
// title or guide. Only return focus if the same menu is still open.
export function practiceScreen(control,name){
  const scene=document.getElementById('scene'),oldInert=scene.inert,oldFocus=document.activeElement;
  const restoreCamera=control.borrow();
  const hidden=['opening','hud','veil','panel','alert'].map(id=>document.getElementById(id)).filter(el=>!el.hidden);
  hidden.forEach(el=>el.hidden=true);
  const host=document.createElement('div');
  host.id='ride';host.setAttribute('role','region');host.setAttribute('aria-label',name);
  function restore(done,leave){
    restoreCamera();
    host.remove();hidden.forEach(el=>el.hidden=false);scene.inert=oldInert;
    leave(done);
    if(!done&&oldFocus?.isConnected)oldFocus.focus({preventScroll:true});
  }
  return {scene,host,restore};
}
