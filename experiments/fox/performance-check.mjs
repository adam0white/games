import {holdFrames,flatMoon} from './harness.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {text as writeText} from './frame.js';
import {restore} from './sim.js';
import {boxFaults} from './layout.js';
import {queue,release,restoreQueue} from './performance.js';
import {applyOrder,terms,atStart,practiceQuote,productionQuote,step,offline,view,act} from './sim.js';
import {BEAT} from './econ.js';
import {page,through,tree} from './harness.mjs';
import {oldSave,freshHouse} from './fixtures.mjs';
import {roster} from './test-roster.mjs';
import {hands} from './bots.mjs';
import {words as W} from './text.js';

// Two changing balances can have the same formatted display. Count actual
// accesses so a redundant comparison against the DOM fails this check too.
{
  let value='',reads=0,writes=0;
  const node={get textContent(){reads++;return value;},set textContent(s){writes++;value=s;}};
  assert.equal(writeText(node,(1.201).toFixed(2)),true);
  const afterFirst=reads;
  for(let i=0;i<60;i++)assert.equal(writeText(node,(1.204).toFixed(2)),false);
  assert.equal(reads,afterFirst);
  assert.equal(writes,1);
  assert.equal(writeText(node,'1.21'),true);
  assert.equal(writes,2);
  assert.equal(value,'1.21');
  console.log('PASS unchanged formatted counters skip DOM reads and writes');
}
hands();
const priority=['open','school','tour','encore','story','helper','unlock','purchase','auto','notice'];
const modes=['learn','take','production','trick'];
for(const [job,rules] of roster)for(const mode of modes){
  const scene=rules.create({mode,seed:12,set:rules.sets(12,1),inherit:{},pace:'standard'});
  const run={screen:'play',job,mode};
  const delivered=[];
  const show=m=>delivered.push(m.kind);
  for(let i=0;i<8;i++)scene.step(rules.bots.careful(scene));
  assert.ok(!scene.done());
  for(const kind of priority.toReversed()){
    const id=kind==='open'?job:priority.indexOf(kind)<4?0:rules.meta.id;
    for(let i=0;i<2;i++)queue(run,kind,id);
    assert.equal(release(run,true,show),false);
    scene.step(rules.bots.careful(scene));
    assert.ok(!scene.done());
  }
  const copy=JSON.parse(JSON.stringify(run));
  restoreQueue(copy,()=>true);
  assert.equal(copy.after.length,10);
  for(const screen of ['play','result','play','result','replay']){
    copy.screen=screen;
    release(copy,true,show);
  }
  assert.deepEqual(delivered,[]);
  copy.screen='house';
  for(const [i,kind] of priority.entries()){
    release(copy,true,show);
    assert.equal(delivered.length,i+1);
    assert.equal(delivered[i],kind);
    release(copy,false,show);
  }
  assert.deepEqual(delivered,priority);
}
console.log('PASS 9 parts × 4 modes × 10 mid-take requests, duplicate, reload, retry, one at a time');
const load=async raw=>{
  const now=Date.now,time=now();
  let p;
  try{Date.now=()=>time;p=await page(320,568,JSON.stringify({...raw,at:time}));}
  finally{Date.now=now;}
  through(p);p.frame();return p;
};
const base=(await load(oldSave())).state();
const previous=structuredClone(base.run.company);
previous.version='0.30.0';previous.stars=37;
assert.equal(restore(previous).stars,37);
for(const advance of [step,offline]){
  const c=structuredClone(base.run.company),run={screen:'house'};
  c.orders.encore={when:'gain',value:1};c.pulse=BEAT-.1;
  const original=c.encores;
  const reset=()=>assert.fail('mid-take reset');
  advance(c,BEAT*2,undefined,reset,(kind,id)=>{queue(run,kind,id??0);return true;});
  assert.equal(c.encores,original);
  assert.equal(run.after.length,1);
  release(run,true,({kind})=>assert.ok(applyOrder(c,kind)));
  assert.equal(c.encores,original+1);
}
// A label-only inspection would miss both a broken fill and a stale ETA.
for(const share of [.25,.5,.75]){
  const raw=structuredClone(base), model=view(raw.run.company);
  raw.run.buys=5; raw.run.company.tours=2;
  raw.run.company.echoes=model.shop.wicks.price*share;
  const q=await load(raw),v=view(q.state().run.company);
  const seconds=Math.ceil((v.shop.wicks.price-v.echoes)/v.perSecond);
  const expected=seconds>7200?'over 2 hours':seconds<120?seconds+' s':Math.ceil(seconds/60)+' min';
  assert.ok(q.get('wicks').getAttribute('aria-label').includes('affordable in '+expected));
  assert.equal(q.get('wicks').style['--fill'],share*100+'%');
  assert.match(q.get('prop0').textContent,/Light 10/);
}
for(const [time,unit] of [[42,'42 s'],[119,'119 s'],[120,'2 min'],[121,'3 min'],[3600,'60 min'],
  [7200,'120 min'],[7200.01,'over 2 hours'],[68200*3600,'over 2 hours']]){
  assert.equal(W.waitFor(time),'in '+unit);
  assert.equal(W.frame.forecast(time),(time>7200?'':'about ')+unit);
}
assert.equal(W.frame.forecast(null),'no income yet');
const frame={left:10,right:310,top:40,bottom:560};
const foot={name:'cardFoot',box:{...frame,top:512}};
assert.deepEqual(boxFaults(frame,[foot]),[]);
assert.deepEqual(boxFaults(frame,[{...foot,box:{...foot.box,bottom:562}}]),['cardFoot clipped']);
console.log('PASS price fills, ETA and injected footer overflow');
const c=structuredClone(base.run.company);
c.echoes=895000;
const take=terms(c,1,'take'),show=terms(c,1,'production');
const quote=x=>[practiceQuote(x,1,.85,take.rate).bonus,productionQuote(x,1,78,18,3,show.rate).bonus];
const before=quote(c);
assert.ok(act(c,{type:'buy',item:'wicks'}));
assert.notDeepEqual(quote(c),before,'control must detect a changed prop');
assert.deepEqual(quote(atStart(c,1,take)),before);
assert.deepEqual(atStart(c,1,show).gear,show.gear);
console.log('PASS one reset after short and away beats, changed prop detected and opening quote preserved');
const gold=(p,id)=>tree(p.get,id).filter(x=>x.control&&x.el.classList.contains('primary')).map(x=>x.name);
const raw=structuredClone(base);
raw.run.company.echoes=895000;
for(const [target,id] of [['encore','reset'],['tour','loft'],['school','classReset']]){
  const p=await load(raw);
  p.click(target);through(p);
  const main={encore:'reset',tour:'loft',school:'classReset'}[p.get('ladder').dataset.target];
  const ready=!p.get(main).hidden && !p.get(main).disabled;
  assert.deepEqual(gold(p,'drawer'),[ready?main:'close']);
  assert.equal(p.get(id).dataset.target,target);
  assert.equal(p.get('close').classList.contains('primary'),!ready);
}
const armed=structuredClone(raw);
const p=await load(armed);
assert.deepEqual(gold(p,'landing'),['playNext']);
for(const mark of p.get('marks').children){
  if(!mark.textContent)continue;
  const word=mark.textContent || mark.children.map(el=>el.textContent).join('');
  assert.match(word,/[a-z]/i);
  if(mark.dataset.locked==='yes')assert.notEqual(word,W.lock);
}
armed.run.company.pulse=BEAT-.15;
armed.run.company.orders.encore={when:'gain',value:1};
const during=await load(armed);
during.click('retake');through(during);
const n=armed.run.company.encores;
during.frames(25);
assert.equal(during.state().run.company.encores,n);
assert.ok(during.state().run.after.some(m=>m.kind==='encore'));
assert.ok(!during.get('pauseTake').hidden && during.get('settings').hidden);
for(const id of ['sale','discovery','flourish','banner','paper','wallet','undoBuy','tip','remaining','bankGuide'])
  assert.ok(during.get(id).hidden,id);
flatMoon(during,160);
assert.ok(!during.get('card').hidden);
assert.equal(during.state().run.company.encores,n);
during.press('retry');during.frames(20);
assert.equal(during.state().run.company.encores,n);
flatMoon(during,160);
during.press('go');through(during);during.goPage('stage');during.frames(15);
assert.equal(during.state().run.company.encores,n);
during.frames(185);
assert.equal(during.state().run.company.encores,n+1);
console.log('PASS host protects a real repeat through two results, then applies once');
for(const pref of ['previewFirst','quickBuy',undefined]){
  const map=new Map();
  if(pref)map.set('fox:set:buying',pref);
  map.set('fox:set:buying~def','previewFirst');
  const house=await freshHouse((p)=>{
    const get=p.get,opening=p.state().run.rounds===1;
    if(p.state().run.rounds===3){
      const wallet=p.state().run.company.echoes;
      assert.match(get('starterProp').textContent,/^Light 0 · 5 echoes/);
      p.press('starterProp');
      assert.equal(get('starterProp').textContent,W.undoBuy(W.wicks));
      assert.equal(p.state().run.company.echoes,wallet-5);
      assert.ok(get('undoBuy').hidden && get('sale').hidden);
      p.frames(299);
      p.press('starterProp');
      assert.equal(p.state().run.company.echoes,wallet);
      assert.equal(p.state().run.company.gear.wicks,0);
    }
    assert.equal(get('plot').hidden,opening);
    assert.equal(get('advice').hidden,opening);
    assert.equal(get('high').hidden,opening);
    assert.equal(gold(p,'card').length,1);
    assert.ok(!get('wallet').hidden && get('house').hidden);
  },map);
  const {get}=house;
  const state=()=>house.state().run.company;
  const old=state(),cost=view(old).shop.wicks.price;
  assert.match(get('prop0').textContent,/Light 0/);
  assert.equal(get('effect0').textContent,'');assert.ok(get('propEffect').hidden);
  assert.equal(get('wicks').style['--fill'],'100%');
  house.press('wicks');
  assert.ok(!get('drawer').open && !get('undoBuy').hidden);
  assert.equal(state().gear.wicks,1);
  assert.equal(old.echoes-state().echoes,cost);
  house.frames(299);
  assert.ok(!get('undoBuy').hidden);
  const balance=state();
  house.press('undoBuy');
  assert.ok(Math.abs(state().echoes-balance.echoes-cost-(state().lifetime-balance.lifetime))<1e-7);
  assert.equal(state().gear.wicks,0);
  house.press('wicks');house.frames(300);
  assert.ok(get('undoBuy').hidden);
  assert.equal(state().gear.wicks,1);
  assert.ok(![house.store.get('fox:set:buying'),house.store.get('fox:set:buying~def')].includes('previewFirst'));
}
const html=readFileSync(new URL('index.html',import.meta.url),'utf8');
assert.doesNotMatch(html,/id="(shutShop|pocket|tools|joined|slower)"/);
assert.match(html,/id="moveCue" aria-hidden="true"/);
assert.match(html,/id="cues" aria-hidden="true"/);
console.log('PASS initial and migrated saves, 299 vs 300 ticks, one-tap price and refund, named marks and single gold actions');

// Trap a stage paint even on a scheduled frame covered by another page.
// Run this last because each harness owns the browser globals.
{
  const {reviewSaves}=await import('./fixtures.mjs');
  const {trace,ids}=await import('./harness.mjs');
  const sample=(await reviewSaves())['night-unlocked'].save;
  sample.run.company.auto.encore=true;
  // This profile isolates the active theatre screens from story interruptions.
  sample.run.after=sample.run.after.filter(m=>m.kind!=='story');
  sample.run.chapters=Object.keys(W.chapters);
  const p=await page(414,725,JSON.stringify({...sample,at:Date.now()}),'?perf=1&look=b');
  through(p);p.frame();
  const profile=globalThis.foxPerf;
  profile.reset();
  const pages=['stage','parts','school','manager'],sheets=['curtain','stars','library','settings'];
  let inFrame=false;
  function geometry(){
    // Include every fixed control and the mounted film. Measure only setup
    // and resize. Keep the harness's original geometry outside the loop.
    for(const el of [...ids.map(p.get),p.get('film').children[0]].filter(Boolean)){
      for(const k of ['clientWidth','clientHeight','offsetWidth','offsetHeight','getBoundingClientRect']){
        const old=Object.getOwnPropertyDescriptor(el,k);
        if(old?.get)continue;
        const v=el[k];
        Object.defineProperty(el,k,{configurable:true,get(){
          assert.ok(!inFrame,'layout read '+(el.id||el.tag)+'.'+k);
          return v;
        }});
      }
    }
  }
  function sampleScreen(id){
    p.frame();geometry();
    inFrame=true;
    const calls=trace(()=>{for(let i=0;i<31;i++)p.frame();});
    inFrame=false;
    assert.equal(calls.some(c=>c[0]==='drawImage'),id==='stage'||id==='parts',id);
  }
  for(const id of pages){p.goPage(id);sampleScreen(id);}
  p.goPage('stage');
  for(const id of sheets){p.press(id);sampleScreen(id);p.press(id==='settings'?'back':'close');}
  const rows=profile.report();
  for(const id of [...pages,...sheets]){
    for(const key of ['interval','simulation','dom','draw','cpu'])
      assert.ok(rows.some(r=>r.screen===id && r.ms===key && r.n>0 && r.worst>=r.p95 && r.p95>=r.p50),id+' '+key);
  }
  console.log('PASS eight profile screens, Stage and Parts draw, no steady layout reads');
}
