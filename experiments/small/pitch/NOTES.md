# Paper Pitch

A small game at `/small/pitch/` (built 2026-11-24 at `/lab/pitch/`, moved 2026-11-25; the old address redirects). Paper soccer, as described at https://en.wikipedia.org/wiki/Paper_soccer (read 2026-11-24).

## Rules used

- Points on a grid 8 squares wide and 10 tall. Each short side has a goal 2 wide and 1 deep, centred. The ball starts on the centre point.
- A move draws a line from the ball to an orthogonally or diagonally adjacent point. A line cannot be drawn twice. The boundary counts as drawn lines. Lines may cross.
- If the ball lands on a point that any line already touches (boundary included), the same player moves again. The turn ends on a point with no lines.
- A ball in a goal wins for that goal's attacker, so an own goal counts for the opponent. A player whose ball has no legal move loses (Wikipedia allows a draw or a loss; the brief chose the loss).
- Our goal-mouth choices: the two goal-line segments inside the mouth are open; the ball scores on any of the three points at the back; it may enter only from a point in the mouth (a diagonal from beside a post would cut the corner; the first build allowed it and a screenshot caught it); the posts bounce, the centre of the mouth does not.
- Player 0 (blue, bottom) attacks the top goal. Player 1 (red: the bot or the second player) attacks the bottom goal. A match is first to two goals, a fresh sheet per goal, kick-off alternating.

## What is in the game

- **Matches against the bot ladder.** Eight levels (`rungTurn`, `MIX` in `sim.js`): level 1 is Easy (random, avoids instant losses), levels 2 to 6 play Medium's turn on 20, 32, 45, 60, 80% of turns and Easy's otherwise, level 7 is Medium (best whole turn by distance to goal, 3000-node cap), level 8 is Hard (one reply look-ahead over the 14 best turn ends). A win climbs one level; the second loss in a row steps down one. The first match is on 6 x 8 against level 1.
- **Today's pitch.** `daily(date)`: seeded self-play on 8 x 10 until blue can score in one turn with a shortest chain of 3 to 7. Three attempts; an attempt counts on its first line. `?date=YYYY-MM-DD` picks a date for testing. A finished day reopens on its card.
- **Puzzle book.** 18 one-turn puzzles (`puzzles.js`, made by `puzzles-make.mjs`, checked by `puzzles-rules.mjs`), one named idea each. Two open at the start; solving opens the next. Every third miss draws the answer in dashed pencil.
- **Two on one phone**, and **a friend by link** (`kit/room.js`, the lab-ai `Table`): both phones apply each segment when it comes back from the table; the move log rebuilds the sheet after a reload. Friend matches leave the ladder, daily and boards alone.
- **The drawing.** Everything is drawn in code on squared paper. The end card shows the finished sheet as a picture with a result line; Save picture goes through `kit/share.js`.
- **Languages.** English and Turkish in `words.js` (same keys and `{variables}`); Turkish title "Kâğıt Futbolu". The Turkish was written by an AI and has not been read by a native speaker.

## Saves and recording

- `pitch:v1` `{ played, level, lossStreak, wins, sound, daily: { date: { used, solved, path } }, name }`: format fixed. `level` (0 to 2) is still written as the nearest old level.
- `pitch:more` `{ rung, book: { id: { tries, solved, at } } }` (2026-11-24). A save with no `pitch:more` starts on the rung of its old level.
- `pitch:hint` (kit hint seen). Two tabs merge what the other wrote (`store`, `storeMore`).
- Recording under `pitch` through `kit/lab.js`: one run per match, daily, puzzle or table match; events `goal`, `table-joined`, `puzzle-solved`, `daily-finished`, `share`. Names, table codes and links are never sent.

## History, compressed

- 2026-11-24 "Good but improve": the ladder replaced three levels (a goalward player with 25% random segments wins 99 83 72 48 30 6 0 0 % on levels 1 to 8); goal burst, own-goal and stuck sounds; faded setup ink; "again!" on a bounce; a ring on a missed tap; ink drawn one segment at a time (frames 19 ms to 3 ms); the puzzle book; share lines; small-games home wiring.
- 2026-11-25: `fx()` from `kit/fx.js`; notice and links follow the language.
- 2026-11-26: the goal to attack is tinted; first-match chevrons and "score here"; bounce chains ring higher and count ("again ×2!"); vibration on Android.
- 2026-12-07 review fixes: another tab's save is merged; a tap on a blocked point is a miss, never the legal point beside it; the daily goal is saved when the sim accepts it; a table link opens the friend card first.
- 2026-12-14: an arrow picks the legal point most that way on screen; the same arrow again steps to the next.
- 2026-12-22 (PR 1054): keys card no longer covers the pill; "Goal!" leaves the accessibility tree; puzzle 1 says "No ink, no bounce".

## Checks

- `node bots.mjs`: rules against an oracle with its own geometry (2000 random games), parity digests with the first build, bot order (Medium beats Easy, Hard beats Medium, 200/200 each), 60 dailies, the ladder claim, the book claims. `--mutate`, `--mutate=ladder`, `--mutate=puzzles` each must fail.
- `check.mjs [webkit|chromium]` (Playwright): first match by taps, pause, save after reload, drag, two-player, daily miss then the solver's chain, finished daily, small sizes (lost match to Hard, third daily miss), recording, small-games home at 320 x 568, friend table, Turkish pass, keys.
- `link-check.mjs`: two phones at one table through the real `Table` class with stand-ins for the platform.
- `kit/check/phone.mjs`: `small/pitch` and `hint small/pitch`.

## 2026-12-22 — full-treatment round

### What the player decides, and what makes it matter

| The player decides | What the game does to make it matter |
|---|---|
| Which of up to 8 points to draw to | A point with ink gives another move; clean paper hands the pencil over |
| Whether to end the turn here or bounce on | A long chain can score in one turn, or strand the ball where the reply scores |
| Where to leave the ball for the opponent | The bot's best whole turn starts from there; from level 5 up a careless end loses the sheet |
| Which ink to add to the sheet | Every line is a future bounce for both sides, and a used line is closed for good |

### The five weakest things (played 2026-12-22, Chromium, 390 x 844 and 360 x 740, before any change)

| # | Weak thing | Seen or inferred |
|---|---|---|
| 1 | **A dense sheet cannot be read.** At level 8 a sheet ran to 188 lines; nothing marks the bot's last turn, so after a chain of up to 23 bot lines (5.8 s of watching at 250 ms a line) the player cannot tell where the ball came from. "again!" washes out over ink | Seen in the browser (level 8, segments 92 and 188); the 23 is from Node |
| 2 | **Refusals are silent or vague.** A tap on the ball does nothing. A tap on a point whose line is used gives the same ring as a tap in empty space. Enter with no ring, and an arrow with no point that way, do nothing. In a puzzle a miss says only "Not this time" (puzzle 1 excepted). The canvas tells a screen reader nothing about the chosen direction, a bounce or the turn (lab-v1s8) | Tap cases seen in the browser; keys and screen reader read from code |
| 3 | **The cards say little, and one hides the goal.** The card between sheets sits over the bottom goal, which is where the bot scores, and says "First to two goals wins" every time. The end card has no account of the match and no sign of where the player stands on the eight levels. On the 4 x 6 puzzle's picture "Puzzle 9" and "Solved, try 2" overlap | Seen in the browser (`before-r7-hard-between-1.png`, `before-360x740-puzzle9-card.png`) |
| 4 | **The middle of the ladder has nothing to teach defence.** The book teaches only scoring. The goalward model's win rate falls 72, 48, 30, 6% over levels 3 to 6 because it never defends, and the game never shows what defending is. Puzzles 1 to 4 fall to one post-bounce trick (owner question open; the set and order stay) | Ladder numbers from `bots.mjs`; the one trick from bead lab-2c79 |
| 5 | **Little reason to come back once the book is done.** 18/18 says "Book finished!" and stops. A solved puzzle has nothing left. Level 8 beat every modelled player but Hard itself (0% for the naive and the Medium model), so the top is a wall, and each match is on the same 8 x 10 sheet | Book end seen in the browser; level 8 from Node (`len.mjs` in the round's scratch folder) |

Also seen: the menu says "Easy bot" where the HUD says "Level 1 bot"; the daily on 2026-12-20 had a 3-line answer (37 of 60 measured days do); canvas effects ignore reduced motion. The brief asked whether "the three twists" are real choices: they are the drawing, wordless learning and the daily, which are features, not choices; the choices are in the table above.
