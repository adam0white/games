// Harvest Morning: the page. View, input, sound, save, cards. The rules are in sim.js.
import * as sim from './sim.js';
import { DT, LEVELS, HELP, HELPERS, RIVAL, LANE, STAND, LYING, GONE, TOOLS, TOOL_IDS, PACE } from './sim.js';
import { C, TAU, rrect, ell, grain, star, person, sheaf, cart, crow, stone, hare, whetstone, reason, job, cloud, sun, wheat, oxen, tool } from './art.js';
import { read, write, readJson, writeJson } from '../kit/save.js';
import { sound } from '../kit/audio.js';
import { music } from '../kit/music.js';
import { SONG, mood, heard, spaced } from './song.js';
import { t, lang, apply, setLang } from './words.js';
import { settings } from '../kit/settings.js';
import { feedback } from '../kit/fx.js';
import { home } from '../kit/home.js';
import { tomorrow } from '../kit/tomorrow.js'; // one quiet line on a daily's result: when the next one comes, and /today/
import { dayCard, starMarks } from '../kit/daycard.js';
import { dayShare } from '../kit/share.js';
import { onLeave, isPauseKey, slowPace } from '../kit/pause.js';
import { keyLine, cardKeys } from '../kit/keys.js';
import { screens } from '../kit/screens.js';
import { lab, agentRun } from '../kit/lab.js';
import { hint } from '../kit/hint.js';
import { playZoom } from '../kit/zoom.js'; playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const NO_HAND = new URLSearchParams(location.search).get('hint') === '0'; // ?hint=0, as in kit/hint.js

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- the save. `harvest-save` keeps the format it always had (v, sound, stars and best for days 1 to 12, runs,
// daily, board). Everything newer lives beside it in `harvest-barn`: later days in `more`, the barn in `bank`, what each
// day has already paid in `paid`, the tools in `tools`, the resting ox in `stable`.
const KEY = 'harvest-save', BARN = 'harvest-barn';
const hadSave = readJson(KEY, null) !== null;
const blank = () => ({ v: 1, sound: true, stars: Array(LEVELS.length).fill(0), best: Array(LEVELS.length).fill(0), runs: 0, daily: {}, board: [], more: { stars: {}, best: {} }, bank: 0, paid: {}, tools: {}, stable: false });
const save = blank();
// Read again before every write (Sound, a purchase, a finished morning), so a tab opened earlier never writes its old
// copy over another tab's progress or grain (2026-12-02).
function load() {
  Object.assign(save, blank());
  const old = readJson(KEY, null);
  const barn = (b => b && typeof b === 'object' ? b : null)(readJson(BARN, null));
  const num = v => Number.isFinite(v) && v >= 0;
  if (old && typeof old === 'object') {
    if (typeof old.sound === 'boolean') save.sound = old.sound;
    if (Number.isFinite(old.runs)) save.runs = old.runs;
    for (const k of ['stars', 'best']) if (Array.isArray(old[k])) old[k].forEach((v, i) => { if (i < LEVELS.length && num(v)) save[k][i] = k === 'stars' ? Math.min(3, Math.floor(v)) : v; });
    if (old.daily && typeof old.daily === 'object' && !Array.isArray(old.daily)) save.daily = Object.fromEntries(Object.entries(old.daily).filter(([d, v]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(v)).sort().slice(-30));
    if (Array.isArray(old.board)) save.board = old.board.filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(e.d) && Number.isFinite(e.k)).slice(0, 10);
  }
  if (barn) {
    for (const k of ['stars', 'best']) if (barn.more?.[k] && typeof barn.more[k] === 'object') for (const [d, v] of Object.entries(barn.more[k])) if (/^\d{1,4}$/.test(d) && Number(d) > LEVELS.length && num(v)) save.more[k][d] = k === 'stars' ? Math.min(3, Math.floor(v)) : v;
    if (barn.tools && typeof barn.tools === 'object') for (const id of TOOL_IDS) if (num(barn.tools[id])) save.tools[id] = Math.min(TOOLS[id].max, Math.floor(barn.tools[id]));
    if (barn.paid && typeof barn.paid === 'object' && !Array.isArray(barn.paid)) for (const [d, v] of Object.entries(barn.paid)) if (/^(\d{1,4}|d\d{4}-\d{2}-\d{2})$/.test(d) && num(v)) save.paid[d] = v;
    if (barn.stable === true) save.stable = true;
  }
  if (barn && num(barn.bank)) save.bank = Math.floor(barn.bank);
  else { // a save from before the market: the barn holds what the starred fields kept, and those days have paid it
    save.stars.forEach((n, i) => { if (n > 0 && save.best[i] > 0) { save.bank += Math.floor(save.best[i]); save.paid[i + 1] = save.best[i]; } });
  }
}
load();
const store = () => {
  const { more, bank, paid, tools, stable, ...old } = save;
  writeJson(KEY, old); writeJson(BARN, { v: 1, more, bank, paid, tools, stable });
};
const starsOf = d => d <= LEVELS.length ? save.stars[d - 1] : save.more.stars[d] ?? 0;
const bestOf = d => d <= LEVELS.length ? save.best[d - 1] : save.more.best[d] ?? 0;
const unlocked = () => { let d = 1; while (d < 9999 && starsOf(d) > 0) d++; return d; }; // the first day without a star
const totalStars = () => save.stars.reduce((a, b) => a + b, 0) + Object.values(save.more.stars).reduce((a, b) => a + b, 0);

// Today's field: one seed for everyone on the same UTC date (?date=YYYY-MM-DD for another day).
// Read again when the menu is drawn, when the page is shown again and when the daily is started from the menu, so a menu
// left open over midnight starts the new field. A morning under way, and Again after it, keep the date they began with.
const dayNow = () => /^\d{4}-\d{2}-\d{2}$/.test(query.get('date') ?? '') ? query.get('date') : new Date().toISOString().slice(0, 10);
let today = dayNow();
const dateSeed = sim.dateSeed;

// ---------- sound: all synthesized through the kit
// Music (kit/music.js, 2026-11-24): the flute preset in a morning's chords, played by the sheaves the farmer bundles
// (song.js). Its own key, '0' when turned off; the rest of the save is untouched.
const MUSIC_KEY = 'harvest-music';
let musicOn = read(MUSIC_KEY) !== '0', song = null, songFor = null, sung = 0;
// The rain itself (2026-12-22): one quiet loop of filtered noise, built once with the context; its gain follows the front
// across the field and is nothing before the rain, on a card or with Sound off. Pause suspends the context as before.
let hiss = null, hissNow = 0, hissSet = -1, hissCalls = 0; // hissSet: the target last given to the gain; a new one is scheduled only when it differs
function rainLoop(ac) {
  const n = ac.sampleRate * 2, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
  src.buffer = buf; src.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.5; v.gain.value = 0;
  src.connect(f).connect(v).connect(ac.destination); src.start(); hiss = v;
}
const HISS = 0.03;
function rainSound() {
  const on = save.sound && screen === 'play' && playing && !!s && !s.over && s.t >= s.L.time;
  hissNow = on ? HISS * (0.45 + 0.55 * Math.min(1, (s.t - s.L.time) / s.sweep)) : 0;
  if (!hiss || hissNow === hissSet) return;
  hissSet = hissNow; hissCalls++;
  try { hiss.gain.setTargetAtTime(hissNow, hiss.context.currentTime, on ? 0.6 : 0.25); } catch {}
}
const snd = sound({ on: () => save.sound, setup: ac => { song = music(ac, { ...SONG }); song.volume(SONG.volume); try { rainLoop(ac); } catch {} } });
const tone = (f, d, v, type = 'sine', slide = 0) => { if (snd.ctx) snd.tone(f, d, v, type, slide); };
const noise = (d, v, hz) => { if (snd.ctx) snd.noise(d, v, hz); };
const later = (ms, fn) => setTimeout(() => { if (!paused) fn(); }, ms);
let lastCutSound = 0, lastPickSound = 0, stepClock = 0;
const SFX = {
  cut() { const n = performance.now(); if (n - lastCutSound < 70) return; lastCutSound = n; noise(0.07, 0.07, 3200 + Math.random() * 1500); tone(1100 + Math.random() * 300, 0.04, 0.015, 'triangle', -300); },
  pick(k) { const n = performance.now(); if (n - lastPickSound < 50) return; lastPickSound = n; tone(440 + 90 * k, 0.09, 0.06, 'triangle', 60); },
  drop(n) { [523, 659, 784, 1047].slice(0, 1 + Math.min(3, n)).forEach((f, i) => later(i * 55, () => tone(f, 0.18, 0.07, 'triangle'))); noise(0.12, 0.08, 500); },
  crow() { tone(430, 0.16, 0.05, 'sawtooth', -160); later(170, () => tone(400, 0.18, 0.05, 'sawtooth', -170)); },
  scare() { noise(0.25, 0.1, 2400); tone(700, 0.12, 0.035, 'square', 500); },
  eaten() { tone(330, 0.15, 0.04, 'triangle', -120); },
  stone() { tone(1900, 0.14, 0.08, 'square', -1100); noise(0.12, 0.25, 6500); },
  whet() { for (let k = 0; k < 3; k++) later(k * 260, () => { noise(0.18, 0.12, 5200 + k * 600); tone(2400, 0.12, 0.02, 'sine', 600); }); },
  sharp() { tone(1500, 0.35, 0.05, 'sine', 700); later(60, () => tone(2600, 0.3, 0.03)); },
  wind() { noise(0.9, 0.09, 420); later(250, () => noise(0.7, 0.06, 700)); },
  hare() { [880, 990, 1175].forEach((f, i) => later(i * 90, () => tone(f, 0.08, 0.05, 'triangle', 500))); },
  hire() { tone(523, 0.13, 0.08, 'triangle'); later(110, () => tone(784, 0.22, 0.08, 'triangle')); },
  refuse() { tone(210, 0.28, 0.07, 'square', -50); later(150, () => tone(180, 0.3, 0.06, 'square', -40)); },
  home() { tone(660, 0.12, 0.06, 'triangle'); later(110, () => tone(440, 0.2, 0.06, 'triangle')); },
  storm() { noise(1.4, 0.35, 140); tone(55, 1.2, 0.12, 'sawtooth', -15); later(300, () => noise(1.0, 0.2, 260)); },
  soak() { noise(0.25, 0.05, 3800); },
  trample() { noise(0.1, 0.07, 900); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => later(i * 110, () => { tone(f, 0.35, 0.08, 'triangle'); tone(f / 2, 0.3, 0.04); })); },
  lose() { [392, 349, 311, 262].forEach((f, i) => later(i * 160, () => tone(f, 0.4, 0.07, 'triangle'))); },
  star(k) { tone(784 * 2 ** (k / 4), 0.3, 0.08, 'triangle'); tone(1568 * 2 ** (k / 4), 0.2, 0.03); },
  tap() { tone(520, 0.06, 0.04, 'triangle'); },
  step() { noise(0.035, 0.025, 900); },
};
const buzz = ms => { if (save.sound && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };
Object.assign(SFX, {
  gold() { [1175, 1568, 2093].forEach((f, i) => later(i * 45, () => tone(f, 0.16, 0.05, 'triangle'))); },
  spoil() { tone(300, 0.14, 0.05, 'sine', -140); noise(0.08, 0.05, 1800); },
  wet() { noise(0.3, 0.1, 1500); tone(180, 0.2, 0.05, 'sine', -60); },
  thunder() { noise(1.1, 0.22, 110); tone(48, 0.9, 0.09, 'sawtooth', -10); },
  showerWarn() { tone(660, 0.12, 0.06, 'square'); later(160, () => tone(660, 0.12, 0.06, 'square')); },
  shower() { noise(1.6, 0.12, 2600); },
  soggy() { tone(240, 0.1, 0.03, 'sine', -80); },
  buy() { [659, 784, 1047].forEach((f, i) => later(i * 70, () => tone(f, 0.2, 0.08, 'triangle'))); noise(0.1, 0.06, 4000); },
  no() { tone(200, 0.12, 0.05, 'square', -30); },
  coin() { tone(1319, 0.08, 0.04, 'triangle'); },
});
// Every action answers through one call (kit/fx.js), so a check can read which actions answered.
const { fx, bump, log: fxLog } = feedback({ canSound: () => true });

// ---------- lab recording
// Opened from the small games' home (?from=small), the menu and end cards get the way back, and a finished run is reported there.
const rec = home(lab('harvest', { lang, notice: 'b' }), { slug: 'harvest', back: ['#menu .card', '#end .card'], lang });
slowPace(rec); // ?labPace, agent runs only
// Share today (kit/daycard.js): the stars and the wheat kept; never the field, the rain or the helpers.
const dayButton = dayShare($('shareDay'), () => {
  const r = s?.result; if (!daily || !r) return '';
  return dayCard({ game: 'harvest', day: today, lang: lang(), marks: starMarks(r.passed ? r.stars : 0), score: r.passed ? { n: r.stars, of: 3 } : { lost: true, of: 3 }, parts: [{ n: r.kept, unit: 'wheat' }] });
}, { lang });

// ---------- options (kit/settings.js): each has a recorded default, and the values in use go into every run's start
const set = settings('harvest', {
  pace: { values: Object.keys(PACE), def: 'steady' },             // how long the rain takes (sim.PACE)
  aim: { values: ['above', 'under'], def: 'above' },              // the farmer walks to a point above the finger, or under it
  look: { values: ['morning', 'dusk'], def: 'morning' },          // the colours of the day
  shake: { values: ['on', 'off'], def: 'on' },                    // the screen shakes at thunder and stones
}, { rec });
Object.assign(rec.notice($('menu').firstElementChild)?.style ?? {}, { position: 'static', transform: 'none', width: 'auto', maxWidth: '100%', margin: '10px 0 0', padding: '0', background: 'none', color: 'inherit', boxShadow: 'none', textAlign: 'center' }); // in the card, with its own Turn off: the switch is on the pause card
rec.toggle($('paused').firstElementChild);

// ---------- canvas and layout (CSS pixels)
const cv = $('c'), g = cv.getContext('2d');
const carry = $('carry');
let W = 0, H = 0, dpr = 1, st = 0, sb = 0, c = 30, ox = 0, oy = 0, hud = { x: 12, y: 8, w: 300, h: 34 }, vergeTop = 0, slots = [], tufts = [];
const VERGE = 100, AIR = 1.1; // AIR: cells kept free above and beside the field, where the storm cloud waits
function layout() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const cs = getComputedStyle($('probe'));
  st = parseFloat(cs.paddingTop) || 0; sb = parseFloat(cs.paddingBottom) || 0;
  const wide = Math.min(W, 560), left = (W - wide) / 2;
  // Leave room for Pause (48 px) and the load (104 px), each with an 8 px gap.
  hud = { x: left + 12, y: st + 8, w: wide - 24 - 56 - 112, h: 36 };
  carry.style.left = `${hud.x + hud.w + 8}px`;
  carry.style.top = `${hud.y}px`;
  vergeTop = H - sb - VERGE;
  tufts = Array.from({ length: 90 }, (_, i) => ({ x: hash(i, 1) * W, y: hash(i, 2) * H, s: 3 + hash(i, 3) * 5 }));
  fit();
  if (s) draw(1); // Changing canvas dimensions clears it; repaint before waiting for an animation frame.
}
function fit() {
  if (!s) return;
  const top = st + 8 + 36 + 6 + 30 + 4, bottom = vergeTop - 6;
  // the cart may stand past the field's edge: leave room for it
  const padL = Math.max(0, 1.4 - s.cart.x), padR = Math.max(0, s.cart.x + 1.2 - s.cols);
  c = Math.max(H < 440 ? 6 : 14, Math.min(64, (Math.min(W, 560) - 16) / (s.cols + padL + padR), (bottom - top) / (s.rows + LANE + AIR * 0.6)));
  ox = (W - (s.cols + padL + padR) * c) / 2 + padL * c; oy = top + AIR * 0.6 * c + Math.max(0, (bottom - top - (s.rows + LANE + AIR * 0.6) * c) / 2);
  placeSlots();
}
addEventListener('resize', layout);
const hash = (a, b) => { let h = Math.imul(a * 374761393 + b * 668265263, 1274126177) >>> 0; h = Math.imul(h ^ (h >>> 13), 1103515245) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sx = x => ox + x * c, sy = y => oy + y * c;

// ---------- run state
let s = null, prev = null, level = 0, daily = false, gain = 0, thunderAt = 0, playing = false, paused = false, screen = 'menu', acc = 0, last = performance.now(), clock = 0;
let dashed = false, demoOn = false, novice = false;
let finger = null, keys = new Set(), parts = [], floats = [], shake = 0, flash = 0, banner = null, cartBounce = 0, endAt = 0, hireGuard = {}, lastTouched = 0, swing = 0, bob = 0, hares = [], gusts = [], ending = null, ripple = [], soakedWheat = [];
let ears = null; // per cell: ear offsets, so the field looks hand-made but stays the same
const seedQ = query.has('seed') ? Number(query.get('seed')) >>> 0 : null;
const levelQ = query.has('level') ? Math.max(1, Math.min(999, Math.floor(Number(query.get('level')) || 1))) - 1 : null;
const timeQ = Number(query.get('time')) > 0 ? Number(query.get('time')) : null; // a shorter morning, for checks
let runN = 0;
const hooked = timeQ !== null || query.has('date');
// A run that ?time=, ?date= or ?seed= (checks) bent says so in its record, so the lab can tell it from ordinary play.
const hookNote = () => { const h = { ...(timeQ !== null ? { time: timeQ } : {}), ...(daily && query.has('date') ? { date: today } : {}), ...(!daily && seedQ !== null ? { seed: seedQ } : {}) }; return Object.keys(h).length ? { hooks: h } : {}; };

let optionsFrom = 'menu', marketFrom = 'menu';
const card = cardKeys(() => screen !== 'end' ? null : [$('next'), $('again')].find(b => b.offsetParent !== null) ?? null);
const show = screens(['menu', 'levels', 'market', 'options', 'paused', 'end'], name => {
  if (name === 'end' && screen !== 'end') card.shown();
  screen = name;
  $('pause').style.display = name === 'play' ? 'grid' : 'none';
  carry.hidden = name !== 'play';
  if (name === 'menu') menu();
  if (name === 'levels') levels();
  if (name === 'market') market();
  // The same pressed state and `off` class as the kit's music switch gives its buttons (2026-12-14 playtest).
  for (const id of ['sound1', 'sound2']) { $(id).textContent = t(save.sound ? 'soundOn' : 'soundOff'); $(id).setAttribute('aria-pressed', String(!!save.sound)); $(id).classList.toggle('off', !save.sound); }
  for (const id of ['barn1', 'barn2']) { $(id).textContent = t('barn', { n: save.bank }); $(id).classList.toggle('can', canBuy()); }
  musicLabels();
});
function musicLabels() { for (const id of ['music1', 'music2']) { $(id).textContent = t(musicOn ? 'musicOn' : 'musicOff'); $(id).setAttribute('aria-pressed', String(musicOn)); } }
musicLabels();
const price = id => sim.price(id, save.tools[id] ?? 0);
const toolsNow = () => save.stable ? { ...save.tools, ox: 0 } : save.tools; // the ox can be left in the stable for a morning
const canBuy = () => TOOL_IDS.some(id => price(id) <= save.bank);

function menu() {
  today = dayNow();
  const d = unlocked(), any = starsOf(1) > 0;
  $('play').textContent = any ? t('day', { n: d }) : t('play');
  for (const id of ['daily', 'fields', 'barn1']) $(id).style.display = any ? '' : 'none';
  $('menuLine').textContent = any ? t('stars', { n: totalStars() }) + (today in save.daily ? `  ·  ${t('bestToday', { n: save.daily[today] })}` : '') : '';
  if (!demoOn) demo(); // also after Menu from a morning left half done, whose count and neighbours stayed behind the card
  drawHero();
}
function levels() {
  const box = $('grid'); box.textContent = '';
  const n = unlocked();
  for (let d = 1; d <= Math.max(LEVELS.length, n); d++) {
    const b = document.createElement('button'), st = starsOf(d);
    b.innerHTML = `${d}<small>${'★'.repeat(st)}${'☆'.repeat(3 - st)}</small>`;
    b.disabled = d > n; if (st) b.classList.add('done'); if (d === n) b.classList.add('daynow');
    b.dataset.level = d;
    b.addEventListener('click', () => { snd.unlock(); begin(d - 1, false); });
    box.append(b);
  }
}
// The market: tools bought with the barn's grain. Prices from kit/econ.js through sim.price.
function market() {
  $('bankLine').textContent = t('inBarn', { n: save.bank });
  const box = $('stalls'); box.textContent = '';
  for (const id of TOOL_IDS) {
    const own = save.tools[id] ?? 0, max = TOOLS[id].max, p = price(id);
    const row = document.createElement('div'); row.className = 'stall'; row.dataset.tool = id;
    const pic = document.createElement('canvas'), r = Math.min(2, devicePixelRatio || 1); pic.width = pic.height = 52 * r;
    const q = pic.getContext('2d'); q.setTransform(r, 0, 0, r, 0, 0); tool(q, id, 26, 26, 40);
    const mid = document.createElement('div');
    mid.innerHTML = `<b></b><small></small><span class="pips">${'●'.repeat(own)}${'○'.repeat(max - own)}</span>`;
    mid.querySelector('b').textContent = t('t_' + id); mid.querySelector('small').textContent = t('w_' + id);
    const b = document.createElement('button');
    const swap = id === 'ox' && own >= max; // an owned ox works or rests: one tap
    b.textContent = swap ? t(save.stable ? 'oxOff' : 'oxOn') : own >= max ? t('owned') : t('buy', { n: p }); b.disabled = own >= max && !swap; b.classList.toggle('can', own < max && p <= save.bank);
    if (own < max && p > save.bank) {
      const shortfall = document.createElement('small');
      shortfall.textContent = t('shortfall', { n: p - save.bank });
      b.append(shortfall);
      row.classList.add('short');
    }
    b.addEventListener('click', () => {
      load();
      if (swap) { save.stable = !save.stable; store(); rec.event('ox', { stable: save.stable }); fx('ox', SFX.tap); market(); return; }
      if (price(id) > save.bank) { fx('buy-no', SFX.no, () => bump($('bankLine'))); return; }
      save.bank -= price(id); save.tools[id] = (save.tools[id] ?? 0) + 1; store();
      rec.event('buy', { id, level: save.tools[id], bank: save.bank });
      fx('buy', SFX.buy); market(); bump(`.stall[data-tool="${id}"]`);
    });
    row.append(pic, mid, b); box.append(row);
  }
}
// Options: the settings panel in the player's language.
const redrawSettings = set.panel($('settings'), {
  label: id => t('s_' + id), name: (id, v) => t('v_' + v), what: (id, v) => id === 'pace' ? t('x_' + v) : null,
  onChange: () => { fx('setting', SFX.tap); if (screen !== 'play' && !paused) demo(); },
});
function retext() {
  apply(); redrawSettings(); $('language').textContent = t('language');
  if (screen !== 'play') show(screen);
  if (screen === 'end' && s?.result) endText();
  if (paused && playing && s) stopLine(); // the pause card's line was left in the old language (2026-12-22)
  keyTip.update(); // and so was the key line (?keys=1)
}
$('language').addEventListener('click', () => { setLang(lang() === 'tr' ? 'en' : 'tr'); fx('language', SFX.tap); retext(); });
function demo() { s = sim.create({ level: 6, seed: 3 }); prev = null; demoOn = true; prepare(); fit(); }

function prepare() {
  ears = [];
  for (let i = 0; i < s.cols * s.rows; i++) ears.push(Array.from({ length: 5 }, (_, k) => ({ x: 0.18 + 0.64 * hash(i, k * 3 + 1), y: 0.18 + 0.64 * hash(i, k * 3 + 2), a: (hash(i, k * 3 + 3) - 0.5) * 0.9, s: 0.85 + 0.3 * hash(i, k + 40) })));
  parts = []; floats = []; hares = []; gusts = []; ripple = []; soakedWheat = [];
}

// ---------- a morning
const dayKey = () => daily ? 'd' + today : String(level + 1);
let blow = spaced();
function begin(lv, isDaily) {
  blow = spaced();
  daily = isDaily; level = lv; runN++; demoOn = false; novice = !isDaily && lv === 0 && starsOf(1) === 0;
  const pace = PACE[set.get('pace')] ?? 1;
  let L = daily ? { ...sim.dailyLevel(dateSeed(today), { pace, date: today }), ...(today < '2026-12-03' ? { nestEarly: true } : {}) } : pace === 1 && LEVELS[lv] ? { ...LEVELS[lv] } : sim.dayLevel(lv + 1, { pace });
  if (timeQ) L = { ...L, time: timeQ, sweep: 5 };
  const seed = daily ? dateSeed(today) : seedQ ?? ((lv + 1) * 7919 + runN * 104729) >>> 0;
  s = sim.create({ level: lv, seed, L, tools: toolsNow() }); prev = null;
  prepare(); fit();
  playing = true; paused = false; acc = 0; last = performance.now(); finger = null; keys.clear(); endAt = 0; ending = null; starTop = 0; starPop = [0, 0, 0]; hireGuard = {}; gain = 0; thunderAt = 0; dashed = false;
  const day = daily ? t('daily') : t('day', { n: lv + 1 });
  banner = { t: 0, long: 3.2, title: `${day} · ${t('from_' + s.dir)}`, word: t('b_' + L.learn, { max: sim.limit(s) }) };
  rec.start({ ...set.snapshot(), level: daily ? 0 : lv + 1, daily: daily ? today : null, seed, ...hookNote(), cols: s.cols, rows: s.rows, dir: s.dir, tools: TOOL_IDS.map(id => toolsNow()[id] ?? 0).join('') });
  show('play');
  draw(1);
  fx('begin', SFX.tap);
}

let seasonNew = false;
function finish() {
  playing = false;
  load();
  const r = s.result, d = level + 1;
  seasonNew = !daily && d === LEVELS.length && save.stars[level] === 0 && r.stars > 0; // day 12's first star, never a replay
  if (!daily) {
    if (d <= LEVELS.length) { save.best[level] = Math.max(save.best[level], r.kept); save.stars[level] = Math.max(save.stars[level], r.stars); }
    else { save.more.best[d] = Math.max(save.more.best[d] ?? 0, r.kept); save.more.stars[d] = Math.max(save.more.stars[d] ?? 0, r.stars); }
  } else {
    save.daily[today] = Math.max(save.daily[today] ?? 0, r.kept);
    save.daily = Object.fromEntries(Object.entries(save.daily).sort().slice(-30));
    save.board.push({ d: today, k: r.kept, n: runN });
    save.board.sort((a, b) => b.k - a.k); save.board = save.board.slice(0, 10);
  }
  // The barn: a morning with a star pays what it adds to that day's best paid. Replaying a day never pays twice.
  gain = 0;
  if (r.passed && !hooked) { // a morning bent by a check's ?time= or ?date= pays nothing
    const k = dayKey(); gain = Math.max(0, r.kept - (save.paid[k] ?? 0));
    if (gain) { save.paid[k] = r.kept; save.bank += gain; }
    const days = Object.keys(save.paid).filter(x => x[0] === 'd').sort(); for (const x of days.slice(0, -60)) delete save.paid[x];
  }
  save.runs++; store();
  // The outcome is 'won' for a morning with a star (the word the small games' home counts), else how it ended.
  rec.end(r.passed ? 'won' : r.why, { why: r.why, level: daily ? 0 : level + 1, daily: daily ? today : null, kept: r.kept, cart: r.cart, pay: r.pay, bonus: r.bonus, stars: r.stars, lost: r.lost, barn: gain, seconds: Math.round(s.t), hired: HELPERS.filter(id => s.helpers[id].ever), stats: s.stats });
  endCard();
}

function endText() {
  const r = s.result, L = s.L, won = r.passed;
  // A field cleared before the rain but short of the first star was not lost to the rain (2026-12-02). "All in!" is only for
  // a morning that lost nothing: crows, spoiled and soggy sheaves count as lost too (2026-12-22).
  $('endTitle').textContent = daily ? t('daily') : won ? (r.why === 'cleared' && !r.lost ? t('endAll') : t('endSafe')) : r.why === 'stopped' ? t('endStopped')
    : r.why === 'cleared' && L.stars ? t('endShort', { n: L.stars[0] - r.kept }) : t('endLost');
  const rows = [[t('inCart'), r.cart, '']];
  for (const id of HELPERS) if (r.each[id]) rows.push([t(id), `−${r.each[id]}`, 'minus']);
  if (r.bonus) rows.push([t('nest'), `+${r.bonus}`, 'plus']);
  rows.push([t('kept'), r.kept, 'total']);
  if (gain) rows.push([t('toBarn'), `+${gain}`, 'plus']);
  if (r.lost) { // not part of the sum above it: the row stands apart, last (2026-12-22: it read as taken from Kept)
    const { eaten, soaked, spoiled, soggy } = s.stats;
    const cause = !eaten ? 'lostRain' : soaked + spoiled + soggy > 0 ? 'lost' : 'lostCrows';
    rows.push([t(cause), r.lost, 'aside']);
  }
  $('ledger').innerHTML = rows.map(([a, b, k]) => `<tr class="${k === 'total' || k === 'aside' ? k : ''}"><td>${a}</td><td class="${k}">${b}</td></tr>`).join('');
  $('endLine').textContent = won ? (r.stars < 3 ? t('forStar', { n: L.stars[r.stars], k: r.stars + 1 }) : t('everyStar')) : t('need', { n: L.stars[0] });
  if (daily && won) $('endLine').textContent += ' · ' + (r.kept >= (save.daily[today] ?? 0) ? t('bestHere') : t('todayBest', { n: save.daily[today] }));
  // Day 12 is the last named day: its first star says that the season goes on (2026-12-22). A replay shows the usual tip.
  $('endTip').textContent = seasonNew ? t('seasonOn') : canBuy() ? t('canBuy') : !won && set.get('pace') !== 'gentle' && r.why !== 'stopped' ? t('tryCalm') : '';
  $('again').textContent = won ? t('again') : t('tryAgain');
  dayButton.show(daily);
  tomorrow('#end .card', { on: daily, zone: 'utc', day: today, lang });
}
function endCard() {
  const r = s.result, won = r.passed;
  endText();
  const board = $('board');
  if (daily) board.innerHTML = save.board.map((e, i) => `<tr class="${e.d === today && e.k === r.kept && e.n === runN ? 'me' : ''}"><td>${i + 1}.</td><td>${t.day(e.d)}</td><td>${e.k}</td></tr>`).join('');
  else board.innerHTML = '';
  const hasNext = !daily && won;
  $('next').style.display = hasNext ? '' : 'none';
  $('again').classList.toggle('main', !hasNext);
  starsAnim = { t: 0, n: r.stars, played: 0, show: true };
  show('end');
}

function pause() {
  if (screen !== 'play' || paused) return;
  paused = true; finger = null; keys.clear(); snd.hold(); show('paused'); stopLine();
}
// What Stop here pays the barn now: only a morning with a star pays, and only what it adds to that day's best paid.
function stopLine() {
  const r = sim.payout(s), need = s.L.stars ? s.L.stars[0] - r.kept : 0;
  $('stopGain').textContent = s.L.stars && r.stars === 0 ? t('stopShort', { n: need })
    : t('stopGain', { n: hooked ? 0 : Math.max(0, r.kept - (save.paid[dayKey()] ?? 0)) });
}
function resume() {
  if (!paused) return;
  if (screen === 'options') { show('paused'); return; }
  paused = false; acc = 0; last = performance.now(); snd.release(); show('play');
}
$('pause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
$('pause').addEventListener('click', e => { e.preventDefault(); pause(); });
$('resume').addEventListener('click', resume);
$('stopHere').addEventListener('click', () => { paused = false; snd.release(); sim.stop(s); drain(); show('play'); });
$('quit').addEventListener('click', () => {
  paused = false; snd.release();
  if (playing && s?.over) { ending = null; finish(); show('menu'); return; } // the morning has ended: save it before leaving
  if (playing && s) rec.end('left', { level: daily ? 0 : level + 1, daily: daily ? today : null, cart: Math.floor(s.cart.grain), seconds: Math.round(s.t), hired: HELPERS.filter(id => s.helpers[id].ever) });
  playing = false; show('menu');
});
$('play').addEventListener('click', () => { snd.unlock(); begin(levelQ ?? unlocked() - 1, false); });
$('daily').addEventListener('click', () => { snd.unlock(); today = dayNow(); begin(0, true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && screen === 'menu' && today !== dayNow()) menu(); });
$('fields').addEventListener('click', () => { snd.unlock(); SFX.tap(); show('levels'); });
$('levelsBack').addEventListener('click', () => show('menu'));
$('barn1').addEventListener('click', () => { snd.unlock(); fx('market', SFX.tap); marketFrom = 'menu'; show('market'); });
$('barn2').addEventListener('click', () => { snd.unlock(); fx('market', SFX.tap); marketFrom = 'end'; show('market'); });
$('marketBack').addEventListener('click', () => { show(marketFrom); if (marketFrom === 'end') endText(); });
$('options1').addEventListener('click', () => { snd.unlock(); fx('options', SFX.tap); optionsFrom = 'menu'; $('paceNote').hidden = true; show('options'); });
$('options2').addEventListener('click', () => { fx('options', SFX.tap); optionsFrom = 'paused'; $('paceNote').hidden = false; show('options'); });
$('optionsBack').addEventListener('click', () => show(optionsFrom));
$('next').addEventListener('click', () => { snd.unlock(); begin(level + 1, false); });
$('again').addEventListener('click', () => { snd.unlock(); begin(level, daily); });
$('toMenu').addEventListener('click', () => show('menu'));
for (const id of ['sound1', 'sound2']) $(id).addEventListener('click', () => { load(); save.sound = !save.sound; store(); if (save.sound) { snd.unlock(); snd.release(); SFX.tap(); } show(screen); });
for (const id of ['music1', 'music2']) $(id).addEventListener('click', () => { musicOn = !musicOn; write(MUSIC_KEY, musicOn ? '1' : '0'); show(screen); });
// A morning already decided is saved when the page is left during its celebration, not lost with the tab (2026-12-02).
onLeave(() => { if (playing && s?.over) { ending = null; finish(); } else pause(); });

// ---------- the verge: neighbours to hire, and the whetstone
function placeSlots() {
  slots = [];
  if (!s) return;
  const ids = s.L.help.slice(), whet = s.L.stone > 0;
  const n = ids.length + (whet ? 1 : 0); if (!n) return;
  const wide = Math.min(W, 560) - 16, w = Math.min(86, (wide - (n - 1) * 6) / n), h = Math.min(VERGE - 12, 86);
  let x = (W - (n * w + (n - 1) * 6)) / 2; const y = vergeTop + (VERGE - h) / 2 + 2;
  for (const id of ids) { slots.push({ id, x, y, w, h }); x += w + 6; }
  if (whet) slots.push({ id: 'whet', x, y, w, h });
}
function pressSlot(slot) {
  if (slot.id === 'whet') { if (sim.whet(s)) { rec.event('whet', { t: Math.round(s.t) }); } else { SFX.tap(); slot.nope = 0.3; } return; }
  const h = s.helpers[slot.id];
  if (h.hired && clock - (hireGuard[slot.id] ?? -9) < 1) return; // a quick second tap does not send them home
  const out = sim.hire(s, slot.id);
  if (out === 'hired') hireGuard[slot.id] = clock;
  rec.event('hire', { id: slot.id, out, t: Math.round(s.t) });
  slot.pop = 1;
}

// ---------- input: hold and move; the farmer follows the finger
const LIFT = 34; // a finger aims a little above itself so the farmer is not hidden under it (Options: Finger)
const liftNow = () => set.get('aim') === 'under' ? 0 : LIFT;
const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
cv.addEventListener('pointerdown', e => {
  if (screen !== 'play' || paused || !playing) return;
  snd.unlock(); lastTouched = clock;
  const p = { x: e.clientX, y: e.clientY };
  const slot = slots.find(r => inside(p, r));
  if (slot) { pressSlot(slot); return; }
  finger = { id: e.pointerId, x: p.x, y: p.y, lift: e.pointerType === 'mouse' ? 0 : liftNow() };
  ripple.push({ x: p.x, y: p.y - finger.lift, t: 0 });
  try { cv.setPointerCapture(e.pointerId); } catch {}
});
cv.addEventListener('pointermove', e => { if (finger && e.pointerId === finger.id) { finger.x = e.clientX; finger.y = e.clientY; } });
const lift = e => { if (finger && e.pointerId === finger.id) finger = null; };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('lostpointercapture', lift);
addEventListener('keydown', e => {
  if (e.repeat && !['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(e.key.toLowerCase())) return; // one press, one hire or pause
  if (isPauseKey(e)) { if (screen === 'play' && playing) { paused ? resume() : pause(); } else if (paused) resume(); return; }
  if (screen !== 'play' || paused || !playing) return;
  snd.unlock();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); e.preventDefault(); }
  else if (k === ' ' || k === 'e') { e.preventDefault(); const w = slots.find(r => r.id === 'whet'); if (w) pressSlot(w); }
  else if ('1234'.includes(k)) { const sl = slots.filter(r => r.id !== 'whet')[Number(k) - 1]; if (sl) pressSlot(sl); }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
function target() {
  if (finger) return { x: (finger.x - ox) / c, y: (finger.y - finger.lift - oy) / c };
  if (keys.size) {
    let dx = 0, dy = 0;
    for (const k of keys) { if (k === 'arrowleft' || k === 'a') dx--; if (k === 'arrowright' || k === 'd') dx++; if (k === 'arrowup' || k === 'w') dy--; if (k === 'arrowdown' || k === 's') dy++; }
    if (dx || dy) return { x: s.me.x + dx * 2, y: s.me.y + dy * 2 };
  }
  return null;
}

// ---------- the loop
function snapshot() {
  const wet = s.t + DT >= s.L.time, p = { me: { x: s.me.x, y: s.me.y }, cartX: s.cart.x, h: {}, rainStanding: wet ? s.st.map(v => v === STAND) : null, rainLying: wet ? s.st.map(v => v === LYING) : null };
  for (const id of HELPERS) p.h[id] = { x: s.helpers[id].x, y: s.helpers[id].y };
  for (const k of s.crows) { k.px = k.x; k.py = k.y; }
  return p;
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (song && playing && s && songFor !== s) { songFor = s; song.start(s.seed); } // each morning its own tune, from its seed
  song?.set({ on: musicOn && save.sound && screen === 'play' && playing && !paused && !!s && !s.over, ...(s ? mood(s) : {}) });
  if (!paused) clock += dt;
  rainSound();
  if (screen === 'play' && !paused && playing && s) {
    if (!s.over) {
      acc += dt;
      let n = 0;
      while (acc >= DT && n++ < 6 && !s.over) { prev = snapshot(); sim.step(s, target()); acc -= DT; drain(); }
      if (s.me.moving) { bob += dt * 3.2; stepClock += dt; if (stepClock > 0.28) { stepClock = 0; SFX.step(); } }
      if (s.me.cutting) swing += dt * 2.2; else swing *= 0.9;
      // Thunder rolls closer together as the rain nears the field; in the last dash the screen says so.
      const before = s.L.time - s.t;
      if (before > 0 && before < 12 && clock > thunderAt) { thunderAt = clock + 1.6 + before * 0.35; fx('thunder', SFX.thunder, () => { flash = Math.max(flash, 0.35); if (set.get('shake') === 'on') shake = Math.max(shake, 4); }); }
      if (s.t >= s.L.time + s.sweep && !dashed && !s.over && s.me.carryN) { dashed = true; banner = { t: 0, long: 1.6, title: t('lastDash'), word: '' }; }
    }
    if (dashed && (!s.me.carryN || s.over)) banner = null;
    if (s.over && !ending) { ending = { t: 0 }; s.result.passed && (daily || s.result.stars) ? (SFX.win(), confetti()) : SFX.lose(); buzz(40); }
    if (ending) { ending.t += dt; if (ending.t > 1.6) { ending = null; finish(); } }
  }
  if (!paused) tick(dt);
  draw(screen === 'play' && !s?.over ? Math.min(1, acc / DT) : 1);
  if (screen === 'end' && starsAnim) drawEndStars(dt);
  requestAnimationFrame(frame);
}

// Events from the rules become sound, particles and shake.
function drain() {
  // With the music on, each sheaf the farmer bundles plays the next note of the morning's tune instead of the pick sound;
  // a lost sheaf is a note not played; the stone and the rain thin the music. With it off, the sounds as before.
  const h = heard(s.ev); sung = 0;
  if (musicOn && song && playing) for (let i = 0; i < h.notes; i++) if (song.ember()) sung++;
  for (let i = 0; i < h.misses; i++) song?.miss();
  if (blow(h.blows, s.t)) song?.hit();
  for (const e of s.ev) {
    const X = sx(e.x ?? 0), Y = sy(e.y ?? 0);
    switch (e.type) {
      case 'cut': fx('cut', SFX.cut, () => burst(X, Y, e.gold ? 9 : 5, e.gold ? ['#ffb000', '#fff1a8', '#ff8a00'] : ['#f0c24f', '#ffe08a', '#c9962e'], e.gold ? 110 : 70, 'chaff')); if (e.who === 'me') swingKick = 1; break;
      case 'pick': if (e.who === 'me') { if (sung > 0) sung--; else if (musicOn && song) tone(song.chime(e.n), 0.09, 0.06, 'triangle'); else SFX.pick(e.n); if (e.gold) SFX.gold(); fxLogOnly('pick'); floats.push({ x: X, y: Y - c * 0.3, text: `+${Math.round(e.grain * 10) / 10}`, t: 0, col: e.gold ? '#ffd34d' : e.grain < 1 ? '#b7d9e6' : '#fff4dc', big: e.gold }); } break;
      case 'drop': cartBounce = 1; fxLogOnly('drop'); if (e.who === 'me') { SFX.drop(e.n); buzz(12); } else tone(600, 0.08, 0.04, 'triangle'); floats.push({ x: sx(s.cart.x), y: sy(s.cart.y) - c, text: `+${Math.round(e.grain)}`, t: 0, col: '#ffe08a', big: true }); burst(sx(s.cart.x), sy(s.cart.y) - c * 0.3, 10, ['#ffd34d', '#fff4dc'], 120, 'spark'); break;
      case 'crow': SFX.crow(); break;
      case 'scare': SFX.scare(); burst(X, Y, 7, ['#232631', '#3c4352'], 120, 'feather'); break;
      case 'eaten': SFX.eaten(); break;
      case 'stone': SFX.stone(); shake = Math.max(shake, 9); buzz(60); burst(X, Y, 14, ['#ffe08a', '#ffffff', '#f2a93b'], 200, 'spark'); floats.push({ x: X, y: Y - c * 0.6, text: t('blunt'), t: 0, col: '#ffb3a3', big: true }); break;
      case 'whet': SFX.whet(); break;
      case 'sharp': SFX.sharp(); burst(sx(s.me.x), sy(s.me.y) - c * 0.3, 10, ['#ffffff', '#dfe6ea'], 120, 'spark'); break;
      case 'wind': SFX.wind(); gusts.push({ x: X, y: Y, t: 0 }); shake = Math.max(shake, 3); break;
      case 'hare': SFX.hare(); hares.push({ x: e.x, y: e.y, t: 0, dir: e.x < s.cols / 2 ? -1 : 1 }); floats.push({ x: X, y: Y - c * 0.6, text: t('ohNo'), t: 0, col: '#ffb3a3' }); break;
      case 'hire': SFX.hire(); popSlot(e.id, '#7fd36a'); break;
      case 'refuse': SFX.refuse(); popSlot(e.id, '#d0523f'); shakeSlot(e.id); break;
      case 'lazy': banner = { t: 0, long: 2.6, title: t('lazy'), word: t('lazyWord') }; fx('lazy', SFX.refuse); break;
      case 'home': SFX.home(); popSlot(e.id, '#fff4dc'); break;
      case 'storm': banner = { t: 0, title: t('rain'), word: t('rainWord') }; fx('storm', SFX.storm, () => { flash = 1; shake = Math.max(shake, 12); }); buzz(80); break;
      case 'soak':
        fx('soak', SFX.soak);
        for (let k = 0; k < (e.dir === 'n' ? s.cols : s.rows); k++) {
          const i = e.dir === 'n' ? e.row * s.cols + k : k * s.cols + e.col;
          if (prev?.rainStanding?.[i]) soakedWheat.push({ i, t: 0, flat: s.flat[i] });
          if (prev?.rainStanding?.[i] || prev?.rainLying?.[i]) burst(sx((i % s.cols) + 0.5), sy(Math.floor(i / s.cols) + 0.5), 3, ['#b7e9ff', '#e4f7ff'], 80, 'spark');
        }
        break;
      case 'wet': fx('wet', SFX.wet); if (s.me.carryN && !s.mod.tarp) floats.push({ x: X, y: Y - c * 0.9, text: t('wet'), t: 0, col: '#b7e9ff', big: true }); break;
      case 'spoil': fx('spoil', SFX.spoil, () => burst(X, Y - c * 0.6, 4, ['#b7e9ff', '#8da2ac'], 60, 'spark')); floats.push({ x: X, y: Y - c * 0.9, text: '−1', t: 0, col: '#ffb3a3' }); break;
      case 'shower-warn': banner = { t: 0, title: t('showerSoon'), word: t('showerWord') }; fx('shower-warn', SFX.showerWarn); break;
      case 'shower': fx('shower', SFX.shower); break;
      case 'soggy': fx('soggy', SFX.soggy, () => burst(X, Y, 3, ['#b7e9ff', '#8da2ac'], 50, 'spark')); break;
      case 'trample': SFX.trample(); burst(X, Y, 4, ['#94703d', '#c9962e'], 60, 'chaff'); break;
    }
  }
  s.ev.length = 0;
}
const fxLogOnly = name => fx(name);
let swingKick = 0;
function popSlot(id, col) { const sl = slots.find(r => r.id === id); if (sl) { sl.pop = 1; burst(sl.x + sl.w / 2, sl.y + sl.h * 0.35, 10, [col, '#fff4dc'], 140, 'spark'); } }
function shakeSlot(id) { const sl = slots.find(r => r.id === id); if (sl) sl.no = 1; }
function burst(x, y, n, cols, speed, kind) {
  if (calm) n = Math.ceil(n / 3);
  for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = speed * (0.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 0, max: 0.5 + Math.random() * 0.5, col: cols[k % cols.length], kind, rot: Math.random() * TAU, size: 2 + Math.random() * 3 }); }
}
function confetti() { for (let k = 0; k < (calm ? 20 : 80); k++) parts.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.6, y: H * 0.3, vx: (Math.random() - 0.5) * 360, vy: -200 - Math.random() * 300, life: 0, max: 1.8 + Math.random(), col: ['#f0c24f', '#d0523f', '#7fd36a', '#5aa7d6', '#fff4dc'][k % 5], kind: 'confetti', rot: Math.random() * TAU, size: 4 + Math.random() * 4 }); }
function tick(dt) {
  for (const p of parts) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.kind === 'feather' ? 60 : p.kind === 'confetti' ? 380 : 300) * dt; p.vx *= p.kind === 'feather' ? 0.96 : 0.99; p.rot += dt * 6; }
  parts = parts.filter(p => p.life < p.max);
  for (const f of floats) f.t += dt; floats = floats.filter(f => f.t < 1);
  for (const r of ripple) r.t += dt; ripple = ripple.filter(r => r.t < 0.5);
  for (const h of hares) h.t += dt; hares = hares.filter(h => h.t < 2);
  for (const q of soakedWheat) q.t += dt;
  for (const q of gusts) q.t += dt; gusts = gusts.filter(q => q.t < 1.6);
  for (const sl of slots) { if (sl.pop) sl.pop = Math.max(0, sl.pop - dt * 3); if (sl.no) sl.no = Math.max(0, sl.no - dt * 2); if (sl.nope) sl.nope = Math.max(0, sl.nope - dt); }
  shake = Math.max(0, shake - dt * 30); flash = Math.max(0, flash - dt * 2); cartBounce = Math.max(0, cartBounce - dt * 3);
  if (banner) { banner.t += dt; if (banner.t > (banner.long ?? 2.4)) banner = null; }
  swingKick = Math.max(0, swingKick - dt * 6);
  for (let k = 0; k < 3; k++) starPop[k] = Math.max(0, starPop[k] - dt * 2.5);
}

// ---------- drawing
const lerp = (a, b, t) => a + (b - a) * t;
function draw(alpha) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // the verge
  const dusk = set.get('look') === 'dusk';
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, dusk ? '#7d9a5c' : '#93b95f'); bg.addColorStop(1, dusk ? '#4f7240' : '#6f9845');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = C.grassDark; g.lineWidth = 2; g.lineCap = 'round';
  g.beginPath(); for (const t of tufts) { g.moveTo(t.x - t.s * 0.6, t.y); g.lineTo(t.x - t.s, t.y - t.s); g.moveTo(t.x, t.y); g.lineTo(t.x, t.y - t.s * 1.3); g.moveTo(t.x + t.s * 0.6, t.y); g.lineTo(t.x + t.s, t.y - t.s); } g.stroke();
  if (!s) return;
  g.save();
  if (shake && !calm && set.get('shake') === 'on') g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawField(alpha);
  g.restore();
  if (!demoOn) { drawHud(); starMoment(); drawVerge(); } // the field behind the menu is a picture, not a morning: no count, no neighbours
  // storm darkening, flash, banner
  const left = s.L.time - s.t, gloom = Math.min(0.3, Math.max(0, 12 - Math.max(0, left)) / 12 * 0.16 + (s.t >= s.L.time ? 0.05 + 0.09 * Math.min(1, (s.t - s.L.time) / s.sweep) : 0));
  if (gloom > 0) { g.fillStyle = `rgba(40,46,64,${gloom})`; g.fillRect(0, 0, W, H); }
  if (dusk) { const d = g.createLinearGradient(0, 0, 0, H); d.addColorStop(0, 'rgba(255,140,60,0.20)'); d.addColorStop(1, 'rgba(70,40,110,0.22)'); g.fillStyle = d; g.fillRect(0, 0, W, H); }
  if (flash && !calm) { g.fillStyle = `rgba(255,255,255,${flash * 0.6})`; g.fillRect(0, 0, W, H); } // reduced motion: no full-screen flash; the rain banner and gloom stay
  for (const f of floats) { g.globalAlpha = 1 - f.t; text(f.text, f.x, f.y - f.t * 40, f.big ? 20 : 16, f.col); g.globalAlpha = 1; }
  for (const r of ripple) { g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - r.t / 0.5)})`; g.lineWidth = 3; ell(g, r.x, r.y, 10 + r.t * 50, 10 + r.t * 50); g.stroke(); }
  if (banner && screen === 'play') drawBanner();
  for (const p of parts) drawPart(p);
}
function text(t, x, y, size, col = '#fff4dc', align = 'center') {
  g.font = `bold ${size}px ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif`; g.textAlign = align; g.textBaseline = 'middle';
  g.lineWidth = Math.max(3, size * 0.22); g.strokeStyle = C.ink; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y);
}
function drawPart(p) {
  const k = 1 - p.life / p.max; g.globalAlpha = Math.min(1, k * 2); g.fillStyle = p.col;
  if (p.kind === 'chaff' || p.kind === 'confetti') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7); g.restore(); }
  else if (p.kind === 'feather') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot * 0.3); ell(g, 0, 0, p.size * 1.6, p.size * 0.6); g.fill(); g.restore(); }
  else { ell(g, p.x, p.y, p.size * k, p.size * k); g.fill(); }
  g.globalAlpha = 1;
}

function drawField(alpha) {
  const L = s.L, cols = s.cols, rows = s.rows, t = clock;
  const storm = swayK = Math.min(1.4, Math.max(0, 1 - (L.time - s.t) / 12)); // capped: the sway grew with every second of rain (2026-12-22)
  const F = sim.edgeAt(s), rect = f => s.dir === 'n' ? [sx(0), sy(0), cols * c, f * c] : s.dir === 'e' ? [sx(cols - f), sy(0), f * c, rows * c] : [sx(0), sy(0), f * c, rows * c];
  // soil and cut ground
  g.fillStyle = '#00000022'; rrect(g, sx(0) - 4, sy(0) + 5, cols * c + 8, rows * c + 6, c * 0.4); g.fill();
  for (let i = 0; i < cols * rows; i++) {
    const v = s.st[i]; if (v === 0) continue;
    const x = sx(i % cols), y = sy(Math.floor(i / cols));
    g.fillStyle = v === STAND ? C.soil : C.stubble; g.fillRect(x - 0.5, y - 0.5, c + 1, c + 1);
  }
  // pond (ring field): water where the mask has a hole in the middle
  if (L.shape === 'ring') { const r = Math.min(cols, rows) * 0.2 * c; g.fillStyle = '#5aa7d6'; ell(g, sx(cols / 2), sy(rows * 0.45), r * 0.95, r * 0.9); g.fill(); g.strokeStyle = '#3d7fae'; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#ffffff88'; g.lineWidth = 2; g.beginPath(); g.arc(sx(cols / 2) - r * 0.2, sy(rows * 0.45) - r * 0.2, r * 0.4, 3.6, 4.6); g.stroke(); }
  // stubble dots
  g.fillStyle = C.stubbleDot;
  g.beginPath();
  for (let i = 0; i < cols * rows; i++) { const v = s.st[i]; if (v !== LYING && v !== GONE) continue; const x = sx(i % cols), y = sy(Math.floor(i / cols)); for (let k = 0; k < 4; k++) { const e = ears[i][k]; g.moveTo(x + e.x * c + 1.5, y + e.y * c); g.arc(x + e.x * c, y + e.y * c, 1.5, 0, TAU); } }
  g.fill();
  // soaked columns: dark wet ground
  if (s.front > 0) { g.fillStyle = '#4a5a6a55'; g.fillRect(...rect(s.front)); }
  // lying sheaves, all in rows
  for (let i = 0; i < cols * rows; i++) if (s.st[i] === LYING) { const x = sx(i % cols + 0.5), y = sy(Math.floor(i / cols) + 0.5); const gold = s.gold[i] === 1; if (gold) { g.fillStyle = `rgba(255,190,40,${0.3 + 0.15 * Math.sin(t * 5 + i)})`; ell(g, x, y, c * 0.46, c * 0.4); g.fill(); } sheaf(g, x, y, c * 0.8 * (gold ? 1.12 : 0.6 + 0.4 * Math.min(1, s.grain[i])), 0.55); if (s.soggy[i]) { g.fillStyle = '#5aa7d6aa'; ell(g, x + c * 0.2, y + c * 0.22, c * 0.16, c * 0.08); g.fill(); } }
  // stones found
  for (const i of s.found) stone(g, sx(i % cols + 0.5), sy(Math.floor(i / cols) + 0.6), c * 0.5);
  // the hare's nest (ears showing)
  if (s.nestAlive && s.nest.length) { const i = s.nest[0]; hare(g, sx(i % cols + 0.5), sy(Math.floor(i / cols) + 0.62), c * 0.75, 0.9 + 0.1 * Math.sin(t * 2), t); }
  // Standing wheat: long stalks, pointed spikelets and awns, never a solid oval.
  const amp = (0.05 + storm * 0.12) * c;
  for (let i = 0; i < cols * rows; i++) {
    if (s.st[i] !== STAND) continue;
    const cx0 = sx(i % cols), cy0 = sy(Math.floor(i / cols)), col = i % cols, row = Math.floor(i / cols), flat = s.flat[i];
    let gust = 0; for (const q of gusts) { const d = Math.hypot(cx0 - q.x, cy0 - q.y) / c; gust += Math.max(0, 1 - Math.abs(d - q.t * 6)) * (1 - q.t / 1.6); }
    const sw = Math.sin(t * 1.7 + col * 0.55 + row * 0.35) * amp + Math.sin(t * 3.1 + col) * amp * 0.3 + gust * c * 0.2;
    for (const e of ears[i]) wheat(g, cx0 + e.x * c, cy0 + (e.y + 0.16) * c, c * 0.68 * e.s, flat ? 1.1 + sw / c * 0.2 : e.a * 0.45 + sw / c - s.prog[i] * 0.6, { storm: storm > 0.6, gold: s.gold[i] === 1 });
  }
  // Rain hits standing wheat: blue splashes, then bent grey stalks remain on the wet soil.
  for (const q of soakedWheat) {
    const col = q.i % cols, row = Math.floor(q.i / cols), k = calm ? 1 : Math.min(1, q.t / 0.65);
    for (const e of ears[q.i]) wheat(g, sx(col + e.x), sy(row + e.y + 0.16), c * 0.68 * e.s * (1 - k * 0.45), (q.flat ? 1.1 : e.a * 0.45) + k * 0.95, { wet: true });
    if (q.t < 0.65) {
      g.strokeStyle = `rgba(211,242,255,${1 - q.t / 0.65})`; g.lineWidth = 2;
      ell(g, sx(col + 0.5), sy(row + 0.6), c * (0.15 + q.t * 0.6), c * (0.08 + q.t * 0.2)); g.stroke();
    }
  }
  // hares running off
  for (const h of hares) hare(g, sx(h.x + h.dir * h.t * 5), sy(h.y) - Math.abs(Math.sin(h.t * 12)) * c * 0.4, c * 0.75, 1, h.t);
  // the lane and the cart
  const laneY = sy(rows);
  g.fillStyle = '#c8a46a'; rrect(g, sx(0) - 6, laneY + 3, cols * c + 12, LANE * c - 6, c * 0.4); g.fill();
  g.strokeStyle = '#a5834c'; g.lineWidth = 2; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(sx(0), laneY + LANE * c * 0.5); g.lineTo(sx(cols), laneY + LANE * c * 0.5); g.stroke(); g.setLineDash([]);
  const full = s.me.carryN >= sim.limit(s);
  if (full) { const p = 0.5 + 0.5 * Math.sin(clock * 8); g.strokeStyle = `rgba(255,244,220,${0.5 + 0.5 * p})`; g.lineWidth = 4; ell(g, sx(s.cart.x), sy(s.cart.y), c * sim.CART_R, c * sim.CART_R); g.stroke(); }
  // Day 1 until it is first won (lab-1jac; a failed retry shows it again, on purpose): from the first sheaf on the back until a full load is in the cart a slow ring shows where the
  // cart is, and an arrow points there while the hand is off the screen. A hand that keeps cutting sees no arrow, so a
  // full load is still the natural first trip; the full-load cue above is unchanged.
  cue = full ? 'full' : cartCue() ? (finger || keys.size ? 'ring' : 'cart') : null;
  if (cue === 'ring' || cue === 'cart') { const p = calm ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 3.5); g.strokeStyle = `rgba(255,244,220,${0.3 + 0.35 * p})`; g.lineWidth = 3; ell(g, sx(s.cart.x), sy(s.cart.y), c * sim.CART_R * (1 + 0.06 * p), c * sim.CART_R * (1 + 0.06 * p)); g.stroke(); }
  const cartX = prev?.cartX !== undefined ? lerp(prev.cartX, s.cart.x, alpha) : s.cart.x;
  if (s.mod.ox) oxen(g, sx(cartX) + c * 1.25, sy(s.cart.y) + c * 0.05, c * 0.55, clock);
  cart(g, sx(cartX), sy(s.cart.y), c, s.cart.grain / Math.max(1, s.value * 0.8), cartBounce);
  // a guide arrow on the first field, and whenever the back is full
  const me = s.me, mx = sx(prev ? lerp(prev.me.x, me.x, alpha) : me.x), my = sy(prev ? lerp(prev.me.y, me.y, alpha) : me.y);
  if (!NO_HAND && screen === 'play' && (full || cue === 'cart' || (!daily && level === 0 && s.t < 6 && me.carryN === 0 && !finger))) {
    let tx = sx(s.cart.x), ty = sy(s.cart.y) - c * 0.6;
    if (!full && cue !== 'cart') { let best = null, bd = 1e9; for (let i = 0; i < s.st.length; i++) if (s.st[i] === STAND) { const p = sim.center(s, i), d = Math.hypot(p.x - me.x, p.y - me.y); if (d < bd) { bd = d; best = p; } } if (best) { tx = sx(best.x); ty = sy(best.y); } }
    arrow(mx, my, tx, ty);
  }
  // helpers
  for (const id of HELPERS) {
    const h = s.helpers[id]; if (!h.hired) continue;
    const hx = sx(prev ? lerp(prev.h[id].x, h.x, alpha) : h.x), hy = sy(prev ? lerp(prev.h[id].y, h.y, alpha) : h.y);
    const moving = prev && Math.hypot(prev.h[id].x - h.x, prev.h[id].y - h.y) > 1e-3;
    person(g, hx, hy, c * 0.42, id, { bob: moving ? clock * 3 + id.length : 0, face: h.face, scythe: id === 'fast', swing: h.cutting ? clock * 2.6 : 0, sheaves: Math.min(9, h.carryN) });
    if (s.lazy) text('…', hx, hy - c * 0.62, Math.max(14, c * 0.5), '#fff4dc');
    if (id === 'old') { const p = (clock * 0.8) % 1; sheaf(g, hx + c * 0.5, hy + c * 0.1, c * 0.6, 0.3 + Math.sin(p * TAU) * 0.2); }
  }
  // the farmer
  const blunt = me.blunt;
  person(g, mx, my, c * (0.42 + 0.03 * swingKick), 'me', { bob: me.moving ? bob : 0, face: me.face, scythe: true, swing, sheaves: Math.min(6, me.carryN), tint: null });
  if (me.whet > 0) { const k = 1 - me.whet / sim.WHET_T; whetstone(g, mx + c * 0.6, my - c * 0.5, c * 0.6, true); g.strokeStyle = '#fff4dc'; g.lineWidth = 4; g.beginPath(); g.arc(mx, my - c * 0.9, c * 0.3, -Math.PI / 2, -Math.PI / 2 + k * TAU); g.stroke(); }
  else if (blunt) { const p = 0.5 + 0.5 * Math.sin(clock * 9); text('!', mx + c * 0.45, my - c * 0.95, 20 + p * 4, '#ffb3a3'); }
  // carry pips over the farmer
  const lim = sim.limit(s);
  const pips = () => { if (me.carryN) for (let k = 0; k < lim; k++) { g.fillStyle = k < me.carryN ? (me.wet && !s.mod.tarp && Math.sin(clock * 14) > 0 ? '#7fc4ee' : '#ffd34d') : '#00000040'; g.strokeStyle = C.ink; g.lineWidth = 1.5; ell(g, mx + (k - (lim - 1) / 2) * 9, my - c * 0.95 - 6, 3.6, 3.6); g.fill(); g.stroke(); } };
  pips();
  // where the finger points
  if (finger) { const fx = finger.x, fy = finger.y - finger.lift; g.strokeStyle = '#fff4dccc'; g.lineWidth = 2.5; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(mx, my); g.lineTo(fx, fy); g.stroke(); g.setLineDash([]); ell(g, fx, fy, 9, 9); g.stroke(); }
  // crows
  for (const k of s.crows) { const x = sx(k.px !== undefined ? lerp(k.px, k.x, alpha) : k.x), y = sy(k.py !== undefined ? lerp(k.py, k.y, alpha) : k.y); crow(g, x, y - (k.eating ? 0 : c * 0.4), c * 0.32, clock * 14 + k.flap, k.eating); }
  drawStorm(F, rect);
  // The cloud covered the farmer and the load (2026-12-15 playtest): both show through it.
  if (F > 0) { g.save(); g.globalAlpha = 0.6; person(g, mx, my, c * 0.42, 'me', { face: me.face, scythe: true, swing, sheaves: Math.min(6, me.carryN), tint: null }); g.restore(); pips(); }
}
// The storm: a cloud bank waits on its side of the field from the first second and rolls in as the rain nears; then the
// rain front crosses the field. The line the rain reaches next blinks pale blue, so the edge can be read without motion.
let starTop = 0, starPop = [0, 0, 0]; // the most stars lit this morning; each HUD star's pop
let cloudK = 0, swayK = 0; // the storm cloud's size in cells this frame (read by the check)
let cue = null; // which guide is drawn this frame: 'full', 'ring', 'cart' or null (read by the check)
// "Until the first load" is until the cart holds a full back's worth: a first sheaf cut beside the cart drops in by itself
// within the first second (seen in the browser and on CI), and that teaches nobody the way back.
const cartCue = () => novice && !NO_HAND && screen === 'play' && !s.over && s.me.carryN > 0 && s.cart.grain < sim.limit(s);
function drawStorm(F, rect) {
  const L = s.L, cols = s.cols, rows = s.rows, before = L.time - s.t, all = s.t >= L.time + s.sweep;
  if (F > 0) {
    const [rx, ry, rw, rh] = all ? [sx(0) - c, sy(0), cols * c + 2 * c, (rows + LANE) * c] : rect(F);
    g.fillStyle = '#3c435240'; g.fillRect(rx, ry, rw, rh);
    g.strokeStyle = '#cfe4f5aa'; g.lineWidth = 1.5; g.beginPath();
    const n = Math.round((calm ? 30 : 140) * Math.min(1, (rw * rh) / (cols * rows * c * c) + 0.15));
    for (let k = 0; k < n; k++) { const x = rx + hash(k, 9) * rw, y = ry + ((hash(k, 7) * rh + clock * 600 * (0.8 + hash(k, 5) * 0.4)) % Math.max(1, rh)); g.moveTo(x, y); g.lineTo(x - 3, y + 12); }
    g.stroke();
  }
  if (all) return;
  // the edge of the rain (or, before it starts, the field's edge on the storm's side)
  const f = Math.max(0, F), edge = s.dir === 'n' ? sy(f) : s.dir === 'e' ? sx(cols - f) : sx(f), along = s.dir === 'n';
  // the next line to be lost blinks
  const k = Math.max(0, s.front), nextIn = L.time + k / s.lines * s.sweep - s.t;
  if (nextIn < 3 && k < s.lines) {
    const  a = (0.16 + 0.2 * (calm ? 0.5 : 0.5 + 0.5 * Math.sin(clock * (nextIn < 1.2 ? 18 : 9)))) * Math.min(1, (3 - nextIn) / 1.5);
    g.fillStyle = `rgba(120,200,255,${a})`;
    if (along) g.fillRect(sx(0), sy(k), cols * c, c); else g.fillRect(s.dir === 'e' ? sx(cols - k - 1) : sx(k), sy(0), c, rows * c);
  }
  if (f > 0) {
    g.fillStyle = '#b7e9ff77'; g.strokeStyle = '#e4f7ff'; g.lineWidth = 2; g.beginPath();
    if (along) { g.fillRect(sx(0), edge - 4, cols * c, 8); g.moveTo(sx(0), edge); g.lineTo(sx(cols), edge); } else { g.fillRect(edge - 4, sy(0), 8, rows * c); g.moveTo(edge, sy(0)); g.lineTo(edge, sy(rows)); }
    g.stroke();
  }
  // the cloud bank: far off at first, at the field's edge when the rain starts, then riding the front
  const off = s.t < L.time ? Math.min(1, before / 14) * c * 1.0 + c * 0.7 : c * 0.3, size = c * (0.95 + 0.25 * Math.min(1, Math.max(0, 1 - before / 14))); // `before` goes negative in the rain: without the cap the bank grew all morning (2026-12-22)
  cloudK = size / c;
  const dark = before < 10, len = along ? cols : rows, n = Math.max(3, Math.ceil(len / 1.6));
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n * len, wob = calm ? 0 : Math.sin(clock * 0.9 + k * 1.7) * c * 0.12;
    const x0 = along ? sx(u) + wob : s.dir === 'e' ? edge + off + wob : edge - off + wob, y = along ? edge - off + wob * 0.5 : sy(u);
    const x = along ? x0 : Math.max(size * 0.45, Math.min(W - size * 0.45, x0)); // a side storm stays on a narrow screen
    cloud(g, x, y, size * (0.9 + 0.2 * hash(k, 21)), dark);
  }
  if (f === 0) { // before the rain: arrows along the storm's edge of the field point the way it will come
    const a = 0.45 + (calm ? 0 : 0.3 * Math.sin(clock * 4)), dx = along ? 0 : s.dir === 'e' ? -1 : 1, dy = along ? 1 : 0, r = c * 0.2;
    g.fillStyle = `rgba(70,84,112,${a})`;
    for (let k = 0; k < len; k++) {
      const px = along ? sx(k + 0.5) : edge + dx * c * 0.3, py = along ? edge + c * 0.3 : sy(k + 0.5);
      g.beginPath(); g.moveTo(px + dx * r, py + dy * r); g.lineTo(px - dx * r + dy * r, py - dy * r + dx * r); g.lineTo(px - dx * r - dy * r, py - dy * r - dx * r); g.closePath(); g.fill();
    }
  }
  if (before < 10 && before > 0 && Math.sin(clock * 20) > 0.75 && !calm) { // lightning in the bank
    const k = Math.floor(clock * 3) % n, u = (k + 0.5) / n * len, x = along ? sx(u) : s.dir === 'e' ? edge + off : edge - off, y = along ? edge - off : sy(u);
    g.strokeStyle = '#ffe36b'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 5, y + c * 0.35); g.lineTo(x + 3, y + c * 0.35); g.lineTo(x - 3, y + c * 0.7); g.stroke();
  }
  // a shower: a pale band from the left
  if (s.shower) { const u = Math.min(1, (s.t - s.shower.t0) / sim.SHOWER_T), x = sx(u * cols); g.fillStyle = '#9fd3ef55'; g.fillRect(x - c * 1.2, sy(0), c * 1.2, rows * c); cloud(g, x - c * 0.5, sy(0) - c * 0.2, c * 0.8, false); cloud(g, x - c * 0.6, sy(rows / 2), c * 0.7, false); }
}
function arrow(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0); if (d < c * 0.9) return;
  const a = Math.atan2(y1 - y0, x1 - x0), p = (clock * 1.4) % 1, from = c * 0.8, to = d - c * 0.5;
  g.save(); g.translate(x0, y0); g.rotate(a); g.globalAlpha = 0.85;
  g.strokeStyle = '#fff4dc'; g.lineWidth = 4; g.lineCap = 'round'; g.setLineDash([2, 10]); g.lineDashOffset = -p * 12; g.beginPath(); g.moveTo(from, 0); g.lineTo(to - 8, 0); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#fff4dc'; g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(to + 6, 0); g.lineTo(to - 10, -9); g.lineTo(to - 10, 9); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
function drawHud() {
  const L = s.L, { x, y, w, h } = hud;
  // the sky: the morning sun at the right, the storm crossing from the left
  g.save();
  rrect(g, x, y, w, h, h / 2); g.clip();
  const sky = g.createLinearGradient(x, 0, x + w, 0); sky.addColorStop(0, '#bfe3f5'); sky.addColorStop(1, '#ffe6a6');
  g.fillStyle = sky; g.fillRect(x, y, w, h);
  const whole = sim.endTime(s) - sim.GRACE, p = Math.min(1, s.t / whole), cxs = x + 18 + p * (w - 36), mark = x + 18 + (L.time / whole) * (w - 36);
  g.fillStyle = '#5b6476'; g.fillRect(x, y, cxs - x, h);
  g.strokeStyle = '#cfe4f5'; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 14; k++) { const rx = x + ((k * 37 + clock * 50) % Math.max(1, cxs - x)), ry = y + ((k * 13 + clock * 90) % h); g.moveTo(rx, ry); g.lineTo(rx - 2, ry + 6); } g.stroke();
  sun(g, x + w - 18, y + h / 2, 8, clock);
  g.fillStyle = '#3b2a1a'; g.fillRect(mark - 1.5, y, 3, h); // here the rain reaches the field
  g.restore();
  g.strokeStyle = C.ink; g.lineWidth = 2.5; rrect(g, x, y, w, h, h / 2); g.stroke();
  cloud(g, cxs, y + h / 2, 18, s.t >= L.time - 10);
  if (s.t >= L.time - 10 && s.t < L.time && Math.sin(clock * 20) > 0.6) { g.strokeStyle = '#ffe36b'; g.lineWidth = 3; g.beginPath(); g.moveTo(cxs, y + h / 2); g.lineTo(cxs - 5, y + h); g.lineTo(cxs + 2, y + h); g.lineTo(cxs - 3, y + h + 10); g.stroke(); }
  if (!carry.hidden) {
    const n = s.me.carryN, max = sim.limit(s), full = n >= max && !s.over;
    const label = t(full ? 'full' : 'load', { n, max });
    if (carry.textContent !== label) {
      carry.textContent = label;
      carry.classList.toggle('full', full);
    }
  }
  // second row: grain in the cart against the need, stars
  const ry = y + h + 6 + 14;
  const { cart: cartN, pay, stars } = sim.payout(s);
  g.fillStyle = '#fff4dccc'; rrect(g, x, ry - 14, 230, 28, 14); g.fill(); g.strokeStyle = C.ink; g.lineWidth = 2; g.stroke();
  grain(g, x + 16, ry, 16);
  const need = L.stars ? L.stars[0] : null;
  text(need ? `${cartN} / ${need}` : `${cartN}`, x + 32, ry + 1, 17, stars > 0 ? '#ffe08a' : '#fff4dc', 'left');
  if (L.stars) for (let k = 0; k < 3; k++) star(g, x + 128 + k * 22, ry, 8, k < stars);
  if (pay) text(`−${pay}`, x + 220, ry + 1, 15, '#ffb3a3', 'right');
}
// A star reached in the field answers at once (2026-12-22: the HUD stars lit silently): its chime, sparks and a pop, once
// for each star a morning. Kept out of drawHud, whose second row bots.mjs runs on its own.
function starMoment() {
  if (!s.L.stars) return;
  const x = hud.x, ry = hud.y + hud.h + 20, stars = playing && !s.over ? sim.payout(s).stars : 0;
  for (let k = 0; k < 3; k++) {
    if (k < stars && k >= starTop) { starTop = k + 1; starPop[k] = 1; fx('star', () => SFX.star(k), () => burst(x + 128 + k * 22, ry, 8, ['#ffd34d', '#fff4dc'], 110, 'spark')); }
    if (starPop[k] > 0) star(g, x + 128 + k * 22, ry, 8 * (1 + 0.7 * starPop[k]), true);
  }
}
function drawVerge() {
  if (!slots.length) return;
  for (const sl of slots) {
    const pop = sl.pop ?? 0, no = sl.no ?? 0;
    g.save(); g.translate(sl.x + sl.w / 2 + Math.sin(no * 30) * no * 6, sl.y + sl.h / 2); g.scale(1 + pop * 0.08, 1 - pop * 0.05);
    const x = -sl.w / 2, y = -sl.h / 2, w = sl.w, h = sl.h;
    if (sl.id === 'whet') {
      const hot = s.me.blunt && !s.me.whet;
      g.fillStyle = '#00000025'; rrect(g, x, y + 4, w, h, 16); g.fill();
      g.fillStyle = hot ? '#fff4dc' : '#e8dcc0'; rrect(g, x, y, w, h, 16); g.fill(); g.strokeStyle = C.ink; g.lineWidth = 2.5; g.stroke();
      if (hot) { const p = 0.5 + 0.5 * Math.sin(clock * 9); g.strokeStyle = `rgba(208,82,63,${0.5 + 0.5 * p})`; g.lineWidth = 4; rrect(g, x - 3, y - 3, w + 6, h + 6, 18); g.stroke(); }
      whetstone(g, 0, -h * 0.08, Math.min(w, h) * 0.62, hot);
      if (s.me.whet > 0) { g.strokeStyle = '#3f7d2c'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, Math.min(w, h) * 0.42, -Math.PI / 2, -Math.PI / 2 + (1 - s.me.whet / sim.WHET_T) * TAU); g.stroke(); }
      g.globalAlpha = hot ? 1 : 0.5; text(t('sharpen'), 0, h * 0.34, 14, '#fff4dc'); g.globalAlpha = 1;
      g.restore(); continue;
    }
    const hlp = s.helpers[sl.id], working = hlp.hired, gone = hlp.gone, refused = RIVAL[sl.id] && s.helpers[RIVAL[sl.id]].ever && !hlp.ever;
    g.globalAlpha = gone || refused ? 0.6 : 1;
    g.fillStyle = '#00000025'; rrect(g, x, y + 4, w, h, 16); g.fill();
    g.fillStyle = working ? '#d8f0c4' : '#fff4dc'; rrect(g, x, y, w, h, 16); g.fill(); g.strokeStyle = working ? '#3f7d2c' : C.ink; g.lineWidth = working ? 3.5 : 2.5; g.stroke();
    if (working) {
      // at work in the field: show what they do, and the pay so far
      job(g, sl.id, 0, -h * 0.12, Math.min(w, h) * 0.5);
      const paid = Math.ceil(HELP[sl.id].price * Math.min(1, hlp.worked / sim.morning(s)) - 1e-9);
      grain(g, -w * 0.18, h * 0.3, 14); text(`−${paid}`, w * 0.08, h * 0.31, 15, '#ffb3a3');
    } else {
      person(g, -w * 0.13, h * 0.14, Math.min(w, h) * 0.2, sl.id, { bob: gone ? 0 : clock * 0.6 + sl.x, face: Math.PI / 2 });
      if (!gone) {
        // the price bubble: grain icons and the number, with their reason beside it
        const bw = w * 0.86, bh = 24, by = y + 4;
        g.fillStyle = refused ? '#f6c3b8' : '#ffffff'; rrect(g, -bw / 2, by, bw, bh, 12); g.fill(); g.strokeStyle = C.ink; g.lineWidth = 2; g.stroke();
        g.beginPath(); g.moveTo(-5, by + bh - 1); g.lineTo(0, by + bh + 6); g.lineTo(5, by + bh - 1); g.fillStyle = refused ? '#f6c3b8' : '#ffffff'; g.fill();
        if (refused) { person(g, -bw * 0.15, by + bh / 2 + 3, 8, RIVAL[sl.id], { face: Math.PI / 2 }); g.strokeStyle = C.red; g.lineWidth = 3; g.beginPath(); g.moveTo(-bw * 0.15 - 9, by + 3); g.lineTo(-bw * 0.15 + 9, by + bh - 3); g.moveTo(-bw * 0.15 + 9, by + 3); g.lineTo(-bw * 0.15 - 9, by + bh - 3); g.stroke(); }
        else { grain(g, -9, by + bh / 2, 15); text(`${HELP[sl.id].price}`, 1, by + bh / 2 + 1, 15, '#ffe08a', 'left'); }
        // what they will do, before hiring (2026-12-02: the job showed only once hired, and a hire can close a rival's offer)
        if (!refused) job(g, sl.id, w * 0.3, -h * 0.05, Math.min(18, w * 0.3));
        // their reason, by picture only, beside them
        reason(g, sl.id, w * 0.3, h * 0.2, Math.min(22, w * 0.28));
      } else { text(t('home'), 0, -h * 0.25, 14, '#fff4dc'); }
    }
    g.globalAlpha = 1;
    g.restore();
  }
}
function fitText(str, wide, size) { g.font = `bold ${size}px ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif`; const w = g.measureText(str).width; return w > wide ? Math.max(11, Math.floor(size * wide / w)) : size; }
function drawBanner() {
  const b = banner, k = Math.min(1, b.t * 4) * Math.min(1, ((b.long ?? 2.4) - b.t) * 3);
  // Days 1 and 2 have no hire slots. Keep the farmer and the first cut visible in every orientation.
  const y = slots.length ? st + 8 + 36 + 6 + 30 + 40 : vergeTop + VERGE / 2;
  g.save(); g.globalAlpha = Math.max(0, k); g.translate(W / 2, y); g.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
  const bw = Math.min(W - 16, 330), big = 26, small = fitText(b.word, bw - 20, 18);
  g.fillStyle = '#3b2a1acc'; rrect(g, -bw / 2, -34, bw, 68, 20); g.fill();
  text(b.title, 0, b.word ? -13 : 0, fitText(b.title, bw - 20, b.word ? 22 : big), '#f0c24f'); if (b.word) text(b.word, 0, 15, Math.min(16, small), '#fff4dc');
  g.restore();
}

// ---------- the title picture and the end stars
let starsAnim = null;
function drawHero() {
  const el = $('hero'), w = el.clientWidth || 300, h = el.clientHeight || 110, r = Math.min(2, devicePixelRatio || 1);
  el.width = w * r; el.height = h * r; const q = el.getContext('2d'); q.setTransform(r, 0, 0, r, 0, 0);
  const sky = q.createLinearGradient(0, 0, w, 0); sky.addColorStop(0, '#6d7688'); sky.addColorStop(0.35, '#bfe3f5'); sky.addColorStop(1, '#ffe6a6');
  q.fillStyle = sky; rrect(q, 0, 0, w, h, 18); q.fill();
  cloud(q, w * 0.18, h * 0.3, 26, true); sun(q, w * 0.86, h * 0.28, 12, 0);
  q.fillStyle = C.wheat; rrect(q, 0, h * 0.55, w, h * 0.45, 0); q.fill();
  for (let k = 0; k < 30; k++) wheat(q, (k + 0.5) * w / 30, h * 0.88 + (k % 3) * 4, 33 + (k % 4) * 3, (k % 3 - 1) * 0.12);
  cart(q, w * 0.22, h * 0.78, 20, 0.7); person(q, w * 0.55, h * 0.72, 16, 'me', { scythe: true, face: 0.3, swing: 0.2, sheaves: 2 }); person(q, w * 0.75, h * 0.78, 13, 'child', { face: 2.6 });
  crow(q, w * 0.4, h * 0.25, 9, 1, false);
}
function drawEndStars(dt) {
  const el = $('endStars'), a = starsAnim; if (!a.show) { el.style.display = 'none'; return; } el.style.display = '';
  a.t += dt;
  const w = 210, h = 66, r = Math.min(2, devicePixelRatio || 1);
  if (el.width !== w * r) { el.width = w * r; el.height = h * r; }
  const q = el.getContext('2d'); q.setTransform(r, 0, 0, r, 0, 0); q.clearRect(0, 0, w, h);
  for (let k = 0; k < 3; k++) {
    const on = k < a.n && a.t > 0.3 + k * 0.35, since = a.t - 0.3 - k * 0.35;
    if (on && a.played <= k) { a.played = k + 1; SFX.star(k); }
    const sc = on ? 1 + Math.max(0, 0.5 - since) * 1.2 : 1;
    q.save(); q.translate(w / 2 + (k - 1) * 66, h / 2 + (k === 1 ? -4 : 4)); q.scale(sc, sc); star(q, 0, 0, 24, on); q.restore();
  }
}

// ---------- for browser checks: a picture of the state
window.harvestMusic = () => song && { ...song.melody, on: song.state.on, step: song.step, notes: song.log.length, kinds: song.log.map(l => l.kind) }; // read by the phone check
window.harvestState = () => ({
  screen, paused, playing, music: musicOn, level: level + 1, daily, today, t: s ? s.t : 0, time: s ? s.L.time : 0, over: s ? s.over : false, result: s?.result ?? null,
  me: s ? { x: s.me.x, y: s.me.y, carryN: s.me.carryN, blunt: s.me.blunt, whet: s.me.whet } : null,
  cart: s ? Math.floor(s.cart.grain) : 0, need: s?.L.stars ? s.L.stars[0] : null, cols: s?.cols, rows: s?.rows,
  view: { ox, oy, c, lift: liftNow(), W, H, vergeTop, st, sb, hud: { ...hud } }, demo: demoOn, cloud: cloudK, hiss: hissNow, hissGain: hiss ? hiss.gain.value : null, hissCalls, sway: swayK, audio: snd.ctx?.state ?? null, starTop,
  day: level + 1, dir: s?.dir, lines: s?.lines, front: s ? s.front : -1, sweep: s?.sweep, bank: save.bank, tools: { ...save.tools }, more: save.more, paid: { ...save.paid }, gain, settings: set.snapshot(), lang: lang(), fx: fxLog(), unlocked: unlocked(),
  slots: slots.map(r => ({ id: r.id, x: r.x, y: r.y, w: r.w, h: r.h })),
  helpers: s ? Object.fromEntries(HELPERS.map(id => [id, { hired: s.helpers[id].hired, ever: s.helpers[id].ever, gone: s.helpers[id].gone }])) : {},
  minTouch: slots.length ? Math.min(...slots.map(r => Math.min(r.w, r.h))) : null,
  stars: save.stars.slice(), best: save.best.slice(), board: save.board.slice(), dailyBest: save.daily[today] ?? null, sound: save.sound, runs: save.runs,
  cue, hint: !!document.querySelector('.kit-hint.on'), finger: !!finger, parts: parts.length, rainWheat: soakedWheat.length,
});
if (agentRun()) window.harvestSim = () => s; // only in an agent run (kit/lab.js agentRun)

// First-time help: after 3 s of play with no touch, a see-through finger presses, holds and moves (kit/hint.js).
hint(cv, {
  kind: 'hold-and-move',
  key: 'harvest:hint',
  label: t('hint'),
  bottom: () => VERGE + 70,
  when: () => screen === 'play' && playing && !paused && !!s && !s.over,
  played: hadSave,
});

apply(); $('language').textContent = t('language');
layout(); demo(); menu(); show('menu');
// The daily button shows only once day 1 has a star; a link to the daily does nothing before that.
if (query.get('daily') === '1' && starsOf(1) > 0) $('daily').click();
requestAnimationFrame(frame);
// With ?keys=1 the keys show under the rain bar and the sheaf count (kit/keys.js keyLine); without it this does nothing.
const keyTip = keyLine(() => t('desk'));
if (keyTip.el) keyTip.el.style.top = 'calc(84px + env(safe-area-inset-top))';
