// Run against a fresh local Wrangler ladder. Guest cookies stay in memory.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { HAUL_VERSION, unpackFrame } from '../public/haul/play/wire.js';
import { BOT_ANCHORS } from '../public/haul/bot-anchors.js';
import { botUnlockElo, PROVISIONAL_GAMES } from '../public/haul/ratings.js';
import { HZ } from '../public/haul/play/rules.js';
import { ARENA_API } from '../src/arena-config.mjs';

const origin = process.env.ARENA_ORIGIN ?? 'http://127.0.0.1:8799';
const sockets = new Set();
const apiTimeout = 15_000;
const utcDay = 86_400_000;
const marshalThreshold = botUnlockElo(BOT_ANCHORS.bots.find(b => b.id === 'marshal'));

async function api(guest, action, data) {
  const post = !['status', 'board'].includes(action);
  const headers = { Origin: origin, 'X-Haul-Bot-Terms': '1' };
  if (guest.cookie) headers.Cookie = guest.cookie;
  if (post) headers['Content-Type'] = 'application/json';
  const response = await fetch(origin + ARENA_API + action, {
    method: post ? 'POST' : 'GET', headers, signal: AbortSignal.timeout(apiTimeout),
    body: post ? JSON.stringify(data ?? {}) : undefined,
  });
  assert.equal(response.status, 200, action + ' returned HTTP ' + response.status);
  const cookie = response.headers.getSetCookie()[0];
  if (cookie) guest.cookie = cookie.split(';')[0];
  return response.json();
}

// Tempo's published loss cue: 16 ants at 3 s, then answer a 10+ pull with one more, half a second late.
function tempoPull(state, seat, seen) {
  const foe = state.pull[1 - seat];
  seen.push({ tick: state.tick, foe });
  while (seen.length > 1 && seen[1].tick <= state.tick - HZ / 2) seen.shift();
  if (state.tick < 3 * HZ) return 0;
  const late = seen[0].tick <= state.tick - HZ / 2 ? seen[0].foe : 0;
  return late >= 10 ? Math.min(20, late + 1) : Math.max(16, state.pull[seat]);
}

function rivalPull(state) {
  const { tick, difficulty } = state;
  if (state.layout === 'short-haul') {
    if (tick >= 26 * HZ) return 20;
    if (tick >= 16 * HZ) return 10;
    if (tick >= 3 * HZ) return 20;
  } else {
    if (tick >= difficulty.sugarEnd) return 16;
    if (tick >= difficulty.sugarStart) return 14;
    if (tick >= 5 * HZ) return 16;
  }
  return 0;
}

function play(guest, match, { dropAfterTick, openingPull, idle = false } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(ARENA_API + 'play', origin);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.search = new URLSearchParams({ match: match.id, v: HAUL_VERSION });
    const socket = new WebSocket(url, { headers: { Origin: origin, Cookie: guest.cookie } });
    sockets.add(socket);
    const seen = []; let seat, moved = false, accepted = false, horn;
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
          assert.equal(message.mode, match.kind === 'bot' ? 'practice' : match.kind);
        } else if (Array.isArray(message)) {
          const { state, humans, events } = unpackFrame(message);
          assert.ok([0, 1].includes(seat));
          assert.equal(humans.filter(Boolean).length, ['bot', 'practice'].includes(match.kind) ? 1 : 2);
          assert.equal(state.round, 1);
          if (['ranked', 'bot'].includes(match.kind)) assert.ok(['short-haul', 'short-sugar'].includes(state.layout));
          else assert.equal(state.layout, 'short-haul');
          if (dropAfterTick !== undefined && state.tick >= dropAfterTick) {
            finish(null, { seat, tick: state.tick });
            return;
          }
          if (idle) return;
          if (match.botId === 'rival' || (match.botId === 'tempo' && openingPull === undefined)) {
            const pull = match.botId === 'rival' ? rivalPull(state) : tempoPull(state, seat, seen);
            if (!state.result && state.cracker.owner === null && pull !== state.pull[seat]) {
              socket.send(JSON.stringify([1, 'pull', pull]));
              moved = true;
            }
          } else if (!moved) {
            // Different legal orders give the Elo check a nonzero transfer.
            const pull = openingPull ?? (seat === 0 ? 18 : 2);
            socket.send(JSON.stringify([1, 'pull', pull]));
            moved = true;
          }
          if (events.some(event => event.type === 'slider' && event.seat === seat)) accepted = true;
          if (state.result) horn = state.result;
        } else if (message.kind === 'result') {
          if (idle) {
            assert.equal(message.reason, 'void');
            assert.equal(message.winner, null);
            assert.equal(message.testRetryApplied, false);
            return finish(null, { seat });
          }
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

async function verify(guest, match, seat, winner, delta, reason = 'horn') {
  const { profile, recent } = await api(guest, 'status');
  const rows = recent.filter(row => row.matchId === match.id);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.reason, reason);
  assert.equal(row.kind, match.kind);
  assert.equal(row.result, winner === null ? 'draw' : winner === seat ? 'win' : 'loss');
  assert.equal(row.delta, delta);
  guest.games += Number(match.kind === 'ranked');
  guest.rating += delta;
  guest.botGames = (guest.botGames ?? 0) + Number(match.rated === true);
  const ratedHorn = reason === 'horn' && (match.kind === 'ranked' || match.rated === true);
  guest.ratedHorns = (guest.ratedHorns ?? 0) + Number(ratedHorn);
  assert.equal(profile.rating, guest.rating);
  assert.equal(profile.games, guest.games);
  assert.equal(profile.botGames, guest.botGames);
  assert.equal(profile.provisional, !established(guest));
  if (match.botId) {
    assert.equal(row.botId, match.botId);
    assert.equal(row.botElo, match.botElo);
    assert.equal(row.rated, match.rated);
  }
}

async function abandonAfterReconnect(guest, match) {
  const initial = await play(guest, match, { dropAfterTick: 5 });
  await sleep(1000);
  const resumed = await play(guest, match, { dropAfterTick: initial.tick + 5 });
  assert.equal(resumed.seat, initial.seat);
  // The server allows twelve cumulative seconds disconnected during a live round.
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    const state = await api(guest, 'status');
    const row = state.recent.find(r => r.matchId === match.id);
    if (row) {
      assert.equal(row.reason, 'forfeit');
      assert.equal(row.result, 'loss');
      return { seat: resumed.seat, winner: 1 - resumed.seat };
    }
    await sleep(500);
  }
  assert.fail('The abandoned rated bot game did not settle after reconnect grace');
}

const established = guest => (guest.ratedHorns ?? 0) >= PROVISIONAL_GAMES;

export function expectedRankedDelta(zero, one, score) {
  const expected = 1 / (1 + Math.pow(10, (one.rating - zero.rating) / 400));
  const delta = Math.round(32 * (score - expected)) || 0;
  const [gainer, payer] = delta > 0 ? [zero, one] : [one, zero];
  return established(gainer) && !established(payer) ? 0 : delta;
}

async function playPair(guests, match, openingPulls = []) {
  const [a, b] = guests;
  const [ra, rb] = await Promise.all(guests.map((guest, i) => play(guest, match, { openingPull: openingPulls[i] })));
  assert.notEqual(ra.seat, rb.seat);
  assert.equal(ra.winner, rb.winner);
  // The ladder rounds seat zero's delta once and gives seat one its negative.
  const [zero, one] = ra.seat === 0 ? [a, b] : [b, a];
  const score = ra.winner === null ? 0.5 : Number(ra.winner === 0);
  const delta = match.kind === 'ranked' ? expectedRankedDelta(zero, one, score) : 0;
  await Promise.all([verify(zero, match, 0, ra.winner, delta), verify(one, match, 1, ra.winner, -delta || 0)]);
  return { delta, firstWon: ra.winner === ra.seat };
}

async function reservePair(a, b) {
  assert.ok((await api(a, 'join')).queued, 'use a fresh, isolated dev ladder');
  let { match } = await api(b, 'join');
  // Opponents more than 100 points apart need both tickets alive while their bands widen.
  const deadline = Date.now() + 25_000;
  while (!match && Date.now() < deadline) {
    await sleep(750);
    const [first, second] = await Promise.all([api(a, 'status'), api(b, 'status')]);
    match = first.match ?? second.match;
  }
  assert.equal(match?.kind, 'ranked');
  assert.deepEqual((await api(a, 'status')).match, match);
  return match;
}

async function awaitOffer(guest) {
  const deadline = Date.now() + 30_000;
  let state = await api(guest, 'join');
  assert.ok(state.queued && !state.botOffered);
  while (!state.botOffered && Date.now() < deadline) {
    await sleep(750);
    state = await api(guest, 'status');
  }
  assert.ok(state.queued && state.botOffered && state.waitMs >= 15_000);
  assert.ok(state.offer);
  return state;
}

async function oddGuest(guest) {
  await awaitOffer(guest);
  // Before the ladder, clients accepted a four-move unrated opponent with an empty body.
  const { match, queued } = await api(guest, 'fallback');
  assert.equal(queued, false);
  assert.equal(match.kind, 'practice');
  const { seat, winner } = await play(guest, match);
  await verify(guest, match, seat, winner, 0);
}

async function verifyBotGame(guest, match, expectedK, abandon = false) {
  assert.equal(match.kind, 'bot');
  assert.equal(match.k, expectedK);
  assert.equal(match.rated, expectedK > 0);
  const expected = 1 / (1 + 10 ** ((match.botElo - guest.rating) / 400));
  const result = abandon ? await abandonAfterReconnect(guest, match) : await play(guest, match);
  const score = result.winner === null ? 0.5 : Number(result.winner === result.seat);
  await verify(guest, match, result.seat, result.winner, Math.round(expectedK * (score - expected)) || 0,
    abandon ? 'forfeit' : 'horn');
  return result;
}

const bot = (state, id) => state.bots.find(entry => entry.id === id);

function challenge(guest, { id, version, elo, rated, k, day }) {
  return api(guest, 'challenge', { id, version, elo, rated, k, day }).then(reply => reply.match);
}

async function verifyUnlocks() {
  const guest = { rating: 1500, games: 0 };
  const fresh = await api(guest, 'guest');
  assert.ok(fresh.bots.every(b => b.beaten === false), 'fresh guests have no horn wins');
  assert.deepEqual(fresh.bots.map(b => b.elo), BOT_ANCHORS.bots.map(b => b.elo));
  // With the v4 ladder Rival sits more than 100 above a fresh 1500 guest, so a horn win over Tempo opens it.
  // A horn win over Rival then opens Marshal below its Elo threshold.
  assert.deepEqual(fresh.bots.filter(b => b.unlocked).map(b => b.id), ['practice', 'pollen', 'tug', 'tempo']);
  const tempoWin = await verifyBotGame(guest, await challenge(guest, bot(fresh, 'tempo')), 32);
  assert.equal(tempoWin.winner, tempoWin.seat);
  const opened = await api(guest, 'status');
  assert.ok(bot(opened, 'rival').unlocked, 'a horn win over Tempo opens Rival');
  const rival = await challenge(guest, bot(opened, 'rival'));
  assert.equal(rival.botId, 'rival');
  assert.equal(rival.botElo, bot(opened, 'rival').elo);
  const direct = await verifyBotGame(guest, rival, 32);
  assert.equal(direct.winner, direct.seat);
  assert.ok(guest.rating < marshalThreshold);
  const settled = await api(guest, 'status');
  assert.equal(settled.recent[0].unlockedBot, 'marshal');
  assert.ok(bot(settled, 'marshal').unlocked);
  assert.deepEqual(settled.bots.filter(b => b.beaten).map(b => b.id), ['tempo', 'rival']);
  const rematch = await challenge(guest, bot(settled, 'rival'));
  assert.notEqual(rematch.id, rival.id);
  await verifyBotGame(guest, rematch, 32);
}

async function dailyTerms(guest) {
  // Keep a live ticket refreshed at midnight. Issue the reservation only when
  // the whole HTTP timeout fits on the same UTC date as the displayed terms.
  for (;;) {
    const day = Math.floor(Date.now() / utcDay);
    const state = await api(guest, 'status');
    if ((day + 1) * utcDay - Date.now() > apiTimeout * 1.25) return { day, state };
    await sleep(750);
  }
}

async function verifyDailyCap(guest, fallback, reservationDay) {
  await verifyBotGame(guest, fallback, 32, true);
  let used = 1;
  for (;;) {
    const { day, state } = await dailyTerms(guest);
    if (day !== reservationDay) {
      used = 0;
      reservationDay = day;
    }
    const tempo = bot(state, 'tempo');
    const k = used < 3 ? (state.profile.provisional ? 32 : 16) : 0;
    assert.equal(tempo.reason, k ? 'eligible' : 'bot-cap');
    const match = await challenge(guest, tempo);
    assert.equal(match.botId, 'tempo');
    await verifyBotGame(guest, match, k);
    if (!k) break;
    used++;
  }
  const final = await api(guest, 'status');
  assert.ok(bot(final, 'tug').rated, 'a different opponent keeps its daily allowance');
  assert.equal(final.profile.games, 0);
  assert.equal(final.profile.provisional, !established(guest));
}

// Cross Marshal's threshold using only human wins. Reserve this extra pair
// before starting any wait for a fallback, so the queues stay independent.
async function reserveClimb(climber) {
  assert.equal(bot(await api(climber, 'status'), 'marshal').unlocked, climber.rating >= marshalThreshold);
  const opponent = { rating: 1500, games: 0 };
  await api(opponent, 'guest');
  const match = await reservePair(climber, opponent);
  return { opponent, match };
}

async function playClimb(climber, { opponent, match }) {
  const before = climber.rating;
  const pays = !established(climber) || established(opponent);
  const { firstWon } = await playPair([climber, opponent], match, [20, 1]);
  assert.ok(firstWon, 'the climber must win at the horn');
  if (pays) assert.ok(climber.rating > before);
  else assert.equal(climber.rating, before);
  const status = await api(climber, 'status');
  assert.equal(status.profile.botGames, 0);
  assert.equal(bot(status, 'marshal').unlocked, climber.rating >= marshalThreshold);
}

async function verifyNoInputForfeit() {
  const a = {}, b = {};
  await Promise.all([api(a, 'guest'), api(b, 'guest')]);
  const match = await reservePair(a, b);
  await Promise.all([play(a, match, { idle: true, dropAfterTick: 0 }), play(b, match, { idle: true })]);
  for (const guest of [a, b]) {
    const { profile, recent } = await api(guest, 'status');
    assert.deepEqual([profile.rating, profile.games, recent[0].result, recent[0].delta], [1500, 0, 'void', 0]);
  }
}

async function humanRoundRobin(climber) {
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
    const climb = await reserveClimb(climber);
    const results = await Promise.all([
      ...reserved.map(({ guests: pair, match }) => playPair(pair, match)),
      index === 0 ? verifyNoInputForfeit().then(() => oddGuest(guests[4])) : Promise.resolve(),
      playClimb(climber, climb),
    ]);
    transfers += results.slice(0, 2).filter(result => result.delta !== 0).length;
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
  // The two leaders have four rated horns each. After their fifth they can pay
  // Elo to the established climber, at most twice each under the daily pair cap.
  const rivals = [...guests].sort((a, b) => b.rating - a.rating).slice(0, 2);
  await playPair(rivals, await reservePair(...rivals));
  for (const opponent of [...rivals, ...rivals]) {
    if (climber.rating >= marshalThreshold) break;
    assert.ok(established(opponent));
    await playClimb(climber, { opponent, match: await reservePair(climber, opponent) });
  }
  assert.ok(climber.rating >= marshalThreshold, 'human wins must cross the Marshal threshold');
  assert.ok(bot(await api(climber, 'status'), 'marshal').unlocked);
}

async function reserveFallback(guest) {
  await api(guest, 'guest');
  await awaitOffer(guest);
  const { state, day } = await dailyTerms(guest);
  const { offer } = state;
  assert.deepEqual([offer.id, offer.elo, offer.k, offer.rated], ['tempo', bot(state, 'tempo').elo, 32, true]);
  const fallback = (await api(guest, 'fallback', offer)).match;
  assert.equal(fallback.botId, offer.id);
  assert.equal(fallback.botElo, offer.elo);
  return { fallback, day };
}

async function main() {
  const climber = { rating: 1500, games: 0 }, guest = { rating: 1500, games: 0 };
  await api(climber, 'guest');
  const firstClimb = await reserveClimb(climber);
  // The first human win can run during the 15-second offer wait. The remaining
  // pairings start only after the ticket has been consumed and both seats are free.
  const opening = playClimb(climber, firstClimb);
  const offer = reserveFallback(guest);
  await Promise.all([
    Promise.all([opening, offer]).then(() => humanRoundRobin(climber)),
    offer.then(({ fallback, day }) => verifyDailyCap(guest, fallback, day)),
    verifyUnlocks(),
  ]);
  console.log('Passed all ten human pairings, invite, legacy Practice, rated challenge and fallback, both unlock paths, reconnect loss and daily per-bot cap.');
}

if (import.meta.main) {
  try { await main(); }
  finally { for (const socket of sockets) socket.close(); }
}
