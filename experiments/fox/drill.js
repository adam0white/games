import {css,write} from './profile.js';
import { touchPoint } from './hands.js';
import { theatre,radius } from './jobs/moon/theatre.js';
import {keyFocus,ring} from '../kit/keys.js';
import {nudge} from './controls.js';
import { words as W } from './text.js';

export function practiceLoop(get,job,options,clip) {
  const host=get('loop'), canvas=get('passage');
  let held=null, touch, x0, point, started=false, renderer;
  const strokes=[];
  const stop=()=>{
    held=null;
    renderer?.dispose(); renderer=null;
    host.dataset.drill='';
    get('stopLoop').hidden=true;
    get('loopTitle').textContent=W.watchBit;
    canvas.width=480;canvas.height=260;
    clip.reset();
  };
  function begin(){
    host.dataset.drill='yes';
    get('stopLoop').hidden=false;
    get('stopLoop').textContent=W.closeBit;
    get('loopTitle').textContent=W.practising;
    started=false;strokes.length=0;
    point=null;
    css(host,'--played','0%');
    clip.reset();
    if(job.meta.number===1) {
      const paper=theatre(false);
      paper.init(canvas);
      renderer={...paper,draw:(g,t)=>paper.draw({g,reduced:options.motion==='reduced',leftHand:options.handed==='leftHand'},t)};
    }else renderer=job.mount(canvas,{...options,look:'a'});
    renderer.resize();
  }
  function input(e,kind){
    if(!renderer || e.target===get('stopLoop'))return;
    const n=job.meta.number;
    if(kind==='down'){
      if(held!==null || !e.isPrimary)return;
      if(!started || clip.frame>=300) {
        clip.reset();strokes.length=0;
        get('loopTitle').textContent=W.practising;
        css(host,'--played','0%');
      }
      held=e.pointerId;host.setPointerCapture(held);touch={};started=true;
      x0=e.clientX;touch.low=e.pointerType==='touch';
      touch.x=clip.input()?.x??.5;
    }
    if(e.pointerId!==held)return;
    const w=host.clientWidth,h=host.clientHeight;
    const pos=n===1?{x:touch.x+(e.clientX-x0)/radius(w,.72*h),y:.5}:
      touch.low?touchPoint(n,e.clientX/w,e.clientY/h,touch):{x:e.clientX/w,y:e.clientY/h};
    if(n===1)pos.x=touch.x+(pos.x-touch.x)/10;
    point={...pos,down:kind!=='up',aspect:w/h};
    if(kind!=='move')strokes.push(point);
    if(kind==='up')held=null;
  }
  // The five-second Wobble is an unscored player-controlled excerpt.
  // It has its own time and hand, independent of the next telling.
  function toggle(){
    if(!renderer || held!==null && held!=='key')return;
    if(!started || clip.frame>=300){
      clip.reset();strokes.length=0;point=null;started=true;
      get('loopTitle').textContent=W.practising;
      css(host,'--played','0%');
    }
    held=held===null?'key':null;
    const start=point??clip.input();
    point={x:start?.x??.5,y:start?.y??.5,down:held!==null,aspect:1};
    strokes.push(point);
  }
  function move(dir,fine,speed){
    if(held!=='key')return;
    point={...point,...nudge(job.meta.number,clip.view(),point,true,dir,fine,speed)};
  }
  function step(){
    if(!renderer) {
      if(clip.frame<300)clip.step();
    } else if(started && (held!==null || strokes.length) && clip.frame<300){
      clip.step(strokes.shift()??point);
      css(host,'--played',clip.frame/3+'%');
      if(clip.frame===300){
        if(held==='key')held=null;
        write(get('loopTitle'),'textContent',W.practised);
      }
    }
  }
  function draw(){
    const pose=clip.view();
    if(renderer) {
      renderer.draw(pose,clip.frame/60);
      if(keyFocus(canvas) || options.tapHold==='on'){
        const c=canvas.getContext('2d'),p=point??clip.input();
        c.save();c.resetTransform();
        ring(c,(p?.x??.5)*canvas.width,(p?.y??.5)*canvas.height,held===null?16:10);
        c.restore();
      }
      return;
    }
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    c.fillStyle='#ffc87e';c.fillRect(0,0,w,h);
    job.thumb(c,{x:0,y:0,w,h,lit:true},pose);
    c.fillStyle='#21685d';c.fillRect(0,h-7,w*clip.frame/300,7);
  }
  stop();
  return {input,step,draw,begin,stop,toggle,move,get latched(){return held==='key';}};
}
