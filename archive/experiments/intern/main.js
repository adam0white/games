// The clock and input live here. The simulation receives only a seed, actions and elapsed seconds.
import { create, restore, migrate, act, advance, view, summary, isOpen, complete, flawRate, BUILD, NEED, LESSONS, SITES, TOWN, SHARE, EXACT_JOBS,
  SHOP_PRACTICE, SUGGEST_PRACTICE, SEND_PRACTICE } from './sim.js';
import { renderArt } from './art.js';
import { renderMap, renderRoads, places } from './map.js';
import { t, unit, apply, setLang, lang, setTheme, theme } from './words.js';
import { chapterCards, storyGoal } from './story.js';
import { THEME_IDS } from './themes.js';
import { langLabel } from '../kit/lang.js';
import { read, write } from '../kit/save.js';
import { SAVE, load, latest, envelope, clock as wallClock } from './save.js';
import { STOP, TRAY, SURE, LEVEL, FLOOR, FOREMAN_READS, words as lineWords, table as lineTable, account as lineAccount, handoffStatus, signed, view as lineView } from './company.js';
import { lab, agentRun } from '../kit/lab.js';
import { home, hubLink } from '../kit/home.js';
import { settings } from '../kit/settings.js';
import { sound } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';
import { hint } from '../kit/hint.js';
import { onLeave, isPauseKey } from '../kit/pause.js';

const SCENES = ['bench', 'workshop', 'business', 'company', 'conglomerate', 'world', 'planets'];
const BENCH_KEYS = new Set(['open', 'adjust', 'test', 'next']);
const CHIME = [523, 587, 659, 784, 880, 1047];
const $ = id => document.getElementById(id);
const recorder = lab('intern', { lang });
const rec = home(recorder, { slug: 'intern' });
hubLink('#back', { lang });
const options = settings('intern', {
  theme: { values: THEME_IDS, def: 'lamp' },
  look: { values: ['print', 'blueprint'], def: 'print' },
  sound: { values: ['on', 'off'], def: 'on' },
  chime: { values: ['on', 'off'], def: 'on' },
  chart: { values: ['on', 'off'], def: 'on' },     // the Company's wildcard: each workshop's readings drawn as dots
  suggestion: { values: ['on', 'off'], def: 'on' },
  autoBuy: { values: ['on', 'off'], def: 'off' },
  dispatcher: { values: ['on', 'off'], def: 'on' },
  foreman: { values: ['on', 'off'], def: 'on' },
  masteryTour: { values: ['on', 'off'], def: 'off' },
  // Chapter 5's rules: the trucks (build 2.5.0, the default) or the round 1 orders, kept so both can be played.
  chapter5: { values: ['roads', 'round1'], def: 'roads' },
  comebackTiming: { values: ['immediate', 'nextBatch'], def: 'immediate' },
}, { rec });
const HELPER_OPTIONS = { suggestion: 'helperSuggest', autoBuy: 'helperAutoBuy', dispatcher: 'helperDispatch', foreman: 'helperForeman' };
const preferences = () => ({ ...Object.fromEntries(Object.keys(HELPER_OPTIONS).map(key => [key, options.get(key) === 'on'])),
  round1: options.get('chapter5') === 'round1', lateComebacks: options.get('comebackTiming') === 'nextBatch' });
const gameView = s => view(s, preferences());
const number = n => n.toLocaleString(lang());
const audio = sound({ on: () => options.get('sound') === 'on' });
const { fx, bump } = feedback({ canSound: () => options.get('sound') === 'on' });
rec.notice($('recording'));
rec.toggle($('recordToggle'));
rec.toggle($('recordCover'));      // the notice on the cover names this switch, so it is on the cover too

// Which save this tab plays is decided in save.js (and checked there): a readable v2 run, a round 1 run continued,
// nothing, or 'blocked' when the v2 save cannot be read by this build.
const io = { raw: key => read(key), put: (key, text) => write(key, text) };
const rules = { restore, migrate };
const first = load(io, rules);
const saved = first.kind === 'run' ? first : null;
// The run save names the theme it was played in. The Options choice wins; the save fills in when that is missing.
if (THEME_IDS.includes(saved?.theme) && read('intern:set:theme') === null) options.set('theme', saved.theme);
setTheme(options.get('theme'));
let state = saved?.state ?? null;
let at = saved?.at ?? 0, revision = saved?.revision ?? -1, owed = saved?.owed ?? 0, oldAt = saved?.old ?? null, extra = saved?.extra ?? {};
let migrated = Boolean(saved?.migrated);       // continued from round 1 and not yet written under the v2 key
let pristine = oldAt !== null;                 // continued from round 1 with no input stored since
let blocked = first.kind === 'blocked';        // an unreadable v2 save is in storage: this tab writes nothing over it
let screen = 'menu', tab = 'work', touched = false, recording = false, awayNote = null, readingLedger = false;
let pickCrew = -1, artKey = '', lastPage = '', lastChime = 0, lastSaid = -1, live = [], shownPlaces = null;
let coShown = -1;                              // the Company's bench: the workshop whose readings are on the table
let coTray = [], coSlots = [];                 // a compact saved tray, and its slots in this tab
const sameSample = (a, b) => a.shop === b.shop && a.epoch === b.epoch && a.off === b.off;
function syncTray(tray, removed = -1) {
  if (tray === coTray && removed < 0) return;
  const previous = coTray.map((unit, i) => i === removed ? null : { unit, slot: coSlots[i] });
  const slots = tray.map(unit => {
    const i = previous.findIndex(entry => entry && sameSample(entry.unit, unit));
    if (i < 0) return -1;
    const { slot } = previous[i];
    previous[i] = null;
    return slot;
  });
  const available = Array.from({ length: TRAY }, (_, slot) => slot).filter(slot => !slots.includes(slot));
  coTray = tray;
  coSlots = slots.map(slot => slot < 0 ? available.shift() : slot);
}
function syncTrayAction(before, after, key, value, extra) {
  if (!before || !after) return;
  syncTray(before.tray);
  let removed = -1;
  if (after.tray.length < before.tray.length) {
    if (key === 'back') removed = value;
    else if (key === 'take' && Number.isInteger(extra)) removed = extra;
    else if (after.pulls === before.pulls && after.at) removed = before.tray.findIndex(unit => sameSample(unit, after.at));
  }
  if (after.pulls > before.pulls && after.tray.length <= before.tray.length) {
    removed = before.tray.findIndex(unit => unit.epoch !== before.shops[unit.shop].epoch);
  }
  syncTray(after.tray, removed);
}
// A press in progress: the page is not rebuilt between a finger going down on a button and coming up,
// so the button under the finger is still there to take the tap. The rebuild that was due runs when the finger lifts.
let pressAt = 0, pressDue = false, pressTimer = 0;
let asked = null;                              // the routing question as the button showed it
// A purchase is stamped on the card that made it: for 600 ms that card sells nothing more (it is drawn greyed).
const soldAt = new Map();
let soldTimer = 0;
const justSold = id => performance.now() - (soldAt.get(id) ?? -1e9) < 600;
function bought(id, run) {
  const before = state.coins + ':' + state.salvage;
  return Promise.resolve(run()).then(() => {
    if (!state || state.coins + ':' + state.salvage === before) return;
    soldAt.set(id, performance.now());
    clearTimeout(soldTimer);
    soldTimer = setTimeout(() => { if (state && screen === 'play') render(true); }, 620);
    render(true);
  });
}
// A tap on a greyed card: the card says what is missing, on its own cost line, for two seconds.
let lack = { id: '', until: 0 };
const lacking = id => lack.id === id && performance.now() < lack.until;
const short = o => t('lack', { what: t(o.cur, { n: o.cost - o.have }) });
const benchWaits = v => v.piled + (state.stage >= 1 && !state.late && !state.co && state.bench.phase === 'open' ? 1 : 0);
// On a touch screen the click can arrive a while after the finger lifts: the hold lasts until that click has been
// handled, or 350 ms after the lift when no click comes (a press that turned into a scroll).
const pressed = () => (pressAt > 0 && performance.now() - pressAt < 1500) || pressTimer !== 0;
// Where each button was drawn last, and when it last moved: a tap that lands on a button which has just moved
// under the finger, at a point the button did not cover before, is dropped.
const placed = new Map();
let placedIn = '', slips = 0, fresh = 0, gone = [];
function mark() {
  const now = performance.now(), seen = new Set();
  // A turned or resized screen moves everything at once, and no finger was on its way: start again.
  const frame = innerWidth + 'x' + innerHeight + document.documentElement.lang;
  if (frame !== placedIn) { placedIn = frame; placed.clear(); }
  // Places are kept in the document's own coordinates, so a page that has scrolled has not moved its buttons.
  const dx = scrollX, dy = scrollY, born = [];
  for (const button of $('entry').querySelectorAll('button[id]')) {
    const r = button.getBoundingClientRect();
    if (!r.width) continue;
    seen.add(button.id);
    const p = placed.get(button.id), here = { l: r.left + dx, t: r.top + dy, r: r.right + dx, b: r.bottom + dy };
    if (!p) { placed.set(button.id, { ...here, was: null, at: now, born: true }); born.push(button.id); }
    else if (Math.abs(p.l - here.l) > 2 || Math.abs(p.t - here.t) > 2) placed.set(button.id, { ...here, was: p, at: now, born: false });
    else { p.r = here.r; p.b = here.b; }
  }
  // A button that left the page: where it was is remembered for 300 ms, for the button drawn in its place.
  gone = gone.filter(g => now - g.at < 300);
  for (const [id, p] of placed) if (!seen.has(id)) { gone.push({ id, l: p.l, t: p.t, r: p.r, b: p.b, at: now }); placed.delete(id); }
  for (const id of born) placed.get(id).over = gone.filter(g => g.id !== id);
}
const inside = (p, x, y) => x >= p.l && x <= p.r && y >= p.t && y <= p.b;
// 'moved': the button moved under the finger in the last 300 ms, to a point it did not cover before.
// 'fresh': it was first drawn in the last 300 ms, at a point where a different button stood until then.
const slipped = (id, x, y) => {
  const p = placed.get(id);
  if (!p || performance.now() - p.at >= 300) return '';
  if (p.was) return inside(p.was, x, y) ? '' : 'moved';
  return p.born && p.over?.some(g => inside(g, x, y)) ? 'fresh' : '';
};
let chain = false, queuedFit = null, lastFit = null, lastLesson = -1, lastSpoken = '';
let replay = null, storyKey = '', shownStory = null, pointer = null;

const method = kind => (kind === 0 ? 'kind0' : 'kind1');
const kinds = () => ({ k0: t('kind0'), k1: t('kind1') });
// Lines spoken about a unit at the bench: shown at the bench only, never over the town.
const BENCH_SAID = new Set(['lessonExact', 'lessonFine', 'lessonRough', 'lessonOdd', 'learned', 'retaught', 'rushDone', 'backCrew', 'backJig', 'backHaste', 'coachMiss', 'coachFixed', 'coachTrusted']);
const SAID_FOR = 15000;         // ms of run time a spoken line stays up after the first chapter
const clock = seconds => {
  const n = Math.max(0, Math.ceil(seconds));
  return Math.floor(n / 60) + '∶' + String(n % 60).padStart(2, '0');
};
const span = seconds => {
  const n = Math.max(0, Math.round(seconds));
  if (n < 3600) return clock(n);
  return Math.floor(n / 3600) + '∶' + String(Math.floor(n % 3600 / 60)).padStart(2, '0') + '∶' + String(n % 60).padStart(2, '0');
};
let persistent = true;
function store() {
  if (!persistent || blocked || !state) return;
  const next = revision + 1;
  if (write(SAVE, envelope({ state, at, revision: next, theme: theme(), owed, old: oldAt, pristine, extra }))) { revision = next; migrated = false; }
}

function adoptLatest() {
  if (!persistent || blocked) return;
  const now = latest(io, rules, revision);
  if (now.kind === 'keep') return;
  if (now.kind === 'block') {
    // Another tab wrote a save this build cannot read. It is copied aside; this tab stops and says so.
    blocked = true; state = null; screen = 'menu'; recording = false; awayNote = null; readingLedger = false;
    for (const id of ['optionsDialog', 'awayDialog', 'accountDialog', 'storyDialog']) if ($(id).open) $(id).close();
    return;
  }
  state = now.state;
  at = now.at;
  revision = now.revision;
  owed = now.owed; oldAt = now.old; pristine = now.old !== null; extra = now.extra; migrated = false;
  if (state.done && (screen === 'play' || recording)) {
    screen = 'finish';
    recording = false;
    if ($('optionsDialog').open) $('optionsDialog').close();
  }
}

// The receipt, clock and input commit share one origin-wide critical section.
// Only the tab that commits a handoff or finish reports it. A hide never writes:
// the last saved input and its wall timestamp recreate unattended work exactly.
function transaction(work, starting = false) {
  const run = () => {
    adoptLatest();
    if (blocked && !starting) { render(true); return; }
    work();
  };
  if (navigator.locks?.request) return navigator.locks.request(SAVE, run);
  return withDatabaseLock(run);
}

let guardDB;
function withDatabaseLock(run) {
  // Older browsers can serialize writers through a read-write IndexedDB store.
  if (!guardDB) guardDB = new Promise(resolve => {
    try {
      const opening = indexedDB.open('intern:clock', 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('commits');
      opening.onsuccess = () => resolve(opening.result);
      opening.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return guardDB.then(db => {
    // A browser denying both lock mechanisms can play this tab in memory.
    if (!db) { persistent = false; run(); return; }
    return new Promise((resolve, reject) => {
      const turn = db.transaction('commits', 'readwrite');
      turn.objectStore('commits').get(0).onsuccess = run;
      turn.oncomplete = resolve;
      turn.onabort = () => reject(turn.error);
    });
  });
}
function companyTiming(co) {
  return co.shops[0].returns ? 'nextBatch' : 'immediate';
}
function startRecording() {
  if (recording || state.done) return;
  syncRules5();
  const snapshot = options.snapshot();
  if (state.stage === 3 && state.co) snapshot.comebackTiming = companyTiming(state.co);
  rec.start({ ...snapshot, stage: state.stage, lang: lang(), build: BUILD });
  recording = true;
}
function chirp(event, pitch, el) {
  fx(event, () => {
    if (audio.ctx) audio.tone(pitch, .14, .055, 'triangle', 30);
  }, () => { if (el) bump(el); });
}
function tick(wall = Date.now(), prefs = preferences()) {
  if (!state || state.done || wall === at) return;
  // A clock that moved backwards does not stop the run: the save follows it at once (save.js, clock).
  const back = wall < at, step = wallClock({ at, owed }, wall);
  at = step.at; owed = step.owed;
  if (back) { store(); return; }
  if (step.credit <= 0) return;
  const previous = state, gap = step.credit;
  state = advance(state, gap / 1000, step.away, { ...prefs, foreman: prefs.foreman && !$('storyDialog').open });
  if (state.co && !state.late) syncTray(state.co.tray);
  if (gap >= 30_000) {
    // A note for the returning player. It lists what happened and what waits; it decides nothing.
    const note = summary(previous, state);
    if (note.lit || note.coins || note.orders || note.flagged || Object.keys(note.late).length || note.waiting.length || note.hold >= 0 || note.made || note.crates) {
      awayNote = note;
      rec.event('away', { seconds: note.seconds, lit: note.lit, waiting: note.waiting.length });
    }
  }
  // The Company tells time at the page from time away (company.js): a live second is saved as it is played, so a
  // reload never plays it again as time away.
  if (!step.away && state.co && !state.late && state.coT !== previous.coT) store();
  afterTransition(previous);
}
function afterTransition(previous, input = false) {
  if (input || previous.stage !== state.stage || previous.done !== state.done || previous.solo?.phase !== state.solo?.phase ||
      previous.coach?.step !== state.coach?.step) store();
  if (previous.stage !== state.stage) {
    const handoff = previous.stage === 4 && previous.nw ? { stage: state.stage, rules5: previous.nw.on ? 'roads' : 'round1' } : { stage: state.stage };
    // Count a Company entry or exit only at the handoff, using the rules this line was given.
    if (state.co && (state.stage === 3 || previous.stage === 3)) handoff.comebackTiming = companyTiming(state.co);
    rec.event('prestige', handoff);
    tab = 'work'; pickCrew = -1; chain = false; queuedFit = null; lastFit = null; shownPlaces = null;
    if (screen === 'play') chirp('prestige', 660, $('picture'));
  }
  if (state.lit > previous.lit && screen === 'play' && !document.hidden) {
    // The wildcard: each finished place rings one soft note, so the pace of the work can be heard.
    const now = performance.now();
    if (options.get('chime') === 'on' && options.get('sound') === 'on' && audio.ctx && now - lastChime > 240) {
      lastChime = now;
      audio.tone(CHIME[state.lit % CHIME.length], .1, .02, 'sine', 0);
    }
  }
  // Chapter 5: each branch the truck reaches rings once, so a combined road is heard as a run of notes.
  if (state.nw && previous.nw && state.nw.count > previous.nw.count && screen === 'play' && !document.hidden) chirp('drop', 523, null);
  if (state.done && !previous.done) {
    rec.end('won', { worlds: state.late.worlds, lit: state.lit, hand: state.hand.n, misses: state.hand.misses });
    recording = false;
    screen = 'finish';
    if ($('optionsDialog').open) $('optionsDialog').close();
    chirp('finish', 784, $('picture'));
  }
}

function begin() {
  audio.unlock();
  return transaction(() => {
    // Starting again is the player's choice: from here this tab may write the v2 key (the unread save stays aside).
    if (blocked) { blocked = false; state = null; revision = -1; owed = 0; oldAt = null; pristine = false; extra = {}; migrated = false; }
    if (!state) {
      // ?seed=N is a test hook, as in the other games here: the phone check plays one known run. Not a setting.
      const asked = new URLSearchParams(location.search).get('seed');
      state = create(asked !== null && /^[1-9]\d{0,8}$/.test(asked) ? Number(asked) : crypto.getRandomValues(new Uint32Array(1))[0]);
      at = Date.now();
      store();
    } else if (migrated) store();
    screen = state.done ? 'finish' : 'play';
    startRecording();
    tick();
    render(true);
    showAway();
  }, true);
}
function doAction(key, value, extra) {
  const shown = { stage: state.stage, phase: state.bench.phase, n: state.benchN, coach: state.coach?.step };
  const exactTray = (key === 'back' && value >= 0 || key === 'take' && Number.isInteger(extra)) ? coTray : null;
  const standard = key === 'set' ? state.co?.shops[value] : null;
  return transaction(() => {
    tick();
    const workshop = standard && state.co?.shops[value];
    // A control drawn for an earlier chapter or an earlier unit cannot act on its successor.
    if (screen !== 'play' || shown.stage !== state.stage ||
        (standard && (!workshop || workshop.epoch !== standard.epoch || workshop.seen !== standard.seen)) ||
        (exactTray && (exactTray.length !== state.co?.tray.length || exactTray.some((unit, i) => !sameSample(unit, state.co.tray[i])))) ||
        (BENCH_KEYS.has(key) && (shown.phase !== state.bench.phase || shown.n !== state.benchN || shown.coach !== state.coach?.step))) {
      render(true);
      return;
    }
    touched = true;
    pristine = false;
    help.done();
    const previous = state;
    state = act(state, key, value, extra, preferences());
    if (!state.late) syncTrayAction(previous.co, state.co, key, value, extra);
    if (key === 'read' && previous.co?.at && state.co.readsN > previous.co.readsN && previous.co.at.epoch === state.co.shops[previous.co.at.shop].epoch) coShown = previous.co.at.shop;
    if (key === 'send' && state.helpers.manualSends > previous.helpers.manualSends) seenControl('pointerSend');
    if (state.co?.pulls > previous.co?.pulls) seenControl('pointerLine');
    if (state.nw?.trips > previous.nw?.trips) { seenControl('pointerRoads'); chirp('trip', 392, $('nwGo')); }
    if (state.co?.readsN > previous.co?.readsN) seenControl('pointerRead');
    if ((key === 'a' || key === 'b') && state.late?.order && !previous.late?.order) seenControl(state.stage === 6 ? 'pointerLaunch' : 'pointerOrder');
    report(key, value, extra, previous);
    if (key === 'adjust') { render(); return; }      // kept in memory while the finger moves; saved when it lifts
    afterTransition(previous, true);
    const b = state.bench;
    const miss = key === 'test' && b.failed && state.hand.misses > previous.hand.misses;
    const exact = (state.journey?.streak ?? 0) > (previous.journey?.streak ?? 0);
    const sealed = state.co?.shops.some((shop, i) => shop.foreman?.rule && !previous.co?.shops[i]?.foreman?.rule);
    chirp(key, miss ? 145 : exact ? CHIME[Math.min(CHIME.length - 1, state.journey.streak - 1)] :
      sealed ? 880 : key === 'test' ? 620 : key === 'handoff' ? 495 : key === 'buy' || key === 'suggest' ? 440 : 310,
    key === 'buy' || key === 'suggest' ? $('hud') : $('picture'));
    if (miss) bump($('instrument'));
    render(true);
  });
}
// Lab events for each decision: names and small numbers only.
function report(key, value, extra, previous) {
  const b = state.bench;
  if (key === 'test') {
    if (state.hand.misses > previous.hand.misses) rec.event('miss', { src: previous.bench.src, blind: !previous.bench.moved, trait: previous.bench.trait });
    else if (b.phase === 'hold' && previous.bench.phase === 'open') {
      rec.event('repair', { src: b.src, quality: b.quality, trait: b.trait, stage: state.stage, cause: b.cause, crew: b.crew + 1 });
      if (b.src === 'guide') rec.event('coach', { unit: previous.coach.unit, moved: b.moved });
    }
  } else if (key === 'buy' || key === 'suggest') {
    if (state.coins !== previous.coins || state.salvage !== previous.salvage) {
      rec.event('buy', { what: value, crew: value === 'hands' ? extra : 0, level: value === 'hands' ? state.crews[extra].hands : value === 'crew' ? state.crews.length : state[value] });
    }
  } else if (key === 'skip') {
    if (previous.coach && state.coach?.step !== previous.coach.step) rec.event('skip', { unit: previous.coach.unit });
    else if (previous.solo && previous.solo.phase !== state.solo?.phase) rec.event('skip', { unit: 2 });
  } else if (key === 'method' || key === 'policy') {
    if (state[key] !== previous[key]) rec.event(key, { to: value });
  } else if (key === 'send') {
    // Recorded when the crew's destination changed by this press; a crew routing itself in the same moment can take the spoken line.
    const was = previous.crews[value], is = state.crews[value];
    if (was && is && was.to !== extra && was.site !== extra && (is.to === extra || is.site === extra)) rec.event('send', { crew: value, site: extra, asked: previous.fresh.crew === value ? 1 : 0 });
  } else if (key === 'stay') {
    if (previous.fresh.crew >= 0 && state.fresh.crew < 0) rec.event('stay', { crew: previous.fresh.crew });
  } else if (key === 'pull' || key === 'more') {
    if (state.co && state.co.pulls > previous.co.pulls) rec.event('sample', { shop: value + 1 });
  } else if (key === 'read') {
    if (state.co && state.co.readsN > previous.co.readsN) rec.event('read', { shop: previous.co.at.shop + 1, off: previous.co.at.gauge - 50 - previous.co.at.off, old: previous.co.at.epoch === previous.co.shops[previous.co.at.shop].epoch ? 0 : 1 });   // how far the reading was from the unit; old: pulled before a reset
  } else if (key === 'back') {
    const unit = value === -1 ? previous.co?.at : previous.co?.tray[value];
    if (unit && state.co && state.co.tray.length + (state.co.at ? 1 : 0) < previous.co.tray.length + (previous.co.at ? 1 : 0)) rec.event('putback', { shop: unit.shop + 1, old: unit.epoch === previous.co.shops[unit.shop].epoch ? 0 : 1 });
  } else if (key === 'set' || key === 'band') {
    const was = previous.co?.shops[value], is = state.co?.shops[value];
    // sign: what the chart showed when the centre was reset (0 none, 1 a dot outside the band, 2 a run on one side); n: readings used.
    const plan = key === 'set' ? view(previous).co?.shops[value]?.proposal : null;
    if (was && is && (state.co.sets > previous.co.sets || was.band !== is.band)) rec.event('standard', { shop: value + 1, band: is.band, shift: (is.centre - was.centre) / 1000, sign: plan ? ['none', 'out', 'run', 'count'].indexOf(plan.kind) : 0, n: plan ? plan.n : 0 });
  } else if (key === 'a' || key === 'b') {
    if (state.late?.order && !previous.late?.order) rec.event('order', { stage: state.stage, choice: key });
  } else if (key === 'go') {
    // A truck sent: how many crates, how many roads it runs, and its seconds there and back.
    if (state.nw && state.nw.trips > previous.nw.trips) rec.event('trip', { crates: state.nw.carried - previous.nw.carried, roads: state.nw.roadsRun - previous.nw.roadsRun, seconds: state.nw.truck.out });
  } else if (key === 'rules5') {
    if (state.nw && previous.nw && state.nw.on !== previous.nw.on) rec.event('rules5', { to: state.nw.on ? 'roads' : 'round1' });
  }
}

function put(id, value) {
  const el = $(id);
  if (el.textContent !== value) el.textContent = value;
}
function make(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (value !== null && value !== undefined && value !== false) el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...kids.filter(k => k !== null && k !== undefined && k !== false));
  return el;
}
function section(kicker, heading, story) {
  put('chapter', kicker);
  put('heading', heading);
  put('story', story);
}
function art(scene, extra = {}) {
  const spec = { scene, theme: theme(), look: options.get('look'), ...extra };
  const key = JSON.stringify(spec);
  if (key !== artKey) {
    $('picture').innerHTML = renderArt(spec);
    artKey = key;
  }
  const index = SCENES.indexOf(scene);
  let label = index < 0 ? t(scene === 'finish' ? 'plateFinish' : 'plateTitle') : t('plate' + index);
  if (scene === 'bench' && extra.phase !== 'closed') label = t(extra.method);
  if (scene === 'company' && state?.co && !state.late) label = t('plateLine');
  put('plateLabel', label);
  put('plateNo', index < 0 ? '●' : String(state ? state.stage + 1 : 1).padStart(2, '0') + ' / 07');
}
function drawMap(v) {
  const now = state.stage === 1 ? places(state, 0) : null;
  let fresh = null;
  if (now && shownPlaces && shownPlaces.length === now.length) {
    fresh = new Set();
    now.forEach((p, i) => { if (p === 'lit' && shownPlaces[i] !== 'lit') fresh.add(i); });
  }
  const svg = renderMap(state, v, { theme: theme(), names: TOWN.map(site => t('d' + site)), selected: 0,
    label: t(state.stage === 1 ? 'street' : 'town'), lock: n => t('lockAt', { n }), fresh });
  if (svg !== artKey) {
    $('picture').innerHTML = svg;
    artKey = svg;
    shownPlaces = now;
  }
  put('plateLabel', t(state.stage === 1 ? 'street' : 'town'));
  put('plateNo', v.done + ' / ' + v.total);
}
function action(id, label, note, first = false, disabled = false, host = $('actions')) {
  const top = make('span', { class: 'top' }, make('span', { text: label }), make('span', { class: 'arrow', 'aria-hidden': 'true', text: '→' }));
  const button = make('button', { id, type: 'button', class: 'action' + (first ? ' primary' : '') }, top, note ? make('small', { text: note }) : null);
  button.disabled = disabled;
  host.append(button);
  return button;
}
function foot(id, label) {
  $('playFoot').hidden = false;
  $('playFoot').append(make('button', { id, type: 'button', class: 'textButton', text: label }));
}
function meter(label, number, value, max) {
  $('status').hidden = false;
  put('statusLabel', label);
  put('statusNumber', number);
  $('progress').max = max || 1;
  $('progress').value = Math.max(0, Math.min(max, value));
  $('progress').setAttribute('aria-label', label);
}
function facts(lines) {
  $('facts').hidden = !lines.length;
  for (const item of lines) $('facts').append(make('span', { text: item }));
}
function lookupNumbers(resources, sign) {
  return Object.entries(resources).map(([key, n]) => sign + n + ' ' + unit(key, n)).join(' · ');
}
const average = () => (state.hand.n ? Math.round(state.hand.sum / state.hand.n) : 0);

function ledger(finished) {
  const L = state.late;
  const expanded = $('milestones')?.open;
  const list = make('ol');
  if (finished) {
    const read = make('li', { class: 'readback' }, make('b', { text: t('readTitle') }));
    for (const line of [
      t('readLit', { lit: litAll(state), hand: state.hand.n, avg: average() }),
      t('readMina', { a: state.std[0], b: state.std[1], habit: t('pHabit_' + state.habit) }),
      t('readMiss', { misses: state.hand.misses }),
    ]) read.append(make('small', { text: line }));
    list.append(read);
  }
  for (const row of L?.ledger ?? []) {
    const li = make('li', {}, make('b', { text: t('delegate' + row.stage) }));
    // The street and the town were played on the round 2 rules: their rows read from those counters.
    const grown = state.recovered + state.bought > 0;
    if (grown && row.stage === 1) li.append(t('ledgerJo', { recovered: state.recovered, bought: state.bought }));
    else if (grown && row.stage === 2) li.append(t('ledgerInez', { lit: state.lit, trust: state.trust }));
    else li.append(t('legacy' + row.stage, row.stage === 0 ? L : row));
    // The Company's row carries the account the player earned on the line: comebacks, resets needed or not, readings.
    if (row.stage === 3 && state.co) for (const line of accountLines()) li.append(make('small', { class: 'account', text: line }));
    if (row.stage < 6 && L.carried[row.stage]) li.append(make('small', { text: t('carried', { n: L.carried[row.stage] }) }));
    list.append(li);
  }
  const firsts = state.journey?.firsts ?? {};
  const entries = Object.entries({ perfect: 'firstPerfect', crew: 'firstCrew', district: 'firstDistrict', steady: 'firstSteady' })
    .filter(([key]) => Number.isInteger(firsts[key])).map(([key, label]) =>
      make('small', { text: t(label) + ' · ' + t('stage' + firsts[key]) }));
  if (state.journey?.bestStreak) entries.push(make('small', { text: t('bestStreak', { n: state.journey.bestStreak }) }));
  if (options.get('masteryTour') === 'on' && state.journey) entries.push(make('small', { text: t('masteryTourProgress',
    { n: state.journey.exact.length, m: EXACT_JOBS.length }) }));
  const trained = [];
  for (const [i, shop] of (state.co?.shops ?? []).entries()) if (shop.foreman?.rule) {
    trained.push(make('div', {}, make('b', { text: t('coShop', { n: i + 1 }) + ' · ' + t('helperSeal') }),
      make('small', { text: t('helperRule_' + shop.foreman.rule) })));
  }
  if (entries.length || trained.length) list.prepend(make('li', {}, make('details', { id: 'milestones', open: expanded },
    make('summary', { text: [entries.length ? t('firsts') : '', trained.length ? t('helperHistory') : ''].filter(Boolean).join(' · ') }),
    ...entries, ...trained)));
  $('ledger').replaceChildren(list);
  $('ledger').hidden = false;
  if (finished) {
    const flights = make('ul');
    for (const delivery of L.deliveries) {
      flights.append(make('li', { text: t('arrival', {
        name: t('world' + delivery.world),
        seconds: Math.round(delivery.arrived - delivery.departed),
        method: t(delivery.choice === 'a' ? 'viaRelay' : 'direct'),
      }) }));
    }
    $('ledger').append(make('details', { id: 'route' }, make('summary', { text: t('routeTitle') }), flights));
    const quality = t(L.first.quality === 2 ? 'precise' : 'rough');
    facts([t('firstLamp', { method: t(method(L.first.kind)).toLocaleLowerCase(lang()), quality: quality.toLocaleLowerCase(lang()) })]);
  }
}

// The bench: the first chapter's whole screen, and a tab afterwards. One screen for a repair: the gauge, one line on
// whose unit it is and what is wrong, and the main button in one place; the last result stays above while the next
// unit is already on the gauge.
const districtName = site => (site > 0 ? t('d' + site) : t('street'));
function board(v, rebuilt) {
  const s = state, b = s.bench, solo = s.solo, coach = s.coach;
  const watching = coach && coach.step < 3;
  const inBand = Math.abs(b.gauge - b.spring - b.target) <= b.band;
  const phase = solo ? ['closed', 'open', 'lit'][solo.phase] : watching ? (coach.step === 0 ? 'closed' : 'open') : b.phase === 'hold' ? 'lit' : b.phase;
  art('bench', { phase: phase === 'open' && !solo && !watching && inBand ? 'fitted' : phase,
    method: method(solo?.kind ?? b.kind), dial: solo ? [0, solo.kind ? 7 : 3, solo.kind ? 7 : 3][solo.phase] : b.gauge / 10,
    target: solo ? (solo.kind ? 7 : 3) : b.target / 10, solo: Boolean(solo || watching) });
  // The picture warms as the gauge nears the mark, and flickers just outside the band.
  const off = Math.abs(b.gauge - b.spring - b.target), near = b.phase === 'open' && !solo && !watching;
  $('picture').style.setProperty('--fit', near ? String(Math.max(0, 1 - off / 40).toFixed(2)) : b.phase === 'hold' ? '1' : '0');
  $('picture').dataset.flicker = String(near && !inBand && off <= b.band + 12);
  const kicker = t('stage0');
  if (solo) {
    section(kicker, t('soloTitle'), t('solo' + solo.phase) + ' ' + t('soloNote', { seconds: Math.round((solo.end - solo.start) / 1000) }));
    meter(t('timeLeft'), clock(v.soloEta), s.t - solo.start, solo.end - solo.start);
    if (rebuilt && v.canSkip) action('skip', t('skipSolo'));
    return;
  }
  if (watching) {
    section(kicker, t('coachTitle'), t('coachStep' + coach.step));
    meter(t('timeLeft'), clock(v.coachEta), 9 - v.coachEta, 9);
    if (rebuilt && v.canSkip) action('skip', t('skip'));
    return;
  }
  const open = b.phase === 'open', hold = b.phase === 'hold', lit = b.phase === 'lit';
  const locked = v.lockEta > 0, src = v.source?.src;
  const earned = b.src !== 'lesson' && b.src !== 'guide' && b.src !== 'rush' ? ' ' + t('benchEarned') : '';
  let title, line;
  if (open || hold) {
    title = b.src === 'guide' ? t('coachTitle') : t('openTitle');
    const vars = { target: b.target, gauge: b.gauge, band: b.band, spring: b.spring, rest: b.rest, quality: b.quality };
    if (hold) line = t('benchHold', vars) + earned;
    else if (b.failed) line = t(!b.moved ? 'benchBlind' : b.spring ? 'benchMissSpring' : 'benchMiss', vars);
    else if (b.src === 'guide') line = t(b.moved ? 'coachMoved' : 'coachAsk' + coach.unit, vars);
    else if (b.src === 'back') line = t('benchBack' + (b.cause || 3), { ...vars, crew: b.crew + 1, tol: s.crews[b.crew]?.tol ?? 0, district: districtName(b.site) });
    else {
      line = t(b.spring && b.band === 6 ? 'benchBoth' : b.spring ? 'benchSpring' : b.band === 6 ? 'benchFine' : 'benchLesson', vars);
      if (b.src === 'pile' && s.stage === 2) line = t('benchFrom', { district: districtName(b.site) }) + ' ' + line;
    }
    // The fit just made stays on the screen while the next unit is on the gauge.
    if (open && !b.failed && lastFit !== null && s.stage > 0) line = t('lastFit', { quality: lastFit }) + ' ' + line;
  } else if (lit) {
    title = t('litTitle');
    line = t('benchHold', { quality: b.quality }) + earned;
  } else if (s.stage === 0) {
    const origin = s.hand.n === 0 ? 'closed' : s.hand.n === 1 ? 'closedSecond' : 'closedReturn';
    title = t(origin + 'Title');
    line = t(origin + 'Story');
  } else {
    title = t(v.source ? 'closedReturnTitle' : 'benchEmptyTitle');
    const unitBack = src === 'back' ? s.back[v.source.index] : null;
    line = unitBack ? t(v.source.teach ? 'benchBack' : 'benchBackFree', { crew: unitBack.crew + 1, district: districtName(unitBack.site) })
      : src === 'pile' ? t('benchPile', { n: v.pile[1] + v.pile[2] }) : src === 'street' ? t('benchStreet') : src === 'rush' ? t('benchRush') : t('benchNone');
  }
  section(kicker, title, line);
  if (open || hold) {
    $('instrument').hidden = false;
    $('gauge').disabled = !open;
    if (document.activeElement !== $('gauge') || $('gauge').valueAsNumber !== b.gauge) $('gauge').value = b.gauge;
    const reading = t('reading2', { gauge: b.gauge, target: b.target });
    put('gaugeValue', reading);
    if ($('gauge').getAttribute('aria-valuetext') !== reading) $('gauge').setAttribute('aria-valuetext', reading);
    const at = n => 'calc(11px + (100% - 22px) * ' + Math.max(0, Math.min(100, n)) / 100 + ')';
    $('target').style.left = at(b.target);
    $('band').style.left = at(b.target - b.band);
    $('band').style.width = 'calc((100% - 22px) * ' + (2 * b.band) / 100 + ')';
    $('aim').hidden = !b.spring;
    $('aim').style.left = at(b.target + b.spring);
    $('rest').hidden = !(hold || b.failed);
    $('rest').style.left = at(b.rest);
    $('rest').dataset.miss = String(b.failed);
  }
  const lasting = open && b.src === 'guide' && coach?.unit === 1 && !b.failed;
  const coachedChoice = b.src === 'guide' && coach?.unit === 1;
  const testLabel = locked || hold ? t('waitSettle') : lasting ? t(b.moved ? 'exactTest' : 'trustTest') : t('test');
  const testNote = coachedChoice ? t(b.moved ? 'exactNote' : 'trustNote') : '\u00a0';
  if (rebuilt && s.stage === 0 && v.canHandoff) action('handoff', t(s.coachDone ? 'soloButton' : 'coachButton'), null, true, false, $('lead'));
  // Mina's near miss: the lasting effect of either answer is on the button before the tap.
  if (open || hold) {
    const button = rebuilt ? action('test', testLabel, testNote, true) : $('test');
    button.disabled = Boolean(v.benchWait && !v.benchWait.queue);
    put2(button, queuedFit ? t('waitQueued') : testLabel);
    waitFill(button, v.benchWait?.fill);
  } else if (rebuilt) {
    if (lit && s.stage === 0) { if (!coach) action('next', t('next'), null, !v.canHandoff); }
    else if (s.stage === 0) action('open', t('open'), null, !v.canHandoff);
    else if (v.source) action(lit ? 'next' : 'open', t(lit ? 'nextUnit' : 'open'), null, true);
    else action('toWork', t('toWork'), null, false);
  }
}
function waitFill(button, fill) {
  button.dataset.wait = String(fill !== undefined);
  button.style.setProperty('--wait-fill', Math.round((fill ?? 0) * 100) + '%');
}
function put2(button, label) {
  const name = button.querySelector('.top span');
  if (name && name.textContent !== label) name.textContent = label;
}

// Chapters 2 and 3: the workshop on the street, then crews in the town.
function workTab(v) {
  const s = state, host = $('panel');
  if (s.stage === 1) {
    const rows = make('div', { class: 'benches' });
    s.crews[0].w.forEach((w, i) => {
      const bar = make('progress', { max: '1', value: '0' });
      const status = make('small');
      rows.append(make('div', { class: 'row' }, make('b', { text: i === 0 ? t('roleName1') : t('hand' + Math.min(6, i)) }), bar, status));
      live.push(vv => {
        const now = state.crews[0]?.w[i];
        if (!now) return;
        bar.value = vv.work[0][i];
        const text = now.task === 1 ? t(now.skill ? 'working' : 'slowHand') : now.task === 2 ? t('inspecting') : t('idleHand');
        if (status.textContent !== text) status.textContent = text;
      });
    });
    host.append(rows, make('small', { class: 'legend', text: t('legend') }));
  } else if (pickCrew >= 0 && pickCrew < s.crews.length && !v.canHandoff) {
    // The player redirects one crew: the districts, and the way back.
    put('story', t(v.helpers?.dispatcher ? 'sendPick' : 'sendPickHand', { n: pickCrew + 1 }));
    const grid = make('div', { class: 'grid districts' });
    for (const site of TOWN) {
      const count = make('small');
      const button = make('button', { id: 'site-' + site, type: 'button', class: 'cell' }, make('b', { text: t('d' + site) }), count);
      grid.append(button);
      live.push(vv => {
        const open = isOpen(state, site), done = complete(state, site), here = vv.crewsAt[site - 1];
        const text = done ? t('finished') : !open ? t('locked', { n: SITES[site].trust }) : here >= SHARE ? t('full') : state.sites[site].done + ' / ' + SITES[site].n;
        if (count.textContent !== text) count.textContent = text;
        button.disabled = !open || done || here >= SHARE;
        button.dataset.state = done ? 'done' : open ? 'open' : 'shut';
      });
    }
    host.append(grid);
    action('cancelSend', t('cancelSend', { n: pickCrew + 1 }), null, false, false, $('lead'));
    return;
  }
  const lead = $('lead');
  if (v.canHandoff) action('handoff', t('handoff' + s.stage), t('handoffTerms' + s.stage), true, false, lead);
  else if (v.route) {
    // The one routing question: the crew that has just learned a wrinkle goes where it waits, or stays.
    asked = { crew: v.route.crew, site: v.route.sites[0] };      // the button sends what it shows, whatever is asked by the time the finger lands
    action('routeGo', t('routeGo', { crew: v.route.crew + 1, district: t('d' + v.route.sites[0]) }), t('routeGoNote', { n: v.route.waiting[0] }), true, false, lead);
    action('stay', t('routeStay', { crew: v.route.crew + 1, district: districtName(v.route.here) }), null, false, false, lead);
  } else {
    const button = action('goBench', t('goBench'), ' ', true, false, lead), note = button.querySelector('small');
    live.push(vv => {
      const count = benchWaits(vv), text = t('badgeBench', { n: count });
      if (note.textContent !== text) note.textContent = text;
    });
  }
}
// What a purchase changes, in the player's units: places a minute, and comebacks in a hundred.
const tidy = n => (Math.round(n * 10) / 10).toLocaleString(lang(), { maximumFractionDigits: 1 });
function effect(o, short = '') {
  const lines = [];
  if (o.rate[1] !== o.rate[0]) lines.push(t('offerRate' + short, { a: tidy(o.rate[0]), b: tidy(o.rate[1]) }));
  if (o.back[1] !== o.back[0]) lines.push(t('offerBack' + short, { a: tidy(o.back[0]), b: tidy(o.back[1]) }));
  return lines;
}
function offerName(o) {
  const s = state;
  if (o.what === 'hands') return t(s.crews[o.index].hands % 2 ? 'buyTrain' : 'buyHire');
  return t(o.what === 'crew' ? 'buyCrew' : o.what === 'jig' ? 'buyJig' : 'buyGauge');
}
const offerFor = o => (o.what === 'gauge' ? t('forOdd') : o.what === 'hands' ? (state.stage === 2 ? t('forCrew', { n: o.index + 1 }) : t('forMina')) : o.what === 'crew' ? '' : state.stage === 2 ? t('forAll') : '');
const offerId = o => 'buy-' + o.what + (o.what === 'hands' ? '-' + o.index : '');
function shopTab(v) {
  const s = state, grid = make('div', { class: 'grid shop' });
  $('panel').append(grid);
  // A card stays where it is when its last level is bought: it says so and cannot be pressed.
  const slots = [...s.crews.map((c, i) => ['hands', i]), ...(s.stage === 2 ? [['crew', 0]] : []), ['jig', 0], ['gauge', 0]];
  for (const [what, index] of slots) {
    const o = v.offers.find(x => x.what === what && x.index === index);
    const shown = o ?? { what, index, rate: [0, 0], back: [0, 0] };
    const then = o ? (what === 'hands' ? v.price.then.hands[index] : v.price.then[what]) : null;
    // The note is in parts, so a short screen can show the short form of the change and leave the aside out.
    const parts = [['who', offerFor(shown)]];
    if (o) parts.push(['fx', effect(o).join(' · ')], ['fxs', effect(o, 'S').join(' · ')]);
    if (o && what !== 'hands') parts.push(['more', t(what === 'gauge' ? (s.gauge === 0 ? 'noteGauge1' : 'noteGauge2') : what === 'jig' ? 'noteJig' : 'noteCrew')]);
    // What the card sells after this, and at what price: the hands card alternates hiring and training.
    if (then) parts.push(['then', t(what === 'hands' ? (s.crews[index].hands % 2 ? 'thenHire' : 'thenTrain') : 'thenPrice', { n: then })]);
    const small = make('small');
    for (const [cls, text] of parts) if (text) small.append(make('span', { class: cls, text: (small.childNodes.length && !(cls === 'fxs' && small.lastChild.className === 'fx' && small.childNodes.length === 1) ? ' · ' : '') + text }));
    const cost = make('i', { text: o ? t(o.cur, { n: o.cost }) : t('bought') });
    const button = make('button', { id: offerId(shown), type: 'button', class: 'cell' }, make('b', { text: offerName(shown) }), small, cost);
    grid.append(button);
    if (o) live.push(() => {
      const have = o.cur === 'coins' ? state.coins : state.salvage, text = lacking(button.id) && have < o.cost ? short({ ...o, have }) : t(o.cur, { n: o.cost });
      button.disabled = have < o.cost || justSold(button.id);
      button.dataset.lack = have < o.cost ? String(o.cost - have) : '';
      if (cost.textContent !== text) cost.textContent = text;
    }); else button.disabled = true;
  }
  // A setting, not a purchase: it shows what is set now and what a tap changes it to.
  const toggle = (id, label, key, note) => grid.append(
    make('button', { id, type: 'button', class: 'cell toggle' }, make('b', { text: label + ': ' + t(s[key] + (key === 'method' ? '1' : '2')) }), make('small', { text: note }),
      make('i', { text: '⇄ ' + t('switchTo', { name: t((s[key] === 'a' ? 'b' : 'a') + (key === 'method' ? '1' : '2')) }) })));
  toggle('method', t('methodLabel'), 'method', t(s.method === 'a' ? 'noteA1' : 'noteB1', { a: tidy(v.turn.method[0]), b: tidy(v.turn.method[1]) }));
  if (s.stage === 2) toggle('policy', t('policyLabel'), 'policy', t(s.policy === 'a' ? 'noteA2' : 'noteB2', { a: tidy(v.turn.policy[0]), b: tidy(v.turn.policy[1]) }));
  // One line on what is the right buy now, and what is not.
  // The line never recommends a card that cannot be bought now: it says what that card is short of.
  const offer = what => v.offers.find(o => o.what === what), lacks = what => { const o = offer(what); return o && o.have < o.cost ? t(o.cur === 'coins' ? 'adviceLack' : 'adviceLackParts', { name: offerName(o), what: t(o.cur, { n: o.cost - o.have }) }) : ''; };
  const advice = v.price.jig === null && s.method === 'a' ? t('adviceParts') : v.wear >= 2 ? t('adviceWear', { n: v.wear })
    : v.price.gauge !== null && (v.pile[1] + v.pile[2] > 0) ? lacks('gauge') || t('adviceGauge') : v.price.jig !== null ? (s.method === 'b' ? t('partsFrom') : lacks('jig') || t('adviceJig')) : '';
  $('facts').dataset.advice = advice === t('adviceJig') ? 'jig' : advice === t('adviceGauge') ? 'gauge' : '';
  if (advice) facts([advice]);
  // Every card keeps one height while its numbers change: it is measured with each number at its widest (two digits;
  // three and a decimal for a rate, which can be whole or not), so a rate that gains or loses a digit cannot rewrap a card and move the ones under it.
  const widest = text => text.replace(/\d+(?:\.\d+)?/g, n => (n.includes('.') || n.length > 2 ? '8'.repeat(Math.max(3, n.includes('.') ? n.indexOf('.') : n.length)) + '.8' : '88'));
  for (const cell of grid.children) {
    const spans = [...cell.querySelectorAll('small span')], kept = spans.map(span => span.textContent);
    spans.forEach(span => { span.textContent = widest(span.textContent); });
    const height = cell.offsetHeight;
    spans.forEach((span, i) => { span.textContent = kept[i]; });
    if (height) cell.style.height = height + 'px';
  }
}
// The standing strip under the main action: the next thing that opens, who is working, and one thing worth buying.
function strip(v) {
  $('coLineNote').hidden = true;
  const s = state;
  $('strip').hidden = false;
  $('strip').dataset.stage = String(s.stage);
  const bar = (id, text, have, need) => {
    put(id + 'Text', text);
    $(id + 'Fill').max = Math.max(1, need);
    $(id + 'Fill').value = Math.max(0, Math.min(need, have));
    $(id + 'Fill').setAttribute('aria-label', text);
  };
  $('stripCrews').replaceChildren();
  $('barB').hidden = s.stage === 0;
  $('stripCrews').hidden = s.stage === 0;
  $('suggest').hidden = s.stage === 0 || !v.helpers.suggestion || options.get('suggestion') === 'off';
  $('lessonLine').hidden = s.stage !== 2;
  if (s.stage === 0) {
    live.push(() => {
      const st = state, shown = Math.min(NEED, st.shown[0]) + Math.min(NEED, st.shown[1]);
      if (st.coach || st.coachDone) bar('barA', t('barCoach', { n: st.coachDone ? 2 : st.coach.unit }), st.coachDone ? 2 : st.coach.unit, 2);
      else bar('barA', t('barShown', { n: shown, m: 2 * NEED }), shown, 2 * NEED);
    });
    return;
  }
  if (s.stage === 1) {
    const line = make('small', { class: 'handsLine' });
    $('stripCrews').append(line);
    live.push(() => {
      // A unit open on the player's own bench is not on the street: the line says where it is.
      const w = state.crews[0].w, m = w.filter(x => x.task === 1).length;
      const text = state.bench.phase === 'open' && tab !== 'bench' ? t('onBench', { m }) : t('handsLine', { n: w.length - 1, m });
      if (line.textContent !== text) line.textContent = text;
    });
  } else {
    s.crews.forEach((c, i) => {
      const where = make('small');
      const chip = make('button', { id: 'crew-' + i, type: 'button', class: 'crew', 'aria-pressed': String(i === pickCrew) }, make('b', { text: t('crewN', { n: i + 1 }) }), where);
      $('stripCrews').append(chip);
      live.push(vv => {
        const now = state.crews[i], kind = vv.crewState[i];
        if (!now) return;
        const text = kind === 'idle' ? t('crewAwait') : kind === 'walking' ? t('crewWalk', { district: t('d' + now.to) }) : kind === 'stuck' ? t('crewStuck') : kind === 'done' ? t('crewDone') : t('crewAt', { district: t('d' + now.site) });
        if (where.textContent !== text) where.textContent = text;
        chip.dataset.state = kind;
      });
    });
  }
  live.push(vv => {
    const st = state, u = vv.unlock;
    if (st.stage === 1) bar('barA', t('barStreet', { n: vv.done, m: vv.total }), vv.done, vv.total);
    else if (u.district) bar('barA', t('barDistrict', { district: t('d' + u.district.site), need: u.district.need, have: u.district.have }), u.district.have, u.district.need);
    else if (vv.discount > 0) bar('barA', t('barPerk', { have: st.trust, d: vv.discount }), vv.discount, 30);
    else bar('barA', t('barAllOpen', { have: st.trust }), 1, 1);
    const tool = vv.offers.find(o => o.what === 'jig') ?? vv.offers.find(o => o.what === 'gauge');
    if (!vv.helpers.suggestion && st.stage === 1) bar('barB', t('helperSuggestProgress', { n: st.helpers.manualBuys, m: SHOP_PRACTICE }), st.helpers.manualBuys, SHOP_PRACTICE);
    else if (!vv.helpers.dispatcher && st.stage === 2) bar('barB', t('helperDispatchProgress', { n: st.helpers.manualSends, m: SEND_PRACTICE }), st.helpers.manualSends, SEND_PRACTICE);
    else if (tool) bar('barB', t('barTool', { tool: t(tool.what === 'jig' ? 'nounJig' : 'nounGauge').toLocaleLowerCase(lang()), have: Math.min(tool.have, tool.cost), need: tool.cost }), tool.have, tool.cost);
    else bar('barB', t('barNoTool'), 1, 1);
    // One suggestion: what it is, whom it is for, what it changes, what it costs.
    const o = vv.suggest, button = $('suggest');
    if (o) {
      const pay = o.have >= o.cost;
      put('suggestName', t('helperTag') + ' · ' + [offerName(o), offerFor(o)].filter(Boolean).join(' '));
      // A tap on the greyed card: its note says what is missing for two seconds, in the room the note already has
      // (the price beside the name keeps its width, so the name does not rewrap and the card keeps its height).
      const note = $('suggestNote'), missing = !pay && lacking('suggest');
      if (missing && !note.style.minHeight) note.style.minHeight = note.offsetHeight + 'px';
      if (!missing && note.style.minHeight) note.style.minHeight = '';
      put('suggestNote', missing ? short(o) : effect(o).join(' · '));
      put('suggestCost', pay ? t(o.cur, { n: o.cost }) : t(o.cur, { n: t('needMore', { have: o.have, cost: o.cost }) }));
      button.disabled = !pay || justSold('suggest');
      waitFill(button, !pay ? Math.min(1, o.have / o.cost) : justSold('suggest') ? (performance.now() - soldAt.get('suggest')) / 600 : undefined);
      button.dataset.lack = pay ? '' : String(o.cost - o.have);
      button.dataset.buy = offerId(o);
    } else {
      put('suggestName', t('nothingToBuy')); put('suggestNote', ''); put('suggestCost', '');
      $('suggestNote').style.minHeight = '';
      button.disabled = true;
      button.dataset.buy = '';
      waitFill(button);
    }
    if (st.stage === 2) {
      const l = st.lesson;
      put('lessonLine', l.crew >= 0 ? t('lessonLine', { district: districtName(l.site), was: l.was, now: l.now }) : t('lessonNone'));
      if (l.at !== lastLesson) {
        if (lastLesson >= 0 && l.crew >= 0) { $('lessonLine').classList.remove('fresh'); void $('lessonLine').offsetWidth; $('lessonLine').classList.add('fresh'); }
        lastLesson = l.at;
      }
    }
  });
}
function peopleTab() {
  const s = state, host = $('panel');
  const card = (name, ...lines) => host.append(make('div', { class: 'card' }, make('b', { text: name }), ...lines.map(text => (typeof text === 'string' ? make('small', { text }) : make('small', { class: 'more', text: text.more })))));
  const hands = s.crews.reduce((n, c) => n + c.w.length, 0), skilled = s.crews.reduce((n, c) => n + c.w.slice(1).filter(w => w.skill).length, 0);
  card(t('pMina'), { more: t('pMinaLine') }, t('pStd', { a: s.std[0], b: s.std[1], ...kinds() }), t('pHabit_' + s.habit),
    t('pOdd', { a: s.learn[1], b: s.learn[2], n: LESSONS }), { more: t('pHands', { n: hands - s.crews.length, m: skilled }) });
  if (s.stage >= 2) { card(t('pJo'), { more: t('pJoLine') }); host.lastChild.classList.add('aside'); }
  // What each crew can do, and what the bench changes about it.
  if (s.co && !s.late) {
    const foremen = gameView(s).co.shops;
    const trained = foremen.flatMap((shop, i) => !shop.foreman?.rule ? [] :
      [t('coShop', { n: i + 1 }) + ' · ' + t('helperStatus_' + shop.foreman.status) + ' · ' +
        t('helperForemanLast_' + (shop.foreman.last ?? 'none'))]);
    card(t('pRavi'), ...trained, { more: t('pRaviLine') }); host.lastChild.classList.add('aside');
    card(t('pLine'), t('pLineLine', { ...lineView(s.co).account, a: Math.round(s.co.shops[0].every / 1000), b: Math.round(s.co.shops[1].every / 1000), c: Math.round((s.co.shops[2] ?? s.co.shops[1]).every / 1000) }));
  }
  if (s.stage >= 1 && !s.late && !s.co) card(t('pCrews'), { more: t('pCrewHow') }, ...s.crews.map((c, i) => t('pCrewLine', { n: i + 1, tol: c.tol, flaw: flawRate(s, c).total })));
  card(t('pYou'), t('pYouLine', { n: s.hand.n, avg: average(), misses: s.hand.misses }));
  foot('chain', t('ledger'));
}

// Chapters 4 to 7 keep the round 1 rules: two kinds of order, a timer, a handoff.
function operation(v, rebuilt) {
  const s = state.late, L = v.late, i = s.stage, progress = t('progress' + i);
  art(SCENES[i], { lit: s.worlds, flight: L.leg === 'flight' });
  const dest = i === 6 ? t('destination', { name: t('world' + (s.worlds + 1)) }) : '';
  const chapter = t('chapter', { n: i + 1 }) + ' / ' + t('stage' + i);
  if (s.order) {
    section(chapter, t(s.order.choice + i), dest || t('workStory', { person: t('roleName' + i) }));
    meter(L.leg === 'work' ? t('timeLeft') : t(L.leg + 'Leg'), clock(L.eta), s.elapsed * 1000 - s.order.start, s.order.end - s.order.start);
    if (!rebuilt) return;
    const helped = s.order.support.reduce((sum, n) => sum + n, 0);
    const lines = [t('onArrival') + ' ' + lookupNumbers(s.order.gain, '+')];
    if (helped) lines.push(t('support', { n: helped }));
    facts(lines);
    if (i < 6) action('goBench', t('returnBench'), t('benchHelp', { n: 8 }), true);
    return;
  }
  const heading = L.canHandoff ? t('handoffReady', { who: t('delegate' + i) }) : t('stageTitle' + i);
  // The header changes books at the third handoff; the first company screen says so.
  const books = i === 3 && s.completed[3] === 0 && state.lit > 0;
  const next = L.canHandoff ? t('handoffTerms') : dest ? dest + ' ' + t('relayTrade') : t(books ? 'lateBooks' : 'stageStory' + i);
  section(chapter, heading, next);
  meter(progress, s.completed[i] + ' / ' + L.goal, s.completed[i], L.goal);
  if (!rebuilt) return;
  const involved = new Set(['a', 'b'].flatMap(key => [...Object.keys(L.options[key].cost), ...Object.keys(L.options[key].gain)]));
  facts([...involved].filter(key => Number.isFinite(s[key])).map(key => s[key] + ' ' + unit(key, s[key])));
  if (L.canHandoff) action('handoff', t('handoff' + i), null, true);
  for (const key of ['a', 'b']) {
    const offer = L.options[key];
    const cost = lookupNumbers(offer.cost, '−'), gain = lookupNumbers(offer.gain, '+');
    action(key, t(key + i), [clock(offer.seconds), cost, gain].filter(Boolean).join(' · '), !L.canHandoff && key === 'a', !L[key === 'a' ? 'canA' : 'canB']);
  }
}

// Chapter 5 on the trucks: the roads drawn above; below, one row a road (its name loads the whole road; each branch
// can be picked alone), then the one button that sends the truck. Every row keeps its height, picked or not.
function roadsTab(v, rebuilt) {
  const n = v.nw;
  drawRoads(n);
  const chapter = t('chapter', { n: 5 }) + ' / ' + t('stage4');
  section(chapter, t(n.done ? 'nwTitleDone' : 'nwTitle'), t(n.done ? 'nwStoryDone' : 'nwStory'));
  meter(t('nwMeter'), n.count + ' / ' + n.goal, n.count, n.goal);
  if (!rebuilt) return;
  const host = $('panel');
  host.hidden = false;
  for (let r = 0; r < 3; r++) {
    const row = make('div', { class: 'roadRow', id: 'nw-row-' + r });
    const open = n.branches.some(b => b.road === r && b.open);
    const head = make('button', { id: 'nw-r-' + r, type: 'button', class: 'cell road' }, make('b', { text: t('nwRoad', { n: r + 1 }) }), make('small'));
    head.disabled = !open || !n.home || n.done;
    row.append(head);
    const mine = n.branches.map((b, i) => i).filter(i => n.branches[i].road === r);
    for (const i of mine) {
      const b = n.branches[i];
      const cell = make('button', { id: 'nw-b-' + i, type: 'button', class: 'cell', 'aria-pressed': String(b.picked) }, make('b', { text: t('nwAt', { s: b.at }) }), make('small'));
      cell.disabled = !b.open || !n.home || n.done;
      row.append(cell);
    }
    host.append(row);
    live.push(vv => {
      const m = vv.nw, best = m.best?.road === r && m.home && !m.done;
      const waiting = m.branches.filter(b => b.road === r && b.open).reduce((sum, b) => sum + b.wait, 0);
      const note = !m.branches.some(b => b.road === r && b.open) ? t('nwShut', { n: ROAD_OPENS[r] }) : t('nwWaiting', { n: waiting });
      const small = head.querySelector('small');
      if (small.textContent !== note) small.textContent = note;
      head.dataset.best = String(best);
      for (const i of mine) {
        const b = m.branches[i], el = $('nw-b-' + i);
        if (!el) continue;
        const text = b.full ? t('nwFull', { n: b.wait }) : t('nwCrates', { n: b.wait });
        const sm = el.querySelector('small');
        if (sm.textContent !== text) sm.textContent = text;
        el.dataset.full = String(b.full);
        el.disabled = !b.open || !m.home || m.done || (!b.picked && (b.wait === 0 || m.trip.crates >= m.room));
      }
    });
  }
  if (v.canHandoff) action('handoff', t('handoff4'), t('nwHandoffNote', { n: n.trips }), true);
  else {
    const go = action('nwGo', t('nwGo'), '', true);
    live.push(vv => {
      const m = vv.nw, note = !m.home ? t('nwOut', { s: m.out }) : m.trip.crates ? t('nwGoNote', { n: m.trip.crates, room: m.room, s: m.trip.seconds, roads: m.trip.roads })
        : t('nwPickFirst');
      const small = go.querySelector('small') ?? go.appendChild(make('small'));
      if (small.textContent !== note) small.textContent = note;
      go.disabled = !m.home || m.trip.crates === 0;
    });
  }
}
const ROAD_OPENS = [0, 0, 80];
function drawRoads(n) {
  const svg = renderRoads(n, { theme: theme(), label: t('plate4'), names: [1, 2, 3].map(r => t('nwRoad', { n: r })) });
  if (svg !== artKey) { $('picture').innerHTML = svg; artKey = svg; }
  put('plateLabel', t('plate4'));
  put('plateNo', '05 / 07');
}

// Chapter 4, the Company: a line of workshops, a bench for samples, one standard.
const perSecond = n => (n / 1000).toLocaleString(lang(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const bandName = b => '±' + b;
const give = (shop, n) => Math.max(1, Math.round(shop.spread / 1000 / Math.sqrt(n)));
function chartOf(shop, i) {
  // The last twelve readings as dots about the mark. The shaded strip is the workshop's own ordinary scatter: a dot
  // outside it is a sign and is drawn so. Dots from before the last reset are hollow.
  const W = 240, H = 40, mid = H / 2, far = 26, y = r => mid - Math.max(-far, Math.min(far, r)) * (mid - 3) / far;
  const dots = shop.reads.map((r, k) => {
    const fresh = k >= shop.reads.length - shop.fresh;
    return `<circle cx="${10 + k * 20}" cy="${y(r).toFixed(1)}" r="3" class="${fresh ? (Math.abs(r) > shop.scatter ? 'new far' : 'new') : 'old'}"/>`;
  }).join('');
  const label = shop.reads.length ? t('coDots', { n: i + 1, list: shop.reads.map(signed).join(', '), band: bandName(shop.scatter) }) : t('coNoDots', { n: i + 1 });
  const hollow = shop.fresh < shop.reads.length ? ' ' + t('coHollow') : '';
  const svg = make('div', { class: 'chart', role: 'img', 'aria-label': label + hollow });
  svg.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="${y(shop.scatter).toFixed(1)}" width="${W}" height="${(y(-shop.scatter) - y(shop.scatter)).toFixed(1)}" class="ok"/><line x1="0" x2="${W}" y1="${mid}" y2="${mid}"/>${dots}</svg>`;
  return svg;
}
function lineTab(v) {
  const host = $('panel');
  if (options.get('chart') === 'on') {
    host.append(make('small', { class: 'chartKey', id: 'chartKey', text: t('coKey', { level: LEVEL, floor: FLOOR }) }));
  }
  v.co.shops.forEach((shop, i) => {
    const now = make('small', { class: 'now' }), check = make('small', { class: 'check' }), flag = make('span', { class: 'flag', id: 'co-flag-' + i });
    const seal = make('span', { class: 'foremanSeal', id: 'co-seal-' + i, role: 'img', text: ' ◆' });
    const [tighter, looser] = shop.doors;
    const cell = (id, name, off) => {
      const note = make('small');
      const button = make('button', { id, type: 'button', class: 'cell' }, make('b', { text: name }), note);
      button.disabled = off;
      return [button, note];
    };
    const [tight, tightNote] = cell('co-band-' + i + '-' + (tighter ?? 'x'), tighter === undefined ? t('coEdge') : t('coTighter', { band: bandName(tighter) }), tighter === undefined);
    const [loose, looseNote] = cell('co-band-' + i + '-' + (looser ?? 'x'), looser === undefined ? t('coNone') : looser === 0 ? t('coNone') : t('coLooser', { band: bandName(looser) }), looser === undefined);
    const [pull, pullNote] = cell('co-pull-' + i, t('coPull'), false);
    host.append(make('div', { class: 'shopRow', id: 'shop-' + i },
      make('div', { class: 'shopHead' }, make('b', {}, t('coShop', { n: i + 1 }), flag, seal), check), now,
      options.get('chart') === 'on' ? chartOf(shop, i) : null,
      make('div', { class: 'shopKeys' }, tight, loose, pull)));
    live.push(vv => {
      // The forecast is in the row's own unit and window: good a second, and how many of 40 made would come back.
      const sh = vv.co.shops[i], would = b => { const o = sh.bands.find(x => x.band === b); return o ? t('coWould', { rate: perSecond(o.rate), back: o.of40 }) : t(vv.co.lateComebacks ? 'coWaitingReport' : 'coWouldWait'); };
      const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
      set(check, sh.band ? t('coCheck', { band: bandName(sh.band) }) : t('coCheck0'));
      const counts = { rate: perSecond(sh.rate), back: sh.batch[1], good: sh.good };
      if (sh.stop > 0) set(now, t('coStopped', { n: sh.stop }));
      else if (sh.rework > 0) set(now, t('coRework', { n: sh.rework }));
      else if (vv.co.lateComebacks) set(now, t(sh.proved ? 'coReported' : 'coWaitingReport', counts));
      else set(now, !sh.proved ? t('coSince', { made: sh.since[0], back: sh.since[1] }) : t(sh.failure === 'thin' ? 'coNowThin' : 'coNow', counts));
      // The row's flag is read from the one list Jo, the card and the tabs' badges read (company.js `words`).
      set(flag, lineWords(vv.co, t, perSecond).rows[i]);
      const rule = sh.foreman?.rule;
      seal.hidden = !rule;
      if (rule) {
        const label = [t('helperSeal'), t('helperStatus_' + sh.foreman.status), t('helperRule_' + rule)].join(' · ');
        seal.setAttribute('aria-label', label);
        seal.title = label;
      }
      $('shop-' + i).dataset.need = sh.need ?? '';
      set(tightNote, tighter === undefined ? '' : would(tighter));
      set(looseNote, looser === undefined ? '' : would(looser));
      set(pullNote, vv.co.room > 0 ? t('coPullNote') : t('coTrayFull'));
      pull.disabled = vv.co.room <= 0;
    });
  });
  // under the rows, its room always kept: a note that comes and goes must not move a button
  if (options.get('chart') === 'on') { const note = make('small', { class: 'coNote', text: t('coHollow') }); if (!v.co.shops.some(shop => shop.fresh < shop.reads.length)) note.style.visibility = 'hidden'; host.append(note); }
}
// The picture over the Company's bench is the Company's own: the three run charts, the workshop on the gauge marked.
function coPlate(v) {
  const on = v.co.at?.shop ?? coShown;
  const rows = v.co.shops.map((shop, i) => make('div', { class: 'plateRow' + (i === on ? ' on' : '') }, make('b', { text: String(i + 1) }), chartOf(shop, i)));
  $('picture').replaceChildren(make('div', { class: 'coPlate' }, ...rows));
  artKey = '';
  const hollow = v.co.shops.some(shop => shop.fresh < shop.reads.length);
  $('plateLabel').dataset.hollow = String(hollow);
  put('plateLabel', hollow ? t('coHollow') : t('plateReads'));
  put('plateNo', '04 / 07');
}
function coBench(v, rebuilt) {
  const co = v.co, at = co.at, kicker = t('tabBench');
  const shown = !at && coShown >= 0 ? co.shops[coShown]?.proposal : null;
  if (at) {
    section(kicker, t('coBenchTitle', { n: at.shop + 1 }), t(at.stale ? 'coBenchOld' : 'coBenchAsk', { n: at.shop + 1 }));
    $('instrument').hidden = false;
    $('gauge').disabled = false;
    if (document.activeElement !== $('gauge') || $('gauge').valueAsNumber !== at.gauge) $('gauge').value = at.gauge;
    const reading = signed(at.gauge - 50);
    put('gaugeValue', reading);
    if ($('gauge').getAttribute('aria-valuetext') !== reading) $('gauge').setAttribute('aria-valuetext', reading);
    const place = n => 'calc(11px + (100% - 22px) * ' + Math.max(0, Math.min(100, n)) / 100 + ')';
    $('target').style.left = place(50);
    $('band').style.left = place(50 - 12);
    $('band').style.width = 'calc((100% - 22px) * ' + 24 / 100 + ')';
    $('aim').hidden = false;
    $('aim').style.left = place(50 + at.off);
    $('rest').hidden = true;
    if (rebuilt) { action('coRead', t('coRead'), t('coReadNote'), true); action('coBackAt', t('coBackAt')); }
    // The note keeps its line when it has nothing to say, so the button does not move under the finger.
    const button = $('coRead'), note = button.querySelector('small'), text = at.moved ? '\u00a0' : t('coReadNote');
    button.setAttribute('aria-disabled', String(!at.moved));
    if (note.textContent !== text) note.textContent = text;
    return;
  }
  if (!rebuilt) return;
  // The table for one workshop: what its dots say and which button comes first are read from the one list
  // (company.js `table`), and the table is drawn again whenever either changes.
  const on = shown ? lineTable(co, coShown) : null;
  if (on) {
    const shop = state.co.shops[coShown], n = coShown + 1, plan = on.plan;
    const vars = on.door === 0 ? { ...on.vars, to: t('coDoorNone') } : on.vars;
    const verdict = t('coProp_' + on.key, vars);
    section(kicker, t('coPropTitle', { n, k: co.shops[coShown].fresh }), plan.shift ? verdict + ' ' + t('coUncertainty', on.vars) : verdict);
    // The same buttons, in the same order; which comes first changes with what the list says.
    const waiting = co.shops[coShown].waiting > 0, canMore = co.room > 0 || waiting;
    action('coMore', t(waiting ? 'coMoreWaiting' : 'coMore', { n }), !canMore ? t('coTrayFull') : on.wait ? t('coMoreWait', { k: SURE - plan.got }) : t('coMoreNote', { give: give(shop, plan.n + 1) }), on.first === 'more', !canMore);
    if (on.first === 'door') action('coDoor', t('coDoor', vars), t('coDoorNote'), true, false, $('lead'));
    if (plan.shift === 0) action('coSet', t('coOnMark'), t('coOnMarkNote'), false, true);
    else action('coSet', t('coSet', { shift: signed(-plan.shift) }), t('coSetNote', { give: plan.give, stop: STOP }), on.first === 'set');
    action('coLeave', t('coLeave'), t('coLeaveNote', { k: co.shops[coShown].fresh }), on.first === 'leave');
    return;
  }
  section(kicker, t('coBenchNone'), t(co.tray.length ? 'coBenchTray' : 'coBenchNoneStory'));
  if (co.tray.length) coTrayRows(co, coSlots);
  action('toLine', t('coToLine'));
}
function coTrayRows(co, slots) {
  for (let slot = 0; slot < TRAY; slot++) {
    const unit = co.tray[slots.indexOf(slot)];
    if (!unit) {
      $('actions').append(make('div', { class: 'trayRow empty', 'aria-hidden': 'true' }));
      continue;
    }
    const take = make('button', { id: 'co-unit-' + slot, type: 'button', class: 'cell' + (unit.stale ? ' struck' : '') }, make('b', { text: t(unit.stale ? 'coUnitOld' : 'coUnit', { n: unit.shop + 1 }) }));
    take.disabled = unit.stale;
    $('actions').append(make('div', { class: 'trayRow' }, take, make('button', { id: 'co-back-' + slot, type: 'button', class: 'cell', text: t('coBack') })));
  }
}
function coStrip() {
  $('strip').hidden = false;
  $('strip').dataset.stage = '3';
  $('stripCrews').replaceChildren();
  $('stripCrews').hidden = true;
  $('lessonLine').hidden = true;
  $('barB').hidden = false;
  $('suggest').hidden = false;
  const bar = (id, text, have, need) => {
    put(id + 'Text', text);
    $(id + 'Fill').max = Math.max(1, need);
    $(id + 'Fill').value = Math.max(0, Math.min(need, have));
    $(id + 'Fill').setAttribute('aria-label', text);
  };
  live.push(vv => {
    const co = vv.co, n = Math.floor(co.count / 1000), m = co.goal / 1000;
    bar('barA', co.done ? handoffStatus(co, t) : t('coGoal', { n, m, rate: perSecond(co.rate) }), n, m);
    const held = co.tray.length + (co.at ? 1 : 0);
    bar('barB', t('coTray', { n: held, m: TRAY }), held, TRAY);
    // The card and the badges are read from the one list (company.js `words`): the page prints them and decides nothing.
    const said4 = lineWords(co, t, perSecond), button = $('suggest');
    $('coLineNote').hidden = tab !== 'work';
    put('coLineNote', t(said4.card.optional ? 'coOptionalBadge' : 'coPriority'));
    put('suggestName', said4.card.name); put('suggestNote', said4.card.note); put('suggestCost', said4.card.act ? '→' : '');
    button.disabled = !said4.card.act;
    button.dataset.buy = '';
    button.dataset.co = said4.card.act;
    button.dataset.why = said4.card.why;
    button.dataset.optional = String(said4.card.optional);
    // One badge is lit: on the tab where the first thing on the list is done.
    for (const [id, tabId, key, name] of [['workBadge', 'tab-work', 'tabLine', 'work'], ['benchBadge', 'tab-bench', 'tabBench', 'bench']]) {
      const k = said4.badge.tab === name ? said4.badge.n : 0;
      $(id).hidden = k === 0;
      put(id, String(k));
      const label = k ? t(key) + ' · ' + t(name === 'bench' ? 'badgeSamples' : 'badgeDecisions', { n: k })
        : name === 'bench' && co.at ? t(key) + ' · ' + t('sampleOnGauge') : t(key);
      if ($(tabId).getAttribute('aria-label') !== label) $(tabId).setAttribute('aria-label', label);
    }
  });
}
function coSuggest() {
  const [what, shop, band] = ($('suggest').dataset.co || '').split('-');
  if (what === 'handoff') return doAction('handoff');
  if (what === 'pull') return doAction('pull', Number(shop));
  if (what === 'set') {
    const i = Number(shop);
    if (state.co.shops[i]?.foreman?.rule && options.get('foreman') === 'on') {
      tab = 'bench'; artKey = ''; coShown = i; rec.event('tab', { to: tab });
      return render(true);
    }
    coShown = -1;
    return doAction('set', i);
  }
  if (what === 'band') return doAction('band', Number(shop), Number(band));
  if (what === 'read' || what === 'take') {
    tab = 'bench'; artKey = ''; coShown = -1; rec.event('tab', { to: tab });
    render(true);
    return what === 'take' ? doAction('take', Number(shop)) : null;
  }
  return null;
}

function hud(v) {
  const s = state, late = s.late;
  $('chipLit').hidden = Boolean(late);
  if (!late) put('hudLit', v.done + '/' + v.total);
  put('capLit', t('capLit'));
  $('chipRate').hidden = Boolean(late);
  put('hudRate', String(v.rate >= 10 ? Math.round(v.rate) : v.rate));
  put('hudCoins', String(late ? late.cash : s.coins));
  { const cap = $('chipCoins').querySelector('small'), text = late ? unit('cash', 2) : t('capCoins'); if (cap.textContent !== text) cap.textContent = text; }
  put('hudParts', String(late ? late.parts : s.salvage));
  put('hudTrust', String(late ? late.trust : s.trust));
  // The Bench badge counts every unit that waits there: flagged ones, returns that teach, and one left open on the bench.
  const waits = late ? v.piled : benchWaits(v);
  $('benchBadge').hidden = waits === 0;
  put('benchBadge', String(waits));
  const idle = v.route ? 1 : v.sendable.length;
  $('workBadge').hidden = idle === 0;
  put('workBadge', String(idle));
  // The badge is not part of the tab's name: a screen reader hears "Bench, 3 waiting".
  for (const [id, key, n] of [['tab-bench', 'tabBench', waits], ['tab-work', 'tabWork', idle]]) {
    const name = n ? t(key) + ' · ' + t(id === 'tab-bench' ? 'badgeBench' : v.route ? 'badgeDecisions' : 'badgeCrews', { n }) : t(key);
    if ($(id).getAttribute('aria-label') !== name) $(id).setAttribute('aria-label', name);
  }
}
const JO_KINDS = ['handoff', 'read', 'take', 'set', 'door', 'better', 'sign', 'new', 'held', 'back', 'backEarly', 'thin', 'proving', 'routine', 'none'];
function voice(v) {
  let said = state.said;
  // On the line Jo is one of the four voices: company.js decides whether she repeats what just happened (only when
  // it is about the workshop on screen) or says where that workshop stands.
  let standing = null;
  if (state.co && !state.late) {
    const said4 = lineWords(v.co, t, perSecond, coShown, state.t - said.at <= SAID_FOR ? said : null);
    if (said4.jo !== null) {
      standing = said4.jo;
      said = { k: 'jo', a: 0, at: -2 - JO_KINDS.indexOf(said4.kind) * 10 - said4.item.shop };
    }
  }
  // Lessons in the town are watched by crews, and the line names them.
  // (A save from before 2.2.0 carries no crews in that line; it keeps the plain one.)
  const mask = Math.floor(said.a / 10);
  const town = state.stage === 2 && (said.k === 'learned' || said.k === 'lessonOdd') && mask > 0;
  const key = 'say_' + said.k + (town ? 'Town' : '');
  const names = [0, 1, 2, 3].filter(i => mask & (1 << i)).map(i => String(i + 1));
  const crews = names.length > 1 ? names.slice(0, -1).join(', ') + ' ' + t('and') + ' ' + names[names.length - 1] : names[0] ?? '';
  const auto = said.k === 'autoSent';
  const verdict = ['coHelped', 'coHurt', 'coSame', 'coShort'].includes(said.k);
  const line = t(key, { a: said.a, crew: auto ? Math.floor(said.a / 100) : Math.floor(said.a / (verdict ? 10000 : 1000)), tol: said.a % 1000, crews,
    shift: signed(said.a % 1000 - 500), now: Math.floor(said.a / 100) % 100, was: said.a % 100, level: LEVEL, floor: FLOOR,
    lead: t(state.stage >= 2 ? 'leadTown' : 'leadStreet'), district: auto ? t('d' + said.a % 100) : said.a >= 1 && said.a <= 8 ? t('d' + said.a) : '', who: t('roleName' + Math.min(6, Math.max(0, said.a))) });
  const atBench = state.stage === 0 || tab === 'bench';
  // A line that belongs to the bench is not shown on the other tabs: there it has had its time at once.
  let stale = !standing && state.stage > 0 && (state.t - said.at > SAID_FOR || (!atBench && BENCH_SAID.has(said.k)));
  // In the street and the town a quote that has had its time gives the slot to the one thing that waits, if any.
  if (stale && (state.stage === 1 || state.stage === 2) && !state.late && !state.co && screen === 'play') {
    const o = v.suggest;
    standing = v.canHandoff ? t('standHandoff') : v.route ? t('standRoute') : benchWaits(v) > 0 && tab !== 'bench' ? t('standBench', { n: benchWaits(v) })
      : o && tab !== 'shop' ? t('standGrow', { name: offerName(o), cost: t(o.cur, { n: o.cost }) }) : null;
    if (standing) { stale = false; said = { k: 'stand', a: 0, at: -1 }; }
  }
  // On the roads a quote that has had its time gives the slot to the road that would come home fastest.
  if (stale && v.nw && screen === 'play' && !v.nw.done) {
    const best = v.nw.best;
    standing = !v.nw.home ? t('standNwOut', { s: v.nw.out }) : best ? t('standNwBest', { n: best.road + 1, c: best.crates, s: best.seconds }) : t('standNwWait');
    stale = false; said = { k: 'stand', a: 0, at: -1 };
  }
  const shownLine = standing ?? line;
  const show = shownLine !== key && screen === 'play' && !state.solo && !stale && (atBench || !BENCH_SAID.has(said.k));
  // The slot has one height on every screen, speaking or not, so nothing below it ever moves.
  // A line too long for the slot is set smaller until it fits.
  const slot = $('voice');
  slot.hidden = false;
  slot.dataset.quiet = String(!show);
  slot.dataset.jo = standing ? 'standing' : said.k;
  const text = show ? shownLine : '', fit = text + '|' + innerWidth + 'x' + innerHeight + '|' + document.body.dataset.view;
  if (slot.dataset.fit !== fit) {
    slot.dataset.fit = fit;
    const inner = make('span', { text });
    slot.replaceChildren(inner);
    let size = parseFloat(getComputedStyle(slot).fontSize);
    for (let i = 0; i < 6 && slot.scrollHeight > slot.clientHeight + 1; i++) { size -= 0.5; inner.style.fontSize = size + 'px'; }
  }
  if (!show) return;
  if (said.at !== lastSaid) {
    if (lastSaid >= 0) { $('voice').classList.remove('fresh'); void $('voice').offsetWidth; $('voice').classList.add('fresh'); }
    lastSaid = said.at;
  }
}
function showAway() {
  const note = awayNote, box = $('awayDialog');
  if (!note || box.open || $('optionsDialog').open || $('storyDialog').open || screen !== 'play') return;
  const lines = [t('awayTime', { time: span(note.seconds) })];
  if (note.lit || note.coins || note.salvage || note.trust) lines.push(t('awayLine', { lit: note.lit, coins: note.coins, parts: note.salvage, trust: note.trust }));
  if (note.made) lines.push(t('awayMade', { n: note.made }));
  if (note.crates) lines.push(t('awayCrates', { n: note.crates }));
  if (note.hold >= 0) lines.push(t('awayHold', { n: note.hold + 1 }));
  if (note.flagged) lines.push(t('awayFlag', { n: note.flagged }));
  if (note.orders) lines.push(t('awayOrders', { n: note.orders }));
  const moved = Object.entries(note.late);
  if (moved.length) lines.push(t('awayLate') + ' ' + moved.map(([key, n]) => (n > 0 ? '+' : '−') + Math.abs(n) + ' ' + unit(key, Math.abs(n))).join(' · ') + '.');
  if (note.running) lines.push(t('awayRunning'));
  if (note.waiting.length) lines.push(t('awayWait') + ' ' + note.waiting.map(w => t('wait_' + w)).join(', ') + '.');
  lines.push(t('awayNothing'));
  $('awayBody').replaceChildren(...lines.map(text => make('p', { text })));
  box.showModal();
}
// What the header and the ending call lit: the town's houses and, from the Company on, what its line delivered.
const litAll = s => s.lit + (s.co ? Math.floor(s.co.count / 1000) : 0);
// The chapter's account, read before the line is handed over: the three lines the ledger keeps, and what Jo makes of them.
let accountAt = -1e9;
function accountLines() {
  const a = lineAccount(lineView(state.co));
  return t('accLines', { ...a, needed: a.sets - a.spare }).split('\n');
}
function showAccount() {
  const box = $('accountDialog'), due = screen === 'play' && Boolean(state?.co?.closing) && !state.late;
  if (!due) { if (box.open) box.close(); return; }
  if (!box.open && (awayNote || $('optionsDialog').open || $('awayDialog').open || $('storyDialog').open)) return;
  // Its words are set on every draw (the language can change while it shows); it opens once.
  const line = lineView(state.co), a = lineAccount(line), lines = accountLines();
  if (!line.lateComebacks) lines.push(t('accCompare', a));
  lines.push(t('joEnd_' + a.jo, a));
  if ($('accountBody').dataset.is !== lines.join('|')) {
    $('accountBody').dataset.is = lines.join('|');
    $('accountBody').replaceChildren(...lines.map((text, i) => make('p', i === lines.length - 1 ? { class: 'jo', text } : { text })));
  }
  if (box.open) return;
  accountAt = performance.now();
  box.showModal();
}
// The card opens under the finger that asked for it: for 600 ms its button hands nothing over.
$('accountOk').onclick = () => { if (performance.now() - accountAt < 600) { rec.event('slip', { fresh: 2 }); return; } $('accountDialog').close(); doAction('handoff'); };
$('accountDialog').addEventListener('cancel', e => e.preventDefault());      // it is read, then handed over: there is no way round it
$('awayOk').onclick = () => { awayNote = null; $('awayDialog').close(); transaction(() => { tick(); render(true); }); };
$('awayDialog').addEventListener('cancel', () => { awayNote = null; });

// First visit: the theme is chosen on the cover, under Play, and can change later in Options.
function picker() {
  const label = make('span', { id: 'themeLabel', text: t('pickTheme') });
  const group = make('div', { class: 'themes', role: 'group', 'aria-labelledby': 'themeLabel' }, label);
  for (const id of THEME_IDS) group.append(make('button', { id: 'theme-' + id, type: 'button', 'aria-pressed': String(id === theme()), text: t(id) }));
  $('actions').append(group);
}
function helperCard(v) {
  if (!v || state.late || !state.journey) return null;
  const { stage, helpers } = state;
  const seen = state.journey.notices;
  const card = (id, title, vars, detail) => !Object.hasOwn(seen, id) ? { id, scene: SCENES[stage], title: t(title), text: t(title + 'Text', vars), detail } : null;
  if (stage === 1 || stage === 2) {
    if (helpers.manualBuys >= SHOP_PRACTICE) {
      const suggest = card('helperSuggest', 'helperSuggest', { n: SHOP_PRACTICE });
      if (suggest) return suggest;
    }
    if (stage === 2 && helpers.manualSends >= SEND_PRACTICE) {
      const send = card('helperDispatch', 'helperDispatch', { n: SEND_PRACTICE });
      if (send) return send;
    }
    if (v.helpers.autoBuy) return card('helperAutoBuy', 'helperAutoBuy', { n: SUGGEST_PRACTICE });
  }
  if (v.co) for (const [i, shop] of v.co.shops.entries()) {
    if (!shop.foreman?.rule) continue;
    const trained = card('helperForeman' + i, 'helperForeman', { n: FOREMAN_READS, shop: t('coShop', { n: i + 1 }) }, t('helperRule_' + shop.foreman.rule));
    if (trained) return trained;
  }
  return null;
}
function cardsFor(kind, stage) {
  const record = state.journey?.chapters[kind === 'finish' ? stage : stage - 1];
  const cards = chapterCards(kind, stage, record, t, lang(), Boolean(state.nw?.on));
  if (stage === 3 && state.co?.shops[0].returns) {
    const arrival = cards.at(-1);
    arrival.detail = [arrival.detail, t('coLateReturns')].filter(Boolean).join(' ');
  }
  return cards;
}
function replayCards() {
  const cards = cardsFor('opening', 0);
  for (let stage = 0; stage < state.stage; stage++) if (state.journey.chapters[stage]) cards.push(...cardsFor('handoff', stage + 1));
  if (state.done && state.journey.chapters[6]) cards.push(...cardsFor('finish', 6));
  else if (state.stage > 0 && !state.journey.chapters[state.stage - 1]) cards.push(...cardsFor('catchup', state.stage));
  return cards;
}
function showStory(v) {
  const box = $('storyDialog'), journey = state?.journey;
  if (!journey || (screen === 'menu' && !replay) || $('optionsDialog').open || $('awayDialog').open || $('accountDialog').open) {
    if (box.open) box.close();
    return;
  }
  const pending = journey.card, helper = !pending && !replay && screen === 'play' ? helperCard(v) : null;
  const page = replay ? replay.page : pending?.page ?? 0;
  const cards = replay ? replayCards() : pending ? cardsFor(pending.kind, pending.stage) : helper ? [helper] : [];
  const card = cards[page];
  if (!card) {
    if (box.open) box.close();
    storyKey = ''; shownStory = null;
    return;
  }
  shownStory = { replay: Boolean(replay), pending, helper: helper?.id };
  const key = JSON.stringify([card, page, cards.length, theme(), options.get('look')]);
  if (key !== storyKey) {
    storyKey = key;
    $('cardImage').innerHTML = renderArt({ scene: card.scene, theme: theme(), look: options.get('look'), lit: card.scene === 'planets' ? state.late?.worlds : 0 });
    put('cardTitle', card.title);
    put('cardStory', card.text);
    put('cardDetail', card.detail || '');
    put('cardNumber', cards.length > 1 ? (page + 1) + ' / ' + cards.length : '');
    put('cardNext', t(page + 1 < cards.length ? 'storyNext' : 'storyDone'));
    $('cardImage').classList.remove('newCard');
    void $('cardImage').offsetWidth;
    $('cardImage').classList.add('newCard');
    if (box.open) $('cardNext').focus({ preventScroll: true });
  }
  if (!box.open) { box.showModal(); $('cardNext').focus({ preventScroll: true }); }
}
function stepStory(skip) {
  if (!shownStory) return;
  if (shownStory.replay) {
    if (skip || replay.page + 1 >= replayCards().length) replay = null;
    else replay.page++;
    if (!replay && $('storyDialog').open) $('storyDialog').close();
    return render(true);
  }
  const { pending, helper } = shownStory;
  return transaction(() => {
    const card = state?.journey?.card;
    if (pending && card?.kind === pending.kind && card.stage === pending.stage && card.page === pending.page) {
      state = act(state, skip ? 'story-skip' : 'story-next');
      store();
    } else if (helper && !card && !state.journey.notices[helper]) {
      state = act(state, 'notice', helper);
      store();
    }
    render(true);
    showAway();
  });
}
$('cardNext').onclick = () => stepStory(false);
$('cardImage').onclick = () => stepStory(false);
$('cardSkip').onclick = () => stepStory(true);
$('storyDialog').addEventListener('cancel', e => { e.preventDefault(); stepStory(true); });

function printGoal(v) {
  const goal = storyGoal(state, v, t), notSeen = key => !state.journey?.notices[key];
  const tip = v.nw ? (v.nw.home && !v.nw.done && state.nw.trips === 0 ? 'pointerRoads' : null)
    : state.late ? (!state.late.order && !v.canHandoff ? state.stage === 6 ? 'pointerLaunch' : 'pointerOrder' : null)
    : v.co ? v.co.at ? 'pointerRead' : tab === 'work' && state.co.pulls === 0 ? 'pointerLine' : null
    : state.stage === 2 && v.sendable.length ? 'pointerSend'
    : state.stage > 0 && tab !== 'bench' && benchWaits(v) ? 'pointerBench'
    : state.stage > 0 && tab !== 'shop' && v.offers.some(o => o.have >= o.cost) ? 'pointerGrow' : null;
  const nextPointer = tip && notSeen(tip) ? tip : null;
  if (pointer !== nextPointer) {
    pointer = nextPointer;
    $('goal').dataset.pointer = String(Boolean(pointer));
  }
  let now = goal.now;
  if (tab === 'bench' && !v.co && !v.canHandoff) {
    const phase = state.bench.phase;
    now = t(v.lockEta > 0 ? 'goalSettling' : phase === 'open' ? 'goalFit'
      : v.source ? phase === 'lit' ? 'goalNextFit' : 'goalOpen' : 'toWork');
  }
  if (tab === 'bench' && v.co && !v.co.at && coShown >= 0) {
    const review = lineTable(v.co, coShown);
    if (review) now = t(review.first === 'door' ? 'helperBandChoice' : review.first === 'set' ? 'helperResetRule'
      : review.first === 'leave' ? 'coLeave' : 'coMore', { n: coShown + 1 });
  }
  put('goalNow', pointer ? t(pointer) : now);
  const training = tab === 'bench' && v.co && (v.co.at?.shop ?? coShown) >= 0 ? v.co.shops[v.co.at?.shop ?? coShown] : null;
  const rule = training?.foreman?.rule;
  put('goalWhy', rule ? t('helperRule_' + rule) : training ? t('helperForemanProgress',
    { n: training.foreman?.count ?? 0, m: FOREMAN_READS }) : goal.why);
  put('goalNext', goal.next);
  put('goalCount', t('goalProgress', { n: number(goal.value), m: number(goal.max) }));
  $('goalFill').max = goal.max || 1;
  $('goalFill').value = goal.value;
  const streak = (state.stage === 0 || tab === 'bench') && !v.co && state.journey?.streak;
  const stamp = $('streakStamp'), words = streak ? t('perfectStreak', { n: streak }) : '';
  stamp.hidden = !streak;
  if (stamp.textContent !== words) {
    stamp.classList.remove('fresh');
    put('streakStamp', words);
    void stamp.offsetWidth;
    if (streak) stamp.classList.add('fresh');
  }
}
function seenControl(key) {
  if (!key || state.journey?.notices[key]) return;
  state = act(state, 'notice', key);
}
function render(force = false) {
  const v = state && gameView(state);
  const s = state;
  const managing = screen === 'play' && s.stage > 0 && !readingLedger;
  if (managing && s.stage >= 3 && tab === 'shop') tab = 'work';
  const co = screen === 'play' && Boolean(s.co) && !s.late && !readingLedger;      // the Company's own screens
  const onBench = screen === 'play' && !co && (s.stage === 0 || (managing && tab === 'bench'));
  const signature = [screen, lang(), theme(), options.get('look'), tab, readingLedger, s?.stage, s?.done, s?.benchN, s?.bench.phase,
    s?.bench.failed, s?.bench.src, s?.coach?.unit, s?.coach?.step, s?.solo?.phase, s?.coachDone, s?.crews.map(c => c.hands).join(','),
    s?.jig, s?.gauge, s?.method, s?.policy, pickCrew, v?.canHandoff, v && benchWaits(v) > 0, v?.route?.crew, v?.route?.sites[0], v?.source?.src, lastFit,
    s?.late?.order?.start, s?.late?.completed.join(','), s?.late?.worlds, s?.hand.n, s?.bench.moved, v?.canSkip, v?.wear, v?.discount, v?.source?.teach,
    s?.crews.map(c => c.tol).join(','), s && TOWN.filter(site => isOpen(s, site)).length, v && v.pile[1] + v.pile[2] > 0, s?.crews[0]?.w.length,
    v?.offers?.map(o => o.rate.join('>') + '/' + o.back.join('>')).join(','), v?.turn && tab === 'shop' && v.turn.method.join('>') + v.turn.policy.join('>'),
    managing && Object.keys(HELPER_OPTIONS).map(key => options.get(key)).join(','),
    s?.journey?.streak, Boolean(queuedFit),
    co && [coShown, options.get('chart'), s.co.readsN, s.co.sets, s.co.changes,
      s.co.tray.map(unit => [unit.shop, unit.epoch, unit.off].join(':')).join(' '), s.co.at?.shop, s.co.at && v.co.at.stale,
      s.co.shops.map((shop, i) => [shop.band, shop.epoch, ...v.co.shops[i].doors, tab === 'people' && v.co.shops[i].foreman?.status].join(':')).join(','), v.co.done, v.co.canHandoff,
      tab === 'bench' && coShown >= 0 && !s.co.at ? JSON.stringify(lineTable(v.co, coShown)) : ''].join(','),
    v?.nw && [v.nw.home, v.nw.done, v.nw.room, v.nw.roadsOpen, v.nw.branches.map(b => b.picked ? 1 : 0).join('')].join(','), v?.rules5].join('|');
  if (pressed()) { if (force || pressDue || signature !== lastPage) { pressDue = true; return; } }
  else if (pressDue) { pressDue = false; force = true; }
  const changed = force || signature !== lastPage;
  const focused = changed ? document.activeElement?.id : null;
  if (changed) {
    lastPage = signature;
    live = [];
    for (const id of ['actions', 'lead', 'facts', 'playFoot', 'panel']) $(id).replaceChildren();
    for (const id of ['facts', 'instrument', 'playFoot', 'status', 'ledger', 'panel', 'strip']) $(id).hidden = true;
    $('menuLinks').hidden = screen !== 'menu' && screen !== 'finish';
    $('recording').hidden = screen !== 'menu';
    $('hud').hidden = !managing || co || Boolean(v?.nw);
    $('tabs').hidden = !managing;
    $('goal').hidden = screen !== 'play' || readingLedger;
    $('streakStamp').hidden = true;
    $('tab-shop').hidden = !managing || s.stage >= 3;
    for (const name of ['work', 'bench', 'shop', 'people']) $('tab-' + name).setAttribute('aria-pressed', String(tab === name));
    document.body.dataset.screen = screen;
    document.body.dataset.mode = managing ? 'manage' : onBench ? 'bench' : 'page';
    document.body.dataset.tab = managing ? tab : '';
    document.body.dataset.stage = String(s?.stage ?? 0);
    // Chapters 1 to 3 use the whole phone: the words above, the controls and the standing strip at the bottom.
    const fill = screen === 'play' && (s.stage <= 2 || co) && !readingLedger;
    document.body.dataset.co = String(co);
    document.body.dataset.nw = String(Boolean(screen === 'play' && v?.nw));
    $('tab-work').firstElementChild.textContent = t(co ? 'tabLine' : 'tabWork');
    if (co) { syncTray(s.co.tray); waitFill($('suggest')); }
    else { delete $('suggest').dataset.co; coShown = -1; syncTray([]); }
    document.body.dataset.fill = String(fill);
    const sub = !fill ? '' : co ? tab : onBench ? (s.solo || (s.coach && s.coach.step < 3) ? 'watch' : 'bench') : tab === 'work' && s.stage === 2 && pickCrew >= 0 ? 'send' : tab;
    document.body.dataset.view = [screen, s?.stage ?? 0, sub].join('/');
    document.body.dataset.look = options.get('look');
    document.body.dataset.theme = theme();
  }
  showStory(v);
  if (screen === 'menu') {
    if (!changed) return;
    $('voice').hidden = true;
    art('title');
    section(t('titleKicker'), t('title'), t(blocked ? 'keptAside' : migrated ? 'migrated' : 'titleStory'));
    action('play', t(blocked ? 'startAgain' : state?.done ? 'ledger' : state ? 'continue' : 'play'), null, true);
    if (!state) picker();
    $('playFoot').hidden = false;
    $('playFoot').append(make('small', { id: 'buildFoot', class: 'build', text: t('build', { v: BUILD }) }));
    return;
  }
  if (screen === 'finish' || readingLedger) {
    if (!changed) return;
    $('voice').hidden = true;
    const finished = screen === 'finish';
    art(finished ? 'finish' : SCENES[s.stage], { lit: s.late?.worlds ?? s.lit });
    section(t('ledger'), t(finished ? 'finishTitle' : 'chain'), finished ? t('finishStory') : '');
    ledger(finished);
    if (!finished) foot('role', t('returnRole'));
    return;
  }
  if (managing && !co && !v.nw) hud(v);
  printGoal(v);
  voice(v);
  if (changed && s.stage <= 2) strip(v);
  if (changed && co) coStrip();
  if (co) {
    if (tab !== 'bench') art('company', { lit: 0 });
    else if (changed) coPlate(v);
    if (tab === 'bench') coBench(v, changed);
    else if (changed) {
      section(t('chapter', { n: 4 }) + ' / ' + t('stage3'), '', '');
      $('panel').hidden = false;
      if (tab === 'work') lineTab(v); else peopleTab();
    }
  } else if (onBench) board(v, changed);
  else if (v.nw && tab === 'work') roadsTab(v, changed);
  else if (s.late && tab === 'work') operation(v, changed);
  else {
    if (s.late) art(SCENES[s.stage], { lit: s.late.worlds }); else drawMap(v);
    if (changed) {
      const chapter = t('chapter', { n: s.stage + 1 }) + ' / ' + t('stage' + s.stage);
      section(chapter, '', '');
      $('panel').hidden = false;
      if (tab === 'work') workTab(v); else if (tab === 'shop') shopTab(v); else peopleTab();
    }
  }
  for (const update of live) update(v);
  if (focused && $(focused) && document.activeElement === document.body) $(focused).focus({ preventScroll: true });
  mark();
  showAccount();
  if (changed) {
    const target = $('open');
    if (target) document.documentElement.style.setProperty('--hint-x', (target.getBoundingClientRect().left + target.offsetWidth / 2) + 'px');
  }
  // What a screen reader hears is what is on the screen now: the heading, the line under it, and who is speaking.
  const spoken = [$('heading').textContent, $('story').textContent, $('voice').textContent].map(text => text.trim()).filter(Boolean).join(' ');
  if (spoken !== lastSpoken) { lastSpoken = spoken; $('spoken').textContent = spoken; }
  if (queuedFit && onBench && s.stage === queuedFit.stage && s.benchN === queuedFit.n && s.bench.phase === 'lit' && !document.hidden) {
    queuedFit = null;
    chain = false;
    if (!v.canHandoff) nextUnit(s.bench.quality, true);
    return;
  }
  // The player's last test asked for the next unit: when this one has held, it is put away and the next one opened.
  // After a test the next flagged or returned unit comes to the gauge by itself. A plain unit waits for the button.
  if (chain && onBench && s.stage > 0 && s.bench.phase === 'lit' && !document.hidden) { chain = false; if (flagged(v) && !v.canHandoff) nextUnit(s.bench.quality); }
}
// Put the tested unit away and open the next one that waits, as one step.
const flagged = v => v.source?.src === 'pile' || v.source?.src === 'back';
const nextOrClose = () => doAction('next').then(() => (state && screen === 'play' && state.bench.phase === 'closed' && flagged(view(state)) ? doAction('open') : null));
function nextUnit(quality, requested = false) {
  return doAction('next').then(() => {
    if (!state || screen !== 'play' || state.bench.phase !== 'closed') return null;
    const v = view(state);
    // A crew can take the last flagged unit while this one is put away: a plain unit is never opened by the chain.
    if (!v.source || v.canHandoff || (state.stage > 0 && !requested && !flagged(v))) { lastFit = null; return render(true); }
    lastFit = state.stage > 0 ? quality : null;
    return doAction('open');
  });
}
function refreshWords() {
  apply();
  langLabel($('language'), lang());
  const hintLabel = document.querySelector('.kit-hint .label');
  if (hintLabel) hintLabel.textContent = t('open');
  document.title = t('title');
  $('resume').textContent = t('close');      // the work does not stop while Options is open, so the button does not say Resume
  $('buildLine').textContent = t('build', { v: BUILD });
}
function settingChanged(id, value, from) {
  if (screen === 'play' && Object.hasOwn(HELPER_OPTIONS, id)) {
    // Credit time before this click at the old setting, even while Options has been open.
    const wall = Date.now(), before = { ...preferences(), [id]: from === 'on' };
    transaction(() => { if (at < wall) tick(wall, before); store(); });
  }
  // Chapter 5's rules switch at once for a run standing in chapter 5; either side keeps what was done under it.
  if (id === 'chapter5' && screen === 'play' && state?.stage === 4 && !state.done && (!state.nw || state.nw.on !== (value === 'roads'))) {
    const previous = state;
    transaction(() => { tick(); state = act(state, 'rules5', value, undefined, preferences()); report('rules5', value, undefined, previous); store(); });
  }
  if (id === 'theme') {
    setTheme(value);
    refreshWords();
    drawOptions();
    if (state && !migrated) transaction(() => store());
  }
  artKey = '';
  render(true);
}
const settingLabels = { label: t, name: (_, value) => t(value) };
const drawOptions = options.panel($('settingRows'), { ...settingLabels, only: ['theme', 'look', 'sound', 'chime', 'chart', 'chapter5', 'comebackTiming'], onChange: settingChanged });
const drawHelpers = options.panel($('helperRows'), { ...settingLabels, only: [...Object.keys(HELPER_OPTIONS), 'masteryTour'], label: id => t(HELPER_OPTIONS[id] ?? id) });
// While a run stands in chapter 5, the setting shows the rules it is played on (a 2.4 save already into the round 1
// orders keeps them), so the row and the lab record say what is in play.
function syncRules5() {
  if (!state?.late || state.stage !== 4 || state.done) return;
  // Not yet stamped (a save from before 2.5.0): the stamp the first tick will make.
  const on = state.nw ? state.nw.on : !(state.late.completed[4] > 0 || state.late.order) && options.get('chapter5') !== 'round1';
  const playing = on ? 'roads' : 'round1';
  if (options.get('chapter5') !== playing) options.quiet(() => options.set('chapter5', playing));
}
function updateOptions() {
  drawHelpers();
  const unlocked = state ? gameView(state).helpers : {};
  const foreman = state?.co?.shops.some(shop => shop.foreman?.rule);
  for (const id of Object.keys(HELPER_OPTIONS)) $('helperRows').dataset[id] = String(Boolean(id === 'foreman' ? foreman : unlocked[id]));
  $('helperOptions').hidden = false;
  // The chapter 5 rules are offered in play from chapter 5 on, where they can be compared by playing.
  $('settingRows').dataset.chapter5 = String(Boolean(state && screen === 'play' && state.stage >= 4));
  // The Company's return timing is offered from the town on, the chapter before the Company, where it takes effect.
  $('settingRows').dataset.company = String(Boolean(state && state.stage >= 2));
  syncRules5();
  $('storyReplay').hidden = !state?.journey;
}
function openOptions() {
  if ($('optionsDialog').open || $('awayDialog').open || $('accountDialog').open || $('storyDialog').open) return;
  $('resume').textContent = t('close');
  $('toMenu').hidden = screen === 'menu';
  $('helperOptions').open = false;
  updateOptions();
  $('optionsDialog').showModal();
}
function closeOptions() {
  $('optionsDialog').close();
  if (screen === 'play') return transaction(() => { tick(); render(true); showAway(); });
  render(true);
}
$('pause').onclick = openOptions;
$('resume').onclick = closeOptions;
$('storyReplay').onclick = () => {
  if (!state?.journey) return;
  replay = { page: 0 };
  $('optionsDialog').close();
  render(true);
};
$('toMenu').onclick = () => transaction(() => {
  const leavingPlay = screen === 'play';
  if (leavingPlay) tick();
  if (!leavingPlay || !state?.done) screen = 'menu';
  readingLedger = false; tab = 'work';
  if ($('optionsDialog').open) $('optionsDialog').close();
  render(true);
});
$('language').onclick = () => {
  setLang(lang() === 'en' ? 'tr' : 'en');
  try {
    const url = new URL(location.href);
    url.searchParams.set('lang', lang());
    history.replaceState(null, '', url);
  } catch {}
  artKey = '';
  refreshWords(); drawOptions(); updateOptions(); rec.retext(); render(true);
};
$('gauge').oninput = event => doAction('adjust', event.target.valueAsNumber);
// The gauge is saved when the finger lifts, not on every step of the drag.
$('gauge').onchange = () => transaction(() => { if (screen === 'play' && state && !state.done) store(); });
$('entry').addEventListener('pointerdown', e => { if (e.target.closest?.('button')) pressAt = performance.now(); }, true);
const drawWaiting = () => { clearTimeout(pressTimer); pressTimer = 0; if (!pressed() && pressDue) render(true); };
for (const name of ['pointerup', 'pointercancel']) addEventListener(name, () => {
  if (!pressAt) return;
  pressAt = 0;
  clearTimeout(pressTimer);
  pressTimer = setTimeout(drawWaiting, 350);
}, true);
// The click this press makes: the hold ends as it arrives (so what it does is drawn at once), and whatever else
// waited for the finger is drawn right after it has been handled.
addEventListener('click', () => {
  if (!pressTimer) return;
  clearTimeout(pressTimer);
  pressTimer = 0;
  if (pressDue) setTimeout(drawWaiting, 0);
}, true);
$('entry').addEventListener('click', e => {
  if (!e.target.closest('button')) {
    // A greyed card lets the tap through to the page under it: the card that was tapped says what it is short of.
    const hit = [...$('entry').querySelectorAll('button[data-lack]:disabled')].find(b => { const r = b.getBoundingClientRect(); return b.dataset.lack && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
    if (hit && screen === 'play') {
      lack = { id: hit.id, until: performance.now() + 2000 };
      rec.event('lack', { card: hit.id === 'suggest' ? 0 : 1 });
      bump(hit);
      render();
      setTimeout(() => { if (state && screen === 'play') render(); }, 2050);
    }
    return;
  }
  const id = e.target.closest('button')?.id;
  if (!id || e.target.closest('#menuLinks')) return;
  // A tap made with a pointer (not the keyboard) on a button that moved under it in the last 300 ms does nothing.
  const slip = e.detail > 0 ? slipped(id, e.pageX, e.pageY) : '';
  if (slip) { if (slip === 'moved') slips += 1; else fresh += 1; rec.event('slip', { fresh: slip === 'fresh' ? 1 : 0 }); return; }
  // A card does not sell twice inside 600 ms: after a purchase it may offer something else at another price.
  if ((id.startsWith('buy-') || (id === 'suggest' && !state?.co)) && performance.now() - (soldAt.get(id) ?? -1e9) < 600) { rec.event('slip', { fresh: 2 }); return; }
  audio.unlock();
  if (id === 'play') return begin();
  if (id.startsWith('theme-')) {
    options.set('theme', id.slice('theme-'.length));
    $(id)?.focus({ preventScroll: true });
    return;
  }
  if (id.startsWith('tab-')) {
    tab = id.slice(4); readingLedger = false; pickCrew = -1; chain = false; lastFit = null; artKey = ''; coShown = -1; rec.event('tab', { to: tab });
    queuedFit = null;
    if (tab === 'shop' || tab === 'bench') {
      const notice = tab === 'shop' ? 'pointerGrow' : 'pointerBench';
      if (!state.journey?.notices[notice]) transaction(() => { if (state) { seenControl(notice); store(); } });
    }
    render(true);
    // The Company's bench takes the next sample from the tray by itself.
    if (state?.co && !state.late) return tab === 'bench' && !state.co.at && state.co.tray.length && coShown < 0 ? doAction('take') : null;
    // The bench opens straight on the unit that waits.
    if (tab === 'bench' && state && state.stage > 0 && !state.late) {
      // A result left on the bench is put away on the way back in, so no old fit greets the player.
      if (state.bench.phase === 'lit') return nextOrClose();
      if (state.bench.phase === 'closed' && flagged(view(state))) return doAction('open');
    }
    return null;
  }
  if (id === 'toWork') {
    // Leaving a finished unit puts it away.
    tab = 'work'; chain = false; lastFit = null; artKey = ''; rec.event('tab', { to: tab });
    return state.bench.phase === 'lit' && !state.late ? doAction('next') : render(true);
  }
  if (id === 'cancelSend') { pickCrew = -1; return render(true); }
  if (id === 'suggest' && state?.co && !state.late) return coSuggest();
  if (id.startsWith('co-pull-')) return doAction('pull', Number(id.slice(8)));
  if (id.startsWith('co-band-')) { const [shop, band] = id.slice(8).split('-').map(Number); return Number.isFinite(band) ? doAction('band', shop, band) : null; }
  if (id === 'coRead') {
    if (!state.co?.at?.moved) { $('gauge').focus({ preventScroll: true }); bump($('instrument')); return; }
    return doAction('read');
  }
  if (id === 'coTake') return doAction('take');
  // A reset keeps the player on the tab they are on. Another sample from a workshop puts that workshop's unit on the gauge.
  if (id === 'coSet') { const shop = coShown; coShown = -1; return doAction('set', shop); }
  if (id === 'coDoor') {
    const co = view(state).co, to = co && lineTable(co, coShown)?.door;
    return to === undefined || to === null ? null : doAction('band', coShown, to);
  }
  if (id === 'coMore') return doAction('more', coShown);
  if (id === 'coLeave') { const shop = coShown; coShown = -1; return doAction('leave', shop); }
  if (id === 'coBackAt') return doAction('back', -1);
  if (id.startsWith('co-unit-')) {
    const i = coSlots.indexOf(Number(id.slice(8))), unit = coTray[i];
    return unit ? doAction('take', unit.shop, i) : null;
  }
  if (id.startsWith('co-back-')) {
    const i = coSlots.indexOf(Number(id.slice(8)));
    return i < 0 ? null : doAction('back', i);
  }
  if (id.startsWith('nw-r-')) return doAction('road', Number(id.slice(5)));
  if (id.startsWith('nw-b-')) return doAction('pick', Number(id.slice(5)));
  if (id === 'nwGo') return doAction('go');
  if (id === 'toLine') { tab = 'work'; artKey = ''; rec.event('tab', { to: tab }); return render(true); }
  if (id === 'suggest') {
    const [, what, index] = ($('suggest').dataset.buy || '').split('-');
    return what ? bought(id, () => doAction('suggest', what, what === 'hands' ? Number(index) : undefined)) : null;
  }
  if (id === 'routeGo') return asked ? doAction('send', asked.crew, asked.site) : null;
  if (id === 'stay') return doAction('stay');
  if (id === 'next') return nextUnit(state.bench.quality);
  if (id === 'test') {
    if (state.bench.phase === 'hold') {
      if (gameView(state).benchWait?.queue) {
        queuedFit = { stage: state.stage, n: state.benchN };
        render();
      }
      return;
    }
    chain = state.stage > 0 && !state.late; lastFit = null;
    return doAction('test');
  }
  if (id === 'goBench') {
    // After a save this tab cannot read, there is no run to open a unit in.
    if (!state) return null;
    // Straight to the unit that waits: a result still on the bench is put away and the next one opened.
    tab = 'bench'; artKey = ''; chain = false; lastFit = null; render(true);
    if (!state.journey?.notices.pointerBench) transaction(() => { if (state) { seenControl('pointerBench'); store(); } });
    const fresh = () => (state && state.bench.phase === 'closed' && view(state).source ? doAction('open') : null);
    return state.bench.phase === 'lit' && !state.late ? doAction('next').then(fresh) : state.late ? null : fresh();
  }
  if (id === 'role' || id === 'chain') { readingLedger = id === 'chain'; artKey = ''; return render(true); }
  if (id.startsWith('crew-')) { const i = Number(id.slice(5)); pickCrew = pickCrew === i ? -1 : i; tab = 'work'; artKey = ''; return render(true); }
  if (id.startsWith('site-')) {
    const crew = pickCrew, site = Number(id.slice(5));
    pickCrew = -1;
    return doAction('send', crew, site);
  }
  if (id.startsWith('buy-hands-')) return bought(id, () => doAction('buy', 'hands', Number(id.slice(10))));
  if (id.startsWith('buy-')) return bought(id, () => doAction('buy', id.slice(4)));
  if (id === 'method' || id === 'policy') return doAction(id, state[id] === 'a' ? 'b' : 'a');
  if (['open', 'handoff', 'skip', 'a', 'b'].includes(id)) doAction(id);
});
const help = hint($('entry'), { key: 'intern:hint', kind: 'tap', played: Boolean(saved),
  label: t('open'), delay: 3000, manual: true,
  when: () => screen === 'play' && !state.stage && !touched && !$('optionsDialog').open,
  bottom: () => {
    const box = $('open')?.getBoundingClientRect();
    return box ? innerHeight - box.top - box.height / 2 : 75;
  } });
document.addEventListener('keydown', e => {
  if (isPauseKey(e) && !$('optionsDialog').open && !$('awayDialog').open && screen === 'play') { e.preventDefault(); openOptions(); }
});
onLeave(() => {
  if (screen === 'play') openOptions();
});
// The Grow cards hold measured heights, so a new width or a face that arrives late measures them again.
addEventListener('resize', () => { if (state && screen === 'play') render(true); });      // while a button is held, render() itself waits
document.fonts?.ready.then(() => { if (state && screen === 'play') render(true); });
addEventListener('storage', e => {
  if (e.key !== SAVE) return;
  const was = blocked;
  adoptLatest();
  render(blocked !== was);
});
let polling = false;
setInterval(() => {
  if (screen !== 'play' || document.hidden || $('optionsDialog').open || $('awayDialog').open || $('accountDialog').open || polling) return;
  polling = true;
  transaction(() => { tick(); render(); showAway(); }).finally(() => { polling = false; });
}, 250);
if (agentRun()) {
  window.internState = () => ({ screen, tab, paused: $('optionsDialog').open, away: $('awayDialog').open, account: $('accountDialog').open, state: structuredClone(state),
    bench: state?.stage === 0 || tab === 'bench', touched, view: state ? gameView(state) : null, build: BUILD, blocked, owed, at, key: document.body.dataset.view, shown: coShown, slips, fresh, story: $('storyDialog').open });
}
refreshWords();
render(true);
