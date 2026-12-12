import { mulberry32 } from '../../../kit/seed.js';
import { grade, toward } from '../../../kit/curve.js';
import { clamp, ease, mix, round, drift, flight, catchPose } from './helpers.js';

export const home = { x: 0.5, y: 0.77 };
export const near = 0.565,
  range = 0.328;
export const distance = (y) => clamp((y - near) / range);
export const width = 0.72;
export const depthAt = (d, z) => z / (1.81 + 3.45 * d);
const gain = (d, z) => z / (1.81 + 3.45 * d - z);
const lightY = 0.245;
const point = (x, d) => ({ x: round(x), y: round(near + range * d) });
const interpolate = (a, b, fraction) => ({
  x: round(mix(a.x, b.x, fraction)),
  y: round(mix(a.y, b.y, fraction)),
});

export function sets(seed = 12, n = 1, venue = 'kitchen') {
  const k = n >= 25 ? 2 : n >= 6 ? 1 : 0;
  return {
    seed,
    n,
    venue,
    motion: ['sweep', 'return', 'weave'][k],
    crossing: ['overhead', 'swoop', 'double'][k],
    cue: ['even', 'long-short', 'offbeat'][k],
    clearance: round(toward(0.019, 0.008, grade(n - 1, 12))),
  };
}

// Each picture has a move, an exposure, and room for the next move.
// Keep a matching end anchor even when the last rest changes length.
export function sheet({ mode, set, pace, crew }) {
  const production = mode === 'production',
    learn = mode === 'learn';
  const count = learn ? 3 : mode === 'trick' ? 1 : set.short?12:30;
  const rand = mulberry32(set.seed ^ Math.imul(911, set.n));
  const anchors = [],
    pictures = [];
  let tick = 0;
  for (let i = 0; i < count; i++) {
    const kind = learn
      ? ['moon', 'bird', 'bite'][i]
      : production || count === 1
        ? 'bird'
        : set.short ? ['moon','bird','bite','bird','moon','bite','moon','bird','bite','moon','bird','bite'][i] : set.arranged
          ? ['moon','bird','bite','bird','moon','bite','bird','bite','moon','bird',
             'bite','moon','bird','bird','bite','moon','bird','bite','bird','bite',
             'moon','bird','bite','bird','moon','bite','bird','bite','bird','bite'][i]
        : i < 8
          ? 'moon'
          : i < 20
            ? 'bird'
            : 'bite';
    const stretch =
      set.cue === 'even' ? 0 : set.cue === 'long-short' ? (i % 2 ? -36 : 36) : [20, -44, 16, -12, 20][i % 5];
    const span = Math.round(
      (360 + stretch + (pace === 'gentler' ? 45 : 0)) * (set.venue === 'square' ? 0.88 : 1)
    );
    const open = Math.round(span * 0.35),
      shut = Math.round(span * 0.81);
    const beat = Math.round((open + shut) / 2) + (kind === 'moon' ? crew.release : 0);
    const sign = (i % 2 ? -1 : 1) * (set.seed % 2 ? -1 : 1);
    const p = {
      i,
      kind,
      clip: i === count - 1 ? 2 : i % 3,
      sign,
      open,
      shut,
      beat,
      span,
      offset: (rand() - 0.5) * 0.11,
      travel: (0.19 + 0.09 * rand()) * (set.venue === 'loft' ? 0.82 : 1),
      sweep: 0.072 + 0.052 * rand(),
      production,
      learn,
      set,
      start: tick,
      from: i ? pictures[i - 1].end : home,
    };
    if (production) {
      const side = rand() < 0.5 ? -1 : 1;
      p.safeSide = side * (0.14 + 0.12 * rand());
      p.safeDepth = 0.7 + 0.19 * rand();
    }
    const exit = blocking(p, span, crew);
    p.end = exit.aim;
    if (i && kind === pictures[i - 1].kind) p.entry = pictures[i - 1].exit;
    p.exit = exit.bodies;
    pictures.push(p);
    for (const [name, at] of [
      ['start', 0],
      ['open', open],
      ['meet', beat],
      ['shut', shut],
    ]) {
      anchors.push({ name: name + i, tick: tick + at });
    }
    tick += span;
  }
  anchors.push({ name: 'end', tick });
  return { pictures, anchors, ticks: tick };
}

// Perspective on the cloth in stage-width units. Moving the lamp left
// sends the shadows right. The bird hangs closer to the cloth, so both
// its magnification and its sideways shift are smaller than the moon's.
export function project(body, lamp) {
  const d = distance(lamp.y),
    k = gain(d, body.z);
  return {
    ...body,
    x: body.x + k * (body.x - width * (lamp.x - 0.5)),
    y: body.y + k * (body.y - lightY),
    r: body.r * (1 + k),
    spread: k * 0.012,
  };
}

function blocking(p, t, crew) {
  const { kind, clip, sign, open, shut, beat, set } = p;
  const u = clamp((t - open) / (shut - open));
  const phase = u * Math.PI;
  const wave =
    set.motion === 'sweep'
      ? -Math.cos(phase)
      : set.motion === 'return'
        ? -Math.cos(2 * phase)
        : -Math.cos(3 * phase);
  const dt = ((t - beat) * 166) / (shut - open);
  // Two real flights in opposite directions. Both run forward, so the
  // hand's delay at each peck retains its sign.
  const pair = p.production && set.crossing === 'double';
  const returning = pair && u >= 0.5;
  const track = pair ? 85 * (4 * u - (returning ? 3 : 1)) : dt;
  const flightPose = kind === 'bird' ? flight(crew, pair ? Number(returning) : clip, track) : null;
  if (pair && Math.abs(u - 0.5) < 0.08) {
    // Different recorded flights end at different perches. Turn the
    // rod between them, keeping the two recorded pecks untouched.
    const out = flight(crew, 0, 85 * (4 * u - 1));
    const back = flight(crew, 1, 85 * (4 * u - 3));
    const turn = ease((u - 0.42) / 0.16);
    for (const k of ['x', 'y', 'thread']) flightPose[k] = mix(out[k], back[k], turn);
  }
  const jaw = kind === 'bite' ? catchPose(crew, clip, dt) : null;
  const length = crew.moon?.path.length ?? 1620;
  const time =
    p.i === 0 && crew.moon ? crew.moon.drift + dt : ((p.i * 193 + 97) % Math.max(1, length - 190)) + dt + 90;
  const sway = drift(crew, time);
  const lean = clamp(sway, -1.4, 1.4);
  const dip = ease((dt + 32) / 67);
  const arc = Math.sin(phase);
  const cross = pair ? Math.sin(phase * 2) ** 2 : arc;
  const d =
    kind === 'moon'
      ? 0.145 + 0.073 * (1 - arc)
      : kind === 'bird'
        ? 0.425 - 0.205 * cross + p.offset + (set.crossing === 'swoop' ? 0.08 * wave : 0)
        : 0.67 + 0.115 * arc + crew.give * (dip - 0.28);
  const x = 0.5 + sign * (p.travel + p.sweep * wave) + p.offset;
  const dx =
    kind === 'bite'
      ? 0.21 * jaw.x + 0.25 * crew.side
      : 0.067 * lean + (kind === 'bird' ? 0.19 * flightPose.x : 0);
  const target = point(clamp(x + dx, 0.12, 0.88), clamp(d, 0.09, 0.94));
  const safe = p.production
    ? point(clamp(0.5 + p.safeSide + 0.084 * wave + 0.07 * lean, 0.13, 0.87), p.safeDepth + 0.04 * arc)
    : target;
  const k = gain(distance(target.y), 1);
  // Projected positions are solved once for the required framing. The
  // forward projection below uses the actual lamp, including in replays.
  const bx = (0.36 * (x - 0.5) * k) / (1 + k) + (dx * width * k) / (1 + k);
  let bodies;
  if (kind === 'bite') {
    const y = -0.032 + 0.27 * (jaw.y - 0.55);
    const r = 0.054;
    const fox = {
      id: 'bite',
      x: bx,
      y: (y + k * lightY) / (1 + k),
      r,
      z: 1,
      dir: jaw.dir,
      open: 1.15 * (1 - jaw.shut),
    };
    const moon = {
      id: 'moon',
      x: bx + 0.26 * (jaw.mx - jaw.x) + jaw.dir * r * 1.42 * jaw.shut,
      y: fox.y + 0.36 * (jaw.my - jaw.y) + r * 0.7 * jaw.shut,
      r: r * (0.59 - 0.26 * jaw.shut),
      z: 1,
      angle: jaw.dir * (0.8 * jaw.shut - 0.14),
    };
    bodies = [fox, moon];
  } else {
    const moon = {
      id: 'moon',
      x: bx,
      y: ((kind === 'moon' ? 0 : 0.046) + k * lightY) / (1 + k),
      r: kind === 'moon' ? 0.09 : 0.067,
      z: 1,
      angle: lean * 0.18,
    };
    bodies = [moon];
    if (kind === 'bird') {
      const { dir, x: bird, y, thread, peck } = flightPose;
      const lead = project(moon, target);
      const z = 0.61,
        b = gain(distance(target.y), z),
        r = 0.039;
      const gap =
        set.clearance +
        0.06 * clamp(y - 0.57, -0.1, 0.15) +
        (set.crossing === 'swoop' ? 0.057 * (1 - arc) : 0);
      const by = lead.y - lead.r - r * (1 + b) * 0.64 - gap;
      bodies.push({
        id: 'bird',
        z,
        r,
        dir,
        thread,
        peck,
        x: (lead.x + 0.93 * bird + b * width * (target.x - 0.5)) / (1 + b),
        y: (by + b * lightY) / (1 + b),
        angle: dir * (-0.48 * peck - 0.82 * thread),
      });
    }
  }
  // Slide between adjacent pieces of the same performance while the
  // lamp is travelling. Never smooth the measured picture.
  if (p.entry && t < 45) {
    const turn = ease(t / 45);
    bodies.forEach((body, i) => {
      const start = p.entry[i];
      for (const k of ['x', 'y', 'r', 'angle', 'thread', 'open'])
        if (k in body) body[k] = mix(start[k], body[k], turn);
    });
  }
  const turn = ease(t / open);
  const aim = interpolate(p.from, target, turn);
  return { bodies, aim, safe: interpolate(p.from, safe, turn), safeTarget: safe, target, track, sway };
}

export function stageAt(p, t, crew) {
  const scene = blocking(p, t, crew);
  // The new twelve-picture take shows the lead three frames earlier,
  // just after the audible lead. Recorded geometry is unchanged.
  const future = blocking(p, t + (p.set.short ? 33 : 30), crew);
  const frames = scene.bodies.map((body) => project(body, scene.target));
  const safeFrame = p.production ? project(scene.bodies[0], scene.safeTarget) : null;
  return { ...scene, frames, safeFrame, ahead: future.aim, nextSafe: future.safe };
}

export function light(scene, lamp, p) {
  const shadows = scene.bodies.map((body) => project(body, lamp));
  const [a, b] = shadows;
  const gap = p.kind === 'bird' ? Math.hypot(b.x - a.x, b.y - a.y) - a.r - 0.64 * b.r : 1;
  // At a distance the narrow pool picks out the moon alone. At the
  // near mark both drawings share the pool and count toward area.
  const solo = p.production && distance(lamp.y) > 0.605;
  const frames = solo ? [scene.safeFrame] : scene.frames;
  const delta = Math.max(...frames.map((f, i) => Math.hypot(shadows[i].x - f.x, shadows[i].y - f.y)));
  const size = Math.abs(a.r / frames[0].r - 1);
  const softness = Math.max(0, a.spread - frames[0].spread);
  const sharp = 1 / (1 + 36 * a.spread);
  const area = Math.PI * (a.r ** 2 + (b && !solo ? b.r ** 2 : 0));
  return { shadows, gap, solo, delta, size, softness, sharp, area };
}
