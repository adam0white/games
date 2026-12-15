/** DOM fault controls only. No browser, storage service or shelf is launched. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { completeBuildingTask, openBuilding } from '../src/sim/hf-game.ts';
import { planDay } from '../src/sim/hf-world.ts';
import { nativeNotebook } from '../src/ui/native-notebook.ts';

const io = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  recoveries: vi.fn(),
  read: vi.fn(),
  update: vi.fn(),
  validate: vi.fn(),
  mode: 'native' as 'native' | 'file',
  candidate: undefined as ReturnType<typeof openBuilding> | undefined,
  dialog: false,
  progress: false,
  invalidate: vi.fn(),
  gate: vi.fn(),
  recoveryBusy: false,
  arrive: vi.fn(),
  AdmissionFailure: class extends Error {
    constructor(
      cause: Error,
      readonly submitted: boolean,
      readonly accepted: boolean,
      readonly recoveryKey?: string,
    ) {
      super(cause.message);
    }
  },
}));
vi.mock('@adam0white/lab-kit', () => ({ telemetryNotice: () => null }));
vi.mock('../src/ui/lab.ts', () => ({
  get fileMode() {
    return io.mode;
  },
  lab: {
    captureSave: vi.fn(),
    setPersonaRecording: vi.fn(),
    trackRun: vi.fn(),
  },
  labScreen: vi.fn(),
  downloadRun: vi.fn(),
  downloadRawRun: vi.fn(),
  gameMenu: vi.fn(),
  openFeedback: vi.fn(),
  setRunDownload: vi.fn(),
}));
vi.mock('../src/ui/native-storage.ts', async (original) => ({
  ...(await original<object>()),
  loadNativeSaved: io.load,
  saveNativeJournal: io.save,
}));
vi.mock('../src/ui/native-owner.ts', () => {
  // These controls deliberately install local, faulted host worlds. Production
  // has no local fallback; its owner protocol is exercised in native-owner.test.
  return {
    bindNativeOwner: vi.fn(),
    nativeOwner: (world: Parameters<typeof nativeNotebook>[0]) => ({
      journal: async () => ({ token: 1, world }),
      commitJournal: async () => {},
      snapshot: async (receipts: unknown) =>
        (await import('../src/ui/native-notebook.ts')).nativeNotebook(world, receipts),
      update: async (operation: unknown) => {
        await io.update(operation);
        return { world };
      },
      dispose: vi.fn(),
      promote: vi.fn(),
      disposed: false,
      export: async () => ({ complete: 'fault-control packet' }),
    }),
    createNativeOwner: () => ({
      update: async (operation: { input: unknown }, onProgress?: (done: number | null) => void) => {
        await io.read(operation.input, ...(io.progress ? [onProgress] : []));
        if (io.candidate) return { world: io.candidate, provenance: {} };
        throw Error('This fault control does not accept a replacement.');
      },
      dispose: vi.fn(),
      promote: vi.fn(),
      disposed: false,
    }),
  };
});
vi.mock('../src/ui/native-cast-continuity.ts', () => ({
  AdmissionFailure: io.AdmissionFailure,
  arrive: io.arrive,
  installContinuity: vi.fn(),
  invalidateContinuity: io.invalidate,
  recoveryPending: () => io.recoveryBusy,
  validateContinuity: io.validate,
  gateContinuity: io.gate,
  acknowledgeContinuity: vi.fn(),
  checkpointContinuity: vi.fn(),
  castReceipts: () => undefined,
  restoreCastReceipts: vi.fn(),
  acceptedCastRecoveries: io.recoveries,
}));
class ElementStub {
  children: ElementStub[] = [];
  id = '';
  className = '';
  private html = '';
  private selected = new Map<string, ElementStub>();
  private listeners = new Map<string, (() => unknown)[]>();
  get innerHTML() {
    return this.html;
  }
  set innerHTML(value: string) {
    this.html = value;
    this.selected.clear();
  }
  textContent = '';
  hidden = false;
  open = false;
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  constructor(readonly tag: string) {}
  append(...children: ElementStub[]) {
    this.children.push(...children);
  }
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  addEventListener(name: string, listener: () => unknown) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
  }
  click() {
    this.fire('click');
  }
  fire(event: string) {
    for (const listener of this.listeners.get(event) ?? []) listener();
  }
  querySelector(selector: string): ElementStub | null {
    const attribute = /^\[([a-z-]+)(?:="?([^"\]]+)"?)?\]$/.exec(selector);
    const present =
      attribute &&
      (attribute[2]
        ? this.innerHTML.includes(`${attribute[1]}="${attribute[2]}"`)
        : this.innerHTML.includes(attribute[1] ?? ''));
    if (
      (selector === 'input' && this.innerHTML.includes('<input')) ||
      present ||
      (selector === '.new-confirm' && this.innerHTML.includes('class="new-confirm"'))
    ) {
      if (!this.selected.has(selector)) {
        const found = new ElementStub('button');
        found.hidden = selector === '.new-confirm';
        this.selected.set(selector, found);
      }
      return this.selected.get(selector) ?? null;
    }
    return (
      this.children.find(
        (child) =>
          child.tag === selector ||
          (selector === '[data-save-status]' && Object.hasOwn(child.dataset, 'saveStatus')),
      ) ?? null
    );
  }
  querySelectorAll() {
    return [];
  }
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
  remove() {}
}
let body: ElementStub, app: ElementStub;
beforeEach(() => {
  vi.resetModules();
  io.load.mockReset();
  io.save.mockReset();
  io.recoveries.mockReset();
  io.read.mockReset();
  io.update.mockReset();
  io.validate.mockReset();
  io.mode = 'native';
  io.candidate = undefined;
  io.dialog = false;
  io.progress = false;
  io.invalidate.mockReset();
  io.gate.mockReset();
  io.recoveryBusy = false;
  io.arrive.mockReset();
  body = new ElementStub('body');
  app = new ElementStub('main');
  app.id = 'app';
  body.append(app);
  vi.stubGlobal('document', {
    body,
    createElement: (name: string) => new ElementStub(name),
    getElementById: (id: string) => body.children.find((element) => element.id === id) ?? null,
    querySelectorAll: () => [],
    querySelector: () => (io.dialog ? {} : null),
    fonts: { addEventListener() {} },
    addEventListener() {},
  });
  vi.stubGlobal('window', { addEventListener() {} });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('requestAnimationFrame', vi.fn());
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
test('a failed complete worker check leaves the title and original notebook unchanged', async () => {
  const packet = nativeNotebook(openBuilding(7));
  packet.engine.world.k.money += 123;
  const before = structuredClone(packet);
  io.load.mockResolvedValue(packet);
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  expect(app.innerHTML).toContain('Check and continue');
  io.read.mockRejectedValue(Error('The complete replay refused the forged host state.'));
  await _debug.continueNotebook(packet);
  expect(body.children.some((element) => element.tag === 'dialog' && element.open)).toBe(true);
  expect(app.innerHTML).toContain('Check and continue');
  expect(packet).toEqual(before);
  expect(io.save).not.toHaveBeenCalled();
  expect(_debug.s).toBeNull();
});
test('a failed recovery-store read cannot prevent the primary error dialog', async () => {
  io.recoveries.mockRejectedValue(Error('IDB unavailable'));
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.showLoadError(
    new io.AdmissionFailure(Error('lost reply'), true, false, 'recovery'),
    'The game could not start.',
  );
  const dialog = body.children.find((element) => element.tag === 'dialog');
  expect(dialog?.open).toBe(true);
  const words = (element: ElementStub): string => element.textContent + element.children.map(words).join(' ');
  expect(words(dialog as ElementStub)).toContain('Recovery records could not be read');
  expect(words(dialog as ElementStub)).toContain('Your saved notebook has not been replaced.');
  expect(words(dialog as ElementStub)).toContain('Back');
});
test('normal title storage failures have a visible save-status and download action', async () => {
  io.load.mockRejectedValue(Error('private technical failure'));
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  const status = body.children.find((element) => element.id === 'native-save-status');
  expect(status?.hidden).toBe(false);
  expect(status?.children[0]?.textContent).toBe(
    'The saved notebook could not be checked. Retry later or confirm before beginning a new game.',
  );
  expect(status?.children[1]?.textContent).toBe('Download this run');
  expect(status?.children[1]?.hidden).toBe(true);
  expect(status?.children[0]?.textContent).not.toContain('private technical');
});

test('unreadable IDB content downloads unchanged and needs explicit replacement', async () => {
  const { UnreadableNativeSaveError } = await import('../src/ui/native-storage.ts');
  const raw = { format: 'unsupported/99', state: { original: ['keep'] } };
  io.load.mockRejectedValue(new UnreadableNativeSaveError(raw, Error('Unsupported version')));
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  expect(app.innerHTML).toContain('Download unopened notebook');
  app.querySelector('[data-download-unopened]')?.click();
  const { downloadRawRun } = await import('../src/ui/lab.ts');
  expect(downloadRawRun).toHaveBeenCalledWith(raw);
  app.querySelector('[data-a=new]')?.click();
  expect(app.querySelector('.new-confirm')?.hidden).toBe(false);
  expect(io.arrive).not.toHaveBeenCalled();
  expect(io.save).not.toHaveBeenCalled();
});

test('an unknown saved presence needs confirmation and advertises no invented download', async () => {
  io.load.mockRejectedValue(Error('Storage get failed'));
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  app.querySelector('[data-a=new]')?.click();
  expect(app.querySelector('.new-confirm')?.hidden).toBe(false);
  expect(io.arrive).not.toHaveBeenCalled();
  const status = body.children.find((element) => element.id === 'native-save-status');
  expect(status?.children[1]?.hidden).toBe(true);
});

test('startup retains even a null unreadable record for download and confirmation', async () => {
  const { UnreadableNativeSaveError } = await import('../src/ui/native-storage.ts');
  io.load.mockRejectedValue(new UnreadableNativeSaveError(null, Error('Invalid envelope')));
  const { start } = await import('../src/ui/app.ts');
  await start();
  app.querySelector('[data-download-unopened]')?.click();
  const { downloadRawRun } = await import('../src/ui/lab.ts');
  expect(downloadRawRun).toHaveBeenCalledWith(null);
  app.querySelector('[data-a=new]')?.click();
  expect(io.arrive).not.toHaveBeenCalled();
});

test('retry after shared-month validation timeout continues that notebook', async () => {
  const world = openBuilding(7, 'stairwell@18');
  world.phase = 'night';
  const packet = nativeNotebook(world);
  io.load.mockImplementation(async (onRead) => {
    onRead('month-revision');
    return packet;
  });
  io.candidate = world;
  io.validate.mockRejectedValueOnce(Error('Character history network timeout'));
  // If Try again starts a new run, let it reach the journal write.
  const week = openBuilding(8, 'stairwell@17');
  week.phase = 'night';
  io.arrive.mockResolvedValue(week);
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  app.querySelector('[data-a=continue]')?.click();
  const findRetry = (element: ElementStub): ElementStub | undefined =>
    element.textContent === 'Try again' ? element : element.children.map(findRetry).find(Boolean);
  await vi.waitFor(() => expect(findRetry(body)).toBeDefined());
  expect(io.save).not.toHaveBeenCalled();
  findRetry(body)?.click();
  await vi.waitFor(() => expect(io.save).toHaveBeenCalledOnce());
  expect(io.arrive).not.toHaveBeenCalled();
  expect(io.read.mock.calls).toEqual([[packet], [packet]]);
  expect(_debug.s).toBe(world);
  expect(io.save).toHaveBeenCalledWith(expect.objectContaining({ world }), 'month-revision');
});

test('startup reads once and its title summarizes the saved notebook before any replay starts', async () => {
  const { UnreadableNativeSaveError } = await import('../src/ui/native-storage.ts');
  const world = openBuilding(7);
  world.phase = 'night';
  const first = nativeNotebook(world);
  const latest = { format: 'future/99', notebook: ['keep this'] };
  io.load.mockImplementationOnce(async (onRead) => {
    onRead('first-revision');
    return first;
  });
  io.load.mockImplementation(async (onRead) => {
    onRead('latest-revision');
    throw new UnreadableNativeSaveError(latest, Error('Unsupported edition'), 'latest-revision');
  });
  io.candidate = world;
  const { start } = await import('../src/ui/app.ts');
  await start();
  expect(io.load).toHaveBeenCalledOnce();
  expect(io.read).not.toHaveBeenCalled();
  expect(app.innerHTML).toContain('Your week so far');
  expect(app.innerHTML).toContain('Monday · 07:00');
  expect(app.querySelector('[data-a=continue]')).not.toBeNull();
  app.querySelector('[data-a=new]')?.click();
  expect(app.querySelector('.new-confirm')?.hidden).toBe(false);
  expect(io.save).not.toHaveBeenCalled();
});

test('the notebook title renders before deferred verification and keeps a failed journal downloadable', async () => {
  const { UnreadableNativeSaveError } = await import('../src/ui/native-storage.ts');
  const world = openBuilding(7);
  const packet = nativeNotebook(world);
  const raw = { record: 'damaged journal' };
  const verify = vi.fn().mockRejectedValue(new UnreadableNativeSaveError(raw, Error('Missing chunk')));
  io.load.mockImplementationOnce(async (onRead, onCheckpoint) => {
    onRead('saved-revision');
    onCheckpoint(verify);
    return packet;
  });
  const { start } = await import('../src/ui/app.ts');
  await start();
  expect(app.innerHTML).toContain('Your week so far');
  expect(verify).not.toHaveBeenCalled();
  const proceed = app.querySelector('[data-a=continue]');
  proceed?.click();
  await vi.waitFor(() => expect(proceed?.hidden).toBe(true));
  expect(verify).toHaveBeenCalledOnce();
  expect(io.read).toHaveBeenCalledOnce();
  expect(io.gate).not.toHaveBeenCalled();
  expect(io.save).not.toHaveBeenCalled();
  const status = body.children.find((element) => element.id === 'native-save-status');
  status?.children[1]?.click();
  const { downloadRawRun } = await import('../src/ui/lab.ts');
  expect(downloadRawRun).toHaveBeenCalledWith(raw);
});

/** Run frame callbacks at once, so the title starts its background work. */
const paintAtOnce = () =>
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: (time: number) => void) => {
      callback(0);
      return 0;
    }),
  );
const savedWeek = () => {
  const world = openBuilding(7);
  world.phase = 'night';
  return { world, packet: nativeNotebook(world) };
};

test('the title starts the replay before any tap, and a tap joins that replay', async () => {
  paintAtOnce();
  const { world, packet } = savedWeek();
  const verify = vi.fn().mockResolvedValue(null);
  io.load.mockImplementation(async (onRead, onCheckpoint) => {
    onRead('saved-revision');
    onCheckpoint(verify);
    return packet;
  });
  io.progress = true;
  let report: ((done: number | null) => void) | undefined;
  let finish: (() => void) | undefined;
  io.read.mockImplementation((_input, onProgress) => {
    report = onProgress;
    return new Promise<void>((resolve) => (finish = resolve));
  });
  io.candidate = world;
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  const proceed = app.querySelector('[data-a=continue]');
  // No tap yet. If opening goes back to starting on the tap, this fails.
  expect(io.read).toHaveBeenCalledOnce();
  expect(io.read.mock.calls[0]?.[0]).toBe(packet);
  expect(verify).toHaveBeenCalledOnce();
  expect(_debug.s).toBeNull();

  report?.(0.4);
  proceed?.click();
  expect(proceed?.textContent).toBe('Opening Monday… 40%');
  report?.(0.735);
  expect(proceed?.textContent).toBe('Opening Monday… 73%');
  report?.(null);
  expect(proceed?.textContent).toBe('Opening Monday… checking every step');
  report?.(1);
  expect(proceed?.textContent).toBe('Opening Monday… last checks');
  expect(io.save).not.toHaveBeenCalled();
  finish?.();
  await vi.waitFor(() => expect(io.save).toHaveBeenCalledOnce());
  expect(io.read).toHaveBeenCalledOnce();
  expect(verify).toHaveBeenCalledOnce();
  expect(_debug.s).toBe(world);
});

test.each(['before', 'after'])(
  'a finished replay cannot open a save whose journal check fails %s the tap',
  async (order) => {
    paintAtOnce();
    const { UnreadableNativeSaveError } = await import('../src/ui/native-storage.ts');
    const { world, packet } = savedWeek();
    const raw = { record: 'damaged journal' };
    let refuse: (() => void) | undefined;
    const verify = vi.fn(
      () =>
        new Promise((_, reject) => {
          refuse = () => reject(new UnreadableNativeSaveError(raw, Error('Missing chunk')));
        }),
    );
    io.load.mockImplementation(async (onRead, onCheckpoint) => {
      onRead('saved-revision');
      onCheckpoint(verify);
      return packet;
    });
    io.candidate = world;
    const { _debug } = await import('../src/ui/app.ts');
    await _debug.titlePage();
    const proceed = app.querySelector('[data-a=continue]');
    await vi.waitFor(() => expect(io.read).toHaveBeenCalledOnce());
    if (order === 'after') proceed?.click();
    // The replay of the cached copy has succeeded by now.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(_debug.s).toBeNull();
    refuse?.();
    await vi.waitFor(() => expect(proceed?.hidden).toBe(true));
    if (order === 'before') proceed?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(_debug.s).toBeNull();
    expect(io.gate).not.toHaveBeenCalled();
    expect(io.save).not.toHaveBeenCalled();
    const status = body.children.find((element) => element.id === 'native-save-status');
    status?.children[1]?.click();
    const { downloadRawRun } = await import('../src/ui/lab.ts');
    expect(downloadRawRun).toHaveBeenCalledWith(raw);
  },
);

test('a repaired save replaces the replay of the damaged copy', async () => {
  paintAtOnce();
  const { world, packet } = savedWeek();
  const damaged = structuredClone(packet);
  Object.assign(damaged.engine.archive.hashes, { full: '0'.repeat(64) });
  let repair: (() => void) | undefined;
  io.load.mockImplementation(async (onRead, onCheckpoint) => {
    onRead('saved-revision');
    onCheckpoint(() => new Promise((resolve) => (repair = () => resolve(packet))));
    return damaged;
  });
  io.read.mockImplementation(async (input) => {
    if (input === damaged) throw Error('The replay refused the damaged copy.');
  });
  io.candidate = world;
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  app.querySelector('[data-a=continue]')?.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(_debug.s).toBeNull();
  repair?.();
  await vi.waitFor(() => expect(_debug.s).toBe(world));
  expect(io.read.mock.calls.map(([input]) => input)).toEqual([damaged, packet]);
  expect(body.children.some((element) => element.tag === 'dialog')).toBe(false);
});

test('Continue still opens the save after a new game stopped its replay and then failed', async () => {
  paintAtOnce();
  const { world, packet } = savedWeek();
  io.load.mockImplementation(async (onRead) => {
    onRead('saved-revision');
    return packet;
  });
  io.read.mockRejectedValueOnce(new DOMException('The game was discarded.', 'AbortError'));
  io.arrive.mockRejectedValue(Error('Character history network timeout'));
  io.candidate = world;
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  app.querySelector('[data-a=yes-new]')?.click();
  await vi.waitFor(() => expect(body.children.some((element) => element.tag === 'dialog')).toBe(true));
  app.querySelector('[data-a=continue]')?.click();
  await vi.waitFor(() => expect(_debug.s).toBe(world));
  expect(io.read).toHaveBeenCalledTimes(2);
});

test('a failed title read preserves the existing run and reports the failure', async () => {
  const { openBuilding: openCurrentBuilding } = await import('../src/sim/hf-game.ts');
  const world = openCurrentBuilding(7);
  world.phase = 'night'; // UI fault premise only.
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.begin(world);
  const before = app.innerHTML;
  io.load.mockRejectedValue(Error('Storage read failed'));
  await _debug.titlePage();
  expect(_debug.s).toBe(world);
  expect(app.innerHTML).toBe(before);
  expect(body.children.find((element) => element.id === 'native-save-status')?.hidden).toBe(false);
});

test('a successful replacement save clears the retained unreadable copy', async () => {
  const { UnreadableNativeSaveError } = await import('../src/ui/native-storage.ts');
  io.load.mockRejectedValue(new UnreadableNativeSaveError(false, Error('Invalid envelope')));
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  expect(app.innerHTML).toContain('Download unopened notebook');
  const { openBuilding: openCurrentBuilding } = await import('../src/sim/hf-game.ts');
  const { nativeNotebook: currentNotebook } = await import('../src/ui/native-notebook.ts');
  const world = openCurrentBuilding(7);
  world.phase = 'night'; // UI fault premise only.
  await _debug.begin(world);
  io.load.mockResolvedValue(currentNotebook(world));
  await _debug.titlePage();
  expect(app.innerHTML).not.toContain('Download unopened notebook');
  expect(app.innerHTML).toContain('Check and continue');
});

test('a rejected raw download remains visible and never saves over the source', async () => {
  const { UnreadableNativeSaveError } = await import('../src/ui/native-storage.ts');
  io.load.mockRejectedValue(new UnreadableNativeSaveError({ original: true }, Error('Invalid envelope')));
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  const { downloadRawRun } = await import('../src/ui/lab.ts');
  vi.mocked(downloadRawRun).mockImplementationOnce(() => {
    throw Error('Not JSON');
  });
  app.querySelector('[data-download-unopened]')?.click();
  const status = body.children.find((element) => element.id === 'native-save-status');
  expect(status?.hidden).toBe(false);
  expect(status?.children[0]?.textContent).toContain('could not be downloaded unchanged');
  expect(io.save).not.toHaveBeenCalled();
  expect(app.innerHTML).toContain('Download unopened notebook');
});

test('a pending replacement check blocks old game actions and preserves continuity on refusal', async () => {
  const { openBuilding: openCurrentBuilding } = await import('../src/sim/hf-game.ts');
  const world = openCurrentBuilding(7);
  // A night page needs no canvas or generated day DOM in this fault-control stub.
  world.phase = 'night';
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.begin(world);
  const before = structuredClone(world);
  const invalidations = io.invalidate.mock.calls.length;
  let rejectRead!: (reason: Error) => void;
  io.read.mockImplementation(
    () =>
      new Promise((_, reject) => {
        rejectRead = reject;
      }),
  );
  const { nativeNotebook: currentNotebook } = await import('../src/ui/native-notebook.ts');
  const loading = _debug.continueNotebook(currentNotebook(world));
  let actionError: unknown;
  try {
    _debug.send({ kind: 'next' });
  } catch (error) {
    actionError = error;
  }
  expect(world.minute).toBe(before.minute);
  expect(world.inputs).toEqual(before.inputs);
  expect(actionError).toBeUndefined();
  expect(world).toEqual(before);
  expect(io.invalidate).toHaveBeenCalledTimes(invalidations);
  rejectRead(Error('The replacement notebook failed complete replay.'));
  await loading;
  expect(_debug.s).toBe(world);
  expect(world).toEqual(before);
  expect(io.invalidate).toHaveBeenCalledTimes(invalidations);
  io.recoveryBusy = true;
  _debug.send({ kind: 'next' });
  expect(world).toEqual(before);
  io.recoveryBusy = false;
});

test.each(['hidden', 'dialog', 'pending load', 'replacement'] as const)(
  'an awaited clock step stops before its next mutation or old-world effects after %s',
  async (change) => {
    const { openBuilding: openCurrentBuilding } = await import('../src/sim/hf-game.ts');
    const { nativeNotebook: currentNotebook } = await import('../src/ui/native-notebook.ts');
    const world = openCurrentBuilding(7);
    world.phase = 'night';
    const { _debug } = await import('../src/ui/app.ts');
    await _debug.begin(world);
    const savesBefore = io.save.mock.calls.length;
    world.phase = 'day';
    world.k.at = 'bakery';
    world.k.busyUntil = world.minute + 100;
    let finishStep!: () => void;
    io.update.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishStep = resolve;
        }),
    );
    _debug.queueMinutes(3);
    const frame = _debug.frame(1000);
    expect(io.update).toHaveBeenCalledTimes(1);
    let loading: Promise<void> | undefined, rejectRead: ((error: Error) => void) | undefined;
    if (change === 'hidden') Object.assign(document, { hidden: true });
    if (change === 'dialog') io.dialog = true;
    if (change === 'pending load') {
      io.read.mockImplementation(
        () =>
          new Promise((_, reject) => {
            rejectRead = reject;
          }),
      );
      loading = _debug.continueNotebook(currentNotebook(world));
    }
    if (change === 'replacement') {
      const replacement = openCurrentBuilding(8);
      replacement.phase = 'night';
      await _debug.begin(replacement);
      expect(_debug.s).toBe(replacement);
    }
    finishStep();
    await frame;
    expect(io.update).toHaveBeenCalledTimes(1);
    expect(io.save).toHaveBeenCalledTimes(savesBefore + (change === 'replacement' ? 1 : 0));
    if (rejectRead) rejectRead(Error('Cancelled replacement'));
    if (loading) await loading;
  },
);

test('an unreadable accepted recovery remains offered and is checked only when opened', async () => {
  const unreadable = { original: ['keep this recovery'] };
  io.recoveries.mockResolvedValue([{ key: 'recovery', notebook: unreadable, accepted: true }]);
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.showLoadError(
    new io.AdmissionFailure(Error('lost reply'), true, false, 'recovery'),
    'The game could not start.',
  );
  const labels = (element: ElementStub): string[] => [
    element.textContent,
    ...element.children.flatMap(labels),
  ];
  expect(labels(body)).toContain('Open recovered game');
  expect(io.read).not.toHaveBeenCalled();
  expect(io.save).not.toHaveBeenCalled();
  expect(unreadable).toEqual({ original: ['keep this recovery'] });
});

test('file replacement holds old actions through late source validation and releases on refusal', async () => {
  io.mode = 'file';
  const { openBuilding: openCurrentBuilding } = await import('../src/sim/hf-game.ts');
  const world = openCurrentBuilding(7);
  world.phase = 'night'; // UI fault premise only.
  const { _debug, importFileText } = await import('../src/ui/app.ts');
  await _debug.begin(world, true);
  io.candidate = openCurrentBuilding(8);
  io.candidate.phase = 'night';
  let rejectValidation!: (error: Error) => void;
  io.validate.mockImplementationOnce(
    () =>
      new Promise<void>((_resolve, reject) => {
        rejectValidation = reject;
      }),
  );
  const loading = importFileText('complete source is checked by the owner');
  const refused = expect(loading).rejects.toThrow('Source refused');
  await vi.waitFor(() => expect(rejectValidation).toBeTypeOf('function'));
  try {
    await _debug.send({ kind: 'next' });
    expect(io.update).not.toHaveBeenCalled();
    expect(_debug.s).toBe(world);
  } finally {
    rejectValidation(Error('Source refused'));
    await refused;
  }
  io.update.mockClear();
  await _debug.send({ kind: 'next' });
  expect(io.update).toHaveBeenCalledTimes(1);
  expect(_debug.s).toBe(world);
  expect(io.save).not.toHaveBeenCalled();
});

test('accepted file continuity and worker promotion commit before another selection can run', async () => {
  io.mode = 'file';
  const { openBuilding: openCurrentBuilding } = await import('../src/sim/hf-game.ts');
  const original = openCurrentBuilding(7);
  original.phase = 'night';
  const { _debug, importFileText } = await import('../src/ui/app.ts');
  await _debug.begin(original, true);
  const accepted = openCurrentBuilding(8);
  accepted.phase = 'night';
  io.candidate = accepted;
  let atNextSelection: unknown;
  io.gate.mockImplementationOnce(() => {
    queueMicrotask(() => {
      atNextSelection = _debug.s;
    });
  });
  await importFileText('complete file, checked by owner');
  expect(atNextSelection).toBe(accepted);
  expect(_debug.s).toBe(accepted);
  expect(io.save).not.toHaveBeenCalled();
});

test('native file-picker cancel prevents an already selected pending file from installing', async () => {
  io.mode = 'file';
  const { openBuilding: openCurrentBuilding } = await import('../src/sim/hf-game.ts');
  const original = openCurrentBuilding(7);
  original.phase = 'night';
  const { _debug, importFileText } = await import('../src/ui/app.ts');
  await _debug.begin(original, true);
  await _debug.titlePage();
  const candidate = openCurrentBuilding(8);
  candidate.phase = 'night';
  io.candidate = candidate;
  let finish!: () => void;
  io.validate.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const loading = importFileText('complete detached pending file');
  await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
  const input = app.querySelector('input');
  expect(input).not.toBeNull();
  input?.fire('cancel');
  finish();
  await loading;
  expect(_debug.s).toBe(original);
  expect(io.save).not.toHaveBeenCalled();
});

test('an accepted pre-update save explains starting fresh and leaves New game reachable', async () => {
  const packet = nativeNotebook(openBuilding(7));
  const before = structuredClone(packet);
  io.load.mockResolvedValue(packet);
  io.candidate = openBuilding(7);
  const { _debug } = await import('../src/ui/app.ts');
  await _debug.titlePage();
  const message =
    'This saved game began before an update and cannot continue. Download it if you want to keep it, then start a new game.';
  io.validate.mockRejectedValueOnce(Error(message));
  await _debug.continueNotebook(packet);
  const dialog = body.children.find((element) => element.tag === 'dialog');
  const words = (element: ElementStub): string => element.textContent + element.children.map(words).join(' ');
  expect(dialog?.open).toBe(true);
  expect(words(dialog as ElementStub)).toContain(message);
  expect(words(dialog as ElementStub)).not.toContain('This game could not be checked');
  const buttons = (element: ElementStub): ElementStub[] => [element, ...element.children.flatMap(buttons)];
  buttons(dialog as ElementStub)
    .find((element) => element.textContent === 'Back')
    ?.click();
  expect(dialog?.open).toBe(false);
  expect(app.innerHTML).toContain('data-a="new"');
  app.querySelector('[data-a=new]')?.click();
  expect(app.querySelector('.new-confirm')?.hidden).toBe(false);
  expect(packet).toEqual(before);
  expect(io.save).not.toHaveBeenCalled();
});

test('day 28 share text reports the renewal vote', async () => {
  const { _debug } = await import('../src/ui/app.ts');
  const world = openBuilding(7, 'stairwell@18');
  world.minute = 27 * 1440 + 660;
  world.phase = 'end';
  if (!world.month) throw Error('Missing month');
  world.month.stay = true;
  const report = { tips: 0, late: 0, missed: 0, treats: [], caught: [], talks: 0 };
  for (const [day, done] of [
    [6, 5],
    [27, 2],
  ] as const) {
    const before = world.tasks.length;
    planDay(world, day);
    for (const task of world.tasks.slice(before, before + done)) {
      task.done = task.by;
      task.hook = false;
    }
    world.reports.push({ ...report, day, done });
  }
  await _debug.begin(world);
  expect(app.innerHTML).toContain('The residents renewed my agreement');
  expect(app.innerHTML).not.toContain('votes for a raise');
  expect(app.innerHTML).toContain('On-time jobs 2 × 2');
});

test('reopening stairwell@14 Sunday does not score an on-time bins collection', async () => {
  const { _debug } = await import('../src/ui/app.ts');
  const world = openBuilding(8, 'stairwell@14');
  const bins = world.tasks.find((task) => task.kind === 'bins');
  if (!bins) throw Error('Missing bins order');
  world.minute = bins.by - 1;
  completeBuildingTask(world, bins, false);
  expect(world.reports[0]?.done).toBe(0);
  world.minute = 6 * 1440 + 660;
  world.phase = 'end';

  const notebook = nativeNotebook(world);
  // The worker stub returns the projected Sunday state to the real Continue handler.
  io.candidate = structuredClone(notebook.engine.world);
  await _debug.continueNotebook(notebook);
  expect(app.innerHTML).toContain('On-time jobs 0 × 2');
});

test('reopening stairwell@15 second Sunday still scores first-week jobs', async () => {
  const { _debug } = await import('../src/ui/app.ts');
  const world = openBuilding(8, 'stairwell@15');
  const bread = world.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer');
  if (!bread) throw Error('Missing Hacer’s bread order');
  world.minute = bread.by - 1;
  completeBuildingTask(world, bread, false);
  expect(world.reports[0]?.done).toBe(1);
  world.minute = 13 * 1440 + 660;
  world.phase = 'sunday';

  const notebook = nativeNotebook(world);
  io.candidate = structuredClone(notebook.engine.world);
  await _debug.continueNotebook(notebook);
  expect(app.innerHTML).toContain('On-time jobs 1 × 2');
});

test('Skip tapped during a clock step is applied once after that step', async () => {
  const { openBuilding: currentBuilding } = await import('../src/sim/hf-game.ts');
  const { _debug } = await import('../src/ui/app.ts');
  const world = currentBuilding(7, 'stairwell@17');
  world.phase = 'end';
  await _debug.begin(world);
  world.phase = 'day';
  let finish!: () => void;
  io.update.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  io.update.mockImplementationOnce(() => {
    world.phase = 'end';
  });
  _debug.queueMinutes(1);
  const frame = _debug.frame(1000);
  const skipped = _debug.skip();
  const duplicate = _debug.skip();
  finish();
  await Promise.all([frame, skipped, duplicate]);
  expect(io.update.mock.calls.map(([operation]) => operation.kind)).toEqual(['step', 'wait']);
});
