import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fresh, act, advance, earn, restore, ready, supply, baseRate, windows, lit, pattern,
  task, exceptionLevel, ruleEffect, instrument, repairMark, bands, teachingPlates, forecast, copyPlate, relightInfo, nightGrade, PROMOTION, SETTLE, LEG, PROOF, EXPOSURE, WATCH } from './sim.js';
import { directTool, frameBox, toolValue, paint } from './art.js';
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
  if(!s.craft.values.length){point(s,'down',.08);point(s,'up',limit(wick+misses[0]));}
  advance(s,SETTLE);
  point(s,'down',.4);advance(s,3.4*limit(oil+misses[1]));point(s,'up',.4);
  advance(s,SETTLE);
  point(s,'down',.18);advance(s,2.65*limit(strike+misses[2]));point(s,'up',.83);
}
function twoPlates(errors) {
  const s=fresh(1771);ok(s,'start');craft(s,errors);ok(s,'make','draft');craft(s,errors);return s;
}
function examine(s) {
  advance(s,PROOF);ok(s,'test','draft');ok(s,'test','draft');advance(s,EXPOSURE);
  ok(s,'test','still');ok(s,'test','still');return advance(s,EXPOSURE);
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
  assert.equal(s.craft.values.length,0);assert.equal(s.book.length,0);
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
  assert.equal(s.proof.complete,false);near(s.proof.samples.draft,EXPOSURE/2);
  ok(s,'test','draft');advance(s,EXPOSURE);ok(s,'test','still');ok(s,'test','still');
  assert.deepEqual(advance(s,EXPOSURE),{type:'audition',pass:false});
  assert.equal(advance(s,15),undefined);assert.equal(act(s,{type:'sign'}),false);
  const old=s.pupil.q;ok(s,'make','draft');craft(s);ok(s,'teach','draft');assert.ok(s.pupil.q>old);
  assert.deepEqual(examine(s),{type:'audition',pass:true});ok(s,'sign');assert.equal(s.round,1);
});
test('the checkpoint preserves the actual plate, route, light and inherited cut and fill',()=>{
  const a=careful.checkpoint;
  assert.deepEqual(a.pupil,careful.preNight.pupil);assert.equal(a.signed,3);assert.ok(a.trips>=1);
  assert.deepEqual(a.lastRoute,careful.finalDelivery.route);near(a.light,careful.finalDelivery.light+baseRate(a)*PROMOTION);
  assert.deepEqual(a.streetLights,[3,3,3]);assert.ok(a.light>0);
  assert.ok(a.pupil.habits[0]>.8&&a.pupil.habits[1]<.1);
  const alt=play({method:'still'}).checkpoint;assert.ok(alt.pupil.habits[1]>.8&&alt.pupil.habits[0]<.1);
});
test('taught supply and ordered stops determine delivered windows and the next batch',()=>{
  const s=careful.checkpoint,b=sloppy.checkpoint;
  assert.equal(supply(s,[1]).request,3);assert.equal(supply(s,[1,2]).request,5);
  assert.deepEqual(supply(s,[1,2]).received,[0,2,3]);assert.deepEqual(supply(s,[2,1]).received,[0,3,2]);
  assert.ok(supply(s,[1,2]).built>supply(b,[1,2]).built);
  const z=copy(careful.checkpoint);z.stage='street';
  ok(z,'stop',1);ok(z,'stop',2);ok(z,'dispatch');advance(z,LEG);const old=baseRate(z);
  ok(z,'stop',2);ok(z,'dispatch');advance(z,LEG);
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
  const a=copy(careful.preNight);ok(a,'cart',1);advance(a,3.25);
  const b=roundTrip(a),old=copy(a.storm),resource=a.light;
  earn(a,7*86400);
  for(let i=0;i<168;i++) earn(b,3600);
  near(a.light,b.light);near(a.light-resource,baseRate(a)*7*86400);assert.deepEqual(a.storm,old);
  const c=copy(careful.preNight),d=copy(c);for(let i=0;i<100;i++)advance(c,.5);
  earn(d,50);near(c.light,d.light);near(c.produced,d.produced);assert.equal(c.storm.phase,'plan');
});
test('one load, two boards and a bell score exactly the committed windows once',()=>{
  const s=copy(careful.preNight);
  ok(s,'cargo','oil');ok(s,'cart',0);ok(s,'cart',1);ok(s,'shutter',1);ok(s,'shutter',2);
  assert.equal(act(s,{type:'shutter',id:0}),false);
  const final=windows(s,0);advance(s,3600);assert.equal(s.storm.lampSeconds,0);
  ok(s,'commit');assert.deepEqual(s.storm.final,final);near(s.storm.lampSeconds,lit(final)*WATCH);
  assert.equal(act(s,{type:'commit'}),false);assert.equal(act(s,{type:'cart',id:0}),false);
  advance(s,500);const resumed=roundTrip(s);ok(resumed,'bell');
  assert.equal(resumed.storm.watch,1);assert.deepEqual(resumed.storm.boards,[0,0,0]);assert.equal(resumed.storm.cart,null);
  assert.equal(act(resumed,{type:'bell'}),false);
  const z=careful.s.storm;assert.equal(z.log.length,6);
  near(z.log.reduce((n,x)=>n+x.seconds,0),Object.values(z.byReason).reduce((n,x)=>n+x,0));
  assert.equal(careful.s.result.score,Math.round(z.lampSeconds/792*100));
});
test('a miss, a precise relight, and five seconds away give distinct results at the same window',()=>{
  const s=copy(careful.preNight);ok(s,'commit');ok(s,'bell');ok(s,'relight');
  const {target,site}=relightInfo(s);const miss=copy(s),timeout=copy(s);
  advance(timeout,5);assert.equal(timeout.storm.phase,'plan');assert.equal(timeout.storm.watch,1);assert.equal(timeout.storm.fit,'miss');
  point(miss,'down',.3);advance(miss,(target-.14)*3.4);point(miss,'up',.3);assert.equal(miss.storm.fit,'near');
  advance(s,.8);point(s,'down',.2);const paused=roundTrip(s);earn(paused,86400);near(paused.storm.remaining,4.2);
  assert.equal(paused.hold,null);point(paused,'down',.2);advance(paused,target*3.4);point(paused,'up',.2);
  assert.equal(paused.storm.fit,'hit');assert.equal(act(paused,{type:'relight'}),false);
  for(const state of [miss,timeout,paused])ok(state,'commit');
  for(const state of [miss,timeout])assert.equal(state.storm.final[site*4+3],'out');
  assert.equal(paused.storm.final[site*4+3],'relit');
  near(paused.storm.lampSeconds-miss.storm.lampSeconds,WATCH);
});
test('the local header file is byte-identical to Intern’s',()=>{
  const here=new URL('./_headers',import.meta.url),source=new URL('../intern/_headers',import.meta.url);
  assert.deepEqual(readFileSync(here),readFileSync(source));
});

test('far trim stops at the shears and reports Miss on release',()=>{
  const s=fresh();ok(s,'start');const target=s.craft.target[0];
  point(s,'down',target);point(s,'move',1);point(s,'up',1);
  assert.equal(s.craft.values.length,0);assert.equal(s.feedback.verdict,'miss');
  point(s,'down',.05);point(s,'up',target+.12);
  assert.equal(s.feedback.verdict,'near');near(s.craft.values[0]-target,.12);
});
test('parked street cart earns nothing before dispatch, including during absence',()=>{
  const s={...copy(careful.checkpoint),stage:'street',trips:0,trip:null};
  const before=[s.light,s.produced];ok(s,'stop',0);advance(s,45);earn(s,7200);
  assert.deepEqual([s.light,s.produced],before);
  ok(s,'dispatch');advance(s,1);assert.ok(s.light>before[0]);
});
test('the rendered cart stays at its depot until the first dispatched trip',()=>{
  const s={...copy(careful.checkpoint),stage:'street',trips:0,trip:null,route:[],streetLights:[0,0,0]};
  const rects=[],routeLines=[];
  const gradient=()=>({addColorStop(){}});
  const ctx=new Proxy({
    createRadialGradient:gradient,createLinearGradient:gradient,getTransform:()=>({a:1,b:0}),
    setLineDash(d){if(d.join(',')==='4,4')routeLines.push(d);},
    fillRect(x,y,w,h){if(w===10 && h===6 && this.fillStyle==='#ffe0a0')rects.push([x,y]);}
  },{get:(ctx,k)=>ctx[k]??(()=>{})});
  const canvas={clientWidth:360,clientHeight:320,getContext:()=>ctx};
  const render=()=>paint(canvas,s,{time:s.time});
  const original=globalThis.Path2D;
  try{
    globalThis.Path2D=class {};
    render();ok(s,'stop',1);advance(s,2);render();
    assert.deepEqual(rects,[[27,182],[27,182]]);
    ok(s,'dispatch');advance(s,LEG/2);render();assert.deepEqual(rects.at(-1),[103,131.5]);
    advance(s,LEG/2);render();assert.deepEqual(rects.at(-1),[27,182]);
    const before=[rects.length,routeLines.length];
    for(const state of [careful.checkpoint,careful.preNight,careful.s])paint(canvas,state,{time:0});
    assert.deepEqual([rects.length,routeLines.length],before);
  }finally{if(original===undefined)delete globalThis.Path2D;else globalThis.Path2D=original;}
});
test('teaching plate two keeps its actual number and marks even when plate one scored higher',()=>{
  const s=fresh();ok(s,'start');craft(s);ok(s,'make','still');craft(s,[.05,.05,.05]);
  assert.equal(s.last.id,2);ok(s,'teach','still');
  assert.equal(s.pupil.example.id,2);assert.deepEqual(s.pupil.example.values,s.last.values);
  assert.equal(s.pupil.plates[0],2);
});

test('pour and spark stay parked for the first 700ms after the preceding release',()=>{
  const s=fresh();ok(s,'start');point(s,'down',.2);point(s,'up',s.craft.target[0]);
  point(s,'down',.5);advance(s,.71);near(instrument(s),0);
  advance(s,SETTLE-.71+3.4*s.craft.target[1]);near(instrument(s),s.craft.target[1]);
  point(s,'up',.5);assert.equal(s.feedback.verdict,'hit');
  advance(s,.71);near(instrument(s),0);advance(s,SETTLE-.71+.265);near(instrument(s),.1);
});
test('the cowl notch on the glass and the ruler agree at phone and desktop scales',()=>{
  const s=copy(careful.checkpoint);visit(s,0);ok(s,'tool','hand');
  for(const [w,h] of [[320,240],[414,425],[797,660]]){
    const box=frameBox(w,h),angle=(repairMark[0]-.5)*Math.PI*5/6;
    const x=183+32*Math.sin(angle),y=80-32*Math.cos(angle);
    assert.equal(directTool(s,x,y),'cowl');
    near(toolValue('cowl',box.x+x*box.k,box.y+y*box.k,box),repairMark[0]);
    near(toolValue('ruler',box.x+(42+276*repairMark[0])*box.k,0,box),repairMark[0]);
  }
  const tight=copy(s);point(tight,'down',.02);point(tight,'up',repairMark[0]);
  point(s,'down',.12);point(s,'up',repairMark[0]+.17);
  assert.equal(s.feedback.verdict,'near');assert.equal(s.faults[0].hand,true);
  assert.equal(s.faults[0].fit,'near');assert.ok(s.faults[0].quality<tight.faults[0].quality);
  assert.equal(roundTrip(s).faults[0].value,s.feedback.value);
});
test('three missed repairs persist through reload, widen the band and accept the assisted retry',()=>{
  const s=copy(careful.checkpoint);visit(s,1);ok(s,'tool','hand');
  for(let i=0;i<3;i++){point(s,'down',0);point(s,'up',0);assert.equal(s.tool,'hand');}
  const b=roundTrip(s);assert.equal(b.misses,3);assert.ok(bands(b.misses).near>bands(1).near);
  point(b,'down',0);point(b,'up',0);assert.equal(b.faults[1].hand,true);assert.equal(b.feedback.verdict,'near');
});
test('dispatch lights distinct windows once and a parked cart cannot finish the street',()=>{
  const s={...copy(careful.checkpoint),stage:'street',streetLights:[0,0,0],route:[],trips:0};
  ok(s,'stop',0);assert.equal(act(s,{type:'checkpoint'}),false);ok(s,'dispatch');
  const short=copy(s);advance(short,LEG);advance(s,100);
  assert.equal(s.trip,null);near(s.light,short.light);assert.deepEqual(s.streetLights,[3,0,0]);
  ok(s,'stop',0);ok(s,'dispatch');advance(s,LEG);assert.deepEqual(s.streetLights,[3,0,0]);
  assert.equal(act(s,{type:'checkpoint'}),false);
  for(const i of [1,2]){ok(s,'stop',i);ok(s,'dispatch');advance(s,LEG);}
  ok(s,'checkpoint');assert.ok(s.promotion);assert.equal(act(s,{type:'visit',id:0}),false);
  advance(s,1);const b=roundTrip(s);ok(b,'skipPromotion');ok(b,'visit',0);
  advance(s,PROMOTION-1);assert.equal(s.promotion,null);ok(s,'visit',0);
});
test('audition taps accelerate the demonstration and apply the two physical loads',()=>{
  const s=twoPlates([0,0,0]);ok(s,'teach','draft');
  ok(s,'speed');assert.ok(s.proof.elapsed>0 && s.time===s.craft.started+s.last.seconds);
  while(s.proof.elapsed<PROOF)ok(s,'speed');
  for(const id of ['draft','still']){
    ok(s,'test',id);advance(s,10);near(s.proof.samples[id],EXPOSURE/2);
    ok(s,'test',id);ok(s,'test',id);near(s.proof.samples[id],EXPOSURE);
  }
  advance(s,.01);assert.equal(s.proof.complete,true);
});
test('shutters can be lifted and reassigned before commit; duplicate inputs never exceed stock',()=>{
  const s=copy(careful.preNight);
  for(const site of [0,0,2,0,1,2]){
    act(s,{type:'shutter',id:site});
    assert.ok(s.storm.boards.reduce((a,b)=>a+b)<=2);
  }
  assert.deepEqual(s.storm.boards,[0,1,1]);const b=roundTrip(s);
  assert.deepEqual(windows(b,0),windows(s,0));ok(b,'commit');ok(b,'bell');
  assert.deepEqual(b.storm.boards,[0,0,0]);
});
test('0.1 saves resume the chosen plate, remaining delivery and proving chamber',()=>{
  const old={...copy(careful.checkpoint),version:'0.1.0',stage:'street',trip:{elapsed:6,route:[0]},delivered:[1,0,3]};
  delete old.streetLights;old.proof.elapsed=12;old.proof.samples={draft:4,still:2};
  delete old.proof.load;const migrated=roundTrip(old);
  assert.equal(migrated.version,'0.3.0');assert.deepEqual(migrated.streetLights,[1,0,3]);
  assert.deepEqual(migrated.pupil.plates,old.pupil.plates);
  near(migrated.trip.elapsed,LEG/2);advance(migrated,LEG/2);assert.equal(migrated.trip,null);
  old.stage='proof';old.hired=false;old.proof.test='still';old.proof.complete=false;
  const proof=roundTrip(old);near(proof.proof.samples.still,EXPOSURE/2);
  advance(proof,EXPOSURE/2);assert.equal(proof.proof.complete,true);
});

test('B4 hood filed at Crack clears Gust on the map, checklist and Night gate',()=>{
  const s=copy(careful.checkpoint);visit(s,1);stamp(s,'hood');hand(s,1);hand(s,2);
  visit(s,3);for(const bit of pattern(s))ok(s,'flash',bit);ok(s,'back');
  assert.deepEqual([0,1,2].map(i=>exceptionLevel(s,i)),[2,2,2]);
  assert.equal(ready(s),true);ok(s,'night');
});

test('0.2 journeys, completed watches and finished scores survive the upgrade',()=>{
  const street={...copy(careful.checkpoint),stage:'street',version:'0.2.0',trip:{route:[0],elapsed:3}};
  near(roundTrip(street).trip.elapsed,.6*LEG);assert.ok(LEG<1.5);
  const old=copy(careful.preNight);old.version='0.2.0';
  const first=careful.s.storm.log[0];
  old.storm={watch:1,log:[first],lampSeconds:first.seconds,byReason:{cart:first.seconds},stops:[],elapsed:6};
  const b=roundTrip(old);assert.equal(b.storm.watch,1);near(b.storm.lampSeconds,first.seconds);
  assert.deepEqual(b.storm.log,old.storm.log);ok(b,'commit');ok(b,'bell');
  const end=copy(careful.s);end.version='0.2.0';end.result.score=68;
  assert.equal(roundTrip(end).result.score,68);ok(end,'retryNight');
  assert.equal(end.result,null);assert.equal(end.storm.log.length,0);assert.deepEqual(end.pupil,careful.s.pupil);
});
test('each style offers its best and latest plates by id with their original scores',()=>{
  const s=fresh();ok(s,'start');craft(s,[.084,.084,.084]);ok(s,'make','draft');craft(s,[.032,.032,.032]);
  ok(s,'make','still');craft(s,[.156,.156,.156]);ok(s,'make','draft');craft(s,[.036,.036,.036]);
  assert.deepEqual(teachingPlates(s,'still').map(p=>p.q),[79,61]);
  assert.deepEqual(teachingPlates(s,'draft').map(p=>p.q),[92,91]);
  for(const p of s.book){const t=copy(s);ok(t,'teach',p.id);assert.deepEqual(t.pupil.example,p);}
});
test('every watch names three threats and prices, and lessons decide unattended windows',()=>{
  const a=careful.preNight,b=play({method:'still'}).preNight;
  for(let w=0;w<6;w++){
    const f=forecast(a,w);assert.equal(new Set(f.map(x=>x.cost)).size,3);assert.equal(new Set(f.map(x=>x.hazard)).size,3);
    for(const [i,{hazard}] of f.entries())if(hazard!=='swell'){
      const [strong,weak]=hazard==='draft'?[a,b]:[b,a];
      assert.ok(windows(strong,w).slice(i*4,i*4+4).includes(hazard));
      assert.ok(!windows(weak,w).slice(i*4,i*4+4).includes(hazard));
    }
  }
  assert.deepEqual([0,44,45,79,100].map(nightGrade),['lost','lost','harbor','harbor','beacon']);
});
test('a glass trim needs eight CSS pixels of drag before the shears can cut',()=>{
  const s=fresh();ok(s,'start');const target=s.craft.target[0];
  for(const travel of [0,7.99,8]){
    point(s,'down',1);act(s,{type:'up',v:target,travel});
    assert.equal(s.craft.values.length,travel===8?1:0);
  }
});

test('same-plate flame comparison respects the physical stop on a clipped cut',()=>{
  const p={errors:[-.4,0,0]},target=[.2,.5,.5];
  const copy=copyPlate(p,target);assert.deepEqual(copy.values,[0,.5,.5]);assert.equal(copy.q,83);
});
test('the two pilot windows affect the grade on an otherwise identical careful night',()=>{
  const missed=careful.s.storm.log.map(w=>w.grid.filter(r=>r==='relit').length);
  assert.deepEqual(missed,[0,1,0,0,1,0]);
  const withoutPilots=Math.round(100*(careful.s.storm.lampSeconds-2*WATCH)/(72*WATCH));
  assert.equal(nightGrade(withoutPilots),'harbor');assert.equal(nightGrade(careful.s.result.score),'beacon');
});
