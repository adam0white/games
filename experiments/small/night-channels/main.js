import { create, dig, tick, GARDENS } from './sim.js';
import { render, geometry } from './render.js';
import { stroke, crossed } from './stroke.js';
import { mark, back as goBack } from './undo.js';
import { par as findPar, fewest as findFewest, wetNetwork, PARS, FEWEST, cutsNeeded, thirstWatch } from './plan.js';
import { t, lang, apply, setLang } from './words.js';
import { readJson, writeJson } from '../../kit/save.js';
import { sharedDay } from '../../kit/daily.js';
import { withSrc } from '../../kit/friend.js';
import { sound, musicSwitch } from '../../kit/audio.js';
import { isPauseKey, onLeave, onControl } from '../../kit/pause.js';
import { keyBoard, keyFocus, arrow, ring, keyAssist } from '../../kit/keys.js';
import { playZoom } from '../../kit/zoom.js';
import { screens } from '../../kit/screens.js';
import { hint } from '../../kit/hint.js';
import { lab } from '../../kit/lab.js';
import { home } from '../../kit/home.js';
import { langLabel } from '../../kit/lang.js';
import { settings } from '../../kit/settings.js';

playZoom({ surface: '#garden' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const get = id => document.getElementById(id);
const canvas = get('garden');
const terrain = get('terrain');
const key = 'night-channels:save';
// Per-garden fewest cuts, added with gardens 11-30. The old save key keeps its format.
const bestKey = 'night-channels:gardens';
const query = new URLSearchParams(location.search);
// The palette and the water's pace are settings (kit/settings.js, made below once the recorder exists).
let look = 'moon';
// Wild gardens, open once garden 30 has flowered: an endless row of generated gardens. Fewest cuts per wild garden.
const wildKey = 'night-channels:wild';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const number = n => String(n).padStart(2,'0');
// The daily's day: the phone's date until kit/daily.js SHARED_DAY_FROM, the UTC date from then on (one day for every daily).
const today = () => sharedDay();
// `completed` meant "garden 10 flowered" before gardens 11-30 existed, so it opens garden 11.
function load() {
  const raw = readJson(key, null);
  const completed = raw?.completed === true;
  let unlocked = Number.isInteger(raw?.unlocked) ? Math.max(1, Math.min(GARDENS, raw.unlocked)) : 1;
  // A garden with a saved best was won, so the one after it is open even if the unlock write failed (review F9).
  for (const n of Object.keys(readBests()).map(Number)) if (Number.isInteger(n) && n >= 1 && n <= GARDENS) unlocked = Math.max(unlocked, Math.min(GARDENS, n + 1));
  return { unlocked: completed ? Math.max(unlocked, 11) : unlocked, completed, sound: raw?.sound !== false };
}
let saved = load();
const dailyBests = new Map();
let gardenBests = readBests();
let saveFailed = false;
function readBests(from = bestKey) {
  const raw = readJson(from, {});
  const out = {};
  for (const [k, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) if (Number.isInteger(v) && v >= 0) out[k] = v;
  return out;
}
// Two tabs each hold their own copy: merging keeps the fewer cuts per garden from both, so neither erases the other.
function lowest(...all) {
  const out = {};
  for (const bests of all) for (const [k, v] of Object.entries(bests)) out[k] = Math.min(v, out[k] ?? Infinity);
  return out;
}
function bestOn(date) {
  if (!date) return null;
  const disk = readJson(key + ':best:' + date);
  const local = dailyBests.get(date) ?? Infinity;
  const cuts = Math.min(local, Number.isInteger(disk) && disk >= 0 ? disk : Infinity);
  return Number.isFinite(cuts) ? cuts : null;
}
function reportSave(ok) {
  saveFailed = !ok;
  get('saveStatus').textContent = ok ? '' : t('saveFailed');
}
function store(soundChanged = false) {
  const disk = load();
  saved.unlocked = Math.max(saved.unlocked, disk.unlocked);
  saved.completed ||= disk.completed;
  if (!soundChanged && !saveFailed) saved.sound = disk.sound;
  const ok = writeJson(key, saved);
  reportSave(ok);
  return ok;
}
// A slow river bed under the gardens (beads lab-13r); the device-wide Music switch silences it, Sound silences all.
const audio = sound({ on:() => saved.sound, music: { preset: 'river', bpm: 66, key: -1, volume: 0.9 } });
let mus = null;
// Par for each garden and date is worked out once: the fewest cuts of a planned route the rules confirm flowers.
// A daily's par is found once per date, in a worker so the tap that opens the daily does not stall.
// Until it answers the par reads "–". Without workers it is found here.
const pars = new Map();
let planner = null;
try {
  planner = new Worker(new URL('./par-worker.js', import.meta.url), { type: 'module' });
  planner.onmessage = ({ data }) => { pars.set(data.id, { cuts: data.cuts, fewest: data.fewest ?? null }); update(); };
  planner.onerror = () => { planner = null; for (const [id, v] of pars) if (v === undefined) pars.delete(id); update(); };
} catch { planner = null; }
function planned(n, date) {
  const id = 'd' + n + ':' + date;
  if (!pars.has(id)) {
    if (planner) { pars.set(id, undefined); planner.postMessage({ id, level: n, date }); }
    else pars.set(id, { cuts: findPar({ create, dig, tick }, n, date)?.cuts ?? null, fewest: findFewest({ create, dig, tick }, n, date)?.cuts ?? null });
  }
  return pars.get(id) ?? null;
}
const parOf = (n, date) => date ? planned(n, date)?.cuts ?? null : PARS[n - 1] ?? null;
// The fewest cuts any route can use (plan.js fewest): null while unknown or when the rules do not confirm it.
const fewOf = (n, date) => date ? planned(n, date)?.fewest ?? null : FEWEST[n - 1] ?? null;
// late: the daily on screen is a past day opened from a shared link. It is a visit: it saves no best and is no daily result.
let late = false;
let level = saved.unlocked, day = null, wild = 0, state = create(level), screen = 'play';
// What the generator is seeded with: a date for the daily, 'wild/N' for a wild garden, nothing for the thirty.
const seedOf = () => day ?? (wild ? 'wild/' + wild : null);
let wildBests = readBests(wildKey);
const wildOpen = () => gardenBests[GARDENS] !== undefined;
const wildNext = () => 1 + Math.max(0, ...Object.keys(wildBests).map(Number).filter(Number.isInteger));
const bestNow = () => late ? null : day ? bestOn(day) : wild ? wildBests[wild] ?? null : gardenBests[level] ?? null;
let pointer = null, previous = null, lastSound = -Infinity, line = null;
let elapsed = 0, carry = 0, lastFrame = null, blooms = 0, clock = 0;
let touched = false, connected = false, lastCutTick = 0, lastCutAt = -Infinity, hurry = false;
let wet = new Set(), bloomed = new Set(), reached = new Set(), effects = [], shared = '', status = '', wonAt = null;
let wonPainted = false, paints = 0;
// The garden before each stroke that dug something, for Undo; begun is the mark of the stroke now being drawn.
let past = [], begun = null, undos = 0;
// A short buzz where the phone has one (Android); silent elsewhere.
const buzz = pattern => { try { if (!reduced.matches) navigator.vibrate?.(pattern); } catch {} };
const cards = { paused:'resume', selection:'return', options:'optionsBack' };
const show = screens(Object.keys(cards), name => {
  screen = name;
  // hidden follows the cards, so the kit sees no open dialog and hands focus to the board after a key press (review F16).
  for (const id of Object.keys(cards)) get(id).hidden = name !== id;
  const modal = name in cards;
  document.querySelector('main').inert = modal;
  get('pause').hidden = name === 'won';
  if (modal) get(cards[name]).focus({preventScroll:true});
});

// Sound and motion for every player action. Motion is drawn on the canvas (render.js) or by CSS on buttons.
let lastRefuse = -Infinity;
const feel = {
  cut(i, y) {
    effects.push({ kind:'cut', i, at:clock });
    const now = performance.now();
    if (now - lastSound > 65) { audio.noise(.065,.085,760 + y * 45); lastSound = now; buzz(6); }
    pulse('cuts');
  },
  refuse(i, why) {
    effects.push({ kind:'refuse', i, at:clock });
    const now = performance.now();
    if (now - lastRefuse > 140) { audio.tone(why === 'spent' ? 196 : 130, .11, .05, 'triangle', -40); lastRefuse = now; }
    if (why === 'spent') pulse('cuts', 'shake');
    if (now - lastRefuse < 1) buzz([12, 40, 12]);
  },
  wet(i) { effects.push({ kind:'wet', i, at:clock }); audio.tone(988,.14,.03,'sine',180); buzz(10); },
  bloom(i) { effects.push({ kind:'bloom', i, at:clock }); audio.tone(523,.5,.050,'sine'); audio.tone(784,.62,.034,'sine'); pulse('bloom'); buzz([18, 50, 18]); },
  // The head of the water entering a new stretch of channel: a ripple there and one soft note, each a step up a
  // ten-note scale, so a long channel filling plays a longer run. At most one note every 70 ms.
  reach(i) {
    effects.push({ kind:'reach', i, at:clock });
    const now = performance.now();
    if (now - lastReach < 70) return;
    lastReach = now;
    audio.tone(SCALE[reachStep++ % SCALE.length], .26, .016, 'sine', 12);
  },
  // fewest: this win used the fewest cuts there are. finale: the last of the thirty gardens has flowered.
  win({ fewest = false, finale = false } = {}) {
    effects.push({ kind:'win', i:state.source, at:clock });
    if (finale) effects.push({ kind:'finale', i:state.source, at:clock, life:7 });
    wonAt = clock;
    buzz(finale ? [25, 60, 25, 60, 25, 60, 80] : [25, 60, 25, 60, 45]);
    const notes = finale ? [523, 659, 784, 1046, 784, 1046, 1318, 1568] : fewest ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
    notes.forEach((f, k) => setTimeout(() => audio.tone(f, .7, .04, 'sine'), 110 * k));
    if (fewest || finale) setTimeout(() => audio.tone(2093, .9, .018, 'sine'), 110 * notes.length);
    pulse('result');
  },
  button() { audio.tone(660,.05,.025,'sine',120); },
};
const SCALE = [392, 440, 523, 587, 659, 784, 880, 1046, 1175, 1318];
let lastReach = -Infinity, reachStep = 0;
function pulse(id, kind = 'pop') {
  const el = get(id);
  if (!el || reduced.matches) return;
  el.classList.remove('pop', 'shake');
  void el.offsetWidth;
  el.classList.add(kind);
}

// Once all cuts are spent, a bed behind an intact bank cannot receive water.
// A connected bed can still take time to soak, especially downstream of sand.
function isolatedBed() {
  const open = wetNetwork(state);
  return state.beds.some(i => !open.has(i));
}
const parNow = () => parOf(level, seedOf());
const fewNow = () => fewOf(level, seedOf());
function folio() {
  return day ? t('folioDaily', { date: day }) : wild ? t('folioWild', { n: wild }) : t('folio', { n: number(level), total: GARDENS });
}
let settled = 0;
function update() {
  get('folio').textContent = folio();
  get('gardenName').textContent = day ? t('dailyName') : wild ? t('wildName') : t('t' + level);
  get('cuts').textContent = state.remaining;
  get('bloom').textContent = blooms + ' / ' + state.beds.length;
  get('sound').textContent = saved.sound ? t('soundOn') : t('soundOff');
  get('sound').setAttribute('aria-pressed', String(saved.sound));
  get('next').hidden = !state.won;
  get('openList').hidden = state.won;
  get('nextText').textContent = wild ? t('nextWild', { n: wild + 1 }) : !day && level < GARDENS ? t('nextNamed', { name: t('t' + (level + 1)) }) : t('gardens');
  // While a garden is under way its bar holds Undo, and today's garden waits in the list. Undo stays, greyed, when
  // nothing is left to undo and for a second after the last flower, so a tap meant for it never lands on Daily
  // garden or Share. Today's garden has no Daily button to replace, so Undo is there, greyed, from the start.
  const settling = state.won && performance.now() < settled;
  get('undo').hidden = !(running || settling || (day === today() && !state.won));
  get('undo').disabled = !past.length || state.won;
  get('daily').hidden = !get('undo').hidden || day === today(); // a linked earlier day keeps the way to today's garden
  get('share').hidden = !(day && state.won) || late || settling;
  get('shareText').textContent = shared || t('share');
  const result = get('result');
  const spent = state.budget - state.remaining, p = parNow(), f = fewNow(), b = bestNow();
  result.classList.toggle('won', state.won);
  if (state.won && late) result.textContent = t('lateWon', { n: spent });
  else if (state.won) result.textContent = f !== null && spent <= f ? t('wonFewest', { n: spent })
    : p === null ? t('wonPar', { n: spent, par: '–' })
    : spent < p ? t('underPar', { n: spent, d: p - spent }) : t('wonPar', { n: spent, par: p });
  else if (state.remaining === 0 ? isolatedBed() : touched && cutsNeeded(state) > state.remaining) result.textContent = t('isolated');
  else if (said && performance.now() < saidUntil) result.textContent = saidText ?? t(said);
  else if (thirsty()) result.textContent = t('thirsty');
  else if (state.remaining === 0 && !hurry) result.textContent = t('waitOrReplant');
  else if (hurry) result.textContent = t('running');
  else if (!touched && late) result.textContent = t('lateOpen', { date: day });
  // Before the first cut: the target. Par at first; once par is made, the fewest cuts there are, if that is fewer.
  else if (!touched && b !== null && f !== null && b <= f) result.textContent = t('bestDone', { n: b });
  else if (!touched && b !== null && f !== null && p !== null && b <= p) result.textContent = t('bestFewest', { n: b, f });
  else if (!touched && b !== null && (day || wild || b > (p ?? Infinity))) result.textContent = t('bestCuts', { n: b, par: p ?? '–' });
  else if (!touched && p !== null) result.textContent = t('parOnly', { par: p });
  else result.textContent = '';
  // A garden that cannot flower any more points at Replant.
  const over = !state.won && [t('isolated'), t('thirsty')].includes(result.textContent);
  get('retry').classList.toggle('call', over); get('undo').classList.toggle('call', over && past.length > 0);
}
// A short word after a refused cut, for 1.6 seconds.
let said = null, saidText = null, saidUntil = 0;
function say(word, text = null) {
  if (said === word && saidText === text && performance.now() < saidUntil) return;
  said = word; saidText = text; saidUntil = performance.now() + 1600;
  update();
  setTimeout(() => { if (performance.now() >= saidUntil) update(); }, 1650);
}
// Every bed is joined to a spring and 25 seconds of game time passed after the last cut, yet a bed never started.
// Once water has stopped spreading (plan.js thirstWatch), not while it still runs down a long channel.
const thirst = thirstWatch();
function thirsty() {
  return thirst.check(state, connected, lastCutTick);
}
function words() {
  apply(); keyTip.update(); drawOptions();
  langLabel(get('lang'), lang());
  document.title = t('title');
  get('title').innerHTML = t('titleHtml');
  update(); mus?.draw();
}
function lift() {
  const id = pointer;
  pointer = null;
  previous = null;
  line = null; if (keyPen) { keyPen = false; keyTip.update(); }
  if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}
// Play recording for the game lab: one run is one garden, from the first cut to bloom, replant or leaving it.
const rec = home(lab('night-channels', { lang, notice: 'b' }), { back: ['#paused .card', '#selection .card'], lang });
mus = musicSwitch({ rec, buttons: ['music'], words: on => t(on ? 'musicOn' : 'musicOff') });
// Player settings, each with today's behaviour as its default (owner, 2026-11-27; beads lab-864i F17, lab-cw1):
// look, the palette, which only ?look=clay reached before; pace, whether the water hurries once every bed is joined;
// allowance, whether the thirty gardens give spare cuts (as always) or exactly par.
const set = settings('night-channels', {
  look: { values: ['moon', 'clay'], def: 'moon' },
  pace: { values: ['fast', 'steady'], def: 'fast' },
  // A harder way through the thirty: no spare cuts, the budget is par. The daily and the wild gardens keep theirs.
  // Named allowance, not cuts: a run's summary already has a number called cuts.
  allowance: { values: ['spare', 'par'], def: 'spare' },
}, { rec });
// ?look=clay still opens the terracotta palette, for this page view only: the address never writes the saved setting
// (review 2026-12-22: ?look=moon overwrote a chosen Terracotta). A press on the panel takes over from the address.
look = ['moon', 'clay'].includes(query.get('look')) ? query.get('look') : set.get('look');
document.documentElement.dataset.look = look;
const drawOptions = set.panel(get('panel'), {
  label: id => t('set_' + id), name: (id, v) => t('set_' + id + '_' + v), what: (id, v) => id === 'look' ? null : t('what_' + id + '_' + v),
  onChange: (id, v) => {
    if (id === 'look') wear(v);
    // A garden not yet cut takes the new budget at once; one under way keeps the budget it started with.
    if (id === 'allowance' && !touched && !running && !state.won) { tighten(); update(); }
  },
});
// A press on the saved palette changes no setting, so the kit calls nobody: end the address's palette here.
get('panel').addEventListener('click', e => {
  const v = e.target.closest?.('[data-setting=look] [data-value]')?.dataset.value;
  if (v && v !== look) wear(v);
});
function wear(v) { look = v; document.documentElement.dataset.look = v; wonPainted = false; paint(); }
let running = false;
// Which garden a record is about. A wild garden is never garden 10 (it only borrows the generator): garden is null and
// wild is its number. A daily names its day; a past day opened from a link is marked late, so it is not a daily finish.
const which = () => ({ garden: wild ? null : level, daily: Boolean(day), ...(wild ? { wild } : {}), ...(day ? { day } : {}), ...(late ? { late: true } : {}) });
tighten(); // the garden the page opened on

function recEnd(outcome) {
  if (!running) return;
  running = false;
  rec.end(outcome, { ...which(), cuts: state.budget - state.remaining, budget: state.budget, par: parNow(), bloomed: blooms, beds: state.beds.length, undos, secs: Math.round(elapsed * 10) / 10 });
}
// Under the "par" cuts setting a garden of the thirty starts with exactly par cuts.
function tighten() {
  if (seedOf()) return;
  const full = create(level).budget;
  state.budget = state.remaining = set.get('allowance') === 'par' ? Math.min(full, PARS[level - 1] ?? full) : full;
}
function start(n, date = null, w = 0) {
  recEnd(state.won ? 'won' : state.remaining === 0 ? 'lost' : 'quit');
  lift();
  // A daily opened as today's stays a result when replanted after midnight, as before.
  late = Boolean(date) && date !== today() && !(date === day && !late);
  level = n; day = date; wild = date ? 0 : w; state = create(n, seedOf()); tighten(); touched = false; blooms = 0;
  wonPainted = false; reachStep = 0; past = []; begun = null; undos = 0;
  reached = new Set(state.cells.flatMap((c, i) => c.water > .02 ? [i] : []));
  elapsed = carry = 0; lastFrame = null; connected = false; lastCutTick = 0; lastCutAt = -Infinity; hurry = false;
  wet = new Set(); bloomed = new Set(); effects = []; shared = ''; wonAt = null; thirst.reset();
  connected = state.beds.every(i => wetNetwork(state).has(i));
  show('play'); audio.release(); audio.unlock();
  if (!reduced.matches) { canvas.classList.remove('fresh'); void canvas.offsetWidth; canvas.classList.add('fresh'); }
  update();
  paint();
}
// Takes back the last stroke that dug something: soil, water and flowers are as they were when it began (undo.js).
function undo() {
  if (screen !== 'play' || !past.length) return;
  lift();
  const m = past.pop();
  goBack(state, m.garden);
  ({ touched, blooms, connected, lastCutTick } = m);
  wet = new Set(m.wet); bloomed = new Set(m.bloomed); reached = new Set(m.reached);
  effects = []; hurry = false; lastCutAt = performance.now(); said = null; thirst.reset(); undos++;
  audio.tone(330,.12,.04,'triangle',60);
  pulse('cuts');
  say('undone', t('undone', { n: state.remaining })); // the result line is a live region
}
// A stroke begins: a finger on the soil or the spade put down. The mark is taken again before each cell until one is
// dug, so a spade that waited a minute above the soil takes back its cuts and not that minute.
function begin() { line = stroke(state, dig); lastCell = -1; begun = snapshot(); }
function snapshot() {
  return { garden: mark(state), touched, blooms, connected, lastCutTick, wet: [...wet], bloomed: [...bloomed], reached: [...reached] };
}
function win() {
  lift();
  const spent = state.budget - state.remaining;
  if (late) {
    // Nothing is kept: a best written days later would change a past day's result.
  } else if (day) {
    const cuts = Math.min(spent, bestOn(day) ?? Infinity);
    dailyBests.set(day, cuts);
    reportSave(writeJson(key + ':best:' + day, cuts));
  } else if (wild) {
    wildBests = lowest(readBests(wildKey), wildBests);
    wildBests[wild] = Math.min(spent, wildBests[wild] ?? Infinity);
    reportSave(writeJson(wildKey, wildBests));
  } else {
    saved.unlocked = Math.max(saved.unlocked, Math.min(GARDENS, level + 1));
    if (level === 10) saved.completed = true;
    const unlockSaved = store();
    gardenBests = lowest(readBests(), gardenBests);
    gardenBests[level] = Math.min(spent, gardenBests[level] ?? Infinity);
    reportSave(writeJson(bestKey, gardenBests) && unlockSaved);
  }
  rec.event('garden-complete', { ...which(), cuts: spent, budget: state.budget, par: parNow(), fewest: fewNow() });
  if (day && !late) rec.event('daily-finished', { cuts: spent, par: parNow(), day });
  recEnd('won');
  settled = performance.now() + 1000; setTimeout(update, 1050);
  feel.win({ fewest: fewNow() !== null && spent <= fewNow(), finale: !day && !wild && level === GARDENS });
  show('won');
  update();
}
function pause() {
  if (screen !== 'play') return;
  lift(); audio.hold(); show('paused'); update();
}
function back() {
  if (screen === 'options') { show('paused'); return; }
  if (screen !== 'selection' && screen !== 'paused') return;
  lastFrame = null;
  show(state.won ? 'won' : 'play'); audio.release(); audio.unlock(); update();
  (state.won ? get('next') : canvas).focus({preventScroll:true}); // the keys dig on the garden (2026-12-15: Enter here paused again)
}
// Looking at the list leaves the run open: Back returns to it, and start() ends it when another garden opens (review F4).
function choose() {
  lift(); audio.hold();
  gardenBests = lowest(readBests(), gardenBests);
  wildBests = lowest(readBests(wildKey), wildBests);
  const list = get('levels'), tally = { done: 0, par: 0, few: 0 };
  list.replaceChildren();
  for (let i=1; i<=GARDENS; i++) {
    const button = document.createElement('button');
    button.textContent = number(i); button.disabled = i > saved.unlocked;
    const finished = i < saved.unlocked || (saved.completed && i <= 10) || gardenBests[i] !== undefined;
    const atPar = gardenBests[i] !== undefined && parOf(i) !== null && gardenBests[i] <= parOf(i);
    const atFewest = gardenBests[i] !== undefined && gardenBests[i] <= FEWEST[i - 1];
    button.classList.toggle('completed', finished);
    button.classList.toggle('par', atPar);
    button.classList.toggle('fewest', atFewest);
    button.setAttribute('aria-label', t('gardenLabel', { n: i, name: t('t' + i) }) + (finished ? t('gardenDone') : '') + (atFewest ? t('gardenFewest') : atPar ? t('gardenPar') : ''));
    button.setAttribute('aria-current', String(!day && !wild && i === level));
    tally.done += finished; tally.par += atPar; tally.few += atFewest;
    button.onclick = () => { feel.button(); start(i); };
    list.append(button);
  }
  const record = bestOn(today());
  get('dailyBest').textContent = record !== null ? t('bestToday', { n: record }) : t('bestDevice');
  // What the thirty add up to, and what finishing them opens: the wild gardens.
  get('tally').textContent = (tally.done === GARDENS ? t('allBloom') + ' ' : '') + t('tally', { ...tally, total: GARDENS });
  get('pickWild').hidden = !wildOpen();
  get('pickWildText').textContent = t('wildNext', { n: wildNext() });
  show('selection');
  list.querySelector('[aria-current=true]')?.scrollIntoView?.({ block:'nearest' });
}
// The daily result as one line of text: no picture, so the route stays the reader's own puzzle.
function shareText() {
  const spent = state.budget - state.remaining, p = parNow(), f = fewNow();
  const flowers = '✿'.repeat(state.beds.length);
  const body = p !== null && spent < p ? t('shareUnder', { blooms: flowers, n: spent, d: p - spent })
    : t('shareCuts', { blooms: flowers, n: spent, par: p ?? '–' });
  // The link names the day, so whoever opens it gets that day's garden and not the first garden (bead lab-864i F12).
  return t('shareLine', { date: day }) + '\n' + body + (f !== null && spent <= f ? ' ✦' : '') + '\n' + withSrc(location.origin + location.pathname + '?daily=' + day);
}
async function share() {
  const text = shareText();
  window.lastShare = text;
  try {
    if (navigator.share) {
      await navigator.share({ text });
      rec.event('daily-shared', { cuts: state.budget - state.remaining });
      return;
    }
  } catch (e) { if (e?.name === 'AbortError') return; }
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch { /* The line is still in window.lastShare for the check. */ }
  shared = t(copied ? 'copied' : 'copyFailed');
  update();
  if (copied) rec.event('daily-shared', { cuts: state.budget - state.remaining, copied: true });
}
const tap = fn => () => { feel.button(); fn(); };
get('daily').onclick = get('pickDaily').onclick = tap(() => start(10,today()));
get('pause').onclick = tap(pause);
get('retry').onclick = tap(() => {
  start(level,day,wild);
  canvas.focus({preventScroll:true}); // Replant stays visible, so the kit leaves focus on it.
});
get('undo').onclick = () => { undo(); canvas.focus({preventScroll:true}); };
get('resume').onclick = get('return').onclick = tap(back);
get('gardens').onclick = get('openList').onclick = tap(choose);
get('next').onclick = tap(() => wild ? start(10, null, wild + 1) : !day && level < GARDENS ? start(level+1) : choose());
get('pickWild').onclick = tap(() => start(10, null, wildNext()));
get('openOptions').onclick = tap(() => show('options'));
get('optionsBack').onclick = tap(back);
get('share').onclick = tap(share);
get('sound').onclick = () => {
  saved.sound = !saved.sound;
  store(true); update(); feel.button();
};
get('lang').onclick = () => {
  setLang(lang() === 'tr' ? 'en' : 'tr'); words(); feel.button();
  // An address that names a language names the one on screen, so a reload keeps the switch (review F22).
  try { const u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.set('lang', lang()); history.replaceState(history.state, '', u); } } catch {}
};
onLeave(pause);
addEventListener('keydown', e => {
  if (!isPauseKey(e)) { keyDig(e); return; }
  if (e.repeat) return;
  e.preventDefault();
  if (e.key === 'Escape' && keyPen) { lift(); return; }
  if (screen === 'play') pause();
  else back();
});

// Traverse each crossed cell, including the intervening bank at a diagonal corner.
// This keeps a quick stroke edge-connected even on phones with infrequent pointer events.
function position(event) {
  const rect = canvas.getBoundingClientRect();
  const g = geometry(canvas,state);
  const x = (event.clientX - rect.left - g.x) / g.size;
  const y = (event.clientY - rect.top - g.y) / g.size;
  return {x,y};
}
function inside(p) {
  return p.x >= 0 && p.y >= 0 && p.x < state.cols && p.y < state.rows;
}
// Clip captured motion at the garden edge. A quick swipe can end past the last row.
function clippedStroke(a,b) {
  if (inside(a) && inside(b)) return [a,b];
  const dx = b.x-a.x, dy = b.y-a.y;
  let enter = 0, exit = 1;
  for (const [v,delta,limit] of [[a.x,dx,state.cols],[a.y,dy,state.rows]]) {
    if (!delta) {
      if (v < 0 || v >= limit) return null;
      continue;
    }
    const t0 = -v / delta, t1 = (limit-v) / delta;
    enter = Math.max(enter, Math.min(t0,t1));
    exit = Math.min(exit, Math.max(t0,t1));
  }
  if (enter >= exit) return null;
  const point = t => ({
    x:Math.max(0, Math.min(state.cols-1e-9, a.x+t*dx)),
    y:Math.max(0, Math.min(state.rows-1e-9, a.y+t*dy)),
  });
  return [point(enter),point(exit)];
}
let lastCell = -1;
function cut(x,y) {
  const i = y * state.cols + x;
  if (i === lastCell) return;
  lastCell = i;
  if (begun) begun = snapshot();
  const what = line.enter(i);
  const c = state.cells[i];
  if (what === 'rock' || what === 'spent' || (what === 'broken' && (c.kind === 'soil' || c.kind === 'sand') && !c.dug)) {
    feel.refuse(i, what);
    say(what === 'spent' ? 'noCuts' : 'stoneStops');
    return;
  }
  if (what !== 'cut') return;
  // Sand soaks up about ten times what soil does (sim.js), and nothing said so: the garden's first sand cut does.
  if (c.kind === 'sand' && state.cells.filter(k => k.kind === 'sand' && k.dug).length === 1) say('sandDrinks');
  if (!touched && !running) { running = true; rec.start({ ...mus.snapshot(), ...set.snapshot(), look, ...which(), budget: state.budget, par: parNow() }); }
  if (begun) { past.push(begun); begun = null; }
  if (said === 'undone') said = null; // its count is no longer right
  touched = true; hintControl.done();
  lastCutTick = state.ticks; lastCutAt = performance.now(); hurry = false;
  connected = state.beds.every(b => wetNetwork(state).has(b));
  feel.cut(i, y);
  update();
}
function trace(event) {
  const point = position(event);
  const segment = clippedStroke(previous || point, point);
  previous = point;
  if (!segment) return;
  for (const [x,y] of crossed(...segment)) cut(x,y);
}
canvas.addEventListener('pointerdown', e => {
  if (screen !== 'play' || pointer !== null || e.button !== 0 || !inside(position(e))) return;
  // With ?keys=1 the click that brings focus to the garden only does that: it used to dig a stray cut.
  if (keyAssist() && document.activeElement !== canvas) return;
  e.preventDefault(); pointer = e.pointerId; audio.unlock();
  begin();
  try { canvas.setPointerCapture(pointer); } catch { /* An emulated pointer has no native capture. */ }
  trace(e);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== pointer) return;
  const samples = e.getCoalescedEvents?.() || [];
  for (const sample of samples) trace(sample);
  trace(e);
});
canvas.addEventListener('pointerup', e => {
  if (e.pointerId !== pointer) return;
  trace(e); lift();
});
for (const type of ['pointercancel','lostpointercapture']) {
  canvas.addEventListener(type, e => { if (e.pointerId === pointer) lift(); });
}
// Keys: arrows move a ring over the garden; Space or Enter puts the spade down there, so moving digs as a drag does,
// and again lifts it. Escape, pause or leaving the garden lifts it.
let keyPen = false, keyCell = -1, keyFor = null;
const keyTip = keyBoard(canvas, () => (keyPen ? t('spadeDown') + ' ' : '') + t('keys'));
// The window losing focus also fires blur here, with the garden still the focused element: the spade stays down then (a
// pause, where the page pauses, lifts it). It used to lift with no cue (2026-12-15 playtest).
canvas.addEventListener('blur', () => { if (keyPen && document.activeElement !== canvas) lift(); });
const stuck = () => !state.won && (thirsty() || (state.remaining === 0 ? !hurry || isolatedBed() : touched && cutsNeeded(state) > state.remaining));
function cellWords(i) {
  const c = state.cells[i];
  const what = c.kind === 'rock' ? 'stone' : c.kind === 'spring' ? 'spring' : c.kind === 'bed' ? (c.growth >= 1 ? 'bedOpen' : 'bed')
    : c.dug ? (c.water > .02 ? 'wetChannel' : 'dryChannel') : c.kind;
  return t('cellAt', { row: Math.floor(i / state.cols) + 1, col: i % state.cols + 1, what: t('cell_' + what) });
}
function keyDig(e) {
  if (onControl(e) || e.target !== canvas || screen !== 'play' || pointer !== null || e.altKey) return;
  if (e.key === 'z' || e.key === 'Z' || (e.code === 'KeyZ' && e.key > '\x7f')) { e.preventDefault(); if (!e.repeat && !(e.shiftKey && (e.ctrlKey || e.metaKey))) undo(); return; } // Ctrl and Command too; the last is Z on a Russian or Greek keyboard
  if (e.ctrlKey || e.metaKey) return;
  if (keyFor !== state || !state.cells[keyCell]) { keyFor = state; keyCell = Math.max(0, state.cells.findIndex(c => c.kind === 'spring')); }
  const k = arrow(e);
  if (k) {
    e.preventDefault();
    const x = Math.min(state.cols - 1, Math.max(0, keyCell % state.cols + k[0])), y = Math.min(state.rows - 1, Math.max(0, Math.floor(keyCell / state.cols) + k[1]));
    const moved = keyCell !== y * state.cols + x;
    keyCell = y * state.cols + x;
    if (keyPen) cut(x, y);
    // Where the ring is and what lies there, in the result line (it is a live region), for a move that cut nothing
    // or was not refused: a refusal's own word stays (bead lab-864i F11). Not while the line tells the player to
    // wait or replant: that word and the Replant pulse stay (review 2026-12-22).
    if (moved && !stuck() && !(said && saidText === null && performance.now() < saidUntil)) say('cell', cellWords(keyCell));
  } else if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault(); if (e.repeat) return;
    if (keyPen) { lift(); return; }
    audio.unlock(); begin(); keyPen = true; keyTip.update();
    cut(keyCell % state.cols, Math.floor(keyCell / state.cols));
  }
}
const hintControl = hint(canvas, {
  key:'night-channels:hint', kind:'path', look:'hand', reach:22,
  when:() => screen === 'play' && !touched && (level !== 1 || Boolean(seedOf())),
  played:saved.unlocked > 1, delay:4000, label:t('hint'),
});
function paint() {
  paints++;
  render(canvas,terrain,state,{
    time:elapsed, clock, effects, hurry, wonAt,
    hint:screen === 'play' && !seedOf() && level === 1 && pointer === null && state.remaining > 0 &&
      query.get('hint') !== '0' && !hintControl.shown,
    look, reduced:reduced.matches,
  });
  if (keyFocus(canvas) && keyFor === state && screen === 'play') {
    const g = geometry(canvas,state), c = canvas.getContext('2d'), r = canvas.width / canvas.clientWidth;
    const x = g.x + (keyCell % state.cols + 0.5) * g.size, y = g.y + (Math.floor(keyCell / state.cols) + 0.5) * g.size;
    c.setTransform(r, 0, 0, r, 0, 0); ring(c, x, y, g.size * (keyPen ? 0.38 : 0.6));
    if (keyPen) { c.beginPath(); c.arc(x, y, g.size * 0.16, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 1; c.stroke(); } // spade down
  }
}
// The old pointer coordinates belong to the pre-resize board. End that
// stroke before accepting a new one, including when the page is paused.
new ResizeObserver(() => {
  if (!keyPen) lift(); // a key stroke holds a cell, not coordinates, so a resize does not end it
  wonPainted = false;
  paint();
}).observe(canvas);
// Once every bed is joined to a spring and the finger has been off the soil for a moment, the water runs four times
// faster: the outcome is settled and only the waiting is left. The rules and their tick are unchanged.
const HURRY = 4;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = lastFrame === null ? 0 : Math.min(.2, (now - lastFrame)/1000);
  lastFrame = now;
  if (screen !== 'play' && screen !== 'won') return;
  elapsed += dt; clock += dt;
  if (effects.length) effects = effects.filter(f => clock - f.at <= (f.life ?? 1.6));
  if (screen === 'play') {
    hurry = set.get('pace') === 'fast' && connected && touched && pointer === null && !state.won && now - lastCutAt > 800;
    carry += dt;
    while (carry >= 1/30 && !state.won) {
      for (let k = 0; k < (hurry ? HURRY : 1) && !state.won; k++) tick(state);
      carry -= 1/30;
    }
    for (const i of state.beds) {
      if (!wet.has(i) && state.cells[i].moisture >= .065) { wet.add(i); if (touched) feel.wet(i); }
    }
    for (let i = 0; i < state.cells.length; i++) {
      if (!reached.has(i) && state.cells[i].water > .02) { reached.add(i); if (touched && state.cells[i].kind !== 'bed') feel.reach(i); }
    }
    const open = state.beds.filter(i => state.cells[i].growth >= 1);
    if (open.length > blooms) {
      blooms = open.length;
      // Petals on each bed that has just flowered, not the last open bed in board order (review F18).
      for (const i of open) if (!bloomed.has(i)) { bloomed.add(i); if (touched) feel.bloom(i); }
      update();
    } else {
      const next = hurry + '|' + thirsty();
      if (next !== status) update();
    }
    status = hurry + '|' + thirsty();
    if (state.won) { hurry = false; win(); }
  }
  // A finished garden under reduced motion does not move: paint it once the last effect has faded, then leave it
  // until its size, palette or garden changes (bead lab-864i F21).
  if (screen === 'won' && reduced.matches && !effects.length) { if (wonPainted) return; wonPainted = true; }
  paint();
}
// A read-only snapshot lets browser checks inspect running water after a real drag.
window.channelView = () => ({screen, late, state:structuredClone(state), geometry:geometry(canvas,state),
  level, day, wild, best:bestOn(day), unlocked:saved.unlocked, look, gardens:GARDENS, par:parNow(), fewest:fewNow(), hurry, undos, undoLeft:past.length,
  gardenBest:gardenBests[level] ?? null, wildBest:wildBests[wild] ?? null, lang:lang(), paints, settings:set.snapshot(), effects:effects.map(f => f.kind)});
words();
// A shared daily line links to its day (?daily=2026-12-22): that day's garden opens, for any day from the first
// daily to today. Anything else in the address is ignored and the page opens as usual.
{
  const linked = query.get('daily') ?? '';
  const real = /^\d{4}-\d{2}-\d{2}$/.test(linked) && !Number.isNaN(Date.parse(linked + 'T00:00:00Z')) && new Date(linked + 'T00:00:00Z').toISOString().slice(0, 10) === linked;
  if (real && linked >= '2026-11-24' && linked <= today()) start(10, linked);
}
requestAnimationFrame(frame);

// The notice is under the garden from the first moment (this page has no start card); the switch is on the pause card.
// In the page, not pinned: the pinned chip covered Daily garden and Gardens on a phone.
Object.assign(rec.notice(document.querySelector('footer'))?.style ?? {}, { position: 'static', transform: 'none', margin: '2px auto 6px', maxWidth: '100%' });
rec.toggle(get('paused').firstElementChild);
