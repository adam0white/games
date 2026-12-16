import { CARRY_PATH, NEW_ORIGIN, NONCE, OLD_ORIGIN } from './carry-protocol.js';
const MARK = 'kit:move:haul-attempted', PENDING = 'kit:move:haul-pending';
const WAIT = 1500, RETRY = 60 * 60 * 1000;
const OPT_OUTS = { off: 'hf-lab-recording-off', eventsOff: 'hf-lab-events-off:crumbwar' };

function target(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return null;
  let url;
  try { url = new URL(value, NEW_ORIGIN); } catch { return null; }
  if (url.origin !== NEW_ORIGIN ||
      !/^\/(haul(?:\/play)?|crumbwar(?:\/(?:feast|rush))?)\/(?:index\.html)?$/.test(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}

const bridge = (origin, params) => origin + CARRY_PATH + '#' + new URLSearchParams(params);

// Blocks lobby and game initialization only while the probe or the provisional navigation can still succeed.
export async function carryArena() {
  if (location.origin !== NEW_ORIGIN || window.top !== window) return;
  const to = target(location.pathname + location.search + location.hash);
  if (!to) return;
  try {
    const attempt = localStorage.getItem(MARK), now = Date.now();
    if (attempt === 'done' || (attempt && now - Number(attempt) < RETRY)) return;
    const nonce = crypto.randomUUID().replaceAll('-', '');
    localStorage.setItem(MARK, String(now));
    await new Promise(resolve => {
      let timer, canNavigate = true;
      const cancelNavigation = () => {
        canNavigate = false;
        clearTimeout(timer);
      };
      const finish = () => {
        cancelNavigation();
        window.removeEventListener('pagehide', cancelNavigation);
        window.removeEventListener('pageshow', restored);
        resolve();
      };
      const restored = event => { if (event.persisted) finish(); };
      window.addEventListener('pagehide', cancelNavigation);
      window.addEventListener('pageshow', restored);
      fetch(OLD_ORIGIN + CARRY_PATH, { method: 'HEAD', credentials: 'omit', cache: 'no-store',
        redirect: 'error', signal: AbortSignal.timeout(WAIT) }).then(ready => {
        if (!ready.ok || !canNavigate) return finish();
        sessionStorage.setItem(PENDING, JSON.stringify({ nonce, to }));
        timer = setTimeout(() => {
          try {
            window.stop();
            sessionStorage.removeItem(PENDING);
          } finally { finish(); }
        }, WAIT);
        location.replace(bridge(OLD_ORIGIN, { nonce, to }));
      }).catch(finish);
    });
  } catch { /* Storage or the old address is unavailable. Continue on this page. */ }
}

const post = (path, body) => fetch(path, { method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
  referrerPolicy: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(WAIT) });

async function issue(nonce) {
  let noGuest = true;
  for (const path of ['/haul/api/arena/', '/crumbwar/api/arena/haul/']) {
    const response = await post(path + 'carry-issue', { nonce });
    if (response.status === 200) return { token: (await response.json()).token };
    if (response.status === 401) noGuest = false;
    else if (response.status !== 204) return {};
  }
  return { noGuest };
}

export async function continueCarry(link) {
  const h = new URLSearchParams(location.hash.slice(1));
  const nonce = h.get('nonce') ?? '';
  if (location.origin === OLD_ORIGIN) {
    const to = target(h.get('to')) ?? '/haul/';
    link.href = NEW_ORIGIN + to;
    if (!NONCE.test(nonce)) return location.replace(link.href);
    const { token, noGuest } = await issue(nonce).catch(() => ({}));
    const params = { nonce, token: token ?? '', to };
    if (noGuest) params.noGuest = '1';
    try {
      for (const [flag, key] of Object.entries(OPT_OUTS)) {
        if (localStorage.getItem(key) === '1') params[flag] = '1';
      }
    } catch { params.optOutsFailed = '1'; }
    return location.replace(bridge(NEW_ORIGIN, params));
  }
  if (location.origin !== NEW_ORIGIN) return;
  let pending;
  try { pending = JSON.parse(sessionStorage.getItem(PENDING)); } catch { /* Storage is unavailable. */ }
  const to = target(pending?.to) ?? target(history.state?.to) ?? target(h.get('to')) ?? '/haul/';
  // Strip the token before redeeming. Keep the target in this history entry for reloads.
  history.replaceState({ to }, '', CARRY_PATH);
  link.href = NEW_ORIGIN + to;
  if (!NONCE.test(nonce) || nonce !== pending?.nonce) return location.replace(link.href);
  sessionStorage.removeItem(PENDING);
  let optOutsApplied = false;
  try {
    for (const [flag, key] of Object.entries(OPT_OUTS)) {
      if (h.get(flag) === '1') localStorage.setItem(key, '1');
    }
    // Match the global off switch in kit/lab.js. The Crumbwar-only flag leaves the shared lab state available to other games.
    if (h.get('off') === '1') {
      for (const key of ['hf-lab-player', 'hf-lab-player-from', 'hf-lab-privacy-override',
        'hf-lab-privacy-override:crumbwar', 'hf-lab-kit-queue']) localStorage.removeItem(key);
    }
    optOutsApplied = h.get('optOutsFailed') !== '1';
  } catch { /* Storage is unavailable. */ }
  try {
    const token = h.get('token');
    let complete = h.get('noGuest') === '1';
    if (token) {
      const redeem = () => post('/haul/api/arena/carry-redeem', { nonce, token });
      // Share the lobby's lock so another tab cannot create a guest while this request sets the cookie.
      const response = await (navigator.locks?.request('haul:guest', { signal: AbortSignal.timeout(WAIT) }, redeem) ?? redeem());
      complete = response.status === 204;
    }
    if (complete && optOutsApplied) localStorage.setItem(MARK, 'done');
  } catch { /* Leave the attempt eligible for a retry. */ }
  return location.replace(link.href);
}
