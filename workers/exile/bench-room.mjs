// A local CPU/representation comparison, not a Cloudflare bill or a network
// measurement. Run under the suite lock. No browser, service calls or timers.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { addPlayer, createWorld, restore, tick } from '../../experiments/exile/frontier/simulation.js';
import { HZ, DAY_LENGTH } from '../../experiments/exile/frontier/mechanics.js';
import { downlink, receiver } from '../../experiments/exile/frontier/stream.js';
import { motion, project } from '../../experiments/exile/frontier/protocol.js';

const seed=87201;
const encode=v=>JSON.stringify(v);
const hash=value=>createHash('sha256').update(value).digest('hex');
const round=n=>Math.round(n*1000)/1000;
const p95=times=>times.toSorted((a,b)=>a-b)[Math.floor(times.length*.95)];
function measure(count,compressed,length=DAY_LENGTH){
  const w=createWorld({seed,difficulty:'road'});
  const seats=Array.from({length:count},(_,i)=>{
    const id=addPlayer(w,'p'+(i+1)).id;
    const stream=compressed?downlink(id):{state:w=>({type:'state',world:project(w,id)}),frame:w=>motion(w,id)};
    return {id,stream,decode:receiver()};
  });
  const inputs={},samples=[];
  let bytes=0,largest=0,steps=0,encodes=0,commits=0,checkpoints=0;
  let sent=-1,change=-100,next=-1;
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
    const save=frame%(HZ*20)===0;
    const copy=save?encode(w):'';
    const afterSave=performance.now();
    if(save){commits++;checkpoints+=afterSave-afterTick;}
    const dirty=w.seq!==sent;
    const packets=[];
    if(next<=frame||dirty){
      const state=dirty||frame-change>=HZ*2.5||frame===length;
      for(const {stream} of seats)packets.push(encode(state?stream.state(w):stream.frame(w)));
      if(state){sent=w.seq;change=frame;}
      next=frame+2;
    }
    const finish=performance.now();
    encodes+=finish-afterSave;
    samples.push(finish-before);
    // The projected wire and actual checkpoints stay outside the timed loop.
    if(copy){
      assert.deepEqual(restore(copy),JSON.parse(copy));
      largest=Math.max(largest,Buffer.byteLength(copy));
    }
    for(const [i,packet] of packets.entries()){
      const size=Buffer.byteLength(packet);bytes+=size;
      if(frame===1)start.push(size);
      if(!compressed)continue;
      const msg=JSON.parse(packet),view=seats[i].decode(msg);
      assert.equal(view?.tick,frame);
      if(msg.type==='state')assert.deepEqual(view,JSON.parse(encode(project(w,seats[i].id))));
    }
  }
  return {count,compressed,frames:length,payloadPerSeatBps:Math.round(bytes/(count*length/HZ)),
    firstSnapshotBytes:Math.max(...start),peakCheckpointBytes:largest,commits,
    meanStepMs:round(steps/length),meanEncodeMs:round(encodes/length),meanCheckpointMs:round(checkpoints/(commits||1)),
    p95Ms:round(p95(samples)),maxMs:round(Math.max(...samples)),totalMs:Math.round(steps+checkpoints+encodes),
    final:hash(encode(w))};
}
for(const count of [1,2,6]){
  for(const mode of [true,false])measure(count,mode,150);
  const rows=[true,false,false,true].map(mode=>measure(count,mode));
  assert.equal(new Set(rows.map(v=>v.final)).size,1);
  assert.ok(rows[0].payloadPerSeatBps<rows[1].payloadPerSeatBps);
  console.log(JSON.stringify(rows));
}
