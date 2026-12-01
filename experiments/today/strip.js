// The Today row on the root page (experiments/all/index.html, #today): the date, up to three dailies with ✓ when this
// device has done them, one line from the shared tables, and the way to /today/. Read-only: it writes nothing.
// Without the pulse (offline, or the server down) the line is left out and nothing else changes. It follows the root
// page's language: hub.js switches with kit/i18n.js, which sets <html lang>, and this row listens for that.
import { words } from '../kit/i18n.js';
import { readJson } from '../kit/save.js';
import { TABLES } from './words.js';
import { today as dailiesNow, utcDay } from './dailies.js';
import { model, fetchPulse, el } from './pulse.js';

const { t, lang, setLang } = words(TABLES);
const box = typeof document === 'undefined' ? null : document.getElementById('today');
let pulse = null;

// Lantern first, then dailies this device has played, then the rest in list order; never a locked one.
export function pickChips(state, n = 3) {
  const open = state.filter(d => !d.locked);
  const first = open.filter(d => d.slug === 'lantern'), played = open.filter(d => d.slug !== 'lantern' && (d.done || d.days.length));
  const rest = open.filter(d => !first.includes(d) && !played.includes(d));
  return [...first, ...played, ...rest].slice(0, n);
}

export function stripLine(p, tr, num) {
  if (!p) return '';
  const parts = [];
  if (p.people) parts.push(p.people === 1 ? tr('stripOne') : tr('stripPeople', { n: num(p.people) }));
  if (p.top) parts.push(tr('stripTop', { n: p.top.n, s: num(p.top.s) }));
  return parts.join(' · ');
}

function draw() {
  if (!box) return;
  const num = n => new Intl.NumberFormat(lang()).format(n);
  const day = pulse?.day ?? utcDay();
  const date = new Intl.DateTimeFormat(lang(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));
  const head = el(document, 'span', 'ts-head'); head.append(el(document, 'b', null, t('title')), el(document, 'span', 'ts-date', date));
  const chips = el(document, 'span', 'ts-chips');
  for (const d of pickChips(dailiesNow({ json: k => readJson(k, null) }))) {
    const c = el(document, 'span', 'ts-chip' + (d.done ? ' done' : ''));
    if (d.done) { const m = el(document, 'span', 'ts-mark', '✓'); m.setAttribute('aria-label', t('done')); c.append(m); }
    c.append(el(document, 'span', null, t('d_' + d.slug)));
    chips.append(c);
  }
  const line = el(document, 'span', 'ts-pulse', stripLine(pulse, t, num));
  box.replaceChildren(head, chips, line, el(document, 'span', 'ts-more', t('stripMore') + ' →'));
  box.setAttribute('aria-label', t('stripLabel', { date }) + ' · ' + t('stripMore'));
}

if (box) {
  draw();
  new MutationObserver(() => { if (document.documentElement.lang !== lang()) { setLang(document.documentElement.lang); draw(); } })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  addEventListener('pageshow', e => { if (e.persisted) draw(); });
  fetchPulse().then(p => { if (p) { pulse = model(p); draw(); } });
}
