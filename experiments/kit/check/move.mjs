// Browser runs of the move from play.adamwhite.work to pocketpicnic.party (kit/move.js, kit/move-page.js, kit/moved.js,
// src/worker.mjs; bead lab-ad73). Both real origins are served from this checkout through the real Worker module
// (createHandler) with Playwright routing, so origins, storage partitioning and navigations are the browser's own.
//   PW_WEBKIT=<playwright or playwright-core dir> PW_CHROMIUM=<dir> node experiments/kit/check/move.mjs [webkit|chromium]
//   MOVE_BROWSER=webkit node experiments/kit/check/move.mjs
// (PLAYWRIGHT=<dir> serves for both when it has both browsers.) Phone size 390x844.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { text as streamText } from 'node:stream/consumers';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createHandler, NOTICE_TAG, wantsNotice } from '../../../src/worker.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const require = createRequire(import.meta.url);
const OLD = 'https://play.adamwhite.work', NEW = 'https://pocketpicnic.party', EVIL = 'https://pocketpicnic.party.evil.example';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const DATES = { handoffFrom: '2026-12-12T00:00:00Z', redirectFrom: '2027-01-02T00:00:00Z' };

// The assets: experiments/<path> as scripts/build.mjs lays them out (the root page from /all/).
const ASSETS = {
  async fetch(request) {
    const url = new URL(request.url);
    let path = normalize(decodeURIComponent(url.pathname));
    // Glance's real service worker (network-first for pages), and a page that registers it, for the service worker run.
    if (path === '/glance/sw.js') return new Response(await readFile(join(root, 'games/glance/public/sw.js')), { headers: { 'Content-Type': 'text/javascript' } });
    if (path === '/glance/') return new Response('<!doctype html><title>Glance</title><p>glance</p><script>navigator.serviceWorker.register("/glance/sw.js", { scope: "/glance/" })</script>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    if (path.startsWith('/glance/')) return new Response('', { headers: { 'Content-Type': 'application/octet-stream' } }); // its shell files
    if (path.endsWith('/')) path += 'index.html';
    try {
      const body = await readFile(join(root, 'experiments', path));
      return new Response(body, { headers: { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' } });
    } catch { return new Response('Not found', { status: 404 }); }
  },
};
const env = { ASSETS, VISITS: { writeDataPoint() {} } };

async function serve(context, phase) {
  const handler = createHandler([], [], null, DATES), clock = typeof phase === 'object' ? phase : { phase };
  handler.now = () => Date.parse(clock.phase === 'handoff' ? '2026-12-13T00:00:00Z' : '2026-12-10T00:00:00Z');
  await context.route('https://human.adamwhite.work/**', route => route.abort());
  for (const origin of [OLD, NEW, EVIL]) await context.route(`${origin}/**`, async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.pathname.startsWith('/lab-api/') || url.pathname === '/r' || url.pathname.startsWith('/notes/')) return route.fulfill({ status: 404, body: '' });
    // A lookalike host gets the same files, as if it copied the site.
    const asUrl = origin === EVIL ? `${NEW}${url.pathname}${url.search}` : req.url();
    const request = new Request(asUrl, { method: req.method(), headers: req.headers() });
    let res = origin === EVIL ? await ASSETS.fetch(request) : await handler.fetch(request, env);
    if (origin === EVIL && url.pathname.startsWith('/move')) res = await handler.fetch(new Request(`${NEW}/move/`, { headers: req.headers() }), env);
    let body = Buffer.from(await res.arrayBuffer());
    // HTMLRewriter is not in Node: add the notice the way the Worker does.
    if (origin !== EVIL && wantsNotice(new URL(asUrl), request, res)) body = Buffer.concat([body, Buffer.from(NOTICE_TAG)]); // as the Worker does: at the end of the document
    const headers = Object.fromEntries(res.headers);
    if (res.status >= 300 && res.status < 400) return route.fulfill({ status: res.status, headers });
    return route.fulfill({ status: res.status, headers, body });
  });
}

const storage = (page, origin) => page.evaluate(async () => {
  const ls = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = localStorage.getItem(k); }
  const dbs = {};
  for (const { name } of await indexedDB.databases()) dbs[name] = await new Promise(res => { const o = indexedDB.open(name); o.onsuccess = () => { const db = o.result; const s = [...db.objectStoreNames]; if (!s.length) { db.close(); return res({}); } const tx = db.transaction(s); const out = {}; let left = s.length; for (const n of s) { const r = tx.objectStore(n).getAll(); r.onsuccess = () => { out[n] = r.result; if (!--left) { db.close(); res(out); } }; } }; });
  return { origin: location.origin, ls, dbs };
});
async function at(page, url) { await page.goto(url, { waitUntil: 'domcontentloaded' }); }
async function seedOld(page, extra = {}) {
  await at(page, `${OLD}/kit/move.js`); // any old-origin document
  await page.evaluate(async extra => {
    const seed = {
      'hf-lab-player': '0123456789abcdef0123456789abcdef', 'kit:src': 't1', 'kit:music': '0', 'hub:opened': '2026-12-01', 'hub:seen': '["lantern","vine"]',
      'lantern-night': '6', 'lantern-bank': '240', 'lantern-owned': '["red"]', 'lantern-start': '1', 'lantern:set:river': 'classic',
      'night-vine:save': '{"day":"2026-12-08","garden":[1,2,3]}', 'kitchen-save': '{"day":3}',
      'hf-lab-kit-queue': JSON.stringify([{ r: { id: 'f'.repeat(32), player: '0123456789abcdef0123456789abcdef', game: 'vine', at: Date.now() }, n: 0 }]),
      'notes.k': 'tester-link', 'hf-lab-feedback-name:glance': 'A Name', ...extra,
    };
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
    await new Promise((res, rej) => { const o = indexedDB.open('small-works-saves-hf4', 1); o.onupgradeneeded = () => o.result.createObjectStore('saves').createIndex('turn', 'turn'); o.onsuccess = () => { const tx = o.result.transaction('saves', 'readwrite'); tx.objectStore('saves').put({ cast: 'x', turn: 12 }, 'slot-1'); tx.oncomplete = () => { o.result.close(); res(); }; tx.onerror = rej; }; });
  }, extra);
}
const waitFor = async (page, origin, path, timeout = 20000) => page.waitForURL(u => u.origin === origin && u.pathname === path, { timeout });

async function seedDatabase(page, { name, store, keyPath = null, size, entropy = size }) {
  await at(page, `${OLD}/kit/move.js`);
  await page.evaluate(async ({ name, store, keyPath, size, entropy }) => {
    const bytes = new Uint8Array(size);
    for (let i = 0; i < entropy; i += 65536) crypto.getRandomValues(bytes.subarray(i, Math.min(i + 65536, entropy)));
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store, { keyPath });
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      if (keyPath) tx.objectStore(store).put({ [keyPath]: 'slot', bytes });
      else tx.objectStore(store).put(bytes, 'slot');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, { name, store, keyPath, size, entropy });
  return databaseDigest(page, name);
}

const databaseDigest = (page, name) => page.evaluate(async name => {
  const { readDatabase } = await import('/kit/save-export.js');
  const { digest } = await import('/kit/move.js');
  return digest(JSON.stringify(await readDatabase(name)));
}, name);
const databaseNames = page => page.evaluate(async () => (await indexedDB.databases()).map(db => db.name).sort());
const backupOffer = page => page.getByRole('button', { name: 'Back up saves that could not move' });

async function downloadLeft(page) {
  await backupOffer(page).click({ timeout: 120000 });
  const offer = page.getByRole('button', { name: 'Download save file' });
  await offer.waitFor({ timeout: 120000 });
  assert.equal(new URL(page.url()).origin, OLD);
  const downloaded = page.waitForEvent('download');
  await offer.click();
  const download = await downloaded;
  const backup = await streamText(await download.createReadStream());
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitFor(page, NEW, '/about/', 120000);
  return backup;
}

async function restoreAtYou(page, backup) {
  await at(page, `${NEW}/you/`);
  await page.locator('#save-file').setInputFiles({ name: 'pocket-picnic-save.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await page.getByText(/^Restored: /).waitFor({ timeout: 120000 });
}

async function largeSaves(fresh, step) {
  const db = { name: 'murmur-week', store: 'week' };
  let [ctx, page] = await fresh('handoff');
  const expected = await seedDatabase(page, { ...db, size: 3_000_000, entropy: 2_220_000 });
  const wire = await page.evaluate(async () => {
    const { collectSite, encodeSite } = await import('/kit/move.js');
    return (await encodeSite(await collectSite())).text.length;
  });
  assert.ok(wire > 2_900_000 && wire < 3_100_000, `Expected about 3 MB on the wire, got ${wire}`);
  const started = performance.now();
  await at(page, `${OLD}/about/`);
  await waitFor(page, NEW, '/about/', 120000);
  assert.equal(await databaseDigest(page, db.name), expected);
  step(`3 MB IndexedDB save arrived byte for byte (${wire} wire characters, ${Math.round(performance.now() - started)} ms)`, true);
  await ctx.close();

  [ctx, page] = await fresh('handoff');
  const murmur = new Map();
  for (const spec of [
    { ...db, size: 100 },
    { name: 'murmur-persona-files', store: 'continuity', size: 200 },
    { name: 'murmur-source-archives', store: 'full-sources', keyPath: 'revision', size: 3_000_000 },
  ]) murmur.set(spec.name, await seedDatabase(page, spec));
  const small = { name: 'glance-copy-1', store: 'copies' };
  const smallDigest = await seedDatabase(page, { ...small, size: 100 });
  await page.evaluate(() => localStorage.setItem('murmur-finished-v1', '1'));
  await at(page, `${OLD}/about/`);
  const backup = await downloadLeft(page);
  const file = JSON.parse(backup);
  assert.deepEqual(Object.keys(file.indexedDB).sort(), [...murmur.keys()].sort());
  assert.deepEqual(file.localStorage, { 'murmur-finished-v1': '1' });
  assert.deepEqual(await databaseNames(page), [small.name]);
  assert.equal(await databaseDigest(page, small.name), smallDigest);
  assert.equal(await page.evaluate(() => localStorage.getItem('murmur-finished-v1')), null);
  await restoreAtYou(page, backup);
  for (const [name, expected] of murmur) assert.equal(await databaseDigest(page, name), expected, name);
  assert.equal(await page.evaluate(() => localStorage.getItem('murmur-finished-v1')), '1');
  step('Murmur stayed behind as a whole save and /you/ restored all three databases and local progress', true);
  await ctx.close();

  const pending = { name: 'hf-lab-pending', store: 'pieces', keyPath: 'id', size: 3_100_000 };
  [ctx, page] = await fresh('handoff');
  await seedDatabase(page, pending);
  const week = await seedDatabase(page, { ...db, size: 3_000_000 });
  await at(page, `${OLD}/about/`);
  const mixed = await downloadLeft(page);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('kit:move:done')).left.sort()), [pending.name, db.name]);
  assert.deepEqual(Object.keys(JSON.parse(mixed).indexedDB), [db.name]);
  await restoreAtYou(page, mixed);
  assert.deepEqual(await databaseNames(page), [db.name]);
  assert.equal(await databaseDigest(page, db.name), week);
  step('Oversized queued lab records were excluded and /you/ restored the oversized game save', true);
  await ctx.close();

  [ctx, page] = await fresh('handoff');
  await seedDatabase(page, pending);
  await at(page, `${OLD}/about/`);
  await waitFor(page, NEW, '/about/', 120000);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('kit:move:done')).left), [pending.name]);
  await at(page, `${NEW}/move/`);
  await page.getByRole('button', { name: 'Bring my saves from the old address' }).waitFor();
  assert.equal(await backupOffer(page).count(), 0);
  assert.doesNotMatch(await page.locator('#move-status').textContent(), /too large/);
  step('Only oversized queued lab records left behind, so the automatic move needed no press', true);
  await ctx.close();
}

// Playwright's WebKit runs an ephemeral session, where IndexedDB refuses to store a Blob at all (AbortError on add),
// so the Blob case runs in Chromium only; the other value types run in both.
async function binarySave(fresh, step, blobs = true) {
  const [ctx, page] = await fresh('handoff');
  await at(page, `${OLD}/kit/move.js`);
  await page.evaluate(blobs => new Promise((resolve, reject) => {
    const request = indexedDB.open('move-binary-check', 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('values', { keyPath: 'id', autoIncrement: true });
      store.createIndex('when', 'when');
      store.add({
        blob: blobs ? new Blob(['çay'], { type: 'text/plain' }) : 'çay',
        bytes: new Uint8Array([5, 6]).buffer,
        view: new Uint8Array([7, 8, 9]).subarray(1),
        when: new Date('2026-12-15T12:34:56Z'),
      });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  }), blobs);
  const started = performance.now();
  await at(page, `${OLD}/about/`);
  await waitFor(page, NEW, '/about/');
  const arrived = await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('move-binary-check');
    request.onupgradeneeded = () => request.transaction.abort();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, store = db.transaction('values').objectStore('values');
      const query = store.index('when').get(new Date('2026-12-15T12:34:56Z'));
      query.onerror = () => reject(query.error);
      query.onsuccess = async () => {
        db.close();
        try {
          const { id, blob, bytes, view, when } = query.result;
          resolve({
            id, keyPath: store.keyPath, autoIncrement: store.autoIncrement,
            blob: blob instanceof Blob ? [true, blob.type, await blob.text()] : [false, '', blob],
            bytes: [bytes instanceof ArrayBuffer, ...new Uint8Array(bytes)],
            view: [view instanceof Uint8Array, view.byteOffset, ...new Uint8Array(view.buffer), ...view],
            when: [when instanceof Date, when.toISOString()],
          });
        } catch (error) { reject(error); }
      };
    };
  }));
  assert.deepEqual(arrived, {
    id: 1, keyPath: 'id', autoIncrement: true,
    blob: blobs ? [true, 'text/plain', 'çay'] : [false, '', 'çay'], bytes: [true, 5, 6],
    view: [true, 1, 7, 8, 9, 8, 9], when: [true, '2026-12-15T12:34:56.000Z'],
  });
  step(`${blobs ? 'Blob, ' : ''}ArrayBuffer, Uint8Array and Date survived with the IndexedDB schema (${Math.round(performance.now() - started)} ms)`, true);
  await ctx.close();
}

async function run(name, browserType) {
  const browser = await browserType.launch();
  const results = [];
  const step = (label, ok) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${label}`); assert.ok(ok, label); };
  const errors = [];
  const fresh = async phase => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: name !== 'firefox' }); await serve(c, phase); const p = await c.newPage(); p.on('pageerror', e => errors.push(String(e))); return [c, p]; };
  try {
    if (!process.env.SW_ONLY) {
    // 1. Notice phase, one tap: saves in two games, a setting, the browser id, the queue and an IndexedDB save move over;
    //    a newer save on the new address is kept; the path, query and fragment survive.
    let [ctx, page] = await fresh('notice');
    await seedOld(page);
    await at(page, `${NEW}/kit/move.js`);
    await page.evaluate(() => { localStorage.setItem('kitchen-save', '{"day":9}'); localStorage.setItem('lantern-start', '2'); });
    const newBefore = await storage(page);
    await at(page, `${OLD}/vine/?src=t1&labRunSource=agent#f=1`);
    const notice = page.locator('.kit-moved-notice');
    await notice.waitFor({ timeout: 10000 });
    step('the notice shows on the old host', await notice.isVisible());
    await notice.getByRole('button', { name: 'Take my saves there' }).click();
    // Kitchen has a different save on each side: the move stops on the choice (no timer) until Continue.
    const choice = page.getByRole('button', { name: "Seed Kitchen: use the old address's save" }).or(page.locator('.move-choices button'));
    await choice.first().waitFor({ timeout: 30000 });
    const choiceText = await page.locator('.move-choices').innerText();
    step('a kept save is offered with both progress notes', /day 9 here, day 3 at the old address/.test(choiceText));
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL(u => u.origin === NEW && u.pathname === '/vine/', { timeout: 30000 });
    step('lands on the same path, query and fragment on the new host', page.url() === `${NEW}/vine/?src=t1&labRunSource=agent#f=1`);
    const after = await storage(page);
    step('Lantern and Vine saves arrived', after.ls['lantern-night'] === '6' && after.ls['lantern-bank'] === '240' && after.ls['night-vine:save'].includes('garden'));
    step('the newer Kitchen save on the new host was kept', after.ls['kitchen-save'] === '{"day":9}' && newBefore.ls['kitchen-save'] === '{"day":9}');
    step('the setting holds', after.ls['kit:music'] === '0' && after.ls['lantern:set:river'] === 'classic');
    step('the lab browser id and channel tag are the same', after.ls['hf-lab-player'] === '0123456789abcdef0123456789abcdef' && after.ls['kit:src'] === 't1');
    step('the IndexedDB save arrived', after.dbs['small-works-saves-hf4']?.saves?.[0]?.turn === 12);
    step('with its index', await page.evaluate(() => new Promise(res => { const o = indexedDB.open('small-works-saves-hf4'); o.onsuccess = () => { const ok = [...o.result.transaction('saves').objectStore('saves').indexNames].includes('turn'); o.result.close(); res(ok); }; })));
    // The old page's own record of the tap may travel too (it was lost before 2026-12-16): the seeded one once, nothing twice.
    const movedIds = JSON.parse(after.ls['hf-lab-kit-queue']).map(item => item.r.id);
    step('the unsent lab record moved once', movedIds.filter(id => id === 'f'.repeat(32)).length === 1 && new Set(movedIds).size === movedIds.length);
    step('the tester link and the typed feedback name stayed behind', !('notes.k' in after.ls) && !('hf-lab-feedback-name:glance' in after.ls));
    const done = JSON.parse(after.ls['kit:move:done']);
    step('the move marked itself done and named what it kept', done.kept.includes('kitchen') && done.brought.includes('lantern'));
    step('nothing is left in the address bar', !/nonce=|[#&]c=|pull=|ack=/.test(page.url()));
    await at(page, `${OLD}/kit/move.js`);
    const oldAfter = await storage(page);
    step('the old address dropped the records it handed over and noted what it sent', !('hf-lab-kit-queue' in oldAfter.ls) && 'kit:move:sent' in oldAfter.ls && oldAfter.ls['lantern-night'] === '6');
    for (let visit = 1; visit <= 3; visit++) {
      await at(page, `${OLD}/kit/move.js`);
      await page.evaluate(visit => localStorage.setItem('hub:seen', JSON.stringify({ at: visit })), visit);
      await at(page, `${OLD}/move/#to=${encodeURIComponent('/kit/move.js')}`);
      await waitFor(page, NEW, '/kit/move.js', 5000);
      step('a visit without play skips the move and the choice', (await page.locator('.move-choices').count()) === 0);
    }
    // 2. A second carry-over changes nothing, even when it runs in full (the sent marker removed first). Read on a
    //    plain file, where no game script writes keys of its own.
    await at(page, `${OLD}/kit/move.js`);
    await page.evaluate(() => localStorage.removeItem('kit:move:sent'));
    await at(page, `${NEW}/kit/move.js`);
    const before2 = await storage(page);
    await at(page, `${OLD}/move/#to=${encodeURIComponent('/kit/move.js')}`);
    // Kitchen still differs, so the choice shows again; Continue keeps the save here.
    await page.getByRole('button', { name: 'Continue' }).click({ timeout: 30000 });
    await waitFor(page, NEW, '/kit/move.js');
    const again = await storage(page);
    const second = JSON.parse(again.ls['kit:move:done']);
    for (const s of [before2, again]) delete s.ls['kit:move:done'];
    if (JSON.stringify(again) !== JSON.stringify(before2)) console.log(Object.keys(again.ls).filter(k => again.ls[k] !== before2.ls[k]));
    step(`a second carry-over changes nothing (it brought ${second.brought.length} games, kept ${second.kept.length})`, JSON.stringify(again) === JSON.stringify(before2) && second.brought.length === 0);
    // 2b. The choice is still there on a later visit to /move/, and taking the old save swaps only that game.
    await at(page, `${NEW}/move/`);
    await page.locator('.move-choices button').first().waitFor({ timeout: 10000 });
    await page.locator('.move-choices button[data-slug="kitchen"]').click();
    await page.waitForURL(u => u.origin === NEW && u.pathname === '/move/' && !u.hash, { timeout: 30000 });
    await page.getByRole('button', { name: 'Bring my saves from the old address' }).waitFor({ timeout: 10000 });
    const swapped = await storage(page);
    step('a later visit to /move/ takes the old Kitchen save on request; the choice is then gone', swapped.ls['kitchen-save'] === '{"day":3}' && swapped.ls['lantern-night'] === '6' && (await page.locator('.move-choices').count()) === 0);
    await at(page, `${OLD}/kit/move.js`);
    await page.evaluate(() => localStorage.setItem('kitchen-save', '{"day":10}'));
    await at(page, `${OLD}/move/`);
    await page.locator('.move-choices button[data-slug="kitchen"]').waitFor();
    step('actual new progress at the old address brings back the choice and keeps the local copy', (await storage(page)).ls['kitchen-save'] === '{"day":3}');
    // 3. A lookalike origin and a crafted answer are refused.
    // A well-formed answer with a correct digest: only the nonce is wrong.
    const [crafted, craftedDigest] = await page.evaluate(async () => { const m = await import('/kit/move.js'); const t = await m.pack({ format: 'play-move/1', from: 'https://play.adamwhite.work', localStorage: { 'sling-save': '{"planted":1}' }, indexedDB: {} }); return [t, await m.digest(t)]; });
    // A move of this browser's own is waiting (its nonce in sessionStorage) when a crafted answer arrives.
    await at(page, `${NEW}/kit/move.js`);
    await page.evaluate(() => sessionStorage.setItem('kit:move:pull', JSON.stringify({ nonce: 'a'.repeat(32), to: '/', parts: [] })));
    await at(page, `${NEW}/move/#nonce=${'f'.repeat(32)}&i=0&n=1&d=${craftedDigest}&to=%2F&c=${crafted}`);
    await page.waitForTimeout(800);
    step('an answer without this page\'s nonce writes nothing', !(await storage(page)).ls['sling-save'] && page.url() === `${NEW}/move/`);
    // A broken answer to this browser's own request (bad digest) still lands on the page asked for, carrying nothing.
    await at(page, `${NEW}/kit/move.js`);
    await page.evaluate(() => sessionStorage.setItem('kit:move:pull', JSON.stringify({ nonce: 'a'.repeat(32), to: '/vine/?src=t9', parts: [] })));
    await at(page, `${NEW}/move/#nonce=${'a'.repeat(32)}&i=0&n=1&d=${'0'.repeat(64)}&to=%2Fvine%2F%3Fsrc%3Dt9&c=${crafted}`);
    await waitFor(page, NEW, '/vine/');
    step('a failed move still lands on the page asked for, query kept, nothing written', page.url() === `${NEW}/vine/?src=t9` && !(await storage(page)).ls['sling-save']);
    await at(page, `${EVIL}/move/#start=1&to=%2F`);
    await page.waitForTimeout(800);
    step('the move page does nothing on a lookalike host', new URL(page.url()).origin === EVIL);
    await at(page, `${OLD}/move/#pull=${'e'.repeat(32)}&i=0&to=${encodeURIComponent('//evil.example/x')}`);
    await page.waitForURL(u => u.origin === NEW, { timeout: 15000 });
    step('the old page answers only to the new host, and never to a crafted landing address', new URL(page.url()).origin === NEW && !(await storage(page)).ls['sling-save']);
    await ctx.close();

    // 3b. Handoff phase: an old invite link keeps its whole address when the player picks the old address's save on the way.
    {
      const [ctx, page] = await fresh('handoff');
      for (const [origin, day] of [[NEW, 3], [OLD, 10]]) {
        await at(page, `${origin}/kit/move.js`);
        await page.evaluate(day => localStorage.setItem('kitchen-save', JSON.stringify({ day })), day);
      }
      await at(page, `${OLD}/haul/?src=friend#invite=abc123`);
      await page.locator('.move-choices button[data-slug="kitchen"]').click({ timeout: 30000 });
      await page.waitForURL(u => u.origin === NEW && !u.hash.startsWith('#nonce') && u.hash !== '', { timeout: 30000 }).catch(() => {});
      step('an invite survives the choice of the old save', page.url() === `${NEW}/haul/?src=friend#invite=abc123`);
      await at(page, `${NEW}/kit/move.js`);
      step('that choice brought the old Kitchen save', (await storage(page)).ls['kitchen-save'] === '{"day":10}');
      await ctx.close();
    }
    // 4. Handoff phase, no tap: an old link lands on the new host with the saves, query kept.
    [ctx, page] = await fresh('handoff');
    await seedOld(page, { 'big-test-blob': Array.from({ length: 100000 }, () => Math.random().toString(36).slice(2)).join('') });
    const t0 = Date.now();
    await at(page, `${OLD}/lantern/?src=t1&labRunSource=agent`);
    await page.waitForURL(u => u.origin === NEW && u.pathname === '/lantern/', { timeout: 60000 });
    const auto = await storage(page);
    step(`automatic handoff lands on /lantern/?src=t1 with the saves (${Date.now() - t0} ms, a ${auto.ls['big-test-blob']?.length}-character save in parts)`,
      page.url() === `${NEW}/lantern/?src=t1&labRunSource=agent` && auto.ls['lantern-night'] === '6' && auto.ls['hf-lab-player'] === '0123456789abcdef0123456789abcdef' && auto.ls['big-test-blob']?.length > 1000000);
    // A later old link goes straight on: nothing new to carry.
    await at(page, `${OLD}/vine/?src=t2&labRunSource=agent`);
    await waitFor(page, NEW, '/vine/');
    step('a later old link lands directly with its query', page.url() === `${NEW}/vine/?src=t2&labRunSource=agent`);
    await ctx.close();

    // 4b. A page on the new host that leads back to the old one: the round trips end on a page that waits for a press,
    //     with or without saves to carry, and Continue still goes where the player was going.
    for (const played of [true, false]) {
      [ctx, page] = await fresh('handoff');
      if (played) await seedOld(page, {});
      let back = true, laps = 0;
      await ctx.route(`${NEW}/duel/**`, route => {
        if (!back) return route.fallback();
        laps++; return route.fulfill({ contentType: 'text/html', body: `<script>location.replace('${OLD}/duel/?src=t4')</script>` });
      });
      await page.goto(`${OLD}/duel/?src=t4`).catch(() => {}); // the next lap cuts this load short
      const stopped = await page.locator('#move-status', { hasText: 'kept starting again' }).waitFor({ timeout: 60000 }).then(() => true, () => false);
      await page.waitForTimeout(1500);
      step(`a loop stops after ${laps} laps${played ? '' : ' (nothing to carry)'}`, stopped && laps === 3 && page.url() === `${NEW}/move/`);
      back = false;
      if (stopped) await page.getByRole('button', { name: 'Continue' }).click();
      await waitFor(page, NEW, '/duel/').catch(() => {});
      step('Continue goes on to the page asked for', page.url() === `${NEW}/duel/?src=t4`);
      await ctx.close();
    }
    // 5. A browser that never played at the old address goes straight on, and nothing is written.
    [ctx, page] = await fresh('handoff');
    await at(page, `${OLD}/small/?src=t3`);
    await waitFor(page, NEW, '/small/');
    step('an empty old browser lands directly, query kept, nothing written', page.url() === `${NEW}/small/?src=t3` && !('kit:move:done' in (await storage(page)).ls));
    await ctx.close();
    await largeSaves(fresh, step);
    await binarySave(fresh, step, name !== 'webkit');
    }
    // 6. A returning player whose old page is controlled by a game's service worker still reaches the handoff, and the
    //    old address's service workers are removed. Playwright routes a service worker's own requests in Chromium only.
    if (name === 'chromium' || process.env.SW_ONLY) {
      const clock = { phase: 'notice' };
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'allow' });
      await serve(ctx, clock); const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
      await seedOld(page);
      await at(page, `${OLD}/glance/`);
      await page.evaluate(() => Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 10000))]));
      await page.reload();
      step('the old Glance page is controlled by its service worker', await page.evaluate(() => !!navigator.serviceWorker.controller));
      clock.phase = 'handoff';
      await at(page, `${OLD}/glance/?src=sw`);
      await page.waitForURL(u => u.origin === NEW && u.pathname === '/glance/', { timeout: 30000 });
      const moved = await storage(page);
      await at(page, `${OLD}/kit/move.js`);
      const left = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
      step(`a controlled old page still goes through the handoff (query kept, saves moved) and its service worker is removed (${left} left)`,
        page.url() && moved.ls['lantern-night'] === '6' && left === 0);
      await ctx.close();
    }
    step('no page errors', errors.length === 0 || (console.log(errors), false));
  } finally {
    for (const line of results) console.log(line);
    await browser.close();
  }
}

// --first-visit: every page loaded once in a new browser on the second host. A game key it writes must be in FRESH (not a
// save) or FIRST_VISIT_SAVES (known, counted as a save); any other key would silently count as a save and block a move.
async function firstVisit(name, browserType) {
  const { FIRST_VISIT_SAVES, fresh, groupOf } = await import('../move.js');
  const { readdirSync, existsSync } = await import('node:fs');
  const dir = d => readdirSync(join(root, 'experiments', d), { withFileTypes: true }).filter(e => e.isDirectory() && existsSync(join(root, 'experiments', d, e.name, 'index.html'))).map(e => `/${d ? d + '/' : ''}${e.name}/`);
  const pages = ['/', ...dir(''), ...dir('small')].filter(p => !['/kit/', '/about/', '/experiments/', '/all/'].includes(p));
  const browser = await browserType.launch(), unknown = [];
  for (const path of pages) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await serve(ctx, 'notice');
    const page = await ctx.newPage();
    try { await page.goto(`${NEW}${path}?labRunSource=agent`, { waitUntil: 'load', timeout: 20000 }); await page.waitForTimeout(2500); } catch { /* read what was written */ }
    const entries = await page.evaluate(() => Object.entries(localStorage)).catch(() => []);
    for (const [key, value] of entries) { const g = groupOf(key); if (g && g !== 'site' && g !== 'lab' && !fresh(g, key, value) && !(FIRST_VISIT_SAVES[g] ?? []).includes(key)) unknown.push(`${path} ${key}`); }
    await ctx.close();
  }
  await browser.close();
  console.log(`${unknown.length ? 'FAIL' : 'ok  '} ${name}: ${pages.length} pages, first-visit game keys outside FRESH and FIRST_VISIT_SAVES: ${unknown.join(', ') || 'none'}`);
  assert.deepEqual(unknown, []);
}

const only = process.argv.slice(2).find(a => !a.startsWith('--')) ?? process.env.MOVE_BROWSER;
if (only && !['webkit', 'chromium'].includes(only)) throw new Error('MOVE_BROWSER must be webkit or chromium');
if (process.argv.includes('--first-visit')) {
  for (const [name, dir] of [['webkit', process.env.PW_WEBKIT ?? process.env.PLAYWRIGHT], ['chromium', process.env.PW_CHROMIUM ?? process.env.PLAYWRIGHT]])
    if (!only || only === name) await firstVisit(name, require(dir ?? 'playwright')[name]);
  process.exit(0);
}
const load = dir => require(dir);
const sets = [['webkit', process.env.PW_WEBKIT ?? process.env.PLAYWRIGHT], ['chromium', process.env.PW_CHROMIUM ?? process.env.PLAYWRIGHT]];
for (const [name, dir] of sets) if (!only || only === name) await run(name, load(dir ?? 'playwright')[name]);
