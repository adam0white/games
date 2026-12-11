// Job and demo copy. The host can use instruction(view) and words.tips[result.tip].
export const words = {
  title: 'The bite', show: 'The Fox Ate the Moon', version: v => 'v' + v,
  storage: 'This device could not save your progress.',
  mode: 'Play', set: 'Set', setNumber: n => 'Set ' + n,
  modes: { learn: 'Learn', take: 'Take', production: 'Production', trick: 'Trick', replay: 'Replay' },
  parts: { softness: 'Softness', placement: 'Placement', close: 'Close' },
  settings: 'Settings', back: 'Go back', resume: 'Resume', pause: 'Pause',
  options: { look: 'Look', motion: 'Motion', sound: 'Sound', pace: 'Pace' },
  choices: {
    a: 'Paper', b: 'Lamplight', full: 'Full', reduced: 'Reduced', on: 'On', off: 'Off',
    standard: 'Standard', gentler: 'Gentler',
  },
  next: 'Pace changes on the next try.',
  keys: 'Hold Space or Enter. Move with arrows. Lift to close.',
  play: 'Drag to the ring. Follow it down. Lift to close.',
  controls: 'Hold Space or Enter to drag with arrows.',
  again: 'Retry', on: 'Go on', skip: 'Last bite', help: 'How to play',
  pot: n => 'Pot ' + n, bank: n => 'Bank ' + n, double: n => 'Catch for ' + n,
  banked: n => 'Banked ' + n, lost: 'Pot lost',
  risk: n => 'A tear loses ' + n,
  best: n => 'Best ' + n, total: n => n + ' / 100', count: (i, n) => i + ' / ' + n,
  catches: (n, all) => n + ' of ' + all + ' caught', band: n => 'Band ' + n,
  passed: 'Caught', failed: 'Try again', tale: 'A soft pocket behind her teeth.',
  height: ['Low', 'Middle', 'High'], weight: ['', 'Light', 'Medium', 'Heavy'],
  direction: ['Left', 'Straight', 'Right'],
  forecast: (h, x, w) => [h, x, w].join('  ·  '),
  result: (left, right) => left + ' · ' + right,
  percent: n => n + '%',
  helper: 'Your helper', bite: 'Last bite', torn: 'Torn', caught: 'Caught',
  early: 'Early', late: 'Late', wide: 'Wide', high: 'High', low: 'Low', spill: 'Slipped',
  aim: 'Drag', ready: 'Hold', down: 'Down', hold: 'Hold', lift: 'Lift', align: 'In place',
  teach: {
    ready: 'Drag the jaw to the ring.',
    paused: 'Hold to keep going.',
    lined: 'Hold the jaw in the ring.',
    down: 'Follow the ring down.',
    hold: 'Hold until the ring fills.',
    lift: 'Lift to close the jaw.',
    torn: 'The paper tore.',
    early: 'You lifted early.',
    late: 'You lifted late.',
    good: 'A gentle catch.',
    again: 'Drag for the next moon.',
    bank: 'Bank or drag for double.',
    loose: 'Lift to try the next moon.',
    helper: 'Your helper repeats your catch.',
    fragments: 'Follow the whole moon.',
    rail: 'Stay above the bar.',
    moving: 'The board moves the fox.',
    final: 'Catch the last moon.',
  },
  tips: {
    aim: 'Drag the jaw to the ring.',
    wide: 'Centre the jaw in the ring.',
    early: 'Lift when the ring fills.',
    late: 'Try lifting at the small star.',
    high: 'Follow the ring farther down.',
    low: 'Start higher in the ring.',
    fast: 'Move down more slowly.',
    slow: 'Move down a little faster.',
    still: 'Keep moving down as it lands.',
    skid: 'Move straight down as it lands.',
    match: 'Match the moon’s speed.',
    spill: 'Hold the moon in the jaw.',
  },
};

// Feedback follows the hand even when a frame straddles a change of cue.
export function signal(g) {
  const { hit, d, lift, head, cue } = g;
  if (lift !== null && lift < d.hit) return 'early';
  if (hit?.cause) return ['wide', 'high', 'low', 'early'].includes(hit.cause) ? hit.cause : 'torn';
  if (lift !== null) {
    if (g.miss) return g.miss;
    return Math.abs(lift - d.close) <= 6 ? 'caught' : lift < d.close ? 'early' : 'late';
  }
  if (g.miss) return g.miss;
  if (g.phase === 'ready') return g.requireUp ? 'lift' : g.t ? 'ready' : 'aim';
  if (cue === 'aim' && Math.abs(head.x - d.x) < d.width && Math.abs(head.y - d.y) < 0.075) return 'align';
  return cue;
}

export function instruction(g) {
  const label = signal(g), text = words.teach;
  if (g.copy) return text.helper;
  if (g.requireUp) return text.loose;
  if (g.bank) return text.bank;
  if (g.phase === 'ready' && g.t) return text.paused;
  if (g.phase === 'ready' && g.last) return g.d.final ? text.final : text.again;
  if (label === 'aim') {
    if (g.t && g.d.cue === 'fragments') return text.fragments;
    if (g.t && g.d.motion === 'slide') return text.moving;
    return text.ready;
  }
  if (label === 'caught') return text.good;
  if (label === 'align') return g.d.rail < 0.7 ? text.rail : text.lined;
  return text[label] ?? words.tips[label];
}
