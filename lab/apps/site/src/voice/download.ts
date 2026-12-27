import { type FileImport, recordFile } from '../shared/file-record.ts';
import { makePlaytestFile } from '../shared/playtest.ts';
import { requireValue } from '../shared/require-value.ts';
import { scenarioOf } from './protocol.ts';
import { VOICE_HF4_EDITION } from './sim/hf4-run.ts';
import { type RecordedGame, voiceHash, voiceSnapshot, voiceState } from './sim/record.ts';

/** The exact worker export for both downloads and the cold replay proof. */
export async function voiceFile(r: RecordedGame, full: boolean, source?: FileImport) {
  const g = r.game;
  const file = await makePlaytestFile({
    game: 'voice',
    seed: g.seed,
    scenario: scenarioOf(g.rules),
    minute: g.t,
    log: structuredClone(r.log),
    hash: voiceHash(g),
    engine: requireValue(g.run.c.runtime).save().archive.engine.package,
    snapshot: full ? voiceState(g) : voiceSnapshot(g),
    ...(full ? { plainSnapshot: true } : {}),
  });
  return recordFile(
    r,
    {
      ...file,
      voiceEdition: VOICE_HF4_EDITION,
      ...(g.castChapter ? { castChapter: structuredClone(g.castChapter) } : {}),
      ...(r.chapter ? { voicePersona: structuredClone(r.chapter) } : {}),
      ...(r.personaHead ? { voicePersonaHead: structuredClone(r.personaHead) } : {}),
      ...(r.oneCast.length ? { oneCast: structuredClone(r.oneCast) } : {}),
    },
    source,
  );
}
