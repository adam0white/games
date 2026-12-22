// Use the repository's frozen pnpm installation, including its pinned HF patch.
import { createRequire } from 'node:module';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const store = resolve(dir, '../../../node_modules/.pnpm');
const hf = (await readdir(store)).find(name => /^@adam0white\+human-framework@4\.17\.0(_patch_hash=\w+)?$/.test(name));
if (!hf) throw new Error('Run pnpm install --frozen-lockfile first');
const entry = require.resolve(resolve(store, hf, 'node_modules/@adam0white/human-framework'));
const { version } = require(resolve(dirname(entry), '../package.json'));
const esbuild = require(resolve(store, 'esbuild@0.28.2/node_modules/esbuild'));
if (version !== '4.17.0' || esbuild.version !== '0.28.2') throw new Error('Unexpected HF or esbuild version');
const mitNotice = await readFile(resolve(dirname(entry), '../LICENSE'), 'utf8');
const libm = await readFile(resolve(dirname(entry), 'core/libm.js'), 'utf8');
const fdlibmNotice = libm.match(/\/\*\s*\* fdlibm notices:[\s\S]*?\*\//)?.[0];
if (!fdlibmNotice) throw new Error('The published HF fdlibm notice is missing.');
await esbuild.build({
  absWorkingDir: dir,
  entryPoints: ['brigade-hf.src.mjs'],
  outfile: 'brigade-hf.js',
  alias: { ['@adam0white/human-framework']: entry },
  define: { HF_VERSION: JSON.stringify(version) },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  banner: { js: `/*\n${mitNotice.trimEnd()}\n*/\n${fdlibmNotice}` },
});
