// /today/: the daily games, the live boards, the activity feed and the news. Reads every game's save
// (dailies.js) and writes nothing. No streak and no count of days (owner rule, 2026-11-30). With no network it shows the
// dailies and says the boards wait.
import { words } from '../kit/i18n.js';
import { readJson } from '../kit/save.js';
import { renderFollow } from './follow.js';
import { TABLES } from './words.js';
import { today as dailiesNow, utcDay, myBests, listDailies, utcDate, withLang, GRAPEVINE_DAILY_AT } from './dailies.js';
import { model, fetchPulse, renderBoard, renderFeed, parLine, el } from './pulse.js';
import { NEWS } from './news.js';
import { gameName } from './names.js';
import { startClubs } from './clubs.js';
import { artFrame, fillArt } from './art.js';

const { t, lang, setLang, apply, langs } = words(TABLES);
const $ = id => document.getElementById(id);
const store = { json: k => readJson(k, null) };
let pulse = null, pulseState = 'waiting', state = [], mine = {}, clubs = null;

const num = n => new Intl.NumberFormat(lang()).format(n);
const boardName = game => t('b_' + game);
// The page's day is the UTC day, as the boards and most dailies roll at 00:00 UTC; the line under the dailies names the
// ones that follow the phone's own midnight.
const dayDate = () => t('dayUtc', { date: utcDate(lang(), { dateStyle: 'full' }) });
// Time left to the next UTC midnight, when the UTC dailies change: "3 h 12 min".
export function untilNext(now = Date.now()) {
  const n = new Date(now), left = Math.max(0, Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1) - now);
  return { h: Math.floor(left / 3600e3), m: Math.floor(left % 3600e3 / 60e3) };
}
const leftText = () => { const { h, m } = untilNext(); return h ? t('hm', { h: num(h), m: num(m) }) : t('m', { m: num(m) }); };
const PREVIEW = '/all/previews/lantern';

function readDevice() {
  state = dailiesNow(store);
  mine = myBests(store, utcDay());
}

const statusOf = d => d.locked ? t('locked_' + d.slug, { n: num(GRAPEVINE_DAILY_AT) })
  : d.done ? [t('done'), d.best ? t('best', { v: t(d.best[0], { n: num(d.best[1]) }) }) : ''].filter(Boolean).join(' · ') : t('notYet');
// A locked daily links to its game without ?daily=1 and shows when it opens, never an active Play.
const hrefOf = d => withLang(d.locked ? d.href.replace(/\?daily=1$/, '') : d.href, lang());

// Lantern's Today's river, big with its art: the one daily the page leads with. The rest follow as a compact list.
function drawFeatured(d) {
  const box = $('featured'); box.replaceChildren(); if (!d) return;
  const a = el(document, 'a', 'feat' + (d.done ? ' done' : '')); a.setAttribute('href', hrefOf(d)); a.dataset.slug = d.slug;
  const img = el(document, 'img');
  for (const [k, v] of [['src', PREVIEW + '-m.webp'], ['srcset', `${PREVIEW}-m.webp 320w, ${PREVIEW}.webp 640w, ${PREVIEW}-l.webp 960w`], ['sizes', '(max-width: 760px) calc(100vw - 32px), 728px'], ['alt', ''], ['width', '640'], ['height', '800'], ['decoding', 'async']]) img.setAttribute(k, v);
  const text = el(document, 'span', 'feat-text');
  text.append(el(document, 'b', 'what', t('d_' + d.slug)), el(document, 'span', 'game', gameName(d.slug, lang())), el(document, 'span', 'line', t('featLine')));
  const river = pulse?.boards.find(b => b.daily);
  if (river?.rows[0]) text.append(el(document, 'span', 'target', t('featBest', { s: num(river.rows[0].s) })));
  else if (river?.par) text.append(parLine(document, river.par, { t, num }));
  text.append(el(document, 'span', 'status', statusOf(d)));
  a.append(img, text, el(document, 'span', 'play', d.done ? t('playAgain') : t('play')));
  box.append(a);
}

// Four dailies in view (the river counts as one), played ones first; the rest behind "More dailies" (dailies.js listDailies).
function dailyRow(d) {
  const li = el(document, 'li', 'daily' + (d.done ? ' done' : '') + (d.locked ? ' locked' : ''));
  const a = el(document, 'a', 'go'); a.setAttribute('href', hrefOf(d)); a.dataset.slug = d.slug;
  const text = el(document, 'span', 'text');
  text.append(el(document, 'b', 'what', t('d_' + d.slug)), el(document, 'span', 'game', gameName(d.slug, lang())));
  text.append(el(document, 'span', 'status', statusOf(d)));
  // A ✓ only for a daily done today: no empty circles to fill.
  // The game's own small drawing (today/art.js), a picture only: the row's words stay its name. The ✓ sits on its corner.
  a.append(artFrame(document, d.slug));
  if (d.done) { const mark = el(document, 'span', 'mark', '✓'); mark.setAttribute('aria-hidden', 'true'); a.append(mark); }
  a.append(text);
  if (!d.locked) a.append(el(document, 'span', 'play', d.done ? t('playAgain') : t('play')));
  li.append(a); return li;
}
function drawDailies() {
  // The links are drawn again when the boards arrive: keep keyboard focus on the same daily (by its slug), not on <body>.
  const had = document.activeElement?.closest?.('#featured a, #dailies a, #dailiesRest a')?.dataset.slug;
  const { shown: [first, ...rest], more } = listDailies(state);
  drawFeatured(first);
  $('dailies').replaceChildren(...rest.map(dailyRow));
  $('dailiesRest').replaceChildren(...more.map(dailyRow));
  $('dailiesMore').hidden = !more.length;
  $('dailiesMore').querySelector('summary').textContent = t('moreDailies', { n: num(more.length) });
  fillArt($('dailies').parentNode);
  if (had) document.querySelector(`#featured a[data-slug="${had}"], #dailies a[data-slug="${had}"], #dailiesRest a[data-slug="${had}"]`)?.focus();
}

function drawPulse() {
  const boards = $('boards'), feed = $('feed');
  boards.replaceChildren(); feed.replaceChildren();
  const off = pulseState === 'off';
  // Lately only when a person did something: a list of the bots alone reads as an empty site.
  $('boardsOff').hidden = !off; $('lately').hidden = off || !pulse?.feed.some(f => !f.bot); $('botNote').hidden = true;
  $('boards').setAttribute('aria-busy', String(pulseState === 'waiting'));
  // A short status line for screen readers, not the whole tables read out again on every redraw.
  $('boardsStatus').textContent = pulseState === 'on' ? t('boardsReady') : '';
  $('peopleToday').textContent = pulse?.people ? t('people', { n: num(pulse.people) }) : '';
  if (!pulse) return;
  const ctx = { t, num, name: boardName, lang: lang(), now: Date.now(), mine, link: href => withLang(href, lang()) };
  // Each table with its game's drawing across the top (today/art.js; Lantern's still as a background, so no <img>).
  for (const b of pulse.boards) { const box = renderBoard(document, b, ctx); box.prepend(artFrame(document, b.game, 'head-art')); boards.append(box); }
  fillArt(boards);
  if (!pulse.boards.length) boards.append(el(document, 'p', 'empty', t('noBoards')));
  $('botNote').hidden = !pulse.boards.some(b => b.par) && !pulse.feed.some(f => f.bot);
  feed.append(...renderFeed(document, pulse.feed, ctx));
  if (!pulse.feed.length) feed.append(el(document, 'li', 'empty', t('none')));
}

// The three newest, then the rest behind "More".
const NEWS_SHOWN = 3;
function drawNews() {
  const list = $('news'), more = $('newsMore'); list.replaceChildren(); more.replaceChildren();
  const date = new Intl.DateTimeFormat(lang(), { dateStyle: 'medium', timeZone: 'UTC' });
  const item = n => {
    const li = el(document, 'li'), a = el(document, 'a', null, n.title[lang()] ?? n.title.en); a.setAttribute('href', n.href);
    const when = el(document, 'time', null, date.format(new Date(n.at))); when.setAttribute('datetime', n.at);
    li.append(a, el(document, 'span', 'line', n.text[lang()] ?? n.text.en), when); return li;
  };
  list.append(...NEWS.slice(0, NEWS_SHOWN).map(item));
  const rest = NEWS.slice(NEWS_SHOWN);
  $('newsAll').hidden = !rest.length;
  $('newsAll').querySelector('summary').textContent = t('newsMore', { n: num(rest.length) });
  more.append(...rest.map(item));
}
const GLOBE = ['circle', { cx: 12, cy: 12, r: 9 }, 'ellipse', { cx: 12, cy: 12, rx: 4, ry: 9 }, 'path', { d: 'M3 12h18' }];
// The root page's language button: a globe and the code of the language a press switches to (hub.js).
function drawLang() {
  const b = $('lang'), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6 })) svg.setAttribute(k, v);
  for (let i = 0; i < GLOBE.length; i += 2) { const s = document.createElementNS(NS, GLOBE[i]); for (const [k, v] of Object.entries(GLOBE[i + 1])) s.setAttribute(k, v); svg.append(s); }
  const code = el(document, 'span', 'code', t('langCode')); code.setAttribute('aria-hidden', 'true');
  b.replaceChildren(svg, code); b.setAttribute('aria-label', t('switchLanguage')); b.title = t('langAria'); b.lang = lang() === 'tr' ? 'en' : 'tr'; b.hidden = false;
}
// When the dailies change, said once: the UTC midnight, then the listed dailies that follow the phone's own midnight.
const drawNewAt = () => {
  const { shown, more } = listDailies(state), local = [...shown, ...more].filter(d => d.zone === 'local' && !d.locked).map(d => t('d_' + d.slug));
  const names = local.length ? new Intl.ListFormat(lang(), { type: 'conjunction' }).format(local) : '';
  $('newAt').textContent = t('newAt', { left: leftText() }) + (names ? ' ' + t(local.length > 1 ? 'newLocalMany' : 'newLocal', { names }) : '');
};

const drawFollow = () => $('followMore').replaceChildren(...renderFollow(document, t));

function draw() {
  document.title = t('title');
  apply();
  $('date').textContent = dayDate();
  $('date').setAttribute('datetime', utcDay());
  $('home').setAttribute('href', withLang('/', lang()));
  drawLang(); drawDailies(); drawNewAt(); drawPulse(); drawNews(); drawFollow(); clubs?.draw();
}

$('lang').addEventListener('click', () => {
  setLang(langs[(langs.indexOf(lang()) + 1) % langs.length]);
  const url = new URL(location.href); if (url.searchParams.has('lang')) { url.searchParams.delete('lang'); history.replaceState(history.state, '', url); }
  draw();
});
const loadPulse = () => fetchPulse().then(p => { pulse = p ? model(p) : null; pulseState = pulse ? 'on' : 'off'; drawDailies(); drawPulse(); });
// Back from a game, or the page shown again: the save may have changed, and past midnight UTC the tables are a new day's.
function refresh() {
  readDevice(); draw();
  if (pulse?.day && pulse.day !== utcDay()) { pulse = null; pulseState = 'waiting'; drawPulse(); loadPulse(); }
}
addEventListener('pageshow', e => { if (e.persisted) refresh(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
// The countdown moves once a minute; at midnight UTC the whole page turns to the new day.
let shownDay = utcDay();
setInterval(() => { if (utcDay() !== shownDay) { shownDay = utcDay(); refresh(); } else drawNewAt(); }, 30e3);

readDevice(); draw();
// Friends' clubs (clubs.js): drawn in draw() as well, so they follow the language.
clubs = startClubs({ t, num });
loadPulse();

// For checks (experiments/kit/check/pages.mjs).
window.todayState = () => ({ lang: lang(), pulse: pulseState, mine, dailies: state.map(d => ({ slug: d.slug, done: d.done, locked: d.locked, seen: d.seen, best: d.best })),
  listed: (({ shown, more }) => ({ shown: shown.map(d => d.slug), more: more.map(d => d.slug) }))(listDailies(state)),
  boards: pulse ? pulse.boards.map(b => b.game) : [], feed: pulse ? pulse.feed.length : 0, clubs: clubs ? clubs.state() : null });
