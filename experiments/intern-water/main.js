import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import { sound } from '../kit/audio.js';
import { readJson, writeJson } from '../kit/save.js';
import { feedback } from '../kit/fx.js';
import { playZoom } from '../kit/zoom.js';
import * as sim from './sim.js';
import { gatePoints, gateRun, layout, mapNodes, networkValves, paint } from './art.js';
import { t } from './words.js';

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
let lastClock = 0;
let drag = null;
let sliding = null;
let skipClick = '';
let keyboardSource = '';
let marker = null;
let buildMessage = '';
let spareDelta = null;
let lastSpare = null;
let nextPane = 'settings';
let trailTime = 0;
let rewardTime = -Infinity;
let shownAudition = '';
let reduced = set.get('motion') === 'reduced';
let orbit = set.get('look') === 'orbit';
let promotion = null;
let promotionTimer;
let confirmTurn = null;

playZoom({ surface: '#field' });
const clock = () => { state = sim.elapse(state, Date.now()); };
const save = () => { if (state.stage !== 'title') writeJson(sim.SAVE_KEY, state); };
const isMap = () => state.crewAt !== null;
const trial = () => state.stage === 'steward';
const mapStage = () => state.steward ? 'steward' : 'district';
const position = (target, [x, y], width) => {
  const frame = layout(size.width, size.height);
  target.style.left = `${frame.x + x * frame.scale}px`;
  target.style.top = `${frame.y + y * frame.sy}px`;
  if (width) target.style.width = `${width * frame.scale}px`;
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
const mapButtons = Object.fromEntries(['station', 'hub', ...sim.DISTRICTS, 'token', ...sim.LATERALS].map(key => {
  const button = makeButton('', event => activateNode(key, event), { cls: 'node' });
  button.setAttribute('aria-label', t(key));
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

function updatePositions() {
  for (const [i, xy] of gatePoints.entries()) position(el('gate' + i), xy, gateRun + 31);
  for (const [key, { at, run }] of Object.entries(networkValves)) position(ranges[key], at, run + 20);
  for (const [key, xy] of Object.entries(mapNodes(mapStage()))) position(mapButtons[key], xy);
}

function resize() {
  const { width, height } = field.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!width || !height || width === size.width && height === size.height && dpr === size.dpr) return;
  size = { width, height, dpr };
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  updatePositions();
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
  if (kind === 'start') startRecord(false);
  if (kind === 'teach') rec.event('teach', { rule: value });
  if (kind === 'unseen') rec.event('audition', { pass: state.audition.pass });
  if (kind === 'handoff') rec.event('handoff', { stage: 'district' });
  if (kind === 'checkpoint') rec.event('checkpoint', { stage: 'steward', rule: state.lesson.kind, buffer: state.buffer });
  if (prior.stage === 'steward' && kind !== 'inspect') {
    const detail = kind === 'valve' ? { station: value.at, value: value.units }
      : kind === 'build' ? { value: state.steward.permit, ...(state.steward.site ? { site: state.steward.site } : {}) } : {};
    rec.event('decision', { kind, shift: prior.steward.committed.length + 1, ...detail });
  }
  if (state.stage === 'end' && prior.stage !== 'end') {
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
  el('promotion-title').textContent = t(state.stage);
  el('promotion-helper').textContent = t(state.stage === 'district' ? 'promotionNera' : 'promotionCrew');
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
  const bad = state.notice === 'dispatchFail' || kind === 'commit' && state.stage === 'review';
  if (kind === 'dispatch' && !bad) rewardTime = performance.now();
  if (kind === 'buy') {
    lastSpare = sim.pipeStock(state);
    spareDelta = { delta: -sim.PIPE_COST, time: performance.now() };
  }
  cueSound(kind, bad, at);
  buildMessage = '';
  keyboardSource = '';
  save();
  record(input, prior);
  refresh();
  if (kind === 'handoff' || kind === 'checkpoint') showPromotion(prior);
  else if (prior.stage !== state.stage) el('stage').focus({ preventScroll: true });
  return true;
}

const actionName = value => value === 0 ? 'main' : value === 2 ? 'local' : null;
function wireRange(input, at, run, max, release) {
  const move = event => {
    const [x] = point(event);
    sliding.value = Math.min(1, Math.max(0, (x - at[0]) / run + .5)) * max();
  };
  input.addEventListener('pointerdown', event => {
    if (event.button !== 0 || sliding || input.disabled) return;
    event.preventDefault();
    input.focus({ preventScroll: true });
    input.setPointerCapture(event.pointerId);
    sliding = { input, id: event.pointerId, value: 0 };
    move(event);
  });
  input.addEventListener('pointermove', event => {
    if (sliding?.input === input && sliding.id === event.pointerId) move(event);
  });
  input.addEventListener('pointerup', event => {
    if (sliding?.input !== input || sliding.id !== event.pointerId) return;
    event.preventDefault();
    move(event);
    const value = Math.round(sliding.value);
    sliding = null;
    release(value);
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
    release(Number(input.value));
    refreshRanges();
  });
}
for (const [i, at] of gatePoints.entries()) {
  wireRange(el('gate' + i), at, gateRun, () => sim.order(state).supply, units => send(sim.action('gate', { at: i, units }), at));
}
for (const [key, { at, run }] of Object.entries(networkValves)) {
  const input = ranges[key];
  const idx = sim.LATERALS.indexOf(key);
  const max = () => key === 'main' ? 2 : sim.shiftBrief(state).needs[idx];
  wireRange(input, at, run, max, units => {
    const value = key === 'main' ? actionName(units) : units;
    if (value !== null) send(sim.action('valve', { at: key, units: value }), at);
  });
}
ranges.main.addEventListener('keydown', event => {
  const policy = { ArrowLeft: 'main', ArrowDown: 'main', ArrowRight: 'local', ArrowUp: 'local' }[event.key];
  if (!policy || ranges.main.disabled) return;
  event.preventDefault();
  send(sim.action('valve', { at: 'main', units: policy }), networkValves.main.at);
});

function hitNode(key, event) {
  const { left, right, top, bottom } = mapButtons[key].getBoundingClientRect();
  return event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
}
function canDrag(key) {
  return state.stage === 'district' && key === 'hub' ||
    trial() && !sim.buildingLocked(state) && (key === 'token' || sim.DISTRICTS.includes(key));
}
function finishBuild(from, to, at) {
  if (state.stage === 'district') {
    if (to && send(sim.action('link', to), mapNodes('district')[to])) return;
    buildMessage = !to ? 'linkMiss' : state.links.includes(to) ? 'linkExists' : 'linkBlocked';
  } else {
    if (to && send(sim.action('build', { from, to }), mapNodes('steward')[to])) return;
    buildMessage = !to || from === to ? 'buildMiss' : 'buildAlready';
  }
  cueSound('build', true, at);
  refresh();
}
function activateNode(key, event) {
  if (event.detail && skipClick === key) return;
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
    buildMessage = 'tokenHelp';
    refresh();
  } else send(sim.action('inspect', key), mapNodes(mapStage())[key]);
}
for (const [key, button] of Object.entries(mapButtons)) {
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag || !canDrag(key)) return;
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
  if (state.notice === 'dispatchFail' && issue) return t(issue.key, issue);
  return t('manualCue');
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
  const { draft, permit } = state.steward;
  const brief = sim.shiftBrief(state);
  const locked = !permit || draft.moves === brief.moves;
  ranges.main.max = 2;
  ranges.main.value = draft.policy === 'main' ? 0 : draft.policy === 'local' ? 2 : 1;
  ranges.main.setAttribute('aria-valuetext', t(draft.policy ? draft.policy + 'Short' : 'valveShut'));
  ranges.main.disabled = locked;
  for (const [i, key] of sim.LATERALS.entries()) {
    const input = ranges[key];
    input.max = brief.needs[i];
    input.value = draft.valves[i];
    input.disabled = locked;
    input.setAttribute('aria-valuetext', t('level', { given: draft.valves[i], need: brief.needs[i] }));
  }
  el('field-label').textContent = t('stewardA11y', { n: brief.turn + 1, main: brief.main, side: brief.side, moves: brief.moves - draft.moves });
}

function refreshMap() {
  el('map-controls').hidden = !isMap();
  if (!isMap()) return;
  for (const [key, button] of Object.entries(mapButtons)) {
    button.hidden = key === 'hub' && Boolean(state.steward) ||
      key === 'token' && !(trial() && !sim.buildingLocked(state)) ||
      sim.LATERALS.includes(key) && !state.steward;
    button.classList.toggle('build-source', canDrag(key));
    button.setAttribute('aria-pressed', String(keyboardSource === key || state.inspect === key));
    const name = key === 'station' && state.neraChecked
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
  if (buildMessage) return t(buildMessage);
  if (!permit) return t('buildCue');
  if (draft.moves === 0 && !committed.length) return (permit === 'cross' ? t('crossBuilt') : t('cisternBuilt', { site: t(site) })) + ' ' + t('firstValves');
  if (draft.moves === 0) {
    const previous = committed.at(-1).row;
    const main = previous.given[0] + previous.given[1];
    const lateral = previous.sideGiven.reduce((a, b) => a + b, 0);
    const win = main === 6 && lateral === [4, 5][brief.turn - 1];
    const last = t(win ? 'shiftHeld' : 'shiftMissed', { n: brief.turn });
    return last + ' ' + (brief.turn === 2 ? t('closureCue', { priority: t(sim.LATERALS[brief.priority]) }) : t('secondCue'));
  }
  if (sim.currentShift(state).sideOver) return t('sideOver', { n: sim.currentShift(state).sideOver });
  if (ghost) return t('ghostCue');
  if (draft.moves === brief.moves && !sim.canCommit(state)) return t('resetCue');
  if (brief.turn === 2) return t('closureCue', { priority: t(sim.LATERALS[brief.priority]) });
  return t('tuneCue');
}

function askCommit() {
  if (!sim.canCommit(state)) return;
  confirmTurn = state.steward.committed.length;
  el('confirm-title').textContent = t('confirmTitle', { n: confirmTurn + 1 });
  confirmPanel.showModal();
  el('keep-tuning').focus();
}
el('keep-tuning').addEventListener('click', () => confirmPanel.close());
el('confirm-shift').addEventListener('click', () => {
  const turn = confirmTurn;
  confirmPanel.close();
  if (send(sim.action('commit', turn)) && trial()) ranges.main.focus({ preventScroll: true });
});
confirmPanel.addEventListener('close', () => { confirmTurn = null; });

function refresh() {
  const held = document.activeElement;
  const { stage } = state;
  const ending = stage === 'end' && state.charterRead;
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
    if (buildMessage) cue = t(buildMessage);
    else if (state.district) cue = t(state.neraChecked ? 'districtAfterCheck' : 'districtPass', { buffer: t(state.buffer) });
    else if (!state.traced) cue = t('hubCue');
    else if (state.links.length < 2) cue = t('linkCue');
    else if (state.buffer) cue = t('districtReady', { buffer: t(state.buffer) });
    else cue = t('bufferCue');
  }
  if (trial()) {
    cue = stewardCue();
    const forecast = playButton(t('forecast', { n: state.forecasts }), 'forecast');
    forecast.disabled = primary?.kind !== 'forecast';
    actions.append(forecast);
    const reset = playButton(t('resetShift'), 'resetShift');
    reset.disabled = !state.steward.draft.moves;
    actions.append(reset);
    const commit = makeButton(t('commit'), askCommit, { primary: true, cls: 'commit' });
    commit.dataset.input = 'askCommit';
    commit.disabled = !sim.canCommit(state);
    actions.append(commit);
  }
  if (stage === 'review') {
    const { live, sideTotal } = state.result;
    cue = t('reviewLine', { main: live.total, side: sideTotal });
    actions.append(playButton(t('refit'), 'refit'));
  }
  if (stage === 'end' && !ending) cue = t('resultCue');
  if (ending) {
    for (const key of [state.legacyEnd ? 'held' : 'endLine1', 'endLine2']) {
      const p = document.createElement('p');
      p.textContent = t(key);
      el('finish').append(p);
    }
    actions.append(makeButton(t('return'), () => {
      state = sim.create();
      lastSpare = spareDelta = null;
      writeJson(sim.SAVE_KEY, state);
      refresh();
    }));
  }

  if (primary && !trial()) actions.prepend(playButton(t(label), primary.kind, primary.value, { primary: true }));
  el('cue').hidden = !cue;
  el('cue').textContent = cue;
  refreshRanges();
  refreshMap();
  updateSpareButton();
  if (held?.dataset?.input) {
    const focus = [...document.querySelectorAll('[data-input]')].find(button => button.dataset.input === held.dataset.input && button.dataset.value === held.dataset.value);
    focus?.focus({ preventScroll: true });
  }
}

function updateSpareButton() {
  const spare = el('spares');
  spare.hidden = !isMap();
  if (!isMap()) return;
  const n = sim.pipeStock(state);
  if (lastSpare !== null && n !== lastSpare) spareDelta = { delta: n - lastSpare, time: performance.now() };
  lastSpare = n;
  const delta = spareDelta && performance.now() - spareDelta.time < 4500 ? spareDelta.delta : 0;
  el('pipe-count').textContent = t('pipeShort') + ' ' + n;
  el('pipe-delta').textContent = delta ? t(delta > 0 ? 'pipeCrew' : 'pipeSpent', { n: Math.abs(delta) }) : '';
  spare.setAttribute('aria-label', t('pipeShort') + ' ' + t('pipeCount', { n, max: sim.PIPE_CAP }) + ' ' + el('pipe-delta').textContent);
  spare.title = t('pipeRate', { seconds: sim.PIPE_PERIOD / 1000 });
}

function updateShop() {
  if (!panel.open || nextPane !== 'spares') return;
  const host = el('pipe-shop');
  const n = sim.pipeStock(state);
  const locked = sim.buildingLocked(state);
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
  cueSound(pane, false);
  updateShop();
}
set.panel(el('preferences'), {
  label: key => t(key),
  name: (_, value) => t(value),
  onChange: (key, value) => {
    reduced = set.get('motion') === 'reduced';
    orbit = set.get('look') === 'orbit';
    document.body.dataset.look = set.get('look');
    if (key !== 'sound' || value === 'on') cueSound('setting', false);
  },
});
reducedMotion.addEventListener?.('change', () => { reduced = set.get('motion') === 'reduced'; });
el('options').addEventListener('click', () => openPanel('settings'));
el('spares').addEventListener('click', () => openPanel('spares'));
el('close-panel').addEventListener('click', () => panel.close());

function liveDraft() {
  if (!sliding) return {};
  if (state.stage === 'tender') {
    const gateDraft = state.gates.map((value, i) => sliding.input === el('gate' + i) ? sliding.value : value);
    return { gateDraft };
  }
  if (trial()) {
    const { draft } = state.steward;
    if (sliding.input === ranges.main) {
      return { mainFraction: sliding.value / 2, networkDraft: { ...draft, policy: actionName(Math.round(sliding.value)) } };
    }
    return { networkDraft: { ...draft, valves: draft.valves.map((value, i) => sliding.input === ranges[sim.LATERALS[i]] ? sliding.value : value) } };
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
  const age = marker ? (now - marker.stamp) / 1000 : 1;
  if (size.width && size.height) {
    paint(ctx, size, state, {
      seconds: now / 1000, reduced, orbit, auditionAge: (now - trailTime) / 1000, rewardAge: (now - rewardTime) / 1000, drag,
      marker: age < .42 ? { ...marker, age } : null,
      promotion: promotion && { prior: promotion.prior, age: (now - promotion.start) / 1000 }, ...liveDraft(),
    });
  }
  requestAnimationFrame(frame);
}

document.title = t('title') + t('separator') + t('chapter');
document.body.dataset.look = set.get('look');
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
    if (state.stage !== 'end') startRecord(true);
    refresh();
    resize();
  });
}
addEventListener('pagehide', () => { clock(); save(); });
document.addEventListener('visibilitychange', () => { clock(); if (document.hidden) save(); });
requestAnimationFrame(frame);
