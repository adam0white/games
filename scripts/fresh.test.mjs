// scripts/fresh.mjs: where the build puts kit/fresh.js. What the script does in a browser: the `fresh` run in
// experiments/kit/check/pages.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addFresh } from './fresh.mjs';
const COMMIT = '0123456789abcdef0123456789abcdef01234567', TAG = '<script src="/kit/fresh.js" data-commit="01234567"></script>';

test('the script goes in front of every other script of a page with modules', () => {
  assert.equal(addFresh('<head><script>a()</script><script type="module" src="m.js"></script>', COMMIT), `<head>${TAG}<script>a()</script><script type="module" src="m.js"></script>`);
  assert.equal(addFresh('<link rel="modulepreload" href="m.js"><script type=module src=m.js></script>', COMMIT), `${TAG}<link rel="modulepreload" href="m.js"><script type=module src=m.js></script>`);
});
test('a page without modules, or with the script already, is left alone', () => {
  for (const html of ['<p>plain</p>', '<script src="a.js"></script>', addFresh('<script type="module" src="m.js"></script>', COMMIT)]) assert.equal(addFresh(html, COMMIT), html);
});
test('the pages people play get it in the document, not in a comment or a style', () => {
  for (const slug of ['fox', 'lantern', 'cinderhill', 'ant-promotion', 'kitchen', 'all']) {
    const html = readFileSync(`experiments/${slug}/index.html`, 'utf8'), out = addFresh(html, COMMIT), before = out.slice(0, out.indexOf(TAG));
    assert.ok(out.includes(TAG), slug);
    for (const [open, close] of [['<!--', '-->'], ['<style', '</style'], ['<script', '</script']]) assert.equal(before.split(open).length, before.split(close).length, `${slug}: inside ${open}`);
  }
});
test('the build adds it to the experiment pages', () => assert.match(readFileSync('scripts/build.mjs', 'utf8'), /addFresh\(html, commit\)/));
