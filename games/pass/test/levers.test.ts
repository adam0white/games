/** Each thing the player can do in a night changes something that they can see in the same night. */
import { beforeAll, expect, it } from 'vitest';
import { nightStart, weekOf } from '../src/sim/campaign.ts';
import { advance } from '../src/sim/host-policy.ts';
import {
  boardDefaults,
  cloneState,
  cookOf,
  type GameState,
  hints,
  newGame,
  onShift,
  pacesTonight,
  personOf,
  pushedPace,
  QUICK_PAY,
  QUICK_WAIT,
  queueInput,
  restoreState,
  staffingOptions,
  stationOf,
  step,
} from '../src/sim/kitchen.ts';
import { EXPLAIN_MINUTES, TABLE_WAITS } from '../src/sim/kitchen-edition.ts';
import { billReached } from '../src/ui/status.ts';

const copy = (s: GameState) => restoreState(JSON.parse(JSON.stringify(cloneState(s)))) as GameState;
const at = (s: GameState, clock: number) => nightStart(s.night) + clock;
const open = (s: GameState, change: (rows: ReturnType<typeof boardDefaults>) => void = () => {}) => {
  const rows = boardDefaults(s);
  change(rows);
  queueInput(s, { kind: 'board', rows });
  queueInput(s, { kind: 'open' });
};
/** Plays to a minute, or until something happens. Questions stay unanswered. */
function play(s: GameState, until: number, stop: (s: GameState) => boolean = () => false) {
  while (s.phase === 'service' && s.minute < until && !stop(s)) step(s);
  return s;
}

it('the plan: the first table eats when nobody has a meal at that time', { timeout: 60_000 }, () => {
  const early = newGame(42);
  open(early, (rows) => {
    for (const row of rows) row.breakAt = 21 * 60;
  });
  const plain = newGame(42);
  open(plain);
  const first = (s: GameState) => {
    play(s, at(s, 18 * 60 + 40));
    return s.tickets.find((t) => t.at === at(s, 18 * 60 + 12));
  };
  expect(first(early)?.status).toBe('served');
  expect(first(plain)?.status).toBe('walked');
  expect(early.till).toBeGreaterThan(plain.till);
});

it('taking over: the food at the empty station gets made', { timeout: 60_000 }, () => {
  const s = newGame(42);
  open(s);
  play(s, at(s, 22 * 60), (now) =>
    (now.staffing ?? []).some((d) => d.state === 'asking' && staffingOptions(now, d).length > 0),
  );
  const question = s.staffing?.find((d) => d.state === 'asking');
  expect(question).toBeDefined();
  if (!question) return;
  const left = copy(s);
  queueInput(left, { kind: 'staff', id: question.id, cover: null });
  // The answer counts at once: the question is gone before another minute passes.
  expect(left.staffing?.find((d) => d.id === question.id)?.state).toBe('left');
  const cover = staffingOptions(s, question)[0] as string;
  queueInput(s, { kind: 'staff', id: question.id, cover });
  play(s, s.minute + 3);
  play(left, left.minute + 3);
  expect(stationOf(s, cover)).toBe(question.station);
  expect(onShift(left).map((id) => stationOf(left, id))).not.toContain(question.station);
  play(s, question.until - 1);
  play(left, question.until - 1);
  const done = { grill: 'doneGrill', cold: 'doneCold', oven: 'doneOven' } as const;
  const made = (now: GameState) =>
    now.tickets.reduce((n, t) => n + t[done[question.station as keyof typeof done]], 0);
  expect(made(s)).toBeGreaterThan(made(left));
});

it('asking firmly: yes more often, and slower work for the rest of the night', { timeout: 60_000 }, () => {
  const s = newGame(42);
  open(s);
  play(s, at(s, 17 * 60 + 40));
  expect(pushedPace(s, 'selim')).toBe(1);
  queueInput(s, { kind: 'ask', cook: 'selim', verb: 'grill', insist: true });
  play(s, s.minute + 3);
  expect(pushedPace(s, 'selim')).toBeLessThan(0.9);
  expect(pushedPace(s, 'dilek')).toBe(1);
});

/** A kitchen without help, stopped at the first question about a table. */
function tableQuestion(): GameState {
  for (const seed of [1000, 1001, 1002, 7]) {
    const s = newGame(seed);
    open(s);
    for (let i = 0; i < 1500 && s.night < 4 && s.phase !== 'end'; i++) {
      if (s.tableAsk?.state === 'asking') return s;
      if (s.phase === 'service') step(s);
      else advance(s, 'none');
    }
  }
  throw new Error('No table asked in fifteen nights');
}

it('a late table: the player decides, and each answer has its own cost', { timeout: 120_000 }, () => {
  const stay = tableQuestion();
  const ask = { ...(stay.tableAsk as NonNullable<GameState['tableAsk']>) };
  const go = copy(stay);
  const station = stationOf(stay, ask.who);
  expect(station).not.toBeNull();
  // Before the answer nobody has left their work.
  expect(personOf(stay, ask.who).activity?.affordanceId).toBe(station);

  queueInput(go, { kind: 'table', choice: 'go' });
  queueInput(stay, { kind: 'table', choice: 'stay' });
  expect(personOf(go, ask.who).activity?.affordanceId).toBe('explain-wait');
  expect(stationOf(stay, ask.who)).toBe(station);
  const before = go.tickets.find((t) => t.id === ask.ticket)?.patience as number;
  play(go, go.minute + EXPLAIN_MINUTES + 2);
  const told = go.tickets.find((t) => t.id === ask.ticket);
  expect(told?.status).toBe('open');
  expect(told?.patience).toBe(before + TABLE_WAITS);
  // Back at the same work, and nobody had to ask.
  expect(stationOf(go, ask.who)).toBe(station);

  // Without a word the table leaves at the time on the card, unless the food arrives first.
  const ticket = stay.tickets.find((t) => t.id === ask.ticket);
  play(stay, ask.leavesAt - 1);
  expect(ticket?.status).not.toBe('walked');
  if (ticket?.status === 'open' && ticket.platedAt === undefined) {
    play(stay, ask.leavesAt + 1);
    expect(['walked', 'served']).toContain(ticket.status);
  }
});

it('a table asks at most twice a night, and again on the next night', { timeout: 120_000 }, () => {
  const s = newGame(1000);
  const asked = new Map<number, Set<number>>();
  while (s.night < 5 && s.phase !== 'end') {
    if (s.phase === 'service') {
      if (s.tableAsk) asked.set(s.night, (asked.get(s.night) ?? new Set()).add(s.tableAsk.at));
      step(s);
    } else advance(s, 'none');
  }
  const counts = [...asked.values()].map((x) => x.size);
  expect(Math.max(...counts)).toBeLessThanOrEqual(2);
  expect(counts.length).toBeGreaterThan(1);
});

let friday: GameState;
beforeAll(() => {
  friday = newGame(42);
  while (!(friday.request?.kind === 'mother' && friday.request.state === 'asking')) {
    if (friday.night > 5 || friday.phase === 'end') throw new Error('Dilek did not ask');
    if (friday.phase === 'service' && friday.night === 5) step(friday);
    else advance(friday, 'ask');
  }
}, 240_000);

it('Dilek’s mother: both answers cost something, and letting her go earns something', {
  timeout: 240_000,
}, () => {
  const stay = copy(friday);
  const go = copy(friday);
  queueInput(stay, { kind: 'answer', choice: 'no' });
  queueInput(go, { kind: 'answer', choice: 'yes' });
  for (const s of [stay, go]) play(s, s.minute + 4);
  expect(cookOf(go, 'dilek').gone).toBe(true);
  expect(cookOf(stay, 'dilek').gone).toBe(false);
  expect(pacesTonight(stay, 'dilek')[0]?.times).toBeLessThan(1);
  play(stay, at(stay, 21 * 60 - 2));
  expect(cookOf(stay, 'dilek').gone).toBe(false);
  play(stay, at(stay, 21 * 60));
  // In that last minute the job list still opens: an offer of no minutes is an error in the framework.
  expect(() => hints(stay, 'dilek', true)).not.toThrow();
  play(stay, at(stay, 21 * 60 + 8));
  expect(cookOf(stay, 'dilek').gone).toBe(true);

  for (const s of [stay, go]) while (s.night === 5) advance(s, 'ask');
  const ready = (s: GameState) => s.tickets.reduce((n, t) => n + t.doneCold, 0);
  expect(go.night).toBe(6);
  for (const s of [stay, go]) while (s.phase !== 'service') advance(s, 'ask');
  expect(ready(go)).toBeGreaterThan(4);
  expect(ready(stay)).toBeLessThan(ready(go) / 2);
  expect(pacesTonight(go, 'dilek')[0]?.times).toBeGreaterThan(1);
  expect(pacesTonight(stay, 'dilek')[0]?.times).toBeLessThan(1);
  // Her mother is mentioned on the next day, in both kitchens.
  for (const s of [stay, go])
    expect(
      s.said.some((x) => x.who === 'dilek' && x.at >= nightStart(6) && /mother|mum/iu.test(x.text)),
    ).toBe(true);

  // Saturday: the minute in which the till passes the bill is said then, once.
  const bill = weekOf(1).bill;
  go.till = bill - 10;
  expect(billReached(go)).toBe('');
  while (go.phase === 'service' && go.till < bill) step(go);
  expect(go.phase).toBe('service');
  expect(billReached(go)).toContain(`The till now holds the ₺${bill} for the bank.`);
  for (let i = 0; i < 20 && go.phase === 'service'; i++) step(go);
  expect(go.said.filter((x) => x.text.startsWith('The till now holds the'))).toHaveLength(1);
});

it('a quick meal pays more, and a slow one does not', { timeout: 60_000 }, () => {
  const s = newGame(1000);
  open(s);
  while (s.phase === 'service') step(s);
  const served = s.tickets.filter((t) => t.status === 'served');
  const quick = served.filter((t) => (t.servedAt ?? 0) - t.at <= QUICK_WAIT);
  expect(quick.length).toBeGreaterThan(0);
  expect(quick.length).toBeLessThan(served.length);
  expect(s.till).toBe(served.reduce((sum, t) => sum + t.price, 0) + quick.length * QUICK_PAY);
  expect(s.reports[0]).toMatchObject({ takings: s.till, quick: quick.length });
});

it('one cook alone can make a whole meal, one station after the other, when asked', {
  timeout: 60_000,
}, () => {
  const s = newGame(42);
  open(s);
  queueInput(s, { kind: 'ask', cook: 'dilek', verb: 'home', insist: true });
  step(s);
  expect(onShift(s)).toEqual(['selim']);
  const both = () =>
    s.tickets.find((t) => t.status === 'open' && t.grill > t.doneGrill && t.cold > t.doneCold);
  while (!both()) step(s);
  const table = both()?.id;
  for (let i = 0; i < 40 && s.tickets.find((t) => t.id === table)?.status === 'open'; i++) {
    const ticket = s.tickets.find((t) => t.id === table);
    const want = ticket && ticket.cold > ticket.doneCold ? 'cold' : 'grill';
    if (i % 4 === 0 && stationOf(s, 'selim') !== want)
      queueInput(s, { kind: 'ask', cook: 'selim', verb: want });
    step(s);
  }
  expect(s.tickets.find((t) => t.id === table)?.status).toBe('served');
  expect(s.till).toBeGreaterThan(0);
});
