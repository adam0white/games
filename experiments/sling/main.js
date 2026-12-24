// Seed Sling's page: input, drawing, sound, cards and saves. Every rule lives in sim.js.
import { DT, RADIUS, MAX_PULL, LEVELS, KINDS, KIND_IDS, level, daily as dailyGarden, keepDaily, hasDaily, create, select, choose, launch, step, preview, weedPreview, windAt, birdAt, score, starsFor, total, remaining, busy } from './sim.js';
import { openTo, watch, why, widen, betterRun, mainCause, replayThrow } from './page-notes.js';
import { WORDS } from './words.js';
import { read, write, readJson, writeJson } from '../kit/save.js';
import { clubScore } from '../kit/club.js';
import * as profile from '../kit/profile.js';
import { sound, musicSwitch } from '../kit/audio.js';
import { onLeave, isPauseKey, onControl } from '../kit/pause.js';
import { keyLine, resultCard } from '../kit/keys.js';
import { screens } from '../kit/screens.js';
import { hint } from '../kit/hint.js';
import { playZoom } from '../kit/zoom.js';
import { lab, agentRun } from '../kit/lab.js';
import { home } from '../kit/home.js';
import { tomorrow } from '../kit/tomorrow.js'; // one quiet line on a daily's result: when the next one comes, and /today/
import { words } from '../kit/i18n.js';
import { settings } from '../kit/settings.js';
import { feedback } from '../kit/fx.js';
import { dayCard, starMarks } from '../kit/daycard.js';
import { dayShare } from '../kit/share.js';

playZoom({ surface: '#c, #flowers' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const $ = id => document.getElementById(id), query = new URLSearchParams(location.search);
const { t, lang, setLang, apply } = words(WORDS);
const tip = keyLine(() => t('keys')); // with ?keys=1 (docs/agent-play.md)

// ---- Saves. `sling-save` is written exactly as before the rebuild: v, stars, best, days, sound, look, level, runs.
// Its `stars` and `level` belong to the fifteen lessons the game had then and are never changed again. The gardens
// of this version keep their own record under a second key, `sling-gardens`: { v, g: stars per garden, at: the
// furthest garden reached }. A player whose old save had reached lesson n finds the first n + 1 new gardens open.
const old = readJson('sling-save', {}), played = Number(old?.runs) > 0;
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
const save = {
  v: 1,
  stars: Array.from({ length: 15 }, (_, i) => int(old?.stars?.[i], 0, 3)),
  best: Math.max(0, Number(old?.best) || 0), days: {},
  sound: old?.sound !== false, look: old?.look === 'dusk' ? 'dusk' : 'dawn',
  level: int(old?.level, 0, 14), runs: Math.max(0, Number(old?.runs) || 0),
};
if (old?.days && typeof old.days === 'object') for (const [d, v] of Object.entries(old.days).sort()) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isInteger(v?.seeds) && v.seeds > 0 && Number.isFinite(v.seconds) && v.seconds >= 0 && Number.isInteger(v.score)) save.days[d] = v;
}
const was = readJson('sling-gardens', {});
const prog = { v: 1, g: Array.from({ length: LEVELS }, (_, i) => int(was?.g?.[i], 0, 3)), at: int(was?.at, 0, LEVELS - 1) };
// Another tab may have written since this one read (sweep 2026-12-02: a second tab erased stars and relocked a garden),
// so each write first folds in what is stored: stars and unlocks by maximum, each day's result by fewest seeds then
// shortest time. Sound and look are this tab's last choice.
const better = (a, b) => !b || a.seeds < b.seeds || (a.seeds === b.seeds && a.seconds < b.seconds);
function store() {
  const now = readJson('sling-save', {});
  if (now?.days && typeof now.days === 'object') for (const [d, v] of Object.entries(now.days)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isInteger(v?.seeds) && v.seeds > 0 && Number.isFinite(v.seconds) && v.seconds >= 0 && Number.isInteger(v.score) && better(v, save.days[d])) save.days[d] = v;
  }
  save.best = Math.max(save.best, Number(now?.best) || 0); save.runs = Math.max(save.runs, Number(now?.runs) || 0);
  writeJson('sling-save', save);
}
function keep() {
  const now = readJson('sling-gardens', {});
  prog.g = prog.g.map((n, i) => Math.max(n, int(now?.g?.[i], 0, 3))); prog.at = Math.max(prog.at, int(now?.at, 0, LEVELS - 1));
  writeJson('sling-gardens', prog);
}
const open = () => Math.max(prog.at, Math.min(save.level, LEVELS - 1));   // the furthest garden that may be played
// Each garden's best finish (2026-12-22, a new key): `sling-bests` = { v: 1, g: { <garden key>: [seeds, seconds] } }, fewest
// seeds first, then the shorter time. Keyed by the garden's name in levels.js, so more gardens never move an entry.
// Practice runs never write it.
const bestsRead = () => { const b = readJson('sling-bests', {}), out = {}; if (b?.g && typeof b.g === 'object') for (const [k, v] of Object.entries(b.g)) if (/^[a-z]{1,16}$/.test(k) && Array.isArray(v) && Number.isInteger(v[0]) && v[0] > 0 && Number.isFinite(v[1]) && v[1] >= 0) out[k] = [v[0], Math.floor(v[1])]; return out; };
const bests = bestsRead();
function keepBest(key, seeds, secs) {
  const run = [seeds, Math.floor(secs)], now = bestsRead();
  for (const [k, v] of Object.entries(now)) if (betterRun(v, bests[k])) bests[k] = v;   // another tab may have written
  const had = !!bests[key], isNew = betterRun(run, bests[key]);   // had: after the other tabs' bests are in
  if (isNew) bests[key] = run;
  writeJson('sling-bests', { v: 1, g: bests });
  return isNew && had;   // a first finish is a best, but not a NEW best
}
const starSum = () => prog.g.reduce((a, b) => a + b, 0);

const snd = sound({ on: () => save.sound, music: { preset: 'flute', bpm: 76, key: -2, volume: 0.8 } });
const rec = home(lab('sling', { lang, notice: 'b' }), { slug: 'sling', back: ['#menu .card', '#done .card'], lang });
// The device-wide Music switch (kit/audio.js musicSwitch, beads lab-13r): the bed only; Sound stays the master.
const mus = musicSwitch({ rec, buttons: ['music'], words: on => t(on ? 'musicOn' : 'musicOff') });
Object.assign(rec.notice($('menu').firstElementChild)?.style ?? {}, { position: 'static', transform: 'none', width: 'auto', maxWidth: '100%', margin: '10px 0 0', padding: '0', background: 'none', color: 'inherit', boxShadow: 'none', textAlign: 'center' }); rec.toggle($('paused').firstElementChild);
const { fx, log: fxLog } = feedback({ canSound: () => save.sound });
// Choices that could go either way are settings with a recorded default (kit/settings.js).
const set = settings('sling', {
  guide: { values: ['auto', 'full', 'short'], def: 'auto' },
  pace: { values: ['steady', 'quick'], def: 'steady' },
  pouch: { values: ['tight', 'roomy'], def: 'tight' },
  help: { values: ['off', 'wide'], def: 'off' },   // practice: wider patches, the whole arc, nothing saved (lab-6tue)
}, { rec });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let screen = 'menu', s = null, isDaily = false, date = '', at = 0, par = 1, seconds = 0, finalScore = 0, acc = 0, last = performance.now(), clock = 0, endDelay = 0;
let finger = null, keyAim = { dx: -44, dy: 80 }, thrown = [], shake = 0, boardEpoch = 0, boardRequest = 0, threw = false, keyed = false, optsFrom = 'menu', running = false, flash = 0;
let particles = [], rings = [], texts = [], sparks = [], blooms = new Map(), wilt = new Map(), weedLine = null, weedLineFor = null;
// Page-only notes (page-notes.js): the flight being watched, its fading trail, why the last seed did not take, what
// this run lost seeds to, whether this run is practice, and the replay of a won run.
let flight = null, trail = null, missLine = '', tally = {}, practice = false, realFor = -1, runExtra = 0, film = null, newBest = false;
const garden = $('garden'), cv = $('c'), g = cv.getContext('2d');
let W = 360, H = 640, dpr = 1;
const map = { x: 0, y: 70, scale: 1 };

const show = screens(['menu', 'paused', 'opts', 'levels', 'done'], name => {
  screen = name;
  const playing = name === 'play';
  $('hud').style.display = playing ? 'flex' : 'none';
  $('footer').style.display = playing ? 'block' : 'none';
  $('pouch').style.display = playing ? 'flex' : 'none';
  syncFlowers();
});

// ---- Sound. Every action answers through fx(), so a check can read which actions were answered.
const tone = (f = 440, d = 0.12, v = 0.055, type = 'sine', slide = 0) => snd.tone(f, d, v, type, slide);
const SCALE = [392, 440, 494, 587, 659, 784, 880, 988, 1175, 1319, 1568];
const note = n => SCALE[Math.min(SCALE.length - 1, Math.max(0, n))];
document.addEventListener('click', e => { if (e.target.closest('button')) { snd.unlock(); fx('button', () => tone(440, 0.045, 0.025, 'sine', 130)); } });

function layout() {
  W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const cs = getComputedStyle($('probe')), top = parseFloat(cs.paddingTop) || 0, bottom = parseFloat(cs.paddingBottom) || 0;
  const head = 98, foot = 54;   // the top bar and two lines of the idea line; the pouch
  map.scale = Math.min((W - 16) / 360, (H - top - bottom - head - foot) / 560, 1.5);
  map.x = (W - 360 * map.scale) / 2;
  map.y = top + head + (H - top - bottom - head - foot - 560 * map.scale) / 2;
  syncFlowers();
}
addEventListener('resize', layout); layout();

// ---- Text
function retext() {
  apply();
  document.title = t('title'); tip.update();
  cv.setAttribute('aria-description', t('keys'));
  $('name').placeholder = t('namePh');
  $('play').textContent = starSum() || prog.at ? t('playAt', { n: Math.min(LEVELS, prog.at + 1) }) : t('play');
  $('bestLine').textContent = starSum() ? t('stars', { n: starSum(), max: LEVELS * 3 }) + (save.best ? ' · ' + t('best', { n: save.best }) : '') : save.best ? t('best', { n: save.best }) : '';
  $('sound').textContent = t(save.sound ? 'soundOn' : 'soundOff'); mus.draw();
  for (const b of document.querySelectorAll('[data-look]')) b.setAttribute('aria-pressed', String(b.dataset.look === save.look));
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang()));
  document.body.dataset.look = save.look;
  redrawSettings(); updateHud(); pouch();
  if (screen === 'done') doneText();
  if (screen === 'levels') picker();
}
const redrawSettings = set.panel($('settings'), {
  label: id => t('set_' + id), name: (id, v) => t(`${id}_${v}`), what: (id, v) => t(`what_${id}_${v}`),
});

function menu() { realFor = -1; boardEpoch++; snd.release(); finger = null; show('menu'); retext(); }

function endRun(outcome, extra = {}) {
  if (!running) return;
  running = false;
  rec.end(outcome, { daily: isDaily, date: isDaily ? date : null, level: isDaily ? null : at + 1, seeds: s.seeds, left: total(s), seconds: Math.floor(seconds), par, chain: s.best, bare: remaining(s), ...extra });
}
function begin(d = false, index = prog.at) {
  endRun('restart');
  boardEpoch++; snd.unlock(); snd.release();
  finger = null; particles = []; rings = []; texts = []; sparks = []; blooms.clear(); wilt.clear(); shake = 0; flash = 0; weedLine = null; weedLineFor = null;
  flight = null; trail = null; missLine = ''; tally = {}; film = null; newBest = false;
  const sameDay = d && isDaily && !!date && hasDaily(date);
  isDaily = d; at = Math.max(0, Math.min(LEVELS - 1, index));
  date = sameDay ? date : dayKey();   // a retry keeps the date the run began with, across midnight
  // Practice (a setting, off by default; never today's garden): the same garden with wider patches. "Play it for stars"
  // on a practice card makes that garden real, restarts and retries included, until the player leaves it.
  if (d || at !== realFor) realFor = -1;
  practice = !d && set.get('help') === 'wide' && realFor !== at;
  const l = d ? dailyGarden(date) : practice ? widen(level(at)) : level(at);
  runExtra = set.get('pouch') === 'roomy' ? 2 : 0;
  s = create(l, { extra: runExtra });
  $('flowers').replaceChildren();
  par = l.par; seconds = 0; acc = 0; endDelay = 0; finalScore = 0; threw = false; thrown = []; keyed = false; keyAim = { dx: -44, dy: 80 };
  save.runs++; store();
  show('play');
  running = true;
  rec.start({ ...set.snapshot(), ...mus.snapshot(), look: save.look, lang: lang(), daily: d, date: d ? date : null, level: d ? null : at + 1, par, given: total(s), practice });
  if (d) boardTicket();
  updateHud(); pouch();
}

// ---- The pouch: one chip per seed kind the garden gives, with how many are left. Tap a chip to load that kind.
const ICON = {
  d: '<svg viewBox="0 0 28 28"><g stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none"><path d="M14 25V13"/><path d="M14 13 6 6M14 13l-4-9M14 13V3M14 13l4-9M14 13l8-7"/></g><ellipse cx="14" cy="24" rx="2.2" ry="3.4" fill="#8e6946"/></svg>',
  a: '<svg viewBox="0 0 28 28"><path d="M7 13c0 7 3 11 7 12 4-1 7-5 7-12z" fill="#b07a3c"/><path d="M5 13c0-5 4-7 9-7s9 2 9 7z" fill="#6e4a26"/><path d="M14 6V3" stroke="#6e4a26" stroke-width="2" stroke-linecap="round"/></svg>',
  p: '<svg viewBox="0 0 28 28"><g fill="#fffef4" stroke="#9bb0a0" stroke-width="1"><circle cx="9" cy="12" r="5.5"/><circle cx="18" cy="11" r="6.5"/><circle cx="14" cy="16" r="6"/></g><ellipse cx="14" cy="24" rx="1.8" ry="2.8" fill="#8e6946"/></svg>',
};
function pouch() {
  const box = $('pouch');
  if (!s) return;
  const kinds = KIND_IDS.filter(k => k === 'd' || s.level.pouch[k]);
  if (box.dataset.kinds !== kinds.join('')) {
    box.dataset.kinds = kinds.join(''); box.replaceChildren();
    for (const k of kinds) {
      const b = document.createElement('button');
      b.dataset.kind = k; b.innerHTML = ICON[k] + '<span></span>';
      b.addEventListener('click', () => pick(k));
      box.append(b);
    }
  }
  for (const b of box.children) {
    const k = b.dataset.kind, n = s.left[k];
    b.lastElementChild.textContent = n;
    b.setAttribute('aria-label', `${t('kind_' + k)}: ${n}`);
    b.setAttribute('aria-pressed', String(s.kind === k && n > 0));
    b.classList.toggle('none', !n);
    b.classList.toggle('low', total(s) === 1 && n === 1);
  }
}
function pick(k) {
  if (!s || screen !== 'play') return;
  if (choose(s, k)) fx('kind', () => tone(k === 'a' ? 300 : k === 'p' ? 760 : 520, 0.09, 0.04, 'triangle', 60));
  s.events.length = 0; pouch();
  // A chip picked from the keyboard hands focus to the garden, so Space slings and does not press the chip again (lab-8g0v).
  if (document.activeElement?.closest?.('#pouch')) cv.focus({ preventScroll: true });
}

function updateHud() {
  if (!s) return;
  syncFlowers();
  $('gardenLabel').textContent = isDaily ? t('today', { d: t.day(date) }) : practice ? t('practice', { n: at + 1 }) : t('garden', { n: String(at + 1).padStart(2, '0'), max: LEVELS });
  $('seedsLabel').textContent = t('n_' + s.level.key);
  const all = s.level.platforms.filter(p => p.target).length, f = $('footer');
  // The line before the first throw: the garden's new piece, or what a later garden asks (b_<key>), or today's.
  const idea = threw ? '' : s.level.idea ? t('i_' + s.level.idea) : isDaily ? t('i_daily') : WORDS.en['b_' + s.level.key] ? t('b_' + s.level.key) : '';
  f.classList.toggle('idea', !!idea && !finger);
  f.textContent = finger && Math.hypot(finger.dx, finger.dy) >= 8 ? t('release') : s.phase === 'weed' ? t('weedTurn') : s.seed || s.pending.length ? t('flying')
    : idea || (missLine && t(missLine)) || (total(s) === 1 ? t('lastSeed') + ' ' : '') + t('patches', { a: all - remaining(s), b: all });
}

function pause() {
  hurry = null;
  if (screen !== 'play' || s?.status !== 'play') return;
  finger = null; acc = 0; show('paused'); snd.hold(); retext();
}
function resume() { if (screen !== 'paused') return; snd.release(); show('play'); acc = 0; last = performance.now(); }
onLeave(pause);

$('play').onclick = () => begin(false, query.has('level') ? int(Number(query.get('level')) - 1, 0, LEVELS - 1) : prog.at);
// Today's garden is built by a worker as soon as the page opens, so the tap on it starts at once. If the tap comes
// first, the button shows it is working until the worker answers; without a worker the page builds it itself.
const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const dayKey = () => validDate(query.get('date') || '') ? query.get('date') : new Date().toISOString().slice(0, 10);
let worker = null, waiting = '', asked = '';
function warm(key) {
  if (hasDaily(key) || asked === key) return;
  try {
    worker ||= new Worker(new URL('./daily-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => { if (e.data?.garden) keepDaily(e.data.garden); if (waiting === e.data?.key) startDaily(); };
    worker.onerror = e => { e.preventDefault?.(); worker = null; if (waiting) startDaily(); };
    asked = key; worker.postMessage(key);
  } catch { worker = null; }
}
function startDaily() { waiting = ''; $('daily').classList.remove('busy'); if (screen === 'menu' || screen === 'done') begin(true); }
$('daily').onclick = () => {
  const key = dayKey();
  if (hasDaily(key)) return begin(true);
  warm(key);
  if (!worker) return begin(true);
  waiting = key; $('daily').classList.add('busy');
  setTimeout(() => { if (waiting === key) startDaily(); }, 8000);
};
warm(dayKey());
$('pause').onclick = pause; $('resume').onclick = resume;
$('restart').onclick = () => { if (screen === 'play') begin(isDaily, at); };
$('retry').onclick = () => begin(isDaily, at);
$('quit').onclick = () => { endRun('left'); menu(); };
$('again').onclick = () => begin(isDaily, at);
$('doneMenu').onclick = menu;
$('next').onclick = () => { if (s.status === 'won' && practice) { realFor = at; begin(false, at); } else if (s.status !== 'won') begin(isDaily, at); else if (at === LEVELS - 1) begin(true); else begin(false, at + 1); };
$('levelsBack').onclick = menu;
$('options').onclick = () => { optsFrom = 'menu'; show('opts'); retext(); };
$('options2').onclick = () => { optsFrom = 'paused'; show('opts'); retext(); };
$('optsBack').onclick = () => { show(optsFrom); retext(); };
$('sound').onclick = () => { save.sound = !save.sound; store(); set.track('sound', save.sound ? 'on' : 'off', save.sound ? 'off' : 'on'); retext(); };
for (const b of document.querySelectorAll('[data-look]')) b.onclick = () => {
  if (save.look !== b.dataset.look) set.track('look', b.dataset.look, save.look);
  save.look = b.dataset.look; store(); retext();
};
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => { setLang(b.dataset.lang); retext(); };
function picker() {
  const box = $('levelPicker'); box.replaceChildren();
  for (let i = 0; i < LEVELS; i++) {
    const b = document.createElement('button'), st = document.createElement('small');
    b.textContent = i + 1; b.disabled = i > open(); b.classList.toggle('here', i === prog.at); b.classList.toggle('par', prog.g[i] === 3);
    b.setAttribute('aria-label', `${i + 1}. ${t('n_' + level(i).key)}`);
    st.textContent = prog.g[i] ? '★'.repeat(prog.g[i]) : i > open() ? '🔒' : '·';
    b.append(st); b.onclick = () => begin(false, i); box.append(b);
  }
  $('pickNote').textContent = open() < LEVELS - 1 ? t('locked', { n: open() + 1 }) : '';
}
$('gardens').onclick = () => { show('levels'); picker(); };

// ---- Input: press anywhere and pull back; a press on a flower slings from that flower.
// Each flower is also a native button. Keep the nodes stable while tabbing or resizing.
function syncFlowers() {
  const box = $('flowers');
  box.hidden = screen !== 'play' || !s || busy(s);
  if (box.hidden) { $('aimStatus').textContent = ''; return; }
  for (const [i, f] of s.flowers.entries()) {
    let b = box.children[i];
    if (!b) {
      b = document.createElement('button');
      b.onclick = e => { if (!e.detail && !finger && screen === 'play' && !busy(s)) aimFrom(i); };
      box.append(b);
    }
    b.setAttribute('aria-label', t('flower', { n: i + 1 }));
    b.setAttribute('aria-pressed', String(i === s.selected));
    b.style.left = map.x + f.x * map.scale + 'px';
    b.style.top = map.y + (f.y - 19) * map.scale + 'px';
    b.style.width = b.style.height = 56 * map.scale + 'px';
  }
}
function pickFlower(i) {
  if (i === s.selected || !select(s, i)) return;
  s.events.length = 0;
  fx('select', () => tone(540 + i * 55, 0.08, 0.035)); burst(s.flowers[i].x, s.flowers[i].y - 20, '#e7b96a', 5);
  syncFlowers();
}
function aimFrom(i) {
  pickFlower(i);
  keyed = true;
  cv.focus({ preventScroll: true }); // Space now slings instead of pressing a focused button again.
  const { dx, dy } = keyAim;
  $('aimStatus').textContent = t(dx > 0 ? 'aimLeft' : 'aimRight', {
    n: s.selected + 1, a: Math.round(Math.atan2(Math.abs(dx), dy) * 180 / Math.PI), p: Math.round(Math.hypot(dx, dy) * 100 / MAX_PULL),
  });
}
const HURRY = 3;
let hurry = null;
const point = e => ({ x: (e.clientX - map.x) / map.scale, y: (e.clientY - map.y) / map.scale });
function pull(p) {
  if (!finger) return;
  let dx = p.x - finger.x, dy = p.y - finger.y;
  const len = Math.hypot(dx, dy);
  if (len > 100) { dx *= 100 / len; dy *= 100 / len; }
  // A soft tick each time the pull grows by a notch, so the sling is felt as well as seen.
  const notch = Math.floor(Math.hypot(dx, dy) / 12);
  if (notch !== finger.notch) { finger.notch = notch; if (notch > 0) fx('stretch', () => tone(180 + notch * 22, 0.03, 0.012, 'triangle')); }
  const armed = Math.hypot(dx, dy) >= 8, was = Math.hypot(finger.dx, finger.dy) >= 8;
  finger.dx = dx; finger.dy = dy;
  if (armed !== was) updateHud();
}
garden.addEventListener('pointerdown', e => {
  if (screen === 'film') return;   // the replay closes on the click below
  trail = null;   // the last flight's fading trail never stays under a new pull (lab-6tue: it read as an aim guide)
  if (screen !== 'play' || s.status !== 'play' || finger) return;
  e.preventDefault(); snd.unlock();
  // A press held during a flight hurries it (2026-12-14 playtest: a six-seed garden was mostly waiting). Not in today's
  // garden: the board's run ticket must be at least as old as the replay takes at the quick pace (workers/lab-ai
  // slingProof), so a hurried run shared at once would be turned away.
  if (busy(s)) { if (!isDaily) hurry = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch {} return; }
  try { cv.setPointerCapture(e.pointerId); } catch {}
  const p = point(e);
  // Hit areas overlap on small screens. Use the nearest flower, regardless of bloom order.
  let index = s.selected, best = Math.max(28, 24 / map.scale);
  for (const [i, f] of s.flowers.entries()) {
    const d = Math.hypot(f.x - p.x, f.y - 19 - p.y);
    if (d < best) { index = i; best = d; }
  }
  keyed = false; $('aimStatus').textContent = '';
  pickFlower(index);
  finger = { id: e.pointerId, ...p, dx: 0, dy: 0, notch: 0 };
  updateHud();
});
// A press closes the replay. On the click, not the press: the card comes back under the finger, and a card button
// must not take the same tap.
garden.addEventListener('click', () => { if (screen === 'film') filmEnd(); });
garden.addEventListener('pointermove', e => { if (finger && e.pointerId === finger.id && screen === 'play') pull(point(e)); });
garden.addEventListener('pointerup', e => {
  if (e.pointerId === hurry) hurry = null;
  if (!finger || e.pointerId !== finger.id) return;
  pull(point(e));
  const f = finger; finger = null;
  if (screen === 'play' && Math.hypot(f.dx, f.dy) >= 8) fling(f.dx, f.dy);
  updateHud();
});
garden.addEventListener('pointercancel', e => {
  if (e.pointerId === hurry) hurry = null;
  if (e.pointerId === finger?.id) { finger = null; updateHud(); }
});
// Each throw is kept for today's board as [tick, flower, kind, dx, dy] (proof.mjs). The pull is rounded to 1/100 of a
// unit before it reaches the rules, so the numbers sent are short and the server replays exactly the throw made here.
function fling(dx, dy) {
  dx = Math.round(dx * 100) / 100; dy = Math.round(dy * 100) / 100;
  const at = s.tick, from = s.selected, held = s.kind;
  if (launch(s, dx, dy) === false) return;
  thrown.push([at, from, held, dx, dy]);
  const kind = s.seed ? s.seed.kind : s.kind;
  keyAim = { dx, dy }; threw = true; keyed = false; missLine = ''; trail = null;
  const f = s.flowers[s.selected];
  fx('sling', () => { tone(kind === 'a' ? 250 : 370, 0.18, 0.065, 'triangle', kind === 'p' ? 620 : 420); snd.noise(0.07, 0.03, 2600); });
  burst(f.x, f.y - 18, '#fffbea', 8); blooms.set('k' + s.selected, clock);
  rec.event('sling', { from: s.selected, kind, dx: Math.round(dx), dy: Math.round(dy), seeds: s.seeds });
  updateHud(); pouch();
}
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement || onControl(e)) return; // Space on Pause pauses: it never slings
  if (isPauseKey(e)) { e.preventDefault(); if (screen === 'film') filmEnd(); else if (screen === 'paused') resume(); else pause(); return; }
  if (screen !== 'play' || !s || busy(s) || s.status !== 'play') return;
  const k = e.key;
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'f', 'F', 'r', 'R', '1', '2', '3'].includes(k)) return;
  e.preventDefault();
  if (finger && k !== 'r' && k !== 'R') return; // A held pull owns its flower and aim until release.
  if (k === 'f' || k === 'F') aimFrom((s.selected + 1) % s.flowers.length);
  else if (k === ' ') { if (!e.repeat) fling(keyAim.dx, keyAim.dy); }
  else if (k === 'r' || k === 'R') begin(isDaily, at);
  else if ('123'.includes(k)) pick(KIND_IDS[Number(k) - 1]);
  else {
    if (k === 'ArrowLeft') keyAim.dx += 3; if (k === 'ArrowRight') keyAim.dx -= 3;
    if (k === 'ArrowUp') keyAim.dy += 3; if (k === 'ArrowDown') keyAim.dy -= 3;
    const m = Math.hypot(keyAim.dx, keyAim.dy);
    if (m > 100) { keyAim.dx *= 100 / m; keyAim.dy *= 100 / m; }
    aimFrom(s.selected);
  }
});
hint(garden, { kind: 'hold-and-move', key: 'sling:hint', when: () => screen === 'play' && s?.status === 'play' && !busy(s), played, label: t('pull'), bottom: 150 });

// ---- Effects
function burst(x, y, col, n = 18, speed = 1) {
  for (let i = 0; i < (calm ? Math.min(n, 5) : n); i++) {
    const a = i * 2.39996 + clock * 7;
    particles.push({ x, y, vx: Math.cos(a) * (12 + i % 5 * 7) * speed, vy: Math.sin(a) * (12 + i % 6 * 8) * speed - 25, life: 0.7 + (i % 4) * 0.15, col, r: 1.5 + i % 3 });
  }
}
const ring = (x, y, col, max = 34) => { if (!calm) rings.push({ x, y, t: 0, col, max }); };
const say = (x, y, str, col = '#25493e') => texts.push({ x: Math.max(40, Math.min(320, x)), y, t: 0, str, col });
const PETAL = ['#e7b36a', '#d98d7f', '#e7d6ab', '#a9b3cd', '#f3e9cb', '#e58fa6'];
function events() {
  const l = s.level, mid = i => ({ x: l.platforms[i].x + l.platforms[i].w / 2, y: l.platforms[i].y });
  for (const e of s.events) {
    if (e.e === 'flower') {
      const f = s.flowers[e.index], n = e.chain;
      blooms.set(e.index, clock);
      burst(f.x, f.y - 24, PETAL[Math.abs(f.seed) % PETAL.length], 22); burst(f.x, f.y - 24, '#fffbea', 8, 0.6); ring(f.x, f.y - 22, '#f2c169', 30 + n * 4);
      fx('bloom', () => { tone(note(n + 1), 0.3, 0.07, 'triangle', 30); tone(note(n + 3), 0.22, 0.03, 'sine'); });
      if (!calm) shake = Math.max(shake, 1.5 + Math.min(4, n));
      if (e.how === 'burst' && n >= 2) say(f.x, f.y - 46, t('e_chain', { n }), '#b0742c');
      if (e.how === 'acorn') ring(f.x, f.y - 10, '#8b5fa8', 40);
    } else if (e.e === 'burst') {
      const c = mid(e.platform);
      ring(c.x, c.y - 12, '#f2c169', l.platforms[e.platform].pod); burst(c.x, c.y - 20, '#f6d77d', 36, 1.8); flash = calm ? 0 : 0.25;
      fx('burst', () => { snd.noise(0.22, 0.09, 1400); tone(196, 0.3, 0.06, 'triangle', 200); });
      for (const p of s.pending) if (p.from === e.platform) { const to = mid(p.platform); sparks.push({ x0: c.x, y0: c.y - 14, x1: to.x, y1: to.y - 10, t: 0, life: (p.at - s.tick) * DT }); }
    } else if (e.e === 'bounce' || e.e === 'wall') {
      fx('bounce', () => tone(e.e === 'wall' ? 180 : 230, 0.09, 0.06, 'triangle', 250)); shake = calm ? 0 : 3; burst(e.x, e.y, '#b5bbab', 8);
    } else if (e.e === 'break') {
      fx('break', () => { snd.noise(0.25, 0.12, 700); tone(140, 0.2, 0.07, 'square', -60); }); shake = calm ? 0 : 6;
      const w = l.walls[e.wall]; for (let y = w.y; y < w.y + w.h; y += 26) burst(w.x, y, '#a07a4c', 5, 1.4);
      say(e.x, e.y - 14, t('e_break'), '#7a5630');
    } else if (e.e === 'lost') {
      const col = e.reason === 'water' ? '#a0c7c4' : e.reason === 'bird' ? '#fffdf2' : '#9aa593';
      fx('lost', () => { snd.noise(0.13, 0.06, e.reason === 'water' ? 900 : 500); tone(e.reason === 'bird' ? 620 : 220, 0.16, 0.04, e.reason === 'bird' ? 'square' : 'sine', e.reason === 'bird' ? -300 : -100); });
      burst(e.x, e.y, col, 12);
      if (e.reason === 'water') ring(e.x, e.y, '#d4ece0', 22);
      // Why it did not take (page-notes.js): the rules' reason, or "just missed" beside the patch it fell past, or
      // "only from above" where it rose through a patch. The footer keeps the from-above rule until the next throw.
      const cause = why(flight, e.reason), spot = cause === 'near' ? flight.near : cause === 'under' ? flight.under : e;
      if (!film) { tally[cause] = (tally[cause] || 0) + 1; if (cause === 'under') missLine = 'whyUnder'; }   // a key: the line follows a language switch
      if (cause === 'near') ring(spot.x, spot.y - 4, '#c98f2e', 16);
      if (WORDS.en['e_' + cause]) say(spot.x, Math.max(34, Math.min(548, spot.y - 18)), t('e_' + cause), '#7a4b4b');
      if (!film && cause !== e.reason) rec.event('miss', { why: cause });
    } else if (e.e === 'land') {
      // A seed on a patch that already blooms: spent, and the sling moves there.
      const f = s.flowers[e.index];
      fx('land', () => tone(330, 0.1, 0.04, 'sine', -60)); burst(f.x, f.y - 20, '#e7d6ab', 7, 0.7); blooms.set('k' + e.index, clock);
      if (!film) tally.again = (tally.again || 0) + 1;
      say(f.x, Math.max(34, f.y - 66), t('e_again'), '#7a4b4b');
    } else if (e.e === 'bee-release') {
      fx('beeOff', () => tone(620, 0.12, 0.03, 'sawtooth', -220)); burst(e.x, e.y, '#e7b96a', 6, 0.6);
    } else if (e.e === 'bee') {
      fx('bee', () => tone(300, 0.4, 0.035, 'sawtooth', 320)); burst(e.x, e.y, '#e7b96a', 10);
    } else if (e.e === 'scare') {
      fx('scare', () => tone(700, 0.12, 0.03, 'square', 200)); burst(e.x, e.y, '#fffdf2', 8);
    } else if (e.e === 'weed-launch') {
      fx('weed', () => tone(120, 0.22, 0.06, 'sawtooth', 90));
    } else if (e.e === 'weed-take') {
      const c = mid(e.platform); wilt.set(e.platform, clock);
      fx('taken', () => { tone(196, 0.18, 0.06, 'sawtooth', -40); tone(147, 0.3, 0.05, 'sawtooth', -30); }); burst(c.x, c.y - 10, '#8b5fa8', 18); ring(c.x, c.y - 8, '#8b5fa8', 36); shake = calm ? 0 : 4;
      say(c.x, c.y - 30, t('e_taken'), '#6d3f8a');
    } else if (e.e === 'weed-miss') {
      fx('denied', () => tone(520, 0.1, 0.04, 'triangle', 180)); burst(e.x, e.y - 8, '#c9b5d6', 8);
      if (e.reason === 'taken') say(e.x, e.y - 30, t('e_denied'), '#286450');
    } else if (e.e === 'root') {
      const c = mid(e.platform);
      fx('root', () => { snd.noise(0.3, 0.1, 500); [392, 523, 659].forEach((f, i) => setTimeout(() => tone(f, 0.25, 0.05, 'triangle'), i * 70)); });
      burst(c.x, c.y - 16, '#8b5fa8', 40, 1.6); ring(c.x, c.y - 10, '#8b5fa8', 60); shake = calm ? 0 : 6; say(c.x, c.y - 44, t('e_root'), '#286450');
      for (const i of e.cleared) { const m = mid(i); burst(m.x, m.y - 8, '#8b5fa8', 12); }
    } else if (e.e === 'clear') {
      const c = mid(e.platform); burst(c.x, c.y - 8, '#8b5fa8', 14);
    } else if (e.e === 'won') {
      if (!film) rec.event('bloomed', { seeds: s.seeds, chain: s.best });
    }
  }
  s.events.length = 0;
  updateHud(); pouch();
}

// ---- The end of a garden
// A won daily hides Next and has a name to type and a board: it is left as it is.
const doneKeys = resultCard('done', () => screen === 'done' ? $('next') : null, { title: ['doneTitle'], text: ['stars', 'doneScore', 'doneHow', 'doneBest'] }); // kit/keys.js
let doneInfo = null;
// settle() keeps the result on the frame the garden ends; finish() shows it after the bloom (sweep 2026-12-02: a
// Restart or a closed tab during the bloom lost a completed win).
let settled = null;
function settle() {
  const won = s.status === 'won', stars = won && !practice ? starsFor(s.seeds, par) : 0;
  finalScore = won && s.seeds <= 999 ? score(s.seeds, seconds) : 0;
  if (won && isDaily) {
    const prev = save.days[date];
    if (!prev || s.seeds < prev.seeds || (s.seeds === prev.seeds && seconds < prev.seconds)) save.days[date] = { seeds: s.seeds, seconds: Math.floor(seconds), score: finalScore };
    save.days = Object.fromEntries(Object.entries(save.days).sort());
    save.best = Math.max(save.best, finalScore);
  } else if (won && !practice) {
    prog.g[at] = Math.max(prog.g[at], stars);
    prog.at = Math.max(prog.at, Math.min(LEVELS - 1, at + 1)); keep();
    newBest = keepBest(s.level.key, s.seeds, seconds);
  }
  store();
  // A practice win is not a win anywhere: no stars, no best, no unlock, and the home counts a run, not a win.
  endRun(won ? (practice ? 'practice' : 'won') : 'lost', { stars, score: finalScore, reason: s.reason || null, practice, lostTo: won ? null : mainCause(tally)?.cause || null });
  settled = { won, stars };
}
function finish() {
  const { won, stars } = settled;
  doneInfo = { won, stars, seeds: s.seeds, seconds: Math.floor(seconds), bare: remaining(s), patches: s.level.platforms.filter(p => p.target).length, reason: s.reason, chain: s.best,
    practice, newBest, best: isDaily ? null : bests[s.level.key] || null, cause: mainCause(tally), film: won && thrown.length > 0 };
  // A deliberately cleared field stays blank. Only a missing name gets a suggestion.
  $('name').value = read('sling-name')?.slice(0, 16) ?? profile.read().slice(0, 16).replace(/[\uD800-\uDBFF]$/, '');
  nameBeforeEdit = $('name').value;
  $('rows').replaceChildren(); $('boardStatus').textContent = '';
  show('done'); doneText();
  $('done').scrollTop = 0; $('done').firstElementChild.scrollTop = 0;
  const box = $('stars'); box.replaceChildren();
  if (won && !practice) for (let i = 0; i < 3; i++) {
    const el = document.createElement('i'); el.textContent = '★'; if (i >= stars) el.className = 'off';
    box.append(el);
    setTimeout(() => { el.classList.add('in'); if (i < stars && screen === 'done') fx('star', () => tone(note(4 + i * 2), 0.3, 0.06, 'triangle')); }, calm ? 0 : 180 + i * 220);
  }
  box.setAttribute('role', 'img'); box.setAttribute('aria-label', t('stars', { n: stars, max: 3 }));
  doneKeys.shown();
  if (won && isDaily && s.seeds <= 999) loadBoard();
  else if (won && isDaily) $('boardStatus').textContent = t('over999');
}
function doneText() {
  const d = doneInfo; if (!d) return;
  // "So close" only when at least two thirds of the patches bloomed (2026-11-30: it read as mockery after 2 of 9).
  const near = d.patches > 0 && d.bare * 3 <= d.patches;
  $('doneKicker').textContent = !d.won ? t(near ? 'lostKick' : 'lostFar', { a: d.patches - d.bare, b: d.patches }) : isDaily ? t('dailyKick', { d: date }) : d.practice ? t('practice', { n: at + 1 }) : t('wonKick', { n: at + 1 });
  $('doneTitle').textContent = d.won ? t('won') : t(d.reason === 'overgrown' ? 'lostOver' : 'lostEmpty');
  $('stars').hidden = !d.won || d.practice;
  $('doneScore').textContent = d.won ? t('result', { s: d.seeds, p: par, t: d.seconds }) : '';
  $('doneScore').hidden = !d.won;
  const last = !isDaily && at === LEVELS - 1;
  // What the stars ask for and how this run compares with the garden's best: the reason to play a finished garden again.
  const how = !d.won || d.practice ? '' : [d.stars < 3 ? t(par === 1 ? 'starsHowOne' : 'starsHow', { p: par }) : d.seeds < par ? t('underPar') : '',
    d.newBest ? t('newBest') : d.best && (d.best[0] !== d.seeds || d.best[1] !== d.seconds) ? t('yourBest', { s: d.best[0], t: d.best[1] }) : ''].filter(Boolean).join(' · ');
  $('doneHow').textContent = how; $('doneHow').hidden = !how;
  $('doneBest').textContent = !d.won ? (d.reason === 'overgrown' ? t('lostOverLine') : d.cause ? t.count('bareLine', d.bare) + ' ' + t.count('why_' + d.cause.cause, d.cause.n) : t.count('lostEmptyLine', d.bare))
    : d.practice ? t('practiceLine')
    : isDaily ? t('dailyBest', { s: save.days[date].seeds, t: save.days[date].seconds })
    : (d.chain >= 3 ? t('chainBest', { n: d.chain }) + ' · ' : '') + t('stars', { n: starSum(), max: LEVELS * 3 }) + (last && prog.g.every(n => n > 0) ? ' ' + t('allDone') : '');
  $('next').hidden = d.won && isDaily;
  $('next').textContent = !d.won ? t('retry') : d.practice ? t('forReal') : last ? t('toDaily') : t('next');
  $('film').hidden = !d.film; $('film').textContent = t('film'); $('filmBar').textContent = t('filmBar');
  $('again').hidden = !d.won;
  $('again').textContent = t('again');
  $('sharePanel').hidden = !(d.won && isDaily);
  dayButton.show(isDaily);
  // In the place of the old "Back to Today" link (until 2026-12-09), so the card keeps one way to /today/.
  tomorrow($('shareDay').parentElement, { on: isDaily, zone: 'utc', day: date, lang });
  $('share').disabled = d.seeds > 999 || agentRun();
}

// Share today (kit/daycard.js): a won day is its stars, a lost day its patches in bloom and bare, in that order (never
// where they are, the throws or the seeds). The card is made on the device; the button sends nothing to a server.
const dayButton = dayShare($('shareDay'), () => {
  const d = doneInfo;
  if (!d || !isDaily) return '';
  const marks = d.won ? starMarks(d.stars) : [...Array(d.patches - d.bare).fill('hit'), ...Array(d.bare).fill('miss')];
  return dayCard({ game: 'sling', day: date, lang: lang(), marks, score: d.won ? { n: d.stars, of: 3 } : { lost: true, of: 3 } });
}, { lang });

// ---- The shared board for today's garden: GET after a daily win, POST {id,n,s,r,p} only on Share.
// A run ticket (2026-11-30), as Lantern's: when today's garden starts, the page sends {start:true, r}, r a random id for the
// run (not the player's id), and the score on Share carries the same r. The board refuses a Sling score without one. A
// ticket is asked for only once this device has shared before (it has a sling-board-id), so nothing is sent before the
// player's first Share; that first Share saves the name and the next run of today's garden is the one that posts.
// An unused ticket is kept across retries, so quick replays do not spend the per-address limit; it is replaced when used,
// refused, or older than five hours (the board keeps a ticket six).
// The board is today's (sling-daily, 2026-11-30): it starts empty each UTC day and holds labelled bot rows. p is the run's
// throws (proof.mjs); the server replays them on today's garden and takes the score only if they win it with that score.
const BOARD = '/lab-api/board/sling-daily';
let ticket = null;
function boardTicket() {
  if (agentRun()) return;
  // A ticket is for one UTC day's garden and one score: once a score was sent with it, or the day changed, a new run
  // asks for a new one (sweep 2026-12-02: a reused ticket was refused with 422).
  if (ticket && !ticket.used && !ticket.sent && ticket.d === date && ticket.good !== false && ticket.good !== null && Date.now() - ticket.at < 5 * 3600_000) return;
  ticket = null;
  if (!/^[A-Za-z0-9-]{20,64}$/.test(read('sling-board-id', ''))) return;
  const r = crypto.randomUUID(), tk = { r, d: date, at: Date.now(), used: false, sent: false, good: undefined };
  // The board's answer: true, or false when it refuses. null: no answer at all. The board may still have taken the ticket,
  // so the same run id is sent once more (a second start with one id changes nothing there); with no answer to that
  // either, Share sends the score and the board decides (lab-5ljv F18: a win was dropped when only the answer was lost).
  const ask = () => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 4000);
    return fetch(BOARD, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ start: true, r }), signal: stop.signal })
      .then(res => res.ok, () => null).finally(() => clearTimeout(timer));
  };
  tk.ok = ask().then(ok => ok ?? ask()).then(ok => { tk.good = ok; return ok !== false; });
  ticket = tk;
}
// Returns { place, rows }, or { error: status } with no rows (status 0: no answer at all).
async function boardCall(body) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 4000);
  try {
    const res = await fetch(BOARD, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal } : { signal: stop.signal });
    if (!res.ok) return { error: res.status };
    const out = await res.json();
    if (!Array.isArray(out?.rows) || (body && out.ok === false)) return { error: 0 };
    return { place: Number.isInteger(out.place) ? out.place : 0, rows: out.rows.filter(r => r && typeof r.n === 'string' && Number.isInteger(r.s) && r.s >= 1 && r.s <= 1000000).slice(0, 20) };
  } catch { return { error: 0 }; } finally { clearTimeout(timer); }
}
// A board score is 1,000,000 - 1,000 per seed - 1 per second (sim.js score), which reads as a broken number (995,997).
// A row shows what it means: "4 seeds · 3s". A number that does not decode is shown as it is.
function rowScore(v) {
  const rest = 1000000 - v, seeds = Math.floor(rest / 1000);
  return seeds >= 1 ? t(seeds === 1 ? 'rowOne' : 'row', { s: seeds, t: rest % 1000 }) : String(v);
}
function rows(out) {
  $('rows').replaceChildren();
  // A row with b: 1 is a computer player written by the server: it gets a tag and no number, so places count people only.
  let k = 0;
  for (const r of out.rows) {
    const li = document.createElement('li'), n = document.createElement('span'), v = document.createElement('b');
    n.textContent = r.b === 1 ? r.n.slice(0, 16) : `${++k}. ${r.n.slice(0, 16)}`; v.textContent = rowScore(r.s); li.append(n);
    if (r.b === 1) { const tag = document.createElement('span'); tag.className = 'bot-tag'; tag.textContent = t('botTag'); li.className = 'bot'; li.append(tag); }
    li.append(v); $('rows').append(li);
  }
}
async function loadBoard() {
  const token = boardEpoch, request = ++boardRequest;
  $('boardStatus').textContent = t('loading');
  const out = await boardCall();
  if (token !== boardEpoch || request !== boardRequest) return;
  if (out.rows) { rows(out); $('boardStatus').textContent = t(agentRun() ? 'testRun' : out.rows.length ? 'ranked' : 'first'); }
  else $('boardStatus').textContent = t('noBoard');
}
const boardName = value => value.normalize('NFKC').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
// Sling saves every keystroke. Keep the full name through successive backspaces.
let nameBeforeEdit = '';
$('name').addEventListener('input', () => {
  const value = $('name').value.slice(0, 16);
  if (write('sling-name', value) && !value && nameBeforeEdit && profile.read() === nameBeforeEdit) profile.write('');
});
$('name').addEventListener('change', () => {
  const n = boardName($('name').value);
  nameBeforeEdit = n; // the cleaned form, which is what the shared name holds
  if (n) profile.adopt([n]);
});
$('name').addEventListener('keydown', e => e.stopPropagation());
$('share').onclick = async () => {
  if (!isDaily || screen !== 'done' || $('share').disabled || s.status !== 'won' || agentRun()) return;
  const n = boardName($('name').value);
  if (!n) { $('boardStatus').textContent = t('badName'); return; }
  if (s.seeds > 999) { $('boardStatus').textContent = t('over999'); return; }
  nameBeforeEdit = $('name').value = n; $('share').disabled = true; boardRequest++;
  $('boardStatus').textContent = t('sharing'); write('sling-name', n);
  let id = read('sling-board-id', '');
  if (!/^[A-Za-z0-9-]{20,64}$/.test(id)) { id = crypto.randomUUID(); write('sling-board-id', id); }
  // No ticket for this run (the first Share on this device, or the ticket could not be had): nothing is posted.
  const tk = ticket;
  if (!tk) { $('share').disabled = false; $('boardStatus').textContent = t('nextRun'); return; }
  const token = boardEpoch, ready = await tk.ok;
  if (token !== boardEpoch) return;
  if (!ready) { if (ticket === tk) ticket = null; $('share').disabled = false; $('boardStatus').textContent = t('shareFail'); return; }
  tk.sent = true;   // a retry of this Share may reuse it; the next run may not
  const run = { id, n, s: finalScore, r: tk.r };
  const out = await boardCall({ ...run, p: { d: date, t: thrown } });
  // A new garden can open while the board answers. Copy the accepted run before checking which screen to update.
  // Once a ticket: a Share pressed again sends nothing more to the clubs. The club shows the name the public board
  // holds for this id (the Worker reads it there), so a retry under an edited name cannot differ from the board.
  if (out.rows && !agentRun() && !tk.club) { tk.club = true; clubScore({ g: 'sling-daily', ...run }).catch(() => {}); }
  if (token !== boardEpoch) return;
  $('share').disabled = false;
  if (out.rows) {
    if ($('name').value === n) profile.adopt([n]);
    tk.used = true; rows(out); $('boardStatus').textContent = out.place ? t('sharedAt', { n: out.place }) : t('shared');
  } else if (out.error === 422) { if (ticket === tk) ticket = null; $('boardStatus').textContent = t('runFail'); }
  else $('boardStatus').textContent = t('shareFail');
};

// ---- Drawing. Nothing below changes the rules.
const TAU = Math.PI * 2;
function ellipse(x, y, rx, ry, col) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
function line(x, y, xx, yy, col, w = 2) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(xx, yy); g.stroke(); }
function flower(f, i, selected = false) {
  const seed = f.seed || i * 7919 + 17, h = 22 + (Math.abs(seed) % 12), x = f.x, y = f.y;
  const born = blooms.get(i), tt = born === undefined ? 1 : Math.min(1, (clock - born) * 3.2), pop = 1 + Math.sin(tt * Math.PI) * 0.35;
  const kick = blooms.get('k' + i), recoil = kick === undefined ? 0 : Math.max(0, 1 - (clock - kick) * 4);
  g.save(); g.translate(x, y); g.scale(pop, tt * (1 - recoil * 0.18));
  line(0, 0, Math.sin(clock * 1.3 + i) * 1.5, -h, '#557657', 2.5);
  g.save(); g.translate(-1, -h * 0.4); g.rotate(-0.4); ellipse(-6, 0, 7, 2.5, '#7b9b65'); g.restore();
  g.save(); g.translate(1, -h * 0.65); g.rotate(0.4); ellipse(6, 0, 7, 2.5, '#7b9b65'); g.restore();
  const color = PETAL[Math.abs(seed) % PETAL.length], petals = 5 + Math.abs(seed) % 4;
  if (i === 0) for (let j = 0; j < 16; j++) { const a = j * TAU / 16, px = Math.cos(a) * 13, py = -h + Math.sin(a) * 13; line(0, -h, px, py, '#fffef1', 1); ellipse(px, py, 2.3, 2.3, '#fffef1'); }
  else for (let j = 0; j < petals; j++) { g.save(); g.translate(0, -h); g.rotate(j * TAU / petals + Math.sin(clock + i) * 0.05); ellipse(0, -7, 4.5, 8, color); g.restore(); }
  ellipse(0, -h, 4, 4, '#735c3b'); ellipse(-1, -h - 1, 2, 2, '#f9db8f');
  g.restore();
  if (selected) {
    g.strokeStyle = '#286450'; g.lineWidth = 2; g.setLineDash([4, 5]); g.lineDashOffset = -clock * 14;
    g.beginPath(); g.ellipse(x, y + 3, 26, 10, 0, 0, TAU); g.stroke(); g.setLineDash([]);
    const bob = Math.sin(clock * 4) * 2;
    g.fillStyle = '#286450'; g.beginPath(); g.moveTo(x, y - h - 22 + bob); g.lineTo(x - 6, y - h - 31 + bob); g.lineTo(x + 6, y - h - 31 + bob); g.fill();
  }
}
function thistleArt(x, y, size = 1, sway = 0) {
  g.save(); g.translate(x, y); g.scale(size, size);
  line(0, 0, sway, -20, '#5d6f52', 3);
  for (const a of [-0.9, 0.9]) { g.save(); g.translate(0, -8); g.rotate(a); line(0, 0, 0, -11, '#5d6f52', 2); line(0, -11, -3, -14, '#5d6f52', 1.5); line(0, -11, 3, -14, '#5d6f52', 1.5); g.restore(); }
  ellipse(sway, -22, 6, 6, '#6f8a5c');
  for (let j = 0; j < 9; j++) { const a = -Math.PI + (j + 0.5) * Math.PI / 9; line(sway, -25, sway + Math.cos(a) * 11, -25 + Math.sin(a) * 11, '#8b5fa8', 2); }
  g.restore();
}
function seedArt(x, y, kind, rotation = 0, weed = false) {
  g.save(); g.translate(x, y); g.rotate(rotation);
  if (weed) { for (let i = 0; i < 6; i++) { const a = i * TAU / 6; line(0, 0, Math.cos(a) * 7, Math.sin(a) * 7, '#8b5fa8', 2); } ellipse(0, 0, 3.5, 3.5, '#5d3d73'); }
  else if (kind === 'a') { ellipse(0, 2, 5.5, 6.5, '#b07a3c'); g.fillStyle = '#6e4a26'; g.beginPath(); g.ellipse(0, -2, 6.5, 4, 0, Math.PI, TAU); g.fill(); line(0, -6, 0, -9, '#6e4a26', 2); }
  else if (kind === 'p') { ellipse(-4, -7, 5, 5, '#fffef4'); ellipse(4, -8, 6, 6, '#fffef4'); ellipse(0, -3, 5.5, 5.5, '#fffef4'); ellipse(0, 4, 2, 3.4, '#8e6946'); }
  else { line(0, 4, 0, -7, '#805e39', 1.6); ellipse(0, 4, 2.2, 4, '#8e6946'); for (let i = 0; i < 7; i++) { const a = Math.PI + i * Math.PI / 6; line(0, -7, Math.cos(a) * 9, -7 + Math.sin(a) * 9, '#fffef2', 1); ellipse(Math.cos(a) * 9, -7 + Math.sin(a) * 9, 1.3, 1.3, '#fffef2'); } }
  g.restore();
}
function platform(p, i) {
  const { x, y, w } = p, water = p.type === 'water', thorn = p.type === 'thorn', rock = p.type === 'rock', lily = p.type === 'lily';
  const got = s.flowers.some(f => f.platform === i), weed = s.weeds.includes(i), aimed = s.weedAim?.to === i && !s.rootDead;
  if (p.target && !got && !weed) {
    g.shadowColor = '#edcd7a'; g.shadowBlur = 18 + Math.sin(clock * 3) * 5; ellipse(x + w / 2, y - 5, w / 2 + 4, 8, p.pod ? '#f5d06c99' : '#f5dc9470'); g.shadowBlur = 0;
    if (!p.pod) for (let j = 0; j < 3; j++) ellipse(x + w * (j + 1) / 4, y - 16 - Math.sin(clock * 2 + j) * 4, 1.8, 1.8, '#c6994d');
  }
  if (lily) { g.fillStyle = '#9dc7c6'; g.beginPath(); g.roundRect(x - 22, y + 4, w + 44, 11, 6); g.fill(); line(x - 12, y + 10, x - 2, y + 10, '#dceee3', 1); line(x + w + 2, y + 10, x + w + 12, y + 10, '#dceee3', 1); }
  g.shadowColor = '#25493e18'; g.shadowBlur = 12; g.shadowOffsetY = 5;
  g.fillStyle = water ? '#9dc7c6' : rock ? '#9ca99d' : lily ? '#86aa76' : weed ? '#7d6a63' : '#97754f';
  g.beginPath(); g.roundRect(x, y, w, water ? 12 : lily ? 9 : 19, lily ? 5 : 8); g.fill();
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  line(x + 6, y + 2, x + w - 6, y + 2, water ? '#d4ece0' : rock ? '#c8d0bc' : lily ? '#b9d19b' : weed ? '#9a86a8' : '#aabd86', 4);
  if (!water && !rock && !lily && !thorn) for (let j = 5; j < w; j += 12) line(x + j, y - 1, x + j - 2, y - 5 - (j % 4), weed ? '#8b78a0' : '#89a16f', 1.6);
  if (water) for (let j = 12; j < w; j += 24) line(x + j + Math.sin(clock * 2 + j) * 3, y + 6, x + j + 10 + Math.sin(clock * 2 + j) * 3, y + 6, '#dceee3', 1);
  if (thorn) for (let j = 5; j < w; j += 10) { line(x + j, y + 8, x + j + 3, y - 10, '#785469', 2); line(x + j + 3, y - 5, x + j - 2, y - 9, '#785469', 1.5); line(x + j, y + 10, x + j - 2, y + 24, '#785469', 2); }
  if (rock) { line(x + 8, y + 10, x + w * 0.4, y + 6, '#788b80', 1); line(x + w * 0.6, y + 12, x + w - 8, y + 8, '#788b80', 1); }
  if (p.pod && !got && !weed) {
    // The pod: a fat bud, its ring, and a thread to every patch its burst would bloom.
    const cx = x + w / 2, beat = 1 + Math.sin(clock * 3.2) * 0.07;
    g.strokeStyle = '#d9a93f70'; g.lineWidth = 1.5; g.setLineDash([3, 7]); g.lineDashOffset = clock * 10; g.beginPath(); g.arc(cx, y, p.pod, 0, TAU); g.stroke(); g.setLineDash([]);
    for (const [j, q] of s.level.platforms.entries()) {
      if (j === i || !q.target || s.flowers.some(f => f.platform === j)) continue;
      const qx = q.x + q.w / 2;
      if (Math.hypot(qx - cx, q.y - y) <= p.pod) line(cx, y - 14, qx, q.y - 6, '#d9a93f55', 1.5);
    }
    line(cx, y, cx, y - 10, '#557657', 3);
    g.save(); g.translate(cx, y - 19); g.scale(beat, beat);
    ellipse(0, 0, 11, 12, '#e3b24e'); ellipse(-3, -3, 4, 5, '#f6d98c'); for (const a of [-0.5, 0, 0.5]) line(Math.sin(a) * 9, -8, Math.sin(a) * 14, -15, '#c98f2e', 2);
    g.restore();
  }
  if (weed) { const born = wilt.get(i), k = born === undefined ? 1 : Math.min(1, (clock - born) * 3); thistleArt(x + w / 2, y, 0.85 * k, Math.sin(clock * 2 + i)); }
  if (aimed && !weed && !got) { g.strokeStyle = '#8b5fa8'; g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath(); g.ellipse(x + w / 2, y + 2, w / 2 + 6 + Math.sin(clock * 5) * 2, 11, 0, 0, TAU); g.stroke(); g.setLineDash([]); }
  if (p.root && !s.rootDead) thistleArt(x + w / 2, y, 1.35, Math.sin(clock * 1.7) * 1.5);
}
function scenery() {
  const dusk = save.look === 'dusk';
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, dusk ? '#b4bfd0' : '#dbe7da'); bg.addColorStop(1, dusk ? '#e8d9cc' : '#f6f1dc');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = dusk ? '#e8dbbd66' : '#fff9dc88'; g.beginPath(); g.arc(W * 0.77, H * 0.2, 74, 0, TAU); g.fill();
  const drift = s?.level.wind ? windAt(s.level, s.tick) : 0;
  for (let i = 0; i < 20; i++) {
    const x = (((i * 83 + clock * (7 + i % 3)) % (W + 40)) + W + 40) % (W + 40) - 20, y = 80 + (i * 137) % Math.max(1, H - 110);
    line(x, y, x + 5 + drift * 0.1, y - 3, '#ffffef88', 1); ellipse(x + 5, y - 3, 1.4, 1.4, '#ffffefcc');
  }
  if (flash > 0) { g.fillStyle = `rgba(255,244,200,${flash})`; g.fillRect(0, 0, W, H); }
}
function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  scenery();
  g.save();
  g.translate(map.x + (calm ? 0 : Math.sin(clock * 77) * shake), map.y + (calm ? 0 : Math.cos(clock * 61) * shake * 0.6));
  g.scale(map.scale, map.scale);
  if (!s) { g.restore(); return; }
  const l = s.level;
  // The garden's frame, so the edges a seed can fly out of are seen.
  g.strokeStyle = '#25493e14'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(-4, -4, 368, 568, 14); g.stroke();
  if (l.wind) {
    const wt = windAt(l, s.tick), dir = Math.sign(wt) || 1, k = Math.abs(wt) / Math.abs(l.wind);
    for (let j = 0; j < 9; j++) {
      const xx = (((clock * 60 * wt / 30 + j * 47) % 360) + 360) % 360, yy = 30 + j * 58, len = 6 + 22 * k;
      line(xx, yy, xx - dir * len, yy + 1, '#71907d88', 1.4);
    }
    // A wind sock at the top: which way and how hard, right now.
    g.save(); g.translate(180, 12); line(0, -6, 0, 10, '#567363', 2);
    g.fillStyle = '#d98d7f'; g.beginPath(); g.moveTo(0, -5); g.lineTo(dir * (10 + 26 * k), -2 + (1 - k) * 8); g.lineTo(dir * (10 + 26 * k), 3 + (1 - k) * 8); g.lineTo(0, 5); g.fill(); g.restore();
  }
  for (const [i, w] of l.walls.entries()) {
    if (s.broken.includes(i)) { line(w.x - 4, w.y + w.h, w.x + 5, w.y + w.h - 6, '#a07a4c', 3); continue; }
    if (w.twig) { line(w.x, w.y, w.x, w.y + w.h, '#a07a4c', 4); for (let y = w.y + 8; y < w.y + w.h; y += 18) { line(w.x - 6, y, w.x + 6, y + 5, '#8a6539', 2.5); line(w.x - 5, y + 9, w.x + 5, y + 5, '#b98f5c', 1.5); } }
    else { g.fillStyle = '#8f9c93'; g.beginPath(); g.roundRect(w.x - 5, w.y, 10, w.h, 4); g.fill(); for (let y = w.y + 14; y < w.y + w.h; y += 22) line(w.x - 5, y, w.x + 5, y, '#75847b', 1); }
  }
  for (const [i, p] of [...l.platforms.entries()].sort((a, b) => Number(a[1].type === 'lily') - Number(b[1].type === 'lily'))) platform(p, i);
  for (const [i, f] of s.flowers.entries()) flower(f, i, screen === 'play' && i === s.selected && s.status === 'play');
  // The last flight, fading for a second: where the seed went, so a flower far from where it passed makes sense.
  if (trail) { const a = Math.max(0, 1 - trail.t / 1.1) * 0.55; for (let i = 0; i < trail.pts.length; i += 8) ellipse(trail.pts[i], trail.pts[i + 1], 1.5, 1.5, `rgba(150,110,60,${a})`); }
  for (const b of l.bees) {
    const yy = b.y + Math.sin(clock * 8) * 2, ba = Math.atan2(b.vy, b.vx), ux = Math.cos(ba), uy = Math.sin(ba);
    // The ring is the catch zone from the rules; the arrow is where the bee lets the seed go.
    g.setLineDash([3, 4]); g.strokeStyle = '#b1985d'; g.lineWidth = 1.2; g.beginPath(); g.arc(b.x, b.y, b.r + RADIUS, 0, TAU); g.stroke(); g.setLineDash([]);
    const far = Math.hypot(b.vx, b.vy) * 24 * DT;
    for (let k = 1; k * 12 < far - 6; k++) ellipse(b.x + ux * (b.r + 4 + k * 12), b.y + uy * (b.r + 4 + k * 12), 2.6, 2.6, `rgba(150,120,50,${(k + Math.floor(clock * 6)) % 4 === 0 ? 0.95 : 0.4})`);
    const ax = b.x + ux * (far + b.r), ay = b.y + uy * (far + b.r);
    line(ax, ay, ax - Math.cos(ba - 0.6) * 11, ay - Math.sin(ba - 0.6) * 11, '#96782f', 3); line(ax, ay, ax - Math.cos(ba + 0.6) * 11, ay - Math.sin(ba + 0.6) * 11, '#96782f', 3);
    g.save(); g.translate(b.x, yy); g.scale(1.45, 1.45);
    ellipse(-4, -6, 6, 3.5, '#fffdf2cc'); ellipse(3, -6, 6, 3.5, '#fffdf2cc'); ellipse(0, 0, 9, 6, '#ddb45b'); line(-2, -5, -2, 5, '#655c3d', 2); line(3, -5, 3, 5, '#655c3d', 2); ellipse(7, -1, 1.5, 1.5, '#655c3d');
    g.restore();
  }
  for (const b of l.birds) {
    const at = birdAt(b, s.tick), flap = Math.sin(clock * 14) * 7;
    line(b.x0, b.y, b.x1, b.y, '#25493e12', 1);
    g.save(); g.translate(at.x, at.y); g.scale(at.dir, 1);
    ellipse(0, 0, 11, 7, '#4f5d6b'); ellipse(8, -3, 5, 5, '#4f5d6b'); ellipse(10, -4, 1.2, 1.2, '#fffef2');
    g.fillStyle = '#d9a55d'; g.beginPath(); g.moveTo(12, -3); g.lineTo(18, -1); g.lineTo(12, 0); g.fill();
    g.fillStyle = '#3d4955'; g.beginPath(); g.moveTo(-6, -2); g.lineTo(-1, -12 - flap); g.lineTo(5, -2); g.fill(); line(-10, 0, -17, -3, '#3d4955', 3);
    g.restore();
  }
  // The thistle's announced throw.
  if (s.weedAim && !s.rootDead && s.status === 'play' && s.phase !== 'weed') {
    if (weedLineFor !== s.weedAim) { weedLineFor = s.weedAim; weedLine = weedPreview(s); }
    for (const [i, p] of weedLine.entries()) if ((i + Math.floor(clock * 6)) % 2 === 0) ellipse(p.x, p.y, 2, 2, '#8b5fa8aa');
  }
  // The aim arc: the rules' own flight for this pull, as far as the guide setting shows.
  // Before the first throw of the first garden the page pulls the sling itself, slowly, over and over.
  const show = !finger && !threw && !keyed && !isDaily && at === 0 && screen === 'play' && !busy(s) && s.status === 'play';
  const demo = show ? (u => ({ dx: -38 * u, dy: 82 * u, u }))(Math.min(1, (clock % 2.6) / 1.5)) : null;
  if (demo && demo.u > 0.1) {
    const f = s.flowers[s.selected], hx = f.x + demo.dx * 0.42, hy = f.y - 20 + demo.dy * 0.42;
    line(f.x - 5, f.y - 20, hx, hy, '#b8905699', 2); line(f.x + 5, f.y - 20, hx, hy, '#b8905699', 2);
    const x = f.x + demo.dx, y = f.y - 20 + demo.dy;
    ellipse(x, y, 9, 9, '#28645044'); ellipse(x, y, 4, 4, '#286450aa');
    // The arc is the finished pull's, the one that lands on the first patch, while the hand is still pulling (lab-8g0v:
    // the half-pulled arcs fell short of the patch and showed a miss). bots.mjs runs this block and throws the pull.
    for (const [i, p] of preview(s, -38, 82, 46).entries()) ellipse(p.x, p.y, 2, 2, `rgba(40,100,80,${0.4 * demo.u * Math.max(0.3, 1 - i / 50)})`);
  }
  const aim = finger && Math.hypot(finger.dx, finger.dy) >= 8 ? finger : keyed ? keyAim : null;
  if (aim && screen === 'play' && !busy(s) && s.status === 'play') {
    const guide = s.level.practice ? 'full' : set.get('guide'), max = guide === 'full' ? 150 : guide === 'short' ? 9 : l.dots;
    const pts = preview(s, aim.dx, aim.dy, max), alpha = finger ? 1 : 0.35;
    for (const [i, p] of pts.entries()) { if (p.y < -2 || p.y > 566) continue;   // never over the top bar or under the ground
      const r = Math.max(1.2, 2.8 - i * 0.03); ellipse(p.x, p.y, r, r, `rgba(40,100,80,${alpha * Math.max(0.25, 0.9 - i / (pts.length + 4) * 0.6)})`); }
    const f = s.flowers[s.selected], k = 0.42, hx = f.x + aim.dx * k, hy = f.y - 20 + aim.dy * k, power = Math.hypot(aim.dx, aim.dy) / MAX_PULL;
    // The pull's limit: a faint ring where the pouch stops, bright once the pull is at full power.
    const full = power >= 0.995;
    g.strokeStyle = full ? '#b89056' : '#b8905655'; g.lineWidth = full ? 2 : 1.2; g.setLineDash([2, 5]); g.beginPath(); g.arc(f.x, f.y - 20, MAX_PULL * k, 0, TAU); g.stroke(); g.setLineDash([]);
    line(f.x - 5, f.y - 20, hx, hy, '#b89056', 1.5 + power); line(f.x + 5, f.y - 20, hx, hy, '#b89056', 1.5 + power);
    seedArt(hx, hy, s.kind, Math.atan2(-aim.dx, aim.dy) * 0.5);
  }
  for (const b of [s.seed, s.wseed]) {
    if (!b) continue;
    // A seed above the garden: a mark at the top edge shows where it is.
    if (b.y < -6) { const mx = Math.max(10, Math.min(350, b.x)), k = Math.min(1, -b.y / 120); g.fillStyle = b.weed ? '#8b5fa8' : '#286450'; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(mx, 2); g.lineTo(mx - 6 + k * 2, 11); g.lineTo(mx + 6 - k * 2, 11); g.fill(); g.globalAlpha = 1; }
    seedArt(b.x, b.y, b.kind, b.kind === 'a' ? clock * 9 : Math.sin(clock * 5) * 0.3, !!b.weed);
    if (!calm && Math.floor(clock * 60) % 2 === 0) particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.45, col: b.weed ? '#b79acb' : '#fffdf2', r: 1.6 });
  }
  for (const k of sparks) {
    const u = Math.min(1, k.t / Math.max(0.05, k.life)), x = k.x0 + (k.x1 - k.x0) * u, y = k.y0 + (k.y1 - k.y0) * u - Math.sin(u * Math.PI) * 24;
    line(k.x0, k.y0, x, y, '#f2c16988', 2); ellipse(x, y, 4, 4, '#fff3c4');
  }
  for (const r of rings) { g.strokeStyle = r.col; g.globalAlpha = Math.max(0, 1 - r.t * 2.2); g.lineWidth = 3; g.beginPath(); g.arc(r.x, r.y, 6 + (r.max - 6) * Math.min(1, r.t * 2.2), 0, TAU); g.stroke(); g.globalAlpha = 1; }
  for (const p of particles) ellipse(p.x, p.y, p.r * Math.min(1, p.life * 2), p.r * Math.min(1, p.life * 2), p.col);
  g.textAlign = 'center'; g.font = '700 15px ui-rounded,system-ui,sans-serif';
  for (const x of texts) { g.globalAlpha = Math.max(0, 1 - x.t / 1.1); g.fillStyle = '#fffbed'; g.fillText(x.str, x.x + 1, x.y - x.t * 26 + 1); g.fillStyle = x.col; g.fillText(x.str, x.x, x.y - x.t * 26); g.globalAlpha = 1; }
  g.restore();
}

// ---- Page-only notes on the seed in the air (page-notes.js): its trail, a patch it rose through, a patch it fell past.
function noteFlight(b, px, py) {
  if (!flight || flight.b !== b) flight = { b, pts: [], under: null, near: null };
  if (flight.pts.length < 1400) flight.pts.push(b.x, b.y);
  const had = flight.under;
  watch(flight, s.level, openTo(s, b), px, py, b);
  if (!had && flight.under) { fx('under', () => tone(160, 0.06, 0.02, 'sine', -40)); burst(flight.under.x, flight.under.y + 14, '#89a16f', 5, 0.5); }
  if (s.seed !== b) trail = { pts: flight.pts, t: 0 };
}

// ---- Watch it bloom (2026-12-22 wildcard): the run just won, thrown again by the rules from its recorded throws, with
// the waiting between throws cut out. It writes nothing and records one lab event. A press or Escape closes it.
function filmStart() {
  if (film || screen !== 'done' || !doneInfo?.film) return;
  const l = isDaily ? dailyGarden(date) : practice ? widen(level(at)) : level(at);
  film = { keep: s, q: thrown.map(x => x.slice()), i: 0, end: 0 };
  s = create(l, { extra: runExtra });
  particles = []; rings = []; texts = []; sparks = []; blooms.clear(); wilt.clear(); flight = null; trail = null; acc = 0; weedLine = null; weedLineFor = null;
  $('filmBar').hidden = false; show('film');
  rec.event('film', { daily: isDaily, level: isDaily ? null : at + 1, throws: film.q.length, practice });
}
function filmEnd() {
  if (!film) return;
  s = film.keep; film = null; $('filmBar').hidden = true;
  blooms.clear(); wilt.clear(); flight = null; trail = null; weedLine = null; weedLineFor = null; acc = 0;
  // A board post still on its way keeps Share off: doneText would switch it back on and allow a second post.
  const held = $('share').disabled;
  show('done'); doneText();
  if (held) $('share').disabled = true;
}
function filmFrame(dt) {
  if (s.status === 'play' && !film.end) {
    acc += dt * 1.5;
    while (acc >= DT && s.status === 'play') {
      if (!busy(s)) {
        const q = film.q[film.i];
        if (!q) { film.end = 0.001; break; }
        if (!replayThrow(s, q)) { film.end = 0.001; break; }   // the player's aiming time is skipped
        film.i++; s.events.length = 0; blooms.set('k' + s.selected, clock);
        fx('sling', () => tone(370, 0.18, 0.05, 'triangle', 420));
      }
      const b = s.seed, px = b?.x, py = b?.y; step(s); if (b) noteFlight(b, px, py); acc -= DT;
      if (s.events.length) events();
    }
  } else { film.end += dt; if (film.end > 1.3) filmEnd(); }
}
$('film').onclick = filmStart;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  shake *= 0.85; flash = Math.max(0, flash - dt * 1.5);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.life -= dt; }
  particles = particles.filter(p => p.life > 0); if (particles.length > 400) particles.splice(0, particles.length - 400);
  for (const r of rings) r.t += dt; rings = rings.filter(r => r.t < 0.5);
  for (const x of texts) x.t += dt; texts = texts.filter(x => x.t < 1.1);
  for (const k of sparks) k.t += dt; sparks = sparks.filter(k => k.t < k.life + 0.1);
  if (trail && (trail.t += dt) > 1.1) trail = null;
  if (screen === 'play' && s) {
    if (s.status === 'play') {
      // The clock counts flight in garden time, so the quick pace buys no place on today's board.
      if (!busy(s)) hurry = null;
      const fast = hurry !== null ? HURRY : set.get('pace') === 'quick' ? 1.35 : 1;
      seconds += dt * (busy(s) ? fast : 1); acc += dt * fast;
      while (acc >= DT) { const b = s.seed, px = b?.x, py = b?.y; step(s); if (b) noteFlight(b, px, py); acc -= DT; if (s.events.length) events(); if (s.status !== 'play') break; }
    } else {
      if (!endDelay) {
        endDelay = 0.001; settle();
        if (s.status === 'won') {
          for (const f of s.flowers) burst(f.x, f.y - 24, PETAL[Math.abs(f.seed) % PETAL.length], 14, 1.5);
          fx('won', () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => { if (screen === 'play') tone(f, 0.5, 0.055, 'triangle'); }, i * 100)));
        } else fx('over', () => [330, 277, 220].forEach((f, i) => setTimeout(() => { if (screen === 'play') tone(f, 0.4, 0.05, 'sine', -30); }, i * 160)));
      }
      endDelay += dt;
      if (endDelay > (s.status === 'won' ? 0.9 : 0.8)) finish();
    }
  }
  if (screen === 'film' && s && film) filmFrame(dt);
  draw();
  requestAnimationFrame(frame);
}
window.slingState = () => ({ screen, state: s ? JSON.parse(JSON.stringify(s)) : null, map: { ...map }, daily: isDaily, date, levelIndex: at, par, seconds, score: finalScore, save: JSON.parse(JSON.stringify(save)), gardens: JSON.parse(JSON.stringify(prog)), settings: set.snapshot(), fx: fxLog(), lang: lang(),
  notes: { thrown: JSON.stringify(thrown), why: missLine && t(missLine), tally: { ...tally }, practice, film: film ? { i: film.i, of: film.q.length } : null, bests: JSON.parse(JSON.stringify(bests)), trail: trail ? trail.pts.length / 2 : 0, under: flight?.under || null, near: flight?.near || null } });
menu(); requestAnimationFrame(frame);
// A first visit stays on the menu, where the recording notice is, until the player starts (sweep 2026-12-02).
if (query.get('daily') === '1' && played) $('daily').click();
