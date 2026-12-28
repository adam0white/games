// Link previews (2026-11-30, before the site is shared on Show HN, LinkedIn and in chats). A link to the site root or
// to a main game must unfurl with a title, a line and a picture. This test fails when one of those pages lacks
// og:title, og:description, og:image or twitter:card, or when its og:image is not an absolute https address on one of
// the site's hosts (worker-settings.mjs siteHosts) whose file is in this repository. The pictures are made by experiments/all/share.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MAIN, STORY } from '../experiments/experiments/catalog.js';
import { siteHosts } from '../worker-settings.mjs';

const SITES = siteHosts.map(host => `https://${host}`);
const repo = new URL('../', import.meta.url);
// Pages and files under these addresses are served by the Crumbwar Worker, the rest by the static site from experiments/.
const WORKER = ['/haul/', '/crumbwar/'];
const fileFor = path => {
  const worker = WORKER.find(prefix => path.startsWith(prefix));
  return new URL((worker ? 'workers/crumbwar/public' : 'experiments') + path, repo);
};
// The page file behind an address: the root is built from experiments/all/.
const pageFor = href => fileFor(href === '/' ? '/all/index.html' : `${href}index.html`);

// The content of each <meta property|name="..." content="..."> in the head.
export function metaTags(html) {
  const head = html.split(/<\/head>/i)[0];
  const tags = {};
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const key = /\b(?:property|name)="([^"]+)"/i.exec(tag)?.[1];
    const content = /\bcontent="([^"]*)"/i.exec(tag)?.[1];
    if (key && content !== undefined) tags[key] = content;
  }
  return tags;
}

// What is wrong with a page's preview tags: a list of problems, empty when it unfurls.
export function previewProblems(html, exists = path => existsSync(fileFor(path))) {
  const tags = metaTags(html), problems = [];
  for (const key of ['og:title', 'og:description', 'og:image', 'twitter:card']) if (!tags[key]?.trim()) problems.push(`no ${key}`);
  const image = tags['og:image'];
  if (image) {
    if (!SITES.some(site => image.startsWith(`${site}/`))) problems.push(`og:image is not an absolute address on the site: ${image}`);
    else if (!exists(new URL(image).pathname)) problems.push(`og:image file is missing: ${image}`);
  }
  return problems;
}

// The story games (games/<slug>/) joined MAIN on 2026-12-15 with no preview tags yet; they are left out until they have them.
const pages = ['/', ...MAIN.filter(entry => !STORY.includes(entry) || existsSync(new URL(`../experiments${entry[0]}index.html`, import.meta.url))).map(([href]) => href)];

test('the site root and every main game have link-preview tags and a picture that exists', () => {
  const bad = pages.map(href => [href, previewProblems(readFileSync(pageFor(href), 'utf8'))]).filter(([, problems]) => problems.length);
  assert.deepEqual(bad, [], 'add the tags (copy experiments/lantern/index.html) and make the picture with experiments/all/share.mjs');
});

test('the preview check fails for a page with a tag removed, a relative picture or a missing picture', () => {
  const good = readFileSync(pageFor('/lantern/'), 'utf8');
  const image = metaTags(good)['og:image'];
  assert.deepEqual(previewProblems(good), []);
  assert.deepEqual(previewProblems(good.replace(/<meta name="twitter:card"[^>]*>/, '')), ['no twitter:card']);
  assert.deepEqual(previewProblems(good.replace(/<meta property="og:title"[^>]*>/, '')), ['no og:title']);
  assert.deepEqual(previewProblems(good.replace(image, '/lantern/share.jpg')), ['og:image is not an absolute address on the site: /lantern/share.jpg']);
  assert.deepEqual(previewProblems(good, () => false), [`og:image file is missing: ${image}`]);
  assert.deepEqual(previewProblems(good.replace(image, 'https://example.com/lantern/share.jpg')), ['og:image is not an absolute address on the site: https://example.com/lantern/share.jpg']);
  for (const site of SITES) assert.deepEqual(previewProblems(good.replace(image, `${site}/lantern/share.jpg`)), []);
  // A tag after </head> does not count.
  assert.deepEqual(previewProblems(good.replace(/(<meta name="twitter:card"[^>]*>)([\s\S]*<\/head>)/, '$2$1')), ['no twitter:card']);
});

test('the Worker pages map to the Worker files', () => {
  assert.ok(pageFor('/haul/').pathname.endsWith('/workers/crumbwar/public/haul/index.html'));
  assert.ok(pageFor('/').pathname.endsWith('/experiments/all/index.html'));
});
