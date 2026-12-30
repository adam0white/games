// Local serving cost and JSON payloads on the full actor clock. The in-memory
// store includes the production codec but excludes SQLite, network and billing.
// Run the full day under the suite lock. --smoke checks a short six-seat run.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { addPlayer, tick } from '../../experiments/exile/frontier/simulation.js';
import { HZ, DAY_LENGTH } from '../../experiments/exile/frontier/mechanics.js';
import { downlink, receiver } from '../../experiments/exile/frontier/stream.js';
import { applyMotion, motion } from '../../experiments/exile/frontier/protocol.js';
import { openValley, forSeat, snapshot, fresh } from '../../experiments/exile/hf/host.js';
import { prime } from '../../experiments/exile/hf/kernel.js';
import { stateRevision } from '../../experiments/exile/hf/roles.js';
import { store } from './src/store.mjs';

const seed=87201;
const options=process.argv.includes('--classic')?{}:process.argv.includes('--earlier')?{lived:true}:fresh;
const encode=v=>JSON.stringify(v);
const hash=value=>createHash('sha256').update(value).digest('hex');
const round=n=>Math.round(n*1000)/1000;
const p95=times=>times.toSorted((a,b)=>a-b)[Math.floor(times.length*.95)];
function measure(count,compressed,length=DAY_LENGTH){
  const w=openValley({seed,difficulty:'road',...options});
  const rows=new Map();
  const storage={kv:{
    put:(k,v)=>rows.set(k,structuredClone(v)),
    get:k=>structuredClone(rows.get(k)),delete:k=>rows.delete(k),
  },transactionSync:run=>run()};
  const journal=store(storage);
  const keys={};
  const seats=Array.from({length:count},(_,i)=>{
    const id=addPlayer(w,'p'+(i+1)).id;
    keys[id]='synthetic-'+i;
    const stream=compressed?downlink(id,forSeat):{state:w=>({type:'state',world:forSeat(w,id)}),frame:w=>motion(w,id)};
    return {id,stream,decode:receiver(),reference:null};
  });
  prime(w);
  const inputs={},samples=[];
  const digest=createHash('sha256');
  let bytes=0,largest=0,steps=0,encodes=0,commits=0,checkpoints=0;
  let sent=-1,revision=-1,change=-100,next=-1,updates=0,packetsSent=0;
  const start=[];
  for(let frame=1;frame<=length;frame++){
    let i=0;
    for(const {id} of seats){
      const angle=(frame/HZ*.83+i++*2.1);
      inputs[id]={x:Math.sin(angle),z:Math.cos(angle),yaw:angle,sprint:frame%180>100};
    }
    const before=performance.now();
    tick(w,inputs);
    const afterTick=performance.now();
    steps+=afterTick-before;
    const save=frame%(HZ*20)===0||frame===length;
    if(save)journal.save(w,keys,1_800_000_000_000);
    const afterSave=performance.now();
    if(save){commits++;checkpoints+=afterSave-afterTick;}
    const current=stateRevision(w);
    const dirty=w.seq!==sent||current!==revision;
    const packets=[];
    if(next<=frame||dirty){
      const state=dirty||frame-change>HZ*2.5;
      for(const {stream} of seats)packets.push(encode(state?stream.state(w):stream.frame(w)));
      if(state){sent=w.seq;revision=current;change=frame;updates++;}
      next=frame+2;
    }
    const finish=performance.now();
    encodes+=finish-afterSave;
    samples.push(finish-before);
    // Independent reconstruction and cold reads stay outside the timed interval.
    if(save){
      const restored=store(storage).load();
      assert.deepEqual(JSON.parse(encode(restored)),JSON.parse(encode(w)));
      if(frame===length)assert.equal(hash(encode(snapshot(restored))),hash(encode(snapshot(w))));
      let stored=0;
      for(const row of rows.values())stored+=row instanceof Uint8Array?row.byteLength:Buffer.byteLength(encode(row));
      largest=Math.max(largest,stored);
    }
    for(const [i,packet] of packets.entries()){
      const size=Buffer.byteLength(packet);bytes+=size;
      if(frame===1)start.push(size);
      const seat=seats[i],msg=JSON.parse(packet);
      packetsSent++;
      if(msg.type==='state')seat.reference=JSON.parse(encode(forSeat(w,seat.id)));
      else applyMotion(seat.reference,JSON.parse(encode(motion(w,seat.id))));
      if(compressed){
        const view=seat.decode(msg);
        assert.equal(view?.tick,frame);
        assert.deepEqual(view,seat.reference);
      }else if(msg.type==='state')assert.deepEqual(msg.world,seat.reference);
      digest.update(encode(seat.reference));
    }
  }
  return {revision:w.version,lived:!!w.lived,hf:w.hf??'5.1.3',count,compressed,frames:length,updates,packetsSent,
    payloadPerSeatBps:Math.round((bytes-start.reduce((a,b)=>a+b,0))/(count*length/HZ)),
    firstSnapshotBytes:Math.max(...start),peakCheckpointBytes:largest,commits,
    meanStepMs:round(steps/length),meanEncodeMs:round(encodes/length),meanCheckpointMs:round(checkpoints/(commits||1)),
    p95Ms:round(p95(samples)),maxMs:round(Math.max(...samples)),totalMs:Math.round(steps+checkpoints+encodes),
    over50:samples.filter(ms=>ms>50).length,projected:digest.digest('hex'),final:hash(encode(snapshot(w)))};
}
const smoke=process.argv.includes('--smoke');
for(const count of smoke?[6]:[1,2,6]){
  if(!smoke)for(const mode of [true,false])measure(count,mode,150);
  const rows=(smoke?[true,false]:[true,false,false,true]).map(mode=>measure(count,mode,smoke?155:DAY_LENGTH));
  for(const key of ['final','projected','updates','packetsSent'])assert.equal(new Set(rows.map(v=>v[key])).size,1,key);
  assert.ok(rows[0].payloadPerSeatBps<rows[1].payloadPerSeatBps);
  console.log(JSON.stringify(rows));
}
