import {unpack} from './jobs/moon/rules.js';
import {holdFrames,flatMoon} from './harness.mjs';
import {gentler} from './harness.mjs';
import assert from 'node:assert/strict';
import {page, trace, moonX, through} from './harness.mjs';
import {radius} from './jobs/moon/theatre.js';
import {freeEdge} from './hands.js';
import {words as W} from './text.js';

// Drive by the projected ring and spoken knocks, with a delayed response.
// There must be exactly one scheduled lift, even at phone width.
export function train(p,lag=36,confused=false) {
  const {get,event,frame}=p;
  const stage=get('stage'), {clientWidth:w, clientHeight:h}=stage;
  const motions=new Set(), heard=[], seen=[];
  let x=w/2, t=0, lifts=0, held=false;
  while(get('card').hidden && t<3300) {
    assert.ok(get('paper').hidden,'unexpected interruption');
    const {motion,hold}=stage.dataset;
    if(stage.dataset.wait && held){event('up',x);held=false;}
    motions.add(Number(motion));
    if (hold==='ready' && !held && t>=lag) {
      event('down',x); held=true;
    } else if (held && (confused && t===lag+37 || heard.length===3 && t>=heard[2]+lag)) {
      event('up',x);held=false;lifts++;
    } else if (held && seen.length>=lag) {
      x+=.14*(seen.at(-lag)-x);
      event('move',x);
    }
    if(held) {
      const ops=trace(frame);
      const ring=ops.find(([op,,,r])=>op==='arc'&&Math.abs(r-radius(w,h)*1.56)<.001);
      if(ring) seen.push(x+ring[1]-moonX(ops));
    } else frame();
    if(get('line').textContent===W.count[heard.length]) heard.push(t);
    t++;
  }
  assert.deepEqual([...motions],[0,1,2,3,4]);
  assert.equal(heard.length,3);
  assert.equal(lifts,confused?2:1);
  assert.ok(!get('card').hidden && get('paper').hidden);
  assert.ok(p.state().run.unlocked.includes('face1'));
  return t;
}
export async function trainingCheck() {
  const rows=[];
  for(const [w,h] of [[320,568],[390,844],[414,725],[1222,883],[1280,720]]){
    const box={left:10,top:h-48,width:w-20,height:44};
    const hint=freeEdge(box,w,h,[{left:w*.3,right:w*.7,top:h-100,bottom:h-75}]);
    assert.equal(hint.dy,-1);
    assert.ok(hint.a+hint.size<w*.3 || hint.a-hint.size>w*.7);
    assert.equal(freeEdge(box,w,h,[{left:0,top:0,right:w,bottom:h}]),undefined);
    const p=await page(w,h);
    p.click('begin');p.frame();
    train(p,6);
    const score=unpack(p.state().scene.top).score;
    assert.ok(score>=85);
    console.log('PASS visible ring and third-knock release',w,h,score);
  }
  for (const confused of [false,true]) for(const [w,h] of [[320,568],[1222,883]]) {
    const p=await page(w,h);
    p.click('begin'); p.frame();
    const t=train(p,36,confused);
    rows.push({bot:confused?'confused':'slow600',w,seconds:(t/60).toFixed(1),check:t<=3000?'PASS':'FAIL'});
    assert.ok(t<=3000);
  }
  console.table(rows);
  const p=await page(414,725);
  p.click('begin');p.frame();
  p.event('down',207);p.frames(140);p.event('up',207);p.frames(165);
  assert.equal(p.state().run.rounds,0);
  p.event('down',207);holdFrames(p,207,1180);p.event('up',207);p.frames(165);
  assert.equal(p.state().run.rounds,1);
  assert.equal(p.state().run.company.completed,0);
  assert.equal(p.get('kind').textContent,W.guidedDone);
  assert.ok(!p.get('settings').hidden);
  const q=await page(414,725,p.leave());
  q.click('begin');
  assert.equal(q.get('verdict').textContent,p.get('verdict').textContent);
  q.click('go');q.frame();
  assert.equal(q.get('stage').dataset.marks,'1');
  assert.equal(q.get('line').textContent,W.draught);
  q.frames(90);
  assert.equal(q.get('line').textContent,W.secondTale);
  assert.ok(trace(q.frame).some(([op,a])=>op==='rotate' && a===-.35),'second hold hand by 92 frames');
  assert.ok(q.get('progress').hidden);
  for (let i=2;i<=3;i++) {
    flatMoon(q,207,i===2?1210:950);
    assert.ok(!q.get('card').hidden);
    assert.ok(!q.get('settings').hidden);
    if (i===2) {q.click('go');q.frame();
      assert.equal(q.get('stage').dataset.marks,'2');}
  }
  gentler(q);
  assert.ok(!q.get('card').hidden);
  q.click('go');
  assert.equal(q.state().scene.pace,'gentler');
  flatMoon(q,207);
  q.click('settings');
  q.get('choices').children.find(row=>row.dataset.setting==='pace').children.find(b=>b.dataset.value==='standard').click();
  q.click('back');
  assert.equal(q.store.get('fox:set:pace'),'standard');

  assert.ok(!q.get('card').hidden);
  console.log('PASS missed telling, trace on reload, release on knock two and reversible one-time offer');
}
