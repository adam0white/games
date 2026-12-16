/** What the thaw page says about the year ahead. Every number is the rule's own; nothing here changes the village. */
import { SECTION_IDS, type SectionId, theSection } from './config.ts';
import { grainCount, sackWords } from './grain.ts';
import { HARVEST_DAY } from './life.ts';
import { isWatcher, nameOf, personOf } from './people.ts';
import { EAT_PER_HEAD, SOW_SEED, SOWN_FLOOR, SPRING_DAY } from './season.ts';
import type { WatchState } from './state.ts';
import { fearedSection } from './voices.ts';

export interface Ahead {
  /** Where the grain went at the thaw, and what that does to the harvest and to next winter. */
  granary: string[];
  /** One thing this winter left open. */
  reason: string;
}

export function aheadOf(s: WatchState): Ahead {
  return { granary: granaryWords(s), reason: reasonToGoOn(s) };
}

function granaryWords(s: WatchState): string[] {
  const { eaten, hungry } = s.yearGrain;
  const sown = s.yearGrain.sown ?? 1;
  const seed = s.hardship ? SOW_SEED * sown : 0;
  const out = [
    hungry
      ? `It is ${HARVEST_DAY - SPRING_DAY} days to the harvest. ${
          eaten > 0
            ? `The last ${sackWords(eaten)} must feed everyone until then, and that is not enough.`
            : 'There is no grain left to feed anyone until then.'
        }`
      : `It is ${HARVEST_DAY - SPRING_DAY} days to the harvest. ${sackWords(eaten)} ${
          eaten === 1 ? 'is' : 'are'
        } set aside to feed everyone until then${seed > 0 ? `, and ${grainCount(seed)} more to sow the fields` : ''}. ${
          grainCount(s.grain) > 0
            ? `That leaves ${sackWords(s.grain)} in the granary.`
            : 'That empties the granary.'
        }`,
  ];
  if (s.hardship && sown < 1)
    out.push(
      sown <= 0
        ? `There was no seed to sow, so the harvest will be about ${Math.round(SOWN_FLOOR * 100)} sacks for every 100 of a full one.`
        : 'There was too little seed for every field, so the harvest will be smaller.',
    );
  if (s.hardship && hungry)
    out.push(
      'After a hungry spring the watchers start the next winter weak, and they tire sooner. If the next spring is hungry too, and the granary holds less than half of what people need, the village ends.',
    );
  return out;
}

/** The first of these that is true of this winter. */
function reasonToGoOn(s: WatchState): string {
  const lost = s.farewells.findLast(
    (f) => f.minute >= s.remembered && s.cast[f.who]?.status === 'dead' && s.cast[f.who]?.stood === true,
  );
  if (lost)
    return `${lost.name} is dead. Someone else must take ${
      s.cast[lost.who]?.sex === 'female' ? 'her' : 'his'
    } place on the wall, and you will choose who.`;
  let afraid: { name: string; section: SectionId; level: number } | null = null;
  for (const p of s.community.people) {
    if (!isWatcher(s, p) || !personOf(s, p.id)?.body.alive) continue;
    const f = fearedSection(p);
    if (f && f.level > 0.15 && f.level > (afraid?.level ?? 0))
      afraid = { name: nameOf(s, p.id), section: f.section, level: f.level };
  }
  if (afraid)
    return `${afraid.name} came out of this winter afraid of ${theSection(afraid.section)}. Will you ask ${afraid.name} to stand there again?`;
  const times = (id: SectionId) => s.yearGrain.breaches[id] ?? 0;
  const worst = SECTION_IDS.reduce((a, b) => (times(b) > times(a) ? b : a));
  if (times(worst) > 1)
    return `Raiders got over ${theSection(worst)} ${times(worst)} times this winter. Next winter you can guard it better.`;
  if (s.yearGrain.hungry)
    return 'The spring is hungry. Can the village fill the granary before the next winter?';
  return `One question is still open. ${s.volume.question}`;
}
