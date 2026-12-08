// The site's name, in one place (2026-12-01). The root page shows it above "Pick a game" and in the tab title
// ("Pick a game · Pocket Picnic Party"); the not-found page (src/notfound.mjs) uses it too. Candidates and the judge's votes are in
// experiments/all/NOTES.md ("Site name"); to rename the site, change these two strings and the root page's <title>.
export const SITE_NAME = Object.freeze({ en: 'Pocket Picnic Party', tr: 'Cep Pikniği' });
export const siteName = lang => SITE_NAME[lang] ?? SITE_NAME.en;
