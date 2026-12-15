/** The scene the game mounts above a moment's words: the place, the people, her answer as movement, and sound.
 * Decorative only: `aria-hidden`, no pointer events, and it never changes its own height. */
import './scene.css';
import { actForAnswer, clamp, resolveSpec, sceneForMoment, soundsFor } from './data.ts';
import { restingPose } from './figures.ts';
import type { FigureSpec } from './kit.ts';
import { WORLD_H, WORLD_W } from './kit.ts';
import { actPlan, jointTransforms, type Pose, pace } from './pose.ts';
import { type Resolved, renderView } from './render.ts';
import { createSound } from './sound.ts';
import type { ActKind, Look, MountOptions, SceneHandle, SceneSpec, Voice } from './types.ts';

export type { ActKind, Look, MountOptions, SceneHandle, SceneSpec, Voice };
export { actForAnswer, sceneForMoment };

/** Below this height the picture would be a smear, so the space is left empty. */
const MIN_HEIGHT = 54;
const MIN_VIEW = 500;
let mounted = 0;

function cancelAnimations(animations: Iterable<Animation>) {
  for (const animation of animations) {
    // Canceling an in-flight animation aborts its pending Web Animations promises.
    void animation.ready.catch(() => {});
    void animation.finished.catch(() => {});
    animation.cancel();
  }
}

export function mountScene(container: HTMLElement, opts: MountOptions): SceneHandle {
  const root = document.createElement('div');
  root.className = 'scn';
  root.setAttribute('aria-hidden', 'true');
  root.setAttribute('role', 'presentation');
  container.append(root);
  mounted += 1;
  const uidBase = `sc${mounted}`;
  let serial = 0;

  let look: Look = opts.look;
  let still = opts.reducedMotion;
  let resolved: Resolved | null = null;
  let shownKey = '';
  let view: HTMLElement | null = null;
  let figures: FigureSpec[] = [];
  let focus = 800;
  let acting: Animation[] = [];
  let soundKey = '';
  const timers = new Set<number>();
  const sound = createSound();
  sound.setOn(opts.sound);

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };

  function frame() {
    const off = look === 'off' || !resolved;
    if (!off && container.dataset.sceneState === 'off') container.dataset.sceneState = 'tiny';
    const w = root.clientWidth;
    const h = root.clientHeight;
    const tiny = h < MIN_HEIGHT || w < 120;
    root.classList.toggle('scn--tiny', tiny);
    // The only thing written outside our own element: the host can style itself by this (hide its border).
    container.dataset.sceneState = off ? 'off' : tiny ? 'tiny' : 'on';
    if (!view || h < 1 || w < 1) return;
    const aspect = w / h;
    const vbW = clamp(WORLD_H * aspect, MIN_VIEW, WORLD_W);
    const vbH = Math.min(WORLD_H, vbW / aspect);
    const camX = clamp(focus - vbW / 2, 0, WORLD_W - vbW);
    const box = `0 ${(WORLD_H - vbH).toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`;
    for (const plane of view.querySelectorAll('svg.pl')) plane.setAttribute('viewBox', box);
    for (const cam of view.querySelectorAll('g.cam'))
      cam.setAttribute('transform', `translate(${(-camX).toFixed(1)},0)`);
    view.querySelector('.fg-r')?.setAttribute('transform', `translate(${vbW.toFixed(1)},0)`);
  }
  // frame() changes the host's own size (its border and tiny state), so it runs on the next frame, not inside the
  // observer's callback, where the browser reports a resize loop.
  let resizing = 0;
  const resize =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          cancelAnimationFrame(resizing);
          resizing = requestAnimationFrame(frame);
        });
  resize?.observe(root);

  function stopAnimations() {
    cancelAnimations(new Set([...acting, ...(root.getAnimations?.({ subtree: true }) ?? [])]));
    acting = [];
  }

  function draw() {
    root.classList.toggle('scn--off', look === 'off');
    root.classList.toggle('scn--still', still);
    if (look === 'off' || !resolved) {
      stopAnimations();
      root.replaceChildren();
      view = null;
      shownKey = '';
      frame();
      return;
    }
    const key = JSON.stringify([look, still, resolved]);
    if (key === shownKey) return;
    shownKey = key;
    serial += 1;
    const next = renderView(resolved, look, `${uidBase}v${serial}`);
    const holder = document.createElement('div');
    holder.innerHTML = next.html;
    const el = holder.firstElementChild as HTMLElement;
    const old = view;
    root.append(el);
    view = el;
    figures = next.figures;
    focus = next.focus;
    acting = [];
    frame();
    // Cross-fade: the new view fades in over the old one, which then goes.
    void el.offsetWidth;
    el.classList.add('is-in');
    if (old)
      later(() => {
        cancelAnimations(old.getAnimations?.({ subtree: true }) ?? []);
        old.remove();
      }, 620);
  }

  function arriveSounds() {
    if (!resolved) return;
    const key = `${resolved.place}:${resolved.day}:${resolved.minute}`;
    const s = soundsFor(resolved.place, resolved.props);
    sound.ambience(s.ambience);
    if (key === soundKey) return;
    soundKey = key;
    for (const cue of s.cues) sound.play(cue);
  }

  function dilan(): { el: Element; spec: FigureSpec } | null {
    const index = figures.findIndex((f) => f.who === (resolved?.lead ?? 'dilan'));
    const el = view?.querySelector(`[data-fig="${index}"]`);
    const f = figures[index];
    return el && f ? { el, spec: f } : null;
  }

  function setPose(el: Element, pose: Pose) {
    const t = jointTransforms(pose);
    for (const j of el.querySelectorAll<SVGGElement>('[data-j]')) {
      const value = t[j.dataset.j ?? ''];
      if (value) j.style.transform = value;
    }
  }

  const onGesture = () => sound.gesture();
  const onVisibility = () => {
    root.classList.toggle('scn--paused', document.hidden);
    sound.suspend(document.hidden);
    for (const a of acting) document.hidden ? a.pause() : a.playState === 'paused' && a.play();
  };
  document.addEventListener('pointerdown', onGesture, { passive: true });
  document.addEventListener('keydown', onGesture);
  document.addEventListener('visibilitychange', onVisibility);
  frame();

  const handle: SceneHandle = {
    show(next) {
      resolved = resolveSpec(next);
      draw();
      arriveSounds();
    },
    act(kind: ActKind) {
      if (kind === 'agree' || kind === 'insisted') sound.play('agree');
      else if (kind === 'refuse' || kind === 'later') sound.play('refuse');
      const who = dilan();
      if (!who) return;
      cancelAnimations(acting);
      acting = [];
      const stance = who.spec.stance ?? 'stand';
      const base = restingPose(who.spec);
      const plan = actPlan(kind, base, stance);
      const last = plan.frames[plan.frames.length - 1];
      if (!last) return;
      if (still || typeof who.el.animate !== 'function') {
        // Reduced motion: no movement, only a short cross-fade into where she ends up.
        setPose(who.el, last.pose);
        if (typeof who.el.animate === 'function')
          acting.push(
            who.el.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }),
          );
        return;
      }
      const duration = plan.duration * pace(who.spec.mood ?? { tired: 0, tense: 0 });
      const perFrame = plan.frames.map((f) => ({ at: f.at, t: jointTransforms(f.pose) }));
      for (const j of who.el.querySelectorAll<SVGGElement>('[data-j]')) {
        const name = j.dataset.j ?? '';
        const keyframes = perFrame.map((f) => ({
          offset: f.at,
          transform: f.t[name] ?? 'none',
          easing: 'ease-in-out',
        }));
        acting.push(j.animate(keyframes, { duration, fill: 'forwards' }));
      }
    },
    voice(who: Voice) {
      if (who === 'pencil') sound.play('pencil');
      if (!view) return;
      const line = view.querySelector<SVGPathElement>('.pencil-line');
      const tip = view.querySelector<SVGGElement>('.pencil-tip');
      const mark = view.querySelector<SVGGElement>('.you-mark');
      if (who === 'pencil' && line) {
        if (still || typeof line.animate !== 'function') {
          line.style.strokeDashoffset = '0';
          line.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
          return;
        }
        line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
          duration: 900,
          easing: 'ease-in-out',
          fill: 'forwards',
        });
        if (tip && typeof line.getTotalLength === 'function') {
          const total = line.getTotalLength();
          const frames: Keyframe[] = [];
          for (let i = 0; i <= 14; i++) {
            const p = line.getPointAtLength((total * i) / 14);
            frames.push({
              transform: `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`,
              opacity: i === 0 || i === 14 ? 0 : 1,
            });
          }
          tip.animate(frames, { duration: 900, easing: 'ease-in-out' });
        }
      }
      if (who === 'you' && mark) {
        const blot = mark.querySelector('.you-blot');
        const ring = mark.querySelector('.you-ring');
        if (still) {
          mark.animate?.([{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }], { duration: 900 });
          return;
        }
        mark.animate?.(
          [{ opacity: 0 }, { opacity: 0.95, offset: 0.15 }, { opacity: 0.8, offset: 0.6 }, { opacity: 0 }],
          { duration: 1100 },
        );
        blot?.animate?.(
          [
            { transform: 'scale(0.1)' },
            { transform: 'scale(1)', offset: 0.25 },
            { transform: 'scale(0.82)' },
          ],
          { duration: 1100, easing: 'ease-out' },
        );
        ring?.animate?.(
          [
            { transform: 'scale(0.3)', opacity: 1 },
            { transform: 'scale(1.5)', opacity: 0 },
          ],
          { duration: 900, easing: 'ease-out' },
        );
      }
    },
    tick() {
      sound.play('tick');
    },
    setLook(next) {
      look = next;
      draw();
    },
    setSound(on) {
      sound.setOn(on);
      if (on) arriveSounds();
    },
    setReducedMotion(on) {
      still = on;
      if (on) stopAnimations();
      draw();
    },
    freezeAct(ms) {
      for (const a of acting) {
        a.pause();
        a.currentTime = ms;
      }
    },
    destroy() {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      stopAnimations();
      resize?.disconnect();
      cancelAnimationFrame(resizing);
      document.removeEventListener('pointerdown', onGesture);
      document.removeEventListener('keydown', onGesture);
      document.removeEventListener('visibilitychange', onVisibility);
      sound.destroy();
      root.remove();
      delete container.dataset.sceneState;
    },
  };
  return handle;
}
