/** One public HF Run and its transactional world replies. This is the building's
 * protocol boundary, not a Person/faculty compatibility layer. Host consequences
 * are staged until HF accepts the complete reply batch. Actor reads stay in HF.
 */

import {
  type ActionResolution,
  type CommunicationResolution,
  createPerson,
  createRun,
  type DeepReadonly,
  exportRun,
  exportRunCopy,
  type HostRequest,
  type Input,
  type InspectQuery,
  inspect,
  type Json,
  type Offer,
  type PersonAuthoring,
  type PreviewQuery,
  preview,
  type Result,
  type Run,
  type RunArchive,
  type RunCopy,
  type RunSpec,
  restoreRunCopy,
  type StepResult,
  step,
  trimRun,
} from '@adam0white/human-framework';

export const HF_MINUTE = 60_000;
export const atMinute = (minute: number): number => {
  const at = minute * HF_MINUTE;
  if (!Number.isSafeInteger(at)) throw new Error('The game time cannot be represented exactly.');
  return at;
};
export function admitted<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code} ${result.error.path}: ${result.error.message}`);
  return result.value;
}
export type BuildingActivity = {
  id: string;
  person: string;
  offer: Offer;
  offerRevision: number;
  start: number;
};
export type BuildingLedger = {
  format: 'stairwell-hf-world/1';
  receipts: number;
  active: BuildingActivity[];
};
export type ActionReply = Pick<ActionResolution, 'disposition' | 'observations' | 'outcome'>;
export type CommunicationReply = Pick<CommunicationResolution, 'emittedItemIds' | 'received'>;
export interface BuildingResolver<W> {
  action(
    world: W,
    request: DeepReadonly<Extract<HostRequest, { kind: 'action' }>>,
    activity: DeepReadonly<BuildingActivity>,
  ): ActionReply;
  communication(
    world: W,
    request: DeepReadonly<Extract<HostRequest, { kind: 'communication' }>>,
  ): CommunicationReply;
}
/** What a save holds: the host world and the run, both taken at the same instant. Play goes on from it at once. */
export type BuildingState<W> = {
  format: 'stairwell-state/1';
  world: W;
  run: RunCopy;
};
/** A game as its seed, its commands and the result they must lead to. Playing it again checks it. */
export type BuildingCheckpoint<W> = {
  format: 'stairwell-engine/2';
  engine: RunCopy['engine'];
  /** Residents who arrived with an earlier history. */
  arrivals: DeepReadonly<PersonAuthoring[]>;
  /** HF's hash of every person, request and clock at this minute. */
  run: string;
  world: W;
};
/** Steps between two recovery copies. It bounds what a rejected action has to play again. */
const RECOVERY_STEPS = 400;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const json = (value: unknown): Json => JSON.parse(JSON.stringify(value)) as Json;
const key = (person: string, revision: number) => `${person}:${revision}`;

function publishWorld(current: unknown, candidate: unknown): unknown {
  if (Array.isArray(current) && Array.isArray(candidate)) {
    for (let index = 0; index < candidate.length; index++)
      current[index] = publishWorld(current[index], candidate[index]);
    current.length = candidate.length;
    return current;
  }
  if (object(current) && object(candidate)) {
    for (const field of Object.keys(current)) if (!Object.hasOwn(candidate, field)) delete current[field];
    for (const field of Object.keys(candidate))
      current[field] = publishWorld(current[field], candidate[field]);
    return current;
  }
  return candidate;
}

function readLedger(current: DeepReadonly<RunArchive['current']>): BuildingLedger {
  const data = current.world.hostState;
  if (
    !object(data) ||
    Object.keys(data).sort().join(',') !== 'active,format,receipts' ||
    data.format !== 'stairwell-hf-world/1' ||
    !Number.isSafeInteger(data.receipts) ||
    (data.receipts as number) < 0 ||
    !Array.isArray(data.active)
  )
    throw new Error('The saved building has an invalid HF world ledger.');
  return structuredClone(data) as unknown as BuildingLedger;
}

export class BuildingRun<W> {
  #run: Run;
  readonly #source: string;
  #world: W;
  #ledger: BuildingLedger;
  #revision: number;
  #now: number;
  #pending: DeepReadonly<StepResult> | undefined;
  #transaction = false;
  #recoveryBase: RunCopy;
  #journal: { until: number; inputs: Input[] }[] = [];
  #recoveryFailed = false;
  readonly #offers = new Map<string, DeepReadonly<readonly Offer[]>>();
  private constructor(
    run: Run,
    world: W,
    source: string,
    ledger: BuildingLedger,
    revision: number,
    at: number,
  ) {
    this.#run = run;
    this.#world = world;
    this.#source = source;
    this.#ledger = ledger;
    this.#revision = revision;
    this.#now = at;
    this.#recoveryBase = this.#keepRecoveryCopy();
  }
  /** The past is dropped from the run here, so every game holds the same recent history, resumed or not. */
  #keepRecoveryCopy(): RunCopy {
    trimRun(this.#run);
    this.#recoveryBase = exportRunCopy(this.#run, { recent: true });
    this.#journal = [];
    return this.#recoveryBase;
  }
  static open<W>(spec: RunSpec, people: readonly PersonAuthoring[], world: W): BuildingRun<W> {
    const authored = structuredClone(spec);
    const ledger: BuildingLedger = {
      format: 'stairwell-hf-world/1',
      receipts: 0,
      active: [],
    };
    authored.world.hostState = json(ledger);
    const run = admitted(createRun(authored));
    for (const person of people) admitted(createPerson(run, person));
    return new BuildingRun(
      run,
      structuredClone(world),
      spec.host.id,
      ledger,
      spec.world.revision,
      spec.start,
    );
  }
  /** Go on from a kept copy. HF refuses a damaged copy, and one that another HF version made. */
  static restore<W>(input: unknown, decodeWorld: (value: unknown) => W): BuildingRun<W> {
    if (
      !object(input) ||
      Object.keys(input).sort().join(',') !== 'format,run,world' ||
      input.format !== 'stairwell-state/1'
    )
      throw new Error('This saved building belongs to another game version.');
    const world = decodeWorld(input.world);
    const run = admitted(restoreRunCopy(input.run));
    const { current, host } = exportRun(run);
    const ledger = readLedger(current);
    const session = new BuildingRun(
      run,
      structuredClone(world),
      host.id,
      ledger,
      current.world.revision,
      current.at,
    );
    if (current.pending.length)
      session.#pending = {
        at: current.at,
        reachedUntil: false,
        events: [],
        boundary: { type: 'world-required', requests: current.pending },
        nextAt: current.at,
      };
    for (const [person, book] of Object.entries(current.offers))
      session.#offers.set(key(person, book.revision), book.offers);
    for (const active of ledger.active)
      session.#offers.set(key(active.person, active.offerRevision), [active.offer]);
    return session;
  }
  get world(): W {
    this.usable();
    return this.#world;
  }
  get now(): number {
    this.usable();
    return this.#now;
  }
  get active(): DeepReadonly<readonly BuildingActivity[]> {
    this.usable();
    return structuredClone(this.#ledger.active);
  }
  get pendingRequests(): DeepReadonly<readonly HostRequest[]> {
    this.usable();
    return this.#pending?.boundary.type === 'world-required'
      ? structuredClone(this.#pending.boundary.requests)
      : [];
  }
  transaction<T>(operation: (candidate: BuildingRun<W>) => T): T {
    this.usable();
    if (this.#transaction) throw new Error('A building action cannot nest another action transaction.');
    if (this.#journal.length > RECOVERY_STEPS) this.#keepRecoveryCopy();
    const published = this.#world,
      base = this.#recoveryBase,
      prefix = this.#journal.length,
      host = structuredClone({
        ledger: this.#ledger,
        revision: this.#revision,
        now: this.#now,
        pending: this.#pending,
        offers: [...this.#offers],
      });
    this.#world = structuredClone(published);
    this.#transaction = true;
    try {
      const result = operation(this);
      this.#world = publishWorld(published, this.#world) as W;
      return result;
    } catch (error) {
      // The kept copy and the exact inputs accepted since are the recovery
      // material, including empty advances and actual host replies.
      try {
        const restored = admitted(restoreRunCopy(base));
        for (const batch of this.#journal.slice(0, prefix)) admitted(step(restored, batch));
        this.#run = restored;
      } catch (cause) {
        this.#recoveryFailed = true;
        throw new Error('The last accepted state could not be restored. Reload to open the last save.', {
          cause,
        });
      }
      this.#world = published;
      this.#ledger = host.ledger;
      this.#revision = host.revision;
      this.#now = host.now;
      this.#pending = host.pending;
      this.#journal.length = prefix;
      this.#offers.clear();
      for (const [id, offers] of host.offers) this.#offers.set(id, offers);
      throw error;
    } finally {
      this.#transaction = false;
    }
  }
  inspect(query: InspectQuery) {
    this.usable();
    return admitted(inspect(this.#run, query));
  }
  preview(query: PreviewQuery) {
    this.usable();
    return admitted(preview(this.#run, query));
  }
  /** The building and its run at one instant, for a save. */
  state(): BuildingState<W> {
    this.usable();
    // An action that is still running may be rejected. Its half-done state is never a save.
    if (this.#transaction) throw new Error('A building cannot be saved during an action.');
    return {
      format: 'stairwell-state/1',
      world: structuredClone(this.#world),
      run: this.#keepRecoveryCopy(),
    };
  }
  checkpoint(): BuildingCheckpoint<W> {
    this.usable();
    const { engine, initial, hashes } = exportRun(this.#run);
    return structuredClone({
      format: 'stairwell-engine/2',
      engine,
      arrivals: initial.people.filter((person) => person.portable),
      run: hashes.current,
      world: this.#world,
    }) as BuildingCheckpoint<W>;
  }
  ingest(until: number, inputs: readonly Input[] = []): DeepReadonly<StepResult> {
    this.usable();
    const batch = { until, inputs: structuredClone(inputs) as Input[] };
    const result = admitted(step(this.#run, batch));
    this.#journal.push(batch);
    // These are accepted host inputs. HF still owns whether and when each offer
    // book is consumed; a request names its exact admitted book revision.
    for (const input of inputs)
      if (input.kind === 'offers.received')
        this.#offers.set(
          key(input.payload.person, input.payload.revision),
          structuredClone(input.payload.offers),
        );
    this.#now = result.at;
    this.#pending = result.boundary.type === 'world-required' ? result : undefined;
    return result;
  }
  private usable(): void {
    if (this.#recoveryFailed)
      throw new Error('This session failed public recovery. Reload to open the last save.');
  }
  advance(
    until: number,
    resolver: BuildingResolver<W>,
    inputs: readonly Input[] = [],
    pending?: DeepReadonly<StepResult>,
  ): DeepReadonly<StepResult> {
    this.usable();
    pending ??= this.#pending;
    if (pending && inputs.length)
      throw new Error('A pending HF boundary cannot resubmit its accepted inputs.');
    let next = pending ?? this.ingest(until, inputs);
    const events = [...next.events];
    for (let boundary = 0; boundary < 10000; boundary++) {
      if (next.boundary.type === 'until') {
        if (!next.reachedUntil || next.at !== until)
          throw new Error('HF did not reach the requested building time.');
        return { ...next, events };
      }
      const candidateWorld = structuredClone(this.#world),
        candidate = structuredClone(this.#ledger);
      let revision = this.#revision;
      const replies: Input[] = [...next.boundary.requests]
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map((request) => {
          const common = {
            id: `receipt:${request.id}`,
            at: request.boundaryAt,
            source: { type: 'host' as const, id: this.#source },
          };
          const prior = revision++;
          candidate.receipts++;
          let reply: Input;
          if (request.kind === 'communication') {
            const actual = resolver.communication(candidateWorld, request);
            reply = {
              ...common,
              kind: 'communication.resolved',
              payload: {
                ...actual,
                requestId: request.id,
                requestHash: request.requestHash,
                worldRevision: prior,
                speaker: request.speaker,
              },
            };
          } else {
            const offered = this.#offers
              .get(key(request.person, request.offerRevision))
              ?.find((o) => o.id === request.offerId);
            const priorActivity = candidate.active.find(
              (a) => a.id === request.activityId && a.person === request.person,
            );
            const active =
              priorActivity ??
              (offered
                ? {
                    id: request.activityId,
                    person: request.person,
                    offer: structuredClone(offered) as Offer,
                    offerRevision: request.offerRevision,
                    start: request.boundaryAt,
                  }
                : undefined);
            if (!active) throw new Error('The building has no admitted offer for this HF request.');
            const actual = resolver.action(candidateWorld, request, active);
            if (request.stage === 'start' && actual.disposition === 'accepted') {
              if (priorActivity) throw new Error('The building already accepted this activity.');
              candidate.active.push(active);
            } else if (request.stage !== 'start') {
              if (!priorActivity) throw new Error('The building cannot finish work it did not accept.');
              candidate.active = candidate.active.filter((a) => a.id !== active.id);
            }
            reply = {
              ...common,
              kind: 'action.resolved',
              payload: {
                ...actual,
                requestId: request.id,
                requestHash: request.requestHash,
                worldRevision: prior,
                person: request.person,
                activityId: request.activityId,
                stage: request.stage,
              },
            };
          }
          reply.payload.worldChange = {
            expectedRevision: prior,
            revision,
            put: [],
            remove: [],
            hostState: json(candidate),
          };
          return reply;
        });
      // A rejection throws before the candidate world/ledger is published. HF
      // owns duplicate-settlement rejection; the host never maintains a rival log.
      const accepted = this.ingest(until, replies);
      // Existing host rules may hold a resident/task reference while submitting
      // an input. Preserve those world references after acceptance; the staged
      // candidate was detached throughout validation and rejection changes none.
      this.#world = publishWorld(this.#world, candidateWorld) as W;
      this.#ledger = candidate;
      this.#revision = revision;
      next = accepted;
      events.push(...accepted.events);
    }
    throw new Error('The building reached its HF request budget without making progress.');
  }
}
