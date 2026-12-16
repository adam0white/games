/** Whole kitchen ownership and pinned exports. Title entry is read-only; files never acquire ownership. */
import {
  anchorPersonaLife,
  canonicalCast,
  canonicalPersona,
  claimCastChapterBatch,
  closePersonaBranch,
  createPersona,
  initialPersonaLife,
  type PersonaEnvelope,
  type PersonaLife,
  type PersonaRequest,
  personaChannel,
  portablePassport,
  portableWriteBlockers,
  validatePersona,
  watchPersonaCheckpoint,
} from '@adam0white/lab-client';
import { personaControls } from '@adam0white/lab-kit';
import { shelfWait } from '../../../../shared/shelf-wait.ts';
import {
  AUTHORITY,
  AUTHORITY_REFUSAL,
  CAST,
  type KitchenChapter,
  keyOf,
  requireChapterAuthority,
  validateKitchenChapter,
} from '../sim/cast-chapter.ts';
import { hf4KitchenTransfer, prepareHF4KitchenChapter } from '../sim/hf4-cast.ts';
import {
  type Export,
  exportRun,
  GAME_VERSION,
  type GameState,
  newGameSlices,
  type Said,
} from '../sim/kitchen.ts';
import { drain, type Slices } from '../sim/slices.ts';
import { lab } from './lab.ts';
import { labRecord } from './lab-record.ts';
import { unseenSpeech } from './speech.ts';
import { isWorking } from './working.ts';

export interface OneCastRow {
  v: 1;
  probe: 'zeynep';
  arm: 'continuing';
  scope: 'shared' | 'file' | 'local';
  castId: string;
  branchId: string;
  revision: string;
  parentRevision: string | null;
  stage: 'checkpoint' | 'admitted';
  outcome: 'accepted';
}
export interface SkippedCast {
  castId: string;
  reason: string;
}
const skippedReason = 'They start fresh here. Their stories from other games stay as they were.';
export interface ContinuitySave {
  authority?: typeof AUTHORITY;
  skipped?: SkippedCast[];
  envelope: PersonaEnvelope | null;
  oneCast: OneCastRow[];
  ownedHeads?: Record<string, PersonaEnvelope>;
  recordingGroup?: PersonaEnvelope[];
  fileUnlinked?: boolean;
  fileOrigin?: boolean;
  localOnly?: boolean;
  recordingKey?: string;
  importedHistory?: boolean;
  scope?: 'shared' | 'file' | 'local';
}
export type ContinuityExport = Export & { continuity?: ContinuitySave; oneCast?: OneCastRow[] };
export function guardedContinuity(state: GameState, value?: ContinuitySave) {
  if (state.castChapter && !value) {
    const { inputs, claims, actors, portable } = state.castChapter;
    const carried = [inputs, claims, actors, portable].some((x) => Object.keys(x ?? {}).length);
    return {
      // Nobody came from another game, so there is no story to own and the file needs no record of one.
      ...(carried ? {} : { authority: AUTHORITY, skipped: [] }),
      envelope: null,
      oneCast: [],
      fileUnlinked: true,
      fileOrigin: true,
      importedHistory: true,
    } satisfies ContinuitySave;
  }
  return value;
}
export function continuity(
  getState: () => GameState | null,
  save: () => unknown,
  _load: (s: GameState) => void,
) {
  const shelf = personaChannel();
  const ready = shelf.ready.then(() => shelf.setEnabled(true));
  let heads: Record<string, PersonaEnvelope> = {},
    group: PersonaEnvelope[] = [],
    rows: OneCastRow[] = [];
  let active = false;
  let skipped: SkippedCast[] = [];
  const assertActive = (state: GameState) => {
    requireChapterAuthority(state.castChapter);
    if (
      !active ||
      canonicalPersona(state.castChapter?.skipped?.slice().sort()) !==
        canonicalPersona(skipped.map((item) => item.castId).sort())
    )
      throw new Error(AUTHORITY_REFUSAL);
  };
  const isSkipped = (castId: string) => skipped.some((item) => item.castId === castId);
  const skippedMessage = () => {
    const names = skipped.map((item) => canonicalCast(item.castId).name);
    if (!names.length) return '';
    const joined = names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
    return names.length === 1
      ? `${joined} could not bring their saved story into this kitchen. They start fresh here. Their story from the other game stays as it was.`
      : `${joined} could not bring their saved stories into this kitchen. They start fresh here. Their stories from other games stay as they were.`;
  };
  let labDetails = '';
  const labStatus = () =>
    message +
    (new URLSearchParams(window.location.search).get('lab') === '1' && labDetails
      ? ` Details: ${labDetails}`
      : '');
  let localOnly = false;
  let fileOrigin = false,
    fileUnlinked = false,
    importedHistory = false,
    recordingKey: string | undefined;
  let generation = 0,
    message = '',
    stopTracking: (() => void) | undefined;
  let pending: PersonaEnvelope | null = null;
  let chain = Promise.resolve();
  const source = () => ({
    game: 'pass',
    build: lab.build().c ?? 'local',
    engine: '4.17.0',
    rules: 'pass-19',
  });
  const emit = () => window.dispatchEvent(new Event('pass-continuity'));
  const report = (s: string) => {
    message = s;
    emit();
  };
  const data = (): ContinuitySave => ({
    authority: AUTHORITY,
    envelope: heads['hf.cast.zeynep.pass'] ?? null,
    skipped: structuredClone(skipped),
    oneCast: structuredClone(rows),
    ownedHeads: structuredClone(heads),
    recordingGroup: structuredClone(group),
    fileOrigin,
    localOnly,
    fileUnlinked,
    recordingKey,
    importedHistory,
    scope: fileOrigin ? 'file' : 'shared',
  });
  const assembled = (make: (s: GameState) => Export): ContinuityExport | null => {
    const s = getState();
    if (isWorking()) return null;
    if (s) {
      try {
        assertActive(s);
      } catch {
        return null;
      }
    }
    return s
      ? {
          ...make(s),
          continuity: data(),
          oneCast: structuredClone(rows),
        }
      : null;
  };
  const run = () => assembled((s) => exportRun(s, '4.17.0'));
  /** What the lab is told about this run, or null when there is nothing it may be told. */
  const record = () => {
    const s = getState();
    if (!s || isWorking()) return null;

    try {
      assertActive(s);
    } catch {
      return null;
    }

    return labRecord(s, '4.17.0', rows);
  };
  /** The lab's clock asks every minute. A kitchen that has not moved has nothing new to send. */
  let sent = '';
  const recorded = () => {
    const now = record();
    const moment = now && `${now.seed}/${now.minute}/${now.inputs.length}/${now.summary.phase}`;
    if (!now || !moment || moment === sent) return null;
    sent = moment;
    return now;
  };
  let heard: Said | undefined;
  const releaseProjection = (s: GameState, id: string) => {
    const saved = s.releasedCastProjections?.[id];
    if (!saved) throw new Error('The release checkpoint is missing. Keep the original notebook.');
    if ('unavailable' in saved)
      throw new Error('The release source cannot be saved. Keep the original notebook.');
    return saved;
  };
  const track = () => {
    const state = getState();
    if (state) {
      try {
        assertActive(state);
      } catch {
        return;
      }
    }
    stopTracking?.();
    sent = '';
    stopTracking = lab.trackRun(recorded, {
      runKey: () => getState()?.seed ?? 'title',
      getLogs: () => {
        const lines = unseenSpeech(getState()?.said ?? [], heard).slice(-40);
        heard = lines.at(-1) ?? heard;
        return lines.map((l) => l.text);
      },
    });
  };
  // Recording and automatic linkage belong to the SDK's single recording switch.
  // They must never delay or cancel fictional admission/checkpoint ownership.
  const gate = async () => {
    lab.setPersonaRecording(null);
  };
  async function restore(
    value?: ContinuitySave,
    fromFile = false,
    savedRun = false,
    incomingState?: GameState,
  ) {
    await ready;
    const epoch = ++generation;
    stopTracking?.();
    active = false;
    const loadingState = incomingState ?? getState();
    if (loadingState) {
      requireChapterAuthority(loadingState.castChapter);
      if (
        value?.authority !== AUTHORITY ||
        !Array.isArray(value.skipped) ||
        canonicalPersona(value.skipped.map((item) => item.castId).sort()) !==
          canonicalPersona(loadingState.castChapter?.skipped?.slice().sort())
      )
        throw new Error(AUTHORITY_REFUSAL);
    }
    const nextSkipped = (value?.skipped ?? []).map((item) => {
      keyOf(item.castId);
      return { castId: item.castId, reason: skippedReason };
    });
    if (new Set(nextSkipped.map((item) => item.castId)).size !== nextSkipped.length)
      throw new Error(AUTHORITY_REFUSAL);
    const refused = new Set(nextSkipped.map((item) => item.castId));
    const incoming: Record<string, PersonaEnvelope> = {};
    for (const [id, p] of Object.entries(value?.ownedHeads ?? {})) {
      keyOf(id);
      if (refused.has(id)) throw new Error('A skipped person cannot own a kitchen story.');
      const checked = await validatePersona(p);
      if (checked.castId !== id || checked.source.game !== 'pass')
        throw new Error('Invalid local ownership receipt.');
      incoming[id] = checked;
    }
    let restoredGroup = await Promise.all(
      (value?.recordingGroup ?? Object.values(incoming)).map(validatePersona),
    );
    if (restoredGroup.some((person) => refused.has(person.castId)))
      throw new Error('A skipped person cannot join the recording group.');
    if (epoch !== generation) throw new Error('Notebook replaced during load.');
    const state = incomingState;
    if (
      state?.castChapter?.inputs.some((input) => refused.has(input.parent.castId)) ||
      state?.castChapter?.claims?.some((person) => refused.has(person.castId))
    )
      throw new Error('A skipped person cannot have an admitted kitchen source.');
    if (state?.castChapter) await validateKitchenChapter(state.castChapter);
    if (state && !fromFile && !value?.fileOrigin) {
      const expected = Object.values(incoming);
      if (
        expected.length &&
        canonicalPersona(expected.map((p) => p.revision).sort()) !==
          canonicalPersona(restoredGroup.map((p) => p.revision).sort())
      )
        throw new Error('Recording group differs from the owned kitchen group.');
      for (const head of expected) {
        const initial = state.castChapter?.claims?.find((p) => p.castId === head.castId);
        if (initial && initial.branchId !== head.branchId)
          throw new Error('Saved ownership belongs to a different branch.');
        if (initial?.revision === head.revision) continue;
        const person = state.people.find((p) => p.id === keyOf(head.castId));
        const receipt = head.transfer.checkpoint as { checkpointDigest?: string } | undefined;
        if (
          !person ||
          (head.terminal
            ? person.body.alive
            : !state.releasedCast?.includes(person.id) ||
              receipt?.checkpointDigest !==
                (await hf4KitchenTransfer(person, releaseProjection(state, person.id))).checkpoint
                  .checkpointDigest)
        )
          throw new Error('Saved receipt does not match the played kitchen checkpoint.');
      }
      for (const initial of state.castChapter?.claims ?? [])
        if (!incoming[initial.castId] && !fromFile && !value?.fileOrigin)
          throw new Error('Loaded chapter is missing an accepted owned head.');
    }
    if (epoch !== generation) throw new Error('Notebook replaced during load.');
    if (!restoredGroup.length && state?.castChapter)
      restoredGroup = structuredClone(
        state.castChapter.claims ?? state.castChapter.inputs.map((i) => i.parent),
      );
    skipped = nextSkipped;
    localOnly = value?.localOnly === true;
    heads = fromFile || value?.fileOrigin ? {} : incoming;
    group = restoredGroup;
    fileOrigin = fromFile || value?.fileOrigin === true;
    fileUnlinked = fileOrigin || value?.fileUnlinked === true;
    importedHistory =
      fromFile || value?.importedHistory === true || !!state?.castChapter || (savedRun && !value);
    recordingKey = fileOrigin
      ? `pass-file-${crypto.randomUUID()}`
      : (value?.recordingKey ?? `pass-group-${crypto.randomUUID()}`);
    rows = structuredClone(value?.oneCast ?? []);
    pending = null;
    active = !!loadingState;
    await gate();
    report(skippedMessage());
  }
  async function fresh(
    seed: number,
    make: (work: Slices<GameState>) => GameState | Promise<GameState> = drain,
  ): Promise<GameState> {
    const wait = shelfWait();
    // Without an answer the claim below refuses at once, and the cooks start fresh.
    const answers = await wait.until(ready).then(
      () => true,
      () => false,
    );
    const epoch = ++generation;
    // Stage admission before replacing the current notebook's ownership receipts.
    const reset = () => {
      stopTracking?.();
      active = true;
      heads = {};
      skipped = [];
      message = '';
      group = [];
      rows = [];
      localOnly = false;
      fileOrigin = false;
      fileUnlinked = false;
      importedHistory = false;
      pending = null;
      recordingKey = `pass-group-${crypto.randomUUID()}`;
      lab.setPersonaRecording(null);
      lab.allowPersonaRecording(false);
    };
    const freshLocal = async () => {
      const next = await make(newGameSlices(seed, GAME_VERSION));
      if (epoch !== generation) throw new Error('Notebook replaced during admission.');
      reset();
      localOnly = true;
      await gate();
      return next;
    };
    if (
      (answers && !shelf.enabled) ||
      (typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname))
    ) {
      wait.end();
      return freshLocal();
    }
    let chapter: Awaited<ReturnType<typeof claimCastChapterBatch<KitchenChapter>>>;
    try {
      chapter = await claimCastChapterBatch(
        {
          request: <T>(request: PersonaRequest) => {
            const reply = () => shelf.request<T>(request);
            // Only the read has the short limit. A claim that was sent is not abandoned early.
            return request.action === 'prepareBatch' ? wait.until(reply()) : reply();
          },
        },
        CAST.map((c) => c.castId),
        source(),
        (inputs) => prepareHF4KitchenChapter(inputs, seed),
        {
          isCurrent: () => epoch === generation,
          admitPerson: async (input) => {
            await prepareHF4KitchenChapter([input], seed);
          },
        },
      );
    } catch (error) {
      if (epoch !== generation || !String(error).includes('Shelf unavailable')) throw error;
      // The other games' stories live on another page, which can be slow or blocked. After one slow load
      // every request fails until a reload. The stories are an extra, so the game starts without them and
      // never writes to them. A real conflict about who holds a story still refuses.
      labDetails = String(error);
      const next = await freshLocal();
      report(
        'These cooks also appear in other games. Their stories from those games could not be opened here, so this kitchen starts without them.',
      );
      return next;
    } finally {
      wait.end();
    }
    if (epoch !== generation) throw new Error('Notebook replaced during admission.');
    if (chapter) {
      chapter.initial.claims = structuredClone(chapter.claims);
      if (chapter.blocked.length) chapter.initial.skipped = chapter.blocked.map((item) => item.castId);
    }
    const next = await make(newGameSlices(seed, GAME_VERSION, chapter?.initial));
    reset();
    if (!chapter) {
      await gate();
      return next;
    }
    skipped = chapter.blocked.map((item) => ({ castId: item.castId, reason: skippedReason }));
    heads = Object.fromEntries(chapter.claims.map((p) => [p.castId, p]));
    group = chapter.claims;
    importedHistory = chapter.inputs.length > 0;
    await gate();
    if (epoch !== generation) throw new Error('Notebook replaced during admission.');
    if (chapter.blocked.length) {
      report(skippedMessage());
    } else if (chapter.inputs.length) {
      report('The cooks remember their earlier experiences. Their other jobs and family duties still apply.');
    }
    return next;
  }
  async function chooseRecording(_value: boolean) {
    // Compatibility callback; current personaControls exposes continuity only.
  }
  async function checkpointNow() {
    await ready;
    const s = getState(),
      epoch = generation;
    if (isWorking() || !s || !shelf.enabled || fileOrigin || localOnly) return;

    try {
      assertActive(s);
    } catch {
      return;
    }

    const minute = s.minute;
    const blockedWrites: string[] = [];
    const canWritePortable = (cast: (typeof CAST)[number]) => {
      const blockers = portableWriteBlockers(cast.castId, 'pass');
      if (!blockers.length) return true;
      labDetails = `${cast.name}: ${blockers.join(', ')}`;
      const notice = `${cast.name}'s story could not be saved for another game yet. Their saved story stays as it was.`;
      blockedWrites.push(notice);
      report(blockedWrites.join(' '));
      return false;
    };
    for (const cast of CAST) {
      // Local substitutes never publish for a refused shelf identity, including after reload.
      if (isSkipped(cast.castId)) continue;
      const id = keyOf(cast.castId),
        p = s.people.find((p) => p.id === id),
        parent = heads[cast.castId];
      if (!p) continue;
      if (!p.body.alive && !s.releasedCast?.includes(id)) {
        if (parent && !parent.terminal) {
          if (portablePassport(parent) && !canWritePortable(cast)) continue;
          const terminal = await closePersonaBranch(parent, source(), p.now);
          if (epoch !== generation || getState() !== s) return;
          await shelf.request({ action: 'put', envelope: terminal });
          if (epoch === generation) {
            heads[cast.castId] = terminal;
            group = Object.values(heads);
            save();
            await gate();
          }
        }
        continue;
      }
      if (!s.releasedCast?.includes(id)) continue;
      try {
        if (!canWritePortable(cast)) continue;
        const transfer = await hf4KitchenTransfer(p, releaseProjection(s, id));
        if (
          epoch !== generation ||
          getState() !== s ||
          s.minute !== minute ||
          (await hf4KitchenTransfer(p, releaseProjection(s, id))).checkpoint.checkpointDigest !==
            transfer.checkpoint.checkpointDigest
        )
          return;
        const old = parent?.transfer.checkpoint as { checkpointDigest?: string } | undefined;
        if (old?.checkpointDigest === transfer.checkpoint.checkpointDigest) continue;
        const branchId = parent?.branchId ?? crypto.randomUUID(),
          life = parent?.transfer.life as PersonaLife | undefined;
        const envelope = await createPersona({
          format: 'hf-persona/1',
          castId: cast.castId,
          castRevision: canonicalCast(cast.castId).revision,
          branchId,
          parentRevision: parent?.revision ?? null,
          source: source(),
          transfer: {
            ...transfer,
            life: life
              ? anchorPersonaLife(life, cast.castId, Date.now())
              : initialPersonaLife(cast.castId, branchId, Date.now()),
          },
          limitations: transfer.limitations,
        });
        if (epoch !== generation || s.minute !== minute) return;
        try {
          await shelf.request({ action: 'put', envelope });
        } catch {
          pending = envelope;
          report(
            `${cast.name}: this browser already has a newer saved copy of ${cast.name}. Download this copy, or start a separate story from it. The game will not replace the newer copy.`,
          );
          continue;
        }
        if (epoch !== generation) return;
        heads[cast.castId] = envelope;
        group = Object.values(heads);
        importedHistory = true;
        save();
        await gate();
        track();
        report(`${cast.name}: progress from this kitchen is saved. Their family duties still apply.`);
      } catch (error) {
        labDetails = String(error);
        report(`${cast.name}'s progress could not be saved this time. Your game continues.`);
      }
    }
    if (blockedWrites.length) report(blockedWrites.join(' '));
  }
  const checkpoint = () => {
    chain = chain
      .then(checkpointNow)
      .catch(() => report('This progress could not be saved this time. Your game continues.'));
    return chain;
  };
  const download = (value: unknown, name: string) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  function controls() {
    const section = personaControls({
      enabled: shelf.enabled,
      setEnabled: (value) => {
        shelf.setEnabled(value);
        emit();
      },
      recordingAllowed: lab.personaRecordingAllowed,
      allowRecording: (value) => {
        void chooseRecording(value);
      },
    });
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = labStatus();
    section.append(status);
    const update = () => {
      if (section.isConnected) status.textContent = labStatus();
      else window.removeEventListener('pass-continuity', update);
    };
    window.addEventListener('pass-continuity', update);
    for (const cast of CAST) {
      const p = getState()?.people.find((p) => p.id === keyOf(cast.castId));
      if (!p) continue;
      const b = document.createElement('button');
      b.textContent = `Download ${cast.name}’s saved record`;
      b.disabled = !heads[cast.castId];
      b.onclick = () => download(heads[cast.castId], `pass-${p.id}-person.json`);
      section.append(b);
    }
    if (pending) {
      const b = document.createElement('button');
      b.textContent = 'Download the unsaved progress';
      b.onclick = () => download(pending, 'pass-refused-person.json');
      section.append(b);
      const fork = document.createElement('button');
      fork.textContent = 'Start a separate story from this point';
      fork.onclick = () => {
        chain = chain
          .then(async () => {
            const candidate = pending,
              epoch = generation;
            const state = getState();
            if (state) {
              try {
                assertActive(state);
              } catch {
                return;
              }
            }
            if (!candidate || isSkipped(candidate.castId) || fileOrigin || localOnly) return;
            if (portablePassport(candidate) && portableWriteBlockers(candidate.castId, 'pass').length) return;
            const { revision: _revision, ...body } = candidate;
            const alternative = await createPersona({
              ...body,
              branchId: crypto.randomUUID(),
              parentRevision: null,
            });
            if (epoch !== generation || candidate !== pending || isSkipped(candidate.castId)) return;
            await shelf.request({ action: 'put', envelope: alternative, fork: true });
            if (epoch !== generation) return;
            heads[alternative.castId] = alternative;
            group = Object.values(heads);
            pending = null;
            await gate();
            save();
            report('A separate story is now active. The earlier story is still kept.');
          })
          .catch(() => report('The separate story could not be saved. Keep its file.'));
      };
      section.append(fork);
    }
    return section;
  }
  return {
    local: async () => {
      await ready;
      ++generation;
      stopTracking?.();
      heads = {};
      group = [];
      rows = [];
      skipped = [];
      pending = null;
      message = '';
      fileOrigin = false;
      fileUnlinked = false;
      importedHistory = false;
      recordingKey = `pass-local-${crypto.randomUUID()}`;
      localOnly = true;
      active = true;
      await gate();
    },
    ready,
    assertActive,
    data,
    run,
    record,
    recorded,
    restore,
    fresh,
    controls,
    chooseRecording,
    checkpoint,
    track,
    get skippedMessage() {
      return skippedMessage();
    },
    get message() {
      return message;
    },
    startWatching: () => watchPersonaCheckpoint(checkpoint),
  };
}
