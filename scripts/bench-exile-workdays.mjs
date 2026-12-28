// Local authority time with every seat occupied. Compare the same script
// against a second snapshot. This excludes networking, rendering and storage.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createWorld, addPlayer, tick, restore, command } from '../experiments/exile/frontier/simulation.js';
import { response } from '../experiments/exile/frontier/economy.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';

const seats=['p1','p2','p3','p4','p5','p6'];
const q=(values,p)=>Math.round(values.slice().sort((a,b)=>a-b)[Math.ceil(values.length*p)-1]*1000)/1000;
const stats=values=>({n:values.length,medianMs:q(values,.5),p95Ms:q(values,.95)});
function fresh(){
  const w=createWorld({seed:87201,difficulty:'hearth'});
  for(const id of seats)addPlayer(w,id);
  return w;
}
function timed(rows,fn){
  const started=performance.now();
  const value=fn();
  rows.push(performance.now()-started);
  return value;
}

const batches=[],first=[],rests=[],quotes=[],reloads=[],bytes=[];
const warm=4,days=64;
let awake=fresh(),rested=fresh();
for(let i=0;i<warm+days;i++){
  for(let second=0;second<awake.dayLength/HZ;second++){
    const start=performance.now();
    for(let j=0;j<HZ;j++)tick(awake);
    if(i>=warm)(awake.dayTime?batches:first).push(performance.now()-start);
  }
  timed(i>=warm?rests:[],()=>{
    for(const id of seats)assert(command(rested,id,{kind:'rest'}).ok);
  });
  const raw=JSON.stringify(awake);
  if(i>=warm)bytes.push(Buffer.byteLength(raw));
  awake=timed(i>=warm?reloads:[],()=>restore(raw));
  assert.equal(JSON.stringify(awake),raw);
  for(const key of ['market','consumption','residents','carriers','regrow'])assert.deepEqual(awake[key],rested[key]);
  timed(i>=warm?quotes:[],()=>{
    for(const p of Object.values(awake.players)){
      for(const id of Object.keys(awake.residents))assert(Number.isFinite(response(awake,p,id).margin));
    }
  });
}
console.log(JSON.stringify({
  node:process.version,seed:awake.seed,seats:seats.length,days,warmupDays:warm,peakBytes:Math.max(...bytes),
  twentyTicks:stats(batches),twentyTicksWithDawn:stats(first),
  unanimousRest:stats(rests),asksForAll48Pairs:stats(quotes),restore:stats(reloads)
},null,2));
