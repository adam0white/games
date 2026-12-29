// What a traveller is told, what the authority actually transfers and what
// remains legible after reopening a conversation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { context } from '../experiments/exile/frontier/life.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { timeline } from '../experiments/exile/frontier/story/index.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { response, lotQuote, deal, deliveryStock } from '../experiments/exile/frontier/economy.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';

function camp(t){
  const w=createWorld({seed:3170027960,difficulty:'road'}),p=addPlayer(w,'p1');
  const original=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:key=>key==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  function show(topic='assistance',reply=null,npc='mara'){
    const panel={page:'talk',topic,npc,reply};
    renderPanel({w,p,panel},true);
    return host.innerHTML;
  }
  const read=(...a)=>show(...a).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  function act(a){
    const r=command(w,p.id,{npc:'mara',...a});
    assert.ok(r.ok,r.message);return r;
  }
  return {w,p,show,read,act};
}

test('The cart has one claim. Each choice names its use and leaves a record of the result.',t=>{
  for(const [key,before,after,road] of [
    ['grain', /4 barley.*eat.*sow.*sell.*3.*camp stall.*guild takes the cart and case/i, /four.*barley.*three.*stall/i, /Nell.*Mill/],
    ['cart', /3 crowns.*2 timber.*free.*camp.*discovered place.*guild takes the barley and case/i, /free.*camp/i, /Nell.*Mill/],
    ['case', /evidence.*Safiye.*Toll Fort.*guild takes the cart and barley/i, /order.*evidence/i, /Safiye.*Toll Fort/],
  ]){
    const {w,p,read,act}=camp(t);
    assert.match(read('opening'),/my cart, seven sacks of barley, and a case.*pick one of the three\. The guild takes the rest\./i);
    const q=conversation(w,p,'mara',context(w,p),'opening').choices.find(c=>c.key===key);
    assert.match(q.detail,before);
    const result=act({kind:'choice',choice:q.id});
    const answer=read('opening',result);
    assert.match(answer,after);assert.match(answer,road);
    assert.match(timeline(p.story)[0].text,after);
    assert.equal(p.pact,null);
  }
});

test('Giving barley and taking timber are gifts. Narration is separate from Mara’s own words.',t=>{
  const {w,p,read,show,act}=camp(t);
  const before={...p.bag};
  assert.match(read(),/Give 1 barley.*In your pack.*3 barley/i);
  assert.doesNotMatch(read(),/loan/i);
  const first=act({kind:'help',method:'help'});
  assert.equal(p.bag.grain,before.grain-1);assert.equal(p.bag.wood,before.wood);
  const reply=show('assistance',first);
  assert.match(reply,/You gave Mara 1 barley\./);
  assert.doesNotMatch(reply,/<p class="speech">[^<]*(gave Mara|Mara accepts)/);
  assert.match(reply,/<p class="speech">[^<]*2 timber/);
  const units=response(w,p,'mara').units;
  assert.equal(units,2);
  assert.match(read(),/Take 2 timber/);
  const grant=act({kind:'help',method:'ask',units});
  assert.match(read('assistance',grant),/Mara gave you 2 timber.*keep/i);
  assert.equal(p.bag.wood,before.wood+2);assert.equal(p.pact,null);
  assert.doesNotMatch(read(),/Take 2 timber|loan/i);
});

test('A change of mind between preview and acceptance is never a second request or a different gift.',t=>{
  const {w,p,act}=camp(t);
  act({kind:'help',method:'help'});
  const units=response(w,p,'mara').units;
  for(const wood of [4,2]){
    w.market.camp.wood=wood;
    const before=JSON.stringify(w);
    const result=command(w,p.id,{kind:'help',method:'ask',npc:'mara',units});
    assert.equal(result.ok,false);assert.match(result.message,/changed/);
    assert.equal(JSON.stringify(w),before);
  }
  const first=act({kind:'help',method:'ask'});
  assert.equal(first.ok,true,'old unquoted requests still replay');
});

test('Review, commit and handover are different steps with exact counts and no silent payment.',t=>{
  const {w,p,read,act}=camp(t);
  const before={...p.bag};
  assert.match(read(),/Bring Mara 2 barley.*day 3.*In your pack.*3 barley.*Ready.*Review.*10 crowns/i);
  act({kind:'contract',action:'read',day:w.day});
  const q=p.pact;
  assert.equal(q.held,0);assert.deepEqual(p.bag,before);
  assert.match(read(),/Unsigned offer.*3 barley.*Ready.*accept.*commit.*refuse.*ends.*Accept job.*10 crowns.*Ask for 13.*Pass/i);
  act({kind:'contract',action:'sign',id:q.serial,price:q.wage});
  assert.equal(q.held,10);assert.deepEqual(p.bag,before);
  assert.match(read(),/Agreed.*2 barley.*3 barley.*Hand over goods.*Give notice/i);
  const done=act({kind:'contract',action:'deliver',id:q.serial});
  assert.equal(p.bag.grain,before.grain-2);assert.equal(p.bag.coin,before.coin+10);
  assert.match(read('assistance',done),/2 barley.*10 crowns/);
  assert.equal(p.pact,null);
});

test('Stock at this stall can be in the pack and still unavailable for the job.',t=>{
  const {w,p,read,act}=camp(t);
  p.bag.grain=1;
  const quote=lotQuote(w,p,'camp','grain','buy',2);
  assert.ok(quote);deal(w,p,'camp',quote);
  assert.equal(p.bag.grain,3);assert.equal(deliveryStock(p,'camp','grain'),1);
  for(const state of ['review','read','sign']){
    if(state==='read')act({kind:'contract',action:'read',day:w.day});
    if(state==='sign')act({kind:'contract',action:'sign',id:p.pact.serial,price:p.pact.wage});
    assert.match(read(),/In your pack.*3 barley.*1 counts.*need 1 more.*bought.*here today/i);
    assert.doesNotMatch(read(),/Ready to deliver/);
  }
  assert.equal(command(w,p.id,{kind:'contract',npc:'mara',action:'deliver',id:p.pact.serial}).ok,false);
});

test('A story exchange previews the cost and pack count even when the choice is unavailable.',t=>{
  const {w,p,read,act}=camp(t);
  const q=conversation(w,p,'mara',context(w,p),'opening').choices.find(c=>c.key==='grain');
  act({kind:'choice',choice:q.id});
  Object.assign(p,{x:PLACES.mill.x,z:PLACES.mill.z});
  p.bag.fish=0;
  assert.match(read('bread',null,'nell'),/1 trout.*have 0/i);
  p.bag.fish=2;
  assert.match(read('bread',null,'nell'),/1 trout.*have 2/i);
});

test('Nell takes the gift on her break. The receipt acknowledges it without asking for it again.',t=>{
  const {w,p,act,show}=camp(t);
  const {x,z}=PLACES.mill;
  Object.assign(p,{x,z});
  w.postTraffic={nell:{action:'rest',label:'Resting',retryAt:w.tick+60}};
  const had=w.market.mill.herb;
  const result=act({kind:'help',npc:'nell',method:'help'});
  const answer=show('assistance',result,'nell');
  assert.match(answer,/You gave Nell 1 yarrow\./);
  assert.equal(p.bag.herb,0);assert.equal(w.market.mill.herb,had+1);
  assert.match(result.speech,/thank|just what|enough|I’ll hang/i);
  assert.doesNotMatch(answer,/try .*later|ask me|help me/i);
  assert.equal(command(w,p.id,{kind:'help',npc:'nell',method:'help'}).ok,false);
  assert.equal(w.market.mill.herb,had+1);
});
