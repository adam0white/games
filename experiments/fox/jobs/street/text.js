// One vocabulary for the wall, the live region and the standalone page.
export const words = {
  version: '0.1.0',
  example: 'Earlier takes on next run',
  calm: 'Quiet',
  wide: 'Wide swing',
  title: 'The Fox Ate the Moon · The street',
  name: 'The street',
  choose: 'Scene',
  stage: 'Carry the fox from lamp to lamp',
  mode: { learn: 'Learn', take: 'Take', replay: 'Helper', production: 'Street', trick: 'Trick' },
  kind: { near: 'Gap', long: 'Long gap', corner: 'Corner', crossing: 'Crossing' },
  links: {
    arrival: 'When the crowd saw her',
    corner: 'When she turned the corner',
    spread: 'How far apart they saw her',
  },
  lampLinks: [
    'Your lamp starts on this side',
    'Your lamp sets the street light size',
    'Your lamp hand moves the street lights',
  ],
  source: { swing: 'Bird → stride', reach: 'Bite → step', wobble: 'Moon → flame', delay: 'Call → lift' },
  tip: {
    start: 'Press the lamp with the ring.',
    earlier: 'Press a little earlier.',
    later: 'Let the fox reach the first mark.',
    short: 'Hold until the pin reaches the star.',
    long: 'Lift before two foxes appear.',
    pace: 'Lift as the fox reaches the star.',
    risk: 'Try moving two lamps farther apart.',
  },
  early: 'Early',
  late: 'Late',
  together: 'On time',
  missed: 'No light',
  double: 'Two foxes',
  clean: 'One fox',
  hold: 'Hold',
  lift: 'Lift',
  press: 'Press',
  dark: 'Dark',
  next: 'Next',
  bank: 'Bank',
  skip: 'Skip',
  audience: '4,000 along the street',
  first: 'Tap the lit lamp to run',
  ready: 'Press the ring to resume',
  regrip: 'Hold the ring to resume',
  run: 'Run',
  place: 'Drag lamps · longer gaps pay more',
  safe: 'Even gaps · more room',
  risk: 'Long gap · less room',
  free: 'Lift, then press the ring',
  start: 'Press the next lamp',
  wait: 'Press as the ring closes',
  steady: 'Hold until the pin reaches ★',
  release: 'Lift at the star',
  againHere: 'Tap the lit lamp to retry',
  lose: 'Lift to try again',
  move: 'Tap the lit lamp to risk it',
  square: 'Square',
  end: 'End of the street',
  lost: 'Stake lost',
  helper: 'Your helper',
  knock: 'Someone knocked back',
  count: (i, n) => i + ' / ' + n,
  ahead: (s) => 'Next · ' + s,
  stake: (v) => 'At risk ' + v.toFixed(1),
  paid: (v) => 'Banked ' + v.toFixed(1),
  pay: (v) => '×' + v.toFixed(1),
  value: (k, x) =>
    k === 'swing'
      ? '×' + x.toFixed(2)
      : k === 'wobble'
        ? Math.round(x * 100) + '%'
        : (x > 0 ? '+' : '') + Math.round((x * 1000) / 60) + ' ms',
  parts: { unbroken: 'Unbroken', single: 'Single', pace: 'Pace' },
  clear: 'Passed',
  practice: 'Try again',
  stars: (n) => n + ' / 3 ★',
  best: (n) => 'Best ' + n,
  again: 'Retry',
  go: 'Go on',
  controls: 'Options',
  back: 'Back',
  sound: 'Sound',
  look: 'Look',
  motion: 'Motion',
  pace: 'Pace next run',
  on: 'On',
  off: 'Off',
  a: 'Paper',
  b: 'Glow',
  c: 'Backstage',
  full: 'Full',
  reduced: 'Reduced',
  standard: 'Natural',
  gentler: 'Gentler',
  keys: 'Hold Space or Enter for the next lamp. Lift at the star. Up or down picks a lamp. Left or right moves it. B banks.',
  fallback: 'Paper · 3D unavailable',
};
const W = words;
export function prompt(g) {
  if (g.phase === 'end') return g.lost ? W.lost : g.answer ? W.knock : W.end;
  if (g.copy) return W.helper;
  if (g.phase === 'place') return W.place;
  if (g.bank) return W.move;
  if (g.retry) return g.blocked ? W.lose : W.againHere;
  if (g.phase === 'ready') return !g.tickCount ? W.first : g.grip ? W.regrip : W.ready;
  if (g.up !== null) return g.up < g.f.seam - 5 ? W.early : g.dark ? W.missed : g.double ? W.double : W.clean;
  if (g.grip) return g.t < g.f.seam - 2 ? W.steady : W.release;
  if (g.resetHand) return W.free;
  return g.t >= g.f.press - 2 ? W.start : W.wait;
}
function handLabel(g) {
  if (g.phase === 'place' || g.phase === 'end' || g.bank || g.retry || g.copy) return '';
  if (g.phase === 'ready') return g.grip ? W.hold : W.run;
  if (g.up !== null) return '';
  if (g.grip) return g.t >= g.f.seam - 2 ? W.lift : W.hold;
  if (g.resetHand) return W.lift;
  return g.t >= g.f.press - 2 ? W.press : W.next;
}
export function captions(g) {
  const place = g.phase === 'place',
    ended = g.phase === 'end';
  const here = place ? W.run : g.bank ? W.square : W.kind[g.f.kind];
  const ahead = place
    ? g.longest > 1.01
      ? W.risk
      : W.safe
    : !ended && g.next
      ? W.ahead(W.kind[g.next.kind])
      : '';
  const count = place ? '' : W.count(ended && g.mode === 'production' && !g.lost ? g.hits : g.i + 1, g.count);
  const status =
    g.mode === 'production'
      ? ended
        ? W.paid(g.work)
        : place
          ? W.pay(g.maxPay)
          : W.stake(g.work)
      : g.phase === 'ready' && !g.tickCount
        ? W.audience
        : W.mode[g.mode];
  const hand = handLabel(g);
  const feedback =
    !ended && !g.bank && g.feedback && (g.retry || g.tickCount - g.feedback.tick < 65)
      ? W[g.feedback.word]
      : '';
  const intro =
    !g.copy && !ended && g.intro < 180
      ? Object.keys(W.source)
          .filter((k) => k !== 'delay' || g.air.hasCall)
          .map((k) => W.source[k] + ' ' + W.value(k, g.air[k]))
      : [];
  return {
    line: prompt(g),
    offer: g.bank ? status + ' · ' + W.pay(g.f.pay) : '',
    tip: ended ? W.tip[g.tip] : '',
    here,
    ahead,
    count,
    status,
    hand,
    feedback,
    intro: intro.join(' · '),
    pay: g.mode === 'production' && !place && !ended ? W.pay(g.f.pay) : '',
    correction: g.retry ? W.tip[g.retry] : '',
    ...(place
      ? {
          left: W.pay(g.pays[0]),
          mid: W.pay(g.pays[1]),
          right: W.pay(g.pays[2]),
        }
      : {}),
  };
}
