// Words in the player's language. A game keeps one table per language and asks for a string by key.
//   import { words } from '/kit/i18n.js';
//   const { t, lang, apply, setLang, langs } = words({
//     en: { play: 'Play', left: '{n} left' },
//     tr: { play: 'Oyna', left: '{n} kaldı' },
//   });
//   button.textContent = t('play');  hud.textContent = t('left', { n: 3 });
//   apply();                          // fills every element that has data-i18n="key" (text), data-i18n-aria="key"
//                                     // (aria-label) or data-i18n-title="key" (title); call again after setLang
// Which language: on a page reached by Back or Forward the remembered choice, else ?lang=tr on the address (remembered), else the one the player chose with setLang, else the first of the
// browser's languages that the game has a table for, else English. `en` is the fallback for a key a table lacks, and the
// key itself is returned when English lacks it too, so a missing string is visible and never throws.
//   lang()         the language in use, e.g. 'tr'
//   setLang('tr')  switch and remember; returns the language now in use. The game redraws its own text afterwards.
//   langs          the languages the game has tables for, English first
//   t.plural(n, one, other)  picks a key by count for languages that need it (English: 1 is `one`)
//   t.count('left', n, vars)  the count message by the language's own plural rule (Intl.PluralRules): 'left.one',
//                 'left.few' and so on when the table in use has that form, else 'left'. {n} is n unless vars gives it
//                 (a formatted number). English needs only 'left.one'; Turkish needs none.
//   t.day('2026-12-01')  a calendar-day key as the language writes it ('Dec 1', '1 Ara'), never shifted across midnight
// ?lang=xx is a test language: every string comes back bracketed and about 40% longer, in the language in use, so text
// that skips t() and boxes too tight for a longer language show up. It is never saved, and lang() names the real language.
// The choice is one key for every game, 'kit:lang', so a player who picks Turkish in one game has it in all of them.
import { read, write } from './save.js';

const KEY = 'kit:lang';
const short = code => String(code || '').toLowerCase().split('-')[0];
export const textOf = (tables, lang, key) => tables[lang]?.[key] ?? tables.en?.[key] ?? key;

function updateLangQuery(lang) {
  try {
    const u = new URL(location.href);
    if (!u.searchParams.has('lang') || u.searchParams.get('lang') === lang) return;
    u.searchParams.set('lang', lang);
    history.replaceState(history.state, '', u);
  } catch { /* the language still holds for this visit */ }
}

export function words(tables) {
  const langs = ['en', ...Object.keys(tables).filter(l => l !== 'en')];
  const has = l => Object.prototype.hasOwnProperty.call(tables, l);
  let current = 'en';
  let pluralRules, dayFormat;
  const pick = () => {
    let asked = null, back = false;
    try { asked = short(new URLSearchParams(location.search).get('lang')); } catch { /* no address outside a page */ }
    // Reached by Back or Forward, the address is an old one: a language chosen since then on another page wins over it.
    try { back = performance.getEntriesByType('navigation')[0]?.type === 'back_forward'; } catch { /* no timing outside a page */ }
    const saved = short(read(KEY));
    if (back && saved && has(saved)) {
      // The address is corrected too, so a reload, or a link copied from it, keeps the language on screen.
      if (asked && asked !== saved) updateLangQuery(saved);
      return saved;
    }
    if (asked && has(asked)) { write(KEY, asked); return asked; }
    if (saved && has(saved)) return saved;
    const prefs = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
    return prefs.map(short).find(has) ?? 'en';
  };
  current = pick();
  let pseudo = false;
  try { pseudo = new URLSearchParams(location.search).get('lang') === 'xx'; } catch { /* no address outside a page */ }
  const setDoc = () => { if (typeof document !== 'undefined') document.documentElement.lang = current; };
  setDoc();

  function t(key, vars) {
    const s = textOf(tables, current, key);
    const out = vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;
    return pseudo && typeof out === 'string' ? `[${out}${'·'.repeat(Math.ceil(out.length * 0.4))}]` : out;
  }
  t.plural = (n, one, other) => t(current === 'en' && n === 1 ? one : other, { n });
  t.count = (key, n, vars) => {
    let form = key;
    try { form = `${key}.${(pluralRules ??= new Intl.PluralRules(current)).select(Number(n))}`; } catch { /* no plural rules: the plain key */ }
    return t(Object.hasOwn(tables[current] || {}, form) ? form : key, { n, ...vars });
  };

  t.day = key => {
    try {
      dayFormat ??= new Intl.DateTimeFormat(current, { month: 'short', day: 'numeric', timeZone: 'UTC' });
      return dayFormat.format(new Date(`${key}T00:00:00Z`));
    } catch { return String(key); }
  };

  function apply(root = document) {
    for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
    for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  }
  function setLang(l) {
    l = short(l);
    if (has(l)) {
      if (current !== l) { pluralRules = dayFormat = undefined; current = l; }
      write(KEY, l); setDoc();
      if (!pseudo) updateLangQuery(l);
    }
    return current;
  }
  return { t, lang: () => current, setLang, apply, langs };
}
