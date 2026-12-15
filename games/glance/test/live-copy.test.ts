import { IDBFactory } from 'fake-indexeddb';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { admitNative } from '../src/file-admission.ts';
import { copyRun, keepCopy, type LiveCopy, openCopy, readCopy, resumeFrom } from '../src/live-copy.ts';
import * as dam from '../src/sim/dam.ts';
import { practiceNight } from '../src/sim/practice.ts';
import { exportCurrent } from '../src/sim/run.ts';
import { watchOwner } from '../src/validation-worker.ts';

vi.mock('@adam0white/human-framework', async (original) => {
  const engine = await original<typeof import('@adam0white/human-framework')>();
  return { ...engine, step: vi.fn(engine.step) };
});

const { newGame, queueInput, step, watchFrom } = dam;
const text = (s: dam.GameState) =>
  JSON.stringify({ run: exportCurrent(s), runId: 'copy', heads: [], fileOrigin: false, sources: [] });

/** One real night, its morning and the start of the next night, with a copy at each place the worker keeps one. */
let opening: LiveCopy, latest: LiveCopy, saved: string, live: dam.GameState;
beforeAll(() => {
  const s = newGame(7);
  while (s.phase === 'watch') {
    if (s.minute % 60 === 25) queueInput(s, { kind: 'ask', keeper: 'dai', job: 'level' });
    if (s.minute % 90 === 5)
      queueInput(s, { kind: 'ask', keeper: 'dai', job: 'gate', target: 3, insist: true });
    step(s);
  }
  queueInput(s, { kind: 'next' });
  opening = structuredClone(copyRun(s));
  for (let n = 0; n < 30; n++) step(s);
  queueInput(s, { kind: 'ask', keeper: 'dai', job: 'weir' });
  latest = structuredClone(copyRun(s));
  for (let n = 0; n < 12; n++) step(s);
  queueInput(s, { kind: 'ring' });
  for (let n = 0; n < 5; n++) step(s);
  saved = text(s);
  live = s;
}, 120_000);
beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));

it('goes on from a copy to the saved moment, and plays on as the live run does', () => {
  const s = resumeFrom(latest, JSON.parse(saved).run);
  if (!s) throw Error('The copy was refused.');
  expect(s.minute).toBe(live.minute);
  const other = resumeFrom(opening, JSON.parse(saved).run);
  for (const run of [s, live, other!]) {
    queueInput(run, { kind: 'ask', keeper: 'dai', job: 'gate', target: 2, insist: true });
    for (let n = 0; n < 60; n++) step(run);
  }
  expect(exportCurrent(s)).toEqual(exportCurrent(live));
  expect(exportCurrent(other!)).toEqual(exportCurrent(live));
}, 120_000);

it('refuses a copy of another run, a later copy and a changed save', () => {
  const run = JSON.parse(saved).run;
  expect(resumeFrom(latest, { ...run, seed: 8 })).toBeNull();
  expect(resumeFrom(latest, opening.run)).toBeNull();
  expect(resumeFrom({ ...latest, copy: { ...latest.copy, body: `${latest.copy.body} ` } }, run)).toBeNull();
  const changed = structuredClone(run);
  changed.inputs[0].at += 1;
  expect(resumeFrom(latest, changed)).toBeNull();
  const level = structuredClone(run);
  level.state.water.level += 0.5;
  expect(resumeFrom(latest, level)).toBeNull();
}, 60_000);

it('opens a save with a tenth of the engine work when a copy fits', async () => {
  // Counted in engine steps: a slow machine takes longer but does the same work.
  const engine = vi.mocked((await import('@adam0white/human-framework')).step);
  engine.mockClear();
  const opened = await admitNative(saved, [async () => latest]);
  const short = engine.mock.calls.length;
  expect(text(opened.state)).toBe(saved);
  engine.mockClear();
  expect(text((await admitNative(saved)).state)).toBe(saved);
  expect(short).toBeLessThan(engine.mock.calls.length / 10);
}, 60_000);

it('gives the same practice night from the opening copy as from a full replay', () => {
  const s = openCopy(opening)!;
  for (let n = 0; n < 480 && s.phase === 'watch'; n++) step(s);
  const copied = practiceNight(s, 3, openCopy(opening));
  const replayed = practiceNight(s, 3);
  expect(exportCurrent(copied)).toEqual(exportCurrent(replayed));
}, 120_000);

it('keeps copies from the worker at the half hour, and Resume reads them', async () => {
  const answers: { id: number; kind: string }[] = [];
  const own = watchOwner((value) => answers.push(value as never));
  await keepCopy('latest', latest);
  await own({ id: 1, kind: 'native', value: saved });
  expect(answers.at(-1)).toMatchObject({ id: 1, kind: 'accepted' });
  const from = JSON.parse(saved).run.state.minute;
  const toHalf = 30 - ((from - watchFrom(2)) % 30);
  for (let n = 0; n < toHalf; n++) await own({ id: 2 + n, kind: 'mutate', value: { minutes: 1 } });
  // The copy stays in the worker: nothing the page receives, and so nothing it can save or send, holds one.
  expect(JSON.stringify(answers)).not.toContain('hf-run-copy');
  await vi.waitFor(
    async () => expect((await readCopy('latest'))?.run.state.minute).toBe(from + toHalf),
    10_000,
  );
}, 60_000);

it('tries a night again for practice without living the earlier nights', async () => {
  const s = openCopy(opening)!;
  while (s.phase === 'watch') step(s);
  await keepCopy('opening', opening);
  await keepCopy('latest', structuredClone(copyRun(s)));
  const engine = vi.mocked((await import('@adam0white/human-framework')).step);
  engine.mockClear();
  const answers: { kind: string; dawn?: { night: number } }[] = [];
  const own = watchOwner((value) => answers.push(value as never));
  await own({ id: 1, kind: 'load', value: structuredClone(exportCurrent(s)) });
  // Opening the morning itself takes no minutes at all.
  expect(engine.mock.calls.length).toBeLessThan(5);
  await own({ id: 2, kind: 'practice', value: { turns: 3 } });
  expect(answers.at(-1)).toMatchObject({ kind: 'practice', dawn: { night: 2 } });
  // One night of 480 minutes, and not the night before it as well.
  expect(engine.mock.calls.length).toBeLessThan(800);
}, 120_000);
