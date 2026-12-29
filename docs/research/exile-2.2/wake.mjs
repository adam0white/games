// Read only the two synthetic year-eight endpoints from granary.mjs.
// Real room, codec, movement and local SQLite. Simulated platform, time and sockets.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {mock} from 'node:test';
import {serialize,deserialize} from 'node:v8';
import {readControls,resumeControl} from '../../../scripts/exile-market-copy.mjs';
import {forSeat,reopen,snapshot} from '../../../experiments/exile/hf/host.js';
import {connect,tick} from '../../../experiments/exile/frontier/simulation.js';
import {receiver} from '../../../experiments/exile/frontier/stream.js';

const [seedText,dir,...extra]=process.argv.slice(2), seed=Number(seedText);
assert(dir&&!extra.length&&Number.isSafeInteger(seed)&&seed>=0,'Use wake.mjs seed study-directory');
const hook=registerHooks({resolve(specifier,context,next){
  if(specifier==='cloudflare:workers')return {url:'data:text/javascript,export class DurableObject {}',shortCircuit:true};
  return next(specifier,context);
}});
const {Valley}=await import('../../../workers/exile/src/index.mjs').finally(()=>hook.deregister());

const seats=['p1','p2','p3','p4','p5','p6'];
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const day=86_400_000;
let now=day;
const moves=Object.fromEntries(seats.map((id,i)=>[id,{
  x:[1,0,-1,0,1,0][i],z:[0,1,0,-1,0,1][i],sprint:i>=4
}]));

function disk(db){
  db.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v BLOB NOT NULL)');
  const read=db.prepare('SELECT v FROM kv WHERE k=?');
  const put=db.prepare('INSERT OR REPLACE INTO kv VALUES (?,?)');
  const remove=db.prepare('DELETE FROM kv WHERE k=?');
  return {
    kv:{
      get(k){const row=read.get(k);return row&&deserialize(row.v);},
      put(k,v){put.run(k,serialize(v));},
      delete(k){remove.run(k);},
    },
    transactionSync(work){
      db.exec('BEGIN');
      try{work();db.exec('COMMIT');}
      catch(error){db.exec('ROLLBACK');throw error;}
    },
    setAlarm(){},
  };
}

function enter(room,id){
  const receive=receiver();
  const ws={readyState:1,serializeAttachment(){},send(raw){this.view=receive(JSON.parse(raw));}};
  room.open(ws,id,0,true);
  assert.equal(ws.view.tick,768000);
  assert(ws.view.players[id].training?.skills);
  assert.deepEqual(ws.view.players[id].bag,room.w.players[id].bag);
  for(const peer of seats)if(peer!==id){
    assert(!Object.hasOwn(ws.view.players[peer],'bag'));
    assert(!Object.hasOwn(ws.view.players[peer],'training'));
  }
  return ws;
}

async function run(arm){
  const files=Array.from({length:8},(_,i)=>join(dir,'build-'+arm+'-'+(i+1)+'.ndjson'));
  const {options:o,rows}=readControls(files);
  for(const [k,v] of Object.entries({seed,project:arm,days:128,seats:6,lived:true,opening:'prime',
    difficulty:'road',ticksPerDay:6000,mode:'tick',weatherFronts:true}))assert.equal(o[k],v,k);
  const {saved,first,previous}=resumeControl(join(dir,'build-'+arm+'-8.gz'),files.at(-1),o);
  assert.equal(first,129);
  assert.equal(rows.at(-1).paired,previous);
  const control=reopen(saved);
  assert.equal(hash(snapshot(control)),previous);
  assert.equal(control.built.granary,Number(arm==='granary'));
  assert.deepEqual(Object.keys(saved.travellers),seats);

  const tmp=mkdtempSync(join(tmpdir(),'exile-wake-')),file=join(tmp,'room.sqlite');
  let db;
  function boot(awayDays=0){
    db?.close();
    now+=awayDays*day;
    db=new DatabaseSync(file);
    return new Valley({storage:disk(db),getWebSockets:()=>[]},{});
  }
  try{
    let room=boot();
    room.w=reopen(saved);
    room.keys=Object.fromEntries(seats.map(id=>[id,id.repeat(16)]));
    const firstVisit=seats.map(id=>enter(room,id));
    for(const ws of firstVisit)room.leave(ws);
    for(const id of seats)assert(connect(control,id,false));
    const empty=snapshot(control),paused=hash(empty);
    assert.equal(hash(snapshot(room.w)),paused);
    assert.equal(room.timer,null);
    const parts=room.kv.get('parts');
    const slices=parts.flatMap((n,i)=>Array.from({length:n},(_,j)=>room.kv.get('people/'+i+'/'+j).byteLength));
    const sizes=db.prepare('SELECT sum(length(v)) AS valuesBytes,max(length(v)) AS largestValueBytes FROM kv').get();
    const bytes={jsonBytes:Buffer.byteLength(JSON.stringify(empty)),sqliteBytes:statSync(file).size,...sizes,
      groups:parts.length,blocks:slices.length,bodyBytes:slices.reduce((a,b)=>a+b,0),largestBlockBytes:Math.max(...slices)};
    assert(slices.every(n=>n>0&&n<=512*1024));
    now+=day;
    room.pump();
    assert.equal(hash(snapshot(room.w)),paused);
    room=boot(28);
    room.pump();
    assert(now<room.until);
    assert.equal(hash(snapshot(room.w)),paused);
    const returnTick=room.w.tick;
    assert.deepEqual([room.w.day,room.w.dayTime,returnTick],[129,0,768000]);

    const guests=seats.map(id=>enter(room,id));
    for(const id of seats)assert(connect(control,id,true));
    room.pump();
    assert.equal(hash(snapshot(room.w)),hash(snapshot(control)));
    for(const [i,id] of seats.entries()){
      assert.equal(hash(guests[i].view),hash(forSeat(control,id)));
      assert.deepEqual(guests[i].view.players[id].training,firstVisit[i].view.players[id].training);
      await room.webSocketMessage(guests[i],JSON.stringify({type:'move',input:moves[id]}));
    }
    now+=250;
    room.pump();
    for(let i=0;i<5;i++)tick(control,moves);
    const after=snapshot(room.w);
    assert.equal(hash(after),hash(snapshot(control)));
    for(const id of seats){
      assert(room.w.players[id].speed>0);
      assert.equal(after.travellers[id].h.work.trail,5);
    }
    for(const ws of guests)room.leave(ws);
    for(const id of seats)assert(connect(control,id,false));
    room=boot();
    assert.equal(room.w.tick,returnTick+5);
    assert.equal(hash(snapshot(room.w)),hash(snapshot(control)));
    // Remove a private record in a disposable transaction. Partial recovery must fail.
    db.exec('BEGIN');
    room.kv.delete('people/'+room.kv.get('valley').travellers.p6.copy.slot+'/0');
    assert.throws(()=>room.store.load(),/Incomplete actor record/);
    db.exec('ROLLBACK');
    assert.equal(hash(snapshot(room.store.load())),hash(snapshot(control)));
    return {seed,arm,source:previous,paused,...bytes,daysAway:29,returnTick,afterTick:room.w.tick,after:hash(after)};
  }finally{db?.close();rmSync(tmp,{recursive:true,force:true});}
}

// Drive the real wake and pump paths manually and keep output deterministic.
mock.method(Date,'now',()=>now);
mock.method(globalThis,'setInterval',()=>0);
try{for(const arm of ['cancel','granary'])console.log(JSON.stringify(await run(arm)));}
finally{mock.restoreAll();}
