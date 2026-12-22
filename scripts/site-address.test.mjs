// The story games ask a hidden page on human.adamwhite.work for shared history before a new game. Both ends name the
// site's address exactly. On 2026-12-15 neither shipped end did, and New game failed in four games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const SITE = 'https://pocketpicnic.party';

test('the shared-history page may be framed by the site, by exact address', () => {
  const headers = read('lab/apps/site/public/_headers');
  const rule = headers.slice(headers.indexOf('/lab/identity/*')).match(/frame-ancestors ([^;]*)/)[1].split(' ');
  assert.ok(rule.includes(SITE));
  assert.ok(rule.every((host) => host === SITE || /^https:\/\/(\*\.)?adamwhite\.work$/.test(host)), rule.join(' '));
});

test('every story game pins a released lab client that knows the site, with no patch', () => {
  // Client 0.5.20 carries what the pnpm patch on 0.5.19 used to add; the patch is gone.
  assert.doesNotMatch(read('pnpm-workspace.yaml'), /lab-client/);
  assert.equal(existsSync(new URL('../patches/@adam0white__lab-client.patch', import.meta.url)), false);
  const slugs = JSON.parse(read('games.json')).games.map((game) => game.slug);
  const pinned = slugs.map((slug) => [slug, JSON.parse(read(`games/${slug}/package.json`)).dependencies?.['@adam0white/lab-client']]).filter(([, pin]) => pin);
  assert.ok(pinned.length >= 6);
  for (const [slug, pin] of pinned) {
    const version = /\/lab-client-v(\d+)\.(\d+)\.(\d+)\/adam0white-lab-client-\1\.\2\.\3\.tgz$/.exec(pin);
    assert.ok(version, `${slug}: ${pin}`);
    const [major, minor, patch] = version.slice(1).map(Number);
    assert.ok(major > 0 || minor > 5 || (minor === 5 && patch >= 20), `${slug} pins a client older than 0.5.20`);
  }
  // The release is built from this source: identity, build label and shared history name the site.
  assert.match(read('lab/packages/lab-client/src/identity.ts'), /location\.origin === 'https:\/\/pocketpicnic\.party'/);
  assert.match(read('lab/packages/lab-client/src/index.ts'), /hostname === 'pocketpicnic\.party'/);
  assert.match(read('lab/packages/lab-client/src/persona.ts'), /SECOND_HOST_ORIGIN = 'https:\/\/pocketpicnic\.party'/);
  // It limits how often a game's autosave is uploaded (games#950).
  assert.match(read('lab/packages/lab-client/src/index.ts'), /SAVE_INTERVAL_MS = 60_000/);
  // And marks a browser that has signed in to the notes page (a tester, not a new player).
  assert.ok(read('lab/packages/lab-client/src/linked.ts').includes('...(knownVisitor() ? { known: true } : {}),'));
});
