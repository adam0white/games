// Run on the published tree. Only solo games served by the site worker can be kept here.
// Registered games own their scopes and caches. Haul is served by a different Worker.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { MAIN } from '../experiments/experiments/catalog.js';
import { SMALL, playersOf } from '../experiments/small/catalog.js';

const base = 'https://pocketpicnic.party';
export function offlineGames(root) {
  const games = [
    ...MAIN.filter(([href, , , info]) => info.players.includes('solo') && !info.story && !['/lantern/', '/haul/'].includes(href))
      .map(([href, en, , info]) => ({ href, name: { en, tr: info.trTitle || en } })),
    ...SMALL.filter(game => playersOf(game).includes('solo')),
  ];
  return games.map(({ href, name }) => {
    const files = {};
    const file = path => join(root, new URL(path, base).pathname, path.endsWith('/') ? 'index.html' : '');
    // Record the published bytes at each exact request URL, including versions.
    function visit(path) {
      if (files[path]) return;
      if (!statSync(file(path)).isFile()) throw new Error(`Missing offline file: ${path}`);
      const body = readFileSync(file(path));
      files[path] = { size: body.length, hash: createHash('sha256').update(body).digest('hex') };
      if (!/\.(?:m?js|css)$|\/$/.test(path.split('?')[0])) return;
      const source = body.toString('utf8').replace(/^\s*\/\/.*$/gm, '');
      const refs = /(?:\b(?:import|export)\s*(?:[^;'"()]*?\bfrom\s*)?|<script\b[^>]*?\bsrc\s*=\s*|<link\b(?=[^>]*stylesheet)[^>]*?\bhref\s*=\s*|@import\s+)(['"])([^'"]+)\1/g;
      for (const [, , spec] of source.matchAll(refs)) {
        const dep = new URL(spec, base + path);
        if (dep.origin === base && !dep.pathname.startsWith('/notes/') && /\.(m?js|css)$/.test(dep.pathname)) visit(dep.pathname + dep.search);
      }
    }
    visit(href);
    if (href === '/exile/') for (const part of ['data', 'framework.js', 'wasm']) visit(href + 'Build/webgl.' + part + '.unityweb');
    if (href === '/small/night-rubbing/') visit(href + 'deep.js');
    // Include computed imports (Fox jobs), media, textures and data. Kitchen requests
    // both compressed and plain models with the same content version as its textures.
    const version = href === '/kitchen/' && /export const MODELS = '([a-z0-9]+)'/.exec(readFileSync(file(href + 'art.js'), 'utf8'))[1];
    const loaded = new Set(Object.keys(files).map(path => path.split('?')[0]));
    for (const item of readdirSync(join(root, href), { recursive: true }).sort()) {
      if (/^(?:spikes|check|test|walks|fixtures)\/|\.test\.js$|^(?:check|agent-saves)\.js$|^golden-v\d+\.json$|^share\.jpg$/.test(item)) continue;
      if (!/\.(?:js|css|json|webp|png|svg|mp3|glb|glb\.gz)$/.test(item) && item !== 'hf/worker.mjs') continue;
      if (!loaded.has(href + item)) visit(href + item + (version && item.startsWith('models/') ? '?v=' + version : ''));
    }
    return { href, name, files };
  });
}
