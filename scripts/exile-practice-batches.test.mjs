import assert from 'node:assert/strict';
import test from 'node:test';
import { settle, choose, move, replay } from '../experiments/exile/hf/playback.js';
import { snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';
import { lotQuote } from '../experiments/exile/frontier/economy.js';
import { actionFeedback } from '../experiments/exile/frontier/field-notices.js';
import { practiceBook } from '../experiments/exile/frontier/practice-book.js';
import { practiceLock } from '../experiments/exile/frontier/training.js';
import { addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { packPage } from '../experiments/exile/frontier/inventory.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';

const bake={kind:'craft',id:'bread'};
async function batch(count,pause=false){
  const s=settle({seed:1,difficulty:'hearth',lived:true}),w=s.w,p=w.players.p1;
  async function play(a){
    const result=await choose(s,a);
    assert.ok(result.ok,result.message);
    return result;
  }
  await play({kind:'choice',npc:'mara',choice:'0.mara.rope.grain'});
  if(count===7)await play(lotQuote(w,p,'camp','wood','sell',4));
  while(p.bag.grain<2*count)await play(lotQuote(w,p,'camp','grain','buy',1));
  let result;
  for(let i=0;i<count;i++){
    if(pause&&i===3)move(s,125,{});
    result=await play(bake);
  }
  return {s,w,p,result};
}

test('Same paid bakes and active time teach the same amount with or without a menu break',async()=>{
  async function finish(split){
    const {s,w,p}=await batch(5,split);
    if(!split)assert.deepEqual(p.training.skills,{});
    move(s,250-w.tick,{});
    const visible=forSeat(w,p.id).players[p.id];
    assert.equal(visible.pendingPractice,undefined);
    const earned=structuredClone(visible.training.skills);
    move(s,125,{});
    assert.deepEqual(p.training.skills,earned,'idle time cannot repeat the batch');
    return {earned,bag:p.bag,gate:practiceLock(p,'artisan')};
  }
  const split=await finish(true);
  assert.equal(split.gate,'');
  assert.deepEqual(await finish(false),split);
});

test('Five bakes show pending practice to their maker only, including before the first update',async()=>{
  const {w,p}=await batch(5);
  addPlayer(w,'p2');
  const own=forSeat(w,p.id).players[p.id];
  assert.match(practiceBook(own),/In progress · Craft, Trade.*Close the menu/);
  assert.doesNotMatch(practiceBook(own,true),/Close the menu/);
  assert.match(practiceLock(own,'artisan'),/0 of 36 min/);
  assert.equal(own.practiceWaiting,true);
  assert.equal(forSeat(w,'p2').players[p.id].practiceWaiting,undefined);
  assert.equal(forSeat(w,'p2').players[p.id].pendingPractice,undefined);
  assert.equal(p.pendingPractice,undefined);
});

test('Rest warns only while it can interrupt untimed work',async t=>{
  const {s,w,p}=await batch(1);
  const previous=globalThis.document;
  const node={dataset:{},querySelectorAll:()=>[],querySelector:()=>null};
  globalThis.document={getElementById:()=>node};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
  const {renderPanel}=await import('../experiments/exile/frontier/panels.js');
  const rest=()=>{
    const state=forSeat(w,p.id),me=state.players[p.id];
    renderPanel({w:state,p:me,panel:{page:'camp'},room:null});
    return {html:node.innerHTML,key:panelStateKey(state,me,'camp')};
  };
  move(s,35,{});
  const before=rest();
  assert.match(before.html,/Rest now and you’ll skip the remaining practice/);
  move(s,1,{});
  const after=rest();
  assert.notEqual(before.key,after.key);
  assert.doesNotMatch(after.html,/skip the remaining practice/);
  assert.deepEqual(forSeat(w,p.id).players[p.id].pendingPractice,['bench']);
  assert.deepEqual(p.training.skills,{});
});

test('One hour per skill can wait. A seventh bake fills the queue without erasing the trade.',async()=>{
  const {w,p,result}=await batch(7);
  assert.match(actionFeedback(bake,result,p),/Practice full/);
  const saved=snapshot(w),h=saved.travellers.p1.h;
  assert.deepEqual(h.study,{trade:132,bench:250});
  assert.deepEqual(reopen(saved).players.p1.training.skills,{});
  h.study.bench=251;
  assert.throws(()=>reopen(saved),/traveller practice/);
  h.study.bench=250;
  h.work.bench=126;
  assert.throws(()=>reopen(saved),/traveller practice/);
});

test('A party Pack refreshes its medicine gain when Care settles without a purchase or move',async()=>{
  const s=settle({seed:258,difficulty:'hearth',lived:true});
  assert.ok((await choose(s,{kind:'feed',grain:3})).ok);
  function pack(){
    const w=forSeat(s.w,'p1'),p=w.players.p1,panel={page:'pack',item:'salve'};
    return {html:packPage({w,p,panel,room:true}),key:panelStateKey(w,p,'pack',panel)};
  }
  move(s,124,{});
  const before=pack();
  move(s,1,{});
  const after=pack();
  assert.match(before.html,/Health \+44/);
  assert.match(after.html,/Health \+46/);
  assert.notEqual(after.key,before.key);
});

test('A half-finished batch agrees after a checkpoint and a replay of the original sales and work',async()=>{
  const {s,w,p}=await batch(5);
  move(s,45,{});
  const continued=reopen(snapshot(w));
  move(s,205,{});
  const back=await replay(s,async()=>{});
  assert.deepEqual(back.w.players.p1.training,p.training);
  for(let i=0;i<205;i++)tick(continued,{p1:{x:0,z:0,yaw:0}});
  assert.deepEqual(continued.players.p1.training,p.training);
  assert.equal(practiceLock(continued.players.p1,'artisan'),'');
});

test('Paying for new practice after a rest vote needs fresh consent to skip it',async()=>{
  const {w,p}=await batch(0);
  const peer=addPlayer(w,'p2');
  const rest={kind:'rest'};
  assert.ok(command(w,p.id,rest).ok);
  assert.equal(command(w,p.id,{kind:'craft',id:'none'}).ok,false);
  assert.ok(p.sleepUntil>w.tick);
  const result=command(w,p.id,bake);
  assert.ok(result.ok);
  assert.match(actionFeedback(bake,result,p),/Made .*Rest request withdrawn/);
  assert.doesNotMatch(JSON.stringify(forSeat(w,peer.id)),/Rest request withdrawn/);
  const copy=reopen(snapshot(w));
  assert.equal(forSeat(copy,p.id).players[p.id].practiceWaiting,true);
  assert.equal(forSeat(copy,peer.id).players[p.id].sleepUntil,undefined);
  assert.ok(command(copy,peer.id,rest).ok);
  assert.equal(copy.day,1);
  for(let i=0;i<125;i++)tick(copy);
  assert.equal(copy.players[p.id].training.skills.bench.minutes,9);
});
