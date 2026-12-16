import { CARRY_PATH, NEW_ORIGIN, NONCE, OLD_ORIGIN } from './carry-protocol.js';
const MARK = 'kit:move:haul-attempted', PENDING = 'kit:move:haul-pending';
const WAIT = 1500;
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
    if (localStorage.getItem(MARK)) return;
    const nonce = crypto.randomUUID().replaceAll('-', '');
    localStorage.setItem(MARK, '1');
    const ready = await fetch(OLD_ORIGIN + CARRY_PATH, { method: 'HEAD', credentials: 'omit', cache: 'no-store',
      redirect: 'error', signal: AbortSignal.timeout(WAIT) });
    if (!ready.ok) return;
    sessionStorage.setItem(PENDING, JSON.stringify({ nonce, to }));
    await new Promise(resolve => {
      const timer = setTimeout(() => {
        window.stop();
        sessionStorage.removeItem(PENDING);
        resolve();
      }, WAIT);
      window.addEventListener('pagehide', () => clearTimeout(timer), { once: true });
      location.replace(bridge(OLD_ORIGIN, { nonce, to }));
    });
  } catch { /* Storage or the old address is unavailable. Continue on this page. */ }
}

const post = (path, body) => fetch(path, { method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
  referrerPolicy: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(WAIT) });

async function issue(nonce) {
  for (const path of ['/haul/api/arena/', '/crumbwar/api/arena/haul/']) {
    const response = await post(path + 'carry-issue', { nonce });
    if (response.ok && response.status !== 204) return (await response.json()).token;
    if (![204, 401].includes(response.status)) break;
  }
  return '';
}

export async function continueCarry(link) {
  const h = new URLSearchParams(location.hash.slice(1));
  const nonce = h.get('nonce') ?? '';
  // Remove the transfer token from the address bar before making another request.
  history.replaceState(null, '', CARRY_PATH);
  if (location.origin === OLD_ORIGIN) {
    const to = target(h.get('to')) ?? '/haul/';
    link.href = NEW_ORIGIN + to;
    if (!NONCE.test(nonce)) return location.replace(link.href);
    const token = await issue(nonce).catch(() => '');
    const params = { nonce, token, to };
    try {
      for (const [flag, key] of Object.entries(OPT_OUTS)) {
        if (localStorage.getItem(key) === '1') params[flag] = '1';
      }
    } catch { /* Storage is unavailable. */ }
    return location.replace(bridge(NEW_ORIGIN, params));
  }
  if (location.origin !== NEW_ORIGIN) return;
  let pending;
  try { pending = JSON.parse(sessionStorage.getItem(PENDING)); } catch { /* Storage is unavailable. */ }
  const to = target(pending?.to) ?? target(h.get('to')) ?? '/haul/';
  link.href = NEW_ORIGIN + to;
  if (!NONCE.test(nonce) || nonce !== pending?.nonce) return location.replace(link.href);
  sessionStorage.removeItem(PENDING);
  try {
    for (const [flag, key] of Object.entries(OPT_OUTS)) {
      if (h.get(flag) === '1') localStorage.setItem(key, '1');
    }
    // Match the global off switch in kit/lab.js. The Crumbwar-only flag leaves the shared lab state available to other games.
    if (h.get('off') === '1') {
      for (const key of ['hf-lab-player', 'hf-lab-player-from', 'hf-lab-privacy-override',
        'hf-lab-privacy-override:crumbwar', 'hf-lab-kit-queue']) localStorage.removeItem(key);
    }
  } catch { /* Storage is unavailable. */ }
  const token = h.get('token');
  if (token) {
    const redeem = () => post('/haul/api/arena/carry-redeem', { nonce, token });
    // Share the lobby's lock so another tab cannot create a guest while this request sets the cookie.
    await (navigator.locks?.request('haul:guest', { signal: AbortSignal.timeout(WAIT) }, redeem) ?? redeem()).catch(() => {});
  }
  return location.replace(link.href);
}
