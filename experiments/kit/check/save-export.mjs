// Export and import the five closed story games' saves in real browsers:
//   PLAYWRIGHT=<dir with playwright> node experiments/kit/check/save-export.mjs [chromium|webkit]
// Seed each game's own storage at its old address. Follow the redirect to the save page, download the file,
// import it into a fresh browser and compare its records. Check that the page fits at 390 and 320 pixels.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { foldedPath } from '../../../src/worker.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const GAMES = {
  smallworks: { 'small-works-canonical-intro-7': 'skipped' },
  neighbours: { 'alder-follow': 'mira', 'neighbours-guide-skipped': '1' },
  lefthand: { 'lefthand-run@5': '{"turn":3}', 'lefthand-guide-done': '1', 'lefthand-notice-v1': '1' },
  warren: { 'warren.guide.seen': '1' },
  word: { 'his-word-save-v1': '{"inputs":[]}', 'his-word-guide-v1': '1', 'his-word-notice-v1': '1' },
};
const OTHER_DBS = ['hf-lab-pending'];
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const fixture = '<!doctype html><html lang="en"><meta charset="utf-8"><title>Save fixture</title><p>Save fixture</p></html>';
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const [, top, ...rest] = normalize(decodeURIComponent(url.pathname)).split('/');
  if (Object.hasOwn(GAMES, top) && rest.join('/') === 'fixture') {
    res.writeHead(200, { 'content-type': types['.html'] });
    return res.end(fixture);
  }
  const moved = foldedPath(url.pathname);
  if (moved) { res.writeHead(302, { location: moved + url.search }); return res.end(); }
  if (top === 'saves' || top === 'kit') {
    const file = join(root, 'experiments', top, ...rest, ...(url.pathname.endsWith('/') ? ['index.html'] : []));
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)], 'cache-control': 'no-store' });
      return res.end(body);
    } catch { /* 404 below */ }
  }
  res.writeHead(404);
  res.end('not found');
});

const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const pw = require('playwright');
const want = process.argv.slice(2).filter(arg => ['chromium', 'webkit'].includes(arg));
const engines = want.length ? want : ['chromium', 'webkit'];
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

async function seed(page, slug, local) {
  await page.evaluate(async ({ slug, local }) => {
    const put = (name, store, entries) => new Promise((resolve, reject) => {
      const open = indexedDB.open(name, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(store);
      open.onsuccess = () => {
        const tx = open.result.transaction(store, 'readwrite');
        for (const [key, value] of entries) tx.objectStore(store).put(value, key);
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => { open.result.close(); reject(tx.error); };
      };
      open.onerror = () => reject(open.error);
    });
    for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value);
    localStorage.setItem('lantern:best', '12');
    localStorage.setItem('hf-lab-recording-off', '1');
    await put('hf-lab-pending', 'runs', [['unsent', { game: slug }]]);
    if (slug === 'smallworks') {
      localStorage.setItem('small-works-hf-lab-feedback-name', 'a tester');
      await put('small-works-saves-hf4', 'saves', [
        ['small-works-cast-local-v2', { kind: 'slot', chunks: ['c1'], length: 18 }],
        ['c1', 'chunk text ✓ çay'],
        ['small-works-cast-outcomes-v1', '{"day":3}'],
      ]);
    } else if (slug === 'neighbours') {
      localStorage.setItem('neighbours-hf-lab-feedback-name', 'a tester');
      await put('alder-quay', 'saves', [
        ['latest', { town: 'Mill Bridge', day: 2, at: new Date('2026-12-01T09:00:00Z'), bytes: new Uint8Array([1, 2, 3]) }],
        ['previous', { town: 'Mill Bridge', day: 1 }],
        ['named-town:abc', { format: 'neighbours/named-town@1', key: 'named-town:abc', name: 'Before the flood', savedAt: 1764000000000, packet: { day: 1 } }],
        ['checkpoint-revision', { revision: 'r1', source: 'tab-a' }],
      ]);
      await put('neighbours-hf4-prepared', 'native', [['hash1', { prepared: true }]]);
    } else if (slug === 'warren') {
      localStorage.setItem('warren-lab-feedback-name', 'a tester');
      const gzip = new Response('{"day":4}').body.pipeThrough(new CompressionStream('gzip'));
      await put('warren', 'pages', [['hill', { blob: await new Response(gzip).arrayBuffer(), at: 1764000000000 }]]);
    }
  }, { slug, local });
}

// Read storage independently of the exporter. Record structured-clone values in a comparable form.
const snapshot = page => page.evaluate(async () => {
  const enc = value => {
    if (value instanceof Date) return { date: value.toISOString() };
    if (value instanceof Uint8Array) return { u8: [...value] };
    if (value instanceof ArrayBuffer) return { bytes: [...new Uint8Array(value)] };
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, enc(item)]));
    return value;
  };
  const done = request => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const out = { local: Object.fromEntries(Object.keys(localStorage).map(key => [key, localStorage.getItem(key)])), dbs: {} };
  for (const { name } of await indexedDB.databases()) {
    const db = await done(indexedDB.open(name));
    out.dbs[name] = {};
    try {
      for (const store of db.objectStoreNames) {
        const os = db.transaction(store).objectStore(store);
        const [keys, values] = await Promise.all([done(os.getAllKeys()), done(os.getAll())]);
        out.dbs[name][store] = keys.map((key, i) => [key, enc(values[i])]);
      }
    } finally { db.close(); }
  }
  return out;
});

async function exportFrom(page, slug) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export my save' }).click(),
  ]);
  const name = download.suggestedFilename();
  assert.match(name, new RegExp(`^${slug}-save-\\d{4}-\\d{2}-\\d{2}\\.json$`));
  await page.getByText(/^Saved .*\(\d+ items?\)\.$/).waitFor();
  return { name, mimeType: 'application/json', buffer: await readFile(await download.path()) };
}

async function fitsPhone(page, label) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${label}: sideways scroll`);
}

let failures = 0;
try {
  for (const engine of engines) {
    const browser = await pw[engine].launch();
    try {
      const index = await browser.newPage({ viewport: { width: 320, height: 640 } });
      await index.goto(`${base}/saves/`);
      assert.deepEqual(await index.locator('main li a').evaluateAll(links => links.map(link => new URL(link.href).pathname)),
        Object.keys(GAMES).map(slug => `/saves/${slug}/`));
      await fitsPhone(index, `${engine} save index`);
      await index.close();

      for (const [slug, local] of Object.entries(GAMES)) {
        const label = `${engine} ${slug}`;
        const one = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
        const two = await browser.newContext({ viewport: { width: 320, height: 640 } });
        try {
          const page = await one.newPage(), fresh = await two.newPage(), errors = [];
          for (const tab of [page, fresh]) tab.on('pageerror', error => errors.push(error.message));
          await page.goto(`${base}/${slug}/fixture`);
          await seed(page, slug, local);
          const seeded = await snapshot(page);
          await page.goto(`${base}/${slug}/`);
          assert.equal(new URL(page.url()).pathname, `/saves/${slug}/`);
          const notice = page.getByRole('region', { name: 'Closing notice' });
          await notice.waitFor();
          assert.match(await notice.innerText(), /closed on 15 December 2026/);
          await fitsPhone(page, label);
          const file = await exportFrom(page, slug);
          const envelope = JSON.parse(file.buffer.toString());
          const dbs = Object.fromEntries(Object.entries(seeded.dbs).filter(([name]) => !OTHER_DBS.includes(name)));
          assert.equal(envelope.format, 'play-save-export/1');
          assert.equal(envelope.game, slug);
          assert.deepEqual(envelope.localStorage, local, `${label}: localStorage in the file`);
          assert.deepEqual(Object.keys(envelope.indexedDB).sort(), Object.keys(dbs).sort(), `${label}: databases in the file`);

          await fresh.goto(`${base}/saves/${slug}/`);
          await fresh.getByRole('button', { name: 'Export my save' }).click();
          await fresh.getByText('There is no save for this game in this browser.').waitFor();
          assert.deepEqual(await snapshot(fresh), { local: {}, dbs: {} }, `${label}: an empty export wrote storage`);
          const pick = async () => {
            const [chooser] = await Promise.all([
              fresh.waitForEvent('filechooser'),
              fresh.getByRole('button', { name: 'Import a save' }).click(),
            ]);
            await chooser.setFiles(file);
          };
          await pick();
          await fresh.getByText(/^Imported \d+ items?\.$/).waitFor();
          assert.deepEqual(await snapshot(fresh), { local, dbs }, `${label}: imported save matches the seeded one`);
          await pick();
          await fresh.getByText('This device already has a save for this game. Nothing was changed.').waitFor();
          assert.deepEqual(await snapshot(fresh), { local, dbs }, `${label}: a refused import changed nothing`);
          await fitsPhone(fresh, label);
          assert.deepEqual(errors, []);
          console.log(`ok ${label}`);
        } catch (error) {
          failures++;
          console.error(`FAIL ${label}:`, error);
        } finally {
          await one.close();
          await two.close();
        }
      }
    } finally { await browser.close(); }
  }
} finally { server.close(); }
if (failures) process.exitCode = 1;
