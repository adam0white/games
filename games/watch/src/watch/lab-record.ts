import { type CastChapter, chapterPeople } from '../shared/cast-chapter.ts';

/**
 * What the lab is sent of a run: the version, the seed, the input log and the summary. The lab takes a limited number
 * of bytes a day, so people brought from another chapter go by name: the parts they bring with them can be megabytes.
 * Such a run cannot be rebuilt from its lab record alone. Every other one can.
 */
export function labRecord<T extends object>(run: T): Omit<T, 'castChapter'> & { cast?: string[] } {
  const { castChapter, ...rest } = run as T & { castChapter?: CastChapter };
  return {
    ...rest,
    ...(castChapter ? { cast: chapterPeople(castChapter).map((p) => p.input.parent.castId) } : {}),
  };
}
