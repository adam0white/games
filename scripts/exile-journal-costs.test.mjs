import assert from 'node:assert/strict';
import test from 'node:test';
import { createStory, journal, dialogue, choose } from '../experiments/exile/frontier/story/index.js';
import { entries, conversation } from '../experiments/exile/frontier/story/coat-scenes.js';
import { seaVisit, seaChoose, seaGoal, sailingLead } from '../experiments/exile/frontier/story/straits.js';
import { FULL_REVISION } from '../experiments/exile/frontier/simulation.js';
import { GOODS } from '../experiments/exile/frontier/progress.js';
const modes = ['hearth','road','winter','iron'];
const full = () => Object.fromEntries(Object.keys(GOODS).map(k=>[k,12]));
function fixture(difficulty='road', generation=2) {
  const s=createStory({seed:27,difficulty});
  s.opening='cart';
  s.generation=generation;
  if(generation>1)s.legacy={endings:{bread:'scales',river:'spans',crown:'reign'},rank:'trade',from:'Rowan'};
  const p={id:'p1',stats:{},story:s,bag:full(),coasts:[],visited:['camp'],straits:null};
  const w={version:FULL_REVISION,difficulty,day:3,tick:1,signals:[],seed:s.seed,built:{},players:{p1:p},market:{hill:{wool:5,rope:1}}};
  const c={day:w.day,stats:p.stats,bag:p.bag,built:w.built,difficulty};
  const row=id=>entries(w,p,c).find(q=>q.id===id);
  const read=id=>{const q=row(id);return conversation(w,p,q.npc,{...c,site:q.site},id).choices;};
  return {w,p,s,c,row,read};
}
function goods(text,bill) {
  for(const [key,n] of Object.entries(bill)){
    const name=key==='coin'&&n===1?'crown':GOODS[key].name.toLowerCase();
    assert.ok(text.includes(n+' '+name),text+' must show '+n+' '+name);
  }
}
test('Both leads to Ren name each ingredient and quantity even if the pack is empty',()=>{
  for(const difficulty of modes){
    const {s,c}=fixture(difficulty,1);
    Object.assign(s.decisions,{measure:'pot',alarm:'light'});
    c.bag={};
    for(const id of ['bread','river']){
      const line=journal(s,c).find(q=>q.id===id);
      assert.equal(line.npc,'ren');
      const options=dialogue(s,'ren',{...c,site:line.site},id).choices;
      assert.equal(options.length,3);
      for(const offer of options)goods(line.text,offer.cost);
      const third=options.find(q=>!Object.keys(q.cost).length);
      assert.ok(third.disabled);
      assert.doesNotMatch(line.text,/free/);
      const path=id==='bread'?{clinic:1}:{boat:1};
      const aided=journal(s,{...c,built:path}).find(q=>q.id===id);
      assert.match(aided.text,id==='bread'?/healer.*free/:/oil.*free/);
      assert.match(line.text,id==='bread'?/yarrow .* or 1 trout plus \d+ timber/:/trout or \d+ timber/);
    }
  }
});
test('The active successor charter quotes today’s alternatives, even with an empty pack',()=>{
  const variants=[{},{mill:'stones'},{mill:'pool'},{mill:'pool',hands:'shifts'},
    {mill:'pool',hands:'shifts',price:'late'},{mill:'pool',hands:'shifts',price:'late',grant:'seed'},
    {fleet:'high'},{fleet:'high',pass:'crew',safety:'clerk'},{fleet:'reed',pass:'cargo',safety:'crew'},
    {deeds:'law'},{deeds:'law',tenure:'lease'},{deeds:'law',tenure:'lease',appeal:'fire'}];
  for(const mode of modes)for(const expanded of [false,true])for(const path of variants){
    const {s,c}=fixture(mode);
    if(expanded) Object.assign(c.built,{forge:1,levee:1,tower:1,granary:1,house:1});
    s.decisions={...path};
    const state=JSON.stringify(s);
    for(const q of journal(s,{...c,bag:{}}).filter(q=>['bread','river','crown'].includes(q.id))){
      const options=dialogue(s,q.npc,{...c,site:q.site},q.id).choices.filter(o=>!o.disabled);
      const bills=options.map(o=>o.cost);
      const paid=bills.filter(b=>Object.keys(b).length);
      for(const cost of paid)goods(q.text,cost);
      assert.equal(/Optional/.test(q.text),!!paid.length && bills.length>paid.length,q.text);
      if(q.title==='The stone yard'&&expanded)assert.doesNotMatch(q.text,/iron/);
      if(path.grant&&q.id==='bread')assert.doesNotMatch(q.text,/barley/);
    }
    assert.equal(JSON.stringify(s),state);
  }
});
test('Each commission names the hire cost before and after acceptance and keeps delivery free',()=>{
  const items=['wood','stone','iron','coin','rope','grain','wool'];
  for(const mode of modes)for(const [i,k] of items.entries()){
    const {s,c}=fixture(mode,i+2),id=['bread','river','crown'][i%3],q=journal(s,c).find(j=>j.id===id);
    const here={...c,site:q.site};
    const commission=dialogue(s,q.npc,here,id).choices.find(o=>o.key==='commission');
    const expected={[k]:['winter','iron'].includes(mode)?2:1};
    goods(commission.detail,expected);
    assert.ok(choose(s,q.npc,commission.id,here).ok);
    const next=journal(s,c).find(j=>j.id===id);
    const choices=dialogue(s,next.npc,{...c,site:next.site},id).choices;
    assert.deepEqual(choices.find(o=>o.key==='hire').cost,expected);
    assert.deepEqual(choices.find(o=>o.key==='word').cost,{});
    assert.match(next.text,/free/);
    goods(next.text,expected);
  }
});
test('The heir’s private mill drawing only adds the option the post can accept',()=>{
  const {w,p,s,row,read}=fixture('winter',3);
  s.decisions.mill='pool';
  for(const note of ['words','figures']){
    s.notch={generation:2,site:'hill',note,practice:{day:1}};
    const {text}=row('bread');
    const offers=read('bread');
    assert.equal(offers.length,3);
    for(const offer of offers)goods(text,offer.cost);
  }
  s.notch.note='words';
  p.tradeSlip={key:'bread',amount:p.bag.bread,sold:0,to:'hill'};
  assert.doesNotMatch(row('bread').text,/flatbread/);
  delete p.tradeSlip;
  w.deceased=['oda'];
  assert.doesNotMatch(row('bread').text,/flatbread/);
});
test('Thirteen Keys follows the actual free works, heard offers and deadline',()=>{
  for(const [plan,paid,field] of [['farm',[],'field'],['farm',['field'],'forge'],['quay',['berth'],'granary'],
      ['both',['field','berth'],'bridge'],['both',['field','berth'],'oars'],['quay',[],null]]){
    const {w,p,row,read}=fixture('road',1);
    const m={plan,heard:0,vote:null};
    w.treaty={start:w.day-1,jobs:{},members:{[p.id]:m},gale:0};
    if(field)w.treaty.jobs.table={method:'bread'};
    for(const job of paid)w.treaty.jobs[job]={method:'rope'};
    const q=row('treaty');
    for(const offer of read('treaty'))goods(q.text,offer.cost);
    assert.doesNotMatch(q.text,/free/);
    if(field){
      if(field==='oars') m.heard=3; else w.built[field]=1;
      const offer=read('treaty').find(o=>o.key===field);
      assert.equal(offer.disabled,'');
      assert.deepEqual(offer.cost,{});
      assert.match(row('treaty').text,/free/);
    }
    w.day+=2;
    assert.match(row('treaty').text,/before dawn/);
  }
});
test('A late assembly case shows how to retain support only at an open post',()=>{
  for(const d of modes){
    const {s,p,w,row,read}=fixture(d,1);
    s.endings.bread='commons';
    s.pledge={key:'commons',goods:{fish:2},work:0,budget:4};
    p.stats.harvest=5;
    const price=read('assembly').find(o=>o.key==='repair').cost;
    goods(row('assembly').text,price);
    w.deceased=['nell'];
    assert.doesNotMatch(row('assembly').text,/barley/);
  }
});
test('After dark and the chosen Bowl terms show real costs and preserve the alternatives',()=>{
  const first=fixture('winter');
  assert.match(first.row('notch').text,/bring 7 barley to a village post.*Mill door/);
  first.s.notch={generation:2,site:'hill',day:1,kind:'kitchens'};
  goods(first.row('notch').text,{grain:2,wood:1});
  for(const d of modes)for(const mark of ['case','grain','cart'])for(const policy of ['levy','kitchen','relief']){
    const {s,row,read}=fixture(d);
    s.bowl={origin:2,agreement:{ending:'pilot',day:1,generation:1},mark,law:'commons',writer:'nell',read:1,landed:1,found:true,evidence:'post',policy};
    const cost=read('bowl').find(o=>o.key==='sign').cost;
    const {text}=row('bowl');
    goods(text,cost);
    if(policy==='levy')assert.match(text,/No payment/);
    assert.match(text,/choose again/);
  }
});
test('The Coat respects the debt and split unlock without reading distant stock',()=>{
  const {w,p,s,row,read}=fixture('road',3);
  s.coat={read:{},held:{},fire:{},plan:true,loan:{paid:[],site:'hill'}};
  w.ensemble={dena:{site:'hill',task:'haul'}};
  const owed=row('coat').text;
  goods(owed,read('coat').find(o=>o.key==='bundle').cost);
  assert.doesNotMatch(owed,/may supply/);
  assert.doesNotMatch(row('coatReturn').text,/at a time/);
  s.coat.visits={green:{}};
  assert.match(row('coatReturn').text,/1 wool at a time/);
  s.coat.loan.paid.push({count:2});
  const maybe=row('coat').text;
  assert.match(maybe,/may supply/);
  assert.deepEqual(read('coat').find(o=>o.key==='bundle').cost,{grain:2});
  w.market.hill.wool=1;
  assert.equal(row('coat').text,maybe);
  goods(maybe,read('coat').find(o=>o.key==='bundle').cost);
  p.coasts=['light'];
  const splice=seaVisit(w,p,'light').coat;
  assert.match(splice.detail,/^Free lesson\./);
  goods(splice.detail,{rope:1});
  assert.deepEqual(seaChoose(w,p,'light',splice.id).cost,{});
});
test('The Straits keep the paid deposit visible until settlement, with no unvisited prices or route overrides',()=>{
  for(const d of modes){
    const {w,p}=fixture(d,1);
    assert.doesNotMatch(seaGoal(w,p).text,/crowns|timber|rope|wool/);
    const pay=(site,key)=>{
      p.coasts.push(...(p.coasts.includes(site)?[]:[site]));
      const offer=seaVisit(w,p,site).choices.find(o=>o.key===key);
      const out=seaChoose(w,p,site,offer.id);
      assert.ok(out.ok,out.message);
      return out;
    };
    const cost=pay('roads','bond').cost;
    goods(seaGoal(w,p).text,cost);
    p.story.generation++;
    goods(seaGoal(w,p).text,cost);
    p.cargo={to:'salt'};
    assert.equal(sailingLead(w,p).site,'salt');
    p.cargo=null;
    for(const [id,key] of Object.entries({green:'marks',light:'order',salt:'weight',arch:'crew'}))pay(id,key);
    pay('arch','guide');
    assert.deepEqual(pay('arch','pilot').reward,cost);
    assert.doesNotMatch(seaGoal(w,p).text,/deposit/);
  }
});
test('A lived charter keeps the concession visible alongside the rank change',()=>{
  for(const [grant,price] of [['seed','late'],['scales','pay']]){
    const {s,c}=fixture();
    Object.assign(s.decisions,{mill:'commission',evidence:'hire',settlement:grant==='seed'?'a':'b',
      workStart:0,hands:'commission',price,grant});
    const read=()=>dialogue(s,'nell',{...c,site:'mill',lived:1},'bread').choices.find(o=>o.key===grant);
    const earned=read();
    assert.deepEqual(earned.cost,{});
    if(grant==='seed')assert.match(earned.detail,/crew covers the cost/);
    else{
      assert.match(earned.detail,/crew pays you/);
      assert.equal(earned.reward.coin,3);
      goods(earned.detail,{coin:3});
    }
    delete s.decisions.grant;
    s.decisions.evidence='word';
    assert.doesNotMatch(read().detail,/crew/);
  }
});
