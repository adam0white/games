import assert from 'node:assert/strict';
import {act,create,enrol,telling,liveUnit,usualScore,tellingQuote,purchaseQuote,restore,step,view} from './sim.js';

import * as moon from './jobs/moon/rules.js';

const fresh=()=>({...create(12),kitchen:true});
const pay=(s,n)=>tellingQuote(s,{lesson:true,quality:n/100}).bonus;
function skill(quote){
  const s=fresh(), problems=[];
  for (const [a,b,k] of [[90,40,5/3],[90,15,5/2],[90,6,5]]) {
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
  assert.ok(pay(s,90)*3===5*pay(s,40) && pay(s,90)*2===5*pay(s,15));
  for(let n=1;n<=100;n++){
    const cash=pay(s,n);
    const rank=n<12?1:n<40?2:n<65?3:n<80?4:5;
    assert.equal(cash,rank*listeners*(2+level*3));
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

const kitchen=fresh();
for(const score of [35,40,60])telling(kitchen,score/100);
assert.equal(usualScore(kitchen),45);
assert.equal(kitchen.listeners,5);
const again=restore(structuredClone(kitchen));
assert.equal(usualScore(again),45);
for(const item of ['wicks','cloth','seats']){
  const q=purchaseQuote(again,item);
  assert.equal(q.rows[1].from,30);
  const bought=structuredClone(again);
  assert.ok(act(bought,{type:'buy',item}));
  assert.equal(q.rows[1].to,45);
  assert.equal(q.rows[1].to,telling(bought,.45).bonus);
}
assert.equal(telling(again,.05).bonus,10);
assert.equal(again.listeners,5);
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
for(const [banked,expected] of [[0,7],[5,7],[1,8],[18,9],[6,10],[6,11],[6,12],[6,12]]){
  const openingRate=liveUnit(tour);
  step(tour,60);
  assert.ok(act(tour,{type:'production',job:1,seconds:60,banked,streak:1,openingRate}));
  assert.equal(tour.listeners,expected);
}
console.log('PASS new listeners still arrive on tour, short banks accumulate, empty shows add none');
