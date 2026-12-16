import { describe, expect, it } from 'vitest';
import { resolveSpec } from '../../ui/scene/data.ts';

import { afterPicture, cardPicture, eidPicture, eveningPicture, openingPicture } from './pictures.ts';
import { readyAlone } from './rules.ts';
import { accepts, apply, begin, type Story } from './view.ts';

/** Many different months: at every card one of the moves on offer is taken, in a fixed shuffled order. */
function* months(count: number): Generator<Story> {
  for (let seed = 1; seed <= count; seed++) {
    let x = seed * 7919;
    let s = begin();
    yield s;
    while (s.step.kind !== 'last') {
      const offered = accepts(s);
      x = (x * 1103515245 + 12345) % 2147483648;
      s = apply(s, offered[Math.floor(x / 65536) % offered.length] ?? 'go');
      yield s;
    }
  }
}

describe('the pictures', () => {
  it('show him ready exactly when he would do it without you', () => {
    const seen = new Set<string>();
    for (const s of months(400)) {
      if (s.step.kind !== 'card') continue;
      const ready = readyAlone(s.head, s.step.card);
      const p = cardPicture(s, s.step.card).props ?? {};
      expect(p.ready, s.step.card.id).toBe(ready);
      if (s.step.card.thread === 'call') expect(p.phone).toBe(ready ? 2 : 1);
      if (s.step.card.thread === 'table') expect(p.spot).toBe(ready ? 1 : 0);
      seen.add(`${s.step.card.id}:${ready}`);
    }
    // Enough months were walked to reach both poses wherever the rules allow both. From Ramadan 15 a card is asked
    // only while he waits, so each of those fourteen has one pose, and the clinic keeps its own.
    expect(seen.size).toBeGreaterThanOrEqual(28);
  });

  it('ask only for places and objects the scene knows', () => {
    for (const s of months(60)) {
      const step = s.step;
      const spec =
        step.kind === 'card'
          ? cardPicture(s, step.card)
          : step.kind === 'after'
            ? afterPicture(s, step.card).spec
            : step.kind === 'open'
              ? openingPicture(s, step.part)
              : step.kind === 'own'
                ? afterPicture(s, step.cards.at(-1)!).spec
                : step.kind === 'evening'
                  ? eveningPicture(s, step.part)
                  : step.kind === 'eid'
                    ? eidPicture(s, step.thread, s.eid[step.thread] ?? 'not')
                    : null;
      if (!spec) continue;
      const r = resolveSpec(spec);
      expect(r.place).toBe(spec.place);
      expect(r.people).toEqual(spec.people);
      for (const [key, value] of Object.entries(spec.props ?? {}))
        expect(r.props[key], `${spec.place} ${key}`).toBe(value);
    }
  });
});
