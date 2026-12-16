// Four players, over many seeds: what each one earns, and whether Saturday's bill is paid.
// Run: node scripts/players.ts seeds=20 [p=handsoff,reasonable,good,firm] [from=1000] [weeks=1]
import { pathToFileURL } from 'node:url';
import type { CookId } from '../src/sim/cooks.ts';
import { advance } from '../src/sim/host-policy.ts';
import {
  boardDefaults,
  cookOf,
  type GameState,
  hints,
  inKitchen,
  memberOf,
  newGame,
  onShift,
  owed,
  queueInput,
  staffingOptions,
  stationOf,
  stationsTonight,
  step,
} from '../src/sim/kitchen.ts';

/**
 * handsoff: opens the doors with the plan as it stands and touches nothing.
 * reasonable: moves the grill's meal out of the rush, looks every five minutes, and sends idle cooks to work that waits.
 * good: also plans who covers, looks every two minutes, and moves a cook to where most work waits.
 * firm: plays like the reasonable one, but insists every time and lets nobody go.
 */
export type Player = 'handsoff' | 'reasonable' | 'good' | 'firm';
export const PLAYERS: readonly Player[] = ['handsoff', 'reasonable', 'good', 'firm'];

const BREAK: Record<string, number> = { grill: 21 * 60, cold: 18 * 60 + 10, dish: 19 * 60 + 45 };
const WORK = { grill: 5, cold: 3.5, oven: 6, dish: 1.4 } as const;

export function planNight(s: GameState, player: Player) {
  const rows = boardDefaults(s);
  if (player !== 'handsoff')
    for (const row of rows) {
      if (player === 'good') row.breakAt = BREAK[row.station] ?? row.breakAt;
      else if (row.station === 'grill') row.breakAt = 21 * 60;
      if (player === 'good')
        row.cover = rows.find((r) => r.cook !== row.cook && r.station === 'dish')?.cook ?? row.cover;
    }
  queueInput(s, { kind: 'board', rows });
  queueInput(s, { kind: 'open' });
}

const need = (s: GameState) => {
  const o = owed(s);
  return {
    grill: o.grill * WORK.grill,
    cold: o.cold * WORK.cold,
    oven: o.oven * WORK.oven,
    // Dirty plates matter only when the clean ones run out.
    dish: s.plates.clean < 5 ? s.plates.pile * WORK.dish + 4 : 0,
  };
};

export function serve(s: GameState, player: Player) {
  if (player === 'handsoff') return;
  const firm = player === 'firm';
  const waiting = need(s);
  for (const d of s.staffing ?? []) {
    if (d.state !== 'asking') continue;
    const cover = staffingOptions(s, d).find((id) => {
      const own = stationOf(s, id);
      return !own || waiting[own] < waiting[d.station];
    });
    queueInput(s, { kind: 'staff', id: d.id, cover: cover ?? null });
  }
  if (s.request?.state === 'asking') queueInput(s, { kind: 'answer', choice: firm ? 'no' : 'yes' });
  const table = (s as { tableAsk?: { state: string; leavesAt: number } }).tableAsk;
  if (table?.state === 'asking')
    queueInput(s, {
      kind: 'table',
      choice: !firm && table.leavesAt - s.minute < 14 ? 'go' : 'stay',
    } as never);
  if (s.minute % (player === 'good' ? 2 : 5) !== 0) return;
  const ask = (cook: CookId, verb: keyof typeof WORK) => {
    const h = hints(s, cook, firm, verb)[0];
    if (!firm && h?.verdict !== 'assented') return false;
    queueInput(s, { kind: 'ask', cook, verb, ...(firm ? { insist: true } : {}) });
    return true;
  };
  const at = new Map(onShift(s).map((id) => [id, stationOf(s, id)]));
  const free = onShift(s).filter((id) => inKitchen(s, id) && !cookOf(s, id).pending);
  for (const id of free) {
    const own = at.get(id) ?? null;
    const home = memberOf(s, id).home;
    const empty = (st: string) => ![...at.values()].includes(st as never);
    if (player === 'good') {
      const away = own !== null && own !== home;
      const best = stationsTonight(s)
        .filter((st) => st !== own && st !== home)
        .sort((a, b) => waiting[b] + (empty(b) ? 6 : 0) - waiting[a] - (empty(a) ? 6 : 0))[0];
      // Home first. With little to do there, help where a queue stands, and come back when work returns.
      if (!own || (away && waiting[home] >= 7 && empty(home))) {
        if (ask(id, home)) at.set(id, home);
      } else if (
        !away &&
        best &&
        waiting[own] <= 4 &&
        waiting[best] >= (empty(best) ? 4 : 10) &&
        ask(id, best)
      )
        at.set(id, best);
    } else if (!own) {
      const gap = stationsTonight(s).find((st) => waiting[st] > 0 && empty(st));
      const to = waiting[home] > 0 || !gap ? home : gap;
      if ((s.tickets.some((t) => t.status === 'open') || firm) && ask(id, to)) at.set(id, to);
    } else {
      // A queue anyone can see: three portions waiting, and this cook has nothing to do.
      const queue = stationsTonight(s).find((st) => st !== own && waiting[st] >= 15);
      if (queue && waiting[own] === 0 && s.minute % 10 === 0 && ask(id, queue)) at.set(id, queue);
    }
  }
}

export function week(seed: number, player: Player, weeks = 1) {
  const s = newGame(seed);
  const nights: { night: number; served: number; tables: number; takings: number }[] = [];
  const bills = () => s.reports.filter((r) => r.bill);
  const left: number[] = [];
  while (bills().length < weeks && !s.lost && s.phase !== 'end') {
    const before = s.reports.length;
    if (s.phase === 'board') planNight(s, player);
    else if (s.phase === 'service') {
      serve(s, player);
      step(s);
    } else advance(s, 'none');
    const r = s.reports[before];
    if (r?.bill) left.push(r.bill.paid ? s.till : -r.bill.short);
    if (r) nights.push({ night: r.night, served: r.served, tables: r.served + r.walked, takings: r.takings });
  }
  return {
    seed,
    player,
    paid: left.length >= weeks && left.every((x) => x >= 0),
    // After each Saturday: what is left once the bill is paid, or (below zero) what was missing.
    left: left[0] ?? Number.NaN,
    ...(weeks > 1 ? { weeks: left } : {}),
    nights: nights.map((n) => `${n.served}/${n.tables}:${n.takings}`).join(' '),
    asks: s.inputs.filter((i) => i.kind === 'ask').length,
    answers: s.inputs.filter((i) => ['staff', 'answer', 'table'].includes(i.kind)).length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = (key: string) =>
    process.argv
      .slice(2)
      .find((a) => a.startsWith(`${key}=`))
      ?.slice(key.length + 1);
  const players = (option('p')?.split(',') ?? PLAYERS) as Player[];
  const from = Number(option('from') ?? 1000);
  for (let i = 0; i < Number(option('seeds') ?? 20); i++)
    for (const player of players)
      console.log(JSON.stringify(week(from + i, player, Number(option('weeks') ?? 1))));
}
