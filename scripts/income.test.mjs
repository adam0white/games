// The income switch (experiments/kit/income.js) stays off until the owner clears todo item lab-f83, and no game loads
// a payment or ad script while it is off. See docs/income.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { INCOME, incomeOn, supportButton } from '../experiments/kit/income.js';

const root = new URL('../experiments/', import.meta.url).pathname;
const files = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : files(path);
  return /\.(html|js|mjs)$/.test(name) ? [path] : [];
});
// Payment, ad and portal-monetisation scripts. A portal SDK belongs only in a portal copy, added when that copy is built.
const PAID = /(js\.stripe\.com|paypal\.com\/sdk|pagead2\.googlesyndication|adsbygoogle|ko-fi\.com\/widgets|buymeacoffee\.com\/.*widget|sdk\.crazygames\.com|game-cdn\.poki\.com|gamemonetize|gamedistribution\.com)/i;

test('the switch is on only with the owner decision that allowed it', () => {
  if (INCOME.on) assert.match(String(INCOME.cleared), /^\d{4}-\d{2}-\d{2} lab-f83 /, 'INCOME.cleared must name the date and the lab-f83 decision');
  else assert.equal(incomeOn(), false);
});

test('while off, the helpers draw nothing', () => {
  if (INCOME.on) return;
  assert.equal(incomeOn('tips'), false);
  assert.equal(supportButton({ append() { throw new Error('drew a button while off'); } }, { game: 'test' }), null);
});

test('no game file loads a payment or ad script while the switch is off', () => {
  if (INCOME.on) return;
  const hits = files(root).filter(path => !path.endsWith('kit/income.js') && PAID.test(readFileSync(path, 'utf8')));
  assert.deepEqual(hits, []);
});
