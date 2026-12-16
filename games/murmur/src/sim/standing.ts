/**
 * How the finished week stands: kept or slipped, and the named cost of a slipped week.
 * Scope: a pure reader of the week's evening pages. It writes nothing, so saves, exports and replay hashes are
 * unchanged. Owner aim (2026-10-27): careless play loses well over half the time, and the loss names its cost.
 */
import { LABEL } from './dilan-content.ts';
import { callFacts, completed, ringRoad } from './facts.ts';
import { weekOf } from './game.ts';
import type { GameState } from './types.ts';

export interface WeekStanding {
  kind: 'kept' | 'slipped';
  /** One headline for the Saturday page. */
  title: string;
  /** What the week cost, or what it held, in plain words. */
  line: string;
}

/** A week slips when Dilan keeps no more than this share of her promises. */
export const SLIPPED_SHARE = 0.55;
/** The first week also asks how many of the four people Dilan came through for. */
export const PEOPLE_REQUIRED = 2;

export const PEOPLE = ['Mum', 'Aylin', 'Ece', 'Murat'] as const;
export type Person = (typeof PEOPLE)[number];

/** The four tests name first-week moments, so the later weeks keep the promise rule alone. */
export const asksAboutPeople = (s: GameState) => weekOf(s.day) === 1;

export function peopleKept(s: GameState): Person[] {
  const held = {
    Mum: completed(s, 'dinner-3:truth') || callFacts(s).length >= 2,
    Aylin: !completed(s, 'route-3:route') || completed(s, 'shelf-4:aylin') || s.flags.shelfVisitAgreed,
    Ece: s.flags.ownedMistake || s.flags.helpedEce || completed(s, 'shadow-4:stay'),
    Murat: !ringRoad(s).stands,
  };
  return PEOPLE.filter((name) => held[name]);
}

const listOf = (names: readonly string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** What was left undone for one person, in facts the week recorded. */
function leftUndone(s: GameState, person: Person): string {
  switch (person) {
    case 'Mum':
      return callFacts(s).length === 0 ? 'She never called Mum.' : 'She called Mum only once.';
    case 'Aylin':
      return completed(s, 'dinner-3:home')
        ? 'She took an extra route and left Aylin’s birthday early.'
        : 'She took an extra route and was late for Aylin’s birthday.';
    case 'Ece':
      return s.flags.eceBlamed
        ? 'She let Ece take the blame for the wrong depot.'
        : 'She left Ece to manage alone at the depot.';
    case 'Murat':
      return s.facts.some(({ id }) => id === 'murat-2:own' || /^late-\d+:truth$/.test(id))
        ? 'She went back to blaming the ring road.'
        : 'She never told Murat the truth about being late.';
  }
}

/** Missed promises of one kind that make it the week's named cost. */
const NAMED_FROM = 3;
/** The second week has two promised calls to Mum. */
const PROMISED_CALLS = 2;

export function weekStanding(s: GameState): WeekStanding | null {
  if (s.phase !== 'end' || !s.final) return null;
  const pages = s.pages.filter((pg) => weekOf(pg.day) === weekOf(s.day));
  const kept = pages.reduce((n, pg) => n + pg.kept.length, 0);
  const missed = pages.flatMap((pg) => pg.missed);
  const total = kept + missed.length;
  if (total === 0) return null;
  const keptPlans = kept / total > SLIPPED_SHARE;
  const count = (label: string) => missed.filter((x) => x === label).length;
  const alarms = count(LABEL.alarm);
  if (asksAboutPeople(s)) {
    const people = peopleKept(s);
    const costs = PEOPLE.filter((name) => !people.includes(name)).map((name) => leftUndone(s, name));
    if (keptPlans && people.length >= PEOPLE_REQUIRED)
      return {
        kind: 'kept',
        title: 'She held the week together',
        line: `Dilan kept most of her plans. She came through for ${listOf(people)}.`,
      };
    const plans = keptPlans
      ? 'Dilan kept most of her plans.'
      : alarms >= NAMED_FROM
        ? 'Dilan overslept on several mornings this week.'
        : 'Dilan let several of her plans slip this week.';
    return {
      kind: 'slipped',
      title: 'The week slipped away from her',
      line: [plans, ...costs.slice(0, 2)].join(' '),
    };
  }
  if (keptPlans)
    return {
      kind: 'kept',
      title: 'She held the week together',
      line: 'Dilan followed through on most of her plans this week.',
    };
  const line =
    alarms >= NAMED_FROM
      ? 'Dilan overslept on several mornings this week.'
      : weekOf(s.day) === 2 && count(LABEL.mum) >= PROMISED_CALLS
        ? 'Dilan missed both of the calls she promised Mum.'
        : weekOf(s.day) === 3 && count(LABEL.mum) >= NAMED_FROM
          ? 'Dilan missed most of her planned evening calls to Mum.'
          : 'Dilan let several of her plans slip this week.';
  return { kind: 'slipped', title: 'The week slipped away from her', line };
}
