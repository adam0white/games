// The Today row on the root page (experiments/all/index.html, #today): the date, up to three dailies with ✓ when this
// device has done them, one line from the shared tables, and the way to /today/. Read-only: it writes nothing.
// The line names no player (owner, 2026-11-30): a count of people, and Today's river's best score or the bots' par
// ("Beat the bot's 738 on today's river").
// Without the pulse (offline, or the server down) the line is left out and nothing else changes. It follows the root
// page's language: hub.js switches with kit/i18n.js, which sets <html lang>, and this row listens for that.
import { words } from '../kit/i18n.js';
import { readJson } from '../kit/save.js';
import { TABLES } from './words.js';
import { today as dailiesNow, dailyDateKey, utcDay, utcDate, withLang } from './dailies.js';
import { model, fetchPulse, el } from './pulse.js';
import { artFrame, fillArt } from './art.js';

// The words of the one-line way to /today/ when this browser has played a daily (topLine, below). They live here, not in
// words.js, because only this row says them. The Turkish has not been read by a native speaker.
export const TOP = {
  // Short, so the line stays one line beside the games' count at 320 px with a filter on, in both languages (pages.mjs today).
  en: { topSome: 'Dailies: {n} done' },
  tr: { topSome: 'Bugün: {n} oynandı' },
};
const { t, lang, setLang } = words({ en: { ...TABLES.en, ...TOP.en }, tr: { ...TABLES.tr, ...TOP.tr } });
const box = typeof document === 'undefined' ? null : document.getElementById('today');
// The one-line way to /today/ on a phone's first screen, beside the games' count (all/index.html #todayTop).
const top = typeof document === 'undefined' ? null : document.getElementById('todayTop');
let pulse = null, shownDay;
// Tonight's three small games (three.js, which reads small/marks.js): loaded after the first draw, then one chip
// after the dailies' chips: "Three tonight" and a mark per game (★ won, ✦ moved forward, ○ opened, · not yet).
let three = null;

// Lantern first, then dailies this device has played, then the rest in list order; never a locked one.
export function pickChips(state, n = 3) {
  const open = state.filter(d => !d.locked);
  const first = open.filter(d => d.slug === 'lantern'), played = open.filter(d => d.slug !== 'lantern' && (d.done || d.days.length));
  const rest = open.filter(d => !first.includes(d) && !played.includes(d));
  return [...first, ...played, ...rest].slice(0, n);
}

// The one-line way to /today/ on a phone's first screen (#todayTop). A browser that has done a daily today sees how many:
// every open daily counts, not only the row's three chips, so a daily just finished always shows (a count "of 3" read
// "0 of 3" after a fourth daily, and "all done" with five more open). Otherwise the plain words. No streak, no day count.
export function topLine(state, chips, tr) {
  const n = state.filter(d => !d.locked && d.done).length;
  return (n ? tr('topSome', { n }) : tr('dailies')) + ' →';
}

export function stripLine(p, tr, num) {
  if (!p) return '';
  const parts = [];
  if (p.people) parts.push(tr('stripPeople', { n: num(p.people) }));
  if (p.top) parts.push(tr(p.top.bot ? 'stripPar' : 'stripBest', { board: tr('d_lantern'), s: num(p.top.s) }));
  return parts.join(' · ');
}

function draw() {
  if (!box) return;
  const now = new Date();
  shownDay = dailyDateKey(now);
  const num = n => new Intl.NumberFormat(lang()).format(n);
  // The UTC day, as on /today/: the boards and most dailies change at 00:00 UTC.
  const date = utcDate(lang(), { weekday: 'short', day: 'numeric', month: 'short' });
  const head = el(document, 'span', 'ts-head'); head.append(el(document, 'b', null, t('title')), el(document, 'span', 'ts-date', date));
  const chips = el(document, 'span', 'ts-chips');
  const state = dailiesNow({ json: k => readJson(k, null) }, now), picked = pickChips(state);
  for (const d of picked) {
    const c = el(document, 'span', 'ts-chip' + (d.done ? ' done' : ''));
    // The game's small drawing (today/art.js): a picture only, so the chip's words stay what a screen reader hears.
    c.append(artFrame(document, d.slug, 'chip-art'));
    if (d.done) { const m = el(document, 'span', 'ts-mark', '✓'); m.setAttribute('aria-hidden', 'true'); c.append(m, el(document, 'span', 'sr', t('done') + ': ')); }
    c.append(el(document, 'span', null, t('d_' + d.slug)));
    chips.append(c);
  }
  if (three && !three.stale()) { try {
    const now3 = three.threeNow(), c = el(document, 'span', 'ts-three' + (now3.done === 3 ? ' done' : ''));
    const marks = el(document, 'span', 'ts-mark', now3.marks); marks.setAttribute('aria-hidden', 'true');
    c.append(el(document, 'span', null, three.threeWord(lang(), 'tonight')), marks, el(document, 'span', 'sr', ` ${now3.done} / 3`)); chips.append(c);
  } catch { /* the row without the chip */ } }
  const line = el(document, 'span', 'ts-pulse', stripLine(pulse, t, num));
  box.replaceChildren(head, chips, line, el(document, 'span', 'ts-more', t('stripMore') + ' →'));
  // The link's own text is its name: no aria-label, so a screen reader hears the dailies and the line too.
  box.removeAttribute('aria-label');
  // From the Turkish page, /today/ opens in Turkish too.
  box.setAttribute('href', withLang('/today/', lang()));
  // The drawings after the first paint: the Trailer's picture comes first.
  setTimeout(() => fillArt(box), 300);
  if (top) { top.textContent = topLine(state, picked, t); top.setAttribute('href', withLang('/today/', lang())); }
}
// A page kept open (or brought back) past midnight UTC asks for the new day's pulse.
function loadPulse() {
  fetchPulse().then(p => { if (p) { pulse = model(p); draw(); } });
}
function refresh() {
  if (pulse?.day && pulse.day !== utcDay()) { pulse = null; loadPulse(); }
  draw();
}

if (box) {
  draw();
  new MutationObserver(() => { if (document.documentElement.lang !== lang()) { setLang(document.documentElement.lang); draw(); } })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  loadPulse();
  setTimeout(() => import('./three.js').then(m => { three = m; draw(); }).catch(() => {}), 600);
  setInterval(() => { if (dailyDateKey() !== shownDay) refresh(); }, 30e3);
}
