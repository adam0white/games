import { apiBase, connectDuel } from './transport.js';
import { PROVISIONAL_GAMES } from '../ratings.js';
import { shareLink } from '/kit/room.js';

const $ = id => document.getElementById(id);
const names = { ranked: 'Ranked Haul', practice: 'Practice bot · unrated', invite: 'Private invite · unrated' };
const results = { win: 'Win', loss: 'Loss', draw: 'Draw', void: 'Void' };
const phases = { waiting: 'Waiting for both seats…', playing: 'Round in play', settling: 'Confirming the result…',
  reconnecting: 'Round paused. Reconnecting…' };

let lobby = null, board = [], pollTimer, generation = 0, busy = false, following = false;
let initialized = false, entering = false, game, noticeSeen = false, lastProfile = null;
let inviteToken = new URLSearchParams(location.hash.slice(1)).get('invite');
const feedback = msg => { $('feedback').textContent = msg; };

async function api(action, body) {
  const response = await fetch(apiBase + action, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin', cache: 'no-store',
    signal: AbortSignal.timeout(8000),
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (response.status === 401 && action === 'status') return null;
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || 'Request failed. Try again.');
  return value;
}
function boardRows(rows) {
  $('board').replaceChildren(...rows.map(item => {
    const tr = document.createElement('tr');
    const rating = item.games < PROVISIONAL_GAMES ? item.rating + ' · provisional' : item.rating;
    for (const value of [item.alias, rating, item.games]) {
      const td = document.createElement('td'); td.textContent = value; tr.append(td);
    }
    return tr;
  }));
  $('board-table').hidden = !rows.length;
  $('no-board').hidden = rows.length > 0;
  $('no-board').textContent = 'No published standings yet.';
}
function draw() {
  const p = lobby?.profile;
  const waiting = lobby?.queued, invite = lobby?.invite, match = lobby?.match;
  $('your-rating').hidden = !p;
  $('new-guest').hidden = Boolean(p) || !initialized;
  $('profile').hidden = !p;
  if (p) {
    $('rating').textContent = p.rating;
    $('rank-label').textContent = (p.provisional ? 'Provisional · ' : '') + p.games + ' ranked';
    // A status poll must preserve an alias or visibility choice being edited.
    if (!lastProfile || p.alias !== lastProfile.alias || p.publicAlias !== lastProfile.publicAlias) {
      $('alias').value = p.alias; $('public-alias').checked = p.publicAlias;
    }
  }
  lastProfile = p;
  $('choices').hidden = !initialized || Boolean(waiting || invite || match || inviteToken);
  $('incoming').hidden = !initialized || !inviteToken || Boolean(waiting || invite || match);
  $('assigned').hidden = !match;
  $('queue').hidden = !waiting;
  if (!waiting) stopQueuePractice();
  if (waiting) {
    $('wait').textContent = lobby.botOffered
      ? 'Keep waiting to retain your place, or leave the queue for Practice.'
      : 'Searching for a player · ' + Math.floor(lobby.waitMs / 1000) + ' s';
    $('fallback').hidden = !lobby.botOffered;
  }
  $('open-invite').hidden = !invite;
  if (invite) {
    const url = new URL(location.pathname, location.origin);
    url.hash = new URLSearchParams({ invite: invite.token });
    $('invite-url').value = url.href;
    $('invite-expiry').textContent = 'Waiting for your friend. Expires at ' +
      new Date(invite.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.';
  }
  boardRows(lobby?.board ?? board);
  const recent = lobby?.recent ?? [];
  $('no-results').hidden = recent.length > 0;
  $('results').replaceChildren(...recent.map(item => {
    const li = document.createElement('li');
    const fields = [results[item.result], names[item.kind]];
    if (item.reason === 'forfeit') fields.push('Forfeit');
    if (item.kind === 'ranked' && item.result !== 'void') fields.push((item.delta > 0 ? '+' : '') + item.delta + ' Elo');
    li.textContent = fields.join(' · '); return li;
  }));
  for (const button of $('duels').querySelectorAll('button')) button.disabled = busy || entering;
}
function clearLink() {
  inviteToken = null;
  history.replaceState(null, '', location.pathname + location.search);
}
function canRecord() {
  const notice = $('duel-notice').querySelector('.lab-notice');
  const rect = notice?.getBoundingClientRect();
  return !document.hidden && rect?.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight;
}
async function prepareNotice() {
  // Preview the kit's real disclosure and switch. Connecting its trace is Haul's
  // job, after a player saw the notice, chose to play, and received a live frame.
  try {
    const { lab } = await import('/kit/lab.js');
    const rec = lab('crumbwar');
    const message = rec.notice(document.createElement('div'));
    if (message) $('duel-notice').append(message);
    rec.toggle($('duel-record'));
  } catch { /* The game can still run with recording off. */ }
}
function schedule() {
  clearTimeout(pollTimer);
  if (!entering && (lobby?.queued || lobby?.invite || lobby?.match)) pollTimer = setTimeout(refresh, 1000);
}
async function refresh() {
  if (busy || entering) return;
  const current = ++generation;
  try {
    const next = await api('status');
    const publicRows = !next ? (await api('board')).board : next.board;
    if (generation !== current) return;
    if (lobby?.invite && !next?.invite && !next?.match) feedback('Your invite has expired.');
    else if (!initialized || !$('reload').hidden) feedback('');
    lobby = next; board = publicRows; initialized = true;
    $('reload').hidden = true;
    draw();
    if (lobby?.match && following) await enter(lobby.match);
  } catch {
    if (generation !== current) return;
    $('reload').hidden = false;
    feedback('Could not refresh standings. Retry when connected.');
  } finally { if (generation === current) schedule(); }
}
async function act(action, body = {}) {
  if (busy || entering) return;
  ++generation;
  busy = true;
  clearTimeout(pollTimer);
  feedback('');
  const playing = ['join', 'invite', 'claim', 'practice', 'fallback'].includes(action);
  if (playing) noticeSeen = canRecord();
  draw();
  try {
    if (!lobby) lobby = await api('guest', {});
    if (action !== 'guest') lobby = await api(action, body);
    if (action === 'profile') feedback('Profile saved.');
    if (action === 'cancel') following = false;
    if (action === 'claim') clearLink();
    if (playing) following = true;
    if (lobby.match && following) await enter(lobby.match);
  } catch (e) {
    // The operation may have reached the server before its response was lost.
    // Recover the current ticket, invite, or match without resubmitting a join.
    try { lobby = await api('status'); } catch { /* Keep the last known state. */ }
    feedback(e.name === 'TimeoutError' ? 'Request timed out. Check your current duel below.' : e.message);
  } finally { busy = false; draw(); schedule(); }
}
const gameActions = { ranked: 'join', solo: 'practice', fallback: 'fallback', 'invite-host': 'invite',
  'cancel-queue': 'cancel', 'cancel-invite': 'cancel', 'new-guest': 'guest' };
for (const [button, action] of Object.entries(gameActions)) $(button).onclick = () => act(action);
$('profile').onsubmit = e => {
  e.preventDefault();
  act('profile', { alias: $('alias').value.trim(), publicAlias: $('public-alias').checked });
};
$('claim').onclick = () => act('claim', { token: inviteToken });
$('dismiss').onclick = () => { clearLink(); draw(); };
$('share-invite').onclick = async () => {
  const status = await shareLink($('invite-url').value, 'Play an unrated Haul duel with me');
  if (status === 'copied') feedback('Invite link copied.');
  else if (status === 'shown') { $('invite-url').focus(); $('invite-url').select(); }
};
$('resume').onclick = () => { noticeSeen = canRecord(); enter(lobby.match); };
$('reload').onclick = refresh;
// A queued player can practice and change settings in the casual page; the duel replaces it when paired.
function stopQueuePractice() {
  if (!$('queue-game').hidden) $('queue-game').replaceChildren();
  $('queue-game').hidden = true;
  $('queue-practice').textContent = 'Practice while you wait';
}
$('queue-practice').onclick = () => {
  if (!$('queue-game').hidden) return stopQueuePractice();
  const note = document.createElement('p');
  note.textContent = 'Unrated practice. Your duel opens as soon as a rival is found.';
  const frame = document.createElement('iframe');
  frame.title = 'Practice Haul while you wait';
  frame.src = '../../haul/?queued=1';
  $('queue-game').replaceChildren(note, frame);
  $('queue-game').hidden = false;
  $('queue-practice').textContent = 'Stop practicing';
};

async function enter(match) {
  if (entering || !match) return;
  entering = true;
  stopQueuePractice();
  clearTimeout(pollTimer); draw();
  try {
    const response = await fetch('/crumbwar/haul/', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Game unavailable');
    const shell = new DOMParser().parseFromString(await response.text(), 'text/html').querySelector('main.game');
    if (!shell) throw new Error('Missing game shell');
    game = document.importNode(shell, true);
    game.classList.add('duel-game');
    for (const id of ['rematch', 'cloth-vote', 'change-rival', 'play', 'practice']) game.querySelector('#' + id).inert = true;
    game.querySelector('header').after($('match-banner').content.cloneNode(true));
    $('duels').hidden = true;
    document.body.append(game);
    const haul = await import('../../haul/haul.js');
    await haul.haulReady;
    $('match-kind').textContent = names[match.kind];
    const back = document.createElement('a');
    back.href = location.pathname + location.search;
    back.textContent = '‹ Leave duel';
    $('back').before(back);
    document.title = 'Haul Duels · Crumbwar';
    const phase = name => { $('match-state').textContent = phases[name]; };
    phase('waiting');
    function finish(outcome, label) {
      haul.finishDuel(outcome);
      game.dataset.terminal = 'true';
      $('match-state').textContent = label;
      back.textContent = '‹ Return to standings';
      back.focus();
    }
    const events = {
      phase,
      result(reason, winner, seat) {
        const outcome = reason === 'void' ? 'void' : winner === null ? 'tie' : winner === seat ? 'won' : 'lost';
        const label = { void: 'Duel void. Ratings unchanged.', tie: 'Draw.', won: 'You won.', lost: 'You lost.' }[outcome];
        finish(outcome, (reason === 'forfeit' ? 'Forfeit. ' : '') + label);
      },
      async lost(code) {
        let recent;
        try { recent = (await api('status'))?.recent.find(row => row.matchId === match.id); } catch { /* Show the return link. */ }
        if (recent) {
          const outcome = { win: 'won', loss: 'lost', draw: 'tie', void: 'void' }[recent.result];
          finish(outcome, results[recent.result] + (recent.reason === 'forfeit' ? ' by forfeit.' : '.'));
        } else finish('lost-connection', code === 4001 ? 'This seat opened in another tab.' : 'Connection ended. Check your recent results.');
      },
    };
    addEventListener('pagehide', () => haul.finishDuel('left'), { once: true });
    haul.start(match.kind, { noticeSeen, connect: callbacks => connectDuel(match, callbacks, events) });
  } catch {
    if (game) {
      // A partially mounted game already owns listeners on this document.
      // Reload for a clean reconnect using the same signed cookie.
      location.reload();
      return;
    }
    following = entering = false;
    $('duels').hidden = false;
    feedback('Could not load the game. Return to your duel to reconnect.');
    draw(); schedule();
  }
}
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
prepareNotice();
refresh();
