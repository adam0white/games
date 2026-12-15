// Blind playtest 2. Drive the actual buttons and storage paths, with the Node page harness.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as game from './sim.js';
import {saves} from './agent-saves.js';
import {unpack} from './traces.js';
import {key,playtest} from './storage.js';
import {page,through,tree,ids,Element} from './harness.mjs';
import {freshHouse} from './fixtures.mjs';
import {words as W} from './text.js';
import {theatre,sceneLength} from './scenes.js';
import {items,propRow} from './frame.js';
import {calculate} from './pace-calc.mjs';
const assist='?labRunSource=agent&labAssist=1';
const sample=name=>unpack(structuredClone(saves[name]));
async function open(name,edit=()=>{},query=assist){
  const data=sample(name);
  edit(data.run,data.run.company);
  const store=new Map([[key,'untouched'],[playtest(query).slot,JSON.stringify({...data,at:Date.now()})]]);
  const p=await page(390,844,store,query);
  through(p);p.frames(32);through(p);
  return p;
}
function assisted(p,inspect=()=>{},sections){
  let max=0;
  for(let i=0;i<1900 && p.get('card').hidden;i++){
    const m=window.__foxCue;
    if(/^(press|tap|flick)/.test(m.want)||p.get('stage').dataset.wait){
      p.event('down',8);p.event('up',8);
    }
    p.frames(5);
    if(!p.get('playStatus').hidden){
      if(p.get('leftCount').textContent)sections?.add(p.get('leftCount').textContent);
      const n=p.get('earned').textContent.match(/\+([\d,.]+)([KMBT]?)/);
      if(n){
        const amount=Number(n[1].replaceAll(',',''))*1000**['','K','M','B','T'].indexOf(n[2]);
        inspect(amount,max);
        max=Math.max(max,amount);
      }
    }
  }
  assert.ok(!p.get('card').hidden);
  return max;
}
test('Light, Screen and Seats × 300 states, including active Auto and rebuilds',()=>{
  const examples=['bird','tour','school','street','night','first-bow'].map(k=>sample(k).run.company);
  for(let i=0;i<300;i++){
    const s=game.restore(examples[i%examples.length]);
    if(i%4)delete s.rebuild;
    for(const [j,k] of items.entries()){
      s.gear[k]=(i*(j+1)+j)%7;
      s.auto[k]=i%5!==0;
    }
    const job=i%s.completed+1;
    const work=game.showWork(job,55+i%46);
    s.echoes=Math.max(...items.map(k=>game.view(s).shop[k].price))*(1+i%11/10);
    for(const item of items){
      const {rows:[idle,live]}=game.purchaseQuote(s,item,1,work);
      const actual=structuredClone(s);
      assert.ok(game.act(actual,{type:'buy',item}));
      assert.ok(live.to>=live.from && idle.to>=idle.from,[i,item,live.from,live.to].join(' '));
      assert.equal(idle.to,game.rate(actual));
      const start=game.terms(actual,job,'production');
      actual.personal=0;
      assert.ok(game.act(actual,{...work,type:'production',score:work.usual,passed:true,terms:start,openingRate:start.rate}));
      assert.equal(actual.personal,live.to);
    }
  }
});
test('Screen quotes a numeric effect even on a rounded tie',async()=>{
  const p=await open('bird');
  const s=p.state().run.company,v=game.view(s);
  const quote=game.purchaseQuote(s,'cloth',1,{job:1,seconds:20,banked:0});
  propRow(p.get,v,'cloth',1,quote);
  assert.match(p.get('effect1').textContent,/\d.*(second|%|→)/);
  assert.doesNotMatch(p.get('effect1').textContent,/no change/i);
});
test('first guided Moon still has both sections and no scored record',async()=>{
  const p=await open('first-bow');
  const sections=new Set();
  p.press('playNext');through(p);assisted(p,undefined,sections);
  assert.deepEqual([...sections],['Section 1 of 2','Section 2 of 2']);
  assert.ok(p.state().run.change.guided);
  assert.equal(p.state().run.company.jobs[0].showBest,undefined);
});
test('assisted scored Moon on a stage with an existing best, real scoring, kept motion and reload of same disposable stage',async()=>{
  const query=assist+'&labStage=first-bow';
  const p=await page(390,844,new Map([[key,'untouched']]),query);
  const sections=new Set();
  through(p);p.press('playNext');through(p);assisted(p,undefined,sections);
  assert.ok(sections.has('1 ring left'));
  assert.ok(!p.state().run.change.guided);
  assert.ok(p.state().run.guidedShow);
  for(let i=0;i<6;i++){
    p.press('retry');through(p);assisted(p);
    const {run,result}=p.state();
    assert.ok(!run.change.guided);
    assert.equal(result.score,100);
    assert.equal(run.best.show,100);
  }
  const h=p.state().run;
  assert.equal(h.best.show,100);
  assert.ok(h.company.jobs[0].takes.some(t=>t.source==='production' && h.library[t.id]));
  p.press('go');through(p);p.frames(25);
  assert.notEqual(p.get('playNext').dataset.detail,W.guidedShow);
  const store=p.leave();
  const resumed=await page(390,844,store,query);through(resumed);
  assert.equal(resumed.state().run.best.show,100);
  assert.notEqual(resumed.get('playNext').dataset.detail,W.guidedShow);
  assert.ok(!p.reads.has(key)&&!resumed.reads.has(key));
  assert.equal(resumed.leave().get(key),'untouched');
});
test('NEXT perfect show starts Show in one press, including a guided first show',async()=>{
  for(const best of [undefined,90,100]){
    const p=await open('first-bow',h=>{
      h.best.take=100;h.shows=best==null?0:5;h.guidedShow=best!==undefined;h.best.show=best;
    });
    assert.equal(p.get('climb').dataset.to,'show');
    const line=best==null?W.frame.firstGuided:best<100?W.frame.win:W.frame.playShow;
    assert.ok(p.get('climb').textContent.includes(line),p.get('climb').textContent);
    p.press('climb');through(p);
    assert.equal(p.state().run.screen,'play');
    assert.equal(p.state().run.mode,'production');
  }
});
test('Bird running earnings settle to the exact credited total',async()=>{
  for(const boosted of [false,true]){
    const p=await open('tour',h=>{
      h.roles[2].guidedShow=true;
      h.roles[2].samples=[{score:70,seconds:290,banked:80,streak:5}];
      if(boosted)h.company.jobs[1].showBest=h.roles[2].best.show=100;
    });
    p.press('playNext');through(p);
    const before=p.state().run.company.personal;
    assert.equal(p.state().run.showOffer.usual,boosted?100:62);
    const max=assisted(p,(current,prior)=>assert.ok(current>=prior));
    const h=p.state().run;
    assert.ok(max>0 && !p.get('showSplit').hidden);
    const split=p.get('showSplit').textContent;
    const [work,last,bonus]=[...split.matchAll(/\+([\d,]+)/g)].map(m=>Number(m[1].replaceAll(',','')));
    assert.equal(work,max);
    assert.ok(last>0 && bonus>0,[last,bonus]);
    assert.equal(work+last+bonus,h.change.liveEchoes);
    assert.ok(Math.abs(h.company.personal-before-h.change.liveEchoes)<1);
    assert.ok(p.get('payout').textContent.startsWith(W.paid(W.exact(work+last+bonus))));
  }
});
test('every chapter has an immediate focused Continue and waits indefinitely',()=>{
  for(const id of Object.keys(W.chapters)){
    const nodes={},get=k=>nodes[k]??=new Element();
    Object.assign(get('sceneArt'),{width:480,height:320});
    let focused=false,completed=0;
    get('sceneContinue').focus=()=>focused=true;
    const play=theatre(get,{paper(){},note(){}},()=>true,()=>completed++);
    play.start(id);
    const button=get('sceneContinue');
    assert.ok(!button.hidden && !button.disabled && focused,id);
    assert.equal(button.textContent,W.continueScene);
    for(let i=0;i<sceneLength*3;i++)play.step();
    assert.ok(get('scene').open && !completed,id);
    assert.equal(get('sceneLine').textContent,W.chapters[id][1]);
    button.click();button.click();
    assert.equal(get('sceneLine').textContent,W.chapters[id][3]);
    button.click();assert.equal(completed,1);
  }
});
test('one lesson instruction and no stale hidden action labels',async()=>{
  const p=await open('bird');
  const visible=tree(p.get,'house').filter(({el})=>el.textContent===W.frame.learning);
  const copies=ids.map(p.get).filter(el=>el.textContent===W.frame.learning||el.dataset.detail===W.frame.learning);
  assert.equal(copies.length,1);
  assert.equal(visible.length,1);
  for(const id of ['moonTale','playNext'])assert.ok(!p.get(id).dataset.detail);
});
test('excellent results get praise and US spelling',async()=>{
  const p=await open('first-bow',h=>h.guidedShow=true);
  p.press('playNext');through(p);assisted(p);
  assert.ok(p.state().run.best.show>=95);
  assert.equal(p.get('advice').textContent,W.highPraise);
  assert.doesNotMatch(readFileSync(new URL('./text.js',import.meta.url),'utf8'),/['"`][^'"\n`]*\bcentre[ds]?\b/i);
});
test('stage, name tag, card and roster share the helper portrait',async()=>{
  const p=await open('tour');
  assert.equal(p.get('liveHelper').children[0]?.dataset.portrait,'2');
  assert.doesNotMatch(readFileSync(new URL('./house.js',import.meta.url),'utf8'),/set\.paper\('nell'|cast\.nell\(c, 0, -r/);
});
test('Resume removes attempt warning',async()=>{
  const p=await open('first-bow');p.press('playNext');through(p);
  p.press('pauseTake');assert.equal(p.get('leave').dataset.detail,W.lostTelling);
  p.press('back');
  assert.ok(p.get('sheet').hidden && p.get('leave').hidden);
  assert.ok(!p.get('leave').getAttribute('aria-label')?.includes(W.lostTelling));
});
test('guided Bird ends at two, pays score 60 exactly once, keeps no best or take',async()=>{
  const p=await open('tour');
  p.press('playNext');through(p);
  const before=p.state().run,s=before.company,work=game.showWork(2,60);
  const expected=Math.ceil(game.tellingQuote(s,{...work,openingRate:before.openingRate}).bonus);
  assisted(p);
  const {run:h,result}=p.state();
  assert.equal(result.attempts,2);
  assert.equal(h.change.liveEchoes,expected);
  assert.equal(h.company.personal-s.personal,expected);
  assert.equal(h.roles[2].best.show,undefined);
  assert.ok(h.roles[2].guidedShow && !result.take);
  assert.equal(h.company.jobs[1].takes.length,s.jobs[1].takes.length);
  assert.equal(p.get('payout').textContent,'+'+W.exact(expected)+' echoes for the telling');
  p.press('go');through(p);
  assert.notEqual(p.get('playNext').dataset.detail,W.guidedShow);
});
test('older guided checkpoint past section two settles exactly once on resume',async()=>{
  const p=await open('tour',h=>h.roles[2].guidedShow=true);
  p.press('playNext');through(p);
  for(let i=0;i<300;i++){
    if(/^(press|tap|flick)/.test(window.__foxCue.want)||p.get('stage').dataset.wait){
      p.event('down',8);p.event('up',8);
    }
    p.frames(5);
  }
  const data=p.state();
  assert.equal(data.run.screen,'play');
  data.run.company.version='0.40.1';
  delete data.run.roles[2].guidedShow;
  delete data.run.showOffer;
  const slot=playtest(assist).slot;
  const resumed=await page(390,844,new Map([[slot,JSON.stringify({...data,at:Date.now()})]]),assist);
  through(resumed);
  const {result,run}=resumed.state();
  assert.equal(run.screen,'result');
  assert.equal(result.attempts,2);
  assert.ok(run.change.guided && run.change.liveEchoes>0);
  assert.equal(run.roles[2].best.show,undefined);
  const again=await page(390,844,resumed.leave(),assist);
  assert.equal(again.state().run.company.personal,run.company.personal);
});
test('first five manual levels, including undo, control Buy all',async()=>{
  const p=await open('first-bow',(h,s)=>{h.buys=4;s.echoes=1e5;});
  assert.ok(p.get('buyAll').hidden);
  p.press('wicks');assert.ok(!p.get('buyAll').hidden);
  p.press('undoBuy');assert.ok(p.get('buyAll').hidden);
});
test('first six receipts buy one to three levels each, middle Bow within ten percent',()=>{
  for(const score of [45,55,75,92,100]){
    const row=calculate(score,.5,1,{limit:10});
    if(score===75)assert.ok(Math.abs(row.first.encore/7.9-1)<=.10);
    assert.equal(row.opening.length,6);
    for(const {levels} of row.opening)assert.ok(levels>=1&&levels<=3,JSON.stringify(row.opening));
  }
});
test('Echoes are plain until Book, with one explanation at first credit',async()=>{
  let seen=0;
  await freshHouse(p=>{
    const wallet=p.get('wallet');
    assert.notEqual(wallet.tag,'button');
    assert.notEqual(wallet.getAttribute('role'),'button');
    if(tree(p.get,'card').some(({el})=>el.textContent===W.echoesExplained))seen++;
  });
  assert.equal(seen,1);
  assert.match(W.echoesExplained,/tell.*buy|buy.*tell/i);
});
test('all Stars purchases include their actual locks from star one',async()=>{
  for(const [stage,stars] of [['first-bow',1],['bird',9],['school',60]]){
    const p=await open(stage,(h,s)=>s.stars=stars);
    assert.equal(p.get('stars').hidden,false);
    p.press('stars');
    const rows=tree(p.get,'wares');
    for(let i=0;i<game.speedCosts.length;i++){
      const step=rows.find(({el})=>el.dataset.action==='faster-'+i)?.el;
      assert.ok(step?.disabled);
      assert.match(step.getAttribute('aria-label'),/After .* s/);
    }
    for(const item of ['props-props','license-encore','license-tour','license-school',...items.map(k=>'lasting-'+k)]){
      const b=rows.find(({el})=>el.dataset.action===item)?.el;
      assert.ok(b,item);
      if(item.startsWith('license')){
        assert.equal(b.disabled,item==='license-encore'?stage==='first-bow':stage!=='school'||item==='license-school');
        if(b.disabled)assert.match(b.getAttribute('aria-label'),/Bow|Tour|School/);
      }
    }
  }
});
