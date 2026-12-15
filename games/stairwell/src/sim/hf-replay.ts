/** Rebuild a complete game through its ordinary input route. This checks a file or a recovery record.
 * It never grants shelf ownership. A browser save does not need it: see restoreBuilding.
 */

import { canonicalPersona, validatePortablePerson } from '@adam0white/lab-client';
import type { Rid } from './building-cast.ts';
import { decodeBuildingWorld } from './building-decode.ts';
import { buildingSpec, emptyPortableOpening, openingPerson } from './hf-authoring.ts';
import { actBuilding, advanceBuildingMinute, buildingEngine, openBuilding } from './hf-game.ts';
import { type BuildingCheckpoint, HF_MINUTE } from './hf-run.ts';
import type { BuildingEdition, BuildingWorld } from './hf-world.ts';

/** Part of the recorded time replayed so far, from 0 to 1. */
export type ReplayProgress = (done: number) => void;

/** Play every recorded command again through the ordinary game route. */
function playAgain(
  source: BuildingWorld,
  recorded: BuildingCheckpoint<BuildingWorld>,
  onProgress?: ReplayProgress,
): BuildingWorld {
  const arrivals = recorded.arrivals.map((person) => {
    if (!person.portable) throw new Error('An arrival has no earlier history.');
    return {
      ...emptyPortableOpening(openingPerson(person.id as Rid, source.version)),
      portable: {
        person: validatePortablePerson(person.portable.person),
        mapping: structuredClone(person.portable.mapping),
      },
    };
  });
  const { days, dayMs } = buildingSpec(source.seed, source.version).definitions.calendar;
  const calendarEnd = (Math.max(...days.map((day) => day.start)) + dayMs) / HF_MINUTE;
  if (source.minute >= calendarEnd || source.applied !== source.inputs.length)
    throw new Error('The recorded game exceeds its authored calendar or has unapplied commands.');
  const world = openBuilding(
    source.seed,
    source.version as BuildingEdition,
    arrivals,
    source.nativeLife ?? [],
  );
  // Another HF version would give another week. Say so before playing it.
  if (canonicalPersona(buildingEngine(world).checkpoint().engine) !== canonicalPersona(recorded.engine))
    throw new Error('The recorded game needs another HF version.');
  const opening = world.minute;
  function advanceTo(minute: number): void {
    if (minute < world.minute) throw new Error('A recorded command precedes the current game time.');
    while (world.minute < minute) {
      if (world.phase !== 'day')
        throw new Error('The recorded game needs an actual page-turn command at this boundary.');
      const before = world.minute;
      advanceBuildingMinute(world);
      if (world.minute <= before || world.minute > minute)
        throw new Error('The recorded game cannot reach this command time.');
      onProgress?.((world.minute - opening) / (source.minute - opening));
    }
  }
  for (const input of source.inputs) {
    const { at, ...command } = input;
    advanceTo(at);
    actBuilding(world, command);
  }
  advanceTo(source.minute);
  return world;
}

/** Play a recorded game again and require the same building, people and hashes at its last minute. */
export function replayBuilding(checkpoint: unknown, onProgress?: ReplayProgress): BuildingWorld {
  try {
    const recorded = checkpoint as BuildingCheckpoint<BuildingWorld>;
    const world = playAgain(decodeBuildingWorld(recorded.world), recorded, onProgress);
    if (canonicalPersona(buildingEngine(world).checkpoint()) !== canonicalPersona(recorded))
      throw new Error('The replayed building differs from the recorded game.');
    return world;
  } catch (cause) {
    throw new Error('This notebook cannot be opened by this game version. Start fresh. Keep the file.', {
      cause,
    });
  }
}
