// Keep the common kit and renderer at their original URLs for reuse between
// games. Leave the pinned HF module separate so players and rooms run the very
// same file. Bundle only application modules reached from the Exile entry.
import { build } from 'vite';
import { dirname, relative, resolve, sep } from 'node:path';

export async function exileBundle(root='.'){
  const home=resolve(root,'experiments/exile/frontier');
  const libraries=['../../kit','../../kitchen/vendor/r187','../hf'].map(id=>resolve(home,id)+sep);
  const entry=resolve(home,'main.js');
  const shared=new Set();
  const result=await build({
    root:resolve(root),configFile:false,logLevel:'error',publicDir:false,
    plugins:[{
      name:'exile-shared-files',enforce:'pre',
      resolveId(id,importer){
        if(!importer?.startsWith(home+sep)||!id.startsWith('.'))return;
        const file=resolve(dirname(importer),id);
        if(file.startsWith(home+sep))return;
        if(!libraries.some(base=>file.startsWith(base)))throw Error('Unexpected Exile dependency '+id);
        const fromEntry=relative(home,file).split(sep).join('/');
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
  for(const id of ['../hf/residents.js','../../kitchen/vendor/r187/three.module.js','../../kit/lab.js']){
    if(!js.imports.includes(id))throw Error('Missing shared dependency '+id);
  }
  return {code:js.code,modules:js.moduleIds,imports:js.imports};
}
