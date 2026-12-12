import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {words as W} from './text.js';
import {page} from './harness.mjs';

// Decisions have access only to the words a reader sees at each stop.
// Touch the middle of the cloth. Each step is one physical action.
export async function screenshotLoop(w=414,h=725,store) {
  for(const [cause,pattern] of [
    [W.miss('early',0),/too soon.*third knock/i],
    [W.miss('early',1),/only one knock/i],
    [W.miss('early',2),/only two knocks/i],
    [W.miss('late'),/held on too long.*third knock/i],
    [W.miss('wide',3,-2),/left of ring/i],
    [W.miss('wide',3,2),/right of ring/i],
    [W.pushes,/fewer than 5 gusts/i],[W.hold,/drift.*ring/i],[W.points,/60 points/i]
  ]) assert.match(cause,pattern);
  const p=await page(w,h,store);
  let x=w/2,held=false,released=false;
  for(let i=0;i<32;i++){
    const visible=id=>p.get(id).hidden?'':p.get(id).textContent;
    const line=visible('line');
    if (!p.get('card').hidden) {
      const score=parseInt(visible('verdict'));
      assert.ok(released && score>30,'screenshot-loop '+score);
      const offset=p.state().scene.path.at(-1)[3];
      if(score>=60)assert.equal(visible('kind'),W.closingScore(score));
      assert.match(visible(score>=60?'fault':'kind'),Math.abs(offset)>.9 ? (offset<0?/left of ring/i:/right of ring/i) : /fewer than 5 gusts/i);
      return score;
    }
    if (!p.get('title').hidden && /moon/i.test(visible('begin'))) p.click('begin');
    else if (!held && /hold the hand/i.test(line)) {
      p.event('down',x); held=true;
    } else if (held && /now.*let go/i.test(line)) {
      p.event('up',x); held=false; released=true;
    } else if (held && /slide (left|right)/i.test(line)) {
      x+=/left/i.test(line)?-46:46;
      p.event('move',x);
    }
    p.frames(150);
  }
  assert.fail('no telling after 32 reads');
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const rows=[];
  for(const [w,h] of [[320,568],[390,844],[414,725],[1222,883],[1280,720]]) {
    const score=await screenshotLoop(w,h,new Map([['fox:set:motion','reduced'],['fox:set:sound','off']]));
    rows.push({w,h,score,check:'PASS'});
  }
  console.table(rows);
}
