import {write,attr,data,css,flag} from './profile.js';
export {write,attr,data,css,flag};
import {encoreDue,nextStar,advice,autoSeconds,speedCosts,intervals,partShares,partEchoes,tellingQuote,scriptQuality,resetQuote,rate,awayLimit,listeners,visitGain,settled,skillPercent,spareRate} from './sim.js';
import {portrait} from './auditorium.js';
import {coinImage} from './icons.js';
import {words as W} from './text.js';
import {stops,itinerary} from './navigation.js';

const F=W.frame;
export const items=['wicks','cloth','seats'];
export const keys=['echoes','rate','listeners','applause','bookings','helpers','stars','records','sparks'];
export const number=W.number;
// The rate is a product. Split it in proportion to each part's logarithmic
// contribution. The residual (including a zero-skill company) belongs to Moon.
export function income(v){
  const rates=partShares(v).map(w=>v.perSecond*w);
  const parts=rates.slice(1).reduce((a,b)=>a+b,0);
  rates[0]=Math.max(0,v.perSecond-parts);
  return {rates,parts,total:v.perSecond};
}
export function balances(v,h){
  const results=v.jobs.reduce((a,j)=>a+j.rehearsal.record,0);
  const paying=h.metListeners>=3 || h.unlocked.includes('copy') && h.watchers>=3;
  return [Math.floor(v.echoes),v.jobs[0].student?v.perSecond:null,paying?listeners(v):null,v.encores?v.applause:null,v.tours?v.bookings:null,
    v.apprentices||null,v.encores?v.stars:null,results||null,v.schools?Math.floor(v.jobs.reduce((a,j)=>a+j.rehearsal.points,0)):null];
}
// The only constructors for house and sheet furniture. Keep existing controls
// in place across clock updates, including a focused or held button.
export function nodes(tag,value,cls){
  const el=document.createElement(tag);
  if(value!=null)el.textContent=value;
  if(cls)el.className=cls;
  return el;
}
export function button(value,fn,key){
  const el=nodes('button',value);
  el.dataset.action=key;
  el.addEventListener('click',()=>{if(!el.disabled)fn(el);});
  return el;
}
const labels=new WeakMap();
export function text(el,value){
  const t=String(value??'');
  if(el.dataset?.delta){delete el.dataset.delta;el.replaceChildren();flag(el,'delta',false);}
  if(labels.get(el)===t)return false;
  labels.set(el,t);
  return write(el,'textContent',t);
}
function component(el,kind){
  flag(el,kind,true);
  if(!el.dataset.component?.split(' ').includes(kind))data(el,'component',[el.dataset.component,kind].filter(Boolean).join(' '));
  return el;
}
export const heading=(label,el=nodes('h3'))=>{
  if(label!=null)text(el,label);
  return component(el,'heading');
};
export function pair(a,b){
  const el=component(nodes('div'),'pair');
  el.append(nodes('strong',a),nodes('small',b));
  return el;
}
export function row(a,b,action,el=nodes('div')){
  component(el,'row');
  if(a!=null)el.append(pair(a,b));
  if(action)el.append(action);
  return el;
}
export function meter(el,fill){
  if(!el.classList.contains('meter'))component(el,'meter');
  css(el,'--fill',fill);
  return el;
}
export function delta(el,values,unit='',prefix=''){
  const key=[prefix,...values,unit].join('|');
  if(el.dataset.delta===key)return;
  labels.delete(el);text(el,'');labels.delete(el);component(el,'delta');data(el,'delta',key);
  el.replaceChildren(...values.map((v,i)=>nodes('span',(i?F.arrowTo:prefix)+v)),nodes('span',unit));
}
export function notice(el,message){
  component(el,'notice');
  if(message!=null){text(el,message);write(el,'hidden',!message);}
}
function sheet($,id,head,body,close){
  component($(id),'sheet');
  component($(head),'sheetHead');
  component($(body),'sheetBody');
  flag($(close),'primary',true);
  text($(close),F.close);attr($(close),'aria-label',W.close);
}
export function mount($,strips){
  sheet($,'drawer','drawerHead','contents','close');
  sheet($,'sheet','prefHead','preferences','back');
  sheet($,'returnChart','summaryHead','summaryBody','closeChart');
  for(const id of [...strips,'drawerNotice','paceHint'])notice($(id));
  for(const id of ['keptTitle','trickTitle','starTitle','spares','managerName','schoolName','watchName'])heading(null,$(id));
  for(const id of ['recording','openingRow'])row(null,null,null,$(id));
  component($('openingPair'),'pair');
}
export function settingsRows(el,prefs,onChange){
  const rows=prefs.ids.map(id=>{
    const r=row(W[id],'');
    data(r,'setting',id);
    attr(r,'role','group');attr(r,'aria-label',W[id]);
    for(const v of F.options[id]){
      const b=button(W[v],()=>{
        if(prefs.get(id)===v)return;
        prefs.set(id,v);redraw();onChange(id);
      },id+'-'+v);
      data(b,'value',v);flag(b,'segment',true);r.append(b);
    }
    return r;
  });
  function redraw(){
    for(const r of rows)for(const b of [...r.children].slice(1))
      attr(b,'aria-pressed',String(b.dataset.value===prefs.get(r.dataset.setting)));
  }
  el.replaceChildren(...rows);redraw();return redraw;
}
export function sceneLabel(c,label,x,y,width=Infinity){
  c.save();c.font='600 12px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';
  const w=Math.min(width,(c.measureText(label)?.width??label.length*7)+16);
  c.fillStyle='rgba(27,10,20,.8)';c.beginPath();c.roundRect(x-w/2,y-10,w,20,4);c.fill();
  c.fillStyle='#fff0cc';c.fillText(label,x,y,w-8);c.restore();
}
function face(n,p=0){
  const c=nodes('canvas',null,'face');
  c.setAttribute('aria-hidden','true');
  c.width=c.height=88;
  portrait(c.getContext('2d'),44,44,40,n-1,p);
  return c;
}
function icon(el,key){
  css(el,'--symbol',coinImage(key));
  flag(el,'symbol',true);
}
export function toggle(el,value,label){
  attr(el,'aria-checked',String(value));
  attr(el,'role','switch');
  attr(el,'aria-label',label);
  text(el.id==='auto'?document.getElementById('autoLabel'):el,label);
}
export function header($,v,h,go){
  const el=$('wallet');
  if(!el.children.length)for(const key of keys){
    const slot=nodes('span');
    data(slot,'slot',key);
    icon(slot,key==='rate'?'echoes':key);
    slot.append(nodes('b'),nodes('span'));
    el.append(slot);
  }
  if(!el.dataset.bound){data(el,'bound','1');el.addEventListener('click',e=>{
    const key=e.target.closest?.('[data-slot]')?.dataset.slot;
    go(key==='sparks'?'open1':key==='rate'?'echoes':key||'echoes');
  });}
  const labels=[];
  write(el,'disabled',!bookReady(h));
  const totals=balances(v,h);
  totals.forEach((n,i)=>{
    const slot=el.children[i];
    const [count,unit]=slot.children;
    data(slot,'blank',n==null?'yes':'');
    const word=n==null?'':i===1?F.perSecond:W.glossary[keys[i]].toLowerCase();
    text(count,n==null?'':(i===1?'+':'')+number(n));
    text(unit,word);
    if(word)labels.push([count.textContent,word].join(' '));
  });
  // Six fixed positions. Helpers, records and sparks also have homes in
  // School, Parts and Book. Stars must remain visible behind the shop.
  for(const [i,slot] of [...el.children].entries())write(slot,'hidden',![0,1,2,3,4,6].includes(i));
  attr(el,'aria-label',labels.join(', ').trim());
}
// Each decision earns its own display. An automated action earns nothing.
export function disclosure(h,kind){
  const count=kind==='practice'?[h,...Object.values(h.roles??{})].reduce((n,b)=>n+(b?.readings?.take??0),0):
    kind==='buy'?h.buys:kind==='show'?h.shows:kind==='place'?h.moves:h.manual?.[kind];
  const numbers=count>=3,tips=count>=5;
  return {numbers,tips,time:tips && h.company.tours>=2};
}
export function rungState(s,v,key,job,decision=advice(s),h){
  const f=v.forecasts[key];
  const q=decision.quotes[key];
  const previous=key==='tour'?2:3;
  const needs=!f.ready?v.completed<previous && !v.solo && !(v.pair && key==='school')?
    F.finish(W.stageNames[previous-1]):F.gates[key]:F.threshold(number(Math.ceil(f.requirement)),keys[0]);
  const {numbers,tips,time}=h?disclosure(h,key):{numbers:true,tips:true,time:true};
  const {best}=decision,worth=tips && key===best;
  const next=tips && (!q || worth)?F.nextGain(f.next.gain,F.units[key],number(Math.ceil(f.next.amount)),time?F.forecast(f.next.seconds):''):'';
  const reason=!q?F.requires(needs):!tips?'':worth?q.progress?F.advance[key]:F.worth:
    q.reason==='switch'?F.switchWait:q.reason==='small'?F.smallWait:
    q.reason==='rebuild'?F.rebuildWait(time?q.rebuildSeconds:null):
    best?F.instead(F.rungs[best]):F.notYet;
  return {q,worth,numbers,tips,time,needs,next,label:[reason,next].filter(Boolean).join(F.dot),progress:Math.min(1,f.now.amount/f.next.amount)};
}
export function nextReset(ladder){
  const to=Object.keys(ladder).find(k=>ladder[k].worth);
  if(to)return {to,line:ladder[to].q.progress?F.advance[to]:to==='encore'?F.bow(ladder[to].q.gain):F.rungs[to]+F.dot+F.worth};
}
export const bookReady=h=>h.chapters.length>0 && h.unlocked.includes('copy');
export function footer($,v,h,limit,active,ladder,go){
  const route=active?itinerary(v,limit):['stage'];
  const page=route.includes(h.page)?h.page:'stage';
  const marks=$('marks');
  if(!marks.children.length)for(const id of stops)marks.append(button('',()=>go(id),'page-'+id));
  write(marks,'hidden',route.length===1);
  stops.forEach((id,i)=>{
    const el=marks.children[i];
    icon(el,['cloth','props','helpers','grade'][i]);
    write(el,'hidden',!route.includes(id));
    attr(el,'aria-current',id===page?'page':'false');
    text(el,route.includes(id)?F.names[id]:'');
    data(el,'current',id===page?'yes':'');
  });
  const next=Object.values(ladder);
  for(const [id,show] of [['curtain',next.length],['stars',v.encores],['library',bookReady(h)]]){
    const b=$(id);
    write(b,'hidden',!show);
    if(show)text(b,F.names[id]);
  }
  data($('stars'),'pays',starAvailable(v,h)?'yes':'');
  const c=$('curtain');
  for(const id of Object.keys(F.rungs))data(c,id,ladder[id]?.q?'yes':'');
  data(c,'worth',page==='stage' && next.some(r=>r.worth)?'yes':'');
  css(c,'--fill',100*Math.max(0,...next.map(r=>r.q?1:r.progress))+'%');
  for(const [id,k] of [['curtain','show'],['stars','stars'],['library','tellings']])icon($(id),k);
}
export function propRow($,v,item,i,q,showTime=true){
  const b=$(item),o=v.shop[item],cost=Math.ceil(o.price),n=Math.floor(v.echoes);
  const live=q?.rows[1];
  text($('prop'+i),F.propLevel(W[item],v.gear[item]+v.lasting[item]));
  text($('effect'+i),live?W.tileEffect(number(live.from),number(live.to)):'');
  const price=$(['wickPrice','clothPrice','seatPrice'][i]);
  const time=showTime && v.perSecond && (!v.auto[item] || v.paused[item]) ? Math.ceil((o.price-v.echoes)/v.perSecond):0;
  data(price,'short',number(cost));
  text(price,number(cost));
  flag(price,'symbol',true);
  css(price,'--symbol',coinImage(0));
  icon($('prop'+i),item);
  attr(b,'aria-label',[$('prop'+i).textContent,$('effect'+i).textContent,F.price(number(cost)),!o.max&&time?F.afford(time):''].join(' '));
  meter(b,Math.min(100,v.echoes/o.price*100)+'%');
  data(b,'ready',o.max?'yes':'');data(b,'cost',cost);data(b,'balance',n);
  data(b,'rate',v.perSecond);data(b,'missing',Math.max(0,cost-n));
}
export function helper(j){
  if(!j.student)return F.waiting(F.helper(j.job-1));
  return F.example(skillPercent(j.student));
}
export function partRows(v,limit,rates,current,choose,h,open){
  return v.jobs.slice(1).map((j,i)=>{
    const n=i+2, name=W.stageNames[n-1], locked=!j.playable || n>limit;
    const b=button(null,()=>choose(n),'part-'+n);
    row(null,null,null,b);flag(b,'choice',true);write(b,'disabled',locked);
    data(b,'current',n===current?'yes':'');
    flag(b,'primary',n===current);
    b.append(face(n,j.student?.quality));
    const need=n>v.completed+1 && n<=v.job?F.finish(W.stageNames[n-2]):
      n===4&&!v.schools ? v.completed<3?F.finish(W.stageNames[2]):!v.bookings?W.openingRule[3]:
      F.schoolLock(number(Math.max(0,Math.ceil(v.forecasts.school.requirement-v.forecasts.school.now.amount)))) :
      n===7 && v.job>=7 && v.invitations<8?W.needInvites:W.openingRule[n-1]??W.pupilsNeeded(j.school);
    b.append(pair(name,locked?need:F.helper(n-1)));
    if(!locked){
      const best=Math.max(0,...j.takes.filter(t=>!t.miss).map(t=>scriptQuality(n,t)));
      const gain=visitGain(j);
      const state=!j.take?F.due:j.rehearsal.forecast.canReset?F.readyOpen:
        (!h || disclosure(h,'show').tips) && gain>(settled(j)?15:0)?F.visit(gain):settled(j)?F.settledHelp(F.helper(n-1)):F.teaching(F.helper(n-1));
      b.append(pair(showStar(v,j)||state,F.best(Math.round(best*100),number(rates[n-1]))));
    }
    if(!open)return b;
    const wrap=nodes('div',null,'partChoice');
    const action=button(null,()=>open(n),'open-'+n);
    wrap.append(b,action);
    return wrap;
  });
}
export function syncParts($,v,h){
  const rates=income(v).rates;
  for(const [i,r] of [...$('rigs').children].entries()){
    const j=v.jobs[i+1],n=j.job;
    const [pick,b]=r.children;
    write(b,'hidden',!v.schools||!h.unlocked.includes('open')||!j.take);
    if(b.hidden)continue;
    const f=j.rehearsal.forecast;
    const {ratio,fill}=opening(v,n);
    write(b,'disabled',!f.canReset);
    text(b,f.canReset?F.publish(f.now.gain):W.stopName.open);
    const price=F.openCost(number(partEchoes(v,n)),number(j.rehearsal.points));
    attr(b,'aria-label',W.stageNames[n-1]+F.dot+b.textContent+F.dot+price);
    const detail=pick.children[2];
    text(detail.children[0],showStar(v,j)||F.rate(number(rates[n-1])));
    text(detail.children[1],f.canReset&&disclosure(h,'open').numbers?F.gainAt(number((ratio-1)*v.perSecond)):F.spark(number(j.rehearsal.points),number(Math.ceil(f.next.amount))));
    meter(pick,fill);
  }
}
export function title($,n,open){
  $('partTitle').replaceChildren(face(n),nodes('strong',W.stageNames[n-1].toUpperCase()),nodes('span',F.part(n,open)));
  attr($('partTitle'),'aria-expanded',String(open));
}
export function comparison($,j,book){
  const list=j.takes.toReversed(), chart=$('comparison');
  const stamp=[j.job,j.take?.id,list.length,list[0]?.id].join('-');
  if(chart.dataset.stamp===stamp)return;
  data(chart,'stamp',stamp);
  write(chart,'hidden',!list.length);
  text($('keptTitle'),F.keptTitle);
  const label=t=>F.score(t.source==='production'?F.show:F.practice,Math.round(100*scriptQuality(j.job,t)));
  $('oldTellings').replaceChildren(...list.map(t=>nodes('span',label(t)+(t.id===j.take.id?F.exampleTag:''))));
  const shown=list.slice(0,3);
  if(j.take&&!shown.some(t=>t.id===j.take.id))shown[shown.length-1]=j.take;
  $('legend').replaceChildren(...(list.length?shown.map(t=>nodes('span',label(t))):[nodes('small',F.empty)]));
  const c=chart.getContext('2d');
  c.clearRect(0,0,720,174);
  c.lineWidth=1;c.strokeStyle='#704953';
  for(let y=32;y<174;y+=36)c.fillRect(0,y,720,1);
  shown.forEach((t,i)=>{
    const recording=book.trails?.[t.id];
    const path=book.library[t.id]?.path;
    const samples=Array.isArray(recording)&&recording.length<=100&&recording.every(Number.isFinite)?recording:
      Array.isArray(path)?path.map(p=>p?.[2]).filter(Number.isFinite):[];
    // Older recordings can lack a pointer trace. Draw their saved score
    // components and label those lines separately.
    if(!samples.length){
      samples.push(...t.parts.map(mark=>mark*1000));
      text($('legend').children[i],label(t)+F.scoreMarks);
    }
    c.strokeStyle=['#ffce72','#8ae2cf','#d6acbe'][i];c.lineWidth=4-i;
    c.setLineDash(i===1?[12,6]:[]);c.beginPath();
    samples.forEach((y,k)=>c.lineTo(6+708*k/Math.max(1,samples.length-1),162-Math.min(1000,Math.max(0,y))*.15));
    c.stroke();
  });
}
export function school($,s,v,rates,change,last,numbers=true,tips=true,repeat){
  text($('schoolName'),F.names.school);
  text($('spares'),v.unplaced ? F.alone(v.unplaced,number(spareRate(s))) : F.placed);
  text($('budget'),F.budget(v.completed,v.apprentices));
  const posts=[...items,...v.jobs.slice(0,v.completed).map(j=>j.id)];
  const name=i=>i<3?W[posts[i]]:W.stageNames[i-3];
  if($('pupils').children.length!==posts.length){
    $('pupils').replaceChildren(...posts.map(k=>{
      const r=row('', '');
      for(const [id,label,amount] of [['remove',F.remove,-1],['add',F.add,1],['none',F.none,'none'],['all',F.every,'all']]){
        const b=button(label,()=>change(k,amount),id+'-'+k);
        if(typeof amount==='number')repeat?.(b);
        r.append(b);
      }
      return r;
    }));
  }
  const empty=[],moves=[];
  const adding=v.unplaced>0;
  const after=(k,delta)=>rate({...s,places:{...s.places,[k]:(v.places[k]??0)+delta}});
  posts.forEach((k,i)=>{
    const n=v.places[k]??0;
    const r=$('pupils').children[i], [details,minus,plus,none,all]=r.children;
    const missing=i<3&&!s.gear[k]&&!s.lasting[k];
    // A reset can clear a staffed prop. Never strand its helpers.
    write(r,'hidden',missing&&!n);
    if(missing)empty.push(name(i));
    const value=after(k,1),loss=value<v.perSecond;
    const canAdd=adding&&!missing&&!loss&&value>v.perSecond;
    const detail=details.children[1];
    text(details.children[0],F.place(n,name(i)));
    if(!numbers||missing)text(detail,missing?F.clearedProp:'');
    else if(loss)text(detail,F.loss(v.perSecond-value));
    else if(i>=3)delta(detail,[1+.28*n,1+.28*(n+1)].map(F.multiple),'',F.sparkLabel);
    else delta(detail,[v.perSecond,value].map(number),' '+F.perSecond);
    flag(detail,'loss',loss);
    write(minus,'disabled',!n);write(none,'disabled',!n);
    write(plus,'disabled',!canAdd);write(all,'disabled',!canAdd);
    for(const b of [minus,plus,none,all]){
      attr(b,'aria-label',b.textContent+' '+details.children[0].textContent);
      if(b===minus||b===plus)moves.push({button:b,i,gain:b.disabled?-Infinity:(b===plus?value:after(k,-1))-v.perSecond});
    }
  });
  const best=moves.filter(m=>Number.isFinite(m.gain)).sort((a,b)=>b.gain-a.gain)[0];
  const highlight=tips?best:moves.find(m=>!m.button.disabled&&m.button.textContent===(adding?F.add:F.remove));
  for(const m of moves)flag(m.button,'primary',m===highlight);
  write($('bestMove'),'hidden',!tips||!best);
  if(tips&&best)text($('bestMove'),F.bestMove(best.button.textContent,name(best.i),number(Math.abs(best.gain)),best.gain>=0));
  write($('lockedPosts'),'hidden',!empty.length);
  if(empty.length)text($('lockedPosts'),F.lockedPosts(empty.join(', ')));
  const example=items.findLast(k=>s.gear[k]||s.lasting[k]);
  const pct=example?100*(after(example,1)/v.perSecond-1):0;
  text($('lessonRates'),F.helperRule(example?W[example]:'',pct,skillPercent(v.jobs[0].student)));
  if($('people').children.length!==v.completed){
    $('people').replaceChildren(...v.jobs.slice(0,v.completed).map(j=>{
      const r=row(F.helper(j.job-1)+F.dot+W.stageNames[j.job-1],'',nodes('b'));
      r.prepend(face(j.job,j.student?.quality));return r;
    }));
  }
  for(const [i,el] of [...$('people').children].entries()){
    text(el.children[1].children[1],helper(v.jobs[i]));
    text(el.children[2],F.rate(number(rates[i])));
  }
  text($('watchName'),F.watchName);text($('watchText'),F.away(Math.floor(awayLimit(s)/60),last));
}
export function manager($,s,change){
  const two=Object.keys(F.rungs).filter(k=>s.auto[k]).length>=2;
  let primary=false;
  const rows=Object.entries(F.rules).map(([k,[name,hint]])=>{
    const locked=k==='mix'?s.job<8?F.unlockMix:'':!two?F.unlockOrder:'';
    const on=k==='bowFirst'?!!s[k]:s[k]!==false;
    const b=button('',()=>change(k,!on),k);
    if(!locked&&!primary){b.classList.add('primary');primary=true;}
    toggle(b,on,on?F.on:F.off);attr(b,'aria-label',name);
    return row(name,locked||hint+(k==='bowFirst'?F.dot+F.priority[Number(on)]:''),locked?null:b);
  });
  text($('managerName'),F.manager);
  $('rules').replaceChildren(...rows);
}
// A rung always owns its controls. Focusing one never replaces another.
export const resetButtons={reset:'encore',loft:'tour',square:'tour',classReset:'school'};
const suffix=k=>k==='encore'?'':k;
export function mountLadder($,order){
  for(const k of Object.keys(F.rungs)){
    const mount=$(k);
    flag(mount,'rung',true);
    function part(tag,id,label){
      const el=nodes(tag,label);el.id=id+suffix(k);return el;
    }
    const top=row(null);
    const status=part('span','ruling'),gain=part('span','gain');
    flag(status,'status',true);
    top.append(part('strong','deal',F.rungs[k]),status,gain);
    const buttons=part('div','controls');
    flag(buttons,'controls',true);
    for(const [id,target] of Object.entries(resetButtons))if(target===k){
      const b=nodes('button',k==='tour'?F.holdVenue(W[id]):F.hold(F.rungs[k]));
      b.id=id;data(b,'hold',id);data(b,'target',k);buttons.append(b);
    }
    const repeat=button(null,()=>order(k),'order-'+k);
    repeat.id='planOrder'+suffix(k);buttons.append(repeat);
    mount.append(top,part('small','threshold'),part('div','terms'),part('div','rates'),buttons);
  }
}
export function ladder($,s,v,rungs,selected){
  for(const k of Object.keys(F.rungs)){
    const r=rungs[k],el=$(k),get=id=>$(id+suffix(k));
    const f=v.forecasts[k],q=r?.q,locked=!r||!f.ready;
    data(el,'locked',locked?'yes':'');data(el,'ready',q?'yes':'');
    const status=get('ruling');
    text(get('deal'),r?F.rungs[k]:F.rung(Object.keys(F.rungs).indexOf(k)+1));
    text(status,locked?F.locked:!q?F.notYet:r.worth?F.good:F.waitChip);
    write(status,'hidden',!!q&&!r.tips);
    data(status,'worth',r?.worth?'yes':'');
    attr(status,'aria-label',r?.label||status.textContent);
    const unit=F.units[k];
    text(get('gain'),q?F.gain(q.gain,unit,q.previous):locked?r?.needs||'':'');
    for(const id of ['terms','controls','threshold'])write(get(id),'hidden',locked);
    write(get('rates'),'hidden',!q||!r.numbers);
    if(!locked){
      const caption=get('threshold');
      text(caption,F.target(f.next.gain,number(Math.ceil(f.next.amount)),r.time?F.forecast(f.next.seconds):''));
      meter(caption,100*r.progress+'%');
      const kept=items.filter(i=>v.lasting[i]).map(i=>F.propLevel(W[i],v.lasting[i]));
      text(get('terms'),F.trade(k,kept));
      attr(get('terms'),'aria-label',F.tradeFull(k,kept));
      if(q&&r.numbers){
        delta(get('rates'),[q.before,q.after,q.sameProps].map(number),' '+F.perSecond);
        data(get('rates'),'recovery',r.time?q.rebuildSeconds??'':'');
      }
    }
    for(const [id,target] of Object.entries(resetButtons))if(target===k){
      const b=$(id);
      write(b,'disabled',!q);write(b,'hidden',locked||!q&&id==='square');
      text(b,q?k==='tour'?F.holdVenue(W[id]):F.hold(F.rungs[k]):F.requires(r?.needs??F.gates[k]));
      attr(b,'aria-label',q&&k==='tour'?F.hold(W[id])+F.dot+F.venue[id]:b.textContent);
      flag(b,'primary',!!q&&k===selected&&(k!=='tour'||id===(v.venue==='square'?'square':'loft')));
    }
    const repeat=get('planOrder');
    write(repeat,'hidden',locked||!v.auto[k]&&!v.orders[k]);
    toggle(repeat,!!v.orders[k],F.repeatShort);
    attr(repeat,'aria-label',F.when(k,v.orders[k]));
  }
  flag($('close'),'primary',!rungs[selected]?.q);
}
function shopRows(v,h){
  const offers=[];
  const add=(name,cost,owned,type,item,note='')=>offers.push({name,cost,owned,type,item,note});
  const hired=items.some(k=>v.auto[k]);
  if(h.buys||Object.values(v.purchases??{}).some(Boolean)||hired)
    add(F.propBuyer,v.licenses.props,hired,'props','props',F.autoNote(autoSeconds(v)));
  if(hired){
    const i=v.autoTier??0;
    add(F.fasterAuto,speedCosts[i],i===speedCosts.length,'faster',i,
      i<speedCosts.length?F.speedStep(intervals[i],intervals[i+1]):F.autoNote(autoSeconds(v)));
  }
  if(v.tours)for(const k of Object.keys(F.rungs)){
    if(k==='school'&&h.manual.school<3&&!v.auto.school)continue;
    add(F.repeatBuy(F.rungs[k]),v.licenses[k],v.auto[k],'license',k);
  }
  for(const k of items)add(W[k],v.shop[k].lasting,v.lasting[k]>=100,'lasting',k);
  return offers;
}
function showStar(v,j){
  return !j.showBest?F.debut:encoreDue(v,j)?F.encore(j.showBest):'';
}
export function starAvailable(v,h){
  if(!v.encores)return false;
  let records=0;
  for(let i=0;i<v.completed;i++){
    const j=v.jobs[i],f=j.rehearsal.forecast;
    if(f.canReset)records+=f.now.gain;
    if(v.bands[i]<3||showStar(v,j)||records>=nextStar(v))return true;
  }
  return shopRows(v,h).some(o=>!o.owned&&o.cost<=v.stars);
}
export function syncStars($,v,h,force=false){
  const list=$('tricks');
  notice($('drawerNotice'),starAvailable(v,h)?'':F.nextStar(nextStar(v)));
  if(!force&&list.dataset.tours===String(v.tours))return;
  data(list,'tours',v.tours);
  for(const [i,r] of [...list.children].entries()){
    const b=r.children[1],earn=showStar(v,v.jobs[i]);
    text(b,earn);write(b,'hidden',!earn);
  }
}
export function stars($,v,h,role,play,buy,perform){
  text($('trickTitle'),F.tricks);text($('starTitle'),F.starsBuy);

  const jobs=v.jobs.slice(0,v.completed);
  const fresh=jobs.findIndex(j=>!v.bands[j.job-1]);
  const pick=fresh>=0?fresh:jobs.findIndex(j=>v.bands[j.job-1]<3);
  flag($('close'),'primary',pick<0);
  $('tricks').replaceChildren(...jobs.map((j,i)=>{
    const score=role(j.job).best.trick, band=v.bands[i];
    const b=button(F.play,()=>play(j.job),'trick-'+j.job);
    flag(b,'primary',i===pick);
    attr(b,'aria-label',(band===3?F.replay:F.play)+' '+F.trick(W.stageNames[i]));
    const r=row(W.stageNames[i],score?W.bestRun(score):F.unnamed);
    r.children[0].children[1].append(nodes('span',F.medal(band),band===3?'gold':''));
    r.append(button('',()=>perform(j.job),'show-'+j.job));
    r.append(b);
    return r;
  }));
  syncStars($,v,h,true);
  const products=[],levels=row(F.keepLevels,F.levelPrice);
  flag(levels,'levels',true);
  for(const {name,cost,owned,type,item,note} of shopRows(v,h)){
    const prop=type==='lasting';
    const label=prop?F.levelButton(name,v.lasting[item],cost):F.priced(cost);
    const b=button(label,()=>buy({type,item}),type+'-'+item);
    b.disabled=owned||cost>v.stars;
    attr(b,'aria-label',prop?F.lasting(name)+F.dot+F.keptLevels(v.lasting[item])+F.dot+F.cost(cost):F.buy+' '+name+F.dot+F.cost(cost));
    if(prop)levels.append(b);
    else{
      const r=row(name,note,owned?nodes('span',F.bought,'status'):b);
      if(type==='faster'&&!owned)delta(r.children[0].children[1],note.split(F.arrowTo));
      products.push(r);
    }
  }
  $('wares').replaceChildren(...products,levels);
}
// Quote a real show and the incremental multiplier, including all other
// records. Even below six sparks, quote the first available record.
export function opening(v,n,work){
  const j=v.jobs[n-1],r=j.rehearsal,f=r.forecast;
  const gain=f.now.gain||f.next.gain;
  const points=f.canReset?r.points:f.next.amount;
  const jobs=v.jobs.slice();
  jobs[n-1]={...j,rehearsal:{...r,record:r.record+gain}};
  const ratio=rate({...v,jobs})/v.perSecond;
  if(!work)return {ratio,fill:100*r.points/f.next.amount+'%'};
  const quote=tellingQuote(v,{...work,job:n,openingRate:v.perSecond});
  const lines=[F.source(W.stageNames[n-1],number(quote.points),work.usual??0),
    (f.canReset?F.nextRecord:F.spark)(number(r.points),number(Math.ceil(f.next.amount)))+F.dot+F.recordGain(gain,ratio),
    F.openCost(number(partEchoes(v,n)),number(points))];
  return {lines,ratio,fill:100*r.points/f.next.amount+'%'};
}
export function library($,v,h,story,entry,sample){
  const list=[],values=balances(v,h);
  list.push(heading(F.book[0]));
  for(const id of h.chapters){
    const b=button(null,()=>story(id),'story-'+id);
    attr(b,'aria-label',W.replayScene+F.dot+W.chapters[id][0]);
    list.push(row(W.chapters[id][0],F.summaries[id],nodes('span',F.playIcon,'playIcon'),b));
  }
  const group=heading(F.book[1]);
  list.push(group);
  keys.forEach((key,i)=>{
    if(values[i]==null || key==='rate'||key==='sparks')return;
    const el=row(W.glossary[key],i===2?F.listenerHelp:i===0?v.completed>1?F.stageHelp:W.coinHelp[0]:W.coinHelp[W.coins.indexOf(W.glossary[key])]);
    el.dataset.entry=key;
    if(key===entry)el.dataset.current='yes';
    list.push(el);
  });
  list.push(row(W.pace,W.nextPace));
  if(v.encores){
    list.push(row(F.starsBuy,F.starRule),row(F.tricks,F.trickNote),row(F.propBuyer,F.autoBook(autoSeconds(v))));
    for(const k of Object.keys(F.rungs))if(v[k+'s'] || v.forecasts[k].ready)list.push(row(F.rungs[k],F.meaning[k]));
    list.push(row(F.holdShort,F.holdHint),row(F.rateKey,F.rateGuide));
    list.push(row(F.rebuilding,F.burst));
    if(disclosure(h,'encore').tips)list.push(row(F.repeat,F.repeatBook));
    if(v.schools)list.push(row(F.opening,disclosure(h,'open').tips?F.openBook:F.openPrice));
  }
  if(v.schools && sample)for(const j of v.jobs.slice(0,v.completed)){
    const {lines,fill}=opening(v,j.job,sample(j.job));
    const el=row(disclosure(h,'show').numbers?lines[0]:W.stageNames[j.job-1],
      disclosure(h,'open').numbers?lines[1]:lines[1].split(F.dot)[0]);
    meter(el,fill);
    el.children[0].append(nodes('small',lines[2]));
    data(el,'entry','open'+j.job);
    list.push(el);
  }
  if(v.tours){
    const watch=row(F.watchName,F.away(Math.floor(awayLimit(v)/60),h.lastWatch));
    watch.dataset.entry='watch';
    list.push(watch);
  }
  if(h.watchers){
    list.push(heading(F.book[2]));
    const guests=nodes('div',null,'guests');
    for(const who of [...W.guests,...W.moreGuests].slice(0,h.watchers))guests.append(nodes('span',F.guest(who)));
    list.push(guests);
  }
  list.push(heading(F.book[3]));
  if(v.encores)list.push(row(F.bowRecord,''));
  for(const [i,j] of v.jobs.slice(0,v.completed).entries()){
    list.push(row(F.record(W.stageNames[i],Math.round(100*Math.max(...j.takes.map(t=>scriptQuality(j.job,t)))),j.rehearsal.record),''));
  }
  if(!v.completed)list.push(nodes('small',F.firstRecord));
  $('archive').replaceChildren(...list);
  if(entry)return list.find(el=>el.dataset.entry===entry);
}
