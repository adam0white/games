// Raw CPU samples. No layout, GPU, browser scheduler or actual disk writes.
// Keep the game on the harness clock so --perf still includes five-second saves.
import {performance as cpu} from 'node:perf_hooks';
import {page,through,Element} from './harness.mjs';
import {reviewSaves} from './fixtures.mjs';
const sample=(await reviewSaves())['night-unlocked'].save;
  sample.run.company.auto.encore=true;
const perf=process.argv.includes('--perf');
const p=await page(414,725,JSON.stringify({...sample,at:Date.now()}),perf?'?look=c&perf=1':'?look=c');
through(p);
if(perf){globalThis.foxPerf.now=cpu.now.bind(cpu);globalThis.foxPerf.reset();}
let writes=0,clones=0,creates=0,saves=0;
const descriptor=Object.getOwnPropertyDescriptor(Element.prototype,'textContent');
Object.defineProperty(Element.prototype,'textContent',{...descriptor,set(t){writes++;descriptor.set.call(this,t);}});
const clone=structuredClone,create=document.createElement.bind(document),set=localStorage.setItem.bind(localStorage);
globalThis.structuredClone=(...args)=>{clones++;return clone(...args);};
document.createElement=(...args)=>{creates++;return create(...args);};
localStorage.setItem=(key,val)=>{if(key==='fox:run:v1')saves++;return set(key,val);};
const round=n=>+n.toFixed(4);
function measure(name,count=perf||name==='stage'?1200:300) {
  const times=[],animation=[],idle=[];
  let slow=0,latest;
  writes=clones=creates=saves=0;
  for(let i=0;i<count;i++){
    through(p);
    const w=writes,c=clones,k=saves,t=cpu.now();
    p.frame(1,false);const split=cpu.now();p.idle();const end=cpu.now();
    animation.push(split-t);idle.push(end-split);times.push(end-t);
    if(end-t>slow){
      slow=end-t;latest=[i+1,writes-w,clones-c,saves-k].join('/');
    }
  }
  times.sort((a,b)=>a-b);
  const quantile=q=>times[Math.ceil(count*q)-1],median=quantile(.5);
  return {name,count,writes,creates,clones,saves,p50:round(median),p95:round(quantile(.95)),worst:round(slow),
    'worst RAF':round(Math.max(...animation)),'worst idle':round(Math.max(...idle)),
    '>2×':times.filter(t=>t>2*median).length,'worst frame/text/clone/save':latest};
}
const report=[];
for(const name of ['stage','parts','school','manager']){p.goPage(name);report.push(measure(name));}
p.goPage('stage');
for(const id of ['curtain','stars','library','settings']){
  p.press(id);report.push(measure(id));p.press(id==='settings'?'back':'close');
}
console.table(report);
if(perf)globalThis.foxPerf.report();
// A second, optional probe measures *actual intervals* of a Node timer.
// It never substitutes its readings for the unpaced CPU numbers above.
if(process.argv.includes('--cadence')){
  const rows=[];
  for(const name of ['stage','school','curtain']){
    p.goPage(name==='curtain'?'stage':name);
    if(name==='curtain')p.press('curtain');
    const intervals=[];
    let last;
    await new Promise(resolve=>{
      const id=setInterval(()=>{
        const now=cpu.now();
        if(last!=null)intervals.push(now-last);
        last=now;
        through(p);p.frame();
        if(intervals.length>=1200){clearInterval(id);resolve();}
      },1000/60);
    });
    intervals.sort((a,b)=>a-b);
    rows.push({name,intervals:intervals.length,p50:round(intervals[599]),p95:round(intervals[1139]),
      worst:round(intervals.at(-1)),'>2×':intervals.filter(d=>d>2*intervals[599]).length});
  }
  console.log('Node timer intervals (ms), without browser rendering');
  console.table(rows);
}
