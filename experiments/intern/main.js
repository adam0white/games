// The clock and input live here. The simulation receives only a seed, actions and elapsed seconds.
import { create, restore, act, advance, view } from './sim.js';
import { renderArt } from './art.js';
import { t, unit, apply, setLang, lang, setTheme, theme } from './words.js';
import { THEME_IDS } from './themes.js';
import { langLabel } from '../kit/lang.js';
import { read, readJson, writeJson } from '../kit/save.js';
import { lab, agentRun } from '../kit/lab.js';
import { home } from '../kit/home.js';
import { settings } from '../kit/settings.js';
import { sound } from '../kit/audio.js';
import { feedback } from '../kit/fx.js';
import { hint } from '../kit/hint.js';
import { onLeave, isPauseKey } from '../kit/pause.js';

const SAVE = 'intern:run:v1';
const SCENES = ['bench', 'workshop', 'business', 'company', 'conglomerate', 'world', 'planets'];
const $ = id => document.getElementById(id);
const recorder = lab('intern', { lang });
const rec = home(recorder, { lang, slug: 'intern', back: ['#back'] });
const options = settings('intern', {
  theme: { values: THEME_IDS, def: 'lamp' },
  look: { values: ['print', 'blueprint'], def: 'print' },
  sound: { values: ['on', 'off'], def: 'on' },
}, { rec });
const audio = sound({ on: () => options.get('sound') === 'on' });
const { fx, bump } = feedback({ canSound: () => options.get('sound') === 'on' });
rec.notice($('recording'));
rec.toggle($('recordToggle'));

function loadSave() {
  const save = readJson(SAVE);
  const state = restore(save?.state);
  if (!state || !Number.isSafeInteger(save.at) || save.at < 0) return null;
  return { state, at: save.at, revision: Number.isSafeInteger(save.revision) ? save.revision : 0,
    theme: THEME_IDS.includes(save.theme) ? save.theme : null };
}
const saved = loadSave();
// The run save names the theme it was played in. The Options choice wins; the save fills in when that is missing.
if (saved?.theme && read('intern:set:theme') === null) options.set('theme', saved.theme);
setTheme(options.get('theme'));
let state = saved?.state ?? null;
let at = saved?.at ?? 0, revision = saved?.revision ?? -1;
let screen = 'menu', benchVisit = false, touched = false, recording = false, away = false;
let artKey = '', lastPage = '';

const method = kind => kind === 0 ? 'kind0' : 'kind1';
const quality = n => t(n === 2 ? 'precise' : 'rough');
const clock = seconds => {
  const n = Math.max(0, Math.ceil(seconds));
  return Math.floor(n / 60) + '∶' + String(n % 60).padStart(2, '0');
};
let persistent = true;
function store() {
  if (!persistent) return;
  const next = revision + 1;
  if (writeJson(SAVE, { state, at, revision: next, theme: theme() })) revision = next;
}

function adoptLatest() {
  if (!persistent) return;
  const latest = loadSave();
  if (!latest || latest.revision <= revision) return;
  state = latest.state;
  at = latest.at;
  revision = latest.revision;
  if (state.done && (screen === 'play' || recording)) {
    screen = 'finish';
    recording = false;
    if ($('optionsDialog').open) $('optionsDialog').close();
  }
}

// The receipt, clock and input commit share one origin-wide critical section.
// Only the tab that commits a handoff or finish reports it. A hide never writes:
// the last saved input and its wall timestamp recreate unattended work exactly.
function transaction(work) {
  const run = () => { adoptLatest(); work(); };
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
  rec.start({ ...options.snapshot(), stage: state.stage, lang: lang() });
  recording = true;
}
function chirp(event, pitch, el) {
  fx(event, () => {
    if (audio.ctx) audio.tone(pitch, .14, .055, 'triangle', 30);
  }, () => { if (el) bump(el); });
}
function tick(wall = Date.now()) {
  if (!state || state.done || wall <= at) return;
  const previous = state, gap = wall - at;
  state = advance(state, gap / 1000);
  at = wall;
  if (gap >= 30_000 && (previous.jobs !== state.jobs || previous.stage !== state.stage ||
      previous.order && (previous.order.end !== state.order?.end || previous.elapsed !== state.elapsed))) away = true;
  afterTransition(previous);
}
function afterTransition(previous, input = false) {
  if (input || previous.stage !== state.stage || previous.order !== null && state.order === null ||
      previous.jobs !== state.jobs || previous.solo?.phase !== state.solo?.phase) store();
  if (previous.stage !== state.stage) {
    rec.event('prestige', { stage: state.stage });
    benchVisit = false;
    if (screen === 'play') chirp('prestige', 660, $('picture'));
  }
  if (state.done && !previous.done) {
    rec.end('won', { worlds: state.worlds });
    recording = false;
    screen = 'finish';
    if ($('optionsDialog').open) $('optionsDialog').close();
    chirp('finish', 784, $('picture'));
  }
}

function begin() {
  audio.unlock();
  return transaction(() => {
    if (!state) {
      state = create(crypto.getRandomValues(new Uint32Array(1))[0]);
      at = Date.now();
      store();
    }
    screen = state.done ? 'finish' : 'play';
    startRecording();
    tick();
    render(true);
  });
}
function doAction(key, value) {
  const presented = state;
  return transaction(() => {
    tick();
    // A button for the previous role or lamp cannot act on its successor.
    if (screen !== 'play' || presented.stage !== state.stage || presented.manual !== state.manual ||
        presented.order?.start !== state.order?.start || presented.completed[state.stage] !== state.completed[state.stage] ||
        presented.bench.phase !== state.bench.phase) { render(true); return; }
    touched = true;
    away = false;
    help.done();
    const previous = state;
    state = act(state, key, value);
    afterTransition(previous, true);
    if (key !== 'adjust') chirp(key, state.bench.failed ? 145 : key === 'test' ? 620 : key === 'handoff' ? 495 : 310, $('picture'));
    render(key !== 'adjust');
    if (key !== 'adjust') $('spoken').textContent = $('heading').textContent + '. ' + $('story').textContent;
  });
}

function put(id, value) {
  const el = $(id);
  if (el.textContent !== value) el.textContent = value;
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
  put('plateNo', index < 0 ? '●' : String(index + 1).padStart(2, '0') + ' / 07');
}
function action(id, label, note, first = false, disabled = false) {
  const button = document.createElement('button');
  button.id = id;
  button.type = 'button';
  button.className = 'action' + (first ? ' primary' : '');
  button.disabled = disabled;
  const top = document.createElement('span');
  top.className = 'top';
  const name = document.createElement('span');
  name.textContent = label;
  const arrow = document.createElement('span');
  arrow.className = 'arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '→';
  top.append(name, arrow);
  button.append(top);
  if (note) {
    const small = document.createElement('small');
    small.textContent = note;
    button.append(small);
  }
  $('actions').append(button);
}
function foot(id, label) {
  const button = document.createElement('button');
  button.id = id;
  button.type = 'button';
  button.className = 'textButton';
  button.textContent = label;
  $('playFoot').hidden = false;
  $('playFoot').append(button);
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
  for (const item of lines) {
    const span = document.createElement('span');
    span.textContent = item;
    $('facts').append(span);
  }
}
function lookupNumbers(resources, sign) {
  return Object.entries(resources).map(([key, n]) => sign + n + ' ' + unit(key, n)).join(' · ');
}
function ledger(finished) {
  const list = document.createElement('ol');
  for (const row of state.ledger) {
    const li = document.createElement('li');
    const who = document.createElement('b');
    who.textContent = t('delegate' + row.stage);
    li.append(who, t('legacy' + row.stage, row.stage === 0 ? state : row));
    if (row.stage < 6 && state.carried[row.stage]) {
      const carry = document.createElement('small');
      carry.textContent = t('carried', { n: state.carried[row.stage] });
      li.append(carry);
    }
    list.append(li);
  }
  $('ledger').replaceChildren(list);
  $('ledger').hidden = false;
  if (finished) {
    const receipt = document.createElement('details');
    receipt.id = 'route';
    const title = document.createElement('summary');
    title.textContent = t('routeTitle');
    const flights = document.createElement('ul');
    for (const delivery of state.deliveries) {
      const item = document.createElement('li');
      item.textContent = t('arrival', {
        name: t('world' + delivery.world),
        seconds: Math.round(delivery.arrived - delivery.departed),
        method: t(delivery.choice === 'a' ? 'viaRelay' : 'direct'),
      });
      flights.append(item);
    }
    receipt.append(title, flights);
    $('ledger').append(receipt);
    facts([t('firstLamp', { method: t(method(state.first.kind)).toLocaleLowerCase(lang()), quality: quality(state.first.quality).toLocaleLowerCase(lang()) })]);
  }
}
function board(v, staticUpdate) {
  const s = state, b = s.bench;
  const solo = s.solo;
  const soloTarget = solo?.kind === 1 ? 7 : 3;
  const phase = solo ? ['closed', 'open', 'lit'][solo.phase] : b.phase;
  art('bench', { phase: phase === 'open' && !solo && b.gauge === b.target ? 'fitted' : phase,
    method: method(solo?.kind ?? b.kind), dial: solo ? [0, soloTarget, soloTarget][solo.phase] : b.gauge,
    target: solo ? soloTarget : b.target, solo: Boolean(solo) });
  if (solo) {
    section(t('stage0'), t('soloTitle'), t('solo' + solo.phase));
    meter(t('timeLeft'), clock(v.soloEta), (s.elapsed * 1000 - solo.start), solo.end - solo.start);
    return;
  }
  const open = b.phase === 'open', lit = b.phase === 'lit';
  const origin = s.manual === 0 ? 'closed' : s.manual === 1 ? 'closedSecond' : 'closedReturn';
  const title = lit ? 'litTitle' : open ? 'openTitle' : origin + 'Title';
  const line = lit ? 'litStory' : open ? (b.failed ? 'failedStory' : 'openStory') : origin + 'Story';
  const description = t(line, { target: b.target, gauge: b.gauge, quality: quality(b.quality) });
  section(t('stage0'), t(title), open && s.stage === 0 ? description + ' ' + t('fitTime') : description);
  if (open) {
    $('instrument').hidden = false;
    $('gauge').value = b.gauge;
    put('gaugeValue', t('reading', { gauge: b.gauge, target: b.target }));
    $('target').style.left = 'calc(18px + (100% - 36px) * ' + b.target / 10 + ')';
  }
  if (!staticUpdate) return;
  if (lit || s.stage > 0) {
    const work = s.order && s.stage < 6 ? t('benchHelp', { n: 8 }) : t('shelf', { n: s.ready });
    facts(s.stage > 0 ? [work, '+1 ' + unit('parts', 1)] : [t('learned', { n: s.completed[0] }), '+1 ' + unit('parts', 1)]);
  }
  if (s.stage === 0 && v.canHandoff) action('handoff', t('soloButton'), t('soloCost', { seconds: v.benchSeconds, saving: v.batchSaving }), true);
  const id = lit ? 'next' : open ? 'test' : 'open';
  action(id, t(id), null, !v.canHandoff);
  if (s.stage > 0) foot('role', t('returnRole'));
}

function operation(v, staticUpdate) {
  const s = state, i = s.stage, progress = t('progress' + i);
  art(SCENES[i], { lit: s.worlds, flight: v.leg === 'flight' });
  const dest = i === 6 ? t('destination', { name: t('world' + (s.worlds + 1)) }) : '';
  const chapter = t('chapter', { n: i + 1 }) + ' / ' + t('stage' + i);
  if (s.order) {
    section(chapter, t(s.order.choice + i), dest || t('workStory', { person: t('roleName' + i) }));
    const elapsed = s.elapsed * 1000 - s.order.start;
    meter(v.leg === 'work' ? t('timeLeft') : t(v.leg + 'Leg'), clock(v.eta), elapsed, s.order.end - s.order.start);
    if (!staticUpdate) return;
    const helped = s.order.support.reduce((sum, n) => sum + n, 0);
    const lines = [t('onArrival') + ' ' + lookupNumbers(s.order.gain, '+')];
    if (helped) lines.push(t('support', { n: helped }));
    facts(lines);
    action('bench', t('returnBench'), i < 6 ? t('benchHelp', { n: 8 }) : t('banked'), true);
    if (s.ledger.length) foot('chain', t('ledger'));
    return;
  }
  const heading = v.canHandoff ? t('handoffReady', { who: t('delegate' + i) }) : t('stageTitle' + i);
  const next = v.canHandoff ? t('handoffTerms') : dest ? dest + ' ' + t('relayTrade') : t('stageStory' + i);
  section(chapter, heading, (away ? t('savedLight') + ' ' : '') + next);
  meter(progress, s.completed[i] + ' / ' + v.goal, s.completed[i], v.goal);
  if (!staticUpdate) return;
  const involved = new Set(['ready', ...Object.keys(v.options.a.cost), ...Object.keys(v.options.b.cost)]);
  facts([...involved].map(key => s[key] + ' ' + unit(key, s[key])));
  if (v.canHandoff) action('handoff', t('handoff' + i), null, true);
  for (const key of ['a', 'b']) {
    const offer = v.options[key];
    const cost = lookupNumbers(offer.cost, '−'), gain = lookupNumbers(offer.gain, '+');
    action(key, t(key + i), [clock(offer.seconds), cost, gain].filter(Boolean).join(' · '), !v.canHandoff && key === 'a', !v[key === 'a' ? 'canA' : 'canB']);
  }
  foot('bench', t('returnBench'));
  foot('chain', t('ledger'));
}
// First visit: the theme is chosen on the cover, under Play, and can change later in Options.
function picker() {
  const group = document.createElement('div');
  group.className = 'themes';
  group.setAttribute('role', 'group');
  const label = document.createElement('span');
  label.id = 'themeLabel';
  label.textContent = t('pickTheme');
  group.setAttribute('aria-labelledby', label.id);
  group.append(label);
  for (const id of THEME_IDS) {
    const button = document.createElement('button');
    button.id = 'theme-' + id;
    button.type = 'button';
    button.textContent = t(id);
    button.setAttribute('aria-pressed', String(id === theme()));
    group.append(button);
  }
  $('actions').append(group);
}
let readingLedger = false;
function render(force = false) {
  const v = state && view(state);
  const signature = [screen, lang(), theme(), options.get('look'), benchVisit, readingLedger, state?.stage,
    state?.order?.start, state?.solo?.phase, state?.bench.phase, state?.bench.failed,
    state?.manual, state?.completed.join(','), state?.ready, state?.worlds, away].join('|');
  const changed = force || signature !== lastPage;
  const focused = changed ? document.activeElement?.id : null;
  if (changed) {
    lastPage = signature;
    for (const id of ['actions', 'facts', 'playFoot']) $(id).replaceChildren();
    for (const id of ['facts', 'instrument', 'playFoot', 'status', 'ledger']) $(id).hidden = true;
    $('menuLinks').hidden = screen !== 'menu' && screen !== 'finish';
    $('recording').hidden = screen !== 'menu';
    document.body.dataset.screen = screen;
    document.body.dataset.busy = screen === 'play' && state.stage > 0;
    document.body.dataset.offer = screen === 'play' && state.stage > 0 && !state.order && !benchVisit && !readingLedger;
    document.body.dataset.look = options.get('look');
    document.body.dataset.theme = theme();
  }
  if (screen === 'menu') {
    if (!changed) return;
    art('title');
    section(t('titleKicker'), t('title'), t('titleStory'));
    action('play', t(state?.done ? 'ledger' : state ? 'continue' : 'play'), null, true);
    if (!state) picker();
  } else if (screen === 'finish' || readingLedger) {
    if (!changed) return;
    const finished = screen === 'finish';
    art(finished ? 'finish' : SCENES[state.stage], { lit: state.worlds });
    section(t('ledger'), t(finished ? 'finishTitle' : 'chain'), finished ? t('finishStory') : '');
    ledger(finished);
    if (!finished) foot('role', t('returnRole'));
  } else if (state.stage === 0 || benchVisit) board(v, changed);
  else operation(v, changed);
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
  $('resume').textContent = t(screen === 'menu' ? 'close' : 'resume');
}
const drawOptions = options.panel($('settingRows'), { label: t, name: (_, value) => t(value),
  onChange(id, value) {
    if (id === 'theme') {
      setTheme(value);
      refreshWords();
      drawOptions();
      if (state) transaction(() => store());
    }
    render(true);
  } });
function openOptions() {
  if ($('optionsDialog').open) return;
  $('resume').textContent = t(screen === 'menu' ? 'close' : 'resume');
  $('toMenu').hidden = screen === 'menu';
  $('optionsDialog').showModal();
}
function closeOptions() {
  $('optionsDialog').close();
  if (screen === 'play') return transaction(() => { tick(); render(true); });
  render(true);
}
$('pause').onclick = openOptions;
$('resume').onclick = closeOptions;
$('toMenu').onclick = () => transaction(() => {
  const leavingPlay = screen === 'play';
  if (leavingPlay) tick();
  if (!leavingPlay || !state?.done) screen = 'menu';
  readingLedger = false; benchVisit = false;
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
  refreshWords(); drawOptions(); rec.retext(); render(true);
};
$('gauge').oninput = event => doAction('adjust', event.target.valueAsNumber);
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
  if (id === 'bench' || id === 'role' || id === 'chain') {
    benchVisit = id === 'bench'; readingLedger = id === 'chain'; render(true); return;
  }
  doAction(id);
});
const help = hint($('entry'), { key: 'intern:hint', kind: 'tap', played: Boolean(saved),
  label: t('open'), delay: 3000, manual: true,
  when: () => screen === 'play' && !state.stage && !touched && !$('optionsDialog').open,
  bottom: () => {
    const box = $('open')?.getBoundingClientRect();
    return box ? innerHeight - box.top - box.height / 2 : 75;
  } });
document.addEventListener('keydown', e => {
  if (isPauseKey(e) && !$('optionsDialog').open && screen === 'play') { e.preventDefault(); openOptions(); }
});
onLeave(() => {
  if (screen === 'play') openOptions();
});
addEventListener('storage', e => {
  if (e.key !== SAVE) return;
  adoptLatest();
  render();
});
let polling = false;
setInterval(() => {
  if (screen !== 'play' || document.hidden || $('optionsDialog').open || polling) return;
  polling = true;
  transaction(() => { tick(); render(); }).finally(() => { polling = false; });
}, 250);
if (agentRun()) window.internState = () => ({ screen, paused: $('optionsDialog').open, state: structuredClone(state), bench: state?.stage === 0 || benchVisit, touched });
refreshWords();
render(true);
