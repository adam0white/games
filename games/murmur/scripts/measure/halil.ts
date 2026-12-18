import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CARDS } from '../../src/campaign/halil/cards.ts';
import { lastLines } from '../../src/campaign/halil/eid.ts';
import type { Outcome } from '../../src/campaign/halil/rules.ts';
import {
  CLINIC,
  canLearn,
  type EidHow,
  PARTS,
  readyAlone,
  THREADS,
  wouldHear,
} from '../../src/campaign/halil/rules.ts';
import { textOf } from '../../src/campaign/halil/text.ts';
import {
  accepts,
  apply,
  begin,
  done,
  type Input,
  replay,
  type Story,
} from '../../src/campaign/halil/view.ts';

type Policy = (story: Story, choices: Input[]) => Input;
type Bucket = { chance: number; rulePaths: bigint; wordingPaths: bigint; witness: Input[] };
type Run = Bucket & { story: Story };

export const quiet: Policy = (_, choices) => (choices.includes('quiet') ? 'quiet' : 'go');
export const speak: Policy = (story, choices) => (choices.includes('say') ? 'say' : quiet(story, choices));
export const mostlyQuiet: Policy = (story, choices) => {
  const { step, head } = story;
  if (
    step.kind === 'card' &&
    wouldHear(head, step.card) &&
    !readyAlone(head, step.card) &&
    !canLearn(head, step.card) &&
    choices.includes('say')
  )
    return 'say';
  return quiet(story, choices);
};

export function actualChoices(story: Story): Input[] {
  const offered = accepts(story);
  // accepts() also permits alternate wordings on a card with only one button.
  if (story.step.kind === 'card' && textOf(story.step.card.id).yours.length === 1)
    return offered.filter((input) => input !== 'say2' && input !== 'insist2');
  return offered;
}

function ruleChoices(story: Story): Input[] {
  return actualChoices(story).filter((input) => input !== 'say2' && input !== 'insist2');
}

function position(story: Story): string {
  const { step } = story;
  switch (step.kind) {
    case 'open':
    case 'evening':
      return `${step.kind}:${step.part}`;
    case 'card':
    case 'after':
      return `${step.kind}:${step.card.id}`;
    case 'own':
      return `own:${step.cards.at(-1)?.id}`;
    case 'eid-ask':
    case 'eid':
      return `${step.kind}:${step.thread}`;
    default:
      return step.kind;
  }
}

function stateKey(story: Story): string {
  // Input legality and future rules use the head, the step, and the holiday's word.
  // Keep both earlier-call facts because lastLines() reads them for the final page.
  return JSON.stringify([
    position(story),
    story.head,
    THREADS.map((thread) => story.eid[thread]),
    story.eidWordUsed,
    done(story, 'hl-3-call'),
    done(story, 'hl-4-call'),
  ]);
}

const outcomeCounts = (): Record<Outcome, number> => ({
  said: 0,
  insisted: 0,
  alone: 0,
  refused: 0,
  undone: 0,
});
const dayStats = () => ({
  offered: outcomeCounts(),
  forced: outcomeCounts(),
  automatic: outcomeCounts(),
  defaultExcludingClinic: 0,
  cardsExcludingClinic: 0,
  eveningTrust: 0,
});

function addTo(map: Map<string, Bucket>, key: string, value: Bucket): void {
  const found = map.get(key);
  if (found) {
    found.chance += value.chance;
    found.rulePaths += value.rulePaths;
    found.wordingPaths += value.wordingPaths;
  } else {
    const { chance, rulePaths, wordingPaths, witness } = value;
    map.set(key, { chance, rulePaths, wordingPaths, witness });
  }
}

function bucketReport(map: Map<string, Bucket>) {
  return [...map].map(([key, row]) => ({
    key,
    ...row,
    rulePaths: String(row.rulePaths),
    wordingPaths: String(row.wordingPaths),
  }));
}

function measure(policy?: Policy) {
  const days = Array.from({ length: PARTS }, dayStats);
  const eid: Record<EidHow, number> = { own: 0, said: 0, not: 0 };
  const tableau = new Map<string, Bucket>();
  const closingText = new Map<string, Bucket>();
  const holidayProfile = new Map<string, Bucket>();
  const ownCount = new Map<string, Bucket>();
  let exploredStates = 0;
  let front = new Map<string, Run>([
    [
      stateKey(begin()),
      {
        story: begin(),
        chance: 1,
        rulePaths: 1n,
        wordingPaths: 1n,
        witness: [] as Input[],
      },
    ],
  ]);
  while (front.size > 0) {
    const next = new Map<string, Run>();
    for (const row of front.values()) {
      const { story } = row;
      exploredStates++;
      if (story.step.kind === 'last') {
        const alone = THREADS.filter((thread) => story.eid[thread] === 'own').length;
        const table = story.eid.table !== 'not';
        const visitors = story.eid.door !== 'not';
        addTo(tableau, table ? (visitors ? 'three places' : 'two places') : 'no places laid', row);
        addTo(closingText, lastLines(story).filter(Boolean).join('\n'), row);
        addTo(holidayProfile, THREADS.map((thread) => story.eid[thread]).join('/'), row);
        addTo(ownCount, String(alone), row);
        continue;
      }
      if (story.step.kind === 'evening') {
        const day = days[story.step.part - 1];
        assert(day);
        day.eveningTrust += story.head.trust * row.chance;
      }
      const legal = ruleChoices(story);
      const choices = policy ? [policy(story, legal)] : legal;
      const chance = row.chance / choices.length;
      for (const input of choices) {
        assert(legal.includes(input));
        const after = apply(story, input);
        const hasWording =
          (input === 'say' || input === 'insist') &&
          actualChoices(story).includes(input === 'say' ? 'say2' : 'insist2');
        const wordingCount = hasWording && !policy ? 2n : 1n;
        const witness = [...row.witness, input];
        const wordingPaths = row.wordingPaths * wordingCount;
        const key = stateKey(after);
        const current = next.get(key);
        if (current) {
          current.chance += chance;
          current.rulePaths += row.rulePaths;
          current.wordingPaths += wordingPaths;
        } else next.set(key, { story: after, chance, rulePaths: row.rulePaths, wordingPaths, witness });

        const arrived = after.step;
        if (arrived.kind === 'after' || arrived.kind === 'own') {
          const cards = arrived.kind === 'after' ? [arrived.card] : arrived.cards;
          const group = arrived.kind === 'own' ? 'automatic' : legal.length > 1 ? 'offered' : 'forced';
          for (const card of cards) {
            const day = days[card.part - 1];
            const outcome = after.did[card.id]?.outcome;
            assert(day && outcome);
            day[group][outcome] += chance;
            if (card.id !== CLINIC) {
              day.cardsExcludingClinic += chance;
              if (outcome === 'refused' || outcome === 'undone') day.defaultExcludingClinic += chance;
            }
          }
        }
        if (arrived.kind === 'eid') {
          const how = after.eid[arrived.thread];
          assert(how);
          eid[how] += chance;
        }
      }
    }
    front = next;
  }
  const total = [...tableau.values()].reduce((n, bucket) => n + bucket.chance, 0);
  assert(Math.abs(total - 1) < 1e-9);
  assert(
    Math.abs(
      days.reduce((n, day) => {
        for (const group of [day.offered, day.forced, day.automatic])
          n += Object.values(group).reduce((sum, v) => sum + v, 0);
        return n;
      }, 0) - CARDS.length,
    ) < 1e-9,
  );
  assert(Math.abs(Object.values(eid).reduce((n, count) => n + count, 0) - THREADS.length) < 1e-9);
  for (const [closing, bucket] of closingText)
    assert.equal(lastLines(replay(bucket.witness)).filter(Boolean).join('\n'), closing);
  for (const [profile, bucket] of holidayProfile) {
    const story = replay(bucket.witness);
    assert.equal(story.step.kind, 'last');
    assert.equal(THREADS.map((thread) => story.eid[thread]).join('/'), profile);
  }
  return {
    days,
    eid,
    exploredStates,
    tableau: bucketReport(tableau),
    closingText: bucketReport(closingText),
    holidayProfile: bucketReport(holidayProfile),
    ownCount: bucketReport(ownCount),
  };
}

if (import.meta.main) {
  const out = process.argv[2];
  assert(out, 'Pass the output directory.');
  const earlyPolicies = {
    first: 'speak',
    against: 'speak',
    naive: 'speak',
    contrarian: 'speak',
    quiet: 'quiet',
    random: 'random',
  };
  writeFileSync(
    join(out, 'halil-measure.json'),
    `${JSON.stringify(
      {
        notes: {
          earlyPolicies,
          speak:
            'Plain first wording whenever allowed, including Eid. The two wordings have identical rules.',
          mostlyQuiet:
            'Speak only when he would hear, has not already started, and silence would not help him learn. Quiet on Eid.',
          random:
            'Uniform among distinct legal rule moves at each choice. Both wordings additionally counted as separate input paths.',
          losing:
            'Refused or undone is a default-outcome proxy. The pencil has no score or trust. The clinic default brings the nurse.',
          offered:
            'At least two distinct legal moves. Forced cards have only quiet, and automatic cards do not wait for a tap.',
          eidThreadOrder: THREADS,
        },
        speak: measure(speak),
        quiet: measure(quiet),
        mostlyQuiet: measure(mostlyQuiet),
        random: measure(),
      },
      null,
      2,
    )}\n`,
  );
}
