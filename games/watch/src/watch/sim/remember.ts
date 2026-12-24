/**
 * What the village remembers of a winter: what each person did on the watched nights and on the days nobody watched, and
 * the farewell to someone who died. Only things that happened are kept, and every sentence here is made from one of
 * them. The game keeps this itself, since the people's own past is let go of as the winter passes (`WatchActors`).
 */

import type { Person } from './actor.ts';
import { spousesOf } from './actor-life.ts';
import { DAY, SECTION_IDS, type SectionId, theSection, type WatcherId } from './config.ts';
import { ageOf, childrenOf, householdOf, living, seasonNow, toldYear } from './life.ts';
import { nameOf, their, villager } from './people.ts';
import type { NightNote, WatchState } from './state.ts';

/** Something a person did or met with on a watched night. */
export interface Deed {
  who: WatcherId;
  night: number;
  kind:
    | 'drove'
    | Extract<NightNote['kind'], 'bitten' | 'downed' | 'carried' | 'carrier' | 'together' | 'home'>;
  section?: SectionId;
  other?: WatcherId;
}
/** On how many days of this winter someone did a kind of work, and the last of them. */
export type Works = Record<string, Record<string, { days: number; last: number }>>;

/** Told when someone has died, and kept for good. */
export interface Farewell {
  who: WatcherId;
  name: string;
  /** The year as it is told (`toldYear`). */
  year: number;
  minute: number;
  /** How the chronicle tells it. */
  text: string;
  /** Who they were. */
  were: string[];
  /** What they did since the winter began. */
  did: string[];
  /** What someone who is left shares with them. */
  memory: { who: string; text: string } | null;
  /** Their husband or wife, children, parents and those they looked after when they died. Pages kept before this was told have none. */
  kin?: { spouses: WatcherId[]; children: WatcherId[]; parents: WatcherId[]; wards: WatcherId[] };
}

/** What someone did, in the past tense. An activity not named here is left out. */
export const DID: Record<string, string> = {
  sleep: 'slept',
  eat: 'ate',
  work: 'worked',
  mend: 'mended the bell rope',
  pray: 'prayed',
  rest: 'rested at home',
  play: 'played',
  chores: 'did the chores',
  supper: 'sat down to supper',
  'stand the wall': 'stood the watch',
  'gather stones': 'gathered stones for the wall',
  'mend and carry': 'did the mending and carrying',
  'sling practice': 'practised with the sling',
  'an evening at the well': 'spent the evening at the well',
};
/** Everyone does these every day. They are told only of someone who did nothing else. */
export const EVERY_DAY = new Set(['sleep', 'eat', 'rest', 'supper', 'pray']);

/** Most telling first: what happened on the wall, then whom they stood with. */
const KINDS: Deed['kind'][] = ['carrier', 'drove', 'carried', 'bitten', 'downed', 'home', 'together'];
const isDeed = (kind: string): kind is Deed['kind'] => (KINDS as string[]).includes(kind);

/** Keeps what the night's notes say people did. Called once at each dawn. */
export function keepDeeds(s: WatchState): void {
  for (const n of s.notes)
    if (isDeed(n.kind))
      s.deeds.push({
        who: n.who,
        night: s.winterNight,
        kind: n.kind,
        ...(n.section ? { section: n.section } : {}),
        ...(n.other ? { other: n.other } : {}),
      });
  for (const section of SECTION_IDS)
    for (const who of new Set(s.tally.heroes[section]))
      s.deeds.push({ who, night: s.winterNight, kind: 'drove', section });
}

/** Keeps what people finished on one day. */
export function keepWorks(
  s: WatchState,
  events: readonly { kind: string; personId?: string; action?: string; status?: string }[],
): void {
  const day = Math.floor((s.minute - 1) / DAY);
  for (const e of events) {
    if (e.kind !== 'finish' || e.status !== 'completed' || !e.action || !e.personId) continue;
    if (!DID[e.action] || !s.cast[e.personId]) continue;
    const own = s.works[e.personId] ?? {};
    const done = own[e.action] ?? { days: 0, last: -1 };
    s.works[e.personId] = own;
    own[e.action] = done;
    if (done.last !== day) done.days += 1;
    done.last = day;
  }
}

const NIGHTS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
];
const onNight = (n: number): string => `on the ${NIGHTS[n - 1] ?? `${n}th`} night`;
export function listNames(names: string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** A deed as they tell it (`own`), or as it is told of them after their name. */
function deedWords(s: WatchState, d: Deed, own: boolean): string | null {
  const at = d.section ? theSection(d.section) : 'the wall';
  const other = d.other ? nameOf(s, d.other) : null;
  const when = onNight(d.night);
  const i = own ? 'I ' : '';
  switch (d.kind) {
    case 'drove':
      return `${i}drove off an attack at ${at} ${when}`;
    case 'bitten':
      return own ? `A wolf bit me at ${at} ${when}` : `was bitten by a wolf at ${at} ${when}`;
    case 'downed':
      return `${i}was knocked down at ${at} ${when}`;
    case 'carrier':
      return other && `${i}carried ${other} down from the wall ${when}`;
    case 'carried':
      return (
        other &&
        (own
          ? `${other} carried me down from the wall ${when}`
          : `was carried down from the wall by ${other} ${when}`)
      );
    case 'together':
      return other && `${i}stood at ${at} with ${other} ${when}`;
    case 'home':
      return `${i}left the wall for home ${when}`;
  }
}

const rank = (d: Deed): number => KINDS.indexOf(d.kind);

/** What someone did this winter, most telling first, each with the kind of thing it was. */
function told(s: WatchState, who: string, own: boolean): { kind: string; text: string; night: boolean }[] {
  const i = own ? 'I ' : '';
  const deeds = s.deeds
    .filter((d) => d.who === who)
    .sort((a, b) => rank(a) - rank(b) || b.night - a.night)
    // One of each kind: a winter of standing together is not a list of nights.
    .filter((d, at, all) => all.findIndex((x) => x.kind === d.kind) === at)
    .flatMap((d) => {
      const text = deedWords(s, d, own);
      return text ? [{ kind: d.kind, text, night: true }] : [];
    });
  const all = Object.entries(s.works[who] ?? {});
  const work = all.filter(([action]) => !EVERY_DAY.has(action));
  const works = (work.length ? work : all)
    .sort(([, a], [, b]) => b.days - a.days)
    .map(([action, w]) => ({
      kind: action,
      text: `${i}${DID[action]} on ${w.days === 1 ? 'one day' : `${w.days} days`}`,
      night: false,
    }));
  return [...deeds, ...works];
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** What the dead did since the winter began: at most three things of the nights and two of the days. */
function didWords(s: WatchState, who: string): string[] {
  const all = told(s, who, false);
  return [...all.filter((x) => x.night).slice(0, 3), ...all.filter((x) => !x.night).slice(0, 2)].map(
    (x) => `${capital(x.text)}.`,
  );
}

function daysBefore(s: WatchState, p: Person, n: number): string {
  const she = s.cast[p.id]?.sex === 'female' ? 'she' : 'he';
  if (n <= 0) return `on ${their(s, p.id)} last day`;
  return n === 1 ? `the day before ${she} died` : `${n} days before ${she} died`;
}

/** Something a person who is left did together with, or for, the one who died. */
function sharedMemory(s: WatchState, p: Person): Farewell['memory'] {
  const here = living(s).filter((q) => q.id !== p.id && ageOf(q, s.minute) >= 5);
  const is = new Set(here.map((q) => q.id));
  const deeds = s.deeds
    .filter((d) => d.other && ((d.who === p.id && is.has(d.other)) || (d.other === p.id && is.has(d.who))))
    .sort((a, b) => rank(a) - rank(b) || b.night - a.night);
  for (const d of deeds) {
    const by = d.who === p.id ? (d.other as string) : d.who;
    const at = d.section ? theSection(d.section) : 'the wall';
    const name = nameOf(s, p.id);
    const when = onNight(d.night);
    const helped = d.kind === 'carrier' ? d.who : d.kind === 'carried' ? d.other : null;
    if (helped)
      return {
        who: nameOf(s, by),
        text:
          helped === by
            ? `I carried ${name} down from the wall ${when}.`
            : `${name} carried me down from the wall ${when}.`,
      };
    if (d.kind === 'together') return { who: nameOf(s, by), text: `${name} and I stood at ${at} ${when}.` };
  }
  const mine = s.works[p.id] ?? {};
  const home = new Set(householdOf(s, p).map((q) => q.id));
  // Those of the same house first.
  for (const q of [...here].sort((a, b) => Number(home.has(b.id)) - Number(home.has(a.id))))
    for (const [action, w] of Object.entries(s.works[q.id] ?? {}))
      if (!EVERY_DAY.has(action) && mine[action]?.last === w.last)
        return {
          who: nameOf(s, q.id),
          text: `${nameOf(s, p.id)} and I both ${DID[action]} ${daysBefore(s, p, Math.floor((s.minute - 1) / DAY) - w.last)}.`,
        };
  const wed = here.find((q) => spousesOf(p).includes(q.id));
  if (wed) return { who: nameOf(s, wed.id), text: `${nameOf(s, p.id)} and I were married.` };
  const same = here.find((q) => home.has(q.id));
  return same ? { who: nameOf(s, same.id), text: `${nameOf(s, p.id)} and I lived in the same house.` } : null;
}

/** Keeps the farewell to someone who has just died. `text` is the chronicle's line. */
export function bidFarewell(s: WatchState, p: Person, text: string): void {
  const v = villager(s, p.id);
  const wed = spousesOf(p).filter((id) => s.cast[id]);
  // Those they cared for are their children and their wards.
  const cared = childrenOf(s, p).map((q) => q.id);
  const own = cared.filter((id) => s.cast[id]?.parents?.includes(p.id));
  const children = own.map((id) => nameOf(s, id));
  s.farewells.push({
    who: p.id,
    name: v.name,
    year: s.phase === 'thaw' ? s.year : toldYear(s.year, seasonNow(s)),
    minute: s.minute,
    text,
    were: [
      `${v.name} was ${Math.floor(ageOf(p, s.minute))} years old.`,
      ...(v.note ? [`The roster said: “${v.note.replace(/\.$/, '')}.”`] : []),
      ...(wed.length ? [`Married to ${listNames(wed.map((id) => nameOf(s, id)))}.`] : []),
      ...(children.length ? [`Parent of ${listNames(children)}.`] : []),
    ],
    did: didWords(s, p.id),
    memory: sharedMemory(s, p),
    kin: {
      spouses: wed,
      children: own,
      parents: v.parents ?? [],
      wards: cared.filter((id) => !own.includes(id)),
    },
  });
}

/** How the winter ended for everyone: what those who are left have to tell, and who is not here any more. */
export function reckoning(s: WatchState) {
  return {
    ...survivors(s),
    died: s.farewells.filter((f) => f.minute >= s.remembered),
    /** Who came to live here as the snow went. */
    came: living(s)
      .filter((p) => !s.wintered.includes(p.id))
      .map((p) => nameOf(s, p.id)),
    left: Object.values(s.cast)
      .filter((v) => v.status === 'left' && (v.until ?? 0) >= s.remembered)
      .map((v) => v.name),
  };
}

/**
 * Whether hunger took them. That comes in the spring, after the winter (`starve` in life.ts). It is read from the
 * chronicle's line, so that a saved page keeps its shape.
 */
const tookByHunger = (f: Farewell) => /\bhunger\b/.test(f.text);

/**
 * What someone lost or began this winter, in their own words: a death in the family, a wedding, a birth. `also` is what
 * the next one in the family says when somebody has already said `text`: two children who lost the same father.
 */
function turns(s: WatchState, p: Person): { kind: string; text: string; also?: string }[] {
  const woman = (id: string) => s.cast[id]?.sex === 'female';
  const out: { kind: string; text: string; also?: string }[] = [];
  for (const f of s.farewells) {
    if (f.minute < s.remembered || !f.kin) continue;
    const when = tookByHunger(f) ? 'to hunger in the spring' : 'this winter';
    const she = woman(f.who);
    const was = f.kin.spouses.includes(p.id)
      ? she
        ? 'wife'
        : 'husband'
      : f.kin.parents.includes(p.id)
        ? she
          ? 'daughter'
          : 'son'
        : f.kin.children.includes(p.id)
          ? she
            ? 'mother'
            : 'father'
          : null;
    if (was)
      out.push({
        kind: 'lost',
        text: `I lost my ${was}, ${f.name}, ${when}`,
        also: `${f.name} was my ${was} too`,
      });
    else if (f.kin.wards.includes(p.id))
      out.push({
        kind: 'lost',
        text: `I lost ${f.name}, who looked after me, ${when}`,
        also: `${f.name} looked after me too`,
      });
  }
  const wed = spousesOf(p);
  for (const l of s.chronicle) {
    if (l.minute < s.remembered || !l.who) continue;
    const other = l.who === p.id ? wed[0] : wed.find((id) => id === l.who);
    if (l.kind === 'marriage' && other)
      out.push({ kind: 'married', text: `I married ${nameOf(s, other)} this winter` });
    if (l.kind === 'birth' && s.cast[l.who]?.parents?.includes(p.id))
      out.push({
        kind: 'born',
        text: `My ${woman(l.who) ? 'daughter' : 'son'}, ${nameOf(s, l.who)}, was born this winter`,
        also: `${nameOf(s, l.who)} is my ${woman(l.who) ? 'daughter' : 'son'} too`,
      });
  }
  return out;
}

/** At most this many people tell only how many days they worked: a list of counts says little. */
const MOST_COUNTS = 2;
/** The work worth a count, most telling first. Work not named here is not told at the thaw. */
const COUNTED = [
  'stand the wall',
  'gather stones',
  'mend',
  'sling practice',
  'mend and carry',
  'work',
  'chores',
];

/**
 * Everyone who lived through the winter. Each tells one true thing: something that happened on the wall, someone they
 * stood with, something lost or begun, or, for at most two people, a count of work. They tell one of a kind that
 * nobody before them has told, if they have one, and never a sentence somebody has said. Whoever has nothing to tell is only named, as are the very young.
 */
function survivors(s: WatchState): { lived: { who: string; text: string }[]; also: string[] } {
  const here = living(s)
    .filter((p) => s.wintered.includes(p.id))
    .map((p) => {
      const speaks = ageOf(p, s.minute) >= 4;
      const all = speaks ? told(s, p.id, true) : [];
      const events: { kind: string; text: string; also?: string }[] = all.filter((x) => x.night);
      return {
        who: nameOf(s, p.id),
        events: [...events, ...(speaks ? turns(s, p) : [])],
        works: all.filter((x) => !x.night),
      };
    });
  const lines = new Map<string, string>();
  const used = new Set<string>();
  const said = new Set<string>();
  for (const { who, events } of here) {
    const own = events.flatMap(({ kind, text, also }) => [
      { kind, text },
      ...(also && said.has(text) ? [{ kind, text: also }] : []),
    ]);
    const fresh = own.filter((x) => !said.has(x.text));
    const line = fresh.find((x) => !used.has(x.kind)) ?? fresh[0];
    if (!line) continue;
    used.add(line.kind);
    said.add(line.text);
    lines.set(who, line.text);
  }
  // Two different kinds of work from two people.
  let counts = 0;
  for (const kind of COUNTED) {
    if (counts === MOST_COUNTS) break;
    for (const { who, works } of here) {
      const line = lines.has(who) ? undefined : works.find((x) => x.kind === kind);
      if (!line) continue;
      lines.set(who, line.text);
      counts += 1;
      break;
    }
  }
  return {
    lived: here.flatMap(({ who }) => {
      const text = lines.get(who);
      return text ? [{ who, text: `“${text}.”` }] : [];
    }),
    also: here.filter(({ who }) => !lines.has(who)).map(({ who }) => who),
  };
}

/** A new winter is remembered from its start. */
export function beginRemembering(s: WatchState): void {
  s.deeds = [];
  s.works = {};
  s.remembered = s.minute;
}
