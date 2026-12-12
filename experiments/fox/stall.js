import { compact } from './progress.js';
import { words as W } from './text.js';

// Full prices stay fixed. When a whole prop is out of reach, sell one
// part of it. All payments apply to this exact prop until the next bow.
export function offer(v, items) {
  const item = items.reduce((a,b)=>v.shop[a].price<=v.shop[b].price?a:b);
  const whole = Math.ceil(v.shop[item].price);
  const step = Math.max(1,Math.min(90,Math.floor(v.perSecond*30)));
  const split = v.kitchen && !v.shop[item].max && whole > step &&
    (v.gear.wicks>0 || v.encores>0);
  const cost = split ? step : whole;
  return {item, cost, whole, split,
    label:split ? W.payPart(W[item],compact(cost),compact(whole)) : W.nextProp(W[item],compact(cost))};
}

export function tag(el, v, item) {
  const {paid,price,max}=v.shop[item];
  el.style.setProperty('--funded',360*Math.min(1,(paid+v.echoes)/(price+paid))+'deg');
  el.dataset.ready=max?'yes':'';
  el.dataset.level=String(v.gear[item]);
  el.setAttribute('aria-label',W.buyLabel(W[item],Math.ceil(price)));
}

// Echoes travel between measured control centres. No timer owns a payment.
export function fly(canvas, source, target, now) {
  const a=source.getBoundingClientRect?.(), b=target.getBoundingClientRect?.();
  if(!a || !b) return;
  canvas.hidden=false;
  canvas.width=canvas.clientWidth; canvas.height=canvas.clientHeight;
  const c=canvas.getContext('2d');
  return tick=>{
    const u=Math.min(1,(tick-now)/46);
    c.clearRect(0,0,canvas.width,canvas.height);
    if(u>=1) {canvas.hidden=true;return false;}
    for(let j=6;j>=0;j--){
      const t=Math.max(0,u-j*.026);
      const x=(1-t)*(a.left+a.width/2)+t*(b.left+b.width/2)+Math.sin(t*Math.PI)*42;
      const y=(1-t)*(a.top+a.height/2)+t*(b.top+b.height/2);
      c.fillStyle=j?'#ffe289bf':'#fff9bc'; c.strokeStyle='#a24a18'; c.lineWidth=2;
      c.beginPath(); c.arc(x,y,j?7-j:11,0,Math.PI*2); c.fill(); if(!j)c.stroke();
    }
    return true;
  };
}
