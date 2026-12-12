// Offline scene player. Only the installed game opens the lab recorder
// and the company save. This page has neither promotions nor company data.
import { settings } from '../../../kit/settings.js';
import { readJson, writeJson } from '../../../kit/save.js';
import { onLeave, onControl, isPauseKey } from '../../../kit/pause.js';
import { keyBoard } from '../../../kit/keys.js';
import { playZoom } from '../../../kit/zoom.js';
import { quality } from '../../take.js';
import { makeSound } from '../../sound.js';
import { examples } from './players.js';
import { create, sets, replay, primary, unpack } from './rules.js';
import { mount } from './view.js';
import { words as W, captions } from './text.js';

const $ = (id) => document.getElementById(id);
const board = $('board'),
  menu = $('mode'),
  sheet = $('sheet');
const store = 'fox:towns:demo:v1';
const system = matchMedia('(prefers-reduced-motion: reduce)');
const option = (id, values, def = values[0]) => ({
  values,
  def,
  key: 'fox:towns:demo:' + id,
  live: id === 'motion',
});
const options = settings('fox', {
  look: option('look', ['a', 'b', 'c'], 'b'),
  sound: option('sound', ['on', 'off']),
  motion: option('motion', ['full', 'reduced'], () => (system.matches ? 'reduced' : 'full')),
  pace: option('pace', ['standard', 'gentler']),
  example: option('example', ['quiet', 'quick']),
});
const audio = makeSound(() => options.get('sound') === 'on');
const choices = ['learn', 'take', 'replay', 'production', 'production10', 'production40', 'trick'];
const modeOf = (value) => (value.startsWith('production') ? 'production' : value);
const number = (value) => Number(value.slice(10)) || 1;
const query = new URLSearchParams(location.search);
let canvas = $('stage'),
  renderer,
  sim,
  lastTake,
  replayItem,
  choice,
  activeExample,
  best = {},
  reminders = 0;
let last = null,
  debt = 0,
  pointer = null,
  paused = false,
  done = false,
  gl = false,
  fallback = false;
document.title = W.title;
for (const key of ['name', 'version', 'controls', 'again', 'go', 'back', 'resume', 'assist', 'fallback'])
  $(key).textContent = W[key];
$('shortcut').textContent = W.keys;
menu.setAttribute('aria-label', W.choose);
board.setAttribute('aria-label', W.stage);
for (const value of choices) {
  const el = document.createElement('option');
  el.value = value;
  const mode = modeOf(value);
  el.textContent = W.mode[mode] + (mode === 'production' ? ' ' + number(value) : '');
  menu.append(el);
  if (value === 'replay') replayItem = el;
}
for (const id of options.ids) if (query.has(id)) options.set(id, query.get(id));
playZoom({ surface: '#board' });
keyBoard(board, () => W.keys).el.hidden = true;
function fit(failed = false) {
  renderer?.dispose();
  renderer = null;
  if (failed) fallback = true;
  const look = fallback ? 'a' : options.get('look');
  if (gl || look === 'c') {
    const fresh = document.createElement('canvas');
    fresh.id = 'stage';
    fresh.setAttribute('aria-hidden', 'true');
    if (canvas.replaceWith) {
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
  }
  gl = look === 'c';
  $('fallback').hidden = !fallback;
  try {
    renderer = mount(canvas, { look, motion: options.get('motion'), sound: audio });
  } catch (error) {
    if (!gl) throw error;
    fit(true);
  }
}
function save() {
  if (
    !writeJson(store, {
      version: W.version,
      choice,
      best,
      activeExample,
      reminders,
      lastTake,
      scene: sim.checkpoint?.() ?? null,
      age: sim.view().tickCount,
    })
  )
    $('version').textContent = W.version + ' · ' + W.savedOff;
}
function release() {
  const id = pointer;
  pointer = null;
  if (id !== null && board.hasPointerCapture(id)) board.releasePointerCapture(id);
}
function begin(value, saved = null) {
  release();
  choice = menu.value = choices.includes(value) && (value !== 'replay' || lastTake) ? value : 'learn';
  activeExample = saved?.activeExample ?? options.get('example');
  if (!Object.hasOwn(examples, activeExample)) throw Error();
  menu.blur();
  done = paused = false;
  last = null;
  debt = 0;
  $('resume').hidden = $('card').hidden = $('action').hidden = true;
  replayItem.disabled = !lastTake;
  const mode = modeOf(choice);
  if (mode === 'replay') {
    sim = replay(lastTake, sets(lastTake.seed, 10, 'square'));
    if (saved) {
      if (!Number.isInteger(saved.age) || saved.age < 0 || saved.age > 15000) throw Error();
      for (let k = 0; k < saved.age && !sim.done(); k++) sim.step();
    }
  } else {
    const checkpoint = saved?.scene;
    if (saved && (!checkpoint || checkpoint.mode !== mode || checkpoint.set?.n !== number(choice)))
      throw Error();
    sim = create({
      mode,
      seed: 12,
      set: sets(12, number(choice)),
      pace: options.get('pace'),
      inherit: examples[activeExample],
      used: mode === 'take' ? reminders : 0,
      ...checkpoint,
      checkpoint,
    });
  }
  if (!renderer) fit();
  if (sim.done()) return report();
  if (saved && sim.view().phase !== 'ready') pause();
  else save();
}
function report() {
  done = true;
  release();
  const r = sim.result(),
    score = Math.round(100 * quality(r.parts));
  if (r.take) lastTake = r.take;
  replayItem.disabled = !lastTake;
  const record = [choice, activeExample, sim.view().pace].join('/');
  const prod = r.mode === 'production' && choice !== 'replay';
  const mark = prod ? r.banked : score;
  best[record] = Math.max(Number.isFinite(best[record]) ? best[record] : 0, mark);
  const verdict =
    choice === 'replay'
      ? W.mode.replay
      : prod
        ? r.passed
          ? W.earned(mark)
          : W.broken
        : r.mode === 'trick'
          ? W.stars(r.band)
          : r.mode === 'learn'
            ? W.learned
            : r.passed
              ? W.clear
              : W.rough;
  $('score').textContent = [
    verdict,
    prod ? '' : W.outOf(score),
    W.best(prod ? best[record].toFixed(1) : best[record]),
  ]
    .filter(Boolean)
    .join(' · ');
  $('parts').replaceChildren(
    ...Object.entries(r.parts).map(([id, v]) => {
      const el = document.createElement('span');
      el.textContent = W.parts[id] + ' ' + Math.round(100 * v);
      return el;
    })
  );
  const lastCut = sim.view().last;
  $('evidence').textContent =
    W.howMany(r.hits, r.attempts, r.meanMs) +
    (lastCut?.dt != null && r.mode !== 'learn' ? W.finalTap(W.timing(lastCut.dt)) : '');
  $('tip').textContent = W.tip[r.tip];
  $('action').hidden = true;
  $('card').hidden = false;
  save();
}
function pause() {
  release();
  sim.pause?.();
  audio.stop();
  last = null;
  debt = 0;
  paused = true;
  $('resume').hidden = done;
  save();
}
function resume() {
  audio.start();
  paused = false;
  last = null;
  $('resume').hidden = true;
}
function settingsPanel() {
  pause();
  sheet.showModal();
}
const refresh = options.panel($('prefs'), {
  label: (id) => W[id],
  name: (_, v) => W[v],
  onChange(id) {
    if (id === 'sound') {
      if (options.get('sound') === 'off') audio.stop();
      else {
        audio.start();
        audio.knock();
      }
    }
    if (id === 'look') fallback = false;
    if (id === 'look' || id === 'motion') fit();
  },
});
system.addEventListener('change', () => {
  refresh();
  fit();
});
sheet.addEventListener('close', () => {
  resume();
  $('controls').blur();
});
$('controls').addEventListener('click', settingsPanel);
$('resume').addEventListener('click', resume);
menu.addEventListener('change', () => {
  audio.start();
  begin(menu.value);
});
$('again').addEventListener('click', () => {
  audio.start();
  begin(choice);
});
$('go').addEventListener('click', () => {
  audio.start();
  begin(choices[(choices.indexOf(choice) + 1) % choices.length]);
});
$('action').addEventListener('click', () => {
  if (done || paused || sheet.open) return;
  audio.start();
  if (choice === 'replay' || sim.view().bank) tick({ key: choice === 'replay' ? 'skip' : 'bank' });
});

function tick(p = {}) {
  const before = sim.view().i;
  sim.step(p);
  const g = sim.view();
  if (choice === 'take') reminders = g.reminders;
  if (sim.done()) report();
  else if (
    before !== g.i ||
    p.down ||
    (g.tickCount % 180 === 0 && g.phase !== 'ready' && !g.lesson && g.mode !== 'learn')
  )
    save();
}
function advance(now) {
  if (done || paused || sheet.open || document.hidden) return;
  if (last === null) last = now;
  if (now - last > 500) return pause();
  const dt = Math.max(0, now - last);
  last = Math.max(last, now);
  if (dt <= 125) debt += dt * 60;
  while (!done && debt >= 1000 - 1e-6) {
    debt -= 1000;
    tick();
  }
}
function press(at, p) {
  if (paused || sheet.open || done || choice === 'replay') return;
  audio.start();
  advance(at);
  if (done || paused) return;
  // Deliver a press even when down and up fall between paints. The
  // sampled tick is paid back before the next one. A lift never cuts.
  tick({ ...p, down: true });
  debt -= 1000;
}
board.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || pointer !== null || e.button !== 0 || paused || done || choice === 'replay') return;
  e.preventDefault();
  pointer = e.pointerId;
  board.setPointerCapture(pointer);
  const r = board.getBoundingClientRect();
  press(e.timeStamp, {
    x: (e.clientX - r.left) / board.clientWidth,
    y: (e.clientY - r.top) / board.clientHeight,
  });
});
board.addEventListener('pointerup', (e) => {
  if (e.pointerId === pointer) release();
});
for (const type of ['pointercancel', 'lostpointercapture'])
  board.addEventListener(type, (e) => {
    if (e.pointerId === pointer) pause();
  });
board.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (onControl(e)) return;
  if (isPauseKey(e)) {
    e.preventDefault();
    if (!e.repeat) sheet.open ? sheet.close() : settingsPanel();
    return;
  }
  if (sheet.open || pointer !== null || e.repeat) return;
  const action = e.key === ' ' || e.key === 'Enter';
  if (!action && !['ArrowLeft', 'ArrowRight', 'b', 'B'].includes(e.key)) return;
  e.preventDefault();
  if (done) {
    if (action) $('go').click();
    return;
  }
  if (paused) {
    if (action) resume();
    return;
  }
  if (e.key.toLowerCase() === 'b' || choice === 'replay') {
    if (!$('action').hidden) $('action').click();
    return;
  }
  press(e.timeStamp, action ? primary(sim.view()) : { x: e.key === 'ArrowLeft' ? 0.25 : 0.75, y: 0.78 });
});
onLeave(pause);
addEventListener('resize', () => renderer.resize());
try {
  const saved = readJson(store);
  const current = saved?.version === W.version;
  if (current) {
    if (saved.best && typeof saved.best === 'object' && !Array.isArray(saved.best)) best = saved.best;
    if (Number.isInteger(saved.reminders) && saved.reminders >= 0 && saved.reminders <= 2)
      reminders = saved.reminders;
    if (saved.lastTake) {
      unpack(saved.lastTake);
      lastTake = saved.lastTake;
    }
  }
  const chosen = query.get('mode');
  begin(chosen || (current ? saved.choice : 'learn'), current && !chosen ? saved : null);
} catch {
  begin('learn');
}
function frame(now) {
  advance(now);
  const g = sim.view();
  $('action').hidden = done || paused || !(g.bank || g.copy);
  const action = g.copy ? W.skip : W.bank;
  if ($('action').textContent !== action) $('action').textContent = action;
  const line = Object.values(captions(g)).filter(Boolean).join(' · ');
  if (line !== $('spoken').textContent) $('spoken').textContent = line;
  if (renderer.draw(g, now / 1000) === false) fit(true);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
