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
// After each load the page sends the worker the addresses it loaded; the worker copies those that have no copy.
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

async function bounded(work, ms = 15000) {
  let timer;
  try {
    return await Promise.race([work, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Offline worker timed out')), ms);
    })]);
  } finally { clearTimeout(timer); }
}

async function register() {
  const sw = navigator.serviceWorker;
  const reg = await bounded(sw.register(SCRIPT, { scope: '/' }));
  if (!reg.active) await bounded(sw.ready);
  if (!reg.active || !allowed()) throw new Error('Offline worker unavailable');
  return reg;
}

export let cleanupFailed = false;
async function run() {
  if (!siteHost()) return;
  const sw = navigator.serviceWorker;
  if (!sw) return;
  if (!ON || optedOut()) {
    cleanupFailed = true;
    const reg = await bounded(sw.getRegistration('/'));
    const worker = reg?.active || reg?.installing || reg?.waiting;
    if (worker && new URL(worker.scriptURL).pathname === SCRIPT) {
      if (!reg.active) await bounded(sw.ready);
      await request(reg, { type: 'shutdown' });
      if (!await bounded(reg.unregister())) throw new Error('Offline worker still registered');
    }
    // Also remove orphaned copies when no registration remains.
    if (globalThis.caches) for (const name of await caches.keys()) {
      if (name.startsWith('pp-offline-') && !await caches.delete(name)) throw new Error('Offline cleanup failed');
    }
    cleanupFailed = false;
    return;
  }
  if (!allowed()) return;
  // A cached page can use its active worker without registering offline.
  if (navigator.onLine === false) {
    if (!(await bounded(sw.getRegistration('/')))?.active) throw new Error('Offline worker unavailable');
    return;
  }
  const reg = await register();
  const urls = [location.href, ...performance.getEntriesByType('resource').map(entry => entry.name)]
    .filter(url => { try { return new URL(url).origin === location.origin; } catch { return false; } });
  reg.active.postMessage({ type: 'warm', page: location.href, urls: [...new Set(urls)] });
}

// Keep the existing preference key. Settings can retry a failed registration or cleanup.
export async function setOffline(want, store = storage()) {
  const previous = choice(store);
  store.setItem('kit:offline', want ? '1' : '0');
  if (allowed() !== want) throw new Error('Offline preference unavailable');
  try { await run(); } catch (error) {
    // A failed opt-in should not silently turn copying on at the next visit.
    // Keep an opt-out even when cleanup fails so the next visit retries it.
    if (want && choice(store) === '1') {
      if (previous == null) store.removeItem('kit:offline');
      else store.setItem('kit:offline', previous);
    }
    throw error;
  }
}

// Catch the browser's one-use offer before the lazy Settings sheet opens. No storage or recording.
let offer = null, installed = false;
export function installKind(nav = navigator, standalone = globalThis.matchMedia?.('(display-mode: standalone)').matches) {
  if (installed || standalone || nav.standalone) return null;
  if (offer) return 'prompt';
  const ua = nav.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
  return ios && /Version\/.*Safari\//.test(ua) && !/(?:CriOS|FxiOS|EdgiOS|OPiOS)\//.test(ua) ? 'ios' : null;
}
export async function promptInstall() {
  if (installKind() !== 'prompt') return;
  const current = offer; offer = null;
  await current.prompt();
}

export const copiesAvailable = () => ON && siteHost() && !!navigator.serviceWorker;
async function request(reg, message, retry = message.type !== 'keep') {
  const sw = navigator.serviceWorker, active = reg.active;
  if (!active || new URL(active.scriptURL).pathname !== SCRIPT) throw new Error('Offline worker unavailable');
  const { port1, port2 } = new MessageChannel();
  let changed;
  try {
    const answer = await bounded(new Promise((resolve, reject) => {
      // The previous v1 worker understands warm only. On upgrade it becomes
      // redundant even when the registering page has no controller yet.
      changed = () => { if (reg.active && reg.active !== active) resolve(null); };
      if (retry) {
        sw.addEventListener('controllerchange', changed);
        active.addEventListener('statechange', changed);
      }
      port1.onmessage = ({ data }) => data ? resolve(data) : reject(new Error('Copy unavailable'));
      active.postMessage(message, [port2]);
    }), message.type === 'keep' ? 120000 : 15000);
    if (answer) return answer;
  } finally {
    if (retry) {
      sw.removeEventListener('controllerchange', changed);
      active.removeEventListener('statechange', changed);
    }
    port1.close();
  }
  if (message.type !== 'shutdown' && !allowed()) throw new Error('Offline disabled');
  return request(reg, message, false);
}

export async function copies(href) {
  if (!copiesAvailable() || !allowed()) throw new Error('Offline disabled');
  let reg = await bounded(navigator.serviceWorker.getRegistration('/'));
  if (!reg?.active && allowed() && navigator.onLine !== false) reg = await register();
  if (!reg?.active) throw new Error('Offline worker unavailable');
  if (!allowed()) throw new Error('Offline disabled');
  return request(reg, { type: href ? 'keep' : 'inventory', href });
}

if (globalThis.document && siteHost() && ['/', '/today/', '/party/', '/small/', '/you/'].includes(location.pathname)) {
  const room = location.pathname !== '/you/';
  const changed = () => dispatchEvent(new Event('picnic-install'));
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    if (room) { offer = event; changed(); }
  });
  if (!document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement('link'); link.rel = 'manifest'; link.href = MANIFEST; document.head.append(link);
  }
  // /you/ allows no workers in its CSP. Only rooms have a Settings sheet.
  if (room) {
    addEventListener('appinstalled', () => { installed = true; offer = null; changed(); });
    const go = () => run().catch(() => {});
    // After load, so registering and copying never compete with the page's own first files.
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  }
}
