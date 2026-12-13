// Owner's phone session, 0.22.0. Observe the page, its saved state and the
// amounts the rules actually credit. Real DOM geometry is checked in shots.
import assert from 'node:assert/strict';
import {create,act,step,enrol,restore,learningStage,adoptBest,bestSections} from './sim.js';
import {learn,credited} from './take.js';
import {deal,improved,destinations} from './guide.js';
import {page,through,watch} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
import {handFor} from './page-bot.mjs';
import {words as W} from './text.js';
import {list} from './test-roster.mjs';

const saves=await reviewSaves();
async function load(data){
  const p=await page(414,725,JSON.stringify({...data,at:Date.now()}));
  through(p);p.frames(30);through(p);return p;
}
const ready=saves['bird-tour-ready'].save;
const part=n=>n===1?create(12):structuredClone(saves[n===2?'after-bow':list[n-1]+'-unlocked'].save.run.company);
function record(s,n,parts,source){
  assert.ok(act(s,{job:n,parts,style:[.1],archive:source}),list[n-1]);
  return s.jobs[n-1].last;
}
for(let n=1;n<=9;n++){
  const s=part(n),j=s.jobs[n-1];
  assert.equal(s.completed,n-1);
  assert.equal(j.student==null,true);
  s.choices=0;
  const first=record(s,n,[.65,.65]);
  enrol(j,false,true);
  const start=j.student.quality, end=j.student.target;
  assert.ok(start>0 && start<first.quality*.5);
  assert.ok(Math.abs(start-first.quality*(n===1?.30:.25))<1e-10);
  step(s,12);
  const fraction=(j.student.quality-start)/(end-start);
  assert.ok(fraction>.05 && fraction<.08);
  learn(j.student,[first],0,true);
  assert.ok(j.student.quality>start+fraction*(end-start) && j.student.quality<end);
  j.student.quality=j.student.target;
  const caught=credited(j.student), better=record(s,n,[.95,.95],'production');
  adoptBest(s);
  assert.equal(j.take.id,first.id);
  assert.ok(act(s,{type:'assign',job:n,id:better.id,teach:true}));
  assert.equal(credited(j.student),caught);
  assert.ok(j.student.target>caught);
  step(s,12);
  assert.ok(Math.abs((j.student.quality-caught)/(j.student.target-caught)-fraction)<1e-9);
  assert.ok(j.student.quality<j.student.target);
  assert.equal(restore(JSON.parse(JSON.stringify(s))).jobs[n-1].student.quality,j.student.quality);
  assert.ok(W.firstGoal(n,0).includes('0 of 1') && W.partGoal[n-1].length>10);
  for(const id of [list[n-1],'helper'+n])assert.equal(W.beats[id].length,2);
}
console.log('PASS 9 unlocks · worse on arrival, time + lessons, caught up, reassigned without a jump, same learning curve, reload');
{
  const s=part(8),j=s.jobs[1];
  s.choices=2;
  const a=record(s,2,[1,.93],'production'),b=record(s,2,[.93,1],'take');
  for(let i=0;i<12;i++)record(s,2,[.35,.44],'take');
  assert.ok(j.takes.some(t=>t.id===a.id) && j.takes.some(t=>t.id===b.id));
  assert.equal(learningStage(s),1);
  const first=j.takes[0];
  first.parts=[.2,.2];first.quality=.2;
  j.take=first;j.student=null;enrol(j,false,true);
  s.choices=3;
  const before=j.student.quality;
  const earlier={...s,job:7};
  assert.equal(learningStage({...earlier,tours:0}),1);
  assert.equal(learningStage(earlier),2);
  adoptBest(earlier);
  assert.equal(j.take.id,a.id);
  assert.equal(j.student.quality,before);
  assert.equal(act(earlier,{type:'assign',job:2,id:b.id,teach:true}),false);
  adoptBest(s);
  assert.equal(learningStage(s),3);
  assert.deepEqual(j.student.sections,bestSections(j));
  assert.deepEqual(j.student.sections.ids,[a.id,b.id]);
  assert.ok(j.student.target>Math.max(...j.takes.map(t=>t.quality)));
  assert.equal(j.student.quality,before);
  const restored=restore(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(restored.jobs[1].student.sections.ids,[a.id,b.id]);
  assert.equal(restored.jobs[1].takes.length,j.takes.length);
}
const walk=async p=>{
  const hand=handFor(p.state(),414,725,p.event);
  for(let i=0;i<24000 && p.get('card').hidden;i++){hand();p.frame();through(p);}
  assert.ok(!p.get('card').hidden);
  return p.state().run;
};
{
  const p=await load(ready),rate=p.get('wallet').children[0].children[2];
  for(let i=1;i<=245;i++){
    p.frame();
    assert.equal(p.get('wallet').children[0].children[2],rate);
    assert.ok(rate.textContent.startsWith('+'));
  }
  const old=deal({before:10,after:9,sameProps:12,gain:4});
  assert.equal(old.verdict,'Earn 10% less at first, more once props are rebuilt.');
  assert.equal(improved(old,{...old,reward:4.9}),false);
  assert.ok(improved(old,{...old,reward:5}) && improved(old,{...old,ratio:1.01}));
}
// Check the saved sources of the mixed example on both sides of a reload.
{
  const data=structuredClone(saves['towns-unlocked'].save),run=data.run;
  run.job=2;
  const s=run.company, j=s.jobs[1], book=run.roles[2];
  const tape=book.library[j.take.id],set=book.sets[j.take.id];
  s.choices=3;
  const left=record(s,2,[1,.86,1],'production'),right=record(s,2,[.86,1,1],'take');
  for(const t of [left,right]){
    book.library[t.id]=tape;
    book.sets[t.id]=set;
  }
  adoptBest(s);
  const p=await load(data);
  p.click('bird');p.click('retake');through(p);
  const current=(await walk(p)).company.jobs[1];
  p.press('go');through(p);
  // Economy was already perfect on the first flight. It wins the tie.
  assert.equal(j.takes[0].parts[2],1);
  const sources=[left.id,right.id,j.takes[0].id];
  assert.deepEqual(current.student.sections.ids,sources);
  const q=await load(p.state());
  assert.deepEqual(q.state().run.company.jobs[1].student.sections.ids,sources);
}
console.log('PASS Towns · mixed example retains all three source recordings');
// Dispatch the routing table through the actual theatre control. Each target
// is exercised on a separate reload so stale menus can't make a test pass.
// Read this mapping independently of the dispatch table. Moving a label to
// another still-valid action must fail even when both actions have handlers.
const expected={
  encore:'bowReady forecast encore orders recovery repeatencore verdict',
  tour:'tourReady tourChoice repeattour',school:'schoolReady class repeatschool',
  open:'openReady open repeatopen',wicks:'wick shopHelp counter',buyer:'buyer',auto:'auto',
  cloth:'cloth',seats:'seats',part:'newJob lesson bird',teach:'passRod teacher',
  income:'pay thread',tellings:'reels compare',
  helper:'copy factor pupils moreSkill',manager:'best sections',watch:'watch',
  practice:'retake retryOffer beatScore moon',show:'production invitations timing hard pace',
  trick:'trick stars needStars tricks'
};
const routes=Object.keys(expected);
const expectedAction=Object.fromEntries(routes.flatMap(to=>expected[to].split(' ').map(k=>[k,to])));
assert.deepEqual(destinations,expectedAction);
assert.throws(()=>assert.deepEqual({...destinations,tourReady:'encore'},expectedAction));
for(const k of Object.keys(W.introAids))assert.ok(expectedAction[k],k);
for(const id of Object.keys(W.lessons))assert.ok(destinations[id],id);
for(const to of routes){
  const data=structuredClone(to==='part'?saves['after-bow'].save:saves['night-unlocked'].save);
  if(to==='trick' && !data.run.unlocked.includes('trick'))data.run.unlocked.push('trick');
  const p=await load(data);
  const notice=p.get('sale');
  notice.hidden=false;
  assert.equal(notice.tag,'button');
  assert.ok(notice.handlers.has('click'));
  notice.dataset.to=to;notice.disabled=false;
  p.press('sale');through(p);
  const room=p.get('house').dataset.room, current=p.get('house').dataset.page;
  if(['encore','tour','school'].includes(to)){
    assert.equal(room,'curtain',to);
    assert.equal(p.get('reset').dataset.target,to);
  }else if(['wicks','cloth','seats','income'].includes(to)){
    assert.equal(current,'stage');assert.ok(!p.get(to).hidden);
  }else if(['practice','show','teach'].includes(to)){
    assert.equal(p.state().run.mode,to==='show'?'production':'take');
    assert.equal(p.get('stage').dataset.scene,'play',to);
  }else if(['buyer','trick','auto'].includes(to))assert.equal(room,'stars',to);
  else if(to==='open')assert.ok(!p.get('openingRow').hidden);
  else if(to==='manager')assert.equal(current,'manager');
  else if(['part','tellings'].includes(to))assert.equal(current,'parts');
  else assert.equal(current,'school',to);
}
{
  const p=await load(ready);
  p.click('settings');
  const shown=()=>p.get('choices').children.map(b=>b.dataset.setting);
  assert.deepEqual(shown(),['look','motion','sound','pace']);
  p.press('advanced');
  assert.deepEqual(shown().filter(k=>k!=='windows'),['handed','haptics','narration','explanations']);
  p.press('advanced');assert.equal(shown().length,4);
}
console.log('PASS',Object.keys(destinations).length,'notice routes through',routes.length,'destinations, settings');
{
  const seen=[];
  const p=await load(ready);
  p.click('bird');p.click('retake');through(p);
  watch((get,labels)=>{
    for(const l of [...labels,get('moveCue').textContent])if(/push|undefined/.test(l))seen.push(l);
  });
  try{await walk(p);}finally{watch(null);}
  assert.ok(seen.includes(W.bird.economyCue),JSON.stringify([...new Set(seen)]));
  assert.ok(seen.some(t=>/^✓ [12] push/.test(t)) && !seen.some(t=>t.includes('undefined')));
  assert.match(W.bird.pushCount(3),/^− 3 pushes/);
  assert.ok(p.get('scores').children.some(el=>el.textContent.startsWith(W.bird.pushScore+' ')));
}
console.log('PASS rendered push cue, clean counts, penalty label and matching score part');

// A fresh VM is required to check a first handoff across a restart.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
execFileSync(process.execPath,[fileURLToPath(new URL('./pending-check.mjs',import.meta.url))],{stdio:'inherit'});
