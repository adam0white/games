// One reload when a page opened during a deploy got files from two releases (bead lab-h0mn: right after a deploy the
// live Fox page threw "F.gainGoal is not a function"). Module files keep their names from release to release, so a page
// can start with a new main.js and an old text.js. scripts/build.mjs puts this file first in every experiment page that
// loads a module, with the page's commit in data-commit. It is a plain script, so it runs before any module.
// It acts only when all of these hold: an error nothing caught, or a script of this site that did not load, in the
// first START ms of the page; /kit/build.json names another commit, or one merged less than RECENT ms ago; and this tab
// did not reload for this reason in the last RECENT ms. Any other fault stays as it is.
(() => {
  const START = 20_000, RECENT = 45 * 60_000, KEY = 'kit:fresh:at';
  const page = document.currentScript?.dataset.commit;
  if (!page) return;
  let asked = false;
  const failed = async event => {
    const script = event.target instanceof HTMLScriptElement ? event.target : null;
    const ours = address => { try { return new URL(address, location.href).origin === location.origin; } catch { return false; } };
    if (script ? !ours(script.src) : event instanceof ErrorEvent ? !ours(event.filename) : !(event.reason instanceof Error)) return;
    if (asked || performance.now() > START) return;
    asked = true;
    try {
      const now = Date.now(), last = Number(sessionStorage.getItem(KEY) ?? 0);
      if (now - last < RECENT) return;
      const build = await (await fetch('/kit/build.json', { cache: 'no-store', credentials: 'omit' })).json();
      if (build.commit === page && !(now - Date.parse(build.committed) < RECENT)) return;
      sessionStorage.setItem(KEY, String(now)); // first, so that without session storage there is no reload at all
      location.reload();
    } catch { /* offline, or no session storage: the page stays as it is */ }
  };
  addEventListener('error', failed, true);
  addEventListener('unhandledrejection', failed);
})();
