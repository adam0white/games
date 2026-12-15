import { assertCastMetadata, requireCastPerson, requireCastPublication } from '../sim/cast-authority.ts';
import { CAST_RULES } from '../sim/edition.ts';
import { assertNotebookState, compactNotebook } from './notebook.ts';
import { storeSourceArchive } from './source-archive.ts';

/** Current canonical UI transport. Only explicit new chapters claim; files never acquire ownership by loading. */

import { exportRunCopy, hasFullHistory, type Run } from '@adam0white/human-framework';

declare const __HUMAN_FRAMEWORK_VERSION__: string;
const ENGINE_VERSION = __HUMAN_FRAMEWORK_VERSION__;

import {
  anchorPersonaLife,
  canonicalCast,
  canonicalPersona,
  claimCastChapterBatch,
  createPersona,
  initialPersonaLife,
  type PersonaEnvelope,
  type PersonaLife,
  type PersonaRequest,
  validatePersona,
} from '@adam0white/lab-client';
import { CAST, type CastRole, roleOf } from '../sim/canonical-cast.ts';
import { prepareCastChapter, validateCastChapter } from '../sim/cast-chapter.ts';
import { createCastHistorySource, createCastSource } from '../sim/cast-source.ts';
import { cloneState, GAME_VERSION, newGame, queueInput, replay, restoreState, step } from '../sim/game.ts';
import type { GameState, GameStateSnapshot } from '../sim/types.ts';
import {
  type DepartureGuard,
  departureGuardCurrent,
  publishPersona,
  recordingEpochGuard,
  requireSharedWrite,
  shelf,
} from './continuity.ts';
import { journalWatch } from './journal.ts';
import { playAgain } from './play-again.ts';

declare const __MURMUR_BUILD__: string;
const source = {
  game: 'murmur',
  build: __MURMUR_BUILD__,
  engine: ENGINE_VERSION,
  rules: CAST_RULES,
};
export interface CastSourceRecord {
  head: PersonaEnvelope;
  inputCount: number;
  minute: number;
  clockMs: number;
  explicitFork: boolean;
}
export async function freshCanonicalWeek(
  seed: number,
  isCurrent: () => boolean,
  version = GAME_VERSION,
): Promise<GameState> {
  await shelf.ready;
  if (!isCurrent()) throw Error('The selected chapter changed. Choose again.');
  if (!shelf.enabled) {
    const s = newGame(seed, version);
    s.castScope = 'local';
    return s;
  }
  let candidateIds: string[] = [];
  let expectedHeads: Record<string, string | null> = {};
  let prepared: Awaited<ReturnType<typeof prepareCastChapter>> | undefined;
  const journalShelf = {
    request: async <T>(request: PersonaRequest): Promise<T> => {
      if (request.action === 'prepareBatch') {
        const batch = await shelf.request<{
          expectedHeads: Record<string, string | null>;
          inputs: { parent: { castId: string } }[];
          blocked: { castId: string; reason: string }[];
        }>(request);
        expectedHeads = structuredClone(batch.expectedHeads);
        candidateIds = [...batch.inputs.map((i) => i.parent.castId), ...batch.blocked.map((p) => p.castId)];
        return batch as T;
      }
      if (request.action !== 'putBatch' || !prepared || !request.envelopes?.length)
        return shelf.request<T>(request);
      const chapter = structuredClone(prepared);
      chapter.claims = request.envelopes;
      const run = newGame(chapter.seed, version, chapter);
      run.castHeads = Object.fromEntries(chapter.claims.map((h) => [h.castId, h]));
      run.castScope = 'shared';
      run.castAdmission = { kind: 'shared', expectedHeads };
      assertCastMetadata(run);
      return shelf.request<T>(request);
    },
  };
  const result = await claimCastChapterBatch(
    journalShelf,
    CAST.map((c) => c.castId),
    source,
    async (inputs) => {
      prepared = await prepareCastChapter(inputs, seed);
      prepared.blocked = [
        ...new Set(candidateIds.filter((id) => !inputs.some((i) => i.parent.castId === id))),
      ];
      return prepared.initial;
    },
    {
      isCurrent,
      admitPerson: async (input) => {
        requireSharedWrite(input.parent.castId);
        await prepareCastChapter([input], seed);
      },
    },
  );
  if (!isCurrent()) throw Error('The selected chapter changed. Choose again.');
  if (result && prepared) {
    prepared.claims = result.claims;
    const s = newGame(prepared.seed, version, prepared);
    s.castHeads = Object.fromEntries(result.claims.map((h) => [h.castId, h]));
    s.castScope = 'shared';
    s.castAdmission = { kind: 'shared', expectedHeads };
    assertCastMetadata(s);
    return s;
  }
  const empty = await prepareCastChapter([], seed);
  const s = newGame(seed, version, empty);
  s.castAdmission = { kind: 'shared', expectedHeads };
  assertCastMetadata(s);
  s.castScope = 'shared';
  return s;
}
/** Who may publish this week, and where it came from. The rules never read these. */
const OWNERSHIP = [
  'castAdmission',
  'castHeads',
  'castScope',
  'castHeadScopes',
  'castSources',
  'fileHistory',
] as const;
function simulationOnly(s: GameState | GameStateSnapshot) {
  const copy = 'host' in s.hf ? cloneState(s as GameState) : structuredClone(s);
  for (const key of OWNERSHIP) delete copy[key];
  return copy;
}
/** Play a saved game again from its seed and inputs, and collect the journal's records on the way. */
function rebuild(json: Omit<GameStateSnapshot, 'hf'>) {
  const journal = journalWatch();
  const run = replay(
    json.seed,
    json.inputs,
    json.minute,
    json.version,
    json.castChapter,
    json.plainEnglish,
    journal.watch,
  );
  // A timeout can end a day without advancing its minute.
  if (json.phase !== 'day' && run.phase === 'day') journal.watch(run, () => step(run), null);
  return { run, keepJournal: () => journal.keep(run) };
}
/**
 * Everything the rules know at this moment, as text, for comparing two games. It reads a game opened from its saved
 * copy as well as a whole one, because it looks only at the newest part of the past.
 */
export function weekMark(s: GameState): string {
  const { hf, ...host } = s;
  for (const key of OWNERSHIP) delete host[key];
  const { run, activity: _derived, ...bridge } = hf;
  return canonicalPersona({ host, bridge, run: exportRunCopy(run, { recent: true }) });
}
const whole = new WeakMap<Run, GameState>();
/**
 * The same game with its complete past, for a file or a checkpoint that must hold all of it. A game opened from its
 * saved copy is played again from its inputs, and the result must be the game it came from.
 */
export async function wholeWeek(s: GameState): Promise<GameState> {
  const opened = s.hf.run;
  if (hasFullHistory(opened)) return s;
  const mark = weekMark(s);
  const run = whole.get(opened) ?? (await playAgain(s));
  if (weekMark(run) !== mark) throw Error('Playing this week again gave a different week.');
  whole.set(opened, run);
  copyOwnership(s, run);
  return run;
}
type Rebuilt = ReturnType<typeof rebuild>;
/** The replay that produced a snapshot, until a validation uses it. The snapshot is still compared in full. */
const rebuilds = new WeakMap<GameStateSnapshot, Rebuilt>();

/** The complete state of a save that holds inputs but no HF archive. Validating the result replays nothing more. */
export function rebuildSnapshot(host: Omit<GameStateSnapshot, 'hf'>): GameStateSnapshot {
  const rebuilt = rebuild(host);
  copyOwnership(host, rebuilt.run);
  const state = cloneState(rebuilt.run);
  rebuilds.set(state, rebuilt);
  return state;
}

/** Preserve the exact captured ownership metadata, including absence and explicit false. */
function copyOwnership(from: Omit<GameStateSnapshot, 'hf'>, to: GameState): void {
  // Replay cannot create authority for a historical notebook.
  delete to.castAdmission;
  for (const key of OWNERSHIP)
    if (Object.hasOwn(from, key)) Object.assign(to, { [key]: structuredClone(from[key]) });
}

/**
 * Accept a save only if playing its inputs again gives exactly the state it holds: every host field, HF's complete
 * archive with its hashes, and the ingress counters. That one replay proves more than restoring the archive does, and
 * the rebuilt game is the one returned. A refused save is also restored, so it keeps the more exact reason.
 */
export async function validateCanonicalRun(json: GameStateSnapshot): Promise<GameState> {
  assertNotebookState(json);
  try {
    return await validateByReplay(json);
  } catch (error) {
    restoreState(json);
    throw error;
  }
}
async function validateByReplay(json: GameStateSnapshot): Promise<GameState> {
  if (!json.cast) throw Error('This notebook uses an older cast edition. Start fresh.');
  if (json.castChapter) {
    if (json.castChapter.edition !== CAST_RULES)
      throw Error('Cast chapter rules conflict with the notebook edition.');
    await validateCastChapter(json.castChapter, json.seed);
  }
  const { run: rebuilt, keepJournal } = rebuilds.get(json) ?? rebuild(json);
  rebuilds.delete(json); // The returned game goes live, so the next check needs a new one.
  if (canonicalPersona(simulationOnly(rebuilt)) !== canonicalPersona(simulationOnly(json)))
    throw Error('The pinned cast notebook does not replay exactly.');
  const claims = json.castChapter?.claims ?? [];
  for (const [id, head] of Object.entries(json.castHeads ?? {})) {
    await validatePersona(head);
    if (id !== head.castId || !CAST.some((c) => c.castId === id)) throw Error('Unrelated owned person.');
    if (claims.some((c) => c.revision === head.revision)) continue;
    const record = json.castSources?.[head.revision];
    if (!record || record.head.revision !== head.revision || record.inputCount > json.inputs.length)
      throw Error('Native head has no exact replayed source prefix.');
    if (
      !Number.isSafeInteger(record.inputCount) ||
      record.inputCount < 0 ||
      !Number.isFinite(record.minute) ||
      !Number.isSafeInteger(record.clockMs) ||
      head.source.game !== 'murmur' ||
      head.source.rules !== CAST_RULES ||
      head.source.engine !== ENGINE_VERSION ||
      head.castRevision !== canonicalCast(id).revision
    )
      throw Error('Invalid native source receipt.');
    const previous =
      claims.find((h) => h.revision === head.parentRevision) ??
      (head.parentRevision ? json.castSources?.[head.parentRevision]?.head : undefined);
    if (record.explicitFork ? head.parentRevision !== null : head.parentRevision !== null && !previous)
      throw Error('Native source parent is not pinned.');
    if (previous && (previous.castId !== id || previous.branchId !== head.branchId))
      throw Error('Native source branch conflicts.');
    if (!head.terminal) {
      const old = previous?.transfer.life as PersonaLife | undefined;
      const life =
        old && !record.explicitFork
          ? anchorPersonaLife(old, id, record.clockMs)
          : initialPersonaLife(id, head.branchId, record.clockMs);
      if (canonicalPersona(life) !== canonicalPersona(head.transfer.life))
        throw Error('Native life anchor differs from its captured source clock.');
    }
    const prefix = replay(
      json.seed,
      json.inputs.slice(0, record.inputCount),
      record.minute,
      json.version,
      json.castChapter,
      json.plainEnglish,
    );
    if (prefix.phase === 'day' && prefix.queue.length === 0) step(prefix);
    if (head.terminal) {
      throw Error('Terminal history requires its original source notebook.');
    } else {
      const projected = await createCastSource(prefix, roleOf(id));
      for (const key of ['castPassport', 'sourceRole', 'portable', 'checkpoint'])
        if (
          canonicalPersona(head.transfer[key]) !==
          canonicalPersona(projected.transfer[key as keyof typeof projected.transfer])
        )
          throw Error('Native checkpoint differs from its actual played prefix.');
    }
  }
  copyOwnership(json, rebuilt);
  keepJournal();
  return rebuilt;
}
let pending: Promise<void> | undefined;
let saving = false;
export async function saveCastPerson(
  s: GameState,
  role: CastRole,
  save: () => void,
  options: { pause?: boolean; fork?: boolean } = {},
): Promise<PersonaEnvelope> {
  if (saving || pending) throw Error('A checkpoint is already being saved.');
  saving = true;
  try {
    return await saveCastPersonNow(s, role, save, options);
  } finally {
    saving = false;
  }
}
async function saveCastPersonNow(
  s: GameState,
  role: CastRole,
  save: () => void,
  options: { pause?: boolean; fork?: boolean },
  fixedGuard?: DepartureGuard,
): Promise<PersonaEnvelope> {
  requireCastPerson(s, `hf.cast.${role}.murmur`);
  if (options.fork || (s.castHeadScopes?.[`hf.cast.${role}.murmur`] ?? s.castScope) === 'shared')
    requireCastPublication(s);
  const guard = fixedGuard ?? (await recordingEpochGuard());
  if (fixedGuard && (guard.owner !== s || !departureGuardCurrent(guard)))
    throw Error('The loaded run changed before its checkpoint.');
  const selected = canonicalCast(`hf.cast.${role}.murmur`);
  const selectedScope = s.castHeadScopes?.[selected.castId] ?? s.castScope ?? 'local';
  if (options.fork || selectedScope === 'shared') requireSharedWrite(selected.castId);
  if (options.pause) queueInput(s, { kind: 'cast-pause', role });
  const prefix = cloneState(await wholeWeek(s)),
    cast = canonicalCast(`hf.cast.${role}.murmur`),
    parent = prefix.castHeads?.[cast.castId];
  const scope = prefix.castHeadScopes?.[cast.castId] ?? prefix.castScope ?? 'local';
  if ((prefix.fileHistory || scope === 'file') && scope !== 'shared' && !options.fork)
    throw Error(
      'Imported files do not own browser branches. Export locally or choose an explicit alternate branch for this person.',
    );
  const clockMs = Date.now();
  const native = await createCastSource(prefix, role);
  const life = parent?.transfer.life as PersonaLife | undefined;
  const branchId = options.fork ? crypto.randomUUID() : (parent?.branchId ?? crypto.randomUUID());
  const head = await createPersona({
    format: 'hf-persona/1',
    castId: cast.castId,
    castRevision: cast.revision,
    branchId,
    parentRevision: options.fork ? null : (parent?.revision ?? null),
    source,
    transfer: {
      ...native.transfer,
      life:
        life && !options.fork
          ? anchorPersonaLife(life, cast.castId, clockMs)
          : initialPersonaLife(cast.castId, branchId, clockMs),
    },
    limitations: native.limitations,
  });
  // Keep the complete prefix BEFORE a central write. Quota errors must not publish a source whose archive was lost.
  const archiveKey = `murmur-cast-source:${head.revision}`;
  const archive = await compactNotebook({ state: prefix, departure: head });
  const archiveReceipt = await storeSourceArchive(head.revision, archive);
  localStorage.setItem(archiveKey, JSON.stringify(archiveReceipt));
  localStorage.setItem(
    `murmur-cast-branch:${head.branchId}`,
    JSON.stringify({ accepted: false, key: archiveKey }),
  );
  const accepted = await publishPersona(head, {
    scope: options.fork ? 'shared' : scope,
    fork: options.fork,
    guard,
  });
  localStorage.setItem(
    `murmur-cast-branch:${head.branchId}`,
    JSON.stringify({ accepted: true, key: archiveKey }),
  );
  if (!departureGuardCurrent(guard))
    throw Error('The earlier source receipt is retained locally; the loaded run changed.');
  s.castHeads ??= {};
  s.castHeads[cast.castId] = accepted;
  s.castHeadScopes ??= {};
  s.castHeadScopes[cast.castId] = options.fork ? 'shared' : scope;
  s.castSources ??= {};
  s.castSources[accepted.revision] = {
    head: accepted,
    inputCount: prefix.inputs.length,
    minute: prefix.minute,
    clockMs,
    explicitFork: Boolean(options.fork),
  };
  save();
  return accepted;
}
/** Observe eligible shared chapters automatically. Never pause purposes, fork conflicts, or publish imported files. */
export function automaticCastCheckpoint(s: GameState | null, save: () => void): Promise<void> {
  if (s) assertCastMetadata(s);
  if (!s?.cast || !shelf.enabled || pending || saving) return pending ?? Promise.resolve();
  pending = (async () => {
    const guard = await recordingEpochGuard();
    if (guard.owner !== s || !departureGuardCurrent(guard)) return;
    for (const c of CAST) {
      if (!departureGuardCurrent(guard)) return;
      const role = roleOf(c.castId),
        head = s.castHeads?.[c.castId];
      const scope = s.castHeadScopes?.[c.castId] ?? s.castScope;
      if (scope !== 'shared' || s.castChapter?.blocked?.includes(c.castId)) continue;
      if (s.phase === 'end') {
        const saved = head && s.castSources?.[head.revision];
        if (saved?.inputCount === s.inputs.length && saved.minute === s.minute) continue;
        // Check the shared-write policy before creating a portable projection.
        requireCastPublication(s);
        requireSharedWrite(c.castId);
        try {
          await createCastSource(await wholeWeek(s), role);
          // She may have gone on into the next week in the meantime.
          if (s.phase !== 'end') return;
        } catch {
          continue;
        }
        if (!departureGuardCurrent(guard)) return;
        await saveCastPersonNow(s, role, save, {}, guard);
      }
    }
  })().finally(() => {
    pending = undefined;
  });
  return pending;
}
export function canonicalPersonControls(s: GameState, save: () => void): HTMLElement {
  const el = document.createElement('section');
  el.innerHTML =
    '<h3>People in this chapter</h3><p>Available people arrive together. A checkpoint observes an eligible completed Saturday; it does not clear work or promises.</p><label>Person <select id="cast-person">' +
    CAST.map((c) => `<option value="${roleOf(c.castId)}">${c.name}</option>`).join('') +
    '</select></label><button id="cast-save">Save this person’s finished chapter</button><button id="cast-alternate">Save an explicit alternate branch for this person</button><button id="cast-download">Download this person’s accepted passport</button><button id="cast-history-download">Download Aylin’s complete source archive</button><p id="cast-status" role="status"></p>';
  const role = () => (el.querySelector('select') as HTMLSelectElement).value as CastRole;
  const status = (text: string) => {
    const p = el.querySelector('#cast-status');
    if (p) p.textContent = text;
  };
  const run = (fn: () => Promise<unknown>) =>
    void fn()
      .then(() => status('The selected checkpoint was accepted.'))
      .catch((e) => status(e instanceof Error ? e.message : String(e)));
  el.querySelector('#cast-pause')?.addEventListener('click', () => {
    try {
      queueInput(s, { kind: 'cast-pause', role: role() });
      save();
      status('This local pause is recorded. No browser head was changed.');
    } catch (e) {
      status(String(e));
    }
  });
  el.querySelector('#cast-save')?.addEventListener('click', () => run(() => saveCastPerson(s, role(), save)));
  el.querySelector('#cast-alternate')?.addEventListener('click', () =>
    run(() => saveCastPerson(s, role(), save, { fork: true })),
  );
  el.querySelector('#cast-history-download')?.addEventListener('click', () => {
    void (async () => {
      const notebook = cloneState(await wholeWeek(s));
      const native = await createCastHistorySource(notebook);
      const cast = canonicalCast('hf.cast.aylin.murmur');
      const parent = notebook.castHeads?.[cast.castId];
      const branchId = parent?.branchId ?? crypto.randomUUID();
      const envelope = await createPersona({
        format: 'hf-persona/1',
        castId: cast.castId,
        castRevision: cast.revision,
        branchId,
        parentRevision: parent?.revision ?? null,
        source,
        transfer: {
          ...native.transfer,
          life: parent?.transfer.life ?? initialPersonaLife(cast.castId, branchId, Date.now()),
        },
        limitations: native.limitations,
      });
      const payload = {
        format: 'murmur-history-archive/1',
        notebook,
        native,
        envelope,
        sourceBuildBasis: notebook.fileHistory
          ? 'Imported notebook; original build is not recorded here.'
          : source.build,
        producer: source,
        ownership: 'file export; no shelf claim or upload',
      };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: 'application/json' }));
      a.download = 'murmur-aylin-history.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      status('The complete source archive was downloaded locally. No chapter was claimed.');
    })().catch((e) => status(String(e)));
  });
  el.querySelector('#cast-download')?.addEventListener('click', () => {
    const head = s.castHeads?.[`hf.cast.${role()}.murmur`];
    if (!head) {
      status('No accepted checkpoint for this person yet.');
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(head)], { type: 'application/json' }));
    a.download = `${head.castId}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  return el;
}
