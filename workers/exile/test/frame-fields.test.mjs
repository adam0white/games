import test from 'node:test';
import assert from 'node:assert/strict';
import { downlink, receiver } from '../../../experiments/exile/frontier/stream.js';
import { applyMotion } from '../../../experiments/exile/frontier/protocol.js';

const wire=value=>JSON.parse(JSON.stringify(value));
function village(){
  return {
    tick:1,dayTime:100,flood:0,ships:{},shots:[],
    players:{
      p1:{id:'p1',online:true,x:1,z:2,stamina:8},
      p2:{id:'p2',online:true,x:3,z:4,stamina:9},
    },
    enemies:[{id:'e1',x:6,z:7,speed:1}],herds:[{id:'h1',x:9,z:10}],
    inventory:{grain:3,old:1},events:[{seq:1},{seq:2}],
  };
}
test('ordinary sparse rows, delta additions and deletions, event trimming and refresh retain their wire format',()=>{
  const w=village(),send=downlink('p1',world=>world),read=receiver();
  const first=send.state(w);
  assert.deepEqual(first,{type:'state',stamp:1,world:w});
  assert.deepEqual(read(wire(first)),w);
  w.players.p1.x=2;w.players.p2.z=5;
  const frame=wire(send.frame(w));
  assert.deepEqual(frame,{
    type:'frame',tick:1,time:100,flood:0,
    rows:[['p1',35,2,2,8],['p2',3,3,5],['e1',11,6,7,1],['h1',3,9,10]],
    shots:[],stamp:1,
  });
  assert.equal(read(frame).players.p2.z,5);
  assert.deepEqual(wire(send.frame(w)).rows,[]);
  assert.equal(read({...frame,stamp:2}),null);
  w.tick++;w.inventory.grain=4;
  delete w.inventory.old;w.inventory.new={worth:2};
  w.events=[{seq:2},{seq:3}];
  w.herds[0].x=10;
  const delta=wire(send.state(w));
  assert.deepEqual(delta,{type:'state',base:1,stamp:2,update:{
    tick:2,players:{p1:{x:2},p2:{z:5}},
    herds:{0:{x:10}},inventory:{grain:4,new:[{worth:2}],old:[]},events:[1,[{seq:3}]],
  }});
  assert.equal(read({...delta,base:0}),null);
  assert.deepEqual(read(delta),w);
  assert.equal(read(frame),null);
  assert.deepEqual(first.world,village(),'prior snapshot was modified');
  const refresh=wire(send.state(w,true));
  assert.deepEqual(refresh,{type:'state',stamp:3,world:w});
  assert.deepEqual(read(refresh),w);
});

test('a rejected inherited field leaves the received world and stamp unchanged',()=>{
  const w=village(),read=receiver();
  const initial=read({type:'world',stamp:1,world:wire(w)});
  assert.equal(read({type:'state',base:1,stamp:2,update:{
    tick:2,inventory:{toString:'unrecognized field'},
  }}),null);
  assert.deepEqual(initial,w);
  const valid=read({type:'state',base:1,stamp:2,update:{inventory:{grain:4}}});
  assert.deepEqual(valid,{...w,inventory:{...w.inventory,grain:4}});
});

test('motion only resolves own player entries and known actors',()=>{
  const w=village(), inherited={id:'not-player',x:0};
  w.players=Object.assign(Object.create({'not-player':inherited}),w.players);
  applyMotion(w,{tick:w.tick,time:w.dayTime,flood:w.flood,shots:w.shots,
    rows:[['not-player',1,2],['p1',1,3],['e1',1,4],['h1',1,5]],
  });
  assert.equal(inherited.x,0);
  assert.equal(Object.hasOwn(w.players,'not-player'),false);
  assert.deepEqual([w.players.p1.x,w.enemies[0].x,w.herds[0].x],[3,4,5]);
});
