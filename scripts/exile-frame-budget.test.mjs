import assert from 'node:assert/strict';
import test from 'node:test';
import { autoDetail, frameBudget, titleProbe } from '../experiments/exile/frontier/unity/display.js';

function stream(view={engine:'three'}){
  let now=0;
  const budget=frameBudget(),results=[];
  const frames=(n,gap,paint=true)=>{
    for(let i=0;i<n;i++){
      now+=typeof gap==='function'?gap(i):gap;
      if(view.unity&&paint)view.unity.presented=now;
      const decision=budget.sample(view,now);
      if(decision)results.push([decision,now]);
    }
    return results.map(([d])=>d);
  };
  return {budget,frames,results};
}

test('accept steady 30 and 60 fps, isolated compiles and an inactive renderer',()=>{
  for(const step of [1000/30,1000/60]){
    const s=stream();
    assert(!s.frames(600,i=>i%67?step:310).includes('reduce'));
  }
  const u=stream({engine:'unity',unity:{presented:0}});
  assert.deepEqual(u.frames(900,1000/144,false),[]);
});

test('recurring long frames hide behind a fast median',()=>{
  const s=stream();
  assert(!s.frames(55,i=>i%6?16:82).length);
  assert.equal(s.frames(100,i=>i%6?16:82)[0],'reduce');
  assert(s.results[0][1]<4000);
  const t=stream();
  assert.equal(t.frames(75,50)[0],'reduce');
});

test('sample Unity presentations once even if callbacks arrive at 144 Hz',()=>{
  const view={engine:'unity',unity:{presented:0}},s=stream(view);
  for(let n=0;n<70;n++){
    s.frames(7,1000/144,false);
    s.frames(1,1000/144);
  }
  assert.deepEqual(s.results.map(([d])=>d),['reduce']);
  // Active renderer switches and a hidden tab both break a streak.
  view.engine='three';
  s.frames(100,1000/60);
  s.budget.reset();
  s.frames(1,72000);
  s.frames(100,1000/60);
  assert.equal(s.results.length,1);
  s.frames(220,1000/60);
  assert.equal(s.results[1][0],'recover');
});

test('recovery needs consecutive stable samples',()=>{
  const s=stream();
  s.frames(100,1000/60);
  s.frames(120,1000/30);
  assert.equal(s.results.length,0);
  s.frames(360,1000/60);
  assert.equal(s.results[0][0],'recover');
  assert(s.results[0][1]>8000);
});

// Browser callbacks can continue at 144 Hz while the title paints at 24 Hz.
// For Three, use changes to the rendered frame count. Unity acknowledges
// a packet on its own clock, even after the Three renderer has been freed.
function title(engine='three',high=false){
  const probe=titleProbe(high),view={engine,renderer:{info:{render:{frame:0}}},unity:{presented:0}};
  let now=0,answer;
  const frame=(gap,draw=true)=>{
    now+=gap;
    if(draw){
      if(view.engine==='unity')view.unity.presented=now;
      else view.renderer.info.render.frame+=2;
    }
    answer??=probe.sample(view,now);
  };
  const run=(n,dt,draw=()=>true)=>{
    for(let i=0;i<n;i++)frame(dt,draw(i));
    return answer;
  };
  return {probe,view,frame,run,get now(){return now;},get answer(){return answer;}};
}

test('let compilation finish, lift both title caps briefly, and accept stable 30 and 60 Hz',()=>{
  for(const engine of ['three','unity'])for(const divisor of [6,115]){
    const s=title(engine);
    s.run(9,160);
    assert.equal(s.probe.burst,false);
    assert.equal(s.answer,undefined);
    for(let i=0;!s.probe.burst&&i<240;i++)s.frame(1000/144,i%divisor===0);
    assert(s.probe.burst&&s.now>=1800);
    // One slow compile must not select a lower level.
    s.run(8,1000/30);s.frame(300);
    assert.equal(s.run(60,1000/60),'keep');
  }
});

test('measure distinct presentations and distinguish progressively slower title scenes',()=>{
  for(const engine of ['three','unity']){
    const seen=[];
    for(const gap of [34,41,50,66,85,150]){
      const s=title(engine);
      s.run(184,10);
      assert.equal(s.answer,undefined);
      seen.push(s.run(400,5,i=>i%Math.round(gap/5)===0));
    }
    assert.equal(seen.shift(),'keep');
    assert.ok(seen.every((n,i)=>Number.isInteger(n)&&(!i||n<seen[i-1])),String(seen));
  }
});

test('persistent 3–4 Hz presentations lower detail before a quick Start, stale counters do not',()=>{
  for(const engine of ['unity','three'])for(const gap of [240,320]){
    const s=title(engine);
    s.run(181,10);
    // Deliver directly from a slow rAF, not an artificially fast clock.
    while(s.now+gap<3300)s.frame(gap);
    assert.equal(s.answer,0,engine+' '+gap+' ms');
    const silent=title(engine);
    silent.run(181,10);
    silent.frame(gap);
    silent.frame(gap);
    silent.frame(gap);
    assert.equal(silent.run(100,40,()=>false),'keep');
  }
});

test('The tutorial can start with a slow display from the first title draw',()=>{
  for(const engine of ['unity','three'])for(const gap of [220,225,270,280,290,300,310,320,330,350,370]){
    const s=title(engine,true);
    s.frame(0);
    while(s.now+gap<3300&&s.answer===undefined){
      if(s.now<1800)assert(!s.probe.burst);
      s.frame(gap);
    }
    assert.equal(s.answer,0,engine+' at '+gap+' ms');
    assert(s.now>=2700,'retain warm-up and the live measurement window');
  }
});

test('the first visible title counts once even when its draw was submitted before the first refresh',()=>{
  // Observed on a cold phone-sized Chromium. Frame 1 was submitted at boot.
  // A callback older than boot did not submit another copy of the title.
  const view={engine:'three',renderer:{info:{render:{frame:1}}}};
  const probe=titleProbe(true);
  assert.equal(probe.sample(view,727,0),undefined);
  assert.equal(probe.sample(view,4372),undefined);
  assert(probe.burst);
  for(const now of [4572,4755,4938,5122]){
    view.renderer.info.render.frame++;
    assert.equal(probe.sample(view,now),undefined);
  }
  view.renderer.info.render.frame++;
  assert.equal(probe.sample(view,5338),0);
});

test('A cold first draw can outlast the title timer. Judge the frames that follow it.',()=>{
  for(const engine of ['three','unity']){
    // First rAF can be older than the timestamp taken after boot's draw.
    // The next two callbacks in this trace took 6.7 and 1.17 seconds.
    const cold=()=>{
      const s=title(engine,true);
      s.frame(970);s.frame(-968,false);s.frame(6700);
      return s;
    };
    const slow=cold();
    assert.equal(slow.answer,undefined);
    for(const ms of [1167,366,334,283,433,300,367])slow.frame(ms);
    assert.equal(slow.answer,0,'sustained slow frames after a cold draw');
    const quick=cold();
    quick.frame(1167);
    assert.equal(quick.run(160,1000/60),'keep','compilation alone cannot cost detail');
    const stalled=cold();
    assert.equal(stalled.run(100,40,()=>false),'keep','a missing presentation cannot cost detail');
  }
});

test('visibility, renderer changes, stale acknowledgements and a stalled loader bound the title test',()=>{
  const s=title();
  s.run(15,160); // mid-sample, very slow
  s.probe.reset();
  s.frame(90000);
  assert.equal(s.probe.burst,false);
  assert.equal(s.run(170,10),undefined);
  s.run(4,110);
  s.view.engine='unity';
  s.frame(10);
  assert.equal(s.probe.burst,false);
  assert.equal(s.run(210,10),'keep');
  for(const engine of ['unity','three']){
    const missing=title(engine);
    missing.run(58,40);
    assert.equal(missing.run(60,40,()=>false),'keep');
    const changing=title(engine);
    for(let i=0;i<60&&!changing.answer;i++){
      changing.view.engine=i%2?'three':'unity';
      changing.frame(80);
    }
    assert.equal(changing.answer,'keep');
    assert.ok(changing.now<4300);
  }
});

test('Auto adjusts resolution, shadows and scenery, then backs off on a failed recovery',()=>{
  const a=autoDetail('full');
  assert.deepEqual(a.picture,{quality:'full',scale:1,distant:true,dynamic:true});
  const rows=[];
  for(let i=1;i<8;i++){
    assert(a.change('reduce',i*3000));
    rows.push(a.picture);
  }
  assert.deepEqual(rows.map(r=>r.scale),[.95,.9,.85,.8,.75,.7,.65]);
  assert.ok(rows.some(r=>!r.dynamic&&r.distant));
  assert.ok(rows.some(r=>!r.distant&&r.quality==='full'));
  assert.equal(rows.at(-1).quality,'light');
  assert(!a.change('reduce',21100));
  assert(!a.change('recover',25000));
  assert(a.change('recover',31000));
  assert(a.change('reduce',34500));
  assert(!a.change('recover',55000));
  for(let i=0;i<7;i++)assert(a.change('recover',65000+i*5000));
  assert(!a.change('recover',105000));
  assert.equal(a.picture.quality,'full');
  assert(a.picture.dynamic&&a.picture.distant);
  const low=autoDetail('light');
  assert(low.change(6,1000));
  assert(low.change('recover',10000));
  assert.equal(low.picture.quality,'light');
  assert(!low.picture.dynamic&&!low.picture.distant);
});

test('sustained slow Unity presentations reduce cost before the player falls back',()=>{
  const s=stream({engine:'unity',unity:{presented:0}});
  for(let i=0;i<22;i++){
    s.frames(7,10,false);
    s.frames(1,10);
  }
  assert.deepEqual(s.results.map(([d])=>d),['slow']);
  const a=autoDetail('full');
  assert(a.change('slow',s.results[0][1]));
  assert(!a.picture.dynamic&&!a.picture.distant);
  assert(a.picture.scale>.65);
});

test('High needs two separate visible samples before admission and never inherits Standard timing',()=>{
  for(const engine of ['unity','three']){
    const start=()=>{
      const s=title(engine,true);
      s.run(220,10);
      assert(!s.probe.high);
      for(let i=0;i<20&&!s.probe.high;i++)s.frame(10);
      assert(s.probe.high);
      assert.equal(s.answer,undefined);
      return s;
    };
    const fast=start();
    assert.equal(fast.run(90,10),'high');
    assert(fast.now<3300);
    assert.equal(start().run(21,46),'keep');
    assert.equal(start().run(98,10,()=>false),'keep');
    const compiled=start();
    compiled.frame(500);
    assert.equal(compiled.run(29,16),'keep');
    const changed=start();
    changed.view.engine=engine==='unity'?'three':'unity';
    changed.frame(10);
    assert(!changed.probe.high);
    assert.equal(changed.run(200,10),'keep');
    const hidden=start();hidden.probe.reset();
    hidden.run(173,10);
    assert(!hidden.probe.high&&!hidden.probe.burst);
    assert.equal(hidden.run(100,34),'keep');
    assert.equal(title(engine,true).run(110,1000/30),'keep');
    assert.equal(title(engine,false).run(400,10),'keep');
  }
});

test('Auto first drops High effects and cannot restart them during play',()=>{
  const standard=autoDetail('full');
  assert.equal(standard.change('standard',1600),false);
  assert.equal(autoDetail('light').change('high',1400),false);
  assert(standard.change('high',3100));
  assert.equal(standard.picture.quality,'high');
  assert(standard.change('reduce',6300));
  assert.deepEqual(standard.picture,{quality:'full',scale:1,distant:true,dynamic:true});
  assert(!standard.change('recover',18000));
  assert.equal(standard.picture.quality,'full');
  assert(standard.change('reduce',19400));
  assert.equal(standard.picture.scale,.95);
  assert(!standard.change('high',20400));
  const handoff=autoDetail('full');
  handoff.change('high',3200);
  assert(handoff.change('standard',3900));
  assert.deepEqual(handoff.picture,{quality:'full',scale:1,distant:true,dynamic:true});
  handoff.change('reduce',6000);
  assert(!handoff.change('standard',6100));
  assert.equal(handoff.picture.scale,.95);
  const sudden=autoDetail('full');
  sudden.change('high',3200);
  assert(sudden.change('slow',5400));
  assert(!sudden.picture.dynamic);
  assert.equal(sudden.picture.quality,'full');
});
