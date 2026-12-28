// The all-games page (the site root, built from experiments/all/) shows MAIN in experiments/experiments/catalog.js.
// The small games' home lists its own games in experiments/small/catalog.js (SMALL); since 2026-11-29 ten of them live
// at top-level addresses (/alibi/ and so on), so a top-level folder may be listed there instead, by its href.
// This test fails when a served folder is on no list (Exile was left off the lab page until 2026-11-28), when a
// listed address has no folder, or when a game is listed twice (on two lists, or twice on one).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MAIN, slugOf, STORY, EXPERIMENTS, TRIALS, UNLISTED, SMALL_HOME } from '../experiments/experiments/catalog.js';
import { SMALL, LEFT } from '../experiments/small/catalog.js';
import { FACTS } from '../experiments/all/facts.js';
import { catalogue } from '../experiments/party/notes/catalogue.js';
import { reservedPaths } from '../worker-settings.mjs';

const root = new URL('../experiments/', import.meta.url);
const folders = path => readdirSync(new URL(path, root), { withFileTypes: true }).filter(e => e.isDirectory() && existsSync(new URL(`${path}${e.name}/index.html`, root))).map(e => e.name);
const catalog = [...MAIN, ...EXPERIMENTS, ...TRIALS, ...UNLISTED];
const listed = catalog.map(([href]) => href);
// The small games at a top-level address (the rest are under /small/, a folder of its own).
const smallTop = SMALL.map(game => game.href).filter(href => /^\/[a-z0-9-]+\/$/.test(href));
const everywhere = [...listed, ...smallTop];
// Each top-level folder's place: which lists name its address.
const placesOf = (href, lists = { MAIN, EXPERIMENTS, TRIALS, UNLISTED, SMALL: SMALL.map(game => [game.href]) }) =>
  Object.entries(lists).flatMap(([name, list]) => list.filter(([address]) => address === href).map(() => name));
// Site pages and shared assets, including the catalogue directory at the retired experiments address.
const OWN = ['kit', 'all', 'about', 'today', 'party', SMALL_HOME.replaceAll('/', ''), 'experiments', 'you'];

test('Picnic and Pocket card descriptions stay within 12% of their language median', () => {
  for (const lang of ['en', 'tr']) {
    const picnic = MAIN.map(([href, , en]) => [href, lang === 'en' ? en : FACTS[slugOf(href)]?.tr]);
    const pocket = SMALL.map(game => [game.slug, game.line[lang]]);
    for (const [room, lines] of [['Picnic', picnic], ['Pocket', pocket]]) {
      const sizes = lines.map(([slug, line]) => {
        assert.ok(line?.trim(), `${room} ${lang} ${slug}: description`);
        assert.doesNotMatch(line, /—/, `${room} ${lang} ${slug}`);
        return [...line].length;
      }).sort((a, b) => a - b);
      const median = (sizes[Math.floor((sizes.length - 1) / 2)] + sizes[Math.floor(sizes.length / 2)]) / 2;
      for (const [slug, line] of lines) assert.ok(Math.abs([...line].length / median - 1) <= .12, `${room} ${lang} ${slug}: ${[...line].length} characters, median ${median}`);
    }
  }
});

test('Pocket describes identifying the memories and cutting the weeds', () => {
  assert.match(SMALL.find(g => g.slug === 'borrowed').line.en, /^Find out whose memories .* before the candle goes out\.$/);
  assert.match(SMALL.find(g => g.slug === 'vine').line.tr, /fenerle .* yabani otları kes\.$/);
});

test('every experiment folder is on exactly one catalog list', () => {
  const missing = folders('').filter(name => !OWN.includes(name)).map(name => `/${name}/`).filter(href => !everywhere.includes(href) && !LEFT.some(game => game.href === href)); // a removed game's page stays up until its last day (LEFT)
  assert.deepEqual(missing, [], `add to experiments/experiments/catalog.js or experiments/small/catalog.js: ${missing.join(', ')}`);
  const twice = folders('').map(name => `/${name}/`).map(href => [href, placesOf(href)]).filter(([, places]) => places.length > 1);
  assert.deepEqual(twice, [], 'a folder is on two lists');
});

test('the list check fails for a folder on no list and for one on two lists', () => {
  assert.deepEqual(placesOf('/alibi/'), ['SMALL'], 'Alibi is a small game, on that list only');
  assert.deepEqual(placesOf('/saves/'), ['UNLISTED']);
  assert.deepEqual(placesOf('/nowhere/'), [], 'a folder on no list has no place');
  assert.deepEqual(placesOf('/alibi/', { EXPERIMENTS: [['/alibi/']], SMALL: [['/alibi/']] }), ['EXPERIMENTS', 'SMALL'], 'a folder on two lists has two places');
});

// Both stand-alone games share this Worker. Check the served page and its configured public route.
const worker = new URL('../workers/crumbwar/', import.meta.url);
const workerRoutes = readFileSync(new URL('wrangler.jsonc', worker), 'utf8');
function workerPage(href) {
  return existsSync(new URL('public' + href + 'index.html', worker)) &&
    [...workerRoutes.matchAll(/"pattern"\s*:\s*"([^"]+)"/g)].some(([, route]) => route === 'pocketpicnic.party' + href + '*');
}

test('the main list links each Crumbwar Worker game at its own routed address', () => {
  for (const href of ['/crumbwar/', '/haul/']) {
    assert.ok(MAIN.some(([address]) => address === href), href);
    assert.ok(workerPage(href), href);
    assert.ok(!existsSync(new URL(href.slice(1) + 'index.html', root)), href + ' is served by the Worker');
  }
});

// A story game is built from games/<slug>/.
const storyPage = href => STORY.some(([address]) => address === href) && existsSync(new URL(`../games${href}index.html`, import.meta.url));

test('every listed address is a folder here or a Worker route, and is listed once', () => {
  assert.equal(new Set(everywhere).size, everywhere.length, 'an address is listed twice');
  for (const href of smallTop) assert.ok(existsSync(new URL(`${href.slice(1)}index.html`, root)), `${href} (a small game) has a folder in experiments/`);
  for (const [href, title, line] of catalog) {
    assert.match(href, /^\/(small\/)?[a-z0-9-]+\/$/, href);
    assert.ok(title && line, `${href} has a title and a line`);
    const slug = slugOf(href);
    assert.ok(existsSync(new URL(`${href.slice(1)}index.html`, root)) || reservedPaths.includes(slug) || workerPage(href) || storyPage(href), `${href} has no folder in experiments/ or games/ and is not a Worker route`);
  }
  for (const trial of TRIALS) assert.ok(MAIN.some(([, title]) => title === trial[3]), `${trial[0]}: its parent "${trial[3]}" is a main game`);
});

test('the hub renders the catalog filters and keeps their addresses', () => {
  const check = fileURLToPath(new URL('../experiments/all/check.mjs', import.meta.url));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ['--experimental-vm-modules', '--test', check], { env, encoding: 'utf8' });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

// Saves, marks and badges are keyed by slug, and thankful's address has two parts (2026-12-23).
test('every main game has its own one-part slug, shared with no Pocket game', async () => {
  const { MAIN, slugOf } = await import('../experiments/experiments/catalog.js');
  const { SMALL, LEFT } = await import('../experiments/small/catalog.js');
  const main = MAIN.map(([href]) => slugOf(href));
  for (const slug of main) assert.match(slug, /^[a-z0-9-]+$/);
  const listed = [...main, ...SMALL.map(game => game.slug)];
  assert.equal(new Set(listed).size, listed.length, 'no game is listed twice');
  for (const { slug, href } of LEFT) assert.equal(SMALL.some(game => game.slug === slug), false, `${slug} left Pocket (${href})`);
});

test('Notes covers public experiments without exposing scene or developer shortcuts', () => {
  const expected = [...EXPERIMENTS, ...TRIALS, ...UNLISTED].map(([href]) => href).filter(href => href !== '/saves/');
  const missing = rows => expected.filter(path => !rows.some(game => game.href === path));
  for (const lang of ['en', 'tr']) {
    const { experiments, picks, earlier } = catalogue(lang);
    assert.deepEqual(missing(experiments), []);
    assert.deepEqual(missing(experiments.filter(game => game.href !== '/nighttrain/')), ['/nighttrain/']);
    assert.deepEqual(picks.map(game => game.href), ['/flock/', '/small/night-channels/', '/bucketline/', '/haul/']);
    assert.deepEqual(earlier.map(game => game.href), ['/exile/convoy.html', '/substitute/classic.html']);
    const games = [...experiments, ...picks, ...earlier];
    assert.equal(new Set(games.map(g => g.href)).size, games.length);
    for (const { href, name, line } of games) {
      assert.ok(name?.trim() && line?.trim(), href + ' names and descriptions');
      assert.doesNotMatch(href, /\/jobs\/|\/notes\/|painter|check\.html|[?#]/);
      const file = href.slice(1) + (href.endsWith('/') ? 'index.html' : '');
      assert.ok(existsSync(new URL(file, root)) || workerPage(href) || storyPage(href), href + ' must still be playable');
    }
  }
});
