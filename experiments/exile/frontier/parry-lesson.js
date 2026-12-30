import { button, icon, key } from './icons.js';
import { practiceScreen } from './practice-screen.js';
import { sparring } from './sparring.js';
import { attackCue } from './wayfinding.js';
import { warning } from './defence.js';
import { HZ } from './mechanics.js';

function callout(r,touch){
  switch(r.stage){
    case 'face':return touch?'Tap Foe to face the raider.':'Press Tab to face the raider.';
    case 'ready':return r.live?'Wait for the swing.':'Watch the captain’s sword.';
    case 'watch':return 'Wait…';
    case 'guard':return touch?'Hold Guard':'Hold K to guard';
    case 'blocked':return touch?'Blocked. Release Guard.':'Blocked. Release K.';
    case 'reply':return touch?'Blocked. Tap Strike.':'Blocked. Press J to strike.';
    case 'counter':return r.live?'Strike now':'Parried. Strike back.';
    case 'strike':return r.firstBlock?'Strike':'Counterattack';
    case 'hit':return touch?'Hit. Hold Guard as the blade falls.':'Hit. Hold K as the blade falls.';
    case 'block':return 'Blocked one. Guard later to stop both.';
    case 'late':return 'Parried. Strike within one second.';
    case 'landed':return (r.firstBlock?'Strike':'Counter')+' landed · '+Math.round(r.foe.max-r.foe.health)+' damage';
  }
}

export function firstParry(app,{audio,prepare,leave,firstBlock}){
  const difficulty=firstBlock?app.title.difficulty:'road';
  let r=sparring(false,app.p.look,{firstBlock,difficulty});
  const {scene,host,restore}=practiceScreen(app.control,'Guard and strike');
  const option=(value,label,glyph,css)=>button('ride',label,{value,icon:glyph,css});
  const move=(value,name,glyph,k,css)=>option(value,(app.touch?'':key(k))+name,glyph,css);
  host.className='sparring';scene.inert=true;
  host.innerHTML='<div class="sparTop">'+option('exit','Back','back')+
    '<div class="sparMeter"></div><div class="sparThreat"></div></div>'+
    '<div class="sparBase"><div class="sparHint" role="status" aria-atomic="true"></div>'+
    '<div class="sparFace">'+move('face','Foe','target','Tab','mainBtn')+'</div>'+
    '<div class="sparMoves">'+move('block','Guard','shield','K')+move('strike','Strike','sword','J')+'</div>'+
    '<div class="sparEnd" hidden></div></div>';
  document.body.append(host);
  const by=s=>host.querySelector(s);
  const moves=by('.sparMoves'),result=by('.sparEnd'),hint=by('.sparHint'),meter=by('.sparMeter'),alert=by('.sparThreat');
  const face=by('[data-value=face]'),block=by('[data-value=block]'),strike=by('[data-value=strike]');
  const held=new Set(),early=new Set(),events=new AbortController(),opts={signal:events.signal};
  let closed=false,bank=0,stamp='',threat='',paused=false;
  // On a short press the clock stops before the next input tick. Lower
  // the visible shield and clear the guard indicator together.
  const traveller=()=>!r.live&&r.stage==='guard'&&r.p.block&&!held.size?{...r.p,block:false}:r.p;
  function paint(p=traveller()){
    const {w,stage,live}=r;
    const cue=warning(w,p);
    const next=!r.finished&&cue?attackCue(cue,w.tick,p.yaw,true):'';
    if(threat!==next){alert.innerHTML=next;threat=next;}
    const pressed=held.size>0&&!!p.block&&!r.finished&&stage!=='counter'&&stage!=='strike';
    const state=stage+'|'+live+'|'+pressed+'|'+!!early.size+'|'+paused;
    if(stamp===state)return;
    const changed=host.dataset.stage!==stage;
    stamp=state;host.dataset.stage=stage;
    const label=paused?'Paused':early.size?(app.touch?'Release Guard':'Release K'):callout(r,app.touch);
    if(hint.textContent!==label)hint.textContent=label;
    const pace=r.firstBlock?'At your pace':live?'Full speed':'Slow practice',health=Math.round(p.health);
    meter.innerHTML='<b>'+pace+'</b><span role="img" aria-label="Health '+health+'">'+icon('health',16)+' '+health+'</span>';
    const guard=stage==='guard',counter=stage==='counter',reply=stage==='reply';
    const active=document.activeElement;
    face.parentElement.hidden=stage!=='face';
    moves.hidden=r.finished||stage==='face';result.hidden=!r.finished;
    block.disabled=counter||reply||stage==='face'||stage==='strike'||r.finished;
    block.setAttribute('aria-pressed',String(pressed));
    strike.disabled=!counter&&!reply;
    block.classList.toggle('mainBtn',guard&&!early.size);
    strike.classList.toggle('mainBtn',counter||reply);
    if(guard&&active===face)block.focus({preventScroll:true});
    if(reply&&active===block)strike.focus({preventScroll:true});
    if(changed&&r.finished)audio.cue(stage==='landed'?'idea':stage==='block'?'block':'hit');
    if(changed&&stage==='blocked')audio.cue('block');
    if(changed&&counter)audio.cue('parry');
  }
  function start(){
    audio.reset();prepare(r.w);
    held.clear();early.clear();bank=0;stamp='';paused=false;
    result.innerHTML=r.firstBlock?
      option('parry','Try a parry','sword','mainBtn')+option('again','Block again','shield'):
      option('live',r.live?'Retry':'Full speed','sword','mainBtn')+option('again','Slow practice','shield');
    paint();
    (r.firstBlock?face:by('[data-value=exit]')).focus({preventScroll:true});
  }
  function close(){
    if(closed)return;
    closed=true;events.abort();held.clear();audio.reset();restore(false,leave);
  }
  function guard(id){
    if(closed||block.disabled||r.stage==='blocked'||held.has(id))return;
    if(!r.live&&r.stage!=='guard'){
      if(id!=='click')early.add(id);
    }else if(!early.size)held.add(id);
    paint();
  }
  function choose(v,e){
    if(closed)return;
    if(v==='exit')return close();
    if(v==='face')r.face();
    if(v==='strike'&&r.strike())audio.cue('swing');
    // Keyboard activation of the focused button has no pointerup.
    if(v==='block'&&!e?.detail)guard('click');
    if(['live','again','parry'].includes(v)&&r.finished){
      r=sparring(v==='live',app.p.look,{firstBlock:v==='again'&&r.firstBlock,difficulty});return start();
    }
    paint();
  }
  function press(e){
    if(e.repeat)return;
    if(e.code==='Escape')close();
    if(e.code==='Tab'&&!e.shiftKey&&e.target===face){
      e.preventDefault();choose('face');
    }
    if(e.code==='KeyK')guard('K');
    if(e.code==='KeyJ')choose('strike');
  }
  // Preserve the same hold on the shield for touch, mouse and keyboard.
  // Never forward a lesson click to the suspended game underneath.
  host.addEventListener('contextmenu',e=>e.preventDefault(),opts);
  // The result replaces Guard in the same spot. Some touch browsers
  // send the click to Retry even when both pointer events hit Guard.
  let pressed;
  host.addEventListener('click',e=>{
    if(e.detail&&pressed!==e.target.closest('button')){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },{...opts,capture:true});
  host.addEventListener('pointerdown',e=>{
    pressed=e.target.closest('button');
    if(e.button===2||block.contains(e.target)){
      e.preventDefault();guard(e.pointerId);
    }else if(e.button===0&&e.pointerType==='mouse'&&!e.target.closest('button'))choose('strike');
  },opts);
  const release=id=>{
    held.delete(id);early.delete(id);
    if(r.stage==='blocked'&&!held.size){r.step(false);paint();}
  };
  for(const type of ['pointercancel','pointerup'])window.addEventListener(type,e=>release(e.pointerId),opts);
  window.addEventListener('keyup',e=>{if(e.code==='KeyK')release('K');},opts);
  window.addEventListener('blur',()=>{held.clear();early.clear();paused=true;paint();},opts);
  window.addEventListener('focus',()=>{paused=false;paint();},opts);
  function frame(now,dt,options){
    if(document.hidden||paused)return;
    const {w,p}=r;
    bank+=Math.min(.15,dt)*HZ*(r.live||r.stage==='strike'?1:.67);
    while(bank>=1){bank--;r.step(held.size>0);}
    paint();
    if(r.stage==='blocked'&&held.has('click'))release('click');
    const waiting=r.waiting(held.size>0);
    if(!waiting)audio.stepWorld(w,p,dt,now,0);
    app.view.frame(w,traveller(),{...options,dt,practice:true,mode:'follow',yaw:p.yaw,pitch:.21,zoom:1,paused:waiting,
      locked:r.stage!=='face'&&r.foe.id});
  }
  start();
  return {frame,key:press,choose,close,enabled:false,get world(){return r.w;}};
}
