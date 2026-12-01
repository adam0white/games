// Mark a link a player shares from inside a game, so the anonymous visit count (visit.js, src/visit.mjs) can tell a
// friend's link from the rest: withSrc(url) puts src=friend in its query (bead lab-96f, 2026-11-30).
//
//   import { withSrc } from '../kit/friend.js';
//   withSrc('https://play.adamwhite.work/lantern/?dare=k2j9x.412.5')  → '...?dare=k2j9x.412.5&src=friend'
//   withSrc('https://play.adamwhite.work/haul/#invite=abc')           → '...haul/?src=friend#invite=abc'
//
// Use it on links a player sends to someone else, and nowhere else. A link that already carries a src gets friend in its
// place (a player who arrived from ?src=hn and shares the page is sending a friend's link), once. The rest of the address
// is kept byte for byte: the query is edited as text, not through URLSearchParams, which would turn ?daily into
// ?daily= and re-encode other values. The fragment stays after the query. An empty string stays empty (dareLink gives ''
// for a bad dare). This file imports nothing and sends nothing, so any page may import it.
export const FRIEND = 'friend';

export function withSrc(url, src = FRIEND) {
  const s = String(url ?? '');
  if (!s) return s;
  const at = s.indexOf('#'), head = at < 0 ? s : s.slice(0, at), hash = at < 0 ? '' : s.slice(at);
  const q = head.indexOf('?'), path = q < 0 ? head : head.slice(0, q);
  const mark = 'src=' + encodeURIComponent(src);
  let placed = false;
  const parts = [];
  for (const part of (q < 0 ? '' : head.slice(q + 1)).split('&')) {
    if (!part) continue;
    if (part.split('=')[0] === 'src') { if (!placed) { parts.push(mark); placed = true; } continue; }
    parts.push(part);
  }
  if (!placed) parts.push(mark);
  return `${path}?${parts.join('&')}${hash}`;
}
