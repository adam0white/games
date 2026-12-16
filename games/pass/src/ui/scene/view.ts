/**
 * What the drawn kitchen may know. This is the whole contract between the game and the picture: every field is read
 * from the running kitchen, and nothing here is guessed. A cook's private reasons never appear.
 */
import { MURAT_EVENING, nightStart, planOf } from '../../sim/campaign.ts';
import type { CookId, Station } from '../../sim/cooks.ts';
import { visibleFatigue } from '../../sim/hf4-person.ts';
import {
  bookingOf,
  cookOf,
  FEW_PLATES,
  type GameState,
  gasOut,
  guestLines,
  nameOf,
  OVEN_HOT,
  owed,
  personOf,
  stationsTonight,
} from '../../sim/kitchen.ts';

/** A place in the picture. `floor` is between jobs; `gone` left for the night. */
export type Spot =
  | Station
  | 'room'
  | 'table'
  | 'store'
  | 'toilet'
  | 'yard'
  | 'jar'
  | 'talk'
  | 'floor'
  | 'gone';
export type Food = 'grill' | 'cold' | 'oven';

export interface SceneCook {
  id: CookId;
  name: string;
  spot: Spot;
  /** What the activity is called in the kitchen's own list, for the pose. */
  doing: string | null;
  /** Has something to make or wash at their station. */
  busy: boolean;
  /** Three or more jobs are waiting at their station. */
  rushed: boolean;
  /** What the chef can see, 0 to 1. */
  tired: number;
  protest: boolean;
  /** Is waiting for the chef's answer. */
  asks: boolean;
  speaks: boolean;
  apron: boolean;
  selected: boolean;
}
export interface SceneSlip {
  id: number;
  table: number;
  dishes: { food: Food; done: number; of: number }[];
  /** The share of this table's patience that is left, 0 to 1. */
  left: number;
  leaving: boolean;
  promised: boolean;
  trays: boolean;
}
export interface SceneView {
  /** Minute of the day. */
  clock: number;
  stations: { id: Station; cooks: CookId[]; waiting: number; off: boolean; left: boolean }[];
  oven: number;
  cooks: SceneCook[];
  slips: SceneSlip[];
  plates: { clean: number; pile: number };
  /** Tables with guests: waiting for food, or eating what went out in the last eighteen minutes. */
  guests: { table: number; eating: boolean }[];
  /** Orders that went out in the last two minutes. */
  served: number[];
  jar: { coins: number; pass: boolean } | null;
  accounts: boolean;
  murat: boolean;
}

/** From here a tired back is easy to see in the picture. */
export const LOOKS_TIRED = 0.55;
/** A plate comes back this long after it went out (`pass` in the kitchen's rules). */
const EATING = 18;

export function spotOf(s: GameState, id: CookId): Spot {
  if (cookOf(s, id).gone) return 'gone';
  const doing = personOf(s, id).activity?.affordanceId;
  if (!doing) return 'floor';
  if (stationsTonight(s).includes(doing as Station)) return doing as Station;
  if (doing === 'room' || doing === 'explain-wait' || doing === 'clear-table') return 'room';
  if (doing === 'apron') return stationsTonight(s).includes('grill') ? 'grill' : 'floor';
  if (doing === 'eat') return 'table';
  if (doing === 'pray') return 'store';
  if (doing === 'toilet') return 'toilet';
  if (doing === 'skim') return 'jar';
  if (['break', 'smoke', 'phone'].includes(doing)) return 'yard';
  if (doing === 'conversation') return 'talk';
  if (doing === 'home' || doing === 'resign') return 'gone';
  return 'floor';
}

/**
 * Murat's one evening. The kitchen speaks of him at `MURAT_EVENING.at`: he ate alone at the small table, and he is
 * adding up his bill. So he is there for a meal's half hour before that, and until the words about him are read.
 */
const MEAL = 30;
const BILL = 8;
const muratEats = (s: GameState): boolean => {
  const minute = s.minute - nightStart(s.night);
  return (
    guestLines(s, MURAT_EVENING.at).length > 0 &&
    minute >= MURAT_EVENING.at - MEAL &&
    minute <= MURAT_EVENING.at + BILL
  );
};

export function sceneView(
  s: GameState,
  selected: CookId | null,
  speaking: (id: CookId) => boolean = () => false,
  leaving: number | null = null,
  order: readonly number[] = [],
): SceneView {
  const need = owed(s);
  const dark = gasOut(s);
  const crew = s.crew.filter((m) => !m.left && cookOf(s, m.id).here);
  const spots = new Map(crew.map((m) => [m.id, spotOf(s, m.id)]));
  const half = { grill: s.work.grill, cold: s.work.cold, oven: s.work.oven };
  const stations = stationsTonight(s).map((id) => {
    const waiting = id === 'dish' ? s.plates.pile : need[id];
    const off = dark && (id === 'grill' || id === 'oven');
    const cooks = crew.map((m) => m.id).filter((c) => spots.get(c) === id);
    // A portion was started, is still owed to a table, and nobody is there.
    const left = id !== 'dish' && !cooks.length && !off && waiting > 0 && half[id] > 0.5;
    return { id, cooks, waiting, off, left };
  });
  const open = s.tickets.filter((t) => t.status === 'open');
  const rank = (id: number) => (order.includes(id) ? order.indexOf(id) : order.length);
  return {
    clock: s.minute % 1440,
    stations,
    oven: s.oven.heat >= OVEN_HOT ? 1 : s.oven.heat / OVEN_HOT,
    cooks: crew.map((m) => {
      const person = personOf(s, m.id);
      const spot = spots.get(m.id) as Spot;
      const waiting = stations.find((st) => st.id === spot)?.waiting ?? 0;
      return {
        id: m.id,
        name: nameOf(s, m.id),
        spot,
        doing: person.activity?.affordanceId ?? null,
        busy: waiting > 0,
        rushed: waiting >= 3,
        tired: spot === 'gone' ? 0 : visibleFatigue(s.chef, person),
        protest: !!person.activity?.protest,
        asks: s.request?.state === 'asking' && s.request.who === m.id,
        speaks: speaking(m.id),
        apron: s.apron === m.id,
        selected: selected === m.id,
      };
    }),
    slips: open
      .toSorted((a, b) => rank(a.id) - rank(b.id))
      .map((t) => {
        const booking = bookingOf(s, t.id);
        // The same waits as in the kitchen's rules: a promised party leaves after 35 minutes.
        const patience = booking?.promised ? Math.min(t.patience, 35) : t.patience + (s.apron ? 12 : 0);
        const ends = t.due ?? t.at + patience;
        return {
          id: t.id,
          table: t.table,
          dishes: (
            [
              { food: 'grill', done: t.doneGrill, of: t.grill },
              { food: 'cold', done: t.doneCold, of: t.cold },
              { food: 'oven', done: t.doneOven, of: t.oven },
            ] as const
          ).filter((dish) => dish.of > 0),
          left: Math.min(1, Math.max(0, (ends - s.minute) / Math.max(1, ends - t.at))),
          leaving: leaving === t.id,
          promised: !!booking?.promised,
          trays: t.due !== undefined,
        };
      }),
    plates: { clean: s.plates.clean, pile: s.plates.pile },
    guests: s.tickets
      .filter(
        (t) =>
          t.due === undefined &&
          (t.status === 'open' || (t.status === 'served' && s.minute - (t.servedAt ?? 0) < EATING)),
      )
      .map((t) => ({ table: t.table, eating: t.status === 'served' })),
    served: s.tickets
      .filter((t) => t.status === 'served' && s.minute - (t.servedAt ?? -9) <= 2)
      .map((t) => t.id),
    jar: s.night >= 2 ? { coins: Math.min(9, Math.round(s.jar / 12)), pass: s.jarPlace === 'pass' } : null,
    accounts: planOf(s.night).week >= 3,
    murat: muratEats(s),
  };
}

const PLACE: Record<Spot, string> = {
  grill: 'at the grill',
  cold: 'at the cold side',
  dish: 'at the dishes',
  oven: 'at the oven',
  room: 'in the dining room',
  table: 'eating at the small table',
  store: 'in the storeroom',
  toilet: 'in the bathroom',
  yard: 'outside the back door',
  jar: 'near the tip jar',
  talk: 'talking with you at the pass',
  floor: 'between jobs',
  gone: 'gone for the night',
};
const YARD: Record<string, string> = {
  phone: 'on the phone outside the back door',
  smoke: 'smoking outside the back door',
  break: 'resting outside the back door',
};
const STATION: Record<Station, string> = {
  grill: 'the grill',
  cold: 'the cold side',
  dish: 'the dishes',
  oven: 'the oven',
};
const list = (words: string[]): string =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
const many = (n: number, one: string, more = `${one}s`) => `${n || 'no'} ${n === 1 ? one : more}`;

/** Where a cook is and how they look, in the words that follow their name. */
export function cookWords(cook: SceneCook): string {
  const looks =
    cook.spot === 'gone'
      ? []
      : [
          ...(cook.tired > LOOKS_TIRED ? ['looks tired'] : []),
          ...(cook.rushed ? ['is hurrying'] : []),
          ...(cook.asks ? ['is waiting for your answer'] : []),
        ];
  return list([YARD[cook.spot === 'yard' ? (cook.doing ?? '') : ''] ?? PLACE[cook.spot], ...looks]);
}

/** The picture in words, for somebody who hears the page. */
export function inWords(view: SceneView): string {
  const cooks = view.cooks.map((c) => `${c.name} is ${cookWords(c)}.`);
  const empty = view.stations.filter((st) => !st.cooks.length);
  const burning = view.stations.filter((st) => st.left);
  const smoke = burning.length
    ? [`Food was left at ${list(burning.map((st) => STATION[st.id]))}, and it smokes.`]
    : [];
  const nobody = empty.length ? [`Nobody is at ${list(empty.map((st) => STATION[st.id]))}.`] : [];
  const off = view.stations.some((st) => st.off) ? ['The gas is off.'] : [];
  const orders = view.slips.length
    ? `There ${view.slips.length === 1 ? 'is' : 'are'} ${many(view.slips.length, 'open order')}, for ${list(view.slips.map((slip) => `${slip.trays ? 'the wedding' : `table ${slip.table}`}${slip.promised ? ', which you promised to serve first' : ''}`))}.`
    : 'There are no open orders.';
  const ready = view.slips.reduce((sum, slip) => sum + slip.dishes.reduce((n, dish) => n + dish.done, 0), 0);
  return [
    ...cooks,
    ...nobody,
    ...smoke,
    ...off,
    orders,
    `On the pass: ${many(ready, 'finished portion')} and ${many(view.plates.clean, 'clean plate')}.`,
    ...(view.plates.clean <= FEW_PLATES && view.plates.pile
      ? [
          `${many(view.plates.pile, 'dirty plate')} ${view.plates.pile === 1 ? 'waits' : 'wait'} at the dishes.`,
        ]
      : []),
    ...(view.murat ? ['Murat is eating at the small table.'] : []),
  ].join(' ');
}
