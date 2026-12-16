import assert from 'node:assert/strict';
import test from 'node:test';
import { ICONS, iconUrl } from '../experiments/all/icons.js';
import { MAIN } from '../experiments/experiments/catalog.js';
import { SMALL } from '../experiments/small/catalog.js';

const slugs = [
  ...MAIN.map(([href]) => href.split('/').filter(Boolean).at(-1)),
  ...SMALL.map(({ slug }) => slug),
];

test('every catalogued game has exactly one dedicated icon', () => {
  assert.equal(new Set(slugs).size, slugs.length, 'catalogue slugs are unique');
  assert.deepEqual(Object.keys(ICONS).sort(), slugs.toSorted());
});

test('icons are small, distinct, self-contained 48 × 48 drawings', () => {
  const shapes = new Set();
  let totalBytes = 0;
  let totalUrlBytes = 0;
  for (const [slug, markup] of Object.entries(ICONS)) {
    const prefix = 'data:image/svg+xml;base64,';
    const url = iconUrl(slug);
    assert.ok(url.startsWith(prefix), slug);
    const svg = atob(url.slice(prefix.length));
    assert.equal(svg, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${markup}</svg>`, slug);
    const bytes = Buffer.byteLength(svg);
    assert.ok(bytes < 900, `${slug}: ${bytes} bytes`);
    totalBytes += bytes;
    assert.ok(url.length < 900, `${slug}: ${url.length} bytes as an image URL`);
    totalUrlBytes += url.length;

    assert.match(markup, /^<rect width="48" height="48" fill="#[0-9a-f]{6}"\/>/i, slug);
    // Allow only drawing elements. No text nodes, embedded styles, event
    // handlers or references to other resources are needed by these icons.
    const tags = /<\/?(?:rect|path|circle|ellipse|g)(?: [\w-]+="[^"<>]*")*\s*\/?>/g;
    assert.equal(markup.replace(tags, '').trim(), '', slug);
    assert.doesNotMatch(markup, /\b(?:href|src|style|on[a-z]+)\s*=|url\s*\(|https?:|\/\//i, slug);
    assert.ok([...markup.matchAll(/stroke-width="([\d.]+)"/g)].every(([, width]) => Number(width) >= 2.5), slug);
    const colors = /#[0-9a-f]{6}/gi;
    assert.ok(new Set(markup.match(colors)).size <= 5, slug);
    const silhouette = markup.replaceAll(colors, '').replaceAll(/\s+/g, ' ').trim();
    assert.ok(!shapes.has(silhouette), `${slug} repeats another drawing`);
    shapes.add(silhouette);
  }
  assert.ok(totalBytes < 24_000, `${totalBytes} bytes total`);
  assert.ok(totalUrlBytes < 24_000, `${totalUrlBytes} bytes total as image URLs`);
});

test('icon URLs are stable and unknown slugs fall through', () => {
  assert.equal(iconUrl('lantern'), iconUrl('lantern'));
  assert.equal(iconUrl('missing-game'), undefined);
  assert.equal(iconUrl('constructor'), undefined);
});
