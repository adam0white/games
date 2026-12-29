import { button, icon, key } from './icons.js';
import { practiceScreen } from './practice-screen.js';
import { sparring } from './sparring.js';
import { attackCue } from './wayfinding.js';
import { warning } from './defence.js';
import { HZ } from './mechanics.js';

function callout(r,touch){
  switch(r.stage){
    case 'ready':return r.live?'Wait for the swing.':'Watch the captain’s sword.';
    case 'watch':return 'Wait…';
    case 'guard':return touch?'Hold Guard':'Hold K to guard';
    case 'counter':return r.live?'Strike now':'Parried. Strike back.';
    case 'strike':return 'Counterattack';
    case 'hit':return touch?'Hit. Hold Guard as the blade falls.':'Hit. Hold K as the blade falls.';
    case 'block':return 'Blocked one. Guard later to stop both.';
    case 'late':return 'Parried. Strike within one second.';
    case 'landed':return 'Counter landed · '+Math.round(r.foe.max-r.foe.health)+' damage';
  }
}

export function firstParry(app,{audio,prepare,leave}){
  let r=sparring(false,app.p.look);
  const {scene,host,restore}=practiceScreen(app.control,'Guard and strike');
  const option=(value,label,glyph,css)=>button('ride',label,{value,icon:glyph,css});
  const move=(value,name,glyph,k)=>option(value,(app.touch?'':key(k))+name,glyph);
  host.className='sparring';scene.inert=true;
  host.innerHTML='<div class="sparTop">'+option('exit','Back','back')+
    '<div class="sparMeter"></div><div class="sparThreat"></div></div>'+
    '<div class="sparBase"><div class="sparHint" role="status" aria-atomic="true"></div>'+
    '<div class="sparMoves">'+move('block','Guard','shield','K')+move('strike','Strike','sword','J')+'</div>'+
    '<div class="sparEnd" hidden>'+option('live','Full speed','sword','mainBtn')+option('again','Slow practice','shield')+'</div></div>';
  document.body.append(host);
  const by=s=>host.querySelector(s);
  const moves=by('.sparMoves'),result=by('.sparEnd'),hint=by('.sparHint'),meter=by('.sparMeter'),alert=by('.sparThreat');
  const block=by('[data-value=block]'),strike=by('[data-value=strike]');
  const held=new Set(),early=new Set(),events=new AbortController(),opts={signal:events.signal};
  let closed=false,bank=0,stamp='',threat='',paused=false;
  function paint(){
    const {p,w,stage,live}=r;
    const cue=warning(w,!live&&stage==='guard'&&!held.size?{...p,block:false}:p);
    const next=!r.finished&&cue?attackCue(cue,w.tick,p.yaw,true):'';
    if(threat!==next){alert.innerHTML=next;threat=next;}
    const pressed=held.size>0&&!!p.block&&!r.finished&&stage!=='counter'&&stage!=='strike';
    const state=stage+'|'+live+'|'+pressed+'|'+!!early.size+'|'+paused;
    if(stamp===state)return;
    const changed=host.dataset.stage!==stage;
    stamp=state;host.dataset.stage=stage;
    const label=paused?'Paused':early.size?(app.touch?'Release Guard':'Release K'):callout(r,app.touch);
    if(hint.textContent!==label)hint.textContent=label;
    meter.innerHTML='<b>'+(live?'Full speed':'Slow practice')+'</b><span>'+icon('health',16)+' '+Math.round(p.health)+'</span>';
    const guard=stage==='guard',counter=stage==='counter';
    moves.hidden=r.finished;result.hidden=!r.finished;
    block.disabled=counter||stage==='strike'||r.finished;
    block.setAttribute('aria-pressed',String(pressed));
    strike.disabled=!counter;
    block.classList.toggle('mainBtn',guard&&!early.size);
    strike.classList.toggle('mainBtn',counter);
    result.firstElementChild.lastChild.textContent=live?'Retry':'Full speed';
    if(changed&&r.finished)audio.cue(stage==='landed'?'idea':stage==='block'?'block':'hit');
    if(changed&&counter)audio.cue('parry');
  }
  function start(){
    audio.reset();prepare(r.w);
    held.clear();early.clear();bank=0;stamp='';paused=false;
    by('[data-value=exit]').focus({preventScroll:true});
    paint();
  }
  function close(){
    if(closed)return;
    closed=true;events.abort();held.clear();audio.reset();restore(false,leave);
  }
  function guard(id){
    if(closed||block.disabled||held.has(id))return;
    if(!r.live&&r.stage!=='guard'){
      if(id!=='click')early.add(id);
    }else if(!early.size)held.add(id);
    paint();
  }
  function choose(v,e){
    if(closed)return;
    if(v==='exit')return close();
    if(v==='strike'&&r.strike())audio.cue('swing');
    // Keyboard activation of the focused button has no pointerup.
    if(v==='block'&&!e?.detail)guard('click');
    if((v==='live'||v==='again')&&r.finished){
      r=sparring(v==='live',app.p.look);return start();
    }
    paint();
  }
  function press(e){
    if(e.repeat)return;
    if(e.code==='Escape')close();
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
  const release=id=>{held.delete(id);early.delete(id);};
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
    const waiting=r.finished||!r.live&&(r.stage==='counter'||r.stage==='guard'&&!held.size);
    if(!waiting)audio.stepWorld(w,p,dt,now,0);
    app.view.frame(w,p,{...options,dt,practice:true,mode:'follow',yaw:0,pitch:.21,zoom:1,paused:waiting});
  }
  start();
  return {frame,key:press,choose,close,enabled:false,get world(){return r.w;}};
}
