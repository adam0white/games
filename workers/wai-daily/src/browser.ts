/** The cron's browser: one fresh page per session that cannot write to the lab (no recording, no feedback). */
import type { launch as Launch } from '@cloudflare/playwright';
import type { Page } from './instrument/play-page.ts';

/** Lab recording and feedback both post here (one transport), so every write is refused. Reads still pass. */
export const LAB_WRITES = 'https://human.adamwhite.work/lab/api/**';
interface Route {
  request(): { method(): string };
  abort(): Promise<void>;
  continue(): Promise<void>;
}
/** Installed before the first navigation. A failure to install it fails the session closed. */
export async function guardPage(page: { route(url: string, handler: (route: Route) => unknown): Promise<unknown> }) {
  await page.route(LAB_WRITES, (route) =>
    ['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) ? route.continue() : route.abort(),
  );
}
/**
 * Browser sessions this Worker has closed on purpose. `@cloudflare/playwright` 1.4.0 logs
 * "Websocket error: SessionID: <id>" from the socket's `error` listener, and the remote browser drops the
 * socket at every normal close, so each session made one error log and one Cloudflare issue
 * (cloudflare/playwright#230). The filter below drops that line only for a session listed here. An error
 * on a session that is still open is logged as before, and a lost browser is still reported by the runner.
 */
const closedSessions = new Set<string>();
const CLOSED_SOCKET_ERROR = /^Websocket error: SessionID: (.+)$/;
let quieted = false;
export function quietClosedSocketErrors(target: { error: (...args: unknown[]) => void } = console) {
  if (quieted && target === console) return;
  if (target === console) quieted = true;
  const original = target.error.bind(target);
  target.error = (...args: unknown[]) => {
    const match = typeof args[0] === 'string' ? CLOSED_SOCKET_ERROR.exec(args[0]) : null;
    if (match?.[1] && closedSessions.has(match[1])) return;
    original(...args);
  };
}
function markClosed(browser: { sessionId?: () => string | undefined }) {
  const id = browser.sessionId?.();
  if (id) closedSessions.add(id);
}
export async function openGuardedPage(launch: typeof Launch, binding: Parameters<typeof Launch>[0]) {
  // An idle browser closes after one minute by default; one model call may take that long.
  quietClosedSocketErrors();
  const browser = await launch(binding, { keep_alive: 180_000 });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 },
      colorScheme: 'light',
      deviceScaleFactor: 1,
      // Route handlers do not see requests a service worker answers; the games register one.
      serviceWorkers: 'block',
    });
    await guardPage(page as never);
    return { page: page as unknown as Page, close: () => (markClosed(browser), browser.close()), connected: () => browser.isConnected() };
  } catch (error) {
    // The session never started; close the remote browser instead of leaving it to its keep-alive.
    markClosed(browser);
    await browser.close().catch(() => {});
    throw error;
  }
}
