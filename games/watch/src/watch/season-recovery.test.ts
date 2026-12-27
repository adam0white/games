import {
  canonicalCast,
  castForGame,
  claimPortablePerson,
  createPersona,
  preparePersonaLife,
  validatePortablePerson,
} from '@adam0white/lab-client';
import { expect, it } from 'vitest';
import { validateCastRecord } from '../shared/cast-authority.ts';
import { makeCastChapter } from '../shared/cast-chapter.ts';
import { canRestoreSeason } from './season-recovery.ts';
import { captureWatchPerson } from './sim/cast.ts';
import { WATCH_CAST } from './sim/config.ts';
import { WatchRun } from './sim/run.ts';
import type { PageInfo } from './store.ts';

it('never infers shared-cast recovery ownership from an ordinary local page', () => {
  const page: PageInfo = {
    id: 'c:1:winter',
    chronicle: 'c',
    kind: 'season',
    seed: 7,
    year: 1,
    when: 'winter',
    savedAt: 0,
    format: 1,
    scenario: 1,
    engine: '',
    grain: 20,
    need: 14,
  };
  const snapshot = new WatchRun(7).snapshot();
  expect(canRestoreSeason(page, snapshot)).toBe(false);
  expect(canRestoreSeason(page, { ...snapshot, fileOrigin: true })).toBe(false);
});

it('offers only the exact portable receiving claim of this owned season', async () => {
  const w = new WatchRun(7);
  const castId = WATCH_CAST.tamar;
  if (!castId) throw new Error('Missing test role');
  const transfer = captureWatchPerson(w.state, castId, []);
  const parent = await createPersona({
    format: 'hf-persona/1',
    castId,
    castRevision: canonicalCast(castId).revision,
    branchId: 'season-test',
    parentRevision: null,
    source: {
      game: 'watch',
      build: 'test',
      engine: validatePortablePerson(transfer.portable).source.engine,
      rules: 'hf4-cast-1',
    },
    transfer,
    limitations: [],
  });
  const { revision, ...body } = parent;
  const input = preparePersonaLife(parent, 0);
  const claim = await createPersona({
    ...body,
    parentRevision: revision,
    transfer: { ...claimPortablePerson(parent, 'watch'), life: input.life },
  });
  // This fixture exercises ownership only. Worker activation separately validates the world.
  const snap = w.snapshot();
  snap.state.castChapter = makeCastChapter([input], [claim]);
  snap.castOwnership = { [castId]: claim };
  snap.castAuthority = {
    format: 'site-cast-authority/1',
    mode: 'shared',
    expectedHeads: Object.fromEntries(
      castForGame('watch').map((p) => [p.castId, p.castId === castId ? revision : null]),
    ),
    denied: [],
  };
  snap.castSkipped = [];
  snap.castLocalOnly = false;
  const page: PageInfo = {
    id: 'c:1:winter',
    chronicle: 'c',
    kind: 'season',
    seed: 7,
    year: 1,
    when: 'winter',
    savedAt: 0,
    format: 1,
    scenario: snap.scenario,
    engine: 'test',
    grain: 20,
    need: 14,
  };
  await validateCastRecord('watch', snap as unknown as Record<string, unknown>);
  expect(canRestoreSeason(page, snap)).toBe(true);
  expect(canRestoreSeason(page, { ...snap, fileOrigin: true })).toBe(false);
  expect(canRestoreSeason(page, { ...snap, castLocalOnly: true })).toBe(false);
  expect(canRestoreSeason(page, { ...snap, castOwnership: {} })).toBe(false);
  expect(
    canRestoreSeason(page, { ...snap, castAuthority: { ...snap.castAuthority, denied: [castId] } }),
  ).toBe(false);
  expect(
    canRestoreSeason(page, {
      ...snap,
      castAuthority: { ...snap.castAuthority, expectedHeads: { [castId]: null } },
    }),
  ).toBe(false);
  expect(canRestoreSeason(page, { ...snap, castOwnership: { [castId]: parent } })).toBe(false);
  const forged = { ...claim, limitations: ['changed after claim'] };
  snap.castOwnership = { [castId]: forged };
  snap.state.castChapter = makeCastChapter([input], [forged]);
  expect(canRestoreSeason(page, snap)).toBe(false);
});
