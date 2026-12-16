import { describe, expect, it } from 'vitest';
import { begin, decide } from '../src/sim/hf4-person.ts';
import {
  boardDefaults,
  cookOf,
  LEFT_STATION,
  newGame,
  personOf,
  queueInput,
  stationOf,
  step,
} from '../src/sim/kitchen.ts';
import { automaticClockPlayback, clockPlayback } from '../src/ui/clock.ts';
import { actionableStaffing, availableStaffing } from '../src/ui/staffing.ts';
import { serviceStatus } from '../src/ui/status.ts';

function movedCook() {
  const s = newGame(42, 'pass@21');
  s.phase = 'service';
  s.tickets = [
    {
      id: 1,
      table: 1,
      at: s.minute + 60,
      grill: 1,
      cold: 0,
      oven: 0,
      doneGrill: 0,
      doneCold: 0,
      doneOven: 0,
      patience: 30,
      price: 40,
      status: 'waiting',
    },
  ];
  s.board = {
    agreed: true,
    rows: [{ cook: 'selim', station: 'grill', accepted: true, breakAt: 1200, cover: null }],
  };
  const cook = cookOf(s, 'selim');
  const person = personOf(s, 'selim');
  person.activity = null;
  const work = {
    id: 'cold',
    action: 'cold',
    label: 'cold',
    duration: 40,
    effort: 0.5,
    advertises: {},
  };
  begin(person, work, decide(person, [work]));
  cook.cover = { station: 'cold', until: s.minute + 40 };
  cook.night.events.push({ at: s.minute, verb: 'cold', verdict: 'assented', insisted: false });
  s.staffing = [
    {
      id: 0,
      who: 'selim',
      station: 'grill',
      until: s.minute + 40,
      reason: LEFT_STATION,
      state: 'asking',
    },
  ];
  return s;
}

describe('staffing prompts after an accepted station change', () => {
  it('keeps pass@21 unfillable staffing gaps visible without a prompt', () => {
    const s = newGame(42, 'pass@21');
    s.phase = 'service';
    s.staffing = [
      {
        id: 0,
        who: 'selim',
        station: 'grill',
        until: s.minute + 20,
        reason: 'I need help.',
        state: 'asking',
      },
    ];
    for (const cook of s.cooks) if (cook.id !== 'selim') cook.gone = true;
    expect(actionableStaffing(s)).toHaveLength(1);
    expect(availableStaffing(s)).toEqual([]);
    expect(serviceStatus(s).needsResponse).toBe(false);
  }, 120000);

  it('suppresses the follow-up after an actual current-edition accepted chef ask', () => {
    const s = newGame(1, 'pass@21');
    queueInput(s, { kind: 'board', rows: boardDefaults(s) });
    queueInput(s, { kind: 'open' });
    for (const at of [1060, 1080, 1100, 1120, 1140, 1160]) {
      while (s.minute < at) step(s);
      queueInput(s, { kind: 'ask', cook: 'selim', verb: 'cold' });
      step(s);
    }
    expect(s.lastAnswer?.verdict).toBe('assented');
    expect(stationOf(s, 'selim')).toBe('cold');
    // Nothing waits at the grill, so only the old question could ask for a cook there.
    for (const ticket of s.tickets) ticket.doneGrill = ticket.grill;
    // A question about his old place that was still open when he moved.
    s.staffing = [
      {
        id: 0,
        who: 'selim',
        station: 'grill',
        until: s.minute + 20,
        reason: LEFT_STATION,
        state: 'asking',
      },
    ];
    const before = JSON.stringify(s);
    expect(actionableStaffing(s)).toEqual([]);
    expect(serviceStatus(s).needsResponse).toBe(false);
    // This current witness has an open order, so steady speed is 1.5 rather than the empty-room rate.
    expect(automaticClockPlayback(s).rate).toBe(1.5);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('continues service and playback after the cook accepts the other station', () => {
    const s = movedCook();
    const before = JSON.stringify(s);
    expect(serviceStatus(s).needsResponse).toBe(false);
    expect(clockPlayback(s, 2).rate).toBe(14);
    expect(automaticClockPlayback(s, {}, 2).rate).toBe(14);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('keeps an emergency actionable after the accepted change', () => {
    const s = movedCook();
    const decision = s.staffing?.[0];
    if (!decision) throw new Error('Expected staffing decision');
    decision.reason = 'I need to eat and sit down, Chef.';
    expect(serviceStatus(s).needsResponse).toBe(true);
    expect(clockPlayback(s, 2).rate).toBe(0.1);
    expect(automaticClockPlayback(s, {}, 2).rate).toBe(0.1);
  });

  it('keeps a cook who stops the accepted work actionable', () => {
    const s = movedCook();
    personOf(s, 'selim').activity = null;
    expect(serviceStatus(s).needsResponse).toBe(true);
    expect(clockPlayback(s, 2).rate).toBe(0.1);
  });

  it('keeps an autonomous station change actionable', () => {
    const s = movedCook();
    cookOf(s, 'selim').night.events = [];
    expect(serviceStatus(s).needsResponse).toBe(true);
    expect(clockPlayback(s, 2).rate).toBe(0.1);
  });

  it('recognizes an accepted relief assignment without another chef ask', () => {
    const s = movedCook();
    cookOf(s, 'selim').night.events = [];
    s.staffing?.push({
      id: 1,
      who: 'dilek',
      station: 'cold',
      until: s.minute + 40,
      reason: 'I need to eat and sit down, Chef.',
      state: 'covered',
      cover: 'selim',
    });
    expect(actionableStaffing(s)).toEqual([]);
  });

  it('asks about no empty station once the last order is done', () => {
    const s = movedCook();
    personOf(s, 'selim').activity = null;
    expect(actionableStaffing(s)).toHaveLength(1);
    for (const ticket of s.tickets) ticket.status = 'served';
    expect(actionableStaffing(s)).toEqual([]);
    expect(serviceStatus(s).needsResponse).toBe(false);
  });

  it('keeps a departure actionable even while old accepted cover remains', () => {
    const s = movedCook();
    cookOf(s, 'selim').gone = true;
    expect(actionableStaffing(s)).toHaveLength(1);
  });

  it('asks who washes only when the clean plates run low', () => {
    const s = movedCook();
    cookOf(s, 'selim').gone = true;
    for (const decision of s.staffing ?? []) decision.station = 'dish';
    s.plates.clean = 14;
    expect(actionableStaffing(s)).toEqual([]);
    s.plates.clean = 2;
    expect(actionableStaffing(s)).toHaveLength(1);
  });
});
