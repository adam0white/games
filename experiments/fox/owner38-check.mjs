// Observable regressions from the 0.37.1 play. Browser geometry lives in shots.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {page,through} from './harness.mjs';
import {reviewSaves,freshHouse} from './fixtures.mjs';
import {autoSeconds,restore,create,view,act,advice} from './sim.js';
import {rungState,disclosure} from './frame.js';
import {words as W} from './text.js';
const saves=await reviewSaves();
const load=async(name,edit=()=>{})=>{
  const data=structuredClone(saves[name].save);
  edit(data.run,data.run.company);
  const p=await page(414,774,JSON.stringify({...data,at:Date.now()}));
  through(p);return p;
};
const failures=[];
async function test(name,fn){
  try{await fn();console.log('PASS',name);}
  catch(e){failures.push(e);console.error('FAIL',name,e.message.slice(0,100),e.stack.split('\n').find(x=>x.includes('owner38-check')));}
}
await test('One button advances Auto through four intervals',async()=>{
  const p=await load('after-bow',(h,s)=>{s.stars=12;act(s,{type:'props'});});
  p.press('stars');
  for(const [i,t] of [8,4,2,1].entries()){
    const rows=p.get('wares').children.filter(r=>r.children[0].children[0].textContent==='Auto for props');
    assert.equal(rows.length,1);
    assert.equal(autoSeconds(p.state().run.company),t);
    if(i<3){
      assert.equal(rows[0].children[0].children[1].textContent,'every '+t+' s → '+t/2+' s');
      const b=rows[0].children[1];
      assert.equal(b.textContent,'3 stars');
      assert.equal(b.getAttribute('aria-label'),'Buy Auto for props · every '+t+' s → '+t/2+' s · 3 stars');
      b.click();
    }
  }
});
await test('Preserve old one-second buyer and paid prop levels',()=>{
  const old={...create(),version:'0.37.1',autoTier:2,autoElapsed:.5,lasting:{cloth:3,seats:1,wicks:0}};
  const s=restore(old);
  assert.equal(s.autoTier,3);assert.equal(autoSeconds(s),1);assert.equal(s.autoElapsed,.5);assert.deepEqual(s.lasting,old.lasting);
  assert.deepEqual(restore(s),s);
});
await test('Prop steps charge and advance only the chosen prop',async()=>{
  const p=await load('after-bow',(h,s)=>{s.stars=90;s.lasting.cloth=1;});
  p.press('stars');
  const rows=()=>p.get('wares').children.at(-1).children.slice(1);
  assert.equal(rows().length,3);
  for(const level of [1,2]){
    const before=p.state().run.company;
    const b=rows().find(r=>r.dataset.action==='lasting-cloth');
    const price=view(before).shop.cloth.lasting;
    assert.ok(b.textContent.includes(String(price)));
    b.click();
    const after=p.state().run.company;
    assert.equal(after.stars,before.stars-price);
    assert.deepEqual(after.lasting,{...before.lasting,cloth:level+1});
  }
});
await test('Guided first Moon cannot set a best or pay',async()=>{
  await freshHouse(p=>{
    const h=p.state().run;
    if(h.rounds!==1)return;
    assert.equal(h.best.take,0);assert.equal(h.company.completed,0);
    assert.equal(h.company.echoes,0);assert.ok(!h.practiceTake);
    assert.equal(p.get('payout').textContent,W.guided);
  });
});
await test('Curtain reveals numbers, advice and time separately',async()=>{
  for(const [n,tours] of [[0,0],[2,0],[3,0],[4,0],[5,1],[5,2]]){
    const p=await load('bow-ready',(h,s)=>{h.manual.encore=n;h.manual.tour=s.tours=tours;});
    p.click('encore');
    if(n<3)assert.equal(p.get('deal').textContent,'Bow');
    assert.equal(p.get('rates').hidden,false);
    assert.equal(p.get('ruling').hidden,n<5);
    if(n>=5){
      const text=p.get('ruling').textContent+' '+p.get('threshold').textContent;
      assert.match(text,/Wait|Worth|first|ready/);
      assert.equal(/about|\d+ (?:hours?|min|s)\b/.test(text),tours>=2,text);
    }
    assert.ok(!p.get('terms').hidden && !p.get('reset').hidden);
  }
});
await test('Manual counts stay independent of other purchases and automatic resets',()=>{
  for(const decision of ['practice','show','buy','place','encore','tour','school','open']){
    const h=structuredClone(saves['night-unlocked'].save.run);
    h.company.tours=30;h.company.encores=60;
    h.roles={};
    for(let n=0;n<=5;n++){
      if(decision==='practice')h.readings={take:n};
      else if(decision==='show')h.shows=n;
      else if(decision==='buy')h.buys=n;
      else if(decision==='place')h.moves=n;
      else h.manual[decision]=n;
      assert.deepEqual(disclosure(h,decision),{numbers:n>=3,tips:n>=5,time:n>=5});
    }
  }
});
await test('Buy previews require three manual purchases',async()=>{
  for(const n of [0,2,3]){
    const p=await load('after-bow',h=>h.buys=n);
    assert.equal(p.get('propEffect').hidden,n<3);
    assert.equal(/show pays/.test(p.get('wicks').getAttribute('aria-label')),n>=3);
  }
});
await test('Wait explains the rebuild or recommends the gain',()=>{
  const s=structuredClone(saves['night-unlocked'].save.run.company);
  Object.assign(s,{apprentices:15,encores:30,applause:2,bookings:0,ovation:1.8});
  delete s.rebuild;delete s.encore.minimum;
  s.gear={wicks:12,seats:12,cloth:12};s.auto={wicks:true,cloth:true,seats:true};s.encore.age=1;s.tour.gross=s.encore.gross=0;
  s.encore.gross=view(s).forecasts.encore.next.amount*169;
  const rung=()=>rungState(s,view(s),'encore',1,advice(s));
  const r=rung();
  assert.equal(r.q.gain,13);
  assert.equal(Math.round(100*r.q.sameProps/r.q.before),148);
  assert.match(r.label,/Wait.*(rebuild|every prop back)/i);assert.doesNotMatch(r.label,/Wait: \+|Next \+/);
  assert.ok(r.q.rebuildSeconds>0);
  s.encore.age=r.q.rebuildSeconds+1;
  assert.match(rung().label,/Worth it now/);
});
await test('Shortfall identifies the purchase',()=>{
  assert.equal(W.need('Light',28),'Light needs 28 more echoes.');
});
await test('Moon always has its own opening row even at zero sparks',async()=>{
  const p=await load('night-unlocked',(h,s)=>s.jobs[0].rehearsal.points=0);
  p.goPage('stage');
  assert.ok(!p.get('openingRow').hidden && !p.get('open').hidden && p.get('open').disabled);
});
await test('Nine equal wallet positions and alignment probes',async()=>{
  const p=await load('night-unlocked');
  assert.equal(p.get('wallet').children.length,9);
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.match(html,/id="wallet"[^>]+data-grid/);
  assert.deepEqual(p.get('wallet').children.filter(el=>!el.hidden).map(el=>el.dataset.slot),['echoes','rate','listeners','applause','bookings','helpers','stars','records','sparks']);
});
if(failures.length)throw failures[0];
