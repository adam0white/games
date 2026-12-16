/** Scope: ordinary public presentation and an equivalent input path; no new HF faculty. */
import { expect, type Page, test } from '@playwright/test';
import { weekOf } from '../../src/sim/campaign.ts';
import { verifyCommunity } from '../../src/sim/hf4-person.ts';
import {
  boardDefaults,
  cloneState,
  exportRun,
  type GameState,
  type newGame,
  personOf,
  plainState,
  queueInput,
  replay,
  restoreState,
  step,
  trustOf,
} from '../../src/sim/kitchen.ts';
import type { ContinuityExport } from '../../src/ui/continuity.ts';
import oldSave from '../fixtures/f34-format2-source.json' with { type: 'json' };
import clearingPrefix from '../fixtures/host-clearing-prefix.json' with { type: 'json' };

test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
  );
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { get: () => '1' }));
  await page.clock.install();
  await page.goto('/');
  await page.locator('#new').click();
});

test('names each plan, keeps full replies and shows actual public timing before opening', async ({
  page,
}) => {
  await expect(page.locator('.kitchen-context')).toContainText('The cold side prepares salads');
  const row = page.locator('[data-board-cook="selim"]').first();
  await expect(row.locator('.plan-warning')).toContainText('18:35–19:20');
  const disclosure = row.locator('.board-more');
  await expect(disclosure).not.toHaveAttribute('open');
  await disclosure.locator('summary').click();
  await expect(disclosure.locator('.hand')).toContainText('at the grill until 22:00');
  await row.getByRole('button', { name: 'Change Selim’s plan', exact: true }).click();
  await page.locator('[data-field="break"][data-value="1260"]').click();
  await expect(page.locator('.board-editor .plan-warning')).toHaveText(
    'Selim’s time for the sunset prayer is 18:35–19:20.',
  );
});

test('keyboard insist queues the existing insist action once while preserving the native notebook', async ({
  page,
}) => {
  await page.locator('#open-service').click();
  await page.locator('[data-pick="selim"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-pick="selim"]')).toBeFocused();
  await expect(page.locator('.request-warning')).toContainText('the grill');
  await expect(page.locator('.insist-choice summary')).toContainText('Ask more firmly: Selim');
  await expect(page.locator('.insist-choice')).toContainText('trusts you less');
  await expect(page.locator('.insist-choice')).toContainText('can still say no');
  await page.locator('.insist-choice summary').click();
  const insist = page.locator('[data-insist="cold"]');
  await insist.focus();
  await page.keyboard.press('Enter');
  const readInputs = () =>
    page.evaluate(
      () =>
        new Promise<{ kind: string; cook?: string; verb?: string; insist?: boolean }[]>((resolve, reject) => {
          const request = indexedDB.open('pass-journal');
          request.onsuccess = () => {
            const get = request.result.transaction('head', 'readonly').objectStore('head').get('kitchen');
            get.onsuccess = () => resolve(get.result?.host.inputs ?? []);
            get.onerror = () => reject(get.error);
          };
          request.onerror = () => reject(request.error);
        }),
    );
  await expect
    .poll(async () => (await readInputs()).filter((i) => i.kind === 'ask' && i.insist).length)
    .toBe(1);
  const inputs = await readInputs();
  expect(inputs.filter((i) => i.kind === 'ask' && i.insist)).toHaveLength(1);
  expect(inputs.at(-1)).toMatchObject({ kind: 'ask', cook: 'selim', verb: 'cold', insist: true });
});

test('keeps the selected third cook focused after a real file receipt changes the sheet', async ({
  page,
}) => {
  test.setTimeout(240_000);
  // Real ordinary-input night-two prefix, all actors/history retained; no Person injection.
  const state = replay(
    clearingPrefix.seed,
    clearingPrefix.inputs as Parameters<typeof replay>[1],
    clearingPrefix.minute,
    'pass@21',
  );
  const file = JSON.stringify(exportRun(state, '4.17.0'));
  await page.locator('#game-menu').click();
  await page
    .locator('details')
    .filter({ has: page.locator('#help-open') })
    .locator('summary')
    .click();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#help-open').click();
  await (await chooser).setFiles({
    name: 'three-cook-control.json',
    mimeType: 'application/json',
    buffer: Buffer.from(file),
  });
  await page.locator('#help-play').click();
  // The file is checked by playing it again: two nights.
  await expect(page.locator('#clock')).toBeVisible({ timeout: 120_000 });
  await page.locator('[data-pick="rafi"]').click();
  await expect(page.locator('[data-pick="rafi"]')).toBeFocused();
  await expect(page.locator('[data-pick="rafi"]')).toHaveAttribute('aria-pressed', 'true');
});

// The file is generated by f34 source; rejection leaves the occupied journal intact.
test('refuses a file claiming the older framework while preserving the native journal', async ({ page }) => {
  const read = () =>
    page.evaluate(
      () =>
        new Promise<string | null>((resolve, reject) => {
          const request = indexedDB.open('pass-journal');
          request.onsuccess = () => {
            const get = request.result.transaction('head', 'readonly').objectStore('head').get('kitchen');
            get.onsuccess = () => resolve(get.result ? JSON.stringify(get.result.host.state) : null);
            get.onerror = () => reject(get.error);
          };
          request.onerror = () => reject(request.error);
        }),
    );
  await expect.poll(read).not.toBeNull();
  const before = await read();
  await page.locator('#game-menu').click();
  await page
    .locator('details')
    .filter({ has: page.locator('#help-open') })
    .locator('summary')
    .click();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#help-open').click();
  await (await chooser).setFiles({
    name: 'f34-format2.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(oldSave)),
  });
  await expect(page.locator('#help-result')).toContainText('different version');
  expect(await read()).toBe(before);
});

type CurrentControlPage = typeof window & {
  f2505Export?: (inputs: GameState['inputs'], minute: number) => ContinuityExport | null;
};

/** Keep the actual producer and its authority records together on this test's page. */
async function freshCurrentControl(page: Page) {
  const initial = await page.evaluate(async () => {
    const continuityPath = '/pass/src/ui/continuity.ts';
    const simPath = '/pass/src/sim/kitchen.ts';
    const { continuity } = await import(continuityPath);
    const { cloneState, replay } = await import(simPath);
    let state: GameState | null = null;
    const producer = continuity(
      () => state,
      () => {},
      () => {},
    );
    const opening: GameState = await producer.fresh(42);
    state = opening;
    (window as CurrentControlPage).f2505Export = (inputs, minute) => {
      state = replay(opening.seed, inputs, minute, opening.version, opening.castChapter);
      return producer.run();
    };
    return cloneState(opening);
  });
  const state = restoreState(initial);
  expect(cloneState(state)).toEqual(initial);
  return state;
}

async function loadCurrentControl(page: Page, state: ReturnType<typeof newGame>) {
  const file = await page.evaluate(
    ({ inputs, minute }) => {
      const fixture = window as CurrentControlPage;
      if (!fixture.f2505Export) throw new Error('Missing actual current control producer');
      const file = fixture.f2505Export(inputs, minute);
      delete fixture.f2505Export;
      return file;
    },
    { inputs: state.inputs, minute: state.minute },
  );
  if (!file) throw new Error('The actual current control producer refused to export');
  // Complete host and native HF state, including RNG, must agree before file admission.
  expect(file.state).toEqual(plainState(state));
  await page.locator('#game-menu').click();
  await page.locator('.help-tools summary').click();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#help-open').click();
  await (await chooser).setFiles({
    name: 'ordinary-current-control.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await page.locator('#help-play').click();
  try {
    await expect(page.locator('#clock')).toBeVisible();
  } catch (error) {
    try {
      const failure = await page.evaluate(async () => {
        const appPath = '/pass/src/ui/app.ts';
        const { _debug } = await import(appPath);
        const failure = _debug.fileImportFailure;
        if (!failure) return null;
        const caught = failure.error;
        return {
          stage: failure.stage,
          error:
            caught instanceof Error
              ? { name: caught.name, message: caught.message, stack: caught.stack }
              : String(caught),
        };
      });
      await test.info().attach('current-file-import-failure', {
        body: JSON.stringify(failure),
        contentType: 'application/json',
      });
    } catch {
      // A failed diagnostic attachment must not replace the original assertion.
    }
    throw error;
  }
  // Full host/HF checkpoint (including RNG), not a prose-only comparator.
  expect(
    await page.evaluate(async () => {
      const appPath = '/pass/src/ui/app.ts';
      const simPath = '/pass/src/sim/kitchen.ts';
      const { _debug } = await import(appPath);
      const { cloneState } = await import(simPath);
      return cloneState(_debug.state);
    }),
  ).toEqual(cloneState(state));
}

// Each input method is exercised once; viewport geometry is covered above.
for (const mode of ['tap', 'hold', 'keyboard'] as const) {
  const width = mode === 'keyboard' ? 1280 : 360;
  test(`F-2505 ${mode} keeps the current request, trust, refusal and replay path at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 360 ? 690 : 800 });
    const state = await freshCurrentControl(page);
    queueInput(state, { kind: 'board', rows: boardDefaults(state) });
    queueInput(state, { kind: 'open' });
    await loadCurrentControl(page, state);
    await page.locator('[data-pick="selim"]').click();
    await expect(page.locator('.insist-choice')).toContainText('trusts you less');
    await expect(page.locator('.insist-choice')).toContainText('can still say no');
    if (mode === 'tap') await expect(page.locator('[data-v="cold"] .h')).toContainText('Possible reply:');
    if (mode === 'tap') {
      await page.locator('.insist-choice summary').tap();
      await page.locator('[data-insist="cold"]').tap();
    } else if (mode === 'keyboard') {
      await page.locator('.insist-choice summary').focus();
      await page.keyboard.press('Enter');
      await page.locator('[data-insist="cold"]').focus();
      await page.keyboard.press('Enter');
    } else {
      const job = page.locator('[data-v="cold"]');
      await job.scrollIntoViewIfNeeded();
      const box = await job.boundingBox();
      if (!box) throw new Error('Expected reachable cold-side hold control');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect
        .poll(() =>
          page.evaluate(async () => {
            const path = '/pass/src/ui/app.ts';
            return (await import(path))._debug.state.inputs.filter(
              (input: { kind: string }) => input.kind === 'ask',
            ).length;
          }),
        )
        .toBe(1);
      await page.mouse.up();
    }
    const actual = await page.evaluate(async () => {
      const appPath = '/pass/src/ui/app.ts';
      const simPath = '/pass/src/sim/kitchen.ts';
      const { _debug } = await import(appPath);
      const { cloneState, personOf, step, trustOf } = await import(simPath);
      const s = _debug.state;
      const asks = s.inputs.filter((input: { kind: string }) => input.kind === 'ask');
      step(s);
      _debug.draw();
      return { asks, answer: s.lastAnswer, trust: trustOf(personOf(s, 'selim')), state: cloneState(s) };
    });
    // The kitchen's clock runs slowly while the cook's panel is open, so a minute may pass before the press.
    while (state.minute < actual.asks[0]?.at) step(state);
    expect(actual.asks).toEqual([
      { at: state.minute, kind: 'ask', cook: 'selim', verb: 'cold', insist: true },
    ]);
    // Compare with the unchanged direct ordinary input, including its actual
    // refusal/defer/compliance verdict and trust. No promised yes is imposed.
    queueInput(state, { kind: 'ask', cook: 'selim', verb: 'cold', insist: true });
    step(state);
    expect(actual.answer).toEqual(state.lastAnswer);
    expect(actual.trust).toBe(trustOf(personOf(state, 'selim')));
    expect(actual.state).toEqual(cloneState(state));
    expect(
      cloneState(replay(state.seed, state.inputs, state.minute, state.version, state.castChapter)),
    ).toEqual(actual.state);
  });
}

test('F-2506 and F-2510 explain the opening money target on the actual board', async ({ page }) => {
  const opening = await freshCurrentControl(page);
  expect(opening.version).toBe('pass@21');
  expect(opening.phase).toBe('board');
  expect(opening.seed).toBe(42);
  const file = await page.evaluate(
    ({ inputs, minute }) => {
      const fixture = window as CurrentControlPage;
      if (!fixture.f2505Export) throw new Error('Missing actual current producer');
      const result = fixture.f2505Export(inputs, minute);
      delete fixture.f2505Export;
      return result;
    },
    { inputs: opening.inputs, minute: opening.minute },
  );
  if (!file) throw new Error('Current producer refused its opening export');
  expect(file.state).toEqual(plainState(opening));
  await page.locator('#game-menu').click();
  await page.locator('.help-tools summary').click();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#help-open').click();
  await (await chooser).setFiles({
    name: 'current-opening-board.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await page.locator('#help-play').click();
  await expect(page.locator('.people-board')).toBeVisible();
  const read = (): Promise<GameState> =>
    page.evaluate(async () => {
      const path = '/pass/src/ui/app.ts';
      const simPath = '/pass/src/sim/kitchen.ts';
      return (await import(simPath)).plainState((await import(path))._debug.state);
    });
  await expect.poll(read).toEqual(plainState(opening));
  const money = (n: number) => `₺${n.toLocaleString('en-GB')}`;
  const bill =
    weekOf(1).bill +
    opening.carry +
    opening.wagesDue +
    (opening.seen ?? 0) +
    opening.crew.filter((m) => !m.founder && !m.left).reduce((sum, m) => sum + m.wage, 0) * 6;
  const need = Math.max(0, bill - opening.till);
  const average = Math.ceil(need / 6 / 10) * 10;
  const explanation = page.locator('.board-money');
  await page.locator('.board-tonight > summary').click();
  await expect(explanation).toBeVisible();
  await expect(explanation).toContainText(`The till has ${money(opening.till)}.`);
  await expect(explanation).toContainText(`The estimated bill with the current crew is ${money(bill)}.`);
  await expect(explanation).toContainText(
    `${money(need)} is still needed over 6 service nights, including tonight.`,
  );
  await expect(explanation).toContainText(
    `The gap averages about ${money(average)} per remaining service night.`,
  );
  await expect(explanation).toContainText('Future service and costs can change these amounts.');
  await expect.poll(read).toEqual(plainState(opening));
});

// One opening-board journey. The fixture is an actual current producer export;
// every changed plan and answer below comes through the rendered editor.
test('F-2507 current draft intervals, rush and cover answers stay truthful in the rendered board', async ({
  page,
}) => {
  const opening = await freshCurrentControl(page);
  expect(opening.version).toBe('pass@21');
  expect(opening.phase).toBe('board');
  expect(opening.seed).toBe(42);
  // The existing service loader waits for #clock. A board has no #clock, so
  // use its same producer/export/chooser path and assert the actual board instead.
  const file = await page.evaluate(
    ({ inputs, minute }) => {
      const fixture = window as CurrentControlPage;
      if (!fixture.f2505Export) throw new Error('Missing actual current producer');
      const file = fixture.f2505Export(inputs, minute);
      delete fixture.f2505Export;
      return file;
    },
    { inputs: opening.inputs, minute: opening.minute },
  );
  if (!file) throw new Error('Current producer refused its opening export');
  expect(file.state).toEqual(plainState(opening));
  await page.locator('#game-menu').click();
  await page.locator('.help-tools summary').click();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#help-open').click();
  await (await chooser).setFiles({
    name: 'current-opening-board.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await page.locator('#help-play').click();
  await expect(page.locator('.people-board')).toBeVisible();
  const card = (cook: string) => page.locator(`.board-row[data-board-cook="${cook}"]`);
  const editor = page.locator('.board-editor');
  const edit = async (cook: string) => card(cook).locator('.board-change').click();
  const choose = async (field: string, value: string) =>
    editor.locator(`[data-field="${field}"][data-value="${value}"]`).click();
  const read = (): Promise<GameState> =>
    page.evaluate(async () => {
      const path = '/pass/src/ui/app.ts';
      const simPath = '/pass/src/sim/kitchen.ts';
      return (await import(simPath)).plainState((await import(path))._debug.state);
    });
  await expect.poll(read).toEqual(plainState(opening));
  // CAUSAL RED: the current editor renders a gap sentence without this interval.
  // No proposed helper is imported by this test.
  await edit('dilek');
  await choose('break', '1185');
  await expect(editor.locator('.board-gap')).toContainText(
    'Dilek’s planned meal break is 19:45–20:05 at the cold side.',
  );
  await page.locator('#board-done').click();
  for (const [cook, name, station] of [
    ['selim', 'Selim', 'grill'],
    ['dilek', 'Dilek', 'cold side'],
  ]) {
    await edit(cook!);
    for (const [minute, interval, overlap] of [
      ['1090', '18:10–18:30', false],
      ['1115', '18:35–18:55', true],
      ['1185', '19:45–20:05', true],
      ['1260', '21:00–21:20', false],
    ] as const) {
      await choose('break', minute);
      await expect(editor.locator(`[data-field="break"][data-value="${minute}"]`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(editor.locator('.board-gap')).toContainText(
        `${name}’s planned meal break is ${interval} at the ${station}.`,
      );
      await expect(card(cook!).locator('.board-summary')).toContainText(interval);
      if (overlap) {
        const warning = `${name}’s planned meal break (${interval}) overlaps the rush (18:30–20:30) at the ${station}.`;
        await expect(editor.locator('.board-rush')).toHaveText(warning);
        await expect(card(cook!).locator('.board-rush')).toHaveText(warning);
      } else {
        await expect(editor.locator('.board-rush')).toHaveCount(0);
        await expect(card(cook!).locator('.board-rush')).toHaveCount(0);
      }
    }
    await page.locator('#board-done').click();
  }
  // The draft did not change the actual board, inputs or native state.
  await expect.poll(read).toEqual(plainState(opening));
  // The fixed public plan asks for relief, and the answer is shown as it was given.
  await edit('dilek');
  await choose('break', '1185');
  await page.locator('#board-done').click();
  await edit('selim');
  await choose('break', '1090');
  await choose('cover', 'dilek');
  await expect(editor.locator('.board-gap')).toContainText(
    'You will ask Dilek to cover the grill for this interval. Cover is not agreed.',
  );
  await expect(card('selim').locator('.board-summary')).not.toContainText('Dilek agreed');
  await page.locator('#board-done').click();
  await page.locator('#ask-board').click();
  await expect
    .poll(async () => (await read()).board?.rows.find((row) => row.cook === 'selim')?.coverAccepted)
    .toBe(true);
  const accepted = await read();
  const selim = accepted.board?.rows.find((row) => row.cook === 'selim');
  // Require the actual station assent and the distinct relief assent; do not set either field.
  expect(selim?.accepted, 'fixed fixture requires the real station assent').toBe(true);
  expect(selim?.coverAccepted, 'the fixed public plan records the actual relief').toBe(true);
  await expect(card('selim').locator('.board-summary')).toContainText(
    'Dilek agreed to cover the grill for this interval.',
  );
  await edit('selim');
  await expect(editor.locator('.board-gap')).toContainText(
    'Dilek agreed to cover the grill for this interval.',
  );
  await page.locator('#board-done').click();
  // Keep the selected cover while moving its own break into collision.
  await edit('dilek');
  await choose('break', '1090');
  await page.locator('#board-done').click();
  await edit('selim');
  await expect(editor.locator('.board-gap')).toContainText('Cover is not agreed.');
  await expect(editor.locator('.board-gap')).not.toContainText('Dilek agreed');
  await page.locator('#board-done').click();
  await page.locator('#ask-board').click();
  await expect
    .poll(async () => (await read()).board?.rows.find((row) => row.cook === 'selim')?.coverAccepted)
    .toBe(false);
  const refused = await read();
  expect(refused.board?.rows.find((row) => row.cook === 'selim')?.coverAccepted).toBe(false);
  await expect(card('selim').locator('.board-summary')).toContainText(
    'Dilek did not agree to cover the grill for this interval.',
  );
  await edit('selim');
  await expect(editor.locator('.board-gap')).toContainText(
    'Dilek did not agree to cover the grill for this interval.',
  );
  await page.locator('#board-done').click();
  // A second worker on the same station in the proposed plan is not an empty station.
  await edit('dilek');
  await choose('station', 'grill');
  await choose('break', '1260');
  await page.locator('#board-done').click();
  await edit('selim');
  await choose('cover', '');
  await choose('break', '1185');
  await expect(editor.locator('.board-gap')).toContainText(
    'In this proposed plan, Dilek is also assigned to the grill throughout this interval.',
  );
  await expect(editor.locator('.board-gap')).not.toContainText('Nobody will work');
  await expect(card('selim').locator('.board-summary')).toContainText('Dilek is also assigned to the grill');
  await expect(card('selim').locator('.board-summary')).not.toContainText('Nobody will work');
  await page.locator('#board-done').click();
  // Reading and editing preserve the refused native answer until another submission.
  expect(await read()).toEqual(refused);
  const again = replay(refused.seed, refused.inputs, refused.minute, refused.version, refused.castChapter);
  expect(plainState(again)).toEqual(refused);
  expect(verifyCommunity(again.chef).verified).toBe(true);
});
