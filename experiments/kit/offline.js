// Registers the site's service worker (kit/sw.js, served at /sw.js; bead lab-wece) so pages and games played once
// open again without a connection. Loaded by the root page, /today/ and /small/ only, never by a game: Lantern is
// frozen (docs/playtest/lantern-freeze.md), and one registration covers the whole site.
//
// Only on pocketpicnic.party. Never on play.adamwhite.work, whose move page unregisters service workers there
// (kit/move-page.js). Not in a browser driven by automation (the phone and move checks) unless localStorage
// kit:offline:agent is '1'; then also on localhost, which kit/check/offline.mjs uses as the second host.
//
// The page that registers is not controlled by the worker on this load, so it sends the worker the addresses of the
// files it loaded, which are copied at once.
//
// Rollback: set ON to false (and sw.js OFF to true): a page that loads this file then unregisters the site's worker.
const ON = true;
const HOST = 'pocketpicnic.party';
// Exported for the checks.
export const SCRIPT = '/sw.js';

export function allowed(loc = globalThis.location, nav = globalThis.navigator, store = globalThis.localStorage) {
  let agent = false; try { agent = store?.getItem('kit:offline:agent') === '1'; } catch {}
  if (loc?.protocol !== 'https:' && loc?.hostname !== 'localhost') return false;
  if (nav?.webdriver === true && !agent) return false;
  return loc?.hostname === HOST || (agent && loc?.hostname === 'localhost');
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
  const controlled = !!sw.controller;
  await sw.register(SCRIPT, { scope: '/' });
  if (controlled) return;
  const reg = await sw.ready;
  const urls = [location.href, ...performance.getEntriesByType('resource').map(entry => entry.name)]
    .filter(url => { try { return new URL(url).origin === location.origin; } catch { return false; } });
  reg.active?.postMessage({ type: 'warm', page: location.href, urls: [...new Set(urls)] });
}

if (globalThis.document) {
  const go = () => run().catch(() => {});
  // After load, so registering and copying never compete with the page's own first files.
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
