import { createNativeOwnerDispatcher, type OwnerOperation } from './native-owner-core.ts';

const scope = self as DedicatedWorkerGlobalScope;
let current = 0;
let percent = -1;
const dispatch = createNativeOwnerDispatcher({
  progress: (done) => {
    // One message for each visible change, not one for each replayed minute.
    const next = done === null ? -1 : Math.floor(done * 100);
    if (done !== null && next === percent) return;
    percent = next;
    scope.postMessage({ id: current, progress: done });
  },
});
let pending = Promise.resolve();
scope.addEventListener('message', (event: MessageEvent<{ id: number; operation: OwnerOperation }>) => {
  const { id, operation } = event.data;
  pending = pending.then(async () => {
    current = id;
    try {
      const value = await dispatch(operation);
      scope.postMessage({ id, ok: true, revision: dispatch.revision(), value });
    } catch (error) {
      scope.postMessage({
        id,
        ok: false,
        revision: dispatch.revision(),
        error: error instanceof Error ? error.message : 'Game operation failed.',
      });
    }
  });
});
