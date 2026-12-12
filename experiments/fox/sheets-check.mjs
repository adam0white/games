// Traverse the installed page, including generated ticket rows. No layout
// engine here. shots.mjs checks the browser's actual paint and hit boxes.
import assert from 'node:assert/strict';
import {page,tree,trace,through} from './harness.mjs';
import {freshHouse,oldSave} from './fixtures.mjs';
import {act,step,offline,rate,view,awayLimit,WATCH_TOUR,scriptQuality,restore,enrol} from './sim.js';
import {words as W} from './text.js';

import {create as moon} from './jobs/moon/rules.js';
import {radius} from './jobs/moon/theatre.js';
import {wind,windowAt} from './jobs/moon/lesson.js';

const clock=Date.now,old=oldSave();
let now=old.at;
Date.now=()=>now;
const load=(data,w=414,h=774)=>page(w,h,JSON.stringify(data));
const company=p=>p.state().run.company;
const hit=(p,id)=>{p.press(id);p.idle();};
const visible=(p,id)=>!p.get(id).hidden;
const controls=(p,id)=>tree(p.get,id).filter(r=>r.control);
function arrival(p) {
  let presses=0;
  for(;;){
    const id=p.get('returnChart').open?'closeChart':p.get('sheet').open?'back':
      visible(p,'paper')?(visible(p,'unfold')?'unfold':'spot'):
      visible(p,'inspection')?'resume':visible(p,'rooms')?(visible(p,'close')?'close':'dismiss'):
      visible(p,'pocket')?'shutShop':null;
    if(id) {
      assert.ok(++presses<=1,'stacked arrival at '+id);
      hit(p,id);
    } else if(!presses) {
      p.frames(24);
      if(visible(p,'paper') || p.get('returnChart').open || visible(p,'rooms') || visible(p,'pocket'))continue;
      break;
    } else break;
    p.frames(24);
  }
  assert.ok(visible(p,'house') && visible(p,'playNext') && !p.get('playNext').disabled);
  assert.ok(controls(p,'places').length<=4);
  hit(p,'nell');
  assert.equal(p.get('house').dataset.room,'company');
  hit(p,'dismiss');
  return presses;
}
function leave(p,seconds) {
  document.hidden=true;document.fire('visibilitychange');
  now+=seconds*1000;
  document.hidden=false;document.fire('visibilitychange');p.idle();
}
const a=await load(old),base=a.state();
assert.equal(base.run.company.completed,3);
assert.equal(a.get('house').dataset.room,'');
const migrated=arrival(a);
const armed=structuredClone(base);
armed.run.company.paused.wicks=false;
armed.run.company.orders.encore={when:'gain',value:1};
const session=await load(armed);
hit(session,'wicks');
assert.ok(visible(session,'pocket'));
const start=company(session);
leave(session,35*60);
const paid=company(session);
assert.ok(Math.abs(paid.work-start.work-1800)<1e-6);
assert.equal(paid.completed,start.completed);
assert.ok(!visible(session,'rooms')&&!visible(session,'pocket'));
assert.match(session.get('earlyReturn').textContent,/30 minutes/);
const resumed=arrival(session);
console.log('PASS 414×774 dismissals · migrated',migrated,'· after 35 minutes',resumed);
now=old.at;
const reload=structuredClone(base);
reload.run.company.version='0.17.0';
reload.at-=8*3600000;
const capped=await load(reload);
assert.ok(Math.abs(company(capped).work-base.run.company.work-1800)<1e-6);
const again=await load(capped.state());
assert.equal(company(again).work,company(capped).work);
assert.equal(again.get('earlyReturn').dataset.credit,'');
// A tab restored in the background must not cash one absence twice.
const background=await page(414,774,JSON.stringify(reload),'',true);
now+=35*60000;
document.hidden=false;document.fire('visibilitychange');
assert.ok(Math.abs(company(background).work-base.run.company.work-1800)<1e-6);
now=old.at;
assert.equal(WATCH_TOUR,1);
const home=await freshHouse(),fresh=home.state(),s=fresh.run.company;
function closed(stage) {
  assert.equal(awayLimit(s),0,stage);
  const before=structuredClone(s);
  offline(s,8*3600,assert.fail,assert.fail);
  assert.deepEqual(s,before,stage);
}
step(s,300-s.work);closed('minute five');
const silent=await load({...fresh,at:now-8*3600000});
assert.equal(company(silent).lifetime,s.lifetime);
assert.ok(!silent.get('earlyReturn').dataset.credit);
leave(silent,8*3600);
assert.equal(company(silent).lifetime,s.lifetime);
assert.ok(!silent.get('earlyReturn').dataset.credit);
now=old.at;
while(!view(s).forecasts.encore.canReset && s.work<20000)step(s,30);
assert.ok(act(s,{type:'encore'}));
closed('first bow');
const bird=base.run.company.jobs[1].takes[0];
assert.ok(act(s,{job:2,parts:bird.parts,style:bird.style}));enrol(s.jobs[1]);
assert.ok(act(s,{type:'reveal',job:2}));
while(!view(s).forecasts.tour.canReset && s.work<100000)step(s,60);
assert.ok(view(s).forecasts.tour.canReset);
closed('qualified for the first tour');
// Reuse the real Bird recording to open this exact pre-tour state in the host.
const ticket=structuredClone(fresh);
ticket.run.roles[2]=base.run.roles[2];
ticket.run.copied.push(2);
for(const k of ['forecast','encore','tourChoice','tour','bird'])
  if(!ticket.run.unlocked.includes(k))ticket.run.unlocked.push(k);
const performance=await load({...ticket,at:now-8*3600000});
assert.equal(company(performance).lifetime,s.lifetime);
assert.ok(!performance.get('earlyReturn').dataset.credit);
const lines=trace(()=>performance.click('tour'));
hit(performance,'numbers');
assert.doesNotMatch(performance.get('rates').textContent,/waiting/i);
assert.doesNotMatch(lines.filter(([op])=>op==='fillText').map(x=>x[1]).join(' '),/waiting/i);
hit(performance,'loft');
assert.equal(performance.get('cameBack').textContent,W.watchTitle);
assert.ok(performance.get('returnChart').open);
assert.match(tree(performance.get,'returnChart')[0].label,/30 minutes/);
hit(performance,'closeChart');
assert.equal(awayLimit(company(performance)),1800);
assert.ok(act(s,{type:'tour',venue:'loft'}));
assert.equal(awayLimit(s),1800);
const expected=step(structuredClone(s),1800);
offline(s,8*3600);assert.deepEqual(s,expected);
assert.equal(s.completed,2);
assert.ok(!view(s).forecasts.school.canReset);
assert.ok(act(s,{type:'buy',item:'wicks'}));
assert.equal(awayLimit(restore(structuredClone(s))),3600);
console.log('PASS 8 h closed · minute five, first bow, ticket ready 0 s · toured 1800 s · bought Light 3600 s');

const data=structuredClone(base),c=data.run.company;
Object.assign(c,{echoes:895000,applause:2,bookings:2});
c.jobs[0].rehearsal.points=30000;
const actions=new Set(['dismiss','close','shutShop','closeBook']);
const audited=new Set();
let maxWords=0;
function audit(p,root,label) {
  const list=tree(p.get,root);
  assert.ok(list.length,'missing '+label);
  const text=list[0].label;
  const words=text.match(/[\p{Letter}\d]+(?:[.’']\w+)*/gu)?.length??0;
  const count=list.filter(({el,control})=>{
    if(!control || actions.has(el.id) || el.id==='back' && el.textContent===W.close)return false;
    const target=el.getAttribute('aria-controls');
    if(!target)return true;
    assert.ok(p.get(target)?.hidden && el.getAttribute('aria-expanded')==='false',el.id+' must start folded');
    return false;
  }).length;
  assert.ok(count<=2,'too many actions '+text);
  assert.ok(words<=40,'too many words '+words+' '+text);
  assert.doesNotMatch(text,/undefined|NaN|×|%|\d\s*\/\s*\d/);
  assert.ok(list.some(({el})=>/\d/.test(el.textContent) &&
    (el.classList.contains('figure') || el.id==='usedScore')),'missing figure '+label+' '+text);
  for(const {el} of list){
    const line=el.textContent;
    for(const m of line.matchAll(/\d+(?:[.,]\d+)*(?:[KMBT]|e[+-]?\d+)?/g)){
      const before=line.slice(0,m.index),after=line.slice(m.index+m[0].length);
      const unit=/^\s+(?:of 100|(?:more )?(?:echoes|echo|levels?|stars?|brass stars?|applause|tickets?|bookings?|records?|pupils?|new hands?|settings?|pages?|listeners?))\b/i;
      assert.ok(unit.test(after) || m[0]==='100' && /\d of $/.test(before) ||
        el.dataset.coin!=null,'bare number '+line);
    }
  }
  maxWords=Math.max(maxWords,words);audited.add(label);
}
for(const id of ['troupe','nell','spools','brass','classroom','curtain','encore','tour','school','open',
  'wicks','cloth','seats','settings','history']){
  const p=await load(data,320,568);
  if(id==='history')hit(p,'settings');
  p.click(id);
  const root=p.get('sheet').open?'sheet':visible(p,'pocket')?'pocket':'rooms';
  audit(p,root,id);
  if(id==='troupe'){
    const extra=document.createElement('button');extra.textContent='Do more';
    p.get('frontActions').append(extra);
    assert.throws(()=>audit(p,root,id),/too many actions/);
    extra.hidden=true;
    p.get('roomName').textContent='moon '.repeat(41);
    assert.throws(()=>audit(p,root,id),/too many words/);
    p.get('roomName').textContent='Moon 77';
    assert.throws(()=>audit(p,root,id),/bare number/);
  }
}
for(const id of ['encore','tour','school','open']){
  const waiting=structuredClone(data),s=waiting.run.company;
  if(id==='open')s.jobs[0].rehearsal.points=0;
  else s[id].gross=0;
  const p=await load(waiting);p.click(id);
  assert.ok(p.get('reset').disabled);
  audit(p,'rooms',id+' blocked');
}
for(const give of [false,true]){
  const copy=structuredClone(data),j=copy.run.company.jobs[0];
  if(give)assert.ok(act(copy.run.company,{type:'assign',job:1,id:j.takes[0].id}));
  const p=await load(copy);
  hit(p,'spools');
  const draw=trace(()=>hit(p,'tape'));
  assert.ok(draw.filter(([op])=>op==='lineTo').length>=600);
  const text=id=>p.get(id).textContent;
  audit(p,'rooms','comparison');
  assert.equal(text('roomHelp'),W.nanCompare);
  assert.equal(text('usedName'),'Nell uses this');
  assert.equal(text(give?'newMark':'usedMark'),'Better');
  assert.ok(visible(p,give?'assign':'cancel') && !visible(p,give?'cancel':'assign'));
  if(give)assert.equal(text('newName'),'Your new one');
  const best=j.takes.toSorted((a,b)=>scriptQuality(1,b)-scriptQuality(1,a))[0];
  const price=Number.parseFloat(text(give?'newRate':'usedRate'));
  assert.ok(price>Number.parseFloat(text(give?'usedRate':'newRate')));
  hit(p,'prior');assert.equal(p.get('oldTellings').children.length,1);
  hit(p,give?'assign':'cancel');
  assert.equal(company(p).jobs[0].take.id,best.id);
  assert.equal(+rate(company(p)).toFixed(2),price);
  const q=await load(p.state());
  assert.equal(company(q).jobs[0].take.id,best.id);
  q.click('tape');assert.equal(q.get('roomHelp').textContent,W.compareHelp);
  const seen=q.get('pair').dataset.pair;
  hit(q,'prior');
  q.get('oldTellings').children[0].click();q.idle();
  assert.notEqual(q.get('pair').dataset.pair,seen);
  assert.ok(q.get('oldTellings').hidden);
  assert.equal(q.get('newName').textContent,W.older);
  audit(q,'rooms','earlier telling');
  hit(q,'dismiss');
  assert.equal(company(q).jobs[0].take.id,best.id);
  assert.equal(q.get('house').dataset.room,'');
}
console.log('PASS higher and lower comparisons, Nan once, two hand lines, correct rate and saved choice');
// Reproduce the high score with a small leftward miss on the phone.
const result=await page(414,774);
hit(result,'begin');through(result);
const set=moon({mode:'take',seed:12,set:result.state().run.set}).view().set;
result.event('down',207);
for(let t=1;t<=set.third;t++){
  result.event('move',207+(windowAt(set,t)-wind(set,t))*radius(414,774));
  result.frame();
}
result.event('up',207);result.frames(82);through(result);
assert.match(result.get('verdict').textContent,/^93 of 100/);
assert.equal(result.get('kind').textContent,'A fine telling');
assert.match(result.get('fault').textContent,/left of ring/i);
assert.ok(visible(result,'kind') && visible(result,'fault'));
console.log('PASS 93 of 100 · fine telling first, leftward miss second');
// The Moon uses the score screen, other jobs use the separate result
// screen. Exercise the live Moon path so an old result cannot select it.
const redo=await load(base);
const original=company(redo).jobs[0].take.id;
redo.click('retake');through(redo);
const route=moon({mode:'take',seed:12,set:redo.state().run.set}).view().set;
const x=t=>207+(windowAt(route,t)-wind(route,t))*radius(414,774);
redo.event('down',207);
for(let t=1;t<=route.third;t++){redo.event('move',x(t));redo.frame();}
redo.event('up',x(route.third));redo.frames(82);through(redo);
assert.equal(company(redo).jobs[0].take.id,original);
assert.match(redo.get('verdict').textContent,/^100 of 100/);
assert.equal(redo.get('nextAction').textContent,W.compareNow);
hit(redo,'nextAction');
audit(redo,'rooms','live retake');
assert.equal(redo.get('newName').textContent,'Your new one');
assert.ok(+parseFloat(redo.get('usedRate').textContent)>=rate(base.run.company));
const promised=parseFloat(redo.get('newRate').textContent);
hit(redo,'assign');
assert.equal(+rate(company(redo)).toFixed(2),promised);
assert.equal(company(redo).jobs[0].student.best,1);
assert.notEqual(company(redo).jobs[0].take.id,original);
console.log('PASS played 100 of 100 → Compare → Give Nell · quoted rate paid');
console.log('PASS',audited.size,'sheet states · at most',maxWords,'words · third action, 41 words and bare number rejected');
Date.now=clock;
