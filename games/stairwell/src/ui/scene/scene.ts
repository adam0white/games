/**
 * The building as a picture. `drawBuilding(container, view)` paints one state and keeps its nodes between calls, so
 * a running clock only moves people and changes the light. The game's rules never appear here: see view.ts.
 */
import { RESIDENTS, RIDS, type Rid } from '../../sim/building-cast.ts';
import { ECE } from '../../sim/building-copy.ts';
import { TOP_FLOOR } from '../../sim/hf-view.ts';
import { buildingSvg, hallShades, roomShades } from './building.ts';
import {
  type Box,
  bodyBox,
  floorY,
  H,
  type Placed,
  placePeople,
  plateBox,
  ROOM_H,
  SHAFT,
  SIDE,
  W,
} from './layout.ts';
import { lightAt } from './light.ts';
import { figure } from './people.ts';
import './scene.css';
import type { SceneView } from './view.ts';

interface Scene {
  art: SVGSVGElement;
  /** Names and things to press. A still picture has none. */
  targets: SVGSVGElement | null;
  people: Map<string, SVGGElement>;
  /** Per resident: the flat, its cover of light and its door. */
  homes: Map<Rid, Element[]>;
  drawn: Map<string, string>;
  light: string;
  labels: string;
  at: number;
}
const scenes = new WeakMap<Element, Scene>();

const rest = () => {
  for (const art of document.querySelectorAll('.cutaway')) art.classList.toggle('rest', document.hidden);
};
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', rest);

function mount(container: Element, still: boolean): Scene {
  // A still picture keeps its shape. In a low box it loses the roof first, never the caretaker's room.
  container.innerHTML = `<svg class="cutaway" viewBox="0 0 ${W} ${H}" preserveAspectRatio="${still ? 'xMidYMax slice' : 'none'}" aria-hidden="true" focusable="false">${buildingSvg()}${hallShades()}<g class="people">${['me', 'ece', ...RIDS].map((id) => `<g class="person" data-who="${id}"></g>`).join('')}</g>${roomShades()}</svg>${still ? '' : `<svg class="targets" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="group" aria-label="The building"></svg>`}`;
  const [art, targets] = container.children as unknown as [SVGSVGElement, SVGSVGElement | undefined];
  const people = new Map(
    [...art.querySelectorAll<SVGGElement>('.person')].map((g) => [g.getAttribute('data-who') as string, g]),
  );
  const homes = new Map(RIDS.map((id) => [id, [...art.querySelectorAll(`.${id}`)]]));
  const scene: Scene = {
    art,
    targets: targets ?? null,
    people,
    homes,
    drawn: new Map(),
    light: '',
    labels: '',
    at: 0,
  };
  scenes.set(container, scene);
  rest();
  return scene;
}

/** `still` draws the picture alone, without names, marks or anything to press. */
export function drawBuilding(container: Element, view: SceneView, still = false): void {
  const kept = scenes.get(container);
  const scene = kept && kept.art.parentNode === container ? kept : mount(container, still);
  // A step of the walk takes as long as the last one did, so the caretaker does not stop between minutes.
  const now = performance.now();
  scene.art.style.setProperty('--step', `${Math.round(Math.min(500, Math.max(80, now - scene.at)))}ms`);
  scene.at = now;
  paintLight(scene, view);
  paintPeople(scene, view);
  if (!scene.targets) return;
  const labels = targetsSvg(view);
  if (labels === scene.labels) return;
  scene.targets.innerHTML = scene.labels = labels;
  fitLabels(scene.targets);
}

/**
 * The widths in `text` are estimates for the two web fonts. A fallback font can be wider, so a drawn line is
 * measured and set tighter only when it runs over. Call it again when a font arrives.
 */
export function fitLabels(targets: Element): void {
  const lines = [...targets.querySelectorAll<SVGTextElement>('text[data-max]')];
  if (!lines[0]?.getComputedTextLength) return;
  for (const line of lines) line.removeAttribute('textLength');
  const widths = lines.map((line) => line.getComputedTextLength());
  lines.forEach((line, i) => {
    const max = Number(line.dataset.max);
    if ((widths[i] as number) <= max) return;
    line.setAttribute('textLength', `${max}`);
    line.setAttribute('lengthAdjust', 'spacingAndGlyphs');
  });
}

function paintPeople(scene: Scene, view: SceneView): void {
  const placed = new Map(placePeople(view).map((p) => [p.id as string, p]));
  for (const [id, node] of scene.people) {
    const p = placed.get(id);
    const spot = p ? `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)` : '';
    const key = p ? `${p.pose}:${p.face * p.size}:${id === 'me' && `${view.me.bread}${view.me.bag}`}` : '';
    if (scene.drawn.get(id) !== key) {
      scene.drawn.set(id, key);
      node.setAttribute('class', `person ${p?.pose ?? 'gone'}`);
      node.innerHTML = p
        ? `<g transform="scale(${p.face * p.size},${p.size})">${figure(p.id, p.pose, id === 'me' ? view.me : {})}</g>`
        : '';
    }
    if (node.style.transform !== spot) node.style.transform = spot;
  }
}

function paintLight(scene: Scene, view: SceneView): void {
  const light = lightAt(view.clock - (view.clock % 5));
  const { at, walk } = view.me;
  const visited = at.startsWith('door:') && !walk ? at.slice(5) : '';
  const key = JSON.stringify([light, RIDS.map((id) => view.flats[id].who), visited, at === 'room' && !walk]);
  if (key === scene.light) return;
  scene.light = key;
  const { style } = scene.art;
  style.setProperty('--sky-top', light.skyTop);
  style.setProperty('--sky-low', light.skyLow);
  style.setProperty('--orb', light.orb.color);
  style.setProperty('--night', (1 - light.day).toFixed(2));
  scene.art
    .querySelector('.sun')
    ?.setAttribute('transform', `translate(${light.orb.x.toFixed(1)},${light.orb.y.toFixed(1)})`);
  scene.art.classList.toggle('lamps', light.lamps);
  scene.art.classList.toggle('my-lamp', light.lamps && at === 'room' && !walk);
  for (const id of RIDS) {
    const { who } = view.flats[id];
    for (const node of scene.homes.get(id) ?? []) {
      for (const state of ['in', 'asleep', 'out']) node.classList.toggle(state, state === who);
      node.classList.toggle('open', visited === id && who === 'in');
    }
  }
}

// ---------- names and targets ----------

const text = (x: number, y: number, words: string, cls: string, max = 0) => {
  // Widths are estimates for the two faces; a line that could run over is drawn a little narrower.
  const size = cls.includes('small') ? 4.5 : cls.includes('hand') ? 5.4 : 5.6;
  const tight =
    max && words.length * size > max ? ` textLength="${max}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text class="lbl ${cls}" x="${x}" y="${y}"${max ? ` data-max="${max}"` : ''}${tight}>${words}</text>`;
};
const plate = (b: Box) =>
  `<rect class="plate" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="1.500"/>`;

/** What a flat's name plate says: the same words as the line map. */
export function plateLines(view: SceneView, id: Rid): string[] {
  const { who, guests } = view.flats[id];
  const names = guests.map((g) => RESIDENTS[g].name);
  const lines = [`${RESIDENTS[id].flat} ${RESIDENTS[id].name}`];
  if (who === 'asleep') lines.push('asleep');
  if (who === 'in') lines.push(names.length ? 'in, with' : 'in');
  for (let i = 0; i < names.length; i += 2)
    lines.push(names.slice(i, i + 2).join(', ') + (i + 2 < names.length ? ',' : ''));
  return lines;
}

/** Boxes of every fixed label, for drawing and for the test that no figure stands on one. */
export function labelBoxes(view: SceneView): Box[] {
  return [
    ...RIDS.map((id) => plateBox(id, plateLines(view, id).length)),
    { x: 8, y: 46, w: 24, h: 11 },
    { x: 6, y: 244, w: 52, h: 11 },
    { x: 98, y: 244, w: 41, h: 11 },
    { x: 232, y: 244, w: 26, h: 11 },
    { x: 296, y: 244, w: 36, h: 11 },
    ...[0, 1, 2, 3, 4].map((f) => ({ x: 172.5, y: floorY(f) - 41, w: 11, h: 9 })),
    ...nameRows(view).map((row) => ({ x: row.x, y: row.y - 8, w: row.w, h: 10 })),
  ];
}

interface NameRow {
  x: number;
  /** The line the letters stand on. */
  y: number;
  w: number;
  words: string;
}
/** Names of the people outdoors, in the order they stand. A full row is set tighter so that it ends at `right`. */
export function nameRows(view: SceneView): NameRow[] {
  const named = (people: Rid[]) => people.map((id) => RESIDENTS[id].name);
  const row = (people: string[], x: number, right: number, y: number): NameRow[] => {
    const words = people.join(', ');
    const w = Math.min(words.length * 4.8, right - x);
    return words ? [{ x: Math.min(x + 36, right - w), y, w, words }] : [];
  };
  return [
    ...row(named([...view.roof].reverse()), 38, 140, 12),
    ...row([...named(view.step), ...(view.ece ? [ECE.name] : [])], 100, 226, 286),
    // Nobody but the caretaker goes to the bakery, so a full shop may use its pavement too.
    ...row(named([...view.shop].reverse()), 233, 356, 286),
  ];
}

export function targetsSvg(view: SceneView): string {
  const parts: string[] = [];
  const go = (place: string, x: number, y: number, w: number, h: number) =>
    parts.push(`<rect class="hit" data-go="${place}" x="${x}" y="${y}" width="${w}" height="${h}"/>`);
  const sign = (b: Box, words: string) =>
    parts.push(plate(b), text(b.x + 3, b.y + 8.6, words, 'sign', b.w - 6));
  const signs = labelBoxes(view).slice(RIDS.length, RIDS.length + 5) as [Box, Box, Box, Box, Box];
  go('roof', 0, 0, 146, 62);
  sign(signs[0], 'roof');
  for (let f = TOP_FLOOR; f >= 0; f--) {
    const y = floorY(f);
    go(`landing:${f}`, SHAFT.left - 1, y - 43, SHAFT.right - SHAFT.left + 2, 44);
    const x = 172.5;
    parts.push(
      plate({ x, y: y - 41, w: 11, h: 9 }),
      text(x + (f ? 2.8 : 1.6), y - 33.2, f === 0 ? 'G' : `${f}`, 'sign'),
    );
  }
  go('room', 2, 241, 93, 47);
  sign(signs[1], 'your room');
  go('step', 96, 241, 133, 47);
  sign(signs[2], 'the step');
  go('shop', 230, 241, 63, 47);
  sign(signs[3], 'shop');
  go('bakery', 294, 241, 64, 47);
  sign(signs[4], 'bakery');
  for (const row of nameRows(view)) {
    const up = row.y < 60;
    if (up) parts.push(plate({ x: row.x - 4, y: row.y - 10, w: row.w + 8, h: 13 }));
    parts.push(text(row.x, row.y, row.words, `hand small${up ? '' : ' ground'}`, row.w));
  }
  for (const id of RIDS) {
    const info = RESIDENTS[id];
    const { wanted, who } = view.flats[id];
    const place = `door:${id}` as const;
    const left = SIDE[id] === 'left';
    const y = floorY(info.floor);
    const lines = plateLines(view, id);
    const box = plateBox(id, lines.length);
    const baseline = [12, 21.5, 30.5, 39];
    parts.push(
      `<g class="door${view.selected === place ? ' selected' : ''}${wanted ? ' want' : ''}" data-go="${place}" tabindex="0" role="button" aria-label="${info.name}, flat ${info.flat}"><rect class="hit" x="${left ? 5 : SHAFT.right + 1}" y="${y - ROOM_H - 2}" width="141" height="44"/>${plate(box)}${lines
        .map((words, i) =>
          text(
            box.x + 4,
            box.y + (baseline[i] as number),
            words,
            i === 0
              ? 'hand'
              : i === 1
                ? `sign soft${who === 'in' && lines.length > 2 ? ' visit' : ''}`
                : 'hand small visit',
            box.w - 7,
          ),
        )
        .join(
          '',
        )}${wanted ? `<circle class="dot" cx="${left ? SHAFT.left - 2 : SHAFT.right + 2}" cy="${y - 34}" r="3.600"/>` : ''}</g>`,
    );
  }
  if (view.me.working) {
    const me = placePeople(view).find((p): p is Placed => p.id === 'me');
    if (me) {
      const b = bodyBox(me);
      const x = Math.min(W - 46, Math.max(2, b.x - 16));
      parts.push(
        plate({ x, y: b.y - 6, w: 44, h: 11 }),
        text(x + 3, b.y + 2.6, 'working…', 'hand small', 38),
      );
    }
  }
  return parts.join('');
}
