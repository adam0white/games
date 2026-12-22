import * as sim from './sim.js';
import { draw } from './art.js';
import { fairSeed, dailyBedSeed } from './gardener.js';
import { sound } from '../kit/audio.js';
import { hint } from '../kit/hint.js';
import { home } from '../kit/home.js';
import { sharedDay, lineZone } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js'; // one quiet line on a daily's result: when the next one comes, and /today/
import { lab } from '../kit/lab.js';
import { feedback } from '../kit/fx.js';
import { follow, shake, cool } from '../kit/feel.js';
import { isPauseKey, onLeave, slowPace } from '../kit/pause.js';
import { keyAssist, keyLine, ring } from '../kit/keys.js';
import { read, write, readJson, writeJson } from '../kit/save.js';
import { settings } from '../kit/settings.js';
import { music } from '../kit/music.js';
import { SONG, mood, look as counts, heard } from './song.js';
import { screens } from '../kit/screens.js';
import { stick } from '../kit/stick.js';
import { playZoom } from '../kit/zoom.js';
import { t, lang, setLang, apply } from './words.js';
import { langLabel } from '../kit/lang.js';
import { dayCard, starMarks } from '../kit/daycard.js';
import { dayShare } from '../kit/share.js';
const { aim, createBed, cue, CUE, guide, afterCut, prune, tick, stars, weedCut, leader, frostAt, BEDS, REACH } = sim;

playZoom({ surface: '#field' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const el = id => document.getElementById(id);
const field = el('field');
const keyTip = keyLine(() => t('keys'));
if (keyTip.el) el('frame').after(keyTip.el);
const CUT_REACH = 40;
let keyboard = keyAssist(), learnedCut = false, retryFlick = null;
const ctx = field.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
// The first save (2026-11-24) knows ten beds; its numbers stay within 1 to 10 so an older page still reads it.
// Beds 11 to 15, stars and tonight's glasshouse live in a second key.
const saveKey = 'night-vine:save', gardenKey = 'night-vine:garden';
const old = readJson(saveKey, {}), plot = readJson(gardenKey, {});
const integer = (v, lo, hi, fallback) => Number.isSafeInteger(v) && v >= lo && v <= hi ? v : fallback;
const unlocked = integer(old.unlocked, 1, 10, 1);
const saved = {
  v: 1, unlocked, level: integer(old.level, 1, unlocked, unlocked),
  best: integer(old.best, 0, Number.MAX_SAFE_INTEGER, 0),
  sound: old.sound !== false, look: old.look === 'cobalt' ? 'cobalt' : 'vesper'
};
const garden = { v: 1, unlocked: Math.max(unlocked, integer(plot.unlocked, 1, BEDS, 1)), level: 0, stars: {}, daily: null };
garden.level = integer(plot.level, 1, garden.unlocked, saved.level);
for (let i = 1; i <= BEDS; i++) { const n = integer(plot.stars?.[i], 1, 3, 0); if (n) garden.stars[i] = n; }
if (plot.daily && typeof plot.daily.date === 'string') garden.daily = { date: plot.daily.date.slice(0, 10), stars: integer(plot.daily.stars, 0, 3, 0) };
let storageAvailable = true;
function save() {
  const latest = readJson(saveKey, {}), latestPlot = readJson(gardenKey, {});
  saved.unlocked = Math.max(saved.unlocked, integer(latest.unlocked, 1, 10, 1));
  saved.best = Math.max(saved.best, integer(latest.best, 0, Number.MAX_SAFE_INTEGER, 0));
  garden.unlocked = Math.max(garden.unlocked, saved.unlocked, integer(latestPlot.unlocked, 1, BEDS, 1));
  for (let i = 1; i <= BEDS; i++) { const n = Math.max(garden.stars[i] ?? 0, integer(latestPlot.stars?.[i], 1, 3, 0)); if (n) garden.stars[i] = n; }
  // The daily too: another tab may have won tonight's bed. The later night wins; on the same night, the better result.
  const d = latestPlot.daily, date = typeof d?.date === 'string' ? d.date.slice(0, 10) : '';
  if (date && (!garden.daily || date > garden.daily.date || (date === garden.daily.date && integer(d.stars, 0, 3, 0) > garden.daily.stars))) garden.daily = { date, stars: integer(d.stars, 0, 3, 0) };
  // Both keys must be written: the garden key holds beds 11-15, the stars and the daily.
  const a = writeJson(saveKey, saved), b = writeJson(gardenKey, garden);
  storageAvailable = a && b;
}
let playDay = null; // the day the daily on the bed began (local), for its save and its share
// The daily's day: the phone's date until kit/daily.js SHARED_DAY_FROM, the UTC date from then on (one day for every daily).
const today = () => sharedDay();
// Music (kit/music.js, 2026-11-24): the flute preset, played by the gardener (song.js). Its own key, '0' when turned off.
const musicKey = 'night-vine:music';
let musicOn = read(musicKey) !== '0', song = null, songFor = null, heardFrom = null;
const audio = sound({ on: () => saved.sound, setup: ac => { song = music(ac, { preset: SONG.preset }); song.volume(SONG.volume); } });
// Every action answers with a sound and a motion through one call (kit/fx.js); window.vineFx() lists them for the check.
const { fx, bump, log: fxLog } = feedback({ canSound: () => saved.sound });
let s, screen, started, score = 0, cuts = 0, arbourSeed = 0, gesture = null, mode = 'bed';
let elapsed = 0, previous = null, debt = 0, lastDraw = -1, reveal = 0, snip = null;
// The finger the bed shows (sim.js cue): what it points at, how long the player has been idle, how long a threat
// has stood, and when the finger appeared (its motion restarts when it changes).
let shown = null, g, cueAt = 0, cueKey = '', wonAt = 0;
const timing = () => ({ idle: 0, threat: 0, planned: null, plannedAt: -1, tipAt: null, stalled: false });   // sim.js guide()'s timing
g = timing();
// What the picture adds to the rules: the lamp glides to a tap, bits fall from a cut, a hard cut shakes the glass.
let lampAt = { x: 150, y: 300 }, bits = [], trauma = 0, seen = null, lastPluck = 0;
const rec = home(lab('vine', { lang }), { slug: 'vine', back: ['#pause .pause-actions', '#result .actions'], lang });
slowPace(rec); // ?labPace, agent runs only
// Share today (kit/daycard.js): tonight's stars, or X for a bed lost to dawn or choked; never the bed or the cuts.
const dayButton = dayShare(el('shareDay'), () => {
  if (mode !== 'daily' || !s || s.status === 'growing') return '';
  const n = dailyBest();
  return n < 0 ? '' : dayCard({ game: 'vine', day: playDay, lang: lang(), marks: starMarks(n), score: n ? { n, of: 3 } : { lost: true, of: 3 } });
}, { lang });
// What tonight's share says: the stars kept for the night, or this run's when it did better; a lost replay of a won night
// does not share a loss (2026-12-22: it shared X/3 over three kept stars). -1: nothing to share (only gentle runs so far).
function dailyBest() {
  const kept = garden.daily?.date === playDay ? garden.daily.stars : -1;
  return Math.max(kept, s.gentle ? -1 : s.status === 'won' ? stars(s) : 0);
}
// Options (kit/settings.js): each has a default, is recorded when changed, and its value goes on every run.
const set = settings('vine', {
  pace: { values: ['brisk', 'calm'], def: 'brisk' },       // the night's length: calm is 1.3 times longer, bindweed slower
  guide: { values: ['teach', 'always', 'off'], def: 'teach' },   // the finger: while a rule is new, always, or never
  rest: { values: ['classic', 'long'], def: 'classic' },
  weed: { values: ['classic', 'gentle'], def: 'classic' },   // gentle: bindweed at 0.6 of its speed; such a run keeps no star or best
}, { rec });
let tally = null, eased = false;   // eased: a span of this arbour ran with gentle bindweed, so it sets no best
const pad = stick(field, { when: () => screen === 'play' && s.status === 'growing', reach: 50, leash: 70, dead: 0.1 });
const show = screens(['pause', 'result'], name => {
  screen = name;
  el('book').inert = name === 'pause';
  el('book').classList.toggle('finished-bed', name === 'result');
  field.inert = name === 'result';
  el('beds').hidden = true;
  pad.drop();
  gesture = null;
  previous = null;
  if (name !== 'play') {
    audio.hold();
    el(name === 'result' ? 'next' : 'resume').focus({ preventScroll: true });
  } else audio.release();
});
const label = n => String(n).padStart(2,'0');
const edition = () => mode === 'daily' ? t('dailyBed') : t(mode === 'endless' ? 'arbour' : 'glasshouse', { n: label(s.level) });
function setText(id, value) {
  if (el(id).textContent !== value) el(id).textContent = value;
}
const use = (id, cls = '') => `<svg class="${cls}" viewBox="0 0 36 36" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const starRow = n => [1, 2, 3].map(i => use('star', i <= n ? 'done' : '')).join('');
let stepsKey = '';
function objective() {
  const shadow = s.flowers.some(f => !f.dead && f.shade > .38), tip = leader(s);
  const ripe = s.arms.filter(a => a.ripe).length;
  let glyph = 'window', title = t('goalWindow');
  if (s.status === 'choked') { glyph = 'weed'; title = t('choked'); }
  else if (s.status === 'dawn') { glyph = 'lamp'; title = t('dawn'); }
  else if (s.status === 'won') title = t('reached');
  else if (retryFlick && elapsed < retryFlick.until) { glyph = 'weed'; title = t(retryFlick.label); }
  else if (shadow) { glyph = 'flower'; title = t('goalShade'); }
  else if (!started && s.roots.length && ((mode === 'bed' && !garden.stars[s.level]) || (mode === 'daily' && !learnedCut))) {
    glyph = 'weed'; title = t(mode === 'bed' && s.level === 3 ? 'goalWeedRight' : 'goalWeedSoon');
  } else if (started && (shown?.why === 'weed' || weedCut(s, 90))) { glyph = 'weed'; title = t('goalWeed'); }
  else if (started && tip?.cold) { glyph = 'lamp'; title = t('goalFrost'); }
  else if (started && tip && tip.lit <= 0 && !s.arms.some(a => a.grip >= 0 && !a.ripe)) { glyph = 'lamp'; title = t('goalLead'); }
  else if (ripe < s.arms.length) { glyph = 'grapes'; title = t('goalGrapes'); }
  if (!gesture && el('goal').style.minHeight) el('goal').style.minHeight = '';
  setText('goal', title);
  // Progress as pictures: one bunch per trellis arm, filled when ripe, the flowers, then the window.
  const key = [lang(), started, ...s.arms.map(a => a.ripe ? 2 : a.choked >= 0 ? 3 : a.grip >= 0 ? 1 : 0), s.window.reached,
    ...s.flowers.map(f => f.dead ? 2 : f.shade > .38 ? 1 : 0)].join();
  if (key !== stepsKey) {
    stepsKey = key;
    el('steps').innerHTML = s.arms.map(a => use('grapes', a.ripe ? 'done' : a.choked >= 0 ? 'warn' : a.grip >= 0 ? 'held' : '')).join('') +
      s.flowers.map(f => use('flower', f.dead ? 'lost' : f.shade > .38 ? 'warn' : 'done')).join('') +
      (s.arms.length + s.flowers.length ? '<i>→</i>' : '') + use('window', s.window.reached ? 'done' : 'held');
    el('steps').setAttribute('aria-label', t('steps', { ripe, arms: s.arms.length, window: t(s.window.reached ? 'windowOpen' : 'windowShut') }));
  }
  const icon = el('goalMark').firstElementChild;
  if (icon.getAttribute('href') !== '#i-' + glyph) icon.setAttribute('href', '#i-' + glyph);
}
// mode: 'bed' (level 1 to 15), 'endless' (level is the span) or 'daily' (one generated bed a day).
function begin(level, how = 'bed') {
  mode = how;
  const pace = set.get('pace');
  let seed = sim.bedSeed(level);
  if (mode === 'endless') seed = fairSeed(sim, level, (arbourSeed + Math.imul(level, 65537)) >>> 0, mode, pace);
  // A daily keeps the day it began on: one won after midnight is still that night's glasshouse, saved and shared as it.
  if (mode === 'daily') { playDay = today(); seed = dailyBedSeed(sim, playDay); }
  s = createBed(level, seed, mode, { pace, rest: set.get('rest'), day: playDay, weed: set.get('weed'), fork: 'lead' });
  if (s.gentle) eased = true;
  started = false; cuts = 0; snip = null; retryFlick = null; reveal = 0; debt = 0; lastDraw = -1;
  shown = null; g = timing(); wonAt = 0; stepsKey = ''; cueKey = '';
  lampAt = { ...s.lamp }; bits = []; trauma = 0; seen = watch();
  tally = { grips: 0, ripe: 0 };
  heardFrom = counts(s, 0);
  rec.start({ ...set.snapshot(), rest: s.rest, look: saved.look, sound: saved.sound ? 'on' : 'off', music: musicOn ? 'on' : 'off', level, mode, endless: mode === 'endless', seed, lang: lang() });
  if (mode === 'bed' && garden.level !== level) { garden.level = level; saved.level = Math.min(level, saved.unlocked); save(); }
  const first = cue(s)?.to ?? s.window;
  el('frame').style.setProperty('--hint-left', first.x / 360 * 100 + '%');
  el('frame').style.setProperty('--hint-top', first.y / 480 * 100 + '%');
  setText('edition', edition());
  el('notice').classList.remove('gone');
  objective();
  show('play');
  paint();
}
function endless() {
  arbourSeed = crypto.getRandomValues(new Uint32Array(1))[0];
  score = 0; eased = false;
  begin(1, 'endless');
}
function markOutcome() {
  const won = s.status === 'won', n = stars(s);
  if (won) {
    // Gentle bindweed (a setting, off by default) keeps no star, no arbour best and no daily result; the next bed still opens.
    if (mode === 'endless') { if (n >= 2) { score++; if (!eased) saved.best = Math.max(saved.best, score); } }
    else if (mode === 'daily') { if (!s.gentle && (garden.daily?.date !== playDay || garden.daily.stars < n)) garden.daily = { date: playDay, stars: n }; }
    else {
      if (!s.gentle) garden.stars[s.level] = Math.max(garden.stars[s.level] ?? 0, n);
      // The window alone is one star. Two stars open the next bed, so the bunches and the flowers are not optional.
      if (n >= 2) {
        garden.unlocked = Math.max(garden.unlocked, Math.min(BEDS, s.level + 1));
        saved.unlocked = Math.max(saved.unlocked, Math.min(10, s.level + 1));
      }
      garden.level = Math.min(garden.unlocked, s.level + 1);
      saved.level = Math.min(saved.unlocked, garden.level);
    }
    save();
    fx('window', () => { audio.tone(392,.35,.085,'sine'); audio.tone(587,.48,.045,'triangle'); if (n === 3) audio.tone(784,.6,.04,'sine'); });
  } else if (s.status === 'dawn') fx('dawn', () => { audio.tone(330,.5,.05,'sine'); audio.tone(247,.7,.05,'sine',-12); });
  else fx('choked', () => { audio.tone(147,.5,.07,'triangle',-30); audio.noise(.25,.05,500); }, () => { trauma = .7; });
  rec.end(s.status, { level: s.level, mode, endless: mode === 'endless', stars: n, time: Math.round(s.time * 10) / 10,
    night: Math.round(s.night * 10) / 10, cuts, weedCuts: s.weedCuts, ripe: s.arms.filter(a => a.ripe).length, arms: s.arms.length,
    wilted: s.flowers.filter(f => f.dead).length, nodes: s.nodes.filter(n => n.alive).length, score });
  wonAt = elapsed;
  reveal = elapsed + (won ? 1.2 : 1);
}
// A won bed leads on only with two stars (the daily bed leads nowhere).
const through = () => s.status === 'won' && mode !== 'daily' && (stars(s) >= 2 || (mode === 'bed' && (garden.unlocked > s.level || garden.stars[s.level] >= 2)));
function result() {
  const won = s.status === 'won', last = s.level === BEDS && mode === 'bed', n = stars(s);
  setText('resultTitle', t(won ? (last && n >= 2 ? 'bloomed' : 'reached') : s.status));
  el('finishIcon').setAttribute('href', won ? (s.arms.length ? '#i-grapes' : '#i-window') : s.status === 'dawn' ? '#i-lamp' : '#i-cut');
  el('starRow').innerHTML = won ? starRow(n) : '';
  el('starRow').classList.toggle('eased', !!s.gentle);
  el('starRow').setAttribute('aria-label', won ? t('starsLabel', { n }) : '');
  const kept = s.arms.every(a => a.ripe) && s.flowers.every(f => !f.dead);
  // How far ahead of the moon's star, or how late: the third star is a time, so the card says the time.
  const gap = (Math.abs(s.mark - s.time) < .05 ? .1 : Math.abs(s.mark - s.time)).toFixed(1).replace('.', lang() === 'tr' ? ',' : '.');
  let line = won ? (n === 3 ? t('starAll') + ' · ' + t('aheadBy', { d: gap }) : kept ? t('starMoon') + ' · ' + t('lateBy', { d: gap }) : t('starTreasure')) : t(s.status === 'dawn' ? 'whyDawn' : 'whyChoked');
  if (mode === 'endless') line = t('endlessOver', { n: score, best: saved.best }) + (won ? '' : ' · ' + line);
  else if (won && last && n >= 2) line = t('allBeds') + ' · ' + t('total', { n: Object.values(garden.stars).reduce((a, b) => a + b, 0) });
  setText('outcome', line);
  const again = mode === 'endless' ? t('newArbour') : t('replant'), on = through();
  if (won && !on && mode !== 'daily') setText('outcome', (mode === 'endless' ? t('needTwoSpan') + ' ' : last ? '' : t('needTwo') + ' ') + (kept ? '' : t('starTreasure')) + (mode === 'endless' ? ' · ' + t('endlessOver', { n: score, best: saved.best }) : ''));
  // In the arbour the note stays for the whole run once one span was gentle: the count can pass Best without setting it.
  if (mode === 'endless' ? eased : s.gentle && won) el('outcome').textContent += ' · ' + t('gentleNote');
  if (!storageAvailable) el('outcome').textContent += ' ' + t('noStorage');   // after the line is final, so no branch drops it
  setText('next', on ? (last ? t('enterEndless') : t('next')) : again);
  el('replay').title = again;
  el('replay').setAttribute('aria-label', again);
  el('replay').hidden = !on || mode === 'endless';   // in the arbour it would end the run and its count; the pause card starts a new arbour
  dayButton.show(mode === 'daily' && dailyBest() >= 0);
  tomorrow('#result', { on: mode === 'daily', zone: lineZone(), day: playDay ?? '', lang });
  show('result');
}
function pause() {
  if (screen !== 'play') return;
  if (s.status !== 'growing') { result(); return; }
  menu();
}
// The pause card, from the bed or from a result card: the daily's and the arbour's cards had no way back to the beds.
function menu() {
  if (screen === 'pause') return;
  pauseText();
  buttons();
  show('pause');
}
const resume = () => { if (s.status !== 'growing' && reveal && elapsed >= reveal) result(); else show('play'); };
function pauseText() {
  setText('pausedBed', edition());
  setText('campaign', t(mode === 'bed' ? 'choose' : 'toGlasshouse'));
  setText('endless', mode === 'endless' ? t('newArbour') : t('endless') + '　∞');
  el('restart').hidden = mode === 'endless';   // in the arbour it would start a new arbour too; that button says so
  setText('daily', garden.daily?.date === today() ? t('dailyDone', { n: garden.daily.stars }) : t('daily'));
  setText('record', t('total', { n: Object.values(garden.stars).reduce((a, b) => a + b, 0) }) + ' · ' + t('record', { n: saved.best }));
}
function buttons() {
  document.body.dataset.look = saved.look;
  setText('ink', t(saved.look));
  setText('sound', t(saved.sound ? 'soundOn' : 'soundOff'));
  el('sound').setAttribute('aria-pressed', String(saved.sound));
  setText('music', t(musicOn ? 'musicOn' : 'musicOff'));
  el('music').setAttribute('aria-pressed', String(musicOn));
  setText('pace', t(set.get('pace') === 'calm' ? 'paceCalm' : 'paceBrisk'));
  setText('guide', t({ teach: 'guideTeach', always: 'guideAlways', off: 'guideOff' }[set.get('guide')]));
  el('rest').disabled = !!s?.restLocked;
  setText('rest', t(s?.restLocked ? 'restLocked' : set.get('rest') === 'long' ? 'restLong' : 'restClassic'));
  setText('weed', t(set.get('weed') === 'gentle' ? 'weedGentle' : 'weedClassic'));
  for (const b of el('beds').children) {
    const n = Number(b.dataset.level);
    b.disabled = n > garden.unlocked;
    b.lastElementChild.textContent = '★'.repeat(garden.stars[n] ?? 0);
  }
}
for (const sheet of document.querySelectorAll('.sheet, #result')) {
  // A release over a newly opened card still belongs to the gardening gesture.
  let pressed = null;
  sheet.addEventListener('pointerdown', e => { pressed = e.target.closest('button'); }, true);
  sheet.addEventListener('pointercancel', () => { pressed = null; }, true);
  sheet.addEventListener('click', e => {
    if (e.detail && e.target.closest('button') !== pressed) e.stopImmediatePropagation();
    pressed = null;
  }, true);
}
el('pauseButton').onclick = () => { if (screen === 'result') menu(); else pause(); };
el('resume').onclick = resume;
el('restart').onclick = () => { if (mode === 'endless') endless(); else begin(s.level, mode); };
el('endless').onclick = endless;
el('daily').onclick = () => begin(1, 'daily');
el('campaign').onclick = () => {
  if (mode !== 'bed') { begin(garden.level); return; }
  el('beds').hidden = !el('beds').hidden;
  buttons();
};
for (let level = 1; level <= BEDS; level++) {
  const b = document.createElement('button');
  b.innerHTML = `<span>${label(level)}</span><small></small>`;
  b.dataset.level = level;
  b.dataset.bed = level;
  b.onclick = () => begin(level);
  el('beds').append(b);
}
el('ink').onclick = () => {
  const from = saved.look;
  saved.look = saved.look === 'vesper' ? 'cobalt' : 'vesper';
  set.track('look', saved.look, from);
  save(); buttons(); paint();
};
el('sound').onclick = () => {
  saved.sound = !saved.sound;
  set.track('sound', saved.sound ? 'on' : 'off', saved.sound ? 'off' : 'on');
  save(); buttons();
};
el('music').onclick = () => {
  musicOn = !musicOn;
  set.track('music', musicOn ? 'on' : 'off', musicOn ? 'off' : 'on');
  write(musicKey, musicOn ? '1' : '0');
  buttons();
};
// Changes to pace and regrowth apply from the next bed.
el('pace').onclick = () => { set.set('pace', set.get('pace') === 'brisk' ? 'calm' : 'brisk'); buttons(); };
el('rest').onclick = () => { set.set('rest', set.get('rest') === 'classic' ? 'long' : 'classic'); buttons(); };
el('weed').onclick = () => { set.set('weed', set.get('weed') === 'classic' ? 'gentle' : 'classic'); buttons(); };
el('guide').onclick = () => { const v = ['teach', 'always', 'off']; set.set('guide', v[(v.indexOf(set.get('guide')) + 1) % 3]); buttons(); };
el('next').onclick = () => {
  if (!through()) { if (mode === 'endless') endless(); else begin(s.level, mode); }
  else if (s.level === BEDS && mode === 'bed') endless();
  else begin(s.level + 1, mode);
};
el('replay').onclick = () => { if (mode === 'endless') endless(); else begin(s.level, mode); };
onLeave(pause);

function point(e, r) {
  return { x: (e.clientX - r.left) * 360/r.width, y: (e.clientY - r.top) * 480/r.height };
}
function dragPoint(e) {
  const r = field.getBoundingClientRect();
  const before = gesture.bounds;
  if (Math.abs(r.left - before.left) > 1 || Math.abs(r.top - before.top) > 1 ||
      Math.abs(r.width - before.width) > 1 || Math.abs(r.height - before.height) > 1) {
    // Moving or resizing the glass can turn a stationary finger into a flick.
    gesture = null;
    pad.drop();
    return null;
  }
  return point(e, r);
}
const place = p => aim(s, p.x, p.y);
// A lamp set down where it lights no tip is answered at once: a low tone, and the finger shows the carry without waiting.
function dark() {
  const own = s.tips.filter(tip => !tip.weed);
  if (!own.length || own.some(tip => sim.lightAt(s, tip) > 0)) return;
  g.idle = CUE.leadIdle;
  fx('dark', () => audio.tone(196,.16,.03,'sine'), () => bump(retryFlick ? '#goalMark' : '#frame'));
}
function begun() {
  if (started) return;
  started = true;
  fx('start', () => audio.tone(440,.14,.035,'sine'));
}
field.addEventListener('pointerdown', e => {
  if (screen !== 'play' || s.status !== 'growing' || pad.touch?.id !== e.pointerId) return;
  // A quick retry can land during the previous miss's scale pulse. Measure the stationary glass.
  el('frame').classList.remove('kit-bump');
  const r = field.getBoundingClientRect();
  const p = point(e, r);
  // A wrapped warning shrinking to one line re-centres the glass and dragPoint rejects the stroke.
  el('goal').style.minHeight = el('goal').getBoundingClientRect().height + 'px';
  keyboard = false; retryFlick = null;
  gesture = { id:e.pointerId, p, at:e.timeStamp, lamp:{...s.lamp}, bounds:r, idle:g.idle };
  if (!started) rec.event('touch', { x: Math.round(p.x), y: Math.round(p.y) });
  g.idle = 0; begun(); place(p);
  fx('lamp', () => audio.tone(523 + (425 - s.lamp.y) * .6, .09, .02, 'sine'));
});
field.addEventListener('pointermove', e => {
  if (gesture?.id !== e.pointerId || screen !== 'play' || s.status !== 'growing') return;
  const p = dragPoint(e);
  if (p) { place(p); g.idle = 0; if (e.timeStamp - gesture.at > 320) lampAt = { ...s.lamp }; }
});
function cut(a, b) {
  const n = prune(s,a.x,a.y,b.x,b.y);
  if (!n) return false;
  cuts++; snip = { a,b, at:elapsed };
  const weed = s.lastCut.weed > 0;
  if (weed) learnedCut = true;
  fx(weed ? 'cut-weed' : 'cut', () => { audio.noise(.07,.065,2900); if (weed) audio.tone(110 + 30 * s.anger,.18,.05,'sawtooth',-40); },
    () => { trauma = Math.min(1, trauma + .2 + n * .02); });
  rec.event('cut', { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2), followed: !!shown && shown.kind === 'flick',
    weed: s.lastCut.weed, vine: s.lastCut.vine, anger: Math.round(s.anger * 100) / 100, shade: s.flowers.map(f => Math.round(f.shade * 100) / 100) });
  return true;
}
field.addEventListener('pointerup', e => {
  if (gesture?.id !== e.pointerId) return;
  const {p,at,lamp,idle} = gesture, end = dragPoint(e);
  gesture = null;
  // The recording notice leaves once the first gesture is over, so the glass never moves under a finger.
  el('notice').classList.add('gone');
  if (!end || screen !== 'play' || s.status !== 'growing') return;
  const slow = e.timeStamp - at > 320, length = Math.hypot(end.x-p.x,end.y-p.y);
  if (!slow && length >= 30 && cut(p,end)) {
    aim(s,lamp.x,lamp.y); afterCut(g, idle);
  } else {
    if (s.roots.length && length > 0 && (slow || length < 30) && sim.previewCut(s,p.x,p.y,end.x,end.y).weed)
      retryFlick = { label: slow ? 'flickFaster' : 'flickFarther', until: elapsed + 2 };
    place(end); dark();
  }
});
// A press anywhere beside the bed is answered: the bed pulses and the finger starts over, so the next press lands on
// the glass.
document.addEventListener('pointerdown', e => {
  if (screen !== 'play' || e.target.closest?.('canvas, button, a, input, label')) return;
  fx('beside', () => audio.tone(392,.12,.03,'sine'), () => bump('#frame'));
  cueAt = elapsed;
  if (!started) rec.event('beside', {});
});
for (const type of ['pointercancel','lostpointercapture']) field.addEventListener(type, e => {
  if (gesture?.id === e.pointerId) gesture = null;
});
window.addEventListener('keydown', e => {
  if (isPauseKey(e)) {
    if (screen === 'pause') resume(); else if (screen === 'result') menu(); else pause();
    e.preventDefault(); return;
  }
  if (screen !== 'play' || s.status !== 'growing') return;
  const idle = g.idle; g.idle = 0;
  const p = s.lamp, keys = { ArrowLeft:[-14,0], ArrowRight:[14,0], ArrowUp:[0,-14], ArrowDown:[0,14] };
  if (keys[e.key] || e.key.toLowerCase() === 'x') { keyboard = true; retryFlick = null; }
  if (keys[e.key]) {
    const [dx,dy] = keys[e.key]; place({x:p.x+dx,y:p.y+dy}); begun(); el('notice').classList.add('gone'); e.preventDefault();
  } else if (e.key.toLowerCase() === 'x') {
    // Across the lamp first, then wider, then down through it, so a stem beside the lamp or running sideways is cut too; a
    // miss still draws the slash (2026-12-15 playtest: X missed at 15 to 40 px from the stem with nothing shown).
    const tries = [[23,0],[CUT_REACH,0],[0,30]].map(([dx,dy]) => [{x:p.x-dx,y:p.y-dy},{x:p.x+dx,y:p.y+dy}]);
    // Then across the nearest bindweed the slash could reach: one above, below or diagonal to the lamp was missed.
    const near = s.nodes.filter(n => n.weed && n.alive && s.nodes[n.parent]?.alive).map(n => { const q = s.nodes[n.parent], m = {x:(n.x+q.x)/2,y:(n.y+q.y)/2}; return { m, d:Math.hypot(m.x-p.x,m.y-p.y), l:Math.hypot(n.x-q.x,n.y-q.y) || 1, n, q }; })
      .filter(w => w.d <= CUT_REACH).sort((a,b) => a.d-b.d);
    for (const w of near.slice(0,4)) { const ux = -(w.n.y-w.q.y)/w.l*11, uy = (w.n.x-w.q.x)/w.l*11; tries.push([{x:w.m.x-ux,y:w.m.y-uy},{x:w.m.x+ux,y:w.m.y+uy}]); }
    if (tries.some(([a,b]) => cut(a,b))) afterCut(g, idle); else { const [a,b] = tries[1]; snip = { a,b, at:elapsed, missed:true }; rec.event('cut-missed', { x:Math.round(p.x), y:Math.round(p.y) }); }
    begun(); el('notice').classList.add('gone'); e.preventDefault();
  }
});
const help = hint(field, {
  kind:'tap', key:'night-vine:hint', when:() => screen === 'play' && !started && set.get('guide') !== 'off',
  played: old.unlocked > 1, delay:3100, look:'hand', label:t('tapHint')
});
// The first-time help (kit/hint.js) taps where the lamp should go first; while it shows, the bed's own finger waits.
const helpPending = () => !!document.querySelector('#frame .kit-hint.on');
function paint() {
  const width = Math.max(1,Math.round(field.clientWidth * Math.min(devicePixelRatio,2)));
  const height = Math.round(width * 4/3);
  if (field.width !== width || field.height !== height) { field.width = width; field.height = height; }
  const still = reducedMotion.matches, k = still ? 0 : shake(trauma) * 5;
  ctx.setTransform(width/360,0,0,height/480,k * Math.sin(elapsed * 61) * width/360,k * Math.cos(elapsed * 47) * height/480);
  draw(ctx,s,elapsed,{reduced:still,started,look:saved.look,lamp:keyboard ? s.lamp : lampAt});
  if (keyboard && s.status === 'growing') ring(ctx, s.lamp.x, s.lamp.y, CUT_REACH);
  if (s.status === 'growing' && started) {
    // Bindweed within 90 units of the window: a rose ring closes on it, tighter and quicker as it nears.
    const d = weedGap();
    if (d < 90) {
      const u = 1 - d / 90, beat = still ? .5 : (elapsed * (1.2 + 2.4 * u)) % 1;
      ctx.save(); ctx.strokeStyle = `rgba(240,120,150,${(.35 + .5 * u) * (still ? 1 : 1 - beat * .7)})`; ctx.lineWidth = 1.6 + 1.4 * u;
      ctx.beginPath(); ctx.arc(s.window.x, s.window.y, 26 + (still ? 4 : 14 * (1 - beat)), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }
  for (const b of bits) {
    ctx.globalAlpha = Math.max(0, 1 - b.age / b.life);
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r, b.r * (b.round ? 1 : .55), b.spin, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (snip && elapsed-snip.at < .4) {
    ctx.save();
    ctx.globalAlpha = Math.max(0,1-(elapsed-snip.at)/.4);
    ctx.lineWidth = 2.2; ctx.strokeStyle = '#fff5c7';
    ctx.beginPath(); ctx.moveTo(snip.a.x,snip.a.y); ctx.lineTo(snip.b.x,snip.b.y); ctx.stroke();
    ctx.restore();
  }
  if (s.status !== 'growing') beat(elapsed - wonAt);
  else if (shown && screen === 'play') finger(shown, elapsed - cueAt);
}
// The pointing hand of kit/hint.js, fingertip at (16.5, 3), drawn on the bed in field units.
const HAND = [[12,1,9,32,4.5],[20,17,8.5,17,4.25],[27.5,20,8,15,4],[8,25,28,26,9]];
const NO_HAND = new URLSearchParams(location.search).get('hint') === '0'; // as in kit/hint.js
function hand(x, y, press) {
  if (NO_HAND) return;
  const lift = 18 * (1 - press);
  ctx.save();
  ctx.translate(x - 16.5 * .8 + lift * .4, y - 3 * .8 + lift); ctx.scale(.8, .8);
  ctx.shadowColor = '#000c'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#ffffffeb';
  for (const [rx, ry, w, h, r] of HAND) { ctx.beginPath(); ctx.roundRect(rx, ry, w, h, r); ctx.fill(); }
  ctx.translate(6, 40); ctx.rotate(-32 * Math.PI / 180);
  ctx.beginPath(); ctx.roundRect(-4, -13, 8, 17, 4); ctx.fill();
  ctx.restore();
}
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
// The bed's own finger: a drag that carries the lamp ahead of the vine, a tap on a bunch to ripen, or a quick flick
// across a stem.
function finger(c, age) {
  const still = reducedMotion.matches;
  ctx.save();
  ctx.globalAlpha = Math.min(1, age / .3);
  if (c.kind === 'tap') {
    const u = still ? .5 : (age % 1.7) / 1.7;
    const press = still ? 1 : u < .3 ? ease(u / .3) : u < .45 ? 1 : 1 - ease((u - .45) / .2);
    const ring = still ? .3 : Math.max(0, (u - .3) / .5);
    ctx.lineWidth = 2.5; ctx.strokeStyle = `rgba(255,255,255,${.85 * (1 - ring)})`;
    ctx.beginPath(); ctx.arc(c.at.x, c.at.y, 12 + 22 * ring, 0, Math.PI * 2); ctx.stroke();
    hand(c.at.x, c.at.y, press);
  } else {
    // A lead is a slow carry; a flick is quick and ends in a burst where the stem parts.
    const lead = c.kind === 'lead', period = lead ? 2.3 : 1.9, u = still ? .7 : (age % period) / period;
    const go = still ? 1 : ease((u - (lead ? .2 : .3)) / (lead ? .55 : .14)), press = still ? 1 : u < .2 ? ease(u / .2) : u < .85 ? 1 : 1 - ease((u - .85) / .12);
    const x = c.from.x + (c.to.x - c.from.x) * go, y = c.from.y + (c.to.y - c.from.y) * go;
    ctx.setLineDash([3, 5]); ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff70';
    ctx.beginPath(); ctx.moveTo(c.from.x, c.from.y); ctx.lineTo(c.to.x, c.to.y); ctx.stroke();
    ctx.setLineDash([]); ctx.lineWidth = 3.2; ctx.strokeStyle = '#fff5c7';
    ctx.beginPath(); ctx.moveTo(c.from.x, c.from.y); ctx.lineTo(x, y); ctx.stroke();
    if (lead) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 26);
      glow.addColorStop(0, 'rgba(255,230,160,.55)'); glow.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = glow; ctx.fillRect(x - 26, y - 26, 52, 52);
    } else if (go >= 1 && u < .8) {
      const mx = (c.from.x + c.to.x) / 2, my = (c.from.y + c.to.y) / 2;
      ctx.strokeStyle = '#ffe4a6'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + .3;
        ctx.beginPath(); ctx.moveTo(mx + Math.cos(a) * 6, my + Math.sin(a) * 6); ctx.lineTo(mx + Math.cos(a) * 11, my + Math.sin(a) * 11); ctx.stroke();
      }
    }
    hand(x, y, press);
  }
  ctx.restore();
}
// The end of a bed: the window throws light across the glass; dawn pales the glass, a choked bed goes dark.
function beat(age) {
  const u = Math.min(1, age / 1.1);
  ctx.save();
  if (s.status === 'won') {
    const w = s.window, last = s.level === BEDS && mode === 'bed';
    const r = 30 + (last ? 420 : 160) * ease(u);
    const glow = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, r);
    glow.addColorStop(0, `rgba(255,236,180,${.55 * (1 - u * .4)})`); glow.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, 360, 480);
    ctx.strokeStyle = `rgba(255,240,200,${.8 * (1 - u)})`; ctx.lineWidth = 1.5;
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8 + age * .4, d = 26 + 70 * ease(u);
      ctx.beginPath(); ctx.moveTo(w.x + Math.cos(a) * d * .6, w.y + Math.sin(a) * d * .6); ctx.lineTo(w.x + Math.cos(a) * d, w.y + Math.sin(a) * d); ctx.stroke();
    }
    for (const a of s.arms) {
      ctx.fillStyle = `rgba(255,230,190,${.9 * (1 - u)})`;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(a.x + Math.cos(i * 1.3 + age * 3) * 14 * u, a.y + 18 - 30 * u + Math.sin(i * 2.1) * 6, 1.6, 0, Math.PI * 2); ctx.fill(); }
    }
    if (last) for (let i = 0; i < 26; i++) {
      const px = (i * 53 % 360) + Math.sin(age * 1.3 + i) * 10, py = 470 - ((age * 60 + i * 37) % 470);
      ctx.fillStyle = i % 2 ? '#f2c4b3cc' : '#fff0c4cc';
      ctx.beginPath(); ctx.ellipse(px, py, 3, 1.8, i + age, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.fillStyle = s.status === 'dawn' ? `rgba(238,214,190,${.38 * ease(u)})` : `rgba(16,18,30,${.5 * ease(u)})`; ctx.fillRect(0, 0, 360, 480);
  }
  ctx.restore();
}
// Which finger to show (the Guide setting). 'teach', the default: on the campaign's first seven beds until each is
// won once, and anywhere after eight seconds with nothing growing. 'always': everywhere. 'off': never.
// The plan is worked out four times a second; the finger stays put while the goal holds.
function steer(dt) {
  if (s.status !== 'growing') { shown = null; return; }
  // A daily link can bypass bed 3. Remember an actual bindweed cut only for this page visit.
  const teachWeed = mode === 'daily' && !learnedCut;
  const plan = guide(s, g, dt, elapsed, { started, teachWeed });
  const how = set.get('guide'), learning = mode === 'bed' && !garden.stars[s.level] && (s.level <= 7 || !Object.keys(garden.stars).length);
  const stuck = g.idle >= 8 && !(leader(s)?.lit > 0);
  const next = plan && how !== 'off' && (how === 'always' || learning || (teachWeed && plan.why === 'weed') || stuck) && !helpPending() ? plan : null;
  const key = !next ? '' : next.kind === 'flick' ? 'flick' + next.why + Math.round(next.from.x / 60) + ':' + Math.round(next.from.y / 60) : next.kind + Math.round(next.at.x / 24) + ':' + Math.round(next.at.y / 24);
  if (key !== cueKey) {
    cueKey = key; cueAt = elapsed; shown = next;
    if (next) rec.event('cue', { kind: next.kind, why: next.why });
  } else if (next && next.kind === 'flick') shown = shown ?? next;
}
// What changed on the bed since the last frame, answered with sound and falling bits.
const watch = () => ({ nodes: s.nodes.length, alive: s.nodes.filter(n => n.alive).length, grips: s.arms.filter(a => a.grip >= 0).length,
  ripe: s.arms.filter(a => a.ripe).length, choked: s.arms.filter(a => a.choked >= 0).length, dead: s.flowers.filter(f => f.dead).length,
  cold: !!leader(s)?.cold, checked: s.nodes.map(n => n.alive), near: weedNear(), late: s.time > s.mark, dusk: s.night - s.time < 4 ? s.night - s.time < 2 ? 2 : 1 : 0 });
// How close the nearest awake bindweed tip is to the window: 0 far, 1 within 90 units, 2 within 45. Drawn and sounded, never a rule.
const weedGap = () => Math.min(Infinity, ...s.tips.filter(tip => tip.weed && tip.sleep <= 0).map(tip => Math.hypot(tip.x - s.window.x, tip.y - s.window.y)));
function weedNear() { const d = weedGap(); return d < 45 ? 2 : d < 90 ? 1 : 0; }
function scatter(x, y, n, color, { up = 0, round = false, r = 2.4, life = .9 } = {}) {
  if (reducedMotion.matches) return;
  for (let i = 0; i < n && bits.length < 160; i++) {
    const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * 50;
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, r: r * (.6 + Math.random() * .8), spin: a, color, round, age: 0, life: life * (.7 + Math.random() * .6) });
  }
}
function answer() {
  const now = watch();
  for (let i = seen.nodes; i < now.nodes; i++) {
    const n = s.nodes[i];
    if (n.weed) continue;
    scatter(n.x, n.y, 2, '#fff3c4', { round: true, r: 1.3, life: .5 });
    if (elapsed - lastPluck > .09) { lastPluck = elapsed; fx('grow', () => audio.tone(330 + (440 - n.y) * 1.1, .07, .014, 'triangle')); }
  }
  if (now.alive < seen.alive) s.nodes.forEach((n, i) => {
    if (!n.alive && seen.checked[i]) scatter(n.x, n.y, n.leaf ? 2 : 1, n.weed ? '#8e3f5f' : '#7fa873', { up: -30, r: 3.4, life: 1.1 });
  });
  if (now.grips > seen.grips) fx('grip', () => audio.tone(494,.16,.035,'triangle'), () => bump('#steps'));
  if (now.ripe > seen.ripe) fx('ripe', () => { audio.tone(659,.22,.05,'sine'); audio.tone(988,.3,.03,'sine'); }, () => {
    for (const a of s.arms) if (a.ripe) scatter(a.x, a.y + 20, 5, '#e8a9bd', { up: 40, round: true, r: 2 });
    bump('#steps');
  });
  if (now.choked > seen.choked) fx('arm-choked', () => audio.tone(131,.3,.06,'sawtooth',-20), () => { trauma = Math.min(1, trauma + .35); bump('#steps'); });
  if (now.dead > seen.dead) fx('wilt', () => audio.tone(196,.45,.06,'sine',-25), () => bump('#steps'));
  if (now.cold && !seen.cold) fx('frost', () => audio.noise(.16,.03,5200));
  if (s.status === 'growing') {
    // Warnings (2026-12-22): bindweed closing on the window, the moon passing its star, the last seconds before dawn.
    if (now.near > seen.near) { const f = now.near === 2 ? 208 : 156; fx('weed-near', () => { audio.tone(f,.12,.045,'sawtooth',-12); setTimeout(() => audio.tone(f * 1.06,.12,.03,'sawtooth',-12), 140); }); }
    if (now.late && !seen.late && sim.thirdStarOpen(s)) fx('moon-star', () => audio.tone(784,.3,.03,'sine',-200), () => scatter(26 + 308 * s.mark / s.night, 453, 7, '#ffe7a4', { up: 30, round: true, r: 1.6, life: .8 }));
    if (now.dusk > seen.dusk) fx('dawn-near', () => { audio.tone(1568,.07,.022,'sine',120); setTimeout(() => audio.tone(1865,.09,.02,'sine',160), 110); });
  }
  seen = now;
}
function frame(now) {
  const dt = previous === null ? 0 : Math.min(.2,(now-previous)/1000);
  previous = now;
  if (song && songFor !== s) { songFor = s; song.start(s.seed); } // each bed its own tune, from its seed
  song?.set({ on: musicOn && saved.sound && screen === 'play' && started && s.status === 'growing', ...mood(s) });
  if (screen === 'play') {
    elapsed += dt;
    if (started && s.status === 'growing') {
      debt += dt;
      while (debt >= 1/30 && s.status === 'growing') {
        tick(s); debt -= 1/30;
        noteProgress();
        if (s.status !== 'growing') markOutcome();
      }
    }
    answer();
    listen();
    steer(dt);
    lampAt = gesture && now - gesture.at > 320 ? { ...s.lamp } : { x: follow(lampAt.x, s.lamp.x, dt, 22), y: follow(lampAt.y, s.lamp.y, dt, 22) };
    trauma = cool(trauma, dt, 1.6);
    for (const b of bits) { b.age += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 150 * dt; b.spin += dt * 3; }
    bits = bits.filter(b => b.age < b.life);
    if (elapsed-lastDraw >= 1/30 || lastDraw < 0) {
      paint(); objective(); lastDraw = elapsed;
    }
    if (reveal && elapsed >= reveal) result();
  } else if (screen === 'result' && !reducedMotion.matches) {
    elapsed += dt;
    if (elapsed-lastDraw >= 1/18) { paint(); lastDraw = elapsed; }
  }
  requestAnimationFrame(frame);
}
// With the music on, each step of the bed (a tendril caught, a bunch ripe, the window) and each cut since the last frame
// plays the next note of the bed's tune; a cut that drops a tendril is a note not played; a lost flower or a lost bed
// thins the music. With it on and the tune's queue full, a pitch from the chord.
function listen() {
  const h = heard(heardFrom, s, cuts);
  heardFrom = counts(s, cuts);
  if (musicOn && song) for (let i = 0; i < h.notes; i++) if (!song.ember() && song.state.on) audio.tone(song.chime(i), .3, .03, 'sine');
  for (let i = 0; i < h.misses; i++) song?.miss();
  for (let i = 0; i < h.blows; i++) song?.hit();
}
// A few choices that matter, for the lab: a tendril catching, a bunch ripening, the window reached.
function noteProgress() {
  const grips = s.arms.filter(a => a.grip >= 0).length, ripe = s.arms.filter(a => a.ripe).length;
  if (grips > tally.grips) rec.event('grip', { n: grips });
  if (ripe > tally.ripe) rec.event('ripe', { n: ripe });
  if (s.window.reached && !tally.window) rec.event('window', { t: Math.round(s.time * 10) / 10 });
  Object.assign(tally, { grips, ripe, window: s.window.reached });
}
// Recording notice on the bed before the first touch; its switch on the pause card. Words follow the language.
const notice = rec.notice(el('notice'));
const recordToggle = rec.toggle(el('recordSlot'));
function recordText() {
  const box = recordToggle?.querySelector('input');
  // The plain notice only: a styled one (?notice=b, quiet) has no link of its own and is drawn by the kit in the language.
  if (notice?.querySelector('a') && !notice.dataset.style) {
    notice.firstChild.data = t(box && !box.checked ? 'recordingOff' : 'recordingOn') + ' ';
    notice.querySelector('a').textContent = t('privacy');
  }
  if (recordToggle) recordToggle.lastChild.data = ' ' + t('recordingToggle');
}
recordToggle?.querySelector('input').addEventListener('change', recordText);
addEventListener('storage', recordText);
function translatePage() {
  document.title = t('title');
  keyTip.update();
  apply();
  for (const b of el('beds').children) b.setAttribute('aria-label', t('bed', { n: b.dataset.bed }));
  for (const b of document.querySelectorAll('.language')) { langLabel(b, lang(), { globe: false }); b.prepend(document.getElementById('languageIcon').content.firstElementChild.cloneNode(true)); }
  document.getElementById('notes-button')?.setAttribute('aria-label', t('notes'));
  const words = document.querySelector('.kit-hint .label');
  if (words) words.textContent = t('tapHint');
  recordText(); buttons(); pauseText(); setText('edition', edition());
  stepsKey = ''; objective();
  if (screen === 'result') result();
}
for (const id of ['langBoard', 'langPause']) {
  const b = el(id);
  b.addEventListener('click', () => {
    setLang(lang() === 'en' ? 'tr' : 'en');
    // An explicit ?lang= in the address follows the choice, so a reload keeps it.
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) { url.searchParams.set('lang', lang()); history.replaceState(history.state, '', url); }
    rec.event('language', { lang: lang() });
    translatePage();
  });
}
document.addEventListener('DOMContentLoaded', () => document.getElementById('notes-button')?.setAttribute('aria-label', t('notes')), { once: true });
window.vineState = () => structuredClone({
  screen,started,time:s.time,level:s.level,endless:mode === 'endless',mode,score,cuts,status:s.status,stars:stars(s),
  night:s.night,mark:s.mark,par:s.par,anger:s.anger,weedCuts:s.weedCuts,frost:s.frost,kind:s.kind,
  lamp:s.lamp,window:s.window,arms:s.arms,flowers:s.flowers,nodes:s.nodes,tips:s.tips,
  best:saved.best,unlocked:garden.unlocked,garden,lang:lang(),cue:shown,settings:set.snapshot(),
  recording:rec.on, music: musicOn
});
window.vineFx = () => fxLog();
window.vineMusic = () => song && { ...song.melody, on: song.state.on, step: song.step, notes: song.log.length, kinds: song.log.map(l => l.kind) }; // read by the phone check
buttons();
// One run at load: the nightly link starts the daily, not the campaign bed first (that left a campaign run as 'left').
if (new URLSearchParams(location.search).get('daily') === '1') el('daily').click(); else begin(garden.level);
translatePage();
requestAnimationFrame(frame);
