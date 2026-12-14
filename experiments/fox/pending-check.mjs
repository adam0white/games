// Start with real hand input and revisit the card via the persisted run.
// This uses its own harness globals so loading a checkpoint can replace the page.
import assert from 'node:assert/strict';
import {page,through} from './harness.mjs';
import {freshHouse} from './fixtures.mjs';
import {handFor} from './page-bot.mjs';
import {earningFactor} from './sim.js';

const data=(await freshHouse()).state();
data.run.company.encore.gross=data.run.company.lifetime=3400;
data.run.company.listeners=8;
const p=await page(414,725,JSON.stringify({...data,at:Date.now()}));
through(p);p.frames(360);through(p);p.click('encore');through(p);p.click('reset');through(p);
p.frames(180);through(p);p.frame();
p.click('bird');through(p);
for(const mode of ['learn','take','take']){
  const hand=handFor(p.state(),414,725,p.event);
  for(let i=0;p.get('card').hidden && i<14000;i++){hand();p.frame();through(p);}
  assert.equal(p.state().run.mode,mode);
  assert.ok(p.state().result.passed);
  if(mode==='learn'){p.press('go');through(p);}
  else if(p.state().run.change.guided){p.press('retry');through(p);}
}
assert.ok(!p.get('homeNow').hidden);
const initial=p.state();
p.press('homeNow');through(p);p.frame();
async function verify(q){
  const before=q.state().run.company.jobs[1];
  assert.ok(!before.pending && before.student);
  assert.equal(before.take.id,initial.run.company.jobs[1].take.id);
  assert.ok(before.student.quality<=.3*before.take.quality && earningFactor(before)>1);
  assert.equal(q.get('stage').dataset.scene,'house');
  q.click('bird');
  assert.ok(q.get('liveHelper').textContent.includes('Pip'));
}
await verify(p);
for(const legacy of [false,true]){
  const saved=structuredClone(initial);
  if(legacy){
    delete saved.run.company.jobs[1].pending;
    saved.run.company.version='0.23.0';
  }
  const q=await page(414,725,JSON.stringify({...saved,at:Date.now()}));
  through(q);q.frame();await verify(q);
}
console.log('PASS pending Bird recording · Home, reload, 0.23.0 migration, automatic first handoff');
