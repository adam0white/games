/** The phone call between Dilan and Halil: its rules, its words, and what it may read and write. */
import { describe, expect, it } from 'vitest';
import { callPicture } from '../src/campaign/call/pictures.ts';
import {
  accepts,
  apply,
  type Before,
  begin,
  CALL_IDS,
  type Call,
  did,
  ready,
  replay,
  type Tap,
} from '../src/campaign/call/rules.ts';
import { bothFinished, CALL_SAVE, FINISHED, loadCall, storeCall } from '../src/campaign/call/save.ts';
import { CALL_TEXT, lastLines, OPEN } from '../src/campaign/call/text.ts';
import { lines } from '../src/campaign/halil/lines.ts';
import { encode, HALIL_SAVE } from '../src/campaign/halil/save.ts';
import {
  accepts as halilAccepts,
  apply as halilApply,
  begin as halilBegin,
  type Input,
} from '../src/campaign/halil/view.ts';
import { resolveSpec } from '../src/ui/scene/data.ts';

const NEVER: Before = { owned: false, blamed: false, calls: 0, plain: false, call: false, door: false };
const ALWAYS: Before = { owned: true, blamed: false, calls: 4, plain: true, call: true, door: true };

/** Every call that can be played from every ending of the two stories. */
function* calls(): Generator<{ call: Call; taps: Tap[]; shown: string[] }> {
  for (let n = 0; n < 64; n++) {
    const bit = (i: number) => (n >> i) % 2 === 1;
    const before = {
      owned: bit(0),
      blamed: bit(1),
      calls: bit(2) ? 3 : 1,
      plain: bit(3),
      call: bit(4),
      door: bit(5),
    };
    const open: { call: Call; taps: Tap[]; shown: string[] }[] = [
      { call: begin(before), taps: [], shown: OPEN.filter((x) => x !== false) },
    ];
    for (let now = open.pop(); now; now = open.pop()) {
      const { call, taps, shown } = now;
      if (call.step.kind === 'last') {
        yield { call, taps, shown: [...shown, ...lastLines(call).filter((x) => x !== false)] };
        continue;
      }
      for (const tap of accepts(call)) {
        const next = apply(call, tap);
        const page: string[] = [];
        if (next.step.kind === 'card') {
          const t = CALL_TEXT[next.step.id];
          page.push(...t.scene(next).filter((x) => x !== false), t.pencil, t.yours);
          page.push(ready(before, next.step.id) ? t.ready : t.waiting);
        } else if (next.step.kind === 'after') {
          const t = CALL_TEXT[next.step.id];
          page.push(...t[next.did[next.step.id] ?? 'undone'](next).filter((x) => x !== false));
        }
        open.push({ call: next, taps: [...taps, tap], shown: [...shown, ...page] });
      }
    }
  }
}

const finishedMonth = (): Input[] => {
  let s = halilBegin();
  const inputs: Input[] = [];
  while (s.step.kind !== 'last') {
    const input = halilAccepts(s).includes('quiet') ? 'quiet' : 'go';
    s = halilApply(s, input);
    inputs.push(input);
  }
  return inputs;
};
function store(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

describe('the call', () => {
  it('allows two words, and does a ready thing without them', () => {
    const silent = (before: Before) =>
      replay(before, ['go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go']);
    expect(CALL_IDS.filter((id) => did(silent(NEVER), id))).toEqual([]);
    expect(CALL_IDS.filter((id) => did(silent(ALWAYS), id))).toEqual([...CALL_IDS]);
    const spoken = replay(NEVER, ['go', 'say', 'go', 'say', 'go']);
    expect(accepts(spoken)).toEqual(['quiet']);
    expect(() => apply(spoken, 'say')).toThrow();
  });

  it('keeps every version of itself to about two and a half minutes of reading', () => {
    let longest = 0;
    let count = 0;
    for (const { shown } of calls()) {
      count++;
      longest = Math.max(longest, shown.join(' ').split(/\s+/).length);
    }
    expect(count).toBeGreaterThan(500);
    console.info(`longest call: ${longest} words`);
    // At 250 words a minute, names and buttons included.
    expect(longest).toBeLessThanOrEqual(625);
  });

  it('never lets one page contradict another', () => {
    const endings = new Set<string>();
    for (const { call, shown } of calls()) {
      const all = shown.join('\n');
      // The parcel goes one way only, and Selin learns of it once.
      expect(all.includes('left-hand door opens'), all).toBe(did(call, 'stay'));
      expect(all.includes('tomorrow’s sheet for Ece')).toBe(!did(call, 'stay'));
      expect(all.includes('What form, Dad?') || all.includes('That’ll be the form.')).toBe(
        !did(call, 'true'),
      );
      expect(all.includes('To Selin. It has string on it.')).toBe(!did(call, 'ring'));
      expect(all).not.toMatch(/Istanbul|undefined|\bfasting|prayer|tablet/i);
      for (const line of lines(shown))
        if (line.kind === 'speech') expect(line.who).toMatch(/^(DILAN|HALIL|SELIN|ECE)(, on the phone)?$/);
      endings.add(`${did(call, 'true')}${did(call, 'stay')}`);
    }
    expect(endings.size).toBe(4);
  });

  it('is drawn with places and objects the scene knows', () => {
    for (const { taps, call } of calls())
      for (let n = 0; n <= taps.length; n++) {
        const spec = callPicture(replay(call.before, taps.slice(0, n)));
        const r = resolveSpec(spec);
        expect(r.place).toBe(spec.place);
        for (const [key, value] of Object.entries(spec.props ?? {})) expect(r.props[key], key).toBe(value);
      }
  }, 60_000);
});

describe('when it may ring', () => {
  const week = JSON.stringify({ owned: true, blamed: false, calls: 3 });
  it('waits for both stories to be finished on this device', () => {
    const month = finishedMonth();
    expect(bothFinished(store())).toBeNull();
    expect(bothFinished(store({ [FINISHED]: week }))).toBeNull();
    expect(bothFinished(store({ [HALIL_SAVE]: encode(month) }))).toBeNull();
    expect(bothFinished(store({ [FINISHED]: week, [HALIL_SAVE]: encode(month.slice(0, -1)) }))).toBeNull();
    expect(bothFinished(store({ [FINISHED]: 'broken', [HALIL_SAVE]: encode(month) }))).toBeNull();
    expect(bothFinished(store({ [FINISHED]: week, [HALIL_SAVE]: encode(month) }))).toMatchObject({
      owned: true,
      calls: 3,
    });
  });

  it('writes only its own save, and reads a damaged one as none', () => {
    const at = store({ [FINISHED]: week, [HALIL_SAVE]: encode(finishedMonth()) });
    const others = new Map(at.map);
    expect(storeCall(at, ALWAYS, ['go', 'say'])).toBe(true);
    expect(loadCall(at)?.call.step).toEqual({ kind: 'after', id: 'ring' });
    for (const [key, value] of others) expect(at.map.get(key)).toBe(value);
    expect([...at.map.keys()].filter((key) => !others.has(key))).toEqual([CALL_SAVE]);
    for (const raw of ['{', '{}', JSON.stringify({ format: 'murmur-call/1', before: ALWAYS, taps: ['say'] })])
      expect(loadCall(store({ [CALL_SAVE]: raw }))).toBeNull();
  });
});
