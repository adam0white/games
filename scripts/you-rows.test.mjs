// The /you/ list (experiments/you/rows.js, 2026-12-10): every game by its real name, one line each; settings, saves of
// retired pages and anything without a known name fold into one row. Written before the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameNames, rowsOf, labelsOf, shortWhen, OTHER } from '../experiments/you/rows.js';
import { SMALL } from '../experiments/small/catalog.js';
import { MAIN } from '../experiments/experiments/catalog.js';
import { SLUGS, ALIASES } from '../experiments/kit/move.js';

const games = JSON.parse(readFileSync(new URL('../experiments/kit/games.json', import.meta.url), 'utf8')).games;
const lists = { games, small: SMALL, main: MAIN };

test('names come from the three lists, in the page language where a game has its own Turkish title', () => {
  const en = gameNames(lists, 'en'), tr = gameNames(lists, 'tr');
  for (const [slug, name] of [['night-bells', 'Night Bells'], ['pitch', 'Paper Pitch'], ['ring', 'Firefly Ring'], ['thankful', 'Thankful Garden'], ['wild-pour', 'Pour'],
    ['wild2-face-shift', 'Face Shift'], ['night-channels', 'Night Channels'], ['lantern', 'Lantern'], ['haul', 'Haul'], ['ant-promotion', 'Ant Promotion']]) assert.equal(en[slug], name, slug);
  assert.equal(tr['night-bells'], 'Gece Çanları');
  assert.equal(tr.lantern, 'Fener');
  assert.equal(tr['wild-pour'], 'Pour', 'a game with no Turkish title keeps its own');
});

test('every game group move.js can make that is a page on this site has a name', () => {
  const names = gameNames(lists, 'en');
  // The registered games (games/<slug>, served under their own paths) have no name in these three lists, so their groups
  // fold into the other row; today is a page, not a game.
  const story = ['child', 'commonstead', 'days', 'glance', 'goodhands', 'hearsay', 'island', 'lefthand', 'murmur', 'neighbours', 'pass', 'rope', 'smallworks', 'smoke', 'stairwell', 'valley', 'warren', 'watch', 'word'];
  const groups = new Set([...SLUGS.filter(s => !Object.keys(ALIASES).includes(s)), ...Object.values(ALIASES)]);
  const missing = [...groups].filter(s => !names[s] && !story.includes(s) && s !== 'today');
  assert.deepEqual(missing, []);
});

test('rows: named games one each, sorted by name; settings, misc, databases and unknown slugs fold into one row with the latest time', () => {
  const names = gameNames(lists, 'en');
  const groups = { 'night-bells': { t: 5 }, pitch: { t: 9 }, lantern: { t: 2 }, site: { t: 7 }, 'misc-hf-c': { t: 1 }, 'misc-boat': { t: 11 }, 'db-x': { t: null }, glance: { t: 3 }, 'misc-ant-draft': { t: 4 } };
  const { rows, other } = rowsOf(groups, names, 'en');
  assert.deepEqual(rows.map(r => [r.slug, r.name, r.t]), [['lantern', 'Lantern', 2], ['night-bells', 'Night Bells', 5], ['pitch', 'Paper Pitch', 9]]);
  assert.deepEqual(other.slugs.sort(), ['db-x', 'glance', 'misc-ant-draft', 'misc-boat', 'misc-hf-c', 'site']);
  assert.equal(other.t, 11);
  assert.equal(other.slug, OTHER);
  // Nothing to fold: no row.
  assert.equal(rowsOf({ lantern: { t: 1 } }, names, 'en').other, null);
  // None of the folded groups synced yet: the row has no time.
  assert.equal(rowsOf({ site: {} }, names, 'en').other.t, null);
});

test('the lines name each game once, folded groups as one "other"', () => {
  const names = gameNames(lists, 'en');
  assert.deepEqual(labelsOf(['pitch', 'misc-boat', 'site', 'db-x', 'lantern'], names, 'Other saved data'), ['Paper Pitch', 'Other saved data', 'Lantern']);
  assert.deepEqual(labelsOf([], names, 'Other saved data'), []);
});

test('the time: month, day and time; the year only when it is not this year', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  const opts = { timeZone: 'UTC' };
  assert.equal(shortWhen(Date.parse('2026-12-10T01:49:00Z'), 'en-US', now, opts), 'Dec 10, 1:49 AM');
  assert.equal(shortWhen(Date.parse('2025-12-31T23:05:00Z'), 'en-US', now, opts), 'Dec 31, 2025, 11:05 PM');
  assert.match(shortWhen(Date.parse('2026-12-10T01:49:00Z'), 'tr', now, opts), /^10 Ara 01:49$/);
});
