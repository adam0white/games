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
export function balances(el,v,flow,motion,explain,read=[],omit) {
  if(!el.children.length)for(let i=0;i<6;i++){
    const b=document.createElement('button');markCoin(b,i);
    b.addEventListener('click',()=>explain(i));
    b.setAttribute('aria-label',W.coins[i]);b.style.setProperty('--slot',i+1);el.append(b);
  }
  const values=[v.echoes,v.applause,v.stars,v.bookings,v.apprentices,v.jobs.reduce((n,j)=>n+j.rehearsal.record,0)];
  const labels=[];
  values.forEach((n,i)=>{
    const b=el.children[i];
    if(i===omit || i && !n && !b.dataset.seen){b.hidden=true;return;}
    if(!b.dataset.seen && n>0)explain(i,true);
    b.dataset.seen='yes'; b.hidden=false;
    b.dataset.word=Array.isArray(read) && read.includes(i)?'':W.shortCoins[i];
    const value=short(n)+(i || !flow?'':'\n+'+W.rateLabel(v.perSecond)+'/s');
    if(b.textContent!==value)b.textContent=value;
    b.setAttribute('aria-label',W.coins[i]+' '+value);
    labels.push(W.coins[i]+' '+value);
  });
  el.setAttribute('aria-label',labels.join(', '));
}
export const prize={encore:1,tour:3,school:4,open:5};
// Equal rounded rates share a bar. Opening night keeps the props.
export function tradeBars(q) {
  const bars=new Map();
  const values=[q.before,q.after];
  if(q.target!=='open' && q.purchases?.length)values.push(q.sameProps);
  for(const [i,rate] of values.entries()){
    const text=W.chartRate(rate);
    if(!bars.has(text))bars.set(text,{rate,i,text,names:[]});
    bars.get(text).names.push(W.chart[i]);
  }
  return [...bars.values()].map(b=>({...b,label:W.sameRates(b.names)}));
}
export function trade(canvas,id,q,motion,schoolOpen) {
  const c=canvas.getContext('2d'),w=320;
  const stamp=[id,q?.before,q?.after,q?.sameProps,q?.wait??'-',q?.play,q?.purchases?.length,schoolOpen].join('/');
  if(canvas.dataset.stamp===stamp)return;
  canvas.dataset.stamp=stamp;
  canvas.height=q?360:166;
  c.setTransform(2,0,0,2,0,0);
  const art=document.createElement('canvas');
  function label(text,x,y,colour='#ffeac2',size=14,max=101){
    c.font='bold '+size+'px Arial';c.fillStyle=colour;c.textAlign='center';c.fillText(text,x,y,max);
  }
  const icons={echoes:0,applause:1,bookings:3,pupils:4,records:5};
  function icon(key,x){
    const n=icons[key==='class'?'pupils':key];
    if(n!=null){
      c.save();c.translate(x-15,27);c.scale(1.25,1.25);
      c.fillStyle=colours[n];c.fill(new Path2D(paths[n]),'evenodd');c.restore();
    }else if(key==='helpers')portrait(c,x,43,16,0,.9);
    else {
      paintSign(art,{props:'wicks',show:'open',takes:'reel'}[key]);
      c.drawImage(art,x-18,24,36,36);
    }
  }
  const lost=id==='open'?['show']:['echoes','props',...(id==='encore'?[]:['applause']),...(id==='school'?['bookings']:[])];
  const retained={encore:['applause'],tour:['bookings'],school:[schoolOpen?'pupils':'class'],open:['props','records']};
  const kept=['helpers','takes',...retained[id]];
  // Keep three positions even when nothing needs replacing. Point an
  // equal bar back at its twin so one figure carries the shared value.
  const values=q?[q.before,q.after,q.sameProps]:[];
  const bars=values.map((rate,i)=>{
    const text=W.chartRate(rate),same=values.slice(0,i).findLastIndex(n=>W.chartRate(n)===text);
    return {rate,label:W.chart[i],text:same<0?text:W.sameAs(same)};
  });
  const leftTitle=W.plot[0];
  canvas.setAttribute('aria-label',[
    leftTitle,...lost.map(k=>W.tradeKeys[k]),W.plot[1],...kept.map(k=>W.tradeKeys[k]),
    ...bars.map(b=>b.label+' '+b.text)
  ].join(' · '));
  function draw(u) {
    if(canvas.dataset.stamp!==stamp)return;
    c.clearRect(0,0,w,234);
    const split=lost.length===4?176:lost.length===1?84:lost.length===2?121:160;
    for(const [i,keys] of [lost,kept].entries()){
      const left=i?split:0,width=i?320-split:split;
      c.fillStyle=i?'#27504b':'#682937';c.fillRect(left+2,0,width-4,83);
      label(i?W.plot[1]:leftTitle,left+width/2,17,i?'#bfffee':'#ffd9ba');
      keys.forEach((key,j)=>{
        const x=left+width*(j+.5)/keys.length;
        icon(key,x);
        label(W.tradeKeys[key],x,75,'#fff2d6',13,width/keys.length-4);
      });
    }
    if(!q)return;
    const max=Math.max(...values,1e-10);
    for(const [i,bar] of bars.entries()) {
      const y=103+31*i;
      c.textAlign='left';c.font='bold 15px Arial';c.fillStyle='#fff2d6';
      c.fillText(bar.label,4,y,151);
      c.textAlign='right';c.fillText(bar.text,316,y,156);
      c.fillStyle='#633742';c.fillRect(4,y+5,312,6);
      c.fillStyle=['#ffda81','#ff937f','#87e5cf'][i];
      c.fillRect(4,y+5,312*bar.rate/max*u,6);
    }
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
