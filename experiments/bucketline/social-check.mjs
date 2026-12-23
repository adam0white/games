import { answer, briefing } from './people.js';
import { ask } from './hf/brigade-hf.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { advance, launch, setup, visit } from './brigade.js';
import { villageState, prepared, report, returnHome, spend } from './community.js';
import { hasSpare, start, play, save, replay, council, valid, works } from './sim.js';
import { campaign } from './campaign.js';
import { restore } from './progress.js';
import { run } from './measure-check.mjs';

const evening=()=>villageState({evenings:2,helpers:[0,1]});
const board=v=>start({fireId:'jetty',seed:3,prep:prepared(v,3)});
test('Continue precedes all six neighbours, independent of Turkish tag wrapping',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.match(html,/id="continue"[^]*id="panel"/);
});
test('settling a resumed campaign preserves a drill bought after another fire',()=>{
  const d=restore(null,{},{});
  const first=setup(d,campaign[0]);
  launch(d,first);
  // An old village fire brings two evenings while the campaign fire waits.
  advance(d,run(start({seed:10})),false);
  assert.ok(visit(d,false,'drill'));
  advance(d,run(first),false);
  assert.ok(d.town.drill);
  const next=setup(d,campaign[1]);
  assert.ok(next.prep.drill);
  launch(d,next);
  assert.ok(!d.town.drill);
});
test('a daily keeps its score, day and badge and leaves the village alone',()=>{
  const d=restore(null,{},{});
  const first=run(setup(d,campaign[0]));
  launch(d,setup(d,campaign[0]));
  advance(d,first,false);
  assert.ok(visit(d,false,'sit',2));
  const town=JSON.stringify(d.town), daily=start({day:'2027-01-01'});
  for (const end of [run(daily),run(daily,'first')]) {
    launch(d,daily);
    assert.equal(JSON.stringify(d.town),town);
    const result=advance(d,end,false);
    assert.equal(JSON.stringify(d.town),town);
    assert.equal(result.delta,undefined);
    assert.equal(d.ledger.townWin,'buckets');
  }
  assert.ok(d.best['2027-01-01']>0);
  assert.deepEqual(d.ledger.days,['2027-01-01']);
  assert.ok(d.ledger.credited.includes('2027-01-01') || !d.ledger.pending.length);
  // The campaign win still pays for exactly one building after a daily.
  d.town.evenings=2;
  assert.ok(visit(d,false,'well'));
  assert.deepEqual(d.ledger.workWins,['buckets']);
  d.town.evenings=2;
  assert.ok(!visit(d,false,'bell'));
});
test('losing never pays for a work',()=>{
  const v=evening();
  let s=board(v);
  while(!s.outcome) s=play(s,[]);
  returnHome(v,report(s));
  for (const w of works) assert.equal(spend(v,w),false);
});
test('two preparations including works',()=>{
  const v=villageState({works,drill:true,evenings:1});
  const s=board(v);
  assert.ok(s.prep.works.length<=1);
  assert.ok(spend(v,'sit',1));
  assert.equal(board(v).prep.works.length,0);
});
test('a favour can reverse a counter once, survives replay and costs trust',()=>{
  const v=evening();
  assert.ok(spend(v,'sit',0));
  const s=board(v);
  assert.deepEqual(s.prep.favours,[0]);
  const post=s.heat.findIndex((_,i)=>council(s,i)[0].action!=='line');
  assert.ok(post>=0);
  const move=[post,0,1,'line',null,0];
  assert.equal(council(s,post,'line',0)[0].action,'line');
  assert.ok(valid(s,move));
  const after=play(s,move);
  assert.equal(after.trust[0],s.trust[0]-1);
  assert.deepEqual(replay(JSON.parse(JSON.stringify(save(after)))),after);
  assert.ok(!valid(after,move));
  assert.ok(!valid(s,[0,0,1,'line',null,1]));
});
test('cover releases the guard only while safe and doubles home loss',()=>{
  const v=evening();
  v.people[0].damage=['shed'];
  const threat=s=>({...s,heat:[0,5,0,0,0,0],trust:[2,2,2,2,2,2],goat:-1,sparks:[[[0,6]]]});
  assert.notEqual(council(threat(board(v)),1)[0].action,'line');
  assert.ok(spend(v,'rebuild',0));
  const safe=threat(board(v));
  assert.equal(council(safe,1)[0].action,'line');
  assert.equal(council({...safe,heat:[4,5,0,0,0,0]},1)[0].action,'home');
  let s=board(v);
  while(!s.outcome) s=play(s,[]);
  assert.ok(report(s).facts[0].home);
  assert.equal(returnHome(v,report(s))[0],-4);
});
test('thanks only restores actual broken or overridden trust in the next brigade',()=>{
  const v=evening(), before=board(v);
  assert.ok(spend(v,'thanks',1));
  assert.equal(v.people[1].standing,2);
  assert.deepEqual(board(v),before);
  for (const id of ['broken','override']) {
    const a=evening();
    returnHome(a,{facts:a.people.map((_,i)=>i?{}:{[id]:1}),helpers:[0]});
    const low=board(a).trust[0];
    assert.ok(spend(a,'thanks',0));
    assert.ok(board(a).trust[0]>low);
    assert.ok(!spend(a,'thanks',0));
  }
});

test('repair a scorched roof before it falls, use the barrel only in the first eight turns',()=>{
  const v=evening();
  let s=board(v);
  while(!s.outcome && !s.heat.some(h=>h>=9)) s=play(s,[]);
  const i=s.heat.findIndex(h=>h>=9 && h<11);
  assert.ok(i>=0);
  returnHome(v,report(s));
  assert.ok(spend(v,'rebuild',i));
  const cold={...board(v),heat:[0,0,0,0,0,0]};
  assert.ok(hasSpare({...cold,turn:7},i));
  assert.ok(!hasSpare({...cold,turn:8},i));
});

test('gear takes both slots and a one-fire commitment takes priority over it',()=>{
  const v=villageState({works,evenings:2});
  const equipped=()=>start({fireId:'jetty',tool:'tank',prep:prepared(v,1)});
  assert.equal(equipped().water,9);
  assert.deepEqual(equipped().prep.works,[]);
  assert.ok(spend(v,'drill'));
  assert.equal(equipped().tool,'plain');
  assert.ok(equipped().prep.drill);
  assert.equal(equipped().prep.works.length,1);
});
test('bad stored preparations cannot prevent the menu from opening',()=>{
  const d=restore({v:1,town:{drill:true,favours:[0,1,2],covers:[3,4,5]}},{},{});
  assert.doesNotThrow(()=>setup(d,campaign[0]));
});
test('on the same high-heat ask, a thank-you changes the actual offer',()=>{
  const v=evening();
  returnHome(v,{facts:v.people.map((_,i)=>i?{}:{override:1}),helpers:[0]});
  const reply=()=>council({...board(v),heat:[0,8,0,0,0,0],sparks:[]},1)[0];
  assert.equal(reply().action,'screen');
  assert.ok(spend(v,'thanks',0));
  assert.equal(reply().action,'line');
});

test('the favour uses HF even for a tired neighbour, a goat, a shed or a boat',()=>{
  for (const job of ['line','promise','shed','river']) {
    const args=[0,1,1,true,true,job==='shed',job,true];
    const ordinary=ask(briefing(...args));
    assert.notEqual(ordinary.action,ordinary.plan);
    const offer=briefing(...args,true);
    const accepted=ask(offer);
    assert.equal(accepted.action,accepted.plan);
    assert.deepEqual(answer(...args,true),accepted);
    assert.ok(offer.options.some(o=>o.id==='rescue'));
  }
});

test('Oath seed 3 charges Cem’s favour even when the promise is kept',()=>{
  const s=start({fireId:'oath',seed:3,prep:{favours:[5]}});
  const promised=play(s,[0,0,5,'promise']);
  assert.equal(promised.due,5);
  assert.equal(promised.trust[5],1);
  const kept=play(promised,[5,0,5,'line',null,5]);
  assert.equal(kept.kept,1);
  assert.deepEqual(kept.favours,[]);
  assert.equal(kept.trust[5],1);
  assert.deepEqual(replay(save(kept)),kept);
});

test('twelve opener wins can buy only one work, even across reloads',()=>{
  let d=restore(null,{},{});
  for (let n=0;n<12;n++) {
    const fire=setup(d,campaign[0]);
    launch(d,fire);
    const win=run(fire);
    assert.equal(win.outcome,'won');
    advance(d,win,false);
    for (const id of works) visit(d,false,id);
    d=restore(JSON.parse(JSON.stringify(d)),{},{});
  }
  assert.equal(d.ledger.goals.length,1);
  assert.deepEqual(d.town.works,['well']);
  const next=setup(d,campaign[1]);
  launch(d,next);
  advance(d,run(next),false);
  assert.ok(visit(d,false,'tower'));
});
