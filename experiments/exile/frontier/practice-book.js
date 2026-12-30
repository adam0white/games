// This page is built from the current traveller's own report. Keep the
// underlying run, beliefs, health and absolute skill levels on the host.
import { disciplines, stride, harvestTime, buildTime, guardCost, orderRate, workmanship, duration, oarCost, healing,
  riverSafety, safetyName, rainRate } from './training.js';
import { button, esc, icon } from './icons.js';

const symbols={trail:'compass',saddle:'horse',bench:'craft',works:'hammer',field:'grain',trade:'coin',defence:'shield',sea:'sail',care:'health'};
const first={training:{skills:{}}};
const rate=(now,start)=>100*(now/start-1);
function change(delta,label){
  if(delta<=0)return 'Just started';
  return (delta<1?'Under 1':Math.round(delta))+'% '+label;
}

function result(p,key){
  switch(key){
    case 'trail':case 'saddle':{
      const rider=key==='saddle';
      return change(rate(stride(p,rider),stride(first,rider)),'faster');
    }
    case 'field':return change(-rate(harvestTime(p),harvestTime(first)),'less time on land');
    case 'works':return change(-rate(buildTime(p),buildTime(first)),'less time to build');
    case 'defence':return riverSafety(p)?change(100*(1-rainRate(p)),'less wet in rain'):
      change(100*(1-guardCost(p)),'less stamina to block');
    case 'trade':return change(rate(orderRate(p),orderRate(first)),'higher order rate before rounding');
    case 'sea':return change(100*(1-oarCost(p)),'less stamina to row');
    case 'care':return healing(p)?'Medicine restores '+healing(p)+' more health':'Just started';
    case 'bench':return workmanship(p)>0?'Better odds of fine gear':'Just started';
  }
}
export function feelingLine(p){
  return {hungry:'I need a meal.',spent:'I’m worn out. I need sleep.',tired:'I could use some sleep.'}[p.training?.feeling];
}
function progress(p){
  const log=p.training;
  if(!log)return '';
  const done=Object.keys(disciplines).filter(k=>log.skills[k]);
  const pending=p.pendingPractice||[];
  if(!done.length&&!pending.length)return '';
  const minutes=done.reduce((sum,k)=>sum+log.skills[k].minutes,0);
  const title='Practice <span>'+duration(minutes)+'</span>';
  return {log,done,pending,title,cue:feelingLine(p)};
}
export function practiceLink(p,selected){
  const report=progress(p);
  if(!report)return '';
  const {title,cue,pending}=report;
  const line=cue||(pending.length?'In progress':'');
  return button(selected===undefined?'readSection':'inspect',
    '<span>'+title+(line?'<em>'+esc(line)+'</em>':'')+'</span>'+icon('next',15),
    {css:'practiceLink',value:'practice',icon:'clock',size:18,active:selected});
}
export function practiceBook(p,party=false){
  const report=progress(p);
  if(!report)return '';
  const {log,done,pending,title,cue}=report;
  const name=k=>k==='defence'&&riverSafety(p)?safetyName:disciplines[k];
  const names=pending.map(name);
  const waiting=pending.length?'<p>In progress · '+esc(names.join(', '))+
    (party?'.':'. Close the menu to resume time.')+' Updates every 30 in-game minutes.</p>':'';
  // Keep the latest credit on the skill row. The first lesson would just repeat the totals.
  const different=p.lastPractice&&done.some(k=>p.lastPractice[k]!==log.skills[k].minutes);
  const rows=done.map(key=>{
    const river=key==='defence'&&riverSafety(p);
    const last=p.lastPractice?.[key];
    const gain=different&&last!==undefined?'<span class="lastPractice"> · last gain '+(last?duration(last):'under 1 min')+'</span>':'';
    return '<li>'+icon(river?'anchor':symbols[key],20)+'<b>'+name(key)+'</b><span>'+
      duration(log.skills[key].minutes)+gain+'</span><small>'+result(p,key)+'</small></li>';
  }).join('');
  return '<section class="practiceBook"><h2>'+title+'</h2>'+waiting+
    (rows?'<ul>'+rows+'</ul>':'')+(cue?'<p>'+esc(cue)+' Food and rest help me learn.</p>':'')+'</section>';
}
