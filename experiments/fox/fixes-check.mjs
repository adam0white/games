// Regression cases from long30/a-report, b-report and c-report.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {act,view,restore,showPay,trickBand} from './sim.js';
import {nextReset,rungState} from './frame.js';
import {page,through,tree} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
import {lessonBots} from './lesson-bots.mjs';
import {words as W} from './text.js';
import {create,bots} from './jobs/moon/rules.js';
const F=W.frame;
const files=await reviewSaves();
const saved=name=>structuredClone(files[name].save);
async function open(s,skip=true){
  const p=await page(320,568,JSON.stringify({...s,at:Date.now()}),'',false,skip);
  if(skip)through(p);
  p.frame();
  return p;
}
// No score, previous best or medal is needed for the first attempt.
const before=saved('bow-ready').run.company;
const c=restore(before);
assert.ok(act(c,{type:'encore'}));
assert.equal(c.stars,before.stars+2);
assert.ok(act(c,{type:'attempt',job:1}));
assert.equal(c.stars,before.stars+3);
assert.ok(!act(restore(c),{type:'attempt',job:1}));
assert.ok(act(c,{type:'props'}));
assert.equal(c.stars,before.stars);
assert.ok(['wicks','seats','cloth'].every(k=>c.auto[k]));
assert.deepEqual([0,59,60,74,75,89,90,100].map(trickBand),[0,0,1,1,2,2,3,3]);
for(const band of [1,2,3]){
  const prior=c.stars;
  assert.ok(act(c,{trick:1,band}));
  assert.equal(c.stars-prior,band);
  assert.ok(!act(c,{trick:1,band}));
}
assert.equal(F.cost(1),'1 star');
assert.equal(W.stars(1),'+1 star');
const rawBow=saved('bow-ready');rawBow.run.manual.encore=5;rawBow.run.buys=5;rawBow.run.company.echoes=0;
const b=await open(rawBow);
assert.ok(!b.get('clearWarning'));
assert.equal(b.get('climb').dataset.to,'encore');
b.click('encore');b.hold('reset');
assert.ok(b.get('returnChart').open);
assert.match(tree(b.get,'returnChart')[0].label,/Applause 0 → 1.*Props start again/);
through(b);
assert.match(b.get('climb').textContent,/Show Bird.*1 star/);
assert.match(b.get('stars').getAttribute('aria-label'),/can be bought/);
b.press('stars');
b.get('wares').children[0].children[1].click();
assert.notEqual(b.get('climb').dataset.to,'buyer','already bought, before closing Stars');
b.press('close');
assert.ok(!b.get('auto').hidden);
b.frame();
assert.ok(!b.get('buyAll').hidden);
for(const id of ['wickPrice','clothPrice','seatPrice'])assert.doesNotMatch(b.get(id).textContent,/affordable/);
const less=saved('after-bow');
less.run.company.stars=4;less.run.buys=5;
const budget=await open(less);
budget.goPage('stage');
assert.match(budget.get('stars').getAttribute('aria-label'),/can be bought/);
budget.press('stars');
budget.get('wares').children.find(row=>row.children[1].dataset.action==='lasting-wicks').children[1].click();
assert.equal(budget.state().run.company.stars,0);
assert.doesNotMatch(budget.get('stars').getAttribute('aria-label'),/can be bought/,'spent the stars elsewhere');
budget.press('close');
for(const [i,item] of ['wicks','cloth','seats'].entries()){
  budget.get(item).dispatchEvent(new Event('focus'));
  assert.ok(budget.get('propEffect').children[0].textContent.startsWith(F.nextProp(W[item])));
  assert.ok(budget.get(['wickPrice','clothPrice','seatPrice'][i]).dataset.short);
}
const ladder={encore:rungState(before,view(before),'encore',1),tour:rungState(before,view(before),'tour',1)};
assert.equal(nextReset(ladder).to,'encore');
assert.equal(ladder.tour.worth,false);
const future=view(c);future.forecasts.school.next.seconds=2000;
assert.match(rungState(c,future,'school',1).label,/34 min/);
assert.match(F.unlockOrder,/in Stars/);assert.equal(F.needProp('Light'),'Buy one Light level on Stage first');
assert.match(F.settledHelp('Pip'),/Settled: Pip has caught up/);
assert.match(F.why('Night',F.due),/Visit Night · lesson due/);
assert.match(F.why('Night',F.visit(18)),/\+18%/);
assert.match(F.schoolLock(60),/Curtain.*60 more echoes/);
console.log('PASS first Bow, first attempt, fixed medals, Auto, reset order, locked parts and reasons');
// Input keeps a chapter pending. Leaving halfway through consumes it.
const story=saved('after-bow');
story.run.chapters=story.run.chapters.filter(id=>id!=='bird');
story.run.after=[{kind:'story',id:'bird'}];
const p=await open(story,false);p.goPage('stage');
for(let i=0;i<3;i++){
  window.fire('pointerdown',{pointerId:1});p.frames(90);
  assert.ok(!p.get('scene').open);
  window.fire('pointerup',{pointerId:1});p.frames(58);
  assert.ok(!p.get('scene').open);
}
p.frames(170);
assert.equal(p.get('scene').dataset.chapter,'bird');
assert.ok(p.get('scene').open);
const q=await page(320,568,p.leave(),'',false,false);
q.frames(100);assert.ok(!q.get('scene').open && q.state().run.chapters.includes('bird'));
console.log('PASS story waits for idle and stays read after an interrupted scene');
const offer={job:1,amount:467,usual:62};
assert.equal(showPay(291,1,offer,60),467);
assert.equal(showPay(0,1,offer,75),0);
assert.equal(showPay(291,1,null,91),291);
assert.equal(showPay(512,1,offer,99),512);
assert.equal(showPay(291,2,offer,99),291);
let last=0;
for(let score=0;score<=100;score++){
  const pay=showPay(291,1,offer,score);
  assert.ok(pay>=last);last=pay;
}
const start=c.lifetime;
assert.ok(act(c,{type:'production',job:1,seconds:1,banked:1,streak:0,offer,score:62}));
assert.ok(Math.abs(c.lifetime-start-467)<1e-8);
for(const delay of [0,10,16]){
  const s=create({mode:'trick',seed:12});
  for(let t=0;t<2000 && !s.done();t++){
    const g=s.view(),m=bots.careful(s);
    s.step({...m,down:g.t<g.set.third+delay});
  }
  assert.ok(s.done() && s.result().parts.release>0);
}
console.log('PASS SHOW floor, manual bank, monotone score bands, no pay for no work, third-knock releases');
const css=readFileSync(new URL('./style.css',import.meta.url),'utf8');
for(const rule of ['--ft:52px','#bottom,#marks{display:flex','#openingRow{scroll-margin-block','#landing>:not(#picture){flex:none}',
  '#liveHelper{position:absolute','#theatre[data-frame=replay] #payoff','#house #autoRing'])
  assert.ok(css.includes(rule),rule);
await (await import('./cold-check.mjs')).coldCheck(files);
await lessonBots(files);
