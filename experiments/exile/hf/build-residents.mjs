// Build the same small, offline HF projection for the browser and the room Worker.
// Point EXILE_HF_BUILD at a temporary npm installation of the exact published package.
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
const project = createRequire(resolve(process.env.EXILE_HF_BUILD ?? '.', 'package.json'));
const esbuild = project('esbuild');
const root = dirname(project.resolve('@adam0white/human-framework/package.json'));
const {version} = project('@adam0white/human-framework/package.json');
if (version !== '5.0.0' || esbuild.version !== '0.28.2') throw new Error('Install @adam0white/human-framework@5.0.0 and esbuild@0.28.2 in EXILE_HF_BUILD.');
const license = await readFile(join(root, 'LICENSE'), 'utf8');
const libm = await readFile(join(root,'dist/core/libm.js'), 'utf8');
const notice = libm.match(/\/\*\s*\* fdlibm notices:[\s\S]*?\*\//)?.[0];
if (!notice) throw new Error('HF fdlibm notice missing');
const built = await esbuild.build({
  write:false,
  entryPoints:[project.resolve('@adam0white/human-framework/experience')],
  absWorkingDir:import.meta.dirname, outfile:'residents.js',
  bundle:true, platform:'browser', format:'esm', target:'es2022', minify:true,
  banner:{js:'/* Human Framework '+version+'\n'+license.trimEnd()+'\n*/\n'+notice},
});
const asset = new URL('./residents.js', import.meta.url);
const bytes = Buffer.from(built.outputFiles[0].contents);
if (process.argv.includes('--check')) {
  if (!bytes.equals(await readFile(asset))) throw Error('Rebuild residents.js from the pinned package.');
  console.log('HF '+version+' · verified '+bytes.length+' bytes with esbuild '+esbuild.version);
} else {
  await writeFile(asset, bytes);
}
