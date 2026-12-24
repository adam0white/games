# Root page previews: how they were made and chosen

Each main game and story game has a still set (`<slug>.webp` 640x800, `-m` 320x400, `-s` 200x250, and `-l` 960x1200 for Lantern only)
and a loop (`<slug>-loop.webp`, animated WebP, 4:5). `../capture.mjs` makes the live-game captures.
`sizes.json` records the bytes, `ms` (the sum of the loop's frame durations, which the page also reads from the
file) and frames a second. A loop and its stills use the same source frames, so a card does not jump when its loop
fades in.

## 2026-12-24: three drawn previews

Two Advisors, Know Each Other and Thankful Garden are drawn by `../drawn.mjs`, not captured: a playtest found their screens
too full of small words to read as games beside the others. Each shows one big shape (two lights over a village, two
friends with a tick and a cross, one flower under the moon). The live captures are still in `../recipes-promoted.mjs`.

## 2026-12-16: Picnic capture recipes, round two

Use `OUT` with `SHEET=1` to review the new candidates before replacing the card files. The former default recipe for
each game below is `<slug>:previous`. Cinderhill and Ant Promotion's November winners also run as `<slug>:round2`.
The new loops try 480, 400 and 360 px widths at the 400 kB cap. Built story games open their live game pages.

| Game | Moment | What `verify` requires |
|---|---|---|
| Cinderhill | Garden hill at one side, ants bite the Hunt beetle at the other. The Hunt map puts the beetle closer for capture, the game camera uses 20 px/cell, and the raid badge is omitted. | In-frame hill and beetle, ants projected at 24 px or more on a 400 px card, moving trails and early beetle damage. |
| Ant Promotion | Dragon turns, cooks the Yeti and moves in to eat. Camera is 1.8× closer than the first Dragon clip. The fire is the game's own; the dragon's number and the edge arrows are hidden. | Turn, movement, a visible Yeti meal and its consumption. |
| Fox | The second bird flight crosses the stage and lands in the ring. The first flight runs before capture. | Travel across the stage, a scored seat, and a hold after landing. |
| Haul | Two practice colonies converge on the cracker and start pulling. | Both approaches before contact, both grips and cracker displacement. |
| Watch | Ring the bell during the watch. The rings spread from the gate. | The bell responds and the scene draws rings beyond one third of its width in radius. |
| Murmur | Suggest getting up. The bedroom scene shows the answer. | The suggestion is accepted and a figure animates. |
| Glance | Ask for two turns and see water released below the gate. | The desk reports two turns and the scene draws both water strokes. |
| Rope | Choose “lead on” and start walking up from the hut. | The status changes from standing to walking on the route. |

The three choice clips use text from the games at 38 px in the 480 px crop.
`node experiments/all/capture.mjs --check` exercises Hunt, Dragon, Coach and Fox against the game rules and checks
the story verifiers with successful and rejected evidence.

**Result.** All eight were recorded from the live games. Three were plainly weaker than the card in use and were left
out: Watch (the village small and pale), Murmur (an empty first frame) and Glance (a text panel over the dam). The other
five were judged blind against the cards in use (four frames of each, sides shuffled, no names):

| Game | Winner | Confidence | Now on the card |
|---|---|---|---|
| Cinderhill | new | high | new |
| Ant Promotion | new | high | new |
| Fox | new | medium | new |
| Haul | new | medium | new |
| Rope | in use | high | unchanged |

For Watch, Murmur, Glance and Rope the card in use comes from `<slug>:previous`: run that one to make it again.

## 2026-12-16: first Cinderhill and Ant Promotion capture recipes

- **Cinderhill.** The final `piles()` hook returns coordinate pairs. The old recipe expected objects with a food kind.
  The new recipe opens The Hunt in Garden, sends two forage orders and a raid through the game's order queue, and
  frames the hill and beetle together. Garden's red ladybirds are meat piles. The live opponent is The Hunt's great
  beetle. The overlay is cropped to its body. The loop must show damage to the beetle and ants moving on two trails.
- **Ant Promotion.** The November default starts as an Ant and waits for an early promotion. The new recipe opens
  seed 837 in Dragon practice and uses Fire breath on the staged Yeti, with two other large animals in frame.
  It asks for the 3D look and switches to Flat if the game reports WebGL failure. A power count alone cannot pass.
  The target must disappear and leave a meal where it stood.
- The default capture host is `https://pocketpicnic.party`. Haul and Crumbwar follow their redirects with the query
  intact. The Crumbwar client route matches on either host.
- `node experiments/all/capture.mjs --check` runs the real game simulations and rejects stationary or fight-free
  Cinderhill footage and a Dragon that skipped its skill or lacked nearby animals. It also checks the redirect
  and Crumbwar's name removal from local code. Browser footage and the 400 px crop are pending a capture run.

## 2026-12-15: the six story games

The Story filter showed a card with one letter for each game. Each now has a still set and a loop. **None of the six is a
capture of play.** The recipes are in `../recipes-story.mjs` and the drawings in `../story-art.js`, which the site does
not load.

| Game | Source | Loop shows | Not used (`<slug>:alt`) |
|---|---|---|---|
| The Two Voices | The game's own drawn scene (its scene lab page, ink look) | On the bus at dusk with her phone; the other voice is the pencil scribble, then she looks away from it | At the kitchen counter at night, lamp look: too dark at 84 px |
| The Stairwell | Drawn, after the game's map of the building | The caretaker in red carries bread up two floors, and a door opens at each | Close up, knocking at one door: loses the building |
| The Night Watch | The game's own village scene (its scene lab page, ink look) | The lantern shows a wolf, it comes nearer, and a stone turns it back | The same moment in the ember look: darker in the list |
| The Pass | Drawn | One cook at the fire, one with folded arms who shakes his head, a late order on the rail | Hands setting a plate under the lamps: no people who can refuse |
| Glance | Drawn, after the game's section of the dam | A keeper with a lamp on the dam, the water near the top, one soft lightning flash | The dial and telephone at the desk: no danger in it |
| The Rope | Drawn, after the game's slope and figures | Five climbers roped behind the leader in red; the last one stops and the leader turns | One climber hanging from the rope: promises more drama than the game has |

- The Stairwell, The Pass, Glance and The Rope were opened and played for a minute first. Their screens are mostly words,
  and the scene is a thin line drawing about 90 to 250 px high, so nothing in them reads at 200x250.
- The two scene pages run a scripted sample, not a played game. The Night Watch recipe leaves out the name ribbons and
  wall names, which are too small to read on a card.
- One person chose between the two candidates by eye, in the real page (390x844 and 1280x720, Trailer and List). There was no
  blind judging. `STORY_FOCUS` in `hub.js` keeps each idea above the name on a phone.
- To make them again: `node capture.mjs stairwell pass glance rope` needs nothing else. `murmur` and `watch` need each
  game's dev server (`MURMUR=` and `WATCH=`, see the top of the recipe file).

## 2026-12-04, second pass: Body Defense and Intern to CEO

The owner on the first previews below: "The animations for these games aren't good." Both were replaced the same day
(`../recipes2.mjs`, loaded by `capture.mjs`; `node capture.mjs defence intern`).

- **Body Defense** is real play on the live page. The recipe builds a Gut run with the game's own sim (every spot
  opened and grown once, played on to the calm after wave 3), stores it the way the page stores it, resumes it with
  hints, names, story and training off, and films wave 4 once ten invaders are in the vessels. `verify` wants the wave
  still running and the tissue alive.
- **Intern to CEO** is not play. The game is mostly words and buttons, which do not read at card size, so the loop
  shows the game's own five chapter pictures (`intern/art.js`, lamp theme) in chapter order, 1.3 s each, over a
  five-step stair with a figure that climbs one step per chapter. `verify` wants all five pictures drawn.
- One candidate each, picked by the lead by eye from a contact sheet; no blind judging this time. `focus` in `hub.js`
  moved to 42 (Body Defense) and 34 (Intern to CEO) so the phone's wide cut keeps the fight and the chapter picture.

## 2026-12-04, first pass (replaced above)

The first root previews for these two games use their illustrated small-page loops from `experiments/small/arrivals.js` at `bef12156`. The artwork was rendered offline in a 96 × 120 crop. The loops were sampled at 10 fps and the stills use their first frames. Body Defense starts with open eater cells and bacteria approaching. Intern to CEO starts with the contact set and the lamp lit.

## Round of 2026-11-29

Goal: replace the weak loops. Known problems before this round: Cinderhill was near-static with no rival, Crumbwar
showed one ringed ant, Ant Promotion made one pickup then idled, and Exile swung a sword at nothing. Haul, Sky Kitchen
and Lantern were fine and were given challengers.

Process:

1. A second model family wrote the capture recipes, one session per game (one session for Haul, Sky Kitchen and
   Lantern together). Its sandbox cannot start a browser, so it queued captures. A runner outside the sandbox ran
   `capture.mjs` against the live site, with at most two captures at once, and wrote each candidate's files and a
   contact sheet. Each recipe has a `verify` that fails when the moment did not happen, so a bad run retries and is
   not shipped.
2. Each game got 2 or 3 new candidates. The loop already shipping was entered as one more anonymous candidate.
3. Blind judging. Each candidate became one contact sheet: six frames evenly through the loop, then the last and
   first frames side by side (the seam). The sheets were labelled with shuffled letters. Each judge saw only the
   images, with these criteria in order: a stranger sees what you do within 2 s; the motion reads at small size; no UI
   clutter or debug text; the seam does not jar. Judge 1 was a fresh session with no part in making the candidates.
   Judge 2 was from a second model family, with the images attached. A third judge (a different model from judge 2)
   broke the ties.

| Game | Candidates | Judge 1 | Judge 2 | Tie-break | Shipped | Loop shows |
|---|---|---|---|---|---|---|
| Lantern | A, B, current | B | B | | **B** | The boat follows a line of embers upriver in the 3D chase view and catches three. |
| Ant Promotion | A, B, C, current | C | C | | **C** | A crocodile catches a gorilla and a dog with two death rolls. |
| Sky Kitchen | A, B, current | A | B | B | **B** | The tray slides under falling food and fills for two guests. |
| Cinderhill | A, B, C, current | A | B | B | **B** | Red and blue soldiers fight over meat at a ford. |
| Haul | A, B, current | current | current | | **current** (unchanged) | The tug: green reinforcements arrive and the count rises from 8 to 12. |
| Crumbwar | A, B, C, current | current | B | current | **C** (see below) | The ringed ant picks up a crumb at the pile among ants of three colonies. |
| Exile | A, B, C, current | B | B | | **B** | A mounted lance captain charges into camp; the hero blocks and the lance breaks. |

The runners-up, in order: Lantern: current, A. Ant Promotion: A (the eat, promotion card and evolve), B, current. Sky
Kitchen: A, current. Cinderhill: C, A, current. Haul: B, A. Exile: C, current, A. Crumbwar: B, A.

**Crumbwar override.** The vote was current loop 2, B 1. The brief had already rejected the current loop: one ant,
not three colonies at a pile. So it was struck. Of the rest, two judges ranked C next and one ranked B, so C was
shipped. Both votes for the current loop praised its camera, which follows the ant, and its larger ant. A later
candidate could combine C's moment with that camera.

**Ant Promotion.** The request was eat, grow, then the evolve pick. That is candidate A (`ant-promotion:evolve` in
`capture.mjs`). Both judges ranked it second because the promotion card fills the frame for about 1.5 s and the seam
jumps from beetle back to ant. C shipped on the vote. Switching to A is a taste call: run
`node capture.mjs ant-promotion:evolve` with `OUT` set, then copy the files in.

**Sky Kitchen.** Its loop was encoded at q 46, the lowest step. The encoded frames were checked at card size and are
not muddy.

**Lantern.** The shipped loop uses the game's 3D view, which a player chooses with the view button, not the default
top-down view. The `-l` still is from the same run.

## Second round of 2026-11-29

The owner watched the first round's loops and asked for six changes: no crocodile in Ant Promotion; Sky Kitchen should
show cutting too; Haul "changes mind too quickly" (the count on the cracker went 8-9-8-9 and 10-11-10-11); Cinderhill
looked low quality zoomed in, so top down with the nest; Exile was good until the horse walks toward the tower; and
Crumbwar from Feast.

Process: two candidates per game, each with a `verify` that fails when the moment did not happen. Every capture ran
against the live site with one shared lock (one capture at a time). One blind judge from a second model family saw
labelled contact sheets (six frames, then the seam) with the letters shuffled, the criteria of the first round, and
the owner's complaints as requirements. Its picks were shipped. The final loops' frames were then checked by eye for
each complaint.

| Game | Shipped (judge's pick) | Runner-up (`<slug>:alt`) | Loop shows |
|---|---|---|---|
| Ant Promotion | short card | dimmed, smaller card | An ant eats twice, the promotion card shows for about 0.5 s at 0.92 scale, the Beetle is picked and plays on. The seam goes from Beetle back to ant. |
| Sky Kitchen | day two, one guest | Rush, catch and chop | The last piece lands on the tray, the knife cuts the sticks, the dish reaches the guest at the register, heart and stars. 7 frames a second. |
| Cinderhill | surface, top down | with the nest sheet | The game's own Top down view and camera (no CSS zoom): two lines of ants between the nest entrance, a seed pile and a meat pile. |
| Haul | steady ten | steady, one more every 2.5 s | Ten green ants hold the rope the whole loop (the badge stays 10); the red side comes up from 0 to 6. |
| Crumbwar | Feast, zoom 1.3 | Feast, rank rise | In Feast, the green ant runs down a smaller ringed ant among a crowd near a cake, gets the promotion rings and grows. 3.4 s. |
| Exile | ends at the camp | ends on the fight | The lance captain charges, the hero blocks, the lance breaks; the hero turns and walks to the fire among the carriers. The captain rides off to the right, not toward the tower. 3.4 s. |

The judge's reasons, in short: Ant Promotion, the feeding gain, the brief card and the evolve beam read; Sky Kitchen,
it shows all three of catch, chop and serve; Cinderhill, nest, both foods and the traffic stay in the frame; Haul, the
green count holds at 10; Crumbwar, the green ant visibly grows; Exile, the fight reads and it ends by the fire.
The candidates' own maker ranked the other Sky Kitchen and Exile candidates first (busier catch; the fight ending).

Known flaws of the shipped loops: Exile shows a "Wagon" label in its last frames and the captain at the right edge;
Sky Kitchen's catch is nearly still for about a second and the guest's back fills a third of the serve frame; Haul shows
cut-off "Sugar" labels at the bottom corners; Crumbwar and Ant Promotion jump from the grown animal back to the small
one at the seam.

**Haul's flicker was the capture, not the game.** The first round's recipe moved the slider by pressing on the left
end of the track and dragging to the share. The press sets the slider near 0, the page sends that value at once
(it sends at most four times a second, so the real share follows 250 ms later), and the game recalls one gripping ant
every tenth of a second until the share arrives, then sends them back. Measured from the badge (`body.dataset.grips`)
each step: the old recipe (`haul:round1`) gave `... 10 10 9 9 10 ...` at its drag; steady arrow-key input on the
slider gave no drop in two runs. In the game, the count on the rope only falls when the slider is lowered (`reassign`
in `play/sim.js`), so steady input cannot flip it. A player who taps the track away from the thumb sends the same
passing value; that is the slider's normal behaviour and was left as is.

## Web delivery

- Animated WebP, not AVIF: the page reads the loop length from the WebP `ANMF` frame durations (`loopMs` in
  `hub.js`), and that parser does not read AVIF.
- Loops are 480x600 (Haul is 328x410). A card shows a loop at about 300 CSS px (desktop wall) or up to 512 CSS px
  wide (Trailer). Doubling the width for 2x screens would roughly double the bytes and break the 400 KB budget.
- Budget: each loop is at most 400 KB (`LOOP_MAX`). Lantern, the lead card, may use up to 500 KB (`max` on its
  entry); the shipped loop is 399 KB. The encoder lowers quality in steps until the file fits.
- Frame durations come from the real screencast times, capped at 300 ms. The longest frame among the shipped loops is
  133 ms.
- Caching: Workers static assets send `Cache-Control: public, max-age=0, must-revalidate` with an ETag by default.
  Cloudflare's docs advise `immutable` with a long max-age only for fingerprinted (content-hashed) filenames. The
  names here are fixed (`hub.js` builds them from the slug), so `../_headers` keeps `max-age=3600`.
- Hashed names would need changes in `hub.js` at lines 132, 138, 139, 142 and 339, and in the preload in
  `index.html`. Those files belong to the page, so this round did not rename anything. During a gradual deploy,
  hashed names can also 404 under version skew unless version affinity is set.

## Running a capture

```
PLAYWRIGHT=~/code/human-framework/node_modules node experiments/all/capture.mjs            # every game, into previews/
OUT=/tmp/x SHEET=1 ... node experiments/all/capture.mjs crumbwar ant-promotion:evolve     # elsewhere, with contact sheets
VARIANTS=recipes.mjs LOCK=/tmp/lock ... node experiments/all/capture.mjs crumbwar:B        # extra recipes; one run at a time
```

A key with a colon (`slug:name`) is a candidate. It writes its own folder `OUT/<slug>-<name>/` and never touches
`sizes.json`. After a run, look at every file before you commit it.

The script stages the whole batch under `OUT`. If any take fails, it discards the batch. A regular capture
requires a valid `sizes.json` or no manifest yet. It preserves other rows and replaces the manifest last.
Each rename is atomic. The script rolls back earlier replacements on a publication error. A process kill
can interrupt the sequence, so let the script finish before reading or deploying the files.

The default lock is `OUT/.capture-lock`. Use the same `LOCK` directory for jobs that share a machine.
Its parent must exist. After two minutes of contention the script exits. Check for an active capture before
removing a leftover lock.

All built-in Haul recipes open `/haul/play/?mode=practice` directly with the agent and language parameters.
The fresh lobby hides the solo link. Run `node --test scripts/capture.test.mjs` for the fresh-profile fixture,
failed encodes, publication rollback, manifest handling and lock checks. These tests need no browser.

Each folded recipe was checked by running it at least once on 2026-11-29. Lantern and Haul ran again from the
committed `capture.mjs`, and both passed verify.

The second round's recipes are in `../recipes.mjs`; `capture.mjs` puts each under the game's own key. The first
round's are runnable as `<slug>:round1`.

## 2026-12-23: Two Advisors, Know Each Other and Thankful Garden

Recipes in `../recipes-promoted.mjs`, recorded from the live site with real taps. Two Advisors makes two choices. Know Each Other plays one question with both players and ends on a right guess. Thankful Garden opens a seeded 24-day garden and gives three thanks, at 8 frames a second to stay under the 400 kB cap. The views are phone-sized with a clip, because a small view hid the advice and made the flowers tiny.
