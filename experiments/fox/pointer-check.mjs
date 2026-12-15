// No access to a hidden simulation. Drive viewport pointers from the mark
// the page painted, including when an input transition spans two frames.
import assert from 'node:assert/strict';
import {words as W} from './text.js';
import {reviewSaves} from './fixtures.mjs';
import {page,through} from './harness.mjs';
import {list} from './test-roster.mjs';

const start=await page(414,774);
start.frame();
assert.equal(window.__foxCue,undefined);
const data=(await reviewSaves())['night-unlocked'].save;

async function open(w,h) {
  const p=await page(w,h,JSON.stringify({...data,at:Date.now()}),'?labRunSource=agent');
  through(p); p.frames(24); through(p);
  return p;
}
function checkMark(p,mode,part,w,h) {
  const m=window.__foxCue;
  assert.equal(m?.mode,mode,JSON.stringify(m));
  assert.equal(m.part,part);
  assert.match(m.want,/^(press|hold|lift|tap|drag|flick-(up|down|left|right)|none)$/);
  if(m.want!=='none'){
    assert.ok(m.x>0 && m.y>0 && m.x<w && m.y<h);
    assert.equal(m.x,p.get('finger').tip.x);
    assert.equal(m.y,p.get('finger').tip.y);
  }
  return m;
}
for (const [button,mode,part] of [['night','lesson','night'],['moonTale','practice','moon'],['trick','trick','moon']]){
  const p=await open(414,774);
  if(part==='moon')p.goPage('stage');
  p.click(button); through(p); p.frames(160);
  const mark=checkMark(p,mode,part,414,774);
  assert.notEqual(mark.want,'none');
  console.log('PASS',mode,part,mark.want);
}

data.run.roles[9]={...data.run.roles[9],n:0,best:{production:0,trick:0,take:0},library:{},trained:true};
for(const [w,h] of [[414,774],[1222,883],[320,568],[390,844],[414,725],[1280,720]]) {
  for(const [i,id] of list.entries()){
    const p=await open(w,h);
    p.goPage(i?'parts':'stage');
    if(i){
      p.press('partTitle');
      p.get('rigs').children[i-1].children[0].click();
      p.idle();
      through(p);
    }
    p.click('playNext'); through(p); p.frame();
    let held=false, last, warning=false;
    for(let k=0;k<8000 && p.get('card').hidden;k++){
      const m=checkMark(p,'show',id,w,h);
      const story=p.get('beatStory');
      if(!story.hidden && story.textContent===(i?W.coachWords.noWait:W.coachWords.lastPractice)) warning=true;
      if(p.get('stage').dataset.wait)held=false;
      const {x,y,want}=m;
      if(want.startsWith('flick-')){
        const d=want.slice(6);
        const u={left:-1,right:1}[d]??0, v={up:-1,down:1}[d]??0;
        p.event('down',x,undefined,y);
        p.frame();
        p.event('move',x+u*w*.1,undefined,y+v*h*.1);
        p.event('up',x+u*w*.1,undefined,y+v*h*.1);
        held=false;
      }else if(want==='tap'){
        p.event('down',x,undefined,y);
        p.event('up',x,undefined,y);
        held=false;
      }else if(['hold','drag','press'].includes(want)){
        p.event(held?'move':'down',x,undefined,y);
        held=true;
      }else if(held){
        p.event('up',last.x,undefined,last.y);
        held=false;
      }
      p.frame();
      last=m;
    }
    const result=p.state().result;
    const guided=p.state().run;
    assert.ok(guided.change.liveEchoes>0);
    assert.equal(result.attempts,2);
    assert.equal((i?guided.roles[i+1]:guided).guidedShow,true);
    assert.equal(p.get('payout').textContent,W.guidedFee(W.exact(guided.change.liveEchoes)));
    assert.ok(guided.change.guided && !result.take);
    assert.equal((i?guided.roles[i+1]:guided).best.show,undefined);
    assert.ok(warning && result?.score>=80,id+' '+JSON.stringify([warning,result?.score,last]));
    assert.equal(window.__foxCue.want,'none');
    console.log('PASS',w,id,result.score,'following the painted ring');
    if(id==='street' && w===414 && h===774) {
      assert.ok(p.state().run.change.guided);
      assert.ok(p.get('high').hidden);
      const tap=()=>{
        const m=checkMark(p,'show',id,w,h);
        assert.equal(m.want,'tap');
        p.event('down',m.x,undefined,m.y);
        p.event('up',m.x,undefined,m.y);
        p.frames(3);
      };
      p.click('retry'); through(p); p.frames(35);
      tap(); // Run
      p.frames(600);
      assert.equal(p.state().scene.moves.length,0);
      tap(); // Opening lamp
      let dark=false, played=0;
      while(p.get('card').hidden && played<6000){
        p.frame();
        played++;
        if(p.get('stage').dataset.wait){
          dark ||= p.get('actionCue').textContent===W.missedSection;
          if(played<800){
            const t=p.state().scene.t;
            p.frames(121);
            assert.equal(p.state().scene.t,t);
          }
          p.event('down',2,undefined,2);p.event('up',2,undefined,2);
        }
        const story=p.get('beatStory');
        assert.ok(story.hidden || story.textContent!==W.coachWords.noWait);
        assert.ok(p.get('bank').hidden);
        if(!p.get('scoreRule').hidden && p.get('scoreRule').textContent===W.coachWords.missed[5])dark=true;
      }
      const missed=p.state().result;
      assert.ok(dark && played>300 && missed?.score===0 && missed.attempts===12);
      assert.equal(p.get('high').textContent,W.bestRun(0));
      p.click('retry'); through(p); p.frames(35);
      tap(); tap();
      p.click('pauseTake'); p.frame();
      assert.equal(window.__foxCue.want,'none');
      p.click('leave'); through(p);
      assert.equal(p.state().run.screen,'house');
      assert.ok(!p.state().result);
      console.log('PASS Street retry, unattended crossings, visible miss, best, Pause and Leave');
    }
  }
}
