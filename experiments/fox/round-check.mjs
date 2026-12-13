import assert from 'node:assert/strict';
import {page,through} from './harness.mjs';
import {roster} from './test-roster.mjs';
import {wind,windowAt} from './jobs/moon/lesson.js';
import {radius} from './jobs/moon/theatre.js';
import {practice} from './practice.js';
import {learn,perform} from './take.js';
import {create,view,act,telling,step,restore,enrol,moonScore} from './sim.js';
import {runSet,remaining,windows} from './sets.js';
import {words as W} from './text.js';

const moon=roster.get(1);
const kitchen=()=>({...create(12),kitchen:true});
const shop=kitchen();
for(const [item,cost] of [['wicks',5],['cloth',2],['wicks',10],['cloth',12],['wicks',34],['cloth',83]]) {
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
// The general lesson targets the hardest gust. Test the competing
// named swing separately below, with the same unmodified take.
const q=await page(w,h,JSON.stringify({...raw,run:{...raw.run,lastStyle:0,kitchenClock:1}}));
assert.ok(q.get('since').hidden && q.get('title').hidden && !q.get('house').hidden && q.get('since').textContent==='');
q.click('begin');q.frame();through(q);
q.click('nell');assert.ok(!q.get('stretch').hidden);
const expected=practice(take,j.student),g=expected.view();
const origin=g.path.at(-1)[2];
q.click('stretch');q.frame();q.event('down',207);
for (const label of W.countIn) {
  q.frames(30);
  assert.equal(q.get('countIn').textContent,label);
  assert.ok(!q.get('lessonMarks').hidden);
}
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
  assert.ok(q.get('bank').hidden && q.get('bank').disabled);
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
assert.equal(store.get('wicks').dataset.cost,'206');
store.click('troupe');store.click('inspectLight');
assert.match(store.get('lightWick').textContent,/more echoes needed/);
assert.match(store.get('helperLabel').textContent,/^Helper Nell · echoes$/);
assert.equal(store.get('helperGain').textContent,'1 every 2.5 s → 1 every 2.3 s');
const [beforeLight,afterLight]=store.get('helperGain').textContent.split(' → ').map(label=>label.startsWith('1 every ')?1/parseFloat(label.slice(8)):parseFloat(label));
assert.ok(afterLight>beforeLight);
const short=store.state().run.company;
assert.ok(store.get('lightWick').disabled);store.get('lightWick').click();
assert.equal(store.state().run.company.echoes,short.echoes);
assert.equal(store.state().run.company.gear.wicks,3);
market.run.company.gear.wicks=5;
market.run.company.echoes=6000;
market.run.company.lifetime=6500;
const buyer=await page(320,568,JSON.stringify(market));
buyer.click('begin');through(buyer);buyer.frame();
buyer.click('troupe');buyer.click('inspectLight');
assert.ok(!buyer.get('maxLight').hidden);
assert.equal(buyer.state().run.company.gear.wicks,5);
assert.match(buyer.get('maxLight').textContent,/Buy max · \d+ levels\n.* echoes/);
buyer.click('dismiss');
assert.ok(buyer.get('propOrders').hidden);
assert.equal(buyer.state().run.company.gear.wicks,5);
buyer.click('troupe');buyer.click('inspectLight');
const quote=view(buyer.state().run.company).shop.wicks;
assert.ok(quote.max>1);
buyer.click('maxLight');
const paid=buyer.state().run.company;
assert.equal(paid.gear.wicks,5+quote.max);
assert.ok(Math.abs(paid.echoes-(6000-quote.bulk))<1);
assert.ok(buyer.get('rooms').hidden && !buyer.get('undoBuy').hidden);
assert.ok(buyer.get('ledger').dataset.delta);
const quick=await page(320,568,new Map([[buyer.key,JSON.stringify(market)],['fox:set:buying','quickBuy']]));
quick.click('begin');through(quick);quick.frame();quick.click('wicks');
assert.equal(quick.state().run.company.gear.wicks,6);
assert.equal(quick.state().run.company.purchases.wicks,6);
const opened=await page(320,568,buyer.store);
opened.click('begin');through(opened);
assert.equal(opened.state().run.company.gear.wicks,5+quote.max);
console.log('PASS short price, one-press purchase, bulk and reload');

// Follow the two advertised branches on independent copies of the same save.
const choose=async()=>{
  const state=structuredClone(raw);
  state.at=Date.now();
  state.run.kitchenClock=22000;
  const host=await page(1222,883,JSON.stringify(state));
  host.click('begin');through(host);host.frames(12);
  host.click('nell');
  assert.ok(!host.get('styleChoice').hidden,'visible divergence');
  return host;
};
const preferred=await choose();
const name=preferred.get('styleName').textContent;
const prior=preferred.state().run.company;
preferred.click('keepWay');
assert.ok(preferred.get('styleChoice').hidden);
const kept=preferred.state().run.company, student=kept.jobs[0].student;
assert.equal(student.flourishes.length,1);
const f=student.flourishes[0];
assert.ok(name.includes(W.favorite(f)) && preferred.get('sale').textContent.includes(W.favorite(f)));
assert.ok(view(kept).perSecond>view(prior).perSecond*1.029);
const exact=moon.replay(take).view(), swing=moon.replay(take,undefined,{motor:perform(student,take)}).view();
const at=swing.set.gusts[f.n-1].at;
for(const [i,offset] of f.offsets.entries())
  assert.ok(Math.abs(swing.copy.path[at+i][2]-(exact.copy.path[at+i][2]+offset))<.001);
assert.notEqual(practice(take,student).n,f.n);
assert.deepEqual(restore(kept).jobs[0].student.flourishes,[f]);
const malformed=structuredClone(kept);
malformed.jobs[0].student.flourishes[0].offsets[0]=999;
assert.equal(restore(malformed).completed,0);
const repeat=await page(w,h,preferred.store);
repeat.click('begin');through(repeat);repeat.frames(12);
assert.ok(repeat.get('styleChoice').hidden,'reload cannot repeat the offer');
const coach=await choose();
coach.click('stretch');
assert.ok(!coach.get('lessonMarks').hidden);
coach.event('down',611);coach.frames(91);
assert.equal(coach.get('line').textContent,W.practiseGust(f.n));
assert.equal(coach.state().run.company.jobs[0].student.flourishes,undefined);
console.log('PASS choice of same gust, exact signature, payment, save, cooldown and guided lesson');

// The first and second bow must each work from the visible ticket.
let curtain=structuredClone(market);
curtain.run.unlocked.push('forecast','encore');
curtain.run.kitchenClock=40000;
for(let n=1;n<=2;n++) {
  const company=curtain.run.company;
  // A second funded bow must first credit the receipts for the first.
  if(company.rebuild) step(company,90);
  company.encore.gross=3100;
  if(n===2){
    assert.ok(view(company).forecasts.encore.canReset);
    assert.equal(view(company).forecasts.encore.invited,false);
    company.encore.gross=30000;
    assert.ok(view(company).forecasts.encore.invited);
  }
  company.lifetime+=3100;
  company.echoes=100;
  curtain.at=Date.now();
  const theatre=await page(w,h,JSON.stringify(curtain));
  theatre.click('begin');through(theatre);theatre.frame();
  assert.ok(theatre.get('styleChoice').hidden,'no competing invitation when a promotion is ready');
  if(n===1) {
    theatre.click('troupe');theatre.frame();
    const visible=theatre.get('milestones').textContent;
    assert.ok(theatre.get('milestones').hidden && !visible.includes('◐'));
    assert.equal(theatre.get('roomName').textContent,W.locations);
    assert.equal(theatre.get('moon').children[1].textContent,W.stageNames[0]);
    theatre.click('dismiss');theatre.frame();
  }
  theatre.click('encore');through(theatre);theatre.frame();
  assert.equal(theatre.state().run.company.encores,n-1,'opening the ticket does not reset');
  assert.ok(!theatre.get('close').hidden && !theatre.get('reset').hidden);
  if(n===1){
    assert.ok(!theatre.get('trade').hidden && theatre.get('rates').hidden && !theatre.get('deal').hidden);
    assert.ok(theatre.get('orders').hidden);
    theatre.click('close');theatre.frame();
    assert.equal(theatre.state().run.company.encores,0);
    theatre.click('encore');through(theatre);theatre.frame();
  }
  const estimate=theatre.get('trade').getAttribute('aria-label');
  const recovery=+theatre.get('rates').dataset.recovery;
  assert.ok(theatre.get('rates').textContent.includes('about '+recovery+' s'),estimate);
  assert.equal(theatre.get('quote').textContent.includes(W.newBird),n===1);
  theatre.click('reset');through(theatre);theatre.frame();
  const scene=theatre.get('bravo');
  assert.ok(!scene.hidden && W.guests.some(who=>scene.textContent.includes(who)));
  curtain=theatre.state();
  const after=view(curtain.run.company);
  assert.equal(after.encores,n);
  assert.ok(estimate.includes(W.chartRate(after.perSecond)),estimate);
  theatre.frames(100);
  assert.doesNotMatch(scene.textContent,/times/);
  assert.match(scene.textContent,/applause/);
  theatre.frames(122);
  assert.ok(scene.hidden);
}
console.log('PASS two consecutive named bows with curtain, conversion and honest ticket');

// Compare the same elapsed time at the theatre with the worst possible
// finished retake. The existing recording and best must survive practice.
{
  const fixture=structuredClone(market);
  fixture.run.unlocked.push('retake','reels');
  fixture.at=Date.now();
  const trial=await page(414,725,JSON.stringify(fixture));
  trial.click('begin');through(trial);trial.frame();
  trial.click('retake');through(trial);
  const before=trial.state().run.company;
  trial.event('down',207);
  for(let i=0;i<3200 && trial.get('card').hidden;i++){trial.frame();through(trial);}
  const after=trial.state().run;
  assert.ok(!trial.get('card').hidden && trial.get('loop').hidden && trial.get('practise').hidden);
  assert.ok(!trial.get('payout').hidden);
  assert.equal(after.change.liveEchoes,0,'holding still cannot earn telling pay');
  assert.equal(trial.get('payout').textContent,'+0 echoes');
  assert.ok(!trial.get('advice').hidden && trial.get('advice').textContent);
  step(before,after.company.work-before.work);
  assert.ok(Math.abs(after.company.lifetime-before.lifetime)<1e-6,'only helper earnings');
  const receipt=trial.get('payout').textContent,best=after.best.take;
  trial.click('go');trial.click('nell');trial.click('practise');
  assert.equal(trial.get('loop').dataset.drill,'yes');
  trial.event('down',210,trial.get('loop'),560);
  trial.frames(330);
  trial.event('up',210,trial.get('loop'),560);
  trial.click('stopLoop');trial.frame();
  assert.equal(trial.get('payout').textContent,receipt);
  assert.equal(trial.state().run.best.take,best);
  assert.equal(trial.state().run.company.jobs[0].attempts,after.company.jobs[0].attempts);
  trial.click('dismiss');trial.click('retake');through(trial);
  assert.ok(trial.get('loop').hidden && !trial.get('pauseTake').hidden);
  console.log('PASS motionless retake earns only helper pay, unscored practice repeats, receipt preserved, Retry');
}
