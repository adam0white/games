/** Shared types for the code-drawn scene. No DOM here: tests import this in node. */

export type Look = 'ink' | 'lamp' | 'off';
export const LOOKS = ['ink', 'lamp', 'off'] as const satisfies readonly Look[];

export const PLACES = [
  'bed',
  'home',
  'phone',
  'depot',
  'canteen',
  'yard',
  'bus',
  'aylin',
  'bowling',
  // Halil's town. These ids all begin `hl-`, and no rule written for Dilan's moments matches them.
  'hl-kitchen',
  'hl-landing',
  'hl-street',
  'hl-gate',
  'hl-clinic',
  'hl-grave',
] as const;
export type Place = (typeof PLACES)[number];

export const PEOPLE = ['dilan', 'aylin', 'ece', 'murat', 'halil', 'selin', 'riza', 'hacer', 'osman'] as const;
export type Person = (typeof PEOPLE)[number];

/** What she does after a suggestion. `later` is the simulation's "deferred" verdict. */
export const ACT_KINDS = ['agree', 'own', 'refuse', 'insisted', 'timeout', 'later'] as const;
export type ActKind = (typeof ACT_KINDS)[number];

export type Voice = 'pencil' | 'you';

export type PropValue = boolean | number;
export type Props = Record<string, PropValue>;

export interface Mood {
  /** 0 rested .. 1 exhausted: slumps her and slows every movement. */
  tired: number;
  /** 0 easy .. 1 wound up: lifts her shoulders and quickens small movements. */
  tense: number;
}

export interface SceneSpec {
  place: Place | string;
  minuteOfDay: number;
  day: number;
  /** Whose head the voices are in: the figure that acts. Dilan, unless the place is one of Halil's. */
  lead?: Person;
  /** Anyone besides the lead. Unknown names are ignored. */
  people?: readonly string[];
  mood?: Partial<Mood>;
  props?: Props;
}

export interface MountOptions {
  look: Look;
  reducedMotion: boolean;
  sound: boolean;
}

export interface SceneHandle {
  show(spec: SceneSpec): void;
  act(kind: ActKind): void;
  voice(who: Voice): void;
  /** One-shot sound that belongs to the game clock, not to a scene: the last-seconds tick. */
  tick(): void;
  setLook(look: Look): void;
  setSound(on: boolean): void;
  setReducedMotion(on: boolean): void;
  /** Lab and tests: hold the running act at `ms` so a still can be compared. */
  freezeAct(ms: number): void;
  destroy(): void;
}
