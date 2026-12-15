import { expect, it } from 'vitest';
import { PLAYTEST_EDITION } from '../src/sim/edition.ts';
import { newGame } from '../src/sim/game.ts';
import { peopleKept, weekStanding } from '../src/sim/standing.ts';
import type { ActionFact, Final, Page } from '../src/sim/types.ts';

function fact(id: string, how: string, minute: number): ActionFact {
  return { id, how, day: 1, minute, who: 'dilan' };
}

function saturday(kept: number, missed: number, version?: string) {
  const s = newGame(17, version);
  s.day = 6;
  s.phase = 'end';
  s.final = {} as Final;
  s.pages = [
    { day: 5, kept: Array<string>(kept).fill('kept'), missed: Array<string>(missed).fill('missed') } as Page,
  ];
  return s;
}

it('counts completed conversations and visits, never merely selected options', () => {
  const s = saturday(12, 8);
  s.chosen = { 'route-3': 'no', 'dinner-3': 'truth' };
  const route = fact('route-3:route', 'drive-route', 0);
  s.facts = [route, fact('bus-1:call', 'listen-to-mum', 1), fact('photos-16:photos', 'call-mum', 2)];
  expect(peopleKept(s)).toEqual(['Murat']);
  s.facts.push(fact('note-3:call', 'call-mum', 3), fact('shelf-4:aylin', 'reply', 4));
  s.flags.helpedEce = true;
  expect(peopleKept(s)).toEqual(['Mum', 'Aylin', 'Ece', 'Murat']);
});

it('counts Murat only if Dilan tells him the truth after the lie', () => {
  const s = saturday(12, 8);
  s.flags.lied = 2;
  s.facts = [fact('late-1:truth', 'own-up', 1), fact('late-2:lie', 'lie', 2)];
  expect(peopleKept(s)).not.toContain('Murat');
  s.facts.push(fact('late-4:truth', 'own-up', 3));
  expect(peopleKept(s)).toContain('Murat');
});

it('requires both kinds of follow-through and preserves the old promise-only verdict', () => {
  const s = saturday(12, 8);
  s.facts = [fact('route-3:route', 'drive-route', 3)];
  expect(weekStanding(s)?.kind).toBe('slipped');
  s.flags.ownedMistake = true;
  s.facts = [fact('dinner-3:truth', 'dinner', 3), fact('route-3:no', 'decline', 4)];
  expect(weekStanding(s)?.kind).toBe('kept');
  expect(weekStanding(s)?.line).toMatch(/Mum|Aylin|Ece|Murat/);
  const page = s.pages[0];
  if (!page) throw new Error('Missing fifth page');
  page.missed.push(page.kept.pop() ?? 'kept');
  expect(weekStanding(s)?.kind).toBe('slipped');
  expect(weekStanding(saturday(12, 8, PLAYTEST_EDITION))?.kind).toBe('kept');
});
