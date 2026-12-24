import { create, step, dropThread, dailySeed, stars, mulberry, asleep, DT, W as FW, H as FH, LX, LY, JAR, NIGHT, NIGHTS, MAXC, FLY, MOTH, GOLD, ORB, ORB_R, THORN, NOTICE, CLOSE, MIN_RING, STILL_RINGS, STILL_STARS, stillSeed, stillStars } from './sim.js';
import { blank, tally, earned, challenge, CHALLENGES, TOTAL } from './challenges.js';
import { settings } from '../../kit/settings.js';
import { readJson, writeJson } from '../../kit/save.js';
import { home } from '../../kit/home.js';
import { shareImage } from '../../kit/share.js';
import { withSrc } from '../../kit/friend.js';
import { feedback } from '../../kit/fx.js';
import { sound } from '../../kit/audio.js';
import { onLeave, isPauseKey, onControl, slowPace } from '../../kit/pause.js';
import { keyBoard, keyFocus, keyAssist, resultCard, arrow, ring } from '../../kit/keys.js';
import { playZoom } from '../../kit/zoom.js';
import { screens } from '../../kit/screens.js';
import { hint } from '../../kit/hint.js';
import { lab } from '../../kit/lab.js';
import { t, lang, apply, setLang, num, dateLabel } from './words.js';
import { askedDay } from '../../kit/seed.js';

const word = t; // for drawing functions whose own `t` is the time
playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const $ = id => document.getElementById(id);
const canvas = $('c'), g = canvas.getContext('2d');
const query = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEY = 'ring:v1';
const stored = readJson(KEY, null), played = stored !== null;
const save = { v: 1, sound: true, nights: 0, dawns: 0, best: 0, bestRing: 0, endless: false, endlessBest: 0, daily: {}, ...(stored || {}) };
const persist = () => writeJson(KEY, save);
const today = askedDay(query.get('date'));
const practiceLevel = Math.max(0, Math.min(NIGHT, Number(query.get('level')) | 0));
// Nights 2 and 3 have their own key; ring:v1 keeps its shape. A player who already saw dawn on night 1 finds night 2 open.
// save.best stays the best of night 1; best[1] and best[2] are the later nights.
const NKEY = 'ring:nights', NIGHTN = NIGHTS.length, OPEN = 4;
const nsaved = readJson(NKEY, null);
const nights = { v: 1, open: save.dawns > 0 ? 2 : 1, pick: 0, best: [0, 0, 0], ...(nsaved && typeof nsaved === 'object' ? nsaved : {}) };
nights.open = Math.max(1, Math.min(NIGHTN, nights.open | 0)); nights.pick = Math.max(0, Math.min(nights.open - 1, nights.pick | 0));
if (!Array.isArray(nights.best)) nights.best = [0, 0, 0];
const persistNights = () => writeJson(NKEY, nights);
const practiceNight = Math.max(0, Math.min(NIGHTN, Number(query.get('night')) | 0)) - 1;
// The page plays with fair moths (a moth hovers a moment before it chases) and relight (a full jar relights one wick).
// ?v=b plays without lift (2026-11-26), to compare: a lift closes a ring only near the thread's tail, as before.
const BASE = { fair: true, relight: true };
// Challenges earned (one per level of each night) and the still meadow have their own keys; ring:v1 and ring:nights keep their shape.
const CKEY = 'ring:challenges', SKEY = 'ring:still';
const csaved = readJson(CKEY, null), got = csaved && typeof csaved.got === 'object' && csaved.got ? csaved.got : {};
const ssaved = readJson(SKEY, null), still = { v: 1, at: 1, best: {}, ...(ssaved && typeof ssaved === 'object' ? ssaved : {}) };
still.at = Math.max(1, Math.min(9999, still.at | 0)); if (!still.best || typeof still.best !== 'object') still.best = {};
const gotIn = n => CHALLENGES[n].reduce((k, _, l) => k + (got[`${n + 1}-${l + 1}`] ? 1 : 0), 0);
const snd = sound({ on: () => save.sound });
const { fx, bump, log: fxLog } = feedback({ canSound: () => save.sound, size: 1000 });

const COLOR = ['#ffa443', '#5fe3b0', '#ff7fc0', '#fff07a'];
const CORE = ['#fff1d6', '#eafff6', '#ffeaf6', '#ffffff'];

// Layout: a band at the top for jars, wicks and pause; the field below, scaled to fit.
const keyRoom = keyAssist() ? 60 : 0; // Up to three lines below the meadow, including when ? brings them back.
let VW = 0, VH = 0, dpr = 1, sc = 1, ox = 0, oy = 0, safeTop = 0, safeBottom = 0, band = 64;
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;left:0;top:0;width:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none';
document.body.append(probe);
let back = null, dawnTint = null;
const sprites = [], glowSprite = document.createElement('canvas');
function sprite(color, core, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), h = size / 2, gr = x.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, core); gr.addColorStop(0.12, core); gr.addColorStop(0.25, color); gr.addColorStop(0.55, color + '44'); gr.addColorStop(1, color + '00');
  x.fillStyle = gr; x.fillRect(0, 0, size, size);
  return c;
}
for (let k = 0; k < 4; k++) sprites.push(sprite(COLOR[k], CORE[k], 64));
const headSprite = sprite('#ffd9a0', '#ffffff', 64);
{
  glowSprite.width = glowSprite.height = 128;
  const x = glowSprite.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, '#ffd28aaa'); gr.addColorStop(0.3, '#ff9a3c44'); gr.addColorStop(1, '#ff9a3c00');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
}
function layout() {
  VW = innerWidth; VH = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(VW * dpr); canvas.height = Math.round(VH * dpr);
  const cs = getComputedStyle(probe); safeTop = parseFloat(cs.paddingTop) || 0; safeBottom = parseFloat(cs.paddingBottom) || 0;
  band = safeTop + 62;
  const room = VH - band - safeBottom - keyRoom - 6;
  sc = Math.min(VW / FW, room / FH); ox = (VW - FW * sc) / 2; oy = band + Math.max(0, (room - FH * sc) * 0.3);
  paintBack();
}
// The meadow behind everything is painted once per resize.
function paintBack() {
  back = document.createElement('canvas'); back.width = canvas.width; back.height = canvas.height;
  const b = back.getContext('2d'); b.scale(dpr, dpr);
  const sky = b.createLinearGradient(0, 0, 0, VH);
  sky.addColorStop(0, '#05070f'); sky.addColorStop(0.55, '#081320'); sky.addColorStop(1, '#0b1a17');
  b.fillStyle = sky; b.fillRect(0, 0, VW, VH);
  let r = 7;
  const rand = () => mulberry(r++);
  for (let i = 0; i < 90; i++) { b.fillStyle = `rgba(255,240,220,${0.15 + rand() * 0.5})`; const z = rand() < 0.12 ? 1.6 : 1; b.fillRect(rand() * VW, rand() * VH * 0.5, z, z); }
  b.fillStyle = '#060d10';
  b.beginPath(); b.moveTo(0, VH * 0.42);
  for (let x = 0; x <= VW + 20; x += 20) b.lineTo(x, VH * 0.4 - 14 * Math.sin(x * 0.013) - 10 * rand());
  b.lineTo(VW, VH); b.lineTo(0, VH); b.fill();
  const meadow = b.createLinearGradient(0, VH * 0.4, 0, VH);
  meadow.addColorStop(0, '#08141400'); meadow.addColorStop(1, '#0d2219');
  b.fillStyle = meadow; b.fillRect(0, VH * 0.4, VW, VH * 0.6);
  b.strokeStyle = '#0f2a1e'; b.lineWidth = 1.4; b.lineCap = 'round';
  for (let i = 0; i < VW / 3; i++) {
    const x = rand() * VW, y = VH - rand() * 26 - safeBottom * 0.3, h = 12 + rand() * 30;
    b.beginPath(); b.moveTo(x, VH); b.quadraticCurveTo(x + 2, y, x + (rand() - 0.5) * 14, y - h); b.stroke();
  }
  dawnTint = g.createLinearGradient(0, VH, 0, 0);
  dawnTint.addColorStop(0, '#ff9a6c'); dawnTint.addColorStop(0.5, '#c06a8a55'); dawnTint.addColorStop(1, '#3a3a7000');
}
addEventListener('resize', layout); layout();

// Runs
let s = create(1, { start: 0 }), mode = 'menu', kind = 'night', night = 0, scored = false, acc = 0, last = performance.now(), endAt = 0, jarsSeen = 0;
const finger = { id: -1, down: false, lift: false, x: 0, y: 0 };
const show = screens(['menu', 'paused', 'end', 'orbCard', 'options'], name => {
  $('pause').classList.toggle('on', name === 'play');
  if (name === 'menu' || name === 'end') $('playStatus').textContent = '';
});
const endKeys = resultCard('end', () => mode === 'end' ? $('again') : null, { title: ['endTop', 'endTitle'], text: ['stars', 'endStats', 'endLine'] }); // kit/keys.js
// Play recording for the game lab: one run is one night, today's meadow, an endless meadow or a practice jar.
// Opened from the small games' home, the menu and end cards get the way back, and a finished run is reported there.
const rec = home(lab('ring', { lang, notice: 'b' }), { back: ['#menu > div', '#end > div'], lang });
slowPace(rec); // ?labPace, agent runs only
// Options (owner, 2026-11-27: choices ship as settings with today's behaviour as the default). 'still' and 'thread' make
// the game easier, so a run under either keeps no best, earns no challenge and is not today's scored meadow. 'close' is
// the 2026-11-26 lift rule and its old alternative, until now only ?v=b.
const set = settings('ring', { still: { values: ['off', 'on'], def: 'off' }, thread: { values: ['normal', 'long'], def: 'normal' }, close: { values: ['lift', 'cross'], def: 'lift' } }, { rec });
const rules = () => ({ ...BASE, lift: query.get('v') !== 'b' && set.get('close') === 'lift', still: set.get('still') === 'on' ? 3 : 0, threadScale: set.get('thread') === 'long' ? 1.5 : 1 });
let byKeys = false, easy = false, cst = blank(), runGot = [], stillN = 1;
const redrawSet = set.panel($('setPanel'), { label: id => t('set_' + id), name: (id, v) => t(`set_${id}_${v}`) });
let optsFrom = 'menu', optsOpen = false;
function openOpts(from) { optsFrom = from; optsOpen = true; $('optsNext').hidden = from !== 'paused'; redrawSet(); show('options'); }
$('opts').addEventListener('click', () => openOpts('menu'));
$('opts2').addEventListener('click', () => openOpts('paused'));
$('optsBack').addEventListener('click', () => { optsOpen = false; show(optsFrom); });
let running = false;
function recEnd(outcome, extra) { if (!running) return; running = false; rec.end(outcome, { kind, night: night + 1, score: s.score, level: s.level + 1, cleared: s.cleared, bestRing: s.bestRing, ...extra }); }
function begin(k) {
  recEnd('quit');
  kind = k; snd.unlock();
  night = k === 'night' ? nights.pick : k === 'practice' ? Math.max(0, practiceNight) : 0;
  const seed = k === 'daily' ? dailySeed(today) : (Math.random() * 4294967296) >>> 0;
  // The red orb (t1, 2026-12-18): its own single level, never part of a night, the daily or endless; nothing is saved.
  // Practice: ?level= plays one level, ?night= alone plays that whole night, open or not, without saving a score.
  const RULES = rules(); easy = (k !== 'still' && !!RULES.still) || RULES.threadScale !== 1 || set.get('close') !== 'lift'; runGot = []; byKeys = false; stillN = still.at;
  if (k === 'orb') s = create(seed, { ...RULES, orb: true, single: true });
  else if (k === 'still') s = create(stillSeed(stillN), { ...RULES, mode: 'still' });
  else if (k === 'practice' && practiceLevel) s = create(seed, { ...RULES, night, start: practiceLevel - 1, single: true });
  else if (k === 'practice') s = create(seed, { ...RULES, night });
  else s = create(seed, { ...RULES, night, mode: k === 'endless' ? 'endless' : 'night' });
  jarsSeen = 0; leftSaid = 0;
  scored = false;
  acc = 0; last = performance.now(); finger.down = false; finger.lift = false; finger.id = -1;
  effects.length = 0; pops.length = 0; banner = 0; flare = 0; shake = 0;
  for (let i = 0; i < NP; i++) pl[i] = 0;
  handle();
  mode = 'play'; show('play');
  running = true; rec.start({ ...set.snapshot(), kind, night: night + 1, level: s.level + 1, lang: lang(), ...(k === 'still' ? { meadow: stillN } : {}) });
}
function reserveDaily() {
  if (kind !== 'daily' || easy || save.daily[today]) return;
  Object.assign(save.daily, readJson(KEY, null)?.daily);
  if (save.daily[today]) return;
  scored = true;
  save.daily[today] = { score: 0, fills: [], stars: 0, ring: 0 };
  trimDaily();
  persist();
}
function trimDaily() { const keys = Object.keys(save.daily).sort(); while (keys.length > 40) delete save.daily[keys.shift()]; }
function pauseGame() {
  if (mode !== 'play') return;
  mode = 'paused'; finger.down = false; finger.lift = false; dropThread(s); snd.hold();
  pauseText();
  show('paused');
}
function pauseText() {
  const c = kind === 'night' && !easy ? challenge(night, s.level) : null;
  $('pauseGoal').textContent = c ? t(got[c.id] ? 'pauseGoalDone' : 'pauseGoal', { what: t('ch_' + c.kind, { n: num(c.n) }) }) : '';
  $('pauseLine').textContent = kind === 'still' ? t('pauseStill', { n: num(stillN), score: num(s.score) }) : kind === 'orb' ? t('pauseOrb', { score: num(s.score) }) : kind === 'endless' ? t('pauseEndless', { score: num(s.score) }) : kind === 'practice' ? t('pausePractice', { n: num(s.level + 1) }) : night ? t('pauseNightN', { night: num(night + 1), n: num(s.level + 1), total: num(NIGHT), score: num(s.score) }) : t('pauseNight', { n: num(s.level + 1), total: num(NIGHT), score: num(s.score) });
}
function resume() { if (mode !== 'paused') return; snd.release(); mode = 'play'; last = performance.now(); acc = 0; show('play'); }
function toMenu() { recEnd('quit'); snd.release(); mode = 'menu'; menuText(); show('menu'); }
onLeave(pauseGame);
addEventListener('keydown', e => { if (!isPauseKey(e)) return; if (e.key === 'Escape' && keyCancel()) return; if (optsOpen) { $('optsBack').click(); return; } if (mode === 'play') pauseGame(); else if (mode === 'paused') { resume(); canvas.focus({ preventScroll: true }); } });
$('pause').addEventListener('click', pauseGame);
$('resume').addEventListener('click', resume);
$('restart').addEventListener('click', () => { snd.release(); begin(kind === 'daily' ? 'night' : kind); });
$('toMenu').addEventListener('click', toMenu);
$('endMenu').addEventListener('click', toMenu);
$('again').addEventListener('click', () => begin(kind === 'daily' ? 'night' : kind));
const practising = practiceLevel > 0 || practiceNight >= 0;
$('play').addEventListener('click', () => begin(practising ? 'practice' : 'night'));
function pickNight(d) {
  const to = Math.max(0, Math.min(nights.open - 1, nights.pick + d));
  if (to === nights.pick) { fx('nightEdge', () => snd.tone(180, 0.08, 0.04, 'sine'), () => bump('#nightName')); return; }
  nights.pick = to; persistNights(); menuText();
  fx('night', () => snd.tone(523.25 + 130 * to, 0.12, 0.04, 'triangle'), () => bump('#nightName'));
}
$('nightPrev').addEventListener('click', () => pickNight(-1));
$('nightNext').addEventListener('click', () => pickNight(1));
$('daily').addEventListener('click', () => begin('daily'));
$('endless').addEventListener('click', () => { if (save.endless) begin('endless'); });
$('still').addEventListener('click', () => begin('still'));
function stillStep(d) { still.at = Math.max(1, Math.min(9999, stillN + d)); writeJson(SKEY, still); begin('still'); }
$('stillPrev').addEventListener('click', () => stillStep(-1));
$('stillNext').addEventListener('click', () => stillStep(1));
// The red orb's card: a short looping demo, then its level (t1's answer #334: a demo, then a level that uses the piece).
function openOrb() { recEnd('quit'); mode = 'orbCard'; demoT0 = performance.now(); show('orbCard'); }
$('orb').addEventListener('click', openOrb);
$('orbGo').addEventListener('click', () => begin('orb'));
$('orbBack').addEventListener('click', toMenu);
for (const id of ['sound', 'sound2']) $(id).addEventListener('click', () => { save.sound = !save.sound; persist(); soundText(); if (save.sound) snd.unlock(); });
function soundText() { for (const id of ['sound', 'sound2']) $(id).textContent = t(save.sound ? 'soundOn' : 'soundOff'); }
const keyTip = keyBoard(canvas, () => t('keys')); // the keys' line (kit/keys.js); the keys themselves are under Input
if (keyAssist()) document.querySelector('[data-i18n="introA"]').dataset.i18n = 'introKeys';
// Switching language redraws every piece of text the page owns, including the card in view and the words on the canvas.
function allText() {
  apply(); keyTip.update();
  document.title = t('title');
  for (const id of ['lang', 'lang2']) { $(id).textContent = t('otherLang'); $(id).lang = lang() === 'en' ? 'tr' : 'en'; }
  const words = document.querySelector('.kit-hint .label');
  if (words) words.textContent = t('hintLabel');
  menuText();
  if (mode === 'paused') pauseText();
  redrawSet();
}
for (const id of ['lang', 'lang2']) $(id).addEventListener('click', () => { setLang(lang() === 'en' ? 'tr' : 'en'); lastScore = -1; allText(); });
function menuText() {
  soundText();
  const d = save.daily[today];
  $('dailyNote').textContent = d ? t('dailyDone', { n: num(d.score) }) : t('dailyNew');
  $('endless').disabled = !save.endless;
  $('endlessNote').textContent = save.endless ? (save.endlessBest ? t('endlessBest', { n: num(save.endlessBest) }) : t('endlessOpen')) : t('endlessLocked');
  const pick = nights.pick, best = pick ? nights.best[pick] : save.best;
  $('best').textContent = best ? t(pick ? 'bestN' : 'best', { night: num(pick + 1), n: num(best), ring: num(save.bestRing) }) : '';
  $('play').textContent = practiceLevel ? t('practise', { n: num(practiceLevel) }) : practiceNight >= 0 ? t('practiseNight', { n: num(practiceNight + 1) }) : pick ? t('playNight', { n: num(pick + 1) }) : t('play');
  // The chooser shows once a second night is open; before that, one quiet line says how to open it.
  const many = nights.open > 1 && !practising;
  $('nights').hidden = !many;
  $('nightName').textContent = gotIn(pick) ? t('chNight', { n: num(pick + 1), open: num(nights.open), got: num(gotIn(pick)), of: num(NIGHT) }) : t('nightOf', { n: num(pick + 1), open: num(nights.open) });
  const sb = still.best[still.at] || 0;
  $('stillNote').textContent = sb ? t('stillNoteBest', { n: num(still.at), best: num(sb), stars: '★'.repeat(stillStars(sb)) }) : t('stillNote', { n: num(still.at) });
  $('nightPrev').disabled = pick === 0; $('nightNext').disabled = pick >= nights.open - 1;
  $('nightNote').textContent = practising || nights.open >= NIGHTN ? '' : t('nightLocked', { n: num(nights.open + 1), k: num(OPEN) });
}
allText();

// Input: one finger. The head is sampled once per sim step; a lift waits until a step has seen the last position.
const toFieldX = x => (x - ox) / sc, toFieldY = y => (y - oy) / sc;
canvas.addEventListener('pointerdown', e => {
  if (mode !== 'play' || s.phase === 'done' || finger.down) return;
  reserveDaily();
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  finger.id = e.pointerId; finger.down = true; finger.lift = false; finger.x = e.clientX; finger.y = e.clientY;
  snd.unlock();
  // Pen down: a soft spark. While the lamp rekindles after a ring the thread cannot start, and a dull tick says so.
  if (s.rekindle > 0) fx('rekindleWait', () => snd.tone(150, 0.08, 0.04, 'sine'), () => burst(e.clientX, e.clientY, 3, 5, 25, 0.3));
  else fx('penDown', () => snd.tone(880, 0.05, 0.015, 'sine'), () => burst(e.clientX, e.clientY, 4, 4, 35, 0.35));
});
canvas.addEventListener('pointermove', e => { if (e.pointerId === finger.id && finger.down && !finger.lift) { finger.x = e.clientX; finger.y = e.clientY; } });
const up = e => { if (e.pointerId === finger.id && finger.down) { finger.x = e.clientX; finger.y = e.clientY; finger.lift = true; } };
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', e => { if (e.pointerId === finger.id) { finger.down = false; finger.lift = false; finger.id = -1; dropThread(s); } });

// Keys: held arrows move a ring at a steady pace, Space or Enter puts the thread down there and lifts it, so the lasso is
// drawn as a slow finger draws it. Escape, pause or leaving the field drops an unfinished thread.
const keyRadius = 16, inset = keyRadius + 3 + 3; // Outer half-stroke and the canvas focus outline.
const kc = { x: innerWidth / 2, y: innerHeight / 2 }, held = new Set();
function placeCursor(x, y) {
  kc.x = Math.min(VW - inset, Math.max(inset, x));
  kc.y = Math.min(VH - safeBottom - keyRoom - inset, Math.max(band + inset, y));
  if (finger.id === -2 && finger.down && !finger.lift) { finger.x = kc.x; finger.y = kc.y; }
}
addEventListener('resize', () => placeCursor(kc.x, kc.y));
function keyCancel() { if (finger.id !== -2 || !finger.down) return false; finger.down = false; finger.lift = false; finger.id = -1; dropThread(s); return true; }
canvas.addEventListener('blur', () => { held.clear(); keyCancel(); });
addEventListener('keyup', e => held.delete(e.key));
addEventListener('keydown', e => {
  if (onControl(e) || e.target !== canvas || mode !== 'play' || isPauseKey(e) || e.altKey || e.ctrlKey || e.metaKey) return;
  if (arrow(e)) { e.preventDefault(); held.add(e.key); return; }
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault(); if (e.repeat) return;
  if (finger.id === -2 && finger.down) { finger.lift = true; return; }
  if (s.phase === 'done' || finger.down) return;
  reserveDaily(); snd.unlock();
  byKeys = true; finger.id = -2; finger.down = true; finger.lift = false; finger.x = kc.x; finger.y = kc.y;
  fx('penDown', () => snd.tone(880, 0.05, 0.015, 'sine'), () => burst(kc.x, kc.y, 4, 4, 35, 0.35));
});
function keyStep(dt) {
  if (mode !== 'play' || !held.size) return;
  let dx = 0, dy = 0; for (const k of held) { const a = arrow({ key: k }); if (a) { dx += a[0]; dy += a[1]; } }
  const v = 240 * dt / (Math.hypot(dx, dy) || 1);
  placeCursor(kc.x + dx * v, kc.y + dy * v);
}
// Every button answers with a click and a small bump.
document.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b) fx('button', () => snd.tone(1250, 0.025, 0.025, 'square'), () => bump(b)); }, true);
if (!keyAssist()) hint(canvas, { kind: 'hold-and-move', key: 'ring:hint', when: () => mode === 'play' && s.phase === 'play', played, label: t('hintLabel') });
allText();

// Effects: rare objects for rings, a fixed pool for particles.
const effects = [], pops = [];
const NP = 260, px = new Float32Array(NP), py = new Float32Array(NP), pvx = new Float32Array(NP), pvy = new Float32Array(NP), pl = new Float32Array(NP), pm = new Float32Array(NP), pc = new Uint8Array(NP);
let pNext = 0, banner = 0, bannerTitle = null, bannerTip = null, flare = 0, shake = 0, lastScore = -1, scoreText = '0';
function burst(x, y, n, col, speed, life) {
  if (calm) n = Math.ceil(n / 3);
  for (let k = 0; k < n; k++) {
    const i = pNext; pNext = (pNext + 1) % NP;
    const a = Math.random() * 6.283, v = speed * (0.3 + Math.random() * 0.7);
    px[i] = x; py[i] = y; pvx[i] = Math.cos(a) * v; pvy[i] = Math.sin(a) * v; pl[i] = pm[i] = life * (0.6 + Math.random() * 0.4); pc[i] = col;
  }
}
const PENTA = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568, 1760];
function chime(n) {
  const top = Math.min(PENTA.length - 1, n + 1), from = Math.max(0, top - Math.min(5, n));
  for (let k = from; k <= top; k++) setTimeout(() => { snd.tone(PENTA[k], 0.5, 0.05, 'sine'); snd.tone(PENTA[k] * 2, 0.3, 0.012, 'triangle'); }, (k - from) * 65);
}
const threadCopy = new Float32Array(1024);
let threadCopyN = 0;
function bannerHeading() {
  const title = t(...bannerTitle);
  return bannerTip[0] === 'missed' || kind === 'still' ? title : title + ' · ' + t('jarGoal', { n: num(s.target / JAR) });
}
// The level's challenge, for the banner and the pause card: only on a night, and not under an easier option.
function goalLine() {
  const c = kind === 'night' && !easy && bannerTip && bannerTip[0] !== 'missed' ? challenge(night, s.level) : null;
  return c ? `${got[c.id] ? '★' : '☆'} ${t('ch_' + c.kind, { n: num(c.n) })}` : '';
}
function showBanner(tip, duration) {
  bannerTip = tip; banner = duration;
  const goal = goalLine();
  $('playStatus').textContent = bannerHeading() + '. ' + t(...tip) + (goal ? '. ' + t('chAria') + ': ' + goal.slice(2) : '');
}
function missText(e, key) {
  const text = t(key);
  $('playStatus').textContent = text;
  pops.push({ x: LX, y: Math.max(90, Math.min(FH - 30, e.y - 18)), t: -0.1, text });
}
function handle() {
  for (const e of s.ev) {
    if (e.type === 'level') cst = blank(); else tally(cst, e, s);
    if (e.type === 'level') {
      jarsSeen = 0; nearSaid = false;
      bannerTitle = kind === 'still' ? ['stillTitle', { n: num(stillN) }] : kind === 'orb' ? ['orbTitle'] : kind === 'endless' ? (e.round ? ['round', { n: e.round + 1 }] : ['endless']) : night ? ['levelNight', { night: num(night + 1), n: num(e.level + 1) }] : ['level', { n: e.level + 1 }];
      showBanner(kind === 'still' ? ['stillTip'] : kind === 'orb' ? ['idea_orb'] : kind === 'endless' && e.round ? ['freshJars'] : night ? ['idea_' + s.def.idea] : ['tip' + e.level], calm ? 1.6 : 2.2);
      fx('level', () => { snd.tone(392, 0.3, 0.03, 'sine'); setTimeout(() => snd.tone(587.33, 0.4, 0.03, 'sine'), 140); }, () => { flare = Math.max(flare, 0.6); });
    } else if (e.type === 'ring') {
      fx(e.called ? 'ringCalled' : 'ring', () => { chime(e.n); if (e.gold) setTimeout(() => chime(9), 200); if (e.called) setTimeout(() => snd.tone(1760, 0.25, 0.03, 'triangle'), 260); }, () => {
        effects.push({ type: 'ring', poly: e.poly, caught: e.caught, n: e.n, col: e.color, x: e.x, y: e.y, t: 0, dur: calm ? 0.55 : 0.95 });
        pops.push({ x: e.x, y: e.y, t: 0, text: `+${num(e.points)}${e.called ? ' ×2' : ''}${e.doubled ? ' ×2' : ''}`, size: 18 + Math.min(16, 2 * e.n), col: COLOR[e.color] });
        if (e.doubled) effects.push({ type: 'orbDouble', x: e.x, y: e.y, t: 0, dur: 0.8 });
        // A big ring answers bigger: sparks along the whole thread, a wider flare, a short buzz.
        if (e.n >= 5) {
          if (!calm) { for (let q = 0; q < e.poly.length; q += 6) burst(X(e.poly[q]), Y(e.poly[q + 1]), 2, e.color, 55, 0.7); flare = Math.max(flare, 0.5); } if (!calm && e.n >= 7) shake = Math.max(shake, 3);
          navigator.vibrate?.(e.n >= 7 ? 25 : 12);
        }
      });
      if (e.doubled) fx('orbDouble', () => setTimeout(() => { snd.tone(988, 0.3, 0.04, 'triangle'); setTimeout(() => snd.tone(1976, 0.35, 0.03, 'triangle'), 90); }, 180));
      if (e.n > save.bestRing && !easy && kind !== 'still') { save.bestRing = e.n; persist(); }
    } else if (e.type === 'mixed') {
      fx('mixed', () => { snd.tone(110, 0.28, 0.16, 'triangle', -50); snd.noise(0.18, 0.22, 260); }, () => {
        effects.push({ type: 'mixed', poly: e.poly, x: e.x, y: e.y, t: 0, dur: 0.75 });
        pops.push({ x: Math.max(100, Math.min(260, e.x)), y: Math.max(90, e.y), t: 0, text: t('mixed') }); // it paid nothing and said nothing (2026-12-15)
        if (!calm) shake = Math.max(shake, 5);
      });
    } else if (e.type === 'orbBreak') {
      // The orb with orange: the ring cracks apart in red, louder than a mixed ring.
      fx('orbBreak', () => { snd.noise(0.12, 0.3, 3200); snd.tone(160, 0.4, 0.14, 'sawtooth', -90); }, () => {
        effects.push({ type: 'mixed', red: true, poly: e.poly, x: e.x, y: e.y, t: 0, dur: 0.9 });
        burst(X(e.x), Y(e.y), 16, 6, 110, 0.7);
        pops.push({ x: Math.max(100, Math.min(260, e.x)), y: Math.max(90, e.y), t: 0, text: t('orbBroken') });
        if (!calm) shake = Math.max(shake, 8);
        navigator.vibrate?.(40);
      });
    } else if (e.type === 'orb') fx('orbIn', () => snd.tone(220, 0.4, 0.04, 'sine', 40));
    else if (e.type === 'moths') {
      fx('moths', () => snd.tone(330, 0.25, 0.05, 'sine', 80), () => {
        effects.push({ type: 'moths', poly: e.poly, x: e.x, y: e.y, t: 0, dur: 0.6 });
        pops.push({ x: e.x, y: e.y, t: 0, text: `+${num(e.points)}` });
      });
    } else if (e.type === 'empty') {
      fx('empty', () => snd.tone(260, 0.12, 0.03, 'sine'), () => {
        effects.push({ type: 'empty', poly: e.poly, x: e.x, y: e.y, t: 0, dur: 0.4 });
        missText(e, 'empty');
      });
    } else if (e.type === 'snap') {
      fx('snap', () => { snd.noise(0.1, 0.25, 2600); snd.tone(420, 0.22, 0.08, 'sawtooth', -300); }, () => {
        for (let k = 0; k < threadCopyN; k += 6) burst(threadCopy[k], threadCopy[k + 1], 2, 4, 40, 0.6);
        burst(ox + e.x * sc, oy + e.y * sc, 14, 5, 90, 0.7);
        if (!calm) shake = 9;
        navigator.vibrate?.(60);
      });
    } else if (e.type === 'thorn') {
      // A thorn cuts the thread like a moth would, but costs no wick: a dry snap, no shake.
      fx('thorn', () => { snd.noise(0.06, 0.12, 4200); snd.tone(300, 0.12, 0.05, 'triangle', -120); }, () => {
        for (let k = 0; k < threadCopyN; k += 8) burst(threadCopy[k], threadCopy[k + 1], 1, 4, 30, 0.4);
        effects.push({ type: 'thorn', x: e.x, y: e.y, t: 0, dur: 0.5 });
      });
    } else if (e.type === 'miss') {
      // A lift that closed nothing: a dotted line back to where the thread starts says where to lift, or the thread burnt.
      fx('miss', () => snd.tone(330, 0.14, 0.025, 'sine', -60), () => {
        effects.push({ type: 'miss', x: e.x, y: e.y, sx: e.sx, sy: e.sy, burnt: e.burnt, t: 0, dur: 1.1 });
        if (e.short || e.burnt || keyFocus(canvas) || misses++ < 4) missText(e, e.short ? 'missShort' : e.burnt ? 'missBurnt' : 'missOpen');
      });
    } else if (e.type === 'eat') {
      fx('eat', () => snd.tone(180, 0.1, 0.06, 'square', -80), () => burst(ox + e.x * sc, oy + e.y * sc, 10, e.color, 70, 0.5));
    } else if (e.type === 'fade') {
      fx('fade', () => snd.tone(PENTA[2 + e.color], 0.3, 0.012, 'sine', -60), () => burst(ox + e.x * sc, oy + e.y * sc, 5, e.color, 25, 0.8));
    } else if (e.type === 'bat') fx('bat', () => { snd.tone(1900, 0.05, 0.025, 'sine'); setTimeout(() => snd.tone(2100, 0.05, 0.025, 'sine'), 120); });
    else if (e.type === 'gust') fx('gust', () => snd.noise(0.8, 0.05, 500));
    else if (e.type === 'moth') fx('moth', () => snd.tone(140, 0.35, 0.03, 'sine', 30));
    else if (e.type === 'golden') fx('golden', () => { snd.tone(1568, 0.4, 0.03, 'sine'); setTimeout(() => snd.tone(2093, 0.5, 0.03, 'sine'), 110); });
    else if (e.type === 'call') fx('call', () => snd.tone(PENTA[4 + e.color], 0.35, 0.04, 'triangle'), () => { callPulse = 1; });
    else if (e.type === 'relight') fx('relight', () => { snd.tone(784, 0.3, 0.04, 'triangle'); setTimeout(() => snd.tone(1175, 0.35, 0.04, 'triangle'), 120); }, () => { relightPulse = 1; pops.push({ x: 60, y: 30, t: -0.2, text: t('relight') }); });
    else if (e.type === 'end' || e.type === 'full') {
      if (e.full === false) showBanner(['missed'], 1.5);
      else if (!calm) for (let k = 0, n = Math.round(s.target / JAR); k < n; k++) { const j = jarBox(k, n); burst(j.x + j.w / 2, j.y + j.h / 2, 5, 3, 55, 0.7); }
      // The level's challenge: the tally of this level against challenges.js. Earned once, kept in its own key.
      const c = e.type === 'end' && kind === 'night' && !easy ? challenge(night, e.level) : null;
      if (c && earned(night, e.level, cst)) {
        runGot.push(c.id);
        const fresh = !got[c.id];
        if (fresh) { got[c.id] = 1; writeJson(CKEY, { v: 1, got }); if (running) rec.event('challenge', { id: c.id }); }
        fx(fresh ? 'challenge' : 'challengeAgain', () => { if (fresh) [1046.5, 1318.5, 1568, 2093].forEach((f, k) => setTimeout(() => snd.tone(f, 0.3, 0.035, 'triangle'), 320 + k * 70)); }, () => { pops.push({ x: LX, y: 100, t: -0.5, text: t('chDone'), size: 20, col: '#ffd27a' }); if (fresh) flare = 1; });
      }
      fx(e.full !== false ? 'levelFull' : 'levelShort', () => {
        if (e.full !== false) { for (let k = 0; k < 3; k++) setTimeout(() => snd.tone(1318.5 + k * 260, 0.35, 0.04, 'triangle'), k * 90); }
        else snd.tone(196, 0.5, 0.06, 'sine', -40);
      }, () => { if (e.bonus) pops.push({ x: LX, y: 70, t: -0.3, text: t('dawnBonus', { n: num(e.bonus) }) }); });
    } else if (e.type === 'over') fx('over', () => { if (e.reason === 'dawn') [0, 260, 420, 900, 1020].forEach((d, k) => setTimeout(() => snd.tone(2300 + 240 * (k % 3), 0.09, 0.018, 'sine', 500), d)); }, () => { mode = 'ending'; endAt = performance.now() + 1400; show('ending'); });
  }
}
let callPulse = 0, relightPulse = 0, misses = 0, nearSaid = false, nearOn = false;
function tick() {
  const hx = finger.down ? toFieldX(finger.x) : NaN, hy = finger.down ? toFieldY(finger.y) : NaN;
  step(s, hx, hy);
  if (finger.lift) { finger.down = false; finger.lift = false; finger.id = -1; }
  handle();
  // The still meadow says how many rings are left after each one (for a screen reader; the HUD shows three circles).
  if (kind === 'still' && s.phase === 'play' && s.ringsLeft !== leftSaid) { if (leftSaid) $('playStatus').textContent = t('stillLeft', { n: num(s.ringsLeft) }); leftSaid = s.ringsLeft; }
  // A jar that fills, and a moth that has just noticed the thread, have no sim event: they are read off the state.
  const jars = Math.floor(s.light / JAR);
  if (kind !== 'still' && s.phase === 'play' && jars > jarsSeen) fx('jar', () => snd.tone(PENTA[Math.min(PENTA.length - 1, 3 + jars)], 0.22, 0.035, 'triangle'), () => { jarPulse = 1; });
  jarsSeen = s.phase === 'play' ? Math.max(jarsSeen, jars) : 0;
  if (s.opts.fair) for (let i = 0; i < MAXC; i++) if (s.kind[i] === MOTH && s.notice[i] === 1) {
    fx('mothNotice', () => { snd.tone(660, 0.07, 0.03, 'square'); setTimeout(() => snd.tone(520, 0.1, 0.03, 'square'), 80); }, () => effects.push({ type: 'notice', i, t: 0, dur: NOTICE / 60 }));
  }
}
let jarPulse = 0, leftSaid = 0;

// The end card and its picture.
let picture = null;
function drawJar(c, x, y, w, h, f, lit) {
  const neck = h * 0.16, r = w * 0.24;
  c.beginPath();
  c.moveTo(x + w * 0.2, y + neck); c.lineTo(x + w * 0.8, y + neck);
  c.quadraticCurveTo(x + w, y + neck, x + w, y + neck + r); c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + neck + r);
  c.quadraticCurveTo(x, y + neck, x + w * 0.2, y + neck); c.closePath();
  c.fillStyle = '#ffffff0d'; c.fill();
  if (f > 0) {
    c.save(); c.clip();
    const top = y + h - (h - neck) * Math.min(1, f);
    c.globalAlpha = 0.55 + 0.45 * lit; c.fillStyle = '#ffbf55'; c.fillRect(x, top, w, y + h - top);
    c.globalAlpha = 0.9; c.fillStyle = '#fff3c4';
    for (let k = 0; k < 4; k++) { const dy = top + (y + h - top) * ((k * 0.37 + 0.2) % 1); c.fillRect(x + w * ((k * 0.29 + 0.18) % 0.8) + 2, dy, 2, 2); }
    c.restore();
  }
  c.globalAlpha = 1; c.strokeStyle = f >= 1 ? '#ffe7b0' : '#ffe2b088'; c.lineWidth = Math.max(1.2, w / 20); c.stroke();
  c.fillStyle = '#8a6a3c'; c.fillRect(x + w * 0.16, y, w * 0.68, neck * 0.8);
}
function jarRow(c, x, y, width, fills, count) {
  const gap = width / count, w = Math.min(gap * 0.64, 52), h = w * 1.3;
  for (let k = 0; k < count; k++) drawJar(c, x + gap * k + (gap - w) / 2, y, w, h, fills[k] || 0, fills[k] >= 1 ? 1 : 0.3);
}
function finish() {
  mode = 'end';
  const st = stars(s), fills = Array.from(s.results), lines = [], wicks = s.reason === 'wicks';
  let top = t('endDawn'), title = wicks ? t('endWicksTitle') : t(['titleFirst', 'titleFirst', 'titleFine', 'titlePerfect'][st]);
  if (wicks) top = t('endWicksTop');
  if (kind === 'endless') {
    top = t('endless'); title = s.round ? t(s.round === 1 ? 'rounds1' : 'roundsN', { n: num(s.round) }) : t('dawnCame');
    const better = !easy && s.score > save.endlessBest; if (better) save.endlessBest = s.score;
    lines.push(better ? t('newBestDevice') : t('bestDevice', { n: num(save.endlessBest) }));
  } else if (kind === 'still') {
    // The still meadow: three rings' squares against the meadow's own best, kept in ring:still (the last 60 meadows played).
    const was = still.best[stillN] || 0, better = !easy && s.score > was;
    top = t('stillTitle', { n: num(stillN) }); title = t('stillT' + stillStars(s.score));
    if (better) {
      // Sixty bests are kept. `order` (a new optional field) is the order they were set in; the one dropped is a best with
      // no place in it (an older save) or else the oldest, never the one just written.
      still.best[stillN] = s.score;
      still.order = (Array.isArray(still.order) ? still.order : []).filter(n => n !== stillN && still.best[n] != null); still.order.push(stillN);
      let keys = Object.keys(still.best).map(Number);
      while (keys.length > 60) { const drop = keys.find(n => !still.order.includes(n)) ?? still.order[0]; delete still.best[drop]; still.order = still.order.filter(n => n !== drop); keys = keys.filter(n => n !== drop); }
      writeJson(SKEY, still);
    }
    lines.push(better ? t('stillNewBest') : t('stillBest', { n: num(was) }), t('stillGoal', { a: num(STILL_STARS[0]), b: num(STILL_STARS[1]), c: num(STILL_STARS[2]) }));
  } else if (kind === 'orb') {
    top = t('orbTitle'); title = t(s.cleared ? 'jarsFull' : wicks ? 'endWicksTitle' : 'dawnFirst');
    lines.push(t('practiceNote'));
  } else if (kind === 'practice' && practiceLevel) {
    top = t('pausePractice', { n: num(s.level + 1) }); title = t(s.cleared ? 'jarsFull' : 'dawnFirst');
    lines.push(t('practiceNote'));
  } else if (kind === 'practice') {
    top = t('nightName', { n: num(night + 1) });
    lines.push(t('levelsFull', { n: num(s.cleared), total: num(NIGHT) }), t('practiceNote'));
  } else {
    if (night) top = `${t('nightName', { n: num(night + 1) })} · ${top}`;
    lines.push(t('levelsFull', { n: num(s.cleared), total: num(NIGHT) }));
    save.nights++;
    if (!wicks) { save.dawns++; if (!save.endless) { save.endless = true; lines.push(t('endlessOpened')); } }
    if (kind === 'daily') {
      top = t('dailyTop', { date: dateLabel(today) });
      if (scored) { save.daily[today] = { score: s.score, fills: fills.map(f => Math.round(f * 100) / 100), stars: st, ring: s.bestRing }; lines.push(t('scoredRun')); }
      else if (save.daily[today]) lines.push(t('practiceDaily', { n: num(save.daily[today].score) }));
    } else if (!easy && night === 0 && s.score > save.best) { save.best = s.score; lines.push(t('newBestNight')); }
    else if (!easy && night > 0 && s.score > (nights.best[night] || 0)) { nights.best[night] = s.score; lines.push(t('newBestNight')); }
    // Challenges: how many of the 24 are done, and one of this night's that is still open.
    if (kind === 'night' && !easy) {
      const open = CHALLENGES[night].findIndex((_, l) => !got[`${night + 1}-${l + 1}`]), c = open >= 0 ? challenge(night, open) : null;
      lines.push(t('chCount', { n: num(Object.keys(got).length), total: num(TOTAL) }));
      if (c) lines.push(t('chNext', { level: num(open + 1), what: t('ch_' + c.kind, { n: num(c.n) }) }));
    }
    // The next night opens when this one ends, by dawn or by wicks, with OPEN levels or more full.
    if (kind === 'night' && s.cleared >= OPEN && night + 1 === nights.open && nights.open < NIGHTN) {
      nights.open++; nights.pick = night + 1; lines.push(t('nightOpened', { n: num(nights.open) }));
      if (running) rec.event('night-opened', { night: nights.open });
      fx('nightOpened', () => [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => setTimeout(() => snd.tone(f, 0.4, 0.035, 'triangle'), 500 + k * 110)), () => bump('#endLine'));
    }
    persistNights();
  }
  // A run drawn by keys that filled no jar: the option that makes the meadow wait is one card away, so name it.
  if (byKeys && !s.opts?.still && kind !== 'still' && !s.cleared) lines.push(t('keysWait'));
  if (easy) lines.push(t(kind === 'daily' && !save.daily[today] ? 'easedDaily' : 'easedNote'));
  if (s.bestRing > save.bestRing && !easy && kind !== 'still') save.bestRing = s.bestRing;
  persist();
  if (running) {
    rec.event('dawn', { kind, night: night + 1, stars: st, cleared: s.cleared, wicks });
    if (kind === 'daily') rec.event('daily-finished', { scored, stars: st });
    // A win requires a catch and reaching dawn, or filling the jars in single-level practice.
    const won = kind === 'still' ? stillStars(s.score) > 0 : (kind === 'practice' && practiceLevel) || kind === 'orb' ? s.cleared > 0 : !wicks && s.score > 0;
    recEnd(won ? 'won' : 'lost', { stars: kind === 'still' ? stillStars(s.score) : st, round: s.round || 0, easy, challenges: runGot.length });
  }
  const shownStars = kind === 'still' ? stillStars(s.score) : st;
  // An eased run is practice: its words carry no stars and say so, and the picture (which shows stars) is not offered.
  shareText = t('shareLine', { title: t('title'), top, score: num(s.score), ring: num(s.bestRing) }) + (easy ? ' · ' + t('easedShare') : kind === 'night' || kind === 'daily' || kind === 'still' ? ' ' + '★'.repeat(shownStars) + '☆'.repeat(3 - shownStars) : '');
  $('savePic').hidden = easy; $('savePic').style.display = easy ? 'none' : '';
  $('endTop').textContent = top; $('endTitle').textContent = title; $('endLine').textContent = lines.join(' ');
  $('total').textContent = num(s.score); $('bestRing').textContent = num(s.bestRing);
  const showJars = kind !== 'endless' && kind !== 'still', shown = kind === 'still' ? stillStars(s.score) : st;
  $('jarRow').style.display = showJars ? 'block' : 'none'; $('stars').style.display = kind === 'night' || kind === 'daily' || kind === 'still' ? 'block' : 'none';
  $('stars').textContent = '★'.repeat(shown) + '☆'.repeat(3 - shown); $('stars').setAttribute('aria-label', t('starsAria', { n: num(shown) }));
  $('stillNav').hidden = kind !== 'still'; $('stillPrev').disabled = stillN <= 1;
  const jr = $('jarRow'), jc = jr.getContext('2d');
  jc.clearRect(0, 0, jr.width, jr.height);
  if (kind === 'practice' || kind === 'orb') jarRow(jc, jr.width / 2 - 40, 14, 80, [fills[s.level]], 1);
  else jarRow(jc, 0, 14, jr.width, fills, NIGHT);
  // Under each level's jar, its challenge: bright when done in this run, dim when done before, a dot when still open.
  if (kind === 'night' && !easy) {
    jc.textAlign = 'center'; jc.font = '24px Georgia, serif';
    for (let l = 0; l < NIGHT; l++) {
      const id = `${night + 1}-${l + 1}`, now = runGot.includes(id);
      jc.fillStyle = now ? '#ffd27a' : got[id] ? '#ffd27a77' : '#f3e6cf44';
      jc.fillText(now || got[id] ? '★' : '·', jr.width / NIGHT * (l + 0.5), 112);
    }
  }
  $('saveNote').textContent = '';
  // The picture is drawn and encoded after the card is up, each in its own task, never in the frame that ended the night:
  // in that frame it cost 31 ms on WebKit and 23 ms on Chromium.
  picture = null; picCanvas = null;
  const ask = ++picAsk;
  picLater = () => makePicture(top, title, fills, shown, ask);
  setTimeout(() => { if (ask === picAsk && mode === 'end' && !picCanvas) picLater(); }, 300);
  show('end'); endKeys.shown();
}
let picAsk = 0, shareText = '', picLater = null, picCanvas = null;
function makePicture(top, title, fills, st, ask) {
  if (ask !== picAsk) return null;
  const c = document.createElement('canvas'); c.width = 720; c.height = 420;
  const x = c.getContext('2d'), bg = x.createLinearGradient(0, 0, 0, 420);
  bg.addColorStop(0, '#05070f'); bg.addColorStop(1, '#0d2219'); x.fillStyle = bg; x.fillRect(0, 0, 720, 420);
  x.drawImage(glowSprite, 260, -40, 200, 200);
  x.textAlign = 'center'; x.fillStyle = '#ffd9a0'; x.font = '44px Georgia, serif'; x.fillText(t('title'), 360, 70);
  x.fillStyle = '#f3e6cfbb'; x.font = '22px Georgia, serif'; x.fillText(top, 360, 108);
  if (kind === 'endless' || kind === 'still') { x.font = '30px Georgia, serif'; x.fillStyle = '#f3e6cf'; x.fillText(title, 360, 210); }
  else jarRow(x, 40, 140, 640, kind === 'practice' || kind === 'orb' ? fills.slice(s.level, s.level + 1) : fills, kind === 'practice' || kind === 'orb' ? 1 : NIGHT);
  x.fillStyle = '#ffd27a'; x.font = '40px Georgia, serif';
  if (kind === 'night' || kind === 'daily' || kind === 'still') x.fillText('★'.repeat(st) + '☆'.repeat(3 - st), 360, 300);
  x.fillStyle = '#f3e6cf'; x.font = '26px Georgia, serif'; x.fillText(t('picScore', { score: num(s.score), ring: num(s.bestRing) }), 360, 360);
  picCanvas = c;
  setTimeout(() => { try { c.toBlob(b => { if (ask === picAsk) picture = b; }, 'image/png'); } catch {} }, 0);
  return c;
}
// kit/share.js: the share sheet with the picture and a line of words where the phone can, else a download.
$('savePic').addEventListener('click', async () => {
  // A tap before the picture is ready draws it now and shares the canvas (kit/share.js encodes it).
  const source = picture || picCanvas || picLater?.();
  if (!source) { $('saveNote').textContent = t('picNotReady'); return; }
  const name = t('imageName', { name: kind === 'daily' ? today : kind === 'still' ? `still-${stillN}` : kind === 'orb' ? 'red-orb' : night ? `night-${night + 1}` : 'night' });
  const how = await shareImage(source, { name, text: `${shareText}\n${withSrc(location.origin + location.pathname)}` });
  if (how === 'shared') $('saveNote').textContent = t('shared');
  else if (how === 'saved') $('saveNote').textContent = t('saved');
  else if (how === 'failed') $('saveNote').textContent = t('picNotReady');
});

// Drawing.
const X = x => ox + x * sc, Y = y => oy + y * sc;
function brightness(k, col, p) {
  if (k === GOLD) return 0.85 + 0.15 * Math.sin(p * 37.7);
  if (col === 0) return 0.5 + 0.5 * Math.sin(p * 6.283);
  if (col === 1) { const a = (p - 0.1) / 0.05, b = (p - 0.3) / 0.05; return 0.3 + 0.7 * Math.max(Math.exp(-a * a), Math.exp(-b * b)); }
  return p < 0.78 ? 0.95 : 0.3;
}
function polyPath(poly, k, cx, cy) {
  g.beginPath();
  for (let i = 0; i < poly.length; i += 2) {
    const x = X(poly[i] + (cx - poly[i]) * k), y = Y(poly[i + 1] + (cy - poly[i + 1]) * k);
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath();
}
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function drawLantern(t) {
  const x = X(LX), y = Y(LY), u = sc, fill = kind === 'still' ? 0 : Math.min(1, s.light / s.target), glow = 1 + 0.06 * Math.sin(t * 2.1) + flare * 0.6 + 0.3 * fill;
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.55; const R = 90 * u * glow; g.drawImage(glowSprite, x - R, y - R, 2 * R, 2 * R);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#1a120b'; g.fillRect(x - 1.5 * u, y + 12 * u, 3 * u, 26 * u);
  g.fillStyle = '#3b2a18'; g.fillRect(x - 9 * u, y + 9 * u, 18 * u, 4 * u);
  g.fillStyle = '#ffcf7a'; g.globalAlpha = 0.85 + 0.15 * flare; g.fillRect(x - 7 * u, y - 8 * u, 14 * u, 17 * u); g.globalAlpha = 1;
  g.fillStyle = '#fff3d0'; g.fillRect(x - 2.5 * u, y - 3 * u, 5 * u, 8 * u);
  g.strokeStyle = '#3b2a18'; g.lineWidth = 1.6 * u; g.strokeRect(x - 7 * u, y - 8 * u, 14 * u, 17 * u);
  g.fillStyle = '#3b2a18'; g.beginPath(); g.moveTo(x - 10 * u, y - 8 * u); g.lineTo(x + 10 * u, y - 8 * u); g.lineTo(x + 4 * u, y - 15 * u); g.lineTo(x - 4 * u, y - 15 * u); g.fill();
  g.strokeStyle = '#3b2a18'; g.lineWidth = 1.4 * u; g.beginPath(); g.arc(x, y - 17 * u, 3.5 * u, Math.PI, 0); g.stroke();
  // While the lamp rekindles after a ring, an arc closes round it: the thread can start again when it is whole.
  if (s.rekindle > 0 && s.phase === 'play') {
    g.strokeStyle = '#ffd9a0'; g.globalAlpha = 0.55; g.lineWidth = 2 * u; g.beginPath();
    g.arc(x, y, 22 * u, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - s.rekindle / s.def.rekindle)); g.stroke(); g.globalAlpha = 1;
  }
  // The colour the lantern asks for (it pays double) is shown at the lantern too, where the eyes are.
  if (s.def.call && s.phase === 'play' && s.call >= 0) {
    const r = (9 + 4 * callPulse) * u, cy2 = y - 34 * u;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.95; g.drawImage(sprites[s.call], x - 12 * u - r * 2, cy2 - r * 2, r * 4, r * 4); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = COLOR[s.call]; g.font = `${Math.round(15 * Math.max(1, u))}px Georgia, serif`; g.textAlign = 'left'; g.fillText('×2', x - 2 * u, cy2 + 5 * u);
  }
}
function drawThread(t) {
  const a = s.t0, b = s.t1, n = b - a;
  threadCopyN = 0;
  if (!finger.down) nearOn = false;
  if (n < 1 && !finger.down) return;
  for (let k = a; k < b && threadCopyN < 1020; k++) { threadCopy[threadCopyN++] = X(s.tx[k]); threadCopy[threadCopyN++] = Y(s.ty[k]); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  const chunks = 4, per = Math.max(1, Math.ceil(n / chunks));
  for (let c = 0; c < chunks; c++) {
    const from = a + c * per, to = Math.min(b - 1, from + per);
    if (from >= b) break;
    const alpha = (c + 1) / chunks;
    g.beginPath(); g.moveTo(X(s.tx[from]), Y(s.ty[from]));
    for (let k = from + 1; k <= to; k++) g.lineTo(X(s.tx[k]), Y(s.ty[k]));
    if (c === chunks - 1 || to === b - 1) { if (finger.down) g.lineTo(finger.x, finger.y); }
    g.globalAlpha = 0.12 * alpha; g.strokeStyle = '#ffb45a'; g.lineWidth = 12; g.stroke();
    g.globalAlpha = 0.3 * alpha; g.lineWidth = 5; g.stroke();
    g.globalAlpha = 0.95 * alpha; g.strokeStyle = '#fff0cf'; g.lineWidth = 1.8; g.stroke();
    if (to === b - 1) break;
  }
  g.globalAlpha = 1;
  if (finger.down && s.phase === 'play') {
    const dim = s.rekindle > 0 ? 0.35 + 0.3 * (1 - s.rekindle / s.def.rekindle) : 1, R = 15 + 2 * Math.sin(t * 12);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = dim;
    g.drawImage(headSprite, finger.x - R, finger.y - R, 2 * R, 2 * R);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // How much thread is left, as an arc round the head once more than 45% is out; it turns red in the last fifth.
    const used = s.tlen / (s.def.thread * (s.opts.threadScale || 1));
    if (used > 0.45) {
      g.strokeStyle = used > 0.8 ? '#ff8a6a' : '#ffe6bd'; g.globalAlpha = used > 0.8 ? 0.95 : 0.6; g.lineWidth = used > 0.8 ? 3 : 2;
      g.beginPath(); g.arc(finger.x, finger.y, 24, -Math.PI / 2, -Math.PI / 2 + 6.283 * Math.max(0.02, 1 - used)); g.stroke(); g.globalAlpha = 1;
    }
    // Close enough to the thread's start to lift: one soft tick, and the first times the words.
    const near = n > 3 && s.opts.lift && s.tlen >= MIN_RING && Math.hypot(toFieldX(finger.x) - s.tx[a], toFieldY(finger.y) - s.ty[a]) < CLOSE;
    if (near && !nearOn) fx('closeNear', () => snd.tone(1320, 0.06, 0.02, 'sine'), () => { if (!nearSaid && misses > 0 && misses < 5) { nearSaid = true; $('playStatus').textContent = word('closeNear'); } });
    nearOn = near;
    if (near) { g.strokeStyle = '#fff4d6'; g.globalAlpha = 0.9; g.lineWidth = 2.5; g.beginPath(); g.arc(X(s.tx[a]), Y(s.ty[a]), CLOSE * sc * 0.5 + 4, 0, 6.283); g.stroke(); g.globalAlpha = 1; }
    if (n > 3) {
      const sx = X(s.tx[a]), sy = Y(s.ty[a]), d = Math.hypot(finger.x - sx, finger.y - sy);
      if (d < 120 && s.tlen > 90) { g.strokeStyle = '#ffe6bd'; g.globalAlpha = 0.25 + 0.4 * (1 - d / 120); g.lineWidth = 1.5; g.beginPath(); g.arc(sx, sy, 34 * sc * 0.5 + 4, 0, 6.283); g.stroke(); g.globalAlpha = 1; }
    }
  }
}
const life = { span: 0, big: 0, sleep: false };
function drawThorns() {
  const th = s.def.thorn;
  if (!th || !th.length) return;
  const r = THORN * sc;
  for (let m = 0; m < th.length; m += 2) {
    const x = X(th[m]), y = Y(th[m + 1]);
    g.fillStyle = '#1b130e'; g.beginPath(); g.arc(x, y, r * 0.7, 0, 6.283); g.fill();
    g.strokeStyle = '#8a5a44'; g.lineWidth = 1.6; g.beginPath();
    for (let q = 0; q < 8; q++) { const a = q * 0.785 + m; g.moveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5); g.lineTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15); }
    g.stroke();
  }
}
function drawCreatures(t) {
  const near = finger.down && s.phase === 'play';
  life.span = s.def.life ? s.def.life * 60 : 0; life.big = s.def.big; life.sleep = s.def.sleep;
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < MAXC; i++) {
    const k = s.kind[i];
    if (k !== FLY && k !== GOLD) continue;
    const x = X(s.x[i]), y = Y(s.y[i]), sleeping = life.sleep && asleep(s, i), b = sleeping ? 0 : brightness(k, s.col[i], kind === 'still' ? (s.blink[i] + t * (0.5 + 0.12 * s.col[i])) % 1 : s.blink[i]);
    // Fading in over 40 steps; with a life span, fading out over the last second of it.
    let fade = Math.min(1, s.age[i] / 40);
    if (life.span && k === FLY) fade = Math.min(fade, Math.max(0.15, (life.span - s.age[i]) / 60));
    const R = (k === GOLD ? 20 : s.heavy[i] ? 19 : 12) * (0.75 + 0.35 * b) * Math.max(0.8, sc);
    g.globalAlpha = (sleeping ? 0.3 : 0.35 + 0.65 * b) * fade;
    g.drawImage(sprites[k === GOLD ? 3 : s.col[i]], x - R, y - R, 2 * R, 2 * R);
  }
  g.globalCompositeOperation = 'source-over';
  // Big fireflies wear a second, thin ring; sleepers a small closed eye and a drifting z; the called colour a slow halo.
  if (life.big || life.sleep || s.def.call) for (let i = 0; i < MAXC; i++) {
    if (s.kind[i] !== FLY) continue;
    const x = X(s.x[i]), y = Y(s.y[i]);
    if (s.def.call && s.col[i] === s.call) { const p = calm ? 0.5 : (t * 0.8 + i * 0.37) % 1; g.strokeStyle = COLOR[s.col[i]]; g.globalAlpha = 0.5 * (1 - p); g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, (9 + 9 * p) * Math.max(0.8, sc), 0, 6.283); g.stroke(); }
    if (life.sleep && asleep(s, i)) { const p = calm ? 0.4 : (t * 0.5 + i * 0.41) % 1; g.fillStyle = '#cfc6b8'; g.globalAlpha = 0.7 * (1 - p); g.font = '11px Georgia, serif'; g.textAlign = 'left'; g.fillText('z', x + 5 + 3 * p, y - 6 - 9 * p); }
    if (s.heavy[i]) { g.strokeStyle = COLOR[s.col[i]]; g.globalAlpha = 0.55; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, 15 * Math.max(0.8, sc), 0, 6.283); g.stroke(); }
    if (life.sleep && asleep(s, i)) { g.strokeStyle = '#cfc6b8'; g.globalAlpha = 0.5; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y - 2, 3.5, 0.3, 2.84); g.stroke(); }
  }
  g.globalAlpha = 1;
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < MAXC; i++) {
    const k = s.kind[i];
    if (k === ORB) drawOrb(g, X(s.x[i]), Y(s.y[i]), ORB_R * Math.max(0.9, sc), t + i, Math.min(1, s.age[i] / 30));
    if (k === GOLD) {
      const x = X(s.x[i]), y = Y(s.y[i]), r = 15 * Math.max(0.8, sc);
      g.strokeStyle = '#fff4b0'; g.globalAlpha = 0.6; g.lineWidth = 1.4;
      for (let q = 0; q < 4; q++) { const a = t * 1.5 + q * 1.5708; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); g.lineTo(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2); g.stroke(); }
      g.globalAlpha = 1;
    } else if (k === MOTH) {
      const x = X(s.x[i]), y = Y(s.y[i]), u = Math.max(0.8, sc), flap = 0.45 + 0.55 * Math.abs(Math.sin(t * 16 + i)), ang = Math.atan2(s.vy[i], s.vx[i]);
      g.save(); g.translate(x, y); g.rotate(ang);
      g.fillStyle = '#a99f92'; g.globalAlpha = 0.9;
      g.beginPath(); g.ellipse(-1 * u, -5 * u * flap, 5 * u, 7 * u * flap, -0.4, 0, 6.283); g.fill();
      g.beginPath(); g.ellipse(-1 * u, 5 * u * flap, 5 * u, 7 * u * flap, 0.4, 0, 6.283); g.fill();
      g.fillStyle = '#6f675d'; g.beginPath(); g.ellipse(0, 0, 6 * u, 2.2 * u, 0, 0, 6.283); g.fill();
      g.restore(); g.globalAlpha = 1;
    }
    if (near && k !== 0) {
      const x = X(s.x[i]), y = Y(s.y[i]), d = Math.hypot(x - finger.x, y - finger.y);
      if (d < 40) { g.strokeStyle = k === MOTH ? '#d8cfc4' : k === ORB ? '#ff6a5a' : COLOR[k === GOLD ? 3 : s.col[i]]; g.globalAlpha = 0.45 * (1 - d / 40) + 0.15; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 24, 0, 6.283); g.stroke(); g.globalAlpha = 1; }
    }
  }
}
// The red orb reads by shape, not hue: a solid, shaded ball with a light rim and a dark ring, where fireflies are soft glows.
function drawOrb(c, x, y, R, t, a = 1) {
  const p = 0.5 + 0.5 * Math.sin(t * 2.4);
  c.globalAlpha = a;
  c.strokeStyle = '#ff3b30'; c.globalAlpha = a * (0.25 + 0.25 * p); c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R * (1.55 + 0.15 * p), 0, 6.283); c.stroke();
  c.globalAlpha = a;
  const gr = c.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R);
  gr.addColorStop(0, '#ffd8d0'); gr.addColorStop(0.25, '#f0453a'); gr.addColorStop(0.75, '#a3120f'); gr.addColorStop(1, '#4a0606');
  c.fillStyle = gr; c.beginPath(); c.arc(x, y, R, 0, 6.283); c.fill();
  c.strokeStyle = '#ffc2b5'; c.lineWidth = 1.4; c.stroke();
  c.globalAlpha = 1;
}
function drawBat(t) {
  if (!s.def?.bat || s.batPhase === 0) return;
  if (s.batPhase === 1) {
    const left = s.batX < 0, x = left ? Math.max(ox, 0) + 14 : Math.min(ox + FW * sc, VW) - 14, y = Y(s.batY), p = 0.5 + 0.5 * Math.sin(t * 14);
    g.fillStyle = '#ff6a5a'; g.globalAlpha = 0.35 + 0.5 * p;
    g.beginPath(); g.arc(x - 4, y, 2.5, 0, 6.283); g.arc(x + 4, y, 2.5, 0, 6.283); g.fill();
    g.strokeStyle = '#ff6a5a'; g.lineWidth = 2; g.beginPath();
    const d = left ? 1 : -1; g.moveTo(x + d * 10, y - 9); g.lineTo(x + d * 18, y); g.lineTo(x + d * 10, y + 9); g.stroke();
    g.globalAlpha = 1; return;
  }
  const x = X(s.batX), y = Y(s.batY), u = Math.max(0.9, sc) * 1.25, flap = Math.sin(t * 18), ang = Math.atan2(s.batVY, s.batVX);
  g.save(); g.translate(x, y); g.rotate(ang + Math.PI / 2);
  g.fillStyle = '#0a0812'; g.strokeStyle = '#4a3f6a'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(0, -8 * u);
  g.quadraticCurveTo(10 * u, -6 * u, 22 * u, (-4 + 8 * flap) * u); g.lineTo(16 * u, 2 * u); g.lineTo(11 * u, 0); g.lineTo(6 * u, 5 * u); g.lineTo(0, 6 * u);
  g.lineTo(-6 * u, 5 * u); g.lineTo(-11 * u, 0); g.lineTo(-16 * u, 2 * u); g.lineTo(-22 * u, (-4 + 8 * flap) * u);
  g.quadraticCurveTo(-10 * u, -6 * u, 0, -8 * u); g.fill(); g.stroke();
  g.fillStyle = '#ff6a5a'; g.fillRect(-2.5 * u, -6 * u, 1.6 * u, 1.6 * u); g.fillRect(1 * u, -6 * u, 1.6 * u, 1.6 * u);
  g.restore();
}
const windX = new Float32Array(16), windY = new Float32Array(16);
for (let i = 0; i < 16; i++) { windX[i] = Math.random(); windY[i] = Math.random(); }
function drawWind(dt) {
  if (!(s.gust > 0)) return;
  const k = Math.sin(Math.PI * s.gust / 90);
  g.strokeStyle = '#cfe2ff'; g.lineWidth = 1;
  for (let i = 0; i < 16; i++) {
    windX[i] += s.gustDir * dt * (0.5 + (i % 4) * 0.15) * k;
    if (windX[i] > 1.1) windX[i] -= 1.2; if (windX[i] < -0.1) windX[i] += 1.2;
    const x = ox + windX[i] * FW * sc, y = oy + windY[i] * FH * sc;
    g.globalAlpha = 0.18 * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x - s.gustDir * 40 * k, y + 2); g.stroke();
  }
  g.globalAlpha = 1;
}
function drawEffects(dt) {
  const lx = LX, ly = LY;
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i]; e.t += dt;
    const a = e.t / e.dur;
    if (a >= 1) { if (e.type === 'ring') { flare = 1; burst(X(LX), Y(LY), 8, e.col, 60, 0.6); } effects.splice(i, 1); continue; }
    g.lineJoin = 'round';
    if (e.type === 'notice') {
      // A moth has seen the thread: a red ring closes on it while it hovers, before it chases.
      if (s.kind[e.i] !== MOTH) { effects.splice(i, 1); continue; }
      const x = X(s.x[e.i]), y = Y(s.y[e.i]), r = (calm ? 16 : 30 - 16 * a) * Math.max(0.8, sc);
      g.strokeStyle = '#ff6a5a'; g.globalAlpha = 0.85 - 0.4 * a; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.stroke();
      g.globalAlpha = 1; continue;
    }
    if (e.type === 'miss') {
      g.globalAlpha = 0.8 * (1 - a); g.strokeStyle = e.burnt ? '#ffb09a' : '#fff4d6'; g.lineWidth = 2;
      if (!e.burnt) { g.setLineDash([3, 7]); g.beginPath(); g.moveTo(X(e.x), Y(e.y)); g.lineTo(X(e.sx), Y(e.sy)); g.stroke(); g.setLineDash([]); }
      const r = 34 * sc * (calm ? 1 : 0.6 + 0.4 * ease(Math.min(1, a * 3)));
      g.beginPath(); g.arc(X(e.burnt ? e.x : e.sx), Y(e.burnt ? e.y : e.sy), r, 0, 6.283); g.stroke();
      g.globalAlpha = 1; continue;
    }
    if (e.type === 'thorn') {
      const r = THORN * sc * (1 + (calm ? 0.3 : a * 1.2));
      g.strokeStyle = '#ffb09a'; g.globalAlpha = 1 - a; g.lineWidth = 2; g.beginPath(); g.arc(X(e.x), Y(e.y), r, 0, 6.283); g.stroke();
      g.globalAlpha = 1; continue;
    }
    if (e.type === 'ring') {
      const flash = calm ? 1 - a : Math.max(0, 1 - a / 0.2), k = calm ? 0 : ease((a - 0.18) / 0.82);
      polyPath(e.poly, k, lx, ly);
      g.globalAlpha = 0.3 * flash; g.fillStyle = COLOR[e.col]; g.fill();
      g.globalAlpha = (1 - k * 0.7) * (calm ? 1 - a : 1); g.strokeStyle = '#fff4d6'; g.lineWidth = 2.5 + 3 * flash; g.stroke();
      g.globalCompositeOperation = 'lighter';
      for (let q = 0; q < e.caught.length; q += 3) {
        const cx = e.caught[q] + (lx - e.caught[q]) * k, cy = e.caught[q + 1] + (ly - e.caught[q + 1]) * k, R = 14 * Math.max(0.8, sc) * (1 - 0.5 * k);
        g.globalAlpha = calm ? 1 - a : 1; g.drawImage(sprites[e.caught[q + 2]], X(cx) - R, Y(cy) - R, 2 * R, 2 * R);
      }
      g.globalCompositeOperation = 'source-over';
    } else if (e.type === 'orbDouble') {
      const r = (16 + (calm ? 8 : 34 * ease(a))) * Math.max(0.8, sc);
      g.strokeStyle = '#ff6a5a'; g.globalAlpha = 1 - a; g.lineWidth = 3; g.beginPath(); g.arc(X(e.x), Y(e.y), r, 0, 6.283); g.stroke();
      g.strokeStyle = COLOR[1]; g.lineWidth = 1.5; g.beginPath(); g.arc(X(e.x), Y(e.y), r * 1.25, 0, 6.283); g.stroke();
    } else if (e.type === 'mixed') {
      const k = calm ? 0 : ease(a) * (e.red ? 34 : 22);
      g.strokeStyle = e.red ? '#ff5a4a' : '#a08a8a'; g.lineWidth = 2.5; g.globalAlpha = 1 - a;
      for (let q = 0; q < e.poly.length; q += 4) {
        const x1 = e.poly[q], y1 = e.poly[q + 1], j = (q + 2) % e.poly.length, x2 = e.poly[j], y2 = e.poly[j + 1];
        const mx = (x1 + x2) / 2 - e.x, my = (y1 + y2) / 2 - e.y, d = Math.hypot(mx, my) + 0.01, dx = mx / d * k, dy = my / d * k + (calm ? 0 : a * a * 30);
        g.beginPath(); g.moveTo(X(x1 + dx), Y(y1 + dy)); g.lineTo(X(x2 + dx), Y(y2 + dy)); g.stroke();
      }
    } else {
      const k = calm ? 0 : -0.25 * ease(a);
      polyPath(e.poly, k, e.x, e.y);
      g.globalAlpha = (1 - a) * (e.type === 'moths' ? 0.7 : 0.4); g.strokeStyle = '#d8cfc4'; g.lineWidth = 2; g.stroke();
    }
    g.globalAlpha = 1;
  }
  g.textAlign = 'center';
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt;
    if (p.t > 1.2) { pops.splice(i, 1); continue; }
    if (p.t < 0) continue;
    // A pop arrives a little large and settles; bigger rings write bigger numbers in their own colour.
    const size = (p.size || 18) * (calm ? 1 : 1 + 0.35 * Math.max(0, 1 - p.t / 0.18));
    g.font = `${Math.round(size)}px Georgia, serif`;
    g.globalAlpha = Math.max(0, Math.min(1, 1 - p.t / 1.2)); g.fillStyle = '#05080f'; g.fillText(p.text, X(p.x) + 1, Y(p.y) - (calm ? 0 : p.t * 30) + 1);
    g.fillStyle = p.col || '#ffe6bd'; g.fillText(p.text, X(p.x), Y(p.y) - (calm ? 0 : p.t * 30));
  }
  g.globalAlpha = 1;
}
const PCOL = [COLOR[0], COLOR[1], COLOR[2], COLOR[3], '#fff0cf', '#cfc6b8', '#ff4a3a'];
function drawParticles(dt) {
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < NP; i++) {
    if (pl[i] <= 0) continue;
    pl[i] -= dt; px[i] += pvx[i] * dt; py[i] += pvy[i] * dt; pvy[i] += 40 * dt; pvx[i] *= 0.98;
    g.globalAlpha = Math.max(0, pl[i] / pm[i]); g.fillStyle = PCOL[pc[i]];
    g.fillRect(px[i] - 1.5, py[i] - 1.5, 3, 3);
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
function drawHud(t) {
  if (s.score !== lastScore) { lastScore = s.score; scoreText = num(s.score); }
  const cy = safeTop + 10;
  for (let k = 0; k < (kind === 'still' ? 0 : 3); k++) {
    const x = 16 + k * 16, y = cy + 4, lit = k < s.wicks;
    g.fillStyle = '#d9c9a8'; g.fillRect(x - 3, y + 10, 6, 14);
    g.fillStyle = '#2a2018'; g.fillRect(x - 0.6, y + 6, 1.2, 4);
    if (lit) {
      const f = 1 + 0.12 * Math.sin(t * 9 + k * 2);
      g.fillStyle = '#ffb45a'; g.beginPath(); g.ellipse(x, y + 3, 3.2, 6 * f, 0, 0, 6.283); g.fill();
      g.fillStyle = '#fff3c4'; g.beginPath(); g.ellipse(x, y + 5, 1.4, 2.8, 0, 0, 6.283); g.fill();
    }
  }
  if (relightPulse > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = relightPulse; g.drawImage(glowSprite, 32 - 40, cy - 30, 80, 80); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  g.fillStyle = '#f3e6cfcc'; g.font = '14px Georgia, serif'; g.textAlign = 'left';
  g.fillText(scoreText, 9, cy + 44);
  // The called colour, worth double, under the score.
  if (s.def.call && s.phase === 'play') {
    const r = 6 + 3 * callPulse, x = 14, y = cy + 60;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.9; g.drawImage(sprites[s.call], x - r * 2, y - r * 2, r * 4, r * 4); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#ffe6bd'; g.fillText('×2', x + 12, y + 5);
  }
  if (kind === 'still') { stillHud(cy); return; }
  const jars = Math.round(s.target / JAR), gap = jarBox(0, jars).gap, w = jarBox(0, jars).w, h = w * 1.3;
  for (let k = 0; k < jars; k++) {
    const f = Math.max(0, Math.min(1, (s.light - k * JAR) / JAR));
    const jx = jarBox(k, jars).x;
    drawJar(g, jx, cy, w, h, f, f >= 1 ? 1 : 0.4 + 0.2 * Math.sin(t * 3));
    if (jarPulse > 0 && k === jarsSeen - 1) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = jarPulse * 0.8; g.drawImage(glowSprite, jx + w / 2 - 30, cy + h / 2 - 30, 60, 60); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  }
  const by = cy + h + 7, bw = Math.max(gap * jars, 150), bx = (VW - bw) / 2, frac = Math.max(0, s.dawn / s.dawnMax);
  g.fillStyle = '#ffffff16'; g.fillRect(bx, by, bw, 4);
  g.fillStyle = frac < 0.25 ? '#ff9a6c' : '#8fb2ff'; g.fillRect(bx, by, bw * frac, 4);
  g.fillStyle = '#ffd9a0'; g.beginPath(); g.arc(bx + bw * frac, by + 2, 3, 0, 6.283); g.fill();
}
// Where jar k of n sits in the band at the top (the HUD and the sparks when a level fills use the same place).
function jarBox(k, n) {
  const span = VW - 124, gap = Math.min(40, span / n), w = Math.min(26, gap * 0.7);
  return { x: (VW - gap * n) / 2 + gap * k + (gap - w) / 2, y: safeTop + 10, w, h: w * 1.3, gap };
}
// The still meadow has no jars and no dawn: three threads to spend, and what each star asks.
function stillHud(cy) {
  for (let k = 0; k < STILL_RINGS; k++) {
    const x = VW / 2 + (k - 1) * 34, y = cy + 14, left = k < s.ringsLeft;
    g.strokeStyle = left ? '#fff0cf' : '#ffe2b044'; g.lineWidth = left ? 2.2 : 1.4;
    g.beginPath(); g.arc(x, y, 10, 0, 6.283); g.stroke();
    if (left) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.drawImage(glowSprite, x - 16, y - 16, 32, 32); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  }
  g.fillStyle = '#f3e6cfaa'; g.font = '12px Georgia, serif'; g.textAlign = 'center';
  g.fillText(t('stillGoal', { a: num(STILL_STARS[0]), b: num(STILL_STARS[1]), c: num(STILL_STARS[2]) }), VW / 2, cy + 46);
}
function drawBanner(dt) {
  if (banner <= 0) return;
  banner -= dt;
  const a = Math.min(1, banner / 0.5, (2.2 - banner) / 0.3 + (calm ? 1 : 0));
  g.globalAlpha = Math.max(0, a); g.textAlign = 'center';
  // Each line shrinks to fit the screen: the longest Turkish tips are wider than a 320 px phone at full size.
  const fit = (text, px, y) => { g.font = `${px}px Georgia, serif`; const w = g.measureText(text).width, room = VW - 24; if (w > room) g.font = `${Math.floor(px * room / w)}px Georgia, serif`; g.fillText(text, VW / 2, y); };
  g.fillStyle = '#ffd9a0'; fit(bannerHeading(), 34, Y(150));
  g.fillStyle = '#f3e6cf'; fit(t(...bannerTip), 18, Y(150) + 32);
  const goal = goalLine();
  if (goal) { g.fillStyle = '#ffd27a'; fit(goal, 16, Y(150) + 60); }
  g.globalAlpha = 1;
}
function render(t, dt) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.drawImage(back, 0, 0, VW, VH);
  drawSky(t);
  if (mode === 'menu') { menuDrift(t); return; }
  if (mode === 'orbCard') { menuDrift(t); drawDemo(performance.now()); return; }
  const dawn = s.dawnMax ? 1 - s.dawn / s.dawnMax : 0;
  if (dawn > 0.5) { g.globalAlpha = (dawn - 0.5) * 0.5; g.fillStyle = dawnTint; g.fillRect(0, 0, VW, VH); g.globalAlpha = 1; }
  let sx = 0, sy = 0;
  if (shake > 0) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 40); }
  g.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
  flare = Math.max(0, flare - dt * 2); callPulse = Math.max(0, callPulse - dt * 1.5); relightPulse = Math.max(0, relightPulse - dt * 0.8); jarPulse = Math.max(0, jarPulse - dt * 2);
  drawLantern(t);
  drawThorns();
  drawWind(dt);
  drawCreatures(t);
  drawEffects(dt);
  drawThread(t);
  drawBat(t);
  drawParticles(dt);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawHud(t);
  if (mode === 'play' && keyFocus(canvas)) ring(g, kc.x, kc.y, finger.id === -2 && finger.down ? 9 : keyRadius);
  drawBanner(dt);
  if (mode === 'ending' && performance.now() >= endAt) finish();
}
// The red orb's demo, on its card: on the left a thread goes round mint fireflies and the orb and pays double; on the
// right round orange ones and the orb, and the ring breaks. One loop is 3.4 s; under reduced motion it holds the frame
// where both rings have just closed, with the orbs and the results in sight.
let demoT0 = 0;
const demo = $('orbDemo'), dg = demo.getContext('2d');
const DEMO = [[-22, -8], [14, -16], [-6, 18], [20, 12]];
function drawDemo(now) {
  const W2 = demo.width, H2 = demo.height, T = calm ? 1.62 : ((now - demoT0) / 1000) % 3.4;
  dg.clearRect(0, 0, W2, H2);
  dg.fillStyle = '#ffffff08'; dg.fillRect(0, 0, W2, H2);
  for (const [side, col] of [[0, 1], [1, 0]]) {
    const cx = W2 * (side ? 0.75 : 0.25), cy = H2 * 0.48, R = 62, draw = Math.min(1, T / 1.5), after = T - 1.5;
    const broke = side === 1 && after > 0, fly = broke ? Math.min(1, after / 0.6) : 0;
    // Fireflies and the orb; on the left they fly into the lantern after the ring closes.
    const pull = side === 0 && after > 0 ? Math.min(1, after / 0.7) : 0;
    dg.globalCompositeOperation = 'lighter';
    for (const [dx, dy] of DEMO) {
      const ox2 = broke ? dx * (1 + 1.6 * fly) : dx, oy2 = broke ? dy * (1 + 1.6 * fly) : dy;
      const x = cx + ox2 * (1 - pull), y = cy + oy2 * (1 - pull) - 40 * pull, r = 16 * (1 - 0.6 * pull);
      dg.globalAlpha = 1 - 0.8 * pull; dg.drawImage(sprites[col], x - r, y - r, 2 * r, 2 * r);
    }
    dg.globalCompositeOperation = 'source-over'; dg.globalAlpha = 1;
    if (!(side === 0 && after > 0.2)) drawOrb(dg, cx + 2 + (broke ? 50 * fly : 0), cy + 2 - (broke ? 30 * fly : 0), 11, now / 1000 + side);
    // The thread: drawn round, then a flash (left) or cracked pieces (right).
    dg.lineCap = 'round';
    if (!broke) {
      dg.strokeStyle = '#fff0cf'; dg.lineWidth = 2.2; dg.globalAlpha = after > 0 ? Math.max(0, 1 - after / 0.6) : 0.95;
      dg.beginPath(); dg.arc(cx, cy, R, -1.6, -1.6 + 6.4 * draw); dg.stroke();
      if (after > 0) { dg.fillStyle = COLOR[1]; dg.globalAlpha = 0.25 * Math.max(0, 1 - after / 0.5); dg.beginPath(); dg.arc(cx, cy, R, 0, 6.283); dg.fill(); }
    } else {
      dg.strokeStyle = '#ff5a4a'; dg.lineWidth = 2.4; dg.globalAlpha = Math.max(0, 1 - fly * 0.9);
      for (let q = 0; q < 10; q++) { const a0 = q * 0.628, m = a0 + 0.314, out = 26 * fly; dg.beginPath(); dg.arc(cx + Math.cos(m) * out, cy + Math.sin(m) * out + 20 * fly * fly, R, a0 + 0.06, a0 + 0.56); dg.stroke(); }
    }
    dg.globalAlpha = calm ? 1 : after > 0 ? Math.min(1, after / 0.25) : 0;
    dg.textAlign = 'center'; dg.font = '30px Georgia, serif'; dg.fillStyle = side ? '#ff8a7a' : '#ffe6bd';
    dg.fillText(side ? '0' : '×2', cx, H2 - 12);
    dg.globalAlpha = 1;
  }
}
// A few stars twinkle, and now and then one falls (never under reduced motion).
const SKY = Array.from({ length: 14 }, (_, i) => [mulberry(900 + i), mulberry(950 + i) * 0.36, 0.6 + mulberry(990 + i) * 1.8]);
let fallAt = 6, fallX = 0.3, fallY = 0.1;
function drawSky(t) {
  for (const [x, y, w] of SKY) {
    const a = calm ? 0.5 : 0.35 + 0.45 * Math.sin(t * w + x * 40);
    g.globalAlpha = Math.max(0, a); g.fillStyle = '#fff3dc'; g.fillRect(x * VW, band * 0.2 + y * VH, 1.6, 1.6);
  }
  g.globalAlpha = 1;
  if (calm) return;
  if (t > fallAt + 0.7) { fallAt = t + 7 + Math.random() * 12; fallX = 0.15 + Math.random() * 0.6; fallY = 0.04 + Math.random() * 0.2; }
  const p = (t - fallAt) / 0.7;
  if (p > 0 && p < 1) {
    const x = (fallX + 0.22 * p) * VW, y = (fallY + 0.1 * p) * VH, gr = g.createLinearGradient(x - 46, y - 21, x, y);
    gr.addColorStop(0, '#fff3dc00'); gr.addColorStop(1, '#fff3dc');
    g.strokeStyle = gr; g.globalAlpha = Math.sin(Math.PI * p) * 0.8; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 46, y - 21); g.lineTo(x, y); g.stroke(); g.globalAlpha = 1;
  }
}
// The menu shows a few fireflies drifting over the meadow.
function menuDrift(t) {
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    const x = VW * (0.5 + 0.42 * Math.sin(t * 0.13 * (1 + i % 3) + i * 1.7)), y = VH * (0.55 + 0.38 * Math.sin(t * 0.11 * (1 + i % 4) + i * 2.3));
    const b = brightness(FLY, i % 3, (t * 0.4 + i * 0.37) % 1), R = 11 * (0.75 + 0.35 * b);
    g.globalAlpha = 0.3 + 0.6 * b; g.drawImage(sprites[i % 3], x - R, y - R, 2 * R, 2 * R);
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1; if (dt < 0) dt = 0;
  keyStep(dt);
  if (mode === 'play' || mode === 'ending') {
    acc += dt;
    while (acc >= DT) { acc -= DT; tick(); }
  }
  render(now / 1000, mode === 'paused' ? 0 : dt);
}
requestAnimationFrame(frame);

const KINDS = ['', 'firefly', 'moth', 'golden', 'orb'];
window.__ring = Object.freeze({
  ready: true,
  get mode() { return mode; },
  get kind() { return kind; },
  get phase() { return s.phase; },
  get level() { return s.level; },
  get round() { return s.round; },
  get score() { return s.score; },
  get wicks() { return s.wicks; },
  get light() { return s.light; },
  get target() { return s.target; },
  get cleared() { return s.cleared; },
  get results() { return Array.from(s.results); },
  get rekindle() { return s.rekindle; },
  get fingerDown() { return finger.down; },
  get dawnLeft() { return s.dawnMax ? s.dawn / s.dawnMax : 0; },
  get threadPoints() { return s.t1 - s.t0; },
  get effects() { return effects.length; },
  get bestRing() { return s.bestRing; },
  get counts() { return { ...s.counts }; },
  get night() { return night; },
  get idea() { return s.def?.idea || ''; },
  get easy() { return easy; },
  get ringsLeft() { return s.ringsLeft || 0; },
  get meadow() { return stillN; },
  get settings() { return set.snapshot(); },
  get challenge() { const c = kind === 'night' && !easy ? challenge(night, s.level) : null; return c && { ...c, got: !!got[c.id], tally: { ...cst } }; },
  challenges() { return readJson(CKEY, null); },
  still() { return readJson(SKEY, null); },
  get rules() { return { fair: !!s.opts.fair, relight: !!s.opts.relight }; },
  // The options a run was started with (2026-12-22); `rules` keeps its old shape, which check.mjs compares whole.
  get options() { return { lift: !!s.opts.lift, still: s.opts.still || 0, threadScale: s.opts.threadScale || 1 }; },
  get fx() { return fxLog(); },
  get picture() { return !!picture; },
  get shareText() { return shareText; },
  map() { return { ox, oy, sc, width: FW, height: FH }; },
  thorns() { return Array.from(s.def?.thorn || [], (v, k) => k % 2 ? Y(v) : X(v)); },
  cursor() { return { x: kc.x, y: kc.y, down: finger.id === -2 && finger.down }; },
  creatures() {
    const out = [];
    for (let i = 0; i < MAXC; i++) if (s.kind[i]) out.push({ i, kind: KINDS[s.kind[i]], col: s.col[i], x: X(s.x[i]), y: Y(s.y[i]), scared: s.scare[i] > 0, noticing: s.kind[i] === MOTH && s.notice[i] > 0 && s.notice[i] <= NOTICE, big: !!s.heavy[i], asleep: asleep(s, i) });
    return out;
  },
  save() { return readJson(KEY, null); },
  nights() { return readJson(NKEY, null); },
});

// The notice is on the menu card, seen before Play; the switch is on the pause card.
rec.notice($('menu').firstElementChild);
rec.toggle($('paused').firstElementChild);
// The orb card can be the first card a player sees (?orb=1), so it carries the notice too.
rec.notice($('orbCard').firstElementChild);
// ?orb=1 opens the red orb's card at once (the link in the reply to the tester who asked for it).
if (query.get('orb') === '1' && !practising) openOrb();
