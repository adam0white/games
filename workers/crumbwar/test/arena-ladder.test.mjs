import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup, eloDelta } from './helpers/arena.mjs';
import { expectedRankedDelta } from '../loadtest/arena-round-robin.mjs';
import legacyCalibration from '../calibration/haul-bots-3.json' with { type: 'json' };

test('Elo uses the 400 point logistic curve and a fixed K of 32', () => {
  assert.equal(eloDelta(1500, 1500, 1), 16);
  assert.equal(eloDelta(1500, 1500, 0), -16);
  assert.equal(eloDelta(1500, 1500, 0.5), 0);
  assert.equal(eloDelta(1500, 1900, 1), 29);
  assert.equal(eloDelta(1900, 1500, 1), 3);
  assert.equal(eloDelta(1500, 1900, 0.5), 13);
});

test('settlement survives restart, lost acknowledgment and duplicate delivery during the next match', t => {
  const { arena, ids, make, lobby, pair } = setup(t);
  const claim = pair(0, 1);
  assert.equal(arena.start(claim), true);
  const outcome = { reason: 'horn', winner: claim.players.indexOf(ids[0]) };
  assert.deepEqual(arena.settle(claim, outcome), { ok: true, applied: true });
  const next = pair(0, 2);
  const recovered = make();
  assert.deepEqual(recovered.settle(claim, outcome), { ok: true, applied: false });
  assert.deepEqual(recovered.settle(claim, { ...outcome, winner: 1 - outcome.winner }), { ok: false, applied: false });
  const status = lobby(0);
  assert.equal(status.match.id, next.id);
  assert.equal(status.profile.rating, 1516);
  assert.equal(status.profile.games, 1);
  assert.equal(status.recent.length, 1);
  assert.deepEqual([status.recent[0].result, status.recent[0].delta], ['win', 16]);
  assert.equal(lobby(1).profile.rating, 1484);
  assert.equal(lobby(1).profile.games, 1);
});

test('storage failure after the first Elo write rolls everything back and the retry succeeds once', t => {
  const { arena, db, ids, pair, lobby } = setup(t);
  const claim = pair(0, 1);
  arena.start(claim);
  // Install a fault on the second rating UPDATE. The first player has already gained 16.
  db.exec(`CREATE TRIGGER fail_second_rating BEFORE UPDATE OF rating ON players
    WHEN NEW.rating < OLD.rating BEGIN SELECT RAISE(ABORT, 'injected write failure'); END;`);
  const outcome = { reason: 'forfeit', winner: 0 };
  assert.throws(() => arena.settle(claim, outcome), /injected write failure/);
  for (const p of [0, 1]) {
    const status = lobby(p);
    assert.equal(status.profile.rating, 1500);
    assert.equal(status.profile.games, 0);
    assert.equal(status.recent.length, 0);
    assert.equal(status.match.id, claim.id);
  }
  db.exec('DROP TRIGGER fail_second_rating');
  assert.equal(arena.settle(claim, outcome).applied, true);
  assert.equal(arena.settle(claim, outcome).applied, false);
  assert.equal(lobby(ids.indexOf(claim.players[0])).profile.rating, 1516);
});

test('ranked admission requires the bound roster, ruleset, season and a fresh claim', t => {
  const { arena, advance, pair, lobby, ids } = setup(t);
  const c = pair(0, 1);
  assert.equal(arena.roster(c.id, ids[2]), null);
  assert.deepEqual(arena.roster(c.id, ids[1]), c);
  for (const change of [{ players: [...c.players].reverse() }, { pool: 'different' }, { season: '' }, { kind: 'invite' }]) {
    assert.equal(arena.start({ ...c, ...change }), false);
    assert.equal(arena.settle({ ...c, ...change }, { reason: 'void', winner: null }).ok, false);
  }
  assert.equal(arena.settle(c, { reason: 'horn', winner: 1 }).ok, false);
  advance(57_000);
  assert.equal(arena.start(c), false);
  assert.equal(lobby(0).match, null);
  assert.equal(lobby(1).profile.games, 0);
  assert.equal(lobby(1).recent[0].result, 'void');
  assert.deepEqual(arena.settle(c, { reason: 'void', winner: null }), { ok: true, applied: false });
});

test('started claims do not expire while the match retries a committed result', t => {
  const { arena, pair, lobby, advance, ids } = setup(t);
  const c = pair(0, 1);
  assert.equal(arena.start(c), true);
  advance(5 * 60_000);
  assert.deepEqual(arena.roster(c.id, ids[0]), c);
  assert.equal(lobby(1, 'practice').status, 409);
  assert.equal(lobby(0, 'join').match.id, c.id);
  assert.equal(arena.start(c), true);
  assert.equal(arena.settle(c, { reason: 'horn', winner: null }).applied, true);
  assert.equal(lobby(0).recent[0].result, 'draw');
  assert.equal(lobby(1).profile.games, 1);
  assert.equal(arena.start(c), false);
  assert.deepEqual(arena.roster(c.id, ids[0]), c);
});

test('fresh players stay queued until both rating bands widen; decline preserves priority', t => {
  const { db, ids, lobby, advance } = setup(t);
  lobby(0);
  db.prepare('UPDATE players SET rating=1750 WHERE id=?').run(ids[0]);
  assert.equal(lobby(0, 'join').queued, true);
  advance(6000);
  assert.equal(lobby(1, 'join').queued, true);
  advance(10_000);
  const offer = lobby(0);
  assert.equal(offer.waitMs, 16_000);
  assert.equal(offer.botOffered, true);
  assert.equal(lobby(0, 'join').waitMs, offer.waitMs);
  assert.equal(lobby(1).queued, true, "a live page keeps polling its ticket");
  advance(11_000);
  const matched = lobby(0);
  assert.equal(matched.queued, false);
  assert.equal(matched.match.id, lobby(1).match.id);
});

test('unattended queue tickets expire and never pair or start a fallback game', t => {
  const { lobby, advance } = setup(t);
  lobby(0, 'join');
  advance(38_000);
  assert.equal(lobby(1, 'join').queued, true);
  assert.equal(lobby(0).queued, false);
  assert.equal(lobby(0, 'fallback').status, 409);
  assert.equal(lobby(1, 'cancel').queued, false);
});

test('practice is immediately available, and fallback atomically takes a waiting ticket', t => {
  const { arena, lobby, ids, advance } = setup(t);
  const instant = lobby(0, 'practice').match;
  assert.equal(instant.kind, 'practice');
  assert.equal(lobby(0, 'practice').match.id, instant.id);
  lobby(1, 'join');
  assert.equal(lobby(1, 'fallback').status, 409);
  advance(19_000);
  assert.equal(lobby(1).botOffered, true);
  const accepted = lobby(1, 'fallback');
  assert.equal(accepted.queued, false);
  assert.equal(accepted.match.kind, 'practice');
  const c = arena.roster(accepted.match.id, ids[1]);
  assert.deepEqual(c.players, [ids[1], null]);
  assert.equal(arena.roster(c.id, ids[3]), null);
  assert.equal(lobby(2, 'join').queued, true);
  assert.equal(lobby(1, 'fallback').match.id, accepted.match.id);
  arena.start(c);
  arena.settle(c, { reason: 'horn', winner: 1 });
  assert.equal(lobby(1).profile.games, 0);
  assert.equal(lobby(1).recent[0].delta, 0);
  assert.equal(lobby(1).profile.rating, 1500);
});

test('a human assignment that wins the race with fallback is returned to both guests', t => {
  const { lobby, advance } = setup(t);
  lobby(0, 'join');
  advance(19_000);
  assert.equal(lobby(0).botOffered, true);
  const human = lobby(1, 'join').match;
  assert.deepEqual(lobby(0, 'fallback').match, human);
  assert.equal(human.kind, 'ranked');
});

test('invites are single-claim, self-claim is refused, retries preserve seats and Elo stays fixed', t => {
  const { arena, lobby, ids } = setup(t);
  const invite = lobby(0, 'invite').invite;
  assert.deepEqual(lobby(0, 'invite').invite, invite);
  assert.equal(lobby(0, 'join').status, 409);
  assert.equal(lobby(0, 'claim', invite).status, 409);
  const match = lobby(1, 'claim', invite).match;
  assert.equal(match.kind, 'invite');
  assert.equal(lobby(2, 'claim', invite).status, 409);
  assert.deepEqual(lobby(1, 'claim', invite).match, match);
  assert.deepEqual(lobby(0).match, match);
  assert.equal(lobby(0).invite, null);
  const c = arena.roster(match.id, ids[1]);
  arena.start(c);
  arena.settle(c, { reason: 'forfeit', winner: 1 });
  for (const p of [0, 1]) {
    const status = lobby(p);
    assert.equal(status.profile.rating, 1500);
    assert.equal(status.profile.games, 0);
    assert.equal(status.recent[0].kind, 'invite');
    assert.equal(status.recent[0].delta, 0);
  }
  assert.equal(lobby(2, 'claim', invite).status, 409);
});

test('F4: a late Cancel Invite removes only the invite it names, never a newer ticket or invite', t => {
  const { lobby } = setup(t);
  const first = lobby(0, 'invite').invite.token;
  lobby(0, 'cancel', { invite: first });
  assert.equal(lobby(0, 'join').queued, true);
  // Tab B's Cancel Invite for the first invite arrives now.
  assert.equal(lobby(0, 'cancel', { invite: first }).queued, true);
  assert.equal(lobby(0, 'cancel', { queue: true }).queued, false);
  const second = lobby(0, 'invite').invite.token;
  assert.equal(lobby(0, 'cancel', { invite: first }).invite.token, second);
  assert.equal(lobby(0, 'cancel', { queue: true }).invite.token, second, 'Leave Queue keeps an invite');
  assert.equal(lobby(0, 'cancel', { invite: second }).invite, null);
  // A cached page that names nothing still cancels both, as before.
  lobby(0, 'invite');
  assert.equal(lobby(0, 'cancel').invite, null);
});

test('expired and revoked invites cannot reserve either player', t => {
  const { lobby, advance } = setup(t);
  const expired = lobby(0, 'invite').invite;
  advance(380_000);
  assert.equal(lobby(1, 'claim', expired).status, 409);
  assert.equal(lobby(0).invite, null);
  const revoked = lobby(0, 'invite').invite;
  assert.equal(lobby(0, 'cancel').invite, null);
  assert.equal(lobby(1, 'claim', revoked).status, 409);
  assert.equal(lobby(0, 'join').queued, true);
});

test('symmetric daily repeat-pair cap excludes a third start while allowing another opponent', t => {
  const { arena, pair, lobby, advance } = setup(t);
  for (const p of [0, 1]) {
    const c = pair(p, 1 - p);
    arena.start(c);
    arena.settle(c, { reason: 'void', winner: null });
  }
  assert.equal(lobby(1, 'join').queued, true);
  assert.equal(lobby(0, 'join').queued, true);
  advance(1000);
  const third = lobby(2, 'join').match;
  assert.equal(third.kind, 'ranked');
  assert.deepEqual(lobby(1).match, third);
  assert.equal(lobby(0).queued, true);
  advance(25 * 3600_000);
  assert.equal(pair(0, 1).kind, 'ranked');
});

test('join rate counts admissions, allows retry of one ticket and resets after the window', t => {
  const { lobby, advance } = setup(t);
  for (let n = 0; n < 6; n++) {
    assert.equal(lobby(0, 'join').queued, true);
    assert.equal(lobby(0, 'join').queued, true);
    lobby(0, 'cancel');
  }
  assert.equal(lobby(0, 'join').status, 429);
  assert.equal(lobby(0, 'invite').status, 429);
  assert.equal(lobby(0, 'practice').status, 429);
  advance(76_000);
  assert.equal(lobby(0, 'join').queued, true);
});

test('public board requires opt-in, hides identity, and removal takes effect immediately', t => {
  const { arena, lobby, ids } = setup(t);
  const first = lobby(0);
  assert.ok(first.profile.alias);
  assert.equal(first.profile.publicAlias, false);
  assert.equal(first.profile.publishedRank, null);
  assert.deepEqual(arena.board(), []);
  assert.equal(lobby(0, 'profile', { alias: 'x<y', publicAlias: true }).status, 400);
  assert.equal(lobby(0, 'profile', { alias: 'Scout', publicAlias: 1 }).status, 400);
  // A rude alias never reaches the public board (kit/names.js, the shared boards' list).
  for (const alias of ['Fuck you', 'N4zi', 'Sh1t-7', 'Ａｓｓｈｏｌｅ']) assert.equal(lobby(0, 'profile', { alias, publicAlias: true }).status, 400, alias);
  assert.deepEqual(arena.board(), []);
  // Real names that hold a listed word inside them are not refused (lab-b7o).
  for (const alias of ['Nazim', 'Nazik', 'Nazif', 'Scunthorpe', 'Penistone']) assert.equal(lobby(0, 'profile', { alias, publicAlias: false }).profile.alias, alias, alias);
  const body = { alias: 'Gölge-7', publicAlias: true, wasPublic: false };
  const published = lobby(0, 'profile', body);
  assert.deepEqual(published.board, [{ alias: body.alias, rating: 1500, games: 0, botGames: 0, provisional: true }]);
  assert.ok(!JSON.stringify(published).includes(ids[0]));
  assert.equal(published.profile.publishedRank, 1);
  assert.equal(published.profile.publishedTotal, 1);
  lobby(1, 'profile', { alias: 'Ash', publicAlias: true, wasPublic: false });
  assert.equal(lobby(0).profile.publishedRank, 2);
  assert.equal(lobby(0).profile.publishedTotal, 2);
  lobby(1, 'profile', { alias: 'Ash', publicAlias: false });
  assert.equal(lobby(0).profile.publishedTotal, 1);
  lobby(0, 'profile', { ...body, publicAlias: false });
  assert.deepEqual(arena.board(), []);
});

test('F1: a late save from another tab cannot republish an alias the player hid', t => {
  const { arena, lobby } = setup(t);
  lobby(0, 'profile', { alias: 'Ash', publicAlias: true, wasPublic: false });
  // Tab B unpublishes. Tab A, which still shows the alias as public, then delivers an alias edit.
  assert.equal(lobby(0, 'profile', { alias: 'Ash', publicAlias: false, wasPublic: true }).profile.publicAlias, false);
  const stale = lobby(0, 'profile', { alias: 'Ash 2', publicAlias: true, wasPublic: true });
  assert.equal(stale.status, 409);
  assert.deepEqual(arena.board(), []);
  assert.equal(lobby(0).profile.publicAlias, false);
  // The other order: the stale edit lands first, then the unpublish. Both apply and the alias ends hidden.
  lobby(1, 'profile', { alias: 'Birch', publicAlias: true, wasPublic: false });
  assert.equal(lobby(1, 'profile', { alias: 'Birch 2', publicAlias: true, wasPublic: true }).profile.alias, 'Birch 2');
  assert.equal(lobby(1, 'profile', { alias: 'Birch', publicAlias: false, wasPublic: true }).profile.publicAlias, false);
  assert.deepEqual(arena.board(), []);
  // A cached page that sends no publication state can hide an alias but never publish one.
  assert.equal(lobby(2, 'profile', { alias: 'Cedar', publicAlias: true }).status, 409);
  assert.equal(lobby(2, 'profile', { alias: 'Cedar', publicAlias: false }).profile.alias, 'Cedar');
  assert.deepEqual(arena.board(), []);
});

test('polls share the board and reuse each published rank for five seconds', t => {
  const { arena, lobby, advance, sql } = setup(t);
  lobby(0, 'profile', { alias: 'Ash', publicAlias: true, wasPublic: false });
  lobby(1, 'profile', { alias: 'Birch', publicAlias: true, wasPublic: false });
  advance(6_250);
  const queries = t.mock.method(sql, 'exec');
  const scans = () => {
    const statements = queries.mock.calls.map(call => call.arguments[0]);
    return [
      statements.filter(q => q.includes('FROM players p WHERE published=1')).length,
      statements.filter(q => q.includes('AS publishedRank')).length,
    ];
  };
  const first = lobby(0);
  assert.equal(lobby(1).profile.publishedRank, 2);
  assert.deepEqual(scans(), [1, 2]);
  advance(3_750);
  assert.deepEqual(arena.board(), first.board);
  assert.equal(lobby(0).profile.publishedRank, 1);
  assert.deepEqual(scans(), [1, 2]);
  advance(2_500);
  assert.equal(lobby(0).profile.publishedRank, 1);
  assert.deepEqual(scans(), [2, 3]);
});

test('settling a match immediately updates the cached board and both cached ranks', t => {
  const h = setup(t);
  h.lobby(0, 'profile', { alias: 'Ash', publicAlias: true, wasPublic: false });
  h.lobby(1, 'profile', { alias: 'Birch', publicAlias: true, wasPublic: false });
  const c = h.pair(0, 1);
  assert.equal(h.lobby(0).profile.publishedRank, 1);
  assert.equal(h.lobby(1).profile.publishedRank, 2);
  assert.ok(h.arena.start(c));
  assert.ok(h.arena.settle(c, { reason: 'horn', winner: c.players.indexOf(h.ids[1]) }).applied);
  assert.equal(h.arena.board()[0].alias, 'Birch');
  assert.equal(h.lobby(0).profile.publishedRank, 2);
  assert.equal(h.lobby(1).profile.publishedRank, 1);
});

test('a published player outside the first 50 sees their rank among all published players', t => {
  const { db, lobby } = setup(t);
  const other = db.prepare('INSERT INTO players(id,alias,rating,published) VALUES(?,?,1600,1)');
  for (let i = 0; i < 50; i++) other.run(crypto.randomUUID(), 'Scout ' + i);
  const { profile, board } = lobby(0, 'profile', { alias: 'Spruce', publicAlias: true, wasPublic: false });
  assert.equal(board.length, 50);
  assert.equal(profile.publishedRank, 51);
  assert.equal(profile.publishedTotal, 51);
});

test('five ranked results end the provisional label; unrated and void games do not', t => {
  const { arena, lobby, pair } = setup(t);
  for (const rival of [1, 2, 3, 4, 1]) {
    assert.equal(lobby(0).profile.provisional, true);
    const c = pair(0, rival);
    arena.start(c);
    arena.settle(c, { reason: 'horn', winner: null });
  }
  assert.equal(lobby(0).profile.provisional, false);
  assert.equal(lobby(0).profile.games, 5);
});

test('queue metrics count each committed transition once and contain only a pool, event and number', t => {
  const { arena, advance, db, ids, lobby, metrics } = setup(t);
  lobby(0, 'join');
  lobby(0, 'join');
  advance(19_000);
  assert.equal(lobby(0, 'fallback').status, 409); // offer has not been issued yet
  lobby(0);
  lobby(0);
  lobby(0, 'fallback');
  lobby(0, 'fallback');
  lobby(1, 'join');
  advance(3000);
  db.exec(`CREATE TRIGGER fail_pair BEFORE INSERT ON matches
    BEGIN SELECT RAISE(ABORT, 'injected failure'); END;`);
  assert.throws(() => lobby(2, 'join'), /injected failure/);
  db.exec('DROP TRIGGER fail_pair');
  const { match } = lobby(2, 'join');
  const { pool } = arena.roster(match.id, ids[1]);
  const transitions = [['queued', 1], ['offer', 1], ['fallback', 1], ['queued', 1],
    ['queued', 1], ['paired', 0], ['paired', 3000]];
  assert.deepEqual(metrics, transitions.map(([event, value]) =>
    ({ indexes: ['arena'], blobs: [pool, event], doubles: [value] })));
});

function finishPlacement(h, guest) {
  for (let i = 0; i < 5; i++) {
    const opponent = crypto.randomUUID();
    h.arena.lobby(opponent, 'join');
    const { match } = h.arena.lobby(guest, 'join');
    const claim = h.arena.roster(match.id, guest);
    assert.ok(h.arena.start(claim));
    assert.ok(h.arena.settle(claim, { reason: 'horn', winner: null }).applied);
  }
  h.advance(76_000);
}

function terms(h, id) { return h.lobby(0).bots.find(bot => bot.id === id); }
function challenge(h, id) { return h.lobby(0, 'challenge', terms(h, id)).match; }

// These fixtures need natural access to Rival while Marshal is still locked.
function reachRivalThreshold(h, index = 0) {
  const threshold = h.lobby(index).bots.find(bot => bot.id === 'rival').unlockElo;
  h.db.prepare('UPDATE players SET rating=? WHERE id=?').run(threshold, h.ids[index]);
  const status = h.lobby(index);
  assert.ok(status.bots.find(bot => bot.id === 'rival').rated);
  assert.equal(status.bots.find(bot => bot.id === 'marshal').unlocked, false);
  return status;
}

function nextOffer(h) {
  assert.ok(h.lobby(0, 'join').queued);
  h.advance(10_000);
  h.lobby(0);
  h.advance(9_000);
  return h.lobby(0).offer;
}

function settleBot(h, match, reason, winner) {
  const claim = h.arena.roster(match.id, h.ids[0]);
  assert.ok(h.arena.start(claim));
  assert.deepEqual(h.arena.settle(claim, { reason, winner }), { ok: true, applied: true });
  return claim;
}

test('a fresh guest gets the starters and the published Elo unlocks at 1500', t => {
  const h = setup(t);
  const first = h.lobby(0);
  assert.equal(first.profile.rating, 1500);
  assert.ok(first.bots.every(bot => bot.beaten === false));
  const expected = h.arena.anchors.bots.filter((bot, tier) => tier < 3 || bot.elo - 100 <= 1500);
  assert.deepEqual(first.bots.filter(bot => bot.unlocked).map(bot => bot.id), expected.map(bot => bot.id));
});

test('a direct challenge uses current terms; only a horn win permanently unlocks the next bot', t => {
  const h = setup(t);
  const botId = 'rival';
  const first = reachRivalThreshold(h);
  assert.equal(h.lobby(0, 'challenge', { id: 'unknown' }).status, 400);
  assert.equal(h.lobby(0, 'challenge', { id: 'marshal' }).status, 409);
  const terms = first.bots.find(b => b.id === botId);
  assert.equal(h.lobby(0, 'challenge', { ...terms, rated: false, k: 0 }).status, 409);
  let settled = 0;
  for (const [reason, winner] of [['forfeit', 0], ['void', null], ['horn', null], ['horn', 0]]) {
    const { match } = h.lobby(0, 'challenge', terms);
    assert.deepEqual([match.kind, match.botElo, match.k], ['bot', terms.elo, 32]);
    assert.deepEqual(h.lobby(0, 'challenge', terms).match, match);
    assert.equal(h.lobby(0, 'fallback', terms).status, 409);
    settleBot(h, match, reason, winner);
    if (reason !== 'void') settled++;
    const status = h.lobby(0);
    assert.equal(status.bots.find(b => b.id === 'marshal').unlocked, reason === 'horn' && winner === 0);
    assert.deepEqual(status.bots.filter(bot => bot.beaten).map(bot => bot.id),
      reason === 'horn' && winner === 0 ? [botId] : []);
    assert.equal(status.profile.botGames, settled);
    assert.equal(status.profile.games, 0);
  }
  assert.equal(h.make().lobby(h.ids[0]).bots.find(b => b.id === 'marshal').unlocked, true);
});

test('a horn win after the daily rated allowance reveals only that bot', t => {
  const h = setup(t);
  for (let i = 0; i < 3; i++) settleBot(h, challenge(h, 'pollen'), 'horn', 1);
  assert.ok(h.lobby(0).bots.every(bot => !bot.beaten));
  const match = challenge(h, 'pollen');
  assert.equal(match.rated, false);
  settleBot(h, match, 'horn', 0);
  const after = h.make().lobby(h.ids[0]);
  assert.deepEqual(after.bots.filter(bot => bot.beaten).map(bot => bot.id), ['pollen']);
  assert.equal(after.profile.botGames, 3);
});

test('tester unlock persists all five opponents for one guest and preserves rating and allowance on retry', t => {
  const h = setup(t);
  reachRivalThreshold(h);
  settleBot(h, challenge(h, 'tug'), 'forfeit', 1);
  const before = h.lobby(0);
  assert.equal(before.bots.find(bot => bot.id === 'marshal').unlocked, false);
  assert.equal(before.bots.find(bot => bot.id === 'tug').ratedLeft, 2);
  for (let attempt = 0; attempt < 2; attempt++) {
    const after = h.lobby(0, 'tester-unlock');
    assert.deepEqual(after.profile, before.profile);
    assert.deepEqual(after.bots.map(bot => bot.ratedLeft), before.bots.map(bot => bot.ratedLeft));
    assert.ok(after.bots.every(bot => bot.unlocked && bot.beaten && !bot.won));
    assert.ok(h.make().lobby(h.ids[0]).bots.every(bot => bot.beaten));
    const marshal = after.bots.find(bot => bot.id === 'marshal');
    assert.deepEqual([marshal.rated, marshal.k, marshal.reason], [false, 0, 'tester-unlock']);
  }
  assert.ok(h.lobby(1).bots.every(bot => !bot.beaten));
  assert.equal(h.lobby(1).bots.find(bot => bot.id === 'marshal').unlocked, false);
  // The guest earned Rival before the loss. The button preserves its rated terms.
  assert.ok(terms(h, 'rival').rated);
  const match = challenge(h, 'marshal');
  assert.deepEqual([match.rated, match.k, match.unratedReason], [false, 0, 'tester-unlock']);
  settleBot(h, match, 'horn', 0);
  const after = h.lobby(0);
  assert.equal(after.profile.rating, before.profile.rating);
  assert.equal(after.profile.botGames, before.profile.botGames);
  assert.equal(after.recent[0].unratedReason, 'tester-unlock');
  assert.equal(after.bots.find(bot => bot.id === 'marshal').ratedLeft, 3);
});

test('a win over the preceding bot earns rated access before or after pressing the tester button', t => {
  const h = setup(t);
  for (const index of [0, 1]) {
    reachRivalThreshold(h, index);
    if (index === 0) h.lobby(index, 'tester-unlock');
    const rival = h.lobby(index).bots.find(bot => bot.id === 'rival');
    const match = h.lobby(index, 'challenge', rival).match;
    const claim = h.arena.roster(match.id, h.ids[index]);
    assert.ok(h.arena.start(claim));
    assert.ok(h.arena.settle(claim, { reason: 'horn', winner: 0 }).applied);
    h.lobby(index, 'tester-unlock');
    const marshal = h.make().lobby(h.ids[index]).bots.find(bot => bot.id === 'marshal');
    assert.deepEqual([marshal.reason, marshal.k], ['eligible', 32]);
    const earned = h.lobby(index, 'challenge', marshal).match;
    assert.deepEqual([earned.rated, earned.k, earned.unratedReason], [true, 32, undefined]);
  }
});

test('upgrading old tester grants preserves predecessor wins and past Elo unlocks', t => {
  const h = setup(t);
  // Record the pre-upgrade history under the published thresholds that granted access.
  // Reopening via h.make() below loads the current calibration.
  h.arena.anchors = legacyCalibration;
  for (const index of [0, 1, 2, 3]) h.lobby(index);
  // One tester beat the predecessor, another reached the threshold and then fell below it.
  const rival = h.lobby(1).bots.find(bot => bot.id === 'rival');
  const match = h.lobby(1, 'challenge', rival).match;
  const claim = h.arena.roster(match.id, h.ids[1]);
  assert.ok(h.arena.start(claim));
  assert.ok(h.arena.settle(claim, { reason: 'horn', winner: 0 }).applied);
  // Under the old tester grant the win did not issue another unlock receipt.
  h.db.prepare('UPDATE bot_terms SET unlocked=NULL WHERE match=?').run(match.id);
  for (let i = 0; i < 8; i++) {
    const opponent = crypto.randomUUID();
    h.arena.lobby(opponent);
    h.db.prepare('UPDATE players SET rating=? WHERE id=?').run(h.lobby(2).profile.rating, opponent);
    h.arena.lobby(opponent, 'join');
    const paired = h.lobby(2, 'join').match;
    const played = h.arena.roster(paired.id, h.ids[2]);
    assert.ok(h.arena.start(played));
    const seat = played.players.indexOf(h.ids[2]);
    assert.ok(h.arena.settle(played, { reason: 'forfeit', winner: i < 7 ? seat : 1 - seat }).applied);
    h.advance(76_000);
  }
  const marshal = h.lobby(2).bots.find(bot => bot.id === 'marshal');
  assert.ok(marshal.rated && h.lobby(2).profile.rating < marshal.unlockElo);
  h.db.exec('ALTER TABLE bot_unlocks DROP COLUMN earned');
  for (const index of [0, 1, 2, 3]) {
    for (const bot of ['pollen', 'tug', 'tempo', 'rival', 'marshal']) {
      h.db.prepare('INSERT OR IGNORE INTO bot_unlocks(player,bot) VALUES(?,?)').run(h.ids[index], bot);
    }
    // The earliest tester button only wrote the grants.
    if (index !== 3) h.db.prepare('UPDATE players SET tester_unlock=1 WHERE id=?').run(h.ids[index]);
  }
  for (const index of [0, 1, 2, 3]) {
    const arena = h.make();
    const status = arena.lobby(h.ids[index]);
    assert.ok(status.bots.every(bot => bot.unlocked));
    const bot = status.bots.find(item => item.id === 'marshal');
    const terms = arena.lobby(h.ids[index], 'challenge', bot).match;
    assert.equal(terms.k, index === 1 || index === 2 ? 32 : 0);
    if (!terms.k) assert.equal(terms.unratedReason, 'tester-unlock');
  }
});

test('legacy calibration evidence resolves an Elo peak between the two Marshal thresholds', t => {
  const h = setup(t);
  for (const index of [0, 1]) {
    h.lobby(index);
    h.db.prepare('UPDATE players SET rating=1601 WHERE id=?').run(h.ids[index]);
    const practice = h.lobby(index, 'practice').match;
    const claim = h.arena.roster(practice.id, h.ids[index]);
    assert.ok(h.arena.settle(claim, { reason: 'void', winner: null }).applied);
    h.db.prepare('UPDATE match_settings SET version=? WHERE match=?')
      .run(index === 0 ? 'haul-bots-2' : 'haul-bots-3', practice.id);
    h.db.prepare('UPDATE players SET rating=1500,tester_unlock=1 WHERE id=?').run(h.ids[index]);
  }
  h.db.exec('ALTER TABLE bot_unlocks DROP COLUMN earned');
  for (const index of [0, 1]) {
    h.db.prepare("INSERT INTO bot_unlocks(player,bot) VALUES(?,'marshal')").run(h.ids[index]);
  }
  const arena = h.make();
  for (const index of [0, 1]) {
    const marshal = arena.lobby(h.ids[index]).bots.find(bot => bot.id === 'marshal');
    assert.equal(marshal.reason, index === 0 ? 'eligible' : 'tester-unlock');
  }
});

test('a provisional rating unlocks exactly 100 below the anchor and the unlock survives a loss', t => {
  const h = setup(t);
  const marshal = h.lobby(0).bots.find(b => b.id === 'marshal');
  const setRating = rating => h.db.prepare('UPDATE players SET rating=? WHERE id=?').run(rating, h.ids[0]);
  setRating(marshal.elo - 101);
  assert.equal(h.lobby(0, 'challenge', { id: 'marshal' }).status, 409);
  setRating(marshal.elo - 100);
  const match = challenge(h, 'marshal');
  assert.equal(match.k, 32);
  settleBot(h, match, 'horn', 1);
  const { bots, profile } = h.make().lobby(h.ids[0]);
  assert.ok(profile.rating < marshal.elo - 100);
  assert.equal(profile.provisional, true);
  assert.ok(bots.find(b => b.id === 'marshal').unlocked);
});

test('bots above the player always count, bots more than 200 below stop counting; Practice is always unrated', t => {
  const h = setup(t);
  const bots = h.lobby(0).bots;
  finishPlacement(h, h.ids[0]);
  for (const [id, gap, expectedK] of [
    ['practice', 0, 0], ['tug', -600, 16], ['tug', -201, 16], ['tug', -200, 16], ['tug', 200, 16], ['tug', 201, 0],
  ]) {
    const bot = bots.find(b => b.id === id);
    h.db.prepare('UPDATE players SET rating=? WHERE id=?').run(bot.elo + gap, h.ids[0]);
    const match = challenge(h, id);
    assert.deepEqual([match.rated, match.k], [expectedK > 0, expectedK]);
    settleBot(h, match, 'void', null);
  }
  assert.equal(h.lobby(0).profile.botGames, 0);
});

test('rated fallback requires the offered terms and pins them through restart, void and refit', t => {
  const h = setup(t);
  const offer = nextOffer(h);
  assert.equal(offer.id, 'tempo');
  assert.ok(offer.rated);
  assert.equal(h.lobby(0, 'fallback', { ...offer, rated: false }).status, 409);
  assert.ok(h.lobby(0).queued);
  const { match } = h.lobby(0, 'fallback', offer);
  const claim = h.arena.roster(match.id, h.ids[0]);
  assert.ok(Number.isInteger(claim.seed));
  assert.ok(['short-haul', 'short-sugar'].includes(claim.layout));
  assert.deepEqual(claim.bot, { id: offer.id, version: offer.version, elo: offer.elo, k: 32, day: offer.day });
  assert.deepEqual(h.lobby(0, 'fallback', offer).match, match);
  assert.equal(h.lobby(0, 'fallback', {}).status, 409);
  for (const diff of [{ id: 'other' }, { version: 'old' }, { elo: offer.elo + 1 }, { k: 16 }, { day: offer.day - 1 }]) {
    assert.equal(h.lobby(0, 'fallback', { ...offer, ...diff }).status, 409);
  }
  for (const change of [{ seed: claim.seed + 1 }, { ruleset: 'stale' }, { layout: '' },
    ...[{ id: 'tug' }, { elo: offer.elo + 1 }, { k: 0 }, { version: 'stale' }, { day: 1 }].map(bot => ({ bot: { ...claim.bot, ...bot } }))]) {
    assert.equal(h.arena.start({ ...claim, ...change }), false);
    assert.equal(h.arena.settle({ ...claim, ...change }, { reason: 'void', winner: null }).ok, false);
  }
  h.arena.anchors = { ...h.arena.anchors, version: 'updated-policy' };
  assert.equal(h.arena.start(claim), false);
  assert.ok(h.arena.settle(claim, { reason: 'void', winner: null }).applied);
  const interrupted = h.lobby(0, 'fallback', nextOffer(h)).match;
  settleBot(h, interrupted, 'void', null);
  assert.equal(h.lobby(0).profile.botGames, 0);
  const first = h.lobby(0, 'fallback', nextOffer(h)).match;
  const running = h.arena.roster(first.id, h.ids[0]);
  assert.ok(h.arena.start(running));
  h.arena.anchors = { ...h.arena.anchors, version: 'new-fit', bots: h.arena.anchors.bots.map(b => ({ ...b, elo: b.elo + 50 })) };
  const result = { reason: 'forfeit', winner: 1 };
  assert.equal(h.arena.settle(running, result).applied, true);
  assert.equal(h.make().settle(running, result).applied, false);
  const { profile, recent } = h.lobby(0);
  assert.equal(profile.rating, 1500 + eloDelta(1500, running.bot.elo, 0, running.bot.k));
  assert.deepEqual([profile.games, profile.botGames, profile.provisional], [0, 1, true]);
  assert.equal(recent[0].botElo, offer.elo);
  assert.equal(recent[0].layout, running.layout, 'a bot result names its table so the lobby can pick the right counter');
});

test('both entry points share three rated games per bot per UTC day; a midnight finish uses its reservation day', t => {
  const h = setup(t);
  for (const winner of [0, 1]) {
    const match = challenge(h, 'tempo');
    assert.equal(match.k, 32);
    settleBot(h, match, 'horn', winner);
  }
  const third = nextOffer(h);
  assert.equal(third.id, 'tempo');
  const match = h.lobby(0, 'fallback', third).match;
  assert.equal(match.k, 32);
  settleBot(h, match, 'horn', null);
  const used = h.lobby(0).bots.find(b => b.id === 'tempo');
  assert.equal(used.reason, 'bot-cap');
  assert.equal(h.lobby(0, 'challenge', third).status, 409);
  assert.equal(h.lobby(1).bots.find(b => b.id === 'tempo').k, 32);
  assert.equal(h.lobby(0).bots.find(b => b.id === 'rival').k, 32);
  const fourth = challenge(h, 'tempo');
  assert.equal(fourth.k, 0);
  settleBot(h, fourth, 'horn', 0);
  h.advance(86_400_000 - Date.now() - 1000);
  assert.equal(h.lobby(0).bots.find(b => b.id === 'tempo').reason, 'bot-cap');
  const late = challenge(h, 'rival');
  const claim = h.arena.roster(late.id, h.ids[0]);
  assert.ok(h.arena.start(claim));
  h.advance(1000);
  assert.ok(h.arena.settle(claim, { reason: 'horn', winner: null }).applied);
  assert.ok(h.lobby(0).bots.find(b => b.id === 'tempo').rated);
  assert.equal(h.lobby(0, 'challenge', used).status, 409); // Yesterday's unrated terms.
  for (let i = 0; i < 3; i++) {
    const same = challenge(h, 'rival');
    assert.equal(same.k, i === 0 ? 32 : 16);
    settleBot(h, same, 'horn', null);
  }
  assert.equal(h.lobby(0).bots.find(b => b.id === 'rival').reason, 'bot-cap');
});

test('a guest can play nine rated bot games in one day across three bots', t => {
  const h = setup(t);
  reachRivalThreshold(h);
  let played = 0;
  for (const id of ['tug', 'tempo', 'rival']) {
    for (let i = 0; i < 3; i++) {
      const match = challenge(h, id);
      assert.equal(match.k, played++ < 5 ? 32 : 16);
      settleBot(h, match, 'horn', null);
    }
    h.advance(76_000);
  }
  const status = h.lobby(0, 'profile', { alias: 'Clover', publicAlias: true, wasPublic: false });
  assert.deepEqual(status.board[0], { alias: 'Clover', rating: status.profile.rating, games: 0, botGames: 9, provisional: false });
  assert.equal(status.profile.provisional, false);
});

test('pre-upgrade reserved games still admit and settle with their original claim', t => {
  const h = setup(t);
  const c = h.pair(0, 1);
  h.db.prepare('DELETE FROM match_settings WHERE match=?').run(c.id);
  const { ruleset, seed, layout, ...legacy } = c;
  assert.deepEqual(h.arena.roster(c.id, h.ids[1]), legacy);
  assert.equal(h.arena.start(legacy), true);
  assert.ok(h.arena.settle(legacy, { reason: 'horn', winner: 0 }).applied);
});

test('the rollback ladder cannot write a nonvoid result without the atomic bot settlement receipt', t => {
  const h = setup(t);
  const match = challenge(h, 'pollen');
  const claim = h.arena.roster(match.id, h.ids[0]);
  assert.ok(h.arena.start(claim));
  // The exact UPDATE issued by the pre-bot ladder after its kind switch falls through.
  const oldEnd = h.db.prepare('UPDATE matches SET ended=?,reason=?,winner=?,delta=? WHERE id=?');
  assert.throws(() => oldEnd.run(Date.now(), 'forfeit', 1, 0, match.id), /Pending bot settlement/);
  const pending = h.lobby(0);
  assert.equal(pending.match.id, match.id);
  assert.equal(pending.recent.length, 0);
  const result = { reason: 'forfeit', winner: 1 };
  assert.ok(h.make().settle(claim, result).applied);
  assert.deepEqual(h.make().settle(claim, result), { ok: true, applied: false });
  assert.equal(h.lobby(0).profile.rating, 1500 + eloDelta(1500, match.botElo, 0, 32));
  assert.equal(h.lobby(0).profile.botGames, 1);
});

test('retry checks every consent term against the reservation and stale UTC-day terms cannot start a match', t => {
  const h = setup(t);
  const bot = terms(h, 'pollen');
  assert.equal(bot.k, 32);
  assert.equal(h.lobby(0, 'challenge', { id: bot.id }).status, 409);
  const match = h.lobby(0, 'challenge', bot).match;
  assert.deepEqual([match.botId, match.botVersion, match.botElo, match.k, match.day],
    [bot.id, bot.version, bot.elo, bot.k, bot.day]);
  for (const change of [{ id: 'practice' }, { version: '' }, { elo: 0 }, { k: 0 }, { rated: false }, { day: 1 }]) {
    assert.equal(h.lobby(0, 'challenge', { ...bot, ...change }).status, 409);
  }
  const claim = h.arena.roster(match.id, h.ids[0]);
  assert.ok(h.arena.start(claim));
  const { resetInMs } = h.lobby(0);
  h.advance(resetInMs);
  assert.deepEqual(h.lobby(0, 'challenge', bot).match, match);
  assert.equal(h.lobby(0, 'challenge', terms(h, bot.id)).status, 409);
  h.arena.settle(claim, { reason: 'void', winner: null });
  const next = h.lobby(0);
  assert.equal(next.recent[0].rated, false);
  assert.equal(next.profile.finishedGames, 0);
  assert.equal(next.bots.find(b => b.id === bot.id).ratedLeft, 3);
  assert.equal(h.lobby(0, 'challenge', bot).status, 409);
});

test('successor is reserved before the policy changes and its unlock receipt survives retry', t => {
  const h = setup(t);
  reachRivalThreshold(h);
  const match = challenge(h, 'rival');
  const claim = h.arena.roster(match.id, h.ids[0]);
  assert.ok(h.arena.start(claim));
  h.arena.anchors = { ...h.arena.anchors, bots: h.arena.anchors.bots.filter(b => b.id !== 'rival') };
  const result = { reason: 'horn', winner: 0 };
  assert.ok(h.arena.settle(claim, result).applied);
  assert.equal(h.make().settle(claim, result).applied, false);
  const next = h.lobby(0);
  assert.equal(next.bots.find(b => b.id === 'marshal').unlocked, true);
  assert.equal(next.recent[0].unlockedBot, 'marshal');
  assert.equal(next.profile.finishedGames, 1);
});

test('the daily alarm prunes only private, idle guests with zero games and no active match', async t => {
  const h = setup(t), day = 86_400_000;
  const remaining = () => h.db.prepare('SELECT id FROM players ORDER BY rowid').all().map(row => row.id);
  h.lobby(0);
  h.lobby(1, 'profile', { alias: 'Scout', publicAlias: true, wasPublic: false });
  const match = h.lobby(2, 'practice').match;
  assert.ok(h.arena.start(h.arena.roster(match.id, h.ids[2])));
  const claim = h.pair(3, 4);
  assert.ok(h.arena.start(claim));
  assert.ok(h.arena.settle(claim, { reason: 'horn', winner: null }).applied);
  await h.ready();
  assert.equal(await h.getAlarm(), Date.now() + day);
  h.advance(30 * day - 1);
  await h.arena.alarm();
  assert.deepEqual(remaining(), h.ids);
  h.lobby(0, 'join');
  h.advance(29 * day);
  await h.arena.alarm();
  assert.deepEqual(remaining(), h.ids);
  h.advance(day);
  await h.arena.alarm();
  assert.deepEqual(remaining(), h.ids.slice(1));
  assert.equal(await h.getAlarm(), Date.now() + day);
});

test('an idle bot-only player keeps earned progress and a tester-unlocked guest keeps its unlocks', async t => {
  const h = setup(t);
  const startingRating = reachRivalThreshold(h).profile.rating;
  settleBot(h, challenge(h, 'rival'), 'horn', 0);
  const before = h.lobby(0);
  assert.equal(before.profile.games, 0);
  assert.equal(before.profile.botGames, 1);
  assert.ok(before.profile.rating > startingRating);
  h.lobby(1, 'tester-unlock');
  const voided = h.lobby(1, 'practice').match;
  assert.ok(h.arena.settle(h.arena.roster(voided.id, h.ids[1]), { reason: 'void', winner: null }).applied);
  assert.ok(h.lobby(1).bots.every(bot => bot.unlocked));
  await h.ready();
  h.advance(31 * 86_400_000);
  await h.arena.alarm();
  assert.ok(h.db.prepare('SELECT id FROM players WHERE id=?').get(h.ids[1]));
  assert.ok(h.make().lobby(h.ids[1]).bots.every(bot => bot.unlocked));
  const after = h.make().lobby(h.ids[0]);
  assert.deepEqual(after.profile, before.profile);
  assert.deepEqual(after.recent, before.recent);
  assert.ok(after.bots.find(bot => bot.id === 'marshal').unlocked);
});

test('migration gives old rows 30 days from upgrade and a socket visit refreshes seen', async t => {
  const h = setup(t), day = 86_400_000;
  const match = h.lobby(0, 'practice').match;
  const claim = h.arena.roster(match.id, h.ids[0]);
  assert.ok(h.arena.settle(claim, { reason: 'void', winner: null }).applied);
  h.lobby(1);
  h.db.exec('DROP INDEX idle_guests; ALTER TABLE players DROP COLUMN seen');
  h.advance(90 * day);
  const upgraded = h.make();
  await h.ready();
  const seen = id => h.db.prepare('SELECT seen FROM players WHERE id=?').get(id)?.seen;
  assert.equal(seen(h.ids[1]), Date.now());
  h.advance(30 * day - 1);
  assert.ok(upgraded.roster(match.id, h.ids[0]));
  assert.equal(seen(h.ids[0]), Date.now());
  const restarted = h.make();
  await h.ready();
  h.advance(1);
  await restarted.alarm();
  assert.equal(seen(h.ids[0]), Date.now() - 1);
  assert.equal(seen(h.ids[1]), undefined);
  assert.equal(restarted.lobby(h.ids[0]).recent.length, 1);
});

test('a saved bot claim without a UTC day keeps its original settlement terms', t => {
  const h = setup(t);
  reachRivalThreshold(h);
  const match = challenge(h, 'rival');
  h.db.prepare('DELETE FROM bot_terms WHERE match=?').run(match.id);
  const recovered = h.make();
  const claim = recovered.roster(match.id, h.ids[0]);
  assert.equal(claim.bot.day, undefined);
  assert.ok(recovered.start(claim));
  h.advance(86_400_000);
  const active = recovered.lobby(h.ids[0]).match;
  assert.equal(active.day, 0, "a pre-upgrade reservation keeps yesterday's day for display");
  assert.equal(active.botVersion, claim.bot.version);
  assert.ok(recovered.settle(claim, { reason: 'horn', winner: 0 }).applied);
  assert.equal(h.lobby(0).recent[0].unlockedBot, 'marshal');
});

test('the fifth rated result can cross entry points; an unrated finish never advances placement', t => {
  const h = setup(t);
  for (const opponent of [1, 2, 3, 4]) {
    const claim = h.pair(0, opponent);
    h.arena.start(claim);
    h.arena.settle(claim, { reason: 'horn', winner: null });
  }
  settleBot(h, h.lobby(0, 'practice').match, 'horn', 0);
  assert.equal(h.lobby(0).profile.provisional, true);
  assert.equal(terms(h, 'pollen').k, 32);
  settleBot(h, challenge(h, 'pollen'), 'horn', 1);
  const profile = h.lobby(0).profile;
  assert.deepEqual([profile.games, profile.botGames, profile.finishedGames, profile.provisional], [4, 1, 6, false]);
  assert.equal(terms(h, 'tug').k, 16);
  assert.equal(terms(h, 'pollen').ratedLeft, 2);
});

test('a newly eligible human takes precedence over a fallback request with stale bot terms', t => {
  const h = setup(t);
  h.lobby(1);
  h.db.prepare('UPDATE players SET rating=1750 WHERE id=?').run(h.ids[1]);
  h.lobby(0, 'join');
  h.lobby(1, 'join');
  h.advance(15_000);
  assert.ok(h.lobby(0).offer);
  assert.ok(h.lobby(1).queued);
  h.advance(6_000);
  const { match } = h.lobby(0, 'fallback', { version: 'outdated' });
  assert.equal(match.kind, 'ranked');
  assert.deepEqual(h.lobby(1).match, match);
});

// Anti-cheat (DECISIONS.md, "Anti-cheat, 2026-11-30"). A guest costs one request, so one person can hold a main
// profile and many throwaways. Each throwaway queues with the main and forfeits. Without a damping rule the main
// gains about 16 points per throwaway, two per throwaway per day (PAIR_LIMIT), with no limit on throwaways.
test('ranked and rated bot forfeits count in totals but never establish a guest', t => {
  const h = setup(t);
  finishPlacement(h, h.ids[4]);
  for (const opponent of [1, 2, 3, 1, 2]) {
    const c = h.pair(0, opponent);
    assert.ok(h.arena.start(c));
    assert.ok(h.arena.settle(c, { reason: 'forfeit', winner: c.players.indexOf(h.ids[0]) }).applied);
  }
  assert.equal(h.lobby(0).profile.provisional, true);
  h.advance(76_000);
  for (const bot of ['tempo', 'tempo', 'tempo', 'rival', 'rival']) {
    settleBot(h, challenge(h, bot), 'forfeit', 1);
  }
  const { profile, bots } = h.lobby(0);
  assert.deepEqual([profile.games, profile.botGames, profile.finishedGames, profile.horns], [5, 5, 10, 0], 'F13: forfeits are not placement games');
  assert.equal(profile.provisional, true);
  assert.equal(bots.find(bot => bot.id === 'rival').k, 32);
  const c = h.pair(0, 4);
  assert.ok(h.arena.start(c));
  assert.ok(h.arena.settle(c, { reason: 'forfeit', winner: c.players.indexOf(h.ids[4]) }).applied);
  assert.equal(h.lobby(4).recent[0].delta, 0, 'an established winner gains nothing from this guest');
});

test('the schema upgrade preserves establishment from old ranked and rated bot forfeits exactly once', t => {
  const h = setup(t);
  for (let i = 0; i < 4; i++) {
    const c = h.pair(0, 1 + i % 2);
    assert.ok(h.arena.start(c));
    assert.ok(h.arena.settle(c, { reason: 'forfeit', winner: i % 2 }).applied);
  }
  settleBot(h, challenge(h, 'tempo'), 'forfeit', 1);
  // Reopen the pre-upgrade schema with its persisted match and player rows.
  if (h.db.prepare('PRAGMA table_info(players)').all().some(col => col.name === 'established')) {
    h.db.exec('ALTER TABLE players DROP COLUMN established');
  }
  const upgraded = h.make();
  assert.equal(upgraded.lobby(h.ids[0]).profile.provisional, false);
  assert.equal(upgraded.lobby(h.ids[0]).bots.find(b => b.id === 'tempo').k, 16);
  assert.equal(upgraded.lobby(h.ids[1]).profile.provisional, true);
  for (const rival of [3, 4, 3]) {
    const c = h.pair(1, rival);
    assert.ok(upgraded.start(c));
    assert.ok(upgraded.settle(c, { reason: 'forfeit', winner: 0 }).applied);
  }
  const restarted = h.make();
  assert.equal(restarted.lobby(h.ids[0]).profile.provisional, false);
  assert.equal(restarted.lobby(h.ids[1]).profile.provisional, true);
});

test('anti-cheat: an established guest gains nothing from beating fresh throwaway guests in ranked', t => {
  const h = setup(t);
  const { arena, advance } = h;
  const main = crypto.randomUUID();
  finishPlacement(h, main);
  for (let n = 0; n < 6; n++) {
    const throwaway = crypto.randomUUID();
    advance(61_000); // the main's admission window
    assert.equal(arena.lobby(throwaway, 'join').queued, true);
    const match = arena.lobby(main, 'join').match;
    assert.equal(match.kind, 'ranked');
    const claim = arena.roster(match.id, main);
    assert.equal(arena.start(claim), true);
    // The throwaway leaves after the first order; ArenaMatch settles that as a forfeit.
    assert.deepEqual(arena.settle(claim, { reason: 'forfeit', winner: claim.players.indexOf(main) }), { ok: true, applied: true });
    const lost = arena.lobby(throwaway);
    assert.equal(lost.recent[0].result, 'loss');
    assert.equal(lost.profile.rating, 1500, 'a provisional loser gives nothing to an established winner');
  }
  const { profile } = arena.lobby(main);
  assert.equal(profile.games, 11, 'the games still count');
  assert.equal(profile.rating, 1500, 'six throwaway wins move the main by nothing');
});

test('round-robin climb predicts the sixth horn win against a fresh opponent in either seat', t => {
  const { arena, ids } = setup(t);
  const climber = ids[0];
  for (let i = 0; i < 6; i++) {
    const rival = crypto.randomUUID();
    assert.ok(arena.lobby(rival, 'join').queued);
    const { match } = arena.lobby(climber, 'join');
    const claim = arena.roster(match.id, climber);
    const { rating } = arena.lobby(climber).profile;
    const main = { rating, ratedHorns: i }, fresh = { rating: 1500, ratedHorns: 0 };
    assert.ok(arena.start(claim));
    assert.ok(arena.settle(claim, { reason: 'horn', winner: claim.players.indexOf(climber) }).applied);
    const { delta } = arena.lobby(climber).recent[0];
    assert.equal(delta, expectedRankedDelta(main, fresh, 1));
    assert.equal(delta, -expectedRankedDelta(fresh, main, 0) || 0);
    if (i === 5) assert.deepEqual([rating, delta], [1573, 0]);
  }
});

test('anti-cheat: the damping leaves fresh pairs, established pairs and upsets by a newcomer unchanged', t => {
  const h = setup(t);
  const { arena, ids, pair, lobby } = h;
  const settle = (a, b, winner) => {
    const claim = pair(a, b);
    arena.start(claim);
    arena.settle(claim, { reason: 'horn', winner: winner === null ? null : claim.players.indexOf(ids[winner]) });
  };
  settle(0, 1, 0); // both provisional
  assert.deepEqual([lobby(0).profile.rating, lobby(1).profile.rating], [1516, 1484]);
  for (const guest of ids.slice(2)) finishPlacement(h, guest);
  settle(2, 3, 2); // both established
  assert.deepEqual([lobby(2).profile.rating, lobby(3).profile.rating], [1516, 1484]);
  settle(1, 4, 1); // a provisional newcomer beats an established player: both move
  assert.ok(lobby(1).profile.rating > 1484);
  assert.ok(lobby(4).profile.rating < 1500);
});
