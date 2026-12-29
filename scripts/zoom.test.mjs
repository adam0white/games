// Pinch zoom on the game pages (WCAG 1.4.4, kit/zoom.js; 2026-11-30 for four games, 2026-12-02 for the rest).
// Menus, instructions and end cards zoom; a game's play surface does not (playZoom({ surface })). This test fails when a
// page under experiments/ calls noZoom(), caps the viewport (maximum-scale or user-scalable=no), or sets touch-action:
// none on html, body or every element, which stops a pinch anywhere on the page. Only the original Unity campaign retains its own viewport cap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../experiments/', import.meta.url));
const EXCEPT = ['exile/convoy.html'];
const files = [];
(function walk(dir) {
  for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
    const rel = dir + e.name + (e.isDirectory() ? '/' : '');
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(rel); }
    else if (/\.(html|css|js)$/.test(e.name) && rel !== 'kit/zoom.js' && !EXCEPT.includes(rel)) files.push(rel);
  }
})('');

test('no page under experiments/ calls noZoom() or caps the viewport', () => {
  const bad = [];
  for (const file of files) {
    const text = readFileSync(join(root, file), 'utf8');
    if (/\bnoZoom\(/.test(text)) bad.push(`${file}: noZoom()`);
    for (const [meta] of text.matchAll(/<meta name="viewport"[^>]*>/g)) if (/maximum-scale|user-scalable/.test(meta)) bad.push(`${file}: ${meta}`);
    for (const [rule] of text.matchAll(/(?:^|[}\n])\s*(?:html\s*,\s*body|\*)\s*\{[^}]*\}/g)) if (/touch-action:\s*none/.test(rule)) bad.push(`${file}: ${rule.trim().slice(0, 60)}`);
  }
  assert.deepEqual(bad, []);
});

// The site's own pages (the root, the small games' home, the experiments page, today, about) have no play surface: a
// pinch zooms them anywhere. A swipe area keeps its pan but still allows pinch-zoom (the root's trailer slides).
test('the site pages allow a pinch everywhere', () => {
  const bad = [];
  for (const file of files.filter(f => /^(all|experiments|today|about)\/|^small\/[^/]+$/.test(f))) {
    for (const [, value] of readFileSync(join(root, file), 'utf8').matchAll(/touch-action:\s*([^;}"']+)/g)) if (!/auto|manipulation|pinch-zoom/.test(value)) bad.push(`${file}: touch-action: ${value.trim()}`);
  }
  assert.deepEqual(bad, []);
});

test('a page that imports kit/zoom.js calls playZoom()', () => {
  const bad = files.filter(file => /kit\/zoom\.js/.test(readFileSync(join(root, file), 'utf8')) && !/\bplayZoom\(/.test(readFileSync(join(root, file), 'utf8')) && !file.startsWith('kit/'));
  assert.deepEqual(bad, []);
});

test('rapid taps still activate a summary or its children, but not the canvas', async () => {
  const { playZoom, noZoom } = await import('../experiments/kit/zoom.js');
  for (const install of [playZoom, noZoom]) {
    const events = {};
    globalThis.window = {};
    globalThis.document = { querySelector: () => ({}), createElement: () => ({}), head: { prepend() {} }, addEventListener(type, fn) { events[type] = fn; } };
    try {
      install({ tapControls: '#places' });
      function tap(tag, timeStamp) {
        let cancelled = false;
        const target = { closest: selector => selector.split(/,\s*/).includes(tag) };
        events.touchend({ target, timeStamp, cancelable: true, preventDefault() { cancelled = true; } });
        return cancelled;
      }
      assert.equal(tap('button', 500), false);
      assert.equal(tap('summary', 600), false);
      assert.equal(tap('canvas', 700), true);
      if (install === playZoom) {
        assert.equal(tap('#places', 710), false, 'select a place immediately after opening a menu');
        assert.equal(tap('#places', 720), false, 'change the selection immediately');
        assert.equal(tap('canvas', 730), true, 'the play surface is still protected');
      }
    } finally { delete globalThis.window; delete globalThis.document; }
  }
});
