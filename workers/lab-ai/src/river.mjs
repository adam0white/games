// "Light the long river": a weekly co-op total for Lantern. GET and POST /lab-api/river. Every finished Lantern run of a
// player who shares on Lantern's board adds its distance (metres) to one total for the ISO week (UTC, from Monday 00:00).
// When the total reaches the goal, every page shows the river lit. Nobody is ranked; the answer has no names.
// Stored, for one week only: a hash of (week, the player's board id) with that player's metres and last time, the week's
// total, and the run tickets (a random run id, a time and a hash of (day, address)) for RIVER.hours. No address, no name.
// The week's rows go at the first read or post of the next week, and the object's alarm (riverSweep) removes tickets
// when their time is up and the week's rows when it turns, also when nobody plays. One instance of an existing Durable Object class holds it
// (DailyCounter, named 'river'), so no migration is needed.
// Distances are reported by the page. A run ticket caps them: a run's metres may not pass the time since its ticket at the
// fastest speed the boat can go, and one player's runs may not overlap in time. This bounds a forged total; it does not
// prove a run (security review 2026-12-01; see NOTES.md).
// A board id is made on the phone, so a sender can use many. What bounds a sender is the address (2026-12-01): one address
// holds at most RIVER.perAddress open tickets, so it adds at most perAddress x perSecond metres a second, as that many boats.
import { originAllowed, readCapped, clientKey, addressTag, utcDay } from './core.mjs';

// The kill switch: true makes the river read-only. GET still answers; every POST gets 503 { error: 'paused' }.
export const READ_ONLY = false;
// goal: metres for the week. The first goal is a guess (about 60 endless runs, or 130 story nights); tune it from the
// totals. perRun: a longer run is counted up to this (the page cuts it too, kit/river.js).
// perSecond (2026-12-01, was 60): the most metres a second a run may claim, over the whole run. Lantern's sim with no
// hazards and a boost taken at every place a power can lie (one per 26 river units) averages 34.4 m/s on night 50 after
// five rebirths (780 m in 22.7 s), 33.8 m/s on the top tower level and 30 m/s on the endless river up to perRun (about
// 1,000 s). A tower try that starts part-way up the top level (sim.js startAt) is faster still over its few seconds:
// 387 m in 8.4 s from floor 5 with a boost at once. The ticket can reach the server up to 4 s after the run starts. At
// 40 m/s those short tries need up to 212 m of slack with the ticket 4 s late; slack (was 50) is 250 m. A test runs the
// sim against this bound.
// hours (was 6): a ticket's life, and how long a used one is remembered. The slowest honest perRun is an endless run of
// about half an hour; two hours leaves room for pauses. A run paused past it adds nothing.
// keep: open tickets in all; a full table drops its oldest (2026-12-01; until then it refused, so a flood refused everyone).
// perAddress: open tickets one address may hold; a new one past it drops that address's oldest (a family on one Wi-Fi
// playing at once, and runs the page left without an end).
export const RIVER = { goal: 100_000, perSecond: 40, slack: 250, perRun: 30_000, hours: 2, keep: 20_000, perAddress: 4, body: 256, cacheSeconds: 20, cacheVersion: 1 };
// The winter-solstice week (owner brief, 2026-11-30): the week of 2026-12-21 is named "the longest night". Copy only.
export const THEMES = { '2026-W52': 'solstice' };

// The ISO week of a time, in UTC: '2026-W49'. Weeks start on Monday; week 1 holds the year's first Thursday.
export function isoWeek(ms) {
  const d = new Date(ms), day = (d.getUTCDay() + 6) % 7; // Monday 0
  const thursday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3);
  const year = new Date(thursday).getUTCFullYear(), first = Date.UTC(year, 0, 4), firstDay = (new Date(first).getUTCDay() + 6) % 7;
  const n = 1 + Math.round((thursday - (first - firstDay * 86400_000 + 3 * 86400_000)) / (7 * 86400_000));
  return `${year}-W${String(n).padStart(2, '0')}`;
}

const goodId = v => typeof v === 'string' && /^[A-Za-z0-9-]{20,64}$/.test(v);
// { start: true, r } for a run ticket; { id, r, m } to add a finished run: id is the player's board id, r the run's ticket,
// m whole metres from 1 to RIVER.perRun (a longer run is cut to perRun by the page and the server alike).
export function validateRiver(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (body.start === true) return keys.length === 2 && goodId(body.r) ? { start: true, r: body.r } : null;
  if (keys.length !== 3 || !goodId(body.id) || !goodId(body.r) || !Number.isInteger(body.m) || body.m < 1 || body.m > RIVER.perRun) return null;
  return { id: body.id, r: body.r, m: body.m };
}

// The storage, run inside the Durable Object against its SQLite. A Durable Object handles one call at a time.
function tables(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS river_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  sql.exec("CREATE TABLE IF NOT EXISTS river_runs (r TEXT PRIMARY KEY, t INTEGER NOT NULL, ip TEXT NOT NULL DEFAULT '')");
  sql.exec('CREATE TABLE IF NOT EXISTS river_done (r TEXT PRIMARY KEY, who TEXT NOT NULL, m INTEGER NOT NULL, t INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS river_people (who TEXT PRIMARY KEY, m INTEGER NOT NULL, last INTEGER NOT NULL)');
  // A river_runs from before 2026-12-01 has no address hash. Add it once; the schema mark makes later calls skip this.
  if (getMeta(sql, 'schema') !== '2') {
    // A new table has it already. Any other failure is thrown (sweep 2026-12-02): the mark is set only once the column exists.
    try { sql.exec("ALTER TABLE river_runs ADD COLUMN ip TEXT NOT NULL DEFAULT ''"); } catch (error) { if (!/duplicate column/i.test(String(error?.message ?? error))) throw error; }
    setMeta(sql, 'schema', '2');
  }
  // Swept, evicted and counted by time and address (review 2026-12-07): without these each ticket read every row.
  sql.exec('CREATE INDEX IF NOT EXISTS river_runs_t ON river_runs (t)');
  sql.exec('CREATE INDEX IF NOT EXISTS river_runs_ip ON river_runs (ip, t)');
  sql.exec('CREATE INDEX IF NOT EXISTS river_done_t ON river_done (t)');
}
const getMeta = (sql, k) => sql.exec('SELECT v FROM river_meta WHERE k = ?', k).toArray()[0]?.v ?? '';
const setMeta = (sql, k, v) => sql.exec('INSERT INTO river_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v));
// The week only moves forward: a request stamped late on Sunday that arrives after Monday's first one does not empty the new week.
function roll(sql, week) {
  tables(sql);
  const stored = getMeta(sql, 'week');
  if (stored < week) { sql.exec('DELETE FROM river_people'); setMeta(sql, 'week', week); setMeta(sql, 'total', 0); }
  return stored > week ? stored : week;
}
/** The week's state: { week, total, goal, people, done }. people counts players (there are no bots on the river). */
export function riverRead(sql, week) {
  const now = roll(sql, week), total = Number(getMeta(sql, 'total')) || 0;
  const people = sql.exec('SELECT COUNT(*) AS c FROM river_people').toArray()[0].c;
  return { week: now, total, goal: RIVER.goal, people, done: total >= RIVER.goal };
}
/** A run ticket. Old tickets go; a used ticket does not open again. ip: the keyed address hash (core.mjs keyedTag). Past
 * RIVER.perAddress that address's oldest ticket goes, and a full table drops its oldest (as board.mjs boardStart does). */
const expire = (sql, now) => { for (const table of ['river_runs', 'river_done']) sql.exec(`DELETE FROM ${table} WHERE t < ?`, now - RIVER.hours * 3600_000); };
export function riverStart(sql, r, now, ip = '') {
  tables(sql);
  expire(sql, now);
  if (sql.exec('SELECT 1 FROM river_done WHERE r = ?', r).toArray().length) return { ok: true };
  if (sql.exec('SELECT 1 FROM river_runs WHERE r = ?', r).toArray().length) return { ok: true };
  if (ip) {
    const mine = sql.exec('SELECT COUNT(*) AS c FROM river_runs WHERE ip = ?', ip).toArray()[0].c - RIVER.perAddress + 1;
    if (mine > 0) sql.exec('DELETE FROM river_runs WHERE r IN (SELECT r FROM river_runs WHERE ip = ? ORDER BY t ASC LIMIT ?)', ip, mine);
  }
  const over = sql.exec('SELECT COUNT(*) AS c FROM river_runs').toArray()[0].c - RIVER.keep + 1;
  if (over > 0) sql.exec('DELETE FROM river_runs WHERE r IN (SELECT r FROM river_runs ORDER BY t ASC LIMIT ?)', over);
  sql.exec('INSERT OR IGNORE INTO river_runs (r, t, ip) VALUES (?, ?, ?)', r, now, ip);
  return { ok: true };
}
/** Add a finished run's metres. who is the hashed player (riverWho). Returns { ok, state } or { ok: false, why: 'run' }.
 * A ticket works once; the same post sent again (its answer was lost) gets the state again and adds nothing. */
export function riverAdd(sql, { who, r, m }, now, week) {
  // who is hashed with the request's week. Once the object has moved to a later week, that id would count as a new player there.
  if (roll(sql, week) !== week) return { ok: false, why: 'run' };
  expire(sql, now); // a stale ticket is refused below as no ticket, and its row is gone
  const no = why => ({ ok: false, why });
  const run = sql.exec('SELECT t FROM river_runs WHERE r = ?', r).toArray()[0];
  if (!run) { const was = sql.exec('SELECT who, m FROM river_done WHERE r = ?', r).toArray()[0]; return was && was.who === who && was.m === m ? { ok: true, state: riverRead(sql, week) } : no('run'); }
  if (now < run.t || now - run.t > RIVER.hours * 3600_000) return no('run');
  // One player's runs do not overlap: the time counted starts at this ticket or at the player's last counted run, whichever is later.
  const person = sql.exec('SELECT m, last FROM river_people WHERE who = ?', who).toArray()[0];
  const from = Math.max(run.t, person?.last ?? 0);
  if (m > Math.max(0, now - from) / 1000 * RIVER.perSecond + RIVER.slack) return no('run');
  sql.exec('INSERT INTO river_people (who, m, last) VALUES (?, ?, ?) ON CONFLICT(who) DO UPDATE SET m = m + excluded.m, last = excluded.last', who, m, now);
  setMeta(sql, 'total', (Number(getMeta(sql, 'total')) || 0) + m);
  sql.exec('DELETE FROM river_runs WHERE r = ?', r);
  sql.exec('INSERT OR REPLACE INTO river_done (r, who, m, t) VALUES (?, ?, ?, ?)', r, who, m, now);
  return { ok: true, state: riverRead(sql, week) };
}

/** For the object's alarm: removes tickets and used-ticket rows past RIVER.hours and, once the week has turned, the
 * week's player rows. Returns when to sweep again (ms): the next ticket's expiry or the next Monday 00:00 UTC while player
 * rows remain, whichever is first; null when nothing is left. */
export function riverSweep(sql, now) {
  roll(sql, isoWeek(now));
  expire(sql, now);
  const firsts = ['river_runs', 'river_done'].map(t => sql.exec(`SELECT MIN(t) AS t FROM ${t}`).toArray()[0]?.t).filter(t => t != null);
  const first = firsts.length ? Math.min(...firsts) : null;
  const d = new Date(now), monday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - (d.getUTCDay() + 6) % 7 + 7);
  const people = sql.exec('SELECT COUNT(*) AS c FROM river_people').toArray()[0].c;
  const next = [first == null ? null : first + RIVER.hours * 3600_000 + 1, people ? monday : null].filter(t => t !== null);
  return next.length ? Math.min(...next) : null;
}

// The player's board id is never stored here: only a hash of it with the week, so a row cannot be matched to another
// week. It has no secret, so anyone holding the board's stored ids can compute it and match a row to a board name (review
// 2026-12-07; an independent weekly id needs a Lantern change, deferred). 32 hex characters.
export async function riverWho(id, week) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`river:${week}:${id}`)));
  return [...bytes.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const json = (status, body, origin) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(originAllowed(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) },
});
const cacheKey = week => new Request(`https://games-lab-ai.cache/river/v${RIVER.cacheVersion}/${week}`);
const shape = s => ({ week: s.week, total: s.total, goal: s.goal, people: s.people, done: s.done, ...(THEMES[s.week] ? { theme: THEMES[s.week] } : {}) });

// deps.cache is a Cache (caches.default in the Worker); deps.now a clock and deps.readOnly the switch, for the tests.
export async function handleRiver(request, env, ctx = { waitUntil() {} }, deps = {}) {
  const url = new URL(request.url), origin = request.headers.get('Origin');
  if (url.pathname !== '/lab-api/river') return json(404, { error: 'not found' }, origin);
  // Same rule as a board: a page on the site sends no Origin with a GET, so only a foreign Origin is refused.
  if (origin ? !originAllowed(origin) : request.method !== 'GET') return json(403, { error: 'origin' }, null);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600', Vary: 'Origin' } });
  }
  // A slow body can cross Monday 00:00 UTC, so a POST stamps the time again once the body is read (sweep 2026-12-02).
  const stamp = () => { const now = deps.now ? deps.now() : Date.now(), week = isoWeek(now); return { now, week, key: cacheKey(week) }; };
  let { now, week, key } = stamp();
  const cache = deps.cache;
  const river = () => env.DAILY.get(env.DAILY.idFromName('river'));
  if (request.method === 'GET') {
    if (cache) { const hit = await cache.match(key); if (hit) return json(200, await hit.json(), origin); }
    let state;
    try { state = shape(await river().riverRead(week)); } catch (error) { console.error(error); return json(503, { error: 'river' }, origin); }
    if (cache) ctx.waitUntil(cache.put(key, new Response(JSON.stringify(state), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${RIVER.cacheSeconds}` } })));
    return json(200, state, origin);
  }
  if (request.method !== 'POST') return json(405, { error: 'method' }, origin);
  if (deps.readOnly ?? READ_ONLY) return json(503, { error: 'paused' }, origin);
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) return json(400, { error: 'type' }, origin);
  if (Number(request.headers.get('Content-Length') || 0) > RIVER.body) return json(413, { error: 'size' }, origin);
  let text;
  try { text = await readCapped(request, RIVER.body); } catch { return json(400, { error: 'body' }, origin); }
  if (text === null || text.length > RIVER.body) return json(413, { error: 'size' }, origin);
  let body;
  try { body = JSON.parse(text); } catch { return json(400, { error: 'json' }, origin); }
  const q = validateRiver(body);
  if (!q) return json(400, { error: 'fields' }, origin);
  ({ now, week, key } = stamp());
  // The shared per-address limiter, under keys of the river's own. The address is the limiter's key only; it is not stored.
  const ip = clientKey(request);
  try { if (!(await env.PER_IP.limit({ key: `${q.start ? 'riverrun' : 'river'}:${ip}` })).success) return json(429, { error: 'busy' }, origin); } catch (error) { console.error('limiter', error); return json(429, { error: 'busy' }, origin); }
  if (q.start) {
    try { return (await river().riverStart(q.r, now, await addressTag('river', utcDay(now), request))).ok ? json(200, { ok: true }, origin) : json(503, { error: 'runs' }, origin); } catch (error) { console.error(error); return json(503, { error: 'river' }, origin); }
  }
  let out;
  try { out = await river().riverAdd({ who: await riverWho(q.id, week), r: q.r, m: q.m }, now, week); } catch (error) { console.error(error); return json(503, { error: 'river' }, origin); }
  if (!out.ok) return json(422, { error: 'run' }, origin);
  if (cache) ctx.waitUntil(cache.delete(key));
  return json(200, shape(out.state), origin);
}
