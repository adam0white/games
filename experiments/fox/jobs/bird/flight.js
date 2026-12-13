// Positions are fractions of the width of the playing area. Time is in 60 Hz ticks.
import { mulberry32 } from '../../../kit/seed.js';
import { grade, toward } from '../../../kit/curve.js';
import { summary, airFrom } from '../../take.js';

export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const round = (x) => Math.round(x * 10000) / 10000 || 0;
export const mix = (a, b, u) => a + (b - a) * u;
const smooth = (s) => s * s * (3 - 2 * s);

export function sets(seed = 12, n = 1, venue = 'kitchen') {
  const tier = n >= 25 ? 2 : n >= 6 ? 1 : 0;
  const d = grade(n - 1, 12);
  return {
    seed,
    n,
    venue,
    motion: ['rise', 'scissors', 'weave'][tier],
    crossing: ['across', 'stairs', 'switchback'][tier],
    cue: ['even', 'long-short', 'syncopated'][tier],
    opening: round(toward(0.094, 0.043, d)),
    flights: [24, 27, 30][tier],
  };
}

// The last knock was the impact, 26 ticks after lift. Preserve the player's
// early/late answer without passing a very late miss on to the next hand.
export function fromMoon(take) {
  let m = {};
  if (take?.v !== undefined) {
    try {
      m = summary(take);
    } catch {
      /* A damaged old performance is calm. */
    }
  } else if (take) m = take;
  return airFrom(m);
}

// Two samples of anticipation on a continuously closing ring. The next
// input is scored on the next tick. Keep a six-tick tail for a late lift.
export const peckLead = 2;
export const peckPhase = (f,t) => t < f.beat-peckLead ? 'wait' : t < f.beat+6 ? 'lift' : 'past';
// Each row gives the perch, height, half-period and crosswind. Climb,
// double back, fly low across the washing, then return to the high sill.
const perches = [
  [.73,.61,155, .002],[.36,.49,145,-.005],[.56,.59,128,.008],[.20,.68,164,-.012],
  [.39,.52,121,-.006],[.76,.56,148,.013],[.21,.69,131,-.010],[.75,.64,171,.006],
  [.51,.51,138,-.013],[.30,.60,120,.004],[.71,.68,158,.012],[.25,.49,169,-.009],
];
export function scoreSheet(mode, spec, pace, air, count) {
  const { seed, n, venue, crossing, cue } = spec;
  const rng = mulberry32(seed ^ Math.imul(n, 937));
  // Separate weather from the route generator so retrying a known
  // route changes the breeze without moving a single saved perch.
  const wind=spec.sky && mulberry32(seed ^ Math.imul(n,937) ^ Math.imul(spec.sky,0x9e3779b1));
  const trick = mode === 'trick',
    lesson = mode === 'learn';
  const arranged = mode === 'take' && spec.arranged;
  const total = count ?? (lesson ? 3 : trick ? 1 : mode === 'production' ? spec.flights : arranged ? perches.length : 24);
  const anchors = [{ name: 'start', tick: 0 }];
  const flights = [];
  let x = trick ? 0.25 : 0.5,
    y = 0.58,
    tick = 0;
  for (let i = 0; i < total; i++) {
    const dir = (seed % 2 ? -1 : 1) * (i % 2 ? -1 : 1);
    const step = i % 3;
    let end = 0.5 + dir * (0.12 + rng() * 0.14);
    let height = 0.51 + 0.135 * rng();
    if (crossing === 'stairs') {
      end = 0.5 + dir * [0.23, 0.15, 0.25][step];
      height = 0.65 - step * 0.074;
    } else if (crossing === 'switchback') {
      end = 0.5 + (seed % 2 ? -1 : 1) * [0.23, 0.02, -0.21, 0.22, -0.24, -0.015][i % 6];
      height = 0.57 + 0.084 * Math.sin(2.6 * i);
    }
    if (lesson) end = [0.735, 0.33, 0.72][i]+(spec.weather?(rng()-.5)*.07:0);
    if (trick) end = 0.75;
    const row = arranged && perches[i];
    if (row) {
      const mirror = ((seed ^ n) & 1) ? 1 : -1;
      end = .5 + mirror * (row[0] - .5 + (rng()-.5)*.06);
      height = row[1] + (rng()-.5)*.04;
    }
    const to = round(0.5 + (end - 0.5) * (venue === 'loft' ? 0.84 : 1));
    // Vary the length of the hanging thread with the phrase. Its
    // half-period and the peck both follow the previous hand's beat.
    const pulse =
      cue === 'even'
        ? [0, 6, 12, 6][i % 4]
        : cue === 'long-short'
          ? i % 2
            ? -13
            : 17
          : [14, -14, 6, -6, 17][i % 5];
    const beat =
      (lesson ? 165+(wind?Math.floor(25*wind())-12:0) : trick ? 131 : (row ? row[2] : 140 + pulse) + Math.round(12 * rng() - 6)) +
      air.offsets[i % 4] +
      (pace === 'gentler' ? 20 : 0);
    const land = beat * 2;
    const span = land + (lesson ? 106 : mode === 'production' ? 120 : 82);
    const length = clamp(0.36 * (land / 286) ** 2, 0.335, 0.435);
    const gate = mode === 'production' && (i % 2 === 1 || (crossing === 'switchback' && step === 2));
    const sign = Math.sign(to - x);
    const flight = {
      i,
      start: tick,
      from: x,
      to,
      y,
      endY: round(height),
      length,
      sign,
      distance: Math.abs(to - x),
      beat,
      land,
      span,
      gate,
      peck: !trick && !(lesson && !i),
      motion: spec.motion,
      opening: spec.opening,
      air,
      wind: row ? row[3] : spec.weather ? .005*sign : 0,
      onset: spec.weather ? 88+Math.floor(48*rng()) : 0,
      squall: spec.weather ? (rng()<.5?-1:1)*(lesson?.032:.042) : 0,
      gust: venue === 'square' ? 1.4 : 1,
    };
    if(wind){
      flight.wind=round((wind()-.5)*.022);
      flight.onset=80+Math.floor(wind()*58);
      flight.squall=round((wind()<.5?-1:1)*((lesson?.029:.036)+wind()*.01));
    }
    flights.push(flight);
    anchors.push({ name: 'beat' + i, tick: tick + beat }, { name: 'land' + i, tick: tick + land });
    tick += span;
    anchors.push({ name: 'rest' + i, tick });
    x = to;
    y = flight.endY;
  }
  return { flights, anchors, ticks: tick };
}

export function breeze(f, t) {
  const { bias, amplitude, hz } = f.air;
  const pulse=f.squall?f.squall*Math.sin(Math.PI*clamp((t-f.onset)/100))**2:0;
  return f.gust * (pulse+f.wind + 0.013 * bias + 0.014 * amplitude * Math.sin(((f.start + t) * hz * Math.PI) / 30));
}

// This is one possible clean rod motion. The bird never follows it
// automatically. Invert x'' = w²(rod + breeze - x) - 2*z*w*x' for
// a smooth trip with no velocity or acceleration at either perch.
const W = 3.48,
  Z = 0.16;
export function guide(f, t, keep = 0, stored = 0) {
  const s = clamp(t / f.land);
  const x = s ** 3 * (10 + s * (6 * s - 15));
  const v = 30 * s * s * (1 - s) ** 2;
  const a = 60 * s * (1 - s) * (1 - 2 * s);
  const u = x + (2 * Z * v) / W + a / W ** 2;
  const start = f.sign * stored * 0.086 * (1 - clamp(t / 24)) ** 2;
  return clamp(
    mix(f.from, f.to, u) - breeze(f, t) + start + keep * smooth(clamp((s - 0.89) / 0.11)),
    0.1,
    0.9
  );
}

// Small-angle pendulum in cloth coordinates. The rod has no added lag.
// A hard pull meets the end of the thread. Only outward velocity is lost.
export function fly(f, t, bird, speed, rod, out=[]) {
  const w = W / f.land;
  const v = speed + w * w * (rod - bird + breeze(f, t)) - 2 * Z * w * speed;
  const reach = 0.93 * f.length;
  const x = clamp(bird + v, Math.max(0.075, rod - reach), Math.min(0.925, rod + reach));
  out[0]=x;out[1]=(x-(bird+v))*v<0?0:v;
  return out;
}

export function heightAt(f, t) {
  return mix(f.y, f.endY, smooth(clamp(t / f.land)));
}
export function rise(f, dx) {
  return f.length - Math.sqrt(Math.max(0, f.length ** 2 - dx ** 2));
}

// Two pieces of washing. Their inner hems define the actual opening.
// A woven pair has two separate crossings, moving in opposite phases.
export function gates(f, t, out=[]) {
  if (!f.gate) { out.length=0; return out; }
  const weave = f.motion === 'weave';
  out.length=weave ? 2 : 1;
  for(let i=0;i<out.length;i++){
    const u=weave ? (i ? .71 : .29) : .36;
    const x = mix(f.from, f.to, u);
    const phase = (t / f.land - (weave ? (i ? .563 : .329) : 0.425)) * Math.PI;
    const scissors = f.motion === 'scissors';
    const half = f.opening * (scissors ? 0.36 + 0.74 * Math.cos(phase * 4) ** 2 : 1);
    const y =
      heightAt(f, t) -
      (weave ? 0.027 : 0.018) +
      (weave
        ? (i ? -1 : 1) * 0.109 * Math.sin(phase * 3.4)
        : scissors
          ? 0.04 * Math.sin(phase * 2)
          : 0.128 * Math.sin(phase * 1.5));
    const gate=out[i]??={};
    gate.x=x;gate.y=y;gate.half=half;
  }
  return out;
}
