// The small games' home (experiments/small/) shows "n / of" on a game's card. `of` lives in catalog.js; this test
// reads each game's own level count from its code and fails when the two disagree, so a game that gains levels
// cannot leave the home's count behind. It also reads a finished save of each counted game through marks.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// marks.js reads saves through kit/save.js, which uses localStorage; a plain stand-in is enough here.
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k),
  clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
} });
const { SMALL, PLAYERS, playersOf } = await import('../experiments/small/catalog.js');
const { progress } = await import('../experiments/small/marks.js');

const lab = path => import(new URL(`../experiments/small/${path}`, import.meta.url).href);
const top = path => import(new URL(`../experiments/${path}`, import.meta.url).href);
// Where each game keeps its level count. Exported by the game wherever it is; Night Sand's BEDS has the endless
// garden as bed 0 before its ten numbered beds (night-sand/sim.js), which is how its save counts them.
const COUNTS = {
  'night-bells': async () => (await lab('night-bells/sim.js')).LEVELS,
  'night-channels': async () => (await lab('night-channels/sim.js')).GARDENS,
  'night-podwire': async () => (await lab('night-podwire/sim.js')).plates.length,
  'night-saltplate': async () => (await lab('night-saltplate/sim.js')).LEVELS.length,
  'night-sand': async () => { const { BEDS } = await lab('night-sand/sim.js'); assert.equal(BEDS[0].kind, 'garden', 'Night Sand: bed 0 is the endless garden'); return BEDS.length - 1; },
  'night-splitlight': async () => (await lab('night-splitlight/levels.js')).LEVELS.length,
  'wild-pour': async () => (await lab('wild-pour/sim.js')).LEVELS,
  'night-rubbing': async () => (await lab('night-rubbing/plates.js')).PLATES.length,
  // The ten that joined on 2026-11-29 live at experiments/<slug>/, not under small/.
  fixit: async () => (await top('fixit/levels.js')).COUNT,
  ducklings: async () => { const { LEVELS, LAST_STAGE } = await top('ducklings/levels.js'); assert.equal(LEVELS[0], null, 'Follow Me: stage 0 is no stage'); return LAST_STAGE; },
  alibi: async () => (await top('alibi/sim.js')).CASES.length,
  borrowed: async () => (await top('borrowed/cases.js')).CASES,
  grapevine: async () => (await top('grapevine/levels.js')).LEVELS.length,
  duel: async () => (await top('duel/ladder.js')).RANKS, // ranks 0..7; the crowns after the final have no end
  harvest: async () => (await top('harvest/sim.js')).LEVELS.length,
  flock: async () => (await top('flock/sim.js')).LIMIT_LEVEL,
  vine: async () => (await top('vine/sim.js')).BEDS,
  sling: async () => (await top('sling/sim.js')).LEVELS,
};
// Games with no fixed number of levels: the card says "Played" or "Finished", never "n / of".
const UNCOUNTED = new Set(['thankful', 'pitch', 'ring', 'wild2-face-shift', 'advisors']);
// The ten games that joined on 2026-11-29 and kept their own addresses.
const ARRIVALS = ['alibi', 'borrowed', 'grapevine', 'fixit', 'ducklings', 'vine', 'flock', 'harvest', 'sling', 'duel'];

test('every small game with levels has the same total in the catalogue as in its own code', async () => {
  for (const game of SMALL) {
    if (UNCOUNTED.has(game.slug)) { assert.equal(game.of, undefined, `${game.slug} has no level count, so no total`); continue; }
    assert.ok(COUNTS[game.slug], `${game.slug}: say where its level count is (COUNTS) or that it has none (UNCOUNTED)`);
    const count = await COUNTS[game.slug]();
    assert.ok(Number.isInteger(count) && count > 0, `${game.slug}: a level count (${count})`);
    assert.equal(game.of, count, `${game.slug}: catalog.js says ${game.of} levels, the game has ${count}`);
  }
});

const ones = n => Array(n).fill(1);
const byLevel = (n, value) => Object.fromEntries(ones(n).map((_, i) => [i + 1, value(i + 1)]));
// A save with every level done, in each game's own format (keys as in the games' main.js).
const finished = {
  'night-bells': { 'night-bells:save': { v: 1, stars: ones(8) }, 'night-bells:more': { v: 1, stars: ones(16) } },
  'night-channels': { 'night-channels:save': { unlocked: 30, completed: true }, 'night-channels:gardens': Object.fromEntries(ones(30).map((_, i) => [i + 1, 5])) },
  'night-podwire': { 'night-podwire:progress': { v: 1, next: 6, complete: true }, 'night-podwire:book': { v: 1, reached: 18, done: true } },
  'night-saltplate': { 'night-saltplate:save': { cleared: 18 } },
  'night-sand': { 'night-sand:save': { v: 1, unlocked: 10, level: 10, completed: 10 } },
  'night-splitlight': { 'night-splitlight:plate': 18, 'night-splitlight:done': '1' },
  'wild-pour': { 'wild-pour:save': { v: 1, stars: ones(8) } },
  'night-rubbing': { 'night-rubbing:save': { level: 6, unlocked: 6 }, 'night-rubbing:more': { v: 1, level: 12, unlocked: 12 }, ...Object.fromEntries(ones(12).map((_, i) => [`night-rubbing:proof:${i + 1}`, {}])) },
  fixit: { 'fixit-save': { v: 1, bank: 900, unlocked: ['dent'], levels: byLevel(44, n => 1 + (n % 3)), times: {} } },
  ducklings: { 'ducklings-save': { v: 1, opened: 40, stars: byLevel(40, () => 3), best: {} } },
  alibi: { 'alibi-save': { level: 36, campaignVersion: 2, stars: byLevel(36, () => 2), retries: {} } },
  borrowed: { 'borrowed-save': { v: 1, runs: 20, best: 0, book: { stars: byLevel(12, () => 1), tries: {} } } },
  grapevine: { 'grapevine-save': { v: 1, opened: 61, best: byLevel(60, () => 3) } },
  duel: { 'duel-save': { v: 1, matches: 30 }, 'duel-ladder': { top: 8, crowns: 1, ranks: Object.fromEntries(ones(8).map((_, i) => [i, { won: 1, run: 1, best: 1 }])) } },
  harvest: { 'harvest-save': { v: 1, stars: ones(12), best: ones(12).map(() => 25), runs: 12 } },
  flock: { 'night-flock-2:save': { v: 1, unlocked: 20, best: 0 }, 'night-flock-2:stars': byLevel(20, n => n % 8) },
  vine: { 'night-vine:save': { v: 1, unlocked: 10, level: 10 }, 'night-vine:garden': { v: 1, unlocked: 15, level: 15, stars: byLevel(15, n => 2 + (n % 2)) } },
  sling: { 'sling-gardens': { v: 1, g: ones(24), at: 23 } },
};
const seed = saves => { store.clear(); for (const [k, v] of Object.entries(saves)) store.set(k, typeof v === 'string' ? v : JSON.stringify(v)); };

test('a finished save reads as finished, with the full count', () => {
  for (const game of SMALL.filter(g => g.of)) {
    seed(finished[game.slug] ?? {});
    assert.deepEqual(progress(game.slug), { score: game.of, of: game.of, finished: true }, `${game.slug} finished`);
  }
});

test('partial saves count what was done, in the formats players have', () => {
  seed({ 'night-bells:save': { v: 1, stars: [2, 0, 0, 0, 0, 0, 0, 0] }, 'night-bells:more': { v: 1, stars: [1, 3, 0] } });
  assert.equal(progress('night-bells').score, 3, 'Night Bells: nights 9 on count, from their own key');
  seed({ 'night-rubbing:save': { level: 2, unlocked: 2 } });
  assert.equal(progress('night-rubbing').score, 1, 'Carbon Cabinet: one print filed');
  // The deeper sheet (deep.js, the default page since 2026-11-26): night-rubbing:save stops at plate 6; plates past it
  // open in night-rubbing:more, and a lifted plate is kept in night-rubbing:deep (0-based) whether or not a proof files.
  seed({ 'night-rubbing:save': { level: 6, unlocked: 6 }, 'night-rubbing:more': { v: 1, level: 10, unlocked: 10 }, 'night-rubbing:deep': { v: 1, survey: Object.fromEntries(ones(9).map((_, i) => [i, { stars: 1 }])), name: {}, craft: {}, finds: {} } });
  assert.equal(progress('night-rubbing').score, 9, 'Carbon Cabinet: nine plates lifted on the deeper sheet');
  seed({ 'night-rubbing:deep': { v: 1, survey: { 0: { stars: 2 }, 1: { stars: 0 } }, name: { 1: { stars: 1 } }, craft: {}, finds: {} } });
  assert.equal(progress('night-rubbing').score, 2, 'Carbon Cabinet: plates count once whichever way they were lifted');
  seed({ 'night-rubbing:save': { level: 6, unlocked: 6 }, 'night-rubbing:more': { v: 1, level: 12, unlocked: 12 }, 'night-rubbing:deep': { v: 1, survey: Object.fromEntries(ones(12).map((_, i) => [i, { stars: 1 }])), name: {}, craft: {}, finds: {} } });
  assert.deepEqual(progress('night-rubbing'), { score: 12, of: 12, finished: true }, 'Carbon Cabinet: the last plate lifted finishes the cabinet');
  seed({ 'wild2-face-shift:save': { v: 1, runs: 2, stars: [1, 0, 0, 0] }, 'wild2-face-shift:booth': { v: 1, runs: 3 } });
  assert.equal(progress('wild2-face-shift').score, 5, 'Face Shift: classic and booth runs both count');
  // The ten of 2026-11-29: a level counts once won, never because it is open.
  seed({ 'fixit-save': { v: 1, levels: { 1: 3, 2: 1, 3: 2 } } });
  assert.equal(progress('fixit').score, 3, 'Fix-It Stall: three levels starred');
  seed({ 'ducklings-save': { v: 1, opened: 6, stars: { 1: 3, 2: 2, 3: 1, 4: 1, 5: 1 } } });
  assert.equal(progress('ducklings').score, 5, 'Follow Me: five stages home, the sixth only open');
  seed({ 'alibi-save': { level: 4, campaignVersion: 2, stars: { 1: 3, 2: 3, 3: 1 }, retries: { 4: 2 } } });
  assert.equal(progress('alibi').score, 3, 'Alibi: three cases solved; case 4 lost twice does not count');
  seed({ 'borrowed-save': { v: 1, runs: 3, book: { stars: { 1: 2, 2: 0 }, tries: { 1: 1, 2: 2 } } } });
  assert.equal(progress('borrowed').score, 1, 'Borrowed Time: case 2 tried, not solved');
  seed({ 'grapevine-save': { v: 1, opened: 8, best: { 1: 3, 2: 2, 3: 3, 4: 1, 5: 1, 6: 2, 7: 1 } } });
  assert.equal(progress('grapevine').score, 7, 'Grapevine: level 8 open, seven won');
  seed({ 'grapevine-save': { v: 1, opened: 61, best: { 1: 2, 60: 1 } } });
  assert.equal(progress('grapevine').score, 2, 'Grapevine: a ?level=60 link won opens 61 but plays only that level');
  seed({ 'duel-ladder': { top: 3, crowns: 0, ranks: { 0: { won: 2, run: 0, best: 1 }, 1: { won: 1, run: 1, best: 1 }, 2: { won: 1, run: 1, best: 1 }, 3: { won: 0, run: 0, best: 0 } } } });
  assert.equal(progress('duel').score, 3, 'Thumb Duel: three ranks beaten, the fourth lost to');
  seed({ 'duel-ladder': { top: 3, crowns: 0, ranks: {} }, 'duel-save': { v: 1, solo: { hard: { won: 1, run: 1, best: 1 } } } });
  assert.equal(progress('duel').score, 0, 'Thumb Duel: a first-version player starts at rank 3 but has won no rank');
  seed({ 'duel-ladder': { top: 4, crowns: 0, ranks: { 3: { won: 1, run: 1, best: 1 } } } });
  assert.equal(progress('duel').score, 1, 'Thumb Duel: a first-version player who won rank 3 has won one rank');
  seed({ 'duel-ladder': { top: 8, crowns: 1, ranks: Object.fromEntries([3, 4, 5, 6, 7].map(n => [n, { won: 1, run: 1, best: 1 }])) } });
  assert.deepEqual(progress('duel'), { score: 8, of: 8, finished: true }, 'Thumb Duel: the final won finishes the ladder');
  seed({ 'harvest-save': { v: 1, stars: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0] } });
  assert.equal(progress('harvest').score, 3, 'Harvest Morning: three fields');
  seed({ 'night-flock-2:save': { v: 1, unlocked: 4 }, 'night-flock-2:stars': { 1: 7, 2: 0, 3: 1 } });
  assert.equal(progress('flock').score, 3, 'Night Flock: three evenings won, one with no star; evening 4 open');
  seed({ 'night-flock-2:save': { v: 1, unlocked: 20 }, 'night-flock-2:stars': byLevel(19, () => 1) });
  assert.deepEqual(progress('flock'), { score: 19, of: 20, finished: false }, 'Night Flock: evening 20 open, not won');
  seed({ 'night-vine:garden': { v: 1, unlocked: 4, stars: { 1: 3, 2: 2, 3: 2, 4: 1 } } });
  assert.equal(progress('vine').score, 3, 'Night Vine: one star on bed 4 reaches the window but does not get through');
  seed({ 'night-vine:save': { v: 1, unlocked: 7, level: 7 } });
  assert.equal(progress('vine').score, 6, 'Night Vine: a first-version save with bed 7 open');
  seed({ 'night-vine:garden': { v: 1, unlocked: 15, stars: { ...byLevel(14, () => 2), 15: 1 } } });
  assert.deepEqual(progress('vine'), { score: 14, of: 15, finished: false }, 'Night Vine: one star on the last bed is not through');
  seed({ 'sling-gardens': { v: 1, g: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], at: 3 }, 'sling-save': { v: 1, stars: ones(15), level: 14 } });
  assert.equal(progress('sling').score, 3, 'Seed Sling: three gardens; the first version\'s lessons are not these gardens');
  seed({});
  for (const game of SMALL) assert.equal(progress(game.slug).score, 0, `${game.slug}: nothing saved, nothing counted`);
});

test('every small game has a page at its address, and the ten arrivals kept theirs', async () => {
  const { existsSync } = await import('node:fs');
  for (const game of SMALL) assert.ok(existsSync(new URL(`../experiments${game.href}index.html`, import.meta.url)), `${game.slug}: ${game.href} has a page`);
  for (const slug of ARRIVALS) assert.equal(SMALL.find(game => game.slug === slug)?.href, `/${slug}/`, `${slug} stays at /${slug}/`);
  assert.equal(new Set(SMALL.map(game => game.slug)).size, SMALL.length, 'no game twice');
  for (const game of SMALL) assert.ok(['quick', 'think', 'calm'].includes(game.kind) && game.name.en && game.line.en && game.line.tr, `${game.slug}: kind, name and both lines`);
});

test('every small game says how it is played, in the shared words', () => {
  for (const game of SMALL) {
    assert.ok(game.players !== undefined, `${game.slug}: add players (${PLAYERS.join(', ')}) to its catalog.js entry`);
    const list = playersOf(game);
    assert.ok(list.length > 0 && list.every(p => PLAYERS.includes(p)) && new Set(list).size === list.length, `${game.slug}: players ${JSON.stringify(game.players)}`);
  }
  // Read from the games' code on 2026-11-29: Paper Pitch has the computer, two on one phone and a friend's table by link;
  // Thumb Duel two on one phone, the bot and a friend by link; Fix-It Stall races a friend's run sent by link.
  assert.deepEqual(playersOf(SMALL.find(game => game.slug === 'pitch')), ['solo', 'same-phone', 'friend-link']);
  assert.deepEqual(playersOf(SMALL.find(game => game.slug === 'duel')), ['same-phone', 'solo', 'friend-link']);
  assert.deepEqual(playersOf(SMALL.find(game => game.slug === 'fixit')), ['solo', 'friend-link']);
  assert.equal(SMALL.find(game => game.slug === 'pitch').friend, 'byLink', 'the older field stays');
});
