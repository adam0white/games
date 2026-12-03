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
const { SMALL } = await import('../experiments/small/catalog.js');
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

test('the days players saw keep their pick and three', () => {
  assert.equal(RANK_FROM, '2026-12-07', 'the old draw ends after 2026-12-06; moving this moves those days');
  for (const [day, pick, three] of SEEN) {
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
// Each list as it stood on 2026-12-03. Every entry must be here, in order: adding one, add it at the end here too.
const KNOWN_SMALL = ['night-bells', 'wild-pour', 'night-podwire', 'wild2-face-shift', 'night-channels', 'night-sand', 'night-splitlight', 'ring', 'pitch', 'night-saltplate', 'night-rubbing', 'thankful', 'fixit', 'ducklings', 'harvest', 'duel', 'alibi', 'grapevine', 'borrowed', 'flock', 'advisors', 'defence', 'pair', 'intern', 'sling', 'vine'];
const KNOWN_MAIN = ['/lantern/', '/ant-promotion/', '/kitchen/', '/haul/', '/cinderhill/', '/exile/', '/crumbwar/'];
const KNOWN_DAILIES = ['lantern', 'grapevine', 'harvest', 'flock', 'vine', 'sling', 'night-bells', 'wild2-face-shift', 'wild-pour'];
const KNOWN_BOARD_DAILY = ['lantern-daily', 'sling-daily'];
const KNOWN_CLUB = ['lantern-daily'];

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
