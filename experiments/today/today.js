// /today/: the daily games, the live boards, the activity feed, the device streak and the news. Reads every game's save
// (dailies.js) and writes one key of its own, today:days. With no network it shows the dailies and says the boards wait.
import { words } from '../kit/i18n.js';
import { readJson, writeJson } from '../kit/save.js';
import { renderFollow } from './follow.js';
import { TABLES } from './words.js';
import { today as dailiesNow, utcDay, knownDays, mergeDays, streak, weekCount, myBests, DAYS_KEY, GRAPEVINE_DAILY_AT } from './dailies.js';
import { model, fetchPulse, renderBoard, renderFeedItem, el } from './pulse.js';
import { NEWS } from './news.js';
import { gameName } from './names.js';
import { startClubs } from './clubs.js';

const { t, lang, setLang, apply, langs } = words(TABLES);
const $ = id => document.getElementById(id);
const store = { json: k => readJson(k, null) };
let pulse = null, pulseState = 'waiting', state = [], run = 0, week = 0, mine = {}, clubs = null;

const num = n => new Intl.NumberFormat(lang()).format(n);
const boardName = game => t('b_' + game);
const dayDate = day => new Intl.DateTimeFormat(lang(), { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));
// The next UTC midnight, in the visitor's own clock.
const nextAt = () => { const n = new Date(); return new Intl.DateTimeFormat(lang(), { timeStyle: 'short' }).format(new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1))); };

function readDevice() {
  state = dailiesNow(store);
  const day = utcDay(), days = mergeDays(knownDays(readJson(DAYS_KEY, null)), state, day);
  writeJson(DAYS_KEY, { v: 1, days });
  run = streak(days, day); week = weekCount(days, day); mine = myBests(store, day);
}

function drawDailies() {
  const list = $('dailies'); list.replaceChildren();
  for (const d of state) {
    const li = el(document, 'li', 'daily' + (d.done ? ' done' : '') + (d.locked ? ' locked' : ''));
    const a = el(document, 'a', 'go'); a.setAttribute('href', d.href);
    const text = el(document, 'span', 'text');
    text.append(el(document, 'b', 'what', t('d_' + d.slug)), el(document, 'span', 'game', gameName(d.slug, lang())));
    const mark = el(document, 'span', 'mark', d.done ? '✓' : ''); mark.setAttribute('aria-hidden', 'true');
    const status = d.locked ? t('locked', { n: num(GRAPEVINE_DAILY_AT) })
      : d.done ? [t('done'), d.best ? t('best', { v: t(d.best[0], { n: num(d.best[1]) }) }) : ''].filter(Boolean).join(' · ') : t('notYet');
    text.append(el(document, 'span', 'status', status));
    a.append(mark, text, el(document, 'span', 'play', d.done ? t('playAgain') : t('play')));
    li.append(a); list.append(li);
  }
  // A gentle count of days played this week; no run to protect and no reminder to come back.
  $('streak').textContent = week > 1 ? t('week', { n: num(week) }) : week === 1 ? t('weekOne') : t('weekNone');
  $('streak').classList.toggle('on', week > 0);
}

function drawPulse() {
  const boards = $('boards'), feed = $('feed');
  boards.replaceChildren(); feed.replaceChildren();
  const off = pulseState === 'off';
  $('boardsOff').hidden = !off; $('lately').hidden = off; $('botNote').hidden = true;
  $('boards').setAttribute('aria-busy', String(pulseState === 'waiting'));
  if (!pulse) return;
  const ctx = { t, num, name: boardName, lang: lang(), now: Date.now(), mine };
  for (const b of pulse.boards) boards.append(renderBoard(document, b, ctx));
  if (!pulse.boards.length) boards.append(el(document, 'p', 'empty', t('first')));
  $('botNote').hidden = !pulse.boards.some(b => b.rows.some(r => r.bot)) && !pulse.feed.some(f => f.bot);
  for (const f of pulse.feed) feed.append(renderFeedItem(document, f, ctx));
  if (!pulse.feed.length) feed.append(el(document, 'li', 'empty', t('none')));
}

function drawNews() {
  const list = $('news'); list.replaceChildren();
  const date = new Intl.DateTimeFormat(lang(), { dateStyle: 'medium', timeZone: 'UTC' });
  for (const n of NEWS) {
    const li = el(document, 'li'), a = el(document, 'a', null, n.title[lang()] ?? n.title.en); a.setAttribute('href', n.href);
    const when = el(document, 'time', null, date.format(new Date(n.at))); when.setAttribute('datetime', n.at);
    li.append(a, el(document, 'span', 'line', n.text[lang()] ?? n.text.en), when); list.append(li);
  }
}

const drawFollow = () => $('followMore').replaceChildren(...renderFollow(document, t));

function draw() {
  document.title = t('title');
  apply();
  const day = pulse?.day ?? utcDay();
  $('date').textContent = dayDate(day);
  $('date').setAttribute('datetime', day);
  $('newAt').textContent = t('newAt', { time: nextAt() });
  $('lang').textContent = t('langCode'); $('lang').setAttribute('aria-label', t('switchLanguage')); $('lang').hidden = false;
  drawDailies(); drawPulse(); drawNews(); drawFollow(); clubs?.draw();
}

$('lang').addEventListener('click', () => {
  setLang(langs[(langs.indexOf(lang()) + 1) % langs.length]);
  const url = new URL(location.href); if (url.searchParams.has('lang')) { url.searchParams.delete('lang'); history.replaceState(history.state, '', url); }
  draw();
});
// Back from a game: the save may have changed.
addEventListener('pageshow', e => { if (e.persisted) { readDevice(); draw(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { readDevice(); drawDailies(); } });

readDevice(); draw();
// Friends' clubs (clubs.js): drawn in draw() as well, so they follow the language.
clubs = startClubs({ t, num });
fetchPulse().then(p => { pulse = p ? model(p) : null; pulseState = pulse ? 'on' : 'off'; drawPulse(); if (pulse?.day) $('date').textContent = dayDate(pulse.day); });

// For checks (experiments/kit/check/pages.mjs).
window.todayState = () => ({ lang: lang(), pulse: pulseState, streak: run, week, mine, dailies: state.map(d => ({ slug: d.slug, done: d.done, locked: d.locked, best: d.best })),
  boards: pulse ? pulse.boards.map(b => b.game) : [], feed: pulse ? pulse.feed.length : 0, clubs: clubs ? clubs.state() : null });
