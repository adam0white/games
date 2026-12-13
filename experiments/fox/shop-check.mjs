// Compare actual earnings before and after each alternative, holding work,
// learning, the audience and the banked streak fixed.
import assert from 'node:assert/strict';
import {act,pay,restore,create,enrol,view,step,bowQuote,productionQuote,purchaseQuote,rate} from './sim.js';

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
// Unit-price frontier. At a 30% live share the blended return must
// strictly beat both specialties, even with no record to multiply yet.
const returns=items.map(k=>purchaseQuote(s,k).rows.map(r=>r.gain));
for (const [share,winner] of [[0,0],[.30,1],[1,2]]) {
  const gain=returns.map(([p,l])=>p*(1-share)+l*share);
  assert.ok(gain.every((v,i)=>i===winner || v<gain[winner]));
}
const printed=structuredClone(s);
printed.jobs[0].rehearsal.record=55;
for (const [i,k] of items.entries()) {
  const diff=purchaseQuote(printed,k).rows[0].gain-returns[i][0];
  if(i===1) assert.ok(diff>.005); else around(diff,0);
}
const repeat=company(.8);
repeat.encore.gross=3000;
assert.ok(act(repeat,{type:'encore'}));
assert.ok(act(repeat,{job:2,parts:[.8,.8],style:[0]}));
assert.ok(act(repeat,{trick:1,band:3}));
const prize={type:'performance',mode:'trick',seconds:20,quality:.95,job:1};
assert.ok(act(repeat,prize) && repeat.echoes>0);
const earned=structuredClone(repeat);
assert.ok(!act(repeat,{trick:1,band:3}));
act(repeat,prize);
assert.deepEqual(repeat,earned);
assert.ok(rate(repeat)>0);
console.log('PASS three distinct winners, record premium, exhausted medal cannot pay twice');
const previous=[0,0,0];
for(let i=1;i<=40;i++) {
  const v=view(s);
  let next;
  const row={purchase:i};
  for(const [k,item] of items.entries()) {
    const copy=structuredClone(s), {price,gain,liveGain}=v.shop[item];
    const priceBefore=previous[k];
    assert.ok(price>=priceBefore && (s.gear[item]<=4 || price<=2.5*priceBefore));
    previous[k]=price;
    row[item]=price;
    copy.echoes=price-1;
    assert.ok(!act(copy,{type:'buy',item}));
    assert.equal(copy.echoes,price-1);
    copy.echoes++;
    assert.ok(act(copy,{type:'buy',item}));
    assert.equal(copy.echoes,0);
    for(const other of items) if(item!==other) assert.equal(view(copy).shop[other].price,v.shop[other].price);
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
    assert.ok(seconds>0 && seconds<90);
    assert.equal(seconds,n>=3 && quote.gain>1 ? 52 : [45,54,78,78,78,78][n-1]);
    around(quote.after,.72*quote.before);
    if (n===3) {
      const push=structuredClone(original);
      push.encore.gross=view(push).forecasts.encore.next.amount;
      const later=bowQuote(push);
      assert.ok(later.gain>quote.gain && later.applause>quote.applause);
      assert.ok(later.seconds<seconds && later.tourCost===0 && quote.tourCost>0);
      assert.equal(later.seconds,52);
      assert.equal(later.gain,2);
      around(original.tour.gross-c.tour.gross,Math.min(3500,original.tour.gross/4));
      const invitations=push.tour.gross;
      assert.ok(act(push,{type:'encore'}));
      assert.equal(push.tour.gross,invitations);
      step(push,51);
      assert.ok(view(push).perSecond<later.before);
      step(push,1);
      assert.ok(view(push).perSecond>=later.before*1.38-1e-8);
      const qualified=structuredClone(original);
      qualified.tour.gross=76000;
      assert.ok(act(qualified,{type:'encore'}));
      assert.equal(qualified.tour.gross,76000);
      const played=structuredClone(c);
      assert.ok(act(played,{job:1,seconds:20,banked:5,streak:5}));
      assert.ok(!played.rebuild);
    }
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
    assert.ok(q.after<q.before && q.seconds>0 && q.seconds<90);
    assert.ok(q.rebuilt>q.before*1.09);
    assert.ok(act(c,{type:'encore'}));
    around(view(c).perSecond,q.after);
    const resumed=restore(c);
    assert.deepEqual(resumed.rebuild,c.rebuild);
    assert.equal(resumed.ovation,c.ovation);
    step(resumed,q.seconds-1);
    assert.ok(view(resumed).perSecond<q.before);
    step(resumed,1);
    assert.ok(view(resumed).perSecond>=q.before);
    step(resumed,120-q.seconds);
    assert.ok(view(resumed).perSecond>q.before*1.09);
  }
}
console.log('PASS bows two through six after an early school');

// The older house has additive equipment plus the pupils on each prop.
const late=company(.72);
Object.assign(late,{schools:1,gear:{wicks:7,cloth:0,seats:0},places:{wicks:1,cloth:2,seats:2},echoes:1e6,lifetime:1e6});
for(const [i,item] of items.entries()){
  const other=structuredClone(late), quote=view(late).shop[item];
  assert.ok(act(other,{type:'buy',item}));
  around(view(other).perSecond/view(late).perSecond-1,quote.gain);
  for(const state of [late,other])assert.equal(pay(state,'take',29,.75),
    Math.max(8*2*(1+Object.values(state.gear).reduce((a,b)=>a+b,0)),Math.ceil(rate(state)*29*1.25)));
  around(pay(other,'production',29,.75)/pay(late,'production',29,.75)-1,quote.liveGain);
  assert.equal(Math.round(100*quote.gain),[6,27,39][i]);
}
console.log('PASS late prop rates versus paid take and passive earnings, +6%, +27%, +39%');
