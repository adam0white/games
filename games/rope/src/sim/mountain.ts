/**
 * The mountain: a small graph of named places joined by legs, the weather over the day and the hazard on each leg.
 * Scope: one hut, one summit, at most one fork (two routes that rejoin at the top). Weather is one value per minute
 * for the whole mountain; a leg's exposure decides how much of it a climber feels. Rockfall follows the sun. It does
 * not model snow conditions, visibility, avalanches or route finding.
 */
import { DRAW, hashUnit } from './rng.ts';

export type LegKind = 'path' | 'scree' | 'snow' | 'ridge' | 'gully';

export interface Place {
  id: string;
  name: string;
  /** Reader-facing name. The original name remains in HF labels and saved semantic records. */
  displayName?: string;
  /** Metres above sea level. */
  alt: number;
  /** Horizontal metres from the hut, for drawing and earshot. */
  x: number;
}

export interface Leg {
  id: string;
  /** Lower end. */
  from: string;
  /** Upper end. */
  to: string;
  name: string;
  /** Reader-facing name. The original name remains in HF labels and saved semantic records. */
  displayName?: string;
  kind: LegKind;
  /** Minutes for a fresh climber going up. Descending takes `DESCENT_FACTOR` of it. */
  minutes: number;
  /** 0..1: how much of the wind reaches you here. */
  exposure: number;
  /** 0..1: how much loose rock the afternoon sun brings down here. */
  rockfall: number;
  /** Footing hazard at its calmest, slips per hour of climbing. */
  footing: number;
  /** The leader can fix a rope here. */
  fixable: boolean;
  /** Physical effort 0..1. */
  effort: number;
}

export interface Mountain {
  id: string;
  name: string;
  places: Place[];
  legs: Leg[];
  hut: string;
  summit: string;
  /** Minute of day the party leaves the hut. */
  startMinuteOfDay: number;
  /** Minute of day it is dark. */
  duskMinuteOfDay: number;
  /** Journal lines that carry the season's story, said once: at the start, on reaching a place, at the top. */
  beats: Beat[];
  /** Small things on the way up, each said once where the leader walks: never a meadow on a snow slope. */
  approach?: Sight[];
}

/**
 * A line of the story, implied rather than told. `when` is 'start', 'summit' or a place id, for the person who arrives
 * there. `you:` and a place id is your own arrival, and `you:past:` and a place id is your own step above it.
 */
export interface Beat {
  when: string;
  text: string;
  who?: string;
}

/** Something seen on a leg, at `t` of its way up. With `who` it is about that person, who must be in earshot. */
export interface Sight {
  leg: string;
  t: number;
  text: string;
  who?: string;
}

export const DESCENT_FACTOR = 0.7;

export function place(m: Mountain, id: string): Place {
  const p = m.places.find((x) => x.id === id);
  if (!p) throw new Error(`no place ${id}`);
  return p;
}

export function leg(m: Mountain, id: string): Leg {
  const l = m.legs.find((x) => x.id === id);
  if (!l) throw new Error(`no leg ${id}`);
  return l;
}

/** Legs leading up from a place. */
export const legsUp = (m: Mountain, from: string): Leg[] => m.legs.filter((l) => l.from === from);

/** Index of a leg, used as the place key of world draws. */
export const legIndex = (m: Mountain, id: string): number => m.legs.findIndex((l) => l.id === id);

/** Finite route vocabulary. Original names remain the labels stored by HF. */
export const ROUTE_NAMES: Readonly<Record<string, string>> = {
  'the larch wood': 'the forest',
  'the wood path': 'the forest path',
  'the notch': 'the gap in the ridge',
  'the notch gully': 'the channel below the ridge gap',
  'the moraine': 'the glacier rocks',
  'the col': 'the low pass',
  'the snow slope below the col': 'the snow slope below the pass',
  'the gully top': 'the top of the rock channel',
  'the gully': 'the rock channel',
  'the last scramble': 'the final rocky climb',
  'the screes': 'the loose stones',
  'the north couloir': 'the north snow channel',
  'the headwall': 'the steep snow face',
  'the east arête': 'the east ridge',
  'the gendarme': 'the rock tower',
  'the tarn': 'the mountain lake',
  'the bergschrund': 'the deep glacier crack',
  'the tarn path': 'the lake path',
  'the moraine and the ice': 'the glacier rocks and ice',
  'the shoulder': 'the broad ledge',
};

export const routeName = (route: Pick<Place, 'name' | 'displayName'>): string =>
  route.displayName ?? route.name;

/** Only released route labels can occur inside HF-authored replies. */
export function displayRouteLabels(text: string): string {
  let result = text;
  for (const [label, words] of Object.entries(ROUTE_NAMES).sort((a, b) => b[0].length - a[0].length))
    result = result.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${label}(?![\\p{L}\\p{N}_])`, 'giu'), (match) =>
      match[0] === match[0]?.toUpperCase() ? words.replace(/^./u, (c) => c.toUpperCase()) : words,
    );
  return result;
}

/** The first climb of the season: Hollin Crag. Two ways from the col: the long ridge or the short gully. */
export const HOLLIN: Mountain = {
  id: 'hollin',
  name: 'Hollin Crag',
  hut: 'hut',
  summit: 'summit',
  startMinuteOfDay: 5 * 60,
  duskMinuteOfDay: 19 * 60 + 30,
  approach: [
    {
      leg: 'meadow',
      t: 0.3,
      text: 'You heard cowbells somewhere below. Then you heard only boots on the path.',
    },
    {
      leg: 'meadow',
      t: 0.85,
      text: 'The meadow grass was soaked. Everyone’s socks were wet by the steps over the fence.',
    },
    {
      leg: 'moraine',
      t: 0.15,
      text: 'Sunlight reached the top of the steep rock face before it reached any of you.',
    },
    {
      leg: 'moraine',
      t: 0.45,
      who: 'oskar',
      text: 'Someone had built a small pile of stones by the path. Oskar added a stone.',
    },
    { leg: 'moraine', t: 0.8, text: 'A marmot whistled from the boulders and was gone.' },
    { leg: 'snow', t: 0.3, text: 'The snow grew steeper. People spoke less.' },
  ],
  beats: [
    {
      when: 'start',
      text: 'Ezra’s map was still pinned up in the hut, his pencil line going up the rock channel.',
    },
    {
      when: 'moraine',
      who: 'wren',
      text: 'At the glacier rocks Wren bent down to a small green plant. She counted its leaves, and then she counted them again.',
    },
    {
      when: 'col',
      who: 'tamar',
      text: 'At the low pass between peaks, Tamar looked at the rock channel for a long time and said nothing.',
    },
    {
      when: 'summit',
      who: 'bilal',
      text: 'At the summit, Bilal took a small tin from his pack, turned it over, and put it back.',
    },
    { when: 'you:summit', text: 'You stood on the summit of Hollin Crag. Ezra’s pencil line ended here.' },
  ],
  places: [
    { id: 'hut', name: 'the hut', alt: 1400, x: 0 },
    { id: 'meadow', name: 'the meadow', alt: 1720, x: 1300 },
    { id: 'moraine', name: 'the moraine', displayName: 'the glacier rocks', alt: 2060, x: 2500 },
    { id: 'col', name: 'the col', displayName: 'the low pass', alt: 2420, x: 3500 },
    { id: 'tower', name: 'the tower', alt: 2680, x: 3900 },
    {
      id: 'gully-top',
      name: 'the gully top',
      displayName: 'the top of the rock channel',
      alt: 2790,
      x: 4250,
    },
    { id: 'summit', name: 'the summit', alt: 2910, x: 4500 },
  ],
  legs: [
    l('meadow', 'hut', 'meadow', 'the hut path', 'path', 49, 0.1, 0, 0.004, false, 0.45),
    l('moraine', 'meadow', 'moraine', 'the moraine', 'scree', 55, 0.25, 0.1, 0.01, false, 0.6),
    l('snow', 'moraine', 'col', 'the snow slope below the col', 'snow', 67, 0.45, 0.05, 0.012, false, 0.65),
    l('ridge', 'col', 'tower', 'the ridge', 'ridge', 67, 1, 0.05, 0.016, true, 0.7),
    l('step', 'tower', 'summit', 'the summit step', 'ridge', 49, 0.9, 0.05, 0.03, true, 0.75),
    l('gully', 'col', 'gully-top', 'the gully', 'gully', 55, 0.2, 1, 0.012, true, 0.7),
    l('scramble', 'gully-top', 'summit', 'the last scramble', 'scree', 30, 0.6, 0.2, 0.01, false, 0.6),
  ],
};

function l(
  id: string,
  from: string,
  to: string,
  name: string,
  kind: LegKind,
  minutes: number,
  exposure: number,
  rockfall: number,
  footing: number,
  fixable: boolean,
  effort: number,
): Leg {
  return {
    id,
    from,
    to,
    name,
    ...(ROUTE_NAMES[name] ? { displayName: ROUTE_NAMES[name] } : {}),
    kind,
    minutes,
    exposure,
    rockfall,
    footing,
    fixable,
    effort,
  };
}

/** The day's weather for a seed and day. */
export interface Weather {
  /** Minute of day the afternoon storm arrives. */
  stormAt: number;
  /** How hard it hits, 0..1. */
  stormStrength: number;
}

export function weatherFor(seed: number, day: number): Weather {
  return {
    stormAt: Math.round(11 * 60 + 180 * hashUnit(seed, DRAW.storm, day, 0)),
    stormStrength: 0.6 + 0.4 * hashUnit(seed, DRAW.storm, day, 1),
  };
}

const clamp = (x: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, x));

/** Wind 0..1 at an absolute minute: hourly gusts keyed by the hour, plus the storm's build and blow. */
export function windAt(seed: number, w: Weather, minute: number): number {
  const day = Math.floor(minute / 1440);
  const mod = minute - day * 1440;
  const h = Math.floor(mod / 60);
  const f = (mod % 60) / 60;
  const a = hashUnit(seed, DRAW.wind, day, h);
  const b = hashUnit(seed, DRAW.wind, day, h + 1);
  const gust = 0.08 + 0.18 * (a + (b - a) * f);
  const toStorm = mod - w.stormAt;
  const storm =
    toStorm < -90 ? 0 : toStorm < 0 ? (0.35 * (toStorm + 90)) / 90 : 0.35 + 0.65 * clamp(toStorm / 60);
  return clamp(gust + storm * w.stormStrength);
}

/** Sun on the rock 0..1: rises through the morning, highest early afternoon, gone at the storm. */
export function sunAt(w: Weather, minute: number): number {
  const mod = minute % 1440;
  if (mod > w.stormAt) return 0.1;
  return clamp((mod - 9 * 60) / (4 * 60));
}

/** Air feeling cold 0..1 for the drawing: altitude, wind and the hour. */
export function coldAt(seed: number, w: Weather, minute: number, alt: number): number {
  const mod = minute % 1440;
  const night = mod < 7 * 60 || mod > 19 * 60 ? 0.35 : 0;
  return clamp(((alt - 1400) / 1500) * 0.5 + windAt(seed, w, minute) * 0.5 + night);
}

/** Slip chance per minute for one climber on a leg at a minute (before rope and fixed-rope protection). */
export function slipChance(seed: number, w: Weather, lg: Leg, minute: number): number {
  const perHour =
    lg.footing + lg.exposure * windAt(seed, w, minute) * 0.09 + lg.rockfall * sunAt(w, minute) * 0.1;
  // 0.6: tuned 2026-10-18 from 18 of 60 people hurt across 12 scripted Hollin days (docs/findings.md).
  return (0.6 * perHour) / 60;
}

/** The second climb: The Tooth. Steeper and earlier; the notch splits a snow couloir from the east arête. */
export const TOOTH: Mountain = {
  id: 'tooth',
  name: 'The Tooth',
  hut: 'hut',
  summit: 'summit',
  startMinuteOfDay: 4 * 60 + 30,
  duskMinuteOfDay: 19 * 60 + 15,
  approach: [
    { leg: 'wood', t: 0.15, text: 'Soft fallen needles covered the forest path in the dark.' },
    {
      leg: 'wood',
      t: 0.5,
      text: 'You briefly saw the Tooth through the trees, black against the grey sky.',
    },
    { leg: 'wood', t: 0.8, text: 'You crossed a stream on wobbling stones. Nobody fell in.' },
    { leg: 'screes', t: 0.05, text: 'The trees ended suddenly. Loose stones covered the slope ahead.' },
    {
      leg: 'screes',
      t: 0.5,
      text: 'For every three steps forward on the loose stones, you slid two steps back.',
    },
    { leg: 'notch', t: 0.3, text: 'A rock went clattering down somewhere above, far off to the side.' },
  ],
  beats: [
    { when: 'start', text: 'Nobody sat in the chair by the stove. It had been Ezra’s.' },
    {
      when: 'wood',
      who: 'bilal',
      text: 'At the edge of the forest Bilal made the shadow of a bird on a rock, with his lamp and one hand. He saw you looking, and stopped.',
    },
    {
      when: 'screes',
      who: 'tamar',
      text: 'On the loose stones Tamar said the weather looked bad. The sky was clear. A little later she said, “It is not the weather. I am not sure of this slope.”',
    },
    {
      when: 'notch',
      who: 'wren',
      text: 'Wren said Ezra had always called the narrow east ridge the honest way up.',
    },
    {
      when: 'summit',
      who: 'oskar',
      text: 'Oskar was quiet at the summit for once. He built a small pile of stones and did not say who it was for.',
    },
    {
      when: 'you:summit',
      text: 'You stood on the summit of The Tooth. You could see the roof of the hut, and the window by Ezra’s chair.',
    },
  ],
  places: [
    { id: 'hut', name: 'the hut', alt: 1250, x: 0 },
    { id: 'wood', name: 'the larch wood', displayName: 'the forest', alt: 1560, x: 1100 },
    { id: 'screes', name: 'the screes', displayName: 'the loose stones', alt: 1950, x: 2100 },
    { id: 'notch', name: 'the notch', displayName: 'the gap in the ridge', alt: 2300, x: 2900 },
    { id: 'shelf', name: 'the snow shelf', alt: 2520, x: 3150 },
    { id: 'gendarme', name: 'the gendarme', displayName: 'the rock tower', alt: 2480, x: 3400 },
    { id: 'summit', name: 'the summit', alt: 2660, x: 3600 },
  ],
  legs: [
    l('wood', 'hut', 'wood', 'the wood path', 'path', 62, 0.05, 0, 0.004, false, 0.45),
    l('screes', 'wood', 'screes', 'the screes', 'scree', 89, 0.3, 0.25, 0.014, false, 0.65),
    l('notch', 'screes', 'notch', 'the notch gully', 'gully', 83, 0.2, 0.7, 0.014, true, 0.7),
    l('couloir', 'notch', 'shelf', 'the north couloir', 'snow', 69, 0.3, 0.3, 0.02, true, 0.75),
    l('headwall', 'shelf', 'summit', 'the headwall', 'snow', 56, 0.6, 0.2, 0.03, true, 0.8),
    l('arete', 'notch', 'gendarme', 'the east arête', 'ridge', 83, 1, 0.05, 0.02, true, 0.7),
    l('crest', 'gendarme', 'summit', 'the crest', 'ridge', 48, 1, 0.05, 0.025, true, 0.7),
  ],
};

/** The last climb: Kestrel Pike, the one Ezra turned back on. Long, high, one way up. */
export const KESTREL: Mountain = {
  id: 'kestrel',
  name: 'Kestrel Pike',
  hut: 'hut',
  summit: 'summit',
  startMinuteOfDay: 4 * 60,
  duskMinuteOfDay: 19 * 60,
  approach: [
    { leg: 'lake', t: 0.2, text: 'Headtorches moved in a line along the mountain lake.' },
    { leg: 'lake', t: 0.75, text: 'The ice on the mountain lake creaked in the first light.' },
    {
      leg: 'glacier',
      t: 0.2,
      text: 'Frost covered the boulders left by the glacier. Everyone put their hands in their pockets.',
    },
    {
      leg: 'glacier',
      t: 0.7,
      text: 'The glacier came into view, grey and enormous, and nobody said anything.',
    },
    {
      leg: 'schrund',
      t: 0.04,
      text: 'You put on crampons, spikes for walking on ice. Your cold fingers made it difficult.',
    },
    { leg: 'schrund', t: 0.5, text: 'Sunlight reached the rock wall far above.' },
  ],
  beats: [
    {
      when: 'evening',
      who: 'bilal',
      text: 'In the hut the evening before, Bilal said: “After this I have six weeks of fittings at a reservoir. Flat ground. I’m told there is an inn.”',
    },
    {
      when: 'lake',
      who: 'wren',
      text: 'Wren stopped where the lake runs out and wrote something in a notebook. Nobody asked what.',
    },
    {
      when: 'start',
      text: 'In the hut book, Ezra wrote two summers ago: “I turned back at the broad ledge because of the wind. I will try again next year. E.”',
    },
    {
      when: 'glacier',
      who: 'nell',
      text: 'At the glacier Nell unfolded a map she had drawn herself. On it the glacier was called the Slow River. “It is only what people say,” she told you, and put it away.',
    },
    {
      when: 'schrund',
      who: 'oskar',
      text: 'At the deep glacier crack Oskar took out his camera and waited for the light. Then he put the camera away. He had not taken a picture.',
    },
    {
      when: 'shoulder',
      who: 'tamar',
      text: 'At the broad ledge Tamar touched the rock where the book said he had turned.',
    },
    {
      when: 'summit',
      who: 'bilal',
      text: 'Bilal opened the tin at last. It held the cheap tea Ezra liked. They made the tea at the summit, in his mug, and passed it around.',
    },
    {
      when: 'you:past:shoulder',
      text: 'You walked on from the broad ledge. This was as far as Ezra had come.',
    },
    {
      when: 'you:summit',
      text: 'You stood on the summit of Kestrel Pike. “I will try again next year,” Ezra had written. You said his name once, out loud.',
    },
  ],
  places: [
    { id: 'hut', name: 'the hut', alt: 1650, x: 0 },
    { id: 'lake', name: 'the tarn', displayName: 'the mountain lake', alt: 1900, x: 1000 },
    { id: 'glacier', name: 'the glacier', alt: 2350, x: 2200 },
    { id: 'schrund', name: 'the bergschrund', displayName: 'the deep glacier crack', alt: 2700, x: 3100 },
    { id: 'shoulder', name: 'the shoulder', displayName: 'the broad ledge', alt: 3020, x: 3700 },
    { id: 'summit', name: 'the summit', alt: 3290, x: 4300 },
  ],
  legs: [
    l('lake', 'hut', 'lake', 'the tarn path', 'path', 63, 0.15, 0, 0.004, false, 0.45),
    l('glacier', 'lake', 'glacier', 'the moraine and the ice', 'snow', 99, 0.4, 0.1, 0.008, false, 0.5),
    l('schrund', 'glacier', 'schrund', 'the upper glacier', 'snow', 84, 0.5, 0.05, 0.012, false, 0.6),
    l('wall', 'schrund', 'shoulder', 'the ice wall', 'snow', 84, 0.6, 0.35, 0.022, true, 0.75),
    l('summit-ridge', 'shoulder', 'summit', 'the summit ridge', 'ridge', 78, 1, 0.05, 0.016, true, 0.65),
  ],
};

/** The season, in order. */
export const SEASON: Mountain[] = [HOLLIN, TOOTH, KESTREL];
