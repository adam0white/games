import { create, step, view, LEVELS, CLASSIC, DT, dailySpec, dayNumber, orderAhead } from './sim.js';
import { W as WORDS } from './words.js';
import { lean, mark, GLOW } from './timing.js';
import { read, write, readJson, writeJson } from '../../kit/save.js';
import { sound } from '../../kit/audio.js';
import { music } from '../../kit/music.js';
import { onLeave, isPauseKey, slowPace } from '../../kit/pause.js';
import { keyAssist, keyLine } from '../../kit/keys.js';
import { lab } from '../../kit/lab.js';
import { home } from '../../kit/home.js';
import { tomorrow } from '../../kit/tomorrow.js'; // one quiet line on a daily's result: when the next one comes, and /today/
import { shareImage, shareText } from '../../kit/share.js';
import { dayCard, dayLabel as cardDayLabel } from '../../kit/daycard.js';
import { playZoom } from '../../kit/zoom.js';
import { screens } from '../../kit/screens.js';
import { hint } from '../../kit/hint.js';
import { askedDay } from '../../kit/seed.js';
import { utcDay } from '../../kit/daily.js';
import { settings as choices } from '../../kit/settings.js';

playZoom({ surface: '#c, .pad' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const t = WORDS.t;
const $ = id => document.getElementById(id), query = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const landscape = matchMedia('(orientation: landscape) and (max-height: 480px)');
// Storage. `night-bells:save` keeps main's format exactly (stars for nights 1-8). New state has new keys.
const KEY = 'night-bells:save', MORE = 'night-bells:more', MUSIC = 'night-bells:music', DAILY = 'night-bells:daily';
// Polish round 2026-12-22, new keys: the run of days the daily was rung on, and the longest run of true rings.
const STREAK = 'night-bells:streak', RECORDS = 'night-bells:records';
const HINT_LIFT = 20, HINT_HEIGHT = 53;
const palettes = {
  amber: { sky:'#111e30', horizon:'#334956', stone:'#304150', edge:'#4d5d65', accent:'#ffcd75', ink:'#f9e7be', panel:'#192b3e', bells:['#f4c878','#98cebf','#d5aece'] },
  moon: { sky:'#101d30', horizon:'#365a73', stone:'#2b425c', edge:'#536b83', accent:'#a6dfef', ink:'#e5f5ff', panel:'#172f49', bells:['#a6dfef','#bab9f0','#f4d8a3'] },
  rose: { sky:'#291e36', horizon:'#725166', stone:'#4a354c', edge:'#715569', accent:'#f0abc1', ink:'#ffe6de', panel:'#3e2a45', bells:['#f0abc1','#e5c48a','#a9cdc8'] },
};
const starOk = v => Number.isFinite(v) ? Math.max(0, Math.min(3, Math.floor(v))) : 0;
const save = { v:1, stars:Array(CLASSIC).fill(0), best:0, sound:true, tries:0, look:'amber' };
const old = readJson(KEY);
if (old && typeof old === 'object') {
  if (Array.isArray(old.stars)) save.stars = save.stars.map((_,i) => starOk(old.stars[i]));
  if (Number.isFinite(old.best)) save.best = Math.max(0,Math.floor(old.best));
  if (Number.isFinite(old.tries)) save.tries = Math.max(0,Math.floor(old.tries));
  if (typeof old.sound === 'boolean') save.sound = old.sound;
  if (Object.hasOwn(palettes,old.look)) save.look = old.look;
}
if (Object.hasOwn(palettes,query.get('look'))) save.look = query.get('look');
const played = save.tries > 0; // read at load: has this device started a run here before
const more = { v:1, stars:Array(LEVELS - CLASSIC).fill(0) };
const oldMore = readJson(MORE);
if (oldMore && Array.isArray(oldMore.stars)) more.stars = more.stars.map((_,i) => starOk(oldMore.stars[i]));
let musicOn = read(MUSIC, '1') !== '0';
function validDay(day) {
  if (typeof day !== 'string' || !askedDay(day, null)) return false;
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(+date) && utcDay(date) === day;
}
const asked = validDay(query.get('day')) ? query.get('day') : null;
const validDaily = d => d?.v === 1 && validDay(d.day) && Number.isFinite(d.best) && Array.isArray(d.peal);
let today, daily;
// Pick the day at the menu and again at each start. Keep it through the result and share.
function selectDay() {
  const day = asked || utcDay();
  if (today === day) return;
  today = day;
  const disk = readJson(DAILY);
  daily = validDaily(disk) && disk.day === today ? disk :
    { v:1, day:today, plays:0, best:0, won:false, rings:0, together:0, misses:0, peal:[] };
}
// Another tab may have saved since this one loaded. A write keeps the more stars, the higher best and the larger count
// from both, and the other tab's sound and palette unless this tab changed them (review 2026-12-07 F1: a Sound toggle
// in an old tab erased a Night 1 star won in another).
const mine = new Set(Object.hasOwn(palettes, query.get('look')) ? ['look'] : []);
function store(changed) {
  if (changed) mine.add(changed);
  const disk = readJson(KEY);
  if (disk && typeof disk === 'object') {
    if (Array.isArray(disk.stars)) save.stars = save.stars.map((v, i) => Math.max(v, starOk(disk.stars[i])));
    if (Number.isFinite(disk.best)) save.best = Math.max(save.best, Math.floor(disk.best));
    if (Number.isFinite(disk.tries)) save.tries = Math.max(save.tries, Math.floor(disk.tries));
  }
  const keep = { ...save };
  if (!mine.has('sound') && typeof disk?.sound === 'boolean') keep.sound = disk.sound;
  if (!mine.has('look') && Object.hasOwn(palettes, disk?.look)) keep.look = disk.look;
  return writeJson(KEY, keep);
}
function storeMore() {
  const disk = readJson(MORE);
  if (disk && Array.isArray(disk.stars)) more.stars = more.stars.map((v, i) => Math.max(v, starOk(disk.stars[i])));
  return writeJson(MORE, more);
}
// Days in a row the daily peal was rung (won, at normal speed), by UTC day. `night-bells:streak` {v:1, day, n, best}.
const dayBefore = day => utcDay(new Date(Date.parse(day + 'T00:00:00Z') - 864e5));
const dayAfter = day => utcDay(new Date(Date.parse(day + 'T00:00:00Z') + 864e5));
// The stored run. A record dated more than one day ahead of the clock (a device whose clock was wrong) counts as absent,
// so it never blocks a win; its `best` is kept. One day ahead is a peal finished just before the clock was put back.
function streakKept() {
  const d = readJson(STREAK);
  if (!(d?.v === 1 && validDay(d.day) && Number.isInteger(d.n) && d.n > 0)) return { n: 0, best: 0, day: '' };
  const best = Math.max(Number.isInteger(d.best) ? d.best : 0, d.n);
  return d.day > dayAfter(utcDay()) ? { n: 0, best, day: '' } : { n: d.n, best, day: d.day };
}
// The run to show now: alive while its last day is today or yesterday.
function streakNow() { const d = streakKept(); return d.day && d.day >= dayBefore(utcDay()) ? d : { ...d, n: 0 }; }
// One rule for a win credited to day D (the day the run was started for) against the stored {day, n}: D equal to day or
// earlier leaves the record untouched (a replay, an older day or a clock put back never reduces a run); D = day + 1
// gives n + 1; anything else starts at 1. Returns the run to show: the new count only when the write was read back.
// Accepted limit: with two tabs, winning the 24th and then finishing the 23rd keeps the run the 24th started.
function streakWin(day) {
  const d = streakKept();
  if (d.day && day <= d.day) return streakNow().n;
  const n = d.day && day === dayAfter(d.day) ? d.n + 1 : 1;
  writeJson(STREAK, { v: 1, day, n, best: Math.max(d.best, n) });
  const kept = readJson(STREAK);
  return kept?.day === day && kept.n === n ? n : streakNow().n;
}
// The longest unbroken run of true rings at normal speed, any mode. `night-bells:records` {v:1, combo}.
const comboBest = () => { const d = readJson(RECORDS); return d?.v === 1 && Number.isInteger(d.combo) && d.combo > 0 ? d.combo : 0; };
const star = n => n <= CLASSIC ? save.stars[n - 1] : more.stars[n - CLASSIC - 1];
function setStar(n, v) { if (n <= CLASSIC) save.stars[n - 1] = Math.max(save.stars[n - 1], v); else { more.stars[n - CLASSIC - 1] = Math.max(more.stars[n - CLASSIC - 1], v); storeMore(); } }
const unlocked = () => { let n = 1; while (n < LEVELS && star(n)) n++; return n; };
const chapterOf = n => Math.ceil(n / 8);

let palette = palettes[save.look], mode = 'menu', selected = unlocked(), chapter = chapterOf(selected), s = create(3, 17);
let W = 0, H = 0, dpr = 1, top = 0, bottom = 0, safeLeft = 0, safeRight = 0;
// Where the menu's words start (the first shown line of the menu card), so the belfry is drawn above them and never
// behind the title or the level tabs (a Pixel 7, 412 x 915, had a bell on the eyebrow and the frame across "9-16").
let menuTop = Infinity, menuBelfry = false, menuBase = null; // menuBelfry: the roof's y while the menu draws a belfry, else false
function measureMenu() {
  const first = [...document.querySelectorAll('#menu .card > *')].find(e => e.offsetHeight);
  menuTop = first ? first.getBoundingClientRect().top : Infinity;
}
let accumulator = 0, last = performance.now(), queue = [], activePointer = null, burst = 0, burstWord = 'together', burstTick = -1, ringTime = 0;
let pads = [], positions = [], markers = [], gallery = {}, fx = [], winPos = [], pops = new Float32Array(88), cueKey = '', cueBottom = 0; // cueBottom: where the cue line ends, 0 without one
let strikes = [], replay = null, replayFlash = [0, 0, 0], ropeFlash = 0, songAt = 0;
const costs = new Float32Array(240); let costAt = 0;
const cv = $('c'), g = cv.getContext('2d'), objective = $('objective');
// Sound: the kit's song (preset 'bell') plays under a night; each strike is a note in the song's chord.
let song = null;
const snd = sound({ on: () => save.sound, setup: ac => { try { song = music(ac, { preset: 'bell' }); song.volume(.9); } catch { song = null; } } });

const show = screens(['menu','paused','end'], name => {
  mode = name; $('pause').style.display = name === 'play' ? 'block' : 'none';
  for (let i = 0; i < 3; i++) $('pad'+i).style.display = name === 'play' && i < s.bells.length && !s.bells[i].free ? 'block' : 'none';
  objective.style.opacity = name === 'paused' ? '0' : '';
  cue();
});
function applyPalette() {
  palette = palettes[save.look];
  for (const [name, value] of Object.entries({ ink:palette.ink, accent:palette.accent, panel:palette.panel })) document.documentElement.style.setProperty('--'+name, value);
  document.querySelector('meta[name="theme-color"]').content = palette.sky;
  for (const b of document.querySelectorAll('[data-look]')) b.setAttribute('aria-pressed', String(b.dataset.look === save.look));
}
// Play recording for the game lab: one run is one try at a night, the endless mode or the daily peal.
const rec = home(lab('night-bells', { lang: WORDS.lang, notice: 'b' }), { back: ['#menu .card', '#end .card'], lang: WORDS.lang });
slowPace(rec); // ?labPace, agent runs only
keyLine(() => t('keys')); // shown only with ?keys=1
// Bells: Normal / Slow (kit/settings.js; new key `night-bells:set:bells`, default normal). Slow gives the rules half the
// real time (the same fixed steps, so nothing in sim.js changes). A slow run is practice: it is fixed at the run's start and
// writes no stars, best, tries, hint or daily record, and its lab record ends 'practice' (never a win on the home).
const SLOW = .5;
const set = typeof choices === 'function' ? choices('night-bells', { bells: { values: ['normal', 'slow'], def: 'normal' }, tick: { values: ['off', 'on'], def: 'off' }, buzz: { values: ['follow', 'on', 'off'], def: 'follow' } }, { rec })
  : { get: () => 'normal', set() {}, snapshot: () => ({}) }; // scripts/night-bells.test.mjs runs this file with its imports taken out
let slow = false;
// Wildcard (2026-12-22): Ticking bells. A soft tick at the top of every swing a bell may ring on, so the beat can be heard
// as well as seen. A setting, off by default (`night-bells:set:tick`); it changes no rule, and the run's record carries it.
const TICK = 'night-bells:set:tick';
let tickOn = set.get('tick') === 'on', padKey = false, byKey = keyAssist();
const ticking = () => tickOn;
// Vibration (2026-12-22, `night-bells:set:buzz`): 'follow' is what the game always did (on with Sound, off under reduced
// motion); 'on' and 'off' are the player's own word, so 'on' holds with Sound off and under reduced motion too.
const BUZZ = 'night-bells:set:buzz', buzzOf = v => v === 'on' || v === 'off' ? v : 'follow';
let buzzMode = buzzOf(set.get('buzz'));
// The speed this page is showing (the menu button and its practice line). Every start uses it as it is at the press, so
// a run is never scored under a card that promised practice. It follows another tab's change (`storage`, and a look at
// the key when the page comes back), and the run's record says the speed the run used (review 2026-12-22, round 2).
const BELLS = 'night-bells:set:bells';
let shown = set.get('bells');
// What storage held for each of these settings when this page last looked. A sync takes a value only when storage has
// changed since, so a choice whose write failed (a full disk) holds for this page (review 2026-12-23).
const seen = Object.fromEntries([BELLS, TICK, BUZZ].map(key => [key, read(key)]));
const news = key => { const v = read(key); if (v === seen[key]) return null; seen[key] = v; return v; };
const choose = (id, key, v) => { set.set(id, v); seen[key] = read(key); };
function syncBells() {
  const v = news(BELLS);
  if ((v !== 'slow' && v !== 'normal') || v === shown) return;
  shown = v; if (mode === 'menu') drawMenu(); else labels();
}
// Ticking and vibration follow another tab the same way, so their buttons never disagree with what a run does.
function syncTick() {
  const v = news(TICK), z = news(BUZZ), wasTick = tickOn, wasBuzz = buzzMode;
  if (v === 'on' || v === 'off') tickOn = v === 'on';
  if (z !== null) buzzMode = buzzOf(z);
  if (tickOn !== wasTick || buzzMode !== wasBuzz) labels();
}
// A menu left open past 00:00 UTC shows the new day's peal and run of days when the page comes back. The same day
// rebuilds nothing: a rebuilt list would drop keyboard focus from its buttons.
function syncDay() { if (mode !== 'menu') return; if ((asked || utcDay()) === today) return bestLine(); selectDay(); drawMenu(); }
addEventListener('storage', e => { if (!e.key || e.key === BELLS) syncBells(); if (!e.key || e.key === TICK || e.key === BUZZ) syncTick(); if ((!e.key || e.key === STREAK) && mode === 'menu') bestLine(); });
addEventListener('visibilitychange', () => { padKey = false; syncBells(); syncTick(); syncDay(); }); addEventListener('pageshow', () => { syncBells(); syncTick(); syncDay(); });
addEventListener('blur', () => { padKey = false; });
let running = false, started = null, taps = []; // taps: this run's timing (timing.js)
function recStart(level, endless) { running = true; started = { ...set.snapshot(), bells: slow ? 'slow' : 'normal', pace: slow ? SLOW : 1, tick: tickOn ? 'on' : 'off', buzz: buzzMode }; // the speed, ticking and vibration this run starts with
  rec.start({ ...started, level, endless, daily: s.daily || '', idea: s.idea, look: save.look, lang: WORDS.lang(), music: musicOn }); }
function recEnd(outcome, extra) {
  if (!running) return; running = false;
  const off = side => taps.filter(p => p.miss && (side < 0 ? p.x < 0 : p.x > 0)).length;
  rec.end(outcome, { level: s.level, endless: !!s.endless, daily: s.daily || '', t: Math.round(s.t*10)/10, hits: s.hits, harmony: s.harmony, chords: s.chords, misses: s.misses, early: off(-1), late: off(1), score: Math.floor(s.score), ...extra });
}
function labels() {
  WORDS.apply();
  for (const id of ['sound1','sound2']) { $(id).textContent = t(save.sound ? 'soundOn' : 'soundOff'); $(id).setAttribute('aria-pressed', String(save.sound)); }
  for (const id of ['music1','music2']) { $(id).textContent = t(musicOn ? 'musicOn' : 'musicOff'); $(id).setAttribute('aria-pressed', String(musicOn)); $(id).disabled = !save.sound; }
  $('daily').textContent = t('daily'); $('endless').textContent = t('endless');
  const slowOn = shown === 'slow';
  $('bells').textContent = t(slowOn ? 'bellsSlow' : 'bellsNormal'); $('bells').setAttribute('aria-pressed', String(slowOn));
  $('tick').textContent = t(ticking() ? 'tickOn' : 'tickOff'); $('tick').setAttribute('aria-pressed', String(ticking())); $('tick').disabled = !save.sound;
  $('buzz').textContent = t(buzzMode === 'on' ? 'buzzOn' : buzzMode === 'off' ? 'buzzOff' : 'buzzFollow'); $('buzz').hidden = typeof navigator === 'undefined' || !navigator.vibrate; // no button where the browser cannot vibrate (Safari)
  for (let i = 0; i < 3; i++) $('pad'+i).setAttribute('aria-label', t('ring', { n: i + 1 }));
  document.title = t('title');
}
function menu() {
  recEnd('quit'); stopReplay();
  selectDay();
  queue = []; activePointer = null; fx = []; burst = 0; song?.set({ on: false }); snd.hold();
  s = create(3, 17); show('menu');
  selected = Math.min(selected, unlocked()); chapter = chapterOf(selected);
  drawMenu(); layout(); measureMenu();
}
// The line under the modes: the best, today's peal and the run of days. Its text alone is refreshed when another tab
// wins a day (the lists are not rebuilt, so keyboard focus stays where it is).
function bestLine() {
  const days = streakNow().n;
  $('best').textContent = shown === 'slow' ? t('slowMenu') : days >= 2 ? t('bestShort', { n: save.best }) + ' · ' + t('streakMenu', { n: days })
    : t('best', { n: save.best }) + (daily.plays ? ' · ' + t('dailyBest', { n: daily.best }) : '');
}
function drawMenu() {
  const open = unlocked();
  $('chapters').replaceChildren(...[1, 2, 3].map(c => {
    const b = document.createElement('button'), a = (c - 1) * 8 + 1;
    b.textContent = `${a}–${a + 7}`; b.setAttribute('aria-label', t('chapter', { a, b: a + 7 })); b.dataset.chapter = c; b.disabled = a > open;
    b.setAttribute('aria-pressed', String(c === chapter)); b.onclick = () => { chapter = c; drawMenu(); };
    return b;
  }));
  $('levels').replaceChildren();
  for (let i = (chapter - 1) * 8 + 1; i <= chapter * 8; i++) {
    const b = document.createElement('button'), done = star(i) > 0;
    b.dataset.level = i; b.textContent = String(i); b.disabled = i > open;
    // A rung night shows its stars under its number: three are worth going back for.
    if (done) { const pips = document.createElement('small'); pips.textContent = '✦'.repeat(star(i)) + '✧'.repeat(3 - star(i)); pips.setAttribute('aria-hidden', 'true'); b.append(pips); }
    b.className = (done ? 'done ' : '') + (selected === i ? 'selected' : '');
    b.setAttribute('aria-label', done ? t('levelStars', { n: i, s: star(i) }) : t('level', { n: i }));
    b.onclick = () => { selected = i; start(i, false, false, shown); }; $('levels').append(b);
  }
  $('best').className = shown === 'slow' ? 'warn' : ''; $('menu').dataset.slow = shown === 'slow' ? '1' : ''; // shown in landscape too, where the best line is left out
  bestLine();
  $('play').textContent = '▶  ' + t('playShort', { n: selected }); $('play').setAttribute('aria-label', t('play', { n: selected }));
  labels();
}
function rank(i) { return s.bells.filter(b => b.length > s.bells[i].length).length; } // the longest bell is the lowest note
let songRun = null; // the run whose song has started: a run begun with Music off starts it when Music comes on (F13)
function startSong() {
  const on = save.sound && musicOn;
  if (song) { if (on) { song.start(s.seed); songAt = 0; songRun = s; } song.set({ on, progress: 0, danger: 0, light: 1 }); }
}
// pace: 'slow' or 'normal', always given: the speed the page showed at the press, or the one a result-card button names.
function start(level, endless, isDaily, pace) {
  recEnd('quit'); stopReplay();
  if (isDaily) selectDay();
  picture = null;
  const seed = isDaily ? dayNumber(today) : Number(query.get('seed')) || ((save.tries + 1) * 9137);
  s = isDaily ? create(1, seed, false, dailySpec(today)) : create(level, seed, endless);
  slow = pace === 'slow'; rangSlow = false; taps = []; syncTick(); runCombo = 0; lowSeen = [false, false, false]; apexAt = [];
  if (!slow) { save.tries++; store(); }
  queue = []; activePointer = null; fx = []; strikes = []; burst = 0; accumulator = 0; ropeFlash = 0; pops.fill(0); last = performance.now();
  snd.unlock(); snd.release(); startSong();
  recStart(s.level, !!endless); show('play'); layout();
}
function pause() { if (mode !== 'play') return; padKey = false; queue = []; activePointer = null; accumulator = 0; snd.hold(); show('paused'); }
function resume() {
  if (mode !== 'paused') return; queue = []; last = performance.now(); accumulator = 0; snd.unlock(); snd.release(); show('play');
  if (save.sound && musicOn && songRun !== s) startSong();
}
const ideaKey = () => s.daily && s.idea === 'handstroke' ? 'idea_handstroke3' : 'idea_' + s.idea;
// A bell close to falling quiet (shown, never a rule): its arc turns red and the cue names it. Night 9 starts low by design.
const lowAt = () => s.fade * 2.2;
// Of several low bells, the one nearest to falling quiet.
function lowBell() {
  let at = -1;
  if (s.canFade || s.endless) s.bells.forEach((b, i) => { if (!b.free && b.energy < lowAt() && (at < 0 || b.energy < s.bells[at].energy)) at = i; });
  return at;
}
// The line is a polite live region (role=status): it stays in the page, empty when there is nothing to say, and a pause
// only makes it transparent, so a screen reader hears each line once and not again at Continue.
const KEY_CUES = { idea_swing: 'idea_swingKeys', teachDot: 'teachDotKeys' }; // said instead while the player rings with the keyboard
function cue() {
  if (mode === 'paused') return;
  let key = '', n = 0;
  if (mode === 'play') {
    const full = !s.endless && s.lights >= s.target, campaign = !s.daily && !s.endless;
    // A bell about to fall quiet comes before every other line, the night's idea too (night 9 can fade in four seconds).
    n = s.over ? 0 : lowBell() + 1;
    if (n) key = 'lowBell';
    else if (full && s.hold && !s.over) key = s.wake && !s.woke ? 'heldWake' : s.chords < s.chordNeed ? 'heldChord' : s.harmony < s.need ? 'held' : '';
    else if (s.t < 9 && !(s.level === 1 && campaign)) key = ideaKey();
    // The lessons the fail card used to give first: the dot (night 1, after the first ring) and the arc (night 2, after its idea).
    if (!key && !s.over) {
      key = campaign && s.level === 2 && s.t < 19 ? 'teachSwing' : campaign && s.level === 1 && s.hits > 0 && s.hits < 6 ? 'teachDot' : '';
    }
  }
  if (byKey && KEY_CUES[key]) key = KEY_CUES[key];
  if (key + n === cueKey) return;
  cueKey = key + n;
  objective.textContent = !key ? '' : (s.daily && key.startsWith('idea_') ? t('daily_lead') : '') + t(key, { n });
  measureCue();
}
function measureCue() { cueBottom = cueKey && cueKey !== '0' ? objective.getBoundingClientRect?.().bottom ?? 0 : 0; }
// A daily result a ranks above b: a win above a loss, then more points (an equal score replaces, as before).
const grade3 = misses => misses === 0 ? 3 : misses < 4 ? 2 : 1; // stars for a rung night, by mistimed taps
const better = (a, b) => (!!a.won !== !!b.won) ? !!a.won : Math.floor(a.best) >= Math.floor(b.best);
const lights = () => Math.min(s.target, Math.floor(s.lights));
function finish() {
  queue = []; activePointer = null; song?.set({ on: false });
  const isDaily = !!s.daily;
  const stars = s.won && !s.endless && !isDaily && !slow ? grade3(s.misses) : 0;
  const marks = s.won && !s.endless && !slow ? grade3(s.misses) : 0; // shown on the card: a daily is graded the same way, though it saves no stars
  if (slow) { /* practice: nothing is saved */ }
  else if (s.endless) save.best = Math.max(save.best, Math.floor(s.score));
  else if (isDaily) {
    // The record is merged with the latest one saved for this day, and a win outranks any loss: a loss with more points
    // no longer replaces a win, so the saved best is the best win's score (review 2026-12-07 F4). A tab left open past its
    // day does not write over the next day's record.
    const disk = readJson(DAILY), valid = validDaily(disk);
    if (valid && disk.day === today) {
      const plays = Math.max(daily.plays, Number.isInteger(disk.plays) ? disk.plays : 0);
      if (better(disk, daily)) Object.assign(daily, disk);
      daily.plays = plays;
    }
    daily.plays++;
    const score = Math.floor(s.score);
    if (better({ won: s.won, best: score }, daily)) Object.assign(daily, { best: score, won: s.won, rings: s.hits, together: s.harmony + s.chords, misses: s.misses,
      peal: strikes.slice(0, 160).map(n => [n.i, Math.round(n.t * 10)]) });
    // An older requested day or a run spanning midnight cannot replace a later day.
    // A future-dated record still cannot block a normal run for the current UTC day.
    if (!valid || disk.day <= today || (!asked && today === utcDay())) writeJson(DAILY, daily);
  } else if (s.won) { setStar(s.level, stars); selected = Math.min(LEVELS, s.level + 1); }
  if (!slow) {
    store();
    if (s.won && !s.endless && !isDaily) rec.event('level-complete', { level: s.level, stars, idea: s.idea });
    if (s.endless) rec.event('endless-finished', { score: Math.floor(s.score), best: save.best });
    if (isDaily) rec.event('daily-finished', { day: s.daily, idea: s.idea, won: s.won, score: Math.floor(s.score) });
  }
  recEnd(slow ? 'practice' : s.won ? 'won' : 'lost', slow ? { practice: true, won: s.won } : s.won && !s.endless && !isDaily ? { stars } : {});
  show('end');
  $('endMark').textContent = slow && s.won ? '✧' : s.won ? ('✦ '.repeat(marks) + '✧ '.repeat(3 - marks)).trim() : '☾';
  $('endLabel').textContent = slow ? t('practiceLabel') : s.endless ? t('endlessLabel') : isDaily ? t('pictureDaily', { day: dayLabel(today) }) : s.won ? t('nightDone', { n: s.level }) : t('quiet');
  $('endTitle').textContent = s.endless ? t('lightsN', { n: Math.floor(s.score) }) : slow && s.won ? t('practiceWon') : isDaily && s.won ? t('dailyDone') : s.won ? (s.level === LEVELS ? t('awake') : t('brighter')) : t('oneMore');
  $('endLine').textContent = s.endless ? t('lineEndless', { best: save.best, hits: s.hits, together: s.harmony })
    // A loss counts what the HUD counted (lights of the target), then the rings and mistimed taps that made it (lab-l5i5:
    // the HUD said 2 / 28 and the card "5 rings").
    : !s.won ? t('lineLost', { n: lights(), of: s.target, rings: s.hits, misses: s.misses, together: s.harmony + s.chords, secs: s.t.toFixed(1) })
    : t(s.bells.length > 1 ? 'line' : 'lineOne', { count: t('lightsN', { n: lights() }), together: s.harmony + s.chords, secs: s.t.toFixed(1) });
  $('endPractice').hidden = !slow; $('endPractice').textContent = slow ? t('practiceNote') : '';
  // What to come back for: the third star, the run of days, the longest run of true rings. Practice earns none of them.
  const extra = [];
  if (marks && marks < 3) extra.push(t('starsWhy', { n: s.misses }));
  if (!slow && isDaily && s.won && !asked) { const n = streakWin(today); if (n >= 2) extra.push(t('streak', { n })); }
  if (!slow && runCombo >= 3) {
    const was = comboBest();
    if (runCombo > was) writeJson(RECORDS, { v: 1, combo: runCombo });
    const kept = comboBest(); // "a new best" only when the write was read back; else the stored best
    extra.push(t('runLine', { n: runCombo }) + (!was ? '' : ' · ' + (runCombo > was && kept === runCombo ? t('runNew') : t('runBest', { n: kept }))));
  }
  $('endMore').hidden = !extra.length; $('endMore').textContent = extra.join('\n');
  const why = $('endWhy'); why.hidden = s.won || s.endless;
  if (!why.hidden) why.textContent = s.why === 'time' ? t('whyTime', { n: lights(), of: s.target }) : t('whyFaded', { n: (s.faded ?? 0) + 1 });
  drawTiming();
  // A loss has one way to try again: the primary button. A win keeps Again beside Next.
  // After slow practice the way on is the same bells at normal speed: the primary button on a win, a small one on a loss.
  // A loss at normal speed offers the slow bells.
  $('next').textContent = slow && s.won ? t('toNormal') : s.won && !s.endless && !isDaily ? (s.level < LEVELS ? t('next') : t('endlessNext')) : s.won ? t('again') : t('retry');
  $('retry').hidden = !s.won || (isDaily && !slow);
  $('pace').hidden = s.won; $('pace').textContent = slow ? t('toNormal') : t('trySlow');
  $('replay').hidden = !s.won || !strikes.length; $('share').hidden = !isDaily || slow;
  tomorrow('#end .card', { on: isDaily, zone: 'utc', day: typeof s.daily === 'string' ? s.daily : '', lang: WORDS.lang });
  $('tuneLine').hidden = !s.won || !strikes.length; $('tuneText').textContent = t('tune');
  $('toast').hidden = true;
  if (s.won) { chime(-1); playTune(); buzz([25, 50, 25, 50, 60]); } else buzz([70, 50, 70]);
  // A run played by keys: the card's main button takes focus once the last key press has passed.
  // Once, and only while focus is still on the page or the play surface: a control the player has moved to keeps it.
  if (byKey) { const run = s; setTimeout(() => { const a = document.activeElement; if (s === run && mode === 'end' && (!a || a === document.body || a === cv || a.classList?.contains('pad'))) $('next').focus({ preventScroll: true }); }, 700); }
  if (isDaily && !slow) {
    const run = s;
    makePicture().then(p => { if (s === run) picture = p; });
  }
}
// The night's mistimed taps on one strip, on the same scale as the glow, and one sentence: a habit is easier to mend when
// it can be seen (2026-12-24). Hits are faint. A miss is drawn beside its place by its own radius, so a near one is not half in the glow. Nothing below three taps whose timing was the fault, and nothing on a won night: its card already names the misses beside the stars.
function drawTiming() {
  const l = s.won && !slow && !s.endless ? null : lean(taps), at = (p, r, css) => `<circle cx="${(6 + mark(p.x) * 1.88 + (p.miss ? Math.sign(p.x) * r : 0)).toFixed(1)}" cy="11" r="${r}" ${css}/>`;
  $('endTiming').hidden = !l; if (!l) return;
  $('timingText').textContent = t(l.key, l); $('timingEarly').textContent = t('early'); $('timingLate').textContent = t('late');
  const [a, b] = GLOW.map(x => 6 + x * 1.88);
  $('timingStrip').innerHTML = `<rect x="${a}" y="2" width="${b - a}" height="18" rx="9" fill="var(--accent)" fill-opacity=".22"/><path d="M6 11h188" stroke="currentColor" stroke-opacity=".3"/><path d="M100 4v14" stroke="var(--accent)" stroke-width="2"/>`
    + taps.filter(p => !p.miss).slice(-60).map(p => at(p, 2, 'fill="var(--ink)" fill-opacity=".35"')).join('') + taps.filter(p => p.miss).slice(-60).map(p => at(p, 4, 'fill="#f3b8a8" fill-opacity=".75"')).join('');
}
function bellVoice(f, vol = 1) { snd.tone(f, .85, .075 * vol); snd.tone(f * 2.01, .32, .025 * vol); snd.tone(f * 3, .18, .009 * vol); }
function chime(i) {
  if (!save.sound) return 0;
  const f = i < 0 ? 523.25 : pitch(i); bellVoice(f); return f;
}
const FIXED = [523.25, 659.25, 783.99];
let voice = 'fixed'; // where the last strike's pitch came from: 'music' (kit/music.js chord) or 'fixed'
function pitch(i) {
  const r = rank(i);
  if (song && musicOn && save.sound) { try { const f = song.chime(r); if (Number.isFinite(f) && f > 0) { voice = 'music'; return f; } } catch {} }
  voice = 'fixed'; return FIXED[Math.min(2, r)];
}
// The village plays back what the player rang: the same bells in the same order, gaps tightened.
function playTune() {
  const notes = []; let at = .5;
  const list = strikes.slice(-24);
  list.forEach((n, k) => { if (k) at += Math.max(.16, Math.min(.42, (n.t - list[k - 1].t) * .5)); notes.push({ at, i: n.i, f: n.f || FIXED[Math.min(2, rank(n.i))] }); });
  replay = notes.length ? { t0: performance.now() / 1000, notes, k: 0 } : null;
  $('tuneDots').replaceChildren(...notes.map(n => { const d = document.createElement('i'); d.style.background = palette.bells[n.i]; return d; }));
}
function stopReplay() { replay = null; }
function tickReplay() {
  if (!replay) return;
  const now = performance.now() / 1000 - replay.t0;
  while (replay.k < replay.notes.length && replay.notes[replay.k].at <= now) {
    const n = replay.notes[replay.k], rankK = Math.floor(replay.k / replay.notes.length * 88);
    if (save.sound && now - n.at < .5) bellVoice(n.f, .8); // a tab that was hidden catches up in silence, not in one crash
    replayFlash[n.i] = .28; spark(n.i, rankK); $('tuneDots').children[replay.k]?.classList.add('on'); replay.k++;
  }
  if (replay.k >= replay.notes.length && now > replay.notes[replay.notes.length - 1].at + 1) replay = null;
}
// Share a daily result: a picture of the peal (SVG drawn to a 1080x1350 PNG), else the link with a line of text.
let picture = null;
const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
const dayLabel = day => validDay(day) ? cardDayLabel(day, WORDS.lang()) : '';
function pictureSvg() {
  const peal = daily.peal, end = Math.max(10, ...peal.map(p => p[1])), cols = ['#f4c878', '#98cebf', '#d5aece'];
  const dots = peal.map(([i, at]) => `<circle cx="${(90 + at / end * 900).toFixed(1)}" cy="${470 + i * 130}" r="17" fill="${cols[i] || cols[0]}"/>`).join('');
  const lanes = [0, 1, 2].map(i => `<path d="M90 ${470 + i * 130}h900" stroke="#ffffff22" stroke-width="2"/><text x="60" y="${480 + i * 130}" font-size="30" text-anchor="middle" fill="${cols[i]}">${i + 1}</text>`).join('');
  const towers = [0, 1, 2].map(i => { const x = 360 + i * 180; return `<g fill="${cols[i]}" opacity="${daily.won ? 1 : .45}"><path d="M${x - 44} 1080C${x - 44} 1060 ${x - 30} 1056 ${x - 30} 1030C${x - 30} 996 ${x - 15} 984 ${x} 984C${x + 15} 984 ${x + 30} 996 ${x + 30} 1030C${x + 30} 1056 ${x + 44} 1060 ${x + 44} 1080Z"/><circle cx="${x}" cy="1090" r="10"/><circle cx="${x}" cy="978" r="7" fill="none" stroke="${cols[i]}" stroke-width="4"/></g>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350" font-family="Georgia, 'Times New Roman', serif">
    <defs><radialGradient id="glow" cx="50%" cy="0%" r="80%"><stop offset="0" stop-color="#ffcd75" stop-opacity=".2"/><stop offset="1" stop-color="#ffcd75" stop-opacity="0"/></radialGradient></defs>
    <rect width="1080" height="1350" fill="#111e30"/><rect width="1080" height="760" fill="url(#glow)"/>
    <text x="90" y="170" font-size="96" fill="#ffcd75">${esc(t('pictureTitle'))}</text>
    <text x="92" y="240" font-family="-apple-system, system-ui, sans-serif" font-size="30" letter-spacing="4" fill="#f9e7be99">${esc(t('pictureDaily', { day: dayLabel(today) }).toLocaleUpperCase(WORDS.lang()))}</text>
    <text x="92" y="330" font-size="34" fill="#f9e7becc">${esc(t(ideaKey()).slice(0, 64))}</text>
    ${lanes}${dots}${towers}
    <path d="M90 1172h900" stroke="#ffcd7533" stroke-width="2"/>
    <text x="90" y="1236" font-size="40" fill="#f9e7be">${esc(t('pictureStats', { rings: daily.rings, together: daily.together, misses: daily.misses }))}</text>
    <text x="990" y="1290" font-family="-apple-system, system-ui, sans-serif" font-size="28" text-anchor="end" fill="#f9e7be99">${esc(location.host + location.pathname)}</text>
  </svg>`;
}
async function makePicture() {
  try {
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pictureSvg());
    await img.decode();
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    return blob ? new File([blob], `night-bells-${today}.png`, { type: 'image/png' }) : null;
  } catch { return null; }
}
// Share today (kit/daycard.js): the day's best peal as a card, its stars (three for no mistimed tap, none for a lost
// peal; one square before 2026-12-22), its rings and its together strikes; never the idea, the seed or when each bell rang. With the picture where the share sheet takes files,
// else the card alone, through the share sheet or the clipboard (until 2026-11-30 a desktop downloaded the picture).
const dayText = () => dayCard({ game: 'night-bells', day: today, lang: WORDS.lang(), marks: [0, 1, 2].map(i => daily.won && i < grade3(daily.misses) ? 'star' : 'nostar'), parts: [{ n: daily.rings, unit: 'rings' }, { n: daily.together, unit: 'together' }] });
async function shareDaily() {
  const text = dayText();
  rec.event('share', { what: 'daily', picture: !!picture });
  let files = false; try { files = !!picture && !!navigator.canShare?.({ files: [picture] }); } catch {}
  if (files && await shareImage(picture, { name: picture.name, text }) !== 'failed') return;
  if (await shareText(text) === 'copied') { $('toast').textContent = t('copied'); $('toast').hidden = false; }
}

for (const id of ['sound1','sound2']) $(id).onclick = () => {
  save.sound = !save.sound; store('sound'); labels();
  if (save.sound) { snd.unlock(); if (mode !== 'paused') snd.release(); if (mode === 'play') startSong(); chime(0); }
  else { song?.set({ on: false }); snd.hold(); }
};
for (const id of ['music1','music2']) $(id).onclick = () => {
  musicOn = !musicOn; write(MUSIC, musicOn ? '1' : '0'); labels();
  if (mode === 'play' || mode === 'paused') { snd.unlock(); if (mode === 'play') startSong(); }
};
$('play').onclick = () => start(selected, false, false, shown); $('endless').onclick = () => start(1, true, false, shown); $('daily').onclick = () => start(1, false, true, shown);
$('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = menu; $('toMenu').onclick = menu;
// A result card's buttons start the speed they name: Again and Try again keep this run's speed, whatever another tab
// has stored since; Normal speed and Try slow bells set the setting and pass the speed on (review 2026-12-22).
const again = (pace = slow ? 'slow' : 'normal') => s.daily ? start(1, false, true, pace) : start(s.level, s.endless, false, pace);
$('retry').onclick = () => again();
const setBells = v => { choose('bells', BELLS, v); shown = v; if (mode === 'menu') drawMenu(); else labels(); };
$('next').onclick = () => {
  if (slow && s.won) { setBells('normal'); return again('normal'); }
  if (s.won && !s.endless && !s.daily) return s.level < LEVELS ? start(s.level + 1, false, false, 'normal') : start(1, true, false, 'normal');
  again();
};
$('pace').onclick = () => { const pace = slow ? 'normal' : 'slow'; setBells(pace); again(pace); };
$('bells').onclick = () => setBells(shown === 'slow' ? 'normal' : 'slow');
$('tick').onclick = () => { tickOn = !tickOn; choose('tick', TICK, tickOn ? 'on' : 'off'); labels(); }; // no preview: the pause card holds the sound
$('buzz').onclick = () => { buzzMode = { follow: 'on', on: 'off', off: 'follow' }[buzzMode]; choose('buzz', BUZZ, buzzMode); labels(); if (buzzMode === 'on') buzz(20); }; // On answers in the hand
$('replay').onclick = () => { snd.unlock(); snd.release(); playTune(); };
$('share').onclick = shareDaily;
for (const b of document.querySelectorAll('[data-look]')) b.onclick = () => { save.look = b.dataset.look; applyPalette(); store('look'); };
onLeave(pause);
let rangSlow = false; // a practice run has rung true: its hand goes away, but the hint is kept for a normal run
const learning = () => mode === 'play' && !s.endless && !s.daily && s.level === 1 && !rangSlow;
function tap(i) { if (mode !== 'play' || i >= s.bells.length || s.bells[i].free || queue.length) return; queue.push(i); snd.unlock(); }
// Space or Enter on a focused pad rings as the key goes down, once. Before, on a night of two or three bells Space on a
// focused pad rang only when the key came up (the button's click), late by the length of the press.
for (let i = 0; i < 3; i++) {
  $('pad'+i).addEventListener('pointerdown', e => { e.preventDefault(); byKey = false; if (!e.isPrimary || activePointer !== null) return; activePointer = e.pointerId; tap(i); });
  $('pad'+i).addEventListener('keydown', e => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); padKey = true; byKey = true; if (!e.repeat) tap(i); });
  $('pad'+i).addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') setTimeout(() => { padKey = false; }); });
  $('pad'+i).addEventListener('blur', () => { padKey = false; }); // a key let go after the pad lost focus or was hidden sends no keyup here
  $('pad'+i).addEventListener('click', e => { if (e.detail === 0 && !padKey) tap(i); });
}
cv.addEventListener('pointerdown', e => {
  if (!e.isPrimary || activePointer !== null || mode !== 'play') return; e.preventDefault(); byKey = false;
  let best = -1, d = Infinity;
  positions.forEach((p, i) => { const n = Math.hypot(e.clientX - p.x, e.clientY - p.y); if (!s.bells[i]?.free && n < d && n < p.hitRadius) { best = i; d = n; } });
  if (best >= 0) { activePointer = e.pointerId; tap(best); }
});
for (const type of ['pointerup','pointercancel']) addEventListener(type, e => { if (e.pointerId === activePointer) activePointer = null; });
addEventListener('keydown', e => {
  if (isPauseKey(e)) { e.preventDefault(); mode === 'play' ? pause() : resume(); return; }
  if (e.repeat) return;
  const onPad = !!e.target?.classList?.contains('pad'); // the pad's own handler rings it
  const i = Number(e.key) - 1; if (i >= 0 && i < 3) { e.preventDefault(); byKey = true; tap(i); }
  if (e.code === 'Space' && !onPad && mode === 'play' && s.bells.filter(b => !b.free).length === 1) { e.preventDefault(); byKey = true; tap(s.bells.findIndex(b => !b.free)); }
});
// The hand stays until Night 1's first bell rings true: a miss or another key does not put it away (review 2026-12-07 F6).
const help = hint($('pad0'), { kind:'tap', key:'night-bells:hint', when:learning, played:save.stars[0] > 0, delay:1600, label:t(keyAssist() ? 'hintKeys' : 'hint'), manual:true });
function layout() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const cs = getComputedStyle($('probe')); top = parseFloat(cs.paddingTop) || 0; bottom = parseFloat(cs.paddingBottom) || 0;
  safeLeft = parseFloat(cs.paddingLeft) || 0; safeRight = parseFloat(cs.paddingRight) || 0;
  const n = s.bells.length, span = Math.min(W - 36, 460), left = (W - span) / 2;
  const clearance = Math.max(HINT_LIFT + HINT_HEIGHT + 5, Math.min(100, H * .13));
  document.documentElement.style.setProperty('--pad-clearance', `${clearance}px`);
  pads = s.bells.map((_, i) => ({ x: left + span * (i + .5) / n, y: H - bottom - clearance, r: Math.min(43, (span / n - 16) / 2) }));
  pads.forEach((p, i) => Object.assign($('pad'+i).style, { left:`${p.x-p.r-7}px`, top:`${p.y-p.r-7}px`, width:`${2*p.r+14}px`, height:`${2*p.r+14}px` }));
}
addEventListener('resize', () => { layout(); measureMenu(); measureCue(); });
// The card changes height with the language, the chapter and the lab notice.
try { new ResizeObserver(measureMenu).observe($('menu').firstElementChild); } catch { addEventListener('load', measureMenu); }
function spark(i, rankK) {
  const p = positions[i]; if (!p || reduced) { pops[Math.max(0, Math.min(87, rankK))] = .5; return; }
  fx.push({ kind: 'spark', x: p.x, y: p.y, k: Math.max(0, Math.min(87, rankK)), t: 0, life: .55, c: palette.bells[i] });
}
// Haptics where the phone has them (Android browsers; iOS Safari ignores it), as the Vibration setting says.
const buzz = pattern => { if (buzzMode === 'on' || (buzzMode === 'follow' && !reduced && save.sound)) try { navigator.vibrate?.(pattern); } catch {} };
// How well a strike was timed, said above the bell: quality is 1 at the very top of the swing, 0 at the window's edge (no word there).
const grade = q => q >= .7 ? 'perfect' : q >= .35 ? 'good' : 'edge';
let runCombo = 0, lowSeen = [false, false, false], apexAt = [];
// One word at a time above a bell: a new word takes the old one's place, and on a three-bell night the middle bell's
// words sit a row higher, so neighbours' words ("Tam vaktinde ×19") do not run into each other. While the cue line hangs
// into that space (a phone held upright) the words come up from below the bells instead.
function say(i, text, c, life) {
  const p = positions[i]; if (!p) return;
  fx = fx.filter(f => f.kind !== 'word' || f.bell !== i);
  const three = s.bells.length === 3, low = Math.max(...positions.map(q => q.lowest)) + 36, row = three && i !== 1 ? 18 : 0;
  const below = cueBottom > Math.min(...positions.map(q => q.y)) - 70 - (three ? 18 : 0) && low + (three ? 18 : 0) < gallery.y;
  fx.push({ kind: 'word', bell: i, x: p.x, y: below ? low + row : p.y - 34 - (three && i === 1 ? 18 : 0), t: 0, life, c, text });
}
function tickSound(i) { if (save.sound) snd.tone(FIXED[Math.min(2, i < s.bells.length ? rank(i) : 0)] * 2, .03, .02, 'triangle'); }
// A mistimed tap: the clapper lands on a bell that is not there yet. A dull knock under the bells' register.
function knock() { if (!save.sound) return; snd.tone(98, .13, .05, 'triangle', -28); snd.noise(.045, .035, 420); }
function litShare() { return s.endless ? Math.min(1, s.score / 50) : Math.min(1, s.lights / Math.max(1, s.target)); }
// Which side of the top a tap falls on, asked before the rules judge it: 'early', 'late', or '' when the timing was not
// the fault (another bell's turn, a side it may not ring on, a top already rung) or the bell is near the middle of its
// swing, where neither word would help: past halfway from the edge of its window to the middle (0.5 of a half swing from
// a top). The window is wider for a short bell and grows in Endless, so the limit moves with it; it is never under 0.4.
function tapSide(i) {
  const b = s.bells[i]; if (!b) return '';
  const top = Math.round(b.phase / Math.PI), d = b.phase / Math.PI - top;
  const v = view(s, i), edge = 2 * v.window / v.period; // the rules' window, in half swings
  if (b.lastApex === top || Math.abs(d) > Math.max(.4, (edge + .5) / 2) || (s.order && orderAhead(s) !== i) || (b.side !== undefined && ((top % 2) + 2) % 2 !== b.side)) return '';
  return d < 0 ? 'early' : 'late';
}
// How far a tap falls from the nearest top, in half-widths of the glow (timing.js).
function tapOffset(i) { const b = s.bells[i]; if (!b) return 0; const v = view(s, i); return (b.phase / Math.PI - Math.round(b.phase / Math.PI)) / (2 * v.window / v.period); }
function update() {
  const side = tapSide(queue[0]), offset = queue.length ? tapOffset(queue[0]) : 0;
  step(s, queue.splice(0, 1));
  for (const e of s.events) {
    if (e.type === 'hit') {
      if (learning()) { if (slow) rangSlow = true; else help.done(); } // practice does not write the hint key, and leaves the hint for a normal run
      voice = 'silent'; const f = chime(e.index); strikes.push({ i: e.index, t: s.t, f, voice });
      const p = positions[e.index]; if (p && !reduced) fx.push({ kind: 'ring', x: p.x, y: p.y, t: 0, life: .8, c: palette.bells[e.index] });
      spark(e.index, Math.round(litShare() * 88) - 1); ringTime = s.t;
      taps.push({ x: offset, miss: false });
      const word = grade(e.quality); runCombo = Math.max(runCombo, s.combo);
      if (word !== 'edge') say(e.index, t(word) + (s.combo >= 3 ? ' ×' + s.combo : ''), palette.bells[e.index], .7);
      buzz(word === 'perfect' ? 14 : 8);
    } else if (e.type === 'harmony' || e.type === 'chord' || e.type === 'woke') {
      // The word names what happened; a chord on the same step wins (review 2026-12-07 F12: a harmony said "CHORD").
      if (e.type === 'chord' || burstTick !== s.ticks) burstWord = e.type === 'harmony' ? 'together' : e.type === 'chord' ? 'chord' : s.harmony || s.chords ? 'together' : 'woke';
      burstTick = s.ticks;
      burst = 1; chime(-1); buzz([18, 40, 18]);
    }
    else if (e.type === 'miss') { if (side) taps.push({ x: offset, miss: true }); knock(); song?.miss(); buzz(e.lost ? [30, 40, 30] : 35);
      say(e.index, t(side === 'early' ? (e.lost ? 'earlyLost' : 'early') : side === 'late' ? (e.lost ? 'lateLost' : 'late') : e.lost ? 'offBeatLost' : 'offBeat'), '#f3b8a8', .9); }
    else if (e.type === 'rope' || e.type === 'gust') ropeFlash = 1.2;
  }
  // A bell that has just swung low says so once, by ear and in the hand; the red arc and the cue stay while it is low.
  if (s.canFade || s.endless) s.bells.forEach((b, i) => {
    const low = !b.free && !s.over && b.energy < lowAt();
    if (low && !lowSeen[i]) { if (save.sound) snd.tone(196, .3, .035, 'sine', -50); buzz([12, 70, 12]); }
    lowSeen[i] = low;
  });
  if (ticking()) s.bells.forEach((b, i) => {
    const k = Math.floor(b.phase / Math.PI);
    // Only a top the rules would let this bell ring on: its side on a handstroke night, its turn on an ordered one.
    if (apexAt[i] !== undefined && k > apexAt[i] && !b.free && (b.side === undefined || ((k % 2) + 2) % 2 === b.side) && (!s.order || orderAhead(s) === i)) tickSound(i);
    apexAt[i] = k;
  });
  if (s.endless && !slow && s.score > save.best) { save.best = Math.floor(s.score); store(); }
  if (song && s.t - songAt > .25) {
    songAt = s.t;
    const weak = Math.min(...s.bells.filter(b => !b.free).map(b => b.energy));
    song.set({ on: save.sound && musicOn, progress: litShare(), danger: Math.max(0, Math.min(1, (.4 - weak) / .25)), light: Math.min(1, weak * 1.6) });
  }
  if (s.over) finish();
}
function circle(x, y, r, fill, stroke, width = 1) { g.beginPath(); g.arc(x, y, Math.max(.1, r), 0, Math.PI * 2); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); } }
function line(x, y, a, b, c, w = 1) { g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
function bell(x, y, size, color, angle = 0, pulse = 0, muffled = false) {
  g.save(); g.translate(x, y); g.rotate(-angle * .4); g.scale(1 + pulse * .1, 1 - pulse * .08);
  const grad = g.createLinearGradient(-size, 0, size, 0); grad.addColorStop(0, color); grad.addColorStop(.44, '#fff0c5'); grad.addColorStop(.6, color); grad.addColorStop(1, color + '88');
  circle(0, size * .48, size * .13, muffled ? '#5a3b26' : color);
  g.beginPath(); g.moveTo(-size * .48, size * .34); g.quadraticCurveTo(-size * .32, size * .12, -size * .31, -size * .23); g.quadraticCurveTo(-size * .28, -size * .56, 0, -size * .56); g.quadraticCurveTo(size * .28, -size * .56, size * .31, -size * .23); g.quadraticCurveTo(size * .32, size * .12, size * .48, size * .34); g.closePath(); g.fillStyle = grad; g.fill(); g.strokeStyle = '#101e3055'; g.lineWidth = 2; g.stroke();
  line(-size * .48, size * .34, size * .48, size * .34, color, 4); circle(0, -size * .6, size * .08, null, color, 3);
  if (muffled) { g.fillStyle = '#5a3b26cc'; g.fillRect(-size * .3, -size * .02, size * .6, size * .14); }
  g.restore();
}
// Windows light in a fixed order; a ring sends a spark to the next one.
const ORDER = (() => { const all = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 11; i++) for (let k = 0; k < 4; k++) all.push({ j, i, k, key: ((i * 13 + k * 7 + j * 19) % 44) / 44 }); all.sort((a, b) => a.key - b.key); const at = {}; all.forEach((w, r) => { at[`${w.j}.${w.i}.${w.k}`] = r; }); return at; })();
function village() {
  const ground = H * .69, n = 11, litCount = Math.round(litShare() * 88) - fx.filter(f => f.kind === 'spark').length;
  const replayCount = replay ? Math.floor(replay.k / Math.max(1, replay.notes.length) * 88) : -1;
  g.fillStyle = palette.horizon; g.globalAlpha = .38; g.beginPath(); g.moveTo(0, H * .65); g.bezierCurveTo(W * .3, H * .5, W * .6, H * .68, W, H * .56); g.lineTo(W, H); g.lineTo(0, H); g.fill(); g.globalAlpha = 1;
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) {
    const width = W / n + 3, x = i * W / n + (j ? -13 : 0), height = 29 + ((i * 17 + j * 29) % 30), y = ground + j * 32 - height;
    g.fillStyle = j ? '#132638' : palette.stone; g.fillRect(x, y, width - 2, height + 24);
    g.beginPath(); g.moveTo(x - 4, y + 1); g.lineTo(x + width * .47, y - 13 - (i % 3) * 3); g.lineTo(x + width + 2, y + 1); g.closePath(); g.fillStyle = j ? '#203443' : palette.edge; g.fill();
    g.fillStyle = '#152538'; g.fillRect(x + width * .65, y - 16, 4, 11);
    for (let k = 0; k < 4; k++) {
      const wx = x + 6 + (k % 2) * (width * .43), wy = y + 8 + Math.floor(k / 2) * 13, r = ORDER[`${j}.${i}.${k}`];
      winPos[r] = [wx + 2, wy + 3];
      const on = (mode === 'end' && replay ? r < replayCount : r < litCount) || burst > .25, pop = pops[r];
      if (on || pop > 0) { g.shadowColor = palette.accent; g.shadowBlur = reduced ? 0 : 8 + burst * 12 + pop * 30; g.fillStyle = pop > 0 ? '#fff6dc' : palette.accent; } else { g.shadowBlur = 0; g.fillStyle = '#09192a'; }
      const grow = pop * 3; g.fillRect(wx - grow / 2, wy - grow / 2, 4.5 + grow, 7 + grow); g.shadowBlur = 0;
    }
  }
  const grad = g.createLinearGradient(0, ground, 0, H * .87); grad.addColorStop(0, '#101e3000'); grad.addColorStop(1, palette.sky); g.fillStyle = grad; g.fillRect(0, ground, W, H - ground);
}
function tower() {
  const n = s.bells.length, sideMenu = mode === 'menu' && landscape.matches;
  const span = Math.min(sideMenu ? W * .3 : W - 34, 480), center = sideMenu ? W * .2 : W / 2, left = center - span / 2;
  let roof = top + Math.max(H * .17, mode === 'menu' ? 0 : 112), base = roof + H * .29;
  // On the portrait menu the belfry fits in the room above the card: it is lowered no further than the card's first line,
  // and raised (down to just under the safe area) when that room is short. The bells' ropes shorten with it.
  if (mode === 'menu' && !sideMenu && Number.isFinite(menuTop)) {
    const floor = menuTop - 16;
    // Too little room (a short phone, where the card fills the screen): no belfry on the menu at all.
    if (floor - top < 150) { positions = []; markers = []; menuBelfry = false; menuBase = null; return; }
    if (base + 8 > floor) { base = floor - 8; roof = Math.max(top + 30, base - Math.min(H * .29, Math.max(150, base - top - 70))); }
  }
  menuBelfry = roof; menuBase = base;
  g.fillStyle = palette.stone; g.fillRect(left - 10, roof - 14, span + 20, 16); g.fillStyle = palette.edge; g.fillRect(left - 15, roof - 18, span + 30, 5);
  g.fillStyle = palette.stone; g.fillRect(left - 7, roof, 9, base - roof + 8); g.fillRect(left + span - 2, roof, 9, base - roof + 8);
  // A shared beam (coupled or synced bells) is drawn as one heavy beam through the pivots.
  if ((s.couple || s.sync) && mode !== 'menu') { g.fillStyle = palette.edge; g.fillRect(left, roof + 11, span, 8); }
  positions = []; markers = [];
  // Offsets come from the lengths the night began with: when night 18 takes in one rope, only that bell is drawn shorter.
  const began = s.bells.map((b, i) => s.shorten?.done && s.shorten.bell === i ? b.length / s.shorten.factor : b.length);
  const shortest = Math.min(...began), range = Math.max(...began) - shortest, spread = range ? (n === 3 ? 18 : 25) : 0;
  const swingLength = Math.min(H * .20, n === 1 ? 135 : n === 2 ? 105 : 78), column = span / n / 2;
  const sizeOf = b => (n === 1 ? 57 : n === 2 ? 44 : 36) * (b.heavy !== undefined && b.heavy < 1 ? 1.25 : 1);
  // One limit for the night: the widest swing it can reach stays inside a bell's own column and above the gallery. The
  // longest rope takes it and the others hang shorter by their offsets (a limit per bell drew them all the same on phones).
  const reach = Math.sin(Math.min(Math.PI / 2, s.amp)), py = roof + 15;
  const longest = Math.min(swingLength + spread, ...s.bells.map(b => Math.min(base - py - sizeOf(b) * .65 - 4, reach > 0 ? (column - sizeOf(b) * .5) / reach : Infinity)));
  s.bells.forEach((b, i) => {
    const v = view(s, i), cx = left + span * (i + .5) / n, color = palette.bells[i];
    const size = sizeOf(b), lengthOffset = range ? (b.length - shortest) / range * spread : 0;
    const len = Math.max(20, longest - spread + lengthOffset);
    const theta = v.angle, x = cx + Math.sin(theta) * len, y = py + Math.cos(theta) * len;
    positions.push({ x, y, hitRadius: Math.max(24, size * .65), lowest: py + len + size * .65 });
    const peak = s.amp * Math.sqrt(Math.max(.015, v.energy));
    if (mode !== 'menu') { g.save(); g.setLineDash([2, 6]); g.strokeStyle = color + '40'; g.lineWidth = 1; g.beginPath(); g.arc(cx, py, len, Math.PI / 2 - peak, Math.PI / 2 + peak); g.stroke(); g.restore(); }
    // The top of each swing: a small ring, only on a side where this bell may ring.
    if (!b.free && mode !== 'menu') for (const side of [1, -1]) {
      if (v.side >= 0 && (side === 1 ? 0 : 1) !== v.side) continue;
      const ax = cx + Math.sin(peak * side) * len, ay = py + Math.cos(peak) * len, r = size * .34;
      markers.push({ i, x: ax, y: ay, r });
      circle(ax, ay, r, v.ready ? color + '22' : null, v.ready ? color + 'dd' : color + '40', v.ready ? 2.5 : 1);
    }
    if (n > 1 && !s.couple && !s.sync) { g.strokeStyle = palette.edge; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, roof + 34, span / n * .43, Math.min(55, H * .07), 0, Math.PI, 0); g.stroke(); }
    line(cx, py, x, y - size * .49, color + '99', 2.5); circle(cx, py, 4, palette.accent);
    if (v.ready) { g.shadowColor = color; g.shadowBlur = reduced ? 0 : 22; circle(x, y, size * .68, color + '14'); g.shadowBlur = 0; }
    g.globalAlpha = b.free && !s.woke ? .55 : 1;
    const jolt = v.missFlash > 0 && !reduced ? Math.sin(v.missFlash * 105) * 4 * v.missFlash / .18 : 0; // a mistimed tap jars the bell (drawn only)
    bell(x + jolt, y, size, color, theta, Math.min(1, Math.max(v.hitFlash, replayFlash[i]) * 5), b.muffle > 1);
    g.globalAlpha = 1;
    if (v.missFlash > 0) { line(x - 7, y - 8, x + 7, y + 6, '#f18f86', 3); line(x + 7, y - 8, x - 7, y + 6, '#f18f86', 3); }
    if (mode !== 'menu' && pads[i] && !b.free) line(cx, base + 8, pads[i].x, pads[i].y - pads[i].r - 15, color + '22', 1);
  });
  g.fillStyle = palette.stone; g.fillRect(left - 10, base, span + 20, 10); g.fillStyle = palette.edge; g.fillRect(left - 12, base - 2, span + 24, 3);
  const rx = n === 1 ? left + span * .08 : center, ry = base - 23, lift = s.t - ringTime < .25 ? 10 : 0;
  gallery = { left, right: left + span, y: base, ringerX: rx };
  circle(rx, ry - 8, 5, palette.ink); g.fillStyle = palette.ink; g.beginPath(); g.moveTo(rx - 4, ry - 2); g.lineTo(rx + 4, ry - 2); g.lineTo(rx + 7, base); g.lineTo(rx - 7, base); g.fill(); line(rx - 3, ry, rx - 14, ry - 7 - lift, palette.ink, 3); line(rx + 3, ry, rx + 14, ry - 7 - lift, palette.ink, 3);
  // A gust is announced: leaves cross the bell's column for the second before it lands.
  const gust = s.gusts?.[s.gustAt];
  if (gust && mode === 'play') {
    const lead = gust.at - s.t, cx = left + span * (gust.bell + .5) / n;
    if (lead > 0 && lead < 1.2) for (let k = 0; k < 5; k++) {
      const p = 1 - lead / 1.2, dir = gust.push > 0 ? -1 : 1, /* a positive push swings the bell left (F17) */ x = cx - dir * 70 + dir * p * 140 + k * 9 * dir, y = roof + 30 + k * 14 + Math.sin(p * 9 + k) * 5;
      g.save(); g.translate(x, y); g.rotate(p * 6 + k); g.fillStyle = palette.accent + 'cc'; g.beginPath(); g.ellipse(0, 0, 5, 2.4, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
  }
}
function controls() {
  const ordered = !!s.order;
  // The order to ring in (rounds, plain hunt): the next six bells above the pads, the first one large.
  if (ordered && pads[0]) {
    const y = pads[0].y - pads[0].r - 34; g.textAlign = 'center';
    for (let k = 0; k < 6; k++) {
      const i = orderAhead(s, k);
      g.font = k ? '15px Georgia' : 'bold 22px Georgia'; g.fillStyle = k ? palette.bells[i] + '99' : palette.bells[i];
      g.fillText(String(i + 1), W / 2 - 50 + k * 22 - (k ? 0 : 6), y);
    }
  }
  s.bells.forEach((b, i) => {
    if (b.free) return;
    const at = pads[i], v = view(s, i), color = palette.bells[i], missed = Math.max(0, v.missFlash) / .18;
    const p = missed && !reduced ? { ...at, x: at.x + Math.sin(v.missFlash * 105) * 3 * missed } : at; // the pad jars with its bell
    circle(p.x, p.y, p.r + 6, null, color + '20', 1);
    if (missed) circle(p.x, p.y, p.r, '#f18f8626', '#f18f86', 2.5);
    else if (v.ready) { g.shadowColor = color; g.shadowBlur = reduced ? 0 : 24; circle(p.x, p.y, p.r, color + '30', color, 3); g.shadowBlur = 0; }
    else circle(p.x, p.y, p.r, palette.panel, color + '60', 1.5);
    if (ordered && v.next) circle(p.x, p.y, p.r + 11, null, palette.ink, 2);
    // The arc is the bell's swing: red when it is low, and brighter while night 2 points at it.
    const low = (s.canFade || s.endless) && v.energy < lowAt(), taught = cueKey === 'teachSwing0';
    g.beginPath(); g.arc(p.x, p.y, p.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, v.energy)));
    g.lineWidth = low || taught ? 5 : 3; g.strokeStyle = low ? '#f18f86' : color; if (taught && !reduced) g.globalAlpha = .65 + .35 * Math.sin(s.t * 5);
    g.stroke(); g.globalAlpha = 1;
    // What a mistimed tap took from the swing: that piece of the arc shows red for a moment, then it is gone.
    if (missed) { const e0 = Math.max(0, Math.min(1, v.energy)), e1 = Math.min(1, e0 + .055); g.beginPath(); g.arc(p.x, p.y, p.r + 6, -Math.PI / 2 + Math.PI * 2 * e0, -Math.PI / 2 + Math.PI * 2 * e1); g.lineWidth = 5; g.strokeStyle = '#f18f86'; g.globalAlpha = missed; g.stroke(); g.globalAlpha = 1; }
    // Marks where the dot stands when the bell is at the top of a swing (only the side a handstroke bell may ring on).
    for (const up of [1, -1]) if (v.side < 0 || (up === 1 ? 0 : 1) === v.side) line(p.x, p.y - up * (p.r + 1), p.x, p.y - up * (p.r + 11), palette.ink + 'aa', 2);
    bell(p.x, p.y, 26, color, 0, Math.min(1, v.hitFlash * 5), b.muffle > 1);
    const phase = v.phase % (Math.PI * 2); circle(p.x + Math.sin(phase) * (p.r + 6), p.y - Math.cos(phase) * (p.r + 6), 3.2, palette.ink);
    // Under the pad: the bell's number, and "low" in red while its swing is nearly gone (the cue at the top says what to do).
    if (s.bells.length > 1) { g.textAlign = 'center'; g.font = (low || (ordered && v.next) ? 'bold ' : '') + (ordered && v.next ? '15px' : '12px') + ' system-ui'; g.fillStyle = low ? '#f6a79e' : ordered && !v.next ? palette.ink + '66' : palette.ink; g.fillText(low ? `${i + 1} · ${t('lowTag')}` : String(i + 1), at.x, at.y + at.r + 22); }
    if (v.missFlash > 0) { g.fillStyle = '#ef9b93'; g.font = 'bold 18px system-ui'; g.textAlign = 'center'; g.fillText('×', p.x, p.y - p.r - 14); }
  });
}
function hud() {
  const hudX = 22 + safeLeft;
  g.textAlign = 'left'; g.fillStyle = palette.ink; g.font = '11px system-ui';
  g.fillText((s.endless ? t('hudEndless') : s.daily ? t('hudDaily') : t('hudNight', { n: s.level, of: LEVELS })) + (slow ? '  ·  ' + t('hudSlow') : ''), hudX, top + 30);
  g.font = '23px Georgia';
  const count = s.endless ? t('lightsN', { n: Math.floor(s.score) }) : `${lights()} / ${s.target}`;
  g.fillText(count, hudX, top + 57);
  if (!s.endless) {
    const parts = [];
    if (s.need > 1 || (s.need === 1 && s.bells.length > 1 && s.lights >= s.target)) parts.push(t('needTogether', { n: Math.min(s.harmony, s.need), of: s.need }));
    if (s.chordNeed) parts.push(t('needChord', { n: Math.min(s.chords, s.chordNeed), of: s.chordNeed }));
    if (parts.length) { const w = g.measureText(count).width; g.font = '13px system-ui'; g.fillStyle = palette.accent; g.fillText(parts.join('   '), hudX + w + 14, top + 55); }
  }
  const width = Math.min(W - 110 - safeLeft - safeRight, 240), full = !s.endless && s.lights >= s.target;
  g.fillStyle = '#ffffff16'; g.fillRect(hudX, top + 70, width, 3);
  g.fillStyle = palette.accent; g.globalAlpha = full && s.hold && !reduced ? .6 + .4 * Math.sin(s.t * 6) : 1;
  g.fillRect(hudX, top + 70, width * (s.endless ? Math.min(1, s.bells.reduce((a, b) => a + b.energy, 0) / s.bells.length) : litShare()), 3); g.globalAlpha = 1;
}
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, palette.sky); bg.addColorStop(.7, palette.horizon); bg.addColorStop(1, palette.sky); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 45; i++) { const x = ((i * 83 + 19) % 397) / 397 * W, y = ((i * 47 + 13) % 271) / 271 * H * .55; circle(x, y, i % 5 === 0 ? 1.4 : .7, palette.ink + (i % 3 === 0 ? '88' : '40')); }
  // The moon stays above the belfry's roof when the menu has raised it.
  // On the menu it also keeps clear of the card, and is left out where the card leaves no sky.
  let moonY = H * .11 + top;
  if (mode === 'menu' && !landscape.matches) moonY = Math.min(moonY, menuBelfry !== false ? menuBelfry - 44 : menuTop - 30);
  if (moonY >= top + 20) { circle(W * .83, moonY, 17, palette.ink); circle(W * .83 - 7, moonY - 5, 16, palette.sky); }
  village(); tower();
  if (burst > 0 && !reduced) { g.globalAlpha = burst * .10; g.fillStyle = palette.accent; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  if (mode !== 'menu') {
    hud(); controls();
    if (help.shown && !reduced && s.level === 1 && !s.daily) {
      const p = pads[0], ready = view(s, 0).ready, lift = ready ? 0 : HINT_LIFT;
      g.save(); g.translate(p.x + 8, p.y + lift); g.globalAlpha = .88; g.fillStyle = palette.ink; g.shadowColor = '#0008'; g.shadowBlur = 6;
      g.beginPath(); g.roundRect(-4, 0, 9, 35, 4); g.fill(); g.beginPath(); g.roundRect(-4, 24, 31, HINT_HEIGHT - 24, 9); g.fill();
      g.beginPath(); g.roundRect(5, 16, 8, 22, 4); g.roundRect(13, 20, 8, 20, 4); g.roundRect(21, 25, 7, 18, 4); g.fill();
      g.restore(); if (ready) circle(p.x, p.y, p.r - 5, null, palette.ink, 2);
    }
    if (burst > .1 && mode === 'play') {
      // On a phone held sideways the middle of the screen is the ringer and the pads: the word goes to the right of the belfry.
      const word = burstWord, side = landscape.matches, bx = side ? W - 22 - safeRight : W / 2, by = side ? H * .47 : H * .58;
      g.textAlign = side ? 'right' : 'center'; g.font = '14px Georgia'; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = '#0b1622c0';
      const text = s.bells.length > 1 ? t(word) : '✦'; if (side) g.strokeText(text, bx, by); g.fillStyle = palette.ink; g.fillText(text, bx, by);
      // The first one of a run says what it was.
      if (word === 'together' && s.bells.length > 1 && s.harmony + s.chords <= 1) { g.font = '12px system-ui'; g.strokeText(t('togetherWhy'), bx, by + 19); g.fillStyle = palette.ink; g.fillText(t('togetherWhy'), bx, by + 19); }
    }
    if (ropeFlash > 0 && s.shorten?.done && mode === 'play') { g.textAlign = 'center'; g.font = '13px system-ui'; g.fillStyle = palette.accent; g.globalAlpha = Math.min(1, ropeFlash); g.fillText(t('rope'), W / 2, H * .62); g.globalAlpha = 1; }
    if (s.timeLimit > 0 && !s.endless && mode === 'play') {
      g.textAlign = 'right'; g.font = '13px system-ui'; g.fillStyle = palette.ink + 'cc';
      g.fillText(t('secsLeft', { n: Math.ceil(Math.max(0, s.timeLimit - (s.t - s.held))) }), W - 22 - safeRight, H - bottom - 25);
    }
  }
  for (const f of fx) {
    const p = f.t / f.life;
    if (f.kind === 'word') { g.save(); g.globalAlpha = Math.max(0, 1 - p * p); g.textAlign = 'center'; g.font = 'bold 15px Georgia'; const wy = Math.max(f.y - (reduced ? 0 : p * 22), cueBottom ? cueBottom + 14 : 0), half = g.measureText(f.text).width / 2 + 6, wx = Math.max(half, Math.min(W - half, f.x)); /* the whole word stays on a narrow phone */ g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#0b1622c0'; g.strokeText(f.text, wx, wy); g.fillStyle = f.c; g.fillText(f.text, wx, wy); g.restore(); continue; }
    if (f.kind === 'ring') { g.globalAlpha = Math.max(0, 1 - p); circle(f.x, f.y, 24 + f.t * 90, null, f.c, 2); g.globalAlpha = 1; }
    else { const to = winPos[f.k]; if (!to) continue; const e = p * p * (3 - 2 * p), x = f.x + (to[0] - f.x) * e, y = f.y + (to[1] - f.y) * e - Math.sin(p * Math.PI) * 40; circle(x, y, 3.5, f.c); g.globalAlpha = .35; circle(x, y, 8, f.c); g.globalAlpha = 1; }
  }
}
function frame(now) {
  const a = performance.now();
  const elapsed = Math.min(.075, Math.max(0, (now - last) / 1000)); last = now;
  if (mode === 'play') { accumulator += elapsed * (slow ? SLOW : 1); while (accumulator >= DT && mode === 'play') { update(); accumulator -= DT; } cue(); }
  else if (mode === 'menu') { s.t += elapsed; for (const b of s.bells) b.phase += elapsed * b.omega; }
  if (mode !== 'paused') {
    burst = Math.max(0, burst - elapsed * .65); ropeFlash = Math.max(0, ropeFlash - elapsed);
    for (let i = 0; i < 3; i++) replayFlash[i] = Math.max(0, replayFlash[i] - elapsed);
    for (let r = 0; r < 88; r++) if (pops[r] > 0) pops[r] = Math.max(0, pops[r] - elapsed);
    fx = fx.filter(f => { f.t += elapsed; if (f.kind === 'spark' && f.t >= f.life) pops[f.k] = .5; return f.t < f.life; });
    tickReplay();
  }
  draw();
  costs[costAt++ % costs.length] = performance.now() - a;
  requestAnimationFrame(frame);
}
function frameCost() { const c = [...costs.slice(0, Math.min(costAt, costs.length))].sort((x, y) => x - y); return c.length ? { n: c.length, median: c[c.length >> 1], p95: c[Math.floor(c.length * .95)], max: c[c.length - 1] } : null; }
window.bellsState = () => ({
  ...structuredClone(s), screen: mode, W, H, views: s.bells.map((_, i) => view(s, i)), saved: structuredClone(save),
  slow, setting: { bells: shown, tick: tickOn ? 'on' : 'off', buzz: buzzMode }, cueBottom, started: started && { ...started }, runCombo, streak: streakNow(), comboBest: comboBest(), taps: structuredClone(taps), share: mode === 'end' && s.daily ? dayText() : '', words: fx.filter(f => f.kind === 'word').map(f => ({ bell: f.bell, text: f.text, y: f.y })), more: structuredClone(more), dailySave: structuredClone(daily), music: musicOn, lang: WORDS.lang(), today, chapter, cue: mode === 'paused' ? '' : objective.textContent,
  belfry: mode === 'menu' && menuBelfry !== false ? { roof: menuBelfry, base: menuBase } : null, pads: structuredClone(pads), positions: structuredClone(positions), markers: structuredClone(markers), gallery: { ...gallery }, hintBottom: pads[0]?.y + HINT_LIFT + HINT_HEIGHT,
  replay: replay ? { k: replay.k, of: replay.notes.length } : null, strikes: strikes.length, voices: strikes.reduce((o, n) => (o[n.voice] = (o[n.voice] || 0) + 1, o), {}), frame: frameCost(), picture: !!picture,
  minTouchPx: Math.min(...[...document.querySelectorAll('button:not(.lab-notice button)')].filter(b => b.getClientRects().length).map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height))),
});
if (query.get('test') === '1') window.bellsPicture = async () => { const p = picture || await makePicture(); if (!p) return null; return await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(p); }); };
if (query.get('test') === '1') window.bellsAdvance = seconds => { if (mode === 'play') { for (let i = 0; i < Math.ceil(Math.min(120, Math.max(0, seconds)) / DT) && mode === 'play'; i++) update(); } return window.bellsState(); };
applyPalette(); menu(); requestAnimationFrame(frame);
// The notice is on the menu card, seen before Play; the switch is on the pause card.
Object.assign(rec.notice($('menu').firstElementChild)?.style ?? {}, { position: 'static', transform: 'none', margin: '4px auto 0', maxWidth: '100%' }); // pinned, it covered More games on a phone
 rec.toggle($('paused').firstElementChild);
// A daily link (Today, a shared day card) starts the daily at once only for a player who has played here. A first visit
// stays on the menu with the daily chosen, the switch beside the notice, and the Daily button as its Start: the clock and
// the recorder start on that tap (lab-7rr; before, the link started play behind the hidden menu and its notice).
if (query.get('daily') === '1') {
  if (played) $('daily').click();
  else { rec.toggle($('menu').firstElementChild); $('daily').classList.add('chosen'); $('daily').focus({ preventScroll: true }); }
}
