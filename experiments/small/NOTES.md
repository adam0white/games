# Pocket: the small games' home (`/small/`)

Players see the name Pocket (Turkish: Cep) since 2026-12-16; the address, the keys and the word "small" in code stay.

2026-12-16: one of the site's four rooms ([root notes](../all/NOTES.md)), so it is one screen. Three views, one at a time: all 24 (the deck and a pick for each), With a friend, Three tonight (`#tonight` and `#together` open a view). The first-visit card that explained the three stops is gone: the stops name themselves. Music and Sound are on the page from 900 px and in Settings below that.

Adding, removing, renaming or moving a small game: follow [docs/runbooks/small-games.md](../../docs/runbooks/small-games.md). `scripts/small-catalog.test.mjs` fails when a game is missing a part.

The home for the small games, picked by the owner on 2026-11-24 from three drafts (now `archive/lab/hub-a`, `hub-b`, `hub-c`): draft C ("Three tonight") on top, with draft B's swipe deck in place of C's plain list. English and Turkish.

## Files

| File | What |
| --- | --- |
| `catalog.js` | Every small game (twenty-four since 2026-12-04) in deck order: slug, address, name, line, time, kind, join day, `tr`, `of`. Append new games at the end. |
| `art.js` | A drawn preview per game. Drawn without CSS, so the share picture can use the same drawings. |
| `arrivals.js` | Drawings and moving previews for the ten games that joined on 2026-11-29, plus Two Advisors and Know Each Other. `art.js` merges them in. |
| `draw.js` | The drawing helpers the moving previews share (finger, sparks, easing). |
| `marks.js` | Today's pick, tonight's three, progress read from each game's own save (read only), the stops, results and streak. |
| `words.js` | Every string, English and Turkish. |
| `main.js`, `style.css`, `index.html` | The page. |

## Decisions

- **Games live at `/small/<slug>/`, or at their own `/<slug>/`** (the ten of 2026-11-29) (`experiments/small/<slug>/`, moved from `/lab/<slug>/` on 2026-11-25; the old addresses are 302s in `labMoved`, query kept). When a game moves again, change its `href` in `catalog.js` and add a redirect. The slug never changes: it is the folder name, the recording name and the key in the home's saves.
- **`tr: true`** on a catalogue entry means the game itself plays in Turkish (it has a `words.js` with an English and a Turkish table). Without it, a Turkish player sees "İngilizce" on its card. On 2026-11-25 every game but Carbon Cabinet (`night-rubbing`, no `words.js`) has it, checked in each game's code.
- **`of`** on a catalogue entry is the game's number of levels, for the card's "n / of". `scripts/small-catalog.test.mjs` (in `npm test`) reads each game's own count from its code (Night Bells 24, Night Channels 30, Podwire 18, Saltplate 18, Night Sand 10, Splitlight 18, Pour 8, Carbon Cabinet 6) and fails when they differ; it also reads a finished save of each through `marks.js`. Thankful Garden, Face Shift, Paper Pitch and Firefly Ring have no fixed count and no `of`. Changing a count in a game means changing `of` here.
- **Seeds.** Today's pick is `seeded('pocket ' + day)` over the catalogue; tonight is `seeded('tonight ' + day)`, one quick, one think, one calm, never the pick. Days are UTC dates, the same for everyone. `?day=YYYY-MM-DD` sets the day for checks. Since 2026-12-03 picks are stable (section "Stable picks" below): a day draws only from games that joined by it, and from 2026-12-07 each game is ranked by `seeded('pocket ' + day + ' ' + slug)`, so adding a game changes no earlier day. The catalogue only grows at the end.
- **Keys.** The drafts' keys are kept, so marks and a streak made there carry over: `hub:opened`, `hub:c:night`, `hub:c:streak`. New: `hub:results` (written by `kit/home.js`), `hub:small:intro` (the first-visit card was dismissed). Session only: `hub:small:at` (deck position), `hub:small:open` (an open waiting to be recorded). The home never writes a game's own keys (checked).
- **Signs.** ★ the game reported a win through `kit/home.js` after the stop was opened; ✦ its progress grew after the stop was opened; ○ opened. A stop opened on a draft has no time, so it can only be ✦ or ○. Since 2026-12-15 a run from the game's own address counts too: a win today is ★, a finished run today is ○ (`hub:results`).
- **Streak.** A night counts when all three stops are opened, not won: the games differ too much in length for a win to be a fair bar. The streak survives one day (yesterday or today).
- **Share.** "Share tonight" makes a 1080 × 1350 PNG (the three previews, signs, the streak and the address) when the result card first shows, so the share sheet can open straight from the tap. Where the browser cannot share files it shares or copies the text `Three tonight · Nov 24 · ★✦○`.
- **The deck under a thumb.** Scroll snap with the browser's own momentum; the card nearest the middle is the current one. Only the middle card's Play opens a game. A tap on the next card's edge brings it to the middle (on release, because WebKit sent no click for that tap). A tap ends as nothing when the finger or the deck moved more than a few pixels. `overscroll-behavior-x: contain` keeps a swipe on the deck from going back in history. When the page scrolls the deck (arrows, Surprise me, a side card), the current card is the one it is going to, not the cards the glide passes, and the deck lands on it even when WebKit drops a smooth scroll asked for mid-glide (seen as a CI flake, 2026-11-25; reproduced 1 in 15 with a probe, then 0 in 45).
- **Recording.** `kit/lab.js` under slug `small`: a finished night (`night-done` with the signs and the streak), Surprise me, Share, and each game opened (sent when the player comes back, so the page leaving does not cut the send). `small` is in human-framework `LAB_PROTOTYPES` on its default branch (read 2026-11-25); whether that is deployed was not checked.

## 2026-11-25: the catalogue made true, every game wired back

Each game's code was read after the improve passes of 2026-11-24. Changed in `catalog.js`: Night Channels is called by its own name (it was "Channels"); Night Bells, Face Shift and Night Sand have new lines (24 nights; sitters who lose patience; ten beds and an endless garden); Pour and Face Shift now play in Turkish (`tr: true`); `of` added (above). Paper Pitch and Firefly Ring were left as they were: another builder had them open. `marks.js` takes totals from `of`, counts Night Bells' nights 9 on (`night-bells:more`), Face Shift's booth runs (`wild2-face-shift:booth`) and Carbon Cabinet's sixth print (its `night-rubbing:proof:6`, so a finished cabinet now reads "Finished").

Every small game now has the way back (`kit/home.js`); Paper Pitch and Firefly Ring brought theirs in their own pull requests (#270, #278), merged while this one was open. Added here: Podwire, Saltplate, Night Sand, Pour, Face Shift and Carbon Cabinet; each game's `check.mjs` asserts it. The small run in `kit/check/pages.mjs` now expects "1 / 24" for Night Bells and checks Pour's own link instead of adding one itself.

After that merge, Pitch and Ring got the language hook, and new card lines: Pitch names its three ways to play (the computer, a friend, a puzzle), Ring its three nights. Both stay without `of`: Pitch's eighteen puzzles are one part of a game whose matches have no end, and a Ring night has many levels with no finished mark in the save, so their cards keep saying played or finished (`UNCOUNTED` in the test).

## 2026-11-26: moving previews and hooks

Evidence: on 2026-11-26 the owner's phone opened the home once and then went straight to Carbon Cabinet; nine of the twelve games had no opens. On a cold open the first screen showed one game (iPhone 13) or two (Pixel 7), each as a still drawing with a long line of text.

- **Live previews** (`art.js`, `LIVE`): each game has a few seconds of its own play on a canvas, looping: a ghost finger does the game's gesture and the scene answers (the bell's ring closes and it peals, drops arc into the glass, the wire snaps and the pod bursts, salt settles into the plate's nodal figure, and so on). Drawn in the 160 × 120 box of the drawings and in the same colours, checked against screenshots of each live game on 2026-11-26. The whole scene fits above the hook; the margin is the drawing's ground colour (`groundOf`).
- **Which ones run** (`main.js`): one `requestAnimationFrame` loop paints the deck's middle card and tonight's next stop, only while on screen and the page is visible. A preview starts from its beginning each time it comes into view. The canvas shows only after its first frame, so a browser that runs no frame keeps the drawing; nothing on the page waits for a frame. Reduced motion: none run.
- **Hooks** (`words.js`, `hook:<slug>`): a few words over each moving preview that name the gesture and what it does. They are the home's own words, not `catalog.js` lines, so a game's builder can change its line without touching the hook.
- The first-visit card's three lines light up in 0.75 s instead of 2.1 s.
- Check: `small live` in `kit/check/phone.mjs` (runs with `small`). It checks that the preview paints and changes between frames, that the stop shows its hook, that the deck's middle card moves, and that nothing moves under reduced motion. When the loop is switched off, the check fails (tried).

## 2026-11-26: the collection, untried games first, sound

- **The collection** (under "All the small games"): every game as a small tile, grey until tried, in colour with a tick after. "You have tried 3 of 12". A tile brings its card to the middle of the deck. "Tried" means the card's mark is not New (`mark()`), so old saves and opens from the drafts count with no new save format.
- **Deck order**: today's pick, then the games this player has not tried, then the rest, each in catalogue order from the pick. The order is kept for the session in `hub:small:order` (`{ day, slugs }`), so the deck does not reshuffle when a game is tried during a visit. `pickFor`/`threeFor` are unchanged: tonight's three stay the same for everyone.
- **A first try is marked**: a game opened from the home while still New is recorded with `fresh: true` in `hub:small:open` (and in the `open` lab event). On the way back its tile pops, a note plays and a toast says "New one tried · 4 of 12".
- **Sound and buzz**: short notes from `kit/audio.js` when a card comes to the middle (one note of a pentatonic scale per position), when a game opens, on Surprise me and on a first try. A short `navigator.vibrate` goes with them where the browser has it, only after the player has touched the page. One switch (♪ in the header, `hub:small:sound`, '0' is off) covers both. Default on.
- Check: `small tried` in `kit/check/phone.mjs` (runs with `small`). It covers the order, the count, a tile tap, the first-try note after back, the order kept through the visit, the remembered switch and the Turkish count. With the first-try code switched off, the check fails (tried).

## 2026-11-26: layout pick

The owner picked the deck on 2026-11-26. The `?v=grid` variant (all games at once, two to a row) was removed: its code, CSS, strings and the `small grid` check.

## 2026-11-29: ten experiments join (twelve to twenty-two)

The owner, 2026-11-29: "Other experiments can be moved into small games, but polish each nicely". Alibi, Borrowed Time, Grapevine, Fix-It Stall, Follow Me, Night Vine, Night Flock, Harvest Morning, Seed Sling and Thumb Duel moved from the experiments page (`EXPERIMENTS` in `experiments/experiments/catalog.js`, now empty) to `SMALL`.

- **Addresses did not move.** Each keeps `/<slug>/` (its folder `experiments/<slug>/`), so shared links, saves and lab record slugs stay. `href` in `catalog.js` says so; the slug is the folder name. `kit/home.js` takes the slug from the last part of the address, so it works at `/<slug>/` with no change and no `{ slug }` option. All ten import `kit/home.js` since their rebuilds (2026-11-29), so each shows the way back to the home and reports its wins.
- **Kinds.** Warm up (quick): Fix-It Stall, Follow Me, Harvest Morning, Thumb Duel. Think: Alibi, Grapevine, Borrowed Time, Night Flock, Night Vine (calm until its rebuild added dawn and the bindweed; think since). Wind down (calm): Seed Sling (no clock; a finite pouch). Now 8 quick, 10 think, 4 calm.
- **`tr`.** After their rebuilds all ten play in Turkish (each `words.js` uses `kit/i18n.js` with a `tr` table), so all ten have `tr: true`. Harvest Morning and Seed Sling also have Turkish names (Hasat Sabahı, Tohum Sapanı), taken from their own `words.js`.
- **Picks change.** The seeds run over the whole list, so with twenty-two games every day's pick and three changed from 2026-11-29 on (a night begun before the deploy may show a different three). The checks' day moved from 2026-11-24 to 2041-09-23, the first later day with the same pick (Podwire) and three (Pour, Night Sand, Thankful Garden), so the check's story did not change; when Night Vine became think it moved again, to 2029-04-24, for the same reason.
- **The collection in three rows** (Warm up, Think, Wind down), each with "n / of" tried, in deck order; a tile still brings its card to the middle. Twenty-two tiles in one grid gave no way to find "a calm one".
- **Dots to a count.** More than twelve cards (`DOTS` in `main.js`) show "3 / 22 · Think" between the arrows instead of a dot per card: twenty-two dots and two arrows do not fit 320 px.
- **No "new arrival" badge.** A card's mark already says New until the player tries the game, and the deck puts untried games right after today's pick, so a returning player meets the ten first. A second badge would say the same thing.
- **Lines and hooks.** The lines were rewritten after the rebuilds to say how each game plays now (Night Vine's and Night Flock's are their builders'), still with no level counts. Hooks are in `words.js`.
- **Previews.** Each of the ten has a still and a moving preview in `arrivals.js`, drawn from screenshots of the game at 390 x 844 (2026-11-29, on the games as they were on main; their builders may change their look).

### Level counts and saves of the ten (read 2026-11-29 on main, after each builder's rebuild merged)

Each has `of` in `catalog.js`, a count read from its own code in `COUNTS` (`scripts/small-catalog.test.mjs`), a reader in `marks.js` `P`, a finished save and a partial one in the test. A level counts once won, never because it is open.

| Game | `of`, where the game says it | What `marks.js` counts (save key) | Finished |
| --- | --- | --- | --- |
| Fix-It Stall | 44: `COUNT`, `fixit/levels.js` | `fixit-save` `levels` keys 1..44 with stars | all 44 |
| Follow Me | 40: `LAST_STAGE`, `ducklings/levels.js` (index 0 is no stage) | `ducklings-save` `stars` 1..40 above 0 (`opened` is only open) | all 40 |
| Alibi | 36: `CASES.length`, `alibi/sim.js` | `alibi-save` `stars` 1..36 (a lost case keeps `retries`, no stars) | all 36 |
| Borrowed Time | 12: `CASES`, `borrowed/cases.js` | `borrowed-save` `book.stars` 1..12 above 0 (0 is tried, unsolved) | all 12 |
| Grapevine | 60: `LEVELS.length`, `grapevine/levels.js` | `grapevine-save` `best` keys 1..60 (`opened` is not read: a `?level=` link can win a later level and raise it) | all 60 in `best` |
| Thumb Duel | 8: `RANKS`, `duel/ladder.js` (ranks 0..7; the crowns after the final never end) | `duel-ladder` ranks with `ranks[r].won` above 0 (a first-version player starts at rank 3 by `topFromOld` and never plays the ranks under it) | rank 7 (the final) won counts as all 8 |
| Harvest Morning | 12: `LEVELS.length`, `harvest/sim.js` | `harvest-save` `stars` (an array of 12) above 0; days after 12 (`harvest-barn`) are endless | all 12 |
| Night Flock | 20: `LIMIT_LEVEL`, `flock/sim.js` | `night-flock-2:stars` `{ n: bit mask }`, a key per evening won (0 is a win with no star), or `night-flock-2:save` `unlocked` - 1 | a key for 20 (`unlocked` stops at 20) |
| Night Vine | 15: `BEDS`, `vine/sim.js` | `night-vine:garden` `stars` at 2 or 3 (one star reaches the window but does not open the next bed), or `unlocked` - 1 there or in the first version's `night-vine:save` | 2 or more stars on bed 15 |
| Seed Sling | 24: `LEVELS`, `sling/sim.js` | `sling-gardens` `g` (stars per garden from 0) above 0; `sling-save` `stars` are the first version's fifteen lessons and do not count | all 24 |

Minutes on the cards are from each game's NOTES (mostly bot or modelled times; no person timed): 1 to 3.

## 2026-12-01: sweep

Language on Back, the empty first paint (layout shift), pinch zoom allowed again, the language button's name and the player words shared with the root. Details and evidence in `experiments/all/NOTES.md` (2026-12-01).

## Not verified

- How the ten new previews read to a person, and whether the ten games' builders change their look (the previews follow the games as they were on main on 2026-11-29).
- How the previews read to a person, and their cost on a slow Android phone (Firefox): only headless Chromium and WebKit ran them.
- Sound on a real phone. `kit/audio.js` asks iOS for the 'playback' audio session, which plays through the silent switch and pauses other apps' music once the home makes its first note. That is the kit's rule for games; a home page might want the default session (kit change proposed, not made). `navigator.vibrate`: Android Chrome has it; whether Android Firefox buzzes was not checked.
- A real phone: the checks run headless WebKit (iPhone 13) and Chromium (Pixel 7). The thumb feel (snap, momentum, the edge tap) is checked only as far as a headless tap goes.
- The share sheet with a picture: `navigator.share` with files was not opened in a check; the PNG itself was made and looked at in both browsers.
- Back-forward cache: headless back reloads the page, so the check fires `pageshow` with `persisted` itself.

## 2026-11-29: how each game is played (`players`)

Every SMALL entry carries `players`: one or more of `solo`, `same-phone`, `friend-link`, `online` (PLAYERS in
catalog.js; the first value is the main way). The root page uses the same words for the main games. The test fails
when an entry has no `players`. Paper Pitch keeps `friend: 'byLink'` for whatever reads it.

Read from each game's code on 2026-11-29: Paper Pitch has a bot, a two-player table on one phone (pitch/words.js
`two`) and a friend room by link; Thumb Duel is two thumbs on one phone, a bot, and a friend by link; Fix-It Stall
can race a friend's run through a `?race=` link. All others are solo; Seed Sling's online board and Harvest
Morning's board are score lists, not play with others.

The home shows it in two places: a line under each card (green with a ring when the game is not solo only), and a
fourth collection row, "Play together", that repeats those games (they also stay in their kind's row). A filter was
not added: with three such games a row shows all of them without a control to learn.

Review fixes the same day: each row's count says what it counts ("0 of 3 tried"); a tile tap moves keyboard focus
to the chosen card's Play button; the Alibi preview now takes the stamp from the bottom right and drags it onto the suspect (a bare tap only inspects
in the game); Turkish lines for Alibi, Borrowed Time, Grapevine, Follow Me and Thumb Duel and the "friend by link"
label were made more natural. The experiments phone check waits for the trial cards, since `#own` is empty.

Left open: the daily pick and three change on the day this ships (a longer list reseeds them), so a player who
started that night sees a different three. Closed for the three on 2026-12-02 (see below); the pick still reseeds. Fix-It Stall's "friend by link" is a race against a friend's recorded
run, not live play.

## 2026-11-29: the ♪ switch plays music

The owner's words: "seeing the music button on the small games page made me think there's something there I can't hear." Until now the home had no music: ♪ switched only the short notes. It was on by default, so a first tap muted the page. Now the first touch anywhere starts a quiet bell bed (kit `sound({ music })`, `bell` at 60 a minute, volume 0.45, about 6 dB under Lantern's score above 300 Hz). The switch says what it does: "♪ Music: on" / "♪ Music: off" ("♪ Müzik: açık" / "♪ Müzik: kapalı"). It uses the same key as before (`hub:small:sound`) and still covers the notes and the buzz. Check: `phone.mjs small` runs 'small music'. Not yet heard by a person on a phone.

## 2026-12-02: no streak on the home; tonight's three are kept

- The home no longer shows a streak: no "N nights in a row", no "Best", no "Come back tomorrow to make it N" on the
  result card, and no count on the share text or picture (both languages). The rule is the owner's "social play yes,
  compulsion loops no: gentle streaks, no loss-aversion copy" (docs/community.md), applied here as /today/ already
  applies it. `hub:c:streak` is still written in its old format; only the `night-done` lab event reads `run`.
- Tonight's three are written to a new key, `hub:small:three` `{ day, three }`, when the first stop is opened, and read
  back that day. A catalogue update the same day no longer swaps a game the player already opened; a kept game that
  has left the catalogue gives way to the new draw for its kind. Check: `phone.mjs small` (both engines).

## 2026-12-02: four experiments join (twenty-two to twenty-six), and a runbook

The owner, 2026-12-02: "The 2 advisors is missing an image, a hook, and who knows what else on the small games page. Do
a run book to make sure we do all the updates and edits whenever making a change to the list of small games." And: "All
3 experiments are nice and should be graduated, though they need polish."

- **Two Advisors** had joined `SMALL` that morning (#689) with its catalogue line only: its card had no drawing, no
  moving preview and no hook, and its mark never left New. It now has all of them.
- **Body Defence, Know Each Other and Intern to CEO** moved from `EXPERIMENTS` (now empty) to `SMALL`, at the same
  addresses. Their own folders were not touched (other builders had them open); their NOTES still say "experiment".
- **The runbook**: `docs/runbooks/small-games.md`, every file and field a game in the list needs, for adding,
  removing, renaming and moving one. **The test**: `scripts/small-catalog.test.mjs` now fails for a `SMALL` entry with
  no hook (en and tr), no still, no moving preview, a preview that throws, no progress reader that sees a played save,
  a save key its game does not write, no README link, no testers' list entry (top-level games), or a place on another
  list. On main before this change it failed for Two Advisors on the hook, the still, the preview, the reader and the
  README.
- **Kinds.** Think: Two Advisors (#689), Body Defence (one level of eight waves, with choices of kind, niche and when to
  signal). Warm up: Know Each Other (ten questions, about five minutes). Wind down: Intern to CEO (sim.js has no lost
  run: a failed test only leaves the gauge where it was). Know Each Other is `same-phone`, so it also shows in Play together. Now 9 quick, 12 think, 5 calm.
- **Times** (assumed from each game's design notes, not timed with people): Two Advisors 8 min a round (a sixteen-day
  season), Body Defence 8 (DESIGN.md: 5 to 10 minutes a run), Know Each Other 5 (DESIGN.md: 4 to 7), Intern to CEO 20
  (NOTES.md: the sensible bot finishes in about 21 minutes; it is one run, not a level).
- **Previews** (`arrivals.js`), drawn from screenshots of each game at 390 x 844 on main that day: the card of the day
  dragged to the warm light and a tree growing in the village; a pool of eater cells opened in a niche, a bacterium
  eaten, the protein drop carried home; a secret answer, the card turning as the phone changes hands, the same answer
  guessed and both bubbles jumping; the contact gauge slid to its mark, the lamp lit, the first light rising to a planet.
- **Picks change** again with a longer list. The home's check day moved from 2029-04-24 to 2064-01-10, the first day
  after 2026-11-24 with the same pick (Podwire) and three (Pour, Night Sand, Thankful Garden).

### Progress of the four (read 2026-12-02 on main)

None has `of`: the card says Played once the score is above 0, Finished where the game says so.

| Game | Why no `of` | What `marks.js` counts (save key) | Finished |
| --- | --- | --- | --- |
| Two Advisors | a village is eight seasons, then a new village starts the season save over | `advisors:prefs` `seasons` (every season finished, any village), or the seasons begun in `advisors:season:v3` (else `v2`, `v1`) less one | never shown: telling whether the last season is done needs a replay of the sim |
| Body Defence | one level of eight waves | `defence:prefs` `runs` (runs ended, won or lost); `defence:run:v1` is the run in progress and is not read | `defence:prefs` `wins` above 0 |
| Know Each Other | ten questions, nothing to reach | `pair:prefs` `games` (games played to the end) | never |
| Intern to CEO | one run of seven chapters; a new run replaces the save, and `GOAL` is not exported | `intern:run:v3` `state.stage` (0..6), plus 1 when `state.done`; the earlier keys `intern:run:v2`, then `intern:run:v1`, only while every newer key is absent (2026-12-03) | `state.done` |

### Not verified

- How the four previews read to a person; only headless WebKit and Chromium drew them.
- Whether the three builders working on Body Defence, Know Each Other and Intern to CEO that day change a save key or
  the look; the test fails on a key that leaves the game's code, not on a changed look.

## Stable picks (2026-12-03)

Owner, 2026-12-03: "we need to respect the players more. Like not changing the daily selection and data when adding new games, not changing the order of games or dailies." PR 725 had added four games the day before, and the old draw (an index over the whole list) moved every day's pick and three, past days included.

- **Join days** (`JOINED` in `catalog.js`, from git history): the first twelve 2026-11-24 (the draft homes, same seeds), the ten from the experiments page 2026-11-29 (merged 06:15 UTC), Two Advisors 2026-12-02 (merged 08:17 UTC), Body Defence, Know Each Other and Intern to CEO 2026-12-03 (merged 23:03 UTC on 2026-12-02, deployed 23:06).
- **Before 2026-12-07** the old draw runs over `LEGACY` in `marks.js`, a frozen copy of the catalogue with each game from its join day. It gives what players saw from 2026-11-29 on (a day under one catalogue) and keeps 2026-12-03 to 2026-12-06 as main draws them now, so this change moves no day already under way if it ships by 2026-12-06. If it ships later, those days were drawn by main over 26 games, which is what `LEGACY` gives too, unless another game was added meanwhile.
- **2026-12-02 cannot be one answer:** three catalogues were live that UTC day (by merge times: 22 games until about 08:17, 23 until about 23:06, 26 after). `LEGACY` keeps the 23-game draw (Thumb Duel; Podwire, Two Advisors, Saltplate), live longest. 2026-11-29 had twelve games until 06:15 and 22 after; the 22-game draw is kept.
- **From 2026-12-07** each eligible game gets `seeded('pocket ' + day + ' ' + slug)()`, lowest wins the pick; each of tonight's stops is the lowest `seeded('tonight ' + day + ' ' + slug)()` of its kind, the pick left out. Over a year each game is the pick 9 to 20 times (26 games), and the same pick two days running 15 times (14 expected).
- **Invariant** (`scripts/stable-picks.test.mjs`): appending a game changes no day before its join day (or 2026-12-07); on a later day the pick is the old one or the new game, and each stop is the old one, the new game, or (only when the new game took the pick) the old pick in its own kind's stop. The test also pins 2026-11-24 to 2026-12-06 and the order of `SMALL`, `MAIN`, `DAILIES`, lab-ai `DAILY` and `CLUB_GAMES`. On main before this change the append test fails (a calm game joining 2027-03-01 changed the pick of 2026-11-21).
- **The check day** in `pages.mjs` is back to 2026-11-24 for good; the runbook's finder script is gone.
- **Not changed:** the per-game dailies draw their content from lists inside each game (Night Bells' `DAILY_IDEAS`, Pour's `TARGETS`, Harvest's `SHAPES`, Flock's `LEVELS` and `LIMIT_LEVEL`, Face Shift's `DAILY_MODS`, Saltplate's `DAILY_POOL`, Carbon Cabinet's `PLATES`, Podwire's plates, Splitlight's `FAMILIES`, Fix-It's `KINDS`, Sling's campaign size; Alibi indexes fixed case numbers, so only a reorder moves it). Adding a game to the home never moves them, but adding content to one of those lists does. AGENTS.md now says to put such additions behind a `*_FROM` date. Done 2026-12-03 (section "Stable dailies" below). Read in the code on 2026-12-03: Night Bells, Pour, Harvest, Flock, Face Shift, Saltplate, Carbon Cabinet, Podwire, Splitlight, Fix-It, Alibi; Sling's from an audit only. An audit found that only Pitch and Ring pin their daily output in a test (not checked game by game).

## Stable dailies (2026-12-03)

The per-game dailies left by "Stable picks" now draw only from the content they had on their day (`kit/daily.js`). Night Bells, Pour, Harvest, Flock, Face Shift, Saltplate, Carbon Cabinet, Podwire, Splitlight, Fix-It and Sling each keep a dated count of the list or range their daily uses; with the counts set to today's lengths, every day from 2026-11-20 to 2027-12-31 draws exactly what main drew (a byte-for-byte comparison of every daily's output before and after). So there is no cutover: new content enters from its own step's date. The generator dailies (Lantern, Sling's garden, Grapevine, Borrowed Time, Ducklings, Ring, Pitch, Vine, Alibi, Night Channels, Thankful) are pinned on days players saw.

- **Days that had already changed** (main's code then and now, compared from git history): Fix-It's daily customers on days before 2026-12-02 13:03 UTC (sim changes that day), Flock's daily runs before 2026-12-02 (sim changes; the evening number did not change), Harvest's daily field before 2026-11-30 (the rebuild of 2026-11-29), Ducklings' pond on days up to 2026-11-26 and on 2026-11-28 and 11-29, Ring's meadow on 2026-11-25 and 11-26. The comparison hashes each game's whole starting state, so a field added later counts as a change; whether play itself differed was not checked game by game. These came from game changes, not from list growth, and were not reverted: players have seen the new versions since.
- **Not a shared daily:** Kitchen's special (the save's own day, seeded by the clock), Lantern race's offline round, /today/ (it reads saves and lists `DAILIES` in a fixed order, pinned by the order test).

## 2026-12-04 — two games move to the root

The owner said, “I think it's time to move both to root, they were never short or small to begin with.” Body Defense leaves Think (8 minutes per round, an estimate). Intern to CEO leaves Calm (25 minutes per round, the card's estimate). The deck has 24 games. Both games keep their addresses. Their game checks still use the read-only progress readers.

The eligible cutover is 2026-12-04 UTC. Follow Me remains the pick, and Harvest Morning, Paper Pitch and Thankful Garden remain tonight's three. The frozen catalogue preserves the pinned draws through December 6. From December 7, on days that would have drawn either game, the ranked draw uses the remaining games. The dates below are the only changes in 2026. The same comparison found 124 affected days through 2027-12-31. If release slips, check the actual UTC release day before cutting over.

| UTC day | Slot | Next-ranked game |
| --- | --- | --- |
| December 8 | Pick | Paper Pitch |
| December 15 | Pick | Face Shift |
| December 20 | Calm | Seed Sling |
| December 23 | Pick | Fix-It Stall |
| December 24 | Calm | Thankful Garden |
| December 27 | Calm | Seed Sling |
| December 29 | Calm | Carbon Cabinet |

The 390 px small-page layout and deck still need a browser check.

## 2026-12-25 — Bucket Line joins

The owner, 2026-12-23, after finishing its fifteen fires: "Declutter and dedupe. Polish further, then we can promote to pocket". It leaves the experiments page and keeps `/bucketline/`, its slug, saves and lab record.

- **Kind:** Think. Fifteen fires, one player, no clock.
- **Progress:** `bucketline:brigade` `fires`, a key per fire won. A win that met no goal is an empty list and still counts, as in Night Flock. The dry season and the daily fire do not count toward the fifteen.
- **Way back:** the game now uses `home()` instead of `hubLink()`, so it links back to Pocket when opened from there and reports its results.
- **Picks:** it can be drawn from its join day, so no earlier day changes. Its daily fire is not on `/today/`; nobody asked for that.

## 2026-12-23 — three games move to the main page

The owner chose Two Advisors, Know Each Other and Thankful Garden for the main page. All three keep their addresses (Thankful Garden stays at `/small/thankful/`), saves, sign, marks and badge progress.

They moved from `SMALL` to `LEFT` in `catalog.js`, each with `left: '2026-12-26'`. Before that UTC day `marks.js` still draws them, so December 24 and 25 keep Thankful Garden as a stop. None of the three is drawn on December 26, so no day under way changes. The first changed day is December 27. From then on, a day that would have drawn one of them takes the next-ranked game (172 of the 407 days from 2026-11-20 to 2027-12-31).

| UTC day | Slot | Was | Next-ranked game |
| --- | --- | --- | --- |
| December 27 | Pick | Know Each Other | Saltplate |
| December 28 | Calm | Thankful Garden | Saltplate |
| December 30 | Quick | Know Each Other | Pour |
| January 1 | Quick | Know Each Other | Thumb Duel |
| January 2 | Quick | Know Each Other | Harvest Morning |

Fix-It Stall leaves on the same day (owner, 2026-12-23: "Delete fix it stall"). It was December 23's pick, and December 24 and 25 draw it too, so `/fixit/` stays up through December 25. On December 26 it moved to `archive/experiments/fixit/` and the address redirects to `/small/`; its hook, still, preview, icon and `P` reader stay, since past days still draw it and badges still count its save. The deck has 20 games. Later days that would have drawn it (January 2, 4, 5 and 7 first) take the next-ranked game.

"Full pockets" counts a game that left Pocket, so nobody's count goes down. The phone grid takes even rows (`--cols` in `main.js`): 20 games are rows of seven, 22 to 24 are rows of eight.
