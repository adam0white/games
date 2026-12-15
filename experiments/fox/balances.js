import {words as W,plural} from './text.js';
import {short,paintSign} from './auditorium.js';
import {markCoin,symbol} from './icons.js';
export {markCoin,coinFor,coinImage} from './icons.js';

export function balances(el,v,flow,motion,explain,read=[],omit,tick=0) {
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
    const value=short(n);
    b.dataset.word=Array.isArray(read) && read.includes(i)?'':plural(value,W.shortCoins[i]);
    let rate='';
    if(!i){
      if(!b.children.length){
        const amount=document.createElement('span'), change=document.createElement('span');
        change.id='flowRate';

        b.append(amount,change);
      }
      const [amount,change]=b.children;
      b.style.setProperty('--unit',JSON.stringify(' '+plural(value,W.glossary.echoes.toLowerCase())));
      if(amount.textContent!==value)amount.textContent=value;
      if(!flow || change.hidden || !change.textContent || tick-Number(change.dataset.tick)>=60){
        rate=flow?W.cashRate(v.perSecond):'';
        if(change.textContent!==rate)change.textContent=rate;
        change.dataset.tick=String(tick);
        change.hidden=!flow;
        b.dataset.flow=rate;
      } else rate=change.textContent;
    } else if(b.textContent!==value)b.textContent=value;
    const label=W.coins[i]+' '+(i?value:W.exact(n))+(rate?' · '+rate:'');
    b.setAttribute('aria-label',label);
    labels.push(label);
  });
  el.setAttribute('aria-label',labels.join(', '));
}
export const prize={encore:1,tour:3,school:4,open:5};
// Equal rounded rates share a bar. Opening night keeps the props.
export function tradeBars(q) {
  const bars=new Map();
  const values=[q.before,q.after];
  if(q.target==='encore' || q.target!=='open' && q.purchases?.length)values.push(q.sameProps);
  for(const [i,rate] of values.entries()){
    const text=W.chartRate(rate);
    if(!bars.has(text))bars.set(text,{rate,i,text,names:[]});
    bars.get(text).names.push(W.chart[i]);
  }
  if(q.target==='open' && bars.size===1)return [];
  return [...bars.values()].map(b=>({...b,label:W.sameRates(b.names)}));
}
export function trade(canvas,id,q,motion,schoolOpen) {
  const c=canvas.getContext('2d'),w=320;
  const stamp=[id,q?.before,q?.after,q?.sameProps,q?.prices?.flat().join(','),q?.wait??'-',q?.play,q?.purchases?.length,schoolOpen].join('/');
  if(canvas.dataset.stamp===stamp)return;
  canvas.dataset.stamp=stamp;
  const lost=id==='open'?['echoes','rehearsal']:['echoes','props',...(id==='encore'?[]:['applause']),...(id==='school'?['bookings']:[])];
  const kept=['helpers','tellings',...{encore:['applause'],tour:['bookings'],school:[],open:['props','records']}[id]];
  const bars=q?tradeBars(q):[];
  if(bars.length===1 && id!=='encore')bars.length=0;
  canvas.height=2*(83+bars.length*32+(q?22:0));
  c.setTransform(2,0,0,2,0,0);
  function label(text,x,y,colour='#ffeac2',size=14,max=101){
    c.font='bold '+size+'px Arial';c.fillStyle=colour;c.textAlign='center';c.fillText(text,x,y,max);
  }
  function icon(key,x){
    if(key==='rehearsal'){
      const art=document.createElement('canvas');
      paintSign(art,'open'); c.drawImage(art,x-18,24,36,36);
    }else symbol(c,key,x,42,31);
  }
  const leftTitle=W.plot[0];
  const prices=!q?'':id==='open'?W.holdPrices:W.priceLine(W.wicks,...(q.prices?.[0]??[0,0]).map(W.whole));
  canvas.setAttribute('aria-label',[
    leftTitle,prices,...lost.map(k=>W.glossary[k]??W.tradeKeys[k]),W.plot[1],...kept.map(k=>W.glossary[k]??W.tradeKeys[k]),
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
        label(W.tradeKeys[key],x,75,'#fff2d6',12,width/keys.length-4);
      });
    }
    if(!q)return;
    label(prices,160,99,'#ffeac2',14,309);
    const max=Math.max(...bars.map(b=>b.rate),1e-10);
    for(const [i,bar] of bars.entries()) {
      const y=125+31*i;
      c.textAlign='left';c.font='bold 14px Arial';c.fillStyle='#fff2d6';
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
