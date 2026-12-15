/**
 * The scene as a React component: a box that fills its parent, with the scene mounted inside. It owns no game
 * state. Give it the frame (it adapts it and plays the moments between one frame and the next), or a ready
 * `SceneState`; take taps back as scene hits.
 */
import { type MouseEvent, type RefObject, useEffect, useMemo, useRef } from 'react';
import type { Frame } from '../../sim/view.ts';
import { type AdapterOptions, sceneEventsBetween, sceneStateFrom, titleSceneFrom } from './adapter.ts';
import { mountScene, type SceneHandle } from './scene.ts';
import type { SceneHit, SceneLook, SceneState } from './types.ts';

export interface WatchSceneProps {
  /** The game's frame; ignored when `state` is given. */
  frame?: Frame;
  /** A ready scene state (the lab and tests use this). */
  state?: SceneState;
  /** The title page's picture of the frame: dusk, the lantern lit, nothing of a night in progress. */
  title?: boolean;
  /** Time passing between two pages (see `AdapterOptions`). Keep the object stable between frames. */
  passing?: AdapterOptions['passing'];
  look: SceneLook;
  sound?: boolean;
  /** `auto` follows the system setting. */
  reducedMotion?: boolean | 'auto';
  selected?: string | null;
  seedSacks?: AdapterOptions['seedSacks'];
  onHit?: (hit: SceneHit) => void;
  /** Play immediate input feedback with `handle.current?.event('call', wall, who)`. */
  handle?: RefObject<SceneHandle | null>;
  className?: string;
}

export function WatchScene({
  frame,
  state,
  title = false,
  passing,
  look,
  sound = false,
  reducedMotion = 'auto',
  selected = null,
  seedSacks,
  onHit,
  handle,
  className,
}: WatchSceneProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const scene = useRef<SceneHandle | null>(null);
  const last = useRef<SceneState | null>(null);

  // Mounted once; look, sound and motion are pushed to the handle below.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the scene is mounted once for the life of the box
  useEffect(() => {
    if (!box.current) return;
    const mounted = mountScene(box.current, { look, sound, reducedMotion });
    scene.current = mounted;
    if (handle) handle.current = mounted;
    if (last.current) mounted.show(last.current);
    return () => {
      mounted.destroy();
      scene.current = null;
      if (handle) handle.current = null;
    };
  }, []);

  useEffect(() => scene.current?.setLook(look), [look]);
  useEffect(() => scene.current?.setSound(sound), [sound]);
  useEffect(() => scene.current?.setReducedMotion(reducedMotion), [reducedMotion]);

  const next = useMemo(
    () =>
      state ??
      (frame
        ? title
          ? titleSceneFrom(frame)
          : sceneStateFrom(frame, { selected, seedSacks, passing })
        : null),
    [state, frame, title, selected, seedSacks, passing],
  );
  useEffect(() => {
    if (!next) return;
    const before = last.current;
    last.current = next;
    if (!scene.current) return;
    scene.current.show(next);
    if (before) for (const e of sceneEventsBetween(before, next)) scene.current.event(e.kind, e.where, e.who);
  }, [next]);

  // On click, not pointerup: a dialog opened on pointerup would take the same tap's click on whatever control
  // then lies under the finger (the granary's Done button closed it at once on a phone).
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!onHit || !scene.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    onHit(scene.current.hitTest(e.clientX - r.left, e.clientY - r.top));
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a pointer shortcut; the picture never takes focus and every tap has a button in the panel
    // biome-ignore lint/a11y/useKeyWithClickEvents: the panel's buttons are the keyboard path for the same actions
    <div
      ref={box}
      className={className}
      style={{ position: 'absolute', inset: 0 }}
      hidden={look === 'off'}
      onClick={onClick}
    />
  );
}
