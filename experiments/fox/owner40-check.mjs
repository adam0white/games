// Reproduce the blind phone session with page events. Never write the real slot.
import assert from 'node:assert/strict';
import {page,through,tree} from './harness.mjs';
import {playtest,key} from './storage.js';
import {saves} from './agent-saves.js';
import {unpack} from './traces.js';
import {unpack as moon} from './jobs/moon/rules.js';
import {list} from './test-roster.mjs';
import {quality} from './take.js';
import {words as W} from './text.js';

const agent='?labRunSource=agent', assist=agent+'&labAssist=1';
const real='untouched';
const tap=(p,x=8,y=12)=>{p.event('down',x,undefined,y);p.event('up',x,undefined,y);};
function prompt(p,expected){
  const {get}=p;
  assert.ok(!get('coach').hidden && !get('actionCue').hidden);
  assert.equal(get('actionCue').textContent,expected);
  assert.equal(get('actionCue').getAttribute('aria-hidden'),'true');
  assert.ok(!get('caption').hidden && get('caption').getAttribute('aria-hidden')!=='true');
  assert.equal(get('caption').getAttribute('aria-live'),'polite');
  assert.equal(get('caption').textContent,expected);
  if(get('stage').dataset.wait)assert.equal(get('line').textContent,'');
}
const starts=new Set();
function opening(p,i,mode){
  const {get,frame}=p, stage=get('stage').dataset;
  const name=list[i]+' '+mode, line=get('actionCue').textContent;
  const moon=mode==='learn' && i===0;
  if(!moon)assert.ok(!get('actionCue').hidden && line,name);
  if(mode!=='learn')assert.ok(get('padKey').hidden,name+' doubled directions');
  assert.equal(stage.job,list[i]);
  assert.equal(stage.mode,mode);
  assert.ok(line && ![W.lifted,W.goOn].includes(line),name);
  if(mode==='learn'){
    const first=W.coachWords.lesson[i][0];
    assert.equal(line,moon?first:W.coachWords.watch(first),name);
  }
  function check(){
    assert.equal(stage.wait,'',name);
    prompt(p,line);
    assert.equal(get('pauseTake').hidden,moon,name);
    assert.equal(get('pauseTake').textContent,'');
    assert.equal(get('pauseTake').getAttribute('aria-label'),W.pauseTake);
  }
  check();
  frame();
  frame(36); // One 600 ms frame used to replace the instruction with Resume.
  check();
  window.fire('keydown',{key:'Tab'});window.fire('keyup',{key:'Tab'});frame();
  window.fire('blur');window.fire('focus');frame();
  check();
  starts.add(name);
}
{
  const p=await page(1222,883,new Map(),'',false,false);
  p.click('begin');
  opening(p,0,'learn');
  document.hidden=true;document.fire('visibilitychange');
  document.hidden=false;document.fire('visibilitychange');p.frame();
  assert.ok(p.get('sheet').open);p.press('back');p.frame();p.frames(90);
  assert.ok(p.get('countIn').hidden);
  p.event('down',611);p.event('up',611);p.frame();
  p.click('showFlight');p.frame();
  assert.ok(p.get('pauseTake').hidden);
  p.event('down',611);p.frames(5);p.event('up',611);p.frame();
  assert.equal(p.get('stage').dataset.move,'0');
  assert.ok(p.get('pauseTake').hidden);
  p.click('skip');
  opening(p,0,'take');
  p.click('pauseTake');p.click('back');
  prompt(p,W.goOn);
}
const points=p=>{
  const {result,scene}=p.state();
  return result?(result.score??Math.round(100*quality(result.parts))):moon(scene.top).score;
};
for(const query of ['?labStage=night&labAssist=1','?labRunSource=human&labStage=school&labAssist=1']){
  assert.deepEqual(playtest(query),{agent:false,stage:null,assist:false,slot:key});
  const p=await page(390,844,new Map(),query);
  assert.ok(!p.get('title').hidden);
  p.click('begin');p.frames(35);tap(p);p.frames(30);
  assert.equal(window.__foxCue,undefined);
  assert.ok(p.state().scene.t<2);
}
const destinations={'first-bow':'encore',bird:'bird',tour:'tour',school:'school',street:'street',night:'night'};
const isolated=new Set();
for(const [stage,target] of Object.entries(destinations))for(const base of [agent,assist]){
  const query=base+'&labStage='+stage;
  const save=saves[stage];
  const p=await page(390,844,new Map([[key,real]]),query);
  through(p);p.frames(35);
  const {run}=p.state(), source=unpack(save).run;
  assert.equal(run.company.completed,source.company.completed);
  assert.equal(run.company.encores,source.company.encores);
  assert.equal(run.screen,'house');
  if(['encore','tour','school'].includes(target)){
    assert.equal(p.get('curtain').dataset[target],'yes',stage);
    assert.notEqual(p.get('playNext').dataset.detail,W.guidedShow);
  }else{
    assert.equal(p.get('stage').dataset.job,target,stage);
    assert.equal(p.get('moonTale').textContent,W.frame.lessonButton);
  }
  isolated.add(playtest(query).slot);
  const store=p.leave();
  assert.equal(store.get(key),real);
  assert.ok(!p.reads.has(key));
  assert.ok(store.has(playtest(query).slot),stage);
}
assert.equal(isolated.size,12);
console.log('PASS two ignored URLs and six ready destinations with and without assistance');

async function open(i,show,search){
  const data=unpack(saves.night);
  for(const book of [data.run,...Object.values(data.run.roles)])Object.assign(book,{guidedShow:true,guidedPlay:true,trained:true,shown:true});
  const slot=playtest(search).slot;
  const store=new Map([[key,real],[slot,JSON.stringify({...data,at:Date.now()})]]);
  const p=await page(390,844,store,search);
  through(p);p.frames(32);through(p);
  p.goPage(i?'parts':'stage');
  if(i){
    p.press('partTitle');p.get('rigs').children[i].children[0].click();
    p.idle();through(p);
  }
  p.click(show?'playNext':'moonTale');through(p);
  opening(p,i,show?'production':'take');
  p.frames(36);
  assert.equal(window.__foxCue.part,list[i]);
  assert.equal(window.__foxCue.mode,show?'show':'practice');
  return p;
}

for(const show of [false,true])for(const [i,id] of list.entries()){
  const p=await open(i,show,assist);
  if(show && id==='street'){
    assert.equal(p.state().scene.placed,false);
    p.event('down',1);p.event('up',1);p.frame();
    assert.equal(p.state().scene.placed,true);
  }
  let taps=0;
  for(let k=0;k<1800 && p.get('card').hidden;k++){
    const m=window.__foxCue;
    if(/^(press|tap|flick)/.test(m.want)||p.get('stage').dataset.wait){tap(p);taps++;}
    p.frames(5);
  }
  assert.ok(!p.get('card').hidden && taps>0 && points(p)>=80,id+' tap assistance');
  assert.ok(!p.state().run.change.guided,id);
  console.log('PASS assisted',show?'show':'practice',id,taps,points(p));
  assert.equal(p.state().run.change.assisted,true);
  assert.equal(p.leave().get(key),real);
  assert.ok(!p.reads.has(key));
}

// Follow the same mark as pointer-check, but break contact three times
// before the first picture is complete. Towns needs taps, not a held path.
for(const show of [false,true])for(const [i,id] of list.entries()){
  const p=await open(i,show,agent);
  let held=false,last,lifts=0,waits=0;
  const interrupt=['moon','bird','bite','lamp','night'].includes(id);
  for(let k=0;k<9500 && p.get('card').hidden;k++){
    const m=window.__foxCue;
    const {want,x,y}=m;
    if(p.get('stage').dataset.wait){
      held=false;waits++;
      if(waits<=3){
        const before=p.state().scene;
        p.frames(150);
        assert.deepEqual(p.state().scene,before,id+' held clock');
        assert.ok(p.get('card').hidden);
      }
    }
    if(lifts<3 && (interrupt && held && want==='drag' ||
      id==='street' && held && want==='hold' ||
      id==='answer' && held && want==='drag')){
      p.event('up',last.x,undefined,last.y);held=false;lifts++;
    }else if(lifts<3 && want.startsWith('flick-')){
      p.event('down',x,undefined,y);p.frame();p.event('up',x,undefined,y);lifts++;
    }else if(lifts<3 && id==='towns' && want==='none' && k%14===0 && !p.get('stage').dataset.wait){
      tap(p,.25*390,.78*844);lifts++;
    }else if(want.startsWith('flick-')){
      const d=want.slice(6),u={left:-1,right:1}[d]??0,v={up:-1,down:1}[d]??0;
      p.event('down',x,undefined,y);p.frame();
      p.event('move',x+u*39,undefined,y+v*84);
      p.event('up',x+u*39,undefined,y+v*84);held=false;
    }else if(want==='tap'){tap(p,x,y);held=false;}
    else if(['press','hold','drag'].includes(want)){
      p.event(held?'move':'down',x,undefined,y);held=true;
    }else if(held){
      p.event('up',last.x,undefined,last.y);held=false;
    }
    p.frame();last=m;
  }
  assert.equal(lifts,3,id);
  assert.ok(waits>=3,id+' waited after all three releases');
  assert.ok(!p.get('card').hidden && points(p)>0 && points(p)<100,id);
  const {result,run}=p.state();
  assert.equal(run.change.assisted,undefined);
  if(show)assert.equal(result.attempts,[21,8,8,9,24,12,16,9,20][i],id);
  if(result)assert.deepEqual(run.lostHolds,[0],id);
  assert.ok(!p.get('verdict').hidden && !p.get('high').hidden);
  console.log('PASS three lifts',show?'show':'practice',id,points(p));
}

// Pausing from a hold cannot run the clock or commit a score. The next
// contact supplies the hand. Leave discards only this attempt.
{
  const p=await page(320,568,undefined,agent);
  p.click('begin');p.frame();p.event('down',160);p.frames(48);
  p.click('pauseTake');
  assert.equal(p.get('options').textContent,W.paused);
  assert.ok(p.get('preferences').hidden && p.get('settings').hidden);
  assert.deepEqual(tree(p.get,'sheet').filter(x=>x.control).map(x=>x.name),['back','leave']);
  assert.equal(p.get('back').getAttribute('aria-label'),W.resumeTelling);
  assert.ok(p.get('back').classList.contains('primary'));
  assert.equal(p.get('leave').dataset.detail,W.lostTelling);
  const paused=p.state().scene;
  p.frames(400);p.click('back');p.frames(200);
  assert.deepEqual(p.state().scene,paused);
  prompt(p,W.goOn);
  p.event('down',160);p.frames(30);
  assert.equal(p.state().scene.t,paused.t+30);
  p.click('pauseTake');p.click('leave');through(p);
  assert.ok(!p.get('title').hidden && p.state().run.rounds===0);
  assert.equal(p.state().scene.t,0);
  p.click('settings');
  assert.equal(p.get('options').textContent,W.settings);
  assert.ok(!p.get('preferences').hidden && p.get('leave').hidden);
  console.log('PASS pause, two actions, frozen Resume, explicit Leave, Settings outside');
}
{
  const p=await page(390,844,new Map(),assist);
  p.click('begin');p.frames(35);
  const rests=[],sections=new Set();
  for(let k=0;k<1900 && p.get('card').hidden;k++){
    const s=p.get('stage').dataset;
    sections.add(p.get('leftCount').textContent);
    if(s.wait==='rest'){
      const before=p.state().scene;
      rests.push(before.t);
      assert.equal(p.get('actionCue').textContent,W.breath);
      p.frames(180);
      assert.deepEqual(p.state().scene,before);
    }
    if(s.wait || window.__foxCue.want==='press')tap(p);
    p.frame();
  }
  assert.deepEqual(rests,[440,880]);
  assert.equal(p.state().scene.top.ticks,1320);
  assert.deepEqual([...sections],[1,2,3].map(W.sectionNumber));
  assert.ok(p.state().run.change.guided);
  assert.equal(p.get('payout').textContent,W.guided);
  assert.doesNotMatch(tree(p.get,'card')[0].label,/of 100|Best/);
  assert.equal(p.state().run.best.take,0);
  p.click('go');through(p);p.frame();tap(p);
  p.frames(600);
  assert.equal(p.get('stage').dataset.wait,'');
  assert.ok(p.state().scene.t>=599);
  console.log('PASS skipped lesson, two unpenalized rests, 22 active seconds, no guided grade');
}
{
  const p=await page(390,844,new Map(),agent);
  p.click('begin');p.frames(35);
  for(let k=0;k<1450;k++){
    const m=window.__foxCue;
    if(m.want==='press')p.event('down',m.x,undefined,m.y);
    if(m.want==='drag')p.event('move',m.x,undefined,m.y);
    if(p.get('line').textContent===W.count[1])break;
    p.frame();
  }
  for(let i=0;i<3;i++){
    p.event('up',195);p.frames(200);
    prompt(p,W.liftedKnock[2]);
    assert.ok(p.get('card').hidden);
    p.event('down',195);p.frame();
  }
  const before=p.state().scene.t;
  const reloaded=await page(390,844,p.leave(),agent);
  through(reloaded);reloaded.frames(250);
  assert.equal(reloaded.state().scene.t,before);
  for(let k=0;k<500 && reloaded.get('card').hidden;k++){
    const {x,y,want}=window.__foxCue;
    if(want==='press')reloaded.event('down',x,undefined,y);
    if(want==='drag')reloaded.event('move',x,undefined,y);
    if(want==='lift')reloaded.event('up',x,undefined,y);
    reloaded.frame();
  }
  assert.ok(!reloaded.get('card').hidden && reloaded.state().run.change.guided);
  console.log('PASS second knock, three lifts, frozen reload and release on third');
}

// Lessons use the painted hand and the same tap switch as scored play.
import {reviewSaves} from './fixtures.mjs';
const career=await reviewSaves();
for(const [n,id] of list.entries()){
  const file=n?career[n===1?'after-bow':id+'-unlocked'].save:null;
  const store=new Map([[key,real]]);
  if(file)store.set(playtest(assist).slot,JSON.stringify({...file,at:Date.now()}));
  const p=await page(390,844,store,assist,false,false);
  through(p);p.click(n?id:'begin');through(p);
  opening(p,n,'learn');
  let taps=0,secondMove=false;
  for(let j=0;j<900 && p.get('card').hidden;j++){
    if(!n){
      secondMove=p.get('stage').dataset.move==='1';
      assert.equal(p.get('pauseTake').hidden,!secondMove);
    }
    if(window.__foxCue.want!=='none' && p.get('stage').dataset.guide==='wait'){
      tap(p);taps++;
    }
    p.frames(5);
  }
  if(!n)assert.ok(secondMove,'pause available after completing Moon move one');
  assert.ok(taps && !p.get('arrival').hidden,id+' assisted lesson');
  assert.equal(p.get('retry').dataset.detail,W.guidedShow);
  assert.equal(p.leave().get(key),real);
  console.log('PASS tap lesson',id,taps);
}
assert.equal(starts.size,27);
console.log('PASS 27 opening instructions through slow frames and focus changes');
