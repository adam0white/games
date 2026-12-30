// Both offers at Lambing Hill want the same medicine. Making it must
// leave both decisions open. Only a delivery moves money or stock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command } from '../experiments/exile/frontier/simulation.js';
import { residentSpot, deliveryStock, commission, lotQuote, deal } from '../experiments/exile/frontier/economy.js';
import { batches, makeHere } from '../experiments/exile/frontier/make-here.js';
import { marketPage } from '../experiments/exile/frontier/stall.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

function hill(t,difficulty='road'){
  const w=createWorld({seed:3170027960,difficulty}),p=addPlayer(w,'p1');
  const {x,z}=residentSpot(w,'oda');
  Object.assign(p,{x,z});
  const saved=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:s=>s==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(saved)globalThis.document=saved;else delete globalThis.document;});
  const talk=()=>{
    renderPanel({w,p,panel:{page:'talk',npc:'oda',topic:'assistance'}},true);
    return host.innerHTML;
  };
  const stall=()=>marketPage({w,p,panel:{page:'market'}});
  const act=a=>{
    const r=command(w,p.id,a);assert.ok(r.ok,r.message);return r;
  };
  const job=action=>act({kind:'contract',npc:'oda',action,
    ...action==='read'?{day:w.day}:action==='sign'?{id:p.pact.serial,price:p.pact.wage}:{id:p.pact.serial}});
  return {w,p,talk,stall,act,job};
}
function offers(html){
  return [...html.matchAll(/<button [^>]*data-do="makeHere"[^>]*>([\s\S]*?)<\/button>/g)].map(m=>
    m[1].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim());
}

test('A winter delivery shows the recipe before a batch is possible or a promise is made',t=>{
  const {p,talk,act,job}=hill(t,'winter');
  const link=/data-do="recipeLink" data-value="salve"[^>]*>[^]*?View recipe<br>2 yarrow → 1 medicine/;
  assert.equal(p.bag.herb,1);
  assert.match(talk(),link);
  assert.equal(p.pact,null);
  job('read');assert.match(talk(),link);
  assert.equal(p.pact.held,0);
  job('sign');assert.match(talk(),link);
  assert.deepEqual(offers(talk()),[]);
  p.bag.herb++;
  assert.doesNotMatch(talk(),link);
  assert.equal(offers(talk()).length,1);
  act({kind:'craft',id:'salve'});
  assert.doesNotMatch(talk(),link);
  assert.match(talk(),/Ready to deliver/);
});

test('One batch is a separate choice before, during and after negotiation',t=>{
  const {w,p,talk,act,job}=hill(t);
  assert.deepEqual(offers(talk()),[]);
  p.bag.herb=2;
  const single=['Make 1 medicine · Have 1 Uses 2 yarrow · Have 2'];
  assert.deepEqual(offers(talk()),single);
  assert.equal(p.pact,null);
  job('read');assert.deepEqual(offers(talk()),single);
  job('sign');assert.deepEqual(offers(talk()),single);
  const before={...p.bag},escrow=structuredClone(p.pact),market={...w.market.hill};
  assert.match(talk(),/disabled>[^]*?Hand over goods/);
  act({kind:'craft',id:'salve'});
  assert.deepEqual(p.bag,{...before,herb:0,salve:2});
  assert.deepEqual(p.pact,escrow);assert.deepEqual(w.market.hill,market);
  assert.deepEqual(offers(talk()),[]);
  assert.match(talk(),/Ready to deliver/);
  job('deliver');
  assert.equal(p.bag.salve,0);assert.equal(p.bag.coin,before.coin+escrow.held);
  assert.equal(p.pact,null);
});

test('A local purchase is excluded from the order, a made unit counts',t=>{
  const {w,p,talk,stall,act}=hill(t);
  p.bag.coin=100;p.bag.herb=2;
  const bill=lotQuote(w,p,'hill','salve','buy',1);
  assert.ok(bill);deal(w,p,'hill',bill);
  assert.equal(p.bag.salve,2);assert.equal(deliveryStock(p,'hill','salve'),1);
  assert.deepEqual(offers(stall()),['Make 1 medicine · Have 2 Uses 2 yarrow · Have 2']);
  assert.deepEqual(offers(talk()),offers(stall()));
  const coin=p.bag.coin,q=commission(w,p,'hill');
  act({kind:'craft',id:'salve'});
  assert.deepEqual(offers(stall()),[]);
  assert.equal(p.bag.coin,coin);assert.equal(p.bag.salve,3);
  assert.equal(p.pact,null);assert.equal(commission(w,p,'hill').done,false);
  const receipt=act({kind:'order',id:q.id});
  assert.equal(receipt.message,'Order fulfilled · +53 crowns');
  assert.equal(p.bag.salve,1);assert.equal(p.bag.coin,coin+53);
  assert.deepEqual(offers(stall()),[]);
  assert.match(stall(),/Order filled today/);
  assert.doesNotMatch(stall(),/class="request"|>Filled<|>Deliver<|>Give 2 medicine/);
});

test('Pick the smallest unlocked batch that covers the gap and show ingredients and output',t=>{
  const {w,p,act}=hill(t);
  p.bag.herb=5;p.bag.coal=1;
  const suggest=()=>batches(w,p,{salve:4}).map(r=>r.id);
  assert.deepEqual(suggest(),['salve']);
  w.tech.push('medicine');
  assert.deepEqual(suggest(),['tonic']);
  assert.deepEqual(offers(makeHere(w,p,{salve:4})),['Make 4 medicine · Have 1 Uses 4 yarrow · Have 5 1 charcoal · Have 1']);
  assert.deepEqual(batches(w,p,{salve:2}).map(r=>r.id),['salve']);
  act({kind:'craft',id:'tonic'});
  assert.deepEqual([p.bag.salve,p.bag.herb,p.bag.coal],[5,1,0]);
  assert.deepEqual(suggest(),[]);
  assert.deepEqual(batches(w,p,{salve:6}),[]);
});

test('Never use a project’s remaining timber, a marked load or eligible job materials in a shortcut',t=>{
  const {w,p}=hill(t);
  const need={coal:2,wood:3};
  const count=()=>batches(w,p,need).length;
  p.bag.wood=7;
  assert.equal(count(),0);
  w.tech.push('kiln');
  p.bag.wood=4;assert.equal(count(),0);
  p.bag.wood=5;assert.equal(count(),1);
  p.tradeSlip={key:'wood',to:'camp',amount:2,sold:1};
  assert.equal(count(),0);
  p.bag.wood++;assert.equal(count(),1);
  p.pact={held:12,key:'wood',site:'hill',units:1};
  assert.equal(count(),0);
  p.bag.wood++;assert.equal(count(),1);
  p.bought['hill/wood']=2;
  assert.equal(count(),0);
});

test('A recipe with multiple ingredients never spends a second item the project still needs',t=>{
  const {w,p}=hill(t);
  const need={rope:1,grain:2,wool:1};
  w.tech.push('weaving');
  p.bag.grain=4;
  assert.deepEqual(batches(w,p,need),[]);
  p.bag.wool++;
  assert.deepEqual(batches(w,p,need).map(r=>r.id),['rope']);
  assert.deepEqual(batches(w,p,{axe:1}),[]);
});
