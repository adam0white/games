// The page. Plain canvas drawing on purpose: the look comes later, the netcode is the point of this build.
// It keeps three clocks apart: its own 20-a-second input ticks (predict.js), the server's ticks as they arrive
// in snapshots, and the screen's frames. Its own ant is drawn ahead of the server from prediction; every other
// ant is drawn 150 ms behind the server, between two snapshots, so it moves smoothly whatever the network does.
import * as C from '/crumbwar/shared/config.js';
import { getMode, RANKS, RANK_AT, rankOf, GRASS, inGrass } from '/crumbwar/shared/modes.js';
import * as P from '/crumbwar/shared/proto.js';
import { byteOf, angleOf } from '/crumbwar/shared/move.js';
import { Predictor } from '/crumbwar/shared/predict.js';
import { ROOM_FULL_CODE, UPDATE_CODE, budgetClose, mayReload, takeUpdateNotice } from '/crumbwar/shared/version.js';
import { tables } from '/crumbwar/words.js';
import { linkFor } from '/kit/room.js';
import { carryArena } from '../haul/carry.js';

const homeReady = import('/kit/home.js').catch(() => null);

await carryArena();

// Words in the player's language, from the shared kit (/kit/i18n.js, served by the games-static site on this origin).
// Until it loads, and where it is not served (wrangler dev), the page speaks English from its own table.
const fill = (s, vars) => vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;
const english = Object.assign((key, vars) => fill(tables.en[key] ?? key, vars), { plural: (n, one, other) => english(n === 1 ? one : other, { n }) });
let i18n = { t: english, lang: () => 'en', setLang: () => 'en', langs: ['en'] };
const t = (key, vars) => i18n.t(key, vars), plural = (n, one, other) => i18n.t.plural(n, one, other);
const number = (n, digits = 0) => n.toLocaleString(i18n.lang(), { minimumFractionDigits: digits, maximumFractionDigits: digits });

const $ = id => document.getElementById(id), canvas = $('view'), g = canvas.getContext('2d');
const COLORS = ['#e2574c', '#4c8fe2', '#5fbf6a', '#e8c84a'], TICK_MS = 1000 / C.TICK_HZ, DELAY = 3;
let mode = getMode(location.pathname.split('/')[2] || 'classic');
const modeKeys = { classic: 'Classic', feast: 'Feast', rush: 'Rush' };
let feast, rush;

// Build the three URLs' common home from the same rules the room uses.
const homeModes = [mode.name, ...Object.keys(modeKeys).filter(name => name !== mode.name)];
$('mode-grid').innerHTML = homeModes.map(name => {
  const key = modeKeys[name];
  return `<article class="mode-card" data-mode="${name}" aria-labelledby="name-${name}">
    <div class="scene" aria-hidden="true"><i class="terrain"></i><i class="ant lead"></i><i class="ant rival"></i><i class="crumb"></i></div>
    <div class="mode-copy">
      <h2 id="name-${name}" data-i18n="mode${key}"></h2>
      <p class="hook" data-i18n="hook${key}"></p>
      <p class="goal" data-i18n="goal${key}"></p>
      <p class="facts" id="facts-${name}"></p>
      <button type="button" class="mode-play" data-play="${name}"></button>
    </div>
  </article>`;
}).join('');
const plays = document.querySelectorAll('[data-play]');
const layouts = document.querySelectorAll('[data-home-choice]');
const homeOption = { values: ['cards', 'spotlight'], def: 'cards' };
let prefs;
const queryHome = new URLSearchParams(location.search).get('home');
const previewHome = homeOption.values.includes(queryHome) ? queryHome : null;
function showLayout(value) {
  $('card').dataset.home = value;
  for (const button of layouts) button.setAttribute('aria-pressed', String(button.dataset.homeChoice === value));
}
showLayout(previewHome ?? homeOption.def);
for (const button of layouts) button.disabled = true;
import('/kit/settings.js').then(({ settings }) => {
  prefs = settings('crumbwar', { home: homeOption }, {
    rec: { event(type, change) {
      // A screenshot URL can override the saved layout. Record what the person actually changed.
      const from = $('card').dataset.home;
      if (from !== change.to && record.noticed()) {
        mountNotice(true);
        try { rec.event(type, { ...change, from }); }
        finally { mountNotice(false); }
      }
    } },
  });
  showLayout(previewHome ?? prefs.get('home'));
}).catch(() => {}).finally(() => { for (const button of layouts) button.disabled = false; });

for (const button of layouts) button.addEventListener('click', () => {
  const value = button.dataset.homeChoice;
  if (prefs?.get('home') === value && $('card').dataset.home !== value) {
    prefs.track('home', value, $('card').dataset.home);
  }
  prefs?.set('home', value);
  showLayout(value);
  const url = new URL(location.href);
  // Always carry an explicit choice in the URL: blocked storage may keep it only in memory.
  {
    url.searchParams.set('home', value);
    history.replaceState(history.state, '', url);
    modeLinks();
  }
});

function selectMode(name) {
  mode = getMode(name);
  feast = name === 'feast';
  rush = name === 'rush';
  document.body.dataset.mode = name;
  for (const card of document.querySelectorAll('.mode-card')) card.dataset.selected = String(card.dataset.mode === name);
  for (const button of plays) button.id = button.dataset.play === name ? 'play' : '';
  $('mode-about').dataset.i18n = 'about' + modeKeys[name];
  $('mode-controls').dataset.i18nRich = feast ? 'controlsFeast' : 'controls';
  $('mode-meter').dataset.i18n = feast ? 'promotionBar' : 'healthBar';
  $('stamina-meter').hidden = feast;
  modeLinks();
}
function modeLinks() {
  for (const a of document.querySelectorAll('[data-mode-link]')) {
    const url = new URL(a.href);
    url.search = location.search;
    if (a.dataset.modeLink !== mode.name) url.searchParams.delete('room');
    a.href = url.href;
    if (a.dataset.modeLink === mode.name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}
selectMode(mode.name);
const agent = new URLSearchParams(location.search).get('labRunSource') === 'agent';
function markHomePlay() {
  if (agent || navigator.webdriver === true) return;
  const startedAt = Date.now();
  homeReady.then(kit => kit?.homePlay?.('crumbwar', startedAt)).catch(() => {});
}
let ws = null, me = null, pred = null, ants = new Map(), food = new Map(), scores = null, snap = null;
let offset = null, acc = 0, last = 0, retries = 0, bytesIn = 0, kbps = 0, rtt = 0, pingAt = new Map(), nonce = 0, lastTick = 0, session = null;
let waitingForRound = false, reconnectTimer = null;
let prevX = 0, prevY = 0, joined = false, feedUntil = 0, playing = false, avoid = '', avoided = 0;
const goalText = i => t('goals')[i ?? 0];
const GOAL_NEED = [3, 5, 1, 1];
const sizeOf = mass => Math.min(3.6, Math.sqrt(Math.max(10, mass ?? 10) / 10));
const input = { angle: 0, move: false, sprint: false, keys: new Set(), stick: null, mouse: false };

let paintedHome = null;
function resize() { paintedHome = null; const d = Math.min(2, devicePixelRatio || 1); canvas.width = innerWidth * d; canvas.height = innerHeight * d; }
addEventListener('resize', resize); resize();

// kind: '' for a plain line, 'event' for something on the field, 'good' for the player's own success. Each new line
// pops in (a CSS animation restarted by toggling the class), so a change is noticed without reading.
// feedLine is the message itself; the frame adds the "back in" line under it while the player waits to return.
let feedLine = '';
function say(text, ms = 2500, kind = '') {
  const e = $('feed'); e.textContent = feedLine = text; feedUntil = performance.now() + ms;
  e.className = ''; void e.offsetWidth; e.className = 'pop' + (kind ? ' ' + kind : '');
}
// Rings and bursts stay on the ant. Gains belong next to the player's score.
const fx = [];
function effect(kind, o) { fx.push({ kind, t0: performance.now(), dur: 700, ...o }); if (fx.length > 30) fx.shift(); }
let gainAt = -Infinity, gainCount = 0;
function points(n) {
  const now = performance.now();
  gainCount = now - gainAt < 300 ? gainCount + n : n;
  gainAt = now;
  $('gain').textContent = '+' + gainCount;
}
let peakRank = 0, hillPulse = -1e9, hudBottom = 0, selfTop = 1e9, lastFeature = null, lastLeft = -1;
// Names, colonies and ranks arrive as indexes into the shared lists (config.js, modes.js); the words come from the table.
const nameOf = (a, b) => a === 255 ? t('nestGuards') : `${t('namesA')[a] ?? C.NAMES_A[a]} ${t('namesB')[b] ?? C.NAMES_B[b]}`;
const colonyOf = i => t('colonies')[i] ?? C.COLONY_NAMES[i];
const rankName = i => t('ranks')[i] ?? RANKS[i];

// The card's text, the page title, the status line and the recording notice, drawn again after a language switch.
// *x* in a table value is drawn bold.
let status = null;
function setStatus(key, vars) { status = key ? [key, vars] : null; $('status').textContent = key ? t(key, vars) : ''; $('without-live').hidden = key !== 'blocked'; }
let updateStore;
try { updateStore = sessionStorage; } catch {}
if (takeUpdateNotice(updateStore)) setStatus('updated');
function redraw() {
  const modeName = t('mode' + modeKeys[mode.name]);
  document.title = t('heading', { mode: modeName });
  $('home-help').textContent = t('howTo', { mode: modeName });
  for (const e of document.querySelectorAll('[data-i18n]')) e.textContent = t(e.dataset.i18n);
  for (const e of document.querySelectorAll('[data-i18n-aria]')) e.setAttribute('aria-label', t(e.dataset.i18nAria));
  for (const e of document.querySelectorAll('[data-i18n-rich]')) e.replaceChildren(...t(e.dataset.i18nRich).split('*').map((part, i) => {
    if (!(i % 2)) return part;
    const b = document.createElement('b'); b.textContent = part; return b;
  }));
  for (const button of plays) {
    const rules = getMode(button.dataset.play);
    $('facts-' + rules.name).textContent = t('homeFacts', { minutes: rules.roundSeconds / 60, ants: rules.minAnts });
    button.textContent = t('playMode', { mode: t('mode' + modeKeys[rules.name]) });
  }
  if (status) $('status').textContent = t(...status);
  $('notes-button')?.setAttribute('aria-label', t('notes'));
  if (scores) hud();
  else showRank();
}
function switchLanguage() {
  i18n.setLang(i18n.langs.find(l => l !== i18n.lang()));
  // Keep a ?lang= on the address in step with the choice, so a reload does not undo it.
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) { url.searchParams.set('lang', i18n.lang()); history.replaceState(history.state, '', url); }
  modeLinks(); redraw();
}
$('language').addEventListener('click', switchLanguage);
$('notes-script')?.addEventListener('load', () => $('notes-button')?.setAttribute('aria-label', t('notes')));
redraw();
const wordsReady = import('/kit/i18n.js')
  .then(({ words }) => { i18n = words(tables); $('language').hidden = i18n.langs.length < 2; })
  .catch(() => {})
  .then(redraw);

function disablePlay(disabled) {
  for (const button of plays) button.disabled = disabled;
}

function connect() {
  disablePlay(true); setStatus('finding');
  const u = new URL('/crumbwar/play', location.href); u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  u.searchParams.set('mode', mode.name);
  u.searchParams.set('v', C.PROTO); // the Worker tells a page of another version to reload (UPDATE_CODE)
  if (avoid) u.searchParams.set('avoid', avoid);
  if (session) { u.searchParams.set('room', session.room); u.searchParams.set('resume', session.token); }
  else {
    const invitedRoom = new URLSearchParams(location.search).get('room');
    if (invitedRoom && invitedRoom !== avoid) u.searchParams.set('room', invitedRoom);
  }
  const s = ws = new WebSocket(u); s.binaryType = 'arraybuffer';
  heard = performance.now();
  let opened = false;
  s.onopen = () => { opened = true; };
  s.onmessage = e => { if (s === ws) { heard = performance.now(); bytesIn += e.data.byteLength; receive(new P.Reader(e.data)); } };
  s.onclose = e => {
    if (s !== ws) return;
    ws = null; playing = false;
    releaseInput();
    if (e.code === UPDATE_CODE) return updated();
    const budget = budgetClose(e.code, e.reason);
    if (!budget && ![4001, 4003, ROOM_FULL_CODE, C.REPEATED_LAG_CODE].includes(e.code) && me && retries < 4) { say(t('reconnecting'), 60000); reconnectTimer = setTimeout(connect, 400 * 2 ** retries++); return; }
    const neverOpened = !opened && !me;
    record.end(e.code === 4003 ? 'idle' : 'lost-connection');
    leaveSeat(); disablePlay(false);
    if (budget) setStatus(budget === 'budget-month' ? 'budgetMonth' : 'budgetDay');
    else if (e.code === ROOM_FULL_CODE) {
      // Drop the invite so the next Play press finds an open room instead of the same full one.
      const url = new URL(location.href);
      if (url.searchParams.has('room')) { url.searchParams.delete('room'); history.replaceState(history.state, '', url); }
      setStatus('roomFull');
    }
    else if (e.code === 4003) setStatus('away'); else if (e.code === 1006 || !e.code) setStatus(neverOpened ? 'blocked' : 'unreachable'); else setStatus('disconnected', { code: e.code });
  };
}

function leaveSeat() {
  clearTimeout(reconnectTimer); waitingForRound = false; retries = 0;
  me = null; session = null; pred = null; snap = null; scores = null;
  ants.clear(); food.clear(); fx.length = 0;
  $('hud').hidden = true; $('card').hidden = false;
  document.body.classList.remove('break', 'frenzy');
}

// The server runs another version of the game than this page. Reload once to fetch the page it serves. A second
// ask within a minute means the reload did not help (a cache, or two versions served at once): say so and stop.
function updated() {
  ws = null; playing = false; record.end('lost-connection');
  leaveSeat();
  if (mayReload(updateStore, Date.now())) { disablePlay(true); setStatus('reloading'); location.reload(); return; }
  disablePlay(false); setStatus('updatedReload');
}

// A socket can go quiet without closing (a dead network path, or a close that never completes). The server
// sends at least ten messages a second, so five silent seconds means the socket is gone: end it and reconnect.
let heard = 0;
setInterval(() => { const s = ws; if (s && performance.now() - heard > 5000) { const end = s.onclose; try { s.close(); } catch {} end({ code: 0 }); } }, 1000);

function receive(r) {
  const type = r.u8();
  if (type === P.WELCOME) {
    const hello = P.readWelcome(r);
    // The Worker already checked that this page is its version, so a room of another protocol is old code still
    // running after a deploy (from before rooms refused such joins). Leave it and ask for another room, twice at most.
    if (hello.proto !== C.PROTO || (hello.mode ?? 0) !== mode.id) {
      const s = ws; ws = null; try { s.close(); } catch {}
      if (avoided++ < 2) { avoid = hello.room; session = null; connect(); } else updated();
      return;
    }
    const newSeat = hello.token !== me?.token;
    if (newSeat || !hello.inBreak) waitingForRound = false;
    if (newSeat) peakRank = 0;
    if (!hello.inBreak && (newSeat || me?.inBreak)) markHomePlay();
    me = hello; session = { room: me.room, token: me.token }; avoided = 0; lastTick = 0; pingAt.clear();
    const invite = $('room-invite');
    invite.href = linkFor(me.room);
    invite.textContent = t('inviteFriend');
    pred = new Predictor(mode.name); ants = new Map(); food = new Map(); offset = null; acc = 0; retries = 0; playing = true; snap = null; joined = true;
    record.joined(); // finish any old record while its scoreboard counts are available
    scores = null; lastLeft = -1; lastFeature = null; gainAt = -Infinity; fx.length = 0; hillPulse = -1e9;
    rtt = 0; kbps = 0; bytesIn = 0; hudBottom = 0; selfTop = 1e9;
    for (const id of ['gain', 'carrying', 'summary', 'clock', 'top', 'goal', 'rank', 'net', 'colonies']) $(id).replaceChildren();
    $('result').hidden = $('summary').hidden = true; $('goal').hidden = true; $('self').hidden = true;
    $('clock').classList.remove('tick', 'final'); document.body.classList.remove('frenzy'); document.body.classList.toggle('break', me.inBreak);
    $('card').hidden = true; $('hud').hidden = false; say(feast ? t('feastWelcome') : t('welcome', { name: nameOf(me.nameA, me.nameB), colony: colonyOf(me.colony) }), 3500);
  } else if (type === P.SNAP && pred) {
    const s = P.readSnap(r, ants, food, C.POS_Q, C.OWN_Q), now = performance.now();
    if (snap && s.alive && snap.alive && !me.inBreak) {
      const gain = s.score - snap.score;
      if (gain > 0) points(gain);
      if (rush && gain > 0 && !snap.carry === !s.carry && Math.hypot(s.x - 1600, s.y - 1600) < mode.hillRadius) hillPulse = now;
    }
    if (rush && snap && s.goal !== snap.goal && s.score - snap.score >= 5) { say(t('goalDone', { n: s.score - snap.score, goal: goalText(s.goal) }), 3000, 'good'); effect('ring', { r1: 120, color: '#ffd549', dur: 800 }); }
    else if (rush && snap && s.goal !== snap.goal && s.score >= snap.score) say(t('newGoal', { goal: goalText(s.goal) }), 2500, 'event');
    if (rush && snap && s.boostLeft && !snap.boostLeft) say(t('speedOn'), 1800, 'good');
    if (rush && snap && s.shieldLeft && !snap.shieldLeft) say(t('shieldOn'), 1800, 'good');
    // A promotion is announced once per climb: shrinking back under a threshold and growing over it again is not news.
    if (feast && snap && !snap.alive && s.alive) {
      // Catch-up depends on the living room at the instant of respawn.
      peakRank = s.rank;
      say(t('returned', { rank: rankName(s.rank), size: s.score }), 2500);
    } else if (feast && snap && s.rank > peakRank && s.alive) { say(t(s.rank === 5 ? 'promotedQueen' : 'promoted', { rank: rankName(s.rank) }), 3000, 'good'); effect('ring', { r1: 190, color: '#a6e38b', dur: 1000, width: 7 }); effect('ring', { r1: 120, color: '#fff', dur: 700, width: 3 }); }
    if (feast && s.alive) peakRank = Math.max(peakRank, s.rank ?? 0);
    if (!feast && (!snap || s.carry !== snap.carry)) $('carrying').textContent = s.carry ? t('carrying') : '';
    const updateResult = scores?.inBreak && me.inBreak && snap?.score !== s.score;
    record.snap(s, snap); const restart = pred.onSnap(s); snap = s; lastTick = s.tick;
    showRank();
    if (updateResult) hud();
    if (joined) $('self').hidden = false;
    if (joined || s.frozen || restart) { prevX = pred.me.x; prevY = pred.me.y; joined = false; } // A new spawn has no previous position to blend from.
    // Where server time is, in this page's clock. The fastest arrivals are the truest, so lean toward them.
    const est = s.tick * TICK_MS - now;
    offset = offset === null ? est : est > offset ? est : offset * 0.98 + est * 0.02;
    for (const a of ants.values()) {
      if (a.fresh) { a.buf = []; a.fresh = false; }
      a.buf.push(s.tick, a.x, a.y, a.heading); if (a.buf.length > 16) a.buf.splice(0, 4);
    }
  } else if (type === P.SCORES) { scores = P.readScores(r); me.inBreak = scores.inBreak; hud(); }
  else if (type === P.EVENT) {
    const kind = r.u8(), a = r.u8(), b = r.u8(), c = r.u8();
    if (kind === 1) { say(t(feast ? 'youAte' : 'youBit', { name: nameOf(a, b) }), 2000, 'good'); effect('burst', { color: feast ? '#78e9ed' : '#fff', dur: 550 }); effect('ring', { r1: 70, color: feast ? '#78e9ed' : '#fff', dur: 450 }); record.kill(); }
    else if (kind === 4) {
      say(t(feast ? 'eatenBy' : 'bittenBy', { name: nameOf(a, b) }), 3000);
      record.death();
    }
    else if (kind === 2) { releaseInput(); me.inBreak = true; document.body.classList.add('break'); say(''); record.end('round', feast ? a === me?.id ? 1 : 0 : a === me?.colony ? 1 : 0); }
    else if (kind === 3 && me) {
      if (me.inBreak) markHomePlay();
      $('result').hidden = $('summary').hidden = true; me.inBreak = false; document.body.classList.remove('break'); say(t('newRound'), 2500, 'event'); peakRank = 0; record.round(); waitingForRound = false;
    }
  } else if (type === P.PONG) { const n = r.u16(), at = pingAt.get(n); if (at) { rtt = rtt ? rtt * 0.7 + (performance.now() - at) * 0.3 : performance.now() - at; pingAt.delete(n); record.rtt(performance.now() - at); } }
}

function showRank() {
  if (!snap) return;
  const title = feast ? rankName(snap.rank ?? rankOf(snap.mass)) : null;
  const standing = scores?.rank && snap.score > (feast ? 10 : 0);
  const key = feast ? standing ? 'rankFeast' : 'sizeFeast' : standing ? 'rankLine' : 'firstPoint';
  const line = t(key, { rank: scores?.rank, ants: scores?.ants, title, score: snap.score, size: feast ? snap.score : snap.tier + 1 });
  const el = $('rank');
  if (el.textContent !== line) el.textContent = line;
}

function hud() {
  const s = scores;
  $('colonies').hidden = feast;
  $('colonies').replaceChildren(...s.colony.map((v, i) => { const e = document.createElement('span'); e.textContent = colonyOf(i) + ' ' + v; e.style.background = COLORS[i]; if (me && i === me.colony) e.className = 'mine'; return e; }));
  $('clock').textContent = t(s.inBreak ? 'nextRound' : 'clock', { mode: t('clock' + modeKeys[mode.name]), time: `${s.left / 60 | 0}:${String(s.left % 60).padStart(2, '0')}` });
  $('top').replaceChildren(...s.top.map(p => { const e = document.createElement('li'); e.textContent = `${p.bot ? t('topBot', { name: nameOf(p.nameA, p.nameB) }) : nameOf(p.nameA, p.nameB)}  ${p.score}`; e.style.color = feast ? '#a6e38b' : COLORS[p.colony]; if (p.you) e.className = 'you'; return e; }));
  showRank();
  document.body.classList.toggle('frenzy', rush && !s.inBreak && s.left <= 20);
  $('goal').hidden = !rush || s.inBreak;
  if (rush && snap) $('goal').textContent = t('goalLine', { goal: goalText(snap.goal), got: Math.min(GOAL_NEED[snap.goal ?? 0], snap.goal === 1 ? Math.floor((snap.goalProgress ?? 0) / C.TICK_HZ) : snap.goalProgress ?? 0), need: GOAL_NEED[snap.goal ?? 0] }) + (snap.boostLeft ? ' · ' + t('goalSpeed') : '') + (snap.shieldLeft ? ' · ' + t('goalShield') : '');
  if (rush && !s.inBreak && s.left <= 20) $('clock').textContent = t('frenzy', { clock: $('clock').textContent });
  // Timed moments, read from the round clock the page already has: announce them once, as they happen.
  if (s.left !== lastLeft && lastLeft >= 0 && !s.inBreak && snap) {
    const age = mode.roundSeconds - s.left;
    if (rush && s.left === 20) say(t('frenzyStart'), 3000, 'event');
    else if (rush && s.feature?.kind === 2 && (!lastFeature || lastFeature.kind !== 2 || lastFeature.x !== s.feature.x)) say(t('golden'), 2500, 'event');
    else if (rush && age > 2 && age % 12 === 0) say(t('seeds'), 2000, 'event');
    else if (feast && s.feature?.kind === 3 && lastFeature?.kind !== 3) say(t('cake'), 2500, 'event');
    else if (feast && s.feature && lastFeature && s.feature.x !== lastFeature.x) say(t('freshCrumbs'), 1600, 'event');
  }
  const final = !s.inBreak && s.left <= 10 && s.left > 0;
  const clock = $('clock'); clock.classList.toggle('final', final);
  if (final && s.left !== lastLeft) { clock.classList.remove('tick'); void clock.offsetWidth; clock.classList.add('tick'); }
  lastLeft = s.left; lastFeature = s.feature ?? null;
  $('net').hidden = !agent;
  hudBottom = Math.max(...['top', 'net', 'goal', 'clock'].map(id => { const e = $(id); return e.hidden || !e.textContent ? 0 : e.getBoundingClientRect().bottom; }));
  selfTop = $('self').getBoundingClientRect().top || 1e9;
  $('result').hidden = $('summary').hidden = !s.inBreak || waitingForRound;
  document.body.classList.toggle('break', s.inBreak);
  $('summary').className = 'results';
  if (s.inBreak && !waitingForRound) {
    const placing = t('antPlace', { rank: s.rank, ants: s.ants });
    if (feast) {
      const w = s.winner, win = w ? (w.you ? t('biggestYou', { score: w.score }) : t('biggest', { name: w.bot ? t('topBot', { name: nameOf(w.nameA, w.nameB) }) : nameOf(w.nameA, w.nameB), score: w.score })) : t('roundOver');
      $('summary').textContent = `${win}\n${placing}\n${t('bestRank', { rank: rankName(s.bestRank ?? snap?.bestRank ?? 0) })}\n${plural(s.kills ?? 0, 'ateOne', 'ateOther')} · ${plural(s.deaths ?? 0, 'eatenOne', 'eatenOther')}`;
    } else {
      const order = s.colony.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]);
      // A tied lead has no single winner (F9): name the tie, not the first colony in slot order.
      const tie = order[0][0] === order[1][0];
      const win = tie ? t(rush ? 'rushTie' : 'roundTie', { a: order[0][0] })
        : t(rush ? 'rushWin' : 'roundWin', { colony: colonyOf(order[0][1]), a: order[0][0], b: order[1][0] });
      const team = t('colonyPlace', { colony: colonyOf(me.colony), place: 1 + s.colony.filter(v => v > s.colony[me.colony]).length });
      const lines = [win, team, placing];
      if (rush) {
        if (snap) lines.push(t('rushYou', { points: snap.score, delivered: s.delivered, kills: s.kills, deaths: s.deaths }));
        const award = (label, a) => a && (a.count ? t('award', { label: t(label), who: a.you ? t('you') : nameOf(a.nameA, a.nameB), n: a.count }) : t('awardNobody', { label: t(label) }));
        lines.push(award('awardDeliveries', s.awards?.[0]), award('awardBiter', s.awards?.[1]));
      }
      $('summary').textContent = lines.filter(Boolean).join('\n');
    }
  }
  $('net').textContent = t(s.people === 1 ? 'netOne' : 'netOther', { n: s.people, bots: s.bots, ms: Math.round(rtt), kbps: number(kbps, 1) }) + (agent ? ' · agent' : '');
}
setInterval(() => {
  kbps = bytesIn / 2000; bytesIn = 0;
  if (ws?.readyState === 1 && playing) { nonce = nonce + 1 & 0xffff; pingAt.set(nonce, performance.now()); ws.send(P.writePing(nonce, lastTick)); if (pingAt.size > 8) pingAt.clear(); }
}, 2000);

// Input. Touch: a stick that starts wherever the finger lands. Mouse: the ant walks toward the pointer.
const maySteer = () => playing && me && !me.inBreak;
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
// With no key held, steering returns to what the mouse or stick says now, including a resting mouse (F11).
function readKeys() {
  let x = 0, y = 0; for (const k of input.keys) if (KEYS[k]) { x += KEYS[k][0]; y += KEYS[k][1]; }
  const rest = input.stick ? { move: Math.hypot(input.stick.cx - input.stick.x, input.stick.cy - input.stick.y) > 10,
    angle: byteOf(Math.atan2(input.stick.cy - input.stick.y, input.stick.cx - input.stick.x)) } : input.pointer || { move: false };
  if (x || y) { input.angle = byteOf(Math.atan2(y, x)); input.move = true; }
  else { input.move = rest.move; if (rest.move) input.angle = rest.angle; }
}
addEventListener('keydown', e => { if (!maySteer()) return; if (e.code === 'Space') { input.sprint = true; e.preventDefault(); } else if (KEYS[e.code]) { input.keys.add(e.code); readKeys(); e.preventDefault(); } });
addEventListener('keyup', e => { if (e.code === 'Space') input.sprint = false; else if (KEYS[e.code]) { input.keys.delete(e.code); readKeys(); } });
canvas.addEventListener('pointerdown', e => {
  if (!maySteer()) return;
  if (e.pointerType === 'mouse') { input.sprint = true; return; }
  if (!input.stick) { input.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY }; canvas.setPointerCapture(e.pointerId); }
});
canvas.addEventListener('pointermove', e => {
  if (!maySteer()) return;
  if (e.pointerType === 'mouse') {
    const dx = e.clientX - innerWidth / 2, dy = e.clientY - innerHeight / 2;
    input.pointer = { move: Math.hypot(dx, dy) > 28, angle: byteOf(Math.atan2(dy, dx)) };
    input.move = input.pointer.move; if (input.move) input.angle = input.pointer.angle;
  } else if (input.stick?.id === e.pointerId) {
    const s = input.stick; s.cx = e.clientX; s.cy = e.clientY;
    const dx = s.cx - s.x, dy = s.cy - s.y;
    input.move = Math.hypot(dx, dy) > 10; if (input.move) input.angle = byteOf(Math.atan2(dy, dx));
  }
});
const lift = e => { if (e.pointerType === 'mouse') input.sprint = false; else if (input.stick?.id === e.pointerId) { input.stick = null; input.move = false; } };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('contextmenu', e => e.preventDefault());
const sprint = $('sprint');
sprint.addEventListener('pointerdown', e => { if (!maySteer()) return; input.sprint = true; sprint.classList.add('on'); sprint.setPointerCapture(e.pointerId); });
for (const t of ['pointerup', 'pointercancel']) sprint.addEventListener(t, () => { input.sprint = false; sprint.classList.remove('on'); });
function releaseInput() {
  input.keys.clear(); input.sprint = false; input.move = false; input.pointer = false; input.stick = null;
  sprint.classList.remove('on');
  if (playing && ws?.readyState === 1) {
    const out = pred.input(input.angle, false, false);
    if (out) ws.send(out);
  }
}
addEventListener('blur', releaseInput);
for (const button of plays) button.addEventListener('click', () => {
  if (button.disabled || ws) return;
  record.armed = record.noticed();
  record.home = $('card').dataset.home;
  const name = button.dataset.play;
  if (name !== mode.name) {
    const link = document.querySelector(`[data-mode-link="${name}"]`);
    history.replaceState(history.state, '', new URL(link.href));
    selectMode(name);
    avoid = ''; avoided = 0;
    redraw();
  }
  button.after($('status'), $('without-live'));
  connect();
});

$('room-invite').addEventListener('click', async event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const invite = $('room-invite'), url = invite.href;
  try {
    await navigator.clipboard.writeText(url);
    invite.textContent = t('inviteCopied');
    setTimeout(() => { invite.textContent = t('inviteFriend'); }, 2500);
  } catch {
    try { await navigator.share({ url, text: t('inviteFriend') }); }
    catch (error) { if (error?.name !== 'AbortError') window.prompt(t('copyInvite'), url); }
  }
});

$('again').addEventListener('click', () => {
  if (!playing || !me?.inBreak) return;
  waitingForRound = true;
  $('result').hidden = $('summary').hidden = true;
});
$('choose').addEventListener('click', () => {
  if (!me?.inBreak) return;
  const socket = ws;
  playing = false; ws = null;
  record.end('left'); leaveSeat();
  if (socket) socket.close(1000);
  disablePlay(false); setStatus(null);
});

// A first-time player who does not touch for 3 s in play sees a see-through stick with a finger using it. The shared kit
// serves it on this origin (/kit/hint.js, from the games-static site, not this Worker). Where it is not served (wrangler
// dev, or before the site has it) the import fails and the page plays on without it. reach 38: the ring drawn above.
import('/kit/hint.js')
  .then(async ({ hint }) => { await wordsReady; hint(canvas, {
    kind: 'stick',
    label: t('hintDrag'),
    key: 'crumbwar:hint',
    reach: 38,
    when: () => matchMedia('(pointer: coarse)').matches && playing && !me?.inBreak && $('card').hidden,
  });
  // The still label (shown when motion is reduced) follows a language switch like the card's text.
  document.querySelector('.kit-hint .label')?.setAttribute('data-i18n', 'hintDrag');
  })
  .catch(() => {});

// Play recording for the game lab, through the shared kit (/kit/lab.js, served by the games-static site on this
// origin; not served under wrangler dev, where the import fails and nothing is recorded). One record per round or
// per visit, whichever ends first. A record holds numbers only: no room, no ant name, no free text.
// A record starts only if the notice was on the card when Play was pressed.
let rec = null;
// The kit checks whether the parent is connected when notice() runs. A notice
// built detached stays readable on the home without starting its input buffer.
function mountNotice(capture) {
  const box = $('lab'), previous = box.querySelector('.lab-notice');
  const p = rec.notice(capture ? box : document.createElement('div'));
  if (!p) return;
  const text = document.createElement('span'), link = p.querySelector('a');
  text.dataset.i18n = 'notice';
  text.textContent = t('notice');
  if (link) { link.dataset.i18n = 'privacy'; link.textContent = t('privacy'); }
  p.replaceChildren(text, ' ', ...(link ? [link] : []));
  if (previous) previous.replaceWith(p);
  else if (!capture) box.append(p);
}
import('/kit/lab.js')
  .then(({ lab }) => {
    rec = lab('crumbwar');
    mountNotice(false);
    const toggle = rec.toggle($('lab'));
    if (toggle?.lastChild?.nodeType === 3) { const text = document.createElement('span'); text.dataset.i18n = 'recordPlay'; toggle.lastChild.replaceWith(text); }
    redraw();
  })
  .catch(() => {});
const median = v => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b), h = s.length >> 1; return Math.round(s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2); };
const record = {
  armed: false, home: null, run: null,
  noticed() {
    const card = $('card'), notice = $('lab').querySelector('.lab-notice');
    if (!rec || document.visibilityState === 'hidden' || card.hidden || !notice) return false;
    const n = notice.getBoundingClientRect(), c = card.getBoundingClientRect();
    return n.height > 0 && n.top >= Math.max(0, c.top) && n.bottom <= Math.min(innerHeight, c.bottom);
  },
  begin(fresh) {
    if (!rec || !this.armed || !me || me.inBreak || document.visibilityState === 'hidden') return;
    mountNotice(true);
    this.run = { at: performance.now(), token: me.token, score: 0, food: 0, trips: 0, kills: 0, deaths: 0, tier: 0, rtts: [], reconnects: 0 };
    rec.start({ ...prefs?.snapshot(), home: this.home, mode: mode.id, colony: me.colony, roundStart: fresh ? 1 : 0, again: fresh && waitingForRound ? 1 : 0 });
  },
  joined() {
    // A resume (same token) carries on the open record and counts a reconnect; a new ant starts a new record.
    if (this.run && this.run.token === me.token) {
      this.run.reconnects++;
      if (me.inBreak) this.end('round');
      return;
    }
    if (this.run) this.end('lost-connection');
    this.begin(false);
  },
  round() { this.end('round'); this.begin(true); },
  snap(s, before) {
    const r = this.run; if (!r) return;
    if (before && before.carry && !s.carry && s.alive && s.score >= before.score + C.FOOD_VALUE[before.carry]) { r.food += C.FOOD_VALUE[before.carry]; r.trips++; }
    const tier = feast ? s.rank ?? 0 : s.tier;
    if (tier > r.tier) { r.tier = tier; rec.event('tier', { tier: tier + 1 }); }
    r.score = s.score;
  },
  kill() { if (this.run) this.run.kills++; },
  death() { if (!this.run) return; this.run.deaths++; rec.event('death', { tier: (feast ? snap?.rank ?? 0 : snap?.tier ?? 0) + 1 }); },
  rtt(ms) { const r = this.run; if (r && r.rtts.length < 2000) r.rtts.push(ms); },
  end(outcome, won) {
    const r = this.run; if (!r) return; this.run = null;
    const summary = { seconds: Math.round((performance.now() - r.at) / 1000), score: r.score, food: r.food, trips: r.trips, kills: r.kills, deaths: r.deaths,
      tier: r.tier + 1, people: scores?.people ?? 0, ants: scores?.ants ?? 0, rttMedianMs: median(r.rtts), reconnects: r.reconnects };
    if (won !== undefined) summary.won = won;
    rec.end(outcome, summary);
    mountNotice(false);
  },
};
// A record ended as the page unloads (a closed tab, a navigation) did not arrive in a headless Chromium test; the
// cause is not confirmed (the kit compresses before it sends). A phone that switches app hides the page but keeps it running, so the record is ended
// there, when the send still completes; coming back to a game still in play starts a new record.
addEventListener('pagehide', () => { releaseInput(); record.end('left'); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { releaseInput(); record.end('left'); }
  else if (playing && me && !record.run) record.begin(false);
});

function ant(x, y, heading, color, size, carry, alpha) {
  g.save(); g.translate(x, y); g.rotate(heading); g.globalAlpha = alpha; g.scale(size, size);
  g.strokeStyle = '#1b1410'; g.lineWidth = 1.6; g.beginPath();
  for (const lx of [-4, 1, 6]) { g.moveTo(lx, -4); g.lineTo(lx - 2, -11); g.moveTo(lx, 4); g.lineTo(lx - 2, 11); }
  g.stroke();
  g.fillStyle = color;
  g.beginPath(); g.ellipse(-8, 0, 7, 5, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(1, 0, 4, 3.4, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(8, 0, 4.4, 4, 0, 0, 7); g.fill();
  if (carry) { g.fillStyle = carry === 2 ? rush ? '#ffd549' : '#fff' : '#ecd9a4'; const s = carry === 2 ? 9 : 5; g.fillRect(12, -s / 2, s, s); }
  g.restore();
}

// The home shows a still view of the field. No room is joined until a player picks Play.
function drawHomeField() {
  const w = canvas.width, h = canvas.height;
  const scale = Math.max(w, h) / 1000;
  // The featured card sits to the left on desktop. On phones the field shows above it.
  const x = w * .76 / scale, y = h * (innerWidth <= 740 ? .055 : .45) / scale;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.fillStyle = '#5a4736';
  g.fillRect(0, 0, w / scale, h / scale);
  g.fillStyle = '#0000001c';
  for (let row = 0; row < h / scale; row += 52) {
    for (let col = (row / 52 % 2) * 26; col < w / scale; col += 52) g.fillRect(col, row, 3, 3);
  }
  g.save();
  g.translate(x, y);
  g.fillStyle = feast ? '#467049' : rush ? '#ffb06d18' : COLORS[0] + '33';
  g.beginPath();
  g.arc(0, 0, feast ? GRASS[0][2] : rush ? mode.hillRadius : C.NEST_R, 0, 2 * Math.PI);
  g.fill();
  if (rush || feast) {
    g.strokeStyle = feast ? '#b3e2a8' : '#ffb06d';
    g.lineWidth = 2;
    if (rush) g.setLineDash([18, 10]);
    g.stroke();
    g.setLineDash([]);
  } else {
    g.fillStyle = COLORS[0] + '88';
    g.beginPath(); g.arc(0, 0, C.DROP_R, 0, 2 * Math.PI); g.fill();
  }
  g.fillStyle = '#ecd9a4';
  for (const [dx, dy] of [[-140, -100], [-158, -94], [-122, -115], [155, 94], [169, 115], [152, 120]]) g.fillRect(dx, dy, 6, 6);
  ant(-108, -68, .55, feast ? '#a6e38b' : COLORS[0], feast ? 1.6 : 1, !feast && !rush, 1);
  ant(-49, -36, .4, feast ? '#d9a97a' : COLORS[0], 1, 0, 1);
  ant(63, 49, -2.4, feast ? '#d9a97a' : COLORS[1], 1, 0, 1);
  g.restore();
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(250, now - last); last = now;
  if (playing && pred && ws?.readyState === 1) {
    acc += dt;
    while (acc >= TICK_MS) {
      acc -= TICK_MS; prevX = pred.me.x; prevY = pred.me.y;
      const out = pred.step(input.angle, input.move, input.sprint);
      if (out) ws.send(out);
      pred.ex *= 0.8; pred.ey *= 0.8; // a correction fades over a few ticks, not in one jump
    }
  }
  const W = canvas.width, H = canvas.height;
  if (!$('card').hidden) {
    if (paintedHome !== mode.name) { drawHomeField(); paintedHome = mode.name; }
    return;
  }
  paintedHome = null;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#4a3a2c'; g.fillRect(0, 0, W, H);
  if (!me || !pred || !snap || (me.inBreak && !waitingForRound)) return;
  // The same world on every screen: the longer side shows 1100 units, so no screen shape sees farther than VIEW.
  const k = acc / TICK_MS, mx = prevX + (pred.me.x - prevX) * k + pred.ex, my = prevY + (pred.me.y - prevY) * k + pred.ey, zoom = Math.max(W, H) / 1100;
  // One CSS pixel in world units: text drawn in the world uses it so it keeps its screen size at every zoom.
  const px = Math.min(2, devicePixelRatio || 1) / zoom;
  g.setTransform(zoom, 0, 0, zoom, W / 2 - mx * zoom, H / 2 - my * zoom);
  g.fillStyle = '#5a4736'; g.fillRect(0, 0, C.WORLD, C.WORLD);
  g.fillStyle = '#0000001c';
  const x0 = Math.max(0, Math.floor((mx - 620) / 80) * 80), y0 = Math.max(0, Math.floor((my - 620) / 80) * 80);
  for (let x = x0; x < Math.min(C.WORLD, mx + 620); x += 80) for (let y = y0; y < Math.min(C.WORLD, my + 620); y += 80) g.fillRect(x + (y / 80 % 2) * 40, y, 3, 3);
  if (!feast) C.NESTS.forEach(([x, y], i) => {
    g.fillStyle = COLORS[i] + '33'; g.beginPath(); g.arc(x, y, C.NEST_R, 0, 7); g.fill();
    g.fillStyle = COLORS[i] + '88'; g.beginPath(); g.arc(x, y, C.DROP_R, 0, 7); g.fill();
  });
  if (rush) {
    g.fillStyle = scores && !scores.inBreak && scores.left <= 20 ? '#ffae4933' : '#ffb06d18';
    const pulse = 1 + 0.5 * Math.max(0, 1 - ((now - hillPulse) / 600));
    g.strokeStyle = '#ffb06d'; g.lineWidth = 3 * pulse; g.setLineDash([18, 10]); g.beginPath(); g.arc(1600, 1600, 140, 0, 7); g.fill(); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#ffdbb5'; g.font = `bold ${13 * px}px system-ui`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 3 * px; g.strokeStyle = '#000a';
    if (!feedLine) {
      const hill = t('hill'), half = g.measureText(hill).width / 2;
      if (Math.abs(1600 - mx) + half < W / (2 * zoom)) {
        g.strokeText(hill, 1600, 1460 - 8 * px); g.fillText(hill, 1600, 1460 - 8 * px);
      }
    }
  }
  if (feast) for (const [x, y, r] of GRASS) {
    g.fillStyle = '#467049'; g.strokeStyle = '#b3e2a8'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.strokeStyle = '#a6e38b44';
    for (let off = -r; off < r; off += 16) { g.beginPath(); g.moveTo(x + off, y - r); g.lineTo(x + off + r, y + r); g.stroke(); }
    g.restore(); g.fillStyle = '#fff'; g.font = `bold ${15 * px}px system-ui`; g.textAlign = 'center'; g.fillText(t('safe'), x, y + 5 * px);
  }
  for (const f of food.values()) {
    if (rush && f.kind >= 3) {
      const shield = f.kind === 4, r = Math.max(12, 9 * px); g.fillStyle = shield ? '#a9e4ff' : '#c0f08a'; g.beginPath(); g.arc(f.x, f.y, r, 0, 7); g.fill();
      g.fillStyle = '#18211a'; g.font = `bold ${13 * px}px system-ui`; g.textAlign = 'center'; g.fillText(shield ? '◇' : '↑', f.x, f.y + 4.5 * px); continue;
    }
    if (rush && f.kind === 2) {
      const r = Math.max(13, 11 * px) * (1 + 0.12 * Math.sin(now / 160));
      g.fillStyle = '#ffd5493a'; g.beginPath(); g.arc(f.x, f.y, r * 2, 0, 7); g.fill();
      g.fillStyle = '#ffd549'; g.strokeStyle = '#fff7ce'; g.lineWidth = 2; g.beginPath(); g.moveTo(f.x, f.y - r); g.lineTo(f.x + r * 0.92, f.y); g.lineTo(f.x, f.y + r); g.lineTo(f.x - r * 0.92, f.y); g.closePath(); g.fill(); g.stroke();
      g.font = `bold ${12 * px}px system-ui`; g.textAlign = 'center'; g.fillStyle = '#402c00'; g.fillText('5', f.x, f.y + 4 * px); continue;
    }
    if (feast && f.kind === 3) { g.fillStyle = '#f5adce'; g.fillRect(f.x - 19, f.y - 16, 38, 32); g.fillStyle = '#fff2d5'; g.fillRect(f.x - 19, f.y - 6, 38, 7); g.fillStyle = '#e75b88'; g.beginPath(); g.arc(f.x, f.y - 20, 5, 0, 7); g.fill(); continue; } g.fillStyle = f.kind === 2 ? '#fff' : '#ecd9a4'; const s = f.kind === 2 ? 11 : 6; g.fillRect(f.x - s / 2, f.y - s / 2, s, s); }
  const delay = (rush || feast) && scores?.ants > mode.crowdedAt ? mode.crowdedSnapEvery + 1 : DELAY;
  const at = (now + offset) / TICK_MS - delay;
  const d = Math.min(2, devicePixelRatio || 1);
  const feedBox = $('feed').textContent ? $('feed').getBoundingClientRect().bottom + 6 : 0;
  const topY = my + (Math.max(feedBox, hudBottom + 4) * d - H / 2) / zoom;
  const mapY = H - Math.min(W, H) * 0.16 - 12 - (matchMedia('(hover: hover) and (pointer: fine)').matches ? 0 : 110 * d);
  const lowY = my + (Math.min(selfTop * d, mapY) - H / 2) / zoom;
  const [homeX, homeY] = C.NESTS[me.colony];
  const lookout = playing && snap.alive && !snap.frozen && !me.inBreak && !snap.prot && !snap.shieldLeft &&
    (feast ? !inGrass(mx, my) : Math.hypot(mx - homeX, my - homeY) >= C.NEST_R);
  const facingX = Math.cos(pred.me.heading), facingY = Math.sin(pred.me.heading);
  // At sprint speed 180 units is three quarters of a second of travel.
  let closest = 180 ** 2, threat;
  // Names are 11 screen pixels high whatever the zoom, so they stay readable on a phone.
  g.font = `${11 * px}px system-ui`; g.textAlign = 'center';
  const labels = [];
  for (const a of ants.values()) {
    const b = a.buf; let i = b.length - 4;
    while (i > 0 && b[i] > at) i -= 4;
    let x = b[i + 1], y = b[i + 2], h = b[i + 3];
    if (i + 4 < b.length && at > b[i]) {
      const t = Math.min(1, (at - b[i]) / (b[i + 4] - b[i])), dh = ((b[i + 7] - h + 128) & 255) - 128;
      x += (b[i + 5] - x) * t; y += (b[i + 6] - y) * t; h += dh * t;
    }
    const heading = angleOf(h);
    const dx = x - mx, dy = y - my, distanceSquared = dx * dx + dy * dy;
    const couldEat = feast && (a.mass + 1) >= Math.max(10, snap.mass - 0.125) * mode.eatRatio;
    if (lookout && !a.prot && distanceSquared > 0 && distanceSquared < closest) {
      const obscured = Math.abs(dx * zoom) >= W / 2 || y < topY || y > lowY;
      const behind = dx * facingX + dy * facingY < 0;
      if (behind || obscured) {
        const danger = feast ? couldEat && !inGrass(x, y) :
          a.colony !== me.colony && !a.carry &&
          -(dx * Math.cos(heading) + dy * Math.sin(heading)) >= Math.sqrt(distanceSquared) * 0.34;
        if (danger) { closest = distanceSquared; threat = Math.atan2(dy, dx); }
      }
    }
    ant(x, y, heading, feast ? '#d9a97a' : COLORS[a.colony], feast ? sizeOf(a.mass) : 1 + a.tier * 0.18, a.carry, a.prot ? 0.5 : 1);
    if (feast) {
      const safe = a.prot || snap.prot || inGrass(x, y) || inGrass(mx, my);
      const edible = !safe && Math.max(10, snap.mass - 0.125) >= (a.mass + 1) * mode.eatRatio, danger = !safe && couldEat;
      g.strokeStyle = safe ? '#fff9' : danger ? '#ff8ab7' : edible ? '#78e9ed' : '#fff5'; g.lineWidth = (danger || edible ? 3 : 1.5) * px;
      g.beginPath(); g.arc(x, y, 19 * sizeOf(a.mass), 0, 7); g.stroke();
      g.fillStyle = g.strokeStyle; g.font = `bold ${15 * px}px system-ui`; g.fillText(safe ? '◇' : danger ? '!' : edible ? '+' : '=', x + 24 * sizeOf(a.mass), y + 5 * px);
      g.font = `${11 * px}px system-ui`;
    }
    labels.push({ x, y: y - (feast ? 24 * sizeOf(a.mass) : 22 + a.tier * 3), d: distanceSquared, text: a.bot ? t('tagBot', { name: nameOf(a.nameA, a.nameB) }) : nameOf(a.nameA, a.nameB) });
    const max = C.TIER_HP[a.tier];
    if (!feast && a.hp < max) { g.fillStyle = '#0008'; g.fillRect(x - 14, y - 19 - a.tier * 3, 28, 3); g.fillStyle = '#e2574c'; g.fillRect(x - 14, y - 19 - a.tier * 3, 28 * a.hp / max, 3); }
  }
  // Read the two nearest names that fit in the clear field. Keep a crowd or the screen
  // edge from detaching a name from its ant. All bodies and Feast safety marks remain visible.
  labels.sort((p, q) => p.d - q.d);
  const placed = [];
  g.fillStyle = '#fffc';
  for (const l of labels) {
    if (l.y < topY + 13 * px || l.y > lowY - 4 * px) continue;
    l.w = g.measureText(l.text).width / 2 + 4 * px;
    if (Math.abs(l.x - mx) + l.w > W / (2 * zoom)) continue;
    if (placed.some(p => Math.abs(p.x - l.x) < p.w + l.w && Math.abs(p.y - l.y) < 14 * px)) continue;
    g.fillText(l.text, l.x, l.y);
    placed.push(l);
    if (placed.length === 2) break;
  }
  if (snap.alive) {
    g.strokeStyle = '#fff'; g.lineWidth = 2.5 * px; g.beginPath(); g.arc(mx, my, feast ? 20 * sizeOf(snap.mass) : 20 + snap.tier * 3, 0, 7); g.stroke();
    ant(mx, my, pred.me.heading, feast ? '#a6e38b' : COLORS[me.colony], feast ? sizeOf(snap.mass) : 1 + snap.tier * 0.18, snap.carry, snap.prot ? 0.5 : 1);
  }
  // Rings and bursts around the player's own ant.
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i], t = (now - f.t0) / f.dur;
    if (t >= 1) { fx.splice(i, 1); continue; }
    if (f.kind === 'ring') { g.globalAlpha = 1 - t; g.strokeStyle = f.color; g.lineWidth = (f.width ?? 4) * px; g.beginPath(); g.arc(mx, my, 20 + (f.r1 - 20) * (1 - (1 - t) ** 3), 0, 7); g.stroke(); }
    else if (f.kind === 'burst') { g.globalAlpha = 1 - t; g.fillStyle = f.color; for (let j = 0; j < 10; j++) { const a = j * 0.628 + 0.3, r = 18 + 60 * (1 - (1 - t) ** 2); g.beginPath(); g.arc(mx + Math.cos(a) * r, my + Math.sin(a) * r, 4 * px * (1 - t * 0.6), 0, 7); g.fill(); } }
  }
  g.globalAlpha = 1;
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (now - gainAt >= 1000 && $('gain').textContent) $('gain').textContent = '';
  // Frenzy: a warm, pulsing frame around the whole field, so the last seconds look different, not only read different.
  if (rush && scores && !scores.inBreak && scores.left <= mode.frenzySeconds) {
    const p = 0.55 + 0.45 * Math.sin(now / 140);
    g.fillStyle = '#ff6a1a14'; g.fillRect(0, 0, W, H);
    g.strokeStyle = `rgba(255, 150, 70, ${p})`; g.lineWidth = 10 * d; g.strokeRect(5 * d, 5 * d, W - 10 * d, H - 10 * d);
  }
  // Point toward the current event (food patch, cake, golden crumb, hill) from the edge of the screen, with its name.
  const home = !feast && snap.carry ? C.NESTS[me.colony] : null;
  const target = home ? { x: home[0], y: home[1] } : feast || rush ? scores?.feature ?? { x: C.WORLD / 2, y: C.WORLD / 2, kind: 1 } : { x: C.WORLD / 2, y: C.WORLD / 2 };
  const dx = target.x - mx, dy = target.y - my, distance = Math.hypot(dx, dy);
  const top = Math.max(hudBottom + 34, feedBox + 20) * d, bottom = H - 150 * d, left = 26 * d, right = W - 26 * d;
  const onScreen = W / 2 + dx * zoom > left && W / 2 + dx * zoom < right && H / 2 + dy * zoom > top && H / 2 + dy * zoom < bottom;
  if (distance > 300 && !onScreen && !scores?.inBreak && bottom > top) {
    const heading = Math.atan2(dy, dx), c = Math.cos(heading), s = Math.sin(heading);
    // The point where a ray from the centre leaves the clear rectangle.
    const tx = c > 0 ? (right - W / 2) / c : c < 0 ? (left - W / 2) / c : Infinity, ty = s > 0 ? (bottom - H / 2) / s : s < 0 ? (top - H / 2) / s : Infinity;
    const r = Math.min(tx, ty), ax = W / 2 + c * r, ay = H / 2 + s * r;
    const hue = rush && target.kind === 2 ? '#ffd549' : feast && target.kind === 3 ? '#f5adce' : rush ? '#ffb06d' : '#ecd9a4';
    const bob = 3 * d * Math.sin(now / 180);
    g.save(); g.translate(ax + c * bob, ay + s * bob); g.rotate(heading); g.fillStyle = hue; g.strokeStyle = '#000a'; g.lineWidth = 2 * d;
    g.beginPath(); g.moveTo(16 * d, 0); g.lineTo(-8 * d, -11 * d); g.lineTo(-8 * d, 11 * d); g.closePath(); g.stroke(); g.fill(); g.restore();
    g.font = `600 ${13 * d}px system-ui`; g.lineJoin = 'round'; g.lineWidth = 3 * d; g.strokeStyle = '#000a'; g.fillStyle = '#fff';
    const label = home ? t('arrowHome') : t(feast ? target.kind === 3 ? 'arrowCake' : 'freshCrumbs' : rush ? target.kind === 2 ? 'arrowGolden' : 'arrowHill' : 'arrowFood');
    const lw = g.measureText(label).width, lx = Math.max(8 * d + lw / 2, Math.min(W - 8 * d - lw / 2, ax - c * 34 * d)), ly = ay - s * 26 * d + 5 * d;
    g.textAlign = 'center'; g.strokeText(label, lx, ly); g.fillText(label, lx, ly);
  }
  if (input.stick) { const s = input.stick, d = Math.min(2, devicePixelRatio || 1); g.strokeStyle = '#fff5'; g.lineWidth = 2 * d; g.beginPath(); g.arc(s.x * d, s.y * d, 38 * d, 0, 7); g.stroke(); g.fillStyle = '#fff5'; g.beginPath(); g.arc(s.cx * d, s.cy * d, 14 * d, 0, 7); g.fill(); }
  if (threat !== undefined) {
    const r = Math.max(48 * d, (feast ? 20 * sizeOf(snap.mass) : 20 + snap.tier * 3) * zoom + 20 * d);
    const x = W / 2 + Math.cos(threat) * r, y = H / 2 + Math.sin(threat) * r;
    g.save(); g.translate(x, y); g.rotate(threat);
    g.fillStyle = '#8b232d'; g.strokeStyle = '#fff'; g.lineWidth = 2 * d;
    g.beginPath(); g.moveTo(17 * d, 0); g.lineTo(6 * d, -11 * d);
    g.lineTo(-10 * d, -11 * d); g.lineTo(-10 * d, 11 * d); g.lineTo(6 * d, 11 * d);
    g.closePath(); g.fill(); g.stroke(); g.restore();
    g.font = `bold ${16 * d}px system-ui`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('!', x, y + 6 * d);
  }
  // A map of the field: nests, the public food patch and yourself.
  const m = Math.min(W, H) * 0.16, ox = W - m - 12, oy = mapY;
  g.fillStyle = '#34291f'; g.fillRect(ox, oy, m, m);
  if (!feast) C.NESTS.forEach(([x, y], i) => { g.fillStyle = COLORS[i]; g.beginPath(); g.arc(ox + x / C.WORLD * m, oy + y / C.WORLD * m, m * 0.05, 0, 7); g.fill(); });
  if (feast) for (const [x, y, r] of GRASS) { g.fillStyle = '#a6e38b88'; g.beginPath(); g.arc(ox + x / C.WORLD * m, oy + y / C.WORLD * m, Math.max(3, r / C.WORLD * m), 0, 7); g.fill(); }
  if (rush) { g.strokeStyle = '#ffb06d'; g.lineWidth = 2; g.beginPath(); g.arc(ox + m / 2, oy + m / 2, Math.max(3, 140 / C.WORLD * m), 0, 7); g.stroke(); }
  g.fillStyle = rush && target.kind === 2 ? '#ffd549' : feast && target.kind === 3 ? '#f5adce' : '#ecd9a4'; const fm = Math.max(4, m * 0.06); g.fillRect(ox + target.x / C.WORLD * m - fm / 2, oy + target.y / C.WORLD * m - fm / 2, fm, fm);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(ox + mx / C.WORLD * m, oy + my / C.WORLD * m, m * 0.03, 0, 7); g.fill();
  if (feast) {
    const rank = snap.rank ?? rankOf(snap.mass), lo = RANK_AT[rank], hi = RANK_AT[rank + 1];
    $('hp').style.transform = `scaleX(${hi ? Math.max(0, Math.min(1, (snap.mass - lo) / (hi - lo))) : 1})`;
    $('hp').parentElement.setAttribute('aria-label', hi ? t('promotion', { size: snap.score, next: hi }) : t('topRank'));
  } else {
    $('hp').style.transform = `scaleX(${Math.max(0, snap.hp) / C.TIER_HP[snap.tier]})`;
    $('stamina').style.transform = `scaleX(${pred.me.stamina / C.STAMINA})`;
  }
  if (!snap.alive) { const n = Math.ceil(snap.respawn / C.TICK_HZ); $('feed').textContent = `${feedLine}\n${t('backIn', { n })}`; }
  else if (now > feedUntil) $('feed').textContent = feedLine = '';
  else if ($('feed').textContent !== feedLine) $('feed').textContent = feedLine;
}
requestAnimationFrame(frame);
// For automated checks and the load test's browser probe: read-only numbers, nothing that can steer the game.
window.crumbwar = {
  get state() { return { playing, me, x: pred?.me.x, y: pred?.me.y, ants: ants.size, food: food.size, rtt, kbps, corrected: pred?.corrected, replayed: pred?.replayed, scores, alive: snap?.alive, carry: snap?.carry, score: snap?.score, tier: snap?.tier, tick: lastTick,
    mass: snap?.mass, rank: snap?.rank, prot: snap?.prot, goal: snap?.goal, goalProgress: snap?.goalProgress, boostLeft: snap?.boostLeft, shieldLeft: snap?.shieldLeft }; },
  // What this page was already told: the ants and food in its own view square.
  get view() { return { ants: [...ants.values()].map(a => ({ x: a.x, y: a.y, mass: a.mass, colony: a.colony, carry: a.carry, prot: a.prot, heading: a.heading })), food: [...food.values()] }; },
};
