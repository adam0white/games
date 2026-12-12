import { settings } from '../../../kit/settings.js';
import { readJson, writeJson } from '../../../kit/save.js';
import { playZoom } from '../../../kit/zoom.js';
import { drag } from '../../../kit/drag.js';
import { isPauseKey, onControl, onLeave } from '../../../kit/pause.js';
import { arrow } from '../../../kit/keys.js';
import { makeSound } from '../../sound.js';
import { quality } from '../../take.js';
import { create, sets, replay, unpack, meta } from './rules.js';
import { clamp } from './drops.js';
import { mount } from './view.js';
import { words as W, instruction, captions } from './text.js';

// The host owns fox:run:v1 and lab recording. A standalone rehearsal
// must never write a different schema into a player's campaign save.
const key = 'fox:bite:demo:v1', version = '0.1.0', seed = 12;
const $ = id => document.getElementById(id);
const stage = $('stage'), panel = $('panel');
const system = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = settings('fox', {
  look: { key: 'fox:bite:demo:look', values: ['a', 'b'], def: 'a' },
  sound: { key: 'fox:bite:demo:sound', values: ['on', 'off'], def: 'on' },
  motion: { key: 'fox:bite:demo:motion', values: ['full', 'reduced'], live: true, def: () => system.matches ? 'reduced' : 'full' },
  pace: { key: 'fox:bite:demo:pace', values: ['standard', 'gentler'], def: 'standard' },
});
const audio = makeSound(() => prefs.get('sound') === 'on');
let renderer, sim, mode, lastTake, replayTicks, best = {}, ready = false;
let pointer = null, point, origin, last = null, debt = 0, age = 0;
const keys = new Set();
const action = e => e.key === ' ' || e.key === 'Enter';
const score = n => Math.round(n * 100);
function text(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}
document.title = W.result(W.title, W.show);
for (const id of ['title', 'retry', 'skip', 'next', 'help', 'play', 'keys', 'resume']) text(id, W[id]);
text('go', W.on);
text('version', W.version(version));
text('options', W.settings);
stage.tabIndex = 0;
stage.setAttribute('aria-label', W.play);
stage.setAttribute('aria-description', W.keys);
playZoom();
for (const [id, names] of [['mode', W.modes], ['set', { 1: W.setNumber(1), 10: W.setNumber(10), 40: W.setNumber(40) }]]) {
  $(id).setAttribute('aria-label', W[id]);
  for (const [value, label] of Object.entries(names)) {
    const el = document.createElement('option');
    el.value = value;
    el.textContent = label;
    $(id).append(el);
  }
}

function install() {
  renderer?.dispose();
  renderer = mount(stage, { ...prefs.snapshot(), sound: audio, standalone: true });
}
const redraw = prefs.panel($('choices'), {
  label: k => W.options[k], name: (_, v) => W.choices[v],
  onChange(k) {
    if (k === 'motion' || k === 'look') install();
    if (k === 'sound' && prefs.get('sound') === 'off') audio.stop();
  },
});
system.addEventListener('change', () => { redraw(); install(); });
addEventListener('resize', () => renderer.resize());

function save() {
  const ok = writeJson(key, {
    version, mode, best, lastTake, set: +$('set').value, replayTicks,
    scene: sim.checkpoint?.(),
  });
  $('storage').hidden = ok;
  if (!ok) text('storage', W.storage);
}

function dropGrip() {
  const id = pointer;
  pointer = null;
  keys.clear();
  steer.reset();
  if (typeof id === 'number' && stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
}
function showResult(r) {
  const total = score(quality(r.parts)), prod = mode === 'production';
  const n = prod ? r.banked : total;
  const entry = prod ? mode + $('set').value : mode;
  best[entry] = Math.max(best[entry] || 0, n);
  text('total', prod ? n ? W.banked(n) : W.lost : W.total(total));
  text('best', W.best(best[entry]));
  const status = mode === 'trick' && r.band ? W.band(r.band) : r.passed ? W.passed : W.failed;
  text('verdict', r.passed && mode === 'take' ? W.tale : W.result(status, W.catches(r.hits, r.attempts)));
  text('tip', W.tips[r.tip]);
  $('parts').replaceChildren(...meta.parts.map(k => {
    const cell = document.createElement('div'), value = document.createElement('b');
    cell.textContent = W.parts[k];
    value.textContent = W.percent(score(r.parts[k]));
    cell.append(value);
    return cell;
  }));
  if (r.take) lastTake = r.take;
  $('card').hidden = false;
  $('live').hidden = true;
  $('mode').options[4].disabled = !lastTake;
  dropGrip();
  renderer.resize();
  save();
}
function prompt() {
  const g = sim.view();
  const replaying = mode === 'replay';
  const line = g.bank ? W.double(g.pot * 2) : instruction(g);
  text('cue', line);
  text('spoken', [...new Set([line, ...Object.values(captions(g, true))])].filter(Boolean).join(' · '));
  $('bank').hidden = !g.bank;
  if (g.bank) text('bank', W.bank(g.pot));
  $('skip').hidden = !replaying;
  if (replaying) text('skip', ready ? W.skip : W.resume);
}
function finishLift() {
  // A lift already committed the catch. A close has no grip to resume.
  if (sim.view().phase === 'closed') {
    ready = true;
    last = null;
  }
}

function show() {
  $('mode').value = mode;
  $('mode').options[4].disabled = !lastTake;
  $('set').hidden = mode !== 'production' && mode !== 'replay';
  $('card').hidden = true;
  $('live').hidden = false;
  debt = 0;
  last = null;
  renderer.resize();
  if (sim.done()) showResult(sim.result());
  else prompt();
}
function start(nextMode) {
  dropGrip();
  audio.start();
  mode = nextMode;
  replayTicks = 0;
  ready = true;
  const set = sets(seed, mode === 'production' || mode === 'replay' ? +$('set').value : 1);
  sim = mode === 'replay' ? replay(lastTake, set) : create({ mode, seed, set, pace: prefs.get('pace') });
  show();
  save();
  stage.focus({ preventScroll: true });
}

function restore() {
  const saved = readJson(key);
  $('set').value = '1';
  try {
    if (saved?.version !== version || !Object.hasOwn(W.modes, saved.mode) ||
      ![1, 10, 40].includes(saved.set)) throw Error('No demo');
    if (saved.lastTake) lastTake = unpack(saved.lastTake);
    for (const [k, n] of Object.entries(saved.best ?? {})) {
      if (Number.isSafeInteger(n) && n >= 0 && n <= 524288) best[k] = n;
    }
    mode = saved.mode;
    $('set').value = String(saved.set);
    replayTicks = 0;
    if (mode === 'replay') {
      sim = replay(lastTake, sets(seed, saved.set));
      if (!Number.isInteger(saved.replayTicks) || saved.replayTicks < 0 || saved.replayTicks > 36000)
        throw Error('Bad replay');
      while (replayTicks < saved.replayTicks && !sim.done()) { sim.step(); replayTicks++; }
    } else {
      if (saved.scene?.mode !== mode || saved.scene.seed !== seed) throw Error('Bad demo');
      sim = create({ ...saved.scene, checkpoint: saved.scene });
    }
  } catch {
    mode = 'learn';
    sim = create({ mode, seed, pace: prefs.get('pace') });
  }
  if (sim.view().phase === 'closed') audio.stop();
  finishLift();
  show();
}

function begin(id) {
  ready = true;
  pointer = id;
  audio.start();
  point = { ...sim.view().grip };
  stage.focus({ preventScroll: true });
}
function pause() {
  if (!sim) return;
  dropGrip();
  sim.pause?.();
  ready = false;
  audio.stop();
  last = null;
  debt = 0;
  save();
  if (!sim.done()) prompt();
}
function settingsPanel() {
  pause();
  panel.showModal();
}
$('options').addEventListener('click', settingsPanel);
$('resume').addEventListener('click', () => panel.close());
panel.addEventListener('close', () => {
  ready = true;
  last = null;
  stage.focus({ preventScroll: true });
  audio.start();
});
onLeave(pause);
addEventListener('focus', finishLift);
addEventListener('pageshow', finishLift);
document.addEventListener('visibilitychange', () => { if (!document.hidden) finishLift(); });
$('mode').addEventListener('change', () => start($('mode').value));
$('set').addEventListener('change', () => start(mode));
$('retry').addEventListener('click', () => start(mode));
$('go').addEventListener('click', () =>
  start(({ learn: 'take', take: 'replay', production: 'trick', trick: 'learn', replay: 'production' })[mode]));
$('bank').addEventListener('click', () => {
  if (!sim.view().bank || pointer !== null) return;
  sim.step({ key: 'bank' });
  audio.start();
  audio.note(2);
  showResult(sim.result());
});
function playReplay() {
  audio.start();
  if (ready) {
    sim.step({ key: 'skip' });
    const { d, t } = sim.view();
    replayTicks = d.start + t;
    if (sim.done()) showResult(sim.result());
  }
  ready = true;
}
$('skip').addEventListener('click', playReplay);

stage.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0 || pointer !== null || panel.open || sim.done()) return;
  e.preventDefault();
  if (mode === 'replay') return playReplay();
  advance(e.timeStamp);
  if (sim.done()) return;
  if (sim.view().phase === 'closed') return finishLift();
  last ??= e.timeStamp;
  begin(e.pointerId);
  origin = { ...point, startY: e.clientY };
  stage.setPointerCapture(e.pointerId);
});
// A mouse aims directly. A finger can hold the rod below the jaw to keep
// the paper visible. Both axes start at the last catch on every new grip.
const steer = drag(stage, {
  playing: () => typeof pointer === 'number',
  paused: () => false,
  from: () => origin.x,
  travel: dx => dx / stage.clientWidth,
  aim: x => { point.x = clamp(x); },
  mouse(e) {
    if (e.pointerId !== pointer) return;
    const bounds = stage.getBoundingClientRect();
    point = { x: clamp((e.clientX - bounds.left) / bounds.width), y: clamp((e.clientY - bounds.top) / bounds.height) };
  },
});
stage.addEventListener('pointermove', e => {
  if (pointer === e.pointerId && e.pointerType !== 'mouse') {
    point.y = clamp(origin.y + (e.clientY - origin.startY) / stage.clientHeight);
  }
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  stage.addEventListener(name, e => {
    if (pointer !== e.pointerId) return;
    if (name !== 'pointerup') return pause();
    advance(e.timeStamp);
    dropGrip();
  });
}
addEventListener('keydown', e => {
  if (onControl(e) || panel.open) return;
  if (isPauseKey(e)) {
    e.preventDefault();
    if (!e.repeat) settingsPanel();
  } else if (action(e)) {
    e.preventDefault();
    if (e.repeat || pointer !== null) return;
    if (sim.done()) return $('go').click();
    if (mode === 'replay') return playReplay();
    if (sim.view().phase === 'closed') return finishLift();
    begin('key');
  } else if (pointer === 'key' && arrow(e)) {
    e.preventDefault();
    keys.add(e.key);
  }
});
addEventListener('keyup', e => {
  keys.delete(e.key);
  if (pointer === 'key' && action(e)) dropGrip();
});

function tick() {
  const g = sim.view();
  if (mode === 'replay') {
    sim.step();
    replayTicks++;
  } else {
    if (g.phase === 'ready' && !g.requireUp && pointer === null) return;
    if (pointer === 'key') {
      const vertical = g.cue === 'down' ? 0.0034 : 0.009;
      point.x = clamp(point.x + 0.009 * (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))));
      point.y = clamp(point.y + vertical * (Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))));
    }
    sim.step({ ...point, down: pointer !== null });
  }
  if (sim.done()) showResult(sim.result());
  else if (sim.view().index !== g.index || ++age % 240 === 0) save();
}
function advance(now) {
  if (!ready || sim.done() || panel.open || document.hidden) { last = null; return; }
  if (last === null) last = now;
  const dt = Math.max(0, now - last);
  last += dt;
  if (dt > 500) return pause();
  debt += dt * 60;
  while (debt >= 1000 - 1e-6 && !sim.done()) {
    debt -= 1000;
    tick();
  }
}
function frame(now) {
  advance(now);
  if (!panel.open && !document.hidden) {
    if (!sim.done()) prompt();
    renderer.draw(sim.view(), now / 1000);
  }
  requestAnimationFrame(frame);
}
install();
restore();
requestAnimationFrame(frame);
