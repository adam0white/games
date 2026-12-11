// Coordinates are in the lit cloth, y down. The claw tip is the point the operator records.
export const VERSION = '0.3.2';
export const HOUSE = 54;
export const SHOT = 5400;
export const PROMOTION = 2800;
export const STOPS = [0, 0.25, 0.5, 0.75, 1];
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, u) => a + (b - a) * u;
export const point = (x, y) => ({ x, y });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const valid = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);
const N = 121;
export function random(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
export function scenery(level, seed = 11) {
  const r = random(seed ^ 0x33df28a1);
  if (level === 0) return { perch: point(0.14, 0.56), roof: point(0.46, 0.68), glove: point(0.79, 0.71) };
  if (level === 1) return { perch: point(0.14, 0.62), roof: point(0.49, 0.48), glove: point(0.85, 0.64) };
  return {
    perch: point(0.13, 0.63),
    roof: point(0.43 + r() * 0.055, 0.34 + r() * 0.045),
    glove: point(0.76 + r() * 0.095, 0.54 + r() * 0.09)
  };
}
export function create(seed = 173) {
  return {
    version: VERSION,
    seed: seed >>> 0,
    phase: 'foyer',
    level: 0,
    take: null,
    takeMs: 0,
    previous: null,
    takeNumber: 0,
    companyMs: 0,
    pins: [],
    lift: 0,
    room: null,
    rigged: 0,
    tool: 'roof',
    passed: false,
    hired: false,
    sold: 0,
    houseCredit: 0,
    bill: 0,
    book: null,
    beat: 0,
    marks: [],
    signed: false,
    film: null,
    result: '',
    depth: 0.16,
    mask: '',
    cover: point(0.83, 0.72),
    hook: point(0.78, 0.21),
    nose: point(0.38, 0.67),
    foot: point(0.27, 0.84),
    cradle: point(0.78, 0.52),
    dock: point(0.31, 0.82),
    cloud: point(0.38, 0.23),
    shutter: 0.26,
    pickup: 5,
    ferry: 9
  };
}
export function record(raw) {
  if (
    !Array.isArray(raw) ||
    raw.length < 3 ||
    raw.length > 8192 ||
    raw.some((p, i) => !valid(p) || !Number.isFinite(p.t) || (i && p.t < raw[i - 1].t))
  )
    return null;
  const span = raw.at(-1).t - raw[0].t;
  if (span < 100) return null;
  let j = 1;
  return Array.from({ length: N }, (_, i) => {
    const t = raw[0].t + (span * i) / (N - 1);
    while (j < raw.length - 1 && raw[j].t < t) j++;
    const a = raw[j - 1],
      b = raw[j],
      f = clamp((t - a.t) / (b.t - a.t || 1));
    return point(clamp(mix(a.x, b.x, f)), clamp(mix(a.y, b.y, f)));
  });
}
export function sample(path, t) {
  const n = clamp(t) * (path.length - 1),
    i = Math.floor(n);
  const a = path[i],
    b = path[Math.min(i + 1, path.length - 1)];
  return point(mix(a.x, b.x, n - i), mix(a.y, b.y, n - i));
}
export function roofHit(path, set) {
  const lo = set.roof.x - 0.055,
    hi = set.roof.x + 0.055,
    top = set.roof.y - 0.012;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      dx = b.x - a.x;
    if (Math.max(a.x, b.x) < lo || Math.min(a.x, b.x) > hi) continue;
    const entry = dx ? clamp(((dx > 0 ? lo : hi) - a.x) / dx) : 0;
    const exit = dx ? clamp(((dx > 0 ? hi : lo) - a.x) / dx) : 1;
    const first = mix(a.y, b.y, entry),
      last = mix(a.y, b.y, exit);
    if (Math.max(first, last) <= top) continue;
    const impact = first > top ? entry : (top - a.y) / (b.y - a.y);
    return (i - 1 + impact) / (path.length - 1);
  }
  return null;
}
export const clears = (path, set) => roofHit(path, set) === null;
export function sourcePin(s, slot) {
  if (slot === 0) return 0;
  if (slot === 2) return N - 1;
  const roof = scenery(1).roof;
  let best = 1;
  for (let i = 2; i < N - 1; i++)
    if (Math.abs(s.take[i].x - roof.x) < Math.abs(s.take[best].x - roof.x)) best = i;
  return best;
}
export function refit(take, pins, set, lift = 0) {
  const mid = pins[1],
    a = take[0],
    b = take[mid],
    c = take.at(-1);
  const old = scenery(1);
  const top = point(set.roof.x + b.x - old.roof.x, b.y + 0.45 * (set.roof.y - old.roof.y) + lift);
  return take.map((p, i) => {
    const first = i <= mid;
    const [start, end, newStart, newEnd] = first ? [a, b, set.perch, top] : [b, c, top, set.glove];
    const f = first ? i / mid : (i - mid) / (N - 1 - mid);
    // Blend only the displacement of the pinned marks. All timed deviations between them survive.
    return point(
      clamp(p.x + mix(newStart.x - start.x, newEnd.x - end.x, f), 0.025, 0.975),
      clamp(p.y + mix(newStart.y - start.y, newEnd.y - end.y, f), 0.025, 0.975)
    );
  });
}
export const auditionSet = (s) => s.room ?? scenery(2, s.seed);
export const flight = (s) => refit(s.take, s.pins, auditionSet(s), s.lift);
// Keep the demonstrated pace. Compress very long holds into the theatre's five-beat score.
export const entranceMs = (s) => Math.round(clamp(1250 + 0.76 * s.takeMs, 1420, 5400));
export const scoreSpan = (s) => clamp(0.74 * ((s.takeMs + 900) / 4200) ** 0.3, 0.49, 0.74);
export const seats = (s) => Math.floor(s.houseCredit / 12000);
export const soloPeriod = (s) => entranceMs(s) + 500;
export const cuesLeft = (s) => s.marks.filter((p) => !p).length;
export function cueUnlocked(s, beat) {
  return s.marks.slice(0, beat).every(Boolean);
}
export const canOpen = (s) => s.phase === 'duet' && s.sold > 0 && cuesLeft(s) === 0;
const billNames = ['key', 'rose', 'bell', 'ring', 'feather', 'letter'];
export const billName = (s) => billNames[s.bill % billNames.length];
export function billSet(s) {
  if (s.bill === 0) return auditionSet(s);
  return scenery(2, (s.seed + Math.imul(s.bill, 938447)) >>> 0);
}
export function billFlight(s) {
  return refit(s.take, s.pins, billSet(s), s.lift);
}
export const defaultPaw = point(0.38, 0.77);
// Rehearsal help lasts for this attempt. It never adds a field to the saved show.
const practice = new WeakMap();
const scoreAt = (clock, ms) => (clock ? clock.score + (ms - clock.wall) * clock.speed : ms);
function passAttempt(s, hit) {
  const clock = practice.get(s);
  const misses = hit ? 0 : (clock?.misses ?? 0) + 1;
  practice.set(s, {
    misses,
    score: scoreAt(clock, s.companyMs),
    wall: s.companyMs,
    speed: misses >= 3 ? 2 / 3 : 1
  });
}
const PASS_AT = 0.51;
const CATCH_AT = 0.72;
// Even the two Catch crossings nearest the turnaround have a full warning between them.
const LEG_MS = 4200;
const HALF_WINDOW_MS = 550;
export const WARNING_MS = 1200;
export const DROP_RADIUS = 0.18;
function waitingCue(s) {
  return s.phase === 'duet' && !s.film && !s.marks[s.beat] ? s.beat : 0;
}
// Give a newly selected cue its whole warning, including after the caller's handoff.
function startWarning(s) {
  const cue = waitingCue(s);
  if (!cue) return;
  const clock = practice.get(s), speed = clock?.speed ?? 1;
  const outward = scoreAt(clock, s.companyMs) % (2 * LEG_MS) < LEG_MS;
  const at = cue === 1 ? PASS_AT : CATCH_AT;
  const crossing = LEG_MS * (outward ? at : 2 - at);
  practice.set(s, { ...clock, speed, wall: s.companyMs, score: crossing - HALF_WINDOW_MS - WARNING_MS * speed });
}
export function venue(s, ms = s.companyMs) {
  const clock = practice.get(s);
  const cycle = 2 * LEG_MS;
  const elapsed = scoreAt(clock, ms) % cycle;
  const phase = elapsed / cycle;
  const direction = phase < 0.5 ? 1 : -1;
  const at = direction === 1 ? phase * 2 : (1 - phase) * 2;
  const swing = Math.sin(phase * Math.PI * 2 + s.bill);
  const rack = point(0.72 + 0.12 * swing, 0.65 + 0.035 * Math.cos(phase * Math.PI * 2));
  const route = billFlight(s);
  const target = sample(route, at);
  const gate = sample(route, CATCH_AT);
  const cue = s.beat === 2 ? CATCH_AT : PASS_AT;
  const crossing = (where) => direction === 1 ? where * LEG_MS : cycle - where * LEG_MS;
  const offset = elapsed - crossing(cue);
  const opening = cue * LEG_MS - HALF_WINDOW_MS;
  const returnOpening = cycle - cue * LEG_MS - HALF_WINDOW_MS;
  const untilOpen = Math.min((opening - elapsed + cycle) % cycle, (returnOpening - elapsed + cycle) % cycle);
  return {
    rack,
    at,
    target,
    grip: defaultPaw,
    gate,
    glove: gate,
    route,
    direction,
    offset,
    ghost: sample(route, PASS_AT),
    untilOpen: untilOpen / (clock?.speed ?? 1),
    windowStart: cue - HALF_WINDOW_MS / LEG_MS,
    windowEnd: cue + HALF_WINDOW_MS / LEG_MS,
    passLit: Math.abs(elapsed - crossing(PASS_AT)) <= HALF_WINDOW_MS,
    lit: Math.abs(elapsed - crossing(CATCH_AT)) <= HALF_WINDOW_MS
  };
}
export function duet(s) {
  return ['rackMiss', 'birdMiss', 'catchMiss'].find((_, i) => !s.marks[i]) ?? 'duetGood';
}
export function finalFlight(s) {
  return refit(
    s.take,
    s.pins,
    { perch: point(0.13, 0.62), roof: point(0.43, 0.29), glove: point(0.89, 0.38) },
    s.lift
  );
}
export function meeting(s, mask = s.mask) {
  const p = finalFlight(s),
    slit = mask === 'wing' ? 0.6 : 0.55;
  // Use the first physical crossing, including a fast stroke between sampled frames.
  const i = p.findIndex((v) => v.x >= slit);
  const a = p[i - 1],
    b = p[i],
    f = (slit - a.x) / (b.x - a.x);
  const t = (i - 1 + f) / (p.length - 1);
  return {
    t,
    time: 0.06 + scoreSpan(s) * t,
    p: point(slit, mix(a.y, b.y, f)),
    tolerance: mask === 'wing' ? 0.052 : 0.171
  };
}
export const DEPTH_MIN = 0.64;
export const rodPoint = (s) => point(0.51 + 0.055 * s.depth, 0.59);
export function returnPose(s, t) {
  const m = meeting(s),
    path = finalFlight(s),
    start = sample(path, 0.25),
    u = clamp(t);
  const p = sample(path, 0.25 * (1 - u));
  const endX = m.p.x + (path[0].x - start.x) * 1.12 - 0.16;
  const endY = 0.16 + (path[0].y - start.y) * 0.22;
  // Fold the return into the visible sky even when a long hold used most of the recorded take.
  return point(
    clamp(m.p.x + (p.x - start.x) * 1.12 - 0.16 * u + (clamp(endX, 0.12, 0.88) - endX) * u, 0.07, 0.93),
    clamp(
      m.p.y + (p.y - start.y) * 0.22 - (m.p.y - 0.16) * u + (clamp(endY, 0.12, 0.75) - endY) * u,
      0.035,
      0.92
    )
  );
}
// Every physical grip uses the same position in the drawing and the simulation.
export const depthPoint = (d) => point(0.13, 0.28 + d * 0.54);
export const footSocket = point(0.53, 0.88);
export const quay = point(0.82, 0.78);
export const cloudRest = point(0.91, 0.54);
export const biteMark = (s) => point(0.56 - 0.1 * s.depth, 0.39 - 0.09 * s.depth);
export const cloudCenter = (grip) => point(grip.x - 0.18, grip.y - 0.055);
export const cuePoint = (n, y = 0.88) => point(0.16 + n * 0.068, y);
export const shutterPoint = (height) => point(0.18, height);
export function finaleGrips(s) {
  const wing = s.mask === 'wing' ? s.cover : point(0.21, 0.4);
  const sail = s.mask === 'sail' ? s.cover : point(0.84, 0.46);
  switch (s.beat) {
    case 0:
      return [
        ['depth', depthPoint(s.depth)],
        ['nose', s.nose]
      ];
    case 1:
      return [
        ['wing', wing],
        ['sail', sail],
        ['foot', s.foot]
      ];
    case 2:
      return [
        ['cradle', s.cradle],
        ['pickup', cuePoint(s.pickup)],
        ...(s.mask === 'wing' ? [['shutter', shutterPoint(s.shutter)]] : [])
      ];
    case 3:
      return [
        ['dock', s.dock],
        ['sail', sail],
        ...(s.mask === 'sail' ? [['ferry', cuePoint(s.ferry, 0.16)]] : []),
        ...(s.mask === 'sail' && s.pickup >= 8 ? [['pickup', cuePoint(s.pickup, 0.38)]] : [])
      ];
    case 4:
      return [
        ['hook', s.hook],
        ['cloud', s.cloud]
      ];
  }
}
export function cut(s) {
  const m = meeting(s);
  const offset = s.pickup / 10 - m.time;
  const aligned = dist(s.cradle, m.p) <= 0.11;
  const aperture = s.mask !== 'wing' || Math.abs(s.shutter - m.p.y) <= 0.075;
  const large = s.depth >= DEPTH_MIN,
    nose = dist(s.nose, biteMark(s)) <= 0.095;
  const covered = !!s.mask && dist(s.cover, rodPoint(s)) <= 0.1;
  const anchored = dist(s.foot, footSocket) <= 0.1;
  const moored = dist(s.dock, quay) <= 0.11;
  const returned = s.ferry <= 8 && s.ferry > s.pickup && s.ferry / 10 >= m.time;
  const star = returnPose(s, 1);
  const distance = dist(s.hook, star);
  const clearSky = dist(cloudCenter(s.cloud), star) > 0.12;
  const parts = [
    [large, nose],
    [covered, anchored],
    [aligned, Math.abs(offset) <= m.tolerance],
    [moored],
    [distance <= 0.13, clearSky]
  ];
  if (s.mask === 'wing') parts[2].push(aperture);
  if (s.mask === 'sail') parts[3].push(returned);
  const [jaw, rod, bird, ferry, sky] = parts.map((group) => group.every(Boolean));
  return {
    jaw,
    rod,
    bird,
    ferry,
    sky,
    parts,
    offset,
    aligned,
    aperture,
    moored,
    distance,
    clearSky,
    pass: jaw && rod && bird && ferry && sky
  };
}
export function fault(s, beat) {
  const f = cut(s);
  if (beat === 0) return s.depth < DEPTH_MIN ? 'moonBig' : f.jaw ? 'moonFits' : 'noseMiss';
  if (beat === 1)
    return !s.mask || dist(s.cover, rodPoint(s)) > 0.1 ? 'rodShows' : f.rod ? 'rodGone' : 'footMiss';
  if (beat === 2) {
    if (!f.aligned) return 'cradleMiss';
    if (!f.aperture) return 'shutterMiss';
    return f.bird ? 'moonAloft' : f.offset < 0 ? 'birdLate' : 'birdEarly';
  }
  if (beat === 4) {
    if (f.distance > 0.13) return f.distance <= 0.22 ? 'skyNear' : 'skyMiss';
    return f.clearSky ? 'skyHung' : 'cloudMiss';
  }
  if (!f.moored) return 'dockMiss';
  if (s.mask === 'sail' && s.pickup >= 8) return 'releaseLate';
  return f.ferry
    ? 'ferrySails'
    : s.ferry <= s.pickup || s.ferry / 10 < meeting(s).time
      ? 'sailEarly'
      : 'sailLate';
}
export function firstFault(s) {
  const f = cut(s);
  return [f.jaw, f.rod, f.bird, f.ferry, f.sky].findIndex((x) => !x);
}
function resetBill(s) {
  practice.delete(s);
  s.marks = Array(3).fill(null);
  s.beat = 0;
  s.signed = false;
}
function setCallerOpening(s) {
  const { rack, at } = venue(s);
  s.marks[0] = { ...rack, at };
  s.beat = 1;
}
function project(s, kind) {
  s.film = { kind, ms: 0 };
  s.result = '';
}
export function controls(s) {
  if (s.film?.kind === 'promotion') return ['skip'];
  if (s.film?.kind === 'duet') return ['skip'];
  switch (s.phase) {
    case 'foyer':
      return ['start'];
    case 'flight':
      return s.take
        ? [s.level ? 'teach' : 'rooftop', 'replayTake', ...(s.previous ? ['switchTake'] : [])]
        : [];
    case 'pins':
      return ['redraw'];
    case 'audition':
      if (s.rigged !== 3) return ['study', 'redraw'];
      return s.passed ? ['handoff', 'audition', 'redraw'] : ['audition', 'redraw'];
    case 'duet':
      return [
        ...(canOpen(s) ? ['checkpoint'] : []),
        ...(s.signed ? ['book'] : duet(s) === 'duetGood' ? ['rehearse'] : []),
        ...(s.marks[s.beat] ? ['reopen'] : []),
        ...(!canOpen(s) ? ['checkpoint'] : [])
      ];
    case 'finale':
      return ['premiere'];
    case 'audience':
      return [...(s.film.ms < SHOT ? ['skip'] : []), firstFault(s) < 0 ? 'bow' : 'backstage'];
    case 'end':
      return ['encore', 'newShow'];
    default:
      return [];
  }
}
// Page and bots dispatch the same commands. The return value contains only categorical lab facts.
export function act(s, a) {
  const events = [];
  const late = (kind, extra = {}) => events.push(['decision', { kind, ...extra }]);
  const type = a.type;
  const previousCue = waitingCue(s);
  if (s.film?.kind === 'promotion') {
    if (type === 'skip') {
      s.film = null;
      startWarning(s);
    }
    return events;
  }
  if (s.film?.kind === 'duet' || (s.film?.kind === 'cut' && s.film.ms < SHOT)) {
    if (type === 'skip') finishFilm(s, SHOT);
    return events;
  }
  if (type === 'start' && s.phase === 'foyer') {
    s.phase = 'flight';
    events.push(['start', {}]);
  } else if (type === 'take' && s.phase === 'flight') {
    const p = record(a.points),
      set = scenery(s.level);
    s.film = null;
    if (!p || dist(p[0], set.perch) > 0.11 || dist(p.at(-1), set.glove) > 0.095) s.result = 'gloveMiss';
    else if (!clears(p, set)) s.result = 'roofMiss';
    else {
      const nextNumber = Math.max(s.takeNumber, s.previous?.n ?? 0) + 1;
      if (s.take) s.previous = { take: s.take, ms: s.takeMs, n: s.takeNumber };
      s.takeNumber = nextNumber;
      s.take = p;
      s.takeMs = a.points.at(-1).t - a.points[0].t;
      s.result = 'caught';
      s.beat = 0;
      project(s, 'take');
      s.result = 'caught';
    }
  } else if (type === 'switchTake' && s.phase === 'flight' && s.previous) {
    const prev = s.previous;
    s.previous = { take: s.take, ms: s.takeMs, n: s.takeNumber };
    s.take = prev.take;
    s.takeMs = prev.ms;
    s.takeNumber = prev.n;
    s.beat = 0;
    project(s, 'take');
  } else if (type === 'replayTake' && s.phase === 'flight' && s.take) project(s, 'take');
  else if (type === 'rooftop' && s.phase === 'flight' && s.level === 0 && s.take) {
    s.level = 1;
    s.take = null;
    s.previous = null;
    s.takeNumber = 0;
    s.beat = 0;
    s.film = null;
    s.result = '';
  } else if (type === 'teach' && s.level === 1 && s.phase === 'flight' && s.take) {
    s.phase = 'pins';
    s.beat = 0;
    s.pins = [];
    s.result = '';
    s.film = null;
    s.lift = 0;
  } else if (type === 'pin' && s.phase === 'pins' && valid(a.p)) {
    const n = s.pins.length,
      expected = sourcePin(s, n);
    if (dist(a.p, s.take[expected]) > 0.115) {
      s.result = 'pinMiss';
      return events;
    }
    let selected = expected;
    if (n === 1)
      for (let i = 1; i < N - 1; i++) {
        if (
          Math.abs(s.take[i].x - scenery(1).roof.x) <= 0.07 &&
          dist(a.p, s.take[i]) < dist(a.p, s.take[selected])
        )
          selected = i;
      }
    s.pins.push(selected);
    s.result = '';
    if (s.pins.length === 3) {
      s.phase = 'audition';
      s.room = { ...scenery(1), perch: scenery(2, s.seed).perch };
      s.rigged = 0;
      s.tool = 'roof';
      events.push(['teach', { marks: 3 }]);
    }
  } else if (type === 'redraw' && ['pins', 'audition'].includes(s.phase)) {
    s.phase = 'flight';
    s.pins = [];
    s.lift = 0;
    s.passed = false;
    s.result = '';
    s.film = null;
  } else if (type === 'tool' && s.phase === 'audition' && ['roof', 'glove', 'flight'].includes(a.name)) {
    s.tool = a.name;
    s.film = null;
    s.result = '';
  } else if (
    type === 'rig' &&
    s.phase === 'audition' &&
    (s.tool === 'roof' || s.tool === 'glove') &&
    valid(a.p)
  ) {
    const socket = scenery(2, s.seed)[s.tool];
    s.film = null;
    s.passed = false;
    if (dist(socket, a.p) > 0.12) {
      s.result = 'socketMiss';
      return events;
    }
    if (s.tool === 'roof') {
      s.room.roof = { ...socket };
      s.rigged |= 1;
    } else {
      s.room.glove = { ...socket };
      s.rigged |= 2;
    }
    s.tool = s.rigged === 3 ? 'flight' : s.rigged === 1 ? 'glove' : 'roof';
    s.result = 'setMoved';
  } else if (type === 'study' && s.phase === 'audition' && s.rigged !== 3 && !s.film) project(s, 'study');
  else if (type === 'lift' && s.phase === 'audition' && s.tool === 'flight' && Number.isFinite(a.y)) {
    const current = flight(s)[s.pins[1]].y;
    s.lift = clamp(s.lift + a.y - current, -0.48, 0.2);
    s.passed = false;
    s.film = null;
    s.result = 'markMoved';
  } else if (type === 'audition' && s.phase === 'audition' && s.rigged === 3 && !s.film) project(s, 'solo');
  else if (type === 'handoff' && s.phase === 'audition' && s.passed) {
    s.hired = true;
    s.phase = 'duet';
    s.film = null;
    s.result = 'minaWorking';
    resetBill(s);
    project(s, 'promotion');
    events.push(['handoff', { stage: 'bird' }]);
  } else if (
    type === 'beat' &&
    (['duet', 'finale'].includes(s.phase) || (s.phase === 'flight' && !!s.take)) &&
    Number.isInteger(a.n) &&
    a.n >= 0 &&
    a.n < (s.phase === 'duet' ? 3 : 5) &&
    (s.phase !== 'duet' || cueUnlocked(s, a.n))
  ) {
    s.beat = a.n;
    s.film = null;
    s.result = '';
    if (s.phase === 'finale') late('scrub', { beat: s.beat });
  } else if (type === 'reopen' && s.phase === 'duet' && s.marks[s.beat]) {
    s.marks[s.beat] = null;
    s.film = null;
    s.signed = false;
    s.result = '';
  } else if (
    ['paw', 'catch'].includes(type) &&
    s.phase === 'duet' &&
    valid(a.p) &&
    a.beat === s.beat &&
    cueUnlocked(s, s.beat) &&
    !s.marks[s.beat] &&
    !s.film
  ) {
    const v = venue(s);
    if (type !== (s.beat === 2 ? 'catch' : 'paw')) return events;
    // A wide grab keeps the paw under its ring. Either the ring or the releasing
    // fingertip can deliver it. The posted oval and the hit test share a radius.
    const inside = (p) => dist(a.p, p) <= DROP_RADIUS + Number.EPSILON ||
      (valid(a.finger) && dist(a.finger, p) <= DROP_RADIUS + Number.EPSILON);
    const hit =
      s.beat === 0
        ? dist(a.p, v.rack) <= 0.13
        : s.beat === 1
          ? v.passLit && (inside(v.ghost) || inside(v.target))
          : v.lit && inside(v.glove);
    if (s.beat === 1) passAttempt(s, hit);
    if (!hit && s.beat === 0) s.result = 'rackMiss';
    else if (!hit) {
      const lit = s.beat === 1 ? v.passLit : v.lit;
      const aim = s.beat === 1 ? v.ghost : v.glove;
      const from = sample(v.route, v.at - 0.03);
      const to = sample(v.route, v.at + 0.03);
      const along = ((a.p.x - aim.x) * (to.x - from.x) + (a.p.y - aim.y) * (to.y - from.y)) * v.direction;
      const early = v.untilOpen <= WARNING_MS || v.offset < 0;
      s.result = !lit ? (early ? 'early' : 'late') : along > 0 ? 'long' : 'short';
    } else {
      const p = [v.rack, v.target, v.gate][s.beat];
      s.marks[s.beat] = { ...p, at: v.at };
      const next = s.marks.findIndex((p) => !p);
      if (next !== -1) s.beat = next;
      s.result = 'cueSet';
    }
  } else if (type === 'rehearse' && s.phase === 'duet' && !s.film && duet(s) === 'duetGood')
    project(s, 'duet');
  else if (type === 'book' && s.phase === 'duet' && s.signed && duet(s) === 'duetGood') {
    s.sold++;
    s.book = { bill: s.bill, startMs: s.companyMs, marks: s.marks.map((p) => p && { ...p }) };
    s.bill++;
    resetBill(s);
    // The caller sets the opening prop on the new bill. The producer directs
    // the two remaining transfers before the finale can open.
    setCallerOpening(s);
    if (s.sold === 1) project(s, 'promotion');
    s.result = s.sold === 1 ? 'callerHired' : 'booked';
    if (s.sold === 1) events.push(['handoff', { stage: 'duet' }]);
  } else if (type === 'checkpoint' && canOpen(s)) {
    s.phase = 'finale';
    s.film = null;
    s.beat = 0;
    s.result = 'salMoon';
    const star = returnPose(s, 1);
    s.cloud = point(star.x + 0.18, star.y + 0.055);
    events.push(['checkpoint', {}]);
  } else if (
    s.phase === 'finale' &&
    (a.beat === undefined || a.beat === s.beat) &&
    [
      'depth',
      'nose',
      'foot',
      'wing',
      'sail',
      'cradle',
      'pickup',
      'shutter',
      'dock',
      'ferry',
      'hook',
      'cloud'
    ].includes(type)
  ) {
    const tools = [
      ['depth', 'nose'],
      ['foot', 'wing', 'sail'],
      ['cradle', 'pickup', ...(s.mask === 'wing' ? ['shutter'] : [])],
      ['dock', 'sail', ...(s.mask === 'sail' ? ['ferry', ...(s.pickup >= 8 ? ['pickup'] : [])] : [])],
      ['hook', 'cloud']
    ];
    if (!tools[s.beat].includes(type) || !valid(a.p)) return events;
    const p = point(clamp(a.p.x), clamp(a.p.y));
    let changed;
    if (type === 'wing' || type === 'sail') {
      changed = s.mask !== type || dist(s.cover, p) > 0.001;
      s.mask = type;
      s.cover = p;
    } else if (['depth', 'shutter', 'pickup', 'ferry'].includes(type)) {
      const value =
        type === 'depth'
          ? clamp((p.y - 0.28) / 0.54)
          : type === 'shutter'
            ? p.y
            : Math.round(clamp((p.x - 0.16) / 0.68) * 10);
      changed = Math.abs(value - s[type]) > 0.00001;
      s[type] = value;
    } else {
      changed = dist(s[type], p) > 0.001;
      s[type] = p;
    }
    s.result = fault(s, s.beat);
    if (changed) late(type, { beat: s.beat });
  } else if (type === 'premiere' && s.phase === 'finale') {
    s.phase = 'audience';
    project(s, 'cut');
    late('premiere');
  } else if (s.phase === 'audience' && s.film.ms === SHOT && type === 'bow' && firstFault(s) < 0) {
    s.phase = 'end';
    s.film = null;
    events.push(['end', { stage: 'producer' }]);
  } else if (type === 'backstage' && s.phase === 'audience' && s.film.ms === SHOT) {
    s.beat = Math.max(0, firstFault(s));
    s.phase = 'finale';
    s.film = null;
    s.result = fault(s, s.beat);
    late('revise');
  } else if (type === 'encore' && s.phase === 'end') {
    s.phase = 'finale';
    s.beat = 0;
    s.result = '';
    late('encore');
  }
  if (waitingCue(s) !== previousCue) startWarning(s);
  return events;
}
export function advance(s, ms, away = false) {
  if (!Number.isSafeInteger(ms) || ms <= 0) return [];
  if (s.hired) {
    const old = s.companyMs;
    s.companyMs = Math.min(Number.MAX_SAFE_INTEGER, old + ms);
    const completed = (period, since = 0) =>
      Math.floor((s.companyMs - since) / period) - Math.floor((old - since) / period);
    const arrivals = 4 * completed(soloPeriod(s)) + (s.book ? 8 * completed(SHOT, s.book.startMs) : 0);
    if (arrivals > 0) {
      const rehearsing =
        s.phase === 'duet'
          ? cuesLeft(s) > 0
          : ['finale', 'audience'].includes(s.phase) && firstFault(s) !== -1;
      if (!rehearsing) s.houseCredit = Math.min(Number.MAX_SAFE_INTEGER, s.houseCredit + 12000 * arrivals);
    }
  }
  if (away || !s.film) return [];
  const speed = ['duet', 'cut'].includes(s.film.kind) ? 2 : 1;
  return finishFilm(s, ms * speed);
}
function finishFilm(s, filmMs) {
  const kind = s.film.kind;
  const duration = kind === 'promotion' ? PROMOTION : SHOT;
  s.film.ms = Math.min(duration, s.film.ms + filmMs);
  if (s.film.ms < duration || kind === 'cut') return [];
  s.film = null;
  if (kind === 'promotion') startWarning(s);
  if (kind === 'solo') {
    s.passed = clears(flight(s), auditionSet(s));
    s.result = s.passed ? 'soloGood' : 'soloMiss';
    return [['audition', { pass: s.passed }]];
  }
  if (kind === 'duet') {
    s.result = duet(s);
    s.signed = s.result === 'duetGood';
  }
  return [];
}
export function restore(snapshot) {
  if (
    !snapshot ||
    ![VERSION, '0.3.1', '0.3.0', '0.2.0', '0.1.0'].includes(snapshot.version) ||
    !['flight', 'pins', 'audition', 'duet', 'finale', 'audience', 'end'].includes(snapshot.phase)
  )
    return null;
  if (
    (snapshot.take &&
      (!Array.isArray(snapshot.take) || snapshot.take.length !== N || !snapshot.take.every(valid))) ||
    !Array.isArray(snapshot.pins) ||
    !Number.isSafeInteger(snapshot.houseCredit) ||
    snapshot.houseCredit < 0
  )
    return null;
  if (['pins', 'audition', 'duet', 'finale', 'audience', 'end'].includes(snapshot.phase) && !snapshot.take)
    return null;
  if (
    ['audition', 'duet', 'finale', 'audience', 'end'].includes(snapshot.phase) &&
    (snapshot.pins.length !== 3 ||
      snapshot.pins[0] !== 0 ||
      !Number.isInteger(snapshot.pins[1]) ||
      snapshot.pins[1] < 1 ||
      snapshot.pins[1] >= N - 1 ||
      snapshot.pins[2] !== N - 1)
  )
    return null;
  if (
    !Number.isFinite(snapshot.takeMs) ||
    snapshot.takeMs < 0 ||
    !Number.isSafeInteger(snapshot.companyMs) ||
    snapshot.companyMs < 0 ||
    !Number.isSafeInteger(snapshot.sold) ||
    snapshot.sold < 0 ||
    !Number.isSafeInteger(snapshot.bill) ||
    snapshot.bill < 0 ||
    !Number.isInteger(snapshot.beat) ||
    snapshot.beat < 0 ||
    snapshot.beat > 4 ||
    !Number.isFinite(snapshot.lift) ||
    !Array.isArray(snapshot.marks) ||
    snapshot.marks.some((v) => v !== null && !valid(v)) ||
    !valid(snapshot.cover) ||
    !valid(snapshot.hook) ||
    !Number.isFinite(snapshot.depth) ||
    !Number.isInteger(snapshot.ferry) ||
    !Number.isInteger(snapshot.pickup)
  )
    return null;
  if (snapshot.room && !['roof', 'perch', 'glove'].every((k) => valid(snapshot.room[k]))) return null;
  if (
    snapshot.phase === 'audition' &&
    (!snapshot.room || !['roof', 'glove', 'flight'].includes(snapshot.tool))
  )
    return null;
  if (
    snapshot.book &&
    (!Number.isSafeInteger(snapshot.book.bill) ||
      !Array.isArray(snapshot.book.marks) ||
      snapshot.book.marks.length !== (snapshot.version === '0.1.0' ? 5 : 3) ||
      !snapshot.book.marks.every((v) => v === null || valid(v)))
  )
    return null;
  if (
    snapshot.previous &&
    (!Array.isArray(snapshot.previous.take) ||
      snapshot.previous.take.length !== N ||
      !snapshot.previous.take.every(valid) ||
      !Number.isFinite(snapshot.previous.ms))
  )
    return null;
  const s = structuredClone(snapshot);
  if (s.version === '0.1.0') {
    // Keep the taught flight, paid seats, signed job and finale edits at the same save key.
    const defaults = create(s.seed);
    for (const field of ['nose', 'foot', 'cradle', 'dock', 'cloud', 'shutter']) s[field] = defaults[field];
    const legacyCues = (bill, old, signed) => {
      const show = { ...s, bill };
      const reversed = bill % 2 === 1;
      const rackBeat = reversed ? 4 : 0,
        exchange = [3, 1, 2, 3, 1, 2][bill % 6];
      const rng = random((s.seed + Math.imul(bill + 1, 94349)) >>> 0);
      const peg = point((reversed ? 0.23 : 0.64) + rng() * (reversed ? 0.16 : 0.14), 0.69 + 0.1 * rng());
      const route = billFlight(show);
      const meet = sample(route, STOPS[exchange]);
      const keep = (beat, target) =>
        old[beat] && (signed || dist(old[beat], target) <= 0.081) ? { ...old[beat], at: STOPS[beat] } : null;
      return [
        keep(rackBeat, peg),
        keep(exchange, meet),
        signed ? { ...sample(route, 0.72), at: 0.72 } : null
      ];
    };
    if (s.book)
      s.book = {
        bill: s.book.bill,
        startMs: s.companyMs,
        marks: legacyCues(s.book.bill, s.book.marks, true)
      };
    if (s.phase === 'duet') {
      s.marks = legacyCues(s.bill, s.marks, s.signed);
      s.beat = Math.max(
        0,
        s.marks.findIndex((p) => !p)
      );
    }
    if (['finale', 'audience', 'end'].includes(s.phase)) {
      s.nose = biteMark(s);
      s.foot = footSocket;
      s.cradle = meeting(s).p;
      s.dock = quay;
      s.cloud = cloudRest;
      s.shutter = meeting(s).p.y;
    }
    s.version = VERSION;
    if (s.phase === 'audience' && s.film?.kind === 'cut') s.film.ms = Math.round((s.film.ms * SHOT) / 6400);
  }
  if (
    !['nose', 'foot', 'cradle', 'dock', 'cloud'].every((key) => valid(s[key])) ||
    !Number.isFinite(s.shutter) ||
    (s.phase === 'duet' && (s.marks.length !== 3 || s.beat > 2)) ||
    (s.book && (!Number.isSafeInteger(s.book.startMs) || s.book.startMs > s.companyMs || s.book.startMs < 0))
  )
    return null;
  if (s.phase === 'audience') {
    s.film = { kind: 'cut', ms: clamp(Number(s.film?.ms) || 0, 0, SHOT) };
  } else if (
    (s.phase === 'duet' && s.film?.kind === 'duet' && duet(s) === 'duetGood') ||
    (s.phase === 'audition' && ['solo', 'study'].includes(s.film?.kind)) ||
    (s.phase === 'flight' && s.take && s.film?.kind === 'take')
  ) {
    s.film.ms = clamp(Number(s.film.ms) || 0, 0, SHOT);
  } else if (s.film?.kind === 'promotion' && s.phase === 'duet') {
    s.film = { kind: 'promotion', ms: clamp(Number(s.film.ms) || 0, 0, PROMOTION) };
  } else s.film = null;
  if (s.phase === 'duet') {
    if (['0.1.0', '0.2.0'].includes(snapshot.version) && s.book && s.marks.every((p) => !p)) setCallerOpening(s);
    if (!cueUnlocked(s, s.beat)) s.beat = s.marks.findIndex((p) => !p);
  }
  s.version = VERSION;
  return s;
}
