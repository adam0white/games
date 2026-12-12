// The canvas, host, accessible captions and result card use this table.
export const words = {
  title: 'The Fox Ate the Moon · Moon night',
  name: 'Moon night',
  version: '0.1.0',
  choose: 'Choose a scene',
  stage: 'Lead the lantern fox across the harbour',
  mode: { learn: 'Learn', take: 'Take', production: 'Show', replay: 'Helper', trick: 'Trick' },
  controls: 'Options',
  again: 'Retry',
  go: 'Go on',
  back: 'Resume',
  skip: 'Skip',
  bank: 'Bank',
  fallback: '3D unavailable. Using paper.',
  rule: 'The lowest part counts twice.',
  keys: 'Hold Space or Enter and steer with arrows. At a turn press 1–4 to regroup, S to split or B to bank. P pauses.',
  info: 'Two misses show one example. At most two per take, including retries.',
  motion: 'Motion',
  reduced: 'Reduced',
  full: 'Full',
  look: 'Look',
  a: 'Paper',
  b: 'Glow',
  c: 'Backstage',
  sound: 'Sound',
  on: 'On',
  off: 'Off',
  pace: 'Timing on next run',
  standard: 'Standard',
  gentler: 'More room',
  example: 'Earlier takes on next run',
  quiet: 'Small wobble',
  wide: 'Wide wobble',
  parts: { shape: 'Fox together', moon: 'Steady moon', timing: 'Last flash' },
  clear: 'Complete',
  missed: 'Missed',
  practice: 'Practice',
  hit: 'On time',
  noMove: 'No hold',
  feedback: {
    held: 'Settled',
    lit: 'Light reached',
    loose: 'Fox stretched',
    miss: 'Light missed',
    again: 'Try again',
    caught: 'Moon caught',
    missLift: 'Missed three',
    countAgain: 'Count again',
  },
  contribution: (key, n) => words.parts[key] + ' ' + Math.round(100 * n),
  error: (dt) =>
    dt === null
      ? words.noMove
      : dt === 0
        ? words.hit
        : Math.round((Math.abs(dt) * 1000) / 60) + (dt < 0 ? ' ms early' : ' ms late'),
  tip: {
    path: 'Follow every light. Hold on each star.',
    turn: 'Ease into the turns to keep the lanterns close.',
    still: 'Stop on the star until the moon settles.',
    three: 'Let go as the third ring fills.',
    split: 'Split the circle for less drift and a smaller reward.',
  },
  best: (n) => 'Best ' + n,
  paid: (n) => 'Banked ' + n.toFixed(1),
  lost: (n) => 'Lost ' + n.toFixed(1),
  stars: (n) => n + (n === 1 ? ' star' : ' stars'),
  evidence: (r) => [
    r.close + ' of ' + r.total + ' moves close',
    Math.round(100 * (1 - r.parts.moon)) + '% lost to drift or misses',
    r.mode === 'production' ? 'Across all turns' : words.error(r.release),
  ],
  score: (n, best) => n + '/100  ·  ' + words.best(best),
  unsaved: 'Storage off. Keep this tab open.',
  link: 'The chick answers your last lift',
  number: (n) => String(n),
  lights: (n, total) => n + ' / ' + total + ' lights',
  show: (n, total, work) => 'Turn ' + n + ' / ' + total + '   ·   At risk ' + work.toFixed(1),
  turn: 'Bank now or choose the next turn',
  correct: 'Tap a group to reset it. At 100% the fox breaks.',
  split: 'Split into two rings',
  risk: 'Less drift  ·  25% less per light',
  group: (i, drift) => i + 1 + '  ·  ' + Math.round(drift * 100) + '%',
  drift: 'Drift',
  one: 'One circle',
  two: 'Two rings',
  danger: 'A group is breaking away',
  reason: { lead: 'Two missed lights · Watch one move', count: 'Two missed lifts · Watch three flashes' },
  reach: 'Drag from the nose to the star. Hold there.',
  grip: 'Press the gold dot to resume.',
  wait: 'Take your time',
  lift: 'Let go now',
  release: 'Lift, then start on the gold dot.',
  lead: 'Follow the moving light to the star.',
  find: 'Drag to the star. Hold there.',
  steady: 'Hold still. Let the fox catch up.',
  holding: 'Moon steady',
  hold: 'Hold still. Let go on the third flash.',
  againHold: 'Press and hold for three flashes.',
  final: 'Last light. Hold for three flashes.',
  slow: 'Slow down. The lanterns are spreading.',
  join: '400 lanterns  ·  40 towns',
  copy: 'Your helper',
  ended: 'The show is over.',
  chick: 'The chick knows your first knock.',
  broken: 'The fox came apart.',
  count: (n) => 'Flash ' + n + ' of 3',
  flash: '1   2   3',
};

export function captions(g) {
  const w = words;
  const shown = g.feedback && g.tickCount - g.feedback.tick < 81 && !g.reason ? g.feedback : null;
  const counting = g.reason === 'count' || (g.phase === 'count' && !g.reason);
  const n = g.reason === 'count' ? [21, 60, 99].filter((t) => t <= g.demo).length : g.knocks;
  const prod = g.mode === 'production';
  const groups = prod ? g.groups.map((a, i) => w.group(i, a)) : [];
  const cap = {
    title: g.reason
      ? w.reason[g.reason]
      : g.copy
        ? w.copy
        : g.mode === 'learn'
          ? w.practice
          : prod
            ? w.show(Math.min(g.set.turns, g.turn + (g.bank ? 0 : 1)), g.set.turns, g.work)
            : w.lights(g.i, g.count),
    hint: '',
    state: '',
    feedback: shown ? w.feedback[shown.word] : '',
    time: shown ? w.error(shown.dt) : '',
  };
  if (g.bank)
    return {
      ...cap,
      crowd: w.join,
      hint: w.turn,
      state: w.correct,
      split: w.split,
      risk: w.risk,
      drift: w.drift,
      ...Object.fromEntries(groups.map((line, i) => ['group' + i, line])),
    };
  if (g.phase === 'end') return { ...cap, hint: g.hatch ? w.chick : g.lost ? w.broken : w.ended };
  if (counting) {
    const lift = n === 3 && (g.reason || g.mode === 'learn' || g.t - g.flashes[2] < g.width);
    cap.hint = lift ? w.lift : g.waiting && !g.reason ? w.againHold : w.hold;
    cap.state = w.count(n);
    cap.rings = w.flash;
  } else if (g.phase === 'ready' || g.resume) {
    cap.state = g.mode === 'learn' ? w.wait : prod && g.turn ? (g.split ? w.two : w.one) : w.join;
    cap.hint = w.reach;
  } else {
    cap.state = g.strain > 0.113 ? w.slow : g.held && g.onStar ? w.holding : w.join;
    cap.hint =
      g.mode !== 'learn' && (g.i === g.count - 1 || (prod && g.i % 4 === 3))
        ? w.final
        : g.t >= g.leg.meet
          ? g.onStar
            ? w.steady
            : w.find
          : w.lead;
  }
  if (prod && !counting) {
    cap.drift = w.drift;
    cap.groups = groups.join('   ');
    if (g.groups[g.worst] > 0.83) cap.state = w.danger;
  }
  if (g.resume && !g.reason) cap.hint = w.grip;
  if (g.blocked) cap.hint = w.release;
  return cap;
}
