# The scene: how to put it in the game

The scene is a picture of the village that is also the status display. It is one canvas, drawn in code. It reads
a plain `SceneState` and never touches the sim. Nothing in the game imports it yet.

## Files

| File | What it holds |
| --- | --- |
| `types.ts` | `SceneState`, `SceneEventKind`, `SceneHit`, `SceneLook` |
| `adapter.ts` | `sceneStateFrom(frame, options)`, `sceneEventsBetween(prev, next)` (pure) |
| `layout.ts` | sizes, where each person stands, name ribbons, `hitTest` (pure) |
| `model.ts` | the moving state: walking figures, moments in flight, rings, light wedge (pure, no canvas) |
| `shapes.ts`, `color.ts` | figures, wolf, thief, sacks, houses, bell |
| `paint-ink.ts`, `paint-ember.ts` | the two looks |
| `sound.ts` | Web Audio, one master gain |
| `describe.ts` | one sentence per wall for screen readers |
| `scene.ts` | `mountScene(container, options)` |
| `WatchScene.tsx` | the React wrapper |
| `sample.ts`, `lab.ts`, `../../../../scene-lab.html` | sample states, the scripted night, the lab page |

## API

```ts
const scene = mountScene(container, { look: 'ink' | 'ember' | 'off', sound: false, reducedMotion: 'auto', state });
scene.show(state);                 // the whole picture; figures walk to their new places
scene.event(kind, where?, who?);   // one short moment
scene.setLook(look); scene.setSound(on); scene.setReducedMotion(true | false | 'auto');
scene.hitTest(x, y);               // CSS pixels inside the container -> SceneHit | null
scene.describe();                  // string[]: west, gate, mill, east, village
scene.destroy();
```

`container` must have a size and `position: relative` or `absolute`. The canvas fills it.

## Where to mount

`App.tsx`, the block that today reads (about line 508):

```tsx
<div className="w-mapwrap lk-scene" inert={menu || feedback}>
  <MapCanvas frame={displayFrame} selected={selected} onHit={onHit} />
```

Replace the `MapCanvas` line with:

```tsx
{sceneLook === 'off' ? (
  <MapCanvas frame={displayFrame} selected={selected} onHit={onHit} />
) : (
  <WatchScene
    frame={displayFrame}
    look={sceneLook}
    sound={sceneSound}
    selected={selected}
    handle={sceneHandle}
    onHit={(hit) => onHit(mapHit(hit, displayFrame))}
  />
)}
```

`WatchScene` is `position: absolute; inset: 0`, the same box as `.w-mapbox`. `.w-mapwrap` already has
`position: relative` (check this after the other builders' edits). Keep `MapCanvas` as the `off` look: it is the
fallback and the comparison.

`onHit` in `App.tsx` takes the map's `Hit`. Map a `SceneHit` to it:

```ts
function mapHit(hit: SceneHit, f: Frame): Hit {
  if (!hit) return null;
  if (hit.kind === 'person') return f.watchers.some((w) => w.id === hit.id) ? { kind: 'watcher', watcher: hit.id as WatcherId } : null;
  if (hit.kind === 'slot') return { kind: 'post', post: `${hit.wall}-${hit.slot + 1}` as PostId };
  if (hit.kind === 'wall' || hit.kind === 'house') return { kind: 'section', section: hit.wall };
  return null; // store, bell, hall: nothing listens yet
}
```

`SceneHit` also reports `store`, `bell`, `hall` and `house`. The game has no handler for those yet.

## Calls per game event

`WatchScene` calls `show` for every new frame and plays what `sceneEventsBetween(previous, next)` finds. That
covers, with no code in `App.tsx`:

| Change between two frames | Moment |
| --- | --- |
| a wolf appears in `seen` | `wolf-approach` at its wall |
| a thief reaches `foot` | `thief-at-wall` |
| a token becomes `in` | `breach` (the wolf runs to the store) |
| a token becomes `fled` or leaves while outside | `wolf-turned` / `thief-repelled` |
| `grain` falls during the night | `grain-taken` at the crossed wall |
| a watcher's posture becomes frozen or afraid in the light | `freeze` |
| a watcher leaves the post they were at | `leave-post` |
| a watcher arrives at a post at night | `relief` |
| `bellSwinging` turns true | `bell` |
| a villager id is new | `arrival` at the gate |
| phase becomes dawn | `dawn` |

Four moments cannot be read from frames. Call them through the `handle` ref:

| When, in `App.tsx` | Call |
| --- | --- |
| the player sends `warn`, `help`, `relieve`, or a dusk `post` to a person | `handle.current?.event('call', wall, who)` |
| that person does it | `event('nod', wall, who)` |
| the sim records a `refused`, `deferred` or `modified` note for them | `event('refuse', wall, who)` |
| the frame's reply is "No reply comes" (view.ts, about line 343) | `event('no-answer', wall, who)` |

I did not find the outcome of a request as a typed field on `Frame`: `NightNote.kind` (state.ts line 226) holds
`refused | deferred | modified` but `Frame` carries only `alerts` with text. The clean fix is one typed field on
`Frame` (for example `lastReply: { who, kind } | null`). That is a sim change, so it is not made here.

## Layout CSS

The scene needs 38 to 45 percent of the height on a phone. Today the stage rows give the map 208 px at night,
100 px or 70 px during the guided dusk, 120 px at dawn (`watch.css`, `.w-stage` at about line 1698 and the phone
rules at about lines 2833, 2859, 2883). With a scene look on, the rows should be:

```css
/* Only when a scene look is on: App puts `has-scene` on the root next to the phase class. */
.has-scene .w-stage,
.has-scene.phase-night .w-stage,
.has-scene.phase-dawn .w-stage,
.has-scene.phase-dusk .w-stage,
.has-scene.phase-dusk .w-stage:has(.w-dusk.is-guided) {
  grid-template-rows: auto clamp(216px, 42dvh, 380px) minmax(0, 1fr);
}
.has-scene.phase-goal .w-stage {
  grid-template-rows: clamp(216px, 42dvh, 380px) minmax(0, 1fr);
}
@media (min-width: 900px) {
  .has-scene .w-stage { grid-template-rows: auto minmax(320px, 56dvh) minmax(0, 1fr); }
}
/* The scene is a grid row, never sticky and never an overlay, so no control can sit under it. */
.has-scene .w-mapwrap { position: relative; overflow: hidden; z-index: 0; }
/* The controls row scrolls on its own; the commit bar keeps clear of the home indicator. */
.has-scene .w-stage > :last-child { min-height: 0; overflow: auto; padding-bottom: env(safe-area-inset-bottom); }
```

The selectors must be at least as specific as the guided-dusk rules or come after them. The first row is `auto`
because the night clock row is 76 px and the other phases use 44 px.

The scene never takes focus and never covers a control. The canvas has `role="img"` and an `aria-label` made from
`describe(state)`. For a live region, render `scene.describe()` into a visually hidden list beside it.

## Storing the look

The game has no settings store. The one existing pattern is a guarded `localStorage` read in
`ui/exporting.tsx` (`stored(key)` with `try/catch`, key prefix `hf-lab-`, a `storage` listener to stay in step
across tabs). Follow it:

```ts
const LOOK_KEY = 'hf-watch-scene-look';   // 'ink' | 'ember' | 'off'
const SOUND_KEY = 'hf-watch-scene-sound'; // '1' when on
const [sceneLook, setSceneLook] = useState<SceneLook>(() => {
  const v = stored(LOOK_KEY);
  return (SCENE_LOOKS as readonly string[]).includes(v) ? (v as SceneLook) : 'ink';
});
```

Write with `localStorage.setItem` inside `try/catch` when the player picks. Put the picker (three choices: Ink,
Ember, Plain map) and the sound switch in the existing menu. Default look: `ink` is my proposal, because it reads
better in daylight on a phone; the owner compares by playing. Sound defaults to off and starts only after a tap.
Send the chosen look with the lab telemetry if the owner wants to compare looks by data.

## What the adapter invents

The sim has no data for these. The adapter derives them from the frame, the same way every time:

- Moon: from `year` and `winter.night`. Weather: from the same two numbers (clear, snow, wind, storm).
- Windows: all lit at dusk; they go dark one by one with `nightProgress`; relit at dawn.
- Houses: exactly `homes` houses and `ruins` burnt ones, shared between walls by where villagers live.
- Tracks: `warned` (the scout's wall at dusk) is drawn as tracks in the snow beyond that wall.
- Seed line: `need + 4`. The 4 equals `SOW_SEED` in `sim/season.ts`; a test pins it. Pass `seedSacks` to change it.
- A breached wall: a token `in` at that wall, or an `in` alert for it this night.

If the game should not show weather it does not simulate, set `weather: 'clear'` after adapting.

The scene shows only what the frame shows. A watcher outside the lantern has condition `unseen`: a grey figure
with no posture. A mover outside the light is a dark smudge with a plain ring, not a wolf.

## The lab page

```
cd games/watch && fnm exec --using=26.12.0 npx vite
```

Open `http://localhost:5173/watch/scene-lab.html`. Query parameters for screenshots: `look`, `scene`
(`village|dusk|wolf|trouble|dawn|day`), `phase`, `weather`, `lit`, `event=kind:wall:person`, `rm=1`, `height`,
`play=1|4`.

Vite dev serves the page with no config change. `vite build` does not include it (checked: `dist` held only
`index.html` and its assets). Knip reports the scene files as unused until the game imports `WatchScene`. For
the lab entry add this line to `entry` in `knip.json`:

```json
"src/watch/ui/scene/lab.ts",
```

## Not verified

- No live integration: `WatchScene` has never been mounted in `App.tsx`. It typechecks against the real `Frame`.
  One adapter test runs a real `WatchRun` through `buildFrame`.
- Sound has not been heard by a person. The code path ran without errors in headless Chromium only.
- Performance on a real phone is unmeasured. The scene is one canvas at device pixel ratio 2 at most, paused when
  hidden or off screen.
- `prefers-reduced-motion` was checked with the lab switch, not with the system setting.
- The request moments (`call`, `nod`, `refuse`, `no-answer`) play in the lab; the game has no typed source for
  them yet (see above).
- The CSS above was not applied to the game. The row sizes come from reading `watch.css`, and other builders are
  changing that file.
- Screen readers: `describe` is tested as text; no screen reader was run.
