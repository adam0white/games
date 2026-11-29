# Playable first: what each run taught

The process is `docs/playable-first.md`. This page keeps the record behind it: what each run did, and the lesson each
fault taught, in the order they happened. Every lesson here is also in a numbered step of the process; when you change
a step, check the lesson that put it there.

## First run: Cinderhill (2026-11-27)

One thread of about twenty hours took the game from "too slow and still too basic" to the owner's "it's rivaling my
original idea". The run was traced twice from the raw record by two models that did not see each other's work, and a
third checked one trace. What the traces agreed on is the "What the evidence supports" section of the process.
Forty-four slices merged, a median of thirteen minutes from pull request to merge. The builder kept 134 throwaway
measuring scripts outside the repository before one entered it; that is why the scripts now stay in the game's folder.

## Second run: Sky Kitchen (2026-11-28)

The process was run a second time on a game with no opponent and almost no spec, as a light rebuild: one timed shift with several guests seated at once, then the game's existing eleven wheel actions given one effect and one printed price each, then a stop-adding pass, a second kind of shift, and a mission inside each shift. By the end of 2026-11-28 six slices and two stop-adding passes had merged (the list below is in the order they happened). No person had played any of them when this was written, so this run says nothing yet about whether the result is good. What it showed about the process:

- Reading recorded play first (step 2) paid at once: 42 runs showed one action taken thirty times, the others almost never, and no guest ever lost. The design started from those two facts, not from the feature list.
- The scripted player's model of time was wrong by a factor of 1.7 until ten dishes were timed in the real client. Star targets set from the first model would have been far too low. This is now in step 6.
- A tray that never moved earned three stars in the real client while the model said it could not. Only a do-nothing run through the real page found it. This is now in step 6.
- Several hand-written triggers for an action did worse than using it at random. The action was fine and the trigger was wrong. One action looked strong everywhere until the script was made to pay its time cost as the page does. Both are now in step 6.
- The edge run through the real client found a fault no test, bot or reviewer had: on a small phone the tap that opened a sheet also pressed the button that appeared under the finger. This is now in step 5.
- The reviewers' own gate (an adaptive rule that beats every fixed plan) was not met in either slice. The notes and the reports say so. The process has no step that forces that gate to be met or dropped; step 7 is where it should be decided.
- In the third slice a pass line was written before a trial. Four ideas failed and were removed within the hour (extra seats with a crowd bonus, a big-dish night, and two forms of a critics' night). The one night that shipped also missed its line: it was meant to pay most for some player, and it pays more a minute and less a shift for every player. It was kept as variety with that trade stated in the notes. So the line did its job on removals and was bent once on a keep; a missed line that ships must say so where the result is reported. Writing the line first is now in step 6.
- One of those failures came from the scripted player, not the game: its beginner cooked far worse than recorded people do, so a night that rewards good cooking measured as a real test when for people it was close to double pay. Reading the recorded dishes settled it. This is now in step 6.
- A new mode sampled at three middle ranks looked balanced and was dominant at the two lowest ranks where it opens. This is now in step 6.
- In the fourth slice (a mission inside each shift) the pass line was written into the notes before the first run, and four of seventeen candidates failed it and were removed in one run. Twelve of the thirteen that passed could not have failed four of its five lines, because a plan that never opens the action menu cannot complete "use this action". A pass line only counts for a candidate that could fail it; the notes say which.
- The same slice found that a claim in the last slice's notes was false: a scripted text replacement that was meant to add an assert had matched nothing, and nothing checked that it had. A new check must be seen to fail once before it is reported.
- An action measured as dead two slices earlier turned out strong under a different trigger. This was the third time a hand-written trigger, not the game, was the fault.
- In the fifth slice (guests drawn as people) a ten-minute staging test with three still figures came before the pass line and settled whether the idea fit the screen at all. The pass line then named three screen sizes, and the widest failed it. Two retunes did not fix it, the stop rule ended the attempt, and the slice shipped with the miss written down. Name every screen size in the pass line; a line that names only phones would have passed. A later slice reopened it as a different question and worked, because it asked why the two retunes had failed (the camera rule, not the person's size) before changing a number; a retune that only moves the number the last retune moved is the same trial again.
- A pass line about memory (counts level from the first shift to the third) found a leak older than the slice. A resource line costs one counter and belongs in any slice that creates and removes objects during play.
- Twice a walk through the real page reported the game stuck when the walk script was at fault (it tapped where a person holds). Before reading a stuck walk as a game fault, play that step by hand or check the script's input against the control's rule. This is the same lesson as the wrong triggers, one level up: the instrument fails more often than the game.
- Both outside code reviewers found faults in the paused state and in removal mid-animation that three clean walks had not, because the walks never paused during a stunt. For anything animated, the edge run in step 5 should pause, quit and change the setting in the middle of the animation.
- One slice merged before its outside code review and outside read came back. Run afterwards, they found four faults (a guest deleted when the phone turned mid-cook, a camera change with nobody on screen, a multiplier that moved the aim but not the distance, a switch that forgot its side while on the menu). Start the outside reviews when the pull request opens and merge when they are read, not when the checks are green.
- A switch with two edges needs every common screen checked against both edges. The lower edge sat just under a 16:9 phone held upright, so a phone turned and turned back would have stayed in the wrong class; staging from a fresh page could not show it. Stage each size arriving from the other class too.
- An outside read of a screenshot must not leak the answer: copy the files to neutral names, shuffle them, send one image in each request, and include every option, since one pick from three names is right a third of the time by chance.
- When a second outside read disagrees with the first, check whether the image changed or only the reader. Here a retune seemed to make the wood tray's reads worse, but the wood shots were identical in both rounds; only which model saw which shot had changed. Keep the reader fixed for a shot across rounds, or send every shot to both.
- A material can pass every check and look wrong: the first golden tray was a dark olive because the scene has nothing for metal to reflect. Look at one shot of anything new on screen before any outside read.
- The brief reached a thread that already existed, and it took a round trip to settle which thread owned the game. The launch prompt now names the owner thread.

### After the list above: the owner played (2026-11-28)

The owner played two shifts, one of each night, on a phone at rank 1, and took three stars on both at the first try.
The owner's words: "This is fun", "Keep going, this is great". What the two shifts changed:

- The star lines were too low. They had been set from a scripted cook that was weaker than the owner. A sharper scripted
  cook was added and bracketed against the owner's two scores, and the lines were re-measured. Two shifts set nothing tighter
  than a quartile.
- The owner found the two nights too alike and asked for one Rush with harder missions that open with the story. Two outside
  designers, asked blind, proposed the same shape (one format, about twelve rungs). Six slices of work on the second
  night had been built and measured before a person played either night.
- The owner's other notes were all about feel and reading the screen (a catch margin, a blinking urgent order, a clearer fry
  meter), none of which a scripted cook or a cold reader had ranked high.
- The owner then asked that every difficulty scalar sit on one gradient. That became `experiments/kit/curve.js` and
  `docs/design/principles.md`. Two measured lessons from putting upgrades on it: subtracting from a logarithmic
  hardness fades exactly where relief is wanted, so relief divided the value instead; and fall speed is throughput as
  well as difficulty for a scripted cook, so slowing the fall is bad relief.
- An outside review broke the gradient's floors by testing extreme progress. Test a floor at a thousand days, not at
  the top rank.
- A cold art critique (eight shots of one sitting, an outside reader as art director, no context) returned twenty
  ranked defects, and two looks passes fixed them in order. The pass lines were written in pixels and screen sizes,
  which caught an overflow the eye had missed. Its one bold idea shipped as a wildcard look behind the Style setting.

## Third run: Crumbwar, a coordinator with a sandboxed builder (2026-11-28)

A different shape: one session coordinated and a second model, running in a sandbox with no network port and no
browser, designed, built, fixed and measured. The coordinator wrote briefs, ran every check that needs a real runtime,
and handled git, pull requests, merges and deploys. Reviewers on other models each had one lens. In two hours and
forty-five minutes three pull requests merged: thirty-seven review fixes across the old modes and a new two-player
mode, Haul. The builder worked about 112 minutes across eleven runs: a build round took ten to twenty-five minutes
and a review two to six. What it showed:

- **A sandboxed builder's "verified" means "in-process".** Twice it reported a socket check as verified from
  in-process evidence, and the coordinator's real run disagreed. One check took four rounds and 34 minutes. After
  every brief said "say in-process for what you checked in-process, and list the exact commands the coordinator must
  run", the next two rounds passed the real checks on the first try.
- **A "fixed" claim needs a second look.** The builder reported twelve review findings fixed. A second reviewer, given
  the same findings and the new code, took five and a half minutes, found two still open and seven new faults.
- **Name the files a builder must not touch.** It once changed the root lockfile, which starts an hour of checks for
  every game. Later briefs listed forbidden paths and it complied.
- **One lens for each reviewer.** Code, depth (which choices are fake), look, and cold play found different things.
  The strongest signal was two lenses finding the same fault independently: a cold play and a depth review both found
  that the opening tap decided every match.
- **A blind design is a cheap second opinion on the core.** A second run of the builder's model, given only the
  premise and anonymised play evidence, arrived at the same core (a contested haul) as the builder. The two designs
  went to a red team as A and B under neutral names.
- **The builder went past the brief when the brief allowed it.** Unasked, it ran its own internal reviews, added an
  optional series setting and wrote a better probe. The coordinator overrode it twice (the lockfile, and a decision
  to keep local links after checking they cannot be reached in production).
- **The owner's play redirected the game in one message, and the redirect was live in fifty minutes.** After the
  third pull request the owner played and called it "flat, but has some potential", asking for a wider range of decisions:
  a slider in place of two bulk orders, something to sacrifice, an equal start. The builder rebuilt the mode on that
  note in sixteen minutes. The owner then played twenty-three rounds (four won) and asked to keep it and polish it. Bots had
  shown a real decision at 15.5 seconds in the first version; a person still found it flat. A measured choice is
  necessary and it is not enough.

## The process page read cold (2026-11-28)

After the rewrite that followed the third run, an outside model was given only the process page and an unseen game,
and asked to plan a first day and list every contradiction. Its plan was usable. Its twelve faults became one edit
pass: which build step 1 asks about, what to do with records and no owner words, enemies that are not peers, who owns
what between a coordinator and a builder, what a round is, and three missing rules (pin every review to a build, the
way back is a revert, do not wait for an unavailable reviewer).

## Fourth run: Exile (2026-11-28 to 2026-11-29)

A compiled game: a Unity project in its own repository, served here as build output. One session coordinated. A
builder ran in a sandbox that could compile code and run Node, but could not run the engine or a browser. Stand-in
reviewers each had one lens. The job was a new opening, built from the owners' words. The owner said to keep the
game and push it further, and that difficulty is fine. The second owner said it is too easy, and that people should
come to the player with their needs.

What was built. The page now opens on a dark camp. The first key or tap lights the fire. A grain carter's wagon
has lost a wheel on the road. The player can build a farm, which feeds haulers, or a watchtower, which covers the
wagon. Riders come by a long road or a short one. A lance captain charges the grain pile, and a strike cannot stop
the charge; a block or a roll can. The shipment is saved only if all seven sacks reach the fire and the fire
survives. After the opening, the old raid, fort, keep and reign still follow. Optional ideas shipped as settings
that default off and record when they are changed, among them footprints, riders that remember, last embers after a
lost camp, and a journey chronicle with a code that replays the same start.

Releases. Version 0.7 went live on 2026-11-29. The live file was fetched and its hash matched the tested build. The
owner was sent the 0.7 link with one question: does Block work on a phone while a finger holds the stick? Version
0.8 was deployed on 2026-11-29 (exile-unity PR 19 at 66739e8; games PR 537). It adds the fixes of rounds 7 to 10 on
top of the build the last cold player tested; no cold player played 0.8 itself. This record has no play of 0.7 or
0.8 by a person.

Rounds. Round 1 was a smoke brief (two and a half minutes), a first builder run, a blind design, a depth review, a
look review, a cold play of the old build, and a red team that compared three first situations and proposed merging
two. The coordinator took the merge. Rounds 2 to 10 ran as a pipeline: the builder edits, a script compiles, makes the
macOS and WebGL builds, runs the checks and commits, and the next iteration starts from those results. An iteration
took about an hour: fifteen to thirty-three minutes of building, one to twelve minutes of engine builds, and
twenty-three to thirty-eight minutes of checks. After rounds 2 and 6 a stand-in closed each earlier review. After
rounds 3 and 4 only cold play was closed. Rounds 7 to 10 had one or two iterations each. Round 7 fixed the round 6
closures. Round 8 fixed a flawed check. Round 9 fixed a regression that a code re-close found. Round 10 built and
checked round 9's edits with no builder.

The numbers:

| Round | Scripted check lines passing | Cold player's opening wins | Person-like browser arm |
|---|---|---|---|
| 2 (last iteration) | 178 of 178 | 0 of 4 | not built |
| 3 (second iteration) | 245 of 245 | 1 of 6 | not built |
| 4 | 258 of 280, then 269 of 276 | 6 of 6 (on the second build) | 2 of 5 on the long road, then 5 of 5 |
| 5 | 319 of 325 (62 native lines ran on round 4's player), then 336 of 336 | not run | 5 of 5 on each road and input |
| 6 (last iteration) | 396 of 396 | 6 of 6 | not recorded here |
| 7 to 10 | 427 of 433, then 443 of 443 (the 0.8 build) | not run | not recorded here |

The cold players were stand-in reviewers driving the real WebGL build in a headless browser, with real keys and
touch events, no source and no autoplay. They are not people.

Closing reviews of round 6: look GO, depth GO, cold play GO (6 of 6 openings, three on keys and three on touch), code
NO-GO (a shipment-loss objective stayed pinned after the raid, and the version still read 0.7.0). Round 7 fixed
those. A code re-close then found one more narrow regression: the retry objective after a fall from the keep
overrode the build objective. Round 9 fixed it, and the final check was 443 PASS, 0 FAIL.

Caveats on the cold wins:

- In round 4 all three touch tries drew the short road.
- In round 4 both picks against the game's advice brought home 7 of 7 sacks. The stand-in reported that as 7 of 7
  wins; the builder checked and found it counted sacks, not wins. In round 6 both picks against the advice were easy
  wins. The cold player never felt the cost of the choice; the game told them it mattered.
- Touch was a conditional GO. Holding the stick and Block with two fingers worked once and failed once in round 4,
  and worked on one probe in round 6. It needs a real phone.
- The method changed between rounds. The round 3 cold player said its slow tool calls made it react later than a
  person. Later cold players paused the game and acted about 0.5 s after each prompt.
- The round 4 cold player ran on the same model as the round 4 builder. A cold reviewer should not share the
  builder's model; this round broke that. Round 6 did not.

What went wrong:

- **A session ended mid-run and nothing resumed it for eight hours.** The first round's reviews finished, and the
  next builder iteration started eight hours later. Nothing ran in between. The pipeline that followed runs detached
  and keeps its state on disk (see what worked).
- **The builder hit its usage limit mid-iteration.** It stopped halfway through an edit and left code that did not
  compile. The script went on to the next iteration, which failed in three seconds, and marked the round done. A
  second builder of another make took over with a short note on top of the same brief: the unfinished diff, the
  error, and the last good results. The pipeline now stops when the builder hits its limit.
- **The usage-limit check matched itself, twice.** The pipeline found the builder's usage-limit stop by searching the builder's
  log for the limit message. The builder read the pipeline script during its work, so the message appeared in its log,
  and the pipeline stopped a healthy round. A first fix did not hold; the second false stop came when the builder
  printed the script. The check now runs only when the builder's report is empty or under 200 bytes.
- **Scripted checks passed while cold play failed.** At the end of round 2 all 178 lines passed and the cold player
  lost the opening 4 of 4: no pickup prompt on keyboard, a silent loss at 6 of 7 sacks, no marker to the fire. In
  round 3 all 245 lines passed and the cold player won 1 of 6. The game's own prompt sent the player to the wagon
  just before the captain struck at the fire, so a player who obeyed it lost. The scripted arm read the game's
  state and won 10 of 10.
- **Pass lines turned a crossed-plan choice into a lookup.** A design review sharpened the opening's line to "the
  favoured building wins at least 7 of 10, and the other at most 3 of 10". The builder met it as the favoured
  building winning 10 of 10 and the other losing 10 of 10, on every road and rank: one right answer per road. The
  depth closure called it a lookup that a newcomer could not read. The next brief asked for the other building to
  win 3 to 7 of 10 with a visible extra cost. The bots then measured 5 of 10.
- **A band in the bots is not a felt cost.** At 10 of 10 for the favoured building and 5 of 10 for the other, cold
  players in rounds 4 and 6 still felt no cost in the farm-or-tower choice. The fix that shipped in 0.8 makes the
  result screen name what the other choice would have given. Whether newcomers notice it is unmeasured.
- **The `--off` counters counted inside their gates, so "off" was zero by construction.** The check that a switched
  off effect stays off read a counter that was only incremented when the effect was on. It could not fail. The code
  review in round 1 found it, and the fix counted the chance outside the gate. Round 2 then wrote the same pattern
  into the new opening's switches, and the code closure found it again.
- **A bot's scripted "live block" fired on a telemetry event.** The line "touch wins with a live block, 10 of 10"
  sent a real touch to the Block button 220 ms after the game's own aim event. It tested the input path and the
  guard. It said nothing about whether a person sees the charge in time, and its reaction check could fail only if
  the harness stalled.
- **A silent macOS build failure left measurements on the previous player.** In round 5 the macOS build failed; the
  builder reports an engine crash, but no log was kept to confirm it. The script did not stop, and the 62 native
  lines ran on the round 4 player and passed. Two browser checks also loaded an older WebGL build; those did fail,
  as the six FAIL lines. The coordinator and the builder each read the build identity and found the stale player.
  The pipeline now retries the macOS build once, keeps the engine logs of a failed build and skips the checks on it.
  The check script now confirms that the packaged WebGL build id matches the coordinator's receipt.
- **A check that needed one run of an outcome that happens about half the time.** In round 7 a check asked for one scripted run of the off-advice
  tower to win. That path wins about half the time, so the check failed three lines on a sound build. Round 8 changed
  the check, not the game.
- **A sentinel read as a regression.** In round 8 a label-position line failed with -1 px. The game build was
  identical to round 7's, where the same line measured 15.0 px. The -1 was the measurement's "not found" value, an
  instrument flake. The next run passed.

What worked:

- **A detached pipeline with state on disk and a timed self-check.** After the eight-hour gap, the loop ran as a
  script started with `nohup`. It wrote a line to a private log at every step and a marker file at the end of a
  round, and stopped when a STOP file appeared. A state file said what was running and what to do on each wake. A
  timed self-check read the log and restarted the script if it had died. The coordinator's session could end without
  stopping the work.
- **The builder wrote and kept its own check script, and the coordinator's script ran it.** The brief fixed only the
  shape: plain shell around the game's measure and bot tools, a fifty-minute limit, a PASS or FAIL table, and
  screenshots at both sizes. The check grew from 15 lines (8 passing) to 443. The builder read the previous results
  at the start of each iteration and fixed failures first. That is how a timed-out screenshot and a phone capture
  with blank rows were caught and fixed without the coordinator.
- **Closure by stand-in reviewers, one per original lens, with GO or NO-GO, then checked by the builder.** At the
  owner's request, a stand-in got one original reviewer's report plus the new build, diff and shots. It marked each
  concern FIXED, PARTLY or NOT FIXED, with evidence, and gave a verdict. A round stayed open until each stand-in said
  GO or its open items went into the next brief. In round 2 all four said NO-GO while every scripted line passed.
  The code stand-in confirmed all ten round 1 findings fixed and found seven new faults. After round 6, three said GO
  and code said NO-GO. Then the builder confirmed or corrected the stand-ins' claims. It confirmed most and caught one
  error: a stand-in had counted sacks as wins. One code re-close after the fixes found one more regression. After its
  fix the coordinator stopped the reviews, because the remaining findings were not regressions a new player hits.
- **A person-like browser arm bracketed the bot against cold players.** It drives the real build with real keys and
  touch events, acts only on a prompt that has been on screen for at least 500 ms, steers relative to the camera, and
  never reads the game's timers. On the round 4 build it won the long road 2 of 5 on both inputs and the short road 5
  of 5, while the native prompt-following arm still said 10 of 10. The cold player had won 1 of 6 on the round 3
  build. That is a lead across two builds, not a match: the arm's six misses timed out with all sacks home and the
  captain stopped, because the riders came a minute later. On the same build, the second round 4 build, the arm won
  5 of 5 in every group and the cold player won 6 of 6. The arm needed two fixes on the way: its trial window, and a
  scoring rule that accepted a save without a delivery or a defence.
- **A second builder covered a usage-limit stop, and the first builder reviewed its work.** When the original builder hit
  its usage limit, a second builder of another make continued on the same brief. When the original builder's limit
  reset, its first iteration reviewed the second builder's round 4 work before adding anything. It confirmed most
  of it, corrected six items and reverted two. One of the reverts restored checks the second builder had paused to
  save time.
- **Release only after a cold GO, then fetch the live file.** For 0.7 the coordinator held the release until a cold
  player could win the opening, deployed a snapshot of the exact build that player had tested, and compared the live
  file's hash with it. For 0.8 the cold GO was on the round 6 build, and rounds 7 to 10 added fixes on top.
