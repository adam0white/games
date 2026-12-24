import { approaches, opening as openOn, worth, forecast, doomed, noneKeeps, winKnown, fewestTurns, cutOff, findWin, before, partWays } from './ways.js';
import * as bots from './bots.js';
import { books as BOOKS, slots as SLOTS, tidy, restore } from './storage.js';
import { tableMap } from './map.js';
import { readJson, writeJson } from '../kit/save.js';
import { lab } from '../kit/lab.js';
import { screens } from '../kit/screens.js';
import { settings } from '../kit/settings.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { keyAssist, keyLine } from '../kit/keys.js';
import { playZoom } from '../kit/zoom.js';
import { hubLink } from '../kit/home.js';
import { utcDay, upTo } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { LEVELS, WELL, W, N, NEED, near, HOLD, start, replay, save, play, ask, preview, saved, whoAnswers, legal, route, reach, price, joined, guests, stepsFrom, crowns, dist, friendFar, friendIsFar, ribbonFor, mood, lead, ORDER } from './sim.js';
import { answer } from './people.js';
import { puzzles } from './puzzles.js';
import { table3d, cloths, looks } from './scene.js';
import { t, lang, apply, flags, peoples, nameOf, firstName, ideas, say, chat, tale } from './words.js';
import { audio } from './sound.js';

const $ = id => document.getElementById(id);
const text = (id, value) => { $(id).textContent = value; };
const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
const el = (tag, content, cls) => { const e = document.createElement(tag); if (content != null) e.textContent = content; if (cls) e.className = cls; return e; };
const query = new URLSearchParams(location.search);
const auto = query.get('auto') === '1';
playZoom({ surface: '#valley' });
hubLink('#more', { lang });
hubLink('#moreEnd', { lang });
const rec = auto ? null : lab('threecrowns', { lang, version: '1', notice: 'a' });
rec?.notice($('notice'));
rec?.toggle($('record'));

// Boards the reference bot wins: a seed that was never won could be a supper nobody can serve.
// If a rule number in sim.js changes, run `node boards.mjs check`, and search again if a board is lost. After release the daily list only grows, with a new step.
// boards.mjs also says what each level's list is ordered for. On level 4 the first eight are, by hand, the boards where a good plan made without
// the rain is washed, blocked or lost by it (2026-12-24).
const BOARDS = [[3, 4, 7, 9, 11, 12, 14, 1, 2, 5, 8, 10], [88, 4, 14, 16, 8, 1, 2, 3, 5, 6, 7, 9], [8, 24, 58, 71, 10, 12, 9, 17, 1, 7, 11, 14],
  [3, 27, 47, 98, 80, 89, 108, 121, 15, 46, 115, 111], [9, 11, 13, 19, 40, 44, 47, 53, 56, 2, 58, 3], [129, 51, 68, 5, 6, 36, 53, 58, 59, 148, 61, 115]];
const DAYS = [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 18, 21, 22, 24, 25, 26, 27, 28, 29, 34, 36, 37, 38, 41, 42, 43, 44, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 58, 60, 62, 64, 65, 66, 67, 68, 69,
  70, 71, 72, 73, 74, 79, 81, 82, 83, 84, 85, 86, 87, 88, 90, 91, 93, 94, 95, 96, 98, 99, 100, 105, 107, 108, 109, 111, 112, 114, 115, 117, 118, 120, 121, 122, 123, 124, 125, 126, 127,
  129, 130, 131, 132, 133, 134, 136, 137, 138, 140, 141, 142, 143, 147, 148, 149, 150, 151, 154, 157, 162, 165, 166, 167, 169, 173, 174, 176, 178, 179, 181], DAY_STEPS = [['', 120]], DAY_LEVEL = 4;
const daySeed = day => 5000 + DAYS[Math.floor(Date.parse(day + 'T00:00:00Z') / 864e5) % upTo(DAY_STEPS, day)];

const KEY = 'threecrowns:table', CLOTH_AT = [0, 2, 5, 8];
const prefs = { 'boardStyle': ['valleyView', 'mapView'], 'look': looks, 'cloth': cloths, 'sound': ['on', 'off'], 'motion': ['full', 'still'], 'lossMarks': ['on', 'off'] }; // quoted: these names are also word keys (scripts/i18n.test.mjs)
const defaults = { boardStyle: 'valleyView', look: looks[0], cloth: cloths[0], sound: 'on', motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'full',
  lossMarks: 'off' }; // off: a mark on one answer of several nearly always left a single answer without it, so the page chose for the player (NOTES.md)
const stored = auto ? null : readJson(KEY);
const data = tidy(stored, prefs, defaults);
let seen = JSON.parse(JSON.stringify(data)); // the save as this tab last knew it
function absorb(other) { // another tab may have saved since: what this tab did not touch comes from there, and nothing won is ever lost
  if (other?.v !== 1) return;
  other = tidy(other, prefs, defaults);
  for (const key in other) if (key !== 'unlocked' && !BOOKS.includes(key) && JSON.stringify(data[key]) === JSON.stringify(seen[key])) data[key] = other[key];
  data.unlocked = Math.max(data.unlocked, other.unlocked);
  for (const key of BOOKS) for (const k in other[key]) data[key][k] = key === 'stars' ? data[key][k] | other[key][k] : Math.max(data[key][k] || 0, other[key][k]);
  seen = JSON.parse(JSON.stringify(other));
}
const found = () => ORDER.filter(k => data.ideas[k]).length;
const clothOpen = c => found() >= (CLOTH_AT[cloths.indexOf(c)] ?? 0);
for (const [key, values] of Object.entries(prefs)) if (!values.includes(data[key]) || (key === 'cloth' && !clothOpen(data.cloth))) data[key] = defaults[key];
function warning(id) { text('warning', t(id)); $('warning').hidden = false; }
function persist() {
  if (auto) return;
  absorb(readJson(KEY));
  if (writeJson(KEY, data)) seen = JSON.parse(JSON.stringify(data)); else warning('storage');
}
if (!auto) addEventListener('storage', e => { if (e.key === KEY) { absorb(readJson(KEY)); selectBoard(); if (screen === 'menu') menu(); } });
const options = settings('threecrowns', Object.fromEntries(Object.entries(prefs).map(([id, values]) => [id, { values, live: true, def: () => data[id] }])), { rec });
const { cue, snd, music } = audio(() => !auto && data.sound === 'on', rec, lang);
// The transparent input canvas stays on top in either view. WebGL and 2D
// cannot share a context. Both canvases fill the same fixed board rectangle.
const map = tableMap($('paper'));
let valley, boardView;
try {
  if ($('valley').getContext('webgl2', { antialias: true, powerPreference: 'low-power' })) valley = table3d($('valley'));
} catch (error) { console.error(error); }
function selectBoard() {
  boardView = valley && data.boardStyle === 'valleyView' ? valley : map;
  $('board').classList.toggle('flat', boardView === map);
}
selectBoard();
$('valley').addEventListener('webglcontextlost', () => { valley = null; selectBoard(); });
// The menu opens on the game that is still unfinished, the last one played first.
const open0 = [data.at, 'current', 'dailyRun', 'puzzleRun'].find(k => SLOTS.indexOf(k) >= 0 && SLOTS.indexOf(k) < 3 && data[k]);
let screen, previous, bookFrom, daily = open0 === 'dailyRun', puzzle = open0 === 'puzzleRun' ? puzzles.findIndex(p => p.id === data.puzzleRun.puzzle) : -1, level = open0 === 'current' ? data.current.setup.level : !data.current && data.lost ? data.lost.setup.level : Math.min(LEVELS.length - 1, data.unlocked);
let state, day = '', line = [], drawn = null, heard = null, ghost = null, pick = null, voice = '', teach = '', asked = '', hint = '', news = null;
let scout = null, about = '', hover = null, rewound = false, lock = 0, restLock = 0, sought = null, tap = null, sure = null, lesson = null, showed = '', first = {}; // scout: what somebody out of reach would say today
let met = new Set(), told = new Map(), doubt = new Set(), yesOn = {}; // who the player has heard this supper, what they said, who would now say something else, and a yes found by hand
let anchor = WELL, keys = false, held = -1, bumped = -1, bumpUntil = 0, anim = null, supper = null, facts = null, teller = null, keyboard = false, finale = false; // finale: the crown who is asked now would win the supper
const show = screens(['menu', 'options', 'game', 'end', 'people'], page => {
  screen = document.body.dataset.screen = page;
  $('pause').hidden = page === 'end';
  text('pause', page === 'menu' ? t('options') : 'II'); $('pause').setAttribute('aria-label', t(page === 'menu' ? 'options' : 'pause'));
  window.scrollTo(0, 0);
});
const motion = () => !auto && data.motion === 'full' && boardView === valley;
const slot = () => puzzle >= 0 ? 'puzzleRun' : daily ? 'dailyRun' : 'current';
const starKey = () => day || 'L' + level;
const mask = () => data.stars[starKey()] | 0;
const starText = m => [1, 2, 4].map(b => m & b ? '★' : '☆').join('');
const runName = () => puzzle >= 0 ? puzzles[puzzle].name : t(LEVELS[state.setup.level].id);
const limit = () => puzzle >= 0 ? puzzles[puzzle].moves.length + puzzles[puzzle].turns : state.L.turns;
const dueOn = h => Math.min(h.due, limit()); // a ribbon cannot outlast the evening
const crowned = s => { const j = joined(s); return s.halls.filter(h => h.seat && j[h.c] >= 0).length; }; // only these count for the win
const same = (a, b) => Boolean(a && b) && a.kind === b.kind && a.i === b.i;
const over = s => s.out || (s.turn > limit() ? 'lost' : '');
const lastTurn = s => !over(s) && s.turn === limit();
const homeAt = c => state.hs.findIndex(h => h.c === c && !h.left);
const whoAt = c => { let i = homeAt(c); if (i < 0) i = state.hs.findIndex(h => h.keep === c && !h.seat && !h.left); if (i >= 0) return { kind: 'home', i }; i = state.halls.findIndex(h => h.c === c); return i >= 0 ? { kind: 'hall', i } : null; };
const person = w => w.kind === 'hall' ? state.halls[w.i] : state.hs[w.i];
const human = w => w && (w.kind === 'hall' ? { kind: 'hall', i: w.i } : { kind: 'home', i: w.i });
const home = i => ({ kind: 'home', i });
const tight = words => words.replaceAll(' ', '\u00a0'); // a price never breaks over two lines
const planksWord = n => tight(t(n === 1 ? 'cost1' : n ? 'cost' : 'cost0', { n }));
const focus = e => e?.focus({ preventScroll: true });
const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + t('and') + names.at(-1);
const stepWord = n => t(n === 1 ? 'step1' : 'steps', { n });

// A face, drawn here. Brows and mouth follow the people's flag; a crown wears one.
function face(cv, w, feel) {
  const g = cv.getContext('2d'), p = w.kind === 'hall' ? w.i : w.i % 3, k = w.kind === 'hall' ? 3 : w.i / 3 | 0, s = cv.width / 96, m = { warm: 1, even: .2, cool: -.9 }[feel] ?? .4;
  const oval = (c, x, y, a, b, r0 = 0, r1 = 7) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, r0, r1); g.fill(); };
  const path = (c, ...q) => { g.fillStyle = c; g.beginPath(); q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); };
  g.save(); g.scale(s, s); g.fillStyle = ['#cfe6c0', '#c6e0f5', '#ecd0e6'][p]; g.fillRect(0, 0, 96, 96);
  const skin = ['#efc3a0', '#c98f68', '#8f5f45', '#e2ad86'][(k + p) % 4], thin = p === 0 ? .84 : p === 1 ? 1.12 : 1;
  oval(flags[p], 48, 104, 38, 26);
  if (p === 0) { g.fillStyle = skin; g.fillRect(40, 66, 16, 20); }
  oval(skin, 48, 53, 25 * thin, 28);
  if (p === 0) { path('#7a4a22', [30, 34], [35, 6], [61, 6], [66, 34]); g.fillStyle = flags[0]; g.fillRect(31, 26, 34, 6); oval('#7a4a22', 48, 34, 30, 4); }         // a tall hat
  if (p === 1) { oval('#f0c64a', 48, 34, 31, 21, Math.PI, 0); oval('#dba92f', 48, 35, 37, 5); g.fillStyle = '#d8584a'; g.fillRect(24, 76, 48, 9); }                  // a rain hat and a scarf
  if (p === 2) { path('#6a4f96', [22, 36], [48, 10], [84, 26], [74, 36]); oval('#fff3da', 85, 28, 6, 6); g.fillStyle = '#fff3da'; g.fillRect(22, 32, 52, 7); }       // a nightcap
  if (k === 3) { path('#ffd75e', [28, 24], [28, 5], [38, 15], [48, 2], [58, 15], [68, 5], [68, 24]); for (const x of [36, 48, 60]) oval('#d8584a', x, 19, 2.5, 2.5); }
  g.strokeStyle = g.fillStyle = '#241519'; g.lineWidth = 3; g.lineCap = 'round';
  const stroke = f => { g.beginPath(); f(); g.stroke(); };
  for (const [x, d] of [[39, 1], [57, -1]]) {
    if (p === 2) { stroke(() => g.arc(x, 50, 4, .3, 2.8)); } else oval('#241519', x, 51, 3, 3.4);
    stroke(() => { g.moveTo(x - 5, 42 + m * 1.5 * d); g.lineTo(x + 5, 42 - m * 1.5 * d); });
  }
  oval('#00000018', 48, 60, 5, 4);
  if (k === 1) for (const x of [42, 54]) oval('#5a3a26', x, 66, 8, 3.5);
  if (k === 2) { g.lineWidth = 1.8; for (const x of [39, 57]) stroke(() => g.arc(x, 51, 7.5, 0, 7)); g.lineWidth = 3; }
  stroke(() => { g.moveTo(40, 71 - m); g.quadraticCurveTo(48, 71 + m * 7, 56, 71 - m); });
  g.restore();
}

// ---- menu ----
function fresh() {
  day = daily ? utcDay() : '';
  if (puzzle >= 0) { const { setup, moves } = puzzles[puzzle]; return replay({ v: 1, setup, moves }); }
  const list = BOARDS[level];
  return daily ? start({ level: DAY_LEVEL, seed: daySeed(day) }) : start({ level, seed: list[(data.tries[level] | 0) % list.length] });
}
function menu() {
  show('menu'); apply(); document.title = t('title'); music.draw();
  anim = supper = sure = null; clear();
  if (puzzle >= puzzles.length) puzzle = -1;
  state = fresh();
  const short = puzzle >= 0, index = short ? puzzle : level, count = short ? puzzles.length : LEVELS.length, locked = !short && !daily && level > data.unlocked;
  text('eyebrow', t('subtitle')); text('title', t('title'));
  pressed($('daily'), daily); pressed($('campaign'), !daily && !short); pressed($('puzzles'), short);
  $('puzzles').hidden = !puzzles.length;
  for (const [id, key] of [['daily', 'dailyRun'], ['campaign', 'current'], ['puzzles', 'puzzleRun']]) if (data[key]) $(id).append(' •'); // an unfinished one waits there
  $('prev').hidden = $('next').hidden = daily;
  $('prev').disabled = index === 0; $('next').disabled = index === count - 1;
  text('where', (daily ? day + ' UTC' : `${index + 1} / ${count}`) + ' · ' + runName() + (short ? data.solved[puzzles[puzzle].id] ? ' ✓' : '' : mask() ? ' ' + starText(mask()) : ''));
  const p = short && puzzles[puzzle];
  text('goals', short || locked ? '' : [1, 2, 3].map(i => '★ ' + t('star' + i, { n: wanted(state) })).join('   ') + (daily ? '' : '. ' + t('starsAdd')));
  text('problem', locked ? t('locked') : short ? p.info + ' ' + t(p.turns === 1 ? 'solve1' : 'solve', { n: p.turns }) : (daily ? t('dailyInfo') + ' ' : '') + t(LEVELS[state.setup.level].id + 'Info'));
  $('play').disabled = locked;
  const run = data[slot()];
  $('resume').hidden = !run; $('resume').className = run && !locked ? 'primary' : ''; $('play').className = run && !locked ? '' : 'primary';
  text('play', t(run && !locked ? 'fresh' : 'play'));
  if (run) text('resume', t('resume') + ' · ' + (run.puzzle ? puzzles.find(q => q.id === run.puzzle)?.name ?? '' : run.day || t(LEVELS[run.setup?.level]?.id ?? '')));
  $('lastSupper').hidden = !data.won;
  $('lostBack').hidden = daily || short || !!data.current || data.lost?.setup.level !== level;
}
$('prev').onclick = () => { if (puzzle >= 0) puzzle--; else level--; menu(); };
$('next').onclick = () => { if (puzzle >= 0) puzzle++; else level++; menu(); };
$('daily').onclick = () => { puzzle = -1; daily = true; menu(); };
$('campaign').onclick = () => { puzzle = -1; daily = false; menu(); };
$('puzzles').onclick = () => { daily = false; puzzle = Math.max(0, puzzles.findIndex(p => !data.solved[p.id])); menu(); };

// A new supper would throw away an unfinished one: the button says so and wants a second press.
function begins(id, go) {
  $(id).onclick = () => {
    const run = data[slot()], q = run && puzzles.find(p => p.id === run.puzzle), made = run ? run.moves.length - (q?.moves.length ?? 0) : 0;
    if (auto || made < 1 || sure === id) { sure = null; return go(); }
    sure = id; text(id, t('sureGo', { name: q?.name ?? (run.day || t(LEVELS[run.setup.level].id)), n: made + 1 }));
  };
}

function preferences() {
  $('prefs').replaceChildren();
  for (const id of Object.keys(prefs)) {
    const row = el('p'); row.append(t(id), el('br')); row.setAttribute('role', 'group'); row.setAttribute('aria-label', t(id));
    for (const value of prefs[id]) {
      const unavailable = value === 'valleyView' && !valley, shut = id === 'cloth' && !clothOpen(value), name = id === 'cloth' ? clothName(value) : t(value);
      const b = el('button', shut ? name + ' · ' + t('clothLocked', { n: CLOTH_AT[cloths.indexOf(value)] }) : name);
      b.disabled = shut || unavailable;
      pressed(b, (id === 'boardStyle' && !valley ? 'mapView' : data[id]) === value);
      b.onclick = () => { options.track(id, value, data[id]); data[id] = value; persist(); selectBoard(); preferences();
        focus($('prefs').querySelector('[data-value="' + value + '"]')); };
      b.dataset.value = value; row.append(b);
    }
    $('prefs').append(row);
  }
}
const clothName = c => c[0].toUpperCase() + c.slice(1);
$('rules').replaceChildren(...Array.from({ length: 12 }, (_, i) => { const [head, body] = t('rule' + (i + 1)).split('|'), d = el('details'); d.open = i < 2; d.append(el('summary', head), el('p', body)); return d; }));
function pause() {
  if (screen !== 'menu' && screen !== 'game') return;
  previous = screen; held = -1; snd.hold(); show('options'); preferences();
  $('leave').hidden = $('anew').hidden = previous !== 'game'; text('anew', t('again')); anew = false;
  $('tonight').hidden = previous !== 'game' || puzzle >= 0; // the stars, as they stand now
  if (!$('tonight').hidden) $('tonight').replaceChildren(el('b', t('starsNow')), ...[t('star1'), t('starTurns', { n: state.L.turns - 1 }), t('starGuests', { n: atTable(state), m: wanted(state) })].map((x, i) => el('span', (mask() & 1 << i ? '★ ' : '☆ ') + x)));
  text('return', t(previous === 'game' ? 'resume' : 'close')); focus($('return'));
}
function unpause() { snd.release(); if (previous === 'menu') menu(); else { show('game'); render(); } focus($('pause')); }
$('pause').onclick = pause;
$('return').onclick = unpause;
let anew = false; // a puzzle starts again at once; a supper wants a second press
$('anew').onclick = () => { if (puzzle < 0 && state.moves.length && !anew) { anew = true; return text('anew', t('againSure')); } rec?.end('restart', { turn: state.turn }); snd.release(); again(); };
$('leave').onclick = () => { rec?.end('left', { turn: state.turn }); snd.release(); menu(); focus($($('resume').hidden ? 'play' : 'resume')); };
onLeave(() => { if (!auto && screen === 'game') pause(); });

// The people's book: who they are, what they hold to, and the ideas the player has taken.
function book(from) {
  bookFrom = from; show('people'); focus($('shut'));
  $('cards').replaceChildren(...peoples.map((p, i) => {
    const card = el('article'), cv = el('canvas'), n = data.met[i] | 0; card.style.setProperty('--flag', flags[i]);
    cv.width = cv.height = 144; face(cv, { kind: 'hall', i }, 'warm');
    card.append(cv, el('b', p.name), el('em', p.says), el('span', t(n === 1 ? 'seated1' : n ? 'seated' : 'seated0', { n })));
    return card;
  }));
  text('count', t('bookInfo', { n: found() }));
  $('ideas').replaceChildren(...['elbow', 'draught', 'first', ...ORDER.filter(k => !['elbow', 'draught', 'first'].includes(k))].map(k => {
    const got = data.ideas[k], li = el('li', null, got ? '' : 'none');
    li.append(el('b', got ? t('idea' + k, { name: t(k === 'alone' ? 'aCousin' : 'aNeighbour') }) : '?'), el('span', got ? ideas[k] : t('unknown')));
    return li;
  }));
}
$('book').onclick = () => book('menu');
$('bookEnd').onclick = () => book('end');
$('shut').onclick = () => { if (bookFrom === 'menu') menu(); else show('end'); focus($(bookFrom === 'menu' ? 'book' : 'bookEnd')); };

// ---- drawing the line ----
function clear() { finale = false; sought = tap = null; line = []; heard = ghost = pick = news = scout = hover = null; voice = teach = asked = hint = about = ''; anchor = WELL; held = -1; }
function setLine(next, note = '', far = null, tell = '', want = null) {
  sought = want;   line = next; hint = note; news = null; scout = far; about = tell;
  heard = line.length ? ask(state, line) : null;
  ghost = heard?.replies.includes('theirs') ? preview(state, line, heard) : null;
  const w = heard?.w;
  finale = w?.kind === 'hall' && heard.replies[0] === '' && state.L.goal > 1 && forecast(state, line, '').effect === 'winsNow';
  if (w) {
    pick = human(w); if (heard.verdict === 'assented') yesOn[pick.kind + pick.i] = { state, by: { ...heard, way: line } }; hear(pick);
    const why = heard.own || lead(heard.why), id = [w.kind, w.i, why, heard.verdict].join();
    if (id !== asked) { // one person, one answer: the words stay while the line around it is redrawn
      asked = id; teach = why && !data.taught[why] && !data.taught['see' + ({ tiff: 'foe', feud: 'foe' }[why] || why)] && (first[why] ??= w.kind + w.i) === w.kind + w.i ? why : ''; // one person explains it, the next ones only say it
      voice = teach ? say('t' + why, w.p) : say(why || (finale ? 'finale' : w.kind === 'hall' ? 'crowned' : 'yes'), w.p);
      cue(heard.verdict === 'assented' ? 'yes' : 'no');
      rec?.event('ask', { turn: state.turn, kind: w.kind, who: w.i, why: heard.why, verdict: heard.verdict, replies: heard.replies });
    }
  } else asked = teach = '';
  render();
}
const can = c => { const i = line.indexOf(c); return i >= 0 || table[c] >= 0 || (!heard?.w && legal(state, [...line, c])); };
let table = []; // steps from the well for every joined cell, -1 elsewhere
const byHand = () => line.length > 0 && line === drawn; // the player drew this very line; the page never swaps it for another
const draw = next => { drawn = next; setLine(next); };
function extend(c) {
  const i = line.indexOf(c);
  if (i >= 0) { if (i < line.length - 1) { cue('back'); pick = null; draw(line.slice(0, i + 1)); } }
  else if (table[c] >= 0) { anchor = c; if (line.length) { cue('back'); pick = null; setLine([]); } }
  else { cue('tick'); draw([...line, c]); }
}
function refuse(c) {
  bumped = c; bumpUntil = time + .5;
  const w = whoAt(c), free = near[c].some(n => n === (line.at(-1) ?? anchor)) && price(state, [...line, c]) > state.planks;
  hint = t(free ? 'poor' : 'noCell');
  render();
}
function toward(at, c) { // the neighbouring cells that lead from one cell to another, the longer way first
  const dx = c % W - at % W, dy = (c / W | 0) - (at / W | 0), step = [...(dx ? [at + Math.sign(dx)] : []), ...(dy ? [at + Math.sign(dy) * W] : [])];
  return Math.abs(dy) > Math.abs(dx) ? step.reverse() : step;
}
function drawTo(c) { // follow a pointer that may have jumped several cells
  for (let n = 0; n < 16; n++) {
    const at = line.at(-1) ?? anchor, step = toward(at, c);
    if (!step.length) return;
    if (heard?.w && !line.includes(c) && table[c] < 0) { // the line ends at a door; a finger that goes on to open ground takes it off again
      const short = line.slice(0, -1), on = toward(short.at(-1) ?? anchor, c).find(x => x === at || line.includes(x) || table[x] >= 0 || legal(state, [...short, x]));
      if (on === undefined || on === at) return;
      cue('back'); pick = null; draw(short); continue;
    }
    const next = step.find(can);
    if (next === undefined) { if (!heard?.w && bumped !== step[0]) refuse(step[0]); return; }
    extend(next);
  }
}
function aim(c, cheapest = false) { // the way a name opens on, or the cheapest way to a cell; if there is none, up to the bees that close it
  const w = whoAt(c), to = w ? person(w).c : c, lost = w && person(w).seat, way = cheapest || !w ? wayTo(to) : wayFor(w), name = w && nameOf(state, w);
  let ok = way || []; while (ok.length && !legal(state, ok)) ok = ok.slice(0, -1);
  const met2 = ok.length && ask(state, ok).w, a = w && !lost && way && !met2 ? ask(state, way) : null, far = a && same(human(a.w), w) ? { ...a, way } : null;
  pick = w; cue('select'); if (far) hear(w);
  const tell = w && !lost && w.kind === 'home' && c === state.hs[w.i].keep ? t('keepIs', { name: firstName(state, w), what: t('keeps' + w.i % 3) }) : '';
  const other = met2 && w && !same(human(met2), w) && !(w.kind === 'home' && c === state.hs[w.i].keep) ? w : null;
  setLine(ok, met2 ? '' : !way ? w ? t('noWay', { name }) : t('noCell') : lost ? t('cutGuest', { name })
    : w || !ok.length ? t(w ? 'short' : 'short0', { name, n: price(state, way), m: state.planks }) + ' ' + t(ok.length ? 'shortLay' : 'shortRest') : '', far, tell, other);
}
const wayFor = w => { const h = person(w), way = wayTo(h.c); return puzzle < 0 && !h.seat && way?.at(-1) === h.c ? openOn(state, h.c) : way; }; // in a puzzle the better way is often the answer
function wayTo(to, s = state) { // the cheapest open way; if there is none, up to the bees that close it. It ends where the table begins again
  let way = route(s, to);
  if (!way) { way = route(s, to, { through: true }); const k = way?.findIndex(x => s.hs.some(h => h.keep === x && !h.seat && !h.left)); if (k >= 0) way = way.slice(0, k + 1); }
  while (way?.length && s.table.includes(way.at(-1))) way.pop();
  return way;
}
const views = new WeakMap();
const at = (s, w) => w.kind === 'hall' ? s.halls[w.i] : s.hs[w.i];
function view(w, s = state) { // what this person would say today if the table came by the cheapest way
  if (!views.has(s)) views.set(s, {});
  const by = views.get(s), id = w.kind + w.i; if (id in by) return by[id];
  const way = wayTo(at(s, w).c, s), a = way?.length ? ask(s, way) : null;
  return by[id] = a && same(human(a.w), w) ? { ...a, way } : null;
}
const others = new WeakMap();
function any(w, s = state, roomy = false) { // a yes by the cheapest way, or else by another way the page knows. roomy: planks may still come
  const v = view(w, s); if (!v) return v; if (v.verdict === 'assented') return !roomy && other(w, s, false) || v; // the same way that a tap opens on
  return other(w, s, roomy);
}
function other(w, s, roomy) {
  if (!others.has(s)) others.set(s, {});
  const by = others.get(s), id = w.kind + w.i + roomy; if (id in by) return by[id];
  const r = roomy ? by.rich ||= { ...s, planks: HOLD } : s, way = openOn(r, at(s, w).c, true), a = way && legal(r, way) ? ask(r, way) : null;
  return by[id] = a?.verdict === 'assented' && same(human(a.w), w) ? { ...a, way } : null;
}
const top = w => puzzle < 0 && any(w) || view(w); // a puzzle does not say that another way would do
function speaks(w) { // the way the tick speaks for: what stands beside a name (strangers near, planks) is counted along it
  const v = top(w), id = w.kind + w.i; if (v?.verdict === 'assented') return v;
  return yesOn[id]?.state === state ? yesOn[id].by : puzzle < 0 && told.get(id) && !doubt.has(id) && any(w, state, true) || v;
}
function shutBy(w) { // whose hens, bath or bees close the cheapest way to somebody
  const way = wayTo(person(w).c), a = way?.length ? whoAnswers(state, way) : null;
  return a?.kind === 'keep' && way.at(-1) !== person(w).c ? a.i : -1;
}
function strangers(s, i, way = []) { // guests of other peoples near a hall, counted as sim.js counts them
  const d = stepsFrom({ table: [...s.table, ...way].filter(x => !s.curt.includes(x)) }, s.halls[i].c);
  return s.hs.filter(h => h.seat && h.p !== i && d[h.c] >= 0 && d[h.c] <= s.L.court).length;
}
// What seating somebody does to the others, said before the press: a known yes that turns into a no, or the last stranger a crown could still send for.
let after = { id: '', note: '' };
function aftermath(reply) {
  const w = heard.w, id = [state.moves.length, state.setup.seed, line, reply, met.size].join('|'); if (after.id === id && after.of === state) return after.note;
  const next = forecast(state, line, reply).next, rain = rainWords(next, w), left = state.L.goal - crowned(next), out = [], hall = i => ({ kind: 'hall', i }), sat = q => at(next, q).seat || at(next, q).left || same(q, human(w)), no = q => !any(q, next, true);
  if (rain) out.push(rain);
  if (!rain && !over(next) && left > 0) {
    const crownsLost = [0, 1, 2].map(hall).filter(q => !sat(q) && willing(q) && guests(state, q.i) >= NEED && no(q)), q = crownsLost[0];
    if (q) { const v = view(q, next), n = strangers(next, q.i, v?.way), m = crowns(next); out.push(v?.why.includes('proud') ? t(m === 1 ? 'thenCrown1' : 'thenCrown', { name: nameOf(state, q), n, m }) : t('thenNo', { names: nameOf(state, q) })); }
    const spare = (s, p) => s.hs.filter(h => !h.seat && !h.left && h.p !== p).length, close = q => state.hs.some(h => !h.seat && !h.left && h.p !== q && dist(h.c, state.halls[q].c) <= state.L.court); // he sends for nobody while a stranger lives this near
    if (w.kind === 'home') for (const q2 of [0, 1, 2].map(hall)) if (!out.length && !sat(q2) && !next.halls[q2.i].used.includes('proud') && spare(state, q2.i) && !spare(next, q2.i) && !close(q2.i) && crowns(next) && strangers(next, q2.i, view(q2, next)?.way) < crowns(next)) out.push(t('thenLast', { name: nameOf(state, q2) }));
    if (!out.length) { const names = [...met].map(x => ({ kind: x.slice(0, 4), i: +x.slice(4) })).filter(q3 => q3.kind === 'home' && !same(q3, human(w)) && !sat(q3) && known(q3) && willing(q3) && no(q3)).map(q3 => firstName(state, q3)); if (names.length) out.push(t('thenNo', { names: list(names) })); }
  }
  after = { id, of: state, note: out[0] || '' }; return after.note;
}
const willing = w => top(w)?.verdict === 'assented' || yesOn[w.kind + w.i]?.state === state;
function hear(w) { const id = w.kind + w.i; met.add(id); doubt.delete(id); told.set(id, willing(w)); }
const parse = id => ({ kind: id.slice(0, 4), i: +id.slice(4) });
function changed(w) { // would they now say something else than the player heard? A yes stands as long as any way still brings it
  return told.get(w.kind + w.i) ? !any(w, state, true) : willing(w);
}
function rainWords(next, w) { // who the rain cuts off tonight, and which crown gets up at dusk
  const wet = next.last.ev.some(e => e.startsWith('rain')), { cut, crowns: lone, rose } = cutOff(state, next), names = wet ? [...cut.map(i => firstName(state, home(i))), ...lone.map(i => nameOf(state, { kind: 'hall', i }))] : [];
  return [names.length && t('rainCuts', { names: list(names) }), ...rose.map(i => w?.kind === 'hall' && w.i === i ? t('risesThis') : t('risesName', { name: nameOf(state, { kind: 'hall', i }) }))].filter(Boolean).join(' ');
}
function outcome(f, w, hush = false) { // the last line on a button. hush: that a win is gone is not said here; rain and promises always are
  const gone = f.effect === 'tooLate' || f.effect === 'lastTurn', e = gone && hush || puzzle >= 0 && f.effect === 'tooLate' ? f.quiet : f.effect;
  const say1 = k => {
    if (k === 'wash') { const { cut, crowns: lone } = cutOff(state, f.next), who = [cut.length && t(cut.length === 1 ? 'guest1' : 'guestsN', { n: cut.length }), lone.length && t(lone.length === 1 ? 'crown1' : 'crownsN', { n: lone.length })].filter(Boolean); return who.length ? t('washCut', { who: list(who) }) : t('wash'); }
    return t(k === 'rises' && !(w?.kind === 'hall' && !f.next.halls[w.i].seat) ? f.next && cutOff(state, f.next).rose.length > 1 ? 'risesMany' : 'risesOther' : k);
  };
  return [e, [...new Set([e === 'winsNow' ? '' : f.quiet, e])].filter(Boolean).map(say1).join(' · ')];
}
// None of the replies on show keeps a win. It is said once, above them, and not when the bar at the top says that all is lost. Never in a puzzle.
const noneHere = () => puzzle < 0 && !!heard?.w && !over(state) && !doomed(state) && noneKeeps(state, line, heard.replies);
let known2 = { of: null, win: true };
function winLeft() { // only near the end: there the search is short enough to run on a tap
  if (known2.of !== state) known2 = { of: state, win: limit() - state.turn > 3 || winKnown(state, bots) };
  return known2.win;
}
// In the first three suppers the page keeps saying who would sit now. Later it repeats what was heard, and only names those who have changed their mind since.
const hushed = () => state.setup.level > 2;
const known = w => met.has(w.kind + w.i) && !doubt.has(w.kind + w.i);
const mark = w => !met.has(w.kind + w.i) ? '' : doubt.has(w.kind + w.i) ? '?' : told.get(w.kind + w.i) ? '✓' : '…';
const playing = () => screen === 'game' && !anim && !over(state);
const cv = $('valley');
cv.addEventListener('pointerdown', e => {
  if (screen === 'end') { // a tap ends the walk along the table; after it, the nearest guest answers
    if (supper !== null && supper < 1) { supper = 1; return; }
    if (boardView === map) return tell(map.cellAt(e.clientX, e.clientY));
    const box = cv.getBoundingClientRect(), far = h => { const at = boardView.screenOf(h.c); return Math.hypot(at.x + box.left - e.clientX, at.y + box.top - box.height * .04 - e.clientY); };
    const best = [...state.hs, ...state.halls].filter(h => h.seat).sort((a, b) => far(a) - far(b))[0];
    return tell(best && far(best) < box.height * .12 ? best.c : -1);
  }
  if (screen === 'game' && anim) { anim.u = 1; return; } // a tap hurries the evening
  if (!playing() || held >= 0 || e.button > 0) return;
  const c = boardView.cellAt(e.clientX, e.clientY); if (c < 0) return;
  keys = false; bumped = -1; held = e.pointerId; tap = { c, x: e.clientX, y: e.clientY, aimed: false, door: heard?.w && c === line.at(-1) };
  try { cv.setPointerCapture(held); } catch { /* a made-up pointer */ }
  const who = whoAt(c), door = !line.length && table[c] < 0 && who && !person(who).seat; // a door beside the table opens the way its name opens, not the one step from here
  if (!door && (table[c] >= 0 || line.includes(c) || (can(c) && (line.length ? near[line.at(-1)].includes(c) : true)))) {
    if (!line.length && table[c] < 0) anchor = near[c].find(n => table[n] >= 0);
    extend(c);
  } else if (whoAt(c) && !(person(whoAt(c)).seat && table[c] >= 0) || !whoAt(c) && !state.gone.includes(c)) { tap.aimed = true; aim(c); } else refuse(c);
});
cv.addEventListener('pointermove', e => {
  if (held < 0 && e.pointerType === 'mouse' && playing()) { // the mouse over a house names it
    const c = boardView.cellAt(e.clientX, e.clientY), w = c >= 0 ? whoAt(c) : null, name = w ? nameOf(state, w) : '';
    if (cv.title !== name) { hover = w; cv.title = name; for (const b of $('waiting').children) b.classList.toggle('over', b.dataset.who === (w && w.kind + w.i)); }
  }
  if (e.pointerId !== held || !playing()) return;
  const c = boardView.cellAt(e.clientX, e.clientY);
  if (tap && (c === tap.c || (tap.aimed && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 14))) return; // a tap that trembles is still a tap
  if (c >= 0) { tap = null; if (c !== (line.at(-1) ?? anchor)) drawTo(c); }
});
cv.addEventListener('pointerleave', () => { hover = null; cv.title = ''; for (const b of $('waiting').children) b.classList.remove('over'); });
for (const type of ['pointerup', 'pointercancel']) cv.addEventListener(type, e => { if (e.pointerId !== held) return; held = -1; if (tap?.door && type === 'pointerup' && playing()) aim(tap.c, byHand()); tap = null; }); // the door once more: the cheapest way to it, as the note beside a dear line says
addEventListener('keydown', e => {
  if (!e.ctrlKey && !e.altKey && !e.metaKey) numbers(true);
  if (e.repeat && e.key === 'Enter' && e.target.tagName === 'BUTTON') return e.preventDefault(); // a held key must not play the evening
  if (!onControl(e) && isPauseKey(e)) { if (screen === 'game') pause(); else if (screen === 'options') unpause(); return; }
  if (/^[1-9]$/.test(e.key) && !onControl(e) && !e.ctrlKey && !e.altKey && !e.metaKey && playing()) { // a reply by its number, through the button itself, so its locks hold
    const b = $('choices').children[e.key - 1]; if (b && !b.disabled) { e.preventDefault(); if (!e.repeat) b.click(); } return;
  }
  if (e.target !== cv || !playing()) return;
  const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -W, ArrowDown: W }[e.key], at = line.at(-1) ?? anchor;
  if (e.key === 'Backspace') { e.preventDefault(); keys = true; if (line.length) { cue('back'); pick = null; draw(line.slice(0, -1)); } }
  if (e.key === 'Enter') { e.preventDefault(); focus($('r-way').hidden ? $('choices').firstElementChild || $('waiting').firstElementChild : $('r-way')); } // without this the same key press would also push that button
  if (!d) return;
  e.preventDefault(); keys = true;
  if (near[at].includes(at + d)) { if (can(at + d)) extend(at + d); else refuse(at + d); render(); }
});
// The numbers show on the buttons while the keyboard is in use, and always with ?keys=1.
const numbers = on => { document.body.dataset.keys = on || keyAssist() ? 'on' : 'off'; };
numbers(false); keyLine(() => t('keys'));
addEventListener('pointerdown', () => numbers(false), true);
cv.addEventListener('focus', () => { if (playing() && cv.matches(':focus-visible')) { keys = true; render(); } });
cv.addEventListener('blur', () => { keys = false; });
function takeBack() { cue('back'); pick = null; setLine([]); if (keyboard) focus($('waiting').firstElementChild); }
$('undo').onclick = takeBack;
const wait4 = ms => { if (!auto) lock = performance.now() + ms; };
addEventListener('click', e => { if (performance.now() < lock) { e.preventDefault(); e.stopImmediatePropagation(); return; } keyboard = e.detail === 0; }, true); // the second tap of a double tap does nothing

// ---- what stands in the way, in plain numbers ----
function plain(k, a = heard, l = line) {
  const w = a.w, L = state.L, c = person(w).c, laid = { ...state, table: [...state.table, ...l] }, d = stepsFrom({ table: laid.table.filter(x => !state.curt.includes(x)) }, c), seat = i => state.hs[i].seat && d[state.hs[i].c] >= 0;
  const all = state.hs.map((_, i) => i).filter(seat).sort((a, b) => d[state.hs[a].c] - d[state.hs[b].c]), sits = (i, m) => ({ name: firstName(state, home(i)), n: stepWord(d[state.hs[i].c]), m });
  const at = p => state.hs.filter(h => h.p === p && h.seat).length, h = person(w);
  if (k === 'nearest') return all.length ? t('nearest', sits(all[0])) : '';
  if (k === 'count') return strangers(state, w.i, l);
  if (k === 'draught' && state.halls.some(q => q.seat && d[q.c] >= 0 && d[q.c] <= L.draught)) return t('whydraught', { m: L.draught }) + ' ' + t('notCrowns');
  return t('why' + k, k === 'busy' ? { n: h.busy } : k === 'keep' ? { what: t('keeps' + w.p) } : k === 'word' ? { people: peoples[w.p].name } : k === 'tiff' || k === 'feud' ? sits(h.foe, L.span) : k === 'elbow' ? sits(all[0], L.elbow) : k === 'draught' ? { m: L.draught }
    : k === 'first' ? { c: at(2) } : k === 'alone' ? { n: guests(laid, w.i, joined(laid)), people: peoples[w.i].name } : k === 'proud' ? { n: plain('count', a, l), m: crowns(state), k: L.court } : {});
}
// A longer line can be the difference between a quarrel and a seat.
// Count along the proposed table, even when it joins two old branches.
function welcome() {
  const { w } = heard;
  if (w.kind !== 'home') return '';
  const h = person(w), foe = state.hs[h.foe];
  if (foe?.seat) {
    const d = stepsFrom({ table: [...state.table, ...line].filter(c => !state.curt.includes(c)) }, h.c)[foe.c];
    return t(d < 0 ? 'apart' : 'safe', { name: firstName(state, home(h.foe)), n: stepWord(d) });
  }
  return aftermath('') ? '' : plain('nearest');
}
function noGift() { // only what the state or HF's own answer shows
  const { w, who, why, verdict, replies } = heard, s = state;
  if (verdict === 'assented' || replies.includes('promise') || replies.includes('mend')) return '';
  if (w.kind === 'hall') return t('giftCrown');
  if (w.kind === 'keep' || verdict === 'refused') return t('giftFirm');
  if (why.length > 1) return t('giftTwo');
  const moves = o => answer(who, why, o, s.led[w.p], !!heard.own).verdict === 'assented', f = s.hs[person(w).friend];
  const planks = () => t(who.want === 'roof' ? 'giftPlanks' : 'giftPlanks2', { m: s.L.mend, n: s.planks - price(s, line) });
  if (who.want === 'roof' && moves('mend')) return planks();
  if (s.L.ribbons && moves('promise')) {
    if (s.hs.filter(h => h.due).length >= s.L.ribbons) return t('giftRibbons');
    if (s.turn > s.L.turns - 2) return t('giftLate');
    if (f.seat || f.left) return t('giftFriend', { name: firstName(s, home(person(w).friend)) });
    const far = friendFar(s, line, f); if (!friendIsFar(s, line, f)) return t(far < s.L.far ? 'giftNear' : 'giftFar', { name: firstName(s, home(person(w).friend)), n: s.L.far });
  }
  if (moves('mend')) return planks();
  if (mood(s, w.p) === 'cool') return t('giftCool', { people: peoples[w.p].name });
  return t(who.want === 'chair' ? heard.own && answer(who, why, 'mend', s.led[w.p], false).verdict === 'assented' ? 'giftLater' : 'giftRoof' : 'giftNone');
}
function favour(a) { // what the chair or the roof of somebody out of reach decides, said before it can be paid. HF is asked whether it is true
  if (a?.w?.kind !== 'home' || a.verdict !== 'deferred') return '';
  const roof = a.who.want === 'roof'; if (!roof && !ribbonFor({ ...state, turn: state.turn + 1 }, a.way, state.hs[person(a.w).friend])) return ''; // tomorrow at the earliest
  return answer(a.who, a.why, roof ? 'mend' : 'promise', state.led[a.w.p], !!a.own).verdict === 'assented' ? t(roof ? 'markRoof' : 'markChair', { n: state.L.mend }) : '';
}
function noIdea() { // they would have an idea for this, but today it cannot be done
  const { w, why, own } = heard, k = lead(why); return w.kind === 'home' && !own && !person(w).used.includes(k) && ['elbow', 'draught', 'first'].includes(k) ? t('no' + k) : '';
}
function gifts() { // the first time a gift or a yes appears, one line says what it is
  const r = heard.replies, k = r.includes('promise') && !data.taught.ribbon ? 'ribbon' : r.includes('mend') && !data.taught.mend ? 'mend' : r[0] === '' && heard.w.kind === 'hall' && !data.taught.crown ? 'crown' : r[0] === '' && heard.w.kind === 'home' && !data.taught.yes ? 'yes' : '';
  return teach ? '' : k; // one lesson at a time
}

// ---- the game page ----
function render() {
  if (screen !== 'game' || !state) return;
  const s = state, w = heard?.w, end = over(s);
  table = joined(s);
  // Everything that runs out stands in the two header lines: turns, crowns and rain above; planks and promises below.
  $('title').replaceChildren(t(lastTurn(s) ? 'turnLast' : 'turn', { n: Math.min(end ? s.turn - 1 : s.turn, limit()), m: limit(), c: crowned(s), g: s.L.goal }));
  if (s.L.rain >= s.turn) $('title').append(el('span', t(s.L.rain === s.turn ? 'rainNow' : 'rainOn', { n: s.L.rain }), s.L.rain - s.turn < 2 ? 'rain bad' : 'rain'));
  const ribbons = s.hs.filter(h => h.due).sort((a, b) => a.due - b.due).filter((h, i, all) => all.findIndex(g => g.friend === h.friend) === i), purse = el('b', null, 'purse');
  purse.append(el('i', null, 'plank'), s.planks + '/' + HOLD + (ribbons.length ? '' : ' ' + t('planks')));
  const due = ribbons.map(h => el('span', t('due', { name: firstName(s, home(h.friend)), n: dueOn(h) }), dueOn(h) - s.turn < 2 ? 'due bad' : 'due'));
  $('eyebrow').replaceChildren(purse, ...due, ...(puzzle < 0 && !due.length ? [el('span', t('guestsNow', { n: atTable(s), m: wanted(s) }), 'count')] : []));
  $('flags').replaceChildren(...peoples.map((p, i) => {
    const m = mood(s, i), chip = el('span', null, m); chip.style.setProperty('--flag', flags[i]);
    chip.append(el('strong', p.name), el('b', guests(s, i, table) + '/' + NEED));
    const h = s.halls[i], v = w?.kind === 'hall' && w.i === i ? { ...heard, way: line } : speaks({ kind: 'hall', i }), asks = !h.seat && s.L.goal > 1 && crowns(s), early = !h.seat && s.L.goal > 1 && !asks && v && guests(s, i, table) >= NEED; // what the later crowns wait for, shown before the first one sits so that the order can be planned
    chip.append(el('em', h.seat ? '♛ ' + t(table[h.c] >= 0 ? 'hasCrown' : 'cutCrown') : early ? t('strangersNow', { n: plain('count', v, v.way) }) : !asks ? m === 'even' ? t('habit' + i) : t(m) : h.used.includes('proud') ? '♛ ' + t('content') : !v ? t('blocked') : t('strangers', { n: plain('count', v, v.way), m: asks })));
    chip.setAttribute('aria-label', [p.name, guests(s, i, table) + '/' + NEED, chip.lastElementChild.textContent, m !== 'even' && chip.lastElementChild.textContent !== t(m) && t(m)].filter(Boolean).join(', ')); return chip;
  }));
  $('lost').hidden = !!end || !doomed(s);
  if (!$('lost').hidden) { const n = back(); $('back').hidden = !n; text('back', t('goBack', { n })); }
  // Who speaks: the person asked, else whoever answered last turn.
  const by = w ? human(w) : news?.who || ((hint || about) && pick);
  $('face').hidden = !by; $('who').hidden = !by; $('undo').hidden = !line.length;
  if (by) {
    const p = by.kind === 'hall' ? by.i : by.i % 3, h = person(by), m = mood(s, p); face($('face'), by, m);
    const friend = by.kind === 'home' && s.L.ribbons && !h.seat && !h.left && !heard?.replies.includes('promise')
      && !s.hs[h.friend].seat && !s.hs[h.friend].left ? h.friend : null;
    text('who', (by.kind === 'hall' ? nameOf(s, by) : firstName(s, by) + ' · ' + peoples[p].one) + (Number.isInteger(friend) ? ' · ' + t('friendOf', { name: firstName(s, home(friend)) }) : ''));
  }
  const gift = w ? gifts() : '', a = w ? heard : scout, yes = a?.verdict === 'assented', cell = line.at(-1);
  const opening = !w && !line.length && !hint && !news && puzzle < 0 && s.turn === 1 && s.setup.level, blocker = sought ? shutBy(sought) : -1;
  const evening = !w && !line.length && !hint && !about && !end && !news?.voice && lastTurn(s); // nothing is asked yet on the last turn
  lesson = !w && !line.length && !hint && !about && !end && !evening ? lessonNow() : null; if (lesson) showed = lesson.k;
  text('lead', sought ? blocker < 0 ? t('shutPoor', { name: nameOf(s, sought) }) : t(blocker % 3 === 1 ? 'shutBy1' : 'shutBy', { name: nameOf(s, sought), who: firstName(s, home(blocker)), what: t('keeps' + blocker % 3) }) : '');
  text('voice', w ? voice : hint || news?.voice || t(evening ? 'lastCall' : opening ? LEVELS[s.setup.level].id + 'Info' : line.length ? 'drawing' : keys ? 'keys' : s.setup.level === 0 && s.turn === 1 ? 'first' : 'idle'));
  // While they explain their habit themselves, the number is already in what they say.
  text('why', a ? yes ? w ? welcome() : t('scoutYes') : (w ? '' : t('scoutNo') + ' ') + [...new Set(a.why.filter(k => !(w && k === teach && a.why.length === 1 && ['draught', 'first', 'keep'].includes(k))).flatMap(k => (k === teach && k === 'elbow' ? plain(k).replace(/\. .*/, '.') : plain(k, a, w ? line : a.way)).split(/(?<=\.) /)))].join(' ') : lesson ? t('see' + lesson.k, { n: s.L.span }) : '');
  $('why').className = yes ? 'yes' : lesson ? 'lesson' : '';
  const ground = !w && line.length ? (keys ? t('at', { r: (cell / W | 0) + 1, c: cell % W + 1 }) + ' ' : '') + t.count('ground' + (state.table.includes(cell) ? 'T' : s.t[cell]), s.planks - price(s, line)) : '';
  text('note', w ? answerNote(gift) : news?.won ? t('allUp') : about || favour(scout) || (line.length || hint ? hint ? '' : ground : [...news?.notes || [], ...(opening ? [t('tonight', { n: wanted(s) })] : goal())].slice(0, Math.max(news?.vital || 0, lesson ? 1 : 2)).join(' ')));
  const rain = !w || !heard.replies.some(r => r !== 'stop' && r !== 'theirs') ? line.length && !end ? rainWords(forecast(s, line, heard.replies[0]).next, w) : '' : '';
  const none = noneHere(), warnings = w && !none ? heard.replies.filter(r => r === '' || r === 'mend' || r === 'promise').map(r => [r, aftermath(r)]) : [];
  const both = warnings.length === 2 && warnings[0][1] !== warnings[1][1];
  text('then', none ? [rainWords(forecast(s, line, heard.replies[0]).next, w), t(winLeft() ? 'noneHere' : 'noneFound')].filter(Boolean).join(' ') : both ? warnings.map(([r, msg]) => msg && t(r === 'mend' ? 'afterGift' : 'afterPromise') + ' ' + msg).filter(Boolean).join(' ') : warnings[0]?.[1] || rain);
  $('says').scrollTop = 0;
  const box = $('choices'); box.replaceChildren(); $('game').classList.toggle('asking', !!line.length);
  $('r-way').hidden = true;
  if (line.length && !end) answers(box, none);
  waiting();
  $('rest').disabled = !!anim; $('rest').hidden = !!end;
  $('says').tabIndex = $('says').scrollHeight > $('says').clientHeight + 1 ? 0 : -1; further();
}
function further() { const s = $('says'); $('further').hidden = true; $('further').hidden = !(s.scrollHeight - s.clientHeight - s.scrollTop > 6); }
$('says').addEventListener('scroll', further);
$('further').onclick = () => { $('says').scrollTop += $('says').clientHeight * .7; };
function answerNote(gift) {
  const dear = dearer(), r = heard.replies, soft = r.includes('mend') && heard.who.want === 'chair', f = heard.w.kind === 'home' && person(heard.w).friend, out = [];
  if (dear) out.push(t(dear.over ? 'cheaper' : 'cheaper1', { what: dear.over && t(dear.over), n: planksWord(dear.n) }));
  const v = byHand() || heard.w.kind === 'keep' || puzzle >= 0 ? null : view(human(heard.w)), mine = v && price(state, v.way) < price(state, line) ? worth(state, line) : 0;
  if (mine > (v ? worth(state, v.way) : 0)) out.push(t(mine === 2 ? 'dearWins' : 'dearYes', { n: planksWord(price(state, v.way)) })); // why the page did not open on the cheapest way
  if (soft && !teach) out.push(t(heard.own || !person(heard.w).used.includes(lead(heard.why)) ? mood(state, heard.w.p) === 'warm' ? 'giftWarm' : 'giftNoIdea' : 'giftAfter'));
  else if (gift && !(gift === 'mend' && soft)) out.push(t('t' + gift));
  if (r.includes('promise') && (state.turn < person(home(f)).busy || view(home(f))?.why.some(k => ['elbow', 'draught', 'first'].includes(k)))) out.unshift(t('nribbon', { name: firstName(state, home(f)) }));
  if (!out.length || r.length > 1 && r[0] !== '' && noIdea()) out.push(r.length === 1 && r[0] === 'stop' ? favour(heard) && noGift() || noIdea() || stuck() : noIdea() || noGift());
  if (state.setup.level === 0 && state.turn === 1 && puzzle < 0) out.splice(1, 1, t('spends'));
  return out.filter(Boolean).slice(0, r.length > 2 ? 1 : 2).join(' ');
}
function dearer() { // a hand-drawn line costs more than the cheapest way, and that way brings the same answer or a better one
  const w = heard.w; if (w.kind === 'keep' || puzzle < 0 && approaches(state, person(w).c).some(l => l.join() === line.join())) return null;
  const v = view(human(w)), n = v && price(state, v.way), extra = line.filter(c => !state.table.includes(c) && state.t[c] > 1 && !v?.way.includes(c));
  if (!v || n >= price(state, line) || (heard.verdict === 'assented' && v.verdict !== 'assented') || puzzle < 0 && worth(state, line) > worth(state, v.way)) return null;
  return { n, over: extra.some(c => state.t[c] === 3) ? 'overRock' : extra.length ? 'overStream' : '' };
}
function lessonNow() { // the first time a new thing is on the board, one line says what it is. One a turn, from level 2 on
  const s = state, q = s.hs.map((h, i) => [h, i]).filter(([h]) => !h.seat && !h.left).sort((a, b) => dist(a[0].c, WELL) - dist(b[0].c, WELL)); if (!s.setup.level || puzzle >= 0) return null;
  if (s.setup.level === 4 && s.turn === 1) data.taught.seefoe = 1; // the opening of that level says it
  const of = { busy: q.find(([h]) => h.busy > s.turn)?.[1], keep: q.find(([h]) => h.keep >= 0)?.[1], foe: q.find(([h]) => h.foe >= 0)?.[1] }, k = ['foe', 'busy', 'keep'].find(x => of[x] >= 0 && !data.taught['see' + x]);
  if (k) return { k, i: of[k] };
  if (!data.taught.seerough && s.t.some(x => x > 1)) return { k: 'rough', i: -1 };
  return !data.taught.seewant && q.length ? { k: 'want', i: q[0][1] } : null;
}
function stuck() { // why nobody here can help
  const { w, why } = heard, h = person(w), k = lead(why);
  if (k === 'proud') { const i = state.hs.findIndex(g => !g.seat && !g.left && g.p !== w.i && dist(g.c, h.c) <= state.L.court); return i >= 0 ? t('stuckNear', { name: firstName(state, home(i)) }) : t('stuckRoom'); }
  return t(h.used.includes(k) ? k === 'busy' ? 'stuckBread' : 'stuckUsed' : 'stuckHere');
}
function needs() { // the fewest turns a win can take, by the same count as the notice that all is lost
  return fewestTurns(state);
}
let goals = { of: null, lines: [] };
function goal() { // what to go for next, said while nothing is drawn. Worked out once a turn; a line said last turn is not said again
  if (goals.of === state) return goals.lines;
  const wet = !over(state) && rainWords(forecast(state, [], '').next), asks = puzzle >= 0 && state.moves.length === puzzles[puzzle].moves.length, all = [...wet && !asks ? [t('ifRest', { what: wet })] : [], ...goalLines()], was = goals.of && goals.of.setup.seed === state.setup.seed && goals.of.turn === state.turn - 1 ? goals.all : [];
  goals = { of: state, all, lines: state.setup.level ? all.filter(x => !was.includes(x)) : all }; return goals.lines;
}
function goalLines() {
  const s = state, have = [0, 1, 2].map(p => guests(s, p, table)), hall = i => ({ kind: 'hall', i }), out = [];
  if (!$('lost').hidden || over(s)) return [];
  if (puzzle >= 0 && s.moves.length === puzzles[puzzle].moves.length) return [puzzles[puzzle].info];
  if (puzzle < 0 && !winLeft()) return [t('noWin')]; // the bar never counts turns to a win that the answers below it call gone
  const cut = s.halls.findIndex(h => h.seat && table[h.c] < 0), owe = s.hs.find(h => h.due);
  if (cut >= 0) return [t('goalCut', { name: nameOf(s, hall(cut)) })];
  if (owe && crowned(s) >= s.L.goal) return [t('goalRibbon', { name: firstName(s, home(owe.friend)) })];
  const off = s.hs.findIndex(h => h.seat && table[h.c] < 0); if (off >= 0) out.push(t('goalCutGuest', { name: firstName(s, home(off)) }));
  const ready = [0, 1, 2].filter(p => !s.halls[p].seat && have[p] >= NEED), yes = ready.filter(i => willing(hall(i)));
  const one = s.setup.level === 0 ? [0, 1, 2].filter(p => !s.halls[p].seat && have[p] === 1) : [];
  const n = needs(), left = limit() - s.turn + 1, tight2 = n && s.turn > 3 && left - n < 3, spare = left - n;
  if (tight2) { // the count leaves out the turns that strangers for the next crown may take, so that is said beside it
    const next = [0, 1, 2].filter(p => !s.halls[p].seat && !s.halls[p].used.includes('proud')).map(p => strangers(s, p, speaks(hall(p))?.way)), want = crowns(s), most = Math.max(...next, 0);
    out.push((spare ? t.count('pace', n, { m: left }) : t(n === 1 ? 'pace1' : 'pace0', { m: left })) + (want && crowned(s) < s.L.goal && next.length === s.halls.filter(h => !h.seat).length && most < want ? ' ' + t('paceNear', { n: most, m: want }) : ''));
  }
  if (s.L.goal > 1 && crowned(s) === s.L.goal - 1 && !owe) out.unshift(t('oneCrown'));
  if (hushed()) { if (ready.length) out.push(t('goalMaybe', { name: list(ready.slice(0, 1).map(i => nameOf(s, hall(i)))) })); return out; }
  if (yes.length) {
    const cost = i => price(s, speaks(hall(i)).way), near2 = yes.filter(i => cost(i) <= s.planks), name = nameOf(s, hall(yes[0]));
    out.push(near2.length ? t(near2.length === 3 ? 'goalReady3' : near2.length === 2 ? 'goalReady2' : 'goalReady', { name: list(near2.map(i => nameOf(s, hall(i)))) }) : t('goalDear', { name, n: cost(yes[0]), m: s.planks }));
    if (yes.length > 1 && crowned(s) < s.L.goal - 1) out.push(t('goalOrder'));
  } else if (ready.length) {
    const i = ready[0], v = speaks(hall(i)), short = v?.why[0] === 'proud' ? crowns(s) - strangers(s, i, v.way) : 0;
    out.push(!v ? t('noWay', { name: nameOf(s, hall(i)) }) : short ? t(short === 1 ? 'goalProud1' : 'goalProud', { name: nameOf(s, hall(i)), n: short }) : t('goalNo', { name: nameOf(s, hall(i)), why: v.why.map(k => plain(k, v, v.way)).join(' ') }));
  } else if (one.length) out.push(t('goalOne', { names: one.map(p => peoples[p].guest).join(t('or')) }));
  else if (s.setup.level === 0) out.push(t('goalFirst', { n: NEED }), t('prices'));
  else if (s.turn < 3 && puzzle < 0) out.push(t(s.L.goal > 2 ? 'goalThree' : 'goalTwo'));
  return out;
}
// A different route changes the preview only. A hand-drawn line is always
// available again when cycling back, even if no suggested route matched it.
let customWay = null;
function alternatives() {
  const w = heard.w;
  if (!w && scout && puzzle < 0) return starts(human(scout.w)); // out of reach today: the line can still set off another way
  if (!w || w.kind === 'keep' || puzzle >= 0) return; // in a puzzle the way is often the answer
  const to = person(w).c, first = openOn(state, to), rank = l => worth(state, l), routes = [...first && legal(state, first) ? [first] : [], ...approaches(state, to).filter(l => l.join() !== first?.join()).sort((a, b) => rank(b) - rank(a))]; // the way a tap opens on, then the best of the others
  const index = () => routes.findIndex(l => l.join() === line.join());
  if (index() < 0) customWay = { state, to, line };
  if (customWay?.state === state && customWay.to === to) routes.push(customWay.line);
  if (routes.length < 2) return;
  const i = index(), other = routes[(i + 1) % routes.length], b = $('r-way');
  b.hidden = false;
  const gain = rank(other) > rank(line) && rank(other), better = !!gain, gives = gain === 2 ? t('wayWins') : t('wayYes'); // the page says so, or a shut answer reads as a dead end
  b.classList.toggle('better', better); b.replaceChildren(t('another'), el('i', better ? gives : t('nextWay', { n: i + 1, m: routes.length }))); b.setAttribute('aria-label', t('anotherLong', { n: i + 1, m: routes.length }) + (better ? ' ' + gives : ''));
  b.onclick = () => { cue('back'); setLine(other); if (keyboard) focus(b); };
}
function starts(w) {
  const list = partWays(state, person(w).c), i = list.findIndex(x => x.part.join() === line.join()); if (list.length < 2 || i < 0) return;
  const { part, way } = list[(i + 1) % list.length], b = $('r-way'), n = { n: i + 1, m: list.length };
  b.hidden = false; b.classList.toggle('better', false); b.replaceChildren(t('another'), el('i', t('nextWay', n))); b.setAttribute('aria-label', t('anotherLong', n));
  b.onclick = () => { cue('back'); setLine(part, t(way === list[0].way ? 'short' : 'shortWay', { name: nameOf(state, w), n: price(state, way), m: state.planks }) + ' ' + t('shortLay'), { ...ask(state, way), way }); pick = w; render(); if (keyboard) focus(b); };
}
function answers(box, none) {
  alternatives();
  const replies = heard.replies;
  if (replies.length === 1 && replies[0] === 'stop' || none && replies.length < 3) { // with more replies there is no room for it, and × does the same
    const b = el('button', t('back'), 'main'); b.id = 'r-back'; b.append(el('i', t('backFree'))); b.onclick = takeBack; box.append(b);
  }
  for (const reply of replies) box.append(choice(reply, !!heard.w && (none || !lastTurn(state) && (doomed(state) || data.lossMarks === 'off'))));
  if (none && !winLeft() && puzzle < 0 && !day && state.moves.length > 3) { // no win is known from here: the way back is offered now, not after one more lost turn. It gives turns up, so it wants a second press
    const b = el('button', t('goBackSome'), 'quiet'); b.id = 'r-turns'; b.append(el('i', t('goBackFor'))); let ready = false;
    b.onclick = () => { if (ready) return goBack(); const n = back(); ready = n > 0; b.disabled = !n; b.replaceChildren(n ? t.count('goBackSure', n) : t('goBackNone')); }; box.append(b); // the search for the place waits for the first press
  }
  [...box.children].forEach((b, i) => { b.dataset.key = i + 1; b.setAttribute('aria-keyshortcuts', String(i + 1)); });
  box.classList.toggle('three', box.children.length % 2 === 1);
}
function choice(r, hush) {
  const { w, own } = heard, s = state, h = w && person(w), full = price(s, line);
  const id = r || (w ? 'seat' : 'lay'), seats = ['seat', 'promise', 'mend'].includes(id);
  const paid = seats ? full + (r === 'mend' ? s.L.mend : 0) : w ? price(s, line, w.at) : full;
  const vars = ghost ? { name: firstName(s, home(ghost.who)), n: own === 'busy' ? h.busy : ghost.cells?.length } : {};
  const label = id === 'theirs' ? t('idea' + own, vars)
    : id === 'promise' ? t('promise', { name: firstName(s, home(h.friend)), n: Math.min(s.turn + s.L.due, limit()) }).replace(/ (?=\S+$)/, '\u00a0')
    : id === 'mend' && h.want === 'chair' ? t('gift')
    : id === 'seat' && w.kind === 'hall' ? t(finale ? 'crownLast' : 'crown') : t(id);
  const f = forecast(s, line, r), { next } = f, [effect, end] = outcome(f, w, hush);
  const b = el('button', label, seats ? 'primary' : id === 'stop' ? 'quiet' : 'main');
  b.id = 'r-' + id;
  if (id === 'theirs') {
    let detail = t(own === 'draught' && vars.n === 1 ? 'dodraught1' : 'do' + own, vars);
    if (ghost.curtain >= 0 && !next.out) {
      const again = view(human(w), next);
      if (again?.why.some(k => ['draught', 'feud', 'tiff'].includes(k))) b.className = 'quiet'; // it would not help today
      if (again?.why.includes('draught')) detail = t('cold');
      else if (again?.why.some(k => k === 'feud' || k === 'tiff')) detail = t('stillNear');
      else if (again?.verdict === 'assented' && legal(next, again.way)) detail = t('askAgain');
    }
    b.append(el('i', detail));
  }
  const bonus = id === 'theirs' && ghost.planks ? tight(t(paid ? 'brings' : ghost.planks === 1 ? 'brings1' : 'bringsPlanks', { n: ghost.planks })) : ''; // the word "planks" stands once on every button
  b.append(el('i', (paid || !bonus ? planksWord(paid) : '') + bonus + (over(next) ? '' : ' · ' + tight(t('laterShort', { n: next.planks }))), 'price'));
  if (effect) { b.dataset.effect = effect; b.append(el('i', end, 'effect')); }
  b.disabled = !!anim;
  b.onclick = () => commit(r);
  return b;
}
function marks(w) { // everything the house shows on the map, in words
  const h = person(w), s = state, out = [w.kind === 'hall' ? t('aCrown') : peoples[h.p].one, t(h.want === 'roof' ? 'lackRoof' : 'lackChair')];
  if (w.kind === 'home') {
    if (h.busy > s.turn && !saved(s, w.i)) out.push(t('markBusy', { n: h.busy }));
    if (h.foe >= 0 && !s.hs[h.foe].left) out.push(t(h.feud ? 'markFeud' : 'markTiff', { name: firstName(s, home(h.foe)) }));
    if (h.keep >= 0) out.push(t('markKeep', { what: t('keeps' + h.p) }));
  }
  return out.join(', ');
}
function waiting() {
  const row = $('waiting'), was = row.scrollLeft, asked = heard?.w ? human(heard.w) : scout?.w && human(scout.w), had = document.activeElement?.dataset?.who, call = w => w.kind === 'hall' && guests(state, w.i, table) >= NEED ? 1 : 0; hover = null; // a crown with two of their own here stands first
  if (waiting.of !== state) waiting.first = Object.fromEntries([...met].map(id => [id, doubt.has(id) ? 2 : told.get(id) ? 1 : 0])); // the order holds until the next turn: changed minds first, then a yes
  const early = w => waiting.first[w.kind + w.i] | 0, list = [...state.hs.map((h, i) => [h, home(i)]), ...state.halls.map((h, i) => [h, { kind: 'hall', i }])].filter(([h]) => !h.left && (!h.seat || table[h.c] < 0))
    .map(([h, w]) => { const way = wayFor(w); return [way && (h.seat || way.at(-1) === h.c) ? price(state, way) : 99, w, h.seat]; })
    .sort((a, b) => b[2] - a[2] || call(b[1]) - call(a[1]) || early(b[1]) - early(a[1]) || a[0] - b[0]);
  $('waiting').replaceChildren(...list.map(([n, w, cut]) => {
    const open = n < 90, b = el('button', (w.kind === 'hall' ? '♛ ' + nameOf(state, w).replace('The ', '') : firstName(state, w)), n <= state.planks ? 'near' : 'far'), m = cut ? '' : mark(w);
    b.append(el('i', open ? n : '×', 'n')); b.append(cut ? ' ' + t('cutOff') : el('b', m, m === '✓' ? 'yes' : m === '?' ? 'doubt' : 'no')); // the room for the mark is always there, so no name moves
    if (same(w, asked)) { b.classList.add('on'); b.setAttribute('aria-current', 'true'); }
    b.style.setProperty('--flag', flags[w.kind === 'hall' ? w.i : w.i % 3]); b.dataset.who = w.kind + w.i;
    b.setAttribute('aria-label', t(n === 1 ? 'away1' : open ? 'away' : 'awayNo', { name: nameOf(state, w), n }) + ', ' + (cut ? t('cutOff') : marks(w)) + (m ? ', ' + t(m === '✓' ? 'knownYes' : m === '?' ? 'knownNot' : 'knownNo') : '')); b.disabled = !!anim;
    b.onpointerenter = b.onfocus = () => { hover = w; }; b.onpointerleave = b.onblur = () => { hover = null; };
    b.onclick = () => { if (byHand() && line.at(-1) === person(w).c) cue('select'); else aim(person(w).c); if (keyboard && line.length) focus($('r-way').hidden ? $('choices').firstElementChild : $('r-way')); };
    return b;
  }));
  // The row stays where the thumb left it. It moves only at a new turn, or to show somebody who was asked on the board.
  row.scrollLeft = waiting.of === state ? was : 0; waiting.of = state;
  const on = asked && row.querySelector(`[data-who=${asked.kind}${asked.i}]`);
  if (on && on.offsetLeft < row.scrollLeft) row.scrollLeft = on.offsetLeft - 6; else if (on && on.offsetLeft + on.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = on.offsetLeft + on.offsetWidth - row.clientWidth + 6;
  slid();
  if (had) focus($('waiting').querySelector(`[data-who=${had}]`));
  if (!line.length && !over(state)) {
    const f = forecast(state, [], ''), { next } = f, [effect, end] = outcome(f);
    $('rest').replaceChildren(t('rest'), el('i', [end, !over(next) && t('later', { n: next.planks })].filter(Boolean).join(' · '))); $('rest').dataset.effect = effect;
  }
}
function slid() { const r = $('waiting'); r.classList.toggle('before', r.scrollLeft > 6); r.classList.toggle('after', r.scrollWidth - r.clientWidth - r.scrollLeft > 6); } // the row fades where more names wait
$('waiting').addEventListener('scroll', slid);
$('rest').onclick = () => { if (performance.now() < restLock) return; setLine([]); heard = ask(state, []); commit(''); };

function begin(s, resumed = false, back = false, heardOf = [], doubtOf = []) {
  state = s; daily = !!day; clear(); rewound = back; yesOn = {}; met = new Set(heardOf); doubt = new Set(doubtOf); told = new Map([...met].map(id => [id, willing(parse(id)) !== doubt.has(id)])); waiting.of = null; first = {}; showed = ''; goals = { of: null, lines: [] }; sure = null; if (slot() === 'current') data.lost = null; wait4(300); anim = supper = null; snd.unlock(); cue('select');
  if (!daily && puzzle < 0) level = s.setup.level;
  rec?.start({ ...options.snapshot(), ...music.snapshot(), mode: puzzle >= 0 ? 'puzzle' : daily ? 'daily' : 'campaign', ...(day && { day }), ...(puzzle >= 0 && { puzzle: puzzles[puzzle].id }), resumed, back, ...save(s) });
  keep(); persist(); show('game'); render(); toll(); if (keyboard) $('waiting').firstElementChild?.focus();
}
const keep = () => { data[slot()] = { ...save(state), ...(day && { day }), ...(puzzle >= 0 && { puzzle: puzzles[puzzle].id }), ...(rewound && { back: 1 }), met: [...met], doubt: [...doubt] }; data.at = slot(); };
const a0 = a => a.w && a.replies[0] === '' ? human(a.w) : null; // who sits this turn
const few = names => names.length < 5 ? list(names) : list([...names.slice(0, 3), t('others', { n: names.length - 3 })]);
function commit(reply) {
  if (!playing()) return;
  const minds = [...met].map(parse).filter(q => !person(q).seat && !same(q, a0(heard)));
  const from = state, a = heard, w = a.w, next = play(from, { line, reply }), said = voice, notes = [], fresh = [];
  if (w && gifts()) data.taught[gifts()] = 1;
  if (teach) data.taught[teach] = 1;
  if (showed) data.taught['see' + showed] = 1; showed = '';
  const clothsBefore = cloths.filter(clothOpen).length;
  if (reply === 'theirs') { if (!data.ideas[a.own]) fresh.push(t('newIdea', { names: t('idea' + a.own, { name: t(a.own === 'alone' ? 'aCousin' : 'aNeighbour') }) })); data.ideas[a.own] = (data.ideas[a.own] | 0) + 1; }
  if (cloths.filter(clothOpen).length > clothsBefore) fresh.push(t('newCloth', { name: clothName(cloths.filter(clothOpen).at(-1)) }));
  // What the evening brought, read by comparing the two positions.
  const kept = [], broke = [], home2 = [];
  next.hs.forEach((h, i) => {
    const wore = from.hs[i].due || (reply === 'promise' && w.i === i), sat = from.hs[i].seat || (w?.kind === 'home' && w.i === i && next.last.ev.includes('sit'));
    if (wore && h.left) broke.push(i); else if (wore && !h.due && h.seat) kept.push(i); if (sat && !h.seat && !h.left) home2.push(i);
  });
  const name = i => firstName(next, home(i)), friend = i => ({ friend: name(next.hs[i].friend) }), p = w?.p;
  const own = reply === 'theirs' && { voice: say('i' + a.own, p, { friend: ghost.who !== w.i || w.kind === 'hall' ? name(ghost.who) : '' }) };
  news = { who: human(w), voice: !w ? t(line.length ? 'nlay' : 'nrest') : own ? own.voice : reply === 'mend' ? say(person(w).want === 'chair' ? 'gift' : 'mend', p) : reply === 'promise' ? say('promise', p, friend(w.i)) : reply === '' ? said : t('nlay'), notes };
  if (kept.length) { const i = kept[0]; if (reply !== 'theirs' && w?.kind !== 'hall') Object.assign(news, { who: home(i), voice: say('kept', i % 3, friend(i)) }); for (const k of kept) notes.unshift(t('nkept', { people: peoples[k % 3].name })); }
  if (broke.length) { const i = broke[0]; Object.assign(news, { who: home(i), voice: say('broke', i % 3, friend(i)) }); if (home2.length) notes.unshift(t('nwith', { names: home2.map(name).join(', ') }) + ' “' + say('leaving', home2[0] % 3) + '”'); for (const k of broke) notes.unshift(t('nbroke', { name: name(k) })); }
  const rain = next.last.ev.find(e => e.startsWith('rain')); if (rain) { const n = +rain.slice(4); notes.push(t(n === 1 ? 'nrain1' : 'nrain', { n })); }
  for (let q = 0; q < 3; q++) if ((from.halls[q].seat || (w?.kind === 'hall' && w.i === q && next.last.ev.includes('sit'))) && !next.halls[q].seat) notes.push(t('nrose', { people: peoples[q].name }));
  cue(broke.length ? 'broke' : rain ? 'rain' : kept.length ? 'kept' : reply === 'promise' ? 'ribbon' : own ? 'idea' : w?.kind === 'hall' && reply === '' ? over(next) === 'won' ? 'finale' : crowned(next) > 1 ? 'crown2' : 'crown' : w && reply !== 'stop' ? 'sit' : line.length ? 'planks' : 'rest');
  rec?.event('turn', { turn: from.turn, line, reply, why: a.why, own: a.own, verdict: a.verdict, events: next.last.ev, planks: next.planks, crowns: crowns(next) });
  state = next; table = joined(next);
  news.vital = notes.length;
  // What the turn changed for others: the next crown's wish, people the player has heard who now think otherwise, and a word from the next chair.
  const sat = next.last.ev.includes('sit') && person(w).seat;
  const turned = [];
  for (const id of met) { const q = parse(id), h = person(q); if (h.seat || h.left) continue; const now = changed(q); if (now && !doubt.has(id) && minds.some(x => same(x, q))) turned.push(q); if (!hushed()) told.set(id, willing(q)); else if (now) doubt.add(id); else doubt.delete(id); }
  const call = q => (q.kind === 'hall' ? nameOf : firstName)(next, q);
  if (over(next)) { /* nobody is asked again */ }
  else if (hushed()) { if (turned.length) notes.push(t(turned.length === 1 ? 'changed1' : 'changed', { names: few(turned.map(call)) })); }
  else for (const now of [true, false]) { const who = turned.filter(q => willing(q) === now && !(q.kind === 'hall' && (now || w?.kind === 'hall'))); if (who.length) notes.push(t(now ? 'nowYes' : 'nowNo', { names: list(who.map(call)) })); }
  if (sat && !notes.length && !kept.length && !broke.length) {
    const d = stepsFrom(next, person(w).c), by = next.hs.map((_, i) => i).filter(i => next.hs[i].seat && !(w.kind === 'home' && w.i === i) && d[next.hs[i].c] >= 0).sort((x, y) => d[next.hs[x].c] - d[next.hs[y].c])[0];
    if (by !== undefined) notes.push(name(by) + ': “' + chat(by % 3, w.kind === 'hall' ? 3 : w.i % 3) + '”');
  }
  notes.splice(news.vital, 0, ...fresh); news.vital += fresh.length;
  if (sat && w.kind === 'hall' && !over(next) && crowns(next) < next.L.goal && next.halls.some(h => !h.seat && !h.used.includes('proud'))) notes.splice(news.vital, 0, t(crowns(next) === 1 ? 'nnext1' : 'nnext', { n: crowns(next) }));
  keep();
  const heardNews = news; news.won = over(next) === 'won' && sat && w.kind === 'hall'; clear(); news = heardNews; hint = '';
  if (over(state)) credit();
  persist();
  wait4(400); holdRest(1100);
  if (motion()) { anim = { from, u: 0, long: news.won ? 3.6 : sat && w.kind === 'hall' ? 2.4 : own ? 1.6 : 1.2 }; render(); } else landed();
  if (keyboard && !over(state) && !anim) $('waiting').firstElementChild?.focus();
}
function holdRest(ms) { // Rest stands where the answer buttons stood: a late second tap must not throw a turn away
  if (auto) return; restLock = performance.now() + ms; $('rest').classList.add('wait'); setTimeout(() => performance.now() >= restLock - 20 && $('rest').classList.remove('wait'), ms);
}
function landed() { if (anim) { wait4(250); holdRest(900); } anim = null; if (over(state)) ending(true); else { render(); toll(); if (keyboard && document.activeElement === document.body) focus($('waiting').firstElementChild); } }

const toll = () => { if (lastTurn(state)) cue('bell'); };

// ---- the end of a supper ----
let award = '', earned = 0;
const wanted = s => s.L.goal * NEED + 2, atTable = (s, j = joined(s)) => s.hs.filter(h => h.seat && j[h.c] >= 0).length;
function credit() { // saved with the last move, so a reload during the picture loses nothing
  const s = state, won = over(s) === 'won', short = puzzle >= 0, run = data[slot()], j = joined(s);
  award = ''; earned = won ? rewound ? 1 : 1 + (s.turn - 1 < s.L.turns ? 2 : 0) + (atTable(s, j) >= wanted(s) ? 4 : 0) : 0;
  rec?.end(won ? 'won' : 'lost', { turn: s.turn - 1, crowns: crowned(s), ...(rewound && { back: true }), guests: s.hs.filter(h => h.seat).length, ...s.tally });
  for (let p = 0; p < 3; p++) if (guests(s, p, j)) data.met[p] = (data.met[p] | 0) + 1;
  data[slot()] = null; data.lastRun = run;
  if (won) data.won = run;
  if (short) { if (won) data.solved[puzzles[puzzle].id] = 1; return; }
  data.stars[starKey()] = mask() | earned; if (!won && !day && run?.moves.length > 3) data.lost = run;
  if (!day) {
    if (!rewound) data.tries[level] = (data.tries[level] | 0) + 1;
    if (won && data.unlocked === level) { data.unlocked++; if (data.unlocked === LEVELS.length) award = t('complete'); }
  }
}
function ending(fresh) {
  const s = state, won = over(s) === 'won', short = puzzle >= 0, n = atTable(s);
  supper = won ? motion() ? 0 : 1 : null; facts = won ? chronicle(s) : null; teller = null;
  if (fresh) cue(won ? 'won' : 'lost');
  show('end'); text('eyebrow', runName()); text('title', t('title'));
  text('outcome', t(won ? 'won' : 'lost'));
  text('report', short ? won ? t('solved', { n: turnsWord(s.moves.length - puzzles[puzzle].moves.length) }) : puzzles[puzzle].hint : won ? runName() + ': ' + t('wonReport', { n, c: t(crowned(s) === 1 ? 'crown1' : 'crownsN', { n: crowned(s) }), t: turnsWord(s.turn - 1) }) + (s.turn - 1 === s.L.turns ? ' ' + t('lastGasp') : '') : (crowned(s) < s.L.goal && !s.halls.some(h => h.seat && joined(s)[h.c] < 0) ? t(!crowned(s) ? 'lostReport1' : 'lostReport', { c: crowned(s), m: s.L.goal }) + ' ' : '') + almost(s));
  const all = mask() | earned;
  $('stars').hidden = short || !all;
  $('stars').replaceChildren(...[1, 2, 4].map((bit, i) => { const li = el('li', null, all & bit ? '' : 'no'); li.append(el('i', all & bit ? '★ ' : '☆ '), t('star' + (i + 1), { n: wanted(s) })); return li; }));
  text('award', fresh ? [award, won && rewound && !short ? t('wonBack') : '', ...(news?.notes || [])].filter(Boolean).join(' ') : '');
  $('table').hidden = !won;
  { const n = won ? 0 : back(); $('backEnd').hidden = !n; text('backEnd', t('goBack1', { n })); } $('retry').className = won ? '' : 'primary';
  if (won) {
    $('guests').replaceChildren(...[...s.halls.map((h, i) => [h, { kind: 'hall', i }]), ...s.hs.map((h, i) => [h, home(i)])].filter(([h]) => h.seat).map(([h, w]) => {
      const b = el('button', (w.kind === 'hall' ? '♛ ' : '') + (w.kind === 'hall' ? nameOf : firstName)(s, w)); b.style.setProperty('--flag', flags[h.p]); b.onclick = () => tell(h.c); return b;
    }));
    $('teller').hidden = true; text('tale', t('tapGuest'));
  }
  text('forward', t(short ? 'nextPuzzle' : 'forward'));
  $('forward').hidden = !won || !!day || (short ? puzzle >= puzzles.length - 1 : level >= LEVELS.length - 1);
  if (keyboard) $($('forward').hidden ? 'retry' : 'forward').focus();
  tomorrow('#tomorrow', { on: Boolean(day), zone: 'utc', day, lang });
}
function almost(s) { // after a loss: what really stood in the way of the nearest crown
  const j = joined(s), hall = i => nameOf(s, { kind: 'hall', i }), cut = s.halls.findIndex(h => h.seat && j[h.c] < 0), owe = s.hs.find(h => h.due);
  if (cut >= 0) return t('lostCut', { name: hall(cut) });
  if (owe && crowned(s) >= s.L.goal) return t('lostRibbon', { name: firstName(s, home(owe.friend)) });
  const [n, i] = s.halls.map((h, p) => [h.seat ? 9 : Math.max(0, NEED - guests(s, p, j)) + (willing({ kind: 'hall', i: p }) ? 0 : .5), p]).sort((a, b) => a[0] - b[0])[0], v = view({ kind: 'hall', i }), name = hall(i);
  if (n > 2.5) return '';
  if (n >= 1) return t(n < 2 ? 'lostNear' : 'lostNear2', { name, n: 2 });
  return !n ? t('lostReady', { name }) : v ? t(v.why[0] === 'proud' ? crowns(s) === 1 ? 'lostProud1' : 'lostProud' : 'goalNo', { name, m: crowns(s), n: plain('count', v, v.way), why: v.why.map(k => plain(k, v, v.way)).join(' ') }) : t('noWay', { name });
}
let backs = { of: null, n: 0 };
function back() { // how many turns to take back: at least three, and to a place from which the bot really finds a win. 0: only a new start helps
  if (puzzle >= 0 || day) return 0;
  if (backs.of !== state) { let n = 3; while (n < state.moves.length && !findWin(before(state, n), bots)) n++; backs = { of: state, n: n < state.moves.length ? n : 0 }; }
  return backs.n;
}
function goBack() { // a campaign supper can be taken back and played on, for one star
  if (screen === 'game') rec?.end('back', { turn: state.turn });
  begin(before(state, back() || Math.min(3, state.moves.length)), true, true, met);
}
const turnsWord = n => t(n === 1 ? 'turn1' : 'turnsN', { n });
function chronicle(end) { // play the supper again and note what happened to everybody
  const out = {}, of = w => out[w.kind + w.i] ||= { asked: 0 }; let s = start(end.setup, end.setup.over);
  for (const m of end.moves) {
    const a = ask(s, m.line), gh = m.reply === 'theirs' && preview(s, m.line, a), next = play(s, m), w = human(a.w), none = !s.hs.some(h => h.seat), call = i => firstName(end, home(i));
    if (w) {
      const f = of(w); f.asked++;
      if (gh) {
        if (a.own === 'alone') of(home(gh.who)).sent = 1; else if (a.own === 'proud') of(home(gh.who)).carried = 1;
        else if (a.own === 'first') { f.swapped = call(gh.who); of(home(gh.who)).swapped = call(w.i); }
        else f[{ elbow: 'moved', draught: 'bench', busy: 'door', keep: 'fence', word: 'sorry', feud: 'curtain', tiff: 'curtain' }[a.own]] = 1;
      }
      if (next.last.ev.includes('sit')) {
        if (f.turn) f.back = 1; f.turn = s.turn; f.first = none; f.mended = m.reply === 'mend' && at(s, w).want === 'roof'; f.gift = m.reply === 'mend' && !f.mended;
        if (w.kind === 'hall') f.crown = crowns(s) + 1;
        if (m.reply === 'promise') { const g = s.hs[w.i].friend; f.ribbon = call(g); of(home(g)).fetched = call(w.i); }
      }
    }
    next.hs.forEach((h, i) => { if (h.left && !s.hs[i].left) delete of(home(h.friend)).fetched; });
    s = next;
  }
  return out;
}
function tell(c) {
  if (!facts || c < 0) return;
  const w = whoAt(c); if (!w || !person(w).seat) return;
  const id = w.kind + w.i, f = facts[id], told = tale(f, person(w).p);
  f.told = teller === id ? f.told + 1 : f.told ?? 0; teller = id; pick = w;
  $('teller').hidden = false; face($('teller'), w, 'warm');
  $('tale').replaceChildren(el('b', nameOf(state, w) + ': '), told[f.told % told.length]); cue('select');
}
function load(run, expected = '') { // sets which game this is, then plays its moves again
  const at = run.puzzle ? puzzles.findIndex(p => p.id === run.puzzle) : -1; if (run.puzzle && at < 0) throw new Error('unknown puzzle');
  const s = restore(run, expected);
  puzzle = at; day = run.day || ''; daily = !!day;
  if (!daily && puzzle < 0) level = s.setup.level;
  return s;
}
begins('play', () => begin(fresh()));
$('resume').onclick = () => { try { const run = data[slot()]; begin(load(run), true, !!run.back, run.met, run.doubt); } catch (error) { console.error(error); data[slot()] = null; persist(); menu(); warning('invalid'); } };
$('restart').onclick = () => { rec?.end('restart', { turn: state.turn }); again(); };
const again = () => begin(puzzle >= 0 ? replay({ v: 1, ...puzzles[puzzle] }) : start(state.setup, state.setup.over));
begins('retry', again);
$('back').onclick = $('backEnd').onclick = goBack;
begins('forward', () => { if (puzzle >= 0) puzzle++; else level++; begin(fresh()); });
$('home').onclick = () => { menu(); focus($('play')); };
$('lostBack').onclick = () => { try { state = load(data.lost, 'lost'); met = new Set(data.lost.met); goBack(); } catch (error) { console.error(error); data.lost = null; persist(); menu(); warning('invalid'); } };
$('lastSupper').onclick = () => { try { state = load(data.won, 'won'); earned = 0; clear(); ending(false); } catch (error) { console.error(error); data.won = null; persist(); menu(); warning('invalid'); } };

let last = 0, time = 0;
function animate(now) {
  const gone = (now - last) / 1000, dt = Math.min(.1, gone);
  if (screen !== 'options' && screen !== 'people' && !document.hidden && dt >= 1 / 45) {
    last = now; time += dt;
    if (anim) { anim.u = Math.min(1, anim.u + Math.min(.4, gone) / anim.long); if (anim.u >= 1 || !motion()) landed(); }
    if (supper !== null && supper < 1) supper = Math.min(1, supper + dt / 7);
    if (state && boardView) paint();
  }
  requestAnimationFrame(animate);
}
// The lights over the valley count the crowns. It gets dark over the last three turns. When the supper is lost the lights go out.
const lamps = s => over(s) === 'lost' ? 0 : Math.min(1, crowned(s) / s.L.goal), late = s => Math.max(0, Math.min(1, 1 - (limit() - s.turn) / 3));
let glow = { of: null, set: null }, shown = { of: null, way: null };
function demo() { // turn 1 of level 1: a finger of light draws the way to the nearest house, over and over
  if (shown.of !== state) { const F = reach(state), h = state.hs.reduce((a, b) => F(b.c) < F(a.c) ? b : a); shown = { of: state, way: [WELL, ...route(state, h.c)] }; }
  return shown.way;
}
function paint() {
  const on = screen === 'game' && !anim;
  if (on && glow.of !== state) { const F = reach(state); glow = { of: state, set: new Set([...state.hs, ...state.halls].filter(h => !h.seat && !h.left && F(h.c) <= state.planks).map(h => h.c)) }; }
  const due = on && state.hs.filter(h => h.due).sort((a, b) => a.due - b.due)[0], promised = heard?.replies.includes('promise') ? state.hs[heard.w.i].friend : due ? due.friend : -1;
  // Paper has no idle motion. Avoid redrawing every tile on every frame.
  const signature = boardView === map && [screen, cv.clientWidth, cv.clientHeight, data.look, data.cloth, line, keys, anchor,
    hover?.kind, hover?.i, pick?.kind, pick?.i, sought?.i, lesson?.k, promised, scout?.w?.i, supper].join('|'), evening = ['game', 'end'].includes(screen);
  if (boardView === map && paint.state === state && paint.previous === signature) { names(); return; }
  paint.state = state; paint.previous = boardView === map ? signature : null;
  boardView.draw(state, { lamps: evening ? [lamps(anim ? anim.from : state), lamps(state)] : [0, 0], late: evening ? [late(anim ? anim.from : state), late(state)] : [0, 0], toast: on && finale, time: motion() ? time : 0, look: data.look, cloth: data.cloth, still: !motion(), line: on ? line : [], ask: on ? heard?.w ? heard : scout : null, preview: on ? ghost : null,
    reach: on && !line.length ? keys ? new Set([anchor]) : glow.set : null, friend: on ? promised : -1, pick: on || screen === 'end' ? on && (hover || sought || (!line.length && !pick && lesson?.i >= 0 ? home(lesson.i) : null)) || pick : null, last: limit(), change: anim, supper: screen === 'end' ? supper : null, bump: on && time < bumpUntil ? bumped : -1,
    show: on && !line.length && !pick && puzzle < 0 && state.setup.level === 0 && state.turn === 1 ? demo() : null });
  names();
}
// Names, prices and short tags lie over the picture as text, so that they stay sharp and readable at any size.
let tags = '';
function names() {
  const on = screen === 'game' && !anim && state && !over(state), s = state, out = [], w = heard?.w;
  const id = on ? [s.setup.seed, s.moves.length, cv.clientWidth, cv.clientHeight, line, hover?.kind, hover?.i, pick?.kind, pick?.i, sought?.i, lesson?.k, [...met].map(x => mark(parse(x))).join(''), ghost?.who, heard?.verdict].join() : '';
  if (id === tags && names.board === boardView && names.state === s) return;
  tags = id; names.board = boardView; names.state = s;
  if (on) {
    const add = (c, words, cls, p, oven, vital) => out.push([c, words, cls, p, oven, vital]), who = new Map(), name = (q, vital = true) => { if (vital || !who.has(q.kind + q.i)) who.set(q.kind + q.i, [q, vital]); }; // vital: never left out for want of room
    if (w || scout) { const a = w ? heard : scout, q = human(a.w), h = person(q); name(q); if (sought) name(sought); if (ghost && ghost.who !== undefined && !(w.kind === 'hall' && ghost.who === w.i && !['alone', 'proud'].includes(ghost.own))) name(home(ghost.who)); if (q.kind === 'home') { if (h.foe >= 0 && s.hs[h.foe].seat) name(home(h.foe)); if (a.replies.includes('promise')) name(home(h.friend)); const d = stepsFrom({ table: [...s.table, ...(w ? line : a.way)].filter(c => !s.curt.includes(c)) }, h.c); if (a.why.includes('elbow')) s.hs.forEach((g, i) => { if (g.seat && d[g.c] >= 0 && d[g.c] <= s.L.elbow) name(home(i)); }); } }
    else if (!line.length) {
      if (hover) name(hover);
      if (pick) name(pick);
      s.hs.forEach((h, i) => {
        if (h.seat || h.left) return;
        if (cv.clientHeight >= 460 || glow.set.has(h.c) || s.hs.some(g => g.due && g.friend === i)) name(home(i), s.hs.some(g => g.due && g.friend === i));
      });
    }
    const wet = s.L.rain === s.turn && !(line.length && !legal(s, line)) ? cutOff(s, forecast(s, line, heard?.replies[0] ?? '').next) : { cut: [], crowns: [] }, cuts = new Set([...wet.cut.map(i => 'home' + i), ...wet.crowns.map(i => 'hall' + i)]); for (const id of cuts) name(parse(id)); // whom the rain will cut off tonight
    for (const [q, vital] of who.values()) { const m = !person(q).seat && !w ? mark(q) : ''; add(person(q).c, firstName(s, q).replace('The ', '') + (cuts.has(q.kind + q.i) ? ' ☂' : m && ' ' + m), 'name', q.kind === 'hall' ? q.i : q.i % 3, q.kind === 'home' && !person(q).seat && person(q).busy > s.turn && !saved(s, q.i) ? person(q).busy : 0, vital); }
    if (boardView !== map) for (const c of line) if (s.t[c] > 1 && !s.table.includes(c)) add(c, t(s.t[c] === 3 ? 'rockTag' : 'streamTag', { n: s.t[c] }), 'cost');
    if (boardView !== map && lesson?.k === 'rough') for (const [c, n] of s.t.entries()) if (n > 1 && !s.table.includes(c) && !out.some(o => o[1].startsWith(n === 3 ? 'rock' : 'stream'))) add(c, t(n === 3 ? 'rockTag' : 'streamTag', { n }), 'cost');
  }
  $('names').replaceChildren(...out.map(([c, words, cls, p, oven, vital]) => { const p0 = boardView.screenOf(c), e = el('span', words, cls); e.vital = !!vital; if (oven) e.append(el('b', oven, 'oven')); if (p !== undefined) e.style.setProperty('--flag', flags[p]); e.style.left = p0.x + 'px'; e.style.top = p0.y + 'px'; return e; }));
  const wide = cv.clientWidth; for (const e of $('names').children) { const half = e.offsetWidth / 2, x = parseFloat(e.style.left); e.style.left = Math.max(half + 2, Math.min(wide - half - 2, x)) + 'px'; }
  const costs = [...$('names').children].filter(e => e.className === 'cost'); for (const e of costs) if (costs.some(o => o !== e && Math.abs(parseFloat(o.style.left) - parseFloat(e.style.left)) < 58 && Math.abs(parseFloat(o.style.top) - parseFloat(e.style.top)) < 18)) e.dataset.tight = 1;
  for (const e of costs) if (e.dataset.tight) e.textContent = e.textContent.split(' ').at(-1);
  const placed = []; // Avoid colliding labels, including at the bottom edge.
  for (const e of [...$('names').children].filter(e => e.className === 'name').sort((a, b) => b.vital - a.vital || parseFloat(a.style.top) - parseFloat(b.style.top))) { // who is asked or in danger takes a place first
    const half = e.offsetWidth / 2, x = parseFloat(e.style.left), base = Math.min(parseFloat(e.style.top), cv.clientHeight - 26);
    const free = [base, base + 22, base - 22].find(v => v >= 0 && v <= cv.clientHeight - 26 &&
      placed.every(p => Math.abs(p.x - x) >= p.half + half || Math.abs(p.y - v) >= 21)), y = free ?? (e.vital ? base : undefined);
    if (y === undefined) { e.hidden = true; continue; }
    e.style.top = y + 'px'; placed.push({ x, y, half });
  }
}
menu();
requestAnimationFrame(animate);

// ?auto=1 plays a whole level through the real buttons with a bot.
if (auto) try {
  const { choose } = bots;
  const wait = () => new Promise(resolve => requestAnimationFrame(resolve));
  const point = (type, c) => { const at = boardView.screenOf(c), box = cv.getBoundingClientRect(); cv.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: box.left + at.x, clientY: box.top + at.y, bubbles: true })); };
  level = Math.min(LEVELS.length - 1, Math.max(0, +query.get('level') || 0));
  data.unlocked = LEVELS.length;
  menu();
  if (query.has('seed')) begin(start({ level, seed: +query.get('seed') >>> 0 })); else $('play').click();
  await wait();
  const stop = +query.get('stop') || Infinity;
  while (screen === 'game' && state.turn < stop) {
    const turn = state.turn, want = choose(state, query.get('bot') || 'short'), to = want.line.at(-1), w = to >= 0 && whoAt(to);
    if (!want.line.length) $('rest').click();
    else {
      if (w && person(w).c === to) $('waiting').querySelector(`[data-who=${w.kind}${w.i}]`).click();
      if (line.join() !== want.line.join() && boardView) { // another way than the cheapest: drag it
        if (line.length) $('undo').click();
        point('pointerdown', near[want.line[0]].find(n => table[n] >= 0)); for (const c of want.line) point('pointermove', c); point('pointerup', to);
      }
      if (line.join() !== want.line.join()) throw Error('The line drawn is not the line wanted: ' + JSON.stringify([turn, line, want.line]));
      $('r-' + (want.reply || (heard.w ? 'seat' : 'lay'))).click();
    }
    await wait();
    if (state.turn !== turn + 1) throw Error('The turn did not pass');
  }
  if (over(state) && JSON.stringify(save(replay(data.lastRun))) !== JSON.stringify(save(state))) throw Error('Replay mismatch');
  document.body.dataset.auto = over(state) || 'stopped';
} catch (error) { document.body.dataset.auto = 'error'; throw error; }
