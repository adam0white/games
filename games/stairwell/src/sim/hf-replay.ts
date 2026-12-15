/** Rebuild the complete game through its ordinary input route. Archived initial
 * portable authoring is provenance; this module never grants shelf ownership.
 */

import { canonicalPersona, validatePortablePerson } from '@adam0white/lab-client';
import type { Rid } from './building-cast.ts';
import { emptyPortableOpening, openingPerson } from './hf-authoring.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  buildingEngine,
  openReplayBuilding,
  restoreBuilding,
  usedLegacyMathRecovery,
} from './hf-game.ts';
import { HF_MINUTE } from './hf-run.ts';
import type { BuildingWorld } from './hf-world.ts';

export function replayBuilding(checkpoint: unknown): BuildingWorld {
  try {
    const source = restoreBuilding(checkpoint);
    const expected = buildingEngine(source).checkpoint();
    const archive = expected.archive;
    const arrivals = archive.initial.people.flatMap((person) =>
      person.portable
        ? [
            {
              ...emptyPortableOpening(openingPerson(person.id as Rid, source.version)),
              portable: {
                person: validatePortablePerson(person.portable.person),
                mapping: structuredClone(person.portable.mapping),
              },
            },
          ]
        : [],
    );
    const days = archive.initial.spec.definitions.calendar.days;
    const calendarEnd =
      (Math.max(...days.map((day) => day.start)) + archive.initial.spec.definitions.calendar.dayMs) /
      HF_MINUTE;
    if (source.minute >= calendarEnd || source.applied !== source.inputs.length)
      throw new Error('The recorded game exceeds its authored calendar or has unapplied commands.');
    const world = openReplayBuilding(source, arrivals);
    function advanceTo(minute: number): void {
      if (minute < world.minute) throw new Error('A recorded command precedes the current game time.');
      while (world.minute < minute) {
        if (world.phase !== 'day')
          throw new Error('The recorded game needs an actual page-turn command at this boundary.');
        const before = world.minute;
        advanceBuildingMinute(world);
        if (world.minute <= before || world.minute > minute)
          throw new Error('The recorded game cannot reach this command time.');
      }
    }
    for (const input of source.inputs) {
      const { at, ...command } = input;
      advanceTo(at);
      actBuilding(world, command);
    }
    advanceTo(source.minute);
    if (canonicalPersona(buildingEngine(world).checkpoint()) !== canonicalPersona(expected))
      throw new Error('The complete host state or HF archive differs from the recorded game.');
    return usedLegacyMathRecovery(source) ? source : world;
  } catch (cause) {
    throw new Error('This notebook cannot be opened by this game version. Start fresh. Keep the file.', {
      cause,
    });
  }
}
