/**
 * The scene: one canvas that fills its container and draws the village as the status display.
 *
 * `mountScene(container)` returns a handle. Call `show(state)` whenever the game's frame changes and
 * `event(kind, where, who)` for a short moment. The scene sizes itself to the container, pauses when hidden or
 * scrolled away, and never takes pointer events from anything outside its own box. Under reduced motion it draws
 * still pictures and cross-fades between them.
 */
import { describe } from './describe.ts';
import { hitTest, layoutScene, type Measure } from './layout.ts';
import { EFFECT_SECONDS, type Model, newModel, retarget, startAtGate, step } from './model.ts';
import { paintEmber } from './paint-ember.ts';
import { paintInk } from './paint-ink.ts';
import { createSound, EVENT_SOUND, type SceneSound, windLevel } from './sound.ts';
import {
  emptyScene,
  isNight,
  type SceneEventKind,
  type SceneHit,
  type SceneLook,
  type SceneState,
  type WallId,
} from './types.ts';

export interface SceneOptions {
  look?: SceneLook;
  /** Sound stays off until this is true or `setSound(true)` is called. */
  sound?: boolean;
  /** `auto` (the default) follows the system's `prefers-reduced-motion`. */
  reducedMotion?: boolean | 'auto';
  state?: SceneState;
}

export interface SceneHandle {
  /** Draw this state; figures walk to where it puts them. */
  show(state: SceneState): void;
  /** Play a short moment at a wall and/or about a person. */
  event(kind: SceneEventKind, where?: WallId | null, who?: string | null): void;
  setLook(look: SceneLook): void;
  setSound(on: boolean): void;
  setReducedMotion(on: boolean | 'auto'): void;
  /** What is at a point of the scene's box, in CSS pixels from its top left. */
  hitTest(x: number, y: number): SceneHit;
  /** One sentence per wall, then one for the village. */
  describe(): string[];
  destroy(): void;
  readonly element: HTMLElement;
}

const FADE_MS = 420;

export function mountScene(container: HTMLElement, options: SceneOptions = {}): SceneHandle {
  const root = document.createElement('div');
  root.className = 'watch-scene';
  root.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;contain:strict;';
  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:manipulation;';
  canvas.setAttribute('role', 'img');
  const fade = document.createElement('canvas');
  fade.style.cssText = `position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity ${FADE_MS}ms linear;`;
  fade.setAttribute('aria-hidden', 'true');
  root.append(canvas, fade);
  container.append(root);
  const ctx = canvas.getContext('2d');
  const fadeCtx = fade.getContext('2d');

  let look: SceneLook = options.look ?? 'ink';
  let state = options.state ?? emptyScene();
  let dpr = 1;
  let size = { w: 320, h: 240 };
  const model: Model = newModel(layoutScene(size.w, size.h), state);
  let wantReduced: boolean | 'auto' = options.reducedMotion ?? 'auto';
  const media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = wantReduced === 'auto' ? !!media?.matches : wantReduced;
  let visible = true;
  let onScreen = true;
  let raf = 0;
  let last = 0;
  let destroyed = false;
  let stillTimer = 0;
  const sound: SceneSound = createSound();
  let lanternAt = state.lantern.x;
  let lastCreak = 0;

  const measure: Measure = (text) => {
    if (!ctx) return text.length * model.l.font * 0.6;
    ctx.font = `600 ${model.l.font}px "Instrument Sans", system-ui, sans-serif`;
    return ctx.measureText(text).width;
  };

  const paint = () => {
    if (!ctx || look === 'off') return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.globalAlpha = 1;
    ctx.shadowColor = 'transparent';
    if (look === 'ember') paintEmber(ctx, model, dpr);
    else paintInk(ctx, model, dpr);
  };

  /** Reduced motion: lay the old picture over the new one and let it fade away. */
  const paintStill = () => {
    if (!ctx || look === 'off') return;
    if (fadeCtx && canvas.width > 0 && canvas.height > 0) {
      fade.width = canvas.width;
      fade.height = canvas.height;
      fadeCtx.drawImage(canvas, 0, 0);
      fade.style.transition = 'none';
      fade.style.opacity = '1';
      // Force the opaque start before the transition is switched back on.
      void fade.offsetWidth;
      fade.style.transition = `opacity ${FADE_MS}ms linear`;
      fade.style.opacity = '0';
    }
    paint();
  };

  const running = () => !destroyed && !reduced && visible && onScreen && look !== 'off';

  const frame = (now: number) => {
    raf = 0;
    if (!running()) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    step(model, dt);
    paint();
    raf = requestAnimationFrame(frame);
  };

  const wake = () => {
    if (raf || !running()) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const refresh = (snap = false) => {
    model.still = reduced;
    retarget(model, measure, snap);
    if (reduced) paintStill();
    else wake();
  };

  const resize = () => {
    const r = root.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    size = { w: r.width, h: r.height };
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    model.l = layoutScene(size.w, size.h);
    model.still = reduced;
    retarget(model, measure, true);
    // A resized canvas is blank: paint at once.
    paint();
    wake();
  };

  const label = () => canvas.setAttribute('aria-label', describe(state).join(' '));

  const applyLook = () => {
    root.hidden = look === 'off';
    root.dataset.look = look;
    if (look === 'off') return;
    resize();
    refresh(true);
  };

  // Measuring and painting inside the callback can resize the root again, which the browser reports as
  // "ResizeObserver loop completed with undelivered notifications": do it on the next frame.
  let resizeFrame = 0;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      if (!destroyed) resize();
    });
  });
  ro.observe(root);
  const io =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => {
          onScreen = entries.some((e) => e.isIntersecting);
          wake();
        })
      : null;
  io?.observe(root);
  const onVisibility = () => {
    visible = document.visibilityState !== 'hidden';
    wake();
  };
  document.addEventListener('visibilitychange', onVisibility);
  const onMedia = () => {
    if (wantReduced !== 'auto') return;
    reduced = !!media?.matches;
    refresh(true);
  };
  media?.addEventListener('change', onMedia);
  // Ribbons are measured in the game's font: lay them out again once it has loaded.
  void document.fonts?.ready.then(() => {
    if (!destroyed) refresh();
  });

  sound.setWind(windLevel(state.weather, isNight(state.phase)));
  if (options.sound) sound.setOn(true);
  label();
  applyLook();

  return {
    element: root,
    show(next) {
      state = next;
      model.s = next;
      if (Math.abs(next.lantern.x - lanternAt) > 0.2 && performance.now() - lastCreak > 1500) {
        sound.play('creak');
        lastCreak = performance.now();
      }
      lanternAt = next.lantern.x;
      sound.setWind(windLevel(next.weather, isNight(next.phase)));
      label();
      refresh();
    },
    event(kind, where = null, who = null) {
      if (look === 'off') return;
      const name = EVENT_SOUND[kind];
      if (name) sound.play(name);
      const dur = EFFECT_SECONDS[kind];
      model.effects.push({ kind, where, who, t0: model.t, dur });
      if (kind === 'arrival' && who) startAtGate(model, who);
      if (!reduced) {
        wake();
        return;
      }
      // Reduced motion: one still picture of the moment, then the plain scene again.
      paintStill();
      window.clearTimeout(stillTimer);
      stillTimer = window.setTimeout(
        () => {
          model.effects = [];
          if (!destroyed && reduced) paintStill();
        },
        Math.min(2200, dur * 700),
      );
    },
    setLook(next) {
      if (next === look) return;
      look = next;
      applyLook();
    },
    setSound(on) {
      sound.setOn(on);
    },
    setReducedMotion(on) {
      wantReduced = on;
      reduced = on === 'auto' ? !!media?.matches : on;
      if (reduced) model.effects = [];
      refresh(true);
    },
    hitTest(x, y) {
      return look === 'off' ? null : hitTest(model.l, state, x, y);
    },
    describe() {
      return describe(state);
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeFrame);
      window.clearTimeout(stillTimer);
      ro.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      media?.removeEventListener('change', onMedia);
      sound.destroy();
      root.remove();
    },
  };
}
