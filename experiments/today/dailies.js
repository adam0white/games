// The games with a date-seeded daily, and what this device has done in each: read from each game's own save, never
// written. Pure: the caller passes a store ({ json(key) }) and the time, so scripts/today.test.mjs can run it in Node.
//
// Each reader follows the writer code in its game (read 2026-11-30); the day is the game's own day. Most games key by
// the UTC date, so everyone gets the same puzzle at the same moment. Grapevine and Night Vine key by the phone's own date.
// A save in a format a reader does not know reads as not played; a reader never throws (today() catches).
//
// Read, and what "done" means there:
//   lantern     lantern-daily { d, s }: this phone's best on Today's river, written at the end of any daily run (index.html 1112)
//   grapevine   grapevine-save .daily { <local day>: stars }: villages solved on their own day; locked until village 25 (DAILY_AT)
//   harvest     harvest-save .daily { <UTC day>: wheat kept }: written at the end of a daily field (main.js 277)
//   flock       night-flock-2:daily { date, stars }: stars is a bit mask (1, 2, 4), written on a win only (main.js 197)
//   vine        night-vine:garden .daily { date: <local day>, stars }: written on a win (main.js 152)
//   sling       sling-save .days { <UTC day>: { seeds, seconds, score } }: a finished daily garden (main.js 384)
//   night-bells night-bells:daily { v: 1, day, plays, best }: plays counts runs of the day's peal (main.js 152)
//   face shift  wild2-face-shift:daily { v: 1, day, best }: written at the end of a daily booth (main.js 70)
//   pour        wild-pour:daily { v: 1, day, off, spilled }: written on a won pour only (daily.js)
// Not read yet (their dailies exist; their saves were not traced): Borrowed Time, Alibi, Paper Pitch, Splitlight,
// Podwire, Saltplate, Carbon Cabinet, Firefly Ring, Thankful Garden, Follow Me.
export const utcDay = (now = new Date()) => new Date(now).toISOString().slice(0, 10);
export const localDay = (now = new Date()) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const dayBefore = day => new Date(Date.parse(day + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const int = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
const daysOf = map => Object.keys(obj(map) ?? {}).filter(k => DAY.test(k));
const bits = n => (n & 1) + (n >> 1 & 1) + (n >> 2 & 1);
// Grapevine's daily opens once village 25 is cleared (grapevine/index.html DAILY_AT, the parrot's first village).
export const GRAPEVINE_DAILY_AT = 25;

// slug: the game's folder (its name comes from the catalogs); href: where Play goes; zone: 'utc' or 'local'.
// read(store, day) gives { done, best: [wordKey, n] | null, days: [past days with a result], locked? }.
export const DAILIES = [
  { slug: 'lantern', href: '/lantern/?daily=1', zone: 'utc', read(store, day) {
    const r = obj(store.json('lantern-daily')); if (!r || !DAY.test(r.d)) return { done: false, best: null, days: [] };
    return { done: r.d === day, best: r.d === day ? ['points', int(r.s)] : null, days: [r.d] };
  } },
  { slug: 'grapevine', href: '/grapevine/', zone: 'local', read(store, day) {
    const s = obj(store.json('grapevine-save')) ?? {}, daily = obj(s.daily) ?? {}, late = obj(s.dailyLate) ?? {};
    const locked = !(int(s.opened) > GRAPEVINE_DAILY_AT || Object.keys(daily).length || Object.keys(late).length);
    const n = int(daily[day]);
    return { done: n > 0, best: n > 0 ? ['stars', Math.min(3, n)] : null, days: daysOf(daily).filter(k => int(daily[k]) > 0), locked };
  } },
  { slug: 'harvest', href: '/harvest/', zone: 'utc', read(store, day) {
    const d = obj(obj(store.json('harvest-save'))?.daily) ?? {};
    const has = Object.hasOwn(d, day) && Number.isFinite(Number(d[day]));
    return { done: has, best: has ? ['kept', int(d[day])] : null, days: daysOf(d) };
  } },
  { slug: 'flock', href: '/flock/', zone: 'utc', read(store, day) {
    const r = obj(store.json('night-flock-2:daily')); if (!r || !DAY.test(r.date)) return { done: false, best: null, days: [] };
    return { done: r.date === day, best: r.date === day ? ['stars', bits(int(r.stars))] : null, days: [r.date] };
  } },
  { slug: 'vine', href: '/vine/', zone: 'local', read(store, day) {
    const r = obj(obj(store.json('night-vine:garden'))?.daily); const date = typeof r?.date === 'string' ? r.date.slice(0, 10) : '';
    if (!DAY.test(date)) return { done: false, best: null, days: [] };
    return { done: date === day, best: date === day ? ['stars', Math.min(3, int(r.stars))] : null, days: [date] };
  } },
  { slug: 'sling', href: '/sling/', zone: 'utc', read(store, day) {
    const d = obj(obj(store.json('sling-save'))?.days) ?? {}, r = obj(d[day]);
    return { done: !!r, best: r && Number.isFinite(r.score) ? ['points', int(r.score)] : null, days: daysOf(d) };
  } },
  { slug: 'night-bells', href: '/small/night-bells/', zone: 'utc', read(store, day) {
    const r = obj(store.json('night-bells:daily')); if (!r || r.v !== 1 || !DAY.test(r.day) || !(int(r.plays) > 0)) return { done: false, best: null, days: [] };
    return { done: r.day === day, best: r.day === day ? ['points', int(r.best)] : null, days: [r.day] };
  } },
  { slug: 'wild2-face-shift', href: '/small/wild2-face-shift/', zone: 'utc', read(store, day) {
    const r = obj(store.json('wild2-face-shift:daily')); if (!r || r.v !== 1 || !DAY.test(r.day)) return { done: false, best: null, days: [] };
    return { done: r.day === day, best: r.day === day && Number.isFinite(r.best) ? ['points', int(r.best)] : null, days: [r.day] };
  } },
  { slug: 'wild-pour', href: '/small/wild-pour/', zone: 'utc', read(store, day) {
    const r = obj(store.json('wild-pour:daily')); if (!r || r.v !== 1 || !DAY.test(r.day)) return { done: false, best: null, days: [] };
    return { done: r.day === day, best: null, days: [r.day] };
  } },
];

// Every daily as this device stands now. Each game is read on its own day.
export function today(store, now = new Date()) {
  const days = { utc: utcDay(now), local: localDay(now) };
  return DAILIES.map(d => {
    let r; try { r = d.read(store, days[d.zone]); } catch { r = null; }
    return { slug: d.slug, href: d.href, zone: d.zone, done: false, best: null, days: [], locked: false, ...(r ?? {}) };
  });
}

// ---------- the device streak ----------
// Days in a row on which this device finished or played any daily. The days are UTC days, the boards' day: a game that
// keys by the phone's date counts on the UTC day /today/ saw it done. `today:days` keeps what /today/ has seen
// ({ v: 1, days: [...] }, newest 60), because several games keep only their latest day.
export const DAYS_KEY = 'today:days';
export function knownDays(saved) {
  const s = obj(saved); return Array.isArray(s?.days) ? s.days.filter(d => typeof d === 'string' && DAY.test(d)) : [];
}
// The days to keep after this visit: what was kept, every UTC-keyed day the games remember, and today when any daily
// shows done now. Pure.
export function mergeDays(kept, state, day) {
  const all = new Set(kept);
  for (const d of state) {
    if (d.zone === 'utc') for (const k of d.days) if (k <= day) all.add(k);
    if (d.done) all.add(day);
  }
  return [...all].sort().slice(-60);
}
// How many of the last seven days (today and the six before) have a daily played. This is what the page shows: a
// gentle count, never a run to protect (owner rule, 2026-11-30: social play yes, compulsion loops no).
export function weekCount(days, day) {
  const set = new Set([...days].map(d => (d > day ? day : d)));
  let at = day, n = 0;
  for (let i = 0; i < 7; i++) { if (set.has(at)) n++; at = dayBefore(at); }
  return n;
}
// This device's own best on each shared table, where its game keeps one: Lantern's endless best (lantern-best-endless, a
// number), today's river (lantern-daily, only for this UTC day) and today's garden (sling-save .days[<UTC day>].score, the
// score Sling's Share posts). Others are left out.
export function myBests(store, day) {
  const out = {};
  const endless = Number(store.json('lantern-best-endless'));
  if (Number.isFinite(endless) && endless > 0) out.lantern = Math.floor(endless);
  const d = obj(store.json('lantern-daily'));
  if (d && d.d === day && int(d.s) > 0) out['lantern-daily'] = int(d.s);
  const g = obj(obj(obj(store.json('sling-save'))?.days)?.[day]);
  if (g && int(g.score) > 0) out['sling-daily'] = int(g.score);
  return out;
}
// Days in a row ending today, or ending yesterday while today is still open. A day later than today (a clock moved
// back) counts as today.
export function streak(days, day) {
  const set = new Set([...days].map(d => (d > day ? day : d)));
  let at = set.has(day) ? day : dayBefore(day), n = 0;
  while (set.has(at)) { n++; at = dayBefore(at); }
  return n;
}
