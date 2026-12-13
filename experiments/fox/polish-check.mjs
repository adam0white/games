import assert from 'node:assert/strict';
import {page,trace,through} from './harness.mjs';
import {act,create,view,restore,telling} from './sim.js';
import {offer} from './stall.js';
import {words as W} from './text.js';
import * as moon from './jobs/moon/rules.js';
import {radius} from './jobs/moon/theatre.js';
import {wind} from './jobs/moon/lesson.js';

const w=414,h=725,r=radius(w,h);
let p=await page(w,h,new Map([['fox:set:buying','previewFirst']]));
p.click('begin');
assert.equal(p.get('line').textContent,W.nanRule);
p.frames(480);
// Hit the bare cloth, then compare the two arrowheads on the canvas
// against the spoken correction, without calling the direction helper.
p.event('down',88);
p.frames(5);
for(const [offset,command,direction] of [[48,'Slide left',-1],[-48,'Slide right',1]]) {
  p.event('move',88+offset);
  const ops=trace(p.frame);
  assert.equal(p.get('line').textContent,command);
  const shaft=h*.37+1.94*r;
  const tips=ops.filter(([op,x,y])=>op==='lineTo' && Math.abs(y-shaft)<.01);
  assert.equal(tips.length,3);
  for(const [,x] of tips) assert.equal(Math.sign(x-w*.54),direction);
}
p.event('move',88);
p.frames(648);
for (const [n,ticks] of [[1,5],[2,329],[3,329],[3,89],[3,89]]) {
  p.frames(ticks);
  const ops=trace(p.frame);
  assert.ok(ops.some(([op,label])=>op==='fillText' && label===String(n)));
  assert.equal(p.get('line').textContent,W.count[n-1]);
  assert.ok(ops.some(([op,label])=>op==='fillText' && [W.left,W.right,W.slider].includes(label)));
  const marks=ops.filter(([op,t])=>op==='fillText' && /^[123]$/.test(t));
  assert.deepEqual(marks.map(m=>m[1]),['1','2','3']);
  assert.ok(marks.every(m=>m[2]>0 && m[2]<w && m[3]<h*.8));
  assert.ok(ops.some(([op,x,y,a,b])=>op==='fillRect' && !x && !y && a===w && b===h));
}
p.frames(7200);
assert.ok(p.get('card').hidden);
assert.match(p.get('line').textContent,/Now.*Let go/);
p.event('cancel',88);
const raw=p.state();
assert.equal(raw.scene.path.length,1471);
assert.ok(raw.scene.wait>7200);
p=await page(w,h,p.store);
p.click('begin');
p.event('down',207);
p.frames(30);
p.event('up',207);
p.frames(86);
assert.ok(!p.get('card').hidden && parseInt(p.get('verdict').textContent)>0);
p.click('go');
const second=moon.create({mode:'take',set:p.state().run.set,seed:12}).view().set;
assert.ok(second.draught);
p.event('down',207);p.frames(second.third+130);
assert.ok(!p.get('card').hidden);
assert.equal(p.get('kind').textContent,'You held on too long. Let go on the third knock.');
assert.ok(trace(p.frame).some(([op,label])=>op==='fillText' && label===W.knockLabel));
p.event('up',207);
// A third telling with very good control, abandoned just before the count.
p.click('go');
p.event('down',207);
const third=moon.create({mode:'take',set:{tale:3},seed:12}).view().set;
for(let i=1;i<third.first-1;i++){
  p.event('move',207-wind(third,i)*r);
  p.frame();
}
p.event('up',207); p.frames(160);
assert.equal(parseInt(p.get('verdict').textContent),0);
assert.equal(p.state().run.company.lifetime,0);
assert.ok(p.get('echo').hidden && p.get('slower').textContent==='Slower knocks');
p.click('slower');
assert.ok(!p.get('card').hidden && p.get('slower').hidden);
p.click('go');
assert.match(p.get('line').textContent,/slower knocks/i);
assert.equal(p.state().scene.pace,'gentler');
console.log('PASS correction arrows, numbered pulses, sustained hold, reload, missed snap, abandoned tale and slower replay');

// The same hand movement can earn a retelling. Follow the price tag.
// No scripted access to the wallet except for independent assertions.
const fourth=moon.create({mode:'take',set:{tale:4},pace:'gentler',seed:12}).view().set;
p.event('down',207);
for(let i=1;i<=fourth.third;i++) {
  p.event('move',207-wind(fourth,i)*r); p.frame();
}
p.event('up',207);p.frames(81);through(p);
assert.ok(!p.get('pocket').hidden && !p.get('wallet').hidden);
p.get('wallet').children[0].click();
assert.equal(p.get('discovery').textContent,W.coinHelp[0]);
const balance=p.state().run.company.echoes;
assert.ok(balance>0);
p.click('lightWick');
assert.equal(p.state().run.company.echoes,balance);
assert.ok(!p.get('quoteProp').hidden);
p.click('lightWick');
assert.equal(p.state().run.company.echoes,balance-5);
assert.equal(p.get('lightWick').dataset.level,'1');
assert.ok(p.get('shopNote').hidden);
assert.match(p.get('playerGain').textContent,/→/);
assert.ok(p.get('shopRows').dataset.bought);
assert.ok(p.get('sale').hidden);
assert.doesNotMatch(p.get('echo').textContent,/Screen|Light/);
p.click('shutShop');
assert.equal(p.get('echo').dataset.cost,'2');
p.click('go');
assert.ok(p.get('pocket').hidden);
p.get('wallet').children[0].click();
assert.ok(!p.get('discovery').hidden && p.get('discovery').textContent===W.coinHelp[0]);
assert.ok(p.get('pocket').hidden);
console.log('PASS first purchase, balance, feedback, light changes and counter explains echoes');

const s={...create(12),kitchen:true};
while(s.echoes<view(s).shop.wicks.price)telling(s);
assert.ok(act(s,{type:'buy',item:'wicks'}));
telling(s);
const original=view(s).shop.wicks.price;
const fund=amount=>act(s,{type:'fund',item:'wicks',amount});
for(const n of [0,-1,.5,2,Infinity,NaN]) assert.ok(!fund(n));
assert.ok(!fund(1));
assert.ok(!act(s,{type:'buy',item:'wicks'}));
assert.equal(s.echoes,1);
const old={...s,version:'0.10.0',paid:{wicks:1},echoes:0};
const refund=restore(old);
assert.equal(refund.echoes,1);
assert.equal(refund.lifetime,s.lifetime);
assert.deepEqual(restore(refund),refund);
assert.equal(restore({...old,paid:{wicks:original}}).lifetime,0);
while(s.echoes<original) telling(s);
assert.ok(act(s,{type:'buy',item:'wicks'}));
assert.equal(s.echoes,0);
assert.equal(view(s).shop.wicks.price,34);
s.gear.wicks=3;
const prior=restore({...s,version:'0.10.0',echoes:10,paid:{wicks:90}});
assert.equal(prior.echoes,100);
assert.equal(offer(view(prior),['wicks']).cost,206);
console.log('PASS reject instalments, refund old credit once, reject overdraft and invalid save');
