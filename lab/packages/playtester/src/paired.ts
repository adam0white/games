/** Paired changes across two runs of simulated players. No game, HF state or event text is retained. */
import type { SessionReading } from './reading.ts';
import type { SessionTrace } from './session.ts';

const metrics = [
  'minutes',
  'engagement',
  'lullSeconds',
  'rewards',
  'bored',
  'frustrated',
  'quit',
  'win',
  'loss',
] as const;
type Metric = (typeof metrics)[number];
export type SessionMeasures = {
  persona: string;
  /** Random stream of this particular session. */
  seed: number;
  /** A returner's original game and evening. Derived seeds can collide with fresh games. */
  gameSeed: number;
  evening: number;
} & Record<Metric, number>;

export function measureSession(
  trace: SessionTrace,
  reading: SessionReading,
  gameSeed = trace.seed,
  evening = 0,
): SessionMeasures {
  return {
    persona: trace.persona,
    seed: trace.seed,
    gameSeed,
    evening,
    minutes: reading.minutes,
    engagement: reading.meanEngagement,
    lullSeconds: reading.longestLull.seconds,
    rewards: reading.rewarded.length,
    bored: Number(reading.bored.length > 0),
    frustrated: Number(reading.frustrated.length > 0),
    quit: Number(trace.ended.reason === 'quit'),
    win: Number(trace.ended.reason === 'game-over' && trace.final.outcome === 'win'),
    loss: Number(trace.ended.reason === 'game-over' && trace.final.outcome === 'loss'),
  };
}

type Change = { mean: number; increased: number; decreased: number };
export type PairChanges = {
  matched: number;
  /** All unmatched rows, including any with ambiguous keys. */
  unmatched: [number, number];
  ambiguous: [number, number];
  /** After minus before. Null when there is no overlap. Binary fields are differences in proportions. */
  change: Record<Metric, Change> | null;
};
export type PairedComparison = PairChanges & {
  personas: ({ persona: string } & PairChanges)[];
};

function group(rows: readonly SessionMeasures[]) {
  const groups = new Map<string, SessionMeasures[]>();
  for (const row of rows) {
    if (
      !row ||
      typeof row.persona !== 'string' ||
      !Number.isSafeInteger(row.seed) ||
      !Number.isSafeInteger(row.gameSeed) ||
      !Number.isSafeInteger(row.evening) ||
      row.evening < 0 ||
      !metrics.every((key) => Number.isFinite(row[key]))
    )
      throw Error('Invalid playtest session measures');
    const group = groups.get(row.persona) ?? [];
    group.push(row);
    groups.set(row.persona, group);
  }
  return groups;
}

const sessionKey = (row: SessionMeasures) => `${row.gameSeed}/${row.evening}/${row.seed}`;

function index(rows: readonly SessionMeasures[]) {
  const byKey = new Map<string, SessionMeasures | null>();
  for (const row of rows) {
    const key = sessionKey(row);
    // Duplicate seeds represent no justified one-to-one assignment. Exclude that key on both sides.
    byKey.set(key, byKey.has(key) ? null : row);
  }
  return byKey;
}

type Pair = [SessionMeasures, SessionMeasures];
function changes(pairs: Pair[], before: number, after: number, ambiguous: [number, number]): PairChanges {
  const matched = pairs.length;
  const result: PairChanges = {
    matched,
    unmatched: [before - matched, after - matched],
    ambiguous,
    change: null,
  };
  if (!matched) return result;
  const out = {} as Record<Metric, Change>;
  for (const key of metrics) {
    let delta = 0,
      increased = 0,
      decreased = 0;
    for (const [x, y] of pairs) {
      const d = y[key] - x[key];
      delta += d;
      if (d > 0) increased++;
      else if (d < 0) decreased++;
    }
    out[key] = { mean: Math.round((delta / matched) * 1e6) / 1e6 || 0, increased, decreased };
  }
  result.change = out;
  return result;
}

export function pairedChanges(
  before: readonly SessionMeasures[],
  after: readonly SessionMeasures[],
): PairedComparison {
  const a = group(before),
    b = group(after);
  const all: Pair[] = [];
  const ambiguous: [number, number] = [0, 0];
  const personas = [...new Set([...a.keys(), ...b.keys()])].sort().map((persona) => {
    const left = a.get(persona) ?? [],
      right = b.get(persona) ?? [];
    const first = index(left),
      second = index(right);
    const pairs: Pair[] = [];
    for (const key of [...first.keys()].sort()) {
      const x = first.get(key),
        y = second.get(key);
      if (x && y) {
        const pair: Pair = [x, y];
        pairs.push(pair);
        all.push(pair);
      }
    }
    const duplicates = (
      rows: SessionMeasures[],
      own: ReturnType<typeof index>,
      other: ReturnType<typeof index>,
    ) =>
      rows.filter((row) => {
        const key = sessionKey(row);
        return own.get(key) === null || other.get(key) === null;
      }).length;
    const repeated: [number, number] = [duplicates(left, first, second), duplicates(right, second, first)];
    ambiguous[0] += repeated[0];
    ambiguous[1] += repeated[1];
    return { persona, ...changes(pairs, left.length, right.length, repeated) };
  });
  return { ...changes(all, before.length, after.length, ambiguous), personas };
}

export function pairedLines(comparison: PairedComparison | null): string[] {
  if (!comparison) return ['Paired changes unavailable. Rerun both builds to record sessions.'];
  function line(name: string, { matched, unmatched, ambiguous, change }: PairChanges) {
    const count =
      `${name} · ${matched} matched, ${unmatched.join('/')} unmatched` +
      (ambiguous.some(Boolean) ? ` (includes ${ambiguous.join('/')} with duplicate keys)` : '');
    if (!change) return count;
    const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;
    const net = (c: Change) => signed(c.increased - c.decreased);
    return `${count} · ${signed(change.minutes.mean)} min, ${signed(change.engagement.mean)} engagement, ${signed(change.lullSeconds.mean)} s longest lull, ${signed(change.rewards.mean)} rewards · sessions bored ${net(change.bored)}, frustrated ${net(change.frustrated)}, quit ${net(change.quit)}, won ${net(change.win)}, lost ${net(change.loss)}`;
  }
  return [line('Paired changes', comparison), ...comparison.personas.map((p) => line(p.persona, p))];
}
