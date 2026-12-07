// One per region. It answers one question: which room should the next person join? Rooms tell it how many
// people they hold and which protocol they run. The room list is memory only: if it restarts it knows no rooms,
// sends the next person to room 0, and every running room reports again within 15 seconds. A wrong answer costs
// one retry, because a full room (or a room of another protocol) refuses the join and the Worker asks again with
// that room excluded.
// It also keeps hourly totals for its region on disk (14 days), fed by the rooms' once-a-minute reports and by the
// Worker's batched refusal counts. The object `dir:lt` holds load test totals only and never has rooms.
import { DurableObject } from 'cloudflare:workers';
import { assign, clearReservations } from './assign.mjs';
import { HAUL_VERSION, isHaulMode } from '../public/haul/play/wire.js';
import { PROTO } from '../public/crumbwar/shared/config.js';
import { fold, hourOf, isPeak, HOUR, KEEP_HOURS } from './metrics.mjs';

const FRESH = 45_000;
// Live Haul seats one address key may hold per region and mode. Above 2 so households and carrier NAT still fit.
export const HAUL_SEATS_PER_ADDRESS = 6;

export class Directory extends DurableObject {
  rooms = new Map();
  peak = { hour: 0, peakPeople: 0, peakRoom: 0 };
  // The object named 'alerts' also keeps the short list of things a person should hear about (a room that was
  // lost, a room that ran slow). It names rooms, never players.
  alert(kind, room, test, detail) {
    const sql = this.ctx.storage.sql, now = Date.now();
    sql.exec('CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, kind TEXT, room TEXT, test INTEGER, detail TEXT)');
    sql.exec('INSERT INTO alerts (at, kind, room, test, detail) VALUES (?, ?, ?, ?, ?)', now, String(kind).slice(0, 40), String(room).slice(0, 40), test ? 1 : 0, String(detail).slice(0, 400));
    sql.exec('DELETE FROM alerts WHERE at < ?', now - 14 * 86400_000);
  }
  alerts(since, tests) {
    const sql = this.ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, kind TEXT, room TEXT, test INTEGER, detail TEXT)');
    return sql.exec('SELECT id, at, kind, room, test, detail FROM alerts WHERE at >= ? AND (test = 0 OR ?) ORDER BY id DESC LIMIT 100', Number(since) || 0, tests ? 1 : 0).toArray().map(row => {
      let mode = 'classic';
      try { mode = JSON.parse(row.detail).mode || 'classic'; } catch {}
      return { ...row, mode };
    });
  }
  // `address` arrives as the Worker's transient digest of the address key. Only an HMAC under a random key that
  // lives in this object's memory is stored, so the rows cannot be matched against a list of addresses.
  assign(prefix, cap, exclude, proto, reservation, address, resumeRoom) {
    if (address) return this.seatKey(address).then(keyed => this.place(prefix, cap, exclude, proto, reservation, keyed, resumeRoom));
    return this.place(prefix, cap, exclude, proto, reservation, null, resumeRoom);
  }
  async seatKey(digest) {
    this.hmacKey ??= crypto.subtle.importKey('raw', crypto.getRandomValues(new Uint8Array(32)),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = await crypto.subtle.sign('HMAC', await this.hmacKey, new TextEncoder().encode(digest));
    return btoa(String.fromCharCode(...new Uint8Array(mac)));
  }
  // Synchronous from the count to the insert, so two admissions cannot both pass the cap.
  place(prefix, cap, exclude, proto, reservation, address, resumeRoom) {
    const now = Date.now();
    if (address) {
      const sql = this.seatStorage();
      if (sql.exec('SELECT COUNT(*) AS seats FROM haul_seat WHERE address = ? AND expires > ?', address, now).toArray()[0].seats >= (Number(this.env?.HAUL_SEATS_PER_ADDRESS) || HAUL_SEATS_PER_ADDRESS)) return null;
    }
    const name = assign(this.rooms, prefix, cap, exclude, now, proto, reservation, resumeRoom);
    if (address) {
      this.ctx.storage.sql.exec('INSERT INTO haul_seat (receipt, address, room, expires, live) VALUES (?, ?, ?, ?, 0)',
        reservation, address, name, now + FRESH);
      this.scheduleSeatCleanup(now);
    }
    return name;
  }
  reserveInvite(name, cap, proto, reservation) {
    const room = this.rooms.get(name), now = Date.now();
    if (!room || now - room.at > FRESH || room.proto !== proto) return 'missing';
    clearReservations(room, now);
    const occupied = room.people + (room.heldSeats ?? 0) + room.pending.length;
    if (!occupied) return 'missing';
    if (room.sealed || occupied >= cap) return 'full';
    room.pending.push({ at: now, id: reservation });
    return 'reserved';
  }
  // A receipt identifies one admission attempt. `address` is the keyed digest above. Neither field is exposed in
  // list(), metrics, or room marks. Only the per-address count in assign() reads `address`; renewal, release and
  // cancellation go by room and receipt.
  seatStorage() {
    const sql = this.ctx.storage.sql;
    if (!this.seatsReady) {
      sql.exec('CREATE TABLE IF NOT EXISTS haul_seat (receipt TEXT PRIMARY KEY, address TEXT NOT NULL, room TEXT NOT NULL, expires INTEGER NOT NULL, live INTEGER NOT NULL)');
      sql.exec('CREATE INDEX IF NOT EXISTS haul_seat_address ON haul_seat(address, expires)');
      sql.exec('CREATE INDEX IF NOT EXISTS haul_seat_room ON haul_seat(room)');
      sql.exec('CREATE INDEX IF NOT EXISTS haul_seat_expiry ON haul_seat(expires)');
      sql.exec('DELETE FROM haul_seat WHERE expires <= ?', Date.now());
      // The HMAC key lives in memory, so a new instance has a new key. Rows written under an earlier key (or the plain
      // digests stored before 2026-12-07) can no longer match any address: blank them. Their seats still renew by
      // receipt, so nobody is locked out; until they end, the same address can take up to one more full quota.
      sql.exec("UPDATE haul_seat SET address = '' WHERE address <> ''");
      this.seatsReady = true;
    }
    return sql;
  }
  scheduleSeatCleanup(now) {
    if (this.seatCleanupScheduled) return;
    this.seatCleanupScheduled = true;
    const storage = this.ctx.storage;
    this.ctx.waitUntil(storage.getAlarm().then(at => {
      if (at == null) return storage.setAlarm(now + FRESH);
    }).catch(error => {
      this.seatCleanupScheduled = false;
      console.error(error);
    }));
  }
  async alarm() {
    const sql = this.seatStorage(), now = Date.now();
    sql.exec('DELETE FROM haul_seat WHERE expires <= ?', now);
    this.seatCleanupScheduled = Boolean(sql.exec('SELECT 1 FROM haul_seat LIMIT 1').toArray().length);
    if (this.seatCleanupScheduled) await this.ctx.storage.setAlarm(now + FRESH);
  }
  reportSeats(name, receipts, now) {
    const sql = this.seatStorage(), [a = '', b = ''] = receipts;
    // Other admissions can still be in flight when a room reports an empty seat.
    sql.exec('DELETE FROM haul_seat WHERE room = ? AND live = 1 AND receipt NOT IN (?, ?)', name, a, b);
    if (!receipts.length) return;
    // Every heartbeat renews the seat, so a single missed report leaves time to retry.
    sql.exec('UPDATE haul_seat SET live = 1, expires = ? WHERE room = ? AND receipt IN (?, ?) AND expires > ?',
      now + FRESH, name, a, b, now);
    return sql.exec('SELECT receipt, expires FROM haul_seat WHERE room = ? AND live = 1 AND expires > ?', name, now).toArray();
  }
  cancel(name, reservation, releaseSeat = false) {
    if (releaseSeat) this.seatStorage().exec('DELETE FROM haul_seat WHERE room = ? AND receipt = ? AND live = 0', name, reservation);
    const room = this.rooms.get(name);
    if (room) clearReservations(room, Date.now(), reservation);
  }
  // name '' carries only counts (the Worker's refusals); an `lt-` name carries only counts (load test rooms are
  // never offered). `proto` and `counts` are optional, so a room from before this change still reports.
  report(name, people, proto, counts, reservation, heldSeats = 0, joinable = true, receipts) {
    const now = Date.now();
    if (name && !name.startsWith('lt-')) {
      // An empty room of another protocol stays listed (with no people) until it goes stale, so its name is not
      // handed out again while the old code may still be running there.
      const r = this.rooms.get(name);
      if (r) clearReservations(r, now, reservation);
      const currentProto = isHaulMode(this.ctx.id?.name?.split(':')[1]) ? HAUL_VERSION : PROTO;
      if (people <= 0 && !heldSeats && !r?.pending.length && joinable && (proto === undefined || proto === currentProto)) this.rooms.delete(name);
      else {
        const room = r ?? { pending: [] };
        room.people = Math.max(0, people); room.heldSeats = heldSeats; room.at = now;
        room.sealed = !joinable;
        if (proto !== undefined) room.proto = proto;
        this.rooms.set(name, room);
      }
      // Peak people: the sum over this region's rooms that reported in the last 45 s, at the moment of a report.
      const hour = hourOf(now);
      if (hour !== this.peak.hour) this.peak = { hour, peakPeople: 0, peakRoom: 0 };
      let sum = 0;
      for (const r of this.rooms.values()) if (now - r.at < FRESH) sum += r.people;
      this.peak.peakPeople = Math.max(this.peak.peakPeople, sum);
      this.peak.peakRoom = Math.max(this.peak.peakRoom, people);
    }
    if (counts && typeof counts === 'object') this.tally(counts, now);
    if (receipts) return this.reportSeats(name, receipts, now);
  }
  // One write per report that carries counts: at most one a minute per running room, plus the Worker's batches.
  tally(counts, now = Date.now()) {
    const sql = this.ctx.storage.sql, hour = hourOf(now), d = fold({}, counts);
    if (hour === this.peak.hour) { if (this.peak.peakPeople) d.peakPeople = this.peak.peakPeople; if (this.peak.peakRoom) d.peakRoom = this.peak.peakRoom; }
    const keys = Object.keys(d);
    if (!keys.length) return;
    sql.exec('CREATE TABLE IF NOT EXISTS metrics (hour INTEGER, key TEXT, v REAL, PRIMARY KEY (hour, key))');
    for (const k of keys) {
      if (isPeak(k)) sql.exec('INSERT INTO metrics VALUES (?, ?, ?) ON CONFLICT (hour, key) DO UPDATE SET v = max(v, excluded.v)', hour, k, d[k]);
      else sql.exec('INSERT INTO metrics VALUES (?, ?, ?) ON CONFLICT (hour, key) DO UPDATE SET v = v + excluded.v', hour, k, d[k]);
    }
    if (hour !== this.prunedHour) { this.prunedHour = hour; sql.exec('DELETE FROM metrics WHERE hour < ?', hour - KEEP_HOURS * HOUR); }
  }
  metrics(since) {
    const sql = this.ctx.storage.sql;
    if (!sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'metrics'").toArray().length) return [];
    return sql.exec('SELECT hour, key, v FROM metrics WHERE hour >= ? ORDER BY hour', Number(since) || 0).toArray();
  }
  list() {
    const now = Date.now();
    return [...this.rooms].map(([name, r]) => {
      clearReservations(r, now);
      return { name, people: r.people, proto: r.proto ?? null, pending: r.pending.length, age: now - r.at };
    });
  }
}
