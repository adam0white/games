// Exercise the real boundary for every judged picture, including both kinds
// of Night gesture, the last stop and Call's overlapping beats.
import assert from 'node:assert/strict';
import {roster} from './test-roster.mjs';
import {oneSection} from './sets.js';
import * as game from './sim.js';
import {saves} from './agent-saves.js';
import {unpack} from './traces.js';
import {playtest} from './storage.js';
import {page,tree} from './harness.mjs';
import {controls,perform,key} from './access-bots.mjs';
const career=()=>game.restore(unpack(structuredClone(saves.night)).run.company);
let tested=0;
for(const [n,job] of roster){
  for(let i=0;i<game.passageCount(n);i++){
    const raw=job.create({mode:'production',seed:12,set:job.sets(12,1)});
    const show=oneSection(job,raw,i);
    assert.equal(show.view().sections?.length??0,i);
    for(let t=0;t<1800 && !show.done();t++)show.step(job.bots.careful(show));
    assert.ok(show.done(),n+'/'+i);
    assert.equal(show.view().sections.length,i+1);
    const r=show.result();
    assert.equal(r.attempts,1);
    assert.equal(r.score,Math.round(100*show.view().sections[i].score));
    assert.ok(r.score>=60,n+'/'+i+' got '+r.score);
    assert.equal(r.banked,0);
    assert.equal(r.take,null);
    tested++;
  }
}
assert.equal(tested,127);
console.log('PASS 127 isolated show sections, one mark each');
{
  const s=career();
  s.auto={};s.orders={};
  assert.ok(!game.understudy({...s,schools:0,coverWait:0},true));
  game.step(s,900);
  assert.ok(!game.understudy(s,true));
  game.playTicks(s,120*60-1);
  assert.ok(!game.understudy(s,true));
  game.playTicks(s,1);
  assert.ok(!game.understudy(s,false));
  const o=game.understudy(s,true);
  assert.equal(o.job,2);
  assert.deepEqual(game.restore(s).cover,o);
  assert.equal(game.understudy(s,true),o);
  delete s.cover;
  const j=s.jobs[1],previous=game.passageScores(j),q=j.student.quality;
  const start=game.terms(s,2,'production');
  const cash=s.echoes;
  assert.equal(game.settleSection(s,o,0,start).paid,0);
  assert.deepEqual(game.passageScores(j),previous);
  const earned=game.settleSection(s,o,92,start);
  const work={...game.showWork(2,92),terms:start,openingRate:start.rate,streak:0};
  assert.equal(earned.paid,3*Math.floor(game.showQuote(s,work).bonus/8));
  assert.ok(earned.paid>0 && earned.improved);
  assert.equal(s.echoes,cash+earned.paid);
  assert.equal(j.student.quality,q);
  assert.deepEqual(game.passageScores(j),[92,...previous.slice(1)]);
  assert.equal(game.settleSection(s,o,92,start).paid,0);
  assert.equal(game.settleSection(s,o,78,start).paid,0);
  assert.equal(game.settleSection(s,o,100,start).paid,3*game.sectionPay(s,2,100,start)-earned.paid);
  game.step(s,60);
  assert.ok(j.student.quality>q);
  assert.deepEqual(game.passageScores(j),[100,...previous.slice(1)]);
  game.playTicks(s,720*60-1);
  assert.ok(!game.understudy(s,true));
  game.playTicks(s,1);
  assert.equal(game.understudy(s,true).job,3);
  game.playTicks(s,720*60);
  s.encore.gross=1e12;
  assert.ok(game.act(s,{type:'encore'}));
  assert.equal(s.coverWait,120*60);
  assert.ok(!s.cover);
  console.log('PASS foreground clock, no away credit, cooldown, reset, triple pay and retry difference');
}
{
  const s=career(),j=s.jobs[0],marks=Array(21).fill(85);
  s.encores=2;
  assert.ok(!game.bowReview(s));
  s.encores++;
  assert.ok(!game.bowReview(s,true));
  for(const part of s.jobs)if(part.student)game.teachPassages(s,part.job,Array(game.passageCount(part.job)).fill(80));
  // A lower mark in one performance cannot replace a better one.
  delete j.passages;marks[1]=61;
  game.teachPassages(s,1,marks);
  marks[0]=40;marks[2]=91;
  game.teachPassages(s,1,marks);
  assert.deepEqual(game.passageScores(j).slice(0,3),[85,61,91]);
  const o=game.bowReview(s);
  assert.deepEqual(o,{kind:'review',job:1,index:1,score:61,unlock:true});
  assert.ok(!game.bowReview(s));
  const cash=s.echoes;
  assert.ok(!game.settleSection(s,o,60).improved);
  const before=j.student.target;
  assert.ok(game.settleSection(s,o,94).improved);
  assert.ok(j.student.target>before);
  assert.equal(s.echoes,cash);
  assert.deepEqual(game.passageScores(j).slice(0,3),[85,94,91]);
  s.encores++;
  assert.ok(!game.bowReview(s).unlock);
  const old=career();
  old.version='0.42.0';
  const loaded=game.restore(old);
  assert.equal(loaded.completed,old.completed);
  assert.equal(game.rate(loaded),game.rate(old));
  assert.deepEqual(game.restore(s).jobs[0].passages,j.passages);
  old.jobs[0].passages=['corrupt'];old.cover={job:42};
  const safe=game.restore(old);
  assert.ok(!safe.cover && !safe.jobs[0].passages && safe.completed===old.completed);
  console.log('PASS manual third Bow, one offer, shared section bests, learning target, migration');
}
{
  const s=career(),j=s.jobs[0],scores=Array(21).fill(95);
  s.encores=2;s.encore.gross=1e12;
  game.teachPassages(s,1,scores);
  const before=structuredClone(j.student);
  game.resetQuote(s,'encore',1,false);
  assert.deepEqual(j.student,before);
  assert.ok(game.act(s,{type:'encore'}));
  assert.equal(j.student.passageTarget,.95);
  assert.equal(j.student.quality,before.quality);
  s.mix=false;game.teachPassages(s,1,scores.fill(99));
  assert.equal(j.student.passageTarget,.95);
  console.log('PASS third Bow combines recorded examples, previews and disabled mixing do not');
}
// Use the actual NEXT button and manual Bow receipt. A declined invitation
// keeps the same helper, same performance and same balance.
const query='?labRunSource=agent&labAssist=1';
for(const kind of ['cover','review'])for(const action of ['accept','decline']){
  const file=unpack(structuredClone(saves.night)),s=file.run.company;
  s.coverWait=kind==='cover'?0:10000;s.auto={};s.orders={};s.encores=2;s.encore.gross=1e12;
  for(const j of s.jobs)j.passages=Array(game.passageCount(j.job)).fill(82);
  s.jobs[0].passages[1]=61;
  const store=new Map([[playtest(query).slot,JSON.stringify({...file,at:Date.now()})]]);
  const p=await page(390,844,store,query),{press,clear}=controls(p,true);
  clear();p.frames(33);clear();p.goPage('stage');p.frames(30);
  assert.equal(p.get('returnChart').open,false);
  if(kind==='cover'){
    assert.ok(!p.get('climb').hidden);
    // A fresh class offers the debut beside the next paid placement.
    // Once seated, the debut moves to NEXT and frees the invitation slot.
    const free=game.view(p.state().run.company).unplaced;
    for(let i=0;i<free;i++)press('climb');
    assert.equal(game.view(p.state().run.company).unplaced,0);
    assert.match(p.get('cover').getAttribute('aria-label'),/Pip.*triple/);
    press('cover');
  }else{
    p.click('encore');p.hold('reset');p.frames(45);
    assert.equal(p.state().run.company.encores,3);
    assert.match(tree(p.get,'summaryBody')[0].label,/New after three Bows.*Nell.*section 2.*61/);
  }
  assert.ok(p.get('returnChart').open);
  key(p,'Tab'); // Flush the same fractional company tick as a button press.
  const before=p.state().run.company;
  press(tree(p.get,'summaryBody').find(({el})=>el.dataset.action===action).el);
  assert.ok(!p.get('returnChart').open);
  const run=p.state().run;
  if(action==='decline'){
    assert.equal(run.screen,'house');
    assert.equal(run.company.echoes,before.echoes);
    assert.deepEqual(run.company.jobs,before.jobs);
    assert.ok(!run.company.cover);
    assert.ok(p.get('cover').hidden);
    p.press('library');
    const book=tree(p.get,'drawer')[0].label;
    assert.match(book,/Understudy Night/);
    assert.equal(book.includes('Bow Review'),kind==='review');
    p.press('close');
  }else{
    const n=kind==='cover'?2:1;
    assert.equal(run.section.kind,kind);
    assert.equal(run.section.job,n);
    const resumed=await page(390,844,p.leave(),query);
    assert.equal(resumed.state().run.section?.kind,kind);
    assert.equal(resumed.state().run.section.index,run.section.index);
    const score=perform(resumed,n,'assist');
    assert.ok(score>82);
    const {run:after,result}=resumed.state();
    assert.ok(after.change.improved);
    assert.equal(result.attempts,1);
    assert.equal(after.company.jobs[n-1].passages[run.section.index],score);
    assert.equal(after.change.liveEchoes>0,kind==='cover');
    assert.ok(resumed.get('scores').children.length>=2);
    const again=await page(390,844,resumed.leave(),query);
    assert.equal(again.state().run.section.kind,kind);
    again.press('retry');
    assert.equal(again.state().run.section.index,run.section.index);
    const retry=perform(again,n,'assist');
    if(retry<=score)assert.equal(again.state().run.change.liveEchoes,0);
    again.press('go');
    assert.equal(again.state().run.screen,'house');
    assert.ok(!again.state().run.section);
  }
  console.log('PASS page',kind,action);
}
