/** Smoke-check the built pages, local assets and redirects. */
import { existsSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const pages = [
  'index.html',
  'colony/index.html',
  'voice/index.html',
  'lab/index.html',
  'lab/privacy/index.html',
  'lab/how-to-playtest/index.html',
  'lab/identity/index.html',
  'lab/people/index.html',
];
// Deliberately static HTML with CSS; every other entry loads application JS.
const staticPages = new Set(['lab/privacy/index.html', 'lab/how-to-playtest/index.html']);
const movedPages = [
  ['/games', 'https://pocketpicnic.party/?who=story'],
  ['/watch', 'https://pocketpicnic.party/watch/'],
] as const;

export function smokeSite(dist: string): void {
  const root = resolve(dist);
  for (const page of pages) {
    const html = readFileSync(resolve(root, page), 'utf8');
    if (!staticPages.has(page) && !/<script\b[^>]*\bsrc=["'][^"']+\.js["']/i.test(html))
      throw new Error(`${page}: missing bundled script`);
    for (const match of html.matchAll(/<(script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/gi)) {
      // Alternate data, canonical links and API routes need no static file in dist.
      if (
        match[1]?.toLowerCase() === 'link' &&
        !/\brel=["'](?:stylesheet|modulepreload|preload|icon|apple-touch-icon)["']/i.test(match[0])
      )
        continue;
      const url = match[2];
      if (!url || /^(?:[a-z]+:|\/\/|#)/i.test(url)) continue;
      const asset = decodeURIComponent(url.split(/[?#]/)[0] ?? '');
      const target = resolve(root, asset.startsWith('/') ? `.${asset}` : `${page}/../${asset}`);
      if (!target.startsWith(root + sep) || !existsSync(target))
        throw new Error(`${page}: missing or escaping asset ${url}`);
    }
  }
  const redirects = readFileSync(resolve(root, '_redirects'), 'utf8')
    .split('\n')
    .map((line) => line.trim().split(/\s+/));
  for (const [path, destination] of movedPages) {
    for (const source of [path, `${path}/`]) {
      const [, target, status] = redirects.find(([from]) => from === source) ?? [];
      if (target !== destination || status !== '302')
        throw new Error(`${source}: expected 302 redirect to ${destination}`);
    }
  }
  console.log(`Built-site smoke passed: ${pages.length} pages and ${movedPages.length * 2} redirects`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  smokeSite(resolve(import.meta.dirname, '../apps/site/dist'));
