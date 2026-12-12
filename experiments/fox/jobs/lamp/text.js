import { words as host } from '../../text.js';

export const words = {
  name: 'The lamp',
  title: 'The Fox Ate the Moon · The lamp',
  version: '0.1.0',
  select: 'Choose a scene',
  stage: 'Move the lamp',
  options: 'Options',
  back: 'Back',
  mode: { learn: 'Learn', take: 'Take', production: 'Show', trick: 'Trick', replay: 'Replay' },
  look: 'Look',
  a: 'Paper',
  b: 'Cloth',
  c: 'Backstage',
  sound: 'Sound',
  on: 'On',
  off: 'Off',
  motion: 'Motion',
  full: 'Full',
  reduced: 'Reduced',
  pace: 'Pace for next scene',
  standard: 'Standard',
  gentler: 'Gentler',
  again: 'Retry',
  go: 'Go on',
  bank: 'Bank',
  skip: 'Skip',
  keys: 'Hold Space or Enter. Steer with the arrows. Release, then press again to bank.',
  earlier: 'Earlier takes for next scene',
  calm: 'Steady',
  rough: 'Shaky',
  fallback: 'Backstage unavailable. Using paper.',
  join: (list) => list.filter(Boolean).join(' · '),
  won: 'Lit',
  miss: 'Missed',
  framing: 'Framing',
  sharpness: 'Sharpness',
  flow: 'Flow',
  stars: (n) => (n === 1 ? '1 star' : n + ' stars'),
  best: (n) => 'Best ' + n,
  banked: (n) => 'Banked ' + n.toFixed(1),
  stake: (n) => 'At risk ' + n.toFixed(1),
  number: (i, n) => i + ' / ' + n,
  next: (name) => 'Next · ' + name,
  link: {
    ...host.links,
    sideRest: 'Your lamp starts on this side',
    distance: 'Your lamp sets the street light size',
    shake: 'Your lamp hand moves the street lights',
  },
  moon: 'Moon',
  bird: 'Crossing',
  bite: 'Bite',
  near: 'Bigger',
  far: 'Sharper',
  early: 'Early',
  late: 'Late',
  sharp: 'Sharp',
  soft: 'Too close',
  lost: 'Off frame',
  muddle: 'Overlap',
  together: 'Both lit',
  solo: 'Moon lit',
  grip: 'Drag the lamp to the ring',
  resume: 'Drag to continue',
  up: 'Slide up to grow the moon',
  down: 'Slide down to sharpen the bite',
  track: 'Keep the lamp in the ring',
  crossing: 'Keep a gap under the bird',
  safe: 'Hold the moon or light both',
  bankNow: 'Bank or drag on',
  move: 'Move to the next ring',
  copied: 'Your helper follows your hand',
  trick: 'Light one clean crossing',
  done: 'Curtain',
  lostStake: 'Stake lost',
  room: '250 seats',
  lamp: 'Nan’s lamp',
  rent: 'Season’s rent',
  origins: (h) => [
    'Sway ' + Math.round(h.amplitude * 100) + '%',
    'Swing ×' + h.swing.toFixed(2),
    'Dip ' +
      Math.round(100 * h.give) +
      '%' +
      (h.side
        ? ' ' +
          (h.side < 0 ? '←' : '→') +
          (Math.abs(h.side) < 0.01 ? '<1' : Math.round(Math.abs(h.side) * 100)) +
          '%'
        : ''),
  ],
  both: 'Both',
  one: 'Moon',
  cue: { moon: 'Big moon', bird: 'Bird over moon', bite: 'Sharp bite' },
  tips: {
    framing: 'Follow the ring through the whole picture.',
    sharpness: 'Slide down until the edge clears.',
    flow: 'Slide in one sweep between rings.',
    late: 'Start moving before the knock.',
    early: 'Slow down as you reach the ring.',
    muddle: 'Slide down to separate the shadows.',
    safe: 'Hold the lower ring for a safer show.',
    closer: 'Slide up to fill the frame.',
    perfect: 'Keep the same gap through the turn.',
  },
};

export function captions(g) {
  const w = words,
    { p, t } = g;
  const feedback = g.feedback && g.tickCount - g.feedback.tick < 53 ? w[g.feedback.word] : '';
  let line;
  if (g.phase === 'end') line = g.failed ? w.lostStake : w.done;
  else if (g.copy) line = w.copied;
  else if (g.bank) line = w.bankNow;
  else if (g.phase === 'ready') line = g.tickCount ? w.resume : p.production ? w.safe : w.grip;
  else if (g.light.gap < 0) line = w.tips.muddle;
  else if (p.production) line = w.safe;
  else if (g.wait || p.learn)
    line =
      p.kind === 'moon' && g.hand.y > g.lead.y + 0.04
        ? w.up
        : p.kind === 'bite' && g.hand.y < g.lead.y - 0.04
          ? w.down
          : p.kind === 'bird'
            ? w.crossing
            : w.track;
  else if (g.mode === 'trick') line = w.trick;
  else line = t < p.open ? w.move : p.kind === 'bird' ? w.crossing : w.track;
  return {
    line,
    feedback,
    cue: w.cue[p.kind],
    tag: w.number(g.i + 1, g.count),
    status: p.production
      ? g.phase === 'end'
        ? w.banked(g.work)
        : w.stake(g.work)
      : p.learn && !g.i
        ? w.lamp
        : g.mode === 'take' && g.i >= g.count - 3
          ? w.rent
          : w.room,
    near: w.near,
    far: w.far,
    next: g.next ? w.next(w[g.next.kind]) : '',
    choice: p.production ? w.both + ' · ' + w.one : '',
    origin: (g.thread?.age ?? g.intro) < 180 && !g.copy ? w.origins(g.crew).join(' · ') : '',
  };
}
