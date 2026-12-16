/** The drawn kitchen: what it says is true, and nothing in it covers something that must be read. */
import { describe, expect, it } from 'vitest';
import { MURAT_EVENING, nightStart } from '../src/sim/campaign.ts';
import type { CookId, Station } from '../src/sim/cooks.ts';
import { advance } from '../src/sim/host-policy.ts';
import { cookOf, FEW_PLATES, type GameState, newGame, openAt, personOf } from '../src/sim/kitchen.ts';
import { passSvg, plateAt, slipsSvg, stationSvg } from '../src/ui/scene/kitchen.ts';
import { placeCooks, placeNames, slipAt, W } from '../src/ui/scene/layout.ts';
import { figure } from '../src/ui/scene/people.ts';
import { inWords, type SceneView, type Spot, sceneView } from '../src/ui/scene/view.ts';

const STATIONS = ['grill', 'cold', 'oven', 'dish'];

/** Compares one minute of the picture with the kitchen itself, read in another way. */
function check(s: GameState) {
  const view = sceneView(s, null);
  const at = `night ${s.night}, minute ${s.minute % 1440}`;
  for (const cook of view.cooks) {
    const doing = personOf(s, cook.id).activity?.affordanceId;
    if (cookOf(s, cook.id).gone) expect(cook.spot, at).toBe('gone');
    else if (doing && STATIONS.includes(doing)) expect(cook.spot, at).toBe(doing);
    else if (doing !== 'apron') expect(STATIONS, `${at}: ${doing}`).not.toContain(cook.spot);
  }
  const drawn = placeCooks(view).map((p) => p.id);
  expect(new Set(drawn).size, at).toBe(drawn.length);
  expect(drawn.length, at).toBe(view.cooks.filter((c) => c.spot !== 'gone').length);
  const open = s.tickets.filter((t) => t.status === 'open');
  expect(view.slips.map((x) => x.id).sort(), at).toEqual(open.map((t) => t.id).sort());
  for (const food of ['grill', 'cold', 'oven'] as const) {
    const done = { grill: 'doneGrill', cold: 'doneCold', oven: 'doneOven' } as const;
    const left = open.reduce((n, t) => n + t[food] - t[done[food]], 0);
    const slips = view.slips.flatMap((x) => x.dishes).filter((d) => d.food === food);
    expect(
      slips.reduce((n, d) => n + d.of - d.done, 0),
      at,
    ).toBe(left);
    const station = view.stations.find((st) => st.id === food);
    if (!station) continue;
    expect(station.waiting, at).toBe(left);
    // Three portions or more make a cook hurry, and two do not.
    for (const cook of view.cooks) if (cook.spot === food) expect(cook.rushed, at).toBe(left > 2);
    if (station.left) {
      expect(station.cooks, at).toEqual([]);
      expect(left, at).toBeGreaterThan(0);
    }
  }
  expect(view.plates, at).toEqual({ clean: s.plates.clean, pile: s.plates.pile });
  for (const slip of view.slips) {
    expect(slip.left, at).toBeGreaterThanOrEqual(0);
    expect(slip.left, at).toBeLessThanOrEqual(1);
  }
  return view;
}

const view = (spots: Spot[], stations: Station[] = ['grill', 'cold', 'dish'], murat = false): SceneView => ({
  clock: 1200,
  stations: stations.map((id) => ({ id, cooks: [], waiting: 0, off: false, left: false })),
  oven: 1,
  cooks: spots.map((spot, i) => ({
    id: `cook${i}` as CookId,
    name: ['Zeynep', 'Dilek', 'Selim', 'Hülya'][i] as string,
    spot,
    doing: spot,
    busy: false,
    rushed: false,
    tired: 0,
    protest: false,
    asks: false,
    speaks: false,
    apron: false,
    selected: false,
  })),
  slips: [],
  plates: { clean: 4, pile: 0 },
  guests: [],
  served: [],
  jar: null,
  accounts: false,
  murat,
});

describe('the kitchen picture', () => {
  it('shows the kitchen as it is in every minute of four nights', { timeout: 120_000 }, () => {
    const s = newGame(42);
    const seen = new Set<string>();
    while (s.night < 5 && s.phase !== 'end') {
      if (s.phase === 'service') {
        const now = check(s);
        for (const cook of now.cooks) seen.add(cook.spot);
        if (now.stations.some((st) => st.left)) seen.add('smoke');
        if (now.cooks.some((cook) => cook.rushed)) seen.add('hurry');
      }
      advance(s, 'ask');
    }
    for (const thing of ['grill', 'cold', 'dish', 'table', 'smoke', 'hurry'])
      expect([...seen]).toContain(thing);
  });

  it('shows Murat only on his evening, and not when he works here', () => {
    const s = newGame(42);
    const at = (night: number, minute: number, crew = s.crew) =>
      sceneView({ ...s, night, crew, minute: nightStart(night) + minute } as GameState, null);
    const { night, at: hour } = MURAT_EVENING;
    expect(at(night, hour).murat).toBe(true);
    expect(inWords(at(night, hour - 20))).toContain('Murat is eating at the small table.');
    expect(at(night, hour - 60).murat).toBe(false);
    expect(at(night, hour + 30).murat).toBe(false);
    expect(at(night - 1, hour).murat).toBe(false);
    const hired = [...s.crew, { ...s.crew[0], id: 'murat', name: 'Murat' }] as GameState['crew'];
    expect(
      sceneView(
        {
          ...s,
          night,
          crew: hired,
          minute: nightStart(night) + hour,
          cooks: [...s.cooks, { ...s.cooks[0], id: 'murat' }],
          people: [...s.people, { ...s.people[0], id: 'murat' }],
        } as GameState,
        null,
      ).murat,
    ).toBe(false);
  });

  it('keeps every name readable, wherever the cooks are', () => {
    const spots: Spot[] = [
      'grill',
      'cold',
      'dish',
      'room',
      'table',
      'store',
      'toilet',
      'yard',
      'jar',
      'talk',
      'floor',
    ];
    for (const murat of [false, true])
      for (const a of spots)
        for (const b of spots)
          for (const c of spots) {
            const v = view([a, b, c], undefined, murat);
            const names = placeNames(v, placeCooks(v));
            names.forEach((n, i) => {
              expect(n.x - n.w / 2).toBeGreaterThanOrEqual(0);
              expect(n.x + n.w / 2).toBeLessThanOrEqual(W);
              // The signs over the doors end at 82.
              expect(n.y, `${a} ${b} ${c}`).toBeGreaterThanOrEqual(82);
              for (const o of names.slice(i + 1))
                expect(
                  Math.abs(n.x - o.x) >= (n.w + o.w) / 2 || Math.abs(n.y - o.y) >= n.h,
                  `${a}, ${b} and ${c}: two names on each other`,
                ).toBe(true);
            });
          }
  });

  it('hangs up to fourteen orders side by side and leaves nothing out', () => {
    for (let n = 1; n <= 14; n++) {
      const v = {
        ...view([]),
        slips: Array.from({ length: n }, (_, id) => ({
          id,
          table: id + 1,
          dishes: [
            { food: 'grill' as const, done: 2, of: 3 },
            { food: 'cold' as const, done: 1, of: 1 },
          ],
          left: 0.5,
          leaving: false,
          promised: false,
          trays: false,
        })),
      };
      const svg = slipsSvg(v.slips);
      for (let i = 0; i < n; i++) {
        const slip = slipAt(i, n);
        expect(slip.x - slip.w / 2).toBeGreaterThanOrEqual(0);
        expect(slip.x + slip.w / 2).toBeLessThanOrEqual(W);
        const next = slipAt(i + 1, n);
        if (i + 1 < n) expect(next.x - next.w / 2).toBeGreaterThan(slip.x + slip.w / 2);
        const plate = plateAt(v, i);
        // The clean plates begin at 309.
        expect(plate.x + plate.rx).toBeLessThan(309);
        expect(svg).toContain(`data-slip="${i}"`);
      }
      // One grill portion is missing on each slip: as an empty dot, or as a number.
      expect(svg.match(/class="owed"|class="owes"/g)).toHaveLength(n);
    }
  });

  it('ticks a made portion and leaves an owed one empty', () => {
    const slip = {
      id: 1,
      table: 1,
      dishes: [{ food: 'grill' as const, done: 2, of: 3 }],
      left: 0.5,
      leaving: false,
      promised: false,
      trays: false,
    };
    const svg = slipsSvg([slip]);
    expect(svg.match(/class="made"/g)).toHaveLength(2);
    expect(svg.match(/class="made-tick"/g)).toHaveLength(2);
    expect(svg.match(/class="owed"/g)).toHaveLength(1);
  });

  it('draws a call, a cigarette and a break in three different ways', () => {
    const v = view(['yard', 'yard', 'yard']);
    for (const [i, doing] of ['phone', 'smoke', 'break'].entries())
      Object.assign(v.cooks[i] as object, { doing });
    expect(placeCooks(v).map((p) => p.pose)).toEqual(['phone', 'smoke', 'rest']);
    const drawn = (['phone', 'smoke', 'rest'] as const).map((pose) => figure('dilek', pose));
    expect(new Set(drawn).size).toBe(3);
    expect(drawn[0]).toContain('class="ringing"');
    expect(drawn[1]).toContain('class="wisp big"');
    for (const i of [0, 2]) expect(drawn[i]).not.toContain('wisp');
  });

  it('points from the sink to the plates only when few are clean and some can be washed', () => {
    const at = (clean: number, pile: number) => ({ ...view([]), plates: { clean, pile } });
    expect(passSvg(at(FEW_PLATES, 6))).toMatch(/class="to-wash"[\s\S]*wash plates/);
    expect(inWords(at(FEW_PLATES, 6))).toContain('6 dirty plates wait at the dishes.');
    for (const v of [at(FEW_PLATES + 1, 6), at(FEW_PLATES, 0)]) {
      expect(passSvg(v)).not.toContain('to-wash');
      expect(passSvg(v)).not.toContain('wash plates');
    }
  });

  it('says how many portions there is no room to draw', () => {
    const v = view([]);
    const grill = v.stations[0];
    if (!grill) throw new Error('no grill');
    grill.waiting = 23;
    const svg = stationSvg(v, 'grill');
    const drawn = svg.match(/class="raw"/g)?.length ?? 0;
    expect(svg).toContain(`>+${23 - drawn}<`);
  });

  it('tells a screen reader who is tired and who hurries', () => {
    const v = view(['grill', 'room']);
    Object.assign(v.cooks[0] as object, { tired: 0.8, rushed: true });
    expect(inWords(v)).toContain('Zeynep is at the grill, looks tired and is hurrying.');
    expect(inWords(v)).toContain('Dilek is in the dining room.');
    // The picture and the words change at the same tiredness.
    Object.assign(v.cooks[0] as object, { tired: 0.5, rushed: false });
    expect(inWords(v)).toContain('Zeynep is at the grill.');
    Object.assign(v.cooks[0] as object, { tired: 0.6 });
    expect(inWords(v)).toContain('Zeynep is at the grill and looks tired.');
  });

  it('starts with an empty pass before the first order', () => {
    const s = newGame(42);
    while (s.phase !== 'service') advance(s, 'ask');
    expect(s.minute).toBeLessThanOrEqual(openAt(s.night));
    expect(check(s).slips).toEqual([]);
  });
});
