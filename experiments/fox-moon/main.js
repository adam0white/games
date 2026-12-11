import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import { readJson, writeJson } from '../kit/save.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { drag } from '../kit/drag.js';
import { playZoom } from '../kit/zoom.js';
import { keyBoard } from '../kit/keys.js';
import { version, HZ, IMPACT, LIMIT, habit, create, restore, save, clamp, grip, lift, tick, primary, retry, pause, echoedAt, skipTo, markedSlip } from './sim.js';
import { words as W } from './text.js';
import { makeSound } from './sound.js';
import { radius } from './looks/theatre.js';
import * as a from './looks/a.js';
import * as b from './looks/b.js';

const looks = { a, b };
const $ = id => document.getElementById(id);
const stage = $('stage'), sheet = $('sheet');
const rec = lab('fox-moon', { version, notice: 'b' });
const system = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = settings('fox-moon', {
  look: { values: Object.keys(looks), def: 'a' },
  sound: { values: ['on', 'off'], def: 'on' },
  motion: { values: ['full', 'reduced'], live: true, def: () => system.matches ? 'reduced' : 'full' },
  pace: { values: ['standard', 'gentler'], def: 'standard' }
}, { rec });
const key = 'fox-moon:run:v1';
const saved = restore(readJson(key));
const g = saved ?? create();
const view = { g, title: true, reduced: false };
let options, renderer, shown, pointer = null, hand = 0, base = 0, origin = 0;
let earlyLift = false, edge = 0, trim = 0, previousX = 0;
let time = 0, last = 0, accumulated = 0;
const keys = new Set();
const audio = makeSound(() => options.sound === 'on');
const hud = (id, text) => {
  const el = $(id);
  if (el.textContent !== text) el.textContent = text;
};
document.title = W.title;
for (const id of ['place', 'options', 'back', 'fallback', 'restart', 'fresh']) hud(id, W[id]);
hud('lead', W.titleLead);
hud('last', W.titleLast);
hud('begin', saved ? W.resume : W.begin);
$('fresh').hidden = !saved;
hud('version', W.build(version));
hud('paceHint', W.nextPace);
hud('retry', W.again);
hud('alert', W.storage);
$('settings').setAttribute('aria-label', W.settings);
stage.setAttribute('aria-label', W.stage);
stage.setAttribute('role', 'application');
playZoom({ surface: '#stage' });
keyBoard(stage, () => W.keys);
rec.notice($('notice'));
rec.toggle($('recording'));
const requested = new URLSearchParams(location.search).get('look');
if (Object.hasOwn(looks, requested)) prefs.set('look', requested);
options = prefs.snapshot();
view.reduced = options.motion === 'reduced';

function install(name) {
  renderer?.dispose();
  renderer = looks[name];
  const canvas = document.createElement('canvas');
  stage.replaceChildren(canvas);
  shown = name;
  try {
    if (renderer.init(canvas) === false) return fallback();
    renderer.resize();
    $('fallback').hidden = true;
  } catch (e) {
    if (name === 'a') throw e;
    fallback();
  }
}
function fallback() {
  install('a');
  prefs.set('look', 'a');
  $('fallback').hidden = false;
}
function draw() {
  try {
    if (renderer.draw(view, time) === false && shown !== 'a') fallback();
  } catch (e) {
    if (shown === 'a') throw e;
    fallback();
  }
}
const redraw = prefs.panel($('choices'), {
  label: id => W[id], name: (_, value) => W[value],
  onChange(id) {
    options = prefs.snapshot();
    view.reduced = options.motion === 'reduced';
    if (id === 'look' && shown !== options.look) install(options.look);
    if (id === 'sound') {
      if (options.sound === 'on') { audio.start(); audio.knock(); }
      else audio.stop();
    }
    draw();
  }
});
system.addEventListener('change', () => {
  options = prefs.snapshot();
  view.reduced = options.motion === 'reduced';
  redraw();
});
install(options.look);
addEventListener('resize', () => { renderer.resize(); measureSlip(); draw(); });
function measureSlip() {
  const card = $('card');
  view.slip = card.hidden ? null : card.getBoundingClientRect?.();
}

function checkpoint() {
  if (!view.title) $('alert').hidden = writeJson(key, save(g));
}
function stats(take) {
  const { steady, release, quiet, score, pictures, passed, caught, lift, pace } = take;
  return { steady, release, quiet, score, pictures, passed, caught, lift, pace, regripped: take.regripped,
    verdict: take.verdict, problem: take.problem, inside: take.inside, x: take.path.at(-1)[3], habit: habit(take) };
}
function start() {
  rec.start({ version, ...prefs.snapshot(), step: g.step + 1, attempt: g.attempts + 1 });
}
function verdict(take) {
  return W[take.step === 2 && take.problem ? take.problem : take.verdict];
}
function advice(take) {
  if (!take.caught) return W[take.verdict + 'Hint'];
  if (take.lift > 15) return W.lateHint;
  if (take.passed) return W.show;
  if (take.problem === 'hold') return W.holdHint;
  if (take.pictures < 7) return W.steerHint;
  return take.fluidity < 0.7 ? W.jerkHint : W.nextTry;
}
function seconds(take) {
  const s = Math.abs(take.lift) / HZ;
  return s ? s.toFixed(s < 0.05 ? 2 : 1) : 0;
}
function timing(take) {
  return W.timing(seconds(take), take.lift > 0);
}
function learned(source, copy) {
  const style = habit(source);
  if (style === 'early' && copy.lift < 0) return W.sameEarly(seconds(copy));
  if (style === 'late' && copy.lift > 0) return W.sameLate(seconds(copy));
  if (style === 'left' && copy.wobble.bias < 0) return W.sameLeft;
  if (style === 'right' && copy.wobble.bias > 0) return W.sameRight;
  if (style === 'leftDrop' && copy.path.at(-1)[3] < -LIMIT) return W.sameDropLeft;
  if (style === 'rightDrop' && copy.path.at(-1)[3] > LIMIT) return W.sameDropRight;
  if (style === 'slipLeft' || style === 'slipRight') return W.hers[Number(style === 'slipRight')];
  if (style === 'centre') return habit(copy) === 'centre' ? W.sameSteady : W.habits.centre;
  return W.habits[style];
}
function scoreCard() {
  const end = g.phase === 'end', practice = g.phase === 'practice';
  const take = end ? g.chosen : g.current;
  hud('kind', end ? W.audience : verdict(take));
  hud('verdict', practice ? timing(take) : W.total(take.score));
  $('card').dataset.mode = g.phase;
  $('high').hidden = $('scores').hidden = $('factor').hidden = practice;
  $('retry').hidden = end;
  if (!practice) {
    hud('high', !end && g.improved ? W.newBest(g.best.score) : W.best(g.best.score));
    hud('factor', W.factor(take.pictures, 7));
    const parts = [take.steady, take.release, take.quiet];
    const why = [W.aim(Math.floor(100 * take.inside)), timing(take), W.smooth(Math.round(100 * take.fluidity), take.penalty)];
    $('scores').replaceChildren(...parts.map((n, i) => {
      const cell = document.createElement('div'), label = document.createElement('span');
      const value = document.createElement('b'), reason = document.createElement('p');
      label.textContent = W.parts[i];
      value.textContent = W.outOf(n, [40, 40, 20][i]);
      reason.textContent = why[i];
      cell.append(label, value, reason);
      return cell;
    }));
  }
  const note = g.chosen !== g.current ? W.kept : g.previous ? W.better : '';
  hud('advice', end ? [note, W.bird].filter(Boolean).join(' ') :
    (practice && take.caught ? W.lift : advice(take)));
  hud('go', end ? W.retake : practice ? W.next : W.teach);
}
function prompts() {
  const phase = g.phase, t = g.t;
  let label = W.steps[g.step], line = W.mark, tip = '';
  const count = g.set.knocks.filter(k => k <= t).length;
  const near = g.step && t >= g.set.first - 120;
  const playing = phase === 'hold' || phase === 'ready';
  const inDrop = phase === 'drop' && t < IMPACT;
  $('cues').dataset.beat = g.step && (playing || phase === 'copy' || inDrop) ? 'yes' : '';
  if (playing) {
    if (g.step) line = W.lift;
    if (phase === 'ready') {
      if (g.grace) {
        line = W.wait;
        tip = W.recover;
      } else if (g.path.length) {
        line = earlyLift ? W.interrupted : W.regrip;
        tip = g.step ? W.lift : W.mark;
      } else tip = W.ready;
    } else if (count) {
      line = t > g.set.third + g.set.late ? W.now : W.count[count - 1];
    } else if (near) tip = W.close;
    else {
      const x = g.path.at(-1)[3];
      tip = Math.abs(x) > LIMIT ? (x < 0 ? W.right : W.left) :
        t < 4 * HZ ? W.wind : W.flame;
    }
  } else if (phase === 'handoff') {
    label = W.handoff;
    line = W.habits[habit(g.current)];
  } else if (phase === 'copy') {
    label = W.follows;
    line = count ? W.copyCount[count - 1] : W.follows;
  } else if (phase === 'drop') {
    if (g.copy) label = W.copy;
    const take = g.copy || g.current;
    line = verdict(take);
    if (g.copy) {
      if (!markedSlip(g)) tip = learned(g.current, g.copy);
    } else if (!take.caught) tip = advice(take);
  } else if (phase === 'echo') {
    label = '';
    line = t >= echoedAt(g) ? W.reply : '';
    if (t > echoedAt(g) + 33) tip = W.inside;
  } else if (phase === 'window') {
    line = learned(g.current, g.copy);
    label = '';
  }
  $('cues').hidden = !playing && !['handoff', 'copy', 'drop', 'echo', 'window'].includes(phase);
  $('tip').hidden = !tip;
  $('part').hidden = !label;
  $('skip').hidden = phase !== 'copy' || !canSkip();
  if (!$('skip').hidden) hud('skip', skipTo(g) === g.current.peak - HZ ? W.skipSlip :
    skipTo(g) === g.set.first - HZ ? W.skip : W.skipLate);
  hud('part', label);
  hud('line', line);
  hud('tip', tip);
}
function canSkip() {
  return skipTo(g) > g.t && (g.t < g.set.first - HZ || g.t > g.set.third + HZ);
}
function show() {
  $('title').hidden = !view.title;
  stage.inert = view.title;
  stage.dataset.hold = view.title ? '' : g.phase;
  if (view.title) return;
  if (g.phase === 'ready') audio.cancel();
  $('card').hidden = !['practice', 'score', 'end'].includes(g.phase);
  if (!$('card').hidden) scoreCard();
  measureSlip();
  prompts();
  checkpoint();
}
function changed(from) {
  if (from === 'hold') {
    // The first lesson rolls directly into practice on the same pointer.
    if (g.phase === 'ready' && g.step === 1 && !g.path.length && pointer !== null) {
      origin = previousX;
      hand = base = trim = edge = 0;
      steer.rebase();
      grip(g, options.pace);
      return show();
    }
    clearGrip();
  }
  if (g.phase === 'drop' && !g.copy) {
    audio.paper();
    rec.event('take', { step: g.step + 1, ...stats(g.current) });
  }
  if (g.phase === 'handoff') {
    audio.paper();
    rec.event('promotion', { ...stats(g.current), copy: stats(g.copy) });
  }
  if (g.phase === 'drop' && g.copy) audio.paper();
  if (g.phase === 'end') {
    const result = { ...stats(g.chosen), attempts: g.attempts, replaced: g.chosen === g.current };
    rec.event('end', result);
    rec.end('window', result);
  }
  show();
}
function next(again = false) {
  audio.start();
  if (view.title) {
    start();
    view.title = false;
    audio.paper();
    if (g.phase === 'end') rec.end('resume', stats(g.chosen));
    show();
    return;
  }
  const from = g.phase;
  if (from === 'end') start();
  if (again || from === 'end') rec.event('retry', { step: g.step + 1, ...stats(g.current) });
  if (again) retry(g, options.pace);
  else primary(g, options.pace);
  changed(from);
}
for (const id of ['begin', 'go', 'skip']) $(id).addEventListener('click', () => next());
$('retry').addEventListener('click', () => next(true));

// Keep the same grip through canvas swaps. A cancelled drag freezes the
// current frame. Only a deliberate up can release the moon.
function begin(id, x) {
  if (view.title || sheet.open || g.phase !== 'ready' || pointer !== null) return;
  pointer = id;
  earlyLift = false;
  edge = trim = 0;
  previousX = origin = x;
  base = hand = g.path.at(-1)?.[2] ?? 0;
  grip(g, options.pace);
  audio.start();
  audio.paper();
  accumulated = 0;
  last = performance.now();
  show();
}
function clearGrip() {
  const old = pointer;
  pointer = null;
  keys.clear();
  steer.reset();
  if (typeof old === 'number' && stage.hasPointerCapture(old)) stage.releasePointerCapture(old);
}
function release(cancel) {
  if (cancel) pause(g);
  else {
    lift(g, hand);
    earlyLift = g.phase === 'ready' && !!g.step;
  }
  changed('hold');
}
stage.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0 || pointer !== null || g.phase !== 'ready') {
    e.stopImmediatePropagation();
    return;
  }
  begin(e.pointerId, e.clientX);
  if (pointer === e.pointerId) stage.setPointerCapture(e.pointerId);
});
const travel = dx => dx / radius(stage.clientWidth, stage.clientHeight);
stage.addEventListener('pointermove', e => {
  if (pointer !== e.pointerId) return;
  // Continue a drag at either screen edge, retaining the new centre when
  // the player turns back. A stationary press never starts steering.
  if (e.clientX === previousX) return;
  edge = e.pointerType === 'mouse' ? 0 : e.clientX <= 10 && e.clientX < previousX ? -1 :
    e.clientX >= stage.clientWidth - 10 && e.clientX > previousX ? 1 : 0;
  previousX = e.clientX;
});
const steer = drag(stage, {
  playing: () => pointer !== null && pointer !== 'key' && g.phase === 'hold',
  paused: () => false, from: () => base, travel, settle: 0,
  aim: v => { hand = clamp(v + trim, -3.5, 3.5); },
  mouse(e) {
    if (pointer !== e.pointerId) return;
    const target = base + travel(e.clientX - origin);
    hand = clamp(target, -3.5, 3.5);
    if (hand !== target) {
      base = hand;
      origin = e.clientX;
    }
  }
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  stage.addEventListener(type, e => {
    if (pointer !== e.pointerId) return;
    if (type === 'pointerup') hand = clamp(base + trim + travel(e.clientX - origin), -3.5, 3.5);
    release(type !== 'pointerup');
  });
}
stage.addEventListener('contextmenu', e => e.preventDefault());
function openSheet() {
  if (sheet.open) return;
  if (pointer !== null) release(true);
  audio.stop();
  $('restart').hidden = view.title && !saved;
  $('paceHint').hidden = !(g.path.length || g.copy);
  sheet.showModal();
  checkpoint();
}
function closeSheet() {
  sheet.close();
  last = performance.now();
  if (!view.title) audio.start();
  if (document.activeElement === $('settings')) $('settings').blur();
  show();
}
$('settings').addEventListener('click', openSheet);
$('back').addEventListener('click', closeSheet);
sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
function startFresh() {
  const { best, chosen, previous, attempts } = g;
  const fresh = view.title || g.phase === 'end';
  Object.assign(g, create(options.pace, g.seed), { best, chosen, previous, attempts });
  if (fresh) start();
  rec.event('retry', { step: 1, attempts });
  view.title = false;
  earlyLift = false;
  if (sheet.open) closeSheet();
  else { audio.start(); show(); }
}
$('fresh').addEventListener('click', startFresh);
$('restart').addEventListener('click', startFresh);
onLeave(() => {
  earlyLift = false;
  if (pointer !== null) release(true);
  checkpoint();
  audio.stop();
  if (!view.title && !sheet.open && (g.grace || ['handoff', 'copy', 'drop', 'window', 'echo'].includes(g.phase))) openSheet();
});
const action = e => e.key === ' ' || e.key === 'Enter';
addEventListener('keydown', e => {
  if (onControl(e)) return;
  if (isPauseKey(e)) {
    e.preventDefault();
    if (!e.repeat) sheet.open ? closeSheet() : openSheet();
    return;
  }
  if (sheet.open) return;
  if (action(e)) {
    e.preventDefault();
    if (e.repeat || pointer !== null) return;
    if (!view.title && g.phase === 'ready') begin('key', 0);
    else if (view.title || !$('card').hidden || !$('skip').hidden) next();
  } else if (pointer === 'key' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    keys.add(e.key);
  }
});
addEventListener('keyup', e => {
  keys.delete(e.key);
  if (pointer === 'key' && action(e)) release(false);
});

function advance() {
  const phase = g.phase;
  if (pointer === 'key') {
    const direction = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    hand = clamp(hand + direction * 0.075, -3.5, 3.5);
  } else if (pointer !== null && edge) {
    const old = hand;
    hand = clamp(hand + edge * 0.045, -3.5, 3.5);
    trim += hand - old;
  }
  tick(g, hand);
  if (g.phase !== phase) return changed(phase);
  if (phase === 'hold' || phase === 'copy') {
    if (g.set.gusts.some(v => v.at === g.t + 18)) audio.gust();
    if (g.t % 120 === 0) checkpoint();
    if (g.t % 3 === 0 || g.set.knocks.includes(g.t)) prompts();
  } else if (phase === 'drop') {
    const take = g.copy || g.current;
    if (g.t === IMPACT) {
      audio.cancel();
      if (take.caught) audio.knock(true);
      else audio.paper();
      prompts();
    }
    if (g.step === 2 && !g.copy && g.improved && g.t >= 32 && (g.t - 32) % 10 === 0) audio.note((g.t - 32) / 10);
  } else if (phase === 'echo') {
    if (g.t === echoedAt(g)) audio.echo();
    prompts();
  } else if (phase === 'window' && g.t === 55) audio.paper();
}
function frame(now) {
  const dt = last ? clamp((now - last) / 1000, 0, 0.5) : 0;
  last = now;
  if (!document.hidden && !sheet.open) {
    time += dt;
    if (!view.title) {
      accumulated += dt * HZ;
      while (accumulated >= 1) { advance(); accumulated--; }
      if (g.phase === 'hold' || g.phase === 'copy') audio.rhythm(g.set, g.t + accumulated);
      else if (g.phase === 'drop' && g.t < IMPACT) {
        audio.rhythm(g.set, (g.copy || g.current).path.length - 1 + g.t + accumulated);
      }
    }
    draw();
  }
  requestAnimationFrame(frame);
}
show();
requestAnimationFrame(frame);
