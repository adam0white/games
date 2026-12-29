/** Four isolated ABBA processes. Each loads one exact Exile bundle,
 * warms the same call sites on distinct seeds and uses no tracing in
 * measured intervals. From scratch directory after node bundle.mjs:
 * node warm.mjs 600 87201 1 > timings.ndjson
 * Run longer batches under the shared suite lock. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {registerHooks} from 'node:module';
import {threadCpuUsage} from 'node:process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const [count='600',...args]=process.argv.slice(2);
const seeds=args.length?args.map(Number):[87201,1];
const ticks=Number(count),arm=process.env.HF_AB_ARM;
const warmN=Number(process.env.WARMUPS||3), warmTicks=Number(process.env.WARM_TICKS||Math.min(ticks,155));
const root=process.env.EXILE??'./fixture/exile';
const mode=process.env.MODE??'road';
const n=Number(process.env.SEATS||6);
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
if(!arm){
 const rows=[];
 for(const code of process.env.ORDER||'ABBA'){
  console.error('starting',code);
  const result=execFileSync(process.execPath,[import.meta.filename,...process.argv.slice(2)],{
   encoding:'utf8',env:{...process.env,HF_AB_ARM:code},stdio:['ignore','pipe','inherit'],
  });
  process.stdout.write(result);
  for(const row of result.trim().split('\n').map(s=>JSON.parse(s))){
   const sample=rows.find(v=>v.seed===row.seed);
   if(sample){
    assert.equal(row.private,sample.private,'world and private copies');
    assert.equal(row.seats,sample.seats,'all seat projections');
   }
   rows.push(row);
  }
 }
 for(const k of ['openCPU','tickCPU','totalCPU','openWall','tickWall','totalWall','peak']){
  const mean=label=>{const set=rows.filter(r=>r.arm===label);return set.reduce((sum,r)=>sum+r[k],0)/set.length};
  const A=mean('A'),B=mean('B');
  console.error(k, A.toFixed(2),B.toFixed(2),A?((B/A-1)*100).toFixed(1)+'%':'');
 }
}else{
 assert.ok(arm==='A'||arm==='B');
 const engine=pathToFileURL(resolve('build',arm,'bundle.mjs')).href;
 registerHooks({resolve(specifier,ctx,next){
  return specifier==='./engine.js' && ctx.parentURL.includes('/exile/hf/') ?
   {shortCircuit:true,url:engine}:next(specifier,ctx)
 }});
 const game=s=>import(pathToFileURL(resolve(root,s)).href);
 const {openValley,snapshot,forSeat}=await game('hf/host.js');
 const {prime}=await game('hf/kernel.js');
 const {addPlayer,tick}=await game('frontier/simulation.js');
 const time=()=>{const t=threadCpuUsage();return (t.user+t.system)/1000};
 function sample(seed,length,warmup){
  const w=openValley({seed,difficulty:mode,lived:true});
  const ids=Array.from({length:n},(_,i)=>addPlayer(w,'p'+(i+1)).id);
  const inputs={};
  let peak=0,over50=0,over20=0,over100=0;const frames=new Float64Array(length);
  const start=time(),startWall=performance.now();
  if(!prime(w))throw Error('No opening');
  const postWall=performance.now(),post=time();
  for(let frame=1;frame<=length;frame++){
   let j=0;
   for(const id of ids){
    const angle=frame/20*.83+j++*2.1;
    inputs[id]={x:Math.sin(angle),z:Math.cos(angle),yaw:angle,sprint:frame%180>100};
   }
   const before=performance.now();
   tick(w,inputs);
   const dt=performance.now()-before;
   frames[frame-1]=dt;
   if(dt>20)over20++;
   if(dt>50)over50++;
   if(dt>100)over100++;
   peak=Math.max(peak,dt);
  }
  const endWall=performance.now(),end=time();
  frames.sort();const rank=x=>frames[Math.max(0,Math.ceil(x*length)-1)];
  if(!warmup)console.log(JSON.stringify({
   arm,seed,mode,n,length,warmN,warmTicks,
   openCPU:post-start,tickCPU:end-post,totalCPU:end-start,
   openWall:postWall-startWall,tickWall:endWall-postWall,totalWall:endWall-startWall,peak,over50,over20,over100,p95:rank(.95),p99:rank(.99),p999:rank(.999),
   private:hash(snapshot(w)),seats:hash(ids.map(id=>forSeat(w,id)))
  }));
 }
 for(let i=0;i<warmN;i++)sample(4040+i,warmTicks,true);
 for(const seed of seeds)sample(seed,ticks,false);
}
