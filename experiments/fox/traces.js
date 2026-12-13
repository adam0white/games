// Persist only an example's input. Derived positions, crew, events and
// anchors are reconstructed by the job, then checked by its normal replay.
import {list,roster} from './jobs/index.js';
import {create} from './sim.js';
import {lines,rows,encode,decode} from './compact.js';

// Stable format-2 vocabulary. Later unlocks fall back to their string id.
const unlocks='moon still telling drift gust knock fox longWick sharp wide result face1 face2 counter last face3 wick bought face4 face5 cloth offer face6 face7 face8 seats copy thread production flow retake reels compare windows forecast encore factor trick stars bird bird_breeze bird_beat tourChoice tour buyer auto waiting bite bite_drop bite_swing orders class specialty groups crowd school pupils lamp open opening lamp_give lamp_side'.split(' ');
const unlockIds=new Map(unlocks.map((k,i)=>[k,i]));
const memory=new WeakMap();
function trace(t,exact){
  const prior=memory.get(t);
  if(prior && (exact || prior[3]!==1 || t.job!=='moon'))return prior;
  const n=list.indexOf(t.job)+1;
  const {crew,speeds,...set}=t.set;
  const pecks=new Set(t.events.filter(e=>e.name==='peck').map(e=>t.anchors.find(a=>a.name===e.anchor).tick+e.dt));
  const raw=t.path.slice(n===1?0:1).map((p,i)=>{
    if(n===1)return [Math.round(p[2]*1000)];
    if(n===2)return [p[2],+pecks.has(i+1)];
    if(n===5)return p[6]?p.slice(2,7):[500,500,0,0,0];
    if(n===6)return [p[2]];
    if(n===4||n===8)return p.slice(2,4);
    return p.slice(2,5);
  });
  // Keep every button transition. Interpolate positions between samples.
  // Sparse taps, flicks, lifts and the kitchen grip have exact tick times.
  const interval=(!exact && [1,2,3,4,7,9].includes(n) && raw.length>180)?Math.ceil(raw.length/40):1;
  const points=[];
  if(interval>1)raw.forEach((row,i)=>{
    if(i%interval===0 || i===raw.length-1 || (n!==4 && n!==1 && (raw[i-1]?.at(-1)!==row.at(-1)||raw[i+1]?.at(-1)!==row.at(-1))))
      points.push([i,...row.map((x,k)=>n>=2 && n<=4 && (k===0 || n!==2 && k===1)?Math.round(x/10):x)]);
  });
  const packed=[n,t.seed,set,interval,lines(interval>1?points:raw)];
  // Bird and Answer only issue production recordings on a pass.
  // If interpolation misses a cue, preserve that hand at its original ticks.
  if(interval>1 && set.mode==='production' && (n===2 || n===7)){
    const test=expand(packed,{},true);
    if(!test){packed[3]=1;packed[4]=lines(raw);}
  }
  memory.set(t,packed);
  return packed;
}
function expand([n,seed,set,interval,data],inherit,probe=false){
  const points=rows(data),input=[];
  if(interval>1)for(const [i,...p] of points){
    if(n>=2 && n<=4){p[0]*=10;if(n!==2)p[1]*=10;}
    if(i>=36000||i<input.length)throw Error('Bad timing');
    const start=input.length-1,a=input[start];
    for(let k=start+1;k<i;k++)input.push(p.map((x,j)=>Math.round(a[j]+(x-a[j])*(k-start)/(i-start))));
    input.push(p);
  }
  const t=roster.get(n).rebuild(seed,set,interval>1?input:points,inherit);
  if(probe)return t;
  if(!t)throw Error('Incomplete recording');
  memory.set(t,[n,seed,set,interval,data]);
  return t;
}
// Lamp derives the same three short films on first play and on resume.
// Cache by immutable recording so a repaint never rebuilds a performance.
const films=new WeakMap();
export function filmSource(t){
  if(!t)return t;
  const packed=trace(t,false);
  if(!films.has(packed))films.set(packed,expand(packed,{}));
  return films.get(packed);
}
function graph(values){
  const count=Math.min(64,values.length);
  return Uint8Array.from({length:count},(_,i)=>Math.round(255*Math.max(0,Math.min(1,
    values[Math.round(i*(values.length-1)/Math.max(1,count-1))]/1000))));
}
function book(run,n){return n===1?run:run.roles[n];}
function checkpoint(scene){
  if(!scene)return null;
  const c={...scene};
  if(c.crew)c.crew=true;
  if(c.path?.length){
    if(c.top?.path===c.path)c.path=true;
    else c.path=lines(c.path.map(p=>[Math.round(p[2]*1000)]));
  }
  for(const k of ['moves','inputs'])if(c[k]?.length){
    const scalar=typeof c[k][0]==='number';
    if(c[k].every(row=>scalar?Number.isSafeInteger(row):Array.isArray(row)&&row.length===c[k][0].length&&row.every(Number.isSafeInteger))){
      c[k]=lines(scalar?c[k].map(x=>[x]):c[k]);
      if(scalar)c.scalar=true;
    }
  }
  return c;
}
export function compact(state){
  const tapes=[],ids=new Map(),h=state.run;
  function save(t,exact=true){
    if(!t)return t;
    const data=trace(t,exact);
    if(!ids.has(data)){ids.set(data,tapes.length);tapes.push(data);}
    return ids.get(data);
  }
  const run={...h,roles:{},company:{...h.company,jobs:[]}};
  if(h.screen!=='replay')delete run.performer;
  run.unlocked=h.unlocked.map(k=>unlockIds.get(k)??k);
  for(const [n,b] of Object.entries(h.roles))run.roles[n]={...b};
  for(const j of h.company.jobs){
    const b=book(run,j.job);
    if(b){
      const library={},sets={},trails={};
      for(const {id} of j.takes){
        if(id===j.take.id){
          library[id]=save(b.library[id],b.library[id]===state.scene?.top);
          if(b.sets?.[id])sets[id]=b.sets[id];
        }
        const values=b.trails?.[id] ?? (id!==j.take.id && b.library[id]?.path.map(p=>p[2]));
        if(values?.length)trails[id]=graph(values);
      }
      b.library=library;b.sets=sets;b.trails=trails;
    }
    if(j.take || j.attempts || j.scores?.length){
      const last=j.takes.some(t=>t.id===j.last?.id)?j.last.id:j.last;
      run.company.jobs.push({...j,take:j.take?.id??null,last});
    }
  }
  for(const k of ['copy','previousHand','practiceTake'])run[k]=save(h[k]);
  const scene=checkpoint(state.scene);
  if(scene)scene.top=save(scene.top);
  const result=state.result&&{...state.result,take:save(state.result.take)};
  return encode({run,scene,result,at:state.at,tapes});
}
export function unpack(file){
  const {run,scene,result,at,tapes}=decode(file),cache=new Map(),inherit={};
  run.unlocked=run.unlocked.map(k=>typeof k==='number'?unlocks[k]:k);
  const jobs=create(run.company.seed).jobs;
  for(const j of run.company.jobs){
    if(j.take!=null)j.take=j.takes.find(t=>t.id===j.take);
    if(typeof j.last==='number')j.last=j.takes.find(t=>t.id===j.last);
    jobs[j.job-1]=j;
  }
  run.company.jobs=jobs;
  function fetch(id){
    if(id==null)return id;
    if(!cache.has(id))cache.set(id,expand(tapes[id],inherit));
    return cache.get(id);
  }
  function lazy(o,k,id=o[k]){
    if(id==null)return;
    const set=value=>Object.defineProperty(o,k,{value,writable:true,configurable:true,enumerable:true});
    Object.defineProperty(o,k,{enumerable:true,configurable:true,get(){const t=fetch(id);set(t);return t;},set});
  }
  for(const j of jobs){
    const b=book(run,j.job);
    if(!b)continue;
    for(const [k,v] of Object.entries(b.trails))b.trails[k]=Array.from(v,x=>Math.round(x*1000/255));
    if(j.take){
      const id=b.library[j.take.id];
      lazy(b.library,j.take.id,id);
      if(j.job<4)lazy(inherit,list[j.job-1],id);
    }
  }
  for(const k of ['copy','previousHand','practiceTake'])lazy(run,k);
  if(result)lazy(result,'take');
  if(scene){
    lazy(scene,'top');
    if(scene.path===true)scene.path=scene.top.path;
    else if(scene.path instanceof Uint8Array)scene.path=roster.get(1).expandHand(scene,rows(scene.path).map(r=>r[0]));
    if(run.job===4)scene.crew=roster.get(4).helpers(inherit);
    for(const k of ['moves','inputs'])if(scene[k] instanceof Uint8Array){
      const moves=rows(scene[k]);
      scene[k]=scene.scalar?moves.map(r=>r[0]):moves;
    }
    delete scene.scalar;
  }
  return {run,scene,result,at};
}
