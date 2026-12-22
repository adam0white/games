import { DurableObject } from 'cloudflare:workers';
import { BOT_ANCHORS } from '../public/haul/bot-anchors.js';
import { POOL } from './arena-config.mjs';
import { rudeName } from '../../../experiments/kit/names.js';
import { botListing, botUnlockElo, DAY_MS, PROVISIONAL_GAMES } from '../public/haul/ratings.js';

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
const STANDINGS_TTL = 5_000;
const GUEST_TTL = 30 * DAY_MS;
const botTermsMatch = (body, bot) => ['id', 'version', 'elo', 'rated', 'k', 'day'].every(key => body[key] === bot[key]);

export function eloDelta(rating, opponent, score, k = K) {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  return Math.round(k * (score - expected)) || 0;
}

function generatedAlias() {
  const colors = ['Amber', 'Teal', 'Indigo', 'Ochre', 'Copper', 'Coral', 'Silver', 'Jade'];
  const names = ['Scout', 'Leaf', 'Acorn', 'Clover', 'Seed', 'Twig', 'Fern', 'Reed'];
  const [color, name, number] = crypto.getRandomValues(new Uint16Array(3));
  return colors[color % colors.length] + ' ' + names[name % names.length] + ' ' + number;
}

function claimFor(row) {
  return { id: row.id, pool: row.pool, season: row.season, players: [row.a, row.b],
    kind: row.kind, expiresAt: row.expires,
    ...(row.ruleset && { ruleset: row.ruleset, seed: row.seed, layout: row.layout }),
    ...(row.bot_id && { bot: { id: row.bot_id, version: row.version, elo: row.elo, k: row.k,
      ...(row.day != null && { day: row.day }) } }) };
}

function matchesClaim(row, claim) {
  return row && claim.pool === row.pool && claim.season === row.season &&
    claim.kind === row.kind && claim.expiresAt === row.expires &&
    claim.seed === (row.seed ?? undefined) && claim.layout === (row.layout ?? undefined) &&
    claim.ruleset === (row.ruleset ?? undefined) &&
    (row.bot_id ? claim.bot?.id === row.bot_id && claim.bot.version === row.version &&
      claim.bot.elo === row.elo && claim.bot.k === row.k && claim.bot.day === (row.day ?? undefined) : claim.bot === undefined) &&
    claim.players?.length === 2 && claim.players[0] === row.a && claim.players[1] === row.b;
}

const refused = (status, error) => ({ status, error });
const inProgress = () => refused(409, 'Finish the current match first.');

export class Arena extends DurableObject {
  #standingsCache;

  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.anchors = BOT_ANCHORS;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, alias TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0,
        rating INTEGER NOT NULL DEFAULT 1500, games INTEGER NOT NULL DEFAULT 0,
        active TEXT, window_at INTEGER NOT NULL DEFAULT 0, admissions INTEGER NOT NULL DEFAULT 0,
        established INTEGER NOT NULL DEFAULT 0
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
      CREATE TABLE IF NOT EXISTS match_settings (
        match TEXT PRIMARY KEY, ruleset TEXT NOT NULL, seed INTEGER NOT NULL, layout TEXT NOT NULL,
        bot_id TEXT, version TEXT, elo INTEGER, k INTEGER, source TEXT,
        player_rating INTEGER, human_games INTEGER, bot_games INTEGER
      );
      CREATE TABLE IF NOT EXISTS bot_terms (
        match TEXT PRIMARY KEY, day INTEGER, successor TEXT, reason TEXT, unlocked TEXT,
        settled INTEGER NOT NULL DEFAULT 0
      );
      CREATE TRIGGER IF NOT EXISTS require_bot_settlement BEFORE UPDATE OF ended ON matches
        WHEN NEW.ended IS NOT NULL AND NEW.reason <> 'void'
          AND EXISTS (SELECT 1 FROM match_settings WHERE match=NEW.id AND k>0)
          AND NOT EXISTS (SELECT 1 FROM bot_terms WHERE match=NEW.id AND settled=1)
        BEGIN SELECT RAISE(ABORT, 'Pending bot settlement'); END;
      CREATE TABLE IF NOT EXISTS bot_unlocks (
        player TEXT NOT NULL, bot TEXT NOT NULL, earned INTEGER, PRIMARY KEY(player,bot)
      );
      CREATE TRIGGER IF NOT EXISTS remove_guest_unlocks AFTER DELETE ON players
        BEGIN DELETE FROM bot_unlocks WHERE player=OLD.id; END;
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
    // Older rows mixed tester grants with earned grants. Classify them on the guest's next visit.
    if (!this.#rows('PRAGMA table_info(bot_unlocks)').some(col => col.name === 'earned')) {
      this.sql.exec('ALTER TABLE bot_unlocks ADD COLUMN earned INTEGER');
    }
    const columns = this.#rows('PRAGMA table_info(players)').map(col => col.name);
    if (!columns.includes('seen')) {
      ctx.storage.transactionSync(() => {
        this.sql.exec('ALTER TABLE players ADD COLUMN seen INTEGER NOT NULL DEFAULT 0');
        // Earlier versions recorded no last visit. Give every existing guest a full retention period.
        this.sql.exec('UPDATE players SET seen=?', Date.now());
      });
    }
    ctx.blockConcurrencyWhile(async () => {
      if (await ctx.storage.getAlarm() == null) await ctx.storage.setAlarm(Date.now() + DAY_MS);
    });
    if (!columns.includes('tester_unlock')) {
      this.sql.exec('ALTER TABLE players ADD COLUMN tester_unlock INTEGER NOT NULL DEFAULT 0');
    }
    this.sql.exec('CREATE INDEX IF NOT EXISTS idle_guests ON players(seen) WHERE games=0 AND published=0 AND tester_unlock=0 AND active IS NULL');
    if (!columns.includes('established')) {
      ctx.storage.transactionSync(() => {
        this.sql.exec('ALTER TABLE players ADD COLUMN established INTEGER NOT NULL DEFAULT 0');
        // The previous placement rule counted every settled rated game, including forfeits.
        this.sql.exec(`UPDATE players SET established=1 WHERE games + (
          SELECT count(*) FROM matches m JOIN match_settings s ON s.match=m.id
          WHERE m.a=players.id AND s.k>0 AND m.ended IS NOT NULL AND m.reason<>'void'
        ) >= ?`, PROVISIONAL_GAMES);
      });
    }
    // The original ladder did not store a successor. Its published order was fixed.
    this.sql.exec(`INSERT OR IGNORE INTO bot_terms(match,successor)
      SELECT s.match,CASE s.bot_id WHEN 'practice' THEN 'pollen' WHEN 'pollen' THEN 'tug'
        WHEN 'tug' THEN 'tempo' WHEN 'tempo' THEN 'rival' WHEN 'rival' THEN 'marshal' END
      FROM matches m JOIN match_settings s ON s.match=m.id
      WHERE m.ended IS NULL AND s.bot_id IS NOT NULL`);
  }

  #rows(query, ...args) {
    return this.sql.exec(query, ...args).toArray();
  }

  async alarm() {
    const now = Date.now();
    this.ctx.storage.transactionSync(() => {
      this.#expire(now);
      // The games counter covers ranked human matches. Bot and invite results live in match history.
      this.sql.exec(`DELETE FROM players INDEXED BY idle_guests WHERE games=0 AND published=0 AND tester_unlock=0 AND active IS NULL AND seen<=?
        AND NOT EXISTS (SELECT 1 FROM matches m WHERE (m.a=players.id OR m.b=players.id)
          AND m.ended IS NOT NULL AND m.reason<>'void')`, now - GUEST_TTL);
    });
    await this.ctx.storage.setAlarm(now + DAY_MS);
  }

  #player(id) {
    return this.#rows('SELECT * FROM players WHERE id=?', id)[0];
  }

  #match(id) {
    return this.#rows(`SELECT m.*,s.ruleset,s.seed,s.layout,s.bot_id,s.version,s.elo,s.k,s.source,
      t.day,t.successor,t.reason AS terms_reason FROM matches m LEFT JOIN match_settings s ON s.match=m.id
      LEFT JOIN bot_terms t ON t.match=m.id WHERE m.id=?`, id)[0];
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
    this.#standingsCache = null;
  }

  #standings() {
    const now = Date.now();
    if (!this.#standingsCache || now >= this.#standingsCache.expires) {
      this.#standingsCache = { expires: now + STANDINGS_TTL, ranks: new Map(), board: null };
    }
    return this.#standingsCache;
  }

  board() {
    const cache = this.#standings();
    return cache.board ??= this.#rows(`SELECT alias,rating,games,(SELECT count(*) FROM matches m
        JOIN match_settings s ON s.match=m.id WHERE m.a=p.id AND s.k>0 AND m.reason<>'void') AS botGames,established
      FROM players p WHERE published=1 ORDER BY rating DESC,games DESC,alias,id LIMIT 50`)
      .map(({ established, ...row }) => ({ ...row, provisional: !established }));
  }

  unpublish(alias) {
    this.sql.exec('UPDATE players SET published=0 WHERE published=1 AND alias=?', alias);
    this.#standingsCache = null;
  }

  #standing(p, id) {
    if (!p.publicAlias) return { publishedRank: null, publishedTotal: null };
    const { ranks } = this.#standings();
    if (!ranks.has(id)) {
      // The public board's tie-breaks also apply beyond its first 50.
      ranks.set(id, this.#rows(`SELECT count(*) AS publishedTotal,
        1 + count(*) FILTER (WHERE rating>? OR (rating=? AND games>?) OR
          (rating=? AND games=? AND (alias,id)<(?,?))) AS publishedRank
        FROM players WHERE published=1`,
        p.rating, p.rating, p.games, p.rating, p.games, p.alias, id)[0]);
    }
    return ranks.get(id);
  }

  #botUsage(id, now) {
    // Pin the allowance to the UTC date of reservation, even if delivery crosses midnight.
    const dayStart = now - now % DAY_MS;
    return this.#rows(`SELECT s.bot_id, sum(s.k>0) AS games,
      max(m.reason='horn' AND m.winner IS 0) AS beaten,
      sum(CASE WHEN s.k>0 AND m.created >= ? AND m.created < ? THEN 1 ELSE 0 END) AS today FROM matches m
      JOIN match_settings s ON s.match=m.id WHERE m.a=? AND s.bot_id IS NOT NULL AND m.ended IS NOT NULL AND m.reason<>'void'
      GROUP BY s.bot_id`, dayStart, dayStart + DAY_MS, id);
  }

  #restoreGrantSources(p, grants) {
    // The original tester button wrote all five grants even before it recorded tester_unlock.
    const order = ['practice', 'pollen', 'tug', 'tempo', 'rival', 'marshal'];
    const possibleTester = p.tester_unlock || order.slice(1).every(id => grants.has(id));
    const natural = new Set(order.slice(0, 3));
    if (possibleTester) {
      // Human reservations did not pin the bot calibration. A peak in such a match is
      // evidence only if it qualified under both versions. Earlier ranked games had no settings.
      const [peak] = this.#rows(`WITH history AS (
          SELECT s.ruleset,s.version,s.player_rating,
            1500 + SUM(CASE WHEN m.a=? THEN m.delta ELSE -m.delta END)
              OVER (ORDER BY m.ended,m.rowid ROWS UNBOUNDED PRECEDING) AS rating
          FROM matches m LEFT JOIN match_settings s ON s.match=m.id
          WHERE (m.a=? OR m.b=?) AND m.ended IS NOT NULL)
        SELECT MAX(rating) FILTER (WHERE ruleset IS NOT NULL) AS observed,
          MAX(player_rating) FILTER (WHERE version='haul-bots-2') AS v2,
          MAX(player_rating) FILTER (WHERE version='haul-bots-3') AS v3 FROM history`, p.id, p.id, p.id);
      // Published thresholds from calibration/haul-bots-{2,3}.json (anchor Elo minus 100).
      for (const [id, v2, v3] of [['tempo', 1394, 1391], ['rival', 1497, 1499], ['marshal', 1596, 1607]]) {
        if (peak.observed >= Math.max(v2, v3) || peak.v2 >= v2 || peak.v3 >= v3) natural.add(id);
      }
      for (const row of this.#rows(`SELECT DISTINCT s.bot_id,t.successor,t.unlocked,m.winner,m.reason
        FROM matches m JOIN match_settings s ON s.match=m.id LEFT JOIN bot_terms t ON t.match=m.id
        WHERE m.a=? AND (t.unlocked IS NOT NULL OR (s.bot_id IS NOT NULL AND m.reason='horn' AND m.winner=0))`, p.id)) {
        if (row.unlocked) natural.add(row.unlocked);
        if (row.reason === 'horn' && row.winner === 0) {
          const tier = order.indexOf(row.bot_id);
          const successor = row.successor ?? (tier < 0 ? null : order[tier + 1]);
          if (successor) natural.add(successor);
        }
      }
    }
    for (const [id, source] of grants) {
      if (source !== null) continue;
      const earned = Number(!possibleTester || natural.has(id));
      this.sql.exec('UPDATE bot_unlocks SET earned=? WHERE player=? AND bot=?', earned, p.id, id);
      grants.set(id, earned);
    }
  }

  #unlocks(p) {
    const grants = new Map(this.#rows('SELECT bot,earned FROM bot_unlocks WHERE player=?', p.id).map(row => [row.bot, row.earned]));
    if ([...grants.values()].includes(null)) this.#restoreGrantSources(p, grants);
    for (const bot of this.anchors.bots.slice(3)) {
      if (!grants.get(bot.id) && p.rating >= botUnlockElo(bot)) {
        this.#unlock(p.id, bot.id);
        grants.set(bot.id, 1);
      }
    }
    return grants;
  }

  #unlock(id, bot) {
    this.sql.exec(`INSERT INTO bot_unlocks(player,bot,earned) VALUES(?,?,1)
      ON CONFLICT(player,bot) DO UPDATE SET earned=1`, id, bot);
  }

  #bots(p, usage, now) {
    const unlocked = this.#unlocks(p);
    return this.anchors.bots.map((bot, tier) => {
      const history = usage.find(row => row.bot_id === bot.id);
      return botListing(this.anchors, tier, {
        rating: p.rating, provisional: !p.established, day: Math.floor(now / DAY_MS), earned: Boolean(unlocked.get(bot.id)),
        won: Boolean(history?.beaten), testerUnlock: Boolean(p.tester_unlock), testerGrant: unlocked.get(bot.id) === 0, used: history?.today ?? 0,
      });
    });
  }

  #offer(bots, rating) {
    const nearest = bots.filter(bot => bot.unlocked).sort((a, b) =>
      Number(b.rated) - Number(a.rated) || Math.abs(a.elo - rating) - Math.abs(b.elo - rating));
    return nearest[0];
  }

  #status(id, now, samples) {
    const p = this.#player(id);
    const usage = this.#botUsage(id, now);
    const bots = this.#bots(p, usage, now);
    const botGames = usage.reduce((n, row) => n + row.games, 0);
    // `horns`: rated games that reached the horn, the games placement counts (F13). Forfeits are not among them.
    const { finishedGames, horns } = this.#rows(`SELECT count(*) AS finishedGames,
        count(*) FILTER (WHERE m.reason='horn' AND (m.kind='ranked' OR s.k>0)) AS horns
      FROM matches m LEFT JOIN match_settings s ON s.match=m.id
      WHERE (m.a=? OR m.b=?) AND m.ended IS NOT NULL AND m.reason <> 'void'`, id, id)[0];
    const profile = { alias: p.alias, publicAlias: Boolean(p.published), rating: p.rating,
      games: p.games, botGames, finishedGames, horns, provisional: !p.established };
    const recent = this.#rows(`SELECT m.id AS matchId,kind,m.reason,ended AS at,s.bot_id AS botId,
        s.elo AS botElo,s.k,s.layout,t.reason AS unratedReason,t.unlocked AS unlockedBot,
        CASE WHEN m.reason='void' THEN 'void' WHEN winner IS NULL THEN 'draw'
          WHEN (a=? AND winner=0) OR (b=? AND winner=1) THEN 'win' ELSE 'loss' END AS result,
        CASE WHEN a=? THEN delta ELSE -delta END AS delta
      FROM matches m LEFT JOIN match_settings s ON s.match=m.id LEFT JOIN bot_terms t ON t.match=m.id
      WHERE (a=? OR b=?) AND ended IS NOT NULL
      ORDER BY ended DESC,m.rowid DESC LIMIT 10`, id, id, id, id, id)
      .map(({ botId, botElo, k, layout, unratedReason, unlockedBot, ...row }) => botId ? { ...row, botId, botElo, layout,
        rated: k > 0 && row.result !== 'void', ...(unratedReason && { unratedReason }), ...(unlockedBot && { unlockedBot }) } : row);
    const active = p.active && this.#match(p.active);
    const other = active?.b && this.#player(active.a === id ? active.b : active.a);
    const match = active ? { id: active.id, kind: active.kind, ...(other?.published && { opponent: other.alias }),
      ...(active.bot_id && { botId: active.bot_id, botVersion: active.version, botElo: active.elo, rated: active.k > 0,
        k: active.k, day: active.day ?? Math.floor(active.created / DAY_MS) }),
      ...(active.terms_reason && { unratedReason: active.terms_reason }) } : null;
    const ticket = this.#ticket(id);
    const waitMs = ticket ? now - ticket.joined : 0;
    const botOffered = Boolean(ticket) && waitMs >= OFFER_MS;
    if (botOffered && !ticket.offered) {
      this.sql.exec('UPDATE tickets SET offered=1 WHERE player=?', id);
      samples.push(['offer', 1]);
    }
    return { profile, recent, queued: Boolean(ticket),
      bots, resetInMs: DAY_MS - now % DAY_MS, waitMs, botOffered,
      offer: botOffered ? this.#offer(bots, p.rating) : null, match, invite: this.#invite(id) ?? null };
  }

  #allowAdmission(p, now) {
    const fresh = now - p.window_at >= JOIN_WINDOW;
    if (!fresh && p.admissions >= JOIN_LIMIT) return false;
    this.sql.exec('UPDATE players SET window_at=?, admissions=? WHERE id=?',
      fresh ? now : p.window_at, fresh ? 1 : p.admissions + 1, p.id);
    return true;
  }

  #reserve(a, b, kind, now, { id = crypto.randomUUID(), bot = null, source = kind } = {}) {
    this.sql.exec('INSERT INTO matches(id,pool,season,kind,a,b,created,expires) VALUES(?,?,?,?,?,?,?,?)',
      id, POOL, SEASON, kind, a, b, now, now + CLAIM_TTL);
    if (kind === 'ranked' || bot) {
      const [seed, coin] = crypto.getRandomValues(new Uint32Array(2));
      const practice = kind === 'practice';
      const layout = practice || coin % 2 === 0 ? 'short-haul' : 'short-sugar';
      const player = bot && this.#player(a);
      const games = bot ? this.#botUsage(a, now).reduce((n, row) => n + row.games, 0) : null;
      this.sql.exec(`INSERT INTO match_settings(match,ruleset,seed,layout,bot_id,version,elo,k,source,player_rating,human_games,bot_games)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`, id, this.anchors.ruleset, practice ? 1 : seed, layout,
        bot?.id ?? null, bot?.version ?? null, bot?.elo ?? null, bot?.k ?? null, source, player?.rating ?? null,
        player?.games ?? null, games);
      if (bot) {
        const tier = this.anchors.bots.findIndex(entry => entry.id === bot.id);
        this.sql.exec('INSERT INTO bot_terms(match,day,successor,reason) VALUES(?,?,?,?)',
          id, bot.day, this.anchors.bots[tier + 1]?.id ?? null, bot.rated ? null : bot.reason);
      }
    }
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

  #act(p, action, body, now, samples, admitted) {
    const id = p.id;
    const ticket = this.#ticket(id);
    if (action === 'status') {
      if (ticket && admitted) {
        if (now - ticket.seen >= 5000) this.sql.exec('UPDATE tickets SET seen=? WHERE player=?', now, id);
        this.#pair(p, ticket, now, samples);
      }
      return;
    }
    if (action === 'tester-unlock') {
      // Classify a returning guest's old grants while their original tester flag is still available.
      if (!p.tester_unlock) this.#unlocks(p);
      this.sql.exec('UPDATE players SET tester_unlock=1 WHERE id=?', id);
      if (!p.tester_unlock) this.#standingsCache = null;
      return;
    }
    if (action === 'profile') {
      const alias = typeof body.alias === 'string' ? body.alias.trim() : '';
      if (!/^[\p{L}\p{N}][\p{L}\p{N} -]{0,23}$/u.test(alias) || typeof body.publicAlias !== 'boolean') {
        return refused(400, 'Use 1–24 letters, digits, spaces or hyphens for your alias.');
      }
      // The alias can go on the public board, so the shared boards' rude-name list applies (kit/names.js).
      if (rudeName(alias)) return refused(400, 'Pick another alias.');
      // A save can arrive late from another tab. Publishing applies only if the page saw the current publication
      // state, so a stale save cannot republish an alias the player hid. A page that sends no state cannot publish.
      if (body.publicAlias && body.wasPublic !== Boolean(p.published)) return refused(409, 'Your profile changed. Check it and save again.');
      this.sql.exec('UPDATE players SET alias=?,published=? WHERE id=?', alias, Number(body.publicAlias), id);
      if (p.alias !== alias || p.published !== Number(body.publicAlias)) this.#standingsCache = null;
      return;
    }
    if (action === 'cancel') {
      // A page names what it cancels, so a late Cancel Invite cannot drop a newer queue ticket or invite (F4).
      // A cached page that names nothing cancels both, as before.
      if (typeof body.invite === 'string') {
        this.sql.exec('DELETE FROM invites WHERE host=? AND claimant IS NULL AND token=?', id, body.invite);
        return;
      }
      this.sql.exec('DELETE FROM tickets WHERE player=?', id);
      if (body.queue !== true) this.sql.exec('DELETE FROM invites WHERE host=? AND claimant IS NULL', id);
      return;
    }
    // An active guest can only recover an existing reservation or get a conflict.
    if (!admitted && !p.active) return { needsAdmission: true };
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
      this.#reserve(invite.host, id, 'invite', now, { id: invite.match });
      return;
    }
    if (!['join', 'practice', 'fallback', 'challenge', 'invite'].includes(action)) return refused(400, 'Unknown arena action.');
    if (p.active) {
      const running = this.#match(p.active);
      if (action === 'join' && running.kind === 'ranked') return;
      if (action === 'fallback' && running.kind === 'ranked') return;
      if (action === 'fallback' || action === 'challenge') {
        const empty = Object.keys(body).length === 0;
        if (action === 'fallback' && empty && running.kind === 'practice' &&
            (!running.source || running.source === 'fallback')) return;
        if (running.kind === 'bot' && running.source === action && botTermsMatch(body, {
          id: running.bot_id, version: running.version, elo: running.elo, k: running.k,
          rated: running.k > 0, day: running.day ?? Math.floor(running.created / DAY_MS),
        })) return;
        return refused(409, 'Different match terms are already reserved.');
      }
      if (action === 'practice' && running.kind === 'practice') return;
      if (action === 'invite' && running.kind === 'invite') return;
      return inProgress();
    }
    if (this.#invite(id)) return action === 'invite' ? undefined : refused(409, 'Cancel your open invite first.');
    if (action === 'fallback') {
      if (!ticket?.offered || now - ticket.joined < OFFER_MS) return refused(409, 'Bot offer is unavailable.');
      if (this.#pair(p, ticket, now, samples)) return;
      const bots = this.#bots(p, this.#botUsage(id, now), now);
      if (Object.keys(body).length === 0) {
        // Older lobbies offered only the original unrated Practice.
        this.#reserve(id, null, 'practice', now, { bot: { ...bots[0], k: 0 }, source: 'fallback' });
      } else {
        const offer = this.#offer(bots, p.rating);
        if (!botTermsMatch(body, offer)) {
          return refused(409, 'Bot offer changed. Refresh the queue.');
        }
        this.#reserve(id, null, 'bot', now, { bot: offer, source: 'fallback' });
      }
      samples.push(['fallback', 1]);
      return;
    }
    if (action === 'join' && ticket) {
      this.sql.exec('UPDATE tickets SET seen=? WHERE player=?', now, id);
      this.#pair(p, ticket, now, samples);
      return;
    }
    if (ticket) return refused(409, 'Leave the ranked queue first.');
    let bot;
    if (action === 'challenge' || action === 'practice') {
      const botId = action === 'practice' ? 'practice' : body.id;
      bot = this.#bots(p, this.#botUsage(id, now), now).find(candidate => candidate.id === botId);
      if (!bot) return refused(400, 'Unknown bot.');
      if (!bot.unlocked) return refused(409, 'This bot is locked.');
      if (action === 'challenge' && !botTermsMatch(body, bot)) {
        return refused(409, 'Bot terms changed. Refresh the challenge.');
      }
    }
    if (!this.#allowAdmission(p, now)) return refused(429, 'Too many joins. Try again in a minute.');
    if (action === 'join') {
      this.sql.exec('INSERT INTO tickets(player,joined,seen) VALUES(?,?,?)', id, now, now);
      samples.push(['queued', 1]);
      this.#pair(p, { joined: now }, now, samples);
    } else if (bot) {
      this.#reserve(id, null, action === 'practice' ? 'practice' : 'bot', now, { bot, source: action });
    } else {
      this.sql.exec('INSERT INTO invites(token,match,host,expires) VALUES(?,?,?,?)',
        crypto.randomUUID(), crypto.randomUUID(), id, now + INVITE_TTL);
    }
  }

  lobby(id, action = 'status', body = {}, admitted = true) {
    const now = Date.now(), samples = [];
    const reply = this.ctx.storage.transactionSync(() => {
      this.#expire(now);
      let p = this.#player(id);
      if (!p) {
        this.sql.exec('INSERT INTO players(id,alias,seen) VALUES(?,?,?)', id, generatedAlias(), now);
        p = this.#player(id);
      } else this.sql.exec('UPDATE players SET seen=? WHERE id=?', now, id);
      const error = this.#act(p, action, body ?? {}, now, samples, admitted);
      return error ?? this.#status(id, now, samples);
    });
    // Populate the cache only from committed data, including this request's profile edit.
    if (reply.profile) {
      Object.assign(reply.profile, this.#standing(reply.profile, id));
      reply.board = this.board();
    }
    // Submit only committed transitions. Analytics Engine holds aggregate timings and counts.
    for (const [event, value] of samples) {
      try {
        this.env.METRICS?.writeDataPoint({ indexes: ['arena'], blobs: [POOL, event], doubles: [value] });
      } catch { console.error(new Error('Arena queue metric unavailable')); }
    }
    return reply;
  }

  roster(id, player) {
    this.sql.exec('UPDATE players SET seen=? WHERE id=?', Date.now(), player);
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
      // A waiting claim from an unavailable policy voids; a completed game still settles on its pins.
      if ((row.ruleset && row.ruleset !== this.anchors.ruleset) ||
          (row.bot_id && row.version !== this.anchors.version) || now >= row.expires) return false;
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
        // Anti-cheat: a guest costs one request, so a provisional loser may be a throwaway. It cannot pay
        // points to an established player. The game still counts. See DECISIONS.md, "Anti-cheat".
        const gainer = delta > 0 ? a : b, payer = delta > 0 ? b : a;
        if (delta && gainer.established && !payer.established) delta = 0;
        this.sql.exec('UPDATE players SET rating=rating+?, games=games+1 WHERE id=?', delta, row.a);
        this.sql.exec('UPDATE players SET rating=rating-?, games=games+1 WHERE id=?', delta, row.b);
        this.#unlocks(this.#player(row.a));
        this.#unlocks(this.#player(row.b));
      }
      if (row.bot_id && reason !== 'void') {
        const previous = this.#unlocks(this.#player(row.a));
        if (row.k > 0) {
          delta = eloDelta(this.#player(row.a).rating, row.elo, winner === null ? 0.5 : Number(winner === 0), row.k);
          this.sql.exec('UPDATE players SET rating=rating+? WHERE id=?', delta, row.a);
        }
        if (reason === 'horn' && winner === 0 && row.successor) this.#unlock(row.a, row.successor);
        const earned = [...this.#unlocks(this.#player(row.a))].find(([bot, natural]) =>
          natural && !previous.get(bot) && !this.anchors.bots.slice(0, 3).some(starter => starter.id === bot))?.[0];
        this.sql.exec('UPDATE bot_terms SET settled=1, unlocked=? WHERE match=?',
          earned ?? null, row.id);
      }
      this.sql.exec('UPDATE matches SET ended=?,reason=?,winner=?,delta=? WHERE id=?',
        Date.now(), reason, winner, delta, row.id);
      if (reason === 'horn' && (row.kind === 'ranked' || row.k > 0)) {
        // Count the new horn inside the settlement transaction. Older ranked matches lack settings.
        this.sql.exec(`UPDATE players SET established=1 WHERE id IN (?,?) AND established=0 AND EXISTS (
          SELECT 1 FROM matches m LEFT JOIN match_settings s ON s.match=m.id
          WHERE (m.a=players.id OR m.b=players.id) AND m.reason='horn' AND (m.kind='ranked' OR s.k>0)
          LIMIT 1 OFFSET ?
        )`, row.a, row.b, PROVISIONAL_GAMES - 1);
      }
      this.#release(row);
      return { ok: true, applied: true };
    });
  }
}
