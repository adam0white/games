// An open game page that the account just wrote over (review round three, 2026-12-10, H1b). When /you/ brings the
// account's copy of a game in, kit/account.js sets TOOK to { slug, at } in this browser. Every other tab of the site
// gets a `storage` event for it; a tab showing that game still holds its old state in memory and would write it back
// on its next save. This file reloads such a tab so the game reads the copy just written, and drops every storage
// write the page makes on the way out first (several games save from their pagehide or hide handlers, which run during
// the reload). IndexedDB writes are not stopped.
//
// It imports nothing, so loading it costs one small request and adds no kit code to a game. Game pages load it with
// their own script tag; Lantern does not (another thread owns that page), so Lantern relies on the sync rule alone.
// The key name is the same as account-sync.js TOOK (scripts/account-sync.test.mjs checks the two).
export const TOOK = 'hub:acct:took';

/**
 * Starts listening (once per page). A page belongs to the game when its path has the game's slug as one segment.
 * A tab the phone suspended, or a page kept in the back-forward cache, may not get the storage event; when it is shown
 * again it reads the marker itself and reloads if the take came after the page loaded.
 */
export function watchTakes(win = globalThis) {
  if (win.accountTakeWatch) return;
  win.accountTakeWatch = true;
  const loadedAt = Number.isFinite(win.performance?.timeOrigin) ? win.performance.timeOrigin : Date.now();
  let gone = false;
  const check = (text, newer) => {
    if (gone || !text) return;
    let mark = null;
    try { mark = JSON.parse(text); } catch { return; }
    const slug = mark?.slug;
    if (typeof slug !== 'string' || !slug || !win.location.pathname.split('/').includes(slug)) return;
    if (newer && !(Number(mark.at) > loadedAt)) return;
    gone = true;
    const proto = win.Storage.prototype;
    proto.setItem = proto.removeItem = proto.clear = () => {};
    win.location.reload();
  };
  win.addEventListener('storage', event => { if (event.key === TOOK) check(event.newValue, false); });
  const look = () => { try { check(win.localStorage.getItem(TOOK), true); } catch { /* storage blocked */ } };
  win.addEventListener('pageshow', look);
  win.addEventListener('visibilitychange', () => { if (win.document?.visibilityState !== 'hidden') look(); });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') watchTakes(window);
