// ?debug=1 adds User Timing entries to the browser trace. No player data.
let enabled = new URLSearchParams(globalThis.location?.search).get('debug') === '1';
export function mark(name) {
  if (enabled) performance.mark?.('fox:' + name);
}
export function end(name) {
  if (!enabled || !performance.measure) return;
  const label = 'fox:' + name;
  performance.measure(label, label);
  performance.clearMarks(label);
  performance.clearMeasures(label);
}

// Local diagnostics only. Store a bounded sample of each screen. Report
// frame intervals separately from CPU time (GPU completion is asynchronous).
export let perf;
export function instrument(search) {
  enabled=new URLSearchParams(search).get('debug')==='1';
  if (new URLSearchParams(search).get('perf')!=='1') return perf=undefined;
  const screens=new Map(), limit=7200;
  const columns=['interval','cpu','simulation','dom','draw'];
  let sample, previous, last, start, drawing, draw, dom, writes;
  function record(values,n,value){values[n%limit]=value;}
  function report(){
    const rows=[];
    for(const [screen,s] of screens){
      for(const key of columns){
        const times=s[key].slice(0,Math.min(limit,key==='interval'?s.intervals:s.count)).sort();
        if(!times.length)continue;
        const time=q=>+times[Math.ceil(q*times.length)-1].toFixed(3);
        rows.push({screen,ms:key,n:times.length,p50:time(.5),p95:time(.95),worst:time(1),writes:s.writes});
      }
    }
    console.table(rows);
    return rows;
  }
  perf={
    now:()=>performance.now(),
    reset(){screens.clear();previous=undefined;},
    report,
    begin(name,stamp){
      if(!screens.has(name)){
        const s={count:0,intervals:0,writes:0};
        for(const k of columns)s[k]=new Float64Array(limit);
        screens.set(name,s);
      }
      sample=screens.get(name);
      if(previous===sample)record(sample.interval,sample.intervals++,stamp-last);
      last=stamp;previous=sample;
      writes=dom=draw=0;
      start=perf.now();
    },
    mutation(t){if(sample){dom+=perf.now()-t;writes++;}},
    paint(){drawing=perf.now()-dom;},
    painted(){draw+=perf.now()-dom-drawing;},
    finish(){
      const cpu=perf.now()-start, n=sample.count++;
      record(sample.cpu,n,cpu);
      record(sample.dom,n,dom);
      record(sample.draw,n,draw);
      record(sample.simulation,n,Math.max(0,cpu-dom-draw));
      sample.writes+=writes;sample=null;
    }
  };
  // Ignore background intervals. No upload, DOM overlay or periodic timer.
  document.addEventListener('visibilitychange',()=>{previous=undefined;if(document.hidden)report();});
  globalThis.foxPerf=perf;
  return perf;
}

// Shared mutation probes. Reading an inline value never forces computed style.
export function write(el,key,value){
  if(el[key]===value)return false;
  const then=perf && perf.now();
  el[key]=value;
  perf?.mutation(then);
  return true;
}
export function data(el,key,value){return write(el.dataset,key,String(value));}
export function attr(el,key,value){
  if(el.getAttribute(key)===value)return;
  const then=perf && perf.now();
  el.setAttribute(key,value);
  perf?.mutation(then);
}
export function css(el,key,value){
  if((el.style.getPropertyValue?.(key)??el.style[key])===value)return;
  const then=perf && perf.now();
  el.style.setProperty(key,value);
  perf?.mutation(then);
}
export function flag(el,key,on){
  if(el.classList.contains(key)===!!on)return;
  const then=perf && perf.now();
  el.classList.toggle(key,!!on);
  perf?.mutation(then);
}
