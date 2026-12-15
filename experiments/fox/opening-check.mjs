import {unpack as moonScore} from './jobs/moon/rules.js';
import {holdFrames,flatMoon} from './harness.mjs';
import {unpack} from './traces.js';
import {gentler} from './harness.mjs';
import {words as W} from './text.js';
// Drive two fresh games by pointer. The sixth telling uses the retry
// button instead of accepting Nell. Read the card, not the saved quote.
import assert from 'node:assert/strict';
import {mulberry32} from '../kit/seed.js';
import {ordinary,strong,moonHand} from './newcomer.mjs';
import {tree,page,watch,through} from './harness.mjs';
import {rendered} from './schedule.mjs';
import {freshHouse} from './fixtures.mjs';
import {radius} from './jobs/moon/theatre.js';
import {wind,windowAt} from './jobs/moon/lesson.js';
import {create} from './jobs/moon/rules.js';
import {checkCard} from './audit.mjs';

// Opening the title alone never writes a run. Reload before pressing Begin.
{
  const line = 'The old workshop is closed. This is the theatre it became.';
  const fresh = await page(320,568,new Map([['intern:hint','1']]));
  const initial = fresh.state().run;
  assert.ok(fresh.get('place').hidden);
  fresh.click('begin');
  const existing = fresh.leave();
  assert.ok(existing.has(fresh.key));
  const old = JSON.stringify({state:{stage:6,done:true},at:123,revision:20});
  for (const key of ['intern:run:v1','intern:run:v2','intern:run:v3','intern:run:other']) {
    const p = await page(320,568,new Map([[key,old]]));
    assert.equal(p.get('stage').dataset.scene,'title');
    assert.equal(tree(p.get,'title').find(e=>e.name==='place')?.label,line);
    assert.deepEqual(p.state().run,initial);
    const storage = p.leave();
    assert.equal(storage.get(key),old);
    assert.ok(!storage.has(p.key));
    const reload = await page(320,568,storage);
    assert.ok(reload.get('place').hidden);
    assert.deepEqual(reload.state().run,initial);
  }
  existing.set('intern:run:v3',old);
  const resumed = await page(320,568,existing);
  assert.equal(resumed.get('stage').dataset.scene,'play');
  assert.ok(resumed.get('place').hidden && !resumed.store.has('fox:welcome'));
  assert.equal(resumed.store.get('intern:run:v3'),old);
  console.log('PASS one workshop welcome, no progress grant, old keys intact, saved game resumes');
}

function tell(p,profile,random){
  p.frames(profile.lag);
  const hand=moonHand(p,false,random,true,profile);
  for(let j=0;j<4000 && p.get('card').hidden;j++)if(!hand())break;
  for(let j=0;j<200 && p.get('card').hidden;j++)p.frame();
  through(p);
}
// Three complete tellings, then three early releases put the pace offer
// and Nell's invitation on the same card in the reported phone size.
async function freshOpening(){
  const profile={...ordinary,w:414,h:725},random=mulberry32(12^139);
  const p=await page(profile.w,profile.h,new Map()),{get}=p;
  function buttons(root){
    if(root==='card'){
      const ready=p.state().run.rounds>=3;
      assert.equal(!get('starterProp').hidden,ready);
      if(ready)assert.match(get('starterProp').textContent,/^Light 0 · 5 echoes$/);
    }
    return tree(get,root).filter(v=>v.control&&!v.el.disabled&&!v.el.dataset.to&&v.el!==get('starterProp')).map(({label,el})=>{
      assert.equal(el.getAttribute('aria-label')??label,[label,el.dataset.detail].filter(Boolean).join(' · '));
      assert.equal(el.dataset.coin,undefined,label);
      return label;
    });
  }
  assert.equal(get('begin').textContent,W.frame.first);
  assert.equal(get('begin').dataset.detail,W.frame.hint);
  p.press('begin');p.frame();p.frames(480);
  for(let n=1;n<=6;n++){
    if(n<=3)tell(p,profile,random);
    else {
      flatMoon(p,207);
    }
    checkCard(get);
    assert.deepEqual(buttons('card'),n<6?[W.again,W.backTitleShort]:[W.again,W.frame.watch,W.backTitleShort]);
    if(n<6)p.press('go');
  }
  gentler(p);
  assert.deepEqual(buttons('card'),[W.again,W.frame.watch,W.backTitleShort]);
  assert.equal(p.state().run.rounds,6);
  p.press('retry');
  assert.ok(get('card').hidden);
  assert.equal(p.state().scene.pace,'gentler');
  flatMoon(p,207);
  assert.deepEqual(buttons('card'),[W.again,W.frame.watch,W.backTitleShort]);
  p.press('go');
  assert.ok(!get('paper').hidden && !get('unfold').hidden);
  assert.equal(get('what').textContent+' '+get('why').textContent,
    'She copies your moves. She tells the tale while you are here.');
  through(p);
  for(let i=0;i<150 && get('house').hidden;i++)p.frames(6);
  assert.ok(!get('house').hidden && get('paper').hidden);
  for(const [id,mode] of [['moonTale','Practice'],['playNext','Show']]){
    const b=get(id);
    assert.ok(!b.hidden);
    assert.equal(b.textContent,mode==='Practice'?W.frame.practice:W.frame.show);
    assert.equal(b.getAttribute('aria-label'),[b.textContent,b.dataset.detail].filter(Boolean).join(' · '));
    if(mode==='Show')assert.ok(b.dataset.detail);
  }
  console.log('PASS fresh 414×725 title, retries, pace choice, Nell and both priced modes');
}
// The exact complaint from the browser session, recreated by a noisy
// pointer. The player can leave while the first light is still on its own.
async function wide(){
  const p=await page(ordinary.w,ordinary.h), random=mulberry32(12^139);
  p.click('begin');p.frame();p.frames(480);
  tell(p,{...ordinary,noise:98},()=>1-random());
  const miss=tree(p.get,'card')[0].label;
  assert.ok(miss.includes(W.guided));
  assert.doesNotMatch(miss,/of 100/);
  assert.equal(p.state().run.company.echoes,0);
  const saved=new Map(p.leave());window.fire('pageshow');
  p.click('go');p.frames(90);
  assert.ok(p.get('card').hidden && !tree(p.get,'theatre').some(el=>el.name==='plot'));
  assert.equal(p.state().run.company.echoes,0);
  const resumed=await page(320,568,saved);
  through(resumed);resumed.frame();
  assert.equal(tree(resumed.get,'card')[0].label,miss);
  assert.equal(resumed.state().run.company.echoes,0);
}
async function play(profile,expected,totals,words){
  let paint=[],resume;
  watch((get,labels)=>paint=labels);
  const p=await page(profile.w,profile.h,new Map([['fox:set:buying','previewFirst']])), {get}=p;
  const random=mulberry32(12^139);
  const card=()=>tree(get,'card')[0].label;
  p.click('begin');p.frame();p.frames(480);
  for(let i=0;i<6;i++){
    const n=i+1, before=p.state().run.company.echoes;
    tell(p,profile,random);
    assert.equal(p.state().run.company.echoes-before,totals[i]);
    const {change}=p.state().run;
    assert.equal(change.liveEchoes+change.helperEchoes,totals[i]);
    assert.ok(!get('wallet').hidden && get('house').hidden);
    if(n===1){resume=new Map(p.leave());window.fire('pageshow');}
    const score=n===1?moonScore(p.state().scene.top).score:parseInt(get('verdict').textContent);
    assert.equal(score,expected[i]);
    assert.equal(get('payout').textContent,n===1?W.guided:W.paid(W.exact(totals[i]))+(change.stars&&!change.showStar?W.frame.dot+W.stars(change.stars):''));
    assert.equal(get('plot').hidden,n===1);
    assert.equal(get('advice').hidden,n===1);
    assert.equal(get('high').hidden,n===1);
    {
      assert.equal(get('high').textContent,n===1?'':W.bestRun(Math.max(...expected.slice(1,n))));
      assert.equal(get('scores').children.length,n===1?0:2);
    }
    assert.equal(get('go').textContent,n<6?W.again:W.frame.watch);
    assert.equal(!get('starterProp').hidden,n>=3);
    const prop=n>=3?get('starterProp').textContent:'';
    if(prop)assert.match(prop,/^Light 0 · 5 echoes$/);
    assert.doesNotMatch(card().replace(prop,''),/Grade|Listeners|Light|Props|Details/);
    assert.doesNotMatch(card().replace(W.frame.watch,''),/Nell|helper|learn/i);
    assert.equal(get('verse').hidden,false);
    assert.equal(get('verse').textContent,W.afterPlay[0][i%3]);
    if(n===1){
      assert.ok(get('library').hidden);
      assert.equal(get('wallet').children[1].children[0].textContent,'');
      assert.equal(get('wallet').children[1].dataset.blank,'yes');
    }
    if(n<6){p.click(n<6?'go':'retry');through(p);}
  }
  if(profile===ordinary){
    const key='fox:run:v1', older=unpack(JSON.parse(resume.get(key)));
    older.run.company.version='0.22.0';
    resume.set(key,JSON.stringify(older));
  }
  const reloaded=await page(profile.w,profile.h,resume);
  through(reloaded);reloaded.frame();
  assert.equal(reloaded.get('verdict').textContent,'');
  assert.equal(reloaded.state().run.company.echoes,totals[0]);
  assert.ok(reloaded.get('library').hidden && reloaded.get('wallet').getAttribute('role')==='group');
  assert.doesNotMatch(reloaded.get('wallet').getAttribute('aria-label'),/a second|listeners/i);
}
try{
  await freshOpening();
  await wide();
  await play(ordinary,[70,68,67,66,66,66],[0,14,14,14,21,35]);
  await play(strong,[89,88,88,89,88,89],[0,18,18,18,27,45]);
}finally{watch(null);}
console.log('PASS six rendered results per hand, first result, score parts, best, payout and reload');

async function sixPaid(){
  const p=await freshHouse();
  const {get}=p;
  const hud=()=>Number(get('wallet').children[0].children[0].textContent.replaceAll(',',''));
  let balance=hud(),income=0,paid=0;
  for(let n=0;n<6;n++){
    p.press(n?'retry':'moonTale');through(p);
    const set=create({mode:'take',set:p.state().run.set,seed:12}).view().set;
    p.frames(32);p.event('down',207);
    for(let i=1;i<=set.third;i++){
      if(get('stage').dataset.wait)p.event('down',207);
      p.event('move',207+(windowAt(set,i)-wind(set,i))*radius(414,725));
      p.frame();
    }
    if(p.state().scene.t<set.third)p.frame();
    p.event('up',207);
    for(let i=0;get('card').hidden && i<200;i++){p.frame();through(p);}
    assert.ok(!get('card').hidden);
    const {change:c}=p.state().run;
    assert.ok(c.training && c.helperEchoes>0 && c.liveEchoes>0);
    const credit=Number(get('payout').textContent.match(/(?:= |\+)([\d,]+) echoes/)[1].replaceAll(',',''));
    const idle=c.helperEchoes;
    assert.equal(credit,c.liveEchoes);
    assert.equal(idle,c.helperEchoes);
    income+=idle;paid+=credit;
    assert.ok(!get('wallet').hidden);
  }
  p.press('go');through(p);assert.equal(hud(),balance+income+paid);
  console.log('PASS six consecutive Practice receipts and helper earnings',balance,paid,income,hud());
}
await sixPaid();
