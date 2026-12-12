import { jobs } from './econ.js';
import { summary } from './take.js';
import { words as W } from './text.js';
import { ladder, compact, goal } from './progress.js';
import * as cast from './cast/index.js';

const tickRate = 60;
const item = (name, text = '') => {
  const el = document.createElement(name);
  el.textContent = text;
  return el;
};
const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const fill = (el, fraction) => el.style.setProperty?.('--filled', 360 * fraction + 'deg');
const sourceKey = link => link.unit ?? Object.keys(W.links).find(k => W.links[k] === link.label);
export function measure(link) {
  const key = sourceKey(link);
  return (W.linkValue[key === 'drop' ? 'beat' : key] ?? String)(link.value);
}

// Keep an assigned recording and its public edges together. An assignment
// can change without a change to the job number or even to its quality.
export function edges(job, take, id) {
  const data = summary(take, id);
  return (job.carried?.(data) ?? []).map(link => ({
    ...link, source: data.job, id: data.takeId, target: jobs.find(j => j.id === link.to).job,
    origin: job.meta.number, unit: job.linkNames?.get(link.label),
  }));
}

function reel(job, take) {
  const sim = job.replay(take, undefined, { original: true });
  if (take.job === 'moon') while (sim.view().phase === 'handoff') sim.step();
  return sim;
}

// The two-second loop is cached only while the inspector is open. Replay
// from the beginning to retain the actual pendulum and the fox's momentum.
export function excerpt(job, take, at) {
  const sim = reel(job, take);
  const start = Math.max(0, Math.min(at - 60, take.ticks - (take.job === 'moon' ? 72 : 120)));
  for (let i = 0; i < start && !sim.done(); i++) sim.step();
  return Array.from({ length: 2 * tickRate }, (_, i) => {
    const pose = { ...sim.view() };
    if (!sim.done() && (take.job !== 'moon' || pose.phase !== 'echo')) sim.step();
    return { pose, tick: start + i };
  });
}

function paint(canvas, job, pose, w, h) {
  const c = canvas.getContext('2d');
  if (!c) return;
  c.clearRect(0, 0, w, h);
  job.thumb(c, { x: 0, y: 0, w, h }, pose, cast);
}

export function makeThread(get, roster, toggle, playJob) {
  const rail = get('rail'), panel = get('thread'), inspection = get('inspection');
  const tapes = new Map(), pulses = new Map();
  let links = [], choices = [], focus = 0, index = 0, rows = [], clip, initialized = false;
  let at = 0, report = '', selected = 0, home = false, changedAt = -1000, lastRead = -1000;
  const cards = jobs.map(({ job, id }, i) => {
    const button = item('button'), name = item('span', W.stageNames[i]), frame = item('div');
    const canvas = item('canvas'), ring = item('b', String(job)), count = item('span', W.audiences[i]);
    button.type = 'button';
    button.dataset.stage = id;
    frame.append(canvas, ring);
    canvas.width = 120;
    canvas.height = 88;
    button.append(name, frame, count);
    button.addEventListener('click', () => {
      button.blur();
      toggle(true);
      choose(job);
      inspect();
    });
    return { button, canvas, ring };
  });
  // A single drawn path per exported edge. Its stroke ends at the
  // recipient, including non-adjacent uses of the same recording.
  const wires = item('canvas');
  wires.id = 'wires';
  wires.width = 1350;
  wires.height = 40;
  wires.setAttribute('aria-hidden', 'true');
  rail.replaceChildren(...cards.map(c => c.button), wires);
  rail.setAttribute('aria-label', W.stages);
  set(get('resume'), W.resume);
  get('another').setAttribute('aria-label', W.nextLink);
  get('threadButton').addEventListener('click', () => {
    get('threadButton').blur();
    if (!inspection.hidden) return toggle(false);
    toggle(true);
    inspect();
  });
  get('connection').addEventListener('click', () => {
    get('connection').blur();
    toggle(true);
    inspect();
  });
  get('another').addEventListener('click', () => {
    get('another').blur();
    if (choices.length < 2) return;
    index = (index + 1) % choices.length;
    report = '';
    if (!inspection.hidden) inspect();
    else label();
  });
  get('useJob').addEventListener('click', () => {
    get('useJob').blur();
    if (!home || !rows[focus - 1].open) return;
    const chosen = focus;
    toggle(false);
    playJob(chosen);
  });
  get('resume').addEventListener('click', () => {
    get('resume').blur();
    toggle(false);
  });

  function choose(n, incoming = false) {
    focus = n;
    const relevant = links.filter(l => l.origin === n || l.target === n);
    choices = relevant.sort((a, b) =>
      Number(incoming ? b.target === n : b.origin === n) - Number(incoming ? a.target === n : a.origin === n));
    index = 0;
    label();
  }
  function label() {
    const link = choices[index], row = rows[focus - 1];
    if (!row) return;
    const text = (inspection.hidden && report) || link?.label ||
      (row.open ? W.noThread : W.nextStage(row.name, row.rule));
    set(get('connection'), text);
    get('connection').dataset.clip = link ? 'yes' : '';
    get('connection').dataset.report = inspection.hidden && report ? 'yes' : '';
    get('connection').setAttribute('aria-label', W.caption([text, link && W.inspect]));
    get('another').hidden = choices.length < 2;
    if (choices.length > 1) set(get('another'), W.connection(index + 1, choices.length));
    for (const [i, card] of cards.entries()) {
      card.button.dataset.chosen = focus === i + 1 ? 'yes' : '';
      card.button.dataset.link = link?.target === i + 1 || link?.origin === i + 1 ? 'yes' : '';
    }
  }
  function inspect() {
    const row = rows[focus - 1], link = choices[index];
    draw(true);
    inspection.hidden = false;
    label();
    set(get('where'), row.title);
    set(get('opens'), row.rule);
    get('useJob').hidden = !home || !row.open;
    set(get('useJob'), row.done ? W.chooseJob(row.name) : W.openJob(row.name));
    get('source').hidden = get('value').hidden = get('from').hidden = !link;
    clip = null;
    if (!link) return;
    const { job, take } = tapes.get(link.origin);
    const canvas = get('source');
    canvas.width = 540;
    canvas.height = 300;
    set(get('value'), measure(link));
    set(get('from'), W.sourceLine(W.stageNames[link.origin - 1], link.id, link.from.tick, W.stageNames[link.target - 1]));
    clip = { frames: excerpt(job, take, link.from.tick), job, link, start: at };
    drawClip(panel.dataset.motion === 'reduced');
  }
  function drawClip(reduced) {
    const { frames, job, link, start } = clip;
    const i = reduced ? Math.max(0, Math.min(119, link.from.tick - frames[0].tick)) : (at - start) % 120;
    const { pose, tick } = frames[i];
    const canvas = get('source');
    paint(canvas, job, pose, 540, 300);
    const c = canvas.getContext('2d');
    const marker = 15 + (510 * (link.from.tick - frames[0].tick)) / 120;
    cast.line(c, 15, 280, 525, 280, '#733529', 3);
    cast.line(c, 15, 280, 15 + 510 * i / 120, 280, '#126552', 7);
    cast.star(c, marker, 280, Math.abs(tick - link.from.tick) < 8 ? 19 : 12, '#8d2818');
    canvas.dataset.tick = String(tick);
  }
  function record(v, takeFor) {
    let dirty = !initialized;
    for (const { job: n, take: assignment } of v.jobs) {
      const job = roster.get(n), take = job && assignment && takeFor(n);
      if (!take) {
        if (tapes.delete(n)) dirty = true;
        continue;
      }
      if (tapes.get(n)?.take === take && tapes.get(n).id === assignment.id) continue;
      const connections = edges(job, take, assignment.id);
      tapes.set(n, { job, take, id: assignment.id, connections, sim: reel(job, take) });
      dirty = true;
    }
    if (dirty) {
      links = Array.from(tapes.values()).flatMap(t => t.connections);
      pulses.clear();
      initialized = true;
    }
    return dirty;
  }
  function center() {
    const current = rows.find(r => r.current);
    if (!current || panel.hidden) return;
    const slot = cards[current.job - 1].button, scroll = get('scroll');
    if (slot.offsetWidth && scroll.scrollWidth > scroll.clientWidth)
      scroll.scrollLeft = rail.offsetLeft + slot.offsetLeft + (slot.offsetWidth - scroll.clientWidth) / 2;
  }
  function update(v, run, installed, takeFor, state) {
    const { ticket, score, title, motion } = state;
    home = state.home && !ticket && !state.preview;
    const dirty = record(v, takeFor);
    const next = goal(v, run, installed, ticket, state);
    const available = Math.min(v.completed + 1, v.job, installed);
    const active = state.home && available > v.completed ? available : run.job;
    const old = rows.find(r => r.current)?.job;
    rows = ladder(v, active, installed);
    const visible = state.home || score || title || !inspection.hidden;
    const opening = panel.hidden && visible;
    panel.hidden = !visible;
    get('progress').hidden = false;
    panel.dataset.motion = get('progress').dataset.motion = motion;
    const reset = ticket || (visible ? next.reset : '');
    get('resetInfo').hidden = !reset;
    if (reset) {
      const [keep, lose] = W.resetInfo[reset];
      set(get('keep'), keep);
      set(get('lose'), lose);
    }
    const amounts = [compact(v.echoes), v.perSecond < 1000 ? v.perSecond.toFixed(1) : compact(v.perSecond),
      run.unlocked.includes('stars') ? v.stars : null];
    const meter = get('meter');
    const amountLabel = W.meter(...amounts);
    if (meter.dataset.value !== amountLabel || meter.dataset.width !== String(meter.clientWidth)) {
      meter.dataset.width = String(meter.clientWidth);
      meter.dataset.value = amountLabel;
      set(meter, amountLabel);
      meter.setAttribute('aria-label', amountLabel);
      if (meter.scrollWidth > meter.clientWidth) set(meter, W.shortRate(...amounts));
    }
    set(get('goal'), next.line);
    fill(get('goal'), next.fraction);
    set(get('threadButton'), W.thread + '\n' + W.stageButton(active, W.stageNames[active - 1]));
    get('threadButton').setAttribute('aria-expanded', String(!inspection.hidden));
    for (const [i, row] of rows.entries()) {
      const { button, ring, canvas } = cards[i], j = v.jobs[i];
      button.dataset.done = row.done ? 'yes' : '';
      button.dataset.ready = row.open ? 'yes' : '';
      button.setAttribute('aria-current', row.current ? 'step' : 'false');
      if (j.take) row.rule = W.taught(W.helpers[i], j.take.id, Math.round(j.take.quality * 100));
      button.setAttribute('aria-label', W.caption([row.title, row.rule]));
      ring.hidden = row.done;
      canvas.hidden = !row.done;
      fill(ring, row.open && !row.done ? next.fraction : row.fraction);
    }
    if (dirty || old !== active || selected !== run.job || state.newScreen) {
      if (inspection.hidden) {
        selected = run.job;
        choose(score ? run.job : active, !score && !state.home);

      }
    }
    if (opening || old !== active || state.newScreen) center();
    if (state.newScreen) {
      report = score ? state.effect : '';
      if (report) changedAt = at;
      label();
    }
    if (visible && (dirty || state.newScreen)) draw(true);
  }
  function pulse(target, names) {
    for (const link of links) {
      if (link.to !== target || !names.includes(link.label)) continue;
      const prior = pulses.get(link);
      pulses.set(link, at);
      lastRead = at;
      if (prior === undefined || at - prior > 1) {
        get('threadButton').dataset.read = sourceKey(link);
        get('threadButton').dataset.at = String(at);
      }
    }
  }
  function drawWires(reduced) {
    const c = wires.getContext('2d');
    c.clearRect(0, 0, 1350, 40);
    cast.line(c, 75, 1, 1275, 1, '#aa6947', 3);
    for (const [i, edge] of links.entries()) {
      const x = 150 * edge.origin - 75, y = 150 * edge.target - 75;
      const active = edge === choices[index];
      const dt = at - (pulses.get(edge) ?? -1000);
      const lit = dt < 44 || (selected === edge.origin && at - changedAt < 105);
      const deep = 18 + (i % 3) * 9;
      const height = t => deep * Math.sin(Math.PI * t);
      c.beginPath();
      for (let k = 0; k <= 32; k++) c.lineTo(x + (y - x) * k / 32, height(k / 32));
      c.strokeStyle = lit ? '#abffdc' : active ? '#ffdb7b' : '#b37052';
      c.lineWidth = lit ? 7 : active ? 5 : 2;
      c.stroke();
      if (lit || active) {
        const t = reduced || !lit ? 0.5 : ((at - changedAt < 105 ? at - changedAt : at) % 48) / 48;
        cast.oval(c, x + (y - x) * t, height(t), 8, 7, lit ? '#e2fff0' : '#ffde8a');
      }
    }
  }
  function draw(force = false) {
    const reduced = panel.dataset.motion === 'reduced';
    const hot = at - lastRead < 44 ? 'yes' : '';
    if (get('threadButton').dataset.hot !== hot) get('threadButton').dataset.hot = hot;
    if (panel.hidden) return;
    if (!force && at % 4) return;
    drawWires(reduced);
    if (clip && (!reduced || force)) drawClip(reduced);
    for (const [n, tape] of tapes) {
      if (reduced && !force) continue;
      const { job, take } = tape;
      if (!reduced && !force) for (let i = 0; i < 4; i++) {
        if (tape.sim.done() || (n === 1 && tape.sim.view().phase === 'echo')) tape.sim = reel(job, take);
        tape.sim.step();
      }
      paint(cards[n - 1].canvas, job, tape.sim.view(), 120, 88);
    }
  }
  return {
    update, pulse, draw, center,
    advance() { at++; draw(); },
    close() { clip = null; inspection.hidden = true; choose(rows.find(row => row.current)?.job ?? selected); },
    read(n) { return tapes.get(n)?.connections[0]; },
    incoming(n) { return links.filter(l => l.target === n); },
  };
}
