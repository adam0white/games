// The version check at join, shared by the Worker, the page and the tests. PROTO (config.js) names what the page
// and the server must agree on: the wire format and the shared constants. See DECISIONS.md, "Version check".

import { REPEATED_LAG_CODE } from './config.js';

// The first lag timeout permits one resume. A second within 30 seconds ends the session.
export function lagCloseCode(session) {
  const now = Date.now();
  if (now < session.lagRetryUntil) return REPEATED_LAG_CODE;
  session.lagRetryUntil = now + 30_000;
  return 4004;
}

// The Worker closes a socket with this code when the page is not the version it serves. The page then reloads once.
export const UPDATE_CODE = 4005;
// The named room on a friend's invite has no seat for another player.
export const ROOM_FULL_CODE = 4009;
// Both games stop reconnecting on a budget close, even when the reason is missing.
export const BUDGET_CODE = 4030;
export const isBudgetReason = reason => reason === 'budget-day' || reason === 'budget-month';
function budgetDetail(raw) {
  if (raw?.[0] !== '{') return null;
  try { return JSON.parse(raw); } catch { return null; }
}
export function budgetUntil(raw) {
  return budgetDetail(raw)?.until ?? null;
}
export function budgetClose(code, raw) {
  const reason = budgetDetail(raw)?.reason ?? raw;
  if (isBudgetReason(reason)) return reason;
  return code === BUDGET_CODE ? 'budget-day' : null;
}
// A room refuses a join from a Worker of another protocol with this status. The Worker then asks for another room.
export const STALE_ROOM_STATUS = 421;
// Rooms from before rooms reported a protocol ran protocol 1: PROTO was 1 from the first commit until this check.
export const LEGACY_PROTO = 1;

// What the Worker does with a page that sent `sent` (the raw query value, or null). The page and the Worker are
// deployed together, so a page whose number differs from the Worker's is not the page the Worker now serves, in
// either direction (a deploy or a rollback). A reload fetches the right one. A page from before this check sends
// nothing; it is let through, and its own WELCOME check reloads it if the protocol changed.
export function pageVerdict(sent, own) {
  if (sent === null || sent === undefined || sent === '') return 'legacy';
  return Number(sent) === own ? 'ok' : 'reload';
}

// At most one reload for an update per minute. If the reload brings back the same page (a cache, or two versions
// served side by side), the second ask is refused and the page shows a message instead of looping. If storage
// cannot be written, no reload happens at all, because the guard would not hold.
export function mayReload(store, now, key = 'crumbwar:reloadAt', within = 60_000) {
  let last = 0;
  try { last = Number(store?.getItem(key)) || 0; } catch {}
  if (now - last < within && now >= last) return false;
  try {
    store.setItem(key, String(now));
    if (Number(store.getItem(key)) !== now) return false;
  } catch { return false; }
  try { store.setItem('crumbwar:updated', '1'); } catch {}
  return true;
}

export function takeUpdateNotice(store) {
  try {
    if (store?.getItem('crumbwar:updated') !== '1') return false;
    store.removeItem('crumbwar:updated');
    return true;
  } catch { return false; }
}
