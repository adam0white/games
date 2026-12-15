import { describe, expect, it } from 'vitest';
import { layoutScene } from './layout.ts';
import { EFFECT_SECONDS, newModel, overlays, retarget, sprites, step } from './model.ts';
import { SAMPLE_NIGHT_SECONDS, SAMPLE_SCENES, sampleNight, sampleNightAt } from './sample.ts';
import { EVENT_SOUND, windLevel } from './sound.ts';
import { SCENE_EVENTS, WEATHERS } from './types.ts';

describe('the sample night', () => {
  it('runs three minutes, in order, and plays every kind of moment', () => {
    const steps = sampleNight();
    expect(SAMPLE_NIGHT_SECONDS).toBe(180);
    for (const [i, s] of steps.entries()) {
      expect(s.at).toBeLessThanOrEqual(SAMPLE_NIGHT_SECONDS);
      if (i > 0) expect(s.at).toBeGreaterThanOrEqual(steps[i - 1]?.at ?? 0);
    }
    const played = new Set(steps.map((s) => s.event?.kind).filter(Boolean));
    for (const kind of SCENE_EVENTS) expect(played.has(kind), kind).toBe(true);
  });

  it('starts at dusk with a full store and ends at dawn with sacks gone and a strand parted', () => {
    const start = sampleNightAt(0);
    const end = sampleNightAt(SAMPLE_NIGHT_SECONDS);
    expect(start.phase).toBe('dusk');
    expect(end.phase).toBe('dawn');
    expect(end.grain.sacks).toBeLessThan(start.grain.sacks);
    expect(end.bell.strands).toBeLessThan(start.bell.strands);
    expect(end.walls.find((w) => w.id === 'east')?.breached).toBe(true);
    expect(end.people.find((p) => p.id === 'kian')?.at.kind).toBe('home');
  });

  it('every event names a person who exists when it plays', () => {
    const steps = sampleNight();
    for (const s of steps) {
      if (!s.event?.who) continue;
      expect(
        sampleNightAt(s.at, steps).people.some((p) => p.id === s.event?.who),
        `${s.at} ${s.event.who}`,
      ).toBe(true);
    }
  });
});

describe('the moving model', () => {
  it('shows a dawn sky as soon as the scripted night reaches dawn', () => {
    const l = layoutScene(390, 354);
    const m = newModel(l, sampleNightAt(174));
    expect(m.tone.night).toBeGreaterThan(m.tone.dawn);

    m.s = sampleNightAt(175);
    retarget(m);

    expect(m.tone.dawn).toBeGreaterThan(m.tone.night);
    const dawn = m.tone.dawn;
    step(m, 0.5);
    expect(m.tone.dawn).toBeGreaterThan(dawn);
  });

  it('keeps the breach pulse inside its wall lane', () => {
    const l = layoutScene(390, 354);
    const m = newModel(l, SAMPLE_SCENES.dusk());
    m.effects.push({ kind: 'breach', where: 'east', who: null, t0: 0, dur: EFFECT_SECONDS.breach });
    step(m, EFFECT_SECONDS.breach * 0.3);

    const { rings } = overlays(m);
    expect(rings.length).toBeGreaterThan(0);
    for (const ring of rings) expect(ring.r).toBeLessThan(l.laneW / 2);
  });

  it('walks a figure from the wall to their house instead of jumping', () => {
    const l = layoutScene(390, 354);
    const m = newModel(l, SAMPLE_SCENES.wolf());
    const before = { ...(m.actors.get('samira') ?? { x: 0, y: 0 }) };
    expect(before.y).toBe(l.yWallTop);
    const next = SAMPLE_SCENES.wolf();
    for (const p of next.people) if (p.id === 'samira') p.at = { kind: 'home' };
    m.s = next;
    retarget(m);
    step(m, 0.5);
    const mid = m.actors.get('samira');
    expect(mid?.moving).toBe(true);
    expect(mid?.y).toBeGreaterThan(before.y);
    expect(mid?.y).toBeLessThan(l.yHouse);
    for (let i = 0; i < 40; i++) step(m, 0.1);
    expect(m.actors.get('samira')?.moving).toBe(false);
    expect(m.actors.get('samira')?.y).toBe(l.yHouse);
  });

  it('under reduced motion puts everything in place at once', () => {
    const l = layoutScene(390, 354);
    const m = newModel(l, SAMPLE_SCENES.wolf());
    m.still = true;
    const next = SAMPLE_SCENES.wolf();
    for (const p of next.people) if (p.id === 'samira') p.at = { kind: 'home' };
    m.s = next;
    retarget(m);
    expect(m.actors.get('samira')?.y).toBe(l.yHouse);
  });

  it('draws a breach as a wolf inside the village, and every moment with finite numbers', () => {
    const l = layoutScene(320, 240);
    for (const kind of SCENE_EVENTS) {
      const m = newModel(l, SAMPLE_SCENES.trouble());
      m.effects.push({ kind, where: 'east', who: 'tamar', t0: 0, dur: EFFECT_SECONDS[kind] });
      for (const at of [0.05, 0.3, 0.5, 0.7, 0.95]) {
        m.t = EFFECT_SECONDS[kind] * at;
        const sp = sprites(m);
        const o = overlays(m);
        for (const s of sp)
          for (const v of [s.x, s.y, s.size, s.alpha]) expect(Number.isFinite(v), kind).toBe(true);
        for (const r of o.rings)
          for (const v of [r.x, r.y, r.r, r.alpha]) expect(Number.isFinite(v), kind).toBe(true);
        if (kind === 'breach') expect(sp.some((s) => s.kind === 'wolf' && s.layer === 'front')).toBe(true);
        if (kind === 'grain-taken' && at === 0.5) expect(o.sacks.length).toBeGreaterThan(0);
        if (kind === 'bell') expect(o.rings.length).toBeGreaterThan(0);
      }
      step(m, EFFECT_SECONDS[kind]);
      expect(m.effects).toHaveLength(0);
    }
  });

  it('shows a threat at the wall where no figure hides it', () => {
    const l = layoutScene(320, 240);
    const m = newModel(l, SAMPLE_SCENES.trouble());
    const thief = sprites(m).find((s) => s.kind === 'thief');
    expect(thief).toBeDefined();
    for (const a of m.actors.values())
      if (a.y === l.yWallTop && thief) expect(Math.abs(a.x - thief.x)).toBeGreaterThan(l.figH * 0.3);
  });
});

describe('sound, the pure part', () => {
  it('has a decision for every moment and louder wind in worse weather', () => {
    for (const kind of SCENE_EVENTS) expect(kind in EVENT_SOUND).toBe(true);
    expect(EVENT_SOUND.breach).toBe('breach');
    expect(EVENT_SOUND['wolf-turned']).toBe('warm');
    const levels = WEATHERS.map((w) => windLevel(w, true));
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    expect(windLevel('storm', false)).toBeLessThan(windLevel('storm', true));
  });
});
