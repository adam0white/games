/**
 * What the village remembers of a winter: what each person did on the watched nights and on the days nobody watched, and
 * the farewell to someone who died. Only things that happened are kept, and every sentence here is made from one of
 * them. The game keeps this itself, since the people's own past is let go of as the winter passes (`WatchActors`).
 */
import type { Person } from './actor.ts';
import { spousesOf } from './actor-life.ts';
import { DAY, SECTION_IDS, type SectionId, type WatcherId } from './config.ts';
import { ageOf, childrenOf, householdOf, living, seasonNow, toldYear } from './life.ts';
import { theSection } from './night.ts';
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

/** Most telling first. */
const KINDS: Deed['kind'][] = ['carrier', 'drove', 'carried', 'bitten', 'downed', 'together', 'home'];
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
  const children = childrenOf(s, p).map((q) => nameOf(s, q.id));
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
  });
}

/** How the winter ended for everyone: one true line from each person who is left, and who is not here any more. */
export function reckoning(s: WatchState) {
  return {
    lived: survivorLines(s),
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
 * One true line from each person who lived through the winter. Where someone has more than one thing to tell, they tell
 * one that nobody before them has told. Someone too young to speak of it is told of.
 */
function survivorLines(s: WatchState): { who: string; text: string }[] {
  const used = new Set<string>();
  return living(s)
    .filter((p) => s.wintered.includes(p.id))
    .map((p) => {
      const who = nameOf(s, p.id);
      const all = ageOf(p, s.minute) >= 4 ? told(s, p.id, true) : [];
      const line = all.find((x) => !used.has(x.kind)) ?? all[0];
      if (!line) return { who, text: `${who} lived to see the thaw.` };
      used.add(line.kind);
      return { who, text: `“${line.text}.”` };
    });
}

/** A new winter is remembered from its start. */
export function beginRemembering(s: WatchState): void {
  s.deeds = [];
  s.works = {};
  s.remembered = s.minute;
}
