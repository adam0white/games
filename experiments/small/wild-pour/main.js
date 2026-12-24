// Pour: the page. Drawing, input (finger, keys, and the phone's own tilt), sound, save, cards. Rules are in sim.js.
import { create, step, band, canTopUp, starsFor, starsOff, starLimits, level, more, forecast, levelY, toWorld, jugAngle, jugSurface, JUG, FLOOR, LEVELS, MORE, MAX_TILT, DT, SPOUT, R } from './sim.js';
import { read, readJson, writeJson as put } from '../../kit/save.js';
import { settings } from '../../kit/settings.js';
import { sound } from '../../kit/audio.js';
import { onLeave, isPauseKey, onControl, slowPace } from '../../kit/pause.js';
import { keyLine } from '../../kit/keys.js';
import { playZoom } from '../../kit/zoom.js';
import { screens } from '../../kit/screens.js';
import { hint } from '../../kit/hint.js';
import { lab } from '../../kit/lab.js';
import { home } from '../../kit/home.js';
import { tomorrow } from '../../kit/tomorrow.js'; // one quiet line on a daily's result: when the next one comes, and /today/
import { dayCard } from '../../kit/daycard.js';
import { dayShare } from '../../kit/share.js';
import { liquidSurface } from './liquid.js';
import { DAILY_KEY, FIRST_KEY, STREAK_KEY, dailyPour, validBest, dailyBest, validFirst, firstStart, firstFinish, firstUnknown, streakNow, streakWin } from './daily.js';
import { t, apply, lang } from './words.js';

playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
apply();
const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- save: stars per level (0 to 3) and the sound switch. Key wild-pour:save, format v1.
const KEY = 'wild-pour:save';
const save = { v: 1, stars: Array(LEVELS).fill(0), sound: true, tries: 0 };
{
  const old = readJson(KEY, null);
  if (old && Array.isArray(old.stars)) for (let i = 0; i < LEVELS; i++) save.stars[i] = Math.max(0, Math.min(3, old.stars[i] | 0));
  if (old && typeof old.sound === 'boolean') save.sound = old.sound;
  if (old && Number.isFinite(old.tries)) save.tries = old.tries;
}
// Every write merges what is on disk now, so a second tab's stars, tries and sound survive (review 2026-12-07 F2):
// stars by the higher per level, tries counted on top of the larger total, and sound only from the tab that changed it.
function store({ tries = 0, sound = false } = {}) {
  const disk = readJson(KEY, null);
  if (disk && Array.isArray(disk.stars)) for (let i = 0; i < LEVELS; i++) save.stars[i] = Math.max(save.stars[i], Math.max(0, Math.min(3, disk.stars[i] | 0)));
  if (disk && Number.isFinite(disk.tries)) save.tries = Math.max(save.tries, disk.tries);
  if (!sound && disk && typeof disk.sound === 'boolean') save.sound = disk.sound;
  save.tries += tries;
  return writeJson(KEY, save);
}
// The second shelf (levels 9 to 16, sim.js `more`): its stars live in their own key, wild-pour:more, format v1
// { v: 1, stars: [8 numbers 0 to 3] }, so wild-pour:save keeps its eight stars and its shape. Merged with disk on a write.
const MORE_KEY = 'wild-pour:more', ALL = LEVELS + MORE;
// `shelf` holds stars the disk was seen to hold; `owed` are stars won here that were not seen there after their write.
// One read, one merge (the most stars per level), one write. The read-back only decides what a card may announce:
// it never leads to a second write, and a read that fails writes nothing (second review 2026-12-22).
const shelf = { v: 1, stars: Array(MORE).fill(0) }, owed = Array(MORE).fill(0);
function diskShelf() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(MORE_KEY)); } catch (e) { if (!(e instanceof SyntaxError)) return null; } // unreadable storage: not the same as empty
  return Array.from({ length: MORE }, (_, i) => d?.v === 1 && Array.isArray(d.stars) ? Math.max(0, Math.min(3, d.stars[i] | 0)) : 0);
}
function storeShelf() {
  const seen = (disk, i) => { if (disk && disk[i] > shelf.stars[i]) shelf.stars[i] = disk[i]; };
  const disk = diskShelf();
  for (let i = 0; i < MORE; i++) seen(disk, i);
  const want = shelf.stars.map((n, i) => Math.max(n, owed[i]));
  let back = disk;
  if (disk && want.some((n, i) => n > disk[i])) { writeJson(MORE_KEY, { v: 1, stars: want }); back = diskShelf(); }
  for (let i = 0; i < MORE; i++) { seen(back, i); owed[i] = want[i] > shelf.stars[i] ? want[i] : 0; }
  return !owed.some(n => n > 0);
}
storeShelf();
const starsOf = n => n > LEVELS ? shelf.stars[n - LEVELS - 1] : save.stars[n - 1];
const levelOf = n => n > LEVELS ? more(n) : level(n);
let daily = null;
const bestLabel = best => best ? t('best', { off: best.off, spilled: best.spilled }) : t('bestNone');
function dailyLabel() {
  const d = dailyPour(); $('dailyBest').textContent = `${t('today')} · ${bestLabel(validBest(readJson(DAILY_KEY), d.day))}`; firstRow($('dailyFirst'), d.day);
  // Days in a row with a daily win (daily.js STREAK_KEY); shown from the second day, and while today can still keep it.
  const run = streakNow(readJson(STREAK_KEY, null), d.day);
  $('streak').hidden = run.n < 2;
  $('streak').textContent = run.n < 2 ? '' : t(run.today ? 'streak' : 'streakKeep', { n: run.n }) + (run.best > run.n ? ' · ' + t('streakBest', { n: run.best }) : '');
}
// The first try beside the best (daily.js FIRST_KEY, 2026-12-22): "First try ★★☆ · Best ★★★ · Tries: 3". The best is the
// unchanged record; its stars are worked out from its distance by the sim's own rule. A day whose first try is not
// known (won before this record existed) shows nothing here: the best line above is all there is.
const DAILY_BAND = level(1).band; // the daily pours level 1
const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const starGlyphs = (n, gold = false) => `<span class="st${gold ? ' gold' : ''}" aria-hidden="true">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span><span class="vh">${esc(t('starsOf', { n }))}</span>`;
function firstRow(el, day) {
  const mine = validFirst(readJson(FIRST_KEY, null), day), best = validBest(readJson(DAILY_KEY), day);
  // Only today's record, and nothing once this page gave up on the day. An open first try says "not finished" only
  // when it is this page's own (its mark); another page's may still be pouring, so then only the best and the tries.
  if (!mine || mine.unknown || firstOff === day || day !== dailyPour().day) { el.hidden = true; el.textContent = ''; return; }
  const f = mine.first, parts = [];
  if (f) parts.push(!f.won ? `${esc(t('firstTry'))}: ${esc(t('firstLost'))}` : `${esc(t('firstTry'))} ${starGlyphs(f.stars, f.stars === 3)}`);
  else if (mine.by === MARK) parts.push(`${esc(t('firstTry'))}: ${esc(t('firstOpen'))}`);
  if (best) parts.push(`${esc(t('bestShort'))} ${starGlyphs(starsOff(best.off, DAILY_BAND))}`);
  parts.push(esc(t('triesToday', { n: mine.tries })));
  el.innerHTML = parts.map(part => `<span class="part">${part}</span>`).join('<span class="dot" aria-hidden="true"> · </span>');
  el.hidden = false;
}
const unlocked = () => { let n = 1; while (n < ALL && starsOf(n) > 0) n++; return n; };

// ---------- sound. The pour is a loop of noise through a narrow filter whose pitch is the air left in the glass:
// it rises as the glass fills, the way people judge a pour by ear. Built once in the kit's setup hook.
let pourNodes = null;
const snd = sound({
  on: () => save.sound,
  setup: ctx => {
    try {
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), v = ctx.createGain();
      src.buffer = buf; src.loop = true;
      f.type = 'bandpass'; f.Q.value = 9; f.frequency.value = 600;
      f2.type = 'lowpass'; f2.frequency.value = 5200;
      v.gain.value = 0;
      src.connect(f).connect(f2).connect(v).connect(ctx.destination); src.start();
      pourNodes = { f, f2, v };
    } catch { pourNodes = null; }
  },
});
const tone = (f, d, v, type = 'sine', slide = 0) => { if (snd.ctx) snd.tone(f, d, v, type, slide); };
// The note of a glass holding n drops: the pour's own pitch (pourSound), and what a tap on the mug sounds in "by ear".
const fillHz = (n, line) => Math.min(5200, 380 * Math.pow(2, 1.6 * n / line));
const earHz = n => fillHz(n, s.L.target);
let bells = 0; // for the checks: how often the line's note was rung
const bell = (hz, v) => { bells++; tone(hz, 0.7, v, 'sine'); tone(hz * 2.76, 0.22, v * 0.3, 'sine'); };
const pluck = (hz, v) => { tone(hz, 0.2, v, 'triangle'); noise(0.03, v * 0.6, 2400); };
const noise = (d, v, hz) => { if (snd.ctx) snd.noise(d, v, hz); };
let lastDrip = 0, lastSplat = 0;
function pourSound() {
  if (!pourNodes || !snd.ctx) return;
  let vol = 0, hz = 600;
  if (save.sound && mode === 'play' && !paused && s) {
    // A filling glass rings higher as the air above the liquid shortens. The real rise from empty to this line is only
    // about four semitones, so the pitch climbs 1.6 octaves from empty to the line instead, and keeps climbing past it.
    const g = s.glass;
    hz = fillHz(g.n, s.L.target);
    const falling = Math.min(1, s.flying / 6), share = s.flow / (s.liq.flow * s.L.pace);
    vol = (s.over ? 0 : 1) * Math.min(0.5, 0.05 + 0.4 * share) * falling * (s.L.liquid === 'honey' ? 0.6 : 1) * (byEar ? 1.5 : 1);
  }
  // Honey is thick: a duller hiss (the top cut off, a wider band). By ear the band is narrow, so the pitch is plain.
  const honey = s?.L.liquid === 'honey', at = snd.ctx.currentTime;
  try {
    pourNodes.v.gain.setTargetAtTime(vol, at, 0.05); pourNodes.f.frequency.setTargetAtTime(hz, at, 0.08);
    pourNodes.f.Q.setTargetAtTime(byEar ? 26 : honey ? 4 : 9, at, 0.1); pourNodes.f2.frequency.setTargetAtTime(honey && !byEar ? 1700 : 5200, at, 0.1);
  } catch {}
}

// ---------- layout: the world is 100 x 160 units; the jug's whole turn needs 8 more above y=0
const cv = $('c'), g = cv.getContext('2d', { alpha: false }), liquid = liquidSurface();
const REACH = Math.hypot(42, 43.4) + 1.5, ABOVE = Math.max(0, Math.ceil(REACH - SPOUT.y)), SPAN = 160 + ABOVE;
let W = 0, H = 0, dpr = 1, top = 0, bot = 0, k = 3, ox = 0, oy = 0;
let wallGradient, verticalTiles, horizontalTiles, spillRow, spillClear = -1;
function layout() {
  dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const cs = getComputedStyle($('probe')); top = parseFloat(cs.paddingTop) || 0; bot = parseFloat(cs.paddingBottom) || 0;
  // Reserve the complete jug rotation envelope below the HUD.
  const availH = H - top - bot - 118;
  k = Math.min(W / 100, availH / SPAN); ox = (W - 100 * k) / 2; oy = top + 104 + ABOVE * k + (availH - SPAN * k) / 2;
  wallGradient = g.createLinearGradient(0, 0, 0, H);
  wallGradient.addColorStop(0, '#ffe8c9');
  wallGradient.addColorStop(1, '#f4c99a');
  verticalTiles = new Path2D();
  horizontalTiles = new Path2D();
  const tile = 12 * k, counter = oy + FLOOR * k;
  // Keep the text and the drops on one row above the bottom inset.
  const width = Math.min(620, W - 20), label = 136;
  const y = counter + Math.max(9, Math.min(14 * k, (H - bot - counter) * 0.5));
  $('spills').style.top = y + 'px';
  $('spills').style.left = (W - width) / 2 + 'px';
  spillRow = { y, center: (W + label) / 2, width: width - label }; spillClear = -1;
  for (let x = ox % tile; x < W && tile > 0; x += tile) { verticalTiles.moveTo(x, 0); verticalTiles.lineTo(x, counter); }
  for (let y = counter % tile; y < counter && tile > 0; y += tile) { horizontalTiles.moveTo(0, y); horizontalTiles.lineTo(W, y); }
}
addEventListener('resize', layout); layout();

// ---------- game state
let mode = 'menu', paused = false, s = null, lvl = Math.min(unlocked(), Math.max(1, +query.get('level') || unlocked()));
let waitForTilt = false, finger = null, keyTilt = 0, keyDown = false, keyMore = false, keyLess = false, keySteady = false, sensor = null, useSensor = false;
let shake = 0, fx = [], acc = 0, last = 0, endAt = 0, lineFlash = 0, overAt = 0, endShownAt = 0, bannerUntil = 0;
let waves = [];
const show = screens(['menu', 'paused', 'end'], name => {
  $('spills').hidden = name !== 'play';
  $('pause').style.display = name === 'play' ? 'grid' : 'none';
  $('tilt').style.display = name === 'play' && sensor !== null ? 'grid' : 'none';
});
// The forecast line (2026-11-26): a faint line where the glass is heading, counting the drops in the air. It shows on
// levels 1 to 3 and the daily pour, and on any level after a lost pour there, until it is won.
const lostOn = new Set();
const forecastOn = () => !byEar && (lvl <= 3 || !!daily || lostOn.has(lvl));
const COLORS = { juice: ['#ff8a3d', '#ffc078', '#e8692a'], honey: ['#e39a12', '#ffd36b', '#b86f05'], soda: ['#7a3b1c', '#c98b5e', '#55260f'] };

// Play recording for the game lab (kit/lab.js): one run for each pour, started by Play, Daily pour, Next or Again.
// Opened from the small games' home (?from=small): a way back on the menu and end cards.
const rec = home(lab('wild-pour', { lang }), { back: ['#menu .card', '#end .card'], lang });
const options = settings('wild-pour', {
  'clockStart': { values: ['onOpen', 'onTilt'], def: 'onOpen' },
  levelTap: { values: ['selectLevel', 'playLevel'], def: 'selectLevel' },
  // How a held key pours (2026-12-22). ramp: as it always was, the jug tips further the longer the key is held.
  // steady: the key holds a steady trickle, and Up and Down tip more and less, so a key can hold a rate as a thumb can.
  keyPour: { values: ['ramp', 'steady'], def: 'ramp' },
  // Wildcard (2026-12-22): pour by ear. The glass is a mug you cannot see into; the pour's pitch climbs as it fills,
  // and when the stream stops the mug is tapped (its note now) and a bell answers (the note at the line). Levels only,
  // never the daily, and only with the sound on. The rules and the stars are the same.
  'byEar': { values: ['off', 'on'], def: 'off' },
  // The phone's own tilt (2026-12-22). auto: as always, it pours from the sensor's first reading. off: it stays off on
  // later visits too. The tilt button in play sets the same choice, and shows either way once the sensor has spoken.
  'tilt': { values: ['auto', 'off'], def: 'auto' },
  // withSound: as always, the phone buzzes only while the sound is on. on and off: whatever the sound is.
  'vibration': { values: ['withSound', 'on', 'off'], def: 'withSound' },
}, { rec });
const drawOptions = options.panel($('options'), { label: t, name: (_, value) => t(value), onChange: id => { keyTip.update(); if (id === 'tilt') tiltChoice(); } });
// playZoom's document handler treats summary as a non-control and cancels its
// native click within 350 ms of a level tap. Keep this touchend on the disclosure.
$('menu').querySelector('summary').addEventListener('touchend', e => e.stopPropagation(), { passive: true });
const SLOW = slowPace(rec) < 1; // ?labPace, agent runs only: a slowed daily sets no best
const keyTip = keyLine(() => t(options.get('keyPour') === 'steady' ? 'keysSteady' : 'keys')); // shown only with ?keys=1
// Share today (kit/daycard.js): each glass on the line, in the band or out, and the stars; never the amounts or the target.
const dayButton = dayShare($('shareDay'), () => {
  if (!daily || !s?.over) return '';
  const [lo, hi] = band(s);
  const marks = s.glasses.map(gl => gl.n === s.L.target ? 'hit' : gl.n >= lo && gl.n <= hi ? 'near' : 'miss');
  return dayCard({ game: 'wild-pour', day: daily.day, lang: lang(), marks, score: s.won ? { n: s.stars, of: 3 } : { lost: true, of: 3 } });
}, { lang });
let byEar = false, earWait = false, earAt = 0, reveal = 0, dayRun = null, earQuiet = 0, bellAt = 0;
let runOpen = false, tryNo = 0, tryCounted = false, firstPerfect = false, closedAt = null;
// A daily try counts from its first drop (or its verdict, if nothing was poured), not from the page opening: a
// ?daily=1 link starts the daily by itself, so a reload must not use up the first try. Leaving after a drop still
// counts. Never on a slowed agent run, which sets no result at all.
// One rule (2026-12-22, second review): whenever the first try cannot be known for certain, the day's record becomes
// { unknown: true } and only the best is shown (giveUp). That covers a first-try write that fails, and a best that
// did not fit beside the record. A pour whose day is no longer today writes nothing here and deletes nothing, and a
// stored record of another day is never touched from a verdict. Storage is read at the first drop and at the verdict
// only. Left as a limit: two tabs writing in the same instant.
const MARK = Math.random().toString(36).slice(2, 10);
let firstOff = ''; // the day this page gave up on: it writes nothing but "unknown" for that day
// daily-retry:begin
// giveUp, countTry and finish's daily block are main's, byte for byte (daily.test.mjs compares them with
// test/daily-main.txt). They are run through dailyWrite: while it probes, a daily write that fails stops the
// function before its failure path, the run of days (this round's key) is removed and never put back, and the same
// function runs again from its start, so it reads storage again itself. After two such passes it runs plainly, and
// main's own failure path applies unchanged. Nothing is read from the streak key here (second review 2026-12-22).
// The page's own state goes back with a failed pass, unless the pass already saved a first-try record: with nothing
// poured, countTry counts inside finish, and its try is on the disk, so it must not be counted again (third review).
let probing = false, keep = null;
const RETRY = {};
function writeJson(key, value) {
  const ok = put(key, value);
  if (!ok && probing && (key === DAILY_KEY || key === FIRST_KEY)) throw RETRY;
  if (ok && key === FIRST_KEY) keep = null;
  return ok;
}
function dailyWrite(fn) {
  for (let pass = 0; pass < 2; pass++) {
    keep = [tryCounted, tryNo, firstOff, firstPerfect];
    probing = true;
    try { return fn(); }
    catch (e) {
      if (e !== RETRY) throw e;
      if (keep) [tryCounted, tryNo, firstOff, firstPerfect] = keep;
      try { localStorage.removeItem(STREAK_KEY); } catch {}
    } finally { probing = false; }
  }
  return fn();
}
// daily-retry:end
function giveUp(day) {
  firstOff = day; tryNo = 0; firstPerfect = false;
  if (day !== dailyPour().day) return; // a pour that crossed midnight writes nothing
  const record = firstUnknown(readJson(FIRST_KEY, null), day);
  if (!record) return; // the stored record is another day's
  if (!writeJson(FIRST_KEY, record)) { try { localStorage.removeItem(FIRST_KEY); } catch {} } // no room even for that: none is better than a false one
}
function countTry(best) {
  if (tryCounted || !daily || SLOW) return;
  tryCounted = true; tryNo = 0;
  if (daily.day !== dailyPour().day) return;
  if (firstOff === daily.day) return giveUp(daily.day);
  const r = firstStart(readJson(FIRST_KEY, null), daily.day, best, MARK);
  if (!r.n) return;
  if (!writeJson(FIRST_KEY, r.record)) return giveUp(daily.day);
  if (!r.record.unknown) tryNo = r.n;
}
function runEnd(outcome) {
  if (!runOpen || !s) return;
  runOpen = false;
  rec.end(outcome, { level: lvl, daily: !!daily, why: s.why || null, stars: s.won ? s.stars : 0, inGlass: s.inGlass, target: s.L.target, spilled: s.spilled, seconds: Math.round(s.t * 10) / 10 });
}
function start(n, challenge = null) {
  runEnd('quit');
  daily = challenge;
  lvl = n; store({ tries: 1 });
  tryNo = 0; tryCounted = false; firstPerfect = false;
  const seed = daily ? daily.seed : query.has('seed') ? +query.get('seed') : save.tries * 101 + n;
  s = create(n, seed, { target: daily?.target, settle: !daily || daily.settle, topUp: !daily || daily.topUp, shelf2: n > LEVELS }); finger = null; keyDown = keyMore = keyLess = false; keyTilt = 0; fx = []; shake = 0; acc = 0; endAt = 0; lineFlash = 0; overAt = 0; endShownAt = 0; closedAt = null;
  tiltChoice(); // another tab may have stored a choice since the last pour; one made in this tab still wins
  const prefs = options.snapshot();
  if (daily) prefs.clockStart = 'onOpen'; // keep the daily clock and record the rule actually played
  waitForTilt = prefs.clockStart === 'onTilt'; keySteady = prefs.keyPour === 'steady';
  if (daily) prefs.byEar = 'off';
  const earAsked = prefs.byEar === 'on';
  byEar = earAsked && save.sound; prefs.byEar = byEar ? 'on' : 'off'; // the record says what was played
  earWait = byEar; earAt = 0; reveal = 0; dayRun = null; earQuiet = 0; bellAt = 0; settleAt = 0; wasFlow = 0; glugAt = 0; tipped = false; lip = 0;
  spillLabel();
  waves = s.glasses.map(gl => ({ h: new Float32Array(16), v: new Float32Array(16), x: [gl.x, gl.x] }));
  mode = 'play'; paused = false; show('play'); snd.release(); heading = 'low'; told = false;
  runOpen = true; rec.start({ ...prefs, level: n, daily: !!daily, v: 'a', forecast: forecastOn() });
  // Until this device has poured once, level 1 also says how in words (2026-12-14 playtest: the first try ran out of time
  // with nothing poured; the moving hand alone did not teach it).
  if (earAsked && !byEar) banner(t('earNeedsSound'), 4200);
  else if (byEar) banner(t('earHow'), 5200); // the mug and the line's bell wait for the audio context (frame)
  else if (n === 1 && !daily && !poured) banner(t('tagline') + ' ' + t(matchMedia('(pointer: fine)').matches ? 'howKeys' : 'howDrag'), 9000);
  else banner(n === 1 && !daily ? t('tagline') : t('idea-' + s.L.idea));
  tone(520, 0.12, 0.08, 'triangle', 200);
}
let poured = save.stars.some(n => n > 0);
function banner(text, ms = 2600) { $('banner').textContent = text; $('banner').classList.add('on'); bannerUntil = performance.now() + ms; }
// A key let go in another app never sends its keyup here: pausing drops the held key, so Resume does not pour (F10).
function pause() { if (mode !== 'play' || paused) return; paused = true; finger = null; keyDown = keyMore = keyLess = false; keyTilt = 0; snd.hold(); show('paused'); }
function resume() {
  paused = false; snd.release(); show('play'); last = performance.now();
  if (byEar && !save.sound) endEar(); // the sound was switched off on the pause card: the mug clears
}
// The mug hides the glass only while sound really plays: an audio context that is not running for a second of play
// (never made, refused, or the sound preference read stale from another tab) ends by ear for this pour and says why.
const audioRuns = () => snd.ctx?.state === 'running';
function endEar() { byEar = false; earWait = false; earQuiet = 0; bellAt = 0; banner(t('earNeedsSound'), 4200); rec.event('by-ear-ended', { level: lvl }); }
onLeave(pause);

// ---------- the phone's tilt: asked for only inside the Play tap. Touch always works.
function askSensor() {
  const D = window.DeviceOrientationEvent;
  if (!D || sensor !== null) return;
  const listen = () => addEventListener('deviceorientation', e => {
    if (e.gamma == null) return;
    if (sensor === null) { sensor = 0; tiltChoice(); if (mode === 'play') $('tilt').style.display = 'grid'; }
    sensor = e.gamma;
  });
  try {
    if (typeof D.requestPermission === 'function') D.requestPermission().then(r => { if (r === 'granted') listen(); }).catch(() => {});
    else listen();
  } catch {}
}
// The choice is kept (setting 'tilt'), so the button says what it did, and that it stays off only when storage took it.
// options.set() tells nobody when another tab already stored the same value, so the button applies the choice itself.
function tiltChoice() { useSensor = sensor !== null && options.get('tilt') !== 'off'; $('tilt').classList.toggle('on', useSensor); $('tilt').setAttribute('aria-pressed', String(useSensor)); }
$('tilt').addEventListener('click', () => {
  options.set('tilt', useSensor ? 'off' : 'auto'); tiltChoice(); drawOptions();
  banner(t(useSensor ? 'tiltNowOn' : read('wild-pour:set:tilt') === 'off' ? 'tiltNowOff' : 'tiltOffHere'), 4200);
  tone(useSensor ? 700 : 400, 0.08, 0.06);
});

// ---------- finger: slide sideways to tip the jug; let go to stand it up.
// After a lost pour, one tap anywhere pours again.
cv.addEventListener('pointerdown', e => {
  if (mode === 'play' && !paused && s?.over && !s.won) { e.preventDefault(); again(); return; }
  if (mode !== 'play' || paused) return;
  e.preventDefault();
  if (finger && finger.id !== e.pointerId) return; // one finger pours; a second one neither takes over nor ends it (F16)
  try { cv.setPointerCapture(e.pointerId); } catch {}
  const reach = Math.max(1, e.clientX, W - 1 - e.clientX);
  const span = Math.min(reach, Math.max(120, Math.min(W, 520) * 0.55));
  finger = { id: e.pointerId, x0: e.clientX, base: Math.min(0.9, s ? s.angle : 0), x: e.clientX, span };
  tone(300, 0.05, 0.05, 'triangle');
});
cv.addEventListener('pointermove', e => { if (finger && e.pointerId === finger.id) finger.x = e.clientX; });
const up = e => { if (finger && e.pointerId === finger.id) finger = null; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
addEventListener('keydown', e => {
  if (onControl(e)) return; // Space on a focused button or the recording checkbox is that control's (F11)
  if (isPauseKey(e)) { if (mode === 'play') paused ? resume() : pause(); return; }
  if (mode !== 'play' || paused) return;
  if (keySteady && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { if (e.key === 'ArrowUp') keyMore = true; else keyLess = true; e.preventDefault(); return; }
  if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'ArrowDown') { keyDown = true; e.preventDefault(); }
});
addEventListener('keyup', e => {
  if (e.key === 'ArrowUp') keyMore = false;
  if (e.key === 'ArrowDown') keyLess = false;
  if (e.key === ' ' || e.key === 'ArrowRight' || (e.key === 'ArrowDown' && !keySteady)) keyDown = false;
});

const KEY_STEADY = 1.55; // a steady key's tilt: about 3 drops of juice a second (flow.mjs)
function target() {
  if (finger) { return Math.max(0, Math.min(MAX_TILT, finger.base + Math.abs(finger.x - finger.x0) / finger.span * MAX_TILT)); }
  if (keyDown && keySteady) { keyTilt = Math.max(1, Math.min(MAX_TILT, (keyTilt || KEY_STEADY) + ((keyMore ? 1 : 0) - (keyLess ? 1 : 0)) * 0.8 * DT)); return keyTilt; }
  if (keyDown) { keyTilt = Math.min(MAX_TILT, Math.max(keyTilt, 0.9) + 0.6 * DT); return keyTilt; }
  keyTilt = 0;
  if (useSensor && sensor !== null) return Math.max(0, Math.min(MAX_TILT, (sensor - 6) / 75 * MAX_TILT));
  return 0;
}

// ---------- loop
const frameSamples = [], workSamples = [];
function frame(now) {
  const began = performance.now(), measuring = query.has('perf') && mode === 'play' && !paused && !s?.over;
  requestAnimationFrame(frame);
  const elapsed = now - (last || now);
  const dt = Math.min(0.1, elapsed / 1000); last = now;
  if (mode === 'play' && !paused && s && !s.over) {
    acc += dt;
    // The target is read every step, so a held key tips at the same rate whatever the frame rate (F6).
    while (acc >= DT && !s.over) {
      const want = target();
      if (waitForTilt && !want) { acc = 0; break; }
      waitForTilt = false;
      step(s, want); acc -= DT; react();
    }
    if (s.over) dailyWrite(finish);
  } else if (mode === 'play' && !paused && s && s.over && endAt && now > endAt) { endAt = 0; showEnd(); }
  if (mode === 'play' && !paused && s) surfaces(dt);
  for (const p of fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt; }
  fx = fx.filter(p => p.life > 0);
  shake *= Math.pow(0.02, dt); lineFlash = Math.max(0, lineFlash - dt); lip = Math.max(0, lip - dt * 1.4);
  if (bannerUntil && now > bannerUntil) { bannerUntil = 0; $('banner').classList.remove('on'); }
  if (byEar && mode === 'play' && !paused && s && !s.over) {
    if (!audioRuns()) { if ((earQuiet += dt) > 1) endEar(); }
    else { earQuiet = 0; if (earWait) { earWait = false; setTimeout(() => { if (s && mode === 'play' && byEar) bell(earHz(s.L.target), 0.09); }, 350); } } // sound is confirmed: only now does the mug hide the glass
  }
  pourSound();
  draw(now / 1000);
  if (measuring && elapsed > 0) { frameSamples.push(elapsed); workSamples.push(performance.now() - began); if (frameSamples.length > 3600) { frameSamples.shift(); workSamples.shift(); } }
}
requestAnimationFrame(frame);

// Haptics where the phone has them (Android browsers; iOS Safari ignores it).
const buzz = pattern => { const v = options.get('vibration'); if (!calm && (v === 'on' || (v === 'withSound' && save.sound))) try { navigator.vibrate?.(pattern); } catch {} };
let heading = 'low', told = false;
const SEEN_KEY = 'wild-pour:forecast-seen';
function react() {
  const now = performance.now();
  // The forecast's verdict changes: a soft tick when the pour is heading into the band, a double buzz when it is
  // heading over it (lift now). Only while the forecast line is shown.
  if (forecastOn() && !s.over) {
    const f = forecast(s), [lo, hi] = band(s), h = f > hi + 0.5 ? 'over' : f >= lo ? 'band' : 'low';
    // The first time the line shows on this device, and the first time it comes back after a lost pour, say what it is.
    if (!told && f > s.glass.n + 2) {
      told = true;
      const seen = readJson(SEEN_KEY, null) === 1;
      if (!seen || (lostOn.has(lvl) && lvl > 3)) { banner(t(seen ? 'forecastBack' : 'forecastHint'), 4500); writeJson(SEEN_KEY, 1); }
    }
    if (h !== heading) {
      if (h === 'band' && heading === 'low') buzz(12);
      if (h === 'over') { buzz([25, 50, 25]); tone(220, 0.12, 0.05, 'square', -40); }
      heading = h;
    }
  }
  feelSounds(now);
  if (s.events.includes('out') && (finger || keyDown || (useSensor && sensor !== null))) { help.done(); if (!poured) { poured = true; bannerUntil = Math.min(bannerUntil, performance.now() + 600); } } // the player poured: lesson learned
  if (s.poured && !tryCounted && daily) dailyWrite(() => countTry(validBest(readJson(DAILY_KEY), daily.day)));
  if (s.events.includes('spill')) spillLabel();
  // The deadline under the settle rules: the jug stands up and lets nothing more go; drops already falling still land
  // and count (sim.js `closed`). Said once, when it matters: something was falling or the jug was still running.
  if (!closedAt && s.settle && s.t > s.L.time) {
    closedAt = { flying: s.flying, pouring: s.angle >= 0.95 || s.flying > 0 };
    if (closedAt.pouring && !s.over) banner(t('timeClosed'), 2200);
  }
  const thick = s.L.liquid === 'honey';
  for (const e of s.events) {
    if (e === 'drip' && now - lastDrip > (thick ? 170 : 110)) {
      lastDrip = now; ripple(); const part = s.inGlass / s.L.target;
      if (thick) tone(230 + part * 260, 0.1, 0.04, 'sine', -70); // honey lands with a low blop, not a plink
      else tone(600 + part * 700, 0.05, 0.025, 'sine', 120);
    }
    if (e === 'line' && !byEar) { lineFlash = 1; buzz(20); [784, 988, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.25, 0.07, 'triangle'), i * 70)); } // by ear the band is not announced
    if (e === 'belt') tone(392, 0.2, 0.06, 'triangle', 200);
    if (e === 'spill' && now - lastSplat > 60) {
      lastSplat = now; noise(0.1, 0.12, 900); buzz(8); shake = Math.min(6, shake + 1.5);
      const q = s.p.find(q => q.st === 2 && !q.fx); if (q) { q.fx = 1; splash(q.x, FLOOR, COLORS[s.L.liquid][0], 6); }
    }
  }
}
// What the jug and the liquid say on their own (2026-12-22): a soft swish as the jug leaves the table, glugs while it
// pours (air going in: slower and lower for honey, faster with the flow), a tick as a honey thread lets go of the lip,
// and a low settle when the glass comes to rest. By ear: the settle is a tap on the mug and a bell at the line's note.
let settleAt = 0, wasFlow = 0, glugAt = 0, tipped = false, lip = 0;
function feelSounds(now) {
  const thick = s.L.liquid === 'honey', share = s.flow / (s.liq.flow * s.L.pace);
  if (!tipped && s.angle > 0.3) { tipped = true; noise(0.1, 0.035, 380); } else if (tipped && s.angle < 0.05) tipped = false;
  if (s.flow > 0.6 && now > glugAt) {
    tone(thick ? 92 : 150, thick ? 0.17 : 0.1, 0.035 + 0.03 * share, 'sine', thick ? -28 : -55);
    glugAt = now + (thick ? 560 : 330) / (0.45 + share) * (0.85 + Math.random() * 0.3);
  }
  if (wasFlow > 0 && s.flow === 0) { lip = 1; if (thick) tone(1500, 0.035, 0.03, 'triangle', -700); }
  wasFlow = s.flow;
  if (bellAt && s.t >= bellAt) { bellAt = 0; if (byEar) bell(earHz(s.L.target), 0.06); }
  const resting = s.poured && s.flying === 0 && s.flow === 0 && s.calm > 0.12;
  if (resting && !settleAt && !s.over) {
    settleAt = now;
    if (canTopUp(s) && s.glass === s.glasses[s.glasses.length - 1]) banner(t('topUp'), 2600);
    if (byEar) { pluck(earHz(s.glass.n), 0.1); bellAt = s.t + 0.36; } // the line's bell answers on the game's clock, so a pause cannot swallow it
    else tone(thick ? 170 : 250, 0.16, 0.045, 'sine', thick ? -50 : -70);
  } else if (!resting) settleAt = 0;
}
// Where the stream meets the liquid in the glass, a few droplets jump: the landing point is the lowest drop in the air.
function ripple() {
  if (calm || byEar) return;
  let q = null; for (const p of s.p) if (p.air && p.st === 1 && (!q || p.y > q.y)) q = p;
  const gl = s.glass; if (!q || q.x < gl.x - gl.w || q.x > gl.x + gl.w) return;
  const y = levelY(s, gl.n, gl), c = COLORS[s.L.liquid];
  for (let i = 0; i < 2; i++) fx.push({ x: q.x + (Math.random() - 0.5) * 2, y, vx: (Math.random() - 0.5) * 30, vy: -25 - Math.random() * 30, life: 0.25 + Math.random() * 0.15, color: c[1], r: 0.5 + Math.random() * 0.4 });
}
function splash(x, y, color, n) { if (calm) return; for (let i = 0; i < n; i++) fx.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 60, life: 0.5 + Math.random() * 0.3, color, r: 0.8 + Math.random() }); }

// The surface in each glass: a 16-column wave that drops knock down and the glass's own movement sloshes; it settles
// level. Drawing only: the rules count drops, and the surface's mean height is exactly the count's.
function surfaces(dt) {
  if (!dt) return;
  const honey = s.L.liquid === 'honey', c2 = honey ? 0.08 : 0.3, damp = honey ? 0.16 : 0.035;
  s.glasses.forEach((gl, gi) => {
    const w = waves[gi]; if (!w) return;
    const N = w.h.length, ax = (gl.x - 2 * w.x[0] + w.x[1]) / (dt * dt); w.x[1] = w.x[0]; w.x[0] = gl.x;
    const surf = levelY(s, gl.n, gl);
    for (const q of s.p) {
      if (q.st !== 1 || q.hit || q.x <= gl.x - gl.w || q.x >= gl.x + gl.w || q.y < surf - 2.5 || q.y > surf + 3) continue;
      q.hit = 1;
      const i = Math.max(0, Math.min(N - 1, Math.floor((q.x - gl.x + gl.w) / (2 * gl.w) * N)));
      if (honey) w.v[i] -= 0.13; // honey heaps where it lands and levels slowly (the mean is taken out below)
      else w.v[i] += Math.min(1.2, (q.y - q.py) * 0.6);
    }
    for (let it = 0; it < 2; it++) {
      for (let i = 0; i < N; i++) {
        const l = w.h[i ? i - 1 : 0], r = w.h[i < N - 1 ? i + 1 : N - 1];
        w.v[i] = (w.v[i] + c2 * (l + r - 2 * w.h[i]) - (Number.isFinite(ax) ? ax : 0) * 0.00003 * (i - (N - 1) / 2) * (honey ? 0.3 : 1)) * (1 - damp);
      }
      let mean = 0;
      for (let i = 0; i < N; i++) { w.h[i] = Math.max(-3, Math.min(3, w.h[i] + w.v[i])); mean += w.h[i]; }
      mean /= N; for (let i = 0; i < N; i++) w.h[i] -= mean; // the wave moves liquid about; it never adds any
    }
  });
}

function finish() {
  if (daily && !SLOW) {
    // The best is written first, as it always was, so the newer record can never cost it: if the best does not fit,
    // the first-try record gives its room back, whatever its day, and the best is written again.
    const day = daily.day, live = day === dailyPour().day;
    const had = validBest(readJson(DAILY_KEY), day);
    const best = dailyBest(readJson(DAILY_KEY), day, s);
    if (best && !writeJson(DAILY_KEY, best) && readJson(FIRST_KEY, null)) { // third review: any day's record gives way; the best always wins
      try { localStorage.removeItem(FIRST_KEY); } catch {}
      writeJson(DAILY_KEY, best); tryCounted = true; giveUp(day);
    }
    countTry(had);
    if (firstOff === day) giveUp(day); // a write that failed at the first drop is tried again as "unknown", so a reload cannot invent a first try
    if (live && tryNo && firstOff !== day) {
      const disk = readJson(FIRST_KEY, null), kept = validFirst(disk, day);
      if (!kept || kept.unknown) tryNo = 0; // gone, or made unknown by another page
      const first = tryNo ? firstFinish(disk, day, tryNo, s, MARK) : null;
      if (first) {
        const { lost, ...record } = first;
        if (!writeJson(FIRST_KEY, record)) giveUp(day);
        else if (lost) tryNo = record.tries; // another page holds try 1: this pour was a later try
        else firstPerfect = s.won && s.stars === 3;
      }
    } else tryNo = 0;
  }
  finger = null; overAt = performance.now(); endAt = overAt + (s.won ? 900 : 350);
  rec.event(daily ? 'daily-finished' : 'level-finished', daily ? { level: lvl, won: s.won, stars: s.won ? s.stars : 0, try: tryNo || null } : { level: lvl, won: s.won, stars: s.won ? s.stars : 0 });
  runEnd(s.won ? 'won' : 'lost');
  // By ear: a verdict that comes before the line's bell is due (an overfill) still gets it, during the verdict delay.
  if (bellAt) { const wait = Math.max(0, bellAt - s.t) * 1000, line = earHz(s.L.target); bellAt = 0; if (byEar) setTimeout(() => { if (byEar && mode === 'play') bell(line, 0.06); }, wait); }
  if (!daily) { if (s.won) lostOn.delete(lvl); else lostOn.add(lvl); }
  if (s.won) {
    if (!daily && lvl > LEVELS) { owed[lvl - LEVELS - 1] = Math.max(owed[lvl - LEVELS - 1], s.stars); storeShelf(); }
    if (!daily && lvl <= LEVELS && s.stars > save.stars[lvl - 1]) save.stars[lvl - 1] = s.stars; store();
    if (daily && !SLOW) dayRun = creditStreak(daily.day);
    buzz(s.stars === 3 ? [30, 40, 30, 40, 60] : 30);
    [523, 659, 784, 1047, 1319].slice(0, 2 + s.stars).forEach((f, i) => setTimeout(() => tone(f, 0.3, 0.08, 'triangle'), i * 90));
    for (const g2 of s.glasses) for (let i = 0; i < 18; i++) fx.push({ x: g2.x + (Math.random() - 0.5) * g2.w * 2, y: g2.top, vx: (Math.random() - 0.5) * 90, vy: -80 - Math.random() * 90, life: 1.2, color: ['#ffd23f', '#ff8a3d', '#fff'][i % 3], r: 1.2, star: true });
    // Three stars on the day's first try: a second, wider burst of gold and two more notes (the card says it in words).
    if (firstPerfect) {
      [1568, 2093].forEach((f, i) => setTimeout(() => tone(f, 0.35, 0.07, 'triangle'), 500 + i * 110));
      if (!calm) for (let i = 0; i < 36; i++) fx.push({ x: s.glass.x + (Math.random() - 0.5) * 60, y: s.glass.top - 8, vx: (Math.random() - 0.5) * 150, vy: -120 - Math.random() * 110, life: 1.6, color: ['#ffd23f', '#fff3b0'][i % 2], r: 1.5, star: true });
    }
  } else { tone(330, 0.25, 0.08, 'sawtooth', -150); shake = 6; buzz([60, 40, 60]); }
}
// streak-write:begin
// A daily win keeps the run of days going: written after the daily's own records, one read, one merge, one write,
// best effort. The win is credited to its own UTC day. Whatever goes wrong here is swallowed: it never reaches
// giveUp or a daily key. Returns the run to name on the card, and only when it was read back from the disk.
function creditStreak(day) {
  try {
    const today = dailyPour().day, next = streakWin(readJson(STREAK_KEY, null), day, today);
    if (next.changed) writeJson(STREAK_KEY, next.record);
    const back = streakNow(readJson(STREAK_KEY, null), day, today);
    return back.today ? back.n : null;
  } catch { return null; }
}
// streak-write:end
function offText(st) {
  // The glass that decided the verdict: an overfill names the fullest, an underfill the emptiest (F13).
  const ns = st.glasses.map(gl => gl.n);
  const worst = st.why === 'over' ? Math.max(...ns) : st.why === 'under' ? Math.min(...ns)
    : ns.reduce((a, n) => Math.abs(n - st.L.target) > Math.abs(a - st.L.target) ? n : a, ns[0]);
  const off = worst - st.L.target;
  return off === 0 ? t('onLine') : off > 0 ? t('offOver', { n: off }) : t('offUnder', { n: -off });
}
const endLineText = () => s.glasses.map(gl => `${gl.n} / ${s.L.target}`).join(' · ') + (daily ? ` · ${bestLabel(validBest(readJson(DAILY_KEY), daily.day))}` : '');
function showEnd() {
  const title = s.won ? t('win' + s.stars) : t(s.why === 'over' ? 'over' : s.why === 'spill' ? 'spill' : 'under');
  $('endTitle').textContent = title;
  $('endStars').innerHTML = [1, 2, 3].map(i => `<span aria-hidden="true" class="${s.won && s.stars >= i ? '' : 'off'}">★</span>`).join('');
  $('endStars').setAttribute('aria-label', t('starsOf', { n: s.won ? s.stars : 0 })); // the colour alone said which were earned (F17)
  $('endLine').textContent = endLineText();
  $('endSub').textContent = s.why === 'spill' ? t('spilled', { n: s.spilled, max: s.L.spill }) : (s.timeUp ? t('timeUp') + ' · ' : '') + offText(s);
  // Why the pour ended, when the card would not otherwise say (2026-12-15 playtest: "a try ended with 28 s left and no
  // reason shown": the glass had stood still in the band for a second, which is the verdict; a level 6 replay ends so
  // at 17 s). Also: the jug ran dry, and what the deadline did with a pour still running.
  const why = s.timeUp ? (closedAt?.pouring ? t('timeCut') : '')
    : s.won ? (s.stars < 3 ? t('endedStill') : '')
    : s.why === 'under' && s.inJug === 0 ? t('jugEmpty') : '';

  $('endFlourish').hidden = !(daily && firstPerfect);
  // After the eighth level there was nothing (same playtest): a closing line with the stars so far, and the daily.
  // The first shelf's last level opens the second (2026-12-22); the last level of all closes the set and points at the daily.
  const sum = a => a.reduce((x, y) => x + y, 0);
  const unsaved = !daily && s.won && lvl > LEVELS && owed[lvl - LEVELS - 1] > 0; // the stars are not on the disk: say so, count none, open nothing
  const closing = !daily && s.won && lvl === ALL && !unsaved, opened = !daily && s.won && lvl === LEVELS;
  const runInRow = endFirstRow();
  $('endClose').hidden = !(closing || opened || (daily && s.won && dayRun > 1 && !runInRow));
  if (closing) $('endClose').textContent = t('bonusDone', { s: sum(save.stars) + sum(shelf.stars), of: ALL * 3 }) + ' ' + t('allDoneDaily');
  else if (opened) $('endClose').textContent = t('allDone', { n: LEVELS, s: sum(save.stars), of: LEVELS * 3 }) + ' ' + t('shelfOpen');
  else if (daily && s.won && dayRun > 1) $('endClose').textContent = t('streak', { n: dayRun });
  const whyAll = [why, unsaved ? t('notSaved') : ''].filter(Boolean).join(' ');
  $('endWhy').textContent = whyAll; $('endWhy').hidden = !whyAll;
  $('toDaily').hidden = !closing;
  const advance = !daily && s.won && lvl < ALL && !unsaved;
  $('next').style.display = advance ? '' : 'none';
  $('retry').classList.toggle('main', !s.won);
  dayButton.show(!!daily);
  tomorrow('#end .card', { on: !!daily, zone: 'utc', day: daily?.day ?? '', lang });
  mode = 'end'; show('end'); endShownAt = performance.now();
  const primary = $(advance ? 'next' : closing ? 'toDaily' : 'retry');
  // the lines added on 2026-12-22 are read out with the focused button too; a hidden one would still be read, so only the shown
  for (const id of ['next', 'retry', 'toDaily']) $(id).removeAttribute('aria-describedby'); // not a previous result's
  primary.setAttribute('aria-describedby', ['endTitle', 'endStars', 'endLine', 'endSub', 'endWhy', 'endFlourish', 'endFirst', 'endClose'].filter(id => !$(id).hidden).join(' '));
  primary.focus();
}
// The daily card's first-try row; a run of days joins it as one more part, so the card grows no taller for it.
function endFirstRow() {
  const el = $('endFirst');
  if (!daily) { el.hidden = true; el.textContent = ''; return false; }
  firstRow(el, daily.day);
  const run = s?.won && dayRun > 1 && !el.hidden;
  if (run) el.insertAdjacentHTML('beforeend', `<span class="dot" aria-hidden="true"> · </span><span class="part run">${esc(t('streakShort', { n: dayRun }))}</span>`);
  return run;
}
function again() { start(lvl, daily); }

// ---------- drawing
const X = x => ox + x * k, Y = y => oy + y * k;
let preview, paintedState, paintedTime;
const loose = [];
function draw(time) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = wallGradient; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#e9b98455'; g.lineWidth = 1;
  g.stroke(verticalTiles);
  g.stroke(horizontalTiles);
  const sx = shake && !calm ? (Math.random() - 0.5) * shake : 0, sy = shake && !calm ? (Math.random() - 0.5) * shake : 0;
  g.translate(sx, sy);
  // counter
  g.fillStyle = '#b8794a'; g.fillRect(-10, Y(FLOOR), W + 20, H);
  g.fillStyle = '#d6955f'; g.fillRect(-10, Y(FLOOR), W + 20, 5 * k);
  g.fillStyle = '#00000018'; g.fillRect(-10, Y(FLOOR) + 5 * k, W + 20, 2 * k);
  if (!s && preview?.L.n !== lvl) preview = create(lvl, 1, { shelf2: lvl > LEVELS });
  const st = s || preview, col = COLORS[st.L.liquid];
  if (s && (mode === 'play' || mode === 'end')) drawSign(st);
  if (st.glasses.length > 1) drawBelt(st);
  st.glasses.forEach((gl, i) => drawGlassBack(st, gl, time));
  st.glasses.forEach((gl, i) => drawLiquidIn(st, gl, waves[i], col, time));
  drawPuddles(st, col);
  drawDrops(st, col);
  drawStream(st, col, time);
  st.glasses.forEach(gl => drawGlassFront(st, gl, time));
  drawJug(st, col);
  for (const p of fx) { g.globalAlpha = Math.min(1, p.life * 2); g.fillStyle = p.color; g.beginPath(); g.arc(X(p.x), Y(p.y), p.r * k, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  if (mode === 'play' || mode === 'end') hud(st);
  g.setTransform(1, 0, 0, 1, 0, 0);
}
function drawBelt(st) {
  const y = Y(FLOOR) - 0.2 * k, x0 = X(st.glasses[0].x0 - st.glasses[0].w - 6), x1 = X(st.glasses.at(-1).x0 + st.glasses[0].w + 6);
  g.fillStyle = '#3b2a3f'; g.fillRect(x0, y - 2 * k, x1 - x0, 2.4 * k);
  g.strokeStyle = '#8c7a8f'; g.lineWidth = Math.max(1, 0.4 * k);
  g.beginPath();
  for (let x = x0 - ((st.belt * k) % (4 * k)) + 4 * k; x < x1; x += 4 * k) { g.moveTo(x, y - 1.8 * k); g.lineTo(x - 1.2 * k, y); }
  g.stroke();
}
function edges(gl) { return { l: X(gl.x - gl.w - 1.2), r: X(gl.x + gl.w + 1.2), il: X(gl.x - gl.w), ir: X(gl.x + gl.w), tp: Y(gl.top), bt: Y(gl.bottom + 1.2) }; }
function drawGlassBack(st, gl) {
  const { l, r, tp, bt } = edges(gl);
  g.fillStyle = '#00000022'; g.beginPath(); g.ellipse((l + r) / 2, Y(FLOOR) + 1.5 * k, (r - l) / 2 + 3 * k, 2 * k, 0, 0, 7); g.fill();
  g.fillStyle = '#ffffff40'; g.fillRect(l, tp, r - l, bt - tp);
  // the band: a soft wash behind the liquid
  const [lo, hi] = band(st), yl = Y(levelY(st, lo, gl)), yh = Y(levelY(st, hi, gl));
  const inBand = gl.n >= lo && gl.n <= hi;
  g.fillStyle = inBand ? '#2472a855' : '#ffffff66'; g.fillRect(l, yh, r - l, yl - yh);
  // The star cut-offs inside the band (2026-12-22; a playtest found 24 and 25 of 30 a star apart with no mark): gold
  // for two stars, green for three, the same colours as the sign on the wall. One drop is about a pixel on a phone.
  const [three, two] = starLimits(st.L.band), T = st.L.target;
  for (const [off, color] of [[two, ZONE[2] + '77'], [three, ZONE[3] + '88']]) {
    const ya = Y(levelY(st, T + off, gl)), yb = Y(levelY(st, T - off, gl));
    g.fillStyle = color; g.fillRect(l, ya, r - l, yb - ya);
  }
}
const ZONE = { 1: '#ffffff', 2: '#ffd23f', 3: '#57b02c' };
// The sign on the wall: the band drawn large, with the stars each part earns and how many drops off the line that is.
// It hangs right of the jug's turn, where the wall was bare (playtest: "top 380 px empty"), and never moves.
// On a short screen (a phone on its side) the world is small and the sign's text is not, so the stars ran into the
// numbers: there the sign keeps a readable size and hangs on the bare wall beside the world, under the banner.
let signBox = null; // where it hangs and the narrowest gap between a row's stars and its numbers, for the check
function drawSign(st) {
  const [three, two, one] = starLimits(st.L.band);
  const u = Math.max(k, Math.min(2.9, (W - 8 - X(57)) / 41)), w = 41 * u, h = 38 * u, grown = u > k;
  const x = grown ? Math.max(X(57), Math.min(X(100) + 8, W - 8 - w)) : X(57), y = grown ? Math.max(Y(16), Math.min(top + 168, Y(FLOOR) - h - 6)) : Y(16), f = Math.max(10, Math.min(15, 3.1 * u));
  g.save();
  g.translate(x + w / 2, y); g.rotate(calm ? 0 : -0.02); g.translate(-w / 2, 0);
  g.fillStyle = '#00000022'; g.fillRect(1.2 * u, 1.4 * u, w, h);
  g.fillStyle = '#fff6ea'; g.strokeStyle = '#3b2a3f'; g.lineWidth = Math.max(2, 0.6 * u); g.lineJoin = 'round';
  g.beginPath(); g.rect(0, 0, w, h); g.fill(); g.stroke();
  g.fillStyle = '#c8452f'; g.beginPath(); g.arc(w / 2, 0, 1.3 * u, 0, 7); g.fill(); g.stroke();
  // the magnified band: a strip from the low edge to the high edge, the line across its middle
  const sx = 3.5 * u, sw = 8 * u, sy = 5.5 * u, sh = h - 14.5 * u, mid = sy + sh / 2, per = sh / 2 / one;
  for (const [off, zone] of [[one, 1], [two, 2], [three, 3]]) { g.fillStyle = zone === 1 ? '#cfe3f1' : ZONE[zone]; g.fillRect(sx, mid - off * per, sw, 2 * off * per); }
  g.lineWidth = Math.max(1.5, 0.45 * u); g.strokeRect(sx, sy, sw, sh);
  g.lineWidth = Math.max(2, 0.8 * u); g.lineCap = 'round'; g.beginPath(); g.moveTo(sx - 1.5 * u, mid); g.lineTo(sx + sw + 1.5 * u, mid); g.stroke();
  // the key: stars, and drops off the line
  const span = (a, b) => a === b ? String(a) : `${a}–${b}`;
  const rows = [[3, span(0, three)]];
  if (two > three) rows.push([2, span(three + 1, two)]);
  if (one > two) rows.push([1, span(two + 1, one)]);
  g.font = `bold ${f}px system-ui`; g.textBaseline = 'middle'; g.textAlign = 'left';
  const kx = sx + sw + 3.5 * u, rowH = sh / 3;
  let gap = Infinity;
  rows.forEach(([zone, text], i) => {
    const ry = sy + rowH * (i + 0.5);
    g.fillStyle = zone === 1 ? '#cfe3f1' : ZONE[zone]; g.lineWidth = Math.max(1, 0.35 * u);
    g.fillRect(kx, ry - 1.5 * u, 3 * u, 3 * u); g.strokeRect(kx, ry - 1.5 * u, 3 * u, 3 * u);
    g.fillStyle = '#b97a00'; g.fillText('★'.repeat(zone), kx + 4.5 * u, ry);
    gap = Math.min(gap, w - 2.5 * u - g.measureText(text).width - (kx + 4.5 * u + g.measureText('★'.repeat(zone)).width));
    g.fillStyle = '#3b2a3f'; g.textAlign = 'right'; g.fillText(text, w - 2.5 * u, ry); g.textAlign = 'left';
  });
  g.font = `${Math.max(9, f - 2)}px system-ui`; g.textAlign = 'center'; g.fillStyle = '#3b2a3f';
  g.fillText(t('signCaption'), w / 2, h - 4.2 * u, w - 3 * u);
  g.restore();
  signBox = { gap, x, y, w, h, floor: Y(FLOOR), glassRight: Math.max(...st.glasses.map(gl => X(gl.x + gl.w))), rim: Math.min(...st.glasses.map(gl => Y(gl.top))) };
}
// The liquid in a glass: a body up to the counted level, its wave on top, a meniscus that climbs each wall, foam for soda.
function drawLiquidIn(st, gl, w, col, time) {
  if (gl.n <= 0 && !gl.foam) return;
  const { il, ir } = edges(gl), base = levelY(st, gl.n, gl), N = w ? w.h.length : 16;
  const men = st.L.liquid === 'honey' ? 0.5 : 1.2, reach = 2.4;
  const pts = [];
  const surfaceAt = (x, i) => {
    const dWall = Math.min(x - (gl.x - gl.w), gl.x + gl.w - x), m = dWall < reach ? men * (1 - dWall / reach) ** 2 : 0;
    return base + (w ? w.h[i] : 0) - m;
  };
  pts.push([gl.x - gl.w, surfaceAt(gl.x - gl.w, 0)]);
  for (let i = 0; i < N; i++) { const x = gl.x - gl.w + (i + 0.5) / N * 2 * gl.w; pts.push([x, surfaceAt(x, i)]); }
  pts.push([gl.x + gl.w, surfaceAt(gl.x + gl.w, N - 1)]);
  if (gl.n > 0) {
    const grad = g.createLinearGradient(0, Y(base), 0, Y(gl.bottom));
    grad.addColorStop(0, col[0]); grad.addColorStop(1, col[2]);
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(il, Y(gl.bottom));
    for (const [x, y] of pts) g.lineTo(X(x), Y(Math.min(gl.bottom, y)));
    g.lineTo(ir, Y(gl.bottom)); g.closePath(); g.fill();
    // light through the liquid: a soft column near the left wall, and for honey a glow low in the glass
    const topY = Y(base) + 1.5 * k, depth = Y(gl.bottom) - topY;
    if (depth > 7 * k) {
      g.fillStyle = '#ffffff24'; g.fillRect(il + 0.14 * (ir - il), topY, 0.1 * (ir - il), depth - 1 * k);
      g.fillStyle = '#ffffff14'; g.fillRect(il + 0.28 * (ir - il), topY, 0.04 * (ir - il), depth - 1 * k);
      if (st.L.liquid === 'honey') { const glow = g.createRadialGradient((il + ir) / 2, Y(gl.bottom), 0, (il + ir) / 2, Y(gl.bottom), (ir - il) * 0.7); glow.addColorStop(0, '#ffe08a55'); glow.addColorStop(1, '#ffe08a00'); g.fillStyle = glow; g.fillRect(il, topY, ir - il, depth); }
    }
    // a win runs a glint across the liquid once
    const since = st.over && st.won && st === s ? (performance.now() - overAt) / 650 : 2;
    if (since < 1 && !calm) {
      g.save(); g.beginPath(); g.rect(il, Y(base) - 2 * k, ir - il, Y(gl.bottom) - Y(base) + 2 * k); g.clip();
      const gx = il - 0.4 * (ir - il) + since * 1.8 * (ir - il), gw = 0.28 * (ir - il);
      g.fillStyle = `rgba(255,255,255,${0.5 * (1 - since)})`; g.beginPath(); g.moveTo(gx, Y(gl.bottom)); g.lineTo(gx + gw, Y(gl.bottom)); g.lineTo(gx + gw + 0.3 * (ir - il), Y(base) - 2 * k); g.lineTo(gx + 0.3 * (ir - il), Y(base) - 2 * k); g.fill();
      g.restore();
    }
    const thickTop = st.L.liquid === 'honey';
    g.strokeStyle = col[1]; g.lineWidth = Math.max(1.5, (thickTop ? 1.1 : 0.7) * k); g.lineJoin = 'round';
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(Math.min(gl.bottom, y))) : g.moveTo(X(x), Y(Math.min(gl.bottom, y)))); g.stroke();
    if (st.L.liquid === 'soda' && !calm) { // bubbles rising through the soda
      g.fillStyle = '#ffffff66';
      for (let i = 0; i < 9; i++) {
        const fx2 = (i * 0.618) % 1, rise = (time * (0.4 + fx2 * 0.5) + i * 0.37) % 1, y = gl.bottom - rise * (gl.bottom - base);
        g.beginPath(); g.arc(X(gl.x - gl.w + 1.5 + fx2 * (2 * gl.w - 3)), Y(y), 0.45 * k, 0, 7); g.fill();
      }
    }
  }
  if (gl.foam > 0.05) {
    const f = gl.foam;
    g.fillStyle = '#fff3dcee';
    g.beginPath(); g.moveTo(il, Y(base + 0.3));
    for (let i = 0; i <= 12; i++) { const x = gl.x - gl.w + i / 12 * 2 * gl.w, bump = (i % 2 ? 0.5 : 0) * Math.min(1, f / 3); g.lineTo(X(x), Y(base - f - bump)); }
    g.lineTo(ir, Y(base + 0.3)); g.closePath(); g.fill();
    g.fillStyle = '#ffffffcc';
    for (let i = 0; i < 10; i++) { const x = gl.x - gl.w + 1 + ((i * 0.381) % 1) * (2 * gl.w - 2), y = base - f * ((i * 0.618) % 1); g.beginPath(); g.arc(X(x), Y(y), 0.5 * k, 0, 7); g.fill(); }
  }
}
// Drops that are not part of a body of liquid (splashes, drops on the counter) go through the merging field.
function drawDrops(st, col) {
  if (paintedState !== st || paintedTime !== st.t) {
    loose.length = 0;
    for (const q of st.p) {
      if (q.air || q.st === 2) continue; // spilled drops are puddles (drawPuddles)
      let hidden = false;
      for (const gl of st.glasses) if (q.st === 1 && q.x > gl.x - gl.w && q.x < gl.x + gl.w && q.y > levelY(st, gl.n, gl) - 2.2) { hidden = true; break; }
      if (!hidden) loose.push(q);
    }
    liquid.draw(loose, col[0], col[1]);
    paintedState = st; paintedTime = st.t;
  }
  const { canvas, x0, y0, scale, bounds: { x, y, w, h } } = liquid;
  if (loose.length && w && h) g.drawImage(canvas, x, y, w, h, X(x0 + x / scale), Y(y0 + y / scale), w * k / scale, h * k / scale);
}
// Spilled drops lie flat on the counter: a puddle each, joining where they touch, with one glint.
function drawPuddles(st, col) {
  let any = false;
  g.fillStyle = col[2]; g.beginPath();
  for (const q of st.p) if (q.st === 2 && q.x > -8 && q.x < 108) { any = true; g.moveTo(X(q.x) + 2.5 * R * k, Y(FLOOR) + 0.2 * k); g.ellipse(X(q.x), Y(FLOOR) + 0.2 * k, 2.5 * R * k, 0.75 * R * k, 0, 0, 7); }
  if (!any) return;
  g.fill();
  g.fillStyle = col[0]; g.beginPath();
  for (const q of st.p) if (q.st === 2 && q.x > -8 && q.x < 108) { g.moveTo(X(q.x) + 2.2 * R * k, Y(FLOOR)); g.ellipse(X(q.x), Y(FLOOR) - 0.1 * k, 2.2 * R * k, 0.6 * R * k, 0, 0, 7); }
  g.fill();
  g.fillStyle = '#ffffff66'; g.beginPath();
  for (const q of st.p) if (q.st === 2 && q.x > -8 && q.x < 108) { g.moveTo(X(q.x - 0.4) + 0.8 * R * k, Y(FLOOR) - 0.25 * k); g.ellipse(X(q.x - 0.5), Y(FLOOR) - 0.25 * k, 0.8 * R * k, 0.14 * R * k, 0, 0, 7); }
  g.fill();
}
// The stream (2026-12-22): one smooth ribbon from the spout through every drop still falling. Drops that left the spout
// close together are one run (a slow honey pour stays one thread); a run is a curve through its drops, wide at the lip
// and thinner as it falls, with a highlight down one side. A run that reaches the liquid in the glass joins it; honey
// coils there (a thick thread buckles where it lands). A run's free lower end is a hanging bead. All of it is drawing:
// every point is a real drop of the rules or the spout, and nothing here is counted.
const run = [], path = [];
function drawStream(st, col, time) {
  const honey = st.L.liquid === 'honey', share = Math.min(1, st.flow / (st.liq.flow * st.L.pace)), thick = honey ? 1.4 : 1;
  const join = st.flow > 0 ? Math.min(honey ? 1.4 : 0.6, Math.max(0.3, 2.2 / st.flow)) : 0.3;
  const pouring = st.flow > 0.3 && st.inJug > 0, gl = st.glass, surf = levelY(st, gl.n, gl);
  let prevE = pouring ? st.t : null;
  // the newest drop that has already joined the liquid in the glass: a run whose lowest drop left the spout soon after
  // it is still one stream with it, so the ribbon runs on down to the surface
  let landedE = -1;
  for (const q of st.p) if (!q.air && q.st === 1 && q.e > landedE && q.x > gl.x - gl.w && q.x < gl.x + gl.w && q.y > gl.top) landedE = q.e;
  run.length = 0;
  if (pouring) run.push({ x: SPOUT.x + 0.8, y: SPOUT.y + 0.6, w: 2 * R * k * thick * (0.36 + 0.5 * share) });
  const flush = () => {
    if (!run.length) return;
    // the lowest drop of the run, when it is about to land in the glass, is joined to the surface
    const end = run[run.length - 1];
    const inside = end.x > gl.x - gl.w + 0.5 && end.x < gl.x + gl.w - 0.5 && end.y < surf + 1 && end.e !== undefined;
    const lands = gl.n > 0 && inside && run.length > 1 && (end.y > surf - 9 || (landedE >= 0 && end.e - landedE < join && end.y > gl.top - (st.L.sway ? 0 : 30))); // a moving glass may leave a drop that is still above its rim
    if (lands) { // straight on along the drop's own fall, kept inside the glass
      const slope = end.vy > 0.01 ? end.vx / end.vy : 0, x = Math.max(gl.x - gl.w + 1, Math.min(gl.x + gl.w - 1, end.x + slope * (surf - end.y)));
      run.push({ x, y: surf + 0.6, w: end.w * (honey ? 1.2 : 1.05) });
    }
    if (honey && lands && !calm) for (const q of run) { const d = surf - q.y; if (d < 7) q.x += (1 - Math.max(0, d) / 7) ** 2 * 1.15 * Math.sin(time * 13 + q.y * 0.9); } // the coil
    ribbon(col, lands);
    run.length = 0;
  };
  for (let i = st.p.length - 1; i >= 0; i--) {
    const q = st.p[i]; if (!q.air) continue;
    const fall = Math.max(0, Math.min(1, (q.y - SPOUT.y) / 70)), width = Math.max(2.5, 2 * R * k * thick * (0.3 + 0.5 * share) * (1 - (honey ? 0.42 : 0.3) * fall));
    if (prevE !== null && prevE - q.e >= join) flush();
    run.push({ x: q.x, y: q.y, w: width, e: q.e, vx: q.x - q.px, vy: q.y - q.py }); prevE = q.e;
  }
  flush();
  // a honey thread lets go of the lip: what is left there draws back into the spout (it never falls, so it is no drop)
  if (lip > 0 && honey && !pouring) {
    const x = X(SPOUT.x + 0.8), y = Y(SPOUT.y + 0.4), len = 3.2 * k * lip * lip;
    g.fillStyle = col[0]; g.beginPath(); g.moveTo(x - 0.7 * k * lip, y); g.quadraticCurveTo(x - 0.5 * k * lip, y + len, x, y + len + 0.5 * k * lip); g.quadraticCurveTo(x + 0.5 * k * lip, y + len, x + 0.7 * k * lip, y); g.fill();
  }
}
// Draws `run` (points in world units with a width in pixels) as a filled ribbon through a Catmull-Rom curve.
function ribbon(col, joined) {
  const n = run.length;
  if (n === 1) { // one drop alone: a teardrop along its fall
    const q = run[0], r = Math.max(q.w / 2, R * k * 0.6);
    g.fillStyle = col[0]; g.beginPath(); g.moveTo(X(q.x), Y(q.y) - 2.1 * r); g.quadraticCurveTo(X(q.x) + 1.25 * r, Y(q.y) + 0.2 * r, X(q.x), Y(q.y) + r); g.quadraticCurveTo(X(q.x) - 1.25 * r, Y(q.y) + 0.2 * r, X(q.x), Y(q.y) - 2.1 * r); g.fill();
    g.fillStyle = col[1]; g.beginPath(); g.arc(X(q.x) - 0.3 * r, Y(q.y) - 0.1 * r, 0.25 * r, 0, 7); g.fill();
    return;
  }
  path.length = 0;
  for (let i = 0; i < n - 1; i++) {
    const a = run[Math.max(0, i - 1)], b = run[i], c = run[i + 1], d = run[Math.min(n - 1, i + 2)];
    for (let j = 0; j < 4; j++) {
      const u = j / 4, u2 = u * u, u3 = u2 * u;
      path.push(0.5 * (2 * b.x + (c.x - a.x) * u + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * u2 + (3 * b.x - a.x - 3 * c.x + d.x) * u3),
        0.5 * (2 * b.y + (c.y - a.y) * u + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * u2 + (3 * b.y - a.y - 3 * c.y + d.y) * u3), b.w + (c.w - b.w) * u);
    }
  }
  const z = run[n - 1]; path.push(z.x, z.y, z.w);
  const m = path.length / 3, px = i => X(path[i * 3]), py = i => Y(path[i * 3 + 1]);
  const side = (i, sign, part = 0.5) => {
    const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1), dx = px(b) - px(a), dy = py(b) - py(a), len = Math.hypot(dx, dy) || 1;
    return [px(i) - dy / len * path[i * 3 + 2] * part * sign, py(i) + dx / len * path[i * 3 + 2] * part * sign];
  };
  g.fillStyle = col[0]; g.beginPath();
  for (let i = 0; i < m; i++) { const [x, y] = side(i, 1); i ? g.lineTo(x, y) : g.moveTo(x, y); }
  for (let i = m - 1; i >= 0; i--) { const [x, y] = side(i, -1); g.lineTo(x, y); }
  g.closePath(); g.fill();
  g.beginPath(); g.arc(px(0), py(0), path[2] / 2, 0, 7); g.fill();
  // the free end hangs as a bead a little wider than the thread; a joined end just meets the surface
  const endW = path[(m - 1) * 3 + 2];
  g.beginPath(); g.arc(px(m - 1), py(m - 1), endW * (joined ? 0.5 : 0.72), 0, 7); g.fill();
  g.strokeStyle = col[1]; g.globalAlpha = 0.75; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = Math.max(1, path[2] * 0.2);
  g.beginPath();
  for (let i = 0; i < m; i++) { const [x, y] = side(i, -1, 0.2); i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke(); g.globalAlpha = 1;
}
function drawGlassFront(st, gl, time) {
  const { l, r, tp, bt } = edges(gl);
  const [lo, hi] = band(st), ym = Y(levelY(st, st.L.target, gl));
  // A forecast can miss by several drops. Only a settled three-star pour turns the target green.
  const perfect = st.over ? st.stars === 3 : !byEar && st.calm > 0 && starsFor(st) === 3;
  // By ear the glass is a mug: nothing inside shows until the verdict, when it clears (0.7 s) to show the pour.
  if (byEar && !earWait && s && st === s) {
    const a = st.over ? Math.max(0, 1 - (performance.now() - overAt) / 700) : 1;
    if (a > 0) {
      g.globalAlpha = a; g.fillStyle = '#efe3cf'; g.fillRect(l, tp, r - l, bt - tp);
      g.fillStyle = '#ffffff88'; g.fillRect(l + 0.14 * (r - l), tp + 2 * k, 0.1 * (r - l), bt - tp - 5 * k);
      g.fillStyle = '#3b2a3f'; g.font = `bold ${Math.round(7 * k)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', (l + r) / 2, tp + (bt - tp) * 0.3);
      g.globalAlpha = 1;
    }
  }
  const near = Math.max(0, 1 - Math.abs(gl.n - st.L.target) / (st.L.band * 1.5));
  if (s && mode === 'play' && forecastOn()) drawForecast(st, gl, lo, hi);
  g.strokeStyle = perfect ? '#3e8f1c' : '#3b2a3f'; g.lineWidth = Math.max(3, 1.1 * k) * (1 + 0.4 * near); g.lineCap = 'round';
  g.beginPath(); g.moveTo(l - 3 * k, ym); g.lineTo(r + 3 * k, ym); g.stroke();
  const bob = calm ? 0 : Math.sin(time * 5) * 0.8 * k;
  g.fillStyle = g.strokeStyle;
  // arrows only on the glass being filled
  if (gl === st.glass) for (const [x, dir] of [[l - 4 * k, 1], [r + 4 * k, -1]]) { g.beginPath(); g.moveTo(x - dir * bob, ym); g.lineTo(x - dir * (3.5 * k + bob), ym - 2.4 * k); g.lineTo(x - dir * (3.5 * k + bob), ym + 2.4 * k); g.fill(); }
  if (lineFlash > 0) { g.fillStyle = `rgba(255,255,255,${lineFlash * 0.5})`; g.fillRect(l, ym - 3 * k, r - l, 6 * k); }
  // ticks on both walls where the stars change: long at the band's edges (one star), short at two stars
  const [, two, one] = starLimits(st.L.band);
  g.strokeStyle = '#3b2a3f'; g.lineCap = 'butt';
  for (const [off, len] of [[one, 3.2], [two, 1.8]]) for (const sign of [1, -1]) {
    const yt = Y(levelY(st, st.L.target + sign * off, gl));
    g.lineWidth = Math.max(1.5, 0.45 * k);
    g.beginPath(); g.moveTo(l - len * k, yt); g.lineTo(l, yt); g.moveTo(r, yt); g.lineTo(r + len * k, yt); g.stroke();
  }
  // Standing still in the band ends the pour after a second (sim.js judge): a bar along the rim fills while it counts,
  // so the end is not a surprise. On the first of two glasses the same wait sends the belt.
  if (s && mode === 'play' && !byEar && !st.over && st.poured && st.calm > 0 && gl === st.glass && gl.n >= lo && gl.n <= hi) {
    const wait = st.glasses.length > 1 && gl !== st.glasses.at(-1) ? 0.8 : 1, share = Math.min(1, st.calm / wait);
    g.fillStyle = '#3b2a3f33'; g.fillRect(l, tp - 3.4 * k, r - l, 1.6 * k);
    g.fillStyle = '#3b2a3f'; g.fillRect(l, tp - 3.4 * k, (r - l) * share, 1.6 * k);
  }
  g.strokeStyle = '#3b2a3f'; g.lineWidth = Math.max(2.5, 1.1 * k); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(l, tp); g.lineTo(l, bt); g.lineTo(r, bt); g.lineTo(r, tp); g.stroke();
  g.strokeStyle = '#ffffffb0'; g.lineWidth = Math.max(1.5, 0.7 * k);
  g.beginPath(); g.moveTo(l + 2 * k, tp + 4 * k); g.lineTo(l + 2 * k, bt - 6 * k); g.stroke();
}
// Where the glass is heading: a dashed line over the liquid, blue while it would settle in the band, red once it
// would settle over it. Hidden when nothing more is coming.
function drawForecast(st, gl, lo, hi) {
  const f = forecast(st, gl);
  if (f < gl.n + 0.6) return;
  const { il, ir } = edges(gl), y = Y(Math.max(gl.top + 1, levelY(st, f, gl))), y0 = Y(levelY(st, gl.n, gl));
  const c = f > hi + 0.5 ? '#c8452f' : f >= lo ? '#2472a8' : '#3b2a3f';
  g.fillStyle = c + '22'; g.fillRect(il, y, ir - il, Math.max(0, y0 - y));
  g.strokeStyle = c; g.globalAlpha = 0.85; g.lineWidth = Math.max(2, 0.7 * k); g.setLineDash([2.2 * k, 1.6 * k]);
  g.beginPath(); g.moveTo(il, y); g.lineTo(ir, y); g.stroke();
  g.setLineDash([]); g.globalAlpha = 1;
}
function drawJug(st, col) {
  const a = jugAngle(st), p = toWorld(st, JUG.w, 0, a);
  // what is left in the jug, level whatever the tilt
  if (st.inJug > 0) {
    const ys = jugSurface(st, a, true), corners = [[-JUG.w, 0], [JUG.w, 0], [JUG.w, JUG.d], [-JUG.w, JUG.d]].map(([x, y]) => toWorld(st, x, y, a));
    const poly = [];
    for (let i = 0; i < 4; i++) {
      const u = corners[i], v = corners[(i + 1) % 4], uin = u.y >= ys, vin = v.y >= ys;
      if (uin) poly.push(u);
      if (uin !== vin) { const f = (ys - u.y) / (v.y - u.y); poly.push({ x: u.x + (v.x - u.x) * f, y: ys }); }
    }
    if (poly.length > 2) {
      g.fillStyle = col[0]; g.beginPath(); poly.forEach((q, i) => i ? g.lineTo(X(q.x), Y(q.y)) : g.moveTo(X(q.x), Y(q.y))); g.closePath(); g.fill();
      const flat = poly.filter(q => Math.abs(q.y - ys) < 1e-6);
      if (flat.length === 2) { g.strokeStyle = col[1]; g.lineWidth = Math.max(1.5, 0.6 * k); g.beginPath(); g.moveTo(X(flat[0].x), Y(ys)); g.lineTo(X(flat[1].x), Y(ys)); g.stroke(); }
    }
  }
  g.save(); g.translate(X(p.x), Y(p.y)); g.rotate(a); g.scale(k, k);
  const w = JUG.w, d = JUG.d, th = 1.4;
  g.lineWidth = 2.6; g.strokeStyle = '#3b2a3f'; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-2 * w - th, 6); g.bezierCurveTo(-2 * w - 12, 6, -2 * w - 12, d - 10, -2 * w - th, d - 8); g.stroke();
  g.lineWidth = 1.4; g.strokeStyle = '#2aa59a';
  g.beginPath(); g.moveTo(-2 * w - th, 6); g.bezierCurveTo(-2 * w - 12, 6, -2 * w - 12, d - 10, -2 * w - th, d - 8); g.stroke();
  g.fillStyle = '#ffffff40'; g.strokeStyle = '#3b2a3f'; g.lineWidth = 1.2; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-2 * w - th, -0.5); g.lineTo(-2 * w - th, d + th); g.lineTo(th, d + th); g.lineTo(th, 0); g.lineTo(2.8, -2.2); g.lineTo(0, -0.6); g.lineTo(0, d); g.lineTo(-2 * w, d); g.lineTo(-2 * w, -0.5); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#2aa59a'; g.fillRect(-2 * w - th, -1.6, 2 * w + th + 0.2, 2.4);
  g.strokeRect(-2 * w - th, -1.6, 2 * w + th + 0.2, 2.4);
  g.strokeStyle = '#ffffffb0'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-2 * w + 2, 4); g.lineTo(-2 * w + 2, d - 4); g.stroke();
  g.restore();
}
const spillsLeft = st => Math.max(0, st.L.spill - st.spilled);
// The pour ends on the spill after the allowance (sim.js: spilled > L.spill), so at none left the row says what the
// next one does instead of "0" (2026-12-22 playtest: "fails on the drop after 0 left"; the rule is unchanged).
function spillLabel() { const n = spillsLeft(s); $('spills').textContent = n > 0 ? t('spillsLeft', { n }) : t('spillsLast'); $('spills').classList.toggle('low', n <= 3); spillClear = -1; }
function hud(st) {
  const y = top + 26, gap = 22, x0 = W / 2 - (LEVELS - 1) * gap / 2;
  const first = st.L.n > LEVELS ? LEVELS : 0, at = st.L.n - first - 1; // the dots of the shelf being played
  for (let i = 0; i < LEVELS; i++) {
    g.beginPath(); g.arc(x0 + i * gap, y, i === at ? 8 : 5, 0, 7);
    g.fillStyle = i < at || starsOf(first + i + 1) ? (first ? '#e39a12' : '#ff8a3d') : i === at ? '#fff6ea' : '#e6d0b5'; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#3b2a3f'; g.stroke();
  }
  // A draining clock ring and seconds: the deadline, without words.
  const remaining = Math.max(0, st.L.time - st.t), cx = W / 2, cyClock = top + 74;
  g.lineWidth = 4; g.strokeStyle = '#e6d0b5';
  g.beginPath(); g.arc(cx, cyClock, 20, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = remaining <= 5 ? '#c43745' : '#3b2a3f';
  g.beginPath(); g.arc(cx, cyClock, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remaining / st.L.time); g.stroke();
  g.fillStyle = '#3b2a3f'; g.font = 'bold 17px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(Math.ceil(remaining)), cx, cyClock);
  // spill allowance: drops left before a splash ends it, along the counter
  const left = spillsLeft(st), cy = spillRow.y;
  if (spillClear < 0) { const box = $('spills').getBoundingClientRect(); if (box.width) spillClear = box.right + 6; } // measured again after a new wording or a resize
  const n = st.L.spill, gap2 = Math.min(16, spillRow.width / n), sx = spillRow.center - (n - 1) * gap2 / 2;
  for (const [from, to, color] of [[0, left, '#fff6ea'], [left, n, '#7a4a2a']]) {
    if (from === to) continue;
    g.fillStyle = color;
    g.beginPath();
    for (let i = from; i < to; i++) {
      const x = sx + i * gap2;
      if (x - 5 < spillClear) continue; // the longer last-spill wording lies over the first marks
      g.moveTo(x, cy - 7);
      g.quadraticCurveTo(x + 5, cy, x, cy + 4);
      g.quadraticCurveTo(x - 5, cy, x, cy - 7);
    }
    g.fill();
  }
}

// ---------- cards
function levelsCard() {
  if (owed.some(n => n > 0)) storeShelf(); // a result that could not be saved is tried again
  dailyLabel();
  const u = unlocked(), box = $('levels'); box.innerHTML = '';
  if (shelfShown === null) shelfShown = lvl > LEVELS ? 1 : 0;
  const from = shelfShown * LEVELS;
  for (let i = from + 1; i <= from + LEVELS; i++) {
    const b = document.createElement('button'); b.className = 'small' + (i === lvl ? ' cur' : '');
    b.innerHTML = `${i}<small>${'★'.repeat(starsOf(i))}</small>`; b.disabled = i > u;
    b.setAttribute('aria-label', t('levelStars', { n: i, s: starsOf(i) })); b.setAttribute('aria-pressed', String(i === lvl));
    b.addEventListener('click', () => {
      lvl = i;
      if (options.get('levelTap') === 'playLevel') return playLevel();
      levelsCard(); tone(500 + i * 40, 0.06, 0.06);
    });
    box.appendChild(b);
  }
  // The ninth cell turns the shelf: eight more levels behind it, opened by a star on level 8 (shown locked before that).
  const flip = document.createElement('button'); flip.className = 'small flip'; flip.id = 'shelf';
  flip.innerHTML = shelfShown ? `‹<small>1–${LEVELS}</small>` : `›<small>${LEVELS + 1}–${ALL}</small>`;
  flip.disabled = u <= LEVELS; flip.setAttribute('aria-label', t(flip.disabled ? 'shelfLocked' : shelfShown ? 'shelfFirst' : 'shelfSecond'));
  flip.addEventListener('click', () => { shelfShown = shelfShown ? 0 : 1; levelsCard(); $('shelf').focus(); tone(shelfShown ? 620 : 480, 0.07, 0.06); });
  box.appendChild(flip);
}
let shelfShown = null;
function soundLabel() { for (const id of ['sound1', 'sound2']) $(id).textContent = save.sound ? t('soundOn') : t('soundOff'); }
for (const id of ['sound1', 'sound2']) $(id).addEventListener('click', () => { save.sound = !save.sound; store({ sound: true }); soundLabel(); if (save.sound) { snd.unlock(); tone(660, 0.1, 0.07); } });
function playLevel() { snd.unlock(); askSensor(); start(lvl); }
$('play').addEventListener('click', playLevel);
const playDaily = () => { snd.unlock(); askSensor(); const d = dailyPour(); start(d.level, d); };
$('daily').addEventListener('click', playDaily);
$('toDaily').addEventListener('click', playDaily);
$('pause').addEventListener('click', pause);
$('resume').addEventListener('click', resume);
$('quit').addEventListener('click', () => { runEnd('quit'); paused = false; snd.release(); mode = 'menu'; s = null; shelfShown = null; levelsCard(); show('menu'); });
$('next').addEventListener('click', () => start(Math.min(ALL, lvl + 1)));
$('retry').addEventListener('click', again);
// A tap on a lost pour's card, or on the dimmed screen around it, pours again (2026-12-14 playtest:
// a tap on the card itself did nothing). The card's own buttons, links and switches keep their jobs.
$('end').addEventListener('click', e => { if (!e.target.closest('button, a, input, label, select, summary') && s && !s.won) again(); });
$('toMenu').addEventListener('click', () => { mode = 'menu'; s = null; shelfShown = null; levelsCard(); show('menu'); });
// The same recording switch is available before Play and during a pause.
rec.notice($('menu').firstElementChild);
rec.toggle($('menu').firstElementChild);
rec.toggle($('paused').firstElementChild);
levelsCard(); soundLabel();
// Refresh a menu left open across UTC midnight; an in-progress run keeps its date.
setInterval(() => { if (mode === 'menu') dailyLabel(); }, 60000);
// Another tab finished a try: the open card or menu shows the record as it is now, not as it was when drawn.
const refreshFirst = () => { if (mode === 'menu') dailyLabel(); else if (mode === 'end' && daily && s) { $('endLine').textContent = endLineText(); endFirstRow(); } };
// The bonus shelf's stars from another tab are merged (and anything owed is tried again) before the menu is drawn.
// The buttons are drawn again only when a star changed, and the focused one keeps its focus.
const refreshShelf = () => {
  const before = shelf.stars.join(), at = [...$('levels').children].indexOf(document.activeElement);
  storeShelf();
  if (mode !== 'menu' || shelf.stars.join() === before) return;
  levelsCard(); $('levels').children[at]?.focus();
};
addEventListener('storage', e => {
  if (e.key === null || e.key === MORE_KEY) refreshShelf();
  if (e.key === null || e.key === FIRST_KEY || e.key === DAILY_KEY || e.key === STREAK_KEY) refreshFirst();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshShelf(); refreshFirst(); } });

// The lesson is a press that slides and holds (kit 'tip'): its slide asks for 1.9 rad from where it pressed, so the jug pours
// about ten drops and stops when the hand lifts (the old 'drag' swing asked for under 0.95 rad, where nothing runs; F7). It
// retires only when the player's own input lets a drop go, not on a tap or a mouse hover (F8).
const hintReach = Math.round(0.4 * Math.max(120, Math.min(W, 520) * 0.55));
const help = hint(cv, { kind: 'tip', label: t('hintTip'), reach: hintReach, manual: true, key: 'wild-pour:hint', when: () => mode === 'play' && !paused && !!s && !s.over && !finger && !keyDown, played: poured, bottom: () => Math.max(120, H - Y(100)) }); // in the gap between the jug and the glass, clear of the line; `played` asks for a star, not a try: a try is counted at the start, before anything is poured

// ---------- for the phone check
window.pourState = (details = true) => {
  const view = {
    screen: mode === 'play' && paused ? 'paused' : mode, level: lvl, playing: mode === 'play' && !paused, paused,
    over: !!s?.over, won: !!s?.won, why: s?.why ?? '', stars: s?.stars ?? 0, inGlass: s?.inGlass ?? 0, spilled: s?.spilled ?? 0, more: shelf.stars.slice(), owed: owed.slice(), byEar, mug: byEar && !earWait, bells, audio: snd.ctx?.state ?? 'none', idea2: s?.L.idea,
    inJug: s?.inJug ?? 0, flying: s?.flying ?? 0, angle: s?.angle ?? 0, t: s?.t ?? 0, target: s?.L.target ?? 0, saved: save.stars.slice(),
    sensor: sensor !== null, tilting: useSensor, sign: signBox, seed: s?.seed, liquid: s?.L.liquid, idea: s?.L.idea, flow: s?.flow ?? 0, glasses: s ? s.glasses.map(gl => gl.n) : [],
    foam: s ? Math.max(...s.glasses.map(gl => gl.foam)) : 0, band: s?.L.band ?? 0, v: 'a', forecast: s && forecastOn() ? forecast(s) : null,
    remaining: s ? Math.max(0, s.L.time - s.t) : 30, overAt, endShownAt,
    jugClearance: Y(SPOUT.y - REACH) - (top + 96),
    jug: s ? { x: X(s.pivot.x), y: Y(s.pivot.y) } : null, W, H, glass: s ? { x: s.glass.x, w: s.glass.w } : null,
  };
  // The synthetic thumb reads this each frame. Layout and storage reads are only for assertions.
  if (details) {
    const buttons = [...document.querySelectorAll('button')].filter(button => button.offsetParent !== null);
    view.minTouchPx = Math.min(...buttons.map(button => {
      const { width, height } = button.getBoundingClientRect();
      return Math.min(width, height);
    }));
    view.daily = daily ? { ...daily, best: validBest(readJson(DAILY_KEY), daily.day) } : null;
  }
  return view;
};
window.pourPerf = () => ({ intervals: frameSamples.slice(), work: workSamples.slice() });
// A daily link starts the daily at once only for a player who has poured here. A first visit stays on the menu with the
// daily chosen, the switch beside the notice, and the Daily button as its Start (lab-7rr, as Seed Sling since PR 703).
if (query.get('daily') === '1') {
  if (save.tries > 0) $('daily').click();
  else $('daily').focus({ preventScroll: true });
}
