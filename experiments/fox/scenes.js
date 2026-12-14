import {perf,css,write,data} from './profile.js';
// Three paper panels, five seconds each. Replay uses a separate clock.
// The 480 by 320 safe area also fits a portrait phone.
import { words as W } from './text.js';
export const panelTicks=300;
export const sceneLength=3*panelTicks;
let paint, loading;
export function warmArt(){
  return loading ??= import('./scene-art.js').then(m=>paint=m.paintScene).catch(()=>{
    // A missing optional painting must not block the story or the Skip control.
    loading=null;
  });
}
export function theatre(get,audio,reduced,done){
  const screen=get('scene'), canvas=get('sceneArt'), button=get('sceneSkip');
  let id,age=0,repeat,panels;
  function draw(){
    const panel=Math.min(2,Math.floor(age/panelTicks));
    const lines=panels??W.chapters[id];
    if (!age || age%panelTicks===0) {
      data(screen,'panel',panel);
      if (!age) write(get('sceneName'),'textContent',lines[0]);
      write(get('sceneLine'),'textContent',lines[panel+1]);
      if (!age || panel===2) write(button,'textContent',panel===2?W.continueScene:W.skipScene);
    }
    if (!age || age===180) {
      write(button,'hidden',age<180);write(button,'disabled',age<180);
    }
    css(get('sceneBar'),'--fill',(age/sceneLength*100)+'%');
    perf?.paint();paint?.(canvas,id,age,reduced());perf?.painted();
  }
  function finish(){
    if(!screen.open)return;
    screen.close();screen.hidden=true;
    done(id,repeat);
  }
  button.addEventListener('click',()=>{if(age>=180)finish();});
  screen.addEventListener('cancel',e=>{e.preventDefault();finish();});
  return {
    finish,
    start(key,replay=false,lines){
      if(screen.open)return;
      panels=lines?[W.frame.opening,...lines]:null;
      id=screen.dataset.chapter=key;age=0;repeat=replay;
      screen.hidden=false;screen.showModal();
      audio.paper();draw();
      if(!paint)warmArt().then(()=>{
        if(screen.open && id===key && !document.hidden)paint?.(canvas,id,age,reduced());
      });
    },
    step(){
      if(++age>=sceneLength)return finish();
      if(age%panelTicks===0)audio.note(age/panelTicks);
      if(age%4===0 && (!reduced()||age%panelTicks===0||age===180))draw();
    }
  };
}
