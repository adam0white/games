import assert from 'node:assert/strict';
import {page,through} from './harness.mjs';
import {roster} from './jobs/index.js';
import {wind,windowAt} from './jobs/moon/lesson.js';
import {radius} from './jobs/moon/theatre.js';
import {practice} from './practice.js';
import {learn,perform} from './take.js';
import {create,view,act,telling,restore,enrol,moonScore} from './sim.js';
import {runSet,remaining,windows} from './sets.js';
import {words as W} from './text.js';

const moon=roster.get(1);
const kitchen=()=>({...create(12),kitchen:true});
const shop=kitchen();
for(const [item,cost] of [['wicks',1],['cloth',1],['wicks',2],['cloth',3],['wicks',5],['cloth',8]]) {
  assert.equal(view(shop).shop[item].price,cost);
  assert.ok(!act(shop,{type:'buy',item}));
  for(let n=0;n<cost;n++) telling(shop);
  assert.ok(act(shop,{type:'buy',item}));
  assert.equal(shop.echoes,0);
}
console.log('PASS six first prices, no overdraft or stale balance');

const source=moon.create({mode:'take',seed:12,set:{tale:1}});
while (!source.done()) source.step(moon.bots.careful(source));
const take=source.result().take;
const parts=Object.values(take.parts);
const example={quality:moonScore(parts)/100,style:{...take.style},passed:true};
function demonstrate(student,good=true) {
  const p=practice(take,student);
  const g=p.view();
  p.grip();
  let result;
  for(let i=0;i<300;i++) {
    assert.ok(!p.done());
    const t=g.t+1;
    result=p.step({down:true,x:good ? .5+(windowAt(g.set,t)-wind(g.set,t))/10 : .5});
  }
  assert.ok(p.done());
  assert.equal(result.learned,good);
  const [before,after]=p.pair(110);
  if(good) {
    assert.notDeepEqual(before.copy.path,after.copy.path);
    const next=moon.replay(take,undefined,{motor:perform(student,take)}).view();
    assert.deepEqual(after.copy.path,next.copy.path,'comparison must be the next real performance');
  } else assert.deepEqual(before.copy.path,after.copy.path);
}
const idle=learn({},[example]), shown=structuredClone(idle);
const frozen=structuredClone(shown);
for(const q of [0,.2,.7]) learn(shown,[example,{...example,passed:false,quality:q}],0,true);
learn(shown,[example,{...example,quality:.1}],0,true);
learn(shown,[],0,true);
demonstrate(shown,false);
assert.deepEqual(shown,frozen);
const percent=s=>Math.round(1000*s.quality/s.best)/10;
assert.equal(percent(idle),30);
const curve=[];
for(let m=1;m<=30;m++) {
  learn(idle,[],60);
  learn(shown,[],55);
  demonstrate(shown);
  learn(shown,[],5);
  assert.ok(percent(idle)<=70 && percent(shown)<=90 && shown.quality>idle.quality);
  if([1,3,10,30].includes(m)) curve.push([m,percent(idle),percent(shown)]);
}
assert.equal(curve[1][1],55);
assert.equal(curve[3][1],70);
assert.equal(curve[3][2],90);
console.table(curve.map(([minute,alone,shown])=>({minute,alone,shown})));
console.log('PASS one five-second lesson per minute, actual replay, failed and empty demos unchanged');

const lengths=[];
for(let n=1;n<=9;n++) {
  const job=roster.get(n);
  const sim=runSet(n,job.create({mode:'production',seed:12,set:job.sets(12,1),pace:'standard',inherit:{}}));
  const left=new Set();
  for(let t=0;t<9000&&!sim.done();t++) {
    left.add(Math.max(1,remaining(n,sim.view())));
    const move=job.bots.careful(sim);
    assert.notEqual(move.key,'bank');
    sim.step(move);
  }
  assert.deepEqual([...left],Array.from({length:windows(n)},(_,i)=>windows(n)-i));
  const {seconds,banked}=sim.result();
  assert.ok(sim.done() && seconds>=40 && seconds<=90 && banked>0,job.meta.id);
  lengths.push([job.meta.id,seconds.toFixed(1)]);
}
console.log('PASS full productions through automatic bank',Object.fromEntries(lengths));

// Start a real fresh page, then restore a house with one known recording.
const w=414,h=725;
const p=await page(w,h);
p.click('begin');
const raw=p.state(),company=raw.run.company;
assert.ok(act(company,{job:1,parts,style:[0]}));
enrol(company.jobs[0]);act(company,{type:'reveal',job:1});
for(let i=0;i<3;i++) telling(company);
const j=company.jobs[0];
Object.assign(raw.run,{screen:'house',rounds:5,library:{[j.take.id]:take},copied:[1],watchers:3,
  counted:3,unlocked:['moon','still','drift','gust','knock','fox','telling','result','face1','face2',
    'face3','counter','offer','copy','thread','production','windows','wick','longWick']});
raw.scene=null;
raw.at=Date.now();
const q=await page(w,h,JSON.stringify(raw));
assert.ok(!q.get('since').hidden && q.get('since').textContent.startsWith(W.since(0,'').split('·')[0]));
q.click('begin');q.frame();through(q);
assert.ok(!q.get('stretch').hidden);
const expected=practice(take,j.student),g=expected.view();
const origin=g.path.at(-1)[2];
q.click('stretch');q.frame();q.event('down',207);
for(let i=1;i<=300;i++) {
  q.event('move',207+radius(w,h)*(-wind(g.set,g.t+i)-origin));
  q.frame();
}
q.event('up',207);
assert.ok(!q.get('duo').hidden && q.get('learned').textContent!==W.stillLearning);
q.click('finishBit');q.frame();
const trained=q.state().run.company;
assert.ok(trained.jobs[0].student.quality>j.student.quality);
assert.deepEqual(restore(trained).jobs[0].student,trained.jobs[0].student);
q.click('perform');q.frame();
assert.equal(q.get('remaining').textContent,W.leftToPlay(21));
const c=q.state().scene, show=moon.create({...c,checkpoint:c});
q.event('down',207);
for(let n=0;n<860;n++) {
  const m=moon.bots.careful(show);
  show.step(m);
  q.event('move',207+(m.x-.5)*10*radius(w,h));
  q.frame();
  assert.equal(q.get('remaining').textContent,W.leftToPlay(21-show.view().attempted));
  assert.ok(!q.get('bank').hidden && q.get('bank').disabled);
}
q.event('cancel',207);
const leaving=q.state().run.company;
const reload=await page(w,h,q.store);
assert.ok(reload.get('since').textContent.includes(W.settled('').split('·')[0]));
reload.click('begin');through(reload);reload.frame();
const bank=reload.state().run;
assert.equal(bank.screen,'house');
assert.ok(bank.change.burst>0 && bank.company.lifetime>leaving.lifetime);
const again=await page(w,h,reload.store);
again.click('begin');through(again);
assert.equal(again.state().run.company.personal,bank.company.personal);
console.log('PASS actual pointer lesson, persisted correction, bank locked under grip, reload settles once');

// Exercise the actual shop control and its receipt across the save boundary.
const market=structuredClone(raw);
market.run.company.gear.wicks=market.run.company.gear.cloth=3;
for(let i=0;i<100;i++) telling(market.run.company);
market.run.counted=19;
market.run.unlocked.push('bought','cloth','flow','sharp','wide');
market.at=Date.now();
const store=await page(320,568,JSON.stringify(market));
store.click('begin');through(store);store.frame();
assert.match(store.get('nextProp').textContent,/Pay [0-9]+ of 300/);
store.click('counter');
const quoted=Number(store.get('nextProp').dataset.cost);
assert.ok(quoted>0 && quoted<=90);
store.click('payPart');
const paid=store.state().run.company;
assert.equal(paid.paid.wicks,quoted);
assert.equal(paid.gear.wicks,3);
assert.match(store.get('sale').textContent,/paid toward/);
const opened=await page(320,568,store.store);
opened.click('begin');through(opened);
assert.equal(view(opened.state().run.company).shop.wicks.price,300-quoted);
console.log('PASS partial payment from the house survives a page reload');
