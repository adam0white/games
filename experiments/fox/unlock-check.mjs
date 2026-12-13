import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cards, incidental, remembered, visitors } from './unlock.js';
import { words as W } from './text.js';
import { page, trace } from './harness.mjs';
import { album, sheet } from './paper.js';
import { windowFaces } from './kitchen.js';
import { VERSION } from './sim.js';

const criteria = readFileSync(new URL('NOTES.md',import.meta.url),'utf8');
const rows = [...criteria.matchAll(/^\| ([\w]+) \| (small|medium|large) \| ([^|]+) \|/gm)];
assert.equal(rows.length,100);
assert.deepEqual(rows.map(m=>m[1]).sort(),Object.keys(cards).sort());
let p=await page(320,568,new Map([['fox:set:motion','reduced']]));
assert.equal(p.get('stage').dataset.movement,'reduced');
assert.equal(p.get('version').textContent,'v'+VERSION);
assert.ok(!p.get('theatre').inert && !p.get('title').hidden && !p.get('begin').hidden);
assert.ok(p.get('paper').hidden && !p.get('settings').hidden);
const stage=p.get('stage');
for(const id of ['go','retry','spot','trick','open','threadButton','connection']) p.get(id).click();
p.event('down',160); p.frames(120); p.event('up',160);
assert.equal(stage.dataset.scene,'title');
assert.equal(stage.dataset.met,'moon');
p.click('settings');
assert.ok(p.get('sheet').open && p.get('book').hidden);
assert.deepEqual(p.get('choices').children.map(row=>row.dataset.setting),
  ['look','motion','sound','pace']);
for(const row of p.get('choices').children){
  const buttons=row.children.filter(c=>c.tag==='button');
  assert.equal(buttons.filter(b=>b.getAttribute('aria-pressed')==='true').length,1,row.dataset.setting);
  if(row.dataset.setting==='look')assert.equal(buttons.length,3);
}
p.click('advanced');
assert.deepEqual(p.get('choices').children.map(row=>row.dataset.setting),['handed','haptics','narration','explanations','buying','layout']);
const setting=id=>p.get('choices').children.find(row=>row.dataset.setting===id);
assert.equal(setting('layout').children[2].getAttribute('aria-pressed'),'true');
setting('layout').children[3].click();
assert.equal(p.store.get('fox:set:layout'),'classic');
setting('layout').children[2].click();
assert.equal(p.store.get('fox:set:layout'),'rooms');
const explanations=setting('explanations');
assert.equal(explanations.children[2].getAttribute('aria-pressed'),'true');
explanations.children[3].click();
assert.equal(p.store.get('fox:set:explanations'),'fullCards');
setting('explanations').children[2].click();
p.click('history');
assert.deepEqual(p.get('bookPages').children.map(el=>el.dataset.page),['moon']);
assert.equal(p.get('options').textContent,W.album);
p.click('back');p.click('back');
window.fire('keydown',{key:'Enter',preventDefault(){}});
const played=p.state();
assert.ok(!played.run.fold && p.get('paper').hidden);
assert.deepEqual(played.run.unlocked,['moon','settings','still','telling']);
for (const [w,h] of [[390,844],[1222,883],[414,725]]) {
  p=await page(w,h,p.store);
  assert.ok(!p.get('begin').hidden && p.get('paper').hidden);
  p.click('begin');
  assert.ok(p.get('paper').hidden);
}
p.click('settings');p.click('history');
assert.deepEqual(p.get('bookPages').children.map(el=>el.dataset.page),['moon']);

// Simulate a departure after turning a visitor over, before greeting them.
const saved=structuredClone(played);
Object.assign(saved.run,{watchers:1,rest:4,fold:{id:'face1',phase:'use',ticket:'',reason:'ready'}});
saved.run.unlocked.push('face1');
p=await page(390,844,JSON.stringify(saved));
p.click('begin');
assert.ok(p.get('unfold').hidden && !p.get('spot').hidden && !p.get('guideHand').hidden);
const before=p.state();
p.frame(); p.frames(115); assert.ok(p.get('skipSpot').hidden);
p.frames(8); assert.ok(!p.get('skipSpot').hidden);
p.frames(357);
assert.deepEqual(p.state().scene,before.scene);
assert.equal(p.get('spot').getAttribute('aria-label'),W.greet('Listener Red Cap'));
window.fire('keydown',{key:' ',preventDefault(){}});
assert.ok(p.get('paper').hidden && !p.state().run.fold);
assert.equal(p.state().run.unlocked.filter(id=>id==='face1').length,1);
p=await page(390,844,JSON.stringify(saved));
p.click('begin');p.frame();p.frames(125);p.click('skipSpot');
assert.ok(p.get('paper').hidden && !p.state().run.fold);
const broken=structuredClone(saved);
broken.run.fold.phase='read';
p=await page(320,568,JSON.stringify(broken));
assert.equal(p.get('stage').dataset.scene,'title');
assert.ok(p.get('paper').hidden && !p.get('begin').hidden);
const old=structuredClone(played);
delete old.run.book;delete old.run.rest;delete old.run.fold;
old.run.watchers=3; old.run.unlocked=[]; old.run.company.version='0.7.0';
p=await page(320,568,JSON.stringify(old));
p.click('begin');
assert.ok(p.get('paper').hidden && p.state().run.unlocked.includes('still'));
assert.equal(visitors(p.state().run),3);
assert.equal(incidental({watchers:12,unlocked:[],counted:3}),'longWick');
console.log('PASS keyboard, blocked controls, reduced motion, read/use restore, duplicate rejection, 0.7 and ordered book');

for (const [,id,weight,title] of rows) {
  const card=cards[id];
  assert.equal(card.weight,weight,id);
  assert.equal(card.name,title,id);
  assert.ok(card.name.trim() && (id==='windows'?card.name===W.ride:card.name.length<=22),id);
  const fields=weight==='small'?{line:46}:{cause:34,what:46,why:46};
  assert.deepEqual(Object.keys(card).sort(),['name','weight',...Object.keys(fields)].sort());
  for(const [key,limit] of Object.entries(fields)) {
    assert.ok(card[key].trim() && card[key].length<=limit && !/[\r\n]/.test(card[key]),id+' '+key);
    if(key==='what'||key==='why') assert.match(card[key],/^[^.!?]+[.!?]$/);
  }
  sheet(p.get,id,'full');
  assert.equal(p.get('unfold').dataset.weight,weight);
  assert.equal(p.get('prize').textContent,title);
  assert.equal(p.get('what').textContent,card.line??card.what);
  assert.equal(p.get('cause').textContent,card.cause??'');
  assert.equal(p.get('why').textContent,card.why??'');
}
const ids=rows.map(m=>m[1]).reverse();
album(p.get('bookPages'),remembered({unlocked:['bought',...ids]}));
assert.deepEqual(p.get('bookPages').children.map(el=>el.dataset.page),ids);
const c=p.get('vignette').getContext('2d');
const run={watchers:12,counted:0,unlocked:[],company:{encores:1}};
const portraits=new Set();
for(let i=1;i<=8;i++) {
  const id='face'+i;
  assert.equal(incidental(run),id);
  assert.equal(visitors(run),i-1);
  run.unlocked.push(id);
  portraits.add(JSON.stringify(trace(()=>sheet(p.get,id,'reduced'))));
}
assert.equal(portraits.size,8);
assert.equal(new Set(W.guests).size,8);
assert.equal(incidental(run),'groups');
run.unlocked.push('groups');
assert.equal(visitors(run),12);
assert.equal(incidental(run),'crowd');
run.unlocked.push('crowd');
assert.equal(incidental(run),undefined);
for(const [w,h] of [[320,568],[390,844],[414,725],[1280,720],[1222,883]])
  assert.equal(trace(()=>windowFaces(c,w,h,visitors(run),null,true,true)).filter(([op])=>op==='fillRect').length,24);
console.log('PASS 100 weighted rows, text limits, all illustrations, eight named arrivals, groups and crowd');
