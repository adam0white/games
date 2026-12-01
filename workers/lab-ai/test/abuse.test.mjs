// Abuse checks across the lab-ai endpoints (security review 2026-11-30): per-address limits must hold for an IPv6
// sender that rotates addresses inside its /64, and an unauthenticated body is read only up to its limit.
import assert from 'node:assert/strict';
import test from 'node:test';
import { register } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import * as core from '../src/core.mjs';
import { handleBoard, boardTop, boardPut, boardRemove, boardStart } from '../src/board.mjs';

// index.mjs defines the Durable Object classes, which import cloudflare:workers. Stand that module in for Node.
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { return s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject {}', shortCircuit: true } : next(s, c); }`));
const { handleRoom, handleTable } = await import('../src/index.mjs');

const SITE = 'https://play.adamwhite.work';
const v6 = n => `2001:db8:1:2:${n.toString(16)}:0:0:${(n * 7).toString(16)}`; // seven addresses, one /64
const limiter = (max, keys = []) => { const counts = {}; return { keys, limit: async ({ key }) => { keys.push(key); counts[key] = (counts[key] || 0) + 1; return { success: counts[key] <= max }; } }; };
function fakeSql() {
  const db = new DatabaseSync(':memory:');
  return { exec: (q, ...b) => { const st = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? st.all(...b) : (st.run(...b), []); return { toArray: () => rows }; } };
}

test('addressKey: one key per IPv6 /64 whatever the spelling; IPv4 unchanged', () => {
  const { addressKey } = core;
  assert.equal(typeof addressKey, 'function');
  assert.equal(new Set([v6(1), v6(2), '2001:db8:1:2::9', '2001:0db8:0001:0002:ffff:ffff:ffff:ffff'].map(addressKey)).size, 1);
  assert.notEqual(addressKey('2001:db8:1:2::1'), addressKey('2001:db8:1:3::1'));
  assert.equal(addressKey('203.0.113.5'), '203.0.113.5');
});

test('persona: rotating IPv6 addresses inside one /64 does not escape the per-address limit', async () => {
  const PERSONA = { name: 'Old Scar the Wasp', title: 'Terror of the Grass', temperament: 'brute', persistence: 2, territory: 2, lines: { rise: 'You are mine now', notice: 'I see you again', escape: 'Run while you can', kill: 'Back in my belly', beaten: 'You won this time' } };
  const env = { MODEL: 'm', AI: { run: async () => ({ response: JSON.stringify(PERSONA) }) }, PER_IP: limiter(6), GLOBAL: limiter(1000), DAILY: { idFromName: n => n, get: () => ({ take: async () => ({ ok: true }) }) } };
  const codes = [];
  for (let i = 1; i <= 7; i++) {
    const body = JSON.stringify({ event: 'kill', form: 'Wasp', playerForm: 'Ant', kills: i, escapes: 0, kin: 0, variant: 0 });
    const r = new Request(`${SITE}/lab-api/persona`, { method: 'POST', body, headers: { Origin: SITE, 'Content-Type': 'application/json', 'CF-Connecting-IP': v6(i) } });
    codes.push((await core.handle(r, env)).status);
  }
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 200, 429]);
});

test('board: rotating IPv6 addresses inside one /64 does not escape the per-address limit', async () => {
  {
    const sql = fakeSql(), board = { top: async (l, d) => boardTop(sql, l, d), put: async (q, now, n, d) => boardPut(sql, q, now, undefined, n, d), remove: async (i, now, d) => boardRemove(sql, i, now, d), start: async (r, now) => boardStart(sql, r, now) };
    const env = { PER_IP: limiter(6), BOARD: { idFromName: n => n, get: () => board } };
    const codes = [];
    for (let i = 1; i <= 7; i++) {
      // Sling needs a ticket for a score (2026-11-30), so the flood asks for tickets; they share the limiter all the same.
      const body = JSON.stringify({ start: true, r: `attacker-${String(i).padStart(4, '0')}-0123456789abcdef` });
      codes.push((await handleBoard(new Request(`${SITE}/lab-api/board/sling-daily`, { method: 'POST', body, headers: { Origin: SITE, 'Content-Type': 'application/json', 'CF-Connecting-IP': v6(i) } }), env)).status);
    }
    assert.deepEqual(codes, [200, 200, 200, 200, 200, 200, 429]);
  }
});

test('rooms and tables key their join limits by /64 as well', async () => {
  const keys = [];
  const env = { PER_IP: limiter(100, keys), TABLE_JOIN: limiter(100, keys), ROOM: { idFromName: n => n, get: () => ({ fetch: async () => new Response('ok') }) }, TABLE: { idFromName: n => n, get: () => ({ fetch: async () => new Response('ok') }) } };
  const ws = (path, ip) => new Request(`${SITE}${path}`, { headers: { Origin: SITE, Upgrade: 'websocket', 'CF-Connecting-IP': ip } });
  await handleRoom(ws('/lab-api/room/lantern-race/ABCD', v6(1)), env);
  await handleRoom(ws('/lab-api/room/lantern-race/ABCD', v6(2)), env);
  await handleTable(ws('/lab-api/table/pitch/ABCD', v6(1)), env);
  await handleTable(ws('/lab-api/table/pitch/ABCD', v6(2)), env);
  assert.equal(new Set(keys.slice(0, 2)).size, 1);
  assert.equal(new Set(keys.slice(2)).size, 1);
});

// A body with no Content-Length (chunked): the Worker must stop reading once it passes the limit, not buffer it all.
function endless(pulled) {
  return new ReadableStream({ pull(c) { pulled.n += 65536; if (pulled.n > 64 * 1024 * 1024) c.close(); else c.enqueue(new Uint8Array(65536).fill(32)); } });
}
const chunked = (path, pulled) => new Request(`${SITE}${path}`, { method: 'POST', body: endless(pulled), duplex: 'half', headers: { Origin: SITE, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' } });

test('persona and quest: an oversized chunked body is refused after reading little more than the limit', async () => {
  const pulled = { n: 0 };
  const out = await core.handle(chunked('/lab-api/persona', pulled), { PER_IP: limiter(100), GLOBAL: limiter(100) });
  assert.equal(out.status, 413);
  assert.ok(pulled.n <= 256 * 1024, `read ${pulled.n} bytes`);
});

test('board: an oversized chunked body is refused after reading little more than the limit', async () => {
  const pulled = { n: 0 };
  const out = await handleBoard(chunked('/lab-api/board/sling-daily', pulled), { PER_IP: limiter(100) });
  assert.equal(out.status, 413);
  assert.ok(pulled.n <= 256 * 1024, `read ${pulled.n} bytes`);
});
