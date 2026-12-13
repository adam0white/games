// Node page drivers. Read the position and press state painted on the hand
// canvas, then send normal pointer events. No lesson state is edited.
import assert from 'node:assert/strict';
import {page,through} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
import {list,roster} from './test-roster.mjs';
import {lessonHand,handFor} from './page-bot.mjs';
import {radius} from './jobs/moon/theatre.js';
import {wind,windowAt} from './jobs/moon/lesson.js';
import {words as W} from './text.js';
import {pathToFileURL} from 'node:url';

async function student(n,saves,w,h,show=false){
  const id=list[n-1], file=n>1?saves[n===2?'after-bow':id+'-unlocked'].save:null;
  const p=await page(w,h,file?JSON.stringify({...file,at:Date.now()}):undefined,'',false,n!==1);
  const {get,frame,event,state}=p,stage=get('stage').dataset;
  through(p);p.click(n===1?'begin':id);through(p);frame();
  const before=state().run.company.jobs[n-1].take;
  assert.equal(stage.guide,'show',id);
  let time=1;
  function tick(){
    assert.ok(++time<=5400,id+' over 90 s '+JSON.stringify([stage.guide,stage.move,stage.stroke,get('actionCue').textContent]));
    frame();
  }
  // Press during the example, then overshoot and lift. Wait for help.
  event('down',w*.92);tick();event('up',w*.92);tick();
  while(stage.guide==='show')tick();
  for(let t=0;t<18;t++){event(t?'move':'down',w*.96,undefined,h*.94);tick();}
  event('up',w*.96);tick();
  for(let t=0;t<366;t++)tick();
  assert.ok(get('card').hidden && !get('showFlight').hidden);
  p.press('showFlight');tick();
  assert.equal(stage.guide,'show');
  const help=new Set(),alone=new Set(),seen=new Set();
  const follow=lessonHand(event);
  let lifted=false,held=false;
  while(get('card').hidden){
    const finger=get('finger'),tip=finger.tip;
    if(stage.guide==='show')seen.add(stage.move);
    if(stage.guide==='together')help.add(stage.move);
    if(stage.guide==='alone')alone.add(stage.move);
    // A real early lift, after contact. Towns only needs a single tap.
    if(!lifted && n!==8 && stage.guide==='together' && finger.dataset.press==='yes' && tip){
      if(held){event('up',tip.x,undefined,tip.y);lifted=true;}
      else{event('down',tip.x,undefined,tip.y);held=true;}
    }else follow();
    tick();
  }
  assert.deepEqual(help,alone);assert.deepEqual(seen,alone);
  assert.equal(get('kind').textContent,W.coachWords.complete);
  assert.ok(get('plot').hidden && !get('verdict').textContent && !get('retry').hidden);
  assert.deepEqual(state().run.company.jobs[n-1].take,before);
  assert.match(get('verse').textContent,new RegExp(W.helpers[n-1].split(' ').at(-1)));
  p.press(show?'retry':'go');through(p);
  const save=state(),job=roster.get(n);
  assert.equal(save.run.mode,show&&n>1?'production':'take');
  assert.equal(get('scoreRule').textContent,W.coachWords.score(W.coachWords.names[n-1]));
  const cues=new Set();
  // Idle at a waiting control. Check a real hand redraw and no score.
  {
    for(let t=0;t<365 && stage.guide!=='show';t++)frame();
    assert.equal(stage.guide,'show',id+' idle');
    assert.ok(!get('finger').hidden && get('card').hidden);
    while(stage.guide==='show')frame();
  }
  if(n===1){
    const set=job.create({mode:'take',seed:save.run.company.seed,set:save.run.set}).view().set;
    event('down',w/2);
    for(let i=1;i<=set.third+8;i++){
      const t=Math.max(1,i-10);
      event('move',w/2+radius(w,h)*(windowAt(set,t)-wind(set,t)+.22*Math.sin(i/25)));frame();
    }
    event('up',w/2);
    for(let i=0;i<150 && get('card').hidden;i++)frame();
  }else{
    // The Answer bot expresses Continue as a key. Tap the canvas instead.
    const player=show ? n===7 ? sim=>{
      const m=job.bots.safe(sim);
      return m.key==='continue'?{x:.5,y:.5,down:true}:m;
    }:job.bots.careful : job.bots.retry??job.bots.careful;
    const hand=handFor(state(),w,h,event,player);
    for(let i=0;i<19000 && get('card').hidden;i++){
      hand();frame();cues.add(get('actionCue').textContent);
    }
    if(n===8)assert.ok([...cues].some(line=>line.startsWith('Tap here')));
  }
  const score=parseInt(get('verdict').textContent,10);
  assert.ok(!get('card').hidden && score>=35,id+' score '+score+' '+get('actionCue').textContent);
  if(show&&n>1){
    const receipt=state();
    assert.ok(receipt.run.change.liveEchoes>0,id+' no debut pay');
    assert.ok(receipt.result.seconds>=40,id+' stopped before the full show');
    if(n===8)assert.equal(get('scores').children[0].getAttribute('aria-valuenow'),'100');
  }
  const parts=get('scores').children.map(x=>x.getAttribute('aria-label'));
  assert.deepEqual(parts,W.coachWords.names[n-1]);
  return {part:id,seconds:Math.ceil(time/60),score,check:'PASS'};
}
export async function lessonBots(saves=undefined,w=390,h=844){
  saves??=await reviewSaves();
  const rows=[];
  for(let n=1;n<=9;n++){
    try{
      const row=await student(n,saves,w,h);
      const direct=await student(n,saves,w,h,true);
      rows.push({...row,show:direct.score});
    }
    catch(e){rows.push({part:list[n-1],check:'FAIL',reason:e.message.slice(0,120)});}
  }
  console.table(rows);
  assert.ok(rows.every(r=>r.check==='PASS'),'lessons and guided scores');
  return rows;
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
  const saves=await reviewSaves();
  const sizes=process.argv.includes('--matrix')?[[320,568],[390,844],[414,725],[1222,883],[1280,720]]:[[390,844]];
  for(const [width,height] of sizes){
    console.log('Lessons',width,height);
    await lessonBots(saves,width,height);
  }
}
