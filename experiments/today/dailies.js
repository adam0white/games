// The games with a date-seeded daily, and what this device has done in each: read from each game's own save, never
// written. Pure: the caller passes a store ({ json(key) }) and the time, so scripts/today.test.mjs can run it in Node.
//
// Each reader follows the writer code in its game (read 2026-11-30); the day is the game's own day. Most games key by
// the UTC date, so everyone gets the same puzzle at the same moment. Grapevine and Night Vine keyed by the phone's own date
// until kit/daily.js SHARED_DAY_FROM and by the UTC date from then on (zone 'local' below means exactly that).
// A save in a format a reader does not know reads as not played; a reader never throws (today() catches).
//
// One rule for a filled plate (playtest, 2026-12-23): the daily gave a result, which is a win or a score above zero. A run left
// untouched fills none, except in Lantern, where the boat drifts and scores by itself. `done` says that; `days` still lists every day with a run, because a sticker is given for playing.
// Read, and what is written there:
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
import { sharedDay, lineZone } from '../kit/daily.js';
import { read } from '../kit/save.js';
import { validBest } from '../small/wild-pour/daily.js';   // the pour's own check of a kept result

export const utcDay = (now = new Date()) => new Date(now).toISOString().slice(0, 10);
export const localDay = (now = new Date()) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const dailyDateKey = (now = new Date()) => `${utcDay(now)}:${localDay(now)}`;
export const dayBefore = day => new Date(Date.parse(day + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const int = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
const daysOf = map => Object.keys(obj(map) ?? {}).filter(k => DAY.test(k));
const bits = n => (n & 1) + (n >> 1 & 1) + (n >> 2 & 1);
// Grapevine's daily opens once village 25 is cleared (grapevine/index.html DAILY_AT, the parrot's first village).
export const GRAPEVINE_DAILY_AT = 25;

// slug: the game's folder (its name comes from the catalogs); href: where Play goes, ?daily=1 opening the game's daily
// itself (each game handles it, 2026-11-30); zone: 'utc' or 'local'.
// read(store, day) gives { done, best: [wordKey, n] | null, days: [past days with a result], locked?, seen? }. A locked daily
// (the game opens it later) keeps its place and links to the game itself. seen: this device has a save for the game at all.
export const DAILIES = [
  { slug: 'lantern', href: '/lantern/?daily=1', zone: 'utc', read(store, day) {
    const r = obj(store.json('lantern-daily')); if (!r || !DAY.test(r.d)) return { done: false, best: null, days: [] };
    return { done: r.d === day, best: r.d === day ? ['points', int(r.s)] : null, days: [r.d] };
  } },
  { slug: 'grapevine', href: '/grapevine/?daily=1', zone: 'local', read(store, day) {
    const save = obj(store.json('grapevine-save')), s = save ?? {}, daily = obj(s.daily) ?? {}, late = obj(s.dailyLate) ?? {};
    const locked = !(int(s.opened) > GRAPEVINE_DAILY_AT || Object.keys(daily).length || Object.keys(late).length);
    const n = int(daily[day]);
    return { done: n > 0, best: n > 0 ? ['stars', Math.min(3, n)] : null, days: daysOf(daily).filter(k => int(daily[k]) > 0), locked, seen: !!save };
  } },
  // Harvest shows Today's field once day 1 has a star (harvest/main.js menu, starsOf(1) > 0).
  { slug: 'harvest', href: '/harvest/?daily=1', zone: 'utc', read(store, day) {
    const save = obj(store.json('harvest-save')), d = obj(save?.daily) ?? {};
    const has = Object.hasOwn(d, day) && Number.isFinite(d[day]);   // as harvest/main.js reads it: null is not a result
    const locked = !(Array.isArray(save?.stars) && int(save.stars[0]) > 0) && !daysOf(d).length;
    return { done: has && int(d[day]) > 0, best: has ? ['kept', int(d[day])] : null, days: daysOf(d), locked, seen: !!save };
  } },
  { slug: 'flock', href: '/flock/?daily=1', zone: 'utc', read(store, day) {
    const r = obj(store.json('night-flock-2:daily')); if (!r || !DAY.test(r.date)) return { done: false, best: null, days: [] };
    return { done: r.date === day, best: r.date === day ? ['stars', bits(int(r.stars))] : null, days: [r.date] };
  } },
  { slug: 'vine', href: '/vine/?daily=1', zone: 'local', read(store, day) {
    const r = obj(obj(store.json('night-vine:garden'))?.daily); const date = typeof r?.date === 'string' ? r.date.slice(0, 10) : '';
    if (!DAY.test(date)) return { done: false, best: null, days: [] };
    return { done: date === day, best: date === day ? ['stars', Math.min(3, int(r.stars))] : null, days: [date] };
  } },
  { slug: 'sling', href: '/sling/?daily=1', zone: 'utc', read(store, day) {
    // A day's result as sling/main.js keeps it: seeds a whole number above 0, seconds finite, score a whole number.
    const d = obj(obj(store.json('sling-save'))?.days) ?? {}, ok = v => Number.isInteger(v?.seeds) && v.seeds > 0 && Number.isFinite(v.seconds) && v.seconds >= 0 && Number.isInteger(v.score);
    const r = ok(obj(d[day])) ? d[day] : null;
    return { done: !!r, best: r ? ['points', int(r.score)] : null, days: daysOf(d).filter(k => ok(obj(d[k]))) };
  } },
  { slug: 'night-bells', href: '/small/night-bells/?daily=1', zone: 'utc', read(store, day) {
    const r = obj(store.json('night-bells:daily')); if (!r || r.v !== 1 || !DAY.test(r.day) || !(int(r.plays) > 0)) return { done: false, best: null, days: [] };
    // The game scores the calm it is left in, so an untouched peal still has points: a ring struck or a win is the result. A save
    // without the count of rings keeps its plate.
    const rang = r.won === true || !Number.isFinite(r.rings) || r.rings > 0;
    return { done: r.day === day && rang, best: r.day === day ? ['points', int(r.best)] : null, days: [r.day] };
  } },
  { slug: 'wild2-face-shift', href: '/small/wild2-face-shift/?daily=1', zone: 'utc', read(store, day) {
    const r = obj(store.json('wild2-face-shift:daily')); if (!r || r.v !== 1 || !DAY.test(r.day) || !Number.isFinite(r.best)) return { done: false, best: null, days: [] };
    return { done: r.day === day && int(r.best) > 0, best: r.day === day ? ['points', int(r.best)] : null, days: [r.day] };
  } },
  { slug: 'wild-pour', href: '/small/wild-pour/?daily=1', zone: 'utc', read(store, day) {
    const r = obj(store.json('wild-pour:daily')); if (!r || !DAY.test(r.day) || !validBest(r, r.day)) return { done: false, best: null, days: [] };
    return { done: r.day === day, best: null, days: [r.day] };
  } },
];

// Every daily as this device stands now. Each game is read on its own day.
export function today(store, now = new Date()) {
  // A 'local' daily follows the phone's date only until kit/daily.js SHARED_DAY_FROM; from then on it is a UTC daily too.
  const days = { utc: utcDay(now), local: sharedDay(now) }, zoneOf = d => (d.zone === 'local' ? lineZone(now) : d.zone);
  return DAILIES.map(d => {
    let r; try { r = d.read(store, days[d.zone]); } catch { r = null; }
    return { slug: d.slug, href: d.href, zone: zoneOf(d), done: false, best: null, days: [], locked: false, seen: false, ...(r ?? {}) };
  });
}

// The page's day is the UTC day (the boards and most dailies change at 00:00 UTC), written in the reader's language.
export const utcDate = (lang, opts, now = new Date()) => new Intl.DateTimeFormat(lang, { ...opts, timeZone: 'UTC' }).format(now);

// words() attempts the write first. A failed write can leave an older choice readable.
// Keep the result with this document so Back and a refused history update cannot undo it.
const pending = new WeakMap();
export const unsavedLanguage = () => pending.get(globalThis.document);
export function rememberLanguage(lang, picked = false) {
  const explicit = picked || new URLSearchParams(location.search).get('lang')?.toLowerCase().split('-')[0] === lang;
  if (explicit && read('kit:lang') !== lang) pending.set(document, lang);
  else pending.delete(document);
}

// Game and room links have always carried Turkish. Only an unsaved choice adds English.
export function withLang(href, lang, { fromSmall = false } = {}) {
  const carry = lang === 'tr' || (lang === 'en' && unsavedLanguage() === lang);
  if (!carry && !fromSmall) return href;
  if (!href.startsWith('/') && !/^https?:\/\//i.test(href)) return href;
  const origin = globalThis.location?.origin ?? 'https://pocketpicnic.party';
  let url;
  try { url = new URL(href, origin); } catch { return href; }
  if (url.origin !== origin || url.hostname === 'play.adamwhite.work') return href;
  if (fromSmall) url.searchParams.set('from', 'small');
  if (carry) url.searchParams.set('lang', lang);
  return href.split(/[?#]/, 1)[0] + url.search + url.hash;
}

// No streak and no day tracking here (owner, 2026-11-30: no streaks, notifications or attention hooks; on 2026-12-09 the
// owner allowed a visit streak, which the root page keeps in hub:streak, experiments/all/played.js): only each daily's
// own ✓ and today's best. An old today:days key on a phone is left alone and never read.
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
