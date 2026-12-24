// Two players in one tab (docs/agent-play.md): the real game pages in two frames, each with its own throwaway player.
//   /kit/two-up/?game=duel     duel | pitch | pair | lantern-race | clubs
//   &room=ABCD                 the room to open (default: a new code)      &lang=en|tr
// Player 1 arrives as the one who set the table, player 2 by its link, as from a club (today/clubroom.js ROOM_GAMES).
import { ROOM_GAMES } from '../../today/clubroom.js';
import { cleanCode, newCode } from '../room.js';
import { rooms } from './net.js';

const $ = id => document.getElementById(id);
const GAMES = [['duel', 'Thumb Duel'], ['pitch', 'Paper Pitch'], ['pair', 'Know Each Other'], ['lantern-race', 'Lantern Race'], ['clubs', 'Clubs']];
const PATHS = ['/duel/', '/small/pitch/', '/pair/', '/lantern/', '/party/']; // nothing that keeps a player by cookie
const query = new URLSearchParams(location.search);
const game = GAMES.some(([g]) => g === query.get('game')) ? query.get('game') : 'duel';
const lang = query.get('lang') === 'tr' ? 'tr' : 'en'; let code = cleanCode(query.get('room')) || newCode();
const OPTIONS = { keys: '1', labNoAutoPause: '1', hint: '0', labRunSource: 'agent', lang };

const allowed = url => { const u = new URL(url); return u.origin === location.origin && PATHS.includes(u.pathname); };
const withOptions = url => { const u = new URL(url, location.origin); for (const [k, v] of Object.entries(OPTIONS)) if (!u.searchParams.has(k)) u.searchParams.set(k, v); return u.pathname + u.search + u.hash; };
// Recording off: a saved choice the kit already reads (kit/lab.js). No offline copies: seat.js takes the service worker away.
const newPlayer = () => ({ id: newCode() + newCode(), local: new Map([['hf-lab-recording-off', '1']]), session: new Map() });
const starts = () => game === 'clubs' ? ['/party/#clubs', '/party/#clubs'] : [true, false].map(mine => ROOM_GAMES.find(g => g.g === game).href(code, mine));

const connect = await rooms();
const seats = [1, 2].map(n => {
  const box = document.createElement('section'); box.className = 'seat'; box.setAttribute('aria-label', `Player ${n}`);
  box.innerHTML = `<div class="bar"><strong>Player ${n}</strong><button type="button" class="keys">Send keys here</button><button type="button" class="again">Reload</button><button type="button" class="cut" aria-pressed="false">Cut the line</button><span class="at"></span><p class="said" aria-live="polite"></p></div><div class="view"></div>`;
  const q = s => box.querySelector(s), s = { n, box, player: newPlayer(), frame: null, win: null, at: '', lines: new Set(), cut: false, say: q('.said'), where: q('.at'), view: q('.view') };
  q('.keys').onclick = () => s.frame.contentWindow.focus();
  q('.again').onclick = () => go(s, s.win?.location.href ?? s.at);
  q('.cut').onclick = e => { s.cut = !s.cut; e.currentTarget.setAttribute('aria-pressed', s.cut); e.currentTarget.textContent = s.cut ? 'Mend the line' : 'Cut the line'; if (s.cut) drop(s); };
  $('seats').append(box);
  return s;
});
const bySeat = n => seats[n - 1];
function drop(s) { for (const line of [...s.lines]) line.cut(); s.lines.clear(); }
// A new frame each time, made by script: the browser's history never holds a game address that it could reopen without seat.js.
function go(s, url) {
  if (!allowed(new URL(url, location.origin).href)) { s.say.textContent = `Not opened here: ${new URL(url, location.origin).href}`; return; }
  drop(s); s.win = null; s.at = withOptions(url); s.where.textContent = s.at;
  const frame = document.createElement('iframe'); frame.dataset.seat = s.n; frame.title = `Player ${s.n}`; frame.src = `./seat.html#${s.at}`;
  s.frame?.remove(); s.frame = frame; s.view.append(frame);
}

window.twoUp = {
  allowed,
  player: n => bySeat(n).player,
  go: (n, url) => { setTimeout(() => go(bySeat(n), url)); },
  ready: (n, win) => { bySeat(n).win = win; },
  left: (n, win) => { const s = bySeat(n); if (s.win === win) drop(s); },
  said: (n, text) => { bySeat(n).say.textContent = text; },
  shared(n, text) {
    const s = bySeat(n), url = /https?:\/\/\S+/.exec(text)?.[0]; s.say.textContent = `Shared: ${text} `;
    if (!url || !allowed(url)) return;
    const other = bySeat(3 - n), open = document.createElement('button'); open.type = 'button'; open.textContent = `Open it as player ${other.n}`;
    open.onclick = () => go(other, url); s.say.append(open);
  },
  // Two tabs of one player hear each other's saves, as in a browser.
  stored(n, change) { const other = bySeat(3 - n); if (other.win && other.player.local === bySeat(n).player.local) setTimeout(() => other.win?.dispatchEvent(new other.win.StorageEvent('storage', { ...change, url: location.href }))); },
  connect(n, path, page) {
    const s = bySeat(n);
    if (s.cut) { setTimeout(() => page.close(1006, false), 50); return { send() {}, close() {}, cut() {} }; }
    const line = connect(path, { ...page, close: (c, clean) => { s.lines.delete(line); page.close(c, clean); } }); s.lines.add(line); return line;
  },
};

for (const [g, name] of GAMES) {
  const a = document.createElement('a'); a.href = `?game=${g}&lang=${lang}`; a.textContent = name; if (g === game) a.setAttribute('aria-current', 'page'); $('games').append(a);
}
const begin = () => starts().forEach((url, i) => { seats[i].say.textContent = ''; go(seats[i], url); });
$('fresh').onclick = () => { for (const s of seats) s.player = newPlayer(); code = newCode(); begin(); }; // a new room too: a table keeps its seats for the players who left
// What a browser's Duplicate Tab does: the same saves, a copy of the tab's own storage, the same address.
$('copy').onclick = () => { const [a, b] = seats; b.player = { ...a.player, session: new Map(a.player.session) }; go(b, a.win?.location.href ?? a.at); };
begin();
