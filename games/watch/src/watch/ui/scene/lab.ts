/**
 * The scene lab: the scene on its own, with a control for every state and moment. Dev only (`scene-lab.html`
 * is not an input of the production build).
 *
 * URL parameters, for screenshots: `look`, `scene` (a sample id), `phase`, `weather`, `lit` (a wall or `moving`),
 * `at` (seconds into the sample night), `event` (`kind:wall:person`), `rm=1` (reduced motion), `height` (the scene's
 * share of the viewport, percent), `select` (a person id).
 */

import {
  SAMPLE_NIGHT_SECONDS,
  SAMPLE_SCENES,
  type SampleSceneId,
  sampleNight,
  sampleNightAt,
} from './sample.ts';
import { mountScene } from './scene.ts';
import {
  CONDITIONS,
  type Condition,
  isNight,
  SCENE_EVENTS,
  SCENE_LOOKS,
  SCENE_PHASES,
  type SceneEventKind,
  type SceneLook,
  type ScenePhase,
  type SceneState,
  type SceneThreat,
  WALL_IDS,
  type WallId,
  WEATHERS,
  type Weather,
} from './types.ts';

const params = new URLSearchParams(location.search);
const host = document.getElementById('lab');
if (!host) throw new Error('missing #lab');

const style = document.createElement('style');
style.textContent = `
  :root { color-scheme: dark; }
  html, body { margin: 0; height: 100%; background: #0d101c; color: #e8e2d2; font: 14px/1.35 "Instrument Sans", system-ui, sans-serif; }
  #lab { display: flex; flex-direction: column; height: 100dvh; }
  .lab-stage { flex: 0 0 auto; background: #05060c; position: relative; }
  .lab-off { position: absolute; inset: 0; display: grid; place-items: center; color: #9aa3bd; }
  .lab-off[hidden] { display: none; }
  .lab-caption { margin: 0; padding: 6px 12px; min-height: 20px; background: #161a2b; border-bottom: 1px solid #2a3150; font-weight: 600; }
  .lab-controls { flex: 1; min-height: 0; overflow: auto; padding: 8px 12px 24px; display: grid; gap: 10px; align-content: start; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
  fieldset { border: 1px solid #2a3150; border-radius: 8px; margin: 0; padding: 6px 10px 10px; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; min-width: 0; }
  legend { padding: 0 4px; color: #aab4d0; font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; }
  label { display: inline-flex; gap: 5px; align-items: center; }
  select, button, input[type=number] { font: inherit; min-height: 32px; border-radius: 6px; border: 1px solid #3a4266; background: #1c2136; color: inherit; padding: 2px 8px; }
  button { cursor: pointer; }
  button:hover { background: #283054; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; flex: 1 0 100%; }
  .row > b { min-width: 58px; }
  .lab-read { margin: 0; padding-left: 18px; flex: 1 0 100%; color: #cdd3e6; }
  .lab-hit { flex: 1 0 100%; color: #f2c66a; min-height: 20px; }
`;
document.head.append(style);

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

function pick<T extends string>(
  text: string,
  values: readonly T[],
  value: T,
  on: (v: T) => void,
): HTMLLabelElement {
  const select = el('select');
  for (const v of values) select.append(el('option', { value: v, textContent: v, selected: v === value }));
  select.addEventListener('change', () => on(select.value as T));
  return el('label', {}, [text, select]);
}

function slide(
  text: string,
  min: number,
  max: number,
  stepBy: number,
  value: number,
  on: (v: number) => void,
): HTMLLabelElement {
  const input = el('input', {
    type: 'range',
    min: String(min),
    max: String(max),
    step: String(stepBy),
    value: String(value),
  });
  input.addEventListener('input', () => on(Number(input.value)));
  return el('label', {}, [text, input]);
}

function check(text: string, value: boolean, on: (v: boolean) => void): HTMLLabelElement {
  const input = el('input', { type: 'checkbox', checked: value });
  input.addEventListener('change', () => on(input.checked));
  return el('label', {}, [input, text]);
}

const asLook = (v: string | null): SceneLook =>
  (SCENE_LOOKS as readonly string[]).includes(v ?? '') ? (v as SceneLook) : 'ink';
const asWall = (v: string | null | undefined): WallId | null =>
  (WALL_IDS as readonly string[]).includes(v ?? '') ? (v as WallId) : null;
const asSample = (v: string | null): SampleSceneId =>
  (Object.keys(SAMPLE_SCENES) as SampleSceneId[]).find((id) => id === v) ?? 'wolf';

let look = asLook(params.get('look'));
let sampleId = asSample(params.get('scene'));
let state: SceneState = SAMPLE_SCENES[sampleId]();
/** How each watcher really is; the scene is shown it only where the lantern is. */
let truth = new Map<string, Condition>();
let eventWall: WallId = 'gate';
let eventWho = 'tamar';

const stage = el('div', { className: 'lab-stage' });
const share = Number(params.get('height')) || (innerWidth >= 900 ? 62 : 42);
stage.style.height = `${share}dvh`;
const off = el('div', {
  className: 'lab-off',
  textContent: 'Look: off. The game would draw its own map here.',
  hidden: true,
});
stage.append(off);
const caption = el('p', { className: 'lab-caption', textContent: 'The scene lab.' });
const controls = el('div', { className: 'lab-controls' });
host.append(stage, caption, controls);

const scene = mountScene(stage, { look, reducedMotion: params.get('rm') === '1' ? true : 'auto', state });
const read = el('ol', { className: 'lab-read' });
const hit = el('div', { className: 'lab-hit', textContent: 'Tap the scene: what is there shows here.' });

function shown(): SceneState {
  const s = structuredClone(state);
  const night = isNight(s.phase);
  for (const p of s.people) {
    p.lit = p.at.kind === 'post' && p.at.wall === s.lantern.lit;
    const real = truth.get(p.id) ?? p.condition;
    p.condition =
      p.at.kind !== 'post' ? real : night && !p.lit ? 'unseen' : real === 'unseen' ? 'awake' : real;
  }
  return s;
}

function apply(): void {
  scene.show(shown());
  read.replaceChildren(...scene.describe().map((line) => el('li', { textContent: line })));
}

function load(next: SceneState): void {
  state = next;
  truth = new Map(state.people.map((p) => [p.id, p.condition === 'unseen' ? 'awake' : p.condition]));
  buildControls();
  apply();
}

stage.addEventListener('pointerup', (e) => {
  const r = scene.element.getBoundingClientRect();
  const h = scene.hitTest(e.clientX - r.left, e.clientY - r.top);
  hit.textContent = `hitTest → ${JSON.stringify(h)}`;
  if (h?.kind === 'person') {
    state.selected = state.selected === h.id ? null : h.id;
    eventWho = h.id;
  } else if (h?.kind === 'wall' || h?.kind === 'slot') {
    state.lantern = { x: WALL_IDS.indexOf(h.wall), lit: h.wall };
    eventWall = h.wall;
  }
  apply();
});

type ThreatChoice =
  | 'none'
  | 'something far'
  | 'something near'
  | 'something at the wall'
  | 'wolf far'
  | 'wolf near'
  | 'wolf at the wall'
  | 'wolf over'
  | 'thief near'
  | 'thief at the wall'
  | 'thief over';
const THREAT_CHOICES: readonly ThreatChoice[] = [
  'none',
  'something far',
  'something near',
  'something at the wall',
  'wolf far',
  'wolf near',
  'wolf at the wall',
  'wolf over',
  'thief near',
  'thief at the wall',
  'thief over',
];

function setThreat(wall: WallId, choice: ThreatChoice): void {
  state.threats = state.threats.filter((t) => t.wall !== wall);
  if (choice === 'none') return;
  const kind: SceneThreat['kind'] = choice.startsWith('wolf')
    ? 'wolf'
    : choice.startsWith('thief')
      ? 'thief'
      : 'unknown';
  const at = choice.endsWith('at the wall');
  const over = choice.endsWith('over');
  state.threats.push({
    id: 100 + WALL_IDS.indexOf(wall),
    kind,
    wall,
    distance: at || over ? 0 : choice.endsWith('far') ? 0.75 : 0.32,
    state: over ? 'over' : at ? 'at-wall' : 'approaching',
    climb: at ? 0.6 : 0,
    hurt: false,
    carrying: over,
  });
}

let playing = 0;

function play(speed: number): void {
  stop();
  const steps = sampleNight();
  load(sampleNightAt(-1, steps));
  const t0 = performance.now();
  let next = 0;
  const tick = () => {
    const now = ((performance.now() - t0) / 1000) * speed;
    while (next < steps.length && (steps[next]?.at ?? 0) <= now) {
      const stepNow = steps[next++];
      if (!stepNow) break;
      stepNow.change?.(state);
      truth = new Map(
        state.people.map((p) => [
          p.id,
          p.condition === 'unseen' ? (truth.get(p.id) ?? 'awake') : p.condition,
        ]),
      );
      scene.show(structuredClone(state));
      read.replaceChildren(...scene.describe().map((line) => el('li', { textContent: line })));
      if (stepNow.event) scene.event(stepNow.event.kind, stepNow.event.where, stepNow.event.who);
      caption.textContent = `${Math.floor(stepNow.at / 60)}:${String(stepNow.at % 60).padStart(2, '0')}  ${stepNow.note}`;
    }
    if (now < SAMPLE_NIGHT_SECONDS) playing = window.setTimeout(tick, 100);
    else {
      playing = 0;
      buildControls();
    }
  };
  tick();
}

function stop(): void {
  window.clearTimeout(playing);
  playing = 0;
}

function buildControls(): void {
  const slots: string[] = [];
  for (const w of state.walls) for (let i = 0; i < w.slots; i++) slots.push(`${w.id}-${i}`);
  const slotRef = (v: string) => {
    const [wall, slot] = v.split('-');
    const id = asWall(wall);
    return id ? { wall: id, slot: Number(slot) } : null;
  };

  const looks = el('fieldset', {}, [
    el('legend', { textContent: 'Look, sound, motion' }),
    pick('Look', SCENE_LOOKS, look, (v) => {
      look = v;
      off.hidden = v !== 'off';
      scene.setLook(v);
    }),
    check('Sound', false, (v) => scene.setSound(v)),
    check('Reduced motion', params.get('rm') === '1', (v) => scene.setReducedMotion(v)),
    slide('Scene height', 25, 100, 1, share, (v) => {
      stage.style.height = `${v}dvh`;
    }),
  ]);

  const playRow = el('fieldset', {}, [
    el('legend', { textContent: 'Sample night (three minutes)' }),
    el('button', { type: 'button', textContent: 'Play a sample night', onclick: () => play(1) }),
    el('button', { type: 'button', textContent: 'Play it four times faster', onclick: () => play(4) }),
    el('button', {
      type: 'button',
      textContent: 'Stop',
      onclick: () => {
        stop();
        buildControls();
      },
    }),
  ]);

  const world = el('fieldset', {}, [
    el('legend', { textContent: 'Time and weather' }),
    pick('Start from', Object.keys(SAMPLE_SCENES) as SampleSceneId[], sampleId, (v) => {
      sampleId = v;
      stop();
      load(SAMPLE_SCENES[v]());
    }),
    pick('Phase', SCENE_PHASES, state.phase, (v: ScenePhase) => {
      state.phase = v;
      apply();
    }),
    pick('Weather', WEATHERS, state.weather, (v: Weather) => {
      state.weather = v;
      apply();
    }),
    slide('Night progress', 0, 1, 0.01, state.progress, (v) => {
      state.progress = v;
      apply();
    }),
    slide('Moon', 0, 1, 0.01, state.moon, (v) => {
      state.moon = v;
      apply();
    }),
    pick('Lantern at', [...WALL_IDS, 'moving'] as const, state.lantern.lit ?? 'moving', (v) => {
      const wall = asWall(v);
      state.lantern = wall
        ? { x: WALL_IDS.indexOf(wall), lit: wall }
        : { x: state.lantern.x + 0.5, lit: null };
      apply();
    }),
  ]);

  const village = el('fieldset', {}, [
    el('legend', { textContent: 'Store, bell, windows' }),
    slide('Sacks', 0, 30, 1, state.grain.sacks, (v) => {
      state.grain.sacks = v;
      apply();
    }),
    slide('Sacks at dusk', 0, 30, 1, state.grain.atDusk, (v) => {
      state.grain.atDusk = v;
      apply();
    }),
    slide('Food line', 0, 20, 1, state.grain.food, (v) => {
      state.grain.food = v;
      apply();
    }),
    slide('Seed line', 0, 24, 1, state.grain.seed, (v) => {
      state.grain.seed = v;
      apply();
    }),
    slide('Rope strands', 0, state.bell.of, 1, state.bell.strands, (v) => {
      state.bell.strands = v;
      state.bell.snapped = v === 0;
      apply();
    }),
    check('Big bell', state.bell.big, (v) => {
      state.bell.big = v;
      apply();
    }),
    slide('Lit windows', 0, state.houses.length, 1, state.houses.filter((h) => h.lit).length, (v) => {
      for (const [i, h] of state.houses.entries()) h.lit = i < v;
      apply();
    }),
  ]);

  const walls = el('fieldset', {}, [el('legend', { textContent: 'Walls and threats' })]);
  for (const w of state.walls) {
    const now = state.threats.find((t) => t.wall === w.id);
    const current: ThreatChoice = !now
      ? 'none'
      : (`${now.kind === 'unknown' ? 'something' : now.kind} ${now.state === 'over' ? 'over' : now.state === 'at-wall' ? 'at the wall' : now.distance > 0.5 ? 'far' : 'near'}` as ThreatChoice);
    walls.append(
      el('div', { className: 'row' }, [
        el('b', { textContent: w.name }),
        pick('', THREAT_CHOICES, THREAT_CHOICES.includes(current) ? current : 'none', (v) => {
          setThreat(w.id, v);
          apply();
        }),
        check('tracks', state.tracks.includes(w.id), (v) => {
          state.tracks = v ? [...state.tracks, w.id] : state.tracks.filter((x) => x !== w.id);
          apply();
        }),
        check('crossed', w.breached, (v) => {
          w.breached = v;
          apply();
        }),
        check('raised', w.raised, (v) => {
          w.raised = v;
          w.slots = w.fallen ? 0 : v ? 3 : 2;
          buildControls();
          apply();
        }),
        check('fallen', w.fallen, (v) => {
          w.fallen = v;
          w.slots = v ? 0 : w.raised ? 3 : 2;
          buildControls();
          apply();
        }),
      ]),
    );
  }

  const people = el('fieldset', {}, [
    el('legend', { textContent: 'People: posted, actually at, condition' }),
  ]);
  for (const p of state.people) {
    const posted = p.assigned ? `${p.assigned.wall}-${p.assigned.slot}` : 'none';
    const at = p.at.kind === 'post' ? `${p.at.wall}-${p.at.slot}` : p.at.kind;
    people.append(
      el('div', { className: 'row' }, [
        el('b', { textContent: p.name }),
        pick('posted', ['none', ...slots], posted, (v) => {
          p.assigned = slotRef(v);
          apply();
        }),
        pick('at', [...slots, 'hall', 'home', 'village', 'away'], at, (v) => {
          const ref = slotRef(v);
          p.at = ref ? { kind: 'post', ...ref } : { kind: v as 'hall' | 'home' | 'village' | 'away' };
          apply();
        }),
        pick(
          '',
          CONDITIONS.filter((c) => c !== 'unseen'),
          truth.get(p.id) ?? 'awake',
          (v) => {
            truth.set(p.id, v);
            apply();
          },
        ),
      ]),
    );
  }

  const events = el('fieldset', {}, [
    el('legend', { textContent: 'Moments' }),
    pick('at', WALL_IDS, eventWall, (v) => {
      eventWall = v;
    }),
    pick(
      'who',
      state.people.map((p) => p.id),
      state.people.some((p) => p.id === eventWho) ? eventWho : (state.people[0]?.id ?? ''),
      (v) => {
        eventWho = v;
      },
    ),
    el(
      'div',
      { className: 'row' },
      SCENE_EVENTS.map((kind: SceneEventKind) =>
        el('button', {
          type: 'button',
          textContent: kind,
          onclick: () => scene.event(kind, eventWall, eventWho),
        }),
      ),
    ),
  ]);

  const reading = el('fieldset', {}, [el('legend', { textContent: 'describe() and hitTest()' }), read, hit]);
  controls.replaceChildren(looks, playRow, world, village, walls, people, events, reading);
}

// Screenshot parameters.
const atSeconds = params.get('at');
if (atSeconds !== null) state = sampleNightAt(Number(atSeconds));
load(state);
const phase = params.get('phase');
if (phase && (SCENE_PHASES as readonly string[]).includes(phase)) state.phase = phase as ScenePhase;
const weather = params.get('weather');
if (weather && (WEATHERS as readonly string[]).includes(weather)) state.weather = weather as Weather;
const lit = params.get('lit');
if (lit) {
  const wall = asWall(lit);
  state.lantern = wall ? { x: WALL_IDS.indexOf(wall), lit: wall } : { x: 1.5, lit: null };
}
for (const w of state.walls) {
  if (params.get('raised') === w.id) w.raised = true;
  if (params.get('fallen') === w.id) w.fallen = true;
  w.slots = w.fallen ? 0 : w.raised ? 3 : 2;
}
const ruins = Number(params.get('ruins')) || 0;
for (const [i, h] of state.houses.entries()) if (i >= state.houses.length - ruins) h.ruin = true;
if (params.get('select')) state.selected = params.get('select');
off.hidden = look !== 'off';
if (atSeconds !== null) scene.show(structuredClone(state));
else apply();
const event = params.get('event');
if (event) {
  const [kind, wall, who] = event.split(':');
  if ((SCENE_EVENTS as readonly string[]).includes(kind ?? ''))
    window.setTimeout(
      () => scene.event(kind as SceneEventKind, asWall(wall), who || null),
      Number(params.get('delay')) || 300,
    );
}
if (params.get('play')) play(Number(params.get('play')) || 1);
