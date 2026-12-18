/** Replay a lab export using the local cast and compare the recorded transcript and promise receipts. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DAY0 } from '../../src/sim/dilan-content.ts';
import { STRENGTHS } from '../../src/sim/edition.ts';
import {
  type CardView,
  cardView,
  clock,
  DAY_NAMES,
  forkState,
  queueInput,
  type ReplayWatch,
  replay,
  weekOf,
} from '../../src/sim/game.ts';
import { weekStanding } from '../../src/sim/standing.ts';
import type { Answer, GameState, Input, Page } from '../../src/sim/types.ts';
import { choicesThatLedHere } from '../../src/ui/choices.ts';
import { journalWatch, liveRecords } from '../../src/ui/journal.ts';
import type { labRun } from '../../src/ui/lab-run.ts';
import {
  conversationWords,
  finalInputWords,
  finalNoteLabel,
  followedWords,
  sceneWords,
  sentenceWords,
  trustStory,
  willingnessWords,
} from '../../src/ui/presentation.ts';
import {
  anotherWeekSuggestions,
  dayRecap,
  recapEvents,
  recapLabel,
  recapThreads,
} from '../../src/ui/recap.ts';
import { pullWords } from '../../src/ui/remembered.ts';
import { type Attribution, attribution, count, emptyCounts, trust } from './dilan-counts.ts';

type Recording = ReturnType<typeof labRun>;
const directory = process.argv[2];
if (!directory) throw Error('Pass the data directory.');
const recording: Recording = JSON.parse(readFileSync(join(directory, 'owner-dilan-run.json'), 'utf8'));
const retunes = process.argv.includes('--retunes')
  ? ([
      { key: 'pull-full', knob: 'pullMultiplier', value: 1 },
      { key: 'tired-pull', knob: 'tiredPull', value: 0.45 },
    ] as const)
  : [];
const transcript = readFileSync(join(directory, 'owner-dilan-transcript.txt'), 'utf8');
const normalized = (line: string) => line.trim().replace(/\s+/gu, ' ');
const printed = new Set(transcript.split('\n').map(normalized));
const journal = journalWatch();
interface CardRecord {
  week: number;
  day: number;
  weekday: string | undefined;
  time: string;
  moment: string;
  at: number;
  openedAt: number;
  scene: string;
  pull: string;
  pullTo: string;
  holdsLeft: number | undefined;
  options: { option: string; text: string; willingness: string; tap: string; hold: string }[];
  whisperOffered: CardView['whisper'];
  input: Input | null;
  gesture: string;
  answer: Answer;
  chosen: string;
  outcome: string | null;
  attribution: Attribution;
  trustBefore: ReturnType<typeof trust> | undefined;
  trustAfter: ReturnType<typeof trust>;
  transcript: { scene: boolean; pull: boolean; outcome: boolean };
  retunes: { key: string; option: string; attribution: Attribution }[];
}
const cards: CardRecord[] = [];
const evenings: Pick<Page, 'day' | 'kept' | 'missed' | 'hands'>[] = [];
const saturdays: ({ day: number; standing: ReturnType<typeof weekStanding>; sent: string } & NonNullable<
  GameState['final']
>['hands'])[] = [];
const unapplied: { input: Input; day: number; openCard: string | null; phase: GameState['phase'] }[] = [];
const pages: string[] = [
  "Dilan's Saturdays",
  '',
  'These pages were rebuilt with the local cast. The recording omits the people it brought in from other games.',
  'The recording ends on the second Saturday.',
];

function addSaturday(state: GameState): void {
  const final = state.final;
  if (!final) throw Error('Saturday has no ending page');
  const w = weekOf(state.day);
  const pageState = { ...state };
  journal.keep(pageState);
  const records = liveRecords(pageState);
  const events = recapEvents(state, records);
  const standing = weekStanding(state);
  const led = choicesThatLedHere(state, records);
  const noteLabel = finalNoteLabel(state, final);
  const threads =
    w === 1
      ? recapThreads(final.threads ?? [], events).filter(
          (line) => !led.some((choice) => choice.outcome === line),
        )
      : (final.threads ?? []);
  const trustLines = trustStory(final.hands, followedWords(state, records));
  const thisWeek = records.filter((r) => weekOf(Math.floor((r.sceneAt - DAY0) / 1440) + 1) === w);
  const suggestions = thisWeek.filter((r) => r.said && !r.insisted).length;
  const holds = thisWeek.filter((r) => r.insisted).length;
  const silences = thisWeek.filter((r) => r.quiet === 'explicit').length;
  pages.push('', `Week ${w} · Saturday`);
  if (standing) pages.push('', standing.title, standing.line);
  if (led.length) {
    pages.push('', 'The choices that led here');
    for (const choice of led) pages.push(`${choice.person}, ${choice.day}. ${choice.yours} ${choice.after}`);
  }
  if (final.note && noteLabel) pages.push('', noteLabel, `“${final.note}”`);
  const lastInput = finalInputWords(state, records);
  if (lastInput) pages.push('', lastInput);
  pages.push(...dayRecap(state.day, events).highlights.map((event) => event.text));
  if (w > 1 || final.sent === 'send') pages.push(final.line);
  if (threads.length) pages.push('', 'What else happened', ...threads);
  if (final.phrases.length)
    pages.push('', 'Words she now uses herself', ...final.phrases.map((phrase) => phrase.text));
  if (final.unasked.length)
    pages.push('', 'What she did without your advice', ...final.unasked.map(sentenceWords));
  pages.push(
    '',
    'Trust in the two voices',
    trustLines.followed,
    `${trustLines.monday} ${trustLines.saturday}`,
  );
  if (trustLines.change) pages.push(trustLines.change);
  for (const [index, week] of [...(state.past ?? []), final].entries()) {
    pages.push('', ['the first week', 'the second week', 'the third week'][index] ?? '');
    if (index < w - 1 && (index > 0 || week.sent === 'send')) pages.push(week.line);
    for (const day of week.strip) {
      const recap = dayRecap(day.day, events, day);
      pages.push(DAY_NAMES[day.day] ?? '');
      for (const { label, event } of recap.checks)
        pages.push(
          `Kept ${recapLabel(label, false, recap.factBased, event)}. ${clock(event.end)} ${event.text}`,
        );
      for (const label of recap.missed) pages.push(`Missed ${recapLabel(label, true, recap.factBased)}.`);
    }
  }
  pages.push(
    '',
    'Your recorded choices',
    'This week',
    `${suggestions + holds + silences} recorded choices`,
    `${suggestions} ${suggestions === 1 ? 'suggestion' : 'suggestions'}`,
    `${holds} ${holds === 1 ? 'time' : 'times'} you insisted`,
    `${silences} ${silences === 1 ? 'time' : 'times'} you chose to say nothing`,
    '',
    'Another week',
    // The second campaign was opened after this run; the replay has no local UI preference store.
    ...anotherWeekSuggestions(state, events, records, false),
    'Feedback',
    'New game',
    ...(state.day < 20 ? ['Another week'] : []),
  );
  saturdays.push({ day: state.day, ...final.hands, standing, sent: final.sent });
}

const watch: ReplayWatch = (state, act, input) => {
  const phase = state.phase;
  const card = state.card;
  const resolving =
    card && (input?.kind === 'say' || input?.kind === 'quiet' || (!input && state.minute >= card.closesAt));
  const view = resolving ? cardView(state) : null;
  const before = view ? trust(state) : undefined;
  const logSize = state.log.length;
  const day = state.day;
  const alternate = view
    ? retunes.map(({ key, knob, value }) => {
        const branch = forkState(state);
        const baseline = STRENGTHS[knob];
        try {
          STRENGTHS[knob] = value;
          queueInput(branch, input?.kind === 'say' ? input : { kind: 'quiet' });
          if (!branch.answer || branch.card) throw Error('Retune probe did not settle a choice');
          return { key, option: branch.answer.chosen, attribution: attribution(branch.answer) };
        } finally {
          STRENGTHS[knob] = baseline;
        }
      })
    : [];
  journal.watch(state, act, input);
  if (view && card && !state.card && state.answer?.moment === view.id) {
    const a = state.answer;
    const line = state.log.slice(logSize).find((row) => row.who === 'narrator');
    const outcome = line ? conversationWords(state, line.text, line.at) : null;
    const scene = sceneWords(state, view.scene, card.openedAt);
    const pull = pullWords(state, view.pullLine, card.openedAt);
    const seen = (raw: string, display: string) =>
      [raw, display].some(
        (text) => text !== '' && text.split('\n').every((part) => printed.has(normalized(part))),
      );
    cards.push({
      week: weekOf(day),
      day,
      weekday: DAY_NAMES[day],
      time: clock(a.at),
      moment: view.id,
      at: a.at,
      openedAt: card.openedAt,
      scene,
      pull,
      pullTo: view.pullTo,
      holdsLeft: view.holdsLeft,
      options: view.options.map((o) => ({
        option: o.id,
        text: o.ink,
        willingness: willingnessWords(o.lean, o.pushed, view.holdsLeft === 0),
        tap: o.lean,
        hold: o.pushed,
      })),
      whisperOffered: view.whisper,
      input,
      gesture: a.whispered ? 'whisper' : a.insisted ? 'insist' : a.said ? 'say' : input ? 'quiet' : 'timeout',
      answer: a,
      chosen: view.options.find((o) => o.id === a.chosen)?.ink ?? 'Stay where she is.',
      outcome,
      attribution: attribution(a),
      trustBefore: before,
      trustAfter: trust(state),
      retunes: alternate,
      transcript: {
        scene: seen(view.scene, scene),
        pull: seen(view.pullLine, pull),
        outcome: !!line && !!outcome && seen(line.text, outcome),
      },
    });
  } else if (input?.kind === 'say' || input?.kind === 'quiet') {
    unapplied.push({ input, day, openCard: card?.moment ?? null, phase });
  }
  if (phase !== 'evening' && state.phase === 'evening') {
    const page = state.pages.at(-1);
    if (!page) throw Error('Missing evening page');
    evenings.push({ day: page.day, kept: page.kept, missed: page.missed, hands: page.hands });
  }
  if (phase !== 'end' && state.phase === 'end') addSaturday(state);
};
const state = replay(
  recording.seed,
  recording.inputs,
  recording.summary.minute,
  recording.version,
  undefined,
  true,
  watch,
);
const weekCounts = [1, 2, 3].map((week) => {
  const counts = emptyCounts();
  const chosen = cards.filter((card) => card.week === week);
  for (const card of chosen)
    count(
      counts,
      card.answer,
      card.attribution,
      card.answer.verdict === 'assented' || card.answer.verdict === 'complied',
      card.pullTo,
    );
  return {
    week,
    counts,
    verdictLabels: Object.fromEntries(
      [...new Set(chosen.flatMap((r) => r.options.map((o) => o.willingness)))].map((label) => [
        label,
        chosen.flatMap((r) => r.options).filter((o) => o.willingness === label).length,
      ]),
    ),
    matchedScenes: chosen.filter((r) => r.transcript.scene).length,
    matchedPulls: chosen.filter((r) => r.transcript.pull).length,
    matchedOutcomes: chosen.filter((r) => r.transcript.outcome).length,
  };
});

const report = {
  edition: recording.version,
  seed: recording.seed,
  inputsCount: recording.inputs.length,
  recordingEnd: {
    day: recording.summary.day,
    minute: recording.summary.minute,
    phase: recording.summary.phase,
  },
  replayEnd: { day: state.day, minute: state.minute, phase: state.phase, applied: state.applied },
  guestChapterMissing: recording.summary.guests === true,
  initialTrust: cards[0]?.trustBefore,
  promiseReceiptsMatch:
    JSON.stringify(recording.summary.days) === JSON.stringify(evenings.map(({ hands: _, ...day }) => day)),
  unapplied,
  weekCounts,
  fixedPathRetunes: retunes.map(({ key, knob, value }) => ({
    key,
    knob,
    value,
    weeks: [1, 2].map((week) => {
      const baseline = cards.filter((card) => card.week === week);
      const comparison = baseline.map((card) => card.retunes.find((result) => result.key === key));
      return {
        week,
        cards: baseline.length,
        pull: comparison.filter((result) => result?.attribution === 'pull').length,
        landed: comparison.filter((result) => result?.attribution === 'you' || result?.attribution === 'both')
          .length,
        changes: baseline.flatMap((card, index) => {
          const result = comparison[index];
          return result?.option !== card.answer.chosen
            ? [{ moment: card.moment, from: card.answer.chosen, to: result?.option }]
            : [];
        }),
      };
    }),
  })),
  evenings,
  saturdays,
  cards,
};
const cell = (s: string) => s.replaceAll('|', '\\|').replaceAll('\n', '<br>');
const rows = cards.map((r) => {
  const option = r.input?.kind === 'say' ? r.input.option : undefined;
  const input =
    r.input?.kind === 'say'
      ? `${r.input.whisper ? 'Whisper' : r.input.insist ? 'Insist' : 'Say'}: ${r.answer.whispered ?? r.options.find((o) => o.option === option)?.text ?? r.answer.said ?? ''}`
      : r.input
        ? 'Quiet'
        : 'Time ran out';
  const offered = r.options.map((o) => `${o.text} — ${o.willingness}`);
  if (r.whisperOffered) {
    const { phrase, lean } = r.whisperOffered;
    offered.push(`Whisper “${phrase}” — ${willingnessWords(lean, lean)}`);
  }
  const applied =
    r.input?.kind === 'say' && r.input.insist && !r.answer.insisted
      ? `${input} (ordinary tap after daily limit)`
      : input;
  return [
    `${r.week} · ${r.weekday} ${r.time}`,
    r.scene,
    offered.join('\n'),
    applied,
    r.outcome ?? r.chosen,
    r.attribution,
    r.transcript.outcome ? 'Yes' : '—',
  ]
    .map(cell)
    .join(' | ');
});
const table = [
  '# Dilan recording and reconstruction',
  '',
  'Local-cast replay. The recording omits the cast chapter and ends in week two. “Seen” means the replay outcome line occurs in the owner’s transcript. Willingness and attribution come from the replay.',
  '',
  '| Week, day, time | Scene | Offered options and willingness | Recorded choice | What she did in the replay | Way | Seen |',
  '|---|---|---|---|---|---|---|',
  ...rows.map((row) => `| ${row} |`),
  '',
].join('\n');
writeFileSync(join(directory, 'dilan-owner-replay.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(directory, 'dilan-owner-cards.md'), table);
writeFileSync(join(directory, 'transcript-dilan-ending.txt'), `${pages.join('\n')}\n`);
console.log(JSON.stringify({ ...report, cards: cards.length }, null, 2));
