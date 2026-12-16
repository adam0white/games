import { expect, it } from 'vitest';
import { newGame } from '../src/sim/game.ts';
import { peopleKept, weekStanding } from '../src/sim/standing.ts';
import type { ActionFact, Final, Page } from '../src/sim/types.ts';

function fact(id: string, how: string, minute: number): ActionFact {
  return { id, how, day: 1, minute, who: 'dilan' };
}

function saturday(kept: number, missed: number) {
  const s = newGame(17);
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
  s.facts = [route, fact('bus-1:call', 'listen-to-mum', 1), { ...fact('bus-8:call', 'call-mum', 8), day: 8 }];
  expect(peopleKept(s)).toEqual(['Murat']);
  s.facts.push(fact('note-3:call', 'call-mum', 3), fact('shelf-4:aylin', 'reply', 4));
  s.flags.helpedEce = true;
  expect(peopleKept(s)).toEqual(['Mum', 'Aylin', 'Ece', 'Murat']);
});

it('counts Murat only if Dilan tells him the truth after the lie', () => {
  const s = saturday(12, 8);
  s.flags.lied = 1;
  s.facts = [fact('late-1:lie', 'lie', 1)];
  expect(peopleKept(s)).not.toContain('Murat');
  s.facts.push(fact('late-2:truth', 'own-up', 2));
  expect(peopleKept(s)).toContain('Murat');
});

it('requires both kept promises and kept people', () => {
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
});
