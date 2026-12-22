import { DurableObject } from 'cloudflare:workers';
import { handle, takeOne, readSpend, originAllowed, clientKey, keyedTag, utcDay } from './core.mjs';
import { handleBoard, handlePulse, boardTop, boardPut, boardRemove, boardStart, boardPulse, boardLater, boardAlarm, armDays, armQuietly, daySweep } from './board.mjs';
import { seederFor, proverFor } from './bots.mjs';
import { handleRiver, riverRead, riverStart, riverAdd, riverSweep } from './river.mjs';
import { handleLangRequest, langAdd, langRead } from './langreq.mjs';
import { ROOM, isRelay, roomName, roomMessage, relayMessage, rateWindow, needsRound, freshRound, freeId, gameOf, limitsOf, seatKey } from './room.mjs';
import { TABLE, tableName, tableMessage, freshTable, sit, move, again, shown, writeWindow } from './table.mjs';
import { CLUB, handleClub, clubVouch, clubMake, clubRead, clubJoin, clubLeave, clubPut, clubRemove, clubExpiry, clubCount, clubCheck, clubMadeWith, clubHas, clubRoom, clubTable, clubUntable, roomRequest, roomSpend, roomSweep } from './club.mjs';

// One instance of this class (named "global") counts model calls per UTC day for the shared daily cap. A second instance,
// named "river", holds Lantern's weekly co-op total (river.mjs); it reuses this class so that no migration is needed. A third,
// named "lang-requests", counts requests for another language (langreq.mjs), the same way.
export class DailyCounter extends DurableObject {
  take(day, cap, endpoint = 'persona') { return takeOne(this.ctx.storage.sql, day, cap, endpoint); }
  spend(day) { return readSpend(this.ctx.storage.sql, day); }
  riverRead(week) { return riverRead(this.ctx.storage.sql, week); }
  // who (core.mjs addressTag) is stored only as keyedTag of it, here and in langAdd, Board.put, clubCheck and clubTake.
  async riverStart(r, now, who = null) { const ip = await keyedTag(this.ctx.storage.sql, utcDay(now), who); const out = riverStart(this.ctx.storage.sql, r, now, ip); await this.riverArm(now); return out; }
  async riverAdd(q, now, week) { const out = riverAdd(this.ctx.storage.sql, q, now, week); await this.riverArm(now); return out; }
  // Only the river sets this alarm: it sweeps old tickets and last week's rows when nobody plays (river.mjs riverSweep),
  // and past days' address keys at midnight UTC (board.mjs daySweep). An alarm already due earlier is kept, so new
  // tickets do not postpone it.
  async riverArm(now) {
    const due = [riverSweep(this.ctx.storage.sql, now), daySweep(this.ctx.storage.sql, now)].filter(t => t !== null);
    const at = due.length ? Math.min(...due) : null, set = await this.ctx.storage.getAlarm();
    if (at === null) { if (set !== null) await this.ctx.storage.deleteAlarm(); return; }
    if (set === null || set > at) await this.ctx.storage.setAlarm(at);
  }
  // The river's alarm, or the language requests' (lang-requests keeps address hashes for the UTC day: board.mjs armDays).
  // Each object runs only its own code: river code would make river tables in lang-requests.
  async alarm() {
    const now = Date.now();
    if (this.ctx.storage.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'lang_day'").toArray().length) await armDays(this.ctx.storage, now, null, true);
    else await this.riverArm(now);
  }
  async langAdd(q, day, who) { const out = langAdd(this.ctx.storage.sql, q, day, await keyedTag(this.ctx.storage.sql, day, who)); await armQuietly(this.ctx.storage, Date.parse(day)); return out; }
  async langRead() { const out = langRead(this.ctx.storage.sql); await armQuietly(this.ctx.storage, Date.now()); return out; }
}

// One instance per game (named by the game) holds that game's shared leaderboard. See board.mjs. game names the board,
// so a board with bot rows (bots.mjs) can write them; the bots are run here, inside the object, never by a request's body.
export class Board extends DurableObject {
  // Each call also deletes what is past its keep and arms the retention alarm (board.mjs armDays), so the first call after a
  // quiet spell or a deploy cleans the older days; a failure there is logged, not answered. A read without a clock (a test)
  // leaves that to the alarm.
  async top(limit, day, game, now) { const rows = boardTop(this.ctx.storage.sql, limit, day, this.bots(game)); if (now) await armQuietly(this.ctx.storage, now); return rows; }
  async put(q, now, need, day, perSecond, game, who = null, hours = undefined) { who = await keyedTag(this.ctx.storage.sql, utcDay(now), who); const out = boardPut(this.ctx.storage.sql, q, now, undefined, need, day, { perSecond, hours, bots: this.bots(game), prove: proverFor(game), who }); await armQuietly(this.ctx.storage, now); return out; }
  async remove(id, now, day, game) { const out = boardRemove(this.ctx.storage.sql, id, now, day, this.bots(game)); await armQuietly(this.ctx.storage, now); return out; }
  // A ticket arms the sweep too (review 2026-12-07), so an abandoned one goes after RUN.hours with no other request; an
  // earlier alarm (bot seeding) is kept.
  async start(r, now) { const out = boardStart(this.ctx.storage.sql, r, now); await armQuietly(this.ctx.storage, now); return out; }
  async pulse(day, game, now) { const out = boardPulse(this.ctx.storage.sql, day, this.bots(game), now); if (now) await armQuietly(this.ctx.storage, now); return out; }
  // The board's seeder, given a way to finish outside the request: later() notes the day and sets the alarm (now), and the
  // alarm writes the rows (Sling's bots wait for their garden this way; bots.mjs slingBots).
  bots(game) {
    const bots = seederFor(game), storage = this.ctx.storage;
    if (!bots || typeof storage.setAlarm !== 'function') return bots;
    return (day, sql) => bots(day, sql, () => {
      boardLater(sql, game, day);
      Promise.resolve(storage.setAlarm(Date.now())).catch(error => console.error(error));
    });
  }
  // Friends' clubs (club.mjs). clubVouch runs on a public daily board and only reads. The others run on an object named
  // club:<CODE> (or club:count), which no board call can reach. A write that keeps a club sets its expiry alarm.
  clubVouch(r, id, s, day) { return clubVouch(this.ctx.storage.sql, r, id, s, day); }
  // The same check, and the name the public board shows for that id (null when its row was trimmed): a club shows that
  // name, so a retry sent under an edited name cannot put another name in the club than the board has.
  clubVouchName(r, id, s, day) { const sql = this.ctx.storage.sql; if (!clubVouch(sql, r, id, s, day)) return null; return { n: sql.exec('SELECT n FROM scores WHERE id = ? AND b = 0', id).toArray()[0]?.n ?? null }; } // a failed read fails the request; the page's next score asks again
  async clubCheck(day, who) { const out = clubCheck(this.ctx.storage.sql, day, await keyedTag(this.ctx.storage.sql, day, who)); await armQuietly(this.ctx.storage, Date.parse(day)); return out; }
  async clubMadeWith(day, kh) { const out = clubMadeWith(this.ctx.storage.sql, day, kh); await armQuietly(this.ctx.storage, Date.parse(day)); return out; }
  clubHas(k) { return clubHas(this.ctx.storage.sql, k); }
  async clubTake(day, who, kh = '', code = '', today = utcDay(Date.now())) { const tag = await keyedTag(this.ctx.storage.sql, day, who); const out = clubCount(this.ctx.storage.sql, day, tag, kh, code, kh ? today : day); await armQuietly(this.ctx.storage, Date.parse(day)); return out; }
  // A club made past a cap (another make won the race) is taken back whole.
  async clubDrop() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async clubRead(day) { const out = clubRead(this.ctx.storage.sql, day); if (out.ok) await armQuietly(this.ctx.storage, Date.parse(day)); return out; }
  // A removal leaves the id in club_gone for the day, so it sets the alarm that sweeps it (and keeps the idle expiry).
  async clubRemove(id, now = Date.now()) { const out = clubRemove(this.ctx.storage.sql, id, now); await this.clubArm(now); return out; }
  // Every club write sets the alarm the same way: the stored idle expiry (a call that changed nothing moves nothing), or
  // sooner for the day's rows (armDays) and the room's (roomSweep). A club already past its expiry keeps the alarm it has.
  async clubArm(now) {
    const sql = this.ctx.storage.sql, at = clubExpiry(sql, now);
    if (typeof at !== 'number') return;
    const room = roomSweep(sql, now);
    await armDays(this.ctx.storage, now, room === null ? at : Math.min(at, room), true);
  }
  clubMake(name, k, now) { return this.clubKept(clubMake(this.ctx.storage.sql, name, k, now), now); }
  clubJoin(k, now) { return this.clubKept(clubJoin(this.ctx.storage.sql, k, now), now); }
  clubPut(q, now) { return this.clubKept(clubPut(this.ctx.storage.sql, q, now), now); }
  roomSpend(month, n, limit) { return roomSpend(this.ctx.storage.sql, month, n, limit); }
  // Only room calls wait for a pending report. Its reply resets the batch and may close the room.
  #reporting;
  async #roomRequest(now, run, poll = false) {
    while (this.#reporting) await this.#reporting;
    const { out, report } = roomRequest(this.ctx.storage.sql, this.env, now, run);
    if (report) this.#reporting = report.finally(() => { this.#reporting = null; });
    // Arm before waiting on the counter. The last member may leave and clear the alarm during the RPC.
    if (out.ok) {
      if (poll) await this.#roomAlarm(now);
      else await this.clubArm(now);
    }
    if (report) await report;
    return out;
  }
  // The club's room (club.mjs CLUB_ROOM). The room itself is asked for often, so it sets an alarm only when none is due
  // sooner (as a read does); the club's alarm reads the expiry again when it fires. Setting a table is a write, as a join is.
  // No sweep here (it reads whole tables): only an alarm by the next midnight UTC, when the room's rows are looked at again.
  async #roomAlarm(now) {
    try { const due = Date.parse(utcDay(now)) + 86400_000, set = await this.ctx.storage.getAlarm(); if (set === null || set > due) await this.ctx.storage.setAlarm(due); } catch (error) { console.error(error); }
  }
  clubRoom(k, now, quiet) { return this.#roomRequest(now, sql => clubRoom(sql, k, now, quiet), true); }
  clubTable(q, now) { return this.#roomRequest(now, sql => clubTable(sql, q, now)); }
  clubUntable(q, now) { return this.#roomRequest(now, sql => clubUntable(sql, q, now)); }
  // deleteAll leaves the alarm set, so it is deleted first.
  async clubLeave(k, now) { const out = clubLeave(this.ctx.storage.sql, k, now); if (out.empty) { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); return out; } return this.clubKept(out, now); }
  // A club's alarm: its idle expiry, or the next midnight UTC while it holds a day's scores, whichever comes first.
  async clubKept(out, now) { if (out.ok) await this.clubArm(now); return out; }
  // One alarm for both kinds of object. A club (club.mjs keeps its tables) expires or looks again later, and is never
  // seeded. Any other object (a public board, club:count) writes bot rows a request left for it (board.mjs boardAlarm);
  // clubExpiry answers 'none' for it, so it is never deleted whole. Both then delete what is past its keep (armDays) and
  // set the next alarm. A failure there throws, and the platform runs the alarm again.
  async alarm() {
    const sql = this.ctx.storage.sql, now = Date.now(), at = clubExpiry(sql, now);
    if (at === 'drop') { await this.ctx.storage.deleteAll(); return; }
    if (at === 'none') boardAlarm(sql, seederFor);
    const room = at === 'none' ? null : roomSweep(sql, now);
    await armDays(this.ctx.storage, now, at === 'none' ? null : room === null ? at : Math.min(at, room), true);
  }
}

// One instance per <game>/<code>. An alarm handles the Ready deadline. Socket attachments carry the
// readiness and round state through hibernation and disappear when the sockets close.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.clients = new Map(); this.round = null;
    for (const ws of ctx.getWebSockets()) {
      const c = ws.deserializeAttachment();
      if (!c || ws.readyState !== 1) continue;
      this.clients.set(ws, c);
      if (c.round && (!this.round || c.round.start > this.round.start)) this.round = c.round;
    }
    this.clearFinishedRound(Date.now());
  }
  save(ws, c) { ws.serializeAttachment(c); }
  send(ws, q) { try { ws.send(JSON.stringify(q)); } catch { try { ws.close(1011, 'socket error'); } catch {} this.drop(ws); } }
  broadcast(q, except) { for (const ws of [...this.clients.keys()]) if (ws !== except) this.send(ws, q); }
  clearFinishedRound(now) {
    if (!this.round || !needsRound(this.round, [...this.clients.values()], now)) return;
    this.round = null;
    for (const [ws, c] of this.clients) {
      c.round = null; c.inRound = false; c.done = false;
      this.save(ws, c);
    }
  }
  startIfReady(now) {
    if (this.round) return;
    const racers = [...this.clients].filter(([, c]) => c.readyBy != null);
    if (!racers.length || (racers.length < this.clients.size && now < racers[0][1].readyBy)) return;

    const round = freshRound(crypto.getRandomValues(new Uint32Array(1))[0], now);
    this.round = round;
    for (const [ws, c] of this.clients) {
      c.round = round; c.inRound = c.readyBy != null; c.done = false; c.readyBy = null;
      this.save(ws, c);
    }
    for (const [ws] of racers) {
      if (!this.clients.has(ws)) continue;
      // Older clients ignore this frame and still accept the original round frame.
      const ids = racers.filter(([socket]) => this.clients.has(socket)).map(([, c]) => c.id);
      this.send(ws, { t: 'roster', ids });
      if (this.clients.has(ws)) this.send(ws, { t: 'round', ...round });
    }
  }
  // A race socket that has not said hi by its hiBy is closed. Run at each arrival and at the alarm, so a silent socket
  // holds its place at most until someone else wants it (no alarm of its own: the one alarm is the Ready deadline's).
  sweep(now) {
    for (const [ws, c] of [...this.clients]) if (c.hiBy != null && now >= c.hiBy) { try { ws.close(1008, 'no hello'); } catch {} this.drop(ws); }
  }
  alarm() { const now = Date.now(); this.sweep(now); this.startIfReady(now); }
  drop(ws) {
    // A close can wake an evicted object after getWebSockets() has already omitted the closing socket.
    const c = this.clients.get(ws) ?? ws.deserializeAttachment(); if (!c) return;
    this.clients.delete(ws); ws.serializeAttachment(null);
    const now = Date.now();
    this.clearFinishedRound(now);
    this.broadcast({ t: 'leave', id: c.id });
    this.startIfReady(now);
  }
  fetch(request) {
    if (request.method !== 'GET') return new Response('method', { status: 405 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('websocket required', { status: 426 });
    const now = Date.now();
    this.sweep(now);
    this.clearFinishedRound(now);
    this.startIfReady(now);
    // A relay room (RELAY in room.mjs) has two seats and passes frames on; a returning seat key replaces its own stale socket.
    const url = new URL(request.url), game = gameOf(roomName(url.pathname)), relay = isRelay(game), key = relay ? seatKey(url.searchParams.get('k')) : null;
    if (key) for (const [old, c] of [...this.clients]) if (c.k === key) { try { old.close(4003, 'replaced'); } catch {} this.drop(old); }
    const pair = new WebSocketPair(), ws = pair[1];
    // The ninth socket (the third in a relay room) gets a WebSocket close, not an HTTP error. It never becomes a participant.
    const id = freeId([...this.clients.values()], limitsOf(game).sockets);
    if (id === null) { ws.accept(); ws.close(4001, 'room full'); return new Response(null, { status: 101, webSocket: pair[0] }); }
    const peers = [...this.clients.values()].map(c => ({ id: c.id, n: c.n }));
    this.ctx.acceptWebSocket(ws);
    const c = { id, n: 'Boat', times: [], readyBy: null, inRound: false, done: false, round: this.round };
    if (relay) { c.game = game; c.k = key; } else c.hiBy = now + ROOM.helloMs;
    this.clients.set(ws, c); this.save(ws, c);
    this.send(ws, { t: 'you', id, peers, round: this.round });
    this.broadcast({ t: 'join', id, n: c.n }, ws);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  webSocketMessage(ws, text) {
    const c = this.clients.get(ws); if (!c) return;
    const now = Date.now(), rate = rateWindow(c.times, now, limitsOf(c.game).messages); c.times = rate.times;
    if (!rate.ok) { ws.close(1008, 'message rate'); this.drop(ws); return; }
    this.save(ws, c);
    if (isRelay(c.game)) { const r = relayMessage(text); if (r) this.broadcast({ t: 'r', id: c.id, d: r.d }, ws); return; }
    const q = roomMessage(text); if (!q) return;
    if (q.t === 'hi') {
      c.n = q.n; c.hiBy = null; this.save(ws, c); this.broadcast({ t: 'join', id: c.id, n: c.n }, ws);
    } else if (q.t === 'ready') {
      this.clearFinishedRound(now);
      this.startIfReady(now);
      if (this.round || !this.clients.has(ws) || c.readyBy != null) return;
      const deadline = [...this.clients.values()].find(client => client.readyBy != null)?.readyBy;
      c.readyBy = deadline ?? now + ROOM.readyMs;
      this.save(ws, c);
      this.startIfReady(now);
      if (deadline == null && c.readyBy != null) return this.ctx.storage.setAlarm(c.readyBy);
    } else if (!this.round || c.inRound) {
      if (q.t === 'p') this.broadcast({ ...q, id: c.id }, ws);
      else {
        if (c.inRound) {
          c.done = true; this.save(ws, c);
          this.clearFinishedRound(now);
        }
        this.broadcast({ ...q, id: c.id });
      }
    }
  }
  webSocketClose(ws, code, reason) {
    this.drop(ws);
    try { if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code, reason); else ws.close(); } catch {}
  }
  webSocketError(ws) { try { ws.close(1011, 'socket error'); } catch {} this.drop(ws); }
}

// One instance per <game>/<code>: a friends' table for a turn-based game. Unlike Room, this one writes to storage:
// the seats (a random key and a cleaned name each), the seed and the list of moves, so a player who drops gets the game back.
// An alarm deletes all of it after TABLE.idleMs without a move or a join. No address is stored and nothing is logged.
export class Table extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.table = null;
    this.ready = ctx.blockConcurrencyWhile(async () => { this.table = (await ctx.storage.get('table')) ?? null; });
  }
  seed() { return crypto.getRandomValues(new Uint32Array(1))[0]; }
  sockets() { return this.ctx.getWebSockets().filter(ws => ws.readyState === 1); }
  on() { return [...new Set(this.sockets().map(ws => ws.deserializeAttachment()?.seat).filter(seat => Number.isInteger(seat)))]; }
  send(ws, q) { try { ws.send(JSON.stringify(q)); } catch { try { ws.close(1011, 'socket error'); } catch {} } }
  broadcast(q) { for (const ws of this.sockets()) if (Number.isInteger(ws.deserializeAttachment()?.seat)) this.send(ws, q); }
  // The alarm is set once per object lifetime: alarm() moves it on from table.touched, so each write need not set it again.
  async keep(now) { await this.ctx.storage.put('table', this.table); if (!this.armed) { await this.ctx.storage.setAlarm(now + TABLE.idleMs); this.armed = true; } }
  // A frame that can write spends the socket's write budget; over it the socket is closed, as a frame flood is.
  spend(ws, c, now) { const w = writeWindow(c.w, now); c.w = w.times; ws.serializeAttachment(c); if (!w.ok) ws.close(1008, 'write rate'); return w.ok; }
  async fetch(request) {
    if (request.method !== 'GET') return new Response('method', { status: 405 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('websocket required', { status: 426 });
    const named = tableName(new URL(request.url).pathname);
    if (!named) return new Response('not found', { status: 404 });
    const pair = new WebSocketPair(), ws = pair[1], now = Date.now();
    // An unseated socket past TABLE.helloMs gives its place up first (a socket from before `at` existed counts as overdue).
    for (const other of this.sockets()) { const c = other.deserializeAttachment(); if (c && !Number.isInteger(c.seat) && now - (c.at ?? 0) >= TABLE.helloMs) { other.serializeAttachment(null); try { other.close(4005, 'no hello'); } catch {} } }
    // Seats are few, but a page may reconnect before its old socket has closed. Sixteen sockets is far above any honest use.
    if (this.sockets().length >= 16) { ws.accept(); ws.close(4001, 'full'); return new Response(null, { status: 101, webSocket: pair[0] }); }
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ game: named.game, seat: null, times: [], at: now });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws, text) {
    await this.ready;
    const c = ws.deserializeAttachment(); if (!c) return;
    const now = Date.now(), rate = rateWindow(c.times, now); c.times = rate.times; ws.serializeAttachment(c);
    if (!rate.ok) { ws.close(1008, 'message rate'); return; }
    const q = tableMessage(text); if (!q) return;
    if (q.t === 'hi') {
      // A socket takes a seat once; a page sends hi only when its socket opens. A repeat would only rewrite the table.
      if (Number.isInteger(c.seat) || !this.spend(ws, c, now)) return;
      this.table ??= freshTable(TABLE.games[c.game].seats, this.seed(), now);
      const got = sit(this.table, q, this.on(), this.seed(), now);
      if (got.refuse) { this.send(ws, { t: 'no', why: got.refuse }); ws.close(got.refuse === 'full' ? 4001 : 4002, got.refuse); return; }
      // One socket per seat: a second tab or a reconnect takes the seat over and the older socket is closed.
      for (const other of this.sockets()) if (other !== ws && other.deserializeAttachment()?.seat === got.seat) { other.serializeAttachment(null); try { other.close(4003, 'moved'); } catch {} }
      c.seat = got.seat; ws.serializeAttachment(c);
      await this.keep(now);
      const t = this.table, seats = shown(t, this.on());
      this.send(ws, { t: 'you', seat: got.seat, v: t.v, game: t.game, seed: t.seed, seats, log: t.log, again: t.again });
      this.broadcast({ t: 'seats', seats });
      return;
    }
    if (!Number.isInteger(c.seat) || !this.table) return;
    if (q.t === 'again' && (this.table.seats.some(s => !s) || this.table.again.includes(c.seat))) return; // changes nothing
    if (!this.spend(ws, c, now)) return;
    if (q.t === 'm') {
      const result = move(this.table, c.seat, q, now, c.game);
      if (result === 'ok') { await this.keep(now); this.broadcast({ t: 'm', i: q.i, s: c.seat, m: q.m }); }
      // A page that is behind, or ahead of the table, gets the whole list again and replaces what it has.
      // A move the referee refuses is answered with its place: the page (kit/room.js) forgets it instead of sending it again.
      // A move past TABLE.moves is refused the same way (review 2026-12-07): sending the list again made the page resend it.
      // A move made before every seat is taken is refused too (lab-b6r): unanswered, the page waited on it for ever.
      else if (result === 'early' || result === 'illegal' || result === 'long') this.send(ws, { t: 'refused', i: q.i });
      else if (result === 'stale') { const t = this.table; this.send(ws, { t: 'you', seat: c.seat, v: t.v, game: t.game, seed: t.seed, seats: shown(t, this.on()), log: t.log, again: t.again }); }
    } else if (q.t === 'again') {
      const started = again(this.table, c.seat, this.seed(), now);
      await this.keep(now);
      if (started) this.broadcast({ t: 'game', game: this.table.game, seed: this.table.seed });
      else this.broadcast({ t: 'again', s: c.seat });
    }
  }
  async left(ws) {
    await this.ready;
    const c = ws.deserializeAttachment(); ws.serializeAttachment(null);
    if (!c || !Number.isInteger(c.seat) || !this.table) return;
    // The seat stays the player's own; only its light goes out. The socket that is closing is no longer counted.
    const on = [...new Set(this.sockets().filter(other => other !== ws).map(other => other.deserializeAttachment()?.seat).filter(seat => Number.isInteger(seat)))];
    for (const other of this.sockets()) if (other !== ws && Number.isInteger(other.deserializeAttachment()?.seat)) this.send(other, { t: 'seats', seats: shown(this.table, on) });
  }
  async webSocketClose(ws, code, reason) {
    await this.left(ws);
    try { if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code, reason); else ws.close(); } catch {}
  }
  async webSocketError(ws) { try { ws.close(1011, 'socket error'); } catch {} await this.left(ws); }
  async alarm() {
    await this.ready;
    const now = Date.now();
    if (this.table && now - this.table.touched < TABLE.idleMs) { await this.ctx.storage.setAlarm(this.table.touched + TABLE.idleMs); this.armed = true; return; }
    for (const ws of this.sockets()) { try { ws.close(4004, 'table closed'); } catch {} }
    this.table = null; this.armed = false; await this.ctx.storage.deleteAll();
  }
}

// Tables have their own, looser limit: friends on one Wi-Fi share an address, and a phone reconnects whenever it wakes.
export async function handleTable(request, env) {
  const named = tableName(new URL(request.url).pathname);
  if (!named) return new Response('not found', { status: 404 });
  if (!originAllowed(request.headers.get('Origin'))) return new Response('origin', { status: 403 });
  if (request.method !== 'GET') return new Response('method', { status: 405 });
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('websocket required', { status: 426 });
  const ip = clientKey(request);
  try { if (!(await env.TABLE_JOIN.limit({ key: `table:${ip}` })).success) return new Response('busy', { status: 429 }); } catch (error) { console.error('limiter', error); return new Response('busy', { status: 429 }); }
  try { return await env.TABLE.get(env.TABLE.idFromName(named.name)).fetch(request); } catch { return new Response('table', { status: 503 }); }
}

// Validate before touching the room. Address keys stay in the limiter; no address reaches a room attachment.
export async function handleRoom(request, env) {
  const name = roomName(new URL(request.url).pathname);
  if (!name) return new Response('not found', { status: 404 });
  if (!originAllowed(request.headers.get('Origin'))) return new Response('origin', { status: 403 });
  if (request.method !== 'GET') return new Response('method', { status: 405 });
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('websocket required', { status: 426 });
  // TABLE_JOIN, as tables have (review 2026-12-07): a race room has eight seats, and with PER_IP's 6 a minute the seventh friend
  // on one Wi-Fi was refused and raced offline. Each room still takes at most its own number of sockets (ROOM, RELAY).
  const ip = clientKey(request);
  try { if (!(await env.TABLE_JOIN.limit({ key: `room:${ip}` })).success) return new Response('busy', { status: 429 }); } catch (error) { console.error('limiter', error); return new Response('busy', { status: 429 }); }
  try { return await env.ROOM.get(env.ROOM.idFromName(name)).fetch(request); } catch { return new Response('room', { status: 503 }); }
}

export default {
  async fetch(request, env, ctx) {
    try {
      const path = new URL(request.url).pathname;
      if (path.startsWith('/lab-api/board/')) return await handleBoard(request, env, ctx, { cache: caches.default });
      if (path === '/lab-api/pulse') return await handlePulse(request, env, ctx, { cache: caches.default });
      if (path.startsWith('/lab-api/club/')) return await handleClub(request, env, ctx, { cache: caches.default });
      if (path === '/lab-api/river') return await handleRiver(request, env, ctx, { cache: caches.default });
      if (path === '/lab-api/lang-request') return await handleLangRequest(request, env, ctx, { cache: caches.default });
      if (path.startsWith('/lab-api/room/')) return await handleRoom(request, env);
      if (path.startsWith('/lab-api/table/')) return await handleTable(request, env);
      return await handle(request, env, ctx, { cache: caches.default });
    } catch {
      return new Response('{"error":"server"}', { status: 502, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
  },
};
