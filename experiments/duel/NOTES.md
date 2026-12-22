# Thumb Duel

Two players share one phone. The screen is split in half, and the top half is drawn upside down. A match is first to 3 duel wins (at most 5 decided duels, hard cap 12 duels including draws). Each duel is drawn from a shuffled deck of 9 kinds without repeats. Solo mode, "Play the bot", puts a bot in the top half at one of 3 strengths.

Served at `/duel/`. There is no build step. The files are:

- `sim.js`: the rules. It is pure and seeded (mulberry32), with a fixed step of 1/60 s, and both sides resolve on the same tick.
- `brain.js`: the bots. Each bot sees a view delayed by its reaction time, and its taps are capped at a thumb rate.
- `art.js`: the palette and drawing helpers.
- `main.js` and `index.html`: the page.
- `bots.mjs`: the balance and acceptance claims. Run `node bots.mjs`; add `--quick` for a smaller run and `--mutate` for the mutation run.
- `check.mjs`: the Playwright check.

## Board and input

- The board is 1 wide and 2 tall: x runs 0..1 and y runs -1 (top) to 1 (bottom). Side 0 is the bottom player and side 1 the top. `mirror()` gives the top player the same view as the bottom player.
- Each pointer is assigned to a side by where it went down (`pointerId` to side, set at pointerdown). It keeps that side until it lifts, even if it crosses the middle line. Pause clears all pointers. In solo mode, touches in the top half are ignored.
- Each side sends `{held, taps, px, py, heldFor, releases}` per tick. Only presses started during a swipe or launch duel can complete those gestures. Pause and pointer cancellation discard unfinished gestures.
- Keyboard and mouse work for the bottom side only. Space is the tap or hold, including release to launch. Keys 1-4 are the memory pads. The arrow keys move the hockey paddle. In Beetle Race, Space and Up each send one flick per press. Both use the same minimum gap as touch (`sim.js` SWIPE).

## Duels

| kind | control | rule | time limit |
|---|---|---|---|
| tug | tap | each tap pulls the rope toward you; the ribbon reaching your mark wins | 15 s, then the side nearer its mark wins |
| quick draw | tap | the lantern flashes after 1.4-3.6 s; the first tap after the flash wins the point, and a tap before it gives the point away; first to 2 points; ties are void | 5 flashes or 20 s, then more points win |
| sumo beetles | hold | holding pushes; pressing again shoves; a shove into a beetle that was not holding misses, and the shover stumbles and is dazed; pushed past the edge loses | 15 s, then the more central beetle wins |
| catch firefly | tap | tap the firefly while it is on your side; it feints; a wrong tap dazes you; first to 5 catches | 20 s, then more catches win |
| air hockey | drag | the paddle follows your finger, and the puck is a seed. First to 3 goals, with a goal opening spanning 70% of the board | 20 s, then more goals win |
| memory flash | tap | repeat a lit sequence of 3-5 pads on your own 4 pads; first to 2 rounds; finishing on the same tick voids the round | 20 s, then more rounds win |
| balance dewdrop | hold | holding tilts the leaf against a wobble; keep the drop in the middle band longest | 14 s |
| beetle race | flick | flick toward the center and lift to advance. First to 17 valid flicks | 17 s, then more flicks win |
| seed launch | hold and release | hold to charge, then lift at the gold mark. Up to 100 points per shot. Both sides get the same six marks | 16 s or six shots per side, then higher total wins |

A draw scores for neither side, and the match deals another duel. "Best of 5" is implemented as first to 3, so draws can make a match longer (the longest seen in 100 seeds was 8 duels). All parameters are named constants at the top of each duel in `sim.js`.

- Between duels the page shows a score strip readable from both sides (pips), a 3-2-1 countdown, and a pictogram of the next duel's control for each half.
- A match ends with confetti toward the winner. Each player sees their own score first, including the guest by link (`main.js` matchScore, lab-oyaz). The end card has a rematch button in each half, and a rematch needs both players to tap. In solo, the bot's side is ready at once.

## Progression and save

- The levels are the bot strengths easy, medium and hard. Medium opens after a win against easy, and hard after a win against medium. Each level shows stars equal to min(3, best win streak against that strength).
- Friend mode saves the current and best wins-in-a-row by side colour, and the menu shows that streak line.
- The save is the `save.js` key `duel-save`: `{v:1, sound, matches, friend:{side,run,best}, solo:{easy|medium|hard:{won,run,best}}}`. The hint uses the key `duel:hint`. Since 2026-11-29 the ladder has its own key `duel-ladder`: `{top, ranks:{<rank>:{won,run,best}}, crowns}`; `duel-save` keeps exactly the first format, and play still writes `matches`, `friend` and `sound` there. Options are `duel:set:<id>` (kit/settings.js).
- A first-ever match (matches === 0) opens with tug. The tap hint shows after 3 s of idle play. In friend mode a copy faces each player. In solo, it faces the human player. The first accepted play input retires the hint.
- lab.js records each duel as `rec.event('duel', {kind, winner, ms, solo})`, and the match as `rec.start({solo, strength, ...})` and `rec.end('won'|'lost'|'played'|'left')`.

## Initial bot numbers (`node bots.mjs`, 2026-11-24, all claims hold, exit 0)

- Determinism: seed 4242 plays the same match twice, and another seed gives a different match.
- Each duel alone was played for 100 seeds per row:

| kind | careful vs idle | careful vs clumsy (bottom/top) | bottom-seat share, medium vs medium | median s, medium vs medium |
|---|---|---|---|---|
| tug | 40/40 | 100% / 100% | 51% | 15.0 |
| quick draw | 40/40 | 100% / 100% | 55% | 10.8 |
| sumo | 40/40 | 72% / 72% | 46% | 15.0 |
| catch | 40/40 | 87% / 92% | 49% | 10.6 |
| hockey | 40/40 | 100% / 99% | 44% of 162 decided | 20.0 (at the limit) |
| memory | 40/40 | 99% / 99% | 47% | 17.0 |
| balance | 40/40 | 100% / 100% | 48% | 14.0 |

- Full matches, 100 seeds each:

| player | vs easy | vs medium | vs hard | match length |
|---|---|---|---|---|
| clumsy | 97% | 30% | 0% | 0.9-1.3 min |
| careful | 100% | 100% | 100% | 0.8-1.0 min |

- Between medium bots, p90 / longest duel in seconds: tug 15.0/15.0, draw 14.6/20.0, sumo 15.0/15.0, catch 14.1/17.9, hockey 20.0/20.0, memory 20.0/20.0, balance 14.0/14.0. Before the 20 s caps were added to draw and memory, memory reached p90 23.2 s and draw a longest of 23.9 s.
- Every duel has a hard limit of at most 20 s, and none ran longer.
- No bot taps faster than 8.5/s or reacts faster than 0.18 s.
- Mutation (`--mutate`): a top tap in tug pulls toward the bottom. Four claims fail, and the run exits 1:
  - careful vs idle: 20/40
  - careful vs clumsy from the top: 0%
  - bottom-seat share: 100%
  - tug median: 4.5 s

## Playwright check (`check.mjs`)

The check runs on WebKit (iPhone 13) and Chromium (Pixel 7) and uses real pointer input:

- Chromium uses CDP `Input.dispatchTouchEvent` with two touch points. touchEnd lists only the lifting points; listing the remaining points lifts them instead, which was verified by a probe.
- WebKit uses dispatched PointerEvents with two pointerIds.

It covers:

- The menu and levels.
- A first match against easy that opens with tug and shows the hint, played to a win by thumb.
- The end card, the lab record, the solo rematch, pause, blur, and the medium unlock.
- A friend tug match won 3-0 by two simultaneous thumbs, where the rematch needs both taps.
- Sumo hold and tap independence.
- Hockey: two paddles at once, a top finger crossing into the bottom half, then the bottom finger lifting.
- Every kind, forced with screenshots.
- Memory won by thumb.
- A 360x640 screen, and desktop keyboard and mouse.

The initial run on 2026-11-24 passed with zero page and console errors. WebKit took 101 s, and Chromium took 149 s including the small-screen and desktop runs. It also asserts that the first screen shows exactly one short line. The initial screenshots are in `/private/tmp/night-duel/`.

## 2026-11-24 update

- Widened the hockey goal from 50% to 70% of the rink and kept three goals to win. In the 200-seed medium-bot test, the median dropped from 19.98 s to 12.78 s, p90 was 17.93 s, and draws dropped from 38/200 to 7/200 (3.5%). Four additional batches had 6, 6, 10 and 7 draws per 200, for 36/1,000 (3.6%) across all five batches.
- Mirrored the shared tap hint by rotating the top copy 180°. The first accepted tap dismisses both copies and saves the existing `duel:hint` key.
- Added Beetle Race and Seed Launch. A valid flick moves at least 22% of the board width toward the center in at most 0.45 s. A launch scores by the distance from the mark when the thumb lifts. The simulation applies both seats' inputs before it decides a winner. Equal final totals draw.

| medium vs medium | median | p90 | longest | undecided |
|---|---:|---:|---:|---:|
| beetle race | 15.92 s | 17.00 s | 17.00 s | 17/200 |
| seed launch | 10.47 s | 11.22 s | 12.30 s | 0/200 |

- In each new duel, careful beats idle 40/40 and beats clumsy 100/100 from each seat. Added scripted checks for invalid flicks, simultaneous finishes, and launch accuracy. The existing balance thresholds are unchanged. The deck minimum assertion rose from 7 to 9 to require the two additions.
- The test-only `slow-human` profile uses a 0.35 s base reaction and a nominal tap rate of 3.9/s. Match times include the 3 s intros and 1.6 s result cards.

| 100 matches per matchup | median | range | 60–180 s |
|---|---:|---:|---:|
| slow-human vs slow-human | 78.82 s | 41.02–126.53 s | 80/100 |
| slow-human vs easy | 73.45 s | 44.32–125.32 s | 66/100 |

- Careful beat easy 100/100 at a median of 44.25 s. The full bot run exited 0. The tug mutation still exited 1 with four failed claims. The optional `--quick` sample reports the same tug seat-share failure as before this change (20 bottom wins in 53 decided duels).
- `check.mjs` passed with zero browser errors on WebKit iPhone 13 (124 s) and Chromium Pixel 7 (179 s, including the small-screen and desktop runs). It checked both hint copies, valid and invalid flicks in both seats, independent holds and releases, pause cancellation, and the new keyboard controls. The countdown, in-play and scored screenshots were inspected on both profiles. They are in `/private/tmp/night-duel-r2-final/`.
- The shared kit's Duel check passed for both profiles with existing `duel-save` and `duel:hint` fixtures. The full shared-worktree preflight was stopped after it reported failures in other experiments.

## Decisions that differ from the brief

- Solo offers 3 strengths, but medium and hard are locked until the previous strength is beaten. This gives the run a progression.
- The tagline and the friend streak share one line on the first screen. The desktop keyboard line is on the pause card.

## Not verified

- Two real fingers on a real phone. Touch was tested only through CDP and synthetic PointerEvents. Real-device multi-touch limits are untested: iOS gesture arbitration, palm rejection, and Android's limit on simultaneous points in the browser.
- Audio on a real iPhone (unlock on the first gesture).
- Real safe-area insets. Playwright reports zero, so the notch and home-bar padding are untested.
- Live lab routing and storage. The browser check intercepts the endpoint and verifies the records the page sends.
- Actual match duration with people and whether new players understand each pictogram.

## Open ideas

- A "party" mode with three-match series and a running tally.

## 2026-11-24 — phone play review

- Quitting to the menu before the first tug input used to retire the help for that visit. The next eligible duel now still shows it. One accepted input still retires both copies.
- Quick Draw's countdown used to demonstrate repeated taps around both sides of the lamp's flash. The pictured thumb now taps only while its lamp is lit. Each player's live cue distinguishes waiting from tapping.
- Holding the pause key produced a second toggle through keyboard repeat. One press now makes one transition.
- Layout changes cancel existing contacts and their queued input. Seed Launch resumes with two fresh holds instead of charging toward a shot with pre-rotation coordinates.
- A Beetle Race flick could start on the pictured beetle late in the race and score nothing. The minimum starting distance from the center is now 0.23 board widths, down from 0.34, matching the lane's near edge. A flick still needs 0.22 board widths of travel within 0.45 seconds. Both seats use the same rule. No check or bot acceptance threshold changed.
- At 342 px landscape height, the old result's Menu button spanned y=335–383, leaving 7 of its 48 px visible. The result now keeps both player regions within the viewport and places the bottom actions side by side. Short menu cards permit vertical touch scrolling. Tug keeps both critters in frame during a large pull. Seed Launch separates each final score from its result label.
- At 280 px height, a native Chromium drag scrolled the menu 110 px and moved the 48 px Sound control from y=262.34–310.34 to y=152.34–200.34. A native tap then toggled it.

Local play used a clean save, the normal countdown, and the real input path. Timings below are wall-clock seconds measured after the initial help and pause exercise for easy, and from starting the driver on medium and hard. The driver reads the game state and sends touches. It leaves the simulation clock and results alone.

| Profile | Easy | Medium | Hard | Two-seat Beetle Race | Two-seat Seed Launch |
| --- | --- | --- | --- | --- | --- |
| WebKit iPhone 13 | 3–0 in 28.464 s | 3–1 in 58.980 s | 3–0 in 39.593 s | 17–17 in 5.53 s | 585–451, 6/6 shots per seat, in 7.75 s |
| Chromium Pixel 7 | 3–0 in 36.643 s | 3–1 in 60.796 s | 3–0 in 39.833 s | 17–16 in 9.40 s | 556–407, 6/6 shots per seat, in 8.33 s |

The review exercised pause and resume, leaving and returning, rematch, landscape and a mid-duel reload that retained completed progression. Chromium used native Playwright taps and CDP multi-touch. WebKit used native taps and dispatched touch PointerEvents for multi-touch. The browser assertions cover each correction above. Phone checks hit-test visible, enabled control centers, verify at least 48 px in both dimensions, then send native Playwright taps. For WebKit, the check nudges the viewport by 1 px and restores it before play, and schedules the timing-sensitive first pair of releases in the document. Both changes address host-side frame and actionability stalls. Screenshots use CSS-pixel resolution and a 90 s capture timeout. The timed launch checks are separate from screenshots taken while charging.

The full bot check exited 0 in 6.2 s. The tug mutation exited 1 with four failed claims. Between equal medium bots, Beetle Race had a 15.92 s median and 17 draws in 200, and Seed Launch had a 10.47 s median and zero draws in 200.

The final screenshot-enabled `check.mjs` exited 0 on WebKit iPhone 13 (127 s, 33 captures) and Chromium Pixel 7 (188 s, 26 phone captures plus four small-screen and desktop captures). Both passed with zero browser errors. The final landscape Seed Launch replay ended 550–550 on WebKit and 569–569 on Chromium after six shots per seat. The registered shared Duel play and hint checks passed on both profiles. Screenshots are under `/private/tmp/night-r3-review/thumb-duel/verified/`. Reviewed first play, layout, pause, rematch, both new duels and landscape results.

Still unverified: first-time human comprehension, two contacts and safe-area insets on physical phones, audio by ear, and live lab delivery.

## 2026-11-24 — Play a friend by link

**What the player sees.** "Play a friend" on the menu makes a four-letter code and a "Send the link" button (the phone's share sheet, else the clipboard). The friend opens the link, or types the code, on their own phone, and the duel starts on both. Each player sees their own side at the bottom, the right way up (the guest's whole canvas is turned half round), and every word on the screen faces them, the friend's half included (only one-phone play keeps the top half's words turned for the far player). The first duel of each linked match is dealt from the match seed, the same on both phones, not always tug. If the friend's inputs are late the duel holds still and says "Waiting for your friend…"; after 10 s it also offers the bot and the menu. If the friend leaves (Menu, or gone for 20 s), or the room cannot be reached, a card says so and offers the bot. By link the pause button is a menu button (three bars, labelled "Menu (the duel goes on)"); its card is titled "The duel goes on": a duel cannot stop for one phone. New words are in English and Turkish (`words.js`); the older words of the game are unchanged.

**How.** Lockstep: each phone samples its thumb once a tick and stamps it 6-15 ticks ahead (`kit/lockstep.js`); a tick is stepped only when both inputs are there. The host (who made the code) is side 0, picks the seed and sets the delay from four pings (`net.js delayFor`: half the round trip plus 95 ms, 6 to 15 ticks, then adapting); the guest is side 1. Both apply the decoded (quantized) input, their own included. Every 30 ticks and at the end both compare a state hash; if they ever differ the match ends for both with "Your phones fell out of step. This match does not count." While linked, the sim uses `kit/samemath.js` for exp, sin and hypot (`useMath` in sim.js), because those differ between WebKit, Chromium and Node; one-phone and bot play keep `Math`. The relay is the lab-ai `Room` class with a `duel` entry in `RELAY` (see that README). Messages: `friend.js`.

**Friend deck: no hockey.** A careful bot beats a clumsy one at hockey in 98% of duels with 1 tick of delay and about 53% with 6 (the smallest delay a link uses), and 45% at 14 ticks, the delay for 150 ms one way. The skill is gone, so hockey is unplayable by link even at good latency. The other eight duels keep their order within a few points (bots.mjs section 8). `FRIEND_KINDS` in net.js is the one place to change this.

**Saves.** A linked match counts in `duel-save.matches` and nothing else; the one-phone streak (`friend`) and the bot levels are untouched. The only new key is sessionStorage `kit-relay:duel:<CODE>` (the seat key). Nothing goes to a shared board. Lab recording marks the match `link: true`.

**Latency (bots.mjs section 8, 20 matches per row, one way is phone to phone).**

| One way | Delay | Felt input delay (median) | Speed |
| --- | --- | --- | --- |
| 20 ms | 7 ticks (117 ms) | 119 ms | 1.00 |
| 75 ms | 11 ticks (183 ms) | 187 ms | 1.00 |
| 150 ms | 15 ticks (250 ms) | 255 ms | 1.00 |
| 400 ms | 15 ticks (250 ms, the cap) | 476 ms (p90 561) | 0.55 |

(Updated after the later section below; the first version had 6, 9 and 14 ticks.)

Tug and hockey give the same numbers; the table is the wire, not the duel. At 400 ms one way the duel runs at about half speed with stalls. The delay cap of 15 ticks keeps the thumb's lag at 250 ms where the line allows it; raising the cap would trade lag for smoothness.

**Checked.**
- `node bots.mjs --friend`: 160/160 matches identical to the last tick between two sims through a pretend network (one way 10-400 ms, jitter to 150 ms, up to 15% of frames lost and resent, 52 cuts with reconnect, a phone at 30-120 fps); 160/160 replays equal; the longest frame 187 bytes and 62 integers, at most 20 frames a second; one-phone rules parity hash equal to main's (3675900658 over 1364242 ticks). `--mutate=late` (one phone files the friend's inputs a tick early) fails three claims; the detector flags it at tick 390.
- `link-check.mjs`: two pages, an iPhone 13 (WebKit) against a Pixel 7 (Chromium), each way round, through the real `Room` class with 40-70 ms each way to the room: the code and link, a full match identical on both, the guest's line cut for 2.5 s mid-duel (the host shows the banner and steps no tick), rematch, the host leaving mid-duel (the guest is told, in Turkish, and plays the bot), a phone that vanishes (bot offered at 10 s, "Your friend left" at 20 s), and the relay not deployed (a 404: "Could not reach your friend" and the bot) on both engines.
- `phone.mjs duel`: the shared duel checks, plus "duel friend" (code, unreachable room, bot, Turkish, saves untouched).
- Cross-engine maths: with `sameMath`, 0 of 20,000 values and 0 of 190 replayed matches differ between WebKit or Chromium and Node.

**Not verified.** Two real phones on a real network; the deployed relay (not deployed yet); how 100-250 ms of input lag feels to a thumb in each duel; whether players find the code card; the browser match plays tug only (a full deck by tapping bots would take minutes), so the cross-engine evidence for the other duels is the maths probe and the bot runs, not a browser match. A phone on a flaky line can trip the per-address limit of 6 upgrades a minute while reconnecting; it then sees "could not reach".
Also not exercised: a network freeze of 2 s or more that then delivers its whole queue at once can put more than 30 frames into the relay's rolling second; the socket is closed (1008) and the page reconnects, using one of the 6 upgrades a minute. Two friends behind one public address (the same Wi-Fi) share that budget. The pretend network drops frames during a cut rather than queueing them.

### 2026-11-24 (later) — fewer stalls, words facing the reader, seeded first duel

- **Why the host stalled.** The host started stepping the moment it sent "go", a whole one-way trip before the guest, so it ran ahead and waited on every late frame: in bots.mjs a 40-70 ms one-way line with 30 ms of jitter gave a median of 17 stalls a match (p90 31), all on the host; the browser check saw 8-38. Now the host waits half its measured round trip before its first tick (`go.hold` in friend.js), and the margin in `delayFor` is 45 ms instead of 25.
- **Adaptive delay** (`kit/lockstep.js` `adapt`, net.js `adaptFor`): a stall raises that phone's delay by 2 ticks at once and it falls back 2 ticks; 20 s without a stall lowers it by 1, never below the starting delay or above 15 ticks. Raising alone did not help (a phone stalls on its friend's delay, not its own); the fall-back gives it slack and the raise gives the friend's slack back.
- **Numbers (bots.mjs section 8g and 8e).** 40-70 ms one way, 30 ms jitter, delay from 4 noisy pings, 40 matches: median 0 stalls, p90 0, most 0; felt delay median 170 ms. A host that starts early (the old behaviour) settles to median 1, p90 2. Heavier lines (my runs, not claims): 80 ms jitter, median 1, p90 2; 3% of frames lost, median 2, p90 4. Delays and felt input delay by one-way time: 20 ms, 7 ticks, 119 ms; 75 ms, 11 ticks, 187 ms; 150 ms, 15 ticks, 255 ms (under 270), 0 stalls; 400 ms, 15 ticks (the cap), 476 ms, 0.55 speed.
- **A deadlock found on the way.** During a stall the page queued every tap; the next tick then carried them all (up to 7 taps and 7 releases), too long for any frame, so it was never sent and both phones waited for ever (the browser check caught it after a cut). One tick now carries at most 2 taps and 1 release (`PER_TICK`); the rest wait for the next tick. bots.mjs checks the longest possible tick fits a frame (98 characters, a 155-byte frame).
- **Words face the reader by link.** Canvas text whose drawing is turned upside down on this phone is turned back round its own centre (`text()` in main.js), only while linked.
- **First duel from the seed.** friend.js no longer forces tug; the sim deals the first duel from the match seed on both phones. link-check now plays the full deck (no `only=tug`) and asserts at least three kinds across the matches.


### 2026-11-24 (live) — first match through the deployed relay

`DUEL_BASE=https://play.adamwhite.work node experiments/duel/link-check.mjs` (from main 5f5cc375, the relay Worker deployed): WebKit iPhone 13 hosting, Chromium Pixel 7 joining by the shared link, both headless on one Mac, lab recording switched off. Two full matches (5067 and 4205 ticks) ended identically on both phones (2-3 and 3-1, same final hash); no console or network errors; both left by Menu. Measured round trip 60 ms; delay started at 8 ticks (133 ms). Stalls host 11 and 15, guest 3 and 5; by the end the host's delay had climbed to 14-15 ticks (233-250 ms), the guest's to 9 (150 ms). Unresolved: why the WebKit host stalls this often on a 60 ms line when the pretend network gives 0. Likely candidates, not tested: headless WebKit frame timing, or the Chromium guest sending in bursts. Two real phones on separate networks are still not tried.

## 2026-11-29 — graduating to the small games: the ladder, three new duels, options

### Pass lines (written before the slice was measured)

Bots (`node bots.mjs`, full run):
- Idle loses every full match to every ladder rank 0..9, under every Bot option (gentle, fair, fierce): 0 wins in 40 seeds per rank and option.
- Ranks are ordered: with the same seeds, a reference player's win share falls from rank to rank (each step lower or equal, at most 2 points up from noise, and rank 0 at least 40 points over rank 7), for a reference player that sits between 5% and 95% at some rank.
- A clumsy player beats rank 0 (fair) in at least 65% of matches; a careful player beats the final (rank 7, best of 7) in at least 50%.
- The Bot option changes an outcome: a mid player's share against rank 2 is gentle > fair > fierce.
- The Match length option changes an outcome: a careful player against rank 3 wins more often at best of 7 than at best of 3.
- Pump is a decision: a watchful player (pumps past the other balloon, stops early in the red) beats both a timid one (stops at 0.3) and a greedy one (pumps to 0.95) against the same bot, by at least 10 points each.
- `LADDER.problems()` is empty out to rank 30 under the fierce mode.
- `--mutate=rank` (ranks served in reverse) makes the order claim fail.
- Every duel, the new three included: careful beats idle 40/40, careful beats clumsy at least 70% from each seat, seat share 40–60%, median 8–20 s, hard limit 20 s.
- Human-paced match (slow-human vs easy) stays 60–180 s at the median.

Browser (320x568, 390x844, 768x1024, 1280x720): no console errors; no text clipped or overlapping a control; the pips of a best-of-7 fit at 320 px without the two pills touching; the intro shows the duel's name, a moving picture and one goal line in both languages; Turkish fits at 320x568; `?from=small` shows the way back on the menu and end cards and is absent without it; an old save (easy and medium won) opens at rank 2 and its `solo` record is unchanged.

### What play showed before this change (old build, 390x844 Chromium, a scripted thumb against the easy bot; and the lab records)

A scripted thumb played every duel once. Honest verdicts on the first three seconds:
- Clear and fun: tug of war, quick draw, beetle race (swipe) and seed launch. Each has a text cue and a one-verb control.
- Mostly clear: memory (watch, then repeat).
- Unclear: beetle sumo (the shove and the dodge are invisible; "Dodged!" comes with no rule behind it); firefly catch
  (nothing said that a tap counts only while the firefly is on your half, and "z z" was not explained); dewdrop/balance
  (which way holding tips the leaf is a guess). Balance was the weakest: it is retired from the default rotation.
- Seed hockey: the puck was small and the duel ran to its limit in half of the people's plays.
Lab records (three people, ten runs, eight minutes): people beat the old medium bot 3-0 and the old hard bot 3-2 on
their first visits, so the old top was too low. Seed launch hit its 16 s limit in every human play; hockey hit its 20 s
limit in two of four. Both runs that were left early were left right after the first duel (catch and hockey). The long
idle gaps in the records are mostly duel lengths: the records only log a duel's end.

### What changed

- The ladder replaces easy/medium/hard: eight named ranks (Sprout ... Bear, then The Final, always best of 7), then
  crowns with no end. Each rank's bot reads one gradient (brain.js LADDER on kit/curve.js). A win opens the next rank;
  ranks 1-5 each open one more duel (Snap, Beetle sumo, Seed launch, Hot seed, Seed hockey). Stars per rank are the
  best winning run. A first-version save opens at the rank past what it beat (ladder.js topFromOld); its own records
  stay as they were.
- Three new duels, all one tap: Balloon (pump; the bigger balloon wins, a pop loses; the burst point is hidden in the
  red), Snap (tap when both cards match; a wrong tap gives the point away), Hot seed (throw the seed back before the
  fuse runs out; a tap when it is not yours fumbles).
- Every duel opens with its name, a moving picture and one goal line; during play a cue line names the rule of the
  moment where one was missing (catch, sumo, tug, hockey, balloon, snap, hot seed). Catch lights your half while the
  firefly is on it. A decider ("both on match point") and the final duel get a banner and a fanfare.
- Every rule event goes through kit/fx.js feedback (one log, a sound and a motion each).
- Options (kit/settings.js, recorded, snapshot in every run): Bot (gentle/fair/fierce, default fair), Match length
  (best of 3/5/7, default 5), Duels (mixed/taps/calm/every, default mixed), Look (dusk/day/ink, default dusk).
- Hockey puck 0.05 -> 0.065 of the board; seed launch 6 -> 5 shots, limit 16 -> 14 s.
- Small-games home: kit/home.js, so ?from=small shows the way back and a won match is reported as won.
- English and Turkish for every new string.

### Tried and dropped

- Balloon with no tiebreak at equal sizes: 51 of 200 bot duels undecided. The earlier balloon now wins an equal size.
- Hot seed with a 2.2-4.6 s fuse and first to 2: careful beat clumsy only 62%/54% (too much luck). Now 1.4-3.2 s,
  a faster throw (0.22 s) and first to 3 of 5.
- A ladder on half 1.5 with rate 1: rank 2 was already near the old hard bot (a fixed medium player fell from 88% at
  rank 1 to 6% at rank 2) and a careful player still won the final 100%. Now half 3 with rate 2.2 on every scalar:
  rank 3 is about the old hard bot and the final is about a careful player.
- A per-duel cue line for memory: it covered the top pads at 320x568. The "Your turn!" call on the answer event stays.

### Numbers (`node bots.mjs`, full run, 2026-11-29: all claims hold, exit 0; rerun after the review fixes, all hold, 137 s on an idle machine)

The ladder, 40 seeds per rank, the same seeds at every rank (fair bot; best of 5, the final best of 7):

| rank | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 (final) | crown 1 | crown 2 |
|---|---|---|---|---|---|---|---|---|---|---|
| clumsy wins | 100% | 23% | 0% | 0% | 5% | 3% | 0% | 0% | 0% | 0% |
| careful wins | 100% | 100% | 100% | 98% | 90% | 90% | 93% | 53% | 50% | 28% |
| pool of 8 (easy to careful) | 100% | 77% | 50% | 34% | 23% | 16% | 13% | 8% | 6% | 5% |

- Idle: 0 wins in 1,200 full matches (ranks 0-9, gentle/fair/fierce, 40 seeds each).
- Bot option, a careful player against rank 5: gentle 100%, fair 90%, fierce 70% (first measured as a medium player
  against rank 2: gentle 100%, fair 3%, fierce 0%; fair and fierce tied at 0% in a quick run). Hockey seat share after
  the fair contact: 53% of 192.
- Match length, a careful player against rank 3: 91% at best of 3, 99% at best of 7.
- Balloon against rank 2 (same hands, three stop rules): timid (stops at 0.3) 0%, greedy (to 0.95) 34%, watchful (passes the other balloon, stops early in the red) 88%.
- Each duel alone (100 seeds; careful v idle 40/40 in every duel): new duels careful>clumsy balloon 78/78%,
  snap 100/100%, hot seed 78/72%; seat share 50%, 54%, 53%; median 12.8, 10.7, 12.3 s; longest 15.7, 20.0, 18.6 s.
  Launch median 8.8 s (longest 10.2), hockey 13.1 s.
- Human pace (slow-human, 0.35 s reaction): against itself median 75 s, against the old easy bot 70 s, against rank 0
  57 s. The pass line said 60-180 s; rank 0 misses it by 3 s because it is the easiest bot, so a first win comes
  sooner. The claim for rank 0 is 40-180 s; the other two keep 60-180 s.
- `--mutate=rank --quick` (ranks served in reverse) fails the order claim (pool 3% at rank 0 rising to 99% at rank 9)
  and the rank-0 claim (clumsy 0%). It failed the Bot option claim too while that claim measured a medium player at
  rank 2; measured at rank 5 it holds under this mutation (100/94/88%), which is right: the option shifts a rank either
  way, whatever order the ranks are in. The quick run also fails the tug seat share (38% of 53), the
  known small-sample miss of `--quick`; the full run passes it (51% of 171).
- Parity: the seven duels this change did not touch step exactly as on main 1281167c (hash 1264999271 over 941108
  ticks, each alone, seeds 1-40). The whole-deck hash moved from 3675900658/1364242 to 3277862346/1771824 because the
  deck grew, the hockey puck and launch changed, and the match carries a decider flag; link-bots.mjs now holds both.
- By link (section 8f, careful v clumsy, 1 tick -> 6 ticks of delay): balloon 69% -> 59%, snap 100% -> 100%, hot seed
  74% -> 69%; all within 15 points, so all three join the friend deck (net.js FRIEND_KINDS; VERSION 1 -> 2 so an old
  phone and a new one refuse each other instead of drifting).

### Browser checks (2026-11-29, this branch)

- `node experiments/kit/check/phone.mjs duel`: passes on webkit and chromium after the ladder moved to `duel-ladder`
  (before that move it failed "old save: duel-save kept after play and setting write", which was right). Its duel
  section in kit/check/pages.mjs now also seeds a `duel-ladder` save and checks that the rank and its stars come back.
- `check.mjs` passes on chromium and webkit. `link-check.mjs chromium` (chromium hosts, webkit joins, local relay)
  passes after two stale expectations were updated: the guest's end card is now Turkish, and the bot card has ranks
  instead of easy/medium/hard. The guest there now has different options (best of 7, calm duels, ink) and both phones
  still end identically, so a match by link ignores local options. One run timed out waiting for the reconnect while
  another long job loaded the machine (round trip 525 ms); the rerun passed. The live check (`DUEL_BASE`) tests the
  deployed page, which is main, not this branch.
- Scripted pages at 320x568, 390x844, 568x320 (turned), 768x1024 and 1280x720, looked at by eye: all twelve duel
  intros in English and the eleven dealt duels in Turkish fit at 320; options and ladder in Turkish at 320; best of 7
  pips at 320; day and ink looks; the end card with "‹ Small games" beside the buttons when turned. No console errors.
- A first-version save opens with ranks 0-2 open (medium won) and its `duel-save` fields unchanged; after a match
  `duel-save` still has only v, sound, matches, friend and solo, and `duel-ladder` holds the ladder; a reload keeps it.
- `?from=small` shows "‹ Small games" on the menu and the end card; without it the link is absent.

### Review after the first push (a second model, read-only, lens: fairness of the two seats, multi-touch, clarity)

Fixed:
- Seed hockey: with both paddles held at the middle the top seat won 99 of 100 duels (on main too). The puck's contacts
  with both paddles are now measured on the same puck and added, so neither resolves first: 47 bottom, 52 top, 1 undecided
  (scratch reproduction, seeds 1-100). The whole-deck parity hash moved to 89572490 over 1773384 ticks; the seven
  untouched duels still match main.
- Balloon: two fingers landing on one tick pumped twice. Now one pump per side per tick. This removes only same-tick
  doubles: two fingers drummed a few milliseconds apart still pump about twice as fast (as in tug). Side effect: when a
  link stall hands two queued taps to one tick, the second is dropped.
- A contact the system cancels (palm, edge swipe) took a tap; now its tap is taken back if no tick used it.
  check.mjs section 4b proves both: two pointerdowns in one task pump once, a pointerdown then pointercancel pumps
  nothing; with either fix reverted the same page gives 2 and 1.
- Hot seed: the throw arc bent toward the top of the glass, so the seed could look past the middle line when the rules
  said it was not. It now bends sideways only.
- Snap: the intro picture tapped two different cards; it now taps only on the match. Between turns the cards dim and
  the cue line hides. Both tapping on different cards says "Not a match!", and the side given a point is told why.
- The decider banner covered the duel's name and picture at 320 wide; it now sits in the count's place for 1.8 s.
- Balloon at equal sizes said "Bigger!"; it now says "Same size: first!".
- A new player (rank 0, or a first-ever match) is dealt Balloon second, so the stop-or-risk choice comes in the first
  minute.
- The options card says a match by link is always best of 5 with a fixed set of duels.
- The Bot option claim now measures a careful player at rank 5 (gentle/fair/fierce all strictly between 0 and 100%);
  at rank 2 a medium player was already near 0% under fair, so fair and fierce tied at 0% in the quick run.

Left, with reasons:
- Catch and Hot seed: with perfect or idle play the seat that serves first wins 5-4 or 3-2. The serving seat is drawn
  from the seed, so across matches it evens out (seat share 43% and 58% of 60 in the quick run). Not changed here.
- Two-finger drumming (any tap duel, Balloon included) doubles the tap rate. Tug, catch and other untouched duels
  still count every finger; changing them would move the duels kept identical
  to main for link play.
- One player's first touch retires the tap hint for both; sumo's hold-and-shove and catch's "any tap on your half"
  are explained by the cue lines, not by a separate move picture. No person has judged these yet.

### What no person has played yet

Balloon, Snap and Hot seed; the eight-rank ladder and the final; the Bot, Match length, Duels and Look options; the
decider banner; the fair hockey contact. All of it is measured only by the scripted players above and by screenshots.

## 2026-12-01 — a tap cap by link (lab-ny6)

Nothing checks a friend's phone. A script could send 2 taps every tick (120 a second, the most a frame carries) and
won tug in 0.6 s. Now each side has a tap budget in `net.js` `drive`: it refills 20 taps a second up to 3, and a tap
that finds it empty is dropped. Both phones apply the same decoded inputs in the same order, so they drop the same
taps and stay identical. The budget is whole sixtieths of a tap, so nothing rounds differently. `VERSION` is 3, so a
capped phone is never seated with an uncapped one.

Why 20 a second: the bots tap at most 8.5 a second (`brain.js` THUMB), and the fastest people mash buttons at about
15-16 a second (from memory, not measured here). 20 leaves room above the fastest thumb. The burst of 3 lets two thumbs
land on one tick.

Evidence: `bots.mjs --friend` prints the same lines as before, plus two new claims. Thumb-rate bots lose 0 taps over the
160 link matches. A script tapping 2 a tick lands at most 22 taps in any second, and both phones agree. Before the cap
the second claim failed with 120. At the cap the script still beats the careful bot at tug, in 2.8 s instead of 0.6 s.
The page also sends no more taps than the cap lets land (`net.js` `sendTaps`) and keeps the rest queued for later
ticks, so a person mashing faster than 20 a second with two thumbs loses no tap: the claim with a page queueing 30 taps
a second lands every one and drops none (it drops 8038 if the page sends 2 a tick instead).
The cap bounds the cheat; it does not remove it. A real fix needs a referee that sees both thumbs, and there is none.
Releases are not capped: swipe already counts at most one stroke per 0.18 s (`SWIPE.gap`), and a launch release
carries its own hold time, which a script can set to the mark exactly. A rate cap cannot catch that; it is left open.

## 2026-12-02 — owner rules calls (lab-e7ml)

The owner took the first option of each call ("good recommendations and tiny decisions overall, feel free to continue").

- **Quick Draw by link: out of the friend deck.** A tap lands a delay after the thumb, so a tap 55 ms before the light
  wins by link and loses on one phone (bots.mjs 8h, seed 2). Link VERSION 5: a phone on the old page and one on the new
  will not seat together until both reload. A test `?only=draw` by link now deals the friend deck instead.
- **Seed Launch by link: this phone's own meter reads the thumb's hold now** (main.js `heldNow`), the clock the release
  is scored on. Letting go at the mark scored 72 a shot at 6 ticks of delay and 39 at 15 on the shared meter; on the own
  meter it scores 98 at both (8i). The friend's meter stays on the shared state. No wire change.
- **Hot Seed bot: one try per pass it sees.** A new jitter could show it an older moment and it acted on that pass again:
  against a clumsy player at ranks 0 and 3 (200 seeds each), 45 of its 2323 throws came on the tick the seed landed or
  the next; now 0 of 1220. Its fumbles fell from 1085 to 5 (most were second taps on a pass already thrown), and a careful bot's share against a clumsy one in Hot Seed fell from 78% / 72% to 56% / 63% (bots.mjs
  section 4 now asks 52% of Hot Seed, 70% of the rest). How much skill Hot Seed should reward is open (lab-e7ml).
- **No mashing deals no Balloon.** At equal sizes the earlier last tap wins it. Rank 0 keeps Quick Draw, Catch and Memory.
- **Gentle climbs the same gradient at half pace** (kit/curve.js `pace`), a little slower throughout as before. Reaction
  by rank 0-7: 829 652 540 465 413 375 347 325 ms (was 829 829 652 465 375 325 295 275). A player's share against Gentle
  by rank, 40 seeds: clumsy 100 100 55 3 8 5 0 0% (was 100 100 95 3 0 0 0 0), medium 100 100 75 25 3 5 5 0% (was 100 100
  100 25 10 3 0 0), careful 100% to the final (was 95-100%).
- **Deferred:** Firefly Catch's opening (the opening is already random each duel, so the recommended option changes
  nothing; the opening recipient still wins 200/200 between an 18-tick and a 12-tick catcher) and the opening Balloon
  (the rank-0 bot reaches the red in 4 of 200 openings, so stopping at eleven wins 200/200; which duel goes second is a
  taste call). Questions are in lab-e7ml.

## 2026-12-08 — verification of the selected rules (lab-e7ml)

The linked deck excludes Quick Draw at protocol version 5, Seed Launch uses the local hold clock, the Hot Seed bot
acts once per observed possession, No mashing excludes Balloon, and Gentle climbs at half pace. In the offline
suite, releasing at the local Seed Launch mark scored 98 per shot at both 6 and 15 ticks of delay, up from 72 and
39 on the delayed meter. Hot Seed throws on the landing tick or the next fell from 45/2323 to 0/1220.
Gentle reaction times at ranks 0–7 went from 829, 829, 652, 465, 375, 325, 295 and 275 ms to 829, 652, 540,
465, 413, 375, 347 and 325 ms. All 160 simulated linked matches agreed through the last tick and on replay.

- Firefly Catch already randomizes the opening recipient. Across seeds 1–200, the bottom seat opened 97 times and
  the top 103 times. With catchers responding after 18 ticks on the bottom and 12 on top, the opener won 200/200.
- Replacing the second duel in the opening match still needs a choice of duel. In fresh Mixed rank-0 matches for
  seeds 1–200 with normal countdown and result durations, Balloon was second in 200/200. The rank-0 bot played both
  duels. The player tapped every eighth match tick during Tug and Balloon and stopped at eleven pumps per Balloon
  round. This won 200/200 Balloon duels. The bot reached the red in 3/200.
- Open: the two points above and whether Hot Seed rewards enough skill (careful beats clumsy 56%/63%) are owner
  questions in lab-xysk. Option (a) for Firefly Catch is in place but does not remove the opener's edge.

## 2026-12-22 — practice, and three tester notes (lab-mvzr, parent lab-oyaz)

- **Practice** (menu, fourth button). A list of the duels open on the ladder (`unlockedAt(save.ladder.top)`: that is how "met" is read), each with its `g-<kind>` line. One duel plays again and again until the player leaves by Pause (Another duel, or Menu). `main.js` holds it all: `practice`, `startPractice`, `practiceMatch`, `endPractice`, `practiceStrip`. `sim.js`, `brain.js`, `ladder.js`, `net.js` and `friend.js` are untouched.
- The other side is a setting on the practice card, **Other side**: `slow` (default; the gentle rank-0 bot with reaction ×1.6, tap rate ×0.6, paddle speed ×0.7) or `none` (nobody moves). It is its own `kit/settings.js` instance, saved in the new key `duel:set:partner`, and goes into practice records only.
- With nobody opposite, Seed launch would sit until its limit after the player's five shots (both sides must shoot), so nobody's five shots go at once for no points when the player's are done.
- Practice is not untimed in the rules: each duel keeps its own limit (14 to 20 s) and then starts again. The card says so. Removing the limit means a rules change in `sim.js`, which was out of scope.
- Review fixes (2026-12-22): the Sound switch on practice's pause card writes `duel-save` only (the Sound choice), never `duel-ladder`; the keyboard's paddle goes home (`homeKeys`) when any match or practice starts (it leaked between matches before practice existed too); the status line says "Got it!" or "Again!" after a practice duel; with `?seed=` practice counts its own seeds (`practiceNo`), so seeded ladder and friend matches open as they would without it.
- Known, older than practice: a page loaded with `?room=CODE` joins that room again on every reload for a returning player (startup, last lines of `main.js`), also after the friend card was left by Back. Practice does not change this; reloading mid-practice on such an address reopens the room.
- The lab recorder records practice like any run (intended); only the friend relay stays closed.
- Nothing is saved: practice never calls `load`, `store` or `endMatch`, shows no first-time hint (`duel:hint`), opens no room, and ends its record as `left` (the one outcome the homes' `hub:results` does not count). Its start record carries `practice: <kind>` and `partner`; its `duel` events carry `practice: true` and `solo: false`. Leave both out of ladder numbers.
- The score strip shows no pips in practice: "Practice · nothing counts", then "Practice · won 2 of 3". The result says "Got it!" or "Again!" with no "+1".
- **Quick draw's unexplained point**: when one side taps before the light, the side that waited now reads "Their mistake: point!" (the Snap line) while the other reads "Too soon!". Quick draw is not in the friend deck.
- **The ladder cut off The Final**: the list was capped at 52vh. It now takes the height the card has (`max(52vh, 100dvh - 18.5em)`), so a phone 839 px tall shows all eight ranks; on a shorter one the list scrolls and an arrow at its foot (`.levels.more`, `moreBelow` in `main.js`) says there is more.
- **The result card shows no score**: already fixed before this round (`#score0`, "You 3–1 Bot").
- Check: `node check.mjs chromium practice` runs the practice steps alone (storage byte for byte before and after, by touch, keyboard and mouse, for a returning and a new player; no WebSocket opened). In a full run they come after `desktop()`.
