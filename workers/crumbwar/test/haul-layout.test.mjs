import assert from 'node:assert/strict';
import { readFile, readlink } from 'node:fs/promises';
import test from 'node:test';

// The phone walk measures the rendered tiles too. Keep the 320px layout
// contract testable on hosts without a browser or a listener.
test('both delivery tiles share the sheet width and allow their sugar subtotals to shrink', async () => {
  const css = await readFile(new URL('../public/haul/play/haul.css', import.meta.url), 'utf8');
  assert.match(css, /\.heaps\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /\.heap\s*\{[^}]*min-width:\s*0/);
});

test('the standalone asset root contains the shared recording, settings, difficulty and home modules', async () => {
  for (const file of ['lab.js', 'settings.js', 'save.js', 'curve.js', 'home.js']) {
    const shared = new URL('../../../experiments/kit/' + file, import.meta.url);
    const local = new URL('../public/kit/' + file, import.meta.url);
    assert.equal(new URL(await readlink(local), local).href, shared.href);
    assert.equal(await readFile(local, 'utf8'), await readFile(shared, 'utf8'));
  }
});
