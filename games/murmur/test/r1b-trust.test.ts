import { beforeAll, expect, it } from 'vitest';
import { PLAYTEST_EDITION } from '../src/sim/edition.ts';
import type { CardView } from '../src/sim/game.ts';
import { cardView, insistCarries, newGame, queueInput, runToCard, trustOf } from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import { momentRecords } from '../src/ui/journal.ts';
import { otherChoiceWords, replyWords } from '../src/ui/reply.ts';

let state: GameState;
const scenes = new Map<string, { view: CardView; trust: number; holds: boolean }>();

function scene(id: string) {
  const result = scenes.get(id);
  if (!result) throw Error(`Did not reach ${id}`);
  return result;
}

beforeAll(() => {
  // Press through the Monday morning, then give advice she chooses to use on Monday and Tuesday.
  state = newGame(3, PLAYTEST_EDITION);
  const held = new Map([
    ['alarm-1', 'up'],
    ['note-1', 'reply'],
    ['ece-1', 'talk'],
    ['lunch-1', 'outside'],
    ['lunch-3', 'defend'],
    ['dinner-3', 'reveal-aylin'],
  ]);
  for (let n = 0; n < 40; n++) {
    if (state.phase === 'evening') queueInput(state, { kind: 'next' });
    runToCard(state);
    const view = cardView(state);
    if (!view) continue;
    scenes.set(view.id, { view, trust: trustOf(state, 'you'), holds: insistCarries(state) });
    const option = held.get(view.id) ?? view.pullTo;
    queueInput(state, { kind: 'say', option, insist: held.has(view.id) });
    if (view.id === 'dinner-3') return;
  }
  throw Error('Did not reach Wednesday dinner');
}, 120_000);

it('explains when weak trust locks a choice against holding', () => {
  const lunch = scene('lunch-1');
  const bus = scene('bus-1');
  expect(lunch.holds).toBe(true);
  expect(bus.holds).toBe(false);
  expect(bus.view.options.find((option) => option.id === 'call')).toMatchObject({
    lean: 'later',
    pushed: 'later',
    mood: expect.stringMatching(/trust|push/i),
  });
});

it('signals lost trust before holding stops working and regained trust when it works again', () => {
  const ece = scene('ece-1');
  const lunch = scene('lunch-1');
  const slump = scene('slump-1');
  const recovery = scene('slump-2');
  expect(lunch.trust).toBeLessThan(ece.trust);
  expect(lunch.holds).toBe(true);
  expect(slump.holds).toBe(false);
  expect(recovery.holds).toBe(true);
  expect(lunch.view).toMatchObject({ trustLine: expect.stringMatching(/push|less/i) });
  expect(recovery.view).toMatchObject({ trustLine: expect.stringMatching(/more|listen/i) });
});

it('does not describe laughing at Ece or brushing off Aylin as similar to what was suggested', () => {
  const records = momentRecords(state);
  const lunch = records.find((record) => record.moment === 'lunch-3');
  const dinner = records.find((record) => record.moment === 'dinner-3');
  if (!lunch || !dinner) throw Error('Missing Wednesday journal records');
  expect(lunch.answer).toMatchObject({
    said: 'defend',
    chosen: 'laugh',
    verdict: 'modified',
  });
  expect(dinner.answer).toMatchObject({ said: 'reveal-aylin', chosen: 'yes', verdict: 'modified' });
  expect(otherChoiceWords(lunch)).toContain('turned that down and chose “Laugh along.”');
  expect(otherChoiceWords(dinner)).toContain('turned that down and chose “Yes, Mum.”');
}, 60_000);

it('varies complied holds by scene and repeated pressure within one day', () => {
  const monday = newGame(3, PLAYTEST_EDITION);
  const held = new Map([
    ['late-1', 'truth'],
    ['lunch-1', 'defend'],
    ['slump-1', 'walk'],
    ['bus-1', 'call'],
  ]);
  const lines = new Map<string, string | undefined>();
  while (monday.phase === 'day') {
    runToCard(monday);
    if (!monday.card) break;
    const moment = monday.card.moment;
    const option = held.get(moment);
    queueInput(monday, option ? { kind: 'say', option, insist: true } : { kind: 'quiet' });
    if (monday.answer?.verdict === 'complied') lines.set(moment, replyWords(monday, monday.answer));
  }
  expect([...lines.keys()]).toEqual(['lunch-1', 'slump-1', 'bus-1']);
  expect(new Set(lines.values()).size).toBe(lines.size);
  expect(lines.get('lunch-1')).toContain('Ece');
  expect(lines.get('bus-1')).toContain('Mum');
  expect(lines.get('bus-1')).toMatch(/fourth|four times/);
}, 30_000);
