import assert from 'node:assert/strict';
import {act,create,enrol,telling,liveUnit,liveReach,rate,practiceQuote,usualScore,tellingQuote,purchaseQuote,restore,step,view} from './sim.js';

import * as moon from './jobs/moon/rules.js';

const fresh=()=>({...create(12),kitchen:true});
const pay=(s,n)=>tellingQuote(s,{lesson:true,quality:n/100}).bonus;
function skill(quote){
  const s=fresh(), problems=[];
  for (const [a,b,k] of [[90,40,2],[90,15,5],[90,6,10]]) {
    const ratio=quote(s,a)/quote(s,b);
    if(ratio!==k)problems.push(a+'/'+b+' = '+ratio.toFixed(3)+' < '+k);
  }
  const first=quote(s,40), last=quote({...s,tales:4},40);
  if(first!==last)problems.push('same 40, count 0 vs 4 = '+first+' vs '+last);
  assert.deepEqual(problems,[]);
}
skill(pay);
assert.throws(()=>skill((s,n)=>pay(s,n)*[6,16,36,84,170][s.tales??0]),/same 40/);
for(let listeners=2;listeners<=12;listeners++)for(const level of [0,1,3,12]){
  const s={...fresh(),listeners,gear:{wicks:level,cloth:level,seats:level}};
  assert.equal(pay(s,0),0);
  assert.ok(pay(s,1)>0);
  assert.ok(pay(s,90)===2*pay(s,40) && pay(s,90)===5*pay(s,15) && pay(s,95)>pay(s,82));
  for(let n=1;n<=100;n++){
    const cash=pay(s,n);
    const rank=Math.min(10,Math.floor(n/10)+1);
    assert.equal(cash,rank*listeners*(1+level*3));
    assert.ok(Number.isInteger(cash) && cash>=pay(s,n-1));
    const other={...s,tales:5,liveShows:8};
    assert.equal(pay(other,n),cash);
    telling(other,n/100);
    assert.equal(other.echoes,cash);
  }
  act(s,{job:1,parts:[.8,.8,.8],style:[0]});enrol(s.jobs[0]);
  assert.equal(liveUnit({...s,tales:1,liveShows:0}),liveUnit({...s,tales:5,liveShows:8}));
}
console.log('PASS score 0–100 × 11 audiences × 4 prop levels, ratios, invariant count and rejected count mutation');

// With no reset or purchase, the only factor that can change between
// adjacent tells is audience. Exhaust each possible previous grade and
// every subsequent score at the joining thresholds and the caps.
for(const prefix of [[],[0,12],[29,70],[35,30,32],[30,45,65,85],[91,99,95,92,91]]){
  const state=fresh();
  for(const n of prefix)telling(state,n/100);
  for(let n=0;n<=100;n++){
    const next=structuredClone(state);
    const before=next.listeners??2;
    const earned=telling(next,n/100)?.bonus??0;
    assert.ok((next.listeners??2)>=before);
    if((next.tales??0)<3)assert.equal(next.listeners??2,2);
    for(let m=n;m<=100;m++)assert.ok(pay(next,m)>=earned);
  }
}
console.log('PASS adjacent scores across misses, first guest, growing and capped audiences');

const kitchen=fresh();
for(const score of [35,40,60])telling(kitchen,score/100);
assert.equal(usualScore(kitchen),45);
assert.equal(kitchen.listeners,3);
const again=restore(structuredClone(kitchen));
assert.equal(usualScore(again),45);
for(const item of ['wicks','cloth','seats']){
  const q=purchaseQuote(again,item);
  assert.equal(q.rows[1].from,15);
  const bought=structuredClone(again);
  bought.echoes=q.cost-1;
  assert.equal(act(bought,{type:'buy',item}),false);
  bought.echoes=q.cost;
  assert.ok(act(bought,{type:'buy',item}));
  assert.equal(bought.echoes,0);
  assert.equal(q.rows[1].to,30);
  assert.equal(q.rows[1].to,telling(bought,.45).bonus);
}
assert.equal(telling(again,.05).bonus,3);
assert.equal(again.listeners,3);
assert.equal(usualScore(again),35);
assert.equal(telling(again,0),undefined);
assert.equal(usualScore(again),35);
console.log('PASS last three scores, listener growth, reload, three exact previews and consolation');

const comparison=fresh();
assert.ok(telling(comparison,.33).bonus>telling(comparison,.05).bonus);

const trick=moon.create({mode:'trick',seed:12});
const first=trick.view().set.first;
assert.ok(first>0 && first<=600,'first knock later than ten seconds');
for(let i=0;i<1200 && !trick.done();i++)trick.step(moon.bots.careful(trick));
assert.equal(trick.result().band,3);
console.log('PASS first trick knock at',first/60,'s and a clean finish');

// A company can book its first tour before all twelve listeners arrive.
const tour=fresh();
for(let i=0;i<5;i++)telling(tour,.6);
for(const [job,type] of [[1,'encore'],[2,'tour']]){
  assert.ok(act(tour,{job,parts:[.78,.78,.78],style:[0]}));
  enrol(tour.jobs[job-1]);
  step(tour,9);
  tour[type].gross=view(tour).forecasts[type].next.amount+100;
  assert.ok(act(tour,{type}));
}
assert.equal(tour.listeners,7);
// The same Bird performance on two copies of a paid company. Observe the
// earned amount independently of the preview, including a changing rate.
const birdPay=(score,measured=false)=>{
  const s=structuredClone(tour),seconds=75;
  const initial=s.echoes;
  const idle=measured?step(s,seconds).echoes-initial:rate(s)*seconds;
  const prior=s.echoes;
  const action={type:'performance',job:2,mode:'take',seconds,quality:score/100};
  if(measured)action.idle=idle;
  const quote=practiceQuote(s,seconds,score/100,action.idle);
  const floor=Math.ceil(idle*(.5+score/100));
  assert.ok(act(s,action));
  const amount=Math.round(s.echoes-prior);
  assert.ok(amount>=floor && amount>=pay(s,score));
  assert.equal(amount,quote.bonus);
  return amount;
};
for(const measured of [false,true])assert.ok(birdPay(90,measured)>birdPay(60,measured));
console.log('PASS Bird 90 > 60 and both floors, projected and measured');
for(const [banked,expected] of [[0,7],[5,7],[1,8],[18,9],[6,10],[6,11],[6,12],[6,12]]){
  const openingRate=liveUnit(tour);
  step(tour,60);
  assert.ok(act(tour,{type:'production',job:1,seconds:60,banked,streak:1,openingRate}));
  assert.equal(tour.listeners,expected);
}
console.log('PASS new listeners still arrive on tour, short banks accumulate, empty shows add none');

// Keep work, elapsed time, score and purchases fixed. The reach multiplier
// changes only at the next curtain. After the cap, students can still learn.
{
  const s=fresh(), trace=[];
  for(let i=0;i<5;i++)telling(s,.75);
  for(const job of [1,2]){
    assert.ok(act(s,{job,parts:[.92,.92,.92],style:[0]}));
    enrol(s.jobs[job-1]);
    if(job===1){
      s.encore.gross=s.lifetime=3200;
      assert.ok(act(s,{type:'encore'}));
    }
  }
  for(const reach of [.84,.84,1.25,1.66,2.12,2.12]){
    const openingRate=liveUnit(s),level=s.jobs[1].rehearsal.level;
    assert.equal(liveReach(s),reach);
    const count=s.listeners;
    const fixed=liveUnit({...s,listeners:8});
    assert.ok(Math.abs(openingRate/fixed-reach/.84)<1e-9);
    step(s,56);
    const before=s.personal;
    assert.ok(act(s,{type:'production',job:2,seconds:56,banked:18,streak:1,openingRate}));
    const points=36*(1+.15*level),earned=s.personal-before;
    assert.ok(Math.abs(earned-openingRate*56*(4.45+2.65*points/(30+points)))<1e-6);
    trace.push({count,reach,level,earned:Math.round(earned)});
  }
  assert.deepEqual(trace.map(r=>r.count),[8,9,10,11,12,12]);
  assert.ok(trace.at(-1).earned>trace.at(-2).earned);
  console.log('PASS six Bird Shows at fixed work, no purchases');
  console.table(trace);
}
