// The human check (Cloudflare Turnstile) that a new guest passes once. The script loads only when the Arena asks
// for it, so returning guests and pages that never make a guest fetch nothing from Cloudflare.
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
export const ACTION = 'haul-guest';
const LOAD_MS = 12000, QUIET_MS = 25000, INTERACTIVE_MS = 120000;
let loading = null;

function load() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => { clearTimeout(timer); script.remove(); loading = null; reject(new Error('humanCheckBlocked')); };
    const timer = setTimeout(fail, LOAD_MS);
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => { clearTimeout(timer); window.turnstile ? resolve(window.turnstile) : fail(); };
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

// Resolves with a fresh single-use token. Rejects with Error('humanCheckBlocked') when the script cannot load, or
// Error('humanCheck') when the check errors, expires or times out. An aborted `signal` rejects with its reason, even
// while the script loads. Each call renders a new widget and removes it.
export async function humanToken({ container, sitekey, language, signal, onInteractive }) {
  signal?.throwIfAborted();
  const turnstile = await Promise.race([load(), new Promise((_, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
  })]);
  return new Promise((resolve, reject) => {
    let id, timer, settled = false;
    const finish = (settle, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { if (id !== undefined) turnstile.remove(id); } catch { /* already gone */ }
      container.hidden = true;
      settle(value);
    };
    const failed = () => { finish(reject, new Error('humanCheck')); return true; };
    signal?.addEventListener('abort', () => finish(reject, signal.reason), { once: true });
    const wait = ms => { clearTimeout(timer); timer = setTimeout(failed, ms); };
    container.hidden = false;
    wait(QUIET_MS);
    try {
      id = turnstile.render(container, {
        sitekey, action: ACTION, appearance: 'interaction-only', size: 'flexible',
        language: language || 'auto', retry: 'never', 'refresh-expired': 'never',
        callback: token => finish(resolve, token),
        'error-callback': failed,
        'expired-callback': failed,
        'timeout-callback': failed,
        'before-interactive-callback': () => { wait(INTERACTIVE_MS); onInteractive?.(); },
      });
    } catch { failed(); }
  });
}
