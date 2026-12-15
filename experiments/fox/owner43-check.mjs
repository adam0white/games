// Regressions for the shared-browser playtests. Browser focus and native
// default actions are separately exercised by keys-check.mjs.
import assert from 'node:assert/strict';
import {page,tree,through} from './harness.mjs';
import {key,controls,ready} from './access-bots.mjs';
import {words as W} from './text.js';
import {unpack} from './traces.js';
import {saves} from './agent-saves.js';
import {act,advice,rate,resetQuote,restore,step} from './sim.js';

const agent='?labRunSource=agent';
for(const search of ['', '?labNoAutoPause=1',agent,agent+'&labNoAutoPause=1']){
  for(const cause of ['blur','visibilitychange']){
    const p=await page(390,844,null,search);
    p.click('begin');p.frame();p.event('down',210);p.frames(30);
    const at=p.state().scene.t;
    if(cause==='blur')window.fire('blur');
    else{document.hidden=true;document.fire(cause);}
    p.frames(30);
    const ignore=search.includes('labNoAutoPause=1');
    assert.equal(p.get('sheet').open,!ignore,search+cause);
    assert.equal(p.state().scene.t,at+(ignore?30:0));
    document.hidden=false;document.fire('visibilitychange');window.fire('focus');
    if(!ignore){
      assert.equal(p.get('options').textContent,W.background);
      key(p,'Escape');assert.equal(document.activeElement.id,'stage');
      assert.equal(p.get('countIn').textContent,'3');
    }
  }
}
console.log('PASS both background events, with and without both URL gates');
{
  const p=await page(1222,883,null,agent,false,false);
  const {press}=controls(p,false);
  press('begin');p.frame();
  assert.equal(document.activeElement.id,'stage');
  assert.equal(p.get('stage').tabIndex,0);
  assert.match(p.get('stage').getAttribute('aria-description'),/Moon.*Space/);
  press('skip');p.frame();
  assert.equal(document.activeElement.id,'stage');
  key(p,' ');p.frames(12);
  const at=p.state().scene.t;
  assert.equal(at,12);
  key(p,'Escape');assert.equal(p.get('options').textContent,W.paused);
  assert.equal(document.activeElement.id,'back');
  key(p,'Escape');assert.equal(document.activeElement.id,'stage');
  assert.ok(!p.get('sheet').open);
  key(p,'Enter');p.frame();
  for(const number of ['3','2','1']){
    assert.equal(p.get('countIn').textContent,number);
    p.frames(number==='3'?29:30);
    assert.equal(p.state().scene.t,at);
  }
  p.frame();assert.equal(p.state().scene.t,at+1);
  key(p,'p');press('back');assert.equal(document.activeElement.id,'stage');
  key(p,' ');assert.ok(!p.get('sheet').open);
  console.log('PASS Tab, Start, Next, Escape twice, Resume, countdown and latched hand');
}
{
  const p=await page(320,568);
  p.press('settings');
  const row=p.get('choices').children.find(b=>b.dataset.setting==='tapHold');
  assert.equal(row.children[1].getAttribute('aria-pressed'),'true');
  row.children[2].click();p.press('back');p.click('begin');p.frame();
  assert.equal(p.store.get('fox:set:tapHold'),'on');assert.ok(!p.get('nudges').hidden);
  p.event('down',110);p.event('up',110);p.frame();
  const x=()=>p.get('finger').ring.x, start=x();
  p.event('down',110);p.event('move',123);p.event('up',123);p.frame();
  assert.ok(x()>start && p.get('latch').getAttribute('aria-pressed')==='true');
  p.event('down',123);p.event('up',123);p.frame();
  assert.equal(p.get('latch').getAttribute('aria-pressed'),'false');
}
for(const method of ['keys','tap']){
  const p=await ready(0,'take',method);
  const b=p.get('nudgeRight'),x=()=>p.get('finger').ring.x;
  const push=down=>method==='keys'?key(p,'ArrowRight',down?'down':'up'):p.event(down?'down':'up',22,b);
  if(method==='keys')key(p,' ');else p.press('latch');
  p.frame();const initial=x();
  push(true);push(false);p.frame();const one=x()-initial;
  assert.ok(one>0 && one<15);
  if(method==='keys'){
    const at=x();key(p,'ArrowLeft','both',true);p.frame();
    assert.ok(Math.abs((at-x())/one-.25)<1e-6);
  }
  push(true);p.frames(12);const a=x();p.frames(12);const delta=x()-a;
  const middle=x();p.frames(12);assert.ok(x()-middle>delta && delta>one);
  push(false);const final=x();p.frames(6);assert.equal(x(),final);
}
console.log('PASS tap latch, separate slide, fine step, acceleration and cancellation');
const data=name=>unpack(structuredClone(saves[name]));
async function open(file){
  file.run.after=[];
  const p=await page(390,844,JSON.stringify({...file,at:Date.now()}));
  through(p);return p;
}
for(const stars of [1,9]){
  const d=data('first-bow');d.run.company.stars=stars;
  const p=await open(d);p.press('stars');
  const auto=tree(p.get,'wares').find(r=>r.el.dataset.action==='license-encore').el;
  assert.ok(auto.disabled && auto.textContent.includes(W.frame.afterBow));
  p.press('close');p.press('curtain');
  for(const k of ['tour','school']){
    assert.equal(p.get('deal'+k).textContent,W.frame.rungs[k]);
    const need=p.get('threshold'+k);
    assert.ok(!need.hidden && need.classList.contains('meter') && /needs .+/.test(need.textContent));
  }
}
{
  const d=data('bird');d.run.company.stars=9;
  const p=await open(d);p.press('stars');
  tree(p.get,'wares').find(r=>r.el.dataset.action==='license-encore').el.click();
  assert.equal(p.state().run.company.stars,3);
  assert.equal(p.state().run.company.orders.encore.when,'peak');
}
for(const recommended of [false,true]){
  const d=data('tour'),s=restore(d.run.company);
  d.run.company=s;s.orders={};s.auto={};s.gear={wicks:1,cloth:7,seats:5};
  s.tour.gross=s.school.gross=50000;s.encore.gross=2100;s.encore.age=recommended?100000:5;
  const q=resetQuote(s,'encore');
  assert.equal(advice(s).best==='encore',recommended);
  assert.equal(q.before.toFixed(1),'22.9');assert.equal(q.after.toFixed(1),'16.5');
  assert.ok(q.sameProps>=q.before);
  const p=await open(d);p.press('curtain');
  assert.ok(!p.get('rates').hidden);
  assert.equal(p.get('rates').textContent,'now 22.9 · after 16.5 · rebuilt '+W.number(q.sameProps)+' a second, old pay back in about 1 min');
  assert.equal(p.get('reset').textContent,'Hold to Bow');
  assert.equal(p.get('reset').getAttribute('aria-label'),'Hold to Bow');
  assert.ok(act(s,{type:'encore'}));step(s,54);
  assert.ok(rate(s)>q.before);
}
{
  const p=await open(data('night'));p.goPage('parts');p.press('partTitle');
  const choices=p.get('rigs').children.map(r=>r.children[0]);
  assert.deepEqual(choices.map(b=>b.children[1].children[0].textContent),W.stageNames);
  assert.equal(choices.filter(b=>b.getAttribute('aria-current')==='true').length,1);
  choices[0].click();p.press('playNext');assert.equal(p.get('stage').dataset.job,'moon');
}
console.log('PASS Auto Bow at 1 and 9 stars, locked meters, both second Bow cases, Moon first');
{
  const p=await open(data('first-bow'));
  p.press('curtain');
  const reset=p.get('reset');
  reset.focus();
  const press=()=>{reset.fire('keydown',{key:'Enter'});window.fire('keyup',{key:'Enter'});};
  press();p.frames(18);
  assert.equal(p.state().run.company.encores,0);
  assert.ok(parseFloat(reset.style['--held'])>0);
  reset.blur();p.frames(50);
  assert.equal(p.state().run.company.encores,0);
  reset.focus();press();p.frames(38);
  assert.equal(p.state().run.company.encores,1);
  console.log('PASS latched Enter confirms a Bow, leaving cancels it');
}
{
  // Inject an out-of-order lifetime counter into a funded late company.
  // It forces a drop even after replacing the props, at a class size
  // where the progress exception used to be able to override the loss.
  const s=restore(data('night').run.company);
  s.lifetime=0;s.encores=0;s.work=86400;s.encore.gross=1e8;s.encore.age=1e7;
  const {best,quotes:{encore:q}}=advice(s);
  assert.ok(s.apprentices>=13 && q.sameProps<q.before);
  assert.equal(q.reason,'small');
  assert.notEqual(best,'encore');
  console.log('PASS injected loss after rebuilding blocks even a late progress Bow');
}
