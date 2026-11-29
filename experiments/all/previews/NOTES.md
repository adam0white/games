# Root page previews: how they were made and chosen

Each main game has a still set (`<slug>.webp` 640x800, `-m` 320x400, `-s` 200x250, and `-l` 960x1200 for Lantern only)
and a loop (`<slug>-loop.webp`, animated WebP, 4:5). `../capture.mjs` makes all of them from a real run of the live
game. `sizes.json` records the bytes, `ms` (the sum of the loop's frame durations, which the page also reads from the
file) and frames a second. A loop and its stills always come from the same run, so a card does not jump when its loop
fades in.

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

Each folded recipe was checked by running it at least once on 2026-11-29. Lantern and Haul ran again from the
committed `capture.mjs`, and both passed verify.

Unresolved: Haul's recipe now starts practice from `#solo` because the old start timed out. Its shipped loop is from
an earlier run, before that change.
