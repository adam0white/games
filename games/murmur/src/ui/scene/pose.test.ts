import { describe, expect, it } from 'vitest';
import { lightAt, lunarLight, resolveSpec } from './data.ts';
import { actPlan, basePose, jointTransforms, type Pose, pace, type Stance } from './pose.ts';
import { renderView } from './render.ts';
import { ACT_KINDS, PLACES } from './types.ts';

const STANCES: Stance[] = ['stand', 'sit', 'bed', 'lie'];
const calm = { tired: 0, tense: 0 };
const keys = Object.keys(basePose('stand', calm)) as (keyof Pose)[];
/** How far apart two poses are, in degrees and scene units, over the joints that show. */
const distance = (a: Pose, b: Pose) =>
  keys.reduce((sum, k) => sum + Math.abs(a[k] - b[k]) * (k === 'turn' || k === 'face' ? 40 : 1), 0);

describe('resting posture', () => {
  it('slumps when tired and lifts when tense', () => {
    const rested = basePose('stand', calm);
    const tired = basePose('stand', { tired: 1, tense: 0 });
    const tense = basePose('stand', { tired: 0, tense: 1 });
    expect(tired.lean).toBeGreaterThan(rested.lean + 5);
    expect(tired.head).toBeGreaterThan(rested.head + 8);
    expect(tense.eF).toBeGreaterThan(rested.eF + 15);
    expect(tense.head).toBeLessThan(rested.head);
  });

  it('moves slower when tired and quicker when tense', () => {
    expect(pace({ tired: 1, tense: 0 })).toBeGreaterThan(pace(calm));
    expect(pace({ tired: 0, tense: 1 })).toBeLessThan(pace(calm));
    expect(pace({ tired: 9, tense: -4 })).toBeLessThanOrEqual(1.7);
  });

  it('names a transform for every joint', () => {
    const t = jointTransforms(basePose('sit', calm));
    for (const j of [
      'flip',
      'move',
      'pelvis',
      'torso',
      'head',
      'armF',
      'elbF',
      'armB',
      'elbB',
      'legF',
      'kneeF',
      'legB',
      'kneeB',
    ])
      expect(t[j], j).toMatch(/^(rotate|translate|scaleX)\(/);
    expect(Object.values(t).join(' ')).not.toMatch(/NaN|undefined/);
  });
});

describe.each(STANCES)('acts while she is in stance "%s"', (stance) => {
  const base = basePose(stance, calm, 34);

  it.each(ACT_KINDS)('%s is a finite, ordered run of frames lasting about a second', (kind) => {
    const plan = actPlan(kind, base, stance);
    expect(plan.duration).toBeGreaterThanOrEqual(800);
    expect(plan.duration).toBeLessThanOrEqual(1600);
    expect(plan.frames[0]?.at).toBe(0);
    expect(plan.frames[0]?.pose).toEqual(base);
    expect(plan.frames.at(-1)?.at).toBe(1);
    let last = -1;
    for (const f of plan.frames) {
      expect(f.at).toBeGreaterThan(last);
      last = f.at;
      for (const k of keys) expect(Number.isFinite(f.pose[k]), `${kind} ${k}`).toBe(true);
    }
  });

  it('ends every kind in a different silhouette, none of them the resting one', () => {
    const ends = ACT_KINDS.map(
      (kind) => [kind, actPlan(kind, base, stance).frames.at(-1)?.pose as Pose] as const,
    );
    for (const [kind, pose] of ends) expect(distance(pose, base), `${kind} vs rest`).toBeGreaterThan(30);
    for (const [a, pa] of ends)
      for (const [b, pb] of ends) if (a < b) expect(distance(pa, pb), `${a} vs ${b}`).toBeGreaterThan(40);
  });
});

describe('a step toward or away', () => {
  const base = basePose('stand', calm);
  const end = (kind: (typeof ACT_KINDS)[number], stance: Stance = 'stand') =>
    actPlan(kind, basePose(stance, calm, 34), stance).frames.at(-1)?.pose as Pose;

  it('steps toward it when she agrees or gives in, and away when she refuses or puts it off', () => {
    expect(end('agree').dx).toBeGreaterThan(15);
    expect(end('insisted').dx).toBeGreaterThan(10);
    expect(end('insisted').dx).toBeLessThan(end('agree').dx);
    expect(end('refuse').dx).toBeLessThan(-8);
    expect(end('later').dx).toBeLessThan(0);
    expect(end('timeout').dx).toBe(base.dx);
  });

  it('turns round to go her own way, and only then', () => {
    for (const kind of ACT_KINDS) expect(end(kind).face).toBe(kind === 'own' ? -1 : 1);
  });

  it('keeps her seat when she is sitting or in bed', () => {
    for (const stance of ['sit', 'bed', 'lie'] as const)
      for (const kind of ACT_KINDS) {
        expect(end(kind, stance).dx).toBe(0);
        expect(end(kind, stance).face).toBe(1);
      }
  });

  it('sits up to agree in bed and sinks back to refuse', () => {
    const lying = basePose('lie', calm, 30);
    expect(end('agree', 'lie').lean).toBeGreaterThan(lying.lean + 40);
    expect(end('refuse', 'lie').lean).toBeLessThan(lying.lean);
  });

  it('droops only when she was made to', () => {
    expect(end('insisted').head).toBeGreaterThan(end('agree').head + 10);
    expect(end('insisted').lean).toBeGreaterThan(end('agree').lean);
  });
});

describe('every place draws in both looks at every time of day', () => {
  const cases = PLACES.flatMap((place) =>
    (['ink', 'lamp'] as const).flatMap((look) =>
      [400, 760, 1090, 1290].map((t) => [place, look, t] as const),
    ),
  );
  it.each(cases)('%s %s at minute %i', (place, look, t) => {
    const spec = resolveSpec({
      place,
      minuteOfDay: t,
      day: 1,
      people: ['aylin', 'ece', 'murat'],
      mood: { tired: 0.5, tense: 0.7 },
    });
    const view = renderView(spec, look, 'test');
    expect(view.html).not.toMatch(/NaN|undefined|\[object/);
    expect(view.html.startsWith('<div class="scn-view')).toBe(true);
    const lead = place.startsWith('hl-') ? 'halil' : 'dilan';
    expect(view.figures.filter((f) => f.who === lead)).toHaveLength(1);
    expect(view.focus).toBeGreaterThan(200);
    expect(view.focus).toBeLessThan(1400);
    // Halil's month follows the moon; Dilan's week keeps the plain crescent.
    expect(view.light).toEqual(lead === 'halil' ? lunarLight(t, 1) : lightAt(t));
    // Decorative: nothing in it can take focus or be read out.
    expect(view.html).not.toMatch(/<(a|button|input|text|title)[\s>]/);
    for (const svg of view.html.match(/<svg [^>]*>/g) ?? []) expect(svg).toContain('aria-hidden="true"');
  });

  it('gives each view its own ids', () => {
    const spec = resolveSpec({ place: 'bus', minuteOfDay: 1090, day: 1 });
    const ids = [...renderView(spec, 'lamp', 'one').html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id?.startsWith('one-'))).toBe(true);
  });
});
