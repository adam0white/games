// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { mountScene } from './scene.ts';

it.each(['replace the act', 'reduce motion', 'turn pictures off', 'destroy the scene'])(
  'settles running animations when asked to %s',
  (action) => {
    const container = document.createElement('div');
    document.body.append(container);
    const scene = mountScene(container, { look: 'ink', reducedMotion: false, sound: false });
    try {
      scene.show({ place: 'bed', minuteOfDay: 400, day: 1 });
      scene.voice('pencil');
      scene.voice('you');
      scene.act('agree');
      const animations = [...container.querySelectorAll('[data-j]')].flatMap((joint) =>
        joint.getAnimations(),
      );
      expect(animations.length).toBeGreaterThan(0);
      if (action === 'replace the act') scene.act('refuse');
      else if (action === 'reduce motion') scene.setReducedMotion(true);
      else if (action === 'turn pictures off') scene.setLook('off');
      else scene.destroy();
      expect(animations.every((animation) => animation.playState === 'idle')).toBe(true);
    } finally {
      scene.destroy();
      container.remove();
    }
  },
);
