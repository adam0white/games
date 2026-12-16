import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { queueInput, readSaved, restore, snapshot, step } from '../src/sim/climb.ts';
import { FRAMEWORK_VERSION, packState } from '../src/sim/hf4.ts';
import { exportClimb, newSeason, replayExport } from '../src/sim/season.ts';
import { archiveOf } from './archive.ts';
import { proofHash } from './prose-proof.ts';

it('pins the current published HF runtime in complete replay and source archives', () => {
  expect(FRAMEWORK_VERSION).toBe('4.17.0');
  const { climb, season } = newSeason(7);
  queueInput(climb, { t: 'lead', dir: 'up' });
  for (let i = 0; i < 3; i++) step(climb);
  const exported = exportClimb(season.start!, climb, FRAMEWORK_VERSION);
  expect(exported.v).toBe(3);
  expect(snapshot(replayExport(exported))).toBe(exported.state);
  expect(archiveOf(climb).engine.package).toBe('@adam0white/human-framework@4.17.0');
});
it('refuses old HF3 saves explicitly instead of converting private actors', () => {
  expect(() => restore(JSON.stringify({ v: 1, castEdition: 'one-cast-1', people: [] }))).toThrow(
    /fresh|unsupported|older/i,
  );
  for (const file of ['commonstead-oskar-221.json', 'commonstead-oskar-hf3.json']) {
    const historical = JSON.parse(readFileSync(new URL(`./fixtures/${file}`, import.meta.url), 'utf8'));
    expect(historical.raw).toBeDefined(); // Preserve the exact original fixture as historical evidence.
  }
});
it.each(['4.8.1', '4.13.0'])('tells players to start fresh when a %s save is restored', (version) => {
  const { climb } = newSeason(7);
  const old = JSON.parse(packState(climb));
  old.hfCopy.engine.package = `@adam0white/human-framework@${version}`;
  expect(() => restore(JSON.stringify(old))).toThrow(/start a fresh season/i);
  const file = JSON.parse(snapshot(climb));
  file.run.engine = old.hfCopy.engine.package;
  expect(() => readSaved(JSON.stringify(file))).toThrow(/start a fresh season/i);
});
// Seed-7 three-minute control rebased on published HF 4.17.0; old engine hashes are not compared.
// The ids of the host's inputs are in the hash. They are counted since 2026-12-15 (nextId).
// Rebased for `rope-hf4-4`: people wait at the hut until the leader leads.
it('retains current full-state replay hashes', () => {
  const { climb } = newSeason(7);
  for (let i = 0; i < 3; i++) step(climb);
  expect(proofHash(JSON.parse(snapshot(climb)))).toBe(
    '129868fea276e6d6551f6e0d3af8ec373bc28bf1ba07965cc484adf6a524a38d',
  );
});
