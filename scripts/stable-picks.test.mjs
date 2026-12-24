// Consistency for players (owner, 2026-12-03: "not changing the daily selection and data when adding new games, not
// changing the order of games or dailies"). AGENTS.md, "Consistency for players"; docs/runbooks/small-games.md, step 10.
//
// The invariant for the small games' home (experiments/small/marks.js). Append a game X with join day J to SMALL:
//   - on every day before max(J, RANK_FROM), today's pick and tonight's three are exactly what they were;
//   - on a later day, the pick is either the old pick or X. If it is the old pick, each of the three stops is either
//     the old game or X (and only the stop of X's kind can change). If X took the pick, the old pick is free again and
//     may take its own kind's stop; no other stop changes.
// And the order of every player-facing list only grows at the end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const { SMALL, LEFT } = await import('../experiments/small/catalog.js');
const marks = await import('../experiments/small/marks.js');
const { pickFor, threeFor } = marks;
const RANK_FROM = marks.RANK_FROM ?? '2026-12-07';

const days = (from, to) => { const out = []; for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10)); return out; };
const SPAN = days('2026-11-20', '2027-12-31');
const draw = () => SPAN.map(day => { const pick = pickFor(day); return { day, pick, three: threeFor(day) }; });

// What players saw: main's draw over the catalogue as it stood each day (read from git history on 2026-12-03, and
// computed by a separate copy of the old draw, not by marks.js). 2026-12-02 had three catalogues live (22 games until
// 08:17 UTC, 23 until 23:03, then 26); this keeps the 23-game day, live longest. 2026-12-03 on is main's 26-game draw,
// which stays until RANK_FROM so the change does not move a day already under way.
const SEEN = [
  ['2026-11-24', 'night-podwire', 'wild-pour night-sand thankful'],
  ['2026-11-25', 'night-bells', 'wild-pour night-splitlight night-saltplate'],
  ['2026-11-26', 'wild2-face-shift', 'wild-pour night-splitlight night-rubbing'],
  ['2026-11-27', 'night-rubbing', 'wild2-face-shift pitch thankful'],
  ['2026-11-28', 'ring', 'wild2-face-shift pitch night-saltplate'],
  ['2026-11-29', 'sling', 'night-podwire alibi night-rubbing'],
  ['2026-11-30', 'wild2-face-shift', 'harvest flock sling'],
  ['2026-12-01', 'pitch', 'fixit vine sling'],
  ['2026-12-02', 'duel', 'night-podwire advisors night-saltplate'],
  ['2026-12-03', 'fixit', 'wild-pour grapevine thankful'],
  ['2026-12-04', 'ducklings', 'harvest pitch thankful'],
  ['2026-12-05', 'ducklings', 'harvest vine thankful'],
  ['2026-12-06', 'night-podwire', 'duel borrowed thankful'],
];

// The ranked days played before the move of 2026-12-23, as main drew them, where one of the three was drawn.
const SEEN_RANKED = [
  ['2026-12-07', 'night-podwire', 'harvest night-channels thankful'],
  ['2026-12-08', 'pitch', 'wild-pour night-splitlight thankful'],
  ['2026-12-11', 'advisors', 'ducklings grapevine sling'],
  ['2026-12-14', 'ducklings', 'pair night-splitlight sling'],
  ['2026-12-15', 'wild2-face-shift', 'pair alibi night-saltplate'],
  ['2026-12-17', 'borrowed', 'harvest grapevine thankful'],
  ['2026-12-24', 'harvest', 'fixit night-splitlight thankful'],
  ['2026-12-25', 'fixit', 'duel ring thankful'],
  ['2026-12-26', 'flock', 'duel grapevine sling'],
];

test('the days players saw keep their pick and three', () => {
  assert.equal(RANK_FROM, '2026-12-07', 'the old draw ends after 2026-12-06; moving this moves those days');
  for (const [day, pick, three] of [...SEEN, ...SEEN_RANKED]) {
    assert.equal(pickFor(day).slug, pick, day + ' pick');
    assert.deepEqual(threeFor(day).map(game => game.slug), three.split(' '), day + ' three');
  }
});

test('every small game has a join day, and a game added later joins after the ones before it', () => {
  let last = '';
  for (const [i, game] of SMALL.entries()) {
    assert.match(game.joined ?? '', /^\d{4}-\d{2}-\d{2}$/, game.slug + ' joined');
    if (i >= KNOWN_SMALL.length) { assert.ok(game.joined >= last, `${game.slug} joined before a game listed ahead of it`); }
    if (game.joined > last) last = game.joined;
  }
});

test('every day draws one game of each kind, never the pick, all joined by that day', () => {
  for (const { day, pick, three } of draw()) {
    assert.deepEqual(three.map(game => game.kind), ['quick', 'think', 'calm'], day);
    assert.ok(!three.includes(pick), day);
    if (day >= '2026-11-24') for (const game of [pick, ...three]) assert.ok(game.joined <= day, `${day}: ${game.slug} joined ${game.joined}`);
  }
});

// Games that leave Pocket (catalog.js LEFT). The days before `left` are what players saw: putting the games back on the list
// for good changes none of them. From `left` on, only what a leaving game would have won moves.
test('a game that leaves changes no day before it leaves, and later days only where it was drawn', () => {
  const now = draw(), gone = new Set(LEFT), leaves = LEFT.map(game => game.left);
  const slugs = d => [d.pick, ...d.three].map(game => game.slug);
  assert.ok(LEFT.length && LEFT.every(game => /^\d{4}-\d{2}-\d{2}$/.test(game.left) && game.left > game.joined && !SMALL.some(s => s.slug === game.slug)));
  LEFT.forEach(game => { game.left = '9999-12-31'; });
  let stayed; try { stayed = draw(); } finally { LEFT.forEach((game, i) => { game.left = leaves[i]; }); }
  const last = [...leaves].sort().at(-1), first = [...leaves].sort()[0];
  let moved = 0;
  for (const [i, was] of stayed.entries()) {
    const is = now[i];
    if (is.day < first) { assert.deepEqual(slugs(is), slugs(was), is.day); continue; }
    if (is.day < last) continue;
    assert.ok(![is.pick, ...is.three].some(game => gone.has(game)), is.day + ' draws a game that left');
    if (!gone.has(was.pick)) assert.equal(is.pick, was.pick, is.day + ' pick');
    for (const [k, slot] of was.three.entries()) if (!gone.has(slot) && slot !== is.pick) assert.equal(is.three[k], slot, `${is.day} stop ${k}`);
    if (slugs(is).join() !== slugs(was).join()) moved++;
  }
  assert.ok(moved > 0, 'the leaving games were drawn on some day (else the test proves nothing)');
  for (const day of new Set(leaves)) { const d = stayed.find(x => x.day === day); assert.ok(![d.pick, ...d.three].some(game => gone.has(game)), `${day}: a leaving game is drawn on the day it leaves; choose another day`); }
});

// The known-bad case: on main before 2026-12-03 this fails (the old draw indexes over the whole list, so a new game moves
// every day, past ones included).
for (const kind of ['quick', 'think', 'calm']) for (const joined of ['2026-12-04', '2027-03-01']) {
  test(`appending a ${kind} game that joins ${joined} changes no day before it, and later days only by that game`, () => {
    const before = draw();
    const fake = { slug: `zz-fake-${kind}`, href: '/zz/', name: { en: 'Fake' }, line: { en: 'Fake' }, time: ['minutes', 3], kind, joined, players: 'solo' };
    SMALL.push(fake);
    let after, won = 0;
    try { after = draw(); } finally { SMALL.splice(SMALL.indexOf(fake), 1); }
    const from = joined > RANK_FROM ? joined : RANK_FROM;
    for (const [i, b] of before.entries()) {
      const a = after[i], at = b.day;
      if (at < from) { assert.equal(a.pick, b.pick, at + ' pick'); assert.deepEqual(a.three, b.three, at + ' three'); continue; }
      if (a.pick === fake) won++;
      if (a.three.includes(fake)) won++;
      assert.ok(a.pick === b.pick || a.pick === fake, at + ' pick is the old one or the new game');
      for (const [k, slot] of a.three.entries()) {
        const ok = slot === b.three[k] || slot === fake || (a.pick === fake && slot === b.pick);
        assert.ok(ok, `${at} stop ${k}: ${b.three[k].slug} became ${slot.slug}`);
      }
    }
    assert.ok(won > 0, 'the new game is drawn on some day (else the test proves nothing)');
  });
}

// ---------- order: lists only grow at the end ----------
// Every entry must be here, in order. A new entry goes at the end here too. Body Defense and Intern to CEO moved from
// the small list to the main list on 2026-12-04 UTC. Their old catalogue positions still contribute to the legacy draw.
// Two Advisors, Know Each Other and Thankful Garden moved the same way on 2026-12-23 (catalog.js LEFT).
// Fix-It Stall left on 2026-12-23 (owner: delete it), drawn through 2026-12-25.
// On 2026-12-13 The Fox took Intern’s main slot. The historical small-game draw stays unchanged.
const KNOWN_SMALL = ['night-bells', 'wild-pour', 'night-podwire', 'wild2-face-shift', 'night-channels', 'night-sand', 'night-splitlight', 'ring', 'pitch', 'night-saltplate', 'night-rubbing', 'ducklings', 'harvest', 'duel', 'alibi', 'grapevine', 'borrowed', 'flock', 'sling', 'vine', 'bucketline'];
const KNOWN_MAIN = ['/lantern/', '/ant-promotion/', '/kitchen/', '/haul/', '/cinderhill/', '/exile/', '/crumbwar/', '/defence/', '/fox/', '/murmur/', '/stairwell/', '/watch/', '/pass/', '/glance/', '/rope/', '/advisors/', '/pair/', '/small/thankful/'];
const KNOWN_DAILIES = ['lantern', 'grapevine', 'harvest', 'flock', 'vine', 'sling', 'night-bells', 'wild2-face-shift', 'wild-pour'];
const KNOWN_BOARD_DAILY = ['lantern-daily', 'sling-daily'];
const KNOWN_CLUB = ['lantern-daily', 'sling-daily'];

// Known entries keep their order; one that is gone must be gone on purpose (a removal plan, AGENTS.md); new ones follow.
function growsAtEnd(now, known, what) {
  for (const x of now) assert.ok(known.includes(x), `${what}: ${x} is not in this test's list; add it at the end`);
  const kept = known.filter(x => now.includes(x));
  assert.deepEqual(now.slice(0, kept.length), kept, `${what}: a known entry moved, or a new one was put ahead of it`);
}

test('the small games, main games and dailies keep their order and only grow at the end', async () => {
  growsAtEnd(SMALL.map(game => game.slug), KNOWN_SMALL, 'experiments/small/catalog.js SMALL');
  const { MAIN } = await import('../experiments/experiments/catalog.js');
  growsAtEnd(MAIN.map(([href]) => href), KNOWN_MAIN, 'experiments/experiments/catalog.js MAIN');
  const { DAILIES } = await import('../experiments/today/dailies.js');
  growsAtEnd(DAILIES.map(d => d.slug), KNOWN_DAILIES, 'experiments/today/dailies.js DAILIES');
  const board = readFileSync(new URL('../workers/lab-ai/src/board.mjs', import.meta.url), 'utf8');
  growsAtEnd(JSON.parse(/export const DAILY = (\[[^\]]*\])/.exec(board)[1].replaceAll("'", '"')), KNOWN_BOARD_DAILY, 'workers/lab-ai/src/board.mjs DAILY');
  const clubs = readFileSync(new URL('../experiments/today/clubs.js', import.meta.url), 'utf8');
  growsAtEnd(JSON.parse(/export const CLUB_GAMES = (\[[^\]]*\])/.exec(clubs)[1].replaceAll("'", '"')), KNOWN_CLUB, 'experiments/today/clubs.js CLUB_GAMES');
});

test('the order check catches a moved game', () => {
  const moved = [...KNOWN_SMALL]; moved.push(moved.splice(moved.indexOf('sling'), 1)[0]);
  assert.throws(() => growsAtEnd(moved, KNOWN_SMALL, 'moved'));
  assert.throws(() => growsAtEnd(['zz-new', ...KNOWN_SMALL], KNOWN_SMALL, 'inserted'));
  assert.throws(() => growsAtEnd([...KNOWN_SMALL, 'zz-new'], KNOWN_SMALL, 'appended but not listed'));
  assert.doesNotThrow(() => growsAtEnd([...KNOWN_SMALL, 'zz-new'], [...KNOWN_SMALL, 'zz-new'], 'appended and listed'));
  assert.doesNotThrow(() => growsAtEnd(KNOWN_SMALL.filter(x => x !== 'ring'), KNOWN_SMALL, 'removed'));
});

// ---------- per-game dailies (2026-12-03) ----------
// The invariant for a daily that draws from a content list (experiments/kit/daily.js): append an entry, with a step that
// dates it, and every day before that date is unchanged, from 2026-11-20 through 2027-12-31; the new entry is drawn on some
// day from its date on. A daily made by a generator (no list) is pinned to what it gave on days players saw. Pins come
// from the code live on each day: each value below was computed by main as of 2026-12-03 and by main as of the end of that
// day (git history), and by main as of its start where that code could run (not for 2026-11-24 and 11-25, nor before a
// game's daily existed); they agreed. 2026-12-03 is today's draw, matched against main at its start. Days that did not
// agree changed before this test existed (experiments/small/NOTES.md, "Stable dailies"). A pin that fails means a past day changed: keep the old behaviour for
// days before a dated switch (as Pour's TARGETS_FROM or Vine's DAILY_FAIR_FROM do) instead of moving the pin.
//
// On main before this change, appending to Pour's TARGETS, Harvest's SHAPES, Saltplate's DAILY_POOL, Carbon Cabinet's
// PLATES, Podwire's plates or Fix-It's KINDS changed days before the new entry's date (the known-bad case).
const fnvHex = t => { let h = 2166136261; for (const c of String(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16); };
// Trig results differ in the last bit between macOS arm64 and Linux x64, so every hash rounds numbers first. The pins
// below were rehashed this way on 2026-12-03 after the raw hashes matched them on macOS.
const round = (k, x) => typeof x === 'function' ? undefined : typeof x === 'number' && !Number.isInteger(x) ? Number(x.toPrecision(9)) : x;
const hashOf = v => fnvHex(JSON.stringify(v, round));
const hashRound = hashOf;
const bells = await import('../experiments/small/night-bells/sim.js');
const pourDaily = await import('../experiments/small/wild-pour/daily.js'), pourSim = await import('../experiments/small/wild-pour/sim.js');
const harvest = await import('../experiments/harvest/sim.js');
const flock = await import('../experiments/flock/sim.js');
const face = await import('../experiments/small/wild2-face-shift/booth.js');
const salt = await import('../experiments/small/night-saltplate/sim.js');
const rubbing = await import('../experiments/small/night-rubbing/plates.js');
const podwire = await import('../experiments/small/night-podwire/sim.js');
const split = await import('../experiments/small/night-splitlight/daily.js');
const fixit = await import('../experiments/fixit/sim.js');
const sling = await import('../experiments/sling/sim.js');
const shadowRooms = await import('../experiments/shadow/rooms.js'), shadowDaily = await import('../experiments/shadow/daily.js');
const bots = await import('../workers/lab-ai/src/bots.mjs');
const grape = await import('../experiments/grapevine/sim.js');
const borrowed = await import('../experiments/borrowed/sim.js');
const ducklings = await import('../experiments/ducklings/sim.js');
const ring = await import('../experiments/small/ring/sim.js');
const pitch = await import('../experiments/small/pitch/sim.js');
const vineGardener = await import('../experiments/vine/gardener.js'), vineSim = await import('../experiments/vine/sim.js');
const alibi = await import('../experiments/alibi/sim.js');
const channels = await import('../experiments/small/night-channels/sim.js');
const thankful = await import('../experiments/small/thankful/sim.js');
const sandBeds = await import('../experiments/small/night-sand/beds.js'), sandSim = await import('../experiments/small/night-sand/sim.js');

// The day's draw, as each page makes it (the page's own seed where the page holds it: fixit/main.js, flock/main.js,
// ducklings/index.html, ring/main.js RULES, borrowed/index.html). Each falls back to main's old code where a helper is new.
const fixitSeed = fixit.dailySeed ?? (d => { let h = 2166136261; for (const ch of 'fixit-daily-' + d) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; });
const fixitJobs = fixit.dailyJobs ?? (() => fixit.KINDS);
// The page deals the daily through dailyOptions, which carries the dated rule switches (DAILY_STEADY_FROM, lab-2de).
const fixitDaily = fixit.dailyOptions ?? (d => ({ seed: fixitSeed(d), unlocked: fixitJobs(d), two: true }));
const flockLevel = d => (flock.dailyEvening ? flock.dailyEvening(d).level : 2 + Math.floor(Date.parse(d) / 864e5) % (flock.LIMIT_LEVEL - 1));
const duckSeed = day => { let h = 2166136261; for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const ymd = d => d.split('-').map(Number);
const freshSling = () => sling.keepDaily({ daily: 'none', id: 'daily', platforms: [] }); // forget the garden kept in memory
const FP = {
  bells: d => { const s = bells.dailySpec(d); return hashOf(s) + ' ' + s.idea; },
  pour: d => { const p = pourDaily.dailyPour(new Date(d + 'T12:00:00Z')); return hashOf(p) + ' ' + p.target + ' ' + hashOf(pourSim.create(p.level, p.seed, { target: p.target })); },
  harvest: d => { const L = harvest.dailyLevel(harvest.dateSeed(d), { pace: 1, date: d }); return hashOf(L) + ' ' + L.shape + ' ' + L.dir; },
  flock: d => { const lv = flockLevel(d); return lv + ' ' + hashRound(flock.createGame(lv, Number(d.replaceAll('-', '')), { pace: 'standard' })); },
  face: d => hashOf(face.dailyRungs(d)) + ' ' + face.dailyRungs(d)[0].pool.join('/') + ' ' + hashOf(face.createBooth({ mode: 'daily', day: d })),
  salt: d => { const s = salt.dailySpec(d); return s.shape + '/' + s.mode + ' ' + hashOf(s); },
  rubbing: d => { const s = rubbing.dailySpec(d); return s.plate + '/' + s.kind + ' ' + hashOf(s); },
  podwire: d => { const x = podwire.daily(d); return x.level + ' ' + x.seed + ' ' + hashOf(podwire.create(x.level, x.seed, { spread: x.spread })); },
  split: d => { const L = split.dailyLevel(d); return L.family + ' ' + hashOf(L); },
  fixit: d => { const s = fixit.create({ ...fixitDaily(d), hearts: 3, day: fixit.DAY }); for (let i = 0; i < 600; i++) fixit.step(s, fixit.DT ?? 1 / 60); return hashOf({ q: s.queue, c: s.cust, reps: s.reps, rep: s.rep, served: s.served, lost: s.lost, r: s.r }); },
  sling: d => { freshSling(); return hashOf(sling.daily(d)); },
  lantern: d => JSON.stringify(bots.lanternBots(d).map(r => r.s)),
  grape: d => { const [y, m, dd] = ymd(d), seed = grape.dailySeed(y, m, dd); return [0, 1, 2, 3].map(t => hashOf(grape.daily(seed, null, t))).join(' '); },
  borrowed: d => { const [y, m, dd] = ymd(d); return hashOf(borrowed.newRun(borrowed.dailySeed(y, m, dd), { lies: true })); },
  ducklings: d => hashOf(ducklings.create({ endless: true, seed: duckSeed(d) })),
  ring: d => hashOf(ring.create(ring.dailySeed(d), { fair: true, relight: true, lift: true, night: 0, mode: 'night' })),
  pitch: d => hashOf(pitch.daily(d)),
  vine: d => String(vineGardener.dailyBedSeed(vineSim, d)),
  alibi: d => hashOf(alibi.dailyCase(d)) + ' ' + hashOf(alibi.dailyCase(d, true)),
  channels: d => hashOf(channels.create(1, d)),
  thankful: d => thankful.TRAY.map(k => thankful.species(d, k)).join(','),
  // Night Sand's bed of the day: its descriptor, then the grid the sim builds from it (sand and walls, cell by cell).
  sand: d => { const b = sandBeds.dailyBed(d), s = sandSim.create(b.level, b.seed, { bed: b }); return b.kind + ' ' + hashOf(b) + ' ' + fnvHex(s.cells.join('')) + ' ' + fnvHex(s.walls.join('')); },
};
// Vine: from main on 2026-12-03 only, not checked against older code (its daily's seed moved into gardener.js that day,
// PR 732, which says it kept these days);
// flock and fixit: today's run only, as their sims changed on 2026-12-02; Flock's evening numbers back to 2026-11-25.
const PINS = {
  bells: { '2026-11-25': '10ecbd32 handstroke', '2026-11-27': 'f6e273b0 chain', '2026-11-30': '39949943 muffled', '2026-12-02': '5c9b05e handstroke', '2026-12-03': '9ed19421 chain' },
  pour: { '2026-11-25': 'fc35d951 undefined 69850808', '2026-11-27': '8d870552 undefined 49e77d3f', '2026-11-30': 'af94ca12 undefined 31ec1c2e', '2026-12-02': 'f40dc6b4 undefined e55b488b', '2026-12-03': 'e6fe6751 41 fa525524' },
  harvest: { '2026-11-30': 'b7a14d95 oval w', '2026-12-01': 'b15a3d13 two e', '2026-12-02': '53fc3ba6 L e', '2026-12-03': 'e1e36081 diamond e' },
  flock: { '2026-12-03': '6 68b25c20' },
  face: { '2026-11-25': 'a2bd639b owl/pinch/snooty/happy/happy 8743e3d0', '2026-11-27': 'cc73e149 yawn/mouse/squash/owl/squash 21e4824e', '2026-11-30': '6e318eec sour/snooty/mouse/pig/startled 5dd2575e', '2026-12-02': 'c6ec0dfe happy/sour/cat/dog/sleepy e04854b6', '2026-12-03': 'ae18d9fd bunny/startled/cat/smug/startled 1b46b2c5' },
  salt: { '2026-11-25': 'violin/v-cross b0b8502b', '2026-11-27': 'triangle/t2 fef7131f', '2026-11-30': 'triangle/t6 b7d3d5d2', '2026-12-02': 'violin/v-arch 8ea27191', '2026-12-03': 'triangle/t3 74aff1dd' },
  rubbing: { '2026-11-25': 'juvenile/glaze 45ca1834', '2026-11-27': 'scallop/lead 985bb21f', '2026-11-30': 'brittle/lead 41fc054d', '2026-12-02': 'trilobite/glaze b4f59fdb', '2026-12-03': 'fern/lead 81e7bd01' },
  podwire: { '2026-11-25': '17 3051244979 c277c759', '2026-11-27': '18 579542012 2d8a5b37', '2026-11-30': '17 3475491073 e824044f', '2026-12-02': '9 2780094083 e548d7a4', '2026-12-03': '9 667818773 e35de193' },
  split: { '2026-11-25': 'slide deb223fa', '2026-11-27': 'grating 536cbb45', '2026-11-30': 'slide ab8ec2c8', '2026-12-02': 'lamps b36dac8d' },
  fixit: { '2026-12-03': '89ff46a9' },
  sling: { '2026-11-30': 'd162d648', '2026-12-01': '89d4126d', '2026-12-02': '736c4c42' },
  lantern: { '2026-12-01': '[287,613,263]', '2026-12-02': '[259,412,806]' },
  grape: { '2026-11-24': '42b4598c 397b0094 95718d52 3e63be0c', '2026-11-27': 'f1df25be e3d31d66 6b66b7dc d0ce73b6', '2026-11-29': '4dedfe49 4d00b0a3 2a92a5ca d3bc449f', '2026-12-02': '4a330635 d8be5bea cf3f71a5 86da8636' },
  borrowed: { '2026-11-30': 'f4e94dbb', '2026-12-01': 'a176373a', '2026-12-02': 'b9f3177f' },
  ducklings: { '2026-11-27': 'fc707df0', '2026-11-30': '5b2b0aa9', '2026-12-01': 'db3a0d70', '2026-12-02': 'e2953321' },
  ring: { '2026-11-27': '95e59ec5', '2026-11-29': '2f448788', '2026-11-30': 'f388fe5d', '2026-12-02': '4cbda7ae' },
  pitch: { '2026-11-25': 'fcb1df94', '2026-11-27': 'c643f205', '2026-11-30': '607fda18', '2026-12-02': '503b1ddd' },
  vine: { '2026-11-24': '20269043', '2026-11-28': '20269047', '2026-12-02': '20261202', '2026-12-03': '20261203' },
  alibi: { '2026-11-24': '9109e58b 5321da8e', '2026-11-27': '81c27a8a d5cac203', '2026-11-29': '5468cd55 910c6a23', '2026-12-02': '79f0007c 28f28edf' },
  channels: { '2026-11-25': '8133eb20', '2026-11-27': 'e96c56b8', '2026-11-30': '5027ca15', '2026-12-02': '277432ec' },
  thankful: { '2026-11-25': 'barley,forgetmenot,tulip,aster,sweetpea,rose,lily,lotus,lavender,blossom,dandelion,starflower', '2026-11-27': 'wheat,muscari,hollyhock,daisy,zinnia,camellia,snowdrop,primrose,lupin,sprig,marigold,allium', '2026-11-30': 'wheat,muscari,hollyhock,daisy,zinnia,camellia,snowdrop,primrose,lupin,sprig,marigold,allium', '2026-12-02': 'oats,bluebell,crocus,gerbera,cosmos,peony,iris,moonflower,foxglove,fern,sunflower,passionflower' },
  // Night Sand's bed of the day, added 2026-12-23 with the mode itself (its first day is 2026-12-23).
  sand: { '2026-12-23': 'seed a8f0d79 65efb8af fec98cb1', '2026-12-24': 'sieve 2d72caa7 8bc744f5 1fc5f9d4', '2026-12-25': 'lamp dae9060e 5181dd7e 6629d1f1', '2026-12-26': 'lamp 94057014 f3f0540f fec98cb1', '2026-12-28': 'pile 7fe9089c 44f799ce fec98cb1', '2027-01-01': 'lamp 190da34c 4dcf5c3 6629d1f1' },
};
const FLOCK_EVENINGS = { '2026-11-25': 17, '2026-11-27': 19, '2026-11-30': 3, '2026-12-02': 5 };

test('every daily keeps what players saw on the pinned days', () => {
  for (const [name, pins] of Object.entries(PINS)) for (const [day, value] of Object.entries(pins)) assert.equal(FP[name](day), value, `${name} on ${day}`);
  for (const [day, n] of Object.entries(FLOCK_EVENINGS)) assert.equal(flockLevel(day), n, `flock evening on ${day}`);
});

// Each list a daily draws from: the list, its steps (kit/daily.js), an entry no real list has, how to see the entry was
// drawn, and the draw. `days` thins the span for a slow draw. A list with no entries to add (Flock's evening range, Sling's
// grade) has only steps: the fake step widens or moves the range.
const ALL_DAYS = days('2026-11-20', '2027-12-31');
const every = n => ALL_DAYS.filter((_, i) => i % n === 0 || ALL_DAYS[i] === '2026-12-09' || ALL_DAYS[i] === '2026-12-10');
const LISTS = [
  { name: 'Night Bells DAILY_IDEAS', list: bells.DAILY_IDEAS, steps: bells.IDEA_STEPS, fake: { gust: { every: 5, push: .2 }, idea: 'zz-fake' }, draw: d => JSON.stringify(bells.dailySpec(d)), won: d => bells.dailySpec(d).idea === 'zz-fake' },
  { name: 'Pour TARGETS', list: pourDaily.TARGETS, steps: pourDaily.TARGET_STEPS, fake: 99, draw: FP.pour, won: d => pourDaily.dailyPour(new Date(d + 'T12:00:00Z')).target === 99 },
  { name: 'Harvest DIRS', list: harvest.DIRS, steps: harvest.DIR_STEPS, fake: 'zz', draw: FP.harvest, won: d => FP.harvest(d).endsWith(' zz') },
  { name: 'Harvest SHAPES', list: harvest.SHAPES, steps: harvest.SHAPE_STEPS, fake: 'zz-fake', draw: FP.harvest, won: d => FP.harvest(d).endsWith('zz-fake ' + FP.harvest(d).split(' ').pop()) },
  { name: 'Flock evenings', steps: flock.DAILY_EVENINGS, step: 20, draw: FP.flock, won: d => flockLevel(d) === 21 },
  { name: 'Face Shift DAILY_MODS', list: face.DAILY_MODS, steps: face.MOD_STEPS, fake: 'zz-fake', draw: d => JSON.stringify(face.dailyRungs(d)), won: d => face.dailyRungs(d)[0].mods.includes('zz-fake') },
  { name: 'Face Shift DAILY_NAMES', list: face.DAILY_NAMES, steps: face.NAME_STEPS, fake: 'owl', draw: d => JSON.stringify(face.dailyRungs(d)), won: d => true },
  { name: 'Saltplate DAILY_POOL', list: salt.DAILY_POOL, steps: salt.POOL_STEPS, fake: ['violin', 'v-waist'], draw: FP.salt, won: d => salt.dailySpec(d).mode === 'v-waist' },
  { name: 'Carbon Cabinet PLATES', list: rubbing.PLATES, steps: rubbing.PLATE_STEPS, fake: { ...rubbing.PLATES[0], id: 'zz-fake' }, draw: FP.rubbing, won: d => rubbing.dailySpec(d).plate === 'zz-fake' },
  { name: 'Carbon Cabinet DAILY_KINDS', list: rubbing.DAILY_KINDS, steps: rubbing.KIND_STEPS, fake: { kind: 'zz-fake', radius: 18, goal: 0.8 }, draw: FP.rubbing, won: d => rubbing.dailySpec(d).kind === 'zz-fake' },
  // Podwire's daily never draws plate I, so its count is the plates after the first.
  { name: 'Podwire plates', list: podwire.plates, steps: podwire.DAILY_PLATES, less: 1, fake: podwire.plates.at(-1), draw: d => JSON.stringify(podwire.daily(d)), won: d => podwire.daily(d).level === podwire.plates.length },
  { name: 'Splitlight FAMILIES', list: split.FAMILIES, steps: split.FAMILY_STEPS, fake: r => ({ ...split.FAMILIES[1](r), family: 'zz-fake' }), draw: FP.split, won: d => split.dailyLevel(d).family === 'zz-fake', days: every(9) },
  { name: 'Splitlight CUTS', list: split.CUTS, steps: split.CUT_STEPS, fake: [3, 118, 236], draw: FP.split, won: d => JSON.stringify(split.dailyLevel(d)).includes('[3,118,236]'), days: every(9) },
  // A job the sim can make, listed twice: drawn twice as often from its day.
  { name: 'Fix-It KINDS', list: fixit.KINDS, steps: fixit.DAILY_JOBS, fake: 'screw', draw: d => fixitJobs(d).join() + ' ' + hashOf(fixit.create({ ...fixitDaily(d), hearts: 3, day: fixit.DAY })), won: d => fixitJobs(d).length > fixit.KINDS.length - 1 },
  { name: 'Shadow DAILY', list: shadowRooms.DAILY, steps: shadowRooms.DAILY_STEPS, fake: 'K.D/S.d;b2l5r3', draw: shadowDaily.dailyText, won: d => shadowDaily.dailyText(d) === 'K.D/S.d;b2l5r3' },
  { name: 'Sling grade', steps: sling.DAILY_PROGRESS, step: 21, draw: FP.sling, won: () => true, days: ['2026-11-30', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2027-05-31', '2027-06-01', '2027-06-02'] },
];
const lengthOf = c => c.list ? c.list.length : null;

test('every daily list is counted whole by its last step, and the counted part keeps its order and content', () => {
  for (const c of LISTS) {
    assert.ok(Array.isArray(c.steps) && c.steps[0][0] === '', `${c.name}: steps start with ['', n] (kit/daily.js)`);
    for (let i = 1; i < c.steps.length; i++) assert.ok(c.steps[i][0] > c.steps[i - 1][0] && /^\d{4}-\d{2}-\d{2}$/.test(c.steps[i][0]), `${c.name}: steps in date order`);
    if (c.list) assert.equal(c.steps.at(-1)[1], c.list.length - (c.less ?? 0), `${c.name}: an entry appended without a step is never drawn; add a dated step`);
  }
  // The counted part of each list as it stood on 2026-12-03. A change here moves past days: undo it, or put it behind a
  // dated switch and say so in the game's NOTES.
  const seen = Object.fromEntries(LISTS.filter(c => c.list).map(c => [c.name, fnvHex(c.list.slice(0, c.steps[0][1] + (c.less ?? 0)).map(x => typeof x === 'function' ? x.toString() : JSON.stringify(x, round)).join('\n'))]));
  assert.deepEqual(seen, {
    'Night Bells DAILY_IDEAS': '79ce5dd4', 'Pour TARGETS': 'cc5d90e4', 'Harvest SHAPES': '6bbdea51', 'Harvest DIRS': 'e20f0073', 'Face Shift DAILY_MODS': '71c4f173',
    'Face Shift DAILY_NAMES': 'b994fb45', 'Saltplate DAILY_POOL': '4118bc90', 'Carbon Cabinet PLATES': '29e1afc1', 'Carbon Cabinet DAILY_KINDS': '95104328',
    'Podwire plates': '829f4f05', 'Splitlight FAMILIES': '96de0c87', 'Splitlight CUTS': '810f89f5', 'Fix-It KINDS': '15e5b256', 'Shadow DAILY': '690f87fd',
  });
});

for (const c of LISTS) for (const added of ['2026-12-10', '2027-06-01']) {
  test(`${c.name}: an entry added for ${added} changes no day before it`, () => {
    const span = c.days ?? ALL_DAYS, before = span.map(d => c.draw(d));
    if (c.list) c.list.push(c.fake);
    if (c.steps) c.steps.push([added, c.list ? c.list.length - (c.less ?? 0) : c.step]);
    let after, won = 0;
    try { after = span.map(d => c.draw(d)); for (const d of span) if (d >= added && c.won(d)) won++; }
    finally { if (c.list) c.list.pop(); if (c.steps) c.steps.pop(); if (c.name === 'Sling grade') freshSling(); }
    for (const [i, d] of span.entries()) if (d < added) assert.equal(after[i], before[i], `${d} changed when an entry was added for ${added}`);
    assert.ok(won > 0 && span.some((d, i) => d >= added && after[i] !== before[i]), 'the new entry is drawn from its day on (else the test proves nothing)');
  });
}
