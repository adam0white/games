import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import { sound } from '../kit/audio.js';
import { readJson, writeJson } from '../kit/save.js';
import { feedback } from '../kit/fx.js';
import { playZoom } from '../kit/zoom.js';
import * as sim from './sim.js';
import { gatePoints, gateRun, layout, mapNodes, networkValves, priorityLabels, storageAt, paint } from './art.js';
import { t } from './text.js';

const slug = 'intern-water';
const el = id => document.getElementById(id);
const field = el('field');
const canvas = el('board');
const ctx = canvas.getContext('2d');
const panel = el('panel');
const promotionPanel = el('promotion');
const confirmPanel = el('confirm');
const actions = el('actions');
const choices = el('choices');
const saved = sim.restore(readJson(sim.SAVE_KEY));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const rec = lab(slug, { version: sim.VERSION, trace: false });
const set = settings(slug, {
  sound: { values: ['off', 'on'], def: 'off' },
  motion: { values: ['full', 'reduced'], def: () => reducedMotion.matches ? 'reduced' : 'full', live: true },
  look: { values: ['hillside', 'orbit'], def: 'hillside' },
}, { rec });
const audio = sound({ on: () => set.get('sound') === 'on' });
const { fx } = feedback({ canSound: () => set.get('sound') === 'on' });

let state = sim.create();
let size = { width: 0, height: 0, dpr: 1 };
let labelObstacles = [];
let lastClock = 0;
let drag = null;
let sliding = null;
let skipClick = '';
let keyboardSource = '';
let marker = null;
let dropNote = null;
let spareDelta = null;
let lastSpare = null;
let nextPane = 'settings';
let trailTime = 0;
let rewardTime = -Infinity;
let shownAudition = '';
let reduced;
let orbit = set.get('look') === 'orbit';
let promotion = null;
let promotionTimer;
let confirmTurn = null;
let ignoreTapsUntil = 0;
let pointerStarted = -Infinity;
const blockTaps = () => { ignoreTapsUntil = performance.now() + 350; };
const ignoringTaps = () => performance.now() < ignoreTapsUntil;
document.addEventListener('pointerdown', event => {
  pointerStarted = performance.now();
  if (ignoringTaps()) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);
document.addEventListener('click', event => {
  if (ignoringTaps() || event.detail && pointerStarted < ignoreTapsUntil) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);
document.addEventListener('keydown', event => {
  if (ignoringTaps() && ['Enter', ' ', 'Escape'].includes(event.key)) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);
for (const dialog of [panel, confirmPanel, promotionPanel]) dialog.addEventListener('close', blockTaps);

playZoom({ surface: '#field' });
const clock = () => { state = sim.elapse(state, Date.now()); };
const save = () => { if (state.stage !== 'title') writeJson(sim.SAVE_KEY, state); };
const isMap = () => state.crewAt !== null;
const trial = () => state.stage === 'steward';
const mapStage = () => state.steward ? 'steward' : 'district';
const nodeAt = key => {
  if (key === 'reserve') return state.buffer && storageAt(state.buffer, 'reserve', mapStage());
  if (key === 'token' && state.steward?.permit === 'tank') return storageAt(state.steward.site, 'token', mapStage());
  return mapNodes(mapStage())[key];
};
const position = (target, [x, y], run) => {
  const frame = layout(size.width, size.height);
  target.style.left = `${frame.x + x * frame.scale}px`;
  target.style.top = `${frame.y + y * frame.sy}px`;
  if (run) target.style.width = `${run * frame.scale + 44}px`;
};
const point = event => {
  const bounds = field.getBoundingClientRect();
  const frame = layout(bounds.width, bounds.height);
  return [(event.clientX - bounds.left - frame.x) / frame.scale, (event.clientY - bounds.top - frame.y) / frame.sy];
};

function makeButton(label, handler, { primary = false, pressed, cls = '' } = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = [primary ? 'primary' : '', cls].filter(Boolean).join(' ');
  button.textContent = label;
  if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
  button.addEventListener('click', handler);
  return button;
}
function playButton(label, kind, value, options) {
  const button = makeButton(label, () => send(sim.action(kind, value)), options);
  button.dataset.input = kind;
  if (value !== undefined) button.dataset.value = value;
  return button;
}
const mapButtons = Object.fromEntries(['station', 'hub', ...sim.DISTRICTS, 'token', 'reserve', ...sim.LATERALS].map(key => {
  const button = makeButton('', event => activateNode(key, event), { cls: 'node' });
  if (key === 'reserve' || key === 'token') button.dataset.storage = key;
  button.setAttribute('aria-label', t(key === 'reserve' ? 'reserveTank' : key));
  el('map-controls').append(button);
  return [key, button];
}));
const ranges = Object.fromEntries(Object.keys(networkValves).map(key => {
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '0';
  input.step = '1';
  input.setAttribute('aria-label', t(key === 'main' ? 'manifoldValve' : key));
  el('network-controls').append(input);
  return [key, input];
}));

const priorityButtons = Object.fromEntries(sim.POLICIES.map(policy => {
  const button = makeButton(t(policy + 'Short'), () => tryValve('main', policy), { cls: 'priority-label' });
  button.setAttribute('aria-label', t(policy));
  el('network-controls').append(button);
  return [policy, button];
}));
const backlineOffer = playButton(t('pipeBuy', { cost: sim.PIPE_COST }), 'buy');
backlineOffer.id = 'backline-offer';
backlineOffer.title = t('pipeBenefit');

function updatePositions() {
  for (const [i, xy] of gatePoints.entries()) position(el('gate' + i), xy, gateRun);
  for (const [key, { at, run }] of Object.entries(networkValves)) position(ranges[key], at, run);
  for (const [key, button] of Object.entries(mapButtons)) {
    const xy = nodeAt(key);
    if (xy) position(button, xy);
  }
  for (const [key, xy] of Object.entries(priorityLabels)) position(priorityButtons[key], xy);
}

function updateLabelObstacles() {
  const { left, top } = field.getBoundingClientRect();
  const controls = [el('inspection'), el('drop-status'), ...(trial() ? Object.values(priorityButtons) : [])];
  labelObstacles = controls.filter(control => !control.hidden).map(control => {
    const rect = control.getBoundingClientRect();
    return { left: rect.left - left, top: rect.top - top, right: rect.right - left, bottom: rect.bottom - top };
  });
}

function resize() {
  const { width, height } = field.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!width || !height || width === size.width && height === size.height && dpr === size.dpr) return;
  if (sliding?.type === 'valve') sliding = null;
  size = { width, height, dpr };
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  updatePositions();
  updateLabelObstacles();
}
new ResizeObserver(resize).observe(field);

function cueSound(kind, bad, at) {
  fx(kind, () => {
    if (bad) audio.tone(157, .14, .05, 'triangle', -25);
    else if (kind === 'dispatch') {
      audio.noise(.22, .045, 1280);
      audio.tone(494, .36, .065, 'sine', 165);
      audio.tone(659, .48, .035);
    } else if (kind === 'handoff' || kind === 'checkpoint') {
      audio.tone(294, .64, .05, 'triangle', 98);
      audio.tone(587, .78, .045, 'sine', 197);
    } else if (kind === 'commit') audio.tone(523, .36, .06, 'sine', 136);
    else audio.tone(kind === 'gate' || kind === 'valve' ? 330 : 494, .07, .035, 'triangle', 22);
  }, () => {
    if (at) marker = { x: at[0], y: at[1], bad, stamp: performance.now() };
  });
}

function startRecord(resume) {
  rec.start({ ...set.snapshot(), version: sim.VERSION, seed: state.seed, resume, stage: state.stage });
  rec.event('start', { version: sim.VERSION, resume });
}

function record(input, prior) {
  const { kind, value } = input;
  if (kind === 'start' || kind === 'again' || kind === 'reopen' || kind === 'refit') startRecord(false);
  if (kind === 'teach') rec.event('teach', { rule: value });
  if (kind === 'unseen') rec.event('audition', { pass: state.audition.pass });
  if (kind === 'handoff') rec.event('handoff', { stage: 'district' });
  if (kind === 'checkpoint') rec.event('checkpoint', { stage: 'steward', rule: state.lesson.kind, buffer: state.buffer });
  if (prior.stage === 'steward' && kind !== 'inspect') {
    const detail = kind === 'valve' ? { station: value.at, value: value.units }
      : kind === 'build' ? { value: state.steward.permit, ...(state.steward.site ? { site: state.steward.site } : {}) } : {};
    rec.event('decision', { kind, shift: prior.steward.committed.length + 1, ...detail });
  }
  if (state.stage === 'end' && prior.stage === 'steward') {
    const data = { permit: state.steward.permit, rule: state.lesson.kind, backline: state.backline,
      delivered: state.result.live.total, side: state.result.sideTotal };
    rec.event('end', data);
    rec.end('charter', data);
  }
}

function finishPromotion() {
  if (!promotion) return;
  clearTimeout(promotionTimer);
  promotion = null;
  if (promotionPanel.open) promotionPanel.close();
  el('stage').focus({ preventScroll: true });
}
function showPromotion(prior) {
  promotion = { prior, start: performance.now() };
  el('promotion-title').textContent = t(state.stage === 'district' ? 'promotionNera' : 'promotionCrew');
  promotionPanel.showModal();
  promotionTimer = setTimeout(finishPromotion, 2800);
}
el('promotion-skip').addEventListener('click', finishPromotion);
promotionPanel.addEventListener('cancel', event => { event.preventDefault(); finishPromotion(); });

function send(input, at) {
  clock();
  const prior = state;
  state = sim.reduce(state, input);
  if (prior === state) return false;
  const { kind } = input;
  const changedScreen = prior.stage !== state.stage || prior.charterRead !== state.charterRead || prior.job !== state.job || prior.audition?.turn !== state.audition?.turn ||
    prior.steward?.committed.length !== state.steward?.committed.length;
  if (changedScreen) {
    blockTaps();
    drag = sliding = null;
  } else if (sliding?.type === 'valve') sliding = null;
  if (kind === 'again' || kind === 'title') lastSpare = spareDelta = null;
  if (kind === 'title') writeJson(sim.SAVE_KEY, state);
  const bad = state.notice === 'dispatchFail' || kind === 'commit' && state.result?.live.passed === false;
  if (kind === 'dispatch' && !bad) rewardTime = performance.now();
  if (kind === 'buy') {
    lastSpare = sim.pipeStock(state);
    spareDelta = { delta: -sim.PIPE_COST, time: performance.now() };
  }
  cueSound(kind, bad, at);
  dropNote = null;
  el('drop-status').hidden = true;
  keyboardSource = '';
  save();
  record(input, prior);
  refresh();
  if (kind === 'handoff' || kind === 'checkpoint') showPromotion(prior);
  else if (prior.stage !== state.stage) el('stage').focus({ preventScroll: true });
  return true;
}

const actionName = value => value >= .5 ? 'local' : 'main';
function tryValve(at, units, from = networkValves[at].at) {
  if (!trial()) return;
  const { draft } = state.steward;
  const i = sim.LATERALS.indexOf(at);
  if (units === (i < 0 ? draft.policy : draft.valves[i])) return;
  if (!send(sim.action('valve', { at, units }), from)) showBoardNote('moveSpent', from);
}

const RANGE_DRAG_PX = 8;
function wireRange(input, { type, key, at, run, max, release }) {
  const clamp = (value, limit) => Math.min(limit, Math.max(0, value));
  const move = event => {
    const distance = event.clientX - sliding.startX;
    sliding.dragging ||= Math.hypot(distance, event.clientY - sliding.startY) >= RANGE_DRAG_PX;
    if (sliding.dragging) sliding.value = clamp(sliding.initial + distance * sliding.max / sliding.runPx, sliding.max);
    return distance;
  };
  input.addEventListener('pointerdown', event => {
    if (event.button !== 0 || input.disabled) return;
    event.preventDefault();
    if (sliding || drag) return;
    input.focus({ preventScroll: true });
    input.setPointerCapture(event.pointerId);
    const frame = layout(size.width, size.height);
    const initial = Number(input.value);
    const limit = max();
    const runPx = run * frame.scale;
    const [x] = point(event);
    const fraction = (x - at[0]) / run + .5;
    const tap = fraction >= 0 && fraction <= 1 ? Math.round(fraction * limit) : initial;
    sliding = { input, type, key, id: event.pointerId, startX: event.clientX, startY: event.clientY,
      initial, tap, dragging: false, value: initial, max: limit, runPx };
  });
  input.addEventListener('pointermove', event => {
    if (sliding?.input === input && sliding.id === event.pointerId) move(event);
  });
  input.addEventListener('pointerup', event => {
    if (sliding?.input !== input || sliding.id !== event.pointerId) return;
    event.preventDefault();
    const distance = move(event);
    const { initial, tap, dragging, value, max: limit } = sliding;
    sliding = null;
    let units = dragging ? Math.round(value) : tap;
    if (type === 'gate' && units === initial && Math.abs(distance) >= RANGE_DRAG_PX) {
      units = clamp(initial + Math.sign(distance), limit);
    }
    if (units !== initial) release(units);
    refreshRanges();
  });
  const abort = event => {
    if (sliding?.input === input && sliding.id === event.pointerId) {
      sliding = null;
      refreshRanges();
    }
  };
  input.addEventListener('pointercancel', abort);
  input.addEventListener('lostpointercapture', abort);
  input.addEventListener('input', () => {
    if (sliding?.input === input) return;
    if (!ignoringTaps()) release(Number(input.value));
    refreshRanges();
  });
}
for (const [i, at] of gatePoints.entries()) {
  wireRange(el('gate' + i), { type: 'gate', key: i, at, run: gateRun, max: () => sim.order(state).supply,
    release: units => send(sim.action('gate', { at: i, units }), at) });
}
for (const [key, { at, run }] of Object.entries(networkValves)) {
  const idx = sim.LATERALS.indexOf(key);
  wireRange(ranges[key], { type: 'valve', key, at, run, max: () => key === 'main' ? 1 : sim.shiftBrief(state).needs[idx],
    release: units => tryValve(key, key === 'main' ? actionName(units) : units) });
}

function hitNode(key, event) {
  const { left, right, top, bottom } = mapButtons[key].getBoundingClientRect();
  return event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
}
function canDrag(key) {
  return state.stage === 'district' && ['hub', 'reserve'].includes(key) ||
    trial() && (['token', 'reserve'].includes(key) || sim.DISTRICTS.includes(key) && !sim.buildingLocked(state));
}
function showBoardNote(key, at) {
  dropNote = { time: performance.now() };
  const note = el('drop-status');
  note.textContent = t(key);
  note.hidden = false;
  const frame = layout(size.width, size.height);
  const { width, height } = note.getBoundingClientRect();
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  note.style.left = clamp(frame.x + at[0] * frame.scale - width / 2, 4, size.width - width - 4) + 'px';
  note.style.top = clamp(frame.y + at[1] * frame.sy + 10, 4, size.height - height - 4) + 'px';
  updateLabelObstacles();
  cueSound('build', true, at);
}
function finishBuild(from, to, at) {
  if (from === 'reserve') return showBoardNote('storageFixed', at);
  if (state.stage === 'district') {
    if (to && send(sim.action('link', to), nodeAt(to))) return;
    return showBoardNote(!to ? 'linkMiss' : state.links.includes(to) ? 'linkExists' : 'linkBlocked', at);
  }
  if (sim.buildingLocked(state)) return showBoardNote('constructionLocked', at);
  if (to && send(sim.action('build', { from, to }), nodeAt(to))) return;
  showBoardNote(!to || from === to ? 'buildMiss' : 'buildAlready', at);
}
function activateNode(key, event) {
  if (event.detail && skipClick === key) return;
  if (key === 'reserve') return showBoardNote('storageFixed', nodeAt(key));
  if (key === 'token' && trial() && sim.buildingLocked(state)) return showBoardNote('constructionLocked', nodeAt(key));
  if (event.detail === 0 && trial() && canDrag(key)) {
    if (keyboardSource && sim.DISTRICTS.includes(key) && key !== keyboardSource) {
      finishBuild(keyboardSource, key, mapNodes('steward')[key]);
    } else {
      keyboardSource = keyboardSource === key ? '' : key;
      refresh();
    }
    return;
  }
  if (state.stage === 'district' && sim.DISTRICTS.includes(key)) {
    if (state.links.includes(key) && !state.district && state.links.length === 2 && state.buffer !== key) {
      send(sim.action('buffer', key), mapNodes('district')[key]);
      return;
    }
    if (event.detail === 0 && !state.links.includes(key) && (key !== 'terrace' || state.traced)) {
      send(sim.action('link', key), mapNodes('district')[key]);
      return;
    }
  }
  if (key === 'token' && trial()) {
    showBoardNote('tokenHelp', nodeAt(key));
  } else send(sim.action('inspect', key), nodeAt(key));
}
for (const [key, button] of Object.entries(mapButtons)) {
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag || sliding || !canDrag(key)) return;
    skipClick = '';
    const [x, y] = point(event);
    drag = { kind: key, id: event.pointerId, x, y, startX: event.clientX, startY: event.clientY, active: false };
    button.setPointerCapture(event.pointerId);
  });
  const move = event => {
    [drag.x, drag.y] = point(event);
    drag.active ||= Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 6;
  };
  button.addEventListener('pointermove', event => { if (drag?.id === event.pointerId) move(event); });
  const abort = event => { if (drag?.id === event.pointerId) drag = null; };
  button.addEventListener('pointercancel', abort);
  button.addEventListener('lostpointercapture', abort);
  button.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    move(event);
    const { active, x, y } = drag;
    drag = null;
    if (!active) return;
    skipClick = key;
    setTimeout(() => { if (skipClick === key) skipClick = ''; }, 350);
    const destination = sim.DISTRICTS.find(target => hitNode(target, event));
    finishBuild(key, destination, [x, y]);
  });
}

function tenderCue() {
  const job = sim.order(state);
  const issue = sim.splitIssue(job, state.gates);
  if (state.notice === 'dispatchPass') return t('dispatchPass');
  if (state.notice !== 'dispatchFail' || !issue) return t('manualCue');
  const key = issue.key === 'inletUnder' && issue.n === 1 ? 'inletUnderOne' : issue.key;
  return t(key, issue);
}

function refreshRanges() {
  if (state.stage === 'tender') {
    const job = sim.order(state);
    const flow = sim.split(job, state.gates);
    for (const [i, name] of ['clinicGate', 'cisternGate'].entries()) {
      const input = el('gate' + i);
      input.max = job.supply;
      input.value = state.gates[i];
      input.setAttribute('aria-label', t(name));
      input.setAttribute('aria-valuetext', t('water', { n: state.gates[i] }));
    }
    el('field-label').textContent = [
      t('feed', { n: job.supply }),
      t('clinic') + ' ' + t('clinicRead', { given: flow.clinicGate, need: flow.need }),
      t('cistern') + ' ' + t('cisternRead', { given: flow.bankGate, cap: job.cap }),
    ].join(t('separator'));
  }
  if (!trial()) return;
  const { draft } = state.steward;
  const brief = sim.shiftBrief(state);
  const visible = sim.hasPriorityValve(state);
  ranges.main.hidden = !visible;
  ranges.main.max = 1;
  ranges.main.value = Number(draft.policy === 'local');
  ranges.main.setAttribute('aria-valuetext', t(draft.policy));
  for (const [key, button] of Object.entries(priorityButtons)) {
    button.hidden = !visible;
    button.setAttribute('aria-pressed', String(draft.policy === key));
  }
  for (const [i, key] of sim.LATERALS.entries()) {
    const input = ranges[key];
    input.max = brief.needs[i];
    input.value = draft.valves[i];

    input.setAttribute('aria-valuetext', t('level', { given: draft.valves[i], need: brief.needs[i] }));
  }
  el('field-label').textContent = t('stewardA11y', { n: brief.turn + 1, main: brief.main, side: brief.side, moves: brief.moves - draft.moves });
}

function refreshMap() {
  el('map-controls').hidden = !isMap();
  if (!isMap()) return;
  for (const [key, button] of Object.entries(mapButtons)) {
    button.hidden = key === 'hub' && Boolean(state.steward) ||
      key === 'token' && !(state.steward?.permit === 'tank' || trial() && !sim.buildingLocked(state)) ||
      key === 'reserve' && !state.buffer ||
      sim.LATERALS.includes(key) && !state.steward;
    button.classList.toggle('build-source', canDrag(key));
    button.classList.toggle('build-pulse', trial() && !state.steward.permit && (key === 'token' || sim.DISTRICTS.includes(key)));
    button.setAttribute('aria-pressed', String(keyboardSource === key || state.inspect === key));
    const name = key === 'reserve' ? t('reserveTank') : key === 'token' && state.steward?.permit === 'tank' ? t('closedCistern') :
      key === 'station' && state.neraChecked
      ? t('station') + t('separator') + t(state.lesson.kind + 'Name') : t(key);
    button.setAttribute('aria-label', name);
    button.title = name;
  }
  updatePositions();
  const key = state.inspect;
  const status = el('inspection');
  let message = '';
  if (state.stage === 'district' && key && key !== 'station') {
    message = t(key === 'terrace' && !state.traced ? 'hubCue' : key + 'Read');
  } else if (state.steward && key === 'station') {
    const crew = sim.operation(state);
    message = t('stationRead', { rule: t(state.lesson.kind + 'Name'), clinic: crew.clinic, tank: crew.tank });
  } else if (state.steward && key && [...sim.DISTRICTS, ...sim.LATERALS].includes(key)) {
    const row = state.result?.live.turns[2] ?? state.ghost ?? state.steward.committed.at(-1)?.row;
    const i = sim.DISTRICTS.indexOf(key);
    if (row) message = t('stationLevel', { name: t(key), n: i < 0 ? row.sideGiven[sim.LATERALS.indexOf(key)] : row.given[i] });
  }
  status.textContent = message;
  status.hidden = !message;
}

function stewardCue() {
  const { steward: { permit, site, draft, committed }, ghost } = state;
  const brief = sim.shiftBrief(state);
  if (keyboardSource) return t('keyboardBuild');
  if (!permit) return t('commitBuild') + ' ' + t('buildCue');
  const valveCue = draft.valves.some(Boolean) ? '' : t('commitValve') + ' ';
  const shortage = valveCue + t('shortageCue', { side: brief.side, need: brief.needs.reduce((a, b) => a + b, 0), priority: t(sim.LATERALS[brief.priority]) });
  const moves = t(sim.hasPriorityValve(state) ? 'moveCue' : 'undoCue');
  if (sim.currentShift(state).sideOver) return t('sideOver', { n: sim.currentShift(state).sideOver }) + ' ' + shortage;
  if (ghost) return t('ghostCue') + ' ' + shortage;
  if (draft.moves === 0) {
    if (!committed.length) return [permit === 'cross' ? t('crossBuilt') : t('cisternBuilt', { site: t(site) }), shortage, moves].join(' ');
    const prev = committed.at(-1).row;
    const win = prev.given.every(units => units === 3) && sim.sideOrderMet(sim.shiftBrief(state, brief.turn - 1), prev);
    return [t(win ? 'shiftHeld' : 'shiftMissed', { n: brief.turn }), shortage, moves].join(' ');
  }
  return draft.moves === brief.moves ? shortage + ' ' + t('moveSpent') : shortage;
}

function askCommit() {
  if (!sim.canCommit(state)) return;
  confirmTurn = state.steward.committed.length;
  el('confirm-title').textContent = t('confirmTitle', { n: confirmTurn + 1 });
  confirmPanel.showModal();
  blockTaps();
  el('keep-tuning').focus();
}
el('keep-tuning').addEventListener('click', () => confirmPanel.close());
el('confirm-shift').addEventListener('click', () => {
  const turn = confirmTurn;
  confirmPanel.close();
  if (send(sim.action('commit', turn)) && trial()) ranges.mill.focus({ preventScroll: true });
});
confirmPanel.addEventListener('close', () => { confirmTurn = null; });

function refresh() {
  const held = document.activeElement;
  const { stage } = state;
  const ending = stage === 'end' && state.charterRead;
  el('tray').dataset.stage = stage;
  el('stage').hidden = stage === 'title';
  el('stage').textContent = stage === 'title' ? '' : t(stage === 'end' && !ending ? 'report' : stage);
  el('heading').hidden = stage === 'title';
  el('masthead').hidden = el('recording').hidden = stage !== 'title';
  el('gates').hidden = stage !== 'tender';
  el('network-controls').hidden = !trial();
  el('finish').hidden = !ending;
  el('field-label').textContent = t('field');
  actions.replaceChildren();
  choices.replaceChildren();
  el('finish').replaceChildren();
  const primary = sim.primary(state);
  let label = primary?.kind;
  let cue = '';

  if (stage === 'title') { cue = t('titleLine'); label = 'launch'; }
  if (stage === 'tender') cue = tenderCue();
  if (stage === 'lesson') {
    cue = t(state.lesson ? 'teachingSelected' : 'teachingCue');
    const row = document.createElement('div');
    row.className = 'choice-row';
    for (const option of sim.lessonOptions(state)) {
      const [clinic, tank] = option.gates ?? [];
      const details = t(option.kind, { clinic, tank });
      const b = playButton(option.kind === 'fixed' ? details : t(option.kind + 'Name'), 'teach', option.kind, { pressed: state.lesson?.kind === option.kind });
      b.title = details;
      (option.kind === 'fixed' ? choices : row).append(b);
    }
    choices.prepend(row);
    if (state.lesson && state.lesson.kind !== 'fixed') cue = t(state.lesson.kind);
    label = 'auditionStart';
  }
  if (stage === 'audition') {
    const flow = sim.split(sim.order(state), sim.prescribe(state.lesson, sim.order(state)));
    cue = t(flow.ok && (state.audition.turn === 0 || state.audition.pass) ? 'auditionPass' : state.audition.turn === 1 ? 'auditionAgain' : 'auditionFail');
    if (shownAudition !== state.audition.turn) {
      trailTime = performance.now();
      shownAudition = state.audition.turn;
    }
  } else shownAudition = '';
  if (stage === 'district') {
    if (state.district) cue = t(state.neraChecked ? 'districtAfterCheck' : 'districtPass', { buffer: t(state.buffer) });
    else if (!state.traced) cue = t('hubCue');
    else if (state.links.length < 2) cue = t('linkCue');
    else if (state.buffer) cue = t('districtReady', { buffer: t(state.buffer) });
    else cue = t('bufferCue');
  }
  if (trial()) {
    cue = stewardCue();
    const forecastIssue = !state.steward.permit ? 'forecastBuild' : !state.forecasts ? 'forecastSpent' : state.ghost ? 'forecastShowing' : null;
    const forecast = playButton(t(forecastIssue ?? 'forecast', { n: state.forecasts }), 'forecast');
    forecast.disabled = Boolean(forecastIssue);
    actions.append(forecast);
    const reset = playButton(t('resetShift'), 'resetShift');
    reset.disabled = !state.steward.draft.moves;
    actions.append(reset);
    const issue = sim.commitIssue(state);
    const commit = makeButton(t('commit'), askCommit, { primary: true, cls: 'commit' });
    commit.dataset.input = 'askCommit';
    commit.disabled = Boolean(issue);
    if (issue) commit.title = t(issue);
    actions.append(commit);
    choices.append(backlineOffer);
  }
  if (ending) {
    const passed = state.result?.live.passed ?? true;
    const repair = sim.charterRepair(state);
    for (const line of [t(passed ? 'endLine1' : 'imperfect'),
      repair ? t(repair.key, { ...repair, station: t(repair.station) }) : t(passed ? 'endLine2' : 'oldImperfect')]) {
      const p = document.createElement('p');
      p.textContent = line;
      el('finish').append(p);
    }
    actions.append(playButton(t('titleReturn'), 'title'));
    if (state.steward) actions.append(playButton(t('reopen'), 'reopen'));
    actions.append(playButton(t('again'), 'again', undefined, { primary: true }));
    if (state.steward && !passed) actions.append(playButton(t('refit'), 'refit'));
  }

  if (primary && !trial()) actions.prepend(playButton(t(label), primary.kind, primary.value, { primary: true }));
  el('cue').hidden = !cue;
  el('cue').textContent = cue;
  refreshRanges();
  refreshMap();
  updateLabelObstacles();
  updateSpareButton();
  if (held?.dataset?.input) {
    const focus = [...document.querySelectorAll('[data-input]')].find(button => button.dataset.input === held.dataset.input && button.dataset.value === held.dataset.value);
    focus?.focus({ preventScroll: true });
  }
}

function updateSpareButton() {
  const spare = el('spares');
  spare.hidden = !isMap();
  if (!isMap()) { el('pipe-delta').hidden = true; return; }
  const n = sim.pipeStock(state);
  if (lastSpare !== null && n !== lastSpare) spareDelta = { delta: n - lastSpare, time: performance.now() };
  lastSpare = n;
  const delta = spareDelta && performance.now() - spareDelta.time < 4500 ? spareDelta.delta : 0;
  el('pipe-count').textContent = t('pipeShort') + ' ' + n;
  const note = el('pipe-delta');
  const message = delta ? t(delta > 0 ? 'pipeCrew' : 'pipeSpent', { n: Math.abs(delta) }) : '';
  if (note.textContent !== message) note.textContent = message;
  note.hidden = !delta;
  backlineOffer.hidden = !sim.canBuyBackline(state);
  choices.classList.toggle('no-offer', trial() && backlineOffer.hidden);
  spare.setAttribute('aria-label', t('pipeShort') + ' ' + t('pipeCount', { n, max: sim.PIPE_CAP }) + ' ' + el('pipe-delta').textContent);
  spare.title = t('pipeRate', { seconds: sim.PIPE_PERIOD / 1000 });
}

function updateShop() {
  if (!panel.open || nextPane !== 'spares') return;
  const host = el('pipe-shop');
  const n = sim.pipeStock(state);
  const locked = !sim.canLayBackline(state);
  const key = [n, state.backline, state.stage, locked].join(':');
  if (host.dataset.stock === key) return;
  host.dataset.stock = key;
  host.replaceChildren();
  for (const line of [t('pipeRate', { seconds: sim.PIPE_PERIOD / 1000 }), t(state.backline ? 'pipeLaid' : 'pipeBenefit')]) {
    const p = document.createElement('p');
    p.textContent = line;
    host.append(p);
  }
  if (state.backline) return;
  const button = makeButton(t('pipeBuy', { cost: sim.PIPE_COST }), () => {
    send(sim.action('buy'));
    panel.close();
  }, { primary: true });
  button.disabled = n < sim.PIPE_COST || locked;
  if (locked) button.textContent = t('pipeLocked');
  else if (n < sim.PIPE_COST) button.textContent = t('pipeWait', { n, cost: sim.PIPE_COST });
  host.append(button);
}

function openPanel(pane) {
  nextPane = pane;
  const prefs = pane === 'settings';
  el('panel-title').textContent = t(prefs ? 'settings' : 'pipeShort');
  el('preferences').hidden = el('panel-recording').hidden = !prefs;
  el('pipe-shop').hidden = prefs;
  panel.showModal();
  blockTaps();
  cueSound(pane, false);
  updateShop();
}
function updateMotion() {
  reduced = set.get('motion') === 'reduced';
  document.body.dataset.motion = reduced ? 'reduced' : 'full';
}
const redrawSettings = set.panel(el('preferences'), {
  label: key => t(key),
  name: (_, value) => t(value),
  onChange: (key, value) => {
    updateMotion();
    orbit = set.get('look') === 'orbit';
    document.body.dataset.look = set.get('look');
    if (key !== 'sound' || value === 'on') cueSound('setting', false);
  },
});
reducedMotion.addEventListener?.('change', () => {
  const previous = reduced;
  updateMotion();
  if (reduced !== previous) redrawSettings();
});
el('options').addEventListener('click', () => openPanel('settings'));
el('spares').addEventListener('click', () => openPanel('spares'));
el('close-panel').addEventListener('click', () => panel.close());

function liveDraft() {
  if (!sliding) return {};
  if (sliding.type === 'gate') {
    const gateDraft = state.gates.map((value, i) => sliding.key === i ? sliding.value : value);
    return { gateDraft };
  }
  if (trial()) {
    const { draft } = state.steward;
    const { key: valve, initial, value, max } = sliding;
    const units = Math.round(value);
    const networkDraft = valve === 'main' ? { ...draft, policy: actionName(units) } :
      { ...draft, valves: draft.valves.map((prior, i) => sim.LATERALS[i] === valve ? units : prior) };
    return { networkDraft, valvePreview: { valve, initial, units, fraction: value / max } };
  }
  return {};
}

function frame(now) {
  if (!document.hidden && now - lastClock >= 350) {
    lastClock = now;
    clock();
    updateSpareButton();
    updateShop();
  }
  if (dropNote && now - dropNote.time >= 3000) {
    el('drop-status').hidden = true;
    dropNote = null;
    updateLabelObstacles();
  }
  const age = marker ? (now - marker.stamp) / 1000 : 1;
  if (size.width && size.height) {
    paint(ctx, size, state, {
      seconds: now / 1000, reduced, orbit, auditionAge: (now - trailTime) / 1000, rewardAge: (now - rewardTime) / 1000, drag,
      priorityVisible: trial() && !ranges.main.hidden, backlineOffer: sim.canBuyBackline(state),
      labelObstacles,
      marker: age < .42 ? { ...marker, age } : null,
      promotion: promotion && { prior: promotion.prior, age: (now - promotion.start) / 1000 }, ...liveDraft(),
    });
  }
  requestAnimationFrame(frame);
}

document.title = t('title') + t('separator') + t('chapter');
document.body.dataset.look = set.get('look');
updateMotion();
el('heading').textContent = t('chapter');
el('title').textContent = t('title');
el('chapter').textContent = t('chapter');
el('edition').textContent = t('build', { version: sim.VERSION });
el('options').setAttribute('aria-label', t('settings'));
el('close-panel').textContent = t('closeSettings');
el('promotion-tap').textContent = t('promotionTap');
el('keep-tuning').textContent = t('keepTuning');
el('confirm-shift').textContent = t('confirmCommit');
rec.notice(el('recording'));
rec.toggle(el('panel-recording'));
refresh();
resize();
if (saved) {
  requestAnimationFrame(() => {
    state = sim.elapse(saved, Date.now());
    blockTaps();
    if (state.stage !== 'end') startRecord(true);
    refresh();
    resize();
  });
}
addEventListener('pagehide', () => { clock(); save(); });
document.addEventListener('visibilitychange', () => { clock(); if (document.hidden) save(); });
requestAnimationFrame(frame);
