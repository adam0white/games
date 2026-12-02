// Words in the player's language and the chosen theme. The kit picks the language; the theme table is asked first,
// then the shared one. A missing key falls back to English, then to the key itself, so a gap is visible and never throws.
import { words } from '../kit/i18n.js';
import { THEME_IDS, THEMES, COMMON } from './themes.js';

const base = words(COMMON);
export const { lang, setLang } = base;
let current = THEME_IDS[0];

export function setTheme(id) {
  if (THEME_IDS.includes(id)) current = id;
  return current;
}
export const theme = () => current;

export function t(key, vars) {
  const table = THEMES[current];
  const s = table[lang()]?.[key] ?? table.en[key];
  if (s === undefined) return base.t(key, vars);
  return vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;
}

export function apply(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
}

// A number takes a singular noun in Turkish. English picks the plural from the count.
export function unit(key, n) {
  const units = THEMES[current].units;
  if (lang() === 'tr') return units.tr[key];
  const [one, many = one] = units.en[key];
  return n === 1 ? one : many;
}
