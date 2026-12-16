import { describe, expect, it } from 'vitest';
import {
  asks,
  CARD_RULES,
  type CardRule,
  canLearn,
  EID_THREADS,
  type Head,
  isDone,
  type Move,
  newDay,
  openingHead,
  ownOnEid,
  PARTS,
  play,
  readyAlone,
  wouldHear,
  wouldYield,
} from './rules.ts';

type Policy = (h: Head, c: CardRule, left: number, rnd: () => number) => Move;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function month(policy: Policy, rnd: () => number = () => 0) {
  let h = openingHead();
  const landed = [0, 0, 0, 0, 0];
  const made = [0, 0, 0, 0, 0];
  for (let part = 1; part <= PARTS; part++) {
    if (part > 1) h = newDay(h, part);
    const cards = CARD_RULES.filter((c) => c.part === part);
    cards.forEach((c, i) => {
      // A card that asks nothing passes by itself, as it does on the page.
      const move = asks(h, c) ? policy(h, c, cards.length - i, rnd) : 'quiet';
      const r = play(h, c, move);
      if (move !== 'quiet') {
        made[part - 1] = (made[part - 1] as number) + 1;
        if (isDone(r.outcome)) landed[part - 1] = (landed[part - 1] as number) + 1;
      }
      h = r.head;
    });
  }
  return { own: EID_THREADS.filter((t) => ownOnEid(h, t)).length, landed, made, head: h };
}

const quiet: Policy = () => 'quiet';
const tap: Policy = (h) => (h.words > 0 ? 'say' : 'quiet');
const evening: Policy = (h, _c, left) => (h.words >= left ? 'say' : 'quiet');
const reads: Policy = (h, c) => (readyAlone(h, c) ? 'quiet' : wouldHear(h, c) ? 'say' : 'quiet');
/** Reads him, and from Ramadan 15 leaves to him what he has already done when told. */
const leaves: Policy = (h, c) => (canLearn(h, c) ? 'quiet' : reads(h, c, 0, () => 0));
const coin: Policy = (h, _c, _l, rnd) => (h.words > 0 && rnd() < 0.5 ? 'say' : 'quiet');
/** One card in four the player does not read him and guesses instead. */
const careless: Policy = (h, c, left, rnd) => (rnd() < 0.25 ? coin(h, c, left, rnd) : reads(h, c, left, rnd));

const pairs = (r: { landed: number[]; made: number[] }) => r.landed.map((n, i) => `${n}/${r.made[i]}`);

// Measured again for rules h2. From Ramadan 15 a thing he has begun passes by itself, so it can no longer be spoken
// over, and leaving a thing to him teaches it. Speaking every time keeps him at three of the five.
describe('the numbers in the design', () => {
  it('always quiet: nothing is his own', () => {
    const r = month(quiet);
    expect(r.own).toBe(0);
    expect(r.made).toEqual([0, 0, 0, 0, 0]);
  });
  it('tap until out of words', () => {
    const r = month(tap);
    expect(r.own).toBe(3);
    expect(pairs(r)).toEqual(['3/5', '3/4', '3/3', '2/2', '1/1']);
  });
  it('insist once a day (on the first card), tap the rest', () => {
    const first: Policy = (h, c, left, rnd) => {
      const cards = CARD_RULES.filter((x) => x.part === c.part);
      return left === cards.length ? 'insist' : tap(h, c, left, rnd);
    };
    const r = month(first);
    expect(r.own).toBe(3);
    expect(pairs(r)).toEqual(['3/5', '3/4', '1/3', '0/2', '0/1']);
  });
  it('save words for the evening cards', () => {
    const r = month(evening);
    expect(r.own).toBe(5);
    expect(pairs(r)).toEqual(['3/5', '3/4', '2/2', '1/1', '0/0']);
  });
  it('says it whenever he would hear: every day goes well, and three of the five are his own', () => {
    const r = month(reads);
    expect(r.own).toBe(3);
    expect(pairs(r)).toEqual(['2/2', '2/2', '3/3', '2/2', '1/1']);
  });
  it('leaves the late ones to him: some days are missed, and all five are his own', () => {
    const r = month(leaves);
    expect(r.own).toBe(5);
    expect(pairs(r)).toEqual(['2/2', '2/2', '1/1', '0/0', '0/0']);
  });
  it('asks something on both sides on each late day for someone who speaks, and never asks what he has answered', () => {
    for (const policy of [reads, leaves, tap, coin]) {
      const seen: string[] = [];
      month((h, c, left, rnd) => {
        if (c.part >= 3 && c.id !== 'hl-3-walk') {
          expect(readyAlone(h, c), c.id).toBe(false);
          expect(h.words).toBeGreaterThan(0);
          seen.push(c.id);
        }
        return policy(h, c, left, rnd);
      }, rng(3));
      for (const part of policy === reads ? [3, 4, 5] : [3])
        expect(
          seen.some((id) => id.startsWith(`hl-${part}`)),
          `part ${part}`,
        ).toBe(true);
    }
  });

  const RUNS = 20_000;
  function average(policy: Policy, seed: number) {
    const rnd = rng(seed);
    const dist = [0, 0, 0, 0, 0, 0];
    const landed = [0, 0, 0, 0, 0];
    const made = [0, 0, 0, 0, 0];
    let own = 0;
    for (let i = 0; i < RUNS; i++) {
      const r = month(policy, rnd);
      own += r.own;
      dist[r.own] = (dist[r.own] as number) + 1;
      r.landed.forEach((n, d) => {
        landed[d] = (landed[d] as number) + n;
      });
      r.made.forEach((n, d) => {
        made[d] = (made[d] as number) + n;
      });
    }
    return {
      own: own / RUNS,
      dist: dist.map((n) => n / RUNS),
      landed: landed.map((n) => n / RUNS),
      made: made.map((n) => n / RUNS),
    };
  }
  const near = (got: number[], want: number[]) =>
    got.forEach((n, i) => {
      expect(Math.abs(n - (want[i] as number)), `${i}: ${n}`).toBeLessThanOrEqual(0.1);
    });

  it('coin flip, within 0.1', () => {
    const r = average(coin, 7);
    expect(Math.abs(r.own - 3.2)).toBeLessThanOrEqual(0.1);
    near(r.dist.slice(0, 5), [0.03, 0.08, 0.16, 0.28, 0.29]);
    near(r.landed, [1.5, 1.7, 1.6, 1.1, 0.7]);
    near(r.made, [2.5, 2.5, 1.8, 1.1, 0.7]);
  });
  it('reads the cues with one mistake in four cards, within 0.1', () => {
    const r = average(careless, 11);
    expect(Math.abs(r.own - 3.4)).toBeLessThanOrEqual(0.1);
    near(r.landed, [2.0, 2.0, 2.7, 1.7, 0.9]);
    near(r.made, [2.2, 2.1, 2.7, 1.7, 0.9]);
  });
});

/** Every head that any sequence of moves can produce, before each card. */
function reachable(visit: (h: Head, c: CardRule) => void): number {
  let level = new Map<string, Head>([[JSON.stringify(openingHead()), openingHead()]]);
  let seen = 0;
  CARD_RULES.forEach((c, i) => {
    const next = new Map<string, Head>();
    for (const h0 of level.values()) {
      const h = i > 0 && CARD_RULES[i - 1]?.part !== c.part ? newDay(h0, c.part) : h0;
      visit(h, c);
      seen++;
      for (const move of ['quiet', 'say', 'insist'] as const) {
        if (move !== 'quiet' && h.words === 0) continue;
        if (move === 'insist' && h.insisted) continue;
        const r = play(h, c, move);
        next.set(JSON.stringify(r.head), r.head);
      }
    }
    level = next;
  });
  return seen;
}

describe('what he shows is what he does', () => {
  it('the ready cue equals the quiet outcome on every reachable state', () => {
    const seen = reachable((h, c) => {
      expect(play(h, c, 'quiet').outcome === 'alone').toBe(readyAlone(h, c));
      if (h.words > 0) expect(play(h, c, 'say').outcome === 'said').toBe(wouldHear(h, c));
    });
    expect(seen).toBeGreaterThan(500);
  });
  it('an insist is never refused, so no card needs words for that', () => {
    reachable((h, c) => {
      if (h.words > 0 && !h.insisted) {
        expect(wouldYield(h, c)).toBe(true);
        expect(play(h, c, 'insist').outcome).toBe('insisted');
      }
    });
  });
  it('trust stays between 2 and 10 and words never go below zero', () => {
    reachable((h) => {
      expect(h.trust).toBeGreaterThanOrEqual(2);
      expect(h.trust).toBeLessThanOrEqual(10);
      expect(h.words).toBeGreaterThanOrEqual(0);
    });
  });
});
