/** Pure scene data: which place, people and objects a moment shows, the light for a minute of day, and what
 * each answer looks like. No DOM, so vitest can check every real moment in node. */
import type { ActKind, Mood, Person, Place, Props, PropValue, SceneSpec } from './types.ts';
import { PEOPLE, PLACES } from './types.ts';

// ---------- places and their objects ----------

/** Every object a place can show, with its value when the game says nothing about it. */
/** Her flat is one room: the bed, the unfinished shelf, the door and the kitchen corner share it, so the three
 * places drawn there (`bed`, `home`, `phone`) take the same objects and differ in where the view rests. */
const FLAT = {
  alarm: false,
  /** Lying down before the alarm, with the phone dark. The view moves along so the shelf is in it. */
  asleep: false,
  phoneLit: false,
  notebook: false,
  gymBag: true,
  shelf: 1,
  books: true,
  clothes: false,
  letter: false,
  steam: false,
};

/** Every object a place can show, with its value when the game says nothing about it. */
export const PLACE_PROPS: Record<Place, Readonly<Record<string, PropValue>>> = {
  bed: { ...FLAT, phoneLit: true },
  home: FLAT,
  phone: { ...FLAT, phoneLit: true, steam: true },
  depot: { boardRed: 0.2, scanner: true, van: true, tea: false, sheet: false },
  canteen: { steam: true, crowd: true },
  yard: { van: true, gulls: true, phoneLit: false },
  bus: { rain: false, standing: false, phoneLit: true, crowd: true },
  aylin: { setting: true, steam: true, cake: false, spoon: false },
  bowling: { pins: 10, neon: true },
  // Halil's town. Every object is set by src/campaign/halil/pictures.ts; these are the bare rooms.
  'hl-kitchen': {
    /** Where he is: 0 at the counter, 1 behind his chair, 2 sitting, 3 at the window, 4 beside the table,
     * 5 not in the room. */
    spot: 0,
    /** The ready cue for this card: a pose. */
    ready: false,
    /** 0 none, 1 at his ear, 2 held against his chest, 3 hanging in his hand. */
    phone: 0,
    /** 0 nothing, 1 a plate, 2 a cloth, 3 his jacket, 4 the clinic paper, 5 the newspaper. */
    hold: 0,
    /** His chair has been pulled out once and stays out. */
    chairOut: false,
    /** Pulled right out into the room, so that he has to walk round it. */
    aside: false,
    /** A clean shirt over his chair. */
    shirt: false,
    /** A hot glass of tea wherever a place is laid or he is sitting. Never while he is fasting. */
    tea: true,
    /** The loaf on the counter. Never while he is fasting. */
    bread: true,
    /** The neighbour has brought a covered plate and is still holding it. */
    brought: false,
    dark: false,
    newspaper: false,
    cloth: false,
    /** Places laid, 0 to 3. */
    places: 0,
    /** 0 in the cupboard, 1 on the table. */
    glass2: false,
    water: false,
    pide: 0,
    /** 0 nowhere, 1 the box on the shelf, 2 one tablet beside his glass. */
    tablet: 1,
    notebook: false,
    /** 0 behind the curtain, 1 on the sill where it can be seen, 2 gone to the door. */
    jar: 0,
    radio: false,
    gullac: false,
    oven: false,
    dish: false,
    curtain: false,
    /** The sahur drummer is in the street: two beats, far off. */
    drum: false,
  },
  'hl-landing': {
    /** 0 shut, 1 a crack, 2 wide. */
    open: 1,
    ready: false,
    /** What the neighbour carries: 0 nothing, 1 a plate, 2 the radio. */
    carry: 0,
    /** On his mat: 0 nothing, 1 the radio, 2 a plate, 3 visitors' shoes. */
    mat: 0,
    /** He is in the doorway. */
    home: true,
    hold: 0,
  },
  'hl-street': {
    /** 0 at the bakery, 1 on the workshop step, 2 at the street door. */
    spot: 0,
    ready: false,
    queue: false,
    pide: 0,
    bike: false,
    /** He is sitting on the step. */
    seated: false,
    /** Osman is sitting on it. */
    guest: false,
    kettle: false,
    nurse: false,
    iron: false,
    doorOpen: false,
    envelope: false,
    visitors: false,
    jar: false,
  },
  'hl-gate': {
    /** 0 in the courtyard mouth, 1 under the tree, 2 walking past it. */
    spot: 0,
    ready: false,
    /** 0 nobody, 1 a few, 2 the street is full. */
    crowd: 1,
    /** Only men and boys: the Friday prayer and the holiday prayer. */
    men: false,
    bike: false,
  },
  'hl-clinic': { cuff: true, doorway: true },
  'hl-grave': { ready: false, families: true, cloth: false, boy: false, atStone: false, wipe: true },
};

export const isPlace = (value: string): value is Place => (PLACES as readonly string[]).includes(value);
export const isPerson = (value: string): value is Person => (PEOPLE as readonly string[]).includes(value);

/** Places the simulation names that are drawn as one of ours (`Opt.placeId` uses a few extra words). */
const PLACE_ALIASES: Record<string, Place> = { van: 'yard', gym: 'home', kitchen: 'aylin' };

export function placeOf(place: string): Place {
  if (isPlace(place)) return place;
  return PLACE_ALIASES[place] ?? 'home';
}

/** Fill in every object the place has; drop keys it does not have and values of the wrong type. */
export function resolveProps(place: Place, given: Props = {}): Props {
  const out: Props = { ...PLACE_PROPS[place] };
  for (const [key, fallback] of Object.entries(PLACE_PROPS[place])) {
    const value = given[key];
    if (value !== undefined && typeof value === typeof fallback)
      out[key] = typeof value === 'number' ? clamp(value, 0, 99) : value;
  }
  return out;
}

// ---------- moments ----------

interface Rule {
  /** Tested against the moment id. The first matching rule for the moment's place wins. */
  match: RegExp;
  place: Place;
  people?: Person[];
  props?: Props;
}

// Patterns, not an id table: the day number in most ids is generated, and new moments should fall back to the
// place alone rather than fail.
const RULES: Rule[] = [
  // On Friday the alarm has been switched off before it could ring.
  { match: /^alarm-5$/, place: 'bed', props: { alarm: false } },
  { match: /^alarm-/, place: 'bed', props: { alarm: true } },
  { match: /^bed-(12|19)$/, place: 'bed', props: { notebook: true, clothes: true } },
  { match: /^bed-/, place: 'bed', props: { notebook: true } },
  { match: /^late-([89]|1\d)$/, place: 'depot', people: ['murat'], props: { tea: true } },
  { match: /^late-/, place: 'depot', people: ['murat'] },
  { match: /^slump-/, place: 'depot', props: { boardRed: 0.6 } },
  { match: /^ece-1$/, place: 'depot', props: { van: false } },
  { match: /^(murat|early|mistake|route|allocation)-/, place: 'depot', people: ['murat'] },
  { match: /^handover-/, place: 'depot', people: ['ece'], props: { boardRed: 0.7, sheet: true } },
  { match: /^(error|complaint)-/, place: 'depot', people: ['ece', 'murat'], props: { boardRed: 0.4 } },
  { match: /^reading-/, place: 'depot', people: ['ece', 'murat'], props: { sheet: true } },
  { match: /^shadow-/, place: 'depot', people: ['ece'], props: { tea: true } },
  { match: /^(floor|old-record|map-check)-/, place: 'depot', people: ['ece'], props: { sheet: true } },
  {
    match: /^(ece|returns|words|word|board|answer|close|old-answer|map)-/,
    place: 'depot',
    people: ['ece'],
  },
  { match: /^lunch-(1|5)$/, place: 'canteen', people: ['murat'] },
  { match: /^lunch-/, place: 'canteen', people: ['ece'] },
  { match: /^bus-12$/, place: 'bus', props: { standing: true } },
  { match: /^(table|dinner)-/, place: 'aylin', people: ['aylin'], props: { cake: true } },
  { match: /^family-/, place: 'aylin', people: ['aylin'], props: { spoon: true } },
  { match: /^bowl-/, place: 'bowling', people: ['ece', 'murat'] },
  { match: /^shelf-visit-/, place: 'home', people: ['aylin'], props: { shelf: 3, books: false } },
  { match: /^shelf-5$/, place: 'home', props: { shelf: 2 } },
  { match: /^letter-/, place: 'home', props: { letter: true } },
  { match: /^(photo|voice|ece|mum)-/, place: 'home', props: { phoneLit: true } },
];

const DEFAULT_PEOPLE: Partial<Record<Place, Person[]>> = { aylin: ['aylin'], bowling: ['ece', 'murat'] };

export interface MomentScene {
  place: Place;
  people: Person[];
  props: Props;
}

/** The scene for a moment id at the place the simulation gives it. Unknown ids get the place's defaults. */
export function sceneForMoment(id: string, place: string): MomentScene {
  const where = placeOf(place);
  const rule = RULES.find((r) => r.place === where && r.match.test(id));
  return {
    place: where,
    people: [...(rule?.people ?? DEFAULT_PEOPLE[where] ?? [])],
    props: resolveProps(where, rule?.props),
  };
}

/** A complete spec from whatever the caller knows. The caller's props and people win over the moment's. */
export function resolveSpec(spec: SceneSpec): {
  place: Place;
  minute: number;
  day: number;
  lead: Person;
  people: Person[];
  mood: Mood;
  props: Props;
} {
  const place = placeOf(spec.place);
  const lead = spec.lead ?? (place.startsWith('hl-') ? 'halil' : 'dilan');
  return {
    place,
    lead,
    minute: ((Math.round(spec.minuteOfDay) % 1440) + 1440) % 1440,
    day: spec.day,
    people: [...new Set((spec.people ?? []).filter(isPerson))].filter((p) => p !== lead),
    mood: { tired: clamp(spec.mood?.tired ?? 0, 0, 1), tense: clamp(spec.mood?.tense ?? 0, 0, 1) },
    props: resolveProps(place, spec.props),
  };
}

// ---------- light ----------

export type Phase = 'night' | 'predawn' | 'morning' | 'day' | 'dusk' | 'evening';

export interface Light {
  phase: Phase;
  /** Sky colours, top and horizon, as #rrggbb. */
  skyTop: string;
  skyLow: string;
  /** 0 no daylight .. 1 full day. */
  daylight: number;
  /** 0 lamps off .. 1 lamps on. Off at 06:40: only the phone lights the room. */
  lamp: number;
  /** Where the sun or moon sits in a window, 0..1 across and 0 (top) .. 1 (horizon). */
  orbX: number;
  orbY: number;
  moon: boolean;
  /** Where the moon is in its month, 0 new .. 0.5 full .. 1 new. Absent: the plain crescent. */
  phaseOfMoon?: number;
  /** The moon has not risen, or has set: a night sky with stars only. */
  noMoon?: boolean;
}

interface Key {
  at: number;
  top: string;
  low: string;
  day: number;
  lamp: number;
}
const KEYS: Key[] = [
  { at: 0, top: '#0b1026', low: '#1a2242', day: 0, lamp: 1 },
  { at: 60, top: '#0b1026', low: '#1a2242', day: 0, lamp: 0 },
  { at: 330, top: '#0d1430', low: '#1f2a4f', day: 0, lamp: 0 },
  { at: 400, top: '#1a2750', low: '#4a5d92', day: 0.1, lamp: 0 },
  { at: 450, top: '#5f78a8', low: '#f1bda2', day: 0.55, lamp: 0 },
  { at: 540, top: '#86b2da', low: '#e4eef2', day: 1, lamp: 0 },
  { at: 960, top: '#7fb0dc', low: '#eef0e2', day: 1, lamp: 0 },
  { at: 1050, top: '#7d83b8', low: '#f6c58a', day: 0.75, lamp: 0.2 },
  { at: 1110, top: '#5d5590', low: '#f29a5e', day: 0.5, lamp: 0.7 },
  { at: 1180, top: '#252e60', low: '#8a5a80', day: 0.2, lamp: 1 },
  { at: 1260, top: '#0e1533', low: '#1e2748', day: 0, lamp: 1 },
  { at: 1440, top: '#0b1026', low: '#1a2242', day: 0, lamp: 1 },
];

/** Light for a day of a lunar month, counted from 1: the moon has its true shape and is up at its own hours.
 * It rises near sunrise when it is new and about 49 minutes later every day. */
export function lunarLight(minuteOfDay: number, dayOfMonth: number): Light {
  const light = lightAt(minuteOfDay);
  if (!light.moon) return light;
  const day = ((dayOfMonth - 1) % 30) + (minuteOfDay < 720 ? 0 : 0.6);
  const phaseOfMoon = (day % 29.5) / 29.5;
  const risen = (((minuteOfDay - 360 - phaseOfMoon * 1440) % 1440) + 1440) % 1440;
  // In spring a young moon stays up longer after sunset than the average one.
  const up = phaseOfMoon < 0.25 ? 880 : 760;
  const across = clamp(risen / up, 0, 1);
  return {
    ...light,
    phaseOfMoon,
    noMoon: risen > up || phaseOfMoon < 0.03 || phaseOfMoon > 0.96,
    orbX: 0.12 + across * 0.76,
    orbY: 1 - Math.sin(across * Math.PI) * 0.82,
  };
}

export function lightAt(minuteOfDay: number): Light {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  let i = 0;
  while (i < KEYS.length - 2 && (KEYS[i + 1] as Key).at <= m) i++;
  const a = KEYS[i] as Key;
  const b = KEYS[i + 1] as Key;
  const t = clamp((m - a.at) / Math.max(1, b.at - a.at), 0, 1);
  const daylight = lerp(a.day, b.day, t);
  const moon = m < 345 || m >= 1200;
  // The sun crosses the window from 06:00 to 19:30; the moon from 20:00 to 05:45.
  const arc = moon ? ((m + 240) % 1440) / 585 : (m - 360) / 810;
  const across = clamp(arc, 0, 1);
  return {
    phase:
      m < 330 || m >= 1230
        ? 'night'
        : m < 425
          ? 'predawn'
          : m < 570
            ? 'morning'
            : m < 1020
              ? 'day'
              : m < 1140
                ? 'dusk'
                : 'evening',
    skyTop: mixHex(a.top, b.top, t),
    skyLow: mixHex(a.low, b.low, t),
    daylight,
    lamp: lerp(a.lamp, b.lamp, t),
    orbX: 0.12 + across * 0.76,
    orbY: 1 - Math.sin(across * Math.PI) * 0.82,
    moon,
  };
}

// ---------- what an answer looks like ----------

export interface AnswerLike {
  /** The simulation's `Verdict`, when the player said something. */
  verdict?: string;
  /** The player held to insist. */
  insisted?: boolean;
  /** The player said nothing: the countdown ran out (`timeout`), or they chose silence. */
  quiet?: string | boolean;
  /** The moment's id and the option she took, so a lying-down act can follow what she did. */
  moment?: string;
  chosen?: string;
}

/** The body language for an answer. */
export function actForAnswer(a: AnswerLike): ActKind {
  if (a.quiet === 'timeout') return 'timeout';
  // Lying down, "agree" and "insisted" sit her up and "own" rolls her to the wall. At the alarm the
  // picture must match what she did: up only when she got up, back down when she slept on.
  if (a.moment?.startsWith('alarm-') && a.chosen) {
    if (a.chosen === 'up')
      return a.verdict === 'commanded' || (a.verdict === 'complied' && a.insisted) ? 'insisted' : 'agree';
    return a.verdict === 'refused' ? 'refuse' : 'own';
  }
  if (a.quiet || !a.verdict) return 'own';
  switch (a.verdict) {
    case 'assented':
      return 'agree';
    case 'complied':
    case 'commanded':
      return a.insisted || a.verdict === 'commanded' ? 'insisted' : 'agree';
    case 'deferred':
      return 'later';
    case 'modified':
      return 'own';
    case 'refused':
      return 'refuse';
    default:
      return 'own';
  }
}

// ---------- what a scene sounds like ----------

/** The sounds heard on arriving at a scene, and the hum that stays while it is shown. */
export function soundsFor(
  place: Place,
  props: Props,
): { cues: ('alarm' | 'scanner' | 'brakes' | 'clink' | 'drum')[]; ambience: 'bus' | null } {
  if (place === 'hl-kitchen' && props.drum) return { cues: ['drum'], ambience: null };
  if (place === 'bus') return { cues: ['brakes'], ambience: 'bus' };
  if (place === 'bed' && props.alarm) return { cues: ['alarm'], ambience: null };
  if (place === 'depot' && props.scanner) return { cues: ['scanner'], ambience: null };
  if (place === 'aylin' || place === 'canteen') return { cues: ['clink'], ambience: null };
  return { cues: [], ambience: null };
}

// ---------- small maths ----------

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function channel(hex: string, i: number): number {
  return Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
}
export function mixHex(a: string, b: string, t: number): string {
  let out = '#';
  for (let i = 0; i < 3; i++) {
    out += Math.round(lerp(channel(a, i), channel(b, i), t))
      .toString(16)
      .padStart(2, '0');
  }
  return out;
}
