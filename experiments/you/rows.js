// The list on /you/ (2026-12-10, owner's screenshot of about 55 rows): one row per game by its real name, and one row for
// everything else the account keeps (the site's settings, saves of retired pages, anything this page has no name for).
// Pure functions; you.js draws them. The account still keeps and syncs every group on its own: folding is display only.

import { slugOf } from '../experiments/catalog.js';

/** The slug of the one folded row. Not a group slug (those never hold a space). */
export const OTHER = 'other saved data';

/**
 * slug -> name in the page's language, from kit/games.json ({ slug, name }), the small games' list (SMALL: { slug,
 * name: { en, tr } }) and the main games' list (MAIN: [address, title, line, { trTitle }]). The two catalogues win over
 * games.json, which is English only.
 */
export function gameNames({ games = [], small = [], main = [] } = {}, lang = 'en') {
  const names = {};
  for (const g of games) if (g?.slug && g.name) names[g.slug] = g.name;
  for (const [address, title, , facts] of main) {
    const slug = slugOf(String(address ?? ''));
    if (slug) names[slug] = (lang === 'tr' && facts?.trTitle) || title;
  }
  for (const g of small) if (g?.slug && g.name) names[g.slug] = g.name[lang] ?? g.name.en;
  return names;
}

const latest = list => list.reduce((m, t) => (Number.isFinite(t) && (m === null || t > m) ? t : m), null);

/**
 * groups: { slug: { t } } (the record's groups). Returns { rows: [{ slug, name, t }] sorted by name, other: { slug: OTHER,
 * slugs, t } or null }. A group is a row when it has a name; the rest fold into `other`, whose time is the latest of them.
 */
export function rowsOf(groups, names, lang = 'en') {
  const rows = [], folded = [];
  for (const [slug, g] of Object.entries(groups ?? {})) {
    if (names[slug]) rows.push({ slug, name: names[slug], t: Number.isFinite(g?.t) ? g.t : null });
    else folded.push([slug, g?.t]);
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, lang));
  const other = folded.length ? { slug: OTHER, slugs: folded.map(([s]) => s), t: latest(folded.map(([, t]) => t)) } : null;
  return { rows, other };
}

/** Names for a line that lists groups ("waiting", "not kept", ...): each game once, every folded group as `other`. */
export function labelsOf(slugs, names, other) {
  const out = [];
  for (const slug of slugs) { const label = names[slug] ?? other; if (!out.includes(label)) out.push(label); }
  return out;
}

/** "Dec 10, 1:49 AM" ("10 Ara 01:49"): month, day and time, with the year only when it is not this year. */
export function shortWhen(ms, lang, now = Date.now(), { timeZone } = {}) {
  const year = d => new Intl.DateTimeFormat('en', { year: 'numeric', timeZone }).format(d);
  const same = year(new Date(ms)) === year(new Date(now));
  return new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', ...(same ? {} : { year: 'numeric' }), hour: lang.startsWith('tr') ? '2-digit' : 'numeric', minute: '2-digit', timeZone }).format(new Date(ms));
}
