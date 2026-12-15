/** Recap text uses events in the notebook without changing the run or the residents’ votes. */
import { RIDS, type Rid } from '../sim/building-cast.ts';
import type { Task } from '../sim/building-types.ts';
import { claimWords, nameOf } from '../sim/building-words.ts';
import { dayName, dayOf, dayStart, type GameState, placeName, rOf } from '../sim/hf-view.ts';
import { STORY_LINES } from '../sim/stories.ts';
import { jobsForDay, orderOutcome, splitTip } from './plain-guidance.ts';

type Prank = 'gate' | 'swap';
const prankLines: Record<string, Prank> = {
  'You left the courtyard gate open.': 'gate',
  'You swapped Hacer’s and Sevim’s newspapers. Each has the other’s crossword.': 'swap',
};

function witnessedPranks(world: GameState, since: number) {
  return world.said.flatMap((line, index) => {
    if (line.at < since || line.kind !== 'event') return [];
    const earlier = world.said[index - 1];
    const prank = earlier?.at === line.at ? prankLines[earlier.text] : undefined;
    if (!prank) return [];
    const who = RIDS.find((id) => line.text === `${nameOf(id)} saw you do it.`);
    return who ? [{ who, at: line.at, prank }] : [];
  });
}

/** The next recap lets the player hear from the people who witnessed the action. */
export function nightlyConsequences(world: GameState): { who: Rid; text: string }[] {
  if (world.phase !== 'night') return [];
  const since = dayStart(dayOf(world.minute));
  const entries = witnessedPranks(world, since).map(({ who, prank }) => ({
    who,
    text:
      prank === 'swap'
        ? 'I saw you swap the newspapers. I want my own crossword tomorrow.'
        : 'I saw you leave the courtyard gate open. Please shut it behind you next time.',
  }));
  for (const resident of world.residents) {
    const stories = new Set(
      resident.told
        .filter((entry) => entry.lie && entry.at >= since)
        .map((entry) => claimWords(entry.prop, entry.value)),
    );
    for (const story of stories)
      entries.push({ who: resident.id, text: `I remember what you told me today. “${story}”` });
  }
  return entries;
}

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

function describeWork(task: Task): string {
  const outcome = orderOutcome(task);
  const day = dayName(dayOf(outcome === 'missed' ? task.by : (task.done ?? task.by)));
  if (task.kind === 'job') {
    const request = task.label
      .split('.')[0]
      ?.replace(/^./, (c) => c.toLowerCase())
      .replace(/\b(his|her)\b/g, 'my');
    const result =
      outcome === 'missed'
        ? 'It went undone.'
        : outcome === 'late'
          ? 'You did it late.'
          : 'You did it on time.';
    return `On ${day} I asked you to ${request}. ${result}`;
  }
  const delivery =
    task.kind === 'bread'
      ? 'bread'
      : task.kind === 'shopping'
        ? 'shopping'
        : task.kind === 'paper'
          ? 'newspaper'
          : 'parcel';
  if (outcome === 'missed') return `On ${day} I had no ${delivery} from you.`;
  if (task.wrongDoor) return `On ${day} ${nameOf(task.wrongDoor)} had to bring me my ${delivery}.`;
  return `On ${day} you brought my ${delivery} ${outcome === 'late' ? 'late' : 'on time'}.`;
}

/** A resident explains a no vote in terms of something that happened during this meeting’s week. */
export function sundayVoteReason(world: GameState, id: Rid): string | undefined {
  const resident = rOf(world, id);
  if (resident.vote !== 'no') return undefined;
  const since = weekStart(world.minute);
  const grudge = resident.grudges.findLast((entry) => entry.at >= since && entry.lie);
  if (grudge)
    return `${nameOf(grudge.from)} repeated what you said about me. I need to be able to trust the caretaker.`;
  const caught = resident.caught.findLast((at) => at >= since);
  if (caught !== undefined)
    return `On ${dayName(dayOf(caught))} I heard your story and found out it didn’t add up. I need to be able to trust the caretaker.`;
  const witnessed = witnessedPranks(world, since).findLast((entry) => entry.who === id);
  if (witnessed)
    return `On ${dayName(dayOf(witnessed.at))} I saw you ${witnessed.prank === 'swap' ? 'swap the newspapers' : 'leave the gate open'}. I need to be able to rely on you.`;
  const work = residentWork(world, id);
  const missed = work.findLast((task) => orderOutcome(task) === 'missed');
  if (missed) return `${describeWork(missed)} I needed that job done.`;
  const late = work.findLast((task) => orderOutcome(task) === 'late' || task.wrongDoor !== undefined);
  if (late) return `${describeWork(late)} I need the work done when we agreed.`;
  const done = work.findLast((task) => orderOutcome(task) === 'done');
  if (!done) return 'I had no completed work of my own to judge this week.';
  const renewal = world.month && dayOf(world.minute) === 28;
  return `${describeWork(done)} ${renewal ? 'I need more than a single week’s rounds to agree to another month.' : 'That’s work we already pay for. I’m keeping the tea money the same.'}`;
}
