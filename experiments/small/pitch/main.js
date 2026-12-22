import { create, clone, legal, apply, xy, target, bounces, botTurn, daily, mulberry32, hashString, snapshot, DX, DY, rungTurn, RUNGS, rungOfLevel, levelOfRung, fromMoves, solve } from './sim.js';
import { t, lang, apply as applyWords, setLang, dateLabel, rungName } from './words.js';
import { PUZZLES } from './puzzles.js';
import { readJson, writeJson } from '../../kit/save.js';
import { sound, musicSwitch } from '../../kit/audio.js';
import { onLeave, isPauseKey, onControl } from '../../kit/pause.js';
import { keyBoard, keyFocus, arrow, ring } from '../../kit/keys.js';
import { playZoom } from '../../kit/zoom.js';
import { screens } from '../../kit/screens.js';
import { hint } from '../../kit/hint.js';
import { lab } from '../../kit/lab.js';
import { home, backLink } from '../../kit/home.js';
import { table, newCode, cleanCode, linkFor, codeFromLink, share } from '../../kit/room.js';
import { shareImage } from '../../kit/share.js';
import { withSrc } from '../../kit/friend.js';
import { langLabel } from '../../kit/lang.js';
import { feedback } from '../../kit/fx.js';

playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const KEY = 'pitch:v1';
const INK = ['#1d4fb8', '#c4302b'], GRAPHITE = '#4b4a47', PAPER = '#f6f1e4', GRID = '#a9c3e099';
const HUMAN_MS = 150, BOT_MS = 250, BOT_WAIT = 380, DEMO_MS = 420;
const $ = id => document.getElementById(id);
const canvas = $('c'), ctx = canvas.getContext('2d');
const loaded = readJson(KEY, null);
const save = Object.assign({ played: 0, level: 0, lossStreak: 0, wins: 0, sound: true, daily: {}, name: '' }, loaded || {});
// Another tab may have written since this one read: merge what it saved instead of writing over it (review 2026-12-07).
// A day's tries and a result only grow; counts keep the larger; settings are this tab's.
const better = (a, b) => ({ ...a, used: Math.max(Number(a.used) || 0, Number(b.used) || 0), solved: !!(a.solved || b.solved), ...(a.solved ? {} : b.solved ? { path: b.path } : {}) });
// Settings and match results also rewrite the daily records. Use the same lock for every writer.
const withSaveLock = fn => navigator.locks ? navigator.locks.request(KEY, fn) : fn();
const store = () => withSaveLock(writeSave);
function writeSave() {
  const disk = readJson(KEY, null);
  if (disk && typeof disk === 'object') {
    for (const k of ['played', 'wins']) if (Number(disk[k]) > save[k]) save[k] = Number(disk[k]);
    // The ladder is this tab's only once it has finished a match here; until then the saved place stands.
    if (!ladderMine) for (const k of ['level', 'lossStreak']) if (Number.isFinite(disk[k])) save[k] = disk[k];
    if (disk.daily && typeof disk.daily === 'object') for (const [day, r] of Object.entries(disk.daily)) {
      if (!r || typeof r !== 'object') continue;
      if (!save.daily[day]) save.daily[day] = { ...r }; else Object.assign(save.daily[day], better(save.daily[day], r)); // same object: dailyRec stays live
    }
  }
  return writeJson(KEY, save);
}
// New state since 2026-11-24, under its own key so the old save keeps its format: the ladder rung (0 to 7) and the
// puzzle book ({ <id>: { tries, solved } }). A player with an old save starts on the rung of their old level.
const MORE = 'pitch:more';
const more = Object.assign({ rung: rungOfLevel(save.level), book: {} }, readJson(MORE, null) || {});
let ladderMine = false;
const storeMore = () => {
  const disk = readJson(MORE, null), book = disk?.book;
  if (!ladderMine && Number.isInteger(disk?.rung)) more.rung = disk.rung;
  if (book && typeof book === 'object') for (const [id, r] of Object.entries(book)) {
    if (!r || typeof r !== 'object') continue;
    const mine = more.book[id];
    if (!mine) more.book[id] = { ...r };
    else { mine.tries = Math.max(Number(mine.tries) || 0, Number(r.tries) || 0); if (r.solved && !mine.solved) Object.assign(mine, { ...r, tries: mine.tries }); }
  }
  return writeJson(MORE, more);
};
// A brisk lantern bed under the table (beads lab-13r); the device-wide Music switch silences it, Sound silences all.
const snd = sound({ on: () => save.sound, music: { preset: 'lantern', bpm: 86, key: -3, volume: 0.8 } });
let mus = null;
const show = screens(['menu', 'friendCard', 'book', 'paused', 'between', 'end'], name => {
  screen = name === 'friendCard' ? 'friend' : name || 'play';
  updateRoomNotice();
});

let screen = 'menu', mode = 'demo', paused = false, clock = 0, last = performance.now();
// One match or daily round. s: sim state; seats: which players the bot plays; anim: the segment being drawn.
let s = null, seats = [false, true], level = 0, score = [0, 0], game = 0, queue = [], anim = null, botAt = -1, after = [], ended = false;
let picShown = '', picAsk = 0;
let first = false, pop = null, drag = null, today = null, dailyRec = null, attemptStart = 0, reveal = false, pictureBlob = null;
let room = null, roomSeat = null, roomSeats = [], roomGame = 0, roomSeed = 0, roomMoves = 0, roomVotes = [];
let roomNext = null, roomInviting = false, roomLag = false, roomLagTimer = 0;
// Puzzle book: the puzzle in play (index), its misses this visit; effects: the goal burst, the go-again word, a missed tap.
let puzzle = -1, misses = 0, burst = null, againPop = null, missRing = null, shakeUntil = 0;
// chain: bounces in a row this turn (2026-11-26); each one rings a step higher and the word counts them.
let chain = 0, chainSheet = null, chainMover = -1;
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };
let L = { cell: 40, ox: 0, oy: 0 }, W = innerWidth, H = innerHeight, dpr = 1, safe = { top: 0, bottom: 0 };
// Play recording for the game lab. One run is a match against the bot, a two-player match, a friend's table match
// or today's pitch. The data holds modes, levels and results only: never a name, a typed word or a table code.
const rec = home(lab('pitch', { lang }), { back: ['#menu .card', '#end .card'], lang });
mus = musicSwitch({ rec, buttons: ['musicMenu', 'musicPause'], words: on => t(on ? 'musicOn' : 'musicOff') });
let running = false;
function recStart(info) { recEnd('quit'); running = true; rec.start({ ...mus.snapshot(), ...info }); }
function recEnd(outcome) { if (!running) return; running = false; rec.end(outcome, recSummary()); }
function recSummary() { return { mode, level: mode === 'bot' ? levelOfRung(level) : level, ...(mode === 'bot' ? { rung: level } : {}), goals: score.slice(), games: game + 1, ...(mode === 'daily' && dailyRec ? { tries: dailyRec.used, solved: dailyRec.solved } : {}), ...(mode === 'puzzle' ? { puzzle: PUZZLES[puzzle]?.id, n: puzzle + 1, tries: bookRec()?.tries ?? 0, solved: !!bookRec()?.solved } : {}) }; }
const paperLayer = document.createElement('canvas'), inkLayer = document.createElement('canvas');

// ---------- drawing

function seg(rng) { return (rng() - 0.5); }
// A hand-drawn line from a to b: a slight bow and jitter seeded by the segment, drawn up to fraction t.
function wobbly(c, a, b, cell, color, t = 1, width = 2.4, key = 0) {
  const rng = mulberry32(key || hashString(`${a.x},${a.y}|${b.x},${b.y}`));
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  const bow = seg(rng) * 0.14 * cell, j = 0.035 * cell;
  const a2 = { x: a.x + seg(rng) * j, y: a.y + seg(rng) * j }, b2 = { x: b.x + seg(rng) * j, y: b.y + seg(rng) * j };
  const mid = { x: (a2.x + b2.x) / 2 + nx * bow, y: (a2.y + b2.y) / 2 + ny * bow };
  const n = 12, pts = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * t, w1 = (1 - u) ** 2, w2 = 2 * (1 - u) * u, w3 = u * u, wob = i && i < n ? seg(rng) * 0.02 * cell : 0;
    pts.push({ x: w1 * a2.x + w2 * mid.x + w3 * b2.x + nx * wob, y: w1 * a2.y + w2 * mid.y + w3 * b2.y + ny * wob });
  }
  const scale = Math.max(0.8, cell / 42);
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = color;
  const base = c.globalAlpha;
  for (const [alpha, w, off] of [[0.92, width * scale * (0.9 + rng() * 0.25), 0], [0.35, width * scale * 0.55, 0.6 * scale]]) {
    c.globalAlpha = alpha * base; c.lineWidth = w; c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x + off, p.y - off) : c.moveTo(p.x + off, p.y - off)));
    c.stroke();
  }
  c.globalAlpha = base;
  return pts[pts.length - 1];
}
const at = (lay, x, y) => ({ x: lay.ox + x * lay.cell, y: lay.oy + y * lay.cell });
const pxy = (lay, st, p) => { const q = xy(st, p); return at(lay, q.x, q.y); };
const viewSign = () => mode === 'table' && roomSeat === 1 ? -1 : 1;
function viewPoint(p, lay = L, st = s) {
  if (viewSign() === 1) return p;
  return { x: 2 * lay.ox + st.w * lay.cell - p.x, y: 2 * lay.oy + st.h * lay.cell - p.y };
}
const viewBall = p => viewPoint(pxy(L, s, p));
function orient(c, lay = L, st = s) {
  if (viewSign() === 1) return;
  c.translate(2 * lay.ox + st.w * lay.cell, 2 * lay.oy + st.h * lay.cell);
  c.scale(-1, -1);
}

function drawPaper(c, w, h, lay, seed = 7) {
  c.fillStyle = PAPER; c.fillRect(0, 0, w, h);
  const rng = mulberry32(seed);
  for (let i = 0; i < (w * h) / 90; i++) {
    c.fillStyle = rng() < 0.5 ? '#8a7a5a' : '#ffffff'; c.globalAlpha = 0.04 + rng() * 0.05;
    c.fillRect(rng() * w, rng() * h, 1 + rng() * 1.5, 1 + rng() * 1.5);
  }
  c.globalAlpha = 1; c.strokeStyle = GRID; c.lineWidth = 1;
  const cell = lay.cell;
  c.beginPath();
  for (let x = lay.ox - Math.ceil(lay.ox / cell) * cell; x <= w; x += cell) { c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, h); }
  for (let y = lay.oy - Math.ceil(lay.oy / cell) * cell; y <= h; y += cell) { c.moveTo(0, Math.round(y) + 0.5); c.lineTo(w, Math.round(y) + 0.5); }
  c.stroke();
}
// The pitch in pencil: boundary, goal nets, a faint halfway line and centre circle, then every settled segment in ink.
function drawPitch(c, lay, st, upto = st.log.length, extra = [], from = 0) {
  const { w, h } = st, m = w / 2, cell = lay.cell, P = (x, y) => at(lay, x, y);
  c.save();
  c.globalAlpha = 0.28; c.strokeStyle = GRAPHITE; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(P(0, h / 2).x, P(0, h / 2).y); c.lineTo(P(w, h / 2).x, P(w, h / 2).y); c.stroke();
  c.beginPath(); c.arc(P(m, h / 2).x, P(m, h / 2).y, cell * 1.1, 0, Math.PI * 2); c.stroke();
  for (const [y0, y1] of [[-1, 0], [h, h + 1]]) {
    c.beginPath();
    for (let k = -2; k <= 4; k++) {
      const a = P(m - 1 + k * 0.5, y0), b = P(m - 1 + k * 0.5 + 1, y1);
      const ax = Math.max(P(m - 1, 0).x, Math.min(P(m + 1, 0).x, a.x)), bx = Math.max(P(m - 1, 0).x, Math.min(P(m + 1, 0).x, b.x));
      c.moveTo(ax, a.y + (ax - a.x)); c.lineTo(bx, b.y - (b.x - bx));
    }
    c.stroke();
  }
  c.restore();
  const walls = [[[m - 1, 0], [0, 0], [0, h], [m - 1, h], [m - 1, h + 1], [m + 1, h + 1], [m + 1, h], [w, h], [w, 0], [m + 1, 0], [m + 1, -1], [m - 1, -1], [m - 1, 0]]];
  for (const poly of walls) for (let i = 1; i < poly.length; i++) {
    const a = P(...poly[i - 1]), b = P(...poly[i]), steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / cell / 2));
    for (let k = 0; k < steps; k++) {
      const f0 = k / steps, f1 = (k + 1) / steps;
      wobbly(c, { x: a.x + (b.x - a.x) * f0, y: a.y + (b.y - a.y) * f0 }, { x: a.x + (b.x - a.x) * f1, y: a.y + (b.y - a.y) * f1 }, cell * 0.5, GRAPHITE, 1, 2.6, hashString(`w${i},${k},${poly[i]}`));
    }
  }
  for (let i = from; i < upto; i++) drawSeg(c, lay, st, i);
  for (const [from, to] of extra) {
    c.setLineDash([cell * 0.12, cell * 0.1]);
    wobbly(c, pxy(lay, st, from), pxy(lay, st, to), cell, GRAPHITE, 1, 2);
    c.setLineDash([]);
  }
}
// One settled segment. The setup of a daily or a puzzle (before attemptStart) is paler, so the player's own chain stands out.
function drawSeg(c, lay, st, i) {
  const [a, b, player] = st.log[i];
  if (setupInk() && i < attemptStart) c.globalAlpha = 0.42;
  wobbly(c, pxy(lay, st, a), pxy(lay, st, b), lay.cell, INK[player], 1, setupInk() && i < attemptStart ? 2 : 2.4);
  c.globalAlpha = 1;
}
const setupInk = () => mode === 'daily' || mode === 'puzzle';
function drawRoomGoals(c, lay, st) {
  for (const [seat, y] of [[0, st.h + 1], [1, -1]]) {
    wobbly(c, at(lay, st.w / 2 - 1, y), at(lay, st.w / 2 + 1, y), lay.cell, INK[seat]);
  }
}
const ballRadius = cell => Math.min(cell * 0.4, Math.max(6, cell * 0.2));
function drawBall(c, p, cell) {
  const r = ballRadius(cell);
  c.fillStyle = '#26262a22'; c.beginPath(); c.ellipse(p.x + 1.5, p.y + r * 0.8, r * 0.9, r * 0.35, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#fffefa'; c.strokeStyle = '#26262a'; c.lineWidth = 1.8;
  c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill(); c.stroke();
  c.fillStyle = '#26262a'; c.beginPath();
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 0.4; c[i ? 'lineTo' : 'moveTo'](p.x + Math.cos(a) * r * 0.42, p.y + Math.sin(a) * r * 0.42); }
  c.fill();
}
// A small coil beside a point: landing there means go again.
function drawSpring(c, p, cell, color, lift = 0) {
  const x = p.x + cell * 0.24, y0 = p.y - cell * 0.08, hgt = cell * (0.36 + lift), wdt = cell * 0.09;
  c.strokeStyle = color; c.lineWidth = Math.max(1.4, cell / 26); c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y0);
  for (let i = 1; i <= 6; i++) c.lineTo(x + (i % 2 ? wdt : -wdt), y0 - (hgt * i) / 6);
  c.lineTo(x, y0 - hgt - cell * 0.04); c.stroke();
}

function layout() {
  W = innerWidth; H = innerHeight; dpr = Math.min(3, devicePixelRatio || 1);
  const probe = getComputedStyle($('probe'));
  safe = { top: parseFloat(probe.paddingTop) || 0, bottom: parseFloat(probe.paddingBottom) || 0 };
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const st = s || create(8, 10), top = safe.top + (mode === 'table' ? 128 : 64), bottom = safe.bottom + (mode === 'table' ? 72 : 60) + keysHeight, availH = H - top - bottom;
  const cell = Math.max(0, Math.floor(Math.min((W - 48) / st.w, availH / (st.h + 2), 64)));
  L = { cell, ox: Math.round((W - st.w * cell) / 2), oy: Math.round(top + (availH - (st.h + 2) * cell) / 2 + cell) };
  $('sizeNote').hidden = cell > 0;
  if (!cell) { drag = null; return; } // Never enter the grid loops without a positive step.
  for (const layer of [paperLayer, inkLayer]) { layer.width = canvas.width; layer.height = canvas.height; }
  const pc = paperLayer.getContext('2d'); pc.setTransform(dpr, 0, 0, dpr, 0, 0); drawPaper(pc, W, H, L);
  redrawInk();
}
// Draw one just-settled segment onto the ink layer, instead of redrawing every line (a full redraw took up to 19 ms).
function inkOne(i) {
  if (!L.cell) return;
  const c = inkLayer.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.save(); orient(c); drawSeg(c, L, s, i); c.restore();
  inked = i + 1;
}
let inked = 0;
function redrawInk() {
  if (!L.cell) return;
  const c = inkLayer.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, inkLayer.width, inkLayer.height); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!s) return;
  c.save();
  orient(c);
  inked = s.log.length - (anim ? 1 : 0);
  drawPitch(c, L, s, inked, reveal ? revealSegs() : []);
  if (mode === 'table') drawRoomGoals(c, L, s);
  c.restore();
}

function frame(now) {
  const dt = Math.min(now - last, 100); last = now;
  if (!paused || mode === 'table') { clock += dt; step(); }
  render();
  requestAnimationFrame(frame);
}
function render() {
  if (!L.cell) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(paperLayer, 0, 0); ctx.drawImage(inkLayer, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!s) return;
  let ball = viewBall(s.ball);
  if (anim) {
    const t = Math.min(1, (clock - anim.start) / anim.dur), ease = 1 - (1 - t) ** 2;
    ctx.save();
    orient(ctx);
    ball = viewPoint(wobbly(ctx, pxy(L, s, anim.from), pxy(L, s, anim.to), L.cell, INK[anim.player], ease));
    ctx.restore();
  }
  if (canTap() && !anim) drawAim();
  if (canTap() && !anim) {
    const color = INK[s.turn], pulse = 0.5 + 0.5 * Math.sin(clock / 260);
    let aim = -1;
    if (drag && drag.moved) aim = aimFrom(drag.x - ball.x, drag.y - ball.y);
    for (const d of legal(s)) {
      const p = viewBall(target(s, d)), r = L.cell * (0.13 + 0.05 * pulse);
      ctx.globalAlpha = d === aim ? 0.9 : 0.25 + 0.3 * pulse; ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(p.x, p.y, d === aim ? L.cell * 0.2 : r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      if (bounces(s, target(s, d)) && xy(s, target(s, d)).y >= 0 && xy(s, target(s, d)).y <= s.h) drawSpring(ctx, p, L.cell, color, 0.06 * pulse);
    }
    if (drag && drag.moved && aim >= 0) {
      const p = viewBall(target(s, aim));
      ctx.globalAlpha = 0.35; ctx.setLineDash([4, 5]); ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ball.x, ball.y); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
  }
  if (pop && clock - pop.t < 420) {
    const k = (clock - pop.t) / 420;
    ctx.globalAlpha = 1 - k; drawSpring(ctx, pop.p, L.cell * (1 + k * 0.6), pop.color, 0.2 * Math.sin(k * Math.PI)); ctx.globalAlpha = 1;
  }
  drawEffects(ball);
  drawBall(ctx, ball, L.cell);
}
// The goal the player to move attacks glows in their ink; on the very first match, chevrons and words point at it
// until the first goal (2026-11-26: a cold player did not know which way to go).
function drawAim() {
  if (mode === 'table') return; // the friend table already marks each seat's own goal in its ink
  const p = s.turn, top = p === 0, gx = s.w / 2 - 1, pulse = 0.5 + 0.5 * Math.sin(clock / 300);
  ctx.save(); orient(ctx);
  const a = at(L, gx, top ? -1 : s.h), b = at(L, gx + 2, top ? 0 : s.h + 1);
  ctx.globalAlpha = 0.07 + 0.07 * pulse; ctx.fillStyle = INK[p]; ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  // Only the back edge scores. The open mouth is still in play.
  ctx.globalAlpha = 0.8; ctx.fillRect(a.x, (top ? a.y : b.y) - 1.5, b.x - a.x, 3);
  ctx.globalAlpha = 1; ctx.restore();
  if (!(first && score[0] + score[1] === 0 && s.log.length < 12)) return;
  const mouth = viewPoint(at(L, s.w / 2, top ? 0 : s.h)), dir = viewPoint(at(L, s.w / 2, top ? 1 : s.h - 1)).y > mouth.y ? 1 : -1;
  ctx.strokeStyle = INK[p]; ctx.lineWidth = Math.max(2, L.cell / 18); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const k = ((clock / 900 + i / 3) % 1), y = mouth.y + dir * L.cell * (1.6 - 1.2 * k), w = L.cell * 0.28;
    ctx.globalAlpha = Math.sin(k * Math.PI) * 0.7;
    ctx.beginPath(); ctx.moveTo(mouth.x - w, y + dir * w * 0.7); ctx.lineTo(mouth.x, y); ctx.lineTo(mouth.x + w, y + dir * w * 0.7); ctx.stroke();
  }
  ctx.globalAlpha = 0.85; ctx.fillStyle = INK[p]; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(L.cell * 0.42)}px ${handFont()}`;
  const label = t('scoreHere'), y = mouth.y - dir * L.cell * 0.5;
  ctx.strokeStyle = PAPER; ctx.strokeText(label, mouth.x, y, W - 16);
  ctx.fillText(label, mouth.x, y, W - 16);
  ctx.globalAlpha = 1;
}
// Motion that answers every action: a goal bursts pencil strokes from the ball and shakes the paper, a bounce says
// "again!", and a tap that hits no point leaves a ring where the finger was.
function drawEffects(ball) {
  if (againPop && clock - againPop.t < 700) {
    const k = (clock - againPop.t) / 700;
    ctx.globalAlpha = 1 - k * k; ctx.fillStyle = againPop.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(L.cell * (0.5 + 0.06 * Math.min(4, againPop.n - 1)))}px ${handFont()}`;
    ctx.fillText(againPop.n > 1 ? t('againN', { n: againPop.n }) : t('again'), againPop.p.x, againPop.p.y - L.cell * (0.45 + 0.6 * k));
    ctx.globalAlpha = 1;
  }
  if (keyFocus(canvas) && canTap() && legal(s).includes(keyDir)) { const p = viewBall(target(s, keyDir)); ring(ctx, p.x, p.y, Math.max(14, L.cell * 0.4)); }
  if (missRing && clock - missRing.t < 380) {
    const k = (clock - missRing.t) / 380;
    ctx.globalAlpha = 0.5 * (1 - k); ctx.strokeStyle = GRAPHITE; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(missRing.x, missRing.y, 10 + 18 * k, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (burst && clock - burst.t < 900) {
    const k = (clock - burst.t) / 900, ease = 1 - (1 - k) ** 3;
    ctx.strokeStyle = burst.color; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2, L.cell / 18);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + burst.spin, r0 = L.cell * (0.3 + 1.6 * ease), r1 = r0 + L.cell * 0.35 * (1 - k);
      ctx.globalAlpha = 1 - k;
      ctx.beginPath(); ctx.moveTo(burst.p.x + Math.cos(a) * r0, burst.p.y + Math.sin(a) * r0); ctx.lineTo(burst.p.x + Math.cos(a) * r1, burst.p.y + Math.sin(a) * r1); ctx.stroke();
    }
    ctx.globalAlpha = 0.35 * (1 - k); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(burst.p.x, burst.p.y, L.cell * (0.4 + 2.2 * ease), 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
const handFont = () => getComputedStyle(document.documentElement).getPropertyValue('--hand');
// Every sound and every motion goes through fx() (kit/fx.js), so the check can see that each action answered.
// Pitch keeps its own bump: its pulses are per element (the turn pill keeps its centring, the paper shakes).
const { fx, log: fxLog } = feedback({ canSound: () => canSound() });
function bump(sel) { const el = document.querySelector(sel); if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

// ---------- game flow

const isBot = p => mode === 'demo' || (mode === 'bot' && seats[p]);
const canSound = () => mode !== 'demo' && (mode !== 'table' || (!paused && snd.ctx));
function busy() { return !!anim || queue.length > 0 || paused || screen !== 'play' || ended; }
// A player may tap again while their own bounce is still being drawn; that line is finished at once.
function canTap() {
  return !!s && L.cell > 0 && mode !== 'demo' && !paused && screen === 'play' && !ended && !queue.length && s.winner < 0 && !isBot(s.turn)
    && ((mode !== 'daily' && mode !== 'puzzle') || s.turn === 0) && (!anim || anim.player === s.turn)
    && (mode !== 'table' || (roomSeat === s.turn && room.status === 'live' && !room.waiting && !!roomSeats[1 - roomSeat]));
}
function later(ms, fn) { after.push({ at: clock + ms, fn }); }

function step() {
  for (const job of after.filter(j => clock >= j.at)) { after.splice(after.indexOf(job), 1); job.fn(); }
  if (!s) return;
  if (anim && clock >= anim.start + anim.dur) settle();
  if (!anim && queue.length && clock >= botAt) startSegment(queue.shift(), mode === 'demo' ? DEMO_MS : BOT_MS);
  if (!anim && !queue.length && !ended && s.winner < 0 && isBot(s.turn) && (screen === 'play' || mode === 'demo')) {
    if (botAt < 0) botAt = clock + (mode === 'demo' ? DEMO_MS : BOT_WAIT);
    else if (clock >= botAt) {
      const rng = mulberry32(hashString(`${game}:${s.log.length}:${clock | 0}`));
      queue = (mode === 'demo' ? botTurn(s, 1, rng) : rungTurn(s, level, rng)) || [];
    }
  }
}
function startSegment(d, dur) {
  if (mode !== 'daily') return drawSegment(d, dur);
  const sheet = s, length = s.log.length;
  return withSaveLock(() => {
    if (s !== sheet || s.log.length !== length || mode !== 'daily' || !canTap()) return;
    const active = readJson(CHAIN);
    if (active?.date > today.date) return toMenu();
    if (!currentAttempt(active)) return loadAttempt();
    drawSegment(d, dur);
  });
}
function drawSegment(d, dur) {
  if (anim) settle();
  const from = s.ball, player = s.turn, to = target(s, d), wasBounce = bounces(s, to);
  // A chain belongs to one turn on one sheet: a new sheet (restart, next goal, puzzle) or a new mover starts it again.
  if (s !== chainSheet || player !== chainMover) chain = 0;
  chainSheet = s; chainMover = player;
  apply(s, d);
  anim = { from, to, player, start: clock, dur, bounce: wasBounce && s.winner < 0 };
  if (inked !== s.log.length - 1) redrawInk();
  fx(isBot(player) ? 'botDraw' : 'draw', () => scratch(dur));
  if (mode === 'daily') saveChain(d);
  if (mode !== 'demo' && !isBot(player)) help.done();
  if (mode === 'puzzle' && s.log.length === attemptStart + 1) { bookRec().tries++; storeMore(); }
  if (mode !== 'demo' && s.winner < 0) updateHud();
}
function settle() {
  const a = anim; anim = null;
  if (inked === s.log.length - 1) inkOne(inked); else redrawInk();
  botAt = queue.length ? clock + 40 : -1;
  if (a.bounce) {
    pop = { p: viewBall(a.to), t: clock, color: INK[a.player] };
    // Go again: the word rises from the ball with two rising notes, so a bounce is never missed.
    chain++;
    againPop = { p: viewBall(a.to), t: clock, color: INK[a.player], n: chain };
    const up = 2 ** (Math.min(chain - 1, 7) * 2 / 12);
    fx('again', () => { snd.tone(480 * up, 0.14, 0.05, 'triangle', 420); setTimeout(() => snd.tone(720 * up, 0.12, 0.04, 'triangle', 300), 90); }, () => { if (!isBot(a.player)) buzz(8 + 4 * Math.min(chain, 5)); });
  } else chain = 0;
  if (s.winner >= 0) { againPop = null; return gameOver(); }
  if ((mode === 'daily' || mode === 'puzzle') && s.turn !== 0) return mode === 'daily' ? dailyMiss() : puzzleMiss();
  if (!a.bounce && canTap()) fx('yourTurn', () => snd.tone(880, 0.06, 0.035, 'sine'), () => bump('#turn'));
  updateHud();
}
function scratch(dur) {
  snd.noise(Math.min(0.09, dur / 1000), 0.05, 3400);
  setTimeout(() => snd.noise(dur / 1400, 0.035, 2600), dur * 0.4);
}

function kickOff() {
  const size = mode === 'bot' && first ? [6, 8] : [8, 10];
  s = create(size[0], size[1], game % 2);
  anim = null; queue = []; botAt = -1; ended = false; pop = null; reveal = false;
  layout(); updateHud();
}
function startMatch(m) {
  recEnd('quit');
  snd.unlock();
  mode = m; score = [0, 0]; game = 0; after = []; paused = false;
  first = m === 'bot' && save.played === 0;
  // In a bot match `level` is the ladder rung (0 to 7).
  level = m === 'bot' ? (first ? 0 : more.rung) : 0;
  seats = [false, m === 'bot'];
  show(null); $('hud').classList.add('on'); $('turn').classList.add('on');
  recStart({ mode: m, level: m === 'bot' ? levelOfRung(level) : level, rung: m === 'bot' ? level : undefined, first });
  kickOff();
}
function gameOver() {
  ended = true;
  const scorer = s.winner, how = s.how;
  if (mode === 'demo') { later(2200, () => { game++; kickOff(); }); return; }
  if (how !== 'stuck') goalBurst(scorer);
  if (mode === 'daily') return dailyEnd();
  if (mode === 'puzzle') return puzzleEnd();
  if (mode !== 'table') score[scorer]++;
  // The deciding point of a bot match is saved now, before the end card: Menu in the pause between used to drop it as a quit.
  if (mode === 'bot' && Math.max(...score) >= 2) botResult();
  rec.event('goal', { by: mode === 'table' ? (scorer === roomSeat ? 'you' : 'friend') : scorer, how });
  if (how === 'stuck') fx('stuck', () => snd.tone(196, 0.4, 0.08, 'sine', -60), () => bump('#c'));
  else if (how === 'own') fx('ownGoal', () => { snd.tone(392, 0.3, 0.08, 'sawtooth', -120); snd.noise(0.25, 0.05, 900); });
  else fx('goal', cheer, () => { if (mode === 'bot' && scorer === 0) buzz([40, 50, 90]); });
  toast(t(how === 'stuck' ? 'stuck' : how === 'own' ? 'ownGoal' : 'goal'), INK[scorer]);
  updateHud();
  later(1200, () => {
    if (Math.max(...score) >= 2) return matchOver();
    if (mode === 'table') return showRoomSheet();
    const names = playerNames(), lead = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
    const lines = { a: Math.max(...score), b: Math.min(...score) };
    $('betweenTitle').textContent = lead < 0 ? t('allSquare') : mode === 'bot' && lead === 0 ? t('leadYou', lines) : t('leadName', { name: names[lead], ...lines });
    $('betweenTitle').style.color = lead < 0 ? '' : INK[lead];
    const stuckKey = mode === 'bot' ? (scorer === 0 ? 'stuckBot' : 'stuckYou') : 'stuckName';
    $('betweenLine').textContent = how === 'stuck' ? t(stuckKey, { name: names[1 - scorer] }) : t(how === 'own' ? 'ownGoalLine' : 'firstToTwo');
    show('between');
  });
}
function cheer() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => snd.tone(f, 0.22, 0.09, 'triangle'), i * 110)); snd.noise(0.5, 0.03, 5200); }
// The ball hits the net: strokes burst from it and the paper shakes for a moment.
function goalBurst(scorer) {
  burst = { p: viewBall(s.ball), t: clock, color: INK[scorer], spin: (s.log.length % 7) * 0.4 };
  bump('#c');
}
function matchOver() {
  const winner = score[0] > score[1] ? 0 : 1, names = playerNames();
  let line = '', nextLabel = t('rematch');
  if (mode === 'bot') {
    const was = botResult();
    if (more.rung !== was) nextLabel = t('playLevel', { level: rungName(more.rung) }); // the button starts this bot, so it is no rematch
    line = more.rung !== was ? t('nextUp', { level: rungName(more.rung) }) : t('nextUpAgain', { level: rungName(more.rung) });
    if (first) line = t(winner === 0 ? 'nowFullPitchRung' : 'nextFullPitch');
    fx(more.rung > was ? 'levelUp' : more.rung < was ? 'levelDown' : 'matchEnd', () => (winner === 0 ? [659, 880] : [330, 262]).forEach((f, i) => setTimeout(() => snd.tone(f, 0.18, 0.06, 'triangle'), 700 + i * 140)));
    $('endTitle').textContent = t(winner === 0 ? 'youWin' : 'botWins');
  } else if (mode === 'table') {
    $('endTitle').textContent = winner === roomSeat ? t('youWin') : t('nameWins', { name: names[winner] });
  } else {
    $('endTitle').textContent = t('nameWins', { name: names[winner] });
    line = t('passPhone');
  }
  $('endTitle').style.color = INK[winner];
  $('endLine').textContent = line;
  $('again').textContent = nextLabel;
  $('again').disabled = false;
  $('again').parentElement.hidden = false;
  recEnd(mode === 'two' ? 'finished' : winner === (mode === 'table' ? roomSeat : 0) ? 'won' : 'lost');
  showEnd(`${score[0]} – ${score[1]}`);
  if (mode === 'table') updateRoomEnd();
}
// Saves a finished bot match once (ladder, counts, the recorded run) and gives the rung it was played on.
let botSaved = null;
function botResult() {
  if (botSaved?.s === s) return botSaved.was;
  const winner = score[0] > score[1] ? 0 : 1, was = level;
  matchRung = level; ladderMine = true;
  save.played++;
  // A win climbs one rung of the ladder; two losses in a row step down one. The old `level` follows the rung.
  if (winner === 0) { save.wins++; more.rung = Math.min(RUNGS - 1, level + 1); save.lossStreak = 0; }
  else { more.rung = level; save.lossStreak++; if (save.lossStreak >= 2) { more.rung = Math.max(0, level - 1); save.lossStreak = 0; } }
  save.level = levelOfRung(more.rung);
  store(); storeMore();
  recEnd(winner === 0 ? 'won' : 'lost');
  botSaved = { s, was };
  return was;
}
function playerNames() {
  if (mode === 'table') return [roomSeats[0]?.n ?? t('blue'), roomSeats[1]?.n ?? t('red')];
  return mode === 'bot' ? [t('you'), t('theBot')] : [t('blue'), t('red')];
}

// ---------- friends' tables

function friendCard() {
  $('friendName').value = save.name;
  $('joinCode').value = '';
  $('friendEntry').hidden = false;
  $('roomInvite').hidden = true;
  $('roomLinkField').hidden = true;
  show('friendCard');
}
function openRoom(code, inviting) {
  roomInviting = inviting;
  roomSeat = null; roomSeats = [];
  mode = 'table';
  document.body.classList.add('table');
  setPauseLabel();
  $('friendEntry').hidden = true;
  $('roomInvite').hidden = !inviting;
  $('roomCode').textContent = code;
  $('roomLink').value = linkFor(code);
  $('roomLinkField').hidden = true;
  $('shareLink').textContent = t('shareLink');
  show('friendCard');
  const url = new URL(location.href);
  url.searchParams.set('room', code);
  history.replaceState(null, '', url);
  room ??= table({
    game: 'pitch', version: 1, Socket: window.__pitchSocket ?? window.WebSocket, name: () => save.name,
    onState: receiveRoomState, onMove: receiveRoomMove, onSeats: receiveRoomSeats,
    onGame: ({ game, seed }) => receiveRoomState({ seat: roomSeat, game, seed, seats: roomSeats, log: [], again: [] }),
    onAgain: recordRoomVote, onStatus: () => { watchRoomLag(); updateRoomView(); },
  });
  room.open(code);
}
function leaveRoom() {
  room.leave();
  roomNext = null;
  clearTimeout(roomLagTimer);
  roomLag = false;
  document.body.classList.remove('table');
  setPauseLabel();
  const url = new URL(location.href);
  url.searchParams.delete('room');
  history.replaceState(null, '', url);
}
function newRoomSheet() {
  return create(8, 10, (roomSeed + score[0] + score[1]) % 2);
}
function recordRoomPoint(st) {
  score[st.winner]++;
  return score[st.winner] < 2 ? newRoomSheet() : null;
}
function validRoomMove(st, seat, ints) {
  return st?.turn === seat && ints.length === 1 && legal(st).includes(ints[0]);
}
function receiveRoomState(state) {
  roomSeat = state.seat; roomSeats = state.seats; roomSeed = state.seed; roomGame = state.game;
  roomMoves = state.log.length; roomVotes = state.again.slice();
  score = [0, 0]; roomNext = null;
  s = newRoomSheet();
  for (const [seat, ...ints] of state.log) {
    if (!validRoomMove(s, seat, ints)) continue;
    apply(s, ints[0]);
    if (s.winner >= 0) s = recordRoomPoint(s) ?? s;
  }
  resetRoomDrawing();
  receiveRoomSeats(roomSeats);
  if (ended) matchOver();
  watchRoomLag();
}
function resetRoomDrawing() {
  anim = null; queue = []; after = []; pop = null; drag = null; reveal = false;
  ended = s.winner >= 0;
  clearToast();
  layout();
}
function showRoomSheet() {
  s = roomNext; roomNext = null;
  resetRoomDrawing();
  updateHud();
}
function receiveRoomMove(seat, ints, index) {
  roomMoves = index + 1;
  watchRoomLag();
  if (roomSeat === null || !validRoomMove(roomNext ?? s, seat, ints)) return;
  if (roomNext) showRoomSheet();
  startSegment(ints[0], HUMAN_MS);
  if (s.winner >= 0) {
    roomNext = recordRoomPoint(s);
    updateHud();
  }
}
function receiveRoomSeats(nextSeats) {
  roomSeats = nextSeats;
  if (roomSeat === null) return;
  if (screen === 'friend') $('roomInvite').hidden = !!roomSeats[1 - roomSeat];
  if (roomSeats.every(Boolean) && (screen === 'friend' || (screen === 'end' && !ended))) {
    $('hud').classList.add('on'); $('turn').classList.add('on');
    show(null);
    rec.event('table-joined', { seat: roomSeat, rematch: screen === 'end' });
    if (!ended) recStart({ mode: 'table', seat: roomSeat }); // a reload of a finished table shows its result, not a new match
  }
  updateRoomView();
}
function watchRoomLag() {
  if (!room?.waiting) {
    clearTimeout(roomLagTimer);
    roomLagTimer = 0;
    roomLag = false;
  } else if (!roomLagTimer) {
    roomLagTimer = setTimeout(() => {
      roomLag = room.waiting;
      updateRoomNotice();
    }, 600);
  }
  updateRoomNotice();
}
function roomMessage() {
  switch (room?.status) {
    case 'connecting': return t(roomInviting ? 'waitingFriend' : 'connecting');
    case 'waiting': return t('reconnecting');
    case 'full': return t('tableFull');
    case 'version': return t('reloadVersion');
    case 'closed': return t('tableClosed');
    case 'live': {
      const friend = roomSeats[1 - roomSeat];
      if (!friend) return t('waitingFriend');
      const messages = [];
      if (!friend.on) messages.push(t('friendDropped', { name: friend.n }));
      if (roomLag) messages.push(t('sendingMove'));
      return messages.join(' ');
    }
    default: return '';
  }
}
function updateRoomNotice() {
  const message = mode === 'table' ? roomMessage() : '';
  for (const [id, visible] of [['lobbyStatus', screen === 'friend'], ['roomStatus', screen === 'play'], ['roomEndStatus', screen === 'end']]) {
    const el = $(id);
    if (el.textContent !== message && visible) el.textContent = message;
    el.hidden = !visible || !message;
  }
}
function updateRoomView() {
  if (roomSeat !== null) updateHud();
  updateRoomNotice();
  if (screen === 'end') updateRoomEnd();
}
function recordRoomVote(seat) {
  if (!roomVotes.includes(seat)) roomVotes.push(seat);
  if (screen === 'end') updateRoomEnd();
}
function updateRoomEnd() {
  const friend = playerNames()[1 - roomSeat], voted = roomVotes.includes(roomSeat);
  $('endLine').textContent = voted ? t('waitingFor', { name: friend }) : roomVotes.includes(1 - roomSeat) ? t('wantsRematch', { name: friend }) : '';
  $('again').disabled = voted || room.status !== 'live';
}

// ---------- daily

// Only a live rebound can continue an already charged try. Save before the ink settles.
const CHAIN = 'pitch:chain';
let dailyDirs = [], attemptUsed = 0, localOnly = false;
function currentAttempt(active) {
  const disk = readJson(KEY)?.daily?.[today.date];
  if (disk?.solved || dailyRec.solved || dailyRec.used !== attemptUsed || disk?.used > attemptUsed) return false;
  if (!dailyDirs.length) return !readChain(active);
  // Fully blocked storage still permits play in memory. A charged try always needs its saved prefix.
  if (localOnly) return (disk?.used ?? 0) < attemptUsed && !active;
  return disk?.used === attemptUsed && active?.date === today.date && active.used === attemptUsed
    && Array.isArray(active.dirs) && active.dirs.length === dailyDirs.length && dailyDirs.every((d, i) => active.dirs[i] === d);
}
function saveChain(d) {
  const first = !dailyDirs.length;
  if (first) attemptUsed = ++dailyRec.used;
  // Save the goal as soon as the sim accepts it, before the ink settles.
  if (s.winner === 0 && s.how === 'goal') {
    dailyRec.solved = true;
    dailyRec.path = s.log.slice(attemptStart).map(e => [e[0], e[1]]);
  }
  if ((first || dailyRec.solved) && !writeSave()) localOnly = true;
  const rebound = s.winner < 0 && s.turn === 0;
  if (rebound) dailyDirs.push(d);
  if (rebound ? localOnly : first) return;
  const next = rebound ? { date: today.date, used: attemptUsed, dirs: dailyDirs } : null;
  if (writeJson(CHAIN, next)) return;
  // A full disk can still allow removal. Retry the longer chain once without the stale prefix.
  try { localStorage.removeItem(CHAIN); } catch { /* storage blocked */ }
  if (next && !writeJson(CHAIN, next)) loadAttempt();
}
function readChain(active = readJson(CHAIN)) {
  if (active?.date !== today.date || active.used !== dailyRec.used || ![1, 2, 3].includes(active.used)) return null;
  if (!Array.isArray(active.dirs) || !active.dirs.length) return null;
  const state = clone(today.state);
  for (const d of active.dirs) {
    if (!legal(state).includes(d)) return null;
    apply(state, d);
    if (state.winner >= 0 || state.turn !== 0) return null;
  }
  return { state, dirs: active.dirs };
}

function utcDate() {
  const q = new URLSearchParams(location.search).get('date');
  return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : new Date().toISOString().slice(0, 10);
}
function startDaily() {
  recEnd('quit');
  snd.unlock();
  return withSaveLock(() => {
    if (screen !== 'menu') return;
    loadAttempt();
  });
}
function loadAttempt() {
  const date = utcDate();
  if (!today || today.date !== date) today = daily(date);
  dailyRec = save.daily[date] || (save.daily[date] = { used: 0, solved: false });
  const disk = readJson(KEY)?.daily?.[date];
  if (disk) Object.assign(dailyRec, better(dailyRec, disk));
  mode = 'daily'; after = []; paused = false; game = 0;
  show(null); $('hud').classList.add('on'); $('turn').classList.add('on');
  const active = dailyRec.solved ? null : readChain();
  if (dailyRec.solved || (dailyRec.used >= 3 && !active)) return dailyResult();
  recStart({ mode: 'daily', triesUsed: dailyRec.used });
  resetAttempt(active);
}
function resetAttempt(active) {
  s = active?.state ?? clone(today.state); attemptStart = today.state.log.length;
  dailyDirs = active?.dirs ?? [];
  attemptUsed = dailyRec.used; localOnly = false;
  chain = dailyDirs.length; chainSheet = s; chainMover = s.turn;
  anim = null; queue = []; botAt = -1; ended = false; reveal = false; pop = null;
  layout(); updateHud();
}
function dailyMiss() {
  ended = true; fx('miss', () => snd.tone(196, 0.3, 0.06, 'sine', -40), () => bump('#c'));
  toast(t(dailyRec.used >= 3 ? 'noMoreTries' : 'notThisTime'), INK[1]);
  updateHud();
  later(1300, () => (dailyRec.used >= 3 ? dailyResult() : (fx('reset', () => snd.noise(0.12, 0.04, 2200)), resetAttempt())));
}
function dailyEnd() {
  if (s.winner === 0 && s.how === 'goal') {
    if (localOnly) store();
    fx('goal', cheer);
    toast(t('goal'), INK[0]); updateHud();
    later(1200, dailyResult);
  } else dailyMiss();
}
function revealSegs() {
  const src = revealSource(), t = clone(src.state), out = [];
  for (const d of src.solution) { const from = t.ball; apply(t, d); out.push([from, t.ball]); }
  return out;
}
const revealSource = () => (mode === 'puzzle' ? { state: puzzleState(), solution: solve(puzzleState(), 7) } : today);
function dailyResult() {
  // The picture: the winning chain in blue ink, or the answer in dashed pencil after three misses.
  s = clone(today.state); attemptStart = s.log.length; ended = true; anim = null; queue = [];
  if (dailyRec.solved && dailyRec.path) for (const [from, to] of dailyRec.path) { const d = DX.findIndex((_, k) => s.g.next[from * 8 + k] === to); if (d >= 0 && s.ball === from) apply(s, d); }
  reveal = !dailyRec.solved;
  if (reveal) { const t = clone(today.state); for (const d of today.solution) apply(t, d); s.ball = t.ball; }
  layout(); updateHud();
  if (running) { rec.event('daily-finished', { solved: !!dailyRec.solved, tries: dailyRec.used }); recEnd(dailyRec.solved ? 'won' : 'lost'); }
  $('endTitle').textContent = t(dailyRec.solved ? 'scored' : 'hereWasTheWay');
  $('endTitle').style.color = dailyRec.solved ? INK[0] : '';
  const hours = Math.max(1, Math.ceil((Date.UTC(...nextDay()) - Date.now()) / 3600000));
  $('endLine').innerHTML = `${dotsHtml()} &nbsp;${t('newPitchIn', { hours })}`;
  $('again').parentElement.hidden = true;
  showEnd(dailyRec.solved ? t('goalTry', { n: dailyRec.used }) : t('noGoal'));
}
function nextDay() { const d = new Date(); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1]; }
function dotsHtml(rec = dailyRec) {
  let h = `<span class="dots" aria-label="${t('tries')}">`;
  for (let i = 0; i < 3; i++) h += `<i class="${rec && i < rec.used ? (rec.solved && i === rec.used - 1 ? 'won' : 'used') : ''}"></i>`;
  return h + '</span>';
}
function renderDailyHud() { if (mode === 'daily') $('tag').innerHTML = dotsHtml(); }

// ---------- puzzle book

const bookRec = (i = puzzle) => more.book[PUZZLES[i]?.id];
const solvedCount = () => PUZZLES.filter(p => more.book[p.id]?.solved).length;
// Open: every solved puzzle and the first two unsolved ones, so one hard page never blocks the book.
function openPuzzles() {
  const open = new Set(); let free = 2;
  PUZZLES.forEach((p, i) => { if (more.book[p.id]?.solved) open.add(i); else if (free > 0) { open.add(i); free--; } });
  return open;
}
function bookCard() {
  const open = openPuzzles(), grid = $('bookGrid');
  grid.textContent = '';
  PUZZLES.forEach((p, i) => {
    const b = document.createElement('button'), r = more.book[p.id];
    b.className = 'tile' + (r?.solved ? ' done' : '');
    b.disabled = !open.has(i);
    b.innerHTML = `<b>${i + 1}</b><small>${r?.solved ? '✓' : ''}</small>`;
    b.setAttribute('aria-label', `${t('puzzleN', { n: i + 1 })}: ${t('idea_' + p.id)}`);
    b.onclick = () => startPuzzle(i);
    grid.append(b);
  });
  $('bookCount').textContent = `${solvedCount()}/${PUZZLES.length}`;
  show('book');
}
function startPuzzle(i) {
  recEnd('quit');
  snd.unlock();
  puzzle = i; misses = 0; mode = 'puzzle'; after = []; paused = false; game = 0; score = [0, 0];
  more.book[PUZZLES[i].id] ??= { tries: 0, solved: false };
  storeMore();
  show(null); $('hud').classList.add('on'); $('turn').classList.add('on');
  recStart({ mode: 'puzzle', puzzle: PUZZLES[i].id, n: i + 1 });
  puzzleAttempt();
}
function puzzleState() { const p = PUZZLES[puzzle]; return fromMoves(p.w, p.h, p.first, p.moves); }
function puzzleAttempt() {
  s = puzzleState(); attemptStart = s.log.length;
  anim = null; queue = []; botAt = -1; ended = false; reveal = false; pop = null;
  layout(); updateHud();
}
// A miss resets the sheet. Every third miss first shows the way in dashed pencil for a moment.
function puzzleMiss() {
  ended = true; misses++;
  fx('miss', () => snd.tone(196, 0.3, 0.06, 'sine', -40), () => bump('#c'));
  toast(t(PUZZLES[puzzle].id === 'net' && s.turn === 1 ? 'noBounce' : 'notThisTime'), INK[1]); updateHud();
  const again = () => { fx('reset', () => snd.noise(0.12, 0.04, 2200)); puzzleAttempt(); };
  later(1300, () => {
    if (misses % 3) return again();
    puzzleAttempt(); ended = true; reveal = true; redrawInk(); toast(t('showWay'), GRAPHITE);
    later(2600, again);
  });
}
function puzzleEnd() {
  if (s.winner === 0 && s.how === 'goal') {
    const r = bookRec();
    if (!r.solved) { r.solved = true; r.at = r.tries; }
    storeMore();
    fx('goal', cheer);
    toast(t('goal'), INK[0]); updateHud();
    rec.event('puzzle-solved', { id: PUZZLES[puzzle].id, n: puzzle + 1, tries: r.tries });
    later(1200, puzzleResult);
  } else puzzleMiss();
}
function puzzleResult() {
  const r = bookRec(), last = puzzle === PUZZLES.length - 1, all = solvedCount() === PUZZLES.length;
  recEnd('won');
  $('endTitle').textContent = t('idea_' + PUZZLES[puzzle].id);
  $('endTitle').style.color = INK[0];
  $('endLine').textContent = `${t('bookTitle')}: ${solvedCount()}/${PUZZLES.length}${all ? ' · ' + t('bookDone') : ''}`;
  $('again').textContent = last ? t('bookTitle') : t('nextPuzzle');
  $('again').disabled = false;
  $('again').parentElement.hidden = false;
  showEnd(t('solvedTry', { n: r.at || r.tries }));
}

// ---------- HUD, cards, picture

function updateHud() {
  if (!s) return;
  if (mode === 'daily') {
    $('score').innerHTML = `<div><span class="b">${t('today')}</span><small>${dateLabel(today.date)}</small></div>`;
    renderDailyHud();
  } else if (mode === 'puzzle') {
    $('score').innerHTML = `<div><span class="b">${t('puzzleN', { n: puzzle + 1 })}</span><small>${t('idea_' + PUZZLES[puzzle].id)}</small></div>`;
    $('tag').textContent = `${solvedCount()}/${PUZZLES.length}`;
  } else if (mode === 'table') {
    const board = $('score');
    if (!board.querySelector('[data-seat]')) {
      board.innerHTML = '<div data-seat="0"><span class="b"></span><small><i class="seat-light" role="img"></i><span class="seat-name"></span></small></div><span>–</span><div data-seat="1"><span class="r"></span><small><i class="seat-light" role="img"></i><span class="seat-name"></span></small></div>';
    }
    for (const [seat, row] of [...board.querySelectorAll('[data-seat]')].entries()) {
      const name = playerNames()[seat], connected = roomSeats[seat]?.on && (seat !== roomSeat || room.status === 'live');
      row.firstElementChild.textContent = score[seat];
      row.querySelector('.seat-name').textContent = name;
      row.title = name;
      const light = row.querySelector('.seat-light');
      light.classList.toggle('on', !!connected);
      light.setAttribute('aria-label', t(connected ? 'connected' : 'disconnected'));
    }
    $('tag').textContent = '';
  } else {
    const names = playerNames();
    $('score').innerHTML = `<div><span class="b">${score[0]}</span><small>${names[0]}</small></div><span>–</span><div><span class="r">${score[1]}</span><small>${mode === 'bot' ? t('botLevel', { level: rungName(level) }) : names[1]}</small></div>`;
    $('tag').textContent = mode === 'bot' && first ? t('smallPitch') : '';
  }
  const p = s.turn, names = (mode === 'bot' ? ['turnYou', 'turnBot'] : setupInk() ? ['turnDaily', 'turnDailyOver'] : ['turnBlue', 'turnRed']).map(k => t(k));
  document.documentElement.style.setProperty('--turn', INK[mode === 'table' && s.winner >= 0 ? s.winner : p]);
  $('turnText').textContent = s.winner >= 0 ? t(s.winner === 0 ? 'blueScores' : 'redScores') : names[p];
  if (mode === 'bot' && s.winner >= 0) $('turnText').textContent = t(s.winner === 0 ? 'yourPoint' : 'botPoint');
  if (mode === 'table') {
    $('turnText').textContent = s.winner >= 0
      ? (s.winner === roomSeat ? t('yourPoint') : t('nameScores', { name: playerNames()[s.winner] }))
      : (p === roomSeat ? t('turnYou') : t('turnName', { name: playerNames()[p] }));
  }
}
let toastTimer = 0;
function clearToast() {
  clearTimeout(toastTimer);
  $('toast').classList.remove('on');
  $('toast').textContent = '';
}
function toast(text, color) {
  const t = $('toast'); t.textContent = text; t.style.color = color || ''; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.classList.remove('on'); toastTimer = setTimeout(() => { t.textContent = ''; }, 600); }, 1300); // a faded "Goal!" stayed in the page's text for the whole next match
}
// The line under the picture and in the share: what happened, in one sentence.
function shareLine() {
  if (mode === 'daily') {
    const marks = [0, 1, 2].map(i => (i < dailyRec.used ? (dailyRec.solved && i === dailyRec.used - 1 ? '⚽' : '✗') : '·')).join('');
    return t(dailyRec.solved ? 'shareDaily' : 'shareDailyMiss', { date: dateLabel(today.date, false), n: dailyRec.used, marks });
  }
  if (mode === 'puzzle') { const r = bookRec(); return t('shareBook', { n: puzzle + 1, k: r.at || r.tries, done: solvedCount(), all: PUZZLES.length }); }
  const win = score[0] > score[1] ? 0 : 1, a = Math.max(...score), b = Math.min(...score);
  if (mode === 'bot') return t(win === 0 ? 'shareWon' : 'shareLost', { n: matchRung + 1, a: score[0], b: score[1] });
  return t('shareTwo', { name: playerNames()[win], a, b });
}
let matchRung = 0;
function picture(scoreText) {
  const cell = 64, pad = 36, head = 64, foot = 56, w = s.w * cell + pad * 2, h = (s.h + 2) * cell + pad * 2 + head + foot;
  const pc = document.createElement('canvas'); pc.width = w; pc.height = h;
  const c = pc.getContext('2d'), lay = { cell, ox: pad, oy: pad + head + cell };
  drawPaper(c, w, h, lay, 11);
  c.save();
  orient(c, lay, s);
  drawPitch(c, lay, s, s.log.length, reveal ? revealSegs() : []);
  if (mode === 'table') drawRoomGoals(c, lay, s);
  c.restore();
  drawBall(c, viewPoint(pxy(lay, s, s.ball), lay, s), cell);
  c.fillStyle = '#26262a'; c.textBaseline = 'middle';
  c.font = `700 30px ${getComputedStyle(document.documentElement).getPropertyValue('--hand')}`;
  c.fillText(mode === 'daily' ? t('pictureTitleDaily', { date: dateLabel(today.date, false) }) : mode === 'puzzle' ? `${t('puzzleN', { n: puzzle + 1 })}` : t('title'), pad, pad + 18);
  c.textAlign = 'right';
  if (mode === 'daily' || mode === 'puzzle') { c.fillStyle = mode === 'puzzle' || dailyRec.solved ? INK[0] : GRAPHITE; c.fillText(scoreText, w - pad, pad + 18); }
  else {
    c.fillStyle = INK[1]; c.fillText(String(score[1]), w - pad, pad + 18);
    const rw = c.measureText(String(score[1])).width;
    c.fillStyle = '#26262a'; c.fillText(' – ', w - pad - rw, pad + 18);
    const dw = c.measureText(' – ').width;
    c.fillStyle = INK[0]; c.fillText(String(score[0]), w - pad - rw - dw, pad + 18);
  }
  // The result line along the bottom, shrunk to fit the width.
  const line = shareLine();
  c.textAlign = 'center'; c.fillStyle = '#26262a';
  let size = 26; c.font = `700 ${size}px ${handFont()}`;
  while (size > 14 && c.measureText(line).width > w - pad * 2) { size -= 2; c.font = `700 ${size}px ${handFont()}`; }
  c.fillText(line, w / 2, h - pad - foot / 2 + 8);
  return pc;
}
function showEnd(scoreText) {
  if (mode === 'table' && paused) { paused = false; snd.release(); }
  pictureBlob = null; clearToast();
  if (picShown) URL.revokeObjectURL(picShown);
  picShown = '';
  $('pic').alt = t('pictureAlt');
  $('pic').removeAttribute('src');
  // The picture is drawn and encoded after the card has slid in, each in its own task and never inside a frame:
  // drawing it and toDataURL in the frame that ended the match cost 15 to 40 ms on WebKit.
  const ask = ++picAsk;
  setTimeout(() => {
    if (ask !== picAsk || screen !== 'end') return;
    const pc = picture(scoreText);
    setTimeout(() => ask === picAsk && pc.toBlob(b => { if (!b || ask !== picAsk) return; pictureBlob = b; picShown = URL.createObjectURL(b); $('pic').src = picShown; }), 0);
  }, 260);
  $('hud').classList.remove('on'); $('turn').classList.remove('on');
  show('end');
}
function savePicture() {
  if (!pictureBlob) return;
  rec.event('share', { mode });
  const name = mode === 'daily' ? t('fileDaily', { date: today.date }) : t('file');
  // kit/share.js: the share sheet with the file where the browser can, else a download.
  shareImage(pictureBlob, { name, text: `${shareLine()}\n${withSrc(location.origin + location.pathname)}` });
}

// ---------- input

function aimFrom(dx, dy) {
  let best = -1, bestDot = 0.75;
  const len = Math.hypot(dx, dy) || 1;
  for (const d of legal(s)) {
    const dl = Math.hypot(DX[d], DY[d]), dot = viewSign() * (dx * DX[d] + dy * DY[d]) / (len * dl);
    if (dot > bestDot) { bestDot = dot; best = d; }
  }
  return best;
}
// The tap goes to the nearest of the eight points round the ball, and only counts if that point is legal: a tap on a
// blocked point is a miss, never the legal point beside it (review 2026-12-07).
function nearest(x, y) {
  const b = viewBall(s.ball), k = viewSign() * L.cell;
  let best = -1, bestDist = Math.max(44, L.cell * 1.3);
  for (let d = 0; d < 8; d++) {
    const dist = Math.hypot(b.x + DX[d] * k - x, b.y + DY[d] * k - y);
    if (dist < bestDist) { bestDist = dist; best = d; }
  }
  return legal(s).includes(best) ? best : -1;
}
canvas.addEventListener('pointerdown', e => {
  if (!canTap()) return;
  const b = viewBall(s.ball);
  drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, fromBall: Math.hypot(e.clientX - b.x, e.clientY - b.y) < Math.max(30, L.cell * 0.6), moved: false };
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});
canvas.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.x = e.clientX; drag.y = e.clientY;
  if (drag.fromBall && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > L.cell * 0.35) drag.moved = true;
});
canvas.addEventListener('pointerup', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const g = drag; drag = null;
  if (!canTap()) return;
  const b = viewBall(s.ball);
  const distance = Math.hypot(e.clientX - b.x, e.clientY - b.y);
  if (distance <= ballRadius(L.cell) || (!g.moved && distance < L.cell * 0.35)) return;
  const d = g.moved ? aimFrom(e.clientX - b.x, e.clientY - b.y) : nearest(e.clientX, e.clientY);
  if (d < 0) {
    // A tap that reaches no point: a ring where the finger was and a dull tick, so the tap is not lost in silence.
    missRing = { x: e.clientX, y: e.clientY, t: clock };
    fx('missTap', () => snd.tone(150, 0.06, 0.05, 'sine', -40));
    return;
  }
  if (mode === 'table') {
    snd.unlock();
    if (room.move([d])) watchRoomLag();
  } else startSegment(d, HUMAN_MS);
});
canvas.addEventListener('pointercancel', () => { drag = null; });
// Keys: an arrow puts a ring on the legal point that way from the ball, Enter or Space draws the line to it (as a tap there).
let keyDir = -1;
const keyTip = keyBoard(canvas, () => t('keys'));
// The regular key card wraps below the turn pill. The kit's assist card sits at the top.
let keysHeight = 0;
if (!keyTip.el.classList.contains('assist')) new ResizeObserver(() => {
  const height = keyTip.el.offsetHeight;
  keysHeight = height ? height + 8 : 0;
  $('turn').style.setProperty('--keys-height', keysHeight + 'px');
  layout();
}).observe(keyTip.el);
// An arrow picks the legal point that lies most that way on screen (2026-12-14 playtest: Right picked up-left when the keys
// stepped round in a fixed order). The same arrow again steps to the next point on that side, so diagonals are reachable.
let keyLast = '';
function keyPick(k, name) {
  const b = viewBall(s.ball);
  const side = legal(s).map(d => { const p = viewBall(target(s, d)), len = Math.hypot(p.x - b.x, p.y - b.y) || 1; return [d, ((p.x - b.x) * k[0] + (p.y - b.y) * k[1]) / len]; })
    .filter(a => a[1] > 0.01).sort((a, c) => c[1] - a[1]).map(a => a[0]);
  const again = keyLast === name; keyLast = name;
  if (!side.length) return keyDir;
  const i = side.indexOf(keyDir);
  return again && i >= 0 ? side[(i + 1) % side.length] : side[0];
}
function keyMove(e) {
  if (onControl(e) || e.target !== canvas || !canTap()) return;
  const k = arrow(e);
  if (k) { e.preventDefault(); keyDir = keyPick(k, e.key); return; }
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault(); if (e.repeat || !legal(s).includes(keyDir)) return;
  const d = keyDir; keyDir = -1;
  if (mode === 'table') { snd.unlock(); if (room.move([d])) watchRoomLag(); } else startSegment(d, HUMAN_MS);
}

function pause() {
  if (paused || screen !== 'play' || mode === 'demo' || !s) return;
  paused = true; drag = null; snd.hold();
  setPauseTitle();
  $('restart').hidden = mode === 'daily' || mode === 'table';
  show('paused');
}
function setPauseTitle() { $('pauseTitle').textContent = t(mode === 'table' ? 'tableMenu' : 'pencilsDown'); }
function setPauseLabel() { $('pauseBtn').setAttribute('aria-label', t(mode === 'table' ? 'tableMenu' : 'pause')); }
function resume() { paused = false; snd.release(); show(null); }
function toMenu() {
  recEnd('quit');
  if (mode === 'table') leaveRoom();
  paused = false; snd.release(); mode = 'demo'; game = 0; after = [];
  $('hud').classList.remove('on'); $('turn').classList.remove('on');
  show('menu'); refreshMenu(); kickOff();
}
function refreshMenu() {
  $('playSub').textContent = save.played === 0 ? t('firstMatch') : t('bestOf', { level: rungName(more.rung) });
  const rec = save.daily[utcDate()];
  $('bookDone').textContent = `${solvedCount()}/${PUZZLES.length}`;
  $('dailyDots').innerHTML = dotsHtml(rec || { used: 0 }).replace(/^<span class="dots"[^>]*>|<\/span>$/g, '');
  for (const id of ['soundMenu', 'soundPause']) $(id).textContent = t(save.sound ? 'soundOn' : 'soundOff');
  mus?.draw();
}
function toggleSound() { save.sound = !save.sound; store(); refreshMenu(); if (save.sound) { snd.unlock(); snd.tone(660, 0.1, 0.06, 'triangle'); } }

$('play').onclick = () => startMatch('bot');
$('two').onclick = () => startMatch('two');
$('daily').onclick = startDaily;
$('puzzles').onclick = bookCard;
$('bookMenu').onclick = () => { show('menu'); refreshMenu(); };
// Every button answers with a click of sound (once audio is open) and its own press motion (CSS).
document.addEventListener('click', e => { if (e.target.closest?.('button')) fx('button', () => snd.tone(1250, 0.025, 0.025, 'square')); }, true);
$('friend').onclick = friendCard;
$('friendName').oninput = e => { save.name = e.target.value.slice(0, 24); store(); };
$('newTable').onclick = () => { snd.unlock(); openRoom(newCode(), true); };
$('joinForm').onsubmit = e => {
  e.preventDefault();
  const code = cleanCode($('joinCode').value);
  if (code) { snd.unlock(); openRoom(code, false); }
};
$('shareLink').onclick = async () => {
  const code = room.code;
  const result = await share(code, t('shareText'));
  if (mode !== 'table' || room.code !== code) return;
  if (result === 'copied') $('shareLink').textContent = t('linkCopied');
  if (result === 'shown') {
    $('roomLinkField').hidden = false;
    $('roomLink').select();
  }
};
$('roomLeave').onclick = toMenu;
$('pauseBtn').onclick = pause;
$('resume').onclick = resume;
$('restart').onclick = () => (mode === 'puzzle' ? startPuzzle(puzzle) : startMatch(mode));
$('quit').onclick = toMenu;
$('endMenu').onclick = toMenu;
$('again').onclick = () => {
  if (mode === 'table') {
    if (room.again()) recordRoomVote(roomSeat);
  } else if (mode === 'puzzle') {
    if (puzzle < PUZZLES.length - 1 && openPuzzles().has(puzzle + 1)) startPuzzle(puzzle + 1);
    else { toMenu(); bookCard(); }
  } else startMatch(mode);
};
$('next').onclick = () => { show(null); game++; kickOff(); };
$('savePic').onclick = savePicture;
$('soundMenu').onclick = toggleSound;
$('soundPause').onclick = toggleSound;
addEventListener('keydown', e => { if (isPauseKey(e)) { if (paused) resume(); else pause(); return; } keyMove(e); });
addEventListener('resize', layout);
onLeave(() => {
  if (mode !== 'table') pause();
  else drag = null;
});

const hintPoint = () => {
  if (!s) return null;
  // In a daily or a puzzle the finger shows the first line of a chain that scores; elsewhere the legal point nearest the middle.
  if ((mode === 'daily' || mode === 'puzzle') && s.log.length === attemptStart) { const way = solve(s, 7); if (way?.length) return viewBall(target(s, way[0])); }
  let best = null;
  for (const d of legal(s)) { const p = viewBall(target(s, d)); if (!best || Math.abs(p.x - W / 2) < Math.abs(best.x - W / 2)) best = p; }
  return best;
};
const help = hint(canvas, {
  kind: 'tap', label: t('hintLabel'), key: 'pitch:hint', manual: true, left: () => hintPoint()?.x ?? null, played: !!loaded && (loaded.played > 0 || Object.keys(loaded.daily || {}).length > 0),
  when: () => canTap(),
  // On a legal point, so the finger taps where a line can go; it goes once a line is drawn, not on any touch.
  bottom: () => { const p = hintPoint(); return p ? Math.max(40, H - p.y - safe.bottom) : 120; },
});

// Every visible word again after the language changes: static markup, then text the page sets from code.
function retext() {
  applyWords(); keyTip.update();
  for (const id of ['langMenu', 'langPause']) langLabel($(id), lang());
  document.title = t('title');
  $('pic').alt = t('pictureAlt');
  setPauseLabel();
  if (paused) setPauseTitle();
  const label = document.querySelector('.kit-hint .label');
  if (label) label.textContent = t('hintLabel');
  refreshMenu();
  updateHud();
  updateRoomNotice();
  if (mode === 'table' && roomSeat !== null && screen === 'end') updateRoomEnd();
  if (screen === 'book') bookCard();
  for (const a of document.querySelectorAll('.kit-home')) a.remove();
  backLink('#menu .card'); backLink('#end .card');
}
for (const id of ['langMenu', 'langPause']) {
  $(id).addEventListener('click', () => {
    setLang(lang() === 'en' ? 'tr' : 'en');
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) { url.searchParams.set('lang', lang()); history.replaceState(history.state, '', url); }
    retext();
  });
}

window.__pitch = Object.freeze({
  get ready() { return !!s; },
  get mode() { return mode; },
  get screen() { return screen; },
  get paused() { return paused; },
  get busy() { return busy(); },
  get canTap() { return canTap(); },
  get turn() { return s ? s.turn : -1; },
  get winner() { return s ? s.winner : -1; },
  get ball() { return s ? xy(s, s.ball) : null; },
  get ballView() { return s ? viewBall(s.ball) : null; },
  get size() { return s ? { w: s.w, h: s.h } : null; },
  get score() { return score.slice(); },
  get level() { return level; },
  get rung() { return more.rung; },
  get fx() { return fxLog(); },
  get puzzle() { return mode === 'puzzle' ? { n: puzzle + 1, id: PUZZLES[puzzle].id, misses, attemptStart, ...bookRec() } : null; },
  get shareLine() { return s ? shareLine() : ''; },
  more() { return JSON.parse(JSON.stringify(more)); },
  get segments() { return s ? s.log.length : 0; },
  get legal() { return s ? legal(s).map(d => { const t = target(s, d), q = xy(s, t), p = viewBall(t); return { d, x: q.x, y: q.y, sx: p.x, sy: p.y, bounce: bounces(s, t) }; }) : []; },
  get room() { return mode === 'table' && room ? { code: room.code, seat: roomSeat, game: roomGame, seed: roomSeed, moves: roomMoves, status: room.status, waiting: room.waiting } : null; },
  get goalEnds() { return s ? [s.h + 1, -1].map(y => viewPoint(at(L, s.w / 2, y))) : []; },
  get daily() { return today ? { date: today.date, used: dailyRec?.used ?? 0, solved: !!dailyRec?.solved, attemptStart } : null; },
  state() { return s ? snapshot(roomNext ?? s) : null; },
  save() { return JSON.parse(JSON.stringify(save)); },
});

retext();
// A link to a table this phone has not sat at opens the friend card with the code filled in, so the player sees the
// optional name before anything is sent; a table it already has a seat at reconnects at once (review 2026-12-07).
const linkedRoom = codeFromLink();
const seated = code => { try { return !!localStorage.getItem(`kit-room:pitch:${code}`); } catch { return false; } };
if (linkedRoom && seated(linkedRoom)) openRoom(linkedRoom, false);
else { kickOff(); if (linkedRoom) { friendCard(); $('joinCode').value = linkedRoom; } }
requestAnimationFrame(frame);

// The notice is on the menu card, which is on screen before Play; the switch is on the pause card (the table menu at a table).
rec.notice($('menu').firstElementChild);
rec.notice($('friendCard').firstElementChild); // a friend's link opens on this card, before any Play
rec.toggle($('paused').firstElementChild);
