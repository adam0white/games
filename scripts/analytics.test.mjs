import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

test('production entries leave analytics injection to the configured zone', () => {
  const registry = JSON.parse(readFileSync('games.json', 'utf8'));
  for (const game of registry.games) {
    for (const entry of ['index.html', 'file/index.html']) {
      const path = `games/${game.slug}/${entry}`;
      if (!existsSync(path)) continue;
      assert.doesNotMatch(readFileSync(path, 'utf8'), /<script\b[^>]*\bsrc\s*=\s*["']?https:\/\/static\.cloudflareinsights\.com\//i, `${path}: a manual beacon duplicates zone injection`);
    }
    const headers = readFileSync(`games/${game.slug}/public/_headers`, 'utf8');
    assert.match(headers, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/);
    assert.match(headers, /connect-src[^;]*'self'/);
    assert.match(headers, /connect-src[^;]*https:\/\/cloudflareinsights\.com/);
  }
});

test('experiment pages with a content policy still allow the zone-injected analytics beacon', async () => {
  const { readdirSync } = await import('node:fs');
  let seen = 0;
  for (const dir of readdirSync('experiments', { withFileTypes: true })) {
    const path = `experiments/${dir.name}/_headers`;
    if (!dir.isDirectory() || !existsSync(path)) continue;
    const headers = readFileSync(path, 'utf8');
    if (!/script-src/.test(headers)) continue;
    seen++;
    for (const line of headers.split('\n').filter(l => /Content-Security-Policy:/i.test(l))) {
      assert.match(line, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/, `${path}: script-src blocks the analytics beacon`);
      assert.match(line, /connect-src[^;]*https:\/\/cloudflareinsights\.com/, `${path}: connect-src blocks the analytics beacon`);
    }
  }
  assert.ok(seen > 0, 'no experiment content policy found');
});
