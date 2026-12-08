// The save export for closing games (kit/save-export.js), in real browsers with real IndexedDB:
//   PLAYWRIGHT=<dir with playwright> node experiments/kit/check/save-export.mjs [chromium|webkit]
// 1. A fixture page seeds a Small Works and a Neighbours save in their own keys and databases, presses Export my
//    save in the notice, and the downloaded file must hold exactly the seeded records (and no other game's keys).
// 2. A fresh browser imports that file through Import a save and reads back the same values; a second import is
//    refused because the save now exists; Export on an empty browser creates no database.
// 3. Where a game's build exists (games/<slug>/dist), the game page shows the notice at 390x844 and 320 wide with
//    no page error and no sideways scroll, and Export from the game downloads that game's own save.
// 4. Where the build exists, a real save: start the game, export, import on a fresh browser; the game offers Resume.
// The pages run under each game's Content-Security-Policy from its public/_headers.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const GAMES = {
  smallworks: { dir: 'games/smallworks', db: 'small-works-saves-hf4', store: 'saves', play: { start: 'Start repairing', saved: 'small-works-cast-local-v2', resume: 'Resume', settle: 3000 } },
  neighbours: { dir: 'games/neighbours/neighbours', db: 'alder-quay', store: 'saves', play: { start: 'Enter Mill Bridge', saved: ['latest', 'checkpoint-revision'], resume: /^Return to Mill Bridge/, settle: 35_000 } },
};
const csp = dir => /Content-Security-Policy: (.+)/.exec(readFileSync(join(root, dir, 'public/_headers'), 'utf8'))?.[1];
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.woff': 'font/woff' };
// The fixture: a page in Small Works' folder that loads the notice the game loads, so it runs under its policy.
const FIXTURE = slug => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>fixture</title><script type="module" src="/${slug}/saves/notice.js"></script></head><body><main id="root"><p>game</p></main></body></html>`;

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const [, top, ...rest] = path.split('/');
  let file, policy;
  if (top === 'kit') file = join(root, 'experiments/kit', ...rest);
  else if (GAMES[top]) {
    const game = GAMES[top]; policy = csp(game.dir);
    if (rest[0] === 'fixture') { res.writeHead(200, { 'content-type': types['.html'], 'content-security-policy': policy }); return res.end(FIXTURE(top)); }
    if (rest[0] === 'saves') file = join(root, game.dir, 'public', ...rest);
    else file = join(root, game.dir, 'dist', ...rest);
  }
  if (file && path.endsWith('/')) file = join(file, 'index.html');
  try {
    if (!file?.startsWith(root)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store', ...(policy ? { 'content-security-policy': policy } : {}) });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

const require = createRequire(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'x.js') : import.meta.url);
const pw = require('playwright');
const want = process.argv.slice(2).filter(a => ['chromium', 'webkit'].includes(a));
const engines = want.length ? want : ['chromium', 'webkit'];
const temp = await mkdtemp(join(tmpdir(), 'save-export-'));

// Seeds, in each game's own shapes: strings in localStorage, structured values in IndexedDB.
async function seed(page, slug) {
  await page.evaluate(async ({ slug }) => {
    const put = (name, version, store, entries) => new Promise((resolve, reject) => {
      const open = indexedDB.open(name, version);
      open.onupgradeneeded = () => open.result.createObjectStore(store);
      open.onsuccess = () => {
        const tx = open.result.transaction(store, 'readwrite');
        for (const [k, v] of entries) tx.objectStore(store).put(v, k);
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    });
    // Not this game's: must stay out of the file.
    localStorage.setItem('lantern:best', '12'); localStorage.setItem('hf-lab-recording-off', '1');
    if (slug === 'smallworks') {
      localStorage.setItem('small-works-canonical-intro-7', 'skipped');
      localStorage.setItem('small-works-hf-lab-feedback-name', 'a tester');
      await put('small-works-saves-hf4', 1, 'saves', [
        ['small-works-cast-local-v2', { kind: 'slot', chunks: ['c1'], length: 18 }],
        ['c1', 'chunk text ✓ çay'],
        ['small-works-cast-outcomes-v1', '{"day":3}'],
      ]);
    } else {
      localStorage.setItem('alder-follow', 'mira'); localStorage.setItem('neighbours-guide-skipped', '1');
      localStorage.setItem('neighbours-hf-lab-feedback-name', 'a tester');
      await put('alder-quay', 1, 'saves', [
        ['latest', { town: 'Mill Bridge', day: 2, at: new Date('2026-12-01T09:00:00Z'), bytes: new Uint8Array([1, 2, 3]) }],
        ['previous', { town: 'Mill Bridge', day: 1 }],
        ['named-town:abc', { format: 'neighbours/named-town@1', key: 'named-town:abc', name: 'Before the flood', savedAt: 1764000000000, packet: { day: 1 } }],
        ['checkpoint-revision', { revision: 'r1', source: 'tab-a' }],
      ]);
      await put('neighbours-hf4-prepared', 1, 'native', [['hash1', { prepared: true }]]);
    }
  }, { slug });
}

// What a page reads back from storage, as plain JSON, to compare before and after.
const snapshot = page => page.evaluate(async () => {
  const enc = v => v instanceof Date ? { date: v.toISOString() } : v instanceof Uint8Array ? { u8: [...v] } : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) : v;
  const out = { local: {}, dbs: {} };
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); out.local[k] = localStorage.getItem(k); }
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise(r => { const o = indexedDB.open(name); o.onsuccess = () => r(o.result); });
    out.dbs[name] = {};
    for (const store of db.objectStoreNames) {
      const os = db.transaction(store).objectStore(store);
      const [keys, values] = await Promise.all([os.getAllKeys(), os.getAll()].map(q => new Promise(r => { q.onsuccess = () => r(q.result); })));
      out.dbs[name][store] = keys.map((k, i) => [k, enc(values[i])]);
    }
    db.close();
  }
  return out;
});

async function exportFrom(page, path) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export my save' }).click()]);
  assert.match(download.suggestedFilename(), new RegExp(`^${path}-save-\\d{4}-\\d{2}-\\d{2}\\.json$`));
  const file = join(temp, `${path}-${Date.now()}.json`);
  await download.saveAs(file);
  await page.getByText(/^Saved .*\(\d+ items?\)\.$/).waitFor();
  return file;
}

let failures = 0;
for (const engine of engines) {
  const browser = await pw[engine].launch();
  for (const slug of Object.keys(GAMES)) {
    const label = `${engine} ${slug}`;
    try {
      // 1. Export from a seeded browser.
      const one = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
      const page = await one.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(`${base}/${slug}/fixture`);
      await seed(page, slug);
      await page.reload();
      await page.getByRole('region', { name: 'Closing notice' }).waitFor();
      assert.match(await page.getByRole('region', { name: 'Closing notice' }).innerText(), /closes on 22 December 2026/);
      const seeded = await snapshot(page);
      const file = await exportFrom(page, slug);
      const envelope = JSON.parse(readFileSync(file, 'utf8'));
      assert.equal(envelope.format, 'play-save-export/1'); assert.equal(envelope.game, slug);
      const own = Object.fromEntries(Object.entries(seeded.local).filter(([k]) => slug === 'smallworks' ? k.startsWith('small-works-') && !k.endsWith('feedback-name') : ['alder-follow', 'neighbours-guide-skipped'].includes(k)));
      assert.deepEqual(envelope.localStorage, own, `${label}: localStorage in the file`);
      assert.deepEqual(Object.keys(envelope.indexedDB).sort(), Object.keys(seeded.dbs).sort(), `${label}: databases in the file`);
      assert.deepEqual(errors, []);
      await one.close();

      // 2. Import into a fresh browser, then read it back.
      const two = await browser.newContext({ viewport: { width: 320, height: 640 }, acceptDownloads: true });
      const fresh = await two.newPage(), errors2 = [];
      fresh.on('pageerror', e => errors2.push(e.message));
      await fresh.goto(`${base}/${slug}/fixture`);
      await fresh.getByRole('button', { name: 'Export my save' }).click();
      await fresh.getByText('There is no save for this game in this browser.').waitFor();
      assert.deepEqual((await snapshot(fresh)).dbs, {}, `${label}: an empty export created a database`);
      const pick = async () => { const [chooser] = await Promise.all([fresh.waitForEvent('filechooser'), fresh.getByRole('button', { name: 'Import a save' }).click()]); await chooser.setFiles(file); };
      await pick();
      await fresh.getByText(/^Imported \d+ items?\. Reload the page to play\.$/).waitFor();
      const back = await snapshot(fresh);
      const ownBefore = { local: own, dbs: seeded.dbs };
      assert.deepEqual(back, ownBefore, `${label}: imported save matches the seeded one`);
      await pick();
      await fresh.getByText('This device already has a save for this game. Nothing was changed.').waitFor();
      assert.deepEqual(await snapshot(fresh), back, `${label}: a refused import changed nothing`);
      assert.equal(await fresh.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${label}: sideways scroll at 320`);
      assert.deepEqual(errors2, []);
      await two.close();

      // 3. The game itself, where it is built.
      if (existsSync(join(root, GAMES[slug].dir, 'dist/index.html'))) {
        for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
          const ctx = await browser.newContext({ viewport, acceptDownloads: true });
          const game = await ctx.newPage(), errs = [];
          game.on('pageerror', e => errs.push(e.message));
          await game.goto(`${base}/${slug}/fixture`); await seed(game, slug);
          await game.goto(`${base}/${slug}/`);
          await game.getByRole('region', { name: 'Closing notice' }).waitFor();
          const box = await game.getByRole('region', { name: 'Closing notice' }).boundingBox();
          assert.ok(box.y < 2 && box.width <= viewport.width, `${label}: notice at the top, inside the screen`);
          assert.equal(await game.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${label}: sideways scroll at ${viewport.width}`);
          const out = JSON.parse(readFileSync(await exportFrom(game, slug), 'utf8'));
          await game.screenshot({ path: join(temp, `${engine}-${slug}-${viewport.width}.png`) });
          assert.ok(out.indexedDB[GAMES[slug].db], `${label}: the game's database is in the file`);
          await game.getByRole('button', { name: 'Hide' }).click();
          assert.equal(await game.getByRole('region', { name: 'Closing notice' }).count(), 0);
          assert.deepEqual(errs, [], `${label}: page errors in the game`);
          await ctx.close();
        }
        // 4. A real save: play into the game, export, import on a fresh browser, and the game offers to resume.
        const { start, saved, resume } = GAMES[slug].play;
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
        const game = await ctx.newPage(), errs = [];
        game.on('pageerror', e => errs.push(e.message));
        await game.goto(`${base}/${slug}/`);
        await game.getByRole('button', { name: start }).first().click();
        await game.waitForFunction(async ([db, store, key]) => (await indexedDB.databases()).some(d => d.name === db) && new Promise(r => {
          const o = indexedDB.open(db); o.onsuccess = () => { const q = o.result.transaction(store).objectStore(store).getAllKeys(); q.onsuccess = () => { o.result.close(); r([key].flat().every(k => q.result.includes(k))); }; };
        }), [GAMES[slug].db, GAMES[slug].store, saved], { timeout: 90_000, polling: 1000 });
        await game.waitForTimeout(GAMES[slug].play.settle); // Neighbours offered Return only after its town ran about 35 s past the first save (why is not established)
        await game.reload();
        await game.getByRole('button', { name: resume }).waitFor();
        const real = await exportFrom(game, slug);
        await ctx.close();
        const other = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const next = await other.newPage();
        next.on('pageerror', e => errs.push(e.message));
        await next.goto(`${base}/${slug}/`);
        await next.getByRole('button', { name: start }).first().waitFor();
        const [chooser] = await Promise.all([next.waitForEvent('filechooser'), next.getByRole('button', { name: 'Import a save' }).click()]);
        await chooser.setFiles(real);
        await next.getByText(/^Imported \d+ items?\. Reload the page to play\.$/).waitFor();
        await next.reload();
        await next.getByRole('button', { name: resume }).waitFor();
        assert.deepEqual(errs, [], `${label}: page errors in the real-save round trip`);
        await other.close();
        console.log(`ok ${label} game page and real save`);
      } else console.log(`skip ${label} game page: no ${GAMES[slug].dir}/dist (build the game to include it)`);

      // The page that replaces the game after archiving.
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
      const after = await ctx.newPage(), errs = [];
      after.on('pageerror', e => errs.push(e.message));
      await after.goto(`${base}/${slug}/fixture`); await seed(after, slug);
      await after.goto(`${base}/${slug}/saves/`);
      await after.getByRole('region', { name: 'Closing notice' }).waitFor();
      await exportFrom(after, slug);
      assert.deepEqual(errs, []);
      await ctx.close();
      console.log(`ok ${label}`);
    } catch (error) { failures++; console.error(`FAIL ${label}:`, error); }
  }
  await browser.close();
}
server.close();
if (process.env.KEEP_SHOTS) console.log(`screenshots in ${temp}`); else await rm(temp, { recursive: true, force: true });
process.exit(failures ? 1 : 0);
