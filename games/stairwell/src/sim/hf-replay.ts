/** Rebuild the complete game through its ordinary input route. Archived initial
 * portable authoring is provenance; this module never grants shelf ownership.
 */

import { canonicalPersona, validatePortablePerson } from '@adam0white/lab-client';
import type { Rid } from './building-cast.ts';
import { decodeBuildingWorld } from './building-decode.ts';
import { emptyPortableOpening, openingPerson } from './hf-authoring.ts';
import {
  actBuilding,
  advanceBuildingMinute,
  buildingEngine,
  openBuilding,
  restoreBuilding,
} from './hf-game.ts';
import { type BuildingCheckpoint, HF_MINUTE } from './hf-run.ts';
import type { BuildingEdition, BuildingWorld } from './hf-world.ts';

type Archive = BuildingCheckpoint<BuildingWorld>['archive'];
/** Part of the recorded history replayed so far, from 0 to 1. Null means the
 * remaining work cannot be measured. */
export type ReplayProgress = (done: number | null) => void;

/** Play every recorded command again through the ordinary game route. */
function playAgain(
  source: BuildingWorld,
  archive: Archive,
  onProgress?: ReplayProgress,
  opened?: (world: BuildingWorld) => void,
): BuildingWorld {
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
    (Math.max(...days.map((day) => day.start)) + archive.initial.spec.definitions.calendar.dayMs) / HF_MINUTE;
  if (source.minute >= calendarEnd || source.applied !== source.inputs.length)
    throw new Error('The recorded game exceeds its authored calendar or has unapplied commands.');
  const world = openBuilding(
    source.seed,
    source.version as BuildingEdition,
    arrivals,
    source.nativeLife ?? [],
  );
  opened?.(world);
  const steps = archive.current.counters.nextTransaction - 1;
  const report = () => {
    if (steps > 0) onProgress?.(Math.min(1, buildingEngine(world).steps / steps));
  };
  function advanceTo(minute: number): void {
    if (minute < world.minute) throw new Error('A recorded command precedes the current game time.');
    while (world.minute < minute) {
      if (world.phase !== 'day')
        throw new Error('The recorded game needs an actual page-turn command at this boundary.');
      const before = world.minute;
      advanceBuildingMinute(world);
      if (world.minute <= before || world.minute > minute)
        throw new Error('The recorded game cannot reach this command time.');
      report();
    }
  }
  for (const input of source.inputs) {
    const { at, ...command } = input;
    advanceTo(at);
    actBuilding(world, command);
    report();
  }
  advanceTo(source.minute);
  return world;
}

/** Open a saved game with one execution of its history instead of two. Nothing
 * stored in the save becomes live: the game is played again from its recorded
 * commands, and the result must equal the complete save, including the archived
 * history, people and hashes. Anything else, including an opening that needs the
 * legacy math recovery, gets the complete check in replayBuilding. */
export function resumeBuilding(checkpoint: unknown, onProgress?: ReplayProgress): BuildingWorld {
  const world = replayOnce(checkpoint, onProgress);
  if (world) return world;
  onProgress?.(null);
  return replayBuilding(checkpoint);
}

function replayOnce(checkpoint: unknown, onProgress?: ReplayProgress): BuildingWorld | undefined {
  try {
    const saved = checkpoint as BuildingCheckpoint<BuildingWorld>;
    const source = decodeBuildingWorld(saved.world);
    const world = playAgain(source, saved.archive, onProgress, (opened) => {
      // Do not spend a whole replay on an opening that already differs.
      if (
        canonicalPersona(buildingEngine(opened).exportArchive().initial) !==
        canonicalPersona(saved.archive.initial)
      )
        throw new Error('The recorded opening needs the complete check.');
    });
    return canonicalPersona(buildingEngine(world).checkpoint()) === canonicalPersona(saved)
      ? world
      : undefined;
  } catch {
    // The complete check owns every refusal and its message.
    return undefined;
  }
}

export function replayBuilding(checkpoint: unknown): BuildingWorld {
  try {
    const source = restoreBuilding(checkpoint);
    const expected = buildingEngine(source).checkpoint();
    const world = playAgain(source, expected.archive);
    if (canonicalPersona(buildingEngine(world).checkpoint()) !== canonicalPersona(expected))
      throw new Error('The complete host state or HF archive differs from the recorded game.');
    return world;
  } catch (cause) {
    throw new Error('This notebook cannot be opened by this game version. Start fresh. Keep the file.', {
      cause,
    });
  }
}
