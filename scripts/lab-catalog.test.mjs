// The all-games page (the site root, built from experiments/all/; /lab/ until 2026-11-28) and the experiments page (/experiments/) show the lists in experiments/experiments/catalog.js.
// This test fails when a served folder is on no list (Exile was left off the lab page until 2026-11-28), when a
// listed address has no folder, or when a game is listed twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { MAIN, EXPERIMENTS, TRIALS, SMALL_HOME, EXPERIMENTS_HOME } from '../experiments/experiments/catalog.js';
import { reservedPaths } from '../worker-settings.mjs';

const root = new URL('../experiments/', import.meta.url);
const folders = path => readdirSync(new URL(path, root), { withFileTypes: true }).filter(e => e.isDirectory() && existsSync(new URL(`${path}${e.name}/index.html`, root))).map(e => e.name);
const listed = [...MAIN, ...EXPERIMENTS, ...TRIALS].map(([href]) => href);
// Folders that are pages of the site itself, not games: shared code, the all-games page, and the two homes.
const OWN = ['kit', 'all', SMALL_HOME.replaceAll('/', ''), EXPERIMENTS_HOME.replaceAll('/', '')];

test('every experiment folder is on the all-games page or the experiments page', () => {
  const missing = folders('').filter(name => !OWN.includes(name)).map(name => `/${name}/`).filter(href => !listed.includes(href));
  assert.deepEqual(missing, [], `add to experiments/experiments/catalog.js: ${missing.join(', ')}`);
});

// Both stand-alone games share this Worker. Check the served page and its configured public route.
const worker = new URL('../workers/crumbwar/', import.meta.url);
const workerRoutes = readFileSync(new URL('wrangler.jsonc', worker), 'utf8');
function workerPage(href) {
  return existsSync(new URL('public' + href + 'index.html', worker)) &&
    [...workerRoutes.matchAll(/"pattern"\s*:\s*"([^"]+)"/g)].some(([, route]) => route === 'play.adamwhite.work' + href + '*');
}

test('the main list links each Crumbwar Worker game at its own routed address', () => {
  for (const href of ['/crumbwar/', '/haul/']) {
    assert.ok(MAIN.some(([address]) => address === href), href);
    assert.ok(workerPage(href), href);
    assert.ok(!existsSync(new URL(href.slice(1) + 'index.html', root)), href + ' is served by the Worker');
  }
});

test('every listed address is a folder here or a Worker route, and is listed once', () => {
  assert.equal(new Set(listed).size, listed.length, 'an address is listed twice');
  for (const [href, title, line] of [...MAIN, ...EXPERIMENTS, ...TRIALS]) {
    assert.match(href, /^\/[a-z0-9-]+\/$/, href);
    assert.ok(title && line, `${href} has a title and a line`);
    const slug = href.slice(1, -1);
    assert.ok(existsSync(new URL(`${slug}/index.html`, root)) || reservedPaths.includes(slug) || workerPage(href), `${href} has no folder in experiments/ and is not a Worker route`);
  }
  for (const trial of TRIALS) assert.ok(MAIN.some(([, title]) => title === trial[3]), `${trial[0]}: its parent "${trial[3]}" is a main game`);
});
