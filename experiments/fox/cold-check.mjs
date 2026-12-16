// cold32/a-report and b-report. Exercise the public controller and the
// page's persisted storage. Never insert a chapter through the test DOM.
import assert from 'node:assert/strict';
import {page,through,tree,trace} from './harness.mjs';
import {lessonHand} from './page-bot.mjs';
import {oldSave,reviewSaves,freshHouse} from './fixtures.mjs';
import {rehearsal} from './coach.js';
import {mount as callStage} from './jobs/call/view.js';
import {list,roster} from './test-roster.mjs';
import {words as W} from './text.js';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';

function callLanes(){
  const job=roster.get(5),sim=job.create({mode:'production',seed:12,set:job.sets(12,1)});
  const canvas=document.createElement('canvas');
  canvas.clientWidth=414;canvas.clientHeight=360;
  const renderer=callStage(canvas,{look:'a'}),seen=new Set();
  for(let t=0;t<8000 && !sim.done() && seen.size<4;t++){
    const g=sim.view(),lane=g.next?.lane;
    if(lane!=null && !seen.has(lane)){
      const ops=trace(()=>renderer.draw({...g,host:true},t/60));
      const bars=ops.filter(([op,x,y,w])=>op==='fillRect' && x===0 && w===5);
      assert.equal(bars.length,1);
      const [,,top,,height]=bars[0];
      // Compare the stripe to the printed direction, independently of the lane pitch.
      const hits=ops.filter(([op,label,x,y])=>op==='fillText' && /^[↑←→↓]/.test(label) && y>=top && y<=top+height);
      assert.equal(hits.length,1);
      assert.equal(hits[0][1][0],'↑←→↓'[lane]);
      assert.ok(ops.some(([op,label])=>op==='fillText' && /time to flick/.test(label)));
      seen.add(lane);
    }
    sim.step(job.bots.careful(sim));
  }
  assert.equal(seen.size,4);
}
function releaseBoundary(n,move){
  const job=roster.get(n),options={seed:12,set:n===1?{tale:1,short:true,lead:true,calm:true}:job.sets(12,1)};
  function start(){
    const r=rehearsal(job,options);
    r.select(move);
    for(let t=0;t<150;t++){
      assert.equal(r.stage,'show');
      r.step({});
    }
    assert.equal(r.stage,'wait');
    return r;
  }
  const ref=start();
  let until=0;
  while(!ref.lift && until<1500){ref.step(ref.hand);until++;}
  assert.equal(ref.message,W.coachWords.lift);
  for(const early of [25,24,1,0,-90]){
    const r=start();
    for(let t=0;t<until-early;t++)r.step({...r.hand,down:true});
    r.step({...r.hand,down:false});
    if(early===25){
      assert.equal(r.index,move);
      assert.equal(r.stage,'wait');
      r.step(r.hand);
      assert.equal(r.stage,'try');
    }else assert.ok(r.done || r.index===move+1,list[n-1]+' early '+early);
  }
}
function missedKnocks(){
  const C=W.coachWords;
  const r=rehearsal(roster.get(1),{seed:12,set:{tale:1,short:true,lead:true,calm:true}});
  r.select(1);
  while(r.stage==='show')r.step({});
  // Hold well outside the ring, both on the first press and on retry.
  const off={x:0,y:0,down:true};
  for(const knocks of [0,1,2,3]){
    let t=0;
    do{
      r.step(off);
      assert.ok(++t<900);
      if(t>=180 && r.dots<3)assert.equal(r.message,C.keepHolding);
    }while(r.dots<knocks);
    if(knocks===3)assert.equal(r.message,C.lift);
    r.step({...off,down:false});
    if(knocks===3)break;
    for(let i=0;i<120;i++){
      assert.equal(r.message,C.heldKnocks[knocks]);
      r.step({});
    }
    assert.equal(r.message,C.yourTurn);
  }
  assert.ok(r.done);
}
function stoppedMidMove(){
  for(const n of [2,4,5,7]){
    const job=roster.get(n),r=rehearsal(job,{seed:12,set:job.sets(12,1)});
    while(r.stage==='show')r.step({});
    const start=r.hand;
    if(n===5 || n===7){
      for(let t=0;t<60 && !r.lift;t++)r.step(r.hand);
      assert.ok(r.lift);
      // Returning to the start cannot undo a completed sweep.
      for(let i=0;i<95;i++)r.step(start);
      r.step({...start,down:false});
    }else{
      const pause={...start,x:start.x+.04};
      r.step(start);
      for(let t=1;t<180;t++)r.step(pause);
      assert.match(r.message,/hold for help/);
      for(let t=0;t<300 && !r.lift;t++)r.step(pause);
      assert.equal(r.message,W.coachWords.lift);
      r.step({...pause,down:false});
    }
    assert.ok(r.done || r.index===1,list[n-1]);
  }
}
async function restore(raw){
  const p=await page(320,568,raw instanceof Map?raw:JSON.stringify({...raw,at:Date.now()}),'',false,false);
  if(p.get('returnChart').open)p.press('closeChart');
  return p;
}
async function checkReload(file,name){
  const p=await restore(file);
  p.goPage('stage');
  const chapters=new Set(file.run.chapters??[]);
  for(let i=0;i<18;i++){
    // A queued premiere may be separated from the previous scene by
    // 20 seconds of actual play. Dispatch Escape at its first frame.
    for(let t=0;t<1500 && !p.get('scene').open;t+=30){
      p.frames(30);
      if(t>=105 && !p.state().run.after.some(m=>m.kind==='story'))break;
    }
    if(!p.get('scene').open)break;
    const id=p.get('scene').dataset.chapter;
    assert.ok(!chapters.has(id),name+' already saw '+id);
    chapters.add(id);
    window.fire('keydown',{key:'Escape'});
    assert.ok(!p.get('scene').open);
    window.fire('keyup',{key:'Escape'});
  }
  const saved=p.state().run;
  assert.equal(saved.company.completed,file.run.company.completed,name);
  assert.ok(saved.chapters.length);
  const q=await restore(p.leave());
  q.frames(360);
  assert.ok(!q.get('scene').open,name+' replayed '+q.get('scene').dataset.chapter);
  assert.deepEqual(q.state().run.chapters,saved.chapters,name);
}
async function interruptLamp(file){
  for(const [w,h,type] of [[320,568,'touch'],[414,725,'pen'],[1222,883,'mouse']]){
    const p=await page(w,h,JSON.stringify({...file,at:Date.now()}));
    through(p);p.click('lamp');through(p);p.frames(6);
    const stage=p.get('stage'),finger=p.get('finger');
    const send=(t,x,y)=>p.event(t,x,stage,y,1,type);
    for(const i of [0,1]){
      assert.equal(stage.dataset.guide,'show');
      assert.equal(stage.dataset.move,String(i));
      send('down',finger.tip.x,finger.tip.y);p.frame();
      assert.equal(stage.dataset.guide,'try');
      assert.ok(stage.hasPointerCapture(1));
      p.event('down',0,stage,0,2,'touch');
      assert.ok(!stage.hasPointerCapture(2));
      // Follow the actual painted bar at 15 Hz, with small hand errors.
      for(let t=0;finger.dataset.press==='yes' && t<360;t+=4){
        send('move',finger.tip.x+Math.sin(t/4)*4,finger.tip.y+Math.cos(t/5)*2);
        p.frames(4);
      }
      assert.equal(p.get('actionCue').textContent,W.coachWords.lift);
      p.frames(80);
      send('up',finger.tip.x,finger.tip.y);p.frames(4);
    }
    assert.ok(!p.get('arrival').hidden && p.get('kind').textContent===W.coachWords.complete);
  }
}
async function backAndEscape(file){
  const p=await page(320,568,JSON.stringify({...file,run:{...file.run,lastMoment:undefined},at:Date.now()}));
  through(p);p.goPage('stage');
  const entries=[null];
  window.history={
    get state(){return entries.at(-1);},
    pushState(state){entries.push(state);},
    back(){assert.ok(entries.length>1);entries.pop();window.fire('popstate',{state:this.state});}
  };
  const escape=()=>{window.fire('keydown',{key:'Escape'});window.fire('keyup',{key:'Escape'});};
  for(const exit of [escape,()=>window.history.back()]){
    p.goPage('parts');p.press('partTitle');assert.ok(!p.get('rigs').hidden);
    exit();assert.ok(p.get('rigs').hidden && !p.get('middle').hidden);p.goPage('stage');
    for(const id of ['library','curtain','stars','settings']){
      p.press(id);
      const dialog=p.get(id==='settings'?'sheet':'drawer');
      assert.ok(dialog.open,id);
      if(id==='library'){
        const replay=tree(p.get,'archive').find(r=>r.el.dataset.action==='story-moon');
        replay.el.click();
        if(exit===escape){p.frames(550);assert.ok(!p.get('scene').open);p.frames(80);}
        else{p.frames(1100);assert.ok(!p.get('scene').open);p.frames(140);}
        assert.ok(p.get('scene').open);
        exit();
        assert.ok(!p.get('scene').open && dialog.open);
      }
      exit();
      assert.ok(!dialog.open && !p.get('house').dataset.room);
      assert.equal(entries.length,1);
      p.goPage('parts');p.goPage('stage');
    }
  }
  p.press('moonTale');through(p);p.frame();
  assert.equal(p.get('stage').dataset.scene,'play');
  assert.ok(p.get('version').hidden);
  assert.equal(p.get('settingsBuild').textContent,W.build('0.45.0'));
  p.event('down',170);p.frames(20);
  assert.equal(p.get('stage').dataset.hold,'hold');
}
export async function coldCheck(files){
  missedKnocks();
  stoppedMidMove();
  releaseBoundary(1,1);releaseBoundary(4,0);releaseBoundary(4,1);releaseBoundary(9,1);
  const fresh=await page(320,568,null,'',false,false);
  callLanes();
  assert.ok(fresh.get('marks').hidden);
  fresh.press('begin');fresh.frames(156);
  const tip=fresh.get('finger').tip;
  fresh.event('down',tip.x-90);fresh.frame();
  const ops=trace(fresh.frame);
  assert.ok(ops.some(([op,angle])=>op==='rotate' && Math.abs(angle)===Math.PI),'arrow points right from the left');
  assert.doesNotMatch(fresh.get('actionCue').textContent,/left|right|hand/);
  fresh.frames(180);
  assert.match(fresh.get('actionCue').textContent,/^Slide right/);
  fresh.frames(750);
  assert.match(fresh.get('actionCue').textContent,/^Slide right/);
  fresh.event('up',tip.x-90);fresh.frame();
  assert.equal(fresh.get('actionCue').textContent,W.coachWords.missedMark);
  fresh.frames(120);
  assert.equal(fresh.get('actionCue').textContent,W.coachWords.yourTurn);
  const follow=lessonHand(fresh.event);
  for(let t=0;t<2700 && fresh.get('card').hidden;t++){follow();fresh.frame();}
  assert.ok(!fresh.get('card').hidden);
  fresh.press('go');through(fresh);
  fresh.event('down',160);fresh.frames(133);fresh.event('up',160);fresh.frames(6);
  assert.equal(fresh.get('actionCue').textContent,W.lifted);
  fresh.event('down',160);fresh.frames(6);
  assert.equal(fresh.get('stage').dataset.hold,'hold');
  assert.notEqual(fresh.get('actionCue').textContent,W.lifted);
  console.log('PASS 400 ms inclusive, 417 ms fails, immediate retry, delayed lift and direction arrow');
  for(const [name,{save}] of Object.entries(files)){
    await checkReload(save,name);
    const old=structuredClone(save);
    for(const version of ['0.32.0','0.33.0']){
      old.run.company.version=version;
      const prev=await restore(old);
      assert.equal(prev.state().run.company.stars,old.run.company.stars);
      assert.deepEqual(prev.state().run.company.jobs.map(j=>j.take),old.run.company.jobs.map(j=>j.take));
    }
    if(save.run.company.schools){
      old.run.company.version='0.23.0';
      delete old.run.chapters;
      old.run.unlocked=old.run.unlocked.filter(id=>!['class','school'].includes(id));
      old.run.after=old.run.after.filter(x=>x.kind!=='story');
      const legacy=await restore(old);
      legacy.frames(100);
      assert.ok(legacy.state().run.chapters.includes('school'));
      assert.notEqual(legacy.get('scene').dataset.chapter,'school',name);
    }
  }
  await checkReload((await freshHouse()).state(),'first-helper');
  await checkReload(oldSave(),'legacy');
  // Force a reload before dismissing a legitimately queued premiere.
  const interrupted=structuredClone(files['night-unlocked'].save);
  interrupted.run.chapters=interrupted.run.chapters.filter(k=>k!=='school');
  interrupted.run.after=[{kind:'story',id:'school'}];
  delete interrupted.run.lastMoment;
  const a=await restore(interrupted);
  a.goPage('stage');a.frames(180);assert.ok(!a.get('scene').open);a.frames(450);
  assert.ok(a.get('scene').open && a.get('scene').dataset.chapter==='school');
  const b=await restore(a.leave());b.frames(360);
  assert.ok(!b.get('scene').open && b.state().run.chapters.includes('school'));
  await interruptLamp(files['lamp-unlocked'].save);
  await backAndEscape(files['night-unlocked'].save);
  console.log('PASS all fixture reloads, 0.32 and 0.33 balances and takes, legacy School, Book replay, Escape, Back and play after dismissal');
  const shots=readFileSync(new URL('./shots.mjs',import.meta.url),'utf8');
  assert.match(shots,/\['stage',\.\.\.buttons/);
  assert.match(shots,/if\(a===scope \|\| a===tabs\)break/);
  assert.match(shots,/below fold/);
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)await coldCheck(await reviewSaves());
