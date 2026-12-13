// The first eight helpers come from the real lessons in reviewSaves.
// Use the same handlers and storage boundaries as the page at 414 × 725.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {reviewSaves} from './fixtures.mjs';
import {page,through,tree} from './harness.mjs';
import {handFor} from './page-bot.mjs';
import {list,roster} from './test-roster.mjs';
import {moonHand} from './newcomer.mjs';
import {follower} from './jobs/lamp/players.js';
import {play} from './jobs/lamp/bots.mjs';
import {words as W} from './text.js';
import {act,rate,step,resetQuote,view} from './sim.js';
import {tradeBars} from './balances.js';

async function load(data,w=414){
  const p=await page(w,725,data instanceof Map?data:JSON.stringify({...data,at:Date.now()}));
  assert.ok(p.get('title').hidden,'straight back to the theatre');
  through(p);p.frame();
  assert.equal(p.get('stage').dataset.scene,'house');
  return p;
}
const press=(p,id)=>{p.press(id);through(p);};
const text=(p,id)=>p.get(id).textContent;
const label=(p,id)=>p.get(id).getAttribute('aria-label');
function finish(p,player){
  const state=p.state(), {run}=state;
  let ticks=0,moon;
  const cues=[];
  const hand=run.job!==1 && handFor(state,414,725,p.event,player);
  while(p.get('card').hidden && ++ticks<9000){
    if(run.mode==='take' && [2,3,6].includes(run.job)){
      const cue=p.get('moveCue');
      if(!cue.hidden && cue.textContent!==cues.at(-1)?.line)cues.push({line:cue.textContent,ticks});
    }
    if(run.job===1){
      if(!moon && p.get('stage').dataset.hold==='ready')
        moon=moonHand(p,run.mode==='production',()=>.5,true,{lag:12,noise:0,w:414,h:725});
      if(moon){if(!moon())moon=null;}
      else p.frame();
    } else {hand();p.frame();}
    through(p);
  }
  assert.ok(!p.get('card').hidden,list[run.job-1]+' '+run.mode+' stalled');
  if(run.mode==='take' && [2,3,6].includes(run.job)){
    assert.deepEqual(cues.map(c=>c.line),W.moves[run.job-1]);
    assert.ok(cues.every((c,i)=>ticks-c.ticks>=150 && (!i || c.ticks-cues[i-1].ticks>=240)));
    assert.ok(cues.length<=3);
    if(import.meta.url===pathToFileURL(process.argv[1]||'').href)console.log('PASS instructions',list[run.job-1],cues.length,cues.map(c=>c.ticks));
  }
  return ticks/60;
}
function lampOffset(dy){
  const follow=follower(15,6);
  return sim=>{const m=follow(sim);return {...m,y:m.y+dy};};
}
function goHome(p){
  press(p,p.get('homeNow').hidden?'go':'homeNow');
  assert.equal(p.get('stage').dataset.scene,'house');
}
export async function verdictCheck(onCard=()=>{},log=console.log){
  const seen=new Set();
  function card(p,part,mode){
    assert.ok(!p.get('card').hidden);
    assert.ok(['go','homeNow'].some(id=>!p.get(id).hidden && !p.get(id).disabled && text(p,id)===W.goHome),
      part+' '+mode+' lacks Theatre');
    assert.ok(!p.get('retry').hidden,part+' '+mode+' lacks retry');
    const buttons=tree(p.get,'card').filter(({control,el})=>control && !el.disabled);
    assert.ok(buttons.filter(b=>!['teachNow','homeNow'].includes(b.name)).length<=2 && buttons.length<=3 && buttons.filter(b=>b.el.classList.contains('primary')).length===1,
      part+' '+mode+' '+buttons.map(b=>b.name));
    seen.add(part+'-'+mode);
    onCard(p,part+'-'+mode);
  }
  let bite;
  const saves=await reviewSaves((p,key)=>{
    const [part,mode]=key.split(' ');
    card(p,part,mode);
    if(key==='bite learn')bite=p.state();
    if(key==='bird take')assert.equal(text(p,'go'),W.letLearn(W.helpers[1]));
  });
  const save=name=>structuredClone(saves[name].save);
  // Hold prerequisites fixed. One press of each post-bow invitation must
  // launch the promised hand game, including the second, distinct Trick.
  for(const [slot,job,mode] of [[0,1,'take'],[1,1,'trick'],[2,2,'production'],[3,2,'trick'],[4,2,'take']]){
    const data=save('bird-tour-ready'),h=data.run;
    Object.assign(h,{firstBowAt:400,kitchenClock:500+slot*12600,coached:-1,news:[]});
    h.company.tour.gross=0;
    h.company.bands[0]=slot>=3?1:0;
    if(!h.unlocked.includes('trick'))h.unlocked.push('trick');
    const p=await load(data,320);
    p.frames(310);through(p);p.frames(12);
    assert.equal(p.get('flourish').dataset.to,'coach');
    assert.equal(text(p,'flourish'),W.tourNotes[slot]);
    press(p,'flourish');
    assert.equal(p.get('stage').dataset.scene,'play');
    assert.equal(p.state().run.job,job);
    assert.equal(p.state().run.mode,mode);
    if(slot===0)assert.match(text(p,'line'),/five seconds/);
  }
  log('PASS 5 post-bow actions at 210-second intervals');
  const post=save('lamp-unlocked').run.company;
  assert.ok(post.schools);
  for(const seconds of [61,79,90]){
    const s=structuredClone(post),start=s.lifetime;
    step(s,seconds);
    const idle=s.lifetime-start;
    assert.ok(idle>16);
    assert.ok(act(s,{type:'performance',mode:'take',job:3,quality:.71,seconds,idle}));
    assert.ok(s.lifetime-start-idle>=1.21*idle-.001);
    log('PASS school Bite',seconds,'s',Math.round(s.lifetime-start-idle),'vs',Math.round(idle),'waiting');
  }
  for(const [name,target,venue] of [['bow-ready','encore'],['bird-tour-ready','tour','loft'],
    ['bird-tour-ready','tour','square'],['school-ready','school'],['opening-night-ready','open']]){
    const p=await load(save(name));
    p.click(target);through(p);
    if(venue)press(p,venue);
    const {company,job}=p.state().run;
    const q=resetQuote(company,target,job,true,venue);
    assert.ok(!p.get('trade').hidden);
    const offered=label(p,'trade');
    assert.match(offered,/Leave · .* · Keep · /);
    if(target==='encore')for(const key of W.chart)assert.ok(offered.includes(key),offered);
    assert.match(text(p,'deal'),/^Earn \d+% (less|more)/);
    for(const b of tradeBars(q))assert.ok(offered.includes(b.text),offered);
    p.press('reset');
    assert.ok(p.get('returnChart').open && p.get('paper').hidden,'one modal per reset '+name);
    const receipt=p.get('summaryBody').children.map(c=>c.textContent).join(' ');
    assert.equal(W.chartRate(rate(p.state().run.company)),W.chartRate(q.after));
    if(target==='tour')assert.ok(receipt.includes(W.chartRate(q.after)),receipt);
    const prices=['wicks','cloth','seats'].map(id=>[company,p.state().run.company].map(c=>Math.ceil(view(c).shop[id].price)));
    assert.deepEqual(q.prices,prices);
    const explanation=target==='open'?W.holdPrices:W.priceLine(W.wicks,...prices[0].map(W.whole));
    assert.ok(offered.includes(explanation),offered);
    const stored=new Map(p.store);
    stored.set('fox:set:buying','previewFirst');
    if(target==='school' || target==='open'){
      p.press('closeChart');p.frame();
      assert.ok(!p.get('returnChart').open && !p.get('paper').hidden);
      assert.equal(p.get('unfold').dataset.page,target==='open'?'opening':'school');
    }
    const resumed=await load(stored);
    assert.equal(resumed.state().run.company.completed,company.completed);
    press(resumed,'troupe');press(resumed,'inspectLight');
    assert.ok(!resumed.get('shopNote').hidden && text(resumed,'shopNote').includes(explanation),name+' '+text(resumed,'shopNote'));
    press(resumed,'dismiss');press(resumed,'troupe');press(resumed,'inspectLight');
    assert.ok(resumed.get('shopNote').hidden || !text(resumed,'shopNote').includes(explanation));
  }
  for(const pct of [-3,0,3])assert.doesNotMatch(W.propGain(pct),/\+[-−]|-\d|−\d/);
  log('PASS four resets, both Tour venues, no double modal, receipt rates and reload');
  const returning=save('bird-tour-ready');
  returning.run.company.version='0.24.0';
  returning.run.lessonsSeen=[];returning.run.news=['trick','pay'].map(id=>({kind:'aid',id}));
  const r=await load(returning);
  r.frames(12);
  assert.ok(!r.state().run.news.some(n=>n.kind==='aid'));
  assert.match(text(r,'flourish'),/^While you were away/);
  assert.ok(r.get('flourish').title.includes(W.aidNames.trick) && r.get('flourish').title.includes(W.aidNames.pay));
  assert.match(W.introAids.trick,/Tricks earn stars/);
  const tour=await load(save('bite-unlocked'));
  assert.doesNotMatch(text(tour,'climb'),/→|->/);
  tour.frames(630);
  assert.equal(text(tour,'climb'),'Bite Show: 0 of 1 · then the School opens');
  const b=await load(bite);
  press(b,'troupe');press(b,'bite');press(b,'troupe');
  assert.match(text(b,'perform'),/^Practice/);
  press(b,'perform');
  assert.equal(b.state().run.mode,'take');
  log('PASS combined unlocks, explicit Bite goal and completed lesson stays learned');
  for(const w of [414,1222]){
    const p=await load(save('towns-unlocked'),w);
    press(p,'tryPart');
    assert.equal(p.state().run.job,8);
    for(const side of [1,0]){
      const stage=p.get('stage');
      for(let i=0;i<1000 && stage.dataset.tap!==String(side);i++)p.frame();
      assert.equal(stage.dataset.tap,String(side));
      assert.ok(text(p,'caption').includes(side?'Tap RIGHT now.':'Tap LEFT now.'));
      p.event('down',(.25+.5*side)*w,stage,551);
      p.event('up',(.25+.5*side)*w,stage,551);
      p.frames(3);through(p);
    }
    assert.ok(p.state().result?.passed);
    goHome(p);
  }
  {
    const first=save('after-bow');
    Object.assign(first.run,{receipts:5,taughtPreview:false});
    const p=await load(first,320);
    press(p,'troupe');p.frames(24);
    assert.ok(!p.get('roomHelp').hidden);
    assert.equal(text(p,'roomHelp'),W.previewHelp);
    press(p,'dismiss');press(p,'troupe');
    assert.ok(p.get('roomHelp').hidden);
  }
  const assisted=play(lampOffset(.05),'learn');
  assert.ok(assisted.passed && assisted.hits===3,JSON.stringify([assisted.score,assisted.hits]));
  for(const [name,part] of [['after-bow','bird'],['lamp-unlocked','lamp']]){
    const p=await load(save(name));
    press(p,'tryPart');
    p.frames(125);
    if(part==='lamp')assert.equal(text(p,'caption'),W.moves[3][0]);
    press(p,'skip');
    assert.equal(p.state().run.mode,'take');
    if(part==='bird')continue;
    finish(p,lampOffset(.05));
    const {run,result}=p.state();
    assert.ok(!result.passed && run.change.liveEchoes>0 && !run.company.jobs[3].take,JSON.stringify([result.passed,run.change.liveEchoes]));
    assert.equal(text(p,'payout'),W.paid(W.exact(run.change.liveEchoes)));
    assert.ok(!p.get('advice').hidden && text(p,'advice') && !p.get('payout').hidden);
    assert.match(text(p,'retry'),/^Practice up to /);
    card(p,part,'miss');
    log('PASS first Lamp miss',text(p,'verdict'),text(p,'payout'),text(p,'advice'));
    goHome(p);press(p,'troupe');press(p,'practise');
    const loop=p.get('loop');
    p.event('down',207,loop,550);p.frames(150);
    assert.ok(Math.abs(parseFloat(loop.style['--played'])-50)<1);
    p.frames(150);assert.equal(loop.style['--played'],'100%');
    p.event('up',207,loop,550);press(p,'stopLoop');press(p,'dismiss');
  }
  // A previous high score alone does not grant an unearned star.
  const challenge=save('bird-tour-ready');
  challenge.run.roles[2].best.trick=99;
  const attempt=await load(challenge);
  press(attempt,'troupe');press(attempt,'bird');press(attempt,'troupe');
  assert.match(text(attempt,'trick'),/Beat 99 for stars/);
  press(attempt,'trick');finish(attempt,roster.get(2).bots.sloppy);
  const score=Number(text(attempt,'verdict').match(/\d+/)[0]);
  assert.equal(attempt.state().run.earned,0);
  assert.equal(text(attempt,'advice'),'Need '+(100-score)+' score points to beat 99.');
  assert.ok(!attempt.get('payout').hidden);
  goHome(attempt);
  const p=await load(save('night-unlocked'));
  p.click('night');through(p);
  for(const mode of ['learn','take']){
    finish(p);
    assert.ok(p.state().result?.passed);
    card(p,'night',mode);
    press(p,'go');
  }
  for(let i=0;i<100 && p.get('stage').dataset.scene==='replay';i++){p.frames(60);through(p);}
  assert.equal(p.state().run.company.completed,9);
  const all=p.state();
  for(const [i,part] of list.entries()){
    const t=await load(all);
    press(t,'troupe');press(t,part);press(t,'troupe');
    const show=text(t,'perform'),practice=text(t,'retake');
    assert.ok(show.startsWith('Show the '+W.stageNames[i]+' · about '),show);
    assert.ok(label(t,part).endsWith(W.actionPay(show.split(' ').at(-1))),label(t,part));
    assert.match(practice,/^Practice up to /);
    assert.match(text(t,'trick'),/Beat \d+ for stars/);
    press(t,'dismiss');
    assert.equal(t.get('stage').dataset.job,part);
    assert.equal(text(t,'playNext'),show);
    assert.equal(text(t,'moonTale'),practice);
    assert.ok(t.get('moonTale').dataset.detail.includes(W.helpers[i]));
    if(i)assert.notEqual(text(t,'flourish'),'Hold each ring.');
    press(t,'troupe');press(t,'inspectLight');
    assert.equal(text(t,'playerGain').split(' → ')[0],show.split(' ').at(-1));
    assert.ok(text(t,'helperLabel').startsWith(W.helpers[i]+' · '));
    assert.ok(text(t,'auto').startsWith(W.helpers[i]+' buys '));
    press(t,'dismiss');
    for(const mode of ['production','take','trick']){
      if(mode==='trick'){press(t,'troupe');press(t,'trick');}
      else press(t,mode==='take'?'moonTale':'playNext');
      assert.equal(t.state().run.job,i+1);
      assert.equal(t.state().run.mode,mode);
      const seconds=finish(t,mode==='production' && i===6 ? sim=>{
        const move=roster.get(7).bots.safe(sim);
        return move.key==='continue'?{x:.5,y:.5,down:true}:move;
      }:undefined);
      const {run}=t.state(), change=run.change;
      card(t,part,mode);
      if(mode==='production'){
        assert.ok(change.waiting>0 && change.liveEchoes>1.5*change.waiting,part+' '+change.liveEchoes+' vs '+change.waiting+' '+JSON.stringify(t.state().result,(k,v)=>k==='take'?null:v).slice(0,550));
        log('PASS',part,'Show',seconds.toFixed(1),'s, pay / waiting',(change.liveEchoes/change.waiting).toFixed(2));
      }
      if(mode!=='trick')assert.ok(seconds<=91,part+' '+mode+' '+seconds);
      if(mode==='take' && [4,5,6].includes(i)){
        assert.ok(t.state().result.passed && run.set.short && seconds>60);
        log('PASS',part,'Practice',seconds.toFixed(1),'s');
      }
      const retry=text(t,'retry').split(' ').at(-1);
      if(!i && mode==='production'){
        goHome(t);press(t,'troupe');
        assert.equal(t.get('house').dataset.room,'backstage');
        assert.ok(!t.get('challenge').hidden);
        press(t,'dismiss');
      }else goHome(t);
      if(mode!=='trick')assert.equal(text(t,mode==='production'?'playNext':'moonTale').split(' ').at(-1),retry,part+' '+mode);
    }
  }
  assert.equal([...seen].filter(k=>!k.endsWith('learn') && !k.endsWith('miss')).length,27);
  log('PASS Show, Practice, Trick × nine parts, eight lesson cards and a failed debut');
  return saves;
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)await verdictCheck();
