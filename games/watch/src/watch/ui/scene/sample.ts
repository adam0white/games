/**
 * Pure sample data for the lab page and the tests: the year-one cast, a few still scenes, and a scripted
 * three-minute night in which every kind of moment happens once.
 */
import {
  type Condition,
  emptyScene,
  type SceneEvent,
  type SceneEventKind,
  type ScenePerson,
  type SceneState,
  type SceneThreat,
  type WallId,
  type Whereabouts,
} from './types.ts';

function person(
  id: string,
  name: string,
  build: ScenePerson['build'],
  female: boolean,
  homeWall: WallId,
  house: number,
): ScenePerson {
  return {
    id,
    name,
    build,
    female,
    limp: false,
    watcher: true,
    assigned: null,
    at: { kind: 'village' },
    condition: 'awake',
    homeWall,
    house,
    lit: false,
    why: null,
  };
}

/** Dusk on the first night: six watchers in the village, nobody posted yet. */
export function sampleVillage(): SceneState {
  const s = emptyScene();
  s.people = [
    person('tamar', 'Tamar', 'adult', true, 'gate', 0),
    person('kian', 'Kian', 'young', false, 'gate', 1),
    person('samira', 'Samira', 'adult', true, 'mill', 0),
    person('idris', 'Idris', 'elder', false, 'west', 0),
    person('danyal', 'Danyal', 'adult', false, 'east', 0),
    person('meryem', 'Meryem', 'young', true, 'mill', 0),
  ];
  s.houses = [
    { wall: 'west', lit: true, ruin: false },
    { wall: 'gate', lit: true, ruin: false },
    { wall: 'gate', lit: true, ruin: false },
    { wall: 'mill', lit: true, ruin: false },
    { wall: 'east', lit: true, ruin: false },
  ];
  s.weather = 'snow';
  s.moon = 0.4;
  return s;
}

const find = (s: SceneState, id: string): ScenePerson => {
  const p = s.people.find((x) => x.id === id);
  if (!p) throw new Error(`no sample person ${id}`);
  return p;
};

function post(s: SceneState, id: string, wall: WallId, slot: number): void {
  const p = find(s, id);
  p.assigned = { wall, slot };
  p.at = { kind: 'post', wall, slot };
}

/** Light a wall: its watchers show how they are, the rest of the wall is figures in the dark. */
function light(s: SceneState, wall: WallId | null, x?: number): void {
  s.lantern = { x: x ?? (wall ? ['west', 'gate', 'mill', 'east'].indexOf(wall) : s.lantern.x), lit: wall };
  for (const p of s.people) {
    if (p.at.kind !== 'post') continue;
    p.lit = p.at.wall === wall;
    if (!p.lit) p.condition = 'unseen';
    else if (p.condition === 'unseen') p.condition = 'awake';
  }
}

function setCondition(s: SceneState, id: string, condition: Condition): void {
  find(s, id).condition = condition;
}

function move(s: SceneState, id: string, at: Whereabouts, why: string | null = null): void {
  const p = find(s, id);
  p.at = at;
  p.why = why;
  p.lit = at.kind === 'post' && at.wall === s.lantern.lit;
  if (at.kind !== 'post') p.condition = 'awake';
}

function threat(s: SceneState, t: Partial<SceneThreat> & Pick<SceneThreat, 'id' | 'wall'>): void {
  const old = s.threats.find((x) => x.id === t.id);
  const next: SceneThreat = {
    kind: 'unknown',
    distance: 0.8,
    state: 'approaching',
    climb: 0,
    hurt: false,
    carrying: false,
    ...old,
    ...t,
  };
  s.threats = [...s.threats.filter((x) => x.id !== t.id), next];
}

function windows(s: SceneState, lit: number): void {
  let n = 0;
  for (const h of s.houses) if (!h.ruin) h.lit = n++ < lit;
}

/** Dusk with everyone posted and the scout's tracks beyond the mill. */
export function sampleDusk(): SceneState {
  const s = sampleVillage();
  post(s, 'tamar', 'gate', 0);
  post(s, 'kian', 'gate', 1);
  post(s, 'samira', 'mill', 0);
  post(s, 'idris', 'west', 0);
  post(s, 'danyal', 'east', 0);
  move(s, 'meryem', { kind: 'hall' });
  s.tracks = ['mill'];
  for (const w of s.walls) w.warned = w.id === 'mill';
  return s;
}

/** Night at the mill: the lantern shows a wolf close, something else moves in the dark beyond the east wall. */
export function sampleNightWolf(): SceneState {
  const s = sampleDusk();
  s.phase = 'night';
  s.progress = 0.3;
  windows(s, 2);
  light(s, 'mill');
  threat(s, { id: 1, wall: 'mill', kind: 'wolf', distance: 0.42 });
  threat(s, { id: 2, wall: 'mill', kind: 'wolf', distance: 0.66 });
  threat(s, { id: 3, wall: 'east', kind: 'unknown', distance: 0.5 });
  return s;
}

/** The small hours gone wrong: a sleeper, a watcher frozen, one gone home, a thief on the wall, sacks missing. */
export function sampleTrouble(): SceneState {
  const s = sampleDusk();
  s.phase = 'small-hours';
  s.progress = 0.68;
  s.weather = 'wind';
  windows(s, 1);
  light(s, 'gate');
  setCondition(s, 'tamar', 'tired');
  setCondition(s, 'kian', 'frozen');
  move(s, 'danyal', { kind: 'home' }, 'home');
  move(s, 'samira', { kind: 'hall' }, 'hurt');
  threat(s, { id: 5, wall: 'gate', kind: 'thief', distance: 0, state: 'at-wall', climb: 0.6 });
  threat(s, { id: 6, wall: 'east', kind: 'unknown', distance: 0, state: 'at-wall' });
  s.bell.strands = 3;
  s.grain.sacks = 15;
  for (const w of s.walls) w.breached = w.id === 'east';
  return s;
}

/** Dawn: the light comes from the east, the watchers stand down. */
export function sampleDawn(): SceneState {
  const s = sampleDusk();
  s.phase = 'dawn';
  s.progress = 1;
  s.weather = 'clear';
  s.tracks = [];
  for (const w of s.walls) w.warned = false;
  s.grain.sacks = 17;
  s.bell.strands = 4;
  for (const p of s.people) {
    p.assigned = null;
    p.at = { kind: 'village' };
  }
  s.lantern = { x: 1, lit: null };
  return s;
}

export function sampleDay(): SceneState {
  const s = sampleDawn();
  s.phase = 'day';
  for (const h of s.houses) h.lit = false;
  s.people.push({ ...person('ada', 'Ada', 'child', true, 'gate', 0), watcher: false });
  return s;
}

export const SAMPLE_SCENES = {
  village: sampleVillage,
  dusk: sampleDusk,
  wolf: sampleNightWolf,
  trouble: sampleTrouble,
  dawn: sampleDawn,
  day: sampleDay,
} as const;
export type SampleSceneId = keyof typeof SAMPLE_SCENES;

export interface SampleStep {
  /** Seconds from the start. */
  at: number;
  /** What the player would be told, for the lab's caption. */
  note: string;
  change?: (s: SceneState) => void;
  event?: SceneEvent;
}

/** The whole night lasts this many seconds. */
export const SAMPLE_NIGHT_SECONDS = 180;

const ev = (kind: SceneEventKind, where: WallId | null = null, who: string | null = null): SceneEvent => ({
  kind,
  where,
  who,
});

/** A scripted night, in order. Apply each step's `change` to the running state, then play its `event`. */
export function sampleNight(): SampleStep[] {
  return [
    { at: 0, note: 'Dusk. The watchers are posted; the scout found tracks beyond the mill.' },
    { at: 5, note: 'You call up to Kian at the gate.', event: ev('call', 'gate', 'kian') },
    { at: 7, note: 'Kian nods: he will stand it.', event: ev('nod', 'gate', 'kian') },
    {
      at: 9,
      note: 'You ask Tamar to move along the wall. She shakes her head.',
      event: ev('refuse', 'gate', 'tamar'),
    },
    {
      at: 12,
      note: 'Nightfall. Only the gate is in your light.',
      change: (s) => {
        s.phase = 'nightfall';
        s.progress = 0.03;
        light(s, 'gate');
      },
    },
    { at: 20, note: 'A window goes dark.', change: (s) => windows(s, 4) },
    {
      at: 24,
      note: 'Something moves beyond the mill.',
      change: (s) => threat(s, { id: 1, wall: 'mill', distance: 0.85 }),
      event: ev('wolf-approach', 'mill'),
    },
    { at: 30, note: 'You carry the lantern toward the mill.', change: (s) => light(s, null, 1.5) },
    {
      at: 35,
      note: 'The light shows a wolf. Samira is awake.',
      change: (s) => {
        s.phase = 'night';
        s.progress = 0.18;
        light(s, 'mill');
        threat(s, { id: 1, wall: 'mill', kind: 'wolf', distance: 0.55 });
      },
    },
    { at: 42, note: 'The wolf comes on.', change: (s) => threat(s, { id: 1, wall: 'mill', distance: 0.3 }) },
    {
      at: 48,
      note: 'Samira’s stone turns it back.',
      change: (s) => threat(s, { id: 1, wall: 'mill', state: 'fled' }),
      event: ev('wolf-turned', 'mill'),
    },
    {
      at: 54,
      note: 'The mill wall is quiet again.',
      change: (s) => {
        s.threats = [];
        windows(s, 2);
        s.progress = 0.3;
      },
    },
    {
      at: 62,
      note: 'Movement beyond the west wall.',
      change: (s) => threat(s, { id: 2, wall: 'west', distance: 0.7 }),
      event: ev('wolf-approach', 'west'),
    },
    { at: 68, note: 'You cross to the west wall.', change: (s) => light(s, null, 1) },
    {
      at: 75,
      note: 'Idris looks tired. A wolf is close.',
      change: (s) => {
        light(s, 'west');
        setCondition(s, 'idris', 'tired');
        threat(s, { id: 2, wall: 'west', kind: 'wolf', distance: 0.45 });
      },
    },
    { at: 80, note: 'You call to Idris.', event: ev('call', 'west', 'idris') },
    {
      at: 82,
      note: 'No answer: he is asleep.',
      change: (s) => setCondition(s, 'idris', 'asleep'),
      event: ev('no-answer', 'west', 'idris'),
    },
    {
      at: 88,
      note: 'You ring the bell. A strand of the rope parts.',
      change: (s) => {
        s.bell.swinging = true;
        s.bell.strands = 5;
      },
      event: ev('bell', 'gate'),
    },
    {
      at: 92,
      note: 'Idris wakes and drives the wolf off.',
      change: (s) => {
        s.bell.swinging = false;
        setCondition(s, 'idris', 'awake');
        threat(s, { id: 2, wall: 'west', state: 'fled' });
      },
      event: ev('wolf-turned', 'west'),
    },
    {
      at: 100,
      note: 'Midnight. The wind rises.',
      change: (s) => {
        s.threats = [];
        s.phase = 'midnight';
        s.progress = 0.5;
        s.weather = 'wind';
        windows(s, 1);
      },
    },
    { at: 106, note: 'You go back to the gate.', change: (s) => light(s, null, 0.5) },
    {
      at: 112,
      note: 'Kian looks afraid. A thief is coming up the road.',
      change: (s) => {
        light(s, 'gate');
        setCondition(s, 'kian', 'afraid');
        threat(s, { id: 3, wall: 'gate', kind: 'thief', distance: 0.35 });
      },
    },
    {
      at: 118,
      note: 'Kian freezes.',
      change: (s) => setCondition(s, 'kian', 'frozen'),
      event: ev('freeze', 'gate', 'kian'),
    },
    {
      at: 122,
      note: 'The thief is on the wall.',
      change: (s) => threat(s, { id: 3, wall: 'gate', distance: 0, state: 'at-wall', climb: 0.5 }),
      event: ev('thief-at-wall', 'gate'),
    },
    {
      at: 129,
      note: 'Tamar drives the thief off.',
      change: (s) => threat(s, { id: 3, wall: 'gate', state: 'fled' }),
      event: ev('thief-repelled', 'gate'),
    },
    {
      at: 135,
      note: 'Kian leaves his post and goes home.',
      change: (s) => {
        s.threats = [];
        move(s, 'kian', { kind: 'home' }, 'afraid');
      },
      event: ev('leave-post', 'gate', 'kian'),
    },
    {
      at: 141,
      note: 'You send to the hall for Meryem.',
      change: (s) => {
        s.phase = 'small-hours';
        s.progress = 0.7;
        windows(s, 2);
      },
      event: ev('call', null, 'meryem'),
    },
    { at: 143, note: 'Meryem nods.', event: ev('nod', null, 'meryem') },
    {
      at: 146,
      note: 'Meryem takes Kian’s place at the gate.',
      change: (s) => {
        find(s, 'kian').assigned = null;
        post(s, 'meryem', 'gate', 1);
        find(s, 'meryem').lit = true;
      },
      event: ev('relief', 'gate', 'meryem'),
    },
    {
      at: 152,
      note: 'Something moves beyond the east wall, in the dark.',
      change: (s) => threat(s, { id: 4, wall: 'east', distance: 0.6 }),
      event: ev('wolf-approach', 'east'),
    },
    {
      at: 157,
      note: 'It is at the foot of the east wall.',
      change: (s) => threat(s, { id: 4, wall: 'east', distance: 0, state: 'at-wall' }),
    },
    {
      at: 162,
      note: 'A wolf is over the east wall.',
      change: (s) => {
        threat(s, { id: 4, wall: 'east', kind: 'wolf', state: 'over' });
        for (const w of s.walls) if (w.id === 'east') w.breached = true;
      },
      event: ev('breach', 'east'),
    },
    {
      at: 165,
      note: 'Two sacks are gone, over the east wall.',
      change: (s) => {
        s.grain.sacks -= 2;
        s.threats = [];
      },
      event: ev('grain-taken', 'east'),
    },
    {
      at: 168,
      note: 'A stranger comes in at the gate.',
      change: (s) => {
        s.people.push(person('noor', 'Noor', 'adult', true, 'east', 0));
      },
      event: ev('arrival', 'gate', 'noor'),
    },
    {
      at: 171,
      note: 'Before dawn.',
      change: (s) => {
        s.phase = 'before-dawn';
        s.progress = 0.93;
        s.weather = 'snow';
        windows(s, 3);
      },
    },
    {
      at: 175,
      note: 'Dawn. The village wakes.',
      change: (s) => {
        s.phase = 'dawn';
        s.progress = 1;
        s.weather = 'clear';
        s.tracks = [];
        for (const w of s.walls) w.warned = false;
        windows(s, 5);
        s.lantern.lit = null;
        for (const p of s.people) {
          p.lit = false;
          if (p.at.kind === 'post') p.condition = 'awake';
        }
      },
      event: ev('dawn'),
    },
  ];
}

/** The scripted night's state after every step up to `seconds`. */
export function sampleNightAt(seconds: number, steps: SampleStep[] = sampleNight()): SceneState {
  const s = sampleDusk();
  for (const step of steps) if (step.at <= seconds) step.change?.(s);
  return s;
}
