// The site's name, in one place (2026-12-01). The root page shows it above "Pick a game" and in the tab title
// ("Pick a game · Pocket Picnic Party"); the not-found page (src/notfound.mjs) uses it too. Candidates and the judge's votes are in
// experiments/all/NOTES.md ("Site name"); to rename the site, change these two strings and the root page's <title>.
// One name in every language (owner, 2026-12-22: "don't translate to other languages, use as is across"); it was 'Cep Pikniği' in Turkish.
export const SITE_NAME = Object.freeze({ en: 'Pocket Picnic Party', tr: 'Pocket Picnic Party' });
export const siteName = lang => SITE_NAME[lang] ?? SITE_NAME.en;
export const privacyHref = lang => lang === 'tr' ? '/about/#gizlilik' : '/about/#privacy';

export const visitRead = key => { try { return sessionStorage.getItem(key); } catch { return null; } };
export const visitWrite = (key, value) => { try { sessionStorage.setItem(key, value); } catch { /* the page still works */ } };

// On a room change, give the destination a chance to paint its first real frame before the browser starts the
// crossfade. Release the static page after a short wait if the entry module or one of its imports is slow.
// Browsers without render blocking continue to draw as usual. Direct visits have no transition to wait for.
const entries = globalThis.document?.querySelectorAll?.('script[blocking="render"]');
if (entries?.length) {
  const release = () => { for (const entry of entries) entry.removeAttribute('blocking'); };
  if (document.referrer && new URL(document.referrer).origin === location.origin) setTimeout(release, 200);
  else release();
}

// The head and the room read the same selection, before either draws a card.
export function picnicSelection(search, state, read = visitRead) {
  const query = new URLSearchParams(search);
  const featured = typeof state === 'string' ? state : state?.featured;
  const savedLook = state?.picnicLook ?? read('hub:picnic:look');
  return {
    // Earlier entries held only the card and kept any filter in the address.
    who: query.get('who') ?? state?.picnicWho ?? (featured ? 'all' : read('hub:picnic:who')) ?? 'all',
    slug: query.get('g') ?? featured ?? read('hub:picnic:game'),
    look: ['list', 'trailer'].includes(savedLook) ? savedLook : null,
    explicitGame: query.has('g'),
    explicitWho: query.has('who'),
  };
}

// The Picnic head asks for the first card's picture in the stored look. A filtered or restored deck can start elsewhere.
if (globalThis.document?.querySelector?.('script[data-preload-game]')) {
  let list = false;
  try { list = localStorage.getItem('all:set:look') === 'list'; } catch {}
  const { who, slug, look, explicitGame } = picnicSelection(location.search, history.state);
  if (explicitGame || history.state?.picnicLook) list = !explicitGame && look === 'list';
  if (who === 'all' && (list || !slug || slug === 'lantern')) {
    const p = '/all/previews/lantern', link = document.createElement('link');
    link.rel = 'preload'; link.as = 'image'; link.fetchPriority = 'high'; link.href = p + '.webp';
    link.imageSrcset = `${p}-s.webp 200w, ${p}-m.webp 320w, ${p}.webp 640w` + (list ? '' : `, ${p}-l.webp 960w`);
    link.imageSizes = list ? '(min-width: 700px) 120px, 84px' : '(min-width: 700px) 512px, 94vw';
    document.head.append(link);
  }
}
