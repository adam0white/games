import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, connect, tick } from '../experiments/exile/frontier/simulation.js';
import { fresh, openValley, forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { equipped, makeGear, recipeQuote } from '../experiments/exile/frontier/progress.js';
import { interactions } from '../experiments/exile/frontier/life.js';
import { geography, stationPoint } from '../experiments/exile/frontier/valley.js';
import { plan } from '../experiments/exile/frontier/interior.js';
import { gatherGoal } from '../experiments/exile/frontier/supply-route.js';
import { finishingWork } from '../experiments/exile/frontier/folio.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

const start=(options=fresh)=>{
  const w=openValley({seed:258,difficulty:'winter',...options});
  addPlayer(w,'p1');
  return w;
};
const stand=(p,n)=>Object.assign(p,{x:n.x,z:n.z+.95});
const patch=(w,p,key)=>stand(p,geography(w.seed).nodes[key]);
const gather=key=>({kind:'gather',key});
const make={kind:'craft',id:'stonePick'};
function act(w,p,a){
  const r=command(w,p.id,a);
  assert.ok(r.ok,r.message);
  return p.until-w.tick;
}
function finish(w,p){
  const ticks=p.until-w.tick;
  assert.ok(ticks>=0&&ticks<100);
  for(let i=0;i<ticks;i++)tick(w);
}
const field=(w,p,key)=>interactions(w,p).filter(a=>a.point?.key===key);
const intent=({point,label,rank,...action})=>action;

test('both tools can be made after spending every starting timber and stone on the axe',()=>{
  const w=start(),p=w.players.p1;
  act(w,p,{kind:'craft',id:'axe'});finish(w,p);
  assert.equal(p.bag.wood+p.bag.stone,0);
  patch(w,p,1);
  const cut=act(w,p,gather(1));finish(w,p);
  assert.equal(p.bag.wood,5);
  patch(w,p,8);
  const loose=act(w,p,gather(8));
  assert.ok(loose>cut);
  assert.ok(finishingWork({w,p}));
  assert.ok(!finishingWork({w,p,room:true}));
  finish(w,p);
  assert.equal(p.bag.stone,1);
  patch(w,p,10);
  const at=JSON.stringify([p,w.regrow]);
  assert.equal(field(w,p,10)[0].page,'craft');
  assert.equal(field(w,p,10)[0].id,'stonePick');
  assert.match(gatherGoal(w,p,'iron',1,'craft').title,/pick/i);
  for(let i=0;i<3;i++)assert.match(command(w,p.id,gather(10)).message,/pick/i);
  assert.equal(JSON.stringify([p,w.regrow]),at);
  assert.deepEqual(recipeQuote(w,p,'stonePick').cost,{wood:1,stone:1});
  assert.equal(act(w,p,make),36);
  assert.ok(!command(w,p.id,make).ok);
  finish(w,p);
  assert.deepEqual([p.bag.wood,p.bag.stone,p.xp],[4,0,18]);
  assert.equal(equipped(p,'hand').type,'stonePick');
  act(w,p,gather(10));finish(w,p);
  assert.equal(p.bag.iron,2);
  assert.equal(equipped(p,'hand').wear,99);
  assert.ok(!command(w,p.id,gather(10)).ok);
  assert.equal(p.bag.iron,2);
  patch(w,p,9);
  act(w,p,gather(9));finish(w,p);
  assert.equal(p.bag.stone,4);
  patch(w,p,0);
  const equip=field(w,p,0)[0];
  assert.equal(equip.kind,'equip');
  act(w,p,intent(equip));
  assert.ok(!command(w,p.id,intent(equip)).ok);
  assert.equal(equipped(p,'hand').type,'axe');
});

test('a claim uses dry footing and a working tool, survives pause and pays exactly once in a room',()=>{
  let w=start(),p=w.players.p1,q=addPlayer(w,'p2');
  for(const a of [p,q]){act(w,a,make);patch(w,a,10);}
  finish(w,p);
  const tool=equipped(p,'hand');
  tool.wear=0;
  assert.ok(!command(w,p.id,gather(10)).ok);
  tool.wear=1;
  p.swimming=true;p.sailing=true;
  assert.ok(!command(w,p.id,gather(10)).ok);
  p.swimming=false;p.sailing=false;p.wetness=1;
  const before=p.xp;
  act(w,p,gather(10));
  assert.ok(!command(w,q.id,gather(10)).ok);
  assert.ok(!command(w,p.id,{kind:'equip',id:tool.id}).ok);
  tick(w);
  const saved=snapshot(w),changed=JSON.parse(saved.world);
  changed.players.p1.work.fast=false;
  assert.throws(()=>reopen({...saved,world:JSON.stringify(changed)}));
  w=reopen(saved);p=w.players.p1;q=w.players.p2;
  assert.equal(p.bag.iron,0);
  connect(w,p.id,false);
  assert.equal(p.work,null);
  assert.equal(p.xp,before);
  act(w,q,gather(10));
  const view=forSeat(w,p.id).players.p2;
  assert.equal(view.bag,undefined);
  assert.equal(view.training,undefined);
  finish(w,q);
  assert.equal(q.bag.iron,2);
  assert.equal(p.bag.iron,0);
  assert.equal(equipped(q,'hand').wear,99);
  assert.equal(snapshot(w).travellers.p1.h.work.field,undefined);
});

test('indoor iron needs a pick too, even after a tool breaks',()=>{
  const w=start(),p=w.players.p1,site='mine';
  const at=id=>Object.assign(p,stationPoint(site,plan(w.seed,site).stations.find(s=>s.id===id)));
  at('ore1');
  const attempt={kind:'station',id:'ore1'};
  assert.match(command(w,p.id,attempt).message,/pick/i);
  assert.equal(p.stamina,100);
  assert.equal(p.xp,0);
  assert.equal(w.halls.mine.returns.ore1,undefined);
  act(w,p,make);finish(w,p);
  equipped(p,'hand').wear=1;
  act(w,p,attempt);finish(w,p);
  assert.deepEqual([p.bag.iron,p.bag.coal],[2,1]);
  at('ore2');
  assert.ok(!command(w,p.id,{kind:'station',id:'ore2'}).ok);
  const forge=makeGear(w,p,'pick','mine');
  act(w,p,{kind:'equip',id:forge.id});
  act(w,p,{kind:'station',id:'ore2'});
  assert.deepEqual([p.bag.iron,p.bag.coal,forge.wear],[6,2,98]);
});

test('earlier households keep their recipes, timings, gear validation and hand mining',t=>{
  const before=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:()=>null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document;});
  const craft=w=>{
    renderPanel({w,p:w.players.p1,panel:{page:'craft',category:'kit'}});
    return host.innerHTML;
  };
  const old=start({lived:true}),p=old.players.p1;
  assert.equal(recipeQuote(old,p,'stonePick'),null);
  assert.ok(!command(old,p.id,make).ok);
  assert.doesNotMatch(craft(old),/Stone pick/);
  patch(old,p,10);
  assert.equal(act(old,p,gather(10)),43);
  finish(old,p);
  assert.equal(p.bag.iron,2);
  const w=start();
  assert.match(craft(w),/Stone pick/);
  act(w,w.players.p1,make);
  const forged=snapshot(old),world=JSON.parse(forged.world);
  world.players.p1.gear.push(equipped(w.players.p1,'hand'));
  assert.throws(()=>reopen({...forged,world:JSON.stringify(world)}));
});
