import { compact } from './progress.js';
import { words as W } from './text.js';

// The counter and the hanging tags always quote a whole purchase.
export function offer(v, items) {
  const item = items.reduce((a,b)=>v.shop[a].price<=v.shop[b].price?a:b);
  const cost = Math.ceil(v.shop[item].price);
  return {item,cost,label:W.nextProp(W[item],compact(cost))};
}
export function tag(el,v,item,rows) {
  const {price,max,gain,liveGain}=v.shop[item];
  const n=v.gear[item]+1, missing=Math.max(0,Math.ceil(price-v.echoes));
  el.style.setProperty('--funded',360*Math.min(1,v.echoes/price)+'deg');
  el.dataset.ready=max?'yes':'';
  el.dataset.level=String(n-1);
  el.dataset.cost=String(Math.ceil(price));
  el.dataset.missing=String(missing);
  const label=W.tag(W[item],n,compact(Math.ceil(price)),Math.round(100*(rows?.[0].gain??gain)),Math.round(100*(rows?.[1].gain??liveGain)),compact(missing));
  el.setAttribute('aria-label',label);
  return label;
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
