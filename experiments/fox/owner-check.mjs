// Owner's phone session, 0.22.0. Observe the page, its saved state and the
// amounts the rules actually credit. Real DOM geometry is checked in shots.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {create,act,step,enrol,restore,learningStage,adoptBest,bestSections,view,resetQuote} from './sim.js';
import {learn,credited} from './take.js';
import {aids,deal,improved,destinations,pairs} from './guide.js';
import {classicPage as page,through,watch} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
import {handFor} from './page-bot.mjs';
import {words as W} from './text.js';
import {list} from './test-roster.mjs';
import {balances} from './balances.js';

const saves=await reviewSaves();
async function load(data){
  const p=await page(414,725,JSON.stringify({...data,at:Date.now()}));
  through(p);p.frame();return p;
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
  const p=await load(ready),rate=p.get('wallet').children[0].children[1];
  assert.ok(!p.get('climb').hidden && !rate.hidden);
  const mutate=(el)=>{
    let value=el.textContent,t=0,changes=[];
    Object.defineProperty(el,'textContent',{get:()=>value,set:v=>{changes.push(t);value=v;}});
    return {time:i=>{t=i;},check(){for(let k=1;k<changes.length;k++)assert.ok(changes[k]-changes[k-1]>=60);return changes.length;}};
  };
  const count=mutate(rate);
  for(let i=1;i<=245;i++){
    count.time(i);p.frame();
    assert.equal(p.get('wallet').children[0].children[1],rate);
    assert.ok(!rate.hidden && rate.textContent.startsWith('+'));
  }
  assert.ok(count.check()<=5);
  const wall=document.createElement('div'),v=view(ready.run.company);
  const paint=t=>balances(wall,{...v,perSecond:t},true,'reduced',()=>{},[],null,t);
  paint(1);
  const force=mutate(wall.children[0].children[1]);
  for(let t=2;t<243;t++){force.time(t);paint(t);}
  assert.equal(force.check(),4);
}
console.log('PASS rate identity and write frequency · idle and changing every frame');
{
  const p=await load(ready);
  p.click('spools');p.press('readTale');
  assert.ok(p.get('sheet').open && !p.get('book').hidden);
  assert.ok(p.get('bookPurpose').textContent.includes(W.bookReward));
  const n=p.state().run.company.completed;
  for(let i=0;i<22 && !p.get('bookPurpose').textContent.includes(W.endStory);i++)p.press('readNext');
  assert.ok(p.get('bookPurpose').textContent.includes(W.endStory));
  p.press('readNext');assert.ok(!p.get('sheet').open);
  assert.equal(p.state().run.company.completed,n);
  assert.equal(p.get('house').dataset.room==='audition'||p.get('house').dataset.room==='recordings',true);
  assert.equal(p.state().run.company.jobs[1].take.id,ready.run.company.jobs[1].take.id);
}
for(const [item,buy] of [['wicks','lightWick'],['cloth','hangCloth'],['seats','addSeats']]){
  const data=structuredClone(ready);data.run.company.echoes+=100000;
  const p=await load(data);
  p.click(item);
  const lines=()=>['playerGain','playerLabel','helperGain','helperLabel','shopPrice','propPrice','autoCost','auto','shopNote',buy,'maxLight','maxSeats','maxScreen'].filter(id=>!p.get(id).hidden);
  const before=lines(),gain=p.get('playerGain'),old=gain.textContent;
  assert.ok(before.includes('helperGain') && before.includes('shopPrice') && before.includes('propPrice'));
  assert.match(p.get('helperGain').textContent,/→/);
  assert.match(old,/→/);p.press(buy);
  assert.deepEqual(lines(),before);
  assert.equal(gain,p.get('playerGain'));assert.notEqual(gain.textContent,old);
  assert.ok(p.get('shopRows').dataset.bought);
  if(!p.get('shopNote').hidden)assert.match(p.get('shopNote').textContent,/price · .*echoes → .*echoes/);
}
console.log('PASS optional story, result, all three fixed purchase sheets');
{
  const old=deal({before:10,after:9,sameProps:12,gain:4});
  assert.equal(old.verdict,'Earn 10% less at first, more once props are rebuilt.');
  assert.equal(improved(old,{...old,reward:4.9}),false);
  assert.ok(improved(old,{...old,reward:5}) && improved(old,{...old,ratio:1.01}));
  const p=await load(ready);
  assert.equal(p.get('climb').textContent,W.tourReady);
  p.press('climb');through(p);
  assert.equal(p.get('house').dataset.room,'curtains');
  const ticket=p.get('curtains').children.find(b=>b.dataset.ticket==='tour');
  assert.equal(ticket.dataset.focus,'yes');
  const rowVerdict=ticket.children[2].textContent;
  ticket.click();through(p);
  assert.ok(rowVerdict.startsWith(p.get('deal').textContent));
  const q=resetQuote(p.state().run.company,'tour',p.state().run.job,false,p.get('ticket').dataset.venue);
  assert.equal(p.get('deal').textContent,deal(q).verdict);
  p.press('close');p.frame();
  assert.ok(p.state().run.declined.tour);
  assert.notEqual(p.get('climb').textContent,W.tourReady);
  p.click('curtain');
  const rows=p.get('curtains').children.filter(b=>b.dataset.ready==='yes');
  assert.equal(rows.length,2);
  if(rows.length>1){
    const changes=rows.map(b=>{
      const q=resetQuote(p.state().run.company,b.dataset.ticket,p.state().run.job,false);
      return Math.round((q.after/q.before-1)*100);
    });
    for(const [i,b] of rows.entries())assert.equal(b.dataset.best==='yes',changes[i]===Math.max(...changes));
  }
  for(const row of rows)assert.match(row.children[2].textContent,/^Earn [0-9]+% (more|less)/);
}
for(const [name,to] of [['bow-ready','encore'],['school-ready','school'],
    ['after-bow','bird'],['night-unlocked','night']]){
  const p=await load(saves[name].save),goal=p.get('climb');
  assert.ok(!goal.hidden && !goal.disabled);
  if(['bird','night'].includes(to)){
    const n=list.indexOf(to)+1;
    assert.equal(goal.title || goal.textContent,W.firstGoal(n,0));
    if(goal.title)assert.equal(goal.textContent,W.briefGoal(n));
    assert.ok(goal.style['--fill']);
    p.press('climb');through(p);
    assert.ok(p.state().run.chapters.includes(to));
    assert.equal(p.state().run.mode,'learn');
    assert.equal(p.state().run.job,n);
  }else{
    p.press('climb');through(p);
    assert.equal(p.get('house').dataset.room,'curtains');
    assert.equal(p.get('curtains').children.find(b=>b.dataset.focus==='yes').dataset.ticket,to);
  }
}
const raw=structuredClone(ready);
raw.run.company.choices=0;
const j=raw.run.company.jobs[1];
for(const t of [...j.takes,j.take]){t.parts=t.parts.map(()=>.3);t.quality=.3;}
j.student=null;enrol(j,false,true);
for(const auto of [false,true]){
  const data=structuredClone(auto?saves['bite-unlocked'].save:raw);
  data.run.job=2;data.run.company.jobs[1]=structuredClone(j);
  data.run.company.choices=auto?3:0;data.run.storyAt=0;
  const p=await load(data);
  p.click('bird');p.click('retake');through(p);
  const run=await walk(p),b=run.company.jobs[1];
  assert.equal(p.get('verse').textContent,W.verses[data.run.verse%W.verses.length]);
  assert.equal(b.takes.length,j.takes.length+1);
  assert.equal(b.last.source,'take');
  assert.equal(p.get('teachNow').hidden,auto);
  if(!auto){
    assert.equal(b.take.id,j.take.id);
    p.press('teachNow');
    assert.ok(p.get('teachNow').hidden);
  }else assert.match(p.get('lessonNews').textContent,/Pip/);
  assert.equal(p.state().run.company.jobs[1].take.id,b.last.id);
  assert.ok(p.state().run.company.jobs[1].student.quality<b.last.quality);
  p.press('go');through(p);p.click('bird');p.click('perform');through(p);
  const show=(await walk(p)).company.jobs[1];
  assert.equal(show.last.source,'production');
  assert.equal(show.takes.length,b.takes.length+1);
}
console.log('PASS Bird Practice and Show kept, explicit and automatic selection, existing-save story, quiet decline');
// At Towns, keep two complementary records on the same movement tape.
// Observe the player's mark in Company and the sources on the next card.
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
  p.press('nell');through(p);p.frame();
  const target=p.get('targetScore');
  assert.ok(!target.hidden);
  assert.equal(target.style['--fill'],'100%');
  const mark=Math.round(100*Math.max(...j.takes.map(t=>t.quality)));
  assert.ok(mark<100);
  assert.equal(target.style['--mark'],mark+'%');
  p.click('bird');p.click('retake');through(p);
  const current=(await walk(p)).company.jobs[1];
  assert.equal(p.get('teachNow').hidden,true);
  assert.equal(p.get('lessonNews').hidden,false);
  // Economy was already perfect on the first flight. It wins the tie.
  assert.equal(j.takes[0].parts[2],1);
  const sources=[left.id,right.id,j.takes[0].id];
  assert.deepEqual(current.student.sections.ids,sources);
  const expected=['landing','rhythm','economy'].map((k,i)=>W.sourcePart(W.partName(k),sources[i]));
  assert.equal(p.get('lessonNews').textContent,W.sectionsLine(expected));
}
console.log('PASS Towns · a higher target than the marked best and named sources for three sections');
// Dispatch the routing table through the actual theatre control. Each target
// is exercised on a separate reload so stale menus can't make a test pass.
// Read this mapping independently of the dispatch table. Moving a label to
// another still-valid action must fail even when both actions have handlers.
const expected={
  encore:'bowReady forecast encore orders recovery repeatencore verdict',
  tour:'tourReady tourChoice repeattour',school:'schoolReady class repeatschool',
  open:'openReady open repeatopen',wicks:'wick buyer auto shopHelp counter',
  cloth:'cloth',seats:'seats',part:'newJob lesson bird',teach:'passRod teacher',
  parts:'hard pay pace thread',tellings:'reels compare',
  helper:'copy factor pupils moreSkill best sections watch',
  practice:'retake retryOffer beatScore moon',show:'production invitations timing',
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
  const notice=p.get('climb');
  assert.equal(notice.tag,'button');
  assert.ok(notice.handlers.has('click'));
  notice.dataset.to=to;notice.disabled=false;
  p.press('climb');through(p);
  const room=p.get('house').dataset.room;
  if(['encore','tour','school','open'].includes(to)){
    assert.equal(room,'curtains',to);
    assert.ok(p.get('curtains').children.find(b=>b.dataset.ticket===to && b.dataset.focus==='yes'),to);
  }else if(['wicks','cloth','seats'].includes(to)){
    assert.equal(p.get('pocket').dataset.item,to);
  }else if(['practice','show','trick','part'].includes(to)){
    assert.equal(p.state().run.mode,({practice:'take',show:'production',part:'learn'})[to]??to);
    assert.equal(p.get('stage').dataset.scene,'play',to);
  }else if(to==='tellings')assert.ok(['recordings','audition'].includes(room));
  else assert.equal(room,to==='parts'?'backstage':'company',to);
}
{
  const p=await load(ready);
  assert.ok(p.state().run.lessonsSeen.includes('trick'));
  assert.ok(!p.state().run.news.some(m=>m.kind==='aid' && m.id==='trick'));
  p.click('trick');through(p);
  assert.equal(p.state().run.mode,'trick');
}
{
  const p=await load(ready);
  p.click('settings');
  const shown=()=>p.get('choices').children.map(b=>b.dataset.setting);
  assert.deepEqual(shown(),['look','motion','sound','pace']);
  p.press('advanced');
  assert.deepEqual(shown(),['handed','haptics','narration','explanations','buying','layout']);
  p.press('advanced');assert.equal(shown().length,4);
}
const html=readFileSync(new URL('index.html',import.meta.url),'utf8');
const code=readFileSync(new URL('main.js',import.meta.url),'utf8');
const css=readFileSync(new URL('style.css',import.meta.url),'utf8');
assert.match(css,/button\[data-to\]:enabled:active/);
assert.match(css,/button\[data-to\]:enabled::after/);
assert.match(css,/button\[data-detail\].*::after/);
const {details}=await import('./guide.js');
const dynamic=new Set(['retry','go','perform','retake','moonTale','playNext','tryPart','readNext','back',
  'maxLight','maxSeats','maxScreen','loft','square']);
for(const pair of pairs){
  assert.equal(new Set(pair).size,pair.length);
  for(const id of pair){
    assert.match(html,new RegExp('<button[^>]*id="'+id+'"'));
    assert.ok(dynamic.has(id) || W.details[details[id]],'missing subline '+id);
    assert.ok(code.includes("'"+id+"'")||details[id],id);
  }
  assert.ok(pair.some(id=>html.match(new RegExp('<button(?=[^>]*id="'+id+'")[^>]*class="primary"')) ||
    ['retry','lightWick','hangCloth','addSeats','history','loft','playNext','go'].includes(id)),pair.join());
}
assert.equal(new Set(W.verses).size,W.verses.length);
assert.equal(Object.keys(W.beats).length,21);
console.log('PASS',Object.keys(destinations).length,'notice routes through',routes.length,'destinations, Trick tap, both settings pages,',pairs.length,'action groups');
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
  assert.ok(p.get('scores').children.some(el=>el.textContent===W.bird.pushScore));
}
console.log('PASS rendered push cue, clean counts, penalty label and matching score part');

// A fresh VM is required to check a first handoff across a restart.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
execFileSync(process.execPath,[fileURLToPath(new URL('./pending-check.mjs',import.meta.url))],{stdio:'inherit'});
