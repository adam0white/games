import { expect, it, vi } from 'vitest';
import { canonicalCast } from '../src/cast.ts';
import {
  initialPersonaLife,
  type LifePreparation,
  matchesLifePreparation,
  preparePersonaLife,
} from '../src/life.ts';
import { createPersona } from '../src/persona.ts';

const day = 24 * 3_600_000;

// Captured using the published 0.5.21 artifact on Node 26.12.0. Each distinct legacy
// peer order has a witness, including two people who can appear in Stairwell.
const cases = [
  {
    actor: 'sevim.stairwell',
    locale: 'haw',
    slots: [2, 8, 11, 23],
    ordinal: ['oskar.rope', 'nerys.glance', 'oskar.rope', 'hacer.voice'],
    legacy: ['nora.smallworks', 'hacer.voice', 'nora.smallworks', 'dilek.pass'],
  },
  {
    actor: 'derya.stairwell',
    locale: 'et',
    slots: [8, 14, 20, 23],
    ordinal: ['tarik.stairwell', 'sevim.stairwell', 'riza.voice', 'bilal.rope'],
    legacy: ['zeynep.pass', 'sevim.stairwell', 'riza.voice', 'bilal.rope'],
  },
  {
    actor: 'samira.well',
    locale: 'lt',
    slots: [5, 8, 11],
    ordinal: ['maryam.well', 'idris.well', 'yusuf.warren'],
    legacy: ['yusuf.well', 'idris.well', 'tamar.watch'],
  },
];
const id = (actor: string) => `hf.cast.${actor}`;
async function parentOf(actor: string) {
  const castId = id(actor);
  const branchId = 'peer-order';
  return createPersona({
    format: 'hf-persona/1',
    castId,
    castRevision: canonicalCast(castId).revision,
    branchId,
    parentRevision: null,
    source: { game: actor.split('.')[1] ?? 'stairwell', build: 'test', engine: '4.17.0', rules: '1' },
    transfer: { life: initialPersonaLife(castId, branchId, 0) },
    limitations: [],
  });
}
function contacts(input: LifePreparation) {
  return input.life.events.filter((e) => e.kind === 'contact');
}
function withDeviceLanguage<T>(locale: string, task: () => T): T {
  const collator = new Intl.Collator(locale);
  const device = vi.spyOn(String.prototype, 'localeCompare').mockImplementation(function (
    this: string,
    other: string,
  ) {
    return collator.compare(String(this), other);
  });
  try {
    return task();
  } finally {
    device.mockRestore();
  }
}
for (const { actor, locale, slots, ordinal, legacy } of cases) {
  it(`prepares ${actor} independently of ${locale} and retains exact old arrivals`, async () => {
    const parent = await parentOf(actor);
    const [input, pin] = withDeviceLanguage(
      locale,
      () => [preparePersonaLife(parent, day), preparePersonaLife(parent, day, 'legacy-device/1')] as const,
    );
    expect(contacts(input).map((e) => e.detail)).toEqual(ordinal.map(id));
    expect(input.peerOrder).toBe('cast-id/2');
    expect(contacts(pin).map((e) => e.slot)).toEqual(slots);
    expect(contacts(pin).map((e) => e.detail)).toEqual(legacy.map(id));
    expect(pin).not.toHaveProperty('peerOrder');
    const saved = structuredClone(pin);
    expect(matchesLifePreparation(input)).toBe(true);
    expect(matchesLifePreparation(saved)).toBe(true);
    expect(saved).toEqual(pin);
    expect(matchesLifePreparation({ ...pin, peerOrder: 'cast-id/2' })).toBe(false);
    expect(matchesLifePreparation({ ...input, clockMs: input.clockMs + 1 })).toBe(false);
    expect(matchesLifePreparation({ ...input, peerOrder: 'other' } as unknown as LifePreparation)).toBe(
      false,
    );
    expect(matchesLifePreparation({ ...input, extra: 1 } as LifePreparation)).toBe(false);
    saved.life.work = saved.life.work === 'free-time' ? 'own-routine' : 'free-time';
    expect(matchesLifePreparation(saved)).toBe(false);
  });
}
