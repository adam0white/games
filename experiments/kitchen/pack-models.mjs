// Run after adding or changing anything under models/: node experiments/kitchen/pack-models.mjs
// Writes a gzipped copy beside each .glb (the host does not compress model/gltf-binary; art.js unzips it in the browser)
// and sets MODELS in art.js to a hash of every model and texture, so the immutable cache gets new addresses.
// scripts/kitchen-models.test.mjs fails when a copy or the hash is stale.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
export const modelsDir = join(here, 'models');

export function modelFiles(dir = modelsDir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile() && /\.(glb|png)$/.test(e.name))
    .map(e => relative(dir, join(e.parentPath, e.name)).replaceAll('\\', '/'))
    .sort();
}

export function modelsHash(dir = modelsDir) {
  const h = createHash('sha256');
  for (const file of modelFiles(dir)) { h.update(file); h.update('\0'); h.update(readFileSync(join(dir, file))); h.update('\0'); }
  return h.digest('hex').slice(0, 10);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const e of readdirSync(modelsDir, { recursive: true, withFileTypes: true })) if (e.isFile() && e.name.endsWith('.glb.gz')) rmSync(join(e.parentPath, e.name));
  let raw = 0, packed = 0;
  for (const file of modelFiles().filter(f => f.endsWith('.glb'))) {
    const body = readFileSync(join(modelsDir, file)), gz = gzipSync(body, { level: 9 });
    writeFileSync(join(modelsDir, `${file}.gz`), gz); raw += body.length; packed += gz.length;
  }
  const art = join(here, 'art.js'), hash = modelsHash();
  writeFileSync(art, readFileSync(art, 'utf8').replace(/export const MODELS = '[0-9a-f]+';/, `export const MODELS = '${hash}';`));
  console.log(`models ${raw} bytes, gzipped ${packed}; MODELS = '${hash}'`);
}
