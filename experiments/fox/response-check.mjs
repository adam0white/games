// Compare the player's first press with the exact same scene left alone.
// A ticking clock or an example animation by itself must not pass.
import assert from 'node:assert/strict';
import {classicPage as page,through,trace} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
import {list} from './test-roster.mjs';

const cases=await reviewSaves();
assert.deepEqual(Object.keys(cases).sort(),['bow-ready','after-bow','bird-tour-ready','watchman',
  'school-ready','opening-night-ready',...list.slice(2).map(job=>job+'-unlocked')].sort());
// Serialise exactly as shots.mjs does. Never borrow a recording from the
// page that earned it. Check the route to each ticket and scene as well.
for(const [name,{part,save,ticket}] of Object.entries(cases)){
  assert.ok(!save.files);
  const p=await page(414,725,JSON.stringify({...save,at:Date.now()}));
  if(name==='watchman')assert.ok(p.get('returnChart').open);
  if(p.get('returnChart').open)p.press('closeChart');
  through(p);p.frames(24);
  const main=p.get('playNext');
  assert.ok(!main.hidden && !p.get('climb').hidden && p.get('climb').textContent,name);
  assert.ok(+main.dataset.part<save.run.company.completed,name+' names an unplayed part');
  assert.ok(!p.get('curtain').hidden,name);
  if(ticket){
    p.click(ticket);through(p);
    assert.equal(p.get(ticket).dataset.ready,'yes',name);
    assert.ok(!p.get('ticket').hidden && !p.get(ticket==='tour'?'loft':'reset').disabled,name);
    p.press('close');
  }else{
    p.press('curtain');through(p);
    assert.ok(!p.get('curtains').hidden,name);
    p.press('dismiss');
  }
  through(p);
  if(!p.get('dismiss').hidden)p.press('dismiss');
  if(save.run.company.completed<part){
    assert.ok(!p.get('moonTale').hidden && !p.get('tryPart').hidden,name);
    assert.equal(p.get('stage').dataset.tutor,'tryPart',name+' points to new part');
    p.press('tryPart');
  }else{
    assert.equal(+main.dataset.part,save.run.job-1,name);
    assert.match(main.textContent,/^Show the \w+ · about /);
    assert.match(p.get('moonTale').textContent,/^Practice up to /);
    if(part===1)p.press('playNext');
    else {
      p.press('troupe');p.press(list[part-1]);p.press('troupe');
      assert.match(p.get('perform').textContent,/^Show the \w+ · about /);
      assert.match(p.get('retake').textContent,/^Practice up to /);
      p.press('perform');
    }
  }
  through(p);p.frames(30);through(p);
  assert.equal(p.get('stage').dataset.scene,'play',name);
  assert.equal(p.get('stage').dataset.job,list[part-1],name);
}
console.log('PASS all 13 review saves reopen with theatre, Curtain or ticket, and playable scene');
async function sample(n,press){
  const save=cases[n===2?'after-bow':list[n-1]+'-unlocked']?.save;
  const p=await page(390,844,save?JSON.stringify({...save,at:Date.now()}):undefined);
  if(n===1)p.click('begin');
  else {through(p);p.click(list[n-1]);}
  through(p);p.frame();
  const stage=p.get('stage');
  assert.equal(stage.dataset.scene,'play');
  assert.equal(stage.dataset.job,list[n-1]);
  if(press)p.event('down',195,stage,633);
  const samples=[];
  for(let i=1;i<=45;i++){
    if(i===3 && press==='tap')p.event('up',195,stage,633);
    if(i!==1 && i%15){p.frame();continue;}
    const calls=trace(p.frame);
    const paint=calls.filter(([op])=>['arc','lineTo','ellipse','fillText'].includes(op));
    const words=paint.filter(([op])=>op==='fillText').map(a=>a[1]);
    if(!press && i===1 && n>=2){
      if(!p.get('moveCue').hidden)words.push(p.get('moveCue').textContent);
      assert.equal(words.length,1,list[n-1]+' opening captions');
      assert.equal(p.get('finger').hidden,false,list[n-1]+' finger');
      assert.ok(calls.some(([op,a])=>op==='rotate' && a===-.35),list[n-1]+' hand drawn');
      assert.doesNotMatch(words[0],/^(?:Tap|Practice|Watch)$/);
      assert.ok(p.get('inheritance').hidden);
    }
    if(n>=3)assert.doesNotMatch(words.join(' '),/\d+ ms\b|\d+\.\d+ (s|ms)\b|\d+\.\d+\/s/);
    samples.push({label:p.get('caption').textContent,words,paint});
  }
  return samples;
}
for(let n=1;n<=9;n++){
  const idle=await sample(n,false),touch=await sample(n,true);
  assert.ok(JSON.stringify(touch)!==JSON.stringify(idle),list[n-1]+' is silent on first press');
  if(n===4)assert.ok(touch.some(f=>f.label.includes('Follow the bottom ring')));
  if(n===7 || n===9){
    assert.notDeepEqual(touch.map(f=>f.paint),idle.map(f=>f.paint));
    const tap=await sample(n,'tap');
    assert.notDeepEqual(tap.at(-1).paint,idle.at(-1).paint);
  }
  console.log('PASS first touch',list[n-1],touch.at(-1).label);
}
