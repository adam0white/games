import { describe, expect, it } from 'vitest';
import { planInputs } from '../../../../test/watch/plans.ts';
import { WatchRun } from '../../sim/run.ts';
import { SOW_SEED } from '../../sim/season.ts';
import { buildFrame } from '../../sim/view.ts';
import {
  moonFor,
  ROPE_STRANDS,
  type SceneSource,
  sceneEventsBetween,
  scenePhase,
  sceneStateFrom,
  titleSceneFrom,
  weatherFor,
} from './adapter.ts';
import { layoutScene, placeRibbons } from './layout.ts';
import { sampleDusk, sampleNightWolf } from './sample.ts';
import { WALL_IDS } from './types.ts';

function source(over: Partial<SceneSource> = {}): SceneSource {
  return {
    phase: 'night',
    clock: 21 * 60,
    nightProgress: 0.25,
    lit: 'gate',
    lantern: { x: 1, target: 1 },
    sections: WALL_IDS.map((id) => ({
      id,
      name: id,
      fallen: false,
      raised: false,
      posts: [1, 2].map((n) => ({
        id: `${id}-${n}` as never,
        watcher: null,
        watchers: [],
        posted: null,
        empty: null,
      })),
    })),
    watchers: [],
    villagers: [],
    seen: [],
    motion: [],
    grain: 20,
    grainAtDusk: 20,
    need: 5,
    rope: { wear: 0, snapped: false },
    bellSwinging: false,
    bellCarry: { west: 0.5, gate: 1, mill: 0.8, east: 0.4 },
    bigBell: false,
    warned: 'mill',
    alerts: [],
    requestReplies: [],
    homes: 5,
    ruins: 0,
    year: 1,
    winter: { night: 2, nights: 5, why: '', question: null },
    ...over,
  };
}

describe('sceneStateFrom, against a real run', () => {
  it('shows dusk: four walls west to east, everyone who lives here, the two grain lines, the scout’s tracks', () => {
    const run = new WatchRun(4242);
    run.input({ k: 'start' });
    const f = buildFrame(run.state, 0, false);
    const s = sceneStateFrom(f);
    expect(s.phase).toBe('dusk');
    expect(s.walls.map((w) => w.id)).toEqual(['west', 'gate', 'mill', 'east']);
    expect(s.walls.every((w) => w.slots === 2 && !w.fallen)).toBe(true);
    expect(s.people).toHaveLength(f.villagers.length);
    expect(s.people.filter((p) => p.watcher).map((p) => p.id)).toEqual(f.watchers.map((w) => w.id));
    expect(s.grain).toEqual({ sacks: f.grain, atDusk: f.grain, food: f.need, seed: f.need + SOW_SEED });
    expect(s.tracks).toEqual([f.warned]);
    expect(s.walls.filter((w) => w.warned).map((w) => w.id)).toEqual([f.warned]);
    expect(s.houses.filter((h) => !h.ruin)).toHaveLength(f.homes);
    expect(s.houses.every((h) => h.lit)).toBe(true);
    // Every person's house exists behind their wall.
    for (const p of s.people)
      expect(p.house).toBeLessThan(s.houses.filter((h) => h.wall === p.homeWall && !h.ruin).length || 1);
    // Daylight hides nobody: nobody is `unseen` at dusk.
    expect(s.people.some((p) => p.condition === 'unseen')).toBe(false);
  });

  it('keeps the snow on a winter day, and takes it away only with the thaw', () => {
    expect(sceneStateFrom(source({ phase: 'dawn' }), { passing: { light: 'day' } }).bare).toBe(0);
    expect(sceneStateFrom(source({ phase: 'dawn' }), { passing: { light: 'day', day: 70 } }).bare).toBe(0);
    expect(sceneStateFrom(source({ phase: 'night' })).bare).toBe(0);
    expect(sceneStateFrom(source({ phase: 'thaw' })).bare).toBe(0.5);
    expect(sceneStateFrom(source({ phase: 'spring' })).bare).toBe(1);
  });

  it('at night shows posture only in the lantern’s light, and keeps the post when the watcher has gone home', () => {
    const run = new WatchRun(4242);
    run.input({ k: 'start' });
    for (const x of planInputs(run.state, 'matched', true)) run.input(x);
    run.input({ k: 'lantern', section: 'gate' });
    run.input({ k: 'begin' });
    run.step();
    run.state.place.samira = 'gate-1';
    run.state.place.tamar = 'east-1';
    const posted = run.state.posts.kian;
    run.state.place.kian = 'home';
    const f = buildFrame(run.state, 0, false);
    const s = sceneStateFrom(f, { selected: 'tamar' });
    expect(s.lantern.lit).toBe(f.lit);
    expect(s.selected).toBe('tamar');
    const by = new Map(s.people.map((p) => [p.id, p]));
    expect(by.get('samira')?.at).toEqual({ kind: 'post', wall: 'gate', slot: 0 });
    expect(by.get('samira')?.lit).toBe(true);
    expect(by.get('samira')?.condition).not.toBe('unseen');
    expect(by.get('tamar')?.at).toEqual({ kind: 'post', wall: 'east', slot: 0 });
    expect(by.get('tamar')?.condition).toBe('unseen');
    expect(by.get('kian')?.at).toEqual({ kind: 'home' });
    if (posted) {
      const [wall, n] = posted.split('-');
      expect(by.get('kian')?.assigned).toEqual({ wall, slot: Number(n) - 1 });
    }
    // The frame hides the dark: the scene must not show more than the frame does.
    for (const w of f.watchers) {
      const p = by.get(w.id);
      if (w.post && !w.lit) expect(p?.condition).toBe('unseen');
    }
    // Those who do not stand the wall are indoors at night.
    expect(s.people.filter((p) => !p.watcher).every((p) => p.at.kind === 'home')).toBe(true);
  });

  it('follows each part of a played night and lights the houses at dawn', () => {
    const run = new WatchRun(7);
    expect(run.input({ k: 'start' })).toBe(true);
    expect(run.input({ k: 'post', watcher: 'tamar', post: 'gate-1' })).toBe(true);
    expect(run.input({ k: 'post', watcher: 'kian', post: 'gate-2' })).toBe(true);
    expect(run.input({ k: 'begin' })).toBe(true);

    for (const [minute, phase] of [
      [1080, 'nightfall'],
      [1200, 'night'],
      [1380, 'midnight'],
      [1500, 'small-hours'],
      [1680, 'before-dawn'],
    ] as const) {
      while (run.state.minute < minute) run.step();
      const frame = buildFrame(run.state, 0, false);
      const scene = sceneStateFrom(frame);
      expect(scene.phase).toBe(phase);
      expect(scene.progress).toBeCloseTo((minute - 1080) / 720);
      expect(scene.grain.sacks).toBe(frame.grain);
    }

    while (run.state.minute < 1799) run.step();
    const before = sceneStateFrom(buildFrame(run.state, 0, false));
    run.step();
    const frame = buildFrame(run.state, 0, false);
    const dawn = sceneStateFrom(frame);
    expect(frame.phase).toBe('dawn');
    expect(dawn.phase).toBe('dawn');
    expect(dawn.progress).toBe(1);
    expect(dawn.houses.filter((h) => !h.ruin).every((h) => h.lit)).toBe(true);
    expect(dawn.tracks).toEqual([]);
    expect(sceneEventsBetween(before, dawn)).toContainEqual({ kind: 'dawn', where: null, who: null });
  });

  it('plays both confirmed postings once when their answers arrive in the same frame', () => {
    const run = new WatchRun(7);
    expect(run.input({ k: 'start' })).toBe(true);
    expect(run.input({ k: 'post', watcher: 'tamar', post: 'gate-1' })).toBe(true);
    expect(run.input({ k: 'post', watcher: 'kian', post: 'gate-2' })).toBe(true);
    const pending = buildFrame(run.state, 0, false);
    expect(pending.requestReplies).toEqual([]);
    run.step();
    const resolved = buildFrame(run.state, 0, false);
    expect(resolved.requestReplies).toMatchObject([
      { who: 'tamar', section: 'gate', kind: 'begun' },
      { who: 'kian', section: 'gate', kind: 'begun' },
    ]);
    expect(sceneEventsBetween(sceneStateFrom(pending), sceneStateFrom(resolved))).toEqual([
      { kind: 'nod', where: 'gate', who: 'tamar' },
      { kind: 'nod', where: 'gate', who: 'kian' },
    ]);
    expect(
      sceneEventsBetween(sceneStateFrom(resolved), sceneStateFrom(buildFrame(run.state, 0.5, false))),
    ).toEqual([]);
  });
});

describe('sceneStateFrom, by hand', () => {
  it('names the phases of the night by the clock', () => {
    expect(scenePhase('goal', 0)).toBe('dusk');
    expect(scenePhase('night', 18 * 60 + 5)).toBe('nightfall');
    expect(scenePhase('night', 21 * 60)).toBe('night');
    expect(scenePhase('night', 0)).toBe('midnight');
    expect(scenePhase('night', 2 * 60)).toBe('small-hours');
    expect(scenePhase('night', 5 * 60)).toBe('before-dawn');
    expect(scenePhase('fallen', 6 * 60)).toBe('dawn');
    expect(scenePhase('summer', 12 * 60)).toBe('day');
  });

  it('maps what is seen and what only moves', () => {
    const s = sceneStateFrom(
      source({
        seen: [
          {
            id: 1,
            kind: 'wolf',
            section: 'gate',
            pos: 0.7,
            state: 'coming',
            age: 0,
            hurt: false,
            climb: 0,
            took: false,
          },
          {
            id: 2,
            kind: 'thief',
            section: 'gate',
            pos: 1,
            state: 'foot',
            age: 0,
            hurt: true,
            climb: 0.5,
            took: false,
          },
          {
            id: 3,
            kind: 'wolf',
            section: 'gate',
            pos: 1,
            state: 'in',
            age: 0,
            hurt: false,
            climb: 0,
            took: true,
          },
        ],
        motion: [
          { id: 4, section: 'east', pos: 0.4, foot: false },
          { id: 5, section: 'west', pos: 1, foot: true },
        ],
      }),
    );
    expect(s.threats.map((t) => [t.id, t.kind, t.wall, t.state])).toEqual([
      [1, 'wolf', 'gate', 'approaching'],
      [2, 'thief', 'gate', 'at-wall'],
      [3, 'wolf', 'gate', 'over'],
      [4, 'unknown', 'east', 'approaching'],
      [5, 'unknown', 'west', 'at-wall'],
    ]);
    expect(s.threats[0]?.distance).toBeCloseTo(0.3);
    expect(s.threats[2]?.carrying).toBe(true);
    expect(s.threats[3]?.distance).toBeCloseTo(0.6);
    expect(s.walls.find((w) => w.id === 'gate')?.breached).toBe(true);
    expect(s.walls.find((w) => w.id === 'east')?.breached).toBe(false);
  });

  it('counts rope strands as the game’s rope does, and marks fallen and raised walls', () => {
    const strands = (wear: number, snapped = false) =>
      sceneStateFrom(source({ rope: { wear, snapped } })).bell.strands;
    expect(strands(0)).toBe(ROPE_STRANDS);
    expect(strands(0.5)).toBe(3);
    expect(strands(0.99)).toBe(1);
    expect(strands(0.2, true)).toBe(0);
    const base = source();
    const sections = base.sections.map((sec) =>
      sec.id === 'east'
        ? { ...sec, fallen: true }
        : sec.id === 'west'
          ? {
              ...sec,
              raised: true,
              posts: [...sec.posts, { ...sec.posts[0], id: 'west-3' as never }] as typeof sec.posts,
            }
          : sec,
    );
    const s = sceneStateFrom(source({ sections }));
    expect(s.walls.find((w) => w.id === 'east')?.slots).toBe(0);
    expect(s.walls.find((w) => w.id === 'west')?.slots).toBe(3);
  });

  it('derives the same moon, weather and windows from the same frame', () => {
    expect(moonFor(3, 2)).toBe(moonFor(3, 2));
    expect(weatherFor(3, 2)).toBe(weatherFor(3, 2));
    expect(sceneStateFrom(source())).toEqual(sceneStateFrom(source()));
    const early = sceneStateFrom(source({ nightProgress: 0.02 }));
    const late = sceneStateFrom(source({ nightProgress: 0.7 }));
    expect(early.houses.filter((h) => h.lit).length).toBeGreaterThan(late.houses.filter((h) => h.lit).length);
    expect(sceneStateFrom(source({ ruins: 2 })).houses.filter((h) => h.ruin)).toHaveLength(2);
  });
});

describe('sceneEventsBetween', () => {
  const kinds = (a: ReturnType<typeof sampleDusk>, b: ReturnType<typeof sampleDusk>) =>
    sceneEventsBetween(a, b).map((e) => [e.kind, e.where, e.who]);

  it('says nothing when nothing changed', () => {
    expect(sceneEventsBetween(sampleNightWolf(), sampleNightWolf())).toEqual([]);
  });

  it('plays a wolf seen, turned back, and one that gets over and takes grain', () => {
    const a = sampleNightWolf();
    a.threats = [];
    const b = sampleNightWolf();
    expect(kinds(a, b)).toEqual([['wolf-approach', 'mill', null]]);
    const lit = structuredClone(b);
    for (const t of lit.threats) if (t.id === 3) t.kind = 'wolf';
    expect(kinds(b, lit)).toEqual([['wolf-approach', 'east', null]]);
    const c = sampleNightWolf();
    for (const t of c.threats) if (t.id === 1) t.state = 'fled';
    expect(kinds(b, c)).toEqual([['wolf-turned', 'mill', null]]);
    const d = sampleNightWolf();
    for (const t of d.threats) if (t.id === 3) t.state = 'over';
    d.grain.sacks -= 1;
    expect(kinds(b, d)).toEqual([
      ['breach', 'east', null],
      ['grain-taken', 'east', null],
    ]);
  });

  it('plays a thief at the wall and repelled', () => {
    const a = sampleNightWolf();
    a.threats = [
      {
        id: 9,
        kind: 'thief',
        wall: 'gate',
        distance: 0.3,
        state: 'approaching',
        climb: 0,
        hurt: false,
        carrying: false,
      },
    ];
    const b = structuredClone(a);
    for (const t of b.threats) t.state = 'at-wall';
    expect(kinds(a, b)).toEqual([['thief-at-wall', 'gate', null]]);
    const c = structuredClone(b);
    for (const t of c.threats) t.state = 'fled';
    expect(kinds(b, c)).toEqual([['thief-repelled', 'gate', null]]);
  });

  it('plays a watcher freezing, leaving, relief arriving, the bell, a newcomer and dawn', () => {
    const a = sampleNightWolf();
    const b = structuredClone(a);
    for (const p of b.people) if (p.id === 'samira') p.condition = 'frozen';
    expect(kinds(a, b)).toEqual([['freeze', 'mill', 'samira']]);
    const c = structuredClone(a);
    for (const p of c.people) if (p.id === 'samira') p.at = { kind: 'home' };
    expect(kinds(a, c)).toEqual([['leave-post', 'mill', 'samira']]);
    const d = structuredClone(c);
    for (const p of d.people) if (p.id === 'meryem') p.at = { kind: 'post', wall: 'mill', slot: 1 };
    expect(kinds(c, d)).toEqual([['relief', 'mill', 'meryem']]);
    const e = structuredClone(a);
    e.bell.swinging = true;
    expect(kinds(a, e)).toEqual([['bell', 'gate', null]]);
    const f = structuredClone(a);
    f.people.push({
      ...(a.people[0] as (typeof a.people)[number]),
      id: 'noor',
      name: 'Noor',
      at: { kind: 'village' },
      assigned: null,
    });
    expect(kinds(a, f)).toEqual([['arrival', 'gate', 'noor']]);
    const g = structuredClone(a);
    g.phase = 'dawn';
    expect(kinds(a, g)).toContainEqual(['dawn', null, null]);
  });

  it('does not call the walk up at dusk a relief, or the walk down at dawn a desertion', () => {
    const a = sampleDusk();
    for (const p of a.people) p.at = { kind: 'village' };
    expect(sceneEventsBetween(a, sampleDusk())).toEqual([]);
    const night = sampleNightWolf();
    const dawn = structuredClone(night);
    dawn.phase = 'dawn';
    dawn.threats = [];
    for (const p of dawn.people) p.at = { kind: 'village' };
    expect(sceneEventsBetween(night, dawn).map((e) => e.kind)).toEqual(['dawn']);
  });
});

it("draws the title as dusk with the lantern on the scout's side, and nothing of a night in progress", () => {
  const run = new WatchRun(7);
  run.input({ k: 'start' });
  for (const i of planInputs(run.state, 'matched', true)) run.input(i);
  run.input({ k: 'begin' });
  run.step();
  const frame = buildFrame(run.state, 0, false);
  frame.motion.push({ id: 9, section: 'west', pos: 0.5, foot: false });
  const title = titleSceneFrom(frame);
  expect(title.phase).toBe('dusk');
  expect(title.lantern).toEqual({ x: WALL_IDS.indexOf(frame.warned), lit: frame.warned });
  expect(title.tracks).toEqual([frame.warned]);
  expect(title.threats).toEqual([]);
  const posted = frame.watchers.filter((w) => w.posted).length;
  expect(posted).toBeGreaterThan(0);
  expect(title.people.filter((p) => p.at.kind === 'post')).toHaveLength(posted);
  expect(placeRibbons(layoutScene(390, 480), title)).toEqual([]);
});
