// What the root page knows about this browser, read from storage and never sent anywhere: which games it has played (for
// the Continue row), and when it last opened the root page (for the line about what is new since then). No account and
// no id. Pure: the caller passes a store ({ text(key), json(key) }) and the time, so scripts/root-return.test.mjs runs
// it in Node. A reader never throws, and a save in a format it does not know reads as not played.
//
// The page keeps two visit times (hub:seen), the time each game was last pressed (hub:opened), and the visit streak
// approved on 2026-12-09 (hub:streak). It keeps no list of days.
//
// Evidence that a game was played, and where each format is written:
//   hub:results  { <slug>: { runs, wins, last, at, wonAt } }: kit/home.js homeResult (line 86), at the end of every run in a
//                game wrapped with home(): every small game in small/catalog.js and Body Defense. `at` is ms.
//   hub:opened   { <slug>: 'YYYY-MM-DD' | ms }: the small games' home writes the UTC day a game was opened from it
//                (small/marks.js markOpened). The root page writes the time a game link on it is pressed (openedNext,
//                below): ms for a main game, the small home's day form for a small game, so marks.js reads its own form.
//                kit/home.js homeStarted writes the UTC day when a run starts in a game wrapped with home() and the
//                game has no entry yet (2026-12-15), so a game reached by a direct link is not "New".
//                It can place a game in Continue, including games whose saves are on another origin.
//   Each main game's own save. The Fox Ate the Moon keeps a timestamp, Lantern a day.
//     lantern        the game's own newcomer test, negated (lantern/index.html 1828): lantern-tutorial (written when How to
//                    play starts, 1837), lantern-bank (a number, written at the end of every run, 2088) or lantern-night
//                    (written when a night is cleared, 2259); also lantern-daily { d } (Today's river, 2228, the form
//                    today/dailies.js reads) and lantern-best-endless > 0 (2236), both written at the end of a run.
//                    lantern-start is written on load and is not read.
//     ant-promotion  ant-promotion:v1 with a `stack` array (index.html 402: a new game writes the progress fields; a sound or
//                    look change writes only that preference, 295, and does not count).
//     kitchen        kitchen-save with served > 0 (main.js 758), day > 1 or tutorial: true (792). A save with only the
//                    defaults, which a settings change can write, does not count.
//     cinderhill     cinderhill:war:campaign { v: 1, done: { <mission>: … } } with a mission in done (war/main.js 903), or
//                    cinderhill:war:taught '1' (the tutorial finished). The guide flag also records skips.
//     defence        defence:prefs runs > 0 (main.js 558, at the end of a run), or a defence:campaign:v1 save. It also
//                    writes hub:results.
//     fox            fox:run:v1, including a first lesson with no parts completed. fox/main.js snapshot writes the wall
//                    time in ms inside the compressed book.
//   Lantern is frozen for a playtest: its keys are read here, and nothing under experiments/lantern/ changes.
import { saveSummary as foxSummary } from '../fox/compact.js';
import { today as dailies } from '../today/dailies.js';

export const RESULTS = 'hub:results', OPENED = 'hub:opened', SEEN = 'hub:seen', STREAK = 'hub:streak';
// A visit is a new one when the last was more than this long ago.
export const SEEN_GAP = 6 * 3600e3;
// The Continue row's length.
export const ROW = 4;

const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// A time in ms that could be real: after 2020 and finite. A time ahead of the clock (a phone whose clock moved back) is kept.
const ms = v => (typeof v === 'number' && Number.isFinite(v) && v > 1577836800000 ? v : null);
const json = (store, key) => { try { return store.json(key); } catch { return null; } };
const text = (store, key) => { try { const v = store.text(key); return typeof v === 'string' ? v : null; } catch { return null; } };
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Each reader gives { played, at } (at: ms or null), or null when the save says nothing.
export const SAVES = {
  lantern(store) {
    const bank = text(store, 'lantern-bank');
    const daily = obj(json(store, 'lantern-daily'));
    const played = text(store, 'lantern-tutorial') !== null || (bank !== null && bank.trim() !== '' && Number.isFinite(Number(bank))) || text(store, 'lantern-night') !== null
      || (daily !== null && typeof daily.d === 'string' && DAY.test(daily.d)) || num(text(store, 'lantern-best-endless')) > 0;
    // The last daily's day is the one time Lantern's saves hold: the start of that UTC day.
    return played ? { at: daily !== null ? openedAt(daily.d) : null } : null;
  },
  'ant-promotion'(store) {
    const s = obj(json(store, 'ant-promotion:v1'));
    return s && Array.isArray(s.stack) && s.stack.length ? { at: null } : null;
  },
  kitchen(store) {
    const s = obj(json(store, 'kitchen-save'));
    return s && (num(s.served) > 0 || num(s.day) > 1 || s.tutorial === true) ? { at: null } : null;
  },
  cinderhill(store, forSticker = false) {
    const c = obj(json(store, 'cinderhill:war:campaign')), done = c && c.v === 1 ? obj(c.done) : null;
    return (done && Object.keys(done).length) || text(store, 'cinderhill:war:taught') === '1'
      || (!forSticker && text(store, 'cinderhill:war:guided') === '1') ? { at: null } : null;
  },
  defence(store) {
    return num(obj(json(store, 'defence:prefs'))?.runs) > 0 || obj(json(store, 'defence:campaign:v1')) ? { at: null } : null;
  },
  fox(store) {
    const save = foxSummary(json(store, 'fox:run:v1'));
    return save ? { at: ms(save.at) } : null;
  },
};

// hub:opened's value as a time: ms as written by the root page, or the start of the UTC day the small home wrote.
export function openedAt(v) {
  if (typeof v === 'string' && DAY.test(v)) { const t = Date.parse(v + 'T00:00:00Z'); return Number.isFinite(t) ? t : null; }
  return ms(v);
}

// The games this browser has played, most recent first: those with a time (hub:results.at, hub:opened, a game's own),
// newest first. A game known only by its save has no time (most main games get one only from a press on the root page,
// and a player may reach them from /today/, a bookmark or the home screen), so it comes after the games with a time in
// the last RECENT days and before older ones: an old press never hides a game the player may be playing now. A time
// ahead of the clock counts as now, so a wrong clock or a bad value cannot pin a game first for good.
// games: [{ slug }] in catalog order (MAIN, then SMALL). Gives [{ slug, at }] (at null for a game known only by its
// save), at most n.
export const RECENT = 14 * 864e5;
export function playedGames(store, games, n = ROW, now = Date.now()) {
  return recentGames(store, games, n, now);
}
function recentGames(store, games, n, now, earned = null) {
  const results = obj(json(store, RESULTS)) ?? {}, opened = obj(json(store, OPENED)) ?? {};
  const out = [];
  games.forEach((game, i) => {
    try {
      const slug = game.slug, times = [];
      const r = Object.hasOwn(results, slug) ? obj(results[slug]) : null;
      const own = SAVES[slug]?.(store, earned !== null) ?? null, finished = num(r?.runs) > 0;
      const saved = earned && (earned.has(slug) || stickerSave(store, slug));
      if (earned && !(finished || own || saved)) return;
      if (r) times.push(ms(r.at));
      if (Object.hasOwn(opened, slug)) times.push(openedAt(opened[slug]));
      if (own) times.push(own.at);
      const known = times.filter(t => t !== null);
      if (known.length) out.push({ slug, at: Math.min(now, Math.max(...known)), i });
      else if (own || finished || saved || r?.last === 'started') out.push({ slug, at: null, i });
    } catch { /* this game reads as not played */ }
  });
  const band = g => (g.at === null ? 1 : now - g.at <= RECENT ? 0 : 2);
  out.sort((a, b) => band(a) - band(b) || (b.at ?? 0) - (a.at ?? 0) || a.i - b.i);
  return out.slice(0, n).map(({ slug, at }) => ({ slug, at }));
}

// The root page's marks use the same evidence as Continue, without its row limit.
export const playedAll = (store, games, now = Date.now()) => playedGames(store, games, games.length, now);

// More save formats used only by the sticker book. Party also passes in Pocket's progress and the daily saves.
const STORY_KEYS = {
  glance: ['glance-cast-local-v3'],
  murmur: ['murmur-week-v1', 'murmur-save-v1'],
  pass: ['pass-save', 'pass-save-journal-v1', 'pass-save-v1', 'pass-save-v2', 'pass-save-v3'],
  rope: ['games-rope.save.cast.v1'],
  stairwell: ['stairwell:notebook'],
};
function stickerSave(store, slug) {
  if (slug === 'haul') return num(text(store, 'haul:finished-casual')) > 0;
  return STORY_KEYS[slug]?.some(key => obj(json(store, key))) ?? false;
}
export const earnedGames = (store, games, earned = new Set(), now = Date.now()) => recentGames(store, games, games.length, now, earned);

export function stickerGames(store, games, progress) {
  const earned = new Set(progress);
  for (const d of dailies(store)) if (d.days.length) earned.add(d.slug);
  return earnedGames(store, games, earned);
}

// hub:opened after a press on the root page: the pressed game's time in ms, every other entry kept as it was. The small
// home writes a UTC day for the games opened from it (small/marks.js markOpened) and reads only whether an entry exists
// (openedOn), so a time is as good to it as a day. slugs: the catalog's slugs; a slug not in it changes nothing (null).
export function openedNext(raw, slug, { now, slugs }) {
  if (!slugs.includes(slug)) return null;
  const next = { ...(obj(raw) ?? {}) };
  next[slug] = now;
  return next;
}

// The visit rule. raw: what hub:seen holds ({ at, prev }, ms). A record older than SEEN_GAP, missing, unreadable or ahead
// of the clock starts a new visit: prev = the old at (when it was a real time before now), at = now. Gives the record and
// whether it must be written.
export function seenNext(raw, now) {
  const r = obj(raw), at = ms(r?.at), prev = ms(r?.prev);
  if (at !== null && at <= now && now - at <= SEEN_GAP) return { record: prev !== null && prev < at ? { at, prev } : { at }, write: false };
  return { record: at !== null && at < now ? { at: now, prev: at } : { at: now }, write: true };
}

// What changed since the last visit: the newest NEWS entry with `at` after prev, and how many more there are. null when
// there is no last visit or nothing is newer.
// The visit streak (owner, 2026-12-09: "Streaks are fine"; before that the page kept none). raw: what hub:streak holds,
// { last: 'YYYY-MM-DD', run }; day: this phone's own date now (localDay). The same day changes nothing; the day after
// last adds one; any other day (a gap, a clock moved back, an unreadable record) starts again at 1. It holds no list of
// days. The page says it only from two days on, and never warns that it is about to end.
export const localDay = (now = Date.now()) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nextDay = day => { const [y, m, d] = day.split('-').map(Number); return localDay(new Date(y, m - 1, d + 1).getTime()); };
export function streakNext(raw, day) {
  const r = obj(raw), last = typeof r?.last === 'string' && DAY.test(r.last) ? r.last : null, run = Number.isInteger(r?.run) && r.run > 0 ? Math.min(r.run, 9999) : 0;
  if (last === day && run) return { record: { last, run }, write: false };
  return { record: { last: day, run: last !== null && run && nextDay(last) === day ? run + 1 : 1 }, write: true };
}
export function newsSince(news, prev) {
  if (ms(prev) === null || !Array.isArray(news)) return null;
  const fresh = news.filter(e => Number.isFinite(Date.parse(e?.at)) && Date.parse(e.at) > prev).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return fresh.length ? { entry: fresh[0], more: fresh.length - 1 } : null;
}
