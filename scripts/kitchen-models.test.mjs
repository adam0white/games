// Sky Kitchen's models and three.js are served as immutable (experiments/kitchen/_headers). These checks keep that safe:
// each .glb has a current gzipped copy, MODELS in art.js names the current bytes, and three.js comes only from its
// version folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { modelFiles, modelsDir, modelsHash } from '../experiments/kitchen/pack-models.mjs';
import { scopedHeaders } from './lib.mjs';

const kitchen = 'experiments/kitchen';
const art = readFileSync(`${kitchen}/art.js`, 'utf8');
const fix = 'run node experiments/kitchen/pack-models.mjs';

test('every kitchen model has a current gzipped copy and no copy is left over', () => {
  const glbs = modelFiles().filter(f => f.endsWith('.glb'));
  assert.ok(glbs.length > 100);
  for (const file of glbs) {
    const gz = join(modelsDir, `${file}.gz`);
    assert.ok(existsSync(gz), `${file}.gz is missing: ${fix}`);
    assert.ok(gunzipSync(readFileSync(gz)).equals(readFileSync(join(modelsDir, file))), `${file}.gz is stale: ${fix}`);
  }
  const copies = readdirSync(modelsDir, { recursive: true }).map(String).filter(f => f.endsWith('.gz')).map(f => f.replaceAll('\\', '/').slice(0, -3));
  assert.deepEqual(copies.filter(f => !glbs.includes(f)), [], `a .gz without its .glb: ${fix}`);
});

test('MODELS in art.js names the current models and textures', () => {
  assert.equal(/export const MODELS = '([0-9a-f]+)';/.exec(art)?.[1], modelsHash(), `models changed: ${fix}`);
});

test('three.js comes only from its version folder, which is served immutable', () => {
  const imports = [...readdirSync(kitchen)].filter(f => /\.(js|mjs|html)$/.test(f))
    .flatMap(f => [...readFileSync(join(kitchen, f), 'utf8').matchAll(/['"](\.\/vendor\/[^'"]+)['"]/g)].map(m => m[1]));
  assert.ok(imports.length >= 3);
  for (const path of imports) assert.match(path, /^\.\/vendor\/r\d+\/[^/]+\.js$/, path);
  for (const path of imports) assert.ok(existsSync(join(kitchen, path)), path);
  const headers = scopedHeaders('kitchen', readFileSync(`${kitchen}/_headers`, 'utf8'));
  assert.match(headers, /^\/kitchen\/vendor\/r187\/\*\n  Cache-Control: public, max-age=31536000, immutable$/m);
  assert.match(headers, /^\/kitchen\/models\/\*\n  Cache-Control: public, max-age=31536000, immutable$/m);
  // Pages and the game's own modules keep the host's default (max-age=0, must-revalidate): a rule that covers them
  // may add security headers but never Cache-Control.
  for (const block of headers.split(/\n(?=\/)/)) if (/^\/kitchen\/(\*|[^/\n]*\.(html|js))?\s*$/m.test(block.split('\n')[0])) assert.doesNotMatch(block, /Cache-Control/i, block);
  assert.match(headers, /^\/kitchen\/\*\n  Content-Security-Policy: default-src 'self';/m);
});
