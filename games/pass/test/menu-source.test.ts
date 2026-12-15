/** What the menu offers an ordinary player, read from the page's own source. The browser tests press the buttons. */
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const ui = new URL('../src/ui/', import.meta.url);
const app = readFileSync(new URL('app.ts', ui), 'utf8');
const all = readdirSync(ui)
  .filter((name) => name.endsWith('.ts'))
  .map((name) => readFileSync(new URL(name, ui), 'utf8'))
  .join('\n');

it('has no Debug item, and sends All games to the story games page', () => {
  expect(all).not.toMatch(/\bdebug\b/iu);
  expect(app).toContain('Help and version');
  const links = [...all.matchAll(/href="([^"]+)"[^>]*>All games</gu)].map((match) => match[1]);
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) expect(link).toBe('https://pocketpicnic.party/?who=story');
});

it('shows the replay check, the seed and the engine only to an address with ?lab=1', () => {
  expect(app).toMatch(
    /const labTools = \(\) => new URLSearchParams\(window\.location\.search\)\.get\('lab'\) === '1'/u,
  );
  const lines = app.split('\n').filter((line) => /Verify replay|Engine \$\{|Seed \$\{/u.test(line));
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) expect(line.trim()).toMatch(/^\$\{labTools\(\) \? /u);
});
