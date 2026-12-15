import './test-roster.mjs';
// 0.44.3: lines that a blind playtest found false or missing.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {page,through,tree} from './harness.mjs';
import {perform} from './access-bots.mjs';
import {playtest} from './storage.js';
import {unpack} from './traces.js';
import {saves} from './agent-saves.js';
import * as g from './sim.js';

function sample(key='night'){
  const d=unpack(structuredClone(saves[key]));
  d.run.company=g.restore(d.run.company);
  d.run.after=[];
  return d;
}
async function open(d,at=Date.now(),search=''){
  const text=JSON.stringify({...d,at});
  const p=await page(390,844,search?new Map([[playtest(search).slot,text]]):text,search);
  through(p);
  return p;
}
const label=(p,id)=>tree(p.get,id)[0]?.label??'';
// A repeating Bow with one applause in the bank.
function repeating({funded,worth}){
  const d=sample(),s=d.run.company;
  s.auto.encore=true;s.orders={encore:{when:'peak',value:1}};
  s.applause=worth?0:20;s.encore.age=10000;
  s.encore.gross=worth?1e8:funded?g.view(s).forecasts.encore.requirement:0;
  return d;
}
test('a day away reads as paid minutes, up to the watch limit',async()=>{
  const d=sample(),limit=Math.floor(g.awayLimit(d.run.company)/60);
  const p=await open(d,Date.now()-(limit+600)*60000);
  const line=p.get('earlyReturn').textContent;
  assert.ok(line.startsWith('Paid for '+limit.toLocaleString('en')+' minutes away: +') || line.startsWith('Paid for '+limit+' minutes away: +'),line);
});
test('Curtain says how soon the old pay returns, Manager how soon every prop does',async()=>{
  const d=sample();d.run.company.encore.gross=1e8;
  const p=await open(d);p.press('curtain');
  assert.match(p.get('rates').textContent,/ a second, old pay back (in about \d+ min|in over 60 min|right away)$/);
  const {rungState}=await import('./frame.js'),s=structuredClone(p.state().run.company);
  const slow=k=>rungState(s,g.view(s),'encore',1,{best:undefined,quotes:{encore:{gain:1,before:1,sameProps:2,reason:'rebuild',rebuildSeconds:k}}});
  s.orders={encore:{when:'peak',value:1}};
  assert.match(slow(600).wait,/Allow about 10 min to buy every prop back/);
});
for(const from of ['stage','parts'])test('a part Show opened from '+from+' returns there, and the button says so',async()=>{
  const d=sample('tour'),h=d.run;
  h.unlocked=[...new Set([...h.unlocked,'production'])];
  Object.assign(h,{page:from,job:from==='stage'?1:2,partsJob:2});
  h.roles[2].guidedShow=true;
  const p=await open(d,Date.now(),'?labRunSource=agent&labAssist=1');
  p.goPage(from);
  if(from==='stage'){
    assert.equal(p.get('climb').dataset.to,'show',label(p,'climb'));
    p.press('climb');
  }else p.press('playNext');
  through(p);assert.equal(p.state().run.job,2);perform(p,2,'assist');
  const id=p.get('homeNow').hidden?'go':'homeNow';
  assert.equal(p.get(id).textContent,from==='stage'?'Back to the stage':'Back to Parts');
  p.press(id);through(p);
  assert.equal(p.get('house').dataset.page,from);
});
test('an automatic Bow leaves one passing line and no receipt',async()=>{
  const d=repeating({worth:true});d.run.page='stage';
  const p=await open(d),before=p.state().run.company.encores;
  p.goPage('stage');
  for(let i=0;i<900 && p.state().run.company.encores===before;i++)p.frame();
  const s=p.state().run;
  assert.equal(s.company.encores,before+1);
  assert.ok(!p.get('sale').hidden);
  assert.equal(p.get('sale').textContent.replace(' ›',''),'Auto · Bow · +'+s.autoLog[0].gain+' applause');
  assert.ok(!p.get('returnChart').open);
});
test('Manager states the pay test before the Bow is funded, and where a due Bow starts',async()=>{
  const read=async c=>{const p=await open(repeating(c));p.goPage('manager');p.frames(120);return label(p,'rules');};
  assert.match(await read({}),/Next automatic Bow at \+1 applause · now \+0 · also needs \+15% pay, unless it leads to School/);
  assert.match(await read({funded:true}),/Repeat waits for \+15% pay · now/);
  assert.match(await read({worth:true}),/Next automatic Bow at .* · starts when no sheet is open/);
});
test('a trick row quotes every star still open and the first Tour price',async()=>{
  const rows=async change=>{
    const d=sample('tour');change?.(d.run.company);
    const p=await open(d);p.press('stars');
    return tree(p.get,'tricks').filter(r=>p.get('tricks').children.includes(r.el)).map(r=>r.label);
  };
  const price=/Any medal lowers the first Tour’s price/;
  let [moon,bird]=await rows();
  assert.match(moon,/60 to 90 · up to \+6 stars/);assert.match(moon,price);assert.match(bird,price);
  [moon,bird]=await rows(s=>{s.bands[0]=2;s.tried=true;});
  assert.match(moon,/(?<!to )90 · \+3 stars/);assert.doesNotMatch(moon,price);assert.match(bird,price);
  // Bird alone fixes the price. A Moon medal can then change nothing.
  [moon]=await rows(s=>{s.bands[1]=1;});assert.doesNotMatch(moon,price);
  [moon,bird]=await rows(s=>{s.tours=1;});assert.doesNotMatch(moon+bird,price);
  // The claim itself, from the rules.
  const s=sample('bird').run.company,need=x=>g.view(x).forecasts.tour.requirement;
  const full=need(s);
  for(const i of [0,1]){const c=structuredClone(s);c.bands[i]=1;assert.ok(need(c)<full,String(i));}
});
test('the Book names its entries and keeps the best Show',async()=>{
  const d=sample(),j=d.run.company.jobs[0];
  j.showBest=100;for(const t of j.takes)t.parts=t.parts.map(()=>.99);
  const p=await open(d);p.press('library');
  const rows=tree(p.get,'archive').map(r=>r.label);
  assert.ok(rows.some(r=>r.startsWith('Stars Finish a first show')),'Stars');
  assert.ok(rows.some(r=>r.startsWith('Auto after a reset For 60 s')),'Auto');
  assert.ok(rows.some(r=>/^Moon.*\b100\b/.test(r)),rows.filter(r=>r.startsWith('Moon')).join());
});
test('a kept level with no props says so',async()=>{
  const d=sample();Object.assign(d.run.company,{gear:{wicks:0,cloth:4,seats:0},stars:20});
  const p=await open(d);p.press('stars');
  const keeps=tree(p.get,'wares').map(r=>r.el.dataset.keeps).filter(Boolean);
  assert.equal(keeps[0],'no Light levels to keep yet');
  assert.match(keeps[1],/^keeps \d of 4 Screen levels$/);
});
