import { fileURLToPath } from 'node:url';
// Every page that records through kit/lab.js sends under a slug the lab accepts. The lab
// (lab/apps/site/src/lab/games.ts, LAB_PROTOTYPES) answers 400 "bad game" for any other slug, and that play is lost.
// Order: register the slug there, deploy the lab (npm run deploy in lab/), then ship the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { acceptedSlugs, checkLiveLab, senders, SLUG_SOURCE } from './lab-slugs.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// The lab's accepted slugs live in this repository since 2026-12-15 (lab/), so the check needs no network.
const SOURCE = join(ROOT, SLUG_SOURCE);

test('the slug finder reads the list and the pages', () => {
  const accepted = acceptedSlugs("export const LAB_PROTOTYPES: readonly string[] = [\n  'lantern',\n  // 'old' comment\n  'cinderhill-battle',\n];");
  assert.deepEqual([...accepted], ['lantern', 'cinderhill-battle']);
  const found = senders(ROOT);
  assert.ok(found.some(s => s.slug === 'lantern'), 'finds lantern');
  assert.ok(found.length >= 20, `finds the recording pages (${found.length})`);
});

test('every slug a page sends under is accepted by the lab', () => {
  const source = readFileSync(SOURCE, 'utf8');
  const accepted = acceptedSlugs(source);
  const missing = senders(ROOT).filter(s => !accepted.has(s.slug));
  assert.deepEqual(missing, [], 'add these slugs to LAB_PROTOTYPES in human-framework apps/site/src/lab/games.ts and deploy it first');
});

test('pages wait until the live lab accepts every game they record', async () => {
  const commit = 'a'.repeat(40), source = readFileSync(SOURCE, 'utf8'), lines = [];
  const get = async () => ({ ok: true, json: async () => ({ commit }) });
  const check = (list, over = {}) => checkLiveLab({ root: ROOT, get, log: l => lines.push(l), run: (cmd, args) => { assert.deepEqual([cmd, ...args], ['git', 'show', `${commit}:${SLUG_SOURCE}`]); return list; }, ...over });
  assert.equal(await check(source), commit);
  // The list as it was live on 2026-12-23.
  await assert.rejects(check(source.replace(/^.*'threecrowns'.*\n/m, '')), /does not accept records of: threecrowns\. Deploy the lab first/);
  // A lab that is down says nothing about the names: the pages still go, with a warning.
  assert.equal(await check(source, { get: async () => ({ ok: false, status: 503 }) }), null);
  assert.match(lines.at(-1), /^::warning::.*http 503/);
  assert.equal(await check('no list here'), null);
  assert.match(lines.at(-1), /^::warning::.*LAB_PROTOTYPES not found/);
});
