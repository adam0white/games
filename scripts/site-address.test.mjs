// The story games ask a hidden page on human.adamwhite.work for shared history before a new game. Both ends name the
// site's address exactly. On 2026-12-15 neither shipped end did, and New game failed in four games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateGame } from './game.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const SITE = 'https://pocketpicnic.party';

test('the shared-history page may be framed by the site, by exact address', () => {
  const headers = read('lab/apps/site/public/_headers');
  const rule = headers.slice(headers.indexOf('/lab/identity/*')).match(/frame-ancestors ([^;]*)/)[1].split(' ');
  assert.ok(rule.includes(SITE));
  // Every other parent is one named game host: no wildcard and no bare domain (lab-lwa).
  assert.ok(rule.every((host) => host === SITE || /^https:\/\/[a-z0-9-]+\.adamwhite\.work$/.test(host)), rule.join(' '));
});

const registry = JSON.parse(read('games.json'));
for (const game of registry.games.filter(game => game.kind !== 'recorded-viewer')) {
  test(`${game.slug} installs the site-aware client and shows the kit notice from first paint`, async () => {
    const base = `games/${game.slug}/node_modules/@adam0white`;
    const dist = `${base}/lab-client/dist`;
    assert.equal(validateGame(game, registry), '0.5.20');
    assert.equal(JSON.parse(read(`${base}/lab-kit/package.json`)).version, '0.5.37');
    const { TELEMETRY_NOTICE } = await import(`../${base}/lab-kit/dist/telemetry.js`);
    assert.ok(read(`games/${game.slug}/index.html`).includes(`>${TELEMETRY_NOTICE}</p>`));

    const { isSiteHost, SAVE_INTERVAL_MS } = await import(`../${dist}/index.js`);
    const { PERSONA_ORIGINS } = await import(`../${dist}/persona.js`);
    const client = read(`${dist}/index.js`);
    assert.ok(read(`${dist}/identity.js`).includes(`location.origin === '${SITE}'`));
    assert.ok(PERSONA_ORIGINS.has(SITE));
    assert.ok(isSiteHost(new URL(SITE).hostname));
    assert.ok(!isSiteHost('other.pocketpicnic.party'));
    assert.ok(client.includes('fetch(isSiteHost(globalThis.location?.hostname)'));

    assert.equal(SAVE_INTERVAL_MS, 60_000);
    assert.match(client, /saveTimer = setTimeout\([\s\S]*?}, SAVE_INTERVAL_MS\)/);
    const linked = read(`${dist}/linked.js`);
    assert.ok(linked.includes("!!globalThis.localStorage?.getItem('notes.k')"));
    assert.ok(linked.includes('...(knownVisitor() ? { known: true } : {})'));
  });
}
