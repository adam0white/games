// Keep the common kit and renderer at their original URLs for reuse between
// games. Leave the pinned HF module separate so players and rooms run the very
// same files. Build the title and the household worker independently so a
// spectator or a party member never downloads the private simulation.
import { build } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';

// Keep the archived campaign's module worker. Other .mjs files are build
// tools, probes and the offline Lab report, all run from the checkout.
export function exileAsset(path) {
  if (path.endsWith('.mjs')) return path === 'hf/worker.mjs';
  return !path.endsWith('.md') && path !== 'hf/hf-measures.json';
}

export async function exileBundle(root='.',kind='view'){
  const worker=kind==='solo';
  const game=resolve(root,'experiments/exile');
  const entry=resolve(game,worker?'hf/solo.js':'frontier/main.js');
  const home=dirname(entry);
  const app=game+sep;
  const libraries=['../kit',...worker?[]:['../kitchen/vendor/r187']].map(id=>resolve(game,id)+sep);
  // A cached resident helper from a prior release can lack named exports
  // and stop the page before it can request a reload. The display and
  // household must address identical bytes with the same cache key.
  const engines=['engine-5.3.1.js','engine-5.2.js','engine.js'];
  const runtime=new Map([...engines,'residents.js'].map(id=>{
    const path=resolve(game,'hf',id);
    const hash=createHash('sha256').update(readFileSync(path)).digest('hex').slice(0,16);
    return [path,'?v='+hash];
  }));
  const shared=new Set();
  const result=await build({
    root:resolve(root),configFile:false,logLevel:'error',publicDir:false,
    // The display probes only the cache keys the household actually imports.
    define:worker?{}:{__EXILE_ENGINE_URLS__:JSON.stringify(engines.map(id=>
      './hf/'+id+runtime.get(resolve(game,'hf',id))))},
    plugins:[{
      name:'exile-shared-files',enforce:'pre',
      resolveId(id,importer){
        if(!importer?.startsWith(app)||!id.startsWith('.'))return;
        const file=resolve(dirname(importer),id);
        if(file.startsWith(app)){
          if(worker?!runtime.has(file):file.startsWith(home+sep))return;
          if(!worker&&runtime.has(file)&&file!==resolve(game,'hf/residents.js'))throw Error('Full engine on the display thread');
        }else if(!libraries.some(base=>file.startsWith(base)))throw Error('Unexpected Exile dependency '+id);
        const path=relative(home,file).split(sep).join('/');
        const fromEntry=(path.startsWith('.')?path:'./'+path)+(runtime.get(file)??'');
        shared.add(fromEntry);
        return {id:fromEntry,external:true};
      },
    }],
    build:{write:false,minify:true,target:'es2022',modulePreload:false,
      rollupOptions:{input:entry,output:{format:'es'}}},
  });
  const files=(Array.isArray(result)?result[0]:result).output;
  const [js]=files;
  if(files.length!==1||js.type!=='chunk'||!js.isEntry)throw Error('Expected one Exile entry');
  for(const id of js.imports)if(!shared.has(id))throw Error('Unexpected browser import '+id);
  const required=worker?['./'+engines[0],'./residents.js','../../kit/seed.js']:
    ['../hf/residents.js','../../kitchen/vendor/r187/three.module.js','../../kit/lab.js'];
  for(const id of required){
    const expected=id+(runtime.get(resolve(home,id))??'');
    if(!js.imports.includes(expected))throw Error('Missing shared dependency '+id);
  }
  if(worker)for(const id of engines.slice(1)){
    const earlier='./'+id+runtime.get(resolve(home,id));
    if(!js.dynamicImports.includes(earlier)||js.imports.includes(earlier))throw Error('Load '+id+' only for earlier households');
  }
  return {code:js.code,modules:js.moduleIds,imports:js.imports,dynamicImports:js.dynamicImports};
}
