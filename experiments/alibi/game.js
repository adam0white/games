import { sound, musicSwitch } from '../kit/audio.js';
import * as save from '../kit/save.js';
import { onLeave, isPauseKey, onControl } from '../kit/pause.js';
import { keyAssist, keyLine, resultCard } from '../kit/keys.js';
import { screens } from '../kit/screens.js';
import { lab } from '../kit/lab.js';
import { home, homeResult } from '../kit/home.js';
import { settings } from '../kit/settings.js';
import { feedback } from '../kit/fx.js';
import { hint } from '../kit/hint.js';
import { playZoom } from '../kit/zoom.js';
import { tomorrow } from '../kit/tomorrow.js';
import { dareLink, dareRead, shareLink } from '../kit/dare.js';
import { t, lang, setLang, apply } from './words.js';
import { langLabel } from '../kit/lang.js';
import {
  CASES, CHAPTER_TWO_END, CLOCK_START, CLOCK_STEP, aids, caseVariant, claims, createCase, dailyCase, dailyWin, dayKey, offsetDay, dossiers,
  floorOf, freshRun, accuse, observe, practiceCase, recordSolve, recordLoss, opens, chapterStars, chapterNeed, chapterCases as chapterCasesOf,
  SHIFT_LIVES, SHIFT_REFILL, shiftCase, shiftStep, rankPoints, rankOf, RANKS, SPECIES, CRIME_ROOM, tracksClue,
} from './sim.js';
import {
  W, H, INK, CREAM, GOLD, rect, text, star, clock, place, animal, costume, signature,
  sky, roomLayout, roomPoint, house, trace, eventIcon, heldItem, stamp, hand as drawHand, SIGN,
} from './art.js';
const tip = keyLine(() => t('keys')); // with ?keys=1 (docs/agent-play.md)

const $ = id => document.getElementById(id);
const canvas = $('c');
const g = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const hand = (...at) => { if (params.get('hint') !== '0') drawHand(...at); }; // ?hint=0: no pointing hand, as in kit/hint.js
const KEY = 'alibi-save';
// A new player's first Play opens the practice case (note #260). alibi-practice: '1' once practice has been opened.
const PRACTICE_KEY = 'alibi-practice';
const validLevel = n => Number.isInteger(n) && n >= 1 && n <= CASES.length;
const validStars = n => Number.isInteger(n) && n >= 1 && n <= 3;
const seed = params.has('seed') && Number.isFinite(Number(params.get('seed'))) ? Number(params.get('seed')) >>> 0 : 32342;
const forceLevel = Number(params.get('level'));
const loaded = save.readJson(KEY);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const validDay = value => typeof value === 'string' && datePattern.test(value)
  && Number.isFinite(Date.parse(value)) && dayKey(new Date(value)) === value;
const HISTORY_LIMIT = 84;
const validTime = value => Number.isSafeInteger(value) && value >= 0;

function betterScore(a, b) {
  if (!a || b.stars > a.stars) return b;
  if (b.stars === a.stars && b.seconds !== null && (a.seconds === null || b.seconds < a.seconds)) return b;
  return a;
}

function extendStreak(summary) {
  if (!summary.last) return;
  while (summary.days[offsetDay(summary.last, -summary.streak)]) summary.streak++;
}

function readDaily(value) {
  const last = validDay(value?.last) ? value.last : '';
  const best = validStars(value?.best) ? value.best : 0;
  const streak = last && Number.isInteger(value?.streak) && value.streak > 0 && value.streak <= 36500 ? value.streak : 0;
  const days = {};
  for (const [date, score] of Object.entries(value?.days ?? {})) {
    if (validDay(date) && score && (score.stars === null || validStars(score.stars))) {
      days[date] = { stars: score.stars, seconds: validTime(score.seconds) ? score.seconds : null };
    }
  }
  for (let i = 0; i < Math.min(streak, HISTORY_LIMIT); i++) {
    days[offsetDay(last, -i)] ??= { stars: null, seconds: null };
  }
  if (last && best) days[last] = betterScore(days[last], { stars: best, seconds: null });
  const summary = { last, streak, best, days };
  extendStreak(summary);
  return summary;
}

function readProfile(value) {
  const { level, stars, sound, daily, hardDaily, campaignVersion, retries } = value ?? {};
  const best = Object.fromEntries(Object.entries(stars ?? {}).filter(([key, stars]) => validLevel(Number(key)) && validStars(stars)));
  // Draws used per campaign case: a loss (which shows the liar) or, since
  // 2026-11-29, a solve under three stars. The next run deals a fresh variant
  // (sim.js `caseVariant`). The shape of the save is unchanged.
  const lost = Object.fromEntries(Object.entries(retries ?? {}).filter(([key, n]) => validLevel(Number(key)) && validTime(n) && n > 0));
  const nextLevel = campaignVersion == null && level === 21 && best[21] ? 22 : level;
  return { level: validLevel(nextLevel) ? nextLevel : 1, campaignVersion: 2, stars: best, retries: lost, sound: sound !== false,
    daily: readDaily(daily), hardDaily: readDaily(hardDaily) };
}
const profile = readProfile(loaded);
const newcomer = () => !validLevel(forceLevel) && save.read(PRACTICE_KEY) === null && profile.level === 1 && !Object.keys(profile.stars).length && !Object.keys(profile.retries).length;
// The small-games home (kit/home.js): a "‹ Small games" link on the menu and end
// cards when the page came from there, and each finished case reported to it.
// Alibi's own lab outcomes stay 'solved', 'wrong' and 'left'; the home counts
// a win only as 'won', so a solve is passed on under that word.
const labRec = lab('alibi', { lang });
const rec = home(labRec, { slug: 'alibi', back: ['#menu .panel', '#done .panel'], lang });
// The device-wide Music switch (kit/audio.js musicSwitch, beads lab-13r): the bed only; the clock and stamp cues stay under Sound.
const mus = musicSwitch({ rec, buttons: ['menuMusic', 'pauseMusic'], words: on => t(on ? 'musicOn' : 'musicOff') });
rec.end = (outcome, summary) => {
  if (!c.practice) homeResult('alibi', outcome === 'solved' ? 'won' : outcome);
  return labRec.end(outcome, summary);
};
// Options (kit/settings.js), each with a recorded default. hints: the guide
// line in words and the drag hand (auto: cases 1 to 7, as before); pace: brisk
// plays the reveal faster and walks the night shift's gradient 1.5 times as
// fast; look: bright lifts the evening palette for a dim screen.
const options = settings('alibi', {
  hints: { values: ['auto', 'always', 'off'], def: 'auto' },
  pace: { values: ['calm', 'brisk'], def: 'calm' },
  look: { values: ['lamplit', 'bright'], def: 'lamplit' },
  // manual: the player pins up to three notes (as before). auto: the notebook writes a page for every
  // clock mark the player has looked at, and marks an alibi's room on it (beads lab-7cmf).
  notebook: { values: ['manual', 'auto'], def: 'manual' },
  // Stakeout only, sampled when a run starts (2026-12-22; the owner's open questions as settings, defaults as
  // before). times spread: every suspect is asked about a time of their own. masks followed: the liar wears a
  // mask and names a room that holds another mask. clues prints: muddy tracks in the room where the thief stood
  // right after the theft. A run with any of them off its default plays for lamps only (ALT_KEY below).
  times: { values: ['dealt', 'spread'], def: 'dealt' },
  masks: { values: ['dealt', 'followed'], def: 'dealt' },
  clues: { values: ['off', 'prints'], def: 'off' },
}, { rec: labRec });
const PLAY_OPTIONS = ['hints', 'pace', 'look', 'notebook'];
const RULES = { times: ['dealt', 'spread'], masks: ['dealt', 'followed'], clues: ['off', 'prints'] };
const rulesOf = state => Object.fromEntries(Object.keys(RULES).map(id => [id, RULES[id].includes(state?.[id]) ? state[id] : RULES[id][0]]));
const altRules = state => Object.keys(RULES).some(id => rulesOf(state)[id] !== RULES[id][0]);
const rulesKey = state => Object.values(rulesOf(state)).join(',');
const brisk = () => options.get('pace') === 'brisk';
const applyLook = () => { canvas.style.filter = options.get('look') === 'bright' ? 'brightness(1.2) saturate(1.08)' : ''; };
const snd = sound({ on: () => profile.sound, music: { preset: 'bell', bpm: 62, key: -3, volume: 0.9 } });
const { fx, bump, log: fxLog } = feedback({ canSound: () => profile.sound });
// The night shift (sim.js SHIFT): endless generated cases, three lives. Its
// own key; nothing in alibi-save changes. alibi-shift: { best, runs }.
const SHIFT_KEY = 'alibi-shift';
const readShift = value => ({ best: validTime(value?.best) ? value.best : 0, runs: validTime(value?.runs) ? value.runs : 0 });
const shiftSave = readShift(save.readJson(SHIFT_KEY));
const syncShift = () => { const latest = readShift(save.readJson(SHIFT_KEY)); shiftSave.best = Math.max(shiftSave.best, latest.best); shiftSave.runs = Math.max(shiftSave.runs, latest.runs); };
const persistShift = () => save.writeJson(SHIFT_KEY, shiftSave);
let shiftRun = null;
const inShift = () => shiftRun !== null;
// ---- 2026-12-22: new state in new keys. alibi-save and alibi-shift keep their formats.
const drop = key => { try { localStorage.removeItem(key); } catch { /* storage can be unavailable */ } };
const plain = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
// alibi-pending: { [level]: { seed, variant, rejected } }. The wrong stamps of a campaign case that has not
// ended. Closing the tab used to refund them (a new tab dealt the same draw with three stars). The entry is read
// when that case and draw next start; nothing is charged at load, so a second open tab changes nothing.
const PENDING_KEY = 'alibi-pending';
function pendingFor(level, variantNow, caseNow) {
  const entry = plain(save.readJson(PENDING_KEY))[level];
  if (!entry || entry.seed !== seed || entry.variant !== variantNow || !Array.isArray(entry.rejected)) return [];
  const ids = entry.rejected;
  return ids.length >= 1 && ids.length <= 2 && new Set(ids).size === ids.length
    && ids.every(id => Number.isInteger(id) && caseNow.cast[id] && id !== caseNow.culprit) ? [...ids] : [];
}
// Every write follows a fresh read and keeps the union of the wrong stamps (so the fewest stars): with the same
// draw open in two tabs, neither tab can write the other's stamps away.
function keepPending(level, rejected = null) {
  const all = plain(save.readJson(PENDING_KEY));
  // Another tab lost this draw and is on a later one: its stamps are not this tab's to replace or delete.
  const held = plain(all[level]);
  if (held.seed === seed && held.variant > variant && held.variant <= (readProfile(save.readJson(KEY)).retries[level] ?? 0)) return;
  if (rejected?.length) all[level] = { seed, variant, rejected: [...new Set([...pendingFor(level, variant, c), ...rejected])] };
  else if (level in all) delete all[level];
  else return;
  if (Object.keys(all).length) save.writeJson(PENDING_KEY, all); else drop(PENDING_KEY);
}
// alibi-shift-run: { n, lives, clean, seed, pace, rejected, and a rule that is off its default }. The Stakeout
// run in progress, so a closed tab does not end it. Anything that does not read as a run is ignored.
const RUN_KEY = 'alibi-shift-run';
function validShift(state) {
  const whole = (value, low, high) => Number.isSafeInteger(value) && value >= low && value <= high;
  return Boolean(state) && whole(state.n, 0, 9999) && whole(state.lives, 1, SHIFT_LIVES) && whole(state.clean, 0, 9999)
    && whole(state.seed, 0, 2 ** 32 - 1) && [1, 1.5].includes(state.pace ?? 1)
    && Object.keys(RULES).every(id => state[id] === undefined || RULES[id].includes(state[id]));
}
// The run as the game holds it: the five fields it always had, and a rule only when it is off its default.
const shiftShape = state => ({ n: state.n, lives: state.lives, clean: state.clean, seed: state.seed, pace: state.pace ?? 1,
  ...Object.fromEntries(Object.entries(rulesOf(state)).filter(([id, value]) => value !== RULES[id][0])) });
// Two tabs: the checkpoint carries `tick`, a count of its writes, beside the case number `n`; both only grow
// within a run. A tab remembers the tick it last read or wrote (shiftTick; 0: this tab's run has no checkpoint).
// Before every write or delete it reads again, and when storage holds anything else than what it last saw
// (another tab went on, ended the run or began a new one) it touches nothing and leaves its own run for the menu
// (leaveStaleShift), where the Stakeout button goes on with what storage holds.
// A kept run with no tick (written by hand or by an early build of this key) counts as its first write.
const tickOf = kept => Number.isSafeInteger(kept?.tick) && kept.tick > 0 ? kept.tick : 1;
let shiftTick = 0;
let shiftMoved = false;
function keptShift() {
  const kept = save.readJson(RUN_KEY);
  return shiftUnlocked() && validShift(kept)
    ? { state: shiftShape(kept), rejected: Array.isArray(kept.rejected) ? kept.rejected : [], tick: tickOf(kept) } : null;
}
// Whether storage still holds what this tab last saw of its run.
function shiftCurrent() {
  // Storage that throws (blocked while the run was on) says nothing about another tab: the run goes on in memory.
  try { localStorage.getItem(RUN_KEY); } catch { return true; }
  const kept = save.readJson(RUN_KEY);
  if (!validShift(kept)) return shiftTick === 0;
  return shiftTick > 0 && kept.seed === shiftRun?.seed && tickOf(kept) === shiftTick;
}
// `fresh`: a run the player has just begun here (New stakeout) replaces this tab's old one. The callers have
// checked that storage holds nothing newer (newShift, openShift).
function keepShift(fresh = false) {
  if (!shiftRun) return;
  if (fresh) shiftTick = 0;
  else if (!shiftCurrent()) return;
  // A run with nothing in it yet (first case, no stamp) is not kept: leaving it for the menu starts a new run,
  // as it always did, under the settings of that moment.
  const untouched = shiftRun.n === 0 && shiftRun.lives === SHIFT_LIVES && !run.rejected.length;
  if (!validShift(shiftRun) || untouched) { // lamps out, or nothing to keep
    if (fresh || shiftTick > 0) drop(RUN_KEY);
    shiftTick = 0;
  } else {
    // The tick moves only when the write lands. With storage blocked or full it stays at what storage still holds,
    // so the only tab of a run is never taken for a stale one; the run goes on in memory.
    const tick = shiftTick + 1;
    if (save.writeJson(RUN_KEY, { ...shiftShape(shiftRun), rejected: run.outcome ? [] : run.rejected, tick })) shiftTick = tick;
  }
}
// New stakeout, from the Rules card or the card of a lost run: another tab's run is not this tab's to end.
function newShift() {
  if (inShift() && !shiftCurrent()) leaveStaleShift();
  else startShift();
}
function leaveStaleShift() {
  shiftMoved = true;
  menu();
}
// alibi-shift-alt: { best: { 'times,masks,clues': n } }. A run under other rules is not comparable, so it
// writes neither alibi-shift nor rank points.
const ALT_KEY = 'alibi-shift-alt';
const altBest = state => { const n = plain(plain(save.readJson(ALT_KEY)).best)[rulesKey(state)]; return validTime(n) ? n : 0; };
// One read, one comparison, one write, with nothing awaited between them.
function keepAltBest(state) {
  const best = plain(plain(save.readJson(ALT_KEY)).best);
  const key = rulesKey(state);
  if (validTime(best[key]) && best[key] >= state.n) return;
  save.writeJson(ALT_KEY, { best: { ...best, [key]: state.n } });
}
// alibi-times: { [level]: seconds }. The best time of a campaign case solved without a wrong stamp.
const TIMES_KEY = 'alibi-times';
const bestTimes = () => Object.fromEntries(Object.entries(plain(save.readJson(TIMES_KEY)))
  .filter(([level, seconds]) => validLevel(Number(level)) && validTime(seconds)));
function keepTime(level, seconds) {
  const all = bestTimes();
  const old = all[level];
  if (old !== undefined && old <= seconds) return { best: old, fresh: false };
  save.writeJson(TIMES_KEY, { ...all, [level]: seconds });
  return { best: seconds, fresh: old !== undefined };
}
// alibi-casebook: { daily: { date: { stars, seconds } }, hard: { ... } }. A past day's case solved late, from the
// calendar. It never touches alibi-save, so a late solve cannot mend or extend a streak.
const BOOKED_KEY = 'alibi-casebook';
const CASEBOOK_FROM = '2026-11-20';
function readBooked() {
  const kept = plain(save.readJson(BOOKED_KEY));
  const side = list => Object.fromEntries(Object.entries(plain(list)).filter(([date, score]) => validDay(date) && score && validStars(score.stars))
    .map(([date, score]) => [date, { stars: score.stars, seconds: validTime(score.seconds) ? score.seconds : null }]));
  return { daily: side(kept.daily), hard: side(kept.hard) };
}
function keepBooked(date, isHard, score) {
  const all = readBooked();
  const side = all[isHard ? 'hard' : 'daily'];
  side[date] = betterScore(side[date], score);
  save.writeJson(BOOKED_KEY, all);
}
// alibi-gallery: { 'animal/thing': times caught }, animal 0-7 (sim.js SPECIES), thing 0-8 (the nine thefts).
const GALLERY_KEY = 'alibi-gallery';
const GALLERY_SIZE = SPECIES.length * CRIME_ROOM.length;
function readGallery() {
  return Object.fromEntries(Object.entries(plain(save.readJson(GALLERY_KEY)))
    .filter(([key, n]) => /^[0-7]\/[0-8]$/.test(key) && validTime(n) && n > 0));
}
function keepGallery(species, crime) {
  const all = readGallery();
  const key = `${SPECIES.indexOf(species)}/${crime}`;
  const fresh = !all[key];
  save.writeJson(GALLERY_KEY, { ...all, [key]: (all[key] ?? 0) + 1 });
  return fresh;
}
const SHIFT_OPENS = 7;
const shiftUnlocked = () => profile.level > SHIFT_OPENS || Boolean(profile.stars[SHIFT_OPENS]);
const rank = () => rankOf(rankPoints(profile.stars, shiftSave.best));
let rankAtStart = 0;
const rankUp = () => rank() > rankAtStart ? [t('rankUp', { rank: t(`rank${rank()}`) })] : [];
// Motion that answers a wrong stamp: the board shakes and a star (a lamp in
// the shift) drops from the heading.
let shake = null;
let falling = null;
const showCards = screens(['menu', 'cases', 'paused', 'done', 'sharing', 'calendar', 'rules', 'gallery']);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const replay = { x: 42, endX: 318, y: 553 };
const homeStamp = { x: 180, y: 605 };
const notebookButton = { x: 48, y: 605 };
const HOLD = .46;
const REVEAL_DURATION = 2.7;
const chapters = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ'];
const locales = Object.fromEntries(['en', 'tr'].map(code => {
  const integers = new Intl.NumberFormat(code);
  const padded = new Intl.NumberFormat(code, { minimumIntegerDigits: 2, useGrouping: false });
  const shortDate = new Intl.DateTimeFormat(code, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const longDate = new Intl.DateTimeFormat(code, { dateStyle: 'long', timeZone: 'UTC' });
  return [code, { integers, padded, shortDate, longDate }];
}));
const number = n => locales[lang()].integers.format(n);
const starLabel = stars => t(stars === 1 ? 'oneStar' : 'manyStars', { n: number(stars) });
const twoDigits = n => locales[lang()].padded.format(n);
const dateValue = day => new Date(`${day}T00:00:00Z`);
const dateLabel = (day, style = 'longDate') => locales[lang()][style].format(dateValue(day));

let c = createCase({ seed, level: 1 });
let board = [];
let boardState = null;
let maskOnBeat = -1;
let cast = [];
let rooms = [];
let screen = 'menu';
let daily = false;
let hard = false;
// The guided practice case (note #245): the step the player is on, or null.
let step = null;
let day = '';
// A past day's case opened from the calendar or a link: its solve goes to the casebook, not to the streak.
let late = false;
// The Stakeout tracks clue of the case on screen ({ beat, room }), or null.
let tracks = null;
// What the result card reports about the run that just ended.
let lampBack = false;
let timeNote = null;
let galleryNote = false;
let gateAtStart = false;
// Beat my time (kit/dare.js): a link carries a day, a time and stars: ?dare=<day number in base 36>.<seconds>.<stars, plus 10 for
// the Hard Daily>. Whoever opens it plays that day's case and the card compares the two times. `dare` is the
// link's time while its case is on screen.
const dayNumber = date => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
const dared = (() => {
  const link = dareRead();
  // A day number no calendar holds would make an invalid Date, and dayKey() of one throws: such a link is no link.
  if (!link || link.seed > 2932896) return null; // 2932896: 9999-12-31
  const date = dayKey(new Date(link.seed * 86400000));
  const stars = link.extra % 10;
  if (!validDay(date) || dayNumber(date) !== link.seed || ![0, 10].includes(link.extra - stars) || !validStars(stars) || link.score > 86400) return null;
  return { day: date, hard: link.extra >= 10, stars, seconds: link.score };
})();
let dare = null;
// A challenge on a Hard Daily this player has not unlocked: the menu says what it is and what opens it.
const dareLocked = () => Boolean(dared?.hard) && !hardUnlocked() && dared.day >= CASEBOOK_FROM && dared.day <= dayKey();
let run = freshRun();
let variant = 0;
let lossReveal = false;
let time = 0;
let selected = null;
let pointer = null;
let lastShot = null;
let notes = [];
let notebook = false;
let noteFlash = null;
// The self-filling notebook (the notebook setting on auto). `observed` holds the clock marks the replay has
// rested on with the house in view; a page is drawn from board[mark], which is what the camera showed there.
// Nothing else is kept, so the book cannot hold more than the player saw.
let observed = new Map(); // mark -> the page as it was written: what the camera showed, with a name only where a tag was drawn
// A mark is written when the replay RESTS on it: the clock is not held and the same mark has been drawn for
// REST_FRAMES frames in a row with the house in view. A drag that passes over a mark does not rest on it.
const REST_FRAMES = 12;
let rest = { beat: -1, frames: 0 };
let lastRest = 0; // the last mark the replay rested on
let cornerSink = null; // corners() records here what it really draws while a notebook page is drawn
let bookDrawn = null; // what the last drawn page marked, for the checks
let bookPage = 0;
let bookOpens = 0;
const BOOK_KEY = 'alibi-book'; // sessionStorage, beside the reload checkpoint: { version, seen, page, opens }
const autoBook = () => options.get('notebook') === 'auto' && !c.practice;
const bookOpen = () => notebook && autoBook();
let stampArmed = false;
let byKeys = keyAssist(); // the last thing used was the keyboard: the guide then names keys, not taps
let loupe = null;
let trailBack = false;
let wrongNotice = false;
let activeSince = 0;
let playedMs = 0;
let solvedSeconds = 0;
let revealStart = 0;
let revealSound = false;
let revealThump = false;
let seen = new Set();
let scrolled = new Set();
let phase = 0;
let hintReady = 0;
let scale = 1;
let originX = 0;
let originY = 0;

const beatNow = () => Math.round(time);
const minute = beat => CLOCK_START + beat * CLOCK_STEP;
const clockLabel = value => `${number(Math.floor(value / 60))}:${twoDigits(value % 60)}`;
const formatTime = beat => clockLabel(minute(beat));
const dailyProfile = () => hard ? profile.hardDaily : profile.daily;
const hardUnlocked = () => profile.level > CHAPTER_TWO_END || Boolean(profile.stars[CHAPTER_TWO_END]);
const activeStreak = (summary, today) => summary.last >= offsetDay(today, -1) ? summary.streak : 0;
// Training aids retire once their rule is taught (sim.js `aids`, which the
// bots read too). The scene circle and the claimed-room outline stay through
// chapter I and for a new player's Daily; case 7 shrinks the outline onto the
// room sign once and then leaves the comparison to the player. The mask tags
// stay for the mask lesson, the sound bracket for the two blackout lessons and
// the carrier trail for its lesson and a Hard Daily before it.
const guide = () => aids(c, { daily, hard, progress: profile.level });
const sceneGuide = () => guide().circle;
const maskGuide = () => guide().maskTags;
const soundGuide = () => guide().soundBracket;
// The outline lesson: the first comparison shows the outline, which shrinks
// onto the room sign. Later comparisons in that case show neither.
const OUTLINE_SHRINK = 1.3;
let outlineLesson = null;
function outlineState(frame) {
  const mode = guide().outline;
  const person = cast[selected];
  if (time !== frame.beat || !mode || !person || notebook || !claims(person).some(claim => claim.beat === frame.beat)) return null;
  if (mode === 'full') return { shrink: 0 };
  outlineLesson ??= { id: selected, at: phase };
  if (outlineLesson.id !== selected) return null;
  return { shrink: calm.matches ? 1 : Math.min(1, (phase - outlineLesson.at) / OUTLINE_SHRINK) };
}
// The mark of the selected alibi that the replay shows now, if any.
const claimHere = (person, beat) => claims(person).find(claim => claim.beat === beat) ?? null;
const tickX = beat => replay.x + (replay.endX - replay.x) * beat / (c.beatCount - 1);
// Long timelines put marks closer than a thumb. A tap there opens a strip of
// five large marks around the tapped one, so a near miss is fixed with one tap.
// The strip lies on the timeline it magnifies (2026-12-22): it used to cover the
// lower row of portraits and take their taps. It goes after three idle seconds.
const LOUPE = { y: replay.y, w: 52, h: 46, gap: 4, idle: 3 };
// The ‹ and › at the ends of the timeline: a tap steps one mark, a drag from there scrubs. A tap nearer to the
// end mark than to the arrow, or on the row of times under the line, is a tap on that mark.
const ARROWS = [{ x: 27, step: -1 }, { x: 333, step: 1 }];
const arrowAt = p => p.y > replay.y + 13 ? 0
  : ARROWS.find(({ x, step }) => Math.abs(p.x - x) < Math.abs(p.x - (step < 0 ? replay.x : replay.endX)))?.step ?? 0;
const needsLoupe = () => tickX(1) - tickX(0) < 32;
function loupeMarks() {
  if (!loupe) return [];
  const first = Math.max(0, Math.min(c.beatCount - 5, loupe.center - 2));
  return Array.from({ length: Math.min(5, c.beatCount) }, (_, k) => ({
    beat: first + k, x: 180 + (k - 2) * (LOUPE.w + LOUPE.gap), y: LOUPE.y,
  }));
}
const loupeHit = p => loupeMarks().find(mark => Math.abs(p.x - mark.x) <= (LOUPE.w + LOUPE.gap) / 2
  && Math.abs(p.y - mark.y) <= LOUPE.h / 2 + 2) ?? null;
function syncProfile() {
  const latest = readProfile(save.readJson(KEY));
  profile.level = Math.max(profile.level, latest.level);
  for (const [level, stars] of Object.entries(latest.stars)) {
    profile.stars[level] = Math.max(profile.stars[level] ?? 0, stars);
  }
  for (const [level, n] of Object.entries(latest.retries)) profile.retries[level] = Math.max(profile.retries[level] ?? 0, n);
  for (const key of ['daily', 'hardDaily']) {
    const local = profile[key];
    const incoming = latest[key];
    for (const [date, score] of Object.entries(incoming.days)) {
      local.days[date] = betterScore(local.days[date], score);
    }
    if (incoming.last > local.last) Object.assign(local, { last: incoming.last, best: incoming.best, streak: incoming.streak });
    else if (incoming.last === local.last) {
      local.best = Math.max(local.best, incoming.best);
      local.streak = Math.max(local.streak, incoming.streak);
    }
    extendStreak(local);
  }
  profile.sound = latest.sound;
}
const persist = () => save.writeJson(KEY, profile);
const playing = () => screen === 'play';
const setScreen = next => {
  const fromKeyboard = next === 'play' && document.activeElement?.matches('button:focus-visible');
  stampArmed = false;
  if (next === 'paused') { snd.hold(); $('pauseRules').hidden = !inShift(); }
  if (next !== 'play') {
    $('book').textContent = bookSaid = '';
    bookButtons = '';
    $('playGuide').textContent = '';
    delete $('playGuide').dataset.cue;
    $('playGuide').classList.remove('shown');
  }
  screen = next;
  showCards(next);
  $('board').hidden = !playing();
  if (!playing()) boardState = null;
  if (fromKeyboard) $('board').focus({ preventScroll: true });
  $('pause').hidden = !playing();
  $('skipReveal').hidden = next !== 'reveal';
};

// The campaign's long goal: every star in every case, and the rank they add up to.
const starTotal = () => `${t('starTotal', {
  n: number(starSum()),
  total: number(CASES.length * 3),
})} · ${t(`rank${rank()}`)}`;

const starSum = () => CASES.reduce((sum, _, i) => sum + (profile.stars[i + 1] ?? 0), 0);
// What the next rank needs, in the unit that can still reach it: campaign stars while they can, then the best
// Stakeout (three points a case). Ranks 5 and 6 come only from the Stakeout, which nothing used to say.
function rankNext() {
  const next = rank() + 1;
  if (next >= RANKS.length) return '';
  const byStars = RANKS[next] - 3 * shiftSave.best;
  return byStars <= CASES.length * 3 ? t('rankAtStars', { rank: t(`rank${next}`), n: number(byStars) })
    : t('rankAtShift', { rank: t(`rank${next}`), n: number(Math.ceil((RANKS[next] - starSum()) / 3)) });
}
// A shut chapter gate: the chapter's last case is solved and the chapter has too few stars to open the next.
const gateShut = chapter => {
  const last = chapterCasesOf(chapter).at(-1);
  return last < CASES.length && profile.level <= last && Boolean(profile.stars[last]) && !opens(last, profile.stars);
};
// The case that gains the gate the most: the one with the fewest stars, the earliest of those.
const gateTarget = chapter => chapterCasesOf(chapter).filter(level => (profile.stars[level] ?? 0) < 3)
  .sort((a, b) => (profile.stars[a] ?? 0) - (profile.stars[b] ?? 0) || a - b)[0] ?? null;
const campaignDone = () => profile.level === CASES.length && Boolean(profile.stars[CASES.length]);
const shortCases = () => CASES.map((_, i) => i + 1).filter(level => level <= profile.level && (profile.stars[level] ?? 0) < 3);
// Where Play leads. It never reopens a finished case for no reason: behind a shut gate it goes to the case
// that helps the gate most; after the last case, to the first case with a star to gain; with all 108 stars,
// to today's Daily, or to the Stakeout once that is solved.
function playTarget() {
  if (newcomer()) return { kind: 'practice' };
  if (validLevel(forceLevel)) return { kind: 'case', level: forceLevel };
  const chapter = CASES[profile.level - 1].chapter;
  if (gateShut(chapter)) return { kind: 'replay', level: gateTarget(chapter) ?? profile.level };
  if (!campaignDone()) return { kind: 'case', level: profile.level };
  const level = shortCases()[0];
  if (level) return { kind: 'replay', level };
  return profile.daily.days[dayKey()] ? { kind: 'shift' } : { kind: 'daily' };
}
const caseLabel = level => profile.stars[level] ? t('replayCase', { n: number(level), stars: number(profile.stars[level]) }) : t('caseN', { n: number(level) });

function updateMenu() {
  const to = playTarget();
  $('progress').textContent = to.kind === 'practice' ? t('practice') : to.kind === 'daily' ? t('daily') : to.kind === 'shift' ? t('shift')
    : to.kind === 'replay' ? caseLabel(to.level) : t('currentCase', { n: number(to.level), total: number(CASES.length) });
  $('learn').classList.toggle('fresh', newcomer());
  $('dareLocked').hidden = !dareLocked();
  if (dareLocked()) $('dareLocked').textContent = t('dareLocked', { time: clockLabel(dared.seconds), n: number(CHAPTER_TWO_END) });
  $('caseStars').textContent = starTotal();
  if (screen === 'done') updateGoal();
  const today = dayKey();
  const streak = activeStreak(profile.daily, today);
  $('streak').textContent = streak ? `✦${number(streak)}` : '';
  $('daily').setAttribute('aria-label', t('dailyStreak', { n: number(streak) }));
  $('shift').disabled = !shiftUnlocked();
  $('shift').replaceChildren(t('shift'));
  const shiftNote = document.createElement('small');
  // A run in progress is named, and the button goes on with it.
  const kept = keptShift()?.state;
  shiftNote.textContent = !shiftUnlocked() ? t('unlockCase', { n: number(SHIFT_OPENS) })
    : kept && shiftMoved ? t('shiftElsewhere')
    : kept ? t(kept.lives === 1 ? 'shiftKeptOne' : 'shiftKept', { n: number(kept.n + 1), lamps: number(kept.lives) })
      : shiftSave.best ? t('shiftBest', { n: number(shiftSave.best) }) : '';
  if (shiftNote.textContent) $('shift').append(shiftNote);
  $('hardDaily').disabled = !hardUnlocked();
  $('hardDaily').textContent = t('hardDaily');
  if (!hardUnlocked()) {
    const unlock = document.createElement('small');
    unlock.textContent = t('unlockCase', { n: number(CHAPTER_TWO_END) });
    $('hardDaily').append(unlock);
  }
  $('menuSound').textContent = $('pauseSound').textContent = t(profile.sound ? 'soundOn' : 'soundOff'); mus.draw();
  updateRecordingNotice();
  for (const id of ['menuSound', 'pauseSound']) $(id).setAttribute('aria-pressed', profile.sound);
}

function updateRecordingNotice() {
  if (noticeLead) noticeLead.textContent = t(recording?.checked ? 'recordingOn' : 'recordingOff', { days: number(180) });
}

function localizeNotesButton() {
  $('notes-button')?.setAttribute('aria-label', t('notes'));
}

function langButtons() { for (const b of document.querySelectorAll('.language')) langLabel(b, lang()); }

function switchLanguage() {
  setLang(lang() === 'tr' ? 'en' : 'tr');
  // A manual choice supersedes a URL override, including on the next reload.
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.delete('lang');
    history.replaceState(history.state, '', url);
  }
  apply(); langButtons(); tip.update();
  drawOptions();
  drawRules();
  localizeNotesButton();
  updateMenu();
  draw();
}

function openCases(chapter = CASES[profile.level - 1].chapter) {
  const tabs = [...new Set(CASES.map(spec => spec.chapter))].map(index => {
    const button = document.createElement('button');
    button.textContent = chapters[index - 1];
    button.classList.toggle('primary', index === chapter);
    button.setAttribute('aria-label', t('chapter', { n: number(index) }));
    button.setAttribute('aria-pressed', index === chapter);
    button.onclick = () => openCases(index);
    return button;
  });
  $('chapterTabs').replaceChildren(...tabs);
  $('caseStars').textContent = starTotal();
  $('casesRank').textContent = rankNext();
  const times = bestTimes();
  const choices = CASES.flatMap((spec, i) => {
    if (spec.chapter !== chapter) return [];
    const button = document.createElement('button');
    const level = i + 1;
    button.disabled = level > profile.level;
    button.classList.toggle('primary', level === profile.level);
    button.textContent = number(level);
    const earned = profile.stars[level] ?? 0;
    const stars = document.createElement('span');
    stars.textContent = '★'.repeat(earned);
    button.append(stars);
    const title = t('chapterCase', { chapter: number(spec.chapter), caseNumber: number(level) });
    const best = times[level] === undefined ? '' : clockLabel(times[level]);
    if (best) button.append(Object.assign(document.createElement('small'), { textContent: best }));
    button.setAttribute('aria-label', `${title}, ${earned ? starLabel(earned) : t('caseUnsolved')}${best ? `, ${t('bestTime', { time: best })}` : ''}`);
    button.addEventListener('click', () => start(false, level));
    return button;
  });
  $('caseGrid').replaceChildren(...choices);
  // A chapter that has not yet opened the next one says how many stars it needs.
  const last = chapterCasesOf(chapter).at(-1);
  if (last < CASES.length && profile.level <= last && profile.stars[last] && !opens(last, profile.stars)) {
    $('caseStars').textContent = t('gateNeed', { have: number(chapterStars(profile.stars, chapter)), need: number(chapterNeed(chapter)) });
  }
  setScreen('cases');
}

// The calendar is also the casebook (2026-12-22): a day is a button, and the card under the grid opens that day's
// Daily or Hard Daily. Today's case is the ordinary Daily. A past day's case is a casebook case: its solve is kept
// in alibi-casebook and drawn as a hollow mark; alibi-save and the streak are not touched.
let calendarDay = '';
function openCalendar(pick = dayKey()) {
  if (save.readJson(KEY) !== null) syncProfile();
  const today = dayKey();
  const booked = readBooked();
  const dates = Array.from({ length: 28 }, (_, i) => offsetDay(today, i - 27));
  calendarDay = dates.includes(pick) ? pick : today;
  const count = (mode, summary) => t('streakCount', { mode: t(mode), n: number(activeStreak(summary, today)) });
  $('calendarHeading').textContent = `✦ ${count('daily', profile.daily)} · ◆ ${count('hardDaily', profile.hardDaily)}`;
  $('calendarDates').textContent = [dates[0], today].map(date => dateLabel(date, 'shortDate')).join(' – ');
  const hadFocus = $('calendarGrid').contains(document.activeElement);
  const cells = dates.map(date => {
    const cell = document.createElement('button');
    const standard = Boolean(profile.daily.days[date]);
    const advanced = Boolean(profile.hardDaily.days[date]);
    const lateDaily = !standard && Boolean(booked.daily[date]);
    const lateHard = !advanced && Boolean(booked.hard[date]);
    cell.classList.toggle('marked', standard || advanced);
    cell.dataset.day = date;
    if (date === today) cell.setAttribute('aria-current', 'date');
    cell.setAttribute('aria-pressed', date === calendarDay);
    cell.setAttribute('aria-label', t('calendarDay', {
      date: dateLabel(date), daily: t(standard ? 'dailySolved' : lateDaily ? 'dailyLate' : 'dailyEmpty'),
      hard: t(advanced ? 'hardSolved' : lateHard ? 'hardLate' : 'hardEmpty'),
    }));
    cell.textContent = number(dateValue(date).getUTCDate());
    const marks = document.createElement('span');
    marks.textContent = (standard ? '✦' : lateDaily ? '✧' : '') + (advanced ? '◆' : lateHard ? '◇' : '');
    cell.append(marks);
    cell.onclick = () => openCalendar(date);
    return cell;
  });
  $('calendarGrid').replaceChildren(...cells);
  if (hadFocus) $('calendarGrid').querySelector('[aria-pressed="true"]')?.focus();
  $('dayTitle').textContent = dateLabel(calendarDay);
  for (const [id, isHard] of [['dayDaily', false], ['dayHard', true]]) {
    const button = $(id);
    const score = (isHard ? profile.hardDaily : profile.daily).days[calendarDay] ?? booked[isHard ? 'hard' : 'daily'][calendarDay];
    const locked = isHard && !hardUnlocked();
    const note = document.createElement('small');
    note.textContent = locked ? t('unlockCase', { n: number(CHAPTER_TWO_END) })
      : score ? [score.stars ? '★'.repeat(score.stars) : '✓', score.seconds === null ? '' : clockLabel(score.seconds)].join(' ').trim()
        : t(calendarDay === today ? 'dayToday' : 'dayLate');
    button.replaceChildren(`${isHard ? '◆' : '✦'} ${t(isHard ? 'hardDaily' : 'daily')}`, note);
    button.disabled = locked || calendarDay < CASEBOOK_FROM;
    // The button opens the day the card shows. If midnight (UTC) has passed since the card was drawn, the day shown
    // is a past day by now and opens as a casebook case; no other day than the one shown is ever credited.
    button.onclick = () => {
      const now = dayKey();
      if (calendarDay === now) start(true, profile.level, isHard, now);
      else if (calendarDay < now) start(true, profile.level, isHard, calendarDay, null, { late: true });
    };
  }
  setScreen('calendar');
}

function loadBoard(next) {
  c = next;
  cast = dossiers(c);
  rooms = roomLayout(c.spec.rooms);
  board = Array.from({ length: c.beatCount }, (_, beat) => observe(c, beat));
  maskOnBeat = c.frames.findIndex(frame => frame.some(actor => actor.mask !== null));
  $('timeline').max = c.beatCount - 1;
  $('suspects').replaceChildren(...portraitPoints().map(({ x, y }, id) => {
    const button = document.createElement('button');
    button.style.left = `${x}px`;
    button.style.top = `${y}px`;
    button.setAttribute('aria-keyshortcuts', String(id + 1));
    button.onclick = () => choosePortrait(id);
    return button;
  }));
}

function start(isDaily, level = profile.level, isHard = false, dailyDate = dayKey(), restoredCase = null, { late: isLate = false } = {}) {
  if (isHard && !hardUnlocked()) return;
  if (!restoredCase) {
    snd.release();
    snd.unlock();
  }
  daily = isDaily;
  hard = isHard;
  day = daily ? dailyDate : '';
  late = daily && isLate;
  dare = daily && dared && dared.day === day && dared.hard === hard ? dared : null;
  variant = daily ? 0 : restoredCase?.variant ?? profile.retries[level] ?? 0;
  loadBoard(restoredCase?.case ?? (daily ? dailyCase(day, hard) : caseVariant(level, variant, seed)));
  time = 0;
  selected = null;
  pointer = null;
  lastShot = null;
  notes = [];
  notebook = false;
  noteFlash = null;
  observed = new Map();
  rest = { beat: -1, frames: 0 };
  lastRest = 0;
  bookPage = 0;
  bookOpens = 0;
  wrongNotice = false;
  lossReveal = false;
  outlineLesson = null;
  loupe = null;
  trailBack = false;
  activeSince = performance.now();
  playedMs = 0;
  solvedSeconds = 0;
  seen = new Set();
  scrolled = new Set();
  run = freshRun();
  if (!daily && !restoredCase) {
    // The wrong stamps this case and draw already cost, kept across a closed tab (PENDING_KEY).
    const rejected = pendingFor(level, variant, c);
    if (rejected.length) run = { stars: 3 - rejected.length, rejected, outcome: null };
  }
  tracks = null;
  lampBack = false;
  timeNote = null;
  galleryNote = false;
  hintReady = phase;
  shiftMoved = false;
  setScreen('play');
  step = null;
  if (!restoredCase?.shift) shiftRun = null;
  gateAtStart = !daily && !inShift() && !c.practice && gateShut(c.spec.chapter);
  shake = null;
  falling = null;
  rankAtStart = rank();
  runLabel = runLevel();
  // A Stakeout run plays under the rules it started with, whatever the settings say now. Outside a Stakeout
  // the three rules do not apply, so the record carries their defaults.
  rec.start({ ...options.snapshot(), ...rulesOf(inShift() ? shiftRun : null), ...mus.snapshot(), level: runLabel });
  if (!restoredCase) snd.tone(494, .15, .09, 'triangle', 160);
}
// The label is fixed at the start: a solved stakeout case moves the counter on before the run ends.
let runLabel = null;
const runLevel = () => c.practice ? 'practice' : inShift() ? `shift-${shiftRun.n + 1}` : daily ? `${late ? 'casebook-' : ''}${hard ? 'hard-daily' : 'daily'}-${day}` : c.level;

// One night-shift case: the next generated case on the gradient, checked by the solver.
function dealShift(state, restored = false) {
  shiftRun = state;
  start(false, 1, false, '', { case: shiftCase(state.n, state.seed, { pace: state.pace ?? 1, ...rulesOf(state) }), variant: 0, shift: true });
  // The tracks clue is drawn from the dealt case and changes no draw (sim.js tracksClue).
  const clue = rulesOf(state).clues === 'prints' ? tracksClue(c) : null;
  tracks = clue && { beat: clue.beat, room: clue.room };
  if (!restored) {
    snd.release();
    snd.unlock();
    snd.tone(392, .14, .08, 'triangle', 120);
    snd.tone(523, .16, .06, 'triangle', 90);
  }
}
function startShift() {
  if (!shiftUnlocked()) return;
  syncShift();
  // The three rules are sampled here and stay with the run. Under other rules than the usual ones the run
  // leaves alibi-shift as it is, its run count included.
  const rules = Object.fromEntries(Object.keys(RULES).map(id => [id, options.get(id)]));
  if (!altRules(rules)) {
    shiftSave.runs++;
    persistShift();
  }
  dealShift(shiftShape({ n: 0, lives: SHIFT_LIVES, clean: 0, seed: (Date.now() ^ Math.imul(shiftSave.runs, 0x9e3779b1)) >>> 0, pace: brisk() ? 1.5 : 1, ...rules }));
  keepShift(true);
}
// The menu's Stakeout button: the run in progress if there is one (RUN_KEY), else a new run.
function openShift() {
  const kept = keptShift();
  if (!kept) return startShift();
  shiftTick = kept.tick;
  dealShift(kept.state);
  const ids = kept.rejected;
  if (ids.length < c.cast.length && new Set(ids).size === ids.length && ids.every(id => Number.isInteger(id) && c.cast[id] && id !== c.culprit)) run = { ...run, rejected: [...ids] };
}

// The practice case teaches one move per step, in words. A step ends when the
// player has done it. Nothing here is saved or scored, and nobody can lose.
// Every step also ends by the player's own move, so nobody has to read to go on
// (2026-11-29): the story ends at the first touch or after a few seconds, the
// true alibi when the player taps the next portrait, the lie when they pick up
// the stamp. OK stays for a reader who wants it.
const STEPS = [
  { say: 'learnStory', tap: true, done: () => pointer !== null || phase - stepAt > STORY_SECONDS },
  { say: 'learnDrag', done: () => time >= c.beatCount - 1.02 && !pointer },
  { say: 'learnAsk', who: 0, done: () => selected === 0 },
  { say: 'learnJump', who: 0, done: () => selected === 0 && beatNow() === c.incident && !pointer },
  { say: 'learnTrue', who: 0, tap: true, done: () => selected === 1 },
  { say: 'learnOther', who: 1, done: () => selected === 1 && beatNow() === c.incident },
  { say: 'learnLie', who: 1, tap: true, done: () => stampArmed || pointer?.type === 'stamp' },
  { say: 'learnStamp' },
];
// What a guide line says instead while the player uses the keyboard.
const KEY_WORDS = { learnDrag: 'learnDragKeys', learnAsk: 'learnAskKeys', learnJump: 'learnJumpKeys', learnOther: 'learnOtherKeys', learnStamp: 'learnStampKeys',
  inspectCue: 'inspectKeysCue', jumpCue: 'jumpKeysCue', armedCue: 'armedKeysCue', pinCue: 'pinKeysCue' };
const STORY_SECONDS = 3.2;
// How long a lost case's last wrong stamp shows its shake and fall before the result card.
const LOSS_PAUSE_MS = 750;
// How long a step that shows a comparison waits before the finger moves on.
const LOOK_SECONDS = 1.4;
// The stamp appears with the lie, so picking it up is the move that ends that step.
const canAccuse = () => step === null || step >= STEPS.length - 2;
let stepAt = 0;
function learn() {
  save.write(PRACTICE_KEY, '1');
  start(false, 1, false, '', { case: practiceCase(), variant: 0 });
  snd.release();
  snd.unlock();
  step = 0;
  stepAt = phase;
  snd.tone(494, .15, .09, 'triangle', 160);
}
function nextStep() {
  step++;
  stepAt = phase;
  if (step !== STEPS.length - 1) stampArmed = false;
  snd.tone(660, .16, .07, 'triangle', 180);
}
function updateCoach() {
  const show = playing() && step !== null;
  $('coach').hidden = !show;
  if (!show) return;
  const now = STEPS[step];
  if (now.done?.()) { nextStep(); updateCoach(); return; }
  // A step names its suspect: choosing another one keeps the step waiting.
  const vars = { time: formatTime(c.incident), end: formatTime(c.beatCount - 1) };
  const message = wrongNotice ? t('learnWrong', vars) : t(byKeys && KEY_WORDS[now.say] || now.say, vars);
  if ($('coachText').textContent !== message) $('coachText').textContent = message;
  $('coachOk').hidden = !now.tap;
  $('coachCount').textContent = `${number(step + 1)}/${number(STEPS.length)}`;
}

function pause() {
  if (!playing()) return;
  if (pointer?.type === 'clock') time = beatNow();
  pointer = null;
  playedMs += performance.now() - activeSince;
  setScreen('paused');
}

function resume() {
  if (screen !== 'paused') return;
  if (lossDue()) return showResult(false);
  activeSince = performance.now();
  snd.release();
  snd.unlock();
  setScreen('play');
}

function endSummary() {
  return { level: runLabel ?? runLevel(), stars: run.stars, marks: scrolled.size, ...(inShift() ? { lives: shiftRun.lives, shift: shiftRun.n } : {}),
    statements: seen.size, guesses: run.rejected.length + Number(run.outcome === 'solved'), ...(bookOpens ? { book: bookOpens } : {}) };
}

function menu() {
  if ((screen === 'paused' || playing()) && !run.outcome) {
    rec.end('left', endSummary());
    // Leaving a campaign case after a wrong stamp counts as losing it, so
    // walking away cannot buy back the stars a miss cost (2026-11-29).
    if (!c.practice && !daily && !inShift() && run.rejected.length) {
      if (save.readJson(KEY) !== null) syncProfile();
      recordLoss(profile, c.level, variant);
      persist();
      keepPending(c.level);
    }
  }
  snd.release(); // the pause held the sound; the menu has its music again
  pointer = null;
  selected = null;
  notebook = false;
  step = null;
  daily = false;
  hard = false;
  late = false;
  dare = null;
  shiftRun = null;
  tracks = null;
  day = '';
  notes = [];
  observed = new Map();
  rest = { beat: -1, frames: 0 };
  lastRest = 0;
  loadBoard(createCase({ seed, level: 1 }));
  time = 0;
  if (save.readJson(KEY) !== null) syncProfile();
  updateMenu();
  setScreen('menu');
}

function toggleSound() {
  if (save.readJson(KEY) !== null) syncProfile();
  profile.sound = !profile.sound;
  if (profile.sound) snd.unlock();
  persist();
  updateMenu();
}

$('play').onclick = () => {
  if (save.readJson(KEY) !== null) syncProfile();
  const to = playTarget();
  if (to.kind === 'practice') learn();
  else if (to.kind === 'daily') start(true);
  else if (to.kind === 'shift') openShift();
  else start(false, to.level);
};
$('learn').onclick = learn;
$('coachOk').onclick = () => { if (playing() && STEPS[step]?.tap) nextStep(); };
$('daily').onclick = () => start(true);
$('shift').onclick = openShift;
$('hardDaily').onclick = () => start(true, profile.level, true);
$('openCalendar').onclick = () => openCalendar();
$('calendarMenu').onclick = menu;
$('pickCase').onclick = () => openCases();
$('skipReveal').onclick = finishReveal;
$('caseMenu').onclick = menu;
$('pause').onclick = pause;
$('resume').onclick = resume;
$('toMenu').onclick = menu;
$('endMenu').onclick = menu;
$('again').onclick = () => c.practice ? learn() : inShift() ? newShift() : start(daily, c.level, hard, day, null, { late });
// The campaign case Next opens, or null. Behind a shut gate: the case that helps the gate most. After the
// solve that opened a gate: the new chapter. After the last case: the first case with a star to gain.
function nextTarget() {
  if (c.practice) return profile.level;
  if (gateShut(c.spec.chapter)) return gateTarget(c.spec.chapter);
  if (gateAtStart) return profile.level;
  if (campaignDone()) return shortCases()[0] ?? null;
  // The last case opened by a link (?level=36) on a save that has not reached it: there is no case 37.
  return c.level < CASES.length ? c.level + 1 : null;
}
$('next').onclick = () => inShift() ? (shiftCurrent() ? dealShift(shiftRun) : leaveStaleShift()) : gated() ? openCases(c.spec.chapter) : start(false, nextTarget() ?? profile.level);
$('endDaily').onclick = () => start(true);
$('endShift').onclick = openShift;
$('menuSound').onclick = toggleSound;
$('pauseSound').onclick = toggleSound;
$('menuLanguage').onclick = switchLanguage;
$('pauseLanguage').onclick = switchLanguage;
$('share').onclick = openShare;
$('closeShare').onclick = () => setScreen('done');
$('sendShare').onclick = shareImage;
// Challenge a friend never throws: with storage blocked the link is built here (the same link without the kit's
// visit tag), and when neither the share sheet nor the clipboard takes it, it is shown in a field to copy by hand.
$('challenge').onclick = async () => {
  const link = { seed: dayNumber(day), score: Math.max(0, solvedSeconds | 0), extra: run.stars + (hard ? 10 : 0) };
  let url = '';
  try { url = dareLink(link); } catch { /* storage can be blocked */ }
  if (!url) {
    try {
      const plainUrl = new URL(location.href);
      plainUrl.search = '';
      plainUrl.hash = '';
      plainUrl.searchParams.set('dare', [link.seed.toString(36), link.score, link.extra].join('.'));
      url = plainUrl.href;
    } catch { return; }
  }
  let how = 'shown';
  try { how = await shareLink(url, t(hard ? 'dareWordsHard' : 'dareWords', { n: number(CHAPTER_TWO_END), date: dateLabel(day), time: clockLabel(solvedSeconds) })); } catch { /* shown below */ }
  const field = $('dareField');
  field.hidden = how === 'shared' || how === 'copied';
  $('dareNote').hidden = field.hidden;
  if (how === 'shared') showShareStatus('linkShared', 'm4 12 5 5 11-11');
  else if (how === 'copied') showShareStatus('linkCopied', 'm4 12 5 5 11-11');
  else {
    field.value = url;
    try { field.focus(); field.select(); } catch { /* the field still shows the link */ }
  }
};
const notice = rec.notice($('menu').querySelector('.panel'));
const legacyNotice = notice?.dataset.style ? null : notice;
const noticeLead = legacyNotice?.firstChild;
const recordingToggle = rec.toggle($('paused').querySelector('.panel'));
const recording = recordingToggle?.querySelector('input');
legacyNotice?.querySelector('a')?.setAttribute('data-i18n', 'privacy');
if (recordingToggle) {
  const label = document.createElement('span');
  label.dataset.i18n = 'recordPlay';
  recordingToggle.lastChild.replaceWith(label);
  recording.addEventListener('change', updateRecordingNotice);
  addEventListener('storage', updateRecordingNotice);
}
const drawOptions = options.panel($('options'), {
  only: PLAY_OPTIONS,
  label: id => t(`set_${id}`),
  name: (id, value) => t(`set_${id}_${value}`),
  onChange: (id, value) => {
    if (id === 'look') applyLook();
    // The two notebooks are different panels: a change shuts whichever was open.
    if (id === 'notebook') { notebook = false; noteFlash = null; }
    // Audio is held while paused, so a setting answers with motion; the tone would only sound on Resume.
    fx(`setting-${id}`, null, () => bump($('options')));
  },
});
const drawRules = options.panel($('rulesOptions'), {
  only: Object.keys(RULES),
  label: id => t(`set_${id}`),
  name: (id, value) => t(`set_${id}_${value}`),
  what: (id, value) => t(`what_${id}_${value}`),
});
applyLook();
apply(); langButtons();
drawOptions();
drawRules();
localizeNotesButton();
addEventListener('DOMContentLoaded', localizeNotesButton);
onLeave(pause);
playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)

function layout() {
  const box = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(box.width * dpr);
  canvas.height = Math.round(box.height * dpr);
  scale = Math.min(box.width / W, box.height / H) || 1;
  originX = (box.width - W * scale) / 2;
  originY = (box.height - H * scale) / 2;
  $('layout').style.setProperty('--scale', scale);
}
addEventListener('resize', layout);
layout();

const help = hint(canvas, {
  // The drag hand waits until the player has opened one alibi, so it never
  // competes with "tap a portrait" (2026-11-29).
  kind: 'drag', key: 'kit-hint:alibi', played: Boolean(loaded),
  // The cases with the words line have their own finger on the alibi, so the
  // hand helps only where the words are gone.
  when: () => playing() && step === null && seen.size > 0 && options.get('hints') !== 'off' && !wordsShown(),
  delay: 1700, reach: 64, label: t('dragHint'),
  bottom: () => {
    const box = canvas.getBoundingClientRect();
    return box.height - originY - replay.y * scale;
  },
});

function portraitPoints() {
  return cast.map((_, id) => ({
    x: 88.5 + (id % 4) * 61 + (cast.length < 4 ? (4 - cast.length) * 30.5 : id >= 4 && cast.length < 8 ? (8 - cast.length) * 30.5 : 0),
    y: id < 4 ? 448 : 493,
  }));
}

function walkPoint(start, end, amount, differentFloors) {
  const left = start.x + end.x < W;
  const rail = left ? 17 : 343;
  const route = differentFloors ? [start, { x: rail, y: start.y }, { x: rail, y: end.y }, end] : [start, end];
  const spans = route.slice(1).map((p, i) => Math.hypot(p.x - route[i].x, p.y - route[i].y));
  let remaining = amount * spans.reduce((sum, span) => sum + span, 0);
  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    if (i !== spans.length - 1 && remaining > span) {
      remaining -= span;
      continue;
    }
    const a = route[i];
    const b = route[i + 1];
    const mix = span ? Math.min(1, remaining / span) : 0;
    return { x: a.x + (b.x - a.x) * mix, y: a.y + (b.y - a.y) * mix,
      walk: Number(span > 3), facing: b.x < a.x ? -1 : 1 };
  }
  return end;
}

function actorPositions() {
  const beat = beatNow();
  const frame = board[beat];
  if (frame.blackout || frame.shutter) return [];
  const a = Math.floor(time);
  const b = Math.ceil(time);
  const raw = time - a;
  const f = Math.max(0, Math.min(1, (raw - .08) / .84));
  const mix = f * f * (3 - 2 * f);
  const walk = a !== b && !board[a].blackout && !board[b].blackout && !board[a].shutter && !board[b].shutter;
  return frame.actors.map(actor => {
    const here = roomPoint(rooms[actor.room], actor.slot);
    if (!walk || actor.mask !== null && board[b].exchange) return { ...actor, ...here, walk: 0 };
    // Match only tags shown by the camera. Mask changes happen in place.
    const match = candidate => actor.mask === null ? candidate.portrait === actor.portrait : candidate.mask === actor.mask;
    const before = board[a].actors.find(match);
    const after = board[b].actors.find(match);
    if (!before || !after) return { ...actor, ...here, walk: 0 };
    const start = roomPoint(rooms[before.room], before.slot);
    const end = roomPoint(rooms[after.room], after.slot);
    return { ...actor, ...walkPoint(start, end, mix, rooms[before.room].y !== rooms[after.room].y),
      walk: Number(f > 0 && f < 1 && (start.x !== end.x || start.y !== end.y)) };
  });
}
function point(e) {
  const box = canvas.getBoundingClientRect();
  return { x: (e.clientX - box.left - originX) / scale, y: (e.clientY - box.top - originY) / scale };
}

function nearestId(p, drop = false) {
  const cards = portraitPoints();
  for (const [id, v] of cards.entries()) {
    if (Math.abs(p.x - v.x) <= 28 && Math.abs(p.y - v.y) <= 22) return id;
  }
  // The open self-filling notebook covers the house: only the portrait cards answer.
  const actors = (bookOpen() ? [] : actorPositions())
    .filter(a => a.portrait !== null)
    .map(a => ({ id: a.portrait, d: Math.hypot((p.x - a.x) * 1.13, p.y - a.y + 3) }))
    .sort((a, b) => a.d - b.d);
  return actors[0]?.d <= (drop ? 26 : 24) ? actors[0].id : null;
}

function scrub(value, snap = false) {
  // The open self-filling notebook covers the house: the replay never moves under it, by any input, so no
  // mark is drawn or spoken that the player cannot see. The book shuts first.
  if (bookOpen()) notebook = false;
  wrongNotice = false;
  const old = beatNow();
  time = Math.max(0, Math.min(c.beatCount - 1, snap ? Math.round(value) : value));
  const beat = beatNow();
  if (c.trail && beat === c.trail.beat && scrolled.has(c.carryBeat)) trailBack = true;
  scrolled.add(beat);
  if (old === beat) return;
  hintReady = phase;
  fx('scrub', () => {
    snd.noise(.035, .085, beat % 2 ? 2000 : 1450);
    snd.tone(760 + beat * 23, .028, .036, 'triangle', -220);
  });
  if (board[beat].blackout) snd.noise(.14, .065, 2350);
  if (board[beat].incident && !board[old].incident) snd.tone(535, .13, .045, 'sine', -180);
}

function scrubAt(x, snap = false) {
  scrub((x - replay.x) * (c.beatCount - 1) / (replay.endX - replay.x), snap);
}

function inspect(id) {
  wrongNotice = false;
  selected = selected === id ? null : id;
  if (!seen.has(id)) rec.event('inspect', { suspect: id });
  seen.add(id);
  snd.tone(512 + id * 20, .09, .065, 'triangle', 109);
  hintReady = phase;
}

function choosePortrait(id, accuse = stampArmed) {
  // The self-filling notebook stays open, so an alibi can be compared with its page. A portrait tapped beside
  // the open book only ever picks that suspect: it never accuses.
  if (bookOpen()) { stampArmed = false; return inspect(id); }
  notebook = false;
  if (!accuse) return inspect(id);
  stampArmed = false;
  accuseId(id);
}

function toggleStamp() {
  stampArmed = !stampArmed;
  notebook = false;
  wrongNotice = false;
}

$('accuse').onclick = toggleStamp;
$('timeline').oninput = event => {
  stampArmed = false;
  if (bookOpen()) notebook = false; // the house must be in view for a mark to be written down
  scrub(event.target.valueAsNumber, true);
};

const roomName = room => c.spec.floors
  ? `${t('room' + room)} (${t(floorOf(rooms.length, room) ? 'lower' : 'upper')})` : t('room' + room);
const maskTag = (frame, actor) => {
  if (actor.mask === null) return null;
  const tags = maskGuide();
  if (!tags || !(frame.beat === maskOnBeat || tags === 'all' && frame.exchange)) return null;
  return cast[c.frames[frame.beat].findIndex(entry => entry.mask === actor.mask)];
};

// Speak only what the camera shows. A mask has a name only while its tag is drawn.
function describeHouse(frame, tagOf = actor => maskTag(frame, actor)) {
  if (frame.shutter) return t('shutterCue');
  const lines = [t('house', { time: formatTime(frame.beat) })];
  if (frame.exchange) lines.push(t('exchange', { a: t('mask' + frame.exchange[0]), b: t('mask' + frame.exchange[1]) }));
  for (const [room] of rooms.entries()) {
    const items = [];
    for (const actor of frame.actors) {
      if (actor.room !== room) continue;
      const tag = tagOf(actor);
      const name = actor.mask === null ? t(cast[actor.portrait].species) : t('mask' + actor.mask);
      items.push([name, tag && t(tag.species), actor.carry && t('carrying')].filter(Boolean).join(' '));
    }
    for (const sound of frame.sounds) if (sound.room === room) items.push(t('sound' + sound.sound));
    if (!frame.blackout) for (const clue of frame.evidence) if (clue.room === room) items.push(t(clue.kind));
    if (tracks && tracks.beat === frame.beat && tracks.room === room) items.push(t('tracks'));
    if (items.length) lines.push([roomName(room), ...items].join(', '));
  }
  for (const floor of [0, 1]) {
    const sounds = frame.heard.filter(item => item.floor === floor);
    if (sounds.length) lines.push([t(floor ? 'lower' : 'upper'), ...sounds.map(item => t('sound' + item.sound))].join(', '));
  }
  return lines.join('. ');
}

// Keep focus on the same control as the canvas animates. Announce a new
// statement on selection and a new room list only when the clock settles.
function updateBoard(frame) {
  const previous = boardState;
  // The house is spoken for a mark the player can see and has let go of: not under the open self-filling
  // notebook, and not while the clock is held (the notebook would call such a mark unseen).
  const beat = time === frame.beat && !bookOpen() && !(autoBook() && pointer?.type === 'clock') ? frame.beat : null;
  const person = notebook && !bookOpen() ? null : cast[selected];
  const armed = stampArmed;
  const ready = canAccuse() && !run.outcome;
  if (previous && previous.beat === beat && previous.person === person && previous.armed === armed
      && previous.ready === ready && previous.run === run) return;
  boardState = { beat, person, armed, ready, run };
  if (beat !== null && beat !== previous?.beat) {
    $('timeline').value = beat;
    $('timeline').setAttribute('aria-valuetext', formatTime(beat));
    $('house').textContent = describeHouse(frame);
  }
  if (!previous || previous.person !== person) {
    const marks = person ? claims(person) : [];
    $('statement').textContent = person ? t('alibi', {
      name: t(person.species), marks: marks.map(m => `${formatTime(m.beat)}, ${roomName(m.room)}`).join('. '),
    }) : '';
    $('alibis').replaceChildren(...marks.map(({ beat, room }) => {
      const button = document.createElement('button');
      button.setAttribute('aria-label', t('visit', { time: formatTime(beat), room: roomName(room) }));
      button.onclick = () => visitClaim({ beat });
      return button;
    }));
  }
  $('accuse').hidden = !ready;
  $('accuse').setAttribute('aria-label', t(armed ? 'cancel' : 'accuse'));
  for (const { id, species, sound } of cast) {
    const button = $('suspects').children[id];
    const label = [armed && t('accuse'), t(species), c.spec.blackout && t('sound' + sound), run.rejected.includes(id) && t('cleared')];
    button.setAttribute('aria-label', label.filter(Boolean).join(', '));
    button.setAttribute('aria-pressed', selected === id);
  }
}

function finishReveal() {
  if (screen !== 'reveal') return;
  showResult(true);
}

// A solved campaign case names what it completed and the star total.
function updateGoal() {
  const goal = $('goal');
  if (inShift()) {
    goal.hidden = false;
    const head = document.createElement('span');
    head.textContent = run.outcome === 'solved' ? t('shiftSolved', { n: number(shiftRun.n) }) : t('shiftOver', { n: number(shiftRun.n) });
    goal.replaceChildren(head, ...rankUp().map(line => Object.assign(document.createElement('span'), { textContent: line })),
      ...(altRules(shiftRun) ? [t('shiftAltBest', { n: number(altBest(shiftRun)) })] : [t('shiftBest', { n: number(shiftSave.best) }), ' · ', t(`rank${rank()}`)]));
    return;
  }
  if (c.practice && run.outcome === 'solved') {
    goal.hidden = false;
    const head = document.createElement('span');
    head.textContent = t('learnDone');
    goal.replaceChildren(head, t('learnRule'));
    return;
  }
  if (lossReveal && !profile.stars[c.level]) {
    goal.hidden = false;
    goal.replaceChildren(t('lossCost'));
    return;
  }
  goal.hidden = daily || run.outcome !== 'solved';
  if (goal.hidden) return;
  const last = c.level === CASES.length;
  const chapterEnd = last || CASES[c.level].chapter !== c.spec.chapter;
  // While a chapter's gate is shut, every card in that chapter says what the gate has and needs; the solve that
  // opens it says so.
  const done = last ? t('allSolved', { n: number(CASES.length) })
    : gateShut(c.spec.chapter) ? t('gateNeed', { have: number(chapterStars(profile.stars, c.spec.chapter)), need: number(chapterNeed(c.spec.chapter)) })
      : chapterEnd || gateAtStart ? [t('chapterSolved', { n: number(c.spec.chapter) }), c.level === CHAPTER_TWO_END ? t('hardOpen') : ''].join(' ').trim()
        : '';
  const head = document.createElement('span');
  head.textContent = [...rankUp(), done].join(' ').trim();
  goal.replaceChildren(...(head.textContent ? [head] : []), starTotal());
}

// A solved chapter end whose chapter has too few stars: the next case stays shut.
const gated = () => !daily && !c.practice && !inShift() && run.outcome === 'solved' && c.level < CASES.length && profile.level <= c.level
  && !opens(c.level, profile.stars);

function solvedLabel() {
  const person = cast[c.culprit];
  const lie = decidingMark(person.id);
  const label = t('solvedResult', {
    name: t(person.species), time: formatTime(lie.beat),
    claimed: roomName(lie.room), actual: roomName(c.frames[lie.beat][person.id].room),
  });
  return inShift() ? label : `${label} ${starLabel(run.stars)}.`;
}

// What the card reports about the run itself, under the picture: time taken, alibis opened, and what the mode
// keeps count of (streak, lamps, best time, the gallery). One short line each.
function updateRunLine(solved) {
  const lines = [];
  if (solved && !c.practice) {
    const looked = t('runLine', { time: clockLabel(solvedSeconds), k: number(seen.size), n: number(cast.length) });
    if (daily && late) lines.push(t('lateLine'), looked);
    else if (daily) lines.push(t('streakLine', { mark: hard ? '◆' : '✦', n: number(activeStreak(dailyProfile(), dayKey())) }), looked);
    else lines.push(looked);
    // A friend's time from a link (kit/dare.js): the two times side by side. Nothing is sent anywhere.
    if (dare) {
      const you = clockLabel(solvedSeconds);
      const them = clockLabel(dare.seconds);
      lines.push(t(solvedSeconds < dare.seconds ? 'dareWon' : solvedSeconds > dare.seconds ? 'dareLost' : 'dareTied', { you, them }));
    }
    if (inShift()) {
      const lamps = t('shiftLamps', { n: number(shiftRun.lives), total: number(SHIFT_LIVES) });
      lines.push(lampBack ? `${lamps} · ${t('lampBack')}` : shiftRun.lives < SHIFT_LIVES
        ? `${lamps} · ${t('lampNext', { k: number(shiftRun.clean % SHIFT_REFILL), n: number(SHIFT_REFILL) })}` : lamps);
    }
    if (timeNote) lines.push(t(timeNote.fresh ? 'bestNew' : 'bestTime', { time: clockLabel(timeNote.best) }));
    if (galleryNote) lines.push(t('galleryNew', { n: number(Object.keys(readGallery()).length), total: number(GALLERY_SIZE) }));
    if (!daily && !inShift() && c.level === CASES.length && shortCases().length) lines.push(shortCases().length === 1 ? t('starsLeftOne') : t('starsLeft', { n: number(shortCases().length) }));
  } else if (!solved && daily) {
    lines.push(t('dailySame'));
    if (dare) lines.push(t('dareThem', { time: clockLabel(dare.seconds), stars: number(dare.stars) }));
  }
  const next = solved && !c.practice && !daily && !(inShift() && altRules(shiftRun)) ? rankNext() : '';
  $('runLine').replaceChildren(...lines.map(line => Object.assign(document.createElement('span'), { textContent: line })),
    ...(next ? [Object.assign(document.createElement('small'), { textContent: next })] : []));
  $('runLine').hidden = !$('runLine').childElementCount;
}

// The Stakeout's rules card: three settings that apply from the next run, reached from Pause in a Stakeout and
// from the card that ends one.
let rulesFrom = 'paused';
let resultFor = null;
function openRules() {
  rulesFrom = screen === 'done' ? 'done' : 'paused';
  drawRules();
  setScreen('rules');
}
$('pauseRules').onclick = openRules;
$('endRules').onclick = openRules;
// A lost run whose result card has not been shown yet (the loss pause had not ended when Pause was pressed).
const lossDue = () => run.outcome === 'wrong' && resultFor !== run;
$('rulesBack').onclick = () => {
  if (rulesFrom === 'paused' && lossDue()) return showResult(false);
  setScreen(rulesFrom);
  // The result picture stops drawing while another card is up: draw it again, to its end.
  if (rulesFrom === 'done') drawResult();
};
$('rulesNew').onclick = () => {
  // A new run under the rules shown: the run in progress ends here.
  if (inShift() && !run.outcome) rec.end('left', endSummary());
  snd.release();
  newShift();
};

// The rogues' gallery: every animal with every stolen thing, stamped when that liar is caught in any mode.
let galleryFrom = 'cases';
function openGallery() {
  galleryFrom = screen === 'done' ? 'done' : 'cases';
  const caught = readGallery();
  const canvasEl = $('galleryArt');
  const context = canvasEl.getContext('2d');
  const cell = 29;
  context.setTransform(2, 0, 0, 2, 0, 0);
  context.clearRect(0, 0, 290, 262);
  for (const crime of CRIME_ROOM.keys()) eventIcon(context, cell * (crime + 1.5), cell / 2, 23, crime, false);
  for (const [row, species] of SPECIES.entries()) {
    const y = cell * (row + 1.5);
    animal(context, cell / 2, y, 23, species, { head: true });
    for (const crime of CRIME_ROOM.keys()) {
      const x = cell * (crime + 1.5);
      const n = caught[`${row}/${crime}`] ?? 0;
      rect(context, x - 13, y - 13, 26, 26, 6, n ? '#f4cf9b' : '#473249', n ? '#f6c17b' : '#72546a', n ? 1.6 : 1);
      if (!n) continue;
      animal(context, x - 3, y + 1, 17, species, { head: true });
      heldItem(context, x + 7, y - 6, 12, crime);
      if (n > 1) text(context, number(n), x + 8, y + 8, 8, INK);
    }
  }
  const total = Object.keys(caught).length;
  $('galleryCount').textContent = t('galleryCount', { n: number(total), total: number(GALLERY_SIZE) });
  canvasEl.setAttribute('aria-label', [t('galleryCount', { n: number(total), total: number(GALLERY_SIZE) }),
    ...SPECIES.map((species, row) => `${t(species)} ${number(CRIME_ROOM.filter((_, crime) => caught[`${row}/${crime}`]).length)}`)].join(', '));
  setScreen('gallery');
}
$('openGallery').onclick = openGallery;
$('endGallery').onclick = openGallery;
$('galleryBack').onclick = () => galleryFrom === 'done' ? setScreen('done') : openCases();

// Enter takes Next, or Again after a loss. A solved Daily offers Share first and the last case Menu: those stay as they are.
const doneKeys = resultCard('done', () => screen === 'done' ? $('done').querySelector('#next.primary, #again.primary') : null,
  { title: ['result'], text: ['goal', 'runLine'] }); // kit/keys.js
function showResult(solved) {
  $('result').textContent = t(solved ? 'caught' : 'retry');
  updateGoal();
  const onward = !inShift() && !daily && solved ? nextTarget() : null;
  $('next').hidden = inShift() ? !solved : onward === null;
  $('next').textContent = c.practice ? t('play') : gated() ? t('cases') : inShift() || onward === null || onward === c.level + 1 ? t('next') : t('caseN', { n: number(onward) });
  updateRunLine(solved);
  // The last case ends the campaign: its card leads to the two modes that go on, and to what was collected.
  const finale = solved && !daily && !inShift() && !c.practice && c.level === CASES.length;
  $('endModes').hidden = !finale;
  $('endRules').hidden = !inShift() || solved;
  tomorrow('#done .panel', { on: daily && solved, zone: 'utc', day, lang });
  $('again').textContent = t(inShift() && !solved ? 'shiftAgain' : 'again');
  $('again').hidden = inShift() && solved;
  $('share').hidden = !daily || !solved;
  $('next').classList.toggle('primary', !$('next').hidden);
  $('again').classList.toggle('primary', !solved);
  $('share').classList.toggle('primary', !$('share').hidden);
  $('endMenu').classList.toggle('primary', solved && $('next').hidden && $('share').hidden);
  $('resultArt').setAttribute('aria-label', solved ? solvedLabel() : [t('wrongResult', { n: number(run.rejected.length) }),
    lossReveal ? t('liarShown') : ''].join(' ').trim());
  resultStart = performance.now();
  resultFor = run;
  setScreen('done');
  drawResult();
  doneKeys.shown();
}

function saveWin() {
  if (c.practice) return;
  galleryNote = keepGallery(c.cast[c.culprit].species, c.crime);
  if (inShift()) {
    if (altRules(shiftRun)) { keepAltBest(shiftRun); return; }
    syncShift();
    shiftSave.best = Math.max(shiftSave.best, shiftRun.n);
    persistShift();
    return;
  }
  if (daily && late) {
    keepBooked(day, hard, { stars: run.stars, seconds: solvedSeconds });
    return;
  }
  if (save.readJson(KEY) !== null) syncProfile();
  if (daily) {
    const summary = dailyProfile();
    const previous = summary.last;
    Object.assign(summary, dailyWin(previous, day, summary.streak));
    const score = betterScore(summary.days[day], { stars: run.stars, seconds: solvedSeconds });
    summary.days[day] = score;
    if (summary.last === day) summary.best = score.stars;
    extendStreak(summary);
    for (const date of Object.keys(summary.days).sort().slice(0, -HISTORY_LIMIT)) delete summary.days[date];
  } else {
    // sim.js `recordSolve`: a lost case solved for the first time scores one
    // star; fewer than three stars deal a fresh draw next time; a chapter's
    // last case opens the next chapter only at two stars a case on average.
    if (!run.rejected.length) timeNote = keepTime(c.level, solvedSeconds);
    run = { ...run, stars: recordSolve(profile, c.level, variant, run.stars) };
    keepPending(c.level);
  }
  persist();
}

// The night shift's accusation: a wrong stamp costs a life and the case goes
// on with that suspect crossed out; the shift ends at no lives.
function shiftAccuse(id) {
  if (run.outcome || !c.cast[id] || run.rejected.includes(id)) return run;
  const right = id === c.culprit;
  const lamps = shiftRun.lives;
  shiftRun = { ...shiftRun, ...shiftStep(shiftRun, right, run.rejected.length > 0) };
  lampBack = shiftRun.lives > lamps;
  if (right) return { ...run, outcome: 'solved' };
  return { ...run, rejected: [...run.rejected, id], outcome: shiftRun.lives ? null : 'wrong' };
}

function accuseId(id) {
  if (!canAccuse()) return;
  // Another tab went on with this Stakeout, or ended it: this tab's run stops here and storage is left alone.
  if (inShift() && !shiftCurrent()) return leaveStaleShift();
  if (!inShift() && !daily && !c.practice) {
    // Wrong stamps another tab made on this same draw count here too: the union of the suspects, the fewest stars.
    const known = pendingFor(c.level, variant, c).filter(other => !run.rejected.includes(other));
    if (known.length) {
      const rejected = [...run.rejected, ...known];
      run = { ...run, stars: Math.max(0, 3 - rejected.length), rejected };
      // The suspect was already cleared in the other tab: this stamp costs nothing more, and the portrait shows it.
      if (rejected.includes(id) && run.stars > 0) { wrongNotice = true; lastShot = { at: phase, id, solved: false }; snd.noise(.105, .16, 465); return; }
    }
  }
  // Three wrong stamps between the tabs: the case is lost here.
  const spent = !inShift() && !daily && !c.practice && run.stars === 0 && !run.outcome;
  const next = spent ? { ...run, outcome: 'wrong' } : inShift() ? shiftAccuse(id) : accuse(c, run, id);
  if (next === run) return;
  if (c.practice && next.outcome !== 'solved') {
    // Practice costs nothing: say that this alibi was true and keep going.
    wrongNotice = true;
    lastShot = { at: phase, id, solved: false };
    snd.noise(.105, .16, 465);
    rec.event('accuse', { suspect: id, correct: false, stars: run.stars });
    return;
  }
  run = next;
  // Kept at once, so a closed tab brings back the cost: the run of a Stakeout, the wrong stamps of a campaign case.
  if (inShift()) keepShift();
  else if (!daily && !c.practice) keepPending(c.level, run.outcome ? null : run.rejected);
  wrongNotice = !run.outcome;
  lastShot = { at: phase, id, solved: run.outcome === 'solved' };
  rec.event('accuse', { suspect: id, correct: lastShot.solved, stars: run.stars, ...(inShift() ? { lives: shiftRun.lives } : {}) });
  if (lastShot.solved) fx('stamp', () => { snd.noise(.105, .16, 465); snd.tone(132, .18, .14, 'triangle', -73); });
  else {
    fx('wrong', () => {
      snd.noise(.105, .16, 465);
      snd.tone(196, .22, .12, 'sawtooth', -90);
      snd.tone(147, .3, .1, 'triangle', -60);
    }, () => {
      shake = { at: phase, size: 5 };
      falling = { at: phase, index: inShift() ? shiftRun.lives : run.stars, life: inShift() };
      try { navigator.vibrate?.(35); } catch { /* not every browser allows it */ }
    });
  }
  if (lastShot.solved) {
    solvedSeconds = Math.floor((playedMs + performance.now() - activeSince) / 1000);
    saveWin();
    rec.end('solved', endSummary());
    revealStart = phase;
    revealSound = false;
    revealThump = false;
    time = c.incident;
    selected = null;
    notebook = false;
    setScreen('reveal');
  } else if (run.outcome) {
    rec.end('wrong', endSummary());
    // A lost campaign case shows its liar, and the next run of the case deals
    // a fresh variant. A lost Daily can be retried for full credit, so it
    // keeps the old card and does not show the liar.
    lossReveal = !daily;
    if (lossReveal && !inShift()) {
      if (save.readJson(KEY) !== null) syncProfile();
      recordLoss(profile, c.level, variant);
      persist();
    }
    // Let the shake and the falling star or lamp play before the card covers them.
    const lost = run;
    // On the Rules card the result waits: closing Rules shows it (rulesBack). lossDue() says it is still owed.
    setTimeout(() => { if (run === lost && (playing() || screen === 'paused')) showResult(false); }, calm.matches ? 0 : LOSS_PAUSE_MS);
  }
}

function markNote(id, actorRoom = null) {
  notebookTouched();
  const frame = board[beatNow()];
  const person = cast[id];
  const visible = frame.actors.find(actor => actor.portrait === id)
    ?? frame.sounds.find(item => item.sound === person.sound);
  const room = actorRoom ?? visible?.room;
  const note = room === undefined || room === null
    ? { id, ...(claimHere(person, frame.beat) ?? person.claim), claim: true }
    : { id, room, beat: frame.beat, claim: false };
  const same = entry => entry.id === note.id && entry.beat === note.beat
    && entry.room === note.room && entry.claim === note.claim;
  const duplicate = notes.findIndex(same);
  const added = duplicate === -1 && notes.length < 3;
  if (added) notes.push(note);
  notebook = true;
  noteFlash = { at: phase, full: !added && duplicate === -1, duplicate };
  snd.tone(added ? 614 : 240, .11, .07, 'triangle', 66);
}

// ---- The self-filling notebook.
// What one page holds: the camera's record of one mark (sim.js `observe`) and the name tags the scene drew.
// A masked suspect is a mask colour without a name unless a tag was on screen; a dark mark has only sounds,
// by room or by floor; the shutter mark has nothing.
// This runs once per mark, when the page is written. The page is kept as written and everything later (the drawn
// page, the spoken line, the comparison, a reload) reads the kept page: never the case, never today's aid rule.
function bookTokens(frame) {
  const tokens = [];
  for (const actor of frame.actors) {
    if (actor.mask === null) tokens.push({ kind: 'face', room: actor.room, id: actor.portrait, carry: actor.carry });
    else tokens.push({ kind: 'mask', room: actor.room, mask: actor.mask, id: maskTag(frame, actor)?.id ?? null, carry: actor.carry });
  }
  for (const item of frame.sounds) tokens.push({ kind: 'sound', room: item.room, sound: item.sound });
  for (const item of frame.heard) tokens.push({ kind: 'sound', floor: item.floor, sound: item.sound });
  return tokens;
}
const bookPages = () => [...observed.keys()].sort((a, b) => a - b);
const pageTokens = beat => observed.get(beat) ?? [];
function writePage(frame) {
  if (!observed.has(frame.beat)) observed.set(frame.beat, bookTokens(frame));
}
// One rule for both notebooks: any notebook input (N, a pin, a page turn, a deleted note, a book button) puts
// the stamp down and drops a press already in progress, so a release after it can never accuse. A held clock
// lets go: with the self-filling notebook at the last mark the replay rested on, otherwise where it is, as a
// cancelled press does.
function notebookTouched() {
  stampArmed = false;
  if (pointer?.type === 'clock') time = autoBook() ? lastRest : beatNow();
  pointer = null;
}
// The case a set of pages belongs to: the same fields the reload checkpoint identifies its case by.
const bookCase = () => ({ seed, level: c.level, variant, daily, hard, day,
  // A Stakeout case is one case of one run under that run's rules (2026-12-22: its pages come back on a reload too).
  ...(inShift() ? { shift: `${shiftRun.seed}/${shiftRun.n}/${shiftRun.pace ?? 1}/${rulesKey(shiftRun)}` } : {}) });
// Comparing an alibi with a page marks two things in one colour: the row the alibi names, and the selected
// suspect wherever the page has them by name or by their sound. It never says whether the two agree.
function bookCompare(beat = bookPage) {
  const person = cast[selected];
  const claim = person && claimHere(person, beat);
  if (!claim || !observed.has(beat)) return null;
  const frame = board[beat];
  const own = pageTokens(beat).map((token, index) => (token.kind === 'sound' ? token.sound === person.sound : token.id === person.id) ? index : -1)
    .filter(index => index >= 0);
  return frame.heard.length ? { floor: floorOf(rooms.length, claim.room), own } : { room: claim.room, own };
}
function openBook() {
  notebookTouched();
  // A mark that was drawn and spoken with the clock let go counts as rested on the moment the book covers it.
  // A mark the replay reached in this same tick was never drawn, and is not written.
  if (rest.beat === beatNow() && rest.frames >= 1 && time === rest.beat) writePage(board[rest.beat]);
  notebook = true;
  bookPage = beatNow();
  bookOpens++;
}
function turnBook(step) {
  const pages = bookPages();
  notebookTouched();
  if (!pages.length) return;
  const at = pages.indexOf(bookPage);
  // From a page that is not written yet, go to the nearest written one in that direction.
  const next = at === -1 ? (step < 0 ? pages.findLast(beat => beat < bookPage) : pages.find(beat => beat > bookPage))
    : pages[at + step];
  if (next === undefined) return;
  bookPage = next;
  snd.tone(520 + next * 14, .05, .05, 'triangle');
}
// An alibi tap: with the book open it turns to the alibi's time and the replay stays where it is, so a
// covered house is never written down; otherwise it moves the replay, as before.
function visitClaim(mark) {
  stampArmed = false;
  if (bookOpen()) {
    bookPage = mark.beat;
    snd.tone(454, .075, .06, 'triangle');
  } else scrub(mark.beat, true);
}
const BOOK = { x: 20, y: 118, w: 320, h: 300, head: 44, rowsY: 166, rowsH: 220 };
const bookRowH = () => board[bookPage]?.heard.length ? 74 : Math.min(40, BOOK.rowsH / rooms.length);
function bookInput(p) {
  if (p.x < BOOK.x || p.x > BOOK.x + BOOK.w || p.y < BOOK.y || p.y >= BOOK.y + BOOK.h) return false;
  if (p.y < BOOK.y + BOOK.head) {
    if (p.x < BOOK.x + 50) turnBook(-1);
    else if (p.x > BOOK.x + BOOK.w - 50) turnBook(1);
    else {
      bookGo();
    }
  }
  return true;
}
// The time on the page: the replay goes there and the book shuts.
function bookGo() {
  notebookTouched();
  const page = bookPage;
  notebook = false;
  scrub(page, true);
  snd.tone(454, .075, .06, 'triangle');
}
// The same four moves as buttons, for a screen reader and for anyone who prefers them (index.html #bookToggle,
// #bookPrev, #bookTime, #bookNext). They sit over the drawn controls.
function toggleNotebook() {
  if (!playing() || c.practice) return;
  notebookTouched();
  if (autoBook() && !notebook) openBook(); else notebook = !notebook;
  noteFlash = null;
  snd.tone(notebook ? 574 : 437, .08, .06, 'triangle');
}
$('bookToggle').onclick = toggleNotebook;
$('bookPrev').onclick = () => { if (bookOpen()) turnBook(-1); };
$('bookNext').onclick = () => { if (bookOpen()) turnBook(1); };
$('bookTime').onclick = () => { if (bookOpen()) bookGo(); };

const noteRowY = i => 157 + 45 * i;
function notebookInput(p) {
  if (c.practice) return false;
  if (Math.abs(p.x - notebookButton.x) < 29 && Math.abs(p.y - notebookButton.y) < 24) {
    toggleNotebook();
    return true;
  }
  if (autoBook()) return notebook && bookInput(p);
  if (!notebook || p.x < 75 || p.x > 285 || p.y < 135 || p.y >= 270) return false;
  const index = Math.floor((p.y - 135) / 45);
  const entry = notes[index];
  notebookTouched();
  if (entry) {
    noteFlash = null;
    if (p.x >= 232) notes.splice(index, 1);
    else {
      selected = null;
      notebook = false;
      scrub(entry.beat, true);
    }
    snd.tone(454, .075, .06, 'triangle');
  }
  return true;
}

function begin(e) {
  if (!playing() || pointer || e.button > 0) return;
  byKeys = false;
  const p = point(e);
  // A strip that has not been painted yet takes no tap: a quick second tap is a tap on the timeline.
  if (loupe && !loupe.shown) loupe = null;
  if (loupe) {
    const mark = loupeHit(p);
    if (mark) {
      stampArmed = false;
      scrub(mark.beat, true);
      loupe.at = phase;
      // The strip lies on the timeline: a drag that starts on it scrubs the timeline (move()).
      pointer = { ...p, id: e.pointerId, type: 'loupe', start: p, moved: false };
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      e.preventDefault();
      return;
    }
    loupe = null;
  }
  if (notebookInput(p)) { e.preventDefault(); return; }
  if (Math.abs(p.y - homeStamp.y) <= 25 && Math.abs(p.x - homeStamp.x) < 61) {
    pointer = { ...p, id: e.pointerId, type: 'stamp', start: p, moved: false };
    if (!canAccuse()) { pointer = null; return; }
    snd.tone(375, .06, .065, 'triangle', 60);
  } else if (Math.abs(p.y - replay.y) <= 24 && p.x > 13 && p.x < 347) {
    stampArmed = false;
    if (bookOpen()) notebook = false; // the house must be in view for a mark to be written down
    const arrow = arrowAt(p);
    pointer = { ...p, id: e.pointerId, type: 'clock', start: p, moved: false, arrow };
    if (!arrow) scrubAt(p.x);
  } else {
    const id = nearestId(p);
    if (id !== null) {
      if (bookOpen()) stampArmed = false;
      pointer = { ...p, id: e.pointerId, type: stampArmed ? 'accusation' : 'suspect', suspect: id, at: phase };
      snd.tone(442 + id * 15, .045, .04, 'triangle');
    } else if ((!notebook || bookOpen()) && selected !== null && p.x >= 80 && p.x <= 280 && p.y >= 62 && p.y <= 115) {
      const person = cast[selected];
      visitClaim(person.claim2 && p.x >= 196 ? person.claim2 : person.claim);
      pointer = { ...p, id: e.pointerId, type: 'tap' };
    } else return;
  }
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  e.preventDefault();
}

function move(e) {
  if (pointer?.id !== e.pointerId) return;
  const p = point(e);
  if (pointer.type === 'loupe' && Math.abs(p.x - pointer.start.x) > 8) {
    loupe = null;
    pointer = { ...pointer, type: 'clock', moved: true, arrow: 0 };
  }
  if (pointer.type === 'clock') {
    if (Math.abs(p.x - pointer.start.x) > 8) pointer.moved = true;
    if (!pointer.arrow || pointer.moved) scrubAt(p.x);
  }
  if ((pointer.type === 'suspect' || pointer.type === 'accusation') && Math.hypot(p.x - pointer.x, p.y - pointer.y) > 13) pointer.type = 'tap';
  if (pointer.type === 'stamp') {
    const id = nearestId(p, true);
    if (id !== null && id !== pointer.target) snd.tone(645, .045, .035, 'sine', 110);
    pointer = { ...pointer, ...p, target: id, moved: pointer.moved || Math.hypot(p.x - pointer.start.x, p.y - pointer.start.y) > 10 };
  }
}

function release(e) {
  if (pointer?.id !== e.pointerId) return;
  const { type, suspect, moved, start, arrow } = pointer;
  pointer = null;
  if (e.type !== 'pointerup') {
    if (type === 'clock') time = beatNow();
    return;
  }
  const p = point(e);
  if (type === 'clock' && arrow && !moved) scrub(beatNow() + arrow, true);
  else if (type === 'clock') {
    scrubAt(p.x, true);
    if (!moved && needsLoupe()) loupe = { center: beatNow(), at: phase };
  }
  if (type === 'suspect') choosePortrait(suspect, false);
  if (type === 'accusation' && nearestId(p) === suspect) choosePortrait(suspect, true);
  if (type === 'stamp') {
    const id = nearestId(p, true);
    if (id !== null) { stampArmed = false; accuseId(id); }
    else if (!moved && Math.hypot(p.x - start.x, p.y - start.y) <= 10) toggleStamp();
  }
}

// Touch has already been handled by pointerup. A compatibility click can hit
// a result button that appeared under the lifted finger.
canvas.addEventListener('touchend', e => e.preventDefault(), { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', begin);
canvas.addEventListener('pointermove', move);
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, release);
addEventListener('keydown', e => {
  if (onControl(e) && e.target !== $('timeline')) return; // Enter on Pause pauses
  if (isPauseKey(e)) {
    if (playing()) pause();
    else if (screen === 'paused') resume();
    return;
  }
  if (!playing()) return;
  // Tab and screen reader modifiers must leave Accuse armed while moving to a portrait.
  if (!['n', 'N', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.key) && !/^[1-8]$/.test(e.key)) return;
  byKeys = true;
  // While a practice step waits for OK, Enter is OK and nothing else. It used to take up the stamp instead, or on the
  // step about the lie both go on and take it up (2026-12-23 playtest).
  if (e.key === 'Enter' && step !== null && STEPS[step].tap) {
    e.preventDefault();
    if (!e.repeat) nextStep();
    return;
  }
  if (e.key === 'Enter' && e.repeat && step !== null) { e.preventDefault(); return; } // the same Enter, still held
  const armed = stampArmed;
  stampArmed = false;
  if (e.key.toLowerCase() === 'n') {
    if (c.practice) return;
    notebookTouched();
    if (autoBook()) { if (notebook) notebook = false; else openBook(); }
    else if (selected !== null && e.shiftKey) markNote(selected);
    else notebook = !notebook;
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    // With the self-filling notebook open the arrows turn its pages; the replay stays put under it.
    if (bookOpen()) turnBook(e.key === 'ArrowLeft' ? -1 : 1);
    else scrub(beatNow() + (e.key === 'ArrowLeft' ? -1 : 1), true);
  } else if (/^[1-8]$/.test(e.key) && cast[Number(e.key) - 1]) {
    const id = Number(e.key) - 1;
    // The next Enter belongs to the numbered suspect, not a previously focused portrait.
    if (e.target?.closest?.('#board button')) $('board').focus({ preventScroll: true });
    if (e.shiftKey) accuseId(id);
    // A number key always selects: pressing the selected suspect's number again used to deselect without a sign, and
    // Enter then did nothing (2026-12-14 playtest, beads lab-h8jp). A tap on a portrait still toggles.
    else { if (!bookOpen()) notebook = false; if (selected !== id) inspect(id); }
  } else if (e.key === 'Enter' && selected !== null) {
    e.preventDefault();
    // While the guide says to go to the alibi's time, Enter goes there, as a tap on the alibi does. It accuses once
    // that time is in view (the same playtest: on case 1 Enter accused under "Tap the alibi to jump to 7:10" and cost
    // a star). Shift and a number still accuses from anywhere.
    if (teachingCue(board[beatNow()]) === 'jump') { scrub(jumpMark(cast[selected], beatNow()).beat, true); return; }
    // The first Enter takes up the stamp, as a tap on it does; the second accuses. One press cost stars when Enter was
    // meant to go on (2026-12-15 playtests).
    // Taking up the stamp shuts the self-filling notebook, as a tap on Accuse does: armed and open never hold together.
    if (!armed || e.repeat) { stampArmed = true; notebook = bookOpen() ? false : notebook; } else accuseId(selected);
  }
});

function dot(x, y, r, fill, stroke, weight = 1) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (stroke) { g.lineWidth = weight; g.strokeStyle = stroke; g.stroke(); }
}

function line(points, color, width = 1.5) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (const end of points.slice(1)) g.lineTo(...end);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function heading(frame) {
  rect(g, 67, 13, 125, 44, 14, '#412f46', '#b4808180');
  eventIcon(g, 88, 34, 33, c.crime, false);
  if (c.practice) text(g, '?', 117, 35, 22, GOLD);
  else if (inShift()) {
    text(g, '☾', 112, 27, 11, GOLD);
    text(g, number(shiftRun.n + 1), 112, 44, 15, CREAM, 'Georgia');
  } else if (daily) text(g, hard ? '◆' : '✦', 119, 35, 22, GOLD);
  else {
    // The chapter numeral sits over the case number, large enough to read as one.
    text(g, chapters[c.spec.chapter - 1], 115, 25, 11, GOLD, 'Georgia');
    text(g, twoDigits(c.level), 115, 44, 15, CREAM, 'Georgia');
  }
  // Stars in the campaign and the Daily; lamps (lives) in the night shift.
  if (inShift()) for (let i = 0; i < SHIFT_LIVES; i++) lamp(146 + i * 16, 36, i < shiftRun.lives);
  else if (!c.practice) for (let i = 0; i < 3; i++) star(g, 146 + i * 16, 37, 6.3, i < run.stars ? GOLD : '#594054', '#cf936d', 1);
  rect(g, 208, 13, 140, 44, 14, '#412f46', '#b4808180');
  clock(g, 232, 35, 13, minute(frame.beat));
  text(g, formatTime(frame.beat), 278, 35, 22, CREAM, 'Georgia');
  if (frame.blackout) {
    dot(328, 35, 8.5, '#6c5368', '#ad7889');
    line([[324, 39], [332, 31]], '#efd2ac', 2.1);
  }
}

function lamp(x, y, lit, size = 1) {
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  if (lit) dot(0, 1, 9, '#f6c17b30');
  rect(g, -4, -8, 8, 3, 1.5, '#cf936d');
  g.beginPath();
  g.ellipse(0, 1, 5.2, 6.6, 0, 0, Math.PI * 2);
  g.fillStyle = lit ? GOLD : '#594054';
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = '#cf936d';
  g.stroke();
  g.restore();
}

// A star (or lamp) that a wrong stamp knocks out of the heading.
function drawFalling() {
  if (!falling || calm.matches) return;
  const t = (phase - falling.at) / .9;
  if (t >= 1) { falling = null; return; }
  const x = 146 + falling.index * 16 + t * 20;
  const y = 37 + t * t * 160;
  g.save();
  g.globalAlpha = 1 - t;
  g.translate(x, y);
  g.rotate(t * 4);
  if (falling.life) lamp(0, 0, true);
  else star(g, 0, 0, 6.3, GOLD, '#cf936d', 1);
  g.restore();
}

function drawClaim(frame) {
  if (selected === null || notebook && !bookOpen()) return;
  // Beside the open self-filling notebook the chevrons point from its page, not from the replay.
  const at = bookOpen() ? bookPage : frame.beat;
  const { species, sound: sign, claim } = cast[selected];
  g.beginPath();
  g.moveTo(122, 111);
  g.lineTo(116, 121);
  g.lineTo(143, 111);
  g.fillStyle = '#fff0d2';
  g.fill();
  rect(g, 83, 63, 194, 49, 15, '#2b1f36a0');
  rect(g, 83, 61, 194, 49, 15, '#fff0d2', '#985c71', 2);
  dot(110, 85, 17, '#f0cfb6', '#c58a86');
  animal(g, 110, 85, 30, species, { head: true });
  if (c.spec.blackout) {
    rect(g, 99, 97, 22, 9, 4, '#5a4256');
    signature(g, 110, 101.5, 18, sign);
  }
  const person = cast[selected];
  if (!person.claim2) {
    place(g, 150, 85, 34, claim.room, c.spec.site);
    clock(g, 187, 85, 14, minute(claim.beat));
    text(g, formatTime(claim.beat), 231, 85, 18, INK, 'Georgia');
    if (at !== claim.beat) line([[262, 81], [266, 85], [262, 89]], '#a67469', 1.7);
    return;
  }
  // Two marks: a room and a time for each, side by side.
  line([[196, 68], [196, 104]], '#c9a08c', 1);
  for (const [index, mark] of claims(person).entries()) {
    const { icon, clockX, chevron } = claimSlots[index];
    place(g, icon, 80, 28, mark.room, c.spec.site);
    clock(g, clockX, 80, 10, minute(mark.beat));
    text(g, formatTime(mark.beat), (icon + clockX) / 2, 100, 12, INK, 'Georgia');
    if (at !== mark.beat) line([[chevron - 2, 76], [chevron + 2, 80], [chevron - 2, 84]], '#a67469', 1.7);
  }
}
// Where each mark of a two-mark alibi sits on the claim card.
const claimSlots = [{ icon: 141, clockX: 170, chevron: 188 }, { icon: 216, clockX: 245, chevron: 263 }];
const claimPoint = (person, mark) => person.claim2
  ? { x: claimSlots[claims(person).indexOf(mark)].chevron + 3, y: 87 } : { x: 266, y: 87 };
// The mark an alibi tap or the jump hint goes to: an unvisited one first.
function jumpMark(person, beat) {
  const away = claims(person).filter(mark => mark.beat !== beat);
  return away.find(mark => !scrolled.has(mark.beat)) ?? away[0] ?? person.claim;
}

function drawReplay(frame) {
  rect(g, 14, 521, 332, 109, 16, '#2c2337', '#82586d');
  rect(g, 22, 535, 316, 48, 10, '#34283e');
  line([[replay.x, replay.y], [replay.endX, replay.y]], '#95687b', 3);
  line([[replay.x, replay.y], [tickX(time), replay.y]], '#edbd80', 3);
  const claimBeats = selected === null ? [] : claims(cast[selected]).map(mark => mark.beat);
  for (let i = 0; i < c.beatCount; i++) {
    const x = tickX(i);
    line([[x, replay.y - 11], [x, replay.y + 11]], '#896678', 1);
    dot(x, replay.y, seen.size && scrolled.has(i) ? 3.3 : 2.7, i <= time ? '#f6cf97' : '#987384');
    // The time of each mark, under the line (note #245).
    const here = i === frame.beat;
    if (!loupe) text(g, formatTime(i), x, replay.y + 24.5, c.beatCount > 10 ? 9 : here ? 12 : 11, here ? '#ffdf9f' : '#d9b6ab', 'Georgia');
    if (i === c.shutterBeat) {
      rect(g, x - 3.8, replay.y + 10, 7.6, 5.6, 1.2, null, '#dcb58d', 1.1);
      dot(x, replay.y + 12.8, 1.2, '#dcb58d');
    }
    if (i === tracks?.beat) for (const dx of [-3, 2]) { g.beginPath(); g.ellipse(x + dx, replay.y + 12.6 + dx * .4, 1.9, 2.6, .3, 0, Math.PI * 2); g.fillStyle = '#c98f5a'; g.fill(); }
    if (claimBeats.includes(i)) {
      g.beginPath();
      g.moveTo(x - 5, replay.y - 17);
      g.lineTo(x + 5, replay.y - 17);
      g.lineTo(x, replay.y - 11);
      g.fillStyle = '#ffe2a3';
      g.fill();
    }
  }
  text(g, '‹', 27, replay.y - 1, 20, '#c69496');
  text(g, '›', 333, replay.y - 1, 20, '#c69496');
  dot(tickX(time), replay.y + 2.2, 16, '#251c32');
  clock(g, tickX(time), replay.y, 15, minute(frame.beat));

  if (!canAccuse()) return;
  rect(g, 119, 583, 122, 44, 10, stampArmed ? '#885153' : '#403047', stampArmed ? GOLD : '#987184');
  const held = pointer?.type === 'stamp';
  if (stampArmed) text(g, '×', 146, 604, 23, CREAM);
  else if (!held) stamp(g, 146, homeStamp.y - 1, .76);
  text(g, t(stampArmed ? 'cancel' : 'accuse'), 201, 605, 15, CREAM);
  if (c.practice) return;
  const { x, y } = notebookButton;
  rect(g, x - 25, y - 22, 50, 44, 10, notebook ? '#70505c' : '#403047', '#987184');
  bookIcon(x - 3, y, '#ffe1aa');
  const count = autoBook() ? observed.size : notes.length;
  if (count) {
    dot(x + 14, y + 9, 6.5, '#e7a66c');
    text(g, number(count), x + 14, y + 9, 8, INK);
  }

}

function bookIcon(x, y, color) {
  rect(g, x - 9, y - 10, 18, 20, 2, color, INK, 1.3);
  line([[x - 5, y - 9], [x - 5, y + 9]], '#a86369');
  for (const dy of [-4, 0, 4]) line([[x - 2, y + dy], [x + 5, y + dy]], '#9d6c68', .9);
}

function drawNotebook(cue) {
  if (!notebook) return;
  if (autoBook()) { drawBook(); return; }
  const fresh = noteFlash && phase - noteFlash.at < .5;
  rect(g, 73, 113, 214, 161, 13, '#261c30a0');
  rect(g, 75, 109, 210, 161, 12, '#f9e4be', cue === 'full' ? '#dc796d' : '#a76d72', fresh || cue === 'full' ? 3 : 2);
  for (let j = 0; j < 4; j++) {
    const y = 125 + j * 43;
    line([[72, y], [81, y]], '#57364a', 2.6);
    line([[73, y - .5], [80, y - .5]], '#f7c789', .8);
  }
  bookIcon(93, 123, '#f7c787');
  if (cue === 'duplicate') text(g, '=', 180, 123, 17, '#604255');
  text(g, `${number(notes.length)} / ${number(3)}`, 250, 123, 13, INK);
  for (let i = 0; i < 3; i++) {
    const y = noteRowY(i);
    const entry = notes[i];
    const same = cue === 'duplicate' && noteFlash.duplicate === i;
    rect(g, 86, y - 21.5, 189, 44, 6, same ? '#fff2ce' : entry ? '#f4cf9b' : '#efd9ae', same ? '#6d4b5e' : '#ca9d85', same ? 2.2 : .85);
    if (!entry) {
      dot(108, y, 4, '#c79d85');
      line([[123, y], [253, y]], '#cba58a', 1);
      continue;
    }
    animal(g, 108, y, 24, cast[entry.id].species, { head: true });
    place(g, 145, y, 22, entry.room, c.spec.site);
    clock(g, 178, y, 9, minute(entry.beat));
    text(g, formatTime(entry.beat), 209, y, 13, INK, 'Georgia');
    if (entry.claim) text(g, '“ ”', 131, y - 7, 10, '#87576b');
    rect(g, 232, y - 21.5, 44, 44, 6, cue === 'full' ? '#dc9384' : '#e7b68d');
    text(g, '×', 256, y - .5, 20, '#784e60');
  }
}

// One page of the self-filling notebook: a row for each room (or floor, when a dark mark gives only floors)
// with who the camera showed there. Large enough to read at 360 px: eight suspects, six rooms, four in a room.
const MARK = '#8e5562';
function drawBookToken(token, x, y) {
  if (token.kind === 'sound') {
    rect(g, x - 13, y - 10, 26, 20, 6, '#4f3c58', '#b193a5');
    signature(g, x, y, 22, token.sound);
    return 32;
  }
  let wide = 34;
  if (token.kind === 'face') animal(g, x, y, 26, cast[token.id].species, { head: true });
  else {
    costume(g, x, y, 24, token.mask);
    if (token.id !== null) {
      // The name tag the scene drew over this mask at this mark.
      dot(x + 19, y, 10, TAG, '#945b6f', 1.2);
      animal(g, x + 19, y, 17, cast[token.id].species, { head: true });
      wide += 18;
    }
  }
  if (token.carry) {
    dot(x + wide - 20, y - 9, 8, '#fff1d3', '#90586c');
    heldItem(g, x + wide - 20, y - 9, 15, c.crime);
    wide += 8;
  }
  return wide;
}
function drawBook() {
  const { x, y, w, h } = BOOK;
  const pages = bookPages();
  const frame = board[bookPage];
  const written = observed.has(bookPage);
  rect(g, x - 2, y + 4, w + 4, h, 13, '#261c30a0');
  rect(g, x, y, w, h, 12, '#f9e4be', '#a76d72', 2);
  for (let j = 0; j < 6; j++) {
    const ringY = y + 25 + j * 50;
    line([[x - 3, ringY], [x + 6, ringY]], '#57364a', 2.6);
    line([[x - 2, ringY - .5], [x + 5, ringY - .5]], '#f7c789', .8);
  }
  const at = pages.indexOf(bookPage);
  const turns = [['‹', x + 30, at === -1 ? pages.some(beat => beat < bookPage) : at > 0],
    ['›', x + w - 30, at === -1 ? pages.some(beat => beat > bookPage) : at < pages.length - 1]];
  for (const [mark, bx, on] of turns) {
    rect(g, bx - 20, y + 4, 40, 38, 8, on ? '#e7b68d' : '#f1dcb4', on ? '#a76d72' : '#dcc3a0', 1);
    text(g, mark, bx, y + 21, 24, on ? '#5d3d50' : '#cbb091');
  }
  clock(g, x + 112, y + 23, 12, minute(bookPage));
  text(g, formatTime(bookPage), x + 158, y + 23, 19, INK, 'Georgia');
  if (written && frame.blackout) {
    dot(x + 236, y + 23, 8.5, '#6c5368', '#ad7889');
    line([[x + 232, y + 27], [x + 240, y + 19]], '#efd2ac', 2.1);
  }
  if (written && frame.exchange) {
    costume(g, x + 212, y + 23, 19, frame.exchange[0]);
    text(g, '⇄', x + 234, y + 23, 15, '#5d3d50');
    costume(g, x + 256, y + 23, 19, frame.exchange[1]);
  }
  // Every mark of the evening: written ones filled, this page ringed.
  const gap = Math.min(22, 264 / c.beatCount);
  for (let beat = 0; beat < c.beatCount; beat++) {
    const dx = 180 + (beat - (c.beatCount - 1) / 2) * gap;
    dot(dx, y + h - 13, beat === bookPage ? 5 : 3.2, observed.has(beat) ? '#a76d72' : '#f9e4be', beat === bookPage ? INK : '#c9a58a', beat === bookPage ? 1.6 : 1);
  }
  bookDrawn = { page: bookPage, rows: [], corners: [] };
  if (!written || frame.shutter) {
    text(g, t(written ? 'bookShutter' : 'bookUnseen'), 180, BOOK.rowsY + 96, 16, '#6d4b5e', 'Georgia');
    for (const dy of [-34, 34]) line([[112, BOOK.rowsY + 96 + dy], [248, BOOK.rowsY + 96 + dy]], '#d6b596', 1.2);
    return;
  }
  const compare = bookCompare();
  const tokens = pageTokens(bookPage).map((token, index) => ({ ...token, index }));
  const floors = frame.heard.length > 0;
  const rowH = bookRowH();
  for (const [row, group] of (floors ? [0, 1] : rooms.map((_, room) => room)).entries()) {
    const top = BOOK.rowsY + row * rowH;
    const mine = tokens.filter(token => (floors ? token.floor : token.room) === group);
    const marked = compare && (floors ? compare.floor : compare.room) === group;
    const edge = marked ? MARK : '#ca9d85';
    rect(g, x + 10, top, w - 20, rowH - 4, 7, mine.length ? '#f4cf9b' : '#efd9ae', edge, marked ? 2.6 : .85);
    if (marked) bookDrawn.rows.push({ group, colour: edge });
    let tx = x + 76;
    let ty = top + (rowH - 4) / 2;
    if (floors) {
      text(g, t(group ? 'lower' : 'upper'), x + 20, top + 15, 12, '#5d3d50', 'system-ui', 'left');
      // The rooms of this floor, so an alibi's room can be placed on it.
      const here = rooms.map((_, room) => room).filter(room => floorOf(rooms.length, room) === group);
      for (const [k, room] of here.entries()) place(g, x + w - 26 - (here.length - 1 - k) * 23, top + 15, 19, room, c.spec.site);
      if (marked) text(g, '“ ”', x + w - 40 - here.length * 23, top + 14, 12, MARK, 'Georgia');
      tx = x + 34;
      ty = top + 47;
    } else {
      place(g, x + 32, ty, Math.min(28, rowH - 9), group, c.spec.site);
      if (marked) text(g, '“ ”', x + 54, ty - 6, 12, MARK, 'Georgia');
    }
    for (const token of mine) {
      const wide = drawBookToken(token, tx, ty);
      if (compare?.own.includes(token.index)) {
        cornerSink = { into: bookDrawn.corners, token: token.index };
        corners(token.kind === 'mask' && token.id !== null ? tx + 9 : tx, ty, token.kind === 'mask' && token.id !== null ? 25 : 16, 15, MARK);
        cornerSink = null;
      }
      tx += wide;
    }
  }
}
// The line a screen reader gets for the open notebook: the page in words, and what a comparison marks.
let bookSaid = '';
let bookButtons = '';
function updateBook() {
  const parts = [];
  if (bookOpen()) {
    if (!observed.has(bookPage)) parts.push(t('bookUnseenCue', { time: formatTime(bookPage) }));
    else {
      const pages = bookPages();
      parts.push(t('bookPage', { n: number(pages.indexOf(bookPage) + 1), total: number(pages.length) }), describeHouse(board[bookPage], actor => {
        const id = pageTokens(bookPage).find(token => token.kind === 'mask' && token.mask === actor.mask)?.id;
        return id === null || id === undefined ? null : cast[id];
      }) + '.');
      const compare = bookCompare();
      if (compare) {
        const person = cast[selected];
        const tokens = pageTokens(bookPage);
        const seenAt = compare.own.map(index => tokens[index].room === undefined ? t(tokens[index].floor ? 'lower' : 'upper') : roomName(tokens[index].room));
        parts.push(t('bookAlibi', { room: roomName(claimHere(person, bookPage).room) }),
          seenAt.length ? t('bookSeen', { name: t(person.species), seen: seenAt.join(', ') }) : t('bookNoName', { name: t(person.species) }));
      }
    }
  }
  const line = parts.join(' ');
  if (line !== bookSaid) $('book').textContent = bookSaid = line;
  // The notebook's buttons: open or shut, and with the self-filling book open, its page turns and its time.
  const open = bookOpen();
  const pages = bookPages();
  const at = pages.indexOf(bookPage);
  const key = [c.practice, notebook, open, bookPage, pages.length, at, lang()].join();
  if (key === bookButtons) return;
  bookButtons = key;
  $('bookToggle').hidden = Boolean(c.practice);
  $('bookToggle').setAttribute('aria-label', t('bookButton'));
  $('bookToggle').setAttribute('aria-expanded', notebook);
  for (const id of ['bookPrev', 'bookTime', 'bookNext']) $(id).hidden = !open;
  $('bookPrev').setAttribute('aria-label', t('bookPrev'));
  $('bookNext').setAttribute('aria-label', t('bookNext'));
  $('bookTime').setAttribute('aria-label', t('bookGo', { time: formatTime(bookPage) }));
  $('bookPrev').setAttribute('aria-disabled', !(at === -1 ? pages.some(beat => beat < bookPage) : at > 0));
  $('bookNext').setAttribute('aria-disabled', !(at === -1 ? pages.some(beat => beat > bookPage) : at < pages.length - 1));
}
// Whose sound is whose, large enough to read (tester idea, beads lab-ikfz): shown over the house whenever a
// dark mark is in view or on the open notebook page, and no alibi card is using the space.
const legendShown = () => playing() && c.spec.blackout === true && selected === null && !stampArmed
  && Boolean(bookOpen() ? observed.has(bookPage) && board[bookPage].blackout : !notebook && time === beatNow() && board[beatNow()].blackout);
function drawSoundLegend() {
  if (!legendShown()) return;
  const cols = Math.ceil(cast.length / 2);
  const cell = Math.min(70, 276 / cols);
  rect(g, 180 - cols * cell / 2 - 4, 60, cols * cell + 8, 51, 12, '#3b2c43', '#c39480');
  for (const [index, person] of cast.entries()) {
    const row = Number(index >= cols);
    const inRow = row ? cast.length - cols : cols;
    const cx = 180 + (index - row * cols - (inRow - 1) / 2) * cell;
    const cy = 74 + row * 23;
    dot(cx - 15, cy, 10.5, '#f0cfb6', '#c58a86');
    animal(g, cx - 15, cy, 19, person.species, { head: true });
    rect(g, cx - 1, cy - 9, 30, 18, 6, '#5a4256', '#b193a5', 1);
    signature(g, cx + 14, cy, 22, person.sound);
  }
}

function drawPortraits() {
  const pts = portraitPoints();
  rect(g, 47, 423, 266, cast.length <= 4 ? 50 : 95, 19, '#412f45', '#a774817d');
  for (const [id, { x, y }] of pts.entries()) {
    const person = cast[id];
    const target = pointer?.type === 'stamp' && pointer.target === id;
    const wrong = run.rejected.includes(id);
    const chosen = selected === id;
    const armed = stampArmed && !wrong;
    rect(g, x - 24, y - 22, 48, 44, 10, wrong ? '#5c3d51' : chosen ? '#f7d49e' : '#ddac9c',
      target || armed ? CREAM : chosen ? GOLD : '#9b6375', target || armed || chosen ? 2.5 : 1.2);
    if (wrong) g.globalAlpha = .62;
    const hurt = lastShot?.id === id && !lastShot.solved && (phase - lastShot.at < .75 || run.outcome === 'wrong');
    animal(g, x, y - (c.spec.blackout ? 3 : 0), 39, person.species, { head: true, mood: hurt ? 'hurt' : null });
    if (pointer?.type === 'suspect' && pointer.suspect === id && !autoBook()) {
      g.beginPath();
      g.arc(x, y, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, (phase - pointer.at) / HOLD));
      g.strokeStyle = CREAM;
      g.lineWidth = 2.4;
      g.stroke();
    }
    if (!autoBook() && notes.some(entry => entry.id === id)) dot(x - 18, y - 13, 3, '#ffe9b4', '#a16c63');
    g.globalAlpha = 1;
    if (c.spec.blackout) {
      rect(g, x - 11, y + 10, 22, 9, 5, '#53405b');
      signature(g, x, y + 14.5, 19, person.sound);
    }
    if (armed) {
      line([[x - 19, y - 9], [x - 19, y - 16], [x - 12, y - 16]], INK, 1.8);
      line([[x + 19, y + 9], [x + 19, y + 16], [x + 12, y + 16]], INK, 1.8);
    }
    if (wrong) {
      dot(x + 18, y - 13, 7, '#603549', '#eaa69a');
      line([[x + 15.5, y - 15.5], [x + 20.5, y - 10.5]], CREAM, 1.4);
      line([[x + 20.5, y - 15.5], [x + 15.5, y - 10.5]], CREAM, 1.4);
    }
  }
}

function drawExchange(frame, actors) {
  if (!frame.exchange) return;
  const duo = frame.exchange.map(mask => actors.find(actor => actor.mask === mask));
  if (duo.some(actor => !actor)) return;
  const room = rooms[duo[0].room];
  const x = room.x + room.w - 33;
  const y = room.y + 22;
  rect(g, x - 30, y - 13, 60, 27, 8, '#fff1d9', '#945b6f', 1.6);
  costume(g, x - 18, y, 20, frame.exchange[0]);
  costume(g, x + 18, y, 20, frame.exchange[1]);
  text(g, '⇄', x, y, 13, INK);
}

function drawScene(frame, staticScene = false) {
  const outline = staticScene ? null : outlineState(frame);
  const claim = outline && claimHere(cast[selected], frame.beat);
  house(g, rooms, frame, c.crime, outline?.shrink === 0 ? claim.room : null, c.spec.site);
  if (outline?.shrink > 0) drawShrinkingOutline(rooms[claim.room], outline.shrink);
  if (frame.shutter) {
    drawShutter();
    return;
  }
  if (frame.blackout) {
    for (const item of frame.sounds) {
      const { x, y } = roomPoint(rooms[item.room], item.slot);
      rect(g, x - 13, y - 11, 26, 22, 7, '#4f3c58', '#b193a5');
      signature(g, x, y, 24, item.sound);
    }
    drawFloorSounds(frame);
    return;
  }
  for (const item of frame.evidence) trace(g, rooms[item.room], item.kind);
  if (!staticScene && tracks?.beat === frame.beat) trace(g, rooms[tracks.room], 'tracks');
  const actors = staticScene ? frame.actors.map(actor => ({ ...actor, ...roomPoint(rooms[actor.room], actor.slot), walk: 0 })) : actorPositions();
  for (const actor of [...actors].sort((a, b) => a.y - b.y)) {
    if (!staticScene && actor.portrait !== null && ((sceneGuide() && actor.portrait === selected) || actor.portrait === pointer?.target)) {
      dot(actor.x, actor.y - 2, 19, '#fff0bb50', '#fff0ce', 1.5);
    }
    const species = actor.portrait === null ? null : cast[actor.portrait].species;
    const hurt = actor.portrait !== null && lastShot?.id === actor.portrait && !lastShot.solved
      && phase - lastShot.at < .75;
    if (sceneGuide() && pointer?.type === 'suspect' && pointer.suspect === actor.portrait) {
      dot(actor.x, actor.y - 3, 21, '#fff0bb50', '#fff0ce', 2);
    }
    animal(g, actor.x, actor.y, staticScene ? 36 : 34, species, {
      phase: (calm.matches ? 0 : actor.walk ? time * 57 : phase * 3.2) + actor.x * .14,
      walk: calm.matches ? 0 : actor.walk, mask: actor.mask, facing: actor.facing,
      activity: actor.walk || actor.carry ? null : actor.room, mood: hurt ? 'hurt' : null,
    });
    if (actor.carry) {
      dot(actor.x + 12, actor.y - 12, 10, '#fff1d3', '#90586c');
      heldItem(g, actor.x + 12, actor.y - 12, 19, c.crime);
    }
  }
  if (!staticScene && tracks?.beat === frame.beat) trace(g, rooms[tracks.room], 'tracksSign');
  if (!staticScene) {
    drawExchange(frame, actors);
    drawMaskTags(frame, actors);
    drawTrail(frame, actors);
  }
}

// The outline lesson: the claimed-room outline closes onto the room sign,
// then the sign alone stays marked for this first comparison.
function drawShrinkingOutline(room, shrink) {
  const ease = shrink * shrink * (3 - 2 * shrink);
  const sign = { x: room.x + SIGN.x - SIGN.size / 2 - 3, y: room.y + SIGN.y - SIGN.size / 2 - 3, w: SIGN.size + 6, h: SIGN.size + 6 };
  const from = { x: room.x + 3.5, y: room.y + 4, w: room.w - 7, h: room.h - 8 };
  const mix = key => from[key] + (sign[key] - from[key]) * ease;
  rect(g, mix('x'), mix('y'), mix('w'), mix('h'), 4 + 6 * ease, null, '#fff5cb', 3.1);
}

// A floor case hears each suspect only on a floor. The symbols sit on a band
// across the whole floor, ordered by symbol, so their place names no room.
function floorBands() {
  const rows = [...new Set(rooms.map(room => room.y))];
  return rows.map(y => ({ x: 26, y: y + 64, w: 308, h: 34 }));
}
function drawFloorSounds(frame) {
  if (!frame.heard.length) return;
  for (const [floor, band] of floorBands().entries()) {
    const heard = frame.heard.filter(item => item.floor === floor);
    rect(g, band.x, band.y, band.w, band.h, 12, '#3d2f4dd8', '#c39fb0', 1.6);
    line([[band.x + 10, band.y - 6], [band.x + 2, band.y + band.h / 2], [band.x + 10, band.y + band.h + 6]], '#c39fb0', 1.6);
    line([[band.x + band.w - 10, band.y - 6], [band.x + band.w - 2, band.y + band.h / 2], [band.x + band.w - 10, band.y + band.h + 6]], '#c39fb0', 1.6);
    const step = Math.min(34, (band.w - 30) / Math.max(1, heard.length));
    heard.forEach((item, i) => {
      const x = band.x + band.w / 2 + (i - (heard.length - 1) / 2) * step;
      rect(g, x - 13, band.y + 6, 26, 22, 7, '#4f3c58', '#b193a5');
      signature(g, x, band.y + 17, 24, item.sound);
    });
  }
}
// Where a floor sound symbol is drawn, for the lesson bracket.
function floorSoundPoint(frame, sound) {
  const band = floorBands();
  const item = frame.heard.find(entry => entry.sound === sound);
  if (!item) return null;
  const heard = frame.heard.filter(entry => entry.floor === item.floor);
  const b = band[item.floor];
  const step = Math.min(34, (b.w - 30) / Math.max(1, heard.length));
  return { x: b.x + b.w / 2 + (heard.indexOf(item) - (heard.length - 1) / 2) * step, y: b.y + 17 };
}

const TAG = '#fff4e0';
function drawMaskTags(frame, actors) {
  for (const actor of actors) {
    const tag = maskTag(frame, actor);
    if (!tag) continue;
    const upper = actor.slot === 3;
    const x = actor.x - (upper ? 30 : 0);
    const y = actor.y - (upper ? 9 : 35);
    g.save();
    g.translate(x, y);
    if (upper) g.rotate(-Math.PI / 2);
    g.beginPath();
    g.moveTo(-5, 12);
    g.lineTo(0, 17);
    g.lineTo(5, 12);
    g.fillStyle = TAG;
    g.fill();
    g.restore();
    dot(x, y, 14, TAG, '#945b6f', 1.4);
    animal(g, x, y, 26, tag.species, { head: true });
  }
}

function teachingCue(frame) {
  if (time !== frame.beat) return 'settle';
  if (stampArmed) return 'armed';
  if (bookOpen()) {
    if (!observed.has(bookPage)) return 'bookUnseen';
    if (selected === null) return 'book';
    return claimHere(cast[selected], bookPage) ? 'bookCompare' : 'bookOther';
  }
  if (notebook) {
    if (noteFlash && phase - noteFlash.at < 3) {
      if (noteFlash.duplicate >= 0) return 'duplicate';
      if (noteFlash.full) return 'full';
    }
    return notes.length ? 'note' : 'pin';
  }
  if (wrongNotice) return 'wrong';
  if (frame.shutter) return 'shutter';
  if (frame.blackout) {
    if (selected !== null && !claimHere(cast[selected], frame.beat)) return 'blackoutJump';
    return c.spec.floors ? 'floors' : 'blackout';
  }
  if (selected === null && tracks?.beat === frame.beat) return 'tracks';
  if (selected === null) return guide().trail && c.trail && !trailBack && scrolled.has(c.carryBeat) ? 'trail' : 'inspect';
  const person = cast[selected];
  if (!claimHere(person, frame.beat)) return 'jump';
  if (person.claim2 && claims(person).some(mark => !scrolled.has(mark.beat))) return 'secondMark';
  return outlineState(frame) ? 'compare' : 'compareSign';
}

// The guide line in words on screen, in campaign cases 1 to WORDS_UNTIL (tester t1, note #268).
const WORDS_UNTIL = 7;
// Auto also explains the sound badges during a blackout (updateGuide).
const wordsShown = () => !c.practice && (options.get('hints') === 'always' || options.get('hints') === 'auto' && !daily && !inShift() && WORDS_UNTIL >= c.level);
function updateGuide(cue) {
  const key = cue === 'wrong' ? (inShift() ? (shiftRun.lives === 1 ? 'wrongLifeCue' : 'wrongLivesCue') : run.stars === 1 ? 'wrongOneCue' : 'wrongManyCue') : byKeys && KEY_WORDS[`${cue}Cue`] || `${cue}Cue`;
  const vars = cue === 'jump' ? { time: formatTime(jumpMark(cast[selected], beatNow()).beat) }
    : cue === 'bookUnseen' ? { time: formatTime(bookPage) } : cue === 'tracks' ? { room: roomName(tracks.room) } : { n: number(inShift() ? shiftRun.lives : run.stars) };
  // A case opened by a friend's link says so, and the time to beat, until the first alibi is opened.
  const challenged = dare !== null && !seen.size && cue === 'inspect';
  const message = challenged ? t('dareOpen', { time: clockLabel(dare.seconds) }) : t(key, vars);
  const guide = $('playGuide');
  if (guide.textContent !== message) guide.textContent = message;
  guide.dataset.cue = cue;
  const legend = challenged || options.get('hints') === 'auto' && ['blackout', 'blackoutJump', 'floors'].includes(cue) || cue === 'tracks' && options.get('hints') !== 'off';
  // Alone (no words line for the case), the legend is a short strip under the alibi card, clear of the room signs.
  guide.classList.toggle('legend', legend && !wordsShown());
  // Over the open self-filling notebook the words sit above it, in the space the alibi card and the sound
  // legend use; when either of those is there, the line is for screen readers only.
  guide.classList.toggle('above', bookOpen());
  guide.classList.toggle('shown', (wordsShown() || legend) && (!bookOpen() || selected === null && !legendShown()));
}

// "Hints: Early cases" lets a player past the lessons look first: outside cases 1 to 7 and the lesson cases, the
// pointing hand comes after six seconds without input. It used to point at the first portrait at once in every
// case, the Hard Daily and the Stakeout included. "Always" keeps the hand at once.
const HAND_WAIT = 6;
const handWaits = () => options.get('hints') === 'auto' && !wordsShown() && !(c.spec.tutorial && !daily) && phase - hintReady < HAND_WAIT;

function ghostTap(x, y, pulse) {
  dot(x, y, 9 + pulse * 7, '#fff1ce18', '#fff1ce', 1.6);
  hand(g, x + 5, y + pulse * 7);
}

function hintClaim(person, mark, pulse) {
  const point = claimPoint(person, mark);
  // On a split card frame the target half. A hand can hide the other time.
  if (person.claim2) rect(g, point.x - 67, 64, 74, 43, 9, null, '#8e5562', 1.5 + pulse);
  else ghostTap(point.x, point.y, pulse);
  markTick(mark.beat);
}

function corners(x, y, w, h, color = CREAM) {
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    line([[x + dx * (w - 5), y + dy * h], [x + dx * w, y + dy * h], [x + dx * w, y + dy * (h - 5)]], color, 2.1);
  }
  // The record the checks read is made here, where the strokes are made, with the colour they were made in.
  cornerSink?.into.push({ token: cornerSink.token, colour: color, strokes: 4 });
}

function markTick(beat) {
  const x = tickX(beat);
  line([[x - 5, replay.y - 24], [x, replay.y - 19], [x + 5, replay.y - 24]], CREAM, 2.1);
}

function drawNotebookHint(cue, pulse) {
  if (autoBook()) return; // the self-filling notebook has its own words (the book cues) and no pin to teach
  if (cue === 'pin') {
    const { x, y } = portraitPoints()[0];
    const travel = calm.matches ? 1 : Math.min(1, Math.max(0, (phase % 2.5 - 1.05) / .65));
    const progress = calm.matches ? .85 : Math.min(1, phase % 2.5 / .9);
    g.beginPath();
    g.arc(x, y, 23, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    g.strokeStyle = CREAM;
    g.lineWidth = 2;
    g.stroke();
    hand(g, x + 6, y + 11);
    if (travel > 0) {
      g.save();
      g.globalAlpha = .8;
      const toX = x + (108 - x) * travel;
      const toY = y + (noteRowY(0) - y) * travel;
      dot(toX, toY, 14, '#ffe6b9', '#87576b');
      animal(g, toX, toY, 24, cast[0].species, { head: true });
      g.restore();
    }
    return;
  }
  if (cue === 'duplicate') return;
  if (cue === 'note') {
    markTick(notes[0].beat);
    corners(178, noteRowY(0), 12, 12, '#7b4d56');
    if (pulse > .6 || calm.matches) hand(g, 182, noteRowY(0) + 5);
  }
  if (cue === 'full' || pulse > .6 || calm.matches) corners(254, noteRowY(0), 15, 15, '#7b4d56');
}

// The mark that decides an alibi: the false one for the liar, else the first.
const decidingMark = id => claims(cast[id]).find(mark => c.frames[mark.beat][id].room !== mark.room) ?? cast[id].claim;

function drawEvidencePair(context, x, y, id) {
  const claim = decidingMark(id);
  animal(context, x - 63, y, 23, cast[id].species, { head: true });
  rect(context, x - 47, y - 13, 25, 26, 5, '#fff0d2', '#ac7680');
  place(context, x - 34, y, 22, claim.room, c.spec.site);
  text(context, '=', x - 13, y, 15, CREAM);
  rect(context, x - 4, y - 13, 25, 26, 5, '#654b60', '#f9d8aa');
  place(context, x + 9, y, 22, c.frames[claim.beat][id].room, c.spec.site);
  clock(context, x + 34, y, 9, minute(claim.beat));
  text(context, formatTime(claim.beat), x + 65, y, 13, CREAM, 'Georgia');
}

function drawWrongCue() {
  rect(g, 68, 116, 224, 42, 12, '#3d2d46', '#e9b18e', 1.4);
  drawEvidencePair(g, 151, 137, lastShot.id);
  line([[237, 124], [237, 150]], '#ae7b83', 1);
  text(g, number(inShift() ? shiftRun.lives : run.stars), 252, 137, 15, CREAM);
  if (inShift()) lamp(271, 137, true);
  else star(g, 271, 137, 8, GOLD, '#80566d');
}

// The practice case points at exactly one thing: what the step asks for.
function drawCoaching() {
  if (wrongNotice) return;
  const pulse = calm.matches ? .55 : .5 - .5 * Math.cos(phase * 5);
  const now = STEPS[step];
  if (now.say === 'learnDrag') {
    const wave = calm.matches ? .62 : .5 - .5 * Math.cos((phase - stepAt) * 2.2);
    hand(g, tickX(Math.max(time, wave * (c.beatCount - 1))), replay.y + 4, -.19);
  } else if (now.say === 'learnStamp') {
    if (!stampArmed) ghostTap(homeStamp.x, homeStamp.y, pulse);
  } else if (now.who !== undefined && selected !== now.who) {
    const p = portraitPoints()[now.who];
    ghostTap(p.x, p.y, pulse);
  } else if (selected !== null && beatNow() !== c.incident) {
    const p = claimPoint(cast[selected], cast[selected].claim);
    ghostTap(p.x, p.y, pulse);
    markTick(c.incident);
  } else if (now.say === 'learnTrue' || now.say === 'learnLie') {
    // After a look, the finger shows the next move: the other portrait, or the stamp.
    if (phase - stepAt > LOOK_SECONDS) {
      const next = now.say === 'learnTrue' ? portraitPoints()[1] : homeStamp;
      ghostTap(next.x, next.y, pulse);
    }
    // The alibi's picture, the same picture in the house, and where they are.
    const actor = board[beatNow()].actors.find(entry => entry.portrait === selected);
    const room = rooms[cast[selected].claim.room];
    corners(150, 85, 20, 20, '#8e5562');
    corners(room.x + SIGN.x, room.y + SIGN.y, SIGN.size / 2 + 2 + pulse * 2, SIGN.size / 2 + 2 + pulse * 2);
    const at = roomPoint(rooms[actor.room], actor.slot);
    corners(at.x, at.y - 4, 21 + pulse * 2, 23 + pulse * 2, GOLD);
  }
}

function drawTeaching(frame, cue) {
  // A lost case's last moments show only the fall; no finger points at a next suspect.
  if (!cue || pointer || run.outcome === 'wrong') return;
  if (step !== null) { drawCoaching(); return; }
  const pulse = calm.matches ? .55 : .5 - .5 * Math.cos(phase * 5);
  // hints off: the question and the wrong-stamp cost stay; no finger points anywhere.
  if (options.get('hints') === 'off' && !notebook) {
    if (cue === 'wrong') drawWrongCue();
    else if (cue === 'armed') stamp(g, 180, 411, .67, true);
    else if (cue === 'inspect') {
      rect(g, 89, 63, 182, 35, 12, '#3b2c43', '#c39480');
      text(g, t('objective'), 180, 81, 17, CREAM, 'Georgia');
    }
    return;
  }
  if (notebook) { drawNotebookHint(cue, pulse); return; }
  if (cue === 'wrong') {
    drawWrongCue();
    if (phase - lastShot.at > .65 || calm.matches) {
      // Point only at a suspect not yet inspected. Once every face has been
      // seen, a hand on a portrait reads as "stamp this one", so none is drawn.
      const next = cast.find(person => !run.rejected.includes(person.id) && !seen.has(person.id));
      if (next) {
        const p = portraitPoints()[next.id];
        ghostTap(p.x, p.y, pulse);
      }
    }
    return;
  }
  if (cue === 'armed') {
    stamp(g, 180, 411, .67, true);
    return;
  }
  // The words line already asks "Who lied?" when it shows; one cue at a time.
  if (cue === 'inspect' && !wordsShown()) {
    rect(g, 89, 63, 182, 35, 12, '#3b2c43', '#c39480');
    text(g, t('objective'), 180, 81, 17, CREAM, 'Georgia');
  }
  if (selected === null) {
    if (help.shown || drawTimelineLesson()) return;
    const id = c.spec.tutorial === 'cast' && !seen.size ? cast.length - 1 : cast.findIndex(person => !seen.has(person.id) && !run.rejected.includes(person.id));
    if (id < 0 || handWaits()) return;
    const p = portraitPoints()[id];
    if (cue === 'blackout' || cue === 'floors') {
      // Ring the portrait's sound symbol and point at it from the left, so the
      // finger does not cover the symbol it teaches.
      dot(p.x, p.y + 14.5, 9 + pulse * 5, '#fff1ce18', '#fff1ce', 1.6);
      hand(g, p.x - 16 - pulse * 4, p.y + 15.5, Math.PI / 2);
    } else ghostTap(p.x, p.y, pulse);
    return;
  }
  const person = cast[selected];
  const target = jumpMark(person, frame.beat);
  if (cue === 'jump' || cue === 'shutter') {
    if (!handWaits()) hintClaim(person, target, pulse);
    if (cue === 'jump' && !help.shown) drawTimelineLesson();
    return;
  }
  if (frame.blackout) {
    const p = portraitPoints()[selected];
    corners(p.x, p.y + 14, 15, 8);
    corners(110, 102, 14, 7, '#8e5562');
    const match = soundGuide() && frame.sounds.find(item => item.sound === person.sound);
    const heard = soundGuide() && floorSoundPoint(frame, person.sound);
    if (match) {
      const { x, y } = roomPoint(rooms[match.room], match.slot);
      corners(x, y, 16 + pulse * 2, 13 + pulse * 2);
    } else if (heard) corners(heard.x, heard.y, 16 + pulse * 2, 13 + pulse * 2);
    if (cue === 'blackoutJump') {
      if (!handWaits()) hintClaim(person, target, pulse);
      return;
    }
  } else {
    const here = claimHere(person, frame.beat);
    const slot = person.claim2 ? claimSlots[claims(person).indexOf(here)] : null;
    if (slot) corners(slot.icon, 80, 16, 16, '#8e5562');
    else corners(150, 85, 20, 20, '#8e5562');
    // The room sign is marked only while the outline is taught.
    const outline = outlineState(frame);
    if (outline && (outline.shrink === 0 || outline.shrink >= 1)) {
      const room = rooms[here.room];
      corners(room.x + SIGN.x, room.y + SIGN.y, SIGN.size / 2 + 1 + pulse * 2, SIGN.size / 2 + 1 + pulse * 2);
    }
    if (cue === 'secondMark') {
      const other = claims(person).find(mark => mark !== here);
      if (!handWaits()) hintClaim(person, other, pulse);
    }
    if (!help.shown) drawTimelineLesson();
  }
  // A general rule beside the comparison. It does not mark any suspect as guilty.
  rect(g, 119, 117, 122, 33, 10, '#3d2d46', '#bf8b84');
  dot(136, 133, 5, '#f1c288');
  text(g, '≠', 154, 133, 15, CREAM);
  rect(g, 168, 128, 10, 10, 1, '#f1c288');
  text(g, '→', 191, 133, 18, CREAM);
  stamp(g, 219, 132, .54);
}

function drawLoupe() {
  if (!loupe) return;
  if (!playing() || notebook || phase - loupe.at > LOUPE.idle) { loupe = null; return; }
  const marks = loupeMarks();
  const left = marks[0].x - LOUPE.w / 2 - 4;
  const right = marks.at(-1).x + LOUPE.w / 2 + 4;
  rect(g, left, LOUPE.y - LOUPE.h / 2 - 4, right - left, LOUPE.h + 8, 11, '#2c2337', '#c69496', 1.5);
  for (const mark of marks) {
    const now = mark.beat === beatNow();
    rect(g, mark.x - LOUPE.w / 2, mark.y - LOUPE.h / 2, LOUPE.w, LOUPE.h, 9, now ? '#6d4a58' : '#403047', now ? GOLD : '#987184', now ? 2 : 1.2);
    clock(g, mark.x, mark.y - 7, 11, minute(mark.beat));
    text(g, formatTime(mark.beat), mark.x, mark.y + 14, 11, CREAM, 'Georgia');
    if (mark.beat === c.shutterBeat || board[mark.beat].blackout) dot(mark.x + 20, mark.y - 15, 3, '#dcb58d');
  }
  loupe.shown = true;
}

// The carrier lesson: ring the carrier on the hand-off mark, then point one
// mark back, where the item's last room is framed and everyone who stood with
// the carrier gets an item badge. The badge marks who could have handed it.
function drawTrail(frame, actors) {
  if (!guide().trail || !c.trail || run.rejected.length) return;
  const pulse = calm.matches ? .55 : .5 - .5 * Math.cos(phase * 5);
  if (frame.beat === c.carryBeat) {
    const carrier = actors.find(actor => actor.carry);
    if (carrier) corners(carrier.x, carrier.y - 4, 21 + pulse * 2, 23 + pulse * 2, GOLD);
  } else if (frame.beat === c.trail.beat && scrolled.has(c.carryBeat)) {
    const room = rooms[c.trail.room];
    corners(room.x + room.w / 2, room.y + room.h / 2 + 2, room.w / 2 - 3, room.h / 2 - 4, GOLD);
    const seat = c.frames[c.trail.beat][c.carrier];
    for (const actor of actors) {
      if (actor.room !== c.trail.room || actor.slot === seat.slot) continue;
      const x = actor.x + (actor.slot === 3 ? -27 : 9);
      const y = actor.y - (actor.slot === 3 ? 5 : 30);
      dot(x, y, 9, '#fff1d3', '#90586c');
      heldItem(g, x, y, 14, c.crime);
    }
  }
}

function drawTimelineLesson() {
  const lesson = c.spec.tutorial;
  if (run.rejected.length) return false;
  const age = Math.max(0, phase - hintReady);
  if (age < .45) return false;
  const wave = calm.matches ? .62 : .5 - .5 * Math.cos(age * 3.6);
  const tickHand = (from, to) => hand(g, tickX(from + (to - from) * wave), replay.y + 4, -.19);
  if (guide().trail && c.trail && !trailBack) {
    if (scrolled.has(c.carryBeat)) tickHand(c.carryBeat, c.trail.beat);
    else tickHand(c.carryBeat, c.carryBeat);
    return true;
  }
  if (daily) return false;
  if (lesson === 'masks' && !scrolled.has(c.exchangeBeat)) {
    if (scrolled.has(2) && scrolled.has(3)) tickHand(c.exchangeBeat - 1, c.exchangeBeat);
    else tickHand(2, 3);
  } else if (lesson === 'blackout' && !scrolled.has(c.blackoutBeat)) {
    tickHand(c.blackoutBeat, c.blackoutBeat);
  } else return false;
  return true;
}

function drawShutter() {
  for (const { x, y, w, h } of rooms) {
    rect(g, x + 2, y + 5, w - 4, h - 9, 2, '#432c44', '#bd8c88', 1);
    for (let panel = 0; panel < 5; panel++) {
      const dx = x + 3 + panel * (w - 6) / 5;
      rect(g, dx, y + 6, (w - 6) / 5, h - 11, 3, panel % 2 ? '#493048' : '#52354e');
    }
  }
  const room = rooms[c.crimeRoom];
  const x = room.x + room.w / 2;
  const y = room.y + 55;
  rect(g, x - 29, y - 24, 58, 48, 8, '#251c32', '#dba97e', 1.7);
  rect(g, x - 16, y - 29, 18, 6, 2, '#dba97e');
  pathShutter(x, y);
  line([[x - 22, y + 16], [x + 22, y - 16]], '#251c32', 7);
  line([[x - 22, y + 16], [x + 22, y - 16]], '#f7c77e', 3);
}

function pathShutter(x, y) {
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    line([[x + 18 * Math.cos(a), y + 18 * Math.sin(a)],
      [x + 7 * Math.cos(a + .9), y + 7 * Math.sin(a + .9)]], '#dfb188', 2);
  }
  dot(x, y, 5, '#f7c77e');
}

function drawReveal() {
  const elapsed = phase - revealStart;
  const after = elapsed >= 1.28;
  const room = rooms[c.crimeRoom];
  const x = room.x + room.w / 2 - 9;
  const y = room.y + 78;
  house(g, rooms, { incident: after, blackout: false }, c.crime, c.crimeRoom, c.spec.site);
  rect(g, 14, 123, 332, 295, 10, '#211729bd');
  const zoom = Math.min(2.05, 288 / room.w);
  const inset = { x: (W - room.w * zoom) / 2, y: 183, w: room.w * zoom, h: room.h * zoom };
  rect(g, inset.x - 5, inset.y - 5, inset.w + 10, inset.h + 10, 12, '#4d3347', '#e4b48d', 2.1);
  g.save();
  g.translate(inset.x, inset.y);
  g.scale(zoom, zoom);
  g.translate(-room.x, -room.y);
  g.beginPath();
  g.roundRect(room.x, room.y, room.w, room.h, 4);
  g.clip();
  house(g, rooms, { incident: after, blackout: false }, c.crime, c.crimeRoom, c.spec.site);

  const person = cast[c.culprit];
  const travel = calm.matches ? 1 : Math.min(1, elapsed / .95);
  const fall = Math.max(0, Math.min(1, (elapsed - 1.67) / .49));
  const jump = calm.matches ? Number(fall > 0) : fall;
  const startX = room.x + room.w - 17;
  const actorX = startX + (x - startX) * travel;
  const itemY = y - 9 + jump * jump * 25;
  if (after) {
    if (c.crime === 1 && jump < .08) {
      for (let i = 0; i < 3; i++) dot(x - 5 + i * 4, room.y + 55 - i * 3, 1.7, '#e977a6');
    }
    heldItem(g, actorX + 12 + jump * 15, itemY, 23, c.crime);
  } else if (c.crime === 1) {
    heldItem(g, actorX - 12, y - 5, 20, c.crime);
  }
  animal(g, actorX, y + (jump && jump < 1 && !calm.matches ? -4 : 0), 41, person.species, {
    walk: travel < 1 ? 1 : 0, phase: elapsed * 22, facing: -1, mood: jump > 0 ? 'caught' : null,
  });
  if (jump > 0) {
    const stampY = y - 50 - Math.sin(jump * Math.PI) * 9;
    stamp(g, actorX + 1, stampY, .65, true);
    if (jump > .72) star(g, actorX + 22, y - 22, 7, GOLD, INK);
  }
  g.restore();
  rect(g, 123, 67, 114, 52, 15, '#39283e', '#cc9b83', 1.5);
  clock(g, 148, 93, 13, minute(c.incident));
  text(g, '↶', 181, 92, 24, GOLD);
  eventIcon(g, 215, 92, 28, c.crime, after);
  if (inShift()) for (let i = 0; i < SHIFT_LIVES; i++) lamp(155 + i * 25, 497, i < shiftRun.lives, 1.3);
  else for (let i = 0; i < 3; i++) star(g, 155 + i * 25, 497, 9, i < run.stars ? GOLD : '#584054', '#a87372');
}

function drawShot() {
  if (!lastShot || lastShot.solved || phase - lastShot.at > .65 || calm.matches) return;
  const { x, y } = portraitPoints()[lastShot.id];
  const t = (phase - lastShot.at) / .65;
  g.save();
  g.globalAlpha = 1 - t;
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * i / 3;
    star(g, x + Math.cos(a) * (23 + t * 15), y + Math.sin(a) * (19 + t * 11), 3.4, '#e88b89');
  }
  g.restore();
}

function drawMenu() {
  g.save();
  g.translate(-4, 25);
  g.scale(1.02, 1.02);
  drawScene(board[0], true);
  g.restore();
  // Three miniature case emblems on the menu's title plate.
  rect(g, 111, 112, 138, 32, 12, '#3f3045', '#b5818580');
  for (const crime of [0, 1, 2]) {
    const x = 137 + crime * 43;
    dot(x, 128, 12, ['#624052', '#5d555e', '#684456'][crime], '#ba8386');
    eventIcon(g, x, 128, 21, crime, crime !== 0);
  }
}

function draw() {
  const dpr = window.devicePixelRatio || 1;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#272036';
  g.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);
  g.translate(originX, originY);
  g.scale(scale, scale);
  if (shake && !calm.matches) {
    const k = 1 - (phase - shake.at) / .35;
    if (k <= 0) shake = null;
    else g.translate(Math.sin(phase * 90) * shake.size * k, Math.cos(phase * 70) * shake.size * .4 * k);
  }
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const frame = board[beatNow()];
  const cue = playing() ? teachingCue(frame) : null;
  sky(g, c.spec.site, calm.matches ? 0 : phase);
  if (screen === 'reveal') { drawReveal(); return; }
  if (screen === 'menu' || screen === 'cases' || screen === 'calendar' || screen === 'gallery' && galleryFrom === 'cases') { drawMenu(); return; }
  drawScene(frame);
  heading(frame);
  // The notebook's only source: a mark is written down when the replay rests on it with the house in view.
  if (playing() && !c.practice && !notebook && time === frame.beat && pointer?.type !== 'clock') {
    rest = rest.beat === frame.beat ? { beat: frame.beat, frames: rest.frames + 1 } : { beat: frame.beat, frames: 1 };
    if (rest.frames >= REST_FRAMES) { lastRest = frame.beat; writePage(frame); }
  } else rest = { beat: -1, frames: 0 };
  if (cue && step === null) updateGuide(cue);
  if (playing()) { updateBoard(frame); updateBook(); }
  drawClaim(frame);
  drawSoundLegend();
  drawPortraits();
  drawReplay(frame);
  drawNotebook(cue);
  drawTeaching(frame, cue);
  drawLoupe();
  drawShot();
  drawFalling();
  if (pointer?.type === 'stamp') {
    g.save();
    g.globalAlpha = .8;
    stamp(g, pointer.x, Math.max(23, pointer.y - 31), .95, pointer.target !== null && pointer.target !== undefined);
    g.restore();
    dot(pointer.x, pointer.y, 5.5, '#fff1ce40', CREAM, 1.1);
  }
}

// The loss card replays the liar's contradiction once: the liar's head sits in
// the claimed room, then crosses to where they really were at that mark.
const REVEAL_MOVE = 1.4;
let resultStart = 0;
function drawLossReveal(context, progress) {
  const person = cast[c.culprit];
  const lie = decidingMark(person.id);
  const ease = k => k * k * (3 - 2 * k);
  const move = ease(Math.min(1, Math.max(0, (progress - .25) / .55)));
  for (const [i, id] of run.rejected.entries()) {
    const x = 106 + i * 34;
    rect(context, x - 13, 13, 26, 25, 6, '#734d61', '#bd8790');
    animal(context, x - 1, 25, 21, cast[id].species, { head: true });
    rect(context, x + 4, 25, 11, 11, 6, '#603549', '#eaa69a');
    text(context, '×', x + 9.5, 30.5, 10, CREAM);
  }
  rect(context, 14, 17, 62, 68, 12, '#e6b59f', '#f6c17b', 2.4);
  animal(context, 45, 50, 52, person.species, { head: true, mood: 'caught' });
  rect(context, 89, 47, 34, 34, 7, '#fff0d2', '#ac7680');
  place(context, 106, 64, 26, lie.room, c.spec.site);
  rect(context, 157, 47, 34, 34, 7, '#654b60', '#f9d8aa');
  place(context, 174, 64, 26, c.frames[lie.beat][person.id].room, c.spec.site);
  context.save();
  context.globalAlpha = Math.min(1, Math.max(0, (progress - .7) / .3));
  text(context, '≠', 140, 64, 19, CREAM);
  clock(context, 213, 64, 12, minute(lie.beat));
  context.restore();
  animal(context, 112 + 56 * move, 72 - 14 * Math.sin(Math.PI * move), 19, person.species, { head: true });
}

function drawResult() {
  const progress = calm.matches ? 1 : Math.min(1, (performance.now() - resultStart) / 1000 / REVEAL_MOVE);
  if (lossReveal && progress < 1) {
    const resultRun = run;
    requestAnimationFrame(() => { if (screen === 'done' && run === resultRun) drawResult(); });
  }
  const context = $('resultArt').getContext('2d');
  context.setTransform(2, 0, 0, 2, 0, 0);
  context.clearRect(0, 0, 240, 107);
  const person = cast[c.culprit];
  rect(context, 1, 9, 238, 93, 15, '#48354c', '#936678');
  if (run.outcome === 'solved') {
    rect(context, 17, 22, 62, 65, 12, '#e6b59f', '#aa7181', 2);
    animal(context, 48, 54, 56, person.species, { head: true });
    star(context, 74, 24, 8, GOLD, '#aa7181');
    const lie = decidingMark(person.id);
    place(context, 107, 47, 27, lie.room, c.spec.site);
    text(context, '≠', 132, 47, 19, CREAM);
    place(context, 157, 47, 27, c.frames[lie.beat][person.id].room, c.spec.site);
    clock(context, 208, 42, 13, minute(lie.beat));
    text(context, formatTime(lie.beat), 208, 64, 12, CREAM, 'Georgia');
  } else if (lossReveal) {
    drawLossReveal(context, progress);
  } else {
    for (const [i, id] of run.rejected.entries()) {
      const x = 82 + i * 38;
      rect(context, x - 15, 16, 30, 29, 7, '#734d61', '#bd8790');
      animal(context, x - 1, 30, 25, cast[id].species, { head: true });
      rect(context, x + 5, 31, 13, 13, 7, '#603549', '#eaa69a');
      text(context, '×', x + 11.5, 37, 12, CREAM);
    }
    drawEvidencePair(context, 120, 62, run.rejected.at(-1));
  }
  const solved = run.outcome === 'solved';
  if (lossReveal || inShift()) return;
  for (let i = 0; i < 3; i++) star(context, (solved ? 132 : 96) + i * 24, solved ? 76 : 87, 8, i < run.stars ? GOLD : '#6e4b64', '#dc9d81');
}

let shareFile = null;
const shareFilename = () => `${t('title').toLocaleLowerCase(lang())}.png`;

function showShareStatus(key, icon) {
  const status = $('shareStatus');
  status.querySelector('span').textContent = key ? t(key) : '';
  status.querySelector('path').setAttribute('d', icon || '');
  status.querySelector('svg').toggleAttribute('hidden', !icon);
}

function openShare() {
  const card = $('shareArt');
  const context = card.getContext('2d');
  context.setTransform(3, 0, 0, 3, 0, 0);
  rect(context, 0, 0, 240, 168, 0, '#36263e');
  rect(context, 6, 6, 228, 156, 14, '#51364d', '#e2ab83', 2);
  rect(context, 13, 13, 214, 142, 10, null, '#ae7985');
  const title = `${t('title')} · ${t(hard ? 'hardDaily' : 'daily')}`;
  text(context, title, 120, 31, 20, CREAM, 'Georgia');
  star(context, 51, 68, 6, GOLD);
  star(context, 189, 62, 4, GOLD);
  rect(context, 94, 47, 52, 44, 10, '#ead2b5', '#a6737a', 1.7);
  eventIcon(context, 120, 69, 42, c.crime, false);
  for (const i of [0, 1, 2]) star(context, 93 + i * 27, 108, 10, i < run.stars ? GOLD : '#6c4a63', '#e7ac89');
  const date = dateLabel(day);
  const time = clockLabel(solvedSeconds);
  text(context, date, 120, 132, 14, CREAM, 'Georgia');
  text(context, time, 120, 146, 12, CREAM, 'Georgia');
  card.setAttribute('aria-label', t('shareCardLabel', {
    title, date, time, stars: starLabel(run.stars),
  }));
  shareFile = null;
  showShareStatus();
  $('dareField').hidden = $('dareNote').hidden = true; // a link shown for another day's card
  $('sendShare').disabled = true;
  card.toBlob(blob => {
    if (blob) shareFile = new File([blob], shareFilename(), { type: 'image/png' });
    $('sendShare').textContent = t(canShareImage() ? 'shareImage' : 'saveImage');
    $('sendShare').disabled = false;
  });
  setScreen('sharing');
}

function canShareImage() {
  return shareFile && navigator.share && navigator.canShare?.({ files: [shareFile] });
}

async function shareImage() {
  try {
    if (canShareImage()) {
      await navigator.share({ files: [shareFile] });
      showShareStatus('imageShared', 'm4 12 5 5 11-11');
      return;
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      showShareStatus('shareCanceled', 'm7 7 10 10m0-10L7 17');
      return;
    }
  }
  const link = document.createElement('a');
  link.href = $('shareArt').toDataURL('image/png');
  link.download = shareFilename();
  link.click();
  showShareStatus('downloadStarted', 'M12 4v10m-4-4 4 4 4-4M5 15v5h14v-5');
}

function cssPoint(p) {
  const box = canvas.getBoundingClientRect();
  return { x: box.left + originX + scale * p.x, y: box.top + originY + scale * p.y };
}

window.alibiState = () => ({
  screen, paused: screen === 'paused', level: c.level, daily, hard, day, time, frame: beatNow(), stars: run.stars,
  selected, outcome: run.outcome, variant, lossReveal: screen === 'done' && lossReveal ? c.culprit : null, streak: profile.daily.streak, hardStreak: profile.hardDaily.streak,
  site: c.spec.site, hardUnlocked: hardUnlocked(), notes: notes.map(entry => ({ ...entry })), notebook, solvedSeconds,
  revealStage: screen === 'reveal' ? Math.min(2, Math.floor((phase - revealStart) / .86)) : null,
  points: {
    clock: { ...cssPoint(replay), endX: cssPoint({ x: replay.endX, y: replay.y }).x,
      ticks: board.map((_, beat) => cssPoint({ x: tickX(beat), y: replay.y })) },
    stamp: cssPoint(homeStamp),
    notebook: cssPoint(notebookButton),
    notes: notes.map((_, index) => ({ ...cssPoint({ x: 170, y: noteRowY(index) }),
      remove: cssPoint({ x: 256, y: noteRowY(index) }) })),
    suspects: portraitPoints().map(cssPoint),
    actors: actorPositions().filter(a => a.portrait !== null).map(a => ({ id: a.portrait, ...cssPoint(a) })),
    loupe: loupe ? loupeMarks().map(mark => ({ beat: mark.beat, ...cssPoint(mark), w: LOUPE.w * scale, h: LOUPE.h * scale })) : null,
    claim: selected === null ? [] : claims(cast[selected]).map(mark => ({ beat: mark.beat, room: mark.room, ...cssPoint(claimPoint(cast[selected], mark)) })),
    signs: rooms.map(room => ({ ...cssPoint({ x: room.x + SIGN.x, y: room.y + SIGN.y }), size: SIGN.size * scale })),
  },
  loupeOpen: Boolean(loupe), loupeShown: Boolean(loupe?.shown), trailBack, step, shiftTick, shiftMoved,
  book: { auto: autoBook(), open: bookOpen(), page: bookPage, pages: bookPages(), opens: bookOpens, compare: bookOpen() ? bookCompare() : null,
    entries: Object.fromEntries(bookPages().map(beat => [beat, pageTokens(beat)])),
    drawn: bookOpen() ? bookDrawn : null, armed: stampArmed,
    said: $('book').textContent, legend: legendShown(),
    points: { prev: cssPoint({ x: BOOK.x + 30, y: BOOK.y + 22 }), next: cssPoint({ x: BOOK.x + BOOK.w - 30, y: BOOK.y + 22 }),
      title: cssPoint({ x: 180, y: BOOK.y + 22 }), body: cssPoint({ x: 180, y: BOOK.rowsY + 100 }) } },
  shift: shiftRun && { ...shiftRun }, shiftBest: shiftSave.best, rank: rank(), options: options.snapshot(),
  rejected: [...run.rejected], late, dare: dare && { ...dare }, tracks: tracks && { ...tracks }, handWaits: playing() && handWaits(),
  arrows: ARROWS.map(arrow => cssPoint({ x: arrow.x, y: replay.y })),
  words: $('playGuide').classList.contains('shown'), fx: fxLog(),
});

let last = performance.now();
function animate(now) {
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000));
  last = now;
  // A brisk pace plays the reveal 1.7 times as fast.
  if (!document.hidden && screen !== 'paused' && screen !== 'done' && screen !== 'sharing') phase += dt * (screen === 'reveal' && brisk() ? 1.7 : 1);
  if (playing() && pointer?.type === 'suspect' && !c.practice && !autoBook() && phase - pointer.at >= HOLD) {
    markNote(pointer.suspect); // a pin is a notebook input: the press ends here
  }
  if (screen === 'reveal') {
    if (!revealSound && phase - revealStart >= 1.28) {
      revealSound = true;
      fx('reveal', () => { for (const frequency of [392, 523, 659]) snd.tone(frequency, .34, .052, 'triangle', 23); });
    }
    // The stamp lands on the liar: a thump and a small jolt.
    if (!revealThump && phase - revealStart >= 2.16) {
      revealThump = true;
      fx('reveal-stamp', () => { snd.tone(98, .2, .16, 'sine', -40); snd.noise(.06, .12, 300); }, () => { shake = { at: phase, size: 3 }; });
    }
    if (phase - revealStart >= REVEAL_DURATION) finishReveal();
  }
  updateCoach();
  draw();
  requestAnimationFrame(animate);
}

// A reload can resume this tab. Durable progress stays in the original local save.
addEventListener('pagehide', () => {
  try {
    const between = inShift() && run.outcome === 'solved';
    const held = screen === 'paused' || screen === 'rules' && rulesFrom === 'paused';
    if (c.practice || run.outcome && !between || !playing() && !held && !between) {
      sessionStorage.removeItem(KEY);
      sessionStorage.removeItem(BOOK_KEY);
      return;
    }
    // The notebook's pages travel beside the checkpoint, in their own key; the checkpoint keeps its format. The
    // old pages go first and the new ones are written only after the checkpoint, with the case they belong to,
    // so pages can never be read into another case.
    sessionStorage.removeItem(BOOK_KEY);
    sessionStorage.setItem(KEY, JSON.stringify({
      version: 1,
      seed, level: c.level, variant, daily, hard, day, frame: between ? 0 : beatNow(), selected: between ? null : selected, rejected: between ? [] : run.rejected,
      ...(inShift() ? { shift: shiftRun, shiftTick } : {}),
      // A past day's case from the calendar: without this a reload would resume it as today's Daily and write the streak.
      ...(late ? { late: true } : {}),
      notes: between ? [] : notes, notebook: between ? false : notebook, seen: between ? [] : [...seen], scrolled: between ? [] : [...scrolled],
      elapsed: between ? 0 : playedMs + (playing() ? performance.now() - activeSince : 0),
    }));
    if (!between) sessionStorage.setItem(BOOK_KEY, JSON.stringify({ version: 3, case: bookCase(),
      seen: bookPages().map(beat => [beat, observed.get(beat)]), page: bookPage, opens: bookOpens }));
  } catch { /* Storage can be unavailable in private browsing. */ }
});

// What a checkpoint remembers of the looking done in a case: the clock mark, the open alibi, the notes, the
// alibis opened and the marks visited. One test for the campaign, the dailies and the Stakeout.
function validLooking(saved, next) {
  const index = (value, limit) => Number.isInteger(value) && value >= 0 && value < limit;
  const suspect = id => index(id, next.cast.length);
  const mark = beat => index(beat, next.beatCount);
  return mark(saved.frame) && (saved.selected === null || suspect(saved.selected))
    && Array.isArray(saved.notes) && saved.notes.length <= 3 && saved.notes.every(note =>
      note && suspect(note.id) && mark(note.beat) && index(note.room, next.spec.rooms))
    && Array.isArray(saved.seen) && saved.seen.every(suspect)
    && Array.isArray(saved.scrolled) && saved.scrolled.every(mark)
    && Number.isFinite(saved.elapsed) && saved.elapsed >= 0;
}
function restoreLooking(saved) {
  time = saved.frame;
  selected = saved.selected;
  notes = saved.notes;
  notebook = saved.notebook === true;
  seen = new Set(saved.seen);
  scrolled = new Set(saved.scrolled);
  playedMs = saved.elapsed;
}
// The self-filling notebook's pages are taken back only for the very case they were written in (every identity
// field equal), and only in the shape this build writes. A kept page is read as it was written; only its shape is
// checked, so a bad record cannot break the page.
function restoreBook(book, next, frame) {
  const index = (value, limit) => Number.isInteger(value) && value >= 0 && value < limit;
  const suspect = id => index(id, next.cast.length);
  const mark = beat => index(beat, next.beatCount);
  const mine = bookCase();
  const whole = (value, limit) => value === undefined || value === null || index(value, limit);
  const kinds = list => Array.isArray(list) && list.length <= 16 && list.every(token => token && ['face', 'mask', 'sound'].includes(token.kind)
    && whole(token.room, next.spec.rooms) && whole(token.floor, 2) && whole(token.id, next.cast.length) && whole(token.mask, 8) && whole(token.sound, 8)
    && (token.kind !== 'face' || suspect(token.id)) && (token.kind !== 'mask' || index(token.mask, 8)) && (token.kind !== 'sound' || index(token.sound, 8)));
  if (book?.version === 3 && book.case && Object.keys(mine).every(key => book.case[key] === mine[key])
    && Object.keys(book.case).length === Object.keys(mine).length
    && Array.isArray(book.seen) && book.seen.length <= next.beatCount
    && book.seen.every(entry => Array.isArray(entry) && entry.length === 2 && mark(entry[0]) && kinds(entry[1])) && mark(book.page)) {
    observed = new Map(book.seen);
    bookPage = book.page;
    lastRest = frame;
    if (validTime(book.opens)) bookOpens = book.opens;
  }
}

// A reload in the middle of a Stakeout deals the same case again, with the lamps the run had, and (2026-12-22)
// with the clock mark, the open alibi, the notes and the notebook pages the player had.
function reopenShift(saved, book) {
  if (!validShift(saved.shift) || !shiftUnlocked()) return;
  const rejected = Array.isArray(saved.rejected) ? saved.rejected : [];
  // The reloaded tab goes on when storage still holds what it last saw: the same tick of the same run, or no
  // checkpoint when it had none (nothing in the run yet, or storage that takes no writes). Otherwise another tab
  // went on or ended it, and the menu shows that. A tab checkpoint from before ticks (the build before
  // 2026-12-22 kept a Stakeout only there) goes on unless storage holds another state of a run.
  const kept = save.readJson(RUN_KEY);
  const tick = validTime(saved.shiftTick) ? saved.shiftTick : null;
  const same = !validShift(kept) ? !tick
    : kept.seed === saved.shift.seed && (tick === null ? kept.n === saved.shift.n && kept.lives === saved.shift.lives : tickOf(kept) === tick);
  if (!same) return;
  shiftTick = validShift(kept) ? tickOf(kept) : 0;
  dealShift(shiftShape(saved.shift), true);
  if (!rejected.every(id => Number.isInteger(id) && c.cast[id] && id !== c.culprit) || rejected.length > 7) return setScreen('paused');
  run = { ...run, rejected };
  if (validLooking(saved, c)) {
    restoreLooking(saved);
    restoreBook(book, c, saved.frame);
  } else if (Number.isFinite(saved.elapsed) && saved.elapsed >= 0) playedMs = saved.elapsed;
  if (!shiftTick) keepShift(); // a run that only the tab held is kept from here on
  setScreen('paused');
}

function reopenInvestigation() {
  let saved;
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    saved = JSON.parse(raw);
  } catch { return; }
  let book = null;
  try {
    book = JSON.parse(sessionStorage.getItem(BOOK_KEY));
    sessionStorage.removeItem(BOOK_KEY);
  } catch { /* no notebook marks to bring back */ }
  if (saved?.version !== 1 || performance.getEntriesByType('navigation')[0]?.type !== 'reload') return;
  if (saved.shift) { reopenShift(saved, book); return; }
  if (saved.seed !== seed || !validLevel(saved.level) || (saved.daily && !validDay(saved.day))
    || (saved.hard && !hardUnlocked())) return;
  // Checkpoints from before retry variants have none: the case itself.
  const savedVariant = saved.daily ? 0 : saved.variant ?? 0;
  if (!validTime(savedVariant)) return;
  const next = saved.daily ? dailyCase(saved.day, saved.hard) : caseVariant(saved.level, savedVariant, seed);
  const suspect = id => Number.isInteger(id) && id >= 0 && id < next.cast.length;
  // A checkpoint from an older build may have rejected the current liar.
  if (!validLooking(saved, next) || !Array.isArray(saved.rejected) || saved.rejected.length >= 3 || !saved.rejected.every(suspect)
    || saved.rejected.includes(next.culprit)) return;
  // A casebook case stays one across the reload; a checkpoint that claims a day not yet over is not one.
  const isLate = saved.daily && saved.late === true && saved.day < dayKey();
  start(saved.daily, saved.level, saved.hard, saved.day, { case: next, variant: savedVariant }, { late: isLate });
  restoreLooking(saved);
  run = { stars: 3 - saved.rejected.length, rejected: saved.rejected, outcome: null };
  restoreBook(book, next, saved.frame);
  setScreen('paused');
}

// ?daily=1 and ?daily=hard open today's case from a cold load (the Hard Daily only once it is unlocked); with
// &day=YYYY-MM-DD a past day's case opens as a casebook case. A reload checkpoint wins over the link.
function openLink() {
  const want = dared ? (dared.hard ? 'hard' : '1') : params.get('daily');
  if (want !== '1' && want !== 'hard') return;
  const date = dared ? dared.day : params.get('day');
  const today = dayKey();
  if (date === null || date === today) start(true, profile.level, want === 'hard');
  else if (validDay(date) && date < today && date >= CASEBOOK_FROM) start(true, profile.level, want === 'hard', date, null, { late: true });
}

menu();
reopenInvestigation();
if (screen === 'menu') openLink();
requestAnimationFrame(animate);
