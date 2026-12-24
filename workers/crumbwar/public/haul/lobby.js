import { apiBase, connectDuel } from './ranked-transport.js';
import { isBudgetReason } from '../crumbwar/shared/version.js';
import { DAY_MS, PROVISIONAL_GAMES } from './ratings.js';
import { tables } from './lobby-words.js';
import { BOT_ANCHORS } from './bot-anchors.js';
import { rememberPlayNotice, rememberBotTipChange, rememberHomeChange } from './play/entry.js';
import { words } from '/kit/i18n.js';
import { read } from '/kit/save.js';
import { humanToken } from './human-check.js';
import { carryArena } from './carry.js';

await carryArena();

const $ = id => document.getElementById(id);
const { t, lang, setLang, apply } = words(tables);
// `following`: this tab queued, invited or claimed, so it enters the assigned match by itself. Other tabs that see
// the same ticket show Resume instead (F2). Kept per tab in sessionStorage, so a reload of that tab still follows.
const FOLLOW_KEY = 'haul:lobby-follow';
let lobby = null, publicLobby = {}, pollTimer, generation = 0, busy = false, following = (() => {
  try { return sessionStorage.getItem(FOLLOW_KEY) === '1'; } catch { return false; }
})();
function follow(on) {
  following = on;
  try { if (on) sessionStorage.setItem(FOLLOW_KEY, '1'); else sessionStorage.removeItem(FOLLOW_KEY); } catch { /* memory only */ }
}
let initialized = false, offline = false, entering = false, noticeSeen = false, lastProfile = null;
let message = '', game, practiceFrame, settingsDraw, settings, recorder;
let resetProbes = 0, doorPicker = false, arenaFallback = false, tab = '', drawnHome;
let budget = null;
function stopMatching(reply, rechecking = false) {
  const reason = reply?.budgetReason ?? reply?.message;
  if (!isBudgetReason(reason)) return false;
  // A second stale refusal cannot renew a ticket or restart polling.
  if (rechecking && !(reply.until > Date.now())) {
    if (lobby) lobby = { ...lobby, queued: false, invite: null };
    return true;
  }
  budget = { reason, until: reply.until };
  follow(false);
  arenaFallback = false;
  clearTimeout(pollTimer);
  return true;
}
const homes = ['climb', 'doors', 'arena'];
const queryHome = new URLSearchParams(location.search).get('home');
const home = () => settings?.get('home') || (homes.includes(queryHome) ? queryHome : 'climb');
const botRows = () => lobby?.bots ?? publicLobby.bots ?? [];
const myElo = () => lobby?.profile?.rating ?? 1500;
// First visit. Owner pick 2026-12-01: b, one button that starts the Coach match. Only a guest with no rated or bot
// games and no results sees it; ratings, offers and the ladder's rules do not change. ?first=a previews the other
// style; ?first=0 gives the home every other guest sees (main button: the unrated Coach challenge, nextBot).
//   a  Coach first: the main button is an unrated Coach match with a one-line goal; the Elo number waits for a rated game
//   b  One door: only the Coach match, its goal and Invite until the first game; "Skip to rated play" shows the rest
const firstQuery = new URLSearchParams(location.search).get('first');
const firstStyle = firstQuery === 'a' ? 'a' : firstQuery === '0' ? '' : 'b';
let firstSkipped = false;
const newcomer = () => Boolean(firstStyle) && initialized && !offline && !firstSkipped && !lobby?.recent?.length &&
  (lobby?.profile?.games ?? 0) + (lobby?.profile?.botGames ?? 0) === 0;
const challengeLabel = bot => t('botTerms', { challenge: t('challengeBot', { name: botName(bot.id) }), status: t(bot.rated ? 'counts' : 'unrated') });

// A guest who has finished no game at all (Coach included) starts with Coach, which never counts toward Elo.
// The ?first= previews give Coach its own button and keep this one as the rated challenge.
const freshGuest = () => initialized && !offline && !lobby?.recent?.length && (lobby?.profile?.finishedGames ?? 0) === 0;
const coachRow = () => botRows().find(bot => bot.id === 'practice' && bot.unlocked);
function nextBot() {
  if (!firstStyle && freshGuest() && coachRow()) return coachRow();
  const available = botRows().filter(bot => bot.unlocked && bot.id !== 'practice');
  return available.find(bot => !bot.won) ?? available.at(-1);
}

let inviteToken = new URLSearchParams(location.hash.slice(1)).get('invite');
const kind = value => t(value + 'Kind');
const botName = id => t('name-' + id);
const botLabel = (id, elo) => t('botLabel', { name: botName(id), elo });
const matchLabel = match => {
  if (!match.botId) return kind(match.kind);
  const label = botLabel(match.botId, match.botElo);
  return match.result === 'void' ? label : label + ' · ' + t(match.rated ? 'counts' : match.unratedReason || 'unrated');
};
function resumeLabel(match) {
  const label = matchLabel(match);
  if (!match.botVersion || !Number.isInteger(match.day)) return label;
  const date = new Date(match.day * DAY_MS).toISOString().slice(0, 10);
  return label + ' · ' + t('reservedTerms', { k: match.k, version: match.botVersion, date });
}
const deltaLabel = delta => (delta > 0 ? '+' : '') + delta + ' Elo';
const tipsOn = () => settings?.get('botTips') !== 'off';
// Rival's counter depends on the table: far sugar (short-haul) or near sugar (short-sugar).
const cueKey = item => item.botId === 'rival' && item.layout === 'short-sugar' ? 'cue-rival-short-sugar' : 'cue-' + item.botId;
// Coach runs inside the page and is never rated, so a player without a guest gets it with no guest and no human check.
// A player who has a guest keeps the Arena's Coach match, which goes into their results.
function challenge(bot) {
  if (bot.id !== 'practice' || lobby) return act('challenge', terms(bot));
  if (!busy && !entering) location.href = practiceURL();
}
const terms = ({ id, version, elo, rated, k, day }) => ({ id, version, elo, rated, k, day });

// AbortSignal.any would do this, but Safari has it only since 17.4.
function within(ms, signal) {
  const timeout = AbortSignal.timeout(ms);
  if (!signal) return timeout;
  const either = new AbortController();
  for (const source of [signal, timeout]) {
    if (source.aborted) either.abort(source.reason);
    source.addEventListener('abort', () => either.abort(source.reason), { once: true });
  }
  return either.signal;
}
async function api(action, body, humanCheck, signal) {
  const response = await fetch(apiBase + action, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'same-origin',
    signal: within(8000, signal),
    headers: { 'X-Haul-Bot-Terms': '1', ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(humanCheck && { 'X-Turnstile-Token': humanCheck }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  if (response.status === 401 && action === 'status') return null;
  if (!response.ok) {
    const reply = await response.json().catch(() => null) ?? {};
    if (isBudgetReason(reply.error)) throw Object.assign(new Error(reply.error), { until: reply.until });
    if (reply.code === 'turnstile-required' && reply.sitekey && !humanCheck) {
      throw Object.assign(new Error('humanCheck'), { sitekey: reply.sitekey });
    }
    const key = reply.code === 'turnstile-required' || reply.code === 'turnstile-failed' ? 'humanCheck'
      : reply.code === 'turnstile-unavailable' ? 'humanCheckBusy'
      : response.status === 429 ? 'limited'
      : ['fallback', 'challenge'].includes(action) && response.status === 409 ? 'offerChanged'
      : action === 'claim' && response.status === 409 ? 'unavailable'
      : action === 'profile' && response.status === 400 ? 'invalidAlias'
      : action === 'profile' && response.status === 409 ? 'profileChanged' : 'failed';
    throw new Error(key);
  }
  return response.json();
}

function drawBots() {
  const rows = botRows(), next = nextBot();
  const items = rows.map((bot, i) => {
    const row = document.createElement('li');
    const title = document.createElement('strong');
    row.dataset.bot = bot.id;
    row.className = bot.id === next?.id ? 'next' : bot.unlocked ? '' : 'locked';
    title.textContent = [botLabel(bot.id, bot.elo), bot.won && t('passed'), bot.id === next?.id && t('next')].filter(Boolean).join(' · ');
    const line = document.createElement('p');
    // Without a guest this row opens the Coach match inside the page, which moves on after a win.
    const second = bot.id === 'practice' && !lobby && read('haul:coach-beaten') === '1' ? '-2' : '';
    line.textContent = t(bot.id === 'practice' || bot.beaten ? 'line-' + bot.id + second : 'hiddenHabit');
    const availability = document.createElement('small');
    availability.textContent = bot.unlocked ? t(bot.reason)
      : t('unlockBy', { previous: botName(rows[i - 1].id), elo: bot.unlockElo });
    row.append(title, line, availability);
    if (bot.id !== 'practice') {
      const allowance = document.createElement('small');
      allowance.textContent = t('ratedLeft', { n: bot.ratedLeft });
      row.append(allowance);
    }
    if (bot.unlocked) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = t('challengeBot', { name: botName(bot.id) });
      button.onclick = () => challenge(bot);
      row.append(button);
    }
    return row;
  });
  const player = document.createElement('li'), label = document.createElement('strong');
  player.className = 'ladder-player';
  label.textContent = t('you') + (newcomer() ? '' : ' · ' + myElo() + ' Elo');
  player.append(label);
  const above = rows.findIndex(bot => bot.elo > myElo());
  items.splice(above < 0 ? items.length : above, 0, player);
  $('bot-list').replaceChildren(...items);
}

function drawStandings() {
  const profile = lobby?.profile;
  $('new-guest').hidden = Boolean(profile) || !initialized || offline;
  $('profile').hidden = !profile;
  const known = profile || (initialized && !offline);
  $('rating').textContent = known ? myElo() : '—';
  // The server decides placement (players.established: five rated games that reached the horn) and counts those
  // games in `horns` (F13). An older reply without it falls back to totals that include forfeits.
  $('rank-label').textContent = !known ? '' : profile?.provisional === false ? t('established')
    : t('provisionalCount', { n: Math.min(PROVISIONAL_GAMES - 1, profile?.horns ?? (profile?.games ?? 0) + (profile?.botGames ?? 0)), total: PROVISIONAL_GAMES });
  $('published-rank').hidden = home() !== 'climb' || !known;
  let standing = t('unpublished');
  if (profile?.publishedRank) {
    standing = profile.publishedTotal >= 3
      ? t('publishedRank', { n: profile.publishedRank, total: profile.publishedTotal })
      : '#' + profile.publishedRank;
  }
  $('published-rank').textContent = standing;
  $('card-identity').hidden = $('last-result').hidden = home() !== 'doors' || !known;
  $('card-alias').textContent = profile?.alias || t('guest');
  const last = lobby?.recent?.[0];
  $('last-result').textContent = last ? t('lastResult', { result: [t(last.result), matchLabel(last)].join(' · ') }) : t('noLastResult');
  if (profile) {
    if (!lastProfile || profile.alias !== lastProfile.alias || profile.publicAlias !== lastProfile.publicAlias) {
      $('alias').value = profile.alias; $('public-alias').checked = profile.publicAlias;
    }
  }
  lastProfile = profile;
  const people = lobby?.board ?? publicLobby.board ?? [];
  const markers = (lobby?.bots ?? publicLobby.bots ?? BOT_ANCHORS.bots).map(bot => ({ botId: bot.id, rating: bot.elo }));
  // A player passes a marker by exceeding its Elo. Preserve the server's order for tied players.
  const rows = [...markers, ...people.map((person, i) => ({ ...person, place: i + 1 }))]
    .sort((a, b) => b.rating - a.rating);
  $('board').replaceChildren(...rows.map(item => {
    const tr = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = item.botId ? botName(item.botId) : '#' + item.place + ' ' + item.alias;
    tr.append(name);
    if (item.botId) {
      tr.className = 'bot-marker';
      const elo = document.createElement('td'), label = document.createElement('td');
      elo.textContent = item.rating;
      label.colSpan = 2;
      label.textContent = t('fixedBot');
      tr.append(elo, label);
      return tr;
    }
    const rating = item.provisional ? item.rating + ' · ' + t('provisional') : item.rating;
    for (const value of [rating, item.games, item.botGames ?? 0]) {
      const td = document.createElement('td'); td.textContent = value; tr.append(td);
    }
    return tr;
  }));
  $('board-table').hidden = !initialized || offline;
  $('no-board').hidden = people.length > 0 || offline;
  $('no-board').textContent = t(initialized ? 'noBoard' : 'loading');
  const recent = lobby?.recent ?? [];
  $('no-results').hidden = recent.length > 0 || offline;
  $('results').replaceChildren(...recent.map(item => {
    const li = document.createElement('li');
    const fields = [t(item.result), matchLabel(item)];
    if (item.reason === 'forfeit') fields.push(t('forfeit'));
    if ((item.kind === 'ranked' || item.rated) && item.result !== 'void') fields.push(deltaLabel(item.delta));
    if (tipsOn() && botRows().some(bot => bot.id === item.botId && bot.beaten) && item.result === 'loss') fields.push(t(cueKey(item)));
    li.textContent = fields.join(' · '); return li;
  }));
}

function drawTesterTools() {
  if (!read('notes.k')) {
    $('tester-tools')?.remove();
    return;
  }
  if (!$('tester-tools')) {
    $('options').append($('tester-template').content.cloneNode(true));
    apply($('tester-tools'));
    $('tester-unlock').onclick = () => act('tester-unlock');
  }
  $('tester-unlock').disabled = !initialized || offline || busy || entering;
}

function drawHome(idle) {
  const view = home(), arena = view === 'arena', doors = view === 'doors';
  if (drawnHome !== view) {
    doorPicker = false;
    if (tab !== 'options') tab = doors ? 'board' : arena ? 'bots' : '';
    arenaFallback = false;
    $(arena ? 'before-ladder' : 'after-ladder').append($('home-tabs'));
    $('tab-you').setAttribute('aria-controls', arena ? 'you-panel results-panel' : 'you-panel');
    drawnHome = view;
  }
  $('duels').dataset.home = view;
  $('preview').hidden = !arena || !idle;
  $('arena-terms').hidden = !arena || offline;
  const next = nextBot();
  $('next-bot').hidden = view !== 'climb' || !next || offline;
  if (next) $('next-bot').textContent = challengeLabel(next);
  $('ranked').textContent = t(arena ? 'arenaPlay' : doors ? 'playPerson' : 'ranked');
  $('ranked').className = arena || doors ? 'primary' : '';
  $('pick-bot').hidden = !doors || !initialized || offline;
  $('pick-bot').setAttribute('aria-expanded', String(doorPicker));
  const ladderOpen = view === 'climb' || (doors ? doorPicker : tab === 'bots');
  $('bot-ladder').hidden = !idle || !initialized || offline || !ladderOpen;
  if (!$('bot-ladder').hidden) drawBots();
  $('tab-bots').hidden = !arena || !idle || !initialized || offline;
  $('tab-results').hidden = arena || !idle || offline;
  $('tab-board').hidden = $('tab-you').hidden = !idle || offline;
  $('ranked-details').hidden = !idle || offline;
  $('board-panel').hidden = tab !== 'board';
  $('results-panel').hidden = tab !== (arena ? 'you' : 'results');
  $('you-panel').hidden = tab !== 'you';
  $('options').hidden = tab !== 'options';
  for (const id of ['bots','board','results','you','options']) {
    const button = $('tab-' + id);
    button.setAttribute('aria-expanded', String(tab === id && !button.hidden));
  }
  const first = idle && newcomer() && !(Number(read('haul:finished-casual')) > 0) ? firstStyle : '';
  $('first-play').hidden = $('first-goal').hidden = !first;
  $('first-skip').hidden = first !== 'b';
  $('first-rating').hidden = first !== 'a';
  if (first) $('your-rating').dataset.first = first; else delete $('your-rating').dataset.first;
  $('next-bot').className = first ? '' : 'primary';
  $('solo').hidden = Boolean(first) || (!$('next-bot').hidden && next?.id === 'practice'); // the main button is already Coach
  $('pitch').hidden = Boolean(first); // the goal line says it for the first match
  if (first === 'b') {
    for (const id of ['next-bot', 'ranked', 'pick-bot', 'arena-terms', 'bot-ladder', 'ranked-details', 'after-ladder', 'before-ladder']) $(id).hidden = true;
  } else $('after-ladder').hidden = $('before-ladder').hidden = false;
}

for (const id of ['bots','board','results','you','options']) {
  $('tab-' + id).onclick = () => { doorPicker = false; tab = tab === id && home() !== 'arena' ? '' : id; draw(); };
}
$('pick-bot').onclick = () => { doorPicker = !doorPicker; if (doorPicker) tab = ''; draw(); };
$('next-bot').onclick = () => { const bot = nextBot(); if (bot) return challenge(bot); };

function draw() {
  // A local Coach game outlives its queue ticket. Only Stop or entering a match ends it.
  const queuePractice = Boolean(practiceFrame);
  const match = !queuePractice && !budget && lobby?.match;
  const queued = queuePractice || (!budget && !match && lobby?.queued);
  const invite = !budget && !match && !queued && lobby?.invite;
  const incoming = !budget && !match && !queued && !invite && inviteToken;
  const idle = !match && !queued && !invite && !incoming;
  $('choices').hidden = !idle;
  $('choices').inert = busy || entering;
  $('ranked').title = t('rankedKind');
  $('ranked').hidden = $('invite-host').hidden = !initialized || offline;
  $('assigned').hidden = !match || offline;
  $('queue').hidden = !queued || (offline && !queuePractice);
  $('open-invite').hidden = !invite || offline;
  $('incoming').hidden = !incoming || !initialized || offline;
  $('reload').hidden = !offline || queuePractice;
  drawHome(idle);
  $('main-actions').hidden = Boolean(budget);
  $('cancel-queue').hidden = Boolean(budget) || !lobby?.queued;
  if (budget) {
    for (const id of ['first-goal', 'first-skip', 'invite-host', 'arena-terms', 'bot-ladder', 'tab-bots']) $(id).hidden = true;
    $('solo').hidden = false;
  }
  const offer = queued && !practiceFrame && lobby.offer;
  $('bot-offer').hidden = !offer;
  if (offer) {
    $('offer-terms').textContent = t('offeredBot', { label: botLabel(offer.id, offer.elo), status: t(offer.reason) });
    $('fallback').textContent = t('playOffer', { name: botName(offer.id) });
  }
  $('queue-practice').textContent = t(practiceFrame ? 'stop' : 'whileWaiting');

  let status = message ? t(message) : '';
  if (budget) status = t(budget.reason);
  else if (offline) status = t(queuePractice ? 'queueReconnecting' : 'offline');
  else if (queued) {
    const seconds = Math.floor((lobby?.waitMs ?? 0) / 1000);
    const elapsed = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    status = [status, practiceFrame ? t(lobby?.queued || lobby?.match ? 'practicing' : 'leftQueue') : t('searching', { elapsed })].filter(Boolean).join(' ');
  } else if (match && !entering) status = [status, resumeLabel(match)].filter(Boolean).join(' ');
  else if (invite) {
    const url = new URL('/haul/', location.origin);
    url.searchParams.set('src', 'friend'); // a player's invite: counted as a friend's link (/kit/visit.js, kit/friend.js)
    url.hash = new URLSearchParams({ invite: invite.token });
    $('invite-url').value = url.href;
    const time = new Date(invite.expiresAt).toLocaleTimeString(lang(), { hour: 'numeric', minute: '2-digit' });
    status = message ? t(message) : t('expires', { time });
  } else if (incoming && !message) status = t('incoming');
  $('feedback').textContent = status;
  drawStandings();
  for (const button of $('duels').querySelectorAll('button')) button.disabled = busy || entering;
  $('cancel-queue').disabled = busy || entering || offline;
  $('human-ways').hidden = !check?.shown;
  for (const button of $('human-ways').querySelectorAll('button')) button.disabled = false;
  drawTesterTools();
}

function clearLink() {
  inviteToken = null;
  history.replaceState(null, '', location.pathname + location.search);
}

function canRecord() {
  const rect = $('duel-notice').querySelector('.lab-notice')?.getBoundingClientRect();
  return !document.hidden && rect?.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight;
}

async function prepareOptions() {
  try {
    const [{ settings: createSettings }, { haulSettings }] = await Promise.all([import('/kit/settings.js'), import('./play/options.js')]);
    settings = haulSettings(createSettings, {
      event(_, change) {
        if (change.name === 'home') {
          rememberHomeChange(change.from, change.to);
          const url = new URL(location.href);
          if (url.searchParams.has('home') && url.searchParams.get('home') !== change.to) {
            url.searchParams.set('home', change.to); history.replaceState(null, '', url);
          }
        }
        if (change.name === 'botTips') rememberBotTipChange(change.from, change.to);
      },
    });
    if (homes.includes(queryHome)) settings.set('home', queryHome);
    settingsDraw = settings.panel($('lobby-settings'), {
      label: id => t(id), name: (_, value) => t(value), onChange: draw,
    });
    draw();
  } catch { /* A missing settings module leaves the stored options in effect. */ }
}
async function prepareNotice() {
  try {
    const { lab } = await import('/kit/lab.js');
    recorder = lab('crumbwar', { lang, notice: 'b' });
    // A detached preview shows the disclosure without starting input capture.
    const notice = recorder.notice(document.createElement('div'));
    if (notice) $('duel-notice').append(notice);
    recorder.toggle($('duel-record'));
  } catch { /* An unavailable recorder leaves play available. */ }
}

// A month can exceed the signed 32-bit timeout limit. Only fetch at expiry.
function atBudgetExpiry(refreshView) {
  const remaining = budget.until - Date.now();
  if (remaining > 0) {
    pollTimer = setTimeout(() => atBudgetExpiry(refreshView), Math.min(remaining, 2_147_483_647));
  } else {
    budget = null;
    refreshView();
  }
}

function schedule() {
  clearTimeout(pollTimer);
  if (entering) return;
  if (budget) {
    atBudgetExpiry(() => refresh(true));
  } else if (lobby?.queued || lobby?.invite || lobby?.match) pollTimer = setTimeout(refresh, 1000);
  else if (lobby?.bots?.some(bot => bot.reason === 'bot-cap')) {
    // A stale response just after reset gets a few short retries.
    const delay = resetProbes ? 1500 : Math.max(0, lobby.resetInMs ?? 1500);
    pollTimer = setTimeout(() => {
      resetProbes = resetProbes ? resetProbes - 1 : 3;
      refresh();
    }, delay);
  } else resetProbes = 0;
}

async function refresh(rechecking = false) {
  if (busy || entering) return;
  const current = ++generation;
  try {
    const next = await api('status');
    const publicState = !next ? await api('board') : {};
    if (generation !== current) return;
    if (message !== 'offerChanged' || !next?.match) message = lobby?.invite && !next?.invite && !next?.match ? 'expired' : '';
    lobby = next; publicLobby = publicState; initialized = true; offline = false;
    stopMatching(next, rechecking);
    if (!next?.queued && !next?.invite && !next?.match) follow(false);
    draw();
    if (lobby?.match && following && lobby.match.kind !== 'bot') await enter(lobby.match);
    else if (arenaFallback && next?.queued && next.offer?.rated && !practiceFrame) {
      await act('fallback', terms(next.offer));
    }
  } catch (error) {
    if (generation !== current) return;
    offline = !stopMatching(error, rechecking);
    draw();
  } finally { if (generation === current) schedule(); }
}

// A new guest passes the human check once. The Arena answers a guest request without a token with the sitekey,
// or makes the guest at once while the check is not configured. Each try uses a fresh token.
const humanCheckMessages = ['humanCheck', 'humanCheckBusy', 'humanCheckBlocked', 'humanCheckCancelled'];
// Two first-time tabs would each get a new guest, and the last cookie would strand the first guest's invite (F5).
// Enroll under a lock shared by this site's tabs, and reread status inside it: a guest made by another tab wins.
function enroll(signal) {
  if (!navigator.locks?.request) return createGuest(signal);
  return navigator.locks.request('haul:guest', { signal }, async () => (await api('status', undefined, undefined, signal)) ?? createGuest(signal));
}
// The check can stay empty, or wait for a player who will not take it, and the lobby is locked meanwhile. So once it
// asks for a hand, or has said nothing for WAYS_MS, the page offers Coach, a fresh check, and Cancel (`human-ways`).
const WAYS_MS = 4000;
let check = null;
function showWays(current, key) {
  if (check !== current) return;
  current.shown = true;
  if (message !== 'humanCheckPrompt') message = key;
  draw();
}
async function makeGuest() {
  for (let shown = false;; shown = true) {
    const current = check = { control: new AbortController(), shown, again: false };
    const { signal } = current.control;
    const timer = setTimeout(() => showWays(current, 'humanCheckSlow'), WAYS_MS);
    try {
      const guest = await enroll(signal);
      if (!signal.aborted || current.again) return guest;
      throw signal.reason;
    } catch (error) {
      if (!signal.aborted) throw error;
      if (!current.again) throw new Error('humanCheckCancelled');
      message = 'humanCheckSlow';
    } finally {
      clearTimeout(timer);
      check = null;
    }
  }
}
async function createGuest(signal) {
  const current = check;
  try { return await api('guest', {}, undefined, signal); } catch (error) {
    if (!error.sitekey) throw error;
    const token = await humanToken({ container: $('human-check'), sitekey: error.sitekey, language: lang(), signal,
      onInteractive: () => showWays(current, 'humanCheckPrompt') });
    // The check is done. A press that arrives now must not strand the guest this request makes.
    check = null; message = ''; draw();
    return api('guest', {}, token);
  }
}
function leaveCheck(again) {
  if (!check || check.control.signal.aborted) return;
  check.again = again;
  check.control.abort();
}
$('human-again').onclick = () => leaveCheck(true);
$('human-cancel').onclick = () => leaveCheck(false);
$('human-coach').onclick = () => { leaveCheck(false); location.href = practiceURL(); };

async function act(action, body = {}) {
  if (busy || entering || offline) return;
  ++generation;
  const opener = document.activeElement;
  busy = true; message = '';
  clearTimeout(pollTimer);
  if (action === 'cancel') follow(false);
  const autoOffer = action === 'fallback' && arenaFallback;
  if (action === 'join') arenaFallback = home() === 'arena';
  else if (action === 'cancel' || action === 'fallback') arenaFallback = false;
  const playing = ['join', 'invite', 'claim', 'fallback', 'challenge'].includes(action);
  if (playing && !autoOffer) noticeSeen = canRecord();
  draw();
  try {
    if (!lobby) {
      lobby = await makeGuest();
      if (stopMatching(lobby)) return;
    }
    if (action === 'tester-unlock' && !read('notes.k')) return;
    if (action !== 'guest') lobby = await api(action, body);
    if (stopMatching(lobby)) return;
    if (action === 'tester-unlock') {
      const result = $('tester-result');
      if (result && read('notes.k')) result.hidden = false;
      recorder?.event('test', { tool: 'unlock-all' });
    }
    if (action === 'profile') message = 'saved';
    if (action === 'claim') clearLink();
    if (playing) follow(true);
    if (lobby.match && following &&
        (lobby.match.kind !== 'bot' || action === 'challenge' || action === 'fallback')) await enter(lobby.match);
  } catch (error) {
    if (stopMatching(error)) return;
    // A lost response may have created a ticket or match. Read before offering a retry.
    if (error.message === 'offerChanged') follow(false);
    try {
      lobby = await api('status');
      if (stopMatching(lobby)) return;
      message = error.name === 'TimeoutError' ? 'timeout' : ['limited', 'unavailable', 'invalidAlias', 'profileChanged', 'offerChanged', ...humanCheckMessages].includes(error.message) ? error.message : 'failed';
      if (action === 'claim' && (lobby?.match || message === 'unavailable')) clearLink();
      if (playing && message !== 'offerChanged' && (lobby?.queued || lobby?.invite || lobby?.match)) follow(true);
      if (lobby?.match && following && lobby.match.kind !== 'bot') await enter(lobby.match);
    } catch (error) { offline = !stopMatching(error); }
  } finally {
    busy = false; draw(); schedule();
    // Cancel hides itself, so keyboard focus goes back to the button that asked, or to the main one if a redraw
    // replaced it (the ladder's buttons).
    if (message === 'humanCheckCancelled') (opener?.id ? opener : $('next-bot')).focus();
  }
}

for (const [button, action] of Object.entries({ ranked: 'join', 'invite-host': 'invite',
  'new-guest': 'guest' })) $(button).onclick = () => act(action);
// Each cancel names its resource, so a late press in another tab cannot remove something newer (F4).
$('cancel-queue').onclick = () => act('cancel', { queue: true });
$('cancel-invite').onclick = () => act('cancel', { invite: lobby?.invite?.token ?? '' });
$('fallback').onclick = () => lobby?.offer && act('fallback', terms(lobby.offer));
$('profile').onsubmit = e => {
  e.preventDefault();
  // The publication state this tab last showed: the server refuses to publish if another tab changed it (F1).
  act('profile', { alias: $('alias').value.trim(), publicAlias: $('public-alias').checked, wasPublic: lastProfile?.publicAlias });
};
$('claim').onclick = () => act('claim', { token: inviteToken });
$('dismiss').onclick = () => { clearLink(); message = ''; draw(); };
$('share-invite').onclick = async () => {
  let result = 'shown';
  try {
    const { shareLink } = await import('/kit/room.js');
    result = await shareLink($('invite-url').value, t('shareText'));
  } catch { /* The URL remains selectable. */ }
  if (result === 'copied') { message = 'copied'; draw(); }
  if (result === 'shown') { $('invite-url').focus(); $('invite-url').select(); }
};
$('resume').onclick = () => { noticeSeen = canRecord(); return enter(lobby.match); };
$('reload').onclick = () => refresh();

function playURL() {
  const url = new URL('play/', location.href);
  url.search = location.search;
  url.searchParams.delete('mode');
  url.searchParams.delete('queued');
  url.searchParams.set('lang', lang());
  if (lobby?.profile?.finishedGames != null) url.searchParams.set('finished', lobby.profile.finishedGames);
  return url;
}
function practiceURL() {
  const url = playURL(); url.searchParams.set('mode', 'practice');
  rememberPlayNotice('practice', canRecord());
  return url.href;
}
$('first-play').onclick = () => {
  if (!busy && !entering) location.href = practiceURL();
};
$('first-skip').onclick = () => { firstSkipped = true; draw(); };
$('solo').onclick = event => {
  if (busy || entering) { event.preventDefault(); return; }
  event.currentTarget.href = practiceURL();
};

function syncFrameLanguage() {
  const doc = practiceFrame?.contentDocument;
  if (doc && doc.documentElement.lang !== lang()) doc.getElementById('language')?.click();
}
function stopQueuePractice() {
  if (!practiceFrame) return;
  $('queue-game').replaceChildren();
  $('queue-game').hidden = true;
  practiceFrame = null;
}
$('queue-practice').onclick = () => {
  if (practiceFrame) stopQueuePractice();
  else {
    noticeSeen = canRecord() || noticeSeen;
    follow(true);
    const url = playURL();
    url.searchParams.set('queued', '1');
    rememberPlayNotice('practice', canRecord());
    practiceFrame = document.createElement('iframe');
    practiceFrame.title = t('frame');
    practiceFrame.onload = syncFrameLanguage;
    practiceFrame.src = url.href;
    $('queue-game').replaceChildren(practiceFrame);
    $('queue-game').hidden = false;
  }
  draw();
};
$('lobby-language').onclick = () => {
  setLang(lang() === 'en' ? 'tr' : 'en');
  const url = new URL(location.href);
  url.searchParams.set('lang', lang());
  history.replaceState(null, '', url);
  apply($('duels')); recorder?.retext(); settingsDraw?.();
  if (practiceFrame) { practiceFrame.title = t('frame'); syncFrameLanguage(); }
  draw();
};

async function enter(match) {
  if (entering || !match) return;
  entering = true;
  stopQueuePractice();
  clearTimeout(pollTimer); draw();
  try {
    const response = await fetch('/haul/play/', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Game unavailable');
    const shell = new DOMParser().parseFromString(await response.text(), 'text/html').querySelector('main.game');
    if (!shell) throw new Error('Missing game shell');
    game = document.importNode(shell, true);
    game.classList.add('duel-game');
    for (const selector of ['#rematch', '.end-actions', '#welcome']) {
      const el = game.querySelector(selector); el.hidden = el.inert = true;
    }
    const back = game.querySelector('#back');
    back.dataset.ranked = 'true';
    game.querySelector('header').after($('match-banner').content.cloneNode(true));
    $('duels').hidden = true;
    document.body.append(game);
    const haul = await import('./play/haul.js');
    await haul.haulReady;
    const resultPanel = $('bot-result'), banner = game.querySelector('.duel-banner');
    const rematch = $('bot-rematch');
    let phaseName, remainingSeconds, terminal, resultRow, rematchOffer, rematchError, rematchGuard;
    let readingSettlement = false, beaten = false;
    function translateMatch() {
      $('match-kind').textContent = matchLabel(terminal?.label === 'voidMatch' ? { ...match, result: 'void' } : match);
      const label = terminal?.forfeit ? t('forfeit') + ' · ' : '';
      $('match-state').textContent = label + t(terminal?.label ?? phaseName, {
        name: match.opponent || t('player'), seconds: remainingSeconds,
      });
      const cue = $('match-cue');
      cue.hidden = !tipsOn() || !beaten || terminal?.label !== 'lost';
      cue.textContent = cue.hidden ? '' : t('cue-' + match.botId);
      back.textContent = t(terminal ? 'back' : 'leave');
      back.href = location.pathname + location.search;
      if (resultPanel.hidden) return;
      $('settled-rating').textContent = !resultRow ? t('settling') : resultRow.result === 'void' ? t('voidRating')
        : resultRow.rated ? deltaLabel(resultRow.delta) : t(resultRow.unratedReason || match.unratedReason || 'unrated');
      $('bot-unlocked').textContent = resultRow?.unlockedBot ? t('unlocked', { name: botName(resultRow.unlockedBot) }) : '';
      const assigned = lobby?.match;
      const nextTerms = assigned ? resumeLabel(assigned) : rematchOffer && t('rematchTerms', { status: t(rematchOffer.reason) });
      $('rematch-terms').textContent = [rematchError && t(rematchError), nextTerms].filter(Boolean).join(' · ');
      rematch.textContent = t(assigned ? 'resume' : rematchOffer ? 'rematch' : 'retry');
      rematch.hidden = isBudgetReason(rematchError) || (!assigned && !rematchOffer && !rematchError);
      rematch.disabled = Boolean(rematchGuard) || readingSettlement;
    }
    async function readSettlement(key = '') {
      readingSettlement = rematch.disabled = true;
      try {
        lobby = await api('status');
        resultRow = lobby?.recent.find(row => row.matchId === match.id);
        rematchOffer = resultRow && lobby?.bots?.find(bot => bot.id === match.botId && bot.unlocked);
        rematchError = key || (!resultRow && !lobby?.match ? 'failed' : '');
      } catch {
        rematchOffer = null;
        rematchError = 'failed';
      }
      readingSettlement = false;
      translateMatch();
    }
    rematch.onclick = async () => {
      if (rematch.disabled) return;
      if (lobby?.match) return begin(lobby.match);
      if (!rematchOffer) return readSettlement();
      readingSettlement = rematch.disabled = true;
      try {
        lobby = await api('challenge', terms(rematchOffer));
        if (!lobby?.match) throw new Error('failed');
        begin(lobby.match);
      } catch (error) {
        if (stopMatching(error)) {
          rematchOffer = null;
          rematchError = budget.reason;
          readingSettlement = false;
          translateMatch();
          atBudgetExpiry(readSettlement);
          return;
        }
        await readSettlement(error.message === 'offerChanged' ? 'offerChanged' : 'failed');
      }
    };
    addEventListener('haul-language', () => { setLang(document.documentElement.lang); translateMatch(); });
    function finish(outcome, label, forfeit = false, settled) {
      haul.finishDuel(outcome);
      game.dataset.terminal = 'true';
      game.querySelector('.command').hidden = true;
      terminal = { label, forfeit };
      if (match.botId && outcome !== 'lost-connection') {
        // Keep a release aimed at the last live order from accepting a new match.
        rematchGuard = setTimeout(() => { rematchGuard = null; translateMatch(); }, 800);
        // Outside a normal horn finish the game has no end frame. Keep the result in the banner.
        ($('end').hidden ? banner : game.querySelector('.end-card')).append(resultPanel);
        resultPanel.hidden = false;
        // Neither a stale reservation nor a local Elo calculation is a settlement.
        lobby = settled ?? null;
        if (settled) {
          resultRow = settled.recent.find(row => row.matchId === match.id);
          rematchOffer = settled.bots?.find(bot => bot.id === match.botId && bot.unlocked);
        } else void readSettlement();
      }
      translateMatch();
      $('match-state').hidden = !$('end').hidden && !forfeit && ['tie', 'won', 'lost'].includes(outcome);
      back.focus();
    }
    const events = {
      phase(name, seconds) { phaseName = name; remainingSeconds = seconds; translateMatch(); },
      result(reason, winner, seat) {
        const outcome = reason === 'void' ? 'void' : winner === null ? 'tie' : winner === seat ? 'won' : 'lost';
        finish(outcome, outcome === 'void' ? 'voidMatch' : outcome, reason === 'forfeit');
      },
      async lost(code, reason, until) {
        if (stopMatching({ budgetReason: reason, until })) return finish('lost-connection', reason);
        let settled;
        try { settled = await api('status'); } catch { /* The return link remains available. */ }
        const recent = settled?.recent.find(row => row.matchId === match.id);
        if (recent) {
          const outcome = { win: 'won', loss: 'lost', draw: 'tie', void: 'void' }[recent.result];
          finish(outcome, outcome === 'void' ? 'voidMatch' : outcome, recent.reason === 'forfeit', settled);
        } else finish('lost-connection', code === 4001 ? 'replaced' : code === 4005 ? 'updated' : 'disconnected');
      },
    };
    function begin(next) {
      match = next;
      beaten = lobby?.bots?.some(bot => bot.id === match.botId && bot.beaten) === true;
      readingSettlement = false;
      terminal = resultRow = rematchOffer = rematchError = null;
      phaseName = 'waiting';
      delete game.dataset.terminal;
      game.querySelector('.command').hidden = false;
      resultPanel.hidden = true;
      $('match-state').hidden = false;
      translateMatch();
      haul.start(match.kind, { noticeSeen, beaten, botId: match.botId, opponent: match.opponent,
        finishedGames: lobby?.profile?.finishedGames, connect: callbacks => connectDuel(match, callbacks, events) });
    }
    addEventListener('pagehide', () => haul.finishDuel('left'), { once: true });
    begin(match);
  } catch {
    if (game) {
      // The game module owns global listeners once mounted. Reload before retrying.
      location.reload();
      return;
    }
    follow(false); entering = false;
    $('duels').hidden = false;
    message = 'gameError';
    draw(); schedule();
  }
}
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
addEventListener('storage', e => { if (e.key === null || e.key === 'notes.k') drawTesterTools(); });
apply($('duels'));
draw();
prepareNotice();
prepareOptions();
refresh();
