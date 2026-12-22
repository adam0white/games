// Sky Kitchen: the page. Cards, input, sound, save, the order of a guest's visit. The rules are in sim.js, the 3D in art.js.
import * as sim from './sim.js';
import { ING, JUNK, RECIPES, TIERS, BUILDINGS, BUILDING_IDS, STATION, TUNE } from './sim.js';
import { createRenderer, createView, LANE, TOP, PAN, LOOK_IDS, elasticOut, loading } from './art.js';
import { openGraphics, reserveRecordingNotice } from './graphics.js';
import { W, t, many, one } from './words.js';
import { read, write, readJson, writeJson } from '../kit/save.js';
import { sound } from '../kit/audio.js';
import { music } from '../kit/music.js';
import { onLeave, isPauseKey, onControl } from '../kit/pause.js';
import { screens } from '../kit/screens.js';
import { lab } from '../kit/lab.js';
import { hubLink } from '../kit/home.js';
import { siteMark } from '../kit/mark.js';
import { settings } from '../kit/settings.js';
import { langLabel } from '../kit/lang.js';
import * as story from './story.js';
import * as sh from './shift.js';
import * as rv from './rival.js';
// Story beats and daily specials (data). A failed load just means a day without story.
const storyData = Promise.all(['beats', 'specials', 'tr'].map(n => fetch(`./story/${n}.json`).then(r => r.json()).catch(() => null))).then(([beats, sp, tr]) => ({ beats: beats ?? [], specials: sp?.specials ?? [], tr: tr ?? { beats: {}, specials: {} } }));
import { hint } from '../kit/hint.js';
import { playZoom } from '../kit/zoom.js'; playZoom(); // menus and text zoom, the kitchen does not (WCAG 1.4.4)
import { trail } from '../kit/feel.js';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
let tampered = query.has('seed') || query.has('recipe');
function tamperMark() { return tampered ? { tampered: 1 } : {}; }
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
W.apply();

// ---------- the save: one JSON blob; fields only ever grow. Keys never change once shipped.
const STRICT_KEY = 'kitchen-strict';
const EXTRA_KEY = 'kitchen-extra';   // what a wrong catch does: 'live' (it sticks, play goes on) or 'card' (the card that stops the catch)
const KEY = 'kitchen-save', MUSIC_KEY = 'kitchen-music', LOOK_KEY = 'kitchen-look', PEOPLE_KEY = 'kitchen-people', PACE_KEY = 'kitchen-pace', LAG_KEY = 'kitchen-traylag', JUGGLE_KEY = 'kitchen-juggle';
const hadSave = readJson(KEY, null) !== null;
const save = sim.newSave();
function adopt(old) {
  if (old && typeof old === 'object') {
    for (const k of ['coins', 'tier', 'day', 'served', 'best', 'dayAtTier']) if (Number.isFinite(old[k]) && old[k] >= 0) save[k] = Math.floor(old[k]);
    for (const k of ['tutorial', 'sound']) if (typeof old[k] === 'boolean') save[k] = old[k];
    save.tier = Math.min(save.tier, TIERS.length - 1); save.day = Math.max(1, save.day);
    if (old.built && typeof old.built === 'object') for (const id of BUILDING_IDS) if (Number.isFinite(old.built[id])) save.built[id] = Math.max(0, Math.min(BUILDINGS[id].max.at(-1), Math.floor(old.built[id])));
  }
}
adopt(readJson(KEY, null));
// The story's progress lives in its own key so the game save keeps its first shape.
const STORY_KEY = 'kitchen-story';
{ const st = story.clean(readJson(STORY_KEY, null)); if (st) save.story = st; }   // a hand-edited or broken story save is cleaned, never trusted
const store = () => { writeJson(KEY, { ...save, story: undefined }); if (save.story) writeJson(STORY_KEY, save.story); };
// Tool skins (cosmetic; their own key): what the glove holds when chopping, and the sound it makes.
const TOOLS_KEY = 'kitchen-tools';
const TOOLS = [
  { id: 'chef', cost: 0, tier: 0, icon: '🔪' }, { id: 'chopsticks', cost: 30, tier: 0, icon: '🥢' },
  { id: 'spatula', cost: 60, tier: 1, icon: '🍳' }, { id: 'cleaver', cost: 150, tier: 2, icon: '🪓' },
  { id: 'fish', cost: 220, tier: 3, icon: '🐟' }, { id: 'machete', cost: 400, tier: 4, icon: '🗡️' },
  { id: 'golden', cost: 900, tier: 5, icon: '✨' },
];
const tools = (() => { const o = readJson(TOOLS_KEY, null), ids = TOOLS.map(x => x.id); const own = Array.isArray(o?.own) ? o.own.filter(x => ids.includes(x)) : []; if (!own.includes('chef')) own.unshift('chef'); return { own, use: ids.includes(o?.use) && own.includes(o.use) ? o.use : 'chef' }; })();
const storeTools = () => writeJson(TOOLS_KEY, tools);
// Tray skins (cosmetic; their own key): earned with Rush missions, never bought. need: stamps, or 'all' open missions.
// Rush gear (own key): bought once with coins, each a small edge in every Rush (shift.js GEAR).
const GEAR_KEY = 'kitchen-gear';
const readGear = () => { const o = readJson(GEAR_KEY, null); return Array.isArray(o?.own) ? o.own.filter(id => typeof id === 'string') : []; };
let gear = readGear();
const storeGear = () => { gear = [...new Set([...readGear(), ...gear])]; writeJson(GEAR_KEY, { own: gear }); };   // another tab may have bought one: never write it away
const TRAY_KEY = 'kitchen-tray';
const TRAYS = [{ id: 'wood', need: 0, icon: '🟫' }, { id: 'enamel', need: 6, icon: '🟦' }, { id: 'golden', need: 'all', icon: '🟨' }];
const trays = (() => { const o = readJson(TRAY_KEY, null), ids = TRAYS.map(x => x.id); const own = Array.isArray(o?.own) ? ids.filter(x => o.own.includes(x)) : []; if (!own.includes('wood')) own.unshift('wood'); return { own, use: ids.includes(o?.use) && own.includes(o.use) ? o.use : 'wood' }; })();
const storeTrays = () => { const o = readJson(TRAY_KEY, null); if (Array.isArray(o?.own)) trays.own = TRAYS.map(x => x.id).filter(x => trays.own.includes(x) || o.own.includes(x)); writeJson(TRAY_KEY, trays); };   // another tab may have earned one since this page loaded: never write it away
// Staff (own key): guests hired with the wheel, or beaten in a fist fight and owing a free shift.
const STAFF_KEY = 'kitchen-staff';
const staff = (() => { const o = readJson(STAFF_KEY, null); return Array.isArray(o) ? o.filter(x => x && Number.isFinite(x.look) && (x.kind === 'hired' || x.kind === 'owed')).slice(0, sim.STAFF_MAX).map(x => ({ look: x.look | 0, kind: x.kind, name: String(x.name ?? 'Pip').slice(0, 12), fresh: !!x.fresh })) : []; })();
const storeStaff = () => writeJson(STAFF_KEY, staff.map(({ look, kind, name, fresh }) => ({ look, kind, name, ...(fresh ? { fresh } : {}) })));
// Once for each day staff worked: wages for hired staff (as much as there is); owed shifts are done. A beaten guest works
// the rest of today and all of tomorrow, then goes home. STAFF_DUE is set while such a day runs, so a day left by Menu or
// by a reload is settled too.
const STAFF_DUE = 'kitchen-staffdue';
function settleStaff() {
  let wages = 0;
  for (const m of staff) if (m.kind === 'hired') { const w = Math.min(save.coins, sim.wage(save.tier)); save.coins -= w; wages += w; }
  const freed = staff.filter(m => m.kind === 'owed' && !m.fresh); for (const m of freed) staff.splice(staff.indexOf(m), 1);
  for (const m of staff) delete m.fresh;
  storeStaff(); write(STAFF_DUE, '0');
  return wages;
}
if (read(STAFF_DUE) === '1') { settleStaff(); store(); }   // the last day with staff was left by a reload
// No look button: art directions are picked by link (?look=storybook), and the pick sticks on this device.
let lookId = LOOK_IDS.includes(query.get('look')) ? query.get('look') : LOOK_IDS.includes(read(LOOK_KEY)) ? read(LOOK_KEY) : 'diner';
if (LOOK_IDS.includes(query.get('look'))) write(LOOK_KEY, lookId);
// Taste choices are player settings with a default; each change is recorded (from, to) so the default can follow players.
// Styles open by rank (the owner, 2026-11-28). A style already selected is never taken away.
const LOOK_NEED = { diorama: 1, comic: 2, night: 3, clay: 4, balloon: 5 };
const lookKept = new Set();   // styles this visit arrived with: they stay in the cycle below their rank
const lookOpen = id => save.tier >= (LOOK_NEED[id] ?? 0) || id === lookId || lookKept.has(id);
lookKept.add(lookId);
const LOOK_ORDER = ['diner', 'storybook', 'diorama', 'comic', 'toon', 'night', 'clay', 'balloon'].filter(id => LOOK_IDS.includes(id));
// Recorded through the kit's settings (kit/settings.js): setting {id, value, from, def}.
const settingChanged = (id, from, to) => opts.track(id, to, from);

// ---------- sound: made in code (kit/audio.js); music from kit/music.js
let musicOn = read(MUSIC_KEY) !== '0', song = null;
const snd = sound({ on: () => save.sound, setup: ac => { song = music(ac, { preset: 'bell', bpm: 92, key: 3, turn: 0.75 }); song.volume(0.32); } });
const tone = (f, d, v, type = 'sine', slide = 0) => { if (snd.ctx) snd.tone(f, d, v, type, slide); };
const noise = (d, v, hz) => { if (snd.ctx) snd.noise(d, v, hz); };
const later = (ms, fn) => setTimeout(() => { if (!paused) fn(); }, ms);
const SFX = {
  tap() { tone(520, 0.06, 0.04, 'triangle'); },
  catch(k) { const f = 523 * 2 ** (k / 12); tone(f, 0.12, 0.08, 'triangle', 80); later(50, () => tone(f * 1.5, 0.1, 0.04, 'sine')); },
  wrong() { tone(180, 0.25, 0.09, 'square', -60); later(120, () => tone(150, 0.3, 0.07, 'square', -40)); },
  miss() { tone(300, 0.1, 0.03, 'triangle', -120); },
  whoosh() { noise(0.18, 0.05, 2600); },
  chop() { noise(0.06, 0.16, 2400); tone(160, 0.07, 0.1, 'triangle', -80); },
  thunk() { noise(0.05, 0.12, 500); tone(110, 0.08, 0.08, 'triangle', -40); },
  // Each tool's own cut sound, on top of the chop.
  toolCut() { const u = tools.use; if (u === 'chopsticks') { tone(2400, 0.03, 0.05, 'square'); later(40, () => tone(2600, 0.03, 0.04, 'square')); } else if (u === 'fish') { noise(0.09, 0.14, 700); tone(140, 0.12, 0.06, 'sine', -60); } else if (u === 'cleaver') { tone(80, 0.12, 0.12, 'square', -30); } else if (u === 'machete') { noise(0.14, 0.06, 6500); } else if (u === 'golden') { tone(2093, 0.25, 0.04); } else if (u === 'spatula') { tone(700, 0.08, 0.05, 'triangle', -300); } },
  swish() { noise(0.12, 0.04, 5200); },
  sizzle() { noise(0.09, 0.035, 6000 + Math.random() * 2000); },
  hum() { tone(120, 0.12, 0.025, 'sawtooth'); },
  ding() { tone(1568, 0.6, 0.07); tone(2093, 0.5, 0.04); },
  blend() { noise(0.08, 0.06, 900 + Math.random() * 600); tone(90 + Math.random() * 30, 0.08, 0.03, 'sawtooth'); },
  good() { [659, 784, 1047].forEach((f, i) => later(i * 70, () => tone(f, 0.16, 0.06, 'triangle'))); },
  burnt() { tone(220, 0.4, 0.07, 'sawtooth', -120); noise(0.4, 0.06, 700); },
  // The register: a bright bell and coins as the drawer opens; a heavy clunk as it closes.
  open() { tone(2637, 0.9, 0.09); tone(3520, 0.7, 0.04); later(70, () => tone(2637, 0.7, 0.05)); noise(0.06, 0.08, 1800); for (let i = 0; i < 6; i++) later(120 + i * 55, () => tone(3000 + Math.random() * 1600, 0.06, 0.025, 'square')); },
  coin() { tone(1900 + Math.random() * 500, 0.07, 0.03, 'square'); },
  key() { tone(1200 + Math.random() * 200, 0.03, 0.035, 'square'); noise(0.02, 0.04, 3000); },
  bill() { noise(0.07, 0.05, 4200); tone(600, 0.04, 0.015, 'triangle', 200); },
  clunk() { noise(0.09, 0.18, 380); tone(95, 0.16, 0.14, 'square', -40); later(60, () => noise(0.05, 0.08, 900)); },
  build() { [392, 523, 659, 784].forEach((f, i) => later(i * 80, () => tone(f, 0.2, 0.07, 'triangle'))); noise(0.2, 0.05, 1200); },
  star() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => later(i * 110, () => { tone(f, 0.4, 0.08, 'triangle'); tone(f / 2, 0.35, 0.04); })); },
  happy() { tone(880, 0.1, 0.05, 'sine', 300); later(110, () => tone(1175, 0.15, 0.05, 'sine', 200)); },
  step() { noise(0.03, 0.02, 700); },
  // Slapstick: the wheel's sounds.
  spin() { for (let i = 0; i < 10; i++) later(i * 60, () => tone(900 - i * 40, 0.04, 0.03, 'square')); },
  slap() { noise(0.05, 0.25, 3200); tone(300, 0.08, 0.06, 'triangle', -200); },
  boing() { tone(180, 0.45, 0.09, 'sine', 500); },
  crash() { noise(0.35, 0.16, 900); later(120, () => noise(0.2, 0.1, 2400)); tone(90, 0.2, 0.1, 'square', -30); },
  punch() { noise(0.06, 0.22, 700); tone(120, 0.08, 0.12, 'square', -60); },
  splat() { noise(0.18, 0.2, 500); tone(200, 0.2, 0.07, 'sine', -150); },
  jingle() { for (let i = 0; i < 8; i++) later(i * 70, () => tone(1800 + Math.random() * 900, 0.06, 0.03, 'square')); },
};
const buzz = ms => { if (save.sound && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };

// ---------- lab recording
const rec = lab('kitchen', { lang: W.lang, notice: 'b' });
// "More games" to the all-games page, on the menu and the day's end (kit/home.js): a player who came straight here finds the other games.
for (const card of ['#menu .card', '#dayEnd .card']) {
  hubLink(card, { lang: W.lang });
  siteMark(card, { lang: W.lang });
}
const opts = settings('kitchen', { look: { values: LOOK_ORDER, def: 'diner', key: LOOK_KEY }, people: { values: ['on', 'off'], def: 'on', key: PEOPLE_KEY }, pace: { values: ['calm', 'lively', 'wild'], def: 'lively', key: PACE_KEY }, lag: { values: ['heavy', 'light'], def: 'heavy', key: LAG_KEY }, juggle: { values: ['one', 'juggle'], def: 'one', key: JUGGLE_KEY }, strict: { values: ['on', 'off'], def: 'on', key: STRICT_KEY }, extra: { values: ['live', 'card'], def: 'live', key: EXTRA_KEY }, rival: { values: ['on', 'off'], def: 'on', key: 'kitchen-rival-on' } }, { rec });
// How fast things fall. Calm is the speed before 2026-11-28. Lively grows with the story on an ordinary day and is half as fast again in a Rush.
// Difficulty: one gradient (sim.js gradeOf). Rank and days move along it; the Pace setting and a Rush multiply rates.
// The pace is fixed when a day or a Rush begins (paceId): changing it in the pause card applies from the next one.
const mitts = band => (rush?.G.mitts ? sim.widen(band, sh.RELIEF.mitts) : band);   // oven mitts: wider fry and dial windows in a Rush
let paceId = null, rushMul = null;   // rushMul: this Rush's multipliers, fixed when the shift starts
const paceNow = () => paceId ?? opts.get('pace'), pace = () => sim.paceOf(paceNow()), paceIn = () => (rush && rushMul) || pace().day, gradeNow = (extra = 0) => sim.gradeOf(save, paceNow(), extra + (g?.critic && !rush ? sim.CRITIC.hard : 0));   // a famous chef's visit is harder
reserveRecordingNotice($('menu'), rec.notice($('menu').firstElementChild));
rec.toggle($('paused').firstElementChild);
rec.toggle($('menuSetIn'));   // the switch the notice names is also one tap away on the menu, behind the cog

// ---------- run state
let screen = 'menu', paused = false, before = 'play', clock = 0, last = performance.now();
let art = null, ready = null;
// Play waits for the models, so nothing starts in a half-built kitchen.
$('play').disabled = true; $('play').classList.add('loading');
// While it waits, the button says so and fills as the models arrive (never going back when more are queued).
let loadShown = 0, pickRung = null;   // pickRung: a shift picked from the numbers under the Rush button, played when Rush is pressed
const loadLabel = () => t('loadingN', { n: loadShown });
(function loadTick() {
  if (!$('play').classList.contains('loading')) return;
  const n = loading.total ? Math.min(99, Math.round(100 * loading.done / loading.total)) : 0;
  if (n > loadShown) { loadShown = n; $('play').style.setProperty('--load', n + '%'); $('play').textContent = loadLabel(); }
  requestAnimationFrame(loadTick);
})();
// If models stall, say what is still loading and offer a retry.
let loadBroke = false;
function loadFail(text, kind) { $('loadFailText').textContent = text; $('loadFail').hidden = false; if (loadFail.kind !== kind) { loadFail.kind = kind; rec.event('loadFail', { kind, done: loading.done, total: loading.total }); } }
$('loadRetry').addEventListener('click', () => location.reload());
{ let seen = -1, since = performance.now();   /* no new piece for 12 s while Play still waits: say so; it clears itself if loading goes on */
  const watch = setInterval(() => {
    if (!$('play').classList.contains('loading')) { clearInterval(watch); if (!loadBroke) $('loadFail').hidden = true; return; }
    if (loadBroke) return;
    if (loading.done !== seen) { seen = loading.done; since = performance.now(); if (loadFail.kind === 'slow') $('loadFail').hidden = true; return; }
    if (performance.now() - since > 12000) loadFail(t('loadSlow', { done: loading.done, total: loading.total }), 'slow');
  }, 1000); }
let day = null;        // { plan, i, served, earned, tips, stars[], seed }
let g = null;          // the guest being served: { recipe, model, phase, catch, q[], wait, ... }
let goldenNext = false, skipCatch = false, peopleIn = false, phase = 'idle', trayX = 0, trayTarget = 0, finger = null, keys = new Set(), touched = false, downs = new Set(), overlays = [];
const meshes = new Map();  // falling item n -> mesh

// The Chop button, for touch screens.
const coarse = matchMedia('(pointer: coarse)').matches;
let chopShown = false;
function chopBtn(on) { on = on && (coarse || touchSeen); if (on !== chopShown) { chopShown = on; $('chopBtn').style.display = on ? 'flex' : 'none'; } }
let touchSeen = false, visits = 0;   // visits: counts screen changes, so a start that waited for loading can tell the menu was left
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchSeen = true; }, true);

const show = screens(['menu', 'paused', 'extra', 'dayEnd', 'shop'], name => {
  screen = name === 'dayEnd' ? 'dayend' : name; visits++;
  if (name !== 'play') requestAnimationFrame(() => { const el = document.getElementById(name), b = el && (name === 'paused' ? $('resume') : [...el.querySelectorAll('button.main')].find(x => x.offsetParent && !x.disabled)); if (b && screen === (name === 'dayEnd' ? 'dayend' : name) && !el.contains(document.activeElement)) b.focus({ preventScroll: true }); });
  const playing = name === 'play' || name === 'extra';
  if (name !== 'play') { $('swap').style.display = 'none'; swapWas = ''; }   // only stepRush draws it, and it does not run off the play screen
  $('pause').style.display = name === 'play' ? 'grid' : 'none';
  $('hud').style.display = playing || name === 'paused' ? 'flex' : 'none';
  for (const id of ['ticket', 'gauge', 'coach', 'banner', 'finger', 'mission']) if (!playing && name !== 'paused') $(id).style.display = 'none';
  if (playing && g && ['catch', 'chop', 'fry', 'micro', 'blend', 'ring', 'close', 'serve', 'plate'].includes(phase)) $('ticket').style.display = 'block';
  // Off play, nothing of a station stays out: no Chop button; and off the pause card the knife, flames and pan go back.
  if (name !== 'play') chopBtn(false);
  { const on = !!rush && (playing || name === 'paused'); $('rail').style.display = on ? 'flex' : 'none'; $('rail').style.visibility = playing ? '' : 'hidden'; $('rushHud').style.display = on ? 'flex' : 'none'; $('rank').style.display = on ? 'none' : ''; $('coins').style.display = on ? 'none' : ''; document.body.classList.toggle('rush', on); $('rushMission').style.visibility = playing ? '' : 'hidden'; }
  if (art && !playing && name !== 'paused') { art.knife.rest(); if (flames) flames.visible = false; art.pan.rotation.x = 0; art.panGlow.material.opacity = 0; art.microLight.intensity = 0; art.microGlass.material.opacity = 0; }
  if (name === 'menu') menu();
  if (name === 'play') { missionChip(); renderLine(); }   // the waiting line is hidden off play; back on play it shows again
  // A story card waits under the pause and extra cards; leaving for the menu drops it.
  $('story').style.visibility = name === 'play' ? '' : 'hidden';
  if (name === 'menu' || name === 'dayEnd' || name === 'shop') $('story').style.display = 'none';
  if (name === 'shop') { shopOrder = shopOpen = null; shop(); $('builds').scrollTop = 0; }
  rivalChip();   /* the lunch-race score shows only in play */
  labels(); hud();
});
function labels() {
  langLabel($('lang'), W.lang());
  for (const id of ['sound1', 'sound2']) { $(id).textContent = t(save.sound ? 'soundOn' : 'soundOff'); $(id).setAttribute('aria-pressed', String(save.sound)); }
  for (const id of ['music1', 'music2']) { $(id).textContent = t(musicOn ? 'musicOn' : 'musicOff'); $(id).setAttribute('aria-pressed', String(musicOn)); }
  for (const id of ['look1', 'look2']) $(id).textContent = t('look', { name: t('looks_' + lookId) });
  { const next = LOOK_ORDER.filter(id => save.tier < (LOOK_NEED[id] ?? 0)).sort((a, b) => LOOK_NEED[a] - LOOK_NEED[b])[0]; $('lookNext').textContent = next ? t('lookNext', { name: t('looks_' + next), rank: rankName(LOOK_NEED[next]) }) : t('lookAll'); $('cog').setAttribute('aria-label', t('settings')); $('menuCoins').setAttribute('aria-label', t('coinsN', { n: save.coins })); }
  $('people2').textContent = t(peopleOn() ? 'peopleOn' : 'peopleOff');
  $('pace2').textContent = t('pace_' + opts.get('pace'));
  $('lag2').textContent = t('lag_' + opts.get('lag'));
  for (const id of ['strict1', 'strict2']) $(id).textContent = t('strict_' + opts.get('strict'));
  for (const id of ['extra1', 'extra2']) $(id).textContent = t('extra_' + opts.get('extra'));
  $('rival1').textContent = t('rival_' + opts.get('rival'));
  for (const id of ['juggle1', 'juggle2']) $(id).textContent = t('juggle_' + opts.get('juggle'));
  for (const id of ['juggleNote1', 'juggleNote2']) $(id).textContent = t('juggleNote_' + opts.get('juggle'));
  $('chopBtnText').textContent = t('chop'); $('wheelBtnText').textContent = t('wheelBtn');
}
const rankName = tier => t('rank_' + TIERS[tier].name);
// Five stars, then a moon for each rank above the clouds.
const starText = tier => '★'.repeat(Math.min(5, tier)) + '☆'.repeat(Math.max(0, 5 - tier)) + '☾'.repeat(Math.max(0, tier - 5));
let pendingCoins = 0;   // already in the save, still on their way to the HUD
function hud() {
  $('coinText').textContent = save.coins - pendingCoins;
  $('rankStars').textContent = starText(save.tier);
  $('dayText').textContent = t('day', { n: save.day });
}
function menu() {
  $('play').textContent = $('play').classList.contains('loading') ? loadLabel() : save.tutorial ? t('cont', { n: save.day }) : t('play');
  $('toShop').style.display = save.tutorial ? '' : 'none';
  $('rush').style.display = $('laneRush').style.display = save.tutorial ? '' : 'none';
  $('deskTop').style.display = save.tutorial ? 'none' : '';   // a first-time desktop player sees the keys before playing; later they live in the settings
  nightMenu();
  $('menuLine').textContent = save.tutorial ? t('menuLine', { coins: save.coins, rank: rankName(save.tier) }) : '';
  $('menuCoins').style.visibility = save.tutorial ? '' : 'hidden'; $('menuBal').textContent = save.coins; $('lockLine').textContent = ''; labels();
  art?.view('menu');
}

// ---------- the 3D view
const canvas = $('c');
const graphics = openGraphics(canvas, createRenderer, {
  words: W, pause, verify: () => art?.frame(0),
  retext: () => { W.apply(); labels(); menu(); rec.retext?.(); },
});
const lookAtLoad = lookId;
if (graphics.renderer) ready = createView(canvas, lookId, graphics.renderer).then(v => {
  art = v; if (calm) art.shake = () => {}; if (lookId !== lookAtLoad) art.setLook(lookId); KNIFE.y = boardTop() - 0.01;   // the blade's rest follows the board's real top   // the style changed while the view loaded
  art.setRestaurant(save); art.view('menu', true); art.knife.setSkin(tools.use); earnTrays(); art.tray.setSkin(trays.use);   // earnTrays: stamps from before trays existed count at once
  // A guest at the counter on the menu: the restaurant is open.
  art.peopleReady.then(() => { peopleIn = true; $('play').disabled = false; $('play').classList.remove('loading'); $('play').style.removeProperty('--load'); $('play').textContent = save.tutorial ? t('cont', { n: save.day }) : t('play'); if (screen === 'menu' && (!document.activeElement || document.activeElement === document.body)) $('play').focus({ preventScroll: true }); });
  art.peopleReady.then(async () => { if (screen === 'menu' && !g) { const m = await art.guest(2); if (m) { m.g.position.set(1.6, 0, 1.7); m.play('idle'); m.face = 0.3; menuGuest = m; } } });
  return storyData.then(() => v);
}).catch(e => { console.error(e); loadBroke = true; loadFail(t('loadBroke', { why: String(e?.message ?? e).slice(0, 80) }), 'error'); });
else $('play').classList.remove('loading');
let menuGuest = null;

// ---------- a day
function beginDay() {
  if (graphics.blocked()) return;
  pickRung = null;   // a picked shift lasts for one visit to the menu
  paceId = opts.get('pace'); rush = null; clearRush(); $('nextDay').textContent = t('nextDay'); endMain(false);
  art.register.reset?.();
  if (menuGuest) { menuGuest.gone = true; menuGuest = null; }
  for (const m of art.guests) m.gone = true;
  const seed = query.has('seed') ? Number(query.get('seed')) >>> 0 : (Date.now() ^ save.day * 7919) >>> 0;
  let plan = save.tutorial ? sim.dayPlan(save, seed) : sim.TUTORIAL_DAY.slice();
  if (save.tutorial && Object.hasOwn(RECIPES, query.get('recipe') ?? '')) plan = plan.map(p => ({ ...p, recipe: query.get('recipe') })); // for checks and the owner's tries
  if (save.tutorial && storyBook) {
    story.disarm(save); if (story.reopen(save, storyBook.beats).length) store();
    const menuNow = sim.menuFor(save), cards = story.due(save, storyBook.beats).cards;   // the missions today's cards open are served today too
    story.pickSpecial(save, storyBook.specials, menuNow, seed);
    plan = story.forceDishes(plan, story.wantedDishes(save, cards), menuNow);
    if (save.tier >= sim.MOOD_FROM) plan = sim.forceMoods(plan, story.wantedMoods(save, cards));
  }
  if (save.tutorial) plan = sim.rareGuests(plan, seed, save.tier);   // a famous chef (4% a guest) or a robber (3% a guest, from the Diner); never on the first day
  if (criticNext && save.tutorial) { criticNext = false; const k = plan.findIndex((p, i) => i > 0 && !p.mood); if (k > 0) plan[k].critic = 1; }
  let robAt = plan.findIndex(p => p.robber); if (robberNext && save.tutorial) { robberNext = false; robAt = 1; }
  const rivalOn = save.tutorial && sim.lineOn(save) && opts.get('rival') === 'on' && rv.isRivalDay(save);   /* its own seed stream: marking guests moves no other draw */
  day = { rival: rivalOn ? { torn: rv.markTorn(plan.map(p => ({ critic: p.critic, robber: p.robber })), seed), mine: 0, theirs: 0, bonus: 0, cur: null } : null,   /* by place in the day, so a guest the story swaps in later keeps the flag */ coins0: save.coins, plan, i: -1, served: 0, earned: 0, tips: 0, stars: [], seed, t0: clock, extras: 0, robbed: 0, rebels: [], robAt: robAt > 0 ? robAt : null, stolen: 0, criticTook: 0, line: sim.lineOn(save) ? [] : null, next: 0, arriveT: 0.3, lost: 0, pickT: 0 };
  // Staff come in for the shift. A guest who owes a shift may rebel at some point today.
  const rr = sim.rng(seed ^ 0xbad);
  staff.forEach(m => { m.model = null; if (m.kind === 'owed' && rr() < sim.REBEL_CHANCE) day.rebels.push({ at: 1 + Math.floor(rr() * Math.max(1, plan.length - 1)), who: m }); });
  staffIn();
  song?.start(seed);
  rec.start({ ...tamperMark(), day: save.day, tier: save.tier, grade: +gradeNow().toFixed(2), tutorial: !save.tutorial, pace: opts.get('pace'), lag: opts.get('lag'), strict: opts.get('strict'), extra: opts.get('extra'), look: lookId, tool: tools.use, trayskin: trays.use, sound: save.sound, music: musicOn });
  paused = false; snd.release(); show('play'); hud();
  if (storyBook) { const d = story.due(save, storyBook.beats); storyQueue = d.cards.slice(); storyToasts = d.toasts.slice(); for (const b of d.toasts) story.see(save, b); store(); }
  nextStory(); missionChip();
  if (day.rival && day.rival.torn.length < rv.TORN) day.rival = null;   /* a day of famous chefs and robbers has too few guests to flag: no race, nothing counted */
  if (day.rival) { banner(t('rivalDay'), t('rivalDaySub')); rivalChip(); }
  nextGuest();
}
async function nextGuest() {
  if (day.rival?.cur) rivalPoint(false);   /* a flagged guest who left without a plate (robbed, hired, sent off) */
  day.i++;
  clearCatch(); g = null;
  if (!day.line && day.i >= day.plan.length) return endDay();
  const reb = day.rebels.find(x => x.at === day.i && staff.includes(x.who));
  if (reb) { day.rebels = day.rebels.filter(x => x !== reb); day.i--; return rebel(reb.who); }
  if (day.robAt != null && day.i >= day.robAt) { day.robAt = null; day.i--; return robbery(); }
  if (day.line) return pickPhase();
  startGuest(day.plan[day.i], null);
}
// The guest at the counter. With the line, `model` is the guest already waiting in the room.
async function startGuest(p, model) {
  const r = RECIPES[p.recipe];
  g = { critic: p.critic ? sim.CRITIC.names[(p.critic - 1) % sim.CRITIC.names.length] : null, mood: p.critic ? null : p.mood ?? null, look: p.look, recipe: p.recipe, q: [], steps: r.steps.slice(), step: -1, wait: 0, extras: 0, restarts: 0, paid: 0, model: null, tut: !save.tutorial ? day.i : -1 };
  // A golden recipe: rare, more ingredients, a harder catch, and triple pay if every step is clean.
  g.golden = !g.critic && (goldenNext || (save.tutorial && save.tier >= 1 && day.i > 0 && sim.rng(day.seed * 7 + day.i * 131)() < sim.TUNE.golden));   // a famous chef's dish is never also golden
  if (!g.critic) goldenNext = false;
  g.need = g.golden ? Object.fromEntries(Object.entries(r.need).map(([k, n]) => [k, n + Math.max(1, Math.round(n * 0.6))])) : { ...r.need };
  const me = g;
  phase = 'enter'; art.view('serve');
  $('ticket').style.display = 'none';
  const m = model ?? await art.guest(p.look);
  if (me !== g) { if (m) m.gone = true; return; }
  m?.bubble.hide();
  g.model = m;
  const arrive = () => { if (me !== g) return; m && (m.face = -Math.PI * 0.6); order(); };
  if (m) art.walkTo(m, 3.25, 0.95, arrive); else arrive();
}
function order() {
  phase = 'order';
  const r = RECIPES[g.recipe];
  g.model?.bubble.show(art.thumb(dishModel(g.recipe)));
  ticket();
  $('ticket').style.display = 'block'; $('ticket').classList.remove('pop'); void $('ticket').offsetWidth; $('ticket').classList.add('pop');
  SFX.happy();
  if (g.tut === 0) coach(t('t1'));
  if (g.critic) { banner(t('criticIn'), t('criticSub', { name: g.critic })); coach(t('criticRules'), 5); heartOn(true); rec.event('critic', { step: 'in', recipe: g.recipe }); }
  if (g.mood) { g.model?.bubble.show(null, g.mood); coach(t('mood_' + g.mood), 3); later(1100, () => { if (g?.model && phase === 'order') g.model.bubble.show(art.thumb(dishModel(g.recipe))); }); }
  g.wheelOffer = !g.critic && (wheelOn() || (wheelSoon() ? 'locked' : false)); wheelBtn(g.wheelOffer);   // wheelOffer: still on offer for this order (a pause hides the button, resume shows it again)
  wait(g.tut === 0 ? 2.2 : g.critic ? 3.6 : g.mood ? 3.2 : wheelOn() ? 1.6 : 1.1, () => { if (phase !== 'order') return; wheelBtn(false); g.wheelOffer = false; if (storyOpen()) pendingCatch = g; else startCatch(); });
}
function dishModel(id) { const r = RECIPES[id]; if (r.dish) return r.dish; if (r.bowl) return 'bowl'; const first = Object.keys(r.need)[0]; return ING[first]?.chop ?? ING[first]?.model ?? 'carrot'; }
const itemModel = id => (ING[id] ?? JUNK[id]).model;

// ---------- the catch
function startCatch() {
  phase = 'catch'; art.view('catch');
  const tutorial = g.tut === 0 ? 'first' : g.tut >= 1 ? true : false;
  g.catch = sim.newCatch({ need: g.need, hard: sim.hardness(save) + (g.golden ? 2.5 : 0) + (g.critic ? sim.CRITIC.hard : 0), trayLevel: save.built.tray, twist: sim.twistFor(save.tier), seed: day.seed + day.i * 101 + g.restarts * 7, tutorial, speed: pace().day.catch, ease: pace().x });
  g.catch.live = opts.get('extra') === 'live' && !g.critic;   // a famous chef keeps the card and its one Catch again
  g.catchT0 = clock;
  banner(g.critic ? t('criticIn') : g.golden ? t('golden') : t('catch'), g.critic ? t('criticRules') : g.golden ? t('goldenSub') : '');
  if (g.tut === 0) coach(t('t2'), 4); else if (g.tut === 1) coach(t(g.catch.live ? 't6live' : 't6'), 6); else coach(null);
  ticket();
}
function clearCatch() {
  liveBar(false);
  for (const m of meshes.values()) art?.world.remove(m);
  meshes.clear();
  art?.tray.load.clear();
}
function stepCatch(dt) {
  const c = g.catch;
  // Small steps so a slow frame cannot drop an item through the tray.
  const ev = []; for (let left = dt; left > 1e-6; left -= 0.034) ev.push(...sim.stepCatch(c, trayX / LANE.s, Math.min(0.034, left)));
  if (skipCatch && !c.done && !c.extra) { skipCatch = false; c.got = { ...c.need }; c.done = true; ev.push({ type: 'done' }); }
  for (const e of ev) {
    if (e.type === 'caught') {
      const m = meshes.get(e.it.n); meshes.delete(e.it.n);
      if (m) landOnTray(m, e.it);
      const k = Object.values(c.got).reduce((a, b) => a + b, 0);
      SFX.catch(k); buzz(12); art.tray.bump();
      art.burst(new art.THREE.Vector3(trayX, LANE.y0 + 0.05, LANE.z), { n: 8, color: juice(e.it.id), speed: 1.2, up: 1.4, size: 0.03, life: 0.5 });
      floater(worldPx(trayX, LANE.y0 + 0.3), '+1');
      if (musicOn) song?.ember();
      ticket(e.it.id);
    } else if (e.type === 'extra') {
      const m = meshes.get(e.it.n); meshes.delete(e.it.n);
      if (m) landOnTray(m, e.it);
      g.extras++; day.extras++; SFX.wrong(); buzz([40, 60, 40]); art.shake(1); art.tray.bump();
      $('ticket').classList.remove('shake'); void $('ticket').offsetWidth; $('ticket').classList.add('shake');
      floater(worldPx(trayX, LANE.y0 + 0.35), '✗', 'bad');
      song?.hit();
      wait(0.5, () => { if (g?.catch === c && c.extra) extraCard(); });   // on the game clock: a pause must not swallow it
    } else if (e.type === 'stuck') {
      const m = meshes.get(e.it.n); meshes.delete(e.it.n);
      if (m) { landOnTray(m, e.it); m.userData.stuck = true; }
      g.extras++; day.extras++; SFX.wrong(); buzz([40, 60, 40]); art.shake(1); art.tray.bump();
      $('ticket').classList.remove('shake'); void $('ticket').offsetWidth; $('ticket').classList.add('shake');
      floater(worldPx(trayX, LANE.y0 + 0.35), '✗', 'bad'); song?.hit();
      liveBar(true, e.it.id);
    } else if (e.type === 'shaken') {
      dropStuck(); liveBar(false); SFX.whoosh(); floater(worldPx(trayX, LANE.y0 + 0.35), t('shaken'));
      rec.event('extra', { how: 'shake', id: e.it.id });
    } else if (e.type === 'tipped') {
      // A second wrong one while the first is still on the tray: everything slides off and the order starts over.
      g.restarts++; g.extras++; day.extras++; rec.event('extra', { how: 'tipped', id: e.it.id });
      for (const m of [...art.tray.load.children]) { art.tray.load.remove(m); flyAway(m, trayX + (Math.random() - 0.5) * 0.5, true); }
      { const m = meshes.get(e.it.n); if (m) { meshes.delete(e.it.n); flyAway(m, trayX, true); } }
      clearCatch(); SFX.wrong(); buzz([60, 40, 60, 40, 90]); art.shake(1.4); ticket(); banner(t('tipped'), t('tippedSub'));
    } else if (e.type === 'missed') {
      const m = meshes.get(e.it.n); meshes.delete(e.it.n); if (m) art.world.remove(m);
      if (!sim.isJunk(e.it.id) && g.need[e.it.id]) { SFX.miss(); song?.miss(); }
    } else if (e.type === 'done') catchDone();
  }
  // Falling items: make the new ones, move them all.
  if (!c.done) for (const it of c.items) {
    let m = meshes.get(it.n);
    if (!m) { m = art.item(itemModel(it.id), 0.27); m.userData.spin = (it.spin % 1) * 1.4 - 0.7; art.world.add(m); meshes.set(it.n, m); }
    m.position.set(it.x * LANE.s, LANE.y0 + it.y * LANE.h - 0.12, LANE.z);
    m.rotation.z += m.userData.spin * dt; m.rotation.y += dt * 0.5;
  }
}
function catchDone() {
  g.wait = clock - g.catchT0;
  g.q.push(g.extras ? 0.85 : 1);
  tally({ type: 'catch', clean: g.extras === 0 && g.restarts === 0 });
  rec.event('catch', { recipe: g.recipe, t: +g.wait.toFixed(1), extras: g.extras, restarts: g.restarts, paid: g.paid });
  // Whatever is still falling puffs away.
  for (const m of meshes.values()) { art.burst(m.position, { n: 6, color: '#ffffff', speed: 0.8, up: 0.6, size: 0.04, life: 0.4, gravity: 0 }); art.world.remove(m); }
  meshes.clear(); liveBar(false);
  SFX.good(); banner(t(g.extras ? 'good' : 'perfect'));
  coach(null);
  wait(0.9, nextStep);
  phase = 'caught';
}
// ---------- live extras: the wrong thing sticks to the tray, and the two old answers stay one tap away while food keeps falling
const LIVE_SEEN = 'kitchen-liveseen';   // how many times this browser has been told how to shake one off
function liveBar(on, id = null) {
  const bar = $('liveBar'); if (!bar) return;
  if (!on) { if (bar.style.display !== 'none') { bar.style.display = 'none'; if (coach.key === 'liveTip' && clock - liveBar.t0 < 1) { try { localStorage.setItem(LIVE_SEEN, String(Math.max(0, (Number(localStorage.getItem(LIVE_SEEN)) || 0) - 1))); } catch {} }   /* a line that was up for under a second was not read: it does not count as told */ coachIf('liveTip'); } return; }
  const cost = sim.payCost(save), can = save.coins >= cost;
  $('liveToss').innerHTML = `<b>🗑️</b><span><em>${t('liveToss')}</em> <i class="coin"></i>${cost}</span>`; $('liveToss').disabled = !can; $('liveToss').setAttribute('aria-label', t(can ? 'pay' : 'payPoor', { n: cost }));
  $('liveTip').innerHTML = `<b>↺</b><span><em>${t('liveOver')}</em></span>`; $('liveTip').setAttribute('aria-label', t('liveOver'));
  bar.style.display = 'flex';
  let n = 0; try { n = Number(localStorage.getItem(LIVE_SEEN)) || 0; } catch {}
  if (n < 3) { try { localStorage.setItem(LIVE_SEEN, String(n + 1)); } catch {} coach(t('liveTip')); coach.key = 'liveTip'; liveBar.t0 = clock; }
}
// The bin stands at the edge a stuck thing is carried to. It shows for the whole of a live catch, so the way out is
// on screen before it is needed, and it calls for attention while something is stuck.
function stepBin(live) {
  { const bar = $('liveBar'), vis = screen === 'play' && !paused ? '' : 'hidden'; if (bar.style.visibility !== vis) bar.style.visibility = vis; }   /* never above the pause card */
  const bin = $('bin'), c = g?.catch, on = live && phase === 'catch' && !!c?.live;
  if (!on) { if (bin.style.display !== 'none') bin.style.display = 'none'; return; }
  const p = worldPx(sim.BIN_SIDE * (trayEdge() + c.half * LANE.s * 0.55), LANE.y0 + 0.02);
  bin.style.display = 'block'; bin.style.left = Math.max(22, Math.min(innerWidth - 22, p.x)) + 'px'; bin.style.top = p.y + 'px';
  bin.classList.toggle('hot', !!c.stuck); bin.style.setProperty('--fill', c.stuck ? Math.min(1, (c.shake ?? 0) / sim.SHAKE).toFixed(2) : '0');
}
function coachIf(key) { if (coach.key === key) { coach.key = null; coach(null); } }
function dropStuck() { const bad = art.tray.load.children.find(m => m.userData.stuck); if (bad) { art.tray.load.remove(bad); flyAway(bad, trayX); } }
function liveToss() {
  const c = g?.catch; if (phase !== 'catch' || paused || !c?.stuck) return;
  const cost = sim.payCost(save); if (save.coins < cost) { SFX.wrong(); return; }
  const id = c.stuck.id; save.coins -= cost; g.paid += cost; day.paid = (day.paid ?? 0) + cost; store(); hud(); SFX.coin();
  dropStuck(); liveBar(false); rec.event('extra', { how: 'pay', id, cost });
  floater(worldPx(trayX, LANE.y0 + 0.35), '-' + cost, 'bad');
  if (sim.tossStuck(c)) catchDone();
}
function liveOver() {
  const c = g?.catch; if (phase !== 'catch' || paused || !c?.stuck) return;
  SFX.tap(); g.restarts++; rec.event('extra', { how: 'over', id: c.stuck.id });
  sim.restartCatch(c); clearCatch(); ticket(); banner(t('catch'));
}
function landOnTray(m, it) {
  art.world.remove(m);
  const n = art.tray.load.children.length;
  m.position.set(Math.max(-0.4, Math.min(0.4, (it.dx ?? 0) * 0.6 + ((n % 5) - 2) * 0.06)), 0.04 + Math.floor(n / 5) * 0.12, ((n % 2) - 0.5) * 0.1);
  m.rotation.set(0, Math.random() * 6, 0); m.scale.multiplyScalar(0.85);
  m.userData.drop = 0.25;
  art.tray.load.add(m);
}
function juice(id) { return { tomato: '#ff4b3a', strawberry: '#ff3b5c', apple: '#ffd9a0', carrot: '#ff9a2e', lemon: '#ffe14a', banana: '#fff09a', cabbage: '#9be37a', avocado: '#9bd35a', pear: '#e9f59a', egg: '#fff3c4', onion: '#f5e6ff', cheese: '#ffd34a' }[id] ?? '#ffe0a8'; }

// The extra card: catch again from an empty tray, or pay to toss the extra and keep going.
function extraCard() {
  const c = g.catch, id = c.extra.id, cost = sim.payCost(save);
  $('extraPic').innerHTML = `<img alt="" src="${art.thumb(itemModel(id))}">`;
  $('extraLine').textContent = t('extraLine', { what: one(id) });
  const can = save.coins >= cost;
  $('payOn').innerHTML = `<i class="coin"></i> ${t(can ? 'pay' : 'payPoor', { n: cost })}`;
  $('payOn').disabled = !can;
  $('extraNote').textContent = g.critic ? t(g.restarts >= sim.CRITIC.restarts ? 'criticNoMore' : 'criticOneMore') : t('extraNote');
  $('restart').textContent = g.critic && g.restarts >= sim.CRITIC.restarts ? t('criticGiveUp') : t('restartCatch');
  show('extra');
}
$('restart').addEventListener('click', () => {
  if (!g?.catch) return;
  if (g.critic && g.restarts >= sim.CRITIC.restarts) { show('play'); clearCatch(); return criticFail(); }   // one Catch again for a famous chef
  SFX.tap(); g.restarts++; rec.event('extra', { how: 'cardOver', id: g.catch.extra?.id });
  sim.restartCatch(g.catch); clearCatch(); ticket();
  show('play'); banner(t('catch'));
});
$('payOn').addEventListener('click', () => {
  const c = g?.catch; if (!c?.extra) return;
  const cost = sim.payCost(save); if (save.coins < cost) return;
  save.coins -= cost; g.paid += cost; day.paid = (day.paid ?? 0) + cost; store(); hud(); SFX.coin(); rec.event('extra', { how: 'cardPay', id: c.extra.id, cost });
  const bad = art.tray.load.children.at(-1);
  if (bad) { art.tray.load.remove(bad); const w = bad.getWorldPosition?.(new art.THREE.Vector3()); flyAway(bad, trayX); }
  sim.tossExtra(c);
  for (const [n, m] of meshes) if (!c.items.some(it => it.n === n)) { art.world.remove(m); meshes.delete(n); }
  show('play');
});
function flyAway(m, x, quiet = false) { m.position.set(x, LANE.y0 + 0.1, LANE.z); art.world.add(m); flying.push({ m, v: new art.THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 1.6), 2.6 + Math.random() * 1.2, 0.6), t: 0 }); if (!quiet) SFX.whoosh(); }
const flying = [];

// ---------- the ticket, bottom left
function ticket(bumped = null) {
  if (!g) return;
  const r = RECIPES[g.recipe], c = g.catch;
  $('ticket').classList.toggle('gold', !!g.golden);
  $('ticketHead').innerHTML = `${g.golden ? `<b class="goldTag">${t('golden')}</b>` : ''}${g.critic ? `<b class="goldTag">⭐ ${esc(g.critic)}</b>` : ''}<img alt="" src="${art.thumb(dishModel(g.recipe))}"><span>${t('r_' + g.recipe)}</span>`;
  $('ticketRows').innerHTML = Object.entries(g.need).map(([id, n]) => {
    const got = Math.min(n, c?.got[id] ?? 0);
    return `<div class="trow${got >= n ? ' done' : ''}${bumped === id ? ' bump' : ''}"><img alt="" src="${art.thumb(itemModel(id))}"><span class="n">${c ? `${got}/${n}` : n}</span><span>${many(id, n).replace(/^\d+ /, '')}</span></div>`;
  }).join('');
}

// ---------- cooking
function nextStep() {
  if (!g) return;
  g.step++;
  art.tray.load.clear();
  const s = g.steps[g.step];
  if (!s) return plate();
  ({ chop: startChop, fry: startFry, micro: startMicro, blend: startBlend })[s]();
}
// Chop: aim the knife over a piece and strike. Mouse: the knife follows the pointer, a click strikes. Touch: drag aims, a tap
// or the Chop button strikes. Keys: arrows aim, Space strikes. A piece takes 1-3 strikes by rank; from the Diner on it slides.
let cook = null;
function startChop() {
  phase = 'chop'; art.view('chop');
  const need = g.need, ids = Object.entries(need).flatMap(([id, n]) => Array(n).fill(id));
  const n = ids.length, span = Math.min(0.72, n * 0.17), rr = sim.rng((day.seed ^ 0x63686f70) + (g.rush ? g.rush.n : day.i) * 7919 + g.step * 131);   // its own stream: the same seed lays the same board
  const pieces = ids.map((id, i) => {
    const m = lie(art.item(itemModel(id), 0.24)); const x = n === 1 ? 0 : -span / 2 + span * i / (n - 1);
    m.position.set(x, TOP + 0.045, 0.12 + (i % 2 ? 0.07 : -0.05)); m.rotation.y = (rr() - 0.5) * 0.6; art.world.add(m); seat(m);
    const hw = Math.min(0.13, new art.THREE.Box3().setFromObject(m).getSize(new art.THREE.Vector3()).x / 2), s0 = m.scale.x;
    art.popIn(m, false);
    return { id, m, cuts: 0, x, z0: m.position.z, ph: rr() * 6.28, hw, s0 };
  });
  cook = { kind: 'chop', pieces, t0: clock, cuts: sim.chopCuts(save), slide: sim.chopSlide(save) * sim.knifeCalm(save.built.knife), reach: sim.knifeReach(save.built.knife, gradeNow()), slow: sim.knifeSlow(gradeNow()), bits: [], missRow: 0 };
  banner(t('chop'), t(coarse || touchSeen ? 't3' : 'chopSub'));
  aim = 0; art.knife.position.x = 0.45;
  if (g.rush && (rushSave.plays ?? 0) < 2) coach(t('t3'), 5);
  if (g.tut === 0) { coach(t('t3')); fingerTap(pieces[0].m.position.clone().add(new art.THREE.Vector3(0, 0.05, 0))); }
  gauge(null);
}
// A tall piece (a carrot, a leek) lies down on the board.
function lie(g) {
  const box = new art.THREE.Box3().setFromObject(g), d = box.getSize(new art.THREE.Vector3());
  if (d.y > Math.max(d.x, d.z) * 1.4) { const inner = g.children[0]; inner.rotation.z = Math.PI / 2; inner.position.y += d.x / 2; const b2 = new art.THREE.Box3().setFromObject(g); inner.position.y -= b2.min.y; const c = b2.getCenter(new art.THREE.Vector3()); inner.position.x -= c.x; }
  return g;
}
// The board's top, measured from the model. Food is seated on it by its own lowest point: a small model (a radish)
// whose origin is not at its base used to sit inside the board.
let boardTopY = null;
const boardTop = () => (boardTopY ??= new art.THREE.Box3().setFromObject(art.board).max.y);
const lowOf = m => { m.updateMatrixWorld(true); return new art.THREE.Box3().setFromObject(m, true).min.y; };   // precise: a spun bit's loose box sits too low
function seat(m) { m.position.y += boardTop() + 0.004 - lowOf(m); return m; }
// A bit that lands on the board rests on it, whatever angle its spin left it at (it is never lowered).
function settle(m) { const bb = new art.THREE.Box3().setFromObject(art.board), x = m.position.x, z = m.position.z; if (x < bb.min.x || x > bb.max.x || z < bb.min.z || z > bb.max.z) return; const d = boardTop() + 0.003 - lowOf(m); if (d > 0) m.position.y += d; }
const restY = m => m.position.y + boardTop() + 0.003 - lowOf(m);   // where a flying bit comes to rest (it spins, so a little clear)
function cutAt(p, x = p.m.position.x) {
  p.cuts++;
  SFX.chop(); SFX.toolCut(); buzz(15); art.shake(0.4);
  const pos = new art.THREE.Vector3(x, TOP + 0.08, p.m.position.z);
  art.burst(pos, { n: 12, color: juice(p.id), speed: 1.1, up: 1.3, size: 0.022, life: 0.55 });
  if (p.cuts < cook.cuts) {
    // A slice falls off on the knife's side, and the piece gets shorter.
    const side = x >= p.m.position.x ? 1 : -1, half = ING[p.id]?.chop;
    const sl = art.item(half ?? itemModel(p.id), half ? 0.1 : 0.08); if (!half) sl.scale.x *= 0.4;
    sl.position.set(x + side * 0.03, 0, p.m.position.z); const rest = restY(sl); sl.position.y = rest + 0.025; art.world.add(sl);
    cook.bits.push({ m: sl, v: new art.THREE.Vector3(side * 0.6, 0.9, (Math.random() - 0.5) * 0.3), y0: rest, t: 0 });
    p.m.scale.multiplyScalar(0.88); seat(p.m); return;
  }
  // Two halves fly apart and settle.
  art.world.remove(p.m); p.done = true;
  { const next = cook.pieces.find(q => !q.done); if (fingerAnim && next) fingerAnim.world = next.m.position.clone().add(new art.THREE.Vector3(0, 0.05, 0)); }
  const half = ING[p.id]?.chop;
  for (const s of [-1, 1]) {
    const h = art.item(half ?? itemModel(p.id), half ? 0.15 : 0.13);
    if (!half) h.scale.x *= 0.55;
    h.position.copy(p.m.position); h.rotation.y = s > 0 ? 0 : Math.PI;
    art.world.add(h); cook.bits.push({ m: h, v: new art.THREE.Vector3(s * 0.35, 1.1, (Math.random() - 0.5) * 0.4), y0: restY(h), t: 0 });
  }
  floater(worldPx(p.m.position.x, TOP + 0.25, p.m.position.z), cook.pieces.every(q => q.done) ? t('yum') : '✂');
  if (cook.pieces.every(q => q.done)) {
    const q = sim.chopQuality(clock - cook.t0, cook.pieces.length * cook.cuts, save.built.knife);
    finishStep('chop', q);
  }
}
let aim = 0, tapStart = null;
const KNIFE = { y: TOP + 0.035, up: 0.26, tilt: 0.45, hitW: 0.025, down: 0.07, back: 0.14 };
function aimAt(cx, cy) { const w = art.toY(cx, cy, boardTop() + 0.005); if (Number.isFinite(w.x)) aim = Math.max(-0.55, Math.min(0.55, w.x)); }
function strike() {
  if (phase !== 'chop' || !cook || cook.kind !== 'chop' || cook.over || cook.strike) return;
  cook.strike = { t: 0, x: aim }; SFX.swish();
}
// The knife each chop frame: it hangs over the aim, raised and tipped up; a strike drops it flat on the board, then lifts it.
function stepKnife(dt) {
  const k = art.knife, L = art.knifeLift; k.userData.glove.visible = true;
  k.rotation.set(0, 0, 0); L.rotation.set(0, 0, 0);
  let lift = 1; const s = cook?.kind === 'chop' ? cook.strike : null;
  if (s) {
    s.t += dt;
    const down = KNIFE.down * (cook.slow ?? 1), back = KNIFE.back * (cook.slow ?? 1);
    if (s.t < down) { const e = s.t / down; lift = 1 - e * e; }
    else { if (!s.hit) { s.hit = true; land(s.x); } const e = Math.min(1, (s.t - down) / back); lift = e * (2 - e); if (s.t >= down + back && cook) cook.strike = null; }
  }
  const x = s ? s.x : k.position.x + (aim - k.position.x) * (1 - Math.exp(-dt * 28));
  k.position.set(x, KNIFE.y + KNIFE.up * lift, 0.42); L.rotation.x = KNIFE.tilt * lift;
}
function land(x) {
  if (!cook || cook.kind !== 'chop' || cook.over) return;
  // The blade cuts what is under it: half the piece's width (it shrinks with each slice), plus a little.
  const hits = cook.pieces.filter(p => !p.done && Math.abs(p.m.position.x - x) < p.hw * p.m.scale.x / p.s0 + (cook.reach ?? KNIFE.hitW));
  if (!hits.length) { SFX.thunk(); art.shake(0.15); buzz(6); cook.misses = (cook.misses ?? 0) + 1; if (++cook.missRow === 2 && g.tut !== 0) coach(t(coarse || touchSeen ? 'chopMiss' : 'chopMissKey'), 4); return; }
  cook.missRow = 0;
  if (hits.length >= 2) combo(hits.length, art.toScreen(hits[0].m.position.clone().add(new art.THREE.Vector3(0, 0.1, 0))));
  for (const p of hits) { cutAt(p, x); if (cook?.over) break; }
}
function combo(n, s) { floater({ x: s.x, y: s.y - 40 }, t('combo', { n }), 'gold'); SFX.coin(); g.combo = Math.max(g.combo ?? 0, n); }
const reach = () => Math.max(34, Math.min(innerWidth, innerHeight) * 0.09);
function stepChop() {
  const at = clock - cook.t0;   // station time: the same strike at the same moment meets the same board
  for (const p of cook.pieces) if (!p.done) { p.m.position.x = p.x + Math.sin(at * (1.1 + cook.slide * 3.5) + p.ph) * cook.slide * 0.7; p.m.position.z = p.z0 + Math.cos(at * 1.1 + p.ph) * cook.slide * 0.15; }
}

// Fry: hold to heat, let go in the green. The food sits in the pan's bowl, flips twice, and browns golden, then brown, then black.
const FRY_MODEL = { egg: 'egg-cooked', sausage: 'hot-dog-raw', patty: 'meat-patty', steak: 'meat-raw', bacon: 'bacon-raw' };
const C = hex => new art.THREE.Color(hex);
let flames = null;
function startFry() {
  phase = 'fry'; art.view('fry');
  const items = cookItems(PAN.x, TOP + 0.07, PAN.z, art.panR * 2, 'fry');
  for (const m of items) m.traverse(o => { if (o.isMesh) o.material = [].concat(o.material).map(x => x.clone()).at(0); });
  cook = { kind: 'fry', items, d: 0, held: false, band: mitts(sim.fryBand(save.built.stove, gradeNow())), rate: sim.fryRate(gradeNow(), paceIn().cook), t: 0, tick: 0, flips: 0 };
  banner(t('fry'), t('frySub')); gauge('fry');
  if ((g.tut >= 0 && !save.tutorial) || (g.rush && (rushSave.plays ?? 0) < 2)) coach(t('frySub'), g.rush ? 5 : 0);
}
// What goes into a pan or a microwave. Food chopped earlier in this dish goes in cut: potatoes as fry sticks, others as halves.
function cookItems(x, y, z, span, where = 'micro') {
  const need = g.need, ids = Object.entries(need).flatMap(([id, n]) => Array(n).fill(id));
  const cut = g.steps.slice(0, g.step).includes('chop');
  return ids.map((id, i) => {
    let m;
    if (cut && id === 'potato') m = sticks();
    else if (cut) { const half = ING[id]?.chop; m = art.item(half ?? itemModel(id), half ? 0.13 : 0.11); if (!half) m.scale.x *= 0.6; }
    else m = art.item((where === 'fry' && FRY_MODEL[id]) || itemModel(id), 0.13);
    const a = i / ids.length * Math.PI * 2 + 0.4, r = ids.length > 1 ? Math.min(span * 0.3, 0.05 + ids.length * 0.025) : 0;
    m.position.set(x + Math.cos(a) * r, y, z + Math.sin(a) * r * 0.8); m.rotation.y = Math.random() * 6; m.userData.y0 = y; art.world.add(m); return m;
  });
}
function sticks() {
  const grp = new art.THREE.Group();
  for (let i = 0; i < 5; i++) {
    sticks.geo ??= new art.THREE.BoxGeometry(0.02, 0.02, 0.12); sticks.mat ??= new art.THREE.MeshStandardMaterial({ color: '#f6e3a1', roughness: 0.7 });   // shared: one shape for every fry, never freed
    const b = new art.THREE.Mesh(sticks.geo, sticks.mat);
    b.position.set((i - 2) * 0.024, 0.012 + (i % 2) * 0.012, (Math.random() - 0.5) * 0.03); b.rotation.y = (Math.random() - 0.5) * 0.5; b.castShadow = true; grp.add(b);
  }
  return grp;
}
// Gas flames around the pan's rim while the player holds.
function flameRing() {
  if (flames) return flames;
  flames = new art.THREE.Group();
  const mat = new art.THREE.MeshBasicMaterial({ color: '#ff6a10', transparent: true, opacity: 0.92, depthWrite: false });
  const blue = new art.THREE.MeshBasicMaterial({ color: '#2f7dff', transparent: true, opacity: 0.9, depthWrite: false });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, f = new art.THREE.Group();
    const o = new art.THREE.Mesh(new art.THREE.ConeGeometry(0.022, 0.09, 8), mat); o.position.y = 0.045; f.add(o);
    const b = new art.THREE.Mesh(new art.THREE.ConeGeometry(0.014, 0.04, 8), blue); b.position.y = 0.02; f.add(b);
    const rr = art.panR / 0.8 + 0.015; f.position.set(PAN.x + Math.cos(a) * rr, TOP + 0.005, PAN.z + Math.sin(a) * rr); f.userData.ph = Math.random() * 6; flames.add(f);
  }
  art.world.add(flames); return flames;
}
function stepFry(dt) {
  if (cook.over) return;
  if (cook.held) cook.d = Math.min(1, cook.d + cook.rate * dt);
  else if (cook.grace > 0 && (cook.grace -= dt) <= 0) { letGo(true); return; }   // lifted too early and did not press again in time
  cook.tick -= dt;
  art.panGlow.material.opacity = cook.held ? 0.55 * (0.8 + Math.random() * 0.2) : 0;
  const fl = flameRing(); fl.visible = cook.held;
  if (cook.held) for (const f of fl.children) f.scale.set(1, 0.7 + Math.abs(Math.sin(clock * 17 + f.userData.ph)) * 0.6, 1);
  const smoke = cook.d > 0.85;
  if (cook.tick <= 0) {
    cook.tick = cook.held ? 0.07 : 0.25; if (cook.held) SFX.sizzle();
    art.steam(new art.THREE.Vector3(PAN.x, TOP + 0.12, PAN.z), cook.held ? (smoke ? 4 : 2) : 1);
    if (cook.held && Math.random() < 0.5) art.burst(new art.THREE.Vector3(PAN.x, TOP + 0.1, PAN.z), { n: 2, color: smoke ? '#555' : '#fff3b0', speed: 0.8, up: 1.4, size: 0.012, life: 0.4 });
  }
  // The chef flips everything at a third and two thirds: a hop and a full turn in the air, with a pan jerk.
  if (cook.flips < 2 && cook.d >= (cook.flips + 1) / 3) { cook.flips++; SFX.whoosh(); for (const m of cook.items) m.userData.flip = { t: 0, r0: m.rotation.x, dir: Math.random() < 0.5 ? 1 : -1 }; cook.jerk = 0.2; }
  if (cook.jerk > 0) { cook.jerk = Math.max(0, cook.jerk - dt); art.pan.rotation.x = Math.sin(cook.jerk / 0.2 * Math.PI) * 0.12; } else art.pan.rotation.x = 0;
  // Browning: toward golden first, then brown, then black past the end.
  const d = cook.d, gold = Math.min(1, d / 0.45) * 0.45, brown = Math.max(0, Math.min(1, (d - 0.45) / 0.4)) * 0.55, black = Math.max(0, (d - 0.85) / 0.15) * 0.9;
  for (const m of cook.items) {
    const f = m.userData.flip;
    let y = m.userData.y0 + (cook.held ? Math.abs(Math.sin(clock * 20 + m.id)) * 0.012 : 0);
    if (f) { f.t = Math.min(1, f.t + dt * 2.6); y += Math.sin(f.t * Math.PI) * 0.22; m.rotation.x = f.r0 + f.dir * f.t * Math.PI * 2; if (f.t >= 1) { m.rotation.x = f.r0; m.userData.flip = null; } }
    m.position.y = y;
    m.traverse(o => { if (o.isMesh && o.material.color) { o.userData.c0 ??= o.material.color.clone(); o.material.color.copy(o.userData.c0).lerp(C('#e2a640'), gold).lerp(C('#7a3f14'), brown).lerp(C('#1c120b'), black); } });
  }
  gaugeSet(cook.d, cook.band);
  if (cook.d >= 1) letGo();
}
// Lifting before the green does not serve it raw at once: a short moment to press again and keep cooking (the owner, 2026-11-28).
const FRY_GRACE = 0.3;
function letGo(late = false) {
  if (rush?.away) { if (cook) cook.held = false; return; }   // a key or finger lifted after leaving the dish: nothing to judge until the cook is back
  if (!late && cook?.kind === 'fry' && !cook.held) return;   // a lift that did not hold the pan (a thumb that went down in the sky, before Back) judges nothing
  if (!cook || cook.kind !== 'fry' || cook.over || cook.d < 0.04) { if (cook) cook.held = false; return; }
  cook.held = false;
  if (!late && (finger || downs.size || keys.has(' ') || keys.has('Enter'))) { cook.held = true; return; }   // another finger or key still holds the pan
  if (!late && cook.d < cook.band[0]) { if (!(cook.grace > 0)) cook.grace = FRY_GRACE; return; }
  cook.grace = 0;
  const q = sim.fryQuality(cook.d, cook.band);
  art.panGlow.material.opacity = 0; if (flames) flames.visible = false; art.pan.rotation.x = 0;
  finishStep('fry', q);
}

// Microwave: a needle sweeps; tap to stop in the green.
function startMicro() {
  phase = 'micro'; art.view('micro');
  const items = cookItems(1.02, TOP + 0.1, -0.05, 0.2, 'micro');
  cook = { kind: 'micro', items, p: 0, dir: 1, band: mitts(sim.microBand(save.built.micro, gradeNow())), speed: sim.microSpeed(gradeNow(), paceIn().cook), tick: 0 };
  art.microLight.intensity = 2.2; art.microGlass.material.opacity = 0.35;
  banner(t('micro'), t('microSub')); gauge('micro');
  if ((g.tut >= 0 && !save.tutorial) || (g.rush && (rushSave.plays ?? 0) < 2)) coach(t('microSub'), g.rush ? 5 : 0);
}
function stepMicro(dt) {
  if (cook.over) return;
  cook.p += cook.dir * cook.speed * dt;
  if (cook.p >= 1) { cook.p = 1; cook.dir = -1; } else if (cook.p <= 0) { cook.p = 0; cook.dir = 1; }
  cook.tick -= dt; if (cook.tick <= 0) { cook.tick = 0.12; SFX.hum(); }
  for (const m of cook.items) m.rotation.y += dt * 2;
  art.microGlass.material.opacity = 0.3 + Math.sin(clock * 9) * 0.06;
  gaugeSet(cook.p, cook.band);
}
function stopMicro() {
  if (!cook || cook.kind !== 'micro' || cook.over) return;
  const q = sim.microQuality(cook.p, cook.band);
  SFX.ding(); art.microLight.intensity = 0; art.microGlass.material.opacity = 0;
  finishStep('micro', q);
}

// Blend: tap fast to fill the jug before it settles.
function startBlend() {
  phase = 'blend'; art.view('blend');
  cook = { kind: 'blend', taps: 0, need: sim.blendTaps(save.built.blender, save.tier) + (g?.critic && !rush ? 4 : 0), fill: 0, kept: 0, t0: clock };
  banner(t('blend'), t('blendSub')); gauge('blend');
  if ((g.tut >= 0 && !save.tutorial) || (g.rush && (rushSave.plays ?? 0) < 2)) coach(t('blendSub'), g.rush ? 5 : 0);
}
function tapBlend() {
  if (!cook || cook.kind !== 'blend' || cook.over) return;
  cook.fill = Math.min(1, cook.fill + 1 / cook.need); cook.kept = Math.min(1, cook.kept + 1 / cook.need / 3); SFX.blend(); buzz(8);   // a third of each tap stays: slow tapping still finishes
  art.blender.rotation.z = (Math.random() - 0.5) * 0.08; art.shake(0.15);
  art.burst(art.blender.position.clone().add(new art.THREE.Vector3(0, 0.45, 0)), { n: 3, color: ['#ff5d8f', '#ffd84a', '#ffffff'][cook.taps++ % 3], speed: 0.6, up: 1.2, size: 0.02, life: 0.4 });
  if (cook.fill >= 1) { const sec = clock - cook.t0, par = cook.need * 0.22 + 1; finishStep('blend', sec <= par ? 1 : Math.max(0.4, 1 - (sec - par) / (par * 1.5))); art.blender.rotation.z = 0; }
}
function stepBlend(dt) { if (cook.over) return; cook.fill = Math.max(cook.kept, cook.fill - dt * 0.06); gaugeSet(cook.fill, null); }

function finishStep(kind, q) {
  cook.over = true; g.q.push(q); (g.cooked ??= []).push([kind, q]);   // g.q starts with the catch; g.cooked is the cook steps alone
  const sent = !rush && save.tutorial && !g.critic && kind !== 'chop' && q < 1 && opts.get('strict') === 'on';   // strict guests will send it back: not "Perfect!"
  const word = kind === 'fry' && q === 0 ? 'burnt' : q >= 0.9 && !sent ? 'perfect' : q >= 0.6 ? 'good' : 'ok';
  if (word === 'burnt') { SFX.burnt(); art.steam(new art.THREE.Vector3(PAN.x, TOP + 0.15, PAN.z), 8); } else SFX.good();
  banner(t(word)); coach(null); fingerOff();
  rec.event('cook', { step: kind, q: +q.toFixed(2) });
  const done = cook;
  wait(rush ? 0.55 : 1.0, () => { for (const m of done.items ?? []) art.world.remove(m); for (const b of done.bits ?? []) art.world.remove(b.m); gauge(null); nextStep(); });
}

// ---------- plate, serve, ring up
let dish = null;
function plate() {
  phase = 'plate'; cook = null;
  if (rush) { SFX.good(); wait(0.12, rushServe); return; }   // a Rush has no register stop (the owner, 2026-11-28): the pay floats up where the cook stands and the sky is back
  if (day?.rival?.cur) { day.rival.cur.made = true; rivalChip(); }   /* the flag stops at the plate: the walk to the register cannot lose a point already won */
  art.view('serve');
  const r = RECIPES[g.recipe];
  dish = new art.THREE.Group();
  const p = art.item('plate', 0.42); dish.add(p);
  const top = art.item(dishModel(g.recipe), r.dish ? 0.34 : 0.22); top.position.y = 0.03; dish.add(top);
  if (!r.dish && !r.bowl) for (let i = 0; i < 3; i++) { const s = art.item('carrot', 0.16); s.position.set(-0.08 + i * 0.08, 0.04, 0); s.rotation.set(0, 0, Math.PI / 2); dish.add(s); }
  dish.position.set(1.75, TOP, 0.3); art.world.add(dish); art.popIn(dish);
  art.burst(new art.THREE.Vector3(1.75, TOP + 0.3, 0.3), { n: 20, color: '#ffe37a', speed: 1.4, up: 1.6, size: 0.025, life: 0.8, glow: true });
  SFX.good();
  wait(0.9, serve);
}
function serve() {
  phase = 'serve';
  if (g.critic && !sim.criticPleased(g.q)) return wait(0.6, criticFail);
  slide = { from: dish.position.clone(), to: new art.THREE.Vector3(2.9, TOP, 0.42), t: 0 };
  const q = g.q.reduce((a, b) => a + b, 0) / g.q.length;
  g.bill = sim.bill(save, g.recipe, q, g.wait);
  if (g.sorted != null) { g.bill.tip = Math.round(g.bill.tip * g.sorted); g.bill.total = g.bill.price + g.bill.tip; }
  else if (g.mood) g.bill = sim.moodBill(g.bill, g.mood);
  if (staff.length && g.bill.tip) { g.bill.tip = Math.round(g.bill.tip * sim.staffTip(staff.length)); g.bill.total = g.bill.price + g.bill.tip; }
  if (g.q.some(x => x === 0)) g.bill.thrown = true; // burnt food comes back, whoever ordered it
  if (throwNext) { throwNext = false; g.bill.thrown = true; }
  if (g.golden) {
    g.goldenWon = g.extras === 0 && g.paid === 0 && g.q.every(x => x >= 0.75);
    if (g.goldenWon) { g.bill.price *= 3; g.bill.tip *= 3; g.bill.total = g.bill.price + g.bill.tip; }
  }
  if (g.critic) { g.bill.price *= sim.CRITIC.pay; g.bill.tip *= sim.CRITIC.pay; g.bill.total = g.bill.price + g.bill.tip; g.bill.thrown = false; heartOn(false); banner(t('criticWon'), t('criticWonSub', { name: g.critic, n: sim.CRITIC.pay })); flash(); SFX.star(); rec.event('critic', { step: 'won', coins: g.bill.total }); }
  // Strict guests (a setting, on by default; tester t1, 2026-12-01): a pan, microwave or blender step off the green comes back in your face, at half the price.
  else if (save.tutorial && opts.get('strict') === 'on' && sim.strictMissed(g.cooked ?? [])) { g.bill.thrown = true; g.bill.strict = true; g.bill.price = sim.halfOf(g.bill.price); g.bill.total = g.bill.price; }
  wait(0.6, () => (g.bill.thrown ? thrown() : payUp()));
}
// The guest is happy (or at least paying): stars, the total keyed in, then the register.
function payUp() {
  phase = 'serve';
  {
    g.model?.play('emote-yes', true); g.model?.bubble.show(null, g.bill.thrown ? 'rude' : 'happy'); if (!g.bill.thrown) SFX.happy();
    floater(worldPx(3.25, 1.9, 0.95), '★'.repeat(g.bill.stars), 'gold pay');
    if (g.golden && !g.bill.strict) { banner(t(g.goldenWon ? 'goldenWon' : 'goldenLost')); if (g.goldenWon) { flash(); SFX.star(); } }
    // The total is keyed in digit by digit, a click a key.
    const digits = String(g.bill.total);
    for (let i = 1; i <= digits.length; i++) later(i * 85, () => { if (!g) return; art.register.press(i * 5 + (+digits[i - 1])); art.register.display(digits.slice(0, i)); SFX.key(); });
    wait(0.8, ringUp);
  }
}
let slide = null;
function ringUp() {
  phase = 'ring'; banner(t('ring'), t('ringSub'));
  if (g.bill.dashed) coach(t('dashed'), 3);
  if (g.tut === 0) coach(t('t4'));
  if (g.tut === 0 || save.day <= 2) { fingerTap(art.register.group.position.clone().add(new art.THREE.Vector3(0, 0.45, 0))); }
  art.view('serve');
}
function openRegister() {
  if (phase !== 'ring') return;
  phase = 'open';
  art.register.open(); SFX.open(); buzz(20); fingerOff();
  const b = g.bill; let given = 0;
  save.coins += b.total; pendingCoins += b.total;
  art.register.display(String(b.total));
  // The guest pays in bills and coins; they flutter into their slots in the drawer.
  art.register.pay(b.total, new art.THREE.Vector3(3.05, TOP + 0.45, 0.85), kind => (kind === 'coin' ? SFX.coin() : SFX.bill()));
  const from = art.toScreen(art.register.drawerWorld()), to = $('coins').getBoundingClientRect();
  const n = Math.min(14, 3 + Math.round(b.total / 4));
  for (let i = 0; i < n; i++) {
    const share = Math.round(b.total * (i + 1) / n) - Math.round(b.total * i / n);
    later(380 + i * 60, () => flyCoin(from, { x: to.left + 16, y: to.top + 14 }, () => { const add = Math.min(share, b.total - given); if (add <= 0) return; given += add; pendingCoins -= add; hud(); SFX.coin(); $('coins').firstElementChild.classList.remove('bump'); void $('coins').offsetWidth; $('coins').firstElementChild.classList.add('bump'); }));
  }
  floater(from, `+${b.total}`, 'gold pay');
  // The coins are the guest's: count them as served now, whatever happens next.
  save.served++; day.served++; day.earned += b.price; day.tips += b.tip; day.stars.push(b.stars);
  if (day.rival?.cur) rivalPoint(true, b.price);
  if (staff.length) write(STAFF_DUE, '1');   /* staff are owed their day from the first guest who pays: a day opened and left at once costs nothing */
  tally({ type: 'serve', recipe: g.recipe, stars: b.stars, tip: b.tip, coins: b.total, quick: g.wait <= TUNE.patience, who: `${save.day}:${day.i}` });
  store();
  setTimeout(() => { pendingCoins -= b.total - given; given = b.total; hud(); }, 380 + n * 60 + 900);
  rec.event('serve', { recipe: g.recipe, stars: b.stars, coins: b.total });
  wait(0.95, () => { phase = 'close'; closeRegister(); });
}
function closeRegister() {
  if (phase !== 'close') return;
  phase = 'leave'; art.register.close(); SFX.clunk(); buzz(30); art.shake(0.5); fingerOff(); coach(null);
  art.register.display('0');
  const m = g.model, d = dish;
  wait(0.5, () => {
    if (d) art.world.remove(d); if (dish === d) dish = null;   // kept until now: a quit in between removes it
    $('ticket').style.display = 'none';
    if (m && g.joinAfter && addStaff('owed', m)) { m.bubble.hide(); }
    else if (m) { m.bubble.hide(); if (g.bill.dashed) { m.speed = 4.2; m.play('sprint'); } art.walkTo(m, 6.5, 1.6, () => { m.gone = true; }); if (g.bill.dashed) m.play('sprint'); }
    wait(0.7, nextGuest);
  });
}
function flyCoin(from, to, done) {
  const el = document.createElement('i'); el.className = 'coin flycoin';
  el.style.left = from.x + 'px'; el.style.top = from.y + 'px'; document.body.append(el);
  const jx = (Math.random() - 0.5) * 80, jy = -40 - Math.random() * 50;
  el.animate([{ transform: 'translate(0,0) scale(.6)' }, { transform: `translate(${jx}px,${jy}px) scale(1.2)`, offset: 0.35 }, { transform: `translate(${to.x - from.x}px,${to.y - from.y}px) scale(.8)` }], { duration: calm ? 300 : 750, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => { el.remove(); done(); };
}

// ---------- the end of a day
function endDay() {
  lastMode = 'day'; heartOn(false);
  showFocus(false);
  phase = 'idle'; g = null; $('line').style.display = 'none';
  const first = !save.tutorial;
  const fin = save.tutorial ? tally({ type: 'dayEnd', extras: day.extras, served: day.served }) ?? [] : [];
  save.tutorial = true; save.day++; save.dayAtTier++;
  save.best = Math.max(save.best, day.earned + day.tips);
  let rivalRow = '', rivalGot = 0;
  if (day.rival) {
    const r = day.rival, won = rv.result(r.mine, r.theirs) === 'won', prize = won ? rv.winPrize(save.tier) : 0, book = readJson('kitchen-rival', null) ?? {};
    save.coins += prize; rivalGot = r.bonus + prize;
    writeJson('kitchen-rival', { won: (book.won | 0) + (won ? 1 : 0), lost: (book.lost | 0) + (won ? 0 : 1), streak: won ? (book.streak | 0) + 1 : 0 });
    rec.event('rivalDay', { mine: r.mine, theirs: r.theirs, won: won ? 1 : 0, prize, lost: day.lost });
    rivalRow = `<tr><td>${esc(t('rivalRow', { a: r.mine, b: r.theirs }))}</td><td>+${rivalGot}</td></tr>`; r.line = t(won ? 'rivalWon' : 'rivalLost', { a: r.mine, b: r.theirs });
  }
  const wages = read(STAFF_DUE) === '1' ? settleStaff() : 0; hud();
  store();
  const stars = day.stars.length ? Math.round(day.stars.reduce((a, b) => a + b, 0) / day.stars.length) : 0;
  rec.end('day', { day: save.day - 1, tier: save.tier, served: day.served, coins: day.earned + day.tips, stars });
  // The card adds up: every row between the first and "Today" sums to the change in the wallet. What no row names (mission rewards, specials, a won fight) is one row.
  const paid = day.paid ?? 0, delta = save.coins - (day.coins0 ?? save.coins), other = delta - (day.earned + day.tips + day.robbed - day.stolen - day.criticTook - wages - paid + rivalGot);
  $('dayTitle').textContent = t('dayDone', { n: save.day - 1 });
  $('dayStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('ledger').innerHTML = `<tr><td>${t('served')}</td><td>${day.served}</td></tr><tr><td>${t('earned')}</td><td>${day.earned}</td></tr><tr><td>${t('tips')}</td><td>${day.tips}</td></tr>${day.lost ? `<tr><td>${t('walkouts')}</td><td>${day.lost}</td></tr>` : ''}${day.robbed ? `<tr><td>${t('robbed')}</td><td>${day.robbed}</td></tr>` : ''}${day.stolen ? `<tr><td>${t('stolen')}</td><td>−${day.stolen}</td></tr>` : ''}${day.criticTook ? `<tr><td>${t('criticTookRow')}</td><td>−${day.criticTook}</td></tr>` : ''}${wages ? `<tr><td>${t('wages')}</td><td>−${wages}</td></tr>` : ''}${paid ? `<tr><td>${t('tossedRow')}</td><td>−${paid}</td></tr>` : ''}${rivalRow}${other ? `<tr><td>${t(other > 0 ? 'rewardsRow' : 'otherRow')}</td><td>${other > 0 ? '+' : '−'}${Math.abs(other)}</td></tr>` : ''}<tr class="today"><td>${t('todayRow')}</td><td>${delta >= 0 ? '+' : '−'}${Math.abs(delta)}</td></tr><tr class="total"><td><i class="coin"></i></td><td>${save.coins}</td></tr>`;
  $('dayLine').textContent = first ? t('t7') : day.rival?.line ?? ''; $('rivalChip').style.display = 'none';
  $('dayMissions').innerHTML = fin.map(o => `<li class="won">✓ ${esc(doneText(o))} <b>+${o.reward}</b></li>`).join('') + (save.story?.open ?? []).slice(0, 3).map(o => `<li>${esc(storyMissionText(o))} <b>${story.progress(o)}</b></li>`).join('');
  coach(null); fingerOff(); gauge(null);
  SFX.star(); art.view('room');
  show('dayEnd');
}
$('nextDay').addEventListener('click', () => { snd.unlock(); SFX.tap(); if (lastMode === 'rush') { if (lastReplay) rushRung = lastRung; beginRush(); } else beginDay(); });
$('dayMenu').addEventListener('click', () => { SFX.tap(); show('menu'); });
$('toShop2').addEventListener('click', () => { SFX.tap(); show('shop'); });
$('toShop').addEventListener('click', async () => { snd.unlock(); SFX.tap(); await ready; show('shop'); });
$('shopBack').addEventListener('click', () => { SFX.tap(); show('menu'); });
$('shopGo').addEventListener('click', async () => { snd.unlock(); SFX.tap(); await ready; beginDay(); });

// ---------- the restaurant: build and upgrade, then earn the next star
const THUMB = { tray: 'tray', knife: 'cooking-knife', stove: 'frying-pan', micro: 'room:kitchenMicrowave', blender: 'room:kitchenBlender', tables: 'room:tableRound', decor: 'room:pottedPlant' };
let shopOrder = null, shopOpen = null;   // the cards keep their places for one visit: a purchase must not slide another card under the finger
function shop(fresh = null) {
  art?.view('room');
  $('shopCoins').textContent = save.coins;
  const next = TIERS[save.tier + 1];
  if (!next) $('starBox').innerHTML = `<div class="title">${starText(save.tier)}</div><div>${t('starDone')}</div>`;
  else {
    const c = sim.canStar(save);
    const needs = Object.entries(next.needs).map(([k, v]) => `<span class="${save.built[k] >= v ? 'ok' : ''}">${t('b_' + k)} ${t('lv', { n: v })}${save.built[k] >= v ? ' ✓' : ''}</span>`).join('');
    // One clear next step: the cheapest building the next rank still needs, else the coins to save, else the rank itself.
    const missing = Object.entries(next.needs).filter(([k, v]) => save.built[k] < v).map(([k]) => ({ k, cost: sim.canBuild(save, k).cost ?? 1e9 })).sort((a, b) => a.cost - b.cost);
    const step = c.ok ? t('rankReady') : missing.length ? t('nextUp', { what: `${t('b_' + missing[0].k)} ${t('lv', { n: save.built[missing[0].k] + 1 })}` }) : t('saveFor', { n: next.cost - save.coins });
    const rc = sim.rankCost(save), sum = !c.ok && rc.builds ? `<div class="rankSum">${esc(t('rankSum', { builds: rc.builds, fee: rc.fee, total: rc.total }))}${rc.short ? ' · ' + esc(t('rankShort', { n: rc.short })) : ''}</div>` : '';
    $('starBox').innerHTML = `<div class="title">${starText(save.tier + 1)} ${t('starUp', { rank: rankName(save.tier + 1) })}</div><div class="need">${needs}</div><div class="nextStep" id="nextStep" aria-live="polite">➜ ${step}</div>${sum}${sim.twistFor(save.tier + 1) && sim.twistFor(save.tier + 1) !== sim.twistFor(save.tier) ? `<div class="twist">🌬 ${t('twistNew')}: ${t('tw_' + sim.twistFor(save.tier + 1).id)}</div>` : ''}<button id="starGo" class="main${c.ok ? ' ready' : ' locked'}" aria-describedby="nextStep"><i class="coin"></i> ${next.cost}</button>`;
    $('starGo').addEventListener('click', () => (sim.canStar(save).ok ? starUp() : showNeed()));
  }
  const goal = id => TIERS[save.tier + 1] && save.built[id] < (TIERS[save.tier + 1].needs[id] ?? 0);
  // The one card to buy first (the cheapest the next rank still needs) gets a mark, so three prices do not compete.
  const stepId = TIERS[save.tier + 1] && !sim.canStar(save).ok ? BUILDING_IDS.filter(goal).sort((a, b) => (sim.canBuild(save, a).cost ?? 1e9) - (sim.canBuild(save, b).cost ?? 1e9))[0] : null;
  // Three kinds of building line. Open: it can be built now or with more coins. Parked: built, and done for good or
  // waiting for a rank; these fold into one closed list. Far: never built and not buildable at this rank; hidden and counted.
  const kind = id => { const c = sim.canBuild(save, id); return c.why !== 'max' && c.why !== 'star' ? 'open' : save.built[id] > 0 ? 'parked' : 'far'; };
  const order = shopOrder ??= BUILDING_IDS.slice().sort((a, b) => goal(b) - goal(a) || (b === stepId) - (a === stepId)), labelOf = (id, c, lv) => (c.why === 'max' || (c.why === 'star' && BUILDINGS[id].max.at(-1) <= lv) ? t('maxed') : c.why === 'star' ? t('needStar', { stars: t('rank_' + TIERS[BUILDINGS[id].max.findIndex(m => m > lv)].name) }) : `<i class="coin"></i>${c.cost}`);
  shopOpen ??= new Set(order.filter(id => kind(id) === 'open'));   /* a card bought to its cap stays where it was until the shop is left: the next card must not slide under a second tap */
  const parked = order.filter(id => kind(id) === 'parked' && !shopOpen.has(id));
  let far = order.filter(id => kind(id) === 'far').length;
  $('builds').innerHTML = order.filter(id => kind(id) === 'open' || shopOpen.has(id)).map(id => {
    const lv = save.built[id], c = sim.canBuild(save, id);
    const pic = art ? `<img alt="" src="${art.thumb(THUMB[id], 64)}">` : '';
    return `<div class="bld${fresh === id ? ' new' : ''}${goal(id) ? ' goal' : ''}${id === stepId ? ' step' : ''}">${pic}<div class="name">${t('b_' + id)}${goal(id) ? ` <small class="for">${t('forRank', { rank: rankName(save.tier + 1) })}</small>` : ''}</div><div class="lv">${lv ? t('lv', { n: lv }) + (c.why === 'max' || c.why === 'star' ? '' : ` → ${lv + 1}`) : t('notBuilt')}</div><div class="what">${t('w_' + id)}</div><button data-b="${id}" ${c.ok ? '' : 'disabled'}>${lv ? '' : t('build') + ' '}${labelOf(id, c, lv)}</button></div>`;
  }).join('') + (parked.length ? `<details class="fold"${shopFold ? ' open' : ''}><summary>✓ ${esc(t('foldDone', { n: parked.length }))}</summary>${parked.map(id => `<div class="line${fresh === id ? ' new' : ''}"><b>${t('b_' + id)}</b><span>${t('lv', { n: save.built[id] })}</span><small>${(l => l === t('maxed') ? l : t('foldNext', { x: l }))(labelOf(id, sim.canBuild(save, id), save.built[id]))}</small></div>`).join('')}</details>` : '');
  $('builds').querySelector('.fold')?.addEventListener('toggle', e => { shopFold = e.target.open; });
  for (const b of $('builds').querySelectorAll('button[data-b]')) b.addEventListener('click', () => buildIt(b.dataset.b));
  // Rush gear: shown once Rush hour has been played. Gear more than one rank away is hidden and counted.
  if (rushSave.plays > 0 || gear.length) {
    const seen = sh.GEAR_IDS.filter(id => gear.includes(id) || sh.GEAR[id].tier <= save.tier + 1); far += sh.GEAR_IDS.length - seen.length;
    $('builds').insertAdjacentHTML('beforeend', `<div class="toolsBox"><div class="name">${t('gearTitle')}</div><div class="tools">${seen.map(id => {
      const x = sh.GEAR[id], own = gear.includes(id), locked = save.tier < x.tier;
      const label = own ? `✓ ${t('gearOwn')}` : locked ? t('needStar', { stars: rankName(x.tier) }) : `<i class="coin"></i>${x.cost}`;
      return `<button class="tool gear${own ? ' on' : ''}" data-gear="${id}" ${own || locked || save.coins < x.cost ? 'disabled' : ''}><span class="ic">${x.icon}</span><span>${t('gear_' + id)}</span><em>${t('gw_' + id)}</em><small>${label}</small></button>`;
    }).join('')}</div></div>`);
    for (const b of $('builds').querySelectorAll('button[data-gear]')) b.addEventListener('click', () => gearIt(b.dataset.gear));
  }
  // Tools: pick what the glove holds. Buy once, switch any time.
  { const hid = TOOLS.filter(x => !tools.own.includes(x.id) && x.tier > save.tier + 1).length; far += hid; }
  $('builds').insertAdjacentHTML('beforeend', `<div class="toolsBox"><div class="name">${t('toolsTitle')}</div><div class="tools">${TOOLS.filter(x => tools.own.includes(x.id) || x.tier <= save.tier + 1).map(x => {
    const own = tools.own.includes(x.id), on = tools.use === x.id, locked = save.tier < x.tier;
    const label = on ? t('toolOn') : own ? t('toolUse') : locked ? t('needStar', { stars: rankName(x.tier) }) : `<i class="coin"></i>${x.cost}`;
    return `<button class="tool${on ? ' on' : ''}" data-tool="${x.id}" ${on || (!own && (locked || save.coins < x.cost)) ? 'disabled' : ''}><span class="ic">${x.icon}</span><span>${t('tool_' + x.id)}</span><small>${label}</small></button>`;
  }).join('')}</div></div>`);
  for (const b of $('builds').querySelectorAll('button[data-tool]')) b.addEventListener('click', () => toolIt(b.dataset.tool));
  // Trays: earned with Rush missions. Shown once Rush hour is open, so the lock text means something.
  if (rushSave.plays > 0 || trays.own.length > 1) {
    const all = sh.missionsFor(save).length;
    $('builds').insertAdjacentHTML('beforeend', `<div class="toolsBox"><div class="name">${t('trayTitle')}</div><div class="tools">${TRAYS.map(x => {
      const own = trays.own.includes(x.id), on = trays.use === x.id;
      const label = on ? t('trayOn') : own ? t('toolUse') : x.need === 'all' ? t('trayNeedAll', { n: all }) : t('trayNeed', { n: x.need });
      return `<button class="tool${on ? ' on' : ''}" data-tray="${x.id}" ${on || !own ? 'disabled' : ''}><span class="ic">${x.icon}</span><span>${t('tray_' + x.id)}</span><small>${label}</small></button>`;
    }).join('')}</div></div>`);
    for (const b of $('builds').querySelectorAll('button[data-tray]')) b.addEventListener('click', () => trayIt(b.dataset.tray));
  }
  // Staff: hired cooks take a wage at the end of every day, so they can be let go here. Free-shift staff cost nothing.
  if (staff.some(m => m.kind === 'hired')) {
    $('builds').insertAdjacentHTML('beforeend', `<div class="toolsBox"><div class="name">${t('staffTitle')}</div><div class="tools">${staff.map((m, i) => m.kind !== 'hired' ? '' :
      `<button class="tool" data-fire="${i}"><span class="ic">🧑‍🍳</span><span>${esc(m.name)}</span><small>${esc(t('staffWage', { n: sim.wage(save.tier) }))} · ${t('staffGo')}</small></button>`).join('')}</div></div>`);
    for (const b of $('builds').querySelectorAll('button[data-fire]')) b.addEventListener('click', () => fireStaff(+b.dataset.fire));
  }
  if (far > 0) $('builds').insertAdjacentHTML('beforeend', `<div class="farLine">🔒 ${esc(t('moreLater', { n: far }))}</div>`);
  // The gear, knives and trays sit under a long list: a row at the top jumps to them.
  const boxes = [...$('builds').querySelectorAll('.toolsBox')];
  $('builds').insertAdjacentHTML('afterbegin', `<div class="jump">${boxes.map((b, i) => `<button type="button" data-j="${i}">${esc(b.querySelector('.name').textContent)} ↓</button>`).join('')}</div>`);
  for (const j of $('builds').querySelectorAll('.jump button')) j.addEventListener('click', () => { SFX.tap(); const b = boxes[j.dataset.j]; b.scrollIntoView({ block: 'start', behavior: 'smooth' }); b.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); });   // focus follows, so Tab carries on from there
}
addEventListener('storage', e => { if (e.key === GEAR_KEY) { gear = [...new Set([...readGear(), ...gear])]; if (screen === 'shop') shop(); } });   // gear bought in another tab shows here
// Another tab saved the game: on the menu or in the shop (no day under way here) take its save, so this tab never writes an older one back.
addEventListener('storage', e => {
  if ((e.key !== KEY && e.key !== STORY_KEY) || (screen !== 'menu' && screen !== 'shop')) return;
  adopt(readJson(KEY, null)); { const st = story.clean(readJson(STORY_KEY, null)); if (st) save.story = st; }
  art?.setRestaurant(save); if (screen === 'shop') { const sc = $('builds').scrollTop; shop(); $('builds').scrollTop = sc; } else menu(); hud();
});
let shopFold = false;   // the folded list of parked buildings stays as the player left it while the page lives
function gearIt(id) {
  // Another tab may have bought or spent since this page read its save: take what is stored, then decide.
  adopt(readJson(KEY, null));   // the whole stored save, so a stale tab cannot write an old day or old coins back
  gear = [...new Set([...readGear(), ...gear])];
  const x = sh.GEAR[id], redraw = () => { const sc = $('builds').scrollTop; shop(); $('builds').scrollTop = sc; hud(); };
  if (!x || gear.includes(id) || save.tier < x.tier || save.coins < x.cost) { redraw(); return; }
  gear.push(id); storeGear();
  if (!readGear().includes(id)) { gear = gear.filter(g => g !== id); redraw(); return; }   // the write did not land: no charge
  save.coins -= x.cost; store(); SFX.build(); rec.event('gear', { id, cost: x.cost });
  const sc = $('builds').scrollTop; shop(); $('builds').scrollTop = sc; hud();
}
function trayIt(id) {
  if (!trays.own.includes(id) || trays.use === id) return;
  SFX.tap(); settingChanged('trayskin', trays.use, id); trays.use = id; storeTrays(); art.tray.setSkin(id);
  const sc = $('builds').scrollTop; shop(); $('builds').scrollTop = sc;
}
// After a Rush: any tray the stamps now reach is earned, kept for good, and put in hand.
function earnTrays() {
  const all = sh.missionsFor(save), got = all.filter(id => rushSave.done[id]).length, fresh = [];
  for (const x of TRAYS) if (!trays.own.includes(x.id) && x.need !== 0 && (x.need === 'all' ? all.length > 0 && got >= all.length : got >= x.need)) { trays.own.push(x.id); fresh.push(x.id); rec.event('tray', { id: x.id, stamps: got, open: all.length }); }
  if (fresh.length) { trays.use = fresh.at(-1);   // put in hand, but not counted as a choice: the tray event above records it
    storeTrays(); art.tray.setSkin(trays.use); }
  return fresh;
}
function toolIt(id) {
  const x = TOOLS.find(k => k.id === id); if (!x) return;
  if (!tools.own.includes(id)) { if (save.tier < x.tier || save.coins < x.cost) return; save.coins -= x.cost; tools.own.push(id); store(); SFX.build(); rec.event('tool', { id, cost: x.cost }); }
  else SFX.tap();
  if (tools.use !== id) settingChanged('tool', tools.use, id);
  tools.use = id; storeTools(); art.knife.setSkin(id); hud();
  const sc = $('builds').scrollTop; shop(); $('builds').scrollTop = sc;
}
function fireStaff(i) {
  const m = staff[i]; if (!m || m.kind !== 'hired') return;
  staff.splice(i, 1); storeStaff(); SFX.tap(); buzz(8);
  if (m.model) { m.model.speed = 4; art.walkTo(m.model, 6.5, 1.6, () => { m.model.gone = true; }); }
  rec.event('staff', { kind: 'fired', n: staff.length });
  const sc = $('builds').scrollTop; shop(); $('builds').scrollTop = sc;
}
function buildIt(id) {
  if (!sim.build(save, id)) return;
  store(); SFX.build(); buzz(25);
  art.setRestaurant(save, id);
  rec.event('build', { id, level: save.built[id], tier: save.tier });
  shop(id); hud();
}
// The rank is not ready: light up what it still needs (the buildings, or the coins), and scroll to the first.
function showNeed() {
  const next = TIERS[save.tier + 1]; if (!next) return;
  SFX.wrong(); buzz(20);
  const els = [];
  for (const [k, v] of Object.entries(next.needs)) if (save.built[k] < v) { const row = $('builds').querySelector(`button[data-b="${k}"]`)?.closest('.bld'); if (row) els.push(row); }
  els.push(...$('starBox').querySelectorAll('.need span:not(.ok)'));
  if (save.coins < next.cost) els.push($('shopCoins').parentElement);
  ($('builds').querySelector('.bld.step') ?? els[0])?.scrollIntoView?.({ block: 'nearest' });   // the dead button leads to the next thing to buy
  for (const el of els) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  { const miss = Object.keys(next.needs).filter(k => save.built[k] < next.needs[k]).map(k => `${t('b_' + k)} ${t('lv', { n: next.needs[k] })}`); { const rc = sim.rankCost(save); if (rc.short && !rc.builds) miss.push(t('rankShort', { n: rc.short })); }   /* with buildings missing, the sum line under this one already says it */ $('nextStep').textContent = `➜ ${t('stillNeed', { what: miss.join(', ') })}`; }   // said as well as shown
  $('builds').querySelector('.bld.flash')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  rec.event('rankTry', { need: Object.keys(next.needs).filter(k => save.built[k] < next.needs[k]).join(' '), coins: save.coins < next.cost ? 1 : 0 });
}
function starUp() {
  const before = sim.menuFor(save);
  if (!sim.star(save)) return;
  save.dayAtTier = 0; store(); SFX.star(); buzz([30, 40, 60]);
  art.setRestaurant(save, 'decor');
  const added = sim.menuFor(save).filter(id => !before.includes(id)).map(id => t('r_' + id));
  rec.event('star', { tier: save.tier });
  if (save.tier === TIERS.length - 1) rec.end('won', { day: save.day, served: save.served });
  shopOrder = shopOpen = null; shop(); hud();
  flash();
  if (added.length) floater({ x: innerWidth / 2, y: innerHeight * 0.3 }, t('unlocked', { what: added.join(', ') }), 'gold');
  const tw = sim.twistFor(save.tier);
  if (tw) floater({ x: innerWidth / 2, y: innerHeight * 0.38 }, `${t('twistNew')}: ${t('tw_' + tw.id)}`, 'gold');
}



// ---------- the line: guests wait by the tables; tap who comes to the counter next.
function lineDue() { return day?.line && day.next >= day.plan.length && !day.line.length; }
function pickPhase() {
  if (lineDue()) return endDay();
  phase = 'pick'; day.pickT = 0; day.looking = false; focusI = 0; art.view('room'); showFocus(true); $('ticket').style.display = 'none';
  if (!day.pickTold) { day.pickTold = true; coach(t('pickWho'), 3); }
  renderLine();
}
async function arrive() {
  const idx = day.next++, p = day.plan[idx], me = day;
  const used = new Set(day.line.map(e => e.spot));
  const spot = [0, 1, 2, 3].find(i => !used.has(i)) ?? 0;
  const e = { idx, p, spot, left: sim.patienceFor(save.tier, p.mood), full: sim.patienceFor(save.tier, p.mood), model: null, flag: day.rival?.torn.includes(idx) && !p.critic ? rv.tornTime(save.tier) : null };
  day.line.push(e); renderLine();
  if (e.flag != null && read('kitchen-rivalseen', '') !== '1') { write('kitchen-rivalseen', '1'); coach(t('rivalTeach'), 6); }
  rec.event('arrive', { recipe: p.recipe, mood: p.mood ?? null });
  const m = await art.guest(p.look);
  if (me !== day || !day.line.includes(e)) { if (m) m.gone = true; return; }
  e.model = m; if (!m) return; m.speed = 2.6;
  const [x, z] = art.waitSpots[spot];
  art.walkTo(m, x, z, () => { if (me !== day || !day.line.includes(e)) return; m.face = Math.PI; m.play('idle'); m.bubble.show(art.thumb(dishModel(p.recipe)), p.mood ?? 'want'); });
}
function callGuest(e) {
  if (phase !== 'pick' || !day.line.includes(e)) return;
  day.line.splice(day.line.indexOf(e), 1); e.called = true; showFocus(false); renderLine(); SFX.tap(); coach(null);
  rec.event('call', { recipe: e.p.recipe, left: Math.round(e.left), waiting: day.line.length });
  if (day.rival) { day.rival.cur = e.flag != null ? { left: e.flag } : null; rivalChip(); }
  art.view('serve');
  startGuest(e.p, e.model);
}
function walkOut(e) {
  day.line.splice(day.line.indexOf(e), 1); day.lost++;
  if (e.flag != null && day.rival) { e.flag = null; day.rival.theirs++; rec.event('rival', { won: 0, how: 'walkout' }); rivalChip(); }
  const m = e.model;
  if (m) { m.bubble.show(null, 'angry'); m.speed = 2.6; art.walkTo(m, 6.5, 1.6, () => { m.gone = true; }); }
  else e.called = true; // the model may still be loading: drop it when it lands
  SFX.wrong(); floater({ x: innerWidth / 2, y: innerHeight * 0.22 }, t('walkout', { what: t('r_' + e.p.recipe) }), 'bad');
  rec.event('walkout', { recipe: e.p.recipe, mood: e.p.mood ?? null });
  renderLine();
}
function stepLine(dt) {
  if (!day?.line || storyOpen() || $('fight').style.display === 'flex' || phase === 'robber') return;
  if (day.next < day.plan.length && day.line.length < sim.lineSeats(save)) {
    if (phase === 'pick' && !day.line.length) day.arriveT = Math.min(day.arriveT, 0.6);
    if ((day.arriveT -= dt) <= 0) { day.arriveT = day.next < sim.LINE_OPEN - 1 ? 1.2 : sim.arriveEvery(save.tier); arrive(); }
  }
  if (day.rival) stepRival(dt);
  for (const e of sim.stepLine(day.line.filter(x => !x.p.critic), dt)) walkOut(e);   // a famous chef waits as long as it takes: they cannot be dodged
  if (phase === 'pick') {
    if (lineDue()) return endDay();
    if (day.line.length && !day.looking && (day.pickT += dt) > sim.AUTO_CALL) callGuest(sim.nextInLine(day.line));
  }
  lineBars();
}
// Look around while guests wait: swipe or the arrows walk the camera through the restaurant. Tap a guest to call them.
const FOCUS = ['room', 'tables', 'serve', 'door', 'kitchen'];
let focusI = 0;
function focusTo(i) {
  focusI = (i + FOCUS.length) % FOCUS.length; day.looking = true; // a player looking around picks for themselves: no auto-call
  art.view(FOCUS[focusI]); flashFocusName(); SFX.tap();
  rec.event('focus', { view: FOCUS[focusI] });
}
let focusNameT = 0;
function flashFocusName() { const el = $('focusName'); el.textContent = t('focus_' + FOCUS[focusI]); el.classList.add('on'); clearTimeout(focusNameT); focusNameT = setTimeout(() => el.classList.remove('on'), 1100); }
function showFocus(on) { $('focus').style.display = on ? 'block' : 'none'; if (!on) $('focusName').classList.remove('on'); }
const MOOD_ICON = { rude: '😤', picky: '🧐', sneaky: '👀' };
function renderLine() {
  const el = $('line');
  if (!day?.line || screen !== 'play') { el.style.display = 'none'; showFocus(false); return; }
  el.style.display = 'flex'; el.classList.toggle('mini', phase !== 'pick');
  el.innerHTML = day.line.map((e, i) => `<button data-i="${i}" class="${e.p.mood ? 'mood' : ''}"><img alt="" src="${art.thumb(dishModel(e.p.recipe))}"><span class="nm">${esc(t('r_' + e.p.recipe))}</span><span class="pr"><i class="coin"></i>${sim.bill(save, e.p.recipe, 1, 0).price}${e.p.mood ? ' ' + MOOD_ICON[e.p.mood] : ''}${e.p.critic ? ' ⭐' : ''}</span><span class="pat"><i></i></span>${e.flag != null ? '<span class="flag">🚩<span><i></i></span></span>' : ''}</button>`).join('');
  [...el.children].forEach((b, i) => b.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); callGuest(day.line[i]); }));
  lineBars();
}
// ---------- rival days (rival.js): the restaurant across the street takes the flagged guests you plate too late
function rivalChip() {
  const el = $('rivalChip'), r = day?.rival; if (!r || screen !== 'play') { el.style.display = 'none'; return; }
  const left = r.cur ? Math.max(0, Math.ceil(r.cur.left)) : null;
  el.style.display = 'flex'; el.setAttribute('aria-label', t('ariaRival', { a: r.mine, b: r.theirs }));
  el.innerHTML = `🚩 <b>${r.mine}</b> : <b>${r.theirs}</b>${left != null ? `<span class="${left <= 15 ? 'low' : ''}">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</span>` : ''}`; r.shown = left;
}
function rivalPoint(won, price = 0) {
  const r = day?.rival; if (!r?.cur) return; r.cur = null;
  const at = { x: innerWidth / 2, y: innerHeight * 0.3 };
  if (won) { const n = rv.tornBonus(price); r.mine++; r.bonus += n; save.coins += n; store(); hud(); floater(at, t('rivalMine', { n }), 'gold'); SFX.happy(); }
  else { r.theirs++; floater(at, t('rivalTheirs'), 'bad'); SFX.wrong(); }
  rec.event('rival', { won: won ? 1 : 0, how: 'plate' }); rivalChip();
}
function stepRival(dt) {
  const r = day.rival; let redraw = false;
  for (const e of day.line) if (e.flag != null && (e.flag -= dt) <= 0) { e.flag = null; r.theirs++; redraw = true; floater({ x: innerWidth / 2, y: innerHeight * 0.3 }, t('rivalTheirs'), 'bad'); rec.event('rival', { won: 0, how: 'line' }); }
  if (redraw) { renderLine(); rivalChip(); }
  if (r.cur && !r.cur.made && phase !== 'wheel') { r.cur.left -= dt;   /* reading the Wheel costs no flag time */ if (r.cur.left <= 0) rivalPoint(false); else if (Math.ceil(r.cur.left) !== r.shown) rivalChip(); }
}
function lineBars() {
  const el = $('line'); if (!day?.line) return;
  el.classList.toggle('mini', phase !== 'pick');
  day.line.forEach((e, i) => { const bar = el.children[i]?.querySelector('.pat i'); if (!bar) return; const k = Math.max(0, e.left / e.full); { const f = el.children[i]?.querySelector('.flag i'); if (f && e.flag != null) f.style.transform = `scaleX(${Math.max(0, e.flag / rv.tornTime(save.tier))})`; } bar.style.transform = `scaleX(${k})`; bar.style.background = k < 0.25 ? '#ff5a4a' : k < 0.5 ? '#ffb347' : '#6fd36f'; });
}

// ---------- the Manners Wheel: "Feed everyone. Throw food? Spin first. THEN feed."
const WHEEL_ICON = { kick_out: '🥾', slap: '🐟', fridge: '🧊', pan: '🍳', microwave: '⏲️', cook_self: '👨‍🍳', lock_out: '🔒', trash: '🗑️', rob: '💰', hire: '🤝', fight: '🥊' };
const NAMES = ['Gus', 'Pip', 'Mo', 'Dot', 'Bo', 'Fig', 'Lou', 'Tib', 'Nell', 'Ozzy', 'Rue', 'Wim'];
let wheelCtx = null, fight = null, throwNext = false;
const wheelOn = () => save.tutorial && save.tier >= sim.MOOD_FROM && !!g?.model;
// Before the Bistro the Wheel shows locked, so players know it exists and when it comes (a tester looked for it at rank 0).
const wheelSoon = () => save.tutorial && save.tier < sim.MOOD_FROM && !!g?.model && g.tut !== 0;
function wheelBtn(on) {
  const b = $('wheelBtn'), locked = on === 'locked'; b.style.display = on ? 'flex' : 'none'; b.classList.toggle('hot', on === true && !!g?.mood); b.classList.toggle('locked', locked);
  $('wheelBtnText').textContent = locked ? `🔒 ${rankName(sim.MOOD_FROM)}` : t('wheelBtn'); b.setAttribute('aria-label', locked ? t('wheelSoon', { rank: rankName(sim.MOOD_FROM) }) : t('ariaWheel'));
}
let wheelAt = 0;   // when the wheel opened: a tap or key within 300 ms was meant for what came before (as the story card)
function openWheel(ctx) {
  if (!g?.model) return;
  wheelAt = performance.now(); wheelCtx = ctx; phase = 'wheel'; wheelBtn(false); g.wheelOffer = false; coach(null); fingerOff(); SFX.spin();
  const ids = sim.WHEEL_IDS.filter(id => !(ctx === 'payback' && (id === 'rob' || id === 'hire')));
  $('wheelItems').innerHTML = ids.map((id, i) => {
    const a = (i / ids.length) * Math.PI * 2 - Math.PI / 2, r = 40, off = id === 'hire' && staff.length >= sim.STAFF_MAX;
    const num = id === 'rob' ? `+${sim.robTake(save, g.recipe)}` : id === 'hire' ? `−${t('staffWage', { n: sim.wage(save.tier) })}` : '';   /* the two actions that move coins say how many */
    return `<button data-w="${id}"${sim.WHEEL[id].back && id !== 'fight' ? '' : ' class="deal"'} style="left:${50 + Math.cos(a) * r}%;top:${50 + Math.sin(a) * r}%" ${off ? 'disabled' : ''}><span>${WHEEL_ICON[id]}</span><small>${t('w_' + id)}</small>${num ? `<em>${esc(num)}</em>` : ''}</button>`;
  }).join('');
  $('wheelMid').textContent = ctx === 'payback' ? t('letGo') : '✖';
  $('wheelNote').textContent = ctx === 'payback' ? '' : t(g.mood ? 'wheelNoteMood' : 'wheelNoteCalm');
  $('wheel').style.display = 'block'; $('wheelRing').style.animation = 'none'; void $('wheelRing').offsetWidth; $('wheelRing').style.animation = '';
  $('wheelMid').focus({ preventScroll: true });
  for (const b of $('wheelItems').querySelectorAll('button')) b.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - wheelAt < 300) return; pickWheel(b.dataset.w); });
}
function closeWheel() { $('wheel').style.display = 'none'; }
$('wheelMid').addEventListener('click', e => { e.stopPropagation(); if (paused || performance.now() - wheelAt < 300) return; SFX.tap(); closeWheel(); if (!g) return; if (wheelCtx === 'payback') { phase = 'serve'; payUp(); } else { phase = 'order'; wait(0.4, () => { if (phase === 'order') goCatch(); }); } });
for (const [id, d] of [['focusL', -1], ['focusR', 1]]) $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (phase === 'pick') focusTo(focusI + d); });
$('wheelBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if ($('wheelBtn').classList.contains('locked')) { SFX.tap(); buzz(8); coach(t('wheelSoon', { rank: rankName(sim.MOOD_FROM) }), 3); rec.event('wheelLocked', {}); return; } if (phase === 'order' && wheelOn()) openWheel('order'); });
function pickWheel(id) {
  if (paused) return;
  const ctx = wheelCtx, me = g, w = sim.WHEEL[id];
  closeWheel(); if (!g?.model || !w) return;
  if (id === 'hire' && staff.length >= sim.STAFF_MAX) return;
  phase = 'stunt'; g.model.bubble.hide(); g.wheeled = id;
  const fin = tally({ type: 'wheel', action: id, mood: g.mood, who: `${save.day}:${day?.i}` }); rec.event('wheel', { action: id, mood: g.mood, when: ctx });
  for (const o of fin ?? []) floater({ x: innerWidth / 2, y: innerHeight * 0.3 }, `✓ ${doneText(o)} +${o.reward}`, 'gold');
  ({ kick_out: SFX.boing, slap: SFX.slap, fridge: SFX.whoosh, pan: SFX.sizzle, microwave: SFX.hum, cook_self: SFX.sizzle, lock_out: SFX.clunk, trash: SFX.crash, rob: SFX.jingle, hire: SFX.happy, fight: SFX.punch }[id] ?? SFX.tap)();
  if (w.stunt === 'fight') return fightStart(won => afterFight(won, me, ctx));
  art.view(['fridge', 'microwave', 'cook_self'].includes(id) ? 'left' : ['fly', 'into', 'out', 'join', 'shake'].includes(w.stunt) ? 'stunt' : 'serve');
  if (id === 'microwave') later(1100, () => SFX.ding()); if (id === 'trash') later(800, () => SFX.crash());
  art.stunt(g.model, w.stunt, { at: w.at, staffSlot: staff.length }, () => afterStunt(id, me, ctx));
}
function afterStunt(id, me, ctx) {
  if (me !== g) return;
  coach(t('p_' + id), 4);
  if (id === 'rob') { const n = sim.robTake(save, g.recipe); save.coins += n; day.robbed += n; hud(); store(); floater(worldPx(3.25, 1.9, 0.95), `+${n}`, 'gold'); return leaveNow(); }
  if (id === 'hire') { addStaff('hired', g.model, false); $('ticket').style.display = 'none'; return wait(1.0, nextGuest); }
  resumeAfter(ctx);
}
function afterFight(won, me, ctx) {
  if (me !== g) return;
  if (won) {
    coach(t('p_fight'), 4);
    if (ctx === 'payback') { g.joinAfter = true; phase = 'serve'; return payUp(); }
    if (addStaff('owed', g.model)) { $('ticket').style.display = 'none'; return wait(1.0, nextGuest); }
    return resumeAfter(ctx);
  }
  coach(t('fightLostLine'), 3); g.model?.play('emote-yes', true);
  if (ctx === 'payback') { phase = 'serve'; return payUp(); }
  g.sorted = 0; g.mood = null; phase = 'order'; art.view('serve'); wait(1.2, () => { if (phase === 'order') goCatch(); });
}
function resumeAfter(ctx) {
  art.view('serve');
  if (ctx === 'payback') { phase = 'serve'; return payUp(); }
  g.sorted = sim.wheelTip(g.mood); g.mood = null; phase = 'order';
  if (g.model) { g.model.face = -Math.PI * 0.6; g.model.bubble.show(null, g.sorted ? 'sorry' : 'angry'); }
  later(1000, () => { if (g?.model && phase === 'order') g.model.bubble.show(art.thumb(dishModel(g.recipe))); });
  wait(1.5, () => { if (phase === 'order') goCatch(); });
}
const goCatch = () => { if (storyOpen()) pendingCatch = g; else startCatch(); };
function leaveNow() {
  const m = g.model; $('ticket').style.display = 'none';
  if (m) { m.bubble.hide(); m.speed = 4; art.walkTo(m, 6.5, 1.6, () => { m.gone = true; }); m.play('sprint'); }
  wait(0.9, nextGuest);
}
// Burnt food, or a rude guest's dish under three stars, comes back: in your face.
function thrown() {
  phase = 'thrown'; const m = g.model;
  m?.play('attack-melee-right', true); m?.bubble.show(null, 'rude');
  g.bill.tip = 0; g.bill.total = g.bill.price;
  later(320, () => { SFX.splat(); splat(); art.shake(0.9); buzz([40, 30, 60]); if (dish) { art.world.remove(dish); dish = null; } });
  banner(t('thrown'), g.bill.strict ? t('strictSub', { n: g.bill.price }) : wheelOn() ? t('thrownSub') : '');
  rec.event('thrown', { recipe: g.recipe, mood: g.mood, strict: g.bill.strict ? 1 : 0 });
  wait(1.1, () => { if (phase !== 'thrown') return; if (wheelOn()) openWheel('payback'); else payUp(); });
}
function splat() {
  const el = $('splat'); el.innerHTML = '';
  const col = ['#ff6b4a', '#ffb347', '#a3d65c', '#e8524a'][Math.floor(Math.random() * 4)];
  for (let i = 0; i < 7; i++) { const b = document.createElement('i'); const r = 60 + Math.random() * 140; b.style.cssText = `left:${15 + Math.random() * 70}%;top:${20 + Math.random() * 55}%;width:${r}px;height:${r * (0.7 + Math.random() * 0.5)}px;background:${col}`; el.append(b); }
  if (g) { const img = document.createElement('img'); img.src = art.thumb(dishModel(g.recipe), 160); el.append(img); }
  el.style.display = 'block'; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(splat.t); splat.t = setTimeout(() => { el.style.display = 'none'; }, 1900);
}
// A fist fight: tap faster than they can swing.
// now: run the moment the fight ends (what it wins or costs); done: 0.9 s later, once its banner has shown.
function fightStart(done, now = null) {
  fight = { t: 0, taps: 0, need: sim.fightTaps(save.tier), done, now, over: false };
  g?.model?.play('attack-melee-right'); art.view('serve');
  $('fightTitle').textContent = t('fight'); $('fightHint').textContent = t('fightHint', { n: fight.need });
  $('fight').style.display = 'flex'; fightBars();
}
function fightBars() { $('fightYou').style.width = `${Math.min(100, (fight.taps / fight.need) * 100)}%`; $('fightThem').style.width = `${Math.min(100, (fight.t / sim.FIGHT_SECS) * 100)}%`; }
function fightTap() {
  if (!fight || fight.over || paused) return;
  fight.taps++; SFX.punch(); art.shake(0.25); buzz(8); fightBars();
  if (fight.taps >= fight.need) fightEnd(true);
}
function stepFight(dt) { if (!fight || fight.over) return; fight.t += dt; fightBars(); if (fight.t >= sim.FIGHT_SECS) fightEnd(false); }
function fightEnd(won) {
  const f = fight; f.over = true; fight = null;
  $('fight').style.display = 'none'; banner(t(won ? 'fightWon' : 'fightLost'));
  if (won) { SFX.star(); g?.model?.play('die', true); } else { SFX.wrong(); }
  rec.event('fight', { won, taps: f.taps, need: f.need });
  f.now?.(won);   // committed at once: a quit or a pause in the next 0.9 s cannot undo or delay it
  setTimeout(() => f.done(won), 900);
}
$('fightTap').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fightTap(); });
// Staff stand in the dining room: hired ones cost a wage at day end; a beaten guest works one free shift.
function addStaff(kind, model, walk = true) {
  if (staff.length >= sim.STAFF_MAX) { coach(t('staffFull'), 3); return false; }
  const m = { look: g?.look ?? 0, kind, name: NAMES[Math.floor(Math.random() * NAMES.length)], model, ...(kind === 'owed' ? { fresh: true } : {}) };
  staff.push(m); storeStaff(); if (day?.served) write(STAFF_DUE, '1');
  if (model) { model.bubble.hide(); if (walk) art.stunt(model, 'join', { staffSlot: staff.length - 1 }); }
  floater({ x: innerWidth / 2, y: innerHeight * 0.36 }, t(kind === 'hired' ? 'hiredLine' : 'owedLine', { name: m.name, n: sim.wage(save.tier) }), 'gold');
  rec.event('staff', { kind, n: staff.length });
  return true;
}
function staffIn() {
  staff.forEach((m, i) => art.guest(m.look).then(model => {
    if (!model || !staff.includes(m)) { if (model) model.gone = true; return; }
    m.model = model; const [x, z] = art.staffSpots[i % art.staffSpots.length]; model.g.position.set(x, 0, z); model.face = 0; model.play('idle');
  }));
}
function rebel(who) {
  phase = 'rebel'; g = null; art.view('serve');
  banner(t('rebel', { name: who.name }), t('rebelSub'));
  if (who.model) { art.walkTo(who.model, 3.25, 0.95, () => who.model?.play('attack-melee-right')); }
  rec.event('rebel', { name: who.name });
  const me = day;   // the fight ends on a wall-clock timer: a day left or replaced meanwhile (quit, Rush) drops the result
  wait(1.6, () => fightStart(won => {
    if (day !== me) return;
    if (won) { coach(t('rebelWon', { name: who.name }), 3); if (who.model) { const [x, z] = art.staffSpots[staff.indexOf(who) % art.staffSpots.length]; art.walkTo(who.model, x, z, () => { who.model.face = 0; }); } }
    else { coach(t('rebelQuit', { name: who.name }), 3); staff.splice(staff.indexOf(who), 1); storeStaff(); if (who.model) { who.model.speed = 4; art.walkTo(who.model, 6.5, 1.6, () => { who.model.gone = true; }); } }
    wait(1.2, nextGuest);
  }));
}



// ---------- rare visitors (tester t1, 2026-12-01): a famous chef tastes your food; a robber comes in.
let criticNext = false, robberNext = false;
// The heartbeat while a famous chef is in: a red pulse at the screen's edge and a heart, with a lub-dub (sound on).
const heart = { on: false, t: 0 };
function heartOn(on) { heart.on = on; heart.t = 0; $('heart').style.display = on ? 'block' : 'none'; }
function stepHeart(dt) {
  if (!heart.on) return;
  if ((heart.t -= dt) > 0) return;
  const fast = phase === 'catch' || phase === 'fry' || phase === 'micro' || phase === 'blend' || phase === 'chop';
  heart.t = fast ? 0.5 : 0.75;
  tone(62, 0.11, 0.22, 'sine', -20); later(150, () => { if (heart.on) tone(52, 0.13, 0.16, 'sine', -15); });
  buzz(12);
  if (!calm) { const el = $('heart'); el.classList.remove('beat'); void el.offsetWidth; el.classList.add('beat'); }
}
// Not pleased: the chef takes half your coins and leaves. Nothing is paid for the dish.
function criticFail() {
  if (!g?.critic || phase === 'verdict') return;
  phase = 'verdict'; heartOn(false); art.view('serve'); coach(null); gauge(null);
  const n = sim.halfOf(save.coins);
  save.coins -= n; day.criticTook += n; store(); hud();
  if (dish) { art.world.remove(dish); dish = null; }
  g.model?.play('attack-melee-right', true); g.model?.bubble.show(null, 'angry');
  SFX.wrong(); art.shake(0.6); buzz([60, 40, 80]);
  banner(t('criticLost'), t('criticTook', { name: g.critic, n }));
  floater({ x: innerWidth / 2, y: innerHeight * 0.3 }, `−${n}`, 'bad');
  rec.event('critic', { step: 'lost', took: n, restarts: g.restarts });
  wait(1.8, leaveNow);
}
// A robber walks in between guests. Three ways to deal with them.
let robber = null;
function robberCard(on) { $('robber').style.display = on ? 'flex' : 'none'; }
async function robbery() {
  phase = 'robber'; g = null; art.view('serve'); $('ticket').style.display = 'none';
  const me = day, take = sim.halfOf(save.coins), till = Math.min(save.coins, day.earned + day.tips);
  robber = { take, till, model: null };
  SFX.crash(); art.shake(0.5);   // the card carries the words
  rec.event('robber', { step: 'in', coins: save.coins });
  const m = await art.guest(7);
  if (me !== day || !robber) { if (m) m.gone = true; return; }
  robber.model = m;
  if (m) { m.speed = 3.4; art.walkTo(m, 3.25, 0.95, () => { m.face = -Math.PI * 0.6; m.play('attack-melee-right'); }); }
  $('robTill').textContent = t('robTill', { n: till }); $('robLine').textContent = t('robLine', { n: take });
  robberCard(true); $('rob_fight').focus({ preventScroll: true });
  heartOn(true);
}
function robbed(n, how) {
  n = Math.min(n, save.coins); save.coins -= n; day.stolen += n; store(); hud();
  if (n) { floater({ x: innerWidth / 2, y: innerHeight * 0.3 }, `−${n}`, 'bad'); SFX.jingle(); }
  rec.event('robber', { step: how, took: n });
}
function robberGone(won) {
  heartOn(false);
  const m = robber?.model; robber = null;
  if (m) { m.speed = 4.4; m.play('sprint'); art.walkTo(m, 6.5, 1.6, () => { m.gone = true; }); }
  wait(1.3, () => { if (day && phase === 'robber') nextGuest(); });
}
function robChoice(id) {
  if (!robber || paused || phase !== 'robber') return;
  robberCard(false); SFX.tap();
  if (id === 'give') { robbed(robber.till, 'gave'); banner(t('robGave', { n: robber.till })); return robberGone(false); }
  if (id === 'alarm') {
    SFX.ding(); later(200, () => SFX.ding());
    const ok = sim.rng(day.seed ^ 0x616c726d)() < 0.5;   // its own stream of the day seed (one robbery a day at most)
    if (ok) { banner(t('robAlarmOk')); rec.event('robber', { step: 'alarm', took: 0 }); } else { banner(t('robAlarmNo', { n: robber.take })); robbed(robber.take, 'alarmFailed'); }
    return robberGone(ok);
  }
  // fight: tap faster than they swing. Win: they drop a reward and run. Lose: they take half.
  heartOn(false);
  fightStart(won => {
    if (!robber) return;
    if (won) { const n = robber.won; banner(t('robWon', { n })); floater({ x: innerWidth / 2, y: innerHeight * 0.3 }, `+${n}`, 'gold'); robber.model?.play('die', true); }
    else banner(t('robLost', { n: robber.take }));
    robberGone(won);
  }, won => {   // the coins move the moment the fight ends
    if (!robber) return;
    if (won) { const n = robber.won = 10 + 6 * save.tier; save.coins += n; store(); hud(); rec.event('robber', { step: 'fightWon', reward: n }); }
    else robbed(robber.take, 'fightLost');
  });
}
for (const id of ['fight', 'give', 'alarm']) $('rob_' + id).addEventListener('click', e => { e.stopPropagation(); robChoice(id); });

// ---------- the Rush shift: one shift on a clock with one shared sky. The rules are in shift.js.
// Every seated guest's food falls at once, two things at a time and far apart. The ring round a falling thing is the
// colour of the guest it would go to. The tray holds only so much; one more pushes the oldest off.
const RUSH_KEY = 'kitchen-rush';                       // { plays, best: { tier: coins }, stars: { tier: n } }; its own key
// Read defensively: a damaged record must not break the menu or the end of a shift.
const readRush = () => {
  const raw = readJson(RUSH_KEY, null), ok = raw && typeof raw === 'object' && !Array.isArray(raw), out = { plays: 0, best: {}, stars: {}, nights: {}, night: 'rush', tried: {}, done: {}, turn: 0, rung: 0, fails: {}, rungs: {} };   // rung: ladder shifts cleared; fails: tries lost at a shift; rungs: best stars at a shift
  if (!ok) return out;
  if (Number.isFinite(raw.plays)) out.plays = Math.max(0, Math.floor(raw.plays));
  for (const [k, v] of Object.entries(raw.best && typeof raw.best === 'object' ? raw.best : {})) if (Number.isFinite(v)) out.best[k] = Math.max(0, Math.floor(v));
  for (const [k, v] of Object.entries(raw.stars && typeof raw.stars === 'object' ? raw.stars : {})) if (Number.isFinite(v)) out.stars[k] = Math.max(0, Math.min(3, Math.floor(v)));
  if (typeof raw.night === 'string' && sh.NIGHTS[raw.night]) out.night = raw.night;
  for (const id of sh.NIGHT_IDS) {
    if (raw.tried && typeof raw.tried === 'object' && raw.tried[id]) out.tried[id] = 1;
    const n = raw.nights && typeof raw.nights === 'object' ? raw.nights[id] : null; if (id === 'rush' || !n || typeof n !== 'object') continue;
    const book = out.nights[id] = { best: {}, stars: {} };
    for (const [k, v] of Object.entries(n.best && typeof n.best === 'object' ? n.best : {})) if (Number.isFinite(v)) book.best[k] = Math.max(0, Math.floor(v));
    for (const [k, v] of Object.entries(n.stars && typeof n.stars === 'object' ? n.stars : {})) if (Number.isFinite(v)) book.stars[k] = Math.max(0, Math.min(3, Math.floor(v)));
  }
  for (const id of Object.keys(sh.MISSIONS)) if (raw.done && typeof raw.done === 'object' && Number.isFinite(raw.done[id]) && raw.done[id] >= 1) out.done[id] = Math.min(999, Math.floor(raw.done[id]));   // missions done, by id
  if (Number.isFinite(raw.rung)) out.rung = Math.max(0, Math.min(sh.LADDER.length, Math.floor(raw.rung)));
  for (const f of ['fails', 'rungs']) for (const [k, v] of Object.entries(raw[f] && typeof raw[f] === 'object' ? raw[f] : {})) if (sh.LADDER[k] && Number.isFinite(v) && v >= 1) out[f][Number(k)] = Math.min(f === 'rungs' ? 3 : 99, Math.floor(v));
  if (Number.isFinite(raw.turn)) out.turn = Math.max(0, Math.floor(raw.turn) % 1e6);
  if (raw.seen && typeof raw.seen === 'object') out.seen = Object.fromEntries(['rich', 'rude', 'picky', 'sneaky', 'juggle'].filter(m => raw.seen[m]).map(m => [m, 1]));
  return out;
};
const rushSave = readRush();
// Another tab may have played since this page loaded: keep the higher best and stars of the two before writing.
function storeRush() {
  const there = readRush(), up = (mine, theirs) => { for (const f of ['best', 'stars']) for (const [k, v] of Object.entries(theirs?.[f] ?? {})) mine[f][k] = Math.max(mine[f][k] ?? 0, v); };
  up(rushSave, there); for (const id of Object.keys(there.nights)) up(nightBook(id), there.nights[id]);
  rushSave.plays = Math.max(rushSave.plays, there.plays); rushSave.turn = Math.max(rushSave.turn, there.turn); rushSave.rung = Math.max(rushSave.rung, there.rung); for (const f of ['fails', 'rungs']) for (const [k, v] of Object.entries(there[f])) rushSave[f][k] = Math.max(rushSave[f][k] ?? 0, v); for (const [k, v] of Object.entries(there.done)) rushSave.done[k] = Math.max(rushSave.done[k] ?? 0, v); rushSave.tried = { ...there.tried, ...rushSave.tried }; if (there.seen || rushSave.seen) rushSave.seen = { ...there.seen, ...rushSave.seen };
  writeJson(RUSH_KEY, rushSave);
}
// Nights: Rush hour, and from the second rank a Lunch rush. Each keeps its own best and stars.
const NIGHT_ICON = { rush: '🔥', lunch: '🥪' };
const nightBook = id => (id === 'rush' ? rushSave : (rushSave.nights[id] ??= { best: {}, stars: {} }));
// A mission inside a shift (shift.js MISSIONS). The first shift of the ladder has none, so it never shares the screen with the first hint.
const missionText = id => (id === 'trio' || id === 'seat' ? t('mis_' + id) : id === 'use_fight' ? t('mis_fight') : t('mis_use', { a: `${WHEEL_ICON[id.slice(4)]} ${t('w_' + id.slice(4))}` }));
const endMain = next => { $('nextDay').classList.toggle('main', next); $('toShop2').classList.toggle('main', !next); };
const starRow = n => '★'.repeat(n) + '☆'.repeat(3 - n);
// The ladder (shift.js LADDER): the Rush button plays the next shift not yet cleared. Under it one pip a shift: a cleared
// one can be played again for its stars, the first locked one says which rank opens it.
const rungAt = () => (rushSave.rung < sh.rungsOpen(save) ? rushSave.rung : null);   // null: every open shift is cleared, the button plays an open shift
const rungNeedNow = i => sh.rungNeed(sh.LADDER[i], rushSave.fails[i] ?? 0);
const rungLabel = i => { const R = sh.LADDER[i]; return `${NIGHT_ICON[R.night]} ${t('shiftN', { n: i + 1 })}`; };
const rungGoal = i => { const R = sh.LADDER[i], n = rungNeedNow(i); return `${R.mission && !(sh.rungWaived(rushSave.fails[i] ?? 0)) ? missionText(R.mission) + ' · ' : ''}${'★'.repeat(n)}`; };
function nightMenu() {
  const open = sh.rungsOpen(save); if (pickRung != null && !(pickRung <= rushSave.rung && pickRung < open)) pickRung = null;
  const at = pickRung ?? rungAt();
  $('laneRush').textContent = at == null ? t('rush') : t('laneRush', { n: at + 1, m: sh.LADDER.length });
  $('rush').innerHTML = at == null ? `🔥 ${esc(t('shiftOpen'))} <small>${starRow(rushSave.stars?.[save.tier] ?? 0)}</small>` : `${esc(rungLabel(at))} <small>${esc(pickRung != null ? '★★★' : rungGoal(at))}</small>`;   /* a picked shift is a cleared one, played again for three stars */
  const pips = sh.LADDER.slice(0, Math.min(sh.LADDER.length, open + 1)).map((R, i) => (i >= open ? `<button class="pip lock" data-lock="${R.from}">🔒</button>` : `<button aria-pressed="${i === pickRung}" class="pip${i === at ? ' at' : ''}${i > rushSave.rung ? ' lock' : ''}" data-rung="${i}"${i > rushSave.rung ? ' disabled' : ''}><b>${i + 1}</b><i>${i < rushSave.rung || rushSave.rungs[i] ? starRow(rushSave.rungs[i] ?? 0) : NIGHT_ICON[R.night]}</i></button>`)).join('');
  $('nights').innerHTML = save.tutorial && rushSave.plays ? pips : '';
  $('nights').querySelector('.at')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
}
$('nights').addEventListener('click', ev => {
  const lock = ev.target.closest('[data-lock]'); if (lock) { SFX.tap(); $('lockLine').textContent = t('shiftLock', { n: sh.rungsOpen(save) + 1, r: rankName(Number(lock.dataset.lock)) }); return; }
  const b = ev.target.closest('[data-rung]'); if (!b) return;
  const i = Number(b.dataset.rung); snd.unlock(); if (screen !== 'menu' || rush || !(i <= rushSave.rung && i < sh.rungsOpen(save))) return;
  pickRung = i === pickRung || i === rungAt() ? null : i; SFX.tap(); nightMenu();   // a second tap puts the button back on the next shift
  $('nights').querySelector(`[data-rung="${i}"]`)?.focus({ preventScroll: true });   // a number picks the shift; the Rush button plays it
  $('rush').classList.remove('pop'); void $('rush').offsetWidth; $('rush').classList.add('pop');
});
const SEAT_COLOR = ['#ff7a4d', '#3fb6ff', '#a97bff', '#4fcf7a', '#ffc933'];
let rush = null, lastMode = 'day', rushSeed = null, rushNight = null, lastNight = 'rush', rushMission, rushRung, lastRung = null, lastReplay = false;   // rushMission: a mission forced by the test hook (null forces none)
const URGENT = 0.3;                                    // share of patience left at which a ticket, its guest's halo and its food's rings blink
let spareRings = 0;
const rings = new Map();                               // falling item n -> ring mesh
let ringGeo = null;
function clearRush() {
  clearPeople(); $('swap').style.display = 'none'; swapWas = '';
  for (const n of [...rings.keys()]) dropRing(n);
  $('rushMission').style.display = 'none'; chipWas = ''; chipDone = false; document.body.classList.remove('mis', 'nerve');
  $('rail').style.display = 'none'; $('rushHud').style.display = 'none'; $('rail').innerHTML = ''; $('acts').style.display = 'none'; actsFor = null; document.body.classList.remove('sky'); if (fight) { fight.over = true; fight = null; $('fight').style.display = 'none'; }
}
function beginRush() {
  if (graphics.blocked()) return;
  paceId = opts.get('pace'); art.register.reset?.();
  if (menuGuest) { menuGuest.gone = true; menuGuest = null; }
  for (const m of art.guests) m.gone = true;
  const seed = rushSeed ?? (query.has('seed') ? Number(query.get('seed')) >>> 0 : (Date.now() ^ 0x9e3779b1) >>> 0); rushSeed = null;
  clearCatch(); clearRush(); for (const m of cook?.items ?? []) art.world.remove(m); for (const b of cook?.bits ?? []) art.world.remove(b.m); for (const p of cook?.pieces ?? []) art.world.remove(p.m); cook = null; g = null; waits = [];
  storeRush();   // another tab may have played: take its plays, cleared shifts and done missions before choosing
  // A forced night or mission (the test hook) is an open shift; otherwise the picked shift, or the next one to clear.
  const ri = rushNight != null || rushMission !== undefined ? null : rushRung ?? rungAt(), R = ri != null ? sh.LADDER[ri] : null; rushRung = undefined; lastRung = ri; lastReplay = ri != null && ri < rushSave.rung;   // a cleared shift picked again: Again plays the same one
  const night = R ? R.night : rushNight ?? 'rush'; rushNight = null; lastNight = night;
  trayX = trayTarget = 0;
  const firstNight = night !== 'rush' && !rushSave.tried[night];
  const mission = R ? R.mission : rushMission !== undefined ? rushMission : sh.missionFor(save, rushSave.done, rushSave.turn); rushMission = undefined;
  gear = [...new Set([...readGear(), ...gear])];
  rushMul = sim.rushOf(paceId, gradeNow());
  rush = sh.newShift({ save, seed, night, mission, speed: rushMul.catch, ease: pace().x, gear, juggle: opts.get('juggle') === 'juggle' });   // the switching mode is fixed when the shift starts, as the pace is
  rush.rung = ri; rush.replay = lastReplay; rush.fails = ri != null ? rushSave.fails[ri] ?? 0 : 0;   // what it takes to move up is fixed here: a save merged from another tab mid-shift does not change it
  rush.need = ri != null ? (lastReplay ? 3 : rungNeedNow(ri)) : 0; rush.waived = ri != null && !lastReplay && !!R.mission && sh.rungWaived(rush.fails);
  if (!rushSave.tried[night]) { rushSave.tried[night] = 1; storeRush(); }
  day = { rush, plan: [], i: 0, served: 0, earned: 0, tips: 0, stars: [], seed, t0: clock, extras: 0, robbed: 0, rebels: [], line: null, next: 0, arriveT: 0, lost: 0, pickT: 0 };
  lastMode = 'rush';
  song?.start(seed);
  rec.start({ ...tamperMark(), mode: 'rush', night, juggle: rush.juggle ? 1 : 0, lag: opts.get('lag'), grade: +gradeNow().toFixed(2), x: +rushMul.catch.toFixed(2), gear: Object.keys(rush.G).join(' '), mission: rush.mission, rung: ri != null ? ri + 1 : 0, need: rush.need, fails: ri != null ? rushSave.fails[ri] ?? 0 : 0, people: opts.get('people'), pace: opts.get('pace'), day: save.day, tier: save.tier, tutorial: false, look: lookId, tool: tools.use, trayskin: trays.use, sound: save.sound, music: musicOn });
  paused = false; snd.release(); show('play'); hud();
  toSky();
  banner(ri != null ? t('shiftN', { n: ri + 1 }) : t(night === 'rush' ? 'rushGo' : 'night_' + night), ri != null && ri > 0 ? `${t('night_' + night)}${lastReplay ? '' : ` · ${t('shiftNeed', { s: '★'.repeat(rush.need) })}`}` : t(night === 'rush' ? 'rushGoSub' : 'nightGo_' + night));
  rushCaught = false; rushChip(); if (firstNight) coach(t('nightSub_' + night, { s: rush.secs }), 8); else if (rush.mission && !rush.waived && !lastReplay) coach(ri != null ? t('shiftGo', { m: missionText(rush.mission) + t('misHow'), s: '★'.repeat(rush.need) }) : t('misGo', { m: missionText(rush.mission) + (rush.mission === 'seat' ? '' : t('misHow')), n: sh.missionPay(save, night) }), 8); else if ((rushSave.plays ?? 0) < 2) coach(t(matchMedia('(pointer: coarse)').matches ? 'rushDrag' : 'rushDragKeys'));   // first the control, then the rules
  if (rush.juggle && !rushSave.seen?.juggle) { rushSave.seen = { ...rushSave.seen, juggle: 1 }; storeRush(); coach(t('juggleCoach'), 10); }   // once: what the switching mode changes
}
function toSky() {
  if (rush) rush.away = false;
  phase = 'sky'; g = null; cook = null; document.body.classList.add('sky'); art.view('catch'); $('ticket').style.display = 'none'; gauge(null);
  redrawTray(); rail();
}
function redrawTray(newest = null) {
  art.tray.load.clear();
  for (const it of rush.sky.tray) {
    const m = art.item(itemModel(it.id), 0.27);
    landOnTray(m, it); if (it !== newest) m.userData.drop = 0;
  }
}
function seatOf(e) { if (e.seat == null) { const used = new Set(rush.line.map(x => x.seat)); e.seat = [0, 1, 2, 3, 4].find(i => !used.has(i)) ?? 0; } return e.seat; }
function rail() {
  const s = rush; if (!s) return;
  // One column per seat, so a ticket stays over its guest and nothing shifts when somebody leaves.
  const cols = Array.from({ length: Math.max(s.seats, ...s.line.map(e => seatOf(e) + 1)) }, (_, i) => s.line.find(e => seatOf(e) === i));
  $('rail').innerHTML = cols.map(e => {
    if (!e) return '<div class="chip gap"></div>';
    const needN = Object.values(e.need).reduce((a, b) => a + b, 0), icons = Object.entries(e.need).flatMap(([id, n]) => Array.from({ length: n }, (_, i) => `<span class="${i < (e.got[id] ?? 0) ? 'got' : ''}"><img alt="" class="${i < (e.got[id] ?? 0) ? 'got' : ''}" src="${art.thumb(itemModel(id))}"></span>`)).join('');
    return `<div class="chip${e.ready ? ' ready' : ''}${e.kind === 'rich' ? ' rich' : ''}" data-n="${e.n}" style="--c:${SEAT_COLOR[seatOf(e)]}"><div class="top"><img alt="" src="${art.thumb(dishModel(e.recipe))}"><b>${e.kind === 'rich' ? '💎' : ''}${e.mood ? MOOD_ICON[e.mood] : ''}${e.frozen > 0 ? '🧊' : ''}${e.self ? '👨‍🍳' : ''}<i class="coin"></i>${e.price}</b></div><div class="need${needN > 4 ? ' lots' : needN > 3 ? ' many' : ''}">${icons}</div><div class="pat"><i></i></div></div>`;
  }).join('');
  railBars(); syncPeople();
  const rb = $('rail').getBoundingClientRect(); if (rb.height) { $('rushMission').style.top = `${Math.round(rb.bottom + 7)}px`; document.body.style.setProperty('--rb', `${Math.round(rb.bottom)}px`); }   // the mission chip sits under the tickets, however tall they are
}
// ---------- people in a Rush: every guest in the line stands in front of the counter, on a spot in their ticket's
// colour. They only show what the shift (shift.js) already decided: nothing here changes a rule, a clock or a coin.
// One entry per guest: { e, seat, m (the model, once loaded), ring, state: 'in' | 'wait' | 'busy' | 'out', then }.
const SEAT_SPOT = [[-0.72, 1.5], [0, 1.66], [0.72, 1.5], [-0.36, 2.2], [0.36, 2.2]], DOOR = [5.2, 1.2], PASS = [3.25, 0.95];
const people = new Map();
const WIDE_TALL = 0.66, WIDE_ROOM = 1.2;   // a screen wider than tall: smaller guests, and the catching camera steps back and looks lower so their faces show
let peopleGen = 0, ringGeoP = null, haloGeo = null, TALL = 1.0;
const haloMat = [];
const peopleOn = () => opts.get('people') === 'on';
// A turned phone or a resized window: guests are built at one height, so build them again.
addEventListener('resize', () => { if (rush) rail();   // the tickets change height at 620 px tall: the mission chip and banner follow
  if (rush && people.size && TALL !== (art.wide() ? WIDE_TALL : 1.0)) { clearPeople(); syncPeople(); } });
function clearPeople() { peopleGen++; art.setRoom(1); for (const p of people.values()) { if (p.m) p.m.gone = true; dropSpot(p); } people.clear(); }
function dropSpot(p) { if (p.ring) { art.world.remove(p.ring); p.ring.material.dispose(); p.ring = null; } }
// Called whenever the line changes: new guests walk in, guests no longer in the line go.
function syncPeople() {
  const s = rush; if (!s) return;
  if (!peopleOn()) { clearPeople(); return; }   // switched off, here or in another tab
  if (!people.size) TALL = art.wide() ? WIDE_TALL : 1.0;
  for (const e of s.line) if (!people.has(e.n)) addPerson(e);
  // Built again mid-shift (a turned phone, the setting switched back on): the guest whose food is on the board goes to the pass.
  if (s.at && !s.line.includes(s.at) && !people.has(s.at.n)) { addPerson(s.at); const p = people.get(s.at.n); p.state = 'out'; p.how = 'cook'; dropSpot(p); }
  for (const p of people.values()) if (p.state !== 'out' && !s.line.includes(p.e)) personOut(p, p.how ?? (s.at === p.e ? 'cook' : 'walk'));
}
async function addPerson(e) {
  const gen = peopleGen, seat = seatOf(e), [x, z] = SEAT_SPOT[seat], p = { e, seat, m: null, ring: null, state: 'in', then: null, how: null, low: false };
  people.set(e.n, p);
  ringGeoP ??= new art.THREE.RingGeometry(0.2, 0.3, 28);
  p.ring = new art.THREE.Mesh(ringGeoP, new art.THREE.MeshBasicMaterial({ color: SEAT_COLOR[seat], transparent: true, opacity: 0.9, side: art.THREE.DoubleSide }));
  p.ring.rotation.x = -Math.PI / 2; p.ring.position.set(x, 0.02, z); art.world.add(p.ring);
  const m = await art.guest(e.look, TALL);
  if (gen !== peopleGen || people.get(e.n) !== p) { if (m) m.gone = true; return; }   // the shift ended, or they left, while the model loaded
  if (!m) { if (p.state === 'out') people.delete(e.n); return dropSpot(p); }   // no model: the ticket alone
  p.m = m; m.speed = 3.2; m.g.position.set(2.4, 0, 2.2); art.setRoom(WIDE_ROOM);   // room only once somebody stands there
  // The same ring that marks their food in the sky sits over their head.
  haloGeo ??= new art.THREE.TorusGeometry(0.17, 0.03, 8, 28);
  p.halo = new art.THREE.Mesh(haloGeo, haloMat[seat] ??= new art.THREE.MeshBasicMaterial({ color: SEAT_COLOR[seat] })); p.halo.rotation.x = Math.PI / 2; p.halo.scale.setScalar(TALL); p.halo.position.set(0, TALL * 1.1, 0); m.g.add(p.halo);
  if (p.state === 'out') return personOut(p, p.how, true);
  art.walkTo(m, x, z, () => { if (p.state !== 'in') return; p.state = 'wait'; m.face = 0; m.play('idle'); personNext(p); });
}
function personNext(p) { const f = p.then; p.then = null; f?.(); }
// A short show on the spot (a stunt from the ordinary day's wheel), with the shift still running underneath.
function personShow(p, kind, opt = {}) {
  if (!p?.m || p.state !== 'wait') return;
  p.state = 'busy';
  art.stunt(p.m, kind, opt, () => { if (p.state !== 'busy') return; p.state = 'wait'; p.m.face = 0; p.m.play('idle'); p.low = false; if (people.get(p.e.n) === p && !rush?.line.includes(p.e)) personOut(p, p.how ?? 'walk'); else personNext(p); });
}
function personCheer(p, clip = 'jump') { if (!p?.m || p.state !== 'wait') return; const m = p.m; m.play(clip, true); p.due = { at: clock + 0.7, fn: () => { if (p.state === 'wait' && !m.gone) { p.low = false; m.play('idle'); } } }; }   // due: on the game's clock, so a pause holds it
// how: 'walk' (gave up), 'cook' (their food is on the board: they wait at the pass), 'happy', 'boot', 'join'.
function personOut(p, how, now = false) {
  p.how = how; dropSpot(p);
  if (p.state === 'busy' && !now) return;   // the show ends first, then they go
  const m = p.m; p.state = 'out'; if (!m) { if (people.get(p.e.n) === p) people.delete(p.e.n); return; }
  const off = () => { m.gone = true; if (people.get(p.e.n) === p) people.delete(p.e.n); };
  if (how === 'cook') { m.speed = 3.2; return art.walkTo(m, PASS[0], PASS[1], () => { m.face = -Math.PI * 0.6; m.play('idle'); p.atPass = true; if (p.paid) personPaid(p); }); }
  if (how === 'boot') return art.stunt(m, 'boot', {}, off);
  if (how === 'join') { m.speed = 2.6; return art.walkTo(m, -2.6, 2.4, off); }
  m.speed = how === 'happy' ? 2.6 : 2.0; if (how === 'walk') m.bubble.show(null, 'angry');
  art.walkTo(m, DOOR[0], DOOR[1], off);
}
function personPaid(p) {
  const m = p.m; p.paid = true; if (!m || !p.atPass) return;
  m.bubble.show(null, 'happy'); m.play('emote-yes', true);
  p.due = { at: clock + 0.9, fn: () => { if (m.gone) return; m.bubble.hide(); m.speed = 2.6; art.walkTo(m, DOOR[0], DOOR[1], () => { m.gone = true; if (people.get(p.e.n) === p) people.delete(p.e.n); }); } };
}
// The show for each wheel action in a Rush.
const PERSON_SHOW = { slap: ['spin'], fridge: ['into', { at: 'fridge' }], pan: ['hop'], microwave: ['into', { at: 'micro' }], trash: ['into', { at: 'trash' }], fight: ['spin'] };
function personAct(e, id, out) {
  const p = people.get(e.n); if (!p) return;
  if (out.gone) { p.how = id === 'hire' ? 'join' : id === 'kick_out' ? 'boot' : 'walk'; if (id === 'rob' && p.state === 'wait') personShow(p, 'shake'); return; }
  const show = PERSON_SHOW[id]; if (!show) return personCheer(p, 'emote-no');
  if (p.state !== 'wait') p.then = () => personShow(p, ...show); else personShow(p, ...show);   // still walking in, or mid-show: next
}
// Once a frame: a guest whose patience is nearly gone fidgets.
let liftAt = 0, lift = 0;
function stepPeople() {
  // On a wide screen the floor is out of view: lift everyone until the face shows, but never over the tray.
  if (people.size && phase === 'sky' && art.cam.name === 'catch' && art.cam.pos.distanceTo(art.cam.wantPos) < 0.02 && clock - liftAt > 0.5) {
    liftAt = clock; const V = art.THREE.Vector3, trayPx = art.toScreen(new V(0, LANE.y0 - 0.14, LANE.z)).y; let best = 0;
    for (let l = 0; l <= 0.9; l += 0.03) { if (art.toScreen(new V(0, l + TALL * 1.16, SEAT_SPOT[0][1])).y < trayPx + 14) break; best = l; if (art.toScreen(new V(0, l + TALL * (art.wide() ? 0.25 : 0.35), SEAT_SPOT[0][1])).y <= innerHeight - 4) break; }
    lift = best;
  }
  for (const p of people.values()) {
    if (p.due && clock >= p.due.at) { const f = p.due.fn; p.due = null; f(); }
    if (p.m && (p.state === 'wait' || p.state === 'in')) p.m.g.position.y += (lift - p.m.g.position.y) * 0.2;
    if (p.halo && p.state !== 'wait') p.halo.visible = true;
    if (p.state !== 'wait' || !p.m) continue;
    const low = p.e.left / p.e.full < 0.2 && !(p.e.frozen > 0);
    if (low !== p.low) { p.low = low; p.m.play(low ? 'emote-no' : 'idle'); }
    if (p.halo) p.halo.visible = calm || !(p.e.left / p.e.full < URGENT && !(p.e.frozen > 0)) || Math.sin(clock * 14) > -0.3;   // an urgent guest's halo blinks with the ticket (steady under reduced motion)
  }
}
// ---------- the wheel in a Rush: tap a guest's ticket. The rules and the prices are in shift.js (act).
let actsFor = null, actsAt = 0, rushHinted = false, rushCaught = true;
// A tap on a ticket. The tickets are redrawn whenever anything is caught, so the node under the finger can be replaced
// between press and release and a click on it would be lost: remember the guest at the press and open at the release.
let chipDown = null;
$('rail').addEventListener('pointerdown', ev => { const c = ev.target.closest?.('.chip'); chipDown = c ? { n: Number(c.dataset.n), x: ev.clientX, y: ev.clientY, t: performance.now(), id: ev.pointerId } : null; ev.stopPropagation(); });
addEventListener('pointerup', ev => {
  const d = chipDown; if (!d || d.id !== ev.pointerId) return; chipDown = null;
  if (performance.now() - d.t > 700 || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 16) return;
  const e = rush?.line.find(x => x.n === d.n); if (e) openActs(e);
}, true);
addEventListener('pointercancel', () => { chipDown = null; }, true);
function openActs(e) {
  const s = rush; if (s?.away && phase === 'sky') { floater({ x: innerWidth / 2, y: innerHeight * 0.3 }, t('awayNoActs'), 'bad'); SFX.wrong(); return; }   // the wheel is for a cook with no dish at the counter
  if (!s || phase !== 'sky' || s.at || s.hold || paused || fight || actsFor) return;
  if (s.nerve <= 0) { floater({ x: innerWidth / 2, y: innerHeight * 0.3 }, t('actsNone'), 'bad'); SFX.wrong(); return; }
  if (e.ready) return;
  actsFor = e; actsAt = performance.now(); s.hold = true; SFX.spin(); coach(null);
  $('actsHead').innerHTML = `<img alt="" src="${art.thumb(dishModel(e.recipe))}"><b style="color:${SEAT_COLOR[seatOf(e)]}">●</b> ${esc(t('r_' + e.recipe))} <span>${esc(t('actsLeft', { n: s.nerve }))}</span>`;
  $('actsList').innerHTML = sh.ACTS.map(id => `<button data-a="${id}" ${sh.canAct(s, e, id) ? '' : 'disabled'}><span>${WHEEL_ICON[id]}</span><b>${esc(t('w_' + id))}</b><small>${esc(t((sh.canAct(s, e, id) ? 'ra_' : 'rn_') + id))}</small></button>`).join('');
  for (const b of $('actsList').children) b.addEventListener('click', ev => { ev.stopPropagation(); doAct(b.dataset.a); });
  $('acts').style.display = 'flex';
}
function closeActs() { $('acts').style.display = 'none'; actsFor = null; if (rush && !fight) rush.hold = false; }
$('actsClose').addEventListener('click', e => { e.stopPropagation(); SFX.tap(); closeActs(); });
function doAct(id) {
  const s = rush, e = actsFor; if (!s || !e || performance.now() - actsAt < 250) return;
  if (id === 'fight') { $('acts').style.display = 'none'; actsFor = null; if (!sh.canAct(s, e, id)) { s.hold = false; return; } e.fighting = true; return fightStart(() => { if (rush !== s) return; s.hold = false; art.view('catch'); }, won => { if (rush !== s) return; e.fighting = false; applyAct(e, id, won); }); }   // e.fighting: they do not walk out mid-fight
  closeActs(); applyAct(e, id, false);
}
function applyAct(e, id, won) {
  const s = rush, mood = e.mood, out = sh.act(s, e, id, won); if (!out) return;
  ({ kick_out: SFX.boing, slap: SFX.slap, fridge: SFX.whoosh, pan: SFX.sizzle, microwave: SFX.ding, cook_self: SFX.sizzle, lock_out: SFX.clunk, trash: SFX.crash, rob: SFX.jingle, hire: SFX.happy, fight: SFX.punch }[id] ?? SFX.tap)();
  const fin = tally({ type: 'wheel', action: id, mood }); for (const o of fin ?? []) floater({ x: innerWidth / 2, y: innerHeight * 0.36 }, `✓ ${doneText(o)} +${o.reward}`, 'gold');
  rec.event('wheel', { action: id, mood: e.mood, when: 'rush', left: Math.round(e.left), won: id === 'fight' ? won : undefined });
  const at = { x: innerWidth / 2, y: innerHeight * 0.3 };
  floater(at, `${WHEEL_ICON[id]} ${t('rd_' + id + (id === 'fight' && !won ? '_lost' : ''), { n: out.coins })}`, out.closed || (id === 'fight' && !won) ? 'bad' : 'gold');
  art.shake(id === 'pan' || id === 'slap' || id === 'fight' ? 0.9 : 0.4); buzz(25);
  if (out.coins) { SFX.coin(); }
  if (out.closed) { banner(t('rushClosed'), t('rushClosedSub')); }
  else if (id === 'rob' || (id === 'fight' && !won)) floater({ x: innerWidth / 2, y: innerHeight * 0.36 }, t('rushStrike', { n: Math.min(s.strikes, sh.RUSH.strikes), of: sh.RUSH.strikes }), 'bad');
  personAct(e, id, out);
  redrawTray(); rail();
}

function railBars() {
  const s = rush, el = $('rail');
  s.line.forEach(e => {
    const c = el.querySelector(`[data-n="${e.n}"]`); if (!c) return;
    const f = Math.max(0, e.left / e.full), bar = c.lastElementChild.firstElementChild;
    bar.style.transform = `scaleX(${f})`; bar.style.background = f < 0.2 ? '#ff5a5a' : f < 0.5 ? '#ffb347' : '#6fd36f';
    c.classList.toggle('hot', f < URGENT && !(e.frozen > 0)); c.classList.toggle('iced', e.frozen > 0);
    if (f < 0.35 && s.nerve > 0 && !e.ready && !rushHinted && !actsFor && phase === 'sky' && !s.at && Object.keys(s.acts).length === 0 && rushSave.plays < 4) { rushHinted = true; const r = c.getBoundingClientRect(); floater({ x: r.left + r.width / 2, y: r.bottom + 26 }, t('actsHint'), 'gold'); }
  });
  const left = Math.max(0, s.secs - s.t), tg = sh.targets(save, s.night), next = tg.find(x => s.coins < x);
  const up = Math.ceil(left); $('rushClock').textContent = s.doors ? `${Math.floor(up / 60)}:${String(up % 60).padStart(2, '0')}` : t('rushLast');
  $('rushClock').classList.toggle('low', s.doors && left < 15);
  $('rushStrikes').textContent = '✗'.repeat(Math.min(3, s.strikes)) + '·'.repeat(Math.max(0, 3 - s.strikes));
  $('rushBuzz').textContent = s.buzz ? `🔥${s.buzz}` : '';
  $('rushNerve').textContent = `🎡${s.nerve}`; document.body.classList.toggle('nerve', s.nerve > 0);
  $('rushCoins').textContent = next ? `${s.coins}/${next}` : `${s.coins}`;
  $('rushStars').textContent = '★'.repeat(sh.starsOf(s));
  $('rushTray').textContent = `${s.sky.tray.length}/${s.holds}`;
  $('rushTray').classList.toggle('full', s.sky.tray.length >= s.holds);
  rushChip(); stepPeople();
}
// The mission chip under the tickets: what to do, a tick once it holds, struck out once it cannot be done.
let chipWas = '', chipDone = false;
function rushChip() {
  const s = rush, el = $('rushMission'), id = s?.mission;
  document.body.classList.toggle('mis', !!id);   // the banner sits a line lower while the chip is up
  const have = s ? sh.starsOf(s) : 0;
  const stars = s?.rung != null ? `${'★'.repeat(Math.min(have, s.need))}${'☆'.repeat(Math.max(0, s.need - have))}` : '';
  if (s && s.rung != null && (!id || s.waived || s.replay)) {   // a ladder shift with no mission (or one played again): the chip is the stars
    const key = 'need' + Math.min(have, s.need), done = have >= s.need;
    document.body.classList.add('mis'); if (key === chipWas) return;
    if (chipWas && done) SFX.star();
    chipWas = key; el.className = done ? 'done' : 'todo'; el.style.display = 'block'; el.textContent = `${done ? '✓' : '🎯'} ${t(s.replay ? 'shiftStars' : 'shiftChip')} ${stars}`; return;
  }
  if (!id) { if (chipWas) { el.style.display = 'none'; chipWas = ''; chipDone = false; } return; }
  const M = sh.MISSIONS[id], holds = sh.missionHolds(s), star = sh.starsOf(s) >= 1, lost = sh.missionLost(s) && !fight;
  // On the ladder the chip is green only when the whole goal is met: the mission and the stars. The tick is the mission's own.
  const all = holds && (s.rung != null ? have >= s.need : true), state = all ? (M.keep ? 'keep' : 'done') : lost ? 'lost' : 'todo', key = id + state + holds + (holds && star) + (s.rung != null ? have : '');
  if (key === chipWas) return;
  if (chipWas && holds && !chipDone && !M.keep) { SFX.star(); const r = el.getBoundingClientRect(); floater({ x: r.left + r.width / 2, y: r.bottom + 18 }, '✓', 'gold'); }   // once, when the mission itself is done
  chipDone = holds;
  chipWas = key; el.className = state; el.style.display = 'block'; el.textContent = `${holds ? '✓' : lost ? '✗' : '🎯'} ${missionText(id)}${s.rung != null ? ` · ${stars}` : !holds ? '' : star ? ` · +${sh.missionPay(save, s.night)}` : ' · ☆'}`;   // ☆: the star it still needs
}
function stepRush(dt) {
  const s = rush;
  if (storyOpen()) return;
  const ev = []; for (let left = dt; left > 1e-6; left -= 0.034) ev.push(...sh.stepShift(s, Math.min(0.034, left), trayX / LANE.s));
  let redraw = false, changed = false;
  for (const e of ev) {
    if (e.type === 'arrive') { changed = true; SFX.tap(); const mark = e.e.kind === 'rich' ? 'rich' : e.e.mood; if (mark && s.t > 6 && !rushSave.seen?.[mark]) { rushSave.seen = { ...rushSave.seen, [mark]: 1 }; storeRush(); floater({ x: innerWidth / 2, y: innerHeight * 0.4 }, t('rushMark_' + mark), 'gold'); } rec.event('arrive', { recipe: e.e.recipe, kind: e.e.kind, mood: e.e.mood }); }
    else if (e.type === 'turned') { floater({ x: innerWidth / 2, y: innerHeight * 0.2 }, t('rushTurned'), 'bad'); rec.event('turned', { recipe: e.e.recipe }); }
    else if (e.type === 'walkout') {
      changed = redraw = true; day.lost++; SFX.wrong(); buzz([60, 40, 60]); art.shake(0.8);
      floater({ x: innerWidth / 2, y: innerHeight * 0.24 }, `${t('walkout', { what: t('r_' + e.e.recipe) })} ${t('rushStrike', { n: Math.min(s.strikes, sh.RUSH.strikes), of: sh.RUSH.strikes })}`, 'bad');
      rec.event('walkout', { recipe: e.e.recipe, kind: e.e.kind, strikes: s.strikes });
    } else if (e.type === 'bell') { banner(t('rushBell'), t('rushBellSub')); SFX.star(); }
    else if (e.type === 'closed') { banner(t('rushClosed'), t('rushClosedSub')); SFX.burnt?.(); }
    else if (e.type === 'caught') {
      if (!rushCaught) { rushCaught = true; if (!rushSave.plays) coach(t('rushCoach'), 9); else coach(null); }
      changed = true; dropMesh(e.it.n); redrawTray(e.it);
      SFX.catch(s.sky.tray.length); buzz(12); art.tray.bump();
      art.burst(new art.THREE.Vector3(trayX, LANE.y0 + 0.05, LANE.z), { n: 8, color: SEAT_COLOR[seatOf(e.e)], speed: 1.2, up: 1.4, size: 0.03, life: 0.5 });
      if (musicOn) song?.ember();
      personCheer(people.get(e.e.n));
    } else if (e.type === 'pushed') { changed = redraw = true; SFX.whoosh(); floater(worldPx(trayX, LANE.y0 + 0.3), t('rushPushed'), 'bad'); const m = art.item(itemModel(e.it.id), 0.25); flyAway(m, trayX); }
    else if (e.type === 'clatter') {
      changed = redraw = true; day.extras++; const m = meshes.get(e.it.n); meshes.delete(e.it.n); dropRing(e.it.n); if (m) { art.world.remove(m); flyAway(m, trayX); }
      if (e.lost) flyAway(art.item(itemModel(e.lost.id), 0.25), trayX);
      SFX.wrong(); buzz([40, 60, 40]); art.shake(1); floater(worldPx(trayX, LANE.y0 + 0.35), t(e.lost ? 'rushWrongLost' : 'rushWrong'), 'bad'); song?.hit();
    } else if (e.type === 'ready') { changed = true; SFX.good(); personCheer(people.get(e.e.n), 'emote-yes'); }
    else if (e.type === 'selfserved') {
      changed = redraw = true; day.served++; save.served++; day.earned += e.bill.price; day.stars.push(e.bill.stars);
      floater({ x: innerWidth / 2, y: innerHeight * 0.26 }, `👨‍🍳 +${e.bill.total}`, 'gold'); SFX.coin();
      rec.event('serve', { recipe: e.e.recipe, stars: e.bill.stars, coins: e.bill.total, buzz: s.buzz, self: true });
      { const p = people.get(e.e.n); if (p) p.how = 'happy'; }
    }
    else if (e.type === 'missed') { dropMesh(e.it.n); }
  }
  if (redraw) redrawTray();
  if (changed) rail();
  // Falling things and their rings.
  const live = new Set();
  // Whose ring: the lowest of an ingredient is for the most urgent guest who lacks it, the next one for the next such guest.
  // One more than anybody lacks is a spare: it only matters if the one under it is missed, so its ring is faint.
  const claim = new Map();
  const skyOn = phase === 'sky' && (!s.at || s.away);   // switching freely, the sky falls while a dish is left
  if (skyOn) {
    const wants = {};
    for (const e of s.line.slice().sort((a, b) => a.left - b.left)) if (!e.ready) for (const [id, n] of Object.entries(e.need)) for (let k = (e.got[id] ?? 0); k < n; k++) (wants[id] ??= []).push(e);
    // Only what can still be caught claims; two of one thing falling level (the two sides of a pair) share the claim,
    // because whichever is caught goes to the same guest.
    const last = {};
    for (const it of s.sky.items.filter(x => x.state === 'fall' && !sim.isJunk(x.id) && x.y > sim.TUNE.catchY - sim.TUNE.catchBand).sort((a, b) => a.y - b.y)) {
      const q = wants[it.id], was = last[it.id];
      if (was && Math.abs(was.y - it.y) < 0.03) claim.set(it.n, was.c);
      else { const e = q?.length ? q.shift() : null, c = e ? { e, spare: false } : (() => { const o = sh.ownerOf(s, it.id); return o ? { e: o, spare: true } : null; })(); if (c) { claim.set(it.n, c); last[it.id] = { y: it.y, c }; } }
    }
  }
  spareRings = [...claim.values()].filter(c => c.spare).length;
  const blink = calm ? 1 : 0.55 + 0.45 * Math.sin(clock * 14);   // reduced motion: an urgent ring is steady, bright and large
  if (skyOn) for (const it of s.sky.items) {
    if (it.state !== 'fall') continue;
    live.add(it.n);
    let m = meshes.get(it.n);
    if (!m) { m = art.item(itemModel(it.id), 0.27); m.userData.spin = (it.spin % 1) * 1.4 - 0.7; art.world.add(m); meshes.set(it.n, m); }
    m.position.set(it.x * LANE.s, LANE.y0 + it.y * LANE.h - 0.12, LANE.z);
    m.rotation.z += m.userData.spin * dt; m.rotation.y += dt * 0.5;
    const cl = claim.get(it.n), owner = cl?.e ?? null;
    let r = rings.get(it.n);
    if (owner) {
      if (!r) { ringGeo ??= new art.THREE.TorusGeometry(0.2, 0.022, 8, 28); r = new art.THREE.Mesh(ringGeo, new art.THREE.MeshBasicMaterial({ color: SEAT_COLOR[seatOf(owner)], transparent: true, opacity: 0.95 })); art.world.add(r); rings.set(it.n, r); }
      const urgent = !cl.spare && owner.left / owner.full < URGENT && !(owner.frozen > 0);
      r.visible = true; r.material.color.set(SEAT_COLOR[seatOf(owner)]); r.position.set(m.position.x, m.position.y + 0.12, LANE.z);
      r.material.opacity = cl.spare ? 0.28 : urgent ? 0.35 + 0.6 * blink : 0.95; r.scale.setScalar(cl.spare ? 0.8 : urgent ? 1.05 + 0.2 * blink : 1);
    } else if (r) r.visible = false;
  }
  for (const n of [...meshes.keys()]) if (!live.has(n)) dropMesh(n);
  railBars();
  if (phase === 'sky' && !s.at && !s.juggle) { const e = s.line.filter(x => x.ready).sort((a, b) => a.left - b.left)[0]; if (e) rushCook(e); }   // switching freely, the Cook button does this
  if (s.away && cook?.kind === 'fry' && !cook.over && cook.d > 0.04) cook.d = Math.min(1, cook.d + cook.rate * dt);   // food in the pan keeps frying while you are away; it is judged when you return
  swapBtn();
  if (actsFor && (s.over || actsFor.ready || !s.line.includes(actsFor))) closeActs();   // the guest left, or the shift ended, under the open sheet
  if (actsFor) for (const b of $('actsList').children) { const ok = sh.canAct(s, actsFor, b.dataset.a); if (b.disabled === ok) { b.disabled = !ok; b.lastElementChild.textContent = t((ok ? 'ra_' : 'rn_') + b.dataset.a); } }   // what is allowed changes while it is open
  if (s.over && phase === 'sky' && !fight) rushEnd();
}
// ---------- switching freely (the owner's idea of 2026-11-29, a setting to try): leave a dish, catch, come back
const STATIONS = ['chop', 'fry', 'micro', 'blend'];
function swapState() {
  const s = rush;
  if (!s?.juggle || s.over || s.hold || paused || fight || actsFor || storyOpen()) return null;   // hold covers the sheet, the fight and the beat after it
  if (phase === 'sky' && s.away) return 'back';
  if (phase === 'sky' && !s.at && s.line.some(x => x.ready)) return 'cook';
  if (!s.away && g?.rush && cook && !cook.over && STATIONS.includes(phase)) return 'sky';
  return null;
}
let swapWas = '';
function swapBtn() {
  const el = $('swap'), st = swapState();
  let heat = 0, burn = false, good = false, over = false;   // green: in the band; amber: past it (overcooked); red: burnt (sim.fryQuality is 0 past 0.95)
  if (st === 'back' && cook?.kind === 'fry' && cook.d > 0.04) { heat = cook.d; burn = cook.d > 0.95; over = !burn && cook.d > cook.band[1]; good = cook.d >= cook.band[0] && cook.d <= cook.band[1]; }
  const key = `${st}${heat ? Math.round(heat * 40) : ''}${burn}${good}${over}${st ? t('swap_' + st) : ''}`;
  if (key === swapWas) return; swapWas = key;
  el.style.display = st ? 'flex' : 'none'; if (!st) return;
  el.className = `${st}${heat ? ' heat' : ''}${good ? ' good' : ''}${over ? ' over' : ''}${burn ? ' burn' : ''}`;
  el.style.bottom = st === 'sky' ? `calc(${$('ticket').offsetHeight + 30}px + env(safe-area-inset-bottom))` : '';   // above the ticket at a station
  el.style.setProperty('--heat', (heat * 100).toFixed(1) + '%');
  el.firstElementChild.textContent = t('swap_' + st);
}
function swapTap() {
  const st = swapState(); if (!st) return;
  SFX.whoosh();
  if (st === 'cook') { const e = rush.line.filter(x => x.ready).sort((a, b) => a.left - b.left)[0]; if (e) rushCook(e); }
  else if (st === 'sky') leaveDish();
  else backToDish();
  swapBtn();
}
function leaveDish() {
  const s = rush;
  if (cook.kind === 'fry') { cook.held = false; cook.grace = 0; art.panGlow.material.opacity = 0; if (flames) flames.visible = false; art.pan.rotation.x = 0; }
  fingerOff(); coach(null);
  s.away = phase; s.awayAt = clock; phase = 'sky'; document.body.classList.add('sky'); art.view('catch'); $('ticket').style.display = 'none'; gauge(null);
  redrawTray(); rail();
  rec.event('away', { step: cook.kind, d: cook.d != null ? +cook.d.toFixed(2) : undefined });
}
function backToDish() {
  const s = rush;
  phase = s.away; s.away = false;
  if (cook.t0 != null) cook.t0 += clock - s.awayAt;   // time away does not count against the chop or the blender
  if (cook.kind === 'fry') cook.grace = 0;
  for (const n of [...meshes.keys()]) dropMesh(n);
  art.tray.load.clear(); document.body.classList.remove('sky'); art.view(phase); $('ticket').style.display = 'block';
  if (phase !== 'chop') gauge(phase);
  if (cook.kind === 'fry') gaugeSet(cook.d, cook.band);   // it kept frying while away: show the heat it is judged at
  rail(); rec.event('back', { step: cook.kind, d: cook.d != null ? +cook.d.toFixed(2) : undefined });
  if (cook.kind === 'fry' && cook.d >= cook.band[0]) letGo(true);   // it fried into the green, or past it, while you were away: judged now
}
function dropRing(n) { const r = rings.get(n); if (r) { art.world.remove(r); r.material.dispose(); rings.delete(n); } }
function dropMesh(n) { const m = meshes.get(n); if (m) { art.world.remove(m); meshes.delete(n); } dropRing(n); }
// A guest's food is all on the tray: off to the board and the stove. The sky waits; the other guests do not.
function rushCook(e) {
  if (!sh.startCook(rush, e)) return;
  for (const n of [...meshes.keys()]) dropMesh(n);
  g = { rush: e, mood: e.mood, look: e.look, recipe: e.recipe, need: { ...e.need }, q: [], steps: RECIPES[e.recipe].steps.slice(), step: -1, wait: 0, extras: 0, restarts: 0, paid: 0, model: null, tut: -1, golden: false };
  phase = 'caught'; document.body.classList.remove('sky'); coach(null); rail(); redrawTray();
  banner(t('r_' + e.recipe)); ticket(); $('ticket').style.display = 'block';
  rec.event('catch', { recipe: e.recipe, left: Math.round(e.left), tip: e.tipShare });
  wait(0.3, nextStep);
}
function rushServe() {
  const e = g.rush, q = g.q.length ? g.q.reduce((a, b) => a + b, 0) / g.q.length : 1;
  const b = sh.finish(rush, q);
  phase = 'serve'; day.served++; save.served++; day.earned += b.price; day.tips += b.tip; day.stars.push(b.stars);
  const at = dish ? art.toScreen(dish.position.clone().add(new art.THREE.Vector3(0, 0.35, 0))) : { x: innerWidth / 2, y: innerHeight / 2 };
  floater(at, `${'★'.repeat(b.stars)} +${b.total}`.trim(), 'gold pay');
  SFX.coin(); later(120, () => SFX.coin()); buzz(20);
  if (b.thrown) { later(200, () => { SFX.splat(); splat(); art.shake(0.9); }); }
  if (rush.buzz >= 2) floater({ x: innerWidth / 2, y: innerHeight * 0.3 }, `🔥 ×${sh.buzzPay(rush).toFixed(2)}`, 'gold');
  rec.event('serve', { recipe: e.recipe, stars: b.stars, coins: b.total, buzz: rush.buzz });
  const d = dish; dish = null; later(550, () => { if (d) art.world.remove(d); });
  { const p = people.get(e.n); if (p) personPaid(p); }
  toSky();   // the sky is falling again from this moment, so the player sees it at once
}
function rushEnd() {
  const s = rush, r = sh.result(s);
  phase = 'idle'; g = null;
  save.coins += r.share; store();
  rushSave.plays = (rushSave.plays ?? 0) + 1;
  const bonus = r.missionDone ? sh.missionPay(save, s.night) : 0;
  if (r.mission) { rushSave.turn++; if (r.missionDone) { rushSave.done[r.mission] = (rushSave.done[r.mission] ?? 0) + 1; save.coins += bonus; store(); } }
  const book = nightBook(s.night);
  let cleared = false, rungUp = false; const ri = s.rung;
  if (ri != null) {
    const R = sh.LADDER[ri]; cleared = s.replay ? r.stars >= s.need : sh.rungCleared(R, r, s.fails);
    rushSave.rungs[ri] = Math.max(rushSave.rungs[ri] ?? 0, r.stars);
    if (ri === rushSave.rung && !s.replay) { if (cleared) { rushSave.rung = ri + 1; rungUp = true; } else rushSave.fails[ri] = (rushSave.fails[ri] ?? 0) + 1; }
  }
  book.best = { ...book.best, [save.tier]: Math.max(book.best?.[save.tier] ?? 0, r.coins) };
  const newStars = r.stars > (book.stars?.[save.tier] ?? 0);
  book.stars = { ...book.stars, [save.tier]: Math.max(book.stars?.[save.tier] ?? 0, r.stars) };
  storeRush();
  rec.end('rush', { mode: 'rush', night: s.night, rung: ri != null ? ri + 1 : 0, need: s.need, cleared, rungUp, mission: r.mission, missionDone: r.missionDone, missionHeld: r.mission ? sh.missionHolds(s) : false, acts: Object.keys(s.acts).join(' '), tier: save.tier, coins: r.coins, share: r.share, stars: r.stars, served: r.served, strikes: r.strikes, turned: r.turned, bestBuzz: r.bestBuzz, closedEarly: r.closedEarly, clatters: s.clatters, pushed: s.pushed, secs: Math.round(s.t) });
  clearRush(); clearCatch(); art.tray.load.clear();
  $('dayTitle').textContent = r.closedEarly ? t('rushOverClosed') : s.night === 'rush' ? t('rushOver') : `${NIGHT_ICON[s.night]} ${t('night_' + s.night)}`;
  $('dayStars').textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
  const next = r.targets.find(x => r.coins < x);
  $('ledger').innerHTML = `<tr><td>${t('served')}</td><td>${r.served}</td></tr><tr><td>${t('walkouts')}</td><td>${day.lost}</td></tr><tr><td>${t('rushTook')}</td><td>${r.coins}</td></tr><tr><td>${t('rushBest')}</td><td>${book.best[save.tier]}</td></tr><tr><td>${t('rushShare')}</td><td>+${r.share}</td></tr><tr class="total"><td><i class="coin"></i></td><td>${save.coins}</td></tr>`;
  const nextAt = rungAt();
  $('dayLine').textContent = rungUp ? (nextAt != null ? t('shiftUp', { n: ri + 1, next: `${rungLabel(nextAt)} · ${rungGoal(nextAt)}` }) : rushSave.rung >= sh.LADDER.length ? t('shiftTop') : t('shiftUpLock', { n: ri + 1, r: rankName(sh.LADDER[rushSave.rung].from) }))
    : ri != null && ri === rushSave.rung && !s.replay ? t(rungNeedNow(ri) < s.need || (sh.rungWaived(rushSave.fails[ri]) && !s.waived && sh.LADDER[ri].mission) ? 'shiftEased' : 'shiftMiss', { g: rungGoal(ri) })
    : next ? t('rushNext', { n: next - r.coins, s: r.stars + 1 }) : t('rushAll');
  const all = sh.missionsFor(save), got = all.filter(id => rushSave.done[id]).length, newTrays = earnTrays();
  $('dayMissions').innerHTML = (r.mission ? `<li class="rm ${r.missionDone ? 'won' : ''}">${r.missionDone ? '✓' : '✗'} ${esc(missionText(r.mission))}${r.missionDone ? ` <b>+${bonus}</b>` : sh.missionHolds(s) ? ` · ${esc(t('misNoStar'))}` : ''}</li><li class="rm count">🎯 ${esc(t('misCount', { n: got, m: all.length }))}</li>` : '') + newTrays.map(id => `<li class="rm won">🎁 ${esc(t('trayNew', { name: t('tray_' + id) }))}</li>`).join('');
  $('nextDay').textContent = rungUp && nextAt != null ? t('shiftNext') : s.replay || nextAt != null ? t('rushAgain') : t('shiftOpen');
  endMain(rungUp && nextAt != null);   // moved up: the next shift is the main button, not the shop
  coach(null); fingerOff(); gauge(null);
  SFX.star(); if (newStars && r.stars) flash(); art.view('room');
  rush = null; hud(); rushChip();
  show('dayEnd');
}

// ---------- the story: cards before the first catch, toasts, missions
let storyBook = null, storyQueue = [], storyToasts = [], pendingCatch = null;
storyData.then(d => { storyBook = d; });
const storyOpen = () => $('story').style.display === 'block';
// Story text in the player's language. story/tr.json holds the Turkish; the saved story keeps English and ids, so a
// language switch changes every line at once and old saves need nothing.
const trBook = () => W.lang() === 'tr' && storyBook?.tr;
function beatText(b) {
  const x = trBook()?.beats?.[b.id]; if (!x) return b;
  const ch = b.choice && b.choice.map(c => ({ ...c, text: x.choice?.[c.id]?.text ?? c.text, lines: x.choice?.[c.id]?.lines ?? c.lines }));
  return { ...b, speaker: x.speaker ?? b.speaker, lines: x.lines ?? b.lines, choice: ch ?? b.choice };
}
function storyMissionText(o) {
  const tr = trBook(); if (!tr) return o.text;
  const b = storyBook.beats.find(x => x.mission?.id === o.id); return (b && tr.beats?.[b.id]?.mission) || o.text;
}
const spText = sp => story.specialText({ ...sp, textTpl: trBook()?.specials?.[sp.id] ?? sp.textTpl }, d => t('r_' + d));
// A finished mission or special, as the banner and floaters show it.
const doneText = o => o.special && save.story?.special && 'special:' + save.story.special.id === o.id ? spText(save.story.special) : storyMissionText(o);
let storyAt = 0;   // when the card opened: a tap or key within 300 ms was meant for the card before
function nextStory() {
  const raw = storyQueue.shift(), b = raw && (raw.translated ? raw : beatText(raw));
  if (!b) { $('story').style.display = 'none'; if (pendingCatch && pendingCatch === g && phase === 'order') { pendingCatch = null; startCatch(); } else pendingCatch = null; toastNext(); return; }
  const m = b.choice ? null : story.see(save, raw);
  if (!b.choice) store();
  $('storyWho').textContent = b.speaker ?? '';
  $('story').className = 'k-' + b.kind;
  $('storyLines').innerHTML = b.lines.map(l => `<p>${esc(l)}</p>`).join('');
  $('storyMission').innerHTML = m ? `<b>${t('mission')}</b> ${esc(storyMissionText(m))}${m.reward ? ` <span class="rw"><i class="coin"></i>${m.reward}</span>` : ''}` : '';
  const btns = $('storyBtns');
  if (b.choice) {
    btns.innerHTML = b.choice.map(c => `<button data-c="${c.id}">${esc(c.text)}</button>`).join('');
    for (const el of btns.querySelectorAll('button')) el.onclick = e => { e.stopPropagation(); if (performance.now() - storyAt < 300) return; SFX.tap(); const c = b.choice.find(x => x.id === el.dataset.c); story.see(save, raw); save.story.choice[raw.id] = c.id; store(); rec.event('choice', { beat: raw.id, choice: c.id }); storyQueue.unshift({ ...b, id: raw.id + ':' + c.id, choice: null, mission: null, lines: c.lines, translated: true }); nextStory(); };
  } else { btns.innerHTML = `<button class="main">${t('okBtn')}</button>`; btns.firstChild.onclick = e => { e.stopPropagation(); if (performance.now() - storyAt < 300) return; SFX.tap(); nextStory(); }; }
  $('story').style.display = 'block'; storyAt = performance.now();
  btns.querySelector('button')?.focus({ preventScroll: true });
  SFX.happy();
}
function toastNext() { const r = storyToasts.shift(); if (!r) return; const b = beatText(r); coach(`${b.speaker ? b.speaker + ': ' : ''}${b.lines.join(' ')}`, 5); toastLater(); }
function toastLater() { setTimeout(() => (paused ? toastLater() : toastNext()), 5500); }   // a pause holds the next toast instead of dropping it
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function tally(ev) {
  if (!storyBook || !save.tutorial) return [];
  const done = story.count(save, ev);
  for (const o of done) {
    if (ev.type !== 'dayEnd') later(400, () => { banner(t(o.special ? 'specialDone' : 'missionDone'), `${doneText(o)}  +${o.reward}`); SFX.star(); hud(); });
    rec.event('mission', { id: o.id, reward: o.reward });
  }
  if (done.length) store();
  missionChip();
  return done;
}
function missionChip() {
  const s = save.story, o = s?.open?.[0], sp = s?.special?.day === save.day && !s.special.paid ? s.special : null;
  const el = $('mission');
  if (!save.tutorial || (!o && !sp)) { el.style.display = 'none'; return; }
  el.innerHTML = [o && `<div><b>${story.progress(o)}</b> 📜 ${esc(storyMissionText(o))}</div>`, sp && `<div><b>${Math.min(sp.got, sp.n)}/${sp.n}</b> ⭐ ${esc(spText(sp))}</div>`].filter(Boolean).join('');
  el.style.display = screen === 'play' ? 'block' : 'none';
}

// ---------- small helpers for the page
let waits = [];
function wait(sec, fn) { waits.push({ at: clock + sec, fn, g }); }
function banner(text, sub = '') {
  const b = $('banner'); const plate = document.createElement('span'); plate.className = 'plate'; plate.textContent = text; if (sub) { const sm = document.createElement('small'); sm.textContent = sub; plate.append(sm); } b.replaceChildren(plate);
  b.style.display = 'block';
  b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  clearTimeout(banner.t); banner.t = setTimeout(() => b.classList.remove('on'), sub ? 1800 : 1000);
}
function coach(text, secs = 0) { const c = $('coach'); clearTimeout(coach.t); if (!text) { c.style.display = 'none'; return; } if (secs) coach.t = setTimeout(() => { if ($('coachText').textContent === text) c.style.display = 'none'; }, secs * 1000); $('coachText').textContent = text; c.style.display = 'block'; $('coachText').style.animation = 'none'; void c.offsetWidth; $('coachText').style.animation = ''; }
function floater(p, text, cls = '') { if (!text) return; const el = document.createElement('div'); el.className = 'floater ' + cls; el.textContent = text; el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; $('float').append(el); setTimeout(() => el.remove(), cls.includes('pay') ? 1300 : 1100); }
function worldPx(x, y, z = LANE.z) { return art.toScreen(new art.THREE.Vector3(x, y, z)); }
function flash() { if (calm) return; $('flash').style.opacity = 0.8; setTimeout(() => { $('flash').style.opacity = 0; }, 120); }
function gauge(kind) {
  const el = $('gauge');
  document.body.classList.toggle('gauge', !!kind);
  if (!kind) { el.style.display = 'none'; return; }
  el.style.display = 'block'; el.classList.toggle('taps', kind === 'blend');
  $('gaugeLabel').textContent = kind === 'fry' ? t('hold') + '!' : kind === 'micro' ? t('tap') + '!' : t('blendSub');
  $('gaugeNeedle').style.display = kind === 'blend' ? 'none' : 'block';
}
function gaugeSet(v, band) {
  if (band) { $('gaugeBand').style.left = band[0] * 100 + '%'; $('gaugeBand').style.width = (band[1] - band[0]) * 100 + '%'; }
  else { $('gaugeBand').style.left = '0'; $('gaugeBand').style.width = v * 100 + '%'; }
  $('gaugeNeedle').style.left = v * 100 + '%';
}
// The tutorial's pointing finger (the owner likes it in the other games): a tap on a piece, or on the register.
let fingerAnim = null;
function fingerOff() { $('finger').style.display = 'none'; fingerAnim = null; }
function fingerTap(world) { fingerAnim = { kind: 'tap', t: 0, world }; $('finger').style.display = 'block'; }
function stepFinger(dt) {
  if (!fingerAnim || calm && fingerAnim.t > 0) return;
  fingerAnim.t += dt;
  const el = $('finger');
  const p = art.toScreen(fingerAnim.world), press = (fingerAnim.t % 0.9) < 0.25;
  el.style.transform = `translate(${p.x - 10}px, ${p.y - 4}px)`; el.classList.toggle('press', press);
}

// ---------- input
// The tray follows the finger's x at the tray's depth; arrows and A/D move it too. A tap stops the microwave, a hold fries.
// How far the tray may go and stay at least half on screen on a narrow phone.
function trayEdge() {
  if (phase !== 'catch' && phase !== 'sky') return 1;
  const p = art.toScreen(art.tray.group.getWorldPosition(new art.THREE.Vector3()));
  const right = art.toPlane(innerWidth, p.y, LANE.z).x / LANE.s;
  const c = phase === 'catch' ? g?.catch : rush?.sky, counts = c?.half ? (sim.TUNE.lane - c.half * 0.6) * LANE.s : 1;   // no further than the catch itself counts the tray: past that it would be drawn where it catches nothing
  return Math.min(counts, Number.isFinite(right) ? Math.max(0.6, Math.min(1, right - 0.1)) : 1);
}
function pointerX(e) { const w = art.toPlane(e.clientX, e.clientY, LANE.z); return Math.max(-1, Math.min(1, w.x)); }
canvas.addEventListener('pointerdown', e => {
  if (screen !== 'play' || paused || !art) return;
  e.preventDefault(); touched = true;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  finger = { id: e.pointerId }; downs.add(e.pointerId);
  trayTarget = pointerX(e);
  if (phase === 'pick') { pickStart = { x: e.clientX, y: e.clientY, id: e.pointerId }; return; }
  if (phase === 'chop') { aimAt(e.clientX, e.clientY); if (e.pointerType === 'mouse') strike(); else tapStart = { at: performance.now(), x: e.clientX, y: e.clientY, id: e.pointerId }; }
  else if (phase === 'fry' && cook && !cook.over) { cook.held = true; cook.grace = 0; }
  else if (phase === 'micro') stopMicro();
  else if (phase === 'blend') tapBlend();
  else if (phase === 'ring') openRegister();
  else if (phase === 'close') closeRegister();
});
canvas.addEventListener('pointermove', e => {
  if (screen !== 'play' || paused || !art) return;
  if (phase === 'chop' && (e.pointerType === 'mouse' || finger?.id === e.pointerId)) { aimAt(e.clientX, e.clientY); if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 14) tapStart = null; }
  if (finger && finger.id === e.pointerId) trayTarget = pointerX(e);
  else if (e.pointerType === 'mouse' && (phase === 'catch' || phase === 'sky')) { trayTarget = pointerX(e); touched = true; }
});
let pickStart = null;
const up = e => {
  if (phase === 'pick' && pickStart?.id === e.pointerId && e.type === 'pointerup') {
    const dx = e.clientX - pickStart.x; pickStart = null;
    if (Math.abs(dx) > 50) focusTo(focusI + (dx < 0 ? 1 : -1));
    else { const m = art.guestAt(e.clientX, e.clientY), hit = m && day.line.find(x => x.model === m); if (hit) callGuest(hit); }
  }
  if (finger && finger.id === e.pointerId) finger = null;
  downs.delete(e.pointerId);
  // A short touch that did not drag is a tap: strike where it landed. A drag only aims.
  if (tapStart?.id === e.pointerId && e.type === 'pointerup' && performance.now() - tapStart.at < 350) strike();
  tapStart = null;
  if (phase === 'fry') letGo();
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
addEventListener('keydown', e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.screen, #story')) e.preventDefault(); }, true);
addEventListener('keydown', e => {
  if (graphics.blocked()) return;
  if (actsFor && e.key === 'Escape') { closeActs(); return; }   // Escape shuts the sheet before it pauses
  if (isPauseKey(e)) { if (e.repeat) { e.preventDefault(); return; } if (screen === 'paused') resume(); else if (screen === 'play') pause(); return; }   // a held key pauses once
  if (onControl(e)) { if (e.repeat) e.preventDefault(); return; } // Enter on a guest serves that guest (below), not the one nearest to walking out; a held key does not press again
  if (screen !== 'play' || paused) return;
  // While a story card is up, Enter and Space press its button. A held key (repeat) never does: it would pick a choice on the next card unseen.
  if ((e.key === ' ' || e.key === 'Enter') && $('story').style.display === 'block') { if (e.repeat || !e.target.closest?.('#story')) { e.preventDefault(); if (!e.repeat) $('storyBtns').querySelector('button')?.click(); } return; }
  if (phase === 'wheel') { if (e.repeat && (e.key === ' ' || e.key === 'Enter')) e.preventDefault(); return; }
  // The robber's card: its focused button takes Enter and Space; 1, 2, 3 pick fight, till, alarm.
  if (phase === 'robber' && $('robber').style.display === 'flex') { if (!e.repeat && '123'.includes(e.key)) robChoice(['fight', 'give', 'alarm'][Number(e.key) - 1]); else if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('#robber')) e.preventDefault(); return; }
  keys.add(e.key); touched = true;
  if (e.repeat) return;
  if (phase === 'pick' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { focusTo(focusI + (e.key === 'ArrowRight' ? 1 : -1)); return; }
  if (actsFor) { if (e.key === 'Escape') closeActs(); return; }   // the sheet's own buttons take Space and Enter
  if ((e.key === 'q' || e.key === 'Q') && swapState()) { swapTap(); return; }
  if (phase === 'catch' && g?.catch?.stuck && 'tTrR'.includes(e.key)) { if (e.key.toLowerCase() === 't') liveToss(); else liveOver(); return; }   // T tosses the stuck thing for coins, R starts the order over
  if (phase === 'sky' && rush && !actsFor && '123'.includes(e.key)) { const el = rush.line.find(x => seatOf(x) === Number(e.key) - 1); if (el) openActs(el); return; }
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (fight) { fightTap(); return; }
    if (phase === 'pick' && day?.line?.length) { callGuest(sim.nextInLine(day.line)); return; }
    if (phase === 'fry' && cook && !cook.over) { cook.held = true; cook.grace = 0; }
    else if (phase === 'micro') stopMicro();
    else if (phase === 'blend') tapBlend();
    else if (phase === 'chop') strike();
    else if (phase === 'ring') openRegister();
    else if (phase === 'close') closeRegister();
  }
});
addEventListener('keyup', e => { keys.delete(e.key); if ((e.key === ' ' || e.key === 'Enter') && phase === 'fry') letGo(); });

$('swap').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); swapTap(); });   // its own tap only: it does not reach the stove, the dial or the knife
for (const [id, fn] of [['liveToss', liveToss], ['liveTip', liveOver]]) { $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.button > 0) return; fn(); }); $(id).addEventListener('click', e => { if (e.detail === 0) fn(); }); }   // its own tap only: it never moves the tray; a keyboard press arrives as a click with no pointer
$('chopBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (phase === 'chop' && cook?.kind === 'chop' && !cook.slide && !cook.strike) aimNearest(); strike(); });
// While the pieces stand still the button cuts the uncut piece nearest the knife; once they slide, aiming is the player's job.
function aimNearest() { const p = cook.pieces.filter(q => !q.done).sort((a, b) => Math.abs(a.m.position.x - aim) - Math.abs(b.m.position.x - aim))[0]; if (p) aim = p.m.position.x; }

// ---------- pause
function pause() {
  if (paused || (screen !== 'play' && screen !== 'extra')) return;
  if (actsFor) closeActs();
  before = screen; paused = true; snd.hold(); finger = null; tapStart = null; keys.clear(); downs.clear();
  // Settings a player has not met yet stay out of the way: the Rush rows until a Rush, the heavy-tray rows until the first rank-up.
  { const rushMet = !!rush || (rushSave.plays ?? 0) > 0, trayMet = save.tier > 0; $('juggleRow2').style.display = $('juggleNote2').style.display = rushMet ? '' : 'none'; $('lag2').style.display = $('trayNote2').style.display = trayMet ? '' : 'none'; }
  // The fist fight and the Manners Wheel sit above the pause card: hide them while paused, so Resume and Quit can be tapped.
  overlays = ['wheel', 'fight', 'robber'].filter(id => $(id).style.display && $(id).style.display !== 'none').map(id => [id, $(id).style.display]); for (const [id] of overlays) $(id).style.display = 'none';
  if (cook?.kind === 'fry') { const was = cook.held; cook.held = false; if (was && !rush?.away && cook.d >= 0.04 && !cook.over && !(cook.grace > 0)) cook.grace = FRY_GRACE; }   // a pause is a lift: the grace runs on the game clock after resume
  $('quitNote').textContent = t(rush ? 'quitNoteRush' : 'quitNote');
  show('paused');
}
function resume() {
  if (!paused || graphics.blocked()) return;
  paused = false; last = performance.now(); snd.release(); show(before === 'extra' ? 'extra' : 'play');
  for (const [id, d] of overlays) if (id !== 'fight' || (fight && !fight.over)) $(id).style.display = d; overlays = [];
  if (phase === 'wheel') $('wheelMid').focus({ preventScroll: true });
  if (phase === 'order' && g?.wheelOffer) wheelBtn(g.wheelOffer);
}
$('pause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
// These buttons act on pointerdown, at once under a finger. A click from a keyboard or a switch (detail 0) does the same, once.
document.addEventListener('click', e => { const b = e.detail === 0 && e.target.closest?.('#line button, #wheelBtn, #focusL, #focusR, #fightTap, #chopBtn, #swap'); if (b) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); });
$('pause').addEventListener('click', e => { e.preventDefault(); pause(); });
$('resume').addEventListener('click', resume);
$('quit').addEventListener('click', () => {
  paused = false; snd.release(); overlays = []; closeWheel(); heartOn(false); robberCard(false); if (robber?.model) robber.model.gone = true; robber = null;
  if (!rush && read(STAFF_DUE) === '1') { settleStaff(); store(); }   // a day left by Menu still pays its staff
  if (rush) rec.end('left', { mode: 'rush', night: rush.night, tier: save.tier, t: Math.round(rush.t), served: rush.served, coins: rush.coins });
  else if (day && g) rec.end('left', { day: save.day, tier: save.tier, served: day.served, guest: day.i });
  if (g?.model) g.model.gone = true;
  for (const e of day?.line ?? []) if (e.model) e.model.gone = true;   // a guest still walking to a seat does not arrive on the menu
  clearCatch(); for (const f of flying) art.world.remove(f.m); flying.length = 0; for (const m of cook?.items ?? []) art.world.remove(m); for (const b of cook?.bits ?? []) art.world.remove(b.m); for (const p of cook?.pieces ?? []) art.world.remove(p.m); if (dish) { art.world.remove(dish); dish = null; }
  g = null; cook = null; day = null; rush = null; clearRush(); phase = 'idle'; waits = []; fingerOff(); coach(null); gauge(null);
  art?.register.close();
  show('menu');
});
onLeave(pause);
addEventListener('blur', () => keys.clear());   // a key let go in another window never sends its keyup here
$('play').addEventListener('click', async () => { snd.unlock(); await ready; if (screen === 'menu') beginDay(); });
$('rush').addEventListener('click', async () => { const was = visits; snd.unlock(); await ready; await art.peopleReady; if (screen === 'menu' && visits === was && !rush) { if (rushSave.night !== 'rush') { rushSave.night = 'rush'; storeRush(); } if (pickRung != null) { rushRung = pickRung; pickRung = null; } beginRush(); } });
for (const id of ['sound1', 'sound2']) $(id).addEventListener('click', () => { save.sound = !save.sound; { const o = readJson(KEY, null); writeJson(KEY, o && typeof o === 'object' ? { ...o, sound: save.sound } : { ...save, story: undefined }); }   /* only the sound field: a stale tab must not write old coins back */ settingChanged('sound', !save.sound, save.sound); if (save.sound) { snd.unlock(); if (!paused) snd.release(); SFX.tap(); } labels(); });
for (const id of ['music1', 'music2']) $(id).addEventListener('click', () => { musicOn = !musicOn; write(MUSIC_KEY, musicOn ? '1' : '0'); settingChanged('music', !musicOn, musicOn); labels(); });
$('pace2').addEventListener('click', () => { const v = ['calm', 'lively', 'wild'], i = v.indexOf(opts.get('pace')); opts.set('pace', v[(i + 1) % v.length]); SFX.tap(); labels(); });   // takes effect at the next catch
for (const id of ['juggle1', 'juggle2']) $(id).addEventListener('click', () => { opts.set('juggle', opts.get('juggle') === 'one' ? 'juggle' : 'one'); SFX.tap(); labels(); });   // takes effect from the next Rush
$('rival1').addEventListener('click', () => { opts.set('rival', opts.get('rival') === 'on' ? 'off' : 'on'); SFX.tap(); labels(); });   // applies from the next day
for (const id of ['extra1', 'extra2']) $(id).addEventListener('click', () => { opts.set('extra', opts.get('extra') === 'live' ? 'card' : 'live'); SFX.tap(); labels(); });   // applies from the next catch
for (const id of ['strict1', 'strict2']) $(id).addEventListener('click', () => { opts.set('strict', opts.get('strict') === 'on' ? 'off' : 'on'); SFX.tap(); labels(); });   // strict guests: a missed green comes back in your face at half pay
$('lag2').addEventListener('click', () => { opts.set('lag', opts.get('lag') === 'heavy' ? 'light' : 'heavy'); SFX.tap(); labels(); });   // light: the tray follows as it does on day one, at any rank
$('people2').addEventListener('click', () => { opts.set('people', peopleOn() ? 'off' : 'on'); if (!peopleOn()) clearPeople(); else if (rush) syncPeople(); SFX.tap(); labels(); });
for (const id of ['look1', 'look2']) $(id).addEventListener('click', () => {
  const open = LOOK_ORDER.filter(lookOpen);
  lookId = opts.set('look', open[(open.indexOf(lookId) + 1) % open.length]);
  art?.setLook(lookId); SFX.tap(); labels();
});

$('cog').addEventListener('click', () => {
  const set = $('menuSet'), on = !set.classList.contains('open');
  if (!on && set.contains(document.activeElement)) $('cog').focus({ preventScroll: true });   // focus must not be left inside a closed panel
  set.classList.toggle('open', on); set.inert = !on; $('cog').setAttribute('aria-expanded', String(on)); SFX.tap();
  if (on) $('look1').focus({ preventScroll: true });
  if (on) setTimeout(() => { if (set.classList.contains('open')) set.scrollIntoView?.({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, 280);
});
// A tap anywhere else on the menu closes the panel.
// The dismissing tap is used up: it does not also press what it landed on.
const setOpen = () => $('menuSet').classList.contains('open');
$('menu').addEventListener('click', ev => { if (setOpen() && !ev.target.closest('#menuSet, #cog')) { ev.preventDefault(); ev.stopPropagation(); $('cog').click(); } }, true);
let pointing = false;   // a tap focuses before it clicks: the click decides, not the focus
$('menu').addEventListener('pointerdown', () => { pointing = true; setTimeout(() => { pointing = false; }, 700); }, true);
$('menu').addEventListener('focusin', ev => { if (!pointing && setOpen() && !ev.target.closest('#menuSet, #cog')) $('cog').click(); });
addEventListener('keydown', ev => { if (!graphics.blocked() && ev.key === 'Escape' && setOpen()) { ev.stopImmediatePropagation(); $('cog').click(); $('cog').focus(); } }, true);
$('lang').addEventListener('click', () => { const from = W.lang(); W.setLang(from === 'en' ? 'tr' : 'en'); settingChanged('lang', from, W.lang()); W.apply(); labels(); menu(); SFX.tap(); });

// ---------- the frame
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (!art || graphics.blocked()) return;
  const live = screen === 'play' && !paused;
  if (!live) art.tray.setLean(0);   // no lean is left over on a card, a result or the menu
  if (live) {
    clock += dt;
    for (const w of waits.splice(0)) { if (w.g !== g) continue; if (clock >= w.at) w.fn(); else waits.push(w); }
    // The tray: keys move the target; the tray follows it quickly.
    const kx = (keys.has('ArrowRight') || keys.has('d') || keys.has('D') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') || keys.has('A') ? 1 : 0);
    if (kx && phase === 'chop') aim = Math.max(-0.55, Math.min(0.55, aim + kx * 1.3 * dt));
    else if (kx) trayTarget = Math.max(-1, Math.min(1, trayTarget + kx * 2.4 * dt));
    trayX = trail(trayX, trayTarget, dt, 1 / sim.trayEase(opts.get('lag') === 'light' ? 0 : gradeNow()));   // the stated lag at any frame rate
    { const lim = trayEdge(); trayX = Math.max(-lim, Math.min(lim, trayX)); art.tray.setLean(phase === 'catch' || phase === 'sky' ? sim.trayLean(Math.max(-lim, Math.min(lim, trayTarget)) - trayX) : 0); }   // the lean is the lag, drawn; none against the edge
    art.tray.setX(trayX);
    art.tray.group.visible = phase === 'catch' || phase === 'caught' || phase === 'order' || phase === 'enter' || phase === 'sky';
    if (phase === 'catch' && g?.catch) stepCatch(dt);
    else if (phase === 'fry' && cook) stepFry(dt);
    else if (phase === 'micro' && cook) stepMicro(dt);
    else if (phase === 'chop' && cook) { if (cook.slide) stepChop(dt); stepKnife(dt); }
    else if (phase === 'blend' && cook) stepBlend(dt);
    if (fight) stepFight(dt);
    stepHeart(dt);
    stepLine(dt);
    if (rush) stepRush(dt);
    if (!(g && phase === 'catch')) { const bar = $('patience').firstElementChild; bar.style.transform = ''; bar.style.background = ''; }
    if (g && phase === 'catch') { const w = (clock - g.catchT0) / TUNE.patience; $('patience').firstElementChild.style.transform = `scaleX(${Math.max(0, 1 - w)})`; $('patience').firstElementChild.style.background = w > 0.75 ? '#ff6b6b' : w > 0.5 ? '#ffb347' : ''; }
    for (const b of cook?.bits ?? []) { if (b.t > 0.6) continue; b.t += dt; b.v.y -= 6 * dt; b.m.position.addScaledVector(b.v, dt); if (b.m.position.y < b.y0) { b.m.position.y = b.y0; b.v.set(0, 0, 0); b.t = 1; settle(b.m); } b.m.rotation.z += dt * 6 * Math.sign(b.v.x); }
    for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i]; f.t += dt; f.v.y -= 9 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.z += dt * 10; if (f.t > 1.2) { art.world.remove(f.m); flying.splice(i, 1); } }
    for (const m of art.tray.load.children) if (m.userData.stuck && !calm) { m.rotation.z = Math.sin(clock * 16) * 0.35; m.position.y = 0.1 + Math.abs(Math.sin(clock * 8)) * 0.05; }
    for (const m of art.tray.load.children) if (m.userData.drop > 0) { m.userData.drop = Math.max(0, m.userData.drop - dt); m.position.y += -m.userData.drop * dt * 2; }
    if (slide && dish) { slide.t = Math.min(1, slide.t + dt * 2.2); dish.position.lerpVectors(slide.from, slide.to, elasticOut(slide.t) * 0.3 + slide.t * 0.7); dish.position.y = TOP + Math.sin(slide.t * Math.PI) * 0.15; if (slide.t >= 1) slide = null; }
    if (phase !== 'chop') art.knife.rest();
    if (phase !== 'fry' && flames?.visible) flames.visible = false;

    stepFinger(dt);
  }
  if (art) stepBin(live);
  if (art) chopBtn(live && phase === 'chop' && !cook?.over);
  if ((phase !== 'order' || !live) && $('wheelBtn').style.display === 'flex') wheelBtn(false);
  if (screen !== 'play' && $('line').style.display === 'flex') $('line').style.display = 'none';
  song?.set({ on: musicOn && live, progress: rush ? Math.min(1, rush.t / rush.secs) : day ? Math.min(1, (day.i + 0.5) / day.plan.length) : 0, danger: rush ? Math.min(0.8, rush.strikes * 0.3) : phase === 'catch' && g?.catch ? Math.min(1, (clock - g.catchT0) / TUNE.patience) * 0.6 : 0, light: 1 });
  art.frame(paused ? 0 : dt);
}
labels(); hud(); menu();
if (graphics.renderer) {
  $('menu').classList.add('on');
  document.documentElement.classList.add('ready');
  requestAnimationFrame(frame);
}

// First-time help (kit/hint.js): a see-through finger slides side to side under the tray.
hint(canvas, {
  kind: 'drag', key: 'kitchen:hint', delay: 1500,
  when: () => screen === 'play' && !paused && (phase === 'enter' || phase === 'order' || phase === 'catch' || phase === 'sky'),
  played: hadSave, bottom: () => Math.max(120, innerHeight * 0.3),
});

// ---------- for checks
// Defined once the 3D kitchen has loaded, so checks that reload the page wait for the models first.
window.kitchenState = () => art && peopleIn && ({
  screen, paused, t: +clock.toFixed(3), phase, coins: save.coins, tier: save.tier, day: save.day, tray: +trayX.toFixed(3), lean: +art.tray.lean.toFixed(4), sound: save.sound,
  built: { ...save.built }, tutorial: save.tutorial, served: save.served, strict: opts.get('strict'), touched, ready: !!art, recipe: g?.recipe ?? null,
  guest: day?.i ?? -1, guests: day?.plan.length ?? 0, need: g?.catch ? { ...g.catch.need } : null, got: g?.catch ? { ...g.catch.got } : null,
  extra: g?.catch?.extra?.id ?? null, stuck: g?.catch?.stuck?.id ?? null, live: !!g?.catch?.live, restarts: g?.restarts ?? 0, paidDay: day?.paid ?? 0, items: g?.catch ? g.catch.items.map(it => ({ id: it.id, x: it.x, y: it.y })) : [], half: g?.catch?.half ?? 0,
  grade: gradeNow(), rushX: rush ? rushMul : null, cook: cook ? { kind: cook.kind, over: !!cook.over, d: cook.d, p: cook.p, band: cook.band, rate: cook.rate, speed: cook.speed, slow: cook.slow, reach: cook.reach, fill: cook.fill, left: cook.pieces?.filter(p => !p.done).length, misses: cook.misses ?? 0, striking: !!cook.strike, cuts: cook.pieces?.reduce((n, p) => n + p.cuts, 0), xs: cook.pieces?.map(p => p.done ? null : [p.m.position.x, p.m.position.z]), aim } : null, q: g?.q,
  look: lookId, hint: !!document.querySelector('.kit-hint.on'),
  line: day?.line ? day.line.map(e => ({ recipe: e.p.recipe, left: +e.left.toFixed(1), flag: e.flag != null ? +e.flag.toFixed(1) : null })) : null, rival: day?.rival ? { torn: day.rival.torn, n: day.plan.length, mine: day.rival.mine, theirs: day.rival.theirs, cur: day.rival.cur ? +day.rival.cur.left.toFixed(1) : null } : null, lost: day?.lost ?? 0,
  mem: art.memory(), models: art.guests.length, trays: { ...trays, own: [...trays.own] },
  rush: rush ? { lanePx: [worldPx(0, LANE.y0 + LANE.h).y, worldPx(0, LANE.y0).y], rung: rush.rung, need: rush.need, mission: rush.mission, night: rush.night, spares: spareRings, people: [...people.values()].filter(p => p.m && p.state !== 'out').length, peopleAll: people.size, lift: +lift.toFixed(2), halos: [...people.values()].filter(p => p.halo && p.state === 'wait').map(p => { const h = art.toScreen(p.halo.getWorldPosition(new art.THREE.Vector3())); return { seat: p.seat, x: Math.round(h.x), y: Math.round(h.y) }; }), trayPx: Math.round(art.toScreen(new art.THREE.Vector3(0, LANE.y0 - 0.14, LANE.z)).y), mission: rush.mission, missionHolds: sh.missionHolds(rush), night: rush.night, secs: rush.secs, t: +rush.t.toFixed(2), coins: rush.coins, strikes: rush.strikes, buzz: rush.buzz, nerve: rush.nerve, acts: { ...rush.acts }, served: rush.served, turned: rush.turned, doors: rush.doors, over: rush.over, juggle: rush.juggle, away: rush.away, swap: swapState(), swapShown: $('swap').style.display === 'flex', swapCls: $('swap').className, holds: rush.holds, at: rush.at?.recipe ?? null, tray: rush.sky.tray.map(it => it.id), line: rush.line.map(e => ({ n: e.n, recipe: e.recipe, kind: e.kind, left: +e.left.toFixed(1), full: e.full, need: { ...e.need }, got: { ...e.got }, ready: e.ready, price: e.price, mood: e.mood ?? null, frozen: e.frozen > 0, self: !!e.self })), sheet: !!actsFor, hold: rush.hold, calm: rush.calm > 0, locked: rush.locked > 0, items: rush.sky.items.map(it => ({ id: it.id, x: it.x, y: it.y, owner: sh.ownerOf(rush, it.id)?.n ?? null })) } : null,
  mood: g?.mood ?? null, staff: staff.map(m => m.kind), wheel: $('wheel').style.display === 'block', fight: fight ? { taps: fight.taps, need: fight.need } : null,
});
window.kitchenMusic = () => song && { ...song.melody, on: song.state.on, step: song.step, notes: song.log.length, kinds: song.log.map(l => l.kind) };
// Keeps a catch going for checks that wait on the hint: nothing is caught or finished while it runs.
// Checks only: finish the current catch at once, to reach the cooking steps of any dish.
// Test hook: put the knife over the next uncut piece.
window.kitchenAim = () => { const p = cook?.kind === 'chop' && cook.pieces.find(q => !q.done); if (p) { aim = p.m.position.x; art.knife.position.x = aim; } return !!p; };
// Test hooks: open the wheel and pick an action; settle a fight.
window.kitchenWheel = id => { if (phase === 'order' || phase === 'thrown') openWheel(phase === 'order' ? 'order' : 'payback'); if (phase === 'wheel') pickWheel(id); return phase; };
window.kitchenFight = win => { if (!fight) return false; if (win) { fight.taps = fight.need - 1; fightTap(); } else fight.t = sim.FIGHT_SECS; return true; };
window.kitchenCall = i => { const e = day?.line?.[i]; if (e) callGuest(e); return !!e; };
window.kitchenThrow = () => { throwNext = true; };
window.kitchenMood = m => { if (g) g.mood = m; return !!g; };
window.kitchenRush = (seed, night, mission, rung) => { if (screen !== 'menu' && phase !== 'sky') return false; if (Number.isInteger(rung) && rung >= 0 && rung <= rushSave.rung && rung < sh.rungsOpen(save)) rushRung = rung; if (seed != null) rushSeed = seed; if (night && sh.nightsFor(save).includes(night)) rushNight = night; if (mission !== undefined) rushMission = typeof mission === 'string' && Object.hasOwn(sh.MISSIONS, mission) ? mission : null; beginRush(); return true; };
window.kitchenRushAct = (n, id, won = true) => { const e = rush?.line.find(x => x.n === n); if (!e || phase !== 'sky' || actsFor) return false; openActs(e); if (actsFor !== e) return false; actsAt = 0; doAct(id); if (id === 'fight' && fight) window.kitchenFight(won); return true; };
window.kitchenSkipCatch = () => { skipCatch = true; };
window.kitchenGolden = () => { goldenNext = true; };
window.kitchenCritic = () => { criticNext = true; };
window.kitchenExtra = () => { const c = g?.catch; if (phase !== 'catch' || !c || c.extra) return false; c.extra = { id: 'bones', n: -1 }; c.tray.push(c.extra); extraCard(); return true; };   // an unwanted catch, now   // the next day has a famous chef as its second guest
window.kitchenRobber = () => { robberNext = true; };   // the next day has a robber after its first guest
window.kitchenRareState = () => ({ phase, critic: g?.critic ?? null, heart: heart.on, robber: $('robber').style.display, coins: save.coins, stolen: day?.stolen ?? 0, criticTook: day?.criticTook ?? 0, thrown: !!g?.bill?.thrown, strict: !!g?.bill?.strict, price: g?.bill?.price ?? null, q: g?.q ?? null, steps: g?.steps ?? null, fry: cook?.kind === "fry" ? +cook.d.toFixed(2) : null, held: !!cook?.held, robAt: day?.robAt ?? null, i: day?.i ?? null, plan: day?.plan?.map(p => (p.critic ? "C" : "") + (p.robber ? "R" : "") + p.recipe) ?? null });
window.kitchenAlive = () => { if (g?.catch) { g.catch.got = {}; g.catch.tray = []; g.catch.done = false; } };
// For checks: how far the lowest chop piece or settled bit sits above the board's top (negative is inside the board).
window.kitchenChopLow = () => cook?.kind === 'chop' ? { flying: cook.bits.filter(b => b.t > 0 && b.t < 1 && b.m.position.y > b.y0 + 0.005).length, pieces: cook.pieces.filter(p => !p.done).map(p => ({ id: p.id, low: +(lowOf(p.m) - boardTop()).toFixed(4) })), bits: cook.bits.filter(b => { if (b.t < 1) return false; const bb = new art.THREE.Box3().setFromObject(art.board); return b.m.position.x > bb.min.x && b.m.position.x < bb.max.x && b.m.position.z > bb.min.z && b.m.position.z < bb.max.z; }).map(b => +(lowOf(b.m) - boardTop()).toFixed(4)) } : null;
// For checks: every ingredient laid on the board the old way (a fixed height) and seated; lowest point above the board top.
window.kitchenBoardFit = () => Object.keys(ING).map(id => { const m = lie(art.item(itemModel(id), 0.24)); m.position.set(0, TOP + 0.045, 0.12); const old = +(lowOf(m) - boardTop()).toFixed(4); seat(m); return { id, old, now: +(lowOf(m) - boardTop()).toFixed(4) }; });
// Runs driven by a test hook or a test URL are marked in the lab record, so they never count as ordinary play.
for (const k of ['kitchenWheel', 'kitchenFight', 'kitchenCall', 'kitchenThrow', 'kitchenMood', 'kitchenRush', 'kitchenRushAct', 'kitchenSkipCatch', 'kitchenGolden', 'kitchenAlive', 'kitchenCritic', 'kitchenRobber', 'kitchenExtra']) {
  const f = window[k]; if (typeof f !== 'function') continue;
  window[k] = (...a) => { if (!tampered) { tampered = true; rec.event('hook', { id: k }); } return f(...a); };
}
window.kitchenScreen = (x, y, z) => art && art.toScreen(new art.THREE.Vector3(x, y, z));
