// /today/, the Daily room: the blanket, the dailies in order and tonight's three small games (three.js), on one screen.
// Reads every game's save (dailies.js). The blanket counts today's open dailies only. The boards, clubs and
// news are in the Party room (/party/, 2026-12-16).
import { words } from '../kit/i18n.js';
import { readJson } from '../kit/save.js';
import { TABLES } from './words.js';
import { today, dailyDateKey, utcDay, utcDate, rememberLanguage, unsavedLanguage, withLang, GRAPEVINE_DAILY_AT } from './dailies.js';
import { model, fetchPulse, el, scoreRefresh, onScoreReturn } from './pulse.js';
import { gameName } from './names.js';
import { artFrame, fillArt } from './art.js';
import { rooms } from '/all/rooms.js';
import { rememberBadges } from '/all/badge-store.js';
import { dailyCounts } from '/all/badge-dailies.js';
import { siteName } from '/all/site.js';
import { picnic, foodOn } from './picnic.js';

const { t, lang, setLang, apply } = words(TABLES);
rememberLanguage(lang());
const $ = id => document.getElementById(id);
const store = { json: k => readJson(k, null) };
let pulse = null, pulseState = 'waiting', state = [];
let shownDay;

const num = n => new Intl.NumberFormat(lang()).format(n);
// The page's day is the UTC day, as the boards and the dailies roll at 00:00 UTC.
const dayDate = () => utcDate(lang(), { weekday: 'long', day: 'numeric', month: 'short' });
// Time left to the next UTC midnight, when the UTC dailies change.
export function untilNext(now = Date.now()) {
  const n = new Date(now), left = Math.max(0, Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1) - now);
  return { h: Math.floor(left / 3600e3), m: Math.floor(left % 3600e3 / 60e3) };
}
// "22 h 4 min": a quiet countdown, to the minute (two reviews, 2026-12-16: running seconds read as a deadline).
const leftText = () => { const { h, m } = untilNext(); return h ? t('hm', { h: num(h), m: num(m) }) : t('m', { m: num(Math.max(1, m)) }); };

function readDevice() {
  const now = new Date();
  shownDay = dailyDateKey(now);
  const { tiles, best, dishes, open } = dailyCounts(store, now);
  state = tiles;
  const ids = [];
  if (best) ids.push('dish');
  if (best >= 3) ids.push('dishes');
  if (open && dishes === open) ids.push('feast');
  rememberBadges(ids);
}

const statusOf = d => d.locked ? t('locked_' + d.slug, { n: num(GRAPEVINE_DAILY_AT) })
  : d.done ? [t('done'), d.best ? t('best', { v: t(d.best[0], { n: num(d.best[1]) }) }) : ''].filter(Boolean).join(' · ') : t('notYet');
// A locked daily links to its game without ?daily=1 and shows when it opens, never an active Play.
const hrefOf = d => withLang(d.locked ? d.href.replace(/\?daily=1$/, '') : d.href, lang());


// The corner shows a lock, a check for a finished daily, or the food the daily brings.
function dailyTile(d) {
  const li = el(document, 'li', 'daily' + (d.done ? ' done' : '') + (d.locked ? ' locked' : ''));
  const a = el(document, 'a', 'go'); a.setAttribute('href', hrefOf(d)); a.dataset.slug = d.slug;
  const text = el(document, 'span', 'text');
  text.append(el(document, 'b', 'what', t('d_' + d.slug)), el(document, 'span', 'game', gameName(d.slug, lang())));
  // On the picture: what was done, or when a locked one opens. "No result saved" needs no words on a picture to press.
  const said = d.locked ? statusOf(d) : d.done ? (d.best ? t(d.best[0], { n: num(d.best[1]) }) : t('done')) : '';
  if (said) text.append(el(document, 'span', 'status', said));
  if (d.slug === 'lantern' && !d.done) text.append(el(document, 'span', 'river-stat'));
  a.append(artFrame(document, d.slug));
  const badge = el(document, 'span', d.locked ? 'lock' : d.done ? 'mark' : 'brings');
  badge.setAttribute('aria-hidden', 'true');
  if (!d.locked) {
    if (d.done) badge.textContent = '✓';
    else foodOn(badge, d.slug);
  }
  a.append(badge);
  a.append(text); a.setAttribute('aria-label', `${t('d_' + d.slug)}, ${gameName(d.slug, lang())}. ${statusOf(d)}`);
  li.append(a); return li;
}
// Keep the tiles and their focus when the boards answer. The river always holds room for its score.
function drawRiver() {
  const slot = document.querySelector('.river-stat'), river = pulse?.river;
  if (!slot) return;
  slot.textContent = river?.rows[0] ? t('riverBest', { s: num(river.rows[0].s) }) : river?.par ? t('riverPar', { s: num(river.par.s) }) : '';
  const tile = slot.closest('a'), d = state[0];
  tile.setAttribute('aria-label', [t('d_lantern') + ', ' + gameName(d.slug, lang()), statusOf(d), slot.textContent].filter(Boolean).join('. '));
}
function highlightDaily(slug) {
  for (const link of $('dailies').querySelectorAll('a')) link.classList.toggle('dish-source', link.dataset.slug === slug);
}
const blanket = picnic({ t, lang, num, gameName, siteName, hrefOf, highlightDaily, dateText: () => utcDate(lang(), { day: 'numeric', month: 'short' }) });
$('featured').append(blanket.panel);
function drawDailies() {
  // The links are drawn again on a return to the page: keep keyboard focus on the same daily (by its slug), not on <body>.
  const had = document.activeElement?.closest?.('#dailies a')?.dataset.slug;
  const highlighted = $('dailies').querySelector('.dish-source')?.dataset.slug;
  // After 00:00 UTC the blanket is new: yesterday's plates are counted from the same saves, until today's first one is filled.
  const before = today(store, new Date(Date.now() - 864e5)).filter(d => d.done && !d.locked).length;
  blanket.draw(utcDay(), state, before);
  $('dailies').replaceChildren(...state.map(dailyTile));
  if (state.some(d => d.slug === highlighted && d.done)) highlightDaily(highlighted);
  drawRiver();
  fillArt($('dailies'));
  if (had) document.querySelector(`#dailies a[data-slug="${had}"]`)?.focus({ preventScroll: true });
}
// When the dailies change: at the UTC midnight. The dailies that still follow the phone's own midnight are named once
// (until kit/daily.js SHARED_DAY_FROM, then nothing is left to say).
const drawNewAt = () => {
  const local = state.filter(d => d.zone === 'local' && !d.locked).map(d => t('d_' + d.slug));
  $('newAt').textContent = leftText();
  $('newLocal').hidden = !local.length;
  $('newLocal').textContent = local.length ? t(local.length > 1 ? 'newLocalMany' : 'newLocal', { names: new Intl.ListFormat(lang(), { type: 'conjunction' }).format(local) }) : '';
};

function draw() {
  document.title = `${t('title')} · ${siteName(lang())}`;
  apply(); $('boardsLink').setAttribute('href', withLang('/party/#tables', lang()));
  $('date').textContent = dayDate(); $('date').setAttribute('datetime', utcDay()); $('date').title = t('dayUtc', { date: dayDate() });
  room.draw(); drawDailies(); drawNewAt();
}

// The top bar, the tabs and Settings (all/rooms.js).
const room = rooms({ room: 'today', lang, pick: code => {
  rememberLanguage(setLang(code), true);
  const url = new URL(location.href);
  if (unsavedLanguage()) url.searchParams.set('lang', lang());
  else if (url.searchParams.has('lang')) url.searchParams.delete('lang');
  if (url.href !== location.href) {
    try { history.replaceState(history.state, '', url); } catch { /* links still carry the choice */ }
  }
  draw();
} });
const loadPulse = scoreRefresh(() => fetchPulse(), p => {
  pulse = p ? model(p) : null; pulseState = pulse ? 'on' : 'off'; drawRiver();
});
// Back from a game, or the page shown again: the save may have changed, and past midnight UTC the best is a new day's.
function refresh() {
  if (pulse?.day !== utcDay()) { pulse = null; pulseState = 'waiting'; }
  readDevice(); draw(); loadPulse();
}
onScoreReturn(document, refresh);
setInterval(() => { if (dailyDateKey() !== shownDay) refresh(); else drawNewAt(); }, 30e3);

refresh();

// For checks (experiments/kit/check/pages.mjs).
window.todayState = () => ({ lang: lang(), pulse: pulseState, dailies: state.map(d => ({ slug: d.slug, done: d.done, locked: d.locked, seen: d.seen, best: d.best })) });
