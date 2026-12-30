// Positions, supplies and special conditions are controlled. The authority
// handles every decision, generation, night's work, collection and transfer.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PLACES, WORKERS } from '../experiments/exile/frontier/valley.js';
import { collections } from '../experiments/exile/frontier/millrace.js';
import { leadMission, missionPin } from '../experiments/exile/frontier/story/lead.js';
import { interval } from '../experiments/exile/hf/ensemble-cast.js';
import { addPlayer, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { validHousehold } from '../experiments/exile/frontier/story/index.js';
import { emptyPantry, received, capacity } from '../experiments/exile/frontier/road-kitchens.js';
import { fresh, openValley, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { relief } from '../experiments/exile/hf/relief.js';
import { act, ask, finish, founder, option, passOn, reject, row, stand, view } from './exile-coat-fixture.mjs';

const topic = 'secondKey';
const goal = (w,p) => row(w,p,topic);
const pick = (w,p,key) => ask(w,p,goal(w,p).npc,key,topic);
const sign = (w,p,key) => act(w,p,pick(w,p,key));
const mill = (w,action,extra={}) => ({kind:'mill',day:w.day,revision:w.race.revision,action,...extra});
function start(verdict='assembly',rules=fresh) {
  const w=openValley({seed:258,difficulty:'hearth',...rules}), p=addPlayer(w,'p1');
  Object.assign(p.bag,{grain:45,wood:50,coin:40,herb:8,iron:4,fish:4,rope:3,stone:4});
  finish(w,p,'opening','grain');
  finish(w,p,'bread','seed loft names wheels commons');
  finish(w,p,'river','light wood three lease mix ferries');
  finish(w,p,'crown','grain scrap ring petition hour');
  assert.equal(goal(w,p),undefined);
  finish(w,p,'crown',verdict);
  return {w,p};
}
function third() {
  const {w,p}=start();
  sign(w,p,'house');
  finish(w,p,'home','tenant plan sign');
  sign(w,p,'steps');
  passOn(w,p);
  return {w,p};
}

test('Any verdict opens the book. Each of the next two holders can leave it for a later heir.',()=>{
  const old=start('assembly',{lived:true});
  assert.equal(goal(old.w,old.p),undefined);
  for(const verdict of ['assembly','compact','reign']){
    const {w,p}=start(verdict);
    const initial=JSON.stringify(w);
    const q=goal(w,p);
    assert.ok(q?.optional);
    assert.equal(leadMission(p,[q]),undefined);
    assert.equal(leadMission(p,[q],missionPin(p,q)),q);
    assert.equal(JSON.stringify(w),initial);
    const note=pick(w,p,'ferry');
    reject(old.w,old.p,note);
    act(w,p,note);
    reject(w,p,note);
    assert.ok(goal(w,p).done);
    finish(w,p,'home','apprentice plan sign');
    finish(w,p,'river','high crew clerk ferries');
    finish(w,p,'crown','family vote assembly');
    finish(w,p,'bread','pool benches late commons');
    finish(w,p,'home','tenant plan sign');
    assert.equal(goal(w,p).npc,'nell');
    stand(w,p,'nell');
    assert.match(view(w,p,'nell',topic).text,/Leave a key at the ferry/);
    const offer=pick(w,p,'steps');
    const {wood,iron}=p.bag;
    p.tradeSlip={key:'wood',amount:wood-1,sold:0,to:'camp'};
    reject(w,p,offer);
    delete p.tradeSlip;
    p.story.pledge={goods:{iron}};
    reject(w,p,offer);
    p.story.pledge=null;
    p.pact={held:true,site:'keep',key:'iron',units:iron};
    reject(w,p,offer);
    p.pact=null;
    act(w,p,offer);
    assert.equal(p.bag.wood,wood-2);
    assert.equal(p.bag.iron,iron-1);
    assert.ok(goal(w,p).done);
    passOn(w,p);
    assert.equal(goal(w,p).npc,'ivo');
    sign(w,p,'house');
    const unsigned=pick(w,p,'sign');
    sign(w,p,'change');
    reject(w,p,unsigned);
    sign(w,p,'ferry');
    passOn(w,p);
    reject(w,p,unsigned);
    assert.equal(p.story.secondKey.deed,undefined);
    assert.equal(p.story.secondKey.draft,undefined);
    sign(w,p,'house');
    sign(w,p,'sign');
    assert.equal(p.story.secondKey.deed.keeper,'house');
    assert.match(goal(w,p).text,/Waterwheel/);
    assert.ok(validHousehold(p.story,p,w));
  }
});

test('A measured ford or River keeper saves a board. A spoken offer never becomes a signature by record.',()=>{
  for(const method of ['ford','keeper']){
    const {w,p}=start();
    sign(w,p,'ferry');
    finish(w,p,'home','tenant plan sign');
    stand(w,p,'nell');
    assert.ok(option(w,p,'nell','ford',topic).disabled);
    if(method==='ford'){
      Object.assign(p,{x:PLACES.falls.x,z:PLACES.falls.z});
      act(w,p,{kind:'survey',id:'falls',measure:true});
      assert.ok(w.marks.falls.cm);
      while(w.tick<p.until)tick(w);
    }else for(const id of ['glean','angler'])act(w,p,{kind:'study',id});
    const wood=p.bag.wood;
    const spoken=pick(w,p,method);
    for(const now of ['unavailable','deceased']){
      w[now]=['nell'];
      reject(w,p,spoken);
      delete w[now];
    }
    const post=w.postTraffic.nell;
    for(const mock of [{action:'sleep',retryAt:w.tick+100},{point:{x:p.x,z:p.z}}]){
      w.postTraffic.nell=mock;
      reject(w,p,spoken);
    }
    w.postTraffic.nell=post;
    act(w,p,spoken);
    assert.equal(p.bag.wood,wood-1);
    const copy=structuredClone(p.story);
    assert.ok(validHousehold(copy,p,w));
    copy.secondKey.chest.method=method==='ford'?'keeper':'ford';
    assert.equal(validHousehold(copy,p,w),false);
    passOn(w,p);
    sign(w,p,'ferry');
    const agreement=pick(w,p,'sign');
    w.deceased=['ivo'];
    reject(w,p,agreement);
    const desk=WORKERS.find(n=>n.id==='ivo');
    Object.assign(p,{x:desk.x,z:desk.z});
    assert.ok(goal(w,p).record);
    const paper=option(w,p,'ivo','sign',topic);
    assert.notEqual(paper.id,agreement.choice);
    const receipt=act(w,p,{kind:'choice',npc:'ivo',choice:paper.id});
    assert.equal(receipt.paper,true);
    assert.equal(p.story.history[0].speaker,'Valley record');
  }
});

// The deed covers an existing lot. Reopen the same two-seat bake before
// each signature so every branch starts with the same bread and fuel.
let baked;
function pickup(key='ferry'){
  if(!baked){
    const {w,p}=third(),other=addPlayer(w,'p2');
    founder(w,other);
    act(w,p,{kind:'research',id:'garden'});
    act(w,p,{kind:'research',id:'waterwheel'});
    for(const q of [p,other]){
      stand(w,q,'nell');
      act(w,q,mill(w,'leave',{count:1}));
      assert.equal(q.milling.bread,0);
      act(w,q,{kind:'rest'});
    }
    assert.equal(w.tick,w.dayLength);
    for(const q of [p,other])assert.deepEqual(q.milling,{grain:0,bread:2});
    baked=snapshot(w);
  }
  const w=reopen(baked),{p1:p,p2:other}=w.players;
  sign(w,p,key);
  sign(w,p,'sign');
  assert.equal(goal(w,p).site,'mill');
  assert.match(goal(w,p).text,/Collect your flatbread/);
  stand(w,p,'nell');
  return {w,p,other};
}

test('Bell Ferry can use the spare once per bake. Other households keep their own bread and receive only the stock update.',()=>{
  const {w,p,other}=pickup();
  const read=receiver(),send=downlink('p2',forSeat);
  const watch=()=>{
    const raw=JSON.stringify(send.state(w));
    assert.doesNotMatch(raw,/secondKey|The second key|holds the spare|small handwriting/);
    const view=read(JSON.parse(raw));
    assert.deepEqual(view.players.p1.story,{age:p.story.age,generation:p.story.generation});
    assert.deepEqual(view.kitchens,w.kitchens);
  };
  watch();
  const take=()=>mill(w,'take',collections(w,p)[0]);
  const plain=mill(w,'take');
  const stamp=()=>panelStateKey(w,p,'mill');
  const prior=stamp(),stale=take();
  assert.equal(stale.give,true);
  reject(w,p,plain);
  reject(w,other,stale);
  reject(w,p,{...stale,give:false});
  stand(w,other,'nell');
  act(w,other,{kind:'provision',site:'mill',day:w.day,key:'grain',received:received(w)});
  assert.notEqual(stamp(),prior);
  reject(w,p,stale);
  const [q]=collections(w,p);
  assert.equal(collections(w,p).length,1);
  const local=forSeat(w,p.id);
  assert.deepEqual(collections(local,local.players.p1),[q]);
  const frozen=structuredClone({other,market:w.market,mode:w.race.mode,tick:w.tick});
  const bread=p.bag.bread,stock=received(w),xp=p.xp;
  const gift=take();
  assert.equal(act(w,p,gift).portions,1);
  assert.equal(p.bag.bread,bread+1);
  assert.equal(p.xp,xp+2);
  assert.equal(received(w),stock+1);
  assert.equal(p.story.secondKey.last.total,1);
  assert.ok(goal(w,p).done);
  assert.deepEqual({other,market:w.market,mode:w.race.mode,tick:w.tick},frozen);
  reject(w,p,gift);
  watch();
  const theirs=other.bag.bread;
  act(w,other,mill(w,'take'));
  assert.equal(other.bag.bread,theirs+2);
  assert.equal(received(w),stock+1);
  const n=w.kitchens.stock;
  assert.equal(relief(w,'ren','marsh',{alive:true,health:.39,satiety:.05,hydration:.8}).food,.76);
  assert.equal(w.kitchens.stock,n-1);
  assert.match(goal(w,p).text,/served 1 portion/);
  assert.doesNotMatch(goal(w,p).text,/Ren|Marsh/);
  const saved=reopen(snapshot(w));
  assert.deepEqual(saved.players.p1.story.secondKey,p.story.secondKey);
  reject(saved,saved.players.p1,gift);
  for(let i=0;i<interval;i++)tick(saved);
  const care=saved.players.p1.training.skills.care;
  assert.ok(care?.minutes>0);
  assert.equal(care.minutes,saved.players.p2.training.skills.care.minutes);
  for(const mutate of [
    k=>k.day=0,k=>k.wish='unknown',k=>k.chest.method='keeper',k=>k.chest.generation=1,
    k=>k.deed.generation=2,k=>k.deed.keeper='sleeper',k=>k.deed.share=2,k=>k.draft='ferry',
    k=>k.last.stock=capacity,k=>k.last.total=0,k=>k.last.bread=3,k=>k.last.gave=1,k=>k.last.served=9,k=>k.last.day=w.day+1
  ]){
    const copy=structuredClone(w);
    mutate(copy.players.p1.story.secondKey);
    assert.throws(()=>restore(JSON.stringify(copy)),String(mutate));
  }
});

test('Family control offers either split. A full kitchen leaves all loaves with either holder.',()=>{
  for(const take of ['all','one','full']){
    const {w,p}=pickup(take==='full'?'ferry':'house');
    const old=mill(w,'take',collections(w,p).at(-1));
    if(take==='full'){
      w.kitchens={...emptyPantry(),stock:capacity,gifts:capacity};
      reject(w,p,old);
    }
    const choices=collections(w,p);
    assert.deepEqual(choices.map(q=>q.give),take==='full'?[false]:[false,true]);
    const bread=p.bag.bread,prior=received(w);
    const cmd=mill(w,'take',choices[Number(take==='one')]);
    act(w,p,cmd);
    const sent=Number(take==='one');
    assert.equal(p.bag.bread,bread+2-sent);
    assert.equal(received(w),prior+sent);
    assert.equal(!!forSeat(w,p.id).players.p1.pendingPractice,!!sent);
    act(w,p,mill(w,'leave',{count:1}));
    assert.deepEqual(collections(w,p),[{}]);
    act(w,p,mill(w,'take'));
    assert.equal(received(w),prior+sent);
    reject(w,p,cmd);
    assert.ok(validHousehold(p.story,p,w));
    passOn(w,p);
    assert.equal(goal(w,p).done,true);
    assert.equal(p.story.secondKey.deed.keeper,take==='full'?'ferry':'house');
    assert.equal(p.story.secondKey.last.total,sent);
  }
});

test('A fourth holder gets fresh terms for the next larger bake. The ferry still takes just one loaf.',()=>{
  const {w,p,other}=pickup();
  act(w,p,mill(w,'take',collections(w,p)[0]));
  if(!w.market.mill.wood)act(w,p,mill(w,'fuel'));
  act(w,p,mill(w,'gate',{mode:'mill'}));
  act(w,p,mill(w,'leave',{count:3}));
  act(w,p,{kind:'rest'});
  act(w,other,{kind:'rest'});
  const lot=p.milling.bread;
  assert.ok(lot>=4,JSON.stringify(w.race.last));
  const previous=mill(w,'take',collections(w,p)[0]);
  passOn(w,p);
  stand(w,p,'nell');
  assert.equal(p.story.generation,4);
  reject(w,p,previous);
  const before=p.bag.bread;
  const [current]=collections(w,p);
  assert.equal(current.give,true);
  act(w,p,mill(w,'take',current));
  assert.equal(p.bag.bread,before+lot-1);
  assert.equal(p.story.secondKey.last.total,2);
  assert.ok(validHousehold(p.story,p,w));
});
