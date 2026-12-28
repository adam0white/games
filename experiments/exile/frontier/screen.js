import { button,icon } from './icons.js';

// A display preference belongs to this tab. Exile never re-enters full
// screen, or re-locks orientation, without another press.
const embedded=()=>!globalThis.window||!!window.PORTAL;
const active=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
const standalone=()=>window.matchMedia?.('(display-mode: standalone)').matches||
  window.matchMedia?.('(display-mode: fullscreen)').matches||window.navigator?.standalone;
function api(){
  const root=document.documentElement;
  if(document.fullscreenEnabled&&root.requestFullscreen&&document.exitFullscreen){
    return {enter:()=>root.requestFullscreen(),exit:()=>document.exitFullscreen()};
  }
  if(document.webkitFullscreenEnabled&&root.webkitRequestFullscreen&&document.webkitExitFullscreen){
    return {enter:()=>root.webkitRequestFullscreen(),exit:()=>document.webkitExitFullscreen()};
  }
  return null;
}
let locked=false, pending=false, forFullScreen=false;
const label=()=>active()?'Exit full screen':'Full screen';
const facing=()=>window.screen?.orientation;
const hint='Rotate your phone.';

export function screenButton(touch=false,opening=false){
  if(embedded())return '';
  const full=api(),phone=touch||window.matchMedia?.('(pointer: coarse)').matches;
  if(!phone&&opening)return '';
  const rotate=phone&&facing()?.lock&&facing().unlock&&(full||active()||standalone());
  const screen=full?button('screen','<span>'+label()+'</span>',{icon:active()?'shrink':'expand',disabled:pending}):'';
  if(!phone)return screen;
  const turn=rotate?button('landscape','<span>Lock landscape</span>',{icon:'landscape',active:locked,disabled:pending}):'';
  // Only the title suggests rotating by hand on a phone without a lock.
  const tip=opening&&!rotate?'<small class="screenTip">'+icon('landscape',17)+'Rotate for landscape</small>':'';
  return screen||turn||tip?'<div class="displayMode">'+screen+turn+tip+'</div>':'';
}

function sync(){
  for(const b of document.querySelectorAll('button[data-do=screen]')){
    b.innerHTML=icon(active()?'shrink':'expand')+'<span>'+label()+'</span>';
    b.disabled=pending;
  }
  for(const b of document.querySelectorAll('button[data-do=landscape]')){
    b.setAttribute('aria-pressed',String(locked));
    b.disabled=pending;
  }
}

function release(){
  if(!locked)return;
  facing().unlock();
  locked=forFullScreen=false;
}

export function watchScreen(){
  function changed(){
    if(!active()&&forFullScreen){
      try{release();}catch{locked=forFullScreen=false;}
    }
    sync();
  }
  document.addEventListener('fullscreenchange',changed);
  document.addEventListener('webkitfullscreenchange',changed);
  window.addEventListener('pageshow',changed);
}

export async function toggleScreen(notify,landscape=false){
  if(pending||embedded())return;
  const full=api();
  pending=true;
  sync();
  try{
    if(!landscape){
      if(active()){
        // Exiting is still possible when a browser refuses unlock().
        try{release();}catch{}
        await full.exit();
      }else await full.enter();
    }else if(locked){
      release();
      notify('Auto-rotate follows your phone settings.');
    }else{
      // Most mobile browsers require a fullscreen document before lock().
      if(!active()&&!standalone()&&full){
        await full.enter();
        if(!active()&&!standalone())return;
      }
      const inFull=active();
      await facing().lock('landscape');
      locked=true;
      forFullScreen=inFull;
      if(inFull&&!active())release(); // the user left during the request
      if(locked)notify('Landscape locked. Tap again to unlock.');
    }
  }catch{
    notify(landscape?(locked?'Exit full screen to unlock.':'Can’t lock. '+hint):'Full screen unavailable.',2800);
  }finally{
    pending=false;
    sync();
  }
}
