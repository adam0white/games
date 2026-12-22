// ACCOUNT_NEVER excludes both prefixes. Host moves copy each missing site key independently.
import { read, write } from '../kit/save.js';

export const AWARD = 'hub:acct:badge:', SEEN = 'hub:acct:badge-seen:';
export const IDS = [
  'first', 'run', 'runs-10', 'win', 'wins-10', 'wins-50', 'trio',
  'pocket-5', 'pocket-12', 'pocket-all', 'picnic', 'story', 'ending', 'library',
  'dish', 'dishes', 'feast', 'visit-3', 'visit-7', 'visit-30',
  'stickers-10', 'stickers-25', 'stickers-all', 'club', 'colony', 'garden', 'flock', 'band',
];

// Keep failed writes for this page, including the original time. A failed read isn't proof of absence.
const pending = new Map();
export function rememberBadges(ids, seen = false) {
  const now = String(Date.now());
  for (const id of ids) {
    if (!IDS.includes(id)) continue;
    if (!pending.has(AWARD + id)) pending.set(AWARD + id, now);
    if (seen) pending.set(SEEN + id, '1');
  }
  for (const [key, value] of pending) {
    try {
      if (localStorage.getItem(key) !== null || write(key, value)) pending.delete(key);
    } catch { /* retry on the next observation */ }
  }
  return pending.size === 0;
}

export function observedBadges() {
  const earned = new Set(), seen = new Set();
  for (const id of IDS) {
    const at = read(AWARD + id) ?? pending.get(AWARD + id);
    if (!/^[1-9]\d*$/.test(at) || !Number.isSafeInteger(Number(at))) continue;
    earned.add(id);
    if ((read(SEEN + id) ?? pending.get(SEEN + id)) === '1') seen.add(id);
  }
  return { earned, seen };
}
