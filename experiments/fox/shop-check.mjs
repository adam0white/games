// Compare actual earnings before and after each alternative, holding work,
// learning, the audience and the banked streak fixed.
import assert from 'node:assert/strict';
import {act,restore,create,enrol,view,step,bowQuote,productionQuote} from './sim.js';

const items=['wicks','cloth','seats'];
const around=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);
function company(skill) {
  const s={...create(12),kitchen:true};
  assert.ok(act(s,{job:1,parts:[skill,skill,skill],style:[0]}));
  enrol(s.jobs[0]);
  act(s,{type:'reveal',job:1});
  return s;
}
const performance=s=>productionQuote(s,1,75,19,7,0).bonus;
const s=company(.92), rows=[];
s.lifetime=300;
let previous=1;
for(let i=1;i<=40;i++) {
  const v=view(s);
  let next;
  const row={purchase:i,price:v.shop.wicks.price};
  assert.ok(row.price>=previous && row.price<=2.5*previous);
  previous=row.price;
  for(const [k,item] of items.entries()) {
    const copy=structuredClone(s), {price,gain,liveGain}=v.shop[item];
    assert.equal(price,row.price);
    copy.echoes=price-1;
    assert.ok(!act(copy,{type:'buy',item}));
    assert.equal(copy.echoes,price-1);
    copy.echoes++;
    assert.ok(act(copy,{type:'buy',item}));
    assert.equal(copy.echoes,0);
    const rate=view(copy).perSecond/v.perSecond-1, live=performance(copy)/performance(s)-1;
    around(rate,gain);around(live,liveGain);
    assert.ok(rate>=.08-1e-8 && live>=.08-1e-8);
    row[['Light','Screen','Seats'][k]]=[rate,live].map(x=>'+'+Math.round(100*x)+'%').join(' / ');
    if(k===(i-1)%3) next=copy;
  }
  Object.assign(s,next);
  rows.push(row);
}
console.log('First 40 purchases · helper / live');
console.table(rows);
console.log('PASS price continuity, exact per-prop effects and whole purchases');

// Replay six consecutive bows without going on tour. Buy at the end
// of each performance, including immediately before committing to a bow.
const bows=[];
for(const [hand,skill,work] of [['Newcomer',.64,11],['Strong',.92,19]]) {
  const c=company(skill);
  for(let n=1;n<=6;n++) {
    let shows=0;
    while(!view(c).forecasts.encore.canReset) {
      assert.ok(++shows<=10);
      step(c,75);
      assert.ok(act(c,{job:1,seconds:75,banked:work,streak:5}));
      for(const item of items) if(view(c).shop[item].max) assert.ok(act(c,{type:'buy',item}));
    }
    const original=structuredClone(c), quote=bowQuote(c);
    assert.deepEqual(c,original);
    assert.equal(quote.bird,n===1);
    assert.ok(act(c,{type:'encore'}));
    around(view(c).perSecond,quote.after);
    around(view(c).multipliers.applause,quote.applause);
    const test=structuredClone(c);
    let seconds=0;
    while(view(test).perSecond<quote.before && seconds<180) {step(test,1);seconds++;}
    assert.equal(seconds,quote.seconds);
    assert.ok(seconds<(n===1?90:180));
    step(test,120-seconds);
    assert.ok(view(test).perSecond>=quote.before*1.09);
    bows.push({hand,bow:n,before:quote.before.toFixed(2),after:quote.after.toFixed(2),seconds});
  }
}
console.table(bows);
console.log('PASS six bow promises and two-minute lead per hand');

// A fast tour can move bows two through six into the first school.
for(const skill of [.64,.92]) {
  const c=company(skill);
  for (const [job,type] of [[1,'encore'],[2,'tour'],[3,'school']]) {
    if (job>1) {
      assert.ok(act(c,{job,parts:[skill,skill,skill],style:[0]}));
      enrol(c.jobs[job-1]);act(c,{type:'reveal',job});
    }
    step(c,view(c).forecasts[type].next.seconds+1);
    assert.ok(act(c,{type}));
  }
  assert.ok(c.schools && c.classRig);
  for (let n=2;n<=6;n++) {
    step(c,view(c).forecasts.encore.next.seconds+1);
    assert.ok(act(c,{type:'buy',item:'cloth',count:'max'}));
    const q=bowQuote(c);
    assert.ok(q.after>q.before*1.09 && q.seconds===0);
    assert.ok(act(c,{type:'encore'}));
    around(view(c).perSecond,q.after);
    assert.equal(restore(c).ovation,c.ovation);
  }
}
console.log('PASS bows two through six after an early school');
