import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { exportFile, importFile } from '../experiments/exile/frontier/archive.js';
import { lotQuote, residentSpot } from '../experiments/exile/frontier/economy.js';
import { merchantRoutes } from '../experiments/exile/frontier/price-book.js';
import { portLedger } from '../experiments/exile/frontier/coast.js';
import { ISLANDS } from '../experiments/exile/frontier/tidewater.js';
import { schedule } from '../experiments/exile/frontier/wayfarers.js';
import { context } from '../experiments/exile/frontier/life.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { packPage } from '../experiments/exile/frontier/inventory.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';

function start(){
  const w=createWorld({seed:87201,difficulty:'hearth'}),p=addPlayer(w,'p1');
  const buy=(key,n)=>lotQuote(w,p,'camp',key,'buy',n);
  const act=(a,player=p)=>{
    const result=command(w,player.id,a);
    assert.ok(result.ok,result.message);
  };
  const refuse=a=>{
    const before=JSON.stringify(w);
    assert.equal(command(w,p.id,a).ok,false);
    assert.equal(JSON.stringify(w),before);
  };
  const pack=(item,view='paid',practice)=>packPage({w,p,panel:{item},settings:{get:()=>view},practice});
  return {w,p,buy,act,refuse,pack};
}

test('Gifts and quest rewards stay unpriced, even when the quest also costs crowns.',()=>{
  const {w,p,act,pack}=start();
  const visit=(npc,topic,key)=>{
    const {x,z}=residentSpot(w,npc);
    Object.assign(p,{x,z});
    const choices=conversation(w,p,npc,context(w,p),topic).choices;
    act({kind:'choice',npc,choice:choices.find(c=>c.key===key).id});
  };
  visit('mara','opening','grain');
  visit('nell','bread','loan');
  const {coin,grain}=p.bag;
  visit('mara','bread','paid');
  assert.ok(p.bag.coin<coin&&p.bag.grain>grain);
  assert.equal(p.purchases,undefined);
  assert.match(pack('grain'),/No recorded purchases/);
});

test('Prices paid averages crowns per unit across unequal lots. Only paid units count, even after sales and dawn.',()=>{
  const {w,p,buy,act,refuse,pack}=start();
  p.bag.coin=100;
  const first=buy('bread',3);
  refuse({...first,price:first.price-1});
  act(first);act(buy('bread',1));
  assert.equal(100-p.bag.coin,59);
  assert.equal(p.bag.bread,6);
  assert.deepEqual(p.purchases,{bread:{units:4,crowns:59}});
  assert.match(pack('bread'),/14\.75 crowns each/);
  for(const view of ['icons','list'])assert.doesNotMatch(pack('bread',view),/14\.75|59 crowns/);
  const practice=pack('bread','paid',{opened:new Set()});
  assert.match(practice,/supplies list/);
  assert.doesNotMatch(practice,/packView\|paid|14\.75/);
  act(lotQuote(w,p,'camp','bread','sell',6));
  assert.equal(p.bag.bread,0);
  act({kind:'craft',id:'bread'});
  act({kind:'rest'});
  assert.deepEqual(p.bought,{});
  assert.match(pack('bread'),/14\.75 crowns each/);
  assert.deepEqual(importFile(exportFile(w)).players.p1.purchases,{bread:{units:4,crowns:59}});
});

test('Buying a marked load counts once. An old save with a receipt never invents an earlier purchase history.',()=>{
  const {w,p,act,refuse}=start();
  const {bill,to,revenue}=merchantRoutes(w,p)[0];
  p.bag.coin=100;
  refuse({...bill,to,estimate:revenue+1});
  act({...bill,to,estimate:revenue});
  const expected={[bill.key]:{units:bill.amount,crowns:bill.price}};
  assert.deepEqual(p.purchases,expected);
  const old=structuredClone(w);
  delete old.players.p1.purchases;
  const legacy=importFile(exportFile(old)),q=legacy.players.p1;
  assert.deepEqual(legacy,old);
  assert.match(packPage({w:legacy,p:q,panel:{item:bill.key},settings:{get:()=>'paid'}}),/No recorded purchases/);
  const next=lotQuote(legacy,q,'camp',bill.key,'buy',1);
  assert.ok(command(legacy,q.id,next).ok);
  assert.deepEqual(q.purchases,{[bill.key]:{units:1,crowns:next.price}});
  act({kind:'dropSlip'});
  assert.deepEqual(p.purchases,expected);
});

test('A workshop sale and a quay sale use the accepted quotes. Stale offers leave no trace.',()=>{
  const {w,p,act,refuse}=start(),c=w.carriers[0],{price,at}=schedule(w,c,p);
  p.bag.coin=100;
  const key=c.key,offer={kind:'road',id:c.trade,action:'buy',key,price,left:c.count,day:w.day};
  p.x=at.x;p.z=at.z;
  refuse({...offer,left:c.count+1});act(offer);
  assert.deepEqual(p.purchases,{[key]:{units:1,crowns:price}});
  const id='roads',pier=ISLANDS[id].dock;
  p.x=pier.x;p.z=pier.z;
  const item=portLedger(w,p,id).items.find(i=>i.key!==key);
  const port={kind:'quaytrade',method:'buy',id,key:item.key,price:item.price};
  refuse({...port,price:0});act(port);
  assert.deepEqual(p.purchases[item.key],{units:1,crowns:item.price});
  assert.equal(100-p.bag.coin,price+item.price);
});

test('A paid player offer is private on first sync and deltas. Barter and equipment add no supply prices.',()=>{
  const {w,p,act,refuse,pack}=start(),seller=addPlayer(w,'p2');
  const peer=downlink(seller.id),own=downlink(p.id),read=receiver();
  const sync=()=>{
    assert.doesNotMatch(JSON.stringify(peer.state(w)),/purchases/);
    assert.deepEqual(read(JSON.parse(JSON.stringify(own.state(w)))).players.p1.purchases,p.purchases);
  };
  sync();
  const exchange=offer=>{
    act(offer,seller);
    const accept={kind:'accept',id:w.offers[0].id};
    act(accept);refuse(accept);sync();
  };
  exchange({kind:'post',key:'wood',count:3,want:'coin',amount:1});
  exchange({kind:'post',key:'grain',count:2,want:'stone',amount:1});
  exchange({kind:'list',id:seller.gear.find(g=>g.type==='bow').id,amount:5});
  assert.deepEqual(p.purchases,{wood:{units:3,crowns:1}});
  assert.match(pack('wood'),/Avg\. paid · 0\.33 crowns each<small>Household · 1 crown for 3<\/small>/);
  assert.equal(seller.purchases,undefined);
  assert.doesNotMatch(JSON.stringify(peer.state(w,true)),/purchases/);
  assert.deepEqual(restore(JSON.stringify(w)).players.p1.purchases,p.purchases);
});

test('Reject malformed saved totals and refuse arithmetic overflow before taking payment.',()=>{
  const {w,p,buy,refuse}=start();
  const row={units:1,crowns:4};
  for(const bad of [null,[],{coin:row},{unknown:row},{grain:null},{grain:{...row,units:0}},
    {grain:{...row,crowns:0}},{grain:{...row,crowns:1.5}},{grain:{...row,crowns:101}}]){
    p.purchases=bad;
    assert.throws(()=>restore(JSON.stringify(w)));
  }
  p.purchases={grain:{units:Number.MAX_SAFE_INTEGER,crowns:Number.MAX_SAFE_INTEGER}};
  refuse(buy('grain',1));
});
