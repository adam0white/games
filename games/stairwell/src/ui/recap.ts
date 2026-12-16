/** Recap text uses events in the notebook without changing the run or the residents’ votes. */
import { RIDS, type Rid } from '../sim/building-cast.ts';
import type { Memory } from '../sim/building-types.ts';
import { nameOf } from '../sim/building-words.ts';
import { dayOf, dayStart, type GameState, placeName, rOf } from '../sim/hf-view.ts';
import { complaint, isWavering } from '../sim/hf-vote.ts';
import { STORY_LINES } from '../sim/stories.ts';
import { memoryWords } from '../sim/vote-words.ts';
import { jobsForDay, orderOutcome, splitTip } from './plain-guidance.ts';

/** Why somebody is sore tonight, in their own words: their heaviest complaint about today. */
function soreReason(world: GameState, id: Rid, day: number, fallback?: string): string {
  const today = (rOf(world, id).memories ?? []).filter((memory: Memory) => dayOf(memory.at) === day);
  const why = complaint(today);
  if (!why) return fallback ?? '';
  const words = memoryWords(world, id, why).replace(/^On \w+ /, '');
  return `“${words.charAt(0).toUpperCase()}${words.slice(1)}”`;
}

export type VoteCount = { promised: Rid[]; doubtful: Rid[]; refused: Rid[]; unasked: Rid[] };
/** Where the five votes stand tonight, as far as they have told you. Each resident is in one group. */
export function voteCount(world: GameState): VoteCount {
  const count: VoteCount = { promised: [], doubtful: [], refused: [], unasked: [] };
  for (const id of RIDS) {
    const resident = rOf(world, id);
    const group =
      resident.word === 'yes'
        ? isWavering(resident)
          ? 'doubtful'
          : 'promised'
        : resident.word === 'no'
          ? 'refused'
          : 'unasked';
    count[group].push(id);
  }
  return count;
}
export function voteLines(count: VoteCount, needed: number): string[] {
  const group = (ids: Rid[], words: string) =>
    ids.length ? [`${ids.length} ${words} (${ids.map(nameOf).join(', ')}).`] : [];
  return [
    ...group(count.promised, 'promised'),
    ...group(count.doubtful, 'promised, but doubtful'),
    ...group(count.refused, 'refused'),
    ...group(count.unasked, 'not asked yet'),
    `You need ${needed}.`,
  ];
}
export const voteLine = (count: VoteCount, needed: number): string => voteLines(count, needed).join(' ');

export function nightRecap(world: GameState) {
  const day = dayOf(world.minute);
  const report = world.reports.find((entry) => entry.day === day);
  const consequences = [...(report?.consequences ?? [])].sort((a, b) => b.weight - a.weight);
  const lines = world.said.filter((line) => dayOf(line.at) === day);
  const missed = jobsForDay(world, day).filter((task) => orderOutcome(task) === 'missed');
  const milestone =
    lines.findLast(({ text }) => text.includes('You can no longer count on')) ??
    lines.findLast(
      ({ text }) =>
        text === STORY_LINES.repair || text === STORY_LINES.repairNamed || text === STORY_LINES.agreement,
    );
  const lead =
    milestone?.text ??
    consequences[0]?.summary ??
    (missed.length
      ? `${missed.length} ${missed.length === 1 ? 'job went' : 'jobs went'} undone.`
      : undefined);
  const pleased = new Set(consequences.flatMap(({ pleased }) => (pleased ? [pleased] : [])));
  const sore = new Set(
    consequences.flatMap(({ sore, alsoSore }) => [sore, alsoSore].filter((who) => who !== undefined)),
  );
  for (const who of report?.caught ?? []) sore.add(who);
  for (const task of missed) if (task.kind !== 'bins') sore.add(task.for);
  for (const line of lines) {
    const who = RIDS.find((id) => id === line.who);
    // A tip does not cancel a let-down on the same day.
    if (who && !sore.has(who) && splitTip(line.text).tip) pleased.add(who);
  }
  const owed = new Set(consequences.flatMap(({ owed }) => (owed ? [owed] : [])));
  for (const task of missed) {
    if (task.carried && task.kind !== 'bins')
      owed.add(`Follow up on the delivery to ${placeName(task.place)}.`);
  }
  if (day % 7 === 6) owed.add('Attend the residents’ meeting at 11:00.');
  else owed.add('Collect bread at 07:00.');
  return {
    lead,
    // Somebody who was helped and let down on one day is under Sore, with the reason.
    pleased: Array.from(pleased)
      .filter((who) => !sore.has(who))
      .map(nameOf),
    sore: Array.from(sore, nameOf),
    reasons: Array.from(sore, (who) =>
      soreReason(world, who, day, consequences.find((c) => c.sore === who || c.alsoSore === who)?.summary),
    ),
    owed: [...owed],
    other: consequences.map(({ summary }) => summary).filter((summary) => summary !== lead),
  };
}

const weekStart = (minute: number) => {
  const day = dayOf(minute);
  return dayStart(day - ((day - 1) % 7));
};

function residentWork(world: GameState, id: Rid) {
  const since = weekStart(world.minute);
  return world.tasks.filter((task) => task.for === id && task.kind !== 'bins' && task.by >= since);
}

/** Show the caretaker's own work and conversations when HF has no public relationship reading. */
export function recapReading(
  world: GameState,
  id: Rid,
  reading: { warmth: string; word: string },
): { warmth: string; word: string } {
  const name = nameOf(id);
  const outcomes = residentWork(world, id).map(orderOutcome);
  const onTime = outcomes.filter((outcome) => outcome === 'done').length;
  const overdue = outcomes.filter((outcome) => outcome === 'late' || outcome === 'missed').length;
  const resident = rOf(world, id);
  const since = weekStart(world.minute);
  let { warmth, word } = reading;
  if (warmth.startsWith("You don't know") && (onTime || overdue)) {
    warmth = `You completed ${onTime} ${onTime === 1 ? 'job' : 'jobs'} on time for ${name} this week.`;
    if (overdue) warmth += ` ${overdue} ${overdue === 1 ? 'job was' : 'jobs were'} late or missed.`;
  }
  if (word.startsWith("You don't know")) {
    if (
      resident.caught.some((at) => at >= since) ||
      resident.grudges.some((grudge) => grudge.lie && grudge.at >= since)
    )
      word = `${name} heard your story called into question this week.`;
    else if (resident.word === 'yes') word = `${name} promised to support you at the meeting.`;
    else if (onTime && !overdue) word = `So far, ${name} has reason to trust you with the work.`;
    else if (overdue) word = `${name} had work that was late or missed this week.`;
  }
  return { warmth, word };
}

/** The thing the caretaker still does not know tonight. It comes from the state, and it names no answer. */
export function openQuestion(world: GameState): string | undefined {
  const day = dayOf(world.minute);
  if (day > 6) return undefined;
  const door = world.situations?.find((entry) => entry.kind === 'door')?.result;
  if (world.secrets['derya:brother'] !== undefined) {
    if (door === undefined)
      return day === 5 ? undefined : 'You know who rings at flat 5. Hacer does not. Will you tell her?';
    return 'Who will raise a hand tomorrow, and who will not?';
  }
  if (day === 1)
    return 'Somebody goes up the stairs after eleven at night. Hacer does not know his feet. Whose are they?';
  if (day === 2) return 'Who rings at flat 5 near midnight, when Derya is at work?';
  if (day === 3) return 'The man at flat 5 did not ring last night. Why does he sleep on the landing?';
  if (day === 4) return 'Somebody left a blanket and a plate outside flat 5. Somebody here knows who he is.';
  if (day === 5)
    return door === 1
      ? 'You left the street door on the latch. Who will come through it tonight?'
      : 'The street door is bolted. Where will the man with the bag sleep tonight?';
  return 'Who will raise a hand tomorrow, and who will not?';
}
