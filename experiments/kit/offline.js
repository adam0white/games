// Registers the site's service worker (kit/sw.js, served at /sw.js; bead lab-wece) so pages and games played once
// open again without a connection, and links the web app manifest. Loaded by the four rooms and /you/ (manifest only),
// never by a game: Lantern is frozen (docs/playtest/lantern-freeze.md), and one registration covers the whole site.
//
// Only on pocketpicnic.party. Never on play.adamwhite.work, whose move page unregisters service workers there
// (kit/move-page.js); the manifest is a 404 there too, so it is linked here, on the right host, and not in the HTML.
//
// On by default since 2026-12-10 (coordinator; docs/playtest/lantern-freeze.md). Lantern pages are then controlled by
// the worker, which leaves their requests alone (kit/sw.js has the one exception). A browser with localStorage kit:offline = '0' never
// registers, and a worker it registered before is unregistered on its next visit to a hub page. A browser driven by
// automation (the phone and move checks) also needs kit:offline:agent = '1'; then localhost counts as the second host
// too (kit/check/offline.mjs). If DEFAULT_ON goes back to false, only kit:offline = '1' registers.
//
// After each load a room sends the worker the addresses it loaded; the worker copies those that have no copy.
//
// Rollback: set ON to false (and sw.js OFF to true): a page that loads this file then unregisters the site's worker.
const ON = true;
// scripts/offline.test.mjs pins it.
export const DEFAULT_ON = true;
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
// This browser's own choice: '0' keeps the worker off, '1' turns it on while DEFAULT_ON is false.
const choice = store => { try { return store?.getItem('kit:offline') ?? null; } catch { return null; } };
export const optedOut = (store = storage()) => choice(store) === '0';
// On by default only in Chrome-family browsers (Chrome, Edge, Brave, Samsung Internet, Opera; Android and desktop).
// - Safari and every iOS browser (all WebKit): measured 2026-12-10 in real Safari, on a page a service worker controls,
//   even a worker with no fetch handler, Safari sends no If-None-Match, so every repeat load downloads every file in
//   full. Chrome and Firefox keep their 304s.
// - Firefox: check/offline.mjs firefox fails two steps (2026-12-10, not yet explained), so it is not on there either.
// Both stay opt-in (kit:offline = '1') until bead lab-wxtv: the worker revalidating its own copies, and the Firefox run.
export const byDefault = (nav = globalThis.navigator) => /(Chrome|Chromium)\//.test(String(nav?.userAgent ?? ''));
export function allowed(loc = globalThis.location, nav = globalThis.navigator, store = storage(), on = DEFAULT_ON) {
  const mine = choice(store);
  return siteHost(loc, nav, store) && mine !== '0' && ((on && byDefault(nav)) || mine === '1');
}

async function run() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  if (!ON || optedOut()) {
    const reg = await sw.getRegistration('/');
    if (reg && new URL(reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || location.origin).pathname === SCRIPT) await reg.unregister();
    // Unregistering keeps the copies; they go too (the cache names kit/sw.js uses).
    if (globalThis.caches) for (const name of await caches.keys()) if (name.startsWith('pp-offline-')) await caches.delete(name);
    return;
  }
  if (!allowed()) return;
  // A cached page still runs this module. Let the installed worker serve it without starting a registration offline.
  if (navigator.onLine === false) return;
  await sw.register(SCRIPT, { scope: '/' });
  const reg = await sw.ready;
  const urls = [location.href, ...performance.getEntriesByType('resource').map(entry => entry.name)]
    .filter(url => { try { return new URL(url).origin === location.origin; } catch { return false; } });
  reg.active?.postMessage({ type: 'warm', page: location.href, urls: [...new Set(urls)] });
}

// This browser's own choice, from the root page's Settings sheet: '1' keeps copies (also where they are not on by default,
// Safari and Firefox), '0' keeps none and deletes the ones there are. Acts at once.
export function setOffline(want, store = storage()) {
  try { store?.setItem('kit:offline', want ? '1' : '0'); } catch {}
  return run().catch(() => {});
}

// The worker is a classic script. scripts/offline.test.mjs checks this name against its CACHE.
export const OFFLINE_CACHE = 'pp-offline-v1';
// The worker stores navigation keys without a query. An index tells us nothing about the remaining files.
export function copiedGames(keys, origin, games) {
  const urls = new Set(keys.map(key => key.url));
  return games.filter(({ href }) => urls.has(origin + href) || urls.has(origin + href + 'index.html'));
}

export function manifestPage(loc, nav, store) {
  if (!siteHost(loc, nav, store)) return null;
  if (loc.pathname === '/you/') return 'you';
  return ['/', '/today/', '/small/', '/party/'].includes(loc.pathname) ? 'room' : null;
}

export function installKind(nav, { standalone, installed, offer }) {
  if (installed || standalone || nav.standalone) return null;
  if (offer) return 'prompt';
  const ua = nav.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
  return ios && /Version\/.*Safari\//.test(ua) && !/(?:CriOS|FxiOS|EdgiOS|OPiOS)\//.test(ua) ? 'ios' : null;
}

// Keep the one-use event in this room until a press in Settings. The sheet may already be open.
let offer = null, installed = false;
const standalone = globalThis.matchMedia?.('(display-mode: standalone)');
const changed = () => dispatchEvent(new Event('picnic-install'));
export const installEntry = () => installKind(navigator, { standalone: standalone?.matches, installed, offer });
export async function promptInstall() {
  if (installEntry() !== 'prompt') return;
  const current = offer;
  offer = null;
  changed();
  await current.prompt();
}

const page = globalThis.document && manifestPage(location, navigator);
if (page) {
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    if (page === 'room' && !installed) { offer = event; changed(); }
  });
  if (page === 'room') {
    addEventListener('appinstalled', () => { installed = true; offer = null; changed(); });
    standalone?.addEventListener?.('change', changed);
  }
  if (!document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement('link'); link.rel = 'manifest'; link.href = MANIFEST; document.head.append(link);
  }
}

// /you/ has no worker lifecycle, even on a host where the manifest is absent.
if (globalThis.document && location.pathname.split('/')[1] !== 'you') {
  const go = () => run().catch(() => {});
  // After load, so registering and copying never compete with the page's own first files.
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
