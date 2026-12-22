// A leaderboard shared between players: GET and POST /lab-api/board/<game>. One SQLite-backed Durable Object per
// game holds one row per player: a random id made on the player's phone, the name they typed, their best score. For the
// day's people count it also keeps, for the current UTC day only, which ids posted (the seen table, PEOPLE below).
// No account, no password, no address and nothing else about the player is stored, and nothing is logged. For the
// per-address cap on new ids (BOARD.perAddressNew) a keyed hash of (board, day, address) is kept for that day only (core.mjs keyedTag).
// Scores are reported by the page. A run ticket limits them: the page says when an endless run starts, and a score
// is accepted only if that much time has passed. This caps how fast a false score can grow; it does not prove a run.
import { originAllowed, utcDay, readCapped, clientKey, addressTag } from './core.mjs';

// maxScore: Lantern's endless score is ten points a second, so one million is more than a day of play.
// body: the most bytes a post may carry; proofBody, a post with a proof (LIMITS[game].proof): 40 throws of about 35 bytes
// each and the usual fields fit in about 1,700.
// dailyNew: new ids a board takes in a UTC day, worldwide. perAddressNew (2026-12-01): new ids one address may add to a
// board in a UTC day, so one address cannot spend the whole of dailyNew.
export const BOARD = { games: ['lantern', 'sling', 'breath', 'matchmaker', 'lantern-fp', 'ant-swarm'], top: 20, keep: 500, name: 16, maxScore: 1_000_000, body: 256, proofBody: 2048, dailyNew: 2000, perAddressNew: 20, cacheSeconds: 20, cacheVersion: 1 };
// Run tickets. slack covers clock and network delay. Each game's perSecond and need are in LIMITS below.
// Daily boards: every player gets the same river for one UTC day, and the board starts empty each day. The first read or
// post of a new day removes the day before's rows. sling-daily (2026-11-30): Seed Sling's "Today's garden". Sling posted to
// the all-time board 'sling' before, which mixed scores from different gardens; that board keeps its rows for reading.
export const DAILY = ['lantern-daily', 'sling-daily'];
// Closed boards (2026-11-30): games whose page is gone from experiments/. They still answer a read, and their stored rows
// stay, but a score or a ticket gets 410. A removal is still taken (2026-12-02), so a stored row can always be taken away. The test checks that none of them has a folder again.
// 'sling' (2026-12-01): the page is there but posts only to sling-daily, so the old all-time board takes no more posts.
export const CLOSED = ['breath', 'matchmaker', 'lantern-fp', 'ant-swarm', 'sling'];
// hours: how long a used ticket and a removed id are remembered, and the default ticket life (LIMITS[game].hours).
export const RUN = { slack: 50, hours: 6, keep: 20000 };
// Limits per game (2026-11-30). These were Lantern's numbers applied to every game; each game now has its own line, and a
// game with no line gets DEFAULT_LIMITS, which is exactly what every game had before. max: the highest score a post may carry.
// perSecond: how fast a score may grow during a run with a ticket. need: scores are refused without a ticket.
// hours: how long a ticket may be used (RUN.hours unless set).
export const DEFAULT_LIMITS = { perSecond: 18, max: BOARD.maxScore, need: false, hours: RUN.hours };
// Lantern (security review 2026-12-01; until then 18 a second, 1,000,000 and 6 h, so a ticket left open posted about
// 388,000). sim.js scores 10 a second of play plus 8 a second while a boost lasts (2.5 s a boost); play time never runs
// ahead of the clock (the page caps a frame at 0.1 s). With no hazards and a boost taken at every place a power can lie
// (one per 26 river units), the endless score is 10.8 a second at 1 min, 12.0 at 10 min, 13.0 at 1 h and 13.2 at 2 h.
// 14 covers that with the ticket reaching the server 4 s late; a test runs the sim against it. max: 100,000, the
// page's own ENDLESS_TOP (experiments/lantern/dare-river.js), close to three hours of play at 10 a second. hours: 3, so a
// run long enough to reach max at the plain 10 a second still counts; a run paused past 3 h does not.
// Today's river (lantern-daily) is the same endless river on a seed of the day, so it has the same line.
const LANTERN = { perSecond: 14, max: 100_000, need: true, hours: 3 };
export const LIMITS = {
  lantern: { ...LANTERN },
  'lantern-daily': { ...LANTERN },
  // Sling scores a won garden once, at the win, as 1,000,000 - 1000 per seed - 1 per second; the score does not grow
  // during a run. So for Sling, perSecond only sets the shortest run the board believes: a score s needs a ticket at least
  // s / perSecond seconds old. The page itself holds the end of a won garden on screen for 0.9 s before Share appears
  // (experiments/sling/main.js, endDelay), after at least one throw. Half of that, 0.5 s, leaves room for network delay
  // on the ticket. max: a win uses at least one seed, so 999,000 is the most a real garden scores. 999,000 / 0.5 s.
  // This refuses a post with no ticket and makes each post spend one ticket; it does not prove the garden was won.
  // proof (2026-11-30): a post must also carry the run's throws, and the board replays them (bots.mjs slingProof). A page
  // from before then sends none and gets 422. Sling's page now posts to sling-daily only.
  sling: { perSecond: 1_998_000, max: 999_000, need: true, proof: true, hours: RUN.hours },
  'sling-daily': { perSecond: 1_998_000, max: 999_000, need: true, proof: true, hours: RUN.hours },
};
export const limitsFor = game => (Object.hasOwn(LIMITS, game) ? LIMITS[game] : DEFAULT_LIMITS);
// Bot rows (2026-11-30). A daily board can hold a few rows written by the server itself: the score a fixed computer
// player gets on today's river. They carry b: 1 so a page can tag them, and their names say "bot" as well. Only the
// Durable Object writes them (boardBots below); a public post that carries b is refused. A bot's id is "bot:<policy>",
// which fails goodId, so no post or removal can reach a bot row. Bots do not count against the day's new-player cap and
// are not counted in BOARD.keep, so they never push a person off the board. A person cannot take a bot's name.
// Lantern: drift, careful, greedy. Sling: quick, careful, shaky (a Careful bot on each game's board).
export const BOT_NAMES = { drift: 'Drift bot', careful: 'Careful bot', greedy: 'Greedy bot', quick: 'Quick bot', shaky: 'Shaky bot' };
// The feed: the newest personal bests on a board. One row per event, the newest FEED.keep kept per board.
export const FEED = { keep: 30, pulse: 20, top: 5, cacheSeconds: 30, cacheVersion: 3 };
// "N people played today" on /today/ and the root page (2026-11-30): people (never bots) who posted a score to a board this
// UTC day, best or not. Boards whose pages share one player id are one id space: Lantern's two boards both use
// lantern-board-id, Sling has its own sling-board-id. Ids are counted once within a space; across spaces the largest count
// is taken, never the sum, so one phone on Lantern and Sling is not two people. The number is a floor, and it is left out
// below PEOPLE.min so a quiet day does not show "1 person". The ids stay between the board objects and the Worker.
export const PEOPLE = { min: 3, spaces: { lantern: 'lantern', 'lantern-daily': 'lantern', sling: 'sling', 'sling-daily': 'sling' } };
// The boards /lab-api/pulse asks, in this order: only games with a live page (experiments/<game>/, a daily board under its
// game's). breath, matchmaker, lantern-fp and ant-swarm have no page now; their boards and stored rows stay as they are,
// they are just not asked. Nor is 'sling' since 2026-11-30: Sling's page posts to sling-daily. The test checks each name
// here against the folders.
export const PULSE_GAMES = ['lantern', ...DAILY];

// Stricter than the game's own name field: letters, digits, space and _ . - only, at most 16 characters. Markup characters never reach another player's screen as typed.
export const tidyName = v => (typeof v === 'string' ? v.normalize('NFKC').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, BOARD.name).trim() : '');
// A basic filter for rude names (owner, 2026-11-23). A name it catches is stored as "Player". It is a short English list
// and it will miss things; it is not a moderation system. The same list and rule as experiments/kit/names.js, which says
// how it works (words, and the three kinds ANY, START and WORD; 2026-11-30, lab-b7o); scripts/names.test.mjs keeps the two in step.
const ANY = ['fuck', 'bitch', 'whore', 'nigg', 'asshole', 'hitler'];
const START = ['shit', 'cunt', 'slut', 'pussy', 'bastard', 'retard', 'faggot'];
const WORD = ['nazi', 'neonazi', 'penis', 'vagina', 'porn', 'porno', 'pornstar', 'fag'];
const ALLOW = ['shital', 'shitara', 'slutsky', 'niggli'];
// Left out on purpose because they sit inside ordinary names and words: sex (Essex), dick (Dickens), cock (Hancock), rape (grape).
const SWAPS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };
const nameWords = s => { const out = []; let run = ''; for (const w of s.toLowerCase().replace(/\p{M}/gu, '').split(/[^\p{L}]+/u)) { if (w.length === 1) run += w; else if (w) { if (run) out.push(run); run = ''; out.push(w); } } if (run) out.push(run); return out.filter(w => !ALLOW.includes(w)); };
export const rudeName = n => { const s = String(n ?? '').normalize('NFKC').replace(/[0134578]/g, d => SWAPS[d]), plain = nameWords(s), all = [...plain, ...nameWords(s.replace(/(\p{Ll})(?=\p{Lu})|(\p{Lu})(?=\p{Lu}\p{Ll})/gu, '$1$2 '))], flat = plain.join(''); return ANY.some(w => flat.includes(w)) || all.some(t => START.some(w => t.startsWith(w)) || WORD.some(w => t === w || t === `${w}s`)); };
// A person may not pose as a bot (security review 2026-12-01; until then the names were compared exactly, so "Drift.bot"
// and "Drlft bot" passed). The name is flattened (lower case, no spaces, dots, dashes or underscores, digit swaps undone);
// it may not end in "bot" or equal a bot's flattened name. This also turns Abbot, Talbot and Robot into Player; a letter
// from another script (a Cyrillic o) still passes.
const flatName = n => n.toLowerCase().replace(/[ _.-]/g, '').replace(/[0134578]/g, d => SWAPS[d]);
const BOT_FLAT = Object.values(BOT_NAMES).map(flatName);
const botName = n => { const flat = flatName(n); return flat.endsWith('bot') || BOT_FLAT.includes(flat); };
export const shownName = v => { const n = tidyName(v); return n && (rudeName(n) || botName(n)) ? 'Player' : n; };
const goodId = v => typeof v === 'string' && /^[A-Za-z0-9-]{20,64}$/.test(v);

// Accepts { start: true, r } for a run ticket, { id, n, s } or { id, n, s, r } to post a score, or { id, remove: true } to take
// the player's row away. On a game with a proof (LIMITS[game].proof) a score may also carry p, an object; it needs r, and
// what is in it is checked by the game's prover in the Durable Object. r is a random id for one run; it is not the player's id. Returns the clean request or null.
// game picks the score limit (limitsFor); with no game the default applies. b (the bot label) is never accepted from a
// page: bot rows are written by the server only. The key counts below would refuse it too; this line says so on purpose.
export function validateScore(body, game) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (Object.hasOwn(body, 'b')) return null;
  const keys = Object.keys(body);
  if (body.start === true) return keys.length === 2 && goodId(body.r) ? { start: true, r: body.r } : null;
  if (!goodId(body.id)) return null;
  if (body.remove === true) return keys.length === 2 ? { id: body.id, remove: true } : null;
  const ticket = 'r' in body, proof = 'p' in body;
  if (proof && (!limitsFor(game).proof || !ticket || !body.p || typeof body.p !== 'object' || Array.isArray(body.p))) return null;
  if (keys.length !== 3 + ticket + proof || !('n' in body) || !('s' in body) || (ticket && !goodId(body.r))) return null;
  const n = shownName(body.n);
  if (!n || !Number.isInteger(body.s) || body.s < 1 || body.s > limitsFor(game).max) return null;
  return proof ? { id: body.id, n, s: body.s, r: body.r, p: body.p } : ticket ? { id: body.id, n, s: body.s, r: body.r } : { id: body.id, n, s: body.s };
}

// The storage, run inside the Durable Object against its SQLite (sql.exec as in ctx.storage.sql). A Durable
// Object handles one call at a time, so each function below is one step that nothing else can interleave.
function tables(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS scores (id TEXT PRIMARY KEY, n TEXT NOT NULL, s INTEGER NOT NULL, t INTEGER NOT NULL, b INTEGER NOT NULL DEFAULT 0)');
  sql.exec('CREATE INDEX IF NOT EXISTS scores_best ON scores (s DESC, t ASC)');
  sql.exec('CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, n INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS runs (r TEXT PRIMARY KEY, t INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  // done: a used ticket with the score it carried, so the same post sent twice is answered twice. gone: an id whose row was taken away.
  sql.exec('CREATE TABLE IF NOT EXISTS done (r TEXT PRIMARY KEY, id TEXT NOT NULL, s INTEGER NOT NULL, t INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS gone (id TEXT PRIMARY KEY, t INTEGER NOT NULL)');
  // feed: a new personal best. The id stays inside the object, so a removal can take the player's events away too.
  sql.exec('CREATE TABLE IF NOT EXISTS feed (k INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, n TEXT NOT NULL, s INTEGER NOT NULL, t INTEGER NOT NULL, b INTEGER NOT NULL DEFAULT 0)');
  // seen: the people who posted a score on this UTC day, kept for that day only (PEOPLE above).
  sql.exec('CREATE TABLE IF NOT EXISTS seen (day TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (day, id))');
  // newby: new ids per address hash on this UTC day (BOARD.perAddressNew). Only today's rows are kept.
  sql.exec('CREATE TABLE IF NOT EXISTS newby (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who))');
  // The ticket tables are swept, evicted and searched by time (review 2026-12-07): without these each ticket read every row.
  for (const t of ['runs', 'done', 'gone']) sql.exec(`CREATE INDEX IF NOT EXISTS ${t}_t ON ${t} (t)`);
  // A board made before 2026-11-30 has a scores table without b. Add it once; the schema mark makes later calls skip this.
  if ((sql.exec("SELECT v FROM meta WHERE k = 'schema'").toArray()[0]?.v ?? '') !== '2') {
    // A new table has it already. Any other failure is thrown (sweep 2026-12-02): the mark is set only once the column exists.
    try { sql.exec('ALTER TABLE scores ADD COLUMN b INTEGER NOT NULL DEFAULT 0'); } catch (error) { if (!/duplicate column/i.test(String(error?.message ?? error))) throw error; }
    sql.exec("INSERT INTO meta (k, v) VALUES ('schema', '2') ON CONFLICT(k) DO UPDATE SET v = excluded.v");
  }
}
const setMeta = (sql, k, v) => sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, v);
const getMeta = (sql, k) => sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]?.v ?? '';
function feedAdd(sql, id, n, s, t, b = 0) {
  sql.exec('INSERT INTO feed (id, n, s, t, b) VALUES (?, ?, ?, ?, ?)', id, n, s, t, b);
  sql.exec('DELETE FROM feed WHERE k NOT IN (SELECT k FROM feed ORDER BY t DESC, k DESC LIMIT ?)', FEED.keep);
}
// A daily board keeps one day's rows. day is the UTC day (YYYY-MM-DD) for a daily board and nothing for the others.
// The day only moves forward: a request stamped just before midnight can arrive after the first one of the new day,
// and it must not empty the new day's board.
// bots: for a board with bot rows, a function from a day to [{ id, n, s }] (bots.mjs). The bots are written once for the
// board's own day (the stored one, never an older day a late request names), the first time anything touches that day.
// BOTS: the version of the bot rows. A day's rows are written once and marked in meta as "<day> v<version>"; raising the
// version makes every board write its day's bot rows again on the first request after a deploy (2026-12-03: Sling's bots
// got aiming time, and the rows of the day stood at the old scores). People's rows are never touched by this.
export const BOTS = { version: 2 };
export const botStamp = day => `${day} v${BOTS.version}`;
function roll(sql, day, bots = null, now = Date.now()) {
  tables(sql);
  if (!day) return;
  const stored = getMeta(sql, 'day');
  if (stored < day) { sql.exec('DELETE FROM scores'); setMeta(sql, 'day', day); }
  const current = stored > day ? stored : day;
  // The feed keeps the board's own day too: an older day's events (yesterday's river, yesterday's bots) are not today's.
  sql.exec('DELETE FROM feed WHERE t < ?', Date.parse(current));
  // Seeding never fails the request that set it off: whatever goes wrong is logged and the board answers without it.
  if (bots && getMeta(sql, 'bots') !== botStamp(current)) { try { boardBots(sql, current, bots, now); } catch (error) { console.error(error); } }
}
/** Write the day's bot rows, replacing any older ones. Reached only from inside the Durable Object, never from a post. */
export function boardBots(sql, day, bots, now) {
  tables(sql);
  let rows = [];
  // The runs are the same for everyone, so a failure would fail again: it is logged and the day is marked done all the same.
  // null: the rows are not ready (bots.mjs slingBots); nothing is written and the day stays open, so a later call writes them.
  try { rows = bots(day, sql); } catch (error) { console.error(error); }
  if (rows === null) return;
  if (!Array.isArray(rows)) rows = [];
  sql.exec('DELETE FROM scores WHERE b = 1');
  // The bots' older events go too, so a second writing of the day's rows does not leave both sets in the pulse.
  sql.exec('DELETE FROM feed WHERE b = 1');
  for (const r of rows) {
    if (!/^bot:[a-z]{1,16}$/.test(r.id) || !Number.isInteger(r.s) || r.s < 1 || r.s > BOARD.maxScore) continue;
    sql.exec('INSERT OR REPLACE INTO scores (id, n, s, t, b) VALUES (?, ?, ?, ?, 1)', r.id, r.n, r.s, now);
    feedAdd(sql, r.id, r.n, r.s, now, 1);
  }
  setMeta(sql, 'bots', botStamp(day));
}
// A seeder that needs work too long for a request (Sling's garden build) asks for the board's alarm: boardLater notes the
// board and day, and boardAlarm, run by the alarm outside any request, writes the rows. The alarm catches everything, so
// a failure is logged once and not retried; the day is then marked done as boardBots marks it.
export function boardLater(sql, game, day) { tables(sql); setMeta(sql, 'later', JSON.stringify([game, day])); }
// An object that never held a board has no meta table: the alarm then returns and creates nothing.
export function boardAlarm(sql, seederFor, now = Date.now()) {
  let later;
  try { later = getMeta(sql, 'later'); } catch { return; }
  if (!later) return;
  try {
    sql.exec("DELETE FROM meta WHERE k = 'later'");
    const [game, day] = JSON.parse(later), bots = seederFor(game);
    // Only the board's own day, and only once.
    if (bots && day === getMeta(sql, 'day') && getMeta(sql, 'bots') !== botStamp(day)) boardBots(sql, day, bots, now);
  } catch (error) { console.error(error); }
}
// Retention (sweep 2026-12-02). seen and newby are kept "for that UTC day only", and done and gone for RUN.hours, but they
// were pruned only by the next post or ticket, so on a quiet board a device id or an address hash stayed for days. daySweep
// deletes them by their own rule; the object runs it on each call and from its alarm, which armDays sets for the next time
// something is due (river.mjs riverSweep is the model). The same rule covers a club's scores (club.mjs), the club counter's
// address hashes and the language requests' (langreq.mjs). On a daily board an older day's people and feed go too; meta.day
// stays, so roll() still writes the new day's bots. All-time rows (a board's best scores, a club's members) are not touched.
// day_key: the day's key for stored address values (core.mjs keyedTag); it goes with the day's rows (2026-12-02).
const BY_DAY = ['seen', 'newby', 'days', 'club_scores', 'club_gone', 'club_made', 'club_made_by', 'club_made_key', 'lang_day', 'day_key'], BY_AGE = ['runs', 'done', 'gone'];
/** Delete what is past its keep and return when to look again (ms), or null. Creates no table. A failure throws, so the alarm is retried. */
export function daySweep(sql, now) {
  const have = new Set(sql.exec("SELECT name FROM sqlite_master WHERE type = 'table'").toArray().map(r => r.name));
  const today = utcDay(now), start = Date.parse(today), keep = RUN.hours * 3600_000;
  for (const t of BY_DAY) if (have.has(t)) sql.exec(`DELETE FROM ${t} WHERE day < ?`, today);
  for (const t of BY_AGE) if (have.has(t)) sql.exec(`DELETE FROM ${t} WHERE t < ?`, now - keep);
  const daily = have.has('meta') && have.has('scores') && have.has('feed') ? getMeta(sql, 'day') : '';
  if (daily && daily < today) { sql.exec('DELETE FROM scores WHERE b = 0'); sql.exec('DELETE FROM feed WHERE b = 0 AND t < ?', start); }
  const any = q => sql.exec(q).toArray().length > 0;
  let next = BY_DAY.some(t => have.has(t) && any(`SELECT 1 FROM ${t} LIMIT 1`)) || (daily && any('SELECT 1 FROM scores WHERE b = 0 LIMIT 1')) ? start + 86400_000 : null;
  // runs too (review 2026-12-07): an open ticket nobody used was swept only when something else woke the object.
  for (const t of BY_AGE) { const first = have.has(t) ? sql.exec(`SELECT MIN(t) AS t FROM ${t}`).toArray()[0]?.t : null; if (first != null) next = Math.min(next ?? Infinity, first + keep + 1); }
  return next;
}
/** Sweep, then make sure the alarm comes by the next due time (or later, a club's idle expiry). replace: from the alarm
 * itself, or a club write, which owns its alarm; otherwise an earlier alarm (bot seeding, boardLater) is kept. */
export async function armDays(storage, now, later = null, replace = false) {
  const due = [daySweep(storage.sql, now), later].filter(t => t !== null);
  if (!due.length || typeof storage.setAlarm !== 'function') return;
  const at = Math.min(...due);
  if (!replace) { if (typeof storage.getAlarm !== 'function') return; const set = await storage.getAlarm(); if (set !== null && set <= at) return; }
  await storage.setAlarm(at);
}
// From a request: a sweep that fails is logged and never fails the answer (the alarm still retries it).
export const armQuietly = (storage, now) => armDays(storage, now).catch(error => console.error(error));
const shownRow = r => (r.b ? { n: r.n, s: r.s, b: 1 } : { n: r.n, s: r.s });
/** A run ticket: the run's random id and the time it started. Old tickets go; a full table drops its oldest to make room.
 * (Until 2026-12-01 a full table refused new tickets, so filling it refused every honest score on a ticketed board.) */
export function boardStart(sql, r, now) {
  tables(sql);
  for (const table of ['runs', 'done', 'gone']) sql.exec(`DELETE FROM ${table} WHERE t < ?`, now - RUN.hours * 3600_000);
  if (sql.exec('SELECT 1 FROM done WHERE r = ?', r).toArray().length) return { ok: true }; // a used ticket does not open again
  if (sql.exec('SELECT 1 FROM runs WHERE r = ?', r).toArray().length) return { ok: true };
  const over = sql.exec('SELECT COUNT(*) AS c FROM runs').toArray()[0].c - RUN.keep + 1;
  if (over > 0) sql.exec('DELETE FROM runs WHERE r IN (SELECT r FROM runs ORDER BY t ASC LIMIT ?)', over);
  sql.exec('INSERT OR IGNORE INTO runs (r, t) VALUES (?, ?)', r, now);
  return { ok: true };
}
/** The best rows, best first. The ids stay inside: a row is { n, s } for a person and { n, s, b: 1 } for a bot. */
export function boardTop(sql, limit = BOARD.top, day = null, bots = null, now = Date.now()) {
  roll(sql, day, bots, now);
  return sql.exec('SELECT n, s, b FROM scores ORDER BY s DESC, t ASC LIMIT ?', limit).toArray().map(shownRow);
}
/** For /lab-api/pulse: the top people and the bots, and the newest personal bests, { n, s, t } with b: 1 on a bot's.
 * ids: the people who played today (PEOPLE), for the Worker to count across boards; the Worker never sends them on. */
export function boardPulse(sql, day = null, bots = null, now = Date.now()) {
  roll(sql, day, bots, now);
  // The best FEED.top people, and the bots apart from them, so the bots never take a person's place in the pulse.
  const best = b => sql.exec('SELECT n, s, b FROM scores WHERE b = ? ORDER BY s DESC, t ASC LIMIT ?', b, FEED.top).toArray();
  const rows = [...best(0), ...best(1)].sort((x, y) => y.s - x.s).map(shownRow);
  const feed = sql.exec('SELECT n, s, t, b FROM feed ORDER BY t DESC, k DESC LIMIT ?', FEED.pulse).toArray().map(r => ({ ...shownRow(r), t: r.t }));
  // Who played today: a post today (seen), or a best set today by a board from before seen existed. Never a bot.
  const start = Date.parse(utcDay(now));
  const ids = sql.exec('SELECT id FROM seen WHERE day = ? UNION SELECT id FROM scores WHERE b = 0 AND t >= ?', utcDay(now), start).toArray().map(r => r.id);
  return { rows, feed, today: ids.length >= PEOPLE.min ? ids.length : 0, ids };
}
// The people count across boards from each board's ids (PEOPLE): distinct within an id space, the largest space wins.
export function peopleToday(answers) {
  const spaces = new Map();
  for (const a of answers) {
    const space = PEOPLE.spaces[a.game] ?? a.game;
    if (!spaces.has(space)) spaces.set(space, new Set());
    for (const id of Array.isArray(a.ids) ? a.ids : []) spaces.get(space).add(id);
  }
  const n = Math.max(0, ...[...spaces.values()].map(s => s.size));
  return n >= PEOPLE.min ? n : 0;
}
/** Keep the player's best score and newest name. A new player counts against the day's cap. Returns { ok, place, rows };
 * a refusal carries why: 'run' (no ticket, a ticket older than hours (the game's LIMITS line; RUN.hours by default), a
 * ticket from another UTC day on a daily board, or
 * more score than the run's time allows), 'gone' (the id's row was taken away) or 'cap'. A ticket works once; the same post
 * sent again (the first answer was lost on the way) gets the answer again and changes nothing. */
// b is not read from the request: a person's row is always written with b = 0, whatever the caller passes.
// prove: for a game with a proof, (sql, day, p, s, ticketAgeMs) => true when p shows a run that earns s (bots.mjs). It
// runs after the ticket's checks, so a post without a good ticket costs no replay. Its day is the board's day, or the
// ticket's UTC day on a board that is not daily. A post with no p, or a p that fails, is refused as 'run'. p is not stored.
// A p that fails spends the ticket (2026-12-01), so one ticket buys at most one replay.
// who: the keyed address hash (core.mjs keyedTag) for BOARD.perAddressNew; a new id past it is refused as 'address'.
// A daily board that has moved on to a later day than the request's refuses it as 'run' (a slow post from before midnight).
// hours: how long a ticket may be used (the game's LIMITS line; RUN.hours by default).
export function boardPut(sql, { id, n, s, r, p }, now, cap = BOARD.dailyNew, need = false, day = null, { perSecond = DEFAULT_LIMITS.perSecond, hours = RUN.hours, bots = null, prove = null, who = null } = {}) {
  roll(sql, day, bots, now);
  const no = why => ({ ok: false, why, place: 0, rows: [] });
  if (day && getMeta(sql, 'day') > day) return no('run');
  if (sql.exec('SELECT 1 FROM gone WHERE id = ?', id).toArray().length) return no('gone');
  let run = null;
  if (r) {
    run = sql.exec('SELECT t FROM runs WHERE r = ?', r).toArray()[0];
    if (!run) { const was = sql.exec('SELECT id, s FROM done WHERE r = ?', r).toArray()[0]; return was && was.id === id && was.s === s ? { ok: true, place: placeOf(sql, id), rows: boardTop(sql) } : no('run'); }
    if (now < run.t || now - run.t > hours * 3600_000 || (day && utcDay(run.t) !== day) || s > (now - run.t) / 1000 * perSecond + RUN.slack) return no('run');
  } else if (need || prove) return no('run');
  // Admission is settled before any replay (sweep 2026-12-02): a post the caps refuse costs no replay and keeps its ticket.
  // A player is new only if they have no row and did not post today: a score trimmed below BOARD.keep is still today's
  // player, so their next run is not charged as another new id.
  const old = sql.exec('SELECT s FROM scores WHERE id = ?', id).toArray()[0], today = utcDay(now);
  const fresh = !old && !sql.exec('SELECT 1 FROM seen WHERE day = ? AND id = ?', today, id).toArray().length;
  if (fresh) {
    if ((sql.exec('SELECT n FROM days WHERE day = ?', today).toArray()[0]?.n ?? 0) >= cap) return { ok: false, why: 'cap', place: 0, rows: boardTop(sql) };
    if (who) {
      sql.exec('DELETE FROM newby WHERE day < ?', today);
      if ((sql.exec('SELECT n FROM newby WHERE day = ? AND who = ?', today, who).toArray()[0]?.n ?? 0) >= BOARD.perAddressNew) return no('address');
    }
  }
  if (prove && (!p || !prove(sql, day || utcDay(run.t), p, s, now - run.t))) {
    // done with no id and s 0 matches no later post, and boardStart does not open it again.
    sql.exec('DELETE FROM runs WHERE r = ?', r);
    sql.exec("INSERT OR REPLACE INTO done (r, id, s, t) VALUES (?, '', 0, ?)", r, now);
    return no('run');
  }
  if (fresh) {
    if (who) sql.exec('INSERT INTO newby (day, who, n) VALUES (?, ?, 1) ON CONFLICT(day, who) DO UPDATE SET n = n + 1', today, who);
    sql.exec('INSERT INTO days (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1', today);
    sql.exec('DELETE FROM days WHERE day < ?', today);
  }
  if (!old) {
    sql.exec('INSERT INTO scores (id, n, s, t, b) VALUES (?, ?, ?, ?, 0)', id, n, s, now);
    // A player who already posted today but whose row was trimmed below BOARD.keep has a best we no longer know: their
    // score is not news, so it stays out of the feed (sweep 2026-12-02: a worse score showed as a new best).
    if (fresh) feedAdd(sql, id, n, s, now);
    // Only the best rows are kept, so the table cannot grow without limit. Bot rows are not counted and never trimmed here.
    sql.exec('DELETE FROM scores WHERE b = 0 AND id NOT IN (SELECT id FROM scores WHERE b = 0 ORDER BY s DESC, t ASC LIMIT ?)', BOARD.keep);
  } else if (s > old.s) { sql.exec('UPDATE scores SET n = ?, s = ?, t = ? WHERE id = ? AND b = 0', n, s, now, id); feedAdd(sql, id, n, s, now); }
  else sql.exec('UPDATE scores SET n = ? WHERE id = ? AND b = 0', n, id);
  // The player's newest name is the one shown, in the feed as on the board.
  sql.exec('UPDATE feed SET n = ? WHERE id = ? AND b = 0', n, id);
  if (r) { sql.exec('DELETE FROM runs WHERE r = ?', r); sql.exec('INSERT OR REPLACE INTO done (r, id, s, t) VALUES (?, ?, ?, ?)', r, id, s, now); }
  // Played today, best or not (PEOPLE). Only today's rows are kept.
  sql.exec('DELETE FROM seen WHERE day < ?', utcDay(now));
  sql.exec('INSERT OR IGNORE INTO seen (day, id) VALUES (?, ?)', utcDay(now), id);
  return { ok: true, place: placeOf(sql, id), rows: boardTop(sql) };
}
function placeOf(sql, id) {
  const mine = sql.exec('SELECT s, t FROM scores WHERE id = ?', id).toArray()[0];
  // A place counts people only: a bot above the player does not push their number down (the pages number people only).
  return mine ? sql.exec('SELECT COUNT(*) AS c FROM scores WHERE b = 0 AND (s > ? OR (s = ? AND t < ?))', mine.s, mine.s, mine.t).toArray()[0].c + 1 : 0;
}
/** Take the id's row and its feed events away, and remember the id for RUN.hours, so a score still on its way cannot put the row back. */
export function boardRemove(sql, id, now = Date.now(), day = null, bots = null) {
  roll(sql, day, bots, now);
  sql.exec('DELETE FROM scores WHERE id = ? AND b = 0', id);
  sql.exec('DELETE FROM feed WHERE id = ? AND b = 0', id);
  sql.exec('DELETE FROM seen WHERE id = ?', id);
  sql.exec('DELETE FROM gone WHERE t < ?', now - RUN.hours * 3600_000);
  sql.exec('INSERT OR REPLACE INTO gone (id, t) VALUES (?, ?)', id, now);
  return { ok: true, place: 0, rows: boardTop(sql) };
}

const json = (status, body, origin) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(originAllowed(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) },
});
const cacheKey = game => new Request(`https://games-lab-ai.cache/board/v${BOARD.cacheVersion}/${game}`);

// deps.cache is a Cache (caches.default in the Worker); deps.now is a clock for the tests.
export async function handleBoard(request, env, ctx = { waitUntil() {} }, deps = {}) {
  const url = new URL(request.url), origin = request.headers.get('Origin');
  const game = /^\/lab-api\/board\/([a-z0-9-]{1,40})$/.exec(url.pathname)?.[1];
  if (!game || !(BOARD.games.includes(game) || DAILY.includes(game))) return json(404, { error: 'not found' }, origin);
  // A page on the game's own site sends no Origin header with a GET, so only a foreign Origin is refused.
  if (origin ? !originAllowed(origin) : request.method !== 'GET') return json(403, { error: 'origin' }, null);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600', Vary: 'Origin' } });
  }
  const board = () => env.BOARD.get(env.BOARD.idFromName(game)), cache = deps.cache;
  // A POST is stamped again once its body is in, so a slow body from before midnight is judged by the day it arrives.
  const stamp = () => { const now = deps.now ? deps.now() : Date.now(), day = DAILY.includes(game) ? utcDay(now) : null; return { now, day, key: cacheKey(day ? `${game}/${day}` : game) }; };
  let { now, day, key } = stamp();

  if (request.method === 'GET') {
    // Reads are answered from the cache for a few seconds, so a flood of reads does not reach the Durable Object.
    if (cache) { const hit = await cache.match(key); if (hit) return json(200, await hit.json(), origin); }
    let rows;
    try { rows = await board().top(BOARD.top, day, game, now); } catch { return json(503, { error: 'board' }, origin); }
    if (cache) ctx.waitUntil(cache.put(key, new Response(JSON.stringify({ rows }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${BOARD.cacheSeconds}` } })));
    return json(200, { rows }, origin);
  }
  if (request.method !== 'POST') return json(405, { error: 'method' }, origin);
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) return json(400, { error: 'type' }, origin);
  const cap = limitsFor(game).proof ? BOARD.proofBody : BOARD.body;
  if (Number(request.headers.get('Content-Length') || 0) > cap) return json(413, { error: 'size' }, origin);
  let text;
  try { text = await readCapped(request, cap); } catch { return json(400, { error: 'body' }, origin); }
  if (text === null || text.length > cap) return json(413, { error: 'size' }, origin);
  ({ now, day, key } = stamp());
  let body;
  try { body = JSON.parse(text); } catch { return json(400, { error: 'json' }, origin); }
  // A closed board takes no ticket and no score, before the limiter is spent. A removal still works (sweep 2026-12-02):
  // its stored rows are still read, so a player who stops sharing must be able to take theirs away.
  if (CLOSED.includes(game) && body?.remove !== true) return json(410, { error: 'closed' }, origin);
  const q = validateScore(body, game), limits = limitsFor(game);
  if (!q) return json(400, { error: 'fields' }, origin);

  // The same per-address limit as the persona endpoint, counted apart from it. The address is the limiter's key only; it is not stored.
  const ip = clientKey(request);
  try { if (!(await env.PER_IP.limit({ key: `${q.start ? 'boardrun' : 'board'}:${ip}` })).success) return json(429, { error: 'busy' }, origin); } catch (error) { console.error('limiter', error); return json(429, { error: 'busy' }, origin); }

  // A ticket changes no score, so it leaves the read cache alone. Its count is apart from the score posts' count.
  if (q.start) {
    try { return (await board().start(q.r, now)).ok ? json(200, { ok: true }, origin) : json(503, { error: 'runs' }, origin); } catch { return json(503, { error: 'board' }, origin); }
  }
  let out;
  try { out = q.remove ? await board().remove(q.id, now, day, game) : await board().put(q, now, limits.need, day, limits.perSecond, game, await addressTag(`board:${game}`, utcDay(now), request), limits.hours); } catch { return json(503, { error: 'board' }, origin); }
  if (!out.ok) return out.why === 'run' ? json(422, { error: 'run' }, origin) : out.why === 'gone' ? json(410, { error: 'gone' }, origin) : out.why === 'address' ? json(429, { error: 'busy' }, origin) : json(503, { error: 'daily cap' }, origin);
  if (cache) ctx.waitUntil(cache.delete(key));
  return json(200, { place: out.place, rows: out.rows }, origin);
}

// GET /lab-api/pulse: what is happening across all boards, for the hub's Today page. One call to each board's object, all
// at once; a board that fails is left out rather than failing the answer. The whole answer is cached for FEED.cacheSeconds,
// keyed by the UTC day, so a flood of reads reaches no object. Same Origin rule as a board read. Nothing in it names a player
// beyond the name they chose to share: no ids, no addresses.
const pulseKey = day => new Request(`https://games-lab-ai.cache/pulse/v${FEED.cacheVersion}/${day}`);
export async function handlePulse(request, env, ctx = { waitUntil() {} }, deps = {}) {
  const origin = request.headers.get('Origin');
  if (new URL(request.url).pathname !== '/lab-api/pulse') return json(404, { error: 'not found' }, origin);
  if (origin ? !originAllowed(origin) : request.method !== 'GET') return json(403, { error: 'origin' }, null);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600', Vary: 'Origin' } });
  }
  if (request.method !== 'GET') return json(405, { error: 'method' }, origin);
  const now = deps.now ? deps.now() : Date.now(), day = utcDay(now), cache = deps.cache, key = pulseKey(day);
  if (cache) { const hit = await cache.match(key); if (hit) return json(200, await hit.json(), origin); }
  const games = PULSE_GAMES;
  const answers = await Promise.all(games.map(async game => {
    const daily = DAILY.includes(game);
    try {
      const out = await env.BOARD.get(env.BOARD.idFromName(game)).pulse(daily ? day : null, game, now);
      return { game, daily, rows: out.rows, today: out.today, feed: out.feed, ids: out.ids };
    } catch (error) { console.error(error); return null; }
  }));
  const ok = answers.filter(Boolean);
  if (!ok.length) return json(503, { error: 'board' }, origin);
  const boards = ok.map(({ game, daily, rows, today }) => ({ game, daily, rows, today }));
  const feed = ok.flatMap(a => a.feed.map(f => ({ game: a.game, ...f }))).sort((x, y) => y.t - x.t).slice(0, FEED.pulse);
  // people: the count only, and only from PEOPLE.min up. The ids end here.
  const people = peopleToday(ok), body = people ? { day, people, boards, feed } : { day, boards, feed };
  // A partial answer is cached too: a board that is down then costs one call per FEED.cacheSeconds, not one per read.
  if (cache) ctx.waitUntil(cache.put(key, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${FEED.cacheSeconds}` } })));
  return json(200, body, origin);
}
