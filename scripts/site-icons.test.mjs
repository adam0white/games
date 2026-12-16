import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the two 512px app icons fit the manifest image budgets', () => {
  for (const [name, cap] of [['icon-512.png', 59000], ['icon-maskable-512.png', 33500]]) {
    const png = readFileSync(new URL(`../experiments/all/${name}`, import.meta.url));
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [512, 512]);
    assert.ok(png.length <= cap, `${name}: ${png.length} bytes exceeds ${cap}`);
  }
});
