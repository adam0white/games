/** HF4's sole simulation boundary. The kitchen owns availability and actual outcomes. */
import {
  type ActionResolution,
  createPerson,
  createRun,
  type DeepReadonly,
  exportRun,
  exportRunCopy,
  forkRun,
  type HostRequest,
  hasFullHistory,
  type Input,
  type InspectQuery,
  inspect,
  type Offer,
  type PersonAuthoring,
  type PreviewQuery,
  preview,
  type Result,
  type Run,
  type RunArchive,
  type RunCopy,
  type RunSpec,
  replay,
  restoreRun,
  restoreRunCopy,
  type StepResult,
  step,
  trimRun,
} from '@adam0white/human-framework';

export const MINUTE_MS = 60_000;
// /2 settles guest requests before withdrawing their offers and confirms actual starts.
// /1 worlds cannot continue under that changed deterministic host behavior.
export const HF4_HOST = { id: 'pass', edition: 'pass@20', schema: 'pass-hf4/2' } as const;
export function admitted<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code} ${result.error.path}: ${result.error.message}`);
  return result.value;
}
export interface KitchenActivity {
  id: string;
  person: string;
  offer: Offer;
  start: number;
}
export interface KitchenRunState {
  revision: number;
  active: KitchenActivity[];
  completedCount: number;
  completed: {
    sequence: number;
    activity: string;
    person: string;
    action: string;
    at: number;
    status: string;
  }[];
}
/** What the kitchen notes of a closed day. The framework's own journal of the past is not kept in a save. */
export interface ClosedDay {
  day: number;
  trust: { voiceId: string; delta: number }[];
  habits: { action: string; direction: 'up' | 'down' }[];
  actions: { action: string; done: number; prompted: number }[];
}
/** Sunday looks back over one week. */
const DAYS_KEPT = 7;
export interface KitchenCheckpoint {
  schema: 'pass-hf4/2';
  archive: DeepReadonly<RunArchive>;
  ingress: { minute: number; phase: number; serial: number };
  offers: [string, Offer[]][];
  days?: Record<string, ClosedDay[]>;
  pending?: DeepReadonly<StepResult>;
}
/** What this game keeps beside the framework's own copy of the run. */
export interface KitchenRunHost {
  schema: 'pass-hf4/2';
  at: number;
  state: KitchenRunState;
  pending?: DeepReadonly<StepResult>;
  ingress: KitchenCheckpoint['ingress'];
  offers: KitchenCheckpoint['offers'];
  days: Record<string, ClosedDay[]>;
}
export type ActualOutcome = NonNullable<ActionResolution['outcome']>['actual'];
/** A callback reports world facts. It must not mutate the live kitchen during staging. */
export interface KitchenWorld {
  available: (person: string, offer: Offer) => boolean;
  outcome: (activity: KitchenActivity, request: DeepReadonly<HostRequest>) => ActualOutcome;
}
const defaultWorld: KitchenWorld = {
  available: () => true,
  outcome: () => ({ exposures: [], observedProgress: [] }),
};
const freshState = (): KitchenRunState => ({ revision: 0, active: [], completed: [], completedCount: 0 });
// Pass uses one consistent numerical resolution for every HF4 batch, including receipts.
const FIDELITY = { mode: 'daily', dayMs: 86_400_000, anchor: 0 } as const;
const worldData = (s: KitchenRunState) =>
  JSON.parse(JSON.stringify({ active: s.active, completedCount: s.completedCount }));

/** One community Run. Actor state is read through inspect, never through archive internals. */
export class KitchenRun {
  private readonly run: Run;
  private state: KitchenRunState;
  private engineStamp: DeepReadonly<RunArchive>['engine'];
  private ingress = { minute: -1, phase: 0, serial: 0 };
  private offers = new Map<string, Offer[]>();
  private at: number;
  private pending?: DeepReadonly<StepResult>;
  /** Answers to the same question about the same moment. Every accepted step empties it. */
  private answers = new Map<string, unknown>();
  private days: Record<string, ClosedDay[]> = {};

  constructor(spec: RunSpec, people: readonly PersonAuthoring[]) {
    if (JSON.stringify(spec.host) !== JSON.stringify(HF4_HOST)) throw new Error('Wrong Pass host schema.');
    this.run = admitted(createRun(spec));
    for (const p of people) admitted(createPerson(this.run, p));
    this.engineStamp = exportRun(this.run).engine;
    this.at = spec.start;
    this.state = freshState();
  }

  static restore(value: KitchenCheckpoint): KitchenRun {
    if (
      value.schema !== HF4_HOST.schema ||
      value.archive.host.id !== HF4_HOST.id ||
      value.archive.host.edition !== HF4_HOST.edition ||
      value.archive.host.schema !== HF4_HOST.schema
    )
      throw new Error('Keep this file. This kitchen needs a new game.');
    const run = admitted(restoreRun(value.archive));
    return KitchenRun.fromRun(value, run);
  }

  /** A run from the copy this page stored itself. Nothing is played again. A refusal throws. */
  static fromCopy(host: KitchenRunHost, saved: RunCopy): KitchenRun {
    if (host.schema !== HF4_HOST.schema) throw new Error('This kitchen needs a new game.');
    const restored = Object.create(KitchenRun.prototype) as KitchenRun;
    Object.assign(restored, {
      run: admitted(restoreRunCopy(saved)),
      engineStamp: saved.engine,
      at: host.at,
      state: structuredClone(host.state),
      pending: host.pending,
      ingress: { ...host.ingress },
      offers: new Map(structuredClone(host.offers)),
      days: structuredClone(host.days),
      answers: new Map(),
    });
    return restored;
  }

  /** This run as it stands, without the framework's journal of the past: it goes on the same way. The two parts belong together and with the kitchen of the same moment. */
  copy(): { host: KitchenRunHost; run: RunCopy } {
    return {
      host: {
        schema: HF4_HOST.schema,
        at: this.at,
        state: structuredClone(this.state),
        ...(this.pending ? { pending: this.pending } : {}),
        ingress: { ...this.ingress },
        offers: structuredClone([...this.offers]),
        days: structuredClone(this.days),
      },
      run: exportRunCopy(this.run, { recent: true }),
    };
  }

  /** Drops the framework's journal of the past from memory. The run goes on the same way. It cannot be undone. */
  forgetPast() {
    trimRun(this.run);
  }

  /** A second run from this exact moment. Nothing done to it reaches this one. */
  fork(): KitchenRun {
    const copy = Object.create(KitchenRun.prototype) as KitchenRun;
    Object.assign(copy, {
      run: forkRun(this.run),
      engineStamp: this.engineStamp,
      at: this.at,
      state: structuredClone(this.state),
      pending: this.pending,
      ingress: { ...this.ingress },
      offers: new Map(structuredClone([...this.offers])),
      days: structuredClone(this.days),
      answers: new Map(),
    });
    return copy;
  }

  private static fromRun(value: KitchenCheckpoint, run: Run): KitchenRun {
    if (
      value.schema !== HF4_HOST.schema ||
      value.archive.host.id !== HF4_HOST.id ||
      value.archive.host.edition !== HF4_HOST.edition ||
      value.archive.host.schema !== HF4_HOST.schema
    )
      throw new Error('Keep this file. This kitchen needs a new game.');
    const data = value.archive.current.world.hostState as unknown as Omit<KitchenRunState, 'revision'>;
    if (
      !data ||
      !Array.isArray(data.active) ||
      !Number.isSafeInteger(data.completedCount) ||
      data.completedCount < 0 ||
      !Number.isSafeInteger(value.ingress.minute) ||
      !Number.isSafeInteger(value.ingress.phase) ||
      value.ingress.phase < 0 ||
      value.ingress.phase >= MINUTE_MS ||
      !Number.isSafeInteger(value.ingress.serial) ||
      value.ingress.serial < 0
    )
      throw new Error('Invalid kitchen checkpoint. Keep this file and start a new game.');
    for (const a of data.active) {
      if (
        !a ||
        typeof a.id !== 'string' ||
        typeof a.person !== 'string' ||
        !Number.isSafeInteger(a.start) ||
        !a.offer ||
        a.offer.person !== a.person
      )
        throw new Error('Invalid active kitchen work.');
    }
    const restored = Object.create(KitchenRun.prototype) as KitchenRun;
    Object.assign(restored, {
      run,
      engineStamp: value.archive.engine,
      at: value.archive.current.at,
      state: { ...structuredClone(data), completed: [], revision: value.archive.current.world.revision },
      pending: value.pending,
      ingress: structuredClone(value.ingress),
      offers: new Map(structuredClone(value.offers)),
      days: structuredClone(value.days ?? {}),
      answers: new Map(),
    });
    return restored;
  }

  get engine() {
    return this.engineStamp;
  }
  get now() {
    return this.at;
  }
  /** A self-preview must follow the live offer revisions without reserving one. */
  get nextOfferRevision() {
    return this.ingress.serial + 1;
  }
  get active(): readonly KitchenActivity[] {
    return structuredClone(this.state.active);
  }
  /** The step the kitchen still owes an answer to, if any. */
  get unresolved() {
    return this.pending;
  }
  /** The last seven days this person closed. */
  closedDays(person: string): readonly ClosedDay[] {
    return this.days[person] ?? [];
  }
  get completed() {
    return structuredClone(this.state.completed);
  }
  get completedCount() {
    return this.state.completedCount;
  }
  clearCompleted() {
    this.state.completed = [];
  }
  /** The framework's archive holds every step since the start. It is incomplete once the past is dropped. */
  private archive() {
    if (!hasFullHistory(this.run)) throw new Error('This kitchen no longer holds its whole past.');
    return exportRun(this.run);
  }
  checkpoint(): KitchenCheckpoint {
    return {
      schema: HF4_HOST.schema,
      archive: this.archive(),
      ...(this.pending ? { pending: this.pending } : {}),
      ingress: { ...this.ingress },
      offers: [...this.offers].map(([id, offers]) => [id, structuredClone(offers)]),
      days: structuredClone(this.days),
    };
  }
  verify() {
    return admitted(replay(this.archive()));
  }
  inspect(query: InspectQuery) {
    return this.answer('inspect', query, () => admitted(inspect(this.run, query)));
  }
  preview(query: PreviewQuery) {
    return this.answer('preview', query, () => admitted(preview(this.run, query)));
  }
  /** Reading never changes the run, so one moment needs each answer only once. Callers copy what they keep. */
  private answer<T>(kind: string, query: unknown, read: () => T): T {
    const key = `${kind}:${JSON.stringify(query)}`;
    if (!this.answers.has(key)) this.answers.set(key, read());
    return this.answers.get(key) as T;
  }

  /** Persist the exact ingress phase. Never reopen a timestamp already closed by HF. */
  nextInputTime(minute: number): number {
    if (!Number.isSafeInteger(minute) || minute < 0) throw new Error('Invalid kitchen minute.');
    const start = minute * MINUTE_MS;
    const at = Math.max(start, this.at + 1);
    if (at >= start + MINUTE_MS) throw new Error('Too many inputs in this kitchen minute.');
    this.ingress.minute = minute;
    this.ingress.phase = at - start;
    return at;
  }
  input<K extends Input['kind']>(
    kind: K,
    payload: Extract<Input, { kind: K }>['payload'],
    at: number,
  ): Extract<Input, { kind: K }> {
    return {
      id: `pass:${++this.ingress.serial}:${kind}`,
      at,
      source: { type: 'host', id: 'pass' },
      kind,
      payload,
    } as Extract<Input, { kind: K }>;
  }
  decide(
    person: string,
    offers: readonly Offer[],
    minute: number,
    suggestion?: Extract<Input, { kind: 'suggestion.received' }>['payload']['received'],
    world = defaultWorld,
    settleForeground = false,
  ) {
    const at = this.nextInputTime(minute);
    const revision = ++this.ingress.serial;
    const inputs: Input[] = [this.input('offers.received', { person, revision, offers }, at)];
    if (suggestion) inputs.push(this.input('suggestion.received', { person, received: suggestion }, at));
    inputs.push(
      this.input(
        'decision.requested',
        { person, reason: 'kitchen choice', treatment: 'ordinary', offerRevision: revision },
        at,
      ),
    );
    const prior = this.offers;
    this.offers = new Map(prior).set(person, structuredClone([...offers]));
    try {
      const result = this.advance(at, inputs, world);
      // Explicit foreground tasks must survive HF's interrupt/reconsider handover.
      // Ordinary rota work retains its existing minute-by-minute host policy.
      const foreground = settleForeground;
      const handoverAt = foreground ? this.nextInputTime(minute) : undefined;
      const resumed =
        handoverAt === undefined
          ? undefined
          : this.advance(
              handoverAt,
              suggestion && !this.active.some((a) => a.person === person)
                ? [this.input('suggestion.received', { person, received: suggestion }, handoverAt)]
                : [],
              world,
            );
      // Offers are one choice's world facts. Withdraw them before HF's next autonomous decision.
      const clearAt = this.nextInputTime(minute);
      const cleared = this.advance(
        clearAt,
        [this.input('offers.received', { person, revision: ++this.ingress.serial, offers: [] }, clearAt)],
        world,
      );
      return { ...cleared, events: [...result.events, ...(resumed?.events ?? []), ...cleared.events] };
    } catch (error) {
      this.offers = prior;
      throw error;
    }
  }

  /** Every step of the run goes through here, so no closed day is missed. */
  private take(until: number, inputs: readonly Input[]): DeepReadonly<StepResult> {
    const result = admitted(step(this.run, { until, inputs, fidelity: FIDELITY }));
    for (const { person, data } of result.events)
      if (person && data.kind === 'day-closed') {
        const { day, trust, habits, actions } = data.record;
        this.days[person] = [
          ...(this.days[person] ?? []),
          {
            day,
            trust: trust.map(({ voiceId, delta }) => ({ voiceId, delta })),
            habits: habits.map(({ action, direction }) => ({ action, direction })),
            actions: actions.map(({ action, done, prompted }) => ({ action, done, prompted })),
          },
        ].slice(-DAYS_KEPT);
      }
    return result;
  }
  /** Stop after admission when a caller needs to save an unresolved boundary. */
  boundary(until: number, inputs: readonly Input[] = []): DeepReadonly<StepResult> {
    this.answers.clear();
    const result = this.take(until, inputs);
    this.at = result.at;
    this.pending = result.boundary.type === 'world-required' ? result : undefined;
    return result;
  }
  advance(
    until: number,
    inputs: readonly Input[] = [],
    world = defaultWorld,
    pending?: DeepReadonly<StepResult>,
  ): DeepReadonly<StepResult> {
    pending ??= this.pending;
    if (pending && inputs.length) throw new Error('A pending frame cannot resubmit inputs.');
    this.answers.clear();
    let batch = inputs;
    const events: DeepReadonly<StepResult>['events'][number][] = [];
    for (let count = 0; count < 10000; count++) {
      const result = pending ?? this.take(until, batch);
      pending = undefined;
      this.at = result.at;
      events.push(...result.events);
      if (result.boundary.type === 'until') {
        this.pending = undefined;
        return { ...result, events };
      }
      this.pending = result;
      const candidate = structuredClone(this.state);
      const receipts = [...result.boundary.requests]
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map((request) => this.receipt(request, candidate, world));
      // HF validates all receipts atomically. Publish host state only after that admission.
      const accepted = this.take(until, receipts);
      this.state = candidate;
      pending = accepted;
      batch = [];
    }
    throw new Error('Kitchen host did not reach its target.');
  }
  private receipt(
    request: DeepReadonly<HostRequest>,
    candidate: KitchenRunState,
    world: KitchenWorld,
  ): Input {
    const base = {
      requestId: request.id,
      requestHash: request.requestHash,
      worldRevision: candidate.revision,
    };
    const envelope = {
      id: `pass:receipt:${request.id}`,
      at: request.boundaryAt,
      source: { type: 'host' as const, id: 'pass' },
    };
    if (request.kind === 'communication') {
      // The kitchen has no transport here. Game dialogue supplies a separate received-evidence route.
      return {
        ...envelope,
        kind: 'communication.resolved',
        payload: { ...base, speaker: request.speaker, emittedItemIds: [], received: [] },
      };
    }
    const action = { ...base, person: request.person, activityId: request.activityId, stage: request.stage };
    let payload: ActionResolution;
    if (request.stage === 'start') {
      const offer = this.offers.get(request.person)?.find((o) => o.id === request.offerId);
      if (!offer || !world.available(request.person, offer))
        return {
          ...envelope,
          kind: 'action.resolved',
          payload: { ...action, disposition: 'rejected', observations: [] },
        };
      candidate.active.push({
        id: request.activityId,
        person: request.person,
        offer: structuredClone(offer),
        start: request.boundaryAt,
      });
      payload = { ...action, disposition: 'accepted', observations: [] };
    } else {
      const index = candidate.active.findIndex(
        (a) => a.id === request.activityId && a.person === request.person,
      );
      const active = candidate.active[index];
      if (!active) throw new Error('Kitchen has no accepted activity for this receipt.');
      const status = request.stage === 'interrupt' ? ('interrupted' as const) : ('completed' as const);
      candidate.active.splice(index, 1);
      candidate.completed.push({
        sequence: ++candidate.completedCount,
        activity: active.id,
        person: active.person,
        action: active.offer.actionId,
        at: request.boundaryAt,
        status,
      });
      payload = {
        ...action,
        disposition: status,
        observations: [],
        outcome: {
          activityId: active.id,
          offerId: active.offer.id,
          actionId: active.offer.actionId,
          start: active.start,
          end: request.boundaryAt,
          status,
          evidenceId: `pass:outcome:${request.id}`,
          summary: 'The kitchen recorded the actual work.',
          actual: world.outcome(active, request),
          fulfills: [],
          advances: [],
        },
      };
    }
    const expectedRevision = candidate.revision++;
    payload.worldChange = {
      expectedRevision,
      revision: candidate.revision,
      put: [],
      remove: [],
      hostState: worldData(candidate),
    };
    return { ...envelope, kind: 'action.resolved', payload };
  }
}
