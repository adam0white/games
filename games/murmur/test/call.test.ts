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
  CALL_VARIANTS,
  type Call,
  callScreen,
  did,
  MIDDLING,
  type Outcome,
  opposite,
  ready,
  replay,
  type Tap,
} from '../src/campaign/call/rules.ts';
import {
  bothFinished,
  CALL_SAVE,
  FINISHED,
  hasPlayedCall,
  loadCall,
  storeCall,
} from '../src/campaign/call/save.ts';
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
      { call: begin(before), taps: [], shown: [...script.open] },
    ];
    for (let now = open.pop(); now; now = open.pop()) {
      const { call, taps, shown } = now;
      if (call.step.kind === 'last') {
        yield { call, taps, shown: [...shown, ...lastLines(variant, call).filter((x) => x !== false)] };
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

  it.each([MIDDLING, opposite(MIDDLING)])(
    'reads all 81 combined scripts with $calls calls to Mum',
    (before) => {
      // Exercise the writing even where the two words and this record rule out a combination in play.
      const outcomes: Outcome[] = ['said', 'alone', 'undone'];
      const paths = CALL_IDS.reduce<Outcome[][]>(
        (paths) => paths.flatMap((path) => outcomes.map((outcome) => [...path, outcome])),
        [[]],
      );
      expect(paths).toHaveLength(81);
      const { open, cards } = callScript('combined');
      for (const path of paths) {
        let call = begin(before);
        let previous: string[] = [];
        let given = false;
        const page = (raw: readonly (string | false)[]) => {
          const where = `${path.join('/')} ${callScreen('combined', call.step)}`;
          const shown = lines(raw).map((line) => line.text.trim());
          expect(shown.length, where).toBeGreaterThan(0);
          expect(shown, where).not.toContain('');
          expect(shown.join(' '), where).not.toMatch(/false|undefined/i);
          expect(
            shown.filter((line) => previous.includes(line)),
            where,
          ).toEqual([]);
          previous = shown;
          for (const line of raw) {
            if (!line) continue;
            if (call.step.kind === 'after' && call.step.id === 'true') {
              if (line.startsWith('SELIN: Seventeen.') || line.startsWith('She gives him the number.'))
                given = true;
            }
            if (!given) expect(line, where).not.toMatch(/\b(?:seventeen|17)\b/i);
          }
        };
        page(open);
        for (const outcome of path) {
          call = apply(call, 'go');
          if (call.step.kind !== 'card') throw Error('Expected a choice');
          const { id } = call.step;
          const t = cards[id];
          page([...t.scene(call), t.pencil, ready(before, id) ? t.ready : t.waiting, t.yours]);
          call = { ...call, step: { kind: 'after', id }, did: { ...call.did, [id]: outcome } };
          page(t[outcome](call));
        }
        call = apply(call, 'go');
        page(lastLines('combined', call));
        expect(given).toBe(true);
      }
    },
  );

  it.each(CALL_VARIANTS)('keeps %s within a few minutes', (variant) => {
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

  it.each(CALL_VARIANTS)('honours both stories and the choices in %s', (variant) => {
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
      const blamed = !call.before.owned && !call.before.spokeUp && call.before.blamed;
      const signed = variant !== 'delivery' && call.did.ring === 'said';
      expect(all.includes('She signs the correction and dials the sender.')).toBe(signed);
      expect(all.includes('At work she puts the signed correction beside Ece’s sheet.')).toBe(
        blamed && signed,
      );
      expect(all.includes('Her own correction is still unsigned.')).toBe(blamed && !signed);
      if (variant === 'delivery') {
        expect(all.includes('She leaves his number on the desk')).toBe(!did(call, 'stay'));
        expect(all.includes('I’ve been ringing Mum.')).toBe(
          call.did.stay === 'said' && call.before.calls >= 3,
        );
      } else {
        expect(all.includes('That tick is mine. I’ll ring him.')).toBe(call.did.ring === 'alone');
        expect(all.includes('I can wait while you get a chair.')).toBe(call.did.stay === 'said');
        expect(all.includes('Finishes her tea, usually.')).toBe(call.did.stay === 'alone');
        expect(all.includes('I do this with Mum sometimes.')).toBe(
          call.did.stay === 'alone' && call.before.calls >= 3,
        );
        expect(all.includes('Mum sometimes rings and leaves the phone on.')).toBe(
          call.did.stay === 'alone' && call.before.calls < 3,
        );
        expect(all.includes('I heard you.')).toBe(!did(call, 'stay'));
      }
      expect(all.includes('he hears the radio in her kitchen. A man says it’ll rain after four.')).toBe(
        variant === 'combined' && did(call, 'true'),
      );
      if (variant === 'combined') {
        expect(all).toContain('It’s quiet in here without the radio.');
        expect(all.includes('HALIL: In pen?\nDILAN: Yes.')).toBe(call.did.stay === 'said');
        expect(all.includes('DILAN: Seventeen.')).toBe(call.did.stay === 'said');
        expect(all).not.toMatch(/caretaker/i);
        expect(
          all.includes('I want to hear it in your kitchen.\nSELIN: Yes.\nShe gives him the number.'),
        ).toBe(did(call, 'true'));
        expect(all.includes('I keep coming in and thinking I can hear it.')).toBe(call.did.true === 'alone');
      }
      if (variant !== 'collection') {
        expect(all.includes('Dad, you can just ring.')).toBe(!did(call, 'true'));
        expect(all.includes('seventeen on the receipt')).toBe(did(call, 'true'));
        expect(all).not.toMatch(/ring(?:ing)? (?:my )?mum from the bus/i);
      } else {
        expect(all).not.toMatch(/seventeen/i);
        expect(all.includes('She’s bringing it back to me.')).toBe(did(call, 'true'));
      }
      expect(all).not.toMatch(/undefined|\bfasting|prayer|tablet/i);
      for (const line of lines(shown))
        if (line.kind === 'speech') expect(line.who).toMatch(/^(DILAN|HALIL|SELIN|ECE)(, on the phone)?$/);
      endings.add(`${did(call, 'true')}${did(call, 'stay')}`);
    }
    expect(endings.size).toBe(4);
  });

  it('leaves Dilan alone when she dials in the default call', () => {
    const call = replay(MIDDLING, ['go', 'quiet']);
    expect(callPicture(call).people).toEqual([]);
    const result = callScript(CALL_VARIANT).cards.ring.alone(call).join(' ');
    expect(result).toContain('She dials');
    expect(result).not.toContain('Ece');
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
    expect(hasPlayedCall(at)).toBe(true);
    for (const [key, value] of others) expect(at.map.get(key)).toBe(value);
    expect([...at.map.keys()].filter((key) => !others.has(key))).toEqual([CALL_SAVE.delivery]);
    const record = { format: 'murmur-call/2', variant: 'delivery', before: ALWAYS, taps: ['go'], savedAt: 0 };
    for (const raw of [
      '{',
      '{}',
      JSON.stringify({ ...record, format: 'murmur-call/1' }),
      JSON.stringify({ ...record, before: undefined }),
      JSON.stringify({ ...record, before: { ...ALWAYS, calls: -1 } }),
      JSON.stringify({ ...record, taps: ['say'] }),
      JSON.stringify({ ...record, variant: 'collection' }),
      JSON.stringify({ ...record, savedAt: -1 }),
    ])
      expect(loadCall(store({ [CALL_SAVE.delivery]: raw }))).toBeNull();
  });

  it('recognizes an old save on the title without replaying its taps or carrying over its facts', () => {
    const legacy = JSON.stringify({
      format: 'murmur-call/1',
      before: { ...NEVER, calls: 3 },
      taps: ['go', 'quiet'],
    });
    const at = store({ 'murmur-call-v1': legacy });
    expect(hasPlayedCall(store())).toBe(false);
    expect(hasPlayedCall(at)).toBe(true);
    expect(loadCall(at, 'collection')).toBeNull();
    expect(loadCall(at, 'delivery')).toBeNull();
    expect(loadCall(at)).toBeNull();
    expect(storeCall(at, 'delivery', ALWAYS, [])).toBe(true);
    expect(at.map.get('murmur-call-v1')).toBe(legacy);
    expect(loadCall(at, 'delivery')).toMatchObject({
      before: ALWAYS,
      taps: [],
      call: { step: { kind: 'open' } },
    });
  });

  it('keeps both places when another script and an old tab write during a delivery write', () => {
    const at = store();
    const getItem = vi.fn(at.getItem);
    const now = vi.spyOn(Date, 'now').mockReturnValueOnce(100).mockReturnValueOnce(101);
    try {
      expect(
        storeCall(
          {
            getItem,
            setItem(key, value) {
              expect(storeCall(at, 'collection', NEVER, ['go', 'say'])).toBe(true);
              at.setItem(
                'murmur-call-v1',
                JSON.stringify({ format: 'murmur-call/1', before: NEVER, taps: [] }),
              );
              at.setItem(key, value);
            },
          },
          'delivery',
          ALWAYS,
          ['go'],
        ),
      ).toBe(true);
    } finally {
      now.mockRestore();
    }
    expect(getItem).not.toHaveBeenCalled();
    expect(loadCall(at)?.variant).toBe('collection');
    expect(loadCall(at, 'collection')).toMatchObject({ before: NEVER, taps: ['go', 'say'] });
    expect(loadCall(at, 'delivery')).toMatchObject({ before: ALWAYS, taps: ['go'] });
  });

  it.each(CALL_VARIANTS)('resumes an existing %s save midway and at the end', (variant) => {
    const taps = ['go', 'say', 'go', 'quiet', 'go', 'say', 'go', 'quiet', 'go'];
    const at = store();
    const key = `murmur-call-${variant}-v2`;
    const saved = { format: 'murmur-call/2', variant, before: NEVER, savedAt: 1 };
    at.setItem(key, JSON.stringify({ ...saved, taps: taps.slice(0, 5) }));
    const resumed = loadCall(at, variant)?.call;
    expect(resumed).toMatchObject({ step: { kind: 'card', id: 'true' }, words: 1 });
    if (!resumed) throw Error('Missing call');
    const { cards } = callScript(variant);
    expect(lines(cards.true.scene(resumed)).length).toBeGreaterThan(0);
    at.setItem(key, JSON.stringify({ ...saved, taps }));
    const finished = loadCall(at, variant)?.call;
    expect(finished).toMatchObject({ step: { kind: 'last' }, words: 0 });
    if (!finished) throw Error('Missing call');
    expect(lines(lastLines(variant, finished))).toHaveLength(4);
  });

  it.each(['delivery', 'collection'] as const)(
    'keeps a finished %s save when opening combined by address',
    (variant) => {
      const at = store({ [FINISHED]: week, [HALIL_SAVE]: encode(finishedMonth()) });
      storeCall(at, variant, NEVER, ['go', 'say', 'go', 'quiet', 'go', 'quiet', 'go', 'quiet', 'go']);
      const old = at.map.get(CALL_SAVE[variant]);
      expect(hasPlayedCall(at)).toBe(true);
      vi.stubGlobal('localStorage', at);
      vi.stubGlobal('location', { search: '?with=call' });
      try {
        const opts = callAtAddress();
        expect(opts).toMatchObject({ variant: 'combined', before: { owned: true } });
        expect(opts?.keep).toBe(at);
        if (!opts) throw Error('Missing call');
        storeCall(at, opts.variant, opts.before, ['go']);
        expect(at.map.has('murmur-call-combined-v2')).toBe(true);
        expect(at.map.get(CALL_SAVE[variant])).toBe(old);
        expect(loadCall(at, 'combined')?.call.step).toEqual({ kind: 'card', id: 'ring' });
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );

  it('accepts all script links, defaults at the plain call link, and does not write on address lookup', () => {
    const at = store();
    const address = (search: string) => {
      vi.stubGlobal('location', { search });
      return callAtAddress();
    };
    vi.stubGlobal('localStorage', at);
    try {
      expect(address('?call=collection')).toBeNull();
      expect(address('?with=call')).toEqual({ keep: null, before: MIDDLING, variant: 'combined' });
      expect(address('?with=call&call=combined')?.variant).toBe('combined');
      expect(address('?with=call&call=unknown')?.variant).toBe(CALL_VARIANT);
      expect(address('?with=call&call=delivery')?.variant).toBe('delivery');
      expect(address('?with=call&call=collection')?.variant).toBe('collection');
      expect(at.map.size).toBe(0);
      const old = JSON.stringify({ format: 'murmur-call/1', before: NEVER, taps: ['go', 'quiet'] });
      at.setItem('murmur-call-v1', old);
      expect(address('?with=call')).toEqual({ keep: null, before: MIDDLING, variant: CALL_VARIANT });
      storeCall(at, 'collection', NEVER, ['go']);
      const prior = at.map.get(CALL_SAVE.collection);
      expect(address('?with=call')).toEqual({ keep: null, before: MIDDLING, variant: CALL_VARIANT });
      expect(address('?with=call&call=collection')).toEqual({
        keep: at,
        before: NEVER,
        variant: 'collection',
      });
      expect(at.map.get(CALL_SAVE.collection)).toBe(prior);
      expect(at.map.has(CALL_SAVE.delivery)).toBe(false);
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
  for (const variant of CALL_VARIANTS) {
    expect(callScreen(variant, { kind: 'card', id: 'ring' })).toBe(
      variant === 'combined' ? 'call: card ring' : `call (${variant}): ring`,
    );
    for (const { taps, call } of calls(variant))
      for (let n = 0; n <= taps.length; n++)
        registered(callScreen(variant, replay(call.before, taps.slice(0, n)).step));
  }
  expect(declaredLabel('murmur', 'scr', 'halil: player note')).toBeUndefined();
});
