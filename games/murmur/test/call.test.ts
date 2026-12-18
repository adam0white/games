/** The phone call between Dilan and Halil: its rules, its words, and what it may read and write. */
import { describe, expect, it, vi } from 'vitest';
import { declaredLabel } from '../../../lab/apps/site/src/lab/games.ts';
import { callPicture } from '../src/campaign/call/pictures.ts';
import {
  accepts,
  apply,
  type Before,
  begin,
  CALL_IDS,
  CALL_VARIANT,
  type Call,
  callScreen,
  did,
  MIDDLING,
  opposite,
  ready,
  replay,
  type Tap,
} from '../src/campaign/call/rules.ts';
import { bothFinished, CALL_SAVE, FINISHED, loadCall, storeCall } from '../src/campaign/call/save.ts';
import { callScript, lastLines } from '../src/campaign/call/text.ts';
import { lines } from '../src/campaign/halil/lines.ts';
import { monthRun, monthScreen } from '../src/campaign/halil/record.ts';
import { encode, HALIL_SAVE } from '../src/campaign/halil/save.ts';
import {
  accepts as halilAccepts,
  apply as halilApply,
  begin as halilBegin,
  type Input,
  replay as replayMonth,
} from '../src/campaign/halil/view.ts';
import { callAtAddress } from '../src/ui/call-address.ts';
import { resolveSpec } from '../src/ui/scene/data.ts';

const NEVER: Before = { owned: false, blamed: false, calls: 0, plain: false, call: false, door: false };
const ALWAYS: Before = { owned: true, blamed: false, calls: 4, plain: true, call: true, door: true };

/** Every call that can be played from every ending of the two stories. */
function* calls(
  variant: Parameters<typeof callScript>[0] = CALL_VARIANT,
): Generator<{ call: Call; taps: Tap[]; shown: string[] }> {
  const script = callScript(variant);
  for (let n = 0; n < 256; n++) {
    const bit = (i: number) => (n >> i) % 2 === 1;
    const before = {
      owned: bit(0),
      blamed: bit(1),
      calls: bit(2) ? 3 : 0,
      plain: bit(3),
      call: bit(4),
      door: bit(5),
      table: bit(6),
      spokeUp: bit(7),
    };
    if (before.owned && before.blamed) continue;
    const open: { call: Call; taps: Tap[]; shown: string[] }[] = [
      { call: begin(before), taps: [], shown: script.open.filter((x) => x !== false) },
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
          const t = script.cards[next.step.id];
          page.push(...t.scene(next).filter((x) => x !== false), t.pencil, t.yours);
          page.push(ready(before, next.step.id) ? t.ready : t.waiting);
        } else if (next.step.kind === 'after') {
          const t = script.cards[next.step.id];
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

  it('takes the same silent taps with either set of reading facts', () => {
    const taps = ['go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go'] as const;
    const first = replay(MIDDLING, taps);
    const second = replay(opposite(MIDDLING), taps);
    expect(first).toMatchObject({ step: { kind: 'last' }, words: 2, did: { ring: 'alone' } });
    expect(second).toMatchObject({ step: { kind: 'last' }, words: 2, did: { ring: 'undone' } });
  });

  it.each(['delivery', 'collection'] as const)('keeps %s within a few minutes', (variant) => {
    let longest = 0;
    let count = 0;
    for (const { shown } of calls(variant)) {
      count++;
      longest = Math.max(longest, shown.join(' ').split(/\s+/).length);
    }
    expect(count).toBe(2112);
    console.info(`longest ${variant} call: ${longest} words`);
    expect(longest).toBeLessThanOrEqual(625);
  });

  it.each(['delivery', 'collection'] as const)('honours both stories and the choices in %s', (variant) => {
    const endings = new Set<string>();
    for (const { call, shown } of calls(variant)) {
      const all = shown.join('\n');
      expect(all.includes('Half an hour later Halil calls')).toBe(!did(call, 'ring'));
      expect(all.includes('Halil pulls out a chair. He sits before he picks up the phone.')).toBe(
        call.before.table,
      );
      expect(all.includes('On the way home Dilan rings Mum.')).toBe(call.before.calls >= 3);
      expect(all.includes('At work she tells the supervisor')).toBe(
        !call.before.owned && call.before.spokeUp,
      );
      if (variant === 'delivery') {
        expect(all.includes('Dad, you can just ring.')).toBe(!did(call, 'true'));
        expect(all.includes('seventeen on the receipt')).toBe(did(call, 'true'));
        expect(all.includes('She leaves his number on the desk')).toBe(!did(call, 'stay'));
      } else {
        expect(all.includes('She’s bringing it back to me.')).toBe(did(call, 'true'));
        expect(all.includes('I heard you.')).toBe(!did(call, 'stay'));
      }
      expect(all).not.toMatch(/undefined|\bfasting|prayer|tablet/i);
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
    expect(storeCall(at, 'delivery', ALWAYS, ['go', 'say'])).toBe(true);
    expect(loadCall(at)?.call.step).toEqual({ kind: 'after', id: 'ring' });
    for (const [key, value] of others) expect(at.map.get(key)).toBe(value);
    expect([...at.map.keys()].filter((key) => !others.has(key))).toEqual([CALL_SAVE]);
    for (const raw of [
      '{',
      '{}',
      JSON.stringify({ format: 'murmur-call/1', taps: ['go'] }),
      JSON.stringify({ format: 'murmur-call/1', before: { ...ALWAYS, calls: -1 }, taps: ['go'] }),
      JSON.stringify({ format: 'murmur-call/1', before: ALWAYS, taps: ['say'] }),
      JSON.stringify({ format: 'murmur-call/1', variant: 'unknown', before: ALWAYS, taps: ['go'] }),
    ])
      expect(loadCall(store({ [CALL_SAVE]: raw }))).toBeNull();
  });

  it('preserves a finished legacy delivery when collection is opened and keeps both places on return', () => {
    const taps = ['go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go'] as const;
    const at = store({ [CALL_SAVE]: JSON.stringify({ format: 'murmur-call/1', before: ALWAYS, taps }) });
    expect(loadCall(at, 'collection')).toBeNull();
    expect(loadCall(at)).toMatchObject({ variant: 'delivery', call: { step: { kind: 'last' } } });
    expect(storeCall(at, 'collection', NEVER, ['go', 'say'])).toBe(true);
    expect(loadCall(at)).toMatchObject({
      variant: 'collection',
      call: { step: { kind: 'after', id: 'ring' }, words: 1 },
    });
    expect(loadCall(at, 'delivery')).toMatchObject({
      before: ALWAYS,
      taps,
      call: { step: { kind: 'last' } },
    });
    expect(storeCall(at, 'delivery', ALWAYS, taps)).toBe(true);
    expect(loadCall(at)?.variant).toBe('delivery');
    expect(loadCall(at, 'collection')).toMatchObject({ before: NEVER, taps: ['go', 'say'] });
  });

  it('accepts either script link, defaults at the plain call link, and does not write on address lookup', () => {
    const at = store();
    const address = (search: string) => {
      vi.stubGlobal('location', { search });
      return callAtAddress();
    };
    vi.stubGlobal('localStorage', at);
    try {
      expect(address('?call=collection')).toBeNull();
      expect(address('?with=call')).toEqual({ keep: null, before: MIDDLING, variant: CALL_VARIANT });
      expect(address('?with=call&call=unknown')?.variant).toBe(CALL_VARIANT);
      expect(address('?with=call&call=delivery')?.variant).toBe('delivery');
      expect(address('?with=call&call=collection')?.variant).toBe('collection');
      expect(at.map.size).toBe(0);
      storeCall(at, 'collection', NEVER, ['go']);
      const prior = at.map.get(CALL_SAVE);
      expect(address('?with=call')).toEqual({ keep: at, before: NEVER, variant: CALL_VARIANT });
      expect(address('?with=call&call=collection')).toEqual({
        keep: at,
        before: NEVER,
        variant: 'collection',
      });
      expect(at.map.get(CALL_SAVE)).toBe(prior);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

it('sends only the month inputs and a compact outcome summary, under registered screen names', () => {
  const inputs = finishedMonth();
  const month = replayMonth(inputs);
  const saved = monthRun(month, inputs);
  expect(Object.keys(saved).sort()).toEqual(['game', 'inputs', 'seed', 'summary', 'version']);
  expect(saved.inputs).toEqual(inputs);
  expect(saved.summary).toEqual({
    day: 0,
    phase: 'last',
    eid: { call: 'not', plain: 'not', door: 'not', table: 'not', walk: 'not' },
    eidWordUsed: false,
    outcomes: Object.fromEntries(Object.entries(month.did).map(([id, entry]) => [id, entry.outcome])),
  });
  expect(JSON.stringify(saved).length).toBeLessThan(3000);
  const registered = (name: string) => expect(declaredLabel('murmur', 'scr', name)).toBe(name);
  for (let n = 0; n <= inputs.length; n++) registered(monthScreen(replayMonth(inputs.slice(0, n)).step));
  for (const variant of ['delivery', 'collection'] as const) {
    expect(callScreen(variant, { kind: 'card', id: 'ring' })).toBe(`call (${variant}): ring`);
    for (const { taps, call } of calls(variant))
      for (let n = 0; n <= taps.length; n++)
        registered(callScreen(variant, replay(call.before, taps.slice(0, n)).step));
  }
  expect(declaredLabel('murmur', 'scr', 'halil: player note')).toBeUndefined();
});
