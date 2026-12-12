import { settings } from '../../../kit/settings.js';
import { readJson, writeJson } from '../../../kit/save.js';
import { onControl, isPauseKey, onLeave } from '../../../kit/pause.js';
import { playZoom } from '../../../kit/zoom.js';
import { stick } from '../../../kit/stick.js';
import { keyBoard, arrow } from '../../../kit/keys.js';
import { makeSound } from '../../sound.js';
import { quality } from '../../take.js';
import { create, replay, sets, unpack } from './rules.js';
import { clamp } from './score.js';
import { mount } from './view.js';
import { captions, words as W } from './text.js';

// Like the other job previews, keep the theatre and lab in the host.
const key = 'fox:call:demo:v1';
const $ = (id) => document.getElementById(id);
const stage = $('stage'),
  sheet = $('sheet'),
  select = $('mode');
const system = matchMedia('(prefers-reduced-motion: reduce)');
const option = (id, values, def = values[0]) => ({
  values,
  def,
  key: 'fox:call:demo:' + id,
  live: id === 'motion',
});
const prefs = settings('fox', {
  look: option('look', ['c', 'a', 'b']),
  motion: option('motion', ['full', 'reduced'], () => (system.matches ? 'reduced' : 'full')),
  sound: option('sound', ['on', 'off']),
  pace: option('pace', ['standard', 'gentler']),
  example: option('example', ['steady', 'early', 'late']),
});
const audio = makeSound(() => touched && prefs.get('sound') === 'on');
const choices = ['learn', 'take', 'replay', 'production', 'production10', 'production40', 'trick'];
const mode = (id) => (id.startsWith('production') ? 'production' : id);
const number = (id) => Number(id.slice(10)) || 1;
const join = (words) => words.filter(Boolean).join(' · ');
let renderer, sim, choice, lastTake, replayOption, done, last, debt, paused;
let touched = false;
let best = {},
  pending = [],
  down = null;
const examples = {
  steady: { moon: { release: 0, knocks: [0, 0, 0, 26] }, bird: { tempo: 0.16 }, bite: { reach: -24 } },
  early: { moon: { release: -15, knocks: [0, 0, 0, 14] }, bird: { tempo: 0.2 }, bite: { reach: -39 } },
  late: { moon: { release: 18, knocks: [0, 0, 0, 43] }, bird: { tempo: 0.13 }, bite: { reach: -6 } },
};
document.title = W.title;
for (const id of ['name', 'build', 'controls', 'back', 'again', 'go']) $(id).textContent = W[id];
$('shortcut').textContent = W.keys;
select.setAttribute('aria-label', W.choose);
stage.setAttribute('aria-label', W.stage);
for (const value of choices) {
  const el = document.createElement('option');
  el.value = value;
  el.textContent = W.mode[mode(value)] + (mode(value) === 'production' ? ' ' + number(value) : '');
  select.append(el);
  if (value === 'replay') replayOption = el;
}
playZoom({ surface: '#stage' });
keyBoard(stage, () => W.keys);
function fit(look = prefs.get('look')) {
  renderer?.dispose();
  renderer = null;
  const canvas = document.createElement('canvas');
  stage.replaceChildren(canvas);
  try {
    renderer = mount(canvas, { look, motion: prefs.get('motion'), sound: audio });
    canvas.dataset.look = look;
  } catch (err) {
    if (look === 'a') throw err;
    fit('a');
  }
}
function save() {
  writeJson(key, {
    version: W.build,
    choice,
    lastTake,
    best,
    scene: sim.checkpoint?.() ?? null,
    age: sim.view().tickCount,
  });
}
function clear() {
  pending = [];
  down = null;
  const id = pad.touch?.id;
  pad.drop();
  if (id !== undefined && stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
}
function report() {
  done = true;
  clear();
  const r = sim.result(),
    score = Math.round(100 * quality(r.parts));
  if (choice === 'take') lastTake = r.take;
  replayOption.disabled = !lastTake;
  $('card').hidden = false;
  $('story').hidden = !(r.passed && r.mode === 'take');
  $('story').textContent = W.heard;
  $('action').hidden = true;
  best[choice] = Math.max(best[choice] ?? 0, score);
  const status =
    r.mode === 'trick'
      ? W.stars(r.band)
      : r.mode === 'production'
        ? W.work(r.banked)
        : r.passed
          ? W.clear
          : W.practice;
  $('score').textContent = join([status, String(score), W.best(best[choice])]);
  $('parts').replaceChildren(
    ...Object.entries(r.parts).map(([part, value]) => {
      const span = document.createElement('span');
      span.textContent = W[part] + ' ' + Math.round(value * 100);
      return span;
    })
  );
  $('tip').textContent = W.tip[r.tip];
  save();
}
function begin(value, saved) {
  clear();
  if (!choices.includes(value) || (value === 'replay' && !lastTake)) value = 'learn';
  select.value = choice = value;
  last = null;
  debt = 0;
  done = paused = false;
  $('card').hidden = true;
  $('action').hidden = value !== 'replay';
  replayOption.disabled = !lastTake;
  if (value === 'replay') {
    sim = replay(lastTake);
    const age = Number.isSafeInteger(saved?.age) ? clamp(saved.age, 0, lastTake.ticks) : 0;
    for (let i = 0; i < age; i++) sim.step();
  } else {
    const checkpoint = saved?.scene;
    if (checkpoint && (checkpoint.mode !== mode(value) || checkpoint.set?.n !== number(value))) throw Error();
    sim = create({
      mode: mode(value),
      set: sets(12, number(value)),
      pace: prefs.get('pace'),
      inherit: examples[prefs.get('example')],
      ...checkpoint,
      checkpoint,
    });
  }
  if (sim.done()) report();
  else save();
}
function pause() {
  clear();
  sim.pause?.();
  paused = true;
  last = null;
  debt = 0;
  audio.stop();
  save();
}
function resume() {
  touched = true;
  if (paused) last = null;
  paused = false;
  audio.start();
}
function options() {
  touched = true;
  pause();
  sheet.showModal();
}
const redraw = prefs.panel($('prefs'), {
  label: (id) => W[id],
  name: (_, v) => W[v],
  onChange(id) {
    if (id === 'look' || id === 'motion') fit();
    if (id === 'sound') {
      if (prefs.get('sound') === 'on') {
        audio.start();
        audio.knock();
      } else audio.stop();
    }
  },
});
system.addEventListener('change', () => {
  redraw();
  fit();
});
sheet.addEventListener('close', () => {
  resume();
  $('controls').blur();
});
$('controls').addEventListener('click', options);
select.addEventListener('change', () => {
  select.blur();
  resume();
  begin(select.value);
});
$('again').addEventListener('click', () => {
  resume();
  begin(choice);
});
$('go').addEventListener('click', () => {
  resume();
  begin(choices[(choices.indexOf(choice) + 1) % choices.length]);
});
$('action').addEventListener('click', () => {
  if (done || !(sim.view().bank || choice === 'replay')) return;
  resume();
  sim.step({ key: choice === 'replay' ? 'skip' : 'bank' });
  if (sim.done()) report();
});

function position(x, y, down) {
  const rect = stage.getBoundingClientRect();
  return {
    x: clamp((x - rect.left) / stage.clientWidth),
    y: clamp((y - rect.top) / stage.clientHeight),
    aspect: stage.clientWidth / stage.clientHeight,
    down,
  };
}
function tick() {
  const g = sim.view(),
    wasBank = g.bank,
    touch = pad.touch;
  const m = pending.shift() ?? down ?? (touch ? position(touch.x, touch.y, true) : {});
  if (m === down) down = null;
  sim.step(m);
  if (sim.done()) return report();
  if (
    !g.copy &&
    (g.bank !== wasBank ||
      m.down === false ||
      m.key ||
      (g.tickCount % 180 === 0 && g.phase === 'play' && g.wait === null))
  )
    save();
}
function advance(now) {
  if (paused || done || sheet.open || document.hidden) return;
  if (last === null) last = now;
  if (now - last > 500) return pause();
  debt += Math.max(0, now - last) * 60;
  last = Math.max(now, last);
  while (!done && debt >= 1000 - 1e-6) {
    debt -= 1000;
    tick();
  }
}

stage.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || pad.touch || sheet.open || done) return e.stopImmediatePropagation();
  advance(e.timeStamp);
  if (done) return;
  resume();
  down = position(e.clientX, e.clientY, true);
});
stage.addEventListener('pointermove', (e) => {
  if (pad.touch?.id === e.pointerId) advance(e.timeStamp);
});
stage.addEventListener('pointerup', (e) => {
  if (pad.touch?.id !== e.pointerId) return;
  advance(e.timeStamp);
  if (done || paused) return;
  // Preserve both ends of a flick shorter than one simulation frame.
  if (down) pending.push(down);
  pending.push(position(e.clientX, e.clientY, false));
  down = null;
});
for (const event of ['pointercancel', 'lostpointercapture'])
  stage.addEventListener(event, (e) => {
    if (pad.touch?.id === e.pointerId) pause();
  });
const pad = stick(stage, {
  when: () => !done && choice !== 'replay' && !sheet.open,
  reach: 60,
  leash: 140,
  dead: 0,
});
stage.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (onControl(e)) return;
  if (isPauseKey(e)) {
    e.preventDefault();
    if (!e.repeat) sheet.open ? sheet.close() : options();
    return;
  }
  if (sheet.open || pad.touch) return;
  const primary = e.key === ' ' || e.key === 'Enter';
  if (!primary && !arrow(e) && !/^[wasd]$/i.test(e.key)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (done) {
    if (primary) $('go').click();
    return;
  }
  advance(e.timeStamp);
  if (done) return;
  resume();
  if (primary && (sim.view().bank || choice === 'replay')) $('action').click();
  else if (primary) pending.push({ key: 'start' });
  else pending.push({ key: e.key, firm: e.shiftKey });
});
onLeave(pause);
addEventListener('focus', () => {
  if (!sheet.open && choice === 'replay') resume();
});
addEventListener('resize', () => renderer.resize());
const query = new URLSearchParams(location.search);
if (query.has('look')) prefs.set('look', query.get('look'));
fit();
try {
  const saved = readJson(key);
  const valid = saved?.version === W.build;
  lastTake = valid ? (saved.lastTake ?? null) : null;
  if (lastTake) unpack(lastTake);
  for (const id of choices)
    if (valid && Number.isInteger(saved.best?.[id])) best[id] = clamp(saved.best[id], 0, 100);
  const requested = query.get('mode');
  begin(
    requested || (valid && saved.choice),
    valid && (!requested || requested === saved.choice) ? saved : null
  );
} catch {
  lastTake = null;
  best = {};
  begin(query.get('mode'));
}
function frame(now) {
  advance(now);
  const g = sim.view();
  $('action').hidden = done || !(g.bank || g.copy);
  const action = g.copy ? W.skip : W.bank;
  if ($('action').textContent !== action) $('action').textContent = action;
  const line = join(Object.values(captions(g)));
  if ($('spoken').textContent !== line) $('spoken').textContent = line;
  if (g.phase !== 'ready') stage.dataset.play = '';
  else delete stage.dataset.play;
  try {
    if (renderer.draw(g, now / 1000) === false) fit('a');
  } catch (err) {
    if (stage.children[0].dataset.look === 'a') throw err;
    fit('a');
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
