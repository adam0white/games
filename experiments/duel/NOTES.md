# Thumb Duel

Quick reaction duels on a split screen: a ladder of bots, an endless run, a friend on the same phone or keyboard, or a
friend by link. Served at `/duel/`, no build step. Older rounds are summarised at the end; their full text is in git
history (`git log -p -- experiments/duel/NOTES.md`, before 2026-12-22).

## Files

- `sim.js`: the rules. Pure, seeded (mulberry32), fixed step 1/60 s, both sides resolve on the same tick. `KINDS` only grows at the end (a match by link sends a kind as its index).
- `brain.js`: the bots. Each sees a view delayed by its reaction time; taps are capped at a thumb's rate (`THUMB`). `LADDER` is one gradient on `kit/curve.js`; `rankSkill(rank, bot)` takes fractions.
- `ladder.js`: ranks, unlocks, the Duels sets (`ROTATION`), match length. `run.js`: the endless run's rules and record. Both pure.
- `net.js`, `friend.js`, `channel.mjs`: playing a friend by link (lockstep through the lab-ai `Room` relay). `VERSION` 5 since 2026-12-02; the 2026-12-22 fixes below change what one phone does, not the messages or the rules.
- `main.js`, `index.html`, `words.js` (every string, English and Turkish), `art.js`.
- `bots.mjs` (claims; `--quick`, `--mutate`, `--mutate=rank`, `--mutate=late`, `--friend`), `link-bots.mjs`.
- `check.mjs` (Playwright; `node check.mjs chromium practice`, `polish` or `linked` runs that part alone; `linked` is two Chromium phones on the real relay room), `link-check.mjs`, `relay-check.mjs`.

## Rules in short

Board 1 wide, 2 tall; side 0 at the bottom, side 1 at the top, drawn turned half round. A pointer belongs to the half
it went down in until it lifts. A match is first to 3 duels (Match length: 2, 3 or 4), dealt from a shuffled deck
without repeats; a draw scores for nobody; hard cap 12 duels.

| kind | control | rule | limit |
|---|---|---|---|
| tug | tap | each tap pulls the bow toward your line | 15 s |
| draw | tap | tap first after the light; a tap before it gives the point away; first to 2 | 5 flashes or 20 s |
| sumo | hold | hold pushes, a new press shoves; a shove into a beetle that is not pushing misses | 15 s |
| catch | tap | tap while the firefly is on your half; a wrong tap dazes you; first to 5 | 20 s |
| hockey | drag | first to 3 goals, the goal 70% of the board | 20 s |
| memory | tap | repeat 3-5 lights on your four circles; first to 2 rounds | 20 s |
| balance | hold | keep the drop in the middle longest (retired: only "Every duel" deals it) | 14 s |
| swipe | flick | first to 17 flicks toward the centre | 17 s |
| launch | hold, release | let go at the gold mark, 5 shots, up to 100 a shot | 14 s |
| pump | tap | bigger balloon wins, a pop loses; the pop point is hidden in the red | per round |
| snap | tap | tap only when both cards match | first to 2 |
| potato | tap | throw the hot seed back before the fuse ends | first to 2 |

## Modes

- **The ladder**: eight named ranks (Sprout to Bear, then The Final, always best of 7), then crowns with no end. A win opens the next rank; ranks 1-5 each open one duel (Snap, Sumo, Launch, Hot seed, Hockey). Stars are the best winning run at a rank.
- **Endless run** (2026-12-22): see below.
- **Two players, one phone** (or one keyboard); **Play a friend** by link (friend deck: no hockey, no quick draw; always best of 5).
- **Practice** (2026-12-22): one open duel again and again, with a slow partner or nobody; saves nothing.

## Saves (keys never change format)

- `duel-save`: `{v:1, sound, matches, friend:{side,run,best}, solo:{easy|medium|hard}}`, the first format, still written.
- `duel-ladder`: `{top, ranks:{<rank>:{won,run,best}}, crowns}`. `duel:hint`. sessionStorage `kit-relay:duel:<CODE>`.
- `duel-run` (2026-12-22): `{v:1, best, runs, day, dayBest, streak, bestStreak}`; `day` is the UTC day on which the latest run lost its last heart. Finishing a run writes this key only, never `duel-save` or `duel-ladder` (a run is not a match).
- Options through `kit/settings.js`: `duel:set:bot|series|rotation|look` (2026-11-29), `duel:set:partner` (practice), `duel:set:buzz` and `duel:set:voice` (2026-12-22).
- Lab records: `rec.start({solo, strength, rank, ...snapshots})`, `rec.event('duel', {kind, winner, ms, solo})`, `rec.end(...)`. A match by link records `link: true` and `look`, and not the options it ignores. Practice adds `practice`; a run adds `run: true` and the bot's `rank`, and ends as `played`. Leave both out of ladder numbers.

## 2026-12-22: polish round

### Pass lines and results

Only the run's bot claims (slice 3) were written before their numbers; the climb per win and the medal counts were then chosen from the table. The pass lines of slices 1, 2 and 4 were written with their checks, after the code.

1. **Cold play and tester notes.** Pass: the Practice pill is clear of the lantern at 360 wide; with Nobody opposite the far half shows no instruction; Options, Sound and Music fit one row and the menu card is whole at 360x640 in both languages; `?seed=2654435769` gives two different practice seeds. Result: `check.mjs polish` asserts each.
2. **Second keyboard player.** Pass: in a two-player match Q, W A S D and 7 8 9 0 play the top side and nothing else changes for a phone; against the bot those keys do nothing; Memory shows a key on each circle on a computer. Result: asserted at 1280x800 (memory, hockey, launch, tug, end card, solo).
3. **Endless run.** Pass lines and numbers are in `bots.mjs` section 9. The choice measured was the bot's climb per win, against no climb:

| climb per win | clumsy | medium | hard | careful | medium's run |
|---|---|---|---|---|---|
| none (bot fixed at rank 0) | 113 wins | 139 | 199+ | 200+ | 40 min: does not end |
| 1 rank | 2 | 2 | 3 | 8 | 1.4 min |
| 1/2 rank | 3 | 3 | 5 | 13 | 1.8 min |
| **1/3 rank (taken)** | 4 | 4 | 7 | 14 | 2.1 min |

   Median wins of 60 runs, a new player's six duels (every duel open gives the same medians). A third of a rank spreads the four players furthest in a run of two to four minutes. Medals at 4, 8 and 12 wins. One pass line failed and was restated: "an idle player wins at most one duel" (2 in 1 of 60 runs: the rank-0 bot pops its own balloon or jumps the light now and then; its strength is a default left alone).
4. **Feel and the wildcard.** Pass: every button press, lost heart and result is in the feedback log; the Announcer is off until chosen and then names each duel and result. Asserted by the log, the `spoken` list and a recorder in place of the browser's speech; no ear has heard it.

### What changed

- **Endless run** (`run.js`, menu's second button). One duel after another, the bot a third of a rank stronger per win (capped at rank 20), three hearts, a draw costs nothing. Always the Fair bot and every duel open on the ladder (the Duels and Bot options do not reach it, so no run is eased). The record: best, today's best, days in a row (UTC day, read when the run ends). A run left by Menu or by closing the page with duels played counts as it stands. The strip shows hearts and wins; between duels also the rank the bot now plays at.
- **Two players on one keyboard.** Top side: Q (thumb), W A S D (paddle, as the screen shows it), 7 8 9 0 (circles in reading order), by key position so a Turkish keyboard has them in the same place. The first such key turns the top half's words and the end card to face the screen; a touch on the top half turns them back. Q is the top side's rematch.
- **Key names on Memory's circles** on a computer (it needed `?keys=1`). On a computer the intro shows each side's keys under the rule.
- **Practice**: the pill moved to the left edge; no instructions on nobody's half (results such as "Too soon!" still show); the seed fix.
- **Menu**: Options, Sound and Music on one row; tighter spacing under 700 px tall so five entries stay one screen.
- **Feel**: a click on every button; Buzz (vibration on points, lost hearts, pops, goals; option, on by default, off under reduced motion); the duel's name lands with a pop; a second burst and fanfare for beating The Final; hockey's cue moved off the paddle.
- **Wildcard: Announcer (experiment)**, option, off by default: the phone's speech voice calls each duel, result and match end, in the page's language. Silent when Sound is off.
- Found, not changed: "a calm duels set" already exists as Options, Duels, No mashing (`ROTATION.calm`).

### Review fixes (same day, after an independent review of PR 1160)

- **The run's write.** `finishRun` queues `{wins, day}` in `owed` and `saveRuns` writes it: read `duel-run` again, merge (`recordRun`: runs + 1, larger best, larger best of the run's day), write, read back. Only a write that reads back may say "New best!"; one that does not shows the stored values (an earlier day's best is not "today") and stays in `owed` for the next finish or `pagehide`. `day` is taken in the tick the last heart goes (`run.day`), not after the result card. A run whose day is before the stored day (two tabs) adds its count and best and leaves the day fields. A stored day that is not a real date or is more than one day ahead of the clock counts as absent (`readRecord`); its best, run count and longest streak are kept.
- **Speech** stops at once (`hush`) on Announcer off, Sound off, pause and `pagehide`. A friend match's end is announced too.
- **Keys.** `duelInputDone` clears both keyboards' per-duel state, and any unused flick or release, when a duel's point lands (a held Q charge used to shoot in the next launch). A key still down stays down (`held` is not cleared). A new match from the menu starts with the top half facing the top player again; a rematch from the end card keeps the screen as the two had it (builder's decision).
- **Status line** in a run: the duel's result ("Point!" or "Heart lost!") and "Hearts left: n".
- **Run card**: "Best: 0" after runs without a win; redrawn on `visibilitychange`. Each medal has a name for a screen reader: which one, the wins it asks, earned or not.
- Checks: speech and vibration are replaced by recorders with Sound on; the run check has another tab write all three keys mid-run and moves the clock a day on during the last result card; the seed step compares the first two practice sets (the old formula gave 1, 1, 2). Each step was run against a mutation of the code it guards (list in the commit message).

### Second round (same day): bugs of a match by link

- **When a match by link counts.** It used to count in the frame it ended, before the friend's last state could arrive. Now the end card waits for it (`friend.js agreed`, read off the ordinary input frames; about one trip of the line), with "Waiting for your friend…" after 0.3 s and the result after 2.5 s at most. `fileLink` (match count and lab record, once) runs when the last states agree, or when they can no longer be compared: the friend is out of the room once the 2.5 s are up (this phone's own line being up; not the 20 s after which the friend is given up), or this player leaves, starts the next match or closes the page. A result shown after 2.5 s with the friend still in the room is not counted until then. A mismatch before counting is never counted and is recorded as `left`, `why: outOfStep`; one after counting is ignored (the card must not say "does not count" about a match that did).
- **A friend who leaves as the match ends**: their page sends its last inputs and state before the goodbye (`flush`), this page steps the closing ticks, shows the result with "Your friend left.", and the button plays the bot.
- **A guest that reloads while the phones meet** gets its match: the host forgets the old page's nonce and round trip when it goes.
- **Taps**: one made in the count-in is dropped by link as on one phone (`net.js tapsFor`), and a thumb held in the count-in is sent as not held (`heldFrom`), so one lifted before the go does nothing in Beetle sumo and one still down shoves an input delay after the go; keyboard taps join the touch queue, so a third press in one tick is kept; in Beetle sumo a press shorter than a tick shoves, on every kind of match (`tapHolds`; pointers, Space and Q, not the circle keys).
- **`bots.mjs` section 5** plays the same seeds at every rank and deals Balloon second at rank 0, as the page does, and the first match of all (Tug of war first) has its own claim. The shares moved by the seeds alone; no bot changed (a careful player at The Final: 60% before, 80% now, 40 matches).
- Not built: the slow clock for agents (`?labPace`), by decision.

### Known, left

- A page the system kills without `pagehide` while a result is shown but not yet counted loses that match's count.

- `?room=CODE` rejoins on reload (older). A reload in the middle of a run loses the run unless the page got `pagehide`.
- `start()` with `?seed=` can reach seed 0, which the sim maps to 1 (tests only).
- The Mac limits of `check.mjs`: launch timing under load, and aborted `/lab/api/linked` requests.

### What no person has played

The endless run and its pacing; two on one keyboard; Buzz on a real phone; the Announcer's voice on any device; the 640-tall menu on a real phone.

## Tried and dropped

- 2026-12-22: a new calm duel kind (a new entry in `KINDS` moves the whole-deck parity hash and the default decks; left for a round that may change bot output). Turning the bot's words to face the player in solo play (the check pins both directions; a tester asked only about Nobody). A separate daily match (the run's day streak gives the reason to come back without a second mode). Run climb of 1 or 1/2 rank per win (table above).
- 2026-11-29: Balloon with no tiebreak at equal sizes (51 of 200 bot duels undecided; the earlier balloon now wins). Hot seed with a 2.2-4.6 s fuse and first to 2 (too little skill). Balance in the default rotation (least clear in play).
- 2026-11-24: hockey with a 50% goal (38 of 200 draws). Raising the link delay cap past 15 ticks. Raising the delay alone on a stall (a phone stalls on its friend's delay).
- 2026-12-02: Quick draw by link (a tap 55 ms early wins by link and loses on one phone).

## Earlier rounds (summary)

- **2026-11-24, first build and review.** Nine duels, three bot strengths, two thumbs on one phone. Bots: careful beats idle 40/40 in every duel; seat share 44-55%; every duel has a limit of 20 s or less; no bot taps faster than 8.5 a second or reacts under 0.18 s. `--mutate` (a top tap pulls the wrong way) fails four claims. Review fixes: one press pauses once, layout changes cancel contacts, flicks may start nearer the centre, short landscape end card.
- **2026-11-24, by link.** Lockstep with a 6-15 tick input delay set from four pings; the host waits half a round trip before its first tick; a stall raises the delay by 2 ticks and 20 quiet seconds lower it by 1. One tick carries at most 2 taps and 1 release. Portable maths (`kit/samemath.js`) while linked. 160/160 simulated matches identical through loss, jitter and cuts. First live match 2026-11-24: identical on both phones, but the WebKit host stalled 11-15 times on a 60 ms line (unresolved).
- **2026-11-29, the ladder.** Eight ranks and crowns replaced easy/medium/hard (an old save opens past what it beat). Balloon, Snap, Hot seed added; every duel got a name, a moving picture and a goal line; options Bot, Match length, Duels, Look; hockey contacts made fair for both seats (the top seat had won 99 of 100).
- **2026-12-01, tap cap by link** (20 a second, burst 3; bounds a scripted friend, does not remove it). **2026-12-02 and 12-08, owner rules calls** (lab-e7ml, lab-xysk): Quick draw out of the friend deck, Seed launch reads the local hold by link, the Hot seed bot acts once per pass, No mashing deals no Balloon, Gentle climbs at half pace. Open owner questions: Firefly catch's opener edge, which duel comes second for a new player, how much skill Hot seed rewards.
- **2026-12-22, practice and tester notes** (lab-mvzr): Practice with its own option `duel:set:partner`; "Their mistake: point!" in Quick draw; the ladder list shows The Final on a tall phone.

## Not verified by anyone

Two real fingers on a real phone (touch is tested through CDP and synthetic pointer events), real safe-area insets, audio by ear, two real phones on separate networks, whether new players understand each picture.
