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
export function balances(el,v,flow,motion,explain,read=[]) {
  if(!el.children.length)for(let i=0;i<6;i++){
    const b=document.createElement('button');markCoin(b,i);
    b.addEventListener('click',()=>explain(i));
    b.setAttribute('aria-label',W.coins[i]);b.style.setProperty('--slot',i+1);el.append(b);
  }
  const values=[v.echoes,v.applause,v.stars,v.bookings,v.apprentices,v.jobs.reduce((n,j)=>n+j.rehearsal.record,0)];
  const labels=[];
  values.forEach((n,i)=>{
    const b=el.children[i];
    if(i && !n && !b.dataset.seen){b.hidden=true;return;}
    if(!b.dataset.seen && n>0)explain(i,true);
    b.dataset.seen='yes'; b.hidden=false;
    b.dataset.word=Array.isArray(read) && read.includes(i)?'':W.shortCoins[i];
    const value=short(n)+(i || !flow?'':'\n+'+(v.perSecond<1000?v.perSecond.toFixed(1):short(v.perSecond))+'/s');
    if(b.textContent!==value)b.textContent=value;
    b.setAttribute('aria-label',W.coins[i]+' '+value);
    labels.push(W.coins[i]+' '+value);
  });
  el.setAttribute('aria-label',labels.join(', '));
}
export const prize={encore:1,tour:3,school:4,open:5};
export function trade(canvas,id,q,motion) {
  const c=canvas.getContext('2d'),w=320;
  const stamp=[id,q?.before,q?.after,q?.sameProps,q?.wait,q?.play].join('/');
  if(canvas.dataset.stamp===stamp)return;
  canvas.dataset.stamp=stamp;
  canvas.height=q?468:196;
  c.setTransform(2,0,0,2,0,0);
  const art=document.createElement('canvas');
  function label(text,x,y,colour='#ffeac2',size=14,max=101){
    c.font='bold '+size+'px Arial';c.fillStyle=colour;c.textAlign='center';c.fillText(text,x,y,max);
  }
  const icons={echoes:0,applause:1,bookings:3,pupils:4,records:5};
  function icon(key,x){
    const n=icons[key];
    if(n!=null){
      c.save();c.translate(x-15,27);c.scale(1.25,1.25);
      c.fillStyle=colours[n];c.fill(new Path2D(paths[n]),'evenodd');c.restore();
    }else if(key==='helpers')portrait(c,x,43,16,0,.9);
    else {
      paintSign(art,{props:'wicks',points:'open',takes:'reel'}[key]);
      c.drawImage(art,x-18,24,36,36);
    }
  }
  const lost=id==='open'?['points']:['echoes','props',...(id==='encore'?[]:['applause']),...(id==='school'?['bookings']:[])];
  const kept=['helpers','takes',...(id==='open'?['props']:[])];
  function draw(u) {
    if(canvas.dataset.stamp!==stamp)return;
    c.clearRect(0,0,w,234);
    const split=lost.length===4?195:lost.length===1?84:160;
    for(const [i,keys] of [lost,kept].entries()){
      const left=i?split:0,width=i?320-split:split;
      c.fillStyle=i?'#27504b':'#682937';c.fillRect(left+2,0,width-4,83);
      label(W.plot[i],left+width/2,17,i?'#bfffee':'#ffd9ba');
      keys.forEach((key,j)=>{
        const x=left+width*(j+.5)/keys.length;
        icon(key,x);
        label(W.tradeKeys[key],x,75,'#fff2d6',13,width/keys.length-4);
      });
    }
    if(!q)return;
    const rates=[q.before,q.after,q.sameProps],max=Math.max(...rates,1e-10);
    for(const [i,rate] of rates.entries()) {
      const x=54+i*106,height=54*rate/max*u;
      c.fillStyle=['#ffda81','#ff937f','#87e5cf'][i];c.fillRect(x-31,164-height,62,height);
      label((rate>=10000?short(rate):rate.toFixed(2))+'/s',x,159-height);
      label(i===1 && rate>=rates[0]?W.chart[1]:W.plot[i+2],x,180);
    }
    label(W.afterProps,160,201,'#9de8d5',13,300);
    label(q.after>q.before?W.ahead:W.plot[5]+' '+time(q.play)+'   ·   '+W.plot[6]+' '+time(q.wait),160,225,'#ffeac2',14,310);
  }
  draw(1);
  if(motion==='full' && canvas.getBoundingClientRect && canvas.dataset.shown!==id) {
    canvas.dataset.shown=id;
    let start;
    const frame=t=>{if(canvas.dataset.stamp!==stamp || !canvas.isConnected)return;
      start??=t;const u=Math.min(1,(t-start)/340);draw(u);if(u<1)requestAnimationFrame(frame);};
    requestAnimationFrame(frame);
  }
}
const time=n=>n==null?W.overHour:W.duration(n);
