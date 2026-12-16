/** Authored daily deadlines. HF owns the resulting evidence and social changes. */
import { KAPICI, RIDS, type Rid } from './building-cast.ts';
import type { Task } from './building-types.ts';
import { nameOf } from './building-words.ts';
import { applyBuildingEvents, type BuildingEvent, buildingObservation } from './hf-game.ts';
import { boilerFoundBuilding } from './hf-stories.ts';
import { remember } from './hf-vote.ts';
import { type BuildingWorld, buildingDay, reportBuilding, sayBuilding, stampBuilding } from './hf-world.ts';

function social(world: BuildingWorld, person: Rid, kind: 'harm' | 'gift', magnitude: number): BuildingEvent {
  return {
    kind: 'social.received',
    payload: {
      person,
      other: KAPICI,
      evidenceId: `stairwell:deadline:${world.protocol.evidence++}`,
      event: { kind, byMe: false, magnitude },
    },
  };
}
function unfinished(task: Task): string {
  const name = nameOf(task.for);
  if (task.kind === 'bread' || task.kind === 'parcel')
    return `You did not deliver ${task.label} to ${name} today.`;
  if (task.label === 'pick up her pharmacy bag') return `You did not deliver ${name}’s pharmacy bag today.`;
  if (task.label === 'his shopping: bread, olives and tea')
    return `You did not bring ${name} bread, olives and tea today.`;
  if (task.label === 'Water his plants. The key is under the mat.')
    return `You did not water ${name}’s plants today.`;
  if (task.label === 'look at the boiler because there is no hot water')
    return `You did not check the boiler for ${name} today. There was no hot water.`;
  const action = task.label
    .replace(/[.!?]$/, '')
    .replace(/^./, (c) => c.toLowerCase())
    .replace(/\b(his|her)\b/g, `${name}’s`);
  return `You did not ${action}${action.includes(`${name}’s`) ? '' : ` for ${name}`} today.`;
}
export function waterOffBuilding(world: BuildingWorld): void {
  const events: BuildingEvent[] = [];
  let untold = false;
  const ready: string[] = [];
  for (const resident of world.residents) {
    const evidenceId = `stairwell:water-off:${world.protocol.evidence++}`;
    events.push({
      kind: 'fact.confirmed',
      payload: {
        person: resident.id,
        evidenceId,
        observationId: evidenceId,
        prop: 'notice:water',
        value: true,
      },
    });
    const told = resident.told.some((entry) => entry.prop === 'notice:water' && entry.value);
    if (told && resident.id !== 'burak') ready.push(nameOf(resident.id));
    if (!told && resident.where === 'home') {
      untold = true;
      events.push(social(world, resident.id, 'harm', 0.08));
    }
  }
  applyBuildingEvents(world, events);
  sayBuilding(
    world,
    'narrator',
    `Ten o’clock: the water went off, as the notice said.${ready.length ? ` ${ready.join(' and ')} had filled ${ready.length === 1 ? 'a pot' : 'their pots'}, because you had told them.` : ''}${untold ? ' Somebody who did not know shouted down the stairs.' : ''}`,
    'event',
  );
}
/** Called once at the actual21:00 boundary, within the enclosing transaction. */
export function endBuildingDay(world: BuildingWorld): void {
  if (world.phase !== 'day' || world.minute % 1440 !== 1260)
    throw Error('The day has not reached its real closing boundary.');
  const day = buildingDay(world),
    report = reportBuilding(world),
    events: BuildingEvent[] = [];
  for (const task of world.tasks) {
    if (
      task.done !== undefined ||
      Math.floor(task.from / 1440) + 1 !== day ||
      world.protocol.wrongParcels.some((record) => record.task === task.id && record.done === undefined)
    )
      continue;
    if (task.tried !== undefined && task.carried && day % 7 !== 6) {
      // Brought in time to a closed door. It is tomorrow's order, and nobody holds it against the caretaker.
      task.from = day * 1440 + 420;
      task.by = day * 1440 + 20 * 60;
      delete task.tried;
      sayBuilding(
        world,
        'narrator',
        `You took ${nameOf(task.for)}’s parcel to the door, and nobody opened. It is on tomorrow’s list. ${nameOf(task.for)} knows that you came.`,
        'journal',
      );
      continue;
    }
    if (task.tried !== undefined && task.carried) {
      task.done = world.minute;
      task.hook = true;
      sayBuilding(
        world,
        'narrator',
        `${nameOf(task.for)} was not in again, so you left the parcel at the door with a note.`,
        'journal',
      );
      continue;
    }
    report.missed++;
    if (task.kind === 'bins') {
      task.done = world.minute;
      sayBuilding(
        world,
        'narrator',
        'Nobody took the bins down. The landing smelled of rubbish all night.',
        'journal',
      );
      for (const id of RIDS) events.push(social(world, id, 'harm', 0.05));
    } else if (world.month && task.custody) {
      task.custodyMissed = true;
      remember(world, task.for, { kind: 'missed', of: task.id });
      sayBuilding(
        world,
        'narrator',
        `${nameOf(task.for)}’s parcel is still sealed at ${nameOf(task.custody)}’s flat. It missed today’s deadline and must still be handed over.`,
        'journal',
      );
      events.push(social(world, task.for, 'harm', 0.15));
    } else {
      events.push(
        social(world, task.for, 'harm', 0.15),
        buildingObservation(world, task.for, {
          channel: 'saw',
          kind: 'fact',
          summary: 'kapici:reliable',
          claims: [{ prop: 'kapici:reliable', value: false, confidence: 0.65 }],
        }),
      );
      task.done = world.minute;
      remember(world, task.for, { kind: 'missed', of: task.id });
      sayBuilding(
        world,
        'narrator',
        `${unfinished(task)} ${task.carried ? `You left the delivery by ${nameOf(task.for)}’s door for the morning.` : `${task.for === 'burak' || task.for === 'tarik' ? 'He' : 'She'} probably dealt with it without your help.`} ${task.for === 'burak' || task.for === 'tarik' ? 'He' : 'She'} noticed.`,
        'journal',
      );
    }
  }
  if (world.gateUntil > (day - 1) * 1440) {
    world.catDays++;
    sayBuilding(
      world,
      'narrator',
      world.catDays === 1
        ? 'The ginger stray came in through the gate. Hacer fed it. Sevim sneezed at it.'
        : 'The ginger cat came back. Burak has started calling it Pamuk.',
      'event',
    );
    events.push(
      social(world, 'sevim', 'harm', 0.08),
      social(world, 'burak', 'gift', 0.2),
      social(world, 'hacer', 'gift', 0.1),
    );
    if (world.catDays >= 2 && !world.catHome) {
      world.catHome = true;
      sayBuilding(world, 'narrator', 'Burak bought a bowl. Pamuk is the building’s cat now.', 'event');
      stampBuilding(world, 'cat');
    }
  }
  if (events.length) applyBuildingEvents(world, events);
  // Somebody had to look in the end. The pump is broken whether or not you went.
  if (day === 3 && !world.boilerBroken) boilerFoundBuilding(world);
  report.talks = world.talks.filter((talk) => Math.floor(talk.at / 1440) + 1 === day).length;
  report.caught = [
    ...new Set(
      world.residents
        .filter((resident) => resident.caught.some((at) => Math.floor(at / 1440) + 1 === day))
        .map((resident) => resident.id),
    ),
  ];
  if ((world.month ? ((day - 1) % 7) + 1 : day) === 6)
    sayBuilding(
      world,
      'riza',
      'Think about the vote before you sleep. You need three votes of the five. Residents who promised will keep their word. You may say one thing at the meeting before they vote.',
      'margin',
    );
  world.phase = 'night';
}
