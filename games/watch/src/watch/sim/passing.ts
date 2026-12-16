/**
 * What the page shows while time passes that nobody plays: the day between two watches, and the weeks from the last
 * night to the thaw. Everything here is read from the state and the events as they are computed. Nothing is made up
 * to fill the wait, and nothing here is kept.
 */

import type { SimEvent } from './actor.ts';
import { DAY, DUSK_START } from './config.ts';
import { dayOfYear, living } from './life.ts';
import { nameOf, personOf } from './people.ts';
import { DID, EVERY_DAY, listNames } from './remember.ts';
import { SPRING_DAY, winterEnd } from './season.ts';
import type { WatchState } from './state.ts';
import { buildFrame, type Frame } from './view.ts';

export interface PassingLine {
  /** The hour, or the day of the winter. */
  when: string;
  text: string;
}

export interface Passing {
  kind: 'day' | 'winter';
  /** The hour of the day, or the day of the winter. */
  when: string;
  /** How much of it has been lived, 0 to 1, by the village's own clock. */
  progress: number;
  /** The latest of what happened, oldest first. */
  lines: PassingLine[];
  /** The hour of the day (0 to 23), or the day of the winter. */
  at: number;
  /** The village as it stands, for the picture. */
  frame: Frame;
  /** How many live here, who has died since this stretch began, and what the granary holds in sacks. */
  living: number;
  died: string[];
  grain: number;
}

/** What is worth telling first. The rest follows in the order it was done. */
const FIRST = ['stand the wall', 'mend', 'gather stones', 'sling practice', 'mend and carry', 'work'];
const KEPT_LINES = 24;

/**
 * One sentence for each thing people finished, most telling first. At most `most`. With `told`, what one person has
 * done before is not said of them again.
 */
export function doneWords(
  s: WatchState,
  events: readonly SimEvent[],
  most: number,
  told?: Set<string>,
): string {
  const did = new Map<string, Set<string>>();
  for (const e of events) {
    if (e.kind !== 'finish' || e.status !== 'completed' || !e.action || !DID[e.action]) continue;
    if (e.personId === 'keeper' || !personOf(s, e.personId)) continue;
    if (told?.has(`${e.personId} ${e.action}`)) continue;
    told?.add(`${e.personId} ${e.action}`);
    const who = did.get(e.action) ?? new Set();
    did.set(e.action, who.add(nameOf(s, e.personId)));
  }
  const rank = (action: string) => {
    const at = FIRST.indexOf(action);
    return at < 0 ? FIRST.length : at;
  };
  return [...did]
    .sort(([a], [b]) => rank(a) - rank(b))
    .slice(0, most)
    .map(([action, who]) => `${listNames([...who])} ${DID[action]}.`)
    .join(' ');
}

/** The weeks to the thaw are shown this many days at a time. */
const STAGE_DAYS = 3;

/** Keeps the story of one stretch as it is lived. */
export class PassingStory {
  readonly kind: Passing['kind'];
  private readonly from: number;
  private readonly until: number;
  private readonly lines: PassingLine[] = [];
  private told: number;
  /** Over one day each thing a person does is told once. Over the weeks the same work is news again each day. */
  private readonly once: Set<string> | undefined;

  /** The winter so far, a few days at a time. The last stage is the thaw's eve. */
  readonly stages: Passing[] = [];

  /** `s` is the dawn page the stretch starts from, or a later midnight of one begun at minute `from`. */
  constructor(s: WatchState, from = s.minute) {
    this.kind = s.winterNight >= s.winter.nights ? 'winter' : 'day';
    this.from = from;
    this.until = this.kind === 'winter' ? winterEnd(s) : Math.floor(s.minute / DAY) * DAY + DUSK_START;
    this.told = s.chronicle.length;
    this.once = this.kind === 'day' ? new Set() : undefined;
  }

  /** Takes in one lived part. */
  tell(s: WatchState, events: readonly SimEvent[], over = false): void {
    const when = this.when(s);
    // What the chronicle wrote (a death, a quarrel, a birth) comes before the day's work.
    const written = s.chronicle.slice(this.told).map((l) => l.text);
    this.told = s.chronicle.length;
    const told = this.kind === 'winter' ? events.filter((e) => !EVERY_DAY.has(e.action ?? '')) : events;
    const done = doneWords(s, told, 2, this.once);
    for (const text of done ? [...written, done] : written) this.lines.push({ when, text });
    this.lines.splice(0, Math.max(0, this.lines.length - KEPT_LINES));
    if (this.kind === 'winter' && s.minute % DAY === 0 && (over || this.day(s) % STAGE_DAYS === 0))
      if (this.stages.at(-1)?.at !== this.day(s)) this.stages.push(this.view(s));
  }

  /** A day of the winter is told when it is over, at the midnight after it. */
  private day(s: WatchState): number {
    return dayOfYear(s) + (s.minute % DAY > 0 ? 1 : 0);
  }

  private when(s: WatchState): string {
    if (this.kind === 'winter') {
      const left = Math.max(0, SPRING_DAY - this.day(s));
      return left === 0 ? 'The thaw' : left === 1 ? '1 day to the thaw' : `${left} days to the thaw`;
    }
    const clock = s.minute % DAY;
    return `${String(Math.floor(clock / 60)).padStart(2, '0')}:${String(clock % 60).padStart(2, '0')}`;
  }

  view(s: WatchState): Passing {
    return {
      kind: this.kind,
      when: this.when(s),
      progress: Math.max(0, Math.min(1, (s.minute - this.from) / Math.max(1, this.until - this.from))),
      lines: [...this.lines],
      at: this.kind === 'winter' ? this.day(s) : Math.floor((s.minute % DAY) / 60),
      frame: buildFrame(s, 0, false),
      living: living(s).length,
      died: Object.values(s.cast)
        .filter((v) => v.status === 'dead' && (v.until ?? 0) >= this.from)
        .map((v) => v.name),
      grain: s.grain,
    };
  }
}
