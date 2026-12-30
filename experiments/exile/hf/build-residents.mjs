// The renderer needs the read-only projection. Solo and private rooms also need the full runtime.
import { execFileSync } from 'node:child_process';
import { mkdtempDisposable, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const published = process.argv.includes('--published');
const check = process.argv.includes('--check');
const builder = '0.28.2', current = '5.3.1', learning = '5.2.0', previous = '5.1.3';
const appraisal = '5.3.0';
if (process.argv.includes('--appraisal')) await build(appraisal);
else if (process.argv.includes('--earlier')) await build(previous);
else if (process.argv.includes('--learning')) await build(learning);
else {
  await build(current);
  if (published && check) {
    await build(learning);
    await build(previous);
    await build(appraisal);
  }
}

async function build(expected) {
  const earlier = expected === previous;
  const display = expected === appraisal;
  // Separate package roots also keep Node's module cache from mixing editions.
  await using install = published ? await mkdtempDisposable(join(tmpdir(), 'exile-hf-')) : undefined;
  if (install) execFileSync('npm', ['install', '--prefix', install.path, '--no-audit', '--no-fund',
    '--ignore-scripts', 'esbuild@'+builder, '@adam0white/human-framework@'+expected]);
  const project = createRequire(resolve(install?.path ?? process.env.EXILE_HF_BUILD ?? '.', 'package.json'));
  const esbuild = project('esbuild');
  const root = dirname(project.resolve('@adam0white/human-framework/package.json'));
  const {version} = project('@adam0white/human-framework/package.json');
  if (version !== expected || esbuild.version !== builder) throw new Error('Use --published or supply HF '+expected+' and esbuild '+builder+' in EXILE_HF_BUILD.');
  const license = await readFile(join(root, 'LICENSE'), 'utf8');
  const libm = await readFile(join(root,'dist/core/libm.js'), 'utf8');
  const notice = libm.match(/\/\*\s*\* fdlibm notices:[\s\S]*?\*\//)?.[0];
  if (!notice) throw new Error('HF fdlibm notice missing');
  const runtime = ['DEFAULT_NORMS','createRun','createPerson','step','inspect','exportRunCopy','restoreRunCopy','trimRun'];
  // A running 2.2 or 2.3 title can still request its original URL. Pin
  // the shared stateless projection and the price estimate independently.
  const files = display ? ['../frontier/appraise-hf.js'] : expected === current ? ['engine-5.3.1.js'] :
    ['residents.js',earlier?'engine.js':'engine-5.2.js'];
  for (const file of files) {
    const input = display ? {stdin:{
      contents:'export { appraiseExchange } from "@adam0white/human-framework/experience";',
      sourcefile:'exile-appraisal.js',resolveDir:dirname(project.resolve('@adam0white/human-framework')),
    }} : file==='residents.js'
      ? {entryPoints:[project.resolve('@adam0white/human-framework/experience')]}
      : {stdin:{
          contents:'export { '+runtime.join(',')+' } from "@adam0white/human-framework";',
          sourcefile:'exile-runtime.js',resolveDir:dirname(project.resolve('@adam0white/human-framework')),
        }};
    const built = await esbuild.build({
      ...input,write:false,absWorkingDir:import.meta.dirname,outfile:file,
      bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,
      banner:{js:(display?'/*!':'/*')+' Human Framework '+version+'\n'+license.trimEnd()+'\n*/\n'+notice},
    });
    const asset = new URL('./'+file,import.meta.url);
    const bytes = Buffer.from(built.outputFiles[0].contents);
    if (earlier && file==='residents.js') {
      // This small, stateless helper is shared. Require the exact same code
      // and licenses in both editions, excluding only the version banner.
      const old = bytes.toString().replace('Human Framework '+version,'Human Framework '+learning);
      if (old !== await readFile(asset,'utf8')) throw Error('The two HF experience projections differ.');
    } else if (check) {
      if (!bytes.equals(await readFile(asset))) throw Error('Rebuild '+file+' from the pinned package.');
    } else {
      await writeFile(asset, bytes);
    }
    console.log('HF '+version+' · '+file+' · '+bytes.length+' bytes with esbuild '+esbuild.version);
  }
}
