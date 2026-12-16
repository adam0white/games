import './test-roster.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {performance} from 'node:perf_hooks';
import {page,through,watch,watchPress,tree} from './harness.mjs';
import {readPage} from './attention.mjs';
import {saves} from './agent-saves.js';
import {unpack} from './traces.js';
import * as g from './sim.js';
import {words as W} from './text.js';
import {itinerary} from './navigation.js';
import {perform} from './access-bots.mjs';

const props=['wicks','cloth','seats'];
const drawers=['curtain','stars','library'];
const layers=['encore','tour','school'];
function sample(id='night'){
  const d=unpack(structuredClone(saves[id]));
  d.run.company=g.restore(d.run.company);
  d.run.after=[];
  return d;
}
async function load(d){
  const p=await page(390,844,JSON.stringify({...d,at:Date.now()}),'',false,false);
  through(p);
  return p;
}
const company=p=>p.state().run.company;
const mark=(p,id)=>p.get('marks').children.find(el=>el.dataset.action==='page-'+id);
test('stage saves render every stop, drawer, picker, settings and their hints',async()=>{
  const check=value=>assert.doesNotMatch(String(value),/\bundefined\b/);
  assert.throws(()=>check('Bow in undefined s'));
  const inspect=(get,labels)=>{
    for(const text of labels)check(text);
    readPage(get,labels,el=>{
      for(const value of [el.textContent,...Object.values(el.dataset),...Object.values(el.attributes??{})])check(value);
    });
  };
  watch(inspect);watchPress(inspect);
  try{
    for(const id in saves){
      const p=await page(320,568,null,'?labRunSource=agent&labStage='+id);
      through(p);
      for(const stop of itinerary(company(p))){
        p.goPage(stop);p.frame();
        if(stop==='parts'){p.press('partTitle');p.frame();p.press('partTitle');}
      }
      for(const key of drawers)if(!p.get(key).hidden){p.press(key);p.frame();p.press('close');}
      p.press('settings');p.frame();p.press('back');
      const show=await page(390,844,null,'?labRunSource=agent&labAssist=1&labStage='+id);
      through(show);show.goPage('stage');show.press('playNext');through(show);show.frame();
      perform(show,1,'assist');show.frames(12);
      assert.ok(!show.get('card').hidden);
      const d=sample(id),s=d.run.company;
      for(let t=0;t<7200&&!g.view(s).forecasts.encore.canReset;t+=60)g.managedStep(s,60);
      assert.ok(g.view(s).forecasts.encore.canReset,id);
      const receipt=await load(d);
      receipt.press('curtain');receipt.hold('reset');receipt.frame();
      assert.ok(receipt.get('returnChart').open);
    }
  }finally{watch(null);watchPress(null);}
});
for(const id in saves)test(id+' recovery uses only the current company, no shows',async()=>{
  const d=sample(id),start=d.run.company;
  for(let t=0;t<7200&&!layers.some(k=>g.view(start).forecasts[k].canReset);t+=60)g.managedStep(start,60);
  const p=await load(d);
  p.press('curtain');
  let checked=0;
  for(const k of layers){
    const s=company(p),before=g.rate(s),q=g.resetQuote(s,k),a=g.advice(s).quotes[k];
    if(!q)continue;
    checked++;
    const label=p.get('rates'+(k==='encore'?'':k));
    assert.equal(label.dataset.recovery,String(q.rebuildSeconds??''));
    assert.equal(a.rebuildSeconds,q.rebuildSeconds);
    assert.ok(!('play' in q || 'wait' in q));
    assert.ok(W.frame.rebuildWait(a.rebuildSeconds).includes(W.recovery(q.rebuildSeconds)));
    assert.ok(label.textContent.endsWith(W.recovery(q.rebuildSeconds)));
    assert.ok(g.act(s,{type:k,specialty:s.focus}));
    let t=0;
    while(g.rate(s)<=before && t<7200){g.step(s,1);t++;}
    if(q.rebuildSeconds==null)assert.ok(t===7200 && g.rate(s)<=before);
    else assert.ok(Math.abs(t-q.rebuildSeconds)<=q.rebuildSeconds*.25,id+' '+k+' '+t+' vs '+q.rebuildSeconds);
  }
  assert.ok(checked>0,id);
});
test('Manager, Curtain and advice show the same delayed Bow',async()=>{
  const d=sample(),s=d.run.company;
  Object.assign(s,{encores:30,applause:2,bookings:0,ovation:1.8,
    gear:{wicks:12,seats:12,cloth:12},auto:{encore:true,wicks:true,cloth:true,seats:true}});
  delete s.rebuild;delete s.encore.minimum;
  s.encore.age=1;s.tour.gross=s.encore.gross=0;
  s.encore.gross=g.view(s).forecasts.encore.next.amount*169;
  assert.ok(g.act(s,{type:'order',target:'encore',when:'peak'}));
  const p=await load(d);
  p.goPage('manager');
  const q=g.advice(company(p)).quotes.encore;
  assert.equal(q.reason,'rebuild');
  const time=W.recovery(q.rebuildSeconds);
  assert.ok(tree(p.get,'rules')[0].label.includes(time),time);
  p.press('curtain');
  assert.ok(p.get('rates').textContent.endsWith(time));
});
// The shipped Night checkpoint is the start of a new class. Reconstruct
// the later stocked theatre from the playtest balances and Seats stack.
function night(){
  const d=sample(),s=d.run.company;
  Object.assign(s,{gear:{wicks:11,cloth:10,seats:10},applause:9,bookings:15,venue:'square',
    ovation:5.49,echoes:673e6,places:{wicks:0,cloth:0,seats:15}});
  d.run.assignments=Array(15).fill('seats');
  // One scored show, no signed take. The debut no longer takes priority.
  s.jobs[8].showBest=85;
  for(const k of layers)Object.assign(s[k],{age:15000,gross:673e6});
  return d;
}
test('Night passes 120K in five minutes following only the goal',async()=>{
  const p=await load(night()),start=company(p),actions=[];
  assert.equal(W.number(g.rate(start)),'49.2K');
  for(let i=0;i<3;i++){
    const before=company(p),goal=p.get('climb');
    assert.match(goal.textContent,/\+[\d.,]+K a second/);
    const [top]=g.gains(before,true,true);
    assert.equal(goal.dataset.to,top.to);
    assert.equal(mark(p,top.page).dataset.pays,'yes');
    assert.equal(goal.textContent,W.frame.gainGoal(top)+W.frame.more);
    actions.push(goal.dataset.to);
    if(p.get('returnChart').open){
      const next=p.get('summaryBody').children.at(-1);
      assert.equal(next.textContent+W.frame.more,goal.textContent);next.click();
    }else p.press('climb');
    const change=g.rate(company(p))-g.rate(before);
    assert.ok(change>0 && Math.abs(change-top.gain)<.01,[change,top.gain]);
  }
  assert.deepEqual(actions,['openAll','buyAll','placeBest']);
  const end=company(p);
  assert.ok(g.rate(end)>120000 && end.work-start.work<=300);
  console.log('Night',g.rate(start),g.rate(end),actions);
  assert.deepEqual(end.places,g.bestPlaces(end));
  p.press('undoBuy');
  assert.deepEqual(company(p).places,start.places);
  assert.deepEqual(p.state().run.assignments,Array(15).fill('seats'));
});

test('a lesson or debut beats a large purchase until a scored full show',async()=>{
  const d=night();
  delete d.run.company.jobs[8].showBest;
  const p=await load(d);
  p.goPage('parts');p.press('partTitle');p.get('rigs').children[8].children[0].click();p.idle();
  assert.equal(p.get('climb').dataset.to,'lesson');
  p.goPage('stage');
  assert.equal(p.get('climb').dataset.to,'show');
  const q=await load(night());
  q.goPage('parts');q.press('partTitle');q.get('rigs').children[8].children[0].click();q.idle();
  assert.equal(q.get('climb').dataset.to,'openAll');
  assert.ok(!q.get('actions').hidden);
  q.goPage('stage');assert.equal(q.get('climb').dataset.to,'openAll');
});
test('Auto follows the next useful Bow between the floor and the two-hour fallback',()=>{
  const s=sample().run.company;
  Object.assign(s,{applause:0,bookings:0,orders:{},auto:{seats:true},echoes:1e9});
  delete s.ovation;delete s.rebuild;
  s.encore.gross=0;s.encore.age=5000;
  for(const [seconds,limit] of [[300,600],[900,900],[9000,7200]]){
    s.encore.minimum=g.rate(s)*seconds;
    const h=g.resetHorizon(s);
    assert.equal(h.target,seconds>7200?undefined:'encore');
    assert.ok(Math.abs(h.limit-limit)<1e-7,JSON.stringify(h));
  }
  // Find the same single level on either side of a recommended Bow.
  for(let i=0;i<24;i++){
    s.gear.seats=i;
    const q=g.purchaseQuote(s,'seats'),pay=q.cost/q.rows[0].delta;
    if(!(pay>600 && pay<6800))continue;
    s.encore.minimum=g.rate(s)*360;
    assert.equal(g.buyProps(s),false);
    assert.equal(W.frame.saving(g.autoHold(s),true),'Saving for the Bow in about 6 min');
    g.offline(s,20);
    assert.equal(s.gear.seats,i);
    s.encore.minimum=s.encore.gross+g.rate(s)*(pay+100);
    const live=structuredClone(s);
    assert.ok(g.buyProps(live));
    g.offline(s,20);
    assert.ok(s.gear.seats>i);
    return;
  }
  assert.fail('no intermediate payback');
});
test('Auto buys out of 673M when payback exceeds ten minutes but no reset helps',()=>{
  const s=night().run.company;
  s.auto={wicks:true,cloth:true,seats:true};
  for(const item of props){const q=g.purchaseQuote(s,item);assert.ok(q.cost/q.rows[0].delta>600);}
  assert.equal(g.advice(s).best,undefined);
  assert.ok(g.buyProps(s));
});
for(const hours of [15,24])test(hours+'h away spends from the balance within 200 ms',()=>{
  const s=night().run.company;
  s.auto={wicks:true,cloth:true,seats:true};s.autoTier=3;s.echoes=26e6;
  const bought=[],t=performance.now();
  g.offline(s,hours*3600,k=>bought.push(k));
  const ms=performance.now()-t;
  assert.ok(bought.length>0);
  assert.ok(ms<200,ms+' ms');
  console.log(hours+'h',bought,ms+' ms');
});

test('24-hour Night watch with all prop buyers and both repeats',()=>{
  const s=sample().run.company;
  s.watchLights=10;s.echoes=26e6;s.autoTier=3;
  s.auto={wicks:true,cloth:true,seats:true,encore:true,tour:true};
  for(const target of ['encore','tour'])assert.ok(g.act(s,{type:'order',target,when:'peak'}));
  const live=structuredClone(s),orders=[],purchases=[],start=performance.now();
  const events=(journal,state)=>[k=>journal.push([k,Math.round(state.work)]),(_,k)=>journal.push([k,Math.round(state.work)])];
  g.offline(s,86400,...events(orders,s));
  const elapsed=performance.now()-start;
  console.log('Night with 24h coverage',elapsed,'ms,',orders.length,'actions');
  assert.ok(orders.some(([k])=>k==='encore')&&orders.some(([k])=>k==='tour'));
  assert.ok(elapsed<200,elapsed+' ms');
  const clock={};
  for(let t=0;t<86400;t++)g.offline(live,1,...events(purchases,live),undefined,1,clock);
  assert.deepEqual(orders,purchases);
  assert.ok(Math.abs(g.rate(s)/g.rate(live)-1)<1e-8);
});
