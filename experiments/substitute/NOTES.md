# The Substitute

Version 3 (2026-12-23) is the game at `/substitute/`: a path of puzzles and matches, coached by touching the pitch. The
first season (versions 1 and 2) is unchanged at `/substitute/classic.html`; its record is the second half of this file.
The five players are Human Framework (HF) people in both.

## Version 3: files

| What | Files | Its own check |
| --- | --- | --- |
| Rules, people, answers, bots, solver | `v3.js` `v3-people.js` `v3-answers.js` `v3-bots.js` `v3-solve.js`, written up in `V3.md` | `v3.check.mjs`, `v3-play.mjs` |
| Steps, who joins where, hearts between matches, your moment, the daily | `path.js` (pure) | `path.check.mjs` |
| The pitch, every touch on it, sound, 3D, and the drawn pitch where there is no WebGL | `touch.js` `touch.css` `touch-words.js` `v3-sound.js` `v3-stage.js` `v3-flat.js` | `joined-check.mjs` (touches, not the 3D picture) |
| The positions of the moments page | `moments.js` | `moments.check.mjs` |
| Every other screen, the save, the record | `index.html` `coach.js` `coach.css` `coach-words.js` `coach-figures.js` `save.js` | `coach-check.mjs` (about 55 s, and 45 s for `joined-check.mjs`) |

- `SCENE='F2|moments' node coach-check.mjs` runs the scenes with such a name alone, without `joined-check.mjs`.
- `coach-check.mjs` runs the real `coach.js`, `save.js`, `path.js` and rules in Node on `page-stub.mjs`, with a stand-in
  for the pitch (`coach-stub.mjs`). It has no layout and no touches on the pitch. At its end it runs `joined-check.mjs`: the real `touch.js` under the real
  `coach.js`, orders given by pointer events on the drawn pitch without WebGL (first puzzles, a match with a reload, a change, a
  refusal, a lost puzzle, your moment in both languages). Neither sees the 3D picture, the film or the layout. `page-check.mjs` does the same for
  `main.js` and `classic.html`. `check.mjs` (nightly) runs both at its end. `v3.check.mjs`, `path.check.mjs` and `moments.check.mjs` are in the nightly list too, in their short form; `CHECK_ALL=1` is by hand. Run all three after a change of `v3.js`, the first two with `CHECK_ALL=1` on a hosted runner (4 and 16 minutes).
- `?auto=1` shows a match won by the careful coach, without sound, save or record, and sets `body[data-auto=won]`.
  It opens the positions one after another. It does not press the pitch.

## Version 3: rules 6 (2026-12-24)

The engine, the content, the page and the checks are at rules 6. What the page has to show, with fields and texts, stands in `V3.md` ("For the page").

- The shot on arrival is an orange arrow from the square the ball reaches to our goal, never red like a run or a pass. It is drawn open for the arrow he takes now, thinner for the other one, and grey up to the player who shuts it.
- An order without the stamina for it is pale (`cannot()` in `v3.js`). A touch on it says why and marks the bench.
- A change costs no heart. When nothing can stop a goal of theirs in the play after the chosen orders, the forecast says so in a second sentence (`doomed()` in `touch.js`), with what still helps now (`escape()`). It is asked in pieces of at most 5 ms between touches, and is true for every order and every change. With the processor slowed 4 times in Chromium: 0.2 ms in the middle, 3.3 ms at most.
- Somebody with progress from the old rules reads one notice above the path (`met` holds `rules6`). Any other page or its button ends it. A new player gets the mark with the first game and never sees it. It names 4.3 and 5.2 as the lessons that show the new rules, not as new lessons: rules 5 had both, with the same ids and titles. Whoever solved one of the ten moments that were replaced reads why the number is lower.
- `settled()` in `path.js` yields before every change, every new set of arrows and after 16 plays. In one long position, with the processor slowed 4 times in Chromium: the longest task 286 ms before and 63 ms now, tasks over 50 ms 106 to 122 before and 3 to 5 now. The search takes 23 to 26 s there instead of 17 s.
- Left out: a button that passes plays in which nothing can be decided. In 720 plays with mixed orders that nobody refuses (12 seeds, each opponent) 381 had no order clearly better than standing still, but in every one of them some order led to another position. So such a button would skip decisions.
- What changed: stamina comes back only on the bench, and there is less of it (two, Ela four). Everybody but Sunday kicks off. Foxes, Mirrors and Crown shoot in the play in which the ball arrives. Each opponent has a preference with the ball. After a match not won the next try starts one step kinder.
- Why: a first-time player had won six of six with one player walking alone. On any kick-offs that player's way now wins 1 to 7% from the Hounds on (before, 23 to 33% at the three measured), and the coach who never changes anybody loses 38 to 57 points against the one who does (before, none).
- Decided on the way: two stamina for all from the first match, and not an exception at one opponent; the Bus kicks off, too, otherwise standing still is too good there; the Mirrors, n2, n4 and n5 start 0-0, because a goal down was a near wall (careful 56, 22, 43, 33).
- A finding that waits for people: more plays in which nothing changes the board at once (careful coach 11 to 40%, before 3 to 17%). Some of it is sparing stamina. Whether it feels like waiting, only a player can say.
- `path.check.mjs` deals its parts out to up to four processes (`PARTS=1` does all in one). On a hosted runner the short form takes 5 to 10 minutes (22 before) and `CHECK_ALL=1` 32 to 54, `v3.check.mjs` 8 to 10. With `CHECK_ALL=1` give `v3.check.mjs` one opponent at a time (`TEAM=0` to `5`): `TEAM=0` also does the long form of everything before the matches. `scripts/nightly-checks.mjs` stops a check after 600 s unless its line allows more; their lines allow 2400 and 1500 s.
- Figures, reasons, what lost and three matches by hand: `V3.md`.

## Version 3: how the page works

- One button on top of the path always says the next thing. A new player is on the first puzzle after one press.
- The people on the path are drawings (SVG, `coach-figures.js`), not a second 3D pitch: one 3D picture at a time on a
  phone, and the path still shows without WebGL. The next person to join stands there with "joins here"; later ones are shapes.
- The six chapters are always listed. The seventh ("Once more") is listed once it is open.
- Before a match: the three who start (the last line-up is kept), and who has to start. The figures and the score of the kick-off stand above it. Each player has one line: what he or she can do
  and the limit that matters now (Umut's changes with his hearts and his gift). The facts of the match stand over the button. A match without a choice (`m1`, `n6`) has the same page without the question, so its plays and score stand there too. What the page says a player can do comes from `met` of the match itself, not from what was learned later.
- The kick-off of a step is drawn once, when the step opens, and kept until the step is over (`seeds` in the save). A reload before the first play
  or another choice of who starts does not deal another one. After a loss the kept one is deleted and another is drawn at random: the same opening comes back 1 time in 12. "Start a new match" on the pause card deals another one too, without a failed try.
- Somebody new gets a card once (`met` in the save): a chapter with its captain, a player with what he or she can do. Who joins after a puzzle stands on the
  card of that puzzle; everybody else comes before the step opens. A save older than this list counts all it has open as met.
- A match that cannot be won any more goes on. Until 2026-12-24 a page stopped it, also at 0-0 after two plays, and two players in a row disliked that. Now the line above the pitch says it once (`tellLost()` in `coach.js`, `news()` in `touch.js`), with the reason: "Since play 4 this match cannot be won any more", or how few plays are left. It does not say "decided": the end card names the play that cost the goal, which can be another one.
  The play is found by asking backwards from which position a win was still possible (`winnable()` in `path.js`); without a proof the line names no play. "Try again" in the line counts one try not won, as the button on the old page did. After a reload the line is there again. It goes with the next play once it stood there for a second, and warnings and orders come before it: who is giving orders when the proof arrives reads it after that play. Today's match has the line without the button.
- When `settled()` proves a win, or standing still to the end wins ("You can finish now"), a page says so once for each match ("You can no longer be caught") and offers Finish: after the film, not while orders are being given, not with one play left. "Finish the match now" stands on the pause card in both cases.
  A won match is finished as if everybody stood still in the plays left (`stillWon`): score, hearts, trophies and marks are those of playing on that way, and the page says the score before. "Your moment" is searched in the plays that were really played:
  the goals the holds let in would make false "moments". A lost one keeps the position as it is. Standing still can stop being enough after another play, so the pause card asks again each time.
- Somebody who comes on and shoots in the same play has his own film and sound, up to 0.6 s longer (`v3-stage.js`, `v3-flat.js`). The rule that he may is unchanged.
- The ghost of their keeper has an explanation of its own (`touch-words.js`): towards the ball, the middle, or our player furthest up without the ball. When all of those are on row 1 it says that he goes towards the ball (`guardBall`).
- The page of a moment says where it comes from: "play 5, 0 : 1" (`findWas`).
- The pitch stops drawing on every other page (`stop()` and `go()` of `touch.js`).
- Squares are named by column K, L, M, N and row 1 to 5. A and B are the two ways of the opponent with the ball, so no column has those letters.
- A pass that fails as things stand can be ordered. Its button says what is missing ("Efe must stand in line"), the forecast shows it failing, and it counts once the other order is given.
- An order that somebody refuses holds Play: the strip asks, and Play does nothing until the player takes one of the answers. A drag onto a square where a team-mate stands asks too ("Pass to Efe", "Choose another move"): nobody walks onto a team-mate's square, also not when he is leaving it.
- A green place after a step means a shot that can and will be taken in the next play. `effect()` of `v3.js` calls it 'open' only with a play left and a shot the player does not refuse; otherwise the place is plain (`v3.check.mjs`, `joined-check.mjs`).
- Hearts: "♥2" is how many somebody has. One heart won or lost is written "one heart" or ♥+1 and ♥−1, so that "♥1" never means both.
- The card at the end and the card for a match that is safely won come by themselves where the pitch was. A click of a finger in their first 500 ms is ignored (`LATE` in `coach.js`), otherwise a touch on "Finished" pressed a button of the card. A keyboard counts at once.
- "Back one play" is hidden once the button says "Finished". It keeps its place.
- "Back one play": `touch.js` reads the earlier states at every `open()`, from `view.history` or else from `opts.history`, and uses them only when the last of them is one play before the state it opens. So it works after a reload.
- A moment and any other part of a match counts its own plays: `view.from` is the play it starts at ("Play 1 of 2").
- Texts for the strip above the pitch fit two lines at 360 wide in both languages (measured 2026-12-23 for every text in `path.js`); a result may need three small lines. The forecast wraps in two lines and has a fixed height, so Play never moves (measured 2026-12-24 in Chromium at 320, 360 and 390, both languages, 3D and drawn). A long line above the pitch grows down over the crowd, never over the score.
- A goal of theirs stands on Play: red with "They score" for this play, orange with "Shot risk" for the next (`warn()` in `touch.js`), also after a goal of ours when the restart allows it. With two on the bench Play is 96 px wide, so these words may have 13 letters at most (measured in every match and moment at 320, 360 and 390, both languages). Compared with a sign on our goal and a red forecast strip: the button is what the finger goes to, and it covers nothing.
- Names and job words are placed by `setLabels()` where they cover least of the heads, numbers and other labels. The words are text on the page, not painted on the grass. A job word without any room is left out; a touch on that opponent says it with its meaning.
- A drag that gives a player the order he has already says so. A finger takes the figure whose visible part is under it (`touched()` in `v3-flat.js`, `pick()` in `v3-stage.js`): the front one of two that overlap. On the edge of a name it takes that name only when no figure is there.
- The end card with three or more lines of news makes its picture and those lines smaller on a screen up to 700 px high, so every button fits at 320x640 (measured for every match of the path, both languages).
- When the 3D picture is lost and is not back after two seconds in sight, `toDrawn()` in `touch.js` puts the drawn pitch in its place until the page is loaded again: same position, same orders; a film that runs ends and its play counts once.
- "Speed of a play": `touch.js` reads the setting at every film and gives `play(list, pace)` 1.7 for Quick. Sounds hang on the film's steps, so they keep in step. What is written stays as long as in Calm.
- A key or a second finger during a touch ends that touch (`deaf()`): its release gives no order.
- The sentence of a moment (`win`) names people. It is shown only for the plays of `line`; another solution gets a general sentence (`foundWord()` in `coach.js`).
- Without WebGL `stage()` gives null and `flatStage()` of `v3-flat.js` draws the same view from above in SVG: the same marks, arrows, ghosts, films and sounds, behind the same
  functions. A new kind of mark, arrow or film in `v3-stage.js` needs its drawing there too; two scenes of `joined-check.mjs` list them. To see it, start Chromium with `--disable-webgl --disable-webgl2`; with `--disable-gpu` as well, the headless one draws no frames.
- After a win, one talk, on a page of its own before the next match. Players speak (`talks()` in `path.js`); the answer is the talk, and the rest of what
  the player says comes after it, with what is different now (rows 3 and higher, passes again, or runs also after one lost ball). No answer differs between ♥1, ♥2 and ♥3 but Umut's row: a heart is one more lost ball before the player refuses to run. "No talk now" keeps the talk for later.
- A match not won names one play (`turning()`): where the ball was lost before the last goal against. With no goal against: the last open shot not taken (only one the player would have taken), else how
  often we had the ball after our last goal, or in the whole match when we have none. It uses the words the pitch uses. A daily adds where to read this before pressing Play.
- A match won names the play that put us ahead for good and what opened the way (`beaten()`): who passed, where the scorer had gone, whose ball it had been.
- Two kinds of marks on the pitch: opponents are 1, 2, 3 (over the head), the ways of the one with the ball are A and B. The
  number of an opponent about to take the ball turns red and shows the direction.
- A lost puzzle says what the last play brought. It offers "Back one play" first ("Back 2 plays" when `backBy()` of `touch.js` says that only the earlier position can still be solved). A hint comes after two failed tries, "Go on without it" after three.
- A match may offer "Your moment", also a won one (then its button stands above "Next", and its place stays empty when nothing is found, so no button moves). On the path it is coral while the match is still to be won, and a quiet button under the others, as an extra, once it is won. The page promises a heart only when one can still be given. It waits on the path until it is solved, passed over or the match is won. Solving it gives one
  heart to a player you choose, once for each match. The heart of a solved moment waits in `owed` of the save, with a button of its own on the path (`giftGo`), and never blocks the next match's moment. Nobody with three hearts can be picked; when all have three the page says so.
  A match that ended before the search was over is kept in `look`, and the search goes on after a reload. `path.js` offers none when no position is hard enough.
  The search runs in slices of 8 ms a frame. The card shows at once; its first button is shut until the search is over, and no other button moves. It goes on when the card is left.
  An unfinished try at it belongs to that moment (`of` on the run) and goes when the moment goes. Before this, it opened in place of the next match's moment.
- Moments (page `moments`, positions in `moments.js`, six for each opponent): an opponent's six open when that match is won (a match cannot be passed over). One that needs a change opens after drill 4.3, which teaches changes (`needsChange`, `findReady` in `coach.js`); its row says so.
  Reached from the path, from the opponent's chapter page and from the card after one. "Next" is the first not solved, of the same opponent if there is one. They give no heart. Slot `find:<id>`, kind `find`.
  `moments.js` is loaded with a guarded `import()`: without it the page works and does not mention them. Hints as for a puzzle: from the third try on, or from the button on the card after two that failed.
- "How it works" is three pages (a play; passes and players; the bench and their shots): as one it did not fit a phone 640 px high.
- The daily opens after chapter 4, for anybody with a save of the first season, and for anybody who comes by `?daily`. The last two get one line that offers the drills, and a button to them on the card of the daily.
  Version 3's days start 2026-12-30 (2026-12-27 until 2026-12-24: rules may still change before anybody has played one; the table moved with the date). Until then the button is shut, says that date and does nothing (it once opened the first
  season, and a player took that for lost progress). The date comes from `path.daily()`.
- A daily keeps its day: played again it is the same day, the shared link carries it (`?daily=2026-12-30`), and yesterday's unfinished match has its own button. A day that has not come, or is before the first, counts as today. The link opens its day for everybody, played before or not; the first result stays.
- `?daily` shows the path with today's match marked. It does not start it: the recording notice has to be seen first.
- A daily's first result stays. `won` on the day says that it was won at some try. The trophy for three days reads its own list `won` (three days at most), so it does not depend on days that are dropped. `days` keeps marks for the last 60 days and only goals and outcome for 2000.
- Trophies: one for each opponent, one for all six again, and eight more (`CUPS` in `save.js`; earned in `earned()` in `coach.js`). "Nobody refuses": the pitch never plays an order somebody refuses, so the moves cannot tell. The refusals shown in a match are kept on the run (`no`, 'player.cause') at once, and one is enough to lose the trophy. One shown before the first play is kept in `no` of the save, by slot, until the run is stored. Trophies are counted inside the change that ends the run, with the refusals of both tabs.

## Version 3: the save (`substitute:path`)

- `{ v:1, p, open, over, moment, days, cups, found, lineup, seeds, met, owed, look, won, no, by }`. `clean()` rebuilds the save from a fixed list, so a new field goes into `fresh()` and `clean()`. `found`: ids of solved moments, only ever added to; ids this version does not know stay. `p` is `path.js` progress. `open` holds matches and puzzles in
  progress by slot (`step:<id>`, `daily:<day>`, `moment`, `find:<id>`): the whole first state `from`, every play since, and `now`, the state after them. A reload computes
  the state again and compares it with `now`. If today's rules lead elsewhere, or the run was begun by another rules version (`RULES` of `v3.js`), the page says so and the step starts again without a failed try.
- Saved when Play is pressed, before the film. Orders given but not played are lost on a reload. The last play, the end of the run and what it brings are one write (`close`).
- Every change is a function of the whole save (`update`). The tab keeps its changes for 10 s, numbered in `by`, looks again 60 and 700 ms after each write (under `navigator.locks` where there is one), and makes again
  what another tab wrote over. A change must therefore take no time and no chance and must do nothing the second time. Gap: a tab closed within those 60 ms after being written over cannot repair it.
- `send` on a run: every play was made with recording on. One play without it, and nothing of that run is sent, also after a reload.
- Two tabs: every change reads the key again first. A tab that is behind in the same match writes nothing and takes over
  what the other tab played (`rev`). A second kick-off of the same step takes over the first one. A match finished in one tab does not come back in another (`over`).
- When the device cannot write, the page says so, plays on, and makes its changes on the stored save at the next write, so both tabs' changes stay.
- Two tabs that solve different moments both count. Two devices do not: account sync (`../kit/account-sync.js`) takes one device's whole save and has no merge for a game, so `merge()` of `path.js` has no caller.
- A change to `v3.js` that changes results changes matches in progress. Raise `RULES` in `v3.js` then.
- `substitute:club` (first season) is read and never written: opponents beaten, trophies and the way to `classic.html` show under Squad, with
  a line that it is the earlier version with its own progress. Without such a save nothing on the page mentions it; opening `classic.html` by its address starts one.

## Version 3: the record (lab slug `substitute`, version `5`)

- Same privacy rules as before: nothing before the notice has been in view (it sticks to the lower edge of a small screen, and is invisible to `lab.js` until 95% of it is in view), nothing with recording off or in `?auto=1`, no
  names or text typed by a player.
- Start: `mode` (puzzle, match, moment, find, daily), `step` (or the id of the moment, or the day), `try`, `rules` (`RULES`), the first state. Events: `play`
  (`calls` asked, `acts` done, events, goals, ms), `refused` (order and reason code), `read` (an explanation held open),
  `order`, `change`, `back`, `skip`, `hint`, `skipped`, `talk`, `settled` (value, turn), `early` (played on or not), `moment` (offered, solved, given; offered comes
  after the end of its match, with that match's `step` and `try`, because the search may end later), `find` (id, solved). End: outcome, or `left`, `restart`.

## Version 3: not verified

- No person has played it yet. The checks and the careful bot say nothing about fun.
- The Turkish has not been read by a native speaker.
- Two tabs, a full device and the locks were tried in Node with stand-ins (`coach-check.mjs`), never with two real browser tabs. The stand-in for the locks shows that the look asks for one, not that it keeps another tab out.
- In Chromium the search for a moment made no task over 50 ms. With the pitch open there were tasks of 52 to 98 ms; whether they come from the 3D start or from `settled()` was not measured (its slowest slice in Node: 2.8 ms, `path.check.mjs`).
- Pictures were looked at in desktop Chromium at 360x640 and 390x780, and the path and the page before a match at 360x480. In round 3 the path (new, by a link, with a moment and a daily waiting, finished), moments, how, early and end pages were measured at the two larger sizes in both languages: only Squad scrolls. No real phone, no Safari, no screen reader. On 2026-12-24 again, at both sizes in both languages: path, talk, page before a match, pitch, early, end, moments, Squad.
- Names of players side by side stand in two lines (`tight`), passes side by side too (`two`), so they do not cover each other. Play is yellow while it works and grey (`wait`) while an order is missing or somebody refuses; a white edge (`ready`) says that an order was given. The checks see the classes, not the picture.
- Play says "Ball lost" (`lost`) on its plain yellow when the ball goes in this play and neither a goal nor a shot follows. It has no colour of its own, so orange and red stay the only alarms.
- A line promises only what is still possible. `wayOut()` in `touch.js` chooses what ends a refusal from the orders, stamina, changes and plays that are left; `saves()` names what the one with the ball can do about a man who comes for him; `scorable()` decides the line of the last play. `instead()` is what somebody who refuses does with the other orders counted: a pass that they make impossible becomes "stays", in the button, the chip and the forecast. `joined-check.mjs` tries each against the rules.
- Once each, kept in `met`: `tip-legs`, `tip-heart`, `tip-near` (the lines that explain stamina, hearts and the green squares; read means 1.5 s on the screen), `less-<gift>` (a card was seen without the sentence) and `more-<gift>` (its new sentence was announced; `far` is Umut's second heart). A save without `less-` gets no announcement.
- "Try again" of the line that a match cannot be won any more stays at the top as a small button (`tch-again`) until the match ends. The name of the match gives way to it.
- At the end of round 3 the joined page was played with touches in desktop Chromium: English at 360x640 (chapter 1 from an empty save, m1, m2, m4, m5, four moments, talks, refusals, Back), Turkish at 390x780 (m1, a talk, a moment, How it works), and m4 on the drawn pitch without WebGL. Most orders came from the careful bot, pressed on the page. The sounds were not listened to.
- At 360x640 the card at the end fits with up to five lines of news, also with the button for the moment (measured with lines put in by hand).
- The record was decoded in Node. It was not followed to the live recorder.

---

# The first season (versions 1 and 2, `classic.html`)

The record as it was. "The page" and `index.html` below mean `classic.html` with `main.js`. Its files stay as they are:
`sim.js` `people.js` `bots.js` `answers.js` `pieces.js` `main.js` `pitch.js` `club.js` `words.js` `style.css` `sound.js` `build.mjs`.

Coach three-a-side footballers who sometimes ignore your drawn play. The five players are Human Framework (HF) people
who decide for themselves. Big-leap lane.

## Run

- Page: `experiments/substitute/classic.html` (three.js from `../kitchen/vendor/r187`).
- Gate: `node experiments/substitute/check.mjs` (30 s on a quiet desktop, 60 s on a busy one). It runs
  `pieces-check.mjs`, `season-check.mjs` and `page-check.mjs` (the real `main.js` on a stand-in browser: no layout, no picture); each also runs alone.
  `CHECK_ALL=1` checks every stored answer, all the other line-ups, blind scripts on all six sides and every
  first play of the puzzles.
- After any change to rules, briefings, bots or puzzles: `node experiments/substitute/build.mjs`. It rewrites
  `answers.js` (HF's answers for every moment the check meets, asked live). A stale file fails the check.
- `build.mjs win` lists candidates for "Win it back"; `win write` appended them once and now refuses. Rows in `pieces.js`
  never move or change: saves keep solved puzzles by number. All 24 are pinned by hashes.
- `classic.html?auto=1` plays the first match through real clicks with the careful coach and sets `body[data-auto=won]`. It skips
  sound, saves and recording.
- `club.js` (pure): the save, merging two tabs, the two puzzle lists, crediting a match, `carry()` (the one rule for
  hearts, grudges and traits between matches), the talk, the orders chosen for you, small timing rules.

## Rules (all in `sim.js`, pure, runs in Node)

- Three lanes, four rows. Row 0 is our goal line. A player keeps a lane. A match is 14 plays, half-time after 7. Most
  goals wins. A draw is not a win.
- One idea: two players on the same row of a lane mark each other. A marked carrier loses the ball. A pass to a marked
  player is cut out. A shot from their two rows scores if the shooter is not marked. Same for them at our end.
- Each play: their move is shown first (red arrows). Their carrier has one to three ready moves and takes the first you
  leave open. You give each of your three one order; each shows the player's real answer before the whistle. It resolves
  with no dice: foul, shots, moves, pass, tackles.
- Shot clock (`CLOCK`, `s.poss`): the side that ends four plays in a row with the ball and no goal gives it up in the
  same lane (event `late`). A steal, a goal and half-time empty the count. No whistle on the last play before half-time.
- Covering defender (`covers()`): half the time a defender whose man can reach the last row in one play makes for his goal
  line first. That is a man on row 2, or Kaan on row 1 with two legs; with the ball or without. Own hash, so the other
  draws did not move. Neither this nor the clock applies in puzzles. A tip (`tipCover`, once per save) says what to do.
- Legs (⚡): a move costs 1 (sprint 2). They return on the bench (+1 a play) and at half-time (+1). Three each, Ela five.
  Three subs a match; the bench also ends a grudge.
- Trust (♥ 0..3, sent to HF as .1/.3/.6/1). Minus 1: a turned-down call ("not heard"), a followed call that loses the
  ball, taking off a fresh player. Plus 1: a goal from your call (scorer and passer), calling what a wanting player
  wants (once a match), a Breather at ♥0 (uses a sub; HF answers it as an order of its own and may refuse it).
- Gifts and reasons to say no (`people.js`): Efe long shot / wants his goal, Nil passes never cut / wants to dribble,
  holds grudges, Umut shields / wary until ♥♥, Kaan sprints two rows / stops at one ⚡, Ela five legs / never fouls. HF
  gets principles `spent`, `snub`, `foul` and needs esteem, autonomy, safety, leisure.
- HF only: `people.js` builds the briefing, `kit/people/hf.js` answers, the sim does what the answer says.

## Modes and things to earn

- Season: six opponents in the order of `season` in `sim.js` (places in `teams`, which must never be reordered: the
  daily picks by index). Trust, grudges, line-up and traits carry between matches. Overnight ♥♥♥ becomes ♥♥ and ♥0 stays
  ♥0. A match you scored in leaves a grudge: Nil at Efe if he scored most, else Efe at whoever did.
- Dressing room: every season match after the first starts there. Starters come first, each with the lane. One true line per
  player (`notesOf`) and one talk, given at Kick off: a heart (up to two; a starter up to three, which lasts one match) or
  a grudge between two starters. At least three talks were on offer in every room of the measured seasons (asserted).
  Squad changes the line-up and comes back. Menu keeps it waiting. Not after a puzzle or a daily.
- Second leg (places 6..11, `leg:2` in the record): opens when all six are beaten, after an ending screen (an old save
  with six beaten goes straight in). Each side starts a goal up. One challenge a match for a star (`dares`):
  shown in the dressing room, as the first tip, short in the header all match, and on the end card when missed.
  `conceded()` leaves the first goal out of the points, the clean-sheet trophy and the Brave trait.
- Brave (Umut's trait): wary of their goal line only. As "never wary" it let the assumes-yes coach win 98 to 100% late
  on.
- Puzzles (`pieces` in code): real match positions, two plays, one sub, in two lists (`lists` in `club.js`), each in its
  own order by the share of first plays that can still work. Each fails for the usual play, the orders the page chose
  and the assumes-yes coach. "Score a goal": the first twelve, 17.9% down to 2.2%. "Win it back" (row field 12 is `'win'`): the
  next twelve, 17.5% down to 0.7%; won when the ball is ours with no goal let in. It opens after the first season match,
  won or lost, and is offered on that end card. The bench is needed in 5 7 9 10 11 12. In all but 8 and 11 the
  assumes-yes plan would work if everyone obeyed, so a refusal is what stops it. Asking first, one play ahead, solves 1
  to 7 and 9.
- How the ball is won: every pass arrow covered and the man in the carrier's lane ending on the carrier's row. Left free
  there he keeps it. A one-row dribble is stopped only by stepping up onto his row; a two-row one not at all in that
  play. A carrier ready to shoot is stopped only by a hard tackle. Puzzles 4, 10 and 11 are the first of these
  three sorts; each has its own tip (`backTip`) until one of that sort is solved. The check holds this true in 9173 plays.
- "This one is gone": after a first play, `gone()` in `bots.js` tries every order and change that is left. If none works
  the page says so at once: Try again (main) or Play on. It names no order. 4729 of the 5032 first plays that do not end
  the puzzle lead there. It takes the place of the orders, right under the pitch, so a double tap on Play it does not
  land on Try again.
- Daily: one fixture per UTC date (seed and opponent from two hashes of the day), fixed squad, no traits. Seven days of
  2027 are pinned in the check. To add an opponent, append and add a `TEAM_STEPS` step; never reorder `teams`. Careful
  coach over 360 days: 320 wins.
- Earned: 5 traits (one per player), 10 trophies, 6 stars, 5 kit colours by trophy count. `cupPieces` is for the first
  twelve puzzles only, `cupBack` for "Win it back". Traits count season matches only. Squad room: line-up swap, trust,
  grudges, traits, kits, cups.

## Gate numbers (check.mjs, 100 seeds each, same start per coach, W/D/L)

Efe, Nil and Umut start here. The 20-point gap and the 70 losses for `press` are asserted for them only.

| opponent | first order | ignores no | only Play it | assumes yes | asks first | gap | sits on lead |
|---|---|---|---|---|---|---|---|
| sunday | 0/0/100 | 0/25/75 | 0/21/79 | 65/34/1 | 100/0/0 | 35 | 91/9/0 |
| bus | 0/0/100 | 0/4/96 | 0/1/99 | 50/38/12 | 93/4/3 | 43 | 100/0/0 |
| hounds | 0/0/100 | 0/7/93 | 0/4/96 | 31/29/40 | 94/3/3 | 63 | 95/5/0 |
| mirrors | 0/0/100 | 0/5/95 | 0/4/96 | 45/41/14 | 88/10/2 | 43 | 95/5/0 |
| foxes | 0/0/100 | 0/5/95 | 0/1/99 | 48/25/27 | 84/6/10 | 36 | 97/3/0 |
| crown | 0/0/100 | 0/5/95 | 0/4/96 | 48/0/52 | 80/12/8 | 32 | 86/14/0 |

- `careless`: the first order in the list. `usual`: the regular plan, whatever they answer. `press`: the orders the page
  chose (`preset`; until the first season win the first play keeps Nil's refused pass, to teach it). These hardly
  defend: they show that a match needs thought, not that the players matter. Against Sunday `press` lost 67 before
  the covering defender.
- `obeys`: one play ahead, pictures everyone doing as told. `careful`: the same search with the real answers. Their gap
  is the evidence that the players matter. `keep`: careful until he leads, then keeps the ball and does not score.

Other line-ups (`CHECK_ALL=1` or `build.mjs`, 100 seeds, in season order; left, middle, right):

| line-up | only Play it, losses | assumes yes, wins | asks first, wins |
|---|---|---|---|
| Efe, Ela, Kaan | 78 96 76 56 96 50 | 100 96 100 94 97 94 | 100 100 100 97 100 96 |
| Kaan, Ela, Efe | 55 78 70 72 71 65 | 99 99 97 94 95 98 | 100 99 98 98 98 100 |
| Kaan, Nil, Umut | 100 100 100 100 100 100 | 99 57 63 60 62 65 | 100 99 99 98 99 98 |
| Kaan, Ela, Umut | 56 78 70 72 71 65 | 100 73 65 77 64 84 | 100 100 100 100 100 100 |
| Ela, Nil, Efe | 100 100 100 100 100 100 | 66 86 86 92 97 88 | 100 100 100 100 100 100 |
| Efe, Kaan, Ela | 78 96 76 56 96 50 | 100 95 96 97 98 96 | 100 100 98 100 100 99 |
| Nil, Kaan, Ela | 80 97 83 84 97 75 | 88 93 93 93 90 87 | 100 95 97 100 99 100 |

Asserted for these: asks first wins at least 70; only Play it wins at most 20 and loses at least 45 (the rest are draws).
These limits hold today's level. They also passed before the covering rule grew, so they do not show an improvement.

Carried seasons (`season-check.mjs`, 60 seasons, 120 for assumes yes + talk; wins % by place, first leg then second):

| coach | first leg | second leg |
|---|---|---|
| asks first + talk | 100 95 100 100 100 100 | 100 100 98 100 98 100 |
| assumes yes + talk | 54 53 43 53 43 47 | 61 46 46 56 52 59 |
| assumes yes, no talk | 57 23 12 15 17 8 | 10 3 5 2 8 7 |
| assumes yes, only ever listens (30 seasons) | 53 17 23 20 23 20 | 20 3 7 3 17 13 |
| assumes yes + talk, each match again until won | 56 19 33 36 55 52 | 70 36 54 39 66 63 |

Asserted: asks first at least 70 and 20 above assumes yes at every place, and assumes yes at least 40 from the second
match on. That last one is for matches played once: a coach who repeats each match until he wins falls to 19 at the Bus.
Second leg with a fresh squad: asks first 100 80 93 88 75 78, assumes yes 67 27 20 17 25 12. Stars, share of asks-first
wins that meet the challenge without trying: 58 58 42 52 17 60% (asserted 5 to 80). Tried and dropped: win without a sub
(0%), a grudge ended by a pass (0 to 1%), no goal let in (97 to 100%). With a carried squad the second leg is not
harder: it is longer, and the star is what is new in it.

Season order over 500 seeds, careful wins %: sunday 100.0, bus 92.8, hounds 92.4, mirrors 87.8, foxes 83.0, crown 80.8
(asserted: never up by more than 2 points). Hounds is third because `obeys` wins 31% there and 50% against the Bus.

Also asserted: a tester's opening called blind scores in at most 85 of 100 seeds (58 to 79, was 99 to 100), and so do a
reviewer's with Kaan on the left (46 to 63, was 92 to 100) and the best three-play script the search finds with each of
five line-ups, Kaan in each lane among them: at most 79, before 93 to 100 with several. (Three more line-ups were searched
once by hand: at most 72.) The search tries only scripts that score on seed 1, 2 or 3, with no change or
Breather. The first aim, no script that scores on all of seeds 1-12, fails on Hounds (189 do). No possession over four
plays. Mean longest run of quiet plays: careful 2.1 to 2.7 (limit 3.2), keep 3.2 to 3.6 (limit 4; was 6.5 to 8.2). On
the first play Nil refuses the usual pass to Efe and names her own. Every finished run replays exactly from its JSON. HF
controls flip when the cause is removed. What the assumes-yes coach would call differs in 29 to 59% of plays.

## Weak points (read before retuning)

- Ignoring the players costs 20 points only with the usual three. With Efe, Ela and Kaan it costs 0 to 4 in fresh matches,
  because those three rarely refuse, and line-ups with Ela or Kaan stay close in carried seasons too. A player can choose
  them. Only pressing Play it also loses less than 70 there (down to 50, see the table). No rule
  tried closed this without either pushing the usual three below 40 for assumes yes in carried seasons or making puzzles
  unsolvable: Ela or Kaan wanting something, Umut wary until ♥♥♥, one "not heard" a play, a heart floor, legs that carry
  between matches (one or two fewer for those who played), Kaan with one leg fewer, Kaan resting more.
- The covering rule made only Play it slightly better with Kaan on the left (Kaan, Ela, Efe at
  Sunday: 79 losses before, 59 after, same seeds).

- Sitting on a lead still works: `keep` wins 80 to 100. The target was 15 fewer than careful. A coach who reads the
  whole forecast can defend a lead one play at a time. The next idea must act on more than one play at a time. Failed:
  the side behind goes all out, a free step for the side that gets the ball, three dots for the leader, a cover chance
  per side.
- The "not heard" rule (a turned-down call costs ♥; at ♥0 HF defers effort to "hold") is what makes ignoring the players
  cost 32 to 63 points with the usual three. Before it the gaps were 27, 27, 10, 23, 3 and 7.
- The Breather is almost never on offer to a coach who asks first: 4 of 8,400 plays (35% for assumes yes). Failed: a
  free Breather gave careful 100 of 100 everywhere and cut the gaps to 9..30.
- Failed for the season: more cooling of hearts overnight, two talks after a loss (`obeys` reached 95% at the last
  place).
- Rejected before building: marking the last scorer, limiting Umut's shield, a clock of 3 or 5 plays, a floor of one
  heart overnight, fewer subs as a hard mode, hiding the forecast, chance, new opponents or players.
- Without the ball, standing still won it in none of 479 match positions. So for "Win it back" the test "fails for the
  usual play" says little; the assumes-yes test is the one that sorts them.

## Storage and kit

- `substitute:club` holds one JSON save. `open:{season,pieces,daily}` is the match in progress of each mode; the old
  single `current` is moved into its mode on load. Before each change the page reads the save again and merges it:
  counts take the higher, lists the union, hearts and grudges come from the higher `seed`. A season match with a lower
  `seed` than the save was already ended in another tab: it is neither credited nor kept. If two tabs play different
  season matches at once, only the first to end counts.
- A match record's `v` is the rules it is played by (`s.rules`). 1: before the shot clock, the covering defender, the asked
  Breather, today's Brave and Foxes' present habit. 2: with them. An old match is played on and credited by its own rules.
  Dailies take 2 from `RULES_FROM` (2026-12-26); never move that date. Change a rule again: add 3 and a new date. The club
  save around the matches stays `v:1`.
- `clockTold`, `coverTold`: that tip was shown. `beaten`: ids of beaten sides; the old count `unlocked` is turned into ids
  on load, and `opened` keeps the side that was next, so nothing locks again.
- Also `substitute:set:sound|motion|pace|arrows|kit` (kit/settings.js). Kit-wide keys it touches: language and music.

## Not verified

- No person has played this. Fun, pacing and whether refusals feel fair are unknown. All numbers come from bots that
  look one play ahead (puzzles: a full search).
- Seen in Chromium on 2026-12-22, English and Turkish: first plays with their tips, dressing room, ending, second leg, "Win
  it back", "this one is gone" (360x640), squad room (360x640), first play at 740x360. No play screen seen at 360x640
  scrolls; 740x360 is 1 px too tall. Menu, puzzle menu and the season's last end card scroll at 360x640.
- Never looked at: a goal or a loss as it plays, real phones, Safari, Firefox, a screen reader, sound. No native Turkish
  reader.
- Measured in the Mac system font, not on a phone.
- The search behind "this one is gone" took at most 2.3 ms on a desktop over all 5032 first plays, with no live HF call.
  Not timed on a phone. A position outside `answers.js` (2884 moments, 225 kB before compression) asks HF live, about 17
  ms.
