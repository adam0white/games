/** Which room, who is in it and what stands where, for every step of Halil's month. Objects come from what
 * happened (`did`), so a glass, a jar or a chair tells the same story as the words. The ready pose asks the
 * same predicate as the rule, so the picture cannot promise something he will not do. */
import type { ActKind, Props, SceneSpec } from '../../ui/scene/types.ts';
import { type Card, EID_SCENES, PARTS_OF_MONTH } from './cards.ts';
import { laid, received } from './eid.ts';
import { isFasting } from './fast.ts';
import { type EidHow, readyAlone, type Thread } from './rules.ts';
import { done, type Story } from './view.ts';

const did = (s: Story, id: string) => done(s, id) === true;

/** What has settled in the kitchen by a given part of the month. */
function kitchen(s: Story, at: number, minute: number, extra: Props = {}): Props {
  const eats = !isFasting(at, minute);
  const sat = Object.keys(s.did).some((id) => id.includes('-table') && did(s, id));
  const sawJar = s.did['hl-2-table']?.outcome === 'said' || s.did['hl-2-table']?.outcome === 'alone';
  const jarGone = did(s, 'hl-5-table');
  return {
    chairOut: sat,
    tablet: at >= 4 ? 2 : 1,
    jar: jarGone ? 2 : sawJar ? 1 : 0,
    oven: at === 2 && !did(s, 'hl-2-call'),
    // He drew it on the fourth night, and it stays drawn until morning.
    curtain: at === 2 && s.did['hl-2-walk']?.outcome === 'undone',
    tea: eats,
    bread: eats,
    ...extra,
  };
}
const ramadan = (p: number) => PARTS_OF_MONTH[p - 1]?.ramadan || 31;
const spec = (
  place: string,
  minuteOfDay: number,
  p: number,
  props: Props,
  people: string[] = [],
  mood: SceneSpec['mood'] = {},
): SceneSpec => ({ place, minuteOfDay, day: ramadan(p), props, people, mood });

/** The picture while a card is open. */
export function cardPicture(s: Story, c: Card): SceneSpec {
  const ready = readyAlone(s.head, c);
  const m = c.minute;
  const p = c.part;
  const tired = { tired: p <= 2 ? 0.35 : 0.15 };
  const room = (extra: Props, people: string[] = []) =>
    spec('hl-kitchen', m, p, kitchen(s, p, m, { ready, ...extra }), people, tired);
  switch (c.id) {
    case 'hl-1-table-b':
      return room({
        spot: ready ? 1 : 0,
        newspaper: true,
        glass2: true,
        dish: true,
        pide: did(s, 'hl-1-plain') ? 0 : 2,
      });
    case 'hl-2-table':
      return room({ spot: ready ? 1 : 0, drum: true, oven: false, pide: did(s, 'hl-1-plain') ? 0 : 1 });
    case 'hl-4-table-b':
      return room({ spot: ready ? 1 : 0, notebook: true, places: 1, gullac: true });
    case 'hl-5-table':
      return room({ spot: ready ? 1 : 0, drum: true });
    case 'hl-1-plain':
      return spec('hl-street', m, p, { spot: 0, ready, queue: true, pide: 2 }, ['riza'], tired);
    case 'hl-2-plain':
      return spec('hl-gate', m, p, { spot: 0, ready, crowd: 2, men: true }, ['osman'], tired);
    case 'hl-3-plain':
      return spec('hl-street', m, p, { spot: 1, ready, kettle: true }, ['osman'], tired);
    case 'hl-5-plain':
      return spec('hl-street', m, p, { spot: 1, ready }, ['osman'], tired);
    case 'hl-1-door':
      return spec('hl-landing', m, p, { open: 1, ready, carry: 1 }, ['hacer'], tired);
    case 'hl-2-door':
      return spec('hl-landing', m, p, { open: 1, ready, carry: 2 }, ['hacer'], tired);
    case 'hl-3-door':
      return room({ spot: 4, water: true, tea: false });
    case 'hl-4-door':
      return spec('hl-landing', m, p, { open: 1, ready, hold: 0 }, ['hacer'], tired);
    case 'hl-5-door':
      return spec('hl-street', m, p, { spot: 2, ready, jar: did(s, 'hl-5-table') }, ['hacer'], tired);
    case 'hl-2-walk':
    case 'hl-4-walk':
      return room({ spot: 3, oven: false });
    case 'hl-3-walk':
      return spec('hl-street', m, p, { spot: 1, seated: true, ready, bike: true }, ['riza'], { tired: 0.8 });
    case 'hl-5-walk':
      return spec('hl-grave', m, p, { ready, boy: true });
    default:
      if (c.thread === 'call') return room({ spot: 4, phone: ready ? 2 : 1, glass2: p === 1, radio: false });
      return room({ spot: ready ? 1 : 0 });
  }
}

/** The picture after your choice, and the movement he makes in it. */
export function afterPicture(s: Story, c: Card): { spec: SceneSpec; act: ActKind | null } {
  const outcome = s.did[c.id]?.outcome;
  const yes = did(s, c.id);
  const forced = outcome === 'insisted';
  const m = c.minute + (c.thread === 'walk' ? 15 : 2);
  const p = c.part;
  const mood = forced ? { tense: 0.5 } : { tired: yes ? 0.05 : 0.4 };
  const room = (extra: Props, people: string[] = []) =>
    spec('hl-kitchen', m, p, kitchen(s, p, m, extra), people, mood);
  const act: ActKind | null = forced
    ? 'insisted'
    : outcome === 'refused'
      ? 'refuse'
      : outcome === 'said'
        ? 'agree'
        : null;
  const still = (x: SceneSpec) => ({ spec: x, act: null });
  const move = (x: SceneSpec) => ({ spec: x, act });
  switch (c.thread) {
    case 'table': {
      const extra: Props = {
        drum: false,
        ...(c.id === 'hl-1-table-b'
          ? { newspaper: true, glass2: !forced, pide: did(s, 'hl-1-plain') ? 0 : 2 }
          : {}),
        ...(c.id === 'hl-2-table' ? { oven: false, pide: did(s, 'hl-1-plain') ? 0 : 1 } : {}),
        ...(c.id === 'hl-4-table-b' ? { notebook: true, gullac: true } : {}),
      };
      if (yes) return still(room({ spot: 2, places: 1, hold: c.id === 'hl-4-table-a' ? 5 : 0, ...extra }));
      if (c.id === 'hl-4-table-b') {
        // An hour later, when he opens the notebook again.
        const later = room({ spot: 4, hold: 4, ...extra, notebook: false });
        return still({ ...later, minuteOfDay: 20 * 60 + 25 });
      }
      return still(room({ spot: 0, hold: 1, dark: c.id === 'hl-1-table-b', ...extra }));
    }
    case 'call':
      return still(room({ spot: yes ? 2 : 4, phone: yes ? 1 : 3, glass2: p === 1 }));
    case 'plain':
      if (c.id === 'hl-1-plain')
        return still(
          spec('hl-street', m, p, { spot: 0, ready: yes, queue: true, pide: yes ? 1 : 2 }, ['riza'], mood),
        );
      if (c.id === 'hl-2-plain')
        return move(spec('hl-gate', m, p, { spot: 0, ready: yes, crowd: 2, men: true }, ['osman'], mood));
      if (c.id === 'hl-3-plain')
        return still(
          spec(
            'hl-street',
            m,
            p,
            { spot: 1, ready: yes, kettle: false, guest: yes && !forced },
            ['osman'],
            mood,
          ),
        );
      return still(spec('hl-street', m, p, { spot: 1, ready: yes, envelope: true }, ['osman'], mood));
    case 'door':
      if (c.id === 'hl-1-door')
        return still(
          yes
            ? room(
                {
                  spot: 4,
                  ready: true,
                  brought: true,
                  newspaper: true,
                  glass2: true,
                },
                ['hacer'],
              )
            : spec('hl-landing', m, p, { open: 0, mat: 0 }, ['hacer'], mood),
        );
      if (c.id === 'hl-2-door')
        return still(
          yes
            ? room({ spot: 2, radio: true, oven: false }, ['hacer'])
            : spec('hl-landing', m, p, { open: 0, mat: 1 }, [], mood),
        );
      if (c.id === 'hl-3-door')
        return still(
          yes
            ? room({ spot: forced ? 4 : 2, water: true, tea: false }, ['hacer'])
            : // A hand's width: she is on the landing, with the soup.
              spec('hl-landing', m, p, { open: 1, ready: false, carry: 1 }, ['hacer'], mood),
        );
      if (c.id === 'hl-4-door') return still(yes ? room({ spot: 0 }, ['hacer']) : room({ spot: 0 }));
      return still(
        spec(
          'hl-street',
          m,
          p,
          { spot: 2, ready: yes, iron: yes, doorOpen: yes, jar: did(s, 'hl-5-table') },
          ['hacer'],
          mood,
        ),
      );
    case 'walk':
      if (c.id === 'hl-2-walk' || c.id === 'hl-4-walk') {
        const crowd = c.id === 'hl-4-walk' ? 2 : 1;
        if (yes)
          return still(
            spec(
              'hl-gate',
              m,
              p,
              { spot: forced ? 2 : 1, crowd, bike: c.id === 'hl-2-walk' },
              forced ? [] : ['riza'],
              mood,
            ),
          );
        return still(room({ spot: 3, oven: false, dark: true }));
      }
      if (c.id === 'hl-3-walk')
        return yes
          ? still(spec('hl-clinic', m, p, { cuff: true, doorway: !forced }, forced ? [] : ['riza'], mood))
          : still(
              spec('hl-street', m, p, { spot: 1, seated: true, nurse: true, bike: true }, [], { tired: 0.8 }),
            );
      return still(
        yes
          ? spec('hl-grave', m, p, { atStone: true, wipe: !forced, cloth: true, boy: true }, [], mood)
          : spec('hl-grave', 19 * 60 + 20, p, { atStone: true, wipe: false, families: false }, [], mood),
      );
  }
}

/** The first page of a day: the room as he finds it. */
export function openingPicture(s: Story, p: number): SceneSpec {
  if (p > 5) return spec('hl-kitchen', 400, 6, kitchen(s, 6, 400, { spot: 5, shirt: true }));
  const first = p === 2 ? 225 : p === 5 ? 262 : 295;
  return spec(
    'hl-kitchen',
    first,
    p,
    kitchen(s, p, first, {
      spot: 5,
      dark: true,
      oven: false,
      curtain: false,
      pide: p === 2 && !did(s, 'hl-1-plain') ? 1 : 0,
    }),
  );
}

/** The page at night: the kitchen with the day's things left in it. */
export function eveningPicture(s: Story, p: number): SceneSpec {
  return spec(
    'hl-kitchen',
    1350,
    p,
    kitchen(s, p, 1350, {
      spot: 5,
      oven: false,
      glass2: p === 1 && s.did['hl-1-table-b']?.outcome !== 'insisted',
      notebook: p === 4,
      tablet: p >= 3 ? 2 : 1,
      pide: p === 1 && !did(s, 'hl-1-plain') ? 2 : 0,
      radio: false,
    }),
  );
}

// ---------- the holiday ----------

/** Before he has begun: the moment your phrase is asking about. */
export function eidAskPicture(s: Story, t: Thread): SceneSpec {
  return eidPicture(s, t, null);
}
export function eidPicture(s: Story, t: Thread, how: EidHow | null): SceneSpec {
  const minute = EID_SCENES.find((x) => x.thread === t)?.minute ?? 480;
  const yes = how === 'own' || how === 'said';
  const at = (place: string, props: Props, people: string[] = []) => spec(place, minute, 6, props, people);
  switch (t) {
    case 'walk':
      return how === null
        ? at('hl-gate', { spot: 0, crowd: 2, men: true })
        : yes
          ? at('hl-gate', { spot: 1, crowd: 1, men: true }, how === 'own' ? ['riza'] : [])
          : at('hl-gate', { spot: 2, crowd: 1, men: true }, ['riza']);
    case 'table':
      return at(
        'hl-kitchen',
        kitchen(
          s,
          6,
          minute,
          how === null
            ? { spot: 0, hold: 1 }
            : yes
              ? { spot: 2, places: 2 }
              : { spot: 0, hold: 1, aside: true },
        ),
      );
    case 'door':
      return how === null
        ? at('hl-landing', { open: 0, mat: 0 })
        : yes
          ? at('hl-landing', { open: 2, mat: 3 }, ['hacer'])
          : at('hl-landing', { open: 1, ready: false, mat: 0 }, ['hacer']);
    case 'plain':
      return at(
        'hl-street',
        {
          spot: 2,
          ready: yes,
          visitors: true,
          doorOpen: received(s) || did(s, 'hl-5-door'),
          iron: did(s, 'hl-5-door'),
        },
        ['riza'],
      );
    case 'call':
      return at('hl-landing', { open: 2, mat: received(s) ? 3 : 0 }, ['selin']);
  }
}
/** The picture that closes the month. Selin came in every ending. The table is laid only if he laid it. */
export function lastPicture(s: Story): SceneSpec {
  const set = laid(s);
  const guests = received(s);
  return spec(
    'hl-kitchen',
    17 * 60,
    6,
    kitchen(s, 6, 17 * 60, {
      spot: set ? 2 : 4,
      ready: true,
      cloth: set && did(s, 'hl-4-call'),
      places: set ? (guests ? 3 : 2) : 0,
      gullac: set,
      chairOut: true,
    }),
    guests ? ['selin', 'hacer'] : ['selin'],
  );
}
