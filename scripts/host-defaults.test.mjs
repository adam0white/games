import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

// These entrypoints would deploy or start a browser if imported. Check the URL used by each call site.
test('the deployment release check uses the Picnic URL directly', () => {
  const script = read('./deploy.mjs');
  assert.ok(script.includes('const url = `https://pocketpicnic.party/${game.slug}/release.json`;'));
  assert.match(script, /fetch\(url, \{ cache: 'no-store', redirect: 'manual' \}\)/);
});

test('preview capture defaults to Picnic and accepts a SITE override', () => {
  const script = read('../experiments/all/capture.mjs');
  assert.ok(script.includes("const SITE = process.env.SITE || 'https://pocketpicnic.party';"));
  assert.ok(script.includes('page.goto(`${SITE}/${slug}/?labRunSource=agent&lang=en`'));
});

test('the notes CLI prints the Picnic link by default and honors an origin override', () => {
  const cli = fileURLToPath(new URL('../workers/feedback/notes.mjs', import.meta.url));
  // Supply inert values so the link command has no reason to read the keychain.
  const env = { GAMES_FEEDBACK_STAFF_TOKEN: 'test', GAMES_FEEDBACK_ACCESS_ID: 'test', GAMES_FEEDBACK_ACCESS_SECRET: 'test' };
  const link = extra => execFileSync(process.execPath, [cli, 'link'], { encoding: 'utf8', env: { ...env, ...extra } }).split(' ')[0];
  assert.equal(link(), 'https://pocketpicnic.party/notes/');
  assert.equal(link({ GAMES_FEEDBACK_ORIGIN: 'https://notes.example.test' }), 'https://notes.example.test/notes/');
});
