// Thumb Duel: the page. Input, drawing, sound, save, cards. The rules are in sim.js and the bot in brain.js.
import { createMatch, step, blank, mirror, useMath, DT, KINDS, CONTROL, WIN, PADS, MEMORY, HOCKEY, SUMO, BALANCE, TUG, CATCH, DRAW, SWIPE, LAUNCH, PUMP, SNAP, POTATO } from './sim.js';
import { makeBot, STRENGTHS, rankSkill } from './brain.js';
import { RANKS, FINAL, UNLOCKS, ROTATION, OPTIONS, deckFor, winFor, unlockedAt, rankName, topFromOld } from './ladder.js';
import { RUN, runRank, runKinds, newRun, nextDuel, scoreDuel, medalFor, recordRun, recordToday, readRecord } from './run.js';
import { utcDay } from '../kit/daily.js';
import { settings } from '../kit/settings.js';
import { feedback } from '../kit/fx.js';
import { home } from '../kit/home.js';
import { C, side as cols, TAU, rrect, circle, shadow, noShadow, star, critter, beetle, lantern, firefly, seed, paddle, drop, finger } from './art.js';
import { readJson, writeJson } from '../kit/save.js';
import { sound, musicSwitch } from '../kit/audio.js';
import { onLeave, isPauseKey, onControl } from '../kit/pause.js';
import { screens } from '../kit/screens.js';
import { keyBoard, keyLine, keyAssist, resultCard } from '../kit/keys.js';
import { lab } from '../kit/lab.js';
import { hint } from '../kit/hint.js';
import { playZoom } from '../kit/zoom.js'; playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
import { newCode, cleanCode, codeFromLink, linkFor, share } from '../kit/room.js';
import { roomTrouble } from '../kit/room-trouble.js';
import { sameMath } from '../kit/samemath.js';
import { FRIEND_KINDS, PER_TICK, drive, heldFrom, stateHash, tapsFor, tapHolds } from './net.js';
import { friendLink } from './friend.js';
import { t as tr, apply as applyWords, lang } from './words.js';
keyLine(() => tr('keys')); // with ?keys=1 (docs/agent-play.md)

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(pointer: fine)');
const ONLY = KINDS.includes(query.get('only')) ? query.get('only') : null;
const FAST = query.get('fast') === '1'; // tests only: short intros

// ---------------------------------------------------------------- save: one JSON blob, fields only ever grow (NOTES.md)
const KEY = 'duel-save';
// The ladder (2026-11-29) has its own key, so the first save's format stays exactly as it was: top is the highest
// rank open; ranks[i] = { won, run, best } per rank; crowns counts final wins.
const LADDER_KEY = 'duel-ladder';
const save = { v: 1, sound: true, matches: 0, friend: { side: -1, run: 0, best: 0 }, solo: { easy: { won: 0, run: 0, best: 0 }, medium: { won: 0, run: 0, best: 0 }, hard: { won: 0, run: 0, best: 0 } },
  ladder: { top: 0, ranks: {}, crowns: 0 } };
// Another tab may have saved since this one loaded: load() runs again before every change, so a stale tab's Sound
// switch or match result never writes old progress over newer progress.
function load() {
  const old = readJson(KEY, null);
  const num = v => Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
  if (old && typeof old === 'object') {
    if (typeof old.sound === 'boolean') save.sound = old.sound;
    save.matches = num(old.matches);
    if (old.friend && typeof old.friend === 'object') save.friend = { side: [0, 1].includes(old.friend.side) ? old.friend.side : -1, run: num(old.friend.run), best: num(old.friend.best) };
    for (const l of STRENGTHS) { const o = old.solo?.[l]; if (o && typeof o === 'object') save.solo[l] = { won: num(o.won), run: num(o.run), best: num(o.best) }; }
  }
  const L = readJson(LADDER_KEY, null);
  if (L && typeof L === 'object') {
    save.ladder.top = num(L.top); save.ladder.crowns = num(L.crowns);
    if (L.ranks && typeof L.ranks === 'object') for (const [i, o] of Object.entries(L.ranks)) if (/^\d+$/.test(i) && o && typeof o === 'object') save.ladder.ranks[i] = { won: num(o.won), run: num(o.run), best: num(o.best) };
  }
  // A player of the first three bots starts the ladder past what they beat (ladder.js topFromOld).
  save.ladder.top = Math.max(save.ladder.top, topFromOld(save.solo));
}
load();
const store = () => { const { ladder, ...first } = save; writeJson(KEY, first); writeJson(LADDER_KEY, ladder); };
const rankRec = r => save.ladder.ranks[r] ?? (save.ladder.ranks[r] = { won: 0, run: 0, best: 0 });
const open = r => r <= save.ladder.top;
const starsOf = r => Math.min(3, save.ladder.ranks[r]?.best ?? 0);
const rankOf = id => typeof id === 'string' && /^r\d+$/.test(id) ? Number(id.slice(1)) : null; // solo is 'r<rank>' while playing the bot

// ---------------------------------------------------------------- canvas and layout (CSS px)
const cv = $('c'), g = cv.getContext('2d');
let W = 0, H = 0, dpr = 1, inset = 0, k = 300, bx = 0, cy = 0;
function layout() {
  const { width, height } = cv.getBoundingClientRect();
  if (W && (W !== width || H !== height)) clearInput();
  dpr = Math.min(2, devicePixelRatio || 1);
  W = width; H = height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const cs = getComputedStyle($('probe'));
  inset = Math.max(parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingBottom) || 0); // the larger inset on both halves, so neither player gets less
  k = Math.min(W - 8, (H - 2 * inset - 8) / 2, 520);
  bx = (W - k) / 2; cy = H / 2;
}
const P = (x, y) => [bx + x * k, cy + y * k];
// Playing a friend by link, the guest is side 1 and sees the whole canvas turned half round, so its own side is at the
// bottom the right way up. `view` takes a point on the glass to the canvas's own (unturned) frame.
let flip = false;
const view = (x, y) => flip ? [W - x, H - y] : [x, y];
const toBoard = (sx, sy) => [(sx - bx) / k, (sy - cy) / k];
// Draw in side `i`'s own frame: side 1's half is the board turned half round about its middle.
function withSide(i, fn) { if (i === 0) return fn(); g.save(); g.translate(2 * (bx + k / 2), 2 * cy); g.scale(-1, -1); fn(); g.restore(); }

// ---------------------------------------------------------------- sound: all synthesized through the kit
const snd = sound({ on: () => save.sound, music: { preset: 'lantern', bpm: 100, key: 3, volume: 0.8 } });
let mus = null; // the device-wide Music switch (kit/audio.js musicSwitch, beads lab-13r)
const tone = (f, d, v, type = 'sine', slide = 0) => { if (snd.ctx) snd.tone(f, d, v, type, slide); };
const noise = (d, v, hz) => { if (snd.ctx) snd.noise(d, v, hz); };
const later = (ms, fn) => setTimeout(() => { if (!paused) fn(); }, ms);
const NOTES = [523.25, 659.25, 783.99, 987.77];
const voice = {
  tap: i => tone(i ? 620 : 720, 0.05, 0.05, 'triangle'),
  pull: i => { tone((i ? 180 : 210) + Math.random() * 30, 0.09, 0.08, 'sawtooth', -60); noise(0.06, 0.06, 900); },
  lit: () => { tone(1320, 0.6, 0.12); tone(1760, 0.45, 0.06); },
  shot: () => { noise(0.12, 0.25, 1500); tone(900, 0.25, 0.08, 'square', -500); },
  early: () => tone(170, 0.4, 0.12, 'sawtooth', -70),
  soft: () => tone(400, 0.15, 0.05, 'triangle', -100),
  shove: () => { noise(0.2, 0.3, 280); tone(110, 0.22, 0.15, 'sine', -40); },
  whiff: () => { noise(0.25, 0.12, 3200); tone(620, 0.3, 0.06, 'sine', -450); },
  catch: () => [988, 1319, 1568].forEach((f, i) => later(i * 60, () => tone(f, 0.25, 0.08, 'triangle'))),
  miss: () => tone(200, 0.25, 0.08, 'square', -60),
  appear: () => tone(1500, 0.12, 0.03, 'sine', 300),
  hit: p => { noise(0.05, 0.15 + p * 0.25, 2400); tone(600 + p * 600, 0.06, 0.07, 'square'); },
  wall: () => noise(0.04, 0.08, 1800),
  goal: () => [523, 659, 784, 1047].forEach((f, i) => later(i * 70, () => tone(f, 0.3, 0.1, 'triangle'))),
  show: p => tone(NOTES[p], 0.36, 0.1, 'triangle'),
  pad: (p, ok) => ok ? tone(NOTES[p], 0.2, 0.1, 'triangle') : tone(140, 0.45, 0.12, 'sawtooth', -40),
  round: () => [784, 1175].forEach((f, i) => later(i * 90, () => tone(f, 0.3, 0.08, 'triangle'))),
  fall: () => { tone(520, 0.45, 0.08, 'sine', -400); later(380, () => noise(0.15, 0.12, 1200)); },
  back: () => tone(880, 0.1, 0.04, 'sine', 200),
  beep: n => tone(n ? 660 : 990, n ? 0.12 : 0.3, 0.1, 'square'),
  point: () => { tone(784, 0.15, 0.1, 'triangle'); later(110, () => tone(1047, 0.35, 0.11, 'triangle')); },
  draw: () => { tone(440, 0.2, 0.08, 'triangle'); later(150, () => tone(440, 0.25, 0.08, 'triangle')); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => later(i * 110, () => { tone(f, 0.4, 0.1, 'triangle'); tone(f / 2, 0.4, 0.05, 'sine'); })),
  ready: () => tone(880, 0.12, 0.08, 'triangle', 200),
  heart: () => { tone(330, 0.18, 0.1, 'triangle', -80); later(140, () => tone(220, 0.3, 0.1, 'triangle', -60)); },
  over: () => [392, 330, 262].forEach((f, i) => later(i * 150, () => tone(f, 0.3, 0.09, 'triangle'))),
  decider: () => [392, 523, 659, 784].forEach((f, i) => later(i * 120, () => { tone(f, 0.25, 0.1, 'square'); tone(f / 2, 0.3, 0.05, 'triangle'); })),
  stroke: i => { tone(i ? 520 : 600, 0.08, 0.07, 'triangle', 240); noise(0.04, 0.05, 2600); },
  launch: p => { tone(300 + p * 6, 0.2, 0.09, 'triangle', 300); noise(0.08, 0.08, 1400); },
  pump: (i, size) => { tone((i ? 240 : 270) + size * 420, 0.07, 0.07, 'sine', 60); noise(0.05, 0.05, 700); },
  pop: () => { noise(0.3, 0.45, 900); tone(160, 0.3, 0.12, 'sawtooth', -90); },
  flipCard: same => { noise(0.03, 0.06, 3000); if (same) tone(1180, 0.08, 0.04, 'triangle'); },
  toss: () => { noise(0.08, 0.1, 1600); tone(500, 0.15, 0.06, 'sine', 400); },
  land: () => tone(240, 0.08, 0.08, 'triangle', -60),
  boom: () => { noise(0.45, 0.5, 400); tone(90, 0.5, 0.18, 'sawtooth', -50); },
};

// ---------------------------------------------------------------- state
let link = null; // playing a friend by link: { f (friend.js), me (my side), m (the match for net.js drive), acc, since, ... }
let screen = 'menu', paused = false, s = null, solo = null, bot = null, matchNo = 0, acc = 0, ready = [false, false], lastBeep = -1;
const boardKeys = keyBoard(cv, () => s ? tr(`key-${s.kind === 'memory' ? 'pads' : CONTROL[s.kind]}`) : tr('keys'));
const pointers = new Map(); // pointerId -> { side, x, y, at }: a finger belongs to the half it went down in, for as long as it is down
const pending = [[], []];   // taps waiting for the next tick
const releases = [[], []];  // completed gestures waiting for the next tick
const kb = { held: false, chargeAt: null, tap: 0, px: 0.5, py: 0.75, keys: new Set(), pads: [] }; // the keyboard is side 0's thumb
// Two players on one keyboard (tester idea, 2026-12-22): in a two-player match on this device the top side has keys of
// its own, read by position (e.code), so they sit in the same place on a Turkish keyboard: Q is its thumb, W A S D move
// its paddle as the screen shows it, and 7 8 9 0 are its four circles in reading order. The first such key press turns
// the top half's words to face the screen's reader (`desk2`), as a match by link does; a phone never sees any of this.
const kb2 = { held: false, chargeAt: null, tap: 0, px: 0.5, py: -0.75, keys: new Set(), pads: [] }; // px, py: board coordinates
const P2_MOVE = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }, P2_PADS = { Digit7: 3, Digit8: 2, Digit9: 1, Digit0: 0 }, P2_PAD_KEY = ['0', '9', '8', '7'];
let desk2 = false;
const twoHere = () => !link && !solo;                 // two players on this device
const upright = () => desk2 && twoHere();             // the top half's words face the reader of an upright screen
function secondKey(e) {
  const c = e.code;
  if (c !== 'KeyQ' && !(c in P2_MOVE) && !(c in P2_PADS)) return false;
  e.preventDefault();
  if (!desk2) { desk2 = true; $('end').classList.add('upright'); }
  if (e.repeat) return true;
  if ((c === 'KeyQ' || c === 'KeyW') && inPlay() && s.kind === 'swipe') {
    const [x0, y0] = mirror(1, 0.5, 0.76), [x, y] = mirror(1, 0.5, 0.34);
    releases[1].push({ x0, y0, x, y, seconds: 0.18 });
    return true;
  }
  if (c === 'KeyQ') { kb2.tap++; voice.tap(1); kb2.held = true; if (inPlay() && s.kind === 'launch') kb2.chargeAt = performance.now(); }
  else if (c in P2_PADS) { kb2.pads.push(P2_PADS[c]); voice.tap(1); }
  else kb2.keys.add(c);
  return true;
}
let fx = [], texts = [], shake = 0, flash = [0, 0], confetti = 0, seedNo = 0;
let banner = null; // { text, life }: a word across the middle (the decider, the final)
// Practice (2026-12-22, lab-mvzr): one duel kind over and over, with a slow partner or nobody on the other side. While it
// is set nothing is loaded, saved or sent: no ladder result, star, streak, match count or first-time hint.
let practice = null; // { kind, partner, duels, won }
// The endless run (2026-12-22, run.js): one duel after another against a bot that climbs, three hearts, a best to beat.
let run = null; // { r (run.js state), cur: { kind, rank, seed }, hit (the lost heart's pulse), done }
const show = screens(['menu', 'solo', 'run', 'practice', 'options', 'friend', 'gone', 'paused', 'end'], name => {
  cv.inert = name !== 'play';
  if (cv.inert) $('duelStatus').textContent = '';
  else describeDuel();
  $('pause').style.display = name === 'play' ? 'grid' : 'none';
  // By link the duel does not stop: the button is a menu, not a pause, and says so.
  $('pause').classList.toggle('link', !!link); $('pause').setAttribute('aria-label', link ? tr('linkPauseButton') : tr('pauseButton'));
});

// ---------------------------------------------------------------- lab recording
// Opened from the small games' home (?from=small), the menu and end cards get the way back, and a won match is reported there.
const rec = home(lab('duel', { lang, notice: 'b' }), { slug: 'duel', back: ['#menu .card', '#half0'], lang });
// Options (kit/settings.js): each has a recorded default, and snapshot() goes into every match's record.
const set = settings('duel', OPTIONS, { rec });
// Practice's own option, in its own new key (duel:set:partner): not in the Options card, not in a match's record.
const pset = settings('duel', { partner: { values: ['slow', 'none'], def: 'slow' } }, { rec });
// Two more options of their own (2026-12-22), each in a new key: Buzz (duel:set:buzz, a short vibration on results, where
// the phone has one) and the Announcer (duel:set:voice, an experiment: the phone's own voice calls the duels; off by default).
const fset = settings('duel', { buzz: { values: ['on', 'off'], def: 'on' }, voice: { values: ['off', 'on'], def: 'off' } }, { rec });
function buzz(pattern) { if (fset.get('buzz') !== 'on' || calm || !navigator.vibrate || navigator.userActivation?.hasBeenActive === false) return; /* a browser refuses a buzz before the first tap */ try { navigator.vibrate(pattern); } catch {} }
const hush = () => { try { window.speechSynthesis?.cancel(); } catch {} }; // stops the announcer mid-word: Announcer off, Sound off, pause, page hidden
const spoken = []; // what the announcer was asked to say, newest last (the test hook reads it)
function announce(words) {
  if (fset.get('voice') !== 'on' || !words) return;
  spoken.push(words); if (spoken.length > 20) spoken.shift();
  if (!save.sound || paused || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance !== 'function') return;
  try {
    const u = new SpeechSynthesisUtterance(words); u.lang = lang() === 'tr' ? 'tr-TR' : 'en-US'; u.rate = 1.15; u.pitch = 1.25; u.volume = 0.9;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch {}
}
mus = musicSwitch({ rec, buttons: ['music1', 'music2'], words: on => tr(on ? 'musicOn' : 'musicOff') });
// Every action names itself in one log as it plays its sound and motion (kit/fx.js), so a check can see each answered.
const { fx: feel, bump, log: feelLog } = feedback({ canSound: () => save.sound });
// Every button answers a press with a small click (the rematch and Sound buttons have sounds of their own).
document.addEventListener('click', e => { if (e.target.closest?.('button:not(.re):not(#sound1):not(#sound2)')) { snd.unlock(); feel('ui', () => tone(520, 0.05, 0.04, 'triangle', 140), null); } }, true);
rec.notice($('menu').firstElementChild);
rec.toggle($('paused').firstElementChild);

// ---------------------------------------------------------------- input: every pointer is owned by the half it went down in
function sideAt(y) { return y < cy ? 1 : 0; }
const local = i => link ? i === link.me : solo ? i === 0 : true; // a side played on this phone
const keySide = () => link ? link.me : 0;                        // the side the keyboard plays
const inPlay = () => screen === 'play' && !paused && s?.phase === 'play';
const gesturePlay = () => inPlay() && (s.kind === 'swipe' || s.kind === 'launch');
cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  snd.unlock();
  const [vx, vy] = view(e.clientX, e.clientY), side = sideAt(vy), [x, y] = toBoard(vx, vy);
  const at = performance.now();
  if (desk2 && e.pointerType === 'touch' && side === 1 && twoHere()) { desk2 = false; $('end').classList.remove('upright'); } // a second player across the glass again
  const gesture = gesturePlay() && local(side)
    && ![...pointers.values()].some(p => p.side === side && p.duel === s.d);
  pointers.set(e.pointerId, { side, x, y, x0: x, y0: y, at, duel: gesture ? s.d : null });
  try { cv.setPointerCapture(e.pointerId); } catch {} // synthetic ids in tests have no capture; never let that throw
  if (screen !== 'play' || paused) return;
  if (!local(side)) return; // the bot or the friend plays the top half
  if (hintFor(side)) for (const copy of help) copy.done();
  pending[side].push({ x, y, id: e.pointerId });
  ring(vx, vy, side);
  voice.tap(side);
});
const moved = e => { const p = pointers.get(e.pointerId); if (!p) return; [p.x, p.y] = toBoard(...view(e.clientX, e.clientY)); };
cv.addEventListener('pointermove', moved);
cv.addEventListener('pointerup', e => {
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if (!p?.duel || !gesturePlay() || p.duel !== s.d) return;
  const [x, y] = toBoard(...view(e.clientX, e.clientY));
  releases[p.side].push({ x0: p.x0, y0: p.y0, x, y, seconds: (performance.now() - p.at) / 1000 });
});
const forgetPointer = e => { pointers.delete(e.pointerId); };
// A contact the system cancels (a palm, an edge swipe) takes back its tap if no tick has used it yet (2026-11-29).
cv.addEventListener('pointercancel', e => { forgetPointer(e); for (const q of pending) { const n = q.findIndex(t => t.id === e.pointerId); if (n >= 0) q.splice(n, 1); } });
cv.addEventListener('lostpointercapture', forgetPointer);
cv.addEventListener('contextmenu', e => e.preventDefault());

// How long side i's thumb has held its gesture now (s): what a release now is scored on (pointerup, Space up).
function heldNow(i) {
  let held = 0;
  for (const p of pointers.values()) if (p.side === i && p.duel && p.duel === s.d) held = (performance.now() - p.at) / 1000;
  if (i === keySide() && kb.chargeAt !== null && held === 0) held = (performance.now() - kb.chargeAt) / 1000;
  if (i === 1 && twoHere() && kb2.chargeAt !== null && held === 0) held = (performance.now() - kb2.chargeAt) / 1000;
  return held;
}
// A keyboard's presses since the last tick, as taps on side i's half: its thumb, then its circles.
function keyTaps(b, i, list) {
  for (; b.tap > 0; b.tap--) { const [x, y] = mirror(i, 0.5, 0.5); list.push({ x, y }); }
  for (const pad of b.pads.splice(0)) { const [x, y] = mirror(i, PADS[pad].x, PADS[pad].y); list.push({ x, y, pad: true }); }
}
function inputFor(i) {
  const inp = blank();
  let latest = null;
  for (const p of pointers.values()) if (p.side === i) {
    inp.held = true;
    if (!latest || p.at > latest.at) latest = p;
  }
  inp.heldFor = heldNow(i);
  if (latest) { inp.px = latest.x; inp.py = latest.y; }
  // By link one tick carries at most PER_TICK taps and releases (net.js); the rest wait for the next tick.
  // By link the page also sends no more taps than the tap cap lets land (net.js sendTaps), so none of this phone's is dropped;
  // the keyboard's taps join the same queue first.
  if (link) keyTaps(kb, i, pending[i]);
  inp.taps = link ? tapsFor(link.m, pending[i], s.phase) : pending[i].splice(0);
  inp.releases = link ? releases[i].splice(0, PER_TICK.releases) : releases[i].splice(0);
  if (i === keySide()) { // the keyboard, in this side's own frame
    if (kb.held) inp.held = true;
    if (!link) keyTaps(kb, i, inp.taps);
    if (kb.keys.size && !latest) [inp.px, inp.py] = mirror(i, kb.px, kb.py);
  }
  if (i === 1 && twoHere()) { // the second player's keys
    if (kb2.held) inp.held = true;
    keyTaps(kb2, 1, inp.taps);
    if (kb2.keys.size && !latest) { inp.px = kb2.px; inp.py = kb2.py; }
  }
  if (tapHolds(s.kind, inp.taps)) inp.held = true;
  if (link) inp.held = heldFrom(inp.held, s.phase);
  return inp;
}

addEventListener('keydown', e => {
  if (onControl(e)) return; // P typed into the room-code field is a letter, not pause
  if (isPauseKey(e)) {
    if (!e.repeat && screen === 'play') { paused ? resume() : pause(); }
    e.preventDefault();
    return;
  }
  if (screen === 'end' && twoHere() && e.code === 'KeyQ' && !e.repeat) { desk2 = true; $('end').classList.add('upright'); rematch(1); return; }
  if (screen !== 'play' || paused) return;
  if (twoHere() && !e.ctrlKey && !e.metaKey && !e.altKey && secondKey(e)) return;
  if ((e.key === ' ' || e.key === 'ArrowUp') && inPlay() && s.kind === 'swipe') {
    e.preventDefault();
    if (!e.repeat) {
      const i = keySide(), [x0, y0] = mirror(i, 0.5, 0.76), [x, y] = mirror(i, 0.5, 0.34);
      releases[i].push({ x0, y0, x, y, seconds: 0.18 });
    }
    return;
  }
  if (e.key === ' ') {
    e.preventDefault();
    if (!e.repeat) {
      kb.tap++; voice.tap(keySide());
      if (inPlay() && s.kind === 'launch') kb.chargeAt = performance.now();
    }
    kb.held = true;
  }
  if (/^[1-4]$/.test(e.key) && !e.repeat) { kb.pads.push(Number(e.key) - 1); voice.tap(keySide()); }
  if (e.key.startsWith('Arrow')) {
    kb.keys.add(e.key); e.preventDefault();
  }
});
addEventListener('keyup', e => {
  if (e.key === ' ') {
    if (kb.chargeAt !== null && inPlay() && s.kind === 'launch') releases[keySide()].push({ seconds: (performance.now() - kb.chargeAt) / 1000 });
    kb.held = false; kb.chargeAt = null;
  }
  kb.keys.delete(e.key);
  if (e.code === 'KeyQ') {
    if (kb2.chargeAt !== null && twoHere() && inPlay() && s.kind === 'launch') releases[1].push({ seconds: (performance.now() - kb2.chargeAt) / 1000 });
    kb2.held = false; kb2.chargeAt = null;
  }
  kb2.keys.delete(e.code);
});
function moveKeys() {
  const v = 1.6 * DT;
  if (kb.keys.has('ArrowLeft')) kb.px -= v; if (kb.keys.has('ArrowRight')) kb.px += v;
  if (kb.keys.has('ArrowUp')) kb.py -= v; if (kb.keys.has('ArrowDown')) kb.py += v;
  kb.px = Math.max(0.1, Math.min(0.9, kb.px)); kb.py = Math.max(0.06, Math.min(0.9, kb.py));
  for (const c of kb2.keys) { const m = P2_MOVE[c]; if (m) { kb2.px += m[0] * v; kb2.py += m[1] * v; } }
  kb2.px = Math.max(0.1, Math.min(0.9, kb2.px)); kb2.py = Math.max(-0.9, Math.min(-0.06, kb2.py));
}

// A duel ended: everything either keyboard had begun for it is dropped here and nowhere else, with any flick or
// release no tick has used (a charge still held from the last launch took a shot of the next one: review, 2026-12-22).
// A key still down stays down.
function duelInputDone() { for (const b of [kb, kb2]) { b.chargeAt = null; b.tap = 0; b.pads.length = 0; } for (const list of releases) list.length = 0; }
// A new match or practice starts with the keyboard's paddle at its home: it used to stay where the last match left it,
// so the first arrow press of the next hockey duel could move it the wrong way (review, 2026-12-22).
function homeKeys() { kb.px = 0.5; kb.py = 0.75; kb2.px = 0.5; kb2.py = -0.75; }
function clearInput() {
  pointers.clear();
  for (const list of [...pending, ...releases, kb.pads]) list.length = 0;
  kb.held = false; kb.chargeAt = null; kb.tap = 0; kb.keys.clear();
  kb2.held = false; kb2.chargeAt = null; kb2.tap = 0; kb2.keys.clear(); kb2.pads.length = 0;
}
addEventListener('resize', layout);
layout();

// ---------------------------------------------------------------- matches
// mode: 'r<rank>' plays that ladder rank against the bot; null is two players on one phone.
let match = { rank: null, win: WIN, deck: [] };
function start(mode) {
  closeLink(); run = null;
  desk2 = false; $('end').classList.remove('upright'); // a new match faces the top player again until the second keyboard is used
  const rank = rankOf(mode);
  solo = rank === null ? null : mode; matchNo++;
  const seedValue = query.has('seed') ? (Number(query.get('seed')) >>> 0) + seedNo++ : (crypto.getRandomValues(new Uint32Array(1))[0] || 1);
  const deck = deckFor(set.get('rotation'), rank, save.ladder.top), win = ONLY ? WIN : winFor(rank, set.get('series'));
  match = { rank, win, deck };
  s = createMatch({ seed: seedValue, only: ONLY, first: save.matches === 0 && deck.includes('tug') ? 'tug' : null, second: rank === 0 || save.matches === 0 ? 'pump' : null, intro: FAST ? 1 : undefined, kinds: deck, win });
  bot = solo ? makeBot(rankSkill(rank, set.get('bot')), seedValue ^ 0x5bd1e995) : null;
  clearInput(); homeKeys();
  ready = [false, false]; fx = []; texts = []; confetti = 0; acc = 0; paused = false; lastBeep = -1; banner = null;
  screen = 'play'; show('play');
  snd.unlock(); snd.release();
  rec.start({ ...set.snapshot(), ...fset.snapshot(), ...mus.snapshot(), solo: !!solo, strength: solo, rank, win, deck: deck.length, only: ONLY, first: s.first, second: s.second });
}
const matchScore = i => practice ? tr('practice') : run ? tr('runCount', { n: run.r.wins }) : tr(solo ? 'botScore' : 'friendScore', { you: s.score[i], them: s.score[1 - i] });

// ---------------------------------------------------------------- practice: one duel, as often as the player likes
// The rules are the match's own (sim.js, untouched): a duel still ends at its own time limit, and then it starts again.
// The partner is the gentlest bot slowed further, or nobody ('none': the other side never moves).
const SLOW = (b => ({ ...b, react: b.react * 1.6, rate: b.rate * 0.6, speed: b.speed * 0.7 }))(rankSkill(0, 'gentle'));
// Seed launch ends when both sides have shot: once the player has, nobody's five shots go at once for no points, so
// the round does not sit until the time limit.
const nobody = { act: st => { const inp = blank(); if (st.kind === 'launch' && st.phase === 'play' && st.d.shots[0] >= LAUNCH.shots) inp.releases.push({ seconds: LAUNCH.minHold }); return inp; } };
let practiceNo = 0; // practice counts its own seeds: with ?seed= it takes none of the numbers the ladder and friend matches use
function practiceMatch() { // a fresh run of the same duel; the page never lets a practice match end
  // 1 + (n mod 2^32 - 1): never 0, and two practice duels in a row never share a seed (`|| 1` did both when the
  // address's seed was 2654435769, where the XOR gives 0: review, 2026-12-22).
  const seedValue = query.has('seed') ? 1 + ((((Number(query.get('seed')) >>> 0) ^ 0x9e3779b9) >>> 0) + practiceNo++) % 0xffffffff : (crypto.getRandomValues(new Uint32Array(1))[0] || 1);
  match = { rank: null, win: 4, deck: [practice.kind] };
  s = createMatch({ seed: seedValue, only: practice.kind, intro: FAST ? 1 : undefined, win: 4 });
  bot = practice.partner === 'slow' ? makeBot(SLOW, seedValue ^ 0x5bd1e995) : nobody;
}
function startPractice(kind) {
  if (!KINDS.includes(kind)) return;
  closeLink(); run = null;
  solo = 'practice'; matchNo++;
  practice = { kind, partner: pset.get('partner'), duels: 0, won: 0 };
  practiceMatch();
  clearInput(); homeKeys();
  ready = [false, false]; fx = []; texts = []; confetti = 0; acc = 0; paused = false; lastBeep = -1; banner = null;
  screen = 'play'; show('play');
  snd.unlock(); snd.release();
  rec.start({ ...set.snapshot(), ...pset.snapshot(), ...mus.snapshot(), solo: false, practice: kind, rank: null, only: kind });
}
function endPractice() { // 'left' is an outcome the small games' home does not count (kit/home.js)
  if (!practice) return;
  rec.end('left', { practice: practice.kind, partner: practice.partner, duels: practice.duels, won: practice.won, solo: false });
  practice = null; solo = null; s = null;
}
function toPractice() {
  endPractice(); closeLink();
  s = null; paused = false; snd.release(); pointers.clear(); menu();
  screen = 'practice'; show('practice');
  requestAnimationFrame(() => { moreKinds(); document.querySelector('#kinds button')?.focus({ preventScroll: true }); });
}
// ---------------------------------------------------------------- the endless run (rules and record: run.js)
// Its record lives in its own key and nothing else is written. The Bot and Duels options do not
// reach a run (always Fair, every open duel), so no run is an eased one.
const RUN_KEY = 'duel-run';
const runRecord = () => readRecord(readJson(RUN_KEY, null), utcDay());
let runNo = 0;
function runMatch() { // the run's next duel, as a match of its own: the page swaps it in when the result card is done
  const d = nextDuel(run.r); run.cur = d;
  s = createMatch({ seed: d.seed, only: d.kind, intro: FAST ? 1 : undefined, win: 4 });
  bot = makeBot(rankSkill(d.rank, 'fair'), d.seed ^ 0x5bd1e995);
  match = { rank: null, win: 4, deck: run.r.kinds };
}
function startRun() {
  closeLink(); load();
  solo = 'run'; matchNo++;
  const seedValue = query.has('seed') ? 1 + ((((Number(query.get('seed')) >>> 0) ^ 0x85ebca6b) >>> 0) + runNo++) % 0xffffffff : (crypto.getRandomValues(new Uint32Array(1))[0] || 1);
  run = { r: newRun(seedValue, runKinds(save.ladder.top)), cur: null, hit: 0, done: false };
  runMatch();
  clearInput(); homeKeys();
  ready = [false, false]; fx = []; texts = []; confetti = 0; acc = 0; paused = false; lastBeep = -1; banner = null;
  screen = 'play'; show('play');
  snd.unlock(); snd.release();
  rec.start({ ...set.snapshot(), ...fset.snapshot(), ...mus.snapshot(), solo: true, run: true, rank: null, deck: run.r.kinds.length });
}
// Finished runs whose record is not yet in storage: { wins, day }. A finish writes ONLY duel-run (never the ladder's keys:
// another tab's newer ladder would be written over, review 2026-12-22). Each write reads the key again just before,
// merges into what is there (runs + 1, the larger best, the larger best of the run's day), and is read back; a write
// that did not hold stays here and is tried again at the next finish or when the page is hidden.
const owed = [];
function saveRuns() {
  let last = null;
  while (owed.length) {
    const { wins, day } = owed[0], { record, news } = recordRun(runRecord(), wins, day);
    writeJson(RUN_KEY, record);
    if (JSON.stringify(readJson(RUN_KEY, null)) !== JSON.stringify(record)) return { record: recordToday(runRecord(), utcDay()), news: { best: false, medal: 0, streak: false }, saved: false }; // as the run card shows it: an earlier day's best is not today's
    owed.shift(); last = { record, news, saved: true };
  }
  return last;
}
function finishRun() { // a run that ended, or was left with duels played: it counts as it stands
  run.done = true;
  const wins = run.r.wins;
  owed.push({ wins, day: run.day ?? utcDay() }); // run.day: the UTC day on which the last heart went (taken in that tick)
  const out = saveRuns();
  rec.end('played', { run: true, wins, duels: run.r.duels, best: out.record.best, streak: out.record.streak, saved: out.saved, solo: true });
  return { ...out, wins };
}
function endRun() {
  const { record, news, wins } = finishRun(); // news names a best, a medal or a streak only when the write was read back
  $('endT0').textContent = tr(news.best ? 'runNewBest' : 'runOver');
  $('score0').textContent = tr('runWins', { n: wins });
  $('endL0').textContent = `· ${tr('runLine', { best: record.best, today: record.dayBest })}`;
  const medal = news.medal ? tr(['medal-1', 'medal-2', 'medal-3'][news.medal - 1]) : '';
  $('endN0').textContent = medal || (news.streak ? tr('runDays', { n: record.streak }) : ''); $('endN0').hidden = !$('endN0').textContent;
  $('re0').classList.remove('ready'); $('re0').textContent = tr('runAgain');
  $('half1').classList.add('ghost'); $('half0').classList.add('c0'); $('half0').classList.remove('c1');
  nextUp = null; ready = [false, true];
  screen = 'end'; show('end'); soloEnd();
  announce($('endT0').textContent);
  if (news.best || news.medal) { confetti = calm ? 40 : 160; burst(0); buzz([40, 40, 40, 40, 120]); feel('runBest', () => voice.win(), () => bump('#re0')); }
  else feel('runOver', () => voice.over(), () => bump('#re0'));
}
function drawRunCard() {
  const r = recordToday(runRecord(), utcDay());
  $('runBest').textContent = r.runs ? tr('runBestLine', { n: r.best }) : tr('runNoBest'); // a finished run without a win is still a run
  RUN.medals.forEach((need, n) => { const el = $(`medal${n + 1}`); const on = medalFor(r.best) > n; el.textContent = need; el.classList.toggle('on', on); el.setAttribute('aria-label', `${tr(['runMedal-1', 'runMedal-2', 'runMedal-3'][n], { n: need })}, ${tr(on ? 'medalOn' : 'medalOff')}`); });
  $('runToday').textContent = [r.played ? tr('runTodayLine', { n: r.dayBest }) : tr('runNotToday'), r.streak >= 2 ? tr('runDays', { n: r.streak }) : ''].filter(Boolean).join(' · ');
}
function toRun() { drawRunCard(); screen = 'run'; show('run'); }
// The card's "today" follows the UTC day: a card left open over midnight is drawn again when the page is looked at.
document.addEventListener('visibilitychange', () => { if (screen === 'run') drawRunCard(); });
function endMatch() {
  const w = s.winner;
  if (link) return endLinkMatch(w);
  load();
  save.matches++;
  const line = ['', ''], news = ['', ''];
  let next = null;
  if (solo) {
    const r = match.rank, rr = rankRec(r);
    if (w === 0) {
      rr.won++; rr.run++; rr.best = Math.max(rr.best, rr.run);
      if (r === FINAL) save.ladder.crowns++;
      if (r === save.ladder.top) {
        const before = unlockedAt(save.ladder.top);
        save.ladder.top = r + 1;
        const fresh = unlockedAt(save.ladder.top).filter(k => !before.includes(k));
        news[0] = r === FINAL ? tr('champion') : fresh.length ? tr('newDuel', { duel: tr(`n-${fresh[0]}`) }) : tr('rankUp', { rank: rankName(r + 1, tr) });
        if (r !== FINAL && fresh.length) line[0] = tr('rankUp', { rank: rankName(r + 1, tr) });
      }
      next = r + 1;
    } else rr.run = 0;
    const st = '★'.repeat(starsOf(r)) + '☆'.repeat(3 - starsOf(r));
    if (!line[0]) line[0] = w === 0 ? (rr.run >= 2 ? `${tr('inARow', { n: rr.run })} ${st}` : `${tr('beatRank', { rank: rankName(r, tr) })} ${st}`) : st;
  } else {
    const f = save.friend;
    if (w < 0) { f.side = -1; f.run = 0; }
    else { if (f.side === w) f.run++; else { f.side = w; f.run = 1; } f.best = Math.max(f.best, f.run); }
    if (w >= 0) line[w] = f.run >= 2 ? tr('inARow', { n: f.run }) : f.best >= 2 ? tr('bestRun', { n: f.best }) : '';
  }
  store();
  rec.end(solo ? (w === 0 ? 'won' : 'lost') : 'played', { score: s.score.slice(), winner: w, solo: !!solo, strength: solo, rank: match.rank, top: save.ladder.top, duels: s.duels.length, run: solo ? rankRec(match.rank).run : save.friend.run });
  nextUp = next;
  for (const i of [0, 1]) {
    $(`endT${i}`).textContent = w < 0 ? tr('drawEnd') : w === i ? (solo && i === 1 ? tr('botWins') : tr('youWin')) : lossTitle(w);
    $(`score${i}`).textContent = matchScore(i);
    $(`endL${i}`).textContent = line[i];
    $(`re${i}`).classList.remove('ready');
    $(`re${i}`).textContent = i === 0 && next !== null ? tr('nextMatch', { rank: rankName(next, tr) }) : tr('rematch');
  }
  $('endN0').textContent = news[0]; $('endN0').hidden = !news[0];
  $('half1').classList.toggle('ghost', !!solo);
  $('half0').classList.add('c0'); $('half0').classList.remove('c1');
  ready = [false, !!solo]; // the bot is always ready
  screen = 'end'; show('end');
  confetti = calm ? 40 : 160; burst(w);
  feel('win', () => voice.win(), () => bump('#re0'));
  announce(solo ? $('endT0').textContent : tr('goodGame'));
  if (solo) soloEnd();
  // Beating The Final gets a second burst and a fanfare of its own.
  if (solo && match.rank === FINAL && w === 0) { buzz([40, 40, 40, 40, 120]); setTimeout(() => { if (screen === 'end') { burst(0); feel('champion', () => voice.decider(), null); } }, 700); }
}
let nextUp = null; // after a ladder win: the rank the one-tap button plays next
// One player at this device: Enter takes the bottom button. Two players, or a friend by link, each answer for themselves.
const endKeys = resultCard('end', () => screen === 'end' && solo && !link ? $('re0') : null, { title: ['endT0'], text: ['score0', 'endL0', 'endN0'] }); // kit/keys.js
function soloEnd() {
  kb.held = false; kb.chargeAt = null; // the card may keep the key's release to itself, and a held Space would play on in the next duel
  endKeys.shown();
}
function rematch(i) {
  if (screen !== 'end') return;
  if (link) { // my vote goes to the friend; the host starts the next match when both have voted
    if (i === 0 && linkLost()) return toBot(); // the button says so (endLinkMatch)
    if (i !== 0 || !['match', 'meeting'].includes(link.f.state)) return;
    link.f.again(); $('re0').classList.add('ready'); $('re0').textContent = tr('ready'); voice.ready();
    return;
  }
  ready[i] = true; $(`re${i}`).classList.add('ready'); $(`re${i}`).textContent = tr('ready');
  voice.ready();
  if (ready[0] && ready[1]) setTimeout(() => { if (screen !== 'end') return; if (run) startRun(); else { const desk = desk2; start(solo && nextUp !== null ? `r${nextUp}` : solo); if (desk && twoHere()) { desk2 = true; $('end').classList.add('upright'); } } }, 250); // a rematch is the same two people: the screen stays as they had it
}
function toMenu() {
  if (practice) endPractice();
  else if (run) { if (!run.done) { if (run.r.duels) finishRun(); else rec.end('left', { run: true, solo: true, duels: 0 }); } run = null; solo = null; }
  else if (s && !s.over) rec.end('left', { score: s.score.slice(), solo: !!solo, strength: solo, duels: s.duels.length, ...(link ? { link: true } : {}) });
  closeLink();
  s = null; screen = 'menu'; paused = false; snd.release(); pointers.clear(); menu(); show('menu');
}
function pause() {
  if (screen !== 'play' || paused) return;
  // By link the duel cannot stop for one phone: the card opens, this thumb lets go, and the match goes on.
  $('linkPauseLine').hidden = !link;
  $('practiceLine').hidden = $('otherDuel').hidden = !practice;
  $('pausedTitle').textContent = link ? tr('linkPauseTitle') : tr('paused');
  paused = true; clearInput(); show('paused'); snd.hold(); hush();
}
function resume() { if (!paused) return; paused = false; screen = 'play'; show('play'); snd.release(); }
onLeave(pause);
// A run that is closed with duels played counts as it stands (the page goes to its menu, so a page brought back does not count it twice).
addEventListener('pagehide', () => { hush(); if (run && !run.done && run.r.duels) toMenu(); else if (owed.length) saveRuns(); fileLink(); });

// ---------------------------------------------------------------- playing a friend by link (friend.js, net.js, kit lockstep)
// Each phone runs the same seeded match; a tick is stepped once both thumbs' inputs for it are here. Portable maths
// (kit/samemath.js) while linked, so an iPhone and an Android compute the same duel; the plain Math otherwise, as before.
const WAIT_SHOW = 300, WAIT_HIDE = 500, WAIT_OFFER = 10000, GUEST_OFFER = 15000, AGREE_WAIT = 2500;
function openFriend(code, role) {
  closeLink(); s = null; solo = null;
  const seedFor = query.has('seed') ? () => (Number(query.get('seed')) >>> 0) + seedNo++ : undefined;
  link = { me: role === 'host' ? 0 : 1, m: null, acc: 0, since: performance.now(), stalledAt: null, clearAt: 0, wait: false, stalls: 0, matches: 0, overAt: null, filed: false };
  link.f = friendLink({ role, onGo: startLink, onAgain: friendReady, onLeft: () => linkGone('friendLeft'), onState: friendState,
    only: ONLY, intro: FAST ? 1 : 0, ...(seedFor ? { newSeed: seedFor } : {}) });
  $('fHost').hidden = role !== 'host'; $('fCode').textContent = code; $('fNote').textContent = '';
  $('fJoin').value = role === 'host' ? '' : code; $('fFallback').hidden = true;
  screen = 'friend'; show('friend');
  link.f.open(code);
  friendState(link.f.state);
}
let inviteNotice = false;
let linkCode = '', linkRole = 'guest';
function showNotice() { if (!inviteNotice) { inviteNotice = true; rec.notice($('fJoinForm')); rec.toggle($('fJoinForm')); } }
function invitedTo(code) {
  closeLink(); s = null; solo = null;
  $('fHost').hidden = true; $('fCode').textContent = ''; $('fNote').textContent = ''; $('fStatus').textContent = '';
  $('fJoin').value = code; $('fFallback').hidden = true;
  screen = 'friend'; show('friend');
  showNotice();
  $('fJoinGo').focus({ preventScroll: true });
}
function closeLink() {
  if (link) { fileLink(); link.f.leave(); link = null; }
  practice = null;
  flip = false; useMath(Math); $('wait').hidden = true;
}
const STATUS = { off: 'connecting', connecting: 'connecting', alone: 'waitingFriend', meeting: 'friendHere', match: 'friendHere', lost: 'connecting',
  failed: 'unreachable', full: 'full', closed: 'elsewhere', version: 'version', left: 'friendLeft' };
const STUCK = ['failed', 'full', 'closed', 'version'];
function friendState(state) {
  if (!link) return;
  if (link.m && STUCK.includes(state)) return linkGone('unreachable');
  if (state === 'meeting' || state === 'match') link.met = true;
  // No friend was ever here: the room itself could not be opened, and one more line says what this page can tell about why.
  const noRoom = state === 'failed' && !link.met, at = link;
  $('fStatus').textContent = tr(noRoom ? 'noRoom' : STATUS[state] ?? 'connecting');
  if (noRoom) roomTrouble(document.documentElement.lang).then(line => { if (link === at && link.f.state === 'failed') $('fStatus').textContent = `${tr('noRoom')} ${line}`; });
  if (STUCK.includes(state)) $('fFallback').hidden = false;
}
function startLink(go, ls) {
  if (!link) return;
  fileLink(); link.overAt = null; link.filed = false;
  useMath(sameMath); flip = link.me === 1; matchNo++; link.matches++;
  s = createMatch({ seed: go.seed, only: FRIEND_KINDS.includes(go.only) ? go.only : null, first: go.first, intro: go.intro || undefined, kinds: FRIEND_KINDS });
  solo = null; bot = null;
  link.m = { ls, s, me: link.me, onTick };
  link.acc = 0; link.stalledAt = null; link.wait = false; link.startAt = performance.now() + (go.hold || 0); // host: when the go reaches the guest
  clearInput(); homeKeys();
  ready = [false, false]; fx = []; texts = []; confetti = 0; acc = 0; paused = false; lastBeep = -1;
  $('wait').hidden = true;
  screen = 'play'; show('play');
  snd.unlock(); snd.release();
  rec.start({ ...mus.snapshot(), look: set.get('look'), solo: false, link: true, only: go.only, first: s.first }); // the one option of its own a match by link has
}
function onTick() { // after each stepped tick, on both phones alike
  for (const e of s.events) handle(e);
  s.events.length = 0;
  if (s.phase === 'intro') { const n = Math.ceil(s.timer); if (n !== lastBeep && n >= 1 && n <= 3) { lastBeep = n; voice.beep(n); } }
  else lastBeep = -1;
  if (s.over) link.m.ls.check(link.m.ls.tick, stateHash(s)); // the last word: both phones compare the finished match
}
// "So close" only when one more duel would have changed it (2026-12-15: it stood over 0-3).
function lossTitle(w) { return tr(s.score[w] - s.score[1 - w] <= 1 ? 'soClose' : 'goodGame'); }
// A finished match by link is counted (the match count, the lab record) once, when the friend's phone has reported the
// same last tick, or when it can no longer do so: the friend is out of the room after AGREE_WAIT, or this player moves
// on. Never after a mismatch.
function fileLink() {
  if (!link?.m || !s?.over || link.filed || link.m.ls.mismatch !== null) return;
  link.filed = true;
  load(); save.matches++; store();
  rec.end('played', { score: s.score.slice(), winner: s.winner, solo: false, link: true, duels: s.duels.length });
}
const linkLost = () => link.f.state === 'left' || STUCK.includes(link.f.state);
// The friend left or the room went. A match that was already decided is shown and counted; the friend's last inputs came
// before the goodbye (friend.js flush), so its closing ticks can still be stepped here.
function linkGone(key) {
  if (link?.m && s?.phase === 'result') drive(link.m, 1, blank);
  if (link?.m && link.m.ls.mismatch !== null && !link.filed) return endLink('outOfStep');
  if (link?.m && s?.over && screen === 'play') { fileLink(); endMatch(); } else endLink(key);
}
function endLinkMatch(w) { // my half of the end card only; the friend sees theirs on their own phone
  paused = false;
  const me = link.me, lost = linkLost();
  $('endT0').textContent = w < 0 ? tr('drawEnd') : w === me ? tr('youWin') : lossTitle(w);
  $('score0').textContent = matchScore(me);
  $('endL0').textContent = !lost && link.f.peerReady ? tr('friendReady') : '';
  $('endN0').textContent = lost ? tr(link.f.state === 'left' ? 'friendLeft' : 'unreachable') : ''; $('endN0').hidden = !lost; nextUp = null;
  $('re0').classList.remove('ready'); $('re0').textContent = tr(lost ? 'playBot' : 'rematch');
  $('half1').classList.add('ghost');
  $('half0').classList.toggle('c0', me === 0); $('half0').classList.toggle('c1', me === 1); // my half in my colour
  ready = [false, false]; $('wait').hidden = true;
  screen = 'end'; show('end');
  confetti = calm ? 40 : 160; burst(w);
  voice.win(); announce($('endT0').textContent);
}
function friendReady() { if (screen === 'end' && link) $('endL0').textContent = tr('friendReady'); }
function endLink(key) { // the link is over: the friend left, could not be reached, or the phones disagreed
  if (!link) return;
  fileLink();
  if (s && !link.filed) rec.end('left', { score: s.score.slice(), solo: false, link: true, duels: s.duels.length, why: key });
  closeLink(); s = null; paused = false; snd.release();
  $('goneLine').textContent = tr(key);
  screen = 'gone'; show('gone');
}
function linkFrame(now, dt) {
  const L = link;
  L.f.pump(now);
  if (link !== L) return;
  if (L.m && s && !s.over && screen === 'play' && now >= L.startAt) {
    const r = drive(L.m, Math.min(0.1, L.acc + dt), () => { moveKeys(); return inputFor(L.me); });
    if (link !== L) return;
    L.acc = r.acc;
    const waited = L.m.ls.waited(now, r.stalled);
    if (r.stalled) { if (L.stalledAt === null) { L.stalledAt = now; L.stalls++; } L.clearAt = now; }
    else L.stalledAt = null;
    if (r.stalled && waited >= WAIT_SHOW) L.wait = true;
    else if (!r.stalled && now - L.clearAt >= WAIT_HIDE) L.wait = false;
    $('wait').hidden = !L.wait || paused;
    if (L.wait) {
      $('waitLine').textContent = tr(L.f.state === 'lost' ? 'slow' : 'waitBanner');
      $('waitButtons').hidden = waited < WAIT_OFFER;
    }
  }
  if (!L.filed && L.m?.ls.mismatch !== null && L.m?.ls.mismatch !== undefined) return endLink('outOfStep');
  if (L.m && s?.over) {
    // After the wait, a friend who is out of the room (this phone's own line is up) has no last state to compare.
    const left = L.f.state === 'match' && !L.f.peer && L.overAt !== null && now - L.overAt >= AGREE_WAIT;
    if (!L.filed && (left || L.f.agreed(L.m.ls.tick, stateHash(s)))) fileLink();
    if (screen === 'play') { // the end card waits for the friend's last tick, but not for long
      L.overAt ??= now;
      if (L.filed || now - L.overAt >= AGREE_WAIT) endMatch();
      else if (now - L.overAt >= WAIT_SHOW) { $('wait').hidden = paused; $('waitLine').textContent = tr('waitBanner'); $('waitButtons').hidden = true; }
    }
  }
  // A guest whose host has not turned up: keep waiting, and offer the bot.
  if (!L.m && screen === 'friend' && L.f.role === 'guest' && now - L.since >= GUEST_OFFER) $('fFallback').hidden = false;
}
function toBot() {
  if (link && s && !s.over) rec.end('left', { score: s.score.slice(), solo: false, link: true, duels: s.duels.length, why: 'toBot' }); // a stalled link's run ends here, not at the next match
  closeLink(); s = null; paused = false; menu(); screen = 'solo'; show('solo'); }
$('toFriend').addEventListener('click', () => { snd.unlock(); openFriend(newCode(), 'host'); });
$('fShare').addEventListener('click', async () => {
  if (!link) return;
  const code = link.f.code, how = await share(code, tr('shareText'));
  $('fNote').textContent = how === 'copied' ? `${tr('linkCopied')}: ${linkFor(code)}` : how === 'shown' ? `${tr('linkShown')} ${linkFor(code)}` : '';
});
$('fJoinForm').addEventListener('submit', e => {
  e.preventDefault();
  const code = cleanCode($('fJoin').value);
  if (code) { $('fJoin').blur(); openFriend(code, code === linkCode ? linkRole : 'guest'); }
});
$('fJoin').addEventListener('input', () => { const v = $('fJoin').value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); if (v !== $('fJoin').value) $('fJoin').value = v; });
$('fRetry').addEventListener('click', () => { if (link) openFriend(link.f.code, link.f.role); });
for (const id of ['fBot', 'goneBot', 'waitBot']) $(id).addEventListener('click', toBot);
$('fBack').addEventListener('click', () => { closeLink(); menu(); screen = 'menu'; show('menu'); });
$('goneMenu').addEventListener('click', toMenu);
$('waitMenu').addEventListener('click', toMenu);

// ---------------------------------------------------------------- cards
function menu() {
  for (const n of [1, 2]) $(`sound${n}`).textContent = tr(save.sound ? 'soundOn' : 'soundOff');
  mus?.draw();
  const f = save.friend;
  // The first screen shows one short line: the streak once there is one; before that the keyboard line on a
  // computer, the tagline on a phone.
  $('deskLine').hidden = !!(f.best >= 2);
  const streak = f.best >= 2 ? tr('bestRunLong', { n: f.best }) : '';
  $('streakLine').textContent = streak;
  $('streakLine').hidden = !streak;
  $('tagline').hidden = !!streak;
  // The ladder: every named rank, then the crowns reached so far and the next one.
  const list = $('ranks'); list.textContent = '';
  const last = Math.max(FINAL, save.ladder.top);
  for (let r = 0; r <= last; r++) {
    const b = document.createElement('button'); b.dataset.rank = r; b.disabled = !open(r);
    if (r === save.ladder.top) { b.classList.add('next'); b.dataset.main = ''; } // data-main: Enter with ?keys=1 (kit/keys.js)
    const name = document.createElement('span'); name.textContent = rankName(r, tr);
    const small = document.createElement('small'); small.textContent = tr('bestOf', { n: 2 * winFor(r, set.get('series')) - 1 }); name.append(small);
    const st = document.createElement('span'); st.className = 'stars';
    if (open(r)) { const n = starsOf(r); st.textContent = '★'.repeat(n); const off = document.createElement('span'); off.className = 'off'; off.textContent = '★'.repeat(3 - n); st.append(off); }
    else st.textContent = '🔒';
    b.append(name, st);
    b.addEventListener('click', () => { if (open(r)) start(`r${r}`); });
    list.append(b);
  }
  const nextKey = Object.keys(UNLOCKS).map(Number).find(r => r > save.ladder.top);
  $('unlockLine').textContent = nextKey === undefined ? tr('allOpen') : tr('nextOpens', { rank: rankName(nextKey - 1, tr), duel: tr(`n-${UNLOCKS[nextKey]}`) });
  // Practice: every duel open on the ladder, with what it wants in a line.
  const kinds = $('kinds'); kinds.textContent = '';
  unlockedAt(save.ladder.top).forEach((kind, n) => {
    const b = document.createElement('button'); b.dataset.kind = kind;
    if (!n) b.dataset.main = '';
    const name = document.createElement('span'); name.textContent = tr(`n-${kind}`);
    const small = document.createElement('small'); small.textContent = goalOf(kind); name.append(small);
    b.append(name);
    b.addEventListener('click', () => startPractice(kind));
    kinds.append(b);
  });
  $('practiceLock').textContent = nextKey === undefined ? '' : $('unlockLine').textContent;
  $('practiceLock').hidden = nextKey === undefined;
  drawOptions?.(); drawPauseOptions?.(); drawPractice?.(); drawFeel?.();
}
// A list taller than its box scrolls: an arrow at its foot while there is more below (index.html .levels.more).
function moreBelow(el) {
  const see = () => el.classList.toggle('more', el.scrollHeight - el.scrollTop - el.clientHeight > 6);
  el.addEventListener('scroll', see, { passive: true }); addEventListener('resize', see);
  return see;
}
const moreRanks = moreBelow($('ranks')), moreKinds = moreBelow($('kinds'));
const optionWords = { label: id => tr({ bot: 'optBot', series: 'optSeries', rotation: 'optRotation', look: 'optLook' }[id]), name: (id, v) => tr(`v-${v}`), what: id => tr(`w-${id}`) };
let drawOptions = null, drawPauseOptions = null, drawPractice = null;
drawPractice = pset.panel($('practiceSet'), { label: () => tr('optPartner'), name: (id, v) => tr(`v-${v}`), what: () => tr('w-partner') });
drawOptions = set.panel($('optionRows'), { ...optionWords, onChange: () => menu() });
const drawFeel = fset.panel($('optionRows2'), { label: id => tr(id === 'buzz' ? 'optBuzz' : 'optVoice'), name: (id, v) => tr(v === 'on' ? 'v-on' : 'v-off'), what: id => id === 'voice' ? tr('w-voice') : '',
  onChange: id => { if (id === 'voice') { if (fset.get('voice') === 'on') { snd.unlock(); announce(tr('voiceHello')); } else hush(); } if (id === 'buzz') buzz(30); } });
drawPauseOptions = set.panel($('pauseOptions'), { ...optionWords, only: ['look'] });
$('play').addEventListener('click', () => start(null));
$('toSolo').addEventListener('click', () => { menu(); screen = 'solo'; show('solo'); requestAnimationFrame(() => { document.querySelector('#ranks .next')?.scrollIntoView({ block: 'nearest' }); moreRanks(); }); });
$('toPractice').addEventListener('click', toPractice);
$('toRun').addEventListener('click', toRun);
$('runGo').addEventListener('click', startRun);
$('runBack').addEventListener('click', () => { screen = 'menu'; show('menu'); });
$('otherDuel').addEventListener('click', toPractice);
$('practiceBack').addEventListener('click', () => { screen = 'menu'; show('menu'); });
$('toOptions').addEventListener('click', () => { menu(); screen = 'options'; show('options'); });
$('optionsBack').addEventListener('click', () => { screen = 'menu'; show('menu'); });
document.querySelector('#solo .back').addEventListener('click', () => { screen = 'menu'; show('menu'); });
$('pause').addEventListener('click', pause);
$('resume').addEventListener('click', resume);
$('quit').addEventListener('click', toMenu);
$('endMenu').addEventListener('click', toMenu);
for (const i of [0, 1]) $(`re${i}`).addEventListener('click', () => rematch(i));
// From practice only the Sound choice is kept: the ladder key is not made or rewritten.
for (const n of [1, 2]) $(`sound${n}`).addEventListener('click', () => { load(); save.sound = !save.sound; if (!save.sound) hush(); if (practice) { const { ladder, ...first } = save; writeJson(KEY, first); } else store(); menu(); if (save.sound) { snd.unlock(); voice.ready(); } });

// ---------------------------------------------------------------- effects
function ring(x, y, i) { fx.push({ t: 'ring', x, y, r: 8, life: 0.45, max: 0.45, color: cols(i)[1] }); }
function sparks(x, y, color, n = 12, speed = 260) {
  if (calm) n = Math.ceil(n / 3);
  for (let j = 0; j < n; j++) { const a = Math.random() * TAU, v = speed * (0.4 + Math.random() * 0.8); fx.push({ t: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * 3.5, life: 0.5 + Math.random() * 0.4, max: 0.9, color }); }
}
function say(i, text, color, y = 0.3, size = 30) { texts.push({ side: i, text, color, y, size, life: 1.1, max: 1.1 }); }
function burst(w) { // confetti from the middle toward the winner's side
  const dir = w === 1 ? -1 : 1;
  const palette = w < 0 ? [...C.warm, ...C.cool, C.gold] : [...cols(w), C.gold, '#fff'];
  for (let j = 0; j < confetti; j++) {
    const a = (Math.random() - 0.5) * 1.6, v = 300 + Math.random() * 600;
    fx.push({ t: 'conf', x: W / 2 + (Math.random() - 0.5) * W * 0.6, y: cy, vx: Math.sin(a) * v * 0.6, vy: dir * Math.cos(a) * v * (w < 0 ? (Math.random() < 0.5 ? 1 : -1) : 1), r: 4 + Math.random() * 4, spin: Math.random() * TAU, vs: (Math.random() - 0.5) * 18, life: 2.6 + Math.random(), max: 3.5, color: palette[j % palette.length], g: dir * 260 });
  }
}
function hitShake(n) { if (!calm) shake = Math.max(shake, n); }

// Every rule event answers with a sound and a motion, through one named log (kit/fx.js feedback).
const seat = (i, x, y) => i === 0 ? P(x, y) : P(1 - x, -y); // a point in side i's own frame, on the board
function handle(e) {
  const d = s.d;
  const F = (sound, motion) => feel(e.e, sound, motion);
  switch (e.e) {
    case 'go': F(() => voice.beep(0), () => { flash = [0.5, 0.5]; }); break;
    case 'decider': if (practice) break; announce(solo && match.rank === FINAL ? tr('finalDuel') : tr('decider')); F(() => voice.decider(), () => { banner = { text: solo && match.rank === FINAL ? tr('finalDuel') : tr('decider'), life: 1.8, max: 1.8 }; hitShake(4); }); break;
    case 'pull': F(() => voice.pull(e.side), () => { const [x, y] = P(0.5, (e.side === 0 ? 1 : -1) * 0.82 + d.p * 0.6); sparks(x, y, C.rope, 4, 120); }); break;
    case 'lit': F(() => voice.lit(), () => { flash = [0.8, 0.8]; }); break;
    case 'shot': F(() => voice.shot(), () => { const [x, y] = P(0.5, e.side === 0 ? 0.55 : -0.55); sparks(x, y, C.gold, 22, 380); say(e.side, `${e.ms} ms`, C.gold, 0.76, 22); hitShake(5); }); break;
    // The side that waited gets the flash, and is told why (it got a star with no word: tester note, 2026-12-15).
    case 'early': buzz([20, 30, 20]); F(() => voice.early(), () => { say(1 - e.side, tr('tooSoon'), '#ff6b6b', 0.3, 30); say(e.side, tr('snapGift'), C.gold, 0.3, 26); hitShake(3); }); break;
    case 'tie': case 'early-both': case 'void': F(() => voice.soft(), () => { for (const i of [0, 1]) say(i, e.e === 'void' ? tr('tooSlow') : e.e === 'tie' ? tr('tie') : tr('tooSoon'), C.cream, 0.3, 28); }); break;
    case 'shove': buzz(20); F(() => voice.shove(), () => { const [x, y] = P(0.5, d.c); sparks(x, y, '#c8e6a0', 10, 220); hitShake(4); }); break;
    case 'whiff': F(() => voice.whiff(), () => say(1 - e.side, tr('dodged'), cols(1 - e.side)[1], 0.3, 28)); break;
    case 'catch': F(() => voice.catch(), () => { const [x, y] = P(e.x, e.y); sparks(x, y, '#e8ff8a', 20, 300); flash[e.side] = 0.6; }); break;
    case 'miss': F(() => voice.miss(), () => { flash[e.side] = Math.max(flash[e.side], 0.2); }); break;
    case 'appear': F(() => voice.appear(), () => { const [x, y] = P(d.x, d.y); ringAt(x, y, '#e8ff8a'); }); break;
    case 'hit': F(() => voice.hit(e.power), () => { const pk = d.puck, [x, y] = P(pk.x, pk.y); sparks(x, y, '#fff', 3 + Math.round(e.power * 8), 200); if (e.power > 0.6) hitShake(3); }); break;
    case 'wall': F(() => voice.wall(), () => { const pk = d.puck; ringAt(...P(pk.x, pk.y), '#ffffff88'); }); break;
    case 'goal': buzz(40); F(() => voice.goal(), () => { const [x, y] = P(0.5, e.side === 0 ? -1 : 1); sparks(x, y, cols(e.side)[0], 30, 420); say(e.side, tr('goal'), cols(e.side)[1], 0.3, 34); hitShake(9); flash[e.side] = 0.6; }); break;
    case 'show': F(() => voice.show(e.pad), () => { for (const i of [0, 1]) ringAt(...seat(i, PADS[e.pad].x, PADS[e.pad].y), C.pads[e.pad]); }); break;
    case 'answer': F(() => voice.beep(1), () => { for (const i of [0, 1]) if (local(i)) say(i, tr('memGo'), C.gold, 0.2, 26); }); break;
    case 'pad': F(() => voice.pad(e.pad, e.ok), () => { const [x, y] = seat(e.side, PADS[e.pad].x, PADS[e.pad].y); if (e.ok) sparks(x, y, C.pads[e.pad], 8, 200); else hitShake(3); }); break;
    case 'round':
      if (s.kind === 'memory') F(() => voice.round(), () => { if (e.side >= 0) { say(e.side, tr('gotIt'), C.gold, 0.2, 28); flash[e.side] = 0.5; } else for (const i of [0, 1]) say(i, tr('again'), C.cream, 0.2, 26); });
      else F(() => voice.round(), () => { if (e.side >= 0) { say(e.side, tr(s.kind === 'pump' && !d.popped?.[1 - e.side] ? (d.size?.[0] === d.size?.[1] ? 'sooner' : 'bigger') : 'gotIt'), C.gold, 0.2, 28); flash[e.side] = 0.5; } else for (const i of [0, 1]) say(i, tr('again'), C.cream, 0.2, 26); });
      break;
    case 'fall': F(() => voice.fall(), () => { const [x, y] = e.side === 0 ? P(0.5 + e.dir * 0.42, 0.6) : P(0.5 - e.dir * 0.42, -0.6); sparks(x, y, '#bfefff', 14, 240); }); break;
    case 'back': F(() => voice.back(), null); break;
    case 'stroke': F(() => voice.stroke(e.side), () => { const [x, y] = seat(e.side, 0.5, 0.7 - 0.43 * d.strokes[e.side] / SWIPE.need); sparks(x, y, cols(e.side)[0], 6, 160); }); break;
    case 'launch': if (practice && bot === nobody && e.side === 1) break; F(() => e.points ? voice.launch(e.points) : voice.miss(), () => { const [x, y] = seat(e.side, 0.5, 0.25); sparks(x, y, e.points > 70 ? C.gold : cols(e.side)[0], 4 + Math.round(e.points / 8), 260); say(e.side, `+${e.points}`, e.points > 70 ? C.gold : C.cream, 0.05, 26); if (e.points > 90) hitShake(3); }); break;
    case 'pump': F(() => voice.pump(e.side, e.size), () => { const [x, y] = seat(e.side, 0.5, 0.5); ringAt(x, y, e.size >= PUMP.pop[0] ? '#ff6b6b' : cols(e.side)[1]); }); break;
    case 'pop': buzz(80); F(() => voice.pop(), () => { const [x, y] = seat(e.side, 0.5, 0.45); sparks(x, y, cols(e.side)[0], 30, 420); say(e.side, tr('popped'), '#ff6b6b', 0.3, 34); hitShake(8); }); break;
    case 'turn': F(() => voice.flipCard(e.same), () => { cardTurn = 1; }); break;
    case 'snap':
      F(() => e.why === 'snap' ? voice.shot() : e.why === 'wrong' ? voice.early() : voice.soft(), () => {
        if (e.why === 'snap') { const [x, y] = P(0.5, 0); sparks(x, y, C.gold, 24, 380); say(e.side, tr('snapYes'), C.gold, 0.3, 34); hitShake(5); }
        else if (e.why === 'wrong') { say(1 - e.side, tr('snapWrong'), '#ff6b6b', 0.3, 28); say(e.side, tr('snapGift'), C.gold, 0.3, 26); hitShake(3); }
        else for (const i of [0, 1]) say(i, e.why === 'void' ? tr('tooSlow') : e.why === 'early-both' ? tr('snapWrong') : tr('tie'), C.cream, 0.3, 28);
      });
      break;
    case 'throw': F(() => voice.toss(), () => { const [x, y] = seat(e.side, 0.5, 0.45); sparks(x, y, '#ffb36b', 8, 220); }); break;
    case 'land': F(() => voice.land(), () => { const [x, y] = seat(e.side, 0.5, 0.45); ringAt(x, y, '#ffb36b'); }); break;
    case 'fumble': F(() => voice.miss(), () => say(e.side, tr('fumble'), '#cfd8ff', 0.75, 22)); break;
    case 'serve': F(() => voice.appear(), null); break;
    case 'boom': buzz(80); F(() => voice.boom(), () => { const [x, y] = seat(e.side, 0.5, 0.45); sparks(x, y, '#ff8a3c', 40, 480); say(e.side, tr('boom'), '#ff6b6b', 0.3, 36); hitShake(10); flash[e.side] = 0.8; }); break;
    case 'point':
      duelInputDone();
      if (e.winner >= 0) F(() => voice.point(), () => { flash[e.winner] = 1; if (!practice && !run) sparks(...pipAt(e.winner, s.score[e.winner] - 1), C.gold, 26, 320); hitShake(6); }); // practice has no pips to light
      else F(() => voice.draw(), null);
      if (practice) { practice.duels++; if (e.winner === 0) practice.won++; }
      if (run) { if (scoreDuel(run.r, e.winner)) run.day = utcDay(); if (e.winner === 1) { run.hit = 1; buzz([60, 50, 60]); feel('heart', () => voice.heart(), null); } }
      if (e.winner >= 0 && !(run && e.winner === 1)) buzz(30);
      announce(e.winner < 0 ? tr('drawShort') : run && e.winner === 1 ? tr('heartLost') : practice ? tr(e.winner === 0 ? 'gotIt' : 'again') : solo ? tr(e.winner === 0 ? 'point' : 'nextOne') : tr('point'));
      rec.event('duel', { kind: e.kind, winner: e.winner, ms: Math.round(e.t * 1000), solo: !!solo && !practice, ...(practice ? { practice: true } : {}), ...(run ? { run: true, rank: Math.round(run.cur.rank * 100) / 100 } : {}) });
      break;
  }
}
let cardTurn = 0;
function ringAt(x, y, color) { fx.push({ t: 'ring', x, y, r: 10, life: 0.4, max: 0.4, color }); }

// ---------------------------------------------------------------- the loop
let last = performance.now();
function frame(now) {
  const phase = s?.phase;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (link) linkFrame(now, dt);
  else if (screen === 'play' && !paused && s) {
    acc += dt;
    while (acc >= DT && !s.over) {
      moveKeys();
      const inputs = [inputFor(0), solo ? bot.act(s, 1) : inputFor(1)];
      if (solo) pending[1].length = 0;
      step(s, inputs);
      for (const e of s.events) handle(e);
      s.events.length = 0;
      if (s.phase === 'intro') { const n = Math.ceil(s.timer); if (n !== lastBeep && n >= 1 && n <= 3) { lastBeep = n; voice.beep(n); } }
      else lastBeep = -1;
      acc -= DT;
      if (run && s.duels.length && s.phase !== 'result') break; // the run's duel is done and its result card shown
    }
    if (run && s.duels.length && s.phase !== 'result') { if (run.r.over) endRun(); else runMatch(); }
    else if (s.over) { if (practice) practiceMatch(); else endMatch(); }
  }
  if (screen === 'play' && !paused && phase !== s.phase && s.phase !== 'play' && !s.over) describeDuel();
  tick(dt);
  draw(now / 1000);
  requestAnimationFrame(frame);
}
function tick(dt) {
  for (const p of fx) {
    p.life -= dt;
    if (p.t === 'dot') { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; }
    if (p.t === 'ring') p.r += 220 * dt;
    if (p.t === 'conf') { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 0.985; p.spin += p.vs * dt; }
  }
  fx = fx.filter(p => p.life > 0);
  for (const t of texts) t.life -= dt;
  texts = texts.filter(t => t.life > 0);
  shake = Math.max(0, shake - dt * 30);
  if (run) run.hit = Math.max(0, run.hit - dt * 1.2);
  if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null; }
  cardTurn = Math.max(0, cardTurn - dt * 5);
  flash = flash.map(f => Math.max(0, f - dt * 1.6));
}

// ---------------------------------------------------------------- drawing
function draw(t) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (flip) { g.translate(W, H); g.scale(-1, -1); }
  const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
  background(t);
  g.save(); g.translate(sx, sy);
  if (s && s.d) DRAW_KIND[s.kind](s.d, t);
  else if (s) idleBoard(t);
  else titleScene(t);
  if (s && screen !== 'menu') {
    for (const i of [0, 1]) if (flash[i] > 0) { g.fillStyle = cols(i)[1] + Math.round(flash[i] * 50).toString(16).padStart(2, '0'); g.fillRect(0, i === 0 ? cy : 0, W, H / 2); }
    touches();
    if (s.phase === 'intro' && !run?.done) intro(t); // a finished run's sim sits at an intro that never plays
    if (s.phase === 'result') result(t);
    strip(t);
  }
  for (const tx of texts) withSide(tx.side, () => {
    const a = Math.min(1, tx.life / 0.3), rise = (1 - tx.life / tx.max) * 0.08, [x, y] = P(0.5, tx.y - rise), sc = 1 + 0.25 * Math.max(0, (tx.life - tx.max + 0.15) / 0.15);
    g.globalAlpha = a; text(tx.text, x, y, tx.size * sc, tx.color); g.globalAlpha = 1;
  });
  if (banner && s) for (const i of [0, 1]) withSide(i, () => {
    if (!local(i)) return;
    const age = banner.max - banner.life, pop = Math.min(1, age * 6), a = Math.min(1, banner.life / 0.4), [x, y] = P(0.5, 0.15); // in the count's place, clear of the duel's name and picture
    g.globalAlpha = a; g.save(); g.translate(x, y); g.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
    shadow(g, 12, 4); rrect(g, -k * 0.42, -24, k * 0.84, 48, 24); g.fillStyle = C.gold; g.fill(); noShadow(g); g.lineWidth = 3; g.strokeStyle = C.ink; g.stroke();
    text(banner.text, 0, 0, fit(banner.text, Math.min(28, k * 0.075), k * 0.78), C.ink, C.cream); g.restore(); g.globalAlpha = 1;
  });
  g.restore();
  for (const p of fx) {
    const a = Math.max(0, Math.min(1, p.life / Math.min(0.4, p.max)));
    g.globalAlpha = a;
    if (p.t === 'ring') { g.strokeStyle = p.color; g.lineWidth = 3; circle(g, p.x, p.y, p.r); g.stroke(); }
    else if (p.t === 'dot') { g.fillStyle = p.color; circle(g, p.x, p.y, p.r); g.fill(); }
    else if (p.t === 'conf') { g.save(); g.translate(p.x, p.y); g.rotate(p.spin); g.fillStyle = p.color; g.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9); g.restore(); }
    g.globalAlpha = 1;
  }
}
function text(str, x, y, size, color, stroke = C.ink) {
  // By link each player holds their own phone, so words drawn for the friend's half turn round to face this reader.
  if (link || upright()) { const m = g.getTransform(); if (m.a < 0 && m.d < 0) { g.save(); g.translate(x, y); g.rotate(Math.PI); text(str, 0, 0, size, color, stroke); g.restore(); return; } }
  g.font = `bold ${Math.max(12, size)}px ui-rounded, 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = Math.max(3, size / 7); g.strokeStyle = stroke; g.strokeText(str, x, y);
  g.fillStyle = color; g.fillText(str, x, y);
}
const STARS = Array.from({ length: 60 }, (_, i) => [((i * 7919) % 997) / 997, ((i * 104729) % 991) / 991, 0.5 + ((i * 31) % 7) / 7]);
// The Look option: the sky behind the duels and the tone of each field. Dusk is the first look; day is light; ink is
// near black with no stars, for a dark room or a low battery.
const LOOKS = {
  dusk: { sky: ['#16324a', C.night2, '#4a2238'], stars: 1, wash: null },
  day: { sky: ['#5fa8d8', '#9fd6c8', '#f0b98a'], stars: 0, wash: '#ffffff30' },
  ink: { sky: ['#07070b', '#111118', '#07070b'], stars: 0.35, wash: '#00000055' },
};
const look = () => LOOKS[set.get('look')] ?? LOOKS.dusk;
function background(t) {
  const L = look();
  const top = g.createLinearGradient(0, 0, 0, cy);
  top.addColorStop(0, L.sky[0]); top.addColorStop(1, L.sky[1]);
  g.fillStyle = top; g.fillRect(0, 0, W, cy);
  const bot = g.createLinearGradient(0, cy, 0, H);
  bot.addColorStop(0, L.sky[1]); bot.addColorStop(1, L.sky[2]);
  g.fillStyle = bot; g.fillRect(0, cy, W, H - cy);
  if (L.stars) for (const [x, y, r] of STARS) { g.globalAlpha = L.stars * (0.25 + 0.2 * Math.sin(t * 1.5 + x * 40)); g.fillStyle = y < 0.5 ? '#bfeee8' : '#ffd8c2'; circle(g, x * W, y * H, r * 1.3); g.fill(); }
  g.globalAlpha = 1;
}
function titleScene(t) {
  // two critters, one each side, glancing at each other
  const [x0, y0] = P(0.5, 0.62), [x1, y1] = P(0.5, -0.62);
  critter(g, x0, y0, k * 0.13, C.warm, { lean: Math.sin(t * 2) * 0.3, squash: Math.max(0, Math.sin(t * 4)) * 0.4 });
  withSide(1, () => critter(g, x0, y0, k * 0.13, C.cool, { lean: Math.sin(t * 2 + 1) * 0.3, squash: Math.max(0, Math.sin(t * 4 + 2)) * 0.4 }));
  void x1; void y1;
}
function idleBoard() {}

// The score strip across the middle: each side's pips at its own right hand, a pause button at the right edge.
const wins = () => s?.win ?? WIN;
function pipAt(i, n) { // screen point of side i's pip n; closer together for a longer match, so both rows fit at 320 px
  const win = wins(), gap = Math.max(14, Math.min(26, (W / 2 - 90) / win)), start = W - 64 - (win - 1) * gap - 10;
  const x = start + n * gap;
  return i === 0 ? [x, cy] : [W - x, cy];
}
function strip(t) {
  const full = s.phase !== 'play', h = 40;
  if (practice) return practiceStrip(full, h);
  if (run) return runStrip(full, h);
  if (full) {
    g.fillStyle = '#160f24cc'; g.fillRect(0, cy - h / 2 - 3, W, h + 6);
    g.fillStyle = C.cream; g.fillRect(0, cy - h / 2, W, h);
    g.fillStyle = cols(1)[0]; g.fillRect(0, cy - h / 2, W, 4); g.fillStyle = cols(0)[0]; g.fillRect(0, cy + h / 2 - 4, W, 4);
  } else {
    for (const i of [0, 1]) {
      const [a] = pipAt(i, 0), [b] = pipAt(i, wins() - 1), x0 = Math.min(a, b) - 18, w = Math.abs(b - a) + 36;
      shadow(g, 6, 2); rrect(g, x0, cy - 17, w, 34, 17); g.fillStyle = '#fff4dcdd'; g.fill(); noShadow(g);
      g.lineWidth = 2; g.strokeStyle = C.ink; g.stroke();
    }
  }
  for (const i of [0, 1]) for (let n = 0; n < wins(); n++) {
    const [x, y] = pipAt(i, n), on = n < s.score[i], c = cols(i);
    if (on) { const pop = s.phase === 'result' && n === s.score[i] - 1 ? 1 + 0.4 * Math.max(0, Math.sin((s.result - s.timer) * 8)) : 1; star(g, x, y, 11 * pop, c[0], C.ink, 2); }
    else { circle(g, x, y, 6); g.fillStyle = c[2] + '55'; g.fill(); g.lineWidth = 2; g.strokeStyle = c[2]; g.stroke(); }
  }
}

// In practice the strip keeps no score: it says that nothing counts, and how the practice is going.
function practiceStrip(full, h) {
  if (full) {
    g.fillStyle = '#160f24cc'; g.fillRect(0, cy - h / 2 - 3, W, h + 6);
    g.fillStyle = C.cream; g.fillRect(0, cy - h / 2, W, h);
    g.fillStyle = cols(0)[0]; g.fillRect(0, cy + h / 2 - 4, W, 4);
    const line = practice.duels ? tr('practiceCount', { won: practice.won, n: practice.duels }) : tr('practiceBand');
    text(line, (W - 60) / 2, cy - 1, fit(line, 17, W - 84), C.ink, C.cream);
  } else {
    // At the left edge: on the right it reached the lantern in Quick draw (tester note, 2026-12-22). Practice has no pips there.
    const word = tr('practice'), size = fit(word, 15, 140), w = g.measureText(word).width + 26, x0 = 10;
    shadow(g, 6, 2); rrect(g, x0, cy - 17, w, 34, 17); g.fillStyle = '#fff4dcdd'; g.fill(); noShadow(g);
    g.lineWidth = 2; g.strokeStyle = C.ink; g.stroke();
    text(word, x0 + w / 2, cy, size, C.ink, C.cream);
  }
}

// In a run the strip shows the hearts left and the wins so far; between duels also whose strength the bot now has.
function heart(x, y, r, fill) {
  g.beginPath(); g.moveTo(x, y + r * 0.9); g.bezierCurveTo(x - r * 1.5, y - r * 0.2, x - r * 0.7, y - r * 1.1, x, y - r * 0.35); g.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.5, y - r * 0.2, x, y + r * 0.9); g.closePath();
  g.fillStyle = fill; g.fill(); g.lineWidth = 2; g.strokeStyle = C.ink; g.stroke();
}
function runHearts(x, y) {
  for (let n = 0; n < RUN.hearts; n++) {
    const on = n < run.r.hearts, going = n === run.r.hearts && run.hit > 0;
    heart(x + n * 21, y, going && !calm ? 8 + 5 * run.hit : 8, on ? '#ff5d73' : going ? '#ff5d7388' : '#1b132822');
  }
}
function runStrip(full, h) {
  const wins = run.r.wins;
  if (full) {
    g.fillStyle = '#160f24cc'; g.fillRect(0, cy - h / 2 - 3, W, h + 6);
    g.fillStyle = C.cream; g.fillRect(0, cy - h / 2, W, h);
    g.fillStyle = cols(0)[0]; g.fillRect(0, cy + h / 2 - 4, W, 4);
    runHearts(22, cy - 1);
    const line = tr('runBand', { n: wins, rank: rankName(Math.floor(runRank(wins)), tr) }), x0 = 22 + RUN.hearts * 21, room = W - 62 - x0;
    text(line, x0 + room / 2, cy - 1, fit(line, 16, room - 8), C.ink, C.cream);
  } else {
    const word = String(wins), w = RUN.hearts * 21 + 26 + word.length * 10, x0 = 10;
    shadow(g, 6, 2); rrect(g, x0, cy - 17, w, 34, 17); g.fillStyle = '#fff4dcdd'; g.fill(); noShadow(g);
    g.lineWidth = 2; g.strokeStyle = C.ink; g.stroke();
    runHearts(x0 + 18, cy);
    text(word, x0 + w - 12 - word.length * 5, cy, 16, C.ink, C.cream);
  }
}

// Where every finger is: a soft ring in its owner's colour.
function touches() {
  for (const p of pointers.values()) {
    if (!local(p.side)) continue;
    const [x, y] = P(p.x, p.y), c = cols(p.side);
    g.fillStyle = c[1] + '30'; circle(g, x, y, 34); g.fill();
    g.strokeStyle = c[1] + 'aa'; g.lineWidth = 3; circle(g, x, y, 30); g.stroke();
  }
}

// With nobody opposite in practice, the far half shows no instructions: nobody is there to read them (tester note, 2026-12-22).
const empty = i => !!practice && practice.partner === 'none' && i === 1;
const goalOf = kind => kind === 'swipe' ? tr('g-swipe', SWIPE) : tr(`g-${kind}`);
const goal = () => goalOf(s.kind);
// A completed race with neither beetle at the finish ended on time.
const raceTimedOut = () => s.kind === 'swipe' && Math.max(...s.d.strokes) < SWIPE.need;
// Name the keyboard player's board and announce each duel and result once, without reading every timer tick.
function describeDuel() {
  const i = keySide(), name = tr(`n-${s.kind}`);
  const details = [name];
  if (s.phase === 'result') {
    if (raceTimedOut()) details.push(tr('timeUp'));
    if (s.d.winner < 0) details.push(tr('drawShort'));
    else if (practice) details.push(tr(s.d.winner === i ? 'gotIt' : 'again')); // a match says it with the score; practice has none
    else if (run) details.push(tr(s.d.winner === i ? 'point' : 'heartLost'));   // a run's hearts are drawn on the canvas only
  } else { details.push(goal()); if (s.phase === 'intro' && !s.decider) announce(name); }
  boardKeys.update();
  if (run) details.push(tr('runHearts', { n: run.r.hearts }));
  $('duelStatus').textContent = [...details, matchScore(i)].join(' · ');
}
// Between duels: a countdown and a picture of the next duel's control, in each half, facing its player.
function intro(t) {
  const left = s.timer, n = Math.ceil(left), frac = left - Math.floor(left), rule = goal();
  g.fillStyle = '#160f2499'; g.fillRect(0, 0, W, H);
  for (const i of [0, 1]) withSide(i, () => {
    if (!local(i)) return;
    const [x, y] = P(0.5, 0.15);
    const sc = 1 + 0.5 * Math.max(0, frac - 0.75) / 0.25;
    if (n >= 1 && n <= 3 && !banner) text(String(n), x, y, Math.min(52, k * 0.15) * sc, cols(i)[0]);
    const land = calm ? 1 : 1 + 0.4 * Math.max(0, 1 - (s.intro - left) / 0.22); // the duel's name lands with a small pop
    text(tr(`n-${s.kind}`), ...P(0.5, 0.3), Math.min(30, k * 0.085) * land, C.cream);
    pictogram(s.kind, (s.intro - left), i);
    text(rule, ...P(0.5, 0.9), fit(rule, Math.min(19, k * 0.052), k * 0.9), C.gold);
    // On a computer each side reads its own keys under the rule (with ?keys=1 the bottom side's are in the kit's line).
    const ctl = s.kind === 'memory' ? 'pads' : CONTROL[s.kind];
    const keys = i === keySide() ? (finePointer.matches && !keyAssist() ? tr(`key-${ctl}`) : '') : twoHere() && (finePointer.matches || keyAssist() || desk2) ? tr(`key2-${ctl}`) : '';
    if (keys) text(keys, ...P(0.5, 0.965), fit(keys, Math.min(15, k * 0.045), k * 0.9), C.cream);
  });
}
function result(t) {
  const w = s.duels.at(-1)?.winner ?? -1, age = s.result - s.timer;
  for (const i of [0, 1]) withSide(i, () => {
    if (!local(i)) return;
    const [x, y] = P(0.5, 0.42), pop = Math.min(1, age * 5), bob = Math.sin(age * 6) * 4;
    g.save(); g.translate(x, y + bob); g.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
    if (practice) { if (w === i) { star(g, 0, -10, 46, C.gold, C.ink, 3); text(tr('gotIt'), 0, 62, 30, cols(i)[1]); } else text(w < 0 ? tr('drawShort') : tr('again'), 0, 0, 30, C.cream); }
    else if (w === i) { star(g, 0, -10, 46, C.gold, C.ink, 3); text('+1', 0, -6, 26, C.ink, C.cream); text(tr('point'), 0, 62, 30, cols(i)[1]); }
    else if (w < 0) text(tr('drawShort'), 0, 0, 34, C.cream);
    else if (run) { heart(0, -12, 30, '#ff5d73'); text('−1', 0, -14, 22, C.ink, C.cream); text(tr('heartLost'), 0, 52, 28, C.cream); }
    else text(tr('nextOne'), 0, 0, 28, C.cream);
    g.restore();
  });
}

// ---------------------------------------------------------------- pictograms (no words): the duel and the thumb's move
function pictogram(kind, t, i) {
  const [cx, cyy] = P(0.5, 0.6), w = Math.min(k * 0.86, 300), h = Math.min(k * 0.46, 160), c = cols(i);
  shadow(g, 16, 6); rrect(g, cx - w / 2, cyy - h / 2, w, h, 22); g.fillStyle = C.cream; g.fill(); noShadow(g);
  g.lineWidth = 3; g.strokeStyle = C.ink; g.stroke();
  const ix = cx - w * 0.22, fx2 = cx + w * 0.22, r = h * 0.28;
  const ctl = CONTROL[kind], beat = (t * 2.2) % 1;
  const drawLit = beat >= 0.6;
  const snapLoop = calm ? 0.6 : (t / 1.6) % 1; // Snap's picture: two different cards, then a match, and the tap only on the match
  // the duel
  if (kind === 'tug') { g.lineWidth = 9; g.strokeStyle = C.rope; g.beginPath(); g.moveTo(ix, cyy - r * 1.3); g.lineTo(ix, cyy + r * 1.3); g.stroke(); g.lineWidth = 2; g.strokeStyle = C.ropeDark; g.stroke(); const ry = cyy + Math.sin(t * 6) * r * 0.4; star(g, ix, ry, r * 0.35, '#ff6b6b'); }
  if (kind === 'draw') lantern(g, ix, cyy, r * 0.75, drawLit ? 1 : 0, t);
  if (kind === 'sumo') beetle(g, ix, cyy + r * 0.2, r * 0.6, c, { squash: ctl === 'hold' ? 0.5 : 0, t, glow: 1 });
  if (kind === 'catch') firefly(g, ix + Math.sin(t * 3) * r * 0.5, cyy + Math.cos(t * 4) * r * 0.5, r * 0.22, t);
  if (kind === 'hockey') { paddle(g, ix, cyy + r * 0.5, r * 0.5, c); seed(g, ix + Math.sin(t * 3) * r * 0.5, cyy - r * 0.6, r * 0.28, t * 2); }
  if (kind === 'memory') { const lit = Math.floor(t * 2.5) % 4; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], j) => { circle(g, ix + a * r * 0.55, cyy + b * r * 0.55, r * 0.42); g.fillStyle = j === lit ? C.pads[j] : C.pads[j] + '55'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = C.ink; g.stroke(); }); }
  if (kind === 'balance') { const tilt = Math.sin(t * 2.5) * 0.18; g.save(); g.translate(ix, cyy + r * 0.4); g.rotate(tilt); leafShape(0, 0, r * 2.4, r * 0.5); g.restore(); drop(g, ix + Math.sin(t * 2.5) * r * 0.4, cyy + r * 0.3, r * 0.3); }
  if (kind === 'swipe') beetle(g, ix, cyy + r * (0.55 - (calm ? 0.5 : beat)), r * 0.53, c, { t: 0 });
  if (kind === 'launch') seed(g, ix, cyy + r * (0.55 - (calm ? 0.5 : beat)), r * 0.5, -Math.PI / 2);
  if (kind === 'pump') { const grow = calm ? 0.6 : (t * 0.9) % 1.3; if (grow < 1) balloon(ix, cyy - r * 0.1, r * (0.35 + 0.6 * grow), grow > 0.7 ? '#ff6b6b' : c[0]); else for (let n = 0; n < 6; n++) { const a = n / 6 * TAU; g.strokeStyle = c[0]; g.lineWidth = 4; g.beginPath(); g.moveTo(ix + Math.cos(a) * r * 0.3, cyy + Math.sin(a) * r * 0.3); g.lineTo(ix + Math.cos(a) * r * 0.7, cyy + Math.sin(a) * r * 0.7); g.stroke(); } }
  if (kind === 'snap') { const same = snapLoop >= 0.5; for (const [n, dx] of [[0, -0.42], [1, 0.42]]) { const x = ix + dx * r * 1.3; rrect(g, x - r * 0.4, cyy - r * 0.55, r * 0.8, r * 1.1, 8); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = C.ink; g.stroke(); cardFace(n === 1 && !same ? 3 : 0, x, cyy, r * 0.28, t); } }
  if (kind === 'potato') { const u = calm ? 0.5 : (t * 1.1) % 1, yy = cyy + r * 1.1 * Math.cos(u * TAU); seed(g, ix, yy, r * 0.35, t * 8); }
  // the thumb
  if (ctl === 'tap') {
    const tapBeat = kind === 'draw' ? (drawLit ? (beat - 0.6) / 0.4 : 1) : kind === 'snap' ? (snapLoop >= 0.5 ? (snapLoop - 0.5) / 0.5 * 0.8 : 1) : beat;
    const press = tapBeat < 0.2 ? Math.sin(tapBeat / 0.2 * Math.PI) : 0;
    if (tapBeat < 0.55) { g.strokeStyle = c[2]; g.lineWidth = 3; g.globalAlpha = 1 - tapBeat / 0.55; circle(g, fx2, cyy + r * 0.2, 10 + tapBeat * 70); g.stroke(); g.globalAlpha = 1; }
    finger(g, fx2, cyy + r * 0.2 - (1 - press) * 14, r * 1.3, press);
  } else if (ctl === 'hold') {
    const fill = (t % 1.6) / 1.6;
    g.strokeStyle = c[0]; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(fx2, cyy + r * 0.2, r * 0.7, -Math.PI / 2, -Math.PI / 2 + fill * TAU); g.stroke();
    finger(g, fx2, cyy + r * 0.2, r * 1.3, 1);
  } else if (ctl === 'swipe') {
    g.strokeStyle = c[2]; g.lineWidth = 4;
    chevron(fx2, cyy - r * 0.55, r * 0.4);
    const up = calm ? 0.65 : Math.min(1, beat * 1.65);
    finger(g, fx2, cyy + r * (0.56 - 1.02 * up), r * 1.12, up < 1 ? 1 : 0);
  } else if (ctl === 'release') {
    const press = calm ? 1 : beat < 0.77 ? 1 : 0;
    circle(g, fx2, cyy + r * 0.1, r * 0.65); g.strokeStyle = c[2]; g.lineWidth = 4; g.stroke();
    finger(g, fx2, cyy + r * (0.05 + (1 - press) * 0.38), r * 1.1, press);
  } else {
    const dx = Math.sin(t * 3) * r * 0.9;
    g.strokeStyle = c[2]; g.lineWidth = 4; g.lineCap = 'round';
    for (const s2 of [-1, 1]) { g.beginPath(); g.moveTo(fx2 + s2 * r * 1.0, cyy - r * 0.1); g.lineTo(fx2 + s2 * r * 1.3, cyy + r * 0.2); g.lineTo(fx2 + s2 * r * 1.0, cyy + r * 0.5); g.stroke(); }
    finger(g, fx2 + dx, cyy + r * 0.2, r * 1.3, 1);
  }
}
function leafShape(x, y, len, wid, fill = C.leaf) {
  g.beginPath(); g.moveTo(x - len / 2, y); g.quadraticCurveTo(x, y - wid * 1.4, x + len / 2, y); g.quadraticCurveTo(x, y + wid * 0.9, x - len / 2, y);
  g.fillStyle = fill; g.fill(); g.lineWidth = 2.5; g.strokeStyle = C.ink; g.stroke();
  g.beginPath(); g.moveTo(x - len / 2 + 6, y); g.lineTo(x + len / 2 - 6, y - wid * 0.1); g.strokeStyle = C.leafDark; g.lineWidth = 2; g.stroke();
}

// ---------------------------------------------------------------- each duel's scene
const winning = (d, i) => d.winner === i;
function field(color = '#2a3d36', edge = '#e9dcc0') {
  const [x0, y0] = P(0.02, -0.98);
  shadow(g, 18, 6); rrect(g, x0, y0, k * 0.96, k * 1.96, k * 0.08); g.fillStyle = color; g.fill(); noShadow(g);
  const wash = look().wash; if (wash) { g.fillStyle = wash; g.fill(); }
  g.lineWidth = 4; g.strokeStyle = edge; g.stroke();
}
function chevron(x, y, r) {
  g.beginPath(); g.moveTo(x - r, y + r * 0.45); g.lineTo(x, y - r * 0.45); g.lineTo(x + r, y + r * 0.45); g.stroke();
}
const DRAW_KIND = {
  tug(d, t) {
    field('#2f4a3a');
    for (const i of [0, 1]) withSide(i, () => { // the marks to pull the ribbon past
      const [x0, y] = P(0.08, 0.6), [x1] = P(0.92, 0.6);
      g.setLineDash([10, 8]); g.lineWidth = 4; g.strokeStyle = cols(i)[0]; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.setLineDash([]);
      star(g, x1 - 6, y - 16, 10, cols(i)[0]);
    });
    const off = d.p * 0.6, [rx, top] = P(0.5, -0.95), [, bot2] = P(0.5, 0.95);
    shadow(g, 8, 4); g.lineWidth = 14; g.strokeStyle = C.rope; g.beginPath(); g.moveTo(rx, top); g.lineTo(rx, bot2); g.stroke(); noShadow(g);
    g.lineWidth = 3; g.strokeStyle = C.ropeDark; // the braid slides with the rope
    for (let y = -0.95; y < 0.95; y += 0.06) { const yy = y + ((off % 0.06) + 0.06) % 0.06; if (yy > 0.95) continue; const [, sy2] = P(0.5, yy); g.beginPath(); g.moveTo(rx - 7, sy2 - 4); g.lineTo(rx + 7, sy2 + 4); g.stroke(); }
    const [, ry] = P(0.5, off * TUG.mark), wob = Math.sin(t * 9) * 0.15;
    g.save(); g.translate(rx, ry); g.rotate(wob);
    for (const s2 of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s2 * 22, -18, s2 * 26, 0); g.quadraticCurveTo(s2 * 22, 16, 0, 0); g.fillStyle = '#ff5d73'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = C.ink; g.stroke(); }
    circle(g, 0, 0, 7); g.fillStyle = '#ff8fa0'; g.fill(); g.stroke(); g.restore();
    for (const i of [0, 1]) withSide(i, () => {
      const me = i === 0 ? off : -off, [x, y] = P(0.5, Math.min(0.86, 0.82 + me));
      critter(g, x, y, k * 0.1, cols(i), { lean: 0.6 * d.jerk[i] + 0.15, squash: d.jerk[i] * 0.7, happy: winning(d, i), sad: winning(d, 1 - i), t });
      for (const s2 of [-1, 1]) { circle(g, x + s2 * 12, y - k * 0.08, 7); g.fillStyle = cols(i)[1]; g.fill(); g.lineWidth = 2; g.strokeStyle = C.ink; g.stroke(); } // paws on the rope
      if (s.phase === 'play' && d.t < 2.5) cue(i, tr('tugCue'), C.gold, 0.45);
    });
  },
  draw(d, t) {
    field('#26223c');
    const lit = d.st === 'lit' ? 1 : d.st === 'gap' && d.last?.why === 'shot' ? Math.max(0, d.timer / DRAW.gap) : 0;
    const [lx, ly] = P(0.5, 0);
    lantern(g, lx, ly, k * 0.12, lit, t);
    for (const i of [0, 1]) withSide(i, () => {
      const [x, y] = P(0.5, 0.6), won = d.last?.winner === i && d.st === 'gap', early = d.st === 'gap' && d.last?.why === 'early' && d.last.winner === 1 - i;
      critter(g, x, y, k * 0.11, cols(i), { happy: won || winning(d, i), dizzy: early ? 1 : 0, sad: early, t, squash: won ? 0.3 : 0 });
      // a little flag, raised by the flash winner
      const up = won ? 1 : 0, [fx0, fy0] = [x + k * 0.15, y + k * 0.02];
      g.lineWidth = 4; g.strokeStyle = C.ink; g.beginPath(); g.moveTo(fx0, fy0); g.lineTo(fx0, fy0 - k * (0.1 + 0.12 * up)); g.stroke();
      g.beginPath(); g.moveTo(fx0, fy0 - k * (0.1 + 0.12 * up)); g.lineTo(fx0 + k * 0.09, fy0 - k * (0.07 + 0.12 * up)); g.lineTo(fx0, fy0 - k * (0.04 + 0.12 * up)); g.closePath(); g.fillStyle = cols(i)[0]; g.fill(); g.lineWidth = 2; g.stroke();
      for (let n = 0; n < DRAW.need; n++) { const [sx2, sy2] = P(0.42 + n * 0.16, 0.88); if (n < d.wins[i]) star(g, sx2, sy2, 13, C.gold); else { circle(g, sx2, sy2, 7); g.fillStyle = '#ffffff22'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#ffffff55'; g.stroke(); } }
      if (s.phase === 'play' && d.st !== 'gap' && !empty(i)) {
        text(d.st === 'lit' ? tr('tapNow') : tr('waitLight'), ...P(0.5, 0.31), Math.min(22, k * 0.09), lit ? C.gold : C.cream);
      }
    });
  },
  sumo(d, t) {
    field('#2f4a3a');
    const [mx, my] = P(0.5, 0);
    g.beginPath(); g.ellipse(mx, my, k * 0.46, k * 0.92, 0, 0, TAU); g.fillStyle = '#c9b27a'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#8a6a3a'; g.stroke();
    g.beginPath(); g.ellipse(mx, my, k * 0.4, k * SUMO.edge, 0, 0, TAU); g.lineWidth = 3; g.setLineDash([8, 10]); g.strokeStyle = '#6a4a2a'; g.stroke(); g.setLineDash([]);
    for (const i of [0, 1]) withSide(i, () => {
      const me = i === 0 ? d.c : -d.c, [x, y] = P(0.5, me + 0.17);
      beetle(g, x, y, k * 0.1, cols(i), { squash: d.shove[i] > 0 ? 1 : d.held[i] ? 0.35 : 0, stun: d.stun[i], t, glow: d.held[i] ? 1 : 0 });
      // stamina, at the player's edge
      const [bx0, by0] = P(0.3, 0.95), bw = k * 0.4;
      rrect(g, bx0, by0 - 8, bw, 14, 7); g.fillStyle = '#00000055'; g.fill();
      rrect(g, bx0, by0 - 8, Math.max(14, bw * d.stam[i]), 14, 7); g.fillStyle = d.stam[i] < 0.25 ? '#ff6b6b' : cols(i)[0]; g.fill(); g.lineWidth = 2; g.strokeStyle = C.ink; rrect(g, bx0, by0 - 8, bw, 14, 7); g.stroke();
      if (s.phase === 'play' && d.t < 4) cue(i, tr('sumoCue'), C.cream, 0.84);
    });
  },
  catch(d, t) {
    field('#1c2a30');
    const [ax, ay] = P(0.06, 0), [bx2] = P(0.94, 0);
    const mid = g.createLinearGradient(0, ay - 20, 0, ay + 20); mid.addColorStop(0, '#ffffff00'); mid.addColorStop(0.5, '#ffffff22'); mid.addColorStop(1, '#ffffff00');
    g.fillStyle = mid; g.fillRect(ax, ay - 20, bx2 - ax, 40);
    for (const i of [0, 1]) withSide(i, () => {
      const dim = d.stun[i] > 0;
      for (let n = 0; n < 9; n++) { const [gx, gy] = P(0.08 + n * 0.105, 0.97); g.beginPath(); g.moveTo(gx - 8, gy); g.quadraticCurveTo(gx - 4, gy - 22 - (n % 3) * 6, gx, gy - 30 - (n % 2) * 8); g.quadraticCurveTo(gx + 2, gy - 18, gx + 8, gy); g.fillStyle = cols(i)[2]; g.fill(); }
      // the jar
      const [jx, jy] = P(0.5, 0.78), jw = k * 0.5, jh = k * 0.13;
      rrect(g, jx - jw / 2, jy - jh / 2, jw, jh, 14); g.fillStyle = '#ffffff1a'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#ffffff88'; g.stroke();
      for (let n = 0; n < CATCH.need; n++) { const x = jx - jw / 2 + jw * (n + 0.5) / CATCH.need, y = jy + Math.sin(t * 3 + n) * 3; if (n < d.caught[i]) firefly(g, x, y, 5, t + n); else { circle(g, x, y, 5); g.fillStyle = '#ffffff22'; g.fill(); } }
      if (dim) { const [zx, zy] = P(0.5, 0.45); g.globalAlpha = 0.85; text('z z', zx, zy - Math.sin(t * 4) * 6, 26, '#cfd8ff'); g.globalAlpha = 1; }
      // Your half lights up while the firefly is on it: that is when a tap catches; a tap at any other time dazes you.
      const mine = d.mode !== 'hidden' && (i === 0 ? d.y > 0.04 : d.y < -0.04);
      if (mine) { const [hx, hy] = P(0.02, 0.04); g.fillStyle = cols(i)[1] + '22'; g.fillRect(hx, hy, k * 0.96, k * 0.92); }
      if (s.phase === 'play') cue(i, dim ? '' : mine ? tr('catchCue') : tr('catchWait'), mine ? C.gold : C.cream);
    });
    if (d.mode !== 'hidden') { const [x, y] = P(d.x, d.y); firefly(g, x, y, k * 0.022, t); }
  },
  hockey(d, t) {
    field('#1f4a52', '#e9f4f2');
    const [mx, my] = P(0.5, 0);
    g.lineWidth = 3; g.strokeStyle = '#ffffff33'; circle(g, mx, my, k * 0.16); g.stroke();
    g.beginPath(); g.moveTo(...P(0.02, 0)); g.lineTo(...P(0.98, 0)); g.stroke();
    for (const i of [0, 1]) withSide(i, () => {
      const [gx0, gy] = P(0.5 - HOCKEY.goal, 0.985), [gx1] = P(0.5 + HOCKEY.goal, 0);
      g.lineWidth = 10; g.lineCap = 'round'; g.strokeStyle = cols(i)[0]; g.beginPath(); g.moveTo(gx0, gy); g.lineTo(gx1, gy); g.stroke();
      g.lineWidth = 3; g.strokeStyle = '#ffffff22'; g.beginPath(); g.arc(...P(0.5, 1), k * 0.3, Math.PI, TAU); g.stroke();
      for (let n = 0; n < HOCKEY.need; n++) { const [sx2, sy2] = P(0.12 + n * 0.08, 0.9); if (n < d.goals[i]) star(g, sx2, sy2, 11, cols(i)[0]); else { circle(g, sx2, sy2, 6); g.fillStyle = '#ffffff22'; g.fill(); } }
      if (s.phase === 'play' && d.t < 2.5) cue(i, tr('hockeyCue'), C.cream, 0.42);
    });
    const pk = d.puck, [px, py] = P(pk.x, pk.y), sp = Math.hypot(pk.vx, pk.vy);
    if (sp > 1) { g.strokeStyle = '#ffffff22'; g.lineWidth = k * HOCKEY.puck * 1.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.lineTo(px - pk.vx * k * 0.05, py - pk.vy * k * 0.05); g.stroke(); }
    if (d.wait > 0) { g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 14); }
    seed(g, px, py, k * HOCKEY.puck, Math.atan2(pk.vy, pk.vx) || t);
    g.globalAlpha = 1;
    for (const i of [0, 1]) { const p = d.pads[i], [x, y] = P(p.x, p.y); paddle(g, x, y, k * HOCKEY.pad, cols(i)); }
  },
  memory(d, t) {
    field('#2a2440');
    for (const i of [0, 1]) withSide(i, () => {
      const out = d.out?.[i];
      PADS.forEach((pd, j) => {
        const [x, y] = P(pd.x, pd.y), r = k * MEMORY.r, lit = d.lit === j || d.press?.[i]?.pad === j;
        if (lit) { const gl = g.createRadialGradient(x, y, r * 0.5, x, y, r * 1.6); gl.addColorStop(0, C.pads[j] + 'aa'); gl.addColorStop(1, C.pads[j] + '00'); g.fillStyle = gl; circle(g, x, y, r * 1.6); g.fill(); }
        shadow(g, 10, lit ? 2 : 6); circle(g, x, y - (lit ? 0 : 3), r); g.fillStyle = lit ? C.pads[j] : C.pads[j] + (out ? '33' : '66'); g.fill(); noShadow(g);
        g.lineWidth = 3; g.strokeStyle = C.ink; g.stroke();
        circle(g, x - r * 0.3, y - r * 0.35, r * 0.16); g.fillStyle = '#ffffff55'; g.fill();
        // The key that presses each circle (tester idea, 2026-12-22: it showed only with ?keys=1): on a computer, and for the second keyboard player.
        if (i === keySide() && (keyAssist() || finePointer.matches)) text(String(j + 1), x, y, Math.round(r * 0.7), '#fff');
        else if (i === 1 && upright()) text(P2_PAD_KEY[j], x, y, Math.round(r * 0.7), '#fff');
      });
      // progress: one dot per light in the sequence
      const len = d.seq.length;
      for (let n = 0; n < len; n++) { const [x, y] = P(0.5 + (n - (len - 1) / 2) * 0.09, 0.1); circle(g, x, y, 7); g.fillStyle = n < d.idx[i] ? C.gold : d.st === 'show' ? '#ffffff22' : '#ffffff44'; g.fill(); }
      for (let n = 0; n < MEMORY.need; n++) { const [sx2, sy2] = P(0.44 + n * 0.12, 0.94); if (n < d.wins[i]) star(g, sx2, sy2, 12, C.gold); else { circle(g, sx2, sy2, 6); g.fillStyle = '#ffffff22'; g.fill(); } }
      if (out) { const [x, y] = P(0.5, 0.54); g.strokeStyle = '#ff6b6b'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 30, y - 30); g.lineTo(x + 30, y + 30); g.moveTo(x + 30, y - 30); g.lineTo(x - 30, y + 30); g.stroke(); }
      if (d.st === 'answer' && !out && d.idx[i] < len) { const [x, y] = P(0.5, 0.54); g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 8); circle(g, x, y, 8); g.fillStyle = cols(i)[1]; g.fill(); g.globalAlpha = 1; }
    });
  },
  balance(d, t) {
    field('#22402f');
    const w = 0.38;
    for (const i of [0, 1]) withSide(i, () => {
      const [cx, cy2] = P(0.5, 0.5), tilt = d.tilt[i] * 0.13, len = k * 0.92;
      g.save(); g.translate(cx, cy2); g.rotate(tilt);
      leafShape(0, 0, len, k * 0.07);
      g.fillStyle = '#ffffff22'; rrect(g, -len * w * BALANCE.band / 0.95, -k * 0.09, 2 * len * w * BALANCE.band / 0.95, k * 0.12, 8); g.fill();
      const fall = d.fall[i];
      if (fall <= 0) drop(g, d.x[i] * w * len / 0.95 * 0.95, -k * 0.02, k * 0.045, Math.min(1, Math.abs(d.v[i]) * 0.5));
      else { const u = 1 - fall / BALANCE.fall; g.globalAlpha = Math.max(0, 1 - u * 1.5); drop(g, Math.sign(d.x[i]) * (w * len + u * k * 0.1), -k * 0.02 + u * u * k * 0.5, k * 0.045, 0.3); g.globalAlpha = 1; }
      g.restore();
      // time in the middle so far, as a bar that fills
      const [bx0, by0] = P(0.15, 0.82), bw = k * 0.7, f = Math.min(1, d.score[i] / BALANCE.limit);
      rrect(g, bx0, by0 - 9, bw, 18, 9); g.fillStyle = '#00000055'; g.fill();
      if (f > 0) { rrect(g, bx0, by0 - 9, Math.max(18, bw * f), 18, 9); g.fillStyle = cols(i)[0]; g.fill(); }
      g.lineWidth = 2; g.strokeStyle = C.ink; rrect(g, bx0, by0 - 9, bw, 18, 9); g.stroke();
      const lead = d.score[i] > d.score[1 - i] + 0.05; if (lead) star(g, bx0 + bw + 14, by0, 11, C.gold);
      // the time left, on both sides
      const left = Math.max(0, BALANCE.limit - d.t), [tx, ty] = P(0.5, 0.13);
      if (!empty(i)) text(String(Math.ceil(left)), tx, ty, 22, C.cream);
    });
  },
  swipe(d) {
    field('#273d44');
    for (const i of [0, 1]) withSide(i, () => {
      const [x, y] = P(0.5, SWIPE.start), [, end] = P(0.5, 0.76), width = 0.32 * k;
      rrect(g, x - width / 2, y, width, end - y, 16); g.fillStyle = '#10252b'; g.fill();
      g.lineWidth = 2; g.strokeStyle = '#bbcab766'; g.stroke();
      g.setLineDash([7, 5]); g.lineWidth = 4; g.strokeStyle = C.cream;
      g.beginPath(); g.moveTo(x - width / 2, y + 12); g.lineTo(x + width / 2, y + 12); g.stroke(); g.setLineDash([]);
      g.strokeStyle = cols(i)[0] + '88'; g.lineWidth = 3;
      for (let n = 1; n <= 4; n++) chevron(x, y + (end - y) * n / 5, width * 0.12);
      const progress = d.strokes[i] / SWIPE.need;
      const [, by] = P(0.5, 0.7 - 0.43 * progress);
      beetle(g, x, by, k * 0.06, cols(i), { glow: 1 });
      const left = Math.ceil(SWIPE.limit - d.t);
      const time = s.phase === 'play' ? tr('raceTime', { n: left }) : raceTimedOut() ? tr('timeUp') : '';
      const count = `${d.strokes[i]}/${SWIPE.need}` + (time ? ' · ' + time : '');
      if (!empty(i)) text(count, ...P(0.5, 0.14), fit(count, Math.min(25, k * 0.073), k * 0.86), cols(i)[1]);
      const prompt = i === keySide() && (finePointer.matches || keyAssist()) ? tr('flickKey') : tr('flick');
      if (s.phase === 'play') cue(i, prompt, C.cream, 0.87);
    });
  },
  launch(d) {
    field('#3f3049');
    for (const i of [0, 1]) withSide(i, () => {
      const [x, y] = P(0.22, 0.51), w = k * 0.56, h = k * 0.105;
      const shot = d.shots[i], target = d.targets[shot], last = d.last[i];
      rrect(g, x, y, w, h, 12); g.fillStyle = '#1b1328'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#f7e6c480'; g.stroke();
      if (target !== undefined) {
        // By link the duel on screen is a few ticks behind this phone's thumb (net.js DELAY), so this phone's own meter
        // reads the hold now, the same clock its release is scored on; the friend's meter stays on the shared state.
        const meter = Math.min(1, (link && local(i) ? heldNow(i) : d.charge[i]) / LAUNCH.scale);
        g.save(); rrect(g, x + 2, y + 2, w - 4, h - 4, 10); g.clip();
        g.fillStyle = cols(i)[0]; g.fillRect(x, y, w * meter, h); g.restore();
        const mark = x + w * target / LAUNCH.scale;
        g.strokeStyle = C.gold; g.lineWidth = 4; g.beginPath(); g.moveTo(mark, y - 5); g.lineTo(mark, y + h + 5); g.stroke();
        star(g, mark, y - 14, 8, C.gold);
      }
      const flight = !calm && last ? Math.max(0, 1 - (d.t - last.at) / 0.45) : 0;
      const rise = Math.sin(Math.PI * flight) * (last?.points ? 0.15 : 0.045);
      seed(g, ...P(0.5, 0.25 - rise), k * 0.055, -Math.PI / 2 - flight * TAU);
      const playing = s.phase === 'play';
      if (empty(i)) return;
      text(tr('pts', { n: d.scores[i] }), ...P(0.5, playing ? 0.39 : 0.9), Math.min(31, k * 0.08), cols(i)[1]);
      if (!playing) return;
      text(`${tr('shots', { n: shot, m: LAUNCH.shots })}${last ? ` · +${last.points}` : ''}`, ...P(0.5, 0.72), Math.min(20, k * 0.06), C.cream);
      text(target === undefined ? tr('shotsDone') : tr('holdRelease'), ...P(0.5, 0.86), Math.min(22, k * 0.065), C.cream);
    });
  },
  pump(d, t) {
    field('#24324a');
    for (const i of [0, 1]) withSide(i, () => {
      const size = d.size[i], red = size >= PUMP.pop[0], popped = d.popped[i], [x, y] = P(0.5, 0.48);
      // the gauge: how big, and where the red starts (the pop is somewhere in the red)
      const [gx, gTop] = P(0.9, 0.12), [, gBot] = P(0.9, 0.84), gh = gBot - gTop, at = v => gBot - gh * Math.min(1, v / PUMP.pop[1]);
      rrect(g, gx - 8, gTop, 16, gh, 8); g.fillStyle = '#00000055'; g.fill();
      g.fillStyle = '#ff6b6b66'; g.fillRect(gx - 8, gTop, 16, at(PUMP.pop[0]) - gTop);
      if (size > 0) { rrect(g, gx - 6, at(size), 12, gBot - at(size), 6); g.fillStyle = red ? '#ff6b6b' : cols(i)[0]; g.fill(); }
      g.lineWidth = 2; g.strokeStyle = C.ink; rrect(g, gx - 8, gTop, 16, gh, 8); g.stroke();
      const other = d.size[1 - i]; if (other > 0) { g.strokeStyle = cols(1 - i)[0]; g.lineWidth = 3; g.beginPath(); g.moveTo(gx - 13, at(other)); g.lineTo(gx + 13, at(other)); g.stroke(); }
      // the pump and the balloon
      const [px, py] = P(0.5, 0.9), push = d.st === 'pump' && d.at[i] > 0 && d.t - d.at[i] < 0.12 ? 1 : 0;
      g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + k * (0.06 + 0.24 * size)); g.lineTo(px, py - 14); g.stroke();
      rrect(g, px - 16, py - 14 + push * 6, 32, 24, 6); g.fillStyle = cols(i)[2]; g.fill(); g.stroke();
      if (popped) { for (let n = 0; n < 7; n++) { const a = n / 7 * TAU + 0.4; g.strokeStyle = cols(i)[0]; g.lineWidth = 5; g.beginPath(); g.moveTo(x + Math.cos(a) * k * 0.05, y + Math.sin(a) * k * 0.05); g.lineTo(x + Math.cos(a) * k * 0.12, y + Math.sin(a) * k * 0.12); g.stroke(); } }
      else balloon(x, y, k * (0.06 + 0.24 * size), red ? (Math.sin(t * 20) > 0 ? '#ff6b6b' : cols(i)[0]) : cols(i)[0], red ? Math.sin(t * 30) * size * 2 : 0);
      for (let n = 0; n < PUMP.need; n++) { const [sx2, sy2] = P(0.12 + n * 0.08, 0.94); if (n < d.wins[i]) star(g, sx2, sy2, 11, C.gold); else { circle(g, sx2, sy2, 6); g.fillStyle = '#ffffff22'; g.fill(); } }
      if (s.phase === 'play' && d.st === 'pump') {
        if (!empty(i)) text(String(Math.max(0, Math.ceil(d.timer))), ...P(0.12, 0.12), Math.min(26, k * 0.07), C.cream);
        if (!popped) cue(i, red ? tr('pumpRed') : tr('pumpCue'), red ? '#ff8a8a' : C.cream, 0.13);
      }
    });
  },
  snap(d, t) {
    field('#2e2a44');
    const turn = cardTurn, sq = Math.abs(Math.cos(turn * Math.PI / 2)) * (turn > 0.5 ? 1 : 1); void sq;
    for (const i of [0, 1]) withSide(i, () => {
      const w = k * 0.22, h = k * 0.3, flipX = calm ? 1 : Math.max(0.05, Math.abs(Math.cos(turn * Math.PI)));
      for (const [n, cx2] of [[0, 0.32], [1, 0.68]]) {
        const [x, y] = P(cx2, 0.42), face = d.cards[n];
        g.save(); g.translate(x, y); g.scale(flipX, 1);
        shadow(g, 10, 4); rrect(g, -w / 2, -h / 2, w, h, 14); g.fillStyle = C.cream; g.fill(); noShadow(g); g.lineWidth = 3; g.strokeStyle = C.ink; g.stroke();
        if (d.st === 'gap') g.globalAlpha = 0.45; // between turns the cards rest: a tap now does nothing
        if (d.st !== 'gap' || d.last) cardFace(face, 0, 0, w * 0.32, t);
        g.globalAlpha = 1;
        g.restore();
      }
      const lastMine = d.st === 'gap' && d.last?.winner === i;
      if (lastMine) { const [x, y] = P(0.5, 0.42); g.strokeStyle = C.gold; g.lineWidth = 4; rrect(g, x - k * 0.36, y - h * 0.62, k * 0.72, h * 1.24, 18); g.stroke(); }
      for (let n = 0; n < SNAP.need; n++) { const [sx2, sy2] = P(0.38 + n * 0.12, 0.9); if (n < d.wins[i]) star(g, sx2, sy2, 12, C.gold); else { circle(g, sx2, sy2, 6); g.fillStyle = '#ffffff22'; g.fill(); } }
      if (s.phase === 'play' && d.st !== 'gap') cue(i, tr('snapCue'), C.cream, 0.74);
    });
  },
  potato(d, t) {
    field('#3a2a26');
    const yOf = i => i === 0 ? 0.45 : -0.45;
    let sy;
    if (d.st === 'fly') { const from = yOf(1 - d.at), to = yOf(d.at), u = d.fly; sy = from + (to - from) * u; }
    else sy = yOf(d.at);
    for (const i of [0, 1]) withSide(i, () => {
      const [x, y] = P(0.5, 0.78), mine = d.st === 'hold' && d.at === i, fumbling = d.fumble[i] > 0;
      if (mine) { const [hx, hy] = P(0.02, 0.04); g.fillStyle = cols(i)[1] + (Math.sin(t * 14) > 0 ? '30' : '18'); g.fillRect(hx, hy, k * 0.96, k * 0.92); }
      critter(g, x, y, k * 0.1, cols(i), { happy: d.st === 'gap' && d.last === i, sad: d.st === 'gap' && d.last === 1 - i, dizzy: fumbling ? 1 : 0, squash: mine ? 0.2 + 0.2 * Math.sin(t * 20) : 0, t });
      for (let n = 0; n < POTATO.need; n++) { const [sx2, sy2] = P(0.12 + n * 0.08, 0.94); if (n < d.wins[i]) star(g, sx2, sy2, 11, C.gold); else { circle(g, sx2, sy2, 6); g.fillStyle = '#ffffff22'; g.fill(); } }
      if (s.phase === 'play' && d.st !== 'gap') cue(i, fumbling ? tr('fumble') : mine ? tr('potatoMine') : tr('potatoWait'), mine ? C.gold : '#cfd8ff', 0.2);
    });
    if (d.st !== 'gap') {
      // The throw bends sideways, never up or down, so the seed crosses the middle line exactly when the rules say it
      // does (past half way the far side owns it).
      const [x0, y] = P(0.5, sy), x = x0 + (d.st === 'fly' ? Math.sin(Math.PI * d.fly) * k * 0.12 : 0), heat = Math.min(1, d.lit / POTATO.fuse[1]), jig = calm ? 0 : Math.sin(t * (20 + heat * 30)) * heat * 4;
      seed(g, x + jig, y, k * 0.075, t * (d.st === 'fly' ? 12 : 0.6));
      g.globalAlpha = 0.35 + 0.5 * heat; g.fillStyle = '#ff8a3c'; circle(g, x + jig + k * 0.05, y - k * 0.06, 4 + 5 * heat * (0.6 + 0.4 * Math.sin(t * 30))); g.fill(); g.globalAlpha = 1;
    }
  },
};
// The font size at which a line fits `width` (the words are longer in Turkish).
function fit(str, size, width) {
  g.font = `bold ${size}px ui-rounded, 'Arial Rounded MT Bold', 'Trebuchet MS', system-ui, sans-serif`;
  const w = g.measureText(str).width; return w > width ? Math.max(12, size * width / w) : size;
}
// A cue line near the player's own edge: the rule of the moment in a few words.
function cue(i, str, color = C.cream, y = 0.9) { if (str && !empty(i)) text(str, ...P(0.5, y), fit(str, Math.min(20, k * 0.055), k * 0.86), color); }
function balloon(x, y, r, color, wob = 0) {
  g.save(); g.translate(x, y); g.rotate(wob * 0.05);
  shadow(g, 10, 4); g.beginPath(); g.ellipse(0, 0, r * 0.9, r, 0, 0, TAU); g.fillStyle = color; g.fill(); noShadow(g);
  g.lineWidth = 3; g.strokeStyle = C.ink; g.stroke();
  g.beginPath(); g.moveTo(-6, r + 6); g.lineTo(0, r - 2); g.lineTo(6, r + 6); g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = 2; g.stroke();
  g.beginPath(); g.ellipse(-r * 0.35, -r * 0.4, r * 0.16, r * 0.26, -0.5, 0, TAU); g.fillStyle = '#ffffff66'; g.fill();
  g.restore();
}
// The five card pictures in Snap: shapes and colours that differ at a glance.
function cardFace(face, x, y, r, t) {
  if (face === 0) star(g, x, y, r, C.gold);
  else if (face === 1) drop(g, x, y, r * 0.9);
  else if (face === 2) { g.save(); g.translate(x, y); g.rotate(-0.6); leafShape(0, 0, r * 2.2, r * 0.6); g.restore(); }
  else if (face === 3) { circle(g, x, y, r * 0.85); g.fillStyle = '#ff6b6b'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = C.ink; g.stroke(); }
  else { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.9, y + r * 0.75); g.lineTo(x - r * 0.9, y + r * 0.75); g.closePath(); g.fillStyle = '#5aa8ff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = C.ink; g.stroke(); }
  void t;
}

// ---------------------------------------------------------------- first-time help: one copy facing each local player
const hintFor = side => inPlay() && !practice && s.kind === 'tug' && s.duels.length === 0 && local(side);
const help = ['bottom', 'top'].map((seat, at) => hint($(`hint-${seat}`).firstElementChild, {
  kind: 'tap', key: 'duel:hint', label: tr('tapHint'),
  when: () => hintFor(flip ? 1 - at : at), // the copy at the bottom of the glass is for whoever plays there
  played: save.matches > 0,
}));

// ---------------------------------------------------------------- test hook (read-only)
window.duelState = () => {
  const sizes = [...document.querySelectorAll('button:not(.lab-notice button)')].map(b => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }).filter(v => v > 0); // hidden ones measure 0
  const d = s?.d;
  return {
    screen, paused, solo, matchNo, practice: practice ? { ...practice } : null, run: run ? { wins: run.r.wins, hearts: run.r.hearts, duels: run.r.duels, over: run.r.over, rank: run.cur?.rank ?? 0, kinds: run.r.kinds.slice() } : null, phase: s?.phase ?? null, kind: s?.kind ?? null, score: s?.score.slice() ?? null, duels: s?.duels.slice() ?? [],
    over: !!s?.over, seed: s?.seed ?? null, winner: s?.winner ?? null, timer: s?.timer ?? null, t: s?.t ?? 0, ready: ready.slice(),
    held: [0, 1].map(i => [...pointers.values()].some(p => p.side === i)), pointers: [...pointers.entries()].map(([id, p]) => ({ id, side: p.side })),
    board: { bx, cy, k, W, H }, d: d ? JSON.parse(JSON.stringify({ ...d, box: undefined })) : null,
    save: JSON.parse(JSON.stringify(save)), hint: help[0].shown, sound: save.sound, fx: fx.length, feel: feelLog().slice(-40), spoken: spoken.slice(), keys2: { desk: desk2, tap: kb2.tap, held: kb2.held, charging: kb2.chargeAt !== null }, owed: owed.length, feelSet: fset.snapshot(),
    rank: match.rank ?? null, top: save.ladder.top, deck: s?.kinds?.slice() ?? null, win: s?.win ?? null, decider: !!s?.decider, settings: set.snapshot(), banner: banner?.text ?? null,
    flip, link: link ? { state: link.f.state, role: link.f.role, me: link.me, code: link.f.code, id: link.f.go?.id ?? 0, delay: link.f.go?.delay ?? null, delayNow: link.m?.ls.delay ?? null, rtt: link.f.rtt,
      tick: link.m?.ls.tick ?? 0, mismatch: link.m?.ls.mismatch ?? null, wait: link.wait, stalls: link.stalls, peer: link.f.peer, peerReady: link.f.peerReady,
      hash: s && link.m ? stateHash(s) : null } : null,
    minTouchPx: Math.min(...sizes, s?.kind === 'memory' ? k * MEMORY.r * 2 : Infinity, s?.kind === 'hockey' ? k * HOCKEY.pad * 2 : Infinity),
  };
};

applyWords();
menu();
// A friend's link joins their room. A first visit (no match played on this phone) stops on the friend card with the room's
// code in the Join field, the recording notice and its switch beside it: Join opens the room, and a waiting host's match
// and the recorder start only after that tap (lab-7rr; before, the guest played without seeing the menu or the notice).
// host=1 (a table this player set in a club's room, today/clubroom.js): this player is the room's host and is in it at
// once, with the link to send. The tab remembers that, and host=1 leaves the address, so a copied address is a guest's
// link and never makes a second host. A reload goes straight back into the room the tab was in.
{
  const code = codeFromLink();
  if (code) {
    const tab = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} } };
    const been = !!tab.get(`kit-relay:duel:${code}`); // the seat key of kit/room.js relay()
    if (query.get('host') === '1') {
      tab.set(`duel:host:${code}`, '1'); // by room: a second table does not turn this player into the first one's guest
      const url = new URL(location.href); url.searchParams.delete('host'); history.replaceState(history.state, '', url);
    }
    linkCode = code; linkRole = tab.get(`duel:host:${code}`) || query.get('host') === '1' ? 'host' : 'guest';
    if (linkRole === 'host' || been || save.matches > 0) { openFriend(code, linkRole); if (!save.matches) showNotice(); } else invitedTo(code);
  }
}
requestAnimationFrame(frame);
