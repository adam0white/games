// Registers the site's service worker (kit/sw.js, served at /sw.js; bead lab-wece) so pages and games played once
// open again without a connection, and links the web app manifest. Loaded by the root page, /today/ and /small/ only,
// never by a game: Lantern is frozen (docs/playtest/lantern-freeze.md), and one registration covers the whole site.
//
// Only on pocketpicnic.party. Never on play.adamwhite.work, whose move page unregisters service workers there
// (kit/move-page.js); the manifest is a 404 there too, so it is linked here, on the right host, and not in the HTML.
//
// Off by default (DEFAULT_ON): in Playwright WebKit, a page merely controlled by any service worker loads Lantern's
// files in full again instead of 304s, and Lantern is frozen for the stranger playtest. Until it is turned on, only a
// browser with localStorage kit:offline = '1' registers (the owners, and the checks). A browser driven by automation (the
// phone and move checks) also needs kit:offline:agent = '1'; then localhost counts as the second host too
// (kit/check/offline.mjs). With it off, a worker already registered by an opted-in browser is left as it is.
//
// After each load the page sends the worker the addresses it loaded; the worker copies those that have no copy.
//
// Rollback: set ON to false (and sw.js OFF to true): a page that loads this file then unregisters the site's worker.
const ON = true;
// Flip to true after the Lantern stranger playtest ends (bead filed by the coordinator); scripts/offline.test.mjs pins it.
export const DEFAULT_ON = false;
const HOST = 'pocketpicnic.party';
// Exported for the checks.
export const SCRIPT = '/sw.js', MANIFEST = '/manifest.webmanifest';

// localStorage, or null where the browser blocks it (reading the property itself throws a SecurityError then).
const storage = () => { try { return globalThis.localStorage; } catch { return null; } };
// The host may have the worker and the manifest: the second host, or localhost in a check.
export function siteHost(loc = globalThis.location, nav = globalThis.navigator, store = storage()) {
  let agent = false; try { agent = store?.getItem('kit:offline:agent') === '1'; } catch {}
  if (loc?.protocol !== 'https:' && loc?.hostname !== 'localhost') return false;
  if (nav?.webdriver === true && !agent) return false;
  return loc?.hostname === HOST || (agent && loc?.hostname === 'localhost');
}
export function allowed(loc = globalThis.location, nav = globalThis.navigator, store = storage(), on = DEFAULT_ON) {
  let optIn = false; try { optIn = store?.getItem('kit:offline') === '1'; } catch {}
  return siteHost(loc, nav, store) && (on || optIn);
}

async function run() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  if (!ON) {
    const reg = await sw.getRegistration('/');
    if (reg && new URL(reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || location.origin).pathname === SCRIPT) await reg.unregister();
    return;
  }
  if (!allowed()) return;
  await sw.register(SCRIPT, { scope: '/' });
  const reg = await sw.ready;
  const urls = [location.href, ...performance.getEntriesByType('resource').map(entry => entry.name)]
    .filter(url => { try { return new URL(url).origin === location.origin; } catch { return false; } });
  reg.active?.postMessage({ type: 'warm', page: location.href, urls: [...new Set(urls)] });
}

if (globalThis.document) {
  // The manifest names the root page as start_url; only the root page links it.
  if (siteHost() && location.pathname === '/' && !document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement('link'); link.rel = 'manifest'; link.href = MANIFEST; document.head.append(link);
  }
  const go = () => run().catch(() => {});
  // After load, so registering and copying never compete with the page's own first files.
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
