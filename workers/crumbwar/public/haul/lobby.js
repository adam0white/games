import { apiBase, connectDuel } from './ranked-transport.js';
import { DAY_MS, PROVISIONAL_GAMES } from './ratings.js';
import { tables } from './lobby-words.js';
import { BOT_ANCHORS } from './bot-anchors.js';
import { rememberPlayNotice, rememberBotTipChange } from './play/entry.js';
import { words } from '/kit/i18n.js';
import { read } from '/kit/save.js';

const $ = id => document.getElementById(id);
const { t, lang, setLang, apply } = words(tables);
let lobby = null, publicLobby = {}, pollTimer, generation = 0, busy = false, following = false;
let initialized = false, offline = false, entering = false, noticeSeen = false, lastProfile = null;
let message = '', game, practiceFrame, settingsDraw, settings, recorder;
let resetProbes = 0;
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
const terms = ({ id, version, elo, rated, k, day }) => ({ id, version, elo, rated, k, day });

async function api(action, body) {
  const response = await fetch(apiBase + action, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'same-origin',
    signal: AbortSignal.timeout(8000),
    headers: { 'X-Haul-Bot-Terms': '1', ...(body !== undefined && { 'Content-Type': 'application/json' }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  if (response.status === 401 && action === 'status') return null;
  if (!response.ok) {
    const key = response.status === 429 ? 'limited'
      : ['fallback', 'challenge'].includes(action) && response.status === 409 ? 'offerChanged'
      : action === 'claim' && response.status === 409 ? 'unavailable'
      : action === 'profile' && response.status === 400 ? 'invalidAlias' : 'failed';
    throw new Error(key);
  }
  return response.json();
}

function drawBots() {
  const rows = lobby?.bots ?? publicLobby.bots ?? [];
  $('bot-list').replaceChildren(...rows.map((bot, i) => {
    const row = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = botLabel(bot.id, bot.elo);
    const line = document.createElement('p');
    line.textContent = t('line-' + bot.id);
    const availability = document.createElement('small');
    availability.textContent = bot.unlocked ? t(bot.reason)
      : t('unlockBy', { previous: botName(rows[i - 1].id), elo: bot.unlockElo });
    const allowance = document.createElement('small');
    allowance.textContent = t('ratedLeft', { n: bot.ratedLeft });
    row.append(title, line, availability, allowance);
    if (bot.unlocked) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = t('challengeBot', { name: botName(bot.id) });
      button.onclick = () => act('challenge', terms(bot));
      row.append(button);
    }
    return row;
  }));
}

function drawStandings() {
  const profile = lobby?.profile;
  $('new-guest').hidden = Boolean(profile) || !initialized || offline;
  $('your-rating').hidden = $('profile').hidden = !profile;
  if (profile) {
    $('rating').textContent = profile.rating;
    $('rank-label').textContent = [profile.provisional && t('provisional'), t('gameCounts', { human: profile.games, bot: profile.botGames ?? 0 })].filter(Boolean).join(' · ');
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
    const rating = item.games + (item.botGames ?? 0) < PROVISIONAL_GAMES ? item.rating + ' · ' + t('provisional') : item.rating;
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
    if (tipsOn() && item.botId && item.result === 'loss') fields.push(t('cue-' + item.botId));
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

function draw() {
  const match = lobby?.match;
  const queued = !match && lobby?.queued;
  const invite = !match && !queued && lobby?.invite;
  const incoming = !match && !queued && !invite && inviteToken;
  const idle = !match && !queued && !invite && !incoming;
  const queuePractice = queued && Boolean(practiceFrame);
  $('choices').hidden = !idle;
  $('choices').inert = busy || entering;
  $('ranked').title = t('rankedKind');
  $('ranked').hidden = $('invite-host').hidden = !initialized || offline;
  $('assigned').hidden = !match || offline;
  $('queue').hidden = !queued || (offline && !queuePractice);
  $('open-invite').hidden = !invite || offline;
  $('incoming').hidden = !incoming || !initialized || offline;
  $('reload').hidden = !offline || queuePractice;
  $('ranked-details').hidden = !idle || offline;
  $('bot-ladder').hidden = !idle || offline || !initialized;
  if (!$('bot-ladder').hidden) drawBots();
  if (!queued) stopQueuePractice();
  const offer = queued && !practiceFrame && lobby.offer;
  $('bot-offer').hidden = !offer;
  if (offer) {
    $('offer-terms').textContent = t('offeredBot', { label: botLabel(offer.id, offer.elo), status: t(offer.reason) });
    $('fallback').textContent = t('playOffer', { name: botName(offer.id) });
  }
  $('queue-practice').textContent = t(practiceFrame ? 'stop' : 'whileWaiting');

  let status = message ? t(message) : '';
  if (offline) status = t(queuePractice ? 'queueReconnecting' : 'offline');
  else if (queued) {
    const seconds = Math.floor((lobby.waitMs ?? 0) / 1000);
    const elapsed = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    status = [status, practiceFrame ? t('practicing') : t('searching', { elapsed })].filter(Boolean).join(' ');
  } else if (match && !entering) status = [status, resumeLabel(match)].filter(Boolean).join(' ');
  else if (invite) {
    const url = new URL('/haul/', location.origin);
    url.hash = new URLSearchParams({ invite: invite.token });
    $('invite-url').value = url.href;
    const time = new Date(invite.expiresAt).toLocaleTimeString(lang(), { hour: 'numeric', minute: '2-digit' });
    status = message ? t(message) : t('expires', { time });
  } else if (incoming && !message) status = t('incoming');
  $('feedback').textContent = status;
  drawStandings();
  for (const button of $('duels').querySelectorAll('button')) button.disabled = busy || entering;
  $('cancel-queue').disabled = busy || entering || offline;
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
        if (change.name === 'botTips') rememberBotTipChange(change.from, change.to);
      },
    });
    settingsDraw = settings.panel($('lobby-settings'), {
      label: id => t(id), name: (_, value) => t(value), onChange: draw,
    });
  } catch { /* A missing settings module leaves the stored options in effect. */ }
}
async function prepareNotice() {
  try {
    const { lab } = await import('/kit/lab.js');
    recorder = lab('crumbwar', { lang });
    // A detached preview shows the disclosure without starting input capture.
    const notice = recorder.notice(document.createElement('div'));
    if (notice) $('duel-notice').append(notice);
    recorder.toggle($('duel-record'));
  } catch { /* An unavailable recorder leaves play available. */ }
}

function schedule() {
  clearTimeout(pollTimer);
  if (entering) return;
  if (lobby?.queued || lobby?.invite || lobby?.match) pollTimer = setTimeout(refresh, 1000);
  else if (lobby?.bots?.some(bot => bot.reason === 'bot-cap')) {
    // A stale response just after reset gets a few short retries.
    const delay = resetProbes ? 1500 : Math.max(0, lobby.resetInMs ?? 1500);
    pollTimer = setTimeout(() => {
      resetProbes = resetProbes ? resetProbes - 1 : 3;
      refresh();
    }, delay);
  } else resetProbes = 0;
}

async function refresh() {
  if (busy || entering) return;
  const current = ++generation;
  try {
    const next = await api('status');
    const publicState = !next ? await api('board') : {};
    if (generation !== current) return;
    if (message !== 'offerChanged' || !next?.match) message = lobby?.invite && !next?.invite && !next?.match ? 'expired' : '';
    lobby = next; publicLobby = publicState; initialized = true; offline = false;
    if (next?.queued || next?.invite) following = true;
    draw();
    if (lobby?.match && following && lobby.match.kind !== 'bot') await enter(lobby.match);
  } catch {
    if (generation !== current) return;
    offline = true;
    draw();
  } finally { if (generation === current) schedule(); }
}

async function act(action, body = {}) {
  if (busy || entering || offline) return;
  ++generation;
  busy = true; message = '';
  clearTimeout(pollTimer);
  if (action === 'cancel') following = false;
  const playing = ['join', 'invite', 'claim', 'fallback', 'challenge'].includes(action);
  if (playing) noticeSeen = canRecord();
  draw();
  try {
    if (!lobby) lobby = await api('guest', {});
    if (action === 'tester-unlock' && !read('notes.k')) return;
    if (action !== 'guest') lobby = await api(action, body);
    if (action === 'tester-unlock') {
      const result = $('tester-result');
      if (result && read('notes.k')) result.hidden = false;
      recorder?.event('test', { tool: 'unlock-all' });
    }
    if (action === 'profile') message = 'saved';
    if (action === 'claim') clearLink();
    if (playing) following = true;
    if (lobby.match && following &&
        (lobby.match.kind !== 'bot' || action === 'challenge' || action === 'fallback')) await enter(lobby.match);
  } catch (error) {
    // A lost response may have created a ticket or match. Read before offering a retry.
    if (error.message === 'offerChanged') following = false;
    try {
      lobby = await api('status');
      message = error.name === 'TimeoutError' ? 'timeout' : ['limited', 'unavailable', 'invalidAlias', 'offerChanged'].includes(error.message) ? error.message : 'failed';
      if (action === 'claim' && (lobby?.match || message === 'unavailable')) clearLink();
      if (playing && message !== 'offerChanged' && (lobby?.queued || lobby?.invite || lobby?.match)) following = true;
      if (lobby?.match && following && lobby.match.kind !== 'bot') await enter(lobby.match);
    } catch { offline = true; }
  } finally { busy = false; draw(); schedule(); }
}

for (const [button, action] of Object.entries({ ranked: 'join', 'invite-host': 'invite',
  'cancel-queue': 'cancel', 'cancel-invite': 'cancel', 'new-guest': 'guest' })) $(button).onclick = () => act(action);
$('fallback').onclick = () => lobby?.offer && act('fallback', terms(lobby.offer));
$('profile').onsubmit = e => {
  e.preventDefault();
  act('profile', { alias: $('alias').value.trim(), publicAlias: $('public-alias').checked });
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
$('reload').onclick = refresh;

function playURL() {
  const url = new URL('play/', location.href);
  url.search = location.search;
  url.searchParams.delete('mode');
  url.searchParams.delete('queued');
  url.searchParams.set('lang', lang());
  if (lobby?.profile?.finishedGames != null) url.searchParams.set('finished', lobby.profile.finishedGames);
  return url;
}
function prepareCasual(event, mode) {
  if (busy || entering) { event.preventDefault(); return; }
  const url = playURL();
  url.searchParams.set('mode', mode);
  rememberPlayNotice(mode, canRecord());
  event.currentTarget.href = url.href;
}
$('casual').onclick = event => prepareCasual(event, 'rival');
$('solo').onclick = event => prepareCasual(event, 'practice');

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
    following = true;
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
    let readingSettlement = false;
    function translateMatch() {
      $('match-kind').textContent = matchLabel(terminal?.label === 'voidMatch' ? { ...match, result: 'void' } : match);
      const label = terminal?.forfeit ? t('forfeit') + ' · ' : '';
      $('match-state').textContent = label + t(terminal?.label ?? phaseName, {
        name: match.opponent || t('player'), seconds: remainingSeconds,
      });
      const cue = $('match-cue');
      cue.hidden = !tipsOn() || !match.botId || terminal?.label !== 'lost';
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
      rematch.hidden = !assigned && !rematchOffer && !rematchError;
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
      async lost(code) {
        let settled;
        try { settled = await api('status'); } catch { /* The return link remains available. */ }
        const recent = settled?.recent.find(row => row.matchId === match.id);
        if (recent) {
          const outcome = { win: 'won', loss: 'lost', draw: 'tie', void: 'void' }[recent.result];
          finish(outcome, outcome === 'void' ? 'voidMatch' : outcome, recent.reason === 'forfeit', settled);
        } else finish('lost-connection', code === 4001 ? 'replaced' : 'disconnected');
      },
    };
    function begin(next) {
      match = next;
      readingSettlement = false;
      terminal = resultRow = rematchOffer = rematchError = null;
      phaseName = 'waiting';
      delete game.dataset.terminal;
      game.querySelector('.command').hidden = false;
      resultPanel.hidden = true;
      $('match-state').hidden = false;
      translateMatch();
      haul.start(match.kind, { noticeSeen, botId: match.botId, opponent: match.opponent,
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
    following = entering = false;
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
