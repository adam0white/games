// The small games' home (experiments/small/) shows "n / of" on a game's card. `of` lives in catalog.js; this test
// reads each game's own level count from its code and fails when the two disagree, so a game that gains levels
// cannot leave the home's count behind. It also reads a finished save of each counted game through marks.js.
// Since 2026-12-02 it also fails when a SMALL entry lacks any part the home needs (hook, drawing, moving preview,
// progress reader, tester list, README line): the parts and why are in docs/runbooks/small-games.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import * as saves from '../experiments/kit/save.js';
import { secondHost } from '../worker-settings.mjs';

// marks.js reads saves through kit/save.js, which uses localStorage; a plain stand-in is enough here.
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k),
  clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
} });
const { SMALL, LEFT, PLAYERS, playersOf } = await import('../experiments/small/catalog.js');
const { mark, progress } = await import('../experiments/small/marks.js');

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
  bucketline: async () => (await top('bucketline/campaign.js')).campaign.length,
};
// Games without a level total in the catalogue.
const UNCOUNTED = new Set(['thankful', 'pitch', 'ring', 'wild2-face-shift', 'advisors', 'pair']);
// The ten games that joined on 2026-11-29 and kept their own addresses.
const ARRIVALS = ['alibi', 'borrowed', 'grapevine', 'ducklings', 'vine', 'flock', 'harvest', 'sling', 'duel'];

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
  bucketline: { 'bucketline:brigade': { v: 1, unlocked: 5, fires: Object.fromEntries(['buckets', 'pasture', 'orchard', 'pass', 'oath', 'crest', 'crust', 'ford', 'marsh', 'clay', 'bricks', 'furnace', 'jetty', 'beacon', 'squall'].map((id, i) => [id, i % 2 ? [] : ['early']])) } },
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

test('Surprise me deals the whole Pocket catalog once per round, even across reloads', async () => {
  const { surpriseDraw } = await import('../experiments/small/shuffle.js');
  const slugs = SMALL.map(game => game.slug);
  let current = slugs[0], saved;
  for (let round = 0; round < 2; round++) {
    const dealt = new Set();
    for (const _ of slugs) {
      const { slug, remaining } = surpriseDraw(slugs, saved, current, () => .42);
      assert.notEqual(slug, current);
      assert.ok(!dealt.has(slug), `${slug} was already dealt this round`);
      dealt.add(slug);
      saved = JSON.parse(JSON.stringify(remaining));
      current = slug;
    }
    assert.deepEqual(dealt, new Set(slugs));
    assert.deepEqual(saved, []);
  }
  const [a, b, c] = slugs;
  const held = [a, b, c];
  assert.deepEqual(surpriseDraw(slugs, held, a), { slug: b, remaining: [a, c] }, 'skip the card reached by hand');
  assert.deepEqual(held, [a, b, c], 'the input bag is untouched');
  assert.notEqual(surpriseDraw(slugs, [a], a, () => .42).slug, a, 'the only remaining card is already showing');
  assert.equal(surpriseDraw([a], [], a).slug, null, 'a one-card view has no other card to show');
  assert.deepEqual(surpriseDraw(slugs, ['retired-game', a, a, b], c), { slug: a, remaining: [b] }, 'discard unknown and duplicate entries');
});

test('every small game says how it is played, in the shared words', () => {
  for (const game of SMALL) {
    assert.ok(game.players !== undefined, `${game.slug}: add players (${PLAYERS.join(', ')}) to its catalog.js entry`);
    const list = playersOf(game);
    assert.ok(list.length > 0 && list.every(p => PLAYERS.includes(p)) && new Set(list).size === list.length, `${game.slug}: players ${JSON.stringify(game.players)}`);
  }
  // Read from the games' code on 2026-11-29: Paper Pitch has the computer, two on one phone and a friend's table by link;
  // Thumb Duel two on one phone, the bot and a friend by link.
  assert.deepEqual(playersOf(SMALL.find(game => game.slug === 'pitch')), ['solo', 'same-phone', 'friend-link']);
  assert.deepEqual(playersOf(SMALL.find(game => game.slug === 'duel')), ['same-phone', 'solo', 'friend-link']);
  assert.equal(SMALL.find(game => game.slug === 'pitch').friend, 'byLink', 'the older field stays');
});

// ---------- every part a small game needs (docs/runbooks/small-games.md) ----------
// Two Advisors joined SMALL on 2026-12-02 with only its catalogue line: no hook, a blank card, no progress. These
// tests fail for any entry that is missing a part, so the next one cannot.
const { WORDS } = await import('../experiments/small/words.js');
const { svgOf, groundOf, liveOf, LIVE_SLUGS } = await import('../experiments/small/art.js');
const { EXPERIMENTS, TRIALS, MAIN } = await import('../experiments/experiments/catalog.js');
const { readFileSync, readdirSync, statSync } = await import('node:fs');
const fromRoot = path => new URL(`../${path}`, import.meta.url);

test('every small game has a hook in English and Turkish', () => {
  for (const game of SMALL) for (const lang of ['en', 'tr']) {
    const hook = WORDS[lang][`hook:${game.slug}`];
    assert.ok(typeof hook === 'string' && hook.trim().length > 4 && hook.length <= 44, `${game.slug}: 'hook:${game.slug}' in experiments/small/words.js (${lang}), a few words, at most 44 characters (the longest hook on 2026-12-02)`);
  }
});

test('every small game has a drawing and a moving preview', () => {
  for (const game of SMALL) {
    const svg = svgOf(game.slug);
    assert.match(svg, /^<rect width="160" height="120" fill="#[0-9a-f]{3,8}"\/>/i, `${game.slug}: a still in experiments/small/art.js or arrivals.js (ART), its first shape the ground`);
    assert.notEqual(groundOf(game.slug), '#0b0d14', `${game.slug}: the drawing names its ground colour`);
    assert.ok(LIVE_SLUGS.includes(game.slug), `${game.slug}: a moving preview in art.js or arrivals.js (LIVE)`);
  }
  for (const slug of LIVE_SLUGS) assert.ok([...SMALL, ...LEFT].some(game => game.slug === slug), `${slug}: a preview with no game in SMALL or LEFT`);
});

// A 2D context that accepts every call and property, so a preview that throws (a typo, a missing helper) fails here.
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'measureText' ? () => ({ width: 10 }) : stub()), set: () => true, apply: () => stub() });
test('every moving preview draws through a whole loop without an error', () => {
  for (const game of SMALL) {
    const draw = liveOf(game.slug), g = stub();
    assert.equal(typeof draw, 'function', `${game.slug}: liveOf gives a draw function`);
    for (let t = 0; t < 12; t += 0.25) draw(g, t);
  }
});

// A save that has seen some play, in each game's own format, for every game: progress() must read it as more than
// nothing. Counted games use their finished save above. A game whose saves cannot say it was played goes in
// NO_PROGRESS with the reason; its card then says New or Opened, never Played.
const played = {
  thankful: { 'thankful:v1': { days: { '2026-11-20': ['sun'] } } },
  pitch: { 'pitch:v1': { played: 1 } },
  ring: { 'ring:v1': { nights: 1 } },
  'wild2-face-shift': { 'wild2-face-shift:booth': { v: 1, runs: 1 } },
  // The two remaining arrivals of 2026-12-02, using the save formats they wrote that day.
  advisors: { 'advisors:prefs': { v: 1, sound: true, seasons: 1 }, 'advisors:season:v3': { v: 3, seasons: [{ seed: 5, acts: ['w', 'c'], r: 3 }] } },
  pair: { 'pair:prefs': { v: 1, sound: true, games: 1, names: ['', ''] } },
};
const NO_PROGRESS = {};
test('every small game has a progress reader in marks.js that sees play in its own saves', () => {
  for (const game of SMALL) {
    if (NO_PROGRESS[game.slug]) continue;
    const saves = finished[game.slug] ?? played[game.slug];
    assert.ok(saves, `${game.slug}: give it a reader in experiments/small/marks.js (P) and a save here (finished or played), or a reason in NO_PROGRESS`);
    seed(saves);
    assert.ok(progress(game.slug).score > 0, `${game.slug}: marks.js reads its save as played`);
  }
});

// The keys those saves use are the games' own: each one is written somewhere in the game's folder (a key built from a
// prefix, like night-rubbing:proof:<n>, is found by its prefix).
const filesOf = dir => readdirSync(dir).flatMap(name => { const p = `${dir}/${name}`; return statSync(p).isDirectory() ? filesOf(p) : /\.(js|mjs|html)$/.test(name) && !/check|bots|browser|measure|golden/.test(name) ? [p] : []; });
test('the saves the progress readers read are the keys the games write', () => {
  for (const game of SMALL) {
    const saves = finished[game.slug] ?? played[game.slug]; if (!saves) continue;
    const code = filesOf(fromRoot(`experiments${game.href}`).pathname.replace(/\/$/, '')).map(f => readFileSync(f, 'utf8')).join('\n');
    for (const key of Object.keys(saves)) assert.ok(code.includes(key) || code.includes(key.replace(/[^:]*$/, '')), `${game.slug}: no file in experiments${game.href} names the key ${key}`);
  }
});

test('every small game is on the testers\' list, in the README, and on no other list', () => {
  const testers = JSON.parse(readFileSync(fromRoot('experiments/kit/games.json'), 'utf8')).games.map(game => game.slug);
  const readme = readFileSync(fromRoot('README.md'), 'utf8');
  for (const game of SMALL) {
    // games.json lists top-level folders; the games under /small/<slug>/ are reached through the home's own entry
    if (!game.href.startsWith('/small/')) assert.ok(testers.includes(game.slug), `${game.slug}: add it to experiments/kit/games.json`);
    assert.ok(readme.includes(`](https://${secondHost}${game.href})`), `${game.slug}: link it under "Small games" in README.md`);
    for (const [name, list] of Object.entries({ EXPERIMENTS, TRIALS, MAIN })) assert.ok(!list.some(([href]) => href === game.href), `${game.slug}: take ${game.href} off ${name} in experiments/experiments/catalog.js`);
  }
  assert.match(readme, new RegExp(`holds ${SMALL.length} short games`), 'README.md counts the small games');
});

test('Advisors, Body Defense and Know Each Other count what their saves say was done', () => {
  // Two Advisors: seasons finished, in any village; an old save's seasons begun count one less (the last may be open)
  seed({ 'advisors:season:v3': { v: 3, seasons: [{ seed: 5, acts: ['w'], r: 3 }] } });
  assert.equal(progress('advisors').score, 0, 'Two Advisors: a first season begun is not a season finished');
  seed({ 'advisors:season:v2': { v: 2, seasons: [{ seed: 5, acts: [] }, { seed: 6, acts: [] }, { seed: 7, acts: [] }] } });
  assert.equal(progress('advisors').score, 2, 'Two Advisors: a round-2 save in its third season has finished two');
  seed({ 'advisors:prefs': { v: 1, seasons: 9 }, 'advisors:season:v3': { v: 3, seasons: [{ seed: 9, acts: [], r: 3 }] } });
  assert.deepEqual(progress('advisors'), { score: 9, of: null }, 'Two Advisors: a new village keeps the seasons finished before; never Finished');
  seed({ 'advisors:season:v1': { v: 1, seed: 5, acts: ['w', 'c'] } });
  assert.equal(progress('advisors').score, 0, 'Two Advisors: a round-1 save is one season, maybe open');
  // Body Defense: a legacy win migrated to Held and Whole counts for two campaign marks.
  seed({ 'defence:run:v1': { v: 1, wave: 3 } });
  assert.equal(progress('defence').score, 0, 'Body Defense: a run in progress is not read');
  seed({ 'defence:prefs': { v: 1, runs: 3, wins: 1, best: 0.9 } });
  assert.deepEqual(progress('defence'), { score: 2, of: 15, finished: false });
  assert.deepEqual(mark('defence'), { cls: 'played', key: 'of', n: 2, of: 15 });
  // Once a campaign save exists it supersedes the round 2 counts.
  seed({ 'defence:campaign:v1': { v: 1, sites: { gut: { held: true, whole: true }, airway: { held: true } }, traits: [], seen: {} }, 'defence:prefs': { v: 1, runs: 30, wins: 9 } });
  assert.equal(progress('defence').score, 3, 'Body Defense: three marks earned in the campaign');
  // 0.5.0 adds the eye. Earlier saves keep their marks, and places outside the campaign never count.
  const all3 = { held: true, whole: true, third: true };
  const oldSites = { gut: all3, airway: all3, skin: all3, gum: all3 };
  seed({ 'defence:campaign:v1': { v: 1, sites: { gut: all3, airway: all3, skin: all3 }, traits: [], seen: {} } });
  assert.deepEqual(progress('defence'), { score: 9, of: 15, finished: false }, 'Body Defense: keeps all nine marks from the first three places');
  seed({ 'defence:campaign:v1': { v: 1, sites: { ...oldSites, tonsil: all3 }, traits: [], seen: {} } });
  assert.deepEqual(progress('defence'), { score: 12, of: 15, finished: false }, 'Body Defense: keeps twelve marks from 0.4.0 and excludes the unbuilt tonsil');
  seed({ 'defence:campaign:v1': { v: 1, sites: { ...oldSites, eye: all3 }, traits: [], seen: {} } });
  assert.deepEqual(progress('defence'), { score: 15, of: 15, finished: true }, 'Body Defense: fifteen marks over five places finish it');
  // Resetting the campaign does not restore round 2 wins.
  seed({ 'defence:campaign:v1': { v: 1, sites: {}, traits: [], seen: {} }, 'defence:prefs': { v: 1, runs: 3, wins: 1 } });
  assert.equal(progress('defence').score, 0, 'Body Defense: the active empty campaign supersedes legacy wins');
  seed({ 'defence:campaign:v1': { v: 1, sites: {}, traits: [], seen: {} } });
  assert.equal(progress('defence').score, 0, 'Body Defense: a campaign with no mark and no earlier runs is not played');
  // Know Each Other: games played to the end
  seed({ 'pair:prefs': { v: 1, sound: true, games: 0, names: ['A', 'B'] } });
  assert.equal(progress('pair').score, 0, 'Know Each Other: names typed, no game ended');
});

test('The Fox Ate the Moon counts recorded parts in plain and compressed saves', async () => {
  const { encode } = await top('fox/compact.js'), { jobs } = await top('fox/econ.js');
  const { key } = await top('fox/storage.js');
  const book = completed => ({ run: { v: 1, company: { job: jobs.length, completed } }, at: 1700000000000 });
  seed({ [key]: encode(book(0)) });
  assert.equal(mark('fox').key, 'played', 'the first lesson is a run');
  seed({ [key]: book(7) });
  assert.deepEqual(mark('fox'), { cls: 'played', key: 'of', n: 7, of: jobs.length });
  const done = encode(book(jobs.length));
  seed({ [key]: done });
  assert.equal(mark('fox').key, 'finished');
  seed({ [key]: { ...done, sum: done.sum + 1 } });
  assert.equal(mark('fox').key, 'new', 'a damaged book earns nothing');
  seed({ 'intern:run:v3': { state: { stage: 6, done: true }, at: 1700000000000 } });
  assert.equal(mark('fox').key, 'new', 'an old workshop gives no theatre progress');
});
test('Body Defense preserves the award total after an older writer lowers the campaign', () => {
  const all3 = { held: true, whole: true, third: true };
  seed({ 'defence:campaign:v1': { v: 1, sites: { gut: all3, airway: all3, skin: all3, gum: all3 }, traits: [], seen: {} } });
  for (const key of ['held', 'whole', 'third']) localStorage.setItem(`defence:campaign:award:v1:eye:${key}`, '1');
  const before = [...store];
  assert.deepEqual(progress('defence'), { score: 15, of: 15, finished: true });
  assert.deepEqual(mark('defence'), { cls: 'finished', key: 'finished' });
  assert.deepEqual([...store], before);
});

// Review 2026-12-07: ?day=2026-99-99 threw in dayBefore() and left the home empty; a tab from an earlier UTC day wrote
// its old night over the new one.
test('only a real calendar day overrides the home, and an older night never replaces a newer one', async () => {
  const { calendarDay, openStop, keepTonight, today } = await import('../experiments/small/marks.js');
  for (const day of ['2026-12-07', '2028-02-29']) assert.equal(calendarDay(day), true, day);
  for (const day of ['2026-99-99', '2026-02-30', '2027-02-29', '2026-13-01', 'yesterday', '', null]) assert.equal(calendarDay(day), false, String(day));
  const later = '9999-12-31', night = JSON.stringify({ day: later, stops: { pitch: { before: 0, at: 1 } } }), three = JSON.stringify({ day: later, three: ['a', 'b', 'c'] });
  localStorage.setItem('hub:c:night', night); localStorage.setItem('hub:small:three', three);
  openStop('thankful'); keepTonight(today, [{ slug: 'x' }, { slug: 'y' }, { slug: 'z' }]);
  assert.equal(localStorage.getItem('hub:c:night'), night);
  assert.equal(localStorage.getItem('hub:small:three'), three);
  localStorage.removeItem('hub:c:night'); localStorage.removeItem('hub:small:three');
});

test('a Splitlight best overrides a skip that failed to clear', () => {
  seed({ 'night-splitlight:plate': 18, 'night-splitlight:best': byLevel(18, () => 9), 'night-splitlight:skipped': [5] });
  assert.deepEqual(progress('night-splitlight'), { score: 18, of: 18, finished: true });
});

test('skipping a replay preserves a legacy Splitlight finish, skipping a new plate leaves a gap', () => {
  const page = readFileSync(fromRoot('experiments/small/night-splitlight/main.js'), 'utf8');
  const aid = page.slice(page.indexOf('const aid = stuck('), page.indexOf('aid.buttons('));
  for (const [high, disk] of [[18, 18], [5, 18], [5, 5]]) {
    seed({ 'night-splitlight:plate': disk, ...(disk === 18 && { 'night-splitlight:done': '1' }) });
    runInNewContext(aid + 'aid.onSkip()', {
      ...saves, key: 'night-splitlight:', high, lastPlate: () => disk, state: { id: 5 },
      el() {}, rec: {}, stuck: (_, options) => options,
      best: () => ({}), runEnd() {}, restart() {},
    });
    assert.equal(progress('night-splitlight').score, disk === 18 ? 18 : 4);
  }
});

// Review 2026-12-07 (hub): progress the home showed short or took back.
test('the home counts each plate, day and garden score once, and never takes progress back', async () => {
  const { batch } = await import('../experiments/small/marks.js');
  // Night Rubbing: plates 1-11 in Classic and plate 12 in Name are twelve plates (old saves: proofs and unlocked; new: deep by way).
  seed({ ...Object.fromEntries(ones(11).map((_, i) => ['night-rubbing:proof:' + (i + 1), { marks: '' }])), 'night-rubbing:deep': { v: 1, survey: {}, name: { 11: { stars: 1 } }, craft: {}, finds: {} } });
  assert.deepEqual(progress('night-rubbing'), { score: 12, of: 12, finished: true }, 'Carbon Cabinet: eleven filed on the classic page and the last named finish it');
  seed({ 'night-rubbing:save': { level: 3, unlocked: 3 }, 'night-rubbing:deep': { v: 1, survey: {}, name: { 4: { stars: 1 } }, craft: {}, finds: {} }, 'night-rubbing:proof:1': { marks: '' } });
  assert.equal(progress('night-rubbing').score, 3, 'Carbon Cabinet: plates 1, 2 and 5, plate 1 counted once');
  seed({ 'night-rubbing:print:7:name': { v: 'name' }, 'night-rubbing:print:8': { marks: '' } });
  assert.equal(progress('night-rubbing').score, 0, 'Carbon Cabinet: a print alone, old key or per way, is no plate');
  // Thankful: the score does not fall when the local day turns with no flower taken.
  const realDate = globalThis.Date, at = iso => class extends realDate { constructor(...a) { super(...(a.length ? a : [iso])); } static now() { return new realDate(iso).getTime(); } };
  try {
    globalThis.Date = at('2026-12-07T23:55:00');
    seed({ 'thankful:v1': { v: 1, days: { '2026-12-06': [{ k: 'a' }], '2026-12-07': [{ k: 'a' }, { k: 'b' }] } } });
    const before = progress('thankful').score;
    assert.equal(before, 8, 'Thankful: the same number as before on the day of the last flower');
    globalThis.Date = at('2026-12-08T00:05:00');
    assert.equal(progress('thankful').score, before, 'Thankful: past local midnight the score holds');
    seed({ 'thankful:v1': { v: 1, days: { '2026-12-06': [{ k: 'a' }], '2026-12-07': [{ k: 'a' }, { k: 'b' }, { k: 'c' }], '2026-12-08': [{ k: 'a' }] } } });
    assert.ok(progress('thankful').score > before, 'Thankful: a flower on the new day still moves it');
  } finally { globalThis.Date = realDate; }
  // Night Sand: a garden score is play, not a bed.
  seed({ 'night-sand:save': { completed: 0, best: 41 } });
  assert.deepEqual([progress('night-sand').score, mark('night-sand').key], [0, 'played'], 'Night Sand: a garden score reads Played, not Opened');
  seed({ 'night-sand:save': { completed: 2, best: 41 } });
  assert.equal(mark('night-sand').n, 2, 'Night Sand: the count stays the beds cleared');
  // Splitlight: a record on the last plate is a clear when :done did not save.
  const of = SMALL.find(g => g.slug === 'night-splitlight').of;
  seed({ 'night-splitlight:plate': of, 'night-splitlight:best': { [of]: 9 } });
  assert.deepEqual(progress('night-splitlight'), { score: of, of, finished: true }, 'Splitlight: the last plate\'s best finishes it');
  seed({ 'night-splitlight:plate': of, 'night-splitlight:best': { [of - 1]: 9 } });
  assert.equal(progress('night-splitlight').score, of - 1, 'Splitlight: last plate open, not cleared');
  seed({ 'night-splitlight:plate': 7, 'night-splitlight:skipped': [5, 6] });
  assert.equal(mark('night-splitlight').n, 4, 'Splitlight: two skips unlock 7 without adding clears');
  for (const last of [{ 'night-splitlight:done': '1' }, { 'night-splitlight:best': { [of]: 9 } }]) {
    seed({ 'night-splitlight:plate': of, ...last, 'night-splitlight:skipped': [5] });
    assert.deepEqual(progress('night-splitlight'), { score: of - 1, of, finished: false }, 'Splitlight: one skip left after the last clear');
    seed({ 'night-splitlight:plate': of, ...last, 'night-splitlight:skipped': [] });
    assert.equal(mark('night-splitlight').key, 'finished', 'Splitlight: the last gap is filled');
  }
  // One redraw reads the shared records once.
  seed({});
  const reads = new Map(), get = localStorage.getItem;
  localStorage.getItem = k => { reads.set(k, (reads.get(k) || 0) + 1); return get(k); };
  try { batch(() => { for (const g of SMALL) { mark(g.slug); mark(g.slug); } }); } finally { localStorage.getItem = get; }
  for (const k of ['hub:opened', 'hub:results']) assert.equal(reads.get(k), 1, `${k} read once in a redraw`);
  localStorage.setItem('hub:opened', JSON.stringify({ pitch: '2026-12-08' }));
  assert.equal(mark('pitch').key, 'opened', 'outside a redraw a mark reads the save fresh');
});
