/**
 * Pure: the game's `Frame` (what the Keeper can see) to the scene's `SceneState`, and the short moments to play
 * when one scene state follows another. Types only are imported from the sim, so this adds nothing to a bundle.
 *
 * Derived, not simulated (the sim has none of these; each is a pure function of the frame, so a replay draws the
 * same picture): the moon, the weather, which windows are lit, and the tracks beyond the wall the scout named.
 */
import type { Frame, FrameWatcher } from '../../sim/view.ts';
import {
  type Build,
  type Condition,
  isNight,
  type SceneEvent,
  type SceneHouse,
  type ScenePerson,
  type ScenePhase,
  type SceneState,
  type SceneThreat,
  type SlotRef,
  WALL_IDS,
  type WallId,
  type Weather,
  type Whereabouts,
} from './types.ts';

/** The frame fields the scene reads. A test can hand-build this much. */
export type SceneSource = Pick<
  Frame,
  | 'phase'
  | 'clock'
  | 'nightProgress'
  | 'lit'
  | 'lantern'
  | 'sections'
  | 'watchers'
  | 'villagers'
  | 'seen'
  | 'motion'
  | 'grain'
  | 'grainAtDusk'
  | 'need'
  | 'rope'
  | 'bellSwinging'
  | 'bellCarry'
  | 'bigBell'
  | 'warned'
  | 'warnedAlso'
  | 'alerts'
  | 'requestReplies'
  | 'homes'
  | 'ruins'
  | 'year'
  | 'winter'
>;

export interface AdapterOptions {
  /** Who the panel has open. */
  selected?: string | null;
  /** Sacks the spring sowing takes (`SOW_SEED` in the sim): the seed line stands this far above the food line. */
  seedSacks?: number;
  /** Time passing between two pages: the light of the hour, and the weather of each day when whole days pass. */
  passing?: { light: ScenePhase; day?: number };
}

/** Strands drawn on the bell rope; the same count as the game's `Rope` part. */
export const ROPE_STRANDS = 6;

const REPLY_MOMENT = {
  begun: 'nod',
  refused: 'refuse',
  deferred: 'refuse',
  modified: 'refuse',
  'no-answer': 'no-answer',
} as const;

function unit(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function textHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The phases with no snow. A winter's day has daylight and snow. */
const OPEN_SEASONS = new Set<Frame['phase']>(['spring', 'summer', 'fair', 'autumn']);

export function scenePhase(phase: Frame['phase'], clock: number): ScenePhase {
  if (phase === 'goal' || phase === 'dusk') return 'dusk';
  if (phase === 'dawn' || phase === 'fallen') return 'dawn';
  if (phase !== 'night') return 'day';
  const h = Math.floor(clock / 60);
  if (h >= 18 && h < 20) return 'nightfall';
  if (h >= 20 && h < 23) return 'night';
  if (h >= 23 || h < 1) return 'midnight';
  if (h >= 1 && h < 4) return 'small-hours';
  return 'before-dawn';
}

/** Derived: the moon moves an eighth of its cycle each watched night. */
export function moonFor(year: number, night: number): number {
  return ((((year * 3 + night) % 8) + 8) % 8) / 8;
}

/** Derived: one weather per night, mostly clear or snowing. */
export function weatherFor(year: number, night: number): Weather {
  const r = unit(year, night);
  return r < 0.38 ? 'clear' : r < 0.74 ? 'snow' : r < 0.9 ? 'wind' : 'storm';
}

function slotOf(f: SceneSource, post: string | null): SlotRef | null {
  if (!post) return null;
  for (const sec of f.sections) {
    const slot = sec.posts.findIndex((p) => p.id === post);
    if (slot >= 0) return { wall: sec.id, slot };
  }
  return null;
}

function buildOf(age: FrameWatcher['age']): Build {
  return age === 'old' ? 'elder' : age === 'young' ? 'young' : age === 'child' ? 'child' : 'adult';
}

function conditionOf(w: FrameWatcher, night: boolean): Condition {
  if (w.posture === 'figure') return night && w.post !== null ? 'unseen' : 'awake';
  if (w.posture === 'down') return 'down';
  if (w.posture === 'frozen') return 'frozen';
  if (w.posture === 'doze') return 'asleep';
  if (w.signs?.hurt) return 'hurt';
  if (w.signs?.afraid) return 'afraid';
  if (w.posture === 'pray') return 'praying';
  if (w.signs?.tired) return 'tired';
  if (w.posture === 'sit' || w.posture === 'eat') return 'resting';
  return 'awake';
}

/**
 * Derived: exactly `homes` houses and `ruins` burnt ones, spread along the walls by where villagers live (a wall
 * with few villagers may get none: `sceneStateFrom` then houses them behind the nearest wall that has one), and
 * which windows are lit. A window is lit at dusk and dawn; at night each house goes dark at its own hour, and a house whose
 * watcher is on the wall keeps its light longer.
 */
function housesOf(f: SceneSource, phase: ScenePhase, progress: number, people: ScenePerson[]): SceneHouse[] {
  const perWall = WALL_IDS.map((wall) => f.villagers.filter((v) => v.home === wall).length);
  const count = Math.max(1, Math.min(12, f.homes));
  const given: number[] = perWall.map(() => 0);
  let left = count;
  for (let guard = 0; left > 0 && guard < 40; guard++) {
    // The wall with the most villagers per house gets the next house.
    let best = 0;
    let bestLoad = -1;
    for (const [i, n] of perWall.entries()) {
      const load = (n + 0.5) / ((given[i] ?? 0) + 1);
      if (load > bestLoad) {
        bestLoad = load;
        best = i;
      }
    }
    given[best] = (given[best] ?? 0) + 1;
    left--;
  }
  const houses: SceneHouse[] = [];
  for (const [i, wall] of WALL_IDS.entries()) {
    for (let k = 0; k < (given[i] ?? 0); k++) {
      const sleepsAt = 0.12 + unit(i * 7 + k, f.year) * 0.3;
      const waiting = people.some(
        (p) => p.homeWall === wall && p.house === k && p.watcher && p.at.kind === 'post',
      );
      const someoneHome = people.some(
        (p) => p.homeWall === wall && p.house === k && p.watcher && p.at.kind === 'home',
      );
      const lit = !isNight(phase)
        ? phase !== 'day'
        : someoneHome || progress < sleepsAt + (waiting ? 0.3 : 0) || progress > 0.93;
      houses.push({ wall, lit, ruin: false });
    }
  }
  for (let r = 0; r < Math.min(3, f.ruins); r++)
    houses.push({ wall: WALL_IDS[(r * 3 + 3) % 4] ?? 'east', lit: false, ruin: true });
  return houses;
}

export function sceneStateFrom(f: SceneSource, options: AdapterOptions = {}): SceneState {
  const phase = options.passing?.light ?? scenePhase(f.phase, f.clock);
  const night = isNight(phase);
  const progress = night ? Math.max(0, Math.min(1, f.nightProgress)) : phase === 'dusk' ? 0 : 1;
  const watching = phase === 'dusk' || night;
  const nightNo = f.winter?.night ?? 0;
  const housesPerWall = new Map<WallId, number>();
  const sexOf = new Map(f.villagers.map((v) => [v.id, v.female]));

  const whyOf = new Map<string, string>();
  for (const sec of f.sections)
    for (const p of sec.posts) if (p.posted && p.empty) whyOf.set(p.posted, p.empty.why);

  const people: ScenePerson[] = f.watchers.map((w) => {
    const here = slotOf(f, w.post);
    const at: Whereabouts = here
      ? { kind: 'post', ...here }
      : w.place === 'hall' || w.place === 'home' || w.place === 'away'
        ? { kind: w.place }
        : { kind: 'village' };
    return {
      id: w.id,
      name: w.name,
      build: buildOf(w.age),
      female: sexOf.get(w.id) ?? false,
      limp: w.limp,
      watcher: true,
      assigned: watching ? slotOf(f, w.posted) : null,
      at,
      condition: conditionOf(w, night),
      homeWall: w.home,
      house: 0,
      lit: w.lit,
      why: whyOf.get(w.id) ?? null,
    };
  });
  const watcherIds = new Set(people.map((p) => p.id));
  for (const v of f.villagers) {
    if (watcherIds.has(v.id)) continue;
    people.push({
      id: v.id,
      name: v.name,
      build: buildOf(v.age),
      female: v.female,
      limp: v.limp,
      watcher: false,
      assigned: null,
      at: { kind: night ? 'home' : 'village' },
      condition: 'awake',
      homeWall: v.home,
      house: 0,
      lit: false,
      why: null,
    });
  }

  const houses = housesOf(f, phase, progress, people);
  for (const h of houses) if (!h.ruin) housesPerWall.set(h.wall, (housesPerWall.get(h.wall) ?? 0) + 1);
  for (const p of people) {
    if (!housesPerWall.has(p.homeWall)) {
      // No house was drawn behind their own wall: they live behind the nearest wall that has one.
      const at = WALL_IDS.indexOf(p.homeWall);
      const near = [...housesPerWall.keys()].sort(
        (a, b) => Math.abs(WALL_IDS.indexOf(a) - at) - Math.abs(WALL_IDS.indexOf(b) - at),
      )[0];
      if (near) p.homeWall = near;
    }
    p.house = textHash(p.id) % Math.max(1, housesPerWall.get(p.homeWall) ?? 1);
  }
  // Windows depend on who lives where, so they are settled after the houses are given out.
  const lit = housesOf(f, phase, progress, people);

  const threats: SceneThreat[] = [];
  for (const t of f.seen)
    threats.push({
      id: t.id,
      kind: t.kind,
      wall: t.section,
      distance: Math.max(0, Math.min(1, 1 - t.pos)),
      state:
        t.state === 'coming'
          ? 'approaching'
          : t.state === 'foot'
            ? 'at-wall'
            : t.state === 'in'
              ? 'over'
              : 'fled',
      climb: t.climb,
      hurt: t.hurt,
      carrying: t.took,
    });
  for (const m of f.motion)
    threats.push({
      id: m.id,
      kind: 'unknown',
      wall: m.section,
      distance: m.foot ? 0 : Math.max(0, Math.min(1, 1 - m.pos)),
      state: m.foot ? 'at-wall' : 'approaching',
      climb: 0,
      hurt: false,
      carrying: false,
    });

  const left = f.rope.snapped ? 0 : Math.max(1, Math.round(ROPE_STRANDS * (1 - f.rope.wear)));
  const seed = options.seedSacks ?? 4;
  return {
    phase,
    progress,
    moon: moonFor(f.year, nightNo),
    weather:
      options.passing?.day !== undefined
        ? weatherFor(f.year, options.passing.day)
        : phase === 'day'
          ? 'clear'
          : weatherFor(f.year, nightNo),
    bare: f.phase === 'thaw' ? 0.5 : OPEN_SEASONS.has(f.phase) ? 1 : 0,
    walls: f.sections.map((sec) => ({
      id: sec.id,
      name: sec.name,
      slots: sec.fallen ? 0 : sec.posts.length,
      fallen: sec.fallen,
      raised: sec.raised,
      warned: watching && (f.warned === sec.id || f.warnedAlso === sec.id),
      bellCarry: f.bellCarry[sec.id] ?? 1,
      breached:
        night &&
        (f.alerts.some((a) => a.kind === 'in' && a.section === sec.id) ||
          f.seen.some((t) => t.state === 'in' && t.section === sec.id)),
    })),
    people,
    lantern: { x: f.lantern.x, lit: f.lit },
    bell: {
      strands: left,
      of: ROPE_STRANDS,
      snapped: f.rope.snapped,
      swinging: f.bellSwinging,
      big: f.bigBell,
    },
    threats,
    tracks: watching ? [f.warned, ...(f.warnedAlso ? [f.warnedAlso] : [])] : [],
    grain: { sacks: f.grain, atDusk: Math.max(f.grain, f.grainAtDusk), food: f.need, seed: f.need + seed },
    houses: lit,
    selected: options.selected ?? null,
    requestReplies: f.requestReplies.map(({ id, who, section, kind }) => ({
      id,
      who,
      where: section,
      kind: REPLY_MOMENT[kind],
    })),
  };
}

/**
 * The title page's picture: this village at dusk, its windows and the Keeper's lantern lit on the side the scout
 * named, with the tracks beyond it. Nothing of a night in progress is drawn, so it is safe behind any saved page.
 */
export function titleSceneFrom(f: SceneSource): SceneState {
  const state = sceneStateFrom({
    ...f,
    phase: 'goal',
    seen: [],
    motion: [],
    alerts: [],
    requestReplies: [],
    bellSwinging: false,
  });
  return {
    ...state,
    lantern: { x: WALL_IDS.indexOf(f.warned), lit: f.warned },
    walls: state.walls.map((wall) => ({ ...wall, name: '' })),
    // A picture, not the posting board: those posted stand on the wall, and nobody wears a name.
    people: state.people.map((p) => ({
      ...p,
      name: '',
      condition: 'awake',
      assigned: null,
      at: p.assigned ? { kind: 'post', ...p.assigned } : p.at.kind === 'away' ? p.at : { kind: 'village' },
    })),
  };
}

function samePlace(a: Whereabouts, b: Whereabouts): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'post' && b.kind === 'post') return a.wall === b.wall && a.slot === b.slot;
  return true;
}

/**
 * The moments to play when `next` follows `prev`: pass each to `scene.event(kind, where, who)`.
 * The game plays `call` on input. The simulation records the result independently.
 */
export function sceneEventsBetween(prev: SceneState, next: SceneState): SceneEvent[] {
  const events: SceneEvent[] = [];
  const add = (kind: SceneEvent['kind'], where: WallId | null = null, who: string | null = null) => {
    if (!events.some((e) => e.kind === kind && e.where === where && e.who === who))
      events.push({ kind, where, who });
  };
  if (prev.phase !== 'dawn' && next.phase === 'dawn') add('dawn');
  if (!prev.bell.swinging && next.bell.swinging) add('bell', 'gate');
  const replies = new Set(prev.requestReplies.map((r) => r.id));
  for (const { id, kind, where, who } of next.requestReplies) if (!replies.has(id)) add(kind, where, who);

  const before = new Map(prev.threats.map((t) => [t.id, t]));
  for (const t of next.threats) {
    const was = before.get(t.id);
    if (t.state === 'approaching' && t.kind === 'wolf' && was?.kind !== 'wolf') add('wolf-approach', t.wall);
    if (!was) {
      if (t.state === 'at-wall' && t.kind === 'thief') add('thief-at-wall', t.wall);
      if (t.state === 'over') add('breach', t.wall);
      continue;
    }
    if (was.state === t.state && was.kind === t.kind) continue;
    if (t.state === 'fled') add(t.kind === 'thief' ? 'thief-repelled' : 'wolf-turned', t.wall);
    else if (t.state === 'over') add('breach', t.wall);
    else if (t.state === 'at-wall' && t.kind === 'thief') add('thief-at-wall', t.wall);
  }
  const night = isNight(next.phase);
  if (next.grain.sacks < prev.grain.sacks && (night || (isNight(prev.phase) && next.phase === 'dawn'))) {
    const over =
      next.threats.find((t) => t.state === 'over') ?? prev.threats.find((t) => t.state === 'at-wall');
    const newly = next.walls.find((w) => w.breached && !prev.walls.find((p) => p.id === w.id)?.breached);
    add('grain-taken', over?.wall ?? newly?.id ?? next.walls.find((w) => w.breached)?.id ?? null);
  }

  const people = new Map(prev.people.map((p) => [p.id, p]));
  for (const p of next.people) {
    if (!p.watcher) continue;
    const was = people.get(p.id);
    if (!was) {
      if (prev.people.length > 0) add('arrival', 'gate', p.id);
      continue;
    }
    if (p.condition === 'frozen' && was.condition !== 'frozen')
      add('freeze', p.at.kind === 'post' ? p.at.wall : null, p.id);
    if (!night || samePlace(was.at, p.at)) continue;
    if (was.at.kind === 'post' && p.at.kind !== 'post') add('leave-post', was.at.wall, p.id);
    else if (p.at.kind === 'post' && isNight(prev.phase)) add('relief', p.at.wall, p.id);
  }
  return events;
}
