import { expect, it } from 'vitest';
import { newGame, queueInput, step } from '../src/sim/dam.ts';
import { FRAMEWORK_VERSION } from '../src/sim/hf4.ts';
import { exportCurrent, importCurrent } from '../src/sim/run.ts';
import { required } from './required.ts';

it('starts every original person with persisted published plain narration', () => {
  const state = newGame(42);
  expect(FRAMEWORK_VERSION).toBe('4.17.0');
  expect(state.people).toHaveLength(5);
  for (const person of state.people) {
    expect(person.engine).toBe('4.17.0');
    expect(Object.isFrozen(person)).toBe(true);
    expect(person.body.bladder).toBeDefined();
  }
  const file = exportCurrent(state);
  expect(file.framework).toBe('4.17.0');
  expect(exportCurrent(importCurrent(structuredClone(file)))).toEqual(file);
});

it('replays current input logs and refuses an older framework header plainly', () => {
  const state = newGame(7);
  queueInput(state, { kind: 'ask', keeper: 'dai', job: 'level' });
  for (let minute = 0; minute < 60; minute++) step(state);
  const file = exportCurrent(state);
  expect(exportCurrent(importCurrent(structuredClone(file)))).toEqual(file);
  file.framework = '2.18.0';
  expect(() => importCurrent(file)).toThrow(/Keep the file/);
});

// SCOPE: the saved record of the people is compared with the replay.
it('refuses an edited record of the people without changing the candidate', () => {
  const file = exportCurrent(newGame(42));
  const bad = structuredClone(file) as any;
  bad.state.hf.offerRevisions = [['dai', 99]];
  const before = structuredClone(bad);
  expect(() => importCurrent(bad)).toThrow();
  expect(bad).toEqual(before);
});

it('refuses a 4.8 watch before replacement and preserves its bytes', async () => {
  const { archiveWatch, restoreWatch } = await import('../src/sim/hf4.ts');
  const archive = structuredClone(archiveWatch(newGame(7).people[0]!));
  archive.run = {
    ...archive.run,
    engine: { ...archive.run.engine, package: '@adam0white/human-framework@4.8.0' },
  };
  const before = structuredClone(archive);
  expect(() => restoreWatch(archive)).toThrow(/Keep the file.*start a new/i);
  expect(archive).toEqual(before);
});

it('pins current replay bytes for the HF 4.17 engine identity', async () => {
  const { createHash } = await import('node:crypto');
  const state = newGame(7);
  queueInput(state, { kind: 'ask', keeper: 'dai', job: 'level' });
  for (let minute = 0; minute < 20; minute++) step(state);
  const file = exportCurrent(state);
  expect(createHash('sha256').update(JSON.stringify(file)).digest('hex')).toBe(
    'f4eaa56389f2e5a14adfe4b3749f24a41f83c3964d82ca9422eacc7809c656ab',
  );
  expect(exportCurrent(importCurrent(structuredClone(file)))).toEqual(file);
});
