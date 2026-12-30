// A pair of occupied, synthetic rooms. Never pass a household or a player record.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,existsSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {readControls,resumeControl} from '../../../scripts/exile-market-copy.mjs';
import {fresh,learning} from '../../../experiments/exile/hf/host.js';

const root=resolve(import.meta.dirname,'../../..');
const flag=process.argv[2],profile=flag==='--current'?fresh:flag==='--learning'?learning:null;
const [mode,seedText='20261229',path,...extra]=process.argv.slice(profile?3:2);
const create=mode==='--run', seed=Number(seedText);
assert((create||mode==='--read')&&Number.isSafeInteger(seed)&&seed>=0&&!extra.length,
  'Use [--current|--learning] --run [seed] [new-directory] or [--current|--learning] --read seed directory');
assert(create||path,'Supply the directory holding both histories');
const out=path?resolve(path):mkdtempSync(join(tmpdir(),'exile-build-'));
if(create&&path)mkdirSync(out,{mode:0o700});
const years=Array.from({length:8},(_,i)=>i+1);
const arms=['cancel','granary'];
const file=(arm,i)=>join(out,'build-'+arm+'-'+i);
if(create){
  console.error('Writing synthetic rooms to',out);
  for(const i of years)for(const arm of arms){
    const env={...process.env,EXILE_STUDY_LIVES:'1',EXILE_STUDY_FOOD:'1',EXILE_STUDY_TRAVELLERS:'1',
      EXILE_STUDY_PROJECT:arm,EXILE_MARKET_COPY:file(arm,i)+'.gz'};
    delete env.EXILE_MARKET_INPUT;
    delete env.EXILE_MARKET_PREVIOUS;
    if(i>1){
      env.EXILE_MARKET_INPUT=file(arm,i-1)+'.gz';
      env.EXILE_MARKET_PREVIOUS=file(arm,i-1)+'.ndjson';
    }
    console.error('Year',i,arm);
    const args=['scripts/bench-exile-kernel.mjs',...(profile?[flag]:[]),'16','6',seedText,'road','tick','prime'];
    const proc=spawnSync(process.execPath,args,
      {cwd:root,env,stdio:['ignore','pipe','inherit'],maxBuffer:4_000_000});
    if(proc.error)throw proc.error;
    assert.equal(proc.status,0,arm+' stopped in year '+i);
    assert(existsSync(env.EXILE_MARKET_COPY));
    writeFileSync(file(arm,i)+'.ndjson',proc.stdout,{flag:'wx',mode:0o600});
  }
}

const sum=(xs,f)=>xs.reduce((t,x)=>t+f(x),0);
function report(arm){
  const rank=Number(arm==='granary');
  const logs=years.map(i=>file(arm,i)+'.ndjson');
  const {options:o,rows,trace}=readControls(logs);
  assert.equal(o.edition,profile?.hf,'Wrong granary edition');
  for(const [key,val] of Object.entries({seed,project:arm,days:128,seats:6,lived:true,difficulty:'road',
    opening:'prime',ticksPerDay:6000,mode:'tick',weatherFronts:true}))assert.equal(o[key],val,key);
  const pop=[];
  let short=0,shortDates=0;
  for(const [i,r] of rows.entries()){
    assert.equal(r.day,i+1);
    assert.equal(r.samples,6000);
    assert.equal(r.granary.rank,rank);
    assert.equal(r.granary.grain,Math.min(16,2*rank*r.day));
    const {fromStalls=0,fromGranary=0,served=0,stock=0,gifts=0,short:last=0}=r.lives.kitchens??{};
    assert.equal(gifts,0);
    assert.equal(fromGranary,r.granary.sent);
    assert.equal(fromGranary+fromStalls,served+stock);
    assert(last>=short&&last<=r.day+1);
    if(last>short)shortDates++;
    short=last;
    assert.equal(r.lives.travellers.alive,6);
    assert.equal(r.lives.travellers.downed,0);
    const groups=['posts','workshops','civilians','road'].map(k=>r.lives[k]);
    assert.deepEqual(groups.map(g=>g.total),[8,6,7,6]);
    pop.push({dawn:r.day+1,alive:sum(groups,g=>g.alive),standing:sum(groups,g=>g.alive-g.downed),
      owners:groups[1].alive-groups[1].downed});
    assert.equal(r.market.paid,Object.values(r.market.trades).filter(t=>t.units>0).length);
    if((i+1)%16===0){
      const batch=(i+1)/16;
      const {saved,first}=resumeControl(file(arm,batch)+'.gz',logs[batch-1],o);
      assert.equal(first,i+2);
      const w=JSON.parse(saved.world);
      assert.equal(w.hf,o.edition,'Wrong saved edition');
      assert.deepEqual([w.day,w.tick,w.built.granary,w.stores.grain],[i+2,6000*(i+1),rank,r.granary.grain]);
      assert.equal(w.kitchens?.served??0,served);
      assert.equal(w.kitchens?.stock??0,stock);
    }
  }
  const end=rows.at(-1);
  const first=rows.find(r=>r.granary.sent);
  const summary={trace,seed,firstDeposit:first?first.day+1:null,
    firstLoss:pop.find(p=>p.alive<27)?.dawn??null,atDawn:pop.filter(p=>[97,113,129].includes(p.dawn)),
    granary:end.granary,kitchens:end.lives.kitchens,shortDates,
    missedBreakfasts:sum(rows,r=>r.market.missed.length),deliveries:sum(rows,r=>r.market.paid),
    finalYearDeliveries:sum(rows.slice(-16),r=>r.market.paid)};
  return {summary,conditions:rows.map(r=>[r.day,r.hf,r.build,r.market.weather,r.market.season])};
}
const [control,built]=arms.map(report);
assert.deepEqual(control.conditions,built.conditions);
console.log(JSON.stringify({cancel:control.summary,built:built.summary},null,2));
