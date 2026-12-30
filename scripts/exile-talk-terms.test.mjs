// What a traveller is told, what the authority actually transfers and what
// remains legible after reopening a conversation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { context } from '../experiments/exile/frontier/life.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { timeline } from '../experiments/exile/frontier/story/index.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { response, lotQuote, deal, deliveryStock, residentSpot, roster, commission, encounter } from '../experiments/exile/frontier/economy.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { localBoard } from '../experiments/exile/frontier/price-book.js';
import { currentGoal } from '../experiments/exile/frontier/wayfinding.js';
import { saleReview } from '../experiments/exile/frontier/stall.js';
import { openWork, reviewAction } from '../experiments/exile/frontier/contracts.js';
import { fresh, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { settle, move } from '../experiments/exile/hf/playback.js';

function camp(t,learning=false){
  const game=learning?settle({seed:37,difficulty:'road',...fresh}):null;
  if(game)move(game,559,{}); // Nell is on her break at the opening bell.
  const w=game?.w??createWorld({seed:3170027960,difficulty:'road'});
  const p=w.players.p1??addPlayer(w,'p1');
  const original=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:key=>key==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const seenPrices=new Map(),acquisitions=new Map();
  function show(topic='assistance',reply=null,npc='mara',pin){
    const panel={page:'talk',topic,npc,reply};
    renderPanel({w,p,panel,pin,seenPrices,acquisitions},true);
    return host.innerHTML;
  }
  const read=(...a)=>show(...a).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  function act(a){
    const r=command(w,p.id,{npc:'mara',...a});
    assert.ok(r.ok,r.message);return r;
  }
  function journal(){
    renderPanel({w,p,panel:{page:'journal'},seenPrices,acquisitions},true);
    return host.innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  }
  return {w,p,show,read,act,journal,seenPrices,acquisitions};
}

test('The same agreement never pays for a marked load. Warn before splitting it and protect the signed purse.',t=>{
  const {w,p,read,act,show,seenPrices}=camp(t);
  seenPrices.set('grain',new Map(['mill','fort'].map(site=>[site,{site,day:1,buy:4,sell:2,bids:[2,4],asks:[4,8]}])));
  p.tradeSlip={key:'grain',amount:2,sold:0,earned:0,from:'mill',to:'camp',day:1,price:5,estimate:7};
  act({kind:'contract',action:'read',day:1});
  const q=p.pact,offer=()=>read().split('Unsigned offer').at(-1);
  assert.match(offer(),/Uses 1 barley from your load. Tracking ends/);
  assert.doesNotMatch(offer(),/Best/);
  p.bag.grain=4;
  assert.match(offer(),/Best/);
  assert.doesNotMatch(offer(),/Tracking ends/);
  w.market.camp.coin=0;
  assert.match(offer(),/stall can’t cover/i);
  assert.doesNotMatch(offer(),/Best/);
  const disabled=()=>[...show().matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)]
    .filter(([,_,s])=>/Accept job|Ask for 13/.test(s)).map(([,attrs])=>attrs.includes(' disabled'));
  assert.deepEqual(disabled(),[true,true]);
  w.market.camp.coin=10;
  assert.deepEqual(disabled(),[false,false]);
  assert.match(offer(),/Best.*Accept job/);
  act({kind:'contract',action:'sign',id:q.serial,price:q.wage});
  assert.equal(w.market.camp.coin,0);
  assert.match(read(),/Best.*Hand over goods/);
  const handover={kind:'contract',npc:q.npc,action:'deliver',id:q.serial};
  assert.equal(saleReview(w,p,handover),'');
  p.bag.grain=3;
  assert.match(read(),/Uses 1 barley from your load. Tracking ends/);
  assert.match(saleReview(w,p,handover),/2 barley.*10 crowns.*\n.*Tracking ends/);
  assert.doesNotMatch(read(),/Best/);
  act(handover);
  assert.equal(p.tradeSlip.split,true);
  assert.equal(p.tradeSlip.sold,0);
});

test('Thirteen Keys stays at the barn for supper even with Mara pinned. A second cook can finish first.', t=>{
  const {w,p,show}=camp(t),other=addPlayer(w,'p2');
  function choose(person,npc,topic,key){
    const {x,z}=residentSpot(w,npc);
    Object.assign(person,{x,z});
    const d=conversation(w,person,npc,context(w,person),topic);
    const offer=d.choices.find(c=>c.key===key);
    assert.ok(offer,key);
    const receipt=command(w,person.id,{kind:'choice',npc,choice:offer.id});
    assert.ok(receipt.ok,receipt.message);
    return receipt;
  }
  for(const person of [p,other])choose(person,'mara','opening','grain');
  choose(p,'nell','bread','seed');
  p.bag.wood=3;
  choose(p,'oda','bread','loft');
  const pin='task-1-bread';
  assert.equal(currentGoal(w,p,pin).npc,'mara');
  const plan=choose(p,'oda','treaty','quay');
  const card=()=>show('treaty',plan,'oda',pin);
  const before=card();
  assert.doesNotMatch(before,/Track Mara/);
  assert.match(before,/floating street/);
  assert.match(before,/Feed the families/);
  assert.match(before,/Choose food/);
  assert.match(show('treaty',null,'oda'),/Break bread into the broth/);
  const bag=structuredClone(p.bag);
  choose(other,'oda','treaty','farm');
  choose(other,'oda','treaty','bread');
  const after=card();
  assert.doesNotMatch(after,/Track Mara|Choose food|Feed the families/);
  assert.match(after,/Hear about the keys/);
  assert.match(after,/Track (Dena|Lev)/);
  assert.match(after,/data-value="task-1-treaty"/);
  assert.doesNotMatch(show('treaty',null,'oda'),/Break bread into the broth/);
  assert.equal(currentGoal(w,p,pin).npc,'mara');
  assert.deepEqual(p.bag,bag);
});

test('The job in my journal never quotes an unrelated stall, or a live price from a distant one',t=>{
  const {w,p,act,journal}=camp(t);
  act({kind:'contract',action:'read',day:1});
  assert.match(journal(),/Greywood Camp · Day 1 · 08:00.*Bid for 2 2 crowns.*Buy 2 6 crowns/);
  Object.assign(p,{x:PLACES.mine.x,z:PLACES.mine.z});
  const away=journal();
  assert.match(away,/Unsigned offer.*No current quote at Greywood Camp/);
  assert.doesNotMatch(away,/Bid for|Buy 2|Job pays|Seen day/);
  w.market.camp.coin=0;w.market.camp.grain=100;
  assert.equal(journal(),away);
});

test('Nell warns before planting barley promised to Mara, and the player can still choose',t=>{
  const {w,p,read,act}=camp(t);
  const choice=(npc,topic,key)=>conversation(w,p,npc,context(w,p),topic).choices.find(c=>c.key===key).id;
  act({kind:'choice',choice:choice('mara','opening','grain')});
  act({kind:'contract',action:'read',day:1});
  const q=p.pact;
  act({kind:'contract',action:'sign',id:q.serial,price:q.wage});
  const {x,z}=residentSpot(w,'nell');Object.assign(p,{x,z});
  const page=()=>read('bread',null,'nell');
  assert.doesNotMatch(page(),/for your agreement/);
  p.bag.grain=q.units;
  assert.match(page(),/Set aside seed.*Stall asks.*for your agreement/);
  const before=p.bag.grain;
  act({kind:'choice',npc:'nell',choice:choice('nell','bread','seed')});
  assert.ok(p.bag.grain<before);
  assert.equal(p.pact,q);
});

test('The cart has one claim. Each choice names its use and leaves a record of the result.',t=>{
  for(const [key,before,after,road] of [
    ['grain', /4 barley.*eat.*sow.*sell.*3.*camp stall/i, /four.*barley.*three.*stall/i, /Nell.*Mill/],
    ['cart', /3 crowns.*2 timber.*free.*camp.*cart routes you’ve found/i, /free.*camp/i, /Nell.*Mill/],
    ['case', /evidence.*Safiye.*Toll Fort/i, /order.*evidence/i, /Safiye.*Toll Fort/],
  ]){
    const {w,p,read,act}=camp(t);
    const first=read('opening');
    const {asks,bids}=localBoard(w,p,'grain');
    assert.notEqual(asks[3],bids[3]);
    assert.match(first,new RegExp('4 barley · Stall asks '+asks[3]+' crowns'));
    assert.match(first,/your brother Varric.*father, the king.*now he wears the crown/i);
    assert.match(first,/my cart, seven sacks of barley and a case.*we can keep one\. The guild takes the rest\./i);
    assert.equal(first.match(/the guild takes/gi)?.length,1);
    const q=conversation(w,p,'mara',context(w,p),'opening').choices.find(c=>c.key===key);
    assert.match(q.detail,before);
    const result=act({kind:'choice',choice:q.id});
    const answer=read('opening',result);
    const spoken={
      grain:/barley.*Four sacks for you.*Three for the stall.*Received 4 barley/i,
      cart:/mend the wheel.*ride home for free.*Received 3 crowns.*2 timber/i,
      case:/order.*evidence.*father’s hand.*Safiye at Toll Fort/i,
    };
    assert.match(answer,spoken[key]);assert.match(answer,road);
    assert.match(timeline(p.story)[0].text,after);
    assert.equal(p.pact,null);
  }
});

test('A promised board is visible on arrival. Taking the trout first costs the question.',t=>{
  const {w,p,read,show,act}=camp(t);
  act({kind:'choice',choice:'0.mara.rope.cart'});
  // Render the seat projection only. Server-side deadlines live in exile-plank.
  w.rules=fresh.rules;w.day=2;
  w.postTraffic={mara:{label:'Hauling timber',plank:{day:2,step:'offer',text:'Which plank?'}}};
  assert.match(read('workday',null,'mara'),/before dawn.*(?:tomorrow|day 3)/i);
  const {x,z}=residentSpot(w,'ivo');Object.assign(p,{x,z});
  w.postTraffic.ivo={label:'Mending nets',plank:{day:2,step:'give'}};
  for(let i=0;i<2;i++)encounter(w,p,'ivo',1);
  assert.match(read(null,null,'ivo'),/plank/i);
  const offered=()=>[...show('assistance',null,'ivo').matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)]
    .find(([,_,label])=>/Take \d+ trout/.test(label));
  const [,attrs,terms]=offered();
  assert.doesNotMatch(attrs,/mainBtn/);
  assert.match(terms,/plank/i);
  delete w.postTraffic.ivo.plank;
  assert.match(offered()[2],/Gift · no debt/);
});

test('Giving barley and taking timber are gifts. Narration is separate from Mara’s own words.',t=>{
  const {w,p,read,show,act}=camp(t);
  const before={...p.bag};
  assert.match(read(),/I need barley\. I can’t spare timber\..*Give 1 barley Gift · no pay.*Ask for timber.*In your pack.*3 barley/i);
  assert.doesNotMatch(read(),/A gift lowers the offer/);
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

test('A shift change refreshes an open gift and its receipt even at unchanged stock',t=>{
  const {w,p,read,act}=camp(t);
  const receipt=act({kind:'help',method:'help'});
  const page=reply=>panelStateKey(w,p,'talk',{npc:'mara',topic:'assistance',reply});
  const keys=()=>[page(),page(receipt)];
  w.postTraffic={mara:{action:'haul',label:'Hauling timber'}};
  const ready=keys();
  assert.match(read(),/Take 2 timber/);
  w.postTraffic.mara={action:'eat',label:'Eating',retryAt:w.tick+250};
  assert.doesNotMatch(read(),/Take 2 timber/);
  const busy=keys();
  assert.notEqual(busy[0],ready[0]);
  assert.notEqual(busy[1],ready[1]);
  w.postTraffic.mara.retryAt++;
  assert.notEqual(page(),busy[0]);
});

test('A gift can change the paid offer without signing it or earning any wages',t=>{
  const {w,p,read,act}=camp(t);
  const {x,z}=residentSpot(w,'oda');
  Object.assign(p,{x,z});
  w.market.hill.salve=3;
  const offer=()=>read('assistance',null,'oda');
  assert.match(offer(),/I need medicine\. I can’t spare wool\..*Give 1 medicine Gift · no pay.*Ask for wool/);
  assert.match(offer(),/Paid delivery · 78 crowns.*3 medicine.*A gift lowers the offer to 2 medicine for 40 crowns.*Review job · 78 crowns/);
  act({kind:'help',npc:'oda',method:'ask'});
  assert.match(offer(),/Asking again can cost trust.*A gift lowers the offer/);
  const before={...p.bag};
  act({kind:'help',npc:'oda',method:'help'});
  assert.deepEqual(p.bag,{...before,salve:0});
  assert.equal(w.market.hill.salve,4);
  assert.equal(p.pact,null);
  assert.equal(p.stats.trade,0);
  assert(response(w,p,'oda').favoured);
  assert.match(offer(),/Bring Oda 2 medicine.*In your pack · 0 medicine.*Review job · 40 crowns/);
  assert.doesNotMatch(offer(),/A gift lowers the offer/);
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
  assert.match(read(),/Work · 10 crowns.*Paid delivery.*Review job · 10 crowns.*Gifts/);
  assert.match(read(),/Bring Mara 2 barley.*day 3.*In your pack.*3 barley.*Ready.*Review.*10 crowns/i);
  act({kind:'contract',action:'read',day:w.day});
  const q=p.pact;
  assert.equal(q.held,0);assert.deepEqual(p.bag,before);
  const exchange=/You give 2 barley.*Mara pays 10 crowns.*In your pack · 3 barley · 15 crowns/;
  assert.match(read(),exchange);
  assert.match(read(),/Unsigned offer.*3 barley.*Ready.*accept.*commit.*refuse.*ends.*Accept job.*10 crowns.*Ask for 13.*Pass/i);
  act({kind:'contract',action:'sign',id:q.serial,price:q.wage});
  assert.equal(q.held,10);assert.deepEqual(p.bag,before);
  assert.match(read(),exchange);
  assert.match(read(),/Agreed.*2 barley.*3 barley.*Hand over goods.*Give notice/i);
  const done=act({kind:'contract',action:'deliver',id:q.serial});
  assert.equal(p.bag.grain,before.grain-2);assert.equal(p.bag.coin,before.coin+10);
  assert.match(read('assistance',done),/2 barley.*10 crowns/);
  assert.equal(p.bag.wood,before.wood);
  assert.match(read('assistance',done),/Gift offer · 2 timber · You have 4.*Stall asks .*Review gift/);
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

test('Nell’s offer and handover keep the bid, buying cost, field time and pay separate',t=>{
  const {w,p,seenPrices,acquisitions,act,read,journal}=camp(t,true);
  const {x,z}=residentSpot(w,'nell');Object.assign(p,{x,z});
  w.market.mill.herb=8;p.bag.coin=28;
  const work={kind:'contract',npc:'nell'};
  // Gifts now show their own pack counts below the paid offer.
  const terms=()=>read('assistance',null,'nell').split('Gifts')[0].split('In your pack').at(-1);
  for(const stage of ['offer','read','sign']){
    if(stage==='read')act(reviewAction(openWork(w,p,'nell'),w.day));
    if(stage==='sign')act({...work,action:'sign',price:p.pact.wage,id:p.pact.serial});
    const before=JSON.stringify(w);
    const spoken=terms();
    assert.match(spoken,/Today’s market order.*20 crowns for 2.*Job pays 3 less/);
    assert.doesNotMatch(spoken,/Job pays 3 more/,'the same alternative remains open after signing');
    assert.match(spoken,/Buy 1 13 crowns.*4 left from pay.*Purchases here count tomorrow/);
    assert.doesNotMatch(spoken,/Buy 2|Sell 1|My estimate/);
    if(stage!=='offer'){
      assert.match(journal(),/Day 1 · 10:14.*Bid for 2 14 crowns.*Buy 2 26 crowns.*Job pays 3 more.*Sell 1 7 crowns.*Buy 1 13 crowns.*4 left from pay.*Purchases here count tomorrow/);
      assert.match(journal(),/Today’s market order.*20 crowns for 2/);
    }
    assert.equal(JSON.stringify(w),before);
    assert.equal(seenPrices.size,0);
  }
  assert.equal(p.pact.held,17);
  const price=lotQuote(w,p,'mill','herb','buy',1);
  assert.equal(price.price,13);
  assert.equal(lotQuote(w,p,'mill','herb','sell',1).price,7);
  const rival=reopen(snapshot(w)),buyer=rival.players.p1;
  assert.ok(command(rival,buyer.id,price).ok);
  assert.equal(command(rival,buyer.id,{...work,action:'deliver',id:buyer.pact.serial}).ok,false);
  assert.equal(buyer.bag.coin,15);
  p.bag.herb+=2;
  acquisitions.set('herb',[{kind:'work',receipt:'w4',at:w.tick*14400,units:2,cash:0,workMs:403200}]);
  assert.match(terms(),/Ready to deliver.*Today’s market order.*20 crowns for 2.*Job pays 3 less/);
  assert.doesNotMatch(terms(),/Gathering time|0\.44|Buy 2/);
  assert.match(journal(),/Ready to deliver.*Bid for 2 14 crowns.*Buy 2 26 crowns.*Job pays 3 more.*Gathering time for 2 ≈ 0.44 crowns/);
  assert.doesNotMatch(terms(),/Buy 1|left from pay/);
  assert.equal(response(w,p,'nell').agrees,false);
  const xp=p.xp;
  const receipt=act({...work,action:'deliver',id:p.pact.serial});
  assert.equal(p.bag.coin,45);assert.equal(p.bag.herb,1);
  assert.equal(p.xp-xp,13);
  const offered=()=>read('assistance',receipt,'nell');
  assert.match(offered(),/You receive 17 crowns.*I can spare 2 barley.*\+13 XP/);
  assert.equal(p.bag.grain,3,'a spoken offer never claims the barley');
  const reserve=w.market.mill.grain;
  w.market.mill.grain=0;
  assert.doesNotMatch(offered(),/I can spare/,'withdraw a stale offer if another traveller depleted the stall');
  w.market.mill.grain=reserve;
  act({kind:'help',npc:'nell',method:'ask',units:2});
  assert.equal(p.bag.grain,5);
  assert.equal(w.market.mill.grain,reserve-2);
  assert.doesNotMatch(offered(),/I can spare/,'a claimed gift cannot remain open');
  assert.equal(lotQuote(w,p,'mill','herb','buy',1).price,12);
  assert.equal(lotQuote(w,p,'mill','herb','sell',1).price,7);
});

for(const [edition,learning,rate] of [['current',true,20],['prior',false,22]])test(edition+' · The better order pays once and ceases to compete',t=>{
  const {w,p,act,read}=camp(t,learning);
  const {x,z}=residentSpot(w,'nell');Object.assign(p,{x,z});
  w.market.mill.herb=8;p.bag.coin=28;p.bag.herb=2;
  const card=()=>read('assistance',null,'nell');
  assert.ok(card().includes('Today’s market order '+rate+' crowns for 2 Job pays '+(rate-17)+' less'));
  const order=commission(w,p,'mill');
  act({kind:'order',id:order.id});
  assert.equal(p.bag.coin,28+rate);
  assert.equal(p.bag.herb,0);
  assert.doesNotMatch(card(),/Today’s market order/);
  assert.equal(command(w,p.id,{kind:'order',id:order.id}).ok,false);
});

test('Job prices follow consecutive trades, measured by actual purse changes',t=>{
  const {w,p,act,journal}=camp(t);
  const {x,z}=residentSpot(w,'nell');Object.assign(p,{x,z});
  w.market.mill.herb=7;p.bag.coin=100;
  act({kind:'contract',npc:'nell',action:'read',day:w.day});
  for(const [stock,price] of [[7,15],[4,17],[3,19]]){
    w.market.mill.herb=stock;p.bag.herb=2;
    const card=journal(),difference=17-price;
    for(const side of ['buy','sell']){
      const copy=structuredClone(w),traveller=copy.players.p1;
      for(let i=0;i<2;i++)assert.ok(command(copy,traveller.id,lotQuote(copy,traveller,'mill','herb',side,1)).ok);
      const total=Math.abs(traveller.bag.coin-p.bag.coin);
      assert.ok(card.includes((side==='buy'?'Buy 2':'Bid for 2')+' '+total+' crowns'));
      if(side==='sell')assert.equal(total,price);
    }
    assert.ok(card.includes(difference?'Job pays 2 '+(difference>0?'more':'less'):'Same pay'));
  }
  w.market.mill.coin=0;
  assert.match(journal(),/No bid for 2.*can’t cover/);
  assert.doesNotMatch(journal(),/Job pays|Same pay/);
});

test('Only my dated readings can quote the far end of a job, even on the day I left',t=>{
  const {w,p,act,journal,seenPrices}=camp(t);
  p.bag.grain=0;p.bag.coin=50;
  act({kind:'contract',action:'read',day:1});
  act({kind:'contract',action:'sign',id:p.pact.serial,price:p.pact.wage});
  const note=localBoard(w,p,'grain');
  seenPrices.set('grain',new Map([['camp',note]]));
  const {x,z}=PLACES.mill;Object.assign(p,{x,z});
  const cost=lotQuote(w,p,'mill','grain','buy',2).price;
  const source=()=>journal().split('In your pack').at(-1).split('Your pay')[0];
  const here=source();
  assert.match(here,/Greywood Camp · Seen day 1.*Bid for 2 2 crowns.*Buy 2 6 crowns.*Barley Mill · Day 1 · 08:00/);
  assert.ok(here.includes('Buy 2 '+cost+' crowns '+(10-cost)+' left from pay'));
  assert.doesNotMatch(here,/Job pays|market order|count tomorrow/);
  w.market.camp.grain=0;w.market.camp.coin=0;
  assert.equal(source(),here);
  seenPrices.set('grain',new Map([['mill',{...localBoard(w,p,'grain')}]]));
  const {x:a,z:b}=PLACES.camp;Object.assign(p,{x:a,z:b});
  const atCamp=source();
  assert.match(atCamp,/No bid for 2.*Sold out.*Barley Mill · Seen day 1/);
  assert.ok(atCamp.includes('2 for '+cost+' crowns'));
  const old=seenPrices.get('grain').get('mill');
  w.market.mill.grain=0;
  assert.equal(source(),atCamp);
  delete old.asks;
  assert.doesNotMatch(source(),/Seen day/,'A unit price cannot reconstruct a second purchase');
  old.asks=[1,2];old.day=2;
  assert.doesNotMatch(source(),/Seen day/,'No future notes');
});

test('Local stock, cash, delivery eligibility and the deadline govern the comparison',t=>{
  const {w,p,act,journal,read}=camp(t);
  const {x,z}=residentSpot(w,'nell');Object.assign(p,{x,z});
  const job={kind:'contract',npc:'nell'};
  w.market.mill.herb=8;
  act({...job,action:'read',day:1});
  const card=()=>read('assistance',null,'nell');
  p.bag.coin=11;
  assert.match(card(),/Buy 1 13 crowns Short 2 crowns/);
  assert.doesNotMatch(card(),/left from pay/);
  w.market.mill.coin=17;
  assert.doesNotMatch(card(),/market order/,'The market can cover the job but not the separate order');
  assert.match(card(),/Stall pays 14 crowns for 2.*Job pays 3 more/);
  act({...job,action:'sign',id:p.pact.serial,price:p.pact.wage});
  w.market.mill.herb=1;p.bag.coin=50;
  assert.match(card(),/No bid for 2.*Buy 1 15 crowns.*2 left from pay/);
  assert.match(journal(),/No bid for 2.*Only 1 for sale.*Buy 1 15 crowns.*2 left from pay/);
  assert.doesNotMatch(card(),/Buy 2|Sell 1|Job pays|can’t cover/);
  w.day=2;w.tick=w.dayLength;
  assert.match(card(),/Purchases here won’t count in time/);
  assert.doesNotMatch(card(),/left from pay|count tomorrow/);
  act(lotQuote(w,p,'mill','herb','buy',1));
  assert.match(journal(),/1 counts.*You need 1 more today.*Sold out/);
  assert.equal(command(w,p.id,{...job,action:'deliver',id:p.pact.serial}).ok,false);
});

test('Spending local purchases can increase the imports needed today. The card and bearing agree.',t=>{
  const {w,p,act,journal}=camp(t);
  p.bag.coin=50;p.bag.grain=0;
  act({kind:'contract',action:'read',day:1});
  act({kind:'contract',action:'sign',id:p.pact.serial,price:p.pact.wage});
  act(lotQuote(w,p,'camp','grain','buy',2));
  assert.match(journal(),/0 count.*You need 2 more today.*Enough in your pack tomorrow/);
  act({kind:'help',method:'help'});
  assert.equal(p.bag.grain,1);
  assert.match(journal(),/0 count.*You need 3 more today/);
  const goal=currentGoal(w,p,'agreement',null,null,true);
  assert.match(goal.text,/Need 3/);
  const {x,z}=PLACES.mill;Object.assign(p,{x,z});
  const bill=lotQuote(w,p,'mill','grain','buy',3);
  assert.ok(journal().includes('Buy 3 '+bill.price+' crowns'));
  act(bill);
  assert.equal(deliveryStock(p,'camp','grain'),2);
  assert.match(journal(),/Ready to deliver/);
});

for(const [npc,[,key]] of Object.entries(roster)){
  for(const units of [2,3])test(npc+' · '+units+' goods, '+(units===3?'negotiated':'base')+' pay in escrow, empty till',t=>{
    const {w,p,act,read,journal}=camp(t),{x,z,site}=residentSpot(w,npc);Object.assign(p,{x,z});
    w.market[site][key]=units===3?3:7;
    p.bag[key]=units;p.bag.coin=200;
    const job={kind:'contract',npc};
    act({...job,action:'read',day:w.day});
    const q=p.pact;
    assert.equal(q.units,units);
    const card=()=>read('assistance',null,npc);
    const ask=lotQuote(w,p,site,key,'buy',units).price,bid=lotQuote(w,p,site,key,'sell',units).price;
    const daily=commission(w,p,site);
    const order=daily?.key===key&&daily.amount===units&&daily.reward>bid;
    const alternative=(order?'Today’s market order '+daily.reward:'Stall pays '+bid)+' crowns for '+units;
    assert.ok(card().includes(alternative),npc+' sees the strongest bid for this lot');
    assert.doesNotMatch(card(),/My estimate|Buy [23]/);
    assert.ok(journal().includes('Bid for '+units+' '+bid+' crowns Buy '+units+' '+ask+' crowns'),npc);
    w.market[site].coin=units===3?q.raise:q.wage;
    act({...job,action:units===3?'raise':'sign',id:q.serial,price:w.market[site].coin});
    assert.equal(w.market[site].coin,0);
    assert.equal(q.held,units===3?q.raise:q.wage);
    assert.ok(card().includes(q.name+' pays '+q.held+' crowns.'),npc+' identifies the payer and full escrow');
    assert.match(card(),/No bid for .*Hand over goods/);
    act({...job,action:'deliver',id:q.serial});
    assert.equal(p.bag.coin,200+q.held);
  });
}

test('Prefer a fresh personal source to a report or an old bargain. A paid receipt covers its own quantity.',t=>{
  const {w,p,journal,act,seenPrices,acquisitions}=camp(t);
  w.day=9;w.tick=(w.day-1)*w.dayLength;
  p.bag.grain=1;
  act({kind:'contract',action:'read',day:w.day});
  const note=(site,day,buy,extra)=>[site,{site,day,buy,asks:[buy],bids:[],...extra}];
  seenPrices.set('grain',new Map([note('mill',1,1),note('fort',9,3,{trade:'wagon'}),note('hill',8,4)]));
  assert.doesNotMatch(journal(),/My estimate/,'The dispatch cannot serve as the second observation');
  acquisitions.set('grain',[{kind:'buy',receipt:'b1',at:w.tick*14400,units:1,cash:4,workMs:0}]);
  const known=journal();
  assert.match(known,/Lambing Hill · Seen day 8 · 1 for 4 crowns.*Last purchase · 1 for 4 crowns/);
  assert.doesNotMatch(known,/Barley Mill · Seen|Toll Fort · Seen|Last purchase · 2|Gathering time/);
  seenPrices.get('grain').delete('fort');
  assert.equal(journal(),known);
});
