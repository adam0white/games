/**
 * How the finished week stands: kept or slipped, and the named cost of a slipped week.
 * Scope: a pure reader of the week's evening pages. It writes nothing, so saves, exports and replay hashes are
 * unchanged. Owner aim (2026-10-27): careless play loses well over half the time, and the loss names its cost.
 */
import { LABEL } from './dilan-content.ts';
import { callFacts, completed } from './facts.ts';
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
export const PEOPLE_REQUIRED = 2;

const PEOPLE = ['Mum', 'Aylin', 'Ece', 'Murat'] as const;

export function peopleKept(s: GameState): (typeof PEOPLE)[number][] {
  const facts = s.facts ?? [];
  const latestLie = facts.findLast((fact) => fact.how === 'lie');
  const madeItRight =
    latestLie &&
    facts.some(
      (fact) =>
        fact.minute > latestLie.minute && (fact.id === 'murat-2:own' || /^late-\d+:truth$/.test(fact.id)),
    );
  const held = {
    Mum: completed(s, 'dinner-3:truth') || callFacts(s).length >= 2,
    Aylin: completed(s, 'route-3:no') || completed(s, 'shelf-4:aylin'),
    Ece: s.flags.ownedMistake || s.flags.helpedEce,
    Murat: s.flags.lied === undefined || madeItRight,
  };
  return PEOPLE.filter((name) => held[name]);
}
/** Missed promises of one kind that make it the week's named cost. */
const NAMED_FROM = 3;

export function weekStanding(s: GameState): WeekStanding | null {
  if (s.phase !== 'end' || !s.final) return null;
  const pages = s.pages.filter((pg) => weekOf(pg.day) === weekOf(s.day));
  const kept = pages.reduce((n, pg) => n + pg.kept.length, 0);
  const missed = pages.flatMap((pg) => pg.missed);
  const total = kept + missed.length;
  if (total === 0) return null;
  if (kept / total > SLIPPED_SHARE)
    return {
      kind: 'kept',
      title: 'She held the week together',
      line: 'Dilan followed through on most of her plans this week.',
    };
  const count = (label: string) => missed.filter((x) => x === label).length;
  const alarms = count(LABEL.alarm);
  const calls = count(LABEL.mum);
  const line =
    alarms >= NAMED_FROM && alarms >= calls
      ? 'Dilan overslept on several mornings this week.'
      : calls >= NAMED_FROM
        ? 'Dilan missed most of her planned evening calls to Mum.'
        : 'Dilan let several of her plans slip this week.';
  return { kind: 'slipped', title: 'The week slipped away from her', line };
}
