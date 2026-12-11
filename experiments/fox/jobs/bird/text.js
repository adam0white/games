export const words = {
  title: 'The Fox Ate the Moon · The bird',
  name: 'The bird',
  mode: { learn: 'Learn', take: 'Take', production: 'Production', trick: 'Trick', replay: 'Replay' },
  choose: 'Choose a scene',
  controls: 'Options',
  back: 'Back',
  again: 'Retry',
  go: 'Go on',
  skip: 'Skip',
  bank: 'Bank',
  start: 'Drag the rod with the ring',
  resume: 'Drag to carry on',
  keys: 'Hold Space or Enter · Move with ← → · Lift to peck',
  stage: 'Drag the rod left or right. Lift to peck. Drag again to land.',
  look: 'Light',
  a: 'Amber',
  b: 'Lantern',
  motion: 'Motion',
  full: 'Full',
  reduced: 'Reduced',
  sound: 'Sound',
  off: 'Off',
  on: 'On',
  pace: 'Pace',
  standard: 'Standard',
  gentler: 'Gentler',
  push: 'Move the rod with the ring',
  backPull: 'Pull back to slow the bird',
  catch: 'Drag again to land',
  lift: 'Lift to peck!',
  soon: 'Lift as the moon lights up',
  grip: 'Hold the rod again',
  rest: 'Hold over the perch',
  soft: 'Soft landing',
  wide: 'Too far',
  beat: 'On the beat',
  early: 'Early',
  late: 'Late',
  miss: 'Missed peck',
  wider: 'Swing farther',
  cloth: 'Caught',
  burst: 'Burst!',
  gap: 'Swing through the gap',
  store: 'Star saves swing · Line stops',
  loaded: 'Keep the swing for the gap',
  bankOrFly: 'Bank or drag to fly',
  carry: 'Swing saved',
  workNow: (n) => n.toFixed(1) + ' earned',
  noSwing: 'At rest',
  helper: 'Your helper',
  home: 'The moon follows the bird home',
  finish: 'End of the flight',
  clear: 'Landed',
  practice: 'Try another flight',
  best: (n) => 'Best ' + n,
  count: (i, n) => i + ' / ' + n,
  work: (n) => 'Banked ' + n.toFixed(1),
  burstCount: (n) => (n === 1 ? '1 burst' : n + ' bursts'),
  pumps: (n) => (n === 1 ? '1 push' : n + ' pushes'),
  stars: (n) => (n === 1 ? '1 star' : n + ' stars'),
  trick: 'One full swing. Land softly.',
  landing: 'Landing',
  rhythm: 'Rhythm',
  economy: 'Economy',
  tip: {
    wider: 'Try a longer first push.',
    earlier: 'Lift a third of a second earlier.',
    later: 'Let the ring close before you lift.',
    peck: 'Lift as the ring touches the moon.',
    pumps: 'Push once, then pull back once.',
    soft: 'Slow the bird before the perch.',
  },
};

// Use the same short prompts in the demo, on the cloth and for speech.
export function prompt(g) {
  const w = words,
    { f, t } = g;
  if (g.phase === 'end') return g.copy && g.hits ? w.home : w.finish;
  if (g.copy) return w.helper;
  if (g.wait === 'lift' && !g.grip) return w.grip;
  if (g.wait) return g.wait === 'bank' ? w.bankOrFly : w[g.wait];
  if (g.phase === 'ready') return t ? w.resume : g.mode === 'trick' ? w.trick : w.start;
  if (g.bank) return w.bankOrFly;
  if (g.seated) return g.feedback?.word === 'miss' ? w.miss : w.soft;
  if (f.peck && !g.struck && t >= f.beat - 76 && t <= f.beat + 48) return t >= f.beat - 5 ? w.lift : w.soon;
  if (g.struck && !g.grip && t <= f.land) return w.catch;
  if (g.keep && t > f.land * 0.78) return w.store;
  if (f.gate && t < f.beat - 76) return g.stored ? w.loaded : w.gap;
  if (t < f.land * 0.32) return w.push;
  if (t < f.land * 0.76) return w.backPull;
  return w.rest;
}
