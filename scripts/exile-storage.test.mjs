import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addPlayer, command, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { newSave, savedGames, loadSlot, importFile, exportFile } from '../experiments/exile/frontier/archive.js';

function game(){
  const w=createWorld({seed:321,difficulty:'hearth'});
  addPlayer(w,'p1');
  return w;
}

test('One household survives an interrupted save. A stale tab cannot overwrite the newer day.',t=>{
  const map=new Map();
  const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  });
  const w=game(),save=newSave(1);
  assert.equal(save(w),'');
  const stale=newSave(1);
  command(w,'p1',{kind:'rest'});
  assert.equal(save(w),'');
  assert.match(stale(game()),/Another tab/);
  assert.equal(savedGames()[0].day,2);
  const current=[...map.keys()].find(k=>!k.endsWith('previous'));
  map.set(current,map.get(current).slice(0,-3));
  const recovered=loadSlot(1);
  assert.ok(recovered.backup);
  assert.equal(recovered.w.day,1);
  assert.equal(newSave(1)(recovered.w),'');
  assert.equal(loadSlot(1).backup,false);
  storage.setItem=()=>{throw new Error('Storage full');};
  assert.match(newSave(2)(w),/No space/);
  assert.equal(savedGames().length,1);
});

test('A solo export survives seasons and a challenge in progress. Damage and party files are rejected.',()=>{
  const w=game();
  for(let n=0;n<20;n++)assert.ok(command(w,'p1',{kind:'rest'}).ok);
  assert.ok(command(w,'p1',{kind:'trial',id:'relay'}).ok);
  tick(w);
  const raw=exportFile(w);
  const loaded=importFile(raw);
  assert.equal(JSON.stringify(loaded),JSON.stringify(w));
  assert.throws(()=>importFile(raw.replace('Rowan','Kit')));
  assert.throws(()=>importFile('{"body":'));
  addPlayer(w,'p2');
  assert.throws(()=>importFile(exportFile(w)));
});

test('Even with an intact checksum, malformed inventories, people, roads, journals and times never load.',()=>{
  for(const corrupt of [
    w=>w.day++,
    w=>w.players.p1.bag.wood=-1,
    w=>w.players.p1.gear[0].type='unknown',
    w=>w.players.p1.story.age=12,
    w=>w.players.p1.story.lineage={},
    w=>w.residents.mara.life.practices=null,
    w=>w.market.camp.fish=0.5,
    w=>w.caravan.route.splice(1,1),
    w=>w.caravan.consignments.push({id:'p3',price:4}),
    w=>w.halls.mine.lit.push('broken'),
    w=>w.players.p1.stats.name='<i>invalid</i>'
  ]){
    const w=game();corrupt(w);
    assert.throws(()=>restore(JSON.stringify(w)));
    assert.throws(()=>importFile(exportFile(w)));
  }
});
