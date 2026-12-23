import { LEVELS, SHAPES, createPlate, tick, impression, setHandle, dailySpec, freeSpec, runSpec, RUN_SECONDS, retuned } from './sim.js';
import { drawPlate, picture, thumb } from './art.js';
import { follow } from '../../kit/feel.js';
import { t, lang, setLang, apply, langs } from './words.js';
import { sound } from '../../kit/audio.js';
import { hint } from '../../kit/hint.js';
import { isPauseKey, onLeave, slowPace } from '../../kit/pause.js';
import { arrow, keyLine } from '../../kit/keys.js';
import { readJson, writeJson } from '../../kit/save.js';
import { screens } from '../../kit/screens.js';
import { settings as choices } from '../../kit/settings.js';
import { playZoom } from '../../kit/zoom.js';
import { lab } from '../../kit/lab.js';
import { home } from '../../kit/home.js';
import { shareImage } from '../../kit/share.js';
import { feedback } from '../../kit/fx.js';
import { askedDay } from '../../kit/seed.js';
import { realDay, streakRead, streakAfter, streakAlive, dailyAfter } from './streak.js';

playZoom({ surface: '#plate, #tuner' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const byId = id => document.getElementById(id);
const work = byId('work');
const tuner = byId('tuner');
const plate = byId('plate');
const handleButtons = document.querySelectorAll('#handle-tools button');
const ctx = plate.getContext('2d');
const instruction = document.querySelector('.instruction');
// Saves: the first version's key and format are kept as they were; new state has new keys.
const key = 'night-saltplate:save';
const DAILY_KEY = 'night-saltplate:daily';
const FREE_KEY = 'night-saltplate:free';
const RUN_KEY = 'night-saltplate:run'; // { v: 1, best, runs }: the print run's best count of prints, and runs finished
const STREAK_KEY = 'night-saltplate:streak'; // { v: 1, last, run, best, days }: days in a row with the daily figure printed
const whole = value => Number.isInteger(value) && value > 0 ? value : 0;
const prefs = readJson(key, {});
const clearCount = value => Number.isInteger(value) && value >= 0 && value <= LEVELS.length ? value : 0;
let cleared = clearCount(prefs.cleared);
const query = new URLSearchParams(location.search);
const queryLook = query.get('look');
let look = (queryLook ?? prefs.look) === 'oxide' ? 'oxide' : 'blue';
let audible = prefs.sound !== false;
// The day is read again each time the daily figure is opened: a page left open past 00:00 UTC gets the new day's figure
// (it used to keep the day it was loaded on until a reload). A figure being tuned keeps the day it was started on.
// ?date= is taken only when it is a real day (2026-13-01 has the right shape and threw later).
const dayNow = () => { const asked = query.get('date'); return realDay(asked) ? asked : askedDay(null); };
let today = dayNow();
const clockDay = () => askedDay(null); // the real UTC day: what a streak is measured against, whatever ?date= asks for
// Reduced motion: the salt is on the plate at once, and a print glows without the hop, the sweep of light or the pulses.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const shapes = Object.keys(SHAPES);
let freeShape = shapes.includes(readJson(FREE_KEY, {}).shape) ? readJson(FREE_KEY, {}).shape : 'square';
const freeSpecs = Object.fromEntries(shapes.map(shape => [shape, freeSpec(shape)]));
let daily = null;
let mode = 'plates';
let run = null; // the print run: { seed, index, prints, banked (frames of the figures already printed), nextAt, over }
let state, drive, active, screen, lastTime, debt = 0, needsPaint = true;
let introStart = 0, litStart = -1, lockRung = -10, pictures = 0;
const pitch = (value = drive) => Math.round(110 + 330 * value);
// What a screen reader hears from the slider: the pitch in Hz, 110 to 440. Its own value stays 0 to 1000 (the rail's steps);
// aria-valuetext alone still left Chromium's accessibility tree saying 0 to 1000 with the raw step as its text (2026-12-22).
function speakPitch() {
  const el = document.getElementById('tuner');
  el.setAttribute('aria-valuemin', '110');
  el.setAttribute('aria-valuemax', '440');
  el.setAttribute('aria-valuenow', String(pitch()));
  el.setAttribute('aria-valuetext', pitch() + ' Hz');
}

// ---------- sound ----------
// The tuned tone is a bowed voice (a fundamental and a few harmonics through a soft low-pass), so a
// phone speaker that cannot play 110 Hz still gives its pitch. A second voice holds the drone.
let voice, drone, master, hiss;
let sing = 0, motion = 0, voiceTick = 0, hissAsked = 0; // hissAsked: the level last asked of the hiss (checks read it)
function makeVoice(ac, wave, out) {
  const osc = ac.createOscillator();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  const lfo = ac.createOscillator();
  const depth = ac.createGain();
  osc.setPeriodicWave(wave);
  filter.type = 'lowpass';
  filter.Q.value = 0.6;
  gain.gain.value = 0;
  lfo.frequency.value = 5.1;
  depth.gain.value = 0;
  lfo.connect(depth).connect(osc.frequency);
  osc.connect(filter).connect(gain).connect(out);
  osc.start();
  lfo.start();
  return { osc, filter, gain, depth };
}
const audio = sound({ on: () => audible, setup(ac) {
  const harmonics = [0, 1, 0.5, 0.34, 0.22, 0.13, 0.08, 0.05, 0.03];
  const wave = ac.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics));
  master = ac.createGain();
  master.gain.value = 0.9;
  master.connect(ac.destination);
  voice = makeVoice(ac, wave, master);
  drone = makeVoice(ac, wave, master);
  // The salt itself: a hiss that follows how fast the grains are moving, so a figure forming is heard to settle.
  const buffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0, n = 1; i < data.length; i++) { n = (n * 16807) % 2147483647; data[i] = n / 1073741823.5 - 1; }
  const grit = ac.createBufferSource(), band = ac.createBiquadFilter();
  grit.buffer = buffer; grit.loop = true;
  band.type = 'bandpass'; band.frequency.value = 5200; band.Q.value = 0.7;
  hiss = ac.createGain();
  hiss.gain.value = 0;
  grit.connect(band).connect(hiss).connect(master);
  grit.start();
} });
function setVoice(v, hz, level) {
  const now = audio.ctx.currentTime;
  v.osc.frequency.setTargetAtTime(hz, now, 0.045);
  v.filter.frequency.setTargetAtTime(Math.min(4200, hz * (v === voice ? 7 + 4 * sing : 7)), now, 0.05);
  v.depth.gain.setTargetAtTime(hz * 0.004, now, 0.2);
  v.gain.gain.setTargetAtTime(level, now, level ? 0.06 : 0.04);
}
function ring() {
  if (!audio.ctx || !voice) return;
  const on = active && audible && screen === 'play';
  // The voice opens and swells a little as the figure forms (`sing` follows the Impression meter): the plate is heard to answer.
  // With no meter (the instrument) it is the voice it always was: 0.05, filter at seven times the pitch.
  setVoice(voice, pitch(), on ? 0.05 + 0.025 * sing : 0);
  const spec = state.spec;
  setVoice(drone, 110 + 330 * (spec.droneDrive ?? 0), on && spec.drone !== undefined ? 0.03 : 0);
  hissAsked = on ? Math.max(0, Math.min(0.05, (motion - 0.0006) * 9)) : 0;
  hiss.gain.setTargetAtTime(hissAsked, audio.ctx.currentTime, 0.07);
}
// How far the grains moved this frame (a sample of them, mean per grain, in plate widths). Read only: the sim is not touched.
const before = new Float32Array(2 * 128);
function saltMotion(fresh = false) {
  const grains = state.grains;
  let sum = 0, count = 0;
  for (let i = 0, k = 0; i < grains.length && k < before.length; i += 6, k += 2) {
    const grain = grains[i];
    if (!grain.gone && !fresh) { sum += Math.abs(grain.x - before[k]) + Math.abs(grain.y - before[k + 1]); count++; }
    before[k] = grain.x; before[k + 1] = grain.y;
  }
  return count ? sum / count : 0;
}
// The plate's own ring: inharmonic partials, as a struck plate has, when a figure locks in.
function plateRing(hz) {
  const partials = [[1, 0.05, 1.8], [1.594, 0.03, 1.4], [2.136, 0.022, 1.1], [2.653, 0.016, 0.9], [3.156, 0.01, 0.7]];
  for (const [ratio, vol, dur] of partials) audio.tone(hz * ratio, dur, vol);
}
// A major chord on the plate's pitch for the print, and the hiss of salt hopping.
function printChord(hz) {
  const base = hz < 180 ? hz * 2 : hz;
  [1, 1.25, 1.5, 2].forEach((ratio, i) => setTimeout(() => audio.tone(base * ratio, 1.5 - i * 0.15, 0.045, 'triangle'), i * 70));
  setTimeout(() => audio.noise(0.35, 0.05, 6500), 60);
}

// ---------- save ----------
// Only the field that was chosen is written: a print, or the other button, keeps what another tab chose meanwhile. A
// first save takes this tab's values.
function save(chosen = {}) {
  const kept = readJson(key, {});
  cleared = Math.max(cleared, clearCount(kept.cleared));
  writeJson(key, { v: 1, cleared, look: chosen.look ?? (['blue', 'oxide'].includes(kept.look) ? kept.look : look),
    sound: chosen.sound ?? (typeof kept.sound === 'boolean' ? kept.sound : audible) });
}
// What is stored for the day of the figure on the plate.
function dailyRecord() {
  const saved = readJson(DAILY_KEY, {}), same = saved.day === today;
  return { best: same && Number.isFinite(saved.best) ? saved.best : null, tries: same ? whole(saved.tries) : 0 };
}

function runRecord() {
  const saved = readJson(RUN_KEY, {}) || {};
  return { v: 1, best: whole(saved.best), runs: whole(saved.runs) };
}
// The streak's rules are in streak.js. Days in a row up to today or yesterday: alive until today's figure is missed.
const streakRecord = () => streakRead(readJson(STREAK_KEY, {}), clockDay());
const streakNow = () => streakAlive(readJson(STREAK_KEY, {}), clockDay());
// A plate, a daily figure or a print run that has come to its card.
const finished = () => !!state && (mode === 'run' ? !!run?.over : state.won || state.failed);

// ---------- words ----------
function settings() {
  document.body.dataset.look = look;
  byId('look').textContent = look === 'blue' ? t('finishBlue') : t('finishOxide');
  byId('sound').textContent = audible ? t('soundOn') : t('soundOff');
  byId('sound').setAttribute('aria-pressed', String(audible));
  const stays = set.get('salt') === 'stays';
  byId('salt-stays').textContent = t(stays ? 'saltStays' : 'saltLeaves');
  byId('salt-stays').hidden = !(state?.spec.shake && mode === 'plates');
  // New pitches: only the second set of plates (7 to 18) can be turned.
  byId('tuning').textContent = t(set.get('tuning') === 'new' ? 'tuningNew' : 'tuningKnown');
  byId('tuning').hidden = !(mode === 'plates' && state?.spec.kind === 'modal');
  byId('plate-choices').hidden = byId('salt-stays').hidden && byId('tuning').hidden;
  byId('haptics').textContent = t(set.get('haptics') === 'off' ? 'hapticsOff' : 'hapticsOn');
  byId('haptics').hidden = !navigator.vibrate; // an iPhone's browser has no vibration: the button would do nothing
  byId('salt-at').hidden = !!state?.saltStays; // the plate cannot be lost: no mark
  byId('lang').textContent = t('language');
  byId('lang').hidden = langs.length < 2;
  needsPaint = true;
}
function texts() {
  apply();
  keys.update();
  document.title = t('title');
  byId('title-a').textContent = t('titleA');
  byId('title-b').textContent = t('titleB');
  tuner.setAttribute('aria-label', t('tunerLabel'));
  plate.setAttribute('aria-label', t('plateLabel'));
  settings();
  dueDot();
  if (state) caption();
  if (finished()) resultWords();
  const cueWords = cueBox?.querySelector('.label'); // the kit copied the label when the cue was made
  if (cueWords) cueWords.textContent = t('hintDrag');
}
const two = number => String(number).padStart(2, '0');
function specName(spec) {
  if (spec.level) return t('name-' + spec.level);
  const shape = SHAPES[spec.shape];
  return t('figure', { shape: t(spec.shape), n: shape.modes.findIndex(item => item.id === spec.mode) + 1 });
}
function caption() {
  const spec = state.spec;
  if (mode === 'free') {
    byId('number').textContent = t('freeCaption');
    byId('level-name').textContent = t(freeShape);
    const held = spec.drone !== undefined;
    instruction.textContent = held ? t('heldLine', { hz: pitch(spec.droneDrive) }) : t('freeLine');
    byId('shape').textContent = t('shapeButton', { shape: t(freeShape) });
    byId('hold').textContent = t(held ? 'toneLess' : 'toneMore');
    byId('hold').setAttribute('aria-label', t(held ? 'releaseTone' : 'holdTone'));
    byId('hold').setAttribute('aria-pressed', String(held));
  } else if (mode === 'daily') {
    byId('number').textContent = t('dailyCaption', { day: today });
    byId('level-name').textContent = specName(spec);
    instruction.textContent = t('dailyLine');
  } else if (mode === 'run') {
    byId('number').textContent = t('runCaption', { n: run.prints });
    byId('level-name').textContent = specName(spec);
    if (screen !== 'result') instruction.textContent = t('runLine', { s: RUN_SECONDS });
  } else {
    byId('number').textContent = t('plateNumber', { n: two(spec.level), total: two(LEVELS.length) });
    byId('level-name').textContent = specName(spec);
    if (screen !== 'result') instruction.textContent = t('idea-' + spec.level, { hz: pitch(spec.droneDrive) });
  }
  byId('handle-tools').hidden = !(spec.handle || spec.free);
  if (spec.handle || spec.free) {
    const tool = t(spec.handle === 'damp' ? 'finger' : 'bow');
    byId('handle-name').textContent = tool;
    for (const button of handleButtons) button.setAttribute('aria-label', t(button.dataset.key, { tool }));
    reportPosition();
  }
  if (warm.best) byId('best').textContent = t('best', { hz: pitch(warm.at) });
  byId('pause-plate').textContent = byId('number').textContent + ' · ' + byId('level-name').textContent;
}

// ---------- screens ----------
const show = screens(['paused', 'result', 'chooser'], name => {
  screen = name;
  work.inert = name === 'paused' || name === 'chooser';
  work.dataset.screen = name;
  // A printed or shaken-off plate keeps its card under the pause card and the plate list; Pause stays on the result
  // (2026-12-22, lab-hqr9: it used to vanish there, so sound, language and the plate list could not be reached).
  const over = name === 'result' || (name !== 'play' && finished());
  byId('controls').style.visibility = over ? 'hidden' : '';
  byId('result').classList.toggle('on', over);
  tunePointer = null;
  if (name === 'paused') byId('resume').focus({ preventScroll: true });
  if (name === 'result') byId('next').focus({ preventScroll: true });
  lastTime = null;
  debt = 0;
  needsPaint = true;
  ring();
});
// A dot on Daily until today's figure is printed. Looked at again when the page comes back into view, when another tab
// writes, and every fifteen seconds (a page left in view past 00:00 UTC, or the daily printed in another tab, left it stale).
function dueDot() {
  const kept = readJson(DAILY_KEY, {});
  const due = !(kept && kept.day === dayNow() && kept.best !== null);
  byId('daily').classList.toggle('due', due);
  // The dot in words, for a screen reader.
  if (due) byId('daily').setAttribute('aria-label', t('dailyDue')); else byId('daily').removeAttribute('aria-label');
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) dueDot(); });
addEventListener('storage', dueDot);
setInterval(() => { if (!document.hidden) dueDot(); }, 15000);
function tools() {
  const open = cleared > 0;
  byId('daily').hidden = !open || mode !== 'plates';
  dueDot();
  byId('free').hidden = !open || mode === 'free' || mode === 'run'; // a run's caption needs the room; Plates is the way out
  byId('home').hidden = mode === 'plates';
  byId('resalt').hidden = byId('hold').hidden = mode !== 'free';
  work.dataset.mode = mode;
  // Two gauges or the instrument's buttons share the row with the pitch: its label goes.
  work.classList.toggle('busy', mode !== 'plates' || !!state.spec.shake);
}

// Play recording for the game lab (kit/lab.js): one run for each plate the player starts to tune,
// one for the daily figure, one for each visit to the instrument.
// Opened from the small games' home (?from=small): a way back on the pause card and under the result's buttons.
const rec = home(lab('night-saltplate', { lang }), { back: ['#paused .card', '#result'], lang });
slowPace(rec); // ?labPace, agent runs only
// Two plates lose their salt while they ring, about 20 seconds in all. 'stays' takes that limit away (2026-12-15 playtest).
// 'new' turns the pitches of plates 7 to 18 on every visit, so a pitch learned before prints nothing (2026-12-22; testers:
// a known pitch always prints, and plates 17 and 18 do not challenge a player who knows the figures). Default: as learned.
const set = choices('night-saltplate', { salt: { values: ['leaves', 'stays'], def: 'leaves' }, tuning: { values: ['known', 'new'], def: 'known' },
  haptics: { values: ['on', 'off'], def: 'on' } }, { rec });
const keys = keyLine(() => t('keys')); // shown only with ?keys=1
let runOpen = false;
// The mode and shape the open run was started in: begin*() change them before start() ends the old run.
let runMode = 'plates', runDay = '';
let runShape = freeShape;
function runEnd(outcome) {
  if (!runOpen) return;
  runOpen = false;
  if (runMode === 'free') rec.end(outcome, { mode: runMode, shape: runShape, pictures, tones });
  else if (runMode === 'run') rec.end(outcome, { mode: runMode, prints: run.prints, figures: run.index + 1, plateDrags });
  else rec.end(outcome, { level: state.level, match: Math.round(state.match * 100), grains: state.grains.length, cleared, mode: runMode, plateDrags, ...(runMode === 'daily' ? { day: runDay } : {}) });
}
function runStart() {
  if (runOpen) return;
  runOpen = true;
  runMode = mode;
  runDay = today; // a daily run ends under the day it started on, whatever the clock says by then
  runShape = freeShape;
  if (mode === 'free') rec.start({ mode, shape: freeShape, look });
  else if (mode === 'run') rec.start({ mode, look });
  else rec.start({ level: state.level, look, mode, ...set.snapshot(), ...(mode === 'daily' ? { day: today, figure: state.spec.shape + ':' + state.spec.mode } : {}) });
}

// keep: the next figure of a print run, or the instrument taking or dropping its second tone. The run that is being
// recorded goes on, the tuner stays where it is and the plate goes on ringing.
function start(spec, seed, keep = false) {
  if (state && !keep) runEnd('quit');
  const held = keep ? drive : 0, ringing = keep && active;
  state = createPlate(spec, seed);
  state.saltStays = mode === 'plates' && set.get('salt') === 'stays';
  drive = 0;
  active = false;
  if (!keep) { pictures = 0; plateDrags = 0; tones = 0; }
  sing = motion = 0;
  saltMotion(true);
  plate.classList.remove('snap');
  ended = null;
  litStart = -1;
  lockRung = -10;
  introStart = performance.now();
  tuner.value = '0';
  byId('frequency').value = pitch();
  speakPitch();
  const level = spec.level;
  byId('notch').hidden = !(mode === 'plates' && level === 1);
  byId('notch').style.left = (spec.target * 100) + '%';
  // The mark in words, by the numbers printed under the rail: where it stands, not its pitch.
  if (byId('notch').hidden) tuner.removeAttribute('aria-describedby'); else tuner.setAttribute('aria-describedby', 'notch-note');
  warm = { best: 0, at: 0, step: 0 }; byId('warm').hidden = byId('best').hidden = true;
  byId('drone-mark').hidden = spec.drone === undefined;
  if (spec.drone !== undefined) byId('drone-mark').style.left = (spec.droneDrive * 100) + '%';
  tuner.parentElement.style.setProperty('--hint-x',
    'calc(' + spec.target * 100 + '% + ' + (16 - 32 * spec.target) + 'px)');
  showImpression(0);
  byId('salt-gauge').hidden = !spec.shake;
  showSalt(1);
  // Where the plate is lost on the Salt gauge (none when the salt stays on).
  byId('salt-meter').style.setProperty('--at', (Math.min(1, spec.threshold) * 100) + '%');
  byId('salt-at').hidden = state.saltStays;
  byId('salt-gauge').classList.remove('warn');
  byId('clock').hidden = mode !== 'daily' && mode !== 'run';
  byId('clock').classList.remove('warn');
  byId('clock-value').textContent = mode === 'run' ? runLeft().toFixed(1) : '0.0';
  // Where a print begins on the Impression meter.
  byId('match-bar').parentElement.style.setProperty('--at', (Math.min(1, spec.threshold) * 100) + '%');
  tools();
  if (keep) { setDrive(held); active = ringing; }
  const drag = keep ? tunePointer : null;
  show('play');
  // A figure that changes on its own keeps the finger that is dragging across the plate (show() lets go of it).
  if (drag && canPlateTune()) tunePointer = drag;
  caption();
}
function begin(level) {
  mode = 'plates';
  start(set.get('tuning') === 'new' ? retuned(level, Math.floor(Math.random() * 1e6)) : LEVELS[level - 1], 0x5517 + level * 177);
}
function beginDaily() {
  if (state) runEnd('quit'); // before the day moves: a figure reset after midnight ends under its own day
  mode = 'daily';
  const now = dayNow();
  if (now !== today) { today = now; daily = null; }
  daily ??= dailySpec(today);
  const record = dailyRecord();
  start(daily, daily.seed + record.tries);
}
// The print run: figure after figure for RUN_SECONDS of ringing, each at a pitch of its own.
// Nothing in the URL fixes a run's figures: a run that can be repeated is one whose pitches can be learned.
const runLeft = () => Math.max(0, RUN_SECONDS - (run.banked + (state?.won ? 0 : state?.frames ?? 0)) / 60);
function beginRun() {
  if (state) runEnd('quit'); // before `run` is replaced: a run reset half way is recorded with its own count
  mode = 'run';
  run = { seed: 1 + Math.floor(Math.random() * 0x7ffffffe), index: 0, prints: 0, banked: 0, nextAt: 0, over: false, tick: 6 };
  const spec = runSpec(run.seed, 0);
  start(spec, spec.seed);
}
// A figure of the run printed: the plate rings a step higher each time, the salt hops, and the next figure comes on
// its own (the clock waits meanwhile).
function runPrinted() {
  run.prints++;
  run.banked += state.frames;
  run.nextAt = performance.now() + (calm.matches ? 450 : 700);
  litStart = performance.now();
  rec.event('run-print', { n: run.prints, figure: state.spec.shape + ':' + state.spec.mode, seconds: Math.round(state.t * 10) / 10 });
  caption();
  bump(byId('number'));
  const step = Math.min(12, run.prints - 1);
  audio.tone(440 * 2 ** (step / 12), 0.5, 0.05, 'triangle');
  audio.tone(660 * 2 ** (step / 12), 0.7, 0.035, 'triangle');
  audio.noise(0.2, 0.04, 6500);
  buzz(30);
}
function runNext() {
  if (run.over) return;
  run.nextAt = 0;
  run.index++;
  const spec = runSpec(run.seed, run.index);
  start(spec, spec.seed, true);
}
function runOver() {
  active = false;
  run.over = true;
  run.nextAt = 0;
  // The record is read again right before it is written (another tab may have finished a run), merged, and read back:
  // the card says "new best" only for a best that is really stored, and otherwise shows what is stored.
  const was = runRecord();
  writeJson(RUN_KEY, { v: 1, best: Math.max(was.best, run.prints), runs: was.runs + 1 });
  const stored = runRecord();
  rec.event('run-over', { prints: run.prints, best: stored.best });
  runEnd(run.prints ? 'won' : 'lost'); // a run with no print is not a win for the small games' home
  ended = { kind: 'run', prints: run.prints, best: stored.best, fresh: run.prints > was.best && stored.best === run.prints };
  resultWords();
  result('run');
  tools();
  if (ended.fresh) printChord(330); else plateRing(220);
  buzz([30, 40, 80]);
}
// The instrument's second tone (an experiment, 2026-12-22): hold the tone that is sounding and tune another against it.
// The salt on the plate stays where it is and starts to move to the places both tones leave still.
let tones = 0;
function holdTone() {
  if (mode !== 'free' || screen !== 'play') return;
  const taking = state.spec.drone === undefined;
  const { grains, handle } = state;
  start(taking ? freeSpec(freeShape, drive) : freeSpecs[freeShape], 0x5a17 + shapes.indexOf(freeShape), true);
  state.grains = grains;
  state.handle = handle;
  // The change of tone shakes the settled salt loose, as a retune does (the sim stirs at its next step).
  state.lastStirDrive = -1;
  introStart = 0;
  if (taking) { tones++; audio.unlock(); plateRing(pitch()); }
  rec.event('second-tone', { on: taking, hz: pitch() });
  wake();
}
function beginFree(shape = freeShape) {
  mode = 'free';
  freeShape = shape;
  writeJson(FREE_KEY, { v: 1, shape });
  const keep = state && state.spec.free ? drive : 0;
  start(freeSpecs[shape], 0x5a17 + shapes.indexOf(shape));
  if (keep) setDrive(keep);
}

function result(kind) {
  const actions = byId('result');
  actions.dataset.kind = kind;
  show('result');
}
// What the result card says, kept so a language change on the pause card can say it again.
let ended = null;
function resultWords() {
  if (!ended) return;
  const { kind, final, seconds, best, hz, grains, salt } = ended;
  if (kind === 'run') {
    byId('result-label').textContent = t(ended.fresh ? 'runNewBest' : 'runBest', { n: best });
    byId('result-title').textContent = t(ended.prints === 1 ? 'runDoneOne' : 'runDone', { n: ended.prints, s: RUN_SECONDS });
    byId('next').textContent = t('runAgain');
    byId('replay').textContent = t('back');
    instruction.textContent = t(ended.prints ? 'runAfter' : 'runNone');
    return;
  }
  if (kind === 'failed') {
    byId('result-label').textContent = t('saltLeft') + ' · ' + salt + '%';
    byId('result-title').textContent = t('shookOff');
    byId('next').textContent = t('saltAgain');
    byId('replay').textContent = t('plates');
    instruction.textContent = t('shookLine');
    return;
  }
  if (kind === 'daily') {
    // No best is named for a print that is not in the stored record (an older day finished late, a refused write).
    byId('result-label').textContent = best === null ? t('dailyCaption', { day: ended.day }) : t('dailyBest', { s: best.toFixed(1) });
    byId('result-title').textContent = t('dailyDone', { s: seconds.toFixed(1) });
    byId('next').textContent = t('back');
  } else {
    byId('result-label').textContent = t('printedOf', { n: cleared, total: LEVELS.length });
    byId('result-title').textContent = final ? t('setComplete') : t('printTaken');
    byId('next').textContent = final ? t('again') : t('next');
  }
  byId('replay').textContent = t('reprint');
  instruction.textContent = t('grainsLine', { hz, grains }) + (kind === 'daily' && ended.streak > 1 ? ' ' + t('streak', { n: ended.streak }) : '');
}
function finish() {
  active = false;
  litStart = performance.now();
  const shown = { hz: pitch(), grains: state.grains.filter(grain => !grain.gone).length };
  if (mode === 'daily') {
    const seconds = Math.round(state.t * 10) / 10;
    // An older day finished late leaves a newer day's best and tries alone (streak.js has the rule).
    const record = dailyAfter(readJson(DAILY_KEY, {}), today, seconds, clockDay());
    if (record) writeJson(DAILY_KEY, record);
    // Days in a row (streak.js): the print is credited to the day this figure was started for. Storage is read right
    // before the write and read back after it; the card names a streak only when the stored record carries this day.
    const next = streakAfter(readJson(STREAK_KEY, {}), today, clockDay());
    if (next) writeJson(STREAK_KEY, next);
    const kept = streakRecord(), days = kept.last === today ? kept.run : streakNow();
    rec.event('daily-printed', { day: today, seconds, streak: days });
    runEnd('won');
    ended = { kind: 'daily', day: today, seconds, best: dailyRecord().best, streak: days, ...shown };
  } else {
    cleared = Math.max(cleared, state.level);
    save();
    rec.event('plate-printed', { level: state.level });
    runEnd('won');
    ended = { kind: 'plate', final: state.level === LEVELS.length, ...shown };
  }
  resultWords();
  result('print');
  tools();
  printChord(pitch());
  buzz([30, 40, 30, 40, 80]);
}
function shookOff() {
  active = false;
  rec.event('salt-shaken-off', { level: state.level });
  runEnd('lost');
  ended = { kind: 'failed', salt: Math.round(state.salt * 100) };
  resultWords();
  result('failed');
  audio.noise(0.5, 0.06, 2500);
}
function pause() {
  if (screen !== 'play') return;
  settings(); // the salt button is only for a plate that loses its salt
  show('paused');
  audio.hold();
}
// The Pause button and the pause key also open the card over a result; leaving the page (onLeave) pauses play only.
function pauseAsked() {
  if (screen === 'result') { settings(); show('paused'); audio.hold(); } else pause();
}
function resume() {
  if (screen !== 'paused') return;
  if (finished()) { show('result'); audio.release(); return; }
  show('play');
  audio.release();
  // Sound turned on while paused: a plate already ringing starts its voice now, not at the next touch (F17).
  if (active && audible) { audio.unlock(); ring(); }
  tuner.focus({ preventScroll: true });
}
// How the pitch changed since the last tick: a drag (a slide), or a press or a key (a jump, which wins until a tick has
// seen it). Only the stiff plate asks.
let change = null, railPointer = null;
function setDrive(value, dragged = false) {
  change = dragged && change !== 'jump' ? 'slide' : 'jump';
  drive = Math.max(0, Math.min(1, value));
  tuner.value = String(Math.round(drive * 1000));
  byId('frequency').value = pitch();
  speakPitch();
}
function wake() {
  runStart();
  active = true;
  audio.unlock();
  ring();
  needsPaint = true;
}
function tune(event) {
  if (screen !== 'play') return;
  if (event.type === 'pointerdown') railPointer = event.pointerId;
  setDrive(tuner.valueAsNumber / 1000, event.type === 'input' && railPointer !== null);
  wake();
}

// ---------- the plate: drag across it to tune (2026-12-22, lab-pk1w) ----------
// On a plate with no bow or finger, a sideways drag on the plate moves the pitch by the same Hz for each px as the
// rail's own thumb (input parity: no finer than the slider), from where the pitch is (no jump: the stiff plate needs
// a slide). A bare tap, or a drag shorter than DEAD px, changes nothing and does not start the plate ringing.
// Plates with a bow or a finger, and the instrument, keep the plate for that tool.
const DEAD = 8;
let tunePointer = null, plateDrags = 0, cueBox = null;
const canPlateTune = () => screen === 'play' && !state.spec.handle && !state.spec.free;
function plateTune(event) {
  const held = tunePointer;
  // A move with no button down is a drag whose end was missed (capture lost, released elsewhere): it tunes nothing.
  if (!canPlateTune() || event.buttons === 0) { tunePointer = null; return; }
  const dx = event.clientX - held.x;
  if (!held.moved) {
    if (Math.abs(dx) < DEAD) return;
    held.moved = true;
    held.x += Math.sign(dx) * DEAD; // the pitch starts to move from here, with no step
    plateDrags++;
    dragHint.done();
    if (state.level === 1) tunerHint.done();
  }
  const span = Math.max(1, tuner.getBoundingClientRect().width - 32); // the thumb's travel along the rail
  // Each move adds to the pitch as it is now, so a key or the slider used during the drag is kept. Travel smaller
  // than one of the rail's steps waits in `rest` for the next move.
  held.rest += event.clientX - held.x;
  held.x = event.clientX;
  const to = Math.max(0, Math.min(1, Math.round((drive + held.rest / span) * 1000) / 1000));
  held.rest = to === 0 || to === 1 ? 0 : held.rest - (to - drive) * span;
  if (to !== drive) setDrive(to, true);
  wake();
}

// ---------- the plate: drag the bow or the finger ----------
let handlePointer = null;
function platePoint(event) {
  const box = plate.getBoundingClientRect();
  // The plate's square is the canvas less its frame (29 of 400 units on each side).
  const x = ((event.clientX - box.left) / box.width * 400 - 29) / 342;
  const y = ((event.clientY - box.top) / box.height * 400 - 29) / 342;
  return [x, y];
}
function canHandle() {
  return screen === 'play' && (state.spec.handle || state.spec.free);
}
function reportPosition() {
  const [x, y] = state.handle ?? [];
  // A finger plate starts with no finger on it: said in sight, because the waiting fingerprint at the rim is not where
  // the first arrow press puts the finger (2026-12-22: it looked like a jump to the centre).
  const none = state.spec.handle === 'damp' && !state.handle;
  byId('handle-tools').classList.toggle('empty', none);
  byId('handle-note').textContent = t(none ? 'fingerNote' : 'handleKeys');
  byId('position').textContent = state.handle ? t('position', {
    tool: byId('handle-name').textContent, x: Math.round(100 * x), y: Math.round(100 * y),
  }) : none ? t('fingerNone') : '';
}
function nudgeHandle([dx, dy]) {
  if (!canHandle()) return;
  if (state.spec.handle) handleHint.done();
  const [x, y] = state.handle ?? [0.5, 0.5];
  setHandle(state, x + dx * 0.02, y + dy * 0.02);
  reportPosition();
  if (state.spec.free && !active) wake();
  needsPaint = true;
}
for (const button of handleButtons) {
  button.addEventListener('click', () => nudgeHandle(arrow({ key: button.dataset.key })));
}
plate.addEventListener('pointerdown', event => {
  if (canPlateTune() && tunePointer === null && event.button === 0) {
    tunePointer = { id: event.pointerId, x: event.clientX, rest: 0, moved: false };
    try { plate.setPointerCapture(event.pointerId); } catch {}
    return;
  }
  if (!canHandle() || handlePointer !== null) return;
  event.preventDefault();
  handlePointer = event.pointerId;
  try { plate.setPointerCapture(event.pointerId); } catch {}
  const landing = !state.handle;
  setHandle(state, ...platePoint(event));
  if (landing) reportPosition();
  // In the instrument a touch on the plate also starts it ringing.
  if (state.spec.free || active) wake();
  needsPaint = true;
});
plate.addEventListener('pointermove', event => {
  if (tunePointer && event.pointerId === tunePointer.id) return plateTune(event);
  if (event.pointerId !== handlePointer || !canHandle()) return;
  setHandle(state, ...platePoint(event));
  needsPaint = true;
});
plate.addEventListener('lostpointercapture', event => { if (tunePointer && event.pointerId === tunePointer.id) tunePointer = null; });
for (const type of ['pointerup', 'pointercancel']) {
  plate.addEventListener(type, event => {
    if (tunePointer && event.pointerId === tunePointer.id) { tunePointer = null; return; }
    if (event.pointerId !== handlePointer) return;
    handlePointer = null;
    reportPosition();
  });
}

function nudgeHz(hz) {
  if (screen !== 'play') return;
  if (state.level === 1) tunerHint.done();
  setDrive((pitch() + hz - 110) / 330);
  wake();
}
for (const [id, hz] of [['lower', -1], ['higher', 1]]) byId(id).addEventListener('click', () => nudgeHz(hz));
tuner.addEventListener('pointerdown', tune);
tuner.addEventListener('input', tune);
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, event => { if (event.pointerId === railPointer) railPointer = null; }, true);
byId('pause').addEventListener('click', pauseAsked);
byId('resume').addEventListener('click', resume);
byId('restart').addEventListener('click', () => { restartCurrent(); audio.release(); });
byId('look').addEventListener('click', () => { look = look === 'blue' ? 'oxide' : 'blue'; settings(); save({ look }); });
byId('haptics').addEventListener('click', () => { set.set('haptics', set.get('haptics') === 'off' ? 'on' : 'off'); settings(); buzz(30); });
byId('salt-stays').addEventListener('click', () => {
  set.set('salt', set.get('salt') === 'stays' ? 'leaves' : 'stays');
  state.saltStays = mode === 'plates' && set.get('salt') === 'stays'; settings();
});
byId('sound').addEventListener('click', () => { audible = !audible; settings(); save({ sound: audible }); });
// New pitches take hold at once: a plate that is being tuned is set up again (as Reset plate does).
byId('tuning').addEventListener('click', () => {
  set.set('tuning', set.get('tuning') === 'new' ? 'known' : 'new');
  if (mode === 'plates' && !finished()) { begin(state.level); audio.release(); } else settings();
});
byId('lang').addEventListener('click', () => { setLang(lang() === 'tr' ? 'en' : 'tr'); texts(); });
function restartCurrent() {
  if (mode === 'run') beginRun();
  else if (mode === 'daily') beginDaily();
  else if (mode === 'free') beginFree();
  else begin(state.level);
}
// A finger released after the print appears still belongs to the tuner.
const resultCard = byId('result');
let resultPress = null;
resultCard.addEventListener('pointerdown', event => { resultPress = event.target.closest('button'); });
resultCard.addEventListener('pointercancel', () => { resultPress = null; });
resultCard.addEventListener('click', event => {
  if (event.detail && event.target.closest('button') !== resultPress) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  resultPress = null;
}, true);
byId('next').addEventListener('click', () => {
  if (resultCard.dataset.kind === 'failed') {
    const finger = state.handle;
    restartCurrent();
    if (finger) { setHandle(state, ...finger); reportPosition(); }
    return;
  }
  if (mode === 'run') return beginRun();
  if (mode === 'daily') return begin(cleared % LEVELS.length + 1);
  begin(state.level % LEVELS.length + 1);
});
byId('replay').addEventListener('click', () => {
  if (resultCard.dataset.kind === 'failed') return openChooser();
  if (mode === 'run') return begin(cleared % LEVELS.length + 1);
  restartCurrent();
});
byId('share').addEventListener('click', () => sharePicture());
byId('daily').addEventListener('click', () => beginDaily());
byId('free').addEventListener('click', () => beginFree());
byId('home').addEventListener('click', () => begin(cleared % LEVELS.length + 1));
byId('shape').addEventListener('click', () => beginFree(shapes[(shapes.indexOf(freeShape) + 1) % shapes.length]));
byId('resalt').addEventListener('click', () => beginFree());
byId('hold').addEventListener('click', holdTone);
byId('to-run').addEventListener('click', () => { if (cleared >= RUN_OPENS) { audio.release(); beginRun(); } });
byId('picture').addEventListener('click', () => sharePicture());
byId('number').addEventListener('click', () => { if (mode === 'plates') openChooser(); });
byId('to-plates').addEventListener('click', () => openChooser());
// Close goes back where the chooser was opened from: a paused plate stays paused (its clock and sound held),
// a printed or shaken-off plate keeps its result card (review 2026-12-07, F5).
let chooserFrom = 'play';
byId('chooser-close').addEventListener('click', () => {
  const back = chooserFrom === 'paused' ? 'paused' : finished() ? 'result' : 'play';
  show(back);
  if (back === 'paused') byId('to-plates').focus({ preventScroll: true });
  else audio.release();
});

// The print run opens once the six square plates are printed.
const RUN_OPENS = 6;
let figures = [];
function openChooser() {
  if (screen !== 'chooser') chooserFrom = screen;
  const list = byId('plate-list');
  list.replaceChildren();
  figures = [];
  const record = runRecord(), locked = cleared < RUN_OPENS;
  byId('to-run').disabled = locked;
  byId('to-run').textContent = locked ? t('runLocked', { n: two(RUN_OPENS) }) : record.best ? t('runButtonBest', { n: record.best }) : t('runButton');
  const days = streakNow();
  byId('chooser-count').textContent = t('printedOf', { n: cleared, total: LEVELS.length }) + (days > 1 ? ' · ' + t('streak', { n: days }).replace(/\.$/, '') : '');
  LEVELS.forEach((spec, index) => {
    const button = document.createElement('button');
    button.className = 'pick' + (index < cleared ? ' done' : '');
    button.disabled = index > cleared;
    button.innerHTML = '<span class="mono"></span><canvas class="fig" width="88" height="88" aria-hidden="true"></canvas><span class="nm"></span>';
    button.firstChild.textContent = two(index + 1);
    button.lastChild.textContent = t('name-' + (index + 1));
    // The gallery: a printed plate shows its figure in salt, the others their bare shape.
    const figure = button.querySelector('canvas');
    thumb(figure, spec, look, false);
    if (index < cleared) figures.push(() => thumb(figure, spec, look, true));
    if (index < cleared) { // printed: a tick to see, the word for a screen reader
      const mark = document.createElement('span');
      mark.className = 'printed';
      mark.innerHTML = '<span aria-hidden="true">✓</span><span class="sr"></span>';
      mark.lastChild.textContent = ' · ' + t('printed');
      mark.title = t('printed');
      button.append(mark);
    }
    button.addEventListener('click', () => { audio.release(); begin(index + 1); });
    list.append(button);
  });
  audio.hold();
  show('chooser');
  // The plate that is open, or the plate the page would open next (Plates, from the daily, a run or the instrument).
  const current = list.children[mode === 'plates' ? state.level - 1 : cleared % LEVELS.length];
  current.focus({ preventScroll: true });
  current.scrollIntoView({ block: 'nearest' });
  // The figures are drawn a few each frame, newest first: a plate's lines are worked out the first time it is shown.
  const draw = () => { if (screen !== 'chooser') return; figures.pop()?.(); figures.pop()?.(); if (figures.length) requestAnimationFrame(draw); };
  requestAnimationFrame(draw);
}

async function sharePicture() {
  const spec = state.spec;
  const name = mode === 'free' ? t(freeShape) : specName(spec);
  const overRun = mode === 'run' && run.over;
  const image = picture(plate, overRun ? t('title') : name, overRun ? t('runPicture', { n: run.prints, s: RUN_SECONDS }) : pitch() + ' Hz', look);
  const text = overRun ? t('shareRun', { n: run.prints, s: RUN_SECONDS })
    : mode === 'daily' && state.won
    ? t('shareDaily', { day: today, name, s: state.t.toFixed(1) })
    : t('shareText', { name, hz: pitch() });
  const how = await shareImage(image, { name: 'saltplate-' + (spec.id || 'plate') + '.png', text });
  if (how === 'shared' || how === 'saved') {
    pictures++;
    rec.event('picture', { mode, how, hz: pitch(), ...(mode === 'free' ? { shape: freeShape } : { level: state.level }) });
    const note = byId('shared-note');
    note.textContent = how === 'shared' ? t('shared') : t('saved');
    note.classList.add('on');
    setTimeout(() => note.classList.remove('on'), 1800);
  }
}

onLeave(pause);
addEventListener('keydown', event => {
  // A key typed in a field (the notes button's box) is text: it pauses nothing, tunes nothing and keeps its own arrows.
  // Escape still closes and pauses. The tuner is a range input and is not such a field.
  // A tick box (the recording switch) is not a field either: P still resumes with it focused.
  const typing = !!(event.composedPath?.()[0] ?? event.target)?.closest?.('textarea, select, [contenteditable], input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])');
  if (typing && event.key !== 'Escape') return;
  if (isPauseKey(event) && !event.repeat) {
    event.preventDefault();
    if (screen === 'paused') resume(); else if (screen === 'chooser') byId('chooser-close').click(); else pauseAsked();
    return;
  }
  // Minus and plus (or =) step the pitch 1 Hz, as the two buttons beside the reading do.
  if (screen === 'play' && !event.ctrlKey && !event.metaKey && !event.altKey && ['-', '_', '+', '='].includes(event.key)) {
    event.preventDefault(); nudgeHz(event.key === '-' || event.key === '_' ? -1 : 1); return;
  }
  if (screen === 'play' && (event.key === 'PageUp' || event.key === 'PageDown') && event.target !== tuner) { // the focused slider does this itself
    event.preventDefault(); tuner.focus({ preventScroll: true }); setDrive(drive + (event.key === 'PageUp' ? 0.1 : -0.1)); wake(); return;
  }
  const direction = arrow(event);
  if (screen !== 'play' || !direction) return;
  if (event.shiftKey && canHandle()) {
    nudgeHandle(direction);
  } else {
    if (event.target !== tuner) tuner.focus({ preventScroll: true });
    const up = event.key === 'ArrowRight' || event.key === 'ArrowUp';
    setDrive(drive + (up ? 0.01 : -0.01));
    wake();
  }
  event.preventDefault();
});

function resize() {
  const side = Math.max(1, Math.round(plate.getBoundingClientRect().width * Math.min(2, devicePixelRatio)));
  if (side !== plate.width) plate.width = plate.height = side;
  needsPaint = true;
}
new ResizeObserver(resize).observe(plate);

// Warmth (2026-11-26): the tuner rail keeps a brass mark where the print came closest so far, so a player who slides
// past the pitch can go back to it; and on phones that can, each tenth of impression gained is a small tick in the hand.
let warm = { best: 0, at: 0, step: 0 };
const buzz = ms => { if (set.get('haptics') === 'off') return; try { navigator.vibrate?.(ms); } catch {} };
// The meter warms as the figure forms: slate when cold, red on the way, gold from the mark where a print begins.
const WARMTH = [[108, 127, 120], [164, 59, 33], [217, 165, 49]];
function warmth(m, at) {
  const u = Math.max(0, Math.min(1, m / Math.max(0.01, at))) * 2, k = Math.min(1, Math.floor(u)), f = Math.min(1, u - k);
  return 'rgb(' + WARMTH[k].map((from, i) => Math.round(from + (WARMTH[k + 1][i] - from) * f)).join(',') + ')';
}
function showSalt(left) {
  byId('salt-bar').style.transform = 'scaleX(' + left + ')';
  const value = String(Math.round(left * 100)), meter = byId('salt-meter');
  if (meter.getAttribute('aria-valuenow') !== value) meter.setAttribute('aria-valuenow', value);
}
function showImpression(m) {
  const bar = byId('match-bar');
  bar.style.transform = 'scaleX(' + m + ')';
  bar.style.background = warmth(m, Math.min(1, state.spec.threshold));
  const value = String(Math.round(m * 100));
  if (bar.parentElement.getAttribute('aria-valuenow') !== value) bar.parentElement.setAttribute('aria-valuenow', value);
  const step = Math.floor(m * 10);
  if (step > warm.step) { if (m > 0.25) buzz(6 + step * 2); warm.step = step; } else if (step < warm.step - 1) warm.step = step;
  if (mode === 'free' || m < 0.3 || m <= warm.best + 0.01) return;
  warm.best = m; warm.at = drive;
  byId('best').hidden = false;
  byId('best').textContent = t('best', { hz: pitch(warm.at) });
  const el = byId('warm');
  el.hidden = false; el.style.left = (drive * 100) + '%'; el.style.opacity = String(Math.min(1, 0.25 + m));
}
// Page work per frame (simulation and drawing), for the frame-time check.
const perf = { samples: [], last: 0 };
let leastIntro = 1; // the furthest the salt has been from landed since the page opened (1: it never fell), for checks
function frame(now) {
  const dt = lastTime === null ? 0 : Math.min(0.12, (now - lastTime) / 1000);
  lastTime = now;
  const begun = performance.now();
  let worked = false;
  if (mode === 'run' && run.nextAt && screen === 'play' && now >= run.nextAt) runNext();
  if (screen === 'play' && active && !(mode === 'run' && state.won)) {
    debt += dt;
    let moved = 0, ticks = 0, due = 0;
    for (let left = debt; left >= 1 / 60; left -= 1 / 60) due++; // the ticks this frame will run: one at 60 Hz, more on a slow page
    while (debt >= 1 / 60) {
      debt -= 1 / 60;
      const was = state.progress;
      tick(state, drive, change === 'slide' ? due : 1);
      change = null;
      moved += saltMotion(); ticks++;
      if (was === 0 && state.progress > 0 && state.t - lockRung > 1.5) {
        // The figure snaps into place: the plate rings, the hand feels it, and the plate gives a small start.
        lockRung = state.t; buzz(25);
        plateRing(pitch());
        if (!calm.matches) { plate.classList.remove('snap'); void plate.offsetWidth; plate.classList.add('snap'); }
      }
      // A print on the tick the run's clock reaches zero ends the run there, saved, with that print counted.
      if (state.won) { if (mode === 'run') { runPrinted(); if (runLeft() <= 0) runOver(); } else finish(); break; }
      if (state.failed) { shookOff(); break; }
      if (mode === 'run' && runLeft() <= 0) { runOver(); break; }
    }
    const shown = finished() ? 0 : impression(state, drive);
    if (!finished()) showImpression(shown);
    // Sound follows the salt: the hiss by how fast the grains move, the voice by the meter. Set a few times a second.
    if (ticks) motion = follow(motion, moved / ticks, dt, 14);
    sing = follow(sing, Math.max(0, Math.min(1, shown / Math.min(1, state.spec.threshold))), dt, 5);
    if (++voiceTick % 4 === 0 && audio.ctx && voice) ring();
    if (mode === 'run' && !run.over) {
      const left = runLeft();
      byId('clock-value').textContent = left.toFixed(1);
      byId('clock').classList.toggle('warn', left <= 10);
      // The last five seconds tick.
      if (left <= 5 && Math.ceil(left) < run.tick && left > 0) { run.tick = Math.ceil(left); audio.tone(880, 0.05, 0.03); }
    }
    if (state.spec.shake) {
      showSalt(state.salt);
      // The first grains leaving: the gauge turns red and the plate hisses once.
      if (state.lost > 0 && !byId('salt-gauge').classList.contains('warn')) {
        byId('salt-gauge').classList.add('warn');
        audio.noise(0.3, 0.05, 5000);
      }
    }
    if (mode === 'daily') byId('clock-value').textContent = state.t.toFixed(1);
    needsPaint = true;
    worked = true;
  }
  // The drag cue is shown once: after about two passes of its finger it goes for good, used or not.
  if (dragHint.shown) { if ((cueFrom ??= now) + 5600 < now) dragHint.done(); } else cueFrom = null;
  const intro = calm.matches ? 1 : Math.min(1, (now - introStart) / 750);
  leastIntro = Math.min(leastIntro, intro);
  const lit = litStart < 0 ? -1 : (now - litStart) / 1000;
  if (intro < 1 || (lit >= 0 && lit < 1.6) || (state.spec.handle === 'damp' && !state.handle)) needsPaint = true;
  if (needsPaint) {
    drawPlate(ctx, state, {
      look, drive, active: active && screen === 'play', time: now / 1000, saltTime: state.won || state.failed ? state.t + 1 : state.t, // a finished plate ends the last fade
      progress: state.won ? 1 : state.progress, lit: state.won ? Math.max(0, lit) : -1, intro, still: calm.matches,
    });
    needsPaint = false;
    worked = true;
  }
  if (worked) {
    const spent = performance.now() - begun;
    perf.samples.push(spent);
    if (perf.samples.length > 600) perf.samples.shift();
  }
  requestAnimationFrame(frame);
}
// The recording notice is on the page from the first look; its switch is on the pause card.
// The plate can be dragged to tune: a finger sliding on the plate, once, on the first plate after plate 1 (plate 1 has
// the copper-mark cue; the daily figure is timed and gets none). Dismissal is ours (manual): a drag on the plate, or the cue having been seen.
let cueFrom = null;
const cueAt = {
  bottom: () => { const box = plate.getBoundingClientRect(); return innerHeight - box.top - box.height * 0.7; },
  left: () => { const box = plate.getBoundingClientRect(); return box.left + box.width / 2; },
};
const beforeCue = plate.nextElementSibling;
const dragHint = hint(plate, { kind: 'drag', manual: true, key: 'night-saltplate:hint-drag', delay: 2200, reach: 44, label: t('hintDrag'),
  when: () => canPlateTune() && mode === 'plates' && state.level !== 1, // not over a timed daily figure
  ...cueAt });
if (plate.nextElementSibling !== beforeCue) cueBox = plate.nextElementSibling; // the kit puts its copy right after the plate
// The kit places the cue when it appears; a turned or resized screen moves the plate, so the cue is placed again.
function placeCue() {
  if (!cueBox?.isConnected) return;
  cueBox.style.setProperty('--kit-hint-bottom', cueAt.bottom() + 'px');
  cueBox.style.left = cueAt.left() + 'px';
}
addEventListener('resize', placeCue);
new ResizeObserver(placeCue).observe(plate);
rec.notice(document.querySelector('header'));
rec.toggle(document.querySelector('#paused .card'));
texts();
if (query.get('mode') === 'daily' && cleared > 0) beginDaily();
else begin(cleared % LEVELS.length + 1);
resize();
requestAnimationFrame(frame);
const tunerHint = hint(tuner, { kind: 'tap', key: 'night-saltplate:hint', when: () => screen === 'play' && mode === 'plates' && state.level === 1,
  played: cleared > 0, delay: 1600, reach: 38, label: t('hintTouch'),
  bottom: () => innerHeight - tuner.getBoundingClientRect().top - tuner.offsetHeight / 2 });
// The bow and the finger: once the tuner has been touched on a plate that has one, show a finger
// moving on the plate if the player has not touched it.
const handleHint = hint(plate, { kind: 'drag', key: 'night-saltplate:hint-handle', when: () => screen === 'play' && active && !!state.spec.handle,
  played: false, delay: 3500, reach: 40,
  bottom: () => { const box = plate.getBoundingClientRect(); return innerHeight - box.top - box.height * 0.62; } });
const { bump } = feedback({ canSound: () => audible });
// Every button answers a press with a small pulse (none under reduced motion: the kit's rule).
document.addEventListener('click', event => { const button = event.target.closest?.('button'); if (button && !button.disabled) bump(button); });
window.saltplateRun = () => run && { ...run, left: runLeft(), ticks: run.banked + (state.won ? 0 : state.frames), target: state.spec.target, best: runRecord().best };
window.saltplateMotion = () => ({ calm: calm.matches, fall: leastIntro });
window.saltplateSound = () => ({ sing, motion, hiss: hiss ? hissAsked : null });
window.saltplateState = () => ({
  level: state.level, screen, drive, active: active && screen === 'play', t: state.t,
  match: state.match, progress: state.progress, won: state.won, look, sound: audible, cleared,
  mode, handle: state.handle ? [...state.handle] : null, failed: !!state.failed, caught: !!state.caught, salt: state.salt ?? 1, lang: lang(),
  hz: pitch(), plateDrags, target: state.spec.target, held: state.spec.droneDrive ?? null, streak: streakNow(), day: today,
});
window.saltplateCue = () => dragHint.shown;
window.saltplatePerf = () => {
  const sorted = [...perf.samples].sort((a, b) => a - b);
  const at = q => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  return { frames: sorted.length, mean: sorted.reduce((a, b) => a + b, 0) / Math.max(1, sorted.length), p50: at(0.5), p95: at(0.95), max: at(1), grains: state.grains.length };
};
window.saltplatePerfReset = () => { perf.samples.length = 0; };
