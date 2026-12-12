// Canvas, host live region, and standalone controls share the same captions.
export const words = {
  version: '0.1.0',
  name: 'The answer',
  title: 'The Fox Ate the Moon · The answer',
  choose: 'Scene',
  stage: 'Lead eight sections of the crowd',
  links: { tempo: 'Your sweep sets the town pace', pause: 'The pause before the crowd answers' },
  sources: [
    'The crowd answers your first knock',
    'When the crowd saw her',
    'When she turned the corner',
    'How far apart they saw her',
  ],
  mode: { learn: 'Learn', take: 'Take', replay: 'Helper', production: 'Song set', trick: 'Trick' },
  example: 'Earlier takes on next run',
  close: 'Close together',
  wide: 'Far apart',
  audience: 'Eight towns · 40,000 watching',
  controls: 'Options',
  back: 'Resume',
  sound: 'Sound',
  motion: 'Motion',
  pace: 'Timing on next run',
  on: 'On',
  off: 'Off',
  full: 'Full',
  reduced: 'Reduced',
  standard: 'Standard',
  gentler: 'More room',
  look: 'Look',
  a: 'Cut paper',
  b: 'Cast shadows',
  c: 'Paper in real light',
  keys: 'Hold Space or Enter to sweep. Shift makes a big wave. Lift after each call. B banks. C starts the next song.',
  assist: 'More room gives you a third longer. Two misses show one example, at most twice.',
  storage: 'Save unavailable',
  fallback: '3D unavailable · using cut paper',
  again: 'Retry',
  go: 'Go on',
  skip: 'Skip',
  bank: 'Bank',
  paused: 'Tap to resume',
  retry: 'Try again',
  pass: 'Passed',
  next: 'Next',
  watch: 'Watch',
  sweep: 'Sweep',
  lift: 'Lift',
  practice: 'Practice',
  clear: 'They answered',
  aim: 'Off the stripe',
  miss: 'No answer',
  big: 'Big wave',
  small: 'Small wave',
  early: 'Too soon',
  silent: 'No sweep',
  helper: 'Your helper',
  ready: 'Now for the show',
  offTarget: 'Two misses · Cross the lit stripe',
  missed: 'Two misses · Sweep with the light',
  exampleOnly: 'One example · The show will resume',
  line: 'Drag down through the stripe with the light.',
  hold: 'Lift after each sweep.',
  last: 'Listen to the last reply.',
  wait: 'Take your time',
  aimHigher: 'Start higher. Drag down through the stripe.',
  trick: 'Meet all three lights on the stripe.',
  risk: 'Go slow · Big waves could meet',
  grow: 'Sweep faster to draw in more voices',
  stake: 'Waves that meet lose the crowd.',
  keep: 'Bank now or tap to sing on.',
  crack: 'The crowd answers. The moon cracks.',
  story: 'The crowd knew the other half of the story.',
  end: 'The last reply',
  clash: 'Two waves met',
  lost: 'Crowd lost',
  scattered: 'The replies fell out of time',
  tip: {
    earlier: 'Start when the light reaches the diamond.',
    later: 'Start a little later. Meet the light at the stripe.',
    aim: 'Reach all eight sections. Cross the lit stripe.',
    follow: 'Match the light as it crosses the stripe.',
    clash: 'Sweep more slowly before the waves meet.',
    miss: 'Reach all eight sections to bank a song.',
    scattered: 'Start at the diamond. Meet the light at the stripe.',
    trick: 'Catch all three lights. Aim for the centre.',
  },
  parts: { landed: 'Calls landed', timing: 'Timing' },
  calls: (n, max) => n + ' / ' + max + ' calls',
  average: (ms) => ms + ' ms off on average',
  count: (hits, n) => hits + ' of ' + n + ' landed',
  song: (n, total) => 'Song ' + n + ' / ' + total,
  round: (n, hits) => 'Round ' + n + ' · ' + hits + ' of 8',
  best: (n) => 'Best ' + n,
  points: (n) => n + ' / 100',
  band: (n) => n + ' / 3 ★',
  voices: (n) => n.toLocaleString('en-US') + ' voices',
  pot: (n) => 'At risk ' + n.toFixed(1),
  paid: (n) => 'Banked ' + n.toFixed(1),
  error: (ticks) => {
    const ms = Math.round((Math.abs(ticks) * 1000) / 60);
    return ms === 0
      ? 'On time'
      : (ms >= 1000 ? (ms / 1000).toFixed(1) + ' s' : ms + ' ms') + (ticks > 0 ? ' late' : ' early');
  },
};
const W = words;
export function captions(g) {
  const prod = g.mode === 'production',
    end = g.phase === 'end';
  const learn = g.phase === 'learn',
    practice = learn || g.phase === 'reminder';
  const f = g.f;
  const active = !end && g.phase !== 'reply' && !g.bank;
  const due = practice ? g.practice % 135 >= 93 - f.travel : g.t >= f.at - f.travel;
  const feedback = g.feedback && !end && !g.bank && g.tickCount - g.feedback.tick <= 81 ? g.feedback : null;
  const hand = !active ? '' : g.hand?.sent ? W.lift : due ? W.sweep : W.watch;
  const left = g.copy
    ? W.helper
    : practice
      ? W.practice
      : prod
        ? W.song(f.song + 1, g.set.songs)
        : W.calls(g.i, g.count);
  const right = prod
    ? end
      ? W.paid(g.work)
      : W.pot(g.work)
    : g.mode === 'take'
      ? W.round(f.song + 1, g.songHits)
      : W.count(g.hits, g.count);
  let line = W.line,
    sub = '';
  if (end) {
    line = g.lost ? W[g.lost] : g.crack ? W.crack : g.mode === 'learn' ? W.ready : W.end;
    sub = g.lost ? W.lost : g.crack ? W.story : '';
  } else if (g.bank) {
    line = W.keep;
    sub = W.voices(g.recruited);
  } else if (g.phase === 'reminder') {
    line = g.reason === 'off' ? W.offTarget : W.missed;
    sub = W.exampleOnly;
  } else if (g.phase === 'reply') line = W.last;
  else if (g.hand?.sent) line = W.hold;
  else if (feedback?.word === 'again') line = W.aimHigher;
  else if (learn) sub = W.wait;
  else if (prod) {
    line = g.warning ? W.risk : W.grow;
    sub = g.warning ? W.stake : W.voices(g.recruited);
  } else if (g.mode === 'trick') line = W.trick;
  else sub = g.i === 0 ? W.audience : W.count(g.hits, g.i);
  return {
    line,
    sub,
    left,
    right,
    hand,
    next: active && g.next ? W.next : '',
    feedback: feedback ? (feedback.word === 'again' ? W.retry : W[feedback.word]) : '',
    timing: !feedback
      ? ''
      : feedback.error === null
        ? feedback.word === 'miss'
          ? W.silent
          : ''
        : W.error(feedback.error),
  };
}
