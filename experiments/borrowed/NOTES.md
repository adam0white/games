# Borrowed Time

## 2026-12-22 · Polish round (playtest plan small-polish-b; lab-efst, lab-57c, lab-ewj7)

**Played by the builder (scripted touch, Chromium, 360x740 and 320x568, EN and TR).** Three lives in one session: a Daily by deduction only (79 years against the sure route's 90), a search for a lost self with one lucky right name, case 5 with hands off, the notebook on and Reveal at 10 (clean proof, 51 years, two stars: the three-star goal was 67). Case 1 by deduction at 320x568. Seeded late chapters for the losing prices. No person has played any of this.

**Fixed or added, in the plan's order.**
- **Star goals on the candle.** Two ticks left of the wax at the years two and three stars need (`starTargets`, the end card's numbers), gold while the years are there, grey after; the upper tick carries a star. The pause card repeats them. Cases only.
- **Setting `reveal`** (`borrowed:set:reveal`, 5 / 8 / 10, default 5, menu Options only). The price is fixed when a life starts and travels in the run (`s.show`, present only at 8 or 10, so a default run and every Daily are the objects they were) and in the reload record. The Daily always charges 5. `proofRoute` and the goals use the run's price. The lab start record's `reveal` is the price in force.
- **A price that ends the life says so.** Line-up: "Ends this life" in red when the wrong-name cost is at least the years left (it read "Ends this chapter"). Puzzle: Reveal, its price and the wrong-tap line turn red, and the candle shows the red band.
- **Hint wording.** With no clue held in the chapter, a pair that cannot be settled says "Another memory holds the clue" (it said "A clue is still missing"). The recommended move (Later) is unchanged. Measured in Node: of 8,580 stuck pairs in 1,440 case deals and 11,990 in 2,000 classic lives, none lacks a clue in another memory, so the old line was true but read as "you overlooked one".
- **lab-57c leftovers.** A memory that holds one kind twice draws it once (orb, mirror tag, photograph, memory card, notebook kinds and words; the deal, events and `noteModel` are untouched). The Daily share card shows results as gold or red frames and no faces; "Include the faces" puts them back. With pointing hands off, the practice hand and the Later hand are no longer drawn (they were).
- **Clean proof seal** (`save.book.clean[n] = 1`, optional): a case solved with no Reveal and no wrong tap (none with `?lies=0`, which has no photographs to judge). Wax mark on the end card, the book cell, the album caption and the share card. Play goes: first unsolved case, then the lowest case under three stars, then the lowest unsealed case ("Case 5 · for the seal"), then "Book finished · Case 12".
- **The Daily** end card shows no stars and adds "Today's sure route: N years · you: M" (`referenceYears`). The Daily button carries the last seven days as marks (no added height); a second Daily of the day is labelled "Replay · no score" and deals the card's own day, also when the card stayed open past midnight.
- **Look for a lost self** (mode `seek`): an empty gallery circle offers a classic life dealt to hold that role (`seedWithRole`: of the first six seeds that hold it, the one that adds most missing roles). It fills the gallery and album, sets no Best and no star, and the offer and end card say so. Not offered on a `?seed=` link. `save.seeks` (optional) counts searches begun, so a search left and begun again deals another life. On a short screen the circles take taps over the full width between them (34 px at 320x568, 22 px high there: still under 44; a taller gallery would push the menu past the screen).
- **Album pages say which life** (`case`, `stars`, `clean`, or `day`, `score`, or `seek`; `years`). Pages saved before have none of these and render as before. A new page draws an empty frame, not the dashed "0", for a chapter with no photograph. **Conflict with the plan:** the plan asked for the frame on every page; old pages keep the "0" because the hard rule says old album pages render as today.
- **Small repairs.** Pause card opaque; chapter title not drawn under it; line-up and chapter card nearly opaque; the star-goal line breaks only between goals; case share card carries stars, seal and years; the candle shows the burn as a multiple of the classic pace ("×1.5" in a classic Old chapter, "×2" in case 7's) and a taller flame, where it is a fifth or more above that pace. In a puzzle that needs a clue the price's candle flame no longer covers the hint, and Later's arrow stands clear of a longer word ("Sonra bak"). A new end card opens at its top (at 320x568 it kept the place the last one was scrolled to, title cut off).

**Measured (bots.mjs section 11; the row for 8 is printed only with `--full`, to stay inside the 30 s CPU limit).** Years left, deduce first / buy Reveal when stuck / tap blind when stuck. Reveal 5: classic 71.7 / 78.6 / 75.4. Reveal 8: 72.0 / 72.2 / 75.4. Reveal 10: 72.2 / 67.9 / 75.4. The cases follow the same order. A blind tap on an undecided pair costs 6 years on average at every Reveal price (`PICK` 12, half the time), so at 8 or 10 tapping blind beats both buying and deducing: `SHOW < PICK / 2` no longer holds. The seal is the only thing here that pays for pure deduction. **Unresolved, owner:** whether a dearer Reveal should come with a dearer wrong tap.

**Left.**
- **Cross out faces by hand (plan item 9, lab-ewj7): not built.** Auto marking is drawn in five places (face strip, puzzle grid, line-up, the "N faces still fit" line and the Who? glow, notebook faces) and the proof rule reads the same set. Hand marks need a decision on each (does the line-up still refuse a ruled-out face, does Who? still glow) and a place in the reload record. That is a design, not a setting beside the notebook.
- **Daily rules Classic / Case (plan item 10):** owner question, not built.
- The menu at 360x740 in English is 756 px tall (the lab notice's last line is cut); it was before this round. The five Options rows now are six.
- The tuning table below is stale (`LIFE` is 135, `WRONG` 30); not rewritten.

**What would show the additions worked (lab records).** `reveal` in start records other than 5, and whether those players' `lies.shown` falls while `lies.wrong` rises (the blind-tap finding). `clean` in case end records, and replays of solved cases after the seal exists. `seek` start records and `sought: true` ends. Daily runs on consecutive days by one device.

**Unchanged, compared with main's files on 2026-12-22 (whole run objects, every chapter).** 480 case deals (12 cases, 40 tries each) and their star goals, 800 Daily dates from 2026-01-01, 1,000 classic seeds: no difference.

**Check.** `check.mjs chromium --polish` runs ten named steps alone (they also run in the default check). Faults planted on 2026-12-22, each failing its step: ticks at 30% and 50% of the candle; "Ends this chapter" always; the Daily charging the option's price; the Later hand with hands off; a doubled kind in the notebook; a seal for any solved case; faces on the default Daily card; Best set by a search; the end card's scroll not reset; a doubled kind on the orb, in the photographs, on the memory card (each alone); the replay taking today's date; searches not counted; the burn chip compared after rounding (case 3's 1.23); a circle's tap radius; the old gallery key line. The Turkish `gallery-pick` step of the language tour failed on main too since the site's mark came to the menus (PR 1116): the mark made the card 644 of 640 px, and `kit/mark.js` hides it 60 ms after the card grows, while the step measured at once. The tour now waits for that; an overflow that stays still fails it. A fixed Playwright clock cannot be used with the reload record (it replaces `performance`, and the page then drops the record).

## 2026-12-22 · Notebook setting and playtest fixes (lab-ndmm, lab-efst)

Older dated history (rounds of 2026-11-23 to 2026-11-28, audits, bot tables) was cut from this file on 2026-12-22; it is in git (`git log -- experiments/borrowed/NOTES.md`).

- **Setting `notebook`** (`borrowed:set:notebook`, off/on, default off, menu Options only).
- **Rule (lead, 2026-12-22): the notebook gives no scoring advantage.** It shows photographs only of solved memories. A memory left for later says "Left for later. Walk back to look." and shows none; the open one says "Open now". With that, notebook runs score normally (stars, Best, Daily).
- **Rule (lead, 2026-12-22): only what the player has opened.** A memory whose orb has been inside the map view (`orbSeen`, a set kept for the run, not saved) is listed by name with "Not opened yet" and nothing else. Clue kinds appear only once it has been opened, as the map shows them under the run's preview setting.
- **Rule (lead, 2026-12-22): one rule for run settings.** Previews, notebook and hands are read once when a run starts (`syncRun`, the same moment as `rec.start`) and used for the whole run in drawing and input; another tab's change applies from the next run. Hands changed on this run's own pause card apply at once. The stale cached `preview` after a change in another tab existed on origin/main too (it was read only in this tab's own onChange); fixed here.
- The record is `notes.js` `noteModel(s, seen)`, pure. `notes-proof.mjs` (Node, also the first step of the notebook tour) plays Daily seed 4255996399 (leave the free memory, open Push, buy Show; two faces fit) and proves the record is the same whatever the photographs left behind hold, lists no memory not met and no clue kinds of a memory not opened.
- Opens from the bar (Notes), N, the Pause card, and a corner button on a live puzzle and on Who?. It pauses the game. Esc, Backspace, N close; arrows, PageUp/PageDown, Space scroll. A held close key does nothing more (no second screen closed).
- Words for readers: clue, face (with what rules it out), kinds and photograph canvases carry `role="img"` and an `aria-label` (EN and TR: `kind0..3`, `val0_0..val3_3`, `seal0..3`, `notes…A` keys). A photograph's words name its seal and say when it is crossed, exactly when the picture shows it (solved memories only; the lie's seal).
- Opening by a pointer press drops a click that follows within 800 ms (as the chapter card's Menu does). The real-touch step passes in Chromium with and without this guard: unproven there.
- Each opening records a `notebook` lab event (`from`, `via`, `found`).
- **Fixes from the same notes:** Light's reach also shows faintly when near (within `GLOW_R + 2.5`) before spending; key caps (1 to 4, N, Enter) on the bar for keyboard players; the price float rises from the pressed button; the case row fades at the edge where more cases wait.
- **Checked and left alone:** "Find the lie" is explained since PR 1079 (practice line, compare-faces hint); the bar hiding the bottom map row did not reproduce at 360x740 or 500x800.
- **Mutations that fail the tour (2026-12-22):** seal crossed from the exposed list; the seal's cross drawn always (read from pixels); a year burned on opening from the island; a write on opening; unseen memories listed; photographs of a memory left for later; one year taken when the Light ring appears (the candle's change must equal burn x ticks); a pause-card change taking another tab's notebook setting.
- **Failing on origin/main too (2026-12-22, not from this work):** `check.mjs chromium --words` fails "tr gallery-pick has no DOM overflow" (`DIV 12,0,336,640`, the Turkish menu at 360x640 with a gallery pick shown). Same failure with origin/main's game folder. Not fixed here.
- **Open:** five Options rows scroll at 360 px (they scrolled with four); the Who? corner button covers the candle's years; torn photographs are drawn without their torn edge; no person has played with the notebook.

## 2026-12-08 · Case difficulty (lab-039)

- **F3.** The icon setting for crossed-out photographs defaults to Shown. Hidden leaves the unopened orb and mirror unlabelled and hides the corresponding offscreen icon. Collecting the memory shows its real reward. Across the first 120 deals in cases 4–12, matching the preview to just one print identified the true print in 6,793 of 6,840 puzzles before and with Shown, and in 0 with Hidden. Classic lives and Dailies have no crossed-out prints.
- **F5.** Each case keeps the 30% and 50% star goals up to the years a legal proof route retains. The route planner knows the deal when it chooses which memories to visit. The replay pays for walking, abilities and any Reveal needed to prove each name. In case 7, deal 15, even free travel leaves at most 61 years against the original 63. A replay collects Free and Push, Leap and Push, then Leap and Light, finishing with 49 against the new target of 49. Across the first 120 deals per case, this route earned three stars on 1,372 of 1,440 deals before and 1,440 after. Only those 68 goals moved. The smallest three-star goal was 34. A further 3,600 deals on a separate sequence reached their targets using the prior movement and puzzle driver, at both paces, with and without puzzles. The score and end card use the same targets.
- Review, 2026-12-08: if the reference route ever fails to prove every self or throws, the case keeps the standard 30% and 50% goals, so a failed replay can never hand out free stars. The icon setting is on the menu's Options only: a fourth row in the pause panel overflowed a 360 × 640 screen. A look, pace or hints change from the pause panel now also takes effect at once.
- The local November 24–December 7 play report contained five runs and two fresh sessions on one device. The targets above use replay data. Player preference for the new preview is unmeasured. The existing setting events and run-start records include the preview choice.

## What it is

You have forgotten who you were. A run is one life in three chapters (the child, the grown-up and the old one), each on its own island, all lit by one candle. You walk for free, but every ability you use burns years from the candle, and the years left carry into the next chapter. In each chapter you name who you were from six drawn portraits. At the end the three selves stand side by side as one life.

## Where the idea comes from

The idea comes from tester t1, note #107, a request for a game where you have abilities, uncover a forgotten identity, and every use of an ability shortens your lifespan. It is not a rebuild of an archived game. Nothing was copied, ported or imported from `archive/`.

## Rules

- **Who you were.** A person has four kinds of feature:
  - hat: crown, straw hat, cone hat, beret
  - tool: brush, flute, key, flower
  - pet: cat, bird, frog, snail
  - place: sea, forest, city, peaks

  Hat and tool together give a role name (16 roles, for example Spell Painter or Busker).
- **The six faces.** Each chapter deals 6 portraits (`makeFaces`). For each kind, one pattern is drawn and its values are dealt to the faces in a random order:
  - chapters 2 and 3 draw from `GROUPS`: 4+2, 4+2, 3+3, 4+2;
  - the child draws from `CHILD_GROUPS`: 4+2, 3+3, 2+2+2, because two-kind separation is rarely reached with the 4+2 patterns.

  Every value on the board is shared by at least two faces, so no single memory names anyone. The faces are built without reference to the answer, and the answer is then drawn uniformly from the six. This is why guessing at once lands at chance.
- **Memories.** Each memory shows which kinds it holds before you open it. A kind you already know shows dimmed.
  - **Free:** one kind (two with the puzzles: its second kind is the least telling one), next to the start. Chapters 1 and 2 only.
  - **Push** (13 years): a boulder blocks one memory.
  - **Leap** (16 years): one memory sits beyond water. Leap from the blue-ringed pad. The memory raises a stepping-stone bridge back.
  - **Light** (10 years): one memory sits in a dark patch. Come within 2.3 tiles and light it.
  - **Rewind** (20 years): a broken mirror that shows two kinds. Chapters 2 and 3 only.
  - With the puzzles, each memory shows the kinds of all its photographs: a clue memory holds its own kind and the clue kind, and the old mirror holds three kinds.
- **Life.**
  - The candle burns 0.15 years a second while an island is in play, 0.225 when old.
  - It does not burn on the portraits, the chapter card or the pause card.
  - Walking is free.
  - A tap on an ability with nothing to use it on costs nothing and says "Not here".
- **Naming.** "Who?" opens the six portraits. Pick one and press "That's me!", or tap it twice.
- **Seeds.** `?seed=<n>` fixes every run's seed. The Daily button seeds from the local date (`dailySeed`), so everyone gets the same three chapters on a date. Only the first Daily run of a date to show an answer counts toward the Daily score and Best.

## Input

- Tap or hold on the island to walk there by the shortest path. A held finger that slides changes the goal tile.
- The bar at the bottom: Light, Push, Leap, Rewind, Who?.
  - A button lights up only when that ability would open something where you stand.
  - Each button shows its price in years. A price that would kill you shows red.
  - The price of a ready ability is also striped in red on the HUD candle.
- Keyboard:
  - Arrows or WASD walk one tile. 1 to 4 use abilities.
  - In practice and live puzzles, 1 picks the left photo and 2 picks the right. Arrows move the outline. Enter or Space picks the outlined photo.
  - In a live puzzle, Backspace leaves the memory for later. S pays five years for Reveal. Press ? to show the current keys for free (lab-efst, desktop sequence in `check.mjs`).
  - Tab to Light or try it out of range to see its reach around the dark memory.
  - Enter or Space opens the portraits. In the portraits, arrows choose a face, Enter names it, and Backspace goes back.
  - Enter or Space goes on from a chapter card.
  - N opens the notebook when its setting is on (2026-12-22).
  - P or Escape pauses.
- Teaching by doing: on a first run a ghost finger points at the free memory, and the first puzzle of each form teaches itself (see "memories that lie"). In the first three runs a finger points at each ability button the first time it becomes ready.
- First-time hint: the shared kit hint (`../kit/hint.js`, kind `tap`, key `borrowed:hint`) shows after 3 s of idle play to a player with no save. It goes on the nearest tile above the player, in the island's middle column, with no memory or player on it or on the two tiles below (`clearSpot`, passed as `bottom`); plain ground is preferred, so on some islands it sits over a rock or water. While it shows, the ghost finger waits; any touch or key ends it for good. `check.mjs` asserts that `?hint=hand` shows it after idle play and that a tap removes it.

## Tuning numbers (`sim.js`)

| Constant | Value |
| --- | --- |
| `LIFE` | 150 years for the whole run |
| `BURN` | 0.15 years a second (× 1.5 when old) |
| `WRONG` | 15 years |
| `PICK` | 12 years for a wrong tap on a puzzle |
| `SHOW` | 5 years for Show me |
| `SELF_POINTS` | 100; years × 10 added only when all three are right |
| `SPEED` | 3.2 tiles a second |
| Costs | Light 10, Push 13, Leap 16, Rewind 20 |
| `GLOW_R` / `NEAR` | 2.3 / 1.5 tiles |
| `FACES` | 6 |
| `CHAPTERS[k].apart` | 2, 1, 1 |
| Island | 7 × 16 tiles, 3 templates, dealt in a random order, mirrored |
| Tick | fixed 60 Hz, frame dt capped at 0.25 s, drawing interpolated |

These values were tried before the ones above:

| Setting | Result |
| --- | --- |
| `LIFE` 120 | The careful bot's minimum was 7.6 years. Eight slow-bot runs faded. |
| `LIFE` 135 | One slow-bot run ended at 0. |
| `LIFE` 150 | Kept. The spender still fades on every run. |

## What the browser check covers (`check.mjs`)

The puzzle coverage added on 2026-11-24 is listed in "memories that lie" at the top. The free memory and every memory below are now won by a puzzle in the check.

`fnm exec --using=26.12.0 node experiments/borrowed/check.mjs [webkit|chromium]` serves `experiments/` and answers `/notes/button.js` with an empty script. It intercepts the lab endpoint. It fails on any page error, console error or 4xx/5xx response. The answers of seed 7's three chapters are computed in Node; the page does not expose the current answer.

**WebKit iPhone 13 and Chromium Pixel 7** (touch PointerEvents):
- The house rules of `kit/check/phone.mjs`:
  - no zoom;
  - no audio context before a touch, and one after Play;
  - Play, `#pause`, `#toMenu` sends exactly one `left` run and one events record.
- **Run 1, chapter 1.** The child island has no mirror. The test then:
  - walks to the free memory;
  - pauses mid-walk (time and position frozen);
  - uses Light (−10) and collects the lit memory;
  - taps a useless ability, which costs nothing;
  - names the right face.

  The chapter card follows, and Go on starts chapter 2 with the years carried over exactly.
- **Run 1, chapter 2.** The grown-up has the mirror. A wrong name by double tap costs exactly 15 years, and the run goes on.
- **Run 1, chapter 3.** The old island has no free memory. A right name ends the run `mistaken` with 200 points, the end card says "1 wrong name", and there is still one audio context.
- **Run 2.** All three named right gives `remembered`. The score is above 300.
- **Run 3.** The candle is set near zero, which gives `faded`.
- **Run 4.** Blur pauses and P resumes. Menu gives `left`.
- **Reload.** best, gallery (distinct roles), runs = 3 and `v: 1` persist.
- **Round-1 save** (360 × 640 context). A seeded round-1 blob loads: best 530, two roles, 4 runs, sound off. Play starts.
- **Run 5.** Chapter 1 is named, then Push, Leap and Rewind are used on the grown-up's island, with the candle topped up between them. Each costs its price and its memory is collected. Then `left`.
- **Lab.** Five runs carry all four outcomes. The `mistaken` run has `summary.chapters` = right, wrong, right and three `chapter` events. Every run has fewer than 300 events.

**Chromium 360 × 640:**
- no sideways scroll;
- the island, the bar, all six portraits and the lineup buttons are on screen;
- one full run with a portrait screenshot in every chapter, the chapter card, and an end card that fits;
- Daily uses the date's seed;
- only the first Daily of a date to show an answer sets the Daily score and Best; a replay, or a fresh start after leaving, does not.

**Chromium desktop 1280 × 800:** keys and mouse walk. Enter, arrows and Enter name a face. Enter goes on from the chapter cards. All three chapters end `remembered`, and the end card fits.

The pause card's Menu button id is still `#toMenu`.

## Not verified

- A real phone. All checks ran in Playwright's WebKit and Chromium with emulated devices.
- Audio on a real phone.
- A person playing:
  - how long a person really takes (the 136 s is the slow bot's, without the time spent on the portraits);
  - whether the chapter twists feel harder rather than only different;
  - whether a person reads the old chapter's faster burn without a visible cue on the candle;
- Safe-area insets on a notched phone (only checked at zero).

## Known weaknesses

- **Rewind button in chapter 1.** The child chapter shows the Rewind button although there is no mirror. A tap says "Not here" and costs nothing.
- **Old chapter burn.** The faster burn is told only on the chapter card. The candle itself looks the same.
- **Score scale.** The score has two scales. A run with a wrong name scores at most 200. A perfect run scores 300 plus the years left × 10 (about 1100 for a careful player). This is deliberate, but the jump is large.
- **Rewind is close to forced when old.** The careful bot uses Rewind on 97% of runs. With no free memory, the mirror's two kinds are nearly always worth 20 years in chapter 3, so some of the 4.45 uses are not real choices.
- **Nowhere to leave on some screens.** There is no pause button and no Menu on the reveal or the chapter card. The candle is frozen there, but a player cannot leave from those screens.
- **Lineup title and pause button.** On the portraits the title sits next to the pause button. A longer title would run under the button, so the title stays "Who were you?" in every chapter. The portraits' age (short body, white hair and stick) shows which chapter it is.

## Ideas of the builder

- Dim the abilities a chapter's island cannot use. In chapter 1 that is Rewind.
- **Score alternative (not run).** Use one scale: always count the years left, and make a wrong name cost more, for example about 45 years. That estimate is not measured. Then years matter after a wrong name too.
- Give the old chapter a visible cue: a taller flame, or a faster drip on the candle.
- An optional cross-out on a portrait (a long press) for players who eliminate by hand.
- A "lives" page in the gallery that shows whole runs (three selves) as well as roles.

## Kit candidates

- A `pauseCard` helper: Resume / Menu / Sound plus the `#pause` round button and the blur pause.
- A `safeArea()` reader (the hidden probe element that reads `env(safe-area-inset-*)`).
- A fixed-tick loop helper (`acc`, capped dt, interpolation alpha, freeze while paused).

## For the lead

- The decisions of 2026-11-24 are listed under "memories that lie" at the top.

- Add `borrowed` to `LAB_PROTOTYPES` in human-framework `apps/site/src/lab/games.ts`.
- Add `borrowed: page => started(page, 'borrowed', 'borrowedState', '#toMenu'),` to `experiments/kit/check/phone.mjs`.
- Lab readers: the run's start record now has `islands` (the order, for example "231") in place of round 1's `island`. The run outcome is for the whole life. Per-chapter results are in `chapter` events and `summary.chapters`.

## 2026-12-14 — powers and Who? by keyboard (lab-tihv)

The four powers were drawn on the canvas only. `#powers` now holds four real buttons laid over the drawn ones (transparent, no pointer events, an outline when focused), named "Light, costs 10 years" and so on, shown only while a watch is in play. Each does what a tap on the drawn button does. Tab order: Pause, the four powers, Who?. `check.mjs chromium` passes. Not checked with a screen reader.
