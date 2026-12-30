// Run via repeat.mjs forks. Pass only the output directory here to reread a run.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const arms = ['reload','neither','iron','ride','both'];
const hash = s => createHash('sha256').update(s).digest('hex');
const start = '2b093bc0ceddb176acd83e85ebfc78a44c049d476d666076e5977a3f44299e02';
// Paired digests after days 81–96 in the historical six-seat control.
const reference = [
  'ab95cbd6bf42d65fec124c8a750c0586c4b02486f14f4174daacd6cd6d912fd7',
  '9f9d55d9ed258eb40496bbd90915213ebf66f2c5ac7c38a5c565524a28a39dc2',
  'e00d6db0772335fc547c4b5fba296d313e25954858795d5da1d0c40707669f00',
  'b091faf3a12abbf31045ca8e1073fbc6f0e77210ce90fe79181cf21f7f8cd245',
  'eeb61f1ddb6241db6829946ceb3a796063d8d825f170fc60023ad13840243a35',
  '9c2890914e2f4ef712215a501f5771096c3225e521330243ee041ef00eedd930',
  '42a67f848fd70c425f4f2e8c91bc790db516f82b87c8767e0ca761081d77be70',
  '574f3dceced332e156e463a608b76a056c131c1abb5358ed107700ae3f1f645d',
  'd896d2d6ecd01c44b3e65fcc22fa472d02e601f345581fb0ea272ecf4721e9f9',
  '6dec4543a045526f85708b3c6b53e5a1bd598dad0a928ce4d4176825dad7fd81',
  '9cfb29e4a8ea819e699e0d115a2b4fd9bc2843c16c7bdbdcbd77de8ae2a73687',
  '60dc023a52d8bb623c04ab8140220e4c7f9e39b3d00ea73d06228d6061b7521d',
  '5a8858c50cf1c0f13c0704f298158d54315c7e52cdb314635db86cc8fce57ae2',
  'd035e54496143daa7b2c815d41b3e3e657472dbae2261ebff0f86a16cdea426a',
  '65cbf9ba92dd8bae94b6c158596f66b4fe12c7aba9b41c981db6958b02e80bab',
  'f694dc9a699aa2c2082988bf22ae8b4e9bffbbb970f4628cdfd4c578712b03ae',
];
// JSON array of the 27 observations through dawn 97 in the original late lesson.
const original = 'c8bb8ce41ecca71f3bf83c4289d14f03ac428d205090e27d91660b786282219a';

export function observe(arm,w,c,log) {
  assert(arms.includes(arm));
  assert.deepEqual([w.version,w.seed,w.difficulty],[10,20261229,'road']);
  assert.deepEqual([w.day,w.tick,w.dayLength,c.site,c.trips,c.sales,c.coin,!!c.trip],
    [81,480000,6000,'mine',61,98,223,false]);
  let last, moving=false, bookings=0, departures=0, next=82;
  const state = c => ({site:c.site,active:!!c.trip,trips:c.trips,units:c.sales,coin:c.coin,earned:c.earnings});
  function tick(w,dead,detail) {
    // An accepted HF transaction may replace the entire carrier list.
    // A booking can sit at the stall before the first metre of the trip.
    const c=w.carriers.find(row=>row.trade==='joiner');
    const now=state(c);
    const booking=now.active && (!last?.active || last.trips!==now.trips);
    if (booking) { bookings++; moving=false; }
    const road=now.active && !moving ? detail(c) : null;
    const departure=road && road.meters>0;
    if (departure) { departures++; moving=true; }
    if (!departure && last && dead===last.dead && Object.keys(now).every(k=>last[k]===now[k])) return;
    const receipt=last && now.trips>last.trips ? c.receipt : undefined;
    last={...now,bookings,departures,dead};
    log('carrier',{...last,booking:booking?road:undefined,departure:departure?road:undefined,receipt});
  }
  function verify(w,c) {
    assert.deepEqual([w.day,w.tick,w.dayTime],[next-1,(next-2)*6000,0]);
    assert.equal(Object.keys(w.players).length,6);
    assert(Object.values(w.players).every(p=>p.online));
    for (const [k,v] of Object.entries(state(c))) assert.equal(v,last[k],k);
    if (w.day!==81) log('reopened');
  }
  function checkpoint(w,copy) {
    assert.deepEqual([w.day,w.tick,w.dayTime],[next,(next-1)*6000,0]);
    // Check the sparse observation against the saved row on every arm,
    // including those that continue without reopening at dawn.
    const stored=JSON.parse(copy.world).carriers.find(row=>row.trade==='joiner');
    for (const [k,v] of Object.entries(state(stored))) assert.equal(last[k],v,k+' at dawn '+next);
    const json=JSON.stringify(copy), paired=hash(json);
    const post=copy.post.h.posts['carrier-joiner'];
    log('checkpoint',{paired,unavailable:!!post.unavailable,deceased:!!post.deceased,activity:post.active?.action});
    if (arm==='reload') assert.equal(paired,reference[next-82],'Reload mismatch at dawn '+next);
    next++;
    if (arm==='reload') return JSON.parse(json);
  }
  log('fork',{arm});
  tick(w,false);
  verify(w,c);
  return {buy:arm==='iron'||arm==='both',pursue:arm==='ride'||arm==='both',tick,checkpoint,verify};
}

// Merge sparse event streams. Carry the prior value if one side changes first.
export function firstDifference(left,right,key) {
  let i=0,j=0,a,b;
  while (i<left.length || j<right.length) {
    const tick=Math.min(left[i]?.tick??Infinity,right[j]?.tick??Infinity);
    while (left[i]?.tick===tick) a=left[i++][key];
    while (right[j]?.tick===tick) b=right[j++][key];
    if (a!==b) return {day:Math.floor(tick/6000)+1,tick,left:a??null,right:b??null};
  }
  return null;
}
function read(dir,arm) {
  const rows=readFileSync(join(dir,arm+'.ndjson'),'utf8').trim().split('\n').map(JSON.parse);
  const events=name=>rows.filter(r=>r.event===name);
  const carrier=events('carrier'), daily=events('checkpoint'), commands=events('command');
  const a=carrier[0], b=carrier.at(-1), end=rows.at(-1);
  assert.deepEqual(events('fork').map(r=>r.arm),[arm]);
  assert.equal(events('start')[0].previous,start);
  assert.deepEqual([a.tick,a.site,a.trips,a.units,a.coin,a.dead],[480000,'mine',61,98,223,false]);
  assert.deepEqual([end.event,end.arm,end.day,end.tick],['finished',arm,97,576000]);
  const dawns=Array.from({length:17},(_,i)=>480000+i*6000);
  assert.deepEqual(daily.map(r=>r.tick),dawns.slice(1));
  assert.deepEqual(events('dawn').map(r=>r.tick),dawns);
  assert.deepEqual(events('reopened').map(r=>r.tick),arm==='reload'?dawns.slice(1):[]);
  for (let i=0;i<rows.length;i++) {
    const row=rows[i];
    assert.equal(row.day,Math.floor(row.tick/6000)+1);
    if (i) assert(row.tick>=rows[i-1].tick);
  }
  assert.equal(b.dead,!!end.closed);
  assert.equal(b.dead,!!events('death-confirmed').length);
  assert.equal(end.lessons,events('lesson-start').length);
  assert.equal(end.earned,!!events('earned').length);
  assert(commands.every(r=>r.seat==='Merryn' && r.tick<576000));
  const buys=commands.filter(r=>r.action.kind==='deal');
  assert.equal(buys.length,Number(arm==='iron'||arm==='both'));
  if (buys.length) {
    assert.deepEqual(buys[0].action,{kind:'deal',site:'camp',day:81,key:'iron',side:'buy',price:14,amount:1});
    assert(buys[0].result.ok && buys[0].coin===1 && buys[0].tick===480000);
  }
  if (arm==='ride'||arm==='both') {
    const mount=commands[buys.length];
    assert(mount.action.kind==='mount' && mount.result.ok && mount.tick===480000 && end.rode>0);
  } else assert.equal(commands.length,buys.length);
  if (arm==='reload') {
    assert.deepEqual(daily.map(r=>r.paired),reference);
    assert.deepEqual([b.trips,b.units,b.coin,b.site,b.dead,daily.at(-1).unavailable],[69,112,260,'camp',false,true]);
  }
  if (arm==='both') {
    const old=rows.filter(r=>!['fork','carrier','checkpoint','finished'].includes(r.event));
    assert.equal(hash(JSON.stringify(old)),original,'The original late lesson trace changed');
  }
  const death=events('death-confirmed')[0];
  assert.equal(carrier.filter(r=>r.booking).length,b.bookings);
  assert.equal(carrier.filter(r=>r.departure?.meters>0).length,b.departures);
  assert(b.bookings>=b.departures);
  const summary={bookings:b.bookings,departures:b.departures,trips:b.trips-a.trips,units:b.units-a.units,
    earned:b.earned-a.earned,coin:b.coin,site:b.site,inTransit:b.active,alive:!b.dead,
    unavailable:daily.at(-1).unavailable,death:death?{day:death.day,tick:death.tick}:null,
    attempts:commands.filter(r=>r.action.action==='learn').length,lessons:end.lessons,pattern:end.earned};
  return {carrier,daily,summary};
}
export function report(dir) {
  const runs=Object.fromEntries(arms.map(arm=>[arm,read(dir,arm)]));
  const results=Object.fromEntries(arms.map(arm=>[arm,runs[arm].summary]));
  const contrasts=[['reload','neither'],['neither','iron'],['ride','both'],['neither','ride'],['iron','both']];
  const differences=contrasts.map(([left,right])=>{
    const l=runs[left],r=runs[right],first={};
    for (const k of ['bookings','departures','trips','units','coin','site','dead']) first[k]=firstDifference(l.carrier,r.carrier,k);
    for (const k of ['paired','activity','unavailable']) first[k]=firstDifference(l.daily,r.daily,k);
    return {left,right,first,trips:r.summary.trips-l.summary.trips,units:r.summary.units-l.summary.units};
  });
  const interaction=k=>results.both[k]-results.ride[k]-results.iron[k]+results.neither[k];
  return {seed:20261229,from:81,until:97,results,differences,interaction:{trips:interaction('trips'),units:interaction('units')}};
}

if (import.meta.main) {
  const args=process.argv.slice(2);
  assert(args.length===1||args.length===3,'forks.mjs RESULTS-DIRECTORY');
  const [root,prefix,dir]=args;
  if (dir) for (const arm of arms) {
    const fd=openSync(join(dir,arm+'.ndjson'),'wx');
    try {
      execFileSync(process.execPath,[join(import.meta.dirname,'lesson.mjs'),root,prefix,arm],
        {stdio:['ignore',fd,'inherit']});
    } finally { closeSync(fd); }
    read(dir,arm);
  }
  console.log(JSON.stringify(report(dir??root),null,2));
}
