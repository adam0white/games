/** Run the live decision engine on the same edition, seeds and policies as the Dilan design. */
import { parseArgs } from 'node:util';
import { forkRun } from '@adam0white/human-framework';
import { hasWillingness, trustBand } from '../src/sim/edition.ts';
import {
  anotherWeek,
  type CardView,
  canAnotherWeek,
  cardView,
  newGame,
  nextCardAt,
  openMoment,
  optionsOf,
  queueInput,
  runToCard,
  trustOf,
  weekdayOf,
  weekOf,
} from '../src/sim/game.ts';
import { peopleKept, SLIPPED_SHARE, weekStanding } from '../src/sim/standing.ts';
import type { Answer, GameState, NewInput } from '../src/sim/types.ts';

const SEEDS = [1000, 1001, 1002, 1003];
const POLICIES = [
  'first',
  'last',
  'hold-monday',
  'willing',
  'silent',
  'pull',
  'random',
  'whisper',
  'random-whisper',
] as const;
type Policy = (typeof POLICIES)[number];
type Choices = Pick<CardView, 'pullTo' | 'whisper'> & {
  options: Pick<CardView['options'][number], 'id' | 'isPull' | 'lean' | 'pushed'>[];
};

function randomChoice(seed: number) {
  let value = seed;
  // Neighbouring seeds give almost the same first number, so mix the seed before the first draw.
  for (let n = 0; n < 4; n++) value = (Math.imul(value ^ (value >>> 15), 1664525) + 1013904223) >>> 0;
  return (length: number) => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return Math.floor((value / 0x100000000) * length);
  };
}

const lands = (lean: string) => lean === 'yes' || lean === 'if pushed';
const heard = (answer: Answer | null) => answer?.verdict === 'assented' || answer?.verdict === 'complied';

function decision(
  s: GameState,
  card: Choices,
  policy: Policy,
  random: ReturnType<typeof randomChoice>,
): NewInput {
  const reasonable = card.options.filter((option) => !option.isPull);
  const first = reasonable[0] ?? card.options[0];
  if (!first) throw Error('Card has no options');
  switch (policy) {
    case 'silent':
      return { kind: 'quiet' };
    case 'pull':
      return { kind: 'say', option: card.pullTo };
    case 'random':
    case 'random-whisper': {
      // Sample uniformly from all offered taps and the quiet button.
      const option = card.options[random(card.options.length + 1)];
      return option ? { kind: 'say', option: option.id } : { kind: 'quiet' };
    }
    case 'last':
      return { kind: 'say', option: reasonable.at(-1)?.id ?? first.id };
    case 'hold-monday':
      return { kind: 'say', option: first.id, insist: weekdayOf(s.day) === 1 };
    case 'willing': {
      const tap = reasonable.find((option) => lands(option.lean));
      if (tap) return { kind: 'say', option: tap.id };
      const held = reasonable.find((option) => lands(option.pushed));
      return { kind: 'say', option: (held ?? first).id, insist: Boolean(held && s.stats.insisted < 2) };
    }
    case 'first':
    case 'whisper':
      return { kind: 'say', option: first.id };
  }
}

function choices(s: GameState, policy: Policy): Choices | null {
  if (
    policy === 'willing' ||
    policy.endsWith('whisper') ||
    (policy === 'first' && s.day <= 6 && hasWillingness(s.version))
  )
    return cardView(s);
  const moment = openMoment(s);
  if (!moment) return null;
  return {
    pullTo: moment.pull.to,
    options: optionsOf(s, moment).map(({ id }) => ({
      id,
      isPull: id === moment.pull.to,
      lean: 'unknown',
      pushed: 'unknown',
    })),
  };
}

function dayResult() {
  return { tried: 0, heard: 0, possible: 0, options: 0, holds: 0 };
}

function standing(s: GameState) {
  const strip = s.final?.strip ?? [];
  const kept = strip.reduce((n, day) => n + day.kept.length, 0);
  const total = strip.reduce((n, day) => n + day.kept.length + day.missed.length, 0);
  const byPromises = kept / total > SLIPPED_SHARE;
  const people = peopleKept(s);
  return {
    kept,
    total,
    people,
    byPromises,
    verdict: weekStanding(s)?.kind,
    byTwo: byPromises && people.length >= 2,
    byThree: byPromises && people.length >= 3,
  };
}

const whisperResult = () => ({ tried: 0, tap: 0, whisper: 0, gained: 0, lost: 0 });

function ordinaryTapLands(s: GameState, option: string): boolean {
  const { hf, ...host } = s;
  const { run, ...bridge } = hf;
  const ordinary = { ...host, hf: { ...bridge, run: forkRun(run) } };
  queueInput(ordinary, { kind: 'say', option });
  return heard(ordinary.answer);
}

function measure(seed: number, edition: string, policy: Policy, lastWeek: number, progress: boolean) {
  const days: Record<number, ReturnType<typeof dayResult>> = {};
  const weeks: Record<number, ReturnType<typeof standing> & { trust: number }> = {};
  const s = newGame(seed, edition);
  const random = randomChoice(seed);
  const whispers: Record<number, Record<string, ReturnType<typeof whisperResult>>> = {};
  for (let n = 0; n < 400; n++) {
    // Inputs in this harness apply immediately. Skip idle host minutes up to the next opening.
    // runToCard still opens the card, lives through the skipped time in HF, and closes each day.
    const next = nextCardAt(s);
    if (next !== null) s.minute = Math.max(s.minute, next);
    runToCard(s);
    if (s.phase === 'end') {
      const week = weekOf(s.day);
      weeks[week] = { ...standing(s), trust: trustOf(s, 'you') };
      const result = { seed, edition, policy, days, weeks, whispers };
      if (progress && week < lastWeek) console.error(JSON.stringify({ checkpoint: week, ...result }));
      if (week === lastWeek) return result;
      if (!canAnotherWeek(s)) break;
      anotherWeek(s);
    } else if (s.phase === 'evening') queueInput(s, { kind: 'next' });
    else {
      const card = choices(s, policy);
      if (!card) throw Error(`No card or evening on day ${s.day}`);
      const day = days[s.day] ?? dayResult();
      days[s.day] = day;
      const reasonable = card.options.filter((option) => !option.isPull);
      day.possible += reasonable.filter((option) => lands(option.lean)).length;
      day.options += reasonable.filter((option) => option.lean !== 'unknown').length;
      const chosen = decision(s, card, policy, random);
      const input: NewInput =
        policy.endsWith('whisper') && card.whisper
          ? { kind: 'say', option: card.whisper.option, whisper: true }
          : chosen;
      if (policy.endsWith('whisper') && card.whisper) {
        const week = weekOf(s.day);
        whispers[week] ??= {};
        const buckets = whispers[week];
        const band = trustBand(trustOf(s, 'you'));
        buckets[band] ??= whisperResult();
        const result = buckets[band];
        const wouldTap = ordinaryTapLands(s, card.whisper.option);
        queueInput(s, input);
        const didWhisper = heard(s.answer);
        result.tried++;
        result.tap += Number(wouldTap);
        result.whisper += Number(didWhisper);
        result.gained += Number(!wouldTap && didWhisper);
        result.lost += Number(wouldTap && !didWhisper);
      } else queueInput(s, input);
      day.tried += Number(input.kind === 'say');
      day.heard += Number(heard(s.answer));
      day.holds = s.stats.insisted;
    }
  }
  throw Error(`${edition} on seed ${seed}, ${policy}, ended at ${s.day}/${s.phase} before week ${lastWeek}`);
}

const { values } = parseArgs({
  options: {
    edition: { type: 'string', default: '0.11.1' },
    seed: { type: 'string' },
    policy: { type: 'string' },
    progress: { type: 'boolean', default: false },
    weeks: { type: 'string', default: '1' },
  },
});
const policies =
  values.policy === undefined
    ? POLICIES
    : POLICIES.filter((policy) => values.policy?.split(',').includes(policy));
if (policies.length === 0) throw Error(`Unknown policy: ${values.policy}`);
for (const seed of values.seed ? [Number(values.seed)] : SEEDS)
  for (const policy of policies)
    console.log(JSON.stringify(measure(seed, values.edition, policy, Number(values.weeks), values.progress)));
