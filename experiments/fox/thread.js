import { linkId } from './unlock.js';
import { moonScore } from './sim.js';
import { mark, end } from './profile.js';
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
  const format = W.linkValue[key === 'drop' ? 'beat' : key];
  return format ? format(link.value) : typeof link.value === 'number' ? W.number(link.value) : String(link.value);
}

// Keep an assigned recording and its public edges together. An assignment
// can change without a change to the job number or even to its quality.
export function edges(job, take, id, flourishes) {
  const data = {...summary(take,id),flourishes};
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
    // This clip retains poses after the simulation has advanced. Detach
    // mutable view buffers only here, never the whole source recording.
    for(const field of ['head','hand','grip','arrival','gates','preview','waves','scene','lead','light',
      'tiles','live','open','target','layers','moon','groups']){
      const value=pose[field];
      if(value && typeof value==='object')pose[field]=structuredClone(value);
    }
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
  let links = [], focus = 0, link, rows = [], clip, initialized = false;
  const map = get('map');
  map.setAttribute('aria-label', W.connections);
  let lines = [];
  const visible = new Set();
  const observer = globalThis.IntersectionObserver && new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.isIntersecting) visible.add(e.target);
      else visible.delete(e.target);
    }
  }, { root: get('scroll') });
  let at = 0, report = '', selected = 0, home = false, changedAt = -1000, lastRead = -1000;
  const cards = jobs.map(({ job, id }, i) => {
    const button = item('button'), name = item('span', W.stageNames[i]), frame = item('div');
    const canvas = item('canvas'), ring = item('b'), count = item('span', W.audiences[i]);
    button.type = 'button';
    button.dataset.stage = id;
    frame.append(canvas, ring);
    observer?.observe(button);
    canvas.width = 120;
    canvas.height = 88;
    button.append(name, frame, count);
    button.addEventListener('click', () => {
      if (get('theatre')?.inert || panel.hidden || !Array.from(rail.children).includes(button)) return;
      button.blur();
      toggle(true);
      choose(job);
      inspect();
    });
    return { button, canvas, ring, name, count };
  });
  // A single drawn path per exported edge. Its stroke ends at the
  // recipient, including non-adjacent uses of the same recording.
  const wires = item('canvas');
  wires.id = 'wires';
  wires.width = 1350;
  wires.height = 40;
  wires.setAttribute('aria-hidden', 'true');
  let extent = 0, known = 0, grants = -1, firstVisit=false;
  rail.setAttribute('aria-label', W.stages);
  set(get('resume'), W.close);
  function explore() {
    get('threadButton').blur();
    if (get('theatre')?.inert || get('progress').hidden || !links.length) return;
    if (!inspection.hidden) return toggle(false);
    toggle(true);
    inspect();
  }
  get('threadButton').addEventListener('click',explore);
  get('connection').addEventListener('click', () => {
    if (get('theatre')?.inert || panel.hidden || get('links').hidden) return;
    get('connection').blur();
    toggle(true);
    inspect();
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
    link = links.find(l => incoming ? l.target === n : l.origin === n)
      ?? links.find(l => l.origin === n || l.target === n);
    label();
  }
  // Show every connection first, in story order, followed by stage rules.
  // No pagination and no second graph of
  // inherited values. A button's whole labelled line is its hit area.
  function buildMap() {
    lines = [];
    const stages = [], nodes = [];
    for (const row of rows) {
      const stage = item('button');
      stage.dataset.job = row.id;
      const extras=tapes.get(row.job)?.connections[0]?.flourishes??[];
      const rule=W.caption([row.rule,...extras.map(W.favorite)]);
      stage.append(item('b', row.name), item('span', rule));
      stage.setAttribute('aria-label', W.caption([row.title, rule]));
      stage.addEventListener('click', () => { choose(row.job); inspect(); });
      lines.push({ stage, job: row.job });
      stages.push(stage);
      for (const edge of links) {
        if (edge.origin !== row.job) continue;
        const line = item('button');
        line.dataset.to = edge.to;
        line.dataset.from = edge.source;
        const to = W.stageNames[edge.target - 1];
        line.append(item('b', row.name), item('span', edge.label), item('b', to));
        line.setAttribute('aria-label', W.caption([W.endpoints(row.name, to), edge.label]));
        line.addEventListener('click', () => {
          focus = edge.origin;
          link = edge;
          inspect();
        });
        nodes.push(line);
        lines.push({ stage: line, edge });
      }
    }
    map.replaceChildren(...nodes, ...stages);
  }
  function label() {
    const row = rows[focus - 1];
    if (!row) return;
    const text = (inspection.hidden && report) || link?.label ||
      (row.open ? W.noThread : W.nextStage(row.name, row.rule));
    get('links').hidden = !link && !report;
    set(get('connection'), text);
    get('connection').dataset.clip = link ? 'yes' : '';
    get('connection').dataset.report = inspection.hidden && report ? 'yes' : '';
    get('connection').setAttribute('aria-label', W.caption([text, link && W.inspect]));
    for (const { stage, job, edge } of lines)
      stage.setAttribute('aria-pressed', String(job ? job === focus : edge === link));
    for (const [i, card] of cards.entries()) {
      card.button.dataset.chosen = focus === i + 1 ? 'yes' : '';
      card.button.dataset.link = link?.target === i + 1 || link?.origin === i + 1 ? 'yes' : '';
    }
  }
  function inspect() {
    const row = rows[focus - 1];
    if (!row) return;
    if (!lines.length) {
      buildMap();
      map.scrollTop = 0;
    }
    inspection.hidden = false;
    label();
    set(get('where'), row.title);
    set(get('opens'), row.curtain ? '' : row.rule);
    get('opens').hidden = !!row.curtain;
    map.hidden=get('where').hidden=firstVisit;
    get('useJob').hidden = firstVisit || !home || !row.open;
    set(get('useJob'), row.done ? W.chooseJob(row.name) : W.openJob(row.name));
    get('source').hidden = get('value').hidden = get('from').hidden = !link;
    if (!link) { clip = null; return; }
    const { job, take } = tapes.get(link.origin);
    set(get('value'), W.linkDetail(sourceKey(link),link.value,W.helpers[link.target-1]));
    set(get('from'), W.sourceLine(W.stageNames[link.origin - 1], link.id, link.from.tick, W.stageNames[link.target - 1]));
    if (clip?.link !== link) {
      mark('excerpt');
      clip = { frames: excerpt(job, take, link.from.tick), job, link };
      end('excerpt');
    }
    clip.start = clip.last = at;
    drawClip(panel.dataset.motion === 'reduced');
  }
  function drawClip(reduced) {
    const { frames, job, link, start } = clip;
    const i = reduced ? Math.max(0, Math.min(119, link.from.tick - frames[0].tick)) : (at - start) % 120;
    const { pose, tick } = frames[i];
    const canvas = get('source');
    paint(canvas, job, pose, 360, 200);
    const c = canvas.getContext('2d');
    c.save();
    c.scale(2/3, 2/3);
    const marker = 15 + (510 * (link.from.tick - frames[0].tick)) / 120;
    cast.line(c, 15, 280, 525, 280, '#733529', 3);
    cast.line(c, 15, 280, 15 + 510 * i / 120, 280, '#126552', 7);
    cast.star(c, marker, 280, Math.abs(tick - link.from.tick) < 8 ? 19 : 12, '#8d2818');
    c.restore();
    canvas.dataset.tick = String(tick);
  }
  function record(v, takeFor) {
    let dirty = !initialized;
    for (const { job: n, take: assignment, student } of v.jobs) {
      const job = roster.get(n), take = job && assignment && takeFor(n);
      if (!take) {
        if (tapes.delete(n)) dirty = true;
        continue;
      }
      const count=student?.flourishes?.length??0;
      if (tapes.get(n)?.count===count && tapes.get(n)?.take === take && tapes.get(n).id === assignment.id) continue;
      const connections = edges(job, take, assignment.id,student?.flourishes);
      tapes.set(n, { count, job, take, id: assignment.id, connections, sim: reel(job, take) });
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
    if (!current || panel.hidden && !home) return;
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
    const active = run.job;
    const old = rows.find(r => r.current)?.job;
    rows = ladder(v, active, installed, run);
    const refresh=dirty || known!==run.played || extent!==rows.length || grants!==run.unlocked.length;
    if (refresh) {
      grants=run.unlocked.length;
      links = Array.from(tapes.values()).flatMap(t => t.connections).filter(l => l.target <= run.played && run.unlocked.includes(linkId(l)));
      if (link && !links.includes(link)) link=undefined;
      lines = [];
      if (known !== run.played || extent !== rows.length) {
        known = run.played;
        extent = rows.length;
        rail.style.setProperty('--stages',String(extent));
        wires.width = 150 * extent;
        rail.replaceChildren(...cards.slice(0,extent).map(c => c.button),wires);
      }
    }
    const connected = links.length>0;
    get('threadButton').hidden = !connected || !!state.bare;
    const visible = !state.bare && connected && ((!state.small && (state.home || score || title)) || !inspection.hidden);
    get('goal').hidden = !!state.small || get('counter').dataset.learning==='yes';
    if (state.small) get('saved').hidden=true;
    const opening = panel.hidden && visible;
    panel.hidden = !visible;
    firstVisit=!inspection.hidden && !run.unlocked.includes('production');
    get('progress').hidden = firstVisit;
    panel.dataset.motion = get('progress').dataset.motion = motion;
    get('threadButton').disabled = !!run.firstDrop && !title;
    const reset = ticket || (visible && !v.kitchen && run.unlocked.includes(({encore:'forecast',tour:'tourChoice',school:'class',open:'open'})[next.reset]) ? next.reset : '');
    get('resetInfo').hidden = !reset;
    if (reset) {
      const [keep, lose] = W.resetInfo[reset];
      set(get('keep'), keep);
      set(get('lose'), lose);
    }
    const amounts = [compact(v.echoes), W.rateLabel(v.perSecond),
      run.unlocked.includes('stars') ? v.stars : null,W.helpers[run.job-1]];
    const meter = get('meter');
    meter.hidden = !v.completed || (!run.unlocked.includes('counter') && !title);
    const flow = run.unlocked.includes('flow');
    const amountLabel = v.kitchen && v.perSecond && !flow ? W.smallEcho(Math.floor(v.echoes))+' · '+W.passive(amounts[1]) : flow ? W.meter(...amounts) : W.smallEcho(Math.floor(v.echoes));
    if (meter.dataset.value !== amountLabel || meter.dataset.width !== String(meter.clientWidth)) {
      meter.dataset.width = String(meter.clientWidth);
      meter.dataset.value = amountLabel;
      set(meter, amountLabel);
      meter.setAttribute('aria-label', amountLabel);
      if (v.perSecond && (meter.scrollWidth > meter.clientWidth || flow && meter.clientWidth<210)) set(meter, W.shortRate(...amounts));
    }
    set(get('goal'), next.line);
    fill(get('goal'), next.fraction);
    set(get('threadButton'), W.thread);
    get('threadButton').setAttribute('aria-expanded', String(!inspection.hidden));
    // The play screen needs only the header. Rebuild the rail on entry.
    if (!visible && !refresh && !state.newScreen && old === active) return;
    for (const [i, row] of rows.entries()) {
      const { button, ring, canvas, name, count } = cards[i], j = v.jobs[i];
      button.dataset.stage = row.id;
      set(name,row.curtain ? row.rule : row.name);
      set(count,row.scale);
      button.dataset.done = row.done ? 'yes' : '';
      button.dataset.ready = row.open ? 'yes' : '';
      button.setAttribute('aria-current', row.current ? 'step' : 'false');
      if (j.take) row.rule = W.taught(W.helpers[i], !i && run.tellings?.[j.take.id] || j.take.id,
        i ? Math.round(j.take.quality * 100) : moonScore(j.take.parts));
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
    if (links.length) cast.line(c, 75, 1, 150 * known - 75, 1, '#aa6947', 3);
    for (const [i, edge] of links.entries()) {
      const x = 150 * edge.origin - 75, y = 150 * edge.target - 75;
      const active = edge === link;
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
    if (panel.hidden || document.hidden) return;
    if (clip && !reduced && at - clip.last >= 6) {
      drawClip(false);
      clip.last = at;
    }
    if (!force && at % 6) return;
    mark('thumbs');
    drawWires(reduced);
    for (const [n, tape] of tapes) {
      const card = cards[n - 1];
      if ((observer && !visible.has(card.button)) || card.canvas.hidden ||
          at - tape.painted < 6 || (reduced && tape.painted !== undefined)) continue;
      tape.painted = at;
      const { job, take } = tape;
      if (!reduced && !force) for (let i = 0; i < 6; i++) {
        if (tape.sim.done() || (n === 1 && tape.sim.view().phase === 'echo')) {
          if (tape.sim.rewind) tape.sim.rewind(true);
          else tape.sim = reel(job, take);
        }
        tape.sim.step();
      }
      paint(card.canvas, job, tape.sim.view(), 120, 88);
    }
    end('thumbs');
  }
  return {
    explore, update, pulse, draw, center, connected:()=>links.length>0,
    advance() { at++; draw(); },
    close() { clip = null; lines = []; inspection.hidden = true; choose(rows.find(row => row.current)?.job ?? selected); },
    read(n) { return links.find(l=>l.origin===n); },
    incoming(n) { return links.filter(l => l.target === n); },
  };
}
