// The first eight helpers come from the real lessons in reviewSaves.
// Use the same handlers and storage boundaries as the page at 414 × 725.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {reviewSaves} from './fixtures.mjs';
import {key} from './access-bots.mjs';
import {page,through,tree} from './harness.mjs';
import {handFor} from './page-bot.mjs';
import {list,roster} from './test-roster.mjs';
import {moonHand} from './newcomer.mjs';
import {follower} from './jobs/lamp/players.js';
import {play} from './jobs/lamp/bots.mjs';
import {words as W} from './text.js';
import {act,rate,step,resetQuote,view,partEchoes} from './sim.js';
import {number} from './frame.js';

async function load(data,w=414){
  const p=await page(w,725,data instanceof Map?data:JSON.stringify({...data,at:Date.now()}));
  assert.ok(p.get('title').hidden,'straight back to the theatre');
  through(p);p.frames(24);through(p);
  assert.equal(p.get('stage').dataset.scene,'house');
  return p;
}
const press=(p,id)=>{p.press(id);through(p);};
const text=(p,id)=>p.get(id).textContent;
function finish(p,player){
  const state=p.state(), {run}=state;
  let ticks=0,moon;
  const cues=[];
  const hand=run.job!==1 && handFor(state,414,725,p.event,player);
  while(p.get('card').hidden && ++ticks<9000){
    if(run.mode==='take' && [2,3,6].includes(run.job)){
      const cue=p.get('actionCue');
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
    const c=W.coachWords;
    const allowed=[...c.moves[run.job-1],c.peck,c.lift,c.wait];
    assert.ok(cues.length>0 && cues.every(q=>allowed.includes(q.line)),JSON.stringify(cues.slice(0,4)));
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
    assert.ok(['go','homeNow'].some(id=>!p.get(id).hidden && !p.get(id).disabled && text(p,id)===(p.state().run.page==='parts'?'Back to Parts':'Back to the stage')),
      part+' '+mode+' lacks Theatre');
    assert.ok(!p.get('retry').hidden,part+' '+mode+' lacks retry');
    const buttons=tree(p.get,'card').filter(({control,el})=>control && !el.disabled);
    assert.ok(buttons.filter(b=>!['teachNow','homeNow'].includes(b.name)).length<=2 && buttons.length<=3 && buttons.filter(b=>b.el.classList.contains('primary')).length===1,
      part+' '+mode+' '+buttons.map(b=>b.name));
    seen.add(part+'-'+mode);
    onCard(p,part+'-'+mode);
  }
  const saves=await reviewSaves((p,key)=>{
    const [part,mode]=key.split(' ');
    card(p,part,mode);

    if(key==='bird take')assert.equal(text(p,'go'),W.frame.watch);
  });
  const save=name=>structuredClone(saves[name].save);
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
    const receipt=save(name);receipt.run.manual[target]=3;
    const p=await load(receipt);
    const {company,job}=p.state().run;
    const q=resetQuote(company,target,job,true,venue);
    if(target==='open'){
      assert.equal(p.get('openingRow').hidden,false);
      const {points,forecast}=view(company).jobs[job-1].rehearsal;
      assert.ok(forecast.canReset);
      assert.equal(text(p,'openingName'),W.frame.openingPrice(q.after/q.before,number(partEchoes(company,job))));
      assert.ok(!p.get('sparks'));
      assert.equal(text(p,'open'),W.frame.openButton(number(partEchoes(company,job)),number(points)));
      assert.equal(parseFloat(p.get('openingRow').style['--fill']),100);
      p.click(target);
    }else{
      p.click(target);
      const suffix=target==='encore'?'':target;
      assert.match(text(p,'terms'+suffix),/Leave .*keep /);
      const shown=resetQuote(company,target,job,false);
      assert.equal(text(p,'gain'+suffix),W.frame.gain(shown.gain,W.frame.units[target],shown.previous));
      const offered=text(p,'rates'+suffix);
      const [now,after,rebuilt]=[shown.before,shown.after,shown.sameProps].map(number);
      assert.ok(offered.startsWith('now '+now+' · after '+after+' · rebuilt '+rebuilt+' a second, old pay back '),offered);
      p.hold(venue||'reset');
    }
    assert.ok(!p.get('drawer').open);
    assert.ok(p.get('returnChart').open,target+' receipt');
    const [numbers,beat]=p.get('summaryBody').children;
    assert.equal(numbers.textContent,W.frame.resetLine(target,number(q.previous),number(q.previous+q.gain),target==='open'?W.frame.incomeGain(q.after/q.before):q.multiplier.toFixed(2)));
    assert.equal(beat.children[0].children[0].textContent,W.chapters[target][1]);
    through(p);
    const paid=p.state().run.company;
    assert.ok(Math.abs(rate(paid)-q.after)<Math.max(.01,q.after*.015),target+' quoted rate');
    const prices=['wicks','cloth','seats'].map(id=>[company,paid].map(c=>Math.ceil(view(c).shop[id].price)));
    assert.deepEqual(q.prices,prices);
    const resumed=await page(414,725,new Map(p.leave()));
    through(resumed);
    if(target==='school' && resumed.get('stage').dataset.scene==='play')assert.ok(resumed.state().run.teaching);
    else assert.equal(resumed.get('stage').dataset.scene,'house');
    assert.equal(resumed.state().run.company.completed,company.completed);
  }
  log('PASS four resets, both Tour venues, rates and reload');
  for(const w of [414,1222]){
    const p=await load(save('towns-unlocked'),w);
    p.click('towns');through(p);
    assert.equal(p.state().run.job,8);
    for(const side of [1,0]){
      const stage=p.get('stage');
      for(let i=0;i<1000 && stage.dataset.tap!==String(side);i++)p.frame();
      assert.equal(stage.dataset.tap,String(side));
      assert.ok(text(p,'caption').includes(W.coachWords.town[side]));
      // An opposite tap must leave the same offer ready immediately.
      p.event('down',(.75-.5*side)*w,stage,551);
      p.event('up',(.75-.5*side)*w,stage,551);
      p.frames(3);
      assert.equal(stage.dataset.guide,'wait');
      assert.equal(stage.dataset.tap,String(side));
      p.event('down',(.25+.5*side)*w,stage,551);
      p.event('up',(.25+.5*side)*w,stage,551);
      p.frames(3);through(p);
    }
    assert.ok(p.state().result?.passed);
    goHome(p);
  }
  const assisted=play(lampOffset(.05),'learn');
  assert.ok(assisted.passed && assisted.hits===3,JSON.stringify([assisted.score,assisted.hits]));
  for(const [name,part] of [['after-bow','bird'],['lamp-unlocked','lamp']]){
    const p=await load(save(name));
    p.click(part);through(p);
    p.frames(125);
    if(part==='lamp')assert.equal(text(p,'caption'),W.coachWords.watch(W.coachWords.lesson[3][0]));
    press(p,'skip');
    assert.equal(p.state().run.mode,'take');
    if(part==='bird')continue;
    finish(p,lampOffset(.05));
    const {run,result}=p.state();
    assert.ok(!result.passed && run.change.liveEchoes>0 && !run.company.jobs[3].take,JSON.stringify([result.passed,run.change.liveEchoes]));
    assert.equal(text(p,'payout'),W.paid(W.exact(run.change.liveEchoes)));
    assert.ok(!p.get('advice').hidden && text(p,'advice') && !p.get('payout').hidden);
    assert.equal(text(p,'retry'),'Practice again');
    assert.equal(p.get('retry').dataset.detail,'your best is '+run.roles[4].best.take);
    assert.ok(p.get('retry').classList.contains('primary'));
    card(p,part,'miss');
    log('PASS first Lamp miss',text(p,'verdict'),text(p,'payout'),text(p,'advice'));
    goHome(p);press(p,'practise');
    const loop=p.get('loop');
    p.event('down',207,loop,550);p.frames(150);
    assert.ok(Math.abs(parseFloat(loop.style['--played'])-50)<1);
    p.frames(150);assert.equal(loop.style['--played'],'100%');
    p.event('up',207,loop,550);press(p,'stopLoop');
    p.get('practise').focus();key(p,'Enter');
    assert.equal(document.activeElement.id,'passage');
    key(p,' ');key(p,'ArrowRight');p.frames(150);
    assert.ok(Math.abs(parseFloat(loop.style['--played'])-50)<1);
    key(p,'Enter');p.frames(30);
    const paused=loop.style['--played'];p.frames(60);
    assert.equal(loop.style['--played'],paused);
    key(p,' ');p.frames(150);
    assert.equal(loop.style['--played'],'100%');
    key(p,'Escape');assert.equal(document.activeElement.id,'practise');
  }
  // A previous high score alone does not grant an unearned star.
  const challenge=save('bird-tour-ready');
  challenge.run.roles[2].best.trick=99;
  const startingBand=challenge.run.company.bands[1],tried=challenge.run.company.tried;
  const attempt=await load(challenge);
  attempt.click('bird');attempt.click('trick');through(attempt);
  finish(attempt,roster.get(2).bots.sloppy);
  const score=Number(text(attempt,'verdict').match(/\d+/)[0]);
  const tier=Number(attempt.state().result.passed)*[60,75,90].filter(n=>score>=n).length;
  assert.equal(attempt.state().run.earned,Number(!tried)+Math.max(0,[0,1,3,6][tier]-[0,1,3,6][startingBand]));
  assert.doesNotMatch(text(attempt,'advice'),/beat 99/);
  assert.ok(!attempt.get('payout').hidden);
  goHome(attempt);
  const p=await load(save('night-unlocked'));
  p.click('night');through(p);
  for(const mode of ['learn','take','take']){
    finish(p);
    assert.ok(p.state().result?.passed);
    if(mode==='take' && p.state().run.change.guided){press(p,'retry');continue;}
    card(p,'night',mode);
    press(p,'go');
  }
  for(let i=0;i<100 && p.get('stage').dataset.scene==='replay';i++){p.frames(60);through(p);}
  assert.equal(p.state().run.company.completed,9);
  const all=p.state();all.run.shows=3;
  for(const book of [all.run,...Object.values(all.run.roles)])book.guidedShow=true;
  for(const [i,part] of list.entries()){
    const t=await load(all);
    t.click(part);through(t);
    assert.equal(t.get('stage').dataset.job,part);
    assert.equal(text(t,'playNext'),W.frame.show);
    const detail=t.get('playNext').dataset.detail;
    const offer=detail.match(/^about ([\d.]+)([KMBTQ]?)(?: · best (\d+)| at a fair telling)$/);
    assert.ok(offer,part+' '+detail);
    assert.equal(offer[3],all.run.company.jobs[i].showBest?.toString());
    assert.equal(text(t,'moonTale'),W.frame.practice);
    assert.ok(!t.get('moonTale').dataset.detail);
    for(const mode of ['production','take','trick']){
      if(mode==='trick'){t.click('trick');through(t);}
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
        // Read the actual button and verdict. Allow only display rounding
        // on a compact price and the one-echo floor of a lower grade.
        const score=parseInt(text(t,'verdict'),10),usual=Number(offer[3]??62);
        const units=1000**W.frame.formatter.indexOf(offer[2]);
        const displayed=Number(offer[1])*units;
        const rounding=units===1?0:0.5*10**(Math.floor(Math.log10(displayed))-2);
        const grade=x=>Math.min(10,1+Math.floor(x/10));
        const minimum=Math.floor((displayed-rounding)*Math.min(1,grade(score)/grade(usual)));
        assert.ok(score>0 && change.liveEchoes>=minimum,part+' '+detail+' score '+score+' paid '+change.liveEchoes);
        assert.equal(text(t,'payout'),W.paid(W.exact(change.liveEchoes))+(change.stars&&!change.showStar?W.frame.dot+W.stars(change.stars):''));
        assert.ok(change.waiting>0 && change.liveEchoes>1.5*change.waiting,part+' '+change.liveEchoes+' vs '+change.waiting+' '+JSON.stringify(t.state().result,(k,v)=>k==='take'?null:v).slice(0,550));
        log('PASS',part,'Show',seconds.toFixed(1),'s, pay / waiting',(change.liveEchoes/change.waiting).toFixed(2));
      }
      if(mode!=='trick')assert.ok(seconds<=91,part+' '+mode+' '+seconds);
      if(mode==='take' && [4,5,6].includes(i)){
        assert.ok(t.state().result.passed && run.set.short && seconds>60);
        log('PASS',part,'Practice',seconds.toFixed(1),'s');
      }
      const goldRetry=t.get('retry').classList.contains('primary');
      if(mode==='take'){
        assert.equal(text(t,'retry'),'Practice again');
        assert.equal(t.get('retry').dataset.detail,'your best is '+(i?run.roles[i+1]:run).best.take);
      }
      goHome(t);
      assert.equal(t.get('stage').dataset.job,part);
      const next=t.get('climb').dataset.to,line=text(t,'climb');
      // Read the named part from the visible goal. Retry replays this
      // part, even if another part is waiting for its first show.
      const named=W.stageNames.findIndex(name=>line.includes(name));
      const same=named<0 || named===i;
      assert.equal(goldRetry,same && next===({take:'practice',production:'show',trick:'trick'})[mode],part+' '+mode+' → '+line);
    }
  }
  assert.equal([...seen].filter(k=>!k.endsWith('learn') && !k.endsWith('miss')).length,27);
  log('PASS Show, Practice, Trick × nine parts, eight lesson cards and a failed debut');
  return saves;
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)await verdictCheck();
