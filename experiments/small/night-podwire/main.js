import { create, grab, pull, release, tick, cancel, fret, heldShape, pitchOf, partials, daily, podX, TICK, plates, PARS, MAX_PULL, COUNT, at, BASE, SPACING } from './sim.js';
import { draw, backdrop, PEG_REACH, pegAt } from './art.js';
import { parSteps, followCue } from './solve.js';
import { t, lang, setLang, apply, plantName, roman, dateLabel } from './words.js';
import { readJson, writeJson } from '../../kit/save.js';
import { withSrc } from '../../kit/friend.js';
import { sound, musicSwitch } from '../../kit/audio.js';
import { hint } from '../../kit/hint.js';
import { screens } from '../../kit/screens.js';
import { onLeave, isPauseKey, onControl } from '../../kit/pause.js';
import { keyBoard, keyFocus, arrow, ring, cardKeys } from '../../kit/keys.js';
import { lab } from '../../kit/lab.js';
import { home } from '../../kit/home.js';
import { playZoom } from '../../kit/zoom.js';
import { shareLink } from '../../kit/room.js';
import { askedDay } from '../../kit/seed.js';
import { settings } from '../../kit/settings.js';

playZoom({ surface: '#board' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const $ = id => document.getElementById(id);
const board = $('board'), ctx = board.getContext('2d');
// Saves. `progress` keeps its shipped meaning (plates I-VI: next 1-6, complete when VI is done) so older
// readers and the hub stay right. Plates VII on, bests and the daily plate live under new keys.
const key = 'night-podwire:progress', bookKey = 'night-podwire:book', dayKey = 'night-podwire:daily';
const SIX = 6, TOTAL = plates.length;
function readSave() {
  const stored = readJson(key);
  return stored?.v === 1 && Number.isInteger(stored.next) && stored.next >= 1 && stored.next <= SIX ? stored : null;
}
function readBook() {
  const b = readJson(bookKey);
  return b?.v === 1 && Number.isInteger(b.reached) && b.reached >= 1 && b.reached <= TOTAL ? b : null;
}
function readDays() {
  const d = readJson(dayKey);
  return d?.v === 1 && d.days && typeof d.days === 'object' ? d : null;
}
const stored = readSave(), storedBook = readBook();
const save = stored ? { v: 1, next: stored.next, complete: stored.complete === true, sound: stored.sound !== false }
  : { v: 1, next: 1, complete: false, sound: true };
const book = { v: 1, reached: Math.max(storedBook?.reached || 1, save.complete ? SIX + 1 : save.next), done: storedBook?.done === true,
  best: { ...(storedBook?.best || {}) } };
const days = { v: 1, days: { ...(readDays()?.days || {}) } };
// A soft flute bed under the plate (beads lab-13r), kept low so the plucks stay clear; the device-wide Music switch
// silences it, Sound silences all.
const audio = sound({ on: () => save.sound, music: { preset: 'flute', bpm: 70, key: 1, volume: 0.7 } });
let mus = null;
const query = new URLSearchParams(location.search);
// Play recording for the game lab: one run is one plate, from the first pull of the wire to all pods open,
// a restart, or leaving it for another plate. The daily plate is recorded the same way with mode 'daily'.
// Opened from the small games' home (?from=small): a way back on the pause card and beside Next plate.
const rec = home(lab('night-podwire', { lang }), { back: ['#paused .sheet', '#won'], lang });
mus = musicSwitch({ rec, buttons: ['music'], words: on => t(on ? 'musicOn' : 'musicOff') });
// Options (2026-12-22), each with today's behaviour as its default; none changes a rule of the wire.
//   look: the print (Blueprint used to be reachable only by ?look=blueprint, which still works for one visit)
//   impact: 'calm' drops the freeze, slow motion and shake when a pod bursts
//   exposure: the wildcard, a pale band of everywhere the wire has been since the last pluck
const set = settings('night-podwire', {
  look: { values: ['herbarium', 'blueprint'], def: 'herbarium' },
  impact: { values: ['full', 'calm'], def: 'full' },
  exposure: { values: ['off', 'on'], def: 'off' },
}, { rec });
let look = query.get('look') === 'blueprint' ? 'blueprint' : set.get('look');
// A date the calendar does not have (?date=2026-02-30) names a real day (2 March): use that day's own key, so it
// cannot keep a second result for the same plate (lab-6tw5 F7).
function dayNow() {
  const asked = new Date(askedDay(query.get('date')) + 'T00:00:00Z');
  return Number.isFinite(asked.getTime()) ? asked.toISOString().slice(0, 10) : askedDay(null);
}
// Read again whenever a plate starts, except a retry of the daily, which keeps the date it began with: a tab left open
// over midnight starts the new day's plate.
let today = dayNow();
// A result saved under the alias before 2026-12-22 is that day's first result (the real day's own entry wins if both exist).
{
  const alias = query.get('date') || '';
  if (alias !== today && /^\d{4}-\d{2}-\d{2}$/.test(alias) && Object.hasOwn(days.days, alias)) days.days[today] ??= days.days[alias];
}
let burstInk;
function applyLook() {
  document.documentElement.dataset.look = look;
  document.querySelector('meta[name="theme-color"]').content = look === 'blueprint' ? '#15374b' : '#f5efde';
  burstInk = look === 'blueprint' ? '#f3d9a0' : '#b0612f';
}
applyLook();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let state, screen, mode = 'plates', pointer = null, last = 0, carry = 0, knownOpened = 0, winTime = null;
// Feel, drawn and felt only (the wire's rules never see it): a short freeze when a pod bursts, slow motion as the
// last pod goes, a small shake, a ring where the husk split, and haptics where the phone has them (Android browsers;
// iOS Safari ignores vibrate). Reduced motion turns off the freeze, slow motion, shake and buzz; the sound switch turns off the buzz.
let freeze = 0, slow = 0, shake = 0, bursts = [], pullStep = 0;
// Chrome ignores (and logs) vibrate before the page's first completed tap; skip it until then.
const buzz = pattern => { if (!reduced.matches && save.sound && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate?.(pattern); } catch {} };
let lastPluck = -Infinity, trail = [], frameCount = 0, parJob = null, dayPar = null;
// Since the last pluck: the highest the wire stood under each pod (the chalk tick a miss leaves) and everywhere the
// wire has been (the long-exposure band). Drawn only; the wire's rules never see them.
let reach = [], envelope = null, missFull = false, firstRelease = null, cueBad = false, stamp = null, practice = false, shelfFrom = null;
let wasFull = false;
const atStop = () => !!state.grip && state.grip.depth >= (state.maxPull ?? MAX_PULL) - 1e-6; // a key pull adds and subtracts its way to the stop
const EDGE = 9; // board units a press may land past the end of a winding and still take it
function sample() {
  if (!state.ringing) return;
  state.pods.forEach((pod, k) => {
    if (pod.open || pod.type === 'tuned') return;
    const x = podX(state, pod), r = -at(state, x);
    if (!reach[k]) reach[k] = { x, reach: r, span: 0 };
    else if (r > reach[k].reach) { reach[k].x = x; reach[k].reach = r; }
    if (pod.swing) for (let px = pod.x0 - pod.swing[0]; px <= pod.x0 + pod.swing[0]; px += SPACING) reach[k].span = Math.max(reach[k].span, -at(state, px));
  });
  if (envelope) for (let i = 0; i < COUNT; i++) {
    const u = state.u[i];
    if (u < envelope.lo[i]) envelope.lo[i] = u;
    if (u > envelope.hi[i]) envelope.hi[i] = u;
  }
}
function freshMarks() {
  reach = state.pods.map(() => null);
  envelope = { lo: Array(COUNT).fill(0), hi: Array(COUNT).fill(0) };
}
// Why the last pluck opened nothing, in the order a player can act on it: depth, then timing, then place.
function missCause() {
  // Most plates past VI open only at the full pull (Node sweep, 2026-12-22), so anything short of the stop is 'pull
  // farther'; a pull at the stop (the same test that turns the stop bar solid) that still missed is about timing or place.
  if (!missFull) return 'short';
  const shut = state.pods.filter(pod => !pod.open);
  if (shut.some(pod => pod.type === 'double')) return 'missDouble';
  if (state.live) return 'missBeat';
  // A swinging pod: timing is the cause only if the crest stood high enough somewhere along the pod's swing.
  // If the wire there never rose (a clamped peg kept the wave on the other side), no release time would help.
  const swung = state.pods.map((pod, k) => [pod, reach[k]]).filter(([pod]) => !pod.open && pod.swing);
  if (swung.some(([pod, m]) => (m?.span || 0) >= pod.height)) return 'missTime';
  if (swung.length) return state.frets?.length ? 'missPeg' : 'missPlace';
  if (shut.every(pod => pod.type === 'tuned')) return 'missTuned';
  const near = Math.max(...state.pods.map((pod, k) => pod.open || pod.type === 'tuned' ? 0 : (reach[k]?.reach || 0) / pod.height));
  return near >= .85 ? 'missNear' : 'missPlace';
}
const burstSeen = new WeakSet();
let burstAt = [];
const card = cardKeys(() => screen === 'won' ? $('next') : null);
const show = screens(['paused', 'won', 'shelf'], name => {
  if (name === 'won' && screen !== 'won') card.shown();
  screen = name;
  $('pause').disabled = name !== 'play';
  $('folio').inert = name === 'paused' || name === 'shelf';
  $('shelf').hidden = name !== 'shelf';
  $('paused').hidden = name !== 'paused'; // kit/keys.js checks for open modal dialogs before returning focus
  keyTip.el.hidden = name !== 'play';
});
// Merge with whatever another tab wrote since, then write both saves.
function store(toggleSound = false) {
  const latest = readSave(), latestBook = readBook(), latestDays = readDays();
  if (latest) {
    save.next = Math.max(save.next, latest.next);
    save.complete ||= latest.complete === true;
    if (typeof latest.sound === 'boolean') save.sound = latest.sound;
  }
  if (latestBook) {
    book.reached = Math.max(book.reached, latestBook.reached);
    book.done ||= latestBook.done === true;
    for (const [k, n] of Object.entries(latestBook.best || {})) if (Number.isInteger(n) && !(book.best[k] <= n)) book.best[k] = n;
  }
  // The saved entry is the first result and stands. This tab's copy may be older (loaded before another tab saved the
  // par), so it never replaces a saved one; it only fills a par the saved one still lacks.
  for (const [k, v] of Object.entries(latestDays?.days || {})) {
    const mine = days.days[k];
    days.days[k] = mine && v && v.par == null && mine.par != null && mine.plucks === v.plucks ? { ...v, par: mine.par } : v;
  }
  const keys = Object.keys(days.days).sort();
  while (keys.length > 40) delete days.days[keys.shift()];
  if (toggleSound) save.sound = !save.sound;
  const ok = [writeJson(key, save), writeJson(bookKey, book), writeJson(dayKey, days)].every(Boolean);
  $('status').textContent = ok ? '' : t('visitOnly');
}
const parOf = () => mode === 'daily' ? dayPar : PARS[state.level - 1];
let feedback = '', pendingMiss = '';
function showFeedback(message) {
  feedback = message;
  pendingMiss = '';
  const text = message ? t(message, { depth: Math.round(state.grip?.depth ?? 0), max: state.maxPull ?? MAX_PULL }) : '';
  if ($('feedback').textContent !== text) $('feedback').textContent = text;
}
function resultLine() {
  const n = state.plucks, par = parOf();
  return par == null ? t(n === 1 ? 'resultOne' : 'resultOther', { n, par: '…' }) : t(n === 1 ? 'resultOne' : 'resultOther', { n, par });
}
function updateFooter() {
  const n = state.pods.length;
  $('count').textContent = screen === 'won' ? resultLine() : t(n === 1 ? 'podsOne' : 'podsOther', { n: knownOpened, total: n });
  // Under the result: how it stands against par and, when it is over, a way to play the plate again at once.
  const par = parOf(), won = screen === 'won', counted = won && !practice && par != null;
  const key = !counted ? '' : state.plucks < par ? 'underPar' : state.plucks === par ? 'atPar' : mode === 'daily' ? 'overParDaily' : 'overPar';
  const lines = [key ? t(key, { par }) : '', won && mode === 'plates' && state.level === TOTAL && book.done ? t('collected') : ''];
  $('verdict').textContent = lines.filter(Boolean).join(' · ');
  $('verdict').className = key === 'underPar' || key === 'atPar' ? 'good' : '';
  $('again').hidden = !(won && mode === 'plates' && key === 'overPar');
  if (mode === 'plates' && state.level < TOTAL) $('next').textContent = t($('again').hidden ? 'next' : 'nextShort'); // room for Again at 360 px
  $('marks').hidden = mode === 'daily';
  [...$('marks').children].forEach((mark, i) => {
    const level = i + 1, best = book.best[level];
    mark.className = (mode === 'plates' && level === state.level ? 'current' : level < book.reached || book.done ? 'done' : '') +
      (best && best <= PARS[i] ? ' par' : '');
  });
  $('today').textContent = days.days[today] ? t('todayDone') : t('today');
  $('today').setAttribute('aria-pressed', String(mode === 'daily'));
}
// Shrink a long plant name until it fits on one line (down to 26 px); past that the ellipsis in the CSS takes over.
function fitTitle() {
  const h = $('species');
  h.style.fontSize = '';
  let size = parseFloat(getComputedStyle(h).fontSize);
  while (h.scrollWidth > h.clientWidth + 1 && size > 26) { size -= 2; h.style.fontSize = size + 'px'; }
}
addEventListener('resize', fitTitle);
function updateHeading() {
  $('number').textContent = mode === 'daily' ? t('dailyPlate', { date: dateLabel(today) })
    : t('plate', { n: roman(state.level), total: roman(TOTAL) });
  $('species').textContent = plantName(state.level);
  fitTitle();
  $('latin').textContent = plates[state.level - 1].latin;
  $('next').textContent = mode === 'daily' ? t('plates') : state.level === TOTAL ? t('again') : t('next');
  $('share').hidden = mode !== 'daily';
  $('sound').textContent = save.sound ? t('soundOn') : t('soundOff'); mus?.draw();
  document.title = t('brand');
}
let running = false;
function recEnd(outcome) {
  if (!running) return;
  running = false;
  rec.end(outcome, { plate: state.level, plucks: state.plucks, opened: knownOpened, pods: state.pods.length,
    secs: Math.round(state.time * 10) / 10, mode, par: parOf(),
    // `secs` counts the idle time before the first pluck too; this counts from the first release (lab-6tw5 F16).
    playSecs: firstRelease === null ? 0 : Math.round((state.time - firstRelease) * 10) / 10 });
}
function start(level, which = 'plates') {
  recEnd('quit');
  if ($('status').textContent === t('practice')) $('status').textContent = '';
  if (which !== 'daily' || mode !== 'daily') today = dayNow();
  mode = which;
  if (mode === 'daily') {
    const d = daily(today);
    state = create(d.level, d.seed, { spread: d.spread });
    dayPar = Number.isInteger(days.days[today]?.par) ? days.days[today].par : null;
    parJob = dayPar === null ? parSteps(d.level, d.seed, { spread: d.spread }) : null;
    // A daily board moves the pods. On a day when the plate's drawn gesture opens nothing there (2027-09-11 is one),
    // no hand is better than a wrong one (lab-6tw5 F8).
    cueBad = followCue(create(d.level, d.seed, { spread: d.spread })) === 0;
  } else {
    state = create(level, level * 417);
    parJob = null; cueBad = false;
  }
  freshMarks(); firstRelease = null; stamp = null; practice = false;
  pointer = null; last = 0; carry = 0; knownOpened = 0; winTime = null;
  showFeedback('');
  lastPluck = -Infinity; trail = []; freeze = slow = shake = 0; bursts = [];
  backdrop(state, look); // draw the paper now so the first frame stays light
  updateHeading();
  audio.release(); show('play'); updateFooter();
}
function abandonGrip() {
  const previous = pointer;
  if (previous === null) return;
  pointer = null;
  cancel(state);
  if (previous === KEY) showFeedback(state.won ? '' : 'cancelled');
  else if (board.hasPointerCapture(previous)) board.releasePointerCapture(previous);
}
function pause() {
  if (screen !== 'play') return;
  abandonGrip(); audio.hold(); show('paused');
  $('sound').textContent = save.sound ? t('soundOn') : t('soundOff');
  $('resume').focus({ preventScroll: true });
}
function resume() {
  last = 0; audio.release(); show('play');
  board.focus({ preventScroll: true }); // the keys need the board (2026-12-15: they died after a pause)
}
// The book of plates: every plate reached, its best against par, and a tap to play it again.
function drawShelf() {
  const grid = $('grid');
  grid.textContent = '';
  let good = 0;
  for (let level = 1; level <= TOTAL; level++) {
    const best = book.best[level], par = PARS[level - 1], open = level <= book.reached || book.done;
    if (best && best <= par) good++;
    const b = document.createElement('button'), mark = document.createElement('small');
    b.type = 'button'; b.dataset.level = level; b.disabled = !open;
    b.className = (best ? 'done' : '') + (mode === 'plates' && level === state.level ? ' now' : '');
    mark.textContent = !best ? '' : best < par ? '◆◆' : best === par ? '◆' : best + '/' + par;
    b.append(roman(level), mark);
    b.setAttribute('aria-label', t(best ? 'bookPlateBest' : open ? 'bookPlate' : 'bookLocked', { n: roman(level), name: plantName(level), best, par }));
    b.onclick = () => { start(level); board.focus({ preventScroll: true }); };
    grid.append(b);
  }
  $('shelf-sum').textContent = t('bookSum', { n: good, total: TOTAL });
  $('shelf-key').textContent = t('bookKey');
}
function openShelf() {
  if (screen !== 'play' && screen !== 'won') return;
  shelfFrom = screen;
  if (screen === 'play') { abandonGrip(); audio.hold(); }
  drawShelf(); show('shelf');
  ($('grid').querySelector('.now') || $('shelf-close')).focus({ preventScroll: true });
}
function closeShelf() {
  if (screen !== 'shelf') return;
  if (shelfFrom === 'won') { last = 0; audio.release(); show('won'); updateFooter(); } else resume();
}
$('book').onclick = openShelf;
$('marks').onclick = openShelf;
$('shelf-close').onclick = closeShelf;
$('shelf').onclick = e => { if (e.target === $('shelf')) closeShelf(); };
$('again').onclick = () => start(state.level, mode);
$('pause').onclick = pause;
$('resume').onclick = resume;
$('retry').onclick = () => start(state.level, mode);
$('next').onclick = () => {
  nextHint.done();
  if (mode === 'daily') start(book.done ? TOTAL : book.reached);
  else start(state.level % TOTAL + 1);
};
$('today').onclick = () => {
  if (screen === 'paused' || screen === 'shelf') return;
  if (mode === 'daily') start(book.done ? TOTAL : book.reached);
  else start(1, 'daily');
};
// The tick on Today is for the day it is now, also in a tab that comes back the next morning.
document.addEventListener('visibilitychange', () => { if (!document.hidden && mode !== 'daily' && today !== dayNow()) { today = dayNow(); updateFooter(); } });
$('sound').onclick = () => {
  store(true);
  $('sound').textContent = save.sound ? t('soundOn') : t('soundOff');
  updateFooter();
};
$('lang').onclick = () => {
  setLang(lang() === 'tr' ? 'en' : 'tr');
  apply(); keyTip.update(); updateHeading(); updateFooter(); drawOptions();
  if (feedback) showFeedback(feedback);
};
$('share').onclick = async () => {
  const entry = days.days[today], n = entry?.plucks ?? state.plucks, par = entry?.par ?? dayPar ?? '…';
  const marks = '◆'.repeat(Math.min(n, Number(par) || n)) + '◇'.repeat(Math.max(0, n - (Number(par) || n)));
  const text = t(n === 1 ? 'shareLineOne' : 'shareLine', { date: today, plate: plantName(state.level), n, par, marks });
  const url = withSrc(location.origin + location.pathname + '?daily&date=' + today); // the plate this result is for
  // Without a share sheet the kit copies only the link; copy the result line with it.
  let how;
  if (navigator.share) how = await shareLink(url, text);
  else try { await navigator.clipboard.writeText(text + ' ' + url); how = 'copied'; } catch { how = 'shown'; }
  $('status').textContent = how === 'shared' ? t('shared') : how === 'copied' ? t('copied') : text;
};
onLeave(pause);
// Only a pointer depends on the board's screen coordinates. A keyboard grip stays on the same node.
new ResizeObserver(() => { if (pointer !== KEY) abandonGrip(); }).observe(board);
addEventListener('keydown', e => {
  if (isPauseKey(e) && !e.repeat) {
    if (e.key === 'Escape' && pointer === KEY) { abandonGrip(); return; }
    if (screen === 'shelf') closeShelf(); else if (screen === 'paused') resume(); else pause();
  } else if (!isPauseKey(e)) keyWire(e);
});
// Keys: Left and Right move a ring along the wire, Enter or Space takes the wire there, Down and Up set how far it is
// pulled, Enter or Space again lets it go (the pluck), Escape puts it back unplucked, C clamps or frees the peg under the ring.
const KEY = -2;
let keyX = null;
const keyTip = keyBoard(board, () => t('keys'));
$('controls').after(keyTip.el);
board.addEventListener('blur', () => { if (pointer === KEY && document.activeElement !== board) abandonGrip(); });
function keyWire(e) {
  if (onControl(e) || e.target !== board || screen !== 'play' || (pointer !== null && pointer !== KEY) || e.altKey || e.ctrlKey || e.metaKey) return;
  // The ring stops on the windings and on the pegs, and crosses the gaps between them (review 2026-12-07 F1: it used to
  // jump back to the first winding at a gap, so keys could not reach Milkweed's second winding or Wallflower's peg).
  const pegs = (state.frets || []).map(f => nodeX(f.i));
  const useful = x => state.zones.some(([a, b]) => x >= a && x <= b) || pegs.includes(x);
  if (keyX === null || !useful(keyX)) keyX = (state.zones[0][0] + state.zones[0][1]) / 2;
  const k = arrow(e), g = state.grip;
  if (k) {
    e.preventDefault();
    if (pointer === KEY && g) {
      if (k[1]) {
        pull(state, g.y + Math.max(0, Math.min(MAX_PULL, g.depth + k[1] * (e.shiftKey ? 20 : 8))) - g.start);
        showFeedback(g.depth ? 'pull' : 'held');
        buzz(4);
      }
      return;
    }
    if (k[0] && pointer === null) {
      const next = keyX + k[0] * SPACING * (e.shiftKey ? 4 : 1);
      const ahead = [...state.zones.flat(), ...pegs].filter(x => k[0] > 0 ? x > keyX : x < keyX);
      if (useful(next)) keyX = next;
      else if (ahead.length) keyX = k[0] > 0 ? Math.min(...ahead) : Math.max(...ahead);
    }
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault(); if (e.repeat) return;
    if (pointer === KEY) { letGo(); return; }
    if (grab(state, keyX, BASE + at(state, keyX))) { pullStep = 0; buzz(6); pointer = KEY; audio.unlock(); showFeedback('held'); }
  } else if (e.key === 'c' || e.key === 'C') {
    const f = (state.frets || []).findIndex(f => Math.abs(keyX - nodeX(f.i)) < PEG_REACH);
    if (pointer === null && f >= 0 && fret(state, f)) { audio.unlock(); audio.noise(.03, .12, 2600); audio.tone(pitchOf(state, state.frets[f].i - 1).freq * 2, .08, .03, 'square'); trail = []; }
  }
}
function world(e) {
  const r = board.getBoundingClientRect();
  return { x: (e.clientX - r.left) * 360 / r.width, y: (e.clientY - r.top) * 380 / r.height };
}
const nodeX = i => 24 + 312 * i / (COUNT - 1);
board.addEventListener('pointerdown', e => {
  if (screen !== 'play' || pointer !== null || e.button !== 0) return;
  const { x, y } = world(e);
  // A brass peg under the wire clamps the wire above it, or frees it.
  const k = pegAt(state, x, y);
  if (k >= 0) {
    if (fret(state, k)) {
      audio.unlock();
      audio.noise(.03, .12, 2600);
      audio.tone(pitchOf(state, state.frets[k].i - 1).freq * 2, .08, .03, 'square');
      trail = [];
    }
    return;
  }
  // A thumb that lands just past the end of a winding still takes it there (Rattlebox's drawn finger points at the
  // very end of its winding, where a press one pixel out used to do nothing and say nothing).
  let gx = x;
  if (!state.zones.some(([a, b]) => x >= a && x <= b)) gx = state.zones.flat().find(end => Math.abs(x - end) <= EDGE) ?? x;
  if (!grab(state, gx, y)) return;
  // The line under the count stays until the release: clearing it here made the footer shorter and the board taller
  // on a small phone, and the resize cancelled the grip just taken (review 2026-12-22, finding 1).
  pullStep = 0; buzz(6);
  pointer = e.pointerId; board.setPointerCapture(pointer); audio.unlock();
});
board.addEventListener('pointermove', e => {
  if (e.pointerId !== pointer) return;
  pull(state, world(e).y);
  // The wire creaks under the finger: one small tick for every 20 units of pull.
  const step = Math.floor((state.grip?.depth || 0) / 20);
  if (step > pullStep) buzz(4);
  pullStep = step;
  const full = atStop();
  if (full && !wasFull) buzz(14); // the wire reaches its stop
  wasFull = full;
});
// The pluck sounds like the string it is: pitch from the plucked span's length and tension,
// and the mix of harmonics from where along it the finger let go.
function pluckSound(index, depth) {
  const { freq, position } = pitchOf(state, index);
  const amps = partials(position), loud = .025 + depth / MAX_PULL * .1;
  amps.forEach((a, n) => {
    const v = loud * Math.abs(a) * (n ? 1.5 : 1);
    if (v > .002) audio.tone(freq * (n + 1), 1.5 / (1 + n * .55), v, n ? 'sine' : 'triangle');
  });
  audio.noise(.02, .05 + depth / MAX_PULL * .05, 3800);
}
// Pods pop on notes of the same wire: the next harmonic of the open string, or a tuned pod's own one.
function popSound(pod, count) {
  const open = pitchOf(state, (COUNT - 1) >> 1).freq;
  const harmonic = pod?.type === 'tuned' ? pod.mode * 2 : [2, 3, 4, 5, 6, 8][(count - 1) % 6];
  audio.noise(.075, .09, 3100);
  audio.tone(open * harmonic, .45, .06, 'sine');
  audio.tone(open * harmonic * 2, .18, .02, 'sine');
}
board.addEventListener('pointerup', e => {
  if (e.pointerId !== pointer) return;
  pull(state, world(e).y);
  letGo();
});
function letGo() {
  const depth = state.grip.depth;
  const index = state.grip.i;
  const byKey = pointer === KEY, full = atStop();
  pointer = null;
  if (release(state)) {
    showFeedback('');
    pendingMiss = 'miss'; missFull = full; // the line is chosen when it is shown, from what the wave then did
    lastPluck = state.time;
    firstRelease ??= state.time;
    freshMarks();
    pluckSound(index, depth);
    buzz(Math.round(10 + depth / MAX_PULL * 22));
  } else if (byKey) showFeedback('cancelled');
}
for (const event of ['lostpointercapture', 'pointercancel']) {
  board.addEventListener(event, e => { if (e.pointerId === pointer) abandonGrip(); });
}
const marks = $('marks');
for (let i = 0; i < TOTAL; i++) marks.append(document.createElement('i'));
apply();
start(query.has('daily') ? 1 : book.done ? TOTAL : book.reached, query.has('daily') ? 'daily' : 'plates');
// The gesture must be shown on the playable length of wire. On the result,
// the kit's tap hint can point directly to the next-plate button.
const nextHint = hint($('next'), {
  kind: 'tap', key: 'night-podwire:next-hint', when: () => screen === 'won' && mode === 'plates' && state.level === 1,
  played: save.next > 1, delay: 5500, label: t('hintNext'),
  bottom: () => innerHeight - $('next').getBoundingClientRect().top - $('next').offsetHeight / 2,
});
const hintBox = $('won').querySelector('.kit-hint');
function inWorldCue() {
  return query.get('hint') !== '0' && screen === 'play' && !state.won && !state.grip &&
    (state.plucks === 0 || (!knownOpened && state.time - lastPluck > 2.8));
}
// The seal and its notes, once per result, when the par is known (today's par can arrive after the win).
function award() {
  const par = parOf();
  if (stamp || practice || winTime === null || par == null || state.plucks > par) return;
  const mine = stamp = { at: screen === 'won' ? performance.now() : null, under: state.plucks < par };
  const open = pitchOf(state, (COUNT - 1) >> 1).freq;
  // The notes belong to this result: a new plate (stamp replaced or cleared) silences the ones not yet played.
  (mine.under ? [4, 5, 6, 8] : [4, 5, 6]).forEach((h, k) => setTimeout(() => { if (stamp === mine && screen !== 'paused') audio.tone(open * h, .5, .045, 'sine'); }, 520 + k * 110));
}
function won() {
  abandonGrip();
  winTime = state.time;
  rec.event('plate-complete', { plate: state.level, plucks: state.plucks, mode });
  recEnd('won');
  if (mode === 'plates') {
    book.reached = Math.max(book.reached, Math.min(TOTAL, state.level + 1));
    book.done ||= state.level === TOTAL;
    if (!(book.best[state.level] <= state.plucks)) book.best[state.level] = state.plucks;
    save.next = Math.max(save.next, Math.min(SIX, state.level + 1));
    save.complete ||= state.level >= SIX;
  } else if (!(days.days[today] ??= readDays()?.days?.[today])) { // another tab may have finished today first
    days.days[today] = { plucks: state.plucks, par: dayPar };
  } else {
    store();
    practice = true;
    if (!$('status').textContent) $('status').textContent = t('practice'); // a replay of today's plate is practice
    return;
  }
  store();
  // A seal pressed on the plate and three notes of the wire, for a result at or under par.
  award();
}
function frame(now) {
  const began = performance.now();
  if (screen !== 'paused' && screen !== 'shelf') {
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    if (freeze > 0) freeze -= dt;
    else { carry += slow > 0 ? dt * .3 : dt; slow -= dt; }
    while (carry >= TICK) { tick(state); sample(); carry -= TICK; }
    shake = Math.max(0, shake - dt * 6);
    for (const b of bursts) b.age += dt;
    bursts = bursts.filter(b => b.age < .5);
    const opened = state.pods.filter(pod => pod.open);
    if (opened.length > knownOpened) {
      knownOpened = opened.length;
      if (!state.grip) showFeedback('');
      else pendingMiss = '';
      // The pods that opened since the last frame, not the last in plate order (review 2026-12-07 F14).
      const fresh = opened.filter(pod => !burstSeen.has(pod)), final = opened.length === state.pods.length;
      for (const pod of fresh) burstSeen.add(pod);
      const pod = fresh.at(-1) ?? opened.at(-1);
      popSound(pod, knownOpened);
      if (!reduced.matches) {
        if (set.get('impact') === 'full') { freeze = final ? .11 : .06; slow = final ? .5 : 0; shake = final ? 1 : .6; }
        burstAt = fresh.map(p => Math.round(podX(state, p)));
        for (const p of fresh) bursts.push({ x: podX(state, p), y: 250 - (p.type === 'tuned' ? 66 : p.height) - 26, age: 0, big: final }); // the husk's middle (art.js hang + half a pod)
      }
      buzz(final ? [30, 40, 70] : 24);
      updateFooter();
    } else if (pendingMiss && !state.grip && state.time - lastPluck >= (state.rich ? 2.8 : 1)) {
      // One crossing on I–VI takes 0.78 s. Give slower reflections until the hand returns.
      showFeedback(missCause());
      audio.tone(150, .14, .05, 'triangle'); audio.noise(.03, .04, 900); // a dull knock: nothing opened
    }
    if (!running && winTime === null && state.plucks > 0 && screen === 'play') {
      running = true;
      rec.start({ ...mus.snapshot(), ...set.snapshot(), look, plate: state.level, pods: state.pods.length, mode, v: 'a' });
    }
    if (state.won && winTime === null) won();
    if (state.won && screen === 'play' && state.time - winTime >= .65) {
      show('won'); updateFooter();
      if (hintBox) {
        const rect = $('next').getBoundingClientRect();
        hintBox.style.left = (rect.left + rect.width / 2) + 'px';
      }
    }
  }
  last = now;
  // The wake behind a travelling wave: a few earlier shapes of the wire.
  if (state.ringing && ++frameCount % 3 === 0) {
    trail.push(state.u.slice());
    if (trail.length > 4) trail.shift();
  } else if (!state.ringing) trail.length = 0;
  const resolution = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(board.clientWidth * resolution));
  const h = Math.max(1, Math.round(board.clientHeight * resolution));
  if (board.width !== w || board.height !== h) { board.width = w; board.height = h; }
  const jolt = shake * shake * 3 * w / 360;
  ctx.setTransform(w / 360, 0, 0, h / 380, jolt * Math.sin(now * .09), jolt * Math.cos(now * .113));
  draw(ctx, state, { look, cue: inWorldCue() && !cueBad, reduced: reduced.matches, wire: heldShape(state), trail,
    marks: state.plucks && !state.won ? reach : null, exposure: set.get('exposure') === 'on' && state.plucks ? envelope : null });
  if (stamp && screen === 'won') { stamp.at ??= now; seal(now); }
  if (state.grip) {
    // The stop: how far this wire can be pulled. A faint bar under the finger that turns solid when the pull is full.
    const i = state.grip.i, x = nodeX(i), full = atStop();
    const y = 250 + (state.live ? state.u[i] : 0) + (state.maxPull ?? MAX_PULL) + 8;
    ctx.save(); ctx.globalAlpha = full ? 1 : .4; ctx.strokeStyle = burstInk; ctx.lineWidth = full ? 2.8 : 1.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x + 10, y); ctx.stroke();
    if (full) { ctx.beginPath(); ctx.moveTo(x - 10, y - 4); ctx.lineTo(x - 10, y); ctx.moveTo(x + 10, y - 4); ctx.lineTo(x + 10, y); ctx.stroke(); }
    ctx.restore();
  } else wasFull = false;
  if (screen === 'play' && keyFocus(board) && keyX !== null) ring(ctx, keyX, BASE + at(state, keyX), pointer === KEY ? 7 : 11);
  for (const b of bursts) {
    const k = b.age / .5, r = (b.big ? 12 : 8) + k * (b.big ? 90 : 55);
    ctx.save(); ctx.globalAlpha = (1 - k) * (1 - k); ctx.strokeStyle = burstInk; ctx.lineWidth = b.big ? 3 : 2;
    ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + .2;
      ctx.beginPath(); ctx.moveTo(b.x + Math.cos(a) * r * .55, b.y + Math.sin(a) * r * .55); ctx.lineTo(b.x + Math.cos(a) * r * .8, b.y + Math.sin(a) * r * .8); ctx.stroke();
    }
    ctx.restore();
  }
  // (the seal is drawn by seal() above)
  // Today's par is worked out by the look-ahead player a little at a time, inside what is left of the frame.
  if (parJob) {
    let r;
    while (performance.now() - began < 4 && !(r = parJob.next()).done);
    if (r?.done) {
      parJob = null;
      dayPar = r.value;
      if (days.days[today] && days.days[today].par == null) { days.days[today].par = dayPar; store(); }
      award(); // a win that came before the par was known
      if (screen === 'play' || screen === 'won') updateFooter(); // behind the book or the pause card, the footer is redrawn on the way back
    }
  }
  requestAnimationFrame(frame);
}
// The seal: a pressed ring with one diamond for par and two for under par. It lands with a small overshoot.
// The seal's clock starts on the first frame the result is on screen (it used to start at the win, 0.65 s of wire
// time and a freeze earlier, so the landing was over before it was drawn).
function sealK(now) {
  if (stamp.at === null) return null;
  return reduced.matches ? 1 : Math.max(.02, Math.min(1, (now - stamp.at) / 1000 / .28));
}
function seal(now) {
  const k = sealK(now);
  if (k === null) return;
  const size = 1 + (1 - k) * 1.4;
  ctx.save();
  ctx.translate(52, 50); ctx.rotate(-.21); ctx.scale(size, size);
  ctx.globalAlpha = .25 + .65 * k; ctx.strokeStyle = burstInk; ctx.fillStyle = burstInk;
  ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = .9; ctx.beginPath(); ctx.arc(0, 0, 19.5, 0, Math.PI * 2); ctx.stroke();
  for (const x of stamp.under ? [-7.5, 7.5] : [0]) {
    ctx.beginPath(); ctx.moveTo(x, -9); ctx.lineTo(x + 6.5, 0); ctx.lineTo(x, 9); ctx.lineTo(x - 6.5, 0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
const redrawOptions = set.panel($('options'), {
  label: id => t('opt_' + id), name: (id, v) => t('opt_' + id + '_' + v),
  what: id => id === 'exposure' ? t('opt_exposure_what') : null,
});
// The print in use can differ from the saved one for a visit (?look=blueprint). The panel shows the one in use, and a
// tap on either print takes effect even when it equals the saved one (review 2026-12-22, finding 3).
function markLook() {
  for (const b of $('options').querySelectorAll('[data-setting="look"] button')) {
    const on = b.dataset.value === look;
    b.className = on ? 'on' : ''; b.setAttribute('aria-pressed', on);
  }
}
$('options').addEventListener('click', e => {
  const b = e.target.closest?.('[data-setting="look"] button');
  if (b) { look = b.dataset.value; applyLook(); }
  markLook();
});
const drawOptions = () => { redrawOptions(); markLook(); };
markLook();
requestAnimationFrame(frame);
window.podwireView = () => ({
  level: state.level, screen, mode, grip: state.grip?.i ?? null, opened: knownOpened, total: state.pods.length,
  plucks: state.plucks, time: state.time, cue: inWorldCue(), sound: save.sound, wire: state.u.slice(),
  pods: state.pods.map(({ x, height, open, type }) => ({ x, height, open, type })), zones: state.zones.map(z => [...z]),
  frets: (state.frets || []).map(f => ({ x: nodeX(f.i), on: f.on })), par: parOf(), today, lang: lang(), burstAt: [...burstAt],
  reach: reach.map(m => m ? Math.round(m.reach * 10) / 10 : null), cueBad, stop: state.grip ? atStop() : null, depth: state.grip?.depth ?? null, look,
  options: { ...set.snapshot(), look }, par: parOf() ?? null, sealK: stamp ? sealK(performance.now()) : null, seal: stamp ? (stamp.under ? 'under' : 'par') : null,
});

// The notice is under the plate from the first moment (this page has no start card); the switch is on the pause card.
rec.notice(document.querySelector('footer'));
rec.toggle(document.querySelector('#paused .sheet'));
