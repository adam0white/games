import assert from 'node:assert/strict';
import {page, trace, moonX, through} from './harness.mjs';
import {radius} from './jobs/moon/theatre.js';
import {words as W} from './text.js';

// Read the actual guide, knock captions and projected positions. No rule clock.
export function train(p,lag=36,confused=false) {
  const {get,event,frame} = p;
  const stage=get('stage'), {clientWidth:w,clientHeight:h}=stage;
  const completed=[], mistakes=new Set();
  let x=w/2,t=0,held=false,prev='',age=0,seen=[],third,last=-1;
  const up=()=>{if (held) event('up',x); held=false;};
  while((stage.dataset.mode==='learn' || !get('paper').hidden) && t<10800) {
    if (!get('paper').hidden) {
      up();
      const read=get('unfold').hidden?lag:get('unfold').dataset.weight==='small'?120:lag>20?192:99;
      for(let j=0;j<read;j++) frame();
      t+=read;
      through(p);
      continue;
    }
    const {guide,motion,hold}=stage.dataset;
    const i=Number(motion), id=i+guide;
    assert.ok(i>=last && i<=last+1,'training changed more than one motion');
    last=i;
    if (prev!==id) {
      completed.push(id); prev=id; age=0; seen=[]; third=null;
    }
    const bad=confused && !mistakes.has(i);
    if (guide==='show') up();
    else if (guide==='lift') {
      if (age>=lag) up();
    } else if (hold==='ready' && !held && age>=lag) {
      x=w/2; event('down',x); held=true; age=0; seen=[]; third=null;
    } else if (held) {
      if (get('line').textContent===W.count[2]) third??=age;
      if (bad && age>=[6,158,170,37,110][i]) {
        up(); mistakes.add(i); age=0;
      } else if (third && age>=third+lag) up();
      else if (bad && i===2) event('move',x-40);
      else if (!bad && seen.length>=lag) {
        const correction=seen.at(-lag);
        x+=.14*(correction-x);
        event('move',x);
      }
    }
    if (held && guide!=='lift') {
      const ops=trace(frame);
      const ring=ops.find(([op,,,r])=>op==='arc'&&Math.abs(r-radius(w,h)*1.56)<.001);
      if (ring) seen.push(x+ring[1]-moonX(ops));
    } else frame();
    t++; age++;
  }
  up();
  assert.equal(stage.dataset.mode,'take',JSON.stringify(completed));
  for(let i=0;i<5;i++) for(const step of ['show','together','alone']) assert.ok(completed.includes(i+step));
  if(confused) assert.equal(mistakes.size,5);
  return t;
}
export async function trainingCheck() {
  const rows=[];
  for (const confused of [false,true]) for(const [w,h] of [[320,568],[1222,883]]) {
    const p=await page(w,h);
    through(p); p.click('begin'); p.frame();
    const t=train(p,36,confused);
    rows.push({bot:confused?'confused':'slow600',w,seconds:(t/60).toFixed(1),check:t<10800?'PASS':'FAIL'});
    assert.ok(t<10800);
  }
  console.table(rows);
  const p = await page(414,725);
  through(p); p.click('begin'); p.frame(); train(p);
  p.event('down',207); p.frames(140); p.event('up',207); p.frames(165); through(p);
  assert.equal(p.state().run.rounds,1);
  assert.equal(p.state().run.company.completed,0);
  const q = await page(414,725,p.store);
  through(q); q.click('begin'); through(q);
  assert.equal(q.get('verdict').textContent,p.get('verdict').textContent);
  q.click('go'); through(q); q.frame();
  assert.equal(q.get('stage').dataset.marks,'2');
  assert.ok(q.get('progress').hidden);
  console.log('PASS a missed first telling keeps its trace across reload');
}
