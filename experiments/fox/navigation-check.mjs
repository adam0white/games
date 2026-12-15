import assert from 'node:assert/strict';
import {beginSwipe,moveSwipe,finishSwipe} from './navigation.js';
import {page,through,tree,watch,watchPress} from './harness.mjs';
import {reviewSaves,freshHouse,oldSave} from './fixtures.mjs';
import {readPage} from './attention.mjs';
import {act,view} from './sim.js';
import {income,keys} from './frame.js';
import {words as W} from './text.js';
import {adjacent,itinerary,stops} from './navigation.js';

const point=(clientX,clientY=100,timeStamp=0)=>({clientX,clientY,timeStamp,isPrimary:true,button:0,pointerId:1});
for(const x of [0,23,297,319])assert.equal(beginSwipe(point(x),320),null);
for(const x of [24,296])assert.ok(beginSwipe(point(x),320));
for(const [x,ms,dir] of [[81,600,0],[80,600,1],[200,60,1],[214,15,0]]){
  const p=beginSwipe(point(240),320);
  assert.equal(finishSwipe(p,point(x,100,ms)),dir);
}
const vertical=beginSwipe(point(240),320);
moveSwipe(vertical,point(220,141,30));
assert.equal(finishSwipe(vertical,point(20,141,105)),0);
// Check the actual strings before the label audit replaces numbers with #.
const scanned=new Set();
function checkNumbers(value){
  const line=String(value);
  if(scanned.has(line))return;
  for(const [digits,fraction] of line.matchAll(/\d[\d,]*\.(\d+)/g)){
    const significant=digits.replace(/[,\.]/g,'').replace(/^0+/,'');
    assert.ok(fraction.length<=3 && significant.length<=4,'Excess precision in '+line);
  }
  assert.doesNotMatch(line,/(?:^|[^\d.])([+×]?\d+(?:\.\d+)?[KMBTQ%]?) → \1(?![\d.KMBTQ%])/);
  scanned.add(line);
}
for(const bad of ['×1.06295','+0.0001','123.45','17.3 → 17.3 a second','65% → 65%'])assert.throws(()=>checkNumbers(bad));
function scan(get,labels=[]){
  const {parts,spoken}=readPage(get,labels,el=>{
    for(const key of ['detail','short','label','gain','group'])if(el.dataset[key])checkNumbers(el.dataset[key]);
  });
  for(const line of [...parts,...spoken])checkNumbers(line);
}
watch(scan);watchPress(scan);
const cases=await reviewSaves();
await page(414,774);
await open(oldSave());
await open((await freshHouse()).state());
async function open(save,w=320){
  const p=await page(w,w===320?568:725,JSON.stringify({...save,at:Date.now()}));
  for(let i=0;i<4;i++){through(p);p.frames(24);}
  through(p);
  return p;
}
const controls=(p,id)=>tree(p.get,id).filter(k=>k.control).map(k=>k.el);
const gold=(p,id)=>assert.equal(controls(p,id).filter(b=>b.classList.contains('primary')).length,1,id);
function dedicated(owners,page,action){
  const old=owners.get(action);
  if(old)assert.equal(old,page,'duplicate control '+action);
  owners.set(action,page);
}
const at=new Map();
cases['night-unlocked'].save.run.company.auto.encore=true;
const read=s=>{
  const [,n,unit]=s.match(/([\d.]+(?:e[+-]?\d+)?)([KMBTQ]?)/);
  return Number(n)*1000**W.frame.formatter.indexOf(unit);
};
for(const [name,{save}] of Object.entries(cases)){
  const p=await open(save);
  const {get}=p, v=view(save.run.company);
  const slots=[...get('wallet').children];
  const footer=['curtain','stars','library','settings'].map(get);
  const pages=itinerary(v);
  const before=p.state().run.chapters;
  for(const id of pages){
    p.goPage(id);
    assert.deepEqual(p.state().run.chapters,before,'arrival must not play a scene');
    assert.deepEqual(slots.map(k=>k.dataset.slot),keys);
    slots.forEach((el,i)=>assert.equal(get('wallet').children[i],el));
    footer.forEach(el=>assert.equal(get(el.id),el));
    assert.deepEqual(get('marks').children.map(k=>k.textContent),stops.map(k=>pages.includes(k)?W.frame.names[k]:''));
    assert.equal(get('marks').hidden,pages.length===1);
    assert.ok(!get('previous') && !get('following'));
    assert.deepEqual(get('marks').children.filter(b=>!b.hidden).map(b=>b.dataset.action),pages.map(id=>'page-'+id));
    assert.equal(get('marks').children.find(b=>b.getAttribute('aria-current')==='page').dataset.action,'page-'+id);
    assert.ok(!footer.some(el=>el.classList.contains('primary')));
    gold(p,'house');
    for(const b of controls(p,'house')){
      const action=b.dataset.action||b.id;
      // These are the selected part's actions. The target is part of their identity.
      const contextual=['moonTale','playNext','climb','open'].includes(action);
      if(contextual)assert.equal(+get('playNext').dataset.job===1,id==='stage');
      dedicated(at,id,action+(contextual?'-'+get('playNext').dataset.job:''));
    }
    if(id==='stage'){
      const live=read(slots[1].children[0].textContent);
      assert.ok(!get('income'));
      // open() advances 96 frames. Nell can finish a rehearsal between
      // the stored checkpoint and this reading. Compare the live account.
      const expected=view(p.state().run.company).perSecond;
      assert.ok(Math.abs(live-expected)<=expected*.01,name+' '+live+' vs '+expected);
      const parts=income(v);
      assert.ok(Math.abs(parts.rates[0]+parts.parts-v.perSecond)<1e-6*Math.max(1,v.perSecond));
    }
    if(id==='parts'){
      p.press('partTitle');gold(p,'house');
      const menu=get('rigs').children;
      assert.equal(menu.length,8);
      for(const [i,r] of menu.entries()){
        const b=r.children[0];
        assert.equal(b.disabled,!v.jobs[i+1].playable);
        assert.ok(b.children[1].children[1].textContent);
      }
      p.press('partTitle');
    }
  }
  for(const id of ['curtain','stars','library']){
    if(get(id).hidden)continue;
    p.press(id);
    assert.ok(get('drawer').open,name+' '+id);
    gold(p,'drawer');
    for(const b of controls(p,'drawer'))if(b.id!=='close')dedicated(at,id,b.dataset.action||b.id);
    if(id==='curtain')for(const rung of ['encore','tour','school'])assert.equal(get(rung).tag,'section');
    p.press('close');
  }
  p.press('settings');p.press('back');
}
watch(null);watchPress(null);
console.log('PASS numeric labels across screen fixtures,',scanned.size,'distinct strings and five rejected examples');
for(const [id,owner] of Object.entries({wicks:'stage',cloth:'stage',seats:'stage',buyAll:'stage',partTitle:'parts',
  'add-moon':'school',mix:'manager','props-props':'stars','trick-1':'stars',reset:'curtain'}))
  assert.equal(at.get(id),owner,id);
assert.throws(()=>dedicated(at,'parts','wicks'),/duplicate/);
console.log('PASS 13 saves, all available pages and sheets, one gold, direct tabs, stable slots, unique actions, income within 1%, injected duplicate rejected');

const late=cases['night-unlocked'].save;
for(const version of ['0.26.0','0.27.0','0.28.0','0.29.0']){
  const save=structuredClone(late), h=save.run;
  h.company.version=version;h.company.pickBest=false;
  delete h.page;delete h.partsJob;
  h.job=4;h.chosenPart=2;
  const p=await open(save);
  const r=p.state().run;
  assert.equal(r.company.version,'0.42.0');
  assert.equal(r.company.stars,2*h.company.stars+h.company.completed);
  assert.ok(!('pickBest' in r.company));
  assert.equal(r.page,'parts');
  assert.equal(r.partsJob,4);
  for(const k of ['gear','bands','schools','apprentices','completed','places'])assert.deepEqual(r.company[k],h.company[k],version+' '+k);
  assert.deepEqual(r.company.jobs.map(j=>j.takes),h.company.jobs.map(j=>j.takes));
  p.press('partTitle');p.get('rigs').children[1].children[0].click();p.idle();
  p.goPage('stage');
  const q=await open(p.state(),414);
  assert.equal(q.get('house').dataset.page,'stage');
  q.goPage('parts');assert.equal(q.get('partTitle').dataset.job,'3');
  q.goPage('stage');q.goPage('manager');assert.equal(q.get('house').dataset.page,'manager');
}
{
  const p=await open(late);
  p.goPage('stage');
  const tap=(el,expected)=>{
    assert.ok(!el.hidden && !el.disabled);
    p.event('down',125,el,500);p.frame();p.event('up',125,el,500);
    el.fire('click',{detail:1});
    assert.equal(p.get('house').dataset.page,expected);
  };
  for(const i of [1,2,3,0])tap(p.get('marks').children[i],stops[i]);
  const middle=p.get('middle');
  for(const [x,y] of [[302,130],[290,290],[290,130]]){
    p.event('down',x,middle,130);
    p.frame();p.event('move',90,middle,y);p.event('up',34,middle,y);
    assert.equal(p.get('house').dataset.page,x===290&&y===130?'parts':'stage');
  }
  p.goPage('school');
  const initial=p.state().run.company;
  const row=p.get('pupils').children.find(r=>!r.children[initial.apprentices>Object.values(initial.places).reduce((a,b)=>a+b,0)?2:1].disabled);
  const n=row.children[2].disabled?1:2;
  row.children[n].click();p.idle();
  assert.notDeepEqual(p.state().run.company.places,initial.places);
  row.children[3-n].click();p.idle();
  assert.deepEqual(p.state().run.company.places,initial.places);
  p.goPage('manager');
  const button=p.get('rules').children.find(row=>row.children[1]?.dataset.action==='mix').children[1];
  button.click();p.idle();
  const reloaded=await open(p.state());
  assert.equal(reloaded.state().run.company.mix,false);
}
console.log('PASS 0.26–0.29 positions and earned work, selection after reload, swipe margins and axis, tab selection, free placements, Manager preference');
{
  const p=await open(cases['bow-ready'].save);
  p.click('encore');p.hold('reset',35);p.frames(60);
  assert.equal(p.state().run.company.encores,0);
  p.event('down',160,p.get('reset'));p.frames(25);p.event('cancel',160,p.get('reset'));p.frames(50);
  assert.equal(p.state().run.company.encores,0);
  p.hold('reset',37);through(p);assert.equal(p.state().run.company.encores,1);
}
for(const venue of ['loft','square']){
  const p=await open(cases['bird-tour-ready'].save);
  p.click('tour');gold(p,'drawer');p.hold(venue);through(p);
  assert.equal(p.state().run.company.tours,1);
  assert.equal(p.state().run.company.venue,venue);
}
{
  const save=structuredClone(cases['after-bow'].save);
  const s=save.run.company;
  assert.equal(s.completed,1);
  assert.ok(act(s,{type:'trick',trick:1,band:1}));
  const p=await open(save);p.click('propBuyer');
  const run=p.state().run;
  assert.equal(run.company.stars,s.stars-3);
  assert.ok(!p.get('auto').hidden);
  p.press('auto');
  for(const k of ['wicks','cloth','seats'])assert.ok(p.state().run.company.paused[k]);
}
console.log('PASS release before 600 ms, cancellation, Bow once, both Tour venues, first medal funds the Stage switch');
