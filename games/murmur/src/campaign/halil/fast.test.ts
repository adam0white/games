import { describe, expect, it } from 'vitest';
import { lunarLight, resolveSpec } from '../../ui/scene/data.ts';
import { renderView } from '../../ui/scene/render.ts';
import type { SceneSpec } from '../../ui/scene/types.ts';
import { clockOf } from './cards.ts';
import { isFasting } from './fast.ts';
import { afterPicture, cardPicture, eveningPicture, openingPicture } from './pictures.ts';
import { accepts, apply, begin, type Story } from './view.ts';

function pictureOf(s: Story): SceneSpec | null {
  const { step } = s;
  if (step.kind === 'card') return cardPicture(s, step.card);
  if (step.kind === 'after') return afterPicture(s, step.card).spec;
  if (step.kind === 'own') return afterPicture(s, step.cards.at(-1)!).spec;
  if (step.kind === 'open') return openingPicture(s, step.part);
  if (step.kind === 'evening') return eveningPicture(s, step.part);
  return null;
}
/** Every different picture of the fasting days, over many different months. */
function pictures(): Map<string, SceneSpec> {
  const seen = new Map<string, SceneSpec>();
  for (let seed = 1; seed <= 400; seed++) {
    let x = seed * 6089;
    let s = begin();
    while (s.step.kind !== 'last' && s.step.kind !== 'eid-open') {
      const spec = pictureOf(s);
      if (spec) seen.set(JSON.stringify(spec), spec);
      const offered = accepts(s);
      x = (x * 1103515245 + 12345) % 2147483648;
      s = apply(s, offered[Math.floor(x / 65536) % offered.length] ?? 'go');
    }
  }
  return seen;
}
const draw = (spec: SceneSpec) => renderView(resolveSpec(spec), 'ink', 't').html;
/** Written out here by hand, not read from the code under test: date, dawn call, sunset call. */
const DAYS: Record<number, [number, number]> = {
  1: [345, 1130],
  4: [340, 1133],
  15: [323, 660],
  26: [306, 1156],
  30: [300, 1160],
};

describe('the fast', () => {
  it('shows no food, full glass or steam from the dawn call to the sunset call', () => {
    let checked = 0;
    const wrong: string[] = [];
    for (const spec of pictures().values()) {
      const [dawn, sunset] = DAYS[spec.day] as [number, number];
      if (spec.minuteOfDay < dawn || spec.minuteOfDay >= sunset) continue;
      checked++;
      const html = draw(spec);
      if (/class="(food|steam)"|class="[^"]*\btea\b/.test(html))
        wrong.push(`Ramadan ${spec.day} ${clockOf(spec.minuteOfDay)} ${spec.place}`);
    }
    expect([...new Set(wrong)]).toEqual([]);
    expect(checked).toBeGreaterThan(30);
  });

  it('would catch a glass of tea', () => {
    const spec: SceneSpec = {
      place: 'hl-kitchen',
      day: 26,
      minuteOfDay: 13 * 60,
      props: { spot: 2, tea: true },
    };
    expect(draw(spec)).toContain('class="steam"');
    expect(draw(spec)).toContain('class="food"');
    expect(draw(spec)).toMatch(/class="[^"]*\btea\b/);
  });

  it('is stopped at eleven on Ramadan 15, and then there is one glass of water and no tea', () => {
    expect(isFasting(3, 659)).toBe(true);
    expect(isFasting(3, 661)).toBe(false);
    const afternoon = [...pictures().values()].filter(
      (p) => p.day === 15 && p.minuteOfDay >= 870 && p.minuteOfDay < 880,
    );
    expect(afternoon.length).toBeGreaterThan(2);
    for (const p of afternoon) expect(draw(p)).not.toContain('class="steam"');
  });
});

describe('the other things the words promise', () => {
  it('only men come out of the mosque on a Friday', () => {
    const friday = [...pictures().values()].filter((p) => p.place === 'hl-gate' && p.minuteOfDay < 1000);
    expect(friday.length).toBeGreaterThan(1);
    expect(draw({ ...(friday[0] as SceneSpec), props: { ...friday[0]?.props, men: false } })).toContain(
      'M-11,-96C-17,-70',
    );
    for (const p of friday) {
      expect(p.props?.men).toBe(true);
      // the long coat and covered hair of `passer(…, 'scarf')`
      expect(draw(p)).not.toContain('M-11,-96C-17,-70');
    }
  });

  it('a curtain he drew on the fourth night is still drawn when the phone rings', () => {
    const late = [...pictures().values()].filter((p) => p.day === 4 && p.minuteOfDay >= 21 * 60 + 30);
    expect(late.some((p) => p.props?.curtain === true && p.minuteOfDay === 21 * 60 + 40)).toBe(true);
    expect(late.some((p) => p.props?.curtain === false && p.minuteOfDay === 21 * 60 + 40)).toBe(true);
  });

  it('the moon is thin, then full, then thin, and keeps its own hours', () => {
    const lit = (phase = 0) => (1 - Math.cos(phase * 2 * Math.PI)) / 2;
    const young = lunarLight(21 * 60 + 15, 4);
    const full = lunarLight(4 * 60 + 45, 15);
    const old = lunarLight(4 * 60 + 35, 26);
    for (const l of [young, full, old]) expect(l.noMoon).toBe(false);
    expect(lit(young.phaseOfMoon)).toBeLessThan(0.25);
    expect(lit(full.phaseOfMoon)).toBeGreaterThan(0.95);
    expect(lit(old.phaseOfMoon)).toBeLessThan(0.3);
    // An old moon rises before dawn, and there is none in the evening.
    expect(lunarLight(21 * 60 + 40, 26).noMoon).toBe(true);
    expect(lunarLight(4 * 60 + 30, 30).noMoon).toBe(true);
  });
});
