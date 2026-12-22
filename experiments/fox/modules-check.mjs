// Use Node's parser. A line scanner misses multiline awaits and flags
// perfectly legal awaits in async functions, including the kit.
import assert from 'node:assert/strict';
import { SourceTextModule } from 'node:vm';
import { readFileSync } from 'node:fs';
import { list } from './jobs/index.js';
const seen = new Set();
function scan(file, parent = import.meta.url) {
  const url = new URL(file, parent);
  if (seen.has(url.href)) return;
  seen.add(url.href);
  const mod = new SourceTextModule(readFileSync(url, 'utf8'));
  assert.equal(mod.hasTopLevelAwait(), false, url.pathname);
  for (const {specifier} of mod.moduleRequests) scan(specifier,url);
}
assert.ok(new SourceTextModule('export const broken = await\nimport("./missing.js")').hasTopLevelAwait());
scan('./main.js');
scan('./jobs/moon/c.js');
for(const file of ['scene-art','drill','transfer','copy','stall','trace','passage','practice','applause'])scan('./'+file+'.js');
for (const [i,id] of list.entries())
  for (const file of ['rules','view',...(i>=6?['text']:[])]) scan('./jobs/'+id+'/'+file+'.js');
scan('../kitchen/vendor/r187/three.module.js');
console.log('PASS',seen.size,'modules including every job and optional lighting, no top-level await');

// This hook is process-local. Block the optional chunk before main starts.
const {registerHooks}=await import('node:module');
let tries=0;
registerHooks({load(url,context,next){
  if (url.endsWith('/r187/three.module.js')) {
    tries++;
    throw new TypeError('Importing a module script failed.');
  }
  return next(url,context);
}});
const {page,through}=await import('./harness.mjs');
const p=await page(320,568,undefined,'?look=c');
through(p);p.press('begin');through(p);p.frames(60);
assert.equal(tries,1);
assert.equal(p.get('stage').children[0].dataset.look,'a');
assert.equal(p.get('stage').dataset.scene,'play');
console.log('PASS failed lighting import starts in 2D');
