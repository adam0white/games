// Deterministic operators. No browser, save edits, complimentary seats or direct transition calls.
import { pathToFileURL } from 'node:url';
import * as g from './sim.js';
export function stroke(set, style = 'round', duration = 3300) {
  // Different operators draw different curves, not just different playback clocks.
  const power = { round: 1, swift: 0.59, loft: 2.05, low: 1 }[style];
  const height = { round: 0.33, swift: 0.29, loft: 0.44, low: 0.2 }[style];
  return Array.from({ length: 101 }, (_, i) => {
    const t = i / 100,
      u = t ** power,
      arch = Math.sin(Math.PI * u);
    return {
      x: set.perch.x + (set.glove.x - set.perch.x) * u,
      y:
        set.perch.y +
        (set.glove.y - set.perch.y) * u -
        height * arch +
        (style === 'low' ? 0 : 0.022 * arch * Math.sin(u * Math.PI * (style === 'swift' ? 7 : 4))),
      t: t * duration
    };
  });
}
const startState = (seed = 173) => {
  const s = g.create(seed);
  g.act(s, { type: 'start' });
  return s;
};
export function rigSet(s) {
  for (const name of ['roof', 'glove']) {
    g.act(s, { type: 'tool', name });
    g.act(s, { type: 'rig', p: g.scenery(2, s.seed)[name] });
  }
}
export function learned(style, seed = 173) {
  const s = startState(seed),
    a = (type, data) => g.act(s, { type, ...data });
  for (const level of [0, 1]) {
    a('take', { points: stroke(g.scenery(level), style) });
    a(level ? 'teach' : 'rooftop');
  }
  for (let i = 0; i < 3; i++) a('pin', { p: s.take[g.sourcePin(s, i)] });
  rigSet(s);
  a('audition');
  g.advance(s, g.SHOT);
  if (!s.passed) {
    a('lift', { y: g.flight(s)[s.pins[1]].y - 0.16 });
    a('audition');
    g.advance(s, g.SHOT);
  }
  a('handoff');
  if (!s.hired) throw Error('fixture failed its audition');
  a('skip');
  return s;
}
export function setRemainingCues(s) {
  g.act(s, { type: 'skip' });
  for (const beat of [0, 1, 2]) {
    if (s.marks[beat]) continue;
    g.act(s, { type: 'beat', n: beat });
    while ((beat === 2 && !g.venue(s).lit) || (beat === 1 && !g.venue(s).passLit)) g.advance(s, 40);
    const v = g.venue(s);
    g.act(s, { type: beat === 2 ? 'catch' : 'paw', beat, p: [v.rack, v.ghost, v.glove][beat] });
  }
}
export function alignBill(s) {
  setRemainingCues(s);
  g.act(s, { type: 'rehearse' });
  g.advance(s, g.SHOT);
  g.act(s, { type: 'book' });
  g.act(s, { type: 'skip' });
}
export function checkpoint(style, seed = 173) {
  const s = learned(style, seed);
  alignBill(s);
  setRemainingCues(s);
  g.act(s, { type: 'checkpoint' });
  if (s.phase !== 'finale') throw Error('missing checkpoint');
  return s;
}
export function dress(s, mask) {
  const place = (beat, type, p) => {
    g.act(s, { type: 'beat', n: beat });
    g.act(s, { type, beat, p });
  };
  place(0, 'depth', g.depthPoint(0.85));
  place(0, 'nose', g.biteMark(s));
  place(1, mask, g.rodPoint(s));
  place(1, 'foot', g.footSocket);
  place(2, 'cradle', g.meeting(s).p);
  place(3, 'dock', g.quay);
  place(4, 'cloud', g.cloudRest);
  place(4, 'hook', g.returnPose(s, 1));
}
export function setCue(s, beat, n) {
  g.act(s, { type: 'beat', n: beat });
  g.act(s, { type: beat === 2 ? 'pickup' : 'ferry', beat, p: g.cuePoint(n) });
}
// Search real grip placements and admit only a projected cut that reaches the bow.
export function plan(s, mask) {
  const base = structuredClone(s);
  dress(base, mask);
  let best = null;
  for (const shutter of mask === 'wing' ? [base.shutter, g.meeting(base).p.y] : [base.shutter])
    for (let pickup = 0; pickup <= 10; pickup++)
      for (const ferry of mask === 'sail' ? Array.from({ length: 11 }, (_, i) => i) : [base.ferry]) {
        const cost =
          Number(shutter !== base.shutter) + Number(pickup !== base.pickup) + Number(ferry !== base.ferry);
        if (best && best.cost <= cost) continue;
        const q = structuredClone(base);
        setCue(q, 2, pickup);
        g.act(q, { type: 'shutter', p: g.shutterPoint(shutter) });
        setCue(q, 3, ferry);
        g.act(q, { type: 'premiere' });
        g.advance(q, g.SHOT);
        g.act(q, { type: 'bow' });
        if (q.phase === 'end') best = { cost, pickup, ferry, shutter };
      }
  return best;
}
export function operator({ accuracy = 0.95, fast = false, style = 'swift', seed = 173 } = {}) {
  const s = g.create(seed),
    factor = fast ? 0.23 : 1;
  let time = 0,
    inputs = 0,
    attempts = 0,
    hits = 0,
    longest = 0,
    gap = 0,
    filmTime = 0,
    checkpointAt = 0,
    handoffAt = 0;
  const wait = (ms) => {
    for (let d = 0; d < ms; d += 100) {
      const dt = Math.min(100, ms - d);
      const cue = s.phase === 'duet' && !s.film && !s.marks[s.beat] && g.venue(s);
      const locked =
        s.film?.kind === 'solo' || (cue && ((s.beat === 2 && !cue.lit) || (s.beat === 1 && !cue.passLit)));
      if (s.phase !== 'foyer' && s.phase !== 'end') {
        gap = locked ? gap + dt : 0;
        longest = Math.max(gap, longest);
      }
      if (s.film) filmTime += dt;
      g.advance(s, dt);
      time += dt;
    }
  };
  const think = (ms) => wait(Math.round(ms * factor));
  const press = (type, more = {}) => {
    think(800);
    inputs++;
    g.act(s, { type, ...more });
  };
  const observe = () => {
    if (s.film) wait(Math.ceil((g.SHOT - s.film.ms) / (['duet', 'cut'].includes(s.film.kind) ? 2 : 1)));
  };
  const tried = new Set();
  let firstHits = 0;
  const accurate = (key) => {
    const first = !tried.has(key),
      n = first ? tried.size : attempts - tried.size;
    const miss = Math.floor((n + 1) * (1 - accuracy) + 0.49) > Math.floor(n * (1 - accuracy) + 0.49);
    if (first) {
      tried.add(key);
      if (!miss) firstHits++;
    }
    attempts++;
    if (!miss) hits++;
    return !miss;
  };
  press('start');
  for (const level of [0, 1]) {
    const demonstrate = (shape) => {
      let ok = false;
      while (!ok) {
        const p = stroke(g.scenery(level), shape);
        ok = accurate('take' + level + shape);
        if (!ok) p.at(-1).x -= 0.32;
        think(3300);
        press('take', { points: p });
        if (ok) observe();
      }
    };
    demonstrate(level ? 'round' : style);
    // The careful and sloppy rehearsals compare two actual rooftop takes before teaching.
    if (level && !fast) {
      demonstrate(style);
      // Compare both recorded arrivals at the same roof and catch beats before picking the teacher's take.
      for (let compare = 0; compare < 2; compare++) {
        press('switchTake');
        observe();
        for (const n of [1, 2, 3, 4]) {
          press('beat', { n });
          think(1100);
        }
      }
    }
    press(level ? 'teach' : 'rooftop');
  }
  while (s.phase === 'pins') {
    const p = s.take[g.sourcePin(s, s.pins.length)];
    think(1200);
    press('pin', { p: accurate('pin' + s.pins.length) ? p : g.point(0.95, 0.95) });
  }
  for (const name of ['roof', 'glove']) {
    if (!fast) {
      press('study');
      observe();
    } // Compare the same take as each physical piece of the set moves.
    do {
      think(2400);
      press('rig', { p: accurate('rig' + name) ? g.scenery(2, s.seed)[name] : g.point(0.9, 0.9) });
    } while (s.tool === name);
  }
  press('audition');
  observe();
  if (!s.passed) {
    press('lift', { y: g.flight(s)[s.pins[1]].y - 0.16 });
    press('audition');
    observe();
  }
  press('handoff');
  handoffAt = time;
  press('skip');
  const touches = [];
  const directBill = (producer) => {
    for (const beat of [0, 1, 2]) {
      let tries = 0;
      while (!s.marks[beat]) {
        if (++tries > 20) throw Error('duet grip unreachable: ' + beat);
        think(producer ? 4800 : beat === 2 ? 800 : 1800);
        const hit = accurate((producer ? 'sheet' : 'duet') + beat);
        if (beat === 2 || beat === 1) {
          while (g.venue(s)[beat === 2 ? 'lit' : 'passLit'] !== hit) wait(50);
        }
        const v = g.venue(s);
        const p = beat === 2 ? v.glove : hit ? [v.rack, v.ghost][beat] : g.point(0.02, 0.02);
        inputs++;
        g.act(s, { type: beat === 2 ? 'catch' : 'paw', beat, p });
        if (producer && s.marks[beat]) touches.push({ type: beat === 1 ? 'pass' : 'catch', ms: time });
      }
    }
  };
  directBill(false);
  press('rehearse');
  observe();
  press('book');
  const producerAt = time;
  if (!fast) wait(g.PROMOTION);
  else press('skip');
  directBill(true);
  press('checkpoint');
  checkpointAt = time;
  if (s.phase !== 'finale') throw Error('operator failed to reach checkpoint');
  // The operator follows the desk's visible fault and moves its corresponding grip.
  // One release counts only when a reachable grip changes state and clears that fault.
  const mask = style === 'swift' ? 'sail' : 'wing';
  for (let n = 0; n < 5; n++) {
    press('beat', { n });
    let tries = 0;
    while (g.firstFault(s) === n) {
      if (++tries > 30) throw Error('no repair on beat ' + n);
      const issue = g.fault(s, n);
      const m = g.meeting(s);
      const choices = {
        moonBig: ['depth', g.depthPoint(0.85)],
        noseMiss: ['nose', g.biteMark(s)],
        rodShows: [mask, g.rodPoint(s)],
        footMiss: ['foot', g.footSocket],
        cradleMiss: ['cradle', m.p],
        shutterMiss: ['shutter', g.shutterPoint(m.p.y)],
        birdEarly: ['pickup', g.cuePoint(Math.round(m.time * 10))],
        birdLate: ['pickup', g.cuePoint(Math.round(m.time * 10))],
        dockMiss: ['dock', g.quay],
        sailLate: ['ferry', g.cuePoint(8)],
        sailEarly: ['ferry', g.cuePoint(8)],
        skyMiss: ['hook', g.returnPose(s, 1)],
        skyNear: ['hook', g.returnPose(s, 1)],
        cloudMiss: ['cloud', g.cloudRest]
      };
      const [type, to] = choices[issue];
      const grip = g.finaleGrips(s).find(([id]) => type === id);
      if (!grip) throw Error('no stage grip for ' + issue);
      think(4800);
      const hit = accurate('finale' + type);
      const events = g.act(s, { type, beat: n, p: hit ? to : g.point(0.04, 0.97) });
      inputs++;
      if (
        hit &&
        events.some(([name, data]) => name === 'decision' && data.kind === type) &&
        g.fault(s, n) !== issue
      )
        touches.push({ type, ms: time });
    }
  }
  press('premiere');
  observe();
  press('bow');
  return {
    s,
    seconds: time / 1000,
    inputs,
    hits,
    attempts,
    accuracy: hits / attempts,
    firstHits,
    firstAttempts: tried.size,
    gap: longest / 1000,
    playback: filmTime / 1000,
    checkpointAt: checkpointAt / 1000,
    touches,
    producerAt: producerAt / 1000,
    handoffAt: handoffAt / 1000
  };
}
// Aim during the closing ring, then release about half a second into the glow.
// Keep each player's timing and position bias on retries.
function noisyCue(s, beat, direction, dt, dx, dy) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    let aim;
    for (let waited = 0; ; waited += 25) {
      if (waited > 20000) throw Error('no warned crossing for cue ' + beat);
      const v = g.venue(s), lit = beat === 1 ? v.passLit : v.lit;
      if (lit && aim && direction === v.direction) break;
      aim = !lit && v.untilOpen <= g.WARNING_MS ? (beat === 1 ? v.ghost : v.glove) : null;
      g.advance(s, 25);
    }
    g.advance(s, 550 + dt);
    g.act(s, { type: beat === 1 ? 'paw' : 'catch', beat, p: g.point(aim.x + dx, aim.y + dy) });
    if (s.marks[beat]) return attempt;
  }
  return 0;
}
export function cueAccuracy() {
  let hits = 0, trials = 0, first = 0, worst = 1;
  for (const style of ['swift', 'loft', 'round', 'low']) {
    const ready = learned(style);
    for (const passDirection of [1, -1])
      for (const catchDirection of [1, -1]) {
        let group = 0, count = 0;
        for (const dt of [-400, -200, 0, 200, 400])
          for (const dx of [-0.12, 0, 0.12])
            for (const dy of [-0.12, 0, 0.12]) {
              const s = structuredClone(ready);
              g.act(s, { type: 'paw', beat: 0, p: g.venue(s).rack });
              const pass = noisyCue(s, 1, passDirection, dt, dx, dy);
              const caught = pass && noisyCue(s, 2, catchDirection, -dt, dy, -dx);
              if (pass === 1 && caught === 1) first++;
              if (caught) group++;
              count++;
            }
        hits += group;
        trials += count;
        worst = Math.min(worst, group / count);
      }
  }
  return { hits, trials, first, worst };
}
export function measure() {
  const rows = [],
    add = (test, pass, evidence) => rows.push({ test, result: pass ? 'PASS' : 'FAIL', evidence });
  const jitter = cueAccuracy();
  add(
    'Pass and Catch jitter',
    jitter.worst >= 0.9,
    jitter.hits + '/' + jitter.trials + ' within two tries per cue, ' + jitter.first +
      ' on first tries; ±400 ms, ±0.12 per axis; worst group ' + (100 * jitter.worst).toFixed(0) + '%'
  );
  const idle = startState();
  g.advance(idle, 86400000);
  add('do nothing', !idle.take && !idle.hired && !g.seats(idle), idle.phase + ' / 0 seats');
  const obvious = g.create();
  for (let i = 0; i < 900; i++) {
    const type = g.controls(obvious)[0];
    if (type) g.act(obvious, { type });
    else
      g.act(obvious, {
        type: 'take',
        points: [
          { ...g.scenery(0).perch, t: 0 },
          { ...g.scenery(0).perch, t: 110 }
        ]
      });
    g.advance(obvious, 1000);
  }
  add('primary each second', obvious.phase === 'flight' && !obvious.take, '900 presses / ' + obvious.phase);
  const rush = checkpoint('swift');
  for (let i = 0; i < 180; i++) {
    g.act(rush, { type: g.controls(rush)[0] });
    g.advance(rush, 1000);
  }
  add('primary at finale', rush.phase !== 'end', '180 presses / ' + rush.phase);
  for (const [name, opts] of [
    ['careful', {}],
    ['sloppy', { accuracy: 0.6 }],
    ['fast', { fast: true }]
  ]) {
    const r = operator(opts);
    add(
      name,
      r.s.phase === 'end' &&
        (name !== 'careful' || r.seconds <= 540) &&
        (name === 'fast' ||
          [r.accuracy, r.firstHits / r.firstAttempts].every(
            (v) => Math.abs(v - (opts.accuracy ?? 0.95)) < 0.035
          )),
      r.seconds.toFixed(1) +
        ' s; ' +
        r.hits +
        '/' +
        r.attempts +
        ' accurate (' +
        r.firstHits +
        '/' +
        r.firstAttempts +
        ' first); ' +
        r.inputs +
        ' inputs; ' +
        r.s.sold +
        ' signed; checkpoint ' +
        r.checkpointAt +
        ' s'
    );
    if (name === 'careful') {
      const inMinute = r.touches.filter(
        (t) => t.ms >= r.checkpointAt * 1000 && t.ms <= r.checkpointAt * 1000 + 60000
      );
      add(
        'finale first 60 s',
        inMinute.length >= 8 && new Set(inMinute.map((t) => t.type)).size >= 8,
        inMinute.length + ' repairs: ' + inMinute.map((t) => t.type).join(', ')
      );
      const lateMs = Math.round((r.seconds - r.producerAt) * 1000);
      const relative = r.touches.map((t) => Math.round(t.ms - 1000 * r.producerAt));
      const windows = [0, lateMs - 60000, ...relative].filter(
        (start) => start >= 0 && start + 60000 <= lateMs
      );
      const fewest = Math.min(
        ...windows.map((start) => relative.filter((ms) => ms > start && ms <= start + 60000).length)
      );
      const rate = (relative.length * 60000) / lateMs;
      add(
        'Producer through Bow',
        lateMs >= 60000 && fewest >= 8 && rate >= 8,
        relative.length +
          ' stage touches / ' +
          (lateMs / 1000).toFixed(1) +
          ' s = ' +
          rate.toFixed(1) +
          '/min; fewest in any 60 s: ' +
          fewest
      );
      add(
        'decision gap',
        r.gap <= 6,
        r.gap + ' s; handoff ' + r.handoffAt + ' s; ' + r.playback.toFixed(1) + ' s projection'
      );
    }
  }
  const gate = learned('swift');
  let closed = 0,
    longest = 0;
  for (let ms = 0; ms < 2 * g.SHOT; ms++) {
    closed = g.venue(gate, ms).lit ? 0 : closed + 1;
    longest = Math.max(longest, closed);
  }
  const forced = Math.max(longest, g.SHOT);
  add(
    'longest mandatory gate',
    forced <= 6000,
    forced / 1000 + ' s solo; ' + longest / 1000 + ' s to next catch; duet/cut skippable'
  );
  const costs = [];
  for (const style of ['swift', 'loft']) {
    const s = checkpoint(style),
      p = g.sample(g.finalFlight(s), 0.5);
    const w = plan(s, 'wing'),
      v = plan(s, 'sail');
    costs.push([w.cost, v.cost]);
    add(
      'taught ' + style,
      !!w && !!v,
      'midflight (' +
        p.x.toFixed(3) +
        ', ' +
        p.y.toFixed(3) +
        '); wing ' +
        w.cost +
        ' vs sail ' +
        v.cost +
        ' edits'
    );
  }
  add('both masks win', costs[0][0] < costs[0][1] && costs[1][0] > costs[1][1], JSON.stringify(costs));
  const s = checkpoint('swift');
  dress(s, 'wing');
  for (const bad of [0, 10]) {
    setCue(s, 2, bad);
    const reason = g.fault(s, 2);
    setCue(s, 2, 5);
    add(
      'release ' + (bad ? 'earlier' : 'later'),
      reason !== 'moonAloft' && g.fault(s, 2) === 'moonAloft',
      reason + ' → moonAloft'
    );
  }
  dress(s, 'sail');
  for (const bad of [3, 10]) {
    setCue(s, 3, bad);
    const reason = g.fault(s, 3);
    setCue(s, 3, 8);
    add(
      'ferry ' + (bad === 3 ? 'later' : 'earlier'),
      reason !== 'ferrySails' && g.fault(s, 3) === 'ferrySails',
      reason + ' → ferrySails'
    );
  }
  console.table(rows);
  if (rows.some((r) => r.result === 'FAIL')) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) measure();
