/**
 * The scheduled daily run: gate on local time, claim the UTC day once, play the focused game and the
 * control, and keep every receipt in the lab's private bucket.
 */
import type { Page } from './instrument/play-page.ts';
import { dailyPlan, scheduledDue } from './instrument/wai-core.ts';
import { HEADROOM_STOP, LOCAL_BUDGET_USD } from './instrument/wai-rates.ts';
import { type Ai, type Bucket, createBudget, utcDay } from './ledger.ts';
import { playSession } from './session.ts';

/**
 * A Worker cron invocation ends after 15 minutes of wall time. Recorded Mac sessions from 2026-11-09
 * to 2026-11-11 ran 0.2 to 3.9 minutes. Seven and three minutes, plus one closing minute each, fit in
 * the run deadline below. The deadline is absolute: no session, request or wait may pass it, which
 * leaves the remaining time for the final receipts.
 */
export const CEILINGS = { focused: 7, control: 3 };
export const RUN_DEADLINE_MS = 13 * 60_000;
/** A session that cannot get at least this long is skipped instead of started. */
const MINIMUM_SESSION_MS = 2 * 60_000;
export const dayPrefix = (day: string) => `private/wai-daily/${day}/`;
/**
 * Logged at error level when a session's browser could not be opened or had already disconnected when
 * the session ended. The text never varies, so Cloudflare Issues keeps one issue for it. It replaces the
 * library's own "Websocket error" line, which also fires at every normal close (cloudflare/playwright#230)
 * and is therefore ignored. No page text and no browser session id are logged.
 */
export const BROWSER_FAILURE = 'wai-daily: a session lost its browser';
/** Logged at error level, with the receipt names only, when a receipt could not be stored. */
export const RECEIPT_FAILURE = 'wai-daily: a receipt was not stored';
/**
 * The tester-facing part of the protocol: everything after its first `---` line. The part before it is
 * for the coordinator who dispatches a round, and the model must not see it.
 */
const FEEDBACK_STEPS = [
  '- Feedback name:',
  'At the end of each session, use the game’s normal Send feedback control',
  'Set the name to exactly',
  'Keep round and arm in the report and diary metadata, never in the feedback name',
  'Record the player id if shown',
  'If feedback is unavailable or blocked',
  'For an external control without the lab feedback control',
];
export function testerInstructions(protocol: string): string {
  const at = protocol.search(/^---$/m);
  if (at < 0) throw new Error('Protocol has no divider before the tester instructions');
  // The cron sends no feedback (its browser refuses lab writes), so the protocol's feedback steps are left out
  // rather than contradicted by the appended rules. The clarity id for feedback (DL-13) stays.
  const lines = protocol
    .slice(at + 3)
    .trimStart()
    .split('\n')
    .filter((line) => !FEEDBACK_STEPS.some((step) => line.startsWith(step)));
  return `${lines.join('\n')}\nThis run sends no feedback: the game's feedback controls are not available to you.\n`;
}

export interface RunDeps {
  LAB: Bucket;
  AI: Ai;
  /**
   * A fresh browser page per session, so no session sees another's storage. `connected` reports whether
   * the browser's socket is still open; it is read just before the runner closes the browser.
   */
  openPage(): Promise<{ page: Page; close(): Promise<void>; connected?(): boolean }>;
  protocol: string;
  panel: string;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  closingMs?: number;
}
export type RunOutcome =
  | { status: 'not-due' | 'already-claimed' }
  | {
      status: 'ran';
      day: string;
      halted: boolean;
      sessions: { game: string; status: string }[];
      /** Receipts that could not be stored. The day stays claimed, so a repeat cannot restore them. */
      lostReceipts: string[];
    };

export async function runScheduled(deps: RunDeps): Promise<RunOutcome> {
  const now = deps.now ?? Date.now;
  const started = new Date(now());
  // A cron can fire late. Outside the window nothing is read, written or spent.
  if (!scheduledDue(started)) return { status: 'not-due' };
  // Before the claim, so a protocol without its divider fails loudly and spends nothing.
  const protocol = testerInstructions(deps.protocol);
  const day = utcDay(now());
  const prefix = dayPrefix(day);
  const put = (name: string, body: string | Uint8Array, contentType = 'application/json') =>
    deps.LAB.put(prefix + name, body, { httpMetadata: { contentType } });
  const plan = dailyPlan(started, CEILINGS);
  // The exclusive claim permits one scheduled attempt per UTC day, even after a failure.
  const claimed = await deps.LAB.put(
    `${prefix}plan.json`,
    JSON.stringify(
      { plan, mode: 'daily round', runner: 'worker-cron', started: started.toISOString() },
      null,
      2,
    ),
    { httpMetadata: { contentType: 'application/json' }, onlyIf: { etagDoesNotMatch: '*' } },
  );
  if (!claimed) return { status: 'already-claimed' };
  // Counted from invocation entry: a slow claim write must not lend the run extra time.
  const deadline = started.getTime() + RUN_DEADLINE_MS;
  const budget = createBudget(deps, now, deadline);
  const jsonl = (rows: unknown[]) => rows.map((row) => `${JSON.stringify(row)}\n`).join('');
  // A killed invocation runs no cleanup, so a receipt that failed to store is at least logged by name.
  const lost = new Set<string>();
  const keep = (name: string, body: string) =>
    put(name, body).then(
      () => {
        lost.delete(name);
      },
      () => {
        lost.add(name);
        console.log(JSON.stringify({ wai_daily: 'receipt not stored', name }));
      },
    );
  // Every request's receipts are stored as soon as it settles, whether it succeeded or not.
  const infer: typeof budget.infer = async (...request) => {
    try {
      return await budget.infer(...request);
    } finally {
      await keep('inference.jsonl', jsonl(budget.receipts));
    }
  };
  const sessions: { game: string; status: string }[] = [];
  const skipped: unknown[] = [];
  const liveText: unknown[] = [];
  let halted = false;
  try {
    // A terminal ledger state stops the day before any browser opens or any page text is captured.
    const ledger = await budget.summary().catch(() => null);
    const terminal =
      !ledger
        ? 'Budget ledger missing, unreadable or invalid; refusing inference'
        : ledger.frozen
          ? 'STOP: budget frozen pending audit'
          : ledger.reservedUSD >= LOCAL_BUDGET_USD - 1e-9
            ? 'STOP: $4 local experiments allocation exhausted'
            : null;
    if (terminal) {
      halted = true;
      skipped.push({ remaining: plan, reason: terminal });
      for (const session of plan) sessions.push({ game: session.game, status: 'skipped' });
    }
    for (const [index, session] of (terminal ? [] : plan).entries()) {
      if (utcDay(now()) !== day) {
        halted = true;
        break;
      }
      const out = `${index}-${session.game}/`;
      if (deadline - now() < MINIMUM_SESSION_MS) {
        skipped.push({ session, reason: 'Run deadline too close to start this session' });
        sessions.push({ game: session.game, status: 'skipped' });
        continue;
      }
      let browser: Awaited<ReturnType<RunDeps['openPage']>> | undefined;
      let result: Awaited<ReturnType<typeof playSession>>;
      let browserLost: 'unavailable' | 'disconnected' | null = null;
      try {
        browser = await deps.openPage();
        result = await playSession({
          session,
          page: browser.page,
          protocol,
          panel: deps.panel,
          expectedDay: day,
          infer,
          deadline,
          store: async (name, body) => {
            await put(out + name, body, name.endsWith('.png') ? 'image/png' : 'application/json');
          },
          now,
          sleep: deps.sleep,
          closingMs: deps.closingMs,
        });
      } catch (error) {
        const at = new Date(now()).toISOString();
        const reason = error instanceof Error ? error.message : 'Session failed';
        browserLost = 'unavailable';
        result = {
          stop: null,
          failure: `Browser unavailable: ${reason}`,
          budgetStop: false,
          started: at,
          ended: at,
          turns: 0,
          liveText: [],
        };
      } finally {
        // The driver hands page errors to the model, so a socket that dies mid-session can still end in
        // a report. Whether the browser is still connected is read before the runner closes it.
        if (browser && browserLost === null && browser.connected?.() === false) browserLost = 'disconnected';
        await browser?.close().catch(() => {});
      }
      // A stop without a written report is not a model report: the evidence the task asked for is missing.
      const reported = typeof result.stop?.report === 'string' && result.stop.report.trim() !== '';
      const failure = result.failure ?? (result.stop && !reported ? 'Model stopped without a final report' : null);
      const status = !failure && reported ? 'model-report' : 'incomplete';
      sessions.push({ game: session.game, status });
      if (browserLost)
        console.error(new Error(BROWSER_FAILURE), { game: session.game, status, browser: browserLost });
      for (const entry of result.liveText) liveText.push({ game: session.game, url: session.url, ...entry });
      // Through keep: a lost report is listed and logged, and the control still runs.
      await keep(
        `${out}report.json`,
        JSON.stringify(
          {
            session,
            stop: result.stop,
            status,
            failure,
            feedback: 'Not submitted; the cron browser refuses lab writes; report retained privately',
            timing: { started: result.started, ended: result.ended },
            turns: result.turns,
          },
          null,
          2,
        ),
      );
      if (!result.budgetStop || !result.failure) continue;
      // A definite local refusal leaves the smaller control stage available. Anything uncertain stops the day.
      if (result.failure === HEADROOM_STOP || result.failure === 'STOP: daily neuron cap reached') {
        skipped.push({ session, reason: result.failure });
        continue;
      }
      halted = true;
      skipped.push({ remaining: plan.slice(index + 1), reason: result.failure });
      break;
    }
  } finally {
    if (skipped.length) await keep('skipped.jsonl', jsonl(skipped));
    if (liveText.length) await keep('live-text.jsonl', jsonl(liveText));
    const ledger = await budget.summary().catch(() => null);
    await keep(
      'summary.json',
      JSON.stringify(
        {
          day,
          started: started.toISOString(),
          ended: new Date(now()).toISOString(),
          halted,
          sessions,
          ledgerDay: ledger?.days[day] ?? null,
          reservedUSD: ledger?.reservedUSD ?? null,
          frozen: ledger?.frozen ?? false,
          // Receipts lost before this summary was written; the summary itself is reported in the log.
          lostReceipts: [...lost].sort(),
          note: 'Synthetic evidence only. Incomplete sessions and skipped coverage are not player verdicts. Dollar amounts estimate inference costs, not billed charges.',
        },
        null,
        2,
      ),
    );
  }
  const lostReceipts = [...lost].sort();
  if (lostReceipts.length) console.error(new Error(RECEIPT_FAILURE), { receipts: lostReceipts });
  return { status: 'ran', day, halted, sessions, lostReceipts };
}
