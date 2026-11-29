import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const base = 'export class DurableObject { constructor(ctx, env) { this.ctx=ctx; this.env=env; } }';
const hook = registerHooks({ resolve(spec, context, next) {
  return spec === 'cloudflare:workers'
    ? { url: 'data:text/javascript,' + encodeURIComponent(base), shortCircuit: true }
    : next(spec, context);
} });
const { Arena, eloDelta } = await import('../src/arena-ladder.mjs');
hook.deregister();

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  t.mock.timers.enable({ apis: ['Date'], now: 100_000 });
  const storage = {
    sql: { exec(sql, ...params) {
      if (/^\s*CREATE TABLE/.test(sql)) return db.exec(sql);
      const rows = db.prepare(sql).all(...params);
      return { toArray: () => rows.map(row => ({ ...row })) };
    } },
    transactionSync(fn) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const metrics = [];
  const make = () => new Arena({ storage }, { METRICS: { writeDataPoint: sample => metrics.push(sample) } });
  const arena = make();
  const ids = Array.from({ length: 5 }, () => crypto.randomUUID());
  const lobby = (p, action, body) => arena.lobby(ids[p], action, body);
  const pair = (a, b) => {
    assert.equal(lobby(a, 'join').queued, true);
    const match = lobby(b, 'join').match;
    assert.equal(match.kind, 'ranked');
    return arena.roster(match.id, ids[a]);
  };
  return { arena, ids, db, make, lobby, pair, metrics, advance: ms => t.mock.timers.tick(ms) };
}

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
  assert.deepEqual(arena.board(), []);
  assert.equal(lobby(0, 'profile', { alias: 'x<y', publicAlias: true }).status, 400);
  assert.equal(lobby(0, 'profile', { alias: 'Scout', publicAlias: 1 }).status, 400);
  const body = { alias: 'Gölge-7', publicAlias: true };
  const published = lobby(0, 'profile', body);
  assert.deepEqual(published.board, [{ alias: body.alias, rating: 1500, games: 0 }]);
  assert.ok(!JSON.stringify(published).includes(ids[0]));
  lobby(0, 'profile', { ...body, publicAlias: false });
  assert.deepEqual(arena.board(), []);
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
