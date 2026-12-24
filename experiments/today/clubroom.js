// A club room lists tables. The games still own their seats and connections.
import { CLUB_NAME } from '../kit/club.js';
import { TABLES } from './words.js';

// The member who set the table arrives as its host (host=1): seated at once, waiting for a friend. Each game takes host=1
// off its address, so a copied address is a guest's link.
export const ROOM_GAMES = [
  { g: 'pitch', href: (code, mine) => `/small/pitch/?room=${code}${mine ? '&host=1' : ''}` },
  { g: 'duel', href: (code, mine) => `/duel/?room=${code}${mine ? '&host=1' : ''}` },
  { g: 'pair', href: (code, mine) => `/pair/?room=${code}${mine ? '&host=1' : ''}` },
  { g: 'lantern-race', href: code => `/lantern/?mode=race&room=${code}` },
];

const labels = lang => ['clubAdjectives', 'clubAnimals'].map(key => TABLES[lang][key].split(' '));
const en = labels('en'), tr = labels('tr');
const index = i => Number.isInteger(i) && i >= 0 && i < 32;
const label = w => Array.isArray(w) && w.length === 2 && index(w[0]) && index(w[1]);
export function labelWords(w, lang) {
  const [adjective, animal] = lang === 'tr' ? tr : en;
  return label(w) ? adjective[w[0]] + ' ' + animal[w[1]] : '';
}

const validCode = code => typeof code === 'string' && /^[A-Z]{4}$/.test(code);
const game = g => ROOM_GAMES.some(item => item.g === g);
const time = n => Number.isSafeInteger(n) && n >= 0;
const net = () => ({ error: 'net' });

function checkedRoom({ name, members, day, rows, me, here, tables, now }) {
  if (!label(me) || !time(now) || !Array.isArray(here) || !Array.isArray(tables) ||
      typeof name !== 'string' || !Number.isInteger(members) || members < 1 || members > 30 ||
      typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(rows)) return net();
  return {
    name: name.slice(0, CLUB_NAME), members, day, me, now,
    // Scores are for the club's daily board, separate from the four games with tables.
    rows: rows.filter(r => r?.g === 'lantern-daily' && typeof r.n === 'string' && Number.isSafeInteger(r.s) && r.s >= 0)
      .slice(0, 30).map(({ g, n, s }) => ({ g, n: n.slice(0, 32), s })),
    here: here.filter(r => label(r?.w) && (r.me === undefined || r.me === true))
      .slice(0, 30).map(({ w, me }) => me ? { w, me } : { w }),
    tables: tables.filter(r => game(r?.g) && validCode(r.code) && label(r.w) && time(r.t) && r.t <= now &&
      (r.mine === undefined || r.mine === true)).slice(0, 6)
      .map(({ g, code, w, t, mine }) => mine ? { g, code, w, t, mine } : { g, code, w, t }),
  };
}

async function call(kind, { c, k }, fields, { fetcher = globalThis.fetch, ms = 5000 } = {}) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetcher('/lab-api/club/' + kind, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ c, k, ...fields }), signal: stop.signal,
    });
    let out;
    try { out = await res.json(); } catch {}
    if (res.status === 429) return { error: 'busy' };
    if (res.status === 503 && out?.error === 'rest') return { error: 'rest' }; // the month's room requests are used up (workers/lab-ai CLUB_ROOM.monthly)
    // As in club.js, a missing route must not retire the club.
    if ((res.status === 404 || res.status === 410) && out?.error === 'none') return { error: 'none' };
    if (res.status === 403 && out?.error === 'member') return { error: 'member' };
    if (res.status === 409 && out?.error === 'many') return { error: 'many' };
    if (res.status !== 200 || !out || out.error) return net();
    if (kind === 'room') return checkedRoom(out);
    return out.ok === true ? { ok: true } : net();
  } catch { return net(); } finally { clearTimeout(timer); }
}

export function roomRead(club, opts = {}) {
  return call('room', club, opts.quiet ? { q: true } : {}, opts);
}
export async function setTable(club, g, code, opts) {
  return game(g) && validCode(code) ? call('table', club, { g, code }, opts) : net();
}
export async function removeTable(club, code, opts) {
  return validCode(code) ? call('untable', club, { code }, opts) : net();
}
