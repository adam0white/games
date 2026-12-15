import { verifyCastSourceCheckpoint } from './cast-source-checkpoint.ts';

self.addEventListener(
  'message',
  async (event: MessageEvent<Parameters<typeof verifyCastSourceCheckpoint>>) => {
    try {
      const archive = await verifyCastSourceCheckpoint(...event.data);
      self.postMessage({ ok: true, archive });
    } catch (error) {
      self.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  },
);
