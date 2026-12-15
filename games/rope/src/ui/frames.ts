/** The longest the page is kept from answering a tap, unless one simulation call is itself longer. */
const SLICE_MS = 24;

/** Let input and painting in. A frame callback or a timer would stop or crawl in a tab the player has left. */
export function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

/** Run long work in short slices on the page. Resolves to undefined when `current` says it is no longer wanted. */
export async function runFrames<P, T>(
  frames: Generator<P, T, void>,
  show: (progress: P) => void = () => {},
  current: () => boolean = () => true,
): Promise<T | undefined> {
  await breathe();
  while (current()) {
    const began = performance.now();
    let result = frames.next();
    while (!result.done && performance.now() - began < SLICE_MS) result = frames.next();
    if (result.done) return result.value;
    show(result.value);
    await breathe();
  }
  return undefined;
}
