// node --experimental-vm-modules load-check.mjs
import assert from 'node:assert/strict';
import {SourceTextModule} from 'node:vm';
import {readFileSync} from 'node:fs';
import {gzipSync,brotliCompressSync,constants} from 'node:zlib';
import {registerHooks} from 'node:module';

// Pin the roots as well as the transitive budget. Parse actual requests,
// including multiline imports, side effects and re-exports.
const allowed=new Set([
  ...'lab settings save pause drag zoom keys'.split(' ').map(id=>'../kit/'+id+'.js'),
  ...('scenes guide sim balances hands performance storage compact traces profile sets kitchen '+
    'take jobs/moon/lesson jobs/moon/theatre cast/light3d jobs/index cast/index auditorium '+
    'navigation controls comfort sound progress thread frame unlock paper moments text')
    .split(' ').map(id=>'./'+id+'.js')
]);
function imports(source,main=false){
  const requests=new SourceTextModule(source).moduleRequests;
  if(main)for(const {specifier} of requests)assert.ok(allowed.has(specifier),'unexpected static import '+specifier);
  return requests;
}
assert.throws(()=>imports("import './applause.js';",true),/unexpected static import/);
const seen=new Map();
function visit(file,parent=import.meta.url){
  const url=new URL(file,parent);
  const name=url.pathname.split('/experiments/').at(-1);
  if(seen.has(name))return;
  const src=readFileSync(url);
  seen.set(name,[name,src.length,gzipSync(src).length,brotliCompressSync(src,{params:{[constants.BROTLI_PARAM_QUALITY]:5}}).length]);
  if(name.endsWith('.html'))for(const [,link] of src.toString().matchAll(/(?:href|src)="(\.{1,2}\/.+?)"/g))visit(link,url);
  if(name.endsWith('.js'))for(const {specifier} of imports(src.toString(),name==='fox/main.js'))visit(specifier,url);
}
function report(label,largest=false){
  const rows=[...seen.values()].sort((a,b)=>b[1]-a[1]);
  const sizes=[1,2,3].map(i=>rows.reduce((s,r)=>s+r[i],0));
  console.log(label,rows.length,'requests, bytes raw / gzip / brotli q5',...sizes);
  if(largest)console.table(rows.slice(0,15).map(([file,raw,gzip,br])=>({file,raw,gzip,br})));
  return sizes;
}
visit('index.html');report('Static');
assert.ok(seen.has('kit/took.js'));
// Also observe the cold start before any test has imported the roster.
// The harness runs the first frame without draining its idle callbacks.
const loaded=new Set();
registerHooks({load(url,ctx,next){
  if(url.includes('/experiments/') && url.endsWith('.js'))loaded.add(url);
  return next(url,ctx);
}});
const {page,through}=await import('./harness.mjs');
const p=await page(414,725,undefined,'?look=c',false,false,true);
assert.equal(p.get('stage').dataset.scene,'title');
for(const file of loaded)visit(file);
const [,gzip,br]=report('Before first frame',true);
assert.ok(gzip<=346000,'Keep at least 4,000 gzip bytes free before the first frame');
assert.ok(seen.size<60 && Math.max(gzip,br)<350000);
for(const file of seen.keys())assert.doesNotMatch(file,/applause|scene-art|vendor|jobs\/(?!moon\/|index\.js)/);
const {roster,ensureJob,companySize}=await import('./jobs/index.js');
assert.deepEqual([...roster.keys()],[1]);assert.equal(companySize(),9);
assert.equal(globalThis.foxPerf,undefined);
assert.ok(!seen.has('fox/receipt.js'), 'Activity labels and receipts wait for Play');
assert.ok(!seen.has('fox/jobs/moon/c.js'), 'Moon lighting waits for the first frame');
p.idle();
await p.warm();
assert.ok([...loaded].some(s=>s.endsWith('/fox/receipt.js')), 'Play loads the activity labels for the first result');
assert.ok([...loaded].some(s=>s.endsWith('/jobs/moon/c.js')), 'look C loads the Moon renderer with the lighting');
assert.equal(roster.size,1);
assert.ok(![...loaded].some(s=>/applause|scene-art/.test(s)));
// Exercise the title key before requestIdleCallback or the first RAF.
const early=await page(414,725,undefined,'?look=a',false,false,true);
for(const key of ['Enter',' '])window.fire('keydown',{key,preventDefault(){}});
assert.equal(early.get('stage').dataset.scene,'title');
await early.warm();
assert.equal(early.get('stage').dataset.guide,'show','cold Enter and Space use the same pending Start');
await (await import('./scenes.js')).warmArt();
assert.ok([...loaded].some(s=>/scene-art/.test(s)));
assert.ok(![...loaded].some(s=>s.endsWith('applause.js')));
const job=ensureJob(2);
assert.equal(job,ensureJob(2));
await job;
assert.deepEqual([...roster.keys()],[1,2]);
console.log('PASS cold title, no later jobs, first scene, one import per job, isolated capacity');
