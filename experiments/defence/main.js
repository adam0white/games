// Body Defence: the page. sim.js holds the rules; this file draws, listens, sounds and saves.
import {
  newRun, step, act, done, result, toSave, fromSave, canOpen, canGrow, canSignal, signalOpen, memoryOf, canCall, callBonus, zonesNow,
  NICHES, COST, GROW, KINDS, WAVES, TPS, DT, SAVE_KEY, VITALITY, FIRST_WAVE_AT, SIGNAL,
} from './sim.js';
import * as art from './art.js';
import { t, lang, apply, setLang } from './words.js';
import { langLabel } from '../kit/lang.js';
import { read, write, readJson, writeJson } from '../kit/save.js';
import { sound } from '../kit/audio.js';
import { onLeave, isPauseKey } from '../kit/pause.js';
import { screens } from '../kit/screens.js';
import { lab } from '../kit/lab.js';
import { hint } from '../kit/hint.js';
import { playZoom } from '../kit/zoom.js';
import { settings } from '../kit/settings.js';
import { feedback } from '../kit/fx.js';
import { home } from '../kit/home.js';

playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const now = () => performance.now() / 1000;
const loadAt = performance.now();

// ---------------------------------------------------------------- saves
// The run: SAVE_KEY (defence:run:v1) holds the whole sim state, saved at each wave and whenever play stops.
// The player's own things (sound, runs finished, best) live apart.
const PREFS = 'defence:prefs';
const prefs = { v: 1, sound: true, runs: 0, wins: 0, best: 0, ...readJson(PREFS, {}) };
const storePrefs = () => writeJson(PREFS, prefs);
let checkpoint = read(SAVE_KEY);
function loadRun(value) {
  try {
    const run = fromSave(JSON.parse(value));
    return run && !done(run) ? run : null;
  } catch { return null; }
}
function writeCheckpoint(run) {
  const value = JSON.stringify(run ? toSave(run) : null);
  if (write(SAVE_KEY, value)) checkpoint = value;
}
const ownsCheckpoint = () => read(SAVE_KEY) === checkpoint;
const forget = () => { if (ownsCheckpoint()) writeCheckpoint(null); };
const hadSave = readJson(SAVE_KEY, null) !== null;
let s = loadRun(checkpoint);
// A save that passes fromSave but breaks the rules on its first step is dropped, never left to freeze the page.
if (s) { try { step(structuredClone(s)); } catch (err) { console.error(err); forget(); s = null; } }
const store = () => { if (screen === 'play' && s && !done(s) && ownsCheckpoint()) writeCheckpoint(s); };

// ---------------------------------------------------------------- sound and feedback
const snd = sound({ on: () => prefs.sound });
const tone = (f, d, v, type = 'triangle', slide = 0) => { if (snd.ctx) snd.tone(f, d, v, type, slide); };
const noise = (d, v, hz) => { if (snd.ctx) snd.noise(d, v, hz); };
const { fx, bump, log: fxLog } = feedback({ canSound: () => prefs.sound });
const voice = {
  open: k => { const b = { eat: 262, rush: 392, mark: 330 }[k]; tone(b, 0.25, 0.06); setTimeout(() => tone(b * 1.5, 0.3, 0.05), 90); },
  grow: lv => { tone(392 + lv * 98, 0.2, 0.05); setTimeout(() => tone(523 + lv * 131, 0.35, 0.05, 'sine'), 110); },
  signal: () => { noise(0.6, 0.05, 500); tone(150, 0.9, 0.07, 'sawtooth', 60); },
  refuse: () => tone(140, 0.18, 0.06, 'square', -30),
  select: () => tone(700, 0.06, 0.03, 'sine'),
  pick: n => tone(620 + n * 120, 0.08, 0.04, 'sine'),
  unload: n => { for (let i = 0; i < n; i++) setTimeout(() => tone(880 + i * 110, 0.12, 0.04, 'sine'), i * 70); },
  wave: () => { tone(196, 0.5, 0.06, 'triangle', 20); setTimeout(() => tone(247, 0.6, 0.05, 'triangle'), 180); },
  clear: () => tone(520 + Math.random() * 120, 0.06, 0.025, 'sine', -80),
  bind: () => noise(0.05, 0.03, 2400),
  leak: () => tone(90, 0.35, 0.08, 'sine', -20),
  infect: () => tone(300, 0.4, 0.04, 'sine', -120),
  cleanse: () => { tone(660, 0.2, 0.04, 'sine'); setTimeout(() => tone(990, 0.3, 0.035, 'sine'), 90); },
  scar: () => tone(110, 0.6, 0.06, 'triangle', -30),
  won: () => [392, 494, 587, 784].forEach((f, i) => setTimeout(() => tone(f, 0.6, 0.05, 'sine'), i * 160)),
  lost: () => [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.7, 0.05, 'triangle'), i * 220)),
  button: () => tone(600, 0.07, 0.04),
};

// ---------------------------------------------------------------- lab and options
const labRec = lab('defence', { lang });
const rec = home(labRec, { slug: 'defence', back: ['#menu > div'], lang });
const opts = settings('defence', {
  hints: { values: ['on', 'off'], def: 'on' },
  speed: { values: ['1', '1.4'], def: '1' },
}, { rec: labRec });
const hintsOn = () => opts.get('hints') === 'on';
const speed = () => Number(opts.get('speed')) || 1;
rec.notice($('menu').firstElementChild);
rec.toggle($('paused').firstElementChild);

// ---------------------------------------------------------------- canvas and layout
const canvas = $('c'), g = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1, V = null, safe = { t: 0, b: 0 };
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;top:env(safe-area-inset-top);bottom:env(safe-area-inset-bottom);pointer-events:none;visibility:hidden';
document.body.append(probe);
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const cs = getComputedStyle(probe); safe = { t: parseFloat(cs.top) || 0, b: parseFloat(cs.bottom) || 0 };
  const top = 52 + safe.t + 2, side = sideways.matches;
  document.body.classList.toggle('side', side);
  // Wide screens (landscape phones, desktops) put the tray in a column on the right, so the field keeps its height.
  V = side ? art.view(W, H, { x: 6, y: top, w: W - 12 - TRAY_W, h: H - top - safe.b - 6 })
    : art.view(W, H, { x: 6, y: top, w: W - 12, h: H - top - 96 - safe.b });
}
const TRAY_W = 124, sideways = matchMedia('(min-aspect-ratio: 6/5)');
addEventListener('resize', resize);
const toWorld = (x, y) => ({ x: (x - V.ox) / V.s, y: (y - V.oy) / V.s });
const toScreen = (x, y) => ({ x: Math.round(V.ox + x * V.s), y: Math.round(V.oy + y * V.s) });

// ---------------------------------------------------------------- play state
let screen = 'menu', paused = false, sel = null, acc = 0, last = now(), sparks = [], firstOpenAt = null, playAt = null, lastClear = 0, frames = 0;
const SIGNAL_HOLD_MS = 700;
let hold = null; // a signal being held: { n, pointerId, t0 }
const playing = () => screen === 'play' && !paused && s && !done(s);

function beginRun() {
  s = newRun((Date.now() ^ (Math.random() * 1e9)) >>> 0);
  writeCheckpoint(s); enterPlay(true);
}
function enterPlay(fresh) {
  snd.unlock?.(); snd.release?.();
  sel = null; acc = 0; paused = false; playAt ??= performance.now();
  show('play');
  rec.start({ ...opts.snapshot(), seed: s.seed, wave: s.wave, fresh: !!fresh, lang: lang() });
  fx('enter', fresh ? voice.wave : voice.button, () => bump('#statusLine'));
}

function handle(e) {
  const at = (x, y, col, r0 = 4, r1 = 18, life = 0.5) => { if (!reduced) sparks.push({ x, y, col, r0, r1, life, t0: now() }); };
  switch (e.e) {
    case 'open': { const [x, y] = NICHES[e.n]; fx('open', () => voice.open(e.kind), () => { at(x, y, art.C[e.kind], 10, 40, 0.7); bump('#prot'); }); rec.event('open', { n: e.n, kind: e.kind, wave: s.wave, t: s.tick }); if (firstOpenAt === null) firstOpenAt = performance.now(); help.done(); break; }
    case 'grow': { const [x, y] = NICHES[e.n]; fx('grow', () => voice.grow(e.lv), () => { at(x, y, '#ffd98a', 20, 70, 0.8); bump('#prot'); }); rec.event('grow', { n: e.n, lv: e.lv, wave: s.wave, t: s.tick }); break; }
    case 'signal': { const [x, y] = NICHES[e.n]; fx('signal', voice.signal, () => { at(x, y, '#ff6a3a', 10, SIGNAL.r, 1.2); bump('#vit'); }); rec.event('signal', { n: e.n, wave: s.wave, t: s.tick }); break; }
    case 'refuse': fx('refuse', voice.refuse, () => shakeTray()); break;
    case 'pick': fx('pick', () => voice.pick(e.carry), () => at(s.col.x, s.col.y, art.C.drop, 4, 14, 0.35)); break;
    case 'unload': fx('unload', () => voice.unload(e.n), () => { bump('#prot'); at(s.col.x, s.col.y, art.C.home, 8, 30, 0.6); }); break;
    case 'wave': fx('wave', voice.wave, () => bump('#waveHud')); say(t('say_wave', { n: e.wave })); store(); rec.event('wave', { wave: e.wave, vit: +s.vit.toFixed(2), prot: s.prot }); break;
    case 'calm': store(); break;
    case 'clear': if (now() - lastClear > 0.08) { lastClear = now(); fx('clear', voice.clear, null); } at(e.x, e.y, '#ffffff', 3, 14, 0.4); break;
    case 'bind': at(e.x, e.y, art.C.rush, 2, 10, 0.3); if (now() - lastClear > 0.06) { lastClear = now(); fx('bind', voice.bind, null); } break;
    case 'leak': fx('leak', voice.leak, () => { bump('#vit'); if (!reduced) flash = now(); }); break;
    case 'call': fx('call', voice.wave, () => { bump('#prot'); bump('#statusLine'); }); rec.event('call', { wave: s.wave, bonus: e.bonus }); break;
    case 'infect': fx('infect', voice.infect, null); say(t('say_infect')); break;
    case 'cleanse': fx('cleanse', voice.cleanse, () => { const h = s.hosts[e.h]; at(h.x, h.y, '#ffffff', 10, 30, 0.6); }); say(t('say_cleanse')); break;
    case 'scar': fx('scar', voice.scar, () => bump('#vit')); break;
    case 'won': case 'lost': finish(); break;
  }
}
let flash = -9;
const say = text => { $('say').textContent = text; };
// Numbers in the player's language (Turkish writes %59 and 5,0).
const num = (x, d = 0) => new Intl.NumberFormat(lang(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
const pct = x => new Intl.NumberFormat(lang(), { style: 'percent' }).format(x);
function shakeTray() { for (const b of document.querySelectorAll('.pick')) if (!b.hidden) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } }

function finish() {
  const r = result(s);
  prefs.runs++; if (r.won) prefs.wins++; prefs.best = Math.max(prefs.best, r.won ? r.kept : 0); storePrefs();
  rec.end(r.won ? 'won' : 'lost', { ...r, seed: s.seed, seconds: Math.round(r.seconds), played: Math.round((performance.now() - (playAt ?? loadAt)) / 1000) });
  forget();
  fx(r.won ? 'won' : 'lost', r.won ? voice.won : voice.lost, null);
  say(t(r.won ? 'say_won' : 'say_lost'));
  endCard(r);
  const completed = s;
  setTimeout(() => { if (s === completed) show('end'); }, reduced ? 0 : 900);
}
function endCard(r) {
  $('endTitle').textContent = t(r.won ? 'won' : 'lost');
  // A loss says why: what reached the vessel, by kind, and cells lost to scarring and inflammation.
  const why = [...['bac', 'vir', 'fun'].filter(k => r.leakBy[k] > 0).map(k => t('whyLeak', { what: t('k_' + k), n: num(r.leakBy[k]) })),
    ...(r.scars ? [t('whyScar', { n: num(r.scars * 2) })] : []), ...(r.burned >= 1 ? [t('whyBurn', { n: num(Math.round(r.burned)) })] : [])];
  $('endSub').textContent = r.won ? '' : [t('lostAt', { n: r.wave, of: WAVES.length }), ...(why.length ? [t('lostWhy', { list: why.join(', ') })] : [])].join('\n');
  const m = Math.floor(r.seconds / 60), sec = Math.round(r.seconds % 60);
  const rows = [
    ['kept', pct(r.kept)], ['spent', num(r.bound)], ['gathered', num(r.gathered)], ['burned', num(r.burned, 1)],
    ['learned', r.learned.length ? r.learned.map(k => t('k_' + k)).join(', ') : t('none')], ['time', t('minutes', { m, s: sec })],
  ];
  $('results').replaceChildren(...rows.flatMap(([k, v]) => { const a = document.createElement('span'), b = document.createElement('b'); a.textContent = t(k); b.textContent = v; return [a, b]; }));
  const rungs = ['molecule', 'cell', 'tissue', 'organ', 'system', 'organism', 'population', 'community', 'ecosystem', 'biosphere'];
  $('ladder').replaceChildren(...rungs.map(k => { const el = document.createElement('span'); el.textContent = t('rung_' + k); if (k === 'tissue') { el.className = 'here'; el.title = t('here'); } if (k === 'organ') el.className = 'lock'; return el; }));
}

// ---------------------------------------------------------------- the frame
function frame() {
  requestAnimationFrame(frame); frames++;
  const tn = now(), dt = Math.min(0.1, tn - last); last = tn;
  if (screen === 'play' && !paused && s && !done(s)) {
    acc += dt * speed();
    try { while (acc >= DT && !done(s)) { step(s); for (const e of s.ev) handle(e); s.ev.length = 0; acc -= DT; } }
    catch (err) { console.error(err); forget(); s = null; show('menu'); }
  }
  if (playing() && hold) {
    const progress = (performance.now() - hold.t0) / SIGNAL_HOLD_MS;
    sig.style.setProperty('--fill', `${Math.min(100, progress * 100)}%`);
    if (progress >= 1) completeSignal(hold.n);
  }
  draw(tn);
  if (screen === 'play') hud();
}
function draw(tn) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#2a1420'; g.fillRect(0, 0, W, H);
  if (!s || !V) return;
  const tt = reduced ? 0 : tn;
  g.setTransform(dpr * V.s, 0, 0, dpr * V.s, dpr * V.ox, dpr * V.oy);
  g.save(); g.beginPath(); g.rect(0, 0, 360, 600); g.clip();
  art.field(g, s, tt, s.vit);
  art.zones(g, s, tt);
  art.hosts(g, s, tt);
  art.niches(g, s, tt, sel, !s.pools.some(Boolean));
  art.drops(g, s, tt);
  art.cells(g, s, tt);
  art.foes(g, s, tt);
  art.collector(g, s, tt);
  sparks = sparks.filter(p => tn - p.t0 < p.life); art.sparks(g, sparks, tn);
  if (tn - flash < 0.4) { g.fillStyle = `rgba(255,60,60,${0.3 * (1 - (tn - flash) / 0.4)})`; g.fillRect(0, 560, 360, 40); }
  g.restore();
}

// ---------------------------------------------------------------- top bar and tray
for (const [id, k] of [['iTissue', 'tissue'], ['iProtein', 'protein'], ['m_bac', 'bac'], ['m_vir', 'vir'], ['m_fun', 'fun']]) art.icon($(id).getContext('2d'), k, $(id).width);
for (const k of [...KINDS, 'grow', 'signal']) { const c = $('p_' + k).querySelector('canvas'); art.icon(c.getContext('2d'), k, c.width); }
let lastHud = '';
function hud() {
  const vit = Math.ceil(s.vit), burning = zonesNow(s).length > 0, secs = Math.max(0, Math.ceil((s.next - s.tick) / TPS));
  const status = s.phase === 'calm' ? t(s.wave === 0 ? 'firstIn' : 'nextIn', { n: secs }) + (canCall(s) && callBonus(s) > 0 ? ` · ${t('callNow', { n: callBonus(s) })}` : '') : t('holding', { n: s.wave });
  $('status').classList.toggle('call', canCall(s)); $('status').setAttribute('aria-disabled', String(!canCall(s)));
  const key = [vit, burning, canCall(s), s.prot, s.wave, s.phase, sel, status, lang(), ...s.pools.map(p => p ? p.kind + p.lv + (p.cd > s.tick ? Math.ceil((p.cd - s.tick) / TPS) : 0) : '-'), Object.values(s.mem).map(m => m > 0).join()].join('|');
  if (key === lastHud) return; lastHud = key;
  $('vitBar').classList.toggle('burn', zonesNow(s).length > 0);
  $('vit').textContent = vit; $('vitBar').style.width = `${100 * Math.max(0, s.vit) / VITALITY}%`;
  $('prot').textContent = s.prot; $('waveHud').textContent = t('waveShort', { n: s.wave, of: WAVES.length });
  for (const k of ['bac', 'vir', 'fun']) $('m_' + k).style.opacity = s.mem[k] > 0 ? String(0.45 + 0.55 * ((memoryOf(s, k) - 1) / 0.6)) : '0.18';
  $('statusLine').textContent = status;
  $('dots').replaceChildren(...WAVES.map((_, i) => { const d = document.createElement('i'); d.className = i < s.wave - (s.phase === 'wave') ? 'done' : i === s.wave - 1 && s.phase === 'wave' ? 'now' : ''; return d; }));
  const p = sel === null ? null : s.pools[sel], empty = sel !== null && !p;
  $('status').hidden = sel !== null;
  for (const k of KINDS) { const b = $('p_' + k); b.hidden = !empty; b.classList.toggle('poor', s.prot < COST[k]); b.querySelector('.cost').textContent = COST[k]; }
  $('p_grow').hidden = !p;
  if (p) {
    const full = p.lv >= 2; $('growWord').textContent = t(full ? 'full' : 'grow');
    $('p_grow').querySelector('.cost').textContent = full ? '' : GROW[p.lv]; $('p_grow').querySelector('.cost').hidden = full;
    $('p_grow').classList.toggle('poor', full || s.prot < GROW[p.lv]);
  }
  $('p_signal').hidden = !p || !signalOpen(s);
  if (p) { const wait = Math.ceil((p.cd - s.tick) / TPS); $('signalWord').textContent = wait > 0 ? t('signalWait', { n: wait }) : t('signal'); $('p_signal').classList.toggle('poor', wait > 0); }
}

// ---------------------------------------------------------------- input
const GAP = NICHES.map(([x, y], n) => Math.min(...NICHES.filter((_, m) => m !== n).map(([u, v]) => Math.hypot(u - x, v - y))));
let dragging = null; // the pointerId steering the collector; a second finger does not take over
function nicheAt(x, y) {
  // A finger is about 26 px wide; the reach never passes 40 world units, so a tap between two niches (56 apart) can steer.
  // Each niche also stops short of halfway to its nearest neighbour, so the middle between two niches always steers.
  const w = toWorld(x, y), reach = Math.max(30, Math.min(40, 26 / V.s));
  let best = null, bd = Infinity;
  for (const [n, [nx, ny]] of NICHES.entries()) { const d = Math.hypot(nx - w.x, ny - w.y); if (d < Math.min(reach, GAP[n] * 0.45) && d < bd) { bd = d; best = n; } }
  return best;
}
canvas.addEventListener('pointerdown', e => {
  if (!playing()) return;
  e.preventDefault(); help.done();
  const n = nicheAt(e.clientX, e.clientY);
  if (n !== null) { sel = sel === n ? null : n; lastHud = ''; fx('select', voice.select, () => { const [x, y] = NICHES[n]; if (!reduced) sparks.push({ x, y, col: '#ffffff', r0: 18, r1: 14, life: 0.3, t0: now() }); }); return; }
  if (sel !== null) { sel = null; lastHud = ''; }
  if (dragging !== null) return;
  dragging = e.pointerId; canvas.setPointerCapture?.(e.pointerId);
  const w = toWorld(e.clientX, e.clientY); act(s, { t: 'aim', x: w.x, y: w.y });
  fx('aim', null, () => { if (!reduced) sparks.push({ x: w.x, y: w.y, col: art.C.col, r0: 2, r1: 12, life: 0.35, t0: now() }); });
});
canvas.addEventListener('pointermove', e => { if (dragging !== e.pointerId || paused || !s) return; const w = toWorld(e.clientX, e.clientY); act(s, { t: 'aim', x: w.x, y: w.y }); });
const stopDrag = e => { if (e.pointerId === dragging) dragging = null; };
canvas.addEventListener('pointerup', stopDrag); canvas.addEventListener('pointercancel', stopDrag);

for (const k of KINDS) $('p_' + k).addEventListener('click', () => {
  if (sel === null || !playing()) return;
  const n = sel;
  if (act(s, { t: 'open', n, kind: k })) { sel = null; bump('#p_' + k); }
  for (const e of s.ev) handle(e); s.ev.length = 0; lastHud = '';
});
$('p_grow').addEventListener('click', () => {
  if (sel === null || !playing()) return;
  act(s, { t: 'grow', n: sel }); for (const e of s.ev) handle(e); s.ev.length = 0; lastHud = ''; bump('#p_grow');
});
// The signal is held, not tapped: the button fills over 0.7 s; letting go early cancels. A keyboard press signals at once.
const sig = $('p_signal');
sig.addEventListener('pointerdown', e => {
  e.preventDefault(); if (sel === null || !playing() || hold) return;
  if (!canSignal(s, sel)) { act(s, { t: 'signal', n: sel }); for (const ev of s.ev) handle(ev); s.ev.length = 0; return; }
  hold = { n: sel, pointerId: e.pointerId, t0: performance.now() }; sig.setPointerCapture?.(e.pointerId); fx('charge', () => tone(220, 0.7, 0.03, 'sine', 200), null);
});
function endHold() { hold = null; sig.style.setProperty('--fill', '0%'); lastHud = ''; }
function completeSignal(n) {
  endHold(); act(s, { t: 'signal', n });
  for (const e of s.ev) handle(e);
  s.ev.length = 0;
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) sig.addEventListener(type, e => {
  if (!hold || hold.pointerId !== e.pointerId) return;
  if (type === 'pointerup' && playing() && performance.now() - hold.t0 >= SIGNAL_HOLD_MS) completeSignal(hold.n);
  else { endHold(); fx('cancel', () => tone(180, 0.1, 0.03, 'sine'), null); }
});
sig.addEventListener('click', e => { if (e.detail === 0 && sel !== null && playing()) { act(s, { t: 'signal', n: sel }); for (const ev of s.ev) handle(ev); s.ev.length = 0; } });

addEventListener('keydown', e => {
  if (isPauseKey(e)) { if (screen === 'play') { paused ? resume() : pause(); } return; }
  if (screen !== 'play' || paused || !s) return;
  const n = Number(e.key);
  // The same number again lets go of the niche, and the status line (call the next wave early) comes back.
  if (n >= 1 && n <= NICHES.length) { sel = sel === n - 1 ? null : n - 1; lastHud = ''; fx('select', voice.select, null); return; }
  // Arrow keys and WASD nudge where the collector rests, 30 units a press.
  const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (nudge) { e.preventDefault(); act(s, { t: 'aim', x: s.col.ax + 30 * nudge[0], y: s.col.ay + 30 * nudge[1] }); fx('aim', null, null); }
});

// ---------------------------------------------------------------- menu, pause, end
const cards = screens(['menu', 'paused', 'end']);
function show(name) {
  screen = name; paused = false; endHold(); dragging = null;
  cards(name === 'play' ? null : name);
  $('pause').style.display = name === 'play' ? 'grid' : 'none';
  $('hud').classList.toggle('on', name === 'play' || name === 'end');
  $('tray').classList.toggle('on', name === 'play');
  $('tray').inert = name !== 'play';
  if (name === 'menu') menuLabels();
  lastHud = '';
}
function menuLabels() {
  const going = s && !done(s);
  $('play').textContent = going ? t('continueWave', { n: Math.max(1, s.wave) }) : t('begin');
  $('again2').hidden = !going; $('leftNote').hidden = !going;
}
const soundLabel = () => { $('sound').textContent = $('sound2').textContent = t(prefs.sound ? 'soundOn' : 'soundOff'); };
function localize() { apply(); for (const b of document.querySelectorAll('.language')) langLabel(b, lang()); document.title = t('title'); menuLabels(); soundLabel(); redrawOpts(); lastHud = ''; if (s && done(s)) endCard(result(s)); }
for (const b of document.querySelectorAll('.language')) b.addEventListener('click', () => { setLang(lang() === 'en' ? 'tr' : 'en'); localize(); fx('lang', voice.button, () => bump(b)); });
const toggleSound = () => { prefs.sound = !prefs.sound; storePrefs(); soundLabel(); if (prefs.sound) { snd.unlock?.(); if (!paused) snd.release?.(); } else snd.hold?.(); fx('sound', voice.button, () => bump('#sound')); };
$('sound').addEventListener('click', toggleSound); $('sound2').addEventListener('click', toggleSound);
$('play').addEventListener('click', () => { refreshRun(); fx('play', voice.button, () => bump('#play')); if (s && !done(s)) enterPlay(false); else beginRun(); });
$('again2').addEventListener('click', () => { fx('again', voice.button, () => bump('#again2')); beginRun(); });
$('endAgain').addEventListener('click', () => { fx('again', voice.button, () => bump('#endAgain')); beginRun(); });
$('endMenu').addEventListener('click', () => { fx('menu', voice.button, null); s = null; show('menu'); });
$('optsButton').addEventListener('click', () => { const open = $('menuOpts').hidden; $('menuOpts').hidden = !open; $('optsButton').setAttribute('aria-expanded', String(open)); fx('options', voice.button, () => bump('#optsButton')); });
const optWords = { label: id => t('set_' + id), name: (id, v) => t('set_' + id + '_' + v.replace('.', '_')) };
const redraws = [opts.panel($('menuOpts'), optWords), opts.panel($('pauseOpts'), optWords)];
function redrawOpts() { for (const r of redraws) r(); }
function pause() {
  if (screen !== 'play' || paused) return;
  paused = true; endHold(); dragging = null; cards('paused'); $('pause').style.display = 'none'; snd.hold?.(); store();
  $('tray').inert = true;
  $('resume').focus({ preventScroll: true }); fx('pause', voice.button, null);
}
function resume() {
  if (!paused) return;
  paused = false; $('tray').inert = false; snd.release?.(); cards(null); $('pause').style.display = 'grid'; last = now(); fx('resume', voice.button, () => bump('#pause'));
}
$('pause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
$('pause').addEventListener('click', e => { e.preventDefault(); pause(); });
$('resume').addEventListener('click', resume);
$('toMenu').addEventListener('click', () => {
  if (s && !done(s)) { store(); rec.end('left', { wave: s.wave, vit: +s.vit.toFixed(2), seconds: Math.round(s.tick / TPS) }); }
  paused = false; snd.release?.(); fx('menu', voice.button, null); show('menu');
});
// Calling the next wave early: tap the status line between waves.
$('status').addEventListener('click', () => { if (!playing() || !canCall(s)) return; act(s, { t: 'call' }); for (const e of s.ev) handle(e); s.ev.length = 0; lastHud = ''; });
$('status').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('status').click(); } }); // focusable (Tab), so a keyboard can call a wave early too
onLeave(pause);
function refreshRun() {
  const value = read(SAVE_KEY);
  if (value === checkpoint) return;
  checkpoint = value;
  s = loadRun(value);
  show('menu');
}
addEventListener('storage', e => { if (e.key === SAVE_KEY || e.key === null) refreshRun(); });

// ---------------------------------------------------------------- first-time help
const help = hint(canvas, {
  kind: 'tap', key: 'defence:hint', delay: 3000, label: t('hintTap'),
  bottom: () => Math.round(H - safe.b - toScreen(...NICHES[5]).y),
  when: () => screen === 'play' && !paused && hintsOn() && !!s && !s.pools.some(Boolean) && sel === null,
  played: hadSave || prefs.runs > 0,
});

// ---------------------------------------------------------------- for checks
window.defenceState = () => ({
  screen, paused, sound: prefs.sound, settings: opts.snapshot(), lang: lang(),
  wave: s?.wave ?? null, phase: s?.phase ?? null, vit: s ? +s.vit.toFixed(2) : null, prot: s?.prot ?? null, tick: s?.tick ?? 0, sel,
  pools: s ? s.pools.map(p => p && { kind: p.kind, lv: p.lv, hot: p.hot > s.tick }) : null, zones: s ? (s.zones ?? []).filter(z => z.until > s.tick).length : 0,
  foes: s?.foes.length ?? 0, carry: s?.col.carry ?? 0, collector: s ? toScreen(s.col.x, s.col.y) : null,
  niches: V ? NICHES.map(([x, y]) => toScreen(x, y)) : null, view: V && { ox: V.ox, oy: V.oy, w: V.w, h: V.h },
  firstOpenMs: firstOpenAt === null ? null : Math.round(firstOpenAt - (playAt ?? loadAt)), result: s && done(s) ? result(s) : null,
  fx: fxLog().slice(-30), hint: !!help?.shown, frames,
});
// Checks play a run forward with the scripted players in bots.mjs (the same inputs a player has), to reach a screen.
if (new URLSearchParams(location.search).has('test')) window.defenceAdvance = async (name, seconds) => {
  const { drive } = await import('./bots.mjs');
  drive(s, name, Math.round(seconds * TPS), e => handle(e));
  lastHud = ''; return window.defenceState();
};

resize();
localize();
requestAnimationFrame(frame);
