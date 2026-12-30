import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { goods } from '../experiments/exile/frontier/progress.js';
import { quote, TRADE_SITES, openSlip, lotQuote, resale } from '../experiments/exile/frontier/economy.js';
import { localPrice, recordedBid, rememberedRoutes } from '../experiments/exile/frontier/price-book.js';
import * as stall from '../experiments/exile/frontier/stall.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { PLACES, SITES_LIST, distance } from '../experiments/exile/frontier/valley.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { training } from '../experiments/exile/frontier/training.js';

const {marketPage,pricePage,saleReview}=stall;
function start(){
  const w=createWorld({seed:87201,difficulty:'hearth'});
  return {w,p:addPlayer(w,'p1')};
}
const trade={layer:'trade'};
test('Long Quay quotes the better local sale for the same two charcoal and honours the chosen price',()=>{
  const {w,p}=start();
  Object.assign(p,{x:PLACES.harbour.x,z:PLACES.harbour.z,training:training(1)});
  const stall=w.market.harbour;
  stall.coal=1;p.bag.coal=2;
  const view=()=>marketPage({w,p,panel:{},seenPrices:new Map()});
  const money=p.bag.coin,xp=p.xp;
  const sale=lotQuote(w,p,'harbour','coal','sell',2);
  assert.equal(sale.price,31);
  assert.match(view(),/Earn 27 crowns \+ 11 XP/);
  assert.match(view(),/Sell 2 instead · 31 crowns · 2 XP/);
  stall.coal=4;
  assert.doesNotMatch(view(),/Sell 2 instead/);
  assert.ok(!command(w,p.id,sale).ok);
  assert.equal(p.bag.coal,2);
  stall.coal=1;stall.coin=30;
  assert.doesNotMatch(view(),/Sell 2 instead/);
  stall.coin=31;
  assert.ok(command(w,p.id,sale).ok);
  assert.equal(p.bag.coin,money+31);
  assert.equal(p.xp,xp+2);
  assert.deepEqual(p.orders,[]);
  assert.equal(stall.coin,0);
  assert.equal(stall.coal,3);
  assert.doesNotMatch(view(),/Sell 2 instead/);
});
test('Buying below another stall’s ask can still break even or lose money on resale',()=>{
  const {w,p}=start();
  const seenPrices=copied(w,p,['fort']);
  const app={w,p,panel:{good:'grain'},seenPrices};
  const here=localPrice(w,p,'grain'),there=seenPrices.get('grain').get('fort');
  assert.equal(here.buy,3);
  assert.equal(there.sell,5);
  assert.match(marketPage(app),/Resale.*\+2/);
  assert.match(marketPage(app),/class="bidAt"[^>]*>→ Toll Fort</);
  assert.match(pricePage(app),/Resell 1 there · Profit 2 crowns/);
  // A competing seller undercuts us. Until we visit, all we have is the old bid.
  w.market.fort.coin=0;
  assert.match(marketPage(app),/Resale.*\+2/);
  for(const [sell,result] of [[3,'Break even'],[2,'Loss 1 crown'],[0,null]]){
    // Keep the big retail discount while changing only the buyer's offer.
    Object.assign(there,{sell,bids:sell?[sell]:[]});
    const market=marketPage(app),prices=pricePage(app);
    assert.doesNotMatch(market,/resaleCue|>Best</);
    if(result)assert.ok(prices.includes('Resell 1 there · '+result),result);
    else assert.doesNotMatch(prices,/Resell 1/);
  }
  Object.assign(there,{sell:5,bids:[5]});
  p.bag.coin=2;
  assert.doesNotMatch(marketPage(app),/resaleCue/);
  p.bag.coin=30;
  w.market.camp.grain=0;
  assert.doesNotMatch(marketPage(app)+pricePage(app),/resaleCue|Resell 1/);
});
function copied(w,p,sites=['fort'],keys=['grain']){
  return new Map(keys.map(key=>[key,new Map(sites.map(site=>{
    const {x,z}=PLACES[site];
    return [site,localPrice(w,{...p,x,z},key)];
  }))]));
}
test('off the road the routes tab compares paid goods to dated, funded bids without refreshing them',()=>{
  const {w,p}=start();
  const seenPrices=copied(w,p,['fort'],['grain']);
  p.bag.grain=2;
  p.purchases={grain:{units:2,crowns:7}};
  Object.assign(p,{x:141,z:-52});
  const app={w,p,panel:{},seenPrices};
  assert.match(marketPage(app),/Nearest markets/);
  const view=pricePage(app);
  assert.doesNotMatch(view,/Nearest markets|data-do="act"/);
  assert.match(view,/Bids for your pack.*Barley · 5 crowns.*Toll Fort · Day 1.*Average paid · 3.5 crowns each/);
  w.market.fort.coin=0;
  w.day=2;
  assert.equal(pricePage(app),view,'a distant empty till cannot change a stored note');
  p.bag.grain=0;
  assert.doesNotMatch(pricePage(app),/Toll Fort/);
  p.bag.grain=2;
  seenPrices.get('grain').get('fort').sell=0;
  assert.doesNotMatch(pricePage(app),/Toll Fort/);
});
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

test('Prices offers the spare barley first. Selling the promise still uses the funded quote.',()=>{
  const {w,p}=start(),panel={good:'grain'};
  const prices=()=>pricePage({w,p,panel});
  const state=()=>panelStateKey(w,p,'prices',panel);
  p.bag.grain=5;
  p.pact={name:'Mara',site:'camp',key:'grain',units:2};
  const unsigned=state();
  assert.match(prices(),/>Sell 5 for /);
  p.pact.held=10;
  const spare=lotQuote(w,p,'camp','grain','sell',3),all=lotQuote(w,p,'camp','grain','sell',5);
  const html=prices();
  assert.match(html,new RegExp('>Sell 3 for '+spare.price+'<'));
  assert.match(html,/2 promised to Mara/);
  assert.match(html,new RegExp('>Sell all 5 · '+all.price+' crowns<'));
  assert.notEqual(state(),unsigned);
  assert.equal(saleReview(w,p,spare),'');
  assert.match(saleReview(w,p,all),/Sell 5 barley.*\n.*Mara.*\n.*0.*Buying here today/);
  const coins=p.bag.coin;
  assert.ok(command(w,p.id,spare).ok);
  assert.equal(p.bag.coin,coins+spare.price);
  assert.equal(p.bag.grain,2);
  assert.match(marketPage({w,p,panel:{}}),/Sell 1 Barley .*2 promised to Mara/);
  assert.doesNotMatch(prices(),/>Sell 2 for /);
  const one=lotQuote(w,p,'camp','grain','sell',1);
  assert.match(saleReview(w,p,one),/Mara/);
  assert.equal(saleReview(w,p,lotQuote(w,p,'camp','grain','buy',1)),'');
  assert.ok(command(w,p.id,one).ok,'the traveller can still sell against the plan');
});
test('Only funded lots appear. Orders, unlike sales, use imported stock even at the same stall.',()=>{
  const {w,p}=start(),panel={good:'stone'};
  const prices=()=>pricePage({w,p,panel});
  p.bag.stone=5;
  p.pact={name:'Nell',site:'camp',key:'stone',units:2,held:20};
  const before=panelStateKey(w,p,'prices',panel);
  p.bought['camp/stone']=2;
  assert.notEqual(panelStateKey(w,p,'prices',panel),before);
  const two=lotQuote(w,p,'camp','stone','sell',2);
  assert.equal(saleReview(w,p,two),'');
  assert.match(saleReview(w,p,{kind:'order',id:'camp-1'}),/Deliver 2 stone.*\n.*Nell.*\n3 left. Only 1 of 2/);
  w.market.camp.coin=two.price;
  assert.match(prices(),new RegExp('>Sell 2 for '+two.price+'<'));
  assert.doesNotMatch(prices(),/Sell all/);
  const other=addPlayer(w,'p2');
  assert.ok(command(w,other.id,lotQuote(w,other,'camp','stone','sell',1)).ok);
  assert.doesNotMatch(prices(),/>Sell 2 for /);
  assert.equal(command(w,p.id,two).ok,false);
  assert.equal(p.bag.stone,5);
});
test('A marked food load needs review elsewhere. Its buyer can take it without splitting it.',()=>{
  const {w,p}=start(),panel={good:'fish'};
  p.bag.fish=4;
  p.tradeSlip={from:'marsh',to:'mine',key:'fish',amount:3,sold:1,earned:5,day:1,price:9,estimate:15};
  const view=()=>pricePage({w,p,panel});
  assert.match(view(),/>Sell 2 for /);
  assert.match(saleReview(w,p,lotQuote(w,p,'camp','fish','sell',4)),/tracking/i);
  p.pact={name:'Nell',site:'hill',key:'fish',units:2,held:18};
  assert.match(saleReview(w,p,lotQuote(w,p,'camp','fish','sell',1)),/more for both/);
  p.pact=null;
  Object.assign(p,{x:PLACES.mine.x,z:PLACES.mine.z});
  assert.match(view(),/>Sell 4 for /);
  assert.equal(saleReview(w,p,lotQuote(w,p,'mine','fish','sell',4)),'');
  assert.equal(saleReview(w,p,{kind:'order',id:'mine-1',load:2}),'');
  p.pact={name:'Nell',site:'hill',key:'fish',units:2,held:18};
  assert.equal(saleReview(w,p,lotQuote(w,p,'mine','fish','sell',2)),'');
  assert.match(saleReview(w,p,lotQuote(w,p,'mine','fish','sell',4)),/Nell/);
});
