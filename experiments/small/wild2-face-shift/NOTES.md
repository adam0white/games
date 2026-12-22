# Face Shift

Small game at `/small/wild2-face-shift/` (built 2026-11-24). Stretch a rubber face to copy a portrait; hold the match and the camera takes it. **No person has played any build of this page as far as these notes know; every number below is from bots or scripted browsers.**

## What is in the game

| Mode | Rules | Where |
| --- | --- | --- |
| Booth (Play, and the cold open) | 17 rungs, one new thing each: stretch, open, both, brows, mouth, lids, nose, ears, memory, moving, mirror, spoon, twins, sneeze, mood swings, quick, make them laugh.  A sitter whose patience runs out leaves; the run goes on. | `booth.js` |
| Daily face | Five sitters, the same for everyone on a UTC day, with memory, moving, spoon and mirror mixed in. | `dailyRungs` |
| Encore | Endless after the ladder: every part open, a twist each rung, stricter and less patient to rung 21, three hearts. | `encoreRungs` |
| Classic | The first four rounds (3, 4, 5, 6 portraits; two numbers; tolerance 0.38 to 0.10). Unchanged since 2026-11-24. | `sim.js` |
| Mirror booth (2026-12-22, wildcard) | No sitter, no clock. The card names the sitter your face is nearest to and your face wears its look; Snap four times for a strip. No score, best, album or save; its own lab run (mode `free`, outcome `quit`). | `freeShot`, `lookalike` |

A face is seven numbers in [-1, 1] (head width, open, brows, mouth corners, lids, nose, ears). The part under the finger is the part that moves; travel is relative, 85 px = 1. A photo needs every number inside the rung's tolerance for the rung's hold. Points: 40 + 40 x likeness while holding + 20 x speed, times a streak factor up to x2. All rules are pure, seeded, 60 Hz; the page's springs, looks, sounds and words never decide a match.

Controls: drag; arrows stretch the part in the ring, C cycles parts (H B E M N R pick one), 1 and 2 pick a twin, P or Escape pauses; in the mirror booth Enter or Space snaps. `?keys=1` shows the key line. `?v=b` opens on the menu instead of the first sitter. `?seed=`, `?rung=`, `?day=` (not after today), `?labPace` (agent runs).

## Storage (keys and formats never change)

- `wild2-face-shift:save` `{v:1,best,runs,stars:[4],sound}`: classic, and the Sound switch.
- `wild2-face-shift:booth` `{v:1,best,runs,bestStreak,photos}` plus `encore` once there is one.
- `wild2-face-shift:daily` `{v:1,day,best}`. `wild2-face-shift:hint` (kit hint).
- **New 2026-12-22:** `wild2-face-shift:album` `{v:1,s:{sitter:[photos,best likeness 0..100]}}`. Written only when a booth, daily or encore run ends without Patience help; merged with the disk on every write. The kit phone seed (`kit/check/lab-pages.mjs`) does not seed it yet (kit is outside this round's limits).
- Setting (session only, `kit/settings.js`): `patience` = `timed` (default), `keys`, `first`.
- Setting (kept by the kit under `wild2-face-shift:set:pips`, new 2026-12-22): `pips` = `on` (default) or `off`, the part lights under the meter. Button on the pause card; in every booth run's start record; a change sends a `setting` event. Off sets bests as usual (it is the harder way). `check.mjs --polish` turns it off and requires that no pip is drawn.

## Daily stability

The daily draws from `DAILY_NAMES` (23) and `DAILY_MODS` (5) as counted by `NAME_STEPS` and `MOD_STEPS`; new entries go at the end with a dated step (`kit/daily.js`, AGENTS.md "Consistency for players"). `scripts/stable-picks.test.mjs` pins it. Nothing in the 2026-12-22 round touches a generator, a list or a rung's numbers.

## Recording

`kit/lab.js` under `wild2-face-shift`. A run starts at Play (cold open: at the first drag, `cold:true`), with `mode` (`booth`, `daily`, `encore`, `classic`), seed or day, the `patience` setting and Music. Events: `first-photo`, `rung-cleared`, `sneeze`, `round-cleared` (classic), `setting`, and new: `strip-saved {how, mode}`, `free-snap {name, score}` (the mirror booth opens no run, so it posts no win to the small games' home; whether the live lab accepts these two event names is not verified). Ends `won`, `lost` or `quit` with a summary. The notice is on the menu and the cold-open strip; the switch is on the pause card.

## Bots (`node bots.mjs`, about 40 s)

Classic: careful 200/200 on each round; clumsy 199, 167, 34, 0 of 200. Booth, clumsy photo rate by rung (200 seeds): 100, 100, 100, 100, 99.8, 99.8, 98, 98.3, memory 86.5, moving 92.5, mirror 89, spoon 75.3, twins 91.8, sneeze 79, swing 90.8, quick 81, laugh 100; careful 100 everywhere. Clumsy reaches rung 12 at a median 122 s; daily clumsy 94.7%; encore clumsy median 23 photos in 169 s. The clumsy bot knows the target numbers plus noise: its spoon and memory rates are an upper bound for people. Mutations that must fail: `--mutate` (classic ignores error), `--mutate-part` (every grab is a head grab). 2026-12-22: output identical to the run saved before the round, plus one new line for the mirror booth.

## Browser checks (`PLAYWRIGHT=<node_modules> node check.mjs [--chromium|--webkit|--cold|--booth|--desktop|--polish]`)

Real pointer drags through `drive.mjs`, no state setters. Blocks: cold open (three sizes), classic four rounds, recording, booth ladder with encore, parts, daily, Turkish, home links, desktop keys, and `--polish` (below). `review.mjs` holds the 2026-11-24 interaction review (two fingers, capture loss, restart effects) with its own served-copy mutations. The kit phone entry is `small/wild2-face-shift` in `kit/check/lab-pages.mjs`. Nightly CI runs `check.mjs --chromium`.

## History, compressed

- 2026-11-24: classic built; interaction review fixed second-finger takeover, `?seed=0`, hold kept through pause, capture loss, effects surviving restart, two WebKit first-paint defects. Booth added the same day (parts, 15 rungs, daily, strip, likeness meter, cue ring and arrow on the worst part).
- 2026-11-25: way back to the small games home (`kit/home.js`). 2026-11-26: cold open (the run starts at the first drag; first photo 0.5 to 0.8 s after it); sitters' looks, four sitters, sneeze and swing rungs, encore, haptics, the `face()` options bug.
- 2026-12-03: stable daily. 2026-12-07 review fixes (F1 to F16 in code comments). 2026-12-14: the Patience bar is named for the first two runs. 2026-12-15 and 2026-12-22 (PR 1060): keyboard rounds (part label by the ring, short presses, Patience settings).

## 2026-12-22: full-treatment polish round (lab-mydg)

Owner, 2026-12-22: "the small games are mostly fun, but we didn't treat them all the same way... push and polish all of them". Built by one Claude Fable 5.2 session. Limits kept: no rung number, generator, daily list or storage format changed; nothing outside this folder edited.

**Played before any change** (headless Chromium, real pointer drags; 390x844, 360x740, 360x640, 844x390, 500x800 with `?keys=1`; EN and TR): the whole ladder, the daily, an encore to its end, menu, pause card, a half-right face left to time out.

| What the player decides | What the game does to make it matter |
| --- | --- |
| Which part to grab and how far to pull | A likeness meter, a ring and arrow on the worst part, a photo when every part is inside the tolerance |
| Speed or care | Patience bar; points from likeness and speed; streak factor |
| Whether to go on | Best scores; before this round nothing was collected |

**Five weakest things, before (all seen in the browser unless marked):**
1. The meter hid which parts were right: it reads the worst part, so two of four parts set exactly showed "Likeness 0%".
2. Layout: at 390x844 the lower 230 px were empty while your own hat covered the sitter's name and the Patience bar; at 844x390 everything was one 0.54-scale column and the cold-open words covered the face's lower half and the meter (lab-n71o F10); the mirror rung's title was cut off at 390 px; with `?keys=1` the key line covered "BOOTH n / 17" (lab-kg0r); the daily's fifth dot sat under the pause button at 360 px.
3. The photo moment said little: a flash and a 9 px number; no word for a good or a rough likeness.
4. Nothing to keep: no record of sitters photographed, the strip could not be saved, a daily with four photos left half the album blank, encore and daily photos were all one colour.
5. Mid-game sameness: each twist is a 1.6 s title, the swing countdown was a 7 px arc. Assisted Patience settings still set the booth best (inferred from code).

**Slices.** The pass lines were written together with the check steps, after the code, not before each slice. Measured by `check.mjs --polish` in Chromium, which passed once in full; see "Not run" below for what changed after that pass.

| Slice | Pass line | Result |
| --- | --- | --- |
| Layout, upright | 390x844: bottom of the Patience bar at or above 150 units over the face centre (the tallest hat); meter and pips end above the strip | pass; `--mutate-headroom` fails this step (bar bottom 331, hat top 322) |
| Layout, sideways | 844x390: face with hat and meter inside the screen; face, portrait, strip, cold-open words and pause button do not intersect | pass |
| Key line | 500x800 `?keys=1`: key line bottom at least 8 px above the booth count | pass; `--mutate-keyline` written, not yet run |
| Part pips | Cat sitter, head set only: head pips on, at least one other pip off | pass |
| Album and strip | A finished booth writes `:album`, the end card names the new sitters, the booth save keeps its five fields; Save gives `face-shift-strip.png`; the album card counts and draws | pass |
| Assisted bests | A booth run with Patience help: `best` stays 0, no album write, the card says so | pass; `--mutate-assist` written, not yet run |
| Mirror booth (wildcard) | Four snaps end with a strip; booth save and album unchanged; `bots.mjs` examples | pass |
| Turkish 360x740 | No menu button clips; an old save loads | pass |

Also changed, looked at in screenshots only: the portrait is up to 1.3 times larger on tall screens; names and the Patience bar sit on dark pills; rung titles shrink to fit; a word and the points pop on each photo ("Spitting image!" at 0.75 likeness, "Good likeness" at 0.45, else "Close enough") and the portrait hops; a pip chirps when its part comes right; the swing countdown is a 22 px ring that pulses in its last second; encore and daily photos keep their sitter's colour; a short album row is centred with no blank row.

**Decisions.** The pips are new information: per-part right or wrong from the first second, also in the daily, the encore and on the spoon rung, where the ring on the worst part used to be the only hint. No number changed and the bots cannot see it; the owner may veto. Pips are hidden while a memory portrait is face down (they would turn memory into hot and cold). Assisted runs still count in `runs` and `photos` (the seed and the home's progress read them). The saved strip carries photos and the score only: no name, mark or link (another thread owns marks). lab-gop: not done; a curve cannot give the same seventeen values as the linear step, so the only route is a second ramp as a setting, left for the owner's difficulty call.

**Tried and dropped.** Shrinking the face while the cold-open words show (the face would jump at the first photo; instead a short screen gives back headroom only). A pip row per twin (no room under the small faces; one row shows the worse twin).

**Not run after the last edits (the shared machine's browser lock did not come in time).** `check.mjs --polish` passed once in full; after it came edits that no browser has loaded: the check's per-block gating for mutation runs, the album's name size, the cold-open headroom on a short screen (it keys on the first drag while the words stay until the first photo, so the face may shift a little under the finger there), a cap of three names on the end card's album line, the mirror booth opening no run, and its photos keeping the lilac of the live face. Proven to fail when broken: the headroom step only. No mutation exists for pips, sideways, album or mirror. Not run after this round's changes: `check.mjs --cold --chromium`, `--booth --chromium`, `--desktop`, the classic blocks, the kit phone entry (`node experiments/kit/check/phone.mjs small/wild2-face-shift`), the two mutations above, and the cold read at 360x740 in English and Turkish (rung titles, daily end card, swing ring were not looked at after the change). The face sits lower on tall screens now, so the cold-open block's position assertions are the likeliest to need a look.

**Known gaps.** A twin's second sitter never enters the album (the photo carries one name). `polish()` runs at the end of every `check.mjs` invocation except `--cold`, so the nightly `--chromium` run is longer by about seven page loads. The kit phone seed has no line for the album key.

**Review round (same day).** An independent read of the diff found ten faults; all fixed. The mirror booth is now a lab run of its own (`mode:'free'`, ends `quit`, so no win) because input between runs is kept for the next run's trace; `strip-saved` is sent only for a strip that was saved or shared; a twins photo credits both sitters and a mood-swing photo the mood shown (`name2`, `shown` on the shot); a mirror snap flashes, sounds and joins the live strip; a mirror photo under 40% likeness keeps no name or costume (`FREE_KNOWN`); the upright layout reserves the lights (62 px under the meter) above the strip, and the sideways layout reserves 190 units above the face centre and the key guide; held Enter or Space is one photo; a pips change made in another tab is still recorded; the save button has one timer and ignores a share that finishes late. Shown to fail on the code before: short-phone step (lights 510, photos 493 at 320x568), sideways step (face top -17), mirror live strip. Not shown to fail: the timer, key repeat, cross-tab pips and cancelled-share fixes (read only).

**Not verified / no person has played this.** Any real phone; sound and haptics; whether people read the pips or the photo words; whether the mirror booth is funny; the share sheet (headless Chromium takes the download path); WebKit for everything in this round (this Mac runs Chromium only); the Turkish by a native reader. `check.mjs` blocks other than `--polish` assert zero console errors and failed on unchanged code on 2026-12-22 because the host's audio device raised "The AudioContext encountered an error" under load; the polish block ignores that one message.
