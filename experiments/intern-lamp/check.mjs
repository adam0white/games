import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fresh, act, advance, earn, restore, ready, supply, baseRate, windows, lit, pattern,
  task, exceptionLevel, ruleEffect, PROOF, EXPOSURE, WATCH, RELIEF } from './sim.js';
import { play } from './bots.mjs';
const copy=structuredClone;
const ok=(s,type,id)=>assert.equal(act(s,{type,id}),true,type);
const point=(s,type,v)=>act(s,{type,v});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const roundTrip=s=>restore(JSON.parse(JSON.stringify(s)));
const careful=play(), sloppy=play({accuracy:.60});
function craft(s, misses=[0,0,0]) {
  const [wick,oil,strike]=s.craft.target;
  const limit=n=>Math.max(0,Math.min(1,n));
  point(s,'down',.08); point(s,'up',limit(wick+misses[0]));
  point(s,'down',.4);advance(s,3.4*limit(oil+misses[1]));point(s,'up',.4);
  point(s,'down',.18);advance(s,2.65*limit(strike+misses[2]));point(s,'up',.83);
}
function twoPlates(errors) {
  const s=fresh(1771);ok(s,'start');craft(s,errors);ok(s,'make','draft');craft(s,errors);return s;
}
function examine(s) {
  advance(s,PROOF);ok(s,'test','draft');advance(s,EXPOSURE);
  ok(s,'test','still');return advance(s,EXPOSURE);
}
function visit(s,i){if(s.stage==='detail'||s.stage==='ship')ok(s,'back');ok(s,'visit',i);}
function stamp(s,id){ok(s,'tool','rule');ok(s,'stamp',id);}
function hand(s,i){
  visit(s,i);ok(s,'tool','hand');point(s,'down',.1);
  if(i===2)advance(s,.57*3.4);
  point(s,'up',[.31,.69,.1][i]);
}

test('deterministic work orders and unseen audition combinations over 128 seeds',()=>{
  for(let seed=0;seed<128;seed++){
    const samples=new Set();
    for(let j=0;j<9;j++){
      const sample=task(seed,j);assert.deepEqual(sample,task(seed,j));
      assert.ok(sample.every(v=>v>0&&v<1));samples.add(sample.join(','));
    }
    assert.equal(samples.size,9);
    for(let j=100;j<103;j++)assert.ok(!samples.has(task(seed,j,true).join(',')));
  }
});
test('clock alone cannot make a lamp, promote, or enter the checkpoint',()=>{
  const s=fresh();advance(s,1000);assert.equal(s.stage,'cover');ok(s,'start');advance(s,1000);
  for(const type of ['teach','sign','checkpoint','night','bell'])assert.equal(act(s,{type,id:'still'}),false);
  assert.equal(s.book.length,0);assert.equal(s.light,0);
});
test('cancel, out-of-bounds pointer and repeated taps cannot sign a plate',()=>{
  const s=fresh();ok(s,'start');assert.equal(point(s,'up',.5),false);assert.equal(point(s,'down',NaN),false);
  point(s,'down',.4);ok(s,'cancel');assert.equal(point(s,'up',.4),false);assert.equal(s.craft.values.length,0);
  for(let i=0;i<10;i++){point(s,'down',.5);point(s,'up',.5);advance(s,1);}
  assert.equal(s.craft.values.length,2);assert.equal(s.book.length,0);
});
test('perfect craft measures 100 and a signed error follows the changed marks',()=>{
  const s=twoPlates([.08,-.12,.04]);ok(s,'teach','draft');
  s.pupil.errors.forEach((v,i)=>near(v,[.08,-.12,.04][i]));
  assert.equal(s.pupil.flaw,1);
  assert.ok(s.book.every(p=>p.target[1]>s.proof.target[1]));
  s.proof.target.forEach((v,i)=>near(s.proof.values[i]-v,[.08,-.12,.04][i]));
  const perfect=twoPlates([0,0,0]);assert.equal(perfect.best,100);
  assert.ok(perfect.last.seconds<12);assert.notDeepEqual(s.pupil.example.target,s.proof.target);
});
test('audition needs both exposures, emits one result, and a failed proof can be corrected',()=>{
  const s=twoPlates([.32,.40,.38]);ok(s,'teach','draft');
  assert.equal(act(s,{type:'sign'}),false);advance(s,PROOF);ok(s,'test','draft');advance(s,EXPOSURE*3);
  assert.equal(s.proof.complete,false);ok(s,'test','still');assert.deepEqual(advance(s,EXPOSURE),{type:'audition',pass:false});
  assert.equal(advance(s,15),undefined);assert.equal(act(s,{type:'sign'}),false);
  const old=s.pupil.q;ok(s,'make','draft');craft(s);ok(s,'teach','draft');assert.ok(s.pupil.q>old);
  assert.deepEqual(examine(s),{type:'audition',pass:true});ok(s,'sign');assert.equal(s.round,1);
});
test('the checkpoint preserves the actual plate, route, light and inherited cut and fill',()=>{
  const a=careful.checkpoint;
  assert.deepEqual(a.pupil,careful.preNight.pupil);assert.equal(a.signed,3);assert.ok(a.trips>=1);
  assert.deepEqual(a.lastRoute,[0,2]);assert.ok(a.light>0);
  assert.ok(a.pupil.habits[0]>.8&&a.pupil.habits[1]<.1);
  const alt=play({method:'still'}).checkpoint;assert.ok(alt.pupil.habits[1]>.8&&alt.pupil.habits[0]<.1);
});
test('taught supply and ordered stops determine delivered windows and the next batch',()=>{
  const s=careful.checkpoint,b=sloppy.checkpoint;
  assert.equal(supply(s,[1]).request,3);assert.equal(supply(s,[1,2]).request,5);
  assert.deepEqual(supply(s,[1,2]).received,[0,2,3]);assert.deepEqual(supply(s,[2,1]).received,[0,3,2]);
  assert.ok(supply(s,[1,2]).built>supply(b,[1,2]).built);
  const z=copy(careful.preNight);const old=baseRate(z);
  ok(z,'routeMode');ok(z,'stop',2);ok(z,'dispatch');
  assert.ok(baseRate(z)<old);assert.deepEqual(z.lastRoute,[2]);
});
test('ward rules use two slots, affect neighboring fronts and recover from a mistaken stamp',()=>{
  const s=copy(careful.checkpoint);visit(s,0);stamp(s,'hood');
  assert.equal(s.response,'sealed');assert.equal(ruleEffect(s,'gust'),1);assert.equal(exceptionLevel(s,1),0);
  visit(s,2);stamp(s,'feed');assert.equal(s.rules.length,2);
  visit(s,1);ok(s,'tool','rule');assert.equal(act(s,{type:'stamp',id:'brace'}),false);
  ok(s,'lift','feed');ok(s,'stamp','brace');assert.equal(exceptionLevel(s,0),0);
  visit(s,0);stamp(s,'brace');assert.equal(s.response,'misfire');
  hand(s,0);stamp(s,'brace');assert.equal(s.response,'protected');assert.equal(exceptionLevel(s,0),2);
  assert.equal(exceptionLevel(s,0,1),0);
  const clean=copy(careful.checkpoint);visit(clean,0);stamp(clean,'feed');assert.equal(clean.response,'unmatched');
});
test('unattended faults are dark on the map and local hand repairs wear off at different watches',()=>{
  const s=copy(careful.checkpoint);
  for(let i=0;i<3;i++)assert.equal(windows(s)[4*i+3],'out');
  for(let i=0;i<3;i++)hand(s,i);
  assert.ok(windows(s).filter((_,i)=>i%4===3).every(r=>r!=='out'));
  assert.deepEqual([0,1,2].map(i=>exceptionLevel(s,i,3)),[1,2,1]);
});
test('the mast accepts ordered signals, charges once per mooring, and waits through absence',()=>{
  const s=copy(careful.checkpoint);assert.equal(ready(s),false);assert.equal(act(s,{type:'night'}),false);
  visit(s,3);const p=pattern(s),before=s.light;
  ok(s,'flash',1-p[0]);assert.equal(s.ships,0);assert.equal(s.light,before);
  ok(s,'flash',p[0]);earn(s,300);assert.deepEqual(s.signal,[p[0]]);
  const saved=roundTrip(s),light=saved.light;
  ok(saved,'flash',p[1]);ok(saved,'flash',p[2]);assert.equal(saved.ships,1);near(saved.light,light-1);
});
test('reload preserves a pending fault and cancels only the unfinished gesture',()=>{
  const s=copy(careful.checkpoint);visit(s,2);ok(s,'tool','hand');point(s,'down',.4);advance(s,.4);
  const b=roundTrip(s);assert.equal(b.stage,'detail');assert.equal(b.focus,2);assert.equal(b.tool,'hand');
  assert.equal(b.hold,null);assert.equal(point(b,'up',.4),false);assert.deepEqual(b.pupil,s.pupil);
  for(const bad of [null,{version:'bad'}, {...b,pupil:{}},{...b,stage:'unknown'}])assert.equal(restore(bad),null);
});
test('a week away earns the online rate without playing the storm or consuming a decision',()=>{
  const a=copy(careful.preNight);ok(a,'crew',1);advance(a,3.25);
  const b=roundTrip(a),old=copy(a.storm),resource=a.light;
  earn(a,7*86400);
  for(let i=0;i<168;i++) earn(b,3600);
  near(a.light,b.light);near(a.light-resource,baseRate(a)*7*86400);assert.deepEqual(a.storm,old);
  const c=copy(careful.preNight),d=copy(c);for(let i=0;i<100;i++)advance(c,.5);
  earn(d,50);near(c.light,d.light);near(c.produced,d.produced);assert.equal(c.storm.elapsed,0);
});
test('one tender works at one landing and the score integrates actual lit window-seconds',()=>{
  const s=copy(careful.preNight);const idle=windows(s,0);
  ok(s,'crew',0);const first=windows(s,0,0);advance(s,4);ok(s,'crew',2);const last=windows(s,0,2);advance(s,7);
  near(s.storm.watchSeconds,lit(first)*4+lit(last)*7);
  for(let j=4;j<12;j++)assert.equal(idle[j],first[j]);
  advance(s,500);assert.equal(s.storm.watch,0);assert.equal(s.storm.elapsed,11);
  ok(s,'bell');assert.equal(s.storm.crew,null);
  const z=careful.s.storm;assert.equal(z.log.length,6);assert.equal(careful.s.result.grid.length,12);
  near(z.log.reduce((n,x)=>n+x.seconds,0),Object.values(z.byReason).reduce((n,x)=>n+x,0));
  assert.equal(careful.s.result.score, Math.round(z.lampSeconds/792*100));
});
test('relief crosses exactly one bell, preserves excess time and can resume mid-watch',()=>{
  const s=copy(careful.preNight);ok(s,'crew',0);assert.equal(act(s,{type:'relief',id:1}),false);
  advance(s,RELIEF);ok(s,'relief',1);const b=roundTrip(s);
  advance(s,WATCH-RELIEF+1.5);for(let j=0;j<11;j++)advance(b,.5);
  assert.deepEqual(s.storm,b.storm);assert.equal(s.storm.watch,1);assert.equal(s.storm.crew,1);assert.equal(s.storm.elapsed,1.5);
});
test('the local header file is byte-identical to Intern’s',()=>{
  const here=new URL('./_headers',import.meta.url),source=new URL('../intern/_headers',import.meta.url);
  assert.deepEqual(readFileSync(here),readFileSync(source));
});
