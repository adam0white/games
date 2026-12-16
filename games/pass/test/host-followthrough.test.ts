/** Scope: finite heard words, consent-based private time and physical abandoned plates.
 * HF chooses the activity; these controls never set a Person's feelings or decision.
 */
import { expect, it } from 'vitest';
import { PRIVATE_CLUES } from '../src/sim/cast-scenes.ts';
import { replayExport } from '../src/sim/continuation.ts';
import { interrupt, verifyCommunity } from '../src/sim/hf4-person.ts';
import { advance } from '../src/sim/host-policy.ts';
import {
  boardDefaults,
  cloneState,
  contactAvailable,
  exportRun,
  newGame,
  onShift,
  personOf,
  queueInput,
  restoreState,
  stationOf,
  step,
} from '../src/sim/kitchen.ts';
import { clearingAvailable, heardTopics, privateConversationAvailable } from '../src/sim/kitchen-edition.ts';
import { offerUnavailable } from '../src/ui/people-offers.ts';

function service() {
  const s = newGame(42, 'pass@21');
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  return s;
}
const raw = (s: ReturnType<typeof service>) => JSON.parse(JSON.stringify(cloneState(s)));

it('keeps private words unheard until an actual conversation completes, then offers their source', () => {
  const s = service();
  expect(privateConversationAvailable(s, 'dilek')).toBe(true);
  queueInput(s, { kind: 'cast-talk', who: 'dilek', choice: 'invite' });
  expect(personOf(s, 'dilek').activity?.affordanceId).toBe('conversation');
  expect(stationOf(s, 'dilek')).toBeNull();
  expect(s.said.some((line) => line.text === PRIVATE_CLUES.dilek)).toBe(false);
  const restored = restoreState(raw(s));
  for (let i = 0; i < 5; i++) {
    step(s);
    step(restored);
  }
  expect(s.said.filter((line) => line.text === PRIVATE_CLUES.dilek)).toHaveLength(1);
  expect(privateConversationAvailable(s, 'dilek')).toBe(false);
  expect(s.said.every((line) => !/\d{2}:\d{2}\.\d/.test(line.text))).toBe(true);
  expect(heardTopics(s, 'dilek').some((topic) => topic.text === PRIVATE_CLUES.dilek)).toBe(true);
  expect(heardTopics(s, 'selim').some((topic) => topic.text === PRIVATE_CLUES.dilek)).toBe(false);
  expect(raw(restored)).toEqual(raw(s));
  const topic = heardTopics(s, 'dilek').find((topic) => topic.text === PRIVATE_CLUES.dilek);
  if (!topic) throw new Error('Missing actually heard account.');
  queueInput(s, { kind: 'cast-talk', who: 'dilek', choice: 'follow-up', topic: topic.id });
  expect(s.kitchen?.conversations.at(-1)?.source).toEqual({ at: topic.at, text: topic.text });
  expect(contactAvailable(s, 'dilek', 'follow-up')).toBe(false);
  expect(s.said.some((line) => line.who === 'chef' && line.text.includes(topic.text))).toBe(true);
  expect(raw(replayExport(exportRun(s, '4.12.0')))).toEqual(raw(s));
  expect(verifyCommunity(s.chef).verified).toBe(true);
  // Presentation retention control: evict the rolling speech log, leaving actual
  // completed work and HF untouched. This edited-log fixture makes no host replay claim.
  const aged = restoreState(raw(s));
  aged.said = [];
  for (let i = 0; i < 5; i++) step(aged);
  expect(privateConversationAvailable(aged, 'dilek')).toBe(false);
  expect(offerUnavailable(aged, 'dilek')).toContain('already heard');
  expect(heardTopics(aged, 'dilek').some((entry) => entry.text === PRIVATE_CLUES.dilek)).toBe(true);
  const cold = restoreState(raw(aged));
  expect(heardTopics(cold, 'dilek')).toEqual(heardTopics(aged, 'dilek'));
}, 120000);

it('reveals no account from an interrupted private activity or a later ordinary completion', () => {
  const s = service();
  queueInput(s, { kind: 'cast-talk', who: 'dilek', choice: 'invite' });
  expect(personOf(s, 'dilek').activity?.affordanceId).toBe('conversation');
  // Receipt control: interrupt the real activity through HF. No Person fields are edited.
  interrupt(personOf(s, 'dilek'), s.minute, 'control:conversation-interrupted');
  for (let i = 0; i < 5; i++) step(s);
  queueInput(s, { kind: 'cast-talk', who: 'dilek', choice: 'check-in' });
  for (let i = 0; i < 5; i++) step(s);
  expect(
    s.kitchen?.conversations.find((entry) => entry.private && entry.activity)?.interrupted,
  ).toBeDefined();
  expect(s.said.some((line) => line.text === PRIVATE_CLUES.dilek)).toBe(false);
  expect(heardTopics(s, 'dilek').some((topic) => topic.text === PRIVATE_CLUES.dilek)).toBe(false);
  expect(verifyCommunity(s.chef).verified).toBe(true);
}, 120000);

it('clears one abandoned meal, conserves its plate, and retains fallback after interruption', () => {
  // A cook who works in the dining room carries the meals, so a table can leave while its plate is on the way.
  const s = newGame(42, 'pass@21');
  while (s.night < 2) advance(s, 'none');
  queueInput(s, { kind: 'board', rows: boardDefaults(s) });
  queueInput(s, { kind: 'open' });
  const carried = () => s.kitchen?.followup?.deliveries.find((d) => d.outcome === 'carrying');
  for (let i = 0; i < 250 && !carried(); i++) {
    if (personOf(s, 'rafi').activity?.affordanceId !== 'room')
      queueInput(s, { kind: 'kitchen-task', who: 'rafi', task: 'room' });
    step(s);
  }
  const ticket = s.tickets.find((t) => t.id === carried()?.ticket);
  expect(ticket, 'a meal is on its way to a table').toBeDefined();
  if (!ticket) return;
  // The only edit: this table has no patience left.
  ticket.patience = s.minute - ticket.at - 1;
  step(s);
  expect(ticket).toMatchObject({ status: 'walked' });
  expect(ticket.platedAt).toBeDefined();
  expect(ticket.servedAt).toBeUndefined();
  expect(clearingAvailable(s, ticket.id)).toBe(true);
  const fallback = s.plates.dirty.find((plate) => plate.abandonedTicket === ticket.id)?.at;
  expect(fallback).toBeGreaterThan(s.minute + 3);
  // A plated meal holds its plate until service or abandonment queues its return. Count each plate once.
  const plates = (state: ReturnType<typeof service>) =>
    state.plates.clean +
    state.plates.pile +
    state.plates.dirty.length +
    state.tickets.filter(
      (t) =>
        t.status === 'open' &&
        t.platedAt !== undefined &&
        t.servedAt === undefined &&
        !state.plates.dirty.some((plate) => plate.abandonedTicket === t.id),
    ).length;
  const total = plates(s);
  const till = s.till;
  const who = onShift(s).find((id) => {
    const trial = restoreState(raw(s));
    queueInput(trial, { kind: 'clear-table', who: id, ticket: ticket.id });
    return trial.kitchen?.clearings?.at(-1)?.outcome === 'clearing';
  }) as string;
  expect(who, 'one cook agrees to clear the table').toBeDefined();
  queueInput(s, { kind: 'clear-table', who, ticket: ticket.id });
  expect(personOf(s, who).activity?.affordanceId).toBe('clear-table');
  expect(stationOf(s, who)).toBeNull();
  expect(clearingAvailable(s, ticket.id)).toBe(false);
  // A second request changes nothing while the first is being done.
  const other = onShift(s).find((id) => id !== who) as string;
  const before = JSON.stringify(s.kitchen?.clearings);
  queueInput(s, { kind: 'clear-table', who: other, ticket: ticket.id });
  expect(JSON.stringify(s.kitchen?.clearings)).toBe(before);
  expect(s.till).toBe(till);

  const restored = restoreState(raw(s));
  const interrupted = restoreState(raw(s));
  interrupt(personOf(interrupted, who), interrupted.minute, 'control:clearing-interrupted');
  for (let i = 0; i < 5; i++)
    for (const state of [s, restored, interrupted]) {
      step(state);
      expect(plates(state)).toBe(total);
    }
  expect(s.kitchen?.clearings?.at(-1)?.outcome).toBe('returned');
  expect(s.plates.dirty.some((plate) => plate.abandonedTicket === ticket.id)).toBe(false);
  expect(interrupted.kitchen?.clearings?.at(-1)?.outcome).toBe('interrupted');
  expect(interrupted.plates.dirty.find((plate) => plate.abandonedTicket === ticket.id)?.at).toBe(fallback);
  expect(raw(restored)).toEqual(raw(s));
  expect(verifyCommunity(s.chef).verified).toBe(true);
}, 300000);

it('rejects an unheard topic without choosing an activity or speaking', () => {
  const s = service();
  const before = raw(s);
  queueInput(s, { kind: 'cast-talk', who: 'selim', choice: 'follow-up', topic: 'said:999999' });
  expect(s.said).toEqual(before.said);
  expect(raw(s).hf4).toEqual(before.hf4);
}, 120000);
