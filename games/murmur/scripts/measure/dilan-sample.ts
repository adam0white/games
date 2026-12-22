/** Whole three-week policy runs through the selected edition. One process, paired seeds. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { trimRun } from '@adam0white/human-framework';
import { castMoment } from '../../src/sim/canonical-cast.ts';
import { dayStart, WAKE } from '../../src/sim/dilan-content.ts';
import { strengthsFor } from '../../src/sim/edition.ts';
import {
  anotherWeek,
  type CardView,
  canAnotherWeek,
  cardView,
  ctxOf,
  GAME_VERSION,
  newGame,
  openMoment,
  optionsOf,
  queueInput,
  runToCard,
  step,
  weekOf,
} from '../../src/sim/game.ts';
import { readDilan } from '../../src/sim/hf4-read.ts';
import { momentById } from '../../src/sim/moments.ts';
import { weekStanding } from '../../src/sim/standing.ts';
import type { Answer, GameState, NewInput } from '../../src/sim/types.ts';
import { attribution, type Counts, count, emptyCounts, trust } from './dilan-counts.ts';

const POLICIES = ['first', 'against', 'random', 'quiet', 'naive', 'contrarian', 'thoughtful'] as const;
type Policy = (typeof POLICIES)[number];

function randomChoice(seed: number) {
  let value = createHash('sha256').update(`murmur-policy/${seed}`).digest().readUInt32LE() || 1;
  return (length: number) => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return Math.floor(((value >>> 0) / 0x100000000) * length);
  };
}

const rank: Record<CardView['options'][number]['lean'], number> = {
  no: 0,
  'rather not': 1,
  later: 2,
  unknown: 3,
  'if pushed': 4,
  yes: 4,
};

function choice(
  state: GameState,
  policy: Policy,
  random: ReturnType<typeof randomChoice>,
  view: CardView | null,
): NewInput {
  if (policy === 'quiet') return { kind: 'quiet' };
  const m = openMoment(state);
  if (!m) throw Error('Missing open moment');
  const offers = optionsOf(state, m);
  const ids = offers.map(({ id }) => id);
  const first = ids[0];
  if (!first) throw Error('No offered option');
  const opposing = ids.find((id) => id !== m.pull.to) ?? first;
  const say = (option: string, insist = false): NewInput => ({ kind: 'say', option, insist });
  switch (policy) {
    case 'first':
      return say(first);
    case 'against':
      return say(opposing);
    case 'naive':
    case 'random': {
      const phrase = offers.find(
        (offer) =>
          offer.phrase &&
          state.phrases.some((known) => known.id === offer.phrase?.id) &&
          !state.stats.whispered?.includes(offer.phrase.id),
      );
      const taps = ids.map((id) => say(id));
      if (phrase) taps.push({ kind: 'say', option: phrase.id, whisper: true });
      if (policy === 'naive') return taps[random(taps.length)] ?? say(first);
      const holds = state.stats.insisted < strengths.holdsPerDay ? ids.map((id) => say(id, true)) : [];
      const moves: NewInput[] = [{ kind: 'quiet' }, ...taps, ...holds];
      return moves[random(moves.length)] ?? { kind: 'quiet' };
    }
    case 'contrarian':
    case 'thoughtful': {
      if (!view) throw Error('Expected a willingness forecast');
      const options = view.options;
      if (policy === 'contrarian') {
        const visibleRank = (option: CardView['options'][number]) => {
          if (rank[option.lean] === 4) return 2;
          if (view.holdsLeft && rank[option.pushed] === 4) return 1;
          return 0;
        };
        const ordered = [...options].sort((a, b) => visibleRank(a) - visibleRank(b));
        return say(ordered[0]?.id ?? first);
      }
      const alternatives = options.filter((o) => !o.isPull);
      const willing = alternatives.find((o) => rank[o.lean] === 4);
      if (willing) return say(willing.id);
      if (view.whisper && view.whisper.option !== view.pullTo && rank[view.whisper.lean] === 4)
        return { kind: 'say', option: view.whisper.option, whisper: true };
      const hold = view.holdsLeft && alternatives.find((o) => rank[o.pushed] === 4);
      if (hold) return say(hold.id, true);
      return say(opposing);
    }
  }
}

const accepted = (answer: Answer) => answer.verdict === 'assented' || answer.verdict === 'complied';

/**
 * Skip only empty host minute ticks. Evaluate queued scenes including autonomous ones, then let step open
 * each scene at the same boundary. The HF clock and all settling remain under the normal host.
 */
function advanceToCard(state: GameState): void {
  while (state.phase === 'day' && !state.card) {
    const id = state.queue[0];
    if (id) {
      const moment = castMoment(state, momentById(id));
      const context = ctxOf(state);
      if (!moment.when || moment.when(context)) {
        const at = typeof moment.at === 'function' ? moment.at(context) : moment.at;
        state.minute = Math.max(
          state.minute,
          dayStart(state.day) + at,
          Math.floor(readDilan(state.hf.run).at / 60_000),
        );
      }
    } else if (weekOf(state.day) === 2) {
      state.minute = Math.max(state.minute, dayStart(state.day) + WAKE);
    }
    step(state);
  }
}

async function run(seed: number, policy: Policy, strict: boolean, keepHistory: boolean, progress: boolean) {
  const state = newGame(seed, edition);
  const random = randomChoice(seed);
  const initial = trust(state);
  const weeks = [];
  const evenings: Record<number, ReturnType<typeof trust>> = {};
  let counts: Counts = emptyCounts();
  for (let turns = 0; turns < 500; turns++) {
    await setImmediate();
    if (weekly) strengths.pullMultiplier = weekly[weekOf(state.day) - 1] ?? 1;
    if (strict) runToCard(state);
    else advanceToCard(state);
    if (state.phase === 'end') {
      const final = state.final;
      if (!final) throw Error('Missing Saturday page');
      weeks.push({
        week: weekOf(state.day),
        counts,
        trust: final.hands,
        promises: {
          kept: final.strip.reduce((n, day) => n + day.kept.length, 0),
          missed: final.strip.reduce((n, day) => n + day.missed.length, 0),
        },
        ending: weekStanding(state)?.kind ?? null,
        disposition: final.sent,
        line: final.line,
        eceOffered: state.chosen['ece-13'] ?? null,
        weekThree: state.flags.w3 ?? null,
      });
      if (progress) console.log(`${policy} ${seed} through week ${weekOf(state.day)}`);
      if (!canAnotherWeek(state)) {
        if (weeks.length !== 3 || state.day !== 20) throw Error('Run ended early');
        return { seed, policy, initial, evenings, weeks };
      }
      counts = emptyCounts();
      anotherWeek(state);
    } else if (state.phase === 'evening') {
      if (!keepHistory) trimRun(state.hf.run);
      evenings[state.day] = trust(state);
      queueInput(state, { kind: 'next' });
    } else {
      const moment = openMoment(state);
      if (!moment) throw Error('Expected a card');
      const view = policy === 'thoughtful' || policy === 'contrarian' ? cardView(state) : null;
      const pick = choice(state, policy, random, view);
      queueInput(state, pick);
      const answer = state.answer;
      if (!answer || state.card) throw Error('Policy input was not applied');
      if (view && pick.kind === 'say') {
        const option = view.options.find((o) => o.id === pick.option);
        const lean = pick.whisper ? view.whisper?.lean : pick.insist ? option?.pushed : option?.lean;
        if (lean && rank[lean] === 4) {
          counts.willing++;
          if (answer.chosen !== pick.option) counts.willingLost++;
        }
      }
      count(counts, answer, attribution(answer), accepted(answer), moment.pull.to);
    }
  }
  throw Error(`Seed ${seed} did not finish`);
}

export type PolicyResult = Awaited<ReturnType<typeof run>>;

const { values, positionals } = parseArgs({
  options: {
    edition: { type: 'string', default: GAME_VERSION },
    from: { type: 'string', default: '1000' },
    seeds: { type: 'string', default: '20' },
    variant: { type: 'string', default: 'baseline' },
    shard: { type: 'string', default: '0/1' },
    strict: { type: 'boolean', default: false },
    'keep-history': { type: 'boolean', default: false },
    progress: { type: 'boolean', default: false },
    resume: { type: 'boolean', default: false },
  },
  allowPositionals: true,
});
const [directory, ...requested] = positionals;
if (!directory) throw Error('Pass the output directory, followed by any policy names to select.');
const policies = POLICIES.filter((policy) => requested.length === 0 || requested.includes(policy));
if (requested.some((policy) => !(POLICIES as readonly string[]).includes(policy)))
  throw Error('Unknown policy');

const { edition, variant } = values;
const strengths = strengthsFor(edition);
const weekly = variant === 'pull-weekly' ? [1, strengths.pullMultiplier, 1] : undefined;
if (variant === 'pull-full') strengths.pullMultiplier = 1;
else if (variant === 'tired-pull') strengths.tiredPull = 0.45;
else if (!weekly && variant !== 'baseline') throw Error('Unknown retune');
const settings = weekly ? { ...strengths, pullMultiplier: weekly } : strengths;
const from = Number(values.from);
const seeds = Number(values.seeds);
const [shard, shards] = values.shard.split('/').map(Number);
if (
  shard === undefined ||
  shards === undefined ||
  !Number.isInteger(shard) ||
  !Number.isInteger(shards) ||
  shards < 1 ||
  shards > 3 ||
  shard < 0 ||
  shard >= shards ||
  !Number.isSafeInteger(from) ||
  !Number.isInteger(seeds) ||
  seeds < 1
)
  throw Error('Invalid seed range or shard.');

const jobs = policies.map((policy) => {
  const suffix = shards === 1 ? '' : `-${shard}-of-${shards}`;
  const path = join(directory, `dilan-${variant}-${policy}${suffix}.json`);
  const policyVersion = policy === 'naive' || policy === 'random' ? 2 : 1;
  const old = values.resume && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
  if (
    old &&
    (old.edition !== edition ||
      (old.policyVersion ?? 1) !== policyVersion ||
      JSON.stringify(old.strengths) !== JSON.stringify(settings))
  )
    throw Error(`Incompatible previous results in ${path}`);
  const results: Awaited<ReturnType<typeof run>>[] = old?.results ?? [];
  return { path, policy, policyVersion, results };
});
for (let n = shard; n < seeds; n += shards) {
  for (const { path, policy, policyVersion, results } of jobs) {
    const seed = from + n;
    if (results.some((result) => result.seed === seed)) continue;
    results.push(await run(seed, policy, values.strict, values['keep-history'], values.progress));
    const content = JSON.stringify(
      { edition, variant, policyVersion, strengths: settings, results },
      null,
      2,
    );
    writeFileSync(`${path}.tmp`, `${content}\n`);
    renameSync(`${path}.tmp`, path);
  }
}
