import {perf,css,write,data} from './profile.js';
// Animate each paper panel once. Only a press turns the page.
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
  const screen=get('scene'), canvas=get('sceneArt'), button=get('sceneContinue'),skip=get('sceneSkip');
  let id,age=0,repeat,panels;
  function draw(){
    const panel=Math.min(2,Math.floor(age/panelTicks));
    const lines=panels??W.chapters[id];
    if (!age || age%panelTicks===0) {
      data(screen,'panel',panel);
      if (!age) write(get('sceneName'),'textContent',lines[0]);
      write(get('sceneLine'),'textContent',lines[panel+1]);
    }
    css(get('sceneBar'),'--fill',((panel+1)*100/3)+'%');
    perf?.paint();paint?.(canvas,id,age,reduced());perf?.painted();
  }
  function finish(){
    if(!screen.open)return;
    screen.close();screen.hidden=true;
    done(id,repeat);
  }
  skip.addEventListener('click',finish);
  button.addEventListener('click',()=>{
    if(!screen.open)return;
    const next=Math.floor(age/panelTicks)+1;
    if(next===3)return finish();
    age=next*panelTicks;
    audio.note(next);draw();
  });
  screen.addEventListener('cancel',e=>{e.preventDefault();finish();});
  return {
    finish,
    start(key,replay=false,lines){
      if(screen.open)return;
      panels=lines?[W.frame.opening,...lines]:null;
      id=screen.dataset.chapter=key;age=0;repeat=replay;
      write(button,'textContent',W.continueScene);
      write(skip,'textContent',W.skip);
      button.hidden=skip.hidden=false;button.disabled=skip.disabled=false;
      screen.hidden=false;
      draw();screen.showModal();button.focus?.({preventScroll:true});
      audio.paper();
      if(!paint)warmArt().then(()=>{
        if(screen.open && id===key && !document.hidden)paint?.(canvas,id,age,reduced());
      });
    },
    step(){
      if(!screen.open || reduced() || age%panelTicks===panelTicks-1)return;
      age++;
      if(age%4===0)draw();
    }
  };
}
