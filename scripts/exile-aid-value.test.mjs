import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { fresh, openValley } from '../experiments/exile/hf/host.js';
import { dashboard } from '../experiments/exile/frontier/wayfinding.js';
import { stationPoint } from '../experiments/exile/frontier/valley.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { portLedger } from '../experiments/exile/frontier/coast.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

function session(t){
  const w=openValley({seed:258,difficulty:'winter',...fresh}),p=addPlayer(w,'p1');
  const nodes={},before=globalThis.document;
  globalThis.document={getElementById:id=>nodes[id]??={style:{},dataset:{},querySelectorAll:()=>[],querySelector:()=>null}};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document;});
  const app={w,p,touch:true,choices:[],cycleIndex:0,control:{yaw:0},settings:{get:()=>'0'},
    view:{project:()=>({visible:false})},seenPrices:new Map()};
  const note=(key,buy)=>app.seenPrices.set(key,new Map([['camp',{site:'camp',day:1,buy,sell:2}]]));
  return {app,w,p,nodes,note};
}

test('Refuge aid reads only the selected supply and preserves the prompt',t=>{
  const {app,w,p,nodes,note}=session(t);
  const hud=dashboard(app);
  const read=()=>{hud.draw(0,true);return nodes.popup.innerHTML;};
  function select(method){
    const i=app.choices.findIndex(q=>q.method===method);
    assert.notEqual(i,-1);
    hud.cycle(i-app.cycleIndex);
    return hud.selected();
  }
  for(const [site,who] of [['mine','Ferrin'],['ruins','Sedge']]){
    Object.assign(p,stationPoint(site,plan(w.seed,site).stations.find(q=>q.id==='worker')));
    assert.equal(read(),'');
    const selected=select('bread');
    const buttons=nodes.actions.innerHTML;
    assert.equal(selected.label,'Give '+who+' 1 flatbread');
    assert.equal(read(),'');
    note('bread',8);
    assert.match(read(),/Flatbread · Last shop price 8 crowns/);
    w.market.camp.bread=0;
    assert.match(read(),/Last shop price 8 crowns/);
    assert.equal(nodes.actions.innerHTML,buttons);
    assert.deepEqual(hud.selected(),selected);
    p.tradeSlip={key:'bread',amount:1,sold:0,to:'mine'};
    assert.match(read(),/Uses 1 flatbread.*Tracking ends/);
    p.tradeSlip=null;
    note('salve',12);
    assert.equal(select('salve').method,'salve');
    assert.match(read(),/Medicine · Last shop price 12 crowns/);
    p.hunger=10;
    assert.match(read(),/Starving/);
    p.hunger=80;
    assert.equal(select('guide').method,'guide');
    assert.equal(read(),'');
    app.seenPrices.clear();
  }
  const before=p.bag.bread;
  const {kind,id,method}=select('bread');
  assert.ok(command(w,p.id,{kind,id,method}).ok);
  assert.equal(p.bag.bread,before-1);
  assert.equal(read(),'');
});

test('Freight names and values the daily loaf separately from the sealed goods and fee',t=>{
  const {app,w,p,nodes,note}=session(t);
  Object.assign(p,ISLANDS.roads.dock);
  p.straits={ending:{ending:'commons',generation:1,day:1}};
  const read=()=>{
    renderPanel({...app,panel:{page:'quay'}});
    return nodes.panel.innerHTML.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').split('Freight office')[1].split('Quayside stall')[0];
  };
  const {run}=portLedger(w,p,'roads'),{from,to,day,fee}=run;
  const act=(id,method,terms)=>command(w,p.id,{kind:'quaytrade',id,day,method,...terms});
  assert.match(read(),/and 1 flatbread\. No deposit/);
  note('bread',8);
  note('rope',20);
  const quote=fee+' crowns and 1 flatbread (Last shop price 8 crowns)';
  assert.ok(read().includes(quote));
  const {coin,bread,rope}=p.bag;
  assert.ok(act(from,'load',{to}).ok);
  assert.match(read(),/Return crate · no pay/);
  assert.ok(act(from,'return',{from}).ok);
  assert.deepEqual([p.bag.coin,p.bag.bread,p.bag.rope],[coin,bread,rope]);
  assert.ok(act(from,'load',{to}).ok);
  Object.assign(p,ISLANDS[to].dock);
  assert.ok(read().includes(quote));
  assert.doesNotMatch(read(),/20 crowns/);
  assert.ok(act(to,'deliver',{from,price:fee}).ok);
  assert.deepEqual([p.bag.coin,p.bag.bread,p.bag.rope],[coin+fee,bread+1,rope]);
  // The next sealed cargo itself contains bread, with no second reward.
  assert.match(read(),/Deliver 2 flatbread for \d+ crowns\. No deposit/);
  assert.doesNotMatch(read(),/and 1 flatbread|Last shop price/);
});
