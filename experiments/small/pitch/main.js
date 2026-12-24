import { create, clone, legal, apply, xy, target, bounces, botTurn, daily, mulberry32, hashString, snapshot, DX, DY, rungTurn, RUNGS, rungOfLevel, levelOfRung, fromMoves, solve } from './sim.js';
import { t, lang, apply as applyWords, setLang, dateLabel, rungName } from './words.js';
import { PUZZLES } from './puzzles.js';
import { readJson, writeJson } from '../../kit/save.js';
import { sound, musicSwitch } from '../../kit/audio.js';
import { onLeave, isPauseKey, onControl } from '../../kit/pause.js';
import { keyBoard, keyFocus, resultCard, arrow, ring } from '../../kit/keys.js';
import { playZoom } from '../../kit/zoom.js';
import { screens } from '../../kit/screens.js';
import { hint } from '../../kit/hint.js';
import { lab } from '../../kit/lab.js';
import { home, backLink } from '../../kit/home.js';
import { table, newCode, cleanCode, linkFor, codeFromLink, share } from '../../kit/room.js';
import { roomTrouble } from '../../kit/room-trouble.js';
import { myName, nameBox, lentLabel } from '../../kit/my-name.js';
import { shareImage, shareText } from '../../kit/share.js';
import { cardWords } from '../../kit/daycard.js';
import { withSrc } from '../../kit/friend.js';
import { langLabel } from '../../kit/lang.js';
import { feedback } from '../../kit/fx.js';
import { settings } from '../../kit/settings.js';
import { KEEPER } from './keeper.js';
import { scoringChain, safeChain, turnEnds } from './keeper-rules.js';
import { PARAM as FINISH, goalTurn, betterGoal, decode as readFinish, position as finishPosition, passOn, pointAt, finishUrl } from './finish.js';
import { records, trailOf, dirName, SIZES, botMs, humanMs, botWait, mergeBook, pickKind } from './extras.js';

playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const KEY = 'pitch:v1';
const INK = ['#1d4fb8', '#c4302b'], GRAPHITE = '#4b4a47', PAPER = '#f6f1e4', GRID = '#a9c3e099';
const DEMO_MS = 420;
const humanDur = () => humanMs(set.get('pace'));
const $ = id => document.getElementById(id);
const canvas = $('c'), ctx = canvas.getContext('2d');
const loaded = readJson(KEY, null);
const save = Object.assign({ played: 0, level: 0, lossStreak: 0, wins: 0, sound: true, daily: {}, name: '' }, loaded || {});
// Another tab may have written since this one read: merge what it saved instead of writing over it (review 2026-12-07).
// A day's tries and a result only grow; counts keep the larger; settings are this tab's.
const better = (a, b) => ({ ...a, used: Math.max(Number(a.used) || 0, Number(b.used) || 0), solved: !!(a.solved || b.solved), ...(a.solved ? {} : b.solved ? { path: b.path } : {}) });
const store = () => {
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
};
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
const show = screens(['menu', 'finishCard', 'friendCard', 'book', 'options', 'paused', 'between', 'end'], name => {
  screen = name === 'friendCard' ? 'friend' : name || 'play';
  updateRoomNotice();
});

let screen = 'menu', mode = 'demo', paused = false, clock = 0, last = performance.now();
// The two cards a match brings up (kit/keys.js). In a room the end card waits for both players, so it is left as it is.
const betweenKeys = resultCard('between', () => screen === 'between' ? $('next') : null, { title: ['betweenTitle'], text: ['betweenLine'] });
const endKeys = resultCard('end', () => screen === 'end' && mode !== 'table' ? $('again') : null, { title: ['endTitle'], text: ['endMore', 'endLine'] });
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
// 2026-12-22: the keeper's pages (defence puzzles, keeper.js), a friendly match (another pitch or a chosen level: the
// ladder does not move), the last sheet drawn again on the end card (lapse), and what the cards say about the match.
let keeper = -1, keeperReply = false, revealed = false, friendly = false, matchSize = SIZES.classic, lapse = null;
let sheetChain = 0, matchChain = 0, matchLines = 0, turnLen = 0, flare = 0, blocked = null, optionsFrom = 'menu';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const KEEP = 'pitch:keeper', keeperBook = Object.assign({}, readJson(KEEP, null) || {});
const best = records(readJson, writeJson);
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };
let L = { cell: 40, ox: 0, oy: 0 }, W = innerWidth, H = innerHeight, dpr = 1, safe = { top: 0, bottom: 0 };
// Play recording for the game lab. One run is a match against the bot, a two-player match, a friend's table match
// or today's pitch. The data holds modes, levels and results only: never a name, a typed word or a table code.
const rec = home(lab('pitch', { lang }), { back: ['#menu .card', '#end .card'], lang });
mus = musicSwitch({ rec, buttons: ['musicMenu', 'musicPause'], words: on => t(on ? 'musicOn' : 'musicOff') });
let running = false;
// Options a player can change (kit/settings.js); the defaults are the game as it was, except the trail, which is new.
const set = settings('pitch', {
  trail: { values: ['on', 'off'], def: 'on' },
  pace: { values: ['steady', 'quick'], def: 'steady' },
  pitch: { values: Object.keys(SIZES), def: 'classic' },
  bot: { values: ['ladder', '1', '2', '3', '4', '5', '6', '7', '8'], def: 'ladder' },
}, { rec });
function recStart(info) { recEnd('quit'); running = true; rec.start({ ...mus.snapshot(), ...set.snapshot(), ...info }); }
function recEnd(outcome) { if (!running) return; running = false; rec.end(outcome, recSummary()); }
// Level and rung only for a bot match, goals only where goals are counted: a chosen bot level used to stay in the summary of the next daily, puzzle or table.
function recSummary() { return { mode, ...(mode === 'bot' ? { level: levelOfRung(level), rung: level } : {}), ...(mode === 'bot' || mode === 'two' || mode === 'table' ? { goals: score.slice() } : {}), games: game + 1, ...(mode === 'daily' && dailyRec ? { tries: dailyRec.used, solved: dailyRec.solved } : {}), ...(mode === 'puzzle' ? { puzzle: PUZZLES[puzzle]?.id, n: puzzle + 1, tries: bookRec()?.tries ?? 0, solved: !!bookRec()?.solved } : {}), ...(mode === 'keeper' ? { page: keeper + 1, tries: keeperRec()?.tries ?? 0, solved: !!keeperRec()?.solved } : {}), ...(mode === 'bot' && friendly ? { friendly: true } : {}) }; }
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
const setupInk = () => mode === 'daily' || mode === 'puzzle' || mode === 'keeper' || mode === 'finish';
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
  inked = lapse ? lapse.n : s.log.length - (anim ? 1 : 0);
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
  let ball = viewBall(lapse ? lapseBall() : s.ball);
  drawTrail();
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
      const p = viewBall(target(s, d)), r = L.cell * (0.13 + 0.05 * pulse) * flareScale();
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
  const p = mode === 'keeper' ? 1 : s.turn, top = p === 0, gx = s.w / 2 - 1, pulse = 0.5 + 0.5 * Math.sin(clock / 300);
  ctx.save(); orient(ctx);
  const a = at(L, gx, top ? -1 : s.h), b = at(L, gx + 2, top ? 0 : s.h + 1);
  ctx.globalAlpha = 0.07 + 0.07 * pulse; ctx.fillStyle = INK[p]; ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  // Only the back edge scores. The open mouth is still in play.
  ctx.globalAlpha = 0.8; ctx.fillRect(a.x, (top ? a.y : b.y) - 1.5, b.x - a.x, 3);
  ctx.globalAlpha = 1; ctx.restore();
  if (!(mode === 'bot' && first && score[0] + score[1] === 0 && s.log.length < 12)) return; // only the first match: `first` stays set after it is left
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
  drawBlocked();
  if (againPop && clock - againPop.t < 700) {
    const k = calm.matches ? 0.2 : (clock - againPop.t) / 700;
    ctx.globalAlpha = 1 - k * k; ctx.fillStyle = againPop.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(L.cell * (0.5 + 0.06 * Math.min(4, againPop.n - 1)))}px ${handFont()}`;
    const word = againPop.n > 1 ? t('againN', { n: againPop.n }) : t('again'), wy = againPop.p.y - L.cell * (0.45 + 0.6 * k);
    ctx.lineWidth = Math.max(3, L.cell / 10); ctx.lineJoin = 'round'; ctx.strokeStyle = PAPER; ctx.strokeText(word, againPop.p.x, wy); // paper under the word: it washed out over ink
    ctx.fillText(word, againPop.p.x, wy);
    ctx.globalAlpha = 1;
  }
  if (keyFocus(canvas) && canTap() && legal(s).includes(keyDir)) { const p = viewBall(target(s, keyDir)); ring(ctx, p.x, p.y, Math.max(14, L.cell * 0.4)); }
  if (missRing && clock - missRing.t < 380) {
    const k = (clock - missRing.t) / 380;
    ctx.globalAlpha = 0.5 * (1 - k); ctx.strokeStyle = GRAPHITE; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(missRing.x, missRing.y, 10 + 18 * k, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (burst && clock - burst.t < 900 && !calm.matches) {
    drawNet();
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
// The trail (2026-12-22): a soft band under the last turn of the player who is not drawing, so a full sheet still shows
// where the ball just came from. Off in the daily and the puzzles (their setup is already pale) and by the setting.
function trailSegs() {
  if (!s || setupInk() || mode === 'demo' || set.get('trail') !== 'on') return [];
  const upto = s.log.length - (anim ? 1 : 0);
  // While a line is being drawn its drawer is still "the mover", so the band does not jump for the length of one line.
  return trailOf(s.log.slice(0, upto), anim ? anim.player : s.turn, s.winner >= 0 && !anim).map(i => s.log[i]);
}
function drawTrail() {
  const segs = lapse ? [] : trailSegs();
  if (!segs.length) return;
  ctx.save(); orient(ctx);
  ctx.globalAlpha = calm.matches ? 0.2 : 0.16 + 0.08 * Math.sin(clock / 420); ctx.strokeStyle = INK[segs[0][2]]; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = L.cell * 0.34;
  ctx.beginPath();
  segs.forEach(([a, b], i) => { const p = pxy(L, s, a), q = pxy(L, s, b); if (!i) ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); });
  ctx.stroke();
  // A ring where that turn began.
  const p0 = pxy(L, s, segs[0][0]);
  ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(1.5, L.cell / 22); ctx.beginPath(); ctx.arc(p0.x, p0.y, L.cell * 0.2, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
// A tap on the ball, or a tap that reaches nothing, makes the legal points swell for a moment: "you can go here".
const flareScale = () => { const k = (clock - flare) / 600; return flare && k < 1 ? 1 + (calm.matches ? 0.6 : 0.9 * Math.sin(k * Math.PI)) : 1; };
// A tap on a point whose line is already drawn: that line thickens in pencil for a moment, so the refusal has a reason.
function drawBlocked() {
  if (!blocked || clock - blocked.t > 520 || blocked.sheet !== s) return;
  const k = (clock - blocked.t) / 520, a = viewPoint(pxy(L, s, blocked.from)), b = viewPoint(pxy(L, s, blocked.to));
  ctx.globalAlpha = 0.75 * (1 - k); ctx.strokeStyle = GRAPHITE; ctx.lineCap = 'round'; ctx.lineWidth = L.cell * (0.16 + 0.1 * (calm.matches ? 0 : Math.sin(k * Math.PI)));
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, r = L.cell * 0.13;
  ctx.lineWidth = Math.max(2, L.cell / 16); ctx.beginPath(); ctx.moveTo(m.x - r, m.y - r); ctx.lineTo(m.x + r, m.y + r); ctx.moveTo(m.x + r, m.y - r); ctx.lineTo(m.x - r, m.y + r); ctx.stroke();
  ctx.globalAlpha = 1;
}
// The net gives when the ball hits it: three arcs swell behind the ball, away from the pitch.
function drawNet() {
  const k = (clock - burst.t) / 900; if (k > 0.6 || !burst.dir) return;
  ctx.strokeStyle = GRAPHITE; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const u = Math.min(1, k / 0.6 + i * 0.12), r = L.cell * (0.35 + 0.3 * i + 0.5 * Math.sin(u * Math.PI));
    ctx.globalAlpha = 0.5 * (1 - u);
    ctx.beginPath(); ctx.arc(burst.p.x, burst.p.y - burst.dir * L.cell * 0.1, r, burst.dir > 0 ? Math.PI * 0.15 : Math.PI * 1.15, burst.dir > 0 ? Math.PI * 0.85 : Math.PI * 1.85); ctx.stroke();
  }
  ctx.globalAlpha = 1;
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
    && (!setupInk() || s.turn === 0) && (!anim || anim.player === s.turn)
    && (mode !== 'table' || (roomSeat === s.turn && room.status === 'live' && !room.waiting && !!roomSeats[1 - roomSeat]));
}
function later(ms, fn) { after.push({ at: clock + ms, fn }); }

function step() {
  if (lapse) return lapseStep();
  for (const job of after.filter(j => clock >= j.at)) { after.splice(after.indexOf(job), 1); job.fn(); }
  if (!s) return;
  if (anim && clock >= anim.start + anim.dur) settle();
  if (!anim && queue.length && clock >= botAt) startSegment(queue.shift(), mode === 'demo' ? DEMO_MS : botMs(set.get('pace'), turnLen++));
  if (!anim && !queue.length && !ended && s.winner < 0 && isBot(s.turn) && (screen === 'play' || mode === 'demo')) {
    if (botAt < 0) botAt = clock + (mode === 'demo' ? DEMO_MS : botWait(set.get('pace')));
    else if (clock >= botAt) {
      const rng = mulberry32(hashString(`${game}:${s.log.length}:${clock | 0}`));
      queue = (mode === 'demo' ? botTurn(s, 1, rng) : rungTurn(s, level, rng)) || []; turnLen = 0;
    }
  }
}
function startSegment(d, dur) {
  if (anim) settle();
  const from = s.ball, player = s.turn, to = target(s, d), wasBounce = bounces(s, to);
  // A chain belongs to one turn on one sheet: a new sheet (restart, next goal, puzzle) or a new mover starts it again.
  if (s !== chainSheet || player !== chainMover) chain = 0;
  chainSheet = s; chainMover = player;
  apply(s, d);
  anim = { from, to, player, start: clock, dur, bounce: wasBounce && s.winner < 0 };
  if (inked !== s.log.length - 1) redrawInk();
  fx(isBot(player) ? 'botDraw' : 'draw', () => scratch(dur));
  if (mode === 'daily' && s.log.length === attemptStart + 1) { dailyRec.used++; store(); }
  // The goal is saved as the sim accepts it, not after the line is drawn: a reload in between kept a lost day.
  if (mode === 'daily' && s.winner === 0 && s.how === 'goal' && !dailyRec.solved) { dailyRec.solved = true; dailyRec.path = s.log.slice(attemptStart).map(e => [e[0], e[1]]); store(); }
  if (mode !== 'demo' && !isBot(player)) help.done();
  if (mode === 'puzzle' && s.log.length === attemptStart + 1) { bookRec().tries++; storeMore(); }
  if (mode === 'finish' && s.log.length === attemptStart + 1) { finishTries++; updateHud(); if (finishTries === 1) rec.event('finish-first-line', {}); }
  if (mode === 'keeper' && s.log.length === attemptStart + 1) { mergeBook(keeperBook, readJson(KEEP, null)); keeperRec().tries++; storeKeeper(); } // another tab's tries first, then this one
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
    if (mode === 'bot' && a.player === 0) sheetChain = Math.max(sheetChain, chain);
  } else chain = 0;
  if (s.winner >= 0) { againPop = null; return gameOver(); }
  if ((mode === 'daily' || mode === 'puzzle') && s.turn !== 0) return mode === 'daily' ? dailyMiss() : puzzleMiss();
  if (mode === 'finish' && s.turn !== 0) return finishMiss();
  if (mode === 'keeper' && s.turn !== 0) { if (!keeperReply) keeperJudge(); return; }
  if (!a.bounce && canTap()) fx('yourTurn', () => snd.tone(880, 0.06, 0.035, 'sine'), () => bump('#turn'));
  updateHud();
  sayTurn(a);
}
function scratch(dur) {
  snd.noise(Math.min(0.09, dur / 1000), 0.05, 3400);
  setTimeout(() => snd.noise(dur / 1400, 0.035, 2600), dur * 0.4);
}

function kickOff() {
  const size = mode === 'bot' && first ? [6, 8] : mode === 'bot' || mode === 'two' ? matchSize : [8, 10];
  s = create(size[0], size[1], game % 2);
  anim = null; queue = []; botAt = -1; ended = false; pop = null; reveal = false; sheetChain = 0; lapse = null;
  layout(); updateHud();
}
// What a match started now would be, from the settings as they are: read ONCE, here. A match keeps the plan it
// started with, and the end card's button label and its action both come from one plan made when the card is shown,
// so a setting changed mid-match (or in another tab) applies from the next match and the label says which kind it is.
// A friendly: another pitch or a chosen bot level (Options). It is a whole match, but the ladder, the counts and the
// records stay as they are. The first match is always the small pitch against level 1. `level` is the ladder rung.
function matchPlan(m) {
  const isFirst = m === 'bot' && save.played === 0, picked = set.get('bot'), pitch = isFirst ? 'small' : SIZES[set.get('pitch')] ? set.get('pitch') : 'classic';
  return { first: isFirst, pitch, size: SIZES[pitch], friendly: m === 'bot' && !isFirst && (pitch !== 'classic' || picked !== 'ladder'), level: m === 'bot' ? (isFirst ? 0 : picked !== 'ladder' ? +picked - 1 : more.rung) : 0 };
}
let nextPlan = null, matchPitch = 'classic';
function startMatch(m, plan = matchPlan(m)) {
  recEnd('quit');
  snd.unlock();
  mode = m; score = [0, 0]; game = 0; after = []; paused = false;
  first = plan.first; matchSize = plan.size; matchPitch = plan.pitch; friendly = plan.friendly; level = plan.level;
  matchChain = 0; matchLines = 0; chainRecord = false; nextPlan = null; bestGoal = null;
  seats = [false, m === 'bot'];
  show(null); $('hud').classList.add('on'); $('turn').classList.add('on');
  recStart({ mode: m, ...(m === 'bot' ? { level: levelOfRung(level), rung: level } : {}), first, ...(friendly ? { friendly: true } : {}) });
  kickOff();
}
function gameOver() {
  ended = true;
  const scorer = s.winner, how = s.how;
  if (mode === 'demo') { later(2200, () => { game++; kickOff(); }); return; }
  if (how !== 'stuck') goalBurst(scorer);
  if (mode === 'daily') return dailyEnd();
  if (mode === 'puzzle') return puzzleEnd();
  if (mode === 'keeper') return keeperEnd();
  if (mode === 'finish') return finishEnd();
  if (mode === 'bot' && scorer === 0) bestGoal = betterGoal(bestGoal, goalTurn(s));
  if (mode !== 'table') score[scorer]++;
  matchLines += s.log.length; matchChain = Math.max(matchChain, sheetChain);
  // The deciding point of a bot match is saved now, before the end card: Menu in the pause between used to drop it as a quit.
  if (mode === 'bot' && !friendly && Math.max(...score) >= 2) botResult();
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
    // What happened on that sheet; the rule of the match only after its first goal.
    const sheet = t('sheetLine', { n: s.log.length }) + (mode === 'bot' && sheetChain >= 2 ? ' ' + t('sheetChain', { n: sheetChain }) : '') + (score[0] + score[1] === 1 ? ' ' + t('firstToTwo') : '');
    $('betweenLine').textContent = how === 'stuck' ? t(stuckKey, { name: names[1 - scorer] }) : how === 'own' ? t('ownGoalLine') : sheet;
    // The card moves to the top when the ball lies in the bottom goal, so it never covers the goal just scored.
    $('between').classList.toggle('top', viewBall(s.ball).y > H / 2);
    show('between'); betweenKeys.shown();
  });
}
function cheer() { snd.tone(120, 0.16, 0.1, 'sine', -40); snd.noise(0.28, 0.05, 1500); [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => snd.tone(f, 0.22, 0.09, 'triangle'), i * 110)); snd.noise(0.5, 0.03, 5200); } // the thump and swish of the net, then the cheer
// The ball hits the net: strokes burst from it and the paper shakes for a moment.
function goalBurst(scorer) {
  const y = xy(s, s.ball).y, p = viewBall(s.ball);
  burst = { p, t: clock, color: INK[scorer], spin: (s.log.length % 7) * 0.4, dir: y < 0 || y > s.h ? (p.y > viewPoint(at(L, s.w / 2, s.h / 2)).y ? 1 : -1) : 0 };
  bump('#c');
}
function matchOver() {
  const winner = score[0] > score[1] ? 0 : 1, names = playerNames();
  let line = '', nextLabel = t('rematch');
  if (mode !== 'bot' || friendly) chainRecord = false;
  if (mode === 'bot' && friendly) {
    matchRung = level;
    line = t('friendlyLine', { level: rungName(more.rung) });
    fx('matchEnd', () => (winner === 0 ? [659, 880] : [330, 262]).forEach((f, i) => setTimeout(() => snd.tone(f, 0.18, 0.06, 'triangle'), 700 + i * 140)));
    $('endTitle').textContent = t(winner === 0 ? 'youWin' : 'botWins');
  } else if (mode === 'bot') {
    const was = botResult(); // it also saved the chain record: Menu or a reload in the pause before this card used to lose it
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
  if (mode === 'bot') {
    // The button starts exactly this plan. When the kind of match changes, the label names the kind.
    nextPlan = matchPlan('bot');
    const lv = { level: rungName(nextPlan.level) }, same = nextPlan.level === level && nextPlan.pitch === matchPitch;
    if (nextPlan.friendly) nextLabel = friendly && same ? t('rematch') : t('playFriendly', lv);
    else if (friendly) nextLabel = t('playLadder', lv);
  }
  $('again').textContent = nextLabel;
  $('again').disabled = false;
  $('again').parentElement.hidden = false;
  recEnd(mode === 'two' || (mode === 'bot' && friendly) ? 'finished' : winner === (mode === 'table' ? roomSeat : 0) ? 'won' : 'lost');
  showEnd(`${score[0]} – ${score[1]}`);
  if (mode === 'table') updateRoomEnd();
}
// Saves a finished bot match once (ladder, counts, the recorded run) and gives the rung it was played on.
let botSaved = null, chainRecord = false;
function botResult() {
  if (botSaved?.s === s) return botSaved.was;
  const winner = score[0] > score[1] ? 0 : 1, was = level;
  matchRung = level; ladderMine = true;
  save.played++;
  // A win climbs one rung of the ladder; two losses in a row step down one. The old `level` follows the rung.
  // The records are for classic ladder matches: the first match (small pitch) moves the ladder as it always did, but sets no record.
  if (winner === 0) { save.wins++; more.rung = Math.min(RUNGS - 1, level + 1); save.lossStreak = 0; if (!first) best.top(level + 1); }
  else { more.rung = level; save.lossStreak++; if (save.lossStreak >= 2) { more.rung = Math.max(0, level - 1); save.lossStreak = 0; } }
  save.level = levelOfRung(more.rung);
  store(); storeMore();
  chainRecord = !first && matchChain >= 2 && best.chain(matchChain);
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
  $('friendName').value = myName(save.name) || lentLabel();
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
  url.searchParams.delete('host');
  history.replaceState(null, '', url);
  room ??= table({
    game: 'pitch', version: 1, Socket: window.__pitchSocket ?? window.WebSocket, name: () => myName(save.name) || lentLabel(),
    onState: receiveRoomState, onMove: receiveRoomMove, onSeats: receiveRoomSeats,
    onGame: ({ game, seed }) => receiveRoomState({ seat: roomSeat, game, seed, seats: roomSeats, log: [], again: [] }),
    onAgain: recordRoomVote, onStatus: () => { watchRoomLag(); watchRoomReach(); updateRoomView(); },
  });
  room.open(code);
}
function leaveRoom() {
  room.leave();
  watchRoomReach();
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
  startSegment(ints[0], humanDur());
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
// A table that stays out of reach for ten seconds says so and offers ways on. The page keeps trying behind it.
let roomReachTimer = 0, roomTroubleLine = '';
function watchRoomReach() {
  if (!['connecting', 'waiting'].includes(room?.status)) {
    clearTimeout(roomReachTimer); roomReachTimer = 0; roomTroubleLine = '';
  } else if (!roomReachTimer) {
    const mine = roomReachTimer = setTimeout(async () => {
      const line = await roomTrouble(lang());
      if (mine !== roomReachTimer) return;
      roomTroubleLine = line; updateRoomNotice();
    }, 10000);
  }
}
function roomMessage() {
  if (roomTroubleLine) return `${t('noTable')} ${roomTroubleLine}`;
  switch (room?.status) {
    case 'connecting': return t('connecting');
    case 'waiting': return t(roomSeat === null ? 'connecting' : 'reconnecting'); // no seat yet: never connected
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
  $('roomStuck').hidden = !roomTroubleLine;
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

function utcDate() {
  const q = new URLSearchParams(location.search).get('date');
  return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : new Date().toISOString().slice(0, 10);
}
function startDaily() {
  recEnd('quit');
  snd.unlock();
  const date = utcDate();
  if (!today || today.date !== date) today = daily(date);
  dailyRec = save.daily[date] || (save.daily[date] = { used: 0, solved: false });
  mode = 'daily'; after = []; paused = false; game = 0;
  show(null); $('hud').classList.add('on'); $('turn').classList.add('on');
  if (dailyRec.solved || dailyRec.used >= 3) return dailyResult();
  recStart({ mode: 'daily', triesUsed: dailyRec.used });
  resetAttempt();
}
function resetAttempt() {
  s = clone(today.state); attemptStart = s.log.length;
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
    dailyRec.solved = true; dailyRec.path = s.log.slice(attemptStart).map(e => [e[0], e[1]]); store();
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
const revealSource = () => (mode === 'puzzle' ? { state: puzzleState(), solution: solve(puzzleState(), 7) } : mode === 'keeper' ? { state: keeperState(), solution: keeperSafe() || [] } : mode === 'finish' ? { state: finishPosition(finish), solution: finish.finish } : today);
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
    b.innerHTML = `<b>${i + 1}</b><small>${best.starred(p.id) ? '★' : r?.solved ? '✓' : ''}</small>`;
    b.setAttribute('aria-label', `${t('puzzleN', { n: i + 1 })}: ${t('idea_' + p.id)}${best.starred(p.id) ? ' ★' : ''}`);
    b.onclick = () => startPuzzle(i);
    grid.append(b);
  });
  $('bookCount').textContent = `${solvedCount()}/${PUZZLES.length}`;
  const kopen = openKeeper(), kgrid = $('keeperGrid');
  kgrid.textContent = '';
  KEEPER.forEach((p, i) => {
    const b = document.createElement('button'), r = keeperBook[p.id];
    b.className = 'tile keep' + (r?.solved ? ' done' : '');
    b.disabled = !kopen.has(i);
    b.innerHTML = `<b>${i + 1}</b><small>${r?.solved ? '✓' : ''}</small>`;
    b.setAttribute('aria-label', t('keeperN', { n: i + 1 }));
    b.onclick = () => startKeeper(i);
    kgrid.append(b);
  });
  $('keeperCount').textContent = `${keeperSolved()}/${KEEPER.length}`;
  show('book');
}
function startPuzzle(i) {
  recEnd('quit');
  snd.unlock();
  puzzle = i; misses = 0; revealed = false; lastStar = null; mode = 'puzzle'; after = []; paused = false; game = 0; score = [0, 0];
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
  // Why the try ended: the ball landed on clean paper (the usual miss), went into the wrong net, or had nowhere to go.
  toast(t(s.winner < 0 ? 'noBounce' : s.how === 'own' ? 'ownGoal' : s.how === 'stuck' ? 'stuck' : 'notThisTime'), INK[1]); updateHud();
  const again = () => { fx('reset', () => snd.noise(0.12, 0.04, 2200)); puzzleAttempt(); };
  later(1300, () => {
    if (misses % 3) return again();
    puzzleAttempt(); ended = true; reveal = true; revealed = true; redrawInk(); toast(t('showWay'), GRAPHITE);
    later(2600, again);
  });
}
function puzzleEnd() {
  if (s.winner === 0 && s.how === 'goal') {
    const r = bookRec();
    if (!r.solved) { r.solved = true; r.at = r.tries; }
    storeMore();
    // A star for the fewest lines, unless the pencil showed the way on this visit.
    const lines = s.log.length - attemptStart, par = puzzlePar();
    lastStar = { lines, par, helped: revealed, got: !revealed && lines <= par };
    if (lastStar.got) best.star(PUZZLES[puzzle].id);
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

// ---------- finish my move (2026-12-24, finish.js): a friend's link with the position before their goal

let finish = null, finishTries = 0, bestGoal = null;
const finishPoint = () => (finish.point ??= pointAt(finish));
const closeFinishLink = () => { const url = new URL(location.href); if (url.searchParams.has(FINISH)) { url.searchParams.delete(FINISH); history.replaceState(history.state, '', url); } };
// The link opens on a card, so the recording notice and the rule are read before the first line.
function finishCard() {
  $('finishRule').textContent = t(finish ? 'finishRule' : 'finishBad');
  $('finishTry').hidden = !finish;
  show('finishCard');
}
function startFinish() {
  recEnd('quit');
  snd.unlock();
  misses = 0; finishTries = 0; mode = 'finish'; after = []; paused = false; game = 0; score = [0, 0];
  show(null); $('hud').classList.add('on'); $('turn').classList.add('on');
  recStart({ mode: 'finish', lines: finish.finish.length });
  finishAttempt();
}
// Restart in the pause card gives the position back; the tries already made still count.
function restartFinish() { after = []; resume(); finishAttempt(); }
function finishAttempt() {
  s = finishPosition(finish); attemptStart = s.log.length;
  anim = null; queue = []; botAt = -1; ended = false; reveal = false; pop = null;
  layout(); updateHud();
}
// A miss gives the position back. The friend's own way is never shown unasked: after three misses the corner offers it.
function finishMiss() {
  ended = true; misses++;
  fx('miss', () => snd.tone(196, 0.3, 0.06, 'sine', -40), () => bump('#c'));
  toast(t(s.winner < 0 ? 'noBounce' : s.how === 'own' ? 'ownGoal' : s.how === 'stuck' ? 'stuck' : 'notThisTime'), INK[1]); updateHud();
  later(1300, () => { fx('reset', () => snd.noise(0.12, 0.04, 2200)); finishAttempt(); });
}
const finishPath = () => s.log.slice(attemptStart).map(([from, to]) => DX.findIndex((_, d) => s.g.next[from * 8 + d] === to));
function finishEnd() {
  if (s.winner !== 0 || s.how !== 'goal') return finishMiss();
  fx('goal', cheer);
  toast(t('goal'), INK[0]); updateHud();
  rec.event('finish-solved', { tries: finishTries, lines: s.log.length - attemptStart });
  later(1200, () => finishResult(true));
}
// The card: the player's own line in ink and, when it went another way, the friend's in pencil.
function finishResult(solved) {
  const mine = solved ? finishPath() : [], same = mine.join('') === finish.finish.join('');
  if (!solved) { s = finishPosition(finish); attemptStart = s.log.length; anim = null; queue = []; }
  if (!solved) { const to = finishPosition(finish); for (const d of finish.finish) apply(to, d); s.ball = to.ball; }
  ended = true; reveal = !same; redrawInk();
  bestGoal = passOn(finish, solved && mine.length < finish.finish.length ? mine : finish.finish);
  recEnd(solved ? 'won' : 'lost');
  $('endTitle').textContent = t(solved ? 'scored' : 'finishTheirs');
  $('endTitle').style.color = solved ? INK[0] : '';
  $('endLine').textContent = !solved ? t('finishShown', { n: finish.finish.length }) : same ? t('finishSame') : t('finishPencil', { n: finish.finish.length });
  $('again').textContent = t('finishPlay');
  $('again').disabled = false;
  $('again').parentElement.hidden = false;
  showEnd(solved ? t('solvedTry', { n: finishTries }) : t('noGoal'));
}
let sendTimer = 0;
function sendLabel() { clearTimeout(sendTimer); $('sendGoal').textContent = t(mode === 'finish' ? 'finishPass' : 'finishSend'); }
async function sendGoal() {
  const from = mode, how = await shareText(`${t(mode === 'finish' ? 'finishPassText' : 'finishText')}\n${withSrc(finishUrl(bestGoal))}`);
  rec.event('finish-sent', { mode: from, how });
  if (screen !== 'end' || mode !== from || (how !== 'copied' && how !== 'failed')) return;
  $('sendGoal').textContent = cardWords(lang())[how];
  clearTimeout(sendTimer); sendTimer = setTimeout(sendLabel, 2000);
}

// ---------- the keeper's pages (2026-12-22): defence puzzles, outside the book's count and the daily

let lastStar = null;
const pars = new Map();
const puzzlePar = (i = puzzle) => { if (!pars.has(i)) pars.set(i, solve(fromMoves(PUZZLES[i].w, PUZZLES[i].h, PUZZLES[i].first, PUZZLES[i].moves), 7)?.length ?? 0); return pars.get(i); };
const keeperRec = (i = keeper) => keeperBook[KEEPER[i]?.id];
const keeperSolved = () => KEEPER.filter(p => keeperBook[p.id]?.solved).length;
function storeKeeper() {
  mergeBook(keeperBook, readJson(KEEP, null));
  return writeJson(KEEP, keeperBook);
}
function openKeeper() {
  const open = new Set(); let free = 2;
  KEEPER.forEach((p, i) => { if (keeperBook[p.id]?.solved) open.add(i); else if (free > 0) { open.add(i); free--; } });
  return open;
}
const keeperState = (i = keeper) => { const p = KEEPER[i]; return fromMoves(p.w, p.h, p.first, p.moves); };
const keeperFacts = new Map();
// Every way to finish the turn on this page, searched once: the shortest safe chain and how many ways are safe.
function keeperFact(i = keeper) {
  if (!keeperFacts.has(i)) { const ends = turnEnds(keeperState(i)) || [], safe = ends.filter(e => e.safe).sort((a, b) => a.chain.length - b.chain.length); keeperFacts.set(i, { all: ends.length, safe: safe.length, way: safe[0]?.chain ?? null }); }
  return keeperFacts.get(i);
}
const keeperSafe = () => keeperFact().way;
function startKeeper(i) {
  recEnd('quit');
  snd.unlock();
  keeper = i; misses = 0; revealed = false; mode = 'keeper'; after = []; paused = false; game = 0; score = [0, 0];
  keeperBook[KEEPER[i].id] ??= { tries: 0, solved: false };
  storeKeeper();
  show(null); $('hud').classList.add('on'); $('turn').classList.add('on');
  recStart({ mode: 'keeper', page: i + 1 });
  keeperAttempt();
}
function keeperAttempt() {
  s = keeperState(); attemptStart = s.log.length;
  anim = null; queue = []; botAt = -1; ended = false; reveal = false; pop = null; keeperReply = false;
  layout(); updateHud();
}
// Blue's turn has ended. Red's whole reply turn is searched: with no scoring chain the page is saved; otherwise Red
// draws the chain, so the player sees why that point was not safe.
function keeperJudge() {
  const reply = scoringChain(s);
  updateHud();
  if (!reply) return keeperSaved();
  keeperReply = true;
  toast(t('keeperUnsafe'), INK[1]);
  fx('danger', () => snd.tone(233, 0.25, 0.06, 'sawtooth', -50));
  queue = reply.slice(); turnLen = 0; botAt = clock + 650;
}
function keeperSaved() {
  ended = true;
  mergeBook(keeperBook, readJson(KEEP, null));
  const r = keeperRec();
  if (!r.solved) { r.solved = true; r.at = r.tries; }
  storeKeeper();
  fx('saved', () => { snd.tone(140, 0.12, 0.1, 'sine', -30); [587, 784].forEach((f, i) => setTimeout(() => snd.tone(f, 0.2, 0.07, 'triangle'), 120 + i * 120)); }, () => { bump('#turn'); buzz([30, 40, 60]); });
  toast(t('saved'), INK[0]); $('turnText').textContent = t('saved');
  rec.event('keeper-saved', { n: keeper + 1, tries: r.tries });
  later(1200, keeperResult);
}
function keeperEnd() {
  if (s.winner === 0 && s.how === 'goal') return keeperSaved(); // not possible on the committed pages (bots.mjs), but a goal is never a miss
  ended = true; misses++;
  fx('miss', () => snd.tone(196, 0.3, 0.06, 'sine', -40), () => bump('#c'));
  toast(t(keeperReply ? 'redScores' : s.how === 'own' ? 'ownGoal' : 'stuck'), INK[1]); updateHud();
  const again = () => { fx('reset', () => snd.noise(0.12, 0.04, 2200)); keeperAttempt(); };
  later(1500, () => {
    if (misses % 3) return again();
    keeperAttempt(); ended = true; reveal = true; revealed = true; redrawInk(); toast(t('showSafe'), GRAPHITE);
    later(2600, again);
  });
}
function keeperResult() {
  const r = keeperRec(), last = keeper === KEEPER.length - 1, all = keeperSolved() === KEEPER.length;
  recEnd('won');
  $('endTitle').textContent = t('saved');
  $('endTitle').style.color = INK[0];
  $('endLine').textContent = `${t('keeperTitle')}: ${keeperSolved()}/${KEEPER.length}${all ? ' · ' + t('keeperDone') : ''}`;
  $('again').textContent = last ? t('bookTitle') : t('nextPage');
  $('again').disabled = false;
  $('again').parentElement.hidden = false;
  showEnd(t('savedTry', { n: r.at || r.tries }));
}

// ---------- the last sheet drawn again (2026-12-22 wildcard): tap the picture on the end card

function startLapse() {
  if (!s || lapse || screen !== 'end' || mode === 'table') return;
  const from = setupInk() ? attemptStart : 0, n = s.log.length - from;
  if (n < 1) return;
  lapse = { n: from, next: clock + 450, per: Math.max(22, Math.min(120, 5000 / n)), done: 0 };
  show(null); redrawInk();
  rec.event('lapse', { mode });
  fx('lapse', () => snd.noise(0.1, 0.03, 2600));
}
const lapseBall = () => (lapse.n > 0 ? s.log[lapse.n - 1][1] : s.log[0] ? s.log[0][0] : s.ball);
function lapseStep() {
  if (lapse.done) { if (clock >= lapse.done) endLapse(); return; }
  while (lapse.n < s.log.length && clock >= lapse.next) {
    inkOne(lapse.n); lapse.n++; lapse.next += lapse.per;
    if (lapse.n % 3 === 0 && canSound()) snd.noise(0.03, 0.02, 3000);
  }
  if (lapse.n >= s.log.length) lapse.done = clock + 900;
}
function endLapse() { if (!lapse) return; lapse = null; redrawInk(); show('end'); }

// ---------- the live region: what a screen reader hears (lab-v1s8)

let said = '';
function say(text) { if (!text) return; text = text[0].toLocaleUpperCase(lang()) + text.slice(1); said = text === said ? text + '\u00a0' : text; $('say').textContent = said; }
function sayTurn(a) {
  if (mode === 'demo' || s.winner >= 0) return;
  if (a.bounce && !isBot(a.player) && canTap()) return say(t('sayAgain', { n: legal(s).length }));
  if (mode === 'bot' && a.player === 1 && s.turn === 0) say(t('sayBotDrew', { n: trailOf(s.log, 0).length, rows: s.h - xy(s, s.ball).y }));
}
// The point the ring is on: its direction on screen and what landing there does.
function sayPick() {
  if (!legal(s).includes(keyDir)) return;
  const to = target(s, keyDir), b = viewBall(s.ball), p = viewBall(to), q = xy(s, to), dir = t(dirName(p.x - b.x, p.y - b.y));
  // Played on a copy first: a point with ink is no "draw again" when the ball has nowhere to go from it.
  say(t({ goal: 'sayPickGoal', own: 'sayPickOwn', stuck: 'sayPickStuck', bounce: 'sayPickBounce', ends: 'sayPickEnds' }[pickKind(s, keyDir, { clone, apply })], { dir }));
}
// The legal points swell: asked for by a tap on the ball, and shown after a tap or a key that reached nothing.
function showWays(text) {
  flare = clock;
  fx('show', () => snd.tone(990, 0.05, 0.03, 'sine'));
  say(text ?? t('sayLegal', { n: legal(s).length }));
}
// A refused move says why: the line that way is already drawn (it thickens in pencil), or there is no point there.
function refuse(d, x, y) {
  const to = d >= 0 ? s.g.next[s.ball * 8 + d] : -1;
  if (to >= 0) {
    blocked = { from: s.ball, to, t: clock, sheet: s };
    fx('blocked', () => { snd.tone(170, 0.05, 0.06, 'square', -30); setTimeout(() => snd.tone(140, 0.07, 0.05, 'square', -30), 70); }, () => buzz(12));
    return say(t('sayUsed'));
  }
  if (x !== undefined) missRing = { x, y, t: clock };
  flare = clock;
  fx('missTap', () => snd.tone(150, 0.06, 0.05, 'sine', -40));
  say(d >= 0 ? t('sayWall') : t('sayLegal', { n: legal(s).length }));
}

// ---------- HUD, cards, picture

function updateHud() {
  if (!s) return;
  if (mode === 'daily') {
    $('score').innerHTML = `<div><span class="b">${t('today')}</span><small>${dateLabel(today.date)}</small></div>`;
    renderDailyHud();
  } else if (mode === 'puzzle') {
    $('score').innerHTML = `<div><span class="b">${t('puzzleN', { n: puzzle + 1 })}</span><small>${t('idea_' + PUZZLES[puzzle].id)}</small></div>`;
    $('tag').innerHTML = `${solvedCount()}/${PUZZLES.length}<br>${t('starTag', { n: puzzlePar() })}`;
  } else if (mode === 'keeper') {
    $('score').innerHTML = `<div><span class="b">${t('keeperN', { n: keeper + 1 })}</span><small>${t('keeperGoal')}</small></div>`;
    $('tag').textContent = `${keeperSolved()}/${KEEPER.length}`;
  } else if (mode === 'finish') {
    $('score').innerHTML = `<div><span class="b">${t('finishTitle')}</span><small>${t('finishGoal')}</small></div>`;
    if (misses < 3 || ended) $('tag').textContent = finishTries ? t('finishTry', { n: finishTries }) : '';
    else if (!$('showFinish')) {
      const b = document.createElement('button'); b.id = 'showFinish'; b.textContent = t('finishShow');
      b.onclick = () => { if (mode === 'finish' && !ended && s.winner < 0 && screen === 'play') { anim = null; finishResult(false); } };
      $('tag').replaceChildren(b);
      if (misses === 3) say(t('finishOffer'));
    }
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
    $('tag').textContent = mode === 'bot' && first ? t('smallPitch') : mode === 'bot' && friendly ? t('friendly') : '';
  }
  const p = s.turn, names = (mode === 'bot' ? ['turnYou', 'turnBot'] : mode === 'keeper' ? ['turnKeeper', 'turnKeeperRed'] : setupInk() ? ['turnDaily', 'turnDailyOver'] : ['turnBlue', 'turnRed']).map(k => t(k));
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
  if (mode === 'keeper') { const r = keeperRec(); return t('shareKeeper', { n: keeper + 1, k: r.at || r.tries, done: keeperSolved(), all: KEEPER.length }); }
  if (mode === 'finish') return s.winner === 0 ? t('shareFinish', { n: s.log.length - attemptStart, k: finishTries }) : t('finishTitle');
  const win = score[0] > score[1] ? 0 : 1, a = Math.max(...score), b = Math.min(...score);
  if (mode === 'bot') return t(win === 0 ? 'shareWon' : 'shareLost', { n: matchRung + 1, a: score[0], b: score[1] });
  return t('shareTwo', { name: playerNames()[win], a, b });
}
let matchRung = 0, picLayout = null;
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
  c.font = `700 30px ${handFont()}`;
  // The title shrinks, then the result, until both fit on one row: on the 4 x 6 puzzle they used to overlap.
  const title = mode === 'daily' ? t('pictureTitleDaily', { date: dateLabel(today.date, false) }) : mode === 'puzzle' ? `${t('puzzleN', { n: puzzle + 1 })}` : mode === 'keeper' ? t('keeperN', { n: keeper + 1 }) : t('title');
  const solo = setupInk(), right = solo ? scoreText : `${score[0]} – ${score[1]}`, room = w - pad * 2 - 18;
  let rightSize = 30, titleSize = 30;
  const width = (text, size) => { c.font = `700 ${size}px ${handFont()}`; return c.measureText(text).width; };
  while (titleSize > 16 && width(title, titleSize) + width(right, rightSize) > room) titleSize -= 2;
  while (rightSize > 16 && width(title, titleSize) + width(right, rightSize) > room) rightSize -= 2;
  picLayout = { titleRight: pad + width(title, titleSize), scoreLeft: w - pad - width(right, rightSize), w };
  c.font = `700 ${titleSize}px ${handFont()}`;
  c.fillText(title, pad, pad + 18);
  c.textAlign = 'right'; c.font = `700 ${rightSize}px ${handFont()}`;
  if (solo) { c.fillStyle = mode !== 'daily' || dailyRec.solved ? INK[0] : GRAPHITE; c.fillText(scoreText, w - pad, pad + 18); }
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
// One line under the result: where the player stands on the eight levels and what the match was like, the star in the
// book, how many ways were safe on a keeper's page, the daily's lines against the shortest way.
function pipsHtml() {
  let h = `<span class="pips" role="img" aria-label="${t('ladderAria', { n: more.rung + 1 })}">`;
  for (let i = 0; i < RUNGS; i++) h += `<i class="${i < more.rung ? 'on' : i === more.rung ? 'now' : ''}"></i>`;
  return h + '</span>';
}
function endMoreHtml() {
  if (mode === 'bot' && !friendly) return `${pipsHtml()} ${chainRecord ? t('newBestChain', { n: matchChain }) : matchChain >= 2 ? t('matchStats', { lines: matchLines, chain: matchChain }) : t('matchLines', { lines: matchLines })}`;
  if (mode === 'bot' || mode === 'two') return t('matchLines', { lines: matchLines });
  if (mode === 'puzzle' && lastStar) return t(lastStar.got ? 'starGot' : lastStar.helped ? 'starHelped' : 'starMiss', { n: lastStar.par, k: lastStar.lines });
  if (mode === 'keeper') { const f = keeperFact(); return f.all ? t('keeperWays', { safe: f.safe, all: f.all }) : ''; }
  if (mode === 'daily' && dailyRec?.solved && dailyRec.path && today?.solution) return t('dailyLines', { k: dailyRec.path.length, n: today.solution.length });
  return '';
}
function showEnd(scoreText) {
  if (mode === 'table' && paused) { paused = false; snd.release(); }
  pictureBlob = null; clearToast();
  $('endMore').innerHTML = endMoreHtml(); $('endMore').hidden = !$('endMore').innerHTML;
  // Not on the daily card: its attempt and reload path belong to another change (lab-ff5h).
  // The replay waits for the picture: started in the first 260 ms it used to stop the picture being made, and Save picture then did nothing.
  const replayOk = !(mode === 'table' || mode === 'daily' || s.log.length - (setupInk() ? attemptStart : 0) < 1);
  $('replay').disabled = true;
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
    setTimeout(() => ask === picAsk && pc.toBlob(b => { if (!b || ask !== picAsk) return; pictureBlob = b; picShown = URL.createObjectURL(b); $('pic').src = picShown; $('replay').disabled = !replayOk; }), 0);
  }, 260);
  sendLabel(); $('sendGoal').hidden = !bestGoal || (mode !== 'bot' && mode !== 'finish');
  $('hud').classList.remove('on'); $('turn').classList.remove('on');
  if (mode === 'finish') $('tag').textContent = '';
  show('end'); if (mode !== 'table') endKeys.shown();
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
  nearAny = best;
  return legal(s).includes(best) ? best : -1;
}
let nearAny = -1; // the point the last tap was nearest to, legal or not: refuse() says why it was refused
canvas.addEventListener('pointerdown', e => {
  if (lapse) return endLapse();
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
  // A tap on the ball spends nothing and shows where it can go (lab-1jac).
  if (distance <= ballRadius(L.cell) || (!g.moved && distance < L.cell * 0.35)) return showWays();
  nearAny = -1;
  const d = g.moved ? aimFrom(e.clientX - b.x, e.clientY - b.y) : nearest(e.clientX, e.clientY);
  // A tap that draws nothing: a ring where the finger was and a dull tick, or the used line shown (refuse).
  if (d < 0) return refuse(nearAny, e.clientX, e.clientY);
  if (mode === 'table') {
    snd.unlock();
    if (room.move([d])) watchRoomLag();
  } else startSegment(d, humanDur());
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
let keyLast = '', keyNone = false;
function keyPick(k, name) {
  const b = viewBall(s.ball);
  const side = legal(s).map(d => { const p = viewBall(target(s, d)), len = Math.hypot(p.x - b.x, p.y - b.y) || 1; return [d, ((p.x - b.x) * k[0] + (p.y - b.y) * k[1]) / len]; })
    .filter(a => a[1] > 0.01).sort((a, c) => c[1] - a[1]).map(a => a[0]);
  const again = keyLast === name; keyLast = name;
  keyNone = !side.length;
  if (keyNone) return keyDir;
  const i = side.indexOf(keyDir);
  return again && i >= 0 ? side[(i + 1) % side.length] : side[0];
}
function keyMove(e) {
  if (onControl(e) || e.target !== canvas || !canTap()) return;
  const k = arrow(e);
  if (k) {
    e.preventDefault(); keyDir = keyPick(k, e.key);
    // No free point that way: a tick and the reason, where the arrow used to do nothing.
    // A held arrow cycles the ring about 16 times a second: it is announced once, when the key is let go.
    if (e.repeat) keyHeld = true;
    else if (keyNone) { fx('missTap', () => snd.tone(150, 0.06, 0.05, 'sine', -40)); say(t('sayNone')); } else sayPick();
    return;
  }
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault(); if (e.repeat) return;
  if (!legal(s).includes(keyDir)) return showWays(t('sayPickFirst')); // Enter with no ring used to do nothing
  const d = keyDir; keyDir = -1;
  if (mode === 'table') { snd.unlock(); if (room.move([d])) watchRoomLag(); } else startSegment(d, humanDur());
}

function pause() {
  if (lapse) return endLapse();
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
  closeFinishLink();
  paused = false; snd.release(); mode = 'demo'; game = 0; after = []; lapse = null; friendly = false;
  $('hud').classList.remove('on'); $('turn').classList.remove('on');
  show('menu'); refreshMenu(); kickOff();
}
function refreshMenu() {
  const picked = set.get('bot'), fr = set.get('pitch') !== 'classic' || picked !== 'ladder';
  $('playSub').textContent = save.played === 0 ? t('firstMatch') : fr ? t('friendlySub', { level: rungName(picked === 'ladder' ? more.rung : +picked - 1), pitch: t('pitch_' + set.get('pitch')) }) : t('bestOf', { level: rungName(more.rung) });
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
nameBox($('friendName'));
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
  if (result !== 'shared') $('roomLinkField').hidden = false;
  if (result === 'shown') $('roomLink').select();
};
$('roomLeave').onclick = toMenu;
$('roomRetry').onclick = () => { const code = room.code; room.leave(); watchRoomReach(); room.open(code); };
$('roomBot').onclick = () => { toMenu(); startMatch('bot'); };
$('pauseBtn').onclick = pause;
$('resume').onclick = resume;
$('restart').onclick = () => (mode === 'puzzle' ? startPuzzle(puzzle) : mode === 'keeper' ? startKeeper(keeper) : mode === 'finish' ? restartFinish() : startMatch(mode));
$('quit').onclick = toMenu;
$('endMenu').onclick = toMenu;
$('again').onclick = () => {
  if (mode === 'table') {
    if (room.again()) recordRoomVote(roomSeat);
  } else if (mode === 'puzzle') {
    if (puzzle < PUZZLES.length - 1 && openPuzzles().has(puzzle + 1)) startPuzzle(puzzle + 1);
    else { toMenu(); bookCard(); }
  } else if (mode === 'keeper') {
    if (keeper < KEEPER.length - 1 && openKeeper().has(keeper + 1)) startKeeper(keeper + 1);
    else { toMenu(); bookCard(); }
  } else if (mode === 'finish') { closeFinishLink(); startMatch('bot'); }
  else startMatch(mode, mode === 'bot' && nextPlan ? nextPlan : undefined);
};
$('next').onclick = () => { show(null); game++; kickOff(); };
$('savePic').onclick = savePicture;
$('replay').onclick = startLapse;
$('sendGoal').onclick = sendGoal;
$('finishTry').onclick = startFinish;
$('finishMenu').onclick = toMenu;
// Options: the settings and the records, reached from the menu and from the pause card.
const drawPanel = set.panel($('setPanel'), {
  label: id => t('set_' + id),
  name: (id, v) => (id === 'bot' ? (v === 'ladder' ? t('bot_ladder') : v) : t(`${id}_${v}`)),
  what: id => (id === 'bot' ? t('friendlyNote') : ''),
});
function drawOptions() {
  drawPanel();
  const r = best.get();
  $('recordsLine').textContent = t('recordsLine', { chain: r.chain, top: r.top || '–', stars: r.stars, all: PUZZLES.length });
}
function openOptions(from) { optionsFrom = from; drawOptions(); show('options'); }
$('optMenu').onclick = () => openOptions('menu');
$('optPause').onclick = () => openOptions('paused');
$('optBack').onclick = () => { show(optionsFrom); if (optionsFrom === 'menu') refreshMenu(); };
$('soundMenu').onclick = toggleSound;
$('soundPause').onclick = toggleSound;
let keyHeld = false;
addEventListener('keyup', e => { if (keyHeld && arrow(e)) { keyHeld = false; if (canTap() && !keyNone) sayPick(); } });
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
  if (mode === 'keeper' && s.log.length === attemptStart) { const way = keeperSafe(); if (way?.length) return viewBall(target(s, way[0])); }
  // On a friend's position the finger shows a safe line, never the friend's first one.
  if (mode === 'finish') { const d = finishPoint(); return d < 0 ? null : viewBall(target(s, d)); }
  let best = null;
  for (const d of legal(s)) { const p = viewBall(target(s, d)); if (!best || Math.abs(p.x - W / 2) < Math.abs(best.x - W / 2)) best = p; }
  return best;
};
const help = hint(canvas, {
  kind: 'tap', label: t('hintLabel'), key: 'pitch:hint', manual: true, left: () => hintPoint()?.x ?? null, played: !!loaded && (loaded.played > 0 || Object.keys(loaded.daily || {}).length > 0),
  when: () => canTap() && (mode !== 'finish' || finishPoint() >= 0),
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
  if (screen === 'options') drawOptions();
  if (screen === 'finishCard') finishCard();
  if ($('showFinish')) $('showFinish').textContent = t('finishShow');
  sendLabel();
  if (screen === 'end') { $('endMore').innerHTML = endMoreHtml(); $('endMore').hidden = !$('endMore').innerHTML; }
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
  get matchChain() { return matchChain; }, get nextPlan() { return nextPlan; },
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
  get trail() { return trailSegs().map(e => [e[0], e[1], e[2]]); },
  get keeper() { return mode === 'keeper' ? { n: keeper + 1, misses, reply: keeperReply, attemptStart, ...keeperRec(), ...keeperFact() } : null; },
  get lapse() { return lapse ? { n: lapse.n, of: s.log.length } : null; },
  get picLayout() { return picLayout; },
  get friendly() { return friendly; },
  get bestGoal() { return bestGoal; },
  get hint() { return hintPoint(); },
  get finish() { return mode === 'finish' ? { point: finishPoint(), tries: finishTries, misses, attemptStart, reveal, way: finish.finish.slice() } : null; },
  get said() { return $('say').textContent; },
  get records() { return best.get(); },
  get betweenTop() { return $('between').classList.contains('top'); },
  option(id, value) { return value === undefined ? set.get(id) : set.set(id, value); },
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
// host=1: the table this player set in a club's room (today/clubroom.js). They are seated at once, with the link to send.
const hosting = new URLSearchParams(location.search).get('host') === '1';
if (linkedRoom && (hosting || seated(linkedRoom))) openRoom(linkedRoom, hosting);
else if (!linkedRoom && new URLSearchParams(location.search).has(FINISH)) { kickOff(); finish = readFinish(new URLSearchParams(location.search).get(FINISH)); finishCard(); }
else { kickOff(); if (linkedRoom) { friendCard(); $('joinCode').value = linkedRoom; } }
requestAnimationFrame(frame);

// The notice is on the menu card, which is on screen before Play; the switch is on the pause card (the table menu at a table).
rec.notice($('menu').firstElementChild);
rec.notice($('friendCard').firstElementChild); // a friend's link opens on this card, before any Play
rec.toggle($('friendCard').firstElementChild);
rec.notice($('finishCard').firstElementChild); // and so does a friend's position
rec.toggle($('finishCard').firstElementChild);
rec.toggle($('paused').firstElementChild);
