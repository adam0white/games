import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { BUILD, rideSignals, rideStages } from '../experiments/exile/frontier/signals.js';
import { lab } from '../experiments/kit/lab.js';

test('Mara’s errand signals accept only fixed stages and coalesce adjacent repeats',()=>{
  assert.equal(BUILD,'2.1.0');
  const events=[];
  const mark=rideSignals({
    event:(type,data)=>events.push({type,data}),
    start:()=>assert.fail('tutorial started an Exile run'),
    end:()=>assert.fail('tutorial ended an Exile run'),
  });
  for(const stage of rideStages){
    mark(stage);mark(stage);
    for(const bad of [null,undefined,'SECRET','constructor','toString','met SECRET',['met'],{stage:'met'},Symbol('met')])mark(bad);
    mark(stage);
  }
  mark('start');mark('met');mark('failed');mark('retry');mark('met');mark('finished');
  assert.deepEqual(events,[...rideStages,'start','met','failed','retry','met','finished'].map(stage=>({type:'ride',data:{stage}})));
});

function area(entries=[]){
  const items=new Map(entries);
  return {getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,String(value)),removeItem:key=>items.delete(key)};
}

test('The real kit gates tutorial events and puts them into its existing envelopes',async()=>{
  const globals={
    location:{href:'http://localhost/exile/',hostname:'localhost',search:''},
    navigator:{globalPrivacyControl:false,doNotTrack:null},
    innerWidth:400,innerHeight:760,
  };
  const previous=Object.fromEntries(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
  try{
    const open=({seen=true,off=false}={})=>{
      const records=[];
      const localStorage=area([['hf-lab-player','a'.repeat(32)],...(off?[['hf-lab-recording-off','1']]:[])]);
      const rec=lab('exile',{
        version:BUILD,trace:false,afterNotice:seen,storage:{localStorage,sessionStorage:area()},
        fetch:async(_url,init)=>{
          records.push(JSON.parse(gunzipSync(Buffer.from(init.body)).toString()));
          return {status:200,json:async()=>null};
        },
      });
      return {rec,records,mark:rideSignals(rec)};
    };
    const allowed=open();
    assert(allowed.rec.on);
    allowed.mark('start');allowed.mark('met');
    for(let i=0;i<200&&allowed.records.length<2;i++)await delay(10);
    assert.equal(allowed.records.length,2);
    assert(allowed.records.every(r=>r.kind==='run'&&r.data.outcome==='between-runs'));
    assert.deepEqual(allowed.records.flatMap(r=>r.data.events.map(e=>e.data.stage)).sort(),['met','start']);

    // Opening and closing the real play run is a caller operation, never a tutorial operation.
    allowed.rec.start({mode:'solo'});allowed.mark('start');allowed.mark('mounted');allowed.mark('arrived');allowed.mark('finished');
    await delay(50);
    assert.equal(allowed.records.length,2,'no extra run or between-run event during existing play');
    allowed.rec.end('left',{});
    for(let i=0;i<200&&allowed.records.length<4;i++)await delay(10);
    const runs=allowed.records.filter(r=>r.kind==='run'&&r.data.outcome!=='between-runs');
    assert.equal(runs.length,1);
    assert.equal(runs[0].data.start.mode,'solo');
    assert.deepEqual(runs[0].data.events.map(e=>[e.type,e.data]),['start','mounted','arrived','finished'].map(stage=>['ride',{stage}]));
    assert.equal(allowed.records.filter(r=>r.kind==='events').length,1,'only the usual run-end event record');

    for(const config of [{seen:false},{off:true}]){
      const denied=open(config);
      assert.equal(denied.rec.on,false);
      denied.mark('start');denied.mark('finished');
      denied.rec.start({mode:'solo'});denied.mark('retry');denied.rec.end('left',{});
      await delay(50);
      assert.deepEqual(denied.records,[]);
    }
    globalThis.navigator.globalPrivacyControl=true;
    const privatePage=open();
    assert.equal(privatePage.rec.on,false);
    privatePage.mark('start');privatePage.mark('finished');
    await delay(50);
    assert.deepEqual(privatePage.records,[]);
  }finally{
    for(const [key,descriptor] of Object.entries(previous)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});

const cli=fileURLToPath(new URL('../experiments/exile/telemetry.mjs',import.meta.url));
const at=Date.UTC(2026,11,29);
const event=(stage,extra={})=>({type:'ride',data:{stage,...extra}});
const record=(id,data,extra={})=>({
  game:'exile',kind:'run',runId:id,player:'SECRET-account',at,build:{a:BUILD},...extra,
  data:{format:'kit-lab/1',started:at,ended:at+60000,outcome:'left',events:[],...data},
});
const title=(id,stage,extra={})=>record(id,{outcome:'between-runs',events:[event(stage,{caption:'SECRET'})]},extra);

function report(records,...args){
  const dir=mkdtempSync(join(tmpdir(),'exile-tutorial-report-'));
  try{
    mkdirSync(join(dir,'linked'));
    // The two files deliberately repeat one stored envelope.
    writeFileSync(join(dir,'linked','test-exile-one.json'),JSON.stringify(records));
    writeFileSync(join(dir,'linked','test-exile-two.json'),JSON.stringify([records[0]]));
    const html=join(dir,'report.html'),csv=join(dir,'report.csv');
    const text=execFileSync(process.execPath,[cli,dir,'--html='+html,'--csv='+csv,...args],{encoding:'utf8'});
    const sheet=readFileSync(csv,'utf8'),page=readFileSync(html,'utf8');
    const [header,...lines]=sheet.trim().split('\n'),keys=header.split(',');
    const rows=lines.map(line=>Object.fromEntries(line.split(',').map((cell,i)=>[keys[i],JSON.parse(cell)])));
    return {rows,text,all:[text,page,sheet].join('\n')};
  }finally{rmSync(dir,{recursive:true,force:true});}
}

test('The reader aggregates recorded stages by title/run and source without raw data',()=>{
  const first=record('play',{part:0,outcome:null,events:[event('start'),event('mounted')]});
  const last=record('play',{part:1,parts:2,final:true,start:{mode:'solo',screens:1},events:[
    event('arrived'),event('finished'),event('retry'),event('start'),event('SECRET'),event(['met']),event({stage:'met'}),
  ]});
  const unattributedAgentTitle=title('agent-title','start');
  const records=[
    title('title-1','start'),title('title-2','retry'),title('title-3','start'),title('title-4','skip'),
    title('title-without-build','met',{build:undefined}),
    title('bad-stage','SECRET'),title('bad-array',['finished']),title('bad-prototype','constructor'),
    first,last,first,
    unattributedAgentTitle,{...unattributedAgentTitle,runSource:'agent'},
    title('agent-title-2','failed',{runSource:'agent'}),
    record('agent-run',{part:0,outcome:null,events:[event('start')]},{runSource:'agent'}),
    record('agent-run',{part:1,parts:2,final:true,events:[event('finished')]}),
    record('bot-run',{start:{bot:true},events:[event('retry')]}),
    title('legacy-convoy','start',{build:{a:'0.6'}}),
  ];
  const aggregate=rows=>rows.filter(r=>r.record==='tutorial-total').map(r=>[r.context,r.who,r.stage,r.events]);
  const normal=report(records);
  assert.deepEqual(aggregate(normal.rows),[
    ['title','unattributed','start',2],['title','unattributed','met',1],['title','unattributed','retry',1],['title','unattributed','skip',1],
    ['in-game','unattributed','start',2],['in-game','unattributed','mounted',1],['in-game','unattributed','arrived',1],
    ['in-game','unattributed','finished',1],['in-game','unattributed','retry',1],
  ]);
  assert.equal(normal.rows.filter(r=>r.record==='run').length,1,'a joined household remains one run');
  assert.equal(normal.rows.filter(r=>r.record==='between-runs').length,0,'no individual tutorial rows');
  const withAgents=report(records,'--agents');
  assert.deepEqual(aggregate(withAgents.rows).filter(row=>row[1]==='agent'),[
    ['title','agent','start',1],['title','agent','failed',1],['in-game','agent','start',1],
    ['in-game','agent','finished',1],['in-game','agent','retry',1],
  ]);
  for(const output of [normal,withAgents]){
    assert.doesNotMatch(output.all,/SECRET|constructor|agent-title|title-without-build/);
    assert.match(output.text,/Mara’s errand · recorded stage events/);
    assert.match(output.text,/title\s+unattributed\s+start\s+2/);
    for(const row of output.rows.filter(r=>r.record==='tutorial-total')){
      assert.equal(row.when,'');
      assert.equal(row.build,'');
    }
  }
  assert.match(withAgents.text,/in-game\s+agent\s+finished\s+1/);
});
