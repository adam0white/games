import assert from 'node:assert/strict';
import test from 'node:test';
import { openValley, fresh, snapshot, reopen, forSeat } from '../experiments/exile/hf/host.js';
import { addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { residentSpot } from '../experiments/exile/frontier/economy.js';
import { openWork, reviewAction } from '../experiments/exile/frontier/contracts.js';
import { currentRules } from '../experiments/exile/frontier/rules.js';
import { stationPoint } from '../experiments/exile/frontier/valley.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { dashboard, playerGoal, pinnedMission } from '../experiments/exile/frontier/wayfinding.js';
import { today } from '../experiments/exile/frontier/folio.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { downlink } from '../experiments/exile/frontier/stream.js';
import { clearPlanks, hauled, validPlanks } from '../experiments/exile/hf/plank.js';

const options={seed:23047,difficulty:'hearth'};
const gift={kind:'help',npc:'mara',method:'help'};
const reply=(step,word,npc='mara')=>({kind:'help',npc,method:'plank',day:2,step,word});
const note=(w,id='p1',npc='mara')=>forSeat(w,id).postTraffic[npc].plank;
const act=(w,a,id='p1')=>{
  const result=command(w,id,a);
  assert(result.ok,result.message);
  return result;
};
function approach(w,id,npc){
  const {x,z}=residentSpot(w,npc);
  Object.assign(w.players[id],{x,z});
}
function start(w,id){
  addPlayer(w,id);
  approach(w,id,'mara');
  act(w,{kind:'choice',npc:'mara',choice:'0.mara.rope.cart'},id);
}

function field(view,pin=null){return {w:view,p:view.players.p1,pin,seenPrices:new Map(),acquisitions:new Map()};}
function read(app,page){
  const old=globalThis.document;
  const el={dataset:{},querySelectorAll:()=>[],querySelector:k=>k==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>el};
  try{
    renderPanel({...app,panel:{page}},true);
    return el.innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  }finally{if(old)globalThis.document=old;else delete globalThis.document;}
}

test('A first-generation handoff survives recovery. Mara waits for her own completed haul.',()=>{
  const w=openValley({...fresh,...options});
  assert(currentRules(w));
  for(const id of ['p1','p2','p3','p4'])start(w,id);
  act(w,gift);
  tick(w);tick(w);
  const p=w.players.p2;
  act(w,reviewAction(openWork(w,p,'mara'),w.day),'p2');
  act(w,{kind:'contract',npc:'mara',action:'sign',id:p.pact.serial,price:p.pact.wage},'p2');
  assert.equal(snapshot(w).post.h.posts.mara.plank.p2,undefined);
  act(w,{kind:'contract',npc:'mara',action:'deliver',id:p.pact.serial},'p2');
  const after=reopen(snapshot(w));
  assert(!note(after));
  while(after.tick<1000)tick(after);
  assert.equal(after.residents.mara.contribution,2);
  act(after,gift,'p4');
  const saved=snapshot(after);
  assert.deepEqual(saved.post.h.posts.mara.plank,{
    p1:{day:1,units:1,made:2,finished:1},p2:{day:1,units:2,made:2,finished:1},p4:{day:1,units:1},
  });
  assert.equal(note(after).step,'today');
  assert(!command(after,'p1',reply('offer','yes')).ok);
  assert(!note(after,'p4'));
  const damaged=structuredClone(saved);
  damaged.post.h.posts.mara.plank.p2.made=4;
  assert.throws(()=>reopen(damaged),/Mismatched ferry/);

  // Isolate the next date for command tests. No tick or save uses this
  // staged date. Exercise the actual night separately in route tests.
  function tomorrow(){
    const next=reopen(saved);
    next.day=2;
    for(const p of Object.values(next.players))p.helped=[];
    return next;
  }
  const next=tomorrow();
  assert.match(note(next).text,/gave me barley/);
  assert.match(note(next,'p2').text,/paid you for two sacks/);
  for(const id of ['p3','p4']){
    assert.doesNotMatch(JSON.stringify(downlink(id,forSeat).state(next)),/"plank"/);
    assert(!command(next,id,reply('offer','yes')).ok);
  }
  const before=JSON.stringify(next),unasked=forSeat(next,'p1'),pin='task-1-plank';
  assert(!pinnedMission(unasked,unasked.players.p1,pin));
  act(next,reply('offer','yes'));
  assert(!command(next,'p1',reply('offer','no')).ok);
  act(next,reply('offer','no'),'p2');
  assert.equal(note(next).step,'away');
  const accepted=forSeat(next,'p1'),app=field(accepted);
  assert.equal(playerGoal(app).npc,'ivo');
  assert.equal(playerGoal(app).topic,'assistance');
  assert.match(today(app),/The loose plank.*Give Ivo 1 timber.*before dawn/i);
  assert.match(read(app,'journal'),/The loose plank.*Give Ivo 1 timber.*before dawn/i);
  assert.match(read(app,'camp'),/miss.*Ivo/i);
  assert(!forSeat(next,'p2').ferryPromise);
  assert(!forSeat(next,'p3').ferryPromise);
  assert.equal(playerGoal(field(accepted,'mill')).site,'mill');
  // A player can pin Nell and take a second job while already owing
  // Mara an answer. Order the reminders by deadline, retain the pin.
  const paid=field(structuredClone(accepted),'task-1-bread');
  paid.p.pact={npc:'mara',site:'camp',name:'Mara',held:10,wage:10,key:'grain',units:2,due:4,serial:1};
  assert.equal(playerGoal(paid).npc,'nell');
  assert.match(today(paid),/The last sowing.*[Bb]efore dawn.*The loose plank/);
  assert.match(read(paid,'journal'),/The loose plank.*Agreed/i);
  paid.p.pact.due=3;
  assert.match(today(paid),/The last sowing.*Mara is expecting you/);
  assert.match(read(paid,'camp'),/miss.*Ivo.*Mara/i);
  paid.p.hunger=12;
  assert.match(today(paid),/last meal/i);
  assert.equal((today(app).match(/The loose plank/g)||[]).length,1);
  for(const page of ['pause','journal','camp']){
    const key=w=>panelStateKey(w,w.players.p1,page);
    assert.notEqual(key(accepted),key(unasked),page);
  }
  assert(!note(next,'p2'));
  assert(!command(next,'p1',reply('report','tell')).ok);
  assert.equal(JSON.stringify(next),before);
  const board=reply('give','ask','ivo');
  assert(!command(next,'p1',board).ok);
  Object.assign(next.players.p1,{x:-24,z:12});
  const away=forSeat(next,'p1');
  assert(!away.postTraffic.mara.plank&&!away.postTraffic.ivo.plank);
  assert.equal(pinnedMission(away,away.players.p1,pin).npc,'ivo');
  assert.match(playerGoal(field(away)).text,/1 timber/);
  approach(next,'p1','ivo');
  const wood=next.players.p1.bag.wood;
  next.players.p1.bag.wood=0;
  assert(!command(next,'p1',board).ok);
  next.players.p1.bag.wood=wood;
  assert.match(act(next,board).speech,/count from the boat/);
  assert(!command(next,'p1',board).ok);
  const ordinary=tomorrow();
  approach(ordinary,'p1','ivo');
  act(ordinary,{kind:'help',npc:'ivo',method:'help'});
  assert.equal(JSON.stringify(next),JSON.stringify(ordinary));
  assert.equal(next.players.p1.bag.wood,wood-1);
  assert.equal(note(next,'p1','ivo').step,'heard');
  const returning=field(forSeat(next,'p1'),pin);
  assert.equal(playerGoal(returning).npc,'mara');
  assert.equal(playerGoal(returning).topic,'workday');
  assert.match(read(returning,'journal'),/third plank.*boat/i);
  assert(!forSeat(next,'p2').ferryPromise);
  approach(next,'p1','mara');
  assert.doesNotMatch(note(next).text,/boat/);
  assert.match(act(next,reply('report','tell')).speech,/apology/);
  assert(!command(next,'p1',reply('report','tell')).ok);
  assert(!note(next));
  assert(!forSeat(next,'p1').ferryPromise);
  // A challenge cannot silently turn a promised board into an unrelated
  // donation. The ordinary gift is still available during the interruption.
  const interrupted=tomorrow();
  act(interrupted,reply('offer','yes'));
  approach(interrupted,'p1','ivo');
  interrupted.trial={id:'ferry',crew:['ivo','mara'],start:interrupted.tick,until:interrupted.tick+1000};
  assert.match(act(interrupted,{kind:'help',npc:'ivo',method:'help'}).speech,/count from the boat/);
  interrupted.trial=null;
  approach(interrupted,'p1','mara');
  assert.equal(note(interrupted).step,'report');
  const missed=tomorrow();
  act(missed,reply('offer','yes'));
  missed.day=3;
  assert.equal(note(missed).step,'miss');
  const late=field(forSeat(missed,'p1'));
  assert.match(read(late,'camp'),/Mara.*before dawn/i);
  assert.match(read(late,'journal'),/couldn’t ask/);
  assert.doesNotMatch(read(late,'journal'),/third plank/i);
  assert(!command(missed,'p1',board).ok);
  act(missed,{...reply('miss','sorry'),day:3});
  assert(!note(missed));
});

test('At the inn a promise or a signed job gets a rest preview. The bed still works on quiet nights.',t=>{
  const w=openValley({...fresh,...options});
  start(w,'p1');
  const app=field(forSeat(w,'p1')),p=app.p;
  Object.assign(p,stationPoint('inn',plan(w.seed,'inn').stations.find(q=>q.id==='rest')));
  const previous=globalThis.document,nodes={};
  globalThis.document={getElementById:id=>nodes[id]??={style:{},dataset:{},querySelectorAll:()=>[],querySelector:()=>null}};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
  const hud=dashboard(Object.assign(app,{touch:true,choices:[],cycleIndex:0,control:{yaw:0},
    view:{project:()=>({visible:false})},settings:{get:()=>'0'}}));
  const bed=()=>{
    hud.draw(0,true);
    const n=app.choices.findIndex(a=>a.label?.includes('dawn'));
    assert.notEqual(n,-1);
    if(n!==app.cycleIndex)hud.cycle(n-app.cycleIndex);
    return hud.selected();
  };
  assert.equal(bed().kind,'rest');
  // A fresh packet arrived after the player read the verb.
  app.w.ferryPromise={day:w.day,step:'give'};
  assert.equal(hud.selected(),null);
  const review=bed();
  assert.equal(review.kind,'page');
  assert.equal(review.page,'camp');
  assert.match(read(app,review.page),/miss Ivo.*Rest until dawn/i);
  app.w.ferryPromise.step='report';
  assert.equal(bed().kind,'rest');
  app.w.day++;
  assert.equal(bed().page,'camp');
  assert.match(read(app,'camp'),/Tell Mara before dawn/);
  delete app.w.ferryPromise;
  p.pact={npc:'mara',site:'camp',name:'Mara',held:10,wage:10,key:'grain',units:2,due:app.w.day+1,serial:1};
  assert.equal(bed().page,'camp');
  assert.match(read(app,'camp'),/cost you Mara’s job/);
  p.pact=null;
  assert.equal(bed().kind,'rest');
});

test('An unmarked 2.3 household never starts the errand',()=>{
  const w=openValley({...options,lived:true,hf:'5.2.0'});
  assert(!currentRules(w));
  start(w,'p1');
  act(w,gift);
  assert(!snapshot(w).post.h.posts.mara.plank);
  assert(!command(w,'p1',reply('offer','yes')).ok);
});

test('Only committed quantities qualify. An accepted errand gets one day to report after the deadline.',()=>{
  const q={day:1,units:1},p={day:1,units:2};
  const h={posts:{mara:{plank:{p1:q,p2:p}},ivo:{}}};
  const w={day:1,players:{p1:{story:{generation:1}},p2:{story:{generation:1}}}};
  for(const made of [0,1,4]){
    hauled(w,{...h.posts.mara,made});
    assert(!q.made);
  }
  w.day=2;
  hauled(w,{...h.posts.mara,made:3});
  assert.deepEqual(q,{day:1,units:1,made:3,finished:2});
  q.asked=true;h.posts.ivo.plank={p1:2};
  w.day=3;clearPlanks(w,h);
  assert(validPlanks(w,h));assert(!h.posts.mara.plank.p2);
  assert.equal(h.posts.ivo.plank.p1,2);
  w.day=4;clearPlanks(w,h);
  assert.deepEqual(h.posts.mara.plank,{p1:0});
  assert.deepEqual(h.posts.ivo.plank,{});
  assert(validPlanks(w,h));
});
