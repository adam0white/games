// Local synthetic benchmarks only. A continuation needs the final dawn of
// the preceding run and that run's public digest. This is not a save importer.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';

const mark='Alder synthetic market study 1\n';
const digest=text=>createHash('sha256').update(text).digest('hex');
const settings=['seed','seats','difficulty','mode','opening','weatherFronts','edition'];
const same=(a,b)=>{
  assert.equal(a.project,b.project,'Different first morning for a continued world');
  assert.equal(!!a.lived,!!b.lived,'Different traveller rules for a continued world');
  for(const k of settings)assert.equal(a[k],b[k],'Different '+k+' for a continued world');
};

export function saveControl(file,text,paired){
  assert(digest(text)===paired,'Wrong dawn copy');
  writeFileSync(file,gzipSync(mark+text),{flag:'wx',mode:0o600});
}

function report(file){
  const [setup,...rows]=readFileSync(file,'utf8').split('\n')
    .filter(line=>line.startsWith('{')).map(line=>JSON.parse(line));
  assert.equal(setup.version,10);
  assert.equal(setup.mode,'tick','The market study uses ordinary ticks');
  assert.equal(setup.days,rows.length,'Incomplete run');
  const first=setup.first??1;
  assert(rows.length&&rows.every((r,i)=>r.day===first+i&&r.market?.day===r.day&&
    r.market.gap===0&&Number.isInteger(r.market.stock)&&/^[0-9a-f]{64}$/.test(r.paired)),
    'Missing market observations');
  assert(rows.every(r=>r.build===rows[0].build&&r.hf===rows[0].hf),'Mixed engine builds');
  if(setup.edition!==undefined)
    assert(setup.lived&&rows[0].hf==='@adam0white/human-framework@'+setup.edition,'Wrong engine for this edition');
  return {setup,rows};
}

export function resumeControl(input,previous,expected){
  if(!input&&!previous)return;
  assert(input&&previous,'Give both the synthetic copy and its previous benchmark output');
  const {setup,rows}=report(previous);
  same(setup,expected);
  const end=rows.at(-1);
  const raw=gunzipSync(readFileSync(input)).toString('utf8');
  assert(raw.startsWith(mark),'Expected a local synthetic market study');
  const text=raw.slice(mark.length);
  assert(digest(text)===end.paired,'The dawn copy and benchmark output differ');
  const saved=JSON.parse(text);
  assert(digest(saved.world)===end.world,'The valley and benchmark output differ');
  return {saved,previous:end.paired,first:end.day+1};
}

// Joining the reports must give the same trace as an uninterrupted run.
// Keep timings and local storage sizes out. A missing or repeated batch,
// a different checkpoint or a changed public receipt affects this check.
export function readControls(files){
  const {setup,rows}=report(files[0]);
  assert(!setup.previous&&rows[0].day===1,'Start with day one');
  for(const file of files.slice(1)){
    const next=report(file);
    same(setup,next.setup);
    const end=rows.at(-1);
    assert(next.setup.first===end.day+1&&next.setup.previous===end.paired,'Unmatched dawn');
    assert.equal(next.setup.ticksPerDay,setup.ticksPerDay,'Different day length');
    assert.equal(next.rows[0].hf,end.hf,'Different engine package');
    assert.equal(next.rows[0].build,end.build,'Different engine build');
    rows.push(...next.rows);
  }
  const trace=digest(JSON.stringify(rows.map(({day,paired,market})=>[day,paired,market])));
  return {options:{...setup,days:rows.length},rows,trace};
}

// Each side starts from tick zero under its own engine. The paired digest
// contains the engine identity and will change even on an exact match.
// Compare the original bytes inside each envelope. Never relabel a copy.
function side([file,...logs]){
  assert(file&&logs.length,'Give a synthetic dawn copy followed by its reports');
  const {options,rows,trace}=readControls(logs);
  const {saved}=resumeControl(file,logs.at(-1),options);
  assert(saved.post&&saved.extra?.civilians,'Missing actors');
  const {package:hf,build}=saved.post.copy.engine;
  assert(hf&&hf===rows[0].hf&&build.slice(0,12)===rows[0].build,'Wrong engine identity');
  for(const row of [saved.post,saved.extra.civilians,saved.extra.road,saved.extra.raid,...Object.values(saved.travellers??{})]){
    if(row)assert(row.h&&typeof row.copy?.body==='string'&&row.copy.engine.build===build&&
      row.copy.engine.package===hf,'Incomplete or mixed actor copies');
  }
  const total=key=>Math.round(rows.reduce((n,r)=>n+r[key],0)*10)/10;
  const times={elapsedMs:total('elapsedMs'),threadMs:total('threadMs')};
  assert(Object.values(times).every(Number.isFinite),'Missing timings');
  return {options,rows,saved,report:{hf,build,trace,node:options.node,...times}};
}

export function compareControls(before,after){
  const a=side(before),b=side(after);
  same(a.options,b.options);
  const {days,ticksPerDay}=a.options;
  assert(days===b.options.days&&ticksPerDay===b.options.ticksPerDay,'Different spans');
  const equal=(u,v)=>JSON.stringify(u)===JSON.stringify(v);
  const firstDifference={};
  for(const key of ['world','market','counts','fields','arrivals','seatBytes','allSeatBytes']){
    const first=a.rows.find((row,i)=>!equal(row[key],b.rows[i][key]));
    if(first)firstDifference[key]=first.day;
  }
  const end={};
  for(const key of ['post','civilians','road','raid']){
    const [x,y]=[a,b].map(({saved})=>key==='post'?saved.post:saved.extra[key]);
    if(!x&&!y)continue;
    end[key]={host:!!x&&!!y&&equal(x.h,y.h),body:!!x&&!!y&&x.copy.body===y.copy.body};
  }
  for(const id of new Set([a,b].flatMap(({saved})=>Object.keys(saved.travellers??{})))){
    const [x,y]=[a,b].map(({saved})=>saved.travellers?.[id]);
    end[id]={host:!!x&&!!y&&equal(x.h,y.h),body:!!x&&!!y&&x.copy.body===y.copy.body};
  }
  const match=!Object.keys(firstDifference).length&&Object.values(end).every(q=>q.host&&q.body);
  return {days,ticksPerDay,match,before:a.report,after:b.report,firstDifference,end};
}
