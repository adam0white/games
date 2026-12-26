# Experiment lane notes

Notes that are about the lane as a whole, not one experiment.

## 2026-11-22: where the work goes (tester t1, note #33)

The lab asked "Which game should we put the most work into?". Tester t1, a second owner of the games, answered: Lantern and Ant Promotion are the best current games; put most of the time and effort into those two and drop The Long Road and Copper Afternoon.

### Left as a proposal (2026-11-22)

Focus new work on Lantern and Ant Promotion. Stop new work on The Long Road and Copper Afternoon. Removing them from the site is a separate decision; nothing has been deleted, and both stay playable at `/proto/long-road/` and `/proto/copper-afternoon/`.

## 2026-11-23: the owner's decision

The owner dropped The Long Road and Copper Afternoon. Both moved to `archive/prototypes/` and are no longer served. Copper Afternoon is kept intact there for reuse; see `archive/README.md`.

## 2026-11-23: shared code (owner)

The owner asked for the live games to be kept on shared code as a standing practice. The shared code is `experiments/kit/`; its `README.md` holds the rules and lists what is deliberately not shared yet. `experiments/kit/check/phone.mjs` runs every live experiment in two phone profiles with saves seeded in the formats players already have.

## 2026-11-23: lane test under a path with a space

`npm run check:lane` fails one test, "the real checkout plans without a collision", in a clone whose path contains a space, such as the feedback watcher's `~/Library/Application Support/...`. The test reads `new URL('..', import.meta.url).pathname`, which keeps the `%20` escape. Clean `main` fails the same way, and CI passes. Unresolved; the fix would be `fileURLToPath`.

## 2026-12-02: menus and text zoom on every game page (WCAG 1.4.4)

Decision (lab sweep, accessibility finding F12, extending the owner's four-game decision below): allow pinch zoom on the remaining pages with the same split. Menus, instructions, pause cards and end cards zoom; the play surface does not.

- The 25 pages that called `noZoom()` or capped the viewport in their HTML now call `playZoom({ surface })`. Each surface is named by id, so art canvases on menus and end cards zoom too. The ids come from where each page's play pointer listeners attach: `#c` on most pages, `#field`, `#board`, `#garden` or `#plate` on others. Three pages add DOM play controls that were already at `touch-action: none`: Night Bells' `.pad`, Saltplate's `#tuner` and the painter's `#crewCtl`. Grapevine and Follow Me had only an HTML cap and now call `playZoom` too.
- Pair is played by taps on buttons, so it has no play surface. It uses the new `playZoom({ surface: null })` option, which makes the whole page zoom while still turning off double-tap zoom. The root page's trailer slides were the one place on the site pages that blocked a pinch. They went from `pan-y` to `pan-y pinch-zoom`, which keeps the swipe.
- Each page also dropped its blockers: `user-scalable=no` and `maximum-scale=1`; `touch-action: none` on `html, body` or `*` (Sling, Face Shift); and `pan-y` on menu cards, which became `manipulation`.
- `noZoom()` stays exported (kit rule 4), and no page calls it. `scripts/zoom.test.mjs` fails on a `noZoom()` call, a viewport cap, or a pinch-blocking rule on `html`, `body` or `*` anywhere under `experiments/` except Exile. On main it listed 73 such places. `check/phone.mjs` holds every game page it opens to the `zoomable` contract. The `noZoomed` check is gone.
- Evidence came from emulated Pixel 7 Chromium with trusted CDP input, on nine games, Pair, the root page and About. Before the change, a pinch on the menu left the scale at 1 on every capped page. After it, the menu reaches 2.5. In play, a pinch on the surface stays at 1, and a one-finger drag on the surface delivers its pointer events with no `pointercancel`. When a zoomed menu leads into play, a touch on the surface returns the page to 1. A pinch on a root-page trailer slide went from 1 to 2.5.
- Unchanged: Exile, whose cap in its HTML belongs to another thread. Lantern, Ant Promotion and Advisors were already on `playZoom`. Intern's `#gauge` keeps `pan-y`, because it is a play control.
- Not verified: a real iPhone. Emulated WebKit does not zoom, so it gets only the static contract.

## 2026-11-30: menus and text zoom again in the four main games (WCAG 1.4.4)

Owner request (2026-11-30, project thread): allow browser pinch-zoom on Lantern, Ant Promotion, Sky Kitchen and Cinderhill. This reverses the entry below for those four pages; every other page still calls `noZoom()`.

- `kit/zoom.js` gains `playZoom({ surface })`, a new export, so `noZoom()` keeps its meaning (kit rule 4). The viewport meta no longer has `maximum-scale` or `user-scalable=no`, in the HTML or at run time.
- `touch-action`: the play surface is `none` (Lantern `canvas, .duetPad`; Ant Promotion `#c, #gl`, so the animal portraits on the cards zoom; Kitchen and Cinderhill every canvas, as Cinderhill's minimap and nest are play). Everything else is `manipulation`: pinch and pan, no double-tap zoom. `html, body` lost their `touch-action: none` and the scrolling cards went from `pan-y` to `manipulation`, because a pinch, and a pan across a zoomed card, need every ancestor to allow it.
- Note #74 (zoomed, then a full-screen play surface that cannot be pinched out): the first touch on the play surface while zoomed caps the viewport at scale 1 until the page is back at 1 (or 3 s), and forces one layout, because Chromium applies a changed cap only at the next layout and a canvas-only page may never lay out again.
- Evidence (emulated Pixel 7, Chromium, CDP `Input.synthesizePinchGesture`): before, a pinch on the menu left the scale at 1 in all four; after, the menu zooms to 2 or more, a horizontal drag pans the zoomed menu, a touch on the play surface returns to 1, and a pinch on the play surface stays at 1. `check/phone.mjs` asserts the new contract (`zoomable`) for these four and the old one (`noZoomed`) for the rest.
- Not verified: a real iPhone. Emulated WebKit does not zoom, so on iOS only the static contract is checked; whether iOS returns to scale 1 on the cap is unknown, as it was for `noZoom()`.

## 2026-11-23: no zoom on the game pages (tester t1, note #74)

The tester zoomed in by accident with a double tap and could not zoom back out without closing the tab. iOS Safari ignores `user-scalable=no`. Both games set `touch-action: none` on the page, which blocks the pinch that would zoom back out.

`kit/zoom.js` adds `noZoom()`, and Lantern and Ant Promotion both call it. It does four things:
- Caps the viewport scale at 1.
- Gives every element without its own `touch-action` the value `manipulation`, which turns off double-tap zoom. It uses a zero-specificity rule, so each game's own values still win, and the canvas keeps `none`.
- Cancels pinch gestures, `dblclick`, and the second tap of a double tap on anything that is not a control.
- If the page is zoomed anyway, sets the viewport again so the browser goes back to scale 1.

The phone check now asserts, in both games, that the viewport caps the scale, that no visible element is left at `touch-action: auto`, and that a double click's default is cancelled. Without the `noZoom()` call, it fails.

Not verified: a real phone. Emulated browsers do not zoom on a double tap, so the check shows the guards are in place, not that an iPhone stays at scale 1. Whether the snap-back works on the tester's iOS version is unknown.

## 2026-11-23: three new experiments from archived ideas

The owner asked for one or two new games, or a rebuild of a good idea that was wasted earlier. Three were built, each taking one idea from `archive/README.md` ("Ideas worth reusing") and none of the archived code, in the one-thumb form with no reading that tester t1 preferred:

| Experiment | Served at | Idea it rebuilds | From |
| --- | --- | --- | --- |
| Grapevine | `/grapevine/` | News changes as each person repeats it | Hearsay |
| Fix-It Stall (archived 2026-12-26) | was `/fixit/` | Hands on the object, one clear repair at a time | Copper Afternoon |
| Follow Me | `/ducklings/` | The little one does what it watched you do | What the Child Saw |

Each directory has `sim.js` (rules, runs in Node), `bots.mjs` (proves the rules and measures difficulty), `check.mjs` (its own phone-browser check) and `NOTES.md`. The shared phone check has a short section for each. None has been played by a person or on a real phone. Which of the three gets more work is the owners' call after playing.

## 2026-11-23: answers about older and online games (tester t1, notes #82 and #90)

- **Two Voices (`games/murmur`), note #82 answering #43 ("keep it or drop it?"):** "Keep, but change it". Recorded only. Keeping or dropping a game is the owner's decision, and the tester did not say what to change.
- **Crumbwar, note #90 answering #68 ("what should we build on it first?"):** "Play in a room with friends". Recorded only. Crumbwar's server is in `workers/crumbwar/`, outside `experiments/` and `games/`. Private rooms are multiplayer work beyond the owner's Crumbwar decision, so they are left for the owner.

### Left as a proposal (2026-11-23)
- Crumbwar rooms: a short code to share, and a field that holds only the people who joined with it, with bots filling the empty places. This needs an owner decision.

## 2026-11-23: answers on which games to keep (tester t1, notes #103 and #104)

- **Note #103, answering #100 ("Which of the three new games should we work on more?", Grapevine, Fix-It Stall, Follow Me or none):** "Fix-It Stall". Recorded here and in `fixit/NOTES.md`. The lane already puts most work on Lantern and Ant Promotion (note #33). Read this as: among the three new experiments, Fix-It Stall is the one to grow. Nothing was dropped; dropping Grapevine or Follow Me is the owner's decision.
- **Note #104, answering #44 ("Smoke on the Stairs: keep it or drop it?"):** "Drop". Recorded only. Dropping a game is the owner's decision, and Smoke (`games/smoke`) is a full game, not an experiment. One caution: #104 arrived 68 ms before #105, an answer the tester then withdrew as a mis-tap (#106). Both were sent from the same tap sequence, so #104 may also be a mis-tap.

### Left as a proposal (2026-11-23)
- Smoke on the Stairs: the tester's answer is "drop". Archived on 2026-11-23 on the owner's instruction (`archive/games/smoke/`; see `archive/README.md`).
- Fix-It Stall: the next working session on the three new experiments goes to Fix-It Stall first.

## 2026-11-23: a new game idea from tester t1 (note #107)

The note, in short: a new game where you have several abilities and must uncover your own past, because you have forgotten everything about yourself. Every use of an ability takes time off your lifespan, so you must find out who you are before you die.

Not built in this run. The idea fits several very different games (a story with choices, a small place to explore, an action game), and the lane starts a new game with a concept card, then looks. The lane's direction is also "fewer, focused directions" (owner, 2026-11-14). A question went to the tester about which form the game should take.

### Left as a proposal (2026-11-23, note #107): concept card
- **Working title:** Spent.
- **One line:** you wake with no memory and a lifespan bar. Each power you use costs years, and each one shows you a piece of who you were. Find out before the bar runs out.
- **Loop (one run, 10 to 15 minutes):** a small place (a house, a street, a ward) holds about 12 clues. Some can be read for free by looking. Most need a power: *Echo* (hear what was said in a room, 3 years), *Touch* (see an object's last owner, 2 years), *Open* (a locked door or box, 5 years), *Read* (a person's thoughts, 4 years), *Rewind* (relive the last minute, 8 years). Clues fill a portrait with name, work, who you loved and what you did. You win by naming yourself correctly before death; a wrong name costs 10 years.
- **Why it can be fun:** every power is a spend decision, so the player weighs "is this clue worth a year?" as a shop does. Each run reshuffles which of several pasts is true (a doctor, a thief, a soldier...), so a second run is a new mystery, and what you learned of the powers carries over.
- **Smallest slice that would test it:** one room, three powers, one true past out of three, a lifespan bar and the naming at the end. About a day's work as a no-build experiment under `experiments/`, once the tester has picked a form and the next lab session takes it up. To get the notes button, it also goes in the notes page's game list (`workers/feedback/public/notes/app.js`).
- **Open questions:** the form (asked of the tester); whether death ends the run or loops back with memory kept (a time-loop variant).

## 2026-11-23: Borrowed Time, from tester t1's note #107

Tester t1 asked for a game where you have forgotten who you are, have several abilities, and every use of an ability shortens your life. It is built as `experiments/borrowed/` (served at `/borrowed/`): three chapters on one candle, four abilities, and at the end of each chapter you pick your own face out of six. It is a new idea, not a rebuild of an archived game. See its `NOTES.md` for rules, bot results and what is not verified. The same day tester t1 picked Fix-It Stall as the game to work on more (note #103); that round is recorded in `experiments/fixit/NOTES.md`.

## 2026-11-23: two check findings (from the Lantern note #112 run)

- **`npm run check:lane` fails in a path with a space.** `scripts/experiments.test.mjs` builds a path with `new URL('..', import.meta.url).pathname`, which keeps `%20`. So "the real checkout plans without a collision" fails in any clone under `~/Library/Application Support/`, which includes every notes watcher run. It passes in a path without spaces. `fileURLToPath` would fix it. Not changed here, because it is shared code outside `experiments/`.
- **The kit self-test is flaky on Chromium.** The line `hint: not before the delay` (from `kit/hint.js`, PR #110) failed in 2 of 3 runs on the lab Mac and passed in the third. Not investigated.

## 2026-11-23: Crumbwar is boring for now (tester t1, notes #135 and #136)

- **Note #135, answering #124 ("Crumbwar: was it fun?"):** "Sıkıcı" (boring).
- **Note #136, answering #125 ("would you invite a friend to play it with you?"):** "Henüz değil, daha gelişmeli" (not yet, it needs to develop further).

Recorded only. Crumbwar's page and server are in `workers/crumbwar/`, outside `experiments/` and `games/`, so a tester note does not change them. Nothing there was edited.

What the lab saw on the live page the same evening (Chromium, Pixel 7 size, about ten seconds): one person in the room and 23 bots, a plain brown field with no food in view of the nest, and nothing on screen to aim for until the player walks out. That fits "boring", but which part bored the tester is unknown. One question went back to the tester asking what was missing.

**Follow-up, notes #146 and #147 (answers to the lab's "what made it boring?").** The tester tapped two answers: "Alan boş, pek bir şey olmuyor" (the field is empty, not much happens) and "Sadece botlar var, gerçek insan yok" (only bots, no real people). Recorded only, for the same reason as above. The second needs players, which waits on publishing; the friends room (note #90) is the part of it the lab could build.

### Left as a proposal (2026-11-23, notes #135 and #136)
- The answer is in (#146, #147). The first Crumbwar change the lab would make is a fuller field: food in sight of every nest, food that drifts in, and events every minute or so, such as a sugar spill in the middle that all four colonies race to.
- With note #90 ("play in a room with friends"), the tester's wish list for Crumbwar is a friends room and more to do. Both need work in `workers/crumbwar/`, so both wait for a lab session that the owner sends there.

## 2026-11-24: three more experiments (owner asked for further games)

| Experiment | Served at | Idea | From |
| --- | --- | --- | --- |
| Hold Your Breath | `/breath/` | Smoke comes in waves on a visible clock; hold to run, release to shelter, and the line of neighbours behind you is the risk | Smoke on the Stairs (archived) |
| Good Match | `/matchmaker/` | Match helpers to homes from clues that can mislead: seen beats heard beats said | Good Hands (archived) |
| Seed Sling | `/sling/` | Fling seeds; each flower is a new launch point; a daily garden shared by everyone and a shared name board | new |

Each was written by a Codex builder from a shared brief and has `sim.js`, `bots.mjs` (with a `--mutate` run that must fail), `check.mjs` and `NOTES.md`. The lab reran the bots, the mutation run and the phone check of each and looked at the screenshots. None has been played by a person or on a real phone. Not yet in the shared `kit/check/phone.mjs`; each game's own `check.mjs` covers it until then. Seed Sling's board is `/lab-api/board/sling` (a random device id, the typed name, the best score; sent only on Share).

## 2026-11-24: two more (Thumb Duel, Harvest Morning)

| Experiment | Served at | Idea | From |
| --- | --- | --- | --- |
| Thumb Duel | `/duel/` | Two players share one phone, the top half upside down; first to 3 of seven tiny duels; a solo ladder against three bots | new |
| Harvest Morning | `/harvest/` | Cut wheat before the rain; hire neighbours who each cost grain and each help in one way; a daily field with a device-only board | new |

Each was written by a Claude builder agent from a brief and has `sim.js`, `bots.mjs` (with a failing `--mutate` run), `check.mjs` and `NOTES.md`. The lab reran the bots and the mutation run and looked at the screenshots; the builders ran the phone checks. Neither has been played by a person or on a real phone. Thumb Duel has not had two real thumbs on one screen. Harvest Morning's fields 7 to 12 are probably too hard: the clumsy bot passes none of them. Not yet in the shared `kit/check/phone.mjs`.

Paper Boat (`/boat/`, same day): a paper boat rides a gutter stream; the player bends the current with swipes (ripples) and taps (pebbles) and never steers the boat. Ten streets and a daily stream with a device-only best. Bots: careful 30 of 30, clumsy 91% on streets 1 to 3 falling to 42% on 8 to 10 (street 7 is harder than street 8); mutation run fails. A second build of the same brief by another builder is at `/lab/boat-b/` when it lands.

## 2026-11-24: Alibi

`experiments/alibi/` (served at `/alibi/`) is a new wordless whodunit: scrub a clock to replay the evening in a cutaway house, tap suspects for picture alibis, and stamp the one whose alibi the replay contradicts. 21 seeded cases in three chapters and a daily case, each proven to have exactly one visible contradiction. It is a new idea, not a rebuild of an archived game. See its `NOTES.md` for bot results and what is not verified.

## 2026-11-24: Tiptoe Museum

`experiments/nightshift/` (served at `/nightshift/`) is a new one-thumb game: a night guard drags a torch beam and exhibits creep toward the exit only while unlit. 18 nights in three wings, a long night and a daily night. It is a new idea, not a rebuild of an archived game. See its `NOTES.md` for bot results and what is not verified.

## 2026-11-24: Night Vine promoted to /vine/

`experiments/lab/night-vine/` moved to `experiments/vine/` (served at `/vine/`); `/lab/night-vine/` redirects there and keeps the query string. The page now teaches with pictures and a moving finger instead of sentences, has Turkish (`?lang=tr` or the language button), and records play with `kit/lab.js` under slug `vine` after a notice. It is in `kit/games.json` as fresh and in `kit/check/pages.mjs`. Production recording needs `vine` added to the lab's accepted games in human-framework before sends are accepted. See `vine/NOTES.md` for bot numbers and what is not verified.

## 2026-11-24: Night Flock promoted to /flock/

`experiments/lab/night-flock-2/` moved to `experiments/flock/` (served at `/flock/`); `/lab/night-flock-2/` redirects there and keeps the query string, and the storage keys keep their `night-flock-2:` names. The page opens on a first card (Play, language, recording notice), teaches with pictures on the field and a moving finger instead of sentences, has Turkish (`?lang=tr` or the language button), and records play with `kit/lab.js` under slug `flock`. It is in `kit/games.json` as fresh and in `kit/check/pages.mjs`. Bots over 60 fresh seeds per evening: careful 98% or better on all 20 evenings, clumsy (150 ms late, 15% wrong inputs) 95% or better; a bot that knows only what the field pictures (a dotted line to the next opening or the fold, a ring, a hand, an arrow) clears all 20 evenings as dealt and 100% of 20 fresh seeds each; before the changes it won evening 1 only. The banks are forgiving from evening 2 for that reason; time limits are unchanged. Production recording needs `flock` added to the lab's accepted games in human-framework before sends are accepted. No person has played it. See `flock/NOTES.md` for numbers and what is not verified.


## 2026-11-24: Night Flock and Night Vine (tester t1, note #208, answering #198)

Asked which of Night Flock and Night Vine they would keep playing, the tester chose "None". Recorded only: dropping a game is the owner's decision.

## 2026-11-24: which small games and lab pages to keep (tester t1, notes #206, #207)

- **#206, answering #174:** the best of the six are Thumb Duel, Paper Boat and Seed Sling, between which the tester did not choose. Recorded; no game was dropped.
- **#207, answering #175:** keep Ant Draft A, Lantern Spark, Lantern Race and one the transcript calls "Lantern pulls", which matches no page (asked back). The tester wants the Lantern ones inside Lantern as modes. Ant Draft changes are in `lab/ant-draft/NOTES.md`.

## 2026-12-01: Haul and Crumbwar (tester t1, notes #292, #297)

- **Haul, #292 answering #282 ("what was unclear in your first game with Coach?"):** "Why I won or lost". The end of a Haul game does not explain the result well enough. Haul's page is in `workers/crumbwar/public/haul/`, outside `experiments/` and `games/`, so a tester note does not change it. Recorded only. Left as a proposal: an end card that says the deciding moment in one line ("You lost the middle at 0:31 and never got it back"), and points by phase.
- **Crumbwar, #297 answering #287 ("does the field still feel empty?"):** "the game just feels bad with bad graphics and bad animations and no thrill". This follows "boring" (#135) and the fuller-field change. Recorded only, for the same reason (`workers/crumbwar/`). Whether to keep, rework or drop Crumbwar is the owner's decision; nothing was changed.

## 2026-12-05: Patch Zero is too much reading (tester t1, note #318, on the lab's ask #308)

The lab asked t1 to judge Fracture Grid and Patch Zero, two games hosted on Google Playground, not in this repository. On Patch Zero, t1 (a second owner of the games) says:

- The game is "currently horrible" as it stands. Each choice comes with long text, and players will not read it.
- The difference between reporting a bug and keeping it secret is not clear. The tester could not tell what either choice does.
- Each option should say in short words what it gains and what it costs.
- At minimum, the game needs a tutorial level that shows what everything does. A full rewrite of the wording would be better.

Patch Zero's source is not in this repository, so this run changed nothing in the game. Recorded only.

### Left as a proposal (2026-12-05, note #318)

For whoever builds Patch Zero:

1. Cut every choice to one line plus a gain/cost pair, for example "Report: +score now, the bug is fixed / Keep secret: use it later, risk being caught". Put the long text behind a "more" tap.
2. Make the first level a tutorial. It should have one bug, one report-or-keep choice, and show the result right after the choice.
3. If reporting and keeping still feel alike after (1) and (2), merge them into one choice or make their results visibly different on screen.

### Answer, 2026-12-05 (tester t1, note #321, on the lab's ask #320)

Asked which Patch Zero fix would help most (short choice cards with a gain and a cost; a first level that teaches by playing; both; or drop the report-or-hide choice), t1 answered "Both of those": short choice cards and a teaching first level. The report-or-hide choice stays. This makes items 1 and 2 of the proposal above the agreed next step for Patch Zero, with neither ahead of the other. Patch Zero's source is still not in this repository, so nothing was built in this run. Recorded only.

## 2026-12-05: Fracture Grid is good but its abilities need explaining (tester t1, note #323)

On Fracture Grid, the match-3 hosted on Google Playground that the lab asked about in #308, t1 (a second owner of the games) says:

- The concept is good and t1 likes the game.
- There are bugs. The note does not say which.
- The abilities cannot be understood or used unless someone explains them. The game must explain them itself.
- Every ability should be easy to understand and easy to use. A first-time player should feel they already know how to play.
- It should feel calm and familiar: a small game in the spirit of Block Blast that works with or without Wi-Fi, any time.

Fracture Grid's source is not in this repository, so this run changed nothing in the game. Recorded only. The lab asked t1 which bugs they hit.

### Left as a proposal (2026-12-05, note #323)

For whoever builds Fracture Grid:

1. Teach each ability by playing. When an ability first unlocks, pause, show one line ("Bomb: clears a 3×3. Drag it onto the board."), and make the player use it once on a board set up for it.
2. Use one gesture for every ability, the same as the basic move (drag or tap), with a visible ready state and a highlighted target area while it is held.
3. A long press on any ability shows its one-line card again, at any time.
4. Make it play offline: cache the page and its assets on first load, and keep the Daily Mission playable without a connection, sending the score when the connection returns.
5. Keep the look and sound calm: soft colours, short gentle sounds, no timer outside the ranked mode.
6. Fix the bugs t1 names in answer to the lab's question.

### Answer, 2026-12-05 (tester t1, note #328, on the lab's ask #326)

Asked which bug got in the way most, t1 wrote that they did not understand what the abilities did, nor what the glitches did. So the blocker is explanation, not a broken control. This puts items 1 to 3 of the proposal above first, and adds the glitches to them: each glitch, like each ability, gets a one-line card the first time it appears, and the player sees its effect once on a set-up board. Fracture Grid's source is not in this repository, so nothing was built in this run. Recorded only.

## 2026-12-05: Echo Pond needs a reward at the end of each level (tester t1, note #324)

On Echo Pond, a Games for Change Playground entry hosted on Google Playground (link in the lab's ask before #308), t1 (a second owner of the games) says:

- The idea is really good. t1 likes the past-self system and how simple the game is to understand. It "has a lot of potential", and t1 does not want it spoiled.
- Its one flaw: the only goal is passing the level.
- t1 wants a reward at the end of each level: a box to open, with six results listed from worst to best (nothing, OK, decent, good, great, amazing), each rarer than the one below by a constant factor ("exponentially lowered by each rarity").

Echo Pond's source is not in this repository, so this run changed nothing in the game. Recorded only.

### Left as a proposal (2026-12-05, note #324)

For whoever builds Echo Pond:

1. One box after every cleared level, earned only by play. Never sold. Show its odds on the box (principles §8 and the variable-rewards row: random finds from play, no paid boxes, no hidden odds).
2. Six tiers with each tier half as likely as the one below, weights 32:16:8:4:2:1 out of 63: nothing 50.8%, OK 25.4%, decent 12.7%, good 6.3%, great 3.2%, amazing 1.6%. Halving is a starting value; tune it from play.
3. With a flat 1.6%, a player can open 100 boxes without an amazing one about one time in five. Use the kit's fair luck (`fairChance` in `experiments/kit/econ.js`) for the top tier so a long dry run cannot happen.
4. Rewards should be things the past-self idea can use: pond skins, ripple colours, a hat for the echo, and at the top a cosmetic trail for the past self. Keep them cosmetic so the puzzles stay the same for everyone.
5. A small shelf on the level map shows what has been found, so the boxes add up to a goal beyond passing the level.

### Answer, 2026-12-05 (tester t1, note #335, on the lab's ask #330)

Asked what the best finds in the box should be, t1 picked looks: pond skins, ripple colours and hats for your past self. This confirms item 4 of the proposal above. Rewards stay cosmetic. Small helps for hard levels, leaderboard points and the lab's own shelf idea were not picked. Item 5 (the shelf) stays a proposal to try, not a request. Echo Pond's source is not in this repository, so nothing was built in this run. Recorded only.

## 2026-12-05: Firefly Ring needs new pieces every few levels (tester t1, note #327)

On Firefly Ring, a Games for Change Playground entry hosted on Google Playground (link in the lab's ask before #308), t1 (a second owner of the games) says:

- The game is very good, but it needs more to it, and the game should explain how it grows more complex from level to level.
- About every five levels, add a new piece. t1's example: red orbs that explode when combined with yellow ones and give double points when combined with blue ones.
- Each time a new piece arrives, cover the screen with a card that says what it does.

Firefly Ring's source is not in this repository, so this run changed nothing in the game. Recorded only.

### Left as a proposal (2026-12-05, note #327)

For whoever builds Firefly Ring:

1. A new piece every five levels, each with one rule that interacts with what is already there. Start with t1's red orb: red with yellow explodes (clears nearby orbs; superseded by note #346 below: the ring breaks and scores nothing), red with blue doubles the points of that match.
2. When a piece first appears, a full-screen card with its picture, one line on what it does and a short looping demo, then a first level built so the new rule is needed once.
3. A level-map marker on the level where each new piece arrives, so the player can see more is coming.
4. A guide in the pause menu that lists every piece met so far with its one line.

### Answer, 2026-12-05 (tester t1, note #334, on the lab's ask #332)

Asked what the card for a new piece should show, t1 picked the fullest choice: a short moving demo of the piece, then a level where you must use it. This replaces "a first level built so the new rule is needed once" in item 2 with a firmer rule. The piece's first level cannot be cleared without using the piece. A builder checks that with a bot that ignores the piece and must fail that level. The demo plays on the card before the level, and the card waits for a tap.

Firefly Ring's Playground entry is not in this repository, so nothing was built in this run. The repository has a separate game with the same name at `experiments/small/ring/` (`/small/ring/`). It already adds one new idea per level across three nights and names it on a short banner that does not stop play. Whether the Playground entry came from it is not recorded here. That game was not changed, because t1 plays the Playground build. If the entry's builder wants to reuse that game's rules, its sim and bots are in `experiments/small/ring/`.

### Answer, 2026-12-05 (tester t1, note #341, on the lab's ask #340)

Asked which new piece should come first, t1 picked their own red orb: red with yellow explodes, red with blue doubles the points. The lab's three ideas (a sleepy firefly that only counts when it glows, a big firefly that counts as two, a thorn bush that cuts the line) were not picked; they stay available for later pieces. So the first new piece is the red orb, with the card and must-use level from #334.

A first rule for the builder to start from (assumed by the lab, not said by t1; the lab asked t1 whether the explosion should help or hurt):

1. A ring with a red orb and blue fireflies only scores double its usual points.
2. A ring with a red orb and any yellow firefly explodes. The explosion catches every firefly within a set radius of the ring, so it helps. (Superseded by note #346 below: it hurts.)
3. The red orb's first level has jars that only a doubled or exploding ring can fill in time. A bot that ignores the red orb must fail that level. (Revised by note #346 below.)

Firefly Ring's Playground entry is still not in this repository, so nothing was built in this run. The challenge deadline is Sunday 2026-12-06, 11:59 PM Pacific. The repository's own `experiments/small/ring/` was not changed: its fireflies are orange, mint and pink, so it has no yellow or blue for this rule, and t1 plays the Playground build.

### Answer, 2026-12-10 (tester t1, note #346, on the lab's ask #343)

Asked what should happen when the red orb explodes with a yellow firefly, t1 picked "it hurts": the ring breaks and scores nothing. Not picked: "it helps" (catches every firefly near the ring, the lab's assumed rule 2 above), "a gamble" (a big catch that scares fireflies away for a while), and the lab's own idea (it clears a hole that new fireflies fly into).

This reverses the lab's assumed rule 2. The red orb is now a piece with two sides: with blue it doubles a ring, with yellow it ruins one. The rules for a builder, revised:

1. A ring with a red orb and blue fireflies only scores double its usual points (unchanged, t1's own words in #327).
2. A ring with a red orb and any yellow firefly breaks and scores 0 (t1, #346).
3. Lab's inference, not said by t1: the must-use level from #334 can now be filled in time only by doubled red-and-blue rings, and the yellow fireflies make that harder. A bot that ignores the red orb must fail that level, and a constructed check must show a red-and-yellow ring scoring 0.

Open, not said by t1, so do not invent it: whether a broken ring costs anything beyond the zero score (a lost wick, startled fireflies, the orb itself lost), and how a break looks and feels different from an ordinary mixed ring, which also scores nothing.

(2026-12-18, note #349: t1 said yes, orange breaks and mint doubles. The orb is now in `experiments/small/ring/`; see its NOTES, "the red orb".)

Nothing was built in this run. The Playground build t1 plays is not in this repository, and the repository's own Firefly Ring (`experiments/small/ring/`) has no red orb and no yellow or blue fireflies. The lab asked t1 whether the red orb should go into that game instead. If t1 says yes, the next run starts it there: map yellow and blue onto two of its colours as t1 picks, add the orb as a level option in `sim.js` that is off for every existing level and the daily (so the parity digests and the stable-picks pins hold), give it the demo card and must-use level from #334, and add the must-fail bot and the red-and-yellow check to `bots.mjs`.

## 2026-12-05: Hold That Smile needs a revamp or should be dropped (tester t1, note #333)

On Hold That Smile, a Games for Change Playground entry hosted on Google Playground (link in the lab's ask #307), t1 (a second owner of the games) says the points below. The challenge deadline is Sunday 2026-12-06, 11:59 PM Pacific, so a revamp-or-withdraw call must be made before then.

- t1 hated every minute of it and found it boring; they do not think anyone would enjoy it.
- The main fault: you cannot win on a first attempt. The only way to succeed is to lose first and try again.
- Either give up on the game, or revamp it so that a player can win without losing once.

Hold That Smile's source is not in this repository, so this run changed nothing in the game. Dropping or withdrawing an entry is the owner's decision; recorded, not acted on. The lab asked t1 what made them lose on the first try (ask #336).

### Left as a proposal (2026-12-05, note #333)

For whoever builds Hold That Smile, if it is kept:

1. A first attempt must be winnable. The first level teaches by playing, with no way to fail until the player has done the core action once and seen it succeed.
2. Nothing the player needs should be learned only by failing: show every rule or hazard once, safely, before it can end a run.
3. Raise difficulty slowly after a first win, and give a visible reason to keep playing (a score to beat, something new every few levels), since t1 also found it boring.
4. Measure it: a cold player's first attempt should end in a win most of the time; if not, it is still too hard.

### Answer, 2026-12-05 (tester t1, note #337, on the lab's ask #336)

Asked what made them lose on the first try, t1 wrote: "I did not know what to do until I lost." So the first loss came from missing instructions, not from speed or strictness. Items 1 and 2 of the proposal above come first. The game shows what to do before anything can be lost, and the first level cannot be lost until the player has done the core action once. t1 did not pick "add a practice round you cannot lose". A first level that teaches by playing would do the same job. Hold That Smile's source is not in this repository, so nothing was built in this run. Keeping, revamping or withdrawing the entry before the 2026-12-06 deadline is the owner's decision. Recorded only.
