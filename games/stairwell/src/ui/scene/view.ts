/**
 * What the drawn building may know. This is the whole contract between the game and the picture: the facts the
 * old line map showed, plus who is at the corner shop, which the Residents list already names. Nothing here may
 * come from a secret, a resident's current activity, the gate, the boiler or a talk on the stairs.
 */
import { RIDS, type Rid } from '../../sim/building-cast.ts';
import { ECE } from '../../sim/building-copy.ts';
import { type GameState, openTasks, type Place, rOf } from '../../sim/hf-view.ts';

export interface SceneFlat {
  who: 'in' | 'asleep' | 'out';
  /** Residents visiting this flat. One may stay a little after its owner has left for work. */
  guests: Rid[];
  /** The caretaker has something to bring or do here: the dot over the door. */
  wanted: boolean;
}

export interface SceneView {
  /** Minute of the day. */
  clock: number;
  flats: Record<Rid, SceneFlat>;
  step: Rid[];
  /** Ece, the courier, resting on the step on Tuesday. The journal has just said so. */
  ece: boolean;
  roof: Rid[];
  shop: Rid[];
  me: {
    at: Place;
    /** `done` is the share of the trip behind the caretaker, 0 to 1. */
    walk: { from: Place; to: Place; done: number } | null;
    working: boolean;
    bread: boolean;
    bag: boolean;
  };
  selected: Place | null;
  /** Sunday: the residents who came, and the hands that are already up or down. */
  meeting?: { here: Rid[]; hands: Partial<Record<Rid, 'yes' | 'no'>> };
}

export function sceneView(s: GameState, selected: Place | null): SceneView {
  const at = (where: string) => RIDS.filter((id) => rOf(s, id).where === where);
  const open = openTasks(s);
  const wanted = new Set(open.filter((t) => t.carried || !t.pickup).map((t) => t.place));
  const flat = (id: Rid): SceneFlat => {
    const where = rOf(s, id).where;
    return {
      who: where === 'home' ? 'in' : where === 'asleep' ? 'asleep' : 'out',
      guests: at(`visit:${id}`),
      wanted: wanted.has(`door:${id}`),
    };
  };
  const carried = open.filter((t) => t.carried);
  const w = s.k.walk;
  return {
    clock: s.minute % 1440,
    flats: Object.fromEntries(RIDS.map((id) => [id, flat(id)])) as Record<Rid, SceneFlat>,
    step: at('step'),
    ece: s.phase === 'day' && s.minute >= ECE.from && s.minute < ECE.until,
    roof: at('roof'),
    shop: at('shop'),
    me: {
      at: s.k.at,
      walk: w
        ? {
            from: w.from,
            to: w.to,
            done: Math.min(1, Math.max(0, (s.minute - w.at0) / Math.max(1, w.at1 - w.at0))),
          }
        : null,
      working: s.k.busyTask !== null,
      bread: carried.some((t) => t.kind === 'bread'),
      bag: carried.some((t) => t.kind !== 'bread' && t.kind !== 'paper'),
    },
    selected,
  };
}

/** The title picture for a new player: Monday, half past five. Hacer and Tarık are up, Derya is on her night shift. */
export function beforeDawn(): SceneView {
  const flat = (who: SceneFlat['who']): SceneFlat => ({ who, guests: [], wanted: false });
  return {
    clock: 330,
    flats: {
      hacer: flat('in'),
      sevim: flat('asleep'),
      burak: flat('asleep'),
      derya: flat('out'),
      tarik: flat('in'),
    },
    step: [],
    ece: false,
    roof: [],
    shop: [],
    me: { at: 'room', walk: null, working: false, bread: false, bag: false },
    selected: null,
  };
}

/** The Sunday meeting in Burak's flat. `shown` is how many residents have voted so far. */
export function meetingView(s: GameState, shown: number): SceneView {
  const view = sceneView(s, null);
  const stands = s.meeting?.stands ?? [];
  const here = stands.filter((stand) => !stand.absent).map((stand) => stand.who);
  for (const id of RIDS) {
    const asleep = rOf(s, id).where === 'asleep' && !here.includes(id);
    view.flats[id] = { who: id === 'burak' ? 'in' : asleep ? 'asleep' : 'out', guests: [], wanted: false };
  }
  const hands: Partial<Record<Rid, 'yes' | 'no'>> = {};
  for (const { who } of stands.slice(0, shown)) {
    const vote = rOf(s, who).vote;
    if (vote === 'yes' || vote === 'no') hands[who] = vote;
  }
  return {
    ...view,
    step: [],
    ece: false,
    roof: [],
    shop: [],
    me: { at: 'door:burak', walk: null, working: false, bread: false, bag: false },
    meeting: { here, hands },
  };
}
