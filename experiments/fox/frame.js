import {write,attr,data,css,flag} from './profile.js';
export {write,attr,data,css,flag};
import {advice,autoSeconds,speedCosts,intervals,partShares,partEchoes,tellingQuote,scriptQuality,resetQuote,rate,awayLimit,listeners,visitGain,settled,skillPercent,spareRate} from './sim.js';
import {portrait} from './auditorium.js';
import {coinImage} from './icons.js';
import {words as W} from './text.js';
import {stops,itinerary} from './navigation.js';

const F=W.frame;
export const items=['wicks','cloth','seats'];
export const keys=['echoes','listeners','applause','bookings','helpers','stars','records'];
export function number(n,digits=3){
  if(!n)return '0';
  const i=Math.max(0,Math.floor(Math.log10(Math.abs(n))/3));
  return i>=F.formatter.length?n.toExponential(2):Number((n/1000**i).toPrecision(digits))+F.formatter[i];
}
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
  return [Math.floor(v.echoes),paying?listeners(v):null,v.encores?v.applause:null,v.tours?v.bookings:null,
    v.apprentices||null,v.encores?v.stars:null,results||null];
}
export const nodes=(tag,text,cls)=>{
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  return el;
};
export function button(text,fn,key){
  const el=nodes('button',text);
  el.dataset.action=key;
  el.addEventListener('click',()=>{if(!el.disabled)fn(el);});
  return el;
}
function face(n,p=0){
  const c=nodes('canvas',null,'face');
  c.setAttribute('aria-hidden','true');
  c.width=c.height=88;
  portrait(c.getContext('2d'),44,44,40,n-1,p);
  return c;
}
// These controls own their text. Compare formatted values, never layout.
const labels=new WeakMap();
export function text(el,t){
  t=String(t??'');
  if(labels.get(el)===t)return false;
  labels.set(el,t);
  return write(el,'textContent',t);
}
function icon(el,key){
  css(el,'--symbol',coinImage(key));
  flag(el,'symbol',true);
}
export function pair(a,b){
  const el=nodes('div');
  el.append(nodes('strong',a),nodes('small',b));
  return el;
}
export function row(a,b,action){
  const el=nodes('div',null,'row');
  el.append(pair(a,b));
  if(action)el.append(action);
  return el;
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
    icon(slot,key);
    slot.append(nodes('b'),nodes('span'),nodes('em'));
    el.append(slot);
  }
  if(!el.dataset.bound){data(el,'bound','1');el.addEventListener('click',e=>go(e.target.closest?.('[data-slot]')?.dataset.slot||'echoes'));}
  const labels=[];
  write(el,'disabled',!bookReady(h));
  const totals=balances(v,h);
  totals.forEach((n,i)=>{
    const slot=el.children[i];
    const [count,unit,delta]=slot.children;
    data(slot,'blank',n==null?'yes':'');
    const flow=!i && v.jobs[0].student?F.rate(number(v.perSecond)):'';
    const word=n==null?'':W.glossary[keys[i]].toLowerCase();
    text(count,n==null?'':number(n));
    text(unit,word);
    text(delta,flow);write(delta,'hidden',!flow);
    if(word)labels.push([count.textContent,word,flow].join(' '));
  });
  // Echoes span two columns. Keep blank places before the last
  // earned cell, but never create rows for future balances.
  const end=totals.findLastIndex(n=>n!=null);
  for(const [i,slot] of [...el.children].entries())write(slot,'hidden',i>end);
  attr(el,'aria-label',labels.join(', ').trim());
}
function duration(seconds){
  return seconds==null?F.noTime:seconds<60?F.seconds(Math.ceil(seconds)):
    seconds<3600?F.minutes(Math.ceil(seconds/60)):F.hours(number(seconds/3600));
}
export function rungState(s,v,key,job,decision=advice(s)){
  const f=v.forecasts[key];
  const q=decision.quotes[key];
  const previous=key==='tour'?2:3;
  const needs=!f.ready?v.completed<previous && !v.solo && !(v.pair && key==='school')?
    F.finish(W.stageNames[previous-1]):F.gates[key]:F.threshold(number(Math.ceil(f.requirement)),keys[0]);
  const {best}=decision, worth=key===best;
  const next=F.nextGain(f.next.gain,F.units[key],number(Math.ceil(f.next.amount)),duration(f.next.seconds));
  const advice=worth?F.worth:!q?f.ready?F.notYet:F.requires(needs):
    best && decision.quotes[best].sameProps>q.sameProps?
      F.possible(F.rungs[best],number(decision.quotes[best].sameProps,4),number(q.sameProps,4)):
    F.waitGain(q.gain,F.units[key],number(q.sameProps,4),number(q.before,4));
  return {q,worth,needs,next,label:advice+F.dot+next,progress:Math.min(1,f.now.amount/f.next.amount)};
}
export function nextReset(ladder){
  const to=Object.keys(ladder).find(k=>ladder[k].worth);
  if(to)return {to,line:to==='encore'?F.bow(ladder[to].q.gain):F.rungs[to]+F.dot+F.worth};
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
  data($('stars'),'pays',v.bands.slice(0,v.completed).some(n=>n<3)?'yes':'');
  const c=$('curtain');
  for(const id of Object.keys(F.rungs))data(c,id,ladder[id]?.q?'yes':'');
  data(c,'worth',page==='stage' && next.some(r=>r.worth)?'yes':'');
  css(c,'--fill',100*Math.max(0,...next.map(r=>r.q?1:r.progress))+'%');
  for(const [id,k] of [['curtain','show'],['stars','stars'],['library','tellings']])icon($(id),k);
}
export function propRow($,v,item,i,q){
  const b=$(item),o=v.shop[item],cost=Math.ceil(o.price),n=Math.floor(v.echoes);
  const live=q?.rows[1];
  text($('prop'+i),F.propLevel(W[item],v.gear[item]+v.lasting[item]));
  text($('effect'+i),live?W.tileEffect(number(live.from),number(live.to)):F.max);
  const price=$(['wickPrice','clothPrice','seatPrice'][i]);
  const time=v.perSecond && (!v.auto[item] || v.paused[item]) ? Math.ceil((o.price-v.echoes)/v.perSecond):0;
  data(price,'short',number(cost));
  text(price,!o.max&&time>0?F.afford(time):number(cost));
  flag(price,'symbol',!!o.max||!time);
  css(price,'--symbol',coinImage(0));
  icon($('prop'+i),item);
  attr(b,'aria-label',[$('prop'+i).textContent,$('effect'+i).textContent,F.price(cost),!o.max&&time?price.textContent:''].join(' '));
  css(b,'--progress',Math.min(100,v.echoes/o.price*100)+'%');
  data(b,'ready',o.max?'yes':'');data(b,'cost',cost);data(b,'balance',n);
  data(b,'rate',v.perSecond);data(b,'missing',Math.max(0,cost-n));
}
export function helper(j){
  if(!j.student)return F.waiting(F.helper(j.job-1));
  return F.example(skillPercent(j.student));
}
export function partRows(v,limit,rates,current,choose){
  return v.jobs.slice(1).map((j,i)=>{
    const n=i+2, name=W.stageNames[n-1], locked=!j.playable || n>limit;
    const b=button(null,()=>choose(n),'part-'+n);
    b.className='row choice';write(b,'disabled',locked);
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
      const state=!j.take?F.due:j.rehearsal.forecast.recommended?F.readyOpen:
        gain>(settled(j)?15:0)?F.visit(gain):settled(j)?F.settledHelp(F.helper(n-1)):F.teaching(F.helper(n-1));
      b.append(pair(state,F.best(Math.round(best*100),number(rates[n-1]))));
    }
    return b;
  });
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
export function school($,s,v,rates,change,last){
  text($('schoolName'),F.names.school);
  text($('spares'),v.unplaced ? F.alone(v.unplaced,number(spareRate(s))) : F.placed);
  text($('budget'),F.budget(v.completed,v.apprentices));
  const posts=[...items,...v.jobs.slice(0,v.completed).map(j=>j.id)];
  if($('pupils').children.length!==posts.length){
    $('pupils').replaceChildren(...posts.map(k=>{
      const r=row('', '',button(F.remove,()=>change(k,-1),'remove-'+k));
      r.append(button(F.add,()=>change(k,1),'add-'+k));return r;
    }));
  }
  let primary=false;
  posts.forEach((k,i)=>{
    const n=v.places[k]??0;
    const [details,minus,plus]=$('pupils').children[i].children;
    const adding=!!v.unplaced;
    const m=n+1;
    const after=rate({...s,places:{...s.places,[k]:m}});
    const empty=i<3 && !s.gear[k] && !s.lasting[k];
    const canAdd=adding && !empty && after>v.perSecond;
    let digits=3;
    while(digits<9 && number(v.perSecond,digits)===number(after,digits))digits++;
    const effect=F.plusRate(number(v.perSecond,digits),number(after,digits));
    const extra=empty?F.needProp(W[k]):!adding?F.moveFirst:!canAdd?F.betterAlone:'';
    const speed=i>=3?F.dot+F.speed(number(1+.28*n),number(1+.28*m)):'';
    text(details.children[0],F.place(n,i<3?W[k]:W.stageNames[i-3]));
    text(details.children[1],effect+speed+(extra?F.dot+extra:''));
    write(minus,'disabled',!n);write(plus,'disabled',!canAdd);
    flag(minus,'primary',!primary&&!adding&&!!n);flag(plus,'primary',!primary&&canAdd);
    primary||=canAdd||(!adding&&!!n);
    for(const b of [minus,plus])attr(b,'aria-label',b.textContent+' '+details.children[0].textContent);
  });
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
export function ladder($,s,v,rungs,key,job,first){
  const q=rungs[key].q;
  const tour=key==='tour';
  const ticket=$('ticket');
  write(ticket,'hidden',false);
  for(const [i,id] of Object.keys(F.rungs).entries()){
    const el=$(id);
    write(el,'hidden',id===key || !rungs[id]);
    write(el.style,'order',String(i));
    data(el,'ready',rungs[id]?.q?'yes':'');
    if(id===key)write(ticket.style,'order',String(i));
    if(!el.hidden){
      const caption=F.rungs[id]+F.dot+rungs[id].label;
      css(el,'--fill',100*rungs[id].progress+'%');
      if(!el.children.length)el.replaceChildren(nodes('strong'),nodes('small'));
      text(el.children[0],caption);text(el.children[1],F.meaning[id]);
    }
  }
  text($('deal'),F.rungs[key]+F.dot+F.meaning[key]);
  text($('ruling'),rungs[key].label);
  const lasting=items.filter(k=>v.lasting[k]).map(k=>F.keeps(W[k],v.lasting[k])).join(F.dot);
  text($('keeps'),lasting);write($('keeps'),'hidden',!lasting);
  const unit=F.units[key], n={encore:v.applause,tour:v.bookings,school:v.apprentices}[key];
  const progress=rungs[key].progress;
  css($('ruling'),'--fill',100*progress+'%');
  data($('ruling'),'waiting',q?'':'yes');
  write($('terms'),'hidden',!q);write($('rates'),'hidden',!q);
  if(q){
    const values=[F.leave[key],F.keep,'+'+q.gain+' '+unit+F.dot+n+' → '+(n+q.gain)];
    const rates=[v.perSecond,q.after,q.sameProps].map(x=>F.bonus(number(x)));
    for(const id of ['terms','rates']){
      const el=$(id);
      if(!el.children.length)el.append(...F[id].map(name=>pair(name,'')));
      for(let i=0;i<F[id].length;i++)text(el.children[i].children[1],(id==='terms'?values:rates)[i]);
    }
  }
  data($('reset'),'target',key);
  write($('reset'),'hidden',!q||tour);
  write($('reset'),'disabled',!q||tour);
  text($('reset'),F.hold(F.rungs[key]));
  flag($('reset'),'primary',!tour && !!q);
  write($('venues'),'hidden',!tour||!q);
  for(const venue of ['loft','square']){
    const el=$(venue);
    write(el,'hidden',!tour||!q);
    write(el,'disabled',el.hidden);
    flag(el,'primary',!el.hidden && venue===(v.venue==='square'?'square':'loft'));
    if(el.hidden)continue;
    const quote=resetQuote(s,'tour',job,false,venue);
    text($(venue+'Name'),W[venue]);
    text($(venue+'Effect'),F.venue[venue]);
    text($(venue+'Rate'),F.bonus(number(quote.after))+' → '+F.bonus(number(quote.sameProps)));
    text(el,F.holdVenue(W[venue]));
    attr(el,'aria-label',F.hold(W[venue]));
  }
  write($('holdHint'),'hidden',!q || !first);
  text($('holdHint'),F.holdHint);
  const locked=!v.auto[key]&&!v.orders[key];
  write($('planOrder'),'hidden',locked);
  write($('ruleHelp'),'hidden',locked);
  text($('ruleHelp'),locked?'':F.when(key,v.orders[key]));
  toggle($('planOrder'),!!v.orders[key],v.orders[key]&&v.orders[key].when!=='peak'?F.custom:F.repeat);
  flag($('close'),'primary',!q);
}
export function stars($,v,h,role,play,buy){
  text($('trickTitle'),F.tricks+F.dot+F.trickNote);text($('starTitle'),F.starsBuy);
  const jobs=v.jobs.slice(0,v.completed);
  const fresh=jobs.findIndex(j=>!v.bands[j.job-1]);
  const pick=fresh>=0?fresh:jobs.findIndex(j=>v.bands[j.job-1]<3);
  flag($('close'),'primary',pick<0);
  $('tricks').replaceChildren(...jobs.map((j,i)=>{
    const score=role(j.job).best.trick, band=v.bands[i];
    const action=band===3?F.replay:F.play;
    const b=button(action,()=>play(j.job),'trick-'+j.job);
    b.classList.toggle('primary',i===pick);
    flag(b,'replay',band===3);
    b.setAttribute('aria-label',action+' '+F.trick(W.stageNames[i]));
    const r=row(F.trick(W.stageNames[i]),score?W.bestRun(score):F.unnamed,b);
    r.children[0].children[1].append(nodes('span',F.medal(band),band===3?'gold':''));
    return r;
  }));
  const products=[];
  function sell(name,n,owned,type,item,note=''){
    const b=button(F.buy,()=>buy({type,item}),type+'-'+item);
    b.disabled=n>v.stars;
    b.setAttribute('aria-label',F.buy+' '+name+F.dot+F.cost(n));
    products.push(row(name,note+(note?F.dot:'')+F.cost(n),owned?nodes('span',F.bought):b));
  }
  const hired=items.some(k=>v.auto[k]);
  if(h.buys || v.purchases && Object.values(v.purchases).some(Boolean) || hired)
    sell(F.propBuyer,v.licenses.props,hired,'props','props',F.autoNote(autoSeconds(v)));
  if(hired)for(const [i,cost] of speedCosts.entries()){
    const tier=v.autoTier??0;
    sell(F.fasterAuto,cost,i<tier,'faster',i,F.speedStep(intervals[i],intervals[i+1]));
    if(i>tier)products.at(-1).children[1].disabled=true;
  }
  if(v.tours)for(const key of Object.keys(F.rungs)){
    if(key==='school' && h.manual.school<3 && !v.auto.school)continue;
    sell(F.repeatBuy(F.rungs[key]),v.licenses[key]??v.licenses.tour,v.auto[key],'license',key);
  }
  for(const k of items)if(v.lasting[k]<100)sell(F.lasting(W[k],v.lasting[k]+1),v.shop[k].lasting,false,'lasting',k);
  $('wares').replaceChildren(...products);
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
  const quote=tellingQuote(v,{...work,job:n,openingRate:v.perSecond});
  const lines=[F.source(W.stageNames[n-1],number(quote.points),work.usual??0),
    (f.canReset?F.nextRecord:F.spark)(number(r.points),number(Math.ceil(f.next.amount)))+F.dot+F.recordGain(gain,number(ratio,6)),
    F.openCost(number(partEchoes(v,n)),number(points))];
  return {lines,fill:100*r.points/f.next.amount+'%'};
}
export function library($,v,h,story,entry,sample){
  const list=[],values=balances(v,h);
  list.push(nodes('h3',F.book[0]));
  for(const id of h.chapters){
    const b=button(W.replayScene,()=>story(id),'story-'+id);
    list.push(row(W.chapters[id][0],W.chapters[id][1],b));
  }
  const group=nodes('h3',F.book[1]);
  list.push(group);
  keys.forEach((key,i)=>{
    if(values[i]==null)return;
    const el=row(W.glossary[key],i===1?F.listenerHelp:i===0?v.completed>1?F.stageHelp:W.coinHelp[0]:W.coinHelp[W.coins.indexOf(W.glossary[key])]);
    el.dataset.entry=key;
    if(key===entry)el.dataset.current='yes';
    list.push(el);
  });
  if(v.encores){
    list.push(row(F.propBuyer,F.autoBook(autoSeconds(v))),row(F.repeat,F.repeatBook));
    if(v.schools)list.push(row(F.opening,F.openBook));
  }
  if(v.schools && sample)for(const j of v.jobs.slice(0,v.completed)){
    const {lines,fill}=opening(v,j.job,sample(j.job));
    const el=row(lines[0],lines[1]);
    const meter=el.children[0].children[1];
    flag(meter,'sparkMeter',true);css(meter,'--fill',fill);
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
    list.push(nodes('h3',F.book[2]));
    for(const who of [...W.guests,...W.moreGuests].slice(0,h.watchers))list.push(nodes('span',who));
  }
  list.push(nodes('h3',F.book[3]));
  if(v.encores)list.push(nodes('span',F.bowRecord));
  for(const [i,j] of v.jobs.slice(0,v.completed).entries()){
    list.push(nodes('span',F.record(W.stageNames[i],Math.round(100*Math.max(...j.takes.map(t=>scriptQuality(j.job,t)))),j.rehearsal.record)));
  }
  if(!v.completed)list.push(nodes('small',F.firstRecord));
  $('archive').replaceChildren(...list);
  if(entry)return list.find(el=>el.dataset.entry===entry);
}
