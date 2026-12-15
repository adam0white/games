// Public show lengths at seed 12, set 1. Count rendered ticks, including
// the final drop, replies, tempo changes and automatic changes of town.
import assert from 'node:assert/strict';
import {roster} from './test-roster.mjs';
import {runSet,cueFor} from './sets.js';
import {guidedSeconds} from './sim.js';
import {words as W} from './text.js';

const length=[0,21,8,8,9,24,12,16,9,20];
const silent=[0,4842,3224,3361,3172,6450,3829,3408,3350,3867];
const idle={down:false,x:.5,y:.5};
const create=(n,first=false)=>{
  const j=roster.get(n);
  return runSet(n,j.create({mode:'production',seed:12,set:j.sets(12,1)}),first);
};
const results=[];
for(const [n,j] of roster){
  const part=j.meta.id;
  // Waiting for the opening is independent of the first-show tutorial.
  for(const first of [true,false]){
    const s=create(n,first);
    if(n===6){s.step({...s.aim(),down:true});s.step(idle);}
    for(let k=0;k<1000;k++)s.step(n===6 || k%2?idle:{x:.01,y:.01,down:true});
    assert.ok(!s.done() && !s.view().tickCount && !s.view().sections?.length,part+' wrong start');
    assert.equal(s.view().phase,'ready');
    if(n===6){
      s.step({x:.01,y:.01,down:true});
      assert.equal(s.view().phase,'hold','anywhere on the board starts Street after Run');
    }
  }
  const row={part};
  for(const miss of [true,false]){
    const s=create(n);
    let frames=0;
    while(!s.done() && frames<8000){
      const g=s.view();
      // Only make opening contact. Do not use the timing of any later
      // cue to decide when to pick the hand back up.
      const moved=g.tickCount>2;
      const p=j.bots.careful(s);
      const hand=moved && (!miss || !g.sections?.length) ? idle : p;
      // A saved shortcut or an old button cannot settle a partial show.
      s.step(g.bank && !miss ? {...hand,key:'bank'} : hand);
      frames++;
      if(frames<=300)assert.ok(!s.done(),part+' ended within five seconds');
    }
    const r=s.result(), rows=s.view().sections;
    assert.ok(s.done(),part);
    assert.equal(rows.length,length[n],part);
    assert.equal(r.attempts,length[n],part);
    assert.equal(rows[0].score,0);
    assert.ok(rows[0].miss && (W.coachWords.causes[rows[0].miss]||W.coachWords.missed[n-1]));
    assert.equal(r.score,Math.round(100*rows.map(v=>v.score).reduce((a,b)=>a+b)/length[n]));
    if(miss){
      assert.equal(r.hits,length[n]-1,part);
      assert.ok(r.score>=80 && r.score<=97 && r.banked>0,part+' '+r.score);
      row.miss=r.score;
    }else{
      assert.equal(frames,silent[n],part+' full silent length');
      assert.equal(r.score,0);assert.equal(r.banked,0);
      row.idleSeconds=+(frames/60).toFixed(1);
    }
  }

  // Follow only the visible cues. Refuse every required action once, then
  // hold the wrong input for two seconds. The same cue must still be due.
  const s=create(n,true);
  let held=false,stops=[0,0];
  for(let t=0;t<8000 && !s.done();t++){
    const g=s.view(), i=g.sections?.length??0;
    const mark=cueFor(n,g,held,s.aim);
    if(i<2 && mark.stop && g.phase!=='ready'){
      const wrong=mark.want==='lift'?{...mark,down:true}:idle;
      const tick=g.tickCount;
      for(let k=0;k<120;k++)s.step(wrong);
      assert.equal(s.view().tickCount,tick,part+' moved at '+i+' '+mark.want);
      assert.ok(s.waiting);stops[i]++;
    }
    const down=['press','hold','drag','tap'].includes(mark.want);
    const key=mark.want.startsWith('flick-')?'Arrow'+mark.want[6].toUpperCase()+mark.want.slice(7):undefined;
    s.step({...mark,down,key});
    if(i>=2)assert.ok(!s.waiting);
    held=down;
  }
  assert.ok(s.done() && stops.every(Boolean),part+' '+stops);
  assert.equal(s.result().hits,2,part+' following rings');
  assert.equal(s.result().seconds,guidedSeconds[n-1]);
  assert.ok(s.result().seconds<=60);
  row.waits=stops.join('/');row.cues=s.result().score;
  results.push(row);
}
console.table(results);

// Late Bird courses can have three gates in a row. Missing the launch
// must not make the next gate unreachable or pay the stored-speed bonus.
{
  const j=roster.get(2);
  const set={...j.sets(42,40,'square'),sky:40,weather:true};
  const s=runSet(2,j.create({mode:'production',seed:42,set}));
  for(let t=0;t<5000 && !s.done();t++){
    const g=s.view();
    s.step(g.tickCount>2 && !g.sections?.length ? idle : j.bots.careful(s));
    if(s.view().i===1)assert.ok(!s.view().bursts);
  }
  assert.ok(s.done() && s.result().hits===7 && s.result().score>=80);
}

// A long hold is not a flick. A fresh release must still be possible.
{
  const s=create(5,true);
  const start={x:.5,y:.72,down:true};
  s.step(start);
  for(let t=0;t<500 && !s.waiting;t++)s.step(start);
  const tick=s.view().tickCount;
  for(let t=0;t<600;t++)s.step(start);
  assert.ok(s.waiting && s.view().tickCount===tick && tick>0);
  s.step({...start,down:false});
  assert.ok(s.waiting);
  s.step({key:'ArrowUp'});
  assert.ok(!s.waiting && s.view().tickCount===tick+1);
}
// Holding Run through the next cue cannot swallow the next fresh press.
for (const n of [6,8]){
  const s=create(n,true);
  if(n===6){s.step({...s.aim(),down:true});s.step(idle);}
  const p={...cueFor(n,s.view(),false,s.aim),down:true};
  s.step(p);
  for(let t=0;t<600 && !s.waiting;t++)s.step(p);
  assert.ok(s.waiting);
  const tick=s.view().tickCount;
  s.step(idle);
  assert.equal(s.view().tickCount,tick);
  s.step({...cueFor(n,s.view(),false,s.aim),down:true});
  assert.ok(!s.waiting);
  if(n===6)assert.ok(s.view().grip);
  else assert.ok(s.view().sections[0].score>0);
}

const street=roster.get(6);
for(const y of [0,.48,.867,1]){
  const s=runSet(6,street.create({mode:'production',seed:22,set:street.sets(22,8,'loft')}));
  const initial=s.view().lamps[1];
  s.step({down:true,x:initial/1000,y});
  s.step({down:true,x:.425,y});
  s.step({down:false,x:.425,y});
  assert.notEqual(s.view().lamps[1],initial);
  if (y===.867) {
    s.step({down:true,x:.425,y});
    s.step({down:false,x:.367,y});
    assert.equal(s.view().phase,'place');
    assert.equal(s.view().lamps[1],initial);
  }
  s.step({...s.aim(),down:true});
  for(let t=0;t<600;t++)s.step(idle);
  assert.equal(s.view().tickCount,0);
  s.step({...s.aim(),down:true});s.step(idle);
  while(s.view().t<s.view().f.seam+20)s.step(idle);
  s.step({...s.view().target,down:true});
  for(let t=0;t<500 && !s.view().i;t++)s.step(idle);
  assert.equal(s.view().i,1);assert.ok(!s.done());
  assert.equal(s.view().sections[0].score,0);
  for(let t=0;t<600 && s.view().i===1;t++)s.step(street.bots.careful(s));
  assert.ok(s.view().sections[1].score>0);
}
console.log('PASS Street drag, Run, ten seconds away, late first crossing, second crossing scores');
