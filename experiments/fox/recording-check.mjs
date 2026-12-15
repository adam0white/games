// Exercise the actual gzip transport with a deterministic wall clock and no network.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {lab} from '../kit/lab.js';
import {mock} from 'node:test';
const start=1800000000000;
mock.timers.enable({apis:['Date','setTimeout'],now:start});
const store=new Map(),events={};
const area={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
const element=()=>({style:{},isConnected:true,checkVisibility:()=>true,append(...args){this.input=args[0]},remove(){},setAttribute(){},addEventListener(k,f){this[k]=f;}});
let lines=0;
Object.assign(globalThis,{location:{hostname:'localhost',search:''},innerWidth:390,innerHeight:844,
 document:{createElement:element,body:{append(){lines++;}},addEventListener(){}},
 addEventListener:(k,f)=>(events[k]??=[]).push(f)});
const posts=[];
const rec=lab('fox',{storage:{localStorage:area,sessionStorage:area},fetch:async(_,request)=>{
  assert.ok(request.keepalive);
  posts.push({time:Date.now()-start,...JSON.parse(gunzipSync(request.body))});
  if(posts.length===1)return {status:429,headers:new Headers({'Retry-After':'32'})};
  if(posts.length===2)throw new Error('offline');
  return {status:200};
}});
rec.notice(element());
const wait=async ms=>{
 mock.timers.tick(ms);
 await new Promise(resolve=>setImmediate(resolve));
 await new Promise(resolve=>setImmediate(resolve));
 await new Promise(resolve=>setImmediate(resolve));
};
const until=async n=>{for(let i=0;i<2000 && posts.length<n;i++)await wait(0);await wait(0);};
const queue=()=>JSON.parse(area.getItem('hf-lab-kit-queue')??'[]');
rec.start({version:'0.44.0'});rec.event('take',{score:94});rec.end('checkpoint');
await until(1);await wait(31999);
assert.equal(posts.length,1,'no simultaneous end records, respect Retry-After');
assert.ok(queue().some(x=>x.r.id===posts[0].id));
await wait(1);await until(2);
await wait(39999);assert.equal(posts.length,2);
await wait(1);await until(3);
assert.deepEqual(posts.map(p=>p.time),[0,32000,72000]);
assert.ok(posts.every(p=>p.id===posts[0].id && p.data.events[0].data.score===94));
assert.equal(lines,1);
await wait(20000);await until(4);
assert.equal(posts[3].kind,'events');assert.equal(queue().length,0);
await wait(20000);rec.start({});rec.event('take',{score:90});
events.pagehide.forEach(fn=>fn({}));await until(5);
assert.equal(posts[4].data.events[0].data.score,90);
rec.toggle({append(label){label.input.checked=false;label.input.change();}});
await wait(60000);assert.equal(posts.length,5);assert.equal(queue().length,0);
mock.timers.reset();
console.log('PASS 429, retry-after, offline, exponential retry, identical events, quiet notice, keepalive, opt-out');
