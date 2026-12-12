import { names, pull } from './score.js';

const arrow = ['↑', '←', '→', '↓'];
const crew = ['Moon', 'Bird', 'Fox', 'Drum'];
const how = ['up', 'left', 'right', 'down'];
const ms = (n) => Math.round((Math.abs(n) * 1000) / 60) + ' ms';
const signed = (n) => (n < 0 ? '−' : n > 0 ? '+' : '') + ms(n);
const seconds = (n) => (n / 60).toFixed(2) + ' s';

export const words = {
  title: 'The Fox Ate the Moon · The Call',
  name: 'The Call',
  choose: 'Choose a scene',
  controls: 'Options',
  back: 'Back',
  stage: 'Call the four crews. Flick anywhere as each star meets its ring.',
  build: '0.1.0',
  bank: 'Bank',
  skip: 'Skip',
  again: 'Retry',
  go: 'Go on',
  mode: { learn: 'Learn', take: 'Take', production: 'Show', trick: 'Trick', replay: 'Replay' },
  keys: 'Arrows call. Use Shift or WASD for long calls. Space starts or banks. P pauses.',
  sound: 'Sound',
  on: 'On',
  off: 'Off',
  motion: 'Motion',
  full: 'Full',
  reduced: 'Reduced',
  pace: 'Pace on next run',
  standard: 'Natural',
  gentler: 'Gentler',
  look: 'Look',
  a: 'Cut paper',
  b: 'Cast shadows',
  c: 'Paper in real light',
  example: 'Earlier takes on next run',
  steady: 'On time',
  late: 'Late',
  early: 'Early',
  links: {
    moon: 'Your release sets Moon’s delay',
    bird: 'Your pecks set Bird’s delay',
    fox: 'Your catch sets Fox’s delay',
    drum: 'Your knock sets Drum’s delay',
    lift: 'Call → lift',
    lead: 'Your early call shifts the crowd’s reply',
    offset: 'Call timing',
  },
  crew,
  arrow,
  helpers: ['Nell', 'Pip', 'Moss', 'Kit'],
  intro: (s, k, d) =>
    [
      'Drop ' + signed(s.release),
      'Pecks ' + s.tempo.toFixed(2) + '/s',
      'Catch ' + signed(s.reach),
      'Knock ' + signed(s.knock),
    ][k] +
    ' → ' +
    seconds(d),
  scenes: ['Moon rises', 'Bird pecks', 'Fox runs', 'The bite', 'Fox listens'],
  hall: '900 seats · The critic is here',
  heard: 'Fox hears the knock, too.',
  paceAt: (n, cap) => n + ' beats/min · ' + crew[cap] + ' sets the pace',
  buffer: (n) => 'Room ' + ms(n),
  change: (g, c) =>
    ({
      drop: 'Pace dropped ' + c.previous + ' → ' + g.bpm,
      raised: crew[c.lane] + ' can go faster',
      room: 'Room for all ' + ms(g.safety),
      kept: 'Pace held · ' + W.work(g.work),
    })[c.word],
  count: (i, n) => i + ' / ' + n,
  cue: (k, s) => crew[k] + ' ' + arrow[k] + ' · ' + seconds(s),
  after: (k) => 'Next ' + crew[k] + ' ' + arrow[k],
  work: (n) => Math.floor(n) + ' points',
  clear: 'Passed',
  practice: 'Try again',
  stars: (n) => '★ ' + n,
  entrances: 'Entrances',
  together: 'Together',
  calm: 'Calm',
  best: (n) => 'Best ' + n,
  start: 'Tap to start · Flick as stars meet rings',
  resume: 'Tap to resume',
  trick: 'One beat · Bring all four in together',
  bankOrPlay: (stake) => 'Bank or risk ' + stake.toFixed(1) + ' · Tap to play on',
  helper: 'Your helper repeats your calls',
  now: (k) => 'Flick ' + how[k] + ' for ' + crew[k],
  long: (k) => 'Flick farther ' + how[k] + ' to catch up',
  guide: (k) => 'Flick ' + how[k] + ' as the star meets the ring',
  pair: 'One beat · Flick in ring order',
  spend: (k) => arrow[k] + ' Long for speed · Short for room',
  lift: 'Together to raise the pace',
  margin: 'Together to gain more room',
  lost: 'Missed the chance · Keep calling',
  lateHint: 'Late? A longer flick calls faster.',
  end: 'Curtain',
  beat: 'Beat',
  spread: (n) => 'Apart by ' + ms(n),
  feedback: {
    early: 'Early',
    late: 'Late',
    good: 'On time',
    firm: 'Long',
    again: 'Already called',
    missing: 'Missed',
    wrong: 'Other way',
    longer: 'Flick farther',
  },
  tip: {
    once: 'Flick once for each star.',
    earlier: 'Start the flick before the star reaches the ring.',
    later: 'Let the star reach the ring before you lift.',
    missing: 'Call the crew with the farthest ring first.',
    margin: 'Use a short first flick for more room.',
    together: 'For one beat, call the slowest crew first.',
    firm: 'When a star slips past, flick farther.',
  },
};
const W = words;
export function prompt(g) {
  if (g.phase === 'end') return g.scene === 4 && g.hits ? W.heard : W.end;
  if (g.copy) return W.helper;
  if (g.bank) return W.bankOrPlay(g.stake);
  if (g.phase === 'ready') return g.tickCount ? W.resume : W.start;
  const n = g.next;
  if (n?.force) return W.long(n.lane);
  if (n?.attention) return W.spend(n.lane);
  if (g.wait !== null) return W.now(g.wait);
  if (!n) return W[g.choice] ?? (g.mode === 'trick' ? W.trick : W.pair);
  if (n.at < g.tickCount - 3 && n.at + pull >= g.tickCount - 6) return W.long(n.lane);
  if (g.mode === 'learn' && n.joint && n.when - g.tickCount > 85) return W.pair;
  return W.guide(n.lane);
}

// All visible labels have an equivalent in this object for the host's
// live region. Avoid a running millisecond countdown in that region.
export function captions(g) {
  const intro = !g.copy && (g.thread?.age ?? g.age) < 180 && !g.bank;
  const n = g.next,
    t = g.tickCount;
  const next = g.calls.filter((c) => !c.answer && n && c.at > n.when).sort((a, b) => a.at - b.at)[0];
  const prod = g.mode === 'production';
  const active = g.phase !== 'end';
  const f = g.feedback;
  const feedback =
    f && t - f.tick < 49 && active && !g.copy
      ? [crew[f.lane], W.feedback[f.word], Math.abs(f.error) > 4 ? ms(f.error) : '']
          .filter(Boolean)
          .join(' · ')
      : '';
  const joint = g.joint && t - g.joint.tick < 68 && g.joint.spread !== null;
  const change = prod && g.change && t - g.change.tick < 95;
  const tip = g.bank
    ? W.work(g.work)
    : g.mode === 'trick'
      ? W.trick
      : prod
        ? W.paceAt(g.bpm, g.slow)
        : g.mode === 'take'
          ? W.scenes[g.scene]
          : W.mode[g.mode];
  const result = {
    tag: tip,
    count: W.count(Math.min(g.total, g.beats[0].index + 1 + g.beats.filter((b) => b.judged).length), g.total),
    line: prompt(g),
    feedback,
    status:
      g.bank || g.copy
        ? W.scenes[g.scene]
        : change
          ? W.change(g, g.change)
          : prod
            ? W.buffer(g.safety)
            : joint
              ? W.spread(g.joint.spread)
              : g.phase === 'ready'
                ? W.hall
                : next
                  ? W.after(next.lane)
                  : W.lateHint,
    cue: n
      ? W.cue(
          n.lane,
          n.delay - (n.force || (g.holding && Math.hypot(g.hand[2], g.hand[3]) >= 132) ? pull : 0)
        )
      : W.beat,
  };
  for (const [k, name] of names.entries()) {
    result[name] = arrow[k] + ' ' + crew[k];
    if (intro) {
      result['source' + k] = W.intro(g.sources, k, g.delays[k]);
      result['helper' + k] = W.helpers[k];
    }
  }
  return result;
}
