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
function point(x,d,out={}){
  out.x=round(x);out.y=round(near+range*d);
  return out;
}
function interpolate(a,b,fraction,out={}){
  out.x=round(mix(a.x,b.x,fraction));
  out.y=round(mix(a.y,b.y,fraction));
  return out;
}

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
export function project(body,lamp,out={}) {
  const d=distance(lamp.y),k=gain(d,body.z);
  Object.assign(out,body);
  out.x=body.x+k*(body.x-width*(lamp.x-.5));
  out.y=body.y+k*(body.y-lightY);
  out.r=body.r*(1+k);
  out.spread=k*.012;
  return out;
}

// One pair per picture. A different picture has different cutouts and
// gets new buffers. The future pose supplies only the two guide points.
const fields=['x','y','r','angle','thread','open'];
const channels=['x','y','thread'];
function blocking(p,t,crew,scene={},work={},guideOnly=false) {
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
  const flightPose = kind === 'bird' ? flight(crew, pair ? Number(returning) : clip,track,work.flight??={}) : null;
  if (pair && Math.abs(u - 0.5) < 0.08) {
    // Different recorded flights end at different perches. Turn the
    // rod between them, keeping the two recorded pecks untouched.
    const out = flight(crew, 0, 85 * (4 * u - 1),work.out??={});
    const back = flight(crew, 1, 85 * (4 * u - 3),work.back??={});
    const turn = ease((u - 0.42) / 0.16);
    for (const k of channels) flightPose[k] = mix(out[k], back[k], turn);
  }
  const jaw = kind === 'bite' ? catchPose(crew,clip,dt,work.jaw??={}) : null;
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
  const target = point(clamp(x + dx, 0.12, 0.88), clamp(d, 0.09, 0.94),scene.target);
  const safe = p.production
    ? point(clamp(0.5 + p.safeSide + 0.084 * wave + 0.07 * lean, 0.13, 0.87), p.safeDepth + 0.04 * arc,scene.safeTarget)
    : target;
  const progress=ease(t/open);
  scene.target=target;scene.safeTarget=safe;
  scene.aim=interpolate(p.from,target,progress,scene.aim);
  scene.safe=interpolate(p.from,safe,progress,scene.safe);
  if(guideOnly)return scene;
  scene.track=track;scene.sway=sway;
  const k = gain(distance(target.y), 1);
  // Projected positions are solved once for the required framing. The
  // forward projection below uses the actual lamp, including in replays.
  const bx = (0.36 * (x - 0.5) * k) / (1 + k) + (dx * width * k) / (1 + k);
  const bodies=scene.bodies??=[];
  if (kind === 'bite') {
    const y = -0.032 + 0.27 * (jaw.y - 0.55);
    const r = 0.054;
    const fox=bodies[0]??={id:'bite',z:1};
    fox.x=bx;fox.y=(y+k*lightY)/(1+k);fox.r=r;
    fox.dir=jaw.dir;fox.open=1.15*(1-jaw.shut);
    const moon=bodies[1]??={id:'moon',z:1};
    moon.x=bx+.26*(jaw.mx-jaw.x)+jaw.dir*r*1.42*jaw.shut;
    moon.y=fox.y+.36*(jaw.my-jaw.y)+r*.7*jaw.shut;
    moon.r=r*(.59-.26*jaw.shut);
    moon.angle=jaw.dir*(.8*jaw.shut-.14);
  } else {
    const moon=bodies[0]??={id:'moon',z:1};
    moon.x=bx;moon.y=((kind==='moon'?0:.046)+k*lightY)/(1+k);
    moon.r=kind==='moon'?.09:.067;
    moon.angle=lean*.18;
    if (kind === 'bird') {
      const { dir, x: bird, y, thread, peck } = flightPose;
      const lead=project(moon,target,work.lead??={});
      const z = 0.61,
        b = gain(distance(target.y), z),
        r = 0.039;
      const gap =
        set.clearance +
        0.06 * clamp(y - 0.57, -0.1, 0.15) +
        (set.crossing === 'swoop' ? 0.057 * (1 - arc) : 0);
      const by = lead.y - lead.r - r * (1 + b) * 0.64 - gap;
      const wing=bodies[1]??={id:'bird',z,r};
      wing.dir=dir;wing.thread=thread;wing.peck=peck;
      wing.x=(lead.x+.93*bird+b*width*(target.x-.5))/(1+b);
      wing.y=(by+b*lightY)/(1+b);
      wing.angle=dir*(-.48*peck-.82*thread);
    }
  }
  // Slide between adjacent pieces of the same performance while the
  // lamp is travelling. Never smooth the measured picture.
  if (p.entry && t < 45) {
    const turn = ease(t / 45);
    for(let i=0;i<bodies.length;i++){
      const body=bodies[i],start=p.entry[i];
      for(const k of fields)if(k in body)body[k]=mix(start[k],body[k],turn);
    }
  }
  return scene;
}

export function stageAt(p,t,crew,work={}) {
  const scene=blocking(p,t,crew,work.scene??={},work);
  const future=blocking(p,t+(p.set.short?33:30),crew,work.future??={},work,true);
  const frames=scene.frames??=[];
  for(let i=0;i<scene.bodies.length;i++)
    frames[i]=project(scene.bodies[i],scene.target,frames[i]);
  scene.safeFrame=p.production?project(scene.bodies[0],scene.safeTarget,scene.safeFrame??{}):null;
  scene.ahead=future.aim;scene.nextSafe=future.safe;
  return scene;
}

export function light(scene,lamp,p,out={}) {
  const shadows=out.shadows??=[];
  for(let i=0;i<scene.bodies.length;i++)shadows[i]=project(scene.bodies[i],lamp,shadows[i]);
  const a=shadows[0],b=shadows[1];
  const gap = p.kind === 'bird' ? Math.hypot(b.x - a.x, b.y - a.y) - a.r - 0.64 * b.r : 1;
  // At a distance the narrow pool picks out the moon alone. At the
  // near mark both drawings share the pool and count toward area.
  const solo = p.production && distance(lamp.y) > 0.605;
  const first=solo?scene.safeFrame:scene.frames[0];
  let delta=Math.hypot(a.x-first.x,a.y-first.y);
  if(!solo && b)delta=Math.max(delta,Math.hypot(b.x-scene.frames[1].x,b.y-scene.frames[1].y));
  const size=Math.abs(a.r/first.r-1);
  const softness=Math.max(0,a.spread-first.spread);
  const sharp = 1 / (1 + 36 * a.spread);
  const area = Math.PI * (a.r ** 2 + (b && !solo ? b.r ** 2 : 0));
  out.gap=gap;out.solo=solo;out.delta=delta;out.size=size;
  out.softness=softness;out.sharp=sharp;out.area=area;
  return out;
}
