import * as g from './sim.js';
import { draw, board, nearestGrip } from './art.js';
import { W } from './text.js';
import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import { sound } from '../kit/audio.js';
import { readJson, writeJson } from '../kit/save.js';
import { playZoom } from '../kit/zoom.js';

const el = (id) => document.getElementById(id),
  canvas = el('cloth'),
  ctx = canvas.getContext('2d');
const rec = lab('intern-shadow', { lang: () => 'en' });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = settings(
  'intern-shadow',
  {
    sound: { values: ['on', 'off'], def: 'on' },
    motion: { values: ['full', 'reduced'], def: () => (reduced.matches ? 'reduced' : 'full'), live: true },
    look: { values: ['amber', 'ivory'], def: 'amber' }
  },
  { rec }
);
const audio = sound({ on: () => prefs.get('sound') === 'on' });
playZoom({ surface: '#cloth' });
const SAVE = 'intern-shadow:run:v1',
  saved = readJson(SAVE, null);
let s = g.restore(saved?.state) ?? g.create(),
  lastWall = Date.now(),
  clock = 0,
  lastFrame = 0;
let cameBack = 0,
  stored = true,
  recording = false,
  gesture = null,
  caption = '',
  captionUntil = 0,
  clickDot = null,
  arrival = null,
  preview = null;
const draggedRig = new Set();
let width = 0,
  height = 0,
  dpr = 1,
  lastUI = '',
  activeOptions = prefs.snapshot();
function setText(id, str) {
  if (el(id).textContent !== str) el(id).textContent = str;
}
function tone(f = 370, d = 0.07, v = 0.035, kind = 'triangle', slide = 0) {
  audio.tone(f, d, v, kind, slide);
}
function chord(ok) {
  tone(ok ? 392 : 205, 0.23, 0.055, 'triangle', ok ? 11 : -53);
  tone(ok ? 587 : 311, 0.38, 0.035, 'sine', ok ? 5 : -88);
}
function mishap(reason) {
  if (reason === 'birdMiss') {
    tone(1120, 0.45, 0.047, 'sine');
    tone(1690, 0.27, 0.018, 'triangle');
  } else chord(false);
}
function announce(msg, hold = 2700) {
  caption = msg;
  captionUntil = performance.now() + hold;
  setText('caption', msg);
}
function save() {
  if (s.phase !== 'foyer') stored = writeJson(SAVE, { state: s, at: lastWall });
}
function beginRecording(resumed) {
  rec.start({ version: g.VERSION, seed: s.seed, resumed, stage: s.phase, ...prefs.snapshot() });
  rec.event('start', { version: g.VERSION, resumed });
  recording = true;
}
function report(events) {
  for (const [name, data] of events) {
    if (name === 'start') {
      beginRecording(false);
      continue;
    }
    rec.event(name, data);
    if (name === 'end') {
      rec.end('won', { stage: data.stage, seats: g.seats(s), bookings: s.sold, mask: s.mask });
      recording = false;
    }
  }
}
function clockStep(away = false) {
  const now = Date.now(),
    dt = Math.max(0, now - lastWall);
  lastWall = Math.max(lastWall, now);
  const film = s.film,
    oldBeat = film ? Math.floor((5 * film.ms) / g.SHOT) : 0;
  const previousSeats = g.seats(s),
    previousFilmMs = film?.ms;
  report(g.advance(s, dt, away || preview?.film === null));
  if (!away && g.seats(s) > previousSeats)
    arrival = { at: clock, count: g.seats(s) - previousSeats, before: previousSeats };
  if (s.film?.kind === 'cut' && previousFilmMs < g.SHOT && s.film.ms === g.SHOT) {
    chord(g.firstFault(s) < 0);
    save();
  }
  if (!away && s.film?.kind === 'cut') {
    const beat = Math.floor((5 * s.film.ms) / g.SHOT);
    if (beat < 5 && beat !== oldBeat) tone([220, 247, 392, 330, 523][beat], 0.26, 0.032, 'sine');
  }
  if (film && !s.film) {
    if (s.result) announce(W.subtitle[s.result]);
    if (s.phase === 'end' || s.result === 'duetGood' || s.result === 'soloGood') chord(true);
    else if (/Miss$/.test(s.result) || film.kind === 'cut') mishap(s.result);
    if (s.phase === 'end') {
      audio.noise(0.26, 0.08, 1400);
      announce(W.salBow, 3600);
    }
    save();
    refresh(true);
  }
}
// The same company completes its shows while the theatre is closed.
if (s.phase !== 'foyer' && Number.isSafeInteger(saved?.at) && saved.at > 0) {
  const count = g.seats(s);
  g.advance(s, Math.max(0, lastWall - saved.at), true);
  cameBack = g.seats(s) - count;
}
for (const [id, key] of Object.entries({
  brand: 'company',
  posterLine: 'poster',
  titleA: 'titleA',
  titleB: 'titleB',
  opening: 'opening',
  opening2: 'opening2',
  bow: 'endTitle',
  end1: 'end1',
  end2: 'end2',
  settingsTitle: 'options',
  closeOptions: 'close',
  restartTitle: 'confirmNew',
  cancel: 'cancel',
  replace: 'replace'
}))
  setText(id, W[key]);
document.title = W.title + ' · ' + W.series;
setText('edition', W.series + ' · ' + W.edition(g.VERSION));
el('settings').setAttribute('aria-label', W.options);
canvas.setAttribute('aria-label', W.stageLabel);
el('strip').setAttribute('aria-label', W.stripLabel);
const redrawSettings = prefs.panel(el('choices'), {
  label: (id) => W[id],
  name: (_, v) => W[v],
  onChange: () => {
    activeOptions = prefs.snapshot();
    tone(494);
  }
});
reduced.addEventListener('change', () => {
  activeOptions = prefs.snapshot();
  redrawSettings();
});
rec.toggle(el('recording'));
function notice() {
  const notice = rec.notice(el('notice'));
  const lead = notice?.firstChild;
  if (lead?.nodeType === 3 && lead.data.includes('untick')) {
    lead.data = lead.data.replace('game lab”.', 'game lab” in Settings.');
  }
}
function button(type, primary = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.act = type;
  b.textContent = W[type];
  if (primary) b.className = 'primary';
  b.onclick = () => command(type);
  return b;
}
// Native disabled buttons swallow touch and keyboard clicks before we can show the prerequisites.
el('desk').addEventListener('click', (event) => {
  const control = event.target.closest('button[aria-disabled="true"]');
  if (!control) return;
  event.stopPropagation();
  const flash = [{}, { backgroundColor: '#ffdb85', color: '#302524', opacity: 1 }, {}];
  control.animate(activeOptions.motion === 'reduced' ? flash : [
    { transform: 'translateX(0)' }, { transform: 'translateX(-4px)' },
    { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }
  ], 260);
  if (s.phase === 'duet')
    Array.from(el('strip').children).forEach((cue, i) => {
      if (!s.marks[i]) cue.animate(flash, 620);
    });
}, true);
function roleCopy() {
  if (s.phase === 'flight') return s.take ? W.retake : s.level ? W.flyHigh : W.flyFirst;
  if (s.phase === 'pins') return W.pin[s.pins.length];
  if (s.phase === 'audition') {
    if ((preview ?? s).film) return W.auditioning;
    if (s.tool === 'roof') return W.rigRoof;
    if (s.tool === 'glove') return W.rigGlove;
    return s.passed ? W.soloPass : s.result === 'soloMiss' ? W.soloFail : W.solo;
  }
  if (s.phase === 'audience') {
    if (s.film.ms < g.SHOT) return W.seeCut;
    const bad = g.firstFault(s);
    return bad < 0 ? W.salBow : W.beatNames[bad] + ' · ' + W.subtitle[g.fault(s, bad)];
  }
  if (s.phase === 'finale') {
    if (s.beat === 3 && !s.mask && g.cut(s).moored)
      return 'The ferry is moored. Drag its sail over the rod joint to mask the fox.';
    return W.direction[g.fault(s, s.beat)];
  }
  if (s.phase === 'duet') {
    if (s.film?.kind === 'promotion') return W.handLines[Number(s.sold > 0)] + ' Tap the cloth to skip.';
    if (s.film?.kind === 'duet') return 'Duet at double speed. Tap the stage to skip.';
    if (s.signed)
      return s.sold
        ? 'Open the finale or sign another booking.'
        : 'Sign the duet to give the caller the fox rod.';
    if (g.canOpen(s)) return 'Your cue sheet is set. Open the finale or rehearse another booking.';
    if (g.duet(s) === 'duetGood') return 'All three cues are set. Run their duet.';
    if (s.marks[s.beat]) return 'This cue is pinned. Select an unfinished beat or reopen this one.';
    return W.duetCue[s.beat];
  }
  return '';
}
function beatButtons() {
  const host = el('strip');
  if (s.film?.kind === 'promotion') {
    host.replaceChildren();
    return;
  }
  if (s.phase === 'audition') {
    host.replaceChildren(
      ...['roof', 'glove', 'flight'].map((name) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = W.tools[name];
        b.setAttribute('aria-pressed', String(s.tool === name));
        b.className = s.tool === name ? 'on' : '';
        b.onclick = () => dispatch({ type: 'tool', name });
        return b;
      })
    );
    return;
  }
  if (!['duet', 'finale'].includes(s.phase) && !(s.phase === 'flight' && s.take)) {
    host.replaceChildren();
    return;
  }
  const before = Array.from(host.children);
  const duet = s.phase === 'duet',
    final = s.phase === 'finale';
  const count = duet ? 3 : 5;
  for (const b of before.slice(count)) b.remove();
  const f = final ? g.cut(preview ?? s) : {};
  const checks = [f.jaw, f.rod, f.bird, f.ferry, f.sky];
  for (let i = 0; i < count; i++) {
    const b = before[i] ?? document.createElement('button');
    b.type = 'button';
    const label = final ? W.beatNames[i] : duet ? W.duetNames[i] : W.beatNums[i];
    const locked = duet && !g.cueUnlocked(s, i);
    const mark = final ? (checks[i] ? '✓ ' : '× ') : duet && s.marks[i] && !locked ? '✓ ' : '';
    const reason = locked ? 'After ' + W.beatNums[i - 1] : '';
    const unavailable = locked || (duet && s.film?.kind === 'duet');
    b.setAttribute('aria-disabled', String(unavailable));
    b.textContent = unavailable ? label + ' · ' + (reason || 'On air') : mark + label;
    if (final) {
      const parts = f.parts[i];
      b.dataset.score = parts.filter(Boolean).length + '/' + parts.length;
    } else delete b.dataset.score;
    b.setAttribute('aria-pressed', String(i === s.beat));
    b.setAttribute(
      'aria-label',
      W.stopLab(i, unavailable ? b.textContent : label) +
        (final ? (checks[i] ? ', on cue' : ', needs a fix') + ', ' + b.dataset.score : mark ? ', pinned' : '')
    );
    b.className = (i === s.beat ? 'on ' : '') + (mark.startsWith('✓') ? 'marked' : '');
    b.classList.toggle('failed', final && i === s.beat && !checks[i] && s.result === g.fault(s, i));
    b.dataset.detail = final
      ? W.subtitle[g.fault(preview ?? s, i)]
      : duet
        ? locked
          ? reason
          : s.marks[i]
            ? 'Pinned'
            : 'On stage'
        : 'Flight frame ' + (i + 1);
    b.onclick = () => dispatch({ type: 'beat', n: i });
    if (!before[i]) host.append(b);
  }
}
function showSelectedTab() {
  if (!['duet', 'finale'].includes(s.phase)) return;
  const strip = el('strip'),
    tab = strip.children[s.beat];
  if (tab && strip.scrollWidth > strip.clientWidth)
    strip.scrollLeft +=
      tab.getBoundingClientRect().left -
      strip.getBoundingClientRect().left -
      (strip.clientWidth - tab.offsetWidth) / 2;
}
function refresh(force = false) {
  const house = g.seats(s),
    key = [
      s.phase,
      s.level,
      !!s.take,
      s.pins.length,
      s.tool,
      s.rigged,
      s.result,
      s.beat,
      s.passed,
      s.signed,
      s.sold,
      s.film?.kind,
      s.film?.kind === 'cut' && s.film.ms === g.SHOT,
      s.mask,
      s.pickup,
      s.ferry,
      !!s.marks[s.beat],
      g.canOpen(s),
      stored
    ].join('/');
  setText('house', s.hired ? W.seats(house) : W.series);
  if (s.hired) setText('admissions', W.house(house));
  if (s.phase === 'duet') setText('progress', W.house(house));
  if (!force && key === lastUI) return;
  lastUI = key;
  el('foyer').hidden = s.phase !== 'foyer';
  el('poster').hidden = s.phase !== 'foyer';
  el('end').hidden = s.phase !== 'end';
  el('promotionBill').hidden = s.film?.kind !== 'promotion';
  if (s.film?.kind === 'promotion') setText('newTitle', W.handTitles[Number(s.sold > 0)]);
  el('desk').hidden = ['foyer', 'end'].includes(s.phase);
  el('soloCredit').hidden = !s.hired;
  setText('soloCredit', s.sold ? W.callerStrip : W.soloStrip);
  el('housePanel').hidden = !s.hired;
  if (s.hired)
    setText(
      'engagement',
      s.book ? W.bills[g.billName(s.book)] + ' · ' + W.showCount(s.sold) : 'Mina’s glove solo'
    );
  const selected =
    !s.film && (s.phase === 'duet' ? W.duetNames[s.beat] : s.phase === 'finale' ? W.beatNames[s.beat] : '');
  el('stageCue').hidden = !selected;
  if (selected) setText('stageCue', selected);
  setText('role', s.phase === 'duet' && s.sold ? W.handTitles[1] : W.roles[s.phase]);
  const scene =
    s.phase === 'flight' && s.level
      ? W.roofTitle
      : s.phase === 'duet'
        ? W.bills[g.billName(s)]
        : W.scene[s.phase];
  setText(
    'scene',
    s.film?.kind === 'promotion'
      ? 'Passing the rod'
      : s.phase === 'duet'
        ? scene + ' · ' + W.duetNames[s.beat]
        : s.phase === 'finale'
          ? W.beatNames[s.beat] + ' · ' + scene
          : scene
  );
  setText('instruction', roleCopy());
  if (s.phase !== 'duet')
    setText(
      'progress',
      s.phase === 'flight' && s.take
        ? W.takeNumber(s.takeNumber)
        : s.phase === 'pins'
          ? W.pinCount(s.pins.length)
          : s.phase === 'finale' && (s.beat === 2 || (s.beat === 3 && s.mask === 'sail'))
            ? W.tooth(s.beat === 2 ? s.pickup : s.ferry)
            : ''
    );
  el('progress').classList.toggle('ready', g.canOpen(s));
  beatButtons();
  showSelectedTab();
  const host = el(s.phase === 'foyer' ? 'startActions' : s.phase === 'end' ? 'endActions' : 'actions');
  const names = g.controls(s);

  const old = Array.from(host.children);
  if (old.length !== names.length || old.some((b, i) => b.dataset.act !== names[i]))
    host.replaceChildren(...names.map((type, i) => button(type, i === 0)));
  for (const b of host.children) {
    const type = b.dataset.act;
    let lock = '';
    if (type === 'checkpoint' && !g.canOpen(s)) {
      const left = g.cuesLeft(s);
      lock = s.sold ? 'Set ' + left + ' more cue' + (left === 1 ? '' : 's') : 'Finale · sign duet';
    }
    if (type === 'audition' && s.film?.kind === 'solo') lock = 'Finish Mina’s solo';
    if (type === 'study' && s.film?.kind === 'study') lock = 'Finish this take';
    if (['bow', 'backstage'].includes(type) && s.film.ms < g.SHOT)
      lock = type === 'bow' ? 'Bow · after cut' : 'Edit · after cut';
    b.setAttribute('aria-disabled', String(!!lock));
    b.textContent =
      lock ||
      (type === 'reopen'
        ? 'Reopen ' + W.beatNums[s.beat]
        : type === 'skip' && s.film.kind !== 'promotion'
          ? 'Skip ' + s.film.kind
          : W[type]);
  }
  if (!stored) announce(W.noSave);
}
function dispatch(a) {
  cancelDrag();
  clockStep();
  const before = s.result,
    phase = s.phase;
  const oldScore = phase === 'finale' ? g.cut(s).parts[s.beat].filter(Boolean).length : 0;
  if (a.type === 'encore' && !recording) beginRecording(true);
  const events = g.act(s, a);
  if (phase !== 'audition' && s.phase === 'audition') draggedRig.clear();
  report(events);
  const directionalMiss = ['early', 'late', 'short', 'long'].includes(s.result);
  if (directionalMiss && a.p) clickDot = { p: a.p, at: performance.now(), word: s.result };
  const miss = directionalMiss || /Miss$/.test(s.result);
  const repaired =
    phase === 'finale' &&
    s.phase === 'finale' &&
    a.type !== 'beat' &&
    g.cut(s).parts[s.beat].filter(Boolean).length > oldScore;
  if (repaired) {
    tone(466, 0.15, 0.045);
    tone(698, 0.18, 0.025, 'sine');
  } else if (miss) mishap(s.result);
  else if (s.film?.kind === 'promotion') {
    tone(s.sold ? 523 : 392, 0.42, 0.055);
    tone(s.sold ? 784 : 587, 0.55, 0.035, 'sine');
  } else if (a.type === 'bow' && s.phase === 'end') {
    chord(true);
    audio.noise(0.26, 0.08, 1400);
  } else if (s.result === 'caught' || a.type === 'handoff' || a.type === 'book' || a.type === 'checkpoint')
    chord(true);
  else
    tone(a.type === 'beat' ? 300 + 62 * a.n : a.type === 'pin' ? 420 + 85 * s.pins.length : 375, 0.08, 0.034);
  if (s.result && (s.result !== before || !['beat', 'premiere'].includes(a.type)))
    announce(W.subtitle[s.result] ?? '');
  else if (phase !== s.phase || a.type === 'beat' || s.film) announce('');
  if (s.phase === 'finale' && a.type === 'beat') announce(W.subtitle[g.fault(s, s.beat)], 2100);
  if (phase === 'audience' && s.phase === 'finale')
    announce(W.beatNames[s.beat] + ' missed · ' + W.subtitle[s.result], 3600);
  if (s.phase === 'flight' && a.type === 'start' && !stored) announce(W.noSave);
  save();
  refresh(true);
}
function command(type) {
  audio.unlock();
  if (type === 'newShow') {
    el('restart').showModal();
    return;
  }
  dispatch({ type });
}
el('settings').onclick = () => {
  audio.unlock();
  tone();
  cancelDrag();
  clockStep();
  el('options').showModal();
};
el('closeOptions').onclick = () => {
  el('options').close();
  tone();
};
el('cancel').onclick = () => {
  el('restart').close();
  tone();
};
el('replace').onclick = () => {
  el('restart').close();
  s = g.create();
  lastWall = Date.now();
  dispatch({ type: 'start' });
};
function size() {
  const r = canvas.getBoundingClientRect();
  width = r.width;
  height = r.height;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  if (width && height) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  showSelectedTab();
}
function px(e) {
  const r = canvas.getBoundingClientRect(),
    b = board(r.width, r.height);
  return { p: b.world(e.clientX - r.left, e.clientY - r.top), b };
}
function near(b, a, p, r = 25) {
  return Math.hypot(b.x(a.x) - b.x(p.x), b.y(a.y) - b.y(p.y)) <= Math.max(r, 17 * b.u);
}
function handles() {
  if (s.phase === 'flight') return [['take', g.scenery(s.level).perch]];
  if (s.phase === 'pins') return [['pin', s.take[g.sourcePin(s, s.pins.length)]]];
  if (s.phase === 'audition')
    return [s.tool === 'flight' ? ['lift', g.flight(s)[s.pins[1]]] : ['rig', g.auditionSet(s)[s.tool]]];
  if (s.phase === 'duet' && !s.film && !s.marks[s.beat]) {
    const v = g.venue(s);
    return [s.beat === 2 ? ['catch', v.glove] : ['paw', v.grip]];
  }
  return s.phase === 'finale' ? g.finaleGrips(s) : [];
}
function cancelDrag() {
  if (gesture) {
    const id = gesture.id;
    if (preview) clockStep();
    gesture = null;
    preview = null;
    setText('caption', performance.now() < captionUntil ? caption : '');
    setText('instruction', roleCopy());
    if (s.phase === 'finale') beatButtons();
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
}
canvas.addEventListener('pointerdown', (e) => {
  if (gesture || (e.pointerType === 'mouse' && e.button !== 0)) return;
  if (['promotion', 'duet'].includes(s.film?.kind) || (s.film?.kind === 'cut' && s.film.ms < g.SHOT)) {
    e.preventDefault();
    audio.unlock();
    command('skip');
    return;
  }
  const { p, b } = px(e);
  const available = handles();
  // Catch is a tap on the receiving area. Judge it when the finger lifts.
  const [kind, handle] = (available[0]?.[0] === 'catch' ? available[0] : nearestGrip(b, p, available)) ?? [];
  clickDot = { p, at: performance.now() };
  if (!available.length) {
    tone(238, 0.045, 0.018);
    return;
  }
  audio.unlock();
  if (!kind) {
    tone(210, 0.06, 0.025);
    announce(W.missTouch, 1150);
    return;
  }
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  tone(335, 0.09, 0.032);
  if (kind === 'pin') {
    dispatch({ type: 'pin', p: Math.hypot(p.x - handle.x, p.y - handle.y) < 0.105 ? p : handle });
    canvas.releasePointerCapture(e.pointerId);
    return;
  }
  if (kind === 'take' || kind === 'lift' || kind === 'rig') {
    clockStep();
    preview = { ...s, film: null, result: '' };
    setText('caption', '');
    setText('instruction', roleCopy());
  }
  gesture = {
    kind,
    beat: s.beat,
    id: e.pointerId,
    p: handle,
    origin: handle,
    dx: handle.x - p.x,
    dy: handle.y - p.y,
    start: e.timeStamp,
    points: [{ ...handle, t: 0 }],
    slope: 0
  };
});
function move(e, last = false) {
  if (!gesture || gesture.id !== e.pointerId) return;
  const { p, b } = px(e),
    d = gesture,
    prev = d.p;
  d.p = g.point(g.clamp(p.x + d.dx), g.clamp(p.y + d.dy));
  if (d.kind === 'rig' && Math.hypot(b.x(d.p.x) - b.x(d.origin.x), b.y(d.p.y) - b.y(d.origin.y)) > 2)
    draggedRig.add(s.tool);
  d.slope = g.clamp((d.p.y - prev.y) * 33, -1, 1);
  if (s.phase === 'finale') {
    preview = { ...s };
    g.act(preview, { type: d.kind, beat: d.beat, p: d.p });
    beatButtons();
    setText('instruction', W.direction[g.fault(preview, s.beat)]);
  }
  if (d.kind === 'take') {
    const glove = g.scenery(s.level).glove;
    if (last && near(b, d.p, glove, 24)) d.p = glove;
    const t = Math.max(0, e.timeStamp - d.start),
      old = d.points.at(-1);
    if (t - old.t >= 10 || last) {
      if (d.points.length >= 4095) d.points = d.points.filter((_, i) => i % 2 === 0);
      d.points.push({ ...d.p, t });
    }
  }
}
canvas.addEventListener('pointermove', (e) => {
  if (gesture) {
    const list = e.getCoalescedEvents?.();
    for (const event of list?.length ? list : [e]) move(event);
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (gesture?.id !== e.pointerId) return;
  move(e, true);
  const d = gesture;
  const { p: finger } = px(e);
  cancelDrag();
  if (d.kind === 'catch') d.p = finger;
  if (d.kind === 'rig') {
    const star = g.scenery(2, s.seed)[s.tool];
    if (Math.hypot(finger.x - star.x, finger.y - star.y) <= 0.12) d.p = star;
  }
  const a =
    d.kind === 'take'
      ? { type: 'take', points: d.points }
      : d.kind === 'lift'
        ? { type: 'lift', y: d.p.y }
        : { type: d.kind, beat: d.beat, p: d.p, finger };
  dispatch(a);
});
for (const event of ['pointercancel', 'lostpointercapture'])
  canvas.addEventListener(event, (e) => {
    if (gesture?.id === e.pointerId) cancelDrag();
  });
let suspended = false;
function depart() {
  if (suspended) return;
  suspended = true;
  clockStep();
  save();
  cancelDrag();
  audio.hold();
  lastFrame = 0;
}
function arrive() {
  if (!suspended) return;
  suspended = false;
  const was = g.seats(s);
  clockStep(true);
  refresh(true);
  if (g.seats(s) > was) announce(W.returnHouse(g.seats(s) - was));
  save();
  lastFrame = 0;
  audio.release();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) depart();
  else arrive();
});
window.addEventListener('pagehide', depart);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) arrive();
});
function frame(now) {
  if (!document.hidden) {
    if (lastFrame) clock += Math.min(0.15, (now - lastFrame) / 1000);
    lastFrame = now;
    const stopped = el('options').open || el('restart').open;
    clockStep(stopped);
    if (caption && now > captionUntil) announce('');
    refresh();
    if (width && height) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      draw(ctx, width, height, preview ?? s, {
        arrival,
        drag: gesture,
        guideRig: !draggedRig.has(s.tool),
        time: clock,
        reduced: activeOptions.motion === 'reduced',
        ivory: activeOptions.look === 'ivory'
      });
      if (clickDot && now - clickDot.at < (clickDot.word ? 1350 : 230)) {
        const b = board(width, height),
          t = Math.min(1, (now - clickDot.at) / 230);
        ctx.beginPath();
        ctx.arc(
          b.x(clickDot.p.x),
          b.y(clickDot.p.y),
          activeOptions.motion === 'reduced' ? 9 : 4 + 13 * t,
          0,
          2 * Math.PI
        );
        ctx.strokeStyle = 'rgba(255,237,180,' + (1 - t) + ')';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (clickDot.word && s.phase === 'duet') {
          // Keep the word beside the release, clear of the moving targets.
          const x = b.x(clickDot.p.x),
            y = b.y(clickDot.p.y);
          const v = g.venue(s);
          const targets = [v.grip, v.ghost, v.glove, v.target];
          const pad = Math.max(25, 27 * b.u);
          const labelX = g.clamp(x, 30, width - 30);
          const labelY =
            [y - pad - 2, y + pad + 19, b.y(0) - 4].find(
              (bottom) =>
                bottom > 18 &&
                bottom < height &&
                targets.every(
                  (p) =>
                    Math.abs(labelX - b.x(p.x)) > 24 + pad ||
                    bottom < b.y(p.y) - pad ||
                    bottom - 18 > b.y(p.y) + pad
                )
            ) ?? b.y(0) - 4;
          ctx.strokeStyle = '#623b2c';
          ctx.strokeRect(x - 3, y - 3, 6, 6);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(labelX, labelY);
          ctx.stroke();
          ctx.fillStyle = '#392c24';
          ctx.fillRect(labelX - 24, labelY - 17, 48, 18);
          ctx.fillStyle = '#ffe5ae';
          ctx.font = 'bold 13px system-ui';
          ctx.textAlign = 'center';
          ctx.fillText(clickDot.word, labelX, labelY - 3);
        }
      }
    }
  }
  requestAnimationFrame(frame);
}
refresh(true);
notice();
if (s.phase !== 'foyer' && s.phase !== 'end') beginRecording(true);
if (cameBack) announce(W.returnHouse(cameBack), 3800);
new ResizeObserver(size).observe(el('stageframe'));
size();
requestAnimationFrame(frame);
