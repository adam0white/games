/** What each game's own test asks of the title page in its index.html. No clock: CI machines are too uneven. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Output {
  type: 'chunk' | 'asset';
  fileName: string;
  code?: string;
  source?: string | Uint8Array;
  imports?: string[];
}
/** The whole first script, with what it imports. The games themselves are over a million characters. */
const FIRST_SCRIPT = 12_000;

/** The built page must be able to show its words alone, and its first script must not be the game. */
export function checkBuiltPage(outputs: Output[], words: string[]): void {
  const file = (name: string) => outputs.find((output) => output.fileName === name);
  const html = String(file('index.html')?.source ?? '');
  const [head = '', body = ''] = html.split('<body>');
  for (const line of words) assert.ok(body.includes(line), `index.html does not say “${line}”`);
  assert.match(body, /<button[^>]*data-first-start="[^"]+"[^>]*disabled[^>]*>Loading…<\/button>/);
  assert.match(head, /<style>[^<]{5000}/, 'the stylesheet is not in the page');
  assert.match(body, /<a data-first-late href="">/, 'nothing helps a player whose first script is lost');
  for (const [link] of head.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g))
    assert.match(link, /media="print"/, `the words wait for ${link}`);

  // Two pages in one build name their shared script in a tag of its own.
  const scripts = new Set(
    [...html.matchAll(/<script type="module"[^>]*src="[^"]*(assets\/[^"]+)"/g)].map((tag) => tag[1] ?? ''),
  );
  assert.ok(scripts.size, 'the page starts no script');
  let size = 0;
  let code = '';
  for (const name of scripts) {
    const script = file(name);
    assert.ok(script?.code, `${name} is not in the build`);
    size += script.code.length;
    code += script.code;
    for (const next of script.imports ?? []) scripts.add(next);
  }
  assert.ok(size < FIRST_SCRIPT, `the first script is ${size} characters`);
  assert.ok(
    code.includes('[data-first-late]'),
    'the first script leaves the link for a lost one on the page',
  );
  const early = /<link rel="modulepreload"[^>]*href="[^"]*(assets\/[^"]+)"/.exec(head)?.[1] ?? '';
  assert.ok(
    file(early),
    'the page does not name the game’s script, so it would be asked for a round trip later',
  );
}

const plain = (text: string) =>
  text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{' '\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Every line of the static title must still be one the game draws, so a change of words cannot leave the old ones
 * here. `computed` holds the lines the game puts together from its rules; the caller checks those itself.
 */
export function checkSameWords(page: string, sources: string, computed: string[] = []): void {
  const body =
    readFileSync(page, 'utf8')
      .split('<body>')[1]
      ?.replace(/<!--[\s\S]*?-->/g, '') ?? '';
  const files = readdirSync(sources, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name) && !name.includes('.test.'))
    .map((name) => plain(readFileSync(join(sources, name), 'utf8')));
  const starts = [...body.matchAll(/data-first-start="([^"]+)"/g)].map((found) => found[1] ?? '');
  const lines = [...body.matchAll(/>([^<>]+)</g)].map((found) => plain(found[1] ?? ''));
  for (const line of [...starts, ...lines]) {
    if (
      line.length < 2 ||
      line === 'Loading…' ||
      line === 'We record and link play across games on this device; switch Recording off in the menu.'
    )
      continue;
    if (computed.some((known) => known.includes(line))) continue;
    assert.ok(
      files.some((text) => text.includes(line)),
      `the game no longer says “${line}”`,
    );
  }
}
