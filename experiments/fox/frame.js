import {write,attr,data,css,flag} from './profile.js';
export {write,attr,data,css,flag};
import {schoolPace,trickFee,trickMarks,prizes,sparkGain,seatPlan,openings,payback,keptLevels,encoreDue,nextStar,advice,autoSeconds,speedCosts,intervals,partShares,partEchoes,tellingQuote,scriptQuality,resetQuote,rate,awayLimit,listeners,visitGain,settled,skillPercent,spareRate} from './sim.js';
import {portrait} from './auditorium.js';
import {coinImage} from './icons.js';
import {words as W,plural} from './text.js';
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
  return [v.lifetime || h.unlocked.includes('counter')?Math.floor(v.echoes):null,v.jobs[0].student?v.perSecond:null,paying?listeners(v):null,v.encores?v.applause:null,v.tours?v.bookings:null,
    v.apprentices||null,starsReady(v)?v.stars:null,results||null,v.schools?Math.floor(v.jobs.reduce((a,j)=>a+j.rehearsal.points,0)):null];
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
  data(c,'portrait',n);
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
    if(el.tabIndex!==0)return;
    const key=e.target.closest?.('[data-slot]')?.dataset.slot;
    go(key==='sparks'?'open1':key==='rate'?'echoes':key||'echoes');
  });}
  const labels=[];
  const interactive=bookReady(h);
  attr(el,'role',interactive?'button':'group');
  write(el,'tabIndex',interactive?0:-1);
  const totals=balances(v,h);
  totals.forEach((n,i)=>{
    const slot=el.children[i];
    const [count,unit]=slot.children;
    data(slot,'blank',n==null?'yes':'');
    const word=n==null?'':i===1?F.perSecond:plural(number(n),W.glossary[keys[i]].toLowerCase());
    text(count,n==null?'':(i===1?'+':'')+number(n));
    text(unit,word);
    if(word)labels.push([count.textContent,word].join(' '));
  });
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
  // A purchase spends the balance but never erases receipts for this rung.
  const left=number(Math.max(0,f.next.amount-f.now.amount));
  const needs=!f.ready?v.completed<previous && !v.solo && !(v.pair && key==='school')?
    F.finished(W.stageNames[previous-1]):F.gates[key]:F.threshold(left,keys[0]);
  const {numbers,tips,time}=h?disclosure(h,key):{numbers:true,tips:true,time:true};
  const {best}=decision,worth=tips && key===best;
  const pace=key==='school' && time && !q && v.perSecond?schoolPace(s,v):null;
  const duration=!time?'':pace?F.readyIn(F.schoolPace(pace.minutes,pace.tours)):
    !q && f.ready && f.next.seconds!=null?F.readyIn(F.rungTime(f.next.seconds)):F.rungTime(f.next.seconds);
  const target=key==='school' && q && f.next.gain<=q.gain?'':key==='tour'&&!q?[F.tourGoal(number(f.requirement)),duration].filter(Boolean).join(F.dot):F.target(f.next.gain,left,duration);
  const {automatic}=decision;
  const waiting=s.orders[key]?.when==='peak' && q && key!==automatic;
  const pay=Math.floor(100*(q?.sameProps/(q?.before||1)-1)+1e-8);
  const reasonToWait=!waiting?'':q.reason==='small'?F.repeatWait(pay,q.minimumPayGain):q.reason==='switch'?F.switchWait:
    q.reason==='rebuild'?F.rebuildWait(q.rebuildSeconds):automatic?F.instead(F.rungs[automatic]):F.notYet;
  const repeat=s.orders[key];
  const trigger=repeat?.when==='gain'?repeat.value:f.now.gain||f.next.gain;
  const sign=waiting && q.reason?F.pendingRepeat(key,f.now.gain):F.nextRepeat(key,trigger,f.now.gain);
  const condition=!q?repeat?.when==='peak' && key!=='school'?F.peakNeeds:'':key===automatic?F.onStage:q.reason==='switch'?F.settleIn(Math.ceil((key==='encore' && !s.applause && !s.bookings?240:120)-s.encore.age)):reasonToWait;
  const wait=!repeat?'':repeat.when==='fall'?F.when(key,repeat):[sign,!f.ready?F.requires(needs):condition].filter(Boolean).join(F.dot);
  const fill=q?.reason==='small'?pay/15:q?.reason==='switch'?s.encore.age/120:s[key].age/(q?.rebuildSeconds||1);
  const next=tips && (!q||f.next.gain>q.gain) && (!q || worth)?F.nextGain(f.next.gain,F.units[key],left,duration):'';
  const reason=!q?F.requires(needs):!tips?'':worth?q.progress?F.advance[key]:F.worth:
    q.reason==='switch'?F.switchWait:q.reason==='small'?F.smallWait:
    q.reason==='rebuild'?F.rebuildWait(time?q.rebuildSeconds:undefined):
    best?F.instead(F.rungs[best]):F.notYet;
  return {q,wait,fill:Math.max(0,Math.min(1,fill)),worth,numbers,tips,time,needs,duration,target,next,label:[reason,next].filter(Boolean).join(F.dot),progress:Math.min(1,f.now.amount/f.next.amount)};
}
export function goal(el,task,line,progress){
  data(el,'label',F.next);
  attr(el,'aria-label',F.next+F.dot+line);
  text(el,line+F.more);
  data(el,'to',task.to);
  meter(el,Math.round(100*Math.max(0,Math.min(1,progress)))+'%');
}
export function nextReset(ladder){
  const to=Object.keys(ladder).find(k=>ladder[k].worth);
  if(to)return {to,line:ladder[to].q.progress?F.advance[to]:to==='encore'?F.bow(ladder[to].q.gain):F.worthNow[to]};
}
export const bookReady=h=>h.chapters.length>0 && h.unlocked.includes('copy');
// A 75-point example earns 70% credit after idle learning. Use the
// same projection on Stage, in the picker and beside the part itself.
export function exampleGain(j,h){
  if(!j.playable || j.job===1 || j.student?.best || (!j.take && !h?.roles?.[j.job]?.trained))return 0;
  return Math.max(0,Math.floor(100*(2**(.75*.7)/(2**(j.student?.quality??0))-1)));
}
export function footer($,v,h,limit,active,ladder,go,offers=[]){
  const route=active?itinerary(v,limit):['stage'];
  const page=route.includes(h.page)?h.page:'stage';
  const marks=$('marks');
  const missing=v.jobs.filter(j=>exampleGain(j,h)).length;
  const open=v.jobs.filter(j=>j.rehearsal.forecast.canReset).length;
  const pays=starAvailable(v,h);
  const counts={school:v.unplaced,parts:open+missing,
    stars:shopRows(v,h).filter(o=>!o.owned&&!o.gate&&o.cost<=v.stars).length};
  const badge=(el,id)=>{
    const n=counts[id]||0;
    data(el,'count',n||'');
    attr(el,'aria-label',F.countBadge(id,n,open,missing,pays));
  };
  badge($('stars'),'stars');
  if(!marks.children.length)for(const id of stops)marks.append(button('',()=>go(id),'page-'+id));
  write(marks,'hidden',route.length===1);
  stops.forEach((id,i)=>{
    const el=marks.children[i];
    icon(el,['cloth','props','helpers','grade'][i]);
    write(el,'hidden',!route.includes(id));
    attr(el,'aria-current',id===page?'page':'false');
    text(el,route.includes(id)?F.names[id]:'');badge(el,id);
    const gain=offers.find(row=>row.page===id && row.gain>=.05*v.perSecond);
    data(el,'pays',gain?'yes':'');
    if(gain)attr(el,'aria-label',el.getAttribute('aria-label')+F.dot+F.gainGoal(gain));
    data(el,'current',id===page?'yes':'');
  });
  const next=Object.values(ladder);
  for(const [id,show] of [['curtain',next.length],['stars',starsReady(v)],['library',bookReady(h)]]){
    const b=$(id);
    write(b,'hidden',!show);
    if(show)text(b,F.names[id]);
  }
  data($('stars'),'pays',pays?'yes':'');
  const c=$('curtain');
  for(const id of Object.keys(F.rungs))data(c,id,ladder[id]?.q?'yes':'');
  data(c,'worth',page==='stage' && next.some(r=>r.worth)?'yes':'');
  attr(c,'aria-label',F.countBadge('curtain',0,0,0,c.dataset.worth==='yes'));
  css(c,'--fill',100*Math.max(0,...next.map(r=>r.q?1:r.progress))+'%');
  for(const [id,k] of [['curtain','show'],['stars','stars'],['library','tellings']])icon($(id),k);
}
// Compare the same show, even on a rounded tie. A failed sample can
// have no personal pay at all, while the helper still gets faster.
export function propEffect(q){
  if(!q)return '';
  const [idle,live]=q.rows;
  const a=number(live.from),b=number(live.to);
  if(a!==b)return W.tileEffect(a,b);
  if(live.gain>0)return W.showGain(number(100*live.gain));
  if(idle.gain>0)return W.helperGain(number(100*idle.gain));
  return W.needTelling;
}
export function propRow($,v,item,i,q,showTime=true){
  const b=$(item),o=v.shop[item],cost=Math.ceil(o.price),n=Math.floor(v.echoes);
  text($('prop'+i),F.propLevel(W[item],v.gear[item]+v.lasting[item]));
  const effect=propEffect(q);
  text($('effect'+i),effect);
  data(b,'useful',effect===W.needTelling?'no':'yes');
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
  const seconds=payback(o.price,v.perSecond*o.gain);
  data(b,'repay',showTime?F.repays(Number.isFinite(seconds)?Math.ceil(seconds/60):0):'');
  data(b,'rate',v.perSecond);data(b,'missing',Math.max(0,cost-n));
}
function namePart(b){
  attr(b,'aria-label',[...b.children].slice(1).flatMap(pair=>[...pair.children].map(el=>el.textContent)).join(F.dot));
}
export function partRows(v,limit,rates,current,choose,h,open){
  return v.jobs.map((j,i)=>{
    const n=i+1, name=W.stageNames[n-1], locked=!j.playable || n>limit;
    const b=button(null,()=>choose(n),'part-'+n);
    row(null,null,null,b);flag(b,'choice',true);write(b,'disabled',locked);
    data(b,'current',n===current?'yes':'');
    attr(b,'aria-current',String(n===current));
    flag(b,'primary',n===current);
    b.append(face(n,j.student?.quality));
    const need=n>v.completed+1 && n<=v.job?F.finish(W.stageNames[n-2]):
      n===4&&!v.schools ? v.completed<3?F.finish(W.stageNames[2]):!v.bookings?W.openingRule[3]:
      F.schoolLock(number(Math.max(0,Math.ceil(v.forecasts.school.requirement-v.forecasts.school.now.amount)))) :
      n===7 && v.job>=7 && v.invitations<8?W.needInvites:W.openingRule[n-1]??W.pupilsNeeded(j.school);
    const teach=exampleGain(j,h);
    b.append(pair(name,locked?need:teach?F.teachGoal(name,teach):F.helper(n-1)));
    if(!locked){
      const best=j.showBest?j.showBest/100:Math.max(0,...j.takes.filter(t=>!t.miss).map(t=>scriptQuality(n,t)));
      const gain=visitGain(j);
      const state=!j.take?j.showBest?F.practice:F.due:j.rehearsal.forecast.canReset?F.readyOpen:
        (!h || disclosure(h,'show').tips) && gain>(settled(j)?15:0)?F.visit(gain):settled(j)?F.settledHelp(F.helper(n-1)):F.teaching(F.helper(n-1));
      b.append(pair(showStar(v,j)||state,F.best(Math.round(best*100),number(rates[n-1]))));
    }
    namePart(b);
    if(!open)return b;
    const wrap=nodes('div',null,'partChoice');
    const action=nodes('button');
    data(action,'action','open-'+n);data(action,'hold','open');
    open(action,n);
    wrap.append(b,action);
    return wrap;
  });
}
export function syncParts($,v,h){
  const rates=income(v).rates;
  for(const [i,r] of [...$('rigs').children].entries()){
    const j=v.jobs[i],n=j.job;
    const [pick,b]=r.children;
    write(b,'hidden',!v.schools||!h.unlocked.includes('open')||!j.take);
    if(b.hidden)continue;
    const f=j.rehearsal.forecast;
    const {ratio,fill}=opening(v,n);
    write(b,'disabled',!f.canReset);
    data(r,'ready',f.canReset?'yes':'');
    text(b,openingButton(v,n));
    const price=F.openCost(number(partEchoes(v,n)),number(f.now.gain?j.rehearsal.points:f.requirement));
    attr(b,'aria-label',W.stageNames[n-1]+F.dot+b.textContent+F.dot+price);
    const detail=pick.children[2];
    text(detail.children[0],F.best(j.showBest??Math.round(j.best*100),number(rates[n-1])));
    text(detail.children[1],f.canReset?F.incomeGain(ratio):f.now.gain?F.shortBy(number(Math.ceil(partEchoes(v,n)-v.echoes))):F.spark(number(j.rehearsal.points),number(Math.ceil(f.next.amount))));
    namePart(pick);
    meter(pick,fill);
  }
}
export function title($,n,open){
  $('partTitle').replaceChildren(face(n),nodes('strong',W.stageNames[n-1].toUpperCase()),nodes('span',F.part(n,open)));
  attr($('partTitle'),'aria-label',W.stageNames[n-1]+F.dot+F.part(n,open));
  attr($('partTitle'),'aria-expanded',String(open));
}
export function comparison($,j,book){
  const list=j.takes.toReversed(), rows=$('oldTellings');
  const stamp=[j.job,j.take?.id,list.length,list[0]?.id].join('-');
  if(rows.dataset.stamp===stamp)return;
  data(rows,'stamp',stamp);
  text($('keptTitle'),F.keptTitle);
  rows.replaceChildren(...list.map(t=>{
    const example=t.id===j.take?.id;
    const label=F.score(t.source==='production'?F.show:F.practice,Math.round(100*scriptQuality(j.job,t)));
    const r=row(null,null,null,nodes('div',label+(example?F.exampleTag:'')));
    data(r,'take',t.id);
    if(example)flag(r,'example',true);
    // Only trails share the 0–1000 input scale. Replay paths use job-specific
    // units and can contain sparse events instead of hand positions.
    const samples=book.trails?.[t.id];
    if(!Array.isArray(samples)||samples.length<2||samples.length>100||
      !samples.every(x=>Number.isFinite(x)&&x>=0&&x<=1000))return r;
    const trace=nodes('canvas');
    trace.setAttribute('aria-hidden','true');
    trace.width=144;trace.height=32;
    const c=trace.getContext('2d');
    c.strokeStyle=example?'#ffce72':'#8ae2cf';c.lineWidth=3;c.beginPath();
    samples.forEach((v,i)=>c.lineTo(2+140*i/(samples.length-1),30-28*v/1000));
    c.stroke();
    r.append(trace);
    return r;
  }));
}
// Compare each prop to the same prop with its helpers back in the spare pool.
// Quote the first helper including the loss of spare pay.
function helperPay(s,k){
  const base={...s,places:{...s.places,[k]:0}};
  const before=rate(base);
  return before?100*(rate({...base,places:{...base.places,[k]:1}})/before-1):0;
}
export function schoolHint(s){
  const k=items.findLast(k=>s.gear[k]||s.lasting[k]);
  return F.helperRule(k?W[k]:'',k?helperPay(s,k):0,skillPercent(s.jobs[0].student));
}
export function school($,s,v,rates,change,last,tips,repeat,plan){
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
    text(detail,missing?F.clearedProp:F.nextSeat(value-v.perSecond,i>=3?100*sparkGain(n+1):0));
    flag(detail,'loss',loss);
    write(minus,'disabled',!n);write(none,'disabled',!n);
    write(plus,'disabled',!canAdd);write(all,'disabled',!canAdd);
    for(const b of [minus,plus,none,all]){
      attr(b,'aria-label',b.textContent+' '+details.children[0].textContent+F.dot+detail.textContent);
      if(b===minus||b===plus)moves.push({button:b,i,gain:b.disabled?-Infinity:(b===plus?value:after(k,-1))-v.perSecond});
    }
  });
  const post=adding && seatPlan(s).best;
  const best=adding?moves.find(m=>m.button.dataset.action==='add-'+post):
    moves.filter(m=>Number.isFinite(m.gain)).sort((a,b)=>b.gain-a.gain)[0];
  const highlight=best;
  for(const [i,r] of [...$('pupils').children].entries())data(r,'best',adding&&best?.i===i?'yes':'');
  for(const m of moves)flag(m.button,'primary',m===highlight);
  write($('bestMove'),'hidden',adding?!best:!plan);
  if(!adding&&plan)text($('bestMove'),F.gainGoal(plan));
  if(adding&&best)text($('bestMove'),F.bestMove(best.button.textContent,name(best.i),number(Math.abs(best.gain)),best.gain>=0));
  write($('lockedPosts'),'hidden',!empty.length);
  if(empty.length)text($('lockedPosts'),F.lockedPosts(empty.join(', ')));
  if($('people').children.length!==v.completed){
    $('people').replaceChildren(...v.jobs.slice(0,v.completed).map(j=>{
      const r=row(F.helper(j.job-1)+F.dot+W.stageNames[j.job-1],'',nodes('b'));
      r.prepend(face(j.job,j.student?.quality));return r;
    }));
  }
  for(const [i,el] of [...$('people').children].entries()){
    text(el.children[2],F.rate(number(rates[i])));
  }
  text($('watchName'),F.watchName);text($('watchText'),F.away(Math.floor(awayLimit(s)/60),last));
}
export function managerWait($,rungs){
  for(const row of $('rules').children){
    const key=row.children[1]?.dataset.action;
    if(F.rungs[key])text(row.children[0].children[1],rungs[key]?.wait||F.rules[key][1]);
  }
}
export function manager($,s,change){
  const two=Object.keys(F.rungs).filter(k=>s.auto[k]).length>=2;
  let primary=false;
  const rows=Object.entries(F.rules).filter(([k])=>!F.rungs[k]||s.auto[k]).map(([k,[name,hint]])=>{
    const locked=F.rungs[k]?'':k==='mix'?s.job<8?F.unlockMix:'':!two?F.unlockOrder:'';
    const on=F.rungs[k]?!!s.orders[k]:k==='bowFirst'?!!s[k]:s[k]!==false;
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
    const wait=part('small','repeatWait');wait.hidden=true;
    if(k==='encore'){
      const hint=part('small','bowCountHint');hint.hidden=true;mount.append(hint);
    }
    const rates=component(part('small','rates'),'delta');
    mount.append(top,part('small','threshold'),wait,part('small','estimate'));
    if(k==='tour')mount.append(part('small','route'));
    mount.append(rates,part('small','terms'),buttons);
  }
}
export function ladder($,s,v,rungs,selected,tourKnown=true,schoolKnown=true){
  for(const k of Object.keys(F.rungs)){
    const r=rungs[k],el=$(k),get=id=>$(id+suffix(k));
    const f=v.forecasts[k],q=r?.q,locked=!r||!f.ready;
    data(el,'locked',locked?'yes':'');data(el,'ready',q?'yes':'');
    data(el,'current',k===selected?'yes':'');
    const status=get('ruling'),wait=get('repeatWait');
    // A funded card already has a verdict. Manager keeps the repeat details.
    write(wait,'hidden',!!q||!r?.wait);
    if(!q && r?.wait){text(wait,r.wait);meter(wait,100*r.fill+'%');}
    text(get('deal'),F.rungs[k]);
    text(status,locked?F.locked:!q?F.notYet:r.worth?F.good:F.waitChip);
    write(status,'hidden',!!q&&!r.tips&&q.after>=q.before);
    const estimate=get('estimate');
    let extra='';
    if(k==='tour'){
      const booked=q?.gain||1;
      if(tourKnown)extra=(q?W.square:F.booking(booked,(1+4*(s.bookings+booked)/(s.bookings+booked+5))/v.multipliers.bookings,schoolKnown))+F.dot+F.venue.square;
      const route=get('route');
      text(route,F.road(s.tours%8,number(Math.ceil(f.next.amount-f.now.amount))));
      meter(route,100*f.now.amount/f.next.amount+'%');
    }else if(k==='school' && locked && r?.time){
      extra=r.duration;
    }
    write(estimate,'hidden',!extra);
    text(estimate,extra);
    data(status,'worth',r?.worth?'yes':'');
    attr(status,'aria-label',q?status.textContent:r?.label||status.textContent);
    const unit=F.units[k];
    text(get('gain'),q?F.gain(q.gain,unit,q.previous):'');
    for(const id of ['terms','controls'])write(get(id),'hidden',locked && (id==='terms'||!v.auto[k]));
    write(get('rates'),'hidden',!q);
    write(get('threshold'),'hidden',!locked && !r.target);
    if(locked){
      const caption=get('threshold');
      const parts=s.solo?1:k==='school'&&!s.pair?3:k==='encore'?1:2;
      const missing=v.completed<parts;
      const need=missing?F.finished(W.stageNames[parts-1]):!f.ready?F.gates[k]:
        F.threshold(number(Math.ceil(f.next.amount-f.now.amount)),keys[0]);
      text(caption,k==='tour'?[missing?F.requires(need):'',F.tourGoal(number(f.requirement))].filter(Boolean).join(F.dot):F.requires(need));
      meter(caption,100*(missing?v.completed/parts:!f.ready?0:Math.min(1,f.now.amount/f.next.amount))+'%');
    }else{
      const caption=get('threshold');
      text(caption,r.target);
      meter(caption,100*r.progress+'%');
      const kept=items.filter(i=>v.lasting[i]).map(i=>F.propLevel(W[i],v.lasting[i]));
      text(get('terms'),F.trade(k,kept));
      attr(get('terms'),'aria-label',F.tradeFull(k,kept));
      if(q){
        const preview=r.preview??q;
        text(get('rates'),F.rateLine(number(q.before),number(preview.after),number(preview.sameProps),preview.rebuildSeconds));
        data(get('rates'),'recovery',preview.rebuildSeconds??'');
      }
    }
    for(const [id,target] of Object.entries(resetButtons))if(target===k){
      const b=$(id);
      write(b,'disabled',!q);write(b,'hidden',locked||!q&&id==='square');
      text(b,q?k==='tour'?F.holdVenue(W[id]):F.hold(F.rungs[k]):F.requires(r?.needs??F.gates[k]));
      attr(b,'aria-label',q&&k==='tour'?b.textContent+F.dot+F.venue[id]:b.textContent);
      flag(b,'primary',!!q&&k===selected&&(k!=='tour'||id===(v.venue==='square'?'square':'loft')));
    }
    const repeat=get('planOrder');
    write(repeat,'hidden',!v.auto[k]&&!v.orders[k]);
    toggle(repeat,!!v.orders[k],F.repeatShort);
    attr(repeat,'aria-label',F.when(k,v.orders[k]));
  }
  flag($('close'),'primary',!rungs[selected]?.q);
}
export const starsReady=v=>!!(v.encores || v.stars);
function shopRows(v,h){
  const offers=[];
  const add=(name,cost,owned,type,item,note='',gate='')=>offers.push({name,cost,owned,type,item,note,gate});
  const hired=items.some(k=>v.auto[k]);
  if(hired){
    const i=v.autoTier??0;
    add(F.propBuyer,speedCosts[i],i===speedCosts.length,'faster',i,F.speedStep(intervals[i],intervals[i+1]));
  }else add(F.propBuyer,v.licenses.props,false,'props','props',F.autoOffer(intervals[0]),v.encores?'':F.afterBow);
  // Keep future speed purchases visible beside the current step.
  for(let i=hired?(v.autoTier??0)+1:0;i<speedCosts.length;i++)
    add(F.propBuyer,speedCosts[i],false,'faster',i,F.speedStep(intervals[i],intervals[i+1]),F.afterSpeed(intervals[i]));
  for(const k of Object.keys(F.rungs)){
    const gate=k==='encore'?(v.encores?'':F.afterBow):k==='school' && (v.schools<3 || h.manual.school<3)?F.afterSchool:!v.tours?F.afterTour:'';
    add(F.repeatBuy(F.rungs[k]),v.licenses[k],v.auto[k],'license',k,'',gate);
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
  for(let i=0;i<v.jobs.length&&v.jobs[i].playable;i++){
    const j=v.jobs[i],f=j.rehearsal.forecast;
    if(f.canReset)records+=f.now.gain;
    if(v.bands[i]<3||showStar(v,j)||records>=nextStar(v))return true;
  }
  return shopRows(v,h).some(o=>!o.owned&&!o.gate&&o.cost<=v.stars);
}
export function syncStars($,v,h,force=false){
  const list=$('tricks');
  notice($('drawerNotice'),!v.encores || starAvailable(v,h)?'':F.nextStar(nextStar(v)));
  if(!force&&list.dataset.tours===String(v.tours)&&list.dataset.rate===String(v.perSecond))return;
  data(list,'rate',v.perSecond);
  data(list,'tours',v.tours);
  for(const [i,r] of [...list.children].entries()){
    const offer=r.children[0].children[1].children[0],j=v.jobs[i];
    const earn=!v.encores?F.afterBow:showStar(v,j);
    const band=v.bands[i];
    text(r.children[0].children[2],F.trickPay(!v.tried,trickMarks[band],prizes[3]-prizes[band],number(trickFee(v,j.job)))+
      (i<2 && !band && !v.bands[1] && !v.tours && !v.schools?F.medalFare:''));
    text(offer,earn?F.dot+earn:'');write(offer,'hidden',!earn);
  }
}
export function stars($,v,h,role,play,buy){
  text($('trickTitle'),F.tricks);text($('starTitle'),F.starsBuy);

  const jobs=v.jobs.filter(j=>j.playable);
  const fresh=jobs.findIndex(j=>!v.bands[j.job-1]);
  const pick=fresh>=0?fresh:jobs.findIndex(j=>v.bands[j.job-1]<3);
  flag($('close'),'primary',!v.encores||pick<0);
  $('tricks').replaceChildren(...jobs.map((j,i)=>{
    const score=role(j.job).best.trick, band=v.bands[i];
    const b=button(F.play,()=>play(j.job),'trick-'+j.job);
    b.disabled=!v.encores;
    flag(b,'primary',!!v.encores && i===pick);
    attr(b,'aria-label',(band===3?F.replay:F.play)+' '+F.trick(W.stageNames[i]));
    const r=row(W.stageNames[i],'');
    if(score)attr(b,'aria-label',b.getAttribute('aria-label')+F.dot+W.bestRun(score));
    const [name,detail]=r.children[0].children;
    name.append(nodes('span',F.medal(band),band===3?'gold':''));
    detail.append(nodes('span',null,'offer'));
    r.children[0].append(nodes('small','','medals'));
    r.append(b);
    return r;
  }));
  syncStars($,v,h,true);
  const products=[],ownedNames=[],levels=row(F.keepLevels,''),repeats=row(F.repeat,'');
  flag(levels,'levels',true);flag(repeats,'repeats',true);
  for(const {name,cost,owned,type,item,note,gate} of shopRows(v,h)){
    const prop=type==='lasting',repeat=type==='license';
    if(repeat&&owned){ownedNames.push(name);continue;}
    if(type==='faster'&&owned){products.push(row(name,note));continue;}
    const future=type==='faster' && gate;
    const label=prop?F.levelButton(name,v.lasting[item],cost):repeat?F.repeatButton(F.rungs[item],cost,gate):
      future?F.speedButton(intervals[item+1],cost,gate):F.cost(cost);
    const b=button(label,()=>buy({type,item}),type+'-'+item);
    b.disabled=!!(owned||gate||cost>v.stars);
    attr(b,'aria-label',prop?F.lasting(name)+F.dot+F.keptLevels(v.lasting[item])+F.dot+F.cost(cost):
      [F.buy+' '+name,note,F.cost(cost),gate].filter(Boolean).join(F.dot));
    if(prop){
      const effect=F.retain(keptLevels(v.gear[item],v.lasting[item]+1),v.gear[item],name);
      attr(b,'aria-label',b.getAttribute('aria-label')+F.dot+effect);
      data(b,'keeps',effect);
      levels.append(b);
    }
    else if(repeat)repeats.append(b);
    else if(future){
      flag(products[0],'speeds',true);
      products[0].append(b);
    }else products.push(row(name,gate||note,b));
  }
  if(repeats.children.length>1)products.push(repeats);
  $('wares').replaceChildren(...products,levels);
  text($('owned'),ownedNames.length?F.owned(ownedNames):'');
  write($('owned'),'hidden',!ownedNames.length);
}
// Quote a real show and the incremental multiplier, including all other
// records. Even below six sparks, quote the first available record.
export function openingButton(v,n){
  const r=v.jobs[n-1].rehearsal;
  return F.openButton(number(partEchoes(v,n)),number(r.forecast.now.gain?r.points:r.forecast.requirement));
}
export function opening(v,n,work){
  const j=v.jobs[n-1],r=j.rehearsal,f=r.forecast;
  const gain=f.now.gain||f.next.gain;
  const points=f.now.gain?r.points:f.requirement;
  const jobs=v.jobs.slice();
  jobs[n-1]={...j,rehearsal:{...r,record:r.record+gain}};
  const ratio=rate({...v,jobs})/v.perSecond;
  const fill=f.canReset?'100%':100*r.points/f.requirement+'%';
  if(!work)return {ratio,fill};
  const quote=tellingQuote(v,{...work,job:n,openingRate:v.perSecond});
  const lines=[F.source(W.stageNames[n-1],number(quote.points),work.fair?null:work.usual),
    (f.canReset?F.nextRecord:F.spark)(number(r.points),number(Math.ceil(f.next.amount)))+F.dot+F.recordGain(gain,ratio),
    F.openCost(number(partEchoes(v,n)),number(points))];
  const left=Math.ceil(f.requirement-r.points);
  const price=number(partEchoes(v,n));
  const line=f.canReset?F.openingPrice(ratio,price):f.now.gain?F.shortBy(number(Math.ceil(partEchoes(v,n)-v.echoes))):F.openingWait(left,quote.points>0?Math.ceil((f.requirement-r.points)/quote.points):0);
  return {lines,ratio,fill,line};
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
    const el=row(W.glossary[key],key==='helpers'?schoolHint(v):i===2?F.listenerHelp:i===0?v.completed>1?F.stageHelp:W.coinHelp[0]:W.coinHelp[W.coins.indexOf(W.glossary[key])]);
    el.dataset.entry=key;
    if(key===entry)el.dataset.current='yes';
    list.push(el);
  });
  list.push(row(W.pace,W.nextPace));
  if(v.schools)list.push(row(W.passage.cover,W.passage.coverRule));
  if(v.encores>=3)list.push(row(W.passage.review,W.passage.reviewRule));
  if(!v.encores && v.forecasts.encore.ready && h.unlocked.includes('forecast'))list.push(row(F.rungs.encore,F.meaning.encore));
  if(v.encores){
    list.push(row(F.names.stars,F.starRule),row(F.tricks,F.trickNote),row(F.propBuyer,F.autoBook(autoSeconds(v))));
    for(const k of Object.keys(F.rungs))if(v[k+'s'] || v.forecasts[k].ready)list.push(row(F.rungs[k],F.meaning[k]));
    list.push(row(F.holdShort,F.holdHint),row(F.rateKey,F.rateGuide));
    list.push(row(F.afterReset,F.burst));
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
    list.push(row(F.record(W.stageNames[i],Math.max(j.showBest||0,Math.round(100*Math.max(...j.takes.map(t=>scriptQuality(j.job,t))))),j.rehearsal.record),''));
  }
  if(!v.completed)list.push(nodes('small',F.firstRecord));
  $('archive').replaceChildren(...list);
  if(entry)return list.find(el=>el.dataset.entry===entry);
}

export function helperLabel(el,n,student,rate){
  if(!student){text(el,'');return;}
  const label=F.helper(n-1)+' '+F.rate(number(rate));
  const icon=el.children[0]?.dataset.portrait===String(n)?el.children[0]:null;
  if(text(el,label) || !icon)el.prepend(icon??face(n,student.quality));
}
