import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {dirname,join,relative,resolve} from 'node:path';

const here=import.meta.dirname;
const manifest=JSON.parse(readFileSync(join(here,'fixture.json'),'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const entries=Object.entries(manifest.files);
const pkg='{"type":"module"}\n';
const patchFile=join(here,'fixture.patch');
const patch=readFileSync(patchFile);
assert.equal(sha(patch),manifest.patch,'fixture.patch');
assert.equal(sha(readFileSync(join(here,'paired.mjs'))),
  '30af60afa1fb46f643f20d6f39013e72eeafad8db305ed76fcaef4cd84ff579e','Measured harness');

function verify(run){
  const fixture=join(run,'fixture');
  assert.equal(readFileSync(join(run,'package.json'),'utf8'),pkg,'package.json');
  const paths=readdirSync(fixture,{recursive:true,withFileTypes:true})
    .filter(entry=>!entry.isDirectory())
    .map(entry=>{
      assert(entry.isFile(),'Unexpected link or special file '+entry.name);
      return relative(fixture,join(entry.parentPath,entry.name)).replaceAll('\\','/');
    }).sort();
  assert.deepEqual(paths,entries.map(([file])=>file),'Fixture file list');
  for(const [file,{frozen}] of entries){
    assert.equal(sha(readFileSync(join(fixture,file))),frozen,'Frozen digest '+file);
  }
}
const [mode,first,second]=process.argv.slice(2);
assert((mode==='prepare'&&first&&second)||(mode==='verify'&&first&&!second),
  'fixture.mjs prepare GAMES-CHECKOUT NEW-RUN-DIRECTORY | fixture.mjs verify RUN-DIRECTORY');
const run=resolve(mode==='prepare'?second:first);
if(mode==='prepare'){
  const games=resolve(first,'experiments');
  const copies=entries.map(([file,{base}])=>{
    const bytes=readFileSync(join(games,file));
    assert.equal(sha(bytes),base,'Games release digest '+file);
    return [file,bytes];
  });
  mkdirSync(run);
  writeFileSync(join(run,'package.json'),pkg);
  const fixture=join(run,'fixture');
  for(const [file,bytes] of copies){
    const path=join(fixture,file);
    mkdirSync(dirname(path),{recursive:true});
    writeFileSync(path,bytes);
  }
  if(patch.length){
    execFileSync('git',['apply','--check','--unidiff-zero','--whitespace=nowarn','-p2',patchFile],{cwd:fixture});
    execFileSync('git',['apply','--unidiff-zero','--whitespace=nowarn','-p2',patchFile],{cwd:fixture});
  }
}
verify(run);
console.log('Verified '+entries.length+' frozen fixture files');
