// The story games ask a hidden page on human.adamwhite.work for shared history before a new game. Both ends name the
// site's address exactly. On 2026-12-15 neither shipped end did, and New game failed in four games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const SITE = 'https://pocketpicnic.party';

test('the shared-history page may be framed by the site, by exact address', () => {
  const headers = read('lab/apps/site/public/_headers');
  const rule = headers.slice(headers.indexOf('/lab/identity/*')).match(/frame-ancestors ([^;]*)/)[1].split(' ');
  assert.ok(rule.includes(SITE));
  // Every other parent is one named game host: no wildcard and no bare domain (lab-lwa).
  assert.ok(rule.every((host) => host === SITE || /^https:\/\/[a-z0-9-]+\.adamwhite\.work$/.test(host)), rule.join(' '));
});

test('every story game uses the one patched lab client, which knows the site', () => {
  assert.match(read('pnpm-workspace.yaml'), /'@adam0white\/lab-client': patches\/@adam0white__lab-client\.patch/);
  const added = read('patches/@adam0white__lab-client.patch').split('\n').filter((line) => /^\+[^+]/.test(line));
  assert.equal(added.filter((line) => line.includes('pocketpicnic.party')).length, 3, 'identity, build label and shared history');
  // The patch also limits how often a game's autosave is uploaded (games#950); the source has the same change.
  assert.ok(added.some((line) => line.includes('SAVE_INTERVAL_MS = 60_000')));
  assert.match(read('lab/packages/lab-client/src/index.ts'), /SAVE_INTERVAL_MS = 60_000/);
  // And marks a browser that has signed in to the notes page (a tester, not a new player), as the source does.
  const mark = '...(knownVisitor() ? { known: true } : {}),';
  assert.ok(added.some((line) => line.includes(mark)));
  assert.ok(read('lab/packages/lab-client/src/linked.ts').includes(mark));
});
