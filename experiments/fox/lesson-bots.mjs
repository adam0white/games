import {unpack} from './jobs/moon/rules.js';
// Node page drivers. Read the position and press state painted on the hand
// canvas, then send normal pointer events. No lesson state is edited.
import {quality} from './take.js';
import {guidedPay} from './sim.js';
import assert from 'node:assert/strict';
import {page,through,trace} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
import {list,roster} from './test-roster.mjs';
import {lessonHand,handFor} from './page-bot.mjs';
import {radius} from './jobs/moon/theatre.js';
import {wind,windowAt} from './jobs/moon/lesson.js';
import {words as W} from './text.js';
import {pathToFileURL} from 'node:url';

// Only read the painted press mark and the instruction. Never drag, skip
// a step or reach into the coach. For the stuck-hand probe, keep pressing
// past the cue on each move before releasing to set up the next one.
async function stationary(n,saves,w,h,stuck){
  const id=list[n-1],file=n>1?saves[n===2?'after-bow':id+'-unlocked'].save:null;
  const p=await page(w,h,file?JSON.stringify({...file,at:Date.now()}):undefined,'',false,n!==1);
  const {get,frame,event}=p,stage=get('stage').dataset,C=W.coachWords;
  const line=()=>get('actionCue').textContent;
  through(p);p.click(n===1?'begin':id);through(p);frame();
  let total=0,latest=0;
  for(const [i] of C.lesson[n-1].entries()){
    assert.equal(stage.move,String(i));
    for(let t=0;stage.guide==='show';t++){assert.ok(t<151);frame();total++;}
    assert.equal(stage.guide,'wait');
    const {x,y}=get('finger').tip;
    event('down',x,undefined,y);
    let cue,changed;
    for(let tick=1;tick<=1800;tick++){
      frame();total++;
      assert.equal(stage.guide,'try');
      if(line()===C.lift || /^(Slide |Keep pressing\.|Lift, )/.test(line()) && line()!==C.lesson[n-1][i]){
        if(!changed){changed=tick;cue=line();}
        assert.ok(line()===cue || line()===C.lift,id+' changed a correction');
      }
      if(tick===240)assert.ok(changed,id+' '+i+' no help by four seconds');
      if(!stuck && line()===C.lift)break;
      if(stuck && tick>900)assert.equal(line(),C.lift);
      if(stuck && tick===(n===1&&i===1?1800:960))break;
    }
    assert.equal(line(),C.lift);
    assert.ok(changed<=240);
    latest=Math.max(latest,changed);
    event('up',x,undefined,y);frame();total++;
  }
  assert.equal(get('kind').textContent,C.complete);
  assert.ok(!get('card').hidden && get('plot').hidden);
  if(!stuck)assert.ok(total<3600,id+' marked holds took '+total+' ticks');
  return stuck?latest/60:Math.ceil(total/60);
}

async function student(n,saves,w,h,device){
  const show=device==='mouse';
  const id=list[n-1], file=n>1?saves[n===2?'after-bow':id+'-unlocked'].save:null;
  const p=await page(w,h,file?JSON.stringify({...file,at:Date.now()}):undefined,'',false,n!==1);
  const {get,frame,event,state}=p,stage=get('stage').dataset;
  through(p);p.click(n===1?'begin':id);through(p);frame();
  const before=state().run.company.jobs[n-1].take;
  assert.equal(stage.guide,'show',id);
  const finger=get('finger'),line=()=>get('actionCue').textContent;
  const send=(type,x,el,y)=>event(type,x,el,y,1,device);
  const atTip=type=>send(type,finger.tip.x,undefined,finger.tip.y);
  if(device==='touch'){
    // A completely idle minute. Each replay is one demonstration long.
    for(let i=1;i<3600;i++){
      const phase=(i-Number(n===1))%630<150?'show':'wait';
      assert.equal(stage.guide,phase,id+' idle '+i);
      if(phase==='wait')assert.match(line(),/^Your turn/);
      frame();
    }
    assert.equal(stage.move,'0');
    assert.ok(trace(frame).some(([op,label])=>op==='fillText' && label===W.coachWords.pressHere));
  }else{
    if(n===1)assert.equal(line(),W.coachWords.lesson[0][0]);
    else assert.match(line(),/^Watch: /);
    send('down',w*.95,undefined,h*.18);frame();
    assert.equal(stage.guide,'try');
    assert.doesNotMatch(line(),/Lift and watch|Watch:|^Lift now/);
    send('up',w*.95,undefined,h*.18);frame();
    assert.equal(stage.guide,'wait');
    p.press('showFlight');frame();
    assert.equal(stage.guide,'show');
    while(stage.guide==='show')frame();
    if(n!==8){
      atTip('down');frame();atTip('up');frame();
      assert.equal(stage.guide,'wait',id+' early lift');
      const reason=line();
      assert.match(reason,/^You /);
      for(let i=1;i<120;i++){frame();assert.equal(line(),reason);}
      frame();assert.match(line(),/^Your turn/);
    }
  }
  const moves=new Set(),follow=lessonHand(send);
  let time=0,prior,changed,lines;
  while(get('card').hidden){
    assert.ok(++time<=2700,device+' '+id+' over 45 s '+JSON.stringify([stage.guide,stage.move,stage.stroke,line()]));
    if(stage.guide==='wait'){
      moves.add(stage.move);prior=null;lines=new Set();
      assert.ok(finger.tip && finger.dataset.press==='yes');
    }
    follow();frame();
    if(stage.guide==='try' && line()!==prior){
      if(prior)assert.ok(time-changed>=90,id+' rapid change '+(time-changed));
      assert.ok(!lines.has(line()),id+' alternating cue');
      prior=line();changed=time;lines.add(prior);
    }
  }
  assert.equal(moves.size,W.coachWords.lesson[n-1].length,id+' every move');
  assert.ok(!get('arrival').hidden && !get('lessonChoices').hidden);
  assert.equal(get('practiceLine').textContent,W.coachWords.practiceLine);
  assert.equal(get('showLine').textContent,W.coachWords.showLine);
  if(n===4)assert.match(get('helperPay').textContent,/Helpers earned .* echoes/);
  assert.equal(get('kind').textContent,W.coachWords.complete);
  assert.ok(get('plot').hidden && !get('verdict').textContent && !get('retry').hidden);
  assert.deepEqual(state().run.company.jobs[n-1].take,before);
  assert.match(get('verse').textContent,new RegExp(W.helpers[n-1].split(' ').at(-1)));
  p.press(show?'retry':'go');through(p);
  const save=state(),job=roster.get(n);
  assert.equal(save.run.mode,show&&n>1?'production':'take');
  assert.equal(get('scoreRule').textContent,W.coachWords.score(W.coachWords.names[n-1]));
  const cues=new Set();
  for(let t=0;t<490;t++){
    assert.notEqual(stage.guide,'show',id+' unsolicited lesson');
    assert.doesNotMatch(get('actionCue').textContent,/^Watch:/);
    frame();
  }
  assert.ok(get('card').hidden);
  if(device==='pen')return;
  if(n===1){
    const set=job.create({mode:'take',seed:save.run.company.seed,set:save.run.set}).view().set;
    event('down',w/2);
    for(let i=1;i<=set.third+8;i++){
      if(stage.wait){
        event('up',w/2);
        const prev=Math.max(1,i-11);
        event('down',w/2+radius(w,h)*(windowAt(set,prev)-wind(set,prev)+.22*Math.sin((i-1)/25)));
      }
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
  const r=state().result;
  const score=r?(r.score??Math.round(100*quality(r.parts))):unpack(state().scene.top).score;
  assert.equal(get('verdict').textContent,'');
  assert.ok(!get('card').hidden && score>=35,id+' score '+score+' '+get('actionCue').textContent);
  const receipt=state(),run=receipt.run,book=n===1?run:run.roles[n];
  const fee=show&&n>1?guidedPay(save.run.company,n,save.run.terms):0;
  assert.equal(run.change.liveEchoes,fee);
  assert.equal(get('payout').textContent,fee?W.guidedFee(W.exact(fee)):W.guided);
  assert.equal(book.best.take,0);
  assert.equal(book.best.show,undefined);
  assert.equal(run.company.jobs[n-1].takes.length,0);
  assert.ok(!run.company.jobs[n-1].student);
  if(show&&n>1){
    assert.equal(receipt.result.attempts,2,id);
    assert.ok(book.guidedShow && fee>0);
    if(n===8)assert.equal(Object.values(r.parts)[0],1);
  }
  const parts=get('scores').children.map(x=>x.getAttribute('aria-label'));
  assert.deepEqual(parts,[]);
  return {part:id,seconds:Math.ceil(time/60),score,check:'PASS'};
}
export async function lessonBots(saves=undefined,w=390,h=844){
  saves??=await reviewSaves();
  const rows=[];
  for(let n=1;n<=9;n++){
    try{
      const row=await student(n,saves,w,h,'touch');
      const direct=await student(n,saves,w,h,'mouse');
      await student(n,saves,w,h,'pen');
      const holdSeconds=await stationary(n,saves,w,h,false);
      const helpBy=await stationary(n,saves,w,h,true);
      rows.push({...row,show:direct.score,holdSeconds,helpBy:+helpBy.toFixed(2)});
    }
    catch(e){rows.push({part:list[n-1],check:'FAIL',reason:e.message.slice(0,120),at:e.stack.match(/lesson-bots.mjs:(\d+)/)?.[1]});}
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
