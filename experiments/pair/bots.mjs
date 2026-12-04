// Two bot phones playing Know Each Other through the real table rules (workers/lab-ai/src/table.mjs: sit, move, again),
// with the real wire (net.js) and the real game rules (sim.js). No page, no sockets: the table is the in-memory object
// the Durable Object keeps, and each bot reads the same move list a phone would get. check.mjs drives these.
//
//   const run = await pairPlay({ seed, players: [{ name, colour, details }, ...], answer: (seat, round, q, step) => ({ self, guess }) or null (not yet),
//     probe: (state) => {}, M: net, order: 'random' | 'turns', more: (seat, bot, step) => ({ votes, nudges, emojis, fill }) });
//   run.games[seat]   the sim game each phone built          run.table   what the server kept
//   run.views[seat]   each phone's last reading of the list  run.keys    each phone's pair key (hex)
import { webcrypto } from 'node:crypto';
import { TABLE, freshTable, sit, move, again } from '../../workers/lab-ai/src/table.mjs';
import * as realNet from './net.js';
import { newGame, pick, colours, applyVotes, agreedSets, N } from './sim.js';
import { BANK } from './words.js';

const subtle = globalThis.crypto?.subtle ?? webcrypto.subtle;
const QUESTION = new Map(BANK.map(q => [q.id, q]));
export const CODE = 'BOTS';

// ECDH P-256, as the page does it (link.js): the public half as 64 bytes (x and y), the shared secret as 32.
export async function keyPair() {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const raw = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  return { priv: kp.privateKey, pub: raw.slice(1) };
}
export async function shared(priv, theirPub) {
  const pub = await subtle.importKey('raw', Uint8Array.of(4, ...theirPub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  return new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256));
}

// One whole two-phone game, pairing first. Returns what each phone saw and what the server kept.
// past: per seat, the question ids that phone has played with this partner before (net.js PAST).
export async function pairPlay({ seed = 1, players, answer, probe = () => {}, M = realNet, fns = {}, order = 'random', rounds = N, more = () => ({}), past = [[], []] } = {}) {
  let r = seed >>> 0; const rand = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
  const table = freshTable(TABLE.games.pair.seats, seed, 0);
  const bots = [];
  for (const seat of [0, 1]) {
    const got = sit(table, { t: 'hi', n: 'Friend', k: `botseatkey${seat}abcdefgh`, v: 3 }, [], seed, 0);
    if (got.seat !== seat) throw new Error('seat');
    bots.push({ seat, salt: new TextEncoder().encode(`salt-of-bot-${seat}-${seed}`), ...(await keyPair()), key: null, game: null, picks: {}, view: null, player: players[seat] });
  }
  const t = () => ({ code: CODE, game: table.game, seed: table.seed });
  const view = bot => M.readLog(table.log, t(), bot.key);
  const sent = [];
  for (let step = 0; step < 4000; step++) {
    const idle = [];
    const turnOrder = order === 'turns' ? [step % 2, 1 - (step % 2)] : rand() < 0.5 ? [0, 1] : [1, 0];
    for (const seat of turnOrder) {
      const bot = bots[seat], v = (bot.view = view(bot));
      // Pairing: once both public halves are in the list, both phones work out the same key.
      if (!bot.key && v.pubs[0] && v.pubs[1]) { bot.key = M.pairKey(await shared(bot.priv, v.pubs[1 - seat]), v.pubs[0], v.pubs[1]); bot.view = view(bot); }
      const vv = bot.view;
      // The game starts when both first profiles are in: both phones draw the same questions from them.
      if (!bot.game && vv.firsts[0] && vv.firsts[1] && vv.pasts[0] && vv.pasts[1]) {
        const p = vv.firsts.map(M.fromWire);
        bot.game = newGame(BANK, { seed: table.seed, details: p.map(x => x.details), names: p.map(x => x.name), colours: colours(p[0].colour, p[1].colour), n: rounds, known: M.knownBoth(BANK, vv) });
      }
      // The phone's own player answers the next question it has not answered yet.
      if (bot.game) {
        const g = bot.game;
        for (let i = 0; i < g.qs.length; i++) {
          if (bot.picks[i] === undefined) { const q = QUESTION.get(g.qs[i]), a = answer(seat, i, q, step); if (a) bot.picks[i] = a; break; } // null: not yet
          if (!(vv.opens[i]?.[0] && vv.opens[i]?.[1])) break;
        }
        for (const [i, both] of Object.entries(vv.opens)) {
          if (!both[0] || !both[1] || !g.picks[i] || g.picks[i][0]) continue;
          const q = QUESTION.get(g.qs[i]);
          for (const s of [0, 1]) pick(g, s, Number(i), q.opts[both[s].self].id, q.opts[both[s].guess].id);
        }
      }
      // Both agreed to stop: once the questions both locked are open, the game keeps those.
      if (bot.game) applyVotes(BANK, bot.game, vv);
      probe({ bots, table, seat, view: bot.view, t: t() });
      const m = M.nextMove(bot.view, { seat, key: bot.key, salt: bot.salt, t: t(), pub: bot.pub, profile: M.toWire(bot.player), past: M.pastBits(BANK, past[seat]), gen: 1, picks: bot.picks, ...more(seat, bot, step) }, fns);
      if (!m) { idle.push(seat); continue; }
      const result = move(table, seat, { t: 'm', i: table.log.length, m }, step, 'pair');
      if (result !== 'ok') throw new Error(`move ${result}`);
      sent.push([seat, ...m]);
    }
    if (idle.length === 2 && bots.every(b => b.game && (b.game.stopped || (b.view.stopK === null && b.game.picks.every(p => p[0] && p[1]) && agreedSets(b.view.votes) <= b.game.sets)))) break;
  }
  return { bots, table, sent, games: bots.map(b => b.game), views: bots.map(b => b.view), keys: bots.map(b => b.key && realNet.toHex(b.key)) };
}
export { again };
