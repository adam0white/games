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
//                    cinderhill:war:taught '1' (the tutorial finished). The guide flag also records skips. Every finished
//                    match but an unfinished tutorial also writes hub:results (2026-12-24), so a Skirmish or a room counts.
//     defence        defence:prefs runs > 0 (main.js 558, at the end of a run), or a defence:campaign:v1 save. It also
//                    writes hub:results.
//     haul           haul:finished-casual > 0 (casual rounds). Every finished round, ranked too, also writes hub:results
//                    (2026-12-24).
//     fox            fox:run:v1, including a first lesson with no parts completed. fox/main.js snapshot writes the wall
//                    time in ms inside the compressed book.
//   Lantern is frozen for a playtest: its keys are read here, and nothing under experiments/lantern/ changes.
import { saveSummary as foxSummary } from '../fox/compact.js';
import { today as dailies } from '../today/dailies.js';
import { CAMPAIGN_KEY, marksTotal, readProgress } from '../defence/campaign.js';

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
const num = v => {
  const n = typeof v === 'number' || typeof v === 'string' ? Number(v) : 0;
  return Number.isFinite(n) ? n : 0;
};
const nonempty = v => Array.isArray(v) && v.length > 0;

// Picnic reads the same compressed book for Continue, the tour and stickers. Cache by the exact
// saved bytes, so a write (even in another window) invalidates the summary.
export function picnicStore(read, readJson) {
  let raw, summary;
  return { text: read, json: readJson, fox() {
    const next = read('fox:run:v1');
    if (next !== raw) {
      raw = next;
      try { summary = foxSummary(JSON.parse(raw)); } catch { summary = null; }
    }
    return summary;
  } };
}

// Each reader gives { played, at } (at: ms or null), or null when the save says nothing.
export const SAVES = {
  lantern(store, forSticker) {
    const bank = text(store, 'lantern-bank');
    const daily = obj(json(store, 'lantern-daily'));
    const practiced = forSticker ? num(text(store, 'lantern-tutor-at')) > 0 : text(store, 'lantern-tutorial') !== null;
    const played = practiced || (bank !== null && bank.trim() !== '' && Number.isFinite(Number(bank))) || (forSticker ? num(text(store, 'lantern-night')) > 1 : text(store, 'lantern-night') !== null)
      || (daily !== null && typeof daily.d === 'string' && DAY.test(daily.d)) || num(text(store, 'lantern-best-endless')) > 0;
    // The last daily's day is the one time Lantern's saves hold: the start of that UTC day.
    return played ? { at: daily !== null ? openedAt(daily.d) : null } : null;
  },
  'ant-promotion'(store, forSticker) {
    const s = obj(json(store, 'ant-promotion:v1'));
    const progressed = forSticker ? (nonempty(s?.stack) && s.stack.length > 1) || num(s?.xp) > 0 || nonempty(s?.trophies) || nonempty(s?.old) || num(s?.gens) > 0 : nonempty(s?.stack);
    return progressed ? { at: null } : null;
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
  defence(store, forSticker) {
    const prefs = () => obj(json(store, 'defence:prefs'));
    if (num(prefs()?.runs) > 0) return { at: null };
    if (!forSticker) return obj(json(store, CAMPAIGN_KEY)) ? { at: null } : null;
    const campaign = readProgress(text(store, CAMPAIGN_KEY), prefs, key => text(store, key));
    return campaign.runs > 0 || marksTotal(campaign) > 0 ? { at: null } : null;
  },
  fox(store, forSticker) {
    const save = store.fox ? store.fox() : foxSummary(json(store, 'fox:run:v1'));
    return save && (!forSticker || save.completed > 0) ? { at: ms(save.at) } : null;
  },
  // The three that came from Pocket on 2026-12-23, by the same evidence small/marks.js reads. Two Advisors: a season
  // finished, or one begun after the first (the page may write the first season before a move is made).
  advisors(store) {
    const save = ['v3', 'v2', 'v1'].map(v => obj(json(store, 'advisors:season:' + v))).find(Boolean), begun = Array.isArray(save?.seasons) ? save.seasons.length : 0;
    return num(obj(json(store, 'advisors:prefs'))?.seasons) > 0 || begun > 1 ? { at: null } : null;
  },
  pair: store => num(obj(json(store, 'pair:prefs'))?.games) > 0 ? { at: null } : null,
  // A day's flowers are kept under the phone's own date.
  thankful(store) {
    const days = obj(obj(json(store, 'thankful:v1'))?.days), grown = days ? Object.keys(days).filter(d => nonempty(days[d])).sort() : [];
    return grown.length ? { at: openedAt(grown.at(-1)) } : null;
  },
  haul: store => num(text(store, 'haul:finished-casual')) > 0 ? { at: null } : null,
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
// stories: slugs of story games whose saves are only in IndexedDB, found by the badge reader (badge-sheet.js).
export function playedGames(store, games, n = ROW, now = Date.now(), stories = []) {
  return recentGames(store, games, n, now, null, stories);
}
function recentGames(store, games, n, now, earned = null, stories = []) {
  const results = obj(json(store, RESULTS)) ?? {}, opened = obj(json(store, OPENED)) ?? {};
  const out = [];
  games.forEach((game, i) => {
    try {
      const slug = game.slug, times = [];
      const r = Object.hasOwn(results, slug) ? obj(results[slug]) : null;
      const own = SAVES[slug]?.(store, earned !== null) ?? null, finished = num(r?.runs) > 0;
      // A story game's own save (2026-12-24): one played before it reported its starts (kit/home.js homePlay) still gets its
      // mark. These saves are long, so they are parsed only when nothing else says the game was played.
      const story = earned || !(r || own || Object.hasOwn(opened, slug)) ? stickerSave(store, slug) : null;
      const saved = story || earned?.has(slug) || stories.includes(slug);
      if (earned && !(finished || own || saved)) return;
      // A match start updates Continue. Sticker order uses evidence of progress or a finished run.
      if (r && (!earned || (finished && r.last !== 'started'))) times.push(ms(r.at));
      if (!earned && Object.hasOwn(opened, slug)) times.push(openedAt(opened[slug]));
      if (own) times.push(own.at);
      if (story) times.push(story.at);
      if (earned instanceof Map && earned.has(slug)) times.push(earned.get(slug));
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
export const playedAll = (store, games, now = Date.now(), stories = []) => playedGames(store, games, games.length, now, stories);

// The story games' saves, for the marks above and the sticker book. Night Watch keeps its save only in IndexedDB, which
// party/stickers.js reads. Party also passes in Pocket's progress and the daily saves.
export const STORY_KEYS = {
  exile: ['exile:alder:story'],
  glance: ['glance-cast-local-v3'],
  murmur: ['murmur-week-v1', 'murmur-save-v1'],
  pass: ['pass-save', 'pass-save-journal-v1', 'pass-save-v1', 'pass-save-v2', 'pass-save-v3'],
  rope: ['games-rope.save.cast.v1'],
  stairwell: ['stairwell:notebook'],
};
export const storyProgress = {
  exile: mark => mark === 'choice' || mark === 'charter',
  glance(save) {
    const run = save?.run;
    return nonempty(run?.inputs) || nonempty(run?.state?.dawns) || ['dawn', 'end'].includes(run?.state?.phase);
  },
  murmur(save) {
    const week = save?.host ?? save?.state ?? save;
    return (Array.isArray(week?.inputs) && week.inputs.some(input => ['say', 'quiet', 'next'].includes(input?.kind))) || week?.phase === 'end';
  },
  pass(save) {
    const journal = save?.record?.host ?? save?.host ?? save;
    return nonempty(journal?.inputs) || journal?.state?.phase === 'end';
  },
  rope(save) { return nonempty(save?.inputs) || save?.over === true || nonempty(save?.season?.history); },
  stairwell(save) {
    const world = save?.save?.state?.world ?? save?.world ?? save?.engine?.world ?? save;
    return nonempty(world?.inputs) || nonempty(save?.inputs) || world?.phase === 'end';
  },
};
function stickerSave(store, slug) {
  if (slug === 'murmur') {
    const month = json(store, 'murmur-halil-v1');
    if (month?.format === 'murmur-halil/1' && Array.isArray(month.inputs)
        && month.inputs.some(move => ['say', 'say2', 'insist', 'insist2', 'quiet'].includes(move))) return { at: ms(typeof month.at === 'string' ? Date.parse(month.at) : null) };
  }
  return STORY_KEYS[slug]?.some(key => storyProgress[slug](json(store, key))) ? { at: null } : null;
}
export const earnedGames = (store, games, earned = new Set(), now = Date.now()) => recentGames(store, games, games.length, now, earned);

export function stickerGames(store, games, progress) {
  const earned = new Map(progress.map(slug => [slug, null]));
  for (const d of dailies(store)) {
    const days = d.days.map(openedAt).filter(at => at !== null);
    if (days.length) earned.set(d.slug, Math.min(...days));
  }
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
