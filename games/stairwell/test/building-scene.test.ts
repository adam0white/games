// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { RESIDENTS, RIDS, type Rid } from '../src/sim/building-cast.ts';
import { ECE } from '../src/sim/building-copy.ts';
import type { Place, Where } from '../src/sim/building-types.ts';
import { openBuilding } from '../src/sim/hf-game.ts';
import type { GameState } from '../src/sim/hf-view.ts';
import {
  along,
  type Box,
  bodyBox,
  floorY,
  inFlat,
  type Placed,
  placePeople,
  standing,
} from '../src/ui/scene/layout.ts';
import { lightAt } from '../src/ui/scene/light.ts';
import { drawBuilding, labelBoxes, plateLines, targetsSvg } from '../src/ui/scene/scene.ts';
import { beforeDawn, sceneView } from '../src/ui/scene/view.ts';

const PLACES: Place[] = [
  'room',
  'step',
  'shop',
  'bakery',
  'roof',
  ...RIDS.map((id): Place => `door:${id}`),
  ...[0, 1, 2, 3, 4].map((f): Place => `landing:${f}`),
];

const arranged = (wheres: Partial<Record<Rid, Where>>, at: Place = 'room'): GameState => {
  const s = openBuilding(7);
  for (const r of s.residents) r.where = wheres[r.id] ?? 'home';
  s.k.at = at;
  return s;
};

const one = openBuilding(7);
/** The same building again and again, for the many cases where only the places matter. */
const arrangedOnce = (wheres: Partial<Record<Rid, Where>>): GameState => {
  for (const r of one.residents) r.where = wheres[r.id] ?? 'home';
  return one;
};

test('the picture cannot show what the player has not learned', () => {
  const s = arranged({ sevim: 'step', tarik: 'work' });
  const before = JSON.stringify(sceneView(s, null));
  // These must be real fields, or changing them would prove nothing.
  for (const key of ['boilerBroken', 'catHome', 'catDays', 'gateUntil', 'money', 'derya', 'ring'])
    expect(key in s || key in s.k, key).toBe(true);
  // Everything the game knows and the map has never shown.
  Object.assign(s.secrets, {
    'hacer:paper_rooms': 1,
    'sevim:exercise_books': 1,
    'burak:paper_mechanisms': 1,
    'derya:visitor': 1,
    'tarik:bird_recordings': 1,
  });
  Object.assign(s, { boilerBroken: true, catHome: true, catDays: 2, gateUntil: 99999, money: 5 });
  s.derya = { told: true, brotherSeen: true };
  s.ring = { asked: true, answer: 'yes', spoiled: true };
  for (const r of s.residents) {
    r.doing = 'meal';
    r.until += 33;
    r.stairsUntil = 99999;
    r.stairsFloors = [0, 4];
    r.told.push({ prop: 'fund:short', value: true, at: 1, lie: true });
    r.word = 'no';
  }
  expect(JSON.stringify(sceneView(s, null))).toBe(before);
  (s.residents[0] as GameState['residents'][0]).where = 'step';
  expect(JSON.stringify(sceneView(s, null))).not.toBe(before);
});

const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('nobody stands on a name, however full the building is', () => {
  const everyWhere: Where[] = ['home', 'asleep', 'step', 'roof', 'shop'];
  const states: GameState[] = [];
  for (const at of PLACES) {
    for (const where of everyWhere)
      states.push(arranged(Object.fromEntries(RIDS.map((id) => [id, where])), at));
    for (const host of RIDS)
      states.push(
        arranged(Object.fromEntries(RIDS.map((id) => [id, id === host ? 'home' : `visit:${host}`])), at),
      );
  }
  for (const s of states) {
    const view = sceneView(s, null);
    for (const p of placePeople(view))
      for (const label of labelBoxes(view))
        expect(overlap(bodyBox(p), label), `${p.id} at ${p.x},${p.y} on ${JSON.stringify(label)}`).toBe(
          false,
        );
    for (const id of RIDS) {
      const lines = plateLines(view, id).join(' ');
      for (const guest of view.flats[id].guests) expect(lines).toContain(RESIDENTS[guest].name);
    }
  }
});

test('names never run into each other or out of the picture', () => {
  const everyWhere: Where[] = ['home', 'asleep', 'step', 'roof', 'shop', 'visit:sevim'];
  for (let n = 0; n < everyWhere.length ** RIDS.length; n++) {
    const wheres = RIDS.map(
      (id, i) => [id, everyWhere[Math.floor(n / everyWhere.length ** i) % everyWhere.length]] as const,
    );
    if (wheres.some(([id, where]) => where === `visit:${id}`)) continue;
    const view = sceneView(arrangedOnce(Object.fromEntries(wheres)), null);
    const labels = labelBoxes(view);
    for (const [i, a] of labels.entries()) {
      const inside = a.x >= 0 && a.y >= 0 && a.x + a.w <= 360 && a.y + a.h <= 288;
      if (!inside || labels.some((b, j) => i < j && overlap(a, b)))
        expect.fail(`${JSON.stringify(a)} with ${JSON.stringify(wheres)}`);
    }
  }
});

test('people in one place do not hide each other', () => {
  for (const host of RIDS) {
    const s = arranged(
      Object.fromEntries(RIDS.map((id) => [id, id === host ? 'home' : `visit:${host}`])),
      `door:${host}`,
    );
    const xs = placePeople(sceneView(s, null))
      .map((p: Placed) => p.x)
      .sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect((xs[i] as number) - (xs[i - 1] as number)).toBeGreaterThan(7);
  }
});

test('every place has one target, at least as large as on the line map, and targets do not overlap', () => {
  const holder = document.createElement('div');
  holder.innerHTML = `<svg>${targetsSvg(sceneView(arranged({}), null))}</svg>`;
  const before: Record<string, [number, number]> = {
    roof: [62, 44],
    room: [90, 46],
    step: [70, 46],
    shop: [56, 46],
    bakery: [56, 46],
    'door:sevim': [86, 44],
    'door:burak': [108, 44],
  };
  const boxes: Box[] = [];
  const places = [...holder.querySelectorAll('[data-go]')].map((hit) => {
    const place = hit.getAttribute('data-go') as string;
    const rect = hit.matches('rect') ? hit : (hit.querySelector('.hit') as Element);
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((a) => Number(rect.getAttribute(a))) as [
      number,
      number,
      number,
      number,
    ];
    const [width, height] = before[place] ?? (place.startsWith('landing') ? [64, 44] : [134, 44]);
    expect(w, place).toBeGreaterThanOrEqual(width);
    expect(h, place).toBeGreaterThanOrEqual(height);
    boxes.push({ x, y, w, h });
    return place;
  });
  // The keyboard goes through the places in the same order as before.
  expect(places).toEqual([
    'roof',
    'landing:4',
    'landing:3',
    'landing:2',
    'landing:1',
    'landing:0',
    'room',
    'step',
    'shop',
    'bakery',
    ...RIDS.map((id) => `door:${id}`),
  ]);
  for (const [i, a] of boxes.entries())
    for (const [j, b] of boxes.entries())
      if (i < j) expect(overlap(a, b), `${places[i]} ${places[j]}`).toBe(false);
});

test('a trip runs from one place to the other without a jump', () => {
  for (const from of PLACES)
    for (const to of PLACES) {
      if (from === to) continue;
      const near = (a: { x: number; y: number }, b: { x: number; y: number }) =>
        Math.hypot(a.x - b.x, a.y - b.y);
      expect(near(along(from, to, 0), standing(from))).toBeLessThan(0.01);
      expect(near(along(from, to, 1), standing(to))).toBeLessThan(0.01);
      for (let i = 0; i < 100; i++)
        expect(near(along(from, to, i / 100), along(from, to, (i + 1) / 100))).toBeLessThan(40);
    }
  expect(inFlat('tarik', 0).y).toBe(floorY(4));
});

test('the kept drawing follows each new state and leaves nothing of the old one', () => {
  const container = document.createElement('div');
  document.body.append(container);
  const wheres: Where[] = ['home', 'asleep', 'step', 'visit:hacer', 'work', 'roof', 'shop', 'paused'];
  for (let i = 0; i < 24; i++) {
    const s = arranged(
      Object.fromEntries(
        RIDS.map((id, n) => [id, wheres[(i * (n + 1) + n) % wheres.length]]).map(([id, where]) => [
          id,
          where === `visit:${id}` ? 'home' : where,
        ]),
      ),
      PLACES[i % PLACES.length],
    );
    const view = sceneView(s, null);
    drawBuilding(container, view);
    const placed = new Map(placePeople(view).map((p) => [p.id as string, p]));
    for (const node of container.querySelectorAll<SVGGElement>('[data-who]')) {
      const p = placed.get(node.dataset.who as string);
      expect(!!node.innerHTML).toBe(!!p);
      if (!p) continue;
      expect(node.style.transform.replaceAll(' ', '')).toBe(
        `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`,
      );
      expect(node.classList.contains(p.pose)).toBe(true);
    }
    for (const id of RIDS)
      for (const state of ['in', 'asleep', 'out'])
        expect(container.querySelector(`.flat.${id}`)?.classList.contains(state)).toBe(
          view.flats[id].who === state,
        );
  }
  expect(container.children).toHaveLength(2);
  container.remove();
});

test('lamps burn in the early morning and the evening, not at noon', () => {
  expect([420, 750, 1000, 1110, 1230].map((clock) => lightAt(clock).lamps)).toEqual([
    true,
    false,
    false,
    true,
    true,
  ]);
  expect(lightAt(420).skyTop).not.toBe(lightAt(750).skyTop);
});

test('the title picture is the art alone: no names, no marks, nothing to press', () => {
  const s = arranged({ sevim: 'visit:hacer', burak: 'work', derya: 'asleep' }, 'door:tarik');
  for (const view of [sceneView(s, null), beforeDawn()]) {
    const holder = document.createElement('div');
    drawBuilding(holder, view, true);
    drawBuilding(holder, view, true);
    expect(holder.children).toHaveLength(1);
    expect(holder.querySelectorAll('text, .dot, [data-go], [tabindex], [role], button')).toHaveLength(0);
    const shown = [...holder.querySelectorAll<SVGGElement>('[data-who]')].filter((node) => node.innerHTML);
    expect(shown.map((node) => node.dataset.who).sort()).toEqual(
      placePeople(view)
        .map((p) => p.id)
        .sort(),
    );
  }
});

test('before the first morning your room and two windows are lit', () => {
  const holder = document.createElement('div');
  drawBuilding(holder, beforeDawn(), true);
  const art = holder.querySelector('.cutaway') as Element;
  expect(art.classList.contains('lamps')).toBe(true);
  expect(art.classList.contains('my-lamp')).toBe(true);
  expect([...holder.querySelectorAll('.flat.in')]).toHaveLength(2);
  // Nothing here says more than the game does at seven: Derya is the only one not at home.
  const monday = sceneView(openBuilding(7), null);
  for (const id of RIDS) expect(beforeDawn().flats[id].who === 'out').toBe(monday.flats[id].who === 'out');
  // The game's own light, from seven, is as it was.
  expect(lightAt(330).day).toBeLessThan(0.1);
  expect(lightAt(420).day).toBeCloseTo(0.555, 3);
});

test('Ece is drawn and named on the step only while she has her tea there on Tuesday', () => {
  const s = arranged({ sevim: 'step' });
  const shown = (minute: number) => {
    s.minute = minute;
    const view = sceneView(s, null);
    const box = document.createElement('div');
    drawBuilding(box, view);
    return [
      placePeople(view).some((p) => p.id === 'ece'),
      !!box.querySelector('[data-who=ece]')?.innerHTML,
      targetsSvg(view).includes('Sevim, Ece'),
    ];
  };
  expect(shown(ECE.from - 1)).toEqual([false, false, false]);
  expect(shown(ECE.from)).toEqual([true, true, true]);
  expect(shown(ECE.until - 1)).toEqual([true, true, true]);
  expect(shown(ECE.until)).toEqual([false, false, false]);
  // She stands clear of the caretaker and of the sign.
  s.minute = ECE.from;
  s.k.at = 'step';
  const view = sceneView(s, null);
  const people = placePeople(view);
  const ece = people.find((p) => p.id === 'ece')!;
  for (const other of people)
    if (other !== ece) expect(Math.abs(other.x - ece.x) + Math.abs(other.y - ece.y)).toBeGreaterThan(12);
});
