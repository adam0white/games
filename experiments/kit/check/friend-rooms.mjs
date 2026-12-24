// The friends' games when no live connection gets through: PLAYWRIGHT=<dir with playwright> node experiments/kit/check/friend-rooms.mjs
// The player who set the table sees its code and link at once; a guest is asked first; the reason and a way on follow;
// a reload keeps the role; one name goes through the games. Local files only. two-up.mjs covers rooms that do connect.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname === '/kit/build.json') return res.end('{}');
  let file = normalize(join(root, decodeURIComponent(pathname))); if (pathname.endsWith('/')) file = join(file, 'index.html');
  try { if (!file.startsWith(root)) throw 0; const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end('{}'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ? join(resolve(process.env.PLAYWRIGHT), 'playwright') : 'playwright');
const browser = await chromium.launch({ args: process.env.CHROME_ARGS?.split(' ') ?? [] });
// host: what only the setter sees. guest: what a guest presses to join. way: the ways on once the room is out of reach.
const GAMES = {
  duel: { path: '/duel/', host: /Your code/, guest: '#fJoinGo', way: /Play the bot[^]*Try again/ },
  pitch: { path: '/small/pitch/', host: /Share link/, guest: '#joinForm button', way: /Try again[^]*Play the bot/ },
  pair: { path: '/pair/', host: /That did not work/, guest: '#joinGo', way: /Try again/ },
};
let failed = 0;
async function check(what, run) {
  const context = await browser.newContext({ viewport: { width: 390, height: 780 } }), page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route(url => url.origin !== base, route => route.abort());
  try { await run(page, context); assert.deepEqual(errors, []); console.log('ok', what); }
  catch (e) { failed++; console.log('FAIL', what, String(e.stack).split('\n').slice(0, 4).join(' | '), errors); } finally { await context.close(); }
}
const text = page => page.locator('body').innerText();
const until = async (page, re, ms = 20000) => { const end = Date.now() + ms; let last = ''; while (Date.now() < end) { if (re.test(last = await text(page))) return last; await page.waitForTimeout(250); } assert.match(last.replace(/\s+/g, ' '), re); };
for (const [game, g] of Object.entries(GAMES)) {
  await check(`${game}: the setter is seated at once, hears why nobody can come, and stays the setter after a reload`, async page => {
    await page.goto(`${base}${g.path}?room=CPZT&host=1&labRunSource=agent&lang=en`);
    await until(page, g.host);
    assert.equal(new URL(page.url()).searchParams.get('host'), null, 'a copied address is a guest’s');
    await until(page, /live connection does not/); assert.match(await text(page), g.way);
    await page.reload(); await until(page, /live connection does not/); assert.equal(await page.locator(g.guest).isVisible() && game !== 'duel', false, 'not asked to join its own table'); // the duel's card always has a box for a friend's code
    if (game === 'duel') await until(page, g.host);
  });
  await check(`${game}: a guest is asked before joining`, async page => {
    await page.goto(`${base}${g.path}?room=CPZT&labRunSource=agent&lang=en`);
    await page.locator(g.guest).waitFor({ state: 'visible' }); await page.waitForTimeout(500);
    assert.doesNotMatch(await text(page), g.host);
  });
}
await check('duel: a second table does not make the setter of the first a guest there', async page => {
  for (const at of ['CPZT&host=1', 'DRZT&host=1', 'CPZT']) { await page.goto(`${base}/duel/?room=${at}&labRunSource=agent&lang=en`); await page.locator('#fHost').waitFor({ state: 'visible', timeout: 8000 }); }
  assert.equal(await page.textContent('#fCode'), 'CPZT');
});
await check('one name: typed in Paper Pitch, it is there in Know Each Other; half a name is not', async page => {
  const names = () => page.evaluate(() => localStorage.getItem('kit:name'));
  await page.goto(`${base}/small/pitch/?room=CPZT&labRunSource=agent&lang=en`);
  await page.locator('#friendName').pressSequentially('Ay'); assert.equal(await names(), null, 'still typing');
  await page.locator('#friendName').pressSequentially('la'); await page.locator('#friendName').blur(); assert.equal(await names(), 'Ayla');
  const pair = async () => { await page.goto(`${base}/pair/?labRunSource=agent&lang=en`); await page.locator('#moreButton').click(); await page.locator('#name0').waitFor(); return page.inputValue('#name0'); };
  assert.equal(await pair(), 'Ayla');
  await page.locator('#name0').fill('Mira'); await page.locator('#name0').blur(); assert.equal(await names(), 'Mira'); // Know Each Other now has its own
  await page.locator('#name1').fill('Zed '); await page.locator('#name1').blur(); assert.equal(await names(), 'Mira', 'the second player is not this phone’s name');
  const pitch = async () => { await page.goto(`${base}/small/pitch/?room=CPZT&labRunSource=agent&lang=en`); await page.locator('#friendName').waitFor(); return page.inputValue('#friendName'); };
  const type = async name => { await page.locator('#friendName').fill(name); await page.locator('#friendName').press('Enter'); };
  assert.equal(await pitch(), 'Mira'); await type('Zed'); assert.equal(await pair(), 'Mira', 'the second player typed in Paper Pitch');
  await pitch(); await type('Nora'); assert.equal(await pair(), 'Nora', 'the name typed last wins over a stored one');
  await page.evaluate(() => localStorage.setItem('kit:name', 'board_1')); assert.equal(await pair(), 'Mira', 'a board name does not');
  await pitch(); await type('Nora'); await pitch(); await type(''); assert.equal(await pitch(), '', 'a cleared name stays cleared');
});
await browser.close(); server.close(); process.exitCode = failed ? 1 : 0;
