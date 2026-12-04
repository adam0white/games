// Lantern round fifteen (2026-12-03): the logic the owner asked for, checked in Node. Each test that encodes new behaviour fails on
// origin/main b2f5d843 (missing exports, the old night 2 pace, Spark's old speed steps, the bots' rows after the daily switch, a
// daily dare link that drops its stats). The pins of what did not change were read from origin/main's code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../experiments/lantern/sim.js?v=27';
import { start as startSpark } from '../experiments/lantern/modes/spark-sim.js?v=12';
import * as Spark from '../experiments/lantern/modes/spark-sim.js?v=12';
import { riverBits, readRiver } from '../experiments/lantern/dare-river.js?v=13';
import { lanternBots } from '../workers/lab-ai/src/bots.mjs';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 5e-4, `${msg}: ${a} is not ${b}`);
const story = n => S.create(1, n, false, [], {});

test('night 2 is eased half-way along the gradient; nights 1 and 3 are as they were', () => {
  // origin/main: night 2 pace 1.0872, spacing 1.0323, narrowing 0.00080, swing 0.1616, ice 0.3
  near(S.pace(story(1)), 1, 'night 1 pace');
  near(S.pace(story(2)), 1.0446, 'night 2 pace');
  near(S.spacingDivisor(story(2)), 1.0165, 'night 2 row spacing');
  near(S.narrowing(story(2)), 0.00041, 'night 2 narrowing');
  near(S.swingChance(story(2)), 0.0896, 'night 2 swinging rocks');
  near(S.nightPace(2), 1.0446, 'nightPace(2) agrees with the sim');
  near(S.pace(story(3)), 1.1664, 'night 3 pace');
  near(S.spacingDivisor(story(3)), 1.0616, 'night 3 row spacing');
  near(S.swingChance(story(3)), 0.2667, 'night 3 swinging rocks');
  assert.equal(S.ICE_NIGHT2, 0.18); assert.equal(S.ICE, 0.3); assert.equal(S.NIGHT2_STEP, 0.5);
});

// Ice floes on story night 2 against night 3, the same seeds and an invulnerable boat down the middle.
function iceShare(n, seeds = 120) {
  let ice = 0, rocks = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const s = S.create(seed, n, false, [], {}), seen = new WeakSet(); s.hearts = 1e9;
    for (let i = 0; i < 6000 && !s.over; i++) { s.safe = 1e9; S.step(s, S.centre(s, s.y + 0.3)); for (const k of s.rocks) if (!seen.has(k)) { seen.add(k); rocks++; if (k.ice) ice++; } }
  }
  return ice / rocks;
}
test('night 2 lays fewer ice floes (origin/main: about the same share as night 3)', () => {
  const two = iceShare(2), three = iceShare(3);
  assert.ok(two < three * 0.75, `night 2 ice share ${two.toFixed(3)} against night 3 ${three.toFixed(3)}`);
});

// The endless river, today's river and night 5 are untouched: these fingerprints are origin/main's.
function fingerprint(s) {
  s.hearts = 1e9; let ice = 0, rocks = 0; const seen = new WeakSet();
  for (let i = 0; i < 4000 && !s.over; i++) { s.safe = 1e9; S.step(s, S.centre(s, s.y + 0.3)); for (const k of s.rocks) if (!seen.has(k)) { seen.add(k); rocks++; if (k.ice) ice++; } }
  return `${ice} ${s.y.toFixed(6)} ${s.over}`;
}
test('the endless river, today\'s river and later nights keep their rivers', () => {
  assert.equal(fingerprint(S.create(7, 1, true, [], {})), '8 67.658746 null');
  assert.equal(fingerprint(S.dailyRiver(7, [], {})), '8 67.658746 null');
  // Round eighteen-A changed story nights from night 5 on (the waterfall and its rock-free stretch; NOTES "Round eighteen-A"): night 5's
  // river is pinned anew. The endless river and today's river above are unchanged.
  assert.equal(fingerprint(S.create(7, 5, false, [], {})), '20 78.018794 dawn');
});

test('Spark\'s speed runs from night 1 to night 6 along the log grade, each step no larger than the one before', () => {
  const f = [];
  for (let n = 1; n <= Spark.NIGHTS; n++) { const e = startSpark(1, n); f.push(S.pace(e.s) * e.s.calm / 0.88); near(f.at(-1), Spark.sparkSpeed(n), `night ${n}`); }
  near(f[0], 0.75, 'night 1 as before'); near(f[5], 1.175, 'night 6 as before');
  // origin/main's steps grew: 0.078, 0.0815, 0.085, 0.0885, 0.092
  for (let i = 2; i < f.length; i++) assert.ok(f[i] - f[i - 1] <= f[i - 1] - f[i - 2] + 1e-9, `step ${i}: ${f.map(x => x.toFixed(4)).join(' ')}`);
  assert.deepEqual(Spark.STAGE, [0, 1, 2, 3, 4, 5, 6], 'each night still brings its hazard');
});

test('today\'s river has one loadout for everyone from DAILY_SET.from', () => {
  assert.equal(S.DAILY_SET.from, '2026-12-10');
  assert.equal(S.dailyLoadout('2026-12-09'), null, 'the day before keeps the old rule');
  assert.deepEqual(S.dailyLoadout('2026-12-10'), { powers: ['boost', 'slow', 'size', 'magnet', 'flare'], stats: { hearts: 1, calm: 1, pull: 1 } });
  assert.equal(S.dailyLoadout(undefined), null);
  const a = S.dailyLoadout('2026-12-11'); a.stats.hearts = 2; a.powers.pop();
  assert.deepEqual(S.dailyLoadout('2026-12-11').stats.hearts, 1, 'a copy each time');
});

test('the server bots ride the loadout from the switch, and earlier days keep their rows', () => {
  // origin/main's rows (the first two are also pinned in scripts/stable-picks.test.mjs)
  for (const [day, rows] of [['2026-12-01', [287, 613, 263]], ['2026-12-02', [259, 412, 806]], ['2026-12-09', [273, 677, 274]]]) assert.deepEqual(lanternBots(day).map(r => r.s), rows, day);
  assert.deepEqual(lanternBots('2026-12-10').map(r => r.s), [318, 1000, 929], 'with the preset (origin/main: 237, 396, 590)');
});

const dailyRun = stats => { const s = S.dailyRiver(99, ['boost', 'slow', 'size', 'magnet', 'flare'], stats); return s; };
test('a daily dare link carries the preset stats; older links and plain endless links read as before', () => {
  const s = dailyRun({ hearts: 1, calm: 1, pull: 1 }), extra = riverBits(s);
  const back = readRiver({ score: 250, extra });
  assert.ok(back && back.daily, 'a daily link');
  assert.deepEqual(back.stats, { hearts: 1, barrier: 0, calm: 1, wick: 0, pull: 1 });
  assert.deepEqual(back.abilities, ['boost', 'slow', 'size', 'magnet', 'flare']);
  const old = readRiver({ score: 250, extra: riverBits(dailyRun({})) });
  assert.ok(old.daily); assert.deepEqual(Object.values(old.stats), [0, 0, 0, 0, 0], 'a daily link with no stats plays with none');
  const plain = S.create(5, 1, true, [], { hearts: 1 });
  assert.equal(readRiver({ score: 250, extra: riverBits(plain) | (1 << 17) }), null, 'a plain endless link with stats bits is refused');
  assert.equal(readRiver({ score: 250, extra: (1 << 13) | (1 << 14) }), null, 'a daily link with rebirth bits is refused');
  assert.equal(riverBits(plain) >>> 14, 0, 'a plain endless link still writes no stats');
});

// Round fifteen added a key that an older one of the same name silently replaced (an object literal keeps the last): no table may name a key twice.
test('words.js names each key once in each language, and both languages have the same keys', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../experiments/lantern/words.js', import.meta.url), 'utf8').split('\n');
  const start = lang => src.findIndex(l => l.startsWith(`  ${lang}: {`)), en = start('en'), tr = start('tr'), end = src.findIndex(l => l.startsWith('export const {'));
  // Strings and comments are blanked by one pass from left to right, so an apostrophe in a comment or // in a string cannot fool it.
  const blank = text => { let out = '', q = null; for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '\\') i++; else if (c === q) { q = null; out += "''"; } continue; }
    if (c === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i++; out += '\n'; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; } out += c; } return out; };
  const keysOf = lines => blank(lines.join('\n')).match(/(?:^|[,{\n])\s*(\w+)\s*:/g).map(m => m.replace(/[,{\s:]/g, ''));
  for (const [name, keys] of [['en', keysOf(src.slice(en + 1, tr))], ['tr', keysOf(src.slice(tr + 1, end))]]) {
    const twice = keys.filter((k, i) => keys.indexOf(k) !== i);
    assert.deepEqual(twice, [], `${name} names these keys twice`);
  }
  const { tables } = await import('../experiments/lantern/words.js?v=33');
  assert.deepEqual(new Set(keysOf(src.slice(en + 1, tr))), new Set(Object.keys(tables.en).filter(k => /^\w+$/.test(k))), 'the scan sees every English key (quoted ones such as gain_1.3 aside)');
  assert.deepEqual(new Set(keysOf(src.slice(tr + 1, end))), new Set(Object.keys(tables.tr).filter(k => /^\w+$/.test(k))), 'the scan sees every Turkish key (quoted ones such as gain_1.3 aside)');
  const a = Object.keys(tables.en), b = Object.keys(tables.tr);
  assert.deepEqual(a.filter(k => !b.includes(k)), [], 'English keys missing in Turkish'); assert.deepEqual(b.filter(k => !a.includes(k)), [], 'Turkish keys missing in English');
});

test('the Light button is gone from the page; the save keys it wrote are still read', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../experiments/lantern/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /id="pulseBtn"|id="pulseTip"/, 'no Light button or tip in the page');
  assert.match(page, /lantern-pulsed/, 'the old key is still named, so it is never treated as unknown');
});
