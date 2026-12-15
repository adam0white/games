# Wiring the scene into the game

Nothing in this folder is imported by the game yet. Every existing file is untouched. This note lists the
exact calls, the place in `src/ui/app.ts` for each, the layout the scene needs, the settings, and what was
not verified. Line numbers refer to commit `b640d10ae75d`; another builder is changing `app.ts`, so go by
function name.

## The API

```ts
import { actForAnswer, mountScene, sceneForMoment, type Look, type SceneHandle } from './scene/scene.ts';

const scene = mountScene(container, { look, reducedMotion, sound });
scene.show({ place, minuteOfDay, day, people, mood: { tired, tense }, props }); // cross-fades
scene.act('agree' | 'own' | 'refuse' | 'insisted' | 'timeout' | 'later');
scene.voice('pencil' | 'you');
scene.tick();                 // last-seconds tick (sound only)
scene.setLook('ink' | 'lamp' | 'off');
scene.setSound(on);
scene.setReducedMotion(on);
scene.destroy();
```

`scene.ts` imports `scene.css` itself. `mountScene` adds one `aria-hidden` child to the container and sets
`data-scene-state="on|tiny|off"` on the container, which the layout CSS reads. It touches nothing else.

Helpers (pure, unit-tested):

- `sceneForMoment(id, place)` returns `{ place, people, props }` for any moment id. Unknown ids fall back
  to the place alone, unknown places to the flat.
- `actForAnswer({ verdict, insisted, quiet })` returns the act kind.

## Calls, by function in `app.ts`

1. **Module state.** `let scene: SceneHandle | null = null;` beside `let view`.

2. **`day()`**: add the container between the journal and the sheet, then mount.

   ```ts
   <div class="journal" id="journal"></div>
   <div class="sr-only" id="journal-live" ...></div>
   <div class="day-scene" id="day-scene"></div>      // new
   <div class="sheet" id="sheet"></div>
   ```

   After `app.innerHTML = ...`:

   ```ts
   scene?.destroy();
   scene = mountScene(required(document.getElementById('day-scene')), {
     look: sceneLook(),
     reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
     sound: readPref('murmur-scene-sound') === '1',
   });
   ```

   Until the first `show()` the container reports `data-scene-state="off"` and takes no room, so a day
   resumed between cards shows no empty box.

   Call `scene?.destroy(); scene = null;` wherever the day screen is replaced. `enter()` routes to
   `day()`, `evening()` and `ending()`; destroying at the top of `evening()` and `ending()` covers those.
   I did not trace every other screen (title, overlays).

3. **`drawSheet()`**, in the `if (v && s.card)` branch after `el.innerHTML = cardHtml(v)`:

   ```ts
   const at = sceneForMoment(v.id, place);
   scene?.show({
     ...at,
     minuteOfDay: s.minute % 1440,
     day: s.day,
     mood: { tired: ctxOf(s).tired ? 0.8 : 0.15, tense: 0 },
     props: { ...at.props, shelf: s.flags.shelf ?? at.props.shelf ?? 0 },
   });
   scene?.voice('pencil');
   ```

   `ctxOf` is exported from `src/sim/game-hf4.ts`; `app.ts` does not import it yet.

   `CardView` has no `place`. The smallest change is one line in `cardView()` in
   `src/sim/game-hf4.ts` (`place: m.place` on the returned object, and the field on the `CardView`
   interface). I did not make it because it is an existing file.

   `props` are only overrides: pass the ones the game state knows better than the id does. Candidates I
   found in `Flags`: `shelf` (pieces built, 0 to 3). The gym bag, the letter and Aylin's place setting are
   decided from the moment id alone today; if flags for them exist, pass `gymBag`, `letter`, `setting`.

   `mood.tense` has no source I could find in the state. Left at 0. The posture code is ready for it.

4. **`sayIt()` and `hush()`**: these already hold the answer (`const a = s.answer`). After it:

   ```ts
   if (a) scene?.act(actForAnswer({ verdict: a.verdict, insisted: a.insisted, quiet: null }));  // sayIt
   if (a) scene?.act(actForAnswer({ quiet: 'explicit' }));                                      // hush
   ```

   In `sayIt`, call `scene?.voice('you')` at the top, so the mark appears with the press.

5. **`frame()`**: where a card closes on its own (`if (had && !s.card)`), the countdown ran out when the
   player had not answered. `records()` already tells the two apart (`quiet === 'timeout'`):

   ```ts
   if (records().at(-1)?.quiet === 'timeout') scene?.act('timeout');
   ```

6. **`drawStatus()`**: the existing two-tone 660 Hz warning at ten seconds (pref `murmur-warning-muted`)
   and my `scene.tick()` are the same idea. Keep one. My recommendation: keep the existing warning as it
   is, because it is on by default and players already know it, and do **not** call `scene.tick()`. If the
   owner wants one sound setting only, delete the oscillator block and call `scene?.tick()` in its place.
   `tick` stays in the API for that case.

7. **`backPage()`** (the menu): two settings, stored the way the menu stores the others, with
   `readPref` / `writePref` and `murmur-` keys. No query-string flags.

   | Setting | Key | Values | Default |
   | --- | --- | --- | --- |
   | Picture | `murmur-scene-look` | `ink`, `lamp`, `off` | `ink` |
   | Scene sounds | `murmur-scene-sound` | `1`, `0` | `0` (off) |

   ```ts
   const sceneLook = (): Look => {
     const v = readPref('murmur-scene-look');
     return v === 'lamp' || v === 'off' ? v : 'ink';
   };
   ```

   Chips in the same pattern as the `data-speed` chips: on click `writePref(...)`, then
   `scene?.setLook(look)` or `scene?.setSound(on)`. Suggested plain labels: "Picture: Ink / Lamplight /
   None" and "Scene sounds: On / Off".

   Reduced motion follows the system setting. To follow a change while playing:
   `matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => scene?.setReducedMotion(e.matches))`.

Sound needs no call from `prepareSound`: the scene listens for the first pointer or key press itself and
creates its audio context only when sound is on and a gesture has happened.

## Layout

All of it is in `scene.css` under "where the scene sits in the game's day screen". It is written against
the current `style.css` and needs no edit there.

- Phone, card open: the card becomes as tall as its words and choices, the journal keeps its 64px minimum
  (instead of 112px), and the scene takes what is left, up to `min(70vw, 310px)`.
- Phone, between cards: the scene sits above the "Next choice" button at `min(56vw, 30dvh)`, so her answer
  can be watched.
- Below 54px of room the scene hides itself and its border. The card and its choices never move for it.
- 700px and wider: the scene heads the left column above the journal, 3:1. The card keeps its column and
  full height (it also stays in the right column for the first card of a day, which today is centred).
- `look: 'off'` removes the element from layout. The day screen is then exactly as it is today.

`fitCard()` sets inline sizes on the card. I did not run it against this layout (see below).

## Not verified

- **The real game with the scene mounted.** Everything was checked in `scene-lab.html`, whose mock card
  uses the game's real `style.css` and markup copied from `day()` and `cardHtml()`. `fitCard()`, the
  tutorial prompt, the toast and the cast-skip notice were not exercised.
- **Sound.** Written and unit-tested for "no audio context before sound is on and a gesture". Never heard:
  the checks ran in a headless browser. Levels and timbre need ears.
- **Speed on a mid phone.** Not measured on a device. Static planes are painted once; moving details are
  small transforms and opacity; the two blurred light planes are the most expensive part.
- **Production build.** Checked: `test/production-startup.test.ts` runs `npm run build`, and the `dist`
  it left holds `index.html` only, with no `scene-lab.html` and no scene code. `vite dev` serves the lab
  with no config change.
- **knip** will report this folder as unused until `app.ts` imports `scene/scene.ts`. `lab.ts` is only
  reached from `scene-lab.html`; if knip still flags it after wiring, add `scene-lab.html` as an entry.
- **Screen readers.** The scene is `aria-hidden` with no focusable content (unit-tested on the markup).
  Not checked with a reader.

## Choices I made that the owner may want to change

- A sixth act, `later`, for the `deferred` verdict (a raised palm and a half step back). The brief listed
  five.
- Rain on the bus for `bus-4` and `bus-11`. The text does not mention weather. Remove the two rules in
  `data.ts` (`RULES`) if that is too much invention.
- Mum is never drawn, also at `dinner-3` where the text has her at the table. Photos are never drawn.
- The scene sits between the journal and the sheet, not inside the card, so it stays up while she answers.
- On short phones the card's words and choices leave little room. Measured in the lab with three-choice
  cards: at 320x568 the scene is hidden while a card is open; at 360x690 it shows for some cards (75px)
  and hides for others; at 390x844 it is 180 to 230px. It always shows between cards. The last choice
  sits at the same height with the scene on as with it off (measured at all three sizes). Giving the
  journal's 64px to the scene while a card is open would show it on more small phones; that hides
  earlier lines, so it is the owner's call.
