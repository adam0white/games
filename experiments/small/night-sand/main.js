import { W, H, create, step, press, move, release, grips } from './sim.js';
import { renderer } from './art.js';
import { farBed, dailyBed, FAR_FROM, FAR_MAX } from './beds.js';
import { counter, realDay } from './tally.js';
import { t, lang, apply, setLang, langs } from './words.js';
import { NAMES } from '../../kit/lang.js';
import { drag } from '../../kit/drag.js?v=2';
import { sound } from '../../kit/audio.js';
import { hint } from '../../kit/hint.js';
import { isPauseKey, onLeave } from '../../kit/pause.js';
import { keyLine, keyAssist, keyFocus, cardKeys } from '../../kit/keys.js';
import { settings as gameSettings } from '../../kit/settings.js';
import { readJson, writeJson } from '../../kit/save.js';
import { screens } from '../../kit/screens.js';
import { playZoom } from '../../kit/zoom.js';
import { lab } from '../../kit/lab.js';
import { home } from '../../kit/home.js';
import { shareImage } from '../../kit/share.js';
import { utcDay } from '../../kit/daily.js';
import { tomorrow } from '../../kit/tomorrow.js';

playZoom({ surface: '#field' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const el = id => document.getElementById(id);
const field = el('field');
const paint = renderer(field);
const key = 'night-sand:save';
const integer = (n, max, fallback) => Number.isSafeInteger(n) && n >= 0 && n <= max ? n : fallback;
const old = readJson(key) || {};
const unlocked = Math.max(1, integer(old.unlocked, 10, 1));
const save = {
  v: 1, unlocked, level: Math.max(1, integer(old.level, unlocked, unlocked)),
  completed: integer(old.completed, 10, 0), best: integer(old.best, 100, 0),
  sound: old.sound !== false, look: old.look === 'plum' ? 'plum' : 'basalt'
};
function store() {
  const latest = readJson(key) || {};
  save.best = Math.max(save.best, integer(latest.best, 100, 0));
  save.completed = Math.max(save.completed, integer(latest.completed, 10, 0));
  save.unlocked = Math.max(save.unlocked, integer(latest.unlocked, 10, 1));
  writeJson(key, save);
}
// Everything past bed 10 is kept apart from the old save, in a key of its own (2026-12-22): the far bed to play next
// (0 until the player walks on from bed 10), the fewest moves that cleared each bed ('2' to '10', 'far:11' ...), and
// the moves of each day's bed. Old code never reads this key; night-sand:save keeps its shape and meaning.
const moreKey = 'night-sand:more';
const tally = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, n]) => Number.isSafeInteger(n) && n > 0));
// `at` is the far bed the player is on (0 while on beds 1 to 10), so a reload returns to the bed they left.
const dayTally = o => Object.fromEntries(Object.entries(tally(o)).filter(([day]) => realDay(day) && day <= utcDay()));
const readMore = () => {
  const m = readJson(moreKey) || {}, far = Number.isSafeInteger(m.far) && m.far >= FAR_FROM ? Math.min(m.far, FAR_MAX) : 0;
  return { v: 1, far, at: Number.isSafeInteger(m.at) && m.at >= FAR_FROM && m.at <= far ? m.at : 0, moves: tally(m.moves), daily: dayTally(m.daily) };
};
const more = readMore();
function storeMore() {
  const latest = readMore();
  more.far = Math.max(more.far, latest.far);
  for (const part of ['moves', 'daily']) for (const [id, n] of Object.entries(latest[part])) more[part][id] = Math.min(more[part][id] ?? n, n);
  const days = Object.keys(more.daily).sort();
  for (const day of days.slice(0, -90)) delete more.daily[day];
  writeJson(moreKey, more);
}
const params = new URLSearchParams(location.search);
// The day's bed follows the UTC day, as every daily does (kit/daily.js). ?day=YYYY-MM-DD is for checks and shared links.
// A past or future day in the address is a visit: it is played, nothing of it is kept, and the card says so.
// An address that is not a real day is ignored.
const today = () => utcDay();
const askedDayBed = () => realDay(params.get('day')) || today();
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

let bed, screen, fromBook, pointer = null, keyboard = null, keyboardFocus = false, started, previousTime, debt = 0;
let elapsed, endAt, releasedAt, lastPaint, lastMeter, mouseStart, mouseGate, frameCost = 0, wonAt = null;
let settled = false, moves = 0, movesBefore = null, eased = false;
const scoops = counter();
let inkFlow = 0, soundAt = 0, crunchAt = 0, lastLifted = 0, noiseGain, noiseFilter, gritGain, gritFilter, windGain, lastGate = null, scrapeAt = 0;
// ?v=b keeps the old constant one-cell-a-tick fall; the default lets grains speed up as they drop.
const GRAVITY = params.get('v') !== 'b';
const NO_HINT = params.get('hint') === '0'; // no arrow either, as in kit/hint.js
const buzz = ms => { try { if (save.sound) navigator.vibrate?.(ms); } catch {} };
const audio = sound({ on: () => save.sound, setup(ctx) {
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i=0; i<samples.length; i++) samples[i] = 2 * Math.random() - 1;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  noiseGain = ctx.createGain();
  noiseGain.gain.value = 0;
  noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.Q.value = .68;
  source.connect(noiseFilter).connect(noiseGain).connect(ctx.destination);
  source.start();
  // Grains: sparse short clicks of varied loudness, looped, under the hiss.
  const grit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const g = grit.getChannelData(0);
  for (let at = 0; at < g.length - 64;) {
    const loud = .25 + .75 * Math.random() ** 2, len = 6 + (Math.random() * 26 | 0);
    for (let k = 0; k < len; k++) g[at + k] += loud * (2 * Math.random() - 1) * (1 - k / len) ** 2;
    at += 40 + (Math.random() * Math.random() * 900 | 0);
  }
  const gritSource = ctx.createBufferSource();
  gritSource.buffer = grit;
  gritSource.loop = true;
  gritFilter = ctx.createBiquadFilter();
  gritFilter.type = 'highpass';
  gritFilter.frequency.value = 1400;
  gritGain = ctx.createGain();
  gritGain.gain.value = 0;
  gritSource.connect(gritFilter).connect(gritGain).connect(ctx.destination);
  gritSource.start();
  // Wind (far beds): the same noise, low and slow, heard only on a windy bed. It is an extra: where it cannot be
  // made, the hiss and the grains still play, and windGain stays unset.
  try {
    const windSource = ctx.createBufferSource();
    windSource.buffer = noise;
    windSource.loop = true;
    if (windSource.playbackRate) windSource.playbackRate.value = .5;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    windSource.connect(windFilter).connect(gain).connect(ctx.destination);
    windSource.start();
    windGain = gain;
  } catch { windGain = undefined; }
} });
function hush() {
  inkFlow = 0;
  if (audio.ctx && noiseGain && gritGain) {
    const now = audio.ctx.currentTime;
    noiseGain.gain.cancelScheduledValues(now);
    noiseGain.gain.setValueAtTime(0, now);
    gritGain.gain.cancelScheduledValues(now);
    gritGain.gain.setValueAtTime(0, now);
    if (windGain) { windGain.gain.cancelScheduledValues(now); windGain.gain.setValueAtTime(0, now); }
  }
}
// The hiss follows the grains in motion; a handful taken from the bed crunches.
function updateSound(now) {
  if (!audio.ctx || !save.sound) return;
  const taken = bed.lifted - lastLifted;
  lastLifted = bed.lifted;
  if (taken > 0 && now >= crunchAt) {
    crunchAt = now + 70;
    audio.noise(.07, Math.min(.16, .03 + taken / 500), 2600 + Math.random() * 900);
    if (taken > 20) buzz(8);
  }
  // A sliding board scrapes on its rail.
  if (bed.gate) {
    const slid = lastGate === null ? 0 : Math.abs(bed.gate.x - lastGate);
    lastGate = bed.gate.x;
    if (slid > .4 && now >= scrapeAt) { scrapeAt = now + 70; audio.noise(.06, Math.min(.08, .025 + slid / 80), 620 + Math.random() * 260); }
  }
  if (now < soundAt) return;
  soundAt = now + 55;
  windGain?.gain.setTargetAtTime(bed.wind ? (bed.windEvery === 2 ? .075 : .05) * (1 + .45 * Math.sin(now / 1100)) : 0, audio.ctx.currentTime, .25);
  const level = Math.min(1, Math.sqrt(inkFlow / 1200));
  const t0 = audio.ctx.currentTime;
  noiseGain.gain.setTargetAtTime(.13 * level, t0, .04);
  gritGain.gain.setTargetAtTime(.5 * Math.min(1, level * 1.4), t0, .03);
  gritFilter.frequency.setTargetAtTime(1100 + 1800 * level, t0, .06);
  noiseFilter.frequency.setTargetAtTime(720 + 2750 * level, t0, .06);
}
// A far bed and the day's bed are made by beds.js; they borrow the words of the campaign bed of their kind.
const far = () => bed.bed.far || 0;
const daily = () => bed.bed.daily || '';
const campaign = () => bed.level > 0 && !bed.bed.id;
const wordsOf = () => bed.bed.words ?? bed.level;
const shortDay = day => new Date(day + 'T12:00:00Z').toLocaleDateString(lang() === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const label = () => far() ? t('bedFar', { n: far() }) : daily() ? t('bedDaily', { day: shortDay(daily()) })
  : bed.level ? t('bed', { n: String(bed.level).padStart(2,'0') }) : t('garden');
// The fewest moves are kept per bed, never for bed 1 (whether it should score is the owner's open question) and
// never for a run with an easing setting on.
const tallyId = () => far() ? 'far:' + far() : campaign() && bed.level > 1 ? String(bed.level) : '';
// Settings apply at once, so a bed is eased from the moment any easing setting was on during it, and stays so
// until it is started again (2026-12-23: a setting switched back before the win used to keep a best).
const plainNow = () => GRAVITY && !options.changed().length;
const plain = () => !eased;
// A bed with a board counts handfuls and takes of the board together: "moves". Any other bed counts handfuls.
const movesText = n => bed.gate ? (n === 1 ? t('oneMove') : t('moves', { n })) : n === 1 ? t('oneHandful') : t('handfuls', { n });
const visit = () => !!daily() && daily() !== today();
const setText = (id, text) => { const node = el(id); if (node.textContent !== text) node.textContent = text; };
function words() {
  apply();
  redrawOptions();
  setText('look', t('ink', { name: t(save.look) }));
  setText('sound', t(save.sound ? 'soundOn' : 'soundOff'));
  el('to-garden').setAttribute('aria-label', t('openGarden'));
  el('share').setAttribute('aria-label', t('share'));
  el('title').innerHTML = lang() === 'tr' ? 'Gece <i>Kumu</i>' : 'Night <i>Sand</i>';
  document.title = t('title');
  for (const button of el('langs').children) button.setAttribute('aria-pressed', String(button.value === lang()));
  for (const button of el('levels').children) button.setAttribute('aria-label', t('levelLabel', { n: button.value }));
  if (bed) describe();
}
function settings() {
  document.body.dataset.look = save.look;
  el('sound').setAttribute('aria-pressed', String(save.sound));
  words();
}
const boardOnly = () => bed.kind === 'glass' && !!bed.gate;
let pace = 1, manualPour = false, liftPour = false;
const keyText = () => t(bed?.kind === 'garden' ? 'keysRake' : bed && boardOnly() ? 'keysBoard' : manualPour ? 'keysRelease' : 'keys');
function describe() {
  manualPour = !!bed.level && !boardOnly() && options.get('keyPour') === 'release';
  liftPour = !!bed.level && !boardOnly() && options.get('touchPour') === 'lift';
  pace = bed.bed.stop && options.get('glassPace') === 'half' ? .5 : 1;
  setText('edition', label());
  setText('pause-level', label());
  setText('restart', t(bed.level ? 'restart' : 'smooth'));
  setText('objective', t('goal' + wordsOf()));
  const instruction = t((manualPour || liftPour) && wordsOf() === 2 ? 'act2Release' : 'act' + wordsOf())
    + (bed.wind ? ' ' + t(bed.wind < 0 ? 'windLeft' : 'windRight') : '');
  setText('act', instruction);
  field.setAttribute('aria-label', instruction + ' ' + keyText());
  tip.update();
  el('options').hidden = !bed.level || (boardOnly() && !bed.bed.stop);
  el('options').classList.toggle('glass', boardOnly());
  el('fill').hidden = !bed.bed.stop;
  lastMeter = null;
  document.querySelector('.meter').setAttribute('aria-label', t(bed.level ? 'progress' : 'symmetry'));
  if (!bed.level) setText('garden-best', t('gardenBest', { n: save.best }));
}
function readout() {
  const percent = bed.level ? Math.round(100 * bed.progress) : bed.score;
  if (lastMeter === percent) return;
  lastMeter = percent;
  const meter = document.querySelector('.meter');
  meter.setAttribute('aria-valuenow', percent);
  meter.firstElementChild.style.width = percent + '%';
  setText('reading', t('percent', { n: percent }));
  if (bed.bed.stop) setText('fill', t('percent', { n: percent }));
  setText('moves', bed.level > 1 && moves ? movesText(moves) : '');
  if (!bed.level) setText('garden-best', t('gardenBest', { n: save.best }));
}
const sheets = screens(['paused','catalog','result']);
// Space is the play key and the card focuses its button, so a press meant for the bed used to skip the next one.
const card = cardKeys(() => screen === 'result' ? document.querySelector('.sheet.on button:not([hidden]):not(:disabled)') : null);
function show(name) {
  if (name === 'result' && screen !== 'result') card.shown();
  screen = name;
  document.body.dataset.screen = name;
  sheets(name === 'book' ? 'catalog' : name);
  el('table').inert = name !== 'play';
  previousTime = null;
  debt = 0;
  if (name !== 'play') document.querySelector('.sheet.on button:not([hidden]):not(:disabled)')?.focus({preventScroll:true});
}
function draw() {
  // The moving hint shows before the first touch, and again after a long idle spell without progress.
  // On bed 8 the cue moves to the blue heap once the ochre is in: show it again then (review 2026-12-07, F13).
  const g = bed.goal, [first, second] = bed.kind !== 'layers' ? [0, 0] : g.flip ? [g.blue, g.ochre] : [g.ochre, g.blue];
  const fresh = bed.progress < .1 || (bed.kind === 'layers' && first >= g.need && second < g.need * .1);
  // Mid-bed the cue comes back too, after a longer spell with no touch (2026-12-22: a stuck player past 10% saw none).
  const idle = !bed.hand.down && elapsed - releasedAt > (!fresh ? 20 : bed.level === 1 ? 1 : 8);
  paint(bed, { look:save.look, intro:!NO_HINT && (!started || idle) && !keyboardFocus && bed.level > 0,
    focused:bed.status === 'play' && (!started || keyboardFocus || keyFocus(field) || (keyAssist() && document.activeElement === document.body)),
    time:reduce.matches ? 0 : elapsed,
    glow: wonAt === null || reduce.matches ? 0 : Math.max(0, 1 - (elapsed - wonAt) / 1.1) });
  readout();
}
// Play recording for the game lab (kit/lab.js): one run for each bed the player starts to work.
// Opened from the small games' home (?from=small): a way back on the pause card and the result card.
const rec = home(lab('night-sand', { lang }), { back: ['#paused .card', '#result .card'], lang });
const options = gameSettings('night-sand', {
  keyPour: { values: ['rest', 'release'], def: 'rest' },
  glassPace: { values: ['normal', 'half'], def: 'normal' },
  // A slow hand loses its handful on the way (2026-12-22 playtest): with 'lift' a touched hand keeps its sand until the finger lifts.
  touchPour: { values: ['rest', 'lift'], def: 'rest' }
}, { rec });
const redrawOptions = options.panel(el('options'), {
  label: id => t(id), name: (_, value) => t(value), onChange: () => { if (bed && !plainNow()) eased = true; describe(); }
});
let runOpen = false;
const modeOf = () => far() ? 'far' : daily() ? 'daily' : bed.level ? 'bed' : 'garden';
function runBegin() { if (runOpen || !bed || bed.status !== 'play') return; runOpen = true; rec.start({ level: bed.level, kind: bed.kind, mode: modeOf(), wind: bed.wind, look: save.look, ...options.snapshot() }); }
function runEnd(outcome) {
  if (!runOpen) return;
  runOpen = false;
  rec.end(outcome, { level: bed.level, kind: bed.kind, progress: Math.round(bed.progress * 100), score: bed.score, completed: save.completed, moves });
}
function masthead() {
  // The garden is one tap from the first screen once the first bed is done; in the garden that button shares.
  el('to-garden').hidden = !(bed.level && save.completed >= 1);
  el('share').hidden = !!bed.level;
}
function start(level, made = null) {
  runEnd('quit');
  drop();
  hush();
  bed = made ? create(made.level, made.seed, { gravity: GRAVITY, bed: made })
    : create(level, level ? 553 + level * 971 : crypto.getRandomValues(new Uint32Array(1))[0], { gravity: GRAVITY });
  moves = 0;
  scoops.reset();
  eased = !plainNow();
  movesBefore = null;
  lastGate = null;
  tomorrow('#result .card', { on: false });
  started = false;
  keyboardFocus = false;
  elapsed = 0;
  endAt = null;
  wonAt = null;
  settled = false;
  releasedAt = 0;
  lastLifted = 0;
  lastPaint = -Infinity;
  el('garden-best').hidden = !!level;
  el('goal-icon').setAttribute('href', '#i-' + icon(bed));
  el('act').classList.remove('gone');
  describe();
  masthead();
  Object.assign(bed.hand,{x:bed.hint.x,y:bed.hint.y});
  if (campaign() && save.level !== level) { save.level = level; store(); }
  // Where a reload returns to: the far bed being played, or beds 1 to 10 (save.level). The garden and the day's bed
  // are visits and leave it alone.
  const at = far() ? far() : campaign() ? 0 : more.at;
  if (at !== more.at || (far() && !more.far)) { more.at = at; if (far()) more.far = Math.max(more.far, FAR_FROM); storeMore(); }
  show('play');
  audio.release();
  draw();
}
const icon = s => ({ pile: 'pile', layers: 'layers' })[s.kind] || s.kind;
function rememberGarden() {
  if (bed?.kind === 'garden' && bed.score > save.best) {
    save.best = bed.score; store();
    setText('garden-best', t('gardenBest', { n: save.best }));
  }
}
function drop() {
  const id = pointer;
  pointer = null;
  keyboard = null;
  if (bed?.hand.down) { release(bed); releasedAt = elapsed; rememberGarden(); countMove(); }
  gateDrag.reset();
  if (id !== null && field.hasPointerCapture(id)) field.releasePointerCapture(id);
}
function positionResult() {
  const table = el('table').getBoundingClientRect();
  el('result').style.setProperty('--result-width', table.width + 'px');
  el('result').style.setProperty('--result-bottom', Math.max(0,innerHeight - table.bottom - 14) + 'px');
}
window.addEventListener('resize', () => { if (screen === 'result') positionResult(); });
// A new canvas size clears it: paint the finished bed again under the result card (review 2026-12-07, F21).
// This observer is made after the renderer's, so it runs after the renderer has resized the canvas.
new ResizeObserver(() => { if (screen === 'result') draw(); }).observe(field);
// The clear is kept the moment the bed is won, not when the result card shows: leaving for the garden or
// another bed during the glow must not lose it (review 2026-12-07, F2).
function settle() {
  if (settled || bed.status === 'play') return;
  settled = true;
  const won = bed.status === 'won';
  if (won && campaign()) {
    save.completed = Math.max(save.completed, bed.level);
    save.level = Math.min(10, bed.level + 1);
    save.unlocked = Math.max(save.unlocked, save.level);
    store();
  }
  if (won) {
    // Far beds and the day's bed never touch the old save: their progress lives in night-sand:more.
    const id = tallyId(), fair = plain() && moves > 0;
    const kept = daily() && !visit();
    movesBefore = (daily() ? more.daily[daily()] : more.moves[id]) ?? null;
    if (far()) more.far = Math.min(FAR_MAX, Math.max(more.far, far() + 1));
    if (id && fair) more.moves[id] = Math.min(more.moves[id] ?? moves, moves);
    if (kept && fair) more.daily[daily()] = Math.min(more.daily[daily()] ?? moves, moves);
    if (far() || ((id || kept) && fair)) storeMore();
    rec.event('bed-cleared', { level: bed.level, kind: bed.kind, mode: modeOf(), moves });
  }
  runEnd(won ? 'won' : 'lost');
}
function finish() {
  drop();
  hush();
  const won = bed.status === 'won';
  settle();
  audio.hold();
  el('next').hidden = !won || !!daily();
  // Bed 10 keeps its way into the garden; the way on to the far beds sits beside it.
  const last = campaign() && bed.level === 10;
  setText('advance', t(last ? 'enterGarden' : 'next'));
  el('walk').hidden = !won || !last;
  el('result').classList.toggle('last', won && last);
  setText('result-title', won ? t('done' + wordsOf()) : t(bed.ending === 'overfill' ? 'lostOverfill' : 'lostEmpty'));
  // Bed 1 keeps its exposure line. Every later bed says how many moves it took and the fewest so far.
  const line = !won ? '' : campaign() && bed.level === 1 ? t('exposed', { n: Math.round(100 * bed.progress) })
    : visit() ? t('dayVisit', { day: shortDay(daily()) })
    : !moves ? '' : !plain() ? t('movesEased', { m: movesText(moves) })
    : movesBefore === null ? movesText(moves) : moves < movesBefore ? t('movesNew', { m: movesText(moves), best: movesBefore })
    : t('movesBest', { m: movesText(moves), best: movesBefore });
  setText('exposure', line);
  tomorrow('#result .card', { on: won && !!daily() && !visit(), zone: 'utc', day: daily(), lang });
  positionResult();
  el('result-icon').setAttribute('href', '#i-' + icon(bed));
  masthead();
  show('result');
}
function pause() {
  if (screen !== 'play') return;
  if (bed.status !== 'play') { finish(); return; }
  drop();
  hush();
  audio.hold();
  setText('pause-level', label());
  el('garden').hidden = !bed.level;
  setText('restart', t(bed.level ? 'restart' : 'smooth'));
  show('paused');
}
function resume() { audio.release(); show('play'); field.focus({preventScroll:true}); }
function openBook() {
  fromBook = screen;
  for (const button of el('levels').children) {
    button.disabled = Number(button.value) > save.unlocked;
    button.classList.toggle('done', Number(button.value) <= save.completed);
  }
  // The day's bed opens with the garden, after bed 1. The far beds open after bed 10.
  const day = today(), did = more.daily[day];
  el('book-daily').hidden = save.completed < 1;
  setText('book-daily-text', did ? t('dailyDone', { n: did }) : t('dailyOpen', { day: shortDay(day) }));
  el('book-far').disabled = save.completed < 10;
  setText('book-far-text', save.completed < 10 ? t('farLocked') : t('farOpen', { n: more.far || FAR_FROM }));
  setText('record', t('gardenRecord', { n: save.best }));
  show('book');
}
for (let n=1; n<=10; n++) {
  const button = document.createElement('button');
  button.id = 'level-' + n;
  button.value = String(n);
  button.textContent = String(n).padStart(2,'0');
  button.onclick = () => start(n);
  el('levels').append(button);
}
for (const code of langs) {
  const button = document.createElement('button');
  button.value = code;
  button.textContent = code.toUpperCase();
  // Both languages side by side, the one in use pressed. Each is named by the code it shows, then in full (kit/lang.js).
  button.setAttribute('aria-label', `${code.toUpperCase()} · ${NAMES[code] ?? code}`);
  button.lang = code;
  button.onclick = () => { setLang(code); words(); langAddress(); };
  el('langs').append(button);
}
// An address that names a language follows the player's choice, so a reload keeps it (review 2026-12-07, F24).
function langAddress() { try { const u = new URL(location.href); if (u.searchParams.has('lang') && u.searchParams.get('lang') !== lang()) { u.searchParams.set('lang', lang()); history.replaceState(history.state, '', u); } } catch { /* the language still holds for this visit */ } }
el('pause').onclick = pause;
el('resume').onclick = resume;
const startFar = (n = more.far || FAR_FROM) => { const made = farBed(n); start(made.level, made); };
const startDaily = (day = today()) => { const made = dailyBed(day); start(made.level, made); };
el('restart').onclick = el('retry').onclick = () => start(bed.level, bed.bed.id ? bed.bed : null);
el('next').onclick = () => far() ? startFar(far() + 1) : start(bed.level === 10 ? 0 : bed.level + 1);
el('walk').onclick = () => startFar();
el('book-daily').onclick = () => startDaily();
el('book-far').onclick = () => startFar();
el('garden').onclick = el('book-garden').onclick = el('to-garden').onclick = () => start(0);
el('book').onclick = el('result-book').onclick = openBook;
el('back').onclick = () => show(fromBook);
el('share').onclick = () => shareGarden();
el('sound').onclick = () => {
  save.sound = !save.sound;
  hush();
  if (save.sound) audio.unlock();
  settings(); store();
};
el('look').onclick = () => {
  save.look = save.look === 'basalt' ? 'plum' : 'basalt';
  settings(); draw(); store();
};
onLeave(pause);

// The raked garden as a picture: the bed itself, with its score and the game's name under it.
// The picture goes out through the kit's image share (kit/share.js).
async function gardenImage(score) {
  const scale = 6, foot = 96;
  const out = document.createElement('canvas');
  out.width = W * scale; out.height = H * scale + foot;
  const c = out.getContext('2d');
  c.fillStyle = getComputedStyle(document.body).getPropertyValue('--paper') || '#ede5cf';
  c.fillRect(0, 0, out.width, out.height);
  c.imageSmoothingEnabled = false;
  c.drawImage(field, 0, 0, W * scale, H * scale);
  c.fillStyle = getComputedStyle(document.body).getPropertyValue('--ink') || '#162e2b';
  c.font = '500 46px ui-serif, Baskerville, serif';
  c.fillText(t('title'), 26, H * scale + 62);
  c.font = '600 30px ui-monospace, monospace';
  c.textAlign = 'right';
  c.fillText(t('percent', { n: score }), W * scale - 26, H * scale + 60);
  return new Promise(resolve => out.toBlob(resolve, 'image/png'));
}
async function shareGarden() {
  // One score for the picture, its caption and the record, taken when Share is pressed (review 2026-12-07, F22).
  const score = bed.score;
  const blob = await gardenImage(score);
  if (!blob) return;
  const how = await shareImage(blob, { name: 'night-sand-garden.png', text: t('shareCaption', { n: score }) });
  if (how === 'shared') rec.event('garden-shared', { score });
  if (how === 'saved') rec.event('garden-saved', { score });
}

function locationInBed(e) {
  const r = field.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W/r.width, y: (e.clientY - r.top) * H/r.height };
}
function canTouch() { return screen === 'play' && bed.status === 'play'; }
// What is counted is in tally.js: each time the hand goes from holding nothing to holding a handful or the board.
function countMove() {
  if (!bed.level) return;
  const n = scoops.see(bed.hand);
  if (n !== moves) { moves = n; lastMeter = null; }
}
field.addEventListener('pointerdown', e => {
  if (!canTouch() || keyboard || pointer !== null || e.button !== 0) { e.stopImmediatePropagation(); return; }
  e.preventDefault();
  pointer = e.pointerId;
  keyboardFocus = false;
  if (field.setPointerCapture && e.isTrusted) field.setPointerCapture(pointer);
  const {x,y} = locationInBed(e);
  started = true;
  el('act').classList.add('gone');
  runBegin();
  audio.unlock();
  if (grips(bed, x, y)) {
    mouseStart = x; mouseGate = bed.gate.x;
    press(bed, mouseGate, bed.gate.y);
  } else press(bed,x,y);
  countMove();
});
field.addEventListener('pointermove', e => {
  if (pointer !== e.pointerId || !canTouch()) { e.stopImmediatePropagation(); return; }
  if (!bed.hand.board) { const {x,y} = locationInBed(e); move(bed,x,y); countMove(); }
});
const gateDrag = drag(field, {
  playing: () => canTouch() && bed.hand.board && pointer !== null,
  paused: () => false, resume, from: () => bed.gate.x,
  travel: dx => dx * W / field.getBoundingClientRect().width,
  aim: x => move(bed,x,bed.gate.y),
  mouse: e => move(bed,mouseGate + locationInBed(e).x - mouseStart,bed.gate.y), settle:0
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) {
  field.addEventListener(type, e => {
    if (pointer !== e.pointerId) return;
    if (type === 'pointerup' && canTouch() && !bed.hand.board) {
      const {x,y} = locationInBed(e);
      move(bed,x,y);
    }
    drop();
  });
}
// A hand moved by key taps rests between taps, and a resting hand pours freely, so a tapped carry lost nearly all its sand
// (2026-12-14 playtest and its lab record). For KEY_CARRY_MS after each arrow press the held hand keeps its sand (a key carry is far
// slower than a finger's, so even a moving finger's trickle would empty it); left to rest longer, it pours as before.
const KEY_CARRY_MS = 700;
let keyCarryUntil = 0;
window.addEventListener('keydown', e => {
  if (isPauseKey(e)) {
    if (screen === 'play') pause(); else if (screen === 'paused') resume(); else if (screen === 'book') show(fromBook);
    e.preventDefault(); return;
  }
  // The hand is ready before Tab and after Next. Leave focused controls and shortcuts alone.
  if (!canTouch() || pointer !== null || (document.activeElement !== field && document.activeElement !== document.body)
      || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (e.repeat) return;
    if (keyboard) drop();
    else {
      const {x,y} = boardOnly() ? bed.gate : bed.hand;
      started = keyboardFocus = true;
      keyboard = e.key;
      keyCarryUntil = 0;
      el('act').classList.add('gone');
      runBegin();
      audio.unlock();
      press(bed,x,y);
      countMove();
    }
  } else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    keyboardFocus = true;
    const delta = e.shiftKey ? 1 : 4;
    const dx = e.key === 'ArrowLeft' ? -delta : e.key === 'ArrowRight' ? delta : 0;
    const dy = e.key === 'ArrowUp' ? -delta : e.key === 'ArrowDown' ? delta : 0;
    const x = Math.min(W-1,Math.max(0,bed.hand.x+dx)), y = Math.min(H-1,Math.max(0,bed.hand.y+dy));
    if (keyboard) {
      move(bed,x,boardOnly() ? bed.gate.y : y);
      countMove();
      keyCarryUntil = performance.now() + KEY_CARRY_MS;
    } else { bed.hand.x=x; bed.hand.y=y; }
  }
});
window.addEventListener('keyup', e => {
  // Enter remains a toggle for players using one key at a time.
  if (manualPour && keyboard === ' ' && e.key === ' ' && !bed.hand.board) { e.preventDefault(); drop(); }
});

// For a keyboard or screen-reader player: where the hand is and what it holds, as the bed's description (2026-12-15 playtest:
// no held-sand state). Written at most four times a second, and only when it changes.
let handSaid = '', handSaidAt = 0;
function sayHand(now) {
  if (now - handSaidAt < 250) return;
  const h = bed.hand, load = h.down ? h.load || 0 : 0;
  const state = h.board ? 'handBoard' : !h.down ? 'handFree' : load ? 'handHolds' : 'handEmpty';
  const text = t(state, { x: Math.round(h.board ? bed.gate.x : h.x), y: Math.round(h.y), n: load, done: bed.level ? Math.round(100 * (bed.progress || 0)) : bed.score || 0 });
  if (text === handSaid) return;
  handSaid = text; handSaidAt = now; field.setAttribute('aria-description', text);
}
function frame(now) {
  if (screen === 'play') {
    sayHand(now);
    const dt = previousTime === null ? 0 : Math.min((now - previousTime)/1000, .10);
    previousTime = now;
    elapsed += dt;
    const frameStart = performance.now();
    if (started && bed.status === 'play') {
      debt += dt * pace;
      while (debt >= 1/60 && bed.status === 'play') {
        if ((keyboard && (manualPour || performance.now() < keyCarryUntil)) || (liftPour && pointer !== null)) { bed.hand.speed = Math.max(bed.hand.speed || 0, 2); bed.hand.drip = 0; }
        step(bed); debt -= 1/60;
        countMove();
        inkFlow += .15 * (bed.flow - inkFlow);
      }
      if (!bed.hand.down) rememberGarden();
      updateSound(now);
    }
    if (bed.status !== 'play' && endAt === null) {
      endAt = elapsed + (reduce.matches ? .4 : 1.15);
      settle();
      hush();
      if (bed.status === 'won') {
        wonAt = elapsed;
        buzz([20, 60, 30]);
        if (save.sound) {
          audio.tone(523,.38,.055,'sine',140); setTimeout(() => audio.tone(784,.5,.045,'sine',60), 140);
          // A third, higher note when the bed fell in fewer moves than ever before.
          if (movesBefore !== null && moves < movesBefore && plain()) setTimeout(() => audio.tone(1047,.6,.04,'sine',40), 300);
        }
      }
    }
    if (started || now-lastPaint >= 1000/24-1) { draw(); lastPaint = now; }
    frameCost = performance.now() - frameStart;
    if (endAt !== null && elapsed >= endAt) finish();
  }
  requestAnimationFrame(frame);
}
// The recording notice is on the page from the first look; its switch is on the pause card.
rec.notice(el('table'));
rec.toggle(document.querySelector('#paused .card'));
window.sandState = () => ({
  screen, level:bed.level, kind:bed.kind, status:bed.status, tick:bed.ticks,
  best:save.best, score:bed.score, progress:bed.progress, flow:bed.flow,
  unlocked:save.unlocked, completed:save.completed, sound:save.sound, look:save.look,
  hint:{...bed.hint}, pressed:bed.hand.down, load:bed.hand.load, total:bed.total,
  lifted:bed.lifted, board:bed.hand.board, ending:bed.ending || null, lang:lang(),
  mode:modeOf(), moves, eased, at:more.at, wind:bed.wind, far:more.far, bedId:bed.bed.id || null, gate:bed.gate ? bed.gate.x : null,
  frameCost
});
const tip = keyLine(keyText);
if (tip.el) el('table').querySelector('footer').after(tip.el);
settings();
// A player who has walked on from bed 10 comes back to the far bed they reached; ?daily=1 opens the day's bed.
if (params.get('daily') === '1') startDaily(askedDayBed());
else if (save.completed >= 10 && more.at) startFar(more.at);
else start(save.level);
hint(field, { kind:'hold-and-move', key:'night-sand:hint', played:save.completed>0,
  when:() => canTouch() && !started && campaign() && bed.level === 1, label:t('hintLabel'),
  delay:3800, reach:26, bottom:() => {
    const r = field.getBoundingClientRect();
    return window.innerHeight - r.top - r.height * bed.hint.y/H;
  } });
requestAnimationFrame(frame);
