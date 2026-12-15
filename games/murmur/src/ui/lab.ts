import { createLab } from '@adam0white/lab-client';
import { callAtAddress } from './call-address.ts';

// Defer initialization until the bundled modules have finished evaluating.
let instance: ReturnType<typeof createLab> | undefined;
export const lab: ReturnType<typeof createLab> = new Proxy({} as ReturnType<typeof createLab>, {
  get(target, key) {
    if (Object.hasOwn(target, key)) return Reflect.get(target, key, target);
    instance ??= createLab({
      game: 'murmur',
      // A call that is only being read leaves no record, and nothing of the player's is touched.
      ...(callAtAddress()?.keep === null ? { preservation: 'preserve' as const, deferRecording: true } : {}),
    });
    const value = Reflect.get(instance, key, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});
