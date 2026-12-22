import assert from 'node:assert/strict';
import test from 'node:test';
import { ledgerState, noteFire, updateBook, rank, streak } from './ledger.js';
import { chapters, villageState } from './community.js';
import { stories } from './stories.js';

const fresh=()=>({fires:{},town:villageState(),ledger:ledgerState()});
const won=(d,fireId,options={})=>noteFire(d,{fireId,outcome:'won',...options},{facts:[],refused:0});

test('one fire cannot farm a rank by changing seeds, thanking and visiting',()=>{
  const d=fresh();
  for (let seed=1;seed<=6;seed++) {
    won(d,'buckets',{seed});
    d.town.people[seed-1].events.thanks=1;
    d.town.people[5].events.sit=Math.min(3,seed);
    updateBook(d.ledger,d.town);
    d.ledger=ledgerState(JSON.parse(JSON.stringify(d.ledger)));
  }
  assert.equal(d.ledger.goals.length,1);
  assert.equal(rank(d.ledger)[0],0);
  assert.equal(d.ledger.visits[5],3);
  assert.ok(d.ledger.book.every(row=>row.includes('thanks')));
  assert.deepEqual(d.ledger.book[5],['thanks']);
  won(d,'pasture');
  assert.equal(d.ledger.goals.length,2);
  won(d,'orchard');
  assert.equal(rank(d.ledger)[0],3);
});

test('losses cannot cash in collected stories or another mode’s win',()=>{
  const d=fresh();
  noteFire(d,{fireId:'buckets',outcome:'won'},{facts:[{collapse:1}],refused:1},1);
  noteFire(d,{fireId:'buckets',outcome:'lost'},{facts:[],refused:0});
  d.town.people[5].events={thanks:1,sit:3};
  updateBook(d.ledger,d.town,false);
  assert.deepEqual(d.ledger.goals,[]);
  updateBook(d.ledger,d.town,true);
  assert.deepEqual(d.ledger.goals,['stories']);
});

test('daily dates and season numbers are distinct across modes, not across retries',()=>{
  const d=fresh();
  won(d,undefined,{day:'2027-01-02'});
  won(d,undefined,{day:'2027-01-02'});
  assert.equal(d.ledger.goals.length,1);
  for (let n=0;n<2;n++) noteFire(d,{fireId:'buckets',outcome:'won'}, {facts:[],refused:0},1);
  assert.equal(d.ledger.goals.length,2);
});

test('clock rollback hides future wins from current and best until their UTC days',()=>{
  const l=ledgerState({days:['2027-01-05','2027-01-02','2027-01-04','2027-01-03','2027-01-02']});
  assert.deepEqual(streak(l,'2027-01-01'),{best:0,current:0});
  assert.deepEqual(streak(l,'2027-01-03'),{best:2,current:2});
  assert.deepEqual(streak(l,'2027-01-06'),{best:4,current:4});
});

test('both languages remember Can’s goat in the past after a loss',()=>{
  const pages=chapters({events:{goat:1,sit:3,rescue:1}},1);
  assert.equal(pages.length,4);
  assert.match(pages[0][1],/came|used to come/);
  assert.match(pages[0][2],/gelirdi/);
  for (const [,en,tr] of pages) {
    assert.doesNotMatch(en,/\b(comes|does|likes|is|Now)\b/);
    assert.doesNotMatch(tr,/\b(gelir|bayılıyor|Artık)\b/);
  }
  assert.match(stories[0][2][1],/goat on (his|the) loaf/);
});

test('Ece’s two new chess beats work independently of visit order',()=>{
  const [[event,en,tr]]=chapters({events:{kept:1,broken:1,home:1}},2);
  assert.equal(event,'kept');
  assert.doesNotMatch(en,/last April|saved my (home|roof)/);
  assert.doesNotMatch(tr,/geçen nisan|evimi kurtardın/);
  const [,market,pazar]=stories[2][1];
  assert.doesNotMatch(market,/knight or bishop/);
  assert.doesNotMatch(pazar,/at mı dedim/);
});

test('only the recorded trigger unlocks each fourth page, even after a loss',()=>{
  for (const [i,id] of ['spare','rescue','kept','barrel','shed','thanks'].entries()) {
    const events={sit:3,goat:1,broken:1,home:1,collapse:1};
    assert.deepEqual(chapters({events},i),stories[i].slice(0,3));
    assert.deepEqual(chapters({events:{[id]:1}},i),[stories[i][3]]);
    assert.deepEqual(chapters({events:{...events,[id]:1}},i),stories[i]);
  }
});

test('the new refusal memory survives a reload',()=>{
  const events={override:1};
  assert.deepEqual(villageState({people:[{events}]}).people[0].events,events);
});

test('a late clean river run can still qualify after earning a different badge at the ford',()=>{
  const d=fresh();
  won(d,'ford');
  won(d,'ford',{trips:1,heat:[0,0,0,0,0,0]});
  assert.equal(d.ledger.goals.length,1);
  won(d,'buckets');
  won(d,'pasture');
  assert.ok(d.ledger.goals.includes('full'));
});

test('resuming tomorrow’s daily cannot earn or queue a three-day streak today',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-02T23:59:59Z')});
  const d=fresh();
  d.ledger.days=['2027-01-01','2027-01-02'];
  const finish=()=>noteFire(d,{day:'2027-01-03',outcome:'won'},{facts:[{collapse:1}],refused:1});
  finish();
  assert.deepEqual(streak(d.ledger,'2027-01-02'),{current:2,best:2});
  assert.deepEqual([...d.ledger.goals,...d.ledger.pending],[]);
  t.mock.timers.tick(1000);
  finish();
  assert.deepEqual(d.ledger.goals,['streak']);
});

test('Ada’s bucket leaves a trace of her baking in both languages',()=>{
  const [[,en,tr]]=chapters({events:{spare:1}},0);
  assert.match(en,/flour/);
  assert.match(tr,/\bun\b/);
});
test('Ece’s first letter introduces the knight before the market trip',()=>{
  const [[,en,tr]]=chapters({events:{sit:1}},2);
  assert.match(en,/knight/);
  assert.match(tr,/\bat[ıa]?\b/);
});
