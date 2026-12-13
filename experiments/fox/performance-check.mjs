import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boxFaults} from './layout.js';
import {queue,release,restoreQueue} from './performance.js';
import {applyOrder,terms,atStart,practiceQuote,productionQuote,step,offline,view,act} from './sim.js';
import {BEAT} from './econ.js';
import {page,through,tree} from './harness.mjs';
import {oldSave,freshHouse} from './fixtures.mjs';
import {roster} from './test-roster.mjs';
import {hands} from './bots.mjs';
import {words as W} from './text.js';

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
  raw.run.company.echoes=model.shop.wicks.price*share;
  const q=await load(raw),v=view(q.state().run.company);
  const seconds=Math.ceil((v.shop.wicks.price-v.echoes)/v.perSecond);
  const suffix=q.get('wickPrice').textContent.match(/^affordable in (\d+):(\d{2})$/);
  assert.ok(suffix && Math.abs(60*Number(suffix[1])+Number(suffix[2])-seconds)<=1);
  assert.equal(q.get('wicks').style['--progress'],share*100+'%');
  assert.match(q.get('prop0').textContent,/Light 10/);
}
assert.equal(W.waitFor(42),'in 0:42');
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
for(const [target,id] of [['encore','reset'],['tour','loft'],['school','reset']]){
  const p=await load(raw);
  p.click(target);through(p);
  const ready=!p.get(id).hidden && !p.get(id).disabled;
  assert.deepEqual(gold(p,'drawer'),[ready?id:'close']);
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
p.click('retake');through(p);
const inPlay=p.state();
inPlay.run.company.pulse=BEAT-.15;
inPlay.run.company.orders.encore={when:'gain',value:1};
const during=await load(inPlay);
const n=inPlay.run.company.encores;
during.frames(25);
assert.equal(during.state().run.company.encores,n);
assert.ok(during.state().run.after.some(m=>m.kind==='encore'));
assert.ok(!during.get('pauseTake').hidden && during.get('settings').hidden);
for(const id of ['sale','discovery','flourish','banner','paper','wallet','undoBuy','tip','remaining','bankGuide'])
  assert.ok(during.get(id).hidden,id);
during.event('down',160);during.frames(145);during.event('up',160);during.frames(160);
assert.ok(!during.get('card').hidden);
assert.equal(during.state().run.company.encores,n);
during.press('retry');during.frames(20);
assert.equal(during.state().run.company.encores,n);
during.event('down',160);during.frames(145);during.event('up',160);during.frames(160);
during.press('go');through(during);during.frames(15);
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
    assert.equal(get('plot').hidden,false);
    assert.equal(get('advice').hidden,opening);
    assert.equal(get('high').hidden,false);
    assert.equal(gold(p,'card').length,1);
    assert.ok(!get('wallet').hidden && get('house').hidden);
  },map);
  const {get}=house;
  const state=()=>house.state().run.company;
  const old=state(),cost=view(old).shop.wicks.price;
  assert.match(get('prop0').textContent,/Light 0/);
  assert.match(get('effect0').textContent,/pays .* → /);
  assert.equal(get('wicks').style['--progress'],'100%');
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
