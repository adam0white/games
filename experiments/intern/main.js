// The clock and input live here. The simulation receives only a seed, actions and elapsed seconds.
import { create, restore, migrate, act, advance, view, summary, isOpen, complete, flawRate, BUILD, NEED, LESSONS, SITES, TOWN, SHARE } from './sim.js';
import { renderArt } from './art.js';
import { renderMap, places } from './map.js';
import { t, unit, apply, setLang, lang, setTheme, theme } from './words.js';
import { THEME_IDS } from './themes.js';
import { langLabel } from '../kit/lang.js';
import { read, write } from '../kit/save.js';
import { SAVE, load, latest, envelope, clock as wallClock } from './save.js';
import { lab, agentRun } from '../kit/lab.js';
import { home } from '../kit/home.js';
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
const rec = home(recorder, { lang, slug: 'intern', back: ['#back'] });
const options = settings('intern', {
  theme: { values: THEME_IDS, def: 'lamp' },
  look: { values: ['print', 'blueprint'], def: 'print' },
  sound: { values: ['on', 'off'], def: 'on' },
  chime: { values: ['on', 'off'], def: 'on' },
}, { rec });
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
let pickCrew = -1, picked = false, artKey = '', lastPage = '', lastChime = 0, lastSaid = -1, live = [], shownPlaces = null;

const method = kind => (kind === 0 ? 'kind0' : 'kind1');
const kinds = () => ({ k0: t('kind0'), k1: t('kind1') });
// Lines spoken about a unit at the bench: shown at the bench only, never over the town.
const BENCH_SAID = new Set(['lessonFine', 'lessonRough', 'lessonOdd', 'learned', 'retaught', 'rushDone', 'backCrew', 'backJig', 'backHaste', 'coachMiss', 'coachFixed', 'coachTrusted']);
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
    for (const id of ['optionsDialog', 'awayDialog']) if ($(id).open) $(id).close();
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
function startRecording() {
  if (recording || state.done) return;
  rec.start({ ...options.snapshot(), stage: state.stage, lang: lang(), build: BUILD });
  recording = true;
}
function chirp(event, pitch, el) {
  fx(event, () => {
    if (audio.ctx) audio.tone(pitch, .14, .055, 'triangle', 30);
  }, () => { if (el) bump(el); });
}
function tick(wall = Date.now()) {
  if (!state || state.done || wall === at) return;
  // A clock that moved backwards does not stop the run: the save follows it at once (save.js, clock).
  const back = wall < at, step = wallClock({ at, owed }, wall);
  at = step.at; owed = step.owed;
  if (back) { store(); return; }
  if (step.credit <= 0) return;
  const previous = state, gap = step.credit;
  state = advance(state, gap / 1000);
  if (gap >= 30_000) {
    // A note for the returning player. It lists what happened and what waits; it decides nothing.
    const note = summary(previous, state);
    if (note.lit || note.coins || note.orders || note.flagged || Object.keys(note.late).length || note.waiting.length) {
      awayNote = note;
      rec.event('away', { seconds: note.seconds, lit: note.lit, waiting: note.waiting.length });
    }
  }
  afterTransition(previous);
}
function afterTransition(previous, input = false) {
  if (input || previous.stage !== state.stage || previous.done !== state.done || previous.solo?.phase !== state.solo?.phase ||
      previous.coach?.step !== state.coach?.step) store();
  if (previous.stage !== state.stage) {
    rec.event('prestige', { stage: state.stage });
    tab = 'work'; pickCrew = -1; picked = false; shownPlaces = null;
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
      state = create(crypto.getRandomValues(new Uint32Array(1))[0]);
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
  return transaction(() => {
    tick();
    // A control drawn for an earlier chapter or an earlier unit cannot act on its successor.
    if (screen !== 'play' || shown.stage !== state.stage ||
        (BENCH_KEYS.has(key) && (shown.phase !== state.bench.phase || shown.n !== state.benchN || shown.coach !== state.coach?.step))) {
      render(true);
      return;
    }
    touched = true;
    pristine = false;
    help.done();
    const previous = state;
    state = act(state, key, value, extra);
    report(key, value, extra, previous);
    if (key === 'adjust') { render(); return; }      // kept in memory while the finger moves; saved when it lifts
    afterTransition(previous, true);
    const b = state.bench;
    const miss = key === 'test' && b.failed && state.hand.misses > previous.hand.misses;
    chirp(key, miss ? 145 : key === 'test' ? 620 : key === 'handoff' ? 495 : key === 'buy' ? 440 : 310, key === 'buy' ? $('hud') : $('picture'));
    if (miss) bump($('instrument'));
    render(true);
    $('spoken').textContent = [$('heading').textContent, $('story').textContent, $('voice').hidden ? '' : $('voice').textContent].filter(Boolean).join('. ');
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
  } else if (key === 'buy') {
    if (state.coins !== previous.coins || state.salvage !== previous.salvage) {
      rec.event('buy', { what: value, crew: value === 'hands' ? extra : 0, level: value === 'hands' ? state.crews[extra].hands : value === 'crew' ? state.crews.length : value === 'true' ? view(previous).wear : state[value] });
    }
  } else if (key === 'skip') {
    if (state.coach?.step !== previous.coach?.step) rec.event('skip', { unit: previous.coach.unit });
  } else if (key === 'method' || key === 'policy') {
    if (state[key] !== previous[key]) rec.event(key, { to: value });
  } else if (key === 'send') {
    if (state.said.at === state.t && state.said.k === 'sent') rec.event('send', { crew: value, site: extra });
  } else if (key === 'a' || key === 'b') {
    if (state.late?.order && !previous.late?.order) rec.event('order', { stage: state.stage, choice: key });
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
    label: t(state.stage === 1 ? 'street' : 'town'), lock: n => n + ' ' + t('capTrust'), fresh });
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
  const list = make('ol');
  if (finished) {
    const read = make('li', { class: 'readback' }, make('b', { text: t('readTitle') }));
    for (const line of [
      t('readLit', { lit: state.lit, hand: state.hand.n, avg: average() }),
      t('readMina', { a: state.std[0], b: state.std[1], habit: t('pHabit_' + state.habit) }),
      t('readMiss', { misses: state.hand.misses }),
    ]) read.append(make('small', { text: line }));
    list.append(read);
  }
  for (const row of L.ledger) {
    const li = make('li', {}, make('b', { text: t('delegate' + row.stage) }));
    // The street and the town were played on the round 2 rules: their rows read from those counters.
    const grown = state.recovered + state.bought > 0;
    if (grown && row.stage === 1) li.append(t('ledgerJo', { recovered: state.recovered, bought: state.bought }));
    else if (grown && row.stage === 2) li.append(t('ledgerInez', { lit: state.lit, trust: state.trust }));
    else li.append(t('legacy' + row.stage, row.stage === 0 ? L : row));
    if (row.stage < 6 && L.carried[row.stage]) li.append(make('small', { text: t('carried', { n: L.carried[row.stage] }) }));
    list.append(li);
  }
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

// The bench: the first chapter's whole screen, and a tab afterwards.
function board(v, rebuilt) {
  const s = state, b = s.bench, solo = s.solo, coach = s.coach;
  const watching = coach && coach.step < 3;
  const inBand = Math.abs(b.gauge - b.spring - b.target) <= b.band;
  const phase = solo ? ['closed', 'open', 'lit'][solo.phase] : watching ? (coach.step === 0 ? 'closed' : 'open') : b.phase === 'hold' ? 'lit' : b.phase;
  art('bench', { phase: phase === 'open' && !solo && !watching && inBand ? 'fitted' : phase,
    method: method(solo?.kind ?? b.kind), dial: solo ? [0, solo.kind ? 7 : 3, solo.kind ? 7 : 3][solo.phase] : b.gauge / 10,
    target: solo ? (solo.kind ? 7 : 3) : b.target / 10, solo: Boolean(solo || watching) });
  const kicker = t('stage0');
  if (solo) {
    section(kicker, t('soloTitle'), t('solo' + solo.phase) + ' ' + t('soloNote', { seconds: Math.round((solo.end - solo.start) / 1000) }));
    meter(t('timeLeft'), clock(v.soloEta), s.t - solo.start, solo.end - solo.start);
    return;
  }
  if (watching) {
    section(kicker, t('coachTitle'), t('coachStep' + coach.step));
    meter(t('timeLeft'), clock(v.coachEta), 9 - v.coachEta, 9);
    if (rebuilt && v.canSkip) action('skip', t('skip'));
    return;
  }
  const open = b.phase === 'open', hold = b.phase === 'hold', lit = b.phase === 'lit';
  const locked = v.lockEta > 0;
  let title, line;
  if (open || hold) {
    title = b.src === 'guide' ? t('coachTitle') : t('openTitle');
    const vars = { target: b.target, gauge: b.gauge, band: b.band, spring: b.spring, rest: b.rest, quality: b.quality };
    if (hold) line = t('benchHold', vars);
    else if (b.failed) line = t(!b.moved ? 'benchBlind' : 'benchMiss', vars);
    else if (b.src === 'guide') line = t('coachAsk' + coach.unit, vars);
    else if (b.src === 'back') line = t('benchBack' + (b.cause || 3), { ...vars, crew: b.crew + 1, tol: s.crews[b.crew]?.tol ?? 0 });
    else line = t(b.spring && b.band === 6 ? 'benchBoth' : b.spring ? 'benchSpring' : b.band === 6 ? 'benchFine' : 'benchLesson', vars);
  } else if (lit) {
    title = t('litTitle');
    line = t('benchHold', { quality: b.quality });
  } else if (s.stage === 0) {
    const origin = s.hand.n === 0 ? 'closed' : s.hand.n === 1 ? 'closedSecond' : 'closedReturn';
    title = t(origin + 'Title');
    line = t(origin + 'Story');
  } else {
    title = t('closedReturnTitle');
    const src = v.source?.src;
    const unitBack = src === 'back' ? s.back[v.source.index] : null;
    line = unitBack ? t(v.source.teach ? 'benchBack' : 'benchBackFree', { crew: unitBack.crew + 1, district: t('d' + unitBack.site) }) : src === 'pile' ? t('benchPile', { n: v.piled }) : src === 'street' ? t('benchStreet') : src === 'rush' ? t('benchRush') : t('benchNone');
  }
  section(kicker, title, line);
  if (open || hold) {
    $('instrument').hidden = false;
    $('gauge').disabled = !open;
    if (document.activeElement !== $('gauge') || $('gauge').valueAsNumber !== b.gauge) $('gauge').value = b.gauge;
    put('gaugeValue', t('reading2', { gauge: b.gauge, target: b.target }));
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
  const testButton = $('test');
  if (testButton) {
    testButton.disabled = locked || hold;
    const lasting = open && b.src === 'guide' && coach?.unit === 1 && !b.failed;
    put2(testButton, locked || hold ? t('benchWait') : lasting ? t(b.moved ? 'exactTest' : 'trustTest') : t('test'));
  }
  if (!rebuilt) return;
  const lines = [];
  if (s.stage === 0) lines.push(t('benchShown', { a: Math.min(NEED, s.shown[0]), b: Math.min(NEED, s.shown[1]), need: NEED, ...kinds() }));
  if (lit && b.src !== 'lesson' && b.src !== 'guide' && b.src !== 'rush') lines.push(t('benchEarned'));
  if (s.stage > 0 && s.hand.n) lines.push(t('pYouLine', { n: s.hand.n, avg: average(), misses: s.hand.misses }));
  facts(lines);
  if (s.stage === 0 && v.canHandoff) action('handoff', t(s.coachDone ? 'soloButton' : 'coachButton'), null, true);
  // Mina's near miss: the lasting effect of either answer is on the button before the tap.
  const lasting = open && b.src === 'guide' && coach?.unit === 1 && !b.failed;
  if (open || hold) action('test', locked || hold ? t('benchWait') : lasting ? t(b.moved ? 'exactTest' : 'trustTest') : t('test'), lasting ? t(b.moved ? 'exactNote' : 'trustNote') : null, true, locked || hold);
  else if (lit) { if (!coach) action('next', t('next'), null, !v.canHandoff); }
  else action('open', t('open'), null, !v.canHandoff, s.stage > 0 && !v.source);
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
  } else {
    const chips = make('div', { class: 'crews' });
    // The selection follows the crew that is waiting, unless the player picked another one since.
    if (pickCrew < 0 || pickCrew >= s.crews.length || (!picked && v.idleCrews.length && !v.idleCrews.includes(pickCrew))) pickCrew = v.idleCrews[0] ?? 0;
    s.crews.forEach((c, i) => {
      const where = make('small');
      const chip = make('button', { id: 'crew-' + i, type: 'button', class: 'crew', 'aria-pressed': String(i === pickCrew) }, make('b', { text: t('crewN', { n: i + 1 }) }), where);
      chips.append(chip);
      live.push(vv => {
        const now = state.crews[i];
        if (!now) return;
        const idle = vv.idleCrews.includes(i);
        const text = now.to >= 0 ? t('crewWalk', { district: t('d' + now.to) }) : idle ? t('crewIdle') : t('crewAt', { district: t('d' + now.site) });
        if (where.textContent !== text) where.textContent = text;
        chip.dataset.idle = String(idle);
      });
    });
    host.append(chips);
    if (!v.canHandoff) {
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
    }
  }
  if (v.piled > 0) {
    const note = make('small');
    host.append(make('button', { id: 'goBench', type: 'button', class: 'flagNote' }, note, make('b', { text: t('goBench') + ' →' })));
    live.push(vv => { const text = t('flaggedNote', { n: vv.piled }); if (note.textContent !== text) note.textContent = text; });
  }
  const next = TOWN.find(site => !isOpen(s, site));
  const trust = s.stage === 1 ? t('trustStreet') : next ? t('trustNext', { n: s.trust, district: t('d' + next), m: SITES[next].trust, d: v.discount }) : t('trustAll', { n: s.trust, d: v.discount });
  if (v.canHandoff) action('handoff', t('handoff' + s.stage), t('handoffTerms' + s.stage), true);
  else if (s.stage === 1) facts([t('needStreet'), trust]);
  else if (v.sendable.length) facts([t('sendHint', { n: pickCrew + 1 })]);
  else facts([trust]);
}
function cell(id, label, note, cost, purse, then = null) {
  if (cost === null) return null;       // bought out: nothing left to show
  const price = make('i');
  const button = make('button', { id, type: 'button', class: 'cell' }, make('b', { text: label }), make('small', { text: note + (then ? ' · ' + t('thenPrice', { n: then }) : '') }), price);
  $('panel').firstChild.append(button);
  price.textContent = t(purse, { n: cost });
  live.push(() => { button.disabled = (purse === 'coins' ? state.coins : state.salvage) < cost; });
  return button;
}
function shopTab(v) {
  const s = state;
  $('panel').append(make('div', { class: 'grid shop' }));
  s.crews.forEach((c, i) => {
    const label = t(c.hands % 2 ? 'buyTrain' : 'buyHire') + (s.stage === 2 ? ' · ' + (i + 1) : '');
    cell('buy-hands-' + i, label, t(c.hands >= 8 && c.hands % 2 === 0 ? 'noteExtra' : c.hands % 2 ? 'noteTrain' : 'noteHire'), v.price.hands[i], 'coins', v.price.then.hands[i]);
  });
  if (s.stage === 2) cell('buy-crew', t('buyCrew'), t('noteCrew'), v.price.crew, 'coins');
  cell('buy-jig', t('buyJig'), t('noteJig'), v.price.jig, 'parts', v.price.then.jig);
  cell('buy-true', t('buyTrue'), t('noteTrue', { n: v.wear }), v.price.true, 'parts');
  cell('buy-gauge', t('buyGauge'), t(s.gauge === 0 ? 'noteGauge1' : 'noteGauge2'), v.price.gauge, 'parts', v.price.then.gauge);
  // A setting, not a purchase: it shows what is set now and what a tap changes it to.
  const toggle = (id, label, key, note) => $('panel').firstChild.append(
    make('button', { id, type: 'button', class: 'cell toggle' }, make('b', { text: label + ': ' + t(s[key] + (key === 'method' ? '1' : '2')) }), make('small', { text: note }),
      make('i', { text: '⇄ ' + t('switchTo', { name: t((s[key] === 'a' ? 'b' : 'a') + (key === 'method' ? '1' : '2')) }) })));
  toggle('method', t('methodLabel'), 'method', t(s.method === 'a' ? 'noteA1' : 'noteB1'));
  if (s.stage === 2) toggle('policy', t('policyLabel'), 'policy', t(s.policy === 'a' ? 'noteA2' : 'noteB2'));
  // One line on what is the right buy now, and what is not.
  const advice = v.price.jig === null && s.method === 'a' ? t('adviceParts') : v.wear >= 2 ? t('adviceWear', { n: v.wear })
    : v.price.gauge !== null && (v.pile[1] + v.pile[2] > 0) ? t('adviceGauge') : v.price.jig !== null ? t('adviceJig') : '';
  if (advice) facts([advice]);
}
function peopleTab() {
  const s = state, host = $('panel');
  const card = (name, ...lines) => host.append(make('div', { class: 'card' }, make('b', { text: name }), ...lines.map(text => (typeof text === 'string' ? make('small', { text }) : make('small', { class: 'more', text: text.more })))));
  const hands = s.crews.reduce((n, c) => n + c.w.length, 0), skilled = s.crews.reduce((n, c) => n + c.w.filter(w => w.skill).length, 0);
  card(t('pMina'), { more: t('pMinaLine') }, t('pStd', { a: s.std[0], b: s.std[1], ...kinds() }), t('pHabit_' + s.habit),
    t('pOdd', { a: s.learn[1], b: s.learn[2], n: LESSONS }), { more: t('pHands', { n: hands, m: skilled }) });
  if (s.stage >= 2) { card(t('pJo'), { more: t('pJoLine') }); host.lastChild.classList.add('aside'); }
  // What each crew can do, and what the bench changes about it.
  if (s.stage >= 1 && !s.late) card(t('pCrews'), { more: t('pCrewHow') }, ...s.crews.map((c, i) => t('pCrewLine', { n: i + 1, tol: c.tol, flaw: flawRate(s, c).total })));
  card(t('pYou'), t('pYouLine', { n: s.hand.n, avg: average(), misses: s.hand.misses }));
  if (s.late) foot('chain', t('ledger'));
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
  const involved = new Set([...Object.keys(L.options.a.cost), ...Object.keys(L.options.b.cost)]);
  facts([...involved].map(key => s[key] + ' ' + unit(key, s[key])));
  if (L.canHandoff) action('handoff', t('handoff' + i), null, true);
  for (const key of ['a', 'b']) {
    const offer = L.options[key];
    const cost = lookupNumbers(offer.cost, '−'), gain = lookupNumbers(offer.gain, '+');
    action(key, t(key + i), [clock(offer.seconds), cost, gain].filter(Boolean).join(' · '), !L.canHandoff && key === 'a', !L[key === 'a' ? 'canA' : 'canB']);
  }
}

function hud(v) {
  const s = state, late = s.late;
  put('hudLit', late ? String(s.lit) : v.done + '/' + v.total);
  put('capLit', t('capLit'));
  $('chipRate').hidden = Boolean(late);
  put('hudRate', String(v.rate >= 10 ? Math.round(v.rate) : v.rate));
  put('hudCoins', String(late ? late.cash : s.coins));
  put('hudParts', String(late ? late.parts : s.salvage));
  put('hudTrust', String(late ? late.trust : s.trust));
  $('benchBadge').hidden = v.piled === 0;
  put('benchBadge', String(v.piled));
  const idle = v.sendable.length;
  $('workBadge').hidden = idle === 0;
  put('workBadge', String(idle));
  // The badge is not part of the tab's name: a screen reader hears "Bench, 3 waiting".
  for (const [id, key, n] of [['tab-bench', 'tabBench', v.piled], ['tab-work', 'tabWork', idle]]) {
    const name = n ? t('tabWaiting', { tab: t(key), n }) : t(key);
    if ($(id).getAttribute('aria-label') !== name) $(id).setAttribute('aria-label', name);
  }
}
function voice() {
  const said = state.said, key = 'say_' + said.k;
  const line = t(key, { a: said.a, crew: Math.floor(said.a / 1000), tol: said.a % 1000, district: said.a >= 1 && said.a <= 8 ? t('d' + said.a) : '', who: t('roleName' + Math.min(6, Math.max(0, said.a))) });
  const atBench = state.stage === 0 || tab === 'bench';
  const stale = state.stage > 0 && state.t - said.at > SAID_FOR;
  const show = line !== key && screen === 'play' && !state.solo && !stale && (atBench || !BENCH_SAID.has(said.k));
  $('voice').hidden = !show;
  if (!show) return;
  put('voice', line);
  if (said.at !== lastSaid) {
    if (lastSaid >= 0) { $('voice').classList.remove('fresh'); void $('voice').offsetWidth; $('voice').classList.add('fresh'); }
    lastSaid = said.at;
  }
}
function showAway() {
  const note = awayNote, box = $('awayDialog');
  if (!note || box.open || $('optionsDialog').open || screen !== 'play') return;
  const lines = [t('awayTime', { time: span(note.seconds) })];
  if (note.lit || note.coins || note.salvage || note.trust) lines.push(t('awayLine', { lit: note.lit, coins: note.coins, parts: note.salvage, trust: note.trust }));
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
$('awayOk').onclick = () => { awayNote = null; $('awayDialog').close(); transaction(() => { tick(); render(true); }); };
$('awayDialog').addEventListener('cancel', () => { awayNote = null; });

// First visit: the theme is chosen on the cover, under Play, and can change later in Options.
function picker() {
  const label = make('span', { id: 'themeLabel', text: t('pickTheme') });
  const group = make('div', { class: 'themes', role: 'group', 'aria-labelledby': 'themeLabel' }, label);
  for (const id of THEME_IDS) group.append(make('button', { id: 'theme-' + id, type: 'button', 'aria-pressed': String(id === theme()), text: t(id) }));
  $('actions').append(group);
}
function render(force = false) {
  const v = state && view(state);
  const s = state;
  const managing = screen === 'play' && s.stage > 0 && !readingLedger;
  if (managing && s.stage >= 3 && tab === 'shop') tab = 'work';
  const onBench = screen === 'play' && (s.stage === 0 || (managing && tab === 'bench'));
  const signature = [screen, lang(), theme(), options.get('look'), tab, readingLedger, s?.stage, s?.done, s?.benchN, s?.bench.phase,
    s?.bench.failed, s?.bench.src, s?.coach?.unit, s?.coach?.step, s?.solo?.phase, s?.coachDone, s?.crews.map(c => c.hands).join(','),
    s?.jig, s?.gauge, s?.method, s?.policy, pickCrew, v?.canHandoff, v && v.piled > 0, v?.idleCrews.join(','), v?.source?.src,
    s?.late?.order?.start, s?.late?.completed.join(','), s?.late?.worlds, s?.hand.n, s?.bench.moved, v?.canSkip, v?.wear, v?.discount, v?.source?.teach,
    s?.crews.map(c => c.tol).join(','), s && TOWN.filter(site => isOpen(s, site)).length, v && v.pile[1] + v.pile[2] > 0, picked].join('|');
  const changed = force || signature !== lastPage;
  const focused = changed ? document.activeElement?.id : null;
  if (changed) {
    lastPage = signature;
    live = [];
    for (const id of ['actions', 'facts', 'playFoot', 'panel']) $(id).replaceChildren();
    for (const id of ['facts', 'instrument', 'playFoot', 'status', 'ledger', 'panel']) $(id).hidden = true;
    $('menuLinks').hidden = screen !== 'menu' && screen !== 'finish';
    $('recording').hidden = screen !== 'menu';
    $('hud').hidden = !managing;
    $('tabs').hidden = !managing;
    $('tab-shop').hidden = !managing || s.stage >= 3;
    for (const name of ['work', 'bench', 'shop', 'people']) $('tab-' + name).setAttribute('aria-pressed', String(tab === name));
    document.body.dataset.screen = screen;
    document.body.dataset.mode = managing ? 'manage' : onBench ? 'bench' : 'page';
    document.body.dataset.tab = managing ? tab : '';
    document.body.dataset.stage = String(s?.stage ?? 0);
    document.body.dataset.look = options.get('look');
    document.body.dataset.theme = theme();
  }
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
    art(finished ? 'finish' : SCENES[s.stage], { lit: s.late.worlds });
    section(t('ledger'), t(finished ? 'finishTitle' : 'chain'), finished ? t('finishStory') : '');
    ledger(finished);
    if (!finished) foot('role', t('returnRole'));
    return;
  }
  if (managing) hud(v);
  voice();
  if (onBench) board(v, changed);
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
  if (changed) {
    const target = $('open');
    if (target) document.documentElement.style.setProperty('--hint-x', (target.getBoundingClientRect().left + target.offsetWidth / 2) + 'px');
  }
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
const drawOptions = options.panel($('settingRows'), { label: t, name: (_, value) => t(value),
  onChange(id, value) {
    if (id === 'theme') {
      setTheme(value);
      refreshWords();
      drawOptions();
      if (state && !migrated) transaction(() => store());
    }
    artKey = '';
    render(true);
  } });
function openOptions() {
  if ($('optionsDialog').open || $('awayDialog').open) return;
  $('resume').textContent = t('close');
  $('toMenu').hidden = screen === 'menu';
  $('optionsDialog').showModal();
}
function closeOptions() {
  $('optionsDialog').close();
  if (screen === 'play') return transaction(() => { tick(); render(true); showAway(); });
  render(true);
}
$('pause').onclick = openOptions;
$('resume').onclick = closeOptions;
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
  refreshWords(); drawOptions(); rec.retext(); render(true);
};
$('gauge').oninput = event => doAction('adjust', event.target.valueAsNumber);
// The gauge is saved when the finger lifts, not on every step of the drag.
$('gauge').onchange = () => transaction(() => { if (screen === 'play' && state && !state.done) store(); });
$('entry').addEventListener('click', e => {
  const id = e.target.closest('button')?.id;
  if (!id || e.target.closest('#menuLinks')) return;
  audio.unlock();
  if (id === 'play') return begin();
  if (id.startsWith('theme-')) {
    options.set('theme', id.slice('theme-'.length));
    $(id)?.focus({ preventScroll: true });
    return;
  }
  if (id.startsWith('tab-')) { tab = id.slice(4); readingLedger = false; picked = false; artKey = ''; rec.event('tab', { to: tab }); return render(true); }
  if (id === 'goBench') {
    // Straight to the unit that waits: a result still on the bench is put away and the next one opened.
    tab = 'bench'; artKey = ''; render(true);
    // After a save this tab cannot read, there is no run to open a unit in.
    const fresh = () => (state && state.bench.phase === 'closed' && view(state).source ? doAction('open') : null);
    if (!state) return null;
    return state.bench.phase === 'lit' && !state.late ? doAction('next').then(fresh) : state.late ? null : fresh();
  }
  if (id === 'role' || id === 'chain') { readingLedger = id === 'chain'; artKey = ''; return render(true); }
  if (id.startsWith('crew-')) { pickCrew = Number(id.slice(5)); picked = true; return render(true); }
  if (id.startsWith('site-')) {
    const crew = pickCrew, site = Number(id.slice(5));
    pickCrew = -1; picked = false;
    return doAction('send', crew, site);
  }
  if (id.startsWith('buy-hands-')) return doAction('buy', 'hands', Number(id.slice(10)));
  if (id.startsWith('buy-')) return doAction('buy', id.slice(4));
  if (id === 'method' || id === 'policy') return doAction(id, state[id] === 'a' ? 'b' : 'a');
  if (['open', 'test', 'next', 'handoff', 'skip', 'a', 'b'].includes(id)) doAction(id);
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
addEventListener('storage', e => {
  if (e.key !== SAVE) return;
  const was = blocked;
  adoptLatest();
  render(blocked !== was);
});
let polling = false;
setInterval(() => {
  if (screen !== 'play' || document.hidden || $('optionsDialog').open || $('awayDialog').open || polling) return;
  polling = true;
  transaction(() => { tick(); render(); showAway(); }).finally(() => { polling = false; });
}, 250);
if (agentRun()) {
  window.internState = () => ({ screen, tab, paused: $('optionsDialog').open, away: $('awayDialog').open, state: structuredClone(state),
    bench: state?.stage === 0 || tab === 'bench', touched, view: state ? view(state) : null, build: BUILD, blocked, owed, at });
}
refreshWords();
render(true);
