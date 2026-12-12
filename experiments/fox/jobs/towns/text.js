// Every caption has one source for the cloth, the host and the demo.
export const words = {
  title: 'The Fox Ate the Moon · One night everywhere',
  name: 'One night everywhere',
  version: '0.1.0',
  stage: 'Tap a town as its fox reaches the star.',
  choose: 'Choose a scene',
  controls: 'Options',
  mode: { learn: 'Learn', take: 'Take', production: 'Show', trick: 'Trick', replay: 'Helper' },
  back: 'Back',
  again: 'Retry',
  go: 'Go on',
  skip: 'Skip',
  bank: 'Bank',
  resume: 'Resume',
  keys: 'Left or right taps that town. Space or Enter taps the single star. B banks. P pauses.',
  motion: 'Motion',
  full: 'Full',
  reduced: 'Reduced',
  sound: 'Sound',
  on: 'On',
  off: 'Off',
  pace: 'Timing on next run',
  standard: 'Natural',
  gentler: 'More room',
  look: 'Look',
  a: 'Paper',
  b: 'Glow',
  c: 'Backstage',
  example: 'Earlier takes on next run',
  quiet: 'Quiet steps',
  quick: 'Quick steps',
  fallback: 'Paper · 3D unavailable',
  savedOff: 'Save unavailable',
  links: { exitX: 'Where the fox enters', exitY: 'How high she enters', exitSpeed: 'How fast she enters' },
  source: {
    answer: 'Your sweep sets the town pace',
    pause: 'The pause before the crowd answers',
    tempo: 'Bird rhythm',
    offset: 'Call timing',
    arrival: 'When the crowd saw her',
    corner: 'When she turned the corner',
    spread: 'How far apart they saw her',
  },
  tip: {
    safe: 'Try the single star. The double star needs a closer match.',
    earlier: 'Tap a little sooner, just before she reaches the star.',
    later: 'Let her reach the star before you tap.',
    star: 'Watch the lower pictures. Tap the town with the star.',
    smooth: 'Match her stride as the ring closes.',
    learned: 'Keep one fox running through nine towns.',
    lost: 'A missed switch breaks the chain.',
  },
  parts: { pieces: 'Story pieces', continuity: 'Smooth switches' },
  clear: 'Passed',
  rough: 'Rough take',
  learned: 'Ready for the show',
  broken: 'Chain broken',
  stars: (n) => '★ ' + n,
  earned: (n) => 'Banked ' + n.toFixed(1),
  best: (n) => 'Best ' + n,
  outOf: (n) => n + ' / 100',
  count: (n, d) => n + ' / ' + d,
  finalTap: (when) => ' · Last tap ' + when,
  howMany: (n, d, ms) => n + ' of ' + d + ' matched' + (n ? ' · ' + ms + ' ms off on average' : ''),
  start: 'Tap to start',
  startTrick: 'Tap to start · Match three in a row',
  startShow: 'Tap to start · Keep the chain going',
  hold: 'Take your time. Tap the starred town.',
  wait: 'Watch her reach the star.',
  tap: 'Tap',
  watch: 'Watch',
  closed: 'Late',
  helper: 'Your helper runs the show',
  practice: 'Practice',
  repeat: 'Two misses · Try one practice tap',
  other: 'Two misses · Look for the star',
  together: 'Tap the town as she reaches the star.',
  rare: 'Double star pays more. Tap right on time.',
  loop: 'Match the star to grow your chain.',
  bankNow: 'Bank now or keep the chain going.',
  end: 'Forty towns kept pieces of the ending.',
  crowd: '2 million watching',
  live: (name) => 'Live · ' + name,
  found: (n) => 'Story pieces  ' + n + ' / 9',
  lesson: (n) => 'Practice  ' + n + ' / 2',
  chain: (v) => 'Chain  ×' + v.toFixed(2),
  stake: (n) => n.toFixed(1) + ' points',
  next: (n) => 'Match ' + n + ' of 3',
  step: (n, d) => 'Switch ' + n + ' / ' + d,
  near: 'Loop  ×1.06',
  far: 'Far  ×1.85',
  opposite: 'Other way',
  won: (name) => '+ ' + name,
  missed: (name) => '− ' + name,
  towns: [
    'Thorn',
    'Reeds',
    'Bell Hill',
    'Fenn',
    'Old Bay',
    'Aster',
    'Pear Isle',
    'Sedge',
    'Gill',
    'Low Tide',
    'Willow',
    'Kite',
    'Brook',
    'Mica',
    'Pine End',
    'Clove',
    'Nettle',
    'Saltwick',
    'Fern',
    'Ochre',
    'Rush',
    'Barley',
    'Pale Rock',
    'Cleft',
    'Spool',
    'Crane',
    'East Hook',
    'Dune',
    'Shell',
    'Briar',
    'Rook',
    'Low Arch',
    'Ash Quay',
    'Hush',
    'Rain Hill',
    'Hollow',
    'Cove',
    'Heel',
    'Lime',
    'Sea Glass',
  ],
  pieces: [
    'A feather',
    'A peck',
    'A tap',
    'An ear turns',
    'A soft jaw',
    'A warm nest',
    'A thin crack',
    'A tiny beak',
    'A heartbeat',
  ],
  trickPieces: [6, 7, 8],
  feedback: {
    wrong: 'Other town',
    miss: 'No tap',
    hit: 'Matched',
    lostFar: 'Too far off',
    outside: 'Missed',
    early: 'Too soon',
  },
  timing: (dt) => {
    const n = Math.round((1000 * Math.abs(dt)) / 60);
    return n === 0
      ? 'On time'
      : (n < 1000 ? n + ' ms' : (n / 1000).toFixed(1) + ' s') + (dt < 0 ? ' early' : ' late');
  },
  assist: 'More room widens timing by a third. Two misses show one example, up to twice.',
  intro: (a) =>
    'Bird ' +
    a.tempo.toFixed(2) +
    '/s · Call ' +
    Math.round((a.offset * 1000) / 60) +
    ' ms · Street ' +
    Math.round((a.arrival * 1000) / 60) +
    ' ms',
};

const W = words;
function prompt(g) {
  if (g.phase === 'end')
    return g.lost
      ? W.broken
      : g.mode === 'learn'
        ? W.learned
        : g.copy
          ? W.helper
          : g.mode === 'production'
            ? W.earned(g.work)
            : g.passed
              ? W.end
              : W.mode[g.mode];
  if (g.phase === 'ready')
    return g.mode === 'trick' ? W.startTrick : g.mode === 'production' ? W.startShow : W.start;
  if (g.copy) return W.helper;
  if (g.lesson) return g.lesson.reason === 'wrong' ? W.other : W.repeat;
  if (g.mode === 'learn') return g.ready ? W.hold : W.wait;
  if (g.mode === 'production') return g.bank ? W.bankNow : g.offer.rare ? W.rare : W.loop;
  return W.together;
}
export function pieceAt(g, i) {
  return g.mode === 'trick' ? W.trickPieces[i] : i;
}
export function captions(g) {
  const end = g.phase === 'end',
    prod = g.mode === 'production',
    learn = g.mode === 'learn',
    trick = g.mode === 'trick';
  const f = g.feedback;
  const count = g.pieces.filter(Boolean).length;
  const found = g.pieces.length > 0 && (end || g.tickCount - g.last.tick < 110) && (!prod || g.i % 3 === 0);
  const index = pieceAt(g, found ? g.pieces.length - 1 : g.piece);
  const piece = W.pieces[index];
  const tile = (side) => {
    if (end) return '';
    const a = g.offer.films[side];
    if (!a.match) return prod ? W.opposite : '';
    const sign = g.open[side] ? W.tap : g.ready ? W.closed : W.watch;
    return prod ? (a.far ? W.far : W.near) + ' · ' + sign : sign;
  };
  return {
    line: prompt(g),
    live: W.live(W.towns[g.live.id]),
    status: prod
      ? W.chain(g.chain)
      : learn
        ? W.lesson(g.hits)
        : trick
          ? W.step(Math.min(g.i + 1, 3), 3)
          : W.crowd,
    count: prod ? W.stake(g.work) : learn ? W.practice : trick ? W.count(g.hits, 3) : W.found(count),
    piece: found ? (g.pieces.at(-1) ? W.won(piece) : W.missed(piece)) : piece,
    left: W.towns[g.tiles[0].id],
    right: W.towns[g.tiles[1].id],
    leftCue: tile(0),
    rightCue: tile(1),
    feedback: f ? W.feedback[f.kind] : '',
    timing: f && f.dt !== null ? W.timing(f.dt) : '',
    intro: g.phase === 'ready' ? W.intro(g.air) : '',
    bank: g.bank ? W.bankNow : '',
    next: prod && !end ? W.next((g.i % 3) + 1) : '',
  };
}
