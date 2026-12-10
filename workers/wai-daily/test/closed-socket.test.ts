import { expect, it } from 'vitest';
import { openGuardedPage, quietClosedSocketErrors } from '../src/browser.ts';

// cloudflare/playwright#230: the library logs "Websocket error: SessionID: <id>" when the remote browser
// drops the socket after a normal close. Only that line, for a session this Worker closed, is dropped.
it('drops the socket error line only for a browser session the Worker closed', async () => {
  const logged: unknown[][] = [];
  const target = { error: (...args: unknown[]) => void logged.push(args) };
  quietClosedSocketErrors(target);
  const browser = (id: string) => ({
    sessionId: () => id,
    newPage: async () => ({ route: async () => {} }),
    close: async () => {},
    isConnected: () => true,
  });
  const open = await openGuardedPage((async () => browser('closed-1')) as never, {} as never);
  const other = await openGuardedPage((async () => browser('open-2')) as never, {} as never);

  target.error('Websocket error: SessionID: closed-1', { type: 'error' });
  await open.close();
  target.error('Websocket error: SessionID: closed-1', { type: 'error' });
  target.error('Websocket error: SessionID: open-2', { type: 'error' });
  target.error('Websocket error', { type: 'error' });
  target.error(new Error('wai-daily: a session lost its browser'), { game: 'g' });

  expect(logged.map((args) => String(args[0]))).toEqual([
    'Websocket error: SessionID: closed-1',
    'Websocket error: SessionID: open-2',
    'Websocket error',
    'Error: wai-daily: a session lost its browser',
  ]);
  await other.close();
});
