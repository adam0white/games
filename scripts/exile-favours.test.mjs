import { strict as assert } from 'node:assert';
import test from 'node:test';
import { addPlayer, command, createWorld, restore } from '../experiments/exile/frontier/simulation.js';
import { response } from '../experiments/exile/frontier/economy.js';

test('After two deliveries the carter may let a known helper collect one spare log. Refusals survive a reload.',()=>{
  let world=createWorld({seed:20261227,difficulty:'road'});
  const [first,second]=['p1','p2'].map(id=>addPlayer(world,id).id);
  function act(id,a){
    const result=command(world,id,a);
    assert(result.ok,result.message);
    return result;
  }
  const talk=(id,method)=>act(id,{kind:'help',npc:'mara',method});
  const see=id=>response(world,world.players[id],'mara');
  for(let day=1;day<=2;day++){
    talk(first,'help');
    for(const id of [first,second])act(id,{kind:'rest'});
  }
  world=restore(JSON.stringify(world));
  assert.equal(see(first).agrees,true);
  assert.equal(see(second).agrees,false);
  // Reverse each prerequisite independently before collecting the original.
  const original=JSON.stringify(world);
  for(const mutate of [
    ()=>{world.market.camp.wood=3;},
    ()=>{world.market.camp.grain=0;},
    ()=>{world.residents.mara.task='rest';},
  ]){
    mutate();
    assert.equal(see(first).agrees,false);
    world=restore(original);
  }
  const before=world.market.camp.wood,bag=world.players[first].bag.wood;
  talk(second,'ask');
  world=restore(JSON.stringify(world));
  assert.equal(see(second).agrees,false);
  assert(world.residents.mara.pressed.includes(second));
  assert.match(see(first).reason,/one|1/i);
  talk(first,'ask');
  assert.equal(world.market.camp.wood,before-1);
  assert.equal(world.players[first].bag.wood,bag+1);
  const after=JSON.stringify(world);
  assert(!command(world,first,{kind:'help',npc:'mara',method:'ask'}).ok);
  assert.equal(JSON.stringify(world),after);
});

test('A favour spends some goodwill and never empties the household reserve',()=>{
  const w=createWorld({seed:271828,difficulty:'road'}),p=addPlayer(w,'p1');
  const see=()=>response(w,p,'mara');
  const help=method=>command(w,p.id,{kind:'help',npc:'mara',method});
  assert(help('help').ok);
  assert(see().agrees);
  for(const stock of [1,3]){
    w.market.camp.wood=stock;
    assert(!see().agrees);
  }
  w.market.camp.wood=4;
  const goodwill=()=>w.residents.mara.life.encounters.find(e=>e.other===p.id).goodwill;
  const before=goodwill();
  assert.equal(see().units,1);
  assert(help('ask').ok);
  assert.equal(w.market.camp.wood,3);
  assert(goodwill()<before);
  assert(see().favoured);
});
