// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { BuildingEdition, BuildingWorld } from '../src/sim/hf-world.ts';
import { GAME_VERSION, MONTH_VERSION } from '../src/sim/hf-world.ts';
import type { OwnerOperation } from '../src/ui/native-owner-core.ts';

const io = vi.hoisted(() => ({
  update:
    vi.fn<(world: BuildingWorld, operation: OwnerOperation) => Promise<{ stopped: string } | undefined>>(),
  save: vi.fn(),
  checkpoint: vi.fn(),
}));
vi.mock('@adam0white/lab-kit', () => ({ telemetryNotice: () => null }));
vi.mock('../src/ui/lab.ts', () => ({
  fileMode: 'native',
  labScreen: vi.fn(),
  gameMenu: (options: { beforeOpen: () => void; onClose: () => void }) => {
    const entry = document.createElement('button');
    entry.className = 'game-menu';
    entry.addEventListener('click', () => {
      options.beforeOpen();
      const dialog = document.createElement('dialog');
      const resume = document.createElement('button');
      resume.textContent = 'Resume';
      resume.addEventListener('click', () => {
        dialog.close();
        dialog.remove();
        options.onClose();
      });
      dialog.append(resume);
      document.body.append(dialog);
      dialog.showModal();
    });
    return entry;
  },
}));
vi.mock('../src/ui/native-storage.ts', async (original) => ({
  ...(await original<object>()),
  saveNative: io.save,
}));
vi.mock('../src/ui/native-owner.ts', async (original) => ({
  ...(await original<object>()),
  nativeOwner: (world: BuildingWorld) => ({
    save: async () => ({ format: 'stairwell-save/1', state: { world } }),
    update: async (operation: OwnerOperation) => {
      const view = await io.update(world, operation);
      return { world, ...view };
    },
    promote() {},
    dispose() {},
    disposed: false,
  }),
}));
vi.mock('../src/ui/native-cast-continuity.ts', async (original) => ({
  ...(await original<object>()),
  acknowledgeContinuity: vi.fn(),
  castReceipts: () => undefined,
  checkpointContinuity: io.checkpoint,
  continuityRefusals: () => [],
  gateContinuity: vi.fn(),
  invalidateContinuity: vi.fn(),
  recoveryPending: () => false,
  validateContinuity: vi.fn(),
}));
vi.mock('../src/ui/native-reads.ts', async (original) => ({
  ...(await original<object>()),
  hasNativeForecast: () => true,
}));

function element<T extends HTMLElement | SVGElement = HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw Error(`Missing ${selector}`);
  return found;
}

beforeEach(() => {
  io.update.mockReset();
  io.save.mockReset();
  io.checkpoint.mockClear();
  history.replaceState({ stairwellClock: 12 }, '');
  document.body.innerHTML = '<main id="app"></main>';
  vi.stubGlobal('requestAnimationFrame', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

let frameTime = 1000;

async function playing(seed = 7, edition: BuildingEdition = GAME_VERSION, continuing = false) {
  const game = await import('../src/sim/hf-game.ts');
  const { untilSomethingHappens } = await import('../src/ui/playback.ts');
  const { _debug: app } = await import('../src/ui/app.ts');
  const world = game.openBuilding(seed, edition);
  const apply = (state: BuildingWorld, operation: OwnerOperation) => {
    if (operation.kind === 'step') game.advanceBuildingMinute(state);
    if (operation.kind === 'wait')
      return { stopped: untilSomethingHappens(state, operation.parcel, operation.warned).reason };
    if (operation.kind === 'act') game.actBuilding(state, operation.input);
  };
  io.update.mockImplementation(async (state, operation) => apply(state, operation));
  await app.begin(world, false, undefined, continuing);
  const advanceTo = (minute: number) => {
    while (world.minute < minute) game.advanceBuildingMinute(world);
  };
  const frame = (elapsed = 0) => {
    frameTime += elapsed;
    return app.frame(frameTime);
  };
  return { app, world, apply, advanceTo, frame };
}

test.each(['clock Go', 'trip Go'] as const)('Continue holds the clock until %s', async (choice) => {
  const { app, world, frame } = await playing(7, GAME_VERSION, true);
  const minute = world.minute;
  const clock = element<HTMLButtonElement>('[data-a=resume-clock]');
  expect(clock.hidden).toBe(false);
  expect(clock.textContent).toBe('Go');
  expect(element<HTMLButtonElement>('[data-a=wait]').disabled).toBe(true);
  for (let i = 0; i < 8; i++) await frame(250);
  await app.skip();
  expect(world.minute).toBe(minute);
  expect(io.update).not.toHaveBeenCalled();
  if (choice === 'trip Go') {
    element('[data-a=go]').click();
    await vi.waitFor(() => expect(world.k.walk?.to).toBe('bakery'));
  } else clock.click();
  await vi.waitFor(() => expect(clock.hidden).toBe(true));
  await frame(250);
  expect(world.minute).toBeGreaterThan(minute);
});

test('the strip says what Skip stopped for', async () => {
  const { app, world } = await playing();
  const strip = () => element('.clock-rate').textContent;
  await app.skip();
  const view = await io.update.mock.results.at(-1)?.value;
  expect(view.stopped).toMatch(/\.$/);
  expect(strip()).toBe(`Skip stopped. ${view.stopped}`);
  // At a warning Skip is off, and the warning stays on screen.
  for (let i = 0; i < 20 && !element<HTMLButtonElement>('[data-a=wait]').disabled; i++) await app.skip();
  expect(strip()).toMatch(/due at|until/);
  expect(world.tasks.every((task) => task.done !== undefined || task.by > world.minute)).toBe(true);
});

test('Resume reveals Turn the page after the in-flight 21:00 clock step', async () => {
  const { app, world, apply, advanceTo, frame } = await playing();
  advanceTo(20 * 60 + 59);
  const step = Promise.withResolvers<void>();
  io.update.mockImplementationOnce(async (state, operation) => {
    await step.promise;
    apply(state, operation);
  });
  app.queueMinutes(1);
  const inFlight = frame();
  expect(io.update.mock.calls.map(([, operation]) => operation.kind)).toEqual(['step']);
  element('.game-menu').click();
  expect(element<HTMLDialogElement>('dialog').open).toBe(true);
  step.resolve();
  await inFlight;
  expect(world.phase).toBe('night');
  expect(document.querySelector('.page.night')).toBeNull();
  expect(io.checkpoint).not.toHaveBeenCalled();
  element('dialog button').click();
  await frame(250);
  expect(element('.page.night [data-a=next]').textContent).toContain('Turn the page');
  expect(io.checkpoint).toHaveBeenCalledOnce();
});

test.each([GAME_VERSION, MONTH_VERSION] as const)(
  '%s holds the clock while the Orders panel is open',
  async (edition) => {
    const { world, frame } = await playing(7, edition);
    element('[data-tab=orders]').click();
    await frame();
    const start = world.minute;
    for (let quarterSecond = 0; quarterSecond < 40; quarterSecond++) await frame(250);
    expect(world.minute - start).toBe(0);
  },
);

test('Go clicked during Skip starts one walk that advances on the next frame', async () => {
  const { world, apply, frame } = await playing();
  const wait = Promise.withResolvers<void>();
  io.update.mockImplementationOnce(async (state, operation) => {
    await wait.promise;
    apply(state, operation);
  });
  element('[data-a=wait]').click();
  await vi.waitFor(() => expect(io.update.mock.calls[0]?.[1].kind).toBe('wait'));
  const go = element('[data-a=go]');
  go.click();
  go.click();
  wait.resolve();
  await vi.waitFor(() => expect(world.k.walk?.to).toBe('bakery'));
  expect(io.update.mock.calls.map(([, operation]) => operation.kind)).toEqual(['wait', 'act']);
  const minuteAtStart = world.minute;
  await frame();
  await frame(250);
  expect(world.minute).toBeGreaterThan(minuteAtStart);
});

test.each(['gate', 'swap'] as const)('the %s action works after closing a conversation', async (what) => {
  const { app, world, apply, advanceTo } = await playing();
  // Collect the papers normally, then place the caretaker with a resident on the step.
  apply(world, { kind: 'act', input: { kind: 'go', to: 'bakery' } });
  advanceTo(world.k.walk?.at1 ?? world.minute);
  world.k.at = 'step';
  app.render();
  // Nobody is offered a prank on the first day.
  expect(document.querySelector(`[data-a=${what}]`)).toBeNull();
  world.minute += 1440;
  const resident = world.residents.find(({ id }) => id === 'hacer');
  if (!resident) throw Error('Missing Hacer');
  resident.where = 'step';
  app.render();
  element('[aria-label="Close conversation"]').click();
  expect(element('[data-a=reopen]').textContent).toContain('Hacer');
  element(`[data-a=${what}]`).click();
  await vi.waitFor(() =>
    expect(io.update.mock.calls.at(-1)?.[1]).toMatchObject({ kind: 'act', input: { kind: 'prank', what } }),
  );
  if (what === 'gate') expect(world.gateUntil).toBeGreaterThan(world.minute);
  // Hacer sees it from the step and has the papers put back, which still counts as today’s swap.
  else expect(world.swappedDay).toBe(-2);
});

test('a running clock keeps focus on the same door and Go destination', async () => {
  const { app, world, frame } = await playing();
  const doorSelector = 'svg [data-go="door:hacer"]';
  element<SVGElement>(doorSelector).focus();
  expect(document.activeElement).toBe(element(doorSelector));
  app.queueMinutes(1);
  await frame();
  expect(document.activeElement?.getAttribute('data-go')).toBe('door:hacer');
  document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(app.selection?.to).toBe('door:hacer');
  const go = '[data-a=go]';
  element(go).focus();
  app.queueMinutes(1);
  await frame(75);
  expect(document.activeElement?.getAttribute('data-a')).toBe('go');
  // happy-dom has no native Enter-to-click default action for HTML buttons.
  (document.activeElement as HTMLButtonElement).click();
  await vi.waitFor(() => expect(world.k.walk?.to).toBe('door:hacer'));
});

test.each([['Burak', 'flat 3', false]] as const)(
  'seed 8 at 08:10 recommends %s in Orders, the tutorial and Go',
  async (name, flat, late) => {
    const { app, world, apply, advanceTo } = await playing(8);
    apply(world, { kind: 'act', input: { kind: 'go', to: 'bakery' } });
    advanceTo(8 * 60 + 10);
    expect(world.k.at).toBe('bakery');
    expect(world.tasks.filter((task) => task.kind === 'bread' && task.carried)).toHaveLength(5);
    expect(world.tasks.find((task) => task.kind === 'bread' && task.for === 'hacer')?.by).toBe(8 * 60 + 2);
    expect(world.tasks.find((task) => task.kind === 'bread' && task.for === 'burak')?.by).toBe(8 * 60 + 25);
    app.render();
    expect(element('[data-a=go]').textContent).toContain(flat);
    element('[data-tab=orders]').click();
    const recommended = element('.task[aria-pressed=true]');
    expect(recommended.textContent).toContain(name);
    expect(element('.tutorial-prompt').textContent.includes('Late')).toBe(late);
    expect(element('[data-a=go]').textContent).toContain(flat);
  },
);

test('the first delivery result stays until the next trip without requiring Done', async () => {
  const { app, world, advanceTo } = await playing(453);
  for (let trip = 0; trip < 2; trip++) {
    element('[data-a=go]').click();
    await vi.waitFor(() => expect(document.querySelector('.travel-status')).toBeTruthy());
    advanceTo(world.k.walk?.at1 ?? world.minute);
    app.render();
  }
  expect(element('.tutorial-prompt button').textContent).toBe('Done');
  document.querySelector<HTMLButtonElement>('[aria-label="Close conversation"]')?.click();
  element('[data-a=go]').click();
  await vi.waitFor(() => expect(document.querySelector('.travel-status')).toBeTruthy());
  expect(document.querySelector('.tutorial-prompt')).toBeNull();
});

test('the running clock saves what a trip brought, at the minute it happened', async () => {
  const { app, world, frame } = await playing(453, GAME_VERSION);
  const gained = () => ({
    at: world.k.at,
    money: world.k.money,
    carried: world.tasks.filter((task) => task.carried).length,
    done: world.tasks.filter((task) => task.done !== undefined).length,
  });
  const saved: ReturnType<typeof gained>[] = [];
  io.save.mockImplementation(async () => {
    saved.push(gained());
  });
  // Two trips by the running clock alone: the pickup, then the delivery.
  for (const to of ['bakery', 'door:hacer'] as const) {
    await app.send({ kind: 'go', to });
    expect(world.k.walk?.to).toBe(to);
    for (let i = 0; i < 200 && world.k.walk; i++) await frame(250);
    await vi.waitFor(() => expect(saved.at(-1)).toEqual(gained()));
    expect(world.k.at).toBe(to);
    // No hour has passed, so the hourly save cannot be what kept it.
    expect(world.minute).toBeLessThan(480);
  }
  expect(saved.at(-1)?.done).toBe(1);
  // Minutes in which nothing was gained are not saved one by one.
  const count = saved.length;
  for (let i = 0; i < 3; i++) await frame(250);
  expect(saved.length).toBe(count);
});
