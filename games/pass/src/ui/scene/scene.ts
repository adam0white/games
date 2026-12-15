/**
 * The kitchen as a picture, after Stairwell's building. `drawKitchen(container, view)` paints one state and keeps its
 * nodes between calls, so a running clock only moves cooks and changes what changed. The rules never appear here:
 * see view.ts.
 */
import type { Station } from '../../sim/cooks.ts';
import { guestsSvg, passSvg, plateAt, slipsSvg, stationSvg, tagsSvg, wallSvg } from './kitchen.ts';
import {
  H,
  LANE,
  PASS,
  type Placed,
  placeCooks,
  placeNames,
  type Tag,
  W,
  walkBetween,
  walkTime,
} from './layout.ts';
import { colorOf, figure } from './people.ts';
import './scene.css';
import { inWords, type SceneView } from './view.ts';

interface Scene {
  art: SVGSVGElement;
  layers: Map<string, { node: Element; drawn: string }>;
  cooks: Map<string, { node: SVGGElement; drawn: string; at: Placed; walk?: Animation }>;
  words: string;
  /** Draws the names of the last view again. */
  names: () => void;
  /** The orders of the last drawing, and where their plates stood. */
  plates: Map<number, { x: number; rx: number }>;
}
const scenes = new WeakMap<Element, Scene>();

const rest = () => {
  for (const art of document.querySelectorAll('.kitchen-art')) art.classList.toggle('rest', document.hidden);
};
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', rest);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;

const STATIONS: Station[] = ['grill', 'cold', 'oven', 'dish'];

function mount(container: Element): Scene {
  // The wall, the floor and the pass go on past the edges, so any shape of box is filled.
  container.innerHTML = `<svg class="kitchen-art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img"><g>${wallSvg()}</g><g data-layer="guests"></g><g data-layer="tags"></g><g data-layer="murat"></g><g class="back"></g><g class="front">${STATIONS.map((id) => `<g data-layer="${id}"></g>`).join('')}</g><g data-layer="pass"></g><g class="flying"></g><g data-layer="slips"></g><g data-layer="names"></g></svg>`;
  const art = container.firstElementChild as SVGSVGElement;
  const scene: Scene = {
    art,
    layers: new Map(
      [...art.querySelectorAll('[data-layer]')].map((node) => [
        node.getAttribute('data-layer') as string,
        { node, drawn: '' },
      ]),
    ),
    cooks: new Map(),
    words: '',
    names: () => {},
    plates: new Map(),
  };
  scenes.set(container, scene);
  rest();
  return scene;
}

function layer(scene: Scene, name: string, svg: string) {
  const one = scene.layers.get(name);
  if (!one || one.drawn === svg) return;
  one.drawn = svg;
  one.node.innerHTML = svg;
}

/** Evening comes while the kitchen works. */
const skyAt = (clock: number) =>
  clock < 1110 ? '#d9b98c' : clock < 1140 ? '#b98a79' : clock < 1170 ? '#6f6a80' : '#36415a';

export function drawKitchen(container: Element, view: SceneView): void {
  const kept = scenes.get(container);
  const scene = kept && kept.art.parentNode === container ? kept : mount(container);
  scene.art.style.setProperty('--sky', skyAt(view.clock));
  layer(scene, 'guests', guestsSvg(view));
  layer(scene, 'tags', tagsSvg(view));
  layer(
    scene,
    'murat',
    view.murat
      ? `<g transform="translate(137,156) scale(-1.5,1.5)">${figure('murat', 'sit')}</g><ellipse cx="121" cy="137" rx="6" ry="1.800" fill="#fbf7ec" stroke="#23201b" stroke-width=".8"/>`
      : '',
  );
  for (const id of STATIONS) layer(scene, id, stationSvg(view, id));
  layer(scene, 'pass', passSvg(view));
  layer(scene, 'slips', slipsSvg(view.slips));
  sendOut(scene, view);
  const placed = placeCooks(view);
  paintCooks(scene, view, placed);
  const names = () => layer(scene, 'names', namesSvg(scene, view, placed));
  scene.names = names;
  names();
  const words = inWords(view);
  if (words !== scene.words) {
    scene.words = words;
    scene.art.setAttribute('aria-label', `The kitchen. ${words}`);
  }
}

/** An order that was served leaves its place on the pass and goes to the dining room. */
function sendOut(scene: Scene, view: SceneView) {
  const before = scene.plates;
  scene.plates = new Map(view.slips.map((slip) => [slip.id, plateAt(view, slip.id)]));
  if (still()) return;
  for (const id of view.served) {
    const from = before.get(id);
    if (!from) continue;
    const plate = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
    plate.setAttribute('class', 'served-plate');
    plate.setAttribute('rx', '20');
    plate.setAttribute('ry', '7');
    scene.art.querySelector('.flying')?.append(plate);
    const way = plate.animate(
      [
        { transform: `translate(${from.x}px,${PASS + 18}px)` },
        { transform: `translate(${from.x * 0.6 + 20}px,${LANE}px) scale(.7)`, offset: 0.55 },
        { transform: 'translate(48px,136px) scale(.3)' },
      ],
      { duration: 1100, easing: 'ease-in-out' },
    );
    way.onfinish = () => plate.remove();
  }
}

const put = (p: { x: number; y: number; size: number }) =>
  `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) scale(${p.size})`;

function paintCooks(scene: Scene, view: SceneView, placed: Placed[]) {
  const back = scene.art.querySelector('.back') as Element;
  for (const [id, cook] of scene.cooks)
    if (!placed.some((p) => p.id === id)) {
      cook.node.remove();
      scene.cooks.delete(id);
    }
  for (const p of placed) {
    const cook = view.cooks.find((one) => one.id === p.id);
    if (!cook) continue;
    let mine = scene.cooks.get(p.id);
    if (!mine) {
      const node = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      node.dataset.cook = p.id;
      back.append(node);
      mine = { node, drawn: '', at: p };
      scene.cooks.set(p.id, mine);
      node.style.transform = put(p);
    }
    const { node } = mine;
    // A tired back bends in five steps, so the figure is not drawn again every minute.
    const slump = Math.round(Math.max(0, cook.tired - 0.25) * 6.6) / 5;
    const key = [p.pose, p.face, slump, cook.spot, cook.apron].join();
    if (mine.drawn !== key) {
      mine.drawn = key;
      node.innerHTML = `<g transform="scale(${p.face},1)">${figure(p.id, p.pose, Math.min(1, slump), cook.spot, cook.apron)}</g><rect class="hit" x="-13" y="-38" width="26" height="40"/>`;
    }
    const was = mine.at;
    const moved = was.x !== p.x || was.y !== p.y;
    mine.at = p;
    const cls = `cook ${p.pose}${cook.rushed && p.pose === 'work' ? ' rushed' : ''}${p.hidden ? ' hidden' : ''}${cook.selected ? ' selected' : ''}`;
    if (!moved) {
      if (!mine.walk) node.setAttribute('class', cls);
      continue;
    }
    mine.walk?.cancel();
    mine.walk = undefined;
    node.style.transform = put(p);
    if (still()) {
      node.setAttribute('class', cls);
      continue;
    }
    node.setAttribute(
      'class',
      `${cls.replace(' hidden', '')} walking${p.x < was.x === (p.face === 1) ? ' turned' : ''}`,
    );
    const walk = node.animate(
      walkBetween(was, p).map((step) => ({ transform: put(step), offset: step.at })),
      { duration: walkTime(was, p), easing: 'linear' },
    );
    mine.walk = walk;
    const done = mine;
    walk.onfinish = () => {
      if (done.walk !== walk) return;
      done.walk = undefined;
      node.setAttribute('class', cls);
      scene.names();
    };
  }
}

/** Each cook's name on a tag in their colour, and the marks over a head: speaking, or waiting for an answer. */
function namesSvg(scene: Scene, view: SceneView, placed: Placed[]): string {
  const tags = placeNames(view, placed);
  return placed
    .map((p, i) => {
      const cook = view.cooks.find((one) => one.id === p.id);
      // The name waits until the cook is there.
      if (!cook || scene.cooks.get(p.id)?.walk) return '';
      const { x, y, w, h } = tags[i] as Tag;
      // Beside the head, so that the sign over a door and the name stay readable.
      const side = p.x > W - 60 ? -1 : 1;
      const mx = p.x + side * (11 * p.size + 9);
      const my = p.y - 32 * p.size;
      const tail = side > 0 ? `M${mx - 7},${my + 4}l-7,6l12,-2` : `M${mx + 7},${my + 4}l7,6l-12,-2`;
      const mark = cook.asks
        ? `<g class="mark asks"><path d="${tail}"/><path d="M${mx - 9},${my - 9}h18v16h-18z"/><text x="${mx}" y="${my + 4}">?</text></g>`
        : cook.speaks
          ? `<g class="mark"><path d="${tail}"/><path d="M${mx - 11},${my - 7}h22v13h-22z"/><path class="dots" d="M${mx - 5},${my}h.01m5,0h.01m5,0h.01"/></g>`
          : '';
      return `<g class="name${cook.selected ? ' selected' : ''}" data-cook="${p.id}"><rect x="${(x - w / 2).toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="2" style="--mine:${colorOf(p.id)}"/><text x="${x.toFixed(1)}" y="${y + 11}">${cook.name}</text></g>${mark}`;
    })
    .join('');
}
