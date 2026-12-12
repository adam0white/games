// One rehearsal beat costs five company minutes. The company can earn those
// minutes live or away. Each score below comes from the stocks on this stage.
import { credited } from './take.js';
import { share } from '../kit/econ.js';
import { mulberry32 } from '../kit/seed.js';

export const BEAT = 300;
export const jobs = [
  // id, audience, school size (null = earlier unlock), efficiency, active choices, initial stocks
  ['moon', 1, null, 0.65, ['hold', 'steady'], { streak: 0 }],
  ['bird', 12, null, 0.4, ['turn', 'damp'], { swing: 0 }],
  ['bite', 60, null, 0.3, ['risk', 'bank'], { pot: 0 }],
  ['lamp', 250, 5, 0.55, ['cross', 'hold'], { area: 1, sharpness: 1 }],
  ['call', 900, 9, 0.45, ['retime', 'margin'], { crews: [0, 0, 0] }],
  ['street', 4000, 11, 0.35, ['long', 'even'], { lamps: [0, 0, 0] }],
  ['answer', 40000, 12, 0.25, ['wave', 'space'], { voices: 1, overlap: 0 }],
  ['towns', 2000000, 13, 0.35, ['hunt', 'loop'], { chain: 1 }],
  ['night', 2000000, 15, 0.2, ['correct', 'split'], { phase: [0, 0, 0, 0] }],
].map(([id, audience, school, efficiency, moves, initial], i) => ({
  job: i + 1,
  id,
  audience,
  school,
  efficiency,
  moves,
  initial,
}));

export const milestones = [2, 8, 32, 128];
export const recordBoost = (record) => 0.64 * share(record, 55);
export const helper = (j) => (j.take ? (j.student ? credited(j.student) : j.take.quality) * jobs[j.job - 1].efficiency : 0);

function stage(job) {
  return {
    points: 0,
    level: 0,
    beats: 0,
    stocks: structuredClone(jobs[job - 1].initial),
    idle: 0,
    live: 0,
    liveSkill: 0,
    age: 0,
    peak: 0,
  };
}

export function rehearsal(job) {
  return {
    ...stage(job),
    bestStreak: 0,
    move: jobs[job - 1].moves[0],
    record: 0,
    openings: 0,
    you: { beats: 0, points: 0 },
    helper: { beats: 0, points: 0 },
  };
}

export function publish(j, gain) {
  const r = j.rehearsal;
  r.record += gain;
  r.openings++;
  Object.assign(r, stage(j.job));
}

// Each throw belongs to one job and one beat. Changing the order in which
// other stages run, saving or inspecting a forecast cannot change the draw.
function play(j, seed, live, q) {
  const r = j.rehearsal,
    s = r.stocks,
    n = ++r.beats;
  const roll = mulberry32(seed ^ Math.imul(j.job, 8191) ^ Math.imul(r.openings, 65537) ^ n)();
  const bias = j.student?.style[0] ?? j.take.style[0];
  const turn = (n + Math.round(bias)) % 4 === 0;
  switch (j.job) {
    case 1: {
      const careful = !live || r.move === 'steady';
      const ok = roll < (careful ? 0.84 + 0.15 * q : 0.45 + 0.55 * q);
      s.streak = ok ? s.streak + 1 : 0;
      return ok ? (careful ? 0.65 : 1) * (1 + 2 * share(s.streak, 5)) : 0;
    }
    case 2: {
      const damp = live ? r.move === 'damp' : !turn;
      const stored = s.swing;
      s.swing = Math.min(6, stored + 1 + 0.3 * bias);
      if (damp) {
        s.swing *= 0.6;
        return 0.6 + stored * 0.2;
      }
      if (!turn) return 0.25;
      s.swing = 0;
      return 1 + stored * 1.4;
    }
    case 3: {
      if (s.pot && (live ? r.move === 'bank' : s.pot >= 2)) {
        const payout = s.pot;
        s.pot = 0;
        return payout;
      }
      if (roll > 0.45 + 0.5 * q) s.pot = 0;
      else s.pot = Math.min(64, s.pot ? s.pot * 2 : 1);
      return 0;
    }
    case 4: {
      const cross = live && r.move === 'cross';
      s.area = 0.72 * s.area + (cross ? 1.3 : 0.25);
      s.sharpness = 0.72 * s.sharpness + (cross ? 0.18 : 1);
      return (s.area * s.sharpness) / 3;
    }
    case 5: {
      const before = Math.min(...s.crews),
        slow = s.crews.indexOf(before);
      s.crews = s.crews.map((v, i) => {
        const extra = live && r.move === 'retime' ? (i === slow ? 1.5 : 0) : 0.3;
        return v + [0.5, 0.78, 1.03][i] + extra;
      });
      return Math.min(...s.crews) - before;
    }
    case 6: {
      // A crossing cannot use light that only arrives on this beat.
      const [a, b, c] = s.lamps,
        long = live && r.move === 'long';
      const reach = long ? (roll < q ? 1.9 : 0.3) : 1;
      const ab = Math.min(a, reach),
        bc = Math.min(b, reach),
        exit = Math.min(c, reach);
      s.lamps = [Math.min(3, a - ab + (long ? 1.6 : 1)), b + ab - bc, c + bc - exit];
      return exit;
    }
    case 7: {
      const wave = live && r.move === 'wave';
      const recruits = ((wave ? 0.56 : 0.26) * s.voices * (1 - s.voices / 100)) / (1 + s.overlap);
      s.voices = s.voices * 0.88 + recruits;
      s.overlap = wave ? 0.7 * s.overlap + 0.55 : 0.2 * s.overlap;
      return s.voices / 32 / (1 + s.overlap);
    }
    case 8: {
      const hunt = live && r.move === 'hunt';
      const match = hunt ? roll < 0.55 * q : !turn;
      s.chain = match ? Math.min(32, s.chain * (hunt ? 2.6 : 1.2)) : 1;
      return match ? s.chain : 0.2;
    }
    case 9: {
      const correct = live && r.move === 'correct';
      const worst = s.phase.indexOf(Math.max(...s.phase));
      s.phase = s.phase.map((v, i) => {
        if (correct && i === worst) return 0;
        return (v + (i + 1) * (correct ? 0.26 : 0.11)) % (2 * Math.PI);
      });
      // Four cohorts of a hundred. Split circles lose scale but drift more slowly.
      const together = s.phase.reduce((sum, v) => sum + 1 + Math.cos(v), 0) / 8;
      return (correct ? 1.8 : 1.35) * together;
    }
  }
}

export function practice(j, seed, seconds, liveQuality, pupils = 0) {
  const r = j.rehearsal,
    live = liveQuality > 0;
  const key = live ? 'live' : 'idle';
  r.age += seconds;
  r[key] += seconds;
  if (live) r.liveSkill += seconds * liveQuality;
  if (r[key] + 1e-8 < BEAT) return;
  // A live interval can straddle a beat begun at another score. The
  // overrun belongs entirely to the new performance.
  const spill = Math.max(0, r[key] - BEAT);
  const q = live ? Math.min(1, (r.liveSkill - spill * liveQuality) / BEAT) : j.student ? credited(j.student) : j.take.quality;
  r[key] = spill;
  if (live) r.liveSkill = spill * liveQuality;
  const value = play(j, seed, live, q) * (live ? q : helper(j) * (1 + 0.28 * pupils)) * (1 + 0.15 * r.level);
  r.points += value;
  r.level = milestones.filter((x) => r.points >= x).length;
  const log = live ? r.you : r.helper;
  log.beats++;
  log.points += value;
}

export function measured(log) {
  return log.beats ? log.points / (log.beats * BEAT) : null;
}
