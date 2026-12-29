import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { goods } from '../experiments/exile/frontier/progress.js';
import { quote, TRADE_SITES, openSlip, lotQuote, resale } from '../experiments/exile/frontier/economy.js';
import { localPrice, recordedBid, rememberedRoutes } from '../experiments/exile/frontier/price-book.js';
import { marketPage, pricePage } from '../experiments/exile/frontier/stall.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { PLACES, SITES_LIST, distance } from '../experiments/exile/frontier/valley.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { project } from '../experiments/exile/frontier/protocol.js';

function start(){
  const w=createWorld({seed:87201,difficulty:'hearth'});
  return {w,p:addPlayer(w,'p1')};
}
const trade={layer:'trade'};
function copied(w,p,sites=['fort'],keys=['grain']){
  return new Map(keys.map(key=>[key,new Map(sites.map(site=>{
    const {x,z}=PLACES[site];
    return [site,localPrice(w,{...p,x,z},key)];
  }))]));
}
test('the Places map respects the actual road, scale and water, without discovering a settlement',()=>{
  const {w,p}=start();
  const before=JSON.stringify(w);
  const map=mapReading(w,p,{},{site:'mill'});
  assert.equal(map.sites.length,SITES_LIST.length);
  assert.equal(map.selected,'mill');assert.equal(map.trade,false);
  const walk=map.route.points.slice(1).reduce((sum,q,i)=>sum+distance(q,map.route.points[i]),0);
  assert.equal(map.route.meters,walk);
  assert.ok(walk>distance(p,PLACES.mill)+80);
  assert.equal(map.route.water.name,'King’s Ford');
  const markup=overland({w,p},map);
  assert.match(markup,/By road/);assert.match(markup,/Walk/);assert.match(markup,/Ride/);
  assert.doesNotMatch(markup,/loadRoute|mapGood|Cart now/);
  assert.equal(JSON.stringify(w),before);
});
test('Only a local or copied board can supply prices and stocks. Inspecting every map label discovers nothing.',()=>{
  const {w,p}=start();
  w.market.fort.coin=0;w.market.mill.grain=0;
  p.skills.push('factor','bargain');
  const before=JSON.stringify(w),seen=copied(w,p,TRADE_SITES,goods);
  for(const good of goods)for(const metric of ['buy','sell','stock']){
    const blank=mapReading(w,p,{...trade,good,metric});
    const m=mapReading(w,p,{...trade,good,metric},null,seen);
    assert.deepEqual(m.sites.map(s=>s.id).sort(),TRADE_SITES.toSorted());
    for(const site of TRADE_SITES){
      const q=quote(w,p,site,good);
      if(site!=='camp'){
        assert.equal(blank.values[site],'?');
        const selected=mapReading(w,p,{...trade,good,metric,selected:site});
        assert.deepEqual(selected.quote,{site,unknown:true});
        assert.equal(selected.load,undefined);
      }
      assert.equal(m.values[site],
        metric==='sell'&&q.sell>q.coin||metric==='buy'&&!q.stock?'–':String(q[metric]));
    }
    if(m.load)assert.equal(m.load.bill.key,good);
  }
  assert.equal(JSON.stringify(w),before);
});
test('a trader can sell to a second seat while I read. The old buyer and price must not silently change',()=>{
  const {w,p}=start(),other=addPlayer(w,'p2');
  const seen=project(w,'p1'),book=copied(w,p);
  const initial=mapReading(seen,seen.players.p1,trade,null,book);
  const {bill,to,revenue}=initial.load;
  const purchase={...bill,to,estimate:revenue};
  assert.equal(initial.values[to],'+'+(revenue-bill.price));
  assert.match(overland({w:seen,p:seen.players.p1},initial),/Buy &amp; mark|Buy & mark/);
  const old=panelStateKey(seen,seen.players.p1,'map');
  Object.assign(other,{x:PLACES[to].x,z:PLACES[to].z});
  other.bag[bill.key]=6;
  const sell=lotQuote(w,other,to,bill.key,'sell',6);
  assert.ok(sell);
  assert.equal(command(w,'p2',sell).ok,true);
  assert.notEqual(resale(w,p,to,bill.key,bill.amount),revenue);
  const fresh=project(w,'p1');
  assert.equal(panelStateKey(fresh,fresh.players.p1,'map'),old);
  const updated=mapReading(fresh,fresh.players.p1,{...trade,selected:to},null,book);
  assert.equal(updated.selected,to);
  assert.deepEqual(updated.load,initial.load);
  const before=JSON.stringify(w);
  const legacy={...purchase};delete legacy.notedDay;
  assert.equal(command(w,'p1',legacy).ok,false,'an old exact offer still rejects repricing');
  assert.equal(JSON.stringify(w),before);
  assert.equal(command(w,'p1',purchase).ok,true,'a remembered bid commits only the local purchase');
  assert.equal(p.tradeSlip.estimate,revenue);
});
test('a route buys a physical load once. An active route resumes on the right good and survives saving',()=>{
  const {w,p}=start(),peer=addPlayer(w,'p2');
  const {bill,to,revenue}=mapReading(w,p,trade,null,copied(w,p)).load,stock=p.bag[bill.key],coins=p.bag.coin;
  const press={...bill,to,estimate:revenue};
  assert.equal(command(w,p.id,press).ok,true);
  assert.equal(p.bag.coin,coins-bill.price);
  assert.equal(p.bag[bill.key],stock+bill.amount);
  assert.equal(command(w,p.id,press).ok,false);
  assert.equal(project(w,peer.id).players[p.id].tradeSlip,undefined);
  const saved=restore(JSON.stringify(w)),q=saved.players.p1;
  assert.ok(openSlip(q));
  const active=mapReading(saved,q,trade);
  assert.equal(active.selected,to);assert.equal(active.good,bill.key);
  const resumed=overland({w:saved,p:q},active);
  assert.equal(active.values[to],'?','a load receipt does not restore the whole board');
  assert.match(resumed,new RegExp('Original estimate · .* for '+revenue+' crowns · Day '+bill.notedDay));
  assert.doesNotMatch(resumed,/loadRoute|mapQuotes/);
  Object.assign(q,{x:PLACES[to].x,z:PLACES[to].z});
  assert.equal(command(saved,q.id,lotQuote(saved,q,to,bill.key,'sell',bill.amount)).ok,true);
  assert.equal(q.bag.coin,coins+revenue-bill.price);
  assert.equal(openSlip(q),null);
});

test('A market with an empty purse never funds an extra unit. No remote change leaks into estimates, notes or map.',()=>{
  const {w,p}=start();
  assert.deepEqual(rememberedRoutes(w,p),[]);
  w.market.fort.coin=resale(w,p,'fort','grain',2);
  const seenPrices=copied(w,p),record=seenPrices.get('grain').get('fort');
  assert.deepEqual(record.bids,[5,9]);
  const panel={...trade,good:'grain',selected:'fort'},app={w,p,panel,seenPrices};
  const view=()=>[marketPage(app),pricePage(app),pricePage({...app,panel:{}}),overland(app,mapReading(w,p,panel,null,seenPrices))];
  const before=view(),[plan]=rememberedRoutes(w,p,seenPrices);
  assert.equal(plan.bill.amount,2);
  assert.equal(plan.revenue,9);
  Object.assign(w.market.fort,{coin:0,grain:200});
  assert.deepEqual(view(),before);
  const action={...plan.bill,to:plan.to,estimate:plan.revenue};
  const money=p.bag.coin;
  assert.ok(command(w,p.id,action).ok);
  assert.equal(p.bag.coin,money-plan.bill.price);
  const tracked=view();
  Object.assign(w.market.fort,{coin:99,grain:9});
  assert.deepEqual(view(),tracked);
  Object.assign(p,{x:PLACES.fort.x,z:PLACES.fort.z});w.market.fort.coin=0;
  assert.match(marketPage(app),/No full bid/);
  assert.equal(lotQuote(w,p,'fort','grain','sell',2),null);
  w.market.fort.coin=99;
  const sale=lotQuote(w,p,'fort','grain','sell',2);
  assert.notEqual(sale.price,plan.revenue);
  const sold=command(w,p.id,sale);
  assert.equal(sold.margin,sale.price-plan.bill.price);
  assert.equal(p.tradeSlip.earned,sale.price);
});

test('A dated plan cannot change the source charge, the XP award or any eventual payout',()=>{
  const {w,p}=start(),{bill,to,revenue}=rememberedRoutes(w,p,copied(w,p))[0];
  const buy={...bill,to,estimate:revenue};
  for(const change of [{notedDay:0},{notedDay:'1'},{notedDay:1.5},{notedDay:2},{to:'nowhere'},{to:bill.site},
    {estimate:bill.price},{estimate:9999},{price:1},{side:'sell'}]){
    const before=JSON.stringify(w);
    assert.equal(command(w,p.id,{...buy,...change}).ok,false);
    assert.equal(JSON.stringify(w),before);
  }
  const result=estimate=>{
    const world=structuredClone(w),me=world.players[p.id];
    assert.ok(command(world,me.id,{...buy,estimate}).ok);
    Object.assign(me,{x:PLACES[to].x,z:PLACES[to].z});
    const sale=lotQuote(world,me,to,bill.key,'sell',bill.amount);
    const sold=command(world,me.id,sale);
    return [sold,me.bag,me.xp,me.stats,me.tradeSlip.earned];
  };
  assert.deepEqual(result(revenue),result(revenue+1));
});

test('A first purchase with a dated load exports and replays without exporting the private boards',async()=>{
  const {settle,choose,replay}=await import('../experiments/exile/hf/playback.js');
  const {exported,readJourney}=await import('../experiments/exile/frontier/record.js');
  const session=settle({seed:87201,difficulty:'hearth'}),{w,record}=session,p=w.players.p1;
  const seen=copied(w,p),[{bill,to,revenue}]=rememberedRoutes(w,p,seen);
  assert.equal(recordedBid(seen,bill,to,revenue),true);
  assert.equal(recordedBid(seen,bill,to,revenue+1),false);
  assert.equal(recordedBid(seen,{...bill,amount:bill.amount+1},to,revenue),false);
  assert.equal(recordedBid(seen,{...bill,notedDay:2},to,revenue),false);
  assert.ok((await choose(session,{...bill,to,estimate:revenue})).ok);
  const action=record.moves[0][1];
  assert.equal(action.firstReceipt,true);
  assert.equal(action.notedDay,1);
  assert.equal(Object.keys(action).length,11);
  const data=exported(w,record);
  assert.doesNotMatch(data,/seenPrices|rememberPrices|notebook/);
  const loaded=await replay(readJourney(data),async()=>{});
  assert.deepEqual(loaded.w.players.p1.tradeSlip,p.tradeSlip);
  assert.deepEqual(loaded.w.players.p1.purchases,p.purchases);
  const invalid=structuredClone(w);invalid.players.p1.tradeSlip.notedDay=w.day+1;
  assert.throws(()=>restore(JSON.stringify(invalid)));
});

test('At Bell Ferry a copied asking price can suggest the trip back, never a remote purchase',()=>{
  const w=createWorld({seed:1347552443,difficulty:'hearth',full:true,lived:true});
  const p=addPlayer(w,'p1'),seenPrices=copied(w,p,['camp'],goods);
  Object.assign(p,{x:PLACES.crossing.x,z:PLACES.crossing.z});
  assert.deepEqual(rememberedRoutes(w,p,seenPrices),[]);
  const view=()=>pricePage({w,p,panel:{},seenPrices});
  const before=view();
  assert.match(before,/Bring timber here/);
  assert.match(before,/Greywood Camp asked 4 crowns for one on Day 1/);
  assert.match(before,/Bell Ferry offers 5 crowns now/);
  assert.match(before,/data-value="road-camp"/);
  assert.doesNotMatch(before,/loadRoute|Visit another stall/);
  w.market.camp.wood=0;
  assert.equal(view(),before);
  w.market.crossing.coin=0;
  assert.doesNotMatch(view(),/Bring timber here/);
  w.market.crossing.coin=50;
  p.bag.coin=3;
  assert.doesNotMatch(view(),/Bring timber here/);
  p.bag.coin=18;
  seenPrices.clear();
  assert.match(view(),/Visit another stall/);
  assert.doesNotMatch(view(),/Greywood Camp asked/);
});
