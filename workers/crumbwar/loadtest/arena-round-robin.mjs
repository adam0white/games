// Run with the pinned Node against a fresh local Wrangler instance.
// All five browser-equivalent guests and their cookies live only in memory.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { HAUL_VERSION, unpackFrame } from '../public/crumbwar/haul/wire.js';
import { ARENA_API } from '../src/arena-config.mjs';

const origin = process.env.ARENA_ORIGIN ?? 'http://127.0.0.1:8799';
const sockets = new Set();

async function api(guest, action, data) {
  const post = !['status', 'board'].includes(action);
  const headers = { Origin: origin };
  if (guest.cookie) headers.Cookie = guest.cookie;
  if (post) headers['Content-Type'] = 'application/json';
  const response = await fetch(origin + ARENA_API + action, {
    method: post ? 'POST' : 'GET', headers, signal: AbortSignal.timeout(15_000),
    body: post ? JSON.stringify(data ?? {}) : undefined,
  });
  assert.equal(response.status, 200, action + ' returned HTTP ' + response.status);
  const cookie = response.headers.getSetCookie()[0];
  if (cookie) guest.cookie = cookie.split(';')[0];
  return response.json();
}

function play(guest, match) {
  return new Promise((resolve, reject) => {
    const url = new URL(ARENA_API + 'play', origin);
    url.protocol = 'ws:';
    url.search = new URLSearchParams({ match: match.id, v: HAUL_VERSION });
    const socket = new WebSocket(url, { headers: { Origin: origin, Cookie: guest.cookie } });
    sockets.add(socket);
    let seat, moved = false, accepted = false, horn;
    const timeout = setTimeout(() => finish(new Error('No settled round within 75 seconds')), 75_000);
    const ping = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) socket.send('p');
    }, 2000);
    function finish(error, result) {
      if (!sockets.delete(socket)) return;
      clearTimeout(timeout);
      clearInterval(ping);
      socket.close();
      if (error) reject(error);
      else resolve(result);
    }
    socket.onclose = () => finish(new Error('Socket closed before the settled result'));
    socket.onerror = () => finish(new Error('Arena socket failed'));
    socket.onmessage = ({ data }) => {
      try {
        const message = JSON.parse(data);
        if (message.kind === 'welcome') {
          seat = message.seat;
          assert.equal(message.mode, match.kind);
        } else if (Array.isArray(message)) {
          const { state, humans, events } = unpackFrame(message);
          assert.ok([0, 1].includes(seat));
          assert.equal(humans.filter(Boolean).length, match.kind === 'practice' ? 1 : 2);
          assert.equal(state.round, 1);
          assert.equal(state.layout, 'short-haul');
          if (!moved) {
            // Different legal orders give the Elo check a nonzero transfer.
            socket.send(JSON.stringify([1, 'pull', seat === 0 ? 18 : 2]));
            moved = true;
          }
          if (events.some(event => event.type === 'slider' && event.seat === seat)) accepted = true;
          if (state.result) horn = state.result;
        } else if (message.kind === 'result') {
          assert.equal(message.reason, 'horn');
          assert.equal(message.testRetryApplied, false, 'start Wrangler with ARENA_TEST_RETRY:1');
          assert.ok(moved && accepted, 'authoritative frame confirmed the socket input');
          assert.ok(horn, 'both clients must see the simulated horn');
          assert.equal(message.winner, horn.winner);
          finish(null, { seat, winner: message.winner });
        }
      } catch (error) { finish(error); }
    };
  });
}

async function verify(guest, match, seat, winner, delta) {
  const { profile, recent } = await api(guest, 'status');
  const rows = recent.filter(row => row.matchId === match.id);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.reason, 'horn');
  assert.equal(row.kind, match.kind);
  assert.equal(row.result, winner === null ? 'draw' : winner === seat ? 'win' : 'loss');
  assert.equal(row.delta, delta);
  guest.games += Number(match.kind === 'ranked');
  guest.rating += delta;
  assert.equal(profile.rating, guest.rating);
  assert.equal(profile.games, guest.games);
}

async function playPair(guests, match) {
  const [a, b] = guests;
  const [ra, rb] = await Promise.all(guests.map(guest => play(guest, match)));
  assert.notEqual(ra.seat, rb.seat);
  assert.equal(ra.winner, rb.winner);
  // The ladder rounds seat zero's delta once and gives seat one its negative.
  const [zero, one] = ra.seat === 0 ? [a, b] : [b, a];
  const score = ra.winner === null ? 0.5 : Number(ra.winner === 0);
  const expected = 1 / (1 + Math.pow(10, (one.rating - zero.rating) / 400));
  const delta = match.kind === 'ranked' ? Math.round(32 * (score - expected)) || 0 : 0;
  await Promise.all([verify(zero, match, 0, ra.winner, delta), verify(one, match, 1, ra.winner, -delta || 0)]);
  return delta;
}

async function reservePair(a, b) {
  assert.ok((await api(a, 'join')).queued, 'use a fresh, isolated dev ladder');
  const { match } = await api(b, 'join');
  assert.equal(match?.kind, 'ranked');
  assert.deepEqual((await api(a, 'status')).match, match);
  return match;
}

async function oddGuest(guest) {
  const deadline = Date.now() + 30_000;
  let state = await api(guest, 'join');
  assert.ok(state.queued && !state.botOffered);
  while (!state.botOffered && Date.now() < deadline) {
    await sleep(750);
    state = await api(guest, 'status');
  }
  assert.ok(state.queued && state.botOffered && state.waitMs >= 15_000);
  const { match, queued } = await api(guest, 'fallback');
  assert.equal(queued, false);
  assert.equal(match.kind, 'practice');
  const { seat, winner } = await play(guest, match);
  await verify(guest, match, seat, winner, 0);
}

async function main() {
  const guests = Array.from({ length: 5 }, () => ({ rating: 1500, games: 0 }));
  for (const g of guests) {
    const s = await api(g, 'guest');
    assert.ok(g.cookie && !s.profile.publicAlias);
    assert.equal(s.profile.rating, 1500);
    assert.equal(s.profile.games, 0);
  }
  const rounds = [
    [[0, 1], [2, 3]], [[0, 2], [1, 4]], [[0, 3], [2, 4]],
    [[0, 4], [1, 3]], [[1, 2], [3, 4]],
  ];
  const matches = new Set(), opponents = new Set();
  let transfers = 0;
  for (const [index, pairs] of rounds.entries()) {
    const reserved = [];
    for (const [a, b] of pairs) {
      const match = await reservePair(guests[a], guests[b]);
      assert.ok(!matches.has(match.id));
      matches.add(match.id);
      opponents.add([a, b].sort().join('/'));
      reserved.push({ guests: [guests[a], guests[b]], match });
    }
    const results = await Promise.all([
      ...reserved.map(({ guests: pair, match }) => playPair(pair, match)),
      index === 0 ? oddGuest(guests[4]) : Promise.resolve(),
    ]);
    transfers += results.slice(0, 2).filter(Boolean).length;
    assert.equal(guests.reduce((sum, guest) => sum + guest.rating, 0), 7500);
    console.log('Ranked round ' + (index + 1) + ' passed.');
  }
  assert.equal(matches.size, 10);
  assert.equal(opponents.size, 10);
  assert.ok(transfers > 0);
  assert.ok(guests.every(guest => guest.games === 4));

  const invitation = await api(guests[0], 'invite');
  const { match } = await api(guests[1], 'claim', { token: invitation.invite.token });
  assert.equal(match.kind, 'invite');
  assert.deepEqual((await api(guests[0], 'status')).match, match);
  await playPair(guests.slice(0, 2), match);
  console.log('Passed 10 ranked matches, one fallback Practice and one invite. All duplicate deliveries were ignored. Final Elo sum: 7500.');
}

try { await main(); }
finally { for (const socket of sockets) socket.close(); }
