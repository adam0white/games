import {words as W} from './text.js';
import {short,paintSign,portrait} from './auditorium.js';

const colours=['#ffda81','#ff937f','#edb349','#87e5cf','#c09bff','#91ccff'];
const paths=[
  'M4 10Q4 4 10 4H14Q21 4 21 11Q21 18 14 18H11L5 22L6 17Q4 15 4 10ZM8 9H17V11H8ZM8 13H14V15H8Z',
  'M3 10L6 12L5 4L8 3L10 10L11 2H14L14 10L17 4L20 5L17 15Q16 22 11 22Q7 22 5 17Z',
  'M12 1L15 8L23 9L17 15L19 23L12 19L5 23L7 15L1 9L9 8Z',
  'M1 5H23V10Q18 12 23 14V19H1V14Q6 12 1 10ZM14 7V17H16V7Z',
  'M7 7a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M2 22Q2 13 12 13Q22 13 22 22Z',
  'M12 1A11 11 0 1 0 12 23A11 11 0 1 0 12 1M12 7A5 5 0 1 0 12 17A5 5 0 1 0 12 7'
];
const art=paths.map((path,i)=>'url("data:image/svg+xml,'+encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill-rule="evenodd" fill="'+colours[i]+'" stroke="#461f27" stroke-width=".9" d="'+path+'"/></svg>')+'")');
export const coinImage=i=>art[i];
export function markCoin(el,i) {
  delete el.dataset.multiple;
  if(Array.isArray(i)) {
    if(i.length>1){
      el.dataset.multiple=i.join('-');
      el.style.setProperty('--strip-width',19*i.length+'px');
      el.style.setProperty('--strip-art',i.map((k,p)=>art[k]+' '+p*19+'px center/19px 19px no-repeat').join(','));
    }
    i=i[0];
  }
  if(i==null){delete el.dataset.coin;return;}
  el.dataset.coin=i;
  el.style.setProperty('--coin',art[i]);
}
// Match nouns only. "Start" and "Record a telling" introduce no currency.
const names=[/\becho(?:es)?\b|\/s\b/i,/\bapplause\b/i,/\b(?:brass stars?|stars)\b|★/i,/\bbookings?\b/i,/\b(?:pupils?|apprentices?)\b/i,/\brecords?\b(?!\s+(?:a|an|your|the)\b)/i];
export const coinFor=text=>names.flatMap((re,i)=>re.test(text)?[i]:[]);
export function balances(el,v,flow,motion) {
  if(!el.children.length)for(let i=0;i<6;i++){
    const b=document.createElement('span');markCoin(b,i);b.style.setProperty('--slot',i+1);el.append(b);
  }
  const values=[v.echoes,v.applause,v.stars,v.bookings,v.apprentices,v.jobs.reduce((n,j)=>n+j.rehearsal.record,0)];
  const labels=[];
  values.forEach((n,i)=>{
    const b=el.children[i];
    if(i && !n && !b.dataset.seen){b.hidden=true;return;}
    if(!b.dataset.seen && motion==='full') b.animate?.([{transform:'translateY(30vh) scale(2)',opacity:0},{transform:'none',opacity:1}],{duration:700,easing:'ease-out'});
    b.dataset.seen='yes'; b.hidden=false;
    const value=short(n)+(i || !flow?'':'\n+'+(v.perSecond<1000?v.perSecond.toFixed(1):short(v.perSecond))+'/s');
    if(b.textContent!==value)b.textContent=value;
    labels.push(W.coins[i]+' '+value);
  });
  el.setAttribute('aria-label',labels.join(', '));
}
export const prize={encore:1,tour:3,school:4,open:5};
export function trade(canvas,id,q,motion) {
  const c=canvas.getContext('2d'),w=320;
  const stamp=[id,q?.before,q?.after,q?.rebuilt,q?.wait,q?.play].join('/');
  if(canvas.dataset.stamp===stamp)return;
  canvas.dataset.stamp=stamp;
  c.setTransform(2,0,0,2,0,0);
  function coin(i,x,y,r=24) {
    c.save();c.translate(x-r/2,y-r/2);c.scale(r/24,r/24);
    c.fillStyle=colours[i];c.fill(new Path2D(paths[i]),'evenodd');c.restore();
  }
  const prop=document.createElement('canvas');
  function label(text,x,y,colour='#ffeac2',size=14){
    c.font='bold '+size+'px Arial';c.fillStyle=colour;c.textAlign='center';c.fillText(text,x,y,101);
  }
  function draw(u) {
    if(canvas.dataset.stamp!==stamp)return;
    c.clearRect(0,0,w,234);
    label(W.plot[0],77,17,'#ffb394');label(W.plot[1],240,17,'#a7f0cd');
    c.save();c.translate(-13*u,0);c.globalAlpha=1-.49*u;
    if(id==='open') {paintSign(prop,'open');c.drawImage(prop,57,24,44,44);}
    else {
      c.fillStyle='#d16742';c.beginPath();c.arc(38,46,16,0,Math.PI*2);c.fill();
      c.fillRect(28,26,20,8);coin(0,38,47);
      for(const [i,key] of ['wicks','cloth','seats'].entries()){
        paintSign(prop,key);c.drawImage(prop,56+33*i,28,36,36);
      }
      if(id!=='encore')coin(1,78,70,19);
      if(id==='school')coin(3,100,70,19);
    }
    c.restore();c.save();c.globalAlpha=.6+.4*u;
    portrait(c,191,46,17,0,.9);paintSign(prop,'reel');c.drawImage(prop,205,28,36,36);
    coin(prize[id],255,46,26);
    // Two spectators, distinct from the pupil currency.
    for(const x of [283,298]){
      c.fillStyle=x===283?'#c87150':'#f5bf78';
      c.beginPath();c.arc(x,41,6,0,Math.PI*2);c.fill();
      c.beginPath();c.arc(x,55,8,Math.PI,Math.PI*2);c.fill();
      c.fillStyle='#3e1928';c.fillRect(x-4,39,2,2);c.fillRect(x+1,39,2,2);
    }
    c.restore();
    if(!q)return;
    const rates=[q.before,q.after,Math.max(q.rebuilt,q.after)],max=Math.max(...rates);
    for(const [i,rate] of rates.entries()) {
      const x=54+i*106, height=Math.max(2,65*rate/max);
      c.fillStyle=['#ffda81','#ff937f','#87e5cf'][i];c.fillRect(x-31,171-height,62,height);
      label(rate.toFixed(2)+'/s',x,164-height);label(W.plot[i+2],x,189);
    }
    label(W.plot[5],64,218);label(time(q.play),129,218,'#87e5cf');
    label(W.plot[6],204,218);label(time(q.wait),262,218,'#87e5cf');
  }
  draw(1);
  if(motion==='full' && canvas.getBoundingClientRect){
    let start;
    const frame=t=>{if(canvas.dataset.stamp!==stamp || !canvas.isConnected)return;
      start??=t;const u=Math.min(1,(t-start)/850);draw(u);if(u<1)requestAnimationFrame(frame);};
    requestAnimationFrame(frame);
  }
}
const time=n=>n==null?'>60 min':W.duration(n);
