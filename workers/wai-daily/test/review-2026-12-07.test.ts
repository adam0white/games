/** Regression tests for the 2026-12-07 review of the daily player (findings F1 to F17). Fakes only: no live inference. */
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { admitDaily, dailyKey } from '../src/instrument/daily-counter.ts';
import { answer, dailyPlan } from '../src/instrument/wai-core.ts';
import { textReservation } from '../src/instrument/wai-rates.ts';
import { createBudget, LEDGER_KEY, type Ledger, SEED_USD } from '../src/ledger.ts';
import { dayPrefix, RUN_DEADLINE_MS, type RunDeps, runScheduled, testerInstructions } from '../src/run.ts';
import { playSession } from '../src/session.ts';
import { guardPage, LAB_WRITES, openGuardedPage } from '../src/browser.ts';
import { ai, bucket, op, page, stopOp } from './fakes.ts';

const QWEN = '@cf/qwen/qwen3-30b-a3b-fp8';
const GEMMA = '@cf/google/gemma-4-26b-a4b-it';
const DAY = '2026-11-13';
const at = () => Date.parse(`${DAY}T22:00:00Z`);
const DUE = Date.parse('2026-11-13T22:00:05Z');
const prefix = dayPrefix(DAY);
const messages = [{ role: 'user', content: 'x'.repeat(2000) }];
const protocol = 'COORDINATOR ONLY\n\n---\n\nPROTOCOL\nAt the end of each session, use the game’s normal Send feedback control once.\n';
const panel = ['Maya Chen', 'Emre Kaya', 'Nia Okafor'].map((n) => `### ${n}\nBrief of ${n}.\n`).join('');

function deps(b: ReturnType<typeof bucket>, replies: Parameters<typeof ai>[0], start = DUE) {
  let clock = start;
  const fake = ai(replies, { prompt_tokens: 3000, completion_tokens: 60 });
  const pages: ReturnType<typeof page>[] = [];
  const value: RunDeps = {
    LAB: b.api,
    AI: fake.binding,
    protocol,
    panel,
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    openPage: async () => {
      const next = page();
      pages.push(next);
      return { page: next.page, close: async () => {} };
    },
  };
  return { value, fake, pages, advance: (ms: number) => (clock += ms) };
}
const session = (control = false) => ({ ...dailyPlan(new Date(DUE), { focused: 7, control: 3 })[control ? 1 : 0]! });

afterEach(() => {
  vi.restoreAllMocks();
});

it('F1: the bundled protocol carries no play-record identifiers anywhere', () => {
  const real = readFileSync(new URL('../docs/playtester-prompt.md', import.meta.url), 'utf8');
  expect(real).not.toMatch(/\br-[a-z0-9]{10}\b/);
});

it('F2: the tester text sent to the model no longer asks for feedback', () => {
  const sent = testerInstructions(protocol);
  expect(sent).not.toMatch(/Send feedback control/);
  expect(sent).toContain('PROTOCOL');
  const real = testerInstructions(readFileSync(new URL('../docs/playtester-prompt.md', import.meta.url), 'utf8'));
  for (const step of ['Send feedback control', 'Feedback name', 'Set the name to exactly', 'Record the player id', 'If feedback is unavailable'])
    expect(real).not.toContain(step);
  expect(real).toContain('feedback is DL-13');
  expect(real).toContain('Leave recording at its default.');
});

it('F2/F3: the guard aborts lab writes before navigation and lets reads and other hosts through', async () => {
  const handlers: [string, (route: unknown) => unknown][] = [];
  const fakePage = { route: async (url: string, handler: (route: unknown) => unknown) => void handlers.push([url, handler]) };
  await guardPage(fakePage as unknown as Parameters<typeof guardPage>[0]);
  expect(handlers.map(([url]) => url)).toEqual([LAB_WRITES]);
  const outcomes: string[] = [];
  const route = (method: string) => ({
    request: () => ({ method: () => method }),
    abort: async () => void outcomes.push(`abort ${method}`),
    continue: async () => void outcomes.push(`continue ${method}`),
  });
  for (const method of ['POST', 'PUT', 'GET']) await handlers[0]?.[1](route(method));
  expect(outcomes).toEqual(['abort POST', 'abort PUT', 'continue GET']);
});

it('F3: the focused game is opened as a labelled agent run', () => {
  expect(new URL(session().url).searchParams.get('labRunSource')).toBe('agent');
});

it('F4: a ledger whose days is an array, or has a bad date key, refuses inference', async () => {
  for (const days of [[], { 'not-a-date': { reserved: 0, neurons: 0, calls: 0 } }, { [DAY]: { reserved: 1, neurons: 1, calls: -1 } }]) {
    const b = bucket();
    b.seed(LEDGER_KEY, { v: 1, reservedUSD: SEED_USD, days });
    const fake = ai(['{"ok":1}']);
    const budget = createBudget({ LAB: b.api, AI: fake.binding }, at);
    await expect(budget.infer(QWEN, messages, 768, DAY, 'control')).rejects.toThrow('Budget state invalid');
    expect(fake.calls).toHaveLength(0);
  }
});

it('F5: an overrun publishes actual usage to the shared counter, so the translator is refused', async () => {
  const b = bucket();
  const fake = ai(['{"ok":1}'], { prompt_tokens: 900_000, completion_tokens: 60 });
  const budget = createBudget({ LAB: b.api, AI: fake.binding }, at);
  await expect(budget.infer(QWEN, messages, 768, DAY, 'control')).rejects.toThrow('budget frozen pending audit');
  const actual = (900_000 * 4625 + 60 * 30475) / 1e6;
  expect(b.json<{ cron: number }>(dailyKey(DAY)).cron).toBeGreaterThanOrEqual(actual);
  expect(await admitDaily(b.api, DAY, 'translator', 8_000)).toBe(false);
});

it('F6: no request is dispatched when slow storage carried the clock past the deadline', async () => {
  const b = bucket();
  let clock = at();
  const fake = ai(['{"ok":1}']);
  const put = b.api.put.bind(b.api);
  b.api.put = async (key, value, options) => {
    if (key === dailyKey(DAY)) clock += 7_000;
    return put(key, value, options);
  };
  const budget = createBudget({ LAB: b.api, AI: fake.binding }, () => clock, at() + 6_000);
  await expect(budget.infer(QWEN, messages, 768, DAY, 'control')).rejects.toThrow(/STOP: run deadline.*reservation retained/);
  expect(fake.calls).toHaveLength(0);
});

it('F6: the run deadline counts from invocation entry, not from after the claim', async () => {
  const b = bucket();
  const d = deps(b, [stopOp('a'), stopOp('b')]);
  const put = b.api.put.bind(b.api);
  b.api.put = async (key, value, options) => {
    if (key === `${prefix}plan.json`) d.advance(RUN_DEADLINE_MS - 60_000);
    return put(key, value, options);
  };
  const outcome = await runScheduled(d.value);
  expect(outcome).toMatchObject({ status: 'ran', sessions: [{ status: 'skipped' }, { status: 'skipped' }] });
  expect(d.fake.calls).toHaveLength(0);
});

it('F7: a tap returned after the ceiling is not executed', async () => {
  let clock = DUE;
  const fake = page();
  const replies = [op({ op: 'tap', name: 'Begin', reaction: 'late' }), stopOp('Report after the ceiling.')];
  const result = await playSession({
    session: session(),
    page: fake.page,
    protocol: 'P',
    panel,
    expectedDay: DAY,
    infer: async () => {
      clock += 7 * 60_000 + 10_000; // the reply arrives after the 7-minute ceiling, inside the driver's extra minute
      return replies.shift() ?? stopOp('x');
    },
    store: async () => {},
    now: () => clock,
    sleep: async () => {},
    closingMs: 10 * 60_000,
  });
  expect(fake.state.taps).toBe(0);
  expect(result.stop?.report).toBe('Report after the ceiling.');
});

it('F8: a page that never opened is not a model report', async () => {
  const b = bucket();
  const d = deps(b, [stopOp('Invented report.'), stopOp('Control report.')]);
  const open = d.value.openPage;
  let calls = 0;
  d.value.openPage = async () => {
    const opened = await open();
    if (calls++ === 0)
      (opened.page as unknown as { goto: () => Promise<void> }).goto = async () => {
        throw new Error('net::ERR_NAME_NOT_RESOLVED');
      };
    return opened;
  };
  const outcome = await runScheduled(d.value);
  if (outcome.status !== 'ran') throw new Error('unreachable');
  expect(outcome.sessions[0]?.status).toBe('incomplete');
});

it('F10: a lost focused report is listed, and the control still runs', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const b = bucket();
  const d = deps(b, [stopOp('Focused.'), stopOp('Control report.')]);
  const game = session().game;
  b.failNext('put', `${prefix}0-${game}/report.json`);
  const outcome = await runScheduled(d.value);
  expect(outcome).toMatchObject({ status: 'ran', lostReceipts: [`0-${game}/report.json`] });
  expect(d.pages).toHaveLength(2);
  expect(b.json<{ lostReceipts: string[] }>(`${prefix}summary.json`).lostReceipts).toEqual([`0-${game}/report.json`]);
});

it('F11: a text request is priced by its length, whatever words it contains', () => {
  for (const size of [100, 250_000]) {
    const body = (tail: string) => ({ messages: [{ role: 'user', content: `${'a'.repeat(size)}${tail}` }], max_tokens: 768 });
    expect(textReservation(GEMMA, body('ordinary!'))).toBe(textReservation(GEMMA, body('image_url')));
  }
  const image = { messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:' } }] }], max_tokens: 768 };
  expect(textReservation(GEMMA, image)).toBeGreaterThan(1_000);
});

it('F12: an empty structured report is no report', () => {
  for (const report of ['{}', '[]', '"  "'])
    expect(answer(`{"op":{"op":"log","kind":"stop","reason":"FINISHED","reaction":"x"},"report":${report}}`).report).toBeUndefined();
});

it('F12: a stop whose report was cut off gets one report-only retry, which runs no gameplay', async () => {
  const cut = '{"op":{"op":"log","kind":"stop","reason":"FINISHED","reaction":"Done."},"report":"I chose the lamp and the ro';
  for (const [second, report] of [
    [stopOp('I chose the lamp and the room lit up.'), 'I chose the lamp and the room lit up.'],
    [op({ op: 'tap', name: 'Begin', reaction: 'must not run' }), undefined],
  ] as const) {
    const fake = page();
    const replies = [cut, second, stopOp('never asked')];
    let asked = 0;
    const result = await playSession({
      session: session(),
      page: fake.page,
      protocol: 'P',
      panel,
      expectedDay: DAY,
      infer: async () => (asked++, replies.shift() ?? stopOp('x')),
      store: async () => {},
      now: () => DUE,
      sleep: async () => {},
    });
    expect(asked).toBe(2);
    expect(result.stop?.report).toBe(report);
    expect(fake.state.taps).toBe(0);
  }
});

it('F13: a missing ledger opens no browser and records no model-visible text', async () => {
  const b = bucket(false);
  const d = deps(b, [stopOp('a')]);
  const outcome = await runScheduled(d.value);
  expect(outcome).toMatchObject({ status: 'ran', halted: true });
  expect(d.pages).toHaveLength(0);
  expect(b.keys()).not.toContain(`${prefix}live-text.jsonl`);
});

it('F14: the text-only cron stores no screenshot', async () => {
  const stored: string[] = [];
  const fake = page();
  (fake.page as unknown as { screenshot: () => Promise<Uint8Array> }).screenshot = async () => new Uint8Array([1]);
  const replies = [op({ op: 'shot', file: 'state.png' }), stopOp('Report.')];
  await playSession({
    session: session(),
    page: fake.page,
    protocol: 'P',
    panel,
    expectedDay: DAY,
    infer: async () => replies.shift() ?? stopOp('x'),
    store: async (name) => void stored.push(name),
    now: () => DUE,
    sleep: async () => {},
  });
  expect(stored.filter((name) => name.endsWith('.png'))).toEqual([]);
});

it('F15: a browser whose page cannot be created is closed', async () => {
  let closed = 0;
  const launch = async () => ({
    newPage: async () => {
      throw new Error('no page');
    },
    close: async () => void closed++,
    isConnected: () => true,
  });
  await expect(openGuardedPage(launch as never, {} as never)).rejects.toThrow('no page');
  expect(closed).toBe(1);
});

it('F16: a refund that lands after an overrun cannot reopen the frozen ledger', async () => {
  const b = bucket();
  let release: () => void = () => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  // Client B reserves first and settles below its reservation after A has frozen the ledger.
  const slow = { run: async () => (await held, { response: '{"ok":1}', usage: { prompt_tokens: 10, completion_tokens: 1 } }) };
  const over = ai(['{"ok":1}'], { prompt_tokens: 900_000, completion_tokens: 60 });
  const large = [{ role: 'user', content: 'x'.repeat(200_000) }];
  const pending = createBudget({ LAB: b.api, AI: slow }, at).infer(QWEN, large, 768, DAY, 'control');
  await new Promise((done) => setTimeout(done, 10));
  await expect(createBudget({ LAB: b.api, AI: over.binding }, at).infer(QWEN, messages, 768, DAY, 'control')).rejects.toThrow('frozen');
  release();
  await pending;
  const next = () => Date.parse('2026-11-14T22:00:00Z');
  const fake = ai(['{"ok":1}']);
  await expect(createBudget({ LAB: b.api, AI: fake.binding }, next).infer(QWEN, messages, 768, '2026-11-14', 'control')).rejects.toThrow();
  expect(fake.calls).toHaveLength(0);
  expect(b.json<Ledger & { frozen?: boolean }>(LEDGER_KEY).frozen).toBe(true);
});

it('F17: live text is stored with the focused rows, and each inference receipt lands before the next request', async () => {
  const b = bucket();
  const d = deps(b, [op({ op: 'tap', name: 'Begin', reaction: 'Try.' }), stopOp('Focused.'), stopOp('Control.')]);
  const run = d.fake.binding.run.bind(d.fake.binding);
  const seenBefore: number[] = [];
  d.fake.binding.run = async (model, input) => {
    seenBefore.push(b.text(`${prefix}inference.jsonl`).trim().split('\n').filter(Boolean).length);
    return run(model, input);
  };
  await runScheduled(d.value);
  expect(seenBefore).toEqual([0, 2, 4]);
  const rows = b.text(`${prefix}live-text.jsonl`).trim().split('\n').map((line) => JSON.parse(line) as { game: string; text: string });
  expect(rows.map((row) => row.text)).toEqual(['A dark room.', 'The lamp is lit.']);
  expect(rows.every((row) => row.game === session().game)).toBe(true);
});
