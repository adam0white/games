// The line on a daily's result card (experiments/kit/tomorrow.js): the time to the next daily in each zone, in English
// and Turkish, and the games that draw it, each with its own zone from DAILIES.
// The local-zone cases run in Chicago, whose clocks change on 2026-03-08 and 2026-11-01 (node --test runs each file alone).
process.env.TZ = 'America/Chicago';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tomorrowText, minutesLeft, dayIn, TOMORROW_WORDS } from '../experiments/kit/tomorrow.js';
import { DAILIES } from '../experiments/today/dailies.js';
import { TABLES } from '../experiments/today/words.js';

const at = iso => new Date(iso);

test('UTC dailies: the nearest hour, "within the hour" under 60 minutes, never past midnight UTC', () => {
  assert.equal(tomorrowText({ zone: 'utc' }, at('2026-12-09T19:00:00Z')), "New daily in about 5 h · Today's dailies →");
  assert.equal(tomorrowText({ zone: 'utc' }, at('2026-12-09T18:31:00Z')), "New daily in about 5 h · Today's dailies →");   // 5 h 29 min
  assert.equal(tomorrowText({ zone: 'utc' }, at('2026-12-09T18:29:00Z')), "New daily in about 6 h · Today's dailies →");   // 5 h 31 min
  assert.equal(tomorrowText({ zone: 'utc' }, at('2026-12-09T23:00:00Z')), "New daily in about 1 h · Today's dailies →");   // exactly 60 min
  assert.equal(tomorrowText({ zone: 'utc' }, at('2026-12-09T23:00:01Z')), "New daily within the hour · Today's dailies →");
  assert.equal(tomorrowText({ zone: 'utc' }, at('2026-12-09T23:59:30Z')), "New daily within the hour · Today's dailies →");
  assert.equal(tomorrowText({ zone: 'utc' }, at('2026-12-10T00:00:00Z')), "New daily in about 24 h · Today's dailies →");  // the new day has begun
  assert.equal(minutesLeft('utc', at('2026-12-09T23:59:59.500Z')), 1);
  assert.equal(minutesLeft('utc', at('2026-12-10T00:00:00Z')), 1440);
});

test('local dailies count to the phone\'s midnight, by the calendar across a clock change', () => {
  // 18:00 in Chicago is 00:00 UTC: the UTC daily has just changed, the local one has 6 h to go.
  assert.equal(tomorrowText({ zone: 'local' }, at('2026-12-10T00:00:00Z')), "New daily in about 6 h · Today's dailies →");
  assert.equal(tomorrowText({ zone: 'utc' }, at('2026-12-10T00:00:00Z')), "New daily in about 24 h · Today's dailies →");
  assert.equal(tomorrowText({ zone: 'local' }, at('2026-12-10T05:59:30Z')), "New daily within the hour · Today's dailies →"); // 23:59:30 local
  // 2026-03-08 has 23 hours in Chicago, 2026-11-01 has 25: from local midnight to the next.
  assert.equal(minutesLeft('local', new Date(2026, 2, 8, 0, 0, 0)), 23 * 60);
  assert.equal(minutesLeft('local', new Date(2026, 10, 1, 0, 0, 0)), 25 * 60);
  assert.equal(dayIn('local', at('2026-12-10T02:00:00Z')), '2026-12-09');
  assert.equal(dayIn('utc', at('2026-12-10T02:00:00Z')), '2026-12-10');
});

test('a run for a day that is not the current one says a new daily is already out', () => {
  assert.equal(tomorrowText({ zone: 'utc', day: '2026-12-09' }, at('2026-12-10T00:10:00Z')), "A new daily is out · Today's dailies →");
  assert.equal(tomorrowText({ zone: 'utc', day: '2026-12-10' }, at('2026-12-10T00:10:00Z')), "New daily in about 24 h · Today's dailies →");
  // Night Vine keeps the day a daily began on: begun at 23:50 local, won at 00:05.
  assert.equal(tomorrowText({ zone: 'local', day: '2026-12-09' }, at('2026-12-10T06:05:00Z')), "A new daily is out · Today's dailies →");
});

test('Turkish', () => {
  assert.equal(tomorrowText({ zone: 'utc', lang: 'tr' }, at('2026-12-09T19:00:00Z')), 'Yeni günlük yaklaşık 5 sa sonra · Bugünün oyunları →');
  assert.equal(tomorrowText({ zone: 'utc', lang: 'tr' }, at('2026-12-09T23:59:30Z')), 'Yeni günlük bir saat içinde · Bugünün oyunları →');
  assert.equal(tomorrowText({ zone: 'utc', lang: 'tr', day: '2026-12-08' }, at('2026-12-09T12:00:00Z')), 'Yeni günlük çıktı · Bugünün oyunları →');
  assert.equal(tomorrowText({ zone: 'utc', lang: 'de' }, at('2026-12-09T19:00:00Z')), "New daily in about 5 h · Today's dailies →");
});

test('the line names the /today/ page by its own heading', () => {
  assert.equal(TOMORROW_WORDS.en.dailies, TABLES.en.dailies);
  assert.equal(TOMORROW_WORDS.tr.dailies, TABLES.tr.dailies);
});

test('the line draws nothing and keeps nothing: no timer, no storage, no counter', () => {
  const src = readFileSync(new URL('../experiments/kit/tomorrow.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  for (const bad of ['setInterval', 'setTimeout', 'requestAnimationFrame', 'localStorage.setItem', 'sessionStorage', 'animation', 'transition', 'Notification'])
    assert.ok(!src.includes(bad), bad);
});

// The wired games and the file that calls tomorrow() in each; the zone it passes must be the game's zone in DAILIES.
const WIRED = {
  lantern: 'lantern/index.html', grapevine: 'grapevine/index.html', harvest: 'harvest/main.js', flock: 'flock/main.js', vine: 'vine/main.js', sling: 'sling/main.js',
  'night-bells': 'small/night-bells/main.js', 'wild2-face-shift': 'small/wild2-face-shift/main.js', 'wild-pour': 'small/wild-pour/main.js',
};
test('every daily draws the line, in its own zone', () => {
  for (const d of DAILIES) {
    assert.ok(WIRED[d.slug], `${d.slug} has a daily and no line`);
    const src = readFileSync(new URL(`../experiments/${WIRED[d.slug]}`, import.meta.url), 'utf8');
    // A daily that followed the phone's date passes lineZone(): 'local' before kit/daily.js SHARED_DAY_FROM, 'utc' from it on.
    const calls = [...src.matchAll(/tomorrow\([^;]*?zone:\s*(?:'(utc)'|(lineZone)\(\))/g)].map(m => (m[2] ? 'local' : m[1]));
    assert.deepEqual(calls, [d.zone], `${d.slug}: one call, zone ${d.zone}`);
  }
});
