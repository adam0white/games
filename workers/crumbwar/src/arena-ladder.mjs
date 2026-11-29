import { DurableObject } from 'cloudflare:workers';
import { POOL } from './arena-config.mjs';
import { PROVISIONAL_GAMES } from '../public/crumbwar/duels/ratings.js';

const SEASON = 'opening';
const K = 32;
const OFFER_MS = 15_000;
// A queued page polls every second and refreshes `seen` every five; a closed tab drops out within twenty (the bot offer at 15 s needs a live ticket).
const TICKET_TTL = 20_000;
// Both seats poll every second, so a paired player who never arrives voids the match in 15 s.
const CLAIM_TTL = 15_000;
const INVITE_TTL = 300_000;
const JOIN_WINDOW = 60_000;
const JOIN_LIMIT = 6;
const PAIR_WINDOW = 86_400_000;
const PAIR_LIMIT = 2;

export function eloDelta(rating, opponent, score) {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  return Math.round(K * (score - expected)) || 0;
}

function generatedAlias() {
  const colors = ['Amber', 'Teal', 'Indigo', 'Ochre', 'Copper', 'Coral', 'Silver', 'Jade'];
  const names = ['Scout', 'Leaf', 'Acorn', 'Clover', 'Seed', 'Twig', 'Fern', 'Reed'];
  const [color, name, number] = crypto.getRandomValues(new Uint16Array(3));
  return colors[color % colors.length] + ' ' + names[name % names.length] + ' ' + number;
}

function claimFor(row) {
  return { id: row.id, pool: row.pool, season: row.season, players: [row.a, row.b],
    kind: row.kind, expiresAt: row.expires };
}

function matchesClaim(row, claim) {
  return row && claim.pool === row.pool && claim.season === row.season &&
    claim.kind === row.kind && claim.expiresAt === row.expires &&
    claim.players?.length === 2 && claim.players[0] === row.a && claim.players[1] === row.b;
}

const refused = (status, error) => ({ status, error });
const inProgress = () => refused(409, 'Finish the current match first.');

export class Arena extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, alias TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0,
        rating INTEGER NOT NULL DEFAULT 1500, games INTEGER NOT NULL DEFAULT 0,
        active TEXT, window_at INTEGER NOT NULL DEFAULT 0, admissions INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS standings ON players(published, rating DESC, games DESC, alias);
      CREATE TABLE IF NOT EXISTS tickets (
        player TEXT PRIMARY KEY, joined INTEGER NOT NULL, seen INTEGER NOT NULL, offered INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS ticket_age ON tickets(joined);
      CREATE INDEX IF NOT EXISTS ticket_seen ON tickets(seen);
      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY, pool TEXT NOT NULL, season TEXT NOT NULL, kind TEXT NOT NULL,
        a TEXT NOT NULL, b TEXT, created INTEGER NOT NULL, expires INTEGER NOT NULL,
        started INTEGER, ended INTEGER, reason TEXT, winner INTEGER, delta INTEGER
      );
      CREATE INDEX IF NOT EXISTS recent_a ON matches(a, ended DESC);
      CREATE INDEX IF NOT EXISTS recent_b ON matches(b, ended DESC);
      CREATE INDEX IF NOT EXISTS pending_expiry ON matches(expires) WHERE started IS NULL AND ended IS NULL;
      CREATE INDEX IF NOT EXISTS ranked_pairs ON matches(a, b, started) WHERE kind='ranked';
      CREATE TABLE IF NOT EXISTS invites (
        token TEXT PRIMARY KEY, match TEXT NOT NULL, host TEXT NOT NULL, expires INTEGER NOT NULL,
        claimant TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS open_invite ON invites(host) WHERE claimant IS NULL;
      CREATE INDEX IF NOT EXISTS invite_expiry ON invites(expires);
    `);
  }

  #rows(query, ...args) {
    return this.sql.exec(query, ...args).toArray();
  }

  #player(id) {
    return this.#rows('SELECT * FROM players WHERE id=?', id)[0];
  }

  #match(id) {
    return this.#rows('SELECT * FROM matches WHERE id=?', id)[0];
  }

  #ticket(id) {
    return this.#rows('SELECT * FROM tickets WHERE player=?', id)[0];
  }

  #invite(id) {
    return this.#rows('SELECT token, expires AS expiresAt FROM invites WHERE host=? AND claimant IS NULL', id)[0];
  }

  // Only an unstarted match can expire here. The match's durable terminal record can
  // arrive long after the horn. Its seats stay reserved until delivery succeeds.
  #expire(now) {
    this.sql.exec('DELETE FROM tickets WHERE seen <= ?', now - TICKET_TTL);
    this.sql.exec('DELETE FROM invites WHERE expires <= ?', now);
    const expired = this.#rows(`UPDATE matches SET ended=?,reason='void',delta=0
      WHERE started IS NULL AND ended IS NULL AND expires<=? RETURNING id,a,b`, now, now);
    for (const row of expired) this.#release(row);
  }

  #release(row) {
    this.sql.exec('UPDATE players SET active=NULL WHERE id IN (?,?) AND active=?', row.a, row.b, row.id);
  }

  board() {
    return this.#rows(`SELECT alias,rating,games FROM players WHERE published=1
      ORDER BY rating DESC,games DESC,alias,id LIMIT 50`);
  }

  #status(id, now, samples) {
    const p = this.#player(id);
    const profile = { alias: p.alias, publicAlias: Boolean(p.published), rating: p.rating,
      games: p.games, provisional: p.games < PROVISIONAL_GAMES };
    const recent = this.#rows(`SELECT id AS matchId,kind,reason,ended AS at,
        CASE WHEN reason='void' THEN 'void' WHEN winner IS NULL THEN 'draw'
          WHEN (a=? AND winner=0) OR (b=? AND winner=1) THEN 'win' ELSE 'loss' END AS result,
        CASE WHEN a=? THEN delta ELSE -delta END AS delta
      FROM matches WHERE (a=? OR b=?) AND ended IS NOT NULL
      ORDER BY ended DESC,rowid DESC LIMIT 10`, id, id, id, id, id);
    const match = p.active ? this.#rows('SELECT id,kind FROM matches WHERE id=?', p.active)[0] : null;
    const ticket = this.#ticket(id);
    const waitMs = ticket ? now - ticket.joined : 0;
    const botOffered = Boolean(ticket) && waitMs >= OFFER_MS;
    if (botOffered && !ticket.offered) {
      this.sql.exec('UPDATE tickets SET offered=1 WHERE player=?', id);
      samples.push(['offer', 1]);
    }
    return { profile, recent, board: this.board(), queued: Boolean(ticket),
      waitMs, botOffered, match, invite: this.#invite(id) ?? null };
  }

  #allowAdmission(p, now) {
    const fresh = now - p.window_at >= JOIN_WINDOW;
    if (!fresh && p.admissions >= JOIN_LIMIT) return false;
    this.sql.exec('UPDATE players SET window_at=?, admissions=? WHERE id=?',
      fresh ? now : p.window_at, fresh ? 1 : p.admissions + 1, p.id);
    return true;
  }

  #reserve(a, b, kind, now, id = crypto.randomUUID()) {
    this.sql.exec('INSERT INTO matches(id,pool,season,kind,a,b,created,expires) VALUES(?,?,?,?,?,?,?,?)',
      id, POOL, SEASON, kind, a, b, now, now + CLAIM_TTL);
    this.sql.exec('UPDATE players SET active=? WHERE id IN (?,?)', id, a, b);
    this.sql.exec('DELETE FROM tickets WHERE player IN (?,?)', a, b);
  }

  #pair(p, ticket, now, samples) {
    // Both players must accept the difference. The later joiner's narrower band
    // sets the limit: 100 initially, another 100 every ten seconds, up to 800.
    const candidate = this.#rows(`SELECT q.player,q.joined FROM tickets q JOIN players rival ON rival.id=q.player
      WHERE q.player<>? AND rival.active IS NULL
        AND abs(rival.rating-?) <= min(800, 100 + 100 * CAST((? - max(q.joined,?)) / 10000 AS INTEGER))
        AND (SELECT count(*) FROM matches m WHERE m.kind='ranked' AND m.started>?
          AND ((m.a=? AND m.b=q.player) OR (m.b=? AND m.a=q.player))) < ?
      ORDER BY q.joined,q.rowid LIMIT 1`,
      p.id, p.rating, now, ticket.joined, now - PAIR_WINDOW, p.id, p.id, PAIR_LIMIT)[0];
    if (!candidate) return false;
    const reverse = crypto.getRandomValues(new Uint8Array(1))[0] % 2;
    const seats = reverse ? [p.id, candidate.player] : [candidate.player, p.id];
    this.#reserve(...seats, 'ranked', now);
    samples.push(['paired', now - ticket.joined], ['paired', now - candidate.joined]);
    return true;
  }

  #act(p, action, body, now, samples) {
    const id = p.id;
    const ticket = this.#ticket(id);
    if (action === 'status') {
      if (ticket) {
        if (now - ticket.seen >= 5000) this.sql.exec('UPDATE tickets SET seen=? WHERE player=?', now, id);
        this.#pair(p, ticket, now, samples);
      }
      return;
    }
    if (action === 'profile') {
      const alias = typeof body.alias === 'string' ? body.alias.trim() : '';
      if (!/^[\p{L}\p{N}][\p{L}\p{N} -]{0,23}$/u.test(alias) || typeof body.publicAlias !== 'boolean') {
        return refused(400, 'Use 1–24 letters, digits, spaces or hyphens for your alias.');
      }
      this.sql.exec('UPDATE players SET alias=?,published=? WHERE id=?', alias, Number(body.publicAlias), id);
      return;
    }
    if (action === 'cancel') {
      this.sql.exec('DELETE FROM tickets WHERE player=?', id);
      this.sql.exec('DELETE FROM invites WHERE host=? AND claimant IS NULL', id);
      return;
    }
    if (action === 'claim') {
      const invite = typeof body.token === 'string' && this.#rows('SELECT * FROM invites WHERE token=?', body.token)[0];
      if (!invite || invite.host === id) return refused(409, 'This invite is unavailable.');
      if (invite.claimant) {
        if (invite.claimant === id && p.active === invite.match) return;
        return refused(409, 'This invite was already claimed.');
      }
      if (p.active || this.#invite(id)) return refused(409, 'Leave your current match or invite first.');
      if (!this.#allowAdmission(p, now)) return refused(429, 'Too many joins. Try again in a minute.');
      this.sql.exec('UPDATE invites SET claimant=? WHERE token=?', id, invite.token);
      this.#reserve(invite.host, id, 'invite', now, invite.match);
      return;
    }
    if (!['join', 'practice', 'fallback', 'invite'].includes(action)) return refused(400, 'Unknown arena action.');
    if (p.active) {
      const running = this.#match(p.active);
      if (action === 'join' && running.kind === 'ranked') return;
      if (action === 'fallback' && (running.kind === 'ranked' || running.kind === 'practice')) return;
      if (action === 'practice' && running.kind === 'practice') return;
      if (action === 'invite' && running.kind === 'invite') return;
      return inProgress();
    }
    if (this.#invite(id)) return action === 'invite' ? undefined : refused(409, 'Cancel your open invite first.');
    if (action === 'fallback') {
      if (!ticket?.offered || now - ticket.joined < OFFER_MS) return refused(409, 'Practice offer is unavailable.');
      this.#reserve(id, null, 'practice', now);
      samples.push(['fallback', 1]);
      return;
    }
    if (action === 'join' && ticket) {
      this.sql.exec('UPDATE tickets SET seen=? WHERE player=?', now, id);
      this.#pair(p, ticket, now, samples);
      return;
    }
    if (ticket) return refused(409, 'Leave the ranked queue first.');
    if (!this.#allowAdmission(p, now)) return refused(429, 'Too many joins. Try again in a minute.');
    if (action === 'join') {
      this.sql.exec('INSERT INTO tickets(player,joined,seen) VALUES(?,?,?)', id, now, now);
      samples.push(['queued', 1]);
      this.#pair(p, { joined: now }, now, samples);
    } else if (action === 'practice') {
      this.#reserve(id, null, 'practice', now);
    } else {
      this.sql.exec('INSERT INTO invites(token,match,host,expires) VALUES(?,?,?,?)',
        crypto.randomUUID(), crypto.randomUUID(), id, now + INVITE_TTL);
    }
  }

  lobby(id, action = 'status', body = {}) {
    const now = Date.now(), samples = [];
    const reply = this.ctx.storage.transactionSync(() => {
      this.#expire(now);
      let p = this.#player(id);
      if (!p) {
        this.sql.exec('INSERT INTO players(id,alias) VALUES(?,?)', id, generatedAlias());
        p = this.#player(id);
      }
      const error = this.#act(p, action, body ?? {}, now, samples);
      return error ?? this.#status(id, now, samples);
    });
    // Submit only committed transitions. Analytics Engine holds aggregate timings and counts.
    for (const [event, value] of samples) {
      try {
        this.env.METRICS?.writeDataPoint({ indexes: ['arena'], blobs: [POOL, event], doubles: [value] });
      } catch { console.error(new Error('Arena queue metric unavailable')); }
    }
    return reply;
  }

  roster(id, player) {
    const row = this.#match(id);
    if (!row || !player || (player !== row.a && player !== row.b)) return null;
    if (row.ended === null && row.started === null && row.expires <= Date.now()) return null;
    return claimFor(row);
  }

  start(claim) {
    const now = Date.now();
    return this.ctx.storage.transactionSync(() => {
      const row = this.#match(claim.id);
      if (!matchesClaim(row, claim) || row.ended !== null) return false;
      if (row.started !== null) return true;
      if (now >= row.expires) return false;
      this.sql.exec('UPDATE matches SET started=? WHERE id=?', now, row.id);
      return true;
    });
  }

  settle(claim, { reason, winner }) {
    return this.ctx.storage.transactionSync(() => {
      const row = this.#match(claim.id);
      if (!matchesClaim(row, claim) || !['horn', 'forfeit', 'void'].includes(reason) ||
          ![null, 0, 1].includes(winner) || (reason === 'forfeit' && winner === null) ||
          (reason === 'void' && winner !== null)) return { ok: false, applied: false };
      if (row.ended !== null) return { ok: row.reason === reason && row.winner === winner, applied: false };
      if (row.started === null && reason !== 'void') return { ok: false, applied: false };
      let delta = 0;
      if (row.kind === 'ranked' && reason !== 'void') {
        const a = this.#player(row.a), b = this.#player(row.b);
        delta = eloDelta(a.rating, b.rating, winner === null ? 0.5 : Number(winner === 0));
        this.sql.exec('UPDATE players SET rating=rating+?, games=games+1 WHERE id=?', delta, row.a);
        this.sql.exec('UPDATE players SET rating=rating-?, games=games+1 WHERE id=?', delta, row.b);
      }
      this.sql.exec('UPDATE matches SET ended=?,reason=?,winner=?,delta=? WHERE id=?',
        Date.now(), reason, winner, delta, row.id);
      this.#release(row);
      return { ok: true, applied: true };
    });
  }
}
