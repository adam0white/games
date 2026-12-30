// The guide may stop a clock. It must not decide hits, alter combat
// windows, award progress or confer invulnerability on the traveller.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sparring } from '../experiments/exile/frontier/sparring.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { guarding, warning } from '../experiments/exile/frontier/defence.js';
import { bearing } from '../experiments/exile/frontier/valley.js';
import { trackable } from '../experiments/exile/frontier/sight.js';
import { tick } from '../experiments/exile/frontier/simulation.js';

function until(r,when,block=false){
  for(let i=0;i<4*HZ;i++){
    if(when())return;
    r.step(block);
  }
  assert.fail('Held at '+r.stage);
}
const swing=r=>{until(r,()=>!!warning(r.w,r.p));return warning(r.w,r.p);};
test('First guard turns towards one raider and spends stamina on a real block before an ordinary strike',()=>{
  for(const difficulty of ['road','iron']){
    const r=sparring(false,undefined,{firstBlock:true,difficulty});
    const {w,p,foe}=r;
    assert.equal(w.difficulty,difficulty);
    assert.equal(w.enemies.length,1);
    assert.equal(r.stage,'face');
    assert(trackable(w,p,foe,p.yaw));
    assert(!guarding({...p,block:true},bearing(p,foe)));
    for(let i=0;i<100;i++)r.step(true);
    assert.equal(w.tick,0);
    assert.equal(r.strike(),false);
    r.face();
    until(r,()=>r.stage==='guard');
    assert(guarding({...p,block:true},bearing(p,foe)));
    const cue=warning(w,p);
    assert.equal(cue.title,'Strike');
    r.step(true);
    const tapped=w.tick;
    for(let i=0;i<100;i++)r.step(false);
    assert.equal(w.tick,tapped);
    assert.equal(r.strike(),false);
    until(r,()=>r.stage==='blocked',true);
    assert.equal(w.tick,cue.at);
    assert(w.events.some(e=>e.kind==='block'&&e.actor===p.id&&e.t===cue.at));
    assert.equal(p.health,100);
    assert(p.stamina<100);
    assert.equal(p.counterUntil,0);
    for(let i=0;i<100;i++)r.step(true);
    assert.equal(w.tick,cue.at);
    assert.equal(r.strike(),false);
    assert(p.block);
    for(let i=0;i<100;i++)r.step(false);
    assert.equal(w.tick,cue.at+1);
    assert.equal(r.stage,'reply');
    assert(!p.block);
    assert(r.strike());
    assert.equal(p.attack.counter,false);
    until(r,()=>r.finished);
    assert.equal(r.stage,'landed');
    assert(foe.health<foe.max);
    // Advance the same swing with the game clock alone. Without Guard
    // it must hurt the traveller on the advertised tick.
    const exposed=sparring(false,undefined,{firstBlock:true,difficulty});
    exposed.face();
    while(exposed.w.tick<cue.at)tick(exposed.w);
    assert.equal(exposed.p.hitAt,cue.at);
    assert(exposed.p.health<100);
  }
});

test('The slow example waits at the raised blade and at the counter. Only an actual strike finishes it.',()=>{
  const r=sparring();
  const cue=swing(r);
  assert.equal(cue.title,'Two swings');
  assert.equal(r.strike(),false);
  until(r,()=>r.stage==='guard');
  const stamp=JSON.stringify(r.w);
  for(let i=0;i<100;i++)r.step(false);
  assert.equal(JSON.stringify(r.w),stamp);
  assert.equal(cue.at-r.w.tick,4,'practice starts at the same guard window as full speed');
  r.step(true);
  const tapped=r.w.tick;
  assert.equal(r.stage,'guard');
  for(let i=0;i<100;i++)r.step(false);
  assert.equal(r.w.tick,tapped,'lifted early, waiting for a hold');
  until(r,()=>r.stage==='counter',true);
  assert.equal(r.w.tick,cue.at);
  assert.equal(r.p.health,100);
  assert.equal(r.p.counterUntil,r.w.tick+HZ);
  assert.equal(r.stage,'counter');
  assert.equal(r.foe.attack,null);
  const before=JSON.stringify(r.w);
  for(let i=0;i<100;i++)r.step(false);
  assert.equal(JSON.stringify(r.w),before);
  assert.equal(r.strike(),true);assert.equal(r.strike(),false);
  until(r,()=>r.finished);
  assert.equal(r.stage,'landed');
  assert.ok(r.foe.max-r.foe.health>18);
  const stopped=r.w.tick;
  r.step(false);
  assert.equal(r.w.tick,stopped);
});
test('Full speed distinguishes a miss, a paid block and a parry that really cancels both swings.',()=>{
  for(const [lead,stage] of [[0,'hit'],[5,'block'],[4,'counter'],[1,'counter']]){
    const r=sparring(true),at=swing(r).at;
    while(r.w.tick<at)r.step(at-r.w.tick<=lead);
    assert.equal(r.stage,stage,'lead '+lead);
    assert.equal(r.foe.attack?.returning,stage==='counter'?undefined:true);
    if(stage==='hit')assert.ok(r.p.health<100);
    if(stage==='block')assert.ok(r.p.health===100&&r.p.stamina<100);
    if(stage==='counter'){
      for(let i=0;i<HZ-1;i++)r.step(false);
      assert.equal(r.strike(),true);
      until(r,()=>r.finished);
      assert.equal(r.stage,'landed');
    }
  }
});
test('Missing the one-second counter window ends cleanly. Retrying cannot continue the old exchange.',()=>{
  const r=sparring(true),at=swing(r).at;
  while(r.w.tick<at)r.step(at-r.w.tick===1);
  for(let i=0;i<HZ;i++)r.step(false);
  assert.equal(r.stage,'late');assert.equal(r.finished,true);
  assert.equal(r.strike(),false);assert.equal(r.foe.max,r.foe.health);
  const next=sparring(true);
  assert.notEqual(next.p,r.p);assert.equal(next.p.counterUntil,0);
  assert.equal(swing(next).at,at);
});
