// CPU cost with the Node harness. No browser, pixel work or real frame intervals.
import {performance as cpu} from 'node:perf_hooks';
import {page,through,Element} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
const saves=await reviewSaves();
const perf=process.argv.includes('--perf');
const sample=saves['night-unlocked'].save;
const p=await page(414,725,JSON.stringify({...sample,at:Date.now()}),perf?'?look=c&perf=1':'?look=c');
through(p);
if(perf){
  console.log('Node CPU only. Synthetic RAF intervals. Empty canvas and DOM.');
  performance.now=cpu.now.bind(cpu);
  globalThis.foxPerf.reset();
}
let writes=0;
const descriptor=Object.getOwnPropertyDescriptor(Element.prototype,'textContent');
Object.defineProperty(Element.prototype,'textContent',{...descriptor,set(t){writes++;descriptor.set.call(this,t);}});
function measure(name,count) {
  const times=[];
  writes=0;
  for(let i=0;i<count;i++){
    through(p);const t=cpu.now();p.frame();times.push(cpu.now()-t);
  }
  times.sort((a,b)=>a-b);
  console.log(name,count,'frames, text assignments',writes,'ms p50/p95/worst',...[.5,.95,1].map(f=>times[Math.ceil(count*f)-1].toFixed(3)));
}
p.goPage('stage');measure('stage',1200);
for(const name of ['parts','school','manager']){p.goPage(name);measure(name,300);}

p.goPage('stage');
for(const id of ['curtain','stars','library','settings']){
  p.press(id);measure(id,300);p.press(id==='settings'?'back':'close');
}
if(perf)globalThis.foxPerf.report();
