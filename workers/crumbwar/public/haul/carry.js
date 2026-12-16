import { CARRY_PATH, NEW_ORIGIN, NONCE, OLD_ORIGIN } from './carry-protocol.js';
const MARK = 'kit:move:haul-attempted', PENDING = 'kit:move:haul-pending';
const WAIT = 1500;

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

async function hasChanges() {
  // These games store their progress and settings in localStorage. Avoid loading the storage kit for a clean browser.
  const relevant = /^(haul[:.-]|crumbwar[:.-]|kit:lang$|hf-lab-(recording-off$|events-off:crumbwar$|privacy-override(?::crumbwar)?$))/;
  let found = false;
  for (let i = 0; i < localStorage.length && !found; i++) found = relevant.test(localStorage.key(i));
  if (!found) return false;
  const { collectSite, encodeSite, SENT } = await import('/kit/move.js');
  const sent = JSON.parse(localStorage.getItem(SENT) ?? 'null');
  return !sent || sent.d !== (await encodeSite(await collectSite())).digest;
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
    let timer;
    const move = Promise.race([hasChanges().catch(() => false),
      new Promise(resolve => { timer = setTimeout(resolve, WAIT, true); })]).finally(() => clearTimeout(timer));
    const [token, storage] = await Promise.all([issue(nonce).catch(() => ''), move]);
    return location.replace(bridge(NEW_ORIGIN, { nonce, token, move: storage ? '1' : '0', to }));
  }
  if (location.origin !== NEW_ORIGIN) return;
  let pending;
  try { pending = JSON.parse(sessionStorage.getItem(PENDING)); } catch { /* Storage is unavailable. */ }
  const to = target(pending?.to) ?? target(h.get('to')) ?? '/haul/';
  link.href = NEW_ORIGIN + to;
  if (!NONCE.test(nonce) || nonce !== pending?.nonce) return location.replace(link.href);
  sessionStorage.removeItem(PENDING);
  const token = h.get('token');
  if (token) {
    const redeem = async () => {
      const legacy = await post('/crumbwar/api/arena/haul/carry-redeem', { nonce, token });
      if (legacy.status === 409) await post('/haul/api/arena/carry-redeem', { nonce, token });
    };
    // Share the lobby's lock so another tab cannot create a guest while this request sets the cookie.
    await (navigator.locks?.request('haul:guest', { signal: AbortSignal.timeout(WAIT) }, redeem) ?? redeem()).catch(() => {});
  }
  return location.replace(h.get('move') === '1'
    ? `${NEW_ORIGIN}/move/#start=1&to=${encodeURIComponent(to)}` : link.href);
}
