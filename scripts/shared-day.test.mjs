// One day for every daily (experiments/kit/daily.js sharedDay, owner 2026-12-15). Before SHARED_DAY_FROM the four
// phone-date dailies keep the phone's date; from it on they follow UTC. Walked hour by hour across the switch in every
// time zone offset: the day never goes back, never skips, and days before the switch are exactly the phone's date.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { SHARED_DAY_FROM, sharedDay, sharedZone, lineZone, sharedDate, utcDay, phoneDay } from '../experiments/kit/daily.js';

const ZONES = ['Pacific/Pago_Pago', 'America/Los_Angeles', 'America/New_York', 'UTC', 'Europe/Istanbul', 'Asia/Kolkata', 'Asia/Tokyo', 'Pacific/Kiritimati'];
const next = day => new Date(Date.parse(day + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);

test('the switch date is a real UTC date and is not moved once it has passed', () => {
  assert.match(SHARED_DAY_FROM, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(SHARED_DAY_FROM, '2026-12-18', 'days players saw depend on this date: add a new rule, never move this one');
});

test('from the switch on, every phone has the UTC day', () => {
  const at = Date.parse(SHARED_DAY_FROM + 'T00:00:00Z');
  for (let h = 0; h < 96; h++) { const now = at + h * 36e5; assert.equal(sharedDay(now), utcDay(now)); assert.equal(sharedZone(now), 'utc'); }
  assert.equal(sharedZone(at - 1), 'local');
});

// The zone of a Node process is fixed at start, so each zone runs in its own process.
for (const tz of ZONES) test(`walk across the switch in ${tz}: never back, never a skipped day, the phone's date before`, () => {
  const code = `
    import { SHARED_DAY_FROM, sharedDay, sharedDate, utcDay, phoneDay } from ${JSON.stringify(new URL('../experiments/kit/daily.js', import.meta.url).href)};
    const at = Date.parse(SHARED_DAY_FROM + 'T00:00:00Z'), out = [];
    for (let m = -72 * 60; m <= 72 * 60; m += 15) { const now = at + m * 6e4, d = sharedDate(now);
      out.push([m, sharedDay(now), phoneDay(now), utcDay(now), d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')]); }
    console.log(JSON.stringify(out));`;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const rows = JSON.parse(run.stdout); let last = null;
  for (const [m, day, phone, utc, asDate] of rows) {
    assert.equal(asDate, day, `${tz} ${m}: sharedDate is the same day`);
    if (m < 0) assert.equal(day, phone, `${tz} ${m}: before the switch the day is the phone's date, as it always was`);
    else assert.equal(day, utc, `${tz} ${m}: from the switch the day is the UTC date`);
    if (last) assert.ok(day === last || day === next(last), `${tz} ${m}: ${last} then ${day}`);
    last = day;
  }
});

test('the four phone-date dailies and the /today/ reader take their day from the one rule', () => {
  const read = p => readFileSync(new URL('../experiments/' + p, import.meta.url), 'utf8');
  for (const p of ['vine/main.js', 'grapevine/index.html', 'borrowed/index.html', 'small/night-channels/main.js', 'today/dailies.js'])
    assert.match(read(p), /shared(Day|Date)\(/, p);
  // None of the four reads the clock itself: every "now" comes through the rule. (A known-bad case: streak() or
  // begin() left on new Date() while today() moved.) The games' own checks take the same day.
  for (const p of ['vine/main.js', 'grapevine/index.html', 'borrowed/index.html', 'small/night-channels/main.js'])
    assert.doesNotMatch(read(p), /new Date\(\s*\)|Date\.now\(\)[^\n]*get(Full|Date|Month)/, `${p} reads the clock beside sharedDay`);
  for (const p of ['grapevine/check.mjs', 'borrowed/check.mjs']) assert.match(read(p), /sharedDate\(/, p);
});

test('the line counts to the midnight that ends the day: UTC from the switch, and on its eve where the dates agree', () => {
  const at = Date.parse(SHARED_DAY_FROM + 'T00:00:00Z');
  assert.equal(lineZone(at), 'utc'); assert.equal(lineZone(at + 5 * 864e5), 'utc');
  assert.equal(lineZone(at - 3 * 864e5), 'local', 'days before the eve count to the phone\'s midnight, as before');
  const eveNoon = at - 12 * 36e5; // this process's zone decides whether its date equals the UTC date then
  assert.equal(lineZone(eveNoon), phoneDay(eveNoon) === utcDay(eveNoon) ? 'utc' : 'local');
});
