// Share pictures name the site's new address (bead lab-ad73: the site moved from play.adamwhite.work to
// pocketpicnic.party). This test fails when a share picture or the text drawn on one still names the old host.
//
// - The small games' "Three tonight" picture (experiments/small/main.js) draws WORDS.<lang>.pictureUrl.
// - The link-preview pictures (share.jpg, made by experiments/all/share.mjs) have the address baked into the JPG, and CI
//   cannot read text in a JPG. So the test keeps the sha256 of every picture that printed the old host and fails when a
//   file still has one of those bytes. Regenerate with share.mjs (names only, see its header).
// - Haul and Crumbwar are the exception: the games-crumbwar Worker is routed on the old host only, and the new host
//   sends /haul/ and /crumbwar/ there with a 302 (docs/infrastructure.md, "Second host"). Their pictures name the address
//   where the game works. When workers/crumbwar/wrangler.jsonc gains a route on the new host, this test fails until the
//   two pictures are regenerated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { WORDS } from '../experiments/small/words.js';

const repo = new URL('../', import.meta.url);
const OLD = /adamwhite\.work/i, NEW = 'pocketpicnic.party';
const sha = path => createHash('sha256').update(readFileSync(new URL(path, repo))).digest('hex');

// The pictures as they were on 2026-12-09, each printing PLAY.ADAMWHITE.WORK.
const OLD_PICTURES = {
  'experiments/ant-promotion/share.jpg': 'f8ac6a28aec9e4a99b79592df69fa23e60c568fa2c40e02456725cc3f9c7ca83',
  'experiments/kitchen/share.jpg': '3164859bda5d8cbcd3f301b19a0b3e939d1f5fa5876cabf8e61f4b5197b0ed08',
  'experiments/cinderhill/share.jpg': '1be2c12da18d21fecb747133e014f96e24ad566bb7a3e6654bb49d7cd0289fac',
  'experiments/exile/share.jpg': '89ced8e21ec07d970a9e7831e65767f8f839a7642e146bba0dd6c9e0692052c6',
  'experiments/defence/share.jpg': '55fd7529b693fa55c6d1bba99e34b42fcccfc64f2b73c14bdd7ce476ba0a699d',
  'experiments/intern/share.jpg': 'c55ad48accc65cc8a2a2507e86d3b3d557c579b1ed8610b169ab4f2eb0a450e1',
  'experiments/small/share.jpg': 'eb3fdec4da26d01bb0c1d90f17955eeb700ef786532dd0b69c94d80a98eda4e1',
};
// Haul and Crumbwar keep the old host while their Worker answers only there.
const WORKER_PICTURES = {
  'workers/crumbwar/public/haul/share.jpg': '3af134759fb0d9e77842253f44ee004efc133071223dbf8ecac024681b9d65a8',
  'workers/crumbwar/public/crumbwar/share.jpg': 'e43546711e6bd5c59018c9088a7cecbe414d072e42b383f28dd36900691dd82a',
};

test('the small games\' share picture prints the new address in every language', () => {
  for (const [lang, words] of Object.entries(WORDS)) {
    assert.doesNotMatch(words.pictureUrl, OLD, `${lang} pictureUrl`);
    assert.ok(words.pictureUrl.startsWith(`${NEW}/`), `${lang} pictureUrl names ${NEW}`);
  }
});

test('the link-preview generator prints the new address', () => {
  assert.match(readFileSync(new URL('experiments/all/share.mjs', repo), 'utf8'), /const SITE = 'pocketpicnic\.party';/);
});

test('no link-preview picture is one that printed the old address', () => {
  const stale = Object.entries(OLD_PICTURES).filter(([path, old]) => sha(path) === old).map(([path]) => path);
  assert.deepEqual(stale, [], 'regenerate these with experiments/all/share.mjs');
});

test('Haul and Crumbwar pictures move with their Worker', () => {
  const routes = readFileSync(new URL('workers/crumbwar/wrangler.jsonc', repo), 'utf8');
  if (!routes.includes(NEW)) return; // routed on the old host only: their pictures name the address where they work
  const stale = Object.entries(WORKER_PICTURES).filter(([path, old]) => sha(path) === old).map(([path]) => path);
  assert.deepEqual(stale, [], 'games-crumbwar is routed on the new host: regenerate these with experiments/all/share.mjs haul crumbwar');
});
