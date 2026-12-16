/**
 * The scene's own plain data. `adapter.ts` builds it from the game's `Frame`; the painters, the layout, the
 * describer and the lab page read nothing else. Everything here is what the Keeper can already see or be told:
 * the scene never shows a hidden cause that the game's frame keeps in the dark.
 */

export const WALL_IDS = ['west', 'gate', 'mill', 'east'] as const;
export type WallId = (typeof WALL_IDS)[number];

/** `off` draws nothing: the game keeps its own map. */
export type SceneLook = 'ink' | 'ember' | 'off';
export const SCENE_LOOKS: readonly SceneLook[] = ['ink', 'ember', 'off'];

export type ScenePhase =
  | 'dusk'
  | 'nightfall'
  | 'night'
  | 'midnight'
  | 'small-hours'
  | 'before-dawn'
  | 'dawn'
  | 'day';
export const SCENE_PHASES: readonly ScenePhase[] = [
  'dusk',
  'nightfall',
  'night',
  'midnight',
  'small-hours',
  'before-dawn',
  'dawn',
  'day',
];

export type Weather = 'clear' | 'snow' | 'wind' | 'storm';
export const WEATHERS: readonly Weather[] = ['clear', 'snow', 'wind', 'storm'];

/** Which silhouette is drawn. `keeper` is the lamplighter: the player. */
export type Build = 'adult' | 'elder' | 'young' | 'child' | 'keeper';

/**
 * What a person visibly is. `unseen` is a figure on the wall outside the lantern's light: the game shows only
 * that somebody stands there, so the scene draws a dim outline with no posture.
 */
export type Condition =
  | 'awake'
  | 'tired'
  | 'asleep'
  | 'afraid'
  | 'frozen'
  | 'hurt'
  | 'down'
  | 'praying'
  | 'resting'
  | 'unseen';
export const CONDITIONS: readonly Condition[] = [
  'awake',
  'tired',
  'asleep',
  'afraid',
  'frozen',
  'hurt',
  'down',
  'praying',
  'resting',
  'unseen',
];

export interface SlotRef {
  wall: WallId;
  /** 0-based along the wall, left to right. */
  slot: number;
}

export type Whereabouts =
  | ({ kind: 'post' } & SlotRef)
  | { kind: 'hall' }
  | { kind: 'home' }
  | { kind: 'village' }
  | { kind: 'away' };

export interface ScenePerson {
  id: string;
  name: string;
  build: Build;
  female: boolean;
  limp: boolean;
  /** Stands the wall in winter. Others (children, the very old) are drawn by their homes in daylight only. */
  watcher: boolean;
  /** Where the Keeper posted them, whether or not they are there. */
  assigned: SlotRef | null;
  /** Where they are now. */
  at: Whereabouts;
  condition: Condition;
  /** The wall their house sits behind, and which of that wall's houses. */
  homeWall: WallId;
  house: number;
  /** In the lantern's light now. */
  lit: boolean;
  /** One word for why a posted watcher is not at the post, as the Keeper knows it ("afraid", "home"). */
  why: string | null;
}

export interface SceneWall {
  id: WallId;
  name: string;
  /** Posts that can be stood: two, three on a raised wall, none on a fallen one. */
  slots: number;
  fallen: boolean;
  raised: boolean;
  /** The scout named this approach. */
  warned: boolean;
  /** How loud the bell is here, 0..1. */
  bellCarry: number;
  /** Something got over this wall tonight. */
  breached: boolean;
}

export interface SceneThreat {
  id: number;
  /** `unknown` is movement in the dark: no shape yet. */
  kind: 'wolf' | 'thief' | 'unknown';
  wall: WallId;
  /** 1 at the treeline, 0 at the wall. */
  distance: number;
  state: 'approaching' | 'at-wall' | 'over' | 'fled';
  /** At the wall: how far up it has climbed, 0..1. */
  climb: number;
  hurt: boolean;
  /** Over the wall and carrying grain away. */
  carrying: boolean;
}

export interface SceneHouse {
  wall: WallId;
  lit: boolean;
  ruin: boolean;
}

export interface SceneState {
  phase: ScenePhase;
  /** 0 at nightfall, 1 at dawn. */
  progress: number;
  /** 0 new moon, 0.5 full, 1 new again. */
  moon: number;
  weather: Weather;
  /** How much of the ground is free of snow: 0 in winter, 1 in the open seasons. */
  bare: number;
  walls: SceneWall[];
  people: ScenePerson[];
  /** `x` is a wall index along the wall (0 west .. 3 east, fractions while walking); `lit` is the wall it lights. */
  lantern: { x: number; lit: WallId | null };
  bell: { strands: number; of: number; snapped: boolean; swinging: boolean; big: boolean };
  threats: SceneThreat[];
  /** Walls with tracks in the snow beyond them. */
  tracks: WallId[];
  /** Sacks now and at dusk; `food` and `seed` are the two marked lines (seed is the higher). */
  grain: { sacks: number; atDusk: number; food: number; seed: number };
  houses: SceneHouse[];
  selected: string | null;
  requestReplies: (SceneEvent & { id: string })[];
}

export type SceneEventKind =
  | 'wolf-approach'
  | 'wolf-turned'
  | 'breach'
  | 'thief-at-wall'
  | 'thief-repelled'
  | 'freeze'
  | 'leave-post'
  | 'relief'
  | 'bell'
  | 'grain-taken'
  | 'arrival'
  | 'dawn'
  | 'call'
  | 'nod'
  | 'refuse'
  | 'no-answer';
export const SCENE_EVENTS: readonly SceneEventKind[] = [
  'wolf-approach',
  'wolf-turned',
  'breach',
  'thief-at-wall',
  'thief-repelled',
  'freeze',
  'leave-post',
  'relief',
  'bell',
  'grain-taken',
  'arrival',
  'dawn',
  'call',
  'nod',
  'refuse',
  'no-answer',
];

export interface SceneEvent {
  kind: SceneEventKind;
  where: WallId | null;
  who: string | null;
}

export type SceneHit =
  | { kind: 'person'; id: string }
  | ({ kind: 'slot' } & SlotRef)
  | { kind: 'wall'; wall: WallId }
  | { kind: 'store' }
  | { kind: 'bell' }
  | { kind: 'hall' }
  | { kind: 'house'; wall: WallId; index: number }
  | null;

export function wallIndex(id: WallId): number {
  return WALL_IDS.indexOf(id);
}

export function isNight(phase: ScenePhase): boolean {
  return phase !== 'dusk' && phase !== 'dawn' && phase !== 'day';
}

/** A quiet village, for the first paint and for tests. */
export function emptyScene(): SceneState {
  return {
    phase: 'dusk',
    progress: 0,
    moon: 0.5,
    weather: 'clear',
    bare: 0,
    walls: WALL_IDS.map((id) => ({
      id,
      name: { west: 'West wall', gate: 'Gate', mill: 'Mill wall', east: 'East wall' }[id],
      slots: 2,
      fallen: false,
      raised: false,
      warned: false,
      bellCarry: 1,
      breached: false,
    })),
    people: [],
    lantern: { x: 1, lit: 'gate' },
    bell: { strands: 6, of: 6, snapped: false, swinging: false, big: false },
    threats: [],
    tracks: [],
    grain: { sacks: 20, atDusk: 20, food: 5, seed: 9 },
    houses: WALL_IDS.map((wall) => ({ wall, lit: true, ruin: false })),
    selected: null,
    requestReplies: [],
  };
}
