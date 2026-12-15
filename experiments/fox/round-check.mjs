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
const q=await page(w,h,JSON.stringify({...raw,run:{...raw.run,lastStyle:0,kitchenClock:1,guidedShow:true}}));
assert.ok(q.get('since').hidden && q.get('title').hidden && !q.get('house').hidden && q.get('since').textContent==='');
q.click('begin');q.frame();through(q);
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
const reload=await page(w,h,q.leave());
reload.click('begin');through(reload);reload.frame();
const continued=reload.state();
assert.equal(continued.run.screen,'play');
assert.equal(continued.run.mode,'production');
assert.equal(continued.scene.attempts,show.view().attempted);
assert.equal(continued.run.company.personal,leaving.personal);
const again=await page(w,h,reload.leave());
again.click('begin');through(again);
assert.equal(again.state().run.company.personal,leaving.personal);
assert.equal(again.state().scene.attempts,continued.scene.attempts);
console.log('PASS shows resume twice without an early payout');

// Exercise the actual shop control and its receipt across the save boundary.
const market=structuredClone(raw);
market.run.company.gear.wicks=market.run.company.gear.cloth=3;
for(let i=0;i<100;i++) telling(market.run.company);
market.run.counted=19;market.run.buys=3;
market.run.unlocked.push('bought','cloth','flow','sharp','wide');
market.at=Date.now();
const store=await page(320,568,JSON.stringify(market));
store.click('begin');through(store);store.frame();
assert.equal(store.get('wicks').dataset.cost,'206');

assert.equal(store.get('wickPrice').textContent,'206');
assert.match(store.get('effect0').textContent,/a show pays .* → /);
const short=store.state().run.company;
store.get('wicks').click();
assert.equal(store.state().run.company.echoes,short.echoes);
assert.equal(store.state().run.company.gear.wicks,3);
market.run.company.gear.wicks=5;
market.run.company.echoes=6000;
market.run.company.lifetime=6500;
const buyer=await page(320,568,JSON.stringify(market));
buyer.click('begin');through(buyer);buyer.frame();

assert.equal(buyer.state().run.company.gear.wicks,5);
const quote=view(buyer.state().run.company).shop.wicks;
assert.ok(quote.max>1);
buyer.click('wicks');
const paid=buyer.state().run.company;
assert.equal(paid.gear.wicks,6);
assert.ok(Math.abs(paid.echoes-(6000-quote.price))<1);
assert.ok(!buyer.get('undoBuy').hidden);
buyer.leave();
const quick=await page(320,568,new Map([[buyer.key,JSON.stringify(market)],['fox:set:buying','quickBuy']]));
quick.click('begin');through(quick);quick.frame();quick.click('wicks');
assert.equal(quick.state().run.company.gear.wicks,6);
assert.equal(quick.state().run.company.purchases.wicks,6);
const opened=await page(320,568,buyer.store);
opened.click('begin');through(opened);
assert.equal(opened.state().run.company.gear.wicks,6);
console.log('PASS short price, one-press purchase, reload');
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
    assert.equal(view(company).forecasts.encore.now.gain,1);
    company.encore.gross=30000;
    assert.ok(view(company).forecasts.encore.now.gain>1);
  }
  company.lifetime+=3100;
  company.echoes=100;
  curtain.at=Date.now();
  const theatre=await page(w,h,JSON.stringify(curtain));
  theatre.click('begin');through(theatre);theatre.frame();
  theatre.click('encore');through(theatre);theatre.frame();
  assert.equal(theatre.state().run.company.encores,n-1,'opening the ticket does not reset');
  assert.ok(!theatre.get('close').hidden && !theatre.get('reset').hidden);

  theatre.click('close');
  assert.equal(theatre.state().run.company.encores,n-1);
  theatre.click('encore');
  assert.equal(theatre.get('rates').hidden,false);
  theatre.hold('reset');
  through(theatre);
  curtain=theatre.state();
  assert.equal(curtain.run.company.encores,n);
}
console.log('PASS two consecutive bows through Curtain');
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
  for(let i=0;i<3200 && trial.get('card').hidden;i++){if(trial.get('stage').dataset.wait)trial.event('down',207);
    trial.frame();through(trial);
  }
  const after=trial.state().run;
  assert.ok(!trial.get('card').hidden && trial.get('loop').hidden && trial.get('practise').hidden);
  assert.ok(!trial.get('payout').hidden);
  assert.equal(after.change.liveEchoes,0,'holding still cannot earn telling pay');
  assert.equal(trial.get('payout').textContent,'+0 echoes');
  assert.ok(!trial.get('advice').hidden && trial.get('advice').textContent);
  step(before,after.company.work-before.work);
  assert.ok(Math.abs(after.company.lifetime-before.lifetime)<1e-6,'only helper earnings');
  const receipt=trial.get('payout').textContent,best=after.best.take;

  trial.click('retry');through(trial);
  assert.equal(trial.state().run.best.take,best);
  assert.equal(trial.state().run.company.jobs[0].attempts,after.company.jobs[0].attempts);
  assert.ok(!trial.get('pauseTake').hidden);
  console.log('PASS motionless retake earns only helper pay, recording preserved on Retry');
}
