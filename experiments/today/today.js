// /today/, the Today room: the day, how long it lasts, how many dailies are done, Lantern's river large, the other dailies
// as pictures and tonight's three small games (three.js), on one screen. Reads every game's save (dailies.js) and writes
// nothing. "2 of 7 done" counts today only: no streak and no count of days (owner rule, 2026-11-30). The boards, clubs and
// news are in the Party room (/party/, 2026-12-16).
import { words } from '../kit/i18n.js';
import { readJson } from '../kit/save.js';
import { TABLES } from './words.js';
import { today as dailiesNow, dailyDateKey, utcDay, listDailies, utcDate, withLang, GRAPEVINE_DAILY_AT } from './dailies.js';
import { model, fetchPulse, parLine, el } from './pulse.js';
import { gameName } from './names.js';
import { artFrame, fillArt } from './art.js';
import { rooms } from '/all/rooms.js';
import { siteName } from '/all/site.js';
import { picnic, foodOn } from './picnic.js';

const { t, lang, setLang, apply } = words(TABLES);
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
const PREVIEW = '/all/previews/lantern';

function readDevice() {
  const now = new Date();
  shownDay = dailyDateKey(now);
  state = listDailies(dailiesNow(store, now));
}

const statusOf = d => d.locked ? t('locked_' + d.slug, { n: num(GRAPEVINE_DAILY_AT) })
  : d.done ? [t('done'), d.best ? t('best', { v: t(d.best[0], { n: num(d.best[1]) }) }) : ''].filter(Boolean).join(' · ') : t('notYet');
// A locked daily links to its game without ?daily=1 and shows when it opens, never an active Play.
const hrefOf = d => withLang(d.locked ? d.href.replace(/\?daily=1$/, '') : d.href, lang());


// Lantern's Today's river, big with its art: the one daily the room leads with.
function drawFeatured(d) {
  const box = $('featured'); box.replaceChildren(); if (!d) return;
  const a = el(document, 'a', 'feat' + (d.done ? ' done' : '')); a.setAttribute('href', hrefOf(d)); a.dataset.slug = d.slug;
  const img = el(document, 'img');
  for (const [k, v] of [['sizes', '(max-width: 899px) calc(100vw - 32px), 560px'], ['srcset', `${PREVIEW}-m.webp 320w, ${PREVIEW}.webp 640w, ${PREVIEW}-l.webp 960w`], ['src', PREVIEW + '-m.webp'], ['alt', ''], ['width', '640'], ['height', '800'], ['decoding', 'async']]) img.setAttribute(k, v);
  const text = el(document, 'span', 'feat-text');
  text.append(el(document, 'b', 'what', t('d_' + d.slug)), el(document, 'span', 'game', gameName(d.slug, lang())), el(document, 'span', 'line', t('featLine')));
  const river = pulse?.river;
  if (river?.rows[0]) text.append(el(document, 'span', 'target', t('featBest', { s: num(river.rows[0].s) })));
  else if (river?.par) text.append(parLine(document, river.par, { t, num }));
  if (d.done) text.append(el(document, 'span', 'status', '✓ ' + (d.best ? t('best', { v: t(d.best[0], { n: num(d.best[1]) }) }) : t('done'))));
  a.append(img, text, el(document, 'span', 'play', d.done ? t('playAgain') : t('play')));
  box.append(a);
}

// The other dailies: a picture each, its name on it, and in the corner the food it brings to the picnic; once played, the food
// is on the blanket and a ✓ stands there.
function dailyTile(d) {
  const li = el(document, 'li', 'daily' + (d.done ? ' done' : '') + (d.locked ? ' locked' : ''));
  const a = el(document, 'a', 'go'); a.setAttribute('href', hrefOf(d)); a.dataset.slug = d.slug;
  const text = el(document, 'span', 'text');
  text.append(el(document, 'b', 'what', t('d_' + d.slug)), el(document, 'span', 'game', gameName(d.slug, lang())));
  // On the picture: what was done, or when a locked one opens. "No result saved" needs no words on a picture to press.
  const said = d.locked ? statusOf(d) : d.done ? (d.best ? t(d.best[0], { n: num(d.best[1]) }) : t('done')) : '';
  if (said) text.append(el(document, 'span', 'status', said));
  a.append(artFrame(document, d.slug));
  if (d.done) { const mark = el(document, 'span', 'mark', '✓'); mark.setAttribute('aria-hidden', 'true'); a.append(mark); }
  else if (!d.locked) { const food = el(document, 'span', 'brings'); food.setAttribute('aria-hidden', 'true'); foodOn(food, d.slug); a.append(food); }
  a.append(text); a.setAttribute('aria-label', `${t('d_' + d.slug)}, ${gameName(d.slug, lang())}. ${statusOf(d)}`);
  li.append(a); return li;
}
// The boards' answer changes the river alone; the other dailies and the blanket stay as they are (a food may be mid-drop).
function drawRiver() {
  const had = document.activeElement?.closest?.('#featured a');
  drawFeatured(state[0]); if (had) document.querySelector('#featured a')?.focus();
}
const blanket = picnic({ t, lang, gameName, siteName, dateText: () => utcDate(lang(), { day: 'numeric', month: 'short' }) });
function drawDailies() {
  // The links are drawn again on a return to the page: keep keyboard focus on the same daily (by its slug), not on <body>.
  const had = document.activeElement?.closest?.('#featured a, #dailies a')?.dataset.slug;
  const [first, ...rest] = state, open = state.filter(d => !d.locked), n = open.filter(d => d.done).length;
  drawFeatured(first);
  blanket.draw(utcDay(), state);
  $('dailies').replaceChildren(...rest.map(dailyTile), blanket.li); $('dailies').dataset.n = String(rest.length);
  $('dayDone').hidden = !n; $('dayDone').textContent = t('dayDone', { n: num(n), of: num(open.length) });
  fillArt($('dailies').parentNode);
  if (had) document.querySelector(`#featured a[data-slug="${had}"], #dailies a[data-slug="${had}"]`)?.focus();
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
  apply();
  $('date').textContent = dayDate(); $('date').setAttribute('datetime', utcDay()); $('date').title = t('dayUtc', { date: dayDate() });
  room.draw(); drawDailies(); drawNewAt();
}

// The top bar, the tabs and Settings (all/rooms.js).
const room = rooms({ room: 'today', lang, pick: code => {
  setLang(code);
  const url = new URL(location.href); if (url.searchParams.has('lang')) { url.searchParams.delete('lang'); history.replaceState(history.state, '', url); }
  draw();
} });
const loadPulse = () => fetchPulse().then(p => { pulse = p ? model(p) : null; pulseState = pulse ? 'on' : 'off'; drawRiver(); });
// Back from a game, or the page shown again: the save may have changed, and past midnight UTC the best is a new day's.
function refresh() {
  readDevice(); draw();
  if (pulse?.day && pulse.day !== utcDay()) { pulse = null; pulseState = 'waiting'; drawRiver(); loadPulse(); }
}
addEventListener('pageshow', e => { if (e.persisted) refresh(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
setInterval(() => { if (dailyDateKey() !== shownDay) refresh(); else drawNewAt(); }, 30e3);

readDevice(); draw();
loadPulse();

// For checks (experiments/kit/check/pages.mjs).
window.todayState = () => ({ lang: lang(), pulse: pulseState, dailies: state.map(d => ({ slug: d.slug, done: d.done, locked: d.locked, seen: d.seen, best: d.best })) });
