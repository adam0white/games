import assert from 'node:assert/strict';
import test from 'node:test';
import { openValley, fresh, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { findSpace, PLACES } from '../experiments/exile/frontier/valley.js';
import { dockAt, CROSSING_TICKS } from '../experiments/exile/frontier/navigation.js';
import { portLedger, settlePort, restock } from '../experiments/exile/frontier/coast.js';
import { observePrices } from '../experiments/exile/frontier/seen-prices.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { pricePage, quayTable } from '../experiments/exile/frontier/stall.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { seaObjective } from '../experiments/exile/frontier/sailing-guide.js';

function straits(rules=fresh){
  const w=openValley({seed:634679538,difficulty:'hearth',...rules});
  for(const id of ['p1','p2']){
    const p=addPlayer(w,id),q=PLACES.harbour;
    Object.assign(p,findSpace(w,q.x,q.z));
    assert.ok(command(w,id,{kind:'passage',ticks:CROSSING_TICKS}).ok);
  }
  for(let i=0;i<CROSSING_TICKS;i++)tick(w);
  const {p1,p2}=w.players;
  assert.equal(dockAt(p1)?.id,'roads');
  assert.equal(dockAt(p2)?.id,'roads');
  return {w,p1,p2};
}
const total=w=>Object.values(w.ports).reduce((n,p)=>n+p.coin,0)+
  Object.values(w.players).reduce((n,p)=>n+p.bag.coin+(p.cargo?.fee||0),0);
const sell=(w,p,key)=>{
  const {bid,n}=portLedger(w,p,'roads').items.find(i=>i.key===key);
  return {kind:'quaytrade',method:'sell',key,id:'roads',day:w.day,price:bid,stock:n};
};
function refuse(w,p,a){
  const before=JSON.stringify(w);
  assert.equal(command(w,p.id,a).ok,false);
  assert.equal(JSON.stringify(w),before);
}

test('Two households compete for one open bid. The signed crate and its fee stay separate.',()=>{
  const {w,p1,p2}=straits();
  const port=w.ports.roads,start=total(w),bread=p1.bag.bread;
  const {run}=portLedger(w,p1,'roads');
  assert.ok(command(w,p1.id,{kind:'quaytrade',id:'roads',method:'load',day:w.day,to:run.to}).ok);
  const cargo=structuredClone(p1.cargo);
  assert.doesNotMatch(seaObjective(w,p1).text,/take a crate/);
  const a=sell(w,p1,'bread');
  const before=panelStateKey(w,p2,'quay');
  refuse(w,p1,{...a,price:a.price+1});
  refuse(w,p1,{...a,day:a.day-1});
  refuse(w,p1,{...a,stock:2});
  refuse(w,p1,{...a,id:'green'});
  refuse(w,p1,{...a,key:'rope'});
  assert.ok(command(w,p1.id,a).ok);
  assert.notEqual(panelStateKey(w,p2,'quay'),before);
  assert.equal(port.stock.bread,4);
  assert.equal(p1.bag.bread,bread-1);
  assert.equal(p1.bag.coin,p2.bag.coin+a.price);
  assert.equal(total(w),start);
  assert.deepEqual(p1.cargo,cargo);
  assert.deepEqual(forSeat(w,p1.id).players.p1.pendingPractice,['trade']);
  assert.equal(forSeat(w,p2.id).players.p1.pendingPractice,undefined);
  refuse(w,p2,a);
  const saved=reopen(snapshot(w));
  assert.equal(total(saved),start);
  assert.deepEqual(saved.players.p1.cargo,cargo);
  refuse(saved,saved.players.p2,a);
  restock(saved);
  assert.equal(saved.ports.roads.stock.bread,3);
  assert.ok(sell(saved,saved.players.p2,'bread').price);
});

test('An empty till, a signed job, a tracked load and an earlier edition each prevent sale',()=>{
  const {w,p1:p}=straits();
  p.bag.bread=1;
  const a=sell(w,p,'bread');
  w.ports.roads.coin=a.price-1;
  refuse(w,p,a);
  w.ports.roads.coin=a.price;
  p.pact={site:'hill',key:'bread',units:1,held:40};
  refuse(w,p,a);
  p.pact=null;p.tradeSlip={key:'bread',amount:1,sold:0,to:'mill'};
  refuse(w,p,a);
  delete p.tradeSlip;
  assert.ok(command(w,p.id,a).ok);
  assert.equal(w.ports.roads.coin,0);
  const old=straits({lived:true});
  refuse(old.w,old.p1,a);
  assert.match(quayTable({w:old.w,p:old.p1},portLedger(old.w,old.p1,'roads')),/only sells/);
});

test('Every accepted import costs more to buy back, even with both discounts',()=>{
  const {w,p1,p2}=straits();
  p2.skills.push('bargain');p2.straits={ending:{ending:'charter'}};
  let quotes=0;
  for(const id of Object.keys(ISLANDS)){
    for(const {key,local} of portLedger(w,p1,id).items){
      if(local)continue;
      for(let stock=0;stock<4;stock++){
        w.ports[id].stock[key]=stock;w.ports[id].coin=200;
        p1.bag[key]=1;
        const {bid}=portLedger(w,p1,id).items.find(i=>i.key===key);
        assert.ok(settlePort(w,p1,id,{key,stock,method:'sell',day:w.day,price:bid}).ok);
        const after=portLedger(w,p2,id).items.find(i=>i.key===key);
        assert.ok(after.price>bid,[id,key,stock,bid,after.price].join(' '));
        quotes++;
      }
    }
  }
  assert.equal(quotes,80);
});

test('Knowing an island and opening its stall are different. Dated prices do not follow distant trades.',()=>{
  const {w,p1:p,p2}=straits(),seenPrices=new Map(),panel={page:'prices',good:'bread'};
  const app={w,p,panel,seenPrices};
  const compare=()=>pricePage(app);
  assert.doesNotMatch(compare(),/South Roads/);
  observePrices({...app,panel:{page:'quay'}},{ownerDocument:{}});
  assert.equal(seenPrices.size,5);
  const before=compare();
  assert.match(before,/South Roads.*Noted Day 1 · Stock 3/);
  assert.doesNotMatch(before,/Orchard Priory/);
  assert.ok(command(w,p2.id,sell(w,p2,'bread')).ok);
  assert.equal(compare(),before);
  observePrices({...app,panel:{page:'quay'}},{ownerDocument:{}});
  assert.match(compare(),/South Roads.*Stock 4.*No buyer/);
});

test('A recorded pier ask can explain both legs of the free ferry without becoming a road or a live quote',()=>{
  const w=openValley({seed:1,difficulty:'hearth',...fresh}),p=addPlayer(w,'p1');
  Object.assign(p,findSpace(w,PLACES.harbour.x,PLACES.harbour.z));
  const seenPrices=new Map(),app={w,p,seenPrices};
  const copy=page=>observePrices({...app,panel:{page}},{ownerDocument:{}});
  const view=good=>pricePage({...app,panel:{good}});
  function ferry(kind){
    assert.ok(command(w,p.id,{kind,id:'roads',ticks:CROSSING_TICKS}).ok);
    for(let i=0;i<CROSSING_TICKS;i++)tick(w);
  }
  copy('market');
  ferry('passage');
  assert.doesNotMatch(view('coal'),/South Roads|Resell 1/);
  copy('quay');
  const pier=view('coal');
  assert.ok(pier.indexOf('Open stall')<pier.indexOf('Long Quay'),'the dock comes before a better distant bid');
  assert.match(pier,/Long Quay.*Noted Day 1.*Resell 1 there · Profit 8 crowns/);
  assert.match(pier,/South Roads.*Noted Day 1 · Stock 3.*Open stall/);
  assert.doesNotMatch(pier,/data-local-price|data-do="act"|data-do="pin"|loadRoute/);
  ferry('packet');
  const route=view();
  assert.match(route,/Bring charcoal here.*South Roads asked 10 crowns for one on Day 1.*Long Quay offers 18 crowns now/);
  assert.match(route,/free ferry.*30 game minutes each way/);
  assert.doesNotMatch(route,/Visit another stall|road-roads|road-harbour|loadRoute/);
  w.ports.roads.stock.coal=0;
  assert.equal(view(),route);
  p.bag.coin=9;
  assert.doesNotMatch(view(),/Bring charcoal here|Visit another stall/);
  p.bag.coin=15;
  w.market.harbour.coin=0;
  assert.doesNotMatch(view(),/Bring charcoal here/);
  Object.assign(p,{x:PLACES.camp.x,z:PLACES.camp.z});
  seenPrices.clear();
  const west={site:'light',day:1,buy:6,sell:0,stock:16,bids:[]};
  seenPrices.set('coal',new Map([['light',west]]));
  assert.match(view(),/Westlight asked 6 crowns.*Sail.*Westlight.*road-harbour/);
  assert.doesNotMatch(view(),/road-light|loadRoute/);
});

test('At the receiving pier a sealed crate can close the bid for a spare rope',t=>{
  const {w,p1:p}=straits(),{run}=portLedger(w,p,'roads'),id=run.to;
  const original=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:key=>key==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  function read(){
    const world=forSeat(w,p.id);
    renderPanel({w:world,p:world.players[p.id],panel:{page:'quay'}},true);
    return host.innerHTML.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
  }
  const act=a=>assert.ok(command(w,p.id,{kind:'quaytrade',...a}).ok);
  act({id:'roads',method:'load',to:id,day:w.day});
  act({id:'roads',method:'buy',key:'rope',day:w.day,price:8,stock:14});
  assert.match(read(),/Crate for .*2 rope/);
  assert.doesNotMatch(read(),/Unloading/);
  // Stage arrival with the same two imports left as on day two.
  Object.assign(p,ISLANDS[id].dock);
  const port=w.ports[id];
  port.stock.rope=2;
  const warning=/Unloading ends the bid of 9 crowns for your rope/;
  assert.match(read(),warning);
  const coins=port.coin;
  port.coin=8;
  assert.doesNotMatch(read(),/Unloading/);
  port.coin=coins;
  p.tradeSlip={key:'rope',amount:1,sold:0,to:'mill'};
  assert.doesNotMatch(read(),/Unloading/);
  delete p.tradeSlip;
  port.stock.rope=1;
  assert.match(read(),/Unloading may lower the bid of 9 crowns/);
  port.stock.rope=2;
  const crate={id,method:'deliver',from:'roads',day:w.day,price:portLedger(w,p,id).payout};
  const own={id,method:'sell',key:'rope',stock:2,price:9,day:w.day};
  const other=reopen(snapshot(w)),op=other.players[p.id];
  assert.ok(command(other,op.id,{kind:'quaytrade',...crate}).ok);
  refuse(other,op,{kind:'quaytrade',...own});
  assert.equal(op.bag.rope,1);
  act(own);
  assert.doesNotMatch(read(),/Unloading/);
  act(crate);
  assert.equal(p.bag.coin,op.bag.coin+9);
  assert.equal(p.bag.rope,0);
  assert.equal(port.stock.rope,5);
});
