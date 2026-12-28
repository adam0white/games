import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { goods } from '../experiments/exile/frontier/progress.js';
import { quote, TRADE_SITES, openSlip, lotQuote, resale } from '../experiments/exile/frontier/economy.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { PLACES, SITES_LIST, distance } from '../experiments/exile/frontier/valley.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { project } from '../experiments/exile/frontier/protocol.js';

function start(){
  const w=createWorld({seed:87201,difficulty:'hearth'});
  return {w,p:addPlayer(w,'p1')};
}
const trade={layer:'trade'};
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
test('all unit prices and stocks are the actual offers, including empty or unfunded stalls',()=>{
  const {w,p}=start();
  w.market.fort.coin=0;w.market.mill.grain=0;
  p.skills.push('factor','bargain');
  const before=JSON.stringify(w);
  for(const good of goods)for(const metric of ['buy','sell','stock']){
    const m=mapReading(w,p,{...trade,good,metric});
    assert.deepEqual(m.sites.map(s=>s.id).sort(),TRADE_SITES.toSorted());
    for(const site of TRADE_SITES){
      const q=quote(w,p,site,good);
      assert.equal(m.values[site],
        metric==='sell'&&q.sell>q.coin||metric==='buy'&&!q.stock?'–':String(q[metric]));
    }
    if(m.load)assert.equal(m.load.bill.key,good);
  }
  assert.equal(JSON.stringify(w),before);
});
test('a trader can sell to a second seat while I read. The old buyer and price must not silently change',()=>{
  const {w,p}=start(),other=addPlayer(w,'p2');
  const seen=project(w,'p1');
  const initial=mapReading(seen,seen.players.p1,trade);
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
  assert.notEqual(panelStateKey(fresh,fresh.players.p1,'map'),old);
  assert.equal(mapReading(fresh,fresh.players.p1,{...trade,selected:to}).selected,to);
  const before=JSON.stringify(w);
  assert.equal(command(w,'p1',purchase).ok,false);
  assert.equal(JSON.stringify(w),before);
});
test('a route buys a physical load once. An active route resumes on the right good and survives saving',()=>{
  const {w,p}=start(),peer=addPlayer(w,'p2');
  const {bill,to,revenue}=mapReading(w,p,trade).load,stock=p.bag[bill.key],coins=p.bag.coin;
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
  assert.doesNotMatch(overland({w:saved,p:q},active),/loadRoute/);
  Object.assign(q,{x:PLACES[to].x,z:PLACES[to].z});
  assert.equal(command(saved,q.id,lotQuote(saved,q,to,bill.key,'sell',bill.amount)).ok,true);
  assert.equal(q.bag.coin,coins+revenue-bill.price);
  assert.equal(openSlip(q),null);
});
