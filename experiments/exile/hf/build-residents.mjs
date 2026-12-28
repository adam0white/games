// The renderer only needs the read-only projection. The dedicated solo
// worker and the Cloudflare room host also need the full HF runtime.
// Point EXILE_HF_BUILD at a temporary npm installation of the exact published package.
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
const project = createRequire(resolve(process.env.EXILE_HF_BUILD ?? '.', 'package.json'));
const esbuild = project('esbuild');
const root = dirname(project.resolve('@adam0white/human-framework/package.json'));
const {version} = project('@adam0white/human-framework/package.json');
if (version !== '5.1.3' || esbuild.version !== '0.28.2') throw new Error('Install @adam0white/human-framework@5.1.3 and esbuild@0.28.2 in EXILE_HF_BUILD.');
const license = await readFile(join(root, 'LICENSE'), 'utf8');
const libm = await readFile(join(root,'dist/core/libm.js'), 'utf8');
const notice = libm.match(/\/\*\s*\* fdlibm notices:[\s\S]*?\*\//)?.[0];
if (!notice) throw new Error('HF fdlibm notice missing');
const runtime = ['DEFAULT_NORMS','createRun','createPerson','step','inspect','exportRunCopy','restoreRunCopy','trimRun'];
for (const file of ['residents.js','engine.js']) {
  const input = file==='residents.js'
    ? {entryPoints:[project.resolve('@adam0white/human-framework/experience')]}
    : {stdin:{
        contents:'export { '+runtime.join(',')+' } from "@adam0white/human-framework";',
        sourcefile:'exile-runtime.js',resolveDir:dirname(project.resolve('@adam0white/human-framework')),
      }};
  const built = await esbuild.build({
    ...input,write:false,absWorkingDir:import.meta.dirname,outfile:file,
    bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,
    banner:{js:'/* Human Framework '+version+'\n'+license.trimEnd()+'\n*/\n'+notice},
  });
  const asset = new URL('./'+file,import.meta.url);
  const bytes = Buffer.from(built.outputFiles[0].contents);
  if (process.argv.includes('--check')) {
    if (!bytes.equals(await readFile(asset))) throw Error('Rebuild '+file+' from the pinned package.');
  } else {
    await writeFile(asset, bytes);
  }
  console.log('HF '+version+' · '+file+' · '+bytes.length+' bytes with esbuild '+esbuild.version);
}
