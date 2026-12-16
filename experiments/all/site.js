// The site's name, in one place (2026-12-01). The root page shows it above "Pick a game" and in the tab title
// ("Pick a game · Pocket Picnic Party"); the not-found page (src/notfound.mjs) uses it too. Candidates and the judge's votes are in
// experiments/all/NOTES.md ("Site name"); to rename the site, change these two strings and the root page's <title>.
export const SITE_NAME = Object.freeze({ en: 'Pocket Picnic Party', tr: 'Cep Pikniği' });
export const siteName = lang => SITE_NAME[lang] ?? SITE_NAME.en;

// The Picnic head asks for the first card's picture in the stored look. A filtered or restored deck can start elsewhere.
if (globalThis.document?.querySelector?.('script[data-preload-game]')) {
  let list = false;
  try { list = localStorage.getItem('all:set:look') === 'list'; } catch {}
  const filter = new URLSearchParams(location.search).get('who'), featured = history.state?.featured;
  if ((!filter || filter === 'all') && (list || !featured || featured === 'lantern')) {
    const p = '/all/previews/lantern', link = document.createElement('link');
    link.rel = 'preload'; link.as = 'image'; link.fetchPriority = 'high'; link.href = p + '.webp';
    link.imageSrcset = `${p}-s.webp 200w, ${p}-m.webp 320w, ${p}.webp 640w` + (list ? '' : `, ${p}-l.webp 960w`);
    link.imageSizes = list ? '(min-width: 700px) 120px, 84px' : '(min-width: 700px) 512px, 94vw';
    document.head.append(link);
  }
}
