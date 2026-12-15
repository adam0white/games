/** Recap text uses events in the notebook without changing the run or the residents’ votes. */
import { RIDS, type Rid } from '../sim/building-cast.ts';
import { nameOf } from '../sim/building-words.ts';
import { dayOf, dayStart, type GameState, placeName, rOf } from '../sim/hf-view.ts';
import { STORY_LINES } from '../sim/stories.ts';
import { jobsForDay, orderOutcome, splitTip } from './plain-guidance.ts';

export function nightRecap(world: GameState) {
  const day = dayOf(world.minute);
  const report = world.reports.find((entry) => entry.day === day);
  const consequences = [...(report?.consequences ?? [])].sort((a, b) => b.weight - a.weight);
  const lines = world.said.filter((line) => dayOf(line.at) === day);
  const missed = jobsForDay(world, day).filter((task) => orderOutcome(task) === 'missed');
  const milestone =
    lines.findLast(({ text }) => text.includes('You can no longer count on')) ??
    lines.findLast(({ text }) => text === STORY_LINES.repair || text === STORY_LINES.agreement);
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
    pleased: Array.from(pleased, nameOf),
    sore: Array.from(sore, nameOf),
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
