import assert from 'node:assert/strict';
import test from 'node:test';
import { store } from '../workers/exile/src/store.mjs';
import { forSeat, snapshot, reopen } from '../experiments/exile/hf/host.js';
import { settle, move, choose, replay } from '../experiments/exile/hf/playback.js';
import { exported, readJourney } from '../experiments/exile/frontier/record.js';
import { importFile, exportFile } from '../experiments/exile/frontier/archive.js';
import { fnv1a } from '../experiments/kit/seed.js';

// Keep the transaction boundary under test. The workerd suite separately
// kills a real SQLite owner and recovers both sides of the last purchase.
function memory(){
  const db={
    rows:new Map(),fail:null,writes:[],
    kv:{
      get:key=>structuredClone(db.rows.get(key)),
      delete:key=>db.rows.delete(key),
      put(key,value){
        db.writes.push(key);
        if(db.fail===key)throw Error('No space left');
        db.rows.set(key,structuredClone(value));
      }
    },
    transactionSync(operation){
      const before=new Map(db.rows);
      db.writes=[];
      try{return operation();}
      catch(error){db.rows=before;throw error;}
    }
  };
  return db;
}
const digest=w=>fnv1a(JSON.stringify(snapshot(w)));

test('failed seat commit rolls back all resident pieces and writes them again on retry',()=>{
  const slot=16384,db=memory(),vault=store(db,slot);
  assert.equal(vault.load(),null);
  const game=settle({seed:321,difficulty:'road'});
  const first=digest(game.w);
  vault.save(game.w,{p1:'first'},11);
  const lengths=db.kv.get('parts');
  assert.equal(lengths.length,3); // posts + workshops, other civilians, road watch
  assert(lengths.every(n=>n>1));
  const initial=db.rows;
  vault.save(game.w,{p1:'first'},12);
  assert(!db.writes.some(k=>k.startsWith('people/')),'an unchanged run must not be compressed or written twice');
  const intact=structuredClone(initial);
  move(game,18,{yaw:.12,sprint:true,z:.75});
  const second=digest(game.w);
  assert.notEqual(first,second);
  db.fail='keys';
  assert.throws(()=>vault.save(game.w,{p1:'first',p2:'next'},99),/No space/);
  const attempted=db.writes.filter(k=>k.startsWith('people/'));
  assert(attempted.length>0,'the interrupted save actually wrote new parts');
  assert.deepEqual(db.rows,intact);
  assert.equal(digest(store(db,slot).load()),first);
  db.fail=null;
  vault.save(game.w,{p1:'first'},100);
  assert.deepEqual(db.writes.filter(k=>k.startsWith('people/')),attempted);
  const restored=store(db,slot).load();
  assert.equal(digest(restored),second);
  assert.equal(db.kv.get('until'),100);
  assert.deepEqual(forSeat(restored,'p1'),forSeat(game.w,'p1'));
  assert.doesNotMatch(JSON.stringify(forSeat(restored,'p1')),/alder-ensemble|hf-run-copy|habitStrength|privateRecords/);
  const part='people/0/1';
  db.rows.delete(part);
  assert.throws(()=>store(db,slot).load(),/Incomplete actor record/);
});

test('reopening an external checkpoint reads one actor group at a time and supports another attempt',()=>{
  const {w}=settle({seed:321,difficulty:'road'});
  const source=snapshot(w),groups=[source.post,source.extra.civilians,source.extra.road];
  let next=0;
  const header=snapshot(w,()=>next++);
  const original=structuredClone(header);
  const labels=[header.post,header.extra.civilians,header.extra.road];
  // A corrupted first body must stop restoration before the other big
  // blocks are decompressed, and leave the persisted references intact.
  let reads=0;
  assert.throws(()=>reopen(header,()=>{reads++;return null;}),/run copy/);
  assert.equal(reads,1);
  assert.deepEqual(header,original);
  const seen=[];
  const read=id=>{
    seen.push(id);
    return groups[labels.findIndex(row=>row.copy===id)].copy;
  };
  assert.equal(digest(reopen(header,read)),digest(w));
  assert.equal(new Set(seen).size,3);
  assert.equal(seen.length,3);
  assert.deepEqual(header,original);
});

test('a full household cannot enter through an older save or a file with a fabricated balance',async()=>{
  const game=settle({seed:87201,difficulty:'hearth'});
  move(game,5,{x:1,yaw:1.34});move(game,4,{x:1,yaw:1.34});
  assert.equal(game.record.moves.length,1);
  const refused=await choose(game,{kind:'accept',id:'nonexistent'});
  assert.equal(refused.ok,false);
  const data=exported(game.w,game.record);
  assert.doesNotMatch(data,/alder-ensemble|alder-people|hf-run-copy/);
  assert.throws(()=>exportFile(game.w),/resident records/);
  const {body}=JSON.parse(data);
  assert.throws(()=>importFile(JSON.stringify({format:'exile-alder',body,sum:fnv1a(body).toString(16).padStart(8,'0')})),/full household/);
  const restored=await replay(readJourney(data),async()=>{});
  assert.equal(digest(restored.w),digest(game.w));
  const altered=readJourney(data);
  altered.w.players.p1.bag.coin+=5;
  await assert.rejects(replay(altered,async()=>{}),/replay differs/);
});
